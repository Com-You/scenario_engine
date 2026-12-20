#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""盗作スキャナー: 原稿を文単位でWeb照合し、既存公開文との一致を検出する。

使い方(--input にファイルorフォルダを渡す。日本語パス可):
    python plagiarism_scan.py --input "..\\作品名\\小説プロジェクト\\chapters" --dry-run
    python plagiarism_scan.py --backend ddg --input "パス"            # APIキー不要で実行
    python plagiarism_scan.py --api-key "KEY" --input "パス"          # Serperで高速実行
    python plagiarism_scan.py                                         # scan_target.txt の既定対象
詳細: tools/README.md / tools/SETUP.md

バックエンド:
  serper : Serper.dev (Google検索API)。無料枠2,500クエリ。
  ddg    : DuckDuckGo (htmlエンドポイント・非公式)。無料だが低速。
  auto   : serperで開始し、クォータ切替/レート制限時にddgへ自動フォールバック。

標準ライブラリのみで動作 (Python 3.8+)。
"""

import argparse
import csv
import hashlib
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from html.parser import HTMLParser

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

SERPER_URL = "https://google.serper.dev/search"
DDG_URL = "https://html.duckduckgo.com/html/"
DDG_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
          "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")

DOMAIN_LABELS = [
    ("kakuyomu.jp", "カクヨム"),
    ("syosetu.com", "なろう"),
    ("pixiv.net", "ピクシブ"),
    ("alphapolis.co.jp", "アルファポリス"),
    ("hameln.jp", "ハーメルン"),
    ("wikipedia.org", "Wikipedia"),
]


class BackendError(Exception):
    """バックエンドの切替が必要(クォータ枯渇・認証失敗など)"""


class RateLimited(Exception):
    """一時的なレート制限。待って再試行すべき"""


def classify(url):
    u = (url or "").lower()
    for domain, label in DOMAIN_LABELS:
        if domain in u:
            return label
    return "その他"


# ---------------------------------------------------------------- テキスト処理

def clean_text(raw):
    meta_pat = re.compile(r"^(ジャンル|タイトル|作者|執筆日)[：:]")
    lines = []
    for line in raw.splitlines():
        s = line.strip()
        if not s:
            continue
        if s.startswith("#"):
            continue
        if re.fullmatch(r"-{3,}|＊|\*|（了）", s):
            continue
        if meta_pat.match(s):
            continue
        if "／" in s and not s.endswith(("。", "」", "！", "？")) and len(s) <= 120:
            continue
        lines.append(s)
    return "\n".join(lines)


def to_sentences(text, min_len, source):
    out = []
    seen = set()
    for para in text.splitlines():
        for sent in re.split(r"(?<=[。！？…!?])\s*", para):
            s = sent.strip().strip("「」『』（）()\"'“”‘’")
            s = re.sub(r"\s+", "", s)
            if len(s) < min_len:
                continue
            if s in seen:
                continue
            seen.add(s)
            out.append({"source": source, "text": s})
    return out


def make_query(sent, max_len):
    q = sent[:max_len].strip()
    q = q.replace('"', "")
    return '"' + q + '"'


def norm(s):
    return re.sub(r"[\s\u3000、。「」『』（）()！？!?・…\-―ー〜~「」\"']", "", s or "")


def overlap_hit(chunk, page_text, min_overlap=12):
    c = norm(chunk)
    t = norm(page_text)
    if not t:
        return False
    if c in t:
        return True
    if len(c) > 15 and c[:15] in t:
        return True
    if len(c) <= min_overlap:
        return False
    step = max(1, (len(c) - min_overlap) // 6)
    for i in range(0, len(c) - min_overlap + 1, step):
        if c[i : i + min_overlap] in t:
            return True
    return False


# ---------------------------------------------------------------- バックエンド

def search_serper(query, api_key, num, timeout=25):
    """Serper.dev。戻り値: [{url,title,snippet}]"""
    payload = json.dumps({"q": query, "num": num, "hl": "ja", "gl": "jp"}).encode("utf-8")
    req = urllib.request.Request(
        SERPER_URL,
        data=payload,
        headers={"X-API-KEY": api_key or "", "Content-Type": "application/json"},
        method="POST",
    )
    last_err = None
    rate_hits = 0
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            return [
                {"url": r.get("link", ""), "title": r.get("title", ""), "snippet": r.get("snippet", "")}
                for r in (data.get("organic") or [])
            ]
        except urllib.error.HTTPError as e:
            last_err = e
            body = ""
            try:
                body = e.read().decode("utf-8", "replace")[:200]
            except Exception:
                pass
            if e.code == 429 or e.code >= 500:
                rate_hits += 1
                if rate_hits >= 3:
                    raise BackendError("Serper レート制限が継続(%s)" % e.code)
                time.sleep(2 ** attempt * 2)
                continue
            if e.code in (402, 401, 403):
                raise BackendError("Serper 枠切替/認証エラー HTTP%s %s" % (e.code, body))
            raise BackendError("Serper HTTP%s %s" % (e.code, body))
        except Exception as e:
            last_err = e
            time.sleep(2 ** attempt * 2)
    raise RateLimited("Serper 通信失敗: %s" % last_err)


class _DDGParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.results = []
        self._cur = None
        self._buf = None
        self._mode = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = a.get("class") or ""
        if tag == "a" and "result__a" in cls:
            self._flush()
            self._cur = {"url": _decode_uddg(a.get("href", "")), "title": "", "snippet": ""}
            self._buf = []
            self._mode = "title"
        elif tag == "a" and "result__snippet" in cls and self._cur is not None:
            self._buf = []
            self._mode = "snippet"
        elif tag == "td" and "result-snippet" in cls and self._cur is not None:
            self._buf = []
            self._mode = "snippet"

    def handle_endtag(self, tag):
        if self._mode == "title" and tag == "a":
            self._cur["title"] = "".join(self._buf).strip()
            self._buf = None
            self._mode = None
        elif self._mode == "snippet" and tag in ("a", "td"):
            self._cur["snippet"] = "".join(self._buf).strip()
            self._buf = None
            self._mode = None

    def handle_data(self, d):
        if self._buf is not None:
            self._buf.append(d)

    def close(self):
        super().close()
        self._flush()

    def _flush(self):
        if self._cur and (self._cur["title"] or self._cur["url"]):
            self.results.append(self._cur)
        self._cur = None


def _decode_uddg(href):
    href = href or ""
    if "uddg=" in href:
        q = urllib.parse.urlparse(href).query
        v = urllib.parse.parse_qs(q).get("uddg", [None])[0]
        if v:
            return urllib.parse.unquote(v)
    if href.startswith("//"):
        return "https:" + href
    return href


def search_ddg(query, api_key=None, num=5, timeout=30):
    """DuckDuckGo htmlエンドポイント(非公式)。戻り値: [{url,title,snippet}]"""
    data = urllib.parse.urlencode({"q": query, "kl": "ja-jp"}).encode("utf-8")
    req = urllib.request.Request(
        DDG_URL,
        data=data,
        headers={
            "User-Agent": DDG_UA,
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept-Language": "ja,en;q=0.8",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", resp.getcode())
            body = resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code == 202 or e.code == 403 or e.code == 429:
            raise RateLimited("DDG レート制限 HTTP%s" % e.code)
        raise BackendError("DDG HTTP%s" % e.code)
    except Exception as e:
        raise RateLimited("DDG 通信失敗: %s" % e)

    if status != 200:
        raise RateLimited("DDG 異常応答 HTTP%s" % status)
    low = body.lower()
    if "anomaly" in low or "challenge" in low or "captcha" in low:
        raise RateLimited("DDG bot判定を受けました")

    p = _DDGParser()
    p.feed(body)
    p.close()
    hits = [r for r in p.results if r["url"]]
    if len(hits) > num:
        hits = hits[:num]
    return hits


BACKENDS = {
    "serper": {"search": search_serper, "needs_key": True},
    "ddg": {"search": search_ddg, "needs_key": False},
}


class Runner:
    """バックエンドチェーン実行器。auto時はBackendErrorで次へ自動切替する。"""

    def __init__(self, choice, api_key):
        self.api_key = api_key
        chain = []
        if choice in ("auto", "serper"):
            if api_key:
                chain.append("serper")
            elif choice == "serper":
                raise SystemExit("--backend serper にはAPIキーが必要です(--api-key か環境変数 SERPER_API_KEY)。")
        if choice in ("auto", "ddg"):
            chain.append("ddg")
        if not chain:
            raise SystemExit("利用可能なバックエンドがありません。--api-key を設定するか --backend ddg を指定してください。")
        self.chain = chain
        self.idx = 0
        self.stats = {name: 0 for name in chain}
        if choice == "auto" and chain == ["ddg"]:
            print("[注意] APIキー未設定のため DuckDuckGo のみで実行します(低速・非公式)。")

    @property
    def name(self):
        return self.chain[self.idx]

    def advance(self):
        if self.idx + 1 >= len(self.chain):
            return False
        self.idx += 1
        print("[切替] バックエンドを '%s' に変更しました。" % self.name)
        return True

    def delay_for(self, base_delay):
        if self.name == "ddg":
            return max(4.0, base_delay) + random.uniform(0.0, 2.0)
        return base_delay

    def search(self, query, num):
        fn = BACKENDS[self.name]["search"]
        key = self.api_key if self.name == "serper" else None
        hits = fn(query, key, num)
        self.stats[self.name] += 1
        return hits

    def search_fallback(self, query, num):
        """レート制限は待機して再試行、切替エラーは次バックエンドへ。
        戻り値: (使用したバックエンド名, hits)。全滅時は RuntimeError。"""
        attempts = 0
        while True:
            attempts += 1
            if attempts > 12:
                raise RuntimeError("再試行上限に到達しました")
            try:
                return self.name, self.search(query, num)
            except RateLimited as e:
                wait = min(90.0, 4.0 * (2 ** attempts)) + random.uniform(0, 2)
                print("\n[rate-limit:%s] %s -> %.0f秒待機して再試行" % (self.name, e, wait))
                time.sleep(wait)
            except BackendError as e:
                if not self.advance():
                    raise RuntimeError("全バックエンドが利用できません: %s" % e)


# ---------------------------------------------------------------- 入出力補助

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))


def _resolve_one(path):
    """1つのパスを解決する。カレント → toolsフォルダ → ワークスペースルート の順で探す。"""

    def _exists(p):
        return os.path.isfile(p) or os.path.isdir(p)

    if _exists(path):
        return path
    ws_root = os.path.dirname(SCRIPT_DIR)
    for base in (SCRIPT_DIR, ws_root):
        alt = os.path.join(base, path)
        if _exists(alt):
            return alt
    raise SystemExit(
        "入力が見つかりません: %s\n(カレント / %s / %s のいずれでも確認できませんでした)"
        % (path, SCRIPT_DIR, ws_root)
    )


def load_target_lines(cfg_path=None):
    """scan_target.txt の有効行(コメント・空行除く)を既定ターゲットとして返す。"""
    if cfg_path is None:
        cfg_path = os.path.join(SCRIPT_DIR, "scan_target.txt")
    if not os.path.exists(cfg_path):
        return []
    out = []
    with open(cfg_path, encoding="utf-8-sig") as fh:
        for line in fh:
            s = line.strip()
            if not s or s.startswith("#"):
                continue
            out.append(s)
    return out


def collect_inputs(path=""):
    """対象パス(ファイルorフォルダ)を解決し、.md/.txt のリストを返す。
    未指定なら scan_target.txt の記載に従う。"""
    if path:
        raw_targets = [path]
    else:
        raw_targets = load_target_lines()
        if not raw_targets:
            raise SystemExit(
                "対象が指定されていません。\n"
                "--input でパスを渡すか、tools/scan_target.txt に対象パスを記載してください。\n"
                "(フォルダを指定すると中の .md/.txt 全部が対象になります)"
            )
    files = []
    seen = set()
    for t in raw_targets:
        t = _resolve_one(t)
        if os.path.isfile(t):
            cand = [t]
        elif os.path.isdir(t):
            cand = [os.path.join(t, n) for n in sorted(os.listdir(t))
                    if n.lower().endswith((".md", ".txt")) and not n.startswith(".")]
        else:
            raise SystemExit("入力が見つかりません: %s" % t)
        for f in cand:
            af = os.path.abspath(f)
            if af not in seen:
                seen.add(af)
                files.append(f)
    if not files:
        raise SystemExit("対象の .md/.txt ファイルがありません")
    return files


# ---------------------------------------------------------------- メイン

def main():
    ap = argparse.ArgumentParser(description="盗作スキャナー (serper / duckduckgo)")
    ap.add_argument("--input", default="", help="原稿ファイルまたはフォルダ(.md/.txt)。未指定なら scan_target.txt に従う")
    ap.add_argument("--backend", default="auto", choices=["auto", "serper", "ddg"], help="検索バックエンド (default: auto)")
    ap.add_argument("--api-key", default=os.environ.get("SERPER_API_KEY"), help="serper.dev APIキー")
    ap.add_argument("--dry-run", action="store_true", help="APIを呼ばずに対象数と見積もりだけ表示")
    ap.add_argument("--min-len", type=int, default=15, help="チェック対象の最短文字数 (default 15)")
    ap.add_argument("--max-query-len", type=int, default=50, help="検索クエリに使う最大文字数 (default 50)")
    ap.add_argument("--num", type=int, default=5, help="1クエリの取得件数 (default 5)")
    ap.add_argument("--delay", type=float, default=0.3, help="基本リクエスト間隔秒。DDG使用時は自動的に4秒以上になる (default 0.3)")
    ap.add_argument("--limit", type=int, default=0, help="最大クエリ数 (0=無制限)")
    ap.add_argument("--out-dir", default="scan_results", help="出力先フォルダ")
    ap.add_argument("--no-resume", action="store_true", help="前回の進捗を引き継がない")
    args = ap.parse_args()

    files = collect_inputs(args.input)
    chunks = []
    seen_files = []
    for f in files:
        with open(f, encoding="utf-8-sig") as fh:
            raw = fh.read()
        before = len(chunks)
        chunks.extend(to_sentences(clean_text(raw), args.min_len, os.path.basename(f)))
        seen_files.append("%s (%d文)" % (os.path.basename(f), len(chunks) - before))
    total_chars = sum(len(c["text"]) for c in chunks)

    runner = Runner(args.backend, args.api_key)

    print("=== 盗作スキャナー ===")
    for s in seen_files:
        print("  対象: %s" % s)
    print("チェック対象文: %d 文（対象文合計 約%s字 ※空白・見出し等を除く。原稿全体の文字数ではない）" % (len(chunks), format(total_chars, ",")))
    print("バックエンドチェーン: %s" % " -> ".join(runner.chain))

    queries = []
    qmap = {}
    for c in chunks:
        q = make_query(c["text"], args.max_query_len)
        h = hashlib.md5(q.encode("utf-8")).hexdigest()
        if h in qmap:
            continue
        qmap[h] = True
        queries.append({"hash": h, "query": q, "chunk": c})

    planned = len(queries) if args.limit == 0 else min(args.limit, len(queries))
    est_sec = int(planned * (runner.delay_for(args.delay) + 1.8))

    print("チェック対象(重複除外後): %d クエリ" % planned)
    print("見積もり時間: 約%d分" % max(1, est_sec // 60))
    print("サンプルクエリ:")
    for item in queries[:5]:
        print("   %s" % item["query"])

    if args.dry_run:
        print("[dry-run] API呼び出しは行いません。ここで終了します。")
        return

    os.makedirs(args.out_dir, exist_ok=True)
    state_path = os.path.join(args.out_dir, "state.json")
    state = {}
    if not args.no_resume and os.path.exists(state_path):
        with open(state_path, encoding="utf-8") as fh:
            state = json.load(fh).get("results", {})
        print("再開: 前回完了済み %d 件を読み込みました" % len(state))

    todo = [q for q in queries if q["hash"] not in state]
    if args.limit > 0:
        idx_limit = queries[args.limit - 1]["hash"] if args.limit <= len(queries) else None
        todo = [q for q in todo if (idx_limit is None or queries.index(q) < args.limit)]

    results = dict(state)
    counts = {"要確認": 0, "参考": 0, "情報": 0, "OK": 0}
    done = 0
    consec_fail = 0
    started = time.time()

    def save_state():
        tmp = state_path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump({"results": results}, fh, ensure_ascii=False)
        os.replace(tmp, state_path)

    try:
        for item in todo:
            h = item["hash"]
            chunk = item["chunk"]["text"]
            try:
                used_backend, hits = runner.search_fallback(item["query"], args.num)
                consec_fail = 0
            except RuntimeError as e:
                consec_fail += 1
                print("\n[skip] 取得に失敗したためスキップ: %s (%s)" % (chunk[:30], e))
                if consec_fail >= 5:
                    save_state()
                    raise SystemExit("\n連続失敗のため中断しました。進捗保存済み。時間をおいて再実行してください。")
                time.sleep(runner.delay_for(args.delay))
                continue

            category = "OK"
            classified = []
            for r in hits or []:
                page_text = r["title"] + " " + r["snippet"]
                label = classify(r["url"])
                if overlap_hit(chunk, page_text):
                    cat = "参考" if label == "Wikipedia" else "要確認"
                else:
                    cat = "情報"
                classified.append({"url": r["url"], "title": r["title"], "label": label, "cat": cat})
            if any(x["cat"] == "要確認" for x in classified):
                category = "要確認"
            elif any(x["cat"] == "参考" for x in classified):
                category = "参考"
            elif classified:
                category = "情報"

            results[h] = {
                "query": item["query"],
                "source": item["chunk"]["source"],
                "chunk": chunk,
                "category": category,
                "backend": used_backend,
                "hits": classified[:3],
            }
            counts[category] += 1
            done += 1
            if done % 10 == 0:
                elapsed = time.time() - started
                eta = int(elapsed / done * (len(todo) - done))
                save_state()
                print("[%d/%d] 要確認=%d 参考=%d 情報=%d OK=%d | %s | 残り約%d分"
                      % (done, len(todo), counts["要確認"], counts["参考"], counts["情報"], counts["OK"],
                         ",".join("%s=%d" % kv for kv in runner.stats.items()), max(0, eta // 60)))
            time.sleep(runner.delay_for(args.delay))
    except KeyboardInterrupt:
        print("\n中断しました。進捗は保存済みです(--no-resumeを付けず再実行で続きから)。")
    finally:
        save_state()

    write_report(args.out_dir, results, counts, files, len(chunks), len(results), runner.stats)
    print("\n=== 完了 ===")
    print("要確認=%d / 参考=%d / 情報=%d / OK=%d" % (counts["要確認"], counts["参考"], counts["情報"], counts["OK"]))
    print("使用バックエンド: %s" % ", ".join("%s=%d件" % kv for kv in runner.stats.items()))
    print("レポート: %s" % os.path.join(args.out_dir, "report.md"))


def write_report(out_dir, results, counts, files, total_sents, checked, backend_stats=None):
    path = os.path.join(out_dir, "report.md")
    csv_path = os.path.join(out_dir, "queries.csv")

    order = {"要確認": 0, "参考": 1, "情報": 2, "OK": 3}
    rows = sorted(results.values(), key=lambda r: order.get(r.get("category", "OK"), 9))

    with open(csv_path, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["category", "source", "backend", "query", "top_url", "top_title"])
        for r in rows:
            top = r["hits"][0] if r["hits"] else {}
            w.writerow([r.get("category"), r.get("source"), r.get("backend", ""), r.get("query"), top.get("url", ""), top.get("title", "")])

    with open(path, "w", encoding="utf-8") as fh:
        fh.write("# 盗作スキャンレポート\n\n")
        fh.write("- 日時: %s\n" % datetime.now().strftime("%Y-%m-%d %H:%M"))
        fh.write("- 対象: %s\n" % ", ".join(os.path.basename(f) for f in files))
        fh.write("- 総文数: %s / チェック済み: %s\n" % (format(total_sents, ","), format(checked, ",")))
        if backend_stats:
            fh.write("- 使用バックエンド: %s\n" % ", ".join("%s=%d件" % kv for kv in sorted(backend_stats.items())))
        fh.write("- 結果: **要確認 %d** / 参考 %d / 情報 %d / OK %d\n" % (
            counts["要確認"], counts["参考"], counts["情報"], counts["OK"]))
        fh.write("\n> 「要確認」= スニペット内に本文と一致する表現あり。「情報」= 検索ヒットはあるが一致表現なし。\n")
        fh.write("> 判定は目視で行ってください。慣用句・定型表現の一致は問題ありません。\n\n")

        for level, heading in (("要確認", "## 要確認(実一致あり)"), ("参考", "## 参考(Wikipedia等)")):
            items = [r for r in rows if r.get("category") == level]
            fh.write("%s (%d件)\n\n" % (heading, len(items)))
            if not items:
                fh.write("(なし)\n\n")
            for i, r in enumerate(items, 1):
                fh.write("%d. `%s`\n" % (i, r["chunk"][:80]))
                fh.write("   - 出典: %s / backend: %s / クエリ: %s\n" % (
                    r.get("source"), r.get("backend", "-"), r.get("query")))
                for h in r["hits"]:
                    if h["cat"] in ("要確認", "参考"):
                        fh.write("   - [%s] %s — %s\n" % (h["label"], h["url"], h["title"]))
                fh.write("\n")


if __name__ == "__main__":
    main()

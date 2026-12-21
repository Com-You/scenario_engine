"""返却期限: 開発用ソースを単一HTMLへまとめる。

``index.html`` の開発用参照タグを ``<style>`` / ``<script>`` へ置換し、
外部参照が残っていないことを検証して ``dist/return-deadline.html`` へ書き出す。

使い方: python horror/return-deadline/build.py [--out <path>]
"""

from __future__ import annotations

import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent

LINK_TAG = re.compile(r"<link\b[^>]*>", re.IGNORECASE)
SCRIPT_TAG = re.compile(r"<script\b[^>]*>\s*</script\s*>", re.IGNORECASE)
SRC_ATTR = re.compile(r"\bsrc\s*=\s*([\"'])(.*?)\1", re.IGNORECASE)
HREF_ATTR = re.compile(r"\bhref\s*=\s*([\"'])(.*?)\1", re.IGNORECASE)
REL_ATTR = re.compile(r"\brel\s*=\s*([\"'])(.*?)\1", re.IGNORECASE)
LOCAL_PREFIX = "src/"

EXTERNAL_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("script src", re.compile(r"<script\b[^>]*\bsrc\s*=", re.IGNORECASE)),
    ("link href", re.compile(r"<link\b[^>]*\bhref\s*=", re.IGNORECASE)),
    ("external src", re.compile(r"\bsrc\s*=\s*[\"']?(?:https?:)?//", re.IGNORECASE)),
    ("external href", re.compile(r"\bhref\s*=\s*[\"']?(?:https?:)?//", re.IGNORECASE)),
    ("external url()", re.compile(r"url\(\s*[\"']?(?:https?:)?//", re.IGNORECASE)),
    ("@import", re.compile(r"@import\b", re.IGNORECASE)),
)

HTML_COMMENT = re.compile(r"<!--.*?-->", re.DOTALL)

CSP_META = re.compile(
    r"<meta\s+http-equiv=\"Content-Security-Policy\"\s+content=\"[^\"]*\"\s*/?>",
    re.IGNORECASE,
)

DIST_CSP = (
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '
    "script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; "
    "connect-src 'none'; form-action 'none'; base-uri 'none'\">"
)


def read_utf8(path: Path) -> str:
    """UTF-8（BOM なし）で読み込む。

    Args:
        path: 読み込むパス。

    Returns:
        ファイル内容。

    Raises:
        OSError: 読み込めない場合。
        ValueError: BOM 付き・UTF-8 でない場合。
    """
    raw = path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        raise ValueError(f"BOM 付きのファイルは使えません: {path}")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError(f"UTF-8 で読み込めません: {path}") from exc


def assert_no_external_references(html: str) -> None:
    """最終 HTML に外部参照が残っていないことを検証する。

    Args:
        html: 検証する HTML。

    Raises:
        ValueError: 外部参照が残っている場合。
    """
    visible = HTML_COMMENT.sub("", html)
    for label, pattern in EXTERNAL_PATTERNS:
        match = pattern.search(visible)
        if match is not None:
            excerpt = match.group(0)[:80]
            raise ValueError(f"単一HTMLに外部参照が残っています（{label}）: {excerpt!r}")


def collect_inline_targets(html: str) -> list[tuple[int, int, str, str]]:
    """index.html のローカル参照タグを文書順に収集する。

    ``<link rel="stylesheet" href="src/...">`` と
    ``<script src="src/..."></script>`` のみを対象にする。外部参照や
    インライン化できない link は ValueError にする。

    Args:
        html: index.html の内容。

    Returns:
        ``(開始位置, 終了位置, ラッパー, 相対パス)`` のリスト。
        ラッパーは ``style`` または ``script``。

    Raises:
        ValueError: 外部参照・非 stylesheet の link がある場合。
    """
    targets: list[tuple[int, int, str, str]] = []
    for match in LINK_TAG.finditer(html):
        tag = match.group(0)
        href = HREF_ATTR.search(tag)
        if href is None:
            continue
        rel = REL_ATTR.search(tag)
        rel_values = rel.group(2).lower().split() if rel else []
        if "stylesheet" not in rel_values:
            raise ValueError(f"インライン化できない link タグです: {tag[:80]!r}")
        rel_path = href.group(2)
        if not rel_path.startswith(LOCAL_PREFIX):
            raise ValueError(f"外部参照は単一HTMLにできません: {tag[:80]!r}")
        targets.append((match.start(), match.end(), "style", rel_path))
    for match in SCRIPT_TAG.finditer(html):
        tag = match.group(0)
        src = SRC_ATTR.search(tag)
        if src is None:
            continue
        rel_path = src.group(2)
        if not rel_path.startswith(LOCAL_PREFIX):
            raise ValueError(f"外部参照は単一HTMLにできません: {tag[:80]!r}")
        targets.append((match.start(), match.end(), "script", rel_path))
    targets.sort(key=lambda item: item[0])
    return targets


def build_single_html(source_dir: Path, *, output: Path | None = None) -> str:
    """開発用ソース一式を単一HTMLへインライン化する。

    Args:
        source_dir: index.html と src/ を含むディレクトリ。
        output: 書き出し先。None なら書き出さない。

    Returns:
        インライン化した HTML。

    Raises:
        OSError: 参照ファイルを読み込めない場合。
        ValueError: 参照タグが無い・重複、終了タグの混入、外部参照の残存、
            または参照先が ``src/`` の外を指す場合。
    """
    html = read_utf8(source_dir / "index.html")
    targets = collect_inline_targets(html)
    if not targets:
        raise ValueError("index.html にインライン化対象のローカル参照タグがありません")
    parts: list[str] = []
    cursor = 0
    src_root = (source_dir / "src").resolve()
    for start, end, wrapper, rel_path in targets:
        target_path = (source_dir / rel_path).resolve()
        if not target_path.is_relative_to(src_root):
            raise ValueError(f"参照先が src/ の外を指しています: {rel_path}")
        content = read_utf8(target_path)
        closing = f"</{wrapper}"
        if closing in content.lower():
            raise ValueError(f"{rel_path} に終了タグ {closing} が含まれています")
        parts.append(html[cursor:start])
        parts.append(f"<{wrapper}>\n{content}\n</{wrapper}>")
        cursor = end
    parts.append(html[cursor:])
    html = "".join(parts)
    if len(CSP_META.findall(html)) != 1:
        raise ValueError("index.html に CSP meta がちょうど1つ必要です")
    html = CSP_META.sub(DIST_CSP, html, count=1)
    assert_no_external_references(html)
    if output is not None:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(html.encode("utf-8"))
    return html


def main() -> None:
    """CLI エントリ。単一HTMLを生成して保存先を表示する。"""
    parser = argparse.ArgumentParser(description="返却期限を単一HTMLへビルドする")
    parser.add_argument("--out", type=Path, default=ROOT / "dist" / "return-deadline.html")
    args = parser.parse_args()
    html = build_single_html(ROOT, output=args.out)
    print(f"保存: {args.out}（{len(html.encode('utf-8'))} バイト）")


if __name__ == "__main__":
    main()

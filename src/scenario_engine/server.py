"""検証プロトタイプ用UIサーバ（標準ライブラリのみ）。

起動: python -m scenario_engine.server [--port 8765]
画面は src/scenario_engine/ui/index.html を返す。
"""

import argparse
import json
import os
import random
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from scenario_engine.world import SettingsError, WorldOrchestrator, part1_preset
from scenario_engine.world.actors import (
    CharacterAgent,
    OpenAICompatibleActor,
    OpenCodeCLIActor,
    OpenCodeCLILineWriter,
    TemplateActor,
    char_seed,
    resolve_llm_config,
    resolve_opencode_cli,
)
from scenario_engine.world.sim import WorldSettings

_lock = threading.Lock()
_actor_mode = "template"
_llm_lines = False


def _make_line_writer() -> OpenCodeCLILineWriter | None:
    """LLMモードかつ台詞書き換えONのときだけライターを作る。"""
    if _actor_mode == "llm" and _llm_lines:
        return OpenCodeCLILineWriter()
    return None


def _make_agents(settings: WorldSettings, mode: str) -> dict[str, CharacterAgent]:
    """キャラごとに専用エージェントを作る（モデル指定はキャラ設定から）。

    llm モードは opencode CLI があれば従来の CLI 役、無ければ
    OpenAI 互換 API（LM Studio 等）の役をキャラごとに作る。
    """
    agents: dict[str, CharacterAgent] = {}
    has_cli = mode == "llm" and resolve_opencode_cli() is not None
    for ch in settings.characters:
        backend: TemplateActor | OpenCodeCLIActor | OpenAICompatibleActor
        if mode == "llm":
            fallback = TemplateActor(random.Random(char_seed(settings.seed + 999, ch.id)))
            if has_cli:
                backend = OpenCodeCLIActor(fallback)
            else:
                config = resolve_llm_config()
                backend = OpenAICompatibleActor(
                    fallback,
                    config["base_url"],
                    config["model"],
                    config["timeout_sec"],
                    api_key=config["api_key"],
                )
        else:
            backend = TemplateActor(random.Random(char_seed(settings.seed, ch.id)))
        agents[ch.id] = CharacterAgent(ch.id, backend, ch.model)
    return agents


def _payload() -> dict:
    """状態応答（設定・状態・行動役モードと統計）。"""
    agg = {"calls": 0, "llm_ok": 0, "fallback": 0}
    for agent in _sim.agents.values():
        for key in agg:
            agg[key] += int(getattr(agent.backend, "stats", {}).get(key, 0))
    return {
        "schema_version": 1,
        "settings": _sim.settings.to_dict(),
        "state": _sim.state_dict(),
        "actor_mode": _actor_mode,
        "llm_lines": _llm_lines,
        "actor_stats": agg if _actor_mode == "llm" else None,
    }


_sim = WorldOrchestrator(part1_preset(seed=42), actor=None)
_UI_PATH = Path(__file__).resolve().parent / "ui" / "index.html"
_RUNS_DIR = Path("data/runs")
# LLM実行中（数十秒〜数分）でも状態参照が固まらないよう、直近の応答を保持する。
_cached_payload: dict | None = _payload()
_busy = False


_cached_povs: dict[str, dict] = {}


def _refresh_cache() -> dict:
    """現在の payload を作り直してキャッシュし、busy フラグと一緒に返す。"""
    global _cached_payload, _cached_povs
    _cached_payload = {**_payload(), "busy": _busy}
    _cached_povs = {cid: _sim.pov_dict(cid) for cid in _sim.characters}
    return _cached_payload


def _json(handler: BaseHTTPRequestHandler, payload: object, status: int = 200) -> None:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


class Handler(BaseHTTPRequestHandler):
    """APIハンドラ。"""

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002 - stdlib signature
        """抑制する（検証用サーバのログを簡素に保つ）。"""

    def _discard_body(self) -> None:
        """早期エラー応答の前に要求ボディを読み切る。

        未読のボディを残したまま接続を閉じるとクライアント側が
        接続リセット（WinError 10053）で失敗することがあるため。
        フレーミングが曖昧なとき（Transfer-Encoding あり・Content-Length が
        複数／不正／範囲外）は読まずに接続を閉じ、keep-alive を続けない。
        """
        if self.headers.get("Transfer-Encoding") is not None:
            self.close_connection = True
            return
        lengths = self.headers.get_all("Content-Length") or []
        if len(lengths) > 1:
            self.close_connection = True
            return
        try:
            length = int(lengths[0]) if lengths else 0
        except ValueError:
            self.close_connection = True
            return
        if not 0 <= length <= 1024 * 1024:
            self.close_connection = True
            return
        try:
            if length:
                self.rfile.read(length)
        except (OSError, ValueError):
            # 読み捨て自体の失敗は応答を妨げない。接続だけ閉じる。
            self.close_connection = True

    def _guard(self, require_origin: bool = False) -> bool:
        """Host/Origin がこのサーバ自身を指しているか検証する（DNSリバインディング・CSRF対策）。"""
        host = (self.headers.get("Host") or "").strip()
        origin = (self.headers.get("Origin") or "").strip()
        allowed_hosts = {"127.0.0.1", "localhost", "[::1]"}
        host_name = host.rsplit(":", 1)[0] if host else ""
        if not host or (host_name not in allowed_hosts and not host_name.startswith("[::1")):
            self._discard_body()
            _json(self, {"error": "不正なHostです"}, 403)
            return False
        if require_origin and not origin:
            self._discard_body()
            _json(self, {"error": "Originが必要です"}, 403)
            return False
        if origin:
            parsed = urlparse(origin)
            if parsed.scheme not in ("http", "https") or parsed.netloc != host:
                self._discard_body()
                _json(self, {"error": "不正なOriginです"}, 403)
                return False
        return True

    def do_GET(self) -> None:  # noqa: N802 - stdlib signature
        """GET ルーティング。"""
        if not self._guard():
            return
        path = self.path.split("?")[0]
        if path == "/":
            body = _UI_PATH.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/api/state":
            if _lock.acquire(blocking=False):
                try:
                    _json(handler=self, payload=_refresh_cache())
                finally:
                    _lock.release()
            else:
                # LLM実行中などロックが取れない場合は直近キャッシュを返す（固まらせない）
                _json(handler=self, payload=_cached_payload or {"busy": True})
            return
        if path.startswith("/api/pov/"):
            cid = path[len("/api/pov/") :]
            if _lock.acquire(blocking=False):
                try:
                    if cid not in _sim.characters:
                        _json(self, {"error": "キャラクターが見つかりません"}, 404)
                        return
                    _json(self, _sim.pov_dict(cid))
                finally:
                    _lock.release()
            else:
                cached = _cached_povs.get(cid)
                if cached is not None:
                    _json(self, cached)
                else:
                    _json(self, {"error": "実行中です。少し待ってください"}, 503)
            return
        if path == "/api/runs":
            files = sorted(_RUNS_DIR.glob("run_*")) if _RUNS_DIR.exists() else []
            _json(self, {"runs": [f.name for f in files]})
            return
        if path.startswith("/api/runs/"):
            name = Path(path[len("/api/runs/") :]).name
            target = _RUNS_DIR / name
            if not target.exists() or target.suffix not in (".json", ".md"):
                _json(self, {"error": "ファイルが見つかりません"}, 404)
                return
            body = target.read_bytes()
            self.send_response(200)
            self.send_header(
                "Content-Type",
                "application/json; charset=utf-8"
                if target.suffix == ".json"
                else "text/markdown; charset=utf-8",
            )
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        _json(self, {"error": "ファイルが見つかりません"}, 404)

    def do_POST(self) -> None:  # noqa: N802 - stdlib signature
        """POST ルーティング（step / reset / save / actor）。"""
        global _sim, _actor_mode, _busy, _cached_payload, _llm_lines
        if not self._guard(require_origin=True):
            return
        ctype = (self.headers.get("Content-Type") or "").lower()
        if not ctype.startswith("application/json"):
            self._discard_body()
            _json(self, {"error": "Content-Type は application/json で指定してください"}, 415)
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            # ボディ長が不明なので読み切れない。接続を閉じて残データの混入を防ぐ。
            self.close_connection = True
            _json(self, {"error": "Content-Length が不正です"}, 400)
            return
        if length < 0 or length > 1024 * 1024:
            # 上限超過は読み捨てない（消費コストをかけない）。接続は閉じる。
            self.close_connection = True
            _json(self, {"error": "リクエストが大きすぎます"}, 413)
            return
        raw = self.rfile.read(length) if length else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            _json(self, {"error": "JSONの形式が正しくありません"}, 400)
            return
        if not isinstance(payload, dict):
            _json(self, {"error": "リクエストはJSONオブジェクトで指定してください"}, 400)
            return
        path = self.path.split("?")[0]
        with _lock:
            if path == "/api/actor":
                mode = str(payload.get("mode", "template"))
                if mode not in ("template", "llm"):
                    _json(self, {"error": "行動役の指定が不正です（template / llm）"}, 400)
                    return
                _actor_mode = mode
                if "lines" in payload:
                    _llm_lines = bool(payload.get("lines"))
                _sim.set_agents(_make_agents(_sim.settings, mode))
                _sim.line_writer = _make_line_writer()
                _json(self, _refresh_cache())
                return
            if path == "/api/step":
                n_raw = payload.get("n", 1)
                if isinstance(n_raw, bool) or not isinstance(n_raw, int):
                    _json(self, {"error": "n は整数で指定してください"}, 400)
                    return
                n = n_raw
                # LLMモードでは1tickが数十秒かかるため一括上限を絞る（固まり対策）
                cap = 3 if _actor_mode == "llm" else 100
                n = max(1, min(n, cap))
                _busy = True
                if _cached_payload is not None:
                    _cached_payload = {**_cached_payload, "busy": True}
                try:
                    _sim.run(n)
                except Exception as exc:  # noqa: BLE001 - 進行失敗をJSONで返す
                    _busy = False
                    _json(self, {"error": f"進行に失敗しました: {exc}"}, 500)
                    _refresh_cache()
                    return
                _busy = False
                _json(self, _refresh_cache())
                return
            if path == "/api/reset":
                try:
                    settings = WorldSettings.from_dict(payload.get("settings", {}))
                    new_sim = WorldOrchestrator(
                        settings, agents=_make_agents(settings, _actor_mode)
                    )
                except (SettingsError, TypeError, ValueError) as exc:
                    _json(self, {"error": str(exc)}, 400)
                    return
                _sim = new_sim
                _sim.line_writer = _make_line_writer()
                _json(self, _refresh_cache())
                return
            if path == "/api/save":
                try:
                    json_path, md_path = _sim.save_run(_RUNS_DIR)
                except OSError as exc:
                    _json(self, {"error": f"保存に失敗しました: {exc}"}, 500)
                    return
                _json(self, {"json": str(json_path), "markdown": str(md_path)})
                return
        _json(self, {"error": "ファイルが見つかりません"}, 404)


def main() -> None:
    """サーバを起動する。"""
    parser = argparse.ArgumentParser(description="検証プロトタイプUIサーバ")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if (
        args.host not in ("127.0.0.1", "localhost", "::1")
        and os.environ.get("SCENARIO_ALLOW_NONLOOPBACK") != "1"
    ):
        print(
            "[warn] 非loopbackバインドには SCENARIO_ALLOW_NONLOOPBACK=1 が必要です。"
            "127.0.0.1 に戻します"
        )
        args.host = "127.0.0.1"
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"http://{args.host}:{args.port}/")
    server.serve_forever()


if __name__ == "__main__":
    main()

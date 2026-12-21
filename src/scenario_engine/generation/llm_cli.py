"""生成境界（LLM CLI の実行と応答抽出）。

サブプロセスは引数配列・shell なしで起動し、子プロセスの環境変数は
許可リストだけに絞る。応答はテキストイベントのみを集める。
"""

from __future__ import annotations

import json
import math
import os
import re
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import IO, Protocol
from urllib.parse import urlsplit

from scenario_engine.generation.models import GenerationRequest

ALLOWED_ENV_NAMES = (
    "PATH",
    "SystemRoot",
    "SystemDrive",
    "ComSpec",
    "PATHEXT",
    "TEMP",
    "TMP",
    "HOME",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "PROGRAMDATA",
    "LANG",
    "SCENARIO_OPENCODE_CLI",
    "OPENCODE_MODEL",
    "SCENARIO_MODEL",
)
WORK_CONFIG_NAME = "opencode.json"
DENIED_TOOL_PERMISSIONS = ("bash", "edit", "write", "webfetch", "external_directory")
STDOUT_BYTES_MAX = 1024 * 1024
LLM_RESPONSE_BYTES_MAX = 256 * 1024
_READ_CHUNK_BYTES = 64 * 1024
_WAIT_POLL_INTERVAL = 0.05
_THREAD_JOIN_TIMEOUT = 5.0
_STOP_WAIT_TIMEOUT = 5.0

_ALLOWED_ENV_LOOKUP = {name.upper(): name for name in ALLOWED_ENV_NAMES}
_SECRET_ENV_PATTERN = re.compile(r"(?:^|_)(?:KEY|TOKEN|SECRET|PASSWORD)$", re.IGNORECASE)


class GeneratorError(RuntimeError):
    """生成境界（CLI 実行・設定）で失敗した。"""


class GeneratorTimeoutError(GeneratorError):
    """生成 CLI の実行がタイムアウトした。"""


class Generator(Protocol):
    """生応答を返す生成器の契約。"""

    def generate(self, request: GenerationRequest, prompt: str, *, attempt: int) -> str:
        """1回分の生成を実行し、生応答テキストを返す。"""
        ...


def _is_int(value: object) -> bool:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _require_timeout(value: object) -> float:
    """タイムアウト（正の有限数）を検証して返す。"""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise GeneratorError("timeout は正の数値で指定してください")
    timeout = float(value)
    if not math.isfinite(timeout) or timeout <= 0:
        raise GeneratorError("timeout は正の有限数で指定してください")
    return timeout


def _require_args(value: object) -> list[str]:
    """引数配列（文字列の並び）を検証して返す。"""
    if isinstance(value, (str, bytes)) or not isinstance(value, Sequence):
        raise GeneratorError("args は文字列の配列で指定してください")
    args: list[str] = []
    for item in value:
        if not isinstance(item, str):
            raise GeneratorError("args の要素は文字列で指定してください")
        args.append(item)
    return args


def _require_env(value: object) -> dict[str, str]:
    """環境変数マッピングを検証してコピーを返す。"""
    if not isinstance(value, Mapping):
        raise GeneratorError("env は環境変数のマッピングで指定してください")
    env: dict[str, str] = {}
    for name, item in value.items():
        if not isinstance(name, str) or not isinstance(item, str):
            raise GeneratorError("環境変数の名前と値は文字列で指定してください")
        env[name] = item
    return env


def _drain_stdout(pipe: IO[bytes], chunks: list[bytes], exceeded: threading.Event) -> None:
    """stdout を上限付きで読み取り、累積が上限を超えたら超過を通知して終了する。"""
    total = 0
    try:
        while True:
            chunk = pipe.read(_READ_CHUNK_BYTES)
            if not chunk:
                return
            total += len(chunk)
            if total > STDOUT_BYTES_MAX:
                exceeded.set()
                return
            chunks.append(chunk)
    except (OSError, ValueError):
        # kill やパイプ close で読み取りが中断された場合は終了する。
        return


def _drain_stderr(pipe: IO[bytes]) -> None:
    """stderr を破棄しながら読み続け、パイプ詰まりによるデッドロックを防ぐ。"""
    try:
        while pipe.read(_READ_CHUNK_BYTES):
            continue
    except (OSError, ValueError):
        # kill やパイプ close で読み取りが中断された場合は終了する。
        return


def _stop_process(proc: subprocess.Popen[bytes]) -> None:
    """子プロセスを強制終了し、終了を待つ。"""
    if proc.poll() is not None:
        return
    try:
        proc.kill()
    except OSError:
        # 終了直後の競合で kill に失敗しても、下の wait で終了を確認する。
        pass
    try:
        proc.wait(timeout=_STOP_WAIT_TIMEOUT)
    except subprocess.TimeoutExpired:
        # 待機を打ち切っても finally でスレッド join とパイプ close を続ける。
        return


def _close_pipe(pipe: IO[bytes]) -> None:
    """パイプを閉じる（close 失敗で後始末や例外送出を止めない）。"""
    try:
        pipe.close()
    except (OSError, ValueError):
        # 既に閉じられている場合もあり、後始末を継続する。
        return


def run_cli(
    exe: str | Path,
    args: Sequence[str],
    *,
    timeout: float,
    cwd: str | Path | None = None,
    env: Mapping[str, str] | None = None,
) -> str:
    """CLI を引数配列・shell なしで実行し、標準出力を返す。

    子プロセスの環境変数は、``env`` が None なら許可リスト
    （``build_child_env``）だけを渡し、親環境をそのまま継承しない。
    標準出力は ``STDOUT_BYTES_MAX`` を上限として有界捕捉し、超過時は
    子プロセスを終了して ``GeneratorError`` を送出する。stderr はパイプ
    詰まりを避けるため破棄しながら読み続ける。
    子プロセス終了後もドレインスレッドが ``_THREAD_JOIN_TIMEOUT`` 内に
    終わらない場合（孫プロセスがパイプを保持している等）は、部分出力を
    成功として返さず ``GeneratorError`` を送出する。

    Args:
        exe: 実行ファイル。
        args: 引数配列（シェル文字列ではない）。
        timeout: タイムアウト秒（正の有限数）。
        cwd: 子プロセスの作業ディレクトリ。
        env: 子プロセスの環境変数。None は許可リストのみを渡す。明示した
            マッピングは許可リストを通さずそのまま子プロセスへ渡すため、
            ``os.environ`` を直接渡すと秘密系環境変数も継承される。製品
            コードでは ``build_child_env(os.environ)`` を使うこと。

    Returns:
        標準出力（UTF-8 デコード済み）。

    Raises:
        GeneratorTimeoutError: 実行がタイムアウトした場合。
        GeneratorError: 起動失敗・非0終了・出力の文字コード不正・出力が
            ``STDOUT_BYTES_MAX`` を超えた場合・出力のドレインが完了しない
            場合。タイムアウト・出力超過・非0終了・文字コード不正が既に
            判明している場合は、それらを優先して送出する。
    """
    try:
        executable = os.fspath(exe)
    except TypeError as exc:
        raise GeneratorError("exe は実行ファイルのパスで指定してください") from exc
    if not executable:
        raise GeneratorError("exe は実行ファイルのパスで指定してください")
    argv = _require_args(args)
    limit = _require_timeout(timeout)
    if cwd is not None and not isinstance(cwd, (str, Path)):
        raise GeneratorError("cwd はパスで指定してください")
    if env is None:
        child_env = build_child_env(os.environ)
    else:
        child_env = _require_env(env)
    try:
        proc = subprocess.Popen(
            [executable, *argv],
            cwd=cwd,
            env=child_env,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            shell=False,
            bufsize=0,
        )
    except OSError as exc:
        raise GeneratorError(f"CLI を起動できません: {exc}") from exc
    stdout_pipe = proc.stdout
    stderr_pipe = proc.stderr
    if stdout_pipe is None or stderr_pipe is None:
        _stop_process(proc)
        raise GeneratorError("CLI の出力パイプを取得できません")
    stdout_chunks: list[bytes] = []
    exceeded = threading.Event()
    stdout_thread = threading.Thread(
        target=_drain_stdout,
        args=(stdout_pipe, stdout_chunks, exceeded),
        daemon=True,
    )
    stderr_thread = threading.Thread(
        target=_drain_stderr,
        args=(stderr_pipe,),
        daemon=True,
    )
    stdout_thread.start()
    stderr_thread.start()
    timed_out = False
    drain_incomplete = False
    try:
        deadline = time.monotonic() + limit
        while True:
            if exceeded.is_set():
                _stop_process(proc)
                break
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                timed_out = True
                _stop_process(proc)
                break
            try:
                proc.wait(timeout=min(remaining, _WAIT_POLL_INTERVAL))
                break
            except subprocess.TimeoutExpired:
                continue
    finally:
        if proc.poll() is None:
            _stop_process(proc)
        stdout_thread.join(timeout=_THREAD_JOIN_TIMEOUT)
        stderr_thread.join(timeout=_THREAD_JOIN_TIMEOUT)
        drain_incomplete = stdout_thread.is_alive() or stderr_thread.is_alive()
        _close_pipe(stdout_pipe)
        _close_pipe(stderr_pipe)
    if timed_out:
        raise GeneratorTimeoutError(f"CLI がタイムアウトしました: {limit} 秒")
    if exceeded.is_set():
        raise GeneratorError("CLI の出力が上限を超えました")
    try:
        text = b"".join(stdout_chunks).decode("utf-8")
    except UnicodeDecodeError as exc:
        raise GeneratorError("CLI の出力を UTF-8 として解釈できません") from exc
    if proc.returncode != 0:
        raise GeneratorError(f"CLI が非0で終了しました: returncode={proc.returncode}")
    if drain_incomplete:
        raise GeneratorError("CLI の出力を読み切れませんでした")
    return text.replace("\r\n", "\n").replace("\r", "\n")


def build_child_env(base: Mapping[str, str] | None = None) -> dict[str, str]:
    """子プロセスへ渡す環境変数を許可リストだけで組み立てる。

    名前の照合と秘密系の除外は大小文字非依存で行い、出力キーは許可リストの
    表記（例: ``PATH``）へ正規化する。``*_KEY|*_TOKEN|*_SECRET|*_PASSWORD``
    に該当する名前は許可リストにあっても渡さない。

    Args:
        base: 元の環境変数（None は ``os.environ``）。

    Returns:
        許可リストに含まれる変数だけの新しい辞書。

    Raises:
        GeneratorError: base がマッピングでない・名前や値が文字列でない場合。
    """
    source: Mapping[str, str] = os.environ if base is None else base
    if not isinstance(source, Mapping):
        raise GeneratorError("base は環境変数のマッピングで指定してください")
    child: dict[str, str] = {}
    for name, value in source.items():
        if not isinstance(name, str) or not isinstance(value, str):
            raise GeneratorError("環境変数の名前と値は文字列で指定してください")
        upper = name.upper()
        canonical = _ALLOWED_ENV_LOOKUP.get(upper)
        if canonical is None:
            continue
        if _SECRET_ENV_PATTERN.search(upper):
            continue
        child[canonical] = value
    return child


def extract_text_events(stdout: str) -> str:
    """``--format json`` の出力からテキストイベントだけを連結する。

    Args:
        stdout: CLI の標準出力（JSON 行の連続）。

    Returns:
        テキストイベントの連結。イベントが無ければ stdout をそのまま返す。

    Raises:
        GeneratorError: stdout が文字列でない場合。
    """
    if not isinstance(stdout, str):
        raise GeneratorError("stdout は文字列で指定してください")
    texts: list[str] = []
    for line in stdout.splitlines():
        stripped = line.strip()
        if not stripped.startswith("{"):
            continue
        try:
            event = json.loads(stripped)
        except json.JSONDecodeError:
            continue
        if not isinstance(event, dict) or event.get("type") != "text":
            continue
        part = event.get("part")
        if isinstance(part, dict) and isinstance(part.get("text"), str):
            texts.append(part["text"])
        elif isinstance(event.get("text"), str):
            texts.append(event["text"])
    return "\n".join(texts) if texts else stdout


def _remove_quietly(path: Path) -> None:
    """失敗時の一時ファイルを片付け、削除失敗は無視する（原エラーを優先）。"""
    try:
        path.unlink()
    except OSError:
        # 片付け不能でも原エラーを送出する。
        return


def write_work_config(cwd: str | Path) -> Path:
    """ツールを deny する ``opencode.json`` を作業ディレクトリへ書く。

    一意な一時ファイルへ書いてから ``os.replace`` で ``opencode.json`` を
    置き換える。既存の ``opencode.json`` がシンボリックリンクやハードリンクでも
    リンク先を書き換えず、ディレクトリエントリだけを置換する。

    Args:
        cwd: 作業ディレクトリ（無ければ親ごと作成する）。

    Returns:
        書き込んだ設定ファイルのパス。

    Raises:
        GeneratorError: cwd がパスでない場合、またはディレクトリ作成・
            書き込みに失敗した場合。
    """
    if not isinstance(cwd, (str, Path)):
        raise GeneratorError("cwd はパスで指定してください")
    directory = Path(cwd)
    try:
        directory.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        raise GeneratorError("作業ディレクトリを作成できません") from exc
    config = {
        "$schema": "https://opencode.ai/config.json",
        "permission": {
            "*": "deny",
            **{tool: "deny" for tool in DENIED_TOOL_PERMISSIONS},
        },
    }
    payload = (json.dumps(config, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    path = directory / WORK_CONFIG_NAME
    temp_path: Path | None = None
    try:
        fd, temp_name = tempfile.mkstemp(
            prefix=f".{WORK_CONFIG_NAME}.", suffix=".tmp", dir=directory
        )
        temp_path = Path(temp_name)
        with os.fdopen(fd, "wb") as handle:
            handle.write(payload)
        os.replace(temp_path, path)
    except OSError as exc:
        if temp_path is not None:
            _remove_quietly(temp_path)
        raise GeneratorError(f"{WORK_CONFIG_NAME} を書き込めません") from exc
    return path


class OpenCodeCLIGenerator:
    """opencode CLI を実行して生応答を返す生成器。

    作業ディレクトリにツールを deny する ``opencode.json`` を置き、
    ``opencode run --format json`` を引数配列で起動する。
    """

    def __init__(self, exe: str, model: str, timeout: float, cwd: str | Path) -> None:
        """初期化し、作業ディレクトリの制御設定を用意する。

        Args:
            exe: opencode CLI の実行ファイル。
            model: モデル指定（空文字は既定モデル）。
            timeout: 1回の実行のタイムアウト秒。
            cwd: 作業ディレクトリ（``run_dir/work``）。

        Raises:
            GeneratorError: 引数が不正、または設定を書き込めない場合。
        """
        if not isinstance(exe, str) or not exe.strip():
            raise GeneratorError("exe は空でない文字列で指定してください")
        if not isinstance(model, str):
            raise GeneratorError("model は文字列で指定してください")
        if not isinstance(cwd, (str, Path)):
            raise GeneratorError("cwd はパスで指定してください")
        self.exe = exe
        self.model = model
        self.timeout = _require_timeout(timeout)
        self.cwd = Path(cwd)
        try:
            self.cwd.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            raise GeneratorError(f"作業ディレクトリを作成できません: {exc}") from exc
        self.write_work_config()

    def write_work_config(self) -> Path:
        """ツールを deny する ``opencode.json`` を作業ディレクトリへ書く。

        Returns:
            書き込んだ設定ファイルのパス。

        Raises:
            GeneratorError: 書き込みに失敗した場合。
        """
        return write_work_config(self.cwd)

    def generate(self, request: GenerationRequest, prompt: str, *, attempt: int) -> str:
        """CLI を1回実行し、テキストイベントを集めた生応答を返す。

        Args:
            request: 生成リクエスト（プロンプトに反映済みのため実行では未使用）。
            prompt: 完成済みプロンプト（最終引数として渡す）。
            attempt: 試行番号（1始まり）。

        Returns:
            LLM のテキスト応答。

        Raises:
            GeneratorError: prompt / attempt が不正、または CLI 実行に失敗した場合。
        """
        if not isinstance(prompt, str) or not prompt.strip():
            raise GeneratorError("prompt は空でない文字列で指定してください")
        if not _is_int(attempt) or attempt < 1:
            raise GeneratorError("attempt は1以上の整数で指定してください")
        self.write_work_config()
        args = ["run", "--format", "json"]
        if self.model:
            args += ["--model", self.model]
        args.append(prompt)
        stdout = run_cli(
            self.exe,
            args,
            timeout=self.timeout,
            cwd=self.cwd,
            env=build_child_env(os.environ),
        )
        return extract_text_events(stdout)


class OpenAICompatibleGenerator:
    """OpenAI 互換 API（LM Studio 等）を呼ぶ生成器。

    標準ライブラリの urllib だけで POST し、応答は
    ``LLM_RESPONSE_BYTES_MAX`` を上限に読む。API キーは Authorization
    ヘッダにのみ載せ、例外メッセージには出さない。
    """

    def __init__(self, base_url: str, model: str, timeout: float, api_key: str = "") -> None:
        """初期化する。

        Args:
            base_url: OpenAI 互換 API のベースURL（例: http://127.0.0.1:1234/v1）。
            model: モデル名。
            timeout: 1回の実行のタイムアウト秒。
            api_key: API キー（空ならヘッダを付けない）。

        Raises:
            GeneratorError: base_url / model / api_key / timeout が不正な場合。
        """
        if not isinstance(base_url, str) or not base_url.strip():
            raise GeneratorError("base_url は空でない文字列で指定してください")
        normalized = base_url.strip().rstrip("/")
        parsed = urlsplit(normalized)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise GeneratorError("base_url は http(s) の URL で指定してください")
        if not isinstance(model, str):
            raise GeneratorError("model は文字列で指定してください")
        if not isinstance(api_key, str):
            raise GeneratorError("api_key は文字列で指定してください")
        self.base_url = normalized
        self.model = model
        self.timeout = _require_timeout(timeout)
        self.api_key = api_key

    def generate(self, request: GenerationRequest, prompt: str, *, attempt: int) -> str:
        """OpenAI 互換 API を1回呼び、生応答テキストを返す。

        Args:
            request: 生成リクエスト（プロンプトに反映済みのため実行では未使用）。
            prompt: 完成済みプロンプト（user メッセージとして送る）。
            attempt: 試行番号（1始まり）。

        Returns:
            LLM の応答テキスト。

        Raises:
            GeneratorError: prompt / attempt が不正、接続失敗、HTTP エラー、
                応答が上限超過・JSON 不正・テキスト無しの場合。
            GeneratorTimeoutError: 通信がタイムアウトした場合。
        """
        if not isinstance(prompt, str) or not prompt.strip():
            raise GeneratorError("prompt は空でない文字列で指定してください")
        if not _is_int(attempt) or attempt < 1:
            raise GeneratorError("attempt は1以上の整数で指定してください")
        payload = {
            "model": self.model,
            "messages": [{"role": "user", "content": prompt}],
        }
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        request_obj = urllib.request.Request(
            self.base_url + "/chat/completions",
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(request_obj, timeout=self.timeout) as response:
                raw = response.read(LLM_RESPONSE_BYTES_MAX + 1)
        except urllib.error.HTTPError as exc:
            raise GeneratorError(f"LLM API が HTTP {exc.code} で失敗しました") from exc
        except urllib.error.URLError as exc:
            if isinstance(exc.reason, TimeoutError):
                raise GeneratorTimeoutError("LLM API がタイムアウトしました") from exc
            raise GeneratorError("LLM API に接続できません") from exc
        except TimeoutError as exc:
            raise GeneratorTimeoutError("LLM API がタイムアウトしました") from exc
        except OSError as exc:
            raise GeneratorError("LLM API との通信に失敗しました") from exc
        if len(raw) > LLM_RESPONSE_BYTES_MAX:
            raise GeneratorError("LLM の応答が上限を超えました")
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise GeneratorError("LLM の応答を JSON として解釈できません") from exc
        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise GeneratorError("LLM の応答にテキストがありません") from exc
        if not isinstance(content, str):
            raise GeneratorError("LLM の応答テキストが文字列ではありません")
        return content

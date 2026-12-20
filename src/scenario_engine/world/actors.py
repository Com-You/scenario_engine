"""行動選択役（アクター）。

TemplateActor は単体で動く検証用役（ランダム＋性格重み）。
OpenCodeCLIActor は `opencode` CLI が利用できる環境でLLMに選ばせる任意アダプタ。
どちらの場合も、渡されるコンテキストはそのキャラ自身の情報だけに限定される。
"""

import json
import os
import random
import shutil
import subprocess
import zlib
from pathlib import Path
from typing import Protocol


def char_seed(base_seed: int, char_id: str) -> int:
    """キャラIDから安定な乱数シードを導出する（並び順に依存しない）。

    Args:
        base_seed: 世界の基本シード。
        char_id: キャラID。

    Returns:
        そのキャラ専用のシード値。
    """
    return base_seed * 1000003 + zlib.crc32(char_id.encode("utf-8"))


class CharacterAgent:
    """キャラ1人専用のエージェント（個別のバックエンドとモデルを持つ）。

    文脈の所有者はこのエージェントと同一キャラに固定し、他キャラの文脈で
    呼ばれることを契約違反として拒否する（知識分離の実行時担保）。
    """

    def __init__(
        self,
        character_id: str,
        backend: "TemplateActor | OpenCodeCLIActor",
        model: str = "",
    ) -> None:
        """初期化する。

        Args:
            character_id: 担当キャラのID。
            backend: 行動選択の実体（テンプレート役またはCLI役）。
            model: このキャラに使うモデル指定（空欄は既定）。
        """
        self.character_id = character_id
        self.backend = backend
        self.model = model
        self.calls = 0

    def choose_action(self, ctx: dict) -> dict:
        """自分の文脈だけで行動を選ぶ。

        Args:
            ctx: sim が作るコンテキスト一式（self.id が自分であること）。

        Returns:
            行動辞書。

        Raises:
            ValueError: 他キャラの文脈で呼ばれた場合（分離違反）。
        """
        owner = (ctx.get("self") or {}).get("id")
        if owner != self.character_id:
            raise ValueError(
                f"エージェント {self.character_id} に他キャラ {owner} の文脈は渡せません"
            )
        self.calls += 1
        if self.model and not (ctx.get("self") or {}).get("model"):
            ctx = {**ctx, "self": {**(ctx.get("self") or {}), "model": self.model}}
        result = self.backend.choose_action(ctx)
        if _action_valid(result, ctx):
            return result
        fallback = getattr(self.backend, "fallback", None)
        if fallback is not None:
            return fallback.choose_action(ctx)
        raise ValueError(f"エージェント {self.character_id} の行動が不正です: {result!r}")


def _action_valid(result: object, ctx: dict) -> bool:
    """行動辞書が文脈に対して妥当か検証する（存在しない場所・自分宛talk等を弾く）。"""
    if not isinstance(result, dict):
        return False
    kind = result.get("kind")
    if kind not in ("move", "practice", "talk", "rest"):
        return False
    place = result.get("place")
    if place not in (ctx.get("places") or []):
        return False
    if kind != "move" and place != ctx.get("place"):
        return False
    if kind == "talk" and result.get("target") not in (ctx.get("others_here") or []):
        return False
    return True


class TemplateActor:
    """テンプレート＋重み付け乱数で行動を選ぶ検証用アクター。"""

    def __init__(self, rng: random.Random) -> None:
        """初期化する。

        Args:
            rng: シミュレーションと共有する乱数（再現性のため）。
        """
        self.rng = rng
        self.stats: dict[str, int] = {"calls": 0, "llm_ok": 0, "fallback": 0}

    def choose_action(self, ctx: dict) -> dict:
        """次の行動を1つ選ぶ。

        Args:
            ctx: sim が作る、そのキャラだけのコンテキスト一式。

        Returns:
            {"kind": "move"/"practice"/"talk"/"rest", "place": ..., "target": ...}
        """
        places: list[str] = ctx["places"]
        here: str = ctx["place"]
        others_here: list[str] = ctx["others_here"]
        sociability: int = ctx["self"]["sociability"]
        goal: str = ctx["self"]["goal"]

        options: list[tuple[dict, float]] = []
        # 会話（同場所に誰かいる場合。社交性で重み付け）
        if others_here:
            target = self.rng.choice(others_here)
            options.append(
                ({"kind": "talk", "place": here, "target": target}, 1.0 + sociability / 40.0)
            )
        # 練習（目標に「勝つ」「優勝」「練習」が含まれる場合は重め）
        practice_w = 2.0 if any(k in goal for k in ("優勝", "勝つ", "練習", "強く")) else 1.0
        options.append(({"kind": "practice", "place": here, "target": None}, practice_w))
        # 移動（他地点へ。社交性が高いほど移動して話しに行く）
        other_places = [p for p in places if p != here]
        if other_places:
            dest = self.rng.choice(other_places)
            options.append(
                ({"kind": "move", "place": dest, "target": None}, 0.5 + sociability / 60.0)
            )
        options.append(({"kind": "rest", "place": here, "target": None}, 0.4))

        total = sum(w for _, w in options)
        pick = self.rng.uniform(0, total)
        acc = 0.0
        for action, w in options:
            acc += w
            if pick <= acc:
                return action
        return options[0][0]


def resolve_opencode_cli() -> str | None:
    """opencode CLI の実行ファイルを探す。

    Returns:
        見つかった実行ファイルのパス。無い場合は None。
    """
    env_path = os.environ.get("SCENARIO_OPENCODE_CLI", "")
    if env_path:
        return env_path
    found = shutil.which("opencode") or shutil.which("opencode-cli.exe")
    if found:
        return found
    local = os.environ.get("LOCALAPPDATA", "")
    if local:
        bundled = (
            Path(local) / "Programs" / "ai.opencode.desktop" / "resources" / "opencode-cli.exe"
        )
        if bundled.exists():
            return str(bundled)
    return None


def _terminate_tree(proc: subprocess.Popen) -> None:
    """タイムアウトしたCLIプロセス群を確実に終了させる。

    Args:
        proc: 終了対象のプロセス。
    """
    try:
        if os.name == "nt" and proc.pid:
            subprocess.run(
                ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
                capture_output=True,
                timeout=10,
            )
        else:
            proc.kill()
    except (OSError, subprocess.TimeoutExpired):
        pass
    try:
        proc.communicate(timeout=10)
    except (subprocess.TimeoutExpired, ValueError):
        pass


def extract_cli_texts(stdout: str) -> str:
    """`run --format json` の出力からテキスト部分だけを集める。

    Args:
        stdout: CLIの標準出力（JSON行の連続）。

    Returns:
        LLMの返答テキストを連結した文字列。
    """
    texts: list[str] = []
    for line in (stdout or "").splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        part = event.get("part") or {}
        if event.get("type") == "text" and isinstance(part.get("text"), str):
            texts.append(str(part["text"]))
    return "\n".join(texts) if texts else stdout


class LineWriter(Protocol):
    """台詞書き換え役の契約（話者本人の文脈から、その話者の行だけを書き換える）。"""

    stats: dict[str, int]

    def rewrite(self, char_id: str, pack: dict, lines: list[str]) -> list[str] | None:
        """台詞を書き換える。失敗時は None。"""
        ...


class OpenCodeCLILineWriter:
    """キャラ本人の文脈だけから、そのキャラの台詞を書き換えるLLM役。

    元の台詞の意味と結果は変えず、口調と過去への言及だけを調整する指示を出す。
    失敗・形式不正の場合は None を返し、呼び出し側がテンプレート原文を使う。
    """

    def __init__(self, timeout_sec: int = 60) -> None:
        """初期化する。

        Args:
            timeout_sec: CLI呼び出しの制限秒数。
        """
        self.timeout_sec = timeout_sec
        self.stats: dict[str, int] = {"calls": 0, "ok": 0, "fallback": 0}

    def rewrite(self, char_id: str, pack: dict, lines: list[str]) -> list[str] | None:
        """1キャラ分の台詞だけを書き換える。

        Args:
            char_id: 話者ID。
            pack: そのキャラ本人の文脈一式（build_context の結果）。
            lines: 元の台詞（行数と順序を保つ）。

        Returns:
            書き換えた台詞リスト。失敗時は None。
        """
        self.stats["calls"] += 1
        exe = resolve_opencode_cli()
        if not exe or not lines:
            self.stats["fallback"] += 1
            return None
        prompt = (
            "あなたは次のキャラクター本人の台詞だけを書き換えてください。"
            "意味と結果は変えず、口調と過去への言及だけを自然に調整してください。"
            "出力は文字列のJSON配列のみ（元の台詞と同じ行数・同じ順序）。"
            f"\nキャラクター文脈: {json.dumps(pack, ensure_ascii=False)}"
            f"\n元の台詞: {json.dumps(lines, ensure_ascii=False)}"
        )
        try:
            cmd = [exe, "run", "--format", "json"]
            model = str((pack.get("self") or {}).get("model") or "")
            if model:
                cmd += ["--model", model]
            cmd.append(prompt)
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                creationflags=(subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0),
            )
        except OSError:
            self.stats["fallback"] += 1
            return None
        try:
            stdout, _stderr = proc.communicate(timeout=self.timeout_sec)
        except subprocess.TimeoutExpired:
            _terminate_tree(proc)
            self.stats["fallback"] += 1
            return None
        if proc.returncode != 0:
            self.stats["fallback"] += 1
            return None
        reply = extract_cli_texts(stdout)
        start = reply.find("[")
        end = reply.rfind("]")
        if start == -1 or end == -1:
            self.stats["fallback"] += 1
            return None
        try:
            data = json.loads(reply[start : end + 1])
        except (json.JSONDecodeError, TypeError):
            self.stats["fallback"] += 1
            return None
        if (
            isinstance(data, list)
            and len(data) == len(lines)
            and all(isinstance(t, str) and t.strip() for t in data)
        ):
            self.stats["ok"] += 1
            return [str(t) for t in data]
        self.stats["fallback"] += 1
        return None


class OpenCodeCLIActor:
    """OpenCode CLI をサブプロセスで呼んでLLMに行動を選ばせる役。

    1回の呼び出しはステートレス（セッションを共有しない）ため、キャラ間の
    文脈漏洩は起きない。CLIが無い・失敗・JSON不正の場合は TemplateActor へ
    落とし、統計（calls / llm_ok / fallback）を持たせる。
    """

    def __init__(self, fallback: TemplateActor, timeout_sec: int = 60) -> None:
        """初期化する。

        Args:
            fallback: 失敗時に使うテンプレート役。
            timeout_sec: CLI呼び出しの制限秒数。
        """
        self.fallback = fallback
        self.timeout_sec = timeout_sec
        self.stats: dict[str, int] = {"calls": 0, "llm_ok": 0, "fallback": 0}

    def _fallback(self, ctx: dict) -> dict:
        self.stats["fallback"] += 1
        return self.fallback.choose_action(ctx)

    def choose_action(self, ctx: dict) -> dict:
        """LLMに行動を選ばせる（失敗時はテンプレート役へフォールバック）。

        Args:
            ctx: そのキャラだけのコンテキスト一式。

        Returns:
            行動辞書。形式は TemplateActor と同じ。
        """
        self.stats["calls"] += 1
        exe = resolve_opencode_cli()
        if not exe:
            return self._fallback(ctx)
        prompt = (
            "あなたは次のキャラクターとして、次の行動を1つ選んでください。"
            '出力はJSONのみ（例: {"kind":"talk","place":"部室","target":"minato"}）。'
            "説明文は付けないでください。\n" + json.dumps(ctx, ensure_ascii=False)
        )
        cmd = [exe, "run", "--format", "json"]
        model = str((ctx.get("self") or {}).get("model") or "")
        if model:
            cmd += ["--model", model]
        cmd.append(prompt)
        try:
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                creationflags=(subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0),
            )
        except OSError:
            return self._fallback(ctx)
        try:
            stdout, _stderr = proc.communicate(timeout=self.timeout_sec)
        except subprocess.TimeoutExpired:
            _terminate_tree(proc)
            return self._fallback(ctx)
        if proc.returncode != 0:
            return self._fallback(ctx)
        reply = extract_cli_texts(stdout)
        start = reply.rfind("{")
        end = reply.rfind("}")
        if start == -1 or end == -1:
            return self._fallback(ctx)
        try:
            data = json.loads(reply[start : end + 1])
        except json.JSONDecodeError:
            return self._fallback(ctx)
        if data.get("kind") in ("move", "practice", "talk", "rest") and isinstance(
            data.get("place"), str
        ):
            self.stats["llm_ok"] += 1
            return {
                "kind": data["kind"],
                "place": data["place"],
                "target": data.get("target"),
            }
        return self._fallback(ctx)

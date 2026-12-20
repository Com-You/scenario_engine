#!/usr/bin/env python3
"""汎用 Eval ランナー（Phase 1: Layer 1 / Phase 2: Layer 3 Judge）。

Python 標準ライブラリのみを使用する。CLI / HTTP アダプタで対象アプリを
呼び出し、`contains` 等の決定論アサーション（Layer 1）と、指定時のみ
Layer 3 LLM-as-a-Judge（cli/http・根拠必須・fail-closed）で採点する。
Judge 引数未指定時は Phase 1 と同一挙動になる（後方互換）。

終了コード契約:
  0 = 合格（score_pct >= min_score かつ critical リグレッションなし）
  1 = 不合格（スコア閾値未達、critical リグレッションあり、Judge 不合格、
       またはキャリブレーション一致率が --min-agreement 未満）
  2 = 設定・データセットスキーマ・アダプタ定義の異常
"""

from __future__ import annotations

import argparse
import contextlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

ASSERTION_TYPES = (
    "contains",
    "not_contains",
    "regex",
    "json_valid",
    "json_path_eq",
    "max_latency_ms",
)

FAILURE_TAGS = (
    "prompt_or_context",
    "retrieval_or_tool",
    "model_limit",
    "eval_defect",
    "latency_or_infra",
)

# 値を持つ CLI オプション（PowerShell 5.1 の引数分割で断片化した値を再結合する用）
_VALUE_OPTION_NAMES = frozenset(
    {
        "--dataset",
        "--command",
        "--url",
        "--response-field",
        "--timeout-sec",
        "--trials",
        "--min-score",
        "--compare",
        "--out-dir",
        "--judge-adapter",
        "--judge-command",
        "--judge-url",
        "--judge-rubric",
        "--judge-timeout-sec",
        "--calibrate",
        "--min-agreement",
        "--emit-reflux",
    }
)


class EvalConfigError(Exception):
    """終了コード 2 として扱う設定・スキーマ異常。"""


def _reconfigure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconf = getattr(stream, "reconfigure", None)
        if callable(reconf):
            with contextlib.suppress(AttributeError, OSError, ValueError):
                reconf(encoding="utf-8", errors="replace")


def _child_utf8_env() -> dict[str, str]:
    env = dict(os.environ)
    env.setdefault("PYTHONUTF8", "1")
    env.setdefault("PYTHONIOENCODING", "utf-8")
    return env


def split_command(command: str) -> list[str]:
    """引用符付きパスを含むコマンド文字列をトークン分割する。

    Windows パス（``C:\\Program Files\\...``）を壊さないよう、バックスラッシュは
    基本的にリテラルとして保持し、引用符だけを解釈する（`shlex` の POSIX 規則とは
    異なり、ダブルクォート内の ``\\`` をエスケープとして消費しない）。
    """
    tokens: list[str] = []
    buf: list[str] = []
    in_single = False
    in_double = False
    has_token = False
    i = 0
    while i < len(command):
        ch = command[i]
        if in_double and ch == "\\" and i + 1 < len(command) and command[i + 1] == '"':
            buf.append('"')
            has_token = True
            i += 2
            continue
        if ch == "'" and not in_double:
            in_single = not in_single
            has_token = True
            i += 1
            continue
        if ch == '"' and not in_single:
            in_double = not in_double
            has_token = True
            i += 1
            continue
        if ch in " \t\r\n" and not in_single and not in_double:
            if has_token or buf:
                tokens.append("".join(buf))
                buf = []
                has_token = False
            i += 1
            continue
        buf.append(ch)
        has_token = True
        i += 1
    if in_single or in_double:
        raise EvalConfigError("コマンド文字列の引用符が閉じられていません")
    if has_token or buf:
        tokens.append("".join(buf))
    return tokens


def resolve_python_command(tokens: list[str]) -> list[str]:
    """先頭トークンが python / python3 で PATH に無い場合、現在のインタプリタへ置換する。

    Ubuntu 等は ``python3`` のみで ``python`` が無いことがある。``--command "python app.py"`` や
    ``evals/eval-config.json`` の記述を変えずに Linux でも動かすための可搬性フォールバック。
    """
    if (
        tokens
        and tokens[0].lower() in ("python", "python3")
        and shutil.which(tokens[0]) is None
        and sys.executable
    ):
        return [sys.executable, *tokens[1:]]
    return tokens


def merge_spaced_path_tokens(tokens: list[str]) -> list[str]:
    """空白を含むパスが複数トークンに分割された場合に、実在するパスとして結合する。

    PowerShell 5.1 のネイティブ引数渡しでは、`--command` の値に含まれる引用符付き
    スペース入りパスが分割されて届くことがある（組み込み引用符が保持されない）。
    結合候補が実ファイル／フォルダとして実在する場合に限って結合するため、
    通常の引数列には影響しない。
    """
    merged: list[str] = []
    index = 0
    while index < len(tokens):
        token = tokens[index]
        if not Path(token).exists():
            joined = token
            found_end = None
            for end in range(index + 1, len(tokens)):
                joined = f"{joined} {tokens[end]}"
                if Path(joined).exists():
                    found_end = end
                    break
            if found_end is not None:
                merged.append(joined)
                index = found_end + 1
                continue
        merged.append(token)
        index += 1
    return merged


def _rejoin_spaced_option_values(argv: list[str]) -> list[str]:
    """値オプション直後の非ダッシュ断片をその値へ再結合する。

    PowerShell 5.1 のネイティブ引数渡しでは、空白を含む引用符付き値
    （例: ``--command "python C:\\Users\\A B\\app.py"``）が複数の argv 断片に
    分割されて届くことがある。オプション位置が分かっているため、後続の
    非ダッシュ断片（次のオプションまで）を元の値へ戻す。正常に 1 トークンで
    届いた値はそのまま（次のトークンは通常オプション）になる。
    """
    rejoined: list[str] = []
    index = 0
    while index < len(argv):
        token = argv[index]
        if (
            token in _VALUE_OPTION_NAMES
            and index + 1 < len(argv)
            and not argv[index + 1].startswith("-")
        ):
            parts = [argv[index + 1]]
            index += 2
            while index < len(argv) and not argv[index].startswith("-"):
                parts.append(argv[index])
                index += 1
            rejoined.append(token)
            rejoined.append(" ".join(parts))
            continue
        rejoined.append(token)
        index += 1
    return rejoined


def _validate_assertion(case_id: str, assertion: object) -> dict:
    if not isinstance(assertion, dict):
        raise EvalConfigError(
            f"ケース {case_id}: assertion はオブジェクトである必要があります"
        )
    atype = assertion.get("type")
    if atype not in ASSERTION_TYPES:
        raise EvalConfigError(
            f"ケース {case_id}: 未知のアサーション種別です: {atype!r}"
        )
    if atype in ("contains", "not_contains"):
        if not isinstance(assertion.get("value"), str):
            raise EvalConfigError(
                f"ケース {case_id}: {atype} には文字列の value が必要です"
            )
    elif atype == "regex":
        pattern = assertion.get("pattern")
        if not isinstance(pattern, str):
            raise EvalConfigError(
                f"ケース {case_id}: regex には文字列の pattern が必要です"
            )
        try:
            re.compile(pattern)
        except re.error as exc:
            raise EvalConfigError(f"ケース {case_id}: regex が不正です: {exc}") from exc
    elif atype == "json_path_eq":
        path = assertion.get("path")
        if not isinstance(path, str) or not path.strip():
            raise EvalConfigError(
                f"ケース {case_id}: json_path_eq には path が必要です"
            )
        if "value" not in assertion:
            raise EvalConfigError(
                f"ケース {case_id}: json_path_eq には value が必要です"
            )
    elif atype == "max_latency_ms":
        max_ms = assertion.get("max_ms")
        if (
            isinstance(max_ms, bool)
            or not isinstance(max_ms, (int, float))
            or max_ms < 0
        ):
            raise EvalConfigError(
                f"ケース {case_id}: max_latency_ms には 0 以上の数値 max_ms が必要です"
            )
    return assertion


def load_dataset(path: Path) -> list[dict]:
    if not path.is_file():
        raise EvalConfigError(f"データセットが見つかりません: {path}")
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise EvalConfigError(f"データセットを読めません: {path}: {exc}") from exc
    cases: list[dict] = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            raise EvalConfigError(
                f"データセット {path}:{lineno} 行目が不正な JSON です: {exc}"
            ) from exc
        if not isinstance(row, dict):
            raise EvalConfigError(
                f"ケース {lineno} 行目: 1行1ケースのオブジェクトが必要です"
            )
        case_id = row.get("id")
        if not isinstance(case_id, str) or not case_id:
            raise EvalConfigError(f"ケース {lineno} 行目: 文字列の id が必要です")
        if "input" not in row:
            raise EvalConfigError(f"ケース {case_id}: input が必要です")
        assertions = row.get("assertions")
        if not isinstance(assertions, list):
            raise EvalConfigError(f"ケース {case_id}: assertions 配列が必要です")
        row["assertions"] = [_validate_assertion(case_id, a) for a in assertions]
        cases.append(row)
    if not cases:
        raise EvalConfigError(f"データセットにケースがありません: {path}")
    return cases


def load_baseline(compare: str) -> dict[str, bool]:
    path = Path(compare)
    if path.is_dir():
        path = path / "cases.jsonl"
    if not path.is_file():
        raise EvalConfigError(f"Baseline が見つかりません: {compare}")
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise EvalConfigError(f"Baseline を読めません: {path}: {exc}") from exc
    baseline: dict[str, bool] = {}
    for lineno, line in enumerate(text.splitlines(), start=1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            raise EvalConfigError(
                f"Baseline {path}:{lineno} 行目が不正な JSON です: {exc}"
            ) from exc
        if isinstance(row, dict) and isinstance(row.get("id"), str):
            baseline[row["id"]] = row.get("passed") is True
    return baseline


def _json_path_get(data: object, path: str) -> tuple[bool, object]:
    current: object = data
    for part in path.split("."):
        if isinstance(current, dict) and part in current:
            current = current[part]
        elif isinstance(current, list):
            try:
                index = int(part)
            except ValueError:
                return False, None
            if index < 0 or index >= len(current):
                return False, None
            current = current[index]
        else:
            return False, None
    return True, current


def evaluate_assertion(assertion: dict, output: str, latency_ms: float) -> dict | None:
    """失敗時は失敗詳細 dict、合格時は None を返す。"""
    atype = assertion["type"]
    if atype == "contains":
        if assertion["value"] in output:
            return None
        return {
            "type": atype,
            "value": assertion["value"],
            "detail": "出力に含まれていません",
        }
    if atype == "not_contains":
        if assertion["value"] not in output:
            return None
        return {
            "type": atype,
            "value": assertion["value"],
            "detail": "出力に含まれています",
        }
    if atype == "regex":
        if re.search(assertion["pattern"], output):
            return None
        return {
            "type": atype,
            "pattern": assertion["pattern"],
            "detail": "出力が正規表現にマッチしません",
        }
    if atype == "json_valid":
        try:
            json.loads(output)
            return None
        except (json.JSONDecodeError, ValueError, TypeError):
            return {"type": atype, "detail": "出力が有効な JSON ではありません"}
    if atype == "json_path_eq":
        try:
            data = json.loads(output)
        except (json.JSONDecodeError, ValueError, TypeError):
            return {
                "type": atype,
                "path": assertion["path"],
                "detail": "出力が有効な JSON ではありません",
            }
        found, actual = _json_path_get(data, assertion["path"])
        if not found:
            return {
                "type": atype,
                "path": assertion["path"],
                "expected": assertion["value"],
                "detail": "パスが存在しません",
            }
        expected = assertion["value"]
        if isinstance(expected, bool) or isinstance(actual, bool):
            matched = (
                isinstance(expected, bool)
                and isinstance(actual, bool)
                and actual == expected
            )
        else:
            matched = actual == expected
        if matched:
            return None
        return {
            "type": atype,
            "path": assertion["path"],
            "expected": expected,
            "actual": actual,
            "detail": "値が一致しません",
        }
    if atype == "max_latency_ms":
        if latency_ms <= float(assertion["max_ms"]):
            return None
        return {
            "type": atype,
            "max_ms": assertion["max_ms"],
            "actual_ms": round(latency_ms, 2),
            "detail": "レイテンシ上限を超えました",
        }
    return {"type": atype, "detail": "未知のアサーション種別です"}


def input_to_string(case_input: object) -> str:
    if isinstance(case_input, str):
        return case_input
    return json.dumps(case_input, ensure_ascii=False)


def run_cli(
    tokens: list[str], case_input: object, timeout_sec: float
) -> tuple[str, float, str | None]:
    input_str = input_to_string(case_input)
    has_placeholder = any("{input}" in token for token in tokens)
    argv = [token.replace("{input}", input_str) for token in tokens]
    stdin_data = b"" if has_placeholder else input_str.encode("utf-8")
    start = time.perf_counter()
    try:
        proc = subprocess.run(
            argv,
            input=stdin_data,
            capture_output=True,
            timeout=timeout_sec,
            env=_child_utf8_env(),
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        latency_ms = (time.perf_counter() - start) * 1000.0
        raw = exc.stdout or b""
        if isinstance(raw, str):
            raw = raw.encode("utf-8")
        return (
            raw.decode("utf-8", errors="replace"),
            latency_ms,
            f"タイムアウト（{timeout_sec}秒）",
        )
    except OSError as exc:
        latency_ms = (time.perf_counter() - start) * 1000.0
        return "", latency_ms, f"コマンドを実行できません: {exc}"
    latency_ms = (time.perf_counter() - start) * 1000.0
    output = (proc.stdout or b"").decode("utf-8", errors="replace")
    if proc.returncode != 0:
        stderr_text = (proc.stderr or b"").decode("utf-8", errors="replace").strip()
        detail = f"exit code {proc.returncode}"
        if stderr_text:
            detail += f": {stderr_text[:500]}"
        return output, latency_ms, detail
    return output, latency_ms, None


def run_http(
    url: str, response_field: str, case_id: str, case_input: object, timeout_sec: float
) -> tuple[str, float, str | None]:
    payload = json.dumps(
        {"input": case_input, "case_id": case_id}, ensure_ascii=False
    ).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    start = time.perf_counter()
    try:
        with urllib.request.urlopen(request, timeout=timeout_sec) as response:
            body = response.read().decode("utf-8", errors="replace")
            status = getattr(response, "status", 200)
    except urllib.error.HTTPError as exc:
        latency_ms = (time.perf_counter() - start) * 1000.0
        try:
            body = exc.read().decode("utf-8", errors="replace")
        except (OSError, ValueError):
            body = ""
        return body, latency_ms, f"HTTP {exc.code}"
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        latency_ms = (time.perf_counter() - start) * 1000.0
        return "", latency_ms, f"HTTP 接続エラー: {exc}"
    latency_ms = (time.perf_counter() - start) * 1000.0
    if status < 200 or status >= 300:
        return body, latency_ms, f"HTTP {status}"
    try:
        data = json.loads(body)
    except (json.JSONDecodeError, ValueError, TypeError):
        return body, latency_ms, None
    if isinstance(data, dict):
        for key in dict.fromkeys([response_field, "output", "reply", "text"]):
            if key in data:
                value = data[key]
                return (
                    value
                    if isinstance(value, str)
                    else json.dumps(value, ensure_ascii=False),
                    latency_ms,
                    None,
                )
        return body, latency_ms, None
    if isinstance(data, str):
        return data, latency_ms, None
    return body, latency_ms, None


def load_common_rubric(rubric_path: str) -> object:
    """共通ルーブリック JSON を読み込む（未指定時は None）。"""
    if not rubric_path or not rubric_path.strip():
        return None
    path = Path(rubric_path)
    if not path.is_file():
        raise EvalConfigError(f"Judge ルーブリックが見つかりません: {path}")
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise EvalConfigError(f"Judge ルーブリックを読めません: {path}: {exc}") from exc
    try:
        return json.loads(text)
    except json.JSONDecodeError as exc:
        raise EvalConfigError(
            f"Judge ルーブリック {path} が不正な JSON です: {exc}"
        ) from exc


def load_calibration_labels(path: Path) -> list[dict]:
    """人手ラベル JSONL を読み込みスキーマ検証する（必須: id/input/output/human_passed）。"""
    if not path.is_file():
        raise EvalConfigError(f"キャリブレーション用ラベルが見つかりません: {path}")
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise EvalConfigError(
            f"キャリブレーション用ラベルを読めません: {path}: {exc}"
        ) from exc
    labels: list[dict] = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            raise EvalConfigError(
                f"ラベル {path}:{lineno} 行目が不正な JSON です: {exc}"
            ) from exc
        if not isinstance(row, dict):
            raise EvalConfigError(
                f"ラベル {lineno} 行目: 1行1ラベルのオブジェクトが必要です"
            )
        label_id = row.get("id")
        if not isinstance(label_id, str) or not label_id:
            raise EvalConfigError(f"ラベル {lineno} 行目: 文字列の id が必要です")
        if "input" not in row:
            raise EvalConfigError(f"ラベル {label_id}: input が必要です")
        if "output" not in row:
            raise EvalConfigError(f"ラベル {label_id}: output が必要です")
        if not isinstance(row.get("human_passed"), bool):
            raise EvalConfigError(f"ラベル {label_id}: human_passed は bool が必要です")
        labels.append(row)
    if not labels:
        raise EvalConfigError(f"ラベルにケースがありません: {path}")
    return labels


def _judge_error_result(error_type: str, detail: str) -> dict:
    return {
        "passed": False,
        "score": None,
        "reason": "",
        "failure_tag": "",
        "error_type": error_type,
        "detail": detail,
    }


def invoke_judge(
    adapter: str,
    judge_tokens: list[str],
    judge_url: str,
    timeout_sec: float,
    case_id: str,
    case_input: object,
    output: object,
    expected: object,
    rubric: object,
) -> dict:
    """Layer 3 Judge を 1 回実行し、応答契約（根拠必須）を検証して返す。

    返り値: {passed, score, reason, failure_tag, error_type, detail}。
    error_type が None でなければ契約違反／実行エラー（fail-closed 扱い）。
    """
    payload = {
        "case_id": case_id,
        "input": case_input,
        "output": output,
        "expected": expected,
        "rubric": rubric,
    }
    payload_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    if adapter == "cli":
        try:
            proc = subprocess.run(
                judge_tokens,
                input=payload_bytes,
                capture_output=True,
                timeout=timeout_sec,
                env=_child_utf8_env(),
                check=False,
            )
        except subprocess.TimeoutExpired:
            return _judge_error_result(
                "judge_error", f"Judge がタイムアウトしました（{timeout_sec}秒）"
            )
        except OSError as exc:
            return _judge_error_result(
                "judge_error", f"Judge コマンドを実行できません: {exc}"
            )
        raw_text = (proc.stdout or b"").decode("utf-8", errors="replace")
        if proc.returncode != 0:
            stderr_text = (proc.stderr or b"").decode("utf-8", errors="replace").strip()
            detail = f"Judge の終了コードが異常です: {proc.returncode}"
            if stderr_text:
                detail += f": {stderr_text[:500]}"
            return _judge_error_result("judge_error", detail)
    else:
        request = urllib.request.Request(
            judge_url,
            data=payload_bytes,
            headers={"Content-Type": "application/json; charset=utf-8"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout_sec) as response:
                raw_text = response.read().decode("utf-8", errors="replace")
                status = getattr(response, "status", 200)
        except urllib.error.HTTPError as exc:
            try:
                body = exc.read().decode("utf-8", errors="replace")
            except (OSError, ValueError):
                body = ""
            detail = f"Judge HTTP エラー: {exc.code}"
            if body.strip():
                detail += f": {body.strip()[:500]}"
            return _judge_error_result("judge_error", detail)
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            return _judge_error_result("judge_error", f"Judge HTTP 接続エラー: {exc}")
        if status < 200 or status >= 300:
            return _judge_error_result(
                "judge_error", f"Judge HTTP ステータス異常: {status}"
            )

    try:
        data = json.loads(raw_text)
    except (json.JSONDecodeError, ValueError, TypeError):
        return _judge_error_result(
            "judge_error", "Judge 応答が有効な JSON オブジェクトではありません"
        )
    if not isinstance(data, dict):
        return _judge_error_result(
            "judge_error", "Judge 応答が有効な JSON オブジェクトではありません"
        )
    passed = data.get("passed")
    if not isinstance(passed, bool):
        return _judge_error_result(
            "judge_error", "Judge 応答の passed が bool ではありません"
        )
    reason = data.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        return _judge_error_result(
            "judge_empty_reason", "Judge 応答の根拠（reason）が空です"
        )
    score = data.get("score")
    if isinstance(score, bool) or not isinstance(score, (int, float)):
        score = None
    failure_tag = data.get("failure_tag")
    if not isinstance(failure_tag, str):
        failure_tag = ""
    error_type = data.get("error_type")
    if isinstance(error_type, str) and error_type.strip():
        return {
            "passed": False,
            "score": score,
            "reason": reason.strip(),
            "failure_tag": failure_tag.strip(),
            "error_type": error_type.strip(),
            "detail": reason.strip(),
        }
    return {
        "passed": passed,
        "score": score,
        "reason": reason.strip(),
        "failure_tag": failure_tag.strip(),
        "error_type": None,
        "detail": "",
    }


def _p95(values: list[float]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = max(0, math.ceil(0.95 * len(ordered)) - 1)
    return round(ordered[index], 2)


def build_report(summary: dict, case_results: list[dict]) -> str:
    lines = [
        "# Eval Report",
        "",
        f"- run_id: `{summary['run_id']}`",
        f"- dataset: `{summary['dataset']}`",
        f"- adapter: `{summary['adapter']}` / trials: {summary['trials']}",
        f"- スコア: {summary['score_pct']}%（合格ケース {summary['passed_cases']}/{summary['total_cases']}、閾値 {summary['min_score']}%）",
        f"- pass@k: {summary['pass_at_k']}% / pass^k: {summary['pass_all_k']}%",
        f"- レイテンシ: 平均 {summary['avg_latency_ms']}ms / p95 {summary['p95_latency_ms']}ms",
        f"- 終了コード: {summary['exit_code']}",
        "",
        "## 回帰（Baseline 差分）",
        "",
    ]
    if summary["regressions"]:
        lines.extend(f"- `{item}`" for item in summary["regressions"])
    else:
        lines.append("- なし")
    lines.extend(["", "### critical 回帰", ""])
    if summary["critical_regressions"]:
        lines.extend(f"- `{item}`" for item in summary["critical_regressions"])
    else:
        lines.append("- なし")
    lines.extend(["", "## 失敗分類（failure_breakdown）", ""])
    breakdown = summary.get("failure_breakdown") or {}
    if breakdown:
        for tag, count in sorted(
            breakdown.items(), key=lambda item: (-item[1], item[0])
        ):
            lines.append(f"- `{tag}`: {count} 件")
    else:
        lines.append("- なし")
    lines.extend(["", "## 失敗ケース", ""])
    failed = [c for c in case_results if not c["passed"]]
    if not failed:
        lines.append("- なし")
    else:
        for case in failed:
            lines.append(
                f"### `{case['id']}`（category={case['category'] or '-'} / critical={str(case['critical']).lower()}）"
            )
            lines.append("")
            for failure in case["failed_assertions"] or [
                {"type": "(不明)", "detail": "失敗理由が記録されていません"}
            ]:
                lines.append(
                    f"- 失敗アサーション: `{json.dumps(failure, ensure_ascii=False)}`"
                )
            for output in case["outputs"]:
                preview = json.dumps(output, ensure_ascii=False)
                if len(preview) > 320:
                    preview = preview[:317] + "..."
                lines.append(f"- 出力: {preview}")
            lines.append("")
    return "\n".join(lines).rstrip() + "\n"


_FAILURE_TYPE_TO_TAG = {
    "max_latency_ms": "latency_or_infra",
    "adapter_error": "latency_or_infra",
    "judge_error": "eval_defect",
    "judge_empty_reason": "eval_defect",
    "json_valid": "prompt_or_context",
    "json_path_eq": "prompt_or_context",
}


def classify_case_failure(case: dict, result: dict) -> str:
    """失敗ケースを 5 分類タグへ決定論的に分類する（設計 1.4）。"""
    failures = result.get("failed_assertions") or []
    for failure in failures:
        if isinstance(failure, dict) and failure.get("failure_tag") in FAILURE_TAGS:
            return str(failure["failure_tag"])
    dataset_tag = case.get("failure_tag")
    if dataset_tag in FAILURE_TAGS:
        return str(dataset_tag)
    if failures and isinstance(failures[0], dict):
        first_type = failures[0].get("type")
        return _FAILURE_TYPE_TO_TAG.get(str(first_type), "model_limit")
    return "model_limit"


def build_reflux_markdown(failure_breakdown: dict, tag_to_case_ids: dict) -> str:
    """失敗分類集計から還流 Markdown（人間承認必須の注記付き）を構築する。"""
    lines = [
        "# Eval Failure Reflux（失敗還流ブロック）",
        "",
        "本ブロックは失敗ケースの分類集計であり、`self-improve-loop` / `knowledge` への還流起案に使う。頻出タグから根本原因を特定し、対策を起案してから人間が昇格可否を判断する。",
        "",
        "## 失敗ランキング",
        "",
    ]
    if failure_breakdown:
        lines.append("| 順位 | failure_tag | 件数 | 代表ケース ID | 推奨確認先 |")
        lines.append("|---|---|---|---|---|")
        ranked = sorted(failure_breakdown.items(), key=lambda item: (-item[1], item[0]))
        for rank, (tag, count) in enumerate(ranked, start=1):
            case_ids = tag_to_case_ids.get(tag, [])[:3]
            ids_text = (
                ", ".join(f"`{case_id}`" for case_id in case_ids) if case_ids else "-"
            )
            lines.append(
                f"| {rank} | `{tag}` | {count} | {ids_text} | `self-improve-loop` / `docs/notes/` |"
            )
    else:
        lines.append("- 失敗ケースはありません")
    lines.extend(
        [
            "",
            "## 対策起案欄",
            "",
            "- 頻出タグの根本原因（プロンプト／検索・ツール／モデル上限／評価定義／遅延・基盤のいずれか）を `self-improve-loop` の失敗パターンとして記録する",
            "- 具体策: （未記入）",
            "",
            "**注意**: 本ブロックからの `rules/`・`skills/` 本体への昇格（promote）は **人間の承認必須**（自動昇格禁止）",
            "",
        ]
    )
    return "\n".join(lines).rstrip() + "\n"


def write_reflux(path_str: str, failure_breakdown: dict, tag_to_case_ids: dict) -> None:
    reflux_path = Path(path_str)
    if reflux_path.parent and str(reflux_path.parent) not in ("", "."):
        reflux_path.parent.mkdir(parents=True, exist_ok=True)
    reflux_path.write_text(
        build_reflux_markdown(failure_breakdown, tag_to_case_ids),
        encoding="utf-8",
        newline="\n",
    )


def build_calibration_report(calibration: dict, label_results: list[dict]) -> str:
    lines = [
        "# Eval Calibration Report",
        "",
        f"- total_labeled: {calibration['total_labeled']}",
        f"- agreed: {calibration['agreed']}",
        f"- agreement_rate: {calibration['agreement_rate']}%（下限 {calibration['min_agreement']}%）",
        f"- false_positives（人手 false / Judge true）: {calibration['false_positives']}",
        f"- false_negatives（人手 true / Judge false）: {calibration['false_negatives']}",
        f"- judge_errors: {calibration['judge_errors']}",
        "",
        "## 不一致ラベル",
        "",
    ]
    disagreed = [row for row in label_results if not row["agreed"]]
    if not disagreed:
        lines.append("- なし")
    else:
        for row in disagreed:
            lines.append(
                f"- `{row['id']}`: human_passed={str(row['human_passed']).lower()} "
                f"/ judge_passed={str(row['judge_passed']).lower()} "
                f"/ judge_score={row.get('judge_score') if row.get('judge_score') is not None else '-'} "
                f"/ failure_tag={row.get('judge_failure_tag') or '-'} "
                f"/ judge_error={row['judge_error'] or '-'} / reason={row['judge_reason'] or '-'}"
            )
    return "\n".join(lines).rstrip() + "\n"


def run_calibration_mode(
    args: argparse.Namespace,
    judge_tokens: list[str],
    common_rubric: object,
    labels: list[dict],
    out_dir: Path,
) -> int:
    """人手ラベルに対する Judge キャリブレーションを実行し成果物を出力する。"""
    total_labeled = len(labels)
    agreed = 0
    false_positives = 0
    false_negatives = 0
    judge_errors = 0
    label_results: list[dict] = []
    for row in labels:
        rubric = row.get("rubric") if row.get("rubric") is not None else common_rubric
        judge = invoke_judge(
            args.judge_adapter,
            judge_tokens,
            args.judge_url,
            args.judge_timeout_sec,
            case_id=row["id"],
            case_input=row["input"],
            output=row["output"],
            expected=row.get("expected"),
            rubric=rubric,
        )
        if judge["error_type"] is not None:
            judge_errors += 1
            judge_passed = False
        else:
            judge_passed = bool(judge["passed"])
        human_passed = bool(row["human_passed"])
        is_agreed = judge_passed == human_passed
        if is_agreed:
            agreed += 1
        elif not human_passed and judge_passed:
            false_positives += 1
        elif human_passed and not judge_passed:
            false_negatives += 1
        label_results.append(
            {
                "id": row["id"],
                "human_passed": human_passed,
                "judge_passed": judge_passed,
                "passed": judge_passed,
                "agreed": is_agreed,
                "judge_error": judge["error_type"] or "",
                "judge_reason": judge["reason"],
                "judge_score": judge["score"],
                "judge_failure_tag": judge["failure_tag"],
                "human_score": row.get("human_score"),
            }
        )
    agreement_rate = (
        round((agreed / total_labeled) * 100.0, 2) if total_labeled else 0.0
    )
    exit_code = 1 if agreement_rate < args.min_agreement else 0
    calibration = {
        "total_labeled": total_labeled,
        "agreed": agreed,
        "agreement_rate": agreement_rate,
        "false_positives": false_positives,
        "false_negatives": false_negatives,
        "judge_errors": judge_errors,
        "min_agreement": args.min_agreement,
    }
    summary = {
        "run_id": uuid.uuid4().hex,
        "dataset": str(args.calibrate),
        "adapter": args.judge_adapter,
        "judge_adapter": args.judge_adapter,
        "trials": 1,
        "total_cases": total_labeled,
        "passed_cases": agreed,
        "score_pct": agreement_rate,
        "pass_at_k": agreement_rate,
        "pass_all_k": agreement_rate,
        "avg_latency_ms": 0.0,
        "p95_latency_ms": 0.0,
        "min_score": args.min_agreement,
        "regressions": [],
        "critical_regressions": [],
        "failure_breakdown": {},
        "calibration": calibration,
        "total_labeled": total_labeled,
        "agreed": agreed,
        "agreement_rate": agreement_rate,
        "false_positives": false_positives,
        "false_negatives": false_negatives,
        "judge_errors": judge_errors,
        "min_agreement": args.min_agreement,
        "exit_code": exit_code,
    }
    with (out_dir / "cases.jsonl").open("w", encoding="utf-8", newline="\n") as fh:
        for result in label_results:
            fh.write(json.dumps(result, ensure_ascii=False) + "\n")
    with (out_dir / "calibration.json").open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(calibration, ensure_ascii=False, indent=2) + "\n")
    with (out_dir / "summary.json").open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    (out_dir / "report.md").write_text(
        build_calibration_report(calibration, label_results),
        encoding="utf-8",
        newline="\n",
    )
    if args.emit_reflux:
        write_reflux(args.emit_reflux, {}, {})
    print(
        f"agreement_rate={agreement_rate} agreed={agreed}/{total_labeled} "
        f"judge_errors={judge_errors} exit_code={exit_code}"
    )
    return exit_code


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="汎用 Eval ランナー（Layer 1 決定論アサーション / Layer 3 Judge）"
    )
    parser.add_argument(
        "--dataset",
        default="",
        help="評価データセット JSONL パス（--calibrate 時を除き必須）",
    )
    parser.add_argument(
        "--adapter",
        choices=["cli", "http"],
        default="cli",
        help="対象アプリ呼び出しアダプタ（既定: cli）",
    )
    parser.add_argument(
        "--command",
        default="",
        help="CLI 実行コマンド文字列（{input} 置換可。無ければ stdin へ入力）",
    )
    parser.add_argument(
        "--url", default="", help="HTTP POST エンドポイント（http adapter 時必須）"
    )
    parser.add_argument(
        "--response-field",
        default="output",
        help="HTTP 応答 JSON から出力文字列を取り出すキー（既定: output）",
    )
    parser.add_argument(
        "--timeout-sec",
        type=float,
        default=30.0,
        help="1試行のタイムアウト秒（既定: 30）",
    )
    parser.add_argument(
        "--trials", type=int, default=1, help="ケースごとの試行回数（既定: 1）"
    )
    parser.add_argument(
        "--min-score",
        type=float,
        default=100.0,
        help="合格に必要な score_pct 下限（既定: 100）",
    )
    parser.add_argument(
        "--compare",
        default="",
        help="Baseline の cases.jsonl があるディレクトリ、または cases.jsonl パス",
    )
    parser.add_argument(
        "--allow-critical-regression",
        action="store_true",
        help="critical 回帰があっても終了コード 1 にしない",
    )
    parser.add_argument(
        "--out-dir",
        required=True,
        help="cases.jsonl / summary.json / report.md の出力ディレクトリ",
    )
    parser.add_argument(
        "--judge-adapter",
        choices=["cli", "http"],
        default="",
        help="Layer 3 Judge アダプタ（指定時のみ有効）",
    )
    parser.add_argument(
        "--judge-command",
        default="",
        help="cli Judge コマンド文字列（stdin に Judge 入力 JSON）",
    )
    parser.add_argument(
        "--judge-url",
        default="",
        help="http Judge POST エンドポイント（http judge 時必須）",
    )
    parser.add_argument(
        "--judge-rubric",
        default="",
        help="共通ルーブリック JSON パス（ケース側 rubric が無い場合に使用）",
    )
    parser.add_argument(
        "--judge-timeout-sec",
        type=float,
        default=30.0,
        help="Judge 1 回あたりのタイムアウト秒（既定: 30）",
    )
    parser.add_argument(
        "--calibrate",
        default="",
        help="人手ラベル JSONL パス（指定時は Judge キャリブレーションのみ実行）",
    )
    parser.add_argument(
        "--min-agreement",
        type=float,
        default=80.0,
        help="キャリブレーション合格に必要な一致率下限（既定: 80）",
    )
    parser.add_argument(
        "--emit-reflux", default="", help="失敗還流 Markdown の出力パス"
    )
    raw_argv = list(sys.argv[1:] if argv is None else argv)
    args, extras = parser.parse_known_args(_rejoin_spaced_option_values(raw_argv))
    if extras:
        # PowerShell 5.1 等では引用符付きスペース入りパスを含む --command 値が
        # 途中で分割され、後続断片が位置引数として届くことがある。--command への
        # 相対断片（ダッシュ始まりでないもの）だけをコマンド文字列へ戻して復元し、
        # それ以外の未知引数は従来通りエラーとする。
        dash_extras = [item for item in extras if item.startswith("-")]
        if dash_extras:
            parser.error(f"unrecognized arguments: {' '.join(dash_extras)}")
        if args.adapter == "cli" and args.command.strip():
            args.command = f"{args.command} {' '.join(extras)}"
        elif args.judge_adapter == "cli" and args.judge_command.strip():
            args.judge_command = f"{args.judge_command} {' '.join(extras)}"
        else:
            parser.error(f"unrecognized arguments: {' '.join(extras)}")
    if args.trials < 1:
        parser.error("--trials は 1 以上である必要があります")
    if not (0.0 <= args.min_score <= 100.0):
        parser.error("--min-score は 0.0〜100.0 である必要があります")
    if args.timeout_sec <= 0:
        parser.error("--timeout-sec は 0 より大きい必要があります")
    if args.judge_timeout_sec <= 0:
        parser.error("--judge-timeout-sec は 0 より大きい必要があります")
    if not (0.0 <= args.min_agreement <= 100.0):
        parser.error("--min-agreement は 0.0〜100.0 である必要があります")
    if args.judge_adapter == "cli" and not args.judge_command.strip():
        parser.error("--judge-adapter cli では --judge-command が必要です")
    if args.judge_adapter == "http":
        parsed_judge = urllib.parse.urlparse(args.judge_url)
        if parsed_judge.scheme not in ("http", "https") or not parsed_judge.netloc:
            parser.error("--judge-adapter http では http(s) の --judge-url が必要です")
    if args.calibrate:
        if not args.judge_adapter:
            parser.error("--calibrate には --judge-adapter が必要です")
        return args
    if not args.dataset.strip():
        parser.error("--dataset が必要です（--calibrate 時を除く）")
    if args.adapter == "cli" and not args.command.strip():
        parser.error("--adapter cli では --command が必要です")
    if args.adapter == "http":
        parsed = urllib.parse.urlparse(args.url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            parser.error("--adapter http では http(s) の --url が必要です")
    return args


def main(argv: list[str] | None = None) -> int:
    _reconfigure_stdio()
    args = parse_args(argv)
    try:
        judge_tokens: list[str] = []
        if args.judge_adapter == "cli":
            judge_tokens = resolve_python_command(
                merge_spaced_path_tokens(split_command(args.judge_command))
            )
            if not judge_tokens:
                raise EvalConfigError("--judge-command が空です")
        common_rubric = load_common_rubric(args.judge_rubric)
        out_dir = Path(args.out_dir)
        if args.calibrate:
            labels = load_calibration_labels(Path(args.calibrate))
            out_dir.mkdir(parents=True, exist_ok=True)
            return run_calibration_mode(
                args, judge_tokens, common_rubric, labels, out_dir
            )
        if args.adapter == "cli":
            cli_tokens = resolve_python_command(
                merge_spaced_path_tokens(split_command(args.command))
            )
            if not cli_tokens:
                raise EvalConfigError("--command が空です")
        else:
            cli_tokens = []
        cases = load_dataset(Path(args.dataset))
        baseline = load_baseline(args.compare) if args.compare else {}
    except EvalConfigError as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return 2

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    case_results: list[dict] = []
    all_latencies: list[float] = []
    pass_any_count = 0
    pass_all_count = 0

    for case in cases:
        case_id = case["id"]
        failures_by_key: dict[str, dict] = {}
        outputs: list[str] = []
        latencies: list[float] = []
        trials_passed = 0
        for _trial in range(args.trials):
            if args.adapter == "cli":
                output, latency_ms, adapter_error = run_cli(
                    cli_tokens, case["input"], args.timeout_sec
                )
            else:
                output, latency_ms, adapter_error = run_http(
                    args.url,
                    args.response_field,
                    case_id,
                    case["input"],
                    args.timeout_sec,
                )
            outputs.append(output)
            latencies.append(latency_ms)
            all_latencies.append(latency_ms)
            trial_failures: list[dict] = []
            if adapter_error is not None:
                trial_failures.append(
                    {"type": "adapter_error", "detail": adapter_error}
                )
            for assertion in case["assertions"]:
                failure = evaluate_assertion(assertion, output, latency_ms)
                if failure is not None:
                    trial_failures.append(failure)
            if args.judge_adapter:
                rubric = (
                    case.get("rubric")
                    if case.get("rubric") is not None
                    else common_rubric
                )
                if rubric is not None:
                    judge = invoke_judge(
                        args.judge_adapter,
                        judge_tokens,
                        args.judge_url,
                        args.judge_timeout_sec,
                        case_id=case_id,
                        case_input=case["input"],
                        output=output,
                        expected=case.get("expected"),
                        rubric=rubric,
                    )
                    if judge["error_type"] is not None:
                        trial_failures.append(
                            {"type": judge["error_type"], "detail": judge["detail"]}
                        )
                    elif not judge["passed"]:
                        trial_failures.append(
                            {
                                "type": "judge_failed",
                                "reason": judge["reason"],
                                "score": judge["score"],
                                "failure_tag": judge["failure_tag"],
                            }
                        )
            if not trial_failures:
                trials_passed += 1
            else:
                for failure in trial_failures:
                    key = json.dumps(failure, ensure_ascii=False, sort_keys=True)
                    failures_by_key.setdefault(key, failure)
        pass_any = trials_passed >= 1
        pass_all = trials_passed == args.trials
        if pass_any:
            pass_any_count += 1
        if pass_all:
            pass_all_count += 1
        case_results.append(
            {
                "id": case_id,
                "category": case.get("category")
                if isinstance(case.get("category"), str)
                else ("" if "category" not in case else str(case.get("category"))),
                "critical": case.get("critical") is True,
                "passed": pass_any,
                "pass_any": pass_any,
                "pass_all": pass_all,
                "trials_passed": trials_passed,
                "trials_total": args.trials,
                "avg_latency_ms": round(sum(latencies) / len(latencies), 2)
                if latencies
                else 0.0,
                "failed_assertions": [] if pass_all else list(failures_by_key.values()),
                "outputs": outputs,
            }
        )

    total = len(case_results)
    score_pct = round((pass_any_count / total) * 100.0, 2) if total else 0.0
    pass_at_k = round((pass_any_count / total) * 100.0, 2) if total else 0.0
    pass_all_k = round((pass_all_count / total) * 100.0, 2) if total else 0.0

    regressions: list[str] = []
    critical_regressions: list[str] = []
    if args.compare:
        for result in case_results:
            if not result["passed"] and baseline.get(result["id"]) is True:
                regressions.append(result["id"])
                if result["critical"]:
                    critical_regressions.append(result["id"])

    exit_code = (
        1
        if (
            (critical_regressions and not args.allow_critical_regression)
            or score_pct < args.min_score
        )
        else 0
    )

    cases_by_id = {case["id"]: case for case in cases}
    failure_breakdown: dict[str, int] = {}
    tag_to_case_ids: dict[str, list[str]] = {}
    for result in case_results:
        if result["passed"]:
            continue
        tag = classify_case_failure(cases_by_id.get(result["id"], {}), result)
        failure_breakdown[tag] = failure_breakdown.get(tag, 0) + 1
        tag_to_case_ids.setdefault(tag, []).append(result["id"])

    summary = {
        "run_id": uuid.uuid4().hex,
        "dataset": str(args.dataset),
        "adapter": args.adapter,
        "judge_adapter": args.judge_adapter,
        "trials": args.trials,
        "total_cases": total,
        "passed_cases": pass_any_count,
        "score_pct": score_pct,
        "pass_at_k": pass_at_k,
        "pass_all_k": pass_all_k,
        "avg_latency_ms": round(sum(all_latencies) / len(all_latencies), 2)
        if all_latencies
        else 0.0,
        "p95_latency_ms": _p95(all_latencies),
        "min_score": args.min_score,
        "regressions": regressions,
        "critical_regressions": critical_regressions,
        "failure_breakdown": failure_breakdown,
        "exit_code": exit_code,
    }

    with (out_dir / "cases.jsonl").open("w", encoding="utf-8", newline="\n") as fh:
        for result in case_results:
            fh.write(json.dumps(result, ensure_ascii=False) + "\n")
    with (out_dir / "summary.json").open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    (out_dir / "report.md").write_text(
        build_report(summary, case_results), encoding="utf-8", newline="\n"
    )
    if args.emit_reflux:
        write_reflux(args.emit_reflux, failure_breakdown, tag_to_case_ids)

    print(
        f"score_pct={score_pct} pass_at_k={pass_at_k} pass_all_k={pass_all_k} "
        f"passed={pass_any_count}/{total} exit_code={exit_code}"
    )
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())

"""オフライン生成パイプラインの人の操作 CLI（driver）。

``generate`` で候補を生成して承認ストアへ pending として保存し、
``list`` / ``approve`` / ``reject`` / ``sync`` で選別と承認済み chunk の
再生成を行う。``--run-id`` / ``--run`` は ``data/generated`` 配下へ解決し
``..`` 等の逸脱を拒否する。
"""

from __future__ import annotations

import argparse
import codecs
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.generation import (  # noqa: E402
    ApprovalStore,
    GenerationError,
    GenerationPack,
    GenerationPipeline,
    GenerationSettings,
    Generator,
    GeneratorError,
    OpenCodeCLIGenerator,
    OpenCodeCLISemanticChecker,
    SemanticChecker,
    TemplateGenerator,
    enumerate_requests,
    load_effect_table,
    load_pack,
)
from scenario_engine.pool.candidate import CandidateError  # noqa: E402

RUN_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
RUNS_BASE = Path("data/generated")
ITEM_ID_PATTERN = re.compile(r"^[0-9]+$")
RUN_JSON_MAX_BYTES = 5 * 1024 * 1024
REQUESTS_JSON_MAX_BYTES = 5 * 1024 * 1024
CLI_TIMEOUT_SECONDS = 120


def _validate_run_id(value: object) -> str:
    """run_id の形式（``..`` や ``.`` を拒否）を検証して返す。"""
    if not isinstance(value, str):
        raise GenerationError("run_id は文字列で指定してください")
    if value == "." or ".." in value or RUN_ID_PATTERN.fullmatch(value) is None:
        raise GenerationError("run_id の形式が不正です")
    return value


def _resolve_run_dir(run_id: object) -> Path:
    """run_id を ``data/generated`` 配下へ解決し封じ込めを確認する。"""
    valid = _validate_run_id(run_id)
    base = RUNS_BASE
    try:
        resolved_base = base.resolve()
        resolved_target = (base / valid).resolve()
    except OSError as exc:
        raise GenerationError("run ディレクトリを解決できません") from exc
    if resolved_target == resolved_base or not resolved_target.is_relative_to(resolved_base):
        raise GenerationError("run_id が data/generated の外を指しています")
    return base / valid


def _generate_run_id(run_id: str | None, seed: int) -> str:
    """明示指定または時刻と seed から run_id を決め、形式を検証して返す。"""
    if run_id is not None:
        return _validate_run_id(run_id)
    generated = datetime.now().strftime("%Y%m%d-%H%M%S") + f"-{seed}"
    return _validate_run_id(generated)


def _reject_json_constant(value: str) -> object:
    """NaN / Infinity を拒否する（json.loads の parse_constant）。"""
    raise GenerationError(f"NaN / Infinity は使用できません: {value}")


def _load_json_file(path: Path, label: str, max_bytes: int) -> object:
    """JSON ファイルを検証付きで読み込む（サイズ・BOM・NaN を拒否）。"""
    try:
        if not path.is_file():
            raise GenerationError(f"{label} がファイルとして存在しません")
        if path.stat().st_size > max_bytes:
            raise GenerationError(f"{label} は {max_bytes} バイト以下にしてください")
        raw = path.read_bytes()
    except GenerationError:
        raise
    except OSError as exc:
        raise GenerationError(f"{label} を読み込めません: {exc}") from exc
    if raw.startswith(codecs.BOM_UTF8):
        raise GenerationError(f"{label} は BOM なし UTF-8 にしてください")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise GenerationError(f"{label} は UTF-8 で読み込める形式にしてください") from exc
    try:
        return json.loads(text, parse_constant=_reject_json_constant)
    except GenerationError:
        raise
    except json.JSONDecodeError as exc:
        raise GenerationError(f"{label} の JSON が不正です: {exc}") from exc
    except RecursionError as exc:
        raise GenerationError(f"{label} のネストが深すぎます") from exc


def _extract_request_ids(data: object) -> list[str]:
    """requests.json の内容から重複のないリクエストID列を取り出す。"""
    if not isinstance(data, list):
        raise GenerationError("requests.json はリストで指定してください")
    ids: list[str] = []
    seen: set[str] = set()
    for index, item in enumerate(data):
        if isinstance(item, str):
            raw_id: object = item
        elif isinstance(item, dict):
            raw_id = item.get("id")
        else:
            raise GenerationError(f"requests.json[{index}] は不正です")
        if not isinstance(raw_id, str) or not raw_id.strip():
            raise GenerationError(f"requests.json[{index}].id が不正です")
        if raw_id in seen:
            raise GenerationError("requests.json に同じ id が複数あります")
        seen.add(raw_id)
        ids.append(raw_id)
    return ids


def _load_run_store(run_id: object) -> ApprovalStore:
    """run_id から run.json と requests.json を読み、承認ストアを返す。"""
    run_dir = _resolve_run_dir(run_id)
    run_data = _load_json_file(run_dir / "run.json", "run.json", RUN_JSON_MAX_BYTES)
    if not isinstance(run_data, dict):
        raise GenerationError("run.json はオブジェクトで指定してください")
    if "pack" not in run_data:
        raise GenerationError("run.json に pack がありません")
    try:
        pack = GenerationPack.from_dict(run_data["pack"])
    except RecursionError as exc:
        raise GenerationError("run.json の pack のネストが深すぎます") from exc
    requests_data = _load_json_file(
        run_dir / "requests.json", "requests.json", REQUESTS_JSON_MAX_BYTES
    )
    request_ids = _extract_request_ids(requests_data)
    return ApprovalStore(run_dir, request_ids, pack)


def _parse_item_id(raw: str) -> int:
    """CLI の item_id 文字列を1以上の整数へ厳密に変換する。"""
    if not isinstance(raw, str) or ITEM_ID_PATTERN.fullmatch(raw) is None:
        raise GenerationError("item_id は1以上の整数で指定してください")
    value = int(raw, 10)
    if value < 1:
        raise GenerationError("item_id は1以上の整数で指定してください")
    return value


def _run_generate(args: argparse.Namespace) -> int:
    """generate サブコマンドを実行し、最終行に固定形式の集計を出す。"""
    run_id = _generate_run_id(args.run_id, args.seed)
    run_dir = _resolve_run_dir(run_id)
    pack = load_pack(args.pack)
    effect_table = load_effect_table(args.effects, axes=[axis.key for axis in pack.axes])
    requests = enumerate_requests(pack, args.seed, args.max_requests)
    exe = os.environ.get("SCENARIO_OPENCODE_CLI") or "opencode"
    model = args.model if args.model is not None else os.environ.get("OPENCODE_MODEL", "")
    semantic_check = args.generator != "template" and not args.no_semantic_check
    generator: Generator
    if args.generator == "template":
        generator = TemplateGenerator()
    else:
        generator = OpenCodeCLIGenerator(exe, model, CLI_TIMEOUT_SECONDS, run_dir / "work")
    semantic_checker: SemanticChecker | None = None
    if semantic_check:
        semantic_checker = OpenCodeCLISemanticChecker(
            exe, model, CLI_TIMEOUT_SECONDS, run_dir / "work", pack
        )
    request_ids = [request.id for request in requests]
    store = ApprovalStore(run_dir, request_ids, pack)
    settings = GenerationSettings(
        seed=args.seed,
        max_requests=args.max_requests,
        retry=3,
        timeout=CLI_TIMEOUT_SECONDS,
        semantic_check=semantic_check,
        run_id=run_id,
        run_dir=run_dir,
        model=model,
        cli_flags={
            "generator": args.generator,
            "no_semantic_check": bool(args.no_semantic_check),
            "max_requests": args.max_requests,
            "seed": args.seed,
            "model": model,
            "run_id": run_id,
        },
        prompt_version="1",
    )
    pipeline = GenerationPipeline(
        pack,
        effect_table,
        generator,
        settings,
        semantic_checker=semantic_checker,
        approval_sink=store,
    )
    report = pipeline.run()
    store.sync()
    print(
        f"GEN OK: requests={report.requests} accepted={report.accepted} "
        f"rejected={report.rejected} pending={report.pending}"
    )
    return 0


def _run_list(args: argparse.Namespace) -> int:
    """list サブコマンドを実行し、項目を id 昇順で1行ずつ出力する。"""
    store = _load_run_store(args.run)
    state = store.to_state()
    items = sorted(state["items"], key=lambda item: item["id"])
    for item in items:
        print(f"{item['id']}\t{item['status']}\t{item['request_id']}")
    return 0


def _run_approve(args: argparse.Namespace) -> int:
    """approve サブコマンドを実行する。"""
    item_id = _parse_item_id(args.item_id)
    store = _load_run_store(args.run)
    store.approve(item_id)
    print(f"APPROVED: item_id={item_id}")
    return 0


def _run_reject(args: argparse.Namespace) -> int:
    """reject サブコマンドを実行する。"""
    item_id = _parse_item_id(args.item_id)
    store = _load_run_store(args.run)
    store.reject(item_id, args.reason)
    print(f"REJECTED: item_id={item_id}")
    return 0


def _run_sync(args: argparse.Namespace) -> int:
    """sync サブコマンドを実行し、承認済み chunk を再生成する。"""
    store = _load_run_store(args.run)
    store.sync()
    print(f"SYNC OK: run={args.run}")
    return 0


def _build_parser() -> argparse.ArgumentParser:
    """サブコマンド付きの引数パーサを組み立てる。"""
    parser = argparse.ArgumentParser(prog="generation_cli.py")
    sub = parser.add_subparsers(dest="command", required=True)

    generate = sub.add_parser("generate", help="候補を生成して承認ストアへ入れる")
    generate.add_argument("--pack", required=True)
    generate.add_argument("--effects", required=True)
    generate.add_argument("--seed", type=int, required=True)
    generate.add_argument("--max-requests", type=int, required=True)
    generate.add_argument("--model", default=None)
    generate.add_argument("--run-id", default=None)
    generate.add_argument("--no-semantic-check", action="store_true")
    generate.add_argument("--generator", choices=("opencode", "template"), default="opencode")
    generate.set_defaults(handler=_run_generate)

    list_cmd = sub.add_parser("list", help="承認待ち・承認済み・却下済みを一覧する")
    list_cmd.add_argument("--run", required=True)
    list_cmd.set_defaults(handler=_run_list)

    approve = sub.add_parser("approve", help="項目を承認する")
    approve.add_argument("--run", required=True)
    approve.add_argument("item_id")
    approve.set_defaults(handler=_run_approve)

    reject = sub.add_parser("reject", help="項目を却下する")
    reject.add_argument("--run", required=True)
    reject.add_argument("item_id")
    reject.add_argument("--reason", required=True)
    reject.set_defaults(handler=_run_reject)

    sync = sub.add_parser("sync", help="承認済み chunk を再生成する")
    sync.add_argument("--run", required=True)
    sync.set_defaults(handler=_run_sync)
    return parser


def main(argv: list[str] | None = None) -> int:
    """CLI を実行し、成功時 0 / 検証・I/O 失敗時 1 の終了コードを返す。

    Args:
        argv: 引数配列（None は ``sys.argv[1:]``）。

    Returns:
        終了コード（0 成功、1 失敗）。

    Raises:
        SystemExit: argparse が引数エラーで終了する場合（終了コード2）。
    """
    parser = _build_parser()
    raw_argv = sys.argv[1:] if argv is None else argv
    args = parser.parse_args(raw_argv)
    handler = args.handler
    try:
        result: int = handler(args)
    except (GenerationError, CandidateError, GeneratorError, ValueError, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return result


if __name__ == "__main__":
    sys.exit(main())

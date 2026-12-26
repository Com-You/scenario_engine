"""役を演じるLLMで物語を何度も回し、ゲームへ渡す候補集を作る CLI。

使い方（リポジトリ直下で実行）:
    python scripts/roleplay_cli.py run   --pack P --models M --out DIR --runs 20 --seed 1
    python scripts/roleplay_cli.py odd   --pack P --models M --out DIR --per-stage 3
    python scripts/roleplay_cli.py fill  --pack P --models M --out DIR --slots misses.json
    python scripts/roleplay_cli.py build --pack P --out DIR --library library.json
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from collections.abc import Callable, Iterable
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.roleplay import (  # noqa: E402
    Pack,
    RoleActor,
    build_library,
    candidates_from_run,
    fill_slot,
    load_models,
    load_pack,
    odd_reply,
    run_once,
)
from scenario_engine.roleplay.library import SLOT_KEYS, state_for_slot  # noqa: E402

EXTRA_FILE = "extra.jsonl"


def _write_json(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    temporary.replace(path)


def _read_extra(out: Path) -> list[dict]:
    path = out / EXTRA_FILE
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line]


def _make_actors(pack: Pack, models_path: str) -> dict[str, RoleActor]:
    models = load_models(models_path, [c.id for c in pack.cast])
    return {role: RoleActor(pack, role, model) for role, model in models.items()}


def _collect(out: Path, jobs: Iterable[Callable[[], dict | None]], workers: int) -> int:
    """候補を作る仕事を並行に行い、できた順に追記する。作れた件数を返す。"""
    made = 0
    out.mkdir(parents=True, exist_ok=True)
    with (
        ThreadPoolExecutor(workers) as executor,
        (out / EXTRA_FILE).open("a", encoding="utf-8") as sink,
    ):
        for future in as_completed([executor.submit(job) for job in jobs]):
            candidate = future.result()
            if candidate is not None:
                sink.write(json.dumps(candidate, ensure_ascii=False) + "\n")
                sink.flush()
                made += 1
    return made


def command_run(args: argparse.Namespace, pack: Pack) -> None:
    """物語を指定回数まわす。記録がある周は飛ばすので、途中から再開できる。"""
    out = Path(args.out)
    seeds = [
        seed
        for seed in range(args.seed, args.seed + args.runs)
        if not (out / f"run-{seed}.json").exists()
    ]

    def one(seed: int) -> dict:
        actors = _make_actors(pack, args.models)
        record = run_once(pack, actors, seed)
        record["rejected"] = {role: actor.rejected for role, actor in actors.items()}
        _write_json(out / f"run-{seed}.json", record)
        return record

    with ThreadPoolExecutor(args.workers) as executor:
        for record in executor.map(one, seeds):
            print(f"run-{record['seed']}: {record['ending']}", flush=True)


def command_odd(args: argparse.Namespace, pack: Pack) -> None:
    """変な入力への反応を、役と段階ごとに作る。"""
    actors = _make_actors(pack, args.models)
    jobs = [
        lambda role=c.id, odd=odd, seed=n: odd_reply(pack, actors[role], odd, seed)
        for c in pack.cast
        if not c.is_player
        for odd in pack.odd_replies
        for n in range(args.per_stage)
    ]
    print(f"変な入力への反応: {_collect(Path(args.out), jobs, args.workers)}/{len(jobs)} 件")


def command_fill(args: argparse.Namespace, pack: Pack) -> None:
    """足りない場面の候補を作る。場面ごとに、選べる行動を1つずつ演じさせる。"""
    slots = json.loads(Path(args.slots).read_text(encoding="utf-8"))
    actors = _make_actors(pack, args.models)
    out = Path(args.out)
    have = Counter(
        tuple(c[key] for key in (*SLOT_KEYS, "act"))
        for c in _all_candidates(out, pack)
        if c["kind"] == "line"
    )
    jobs = []
    for slot in slots:
        state = state_for_slot(pack, slot)
        for act in state.allowed(slot["speaker"], slot["to"], slot["previous"]):
            key = (*(slot[k] for k in SLOT_KEYS), act.id)
            for n in range(have[key], args.per_act):
                jobs.append(
                    lambda slot=slot, act=act, seed=n: fill_slot(
                        pack, actors[slot["speaker"]], slot, act, seed
                    )
                )
    print(f"足りない場面の候補: {_collect(out, jobs, args.workers)}/{len(jobs)} 件")


def _all_candidates(out: Path, pack: Pack) -> list[dict]:
    found = _read_extra(out)
    for path in sorted(out.glob("run-*.json")):
        found += candidates_from_run(pack, json.loads(path.read_text(encoding="utf-8")))
    return found


def command_build(args: argparse.Namespace, pack: Pack) -> None:
    """記録を分類し、ゲームへ渡す候補集を書き出す。"""
    library = build_library(pack, _all_candidates(Path(args.out), pack))
    _write_json(Path(args.library), library)
    print(f"候補集: {len(library['candidates'])} 件 → {args.library}")


def main() -> None:
    """引数を読み、サブコマンドを実行する。"""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0] if __doc__ else "")
    commands = parser.add_subparsers(dest="command", required=True)
    handlers: dict[str, Callable[[argparse.Namespace, Pack], None]] = {
        "run": command_run,
        "odd": command_odd,
        "fill": command_fill,
        "build": command_build,
    }
    for name, handler in handlers.items():
        sub = commands.add_parser(name, help=(handler.__doc__ or "").splitlines()[0])
        sub.add_argument("--pack", required=True, help="設定パックの JSON")
        sub.add_argument("--out", required=True, help="記録を置くフォルダ")
        if name != "build":
            sub.add_argument("--models", required=True, help="役ごとのモデル設定の JSON")
            sub.add_argument("--workers", type=int, default=2, help="同時に進める数")
    commands.choices["run"].add_argument("--runs", type=int, required=True, help="周回数")
    commands.choices["run"].add_argument("--seed", type=int, default=1, help="最初の周の種")
    commands.choices["odd"].add_argument("--per-stage", type=int, default=3)
    commands.choices["fill"].add_argument("--slots", required=True, help="足りない場面の JSON")
    commands.choices["fill"].add_argument("--per-act", type=int, default=1)
    commands.choices["build"].add_argument("--library", required=True, help="候補集の出力先")
    args = parser.parse_args()
    handlers[args.command](args, load_pack(args.pack))


if __name__ == "__main__":
    main()

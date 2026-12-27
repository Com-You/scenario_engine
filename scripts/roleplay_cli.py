"""役を演じるLLMで物語を何度も回し、ゲームへ渡す候補集を作る CLI。

使い方（リポジトリ直下で実行）:
    python scripts/roleplay_cli.py run   --pack P --models M --out DIR --runs 20 --seed 1
    python scripts/roleplay_cli.py odd   --pack P --models M --out DIR --per-stage 3
    python scripts/roleplay_cli.py fill  --pack P --models M --out DIR --slots misses.json
    python scripts/roleplay_cli.py check --pack P --models M --out DIR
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
    ModelError,
    Pack,
    RoleActor,
    build_library,
    candidates_from_run,
    fill_slot,
    fits_act,
    fits_any_topic,
    load_models,
    load_pack,
    odd_reply,
    run_once,
)
from scenario_engine.roleplay.library import SLOT_KEYS, state_for_slot  # noqa: E402
from scenario_engine.roleplay.simulate import line_problem  # noqa: E402

EXTRA_FILE = "extra.jsonl"
CHECK_FILE = "checked.jsonl"


def _write_json(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    temporary.replace(path)


def _read_lines(path: Path) -> list[dict]:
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

    models = load_models(args.models, [c.id for c in pack.cast])

    def one(seed: int) -> dict:
        actors = {role: RoleActor(pack, role, model) for role, model in models.items()}
        record = run_once(pack, actors, seed)
        record["rejected"] = {role: actor.rejected for role, actor in actors.items()}
        _write_json(out / f"run-{seed}.json", record)
        return record

    with ThreadPoolExecutor(args.workers) as executor:
        for record in executor.map(one, seeds):
            print(f"run-{record['seed']}: {record['ending']}", flush=True)


def command_odd(args: argparse.Namespace, pack: Pack) -> None:
    """変な入力への反応を、役と段階ごとに指定の件数まで作る。"""
    actors = _make_actors(pack, args.models)
    out = Path(args.out)
    have = Counter(
        (c["speaker"], c["stage"]) for c in _all_candidates(out, pack) if c["kind"] == "odd"
    )
    jobs = [
        lambda role=c.id, odd=odd, seed=n: odd_reply(pack, actors[role], odd, seed)
        for c in pack.cast
        if not c.is_player
        for odd in pack.odd_replies
        for n in range(have[c.id, odd.id], args.per_stage)
    ]
    print(f"変な入力への反応: {_collect(out, jobs, args.workers)}/{len(jobs)} 件")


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
    """記録と補充分から、検査で外れたものを除いた候補を集める。"""
    # 補充分も、今の設定パックの禁止語や口調に照らして見直す
    found = [
        candidate
        for candidate in _read_lines(out / EXTRA_FILE)
        if not line_problem(pack, candidate["speaker"], candidate["to"], candidate["text"])
    ]
    for path in sorted(out.glob("run-*.json")):
        found += candidates_from_run(pack, json.loads(path.read_text(encoding="utf-8")))
    rejected = {row["id"] for row in _read_lines(out / CHECK_FILE) if not row["ok"]}
    return [candidate for candidate in found if candidate["id"] not in rejected]


def command_check(args: argparse.Namespace, pack: Pack) -> None:
    """台詞が行動に合い、別の周に混ぜても通じるかを、別の役のモデルに判定させる。

    済んだ候補は飛ばす。
    """
    out = Path(args.out)
    judges = load_models(args.models, [c.id for c in pack.cast], temperature=0.0)
    npcs = [c.id for c in pack.cast if not c.is_player]
    done = {row["id"] for row in _read_lines(out / CHECK_FILE)}
    todo = {
        c["id"]: c
        for c in _all_candidates(out, pack)
        if c["speaker"] in npcs and c["id"] not in done
    }

    def ask(test: Callable[..., bool], candidate: dict) -> bool | None:
        others = [role for role in npcs if role != candidate["speaker"]]
        judge = judges[others[0] if others else next(c.id for c in pack.cast if c.is_player)]
        try:
            return test(pack, judge, candidate)
        except ModelError:
            return None  # 判定できなかった分は、次に実行したときにやり直す

    passed = 0
    with (
        ThreadPoolExecutor(args.workers) as executor,
        (out / CHECK_FILE).open("a", encoding="utf-8") as sink,
    ):

        def record(candidate: dict, ok: bool) -> int:
            sink.write(json.dumps({"id": candidate["id"], "ok": ok}) + "\n")
            sink.flush()
            return int(ok)

        # 同じ検査を続けて流す。指示文が同じだと、モデルが前半を使い回せて速い
        replies = []
        rows = list(todo.values())
        for candidate, ok in zip(rows, executor.map(lambda c: ask(fits_act, c), rows), strict=True):
            if ok and candidate.get("previous"):
                replies.append(candidate)
            elif ok is not None:
                passed += record(candidate, ok)
        for candidate, ok in zip(
            replies, executor.map(lambda c: ask(fits_any_topic, c), replies), strict=True
        ):
            if ok is not None:
                passed += record(candidate, ok)
    print(f"台詞の検査: {len(todo)} 件中 {passed} 件が合格")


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
        "check": command_check,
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

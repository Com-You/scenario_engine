"""役ごとのLLMが演じて候補集を作る層のテスト（実モデルは使わない）。"""

import argparse
import copy
import http.client
import json
import random
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from scenario_engine.roleplay import (
    ModelError,
    PackError,
    RelationState,
    RoleActor,
    build_library,
    candidates_from_run,
    fill_slot,
    fits_act,
    load_models,
    load_pack,
    odd_reply,
    parse_pack,
    run_once,
)
from scenario_engine.roleplay.llm import OpenAICompatibleModel
from scenario_engine.roleplay.simulate import clean_line, line_problem

ROOT = Path(__file__).resolve().parents[1]
PACK_PATH = ROOT / "data" / "packs" / "classroom" / "pack.json"
RPG_PATH = ROOT / "data" / "packs" / "dungeon" / "pack.json"
ROLES = ("takashi", "natsume", "player")


class FakeModel:
    """選択肢の番号を乱数で返し、受け取った指示を記録する。"""

    def __init__(self, name: str, seed: int = 0, text: str = "うん、そうだね。") -> None:
        self.name = name
        self.rng = random.Random(seed)
        self.text = text
        self.calls: list[tuple[str, str]] = []

    def ask(self, system: str, user: str, schema: dict) -> dict:
        self.calls.append((system, user))
        numbers = schema["properties"]["n"]["enum"]
        return {"n": self.rng.choice(numbers), "text": f"{self.text}{len(self.calls)}"}


@pytest.fixture
def raw() -> dict:
    return json.loads(PACK_PATH.read_text(encoding="utf-8"))


@pytest.fixture
def pack():
    return load_pack(PACK_PATH)


def make_actors(pack, seed: int = 0) -> dict[str, RoleActor]:
    return {
        c.id: RoleActor(pack, c.id, FakeModel(f"model-{c.id}", seed + i))
        for i, c in enumerate(pack.cast)
    }


# --- 設定パック


@pytest.mark.parametrize(
    "change",
    [
        lambda p: p.update(extra=1),
        lambda p: p.pop("world"),
        lambda p: p["flow"].update(tier="gold"),
        lambda p: p["flow"].update(rounds=0),
        lambda p: p["flow"].update(ending="unknown"),
        lambda p: p["relations"]["bands"].pop(),
        lambda p: p["relations"]["bands"][1].update(min=40),
        lambda p: p["cast"][0].update(is_player=True),
        lambda p: p["cast"][0].update(id="natsume"),
        lambda p: p["acts"][0].update(self_delta=True),
        lambda p: p["acts"][0].update(replies_to=["unknown"]),
        lambda p: p["endings"][0]["when"][0].update(pair=["takashi"]),
        lambda p: p["endings"].pop(),
    ],
)
def test_不正な設定パックは拒否する(raw: dict, change) -> None:
    change(raw)
    with pytest.raises(PackError):
        parse_pack(raw)


def test_返事が無い関係が残る設定パックは拒否する(raw: dict) -> None:
    raw["acts"] = [act for act in raw["acts"] if act["id"] != "refuse"]
    with pytest.raises(PackError, match="返事がありません"):
        parse_pack(raw)


def test_松竹梅で固定される範囲が変わる(raw: dict) -> None:
    expected = {"ume": (0, None), "take": (1, None), "matsu": (1, "tn_lovers")}
    for tier, (beats, ending) in expected.items():
        raw["flow"]["tier"] = tier
        pack = parse_pack(copy.deepcopy(raw))
        assert (len(pack.active_beats), pack.active_ending) == (beats, ending)
        record = run_once(pack, make_actors(pack), seed=3)
        assert sum(e["kind"] == "beat" for e in record["events"]) == beats
        if ending:
            assert record["ending"] == ending


# --- 演じて回す


def test_同じ種と同じ応答なら同じ記録になる(pack) -> None:
    assert run_once(pack, make_actors(pack), 5) == run_once(pack, make_actors(pack), 5)


def test_役ごとに別のモデルが自分の台詞だけを書く(pack) -> None:
    record = run_once(pack, make_actors(pack), 1)
    lines = [e for e in record["events"] if e["kind"] == "line"]
    assert {e["speaker"] for e in lines} == set(ROLES)
    assert all(e["model"] == f"model-{e['speaker']}" for e in lines)


def test_他の役の設定と内心は渡さない(pack) -> None:
    actors = make_actors(pack)
    run_once(pack, actors, 2)
    for role, actor in actors.items():
        assert actor.model.calls
        seen = "\n".join(system + user for system, user in actor.model.calls)
        assert pack.character(role).goal in seen
        for other in pack.cast:
            if other.id != role:
                assert other.goal not in seen
                assert other.personality not in seen
                assert f"- {pack.character(role).name}:" not in seen


def test_関係の変化は表の数値だけから決まる(pack) -> None:
    record = run_once(pack, make_actors(pack), 4)
    state = RelationState(pack, random.Random(0))
    state.feelings = {tuple(k.split(">")): v for k, v in record["start"]["feelings"].items()}
    for event in record["events"]:
        away = "present" in event
        if event["kind"] == "event":
            assert away
            state.apply(event["speaker"], event["to"], pack.cue(event["act"]), offscreen=True)
            continue
        assert event["kind"] == "line"
        assert event["band"] == state.band(event["speaker"], event["to"])
        act = pack.act(event["act"])
        speaker, to = event["speaker"], event["to"]
        assert act in state.allowed(speaker, to, event["previous"], offscreen=away)
        state.apply(speaker, to, act, offscreen=away)
    assert state.snapshot() == record["end"]


def test_ゲーム側の出来事が起きると_された側が反応する() -> None:
    pack = load_pack(RPG_PATH)
    events = [e for seed in range(20) for e in run_once(pack, make_actors(pack), seed)["events"]]
    replies = [
        (event, after)
        for event, after in zip(events, events[1:], strict=False)
        if event["kind"] == "event" and "present" not in event
    ]
    assert len(replies) > 20
    for event, reply in replies:
        assert reply["previous"] == event["act"]
        assert (reply["speaker"], reply["to"]) == (event["to"], event["speaker"])


def test_特別な関係を使わない設定でも周が進む() -> None:
    raw = json.loads(RPG_PATH.read_text(encoding="utf-8"))
    del raw["relations"]["bonds"]
    raw["world"] = "剣と魔法の世界。"
    special = {"offer_partner", "confess", "accept_partner", "accept_love", "decline"}
    raw["acts"] = [act for act in raw["acts"] if act["id"] not in special]
    raw["endings"] = [e for e in raw["endings"] if all("status" not in c for c in e["when"])]
    pack = parse_pack(raw)
    actors = make_actors(pack)
    record = run_once(pack, actors, 1)
    assert pack.statuses == ("free",)
    assert {e["status"] for e in record["events"] if e["kind"] == "line"} == {"free"}
    prompts = "".join(s + u for actor in actors.values() for s, u in actor.model.calls)
    assert not re.search("恋|付き合|特別な関係", prompts)


def test_プレイヤーのいない間に_ほかの役どうしが行動して関係が進む(pack) -> None:
    records = [run_once(pack, make_actors(pack, seed), seed) for seed in range(20)]
    away = [e for record in records for e in record["events"] if "present" in e]
    ids = {activity.act.id for activity in pack.offscreen.activities}
    assert len([e for e in away if e["kind"] == "event"]) > 20
    assert {e["act"] for e in away if e["kind"] == "event"} <= ids
    assert all("player" not in (e["speaker"], e["to"], *e["present"]) for e in away)


def test_プレイヤーのいない場面は_プレイヤー役のLLMに渡らない(raw: dict) -> None:
    raw["offscreen"]["chance"] = 100
    for activity in raw["offscreen"]["activities"]:
        activity["memory"] = "{from}と{to}の秘密の用事"
    pack = parse_pack(raw)
    actors = make_actors(pack)
    run_once(pack, actors, 3)
    seen = {role: "".join(user for _, user in actors[role].model.calls) for role in ROLES}
    assert "秘密の用事" not in seen["player"]
    assert "秘密の用事" in seen["takashi"] + seen["natsume"]


def test_別行動の進み方は設定で変わる(raw: dict) -> None:
    def between(change: dict) -> tuple[int, set, int]:
        """動いた量、別行動中に使われた行動、会話の数。"""
        raw["offscreen"] = {**base, "chance": 100, **change}
        pack = parse_pack(raw)
        moved, used, lines = 0, set(), 0
        for seed in range(30):
            for e in run_once(pack, make_actors(pack, seed), seed)["events"]:
                if "present" in e and e["kind"] == "event":
                    moved += abs(int(pack.cue(e["act"]).other_delta * pack.offscreen.pace / 100))
                if "present" in e and e["kind"] == "line":
                    used.add(pack.act(e["act"]).status_change)
                    lines += 1
        return moved, used, lines

    base = raw["offscreen"]
    normal = between({})
    assert normal[1] - {None}
    assert between({"pace": 0})[0] == 0
    assert between({"pace": 200})[0] > normal[0]
    assert between({"bond_changes": False})[1] == {None}
    assert between({"talk": 0})[2] == 0
    assert between({"chance": 0}) == (0, set(), 0)


@pytest.mark.parametrize(
    "change",
    [
        {"pace": -1},
        {"talk": 6},
        {"solo": -1},
        {"variety": 0},
        {"bond_changes": "yes"},
        {"periods": []},
        {"unknown": 1},
        {"activities": []},
    ],
)
def test_不正な別行動の設定は拒否する(raw: dict, change: dict) -> None:
    raw["offscreen"].update(change)
    with pytest.raises(PackError):
        parse_pack(raw)


def test_別行動はプレイヤーから誘えず_ID_も重ねられない(raw: dict) -> None:
    raw["offscreen"]["activities"][0]["who"] = ["player"]
    with pytest.raises(PackError):
        parse_pack(raw)
    raw["offscreen"]["activities"][0].update(who=["takashi"], id="chat")
    with pytest.raises(PackError):
        parse_pack(raw)


def test_モデルが失敗し続けても周は止まらず関係も変えない(pack) -> None:
    class Broken(FakeModel):
        def ask(self, system: str, user: str, schema: dict) -> dict:
            raise ModelError("つながらない")

    actors = {role: RoleActor(pack, role, Broken(role)) for role in ROLES}
    record = run_once(pack, actors, 1)
    assert [e["kind"] for e in record["events"]] == ["skip"] * pack.rounds
    assert record["start"] == record["end"]
    assert actors["takashi"].rejected["model_error"] >= 9


def test_選択肢にない番号や真偽値は使わない(pack) -> None:
    class Wrong(FakeModel):
        def ask(self, system: str, user: str, schema: dict) -> dict:
            self.calls.append((system, user))
            return {"n": [99, True, 0][len(self.calls) - 1], "text": "うん、いいよ。"}

    actor = RoleActor(pack, "takashi", Wrong("w"))
    state = RelationState(pack, random.Random(0))
    options = [(act, "natsume") for act in state.allowed("takashi", "natsume", None)]
    assert actor.choose(options, state, [], random.Random(0)) is None
    assert actor.rejected == {"bad_number": 3}


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("一緒に帰ろうよ。", None),
        ("なつめ、一緒に帰ろうよ。", None),
        ("あ", "length"),
        ("あ" * 61, "length"),
        ("一緒に帰ら不了时间だよ", "not_japanese"),
        ("OKだよ", "not_japanese"),
        ("放課後", "not_japanese"),
        ("さっきの話だけどさ", "context_bound"),
        ("お前なんか 死 ね よ", "blocked"),
        ("たかし、帰ろうよ", "wrong_name"),
        ("あおい、帰ろうよ", "wrong_name"),
        ("私と一緒に帰ろうよ", "out_of_character"),
        ("なつめに話しかけるよ", "repeats_instruction"),
        ("そっけなく返す", "repeats_instruction"),
        ("なつめに対して「誘う」: 帰ろうよ", "repeats_instruction"),
    ],
)
def test_候補に使えない台詞を理由つきで除く(pack, text: str, reason: str | None) -> None:
    assert line_problem(pack, "takashi", "natsume", text) == reason


@pytest.mark.parametrize(
    "text", ["帰ろうよ。", "「帰ろうよ。」", "たかし：「帰ろうよ。」", "たかし: 帰ろうよ。 "]
)
def test_台詞の前置きとかぎ括弧を外す(text: str) -> None:
    assert clean_line(text, "たかし") == "帰ろうよ。"


# --- 分類


def test_記録の1発言が札つきの候補1件になる(pack) -> None:
    record = run_once(pack, make_actors(pack), 6)
    lines = [e for e in record["events"] if e["kind"] == "line"]
    found = candidates_from_run(pack, record)
    assert len(found) == len(lines) > 0
    for candidate, event in zip(found, lines, strict=True):
        for key in ("speaker", "to", "previous", "band", "status", "act", "text"):
            assert candidate[key] == event[key]
        assert candidate["scene"] == pack.scene_id


def test_候補集は重複を除き並びが決まる(pack) -> None:
    found = candidates_from_run(pack, run_once(pack, make_actors(pack), 6))
    library = build_library(pack, found + found[::-1])
    ids = [c["id"] for c in library["candidates"]]
    assert ids == sorted(set(ids))
    assert library == build_library(pack, found[::-1])


def test_別のパックの記録は受け付けない(pack) -> None:
    with pytest.raises(ValueError, match="別のパック"):
        candidates_from_run(pack, {"pack": "other", "events": []})


def test_足りない場面を指定した行動で補う(pack) -> None:
    slot = {
        "speaker": "natsume",
        "to": "takashi",
        "previous": "invite",
        "band": "close",
        "status": "taken",
    }
    actor = RoleActor(pack, "natsume", FakeModel("m"))
    candidate = fill_slot(pack, actor, slot, pack.act("refuse"), seed=1)
    assert candidate is not None
    assert {key: candidate[key] for key in slot} == slot
    assert candidate["act"] == "refuse"
    with pytest.raises(ValueError, match="使えない行動"):
        fill_slot(pack, actor, slot, pack.act("accept_love"), seed=1)


def test_変な入力への反応は段階の札を持つ(pack) -> None:
    actor = RoleActor(pack, "natsume", FakeModel("m"))
    stages = [odd_reply(pack, actor, odd, 0) for odd in pack.odd_replies]
    assert [c["stage"] for c in stages if c] == ["ask_back", "fed_up", "furious"]


def test_検査は台詞と行動の両方を見せて番号で答えさせる(pack) -> None:
    class Judge(FakeModel):
        def ask(self, system: str, user: str, schema: dict) -> dict:
            self.calls.append((system, user))
            return {"n": 1 if "付き合って" in user.split("台詞: ")[1] else 0}

    judge = Judge("judge")
    line = {"kind": "line", "to": "natsume", "act": "confess"}
    assert fits_act(pack, judge, {**line, "text": "好きだ。付き合ってくれ"})
    assert not fits_act(pack, judge, {**line, "text": "ちょっとだけいいかな？"})
    assert "告白する" in judge.calls[0][1]


# --- モデル設定と CLI


@pytest.mark.parametrize(
    "change",
    [
        lambda m: m.pop("player"),
        lambda m: m["player"].update(api_key="secret"),
        lambda m: m["player"].update(base_url="file:///etc/passwd"),
    ],
)
def test_不正なモデル設定は拒否する(tmp_path: Path, change) -> None:
    models = {role: {"base_url": "http://127.0.0.1:1/v1", "model": role} for role in ROLES}
    path = tmp_path / "models.json"
    path.write_text(json.dumps(models), encoding="utf-8")
    assert {m.name for m in load_models(path, list(ROLES)).values()} == set(ROLES)
    change(models)
    path.write_text(json.dumps(models), encoding="utf-8")
    with pytest.raises(ValueError):
        load_models(path, list(ROLES))


def test_CLI_が記録から候補集を作る(pack, tmp_path: Path) -> None:
    record = run_once(pack, make_actors(pack), 1)
    (tmp_path / "run-1.json").write_text(json.dumps(record), encoding="utf-8")
    target = tmp_path / "library.json"
    command = [sys.executable, "scripts/roleplay_cli.py", "build", "--pack", str(PACK_PATH)]
    command += ["--out", str(tmp_path), "--library", str(target)]
    subprocess.run(command, cwd=ROOT, check=True, capture_output=True, timeout=60)
    library = json.loads(target.read_text(encoding="utf-8"))
    assert library == build_library(pack, candidates_from_run(pack, record))

    dropped = library["candidates"][0]["id"]
    (tmp_path / "checked.jsonl").write_text(json.dumps({"id": dropped, "ok": False}) + "\n")
    subprocess.run(command, cwd=ROOT, check=True, capture_output=True, timeout=60)
    remaining = json.loads(target.read_text(encoding="utf-8"))["candidates"]
    assert remaining == library["candidates"][1:]


def test_CLI_の検査は不合格を記録し_済んだ候補を飛ばす(pack, tmp_path: Path, monkeypatch) -> None:
    monkeypatch.syspath_prepend(str(ROOT / "scripts"))
    import roleplay_cli

    class Judge(FakeModel):
        def ask(self, system: str, user: str, schema: dict) -> dict:
            self.calls.append((system, user))
            return {"n": 0 if "雨" in user.split("「")[-1] else 1}

    judge = Judge("judge")
    monkeypatch.setattr(roleplay_cli, "load_models", lambda *_, **__: dict.fromkeys(ROLES, judge))
    base = {"kind": "line", "speaker": "natsume", "to": "takashi", "act": "go_along"}
    rows = [
        {**base, "id": "a", "previous": "chat", "text": "うん、そうだね"},
        {**base, "id": "b", "previous": "chat", "text": "雨だったよね"},
    ]
    (tmp_path / "extra.jsonl").write_text("".join(json.dumps(row) + "\n" for row in rows))
    args = argparse.Namespace(out=str(tmp_path), models="", workers=2)
    roleplay_cli.command_check(args, pack)
    checked = (tmp_path / "checked.jsonl").read_text().splitlines()
    assert {row["id"]: row["ok"] for row in map(json.loads, checked)} == {"a": True, "b": False}
    asked = len(judge.calls)
    roleplay_cli.command_check(args, pack)
    assert len(judge.calls) == asked


# --- ブラウザ側の部品との一致


@pytest.mark.parametrize("path", [PACK_PATH, RPG_PATH], ids=["classroom", "dungeon"])
def test_記録を_JavaScript_側で再生しても同じ関係と結末になる(path: Path, tmp_path: Path) -> None:
    pack = load_pack(path)
    records = [run_once(pack, make_actors(pack, seed), seed) for seed in range(60)]
    kinds = {event["kind"] for record in records for event in record["events"]}
    assert "event" in kinds
    assert len({r["ending"] for r in records}) > 1
    (tmp_path / "records.json").write_text(json.dumps(records), encoding="utf-8")
    script = """
const fs = require("node:fs");
const { RelationState } = require("./runtime/scenario_runtime.js");
const pack = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const out = JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((record) => {
  const state = new RelationState(pack, record.start);
  const allowed = [];
  const cues = [...pack.acts, ...(pack.events || []), ...pack.offscreen.activities];
  for (const e of record.events) {
    if (e.kind === "line") allowed.push(
      state.allowed(e.speaker, e.to, e.previous, Boolean(e.present)).some((a) => a.id === e.act)
      && state.band(e.speaker, e.to) === e.band
      && state.status(e.speaker, e.to) === e.status);
    state.apply(e.speaker, e.to, cues.find((a) => a.id === e.act), Boolean(e.present));
  }
  return { end: state.snapshot(), ending: state.ending().id, ok: allowed.every(Boolean) };
});
console.log(JSON.stringify(out));
"""
    node = shutil.which("node")
    assert node is not None, "Node.js が必要です"
    done = subprocess.run(
        [node, "-e", script, str(path), str(tmp_path / "records.json")],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
    )
    for record, result in zip(records, json.loads(done.stdout), strict=True):
        assert result == {"end": record["end"], "ending": record["ending"], "ok": True}


def test_node_のテストが全て成功する() -> None:
    node = shutil.which("node")
    assert node is not None, "Node.js が必要です"
    done = subprocess.run(
        [node, "--test", "runtime/tests/scenario_runtime.test.cjs"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
    )
    assert done.returncode == 0, done.stdout + done.stderr
    passed = re.search(r"(?m)^\W*pass (\d+)$", done.stdout)
    assert passed is not None and int(passed.group(1)) >= 12, done.stdout


def test_配布用の_HTML_が最新である() -> None:
    command = [sys.executable, "scripts/build_classroom_game.py", "--check"]
    done = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, timeout=60)
    assert done.returncode == 0, done.stderr


def test_途中で切れた応答は_やり直せる失敗として扱う(monkeypatch: pytest.MonkeyPatch) -> None:
    class Cut:
        def __enter__(self) -> "Cut":
            return self

        def __exit__(self, *_: object) -> None:
            return None

        def read(self, _: int) -> bytes:
            raise http.client.IncompleteRead(b"")

    monkeypatch.setattr("urllib.request.urlopen", lambda *_, **__: Cut())
    model = OpenAICompatibleModel(base_url="http://127.0.0.1:1", model="m")
    with pytest.raises(ModelError):
        model.ask("指示", "入力", {"type": "object"})

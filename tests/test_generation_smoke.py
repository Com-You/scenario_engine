"""生成パイプラインのスモークテスト（Task 201: models / llm_cli、Task 202: pipeline）。"""

import copy
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from scenario_engine.generation import (
    ApprovalStore,
    GenerationError,
    GenerationPack,
    GenerationPipeline,
    GenerationReport,
    GenerationRequest,
    GenerationResult,
    GenerationSettings,
    GeneratorError,
    GenLine,
    LogWriter,
    OpenCodeCLIGenerator,
    TemplateGenerator,
    build_child_env,
    enumerate_requests,
    extract_raw_result,
    llm_cli,
    load_approved_candidates,
    load_effect_table,
    load_pack,
    run_cli,
    to_candidate,
)

SIZE_MAX = 1024 * 1024


def _pack_data() -> dict:
    """スモーク用の最小 pack。"""
    return {
        "cast": [
            {
                "id": "akari",
                "name": "あかり",
                "personality": "明るい",
                "speech": "ですます",
                "goal": "仲良くなる",
                "forbidden": "暴力",
                "role": "主人公",
            },
            {
                "id": "yuki",
                "name": "ゆき",
                "personality": "静か",
                "speech": "淡々",
                "goal": "読書",
                "forbidden": "秘密",
                "role": "相棒",
            },
        ],
        "axes": [{"key": "affection", "label": "好感度", "bands": [[0, 40], [41, 100]]}],
        "places": ["部室", "校庭"],
        "slots": ["放課後"],
        "default_cooldown": 4,
        "scene_hints": ["静かな部室", "夕暮れの校庭"],
    }


def _write_pack(path: Path) -> bytes:
    """pack を書き出し、生バイトを返す。"""
    raw = json.dumps(_pack_data(), ensure_ascii=False, indent=2).encode("utf-8")
    path.write_bytes(raw)
    return raw


def test_loader_正常系とサイズ境界(tmp_path: Path) -> None:
    path = tmp_path / "pack.json"
    raw = _write_pack(path)
    pack = load_pack(path)
    assert [member.id for member in pack.cast] == ["akari", "yuki"]
    assert pack.axes[0].bands == ((0, 40), (41, 100))
    assert pack.scene_hint_for(0) == "静かな部室"
    assert pack.scene_hint_for(3) == "夕暮れの校庭"

    effects_path = tmp_path / "effects.json"
    effects_path.write_text(
        json.dumps({"positive": {"affection": 10}, "neutral": {}, "tense": {"affection": -5}}),
        encoding="utf-8",
    )
    table = load_effect_table(effects_path, axes=["affection"])
    assert table.effects_for("positive") == {"affection": 10}
    assert table.effects_for("tense") == {"affection": -5}
    with pytest.raises(GenerationError):
        load_effect_table(effects_path, axes=["other"])

    exact = raw + b" " * (SIZE_MAX - len(raw))
    path.write_bytes(exact)
    assert load_pack(path).slots == ("放課後",)

    path.write_bytes(exact + b" ")
    with pytest.raises(GenerationError):
        load_pack(path)


def test_loader_はBOMとNaNを拒否(tmp_path: Path) -> None:
    path = tmp_path / "pack.json"
    raw = _write_pack(path)
    path.write_bytes(b"\xef\xbb\xbf" + raw)
    with pytest.raises(GenerationError):
        load_pack(path)

    path.write_text(
        json.dumps(_pack_data(), ensure_ascii=False).replace(
            '"default_cooldown": 4', '"default_cooldown": NaN'
        ),
        encoding="utf-8",
    )
    with pytest.raises(GenerationError):
        load_pack(path)

    path.write_text("[" * 50000, encoding="utf-8")
    with pytest.raises(GenerationError):
        load_pack(path)


def test_run_cli_は配列引数とcwdとenvを渡す(tmp_path: Path) -> None:
    record = tmp_path / "record.json"
    code = (
        "import json, os, sys\n"
        "from pathlib import Path\n"
        "Path(sys.argv[1]).write_text(\n"
        "    json.dumps({'argv': sys.argv[2:], 'cwd': os.getcwd(), 'env': dict(os.environ)}),\n"
        "    encoding='utf-8',\n"
        ")\n"
        "print('done')\n"
    )
    env = {"PATH": os.environ.get("PATH", ""), "SystemRoot": os.environ.get("SystemRoot", "")}
    out = run_cli(
        sys.executable,
        ["-c", code, str(record), "arg with space", "日本語"],
        timeout=60,
        cwd=tmp_path,
        env=env,
    )
    assert out.strip() == "done"
    recorded = json.loads(record.read_text(encoding="utf-8"))
    assert recorded["argv"] == ["arg with space", "日本語"]
    assert os.path.samefile(recorded["cwd"], tmp_path)
    assert recorded["env"].get("PATH") == env["PATH"]
    assert "TEMP" not in recorded["env"]

    with pytest.raises(GeneratorError):
        run_cli(sys.executable, ["-c", "raise SystemExit(3)"], timeout=60, cwd=tmp_path, env=env)


def test_build_child_env_は許可リストのみ() -> None:
    base = {
        "PATH": "C:/bin",
        "SystemRoot": "C:/Windows",
        "OPENCODE_MODEL": "provider/model",
        "UNRELATED": "x",
        "API_KEY": "secret",
        "GitHub_Token": "token",
        "app_secret": "s",
        "DB_PASSWORD": "p",
    }
    assert build_child_env(base) == {
        "PATH": "C:/bin",
        "SystemRoot": "C:/Windows",
        "OPENCODE_MODEL": "provider/model",
    }


def test_opencode_generator_は設定と引数を制御する(tmp_path: Path, monkeypatch) -> None:
    pack = GenerationPack.from_dict(_pack_data())
    request = GenerationRequest.from_dict(
        {
            "id": "req-0001",
            "participants": ["yuki", "akari"],
            "place": "部室",
            "time_label": "放課後",
            "slot": "放課後",
            "band": {"affection": [0, 40]},
            "scene_hint": "",
        },
        pack=pack,
    )
    assert request.participants == ("akari", "yuki")
    work = tmp_path / "work"
    calls: dict = {}

    def fake_run_cli(exe, args, *, timeout, cwd, env):
        calls["exe"] = exe
        calls["args"] = list(args)
        calls["timeout"] = timeout
        calls["cwd"] = Path(cwd)
        calls["env"] = dict(env)
        event = {
            "type": "text",
            "part": {"text": '{"lines": [], "outcome": "neutral", "tags": ["x"]}'},
        }
        return json.dumps(event) + "\n"

    monkeypatch.setenv("SMOKE_API_KEY", "sentinel-secret")
    monkeypatch.setattr(llm_cli, "run_cli", fake_run_cli)
    generator = OpenCodeCLIGenerator("opencode", "provider/model", 120, work)
    reply = generator.generate(request, "PROMPT-BODY", attempt=1)

    config = json.loads((work / "opencode.json").read_text(encoding="utf-8"))
    assert config["permission"]["*"] == "deny"
    for tool in ("bash", "edit", "write", "webfetch"):
        assert config["permission"][tool] == "deny"

    assert calls["exe"] == "opencode"
    assert calls["args"] == [
        "run",
        "--format",
        "json",
        "--model",
        "provider/model",
        "PROMPT-BODY",
    ]
    assert calls["cwd"] == work
    assert calls["timeout"] == 120
    assert "SMOKE_API_KEY" not in calls["env"]
    assert "sentinel-secret" not in calls["env"].values()
    assert reply == '{"lines": [], "outcome": "neutral", "tags": ["x"]}'


def test_enumerate_requests_は決定的で一意なIDを振る() -> None:
    pack = GenerationPack.from_dict(_pack_data())
    first = enumerate_requests(pack, seed=202, max_requests=3)
    second = enumerate_requests(pack, seed=202, max_requests=3)
    assert [item.to_dict() for item in first] == [item.to_dict() for item in second]
    assert [item.id for item in first] == ["req-0001", "req-0002", "req-0003"]
    for item in first:
        assert item.participants == ("akari", "yuki")
        assert item.time_label == item.slot
        assert list(item.band) == ["affection"]
        assert item.band["affection"] in {(0, 40), (41, 100)}
    assert len(enumerate_requests(pack, seed=202, max_requests=10)) == 4


def test_extract_raw_result_は既知キーだけ残す() -> None:
    raw = (
        "説明です\n```json\n"
        '{"lines": [{"speaker": "akari", "text": "やあ"}], "outcome": "positive", '
        '"tags": ["daily"], "effects": {"affection": 99}, "delta": 5}\n```\n以上'
    )
    extracted = extract_raw_result(raw)
    assert set(extracted) == {"lines", "outcome", "tags"}
    assert "effects" not in extracted
    assert "delta" not in extracted
    assert extracted["outcome"] == "positive"
    assert extract_raw_result('前置き {"lines": [], "unknown": 1} 後置') == {"lines": []}
    with pytest.raises(ValueError):
        extract_raw_result("JSON なし")


def test_to_candidate_は写像しtagsにslotを予約する(tmp_path: Path) -> None:
    pack = GenerationPack.from_dict(_pack_data())
    request = enumerate_requests(pack, seed=1, max_requests=1)[0]
    effects_path = tmp_path / "effects.json"
    effects_path.write_text(
        json.dumps({"positive": {"affection": 10}, "neutral": {}, "tense": {"affection": -5}}),
        encoding="utf-8",
    )
    table = load_effect_table(effects_path, axes=["affection"])
    result = GenerationResult(
        lines=(GenLine(speaker="akari", text="やあ"), GenLine(speaker="yuki", text="うん")),
        outcome="tense",
        tags=("放課後", "daily", "campus"),
    )
    candidate = to_candidate(pack, request, result, "run-1", table)
    assert candidate.id == "run-1:req-0001"
    assert candidate.participants == ["akari", "yuki"]
    assert candidate.location == request.place
    assert candidate.time_window == [request.time_label]
    axis, (low, high) = next(iter(request.band.items()))
    assert candidate.conditions == {
        "relationship": {"from": "a", "to": "b", "axis": axis, "min": low, "max": high}
    }
    assert candidate.effects == {"affection": -5}
    assert candidate.effects_reverse == {}
    assert candidate.tags == ["campus", "daily", request.slot]
    assert candidate.slot == request.slot
    assert candidate.status == "active"
    assert candidate.weight == 1
    assert candidate.max_uses is None
    assert candidate.sets_flags == []
    assert candidate.cooldown == pack.default_cooldown


def test_log_writer_はsecretをredactし1行JSONで書く(tmp_path: Path) -> None:
    log_path = tmp_path / "logs" / "log.jsonl"
    sentinel = "sentinel-secret-value"
    writer = LogWriter(
        log_path,
        env={"APP_API_KEY": sentinel, "EMPTY_SECRET": "", "OTHER": "visible"},
    )
    writer.write(
        {
            "prompt": f"use {sentinel} visible",
            "response": f"line1\nline2 {sentinel}",
            "nested": {"items": [f"x{sentinel}"], "count": 2},
        }
    )
    content = log_path.read_text(encoding="utf-8")
    assert sentinel not in content
    lines = content.splitlines()
    assert len(lines) == 1
    record = json.loads(lines[0])
    assert record["prompt"] == "use *** visible"
    assert record["response"] == "line1\nline2 ***"
    assert record["nested"] == {"items": ["x***"], "count": 2}


class _FlakyGenerator:
    """1回目だけ不正 JSON を返し、2回目以降は TemplateGenerator に委ねる偽生成器。"""

    def __init__(self, template: TemplateGenerator) -> None:
        self.template = template
        self.calls: list[int] = []

    def generate(self, request: GenerationRequest, prompt: str, *, attempt: int) -> str:
        self.calls.append(attempt)
        if attempt == 1:
            return "not json"
        return self.template.generate(request, prompt, attempt=attempt)


def test_pipeline_は不正JSONのあとリトライして採用する(tmp_path: Path) -> None:
    pack = GenerationPack.from_dict(_pack_data())
    effects_path = tmp_path / "effects.json"
    effects_path.write_text(
        json.dumps({"positive": {"affection": 10}, "neutral": {}, "tense": {"affection": -5}}),
        encoding="utf-8",
    )
    table = load_effect_table(effects_path, axes=["affection"])
    generator = _FlakyGenerator(TemplateGenerator())
    settings = GenerationSettings(
        seed=1,
        max_requests=1,
        retry=3,
        run_id="smoke-run",
        run_dir=tmp_path / "run",
    )
    pipeline = GenerationPipeline(pack, table, generator, settings)
    report = pipeline.run()
    assert report == GenerationReport(requests=1, accepted=1, rejected=0, pending=1)
    assert generator.calls == [1, 2]
    log_path = tmp_path / "run" / "log.jsonl"
    log_records = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines()]
    assert [record["reject_reason"] for record in log_records] == ["llm_invalid_json", ""]
    assert all(record["stage"] == "generate" for record in log_records)
    assert [record["attempt"] for record in log_records] == [1, 2]
    run_data = json.loads((tmp_path / "run" / "run.json").read_text(encoding="utf-8"))
    assert set(run_data) == {
        "pack",
        "effects",
        "seed",
        "cli_flags",
        "model",
        "prompt_version",
        "semantic_check",
    }
    candidates = json.loads((tmp_path / "run" / "candidates.json").read_text(encoding="utf-8"))
    assert [item["id"] for item in candidates] == ["smoke-run:req-0001"]
    assert (tmp_path / "run" / "requests.json").is_file()


def _write_effects(path: Path) -> Path:
    """スモーク用の effect table を書き出す。"""
    path.write_text(
        json.dumps({"positive": {"affection": 10}, "neutral": {}, "tense": {"affection": -5}}),
        encoding="utf-8",
    )
    return path


def _smoke_candidates(tmp_path: Path, count: int) -> tuple[GenerationPack, list, list]:
    """seed 固定の列挙と、それに対応する検証済み候補を作る。"""
    pack = GenerationPack.from_dict(_pack_data())
    table = load_effect_table(_write_effects(tmp_path / "effects.json"), axes=["affection"])
    requests = enumerate_requests(pack, seed=1, max_requests=count)
    candidates = []
    for index, request in enumerate(requests):
        result = GenerationResult(
            lines=(
                GenLine(
                    speaker=request.participants[0],
                    text=f"smoke candidate {index} {request.id}",
                ),
            ),
            outcome="positive",
            tags=("daily",),
        )
        candidates.append(to_candidate(pack, request, result, "smoke-run", table))
    return pack, requests, candidates


def test_approval_承認と却下は冪等で逆操作は拒否する(tmp_path: Path) -> None:
    pack, requests, candidates = _smoke_candidates(tmp_path, 2)
    run_dir = tmp_path / "run"
    store = ApprovalStore(run_dir, [request.id for request in requests], pack)
    store.add_pending(requests[0].id, candidates[0])
    store.add_pending(requests[1].id, candidates[1])
    assert [item["id"] for item in store.to_state()["items"]] == [1, 2]

    store.approve(1)
    store.approve(1)
    approved_state = store.to_state()
    assert approved_state["items"][0]["status"] == "approved"
    assert approved_state["items"][0]["reason"] == ""
    assert (run_dir / "approved_candidates-000.json").is_file()
    with pytest.raises(GenerationError):
        store.reject(1, "human_reject")

    store.reject(2, "human_reject")
    store.reject(2, "human_reject")
    rejected_state = store.to_state()
    assert rejected_state["items"][1]["status"] == "rejected"
    assert rejected_state["items"][1]["reason"] == "human_reject"
    with pytest.raises(GenerationError):
        store.reject(2, "schema")
    with pytest.raises(GenerationError):
        store.approve(2)

    with pytest.raises(GenerationError):
        store.approve(99)
    with pytest.raises(GenerationError):
        store.reject(1, "bogus")
    with pytest.raises(GenerationError):
        store.approve(True)
    with pytest.raises(GenerationError):
        store.add_pending(requests[0].id, candidates[0])
    with pytest.raises(GenerationError):
        store.add_pending("req-9999", candidates[0])


def test_approval_承認でchunkが増え却下は入らない(tmp_path: Path) -> None:
    pack, requests, candidates = _smoke_candidates(tmp_path, 3)
    run_dir = tmp_path / "run"
    store = ApprovalStore(run_dir, [request.id for request in requests], pack)
    store.sync()
    assert (run_dir / "approvals.json").is_file()
    assert load_approved_candidates(run_dir) == []
    chunk_path = run_dir / "approved_candidates-000.json"
    assert not chunk_path.exists()

    for request, candidate in zip(requests, candidates, strict=True):
        store.add_pending(request.id, candidate)
    assert load_approved_candidates(run_dir) == []

    store.approve(1)
    assert chunk_path.is_file()
    loaded = load_approved_candidates(run_dir)
    assert [candidate.id for candidate in loaded] == [candidates[0].id]
    chunk_data = json.loads(chunk_path.read_text(encoding="utf-8"))
    assert set(chunk_data) == {"candidates"}
    assert [item["id"] for item in chunk_data["candidates"]] == [candidates[0].id]

    store.reject(2, "human_reject")
    assert [candidate.id for candidate in load_approved_candidates(run_dir)] == [candidates[0].id]

    store.approve(3)
    loaded = load_approved_candidates(run_dir)
    assert [candidate.id for candidate in loaded] == [candidates[0].id, candidates[2].id]


def test_approval_改竄ストアとchunk不一致は拒否する(tmp_path: Path) -> None:
    pack, requests, candidates = _smoke_candidates(tmp_path, 2)
    run_dir = tmp_path / "run"
    request_ids = ["req-0001", "req-0002"]
    store = ApprovalStore(run_dir, request_ids, pack)
    store.add_pending("req-0001", candidates[0])
    valid_state = store.to_state()
    approvals_path = run_dir / "approvals.json"

    def write_state(data: object) -> None:
        approvals_path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

    base_item = valid_state["items"][0]
    mutations = []
    mutations.append({**valid_state, "extra": 1})
    mutations.append({"next_id": 2})
    mutations.append({"next_id": 1, "items": valid_state["items"]})
    mutations.append(
        {
            "next_id": 3,
            "items": [
                base_item,
                {**copy.deepcopy(base_item), "id": 2, "request_id": "req-0001"},
            ],
        }
    )
    mutations.append(
        {
            "next_id": 3,
            "items": [
                base_item,
                {**copy.deepcopy(base_item), "id": 2, "request_id": "req-9999"},
            ],
        }
    )
    mutations.append({"next_id": 2, "items": [{**copy.deepcopy(base_item), "status": "unknown"}]})
    mutations.append(
        {
            "next_id": 2,
            "items": [{**copy.deepcopy(base_item), "status": "pending", "reason": "schema"}],
        }
    )
    mutations.append(
        {
            "next_id": 2,
            "items": [{**copy.deepcopy(base_item), "status": "approved", "reason": "schema"}],
        }
    )
    mutations.append(
        {
            "next_id": 2,
            "items": [{**copy.deepcopy(base_item), "status": "rejected", "reason": ""}],
        }
    )
    mutations.append(
        {
            "next_id": 2,
            "items": [{**copy.deepcopy(base_item), "status": "rejected", "reason": "bogus"}],
        }
    )
    mutations.append(
        {
            "next_id": 3,
            "items": [
                base_item,
                {**copy.deepcopy(base_item), "request_id": "req-0002"},
            ],
        }
    )
    mutations.append({"next_id": 2, "items": [{**copy.deepcopy(base_item), "extra": 1}]})
    bad_candidate = copy.deepcopy(base_item["candidate"])
    bad_candidate["participants"] = ["akari", "ghost"]
    mutations.append(
        {"next_id": 2, "items": [{**copy.deepcopy(base_item), "candidate": bad_candidate}]}
    )
    bad_axis = copy.deepcopy(base_item["candidate"])
    bad_axis["conditions"]["relationship"]["axis"] = "unknown_axis"
    mutations.append({"next_id": 2, "items": [{**copy.deepcopy(base_item), "candidate": bad_axis}]})
    for mutated in mutations:
        write_state(mutated)
        with pytest.raises(GenerationError):
            ApprovalStore(run_dir, request_ids, pack)

    approvals_path.write_text("{not json", encoding="utf-8")
    with pytest.raises(GenerationError):
        ApprovalStore(run_dir, request_ids, pack)
    with pytest.raises(GenerationError):
        load_approved_candidates(run_dir)

    raw_valid = json.dumps(valid_state, ensure_ascii=False).encode("utf-8")
    approvals_path.write_bytes(b"\xef\xbb\xbf" + raw_valid)
    with pytest.raises(GenerationError):
        ApprovalStore(run_dir, request_ids, pack)
    with pytest.raises(GenerationError):
        load_approved_candidates(run_dir)

    approvals_path.write_bytes(raw_valid + b" " * (5 * 1024 * 1024))
    with pytest.raises(GenerationError):
        ApprovalStore(run_dir, request_ids, pack)
    with pytest.raises(GenerationError):
        load_approved_candidates(run_dir)

    write_state(valid_state)
    fresh = ApprovalStore(run_dir, request_ids, pack)
    before = fresh.to_state()
    with pytest.raises(GenerationError):
        fresh.from_state({"next_id": 9, "items": "bad"})
    assert fresh.to_state() == before
    with pytest.raises(GenerationError):
        ApprovalStore(run_dir, ["req-0002"], pack)
    with pytest.raises(GenerationError):
        ApprovalStore(run_dir, request_ids, pack, max_items=0)

    fresh.approve(1)
    chunk_path = run_dir / "approved_candidates-000.json"
    assert chunk_path.is_file()
    chunk_path.unlink()
    with pytest.raises(GenerationError):
        load_approved_candidates(run_dir)
    fresh.sync()
    assert [candidate.id for candidate in load_approved_candidates(run_dir)] == [candidates[0].id]
    write_state(valid_state)
    with pytest.raises(GenerationError):
        load_approved_candidates(run_dir)


def test_cli_generateは固定行を出し不正packはexit1になる(tmp_path: Path) -> None:
    script = Path(__file__).resolve().parents[1] / "scripts" / "generation_cli.py"
    pack_path = tmp_path / "pack.json"
    _write_pack(pack_path)
    effects_path = _write_effects(tmp_path / "effects.json")
    env = dict(os.environ)
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"

    def invoke(*cli_args: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            [sys.executable, str(script), *cli_args],
            cwd=tmp_path,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            env=env,
            check=False,
        )

    expected = "GEN OK: requests=4 accepted=4 rejected=0 pending=4"
    first = invoke(
        "generate",
        "--pack",
        str(pack_path),
        "--effects",
        str(effects_path),
        "--seed",
        "202",
        "--max-requests",
        "4",
        "--generator",
        "template",
        "--run-id",
        "smoke-e2e",
    )
    assert first.returncode == 0, first.stderr
    assert first.stdout.strip().splitlines()[-1] == expected
    run_dir = tmp_path / "data" / "generated" / "smoke-e2e"
    assert (run_dir / "approvals.json").is_file()
    assert not list(run_dir.glob("approved_candidates-*.json"))

    second = invoke(
        "generate",
        "--pack",
        str(pack_path),
        "--effects",
        str(effects_path),
        "--seed",
        "202",
        "--max-requests",
        "4",
        "--generator",
        "template",
        "--run-id",
        "smoke-e2e-2",
    )
    assert second.returncode == 0, second.stderr
    assert second.stdout.strip().splitlines()[-1] == expected

    listed = invoke("list", "--run", "smoke-e2e")
    assert listed.returncode == 0, listed.stderr
    list_lines = listed.stdout.strip().splitlines()
    assert len(list_lines) == 4
    assert list_lines[0].split("\t") == ["1", "pending", "req-0001"]

    approved = invoke("approve", "--run", "smoke-e2e", "1")
    assert approved.returncode == 0, approved.stderr
    loaded = load_approved_candidates(run_dir)
    assert [candidate.id for candidate in loaded] == ["smoke-e2e:req-0001"]

    rejected = invoke("reject", "--run", "smoke-e2e", "2", "--reason", "human_reject")
    assert rejected.returncode == 0, rejected.stderr
    assert [candidate.id for candidate in load_approved_candidates(run_dir)] == [
        "smoke-e2e:req-0001"
    ]

    synced = invoke("sync", "--run", "smoke-e2e")
    assert synced.returncode == 0, synced.stderr

    traversal = invoke("list", "--run", "..")
    assert traversal.returncode == 1

    bad_pack = tmp_path / "bad_pack.json"
    bad_pack.write_text("{not json", encoding="utf-8")
    invalid = invoke(
        "generate",
        "--pack",
        str(bad_pack),
        "--effects",
        str(effects_path),
        "--seed",
        "1",
        "--max-requests",
        "1",
        "--generator",
        "template",
        "--run-id",
        "bad-run",
    )
    assert invalid.returncode == 1
    assert "GEN OK:" not in invalid.stdout

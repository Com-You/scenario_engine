"""生成パイプラインの独立契約テスト（AC-29〜AC-39）。

実装（src/scenario_engine/generation）を参照せず、spec / design / 契約メモだけから
受け入れ基準を表明する。
"""

from __future__ import annotations

import ast
import contextlib
import hashlib
import http.server
import json
import os
import socket
import subprocess
import sys
import threading
import time
from collections.abc import Callable, Iterator, Mapping
from dataclasses import FrozenInstanceError
from itertools import combinations
from pathlib import Path
from typing import Any, cast

import pytest

from scenario_engine.generation import (
    ApprovalSink,
    ApprovalStore,
    AxisInfo,
    CastMember,
    GenerationError,
    GenerationPack,
    GenerationPipeline,
    GenerationReport,
    GenerationRequest,
    GenerationResult,
    GenerationSettings,
    GeneratorError,
    GeneratorTimeoutError,
    GenLine,
    LogWriter,
    OpenAICompatibleGenerator,
    OpenCodeCLIGenerator,
    OpenCodeCLISemanticChecker,
    PackEffectTable,
    PromptTooLongError,
    SemanticChecker,
    TemplateGenerator,
    build_child_env,
    build_prompt,
    enumerate_requests,
    extract_raw_result,
    extract_text_events,
    load_approved_candidates,
    load_effect_table,
    load_pack,
    normalize_lines,
    run_cli,
    to_candidate,
    write_work_config,
)
from scenario_engine.pool.candidate import Candidate

REPO = Path(__file__).resolve().parents[1]
CLI_PATH = REPO / "scripts" / "generation_cli.py"
MAX_FILE_BYTES = 1024 * 1024
MAX_PROMPT_BYTES = 24 * 1024
LOG_REQUIRED_KEYS = {
    "request_id",
    "attempt",
    "stage",
    "prompt_sha256",
    "prompt",
    "response",
    "outcome",
    "reject_reason",
    "model",
    "elapsed_ms",
}
REJECT_REASONS = {
    "schema",
    "unknown_character",
    "unknown_axis",
    "unknown_place",
    "duplicate_id",
    "duplicate_lines",
    "too_long",
    "llm_invalid_json",
    "timeout",
    "forbidden",
}
ENV_ALLOWLIST = {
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
}


def _cast_member(index: int, **overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": f"char{index:02d}",
        "name": f"Name{index:02d}",
        "personality": f"Personality{index:02d}",
        "speech": f"Speech{index:02d}",
        "goal": f"Goal{index:02d}",
        "forbidden": f"Forbidden{index:02d}",
        "role": "student",
    }
    data.update(overrides)
    return data


def _main_cast() -> list[dict[str, Any]]:
    return [
        _cast_member(1, id="alice", name="AliceName"),
        _cast_member(2, id="bob", name="BobName"),
        _cast_member(3, id="carol", name="CarolName"),
        _cast_member(4, id="dave", name="DaveName"),
    ]


def _main_axes() -> list[dict[str, Any]]:
    return [
        {"key": "affection", "label": "好感", "bands": [[0, 20], [21, 60], [61, 100]]},
        {"key": "trust", "label": "信頼", "bands": [[0, 50], [51, 100]]},
    ]


def _main_pack_dict() -> dict[str, Any]:
    return {
        "cast": _main_cast(),
        "axes": _main_axes(),
        "places": ["classroom", "rooftop"],
        "slots": ["morning", "lunch", "after_school"],
        "default_cooldown": 4,
        "scene_hints": ["hint-0", "hint-1", "hint-2"],
    }


def _main_pack() -> GenerationPack:
    return GenerationPack.from_dict(_main_pack_dict())


def _main_effect_dict() -> dict[str, dict[str, int]]:
    return {
        "positive": {"affection": 10, "trust": 3},
        "neutral": {"affection": 0, "trust": 0},
        "tense": {"affection": -5, "trust": -2},
    }


def _main_effect_table() -> PackEffectTable:
    return PackEffectTable.from_dict(_main_effect_dict(), axes={"affection", "trust"})


def _enum_pack_dict() -> dict[str, Any]:
    return {
        "cast": [
            _cast_member(1, id="alice", name="AliceName"),
            _cast_member(2, id="bob", name="BobName"),
            _cast_member(3, id="carol", name="CarolName"),
        ],
        "axes": [
            {"key": "affection", "label": "好感", "bands": [[0, 20], [21, 60]]},
            {"key": "trust", "label": "信頼", "bands": [[0, 50]]},
        ],
        "places": ["classroom", "rooftop"],
        "slots": ["morning", "lunch"],
        "default_cooldown": 4,
        "scene_hints": ["h0", "h1", "h2", "h3"],
    }


def _zero_bands_pack_dict() -> dict[str, Any]:
    data = _main_pack_dict()
    data["axes"] = [{"key": "affection", "label": "好感", "bands": []}]
    return data


def _huge_pack_dict() -> dict[str, Any]:
    bands = [[index * 2, index * 2 + 1] for index in range(50)]
    return {
        "cast": [_cast_member(index) for index in range(50)],
        "axes": [
            {"key": f"axis{index:02d}", "label": f"Axis {index}", "bands": bands}
            for index in range(50)
        ],
        "places": [f"place-{index:02d}" for index in range(50)],
        "slots": [f"slot-{index:02d}" for index in range(24)],
        "default_cooldown": 4,
        "scene_hints": ["hint"],
    }


def _request_dict(**overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": "req-0001",
        "participants": ["alice", "bob"],
        "place": "classroom",
        "time_label": "lunch",
        "slot": "lunch",
        "band": {"affection": [21, 60]},
        "scene_hint": "hint-1",
    }
    data.update(overrides)
    return data


def _expected_request_map(pack_dict: dict[str, Any]) -> dict[tuple[Any, ...], str]:
    cast_ids = sorted(str(member["id"]) for member in pack_dict["cast"])
    pairs = list(combinations(cast_ids, 2))
    places = list(pack_dict["places"])
    slots = list(pack_dict["slots"])
    flat_bands: list[tuple[str, int, int]] = []
    for axis in pack_dict["axes"]:
        for band in axis["bands"]:
            flat_bands.append((axis["key"], band[0], band[1]))
    hints = list(pack_dict["scene_hints"])
    expected: dict[tuple[Any, ...], str] = {}
    for pair_index, pair in enumerate(pairs):
        for place_index, place in enumerate(places):
            for slot_index, slot in enumerate(slots):
                for band_index, (axis, low, high) in enumerate(flat_bands):
                    index = (
                        (pair_index * len(places) + place_index) * len(slots) + slot_index
                    ) * len(flat_bands) + band_index
                    hint = hints[index % len(hints)] if hints else ""
                    expected[(pair, place, slot, axis, low, high)] = hint
    return expected


def _strip_id(data: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in data.items() if key != "id"}


def _request_key(request: GenerationRequest) -> tuple[Any, ...]:
    data = request.to_dict()
    band = data["band"]
    axis = next(iter(band))
    low, high = band[axis]
    return (tuple(data["participants"]), data["place"], data["slot"], axis, low, high)


def _assert_requests_match_expected(
    requests: list[GenerationRequest], expected: dict[tuple[Any, ...], str]
) -> None:
    for request in requests:
        data = request.to_dict()
        assert data["time_label"] == data["slot"]
        assert data["scene_hint"] == expected[_request_key(request)]


class _FakeGenerator:
    def __init__(self, responder: Callable[[GenerationRequest, int], str]) -> None:
        self._responder = responder
        self.calls: list[tuple[GenerationRequest, str, int]] = []

    def generate(self, request: GenerationRequest, prompt: str = "", *, attempt: int = 1) -> str:
        self.calls.append((request, prompt, attempt))
        return self._responder(request, attempt)


class _FakeSemanticChecker:
    def __init__(self, result: object = True) -> None:
        self.result = result
        self.calls: list[tuple[GenerationRequest, GenerationResult]] = []

    def check(self, request: GenerationRequest, result: GenerationResult) -> bool:
        self.calls.append((request, result))
        if isinstance(self.result, BaseException):
            raise self.result
        return cast(bool, self.result)


class _FailingSink:
    def __init__(self) -> None:
        self.calls: list[tuple[str, Candidate]] = []

    def add_pending(self, request_id: str, candidate: Candidate) -> None:
        self.calls.append((request_id, candidate))
        raise GenerationError("already exists")


def _response_json(
    request: GenerationRequest,
    *,
    lines: list[dict[str, Any]] | None = None,
    outcome: str = "positive",
    tags: list[str] | None = None,
    extra: dict[str, Any] | None = None,
) -> str:
    payload: dict[str, Any] = {
        "lines": (
            lines
            if lines is not None
            else [{"speaker": request.participants[0], "text": "こんにちは"}]
        ),
        "outcome": outcome,
        "tags": tags if tags is not None else ["daily"],
    }
    if extra:
        payload.update(extra)
    return json.dumps(payload, ensure_ascii=False)


def _settings(run_dir: Path, **overrides: Any) -> GenerationSettings:
    params: dict[str, Any] = {
        "seed": 42,
        "max_requests": 1,
        "retry": 3,
        "timeout": 10,
        "semantic_check": False,
        "run_id": "run-1",
        "run_dir": run_dir,
        "model": "test-model",
        "cli_flags": {"flag": "on"},
        "prompt_version": "1",
    }
    params.update(overrides)
    return GenerationSettings(**params)


def _run_pipeline(
    base: Path,
    *,
    generator: Any,
    pack: GenerationPack | None = None,
    effect_table: PackEffectTable | None = None,
    semantic_checker: Any = None,
    approval_sink: Any = None,
    **settings_overrides: Any,
) -> tuple[GenerationReport, Path, GenerationSettings]:
    pack = pack or _main_pack()
    effect_table = effect_table or _main_effect_table()
    run_dir = base / "run"
    settings = _settings(run_dir, **settings_overrides)
    pipeline = GenerationPipeline(
        pack,
        effect_table,
        generator,
        settings,
        semantic_checker=semantic_checker,
        approval_sink=approval_sink,
    )
    report = pipeline.run()
    return report, run_dir, settings


def _read_jsonl(path: Path) -> list[dict[str, Any]]:
    text = path.read_text(encoding="utf-8")
    return [json.loads(line) for line in text.splitlines() if line]


def _contains_string(value: object, needle: str) -> bool:
    if isinstance(value, str):
        return needle in value
    if isinstance(value, Mapping):
        return any(_contains_string(item, needle) for item in value.values())
    if isinstance(value, list):
        return any(_contains_string(item, needle) for item in value)
    return False


def _write_json(path: Path, data: object) -> Path:
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return path


def _simple_candidate(index: int) -> Candidate:
    return Candidate(
        id=f"simple:{index:04d}",
        participants=["alice", "bob"],
        lines=[{"speaker": "alice", "text": f"台詞{index}"}],
        location="classroom",
        time_window=["lunch"],
        conditions={
            "relationship": {
                "from": "a",
                "to": "b",
                "axis": "affection",
                "min": 0,
                "max": 50,
            }
        },
        effects={"affection": 10},
        tags=["daily"],
        slot="lunch",
    )


def _big_candidate(index: int) -> Candidate:
    return Candidate(
        id=f"r1:{index:04d}",
        participants=["alice", "bob"],
        lines=[{"speaker": "alice", "text": "x" * 2000} for _ in range(50)],
        location="classroom",
        time_window=["lunch"],
        conditions={
            "relationship": {
                "from": "a",
                "to": "b",
                "axis": "affection",
                "min": 0,
                "max": 50,
            }
        },
        effects={"affection": 10},
        tags=["daily"],
        slot="lunch",
    )


def _store_with_pending(
    run_dir: Path,
    pack: GenerationPack,
    count: int,
    *,
    big: bool = False,
    max_items: int = 1000,
) -> tuple[ApprovalStore, list[str]]:
    request_ids = [f"req-{index:04d}" for index in range(1, count + 1)]
    store = ApprovalStore(run_dir, request_ids, pack, max_items=max_items)
    for index in range(1, count + 1):
        candidate = _big_candidate(index) if big else _simple_candidate(index)
        store.add_pending(request_ids[index - 1], candidate)
    return store, request_ids


def _approve_all(store: ApprovalStore, count: int) -> None:
    for item_id in range(1, count + 1):
        store.approve(item_id)


def _chunk_files(run_dir: Path) -> list[Path]:
    return sorted(run_dir.glob("approved_candidates-*.json"))


def _expect_generation_error(func: Callable[..., object], *args: object, **kwargs: object) -> None:
    with pytest.raises(GenerationError):
        func(*args, **kwargs)


def _expect_generator_error(func: Callable[..., object], *args: object, **kwargs: object) -> None:
    with pytest.raises(GeneratorError):
        func(*args, **kwargs)


def _assert_error_hides(
    func: Callable[..., object],
    forbidden: tuple[str, ...],
    *args: object,
    **kwargs: object,
) -> None:
    with pytest.raises(GenerationError) as exc_info:
        func(*args, **kwargs)
    message = str(exc_info.value)
    for token in forbidden:
        assert token not in message


def _run_cli(
    args: list[str],
    *,
    cwd: Path,
    env: Mapping[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    merged_env = dict(os.environ)
    merged_env["PYTHONUTF8"] = "1"
    if env:
        merged_env.update(env)
    return subprocess.run(
        [sys.executable, str(CLI_PATH), *args],
        cwd=str(cwd),
        env=merged_env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=60,
    )


def _generate_args(
    pack_path: Path,
    effects_path: Path,
    *,
    seed: int,
    max_requests: int,
    run_id: str,
    generator: str = "template",
    extra: list[str] | None = None,
) -> list[str]:
    args = [
        "generate",
        "--pack",
        str(pack_path),
        "--effects",
        str(effects_path),
        "--seed",
        str(seed),
        "--max-requests",
        str(max_requests),
        "--run-id",
        run_id,
        "--generator",
        generator,
    ]
    if extra:
        args.extend(extra)
    return args


def _last_line(stdout: str) -> str:
    lines = stdout.splitlines()
    assert lines
    return lines[-1]


def test_列挙は決定的で異seedは列が変わる() -> None:
    pack = _main_pack()
    first = [request.to_dict() for request in enumerate_requests(pack, 42, 10)]
    second = [request.to_dict() for request in enumerate_requests(pack, 42, 10)]
    assert first == second
    assert [request.id for request in enumerate_requests(pack, 42, 10)] == [
        f"req-{index:04d}" for index in range(1, 11)
    ]
    other = [request.to_dict() for request in enumerate_requests(pack, 43, 10)]
    assert other != first
    first_keys = {_request_key(request) for request in enumerate_requests(pack, 42, 10)}
    other_keys = {_request_key(request) for request in enumerate_requests(pack, 43, 10)}
    assert first_keys != other_keys
    small_pack = GenerationPack.from_dict(_enum_pack_dict())
    seed_a = [request.to_dict() for request in enumerate_requests(small_pack, 1, 100)]
    seed_b = [request.to_dict() for request in enumerate_requests(small_pack, 2, 100)]
    assert len(seed_a) == 36
    assert {json.dumps(_strip_id(item), sort_keys=True) for item in seed_a} == {
        json.dumps(_strip_id(item), sort_keys=True) for item in seed_b
    }
    assert seed_a != seed_b
    zero_pack = GenerationPack.from_dict(_zero_bands_pack_dict())
    assert enumerate_requests(zero_pack, 42, 10) == []
    huge_pack = GenerationPack.from_dict(_huge_pack_dict())
    huge_requests = enumerate_requests(huge_pack, 42, 1)
    assert len(huge_requests) == 1
    assert huge_requests[0].id == "req-0001"


def test_列挙は全件時に期待集合と一致する() -> None:
    pack_dict = _enum_pack_dict()
    pack = GenerationPack.from_dict(pack_dict)
    requests = enumerate_requests(pack, 42, 100)
    expected = _expected_request_map(pack_dict)
    assert len(requests) == 36
    assert len(expected) == 36
    assert {_request_key(request) for request in requests} == set(expected)
    assert {request.id for request in requests} == {f"req-{index:04d}" for index in range(1, 37)}
    _assert_requests_match_expected(requests, expected)


@pytest.mark.parametrize("bad", [0, 1001, True, -1])
def test_列挙はmax_requests境界を検証する(bad: object) -> None:
    _expect_generation_error(enumerate_requests, _main_pack(), 1, cast(Any, bad))


def test_生応答の数値と未知キーは捨てPackEffectTableのみ(tmp_path: Path) -> None:
    raw = json.dumps(
        {
            "lines": [{"speaker": "alice", "text": "hello"}],
            "outcome": "positive",
            "tags": ["x"],
            "effects": {"affection": 987654},
            "delta": 987654,
            "unknown_key": "should_drop",
        },
        ensure_ascii=False,
    )
    extracted = extract_raw_result(raw)
    assert set(extracted) == {"lines", "outcome", "tags"}
    assert extracted["outcome"] == "positive"
    assert extracted["tags"] == ["x"]
    assert extracted["lines"] == [{"speaker": "alice", "text": "hello"}]

    def responder(request: GenerationRequest, attempt: int) -> str:
        return _response_json(
            request,
            lines=[{"speaker": request.participants[0], "text": "応答"}],
            outcome="positive",
            tags=["x"],
            extra={"effects": {"affection": 987654}, "delta": 987654, "extra": "drop"},
        )

    generator = _FakeGenerator(responder)
    report, run_dir, _ = _run_pipeline(tmp_path, generator=generator)
    assert report == GenerationReport(requests=1, accepted=1, rejected=0, pending=1)
    candidates_text = (run_dir / "candidates.json").read_text(encoding="utf-8")
    assert "987654" not in candidates_text
    candidates = json.loads(candidates_text)
    assert len(candidates) == 1
    assert candidates[0]["effects"] == _main_effect_dict()["positive"]
    assert set(candidates[0]["effects"]) == {"affection", "trust"}
    table = _main_effect_table()
    assert (
        table.effects_for("positive", axes={"affection", "trust"})
        == _main_effect_dict()["positive"]
    )
    _expect_generation_error(
        GenerationResult.from_dict,
        {
            "lines": [{"speaker": "alice", "text": "hi"}],
            "outcome": "positive",
            "tags": ["x"],
            "effects": {"affection": 999},
        },
    )


def test_台詞と結果は応答由来である(tmp_path: Path) -> None:
    captured: list[dict[str, Any]] = []

    def responder(request: GenerationRequest, attempt: int) -> str:
        lines = [
            {"speaker": request.participants[0], "text": "応答由来の発言A"},
            {"speaker": "narrator", "text": "応答由来の地の文B"},
        ]
        raw = _response_json(request, lines=lines, outcome="tense", tags=["custom_z", "custom_a"])
        captured.append({"lines": lines, "raw": raw, "slot": request.slot})
        return raw

    generator = _FakeGenerator(responder)
    report, run_dir, _ = _run_pipeline(tmp_path, generator=generator)
    assert report.requests == 1
    assert report.accepted == 1
    candidates = json.loads((run_dir / "candidates.json").read_text(encoding="utf-8"))
    assert candidates[0]["lines"] == captured[0]["lines"]
    assert candidates[0]["tags"] == ["custom_a", "custom_z", captured[0]["slot"]]
    assert candidates[0]["effects"] == _main_effect_dict()["tense"]
    parsed = GenerationResult.from_dict(extract_raw_result(captured[0]["raw"]))
    assert parsed.outcome == "tense"
    assert list(parsed.tags) == ["custom_z", "custom_a"]
    assert [line.text for line in parsed.lines] == ["応答由来の発言A", "応答由来の地の文B"]
    assert parsed.lines[0].speaker == generator.calls[0][0].participants[0]


def test_TemplateGeneratorは決定的でoutcomeを巡回する() -> None:
    pack = _main_pack()
    request = enumerate_requests(pack, 42, 1)[0]
    generator = TemplateGenerator()
    responses = [generator.generate(request, "", attempt=attempt) for attempt in (1, 2, 3, 4)]
    assert responses[0] == generator.generate(request, "", attempt=1)
    extracted = [extract_raw_result(response) for response in responses]
    assert [item["outcome"] for item in extracted] == [
        "positive",
        "neutral",
        "tense",
        "positive",
    ]
    results = [GenerationResult.from_dict(item) for item in extracted]
    assert all(list(result.tags) == ["daily"] for result in results)
    allowed_speakers = {*request.participants, "narrator"}
    assert all(line.speaker in allowed_speakers for result in results for line in result.lines)
    assert any(request.id in line.text for result in results for line in result.lines)
    with pytest.raises(ValueError):
        generator.generate(request, "", attempt=0)
    with pytest.raises(ValueError):
        generator.generate(request, "", attempt=cast(Any, True))


@pytest.mark.parametrize(
    ("expected_reason", "responder"),
    [
        pytest.param(
            "unknown_character",
            lambda request: _response_json(request, lines=[{"speaker": "ghost", "text": "hi"}]),
            id="unknown_character",
        ),
        pytest.param(
            "too_long",
            lambda request: _response_json(
                request,
                lines=[{"speaker": request.participants[0], "text": "あ" * 2001}],
            ),
            id="text-2001",
        ),
        pytest.param(
            "too_long",
            lambda request: _response_json(
                request,
                lines=[
                    {"speaker": request.participants[0], "text": f"line-{index}"}
                    for index in range(51)
                ],
            ),
            id="lines-51",
        ),
        pytest.param(
            "too_long",
            lambda request: _response_json(request, tags=[f"tag-{index}" for index in range(21)]),
            id="tags-21",
        ),
        pytest.param(
            "too_long",
            lambda request: _response_json(request, tags=["t" * 101]),
            id="tag-101",
        ),
    ],
)
def test_決定的検証は有限語彙で拒否する(
    tmp_path: Path, expected_reason: str, responder: Callable[[GenerationRequest], str]
) -> None:
    pack = _main_pack()
    requests = enumerate_requests(pack, 42, 1)
    store = ApprovalStore(tmp_path / "run", {requests[0].id}, pack)
    generator = _FakeGenerator(lambda request, attempt: responder(request))
    report, run_dir, _ = _run_pipeline(tmp_path, generator=generator, approval_sink=store)
    assert report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    assert len(generator.calls) == 1
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    generate_lines = [line for line in log_lines if line["stage"] == "generate"]
    assert len(generate_lines) == 1
    assert generate_lines[0]["request_id"] == requests[0].id
    assert generate_lines[0]["attempt"] == 1
    assert generate_lines[0]["reject_reason"] == expected_reason
    assert generate_lines[0]["reject_reason"] in REJECT_REASONS
    assert json.loads((run_dir / "candidates.json").read_text(encoding="utf-8")) == []
    assert store.to_state()["items"] == []


def test_重複台詞はduplicate_linesで拒否される(tmp_path: Path) -> None:
    pack = _main_pack()
    requests = enumerate_requests(pack, 42, 2)
    request_ids = {request.id for request in requests}
    store = ApprovalStore(tmp_path / "run", request_ids, pack)
    generator = _FakeGenerator(
        lambda request, attempt: _response_json(
            request,
            lines=[{"speaker": "narrator", "text": "同じ台詞"}],
            tags=["dup"],
        )
    )
    report, run_dir, _ = _run_pipeline(
        tmp_path, generator=generator, approval_sink=store, max_requests=2
    )
    assert report == GenerationReport(requests=2, accepted=1, rejected=1, pending=1)
    assert len(generator.calls) == 2
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    assert [line["reject_reason"] for line in log_lines] == ["", "duplicate_lines"]
    assert log_lines[1]["reject_reason"] in REJECT_REASONS
    assert len(store.to_state()["items"]) == 1


def test_add_pending失敗はduplicate_idで拒否される(tmp_path: Path) -> None:
    sink = _FailingSink()
    generator = _FakeGenerator(lambda request, attempt: _response_json(request))
    report, run_dir, _ = _run_pipeline(tmp_path, generator=generator, approval_sink=sink)
    assert report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    assert len(generator.calls) == 1
    assert len(sink.calls) == 1
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    assert log_lines[-1]["reject_reason"] == "duplicate_id"
    assert log_lines[-1]["reject_reason"] in REJECT_REASONS


def test_意味チェックは既定ONで無効化すると呼ばれない(tmp_path: Path) -> None:
    pack = _main_pack()
    requests = enumerate_requests(pack, 42, 1)
    off_base = tmp_path / "off"
    off_run_dir = off_base / "run"
    off_store = ApprovalStore(off_run_dir, {requests[0].id}, pack)
    off_generator = _FakeGenerator(lambda request, attempt: _response_json(request))
    off_checker = _FakeSemanticChecker(True)
    off_report, out_dir, _ = _run_pipeline(
        off_base,
        generator=off_generator,
        semantic_checker=off_checker,
        approval_sink=off_store,
        semantic_check=False,
    )
    assert out_dir == off_run_dir
    assert off_report == GenerationReport(requests=1, accepted=1, rejected=0, pending=1)
    assert off_checker.calls == []
    assert len(off_generator.calls) == 1
    run_data = json.loads((off_run_dir / "run.json").read_text(encoding="utf-8"))
    assert set(run_data) == {
        "pack",
        "effects",
        "seed",
        "cli_flags",
        "model",
        "prompt_version",
        "semantic_check",
    }
    assert run_data["seed"] == 42
    assert run_data["cli_flags"] == {"flag": "on"}
    assert run_data["model"] == "test-model"
    assert run_data["prompt_version"] == "1"
    assert run_data["semantic_check"] is False
    assert run_data["effects"] == _main_effect_dict()
    assert json.loads(json.dumps(run_data["pack"])) == _main_pack_dict()
    off_log = _read_jsonl(off_run_dir / "log.jsonl")
    assert not any(line["stage"] == "semantic" for line in off_log)

    false_base = tmp_path / "on-false"
    false_run_dir = false_base / "run"
    false_store = ApprovalStore(false_run_dir, {requests[0].id}, pack)
    false_generator = _FakeGenerator(lambda request, attempt: _response_json(request))
    false_checker = _FakeSemanticChecker(False)
    false_report, false_out, _ = _run_pipeline(
        false_base,
        generator=false_generator,
        semantic_checker=false_checker,
        approval_sink=false_store,
        semantic_check=True,
    )
    assert false_out == false_run_dir
    assert false_report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    assert len(false_checker.calls) == 1
    assert len(false_generator.calls) == 1
    assert false_checker.calls[0][0].id == requests[0].id
    assert false_checker.calls[0][1].outcome == "positive"
    false_log = _read_jsonl(false_run_dir / "log.jsonl")
    semantic_lines = [line for line in false_log if line["stage"] == "semantic"]
    assert len(semantic_lines) == 1
    assert semantic_lines[0]["reject_reason"] == "forbidden"
    assert semantic_lines[0]["reject_reason"] in REJECT_REASONS
    assert json.loads((false_run_dir / "candidates.json").read_text(encoding="utf-8")) == []
    assert false_store.to_state()["items"] == []
    false_run = json.loads((false_run_dir / "run.json").read_text(encoding="utf-8"))
    assert false_run["semantic_check"] is True

    true_base = tmp_path / "on-true"
    true_run_dir = true_base / "run"
    true_store = ApprovalStore(true_run_dir, {requests[0].id}, pack)
    true_checker = _FakeSemanticChecker(True)
    true_report, _, _ = _run_pipeline(
        true_base,
        generator=_FakeGenerator(lambda request, attempt: _response_json(request)),
        semantic_checker=true_checker,
        approval_sink=true_store,
        semantic_check=True,
    )
    assert true_report == GenerationReport(requests=1, accepted=1, rejected=0, pending=1)
    assert len(true_checker.calls) == 1
    assert len(true_store.to_state()["items"]) == 1

    pipeline_args = (
        _main_pack(),
        _main_effect_table(),
        off_generator,
        _settings(tmp_path, semantic_check=True),
    )
    with pytest.raises(GenerationError):
        GenerationPipeline(*pipeline_args, semantic_checker=None)
    checker_protocol: SemanticChecker = _FakeSemanticChecker(True)
    assert checker_protocol.check(
        requests[0], GenerationResult.from_dict(extract_raw_result(_response_json(requests[0])))
    )


@pytest.mark.parametrize(
    "checker_result",
    [
        pytest.param(GeneratorError("cli fail"), id="exception"),
        pytest.param(GeneratorTimeoutError("タイムアウト"), id="timeout-exception"),
        pytest.param(cast(Any, "yes"), id="str-return"),
        pytest.param(cast(Any, 1), id="int-return"),
    ],
)
def test_意味チェックの例外と不正戻り値はllm_invalid_json(
    tmp_path: Path, checker_result: object
) -> None:
    pack = _main_pack()
    requests = enumerate_requests(pack, 42, 1)
    run_dir = tmp_path / "run"
    store = ApprovalStore(run_dir, {requests[0].id}, pack)
    generator = _FakeGenerator(lambda request, attempt: _response_json(request))
    checker = _FakeSemanticChecker(checker_result)
    report, out_dir, _ = _run_pipeline(
        tmp_path,
        generator=generator,
        semantic_checker=checker,
        approval_sink=store,
        semantic_check=True,
    )
    assert out_dir == run_dir
    assert report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    assert len(generator.calls) == 1
    assert len(checker.calls) == 1
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    semantic_lines = [line for line in log_lines if line["stage"] == "semantic"]
    assert len(semantic_lines) == 1
    assert semantic_lines[0]["reject_reason"] == "llm_invalid_json"
    assert store.to_state()["items"] == []


def test_承認なしは入庫されず承認でchunkが増える(tmp_path: Path) -> None:
    pack = _main_pack()
    requests = enumerate_requests(pack, 42, 2)
    base = tmp_path / "generated"
    run_dir = base / "run"
    store = ApprovalStore(run_dir, {request.id for request in requests}, pack)
    generator = _FakeGenerator(lambda request, attempt: _response_json(request))
    report, out_dir, _ = _run_pipeline(
        base, generator=generator, approval_sink=store, max_requests=2
    )
    assert out_dir == run_dir
    assert report == GenerationReport(requests=2, accepted=2, rejected=0, pending=2)
    assert _chunk_files(run_dir) == []
    assert load_approved_candidates(run_dir) == []
    state = store.to_state()
    assert state["next_id"] == 3
    assert [item["id"] for item in state["items"]] == [1, 2]
    assert [item["status"] for item in state["items"]] == ["pending", "pending"]
    assert [item["request_id"] for item in state["items"]] == [request.id for request in requests]

    store.approve(1)
    assert [path.name for path in _chunk_files(run_dir)] == ["approved_candidates-000.json"]
    approved = load_approved_candidates(run_dir)
    assert len(approved) == 1
    assert approved[0].id == f"run-1:{requests[0].id}"
    store.reject(2, "human_reject")
    assert [item["status"] for item in store.to_state()["items"]] == [
        "approved",
        "rejected",
    ]
    assert load_approved_candidates(run_dir) == approved

    big_base = tmp_path / "big"
    big_run_dir = big_base / "run"
    big_store, request_ids = _store_with_pending(big_run_dir, pack, 12, big=True)
    assert len(request_ids) == 12
    _approve_all(big_store, 12)
    chunks = _chunk_files(big_run_dir)
    assert len(chunks) >= 2
    assert [path.name for path in chunks[:2]] == [
        "approved_candidates-000.json",
        "approved_candidates-001.json",
    ]
    assert all(path.stat().st_size <= MAX_FILE_BYTES for path in chunks)
    assert all(
        set(json.loads(path.read_text(encoding="utf-8"))) == {"candidates"} for path in chunks
    )
    loaded = load_approved_candidates(big_run_dir)
    assert [candidate.id for candidate in loaded] == [f"r1:{index:04d}" for index in range(1, 13)]
    assert all(item["status"] == "approved" for item in big_store.to_state()["items"])


def test_承認は冪等で改竄ストアは拒否(tmp_path: Path) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "idem" / "run"
    store, request_ids = _store_with_pending(run_dir, pack, 3)
    store.approve(1)
    state_after_approve = store.to_state()
    approvals_bytes = (run_dir / "approvals.json").read_bytes()
    chunk_bytes = (run_dir / "approved_candidates-000.json").read_bytes()
    store.approve(1)
    assert store.to_state() == state_after_approve
    assert (run_dir / "approvals.json").read_bytes() == approvals_bytes
    assert (run_dir / "approved_candidates-000.json").read_bytes() == chunk_bytes
    store.reject(2, "human_reject")
    state_after_reject = store.to_state()
    reject_bytes = (run_dir / "approvals.json").read_bytes()
    store.reject(2, "human_reject")
    assert store.to_state() == state_after_reject
    assert (run_dir / "approvals.json").read_bytes() == reject_bytes
    _expect_generation_error(store.reject, 1, "human_reject")
    _expect_generation_error(store.approve, 2)
    _expect_generation_error(store.reject, 2, "forbidden")
    store.reject(3, "human_reject")
    _expect_generation_error(store.approve, 3)
    _expect_generation_error(store.reject, 3, "forbidden")

    state = store.to_state()
    clone = ApprovalStore(tmp_path / "clone" / "run", set(request_ids), pack)
    clone.from_state(json.loads(json.dumps(state)))
    assert clone.to_state() == state
    state["items"][0]["status"] = "pending"
    assert store.to_state()["items"][0]["status"] == "approved"
    returned = clone.to_state()
    returned["items"][0]["status"] = "pending"
    assert clone.to_state()["items"][0]["status"] == "approved"
    before = clone.to_state()
    bad = json.loads(json.dumps(before))
    bad["items"][0]["status"] = "weird"
    _expect_generation_error(clone.from_state, bad)
    assert clone.to_state() == before


@pytest.mark.parametrize("bad_id", [0, -1, 999, True, "1", 1.5, None])
def test_承認ストアの不正idは拒否される(tmp_path: Path, bad_id: object) -> None:
    pack = _main_pack()
    store, _ = _store_with_pending(tmp_path / "run", pack, 2)
    _expect_generation_error(store.approve, cast(Any, bad_id))
    _expect_generation_error(store.reject, cast(Any, bad_id), "human_reject")
    assert [item["status"] for item in store.to_state()["items"]] == [
        "pending",
        "pending",
    ]


@pytest.mark.parametrize("bad_reason", ["", "other", None, 1, "HUMAN_REJECT"])
def test_承認ストアの不正reasonは拒否される(tmp_path: Path, bad_reason: object) -> None:
    pack = _main_pack()
    store, _ = _store_with_pending(tmp_path / "run", pack, 1)
    _expect_generation_error(store.reject, 1, cast(Any, bad_reason))
    assert store.to_state()["items"][0]["status"] == "pending"


def _tamper_top_extra(state: dict[str, Any]) -> None:
    state["extra"] = 1


def _tamper_item_extra(state: dict[str, Any]) -> None:
    state["items"][1]["extra"] = 1


def _tamper_item_missing_key(state: dict[str, Any]) -> None:
    del state["items"][1]["reason"]


def _tamper_status_invalid(state: dict[str, Any]) -> None:
    state["items"][1]["status"] = "weird"


def _tamper_pending_reason(state: dict[str, Any]) -> None:
    state["items"][1]["reason"] = "human_reject"


def _tamper_approved_reason(state: dict[str, Any]) -> None:
    state["items"][0]["reason"] = "human_reject"


def _tamper_rejected_empty_reason(state: dict[str, Any]) -> None:
    state["items"][2]["reason"] = ""


def _tamper_rejected_unknown_reason(state: dict[str, Any]) -> None:
    state["items"][2]["reason"] = "other"


def _tamper_request_unknown(state: dict[str, Any]) -> None:
    state["items"][1]["request_id"] = "req-9999"


def _tamper_request_duplicate(state: dict[str, Any]) -> None:
    state["items"][1]["request_id"] = state["items"][0]["request_id"]


def _tamper_id_duplicate(state: dict[str, Any]) -> None:
    state["items"][1]["id"] = state["items"][0]["id"]


def _tamper_id_bool(state: dict[str, Any]) -> None:
    state["items"][1]["id"] = True


def _tamper_id_zero(state: dict[str, Any]) -> None:
    state["items"][1]["id"] = 0


def _tamper_next_id_small(state: dict[str, Any]) -> None:
    state["next_id"] = 3


def _tamper_next_id_bool(state: dict[str, Any]) -> None:
    state["next_id"] = True


def _tamper_participants_unknown(state: dict[str, Any]) -> None:
    state["items"][1]["candidate"]["participants"] = ["alice", "ghost"]


def _tamper_axis_unknown(state: dict[str, Any]) -> None:
    relationship = state["items"][1]["candidate"]["conditions"]["relationship"]
    relationship["axis"] = "luck"


def _tamper_candidate_extra(state: dict[str, Any]) -> None:
    state["items"][1]["candidate"]["extra"] = 1


def _tamper_items_not_list(state: dict[str, Any]) -> None:
    state["items"] = {}


def _state_tamper_cases() -> list[tuple[str, Callable[[dict[str, Any]], None]]]:
    return [
        ("top-extra", _tamper_top_extra),
        ("item-extra", _tamper_item_extra),
        ("item-missing-key", _tamper_item_missing_key),
        ("status-invalid", _tamper_status_invalid),
        ("pending-reason", _tamper_pending_reason),
        ("approved-reason", _tamper_approved_reason),
        ("rejected-empty-reason", _tamper_rejected_empty_reason),
        ("rejected-unknown-reason", _tamper_rejected_unknown_reason),
        ("request-unknown", _tamper_request_unknown),
        ("request-duplicate", _tamper_request_duplicate),
        ("id-duplicate", _tamper_id_duplicate),
        ("id-bool", _tamper_id_bool),
        ("id-zero", _tamper_id_zero),
        ("next-id-small", _tamper_next_id_small),
        ("next-id-bool", _tamper_next_id_bool),
        ("participants-unknown", _tamper_participants_unknown),
        ("axis-unknown", _tamper_axis_unknown),
        ("candidate-extra", _tamper_candidate_extra),
        ("items-not-list", _tamper_items_not_list),
    ]


def _assert_state_tamper_rejected(
    store: ApprovalStore,
    base_state: dict[str, Any],
    cases: list[tuple[str, Callable[[dict[str, Any]], None]]],
) -> None:
    for case_id, mutate in cases:
        bad = json.loads(json.dumps(base_state))
        mutate(bad)
        before = store.to_state()
        with pytest.raises(GenerationError):
            store.from_state(bad)
        assert store.to_state() == before, case_id


def test_改竄された承認状態と承認ファイルは拒否される(tmp_path: Path) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "state" / "run"
    store, request_ids = _store_with_pending(run_dir, pack, 3)
    store.approve(1)
    store.reject(3, "human_reject")
    base_state = store.to_state()
    clone = ApprovalStore(tmp_path / "clone" / "run", set(request_ids), pack)
    clone.from_state(base_state)
    _assert_state_tamper_rejected(clone, base_state, _state_tamper_cases())
    small = ApprovalStore(tmp_path / "small" / "run", set(request_ids), pack, max_items=2)
    _expect_generation_error(small.from_state, base_state)
    _expect_generation_error(clone.from_state, cast(Any, []))


def _file_invalid_json(raw: bytes) -> bytes:
    return b"{broken"


def _file_unknown_key(raw: bytes) -> bytes:
    data = json.loads(raw)
    data["extra"] = 1
    return json.dumps(data).encode("utf-8")


def _file_bom(raw: bytes) -> bytes:
    return b"\xef\xbb\xbf" + raw


def _file_nan(raw: bytes) -> bytes:
    return b'{"next_id": NaN, "items": []}'


def _file_over_limit(raw: bytes) -> bytes:
    return raw + b" " * (5 * 1024 * 1024 + 1 - len(raw))


@pytest.mark.parametrize(
    ("case_id", "transform"),
    [
        ("invalid-json", _file_invalid_json),
        ("unknown-key", _file_unknown_key),
        ("bom", _file_bom),
        ("nan", _file_nan),
        ("over-5mib", _file_over_limit),
    ],
)
def test_承認ファイルの改竄は検出される(
    tmp_path: Path, case_id: str, transform: Callable[[bytes], bytes]
) -> None:
    pack = _main_pack()
    src = tmp_path / "src" / "run"
    store, request_ids = _store_with_pending(src, pack, 1)
    store.approve(1)
    base_bytes = (src / "approvals.json").read_bytes()
    bad_dir = tmp_path / "bad"
    bad_dir.mkdir()
    (bad_dir / "approvals.json").write_bytes(transform(base_bytes))
    _expect_generation_error(ApprovalStore, bad_dir, set(request_ids), pack)
    _expect_generation_error(load_approved_candidates, bad_dir)


def test_承認ファイル5MiBちょうどは受理される(tmp_path: Path) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "limit" / "run"
    store, request_ids = _store_with_pending(run_dir, pack, 1)
    store.approve(1)
    base_bytes = (run_dir / "approvals.json").read_bytes()
    padded = base_bytes + b" " * (5 * 1024 * 1024 - len(base_bytes))
    assert len(padded) == 5 * 1024 * 1024
    (run_dir / "approvals.json").write_bytes(padded)
    loaded_store = ApprovalStore(run_dir, set(request_ids), pack)
    assert loaded_store.to_state() == store.to_state()
    assert len(load_approved_candidates(run_dir)) == 1


def test_承認ストアの引数とadd_pendingを検証する(tmp_path: Path) -> None:
    pack = _main_pack()
    _expect_generation_error(ApprovalStore, tmp_path / "a", {"req-1"}, pack, max_items=0)
    _expect_generation_error(ApprovalStore, tmp_path / "b", {"req-1"}, pack, max_items=1001)
    _expect_generation_error(
        ApprovalStore, tmp_path / "c", {"req-1"}, pack, max_items=cast(Any, True)
    )
    _expect_generation_error(ApprovalStore, tmp_path / "d", {"req-1", ""}, pack)
    _expect_generation_error(ApprovalStore, tmp_path / "e", cast(Any, [1]), pack)
    _expect_generation_error(ApprovalStore, tmp_path / "f", {"req-1"}, cast(Any, "not-pack"))
    store = ApprovalStore(tmp_path / "run", ["req-0001", "req-0002"], pack, max_items=1)
    candidate = _simple_candidate(1)
    store.add_pending("req-0001", candidate)
    _expect_generation_error(store.add_pending, "req-0001", candidate)
    _expect_generation_error(store.add_pending, "req-9999", candidate)
    _expect_generation_error(store.add_pending, "req-0002", cast(Any, "not-candidate"))
    _expect_generation_error(store.add_pending, "req-0002", candidate)
    state = store.to_state()
    assert len(state["items"]) == 1
    assert state["items"][0]["status"] == "pending"
    sink: ApprovalSink = store
    assert sink is store


def test_承認ストアはmax_items上限で2件目を拒否する(tmp_path: Path) -> None:
    pack = _main_pack()
    store = ApprovalStore(tmp_path / "run", ["req-0001", "req-0002"], pack, max_items=1)
    store.add_pending("req-0001", _simple_candidate(1))
    _expect_generation_error(store.add_pending, "req-0002", _simple_candidate(2))
    state = store.to_state()
    assert len(state["items"]) == 1
    assert state["items"][0]["request_id"] == "req-0001"


def _chunk_000(run_dir: Path) -> Path:
    return run_dir / "approved_candidates-000.json"


def _tamper_chunk_id(run_dir: Path) -> None:
    path = _chunk_000(run_dir)
    data = json.loads(path.read_text(encoding="utf-8"))
    data["candidates"][0]["id"] = "other-id"
    path.write_text(json.dumps(data), encoding="utf-8")


def _tamper_chunk_delete(run_dir: Path) -> None:
    _chunk_000(run_dir).unlink()


def _tamper_chunk_duplicate_extra(run_dir: Path) -> None:
    content = _chunk_000(run_dir).read_bytes()
    (run_dir / "approved_candidates-001.json").write_bytes(content)


def _tamper_chunk_stale_extra(run_dir: Path) -> None:
    payload = {"candidates": [_simple_candidate(99).to_dict()]}
    (run_dir / "approved_candidates-001.json").write_text(json.dumps(payload), encoding="utf-8")


def _tamper_chunk_invalid_json(run_dir: Path) -> None:
    _chunk_000(run_dir).write_text("not json", encoding="utf-8")


def _tamper_chunk_invalid_candidate(run_dir: Path) -> None:
    payload = {"candidates": [{"id": "broken"}]}
    _chunk_000(run_dir).write_text(json.dumps(payload), encoding="utf-8")


@pytest.mark.parametrize(
    ("case_id", "tamper"),
    [
        ("id-mismatch", _tamper_chunk_id),
        ("delete-chunk", _tamper_chunk_delete),
        ("duplicate-extra-chunk", _tamper_chunk_duplicate_extra),
        ("stale-extra-chunk", _tamper_chunk_stale_extra),
        ("invalid-json", _tamper_chunk_invalid_json),
        ("invalid-candidate", _tamper_chunk_invalid_candidate),
    ],
)
def test_chunkと承認の不一致は検出する(
    tmp_path: Path, case_id: str, tamper: Callable[[Path], None]
) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "valid" / "run"
    store, _ = _store_with_pending(run_dir, pack, 1)
    store.approve(1)
    assert len(load_approved_candidates(run_dir)) == 1
    tamper(run_dir)
    _expect_generation_error(load_approved_candidates, run_dir)


def test_承認0件でchunkが残っていれば不一致を検出する(tmp_path: Path) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "pending-only" / "run"
    _store_with_pending(run_dir, pack, 1)
    assert load_approved_candidates(run_dir) == []
    payload = {"candidates": [_simple_candidate(1).to_dict()]}
    (run_dir / "approved_candidates-000.json").write_text(json.dumps(payload), encoding="utf-8")
    _expect_generation_error(load_approved_candidates, run_dir)


def test_chunkの欠番を検出する(tmp_path: Path) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "big" / "run"
    store, _ = _store_with_pending(run_dir, pack, 12, big=True)
    _approve_all(store, 12)
    assert len(_chunk_files(run_dir)) >= 2
    chunk_one = run_dir / "approved_candidates-001.json"
    assert chunk_one.exists()
    chunk_one.rename(run_dir / "approved_candidates-002.json")
    _expect_generation_error(load_approved_candidates, run_dir)


def test_承認総件数が1000を超える場合は拒否する(tmp_path: Path) -> None:
    run_dir = tmp_path / "over-1000"
    run_dir.mkdir()
    candidates = [
        Candidate(
            id=f"cand-{index:04d}",
            participants=["alice", "bob"],
            lines=[{"speaker": "alice", "text": "hi"}],
        ).to_dict()
        for index in range(1, 1002)
    ]
    items = [
        {
            "id": index,
            "request_id": f"req-{index:04d}",
            "candidate": candidates[index - 1],
            "status": "approved",
            "reason": "",
        }
        for index in range(1, 1002)
    ]
    state = {"next_id": 1002, "items": items}
    (run_dir / "approvals.json").write_text(json.dumps(state), encoding="utf-8")
    (run_dir / "approved_candidates-000.json").write_text(
        json.dumps({"candidates": candidates}), encoding="utf-8"
    )
    _expect_generation_error(load_approved_candidates, run_dir)


def test_chunkと承認の候補内容ドリフトを検出する(tmp_path: Path) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "drift" / "run"
    store, request_ids = _store_with_pending(run_dir, pack, 1)
    store.approve(1)
    assert len(load_approved_candidates(run_dir)) == 1
    chunk_path = _chunk_000(run_dir)
    chunk_payload = json.loads(chunk_path.read_text(encoding="utf-8"))
    chunk_payload["candidates"][0]["weight"] = 777
    chunk_payload["candidates"][0]["lines"][0]["text"] = "chunk-drift-text"
    chunk_path.write_text(json.dumps(chunk_payload), encoding="utf-8")
    _expect_generation_error(load_approved_candidates, run_dir)
    store.sync()
    restored = load_approved_candidates(run_dir)
    assert len(restored) == 1
    assert restored[0].weight == 1
    assert restored[0].lines[0]["text"] != "chunk-drift-text"

    approvals_path = run_dir / "approvals.json"
    approvals_payload = json.loads(approvals_path.read_text(encoding="utf-8"))
    approvals_payload["items"][0]["candidate"]["weight"] = 888
    approvals_payload["items"][0]["candidate"]["lines"][0]["text"] = "approvals-drift-text"
    approvals_path.write_text(json.dumps(approvals_payload), encoding="utf-8")
    _expect_generation_error(load_approved_candidates, run_dir)
    drifted_store = ApprovalStore(run_dir, set(request_ids), pack)
    drifted_store.sync()
    drifted = load_approved_candidates(run_dir)
    assert len(drifted) == 1
    assert drifted[0].weight == 888
    assert drifted[0].lines[0]["text"] == "approvals-drift-text"


def test_承認済みcandidate_id重複を検出する(tmp_path: Path) -> None:
    run_dir = tmp_path / "dup-id"
    run_dir.mkdir()
    first = Candidate(
        id="dup-cand",
        participants=["alice", "bob"],
        lines=[{"speaker": "alice", "text": "one"}],
    ).to_dict()
    second = Candidate(
        id="dup-cand",
        participants=["alice", "bob"],
        lines=[{"speaker": "alice", "text": "two"}],
    ).to_dict()
    state = {
        "next_id": 3,
        "items": [
            {
                "id": 1,
                "request_id": "req-0001",
                "candidate": first,
                "status": "approved",
                "reason": "",
            },
            {
                "id": 2,
                "request_id": "req-0002",
                "candidate": second,
                "status": "approved",
                "reason": "",
            },
        ],
    }
    (run_dir / "approvals.json").write_text(json.dumps(state), encoding="utf-8")
    (run_dir / "approved_candidates-000.json").write_text(
        json.dumps({"candidates": [first, second]}), encoding="utf-8"
    )
    _expect_generation_error(load_approved_candidates, run_dir)


def test_承認1000件ちょうどは受理される(tmp_path: Path) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "exact-1000"
    run_dir.mkdir()
    candidates = [
        Candidate(
            id=f"cand-{index:04d}",
            participants=["alice", "bob"],
            lines=[{"speaker": "alice", "text": "hi"}],
        ).to_dict()
        for index in range(1, 1001)
    ]
    items = [
        {
            "id": index,
            "request_id": f"req-{index:04d}",
            "candidate": candidates[index - 1],
            "status": "approved",
            "reason": "",
        }
        for index in range(1, 1001)
    ]
    state = {"next_id": 1001, "items": items}
    (run_dir / "approvals.json").write_text(json.dumps(state), encoding="utf-8")
    (run_dir / "approved_candidates-000.json").write_text(
        json.dumps({"candidates": candidates}), encoding="utf-8"
    )
    loaded = load_approved_candidates(run_dir)
    assert len(loaded) == 1000
    assert loaded[0].id == "cand-0001"
    assert loaded[-1].id == "cand-1000"
    request_ids = [f"req-{index:04d}" for index in range(1, 1001)]
    store = ApprovalStore(run_dir, request_ids, pack)
    assert len(store.to_state()["items"]) == 1000


def test_承認ストアは全却下理由語彙を受理する(tmp_path: Path) -> None:
    pack = _main_pack()
    run_dir = tmp_path / "reasons" / "run"
    store, _ = _store_with_pending(run_dir, pack, 4)
    store.reject(1, "schema")
    store.reject(2, "duplicate_lines")
    store.reject(3, "forbidden")
    store.reject(4, "human_reject")
    state = store.to_state()
    assert [item["status"] for item in state["items"]] == ["rejected"] * 4
    assert [item["reason"] for item in state["items"]] == [
        "schema",
        "duplicate_lines",
        "forbidden",
        "human_reject",
    ]
    assert load_approved_candidates(run_dir) == []
    assert _chunk_files(run_dir) == []


def test_承認境界の生値sentinel非エコー(tmp_path: Path) -> None:
    sentinel = "WEIGHT_SENTINEL_7c6d5e"
    pack = _main_pack()
    run_dir = tmp_path / "approvals" / "run"
    store, request_ids = _store_with_pending(run_dir, pack, 1)
    approvals_path = run_dir / "approvals.json"
    state = json.loads(approvals_path.read_text(encoding="utf-8"))
    state["items"][0]["candidate"]["weight"] = sentinel
    approvals_path.write_text(json.dumps(state), encoding="utf-8")
    with pytest.raises(GenerationError) as exc_info:
        ApprovalStore(run_dir, set(request_ids), pack)
    assert sentinel not in str(exc_info.value)
    with pytest.raises(GenerationError) as load_exc:
        load_approved_candidates(run_dir)
    assert sentinel not in str(load_exc.value)
    clone = ApprovalStore(tmp_path / "clone" / "run", set(request_ids), pack)
    bad_state = store.to_state()
    bad_state["items"][0]["candidate"]["weight"] = sentinel
    with pytest.raises(GenerationError) as state_exc:
        clone.from_state(bad_state)
    assert sentinel not in str(state_exc.value)

    chunk_run = tmp_path / "chunk" / "run"
    chunk_store, _ = _store_with_pending(chunk_run, pack, 1)
    chunk_store.approve(1)
    chunk_path = _chunk_000(chunk_run)
    chunk_payload = json.loads(chunk_path.read_text(encoding="utf-8"))
    chunk_payload["candidates"][0]["weight"] = sentinel
    chunk_path.write_text(json.dumps(chunk_payload), encoding="utf-8")
    with pytest.raises(GenerationError) as chunk_exc:
        load_approved_candidates(chunk_run)
    assert sentinel not in str(chunk_exc.value)

    cli_base = tmp_path / "cli"
    cli_base.mkdir()
    pack_path = _write_json(tmp_path / "pack.json", _main_pack_dict())
    effects_path = _write_json(tmp_path / "effects.json", _main_effect_dict())
    gen_result = _run_cli(
        _generate_args(pack_path, effects_path, seed=42, max_requests=1, run_id="sentinel-run"),
        cwd=cli_base,
    )
    assert gen_result.returncode == 0, gen_result.stderr
    cli_run_dir = cli_base / "data" / "generated" / "sentinel-run"
    cli_approvals = cli_run_dir / "approvals.json"
    cli_state = json.loads(cli_approvals.read_text(encoding="utf-8"))
    cli_state["items"][0]["candidate"]["weight"] = sentinel
    cli_approvals.write_text(json.dumps(cli_state), encoding="utf-8")
    list_result = _run_cli(["list", "--run", "sentinel-run"], cwd=cli_base)
    assert list_result.returncode == 1
    assert sentinel not in list_result.stdout
    assert sentinel not in list_result.stderr


def test_ログはsecretをredactし1行JSON(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    secret1 = "TOPSECRET_abc123"
    secret2 = "GitHubToken_xyz789"
    secret3 = "PASSWORD_pqr456"
    non_secret = "MONKEY_keep_value"
    monkeypatch.setenv("MY_API_SECRET", secret1)
    monkeypatch.setenv("GitHub_Token", secret2)
    monkeypatch.setenv("DB_PASSWORD", secret3)
    monkeypatch.setenv("MONKEY", non_secret)

    def responder(request: GenerationRequest, attempt: int) -> str:
        payload = {
            "lines": [
                {
                    "speaker": request.participants[0],
                    "text": (f"漏洩 {secret1} {secret2} {secret3}\n改行して {non_secret}"),
                }
            ],
            "outcome": "positive",
            "tags": ["daily"],
        }
        return json.dumps(payload, ensure_ascii=False, indent=2)

    generator = _FakeGenerator(responder)
    report, run_dir, _ = _run_pipeline(tmp_path, generator=generator)
    assert report == GenerationReport(requests=1, accepted=1, rejected=0, pending=1)
    log_path = run_dir / "log.jsonl"
    raw_text = log_path.read_text(encoding="utf-8")
    assert secret1 not in raw_text
    assert secret2 not in raw_text
    assert secret3 not in raw_text
    log_lines = _read_jsonl(log_path)
    assert len(raw_text.splitlines()) == len(log_lines)
    for line in log_lines:
        assert LOG_REQUIRED_KEYS <= set(line)
        assert not _contains_string(line, secret1)
        assert not _contains_string(line, secret2)
        assert not _contains_string(line, secret3)
        assert line["stage"] in {"generate", "semantic"}
        assert line["elapsed_ms"] >= 0
        assert not isinstance(line["elapsed_ms"], bool)
        assert line["prompt_sha256"] == hashlib.sha256(line["prompt"].encode("utf-8")).hexdigest()
    accepted_line = log_lines[0]
    assert accepted_line["request_id"] == generator.calls[0][0].id
    assert accepted_line["attempt"] == 1
    assert accepted_line["stage"] == "generate"
    assert accepted_line["outcome"] == "positive"
    assert accepted_line["reject_reason"] == ""
    assert accepted_line["model"] == "test-model"
    assert "\n" in accepted_line["response"]
    assert "***" in accepted_line["response"]
    assert non_secret in accepted_line["response"]

    unit_path = tmp_path / "unit" / "nested" / "log.jsonl"
    writer = LogWriter(
        unit_path,
        env={
            "Api_Key": "unit-secret-1",
            "MY_TOKEN": "unit-secret-2",
            "MONKEY": "unit-keep",
        },
    )
    writer.write(
        {
            "exact": "unit-secret-2",
            "mixed": "unit-secret-1 unit-secret-2",
            "keep": "unit-keep",
            "nested": {"list": ["unit-secret-1", {"deep": "unit-secret-2"}]},
            "number": 7,
        }
    )
    unit_raw = unit_path.read_text(encoding="utf-8")
    assert unit_raw.count("\n") == 1
    record = json.loads(unit_raw)
    assert "unit-secret-1" not in unit_raw
    assert "unit-secret-2" not in unit_raw
    assert record["exact"] == "***"
    assert "***" in record["mixed"]
    assert record["keep"] == "unit-keep"
    assert record["nested"]["list"][0] == "***"
    assert record["nested"]["list"][1]["deep"] == "***"
    assert record["number"] == 7

    dynamic_path = tmp_path / "dynamic" / "log.jsonl"
    dynamic_writer = LogWriter(dynamic_path)
    monkeypatch.setenv("LATE_SECRET", "late-1")
    dynamic_writer.write({"v": "late-1", "tail": "late-1 tail"})
    monkeypatch.setenv("LATE_SECRET", "late-2")
    dynamic_writer.write({"v": "late-2"})
    monkeypatch.delenv("LATE_SECRET")
    dynamic_writer.write({"v": "late-2"})
    dynamic_lines = _read_jsonl(dynamic_path)
    assert dynamic_lines[0]["v"] == "***"
    assert "late-1" not in dynamic_lines[0]["tail"]
    assert dynamic_lines[1]["v"] == "***"
    assert dynamic_lines[2]["v"] == "late-2"

    newline_path = tmp_path / "newline" / "log.jsonl"
    LogWriter(newline_path, env={}).write({"msg": "line1\nline2"})
    newline_raw = newline_path.read_text(encoding="utf-8")
    assert newline_raw.count("\n") == 1
    assert json.loads(newline_raw)["msg"] == "line1\nline2"


def _write_records(writer: LogWriter, records: list[dict[str, Any]]) -> None:
    for record in records:
        writer.write(record)


def test_ログは10MiBで連番ローテーション(tmp_path: Path) -> None:
    small_path = tmp_path / "small" / "log.jsonl"
    small_writer = LogWriter(small_path, max_bytes=180, env={})
    _write_records(
        small_writer,
        [{"marker": f"line-{index}", "pad": "x" * 90} for index in range(1, 6)],
    )
    assert sorted(path.name for path in small_path.parent.iterdir()) == [
        "log.jsonl",
        "log.jsonl.1",
        "log.jsonl.2",
    ]
    assert (
        json.loads((small_path.parent / "log.jsonl").read_text(encoding="utf-8"))["marker"]
        == "line-5"
    )
    assert (
        json.loads((small_path.parent / "log.jsonl.1").read_text(encoding="utf-8"))["marker"]
        == "line-4"
    )
    assert (
        json.loads((small_path.parent / "log.jsonl.2").read_text(encoding="utf-8"))["marker"]
        == "line-3"
    )

    probe_path = tmp_path / "probe" / "log.jsonl"
    record = {"marker": "boundary", "pad": "y" * 40}
    LogWriter(probe_path, env={}).write(record)
    line_size = probe_path.stat().st_size
    boundary_path = tmp_path / "boundary" / "log.jsonl"
    boundary_writer = LogWriter(boundary_path, max_bytes=line_size, env={})
    boundary_writer.write(record)
    assert not (boundary_path.parent / "log.jsonl.1").exists()
    assert boundary_path.stat().st_size == line_size
    boundary_writer.write(record)
    assert (boundary_path.parent / "log.jsonl.1").exists()

    big_path = tmp_path / "big" / "log.jsonl"
    big_writer = LogWriter(big_path)
    payload = "a" * (4 * 1024 * 1024)
    big_writer.write({"marker": "big-1", "payload": payload})
    big_writer.write({"marker": "big-2", "payload": payload})
    assert not (big_path.parent / "log.jsonl.1").exists()
    big_writer.write({"marker": "big-3", "payload": payload})
    rotated = big_path.parent / "log.jsonl.1"
    assert rotated.exists()
    assert '"big-1"' in rotated.read_text(encoding="utf-8")[:200]
    assert '"big-3"' in big_path.read_text(encoding="utf-8")[:200]
    assert not (big_path.parent / "log.jsonl.2").exists()


def _retry_matrix_responder(
    requests: list[GenerationRequest],
) -> Callable[[GenerationRequest, int], str]:
    first_id = requests[0].id
    second_id = requests[1].id
    third_id = requests[2].id

    def responder(request: GenerationRequest, attempt: int) -> str:
        if request.id == first_id:
            if attempt == 1:
                raise GeneratorTimeoutError("タイムアウトしました")
            if attempt == 2:
                return "not-json"
            return _response_json(request, outcome="positive")
        if request.id == second_id:
            raise GeneratorError("CLI exited 1")
        if request.id == third_id:
            if attempt == 1:
                return _response_json(request, outcome="weird")
            if attempt == 2:
                raise GeneratorTimeoutError("タイムアウト")
            return _response_json(request, outcome="neutral")
        raise AssertionError("unexpected request")

    return responder


def _assert_retry_matrix_logs(
    log_lines: list[dict[str, Any]], requests: list[GenerationRequest]
) -> None:
    generate_by_req: dict[str, list[dict[str, Any]]] = {}
    semantic_reqs: list[str] = []
    for line in log_lines:
        assert LOG_REQUIRED_KEYS <= set(line)
        assert line["reject_reason"] in REJECT_REASONS | {""}
        if line["stage"] == "generate":
            generate_by_req.setdefault(line["request_id"], []).append(line)
        elif line["stage"] == "semantic":
            semantic_reqs.append(line["request_id"])
    first = generate_by_req[requests[0].id]
    second = generate_by_req[requests[1].id]
    third = generate_by_req[requests[2].id]
    assert [line["reject_reason"] for line in first] == [
        "timeout",
        "llm_invalid_json",
        "",
    ]
    assert [line["attempt"] for line in first] == [1, 2, 3]
    assert [line["reject_reason"] for line in second] == ["llm_invalid_json"] * 3
    assert [line["attempt"] for line in second] == [1, 2, 3]
    assert [line["reject_reason"] for line in third] == ["schema", "timeout", ""]
    assert [line["attempt"] for line in third] == [1, 2, 3]
    assert first[-1]["outcome"] == "positive"
    assert third[-1]["outcome"] == "neutral"
    assert semantic_reqs == [requests[0].id, requests[2].id]


def test_リトライ行列と総呼び出し上限(tmp_path: Path) -> None:
    pack = _main_pack()
    requests = enumerate_requests(pack, 42, 3)
    run_dir = tmp_path / "run"
    store = ApprovalStore(run_dir, {request.id for request in requests}, pack)
    generator = _FakeGenerator(_retry_matrix_responder(requests))
    checker = _FakeSemanticChecker(True)
    report, out_dir, _ = _run_pipeline(
        tmp_path,
        generator=generator,
        semantic_checker=checker,
        approval_sink=store,
        max_requests=3,
        semantic_check=True,
    )
    assert out_dir == run_dir
    assert report == GenerationReport(requests=3, accepted=2, rejected=1, pending=2)
    assert len(generator.calls) == 9
    assert len(checker.calls) == 2
    assert len(generator.calls) + len(checker.calls) <= 3 * 4
    _assert_retry_matrix_logs(_read_jsonl(run_dir / "log.jsonl"), requests)
    candidates = json.loads((run_dir / "candidates.json").read_text(encoding="utf-8"))
    assert [candidate["id"] for candidate in candidates] == [
        f"run-1:{requests[0].id}",
        f"run-1:{requests[2].id}",
    ]
    assert candidates[0]["effects"] == _main_effect_dict()["positive"]
    assert candidates[1]["effects"] == _main_effect_dict()["neutral"]
    items = store.to_state()["items"]
    assert len(items) == 2
    assert [item["request_id"] for item in items] == [requests[0].id, requests[2].id]
    assert all(item["status"] == "pending" for item in items)


def test_総呼び出し上限ちょうどは許可される(tmp_path: Path) -> None:
    def responder(request: GenerationRequest, attempt: int) -> str:
        if attempt < 3:
            raise GeneratorTimeoutError("タイムアウト")
        return _response_json(request)

    generator = _FakeGenerator(responder)
    checker = _FakeSemanticChecker(True)
    report, _, _ = _run_pipeline(
        tmp_path,
        generator=generator,
        semantic_checker=checker,
        max_requests=1,
        semantic_check=True,
    )
    assert report == GenerationReport(requests=1, accepted=1, rejected=0, pending=1)
    assert len(generator.calls) == 3
    assert len(checker.calls) == 1
    assert len(generator.calls) + len(checker.calls) == 1 * 4


def _settings_invalid_cases() -> list[tuple[str, dict[str, Any]]]:
    return [
        ("seed-bool", {"seed": True}),
        ("seed-str", {"seed": "1"}),
        ("seed-float", {"seed": 1.5}),
        ("seed-none", {"seed": None}),
        ("max-0", {"max_requests": 0}),
        ("max-1001", {"max_requests": 1001}),
        ("max-bool", {"max_requests": True}),
        ("max-neg", {"max_requests": -5}),
        ("retry-0", {"retry": 0}),
        ("retry-4", {"retry": 4}),
        ("retry-bool", {"retry": True}),
        ("timeout-0", {"timeout": 0}),
        ("timeout-neg", {"timeout": -1}),
        ("timeout-bool", {"timeout": True}),
        ("timeout-nan", {"timeout": float("nan")}),
        ("timeout-inf", {"timeout": float("inf")}),
        ("timeout-str", {"timeout": "10"}),
        ("semantic-int", {"semantic_check": 1}),
        ("semantic-str", {"semantic_check": "true"}),
        ("runid-empty", {"run_id": ""}),
        ("runid-dotdot", {"run_id": ".."}),
        ("runid-dot", {"run_id": "."}),
        ("runid-traversal", {"run_id": "../x"}),
        ("runid-inner-dotdot", {"run_id": "a..b"}),
        ("runid-slash", {"run_id": "a/b"}),
        ("runid-backslash", {"run_id": "a\\b"}),
        ("runid-space", {"run_id": "a b"}),
        ("runid-65", {"run_id": "a" * 65}),
        ("runid-non-ascii", {"run_id": "あ"}),
        ("runid-newline", {"run_id": "a\nb"}),
        ("rundir-int", {"run_dir": 123}),
        ("model-int", {"model": 123}),
        ("prompt-empty", {"prompt_version": ""}),
        ("prompt-int", {"prompt_version": 1}),
        ("cliflags-list", {"cli_flags": ["x"]}),
        ("cliflags-intkey", {"cli_flags": {1: "x"}}),
        ("cliflags-str", {"cli_flags": "x"}),
    ]


@pytest.mark.parametrize(("case_id", "overrides"), _settings_invalid_cases())
def test_GenerationSettingsの境界(case_id: str, overrides: dict[str, Any]) -> None:
    params: dict[str, Any] = {"seed": 1, "max_requests": 1}
    params.update(overrides)
    _expect_generation_error(GenerationSettings, **params)


def test_GenerationSettingsの既定値と受理境界(tmp_path: Path) -> None:
    defaults = GenerationSettings(seed=1, max_requests=1)
    assert defaults.retry == 3
    assert defaults.timeout == 120
    assert defaults.semantic_check is False
    assert defaults.model == ""
    assert defaults.cli_flags == {}
    assert defaults.prompt_version == "1"
    assert defaults.run_id is None
    assert defaults.run_dir is None
    settings = GenerationSettings(
        seed=0,
        max_requests=1000,
        retry=3,
        timeout=0.5,
        semantic_check=True,
        run_id="a.b_c-d" + "x" * 57,
        run_dir=str(tmp_path),
        model="m",
        cli_flags={"temperature": 0},
        prompt_version="v2",
    )
    assert len(cast(str, settings.run_id)) == 64
    assert settings.semantic_check is True
    assert settings.retry == 3
    with pytest.raises(FrozenInstanceError):
        cast(Any, defaults).seed = 2


def test_fakeE2Eは固定行を出し同seedで一致(tmp_path: Path) -> None:
    pack_data = _main_pack_dict()
    effects_data = _main_effect_dict()
    pack_path = _write_json(tmp_path / "pack.json", pack_data)
    effects_path = _write_json(tmp_path / "effects.json", effects_data)
    dir_a = tmp_path / "a"
    dir_b = tmp_path / "b"
    dir_a.mkdir()
    dir_b.mkdir()
    args = _generate_args(pack_path, effects_path, seed=42, max_requests=4, run_id="fixed-run")
    result_a = _run_cli(args, cwd=dir_a)
    result_b = _run_cli(args, cwd=dir_b)
    assert result_a.returncode == 0, result_a.stderr
    assert result_b.returncode == 0, result_b.stderr
    expected_line = "GEN OK: requests=4 accepted=4 rejected=0 pending=4"
    assert _last_line(result_a.stdout) == expected_line
    assert _last_line(result_b.stdout) == expected_line
    run_dir_a = dir_a / "data" / "generated" / "fixed-run"
    run_dir_b = dir_b / "data" / "generated" / "fixed-run"
    for filename in (
        "requests.json",
        "candidates.json",
        "approvals.json",
        "log.jsonl",
        "run.json",
    ):
        assert (run_dir_a / filename).exists(), filename
        assert (run_dir_b / filename).exists(), filename
    requests_a = json.loads((run_dir_a / "requests.json").read_text(encoding="utf-8"))
    requests_b = json.loads((run_dir_b / "requests.json").read_text(encoding="utf-8"))
    candidates_a = json.loads((run_dir_a / "candidates.json").read_text(encoding="utf-8"))
    candidates_b = json.loads((run_dir_b / "candidates.json").read_text(encoding="utf-8"))
    assert len(requests_a) == 4
    assert requests_a == requests_b
    assert len(candidates_a) == 4
    assert candidates_a == candidates_b
    run_data = json.loads((run_dir_a / "run.json").read_text(encoding="utf-8"))
    assert set(run_data) == {
        "pack",
        "effects",
        "seed",
        "cli_flags",
        "model",
        "prompt_version",
        "semantic_check",
    }
    assert run_data["seed"] == 42
    assert run_data["semantic_check"] is False
    assert run_data["model"] == ""
    assert run_data["cli_flags"] == {
        "generator": "template",
        "no_semantic_check": False,
        "max_requests": 4,
        "seed": 42,
        "model": "",
        "run_id": "fixed-run",
    }
    assert run_data["prompt_version"] == "1"
    assert run_data["pack"] == pack_data
    assert run_data["effects"] == effects_data
    approvals = json.loads((run_dir_a / "approvals.json").read_text(encoding="utf-8"))
    assert approvals["next_id"] == 5
    assert len(approvals["items"]) == 4
    assert all(item["status"] == "pending" for item in approvals["items"])
    assert _chunk_files(run_dir_a) == []
    assert load_approved_candidates(run_dir_a) == []

    broken_path = tmp_path / "broken.json"
    broken_path.write_text("{broken", encoding="utf-8")
    bad_result = _run_cli(
        _generate_args(broken_path, effects_path, seed=42, max_requests=1, run_id="bad-run"),
        cwd=dir_a,
    )
    assert bad_result.returncode == 1
    assert bad_result.stderr.strip()
    assert "Traceback" not in bad_result.stderr
    assert "GEN OK" not in bad_result.stdout
    cast51_path = _write_json(tmp_path / "cast51.json", _pack_with_cast_count(51))
    cast_result = _run_cli(
        _generate_args(cast51_path, effects_path, seed=42, max_requests=1, run_id="bad-run-2"),
        cwd=dir_a,
    )
    assert cast_result.returncode == 1
    assert cast_result.stderr.strip()
    assert "Traceback" not in cast_result.stderr
    traversal = _run_cli(
        _generate_args(pack_path, effects_path, seed=42, max_requests=1, run_id="../escape"),
        cwd=dir_a,
    )
    assert traversal.returncode == 1
    assert not (dir_a / "escape").exists()
    assert not (dir_a / "data" / "escape").exists()
    dot_result = _run_cli(
        _generate_args(pack_path, effects_path, seed=42, max_requests=1, run_id="."),
        cwd=dir_a,
    )
    assert dot_result.returncode == 1


def test_CLIの意味チェックは既定ONで無効化できる(tmp_path: Path) -> None:
    pack_path = _write_json(tmp_path / "pack.json", _main_pack_dict())
    effects_path = _write_json(tmp_path / "effects.json", _main_effect_dict())
    fake_env = {"SCENARIO_OPENCODE_CLI": sys.executable, "OPENCODE_MODEL": ""}
    default_base = tmp_path / "default"
    default_base.mkdir()
    default_result = _run_cli(
        _generate_args(
            pack_path,
            effects_path,
            seed=1,
            max_requests=1,
            run_id="sem-on",
            generator="opencode",
        ),
        cwd=default_base,
        env=fake_env,
    )
    assert default_result.returncode == 0, default_result.stderr
    assert _last_line(default_result.stdout) == (
        "GEN OK: requests=1 accepted=0 rejected=1 pending=0"
    )
    default_dir = default_base / "data" / "generated" / "sem-on"
    default_run = json.loads((default_dir / "run.json").read_text(encoding="utf-8"))
    assert default_run["semantic_check"] is True
    assert (default_dir / "work" / "opencode.json").exists()

    off_base = tmp_path / "off"
    off_base.mkdir()
    off_result = _run_cli(
        _generate_args(
            pack_path,
            effects_path,
            seed=1,
            max_requests=1,
            run_id="sem-off",
            generator="opencode",
            extra=["--no-semantic-check"],
        ),
        cwd=off_base,
        env=fake_env,
    )
    assert off_result.returncode == 0, off_result.stderr
    assert _last_line(off_result.stdout) == ("GEN OK: requests=1 accepted=0 rejected=1 pending=0")
    off_dir = off_base / "data" / "generated" / "sem-off"
    off_run = json.loads((off_dir / "run.json").read_text(encoding="utf-8"))
    assert off_run["semantic_check"] is False

    template_base = tmp_path / "template"
    template_base.mkdir()
    template_result = _run_cli(
        _generate_args(
            pack_path,
            effects_path,
            seed=42,
            max_requests=1,
            run_id="sem-template",
            generator="template",
        ),
        cwd=template_base,
    )
    assert template_result.returncode == 0, template_result.stderr
    assert _last_line(template_result.stdout) == (
        "GEN OK: requests=1 accepted=1 rejected=0 pending=1"
    )
    template_dir = template_base / "data" / "generated" / "sem-template"
    template_run = json.loads((template_dir / "run.json").read_text(encoding="utf-8"))
    assert template_run["semantic_check"] is False


def _assert_cli_list_output(stdout: str, expected_request_ids: list[str]) -> None:
    lines = [line for line in stdout.splitlines() if line.strip()]
    assert len(lines) == len(expected_request_ids)
    assert all("pending" in line for line in lines)
    for request_id in expected_request_ids:
        assert any(request_id in line for line in lines)


def test_CLIの承認操作と封じ込め(tmp_path: Path) -> None:
    pack_path = _write_json(tmp_path / "pack.json", _main_pack_dict())
    effects_path = _write_json(tmp_path / "effects.json", _main_effect_dict())
    base = tmp_path / "cli"
    base.mkdir()
    gen_result = _run_cli(
        _generate_args(pack_path, effects_path, seed=42, max_requests=3, run_id="cli-run"),
        cwd=base,
    )
    assert gen_result.returncode == 0, gen_result.stderr
    assert _last_line(gen_result.stdout) == ("GEN OK: requests=3 accepted=3 rejected=0 pending=3")
    run_dir = base / "data" / "generated" / "cli-run"
    request_ids = [
        item["id"] for item in json.loads((run_dir / "requests.json").read_text(encoding="utf-8"))
    ]
    list_result = _run_cli(["list", "--run", "cli-run"], cwd=base)
    assert list_result.returncode == 0
    _assert_cli_list_output(list_result.stdout, request_ids)
    approve_result = _run_cli(["approve", "--run", "cli-run", "1"], cwd=base)
    assert approve_result.returncode == 0
    assert _chunk_files(run_dir) != []
    approved = load_approved_candidates(run_dir)
    assert len(approved) == 1
    assert approved[0].id == f"cli-run:{request_ids[0]}"
    bytes_after = (run_dir / "approvals.json").read_bytes()
    approve_again = _run_cli(["approve", "--run", "cli-run", "1"], cwd=base)
    assert approve_again.returncode == 0
    assert (run_dir / "approvals.json").read_bytes() == bytes_after
    reject_result = _run_cli(
        ["reject", "--run", "cli-run", "2", "--reason", "human_reject"], cwd=base
    )
    assert reject_result.returncode == 0
    assert load_approved_candidates(run_dir) == approved
    reject_again = _run_cli(
        ["reject", "--run", "cli-run", "2", "--reason", "human_reject"], cwd=base
    )
    assert reject_again.returncode == 0
    bad_reason = _run_cli(["reject", "--run", "cli-run", "3", "--reason", "not_a_reason"], cwd=base)
    assert bad_reason.returncode == 1
    missing_reason = _run_cli(["reject", "--run", "cli-run", "3"], cwd=base)
    assert missing_reason.returncode != 0
    assert _run_cli(["approve", "--run", "cli-run", "99"], cwd=base).returncode == 1
    assert _run_cli(["approve", "--run", "cli-run", "0"], cwd=base).returncode == 1
    assert _run_cli(["approve", "--run", "cli-run", "abc"], cwd=base).returncode == 1
    state = json.loads((run_dir / "approvals.json").read_text(encoding="utf-8"))
    statuses = {item["id"]: item["status"] for item in state["items"]}
    assert statuses == {1: "approved", 2: "rejected", 3: "pending"}
    assert _run_cli(["list", "--run", "missing-run"], cwd=base).returncode == 1
    _chunk_000(run_dir).unlink()
    assert _chunk_files(run_dir) == []
    sync_result = _run_cli(["sync", "--run", "cli-run"], cwd=base)
    assert sync_result.returncode == 0
    assert len(load_approved_candidates(run_dir)) == 1


@pytest.mark.parametrize(
    "args",
    [
        ["list", "--run", ".."],
        ["list", "--run", "."],
        ["list", "--run", "../x"],
        ["approve", "--run", "../x", "1"],
        ["approve", "--run", "a/b", "1"],
        ["reject", "--run", "a b", "1", "--reason", "human_reject"],
        ["sync", "--run", "a\\b"],
        ["sync", "--run", "missing-run"],
    ],
)
def test_CLIのrun封じ込めと不正run(tmp_path: Path, args: list[str]) -> None:
    result = _run_cli(args, cwd=tmp_path)
    assert result.returncode == 1


def test_Candidate写像とslot予約tags() -> None:
    pack = _main_pack()
    request = GenerationRequest.from_dict(
        _request_dict(
            participants=["bob", "alice"],
            place="rooftop",
            time_label="after_school",
            slot="after_school",
            band={"affection": [21, 60]},
        ),
        pack=pack,
    )
    result = GenerationResult.from_dict(
        {
            "lines": [
                {"speaker": "alice", "text": "台詞1"},
                {"speaker": "bob", "text": "台詞2"},
            ],
            "outcome": "positive",
            "tags": ["zeta", "after_school", "alpha"],
        }
    )
    table = _main_effect_table()
    candidate = to_candidate(pack, request, result, "run-1", table)
    assert candidate.id == "run-1:req-0001"
    assert candidate.participants == ["alice", "bob"]
    assert candidate.location == "rooftop"
    assert candidate.time_window == ["after_school"]
    assert candidate.conditions == {
        "relationship": {
            "from": "a",
            "to": "b",
            "axis": "affection",
            "min": 21,
            "max": 60,
        }
    }
    assert candidate.lines == [
        {"speaker": "alice", "text": "台詞1"},
        {"speaker": "bob", "text": "台詞2"},
    ]
    assert candidate.effects == {"affection": 10, "trust": 3}
    assert candidate.effects == table.effects_for("positive", axes={"affection", "trust"})
    assert candidate.effects_reverse == {}
    assert candidate.tags == ["alpha", "zeta", "after_school"]
    assert candidate.cooldown == 4
    assert candidate.weight == 1
    assert candidate.max_uses is None
    assert candidate.sets_flags == []
    assert candidate.slot == "after_school"
    assert candidate.status == "active"
    roundtripped = Candidate.from_dict(json.loads(json.dumps(candidate.to_dict())))
    assert roundtripped.to_dict() == candidate.to_dict()

    many_tags = [f"t{index:02d}" for index in range(20)]
    many_result = GenerationResult.from_dict(
        {
            "lines": [{"speaker": "alice", "text": "台詞"}],
            "outcome": "tense",
            "tags": many_tags,
        }
    )
    many_candidate = to_candidate(pack, request, many_result, "run-1", table)
    assert many_candidate.tags == [*many_tags[:19], "after_school"]
    assert len(many_candidate.tags) == 20
    assert many_candidate.effects == table.effects_for("tense", axes={"affection", "trust"})
    assert many_candidate.effects == {"affection": -5, "trust": -2}

    ok_candidate = to_candidate(pack, request, result, "r" * 91, table)
    assert len(ok_candidate.id) == 100
    assert ok_candidate.id == f"{'r' * 91}:req-0001"
    _expect_generation_error(to_candidate, pack, request, result, "r" * 92, table)


def _pack_with_cast_count(count: int) -> dict[str, Any]:
    data = _main_pack_dict()
    data["cast"] = [_cast_member(index) for index in range(count)]
    return data


def _pack_with_cooldown(value: object) -> dict[str, Any]:
    data = _main_pack_dict()
    data["default_cooldown"] = value
    return data


def _boundary_pack_dict() -> dict[str, Any]:
    cast = [
        _cast_member(
            0,
            id="c" * 100,
            name="n" * 100,
            personality="p" * 2000,
            speech="s" * 2000,
            goal="g" * 2000,
            role="r" * 2000,
            forbidden="f" * 500,
        )
    ]
    cast.extend(_cast_member(index) for index in range(1, 50))
    bands = [[index * 2, index * 2 + 1] for index in range(50)]
    axes = [
        {"key": f"axis{index:02d}", "label": f"Axis{index:02d}", "bands": bands}
        for index in range(50)
    ]
    return {
        "cast": cast,
        "axes": axes,
        "places": [f"place-{index:02d}" for index in range(50)],
        "slots": [f"slot-{index:02d}" for index in range(24)],
        "default_cooldown": 10000,
        "scene_hints": ["x" * 500 for _ in range(50)],
    }


def _valid_pack_cases() -> list[tuple[str, dict[str, Any]]]:
    minimal = _main_pack_dict()
    minimal["default_cooldown"] = 0
    minimal["axes"] = [{"key": "affection", "label": "好感", "bands": [[0, 100]]}]
    empty_bands = _main_pack_dict()
    empty_bands["axes"] = [{"key": "affection", "label": "好感", "bands": []}]
    empty_hints = _main_pack_dict()
    empty_hints["scene_hints"] = []
    return [
        ("boundary", _boundary_pack_dict()),
        ("cooldown-zero", minimal),
        ("empty-bands", empty_bands),
        ("empty-hints", empty_hints),
    ]


def _invalid_pack_cases() -> list[tuple[str, dict[str, Any]]]:
    cases: list[tuple[str, dict[str, Any]]] = []

    def add(case_id: str, data: dict[str, Any]) -> None:
        cases.append((case_id, data))

    add("cast-51", _pack_with_cast_count(51))
    data = _main_pack_dict()
    data["axes"] = [
        {"key": f"axis{i}", "label": f"Label{i}", "bands": [[0, 100]]} for i in range(51)
    ]
    add("axes-51", data)
    data = _main_pack_dict()
    data["places"] = [f"place-{i}" for i in range(51)]
    add("places-51", data)
    data = _main_pack_dict()
    data["slots"] = [f"slot-{i}" for i in range(25)]
    add("slots-25", data)
    data = _main_pack_dict()
    data["scene_hints"] = ["hint"] * 51
    add("scene-hints-51", data)
    data = _main_pack_dict()
    data["scene_hints"] = ["h" * 501]
    add("scene-hint-501", data)
    add("cooldown-negative", _pack_with_cooldown(-1))
    add("cooldown-over", _pack_with_cooldown(10001))
    add("cooldown-bool", _pack_with_cooldown(True))
    add("cooldown-float", _pack_with_cooldown(4.0))
    data = _main_pack_dict()
    data["extra"] = 1
    add("unknown-top-key", data)
    data = _main_pack_dict()
    del data["slots"]
    add("missing-top-key", data)
    data = _main_pack_dict()
    data["cast"] = "not-a-list"
    add("cast-not-list", data)
    for field_name, length in (
        ("id", 101),
        ("name", 101),
        ("personality", 2001),
        ("speech", 2001),
        ("goal", 2001),
        ("role", 2001),
    ):
        data = _main_pack_dict()
        data["cast"][0][field_name] = "x" * length
        add(f"cast-{field_name}-{length}", data)
    data = _main_pack_dict()
    data["cast"][0]["id"] = ""
    add("cast-empty-id", data)
    data = _main_pack_dict()
    data["cast"][0]["forbidden"] = 1
    add("cast-forbidden-int", data)
    data = _main_pack_dict()
    data["cast"][0]["forbidden"] = ""
    add("cast-forbidden-empty", data)
    data = _main_pack_dict()
    data["cast"][0]["name"] = "   "
    add("cast-name-blank", data)
    data = _main_pack_dict()
    data["cast"][0]["extra"] = "x"
    add("cast-extra-key", data)
    data = _main_pack_dict()
    del data["cast"][0]["id"]
    add("cast-missing-key", data)
    data = _main_pack_dict()
    data["cast"][1]["id"] = data["cast"][0]["id"]
    add("cast-duplicate-id", data)

    def axis_case(case_id: str, mutate: Callable[[dict[str, Any]], None]) -> None:
        item = _main_pack_dict()
        mutate(item["axes"][0])
        add(case_id, item)

    axis_case("axis-extra-key", lambda axis: axis.__setitem__("extra", 1))
    axis_case("axis-missing-key", lambda axis: axis.pop("label"))
    axis_case("axis-empty-key", lambda axis: axis.__setitem__("key", ""))
    axis_case("axis-label-int", lambda axis: axis.__setitem__("label", 1))
    axis_case("axis-bands-dict", lambda axis: axis.__setitem__("bands", {"a": 1}))
    axis_case(
        "axis-bands-51",
        lambda axis: axis.__setitem__("bands", [[i, i] for i in range(51)]),
    )
    axis_case("axis-band-overlap", lambda axis: axis.__setitem__("bands", [[0, 50], [50, 100]]))
    axis_case("axis-band-unsorted", lambda axis: axis.__setitem__("bands", [[21, 60], [0, 20]]))
    axis_case("axis-band-reversed", lambda axis: axis.__setitem__("bands", [[60, 20]]))
    axis_case("axis-band-negative", lambda axis: axis.__setitem__("bands", [[-1, 20]]))
    axis_case("axis-band-over-100", lambda axis: axis.__setitem__("bands", [[0, 101]]))
    axis_case("axis-band-bool", lambda axis: axis.__setitem__("bands", [[False, 20]]))
    axis_case("axis-band-triple", lambda axis: axis.__setitem__("bands", [[0, 10, 20]]))
    for case_id, field_name, value in (
        ("places-non-str", "places", [1]),
        ("slots-non-str", "slots", [1]),
        ("scene-hints-non-str", "scene_hints", [1]),
    ):
        data = _main_pack_dict()
        data[field_name] = value
        add(case_id, data)
    return cases


@pytest.mark.parametrize(
    "data", [data for _, data in _valid_pack_cases()], ids=[name for name, _ in _valid_pack_cases()]
)
def test_pack境界の受理(data: dict[str, Any]) -> None:
    pack = GenerationPack.from_dict(data)
    assert json.loads(json.dumps(pack.to_dict())) == data


@pytest.mark.parametrize(
    "data",
    [data for _, data in _invalid_pack_cases()],
    ids=[name for name, _ in _invalid_pack_cases()],
)
def test_pack境界の拒否(data: dict[str, Any]) -> None:
    _expect_generation_error(GenerationPack.from_dict, data)


def test_外部入力の境界と正規化(tmp_path: Path) -> None:
    pack_data = _main_pack_dict()
    pack = GenerationPack.from_dict(pack_data)
    assert json.loads(json.dumps(pack.to_dict())) == pack_data
    _expect_generation_error(GenerationPack.from_dict, _pack_with_cast_count(51))
    _expect_generation_error(GenerationPack.from_dict, _pack_with_cooldown(True))
    pack_text = json.dumps(pack_data, ensure_ascii=False)
    pack_bytes = pack_text.encode("utf-8")
    exact_pack = tmp_path / "pack-exact.json"
    exact_pack.write_bytes(pack_bytes + b" " * (MAX_FILE_BYTES - len(pack_bytes)))
    assert exact_pack.stat().st_size == MAX_FILE_BYTES
    loaded = load_pack(exact_pack)
    assert json.loads(json.dumps(loaded.to_dict())) == pack_data
    over_pack = tmp_path / "pack-over.json"
    over_pack.write_bytes(pack_bytes + b" " * (MAX_FILE_BYTES + 1 - len(pack_bytes)))
    _expect_generation_error(load_pack, over_pack)
    bom_pack = tmp_path / "pack-bom.json"
    bom_pack.write_bytes(b"\xef\xbb\xbf" + pack_bytes)
    _expect_generation_error(load_pack, bom_pack)
    nan_text = pack_text.replace('"default_cooldown": 4', '"default_cooldown": NaN')
    assert "NaN" in nan_text
    nan_pack = tmp_path / "pack-nan.json"
    nan_pack.write_text(nan_text, encoding="utf-8")
    _expect_generation_error(load_pack, nan_pack)
    broken_pack = tmp_path / "pack-broken.json"
    broken_pack.write_text("{broken", encoding="utf-8")
    _expect_generation_error(load_pack, broken_pack)
    _expect_generation_error(load_pack, tmp_path / "missing.json")
    _expect_generation_error(load_pack, tmp_path)

    effects_data = _main_effect_dict()
    effects_text = json.dumps(effects_data, ensure_ascii=False)
    effects_bytes = effects_text.encode("utf-8")
    axes = {"affection", "trust"}
    exact_effects = tmp_path / "effects-exact.json"
    exact_effects.write_bytes(effects_bytes + b" " * (MAX_FILE_BYTES - len(effects_bytes)))
    loaded_table = load_effect_table(exact_effects, axes=axes)
    assert json.loads(json.dumps(loaded_table.to_dict())) == effects_data
    over_effects = tmp_path / "effects-over.json"
    over_effects.write_bytes(effects_bytes + b" " * (MAX_FILE_BYTES + 1 - len(effects_bytes)))
    _expect_generation_error(load_effect_table, over_effects, axes=axes)
    bom_effects = tmp_path / "effects-bom.json"
    bom_effects.write_bytes(b"\xef\xbb\xbf" + effects_bytes)
    _expect_generation_error(load_effect_table, bom_effects, axes=axes)
    inf_text = effects_text.replace('"affection": 10', '"affection": Infinity')
    assert "Infinity" in inf_text
    inf_effects = tmp_path / "effects-inf.json"
    inf_effects.write_text(inf_text, encoding="utf-8")
    _expect_generation_error(load_effect_table, inf_effects, axes=axes)
    _expect_generation_error(load_effect_table, tmp_path / "missing.json", axes=axes)

    request = GenerationRequest.from_dict(_request_dict(participants=["bob", "alice"]), pack=pack)
    assert request.to_dict()["participants"] == ["alice", "bob"]
    line_a = [{"speaker": "a", "text": "  ＡＢＣ　こんにちは  "}]
    line_b = [{"speaker": "alice", "text": "ABC こんにちは"}]
    hash_a = normalize_lines(line_a, ["alice", "bob"])
    hash_b = normalize_lines(line_b, ["alice", "bob"])
    assert hash_a == hash_b
    assert len(hash_a) == 64
    assert all(char in "0123456789abcdef" for char in hash_a)


def test_正規化関数はNFKCと空白圧縮と話者置換を行う() -> None:
    participants = ["alice", "bob"]
    base = normalize_lines([{"speaker": "alice", "text": "ＡＢＣ　こんにちは"}], participants)
    assert normalize_lines([{"speaker": "a", "text": "  ABC  こんにちは  "}], participants) == base
    assert normalize_lines([{"speaker": "b", "text": "hi"}], participants) == normalize_lines(
        [{"speaker": "bob", "text": "hi"}], participants
    )
    assert normalize_lines(
        [{"speaker": "alice", "text": "   "}, {"speaker": "narrator", "text": "x"}],
        participants,
    ) == normalize_lines([{"speaker": "narrator", "text": "x"}], participants)
    assert normalize_lines([GenLine(speaker="alice", text="hi")], participants) == (
        normalize_lines([{"speaker": "alice", "text": "hi"}], participants)
    )
    assert normalize_lines([{"speaker": "alice", "text": "hi"}], participants) != (
        normalize_lines([{"speaker": "alice", "text": "bye"}], participants)
    )
    assert normalize_lines([{"speaker": "alice", "text": "hi"}], participants) != (
        normalize_lines([{"speaker": "bob", "text": "hi"}], participants)
    )
    assert normalize_lines(
        [{"speaker": "alice", "text": "a"}, {"speaker": "bob", "text": "b"}],
        participants,
    ) != normalize_lines(
        [{"speaker": "bob", "text": "b"}, {"speaker": "alice", "text": "a"}],
        participants,
    )
    assert normalize_lines([{"speaker": "a", "text": "hi"}], participants) != (
        normalize_lines([{"speaker": "a", "text": "hi"}], ["carol", "bob"])
    )
    assert normalize_lines([{"speaker": "a", "text": "hi"}]) != (
        normalize_lines([{"speaker": "a", "text": "hi"}], participants)
    )
    assert normalize_lines([{"speaker": "a", "text": "hi"}]) == (
        normalize_lines([{"speaker": "a", "text": "hi"}], None)
    )


def _request_valid_cases() -> list[tuple[str, dict[str, Any]]]:
    return [
        ("base", _request_dict()),
        ("participants-reversed", _request_dict(participants=["bob", "alice"])),
        ("id-100", _request_dict(id="i" * 100)),
        ("scene-hint-500", _request_dict(scene_hint="h" * 500)),
        ("band-zero", _request_dict(band={"affection": [0, 0]})),
        ("band-hundred", _request_dict(band={"affection": [100, 100]})),
        ("band-other-axis", _request_dict(band={"trust": [0, 100]})),
    ]


def _request_invalid_cases() -> list[tuple[str, dict[str, Any]]]:
    cases: list[tuple[str, dict[str, Any]]] = []

    def add(case_id: str, data: dict[str, Any]) -> None:
        cases.append((case_id, data))

    add("id-101", _request_dict(id="i" * 101))
    add("id-empty", _request_dict(id=""))
    add("id-int", _request_dict(id=1))
    add("unknown-key", _request_dict(extra=1))
    missing = _request_dict()
    del missing["band"]
    add("missing-key", missing)
    add("participants-one", _request_dict(participants=["alice"]))
    add("participants-three", _request_dict(participants=["alice", "bob", "carol"]))
    add("participants-duplicate", _request_dict(participants=["alice", "alice"]))
    add(
        "participants-unknown",
        _request_dict(participants=["alice", "ghost"]),
    )
    add("participants-not-list", _request_dict(participants="alice"))
    add("participants-non-str", _request_dict(participants=["alice", 1]))
    add("place-unknown", _request_dict(place="moon"))
    add("place-int", _request_dict(place=1))
    add("time-label-unknown", _request_dict(time_label="midnight"))
    add("slot-unknown", _request_dict(slot="midnight"))
    add("band-empty", _request_dict(band={}))
    add(
        "band-two-axes",
        _request_dict(band={"affection": [0, 10], "trust": [0, 10]}),
    )
    add("band-unknown-axis", _request_dict(band={"luck": [0, 10]}))
    add("band-min-gt-max", _request_dict(band={"affection": [60, 20]}))
    add("band-min-neg", _request_dict(band={"affection": [-1, 20]}))
    add("band-max-101", _request_dict(band={"affection": [0, 101]}))
    add("band-bool", _request_dict(band={"affection": [False, 20]}))
    add("band-float", _request_dict(band={"affection": [0.0, 20]}))
    add("band-single-value", _request_dict(band={"affection": [0]}))
    add("band-not-dict", _request_dict(band=[]))
    add("scene-hint-501", _request_dict(scene_hint="h" * 501))
    return cases


@pytest.mark.parametrize(
    "data",
    [data for _, data in _request_valid_cases()],
    ids=[name for name, _ in _request_valid_cases()],
)
def test_GenerationRequest境界の受理(data: dict[str, Any]) -> None:
    pack = _main_pack()
    request = GenerationRequest.from_dict(data, pack=pack)
    expected = dict(data)
    expected["participants"] = sorted(data["participants"])
    assert json.loads(json.dumps(request.to_dict())) == expected
    assert request.to_dict()["participants"] == ["alice", "bob"]


@pytest.mark.parametrize(
    "data",
    [data for _, data in _request_invalid_cases()],
    ids=[name for name, _ in _request_invalid_cases()],
)
def test_GenerationRequest境界の拒否(data: dict[str, Any]) -> None:
    _expect_generation_error(GenerationRequest.from_dict, data, pack=_main_pack())


def _result_dict(**overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "lines": [{"speaker": "alice", "text": "hi"}],
        "outcome": "positive",
        "tags": ["t"],
    }
    data.update(overrides)
    return data


def _result_valid_cases() -> list[tuple[str, dict[str, Any]]]:
    fifty_lines = [{"speaker": "alice", "text": f"line-{index}"} for index in range(50)]
    many_tags = [f"tag-{index:02d}" for index in range(20)]
    return [
        ("minimal", _result_dict()),
        ("lines-50", _result_dict(lines=fifty_lines, outcome="neutral")),
        (
            "text-2000",
            _result_dict(lines=[{"speaker": "bob", "text": "x" * 2000}], outcome="tense"),
        ),
        ("tags-20", _result_dict(tags=many_tags)),
        ("tag-100", _result_dict(tags=["t" * 100])),
        ("speaker-100", _result_dict(lines=[{"speaker": "s" * 100, "text": "hi"}])),
        (
            "speaker-unknown-allowed",
            _result_dict(lines=[{"speaker": "ghost", "text": "hi"}]),
        ),
    ]


def _result_invalid_cases() -> list[tuple[str, object]]:
    cases: list[tuple[str, object]] = []

    def add(case_id: str, data: object) -> None:
        cases.append((case_id, data))

    add("lines-0", _result_dict(lines=[]))
    add(
        "lines-51",
        _result_dict(lines=[{"speaker": "alice", "text": f"line-{index}"} for index in range(51)]),
    )
    add("lines-not-list", _result_dict(lines="line"))
    add("line-not-dict", _result_dict(lines=["line"]))
    add("line-extra-key", _result_dict(lines=[{"speaker": "a", "text": "t", "x": 1}]))
    add("line-missing-speaker", _result_dict(lines=[{"text": "t"}]))
    add("line-missing-text", _result_dict(lines=[{"speaker": "a"}]))
    add("speaker-empty", _result_dict(lines=[{"speaker": "", "text": "t"}]))
    add("speaker-101", _result_dict(lines=[{"speaker": "s" * 101, "text": "t"}]))
    add("speaker-int", _result_dict(lines=[{"speaker": 1, "text": "t"}]))
    add("text-empty", _result_dict(lines=[{"speaker": "a", "text": ""}]))
    add("text-2001", _result_dict(lines=[{"speaker": "alice", "text": "x" * 2001}]))
    add("text-int", _result_dict(lines=[{"speaker": "alice", "text": 1}]))
    add("tags-empty", _result_dict(tags=[]))
    add("tags-21", _result_dict(tags=[f"tag-{index}" for index in range(21)]))
    add("tags-duplicate", _result_dict(tags=["dup", "dup"]))
    add("tag-empty", _result_dict(tags=[""]))
    add("tag-101", _result_dict(tags=["t" * 101]))
    add("tag-int", _result_dict(tags=[1]))
    add("tags-not-list", _result_dict(tags="t"))
    add("outcome-invalid", _result_dict(outcome="happy"))
    add("outcome-int", _result_dict(outcome=1))
    missing_outcome = _result_dict()
    del missing_outcome["outcome"]
    add("outcome-missing", missing_outcome)
    missing_tags = _result_dict()
    del missing_tags["tags"]
    add("tags-missing", missing_tags)
    missing_lines = _result_dict()
    del missing_lines["lines"]
    add("lines-missing", missing_lines)
    add("top-extra", _result_dict(extra=1))
    add("top-not-dict", ["not-a-dict"])
    return cases


@pytest.mark.parametrize(
    "data",
    [data for _, data in _result_valid_cases()],
    ids=[name for name, _ in _result_valid_cases()],
)
def test_GenerationResult境界の受理(data: dict[str, Any]) -> None:
    result = GenerationResult.from_dict(data)
    assert json.loads(json.dumps(result.to_dict())) == data


@pytest.mark.parametrize(
    "data",
    [data for _, data in _result_invalid_cases()],
    ids=[name for name, _ in _result_invalid_cases()],
)
def test_GenerationResult境界の拒否(data: object) -> None:
    _expect_generation_error(GenerationResult.from_dict, data)


def test_GenerationResultのtagsはtupleでto_dictはlist() -> None:
    result = GenerationResult.from_dict(_result_dict(tags=["alpha", "beta"]))
    assert isinstance(result.tags, tuple)
    assert result.tags == ("alpha", "beta")
    data = result.to_dict()
    assert isinstance(data["tags"], list)
    assert data["tags"] == ["alpha", "beta"]


def test_GenLineとCastMemberとAxisInfoの往復と境界() -> None:
    valid_line = {"speaker": "a" * 100, "text": "t" * 2000}
    line = GenLine.from_dict(valid_line)
    assert json.loads(json.dumps(line.to_dict())) == valid_line
    _expect_generation_error(GenLine.from_dict, {"speaker": "a" * 101, "text": "t"})
    _expect_generation_error(GenLine.from_dict, {"speaker": "a", "text": "t" * 2001})
    _expect_generation_error(GenLine.from_dict, {"speaker": "", "text": "t"})
    _expect_generation_error(GenLine.from_dict, {"speaker": "a", "text": ""})
    _expect_generation_error(GenLine.from_dict, {"speaker": "a", "text": "t", "extra": 1})
    _expect_generation_error(GenLine.from_dict, {"speaker": "a"})
    member_data = _cast_member(
        1,
        id="i" * 100,
        name="n" * 100,
        personality="p" * 2000,
        speech="s" * 2000,
        goal="g" * 2000,
        role="r" * 2000,
        forbidden="f" * 500,
    )
    member = CastMember.from_dict(member_data)
    assert json.loads(json.dumps(member.to_dict())) == member_data
    axis_data = {"key": "affection", "label": "好感", "bands": [[0, 100]]}
    axis = AxisInfo.from_dict(axis_data)
    assert json.loads(json.dumps(axis.to_dict())) == axis_data
    axis_empty = AxisInfo.from_dict({"key": "affection", "label": "好感", "bands": []})
    assert json.loads(json.dumps(axis_empty.to_dict())) == {
        "key": "affection",
        "label": "好感",
        "bands": [],
    }


def _effect_valid_cases() -> list[tuple[str, dict[str, Any], set[str]]]:
    fifty_axes = {f"axis{index:02d}" for index in range(50)}
    fifty_positive = {f"axis{index:02d}": 1 for index in range(50)}
    long_key = "a" * 100
    return [
        (
            "full-bounds",
            {
                "positive": {"affection": 1000, "trust": -1000},
                "neutral": {"affection": 0},
                "tense": {"trust": -1},
            },
            {"affection", "trust"},
        ),
        (
            "empty-axes",
            {"positive": {}, "neutral": {}, "tense": {}},
            set(),
        ),
        (
            "50-axes",
            {"positive": fifty_positive, "neutral": {}, "tense": {}},
            fifty_axes,
        ),
        (
            "key-100",
            {"positive": {long_key: 1}, "neutral": {}, "tense": {}},
            {long_key},
        ),
    ]


def _effect_invalid_cases() -> list[tuple[str, object, set[str]]]:
    axes = {"affection"}
    cases: list[tuple[str, object, set[str]]] = []

    def add(case_id: str, data: object, axis_set: set[str] = axes) -> None:
        cases.append((case_id, data, axis_set))

    add("missing-positive", {"neutral": {}, "tense": {}})
    add("missing-neutral", {"positive": {}, "tense": {}})
    add("missing-tense", {"positive": {}, "neutral": {}})
    add("unknown-category", {"positive": {}, "neutral": {}, "tense": {}, "angry": {}})
    add("category-not-dict", {"positive": [], "neutral": {}, "tense": {}})
    add("top-not-dict", [])
    for label, delta in (
        ("delta-1001", 1001),
        ("delta-neg-1001", -1001),
        ("delta-bool-true", True),
        ("delta-bool-false", False),
        ("delta-float", 1.0),
        ("delta-str", "1"),
        ("delta-none", None),
    ):
        add(label, {"positive": {"affection": delta}, "neutral": {}, "tense": {}})
    fifty_axes = {f"ax{index:02d}" for index in range(51)}
    fifty_one = {f"ax{index:02d}": 1 for index in range(51)}
    add(
        "category-51-axes",
        {"positive": fifty_one, "neutral": {}, "tense": {}},
        fifty_axes,
    )
    add(
        "axis-not-in-axes",
        {"positive": {"luck": 1}, "neutral": {}, "tense": {}},
    )
    long_key = "a" * 101
    add(
        "axis-key-101",
        {"positive": {long_key: 1}, "neutral": {}, "tense": {}},
        {long_key},
    )
    add(
        "axis-key-int",
        {"positive": {1: 1}, "neutral": {}, "tense": {}},
    )
    add("unknown-top-key", {"positive": {}, "neutral": {}, "tense": {}, "extra": 1})
    return cases


@pytest.mark.parametrize(
    ("data", "axes"),
    [pytest.param(data, axes, id=name) for name, data, axes in _effect_valid_cases()],
)
def test_PackEffectTable境界の受理(data: dict[str, Any], axes: set[str]) -> None:
    table = PackEffectTable.from_dict(data, axes=axes)
    assert json.loads(json.dumps(table.to_dict())) == data


@pytest.mark.parametrize(
    ("data", "axes"),
    [pytest.param(data, axes, id=name) for name, data, axes in _effect_invalid_cases()],
)
def test_PackEffectTable境界の拒否(data: object, axes: set[str]) -> None:
    _expect_generation_error(PackEffectTable.from_dict, data, axes=axes)


def _assert_opencode_deny(work_dir: Path) -> None:
    config = json.loads((work_dir / "opencode.json").read_text(encoding="utf-8"))
    permission = config["permission"]
    assert permission["*"] == "deny"
    for tool in ("bash", "edit", "write", "webfetch", "external_directory"):
        assert permission[tool] == "deny"


def _assert_work_config_hardlink_safe(
    work_dir: Path,
    victim_path: Path,
    write: Callable[[], object],
) -> object:
    work_dir.mkdir(parents=True, exist_ok=True)
    victim_path.write_text("VICTIM_ORIGINAL", encoding="utf-8")
    link_path = work_dir / "opencode.json"
    if link_path.exists():
        link_path.unlink()
    os.link(victim_path, link_path)
    result = write()
    assert victim_path.read_text(encoding="utf-8") == "VICTIM_ORIGINAL"
    assert link_path.is_file()
    assert not link_path.is_symlink()
    assert not os.path.samefile(link_path, victim_path)
    _assert_opencode_deny(work_dir)
    assert sorted(path.name for path in work_dir.iterdir()) == ["opencode.json"]
    return result


@pytest.mark.skipif(not hasattr(os, "link"), reason="hard link unavailable")
def test_write_work_configはハードリンク先を書き換えない(tmp_path: Path) -> None:
    work_dir = tmp_path / "work"
    victim_path = tmp_path / "victim.txt"
    returned = _assert_work_config_hardlink_safe(
        work_dir, victim_path, lambda: write_work_config(work_dir)
    )
    assert returned == work_dir / "opencode.json"


@pytest.mark.skipif(not hasattr(os, "link"), reason="hard link unavailable")
def test_OpenCodeCLIGeneratorのwrite_work_configはハードリンク先を書き換えない(
    tmp_path: Path,
) -> None:
    work_dir = tmp_path / "work"
    work_dir.mkdir()
    generator = OpenCodeCLIGenerator("fake", "", 10, work_dir)
    victim_path = tmp_path / "victim.txt"
    _assert_work_config_hardlink_safe(work_dir, victim_path, generator.write_work_config)


@pytest.mark.skipif(not hasattr(os, "link"), reason="hard link unavailable")
def test_OpenCodeCLISemanticCheckerのwrite_work_configはハードリンク先を書き換えない(
    tmp_path: Path,
) -> None:
    pack = _main_pack()
    work_dir = tmp_path / "work"
    work_dir.mkdir()
    checker = OpenCodeCLISemanticChecker("fake", "", 10, work_dir, pack)
    victim_path = tmp_path / "victim.txt"
    _assert_work_config_hardlink_safe(work_dir, victim_path, checker.write_work_config)


def _assert_approval_temp_hardlink_safe(
    run_dir: Path,
    victim_path: Path,
    setup: Callable[[], ApprovalStore],
    action: Callable[[ApprovalStore], None],
) -> ApprovalStore:
    store = setup()
    run_dir.mkdir(parents=True, exist_ok=True)
    victim_path.write_text("APPROVAL_VICTIM", encoding="utf-8")
    temp_link = run_dir / "approvals.json.tmp"
    if temp_link.exists():
        temp_link.unlink()
    os.link(victim_path, temp_link)
    action(store)
    assert victim_path.read_text(encoding="utf-8") == "APPROVAL_VICTIM"
    saved = json.loads((run_dir / "approvals.json").read_text(encoding="utf-8"))
    assert set(saved) == {"next_id", "items"}
    residue = [
        path.name
        for path in run_dir.iterdir()
        if path.name not in {"approvals.json", "approvals.json.tmp"}
        and not path.name.startswith("approved_candidates-")
    ]
    assert residue == []
    return store


@pytest.mark.skipif(not hasattr(os, "link"), reason="hard link unavailable")
def test_承認保存は一時ファイルのハードリンク先を書き換えない(tmp_path: Path) -> None:
    pack = _main_pack()
    add_run = tmp_path / "add" / "run"

    def setup_add() -> ApprovalStore:
        return ApprovalStore(add_run, ["req-0001"], pack)

    add_store = _assert_approval_temp_hardlink_safe(
        add_run,
        tmp_path / "victim-add.txt",
        setup_add,
        lambda store: store.add_pending("req-0001", _simple_candidate(1)),
    )
    assert len(add_store.to_state()["items"]) == 1

    approve_run = tmp_path / "approve" / "run"

    def setup_approve() -> ApprovalStore:
        store, _ = _store_with_pending(approve_run, pack, 1)
        return store

    approve_store = _assert_approval_temp_hardlink_safe(
        approve_run,
        tmp_path / "victim-approve.txt",
        setup_approve,
        lambda store: store.approve(1),
    )
    assert approve_store.to_state()["items"][0]["status"] == "approved"

    sync_run = tmp_path / "sync" / "run"

    def setup_sync() -> ApprovalStore:
        store, _ = _store_with_pending(sync_run, pack, 1)
        return store

    sync_store = _assert_approval_temp_hardlink_safe(
        sync_run,
        tmp_path / "victim-sync.txt",
        setup_sync,
        lambda store: store.sync(),
    )
    assert sync_store.to_state()["items"][0]["status"] == "pending"


def _assert_prompt_boundary(pack: GenerationPack, request: GenerationRequest, prompt: str) -> None:
    assert "«INSTRUCTION»" in prompt
    assert "«DATA»" in prompt
    participants = set(request.participants)
    for member in pack.cast:
        if member.id in participants:
            assert member.id in prompt
            assert member.name in prompt
        else:
            assert member.id not in prompt
            assert member.name not in prompt


@pytest.mark.parametrize(
    ("model", "expected_prefix"),
    [
        ("model-x", ["run", "--format", "json", "--model", "model-x"]),
        ("", ["run", "--format", "json"]),
    ],
)
def test_生成境界は配列引数とcwdとツール無効設定(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    model: str,
    expected_prefix: list[str],
) -> None:
    pack = _main_pack()
    request = enumerate_requests(pack, 42, 1)[0]
    prompt = build_prompt(pack, request)
    _assert_prompt_boundary(pack, request, prompt)
    work_dir = tmp_path / "run" / "work"
    work_dir.mkdir(parents=True)
    response_text = json.dumps(
        {
            "lines": [{"speaker": "alice", "text": "ok"}],
            "outcome": "positive",
            "tags": ["t"],
        },
        ensure_ascii=False,
    )
    envelope = (
        json.dumps({"type": "text", "part": {"text": response_text}}, ensure_ascii=False) + "\n"
    )
    calls: list[dict[str, Any]] = []

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        calls.append(
            {
                "exe": exe,
                "args": args,
                "timeout": timeout,
                "cwd": cwd,
                "env": env,
            }
        )
        return envelope

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    monkeypatch.setenv("API_KEY", "must-not-pass")
    monkeypatch.setenv("GITHUB_TOKEN", "must-not-pass-2")
    generator = OpenCodeCLIGenerator("fake-opencode", model, 30, work_dir)
    output = generator.generate(request, prompt, attempt=1)
    assert output == response_text
    assert len(calls) == 1
    call = calls[0]
    assert call["exe"] == "fake-opencode"
    assert isinstance(call["args"], list)
    assert all(isinstance(arg, str) for arg in call["args"])
    assert call["args"] == [*expected_prefix, prompt]
    assert call["timeout"] == 30
    assert Path(call["cwd"]) == work_dir
    env = call["env"]
    assert isinstance(env, Mapping)
    assert set(env) <= ENV_ALLOWLIST
    assert "API_KEY" not in env
    assert "GITHUB_TOKEN" not in env
    assert "must-not-pass" not in json.dumps(dict(env))
    _assert_opencode_deny(work_dir)


def test_環境変数は許可リストのみ() -> None:
    base = {
        "Path": "C:\\bin",
        "SYSTEMROOT": "C:\\Windows",
        "systemdrive": "C:",
        "COMSPEC": "cmd.exe",
        "pathext": ".EXE",
        "temp": "C:\\Temp",
        "TMP": "C:\\Tmp",
        "Home": "C:\\Users\\u",
        "USERPROFILE": "C:\\Users\\u",
        "APPDATA": "C:\\AppData",
        "LOCALAPPDATA": "C:\\LocalAppData",
        "PROGRAMDATA": "C:\\ProgramData",
        "lang": "ja_JP.UTF-8",
        "scenario_opencode_cli": "C:\\fake\\cli.exe",
        "opencode_model": "model-a",
        "SCENARIO_MODEL": "model-b",
        "API_KEY": "secret-key",
        "GitHub_Token": "secret-token",
        "app_secret": "secret-app",
        "DB_PASSWORD": "secret-password",
        "UNRELATED": "drop-me",
        "PYTHONPATH": "drop-pythonpath",
        "KEY": "secret-key2",
        "MY_API_SECRET": "secret-3",
        "X_TOKEN": "secret-4",
    }
    env = build_child_env(base)
    assert set(env) == ENV_ALLOWLIST
    assert env["PATH"] == "C:\\bin"
    assert env["SystemRoot"] == "C:\\Windows"
    assert env["SystemDrive"] == "C:"
    assert env["ComSpec"] == "cmd.exe"
    assert env["PATHEXT"] == ".EXE"
    assert env["TEMP"] == "C:\\Temp"
    assert env["TMP"] == "C:\\Tmp"
    assert env["HOME"] == "C:\\Users\\u"
    assert env["USERPROFILE"] == "C:\\Users\\u"
    assert env["APPDATA"] == "C:\\AppData"
    assert env["LOCALAPPDATA"] == "C:\\LocalAppData"
    assert env["PROGRAMDATA"] == "C:\\ProgramData"
    assert env["LANG"] == "ja_JP.UTF-8"
    assert env["SCENARIO_OPENCODE_CLI"] == "C:\\fake\\cli.exe"
    assert env["OPENCODE_MODEL"] == "model-a"
    assert env["SCENARIO_MODEL"] == "model-b"
    assert all("secret" not in value for value in env.values())
    assert "UNRELATED" not in env
    assert "PYTHONPATH" not in env
    assert build_child_env({}) == {}
    assert build_child_env({"ghost": "x"}) == {}


@pytest.mark.parametrize(
    "payload",
    [
        "not json",
        '{"ok": "yes"}',
        '{"ok": 1}',
        '{"ok": true, "extra": 1}',
        "{}",
        "[]",
        "true",
    ],
)
def test_意味チェック境界は厳格JSONを要求する(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, payload: str
) -> None:
    pack = _main_pack()
    request = enumerate_requests(pack, 42, 1)[0]
    result = GenerationResult.from_dict(
        {
            "lines": [{"speaker": request.participants[0], "text": "hi"}],
            "outcome": "positive",
            "tags": ["daily"],
        }
    )
    work_dir = tmp_path / "work"
    work_dir.mkdir()
    envelope = json.dumps({"type": "text", "part": {"text": payload}}) + "\n"

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        return envelope

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    checker = OpenCodeCLISemanticChecker("fake-cli", "m", 20, work_dir, pack)
    _expect_generator_error(checker.check, request, result)


def test_意味チェックはCLI失敗をGeneratorErrorにする(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pack = _main_pack()
    request = enumerate_requests(pack, 42, 1)[0]
    result = GenerationResult.from_dict(
        {
            "lines": [{"speaker": request.participants[0], "text": "hi"}],
            "outcome": "positive",
            "tags": ["daily"],
        }
    )
    work_dir = tmp_path / "work"
    work_dir.mkdir()

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        raise GeneratorError("cli failed")

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    checker = OpenCodeCLISemanticChecker("fake-cli", "m", 20, work_dir, pack)
    _expect_generator_error(checker.check, request, result)


def test_OpenCodeCLISemanticCheckerは境界を守り結果を返す(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pack = _main_pack()
    request = enumerate_requests(pack, 42, 1)[0]
    result = GenerationResult.from_dict(
        {
            "lines": [{"speaker": request.participants[0], "text": "hi"}],
            "outcome": "positive",
            "tags": ["daily"],
        }
    )
    work_dir = tmp_path / "work"
    work_dir.mkdir()
    calls: list[dict[str, Any]] = []
    outputs = [
        json.dumps({"type": "text", "part": {"text": '{"ok": true}'}}) + "\n",
        json.dumps({"type": "text", "part": {"text": '{"ok": false}'}}) + "\n",
    ]

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        calls.append(
            {
                "exe": exe,
                "args": args,
                "timeout": timeout,
                "cwd": cwd,
                "env": env,
            }
        )
        return outputs.pop(0)

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    monkeypatch.setenv("API_KEY", "must-not-pass")
    checker = OpenCodeCLISemanticChecker("fake-cli", "m", 20, work_dir, pack)
    assert checker.check(request, result) is True
    first_call = calls[0]
    assert first_call["exe"] == "fake-cli"
    assert first_call["args"] == [
        "run",
        "--format",
        "json",
        "--model",
        "m",
        checker.last_prompt,
    ]
    assert first_call["timeout"] == 20
    assert Path(first_call["cwd"]) == work_dir
    env = first_call["env"]
    assert isinstance(env, Mapping)
    assert set(env) <= ENV_ALLOWLIST
    assert "API_KEY" not in env
    assert "must-not-pass" not in json.dumps(dict(env))
    _assert_prompt_boundary(pack, request, checker.last_prompt)
    assert "positive" in checker.last_prompt
    assert "daily" in checker.last_prompt
    assert "ok" in checker.last_response
    assert "true" in checker.last_response
    assert checker.check(request, result) is False
    assert len(calls) == 2
    assert calls[1]["args"][-1] == checker.last_prompt
    assert "false" in checker.last_response
    _assert_opencode_deny(work_dir)


def test_意味チェックプロンプトの切り詰めと境界(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data = _main_pack_dict()
    data["cast"][0]["personality"] = "P" * 1500 + "TAIL_PERSONALITY"
    data["cast"][0]["speech"] = "S" * 1500 + "TAIL_SPEECH"
    data["cast"][0]["goal"] = "G" * 1500 + "TAIL_GOAL"
    data["cast"][0]["forbidden"] = "F" * 500 + "FORBIDDEN_TAIL"
    pack = GenerationPack.from_dict(data)
    request = GenerationRequest.from_dict(_request_dict(), pack=pack)
    result = GenerationResult.from_dict(
        {
            "lines": [{"speaker": "alice", "text": "hi"}],
            "outcome": "positive",
            "tags": ["daily"],
        }
    )
    work_dir = tmp_path / "work"
    work_dir.mkdir()
    calls: list[dict[str, Any]] = []
    envelope = json.dumps({"type": "text", "part": {"text": '{"ok": true}'}}) + "\n"

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        calls.append({"exe": exe, "args": args, "timeout": timeout, "cwd": cwd})
        return envelope

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    checker = OpenCodeCLISemanticChecker("fake-cli", "m", 20, work_dir, pack)
    assert checker.check(request, result) is True
    assert len(calls) == 1
    prompt = checker.last_prompt
    _assert_prompt_boundary(pack, request, prompt)
    assert "P" * 1500 in prompt
    assert "S" * 1500 in prompt
    assert "G" * 1500 in prompt
    assert "TAIL_PERSONALITY" not in prompt
    assert "TAIL_SPEECH" not in prompt
    assert "TAIL_GOAL" not in prompt
    assert "F" * 500 in prompt
    assert "FORBIDDEN_TAIL" in prompt


def _semantic_lines_with_extra(speaker: str, total_extra: int) -> list[dict[str, Any]]:
    base_len, remainder = divmod(total_extra, 4)
    lines = [{"speaker": speaker, "text": "y" * 2000} for _ in range(8)]
    for index in range(4):
        length = base_len + (1 if index < remainder else 0)
        lines.append({"speaker": speaker, "text": "y" * length})
    return lines


def _find_exact_semantic_extra(
    checker: OpenCodeCLISemanticChecker, request: GenerationRequest
) -> tuple[int, str]:
    extra = 4000
    speaker = request.participants[0]
    for _ in range(8):
        result = GenerationResult.from_dict(
            {
                "lines": _semantic_lines_with_extra(speaker, extra),
                "outcome": "positive",
                "tags": ["daily"],
            }
        )
        assert checker.check(request, result) is True
        prompt = checker.last_prompt
        diff = MAX_PROMPT_BYTES - len(prompt.encode("utf-8"))
        if diff == 0:
            return extra, prompt
        extra += diff
    raise AssertionError("exact semantic prompt length not reached")


def test_意味チェックプロンプトは24KiBちょうどを受理し1バイト超を拒否する(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pack = _main_pack()
    request = GenerationRequest.from_dict(_request_dict(), pack=pack)
    work_dir = tmp_path / "work"
    work_dir.mkdir()
    calls: list[str] = []

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        calls.append(args[-1])
        return json.dumps({"type": "text", "part": {"text": '{"ok": true}'}}) + "\n"

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    checker = OpenCodeCLISemanticChecker("fake-cli", "m", 20, work_dir, pack)
    extra, prompt = _find_exact_semantic_extra(checker, request)
    assert len(prompt.encode("utf-8")) == MAX_PROMPT_BYTES
    assert prompt == calls[-1]
    over_result = GenerationResult.from_dict(
        {
            "lines": _semantic_lines_with_extra(request.participants[0], extra + 1),
            "outcome": "positive",
            "tags": ["daily"],
        }
    )
    calls_before = len(calls)
    with pytest.raises(PromptTooLongError):
        checker.check(request, over_result)
    assert len(calls) == calls_before


def test_意味チェックプロンプト超過はPromptTooLongErrorでCLIを実行しない(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pack = _main_pack()
    request = enumerate_requests(pack, 42, 1)[0]
    lines = [{"speaker": request.participants[0], "text": "x" * 2000} for _ in range(50)]
    result = GenerationResult.from_dict({"lines": lines, "outcome": "positive", "tags": ["daily"]})
    work_dir = tmp_path / "work"
    work_dir.mkdir()
    calls: list[dict[str, Any]] = []

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        calls.append({"exe": exe, "args": args, "timeout": timeout, "cwd": cwd})
        return json.dumps({"type": "text", "part": {"text": '{"ok": true}'}}) + "\n"

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    checker = OpenCodeCLISemanticChecker("fake-cli", "m", 20, work_dir, pack)
    with pytest.raises(PromptTooLongError):
        checker.check(request, result)
    assert calls == []
    assert checker.last_prompt == ""
    assert issubclass(PromptTooLongError, GenerationError)


def test_意味チェックのPromptTooLongはtoo_longでfail_closed(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pack = _main_pack()
    requests = enumerate_requests(pack, 42, 1)
    run_dir = tmp_path / "run"
    store = ApprovalStore(run_dir, {requests[0].id}, pack)

    def responder(request: GenerationRequest, attempt: int) -> str:
        lines = [{"speaker": request.participants[0], "text": "x" * 2000} for _ in range(50)]
        return _response_json(request, lines=lines, outcome="tense", tags=["daily"])

    generator = _FakeGenerator(responder)
    work_dir = run_dir / "work"
    work_dir.mkdir(parents=True)
    calls: list[dict[str, Any]] = []

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        calls.append({"exe": exe, "args": args, "timeout": timeout, "cwd": cwd})
        return json.dumps({"type": "text", "part": {"text": '{"ok": true}'}}) + "\n"

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    checker = OpenCodeCLISemanticChecker("fake-cli", "m", 20, work_dir, pack)
    report, out_dir, _ = _run_pipeline(
        tmp_path,
        generator=generator,
        semantic_checker=checker,
        approval_sink=store,
        max_requests=1,
        retry=3,
        semantic_check=True,
    )
    assert out_dir == run_dir
    assert report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    assert len(generator.calls) == 1
    assert calls == []
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    semantic_lines = [line for line in log_lines if line["stage"] == "semantic"]
    assert len(semantic_lines) == 1
    assert semantic_lines[0]["request_id"] == requests[0].id
    assert semantic_lines[0]["reject_reason"] == "too_long"
    assert semantic_lines[0]["reject_reason"] in REJECT_REASONS
    assert semantic_lines[0]["outcome"] == "tense"
    assert json.loads((run_dir / "candidates.json").read_text(encoding="utf-8")) == []
    assert store.to_state()["items"] == []


def test_extract_text_eventsとrun_cliの境界(tmp_path: Path) -> None:
    part_event = json.dumps({"type": "text", "part": {"text": "part-text"}})
    text_event = json.dumps({"type": "text", "text": "event-text"})
    other_event = json.dumps({"type": "tool", "part": {"text": "ignored"}})
    combined = "\n".join([part_event, other_event, text_event])
    extracted = extract_text_events(combined)
    assert "part-text" in extracted
    assert "event-text" in extracted
    assert "ignored" not in extracted
    assert extract_text_events(part_event) == "part-text"
    assert extract_text_events(text_event) == "event-text"
    assert extract_text_events("plain stdout") == "plain stdout"

    print_code = "import sys; sys.stdout.reconfigure(encoding='utf-8'); print('こんにちは')"
    output = run_cli(sys.executable, ["-c", print_code], timeout=30, cwd=tmp_path)
    assert output.strip() == "こんにちは"
    _expect_generator_error(
        run_cli,
        sys.executable,
        ["-c", "import sys; sys.exit(3)"],
        timeout=30,
        cwd=tmp_path,
    )
    _expect_generator_error(
        run_cli,
        str(tmp_path / "missing-exe"),
        [],
        timeout=10,
        cwd=tmp_path,
    )
    with pytest.raises(GeneratorTimeoutError):
        run_cli(
            sys.executable,
            ["-c", "import time; time.sleep(5)"],
            timeout=0.2,
            cwd=tmp_path,
        )
    assert issubclass(GeneratorTimeoutError, GeneratorError)


def test_run_cliの既定envは許可リストのみ(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("API_KEY", "SECRET_KEY_VALUE_123")
    monkeypatch.setenv("GITHUB_TOKEN", "SECRET_TOKEN_VALUE_456")
    monkeypatch.setenv("UNRELATED_PARENT_VAR", "UNRELATED_VALUE_789")
    monkeypatch.setenv("SCENARIO_MODEL", "allowed-model")
    child_code = "import json, os; print(json.dumps(dict(os.environ), sort_keys=True))"
    output = run_cli(sys.executable, ["-c", child_code], timeout=30, cwd=tmp_path)
    child_env = json.loads(output)
    assert isinstance(child_env, dict)
    folded = {
        str(key).upper(): value for key, value in child_env.items() if not str(key).startswith("=")
    }
    assert "API_KEY" not in folded
    assert "GITHUB_TOKEN" not in folded
    assert "UNRELATED_PARENT_VAR" not in folded
    serialized = json.dumps(child_env)
    assert "SECRET_KEY_VALUE_123" not in serialized
    assert "SECRET_TOKEN_VALUE_456" not in serialized
    assert "UNRELATED_VALUE_789" not in serialized
    expected = build_child_env(dict(os.environ))
    assert "SCENARIO_MODEL" in expected
    assert folded.get("SCENARIO_MODEL") == "allowed-model"
    assert folded.get("PATH") == expected["PATH"]
    assert set(folded) <= {key.upper() for key in ENV_ALLOWLIST}


def test_run_cliの明示envはそのまま使われる(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("API_KEY", "SECRET_KEY_VALUE_123")
    monkeypatch.setenv("UNRELATED_PARENT_VAR", "UNRELATED_VALUE_789")
    monkeypatch.setenv("SCENARIO_MODEL", "parent-model")
    explicit_env = build_child_env(dict(os.environ))
    explicit_env["SCENARIO_MODEL"] = "explicit-model"
    child_code = "import json, os; print(json.dumps(dict(os.environ), sort_keys=True))"
    output = run_cli(sys.executable, ["-c", child_code], timeout=30, cwd=tmp_path, env=explicit_env)
    child_env = json.loads(output)
    folded = {
        str(key).upper(): value for key, value in child_env.items() if not str(key).startswith("=")
    }
    assert folded.get("SCENARIO_MODEL") == "explicit-model"
    assert "UNRELATED_PARENT_VAR" not in folded
    assert "API_KEY" not in folded
    assert "UNRELATED_VALUE_789" not in json.dumps(child_env)


def test_run_cliの明示envは許可リスト外キーもそのまま渡す(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("CUSTOM_FLAG", "visible")
    child_code = "import os; print(os.environ.get('CUSTOM_FLAG', 'MISSING'))"
    default_output = run_cli(sys.executable, ["-c", child_code], timeout=30, cwd=tmp_path)
    assert default_output.strip() == "MISSING"
    explicit_env = {
        "PATH": os.environ.get("PATH", ""),
        "SystemRoot": os.environ.get("SystemRoot", ""),
        "CUSTOM_FLAG": "visible",
    }
    explicit_output = run_cli(
        sys.executable,
        ["-c", child_code],
        timeout=30,
        cwd=tmp_path,
        env=explicit_env,
    )
    assert explicit_output.strip() == "visible"


def test_run_cliはドレインスレッド未完了の部分出力を成功扱いしない(tmp_path: Path) -> None:
    # 孫プロセスが stdout パイプを保持する境界事象を実 subprocess で再現する。
    # 固定 sleep で同期するのではなく、パイプ保持によりドレイン join がタイムアウトする状況を作る。
    child_code = (
        "import subprocess, sys\n"
        "subprocess.Popen(\n"
        "    [sys.executable, '-c', 'import time; time.sleep(6)'],\n"
        "    stdout=None,\n"
        "    stderr=subprocess.DEVNULL,\n"
        ")\n"
        "print('PARTIAL-SENTINEL', flush=True)\n"
    )
    env = {
        "PATH": os.environ.get("PATH", ""),
        "SystemRoot": os.environ.get("SystemRoot", ""),
    }
    started = time.monotonic()
    with pytest.raises(GeneratorError) as exc_info:
        run_cli(
            sys.executable,
            ["-c", child_code],
            timeout=30,
            cwd=tmp_path,
            env=env,
        )
    elapsed = time.monotonic() - started
    assert not isinstance(exc_info.value, GeneratorTimeoutError)
    assert "PARTIAL-SENTINEL" not in str(exc_info.value)
    assert elapsed < 15.0


def test_run_cliのstdoutは1MiBちょうどを受理する(tmp_path: Path) -> None:
    child_code = "import sys; sys.stdout.write('a' * (1024 * 1024))"
    output = run_cli(sys.executable, ["-c", child_code], timeout=30, cwd=tmp_path)
    assert len(output) == 1024 * 1024
    assert set(output) == {"a"}


@pytest.mark.parametrize(
    "child_code",
    [
        "import sys; sys.stdout.write('a' * (1024 * 1024 + 1))",
        "import sys\nchunk = 'a' * 4096\nwhile True:\n    sys.stdout.write(chunk)",
    ],
)
def test_run_cliのstdoutは1MiB超でGeneratorError(tmp_path: Path, child_code: str) -> None:
    started = time.monotonic()
    with pytest.raises(GeneratorError) as exc_info:
        run_cli(sys.executable, ["-c", child_code], timeout=30, cwd=tmp_path)
    elapsed = time.monotonic() - started
    assert not isinstance(exc_info.value, GeneratorTimeoutError)
    assert elapsed < 15.0
    assert "a" * 32 not in str(exc_info.value)


def test_実subprocessタイムアウトはpipelineでtimeout理由になる(tmp_path: Path) -> None:
    class _TimeoutViaRunCliGenerator:
        def __init__(self, work_dir: Path, cli_timeout: float) -> None:
            self._work_dir = work_dir
            self._cli_timeout = cli_timeout
            self.calls = 0

        def generate(
            self, request: GenerationRequest, prompt: str = "", *, attempt: int = 1
        ) -> str:
            self.calls += 1
            return run_cli(
                sys.executable,
                ["-c", "import time; time.sleep(5)"],
                timeout=self._cli_timeout,
                cwd=self._work_dir,
            )

    generator = _TimeoutViaRunCliGenerator(tmp_path, 0.2)
    report, run_dir, _ = _run_pipeline(tmp_path, generator=generator, max_requests=1, retry=1)
    assert report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    assert generator.calls == 1
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    generate_lines = [line for line in log_lines if line["stage"] == "generate"]
    assert len(generate_lines) == 1
    assert generate_lines[0]["attempt"] == 1
    assert generate_lines[0]["reject_reason"] == "timeout"
    assert generate_lines[0]["reject_reason"] in REJECT_REASONS
    assert json.loads((run_dir / "candidates.json").read_text(encoding="utf-8")) == []


def test_OpenCodeCLIGeneratorはGeneratorTimeoutErrorを伝播する(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pack = _main_pack()
    request = enumerate_requests(pack, 42, 1)[0]
    prompt = build_prompt(pack, request)
    work_dir = tmp_path / "run" / "work"
    work_dir.mkdir(parents=True)
    calls: list[dict[str, Any]] = []

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        calls.append({"exe": exe, "args": args, "timeout": timeout, "cwd": cwd})
        raise GeneratorTimeoutError("closed")

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    generator = OpenCodeCLIGenerator("fake-opencode", "", 10, work_dir)
    with pytest.raises(GeneratorTimeoutError):
        generator.generate(request, prompt, attempt=1)
    report, run_dir, _ = _run_pipeline(tmp_path, generator=generator, max_requests=1, retry=1)
    assert report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    assert len(calls) == 2
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    generate_lines = [line for line in log_lines if line["stage"] == "generate"]
    assert len(generate_lines) == 1
    assert generate_lines[0]["reject_reason"] == "timeout"


@pytest.mark.parametrize(
    ("exception", "expected_reason"),
    [
        pytest.param(GeneratorTimeoutError("plain failure"), "timeout", id="timeout-type"),
        pytest.param(
            GeneratorError("タイムアウト"), "llm_invalid_json", id="plain-error-timeout-word"
        ),
    ],
)
def test_timeout判定は例外型のみでメッセージを見ない(
    tmp_path: Path, exception: Exception, expected_reason: str
) -> None:
    def responder(request: GenerationRequest, attempt: int) -> str:
        raise exception

    report, run_dir, _ = _run_pipeline(
        tmp_path, generator=_FakeGenerator(responder), max_requests=1, retry=1
    )
    assert report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    generate_lines = [line for line in log_lines if line["stage"] == "generate"]
    assert len(generate_lines) == 1
    assert generate_lines[0]["reject_reason"] == expected_reason
    assert generate_lines[0]["reject_reason"] in REJECT_REASONS


def test_不正なCLI応答はllm_invalid_jsonとしてリトライされる(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    work_dir = tmp_path / "run" / "work"
    work_dir.mkdir(parents=True)
    calls: list[dict[str, Any]] = []

    def fake_run_cli(
        exe: str,
        args: list[str],
        *,
        timeout: float,
        cwd: Any = None,
        env: Any = None,
    ) -> str:
        calls.append({"exe": exe, "args": args, "timeout": timeout, "cwd": cwd})
        return json.dumps({"type": "text", "part": {"text": "not json at all"}}) + "\n"

    monkeypatch.setattr("scenario_engine.generation.llm_cli.run_cli", fake_run_cli)
    generator = OpenCodeCLIGenerator("fake-opencode", "", 10, work_dir)
    report, run_dir, _ = _run_pipeline(tmp_path, generator=generator, max_requests=1)
    assert report == GenerationReport(requests=1, accepted=0, rejected=1, pending=0)
    assert len(calls) == 3
    assert all(Path(call["cwd"]) == work_dir for call in calls)
    log_lines = _read_jsonl(run_dir / "log.jsonl")
    generate_lines = [line for line in log_lines if line["stage"] == "generate"]
    assert [line["reject_reason"] for line in generate_lines] == [
        "llm_invalid_json",
        "llm_invalid_json",
        "llm_invalid_json",
    ]
    assert [line["attempt"] for line in generate_lines] == [1, 2, 3]
    assert calls[0]["args"][0] == "run"


def test_build_promptは切り詰めと24KiB上限を守る() -> None:
    data = _main_pack_dict()
    data["cast"][0]["personality"] = "P" * 1500 + "TAIL_PERSONALITY"
    data["cast"][0]["speech"] = "S" * 1500 + "TAIL_SPEECH"
    data["cast"][0]["goal"] = "G" * 1500 + "TAIL_GOAL"
    data["cast"][0]["forbidden"] = "F" * 500 + "FORBIDDEN_TAIL"
    pack = GenerationPack.from_dict(data)
    request = GenerationRequest.from_dict(_request_dict(), pack=pack)
    prompt = build_prompt(pack, request)
    _assert_prompt_boundary(pack, request, prompt)
    assert "P" * 1500 in prompt
    assert "S" * 1500 in prompt
    assert "G" * 1500 in prompt
    assert "TAIL_PERSONALITY" not in prompt
    assert "TAIL_SPEECH" not in prompt
    assert "TAIL_GOAL" not in prompt
    assert "FORBIDDEN_TAIL" in prompt
    assert "F" * 500 in prompt

    large = _main_pack_dict()
    for member in large["cast"][:2]:
        member["personality"] = "あ" * 1500
        member["speech"] = "あ" * 1500
        member["goal"] = "あ" * 1500
        member["forbidden"] = "x"
    large_pack = GenerationPack.from_dict(large)
    large_request = GenerationRequest.from_dict(_request_dict(), pack=large_pack)
    _expect_generation_error(build_prompt, large_pack, large_request)


_PROMPT_FILLER_FIELDS = ("personality", "speech", "goal", "forbidden", "role")


def _build_prompt_with_padding(ascii_len: int, filler_len: int) -> str:
    data = _main_pack_dict()
    data["cast"][0]["forbidden"] = "x" * ascii_len
    for member_key in _PROMPT_FILLER_FIELDS:
        data["cast"][1][member_key] = "あ" * filler_len
    pack = GenerationPack.from_dict(data)
    request = GenerationRequest.from_dict(_request_dict(), pack=pack)
    return build_prompt(pack, request)


def _exact_build_prompt(target_bytes: int) -> tuple[str, int, int]:
    low = 1
    high = 1500
    while low < high:
        mid = (low + high + 1) // 2
        size = len(_build_prompt_with_padding(1, mid).encode("utf-8"))
        if size <= target_bytes:
            low = mid
        else:
            high = mid - 1
    filler_len = low
    base_size = len(_build_prompt_with_padding(1, filler_len).encode("utf-8"))
    ascii_len = 1 + (target_bytes - base_size)
    if ascii_len > 2000:
        raise AssertionError("exact prompt padding exceeds field limit")
    prompt = _build_prompt_with_padding(ascii_len, filler_len)
    return prompt, ascii_len, filler_len


def test_build_promptは24KiBちょうどを受理し1バイト超を拒否する() -> None:
    prompt, ascii_len, filler_len = _exact_build_prompt(MAX_PROMPT_BYTES)
    assert len(prompt.encode("utf-8")) == MAX_PROMPT_BYTES
    assert "«INSTRUCTION»" in prompt
    assert "«DATA»" in prompt
    assert ascii_len < 2000
    over_data = _main_pack_dict()
    over_data["cast"][0]["forbidden"] = "x" * (ascii_len + 1)
    for member_key in _PROMPT_FILLER_FIELDS:
        over_data["cast"][1][member_key] = "あ" * filler_len
    over_pack = GenerationPack.from_dict(over_data)
    over_request = GenerationRequest.from_dict(_request_dict(), pack=over_pack)
    with pytest.raises(PromptTooLongError):
        build_prompt(over_pack, over_request)


def test_例外メッセージは秘密sentinelを含まない(tmp_path: Path) -> None:
    secret = "SECRET_SENTINEL_9f8e7d"
    abs_path = "C:\\Users\\very-secret-path\\token.txt"
    pack = _main_pack()
    _assert_error_hides(GenerationPack.from_dict, (secret, abs_path), _pack_with_cooldown(secret))
    bad_abs = _main_pack_dict()
    bad_abs["extra_key"] = abs_path
    _assert_error_hides(GenerationPack.from_dict, (secret, abs_path), bad_abs)
    bad_member = _main_pack_dict()
    bad_member["cast"][0]["name"] = abs_path + "x" * 100
    _assert_error_hides(GenerationPack.from_dict, (secret, abs_path), bad_member)
    _assert_error_hides(
        GenerationRequest.from_dict,
        (secret, abs_path),
        _request_dict(place=secret),
        pack=pack,
    )
    _assert_error_hides(
        GenerationResult.from_dict, (secret, abs_path), _result_dict(outcome=secret)
    )
    bad_effect = {
        "positive": {"affection": secret},
        "neutral": {},
        "tense": {},
    }
    _assert_error_hides(
        PackEffectTable.from_dict,
        (secret, abs_path),
        bad_effect,
        axes={"affection", "trust"},
    )

    effects_path = _write_json(tmp_path / "effects.json", _main_effect_dict())
    _assert_cli_invalid_pack_hides(
        tmp_path, effects_path, _pack_with_cooldown(secret), "secret-cooldown", secret, abs_path
    )
    _assert_cli_invalid_pack_hides(
        tmp_path, effects_path, bad_abs, "secret-unknown-key", secret, abs_path
    )


def _assert_cli_invalid_pack_hides(
    tmp_path: Path,
    effects_path: Path,
    pack_payload: dict[str, Any],
    run_id: str,
    secret: str,
    abs_path: str,
) -> None:
    bad_pack = _write_json(tmp_path / f"bad-{run_id}.json", pack_payload)
    result = _run_cli(
        _generate_args(
            bad_pack,
            effects_path,
            seed=42,
            max_requests=1,
            run_id=run_id,
        ),
        cwd=tmp_path,
    )
    assert result.returncode == 1
    assert secret not in result.stderr
    assert secret not in result.stdout
    assert abs_path not in result.stderr
    assert abs_path not in result.stdout


_FORBIDDEN_ROOTS = frozenset({"world", "selection", "story"})


def _forbidden_import_target(module: str | None, level: int, alias: str | None) -> bool:
    if module:
        parts = module.split(".")
        if parts[0] == "scenario_engine" and len(parts) >= 2 and parts[1] in _FORBIDDEN_ROOTS:
            return True
        if level > 0 and parts[0] in _FORBIDDEN_ROOTS:
            return True
        if module == "scenario_engine" and alias in _FORBIDDEN_ROOTS:
            return True
    if module is None and level > 0 and alias in _FORBIDDEN_ROOTS:
        return True
    return False


def _assert_no_forbidden_imports(files: list[Path]) -> None:
    for path in files:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    assert not _forbidden_import_target(alias.name, 0, None), (
                        f"{path.name}: {alias.name}"
                    )
            elif isinstance(node, ast.ImportFrom):
                for alias in node.names:
                    assert not _forbidden_import_target(node.module, node.level, alias.name), (
                        f"{path.name}: {node.module} {alias.name}"
                    )


def _assert_safe_calls(files: list[Path]) -> None:
    for path in files:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            func = node.func
            if isinstance(func, ast.Name):
                assert func.id not in {"eval", "exec", "__import__"}, f"{path.name}: {func.id}"
            if isinstance(func, ast.Attribute):
                owner = func.value
                if isinstance(owner, ast.Name):
                    if owner.id in {"os", "posix", "nt"}:
                        assert func.attr not in {"system", "popen"}, (
                            f"{path.name}: {owner.id}.{func.attr}"
                        )
                    if owner.id == "subprocess":
                        assert func.attr not in {"getoutput", "getstatusoutput"}, (
                            f"{path.name}: {func.attr}"
                        )
                    if owner.id == "builtins":
                        assert func.attr not in {"eval", "exec"}, (
                            f"{path.name}: builtins.{func.attr}"
                        )
            for keyword in node.keywords:
                if keyword.arg == "shell":
                    assert (
                        isinstance(keyword.value, ast.Constant) and keyword.value.value is False
                    ), f"{path.name}: shell must be False"


def test_層はworldとselectionとstoryをimportしない() -> None:
    generation_dir = REPO / "src" / "scenario_engine" / "generation"
    files = sorted(generation_dir.rglob("*.py"))
    assert files
    assert {path.name for path in files} >= {
        "__init__.py",
        "approval.py",
        "llm_cli.py",
        "models.py",
        "pipeline.py",
    }
    _assert_no_forbidden_imports(files)
    _assert_safe_calls(files)


def test_AST検査の検知力() -> None:
    forbidden = ast.parse(
        "from scenario_engine.world import actors\nimport scenario_engine.story\n"
    )
    assert _forbidden_import_target("scenario_engine.world", 0, "actors") is True
    assert _forbidden_import_target("scenario_engine.story", 0, None) is True
    assert _forbidden_import_target("scenario_engine", 0, "selection") is True
    assert _forbidden_import_target("world", 2, "actors") is True
    assert _forbidden_import_target("scenario_engine.pool", 0, "candidate") is False
    assert _forbidden_import_target(None, 1, "models") is False
    names = [node.module for node in ast.walk(forbidden) if isinstance(node, ast.ImportFrom)]
    assert names == ["scenario_engine.world"]


@contextlib.contextmanager
def _fake_generation_http_server(
    responder: Callable[[dict[str, Any]], tuple[int, bytes]],
) -> Iterator[tuple[str, list[dict[str, Any]]]]:
    requests: list[dict[str, Any]] = []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_POST(self) -> None:  # noqa: N802
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            try:
                body: Any = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                body = raw.decode("utf-8", "replace")
            request: dict[str, Any] = {
                "method": self.command,
                "path": self.path,
                "authorization": self.headers.get("Authorization"),
                "content_type": self.headers.get("Content-Type"),
                "body": body,
            }
            requests.append(request)
            status, payload = responder(request)
            try:
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            except OSError:
                return

        def log_message(self, format: str, *args: Any) -> None:
            return

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        port = int(server.server_address[1])
        yield f"http://127.0.0.1:{port}/v1", requests
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
        assert not thread.is_alive()


def _generator_chat_response(content: str) -> tuple[int, bytes]:
    payload = {"choices": [{"message": {"content": content}}]}
    return 200, json.dumps(payload, ensure_ascii=False).encode("utf-8")


def _unused_generation_llm_base_url() -> str:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        port = int(sock.getsockname()[1])
    return f"http://127.0.0.1:{port}/v1"


def test_OpenAICompatibleGeneratorは正常応答で文字列を返し認証ヘッダを守る() -> None:
    """正常な choices[0].message.content を返し、リクエスト形式と認証を守る。"""
    request = cast(GenerationRequest, object())
    response: dict[str, Any] = {}

    def responder(req: dict[str, Any]) -> tuple[int, bytes]:
        return int(response["status"]), bytes(response["payload"])

    response["status"] = 200
    response["payload"] = _generator_chat_response("生成テキスト")[1]
    with _fake_generation_http_server(responder) as (base_url, requests):
        generator = OpenAICompatibleGenerator(
            base_url,
            "test-model",
            5.0,
            api_key="sk-secret-generator",
        )
        result = generator.generate(request, "プロンプト本文", attempt=1)
        assert result == "生成テキスト"

        sent = requests[-1]
        assert sent["method"] == "POST"
        assert sent["path"] == "/v1/chat/completions"
        assert sent["authorization"] == "Bearer sk-secret-generator"
        assert "application/json" in str(sent["content_type"]).lower()
        body = sent["body"]
        assert body["model"] == "test-model"
        assert body["messages"][-1]["role"] == "user"
        assert body["messages"][-1]["content"] == "プロンプト本文"

        no_key = OpenAICompatibleGenerator(base_url, "test-model", 5.0)
        assert no_key.generate(request, "プロンプト本文", attempt=1) == "生成テキスト"
        assert requests[-1]["authorization"] is None


def test_OpenAICompatibleGeneratorはHTTP500と不正JSONと巨大応答をGeneratorErrorにする() -> None:
    """HTTP500・不正 JSON・256KiB 超は GeneratorError で、例外に API キーを出さない。"""
    request = cast(GenerationRequest, object())
    secret_key = "sk-secret-generator-error"
    response: dict[str, Any] = {}

    def responder(req: dict[str, Any]) -> tuple[int, bytes]:
        return int(response["status"]), bytes(response["payload"])

    oversize_payload = b'{"choices":[]}' + b" " * (256 * 1024)
    assert len(oversize_payload) > 256 * 1024
    cases: list[tuple[str, int, bytes]] = [
        ("http_500", 500, b'{"error":"boom"}'),
        ("invalid_json", 200, b"not-json{"),
        ("oversize", 200, oversize_payload),
    ]
    with _fake_generation_http_server(responder) as (base_url, _requests):
        generator = OpenAICompatibleGenerator(
            base_url,
            "test-model",
            5.0,
            api_key=secret_key,
        )
        for label, status, payload in cases:
            response["status"] = status
            response["payload"] = payload
            with pytest.raises(GeneratorError) as exc_info:
                generator.generate(request, "プロンプト本文", attempt=1)
            assert not isinstance(exc_info.value, GeneratorTimeoutError), label
            assert secret_key not in str(exc_info.value), label

    refused = OpenAICompatibleGenerator(
        _unused_generation_llm_base_url(),
        "test-model",
        1.0,
        api_key=secret_key,
    )
    with pytest.raises(GeneratorError) as refused_exc:
        refused.generate(request, "プロンプト本文", attempt=1)
    assert secret_key not in str(refused_exc.value)


def test_OpenAICompatibleGeneratorはタイムアウトでGeneratorTimeoutErrorを送出する() -> None:
    """時間内に応答が無い場合 GeneratorTimeoutError とし、例外に API キーを出さない。"""
    request = cast(GenerationRequest, object())
    secret_key = "sk-secret-generator-timeout"

    def slow_responder(req: dict[str, Any]) -> tuple[int, bytes]:
        time.sleep(0.6)
        return _generator_chat_response("遅延テキスト")

    with _fake_generation_http_server(slow_responder) as (base_url, _requests):
        generator = OpenAICompatibleGenerator(
            base_url,
            "test-model",
            0.2,
            api_key=secret_key,
        )
        with pytest.raises(GeneratorTimeoutError) as exc_info:
            generator.generate(request, "プロンプト本文", attempt=1)
        assert secret_key not in str(exc_info.value)

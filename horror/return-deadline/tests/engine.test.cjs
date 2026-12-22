"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const REGISTRY = require("../src/games/registry.js");
const GAME_IDS = ["return-deadline", "closing-time", "spin-cycle", "caretaker"];
for (const gameId of GAME_IDS) {
  for (const language of ["ja", "en"]) {
    require(`../src/games/${gameId}.${language}.js`);
  }
}
const PACKS = globalThis.RETURN_DEADLINE_GAME_PACKS;
const CONTENT = PACKS["return-deadline"].ja;
const engine = require("../src/engine.js");

const ctx = { content: CONTENT };
const clone = (value) => JSON.parse(JSON.stringify(value));

const STATE_KEYS = [
  "version",
  "seed",
  "night",
  "clock",
  "turn",
  "scene",
  "flags",
  "items",
  "corrosion",
  "tapePos",
  "log",
  "workDone",
  "loop",
].sort();

const FLAG_KEYS = [
  "f_tape",
  "f_diary",
  "f_cam",
  "f_slips",
  "f_member",
  "f_receipt",
  "f_phone",
  "f_pin",
  "f_shelf",
  "f_box",
  "f_burn",
  "f_exit",
  "f_hide",
  "f_gave_midori",
  "f_manager_given",
  "f_mirror_name",
  "f_sister_returned",
  "f_clockout",
].sort();

function makeState(overrides = {}) {
  const state = engine.createNewGame(ctx, overrides.seed ?? 1);
  for (const key of ["night", "clock", "turn", "scene", "corrosion", "tapePos", "loop", "log", "workDone"]) {
    if (overrides[key] !== undefined) state[key] = clone(overrides[key]);
  }
  if (overrides.flags) state.flags = { ...state.flags, ...overrides.flags };
  if (overrides.items) state.items = [...overrides.items];
  return state;
}

function assertRejected(result, input, expectedError) {
  assert.equal(result.ok, false);
  if (expectedError !== undefined) assert.equal(result.error, expectedError);
  assert.deepEqual(result.state, input);
}

test("createNewGame は v1 の初期状態形状と18フラグを返す", () => {
  const state = engine.createNewGame(ctx, 1);
  assert.deepEqual(Object.keys(state).sort(), STATE_KEYS);
  assert.equal(state.version, 1);
  assert.equal(state.seed, 1);
  assert.equal(state.night, 1);
  assert.equal(state.clock, 1380);
  assert.equal(state.turn, 0);
  assert.equal(state.scene, "parking");
  assert.deepEqual(Object.keys(state.flags).sort(), FLAG_KEYS);
  for (const key of ["f_tape", "f_diary", "f_cam", "f_slips"]) {
    assert.equal(state.flags[key], 0);
  }
  for (const key of FLAG_KEYS.filter((name) => !["f_tape", "f_diary", "f_cam", "f_slips"].includes(name))) {
    assert.equal(state.flags[key], false);
  }
  assert.deepEqual(state.items, []);
  assert.equal(state.corrosion, 0);
  assert.equal(state.tapePos, 0);
  assert.deepEqual(state.workDone, []);
  assert.equal(state.loop, 1);
  assert.deepEqual(state.log, []);
});

test("createNewGame は seed を反映し呼び出しごとに独立した状態を返す", () => {
  const first = engine.createNewGame(ctx, 4);
  const second = engine.createNewGame(ctx, 4);
  const otherSeed = engine.createNewGame(ctx, 5);
  assert.equal(first.seed, 4);
  assert.equal(otherSeed.seed, 5);
  assert.deepEqual(first, second);
  first.flags.f_box = true;
  first.items.push("テープ#0");
  assert.equal(second.flags.f_box, false);
  assert.deepEqual(second.items, []);
});

test("moveTo は接続表の辺だけを許可し 時刻とターンを消費せず入力を破壊しない", () => {
  const validEdges = [
    ["parking", "entrance"],
    ["parking", "incinerator"],
    ["entrance", "parking"],
    ["entrance", "sales"],
    ["sales", "entrance"],
    ["sales", "register"],
    ["sales", "booth"],
    ["sales", "toilet"],
    ["register", "sales"],
    ["register", "backroom"],
    ["booth", "sales"],
    ["backroom", "register"],
    ["backroom", "basement"],
    ["backroom", "managerRoom"],
    ["basement", "backroom"],
    ["managerRoom", "backroom"],
    ["toilet", "sales"],
    ["incinerator", "parking"],
  ];
  for (const [from, to] of validEdges) {
    const state = makeState({ scene: from });
    const snapshot = JSON.stringify(state);
    const result = engine.moveTo(ctx, state, to);
    assert.equal(result.ok, true, `${from}->${to}`);
    assert.equal(result.state.scene, to);
    assert.equal(result.state.clock, state.clock);
    assert.equal(result.state.turn, state.turn);
    assert.equal(JSON.stringify(state), snapshot, "moveTo は入力を破壊しない");
  }
});

test("moveTo は未接続辺と未知シーンを ok:false で拒否し state を変えない", () => {
  const state = makeState({ scene: "parking" });
  for (const [from, to, error] of [
    ["parking", "sales", "not-connected"],
    ["sales", "parking", "not-connected"],
    ["booth", "register", "not-connected"],
    ["parking", "nowhere", "not-connected"],
  ]) {
    const input = makeState({ scene: from });
    const snapshot = JSON.stringify(input);
    const result = engine.moveTo(ctx, input, to);
    assert.equal(result.ok, false, `${from}->${to}`);
    assert.equal(result.error, error);
    assert.deepEqual(result.state, input);
    assert.equal(JSON.stringify(input), snapshot);
  }
  const badSource = makeState({ scene: "nowhere" });
  const rejected = engine.moveTo(ctx, badSource, "entrance");
  assert.equal(rejected.ok, false);
  assert.equal(rejected.state.scene, "nowhere");
  assert.equal(state.scene, "parking");
});

test("performAction の consume 行動は clock+10・turn+1 し 非consume は変えない", () => {
  const noticeState = makeState({ scene: "entrance" });
  const noticeSnapshot = JSON.stringify(noticeState);
  const notice = engine.performAction(ctx, noticeState, "read_notice");
  assert.equal(notice.ok, true);
  assert.equal(notice.state.clock, 1380);
  assert.equal(notice.state.turn, 0);
  assert.equal(notice.state.scene, "entrance");
  assert.equal(JSON.stringify(noticeState), noticeSnapshot);
  assert.equal(notice.event.type, "action");
  assert.equal(notice.event.actionId, "read_notice");
  assert.equal(notice.event.consumed, 0);

  const workState = makeState({ scene: "entrance" });
  const workSnapshot = JSON.stringify(workState);
  const work = engine.performAction(ctx, workState, "work_returns");
  assert.equal(work.ok, true);
  assert.equal(work.state.clock, 1390);
  assert.equal(work.state.turn, 1);
  assert.equal(work.event.consumed, 10);
  assert.equal(JSON.stringify(workState), workSnapshot);
  assert.equal(work.event.actionId, "work_returns");
  assert.equal(work.event.type, "action");
});

test("performAction は requires 不成立を ok:false で拒否し state を変えない", () => {
  const early = makeState({ scene: "sales", clock: 1439 });
  const earlySnapshot = JSON.stringify(early);
  const shelf = engine.performAction(ctx, early, "shelf_search");
  assertRejected(shelf, early, "requires");
  assert.equal(JSON.stringify(early), earlySnapshot);

  const noSafe = makeState({ scene: "register" });
  const safe = engine.performAction(ctx, noSafe, "open_safe");
  assertRejected(safe, noSafe, "requires");

  const noTape = makeState({ scene: "sales" });
  const give = engine.performAction(ctx, noTape, "give_tape_midori");
  assertRejected(give, noTape, "requires");
});

test("performAction の探索解禁は 0:00 前後 1439/1440 で切り替わる", () => {
  const before = makeState({ scene: "sales", clock: 1439, turn: 5 });
  const beforeShelf = engine.performAction(ctx, before, "shelf_search");
  assertRejected(beforeShelf, before, "requires");
  const beforeCamera = engine.performAction(
    ctx,
    makeState({ scene: "backroom", clock: 1439, turn: 5 }),
    "watch_camera",
  );
  assert.equal(beforeCamera.ok, false);
  assert.equal(beforeCamera.error, "requires");

  const after = makeState({ scene: "sales", clock: 1440, turn: 5 });
  const afterShelf = engine.performAction(ctx, after, "shelf_search");
  assert.equal(afterShelf.ok, true);
  assert.equal(afterShelf.state.flags.f_shelf, true);
  assert.equal(afterShelf.state.clock, 1440);
  assert.equal(afterShelf.state.turn, 5);
});

test("performAction は oneTime 行動を一度だけ消費し 再実行を one-time で拒否する", () => {
  const state = makeState({ scene: "entrance" });
  const first = engine.performAction(ctx, state, "work_returns");
  assert.equal(first.ok, true);
  assert.deepEqual(first.state.workDone, ["returns"]);
  const second = engine.performAction(ctx, first.state, "work_returns");
  assert.equal(second.ok, false);
  assert.equal(second.error, "one-time");
  assert.equal(second.state.clock, first.state.clock);
  assert.equal(second.state.turn, first.state.turn);
  assert.deepEqual(second.state.workDone, ["returns"]);

  const repeatable = makeState({ scene: "sales" });
  const pop1 = engine.performAction(ctx, repeatable, "read_pop");
  const pop2 = engine.performAction(ctx, pop1.state, "read_pop");
  assert.equal(pop1.ok, true);
  assert.equal(pop2.ok, true);
});

test("performAction は workDone と所持品を更新する", () => {
  const state = makeState({ scene: "entrance" });
  const result = engine.performAction(ctx, state, "work_returns");
  assert.equal(result.ok, true);
  assert.deepEqual(result.state.workDone, ["returns"]);
  assert.ok(result.state.items.includes("テープ#0"));
  assert.deepEqual(result.state.log.at(-1).action, "work_returns");

  const registerState = makeState({ scene: "register", workDone: ["register"] });
  const safe = engine.performAction(ctx, registerState, "open_safe");
  assert.equal(safe.ok, true);
  assert.ok(safe.state.items.includes("店長室鍵"));
  assert.ok(safe.state.workDone.includes("register"));
});

test("performAction は flags 効果(addFlags/setFlags)を適用する", () => {
  const slipState = makeState({ scene: "sales" });
  const slip = engine.performAction(ctx, slipState, "slip_sales_a");
  assert.equal(slip.ok, true);
  assert.equal(slip.state.flags.f_slips, 1);
  assert.equal(slip.state.clock, slipState.clock);
  assert.equal(slip.state.turn, slipState.turn);

  const exitState = makeState({ scene: "entrance" });
  const exit = engine.performAction(ctx, exitState, "exit_emergency");
  assert.equal(exit.ok, true);
  assert.equal(exit.state.flags.f_exit, true);
  assert.equal(exit.state.flags.f_slips, 0);
});

test("performAction は items 効果(addItems/removeItems)を適用する", () => {
  const find = engine.performAction(
    ctx,
    makeState({ scene: "basement", flags: { f_box: true } }),
    "find_sister_tape",
  );
  assert.equal(find.ok, true);
  assert.ok(find.state.items.includes("姉のテープ"));

  const give = engine.performAction(
    ctx,
    makeState({ scene: "sales", items: ["テープ#0"] }),
    "give_tape_midori",
  );
  assert.equal(give.ok, true);
  assert.equal(give.state.flags.f_gave_midori, true);
  assert.equal(give.state.items.includes("テープ#0"), false);
});

test("performAction は corrosion 効果を 0..5 にクランプする", () => {
  for (const [before, after] of [[0, 0], [1, 0], [5, 4]]) {
    const result = engine.performAction(
      ctx,
      makeState({ scene: "register", corrosion: before }),
      "radio",
    );
    assert.equal(result.ok, true);
    assert.equal(result.state.corrosion, after, `radio ${before}`);
  }
  const darkLow = engine.performAction(
    ctx,
    makeState({ scene: "sales", clock: 1440, corrosion: 0 }),
    "lights_out",
  );
  assert.equal(darkLow.ok, true);
  assert.equal(darkLow.state.corrosion, 1);
  const darkHigh = engine.performAction(
    ctx,
    makeState({ scene: "sales", clock: 1440, corrosion: 5 }),
    "lights_out",
  );
  assert.equal(darkHigh.ok, true);
  assert.equal(darkHigh.state.corrosion, 5);
});

test("performAction は move 系 action で goto 先へ移動し requires を守る", () => {
  const move = engine.performAction(ctx, makeState({ scene: "entrance" }), "move_entrance_sales");
  assert.equal(move.ok, true);
  assert.equal(move.state.scene, "sales");
  assert.equal(move.state.clock, 1380);
  assert.equal(move.state.turn, 0);
  assert.equal(move.event.goto, "sales");

  const locked = makeState({ scene: "backroom" });
  const denied = engine.performAction(ctx, locked, "move_backroom_basement");
  assertRejected(denied, locked, "requires");
  const unlocked = makeState({ scene: "backroom", flags: { f_pin: true } });
  const allowed = engine.performAction(ctx, unlocked, "move_backroom_basement");
  assert.equal(allowed.ok, true);
  assert.equal(allowed.state.scene, "basement");
});

test("performAction は未知の action を ok:false で拒否し入力を破壊しない", () => {
  const state = makeState({ scene: "parking" });
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(ctx, state, "no_such_action");
  assert.equal(result.ok, false);
  assert.equal(result.error, "unknown-action");
  assert.equal(JSON.stringify(state), snapshot);
  assert.deepEqual(result.state, state);
});

test("isNightOver と performAction は turn34・clock1724 の境界でナイト終了を通知する", () => {
  assert.equal(engine.isNightOver(makeState({ clock: 1500, turn: 32 })), false);
  assert.equal(engine.isNightOver(makeState({ clock: 1500, turn: 34 })), true);
  assert.equal(engine.isNightOver(makeState({ clock: 1723, turn: 10 })), false);
  assert.equal(engine.isNightOver(makeState({ clock: 1724, turn: 10 })), true);

  const turn32 = makeState({ scene: "backroom", clock: 1500, turn: 32 });
  const at33 = engine.performAction(ctx, turn32, "watch_camera");
  assert.equal(at33.ok, true);
  assert.equal(at33.state.turn, 33);
  assert.equal(at33.event.nightEnd, false);
  const at34 = engine.performAction(ctx, makeState({ scene: "backroom", clock: 1500, turn: 33 }), "watch_camera");
  assert.equal(at34.ok, true);
  assert.equal(at34.state.turn, 34);
  assert.equal(at34.event.nightEnd, true);
  assert.equal(at34.event.nightEndReason, "turn");
  assert.equal(engine.isNightOver(at34.state), true);

  const clock1723 = engine.performAction(
    ctx,
    makeState({ scene: "backroom", clock: 1713, turn: 10 }),
    "watch_camera",
  );
  assert.equal(clock1723.state.clock, 1723);
  assert.equal(clock1723.event.nightEnd, false);
  const clock1724 = engine.performAction(
    ctx,
    makeState({ scene: "backroom", clock: 1714, turn: 10 }),
    "watch_camera",
  );
  assert.equal(clock1724.state.clock, 1724);
  assert.equal(clock1724.event.nightEnd, true);
  assert.equal(clock1724.event.nightEndReason, "clock");
});

function assertEnding(result, expectedId, input) {
  assert.equal(result.ending.id, expectedId);
  assert.equal(result.ending.title, CONTENT.endings[expectedId].title);
  assert.equal(result.ending.hint, CONTENT.endings[expectedId].hint);
  assert.deepEqual(result.ending.text, CONTENT.endings[expectedId].text);
  assert.equal(result.state.log.at(-1).ending, expectedId);
  if (input) assert.notEqual(result.state, input);
}

test("resolveNightEnding は決定表8行の各IDへ解決し END本文とヒントを返す", () => {
  const cases = [
    ["A", () => makeState()],
    ["B", () => makeState({ flags: { f_hide: true } })],
    ["C", () => makeState({ flags: { f_tape: 3 } })],
    ["D", () => makeState({ flags: { f_sister_returned: true } })],
    ["E", () => makeState({ flags: { f_gave_midori: true } })],
    ["F", () => makeState({ flags: { f_manager_given: true } })],
    ["G", () => makeState({ flags: { f_mirror_name: true, f_tape: 2 } })],
    ["H", () => makeState({ loop: 3, flags: { f_shelf: true, f_slips: 7 } })],
  ];
  for (const [id, make] of cases) {
    const input = make();
    const snapshot = JSON.stringify(input);
    const result = engine.resolveNightEnding(ctx, input);
    assertEnding(result, id, input);
    assert.equal(JSON.stringify(input), snapshot, `${id}: 入力を破壊しない`);
  }
});

test("resolveNightEnding は H>G>E>D>F>C>B>A の優先順位で選ぶ", () => {
  const allFlags = {
    f_tape: 3,
    f_diary: 1,
    f_cam: 2,
    f_slips: 7,
    f_member: true,
    f_receipt: true,
    f_phone: true,
    f_pin: true,
    f_shelf: true,
    f_box: true,
    f_burn: true,
    f_exit: true,
    f_hide: true,
    f_gave_midori: true,
    f_manager_given: true,
    f_mirror_name: true,
    f_sister_returned: true,
    f_clockout: true,
  };
  const withoutHigher = (keys) => {
    const flags = { ...allFlags };
    for (const key of keys) flags[key] = key === "f_tape" ? 2 : key === "f_slips" ? 6 : false;
    return flags;
  };
  const priorityCases = [
    ["H", { loop: 3, corrosion: 5, flags: allFlags }],
    ["G", { loop: 3, corrosion: 5, flags: { ...allFlags, f_shelf: false } }],
    ["E", { corrosion: 5, flags: { ...allFlags, f_shelf: false, f_mirror_name: false } }],
    [
      "D",
      {
        corrosion: 5,
        flags: { ...allFlags, f_shelf: false, f_mirror_name: false, f_gave_midori: false },
      },
    ],
    [
      "F",
      {
        corrosion: 5,
        flags: {
          ...allFlags,
          f_shelf: false,
          f_mirror_name: false,
          f_gave_midori: false,
          f_sister_returned: false,
        },
      },
    ],
    [
      "C",
      {
        corrosion: 5,
        flags: {
          ...allFlags,
          f_shelf: false,
          f_mirror_name: false,
          f_gave_midori: false,
          f_sister_returned: false,
          f_manager_given: false,
        },
      },
    ],
    [
      "B",
      {
        corrosion: 0,
        flags: {
          ...withoutHigher([
            "f_shelf",
            "f_mirror_name",
            "f_gave_midori",
            "f_sister_returned",
            "f_manager_given",
            "f_tape",
          ]),
          f_hide: true,
        },
      },
    ],
    ["A", { flags: {} }],
  ];
  for (const [expected, overrides] of priorityCases) {
    const input = makeState(overrides);
    const result = engine.resolveNightEnding(ctx, input);
    assert.equal(result.ending.id, expected);
  }
});

test("resolveNightEnding の H 境界は f_slips 6/7 と loop 2/3 で切り替わる", () => {
  const h = (slips, loop) =>
    engine.resolveNightEnding(
      ctx,
      makeState({ loop, flags: { f_shelf: true, f_slips: slips } }),
    ).ending.id;
  assert.equal(h(7, 3), "H");
  assert.equal(h(6, 3), "A");
  assert.equal(h(7, 2), "A");
});

test("resolveNightEnding の G と C は f_tape 1/2/3 境界で切り替わる", () => {
  const withMirror = (tape) =>
    engine.resolveNightEnding(
      ctx,
      makeState({ flags: { f_mirror_name: true, f_tape: tape } }),
    ).ending.id;
  const withoutMirror = (tape) =>
    engine.resolveNightEnding(ctx, makeState({ flags: { f_tape: tape } })).ending.id;
  assert.equal(withMirror(1), "A");
  assert.equal(withMirror(2), "G");
  assert.equal(withMirror(3), "G");
  assert.equal(withoutMirror(2), "A");
  assert.equal(withoutMirror(3), "C");
});

test("resolveNightEnding の C は corrosion 4/5 境界で切り替わる", () => {
  const idAt = (corrosion) =>
    engine.resolveNightEnding(ctx, makeState({ corrosion })).ending.id;
  assert.equal(idAt(4), "A");
  assert.equal(idAt(5), "C");
});

test("P1 VHSカウンタは誤答ヒントを返し fastForward/rewind で値を移動する", () => {
  const wrong = engine.performAction(ctx, makeState({ scene: "booth", items: ["テープ#0"] }), "play_tape");
  assert.equal(wrong.ok, true);
  assert.equal(wrong.event.puzzle.kind, "tape");
  assert.equal(wrong.event.puzzle.ok, false);
  assert.equal(wrong.event.puzzle.target, 1063);
  assert.equal(wrong.event.puzzle.hint, "forward");
  assert.equal(wrong.state.clock, 1390);
  assert.equal(wrong.state.turn, 1);

  const forward = engine.performAction(
    ctx,
    makeState({ scene: "booth", items: ["テープ#0"] }),
    "play_tape",
    { op: "fastForward" },
  );
  assert.equal(forward.ok, true);
  assert.equal(forward.event.puzzle.op, "ff");
  assert.equal(forward.state.tapePos, 1);

  const rewind = engine.performAction(
    ctx,
    makeState({ scene: "booth", items: ["テープ#0"], tapePos: 5 }),
    "play_tape",
    { op: "rewind" },
  );
  assert.equal(rewind.ok, true);
  assert.equal(rewind.event.puzzle.op, "rew");
  assert.equal(rewind.state.tapePos, 4);

  const clamp = engine.performAction(
    ctx,
    makeState({ scene: "booth", items: ["テープ#0"], tapePos: 0 }),
    "play_tape",
    { op: "rewind" },
  );
  assert.equal(clamp.state.tapePos, 0);

  const tooFar = engine.performAction(
    ctx,
    makeState({ scene: "booth", items: ["テープ#0"] }),
    "play_tape",
    { value: 1234 },
  );
  assert.equal(tooFar.event.puzzle.ok, false);
  assert.equal(tooFar.event.puzzle.hint, "rewind");
  assert.equal(tooFar.state.tapePos, 1234);
});

test("P1 VHSカウンタは3つの目標値を順に正解すると f_tape を1→2→3へ進める", () => {
  let state = makeState({ scene: "booth", items: ["テープ#0"] });
  const targets = [1063, 1425, 284];
  for (let index = 0; index < targets.length; index++) {
    const snapshot = JSON.stringify(state);
    const result = engine.performAction(ctx, state, "play_tape", { value: targets[index] });
    assert.equal(result.ok, true);
    assert.equal(result.event.puzzle.kind, "tape");
    assert.equal(result.event.puzzle.ok, true);
    assert.equal(result.event.puzzle.target, targets[index]);
    assert.equal(result.state.tapePos, targets[index]);
    assert.equal(result.state.flags.f_tape, index + 1);
    assert.equal(result.state.clock, 1390 + index * 10);
    assert.equal(result.state.turn, index + 1);
    assert.equal(JSON.stringify(state), snapshot);
    state = result.state;
  }
  assert.equal(state.flags.f_tape, 3);
});

test("P2 予約票と台帳は f_slips 6/7 で発動し 誤答後も再試行できる", () => {
  const atSix = makeState({ scene: "register", flags: { f_slips: 6 } });
  const denied = engine.performAction(ctx, atSix, "identify_187", { member: "0187" });
  assertRejected(denied, atSix, "requires");

  const wrong = engine.performAction(
    ctx,
    makeState({ scene: "register", flags: { f_slips: 7 } }),
    "identify_187",
    { member: "0000" },
  );
  assert.equal(wrong.ok, true);
  assert.equal(wrong.event.puzzle.kind, "ledger");
  assert.equal(wrong.event.puzzle.ok, false);
  assert.ok(wrong.event.puzzle.hint.length > 0);
  assert.equal(wrong.state.flags.f_member, false);
  assert.equal(wrong.state.clock, 1380);
  assert.equal(wrong.state.turn, 0);

  const correct = engine.performAction(ctx, wrong.state, "identify_187", { member: "0187" });
  assert.equal(correct.ok, true);
  assert.equal(correct.event.puzzle.ok, true);
  assert.equal(correct.event.puzzle.member, "0187");
  assert.equal(correct.state.flags.f_member, true);
  assert.equal(correct.state.clock, 1380);
  assert.equal(correct.state.turn, 0);
});

test("P3 四分割モニターは 0:00 以降のみ作動し 誤入力はヒントを返す", () => {
  const early = makeState({ scene: "backroom", clock: 1439 });
  const denied = engine.performAction(ctx, early, "watch_camera");
  assertRejected(denied, early, "requires");

  const wrong = engine.performAction(
    ctx,
    makeState({ scene: "backroom", clock: 1440 }),
    "watch_camera",
    { at: "0:00" },
  );
  assert.equal(wrong.ok, true);
  assert.equal(wrong.event.puzzle.kind, "camera");
  assert.equal(wrong.event.puzzle.ok, false);
  assert.ok(wrong.event.puzzle.hint.length > 0);
  assert.equal(wrong.state.flags.f_cam, 0);
  assert.equal(wrong.state.clock, 1450);
  assert.equal(wrong.state.turn, 1);

  const first = engine.performAction(ctx, wrong.state, "watch_camera");
  assert.equal(first.event.puzzle.ok, true);
  assert.equal(first.event.puzzle.atLabel, "2:22");
  assert.equal(first.state.flags.f_cam, 1);
  const second = engine.performAction(ctx, first.state, "watch_camera");
  assert.equal(second.event.puzzle.ok, true);
  assert.equal(second.event.puzzle.atLabel, "3:33");
  assert.equal(second.state.flags.f_cam, 2);
  const third = engine.performAction(ctx, second.state, "watch_camera");
  assert.equal(third.event.puzzle.ok, false);
  assert.equal("done" in third.event.puzzle, true);
  assert.equal(third.state.flags.f_cam, 2);
});

test("P4 暗証番号は3段階ヒントを進め 誤答後も正解でき 正解で oneTime になる", () => {
  const noPhone = makeState({ scene: "backroom" });
  const denied = engine.performAction(ctx, noPhone, "use_keypad", { code: "0333" });
  assertRejected(denied, noPhone, "requires");

  let state = makeState({ scene: "backroom", flags: { f_phone: true } });
  const hints = ["4桁の数字。", "日付を数字に。", "三月三日は 0333。"];
  for (let index = 0; index < hints.length; index++) {
    const snapshot = JSON.stringify(state);
    const wrong = engine.performAction(ctx, state, "use_keypad", { code: `000${index}` });
    assert.equal(wrong.ok, true);
    assert.equal(wrong.event.puzzle.kind, "pin");
    assert.equal(wrong.event.puzzle.ok, false);
    assert.equal(wrong.event.puzzle.hint, hints[index]);
    assert.equal(wrong.state.clock, 1380);
    assert.equal(wrong.state.turn, 0);
    assert.equal(wrong.state.flags.f_pin, false);
    assert.equal(JSON.stringify(state), snapshot);
    state = wrong.state;
  }
  const solved = engine.performAction(ctx, state, "use_keypad", { code: "0333" });
  assert.equal(solved.ok, true);
  assert.equal(solved.event.puzzle.ok, true);
  assert.equal(solved.state.flags.f_pin, true);
  assert.equal(solved.state.clock, 1380);
  assert.equal(solved.state.turn, 0);
  const repeat = engine.performAction(ctx, solved.state, "use_keypad", { code: "0333" });
  assert.equal(repeat.ok, false);
  assert.equal(repeat.error, "one-time");
});

test("serializeSlot と parseSlot は 1..3 と auto を往復し入力を破壊しない", () => {
  const state = makeState({ scene: "register", clock: 1440, turn: 6, flags: { f_phone: true } });
  const snapshot = JSON.stringify(state);
  for (const slot of [1, 2, 3, "auto"]) {
    const raw = engine.serializeSlot(state, slot, "スロット", "2026-01-01T00:00:00Z");
    assert.equal(typeof raw, "string");
    const wrapper = JSON.parse(raw);
    assert.equal(wrapper.slot, String(slot));
    assert.equal(wrapper.label, "スロット");
    assert.equal(wrapper.savedAt, "2026-01-01T00:00:00Z");
    assert.deepEqual(wrapper.state, state);
    const withSlot = engine.parseSlot(raw, slot);
    assert.equal(withSlot.ok, true, `slot ${slot}`);
    assert.deepEqual(withSlot.state, state);
    assert.notEqual(withSlot.state, state);
    const noSlot = engine.parseSlot(raw);
    assert.equal(noSlot.ok, true);
    assert.deepEqual(noSlot.state, state);
  }
  assert.equal(JSON.stringify(state), snapshot, "serializeSlot は入力を破壊しない");
});

test("parseSlot はスロット型不正・破損 JSON・未知キーを ok:false で拒否する", () => {
  const state = makeState();
  const raw = engine.serializeSlot(state, 1);
  const wrapper = JSON.parse(raw);
  const snapshot = JSON.stringify(state);
  for (const badSlot of [0, 4, -1, null, true, 1.5]) {
    assert.throws(() => engine.serializeSlot(state, badSlot), Error, `slot ${String(badSlot)}`);
  }
  assert.equal(JSON.stringify(state), snapshot, "不正 slot でも state を破壊しない");
  for (const badRaw of [null, 123, {}, [], "", "{"]) {
    const result = engine.parseSlot(badRaw, 1);
    assert.equal(result.ok, false);
    assert.equal(result.state, undefined);
    assert.equal(typeof result.error, "string");
  }
  const mismatch = engine.parseSlot(raw, 2);
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.error, "slot-mismatch");
  const unknownWrapper = engine.parseSlot(JSON.stringify({ ...wrapper, extra: 1 }), 1);
  assert.equal(unknownWrapper.ok, false);
  const invalidJsonWrapper = engine.parseSlot(JSON.stringify([wrapper]), 1);
  assert.equal(invalidJsonWrapper.ok, false);
});

test("parseSlot は 64KiB 境界を受理・拒否する", () => {
  const state = makeState();
  const baseWrapper = JSON.parse(engine.serializeSlot(state, 1, "", "2026-01-01T00:00:00Z"));
  const makeRaw = (targetBytes) => {
    const wrapper = { ...baseWrapper, label: "" };
    const pad = targetBytes - Buffer.byteLength(JSON.stringify(wrapper), "utf8");
    assert.ok(pad >= 0);
    wrapper.label = "x".repeat(pad);
    const raw = JSON.stringify(wrapper);
    assert.equal(Buffer.byteLength(raw, "utf8"), targetBytes);
    return raw;
  };
  const atLimit = engine.parseSlot(makeRaw(65536), 1);
  assert.equal(atLimit.ok, true);
  assert.deepEqual(atLimit.state, state);
  const overLimit = engine.parseSlot(makeRaw(65537), 1);
  assert.equal(overLimit.ok, false);
  assert.equal(overLimit.error, "too-large");
  assert.equal(overLimit.state, undefined);
});

test("parseSlot は不正な state を拒否し 復元結果は独立した複製を返す", () => {
  const state = makeState({ scene: "sales" });
  const raw = engine.serializeSlot(state, 1);
  const wrapper = JSON.parse(raw);
  for (const [label, mutated] of [
    ["version", { ...wrapper, state: { ...wrapper.state, version: 2 } }],
    ["flags", { ...wrapper, state: { ...wrapper.state, flags: [] } }],
    ["state-missing", { slot: "1", label: "", savedAt: "" }],
  ]) {
    const result = engine.parseSlot(JSON.stringify(mutated), 1);
    assert.equal(result.ok, false, label);
    assert.equal(result.state, undefined);
  }
  const parsed = engine.parseSlot(raw, 1);
  assert.equal(parsed.ok, true);
  parsed.state.scene = "basement";
  parsed.state.items.push("テープ#0");
  const parsedAgain = engine.parseSlot(raw, 1);
  assert.equal(parsedAgain.ok, true);
  assert.equal(parsedAgain.state.scene, "sales");
  assert.deepEqual(parsedAgain.state.items, []);
});

test("mergeMeta は loop を加算し seenEndings とメタ項目を保持し入力を破壊しない", () => {
  const meta = engine.parseMeta(
    JSON.stringify({
      loop: 2,
      slipsSeen: 3,
      tapePos: 4,
      seenEndings: ["E"],
      seenVignettes: ["v_lamp"],
      readLines: [],
    }),
  );
  const snapshot = JSON.stringify(meta);
  const merged = engine.mergeMeta(meta, "F");
  assert.equal(merged.loop, 3);
  assert.equal(merged.slipsSeen, 3);
  assert.equal(merged.tapePos, 4);
  assert.deepEqual(merged.seenEndings, ["E", "F"]);
  assert.deepEqual(merged.seenVignettes, ["v_lamp"]);
  assert.equal(JSON.stringify(meta), snapshot, "mergeMeta は入力を破壊しない");
  assert.notEqual(merged, meta);
});

test("startNextNight は meta の loop/tapePos/slipsSeen を引き継ぎ 物理状態を初期化する", () => {
  const meta = engine.parseMeta(
    JSON.stringify({
      loop: 2,
      slipsSeen: 5,
      tapePos: 4,
      seenEndings: ["E", "F"],
      seenVignettes: ["v_lamp"],
      readLines: [],
    }),
  );
  const snapshot = JSON.stringify(meta);
  const next = engine.startNextNight(meta, 7);
  assert.equal(next.version, 1);
  assert.equal(next.seed, 7);
  assert.equal(next.night, 2);
  assert.equal(next.loop, 2);
  assert.equal(next.clock, 1380);
  assert.equal(next.turn, 0);
  assert.equal(next.scene, "parking");
  assert.equal(next.tapePos, 4);
  assert.equal(next.flags.f_slips, 5);
  assert.equal(next.flags.f_tape, 0);
  for (const key of FLAG_KEYS.filter((name) => name !== "f_slips" && !["f_tape", "f_diary", "f_cam"].includes(name))) {
    assert.equal(next.flags[key], false, key);
  }
  assert.deepEqual(next.items, []);
  assert.equal(next.corrosion, 0);
  assert.deepEqual(next.log, []);
  assert.deepEqual(next.workDone, []);
  assert.equal(JSON.stringify(meta), snapshot);

  const merged = engine.mergeMeta(engine.parseMeta(null), "A");
  const fromMerged = engine.startNextNight(merged, 3);
  assert.equal(merged.loop, 2);
  assert.equal(fromMerged.loop, 2);
  assert.equal(fromMerged.night, 2);
  assert.equal(fromMerged.seed, 3);
});

test("startNextNight は前周の物理フラグ・所持品・侵蝕・ログを初期化する", () => {
  const previous = makeState({
    seed: 2,
    loop: 2,
    tapePos: 3,
    scene: "basement",
    clock: 1500,
    turn: 12,
    corrosion: 4,
    flags: { f_box: true, f_slips: 5, f_exit: true, f_tape: 2 },
    items: ["テープ#0", "店長室鍵"],
    workDone: ["returns", "register"],
  });
  previous.log = [{ turn: 0, clock: 1380, ending: "E" }];
  const snapshot = JSON.stringify(previous);
  const next = engine.startNextNight(previous, 5);
  assert.equal(next.seed, 5);
  assert.equal(next.night, 2);
  assert.equal(next.loop, 2);
  assert.equal(next.tapePos, 3);
  assert.equal(next.scene, "parking");
  assert.equal(next.clock, 1380);
  assert.equal(next.turn, 0);
  assert.equal(next.flags.f_box, false);
  assert.equal(next.flags.f_exit, false);
  assert.equal(next.flags.f_tape, 0);
  assert.equal(next.flags.f_slips, 0);
  assert.deepEqual(next.items, []);
  assert.equal(next.corrosion, 0);
  assert.deepEqual(next.log, []);
  assert.deepEqual(next.workDone, []);
  assert.equal(JSON.stringify(previous), snapshot, "startNextNight は入力を破壊しない");
});

test("同一 seed・同一行動列は deepEqual で再現し 各入力を破壊しない", () => {
  const actions = [
    "clock_in",
    "work_returns",
    "move_entrance_sales",
    "slip_sales_a",
    "read_pop",
    "move_sales_booth",
    "linger_booth",
    "move_booth_sales",
    "slip_sales_b",
    "move_sales_entrance",
  ];
  const play = (seed) => {
    let state = engine.createNewGame(ctx, seed);
    for (const actionId of actions) {
      const snapshot = JSON.stringify(state);
      const result = engine.performAction(ctx, state, actionId);
      assert.equal(result.ok, true, `${actionId}: ${result.error}`);
      assert.equal(JSON.stringify(state), snapshot, `${actionId} は入力を破壊しない`);
      state = result.state;
    }
    return state;
  };
  const first = play(7);
  const second = play(7);
  const otherSeed = play(8);
  assert.deepEqual(first, second);
  assert.equal(first.seed, 7);
  assert.equal(otherSeed.seed, 8);
  assert.notDeepEqual(first, otherSeed);
});

test("moveTo(ctx, state, sceneId) は別ゲームの content exits に従い 旧 moveTo(state, id) 互換を保つ", () => {
  const closingCtx = { content: PACKS["closing-time"].ja };
  const closingState = engine.createNewGame(closingCtx, 2);
  assert.equal(closingState.scene, "parking");
  const snapshot = JSON.stringify(closingState);
  const allowed = engine.moveTo(closingCtx, closingState, "sales");
  assert.equal(allowed.ok, true);
  assert.equal(allowed.state.scene, "sales");
  assert.equal(allowed.state.clock, closingState.clock);
  assert.equal(allowed.state.turn, closingState.turn);
  assert.equal(JSON.stringify(closingState), snapshot);
  const denied = engine.moveTo(closingCtx, closingState, "register");
  assert.equal(denied.ok, false);
  assert.equal(denied.error, "not-connected");
  assert.deepEqual(denied.state, closingState);
  const unknown = engine.moveTo(closingCtx, closingState, "nowhere");
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error, "not-connected");
  assert.deepEqual(unknown.state, closingState);

  const legacyState = engine.createNewGame(ctx, 1);
  const legacyMove = engine.moveTo(legacyState, "entrance");
  assert.equal(legacyMove.ok, true);
  assert.equal(legacyMove.state.scene, "entrance");
  const legacyDenied = engine.moveTo(legacyState, "sales");
  assert.equal(legacyDenied.ok, false);
  assert.equal(legacyDenied.error, "not-connected");
  assert.deepEqual(legacyDenied.state, legacyState);
});

test("createNewGame(ctx, seed, meta) は content の startScene と initialFlags と永続 meta を尊重する", () => {
  const pack = clone(PACKS["closing-time"].ja);
  pack.startScene = "register";
  pack.initialFlags = { f_visit: 3, f_face: true };
  const packSnapshot = JSON.stringify(pack);
  const meta = {
    loop: 2,
    slipsSeen: 4,
    tapePos: 5,
    seenEndings: ["E"],
    seenVignettes: ["v_lamp"],
    readLines: [],
  };
  const created = engine.createNewGame({ content: pack }, 4, meta);
  assert.equal(created.version, 1);
  assert.equal(created.seed, 4);
  assert.equal(created.scene, "register");
  assert.equal(created.flags.f_visit, 3);
  assert.equal(created.flags.f_face, true);
  assert.equal(created.flags.f_slips, 4);
  assert.equal(created.clock, 1380);
  assert.equal(created.turn, 0);
  assert.equal(created.loop, 2);
  assert.equal(created.night, 2);
  assert.equal(created.tapePos, 5);
  assert.equal(JSON.stringify(pack), packSnapshot, "createNewGame は content を破壊しない");
});

test("resolveNightEnding は content の endingRules/endingTypes を優先し 既存決定表フォールバックを維持する", () => {
  const customPack = clone(CONTENT);
  customPack.endingRules = [
    { id: "A", requires: { flags: ["f_hide"] }, priority: 2 },
    { id: "E", requires: { flags: ["f_gave_midori"] }, priority: 1 },
  ];
  customPack.endingTypes = { A: "TRUE", E: "NORMAL" };
  const customCtx = { content: customPack };
  const rulesState = engine.createNewGame(customCtx, 1);
  rulesState.flags.f_hide = true;
  const rulesResult = engine.resolveNightEnding(customCtx, rulesState);
  assert.equal(rulesResult.ending.id, "A");
  assert.equal(rulesResult.ending.type, "TRUE");
  assert.equal(rulesResult.ending.title, customPack.endings.A.title);

  const typeState = engine.createNewGame(customCtx, 1);
  typeState.flags.f_gave_midori = true;
  const typeResult = engine.resolveNightEnding(customCtx, typeState);
  assert.equal(typeResult.ending.id, "E");
  assert.equal(typeResult.ending.type, "NORMAL");

  const fallbackState = engine.createNewGame(customCtx, 1);
  fallbackState.flags.f_manager_given = true;
  const fallbackResult = engine.resolveNightEnding(customCtx, fallbackState);
  assert.equal(fallbackResult.ending.id, "F");
  assert.equal(fallbackResult.ending.type, "BAD");

  const typesOnlyCtx = { content: { ...clone(CONTENT), endingTypes: { B: "NORMAL" } } };
  const typesOnlyState = engine.createNewGame(typesOnlyCtx, 1);
  typesOnlyState.flags.f_hide = true;
  const typesOnly = engine.resolveNightEnding(typesOnlyCtx, typesOnlyState);
  assert.equal(typesOnly.ending.id, "B");
  assert.equal(typesOnly.ending.type, "NORMAL");
});

function runDescVariantsAction(variants, fTape) {
  const customContent = clone(CONTENT);
  customContent.actions.read_notice.descVariants = clone(variants);
  const customCtx = { content: customContent };
  const initial = engine.createNewGame(customCtx, 1);
  const moved = engine.moveTo(customCtx, initial, "entrance");
  assert.equal(moved.ok, true);
  const state = moved.state;
  state.flags.f_tape = fTape;
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(customCtx, state, "read_notice");
  assert.equal(result.ok, true, result.error);
  assert.equal(JSON.stringify(state), snapshot, "performAction は入力を破壊しない");
  return result.event.text;
}

test("descVariants の flagsMin は f_tape 3/4 境界で切り替わる", () => {
  const variants = [{ flagsMin: { f_tape: 4 }, desc: ["MIN4-A", "MIN4-B"] }];
  const originalText = CONTENT.actions.read_notice.text.join("\n");
  assert.equal(runDescVariantsAction(variants, 3), originalText);
  assert.equal(runDescVariantsAction(variants, 4), "MIN4-A\nMIN4-B");
  assert.equal(runDescVariantsAction(variants, 5), "MIN4-A\nMIN4-B");
});

test("descVariants の flagsMax は f_tape 2/3 境界で切り替わる", () => {
  const variants = [{ flagsMax: { f_tape: 2 }, desc: ["MAX2-A", "MAX2-B"] }];
  const originalText = CONTENT.actions.read_notice.text.join("\n");
  assert.equal(runDescVariantsAction(variants, 1), "MAX2-A\nMAX2-B");
  assert.equal(runDescVariantsAction(variants, 2), "MAX2-A\nMAX2-B");
  assert.equal(runDescVariantsAction(variants, 3), originalText);
});

test("descVariants は複数該当時に後ろを優先し 不該当時は元の desc へフォールバックする", () => {
  const priorityVariants = [
    { flagsMax: { f_tape: 3 }, desc: ["MAX3"] },
    { flagsMin: { f_tape: 2 }, desc: ["MIN2"] },
  ];
  assert.equal(runDescVariantsAction(priorityVariants, 1), "MAX3");
  assert.equal(runDescVariantsAction(priorityVariants, 2), "MIN2");
  assert.equal(runDescVariantsAction(priorityVariants, 3), "MIN2");
  assert.equal(runDescVariantsAction(priorityVariants, 5), "MIN2");

  const originalText = CONTENT.actions.read_notice.text.join("\n");
  const gapVariants = [
    { flagsMin: { f_tape: 4 }, desc: ["MIN4"] },
    { flagsMax: { f_tape: 1 }, desc: ["MAX1"] },
  ];
  assert.equal(runDescVariantsAction(gapVariants, 0), "MAX1");
  assert.equal(runDescVariantsAction(gapVariants, 2), originalText);
  assert.equal(runDescVariantsAction(gapVariants, 3), originalText);
  assert.equal(runDescVariantsAction(gapVariants, 4), "MIN4");
});

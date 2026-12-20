"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const DATA = require("../src/game_data.js");
const engine = require("../src/engine.js");
const MAIN_JS_PATH = path.join(__dirname, "..", "src", "main.js");

const CHAR_IDS = ["player", "minato", "akagi", "sena", "kurogane_jr"];
const NPC_IDS = ["minato", "akagi", "sena", "kurogane_jr"];
const AXIS_INITIAL = { affinity: 50, trust: 45, romance: 30 };
const NPC_POOLS = {
  minato: ["部室", "アリーナ控室", "部室", "屋上"],
  sena: ["部室", "商店街", "アリーナ控室", "部室"],
  akagi: ["ゲーセン", "アリーナ控室", "屋上", "ゲーセン"],
  kurogane_jr: ["ゲーセン", "屋上", "アリーナ控室", "ゲーセン"],
};

const clone = (value) => JSON.parse(JSON.stringify(value));
const freshData = () => clone(DATA);

function dataWithScenes(ids) {
  const data = freshData();
  data.scenes = data.scenes.filter((scene) => ids.includes(scene.id));
  return data;
}

function emptyStoryData(data) {
  const copy = clone(data);
  copy.story = { ...copy.story, beats: [] };
  return copy;
}

const EMPTY_STORY_DATA = emptyStoryData(DATA);

function pairKey(a, b) {
  return [a, b].sort().join("|");
}

function charName(data, id) {
  const found = data.characters.find((c) => c.id === id);
  assert.ok(found, `キャラ ${id} が存在する`);
  return found.name;
}

function charById(data, id) {
  const found = data.characters.find((c) => c.id === id);
  assert.ok(found, `キャラ ${id} が存在する`);
  return found;
}

function interestedIn(data, srcId, dstId) {
  const src = charById(data, srcId);
  const dst = charById(data, dstId);
  const interest = src.romanceInterest;
  if (interest === "none") return false;
  if (interest === "any") return true;
  if (Array.isArray(interest)) return interest.includes(dst.gender);
  return interest === dst.gender;
}

function romanceAllowed(data, from, to) {
  return interestedIn(data, from, to) && interestedIn(data, to, from);
}

function getFeel(state, from, to, axis) {
  const key = `${from}|${to}|${axis}`;
  return Object.prototype.hasOwnProperty.call(state.feelings, key) ? state.feelings[key] : 50;
}

function effectsMap(records) {
  const map = {};
  for (const record of records) {
    map[`${record.from}|${record.to}|${record.axis}`] = {
      delta: record.delta,
      before: record.before,
      after: record.after,
    };
  }
  return map;
}

function expectedFieldTalkEffects(data, state, scene, a, b) {
  const primaryAxis = data.axes[0].key;
  const secondAxis = data.axes[1].key;
  const primary = scene.effects.primary;
  const secondary = scene.effects.secondary;
  const records = [];
  const push = (from, to, axis, rawDelta) => {
    let delta = rawDelta;
    if (axis === "romance" && !romanceAllowed(data, from, to)) delta = 0;
    const before = getFeel(state, from, to, axis);
    const after = Math.max(0, Math.min(100, before + delta));
    records.push({ from, to, axis, delta, before, after });
  };
  push(a, b, primaryAxis, primary);
  push(b, a, primaryAxis, secondary);
  push(a, b, secondAxis, secondary);
  push(b, a, secondAxis, Math.floor(primary / 2));
  for (const [axis, delta] of Object.entries(scene.effectsByAxis || {})) {
    push(a, b, axis, delta);
    push(b, a, axis, Math.floor(delta / 2));
  }
  return records;
}

// --- location fixture helpers (hash implementation is treated as a black box) ---
const LOCATION_CACHE = new Map();

function syncedEmptyState(seed, tick) {
  const base = engine.createNewGame(EMPTY_STORY_DATA, seed);
  base.tick = tick;
  const pumped = engine.pumpStory(EMPTY_STORY_DATA, base);
  assert.equal(pumped.event, null);
  return pumped.state;
}

function locationsAt(seed, tick) {
  const key = `${seed}:${tick}`;
  if (!LOCATION_CACHE.has(key)) {
    LOCATION_CACHE.set(key, syncedEmptyState(seed, tick).locations);
  }
  return clone(LOCATION_CACHE.get(key));
}

function findConfig(predicate, ticks = [0], maxSeeds = 150) {
  for (const tick of ticks) {
    for (let seed = 1; seed <= maxSeeds; seed++) {
      const locations = locationsAt(seed, tick);
      if (predicate(locations)) return { seed, tick, locations };
    }
  }
  throw new Error("条件に合う seed/tick の配置が見つかりません");
}

const CONFIG_CACHE = new Map();
function cachedConfig(name, predicate, ticks = [0]) {
  if (!CONFIG_CACHE.has(name)) CONFIG_CACHE.set(name, findConfig(predicate, ticks));
  return CONFIG_CACHE.get(name);
}

function configSenaSoloClub() {
  return cachedConfig("senaSoloClub", (l) => l.sena === "部室" && l.minato !== "部室");
}
function configSenaMinatoClub() {
  return cachedConfig("senaMinatoClub", (l) => l.sena === "部室" && l.minato === "部室");
}
function configMinatoSoloClub() {
  return cachedConfig("minatoSoloClub", (l) => l.minato === "部室" && l.sena !== "部室");
}
function configMinatoRoof() {
  return cachedConfig("minatoRoof", (l) => l.minato === "屋上");
}
function configMinatoNotRoof() {
  return cachedConfig("minatoNotRoof", (l) => l.minato !== "屋上");
}
function configSenaNotClub() {
  return cachedConfig("senaNotClub", (l) => l.sena !== "部室");
}

function talkFromState(data, seed, tick, place, mutate) {
  let state = engine.createNewGame(data, seed);
  state.tick = tick;
  if (mutate) mutate(state);
  return engine.performAction(data, state, { type: "talk", place });
}

function talkAtConfig(data, config, place, mutate) {
  return talkFromState(data, config.seed, config.tick, place, mutate);
}

function stateAtTick(data, seed, tick) {
  const state = engine.createNewGame(data, seed);
  state.tick = tick;
  return state;
}

function assertRejectedAction(result, originalState) {
  assert.equal(result.ok, false);
  assert.equal(typeof result.error, "string");
  assert.ok(result.error.length > 0);
  assert.deepEqual(result.state, originalState);
  assert.equal(result.event, undefined);
}

function assertEffectsMatch(actual, expectedRecords) {
  assert.ok(Array.isArray(actual));
  assert.equal(actual.length, expectedRecords.length);
  assert.deepEqual(effectsMap(actual), effectsMap(expectedRecords));
}

function assertNoPlaceholderToken(text) {
  assert.equal(/\{[A-Za-z_]+\}/.test(text), false, `未解決トークンが残っている: ${text}`);
}

function assertCommonActionEvent(event, options) {
  assert.ok(event, "event が必要");
  assert.equal(event.type, options.type ?? "action");
  assert.equal(event.actionType, options.actionType);
  assert.equal(typeof event.title, "string");
  assert.ok(event.title.length > 0);
  assert.ok(Array.isArray(event.lines));
  assert.ok(event.lines.length > 0);
  for (const line of event.lines) {
    assert.equal(typeof line.speaker, "string");
    assert.equal(typeof line.text, "string");
  }
  assert.deepEqual(event.statChanges, options.statChanges);
  assert.equal(event.place, options.place);
  assert.equal(event.tick, options.tick);
}

function assertNarrationActionEvent(event, options) {
  assertCommonActionEvent(event, options);
  assert.equal(event.lines.length, 1);
  assert.equal(event.lines[0].speaker, "narrator");
  assert.ok(event.lines[0].text.length > 0);
  assert.deepEqual(event.effects, []);
}

function assertBeatLinesMatchSource(event, data) {
  const sourceBeat = data.story.beats.find((beat) => beat.id === event.beatId);
  assert.ok(sourceBeat, `Beat ${event.beatId} がデータにある`);
  assert.equal(event.lines.length, sourceBeat.lines.length);
  for (let i = 0; i < sourceBeat.lines.length; i++) {
    const actual = event.lines[i];
    const expected = sourceBeat.lines[i];
    assert.equal(actual.speaker, expected.speaker);
    assert.equal(actual.text, expected.text);
    assert.equal(Boolean(actual.inner), Boolean(expected.inner));
    assert.ok(actual.speaker === "narrator" || CHAR_IDS.includes(actual.speaker));
    assertNoPlaceholderToken(actual.text);
  }
}

function makeConditionBeat(when, overrides = {}) {
  return {
    id: "cond_test",
    kind: "fixed",
    when,
    participants: ["player", "sena"],
    once: true,
    cooldown: 0,
    priority: 10,
    lines: [{ speaker: "narrator", text: "条件テスト" }],
    effects: [],
    sets_flags: [],
    clears_flags: [],
    ...overrides,
  };
}

function dataWithSingleBeat(when, overrides = {}) {
  const data = freshData();
  data.story = { ...data.story, beats: [makeConditionBeat(when, overrides)] };
  return data;
}

function advanceTicksWithRest(data, state, count) {
  let current = state;
  for (let i = 0; i < count; i++) {
    const acted = engine.performAction(data, current, { type: "rest" });
    assert.equal(acted.ok, true);
    current = acted.state;
  }
  return current;
}

function playThrough(data, win) {
  let state = engine.createNewGame(data, 1);
  const events = [];
  for (let step = 0; step < 300 && !state.story.finished; step++) {
    if (engine.needsFinalBattle(state)) {
      const prepared = clone(state);
      if (win) prepared.stats = { skill: 100, stamina: 80, funds: 2000, gearLv: 5 };
      const outcome = engine.applyFinalBattle(data, prepared, win ? [100, 100, 100] : [0, 0, 0]);
      assert.equal(outcome.result.won, win);
      state = outcome.state;
      continue;
    }
    const pumped = engine.pumpStory(data, state);
    state = pumped.state;
    if (pumped.event) {
      events.push(pumped.event);
    } else {
      const acted = engine.performAction(data, state, { type: "rest" });
      assert.equal(acted.ok, true);
      state = acted.state;
    }
  }
  assert.equal(state.story.finished, true, "エンディングまで到達する");
  return { state, events };
}

function assertOrderedSubsequence(events, expectedIds) {
  const beatIds = events.map((event) => event.beatId);
  let position = -1;
  for (const id of expectedIds) {
    const found = beatIds.indexOf(id, position + 1);
    assert.notEqual(found, -1, `Beat ${id} が順序どおりに発火する`);
    position = found;
  }
}

// --- AC-G4: initial state and small helpers ---

function assertNpcInPools(locations) {
  assert.deepEqual(Object.keys(locations).sort(), [...CHAR_IDS].sort());
  for (const id of NPC_IDS) {
    assert.ok(
      NPC_POOLS[id].includes(locations[id]),
      `${id} の場所 ${locations[id]} はプール内にある`,
    );
  }
}

function assertInitialFeelings(feelings) {
  assert.equal(Object.keys(feelings).length, CHAR_IDS.length * (CHAR_IDS.length - 1) * 3);
  for (const from of CHAR_IDS) {
    for (const to of CHAR_IDS) {
      if (from === to) continue;
      for (const [axis, initial] of Object.entries(AXIS_INITIAL)) {
        const key = `${from}|${to}|${axis}`;
        assert.equal(feelings[key], initial, `${key} の初期値`);
        assert.equal(Number.isInteger(feelings[key]), true);
        assert.notEqual(typeof feelings[key], "boolean");
      }
    }
  }
}

function distinctNpcConfigs(seedTicks) {
  const seen = new Set();
  for (const [seed, tick] of seedTicks) {
    const locations = locationsAt(seed, tick);
    seen.add(JSON.stringify(NPC_IDS.map((id) => locations[id])));
  }
  return seen.size;
}

test("createNewGame は契約どおりの初期状態を返す", () => {
  const data = freshData();
  const state = engine.createNewGame(data, 1);
  assert.deepEqual(Object.keys(state).sort(), [
    "version", "seed", "tick", "playerId", "locations", "feelings", "pairFlags",
    "pairHistory", "sceneLastUsed", "story", "stats", "finalDone", "lastEffects", "log",
  ].sort());
  assert.equal(state.version, 1);
  assert.equal(state.seed, 1);
  assert.equal(state.tick, 0);
  assert.equal(state.playerId, "player");
  assert.equal(state.locations.player, "部室");
  assertNpcInPools(state.locations);
  assertInitialFeelings(state.feelings);
  assert.deepEqual(state.pairFlags, {});
  assert.deepEqual(state.pairHistory, {});
  assert.deepEqual(state.sceneLastUsed, {});
  assert.deepEqual(state.story, { flags: ["物語開始"], used: [], lastFired: {}, finished: false });
  assert.deepEqual(state.stats, { skill: 20, stamina: 80, funds: 2000, gearLv: 0 });
  assert.equal(state.finalDone, false);
  assert.deepEqual(state.lastEffects, []);
  assert.deepEqual(state.log, []);
  assert.deepEqual(engine.createNewGame(data), state);
});

test("createNewGame は入力データを破壊しない", () => {
  const data = freshData();
  const snapshot = JSON.stringify(data);
  const state = engine.createNewGame(data, 3);
  state.stats.skill = 99;
  state.story.flags.push("追加");
  assert.equal(JSON.stringify(data), snapshot);
  const another = engine.createNewGame(data, 3);
  assert.deepEqual(another.stats, { skill: 20, stamina: 80, funds: 2000, gearLv: 0 });
  assert.deepEqual(another.story.flags, ["物語開始"]);
});

test("slotLabel と dayLabel は tick から時間帯・日数を返す", () => {
  const data = freshData();
  const state = engine.createNewGame(data, 1);
  const expected = [
    [0, "午前", "1日目"],
    [1, "午後", "1日目"],
    [3, "夜", "1日目"],
    [4, "午前", "2日目"],
    [7, "夜", "2日目"],
    [8, "午前", "3日目"],
  ];
  for (const [tick, slot, day] of expected) {
    const placed = clone(state);
    placed.tick = tick;
    assert.equal(engine.slotLabel(data, placed), slot);
    assert.equal(engine.dayLabel(data, placed), day);
  }
});

test("getRelationship は向き付きで参照し欠測は50を返す", () => {
  const data = freshData();
  const state = engine.createNewGame(data, 1);
  assert.equal(engine.getRelationship(state, "player", "minato", "affinity"), 50);
  assert.equal(engine.getRelationship(state, "player", "minato", "trust"), 45);
  assert.equal(engine.getRelationship(state, "player", "minato", "romance"), 30);
  state.feelings["player|sena|trust"] = 77;
  assert.equal(engine.getRelationship(state, "player", "sena", "trust"), 77);
  assert.equal(engine.getRelationship(state, "sena", "player", "trust"), 45);
  delete state.feelings["player|akagi|affinity"];
  assert.equal(engine.getRelationship(state, "player", "akagi", "affinity"), 50);
  assert.equal(engine.getRelationship(state, "ghost", "player", "affinity"), 50);
});

test("moodOf は lastEffects を新しい順に探索して状態を返す", () => {
  const data = freshData();
  const base = engine.createNewGame(data, 1);
  assert.equal(engine.moodOf(base, "sena"), "穏やか");

  const positive = clone(base);
  positive.lastEffects = [
    { from: "player", to: "minato", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
  ];
  assert.equal(engine.moodOf(positive, "sena"), "上機嫌");
  assert.equal(engine.moodOf(positive, "minato"), "上機嫌");
  assert.equal(engine.moodOf(positive, "akagi"), "穏やか");

  const negative = clone(base);
  negative.lastEffects = [
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
    { from: "sena", to: "player", axis: "trust", delta: -3, before: 45, after: 42 },
  ];
  assert.equal(engine.moodOf(negative, "sena"), "不機嫌");
  assert.equal(engine.moodOf(negative, "player"), "不機嫌");

  const withUnrelatedLatest = clone(base);
  withUnrelatedLatest.lastEffects = [
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
    { from: "sena", to: "akagi", axis: "affinity", delta: -1, before: 50, after: 49 },
  ];
  assert.equal(engine.moodOf(withUnrelatedLatest, "sena"), "不機嫌");
  assert.equal(engine.moodOf(withUnrelatedLatest, "akagi"), "不機嫌");
  assert.equal(engine.moodOf(withUnrelatedLatest, "player"), "上機嫌");

  const zeroLatest = clone(base);
  zeroLatest.lastEffects = [
    { from: "player", to: "sena", axis: "romance", delta: 0, before: 30, after: 30 },
  ];
  assert.equal(engine.moodOf(zeroLatest, "sena"), "穏やか");
});

// --- AC-G8: NPC locations ---

test("locations の NPC はキャラ別プール内で決定的に決まる", () => {
  const data = freshData();
  for (let seed = 1; seed <= 12; seed++) {
    const first = engine.createNewGame(data, seed);
    const second = engine.createNewGame(data, seed);
    assert.deepEqual(first.locations, second.locations);
    assert.equal(first.locations.player, "部室");
    assertNpcInPools(first.locations);
  }
  assert.ok(distinctNpcConfigs([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => [seed, 0])) > 1);
  assert.ok(distinctNpcConfigs(Array.from({ length: 12 }, (_, tick) => [1, tick])) > 1);
});

test("pumpStory は locations を現在 tick の配置へ同期しプレイヤー位置を保つ", () => {
  const data = freshData();
  const original = engine.createNewGame(data, 1);
  original.tick = 5;
  original.locations.player = "商店街";
  original.locations.minato = "ゲーセン";
  original.locations.sena = "屋上";
  const snapshot = JSON.stringify(original);
  const result = engine.pumpStory(EMPTY_STORY_DATA, original);
  assert.equal(result.event, null);
  assert.equal(result.state.tick, 5);
  assert.equal(result.state.locations.player, "商店街");
  const expectedLocations = locationsAt(1, 5);
  expectedLocations.player = "商店街";
  assert.deepEqual(result.state.locations, expectedLocations);
  assertNpcInPools(result.state.locations);
  const expectedState = clone(original);
  expectedState.locations = expectedLocations;
  assert.deepEqual(result.state, expectedState);
  assert.equal(JSON.stringify(original), snapshot);
});

test("pumpStory は条件不成立なら event=null で locations 同期以外を変えない", () => {
  const data = freshData();
  const state = engine.createNewGame(data, 1);
  state.story.flags = [];
  state.tick = 3;
  state.locations.minato = "商店街";
  const snapshot = JSON.stringify(state);
  const result = engine.pumpStory(data, state);
  assert.equal(result.event, null);
  assert.equal(result.state.tick, 3);
  assert.deepEqual(result.state.locations, locationsAt(1, 3));
  assert.equal(JSON.stringify(state), snapshot);
});

// --- AC-G5: story pumping ---

function assertPairHistoryEntries(state, data, participants, beatId, tick, place, expectSingle) {
  const keys = [];
  for (let i = 0; i < participants.length; i++) {
    for (let j = i + 1; j < participants.length; j++) {
      keys.push(pairKey(participants[i], participants[j]));
    }
  }
  for (const key of keys) {
    const entries = state.pairHistory[key];
    assert.ok(Array.isArray(entries) && entries.length >= 1, `pairHistory ${key} がある`);
    if (expectSingle) assert.equal(entries.length, 1);
    const last = entries[entries.length - 1];
    assert.equal(last.tick, tick);
    assert.equal(last.place, place);
    assert.equal(typeof last.summary, "string");
    assert.ok(last.summary.includes(beatId));
    for (const id of participants) {
      assert.ok(last.summary.includes(charName(data, id)), `summary に ${charName(data, id)} が含まれる`);
    }
  }
}

test("pumpStory で最初に p1_01_opening が発火し状態が更新される", () => {
  const data = freshData();
  const initial = engine.createNewGame(data, 1);
  const initialSnapshot = JSON.stringify(initial);
  const dataSnapshot = JSON.stringify(data);
  const result = engine.pumpStory(data, initial);
  const { state, event } = result;
  assert.ok(event);
  assert.equal(event.type, "story");
  assert.equal(event.beatId, "p1_01_opening");
  assert.equal(event.kind, "fixed");
  assert.equal(event.title, "ストーリー");
  assert.equal(event.place, "部室");
  assert.equal(event.tick, 0);
  assert.deepEqual([...event.flagsSet].sort(), ["予選前夜", "日常期間"].sort());
  assert.deepEqual(event.flagsCleared, []);
  assertBeatLinesMatchSource(event, data);
  assertEffectsMatch(event.effects, [
    { from: "player", to: "minato", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
    { from: "player", to: "akagi", axis: "affinity", delta: 1, before: 50, after: 51 },
  ]);
  assert.equal(state.tick, 1);
  assert.ok(state.story.flags.includes("物語開始"));
  assert.ok(state.story.flags.includes("予選前夜"));
  assert.ok(state.story.flags.includes("日常期間"));
  assert.ok(state.story.used.includes("p1_01_opening"));
  assert.equal(state.story.lastFired.p1_01_opening, 0);
  assert.equal(state.story.finished, false);
  assert.equal(state.feelings["player|minato|trust"], 46);
  assert.equal(state.feelings["player|sena|affinity"], 52);
  assert.equal(state.feelings["player|akagi|affinity"], 51);
  assert.equal(state.feelings["sena|player|affinity"], 50);
  assert.equal(state.feelings["minato|player|trust"], 45);
  assert.deepEqual(state.lastEffects, event.effects);
  assert.equal(state.log.length, 1);
  assert.equal(state.log[0].tick, 0);
  assert.equal(typeof state.log[0].type, "string");
  assert.equal(typeof state.log[0].text, "string");
  assert.ok(state.log[0].text.length > 0);
  assertPairHistoryEntries(
    state,
    data,
    ["player", "minato", "sena", "akagi", "kurogane_jr"],
    "p1_01_opening",
    0,
    "部室",
    true,
  );
  assert.equal(JSON.stringify(initial), initialSnapshot);
  assert.equal(JSON.stringify(data), dataSnapshot);
});

test("pumpStory は1tick最大1件を種別順・priority降順・ID昇順で発火する", () => {
  const data = freshData();
  data.story = {
    ...data.story,
    beats: [
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "fixed_high", priority: 50 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "fixed_b", priority: 10 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "fixed_a", priority: 10 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "special_one", kind: "special", priority: 1 }),
    ],
  };
  let state = engine.createNewGame(data, 1);
  const order = [];
  for (let step = 0; step < 4; step++) {
    const result = engine.pumpStory(data, state);
    assert.ok(result.event);
    assert.equal(result.state.tick, step + 1);
    order.push(result.event.beatId);
    if (step === 0) {
      assert.equal(result.event.kind, "special");
      assert.equal(result.event.title, "特別シーン");
    } else {
      assert.equal(result.event.kind, "fixed");
      assert.equal(result.event.title, "ストーリー");
    }
    state = result.state;
  }
  assert.deepEqual(order, ["special_one", "fixed_high", "fixed_a", "fixed_b"]);
  const after = engine.pumpStory(data, state);
  assert.equal(after.event, null);
  assert.equal(after.state.tick, 4);
});

test("ending 種別は priority に関係なく fixed・special より先に発火し finished になる", () => {
  const data = freshData();
  data.story = {
    ...data.story,
    beats: [
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "fixed_top", priority: 1000 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "special_mid", kind: "special", priority: 50 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "ending_low", kind: "ending", priority: 0 }),
    ],
  };
  const first = engine.pumpStory(data, engine.createNewGame(data, 1));
  assert.ok(first.event);
  assert.equal(first.event.beatId, "ending_low");
  assert.equal(first.event.kind, "ending");
  assert.equal(first.event.title, "エンディング");
  assert.equal(first.state.story.finished, true);
  assert.equal(first.state.tick, 1);
  const second = engine.pumpStory(data, first.state);
  assert.equal(second.event, null);
  assert.equal(second.state.story.finished, true);
  assert.equal(second.state.tick, 1);
});

test("pumpStory は cooldown 7 の p1_15 を再発火し once の Beat は再発火しない", () => {
  const data = freshData();
  const start = engine.createNewGame(data, 1);
  start.tick = 0;
  start.story = { flags: ["日常期間"], used: [], lastFired: {}, finished: false };
  const first = engine.pumpStory(data, start);
  assert.ok(first.event);
  assert.equal(first.event.beatId, "p1_15_daily_practice");
  assert.equal(first.event.tick, 0);
  assert.equal(first.state.tick, 1);
  assert.equal(first.state.story.lastFired.p1_15_daily_practice, 0);
  assert.ok(first.state.story.used.includes("p1_15_daily_practice"));

  const atTick6 = advanceTicksWithRest(data, first.state, 5);
  assert.equal(atTick6.tick, 6);
  const cooling = engine.pumpStory(data, atTick6);
  assert.equal(cooling.event, null);
  assert.equal(cooling.state.tick, 6);

  const atTick7 = advanceTicksWithRest(data, cooling.state, 1);
  assert.equal(atTick7.tick, 7);
  const second = engine.pumpStory(data, atTick7);
  assert.ok(second.event);
  assert.equal(second.event.beatId, "p1_15_daily_practice");
  assert.equal(second.event.tick, 7);
  assert.equal(second.state.tick, 8);
  assert.equal(second.state.story.lastFired.p1_15_daily_practice, 7);

  const onceStart = engine.createNewGame(data, 1);
  onceStart.story = { flags: ["物語開始"], used: ["p1_01_opening"], lastFired: {}, finished: false };
  const onceResult = engine.pumpStory(data, onceStart);
  assert.equal(onceResult.event, null);
  assert.equal(onceResult.state.tick, 0);
});

test("pumpStory は finished の状態では event=null を返し tick を進めない", () => {
  const data = freshData();
  const state = engine.createNewGame(data, 1);
  state.story.finished = true;
  const snapshot = JSON.stringify(state);
  const result = engine.pumpStory(data, state);
  assert.equal(result.event, null);
  assert.equal(result.state.story.finished, true);
  assert.equal(result.state.tick, 0);
  assert.equal(JSON.stringify(state), snapshot);
});

// --- Beat when conditions ---

test("Beat の flags_any・forbids・未知キーを評価する", () => {
  const anyData = dataWithSingleBeat({ flags_any: ["X", "Y"] });
  const anyOkState = engine.createNewGame(anyData, 1);
  anyOkState.story.flags.push("Y");
  const anyOk = engine.pumpStory(anyData, anyOkState);
  assert.equal(anyOk.event.beatId, "cond_test");
  const anyNg = engine.pumpStory(anyData, engine.createNewGame(anyData, 1));
  assert.equal(anyNg.event, null);

  const forbidsData = dataWithSingleBeat({ forbids: ["X"] });
  const forbidsOk = engine.pumpStory(forbidsData, engine.createNewGame(forbidsData, 1));
  assert.equal(forbidsOk.event.beatId, "cond_test");
  const forbidsNgState = engine.createNewGame(forbidsData, 1);
  forbidsNgState.story.flags.push("X");
  const forbidsNg = engine.pumpStory(forbidsData, forbidsNgState);
  assert.equal(forbidsNg.event, null);

  const unknownData = dataWithSingleBeat({ flags_all: ["物語開始"], unknown_key: true });
  const unknownResult = engine.pumpStory(unknownData, engine.createNewGame(unknownData, 1));
  assert.equal(unknownResult.event, null);
  assert.equal(unknownResult.state.tick, 0);
});

test("Beat の place_any_of・time_any_of・min_tick を境界含みで評価する", () => {
  const placeOkData = dataWithSingleBeat({ place_any_of: ["部室"] });
  const placeOk = engine.pumpStory(placeOkData, engine.createNewGame(placeOkData, 1));
  assert.equal(placeOk.event.beatId, "cond_test");
  assert.equal(placeOk.event.tick, 0);
  const placeNgData = dataWithSingleBeat({ place_any_of: ["屋上"] });
  const placeNg = engine.pumpStory(placeNgData, engine.createNewGame(placeNgData, 1));
  assert.equal(placeNg.event, null);

  const timeOkData = dataWithSingleBeat({ time_any_of: ["午前"] });
  const timeOk = engine.pumpStory(timeOkData, engine.createNewGame(timeOkData, 1));
  assert.equal(timeOk.event.beatId, "cond_test");
  const timeNgData = dataWithSingleBeat({ time_any_of: ["午後"] });
  const timeNg = engine.pumpStory(timeNgData, engine.createNewGame(timeNgData, 1));
  assert.equal(timeNg.event, null);
  const atAfternoon = stateAtTick(timeNgData, 1, 1);
  const timeAtOne = engine.pumpStory(timeNgData, atAfternoon);
  assert.equal(timeAtOne.event.beatId, "cond_test");
  assert.equal(timeAtOne.event.tick, 1);

  const minTickData = dataWithSingleBeat({ min_tick: 5 });
  const before = engine.pumpStory(minTickData, stateAtTick(minTickData, 1, 4));
  assert.equal(before.event, null);
  const atBoundary = engine.pumpStory(minTickData, stateAtTick(minTickData, 1, 5));
  assert.equal(atBoundary.event.beatId, "cond_test");
  assert.equal(atBoundary.event.tick, 5);
  assert.equal(atBoundary.state.tick, 6);
});

test("Beat の all_participants_here は真偽どちらの値も判定する", () => {
  const trueData = dataWithSingleBeat({ all_participants_here: true });
  const together = configSenaMinatoClub();
  const togetherState = engine.createNewGame(trueData, together.seed);
  const trueOk = engine.pumpStory(trueData, togetherState);
  assert.equal(trueOk.event.beatId, "cond_test");
  const apart = configSenaNotClub();
  const apartState = engine.createNewGame(trueData, apart.seed);
  const trueNg = engine.pumpStory(trueData, apartState);
  assert.equal(trueNg.event, null);

  const falseData = dataWithSingleBeat({ all_participants_here: false });
  const falseApartState = engine.createNewGame(falseData, apart.seed);
  const falseOk = engine.pumpStory(falseData, falseApartState);
  assert.equal(falseOk.event.beatId, "cond_test");
  const falseTogetherState = engine.createNewGame(falseData, together.seed);
  const falseNg = engine.pumpStory(falseData, falseTogetherState);
  assert.equal(falseNg.event, null);
});

test("Beat の relationship は min/max 両端を含み a/b トークンを participants 先頭2人に解決する", () => {
  const minData = dataWithSingleBeat({
    relationship: { from: "player", to: "minato", axis: "trust", min: 46 },
  });
  const minNg = engine.pumpStory(minData, engine.createNewGame(minData, 1));
  assert.equal(minNg.event, null);
  const minOkState = engine.createNewGame(minData, 1);
  minOkState.feelings["player|minato|trust"] = 46;
  const minOk = engine.pumpStory(minData, minOkState);
  assert.equal(minOk.event.beatId, "cond_test");

  const maxData = dataWithSingleBeat({
    relationship: { from: "player", to: "minato", axis: "trust", max: 45 },
  });
  const maxOk = engine.pumpStory(maxData, engine.createNewGame(maxData, 1));
  assert.equal(maxOk.event.beatId, "cond_test");
  const maxNgState = engine.createNewGame(maxData, 1);
  maxNgState.feelings["player|minato|trust"] = 46;
  const maxNg = engine.pumpStory(maxData, maxNgState);
  assert.equal(maxNg.event, null);

  const abData = dataWithSingleBeat({
    relationship: { from: "a", to: "b", axis: "affinity", min: 50 },
  });
  const abOk = engine.pumpStory(abData, engine.createNewGame(abData, 1));
  assert.equal(abOk.event.beatId, "cond_test");
  const abNgState = engine.createNewGame(abData, 1);
  abNgState.feelings["player|sena|affinity"] = 49;
  const abNg = engine.pumpStory(abData, abNgState);
  assert.equal(abNg.event, null);
});

test("p1_16_rooftop_bonus は屋上・全員同席・trust46 の条件が揃った時だけ発火する", () => {
  const data = freshData();
  data.story = {
    ...data.story,
    beats: data.story.beats.filter((beat) => beat.id === "p1_16_rooftop_bonus"),
  };
  const roof = configMinatoRoof();
  const notRoof = configMinatoNotRoof();

  const baseRoof = engine.createNewGame(data, roof.seed);
  baseRoof.locations.player = "屋上";
  baseRoof.story.flags = ["準決勝突破"];
  const trustLow = engine.pumpStory(data, baseRoof);
  assert.equal(trustLow.event, null);
  assert.equal(trustLow.state.tick, 0);

  const withTrust = clone(baseRoof);
  withTrust.feelings["player|minato|trust"] = 46;
  const fired = engine.pumpStory(data, withTrust);
  assert.ok(fired.event);
  assert.equal(fired.event.beatId, "p1_16_rooftop_bonus");
  assert.equal(fired.event.kind, "special");
  assert.equal(fired.event.title, "特別シーン");
  assert.equal(fired.event.tick, 0);
  assert.equal(fired.state.tick, 1);
  assert.ok(fired.state.story.flags.includes("屋上の約束"));
  assertBeatLinesMatchSource(fired.event, data);
  assertEffectsMatch(fired.event.effects, [
    { from: "player", to: "minato", axis: "trust", delta: 2, before: 46, after: 48 },
    { from: "minato", to: "player", axis: "trust", delta: 1, before: 45, after: 46 },
  ]);

  const notOnRoof = engine.createNewGame(data, roof.seed);
  notOnRoof.story.flags = ["準決勝突破"];
  notOnRoof.feelings["player|minato|trust"] = 46;
  const placeNg = engine.pumpStory(data, notOnRoof);
  assert.equal(placeNg.event, null);

  const minatoElsewhere = engine.createNewGame(data, notRoof.seed);
  minatoElsewhere.locations.player = "屋上";
  minatoElsewhere.story.flags = ["準決勝突破"];
  minatoElsewhere.feelings["player|minato|trust"] = 46;
  const allHereNg = engine.pumpStory(data, minatoElsewhere);
  assert.equal(allHereNg.event, null);
});

// --- AC-G6: endings ---

function sourceBeatById(data, beatId) {
  const beat = data.story.beats.find((item) => item.id === beatId);
  assert.ok(beat, `Beat ${beatId} が存在する`);
  return beat;
}

test("勝利エンディングまで到達し inner 行・タイトル・最終状態が契約どおりになる", () => {
  const data = freshData();
  const { state, events } = playThrough(data, true);
  const mainIds = [
    "p1_01_opening",
    "p1_02_morning_prep",
    "p1_03_minato_words",
    "p1_04_rival_encounter",
    "p1_05_ren_advice",
    "p1_06_semifinal",
    "p1_07_yuki_care",
    "p1_08_final_prep",
    "p1_09_final_signal",
    "p1_10_victory",
    "p1_12_epilogue",
    "p1_13_ending_win",
  ];
  assertOrderedSubsequence(events, mainIds);
  const ids = events.map((event) => event.beatId);
  assert.ok(!ids.includes("p1_11_defeat"));
  assert.ok(!ids.includes("p1_14_ending_lose"));
  assert.ok(!ids.includes("p1_16_rooftop_bonus"));

  const eventById = (beatId) => events.find((event) => event.beatId === beatId);
  assert.equal(eventById("p1_01_opening").title, "ストーリー");
  assert.equal(eventById("p1_04_rival_encounter").title, "特別シーン");
  assert.equal(eventById("p1_13_ending_win").title, "エンディング");

  const p108 = eventById("p1_08_final_prep");
  const p110 = eventById("p1_10_victory");
  assertBeatLinesMatchSource(p108, data);
  assertBeatLinesMatchSource(p110, data);
  const inner108 = sourceBeatById(data, "p1_08_final_prep").lines.filter((line) => line.inner === true);
  const inner110 = sourceBeatById(data, "p1_10_victory").lines.filter((line) => line.inner === true);
  assert.ok(inner108.length >= 1);
  assert.ok(inner110.length >= 1);
  for (const source of inner108) {
    assert.ok(
      p108.lines.some((l) => l.speaker === source.speaker && l.text === source.text && l.inner === true),
    );
  }
  for (const source of inner110) {
    assert.ok(
      p110.lines.some((l) => l.speaker === source.speaker && l.text === source.text && l.inner === true),
    );
  }
  assert.ok(p108.flagsCleared.includes("日常期間"));
  assert.ok(p108.flagsSet.includes("決勝前"));
  assert.ok(p110.flagsCleared.includes("決勝戦開始"));
  assert.ok(p110.flagsSet.includes("勝利"));

  assert.equal(state.story.finished, true);
  assert.equal(state.finalDone, true);
  assert.ok(state.tick >= 20);
  assert.ok(state.story.flags.includes("勝利"));
  assert.ok(state.story.flags.includes("2部フック"));
  assert.ok(state.story.flags.includes("決勝勝利"));
  assert.ok(!state.story.flags.includes("決勝戦開始"));
  assert.ok(!state.story.flags.includes("日常期間"));
  assert.deepEqual(engine.getEndingInfo(data, state), {
    ended: true,
    clear: true,
    beatId: "p1_13_ending_win",
    rank: "日本一の新人",
    tagline: "弱小チームの新人が日本一に輝いた！",
  });
  const finishedTick = state.tick;
  const afterFinish = engine.pumpStory(data, state);
  assert.equal(afterFinish.event, null);
  assert.equal(afterFinish.state.tick, finishedTick);
});

test("敗北エンディングまで到達し決勝勝利フラグは立たない", () => {
  const data = freshData();
  const { state, events } = playThrough(data, false);
  const mainIds = [
    "p1_01_opening",
    "p1_02_morning_prep",
    "p1_03_minato_words",
    "p1_04_rival_encounter",
    "p1_05_ren_advice",
    "p1_06_semifinal",
    "p1_07_yuki_care",
    "p1_08_final_prep",
    "p1_09_final_signal",
    "p1_11_defeat",
    "p1_12_epilogue",
    "p1_14_ending_lose",
  ];
  assertOrderedSubsequence(events, mainIds);
  const ids = events.map((event) => event.beatId);
  assert.ok(!ids.includes("p1_10_victory"));
  assert.ok(!ids.includes("p1_13_ending_win"));
  assert.ok(!ids.includes("p1_16_rooftop_bonus"));
  const endingEvent = events.find((event) => event.beatId === "p1_14_ending_lose");
  assert.equal(endingEvent.kind, "ending");
  assert.equal(endingEvent.title, "エンディング");
  assert.equal(state.story.finished, true);
  assert.equal(state.finalDone, true);
  assert.ok(state.tick >= 20);
  assert.ok(state.story.flags.includes("敗北"));
  assert.ok(state.story.flags.includes("2部フック"));
  assert.ok(!state.story.flags.includes("決勝勝利"));
  assert.ok(!state.story.flags.includes("決勝戦開始"));
  assert.deepEqual(engine.getEndingInfo(data, state), {
    ended: true,
    clear: false,
    beatId: "p1_14_ending_lose",
    rank: "あと一歩",
    tagline: "決勝の扉は目前で閉じた。次はきっと掴める。",
  });
  const finishedTick = state.tick;
  const afterFinish = engine.pumpStory(data, state);
  assert.equal(afterFinish.event, null);
  assert.equal(afterFinish.state.tick, finishedTick);
});

test("エンディング Beat はフラグで勝利・敗北を分け finished になる", () => {
  const data = freshData();
  const winState = engine.createNewGame(data, 1);
  winState.story.flags = ["2部フック", "勝利"];
  const winPumped = engine.pumpStory(data, winState);
  assert.ok(winPumped.event);
  assert.equal(winPumped.event.beatId, "p1_13_ending_win");
  assert.equal(winPumped.event.kind, "ending");
  assert.equal(winPumped.event.title, "エンディング");
  assert.equal(winPumped.state.story.finished, true);
  assert.deepEqual(engine.getEndingInfo(data, winPumped.state), {
    ended: true,
    clear: true,
    beatId: "p1_13_ending_win",
    rank: "日本一の新人",
    tagline: "弱小チームの新人が日本一に輝いた！",
  });

  const loseState = engine.createNewGame(data, 1);
  loseState.story.flags = ["2部フック", "敗北"];
  const losePumped = engine.pumpStory(data, loseState);
  assert.ok(losePumped.event);
  assert.equal(losePumped.event.beatId, "p1_14_ending_lose");
  assert.equal(losePumped.event.kind, "ending");
  assert.equal(losePumped.state.story.finished, true);
  assert.deepEqual(engine.getEndingInfo(data, losePumped.state), {
    ended: true,
    clear: false,
    beatId: "p1_14_ending_lose",
    rank: "あと一歩",
    tagline: "決勝の扉は目前で閉じた。次はきっと掴める。",
  });

  const notEnded = engine.createNewGame(data, 1);
  assert.deepEqual(engine.getEndingInfo(data, notEnded), {
    ended: false,
    clear: null,
    beatId: null,
    rank: "",
    tagline: "",
  });
});

function runScriptedSequence(data, seed) {
  let state = engine.createNewGame(data, seed);
  const events = [];
  const pumped = engine.pumpStory(data, state);
  state = pumped.state;
  events.push(pumped.event);
  const practiced = engine.performAction(data, state, { type: "practice" });
  assert.equal(practiced.ok, true);
  state = practiced.state;
  events.push(practiced.event);
  const talked = engine.performAction(data, state, { type: "talk", place: "部室" });
  assert.equal(talked.ok, true);
  state = talked.state;
  events.push(talked.event);
  const rested = engine.performAction(data, state, { type: "rest" });
  assert.equal(rested.ok, true);
  state = rested.state;
  events.push(rested.event);
  const pumpedAgain = engine.pumpStory(data, state);
  state = pumpedAgain.state;
  events.push(pumpedAgain.event);
  return { state, events };
}

test("同 seed・同操作列の結果は完全一致し異 seed では配置が変わり得る", () => {
  const data = freshData();
  const first = runScriptedSequence(data, 1);
  const second = runScriptedSequence(data, 1);
  assert.deepEqual(first, second);
  assert.ok(distinctNpcConfigs([[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]]) > 1);
});

// --- AC-G7: daily actions ---

function performActionFrom(data, action, mutate) {
  const state = engine.createNewGame(data, 1);
  if (mutate) mutate(state);
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(data, state, action);
  assert.equal(JSON.stringify(state), snapshot, "入力 state は非破壊");
  return { result, original: clone(state) };
}

function assertRejectedActionFrom(data, action, mutate) {
  const { result, original } = performActionFrom(data, action, mutate);
  assertRejectedAction(result, original);
  assert.equal(result.state.tick, original.tick);
  return result;
}

test("practice は体力境界・上限下限 clamp・実変化量を正しく反映する", () => {
  const data = freshData();
  const base = performActionFrom(data, { type: "practice" }).result;
  assert.equal(base.ok, true);
  assert.equal(base.state.tick, 1);
  assert.equal(base.state.locations.player, "部室");
  assert.deepEqual(base.state.stats, { skill: 29, stamina: 68, funds: 2000, gearLv: 0 });
  assertNarrationActionEvent(base.event, {
    actionType: "practice",
    statChanges: { skill: 9, stamina: -12 },
    place: "部室",
    tick: 0,
  });

  const low = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.stamina = 19;
  }).result;
  assert.deepEqual(low.state.stats, { skill: 23, stamina: 7, funds: 2000, gearLv: 0 });
  assert.deepEqual(low.event.statChanges, { skill: 3, stamina: -12 });

  const atTwenty = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.stamina = 20;
  }).result;
  assert.deepEqual(atTwenty.state.stats, { skill: 29, stamina: 8, funds: 2000, gearLv: 0 });
  assert.deepEqual(atTwenty.event.statChanges, { skill: 9, stamina: -12 });

  const skillCap = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.skill = 95;
  }).result;
  assert.deepEqual(skillCap.state.stats, { skill: 100, stamina: 68, funds: 2000, gearLv: 0 });
  assert.deepEqual(skillCap.event.statChanges, { skill: 5, stamina: -12 });

  const skillFull = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.skill = 100;
  }).result;
  assert.deepEqual(skillFull.state.stats, { skill: 100, stamina: 68, funds: 2000, gearLv: 0 });
  assert.deepEqual(skillFull.event.statChanges, { skill: 0, stamina: -12 });

  const staminaFloor = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.stamina = 5;
  }).result;
  assert.deepEqual(staminaFloor.state.stats, { skill: 23, stamina: 0, funds: 2000, gearLv: 0 });
  assert.deepEqual(staminaFloor.event.statChanges, { skill: 3, stamina: -5 });

  const staminaZero = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.stamina = 0;
  }).result;
  assert.deepEqual(staminaZero.state.stats, { skill: 23, stamina: 0, funds: 2000, gearLv: 0 });
  assert.deepEqual(staminaZero.event.statChanges, { skill: 3, stamina: 0 });
});

test("rest は体力を30回復し上限100で clamp する", () => {
  const data = freshData();
  const from70 = performActionFrom(data, { type: "rest" }, (s) => {
    s.stats.stamina = 70;
  }).result;
  assert.equal(from70.ok, true);
  assert.equal(from70.state.tick, 1);
  assert.deepEqual(from70.state.stats, { skill: 20, stamina: 100, funds: 2000, gearLv: 0 });
  assertNarrationActionEvent(from70.event, {
    actionType: "rest",
    statChanges: { stamina: 30 },
    place: "部室",
    tick: 0,
  });

  const from90 = performActionFrom(data, { type: "rest" }, (s) => {
    s.stats.stamina = 90;
  }).result;
  assert.equal(from90.state.stats.stamina, 100);
  assert.deepEqual(from90.event.statChanges, { stamina: 10 });

  const from100 = performActionFrom(data, { type: "rest" }, (s) => {
    s.stats.stamina = 100;
  }).result;
  assert.equal(from100.state.stats.stamina, 100);
  assert.deepEqual(from100.event.statChanges, { stamina: 0 });

  const from0 = performActionFrom(data, { type: "rest" }, (s) => {
    s.stats.stamina = 0;
  }).result;
  assert.equal(from0.state.stats.stamina, 30);
  assert.deepEqual(from0.event.statChanges, { stamina: 30 });
});

test("gear は資金1200以上かつLv5未満で成功し失敗時は状態不変", () => {
  const data = freshData();
  const exact = performActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = 1200;
  }).result;
  assert.equal(exact.ok, true);
  assert.equal(exact.state.tick, 1);
  assert.deepEqual(exact.state.stats, { skill: 20, stamina: 80, funds: 0, gearLv: 1 });
  assertNarrationActionEvent(exact.event, {
    actionType: "gear",
    statChanges: { funds: -1200, gearLv: 1 },
    place: "部室",
    tick: 0,
  });

  assertRejectedActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = 1199;
  });
  assertRejectedActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = 5000;
    s.stats.gearLv = 5;
  });
  assertRejectedActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = 1199;
    s.stats.gearLv = 5;
  });

  const lv4 = performActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = 5000;
    s.stats.gearLv = 4;
  }).result;
  assert.equal(lv4.ok, true);
  assert.deepEqual(lv4.state.stats, { skill: 20, stamina: 80, funds: 3800, gearLv: 5 });
  assert.deepEqual(lv4.event.statChanges, { funds: -1200, gearLv: 1 });
});

test("work は precision から報酬を計算し体力を14減らす", () => {
  const data = freshData();
  const atZero = performActionFrom(data, { type: "work", precision: 0 }).result;
  assert.equal(atZero.ok, true);
  assert.deepEqual(atZero.state.stats, { skill: 20, stamina: 66, funds: 2700, gearLv: 0 });
  assertNarrationActionEvent(atZero.event, {
    actionType: "work",
    statChanges: { funds: 700, stamina: -14 },
    place: "部室",
    tick: 0,
  });

  const atFifty = performActionFrom(data, { type: "work", precision: 50 }).result;
  assert.deepEqual(atFifty.state.stats, { skill: 20, stamina: 66, funds: 3100, gearLv: 0 });
  assert.deepEqual(atFifty.event.statChanges, { funds: 1100, stamina: -14 });

  const atHundred = performActionFrom(data, { type: "work", precision: 100 }).result;
  assert.deepEqual(atHundred.state.stats, { skill: 20, stamina: 66, funds: 3500, gearLv: 0 });
  assert.deepEqual(atHundred.event.statChanges, { funds: 1500, stamina: -14 });

  const fractional = performActionFrom(data, { type: "work", precision: 12.6 }).result;
  assert.deepEqual(fractional.state.stats, { skill: 20, stamina: 66, funds: 2801, gearLv: 0 });
  assert.deepEqual(fractional.event.statChanges, { funds: 801, stamina: -14 });

  const lowStamina = performActionFrom(data, { type: "work", precision: 50 }, (s) => {
    s.stats.stamina = 10;
  }).result;
  assert.deepEqual(lowStamina.state.stats, { skill: 20, stamina: 0, funds: 3100, gearLv: 0 });
  assert.deepEqual(lowStamina.event.statChanges, { funds: 1100, stamina: -10 });
});

test("work の不正な precision は ok:false で状態不変", () => {
  const data = freshData();
  const invalid = [-1, 101, NaN, Infinity, -Infinity, "50", null, undefined, {}, []];
  for (const precision of invalid) {
    assertRejectedActionFrom(data, { type: "work", precision });
  }
});

test("不正な action.type や talk の不正 place は ok:false で状態不変", () => {
  const data = freshData();
  assertRejectedActionFrom(data, { type: "dance" });
  assertRejectedActionFrom(data, { type: "" });
  assertRejectedActionFrom(data, { type: null });
  assertRejectedActionFrom(data, { type: undefined });
  assertRejectedActionFrom(data, { type: 123 });
  assertRejectedActionFrom(data, {});
  assertRejectedActionFrom(data, { type: "talk" });
  assertRejectedActionFrom(data, { type: "talk", place: "月面" });
  assertRejectedActionFrom(data, { type: "talk", place: 123 });
  assertRejectedActionFrom(data, { type: "talk", place: null });
});

test("talk は候補が無ければ移動してナレーション action で tick+1 する", () => {
  const data = freshData();
  const emptyStreet = cachedConfig(
    "emptyStreet",
    (locations) => NPC_IDS.every((id) => locations[id] !== "商店街"),
  );
  const state = engine.createNewGame(data, emptyStreet.seed);
  state.tick = emptyStreet.tick;
  const snapshot = JSON.stringify(state);
  const original = clone(state);
  const result = engine.performAction(data, state, { type: "talk", place: "商店街" });
  assert.equal(result.ok, true);
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.state.tick, emptyStreet.tick + 1);
  assert.equal(result.state.locations.player, "商店街");
  const expectedLocations = locationsAt(emptyStreet.seed, emptyStreet.tick);
  expectedLocations.player = "商店街";
  assert.deepEqual(result.state.locations, expectedLocations);
  assert.equal(result.event.type, "action");
  assert.equal(result.event.actionType, "talk");
  assert.equal(result.event.sceneId, null);
  assert.equal(result.event.place, "商店街");
  assert.equal(result.event.tick, emptyStreet.tick);
  assertCommonActionEvent(result.event, {
    actionType: "talk",
    statChanges: {},
    place: "商店街",
    tick: emptyStreet.tick,
  });
  assert.deepEqual(result.event.effects, []);
  assert.ok(result.event.lines.every((line) => line.speaker === "narrator"));
  assert.deepEqual(result.state.pairHistory, original.pairHistory);
  assert.deepEqual(result.state.sceneLastUsed, original.sceneLastUsed);
  assert.deepEqual(result.state.feelings, original.feelings);
  assert.deepEqual(result.state.story, original.story);
});

// --- AC-G9 / AC-G10: field talk selection and effects ---

test("実データの talk は条件を満たす候補から決定的に場面を選び effects を適用する", () => {
  const data = freshData();
  const cfg = configSenaSoloClub();
  const state = engine.createNewGame(data, cfg.seed);
  state.tick = cfg.tick;
  const snapshot = JSON.stringify(state);
  const first = engine.performAction(data, state, { type: "talk", place: "部室" });
  const second = engine.performAction(data, state, { type: "talk", place: "部室" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.deepEqual(first, second);
  assert.equal(first.ok, true);
  const event = first.event;
  const next = first.state;
  assert.equal(next.tick, cfg.tick + 1);
  assert.equal(next.locations.player, "部室");
  assert.equal(event.type, "fieldTalk");
  assert.equal(event.actionType, "talk");
  assert.equal(typeof event.title, "string");
  assert.ok(event.title.length > 0);
  assert.equal(event.place, "部室");
  assert.equal(event.tick, cfg.tick);
  assert.deepEqual(event.statChanges, {});
  assert.deepEqual([...event.pair].sort(), ["player", "sena"]);
  const eligibleScenes = [
    "greeting_warm",
    "practice_together",
    "encouragement",
    "after_loss",
    "tease",
    "serious_talk",
    "manager_care",
    "romance_awakening",
  ];
  assert.ok(eligibleScenes.includes(event.sceneId), `選択場面 ${event.sceneId}`);
  const scene = data.scenes.find((item) => item.id === event.sceneId);
  assert.ok(scene);
  if (event.sceneId === "manager_care") {
    assert.deepEqual(event.pair, ["sena", "player"]);
  } else {
    assert.deepEqual(event.pair, ["player", "sena"]);
  }
  const [a, b] = event.pair;
  const expected = expectedFieldTalkEffects(data, state, scene, a, b);
  assertEffectsMatch(event.effects, expected);
  for (const record of expected) {
    assert.equal(next.feelings[`${record.from}|${record.to}|${record.axis}`], record.after);
  }
  assert.ok(Array.isArray(event.lines) && event.lines.length > 0);
  for (const line of event.lines) {
    assert.ok(line.speaker === "narrator" || CHAR_IDS.includes(line.speaker));
    assert.equal(typeof line.text, "string");
    assert.ok(line.text.length > 0);
    assertNoPlaceholderToken(line.text);
  }
  assert.deepEqual(next.lastEffects, event.effects);
  const key = pairKey(a, b);
  assert.equal(next.sceneLastUsed[`${key}|${event.sceneId}`], cfg.tick);
  assert.equal(next.pairHistory[key].length, 1);
  const history = next.pairHistory[key][0];
  assert.equal(history.tick, cfg.tick);
  assert.equal(history.place, "部室");
  assert.equal(typeof history.summary, "string");
  assert.ok(history.summary.length > 0);
  assert.equal(next.log.length, 1);
  assert.equal(next.log[0].tick, cfg.tick);
  assert.equal(typeof next.log[0].text, "string");
});

test("低帯域では greeting_warm は選ばれず帯域条件を満たす場面が選ばれる", () => {
  const data = freshData();
  const cfg = configSenaSoloClub();
  const state = engine.createNewGame(data, cfg.seed);
  state.tick = cfg.tick;
  state.feelings["player|sena|affinity"] = 10;
  state.feelings["sena|player|affinity"] = 10;
  const snapshot = clone(state);
  const result = engine.performAction(data, state, { type: "talk", place: "部室" });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.notEqual(result.event.sceneId, "greeting_warm");
  const scene = data.scenes.find((item) => item.id === result.event.sceneId);
  assert.ok(scene);
  assert.ok(scene.minPrimary <= 10 && 10 <= scene.maxPrimary);
  const [a, b] = result.event.pair;
  assertEffectsMatch(
    result.event.effects,
    expectedFieldTalkEffects(data, snapshot, scene, a, b),
  );
});

test("greeting_warm は効果・台詞展開・履歴更新を契約どおり行う", () => {
  const data = dataWithScenes(["greeting_warm"]);
  const cfg = configSenaSoloClub();
  const state = engine.createNewGame(data, cfg.seed);
  state.tick = cfg.tick;
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(data, state, { type: "talk", place: "部室" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.ok, true);
  const event = result.event;
  const next = result.state;
  assert.equal(event.type, "fieldTalk");
  assert.equal(event.sceneId, "greeting_warm");
  assert.deepEqual(event.pair, ["player", "sena"]);
  assert.equal(event.tick, cfg.tick);
  assert.equal(next.tick, cfg.tick + 1);
  assert.deepEqual(event.statChanges, {});
  assertEffectsMatch(event.effects, [
    { from: "player", to: "sena", axis: "affinity", delta: 3, before: 50, after: 53 },
    { from: "sena", to: "player", axis: "affinity", delta: 3, before: 50, after: 53 },
    { from: "player", to: "sena", axis: "trust", delta: 3, before: 45, after: 48 },
    { from: "sena", to: "player", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "player", to: "sena", axis: "romance", delta: 1, before: 30, after: 31 },
    { from: "sena", to: "player", axis: "romance", delta: 0, before: 30, after: 30 },
  ]);
  assert.equal(next.feelings["player|sena|affinity"], 53);
  assert.equal(next.feelings["sena|player|affinity"], 53);
  assert.equal(next.feelings["player|sena|trust"], 48);
  assert.equal(next.feelings["sena|player|trust"], 46);
  assert.equal(next.feelings["player|sena|romance"], 31);
  assert.equal(next.feelings["sena|player|romance"], 30);
  assert.ok(event.lines.length >= 2 && event.lines.length <= 4);
  for (const line of event.lines) {
    assert.ok(line.speaker === "player" || line.speaker === "sena");
    assertNoPlaceholderToken(line.text);
  }
  assert.ok(event.lines.some((line) => line.text.includes("蒼井ハヤト")));
  assert.ok(event.lines.some((line) => line.text.includes("瀬名ユキ")));
  assert.deepEqual(next.pairFlags, {});
  assert.deepEqual(Object.keys(next.pairHistory), ["player|sena"]);
  assert.equal(next.pairHistory["player|sena"].length, 1);
  assert.equal(next.pairHistory["player|sena"][0].tick, cfg.tick);
  assert.equal(next.pairHistory["player|sena"][0].place, "部室");
  assert.equal(typeof next.pairHistory["player|sena"][0].summary, "string");
  assert.ok(next.pairHistory["player|sena"][0].summary.length > 0);
  assert.deepEqual(next.sceneLastUsed, { "player|sena|greeting_warm": cfg.tick });
  assert.deepEqual(next.lastEffects, event.effects);
  assert.equal(next.log.length, 1);
  assert.equal(next.log[0].tick, cfg.tick);
});

test("effects は下限・上限で clamp し負の floor と sets_flag 重複なしを守る", () => {
  const lowData = dataWithScenes(["conflict_disagree"]);
  const cfg = configSenaSoloClub();
  const lowState = engine.createNewGame(lowData, cfg.seed);
  lowState.tick = cfg.tick;
  lowState.feelings["player|sena|affinity"] = 1;
  lowState.feelings["sena|player|affinity"] = 0;
  const low = engine.performAction(lowData, lowState, { type: "talk", place: "部室" });
  assert.equal(low.ok, true);
  assert.equal(low.event.sceneId, "conflict_disagree");
  assertEffectsMatch(low.event.effects, [
    { from: "player", to: "sena", axis: "affinity", delta: -3, before: 1, after: 0 },
    { from: "sena", to: "player", axis: "affinity", delta: 1, before: 0, after: 1 },
    { from: "player", to: "sena", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "sena", to: "player", axis: "trust", delta: -2, before: 45, after: 43 },
  ]);
  assert.equal(low.state.feelings["player|sena|affinity"], 0);
  assert.equal(low.state.feelings["sena|player|affinity"], 1);
  assert.equal(low.state.feelings["player|sena|trust"], 46);
  assert.equal(low.state.feelings["sena|player|trust"], 43);

  const highData = dataWithScenes(["serious_talk"]);
  const highState = engine.createNewGame(highData, cfg.seed);
  highState.tick = cfg.tick;
  highState.feelings["player|sena|trust"] = 98;
  highState.feelings["sena|player|trust"] = 100;
  highState.feelings["player|sena|romance"] = 99;
  highState.feelings["sena|player|romance"] = 30;
  const high = engine.performAction(highData, highState, { type: "talk", place: "部室" });
  assert.equal(high.ok, true);
  assert.equal(high.event.sceneId, "serious_talk");
  assertEffectsMatch(high.event.effects, [
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
    { from: "sena", to: "player", axis: "affinity", delta: 4, before: 50, after: 54 },
    { from: "player", to: "sena", axis: "trust", delta: 4, before: 98, after: 100 },
    { from: "sena", to: "player", axis: "trust", delta: 1, before: 100, after: 100 },
    { from: "player", to: "sena", axis: "romance", delta: 2, before: 99, after: 100 },
    { from: "sena", to: "player", axis: "romance", delta: 1, before: 30, after: 31 },
  ]);
  assert.equal(high.state.feelings["player|sena|trust"], 100);
  assert.equal(high.state.feelings["sena|player|trust"], 100);
  assert.equal(high.state.feelings["player|sena|romance"], 100);
  assert.equal(high.state.feelings["sena|player|romance"], 31);
  assert.deepEqual(high.state.pairFlags["player|sena"], ["本音を共有"]);

  const repeatState = engine.createNewGame(highData, cfg.seed);
  repeatState.tick = cfg.tick;
  repeatState.pairFlags["player|sena"] = ["本音を共有"];
  const repeat = engine.performAction(highData, repeatState, { type: "talk", place: "部室" });
  assert.equal(repeat.ok, true);
  assert.equal(repeat.event.sceneId, "serious_talk");
  assert.deepEqual(repeat.state.pairFlags["player|sena"], ["本音を共有"]);
});

test("romance ゲートは minato の effects を 0 にし player↔sena では動く", () => {
  const greetData = dataWithScenes(["greeting_warm"]);
  const minatoCfg = configMinatoSoloClub();
  const greetMinato = engine.performAction(
    greetData,
    (() => {
      const s = engine.createNewGame(greetData, minatoCfg.seed);
      s.tick = minatoCfg.tick;
      return s;
    })(),
    { type: "talk", place: "部室" },
  );
  assert.equal(greetMinato.ok, true);
  assert.equal(greetMinato.event.sceneId, "greeting_warm");
  assert.deepEqual(greetMinato.event.pair, ["player", "minato"]);
  assertEffectsMatch(greetMinato.event.effects, [
    { from: "player", to: "minato", axis: "affinity", delta: 3, before: 50, after: 53 },
    { from: "minato", to: "player", axis: "affinity", delta: 3, before: 50, after: 53 },
    { from: "player", to: "minato", axis: "trust", delta: 3, before: 45, after: 48 },
    { from: "minato", to: "player", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "player", to: "minato", axis: "romance", delta: 0, before: 30, after: 30 },
    { from: "minato", to: "player", axis: "romance", delta: 0, before: 30, after: 30 },
  ]);
  assert.equal(greetMinato.state.feelings["player|minato|romance"], 30);
  assert.equal(greetMinato.state.feelings["minato|player|romance"], 30);

  const awakenData = dataWithScenes(["romance_awakening"]);
  const awakenMinatoState = engine.createNewGame(awakenData, minatoCfg.seed);
  awakenMinatoState.tick = minatoCfg.tick;
  const awakenMinato = engine.performAction(awakenData, awakenMinatoState, {
    type: "talk",
    place: "部室",
  });
  assert.equal(awakenMinato.ok, true);
  assert.equal(awakenMinato.event.type, "action");
  assert.equal(awakenMinato.event.sceneId, null);
  assert.equal(awakenMinato.state.tick, minatoCfg.tick + 1);
  assert.deepEqual(awakenMinato.state.feelings, awakenMinatoState.feelings);
  assert.deepEqual(awakenMinato.state.pairHistory, {});

  const senaCfg = configSenaSoloClub();
  const awakenSenaState = engine.createNewGame(awakenData, senaCfg.seed);
  awakenSenaState.tick = senaCfg.tick;
  const awakenSena = engine.performAction(awakenData, awakenSenaState, {
    type: "talk",
    place: "部室",
  });
  assert.equal(awakenSena.ok, true);
  assert.equal(awakenSena.event.type, "fieldTalk");
  assert.equal(awakenSena.event.sceneId, "romance_awakening");
  assert.deepEqual(awakenSena.event.pair, ["player", "sena"]);
  assertEffectsMatch(awakenSena.event.effects, [
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
    { from: "sena", to: "player", axis: "affinity", delta: 1, before: 50, after: 51 },
    { from: "player", to: "sena", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "sena", to: "player", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "player", to: "sena", axis: "romance", delta: 2, before: 30, after: 32 },
    { from: "sena", to: "player", axis: "romance", delta: 1, before: 30, after: 31 },
  ]);
  assert.equal(awakenSena.state.feelings["player|sena|romance"], 32);
  assert.equal(awakenSena.state.feelings["sena|player|romance"], 31);
});

function talkOnesided(sceneIds, pToS, sToP) {
  const data = dataWithScenes(sceneIds);
  const cfg = configSenaSoloClub();
  return talkAtConfig(data, cfg, "部室", (state) => {
    state.feelings["player|sena|affinity"] = 75;
    state.feelings["sena|player|affinity"] = 75;
    state.feelings["player|sena|romance"] = pToS;
    state.feelings["sena|player|romance"] = sToP;
  });
}

test("relationships は向き付きで非対称に判定され min/max 両端を含む", () => {
  const glanceOk = talkOnesided(["onesided_glance"], 50, 30);
  assert.equal(glanceOk.ok, true);
  assert.equal(glanceOk.event.type, "fieldTalk");
  assert.equal(glanceOk.event.sceneId, "onesided_glance");
  assert.deepEqual(glanceOk.event.pair, ["player", "sena"]);

  const glanceReversed = talkOnesided(["onesided_glance"], 30, 50);
  assert.equal(glanceReversed.ok, true);
  assert.equal(glanceReversed.event.type, "action");
  assert.equal(glanceReversed.event.sceneId, null);

  const glanceMinBoundary = talkOnesided(["onesided_glance"], 45, 40);
  assert.equal(glanceMinBoundary.event.sceneId, "onesided_glance");
  const glanceBelowMin = talkOnesided(["onesided_glance"], 44, 40);
  assert.equal(glanceBelowMin.event.sceneId, null);
  const glanceAboveMax = talkOnesided(["onesided_glance"], 45, 42);
  assert.equal(glanceAboveMax.event.sceneId, null);

  const obliviousOk = talkOnesided(["onesided_oblivious"], 30, 50);
  assert.equal(obliviousOk.event.type, "fieldTalk");
  assert.equal(obliviousOk.event.sceneId, "onesided_oblivious");
  assert.deepEqual(obliviousOk.event.pair, ["player", "sena"]);
  const obliviousReversed = talkOnesided(["onesided_oblivious"], 50, 30);
  assert.equal(obliviousReversed.event.type, "action");
  assert.equal(obliviousReversed.event.sceneId, null);
});

test("c が必要な場面は同席の監督がいる時だけ選ばれ c の台詞が展開される", () => {
  const data = dataWithScenes(["ensemble_coach_note"]);
  const together = configSenaMinatoClub();
  const state = engine.createNewGame(data, together.seed);
  state.tick = together.tick;
  state.feelings["player|sena|affinity"] = 77;
  state.feelings["sena|player|affinity"] = 77;
  const beforeMinato = {};
  for (const [key, value] of Object.entries(state.feelings)) {
    if (key.includes("minato")) beforeMinato[key] = value;
  }
  const result = engine.performAction(data, state, { type: "talk", place: "部室" });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "ensemble_coach_note");
  assert.deepEqual(result.event.pair, ["player", "sena"]);
  assert.equal(result.event.lines.length, 5);
  assert.deepEqual(
    result.event.lines.map((line) => line.speaker),
    ["player", "minato", "sena", "minato", "player"],
  );
  for (const line of result.event.lines) {
    assertNoPlaceholderToken(line.text);
  }
  assert.ok(result.event.lines[0].text.includes("橘ミナト"));
  assert.ok(result.event.lines[0].text.includes("瀬名ユキ"));
  assert.ok(result.event.lines[1].text.includes("橘ミナト"));
  assert.ok(result.event.lines[1].text.includes("私"));
  const scene = data.scenes[0];
  assertEffectsMatch(
    result.event.effects,
    expectedFieldTalkEffects(data, state, scene, "player", "sena"),
  );
  assert.ok(result.event.effects.every((rec) => rec.from !== "minato" && rec.to !== "minato"));
  for (const [key, value] of Object.entries(beforeMinato)) {
    assert.equal(result.state.feelings[key], value);
  }
  assert.ok(Array.isArray(result.state.pairHistory["player|sena"]));
  assert.equal(result.state.pairHistory["player|sena"].length, 1);
  assert.deepEqual(result.state.lastEffects, result.event.effects);
  assert.deepEqual(result.event.statChanges, {});
  assert.equal(result.state.tick, together.tick + 1);

  const alone = configSenaSoloClub();
  const aloneState = engine.createNewGame(data, alone.seed);
  aloneState.tick = alone.tick;
  aloneState.feelings["player|sena|affinity"] = 77;
  aloneState.feelings["sena|player|affinity"] = 77;
  const aloneResult = engine.performAction(data, aloneState, { type: "talk", place: "部室" });
  assert.equal(aloneResult.ok, true);
  assert.equal(aloneResult.event.type, "action");
  assert.equal(aloneResult.event.sceneId, null);
  assert.equal(aloneResult.state.tick, alone.tick + 1);
  assert.deepEqual(aloneResult.state.feelings, aloneState.feelings);
  assert.deepEqual(aloneResult.state.pairHistory, {});
});

test("needs_shared_event は pairHistory 無しでは選ばれ有りでは最新 summary を past_event に使う", () => {
  const data = dataWithScenes(["share_secret_witnessed"]);
  const cfg = configSenaSoloClub();
  const noHistoryState = engine.createNewGame(data, cfg.seed);
  noHistoryState.tick = cfg.tick;
  const noHistory = engine.performAction(data, noHistoryState, { type: "talk", place: "部室" });
  assert.equal(noHistory.ok, true);
  assert.equal(noHistory.event.type, "action");
  assert.equal(noHistory.event.sceneId, null);
  assert.equal(noHistory.state.tick, cfg.tick + 1);
  assert.deepEqual(noHistory.state.feelings, noHistoryState.feelings);
  assert.deepEqual(noHistory.state.pairHistory, {});

  const withHistoryState = engine.createNewGame(data, cfg.seed);
  withHistoryState.tick = cfg.tick;
  withHistoryState.pairHistory = {
    "player|sena": [
      { tick: 0, place: "部室", summary: "旧履歴マーカー" },
      { tick: 1, place: "屋上", summary: "最新の共有イベント" },
    ],
  };
  const snapshot = clone(withHistoryState);
  const result = engine.performAction(data, withHistoryState, { type: "talk", place: "部室" });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "share_secret_witnessed");
  assert.deepEqual(result.event.pair, ["player", "sena"]);
  for (const line of result.event.lines) {
    assertNoPlaceholderToken(line.text);
  }
  assert.ok(result.event.lines.some((line) => line.text.includes("最新の共有イベント")));
  assert.ok(result.event.lines.every((line) => !line.text.includes("旧履歴マーカー")));
  const scene = data.scenes[0];
  assertEffectsMatch(
    result.event.effects,
    expectedFieldTalkEffects(data, snapshot, scene, "player", "sena"),
  );
  assert.equal(result.state.feelings["player|sena|romance"], 31);
  assert.equal(result.state.feelings["sena|player|romance"], 30);
  assert.equal(result.state.pairHistory["player|sena"].length, 3);
  const lastHistory = result.state.pairHistory["player|sena"][2];
  assert.equal(lastHistory.tick, cfg.tick);
  assert.equal(lastHistory.place, "部室");
  assert.equal(result.state.sceneLastUsed["player|sena|share_secret_witnessed"], cfg.tick);
});

test("requiresAll は story.flags と pairFlags の和集合で満たされ場所移動と setsFlag が反映される", () => {
  const data = dataWithScenes(["pre_match_vow"]);
  const cfg = cachedConfig(
    "arenaSingleAtZero",
    (locations) => NPC_IDS.filter((id) => locations[id] === "アリーナ控室").length === 1,
    [0],
  );
  const npc = NPC_IDS.find((id) => cfg.locations[id] === "アリーナ控室");
  assert.ok(npc);
  const key = pairKey("player", npc);
  const makeBase = () => {
    const s = engine.createNewGame(data, cfg.seed);
    s.tick = cfg.tick;
    s.feelings[`player|${npc}|affinity`] = 60;
    s.feelings[`${npc}|player|affinity`] = 60;
    return s;
  };
  const baseState = makeBase();
  const scene = data.scenes[0];
  const expected = expectedFieldTalkEffects(data, baseState, scene, "player", npc);

  const noFlagState = makeBase();
  const noFlag = engine.performAction(data, noFlagState, { type: "talk", place: "アリーナ控室" });
  assert.equal(noFlag.ok, true);
  assert.equal(noFlag.event.type, "action");
  assert.equal(noFlag.event.sceneId, null);
  assert.equal(noFlag.state.tick, cfg.tick + 1);
  assert.equal(noFlag.state.locations.player, "アリーナ控室");
  assert.deepEqual(noFlag.state.feelings, baseState.feelings);

  const storyFlagState = makeBase();
  storyFlagState.story.flags.push("助言済み");
  const storyFlag = engine.performAction(data, storyFlagState, {
    type: "talk",
    place: "アリーナ控室",
  });
  assert.equal(storyFlag.ok, true);
  assert.equal(storyFlag.event.type, "fieldTalk");
  assert.equal(storyFlag.event.sceneId, "pre_match_vow");
  assert.deepEqual(storyFlag.event.pair, ["player", npc]);
  assert.equal(storyFlag.state.locations.player, "アリーナ控室");
  assertEffectsMatch(storyFlag.event.effects, expected);
  assert.ok(storyFlag.state.pairFlags[key].includes("誓い"));
  assert.equal(
    storyFlag.state.sceneLastUsed[`${pairKey("player", npc)}|pre_match_vow`],
    cfg.tick,
  );

  const pairFlagState = makeBase();
  pairFlagState.pairFlags[key] = ["助言済み"];
  const pairFlag = engine.performAction(data, pairFlagState, {
    type: "talk",
    place: "アリーナ控室",
  });
  assert.equal(pairFlag.ok, true);
  assert.equal(pairFlag.event.type, "fieldTalk");
  assert.equal(pairFlag.event.sceneId, "pre_match_vow");
  assert.ok(pairFlag.state.pairFlags[key].includes("誓い"));
});

test("time 条件は現在の時間帯スロットと一致する時だけ場面を選ぶ", () => {
  const data = dataWithScenes(["post_match_promise"]);
  const predicate = (locations) =>
    NPC_IDS.filter((id) => locations[id] === "アリーナ控室").length === 1;
  const evening = cachedConfig("arenaSingleEvening", predicate, [2, 6, 10, 14]);
  const night = cachedConfig("arenaSingleNight", predicate, [3, 7, 11, 15]);
  assert.equal(engine.slotLabel(data, { tick: evening.tick }), "夕方");
  assert.equal(engine.slotLabel(data, { tick: night.tick }), "夜");
  const npc = NPC_IDS.find((id) => evening.locations[id] === "アリーナ控室");
  assert.ok(npc);

  const eveningState = engine.createNewGame(data, evening.seed);
  eveningState.tick = evening.tick;
  eveningState.feelings[`player|${npc}|affinity`] = 70;
  eveningState.feelings[`${npc}|player|affinity`] = 70;
  eveningState.story.flags.push("誓い");
  const eveningResult = engine.performAction(data, eveningState, {
    type: "talk",
    place: "アリーナ控室",
  });
  assert.equal(eveningResult.ok, true);
  assert.equal(eveningResult.event.type, "fieldTalk");
  assert.equal(eveningResult.event.sceneId, "post_match_promise");
  assert.equal(eveningResult.event.tick, evening.tick);
  assert.deepEqual(eveningResult.event.pair, ["player", npc]);

  const nightNpc = NPC_IDS.find((id) => night.locations[id] === "アリーナ控室");
  assert.ok(nightNpc);
  const nightState = engine.createNewGame(data, night.seed);
  nightState.tick = night.tick;
  nightState.feelings[`player|${nightNpc}|affinity`] = 70;
  nightState.feelings[`${nightNpc}|player|affinity`] = 70;
  nightState.story.flags.push("誓い");
  const nightResult = engine.performAction(data, nightState, {
    type: "talk",
    place: "アリーナ控室",
  });
  assert.equal(nightResult.ok, true);
  assert.equal(nightResult.event.type, "action");
  assert.equal(nightResult.event.sceneId, null);
  assert.equal(nightResult.state.tick, night.tick + 1);
});

function dataWithSyntheticScene(overrides) {
  const data = freshData();
  data.scenes = [
    {
      id: "synth_scene",
      label: "合成場面",
      minPrimary: 0,
      maxPrimary: 100,
      places: ["部室"],
      requiresAll: [],
      requiresAny: [],
      forbids: [],
      needsSharedEvent: false,
      lines: [{ speaker: "a", text: "{a}" }],
      linesVariants: [],
      effects: { primary: 1, secondary: 0 },
      effectsByAxis: {},
      ...overrides,
    },
  ];
  return data;
}

test("requiresAny と forbids は pairFlags と story.flags の和集合に適用される", () => {
  const data = dataWithSyntheticScene({ requiresAny: ["FLAG_A", "FLAG_B"], forbids: ["FLAG_NG"] });
  const cfg = configSenaSoloClub();
  const key = "player|sena";

  const none = talkAtConfig(data, cfg, "部室");
  assert.equal(none.ok, true);
  assert.equal(none.event.type, "action");
  assert.equal(none.event.sceneId, null);

  const storyOk = talkAtConfig(data, cfg, "部室", (state) => {
    state.story.flags.push("FLAG_A");
  });
  assert.equal(storyOk.event.type, "fieldTalk");
  assert.equal(storyOk.event.sceneId, "synth_scene");

  const pairOk = talkAtConfig(data, cfg, "部室", (state) => {
    state.pairFlags[key] = ["FLAG_B"];
  });
  assert.equal(pairOk.event.type, "fieldTalk");
  assert.equal(pairOk.event.sceneId, "synth_scene");

  const storyForbid = talkAtConfig(data, cfg, "部室", (state) => {
    state.story.flags.push("FLAG_A", "FLAG_NG");
  });
  assert.equal(storyForbid.event.type, "action");
  assert.equal(storyForbid.event.sceneId, null);

  const pairForbid = talkAtConfig(data, cfg, "部室", (state) => {
    state.pairFlags[key] = ["FLAG_A", "FLAG_NG"];
  });
  assert.equal(pairForbid.event.type, "action");
  assert.equal(pairForbid.event.sceneId, null);
});

test("fresh 優先で直近使用した場面を避け未使用候補を選ぶ", () => {
  const data = dataWithScenes(["greeting_warm", "tease"]);
  const cfg = configSenaSoloClub();
  const recentGreeting = engine.createNewGame(data, cfg.seed);
  recentGreeting.tick = cfg.tick;
  recentGreeting.sceneLastUsed = { "player|sena|greeting_warm": cfg.tick };
  const pickedFresh = engine.performAction(data, recentGreeting, { type: "talk", place: "部室" });
  assert.equal(pickedFresh.ok, true);
  assert.equal(pickedFresh.event.type, "fieldTalk");
  assert.equal(pickedFresh.event.sceneId, "tease");
  assert.equal(pickedFresh.state.sceneLastUsed["player|sena|tease"], cfg.tick);

  const bothRecentState = engine.createNewGame(data, cfg.seed);
  bothRecentState.tick = cfg.tick;
  bothRecentState.sceneLastUsed = {
    "player|sena|greeting_warm": cfg.tick,
    "player|sena|tease": cfg.tick,
  };
  const first = engine.performAction(data, bothRecentState, { type: "talk", place: "部室" });
  const second = engine.performAction(data, bothRecentState, { type: "talk", place: "部室" });
  assert.deepEqual(first, second);
  assert.equal(first.event.type, "fieldTalk");
  assert.ok(["greeting_warm", "tease"].includes(first.event.sceneId));

  const singleData = dataWithScenes(["greeting_warm"]);
  const singleState = engine.createNewGame(singleData, cfg.seed);
  singleState.tick = cfg.tick;
  singleState.sceneLastUsed = { "player|sena|greeting_warm": cfg.tick };
  const fallback = engine.performAction(singleData, singleState, { type: "talk", place: "部室" });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.event.type, "fieldTalk");
  assert.equal(fallback.event.sceneId, "greeting_warm");
});

test("台詞はプレースホルダを置換し by_character と inner を保持する", () => {
  const data = dataWithSyntheticScene({
    id: "synth_lines",
    needsSharedEvent: true,
    cRole: "監督",
    lines: [
      { speaker: "narrator", text: "（{place}に{a}と{b}と{c}）" },
      {
        speaker: "a",
        text: "基本A {a_first}/{a}",
        inner: true,
        by_character: { player: "{a_first}専用::{b_honorific}/{b}", sena: "使われない" },
      },
      {
        speaker: "b",
        text: "基本B {b_first}",
        by_character: { sena: "ユキ専用::{b_first}::{b_honorific}::{a}" },
      },
      { speaker: "c", text: "{c}「{c_first} {c_catch}」" },
      { speaker: "a", text: "口癖A={a_catch} 口癖B={b_catch}" },
      {
        speaker: "b",
        text: "基本C {place}",
        by_character: { player: "一致しない上書き" },
      },
      { speaker: "narrator", text: "固定ナレーション {past_event}" },
    ],
    linesVariants: [],
    effects: { primary: 1, secondary: 2 },
    effectsByAxis: { romance: 1 },
  });
  const cfg = configSenaMinatoClub();
  const state = engine.createNewGame(data, cfg.seed);
  state.tick = cfg.tick;
  state.pairHistory = {
    "player|sena": [{ tick: 0, place: "部室", summary: "履歴マーカー" }],
  };
  const snapshot = clone(state);
  const result = engine.performAction(data, state, { type: "talk", place: "部室" });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "synth_lines");
  assert.deepEqual(result.event.pair, ["player", "sena"]);
  assert.deepEqual(result.event.lines, [
    { speaker: "narrator", text: "（部室に蒼井ハヤトと瀬名ユキと橘ミナト）" },
    { speaker: "player", text: "俺専用::さん/瀬名ユキ", inner: true },
    { speaker: "sena", text: "ユキ専用::私::さん::蒼井ハヤト" },
    { speaker: "minato", text: "橘ミナト「私 短く言うわね」" },
    { speaker: "player", text: "口癖A=よし、やるぞ 口癖B=大丈夫、任せて" },
    { speaker: "sena", text: "基本C 部室" },
    { speaker: "narrator", text: "固定ナレーション 履歴マーカー" },
  ]);
  for (const line of result.event.lines) {
    assertNoPlaceholderToken(line.text);
  }
  assert.equal(Boolean(result.event.lines[0].inner), false);
  assert.equal(result.event.lines[1].inner, true);
  assert.equal(Boolean(result.event.lines[2].inner), false);
  assertEffectsMatch(
    result.event.effects,
    expectedFieldTalkEffects(data, snapshot, data.scenes[0], "player", "sena"),
  );
  assert.equal(result.state.feelings["player|sena|affinity"], 51);
  assert.equal(result.state.feelings["sena|player|affinity"], 52);
  assert.equal(result.state.feelings["player|sena|romance"], 31);
  assert.equal(result.state.feelings["sena|player|romance"], 30);
  assert.equal(result.state.feelings["player|minato|affinity"], 50);
  assert.equal(result.state.feelings["minato|player|affinity"], 50);
});

function expandSimpleLineTokens(text, data, a, b, place) {
  const charA = charById(data, a);
  const charB = charById(data, b);
  return text
    .replaceAll("{a_first}", charA.firstPerson)
    .replaceAll("{b_first}", charB.firstPerson)
    .replaceAll("{a}", charA.name)
    .replaceAll("{b}", charB.name)
    .replaceAll("{place}", place);
}

test("実データの greeting_first は候補内の台詞をトークン置換順どおり展開する", () => {
  const data = dataWithScenes(["greeting_first"]);
  const cfg = configSenaSoloClub();
  const state = engine.createNewGame(data, cfg.seed);
  state.tick = cfg.tick;
  state.feelings["player|sena|affinity"] = 25;
  state.feelings["sena|player|affinity"] = 25;
  const snapshot = clone(state);
  const result = engine.performAction(data, state, { type: "talk", place: "部室" });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "greeting_first");
  assert.deepEqual(result.event.pair, ["player", "sena"]);
  const scene = data.scenes[0];
  const choices = [scene.lines, ...scene.linesVariants];
  const expectedChoices = choices.map((choice) =>
    choice.map((line) => ({
      speaker: line.speaker === "a" ? "player" : line.speaker === "b" ? "sena" : line.speaker,
      text: expandSimpleLineTokens(line.text, data, "player", "sena", "部室"),
    })),
  );
  assert.ok(
    expectedChoices.some((expected) => JSON.stringify(expected) === JSON.stringify(result.event.lines)),
  );
  for (const line of result.event.lines) {
    assertNoPlaceholderToken(line.text);
    assert.equal(line.text.includes("_first"), false);
    assert.equal(line.text.includes("_honorific"), false);
    assert.equal(line.text.includes("_catch"), false);
  }
  assertEffectsMatch(
    result.event.effects,
    expectedFieldTalkEffects(data, snapshot, scene, "player", "sena"),
  );
});

// --- AC-G12: final battle ---

test("finalBattleResult は数式どおり計算し power 59/60 境界と Math.round を扱う", () => {
  const data = freshData();
  const base = engine.createNewGame(data, 1);
  for (const id of NPC_IDS) {
    base.feelings[`player|${id}|affinity`] = 50;
    base.feelings[`player|${id}|trust`] = 50;
    base.feelings[`${id}|player|affinity`] = 100;
    base.feelings[`${id}|player|trust`] = 100;
  }

  const atEightyEight = clone(base);
  atEightyEight.stats = { skill: 88, stamina: 20, funds: 0, gearLv: 0 };
  assert.deepEqual(engine.finalBattleResult(data, atEightyEight, [0, 0, 0]), {
    power: 59,
    threshold: 60,
    won: false,
    avgTiming: 0,
    avgBond: 50,
  });

  const atEightyNine = clone(base);
  atEightyNine.stats = { skill: 89, stamina: 20, funds: 0, gearLv: 0 };
  const roundedUp = engine.finalBattleResult(data, atEightyNine, [0, 0, 0]);
  assert.equal(roundedUp.power, 60);
  assert.equal(roundedUp.won, true);
  assert.equal(roundedUp.threshold, 60);

  const atNinety = clone(base);
  atNinety.stats = { skill: 90, stamina: 20, funds: 0, gearLv: 0 };
  assert.deepEqual(engine.finalBattleResult(data, atNinety, [0, 0, 0]), {
    power: 60,
    threshold: 60,
    won: true,
    avgTiming: 0,
    avgBond: 50,
  });

  const lowStamina = clone(atNinety);
  lowStamina.stats.stamina = 19;
  const staminaPenalty = engine.finalBattleResult(data, lowStamina, [0, 0, 0]);
  assert.equal(staminaPenalty.power, 50);
  assert.equal(staminaPenalty.won, false);

  const fractional = engine.finalBattleResult(data, atEightyEight, [0, 0, 1]);
  assert.equal(fractional.avgTiming, 1 / 3);
  assert.equal(fractional.power, Math.round(88 * 0.5 + (1 / 3) * 0.3 + 0 + 50 * 0.2 + 5));

  const custom = clone(base);
  custom.feelings["player|minato|affinity"] = 40;
  custom.feelings["player|minato|trust"] = 50;
  custom.feelings["player|sena|affinity"] = 50;
  custom.feelings["player|sena|trust"] = 50;
  custom.feelings["player|akagi|affinity"] = 60;
  custom.feelings["player|akagi|trust"] = 40;
  custom.feelings["player|kurogane_jr|affinity"] = 70;
  custom.feelings["player|kurogane_jr|trust"] = 30;
  custom.feelings["minato|player|affinity"] = 0;
  custom.feelings["minato|player|trust"] = 0;
  custom.stats = { skill: 33, stamina: 19, funds: 1000, gearLv: 2 };
  assert.deepEqual(engine.finalBattleResult(data, custom, [10, 20, 30]), {
    power: 35,
    threshold: 60,
    won: false,
    avgTiming: 20,
    avgBond: 48.75,
  });
});

test("finalBattleResult は不正な timingScores に TypeError か RangeError を投げる", () => {
  const data = freshData();
  const state = engine.createNewGame(data, 1);
  const check = (timingScores) => {
    assert.throws(
      () => engine.finalBattleResult(data, state, timingScores),
      (error) => error instanceof TypeError || error instanceof RangeError,
    );
  };
  check([0, 0]);
  check([0, 0, 0, 0]);
  check("abc");
  check(null);
  check(undefined);
  check({});
  check([0, 0, -1]);
  check([0, 0, 101]);
  check([0, 0, NaN]);
  check([0, 0, Infinity]);
  check([0, 0, "50"]);
  check([0, 0, null]);
});

test("applyFinalBattle は finalDone・tick・勝敗フラグ・イベントを契約どおり更新する", () => {
  const data = freshData();
  const state = engine.createNewGame(data, 1);
  state.tick = 18;
  state.story.flags = ["物語開始", "決勝戦開始"];
  state.locations.player = "商店街";
  const stateSnapshot = JSON.stringify(state);
  const dataSnapshot = JSON.stringify(data);
  const result = engine.applyFinalBattle(data, state, [0, 0, 1]);
  assert.equal(JSON.stringify(state), stateSnapshot);
  assert.equal(JSON.stringify(data), dataSnapshot);
  assert.equal(Object.hasOwn(result, "ok"), false);
  assert.deepEqual(Object.keys(result).sort(), ["event", "result", "state"]);
  assert.equal(result.state.finalDone, true);
  assert.equal(result.state.tick, 20);
  assert.ok(result.state.story.flags.includes("決勝戦開始"));
  assert.equal(result.state.story.flags.includes("決勝勝利"), false);
  assert.deepEqual(result.result, engine.finalBattleResult(data, state, [0, 0, 1]));
  assert.equal(result.event.type, "finalBattle");
  assert.equal(result.event.actionType, "final");
  assert.equal(result.event.title, "日本一決定戦");
  assert.ok(Array.isArray(result.event.lines) && result.event.lines.length >= 1);
  for (const line of result.event.lines) {
    assert.equal(line.speaker, "narrator");
    assert.equal(typeof line.text, "string");
    assert.ok(line.text.length > 0);
  }
  assert.deepEqual(result.event.effects, []);
  assert.deepEqual(result.event.statChanges, {});
  assert.equal(result.event.place, "商店街");
  assert.equal(result.event.tick, 18);
  assert.deepEqual(result.event.result, result.result);
  assert.equal(result.state.log.length, 1);
  assert.equal(result.state.log[0].tick, 18);
  assert.equal(typeof result.state.log[0].type, "string");
  assert.equal(typeof result.state.log[0].text, "string");

  const early = engine.createNewGame(data, 1);
  early.tick = 5;
  early.locations.player = "ゲーセン";
  assert.equal(engine.needsFinalBattle(early), false);
  const earlyResult = engine.applyFinalBattle(data, early, [50, 50, 50]);
  assert.equal(Object.hasOwn(earlyResult, "ok"), false);
  assert.equal(earlyResult.state.finalDone, true);
  assert.equal(earlyResult.state.tick, 20);
  assert.equal(earlyResult.event.place, "ゲーセン");
  assert.equal(earlyResult.event.tick, 5);
  assert.equal(earlyResult.state.story.flags.includes("決勝勝利"), false);

  const late = engine.createNewGame(data, 1);
  late.tick = 25;
  late.locations.player = "屋上";
  const lateResult = engine.applyFinalBattle(data, late, [0, 0, 0]);
  assert.equal(lateResult.state.finalDone, true);
  assert.equal(lateResult.state.tick, 25);
  assert.equal(lateResult.event.tick, 25);
  assert.equal(lateResult.event.place, "屋上");

  const winState = engine.createNewGame(data, 1);
  winState.tick = 18;
  winState.story.flags = ["物語開始", "決勝戦開始"];
  winState.stats = { skill: 100, stamina: 80, funds: 2000, gearLv: 5 };
  const winResult = engine.applyFinalBattle(data, winState, [100, 100, 100]);
  assert.equal(winResult.result.won, true);
  assert.equal(winResult.state.finalDone, true);
  assert.equal(winResult.state.tick, 20);
  assert.equal(winResult.state.story.flags.filter((flag) => flag === "決勝勝利").length, 1);
  const winAgain = engine.applyFinalBattle(data, winResult.state, [100, 100, 100]);
  assert.equal(winAgain.result.won, true);
  assert.equal(winAgain.state.story.flags.filter((flag) => flag === "決勝勝利").length, 1);
});

function assertNeedsFinalBattleTable() {
  const data = freshData();
  for (const finished of [false, true]) {
    for (const finalDone of [false, true]) {
      for (const tick of [17, 18]) {
        for (const hasFlag of [false, true]) {
          const state = engine.createNewGame(data, 1);
          state.tick = tick;
          state.finalDone = finalDone;
          state.story = {
            ...state.story,
            finished,
            flags: hasFlag ? ["物語開始", "決勝戦開始"] : ["物語開始"],
          };
          const expected = !finished && !finalDone && tick >= 18 && hasFlag;
          const actual = engine.needsFinalBattle(state);
          assert.equal(typeof actual, "boolean");
          assert.equal(actual, expected);
        }
      }
    }
  }
}

test("needsFinalBattle は4条件の真偽表どおりに判定する", () => {
  assertNeedsFinalBattleTable();
});

// --- AC-G13: save/load ---

function assertDeserializeRejected(data, raw) {
  let result;
  assert.doesNotThrow(() => {
    result = engine.deserializeState(data, raw);
  });
  assert.equal(result.ok, false);
  assert.equal(result.state, undefined);
}

function stateWithoutKey(state, key) {
  const copy = clone(state);
  delete copy[key];
  return copy;
}

function stateWithMutation(state, mutate) {
  const copy = clone(state);
  mutate(copy);
  return copy;
}

function assertAllMissingKeysRejected(data, state) {
  for (const key of Object.keys(state)) {
    assertDeserializeRejected(data, stateWithoutKey(state, key));
  }
}

test("serializeState と deserializeState は round-trip し deep clone を返す", () => {
  const data = freshData();
  let state = engine.createNewGame(data, 2);
  state = engine.pumpStory(data, state).state;
  state = engine.performAction(data, state, { type: "talk", place: "部室" }).state;
  state = engine.performAction(data, state, { type: "work", precision: 50 }).state;
  state.stats.gearLv = 2;
  state.finalDone = true;
  state.pairFlags["player|sena"] = ["本音を共有"];
  const snapshot = JSON.stringify(state);

  const serialized = engine.serializeState(state);
  assert.equal(typeof serialized, "string");
  assert.deepEqual(JSON.parse(serialized), state);
  assert.equal(JSON.stringify(state), snapshot);

  const fromString = engine.deserializeState(data, serialized);
  assert.equal(fromString.ok, true);
  assert.deepEqual(fromString.state, state);

  const rawObject = clone(state);
  const objectSnapshot = JSON.stringify(rawObject);
  const fromObject = engine.deserializeState(data, rawObject);
  assert.equal(fromObject.ok, true);
  assert.deepEqual(fromObject.state, state);
  assert.notEqual(fromObject.state, rawObject);

  fromObject.state.locations.player = "屋上";
  fromObject.state.feelings["player|sena|affinity"] = 1;
  fromObject.state.story.flags.push("追加フラグ");
  fromObject.state.log.push({ tick: 0, type: "x", text: "y" });
  assert.equal(JSON.stringify(rawObject), objectSnapshot);
  const again = engine.deserializeState(data, rawObject);
  assert.equal(again.ok, true);
  assert.deepEqual(again.state, state);
  assert.equal(JSON.stringify(rawObject), objectSnapshot);
});

test("deserializeState は不正データを例外なしで ok:false と state:undefined で拒否する", () => {
  const data = freshData();
  const state = engine.createNewGame(data, 1);
  const dataSnapshot = JSON.stringify(data);

  assertDeserializeRejected(data, "{");
  assertDeserializeRejected(data, "");
  assertDeserializeRejected(data, "null");
  assertDeserializeRejected(data, "[]");
  assertDeserializeRejected(data, "123");
  assertDeserializeRejected(data, "{}");
  assertDeserializeRejected(data, null);
  assertDeserializeRejected(data, undefined);
  assertDeserializeRejected(data, 42);
  assertDeserializeRejected(data, true);
  assertDeserializeRejected(data, []);
  assertDeserializeRejected(data, {});
  assertAllMissingKeysRejected(data, state);

  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.version = 2; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.version = "1"; }));
  assertDeserializeRejected(data, JSON.stringify(stateWithMutation(state, (s) => { s.version = 2; })));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.playerId = "ghost"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.locations.ghost = "部室"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { delete s.locations.sena; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.locations.sena = "月面"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.feelings["player|sena|weird"] = 50; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.feelings["ghost|sena|affinity"] = 50; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.feelings.badkey = 50; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.feelings["player|sena|affinity"] = 101; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.feelings["player|sena|affinity"] = -1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.feelings["player|sena|affinity"] = "50"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.tick = -1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.tick = 1.5; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.tick = "1"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.seed = "1"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.skill = 101; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.skill = -1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.stamina = 101; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.funds = -1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.gearLv = 6; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.story.flags = "物語開始"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.story.used = {}; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.story.lastFired = []; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.story.finished = "false"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.pairFlags = []; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.pairFlags["player|sena"] = "x"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.lastEffects = {}; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.log = {}; }));
  assert.equal(JSON.stringify(data), dataSnapshot);
});

// --- AC-G9: role-based direction selection (synthetic scenes) ---

test("aRole が npc だけ一致する場面は [npc, player] 向きに反転して選ばれる", () => {
  const data = dataWithSyntheticScene({
    id: "role_a_only_npc",
    aRole: "マネージャー",
    lines: [
      { speaker: "a", text: "{a}" },
      { speaker: "b", text: "{b}" },
    ],
    effects: { primary: 2, secondary: 1 },
    effectsByAxis: {},
  });
  const cfg = configSenaSoloClub();
  const state = engine.createNewGame(data, cfg.seed);
  state.tick = cfg.tick;
  const snapshot = clone(state);
  const result = engine.performAction(data, state, { type: "talk", place: "部室" });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "role_a_only_npc");
  assert.deepEqual(result.event.pair, ["sena", "player"]);
  assert.deepEqual(result.event.lines, [
    { speaker: "sena", text: "瀬名ユキ" },
    { speaker: "player", text: "蒼井ハヤト" },
  ]);
  assertEffectsMatch(
    result.event.effects,
    expectedFieldTalkEffects(data, snapshot, data.scenes[0], "sena", "player"),
  );
});

test("aRole と bRole が両方の向きで満たせる場合と未指定の場合は [player, npc] を優先する", () => {
  const cfg = configSenaSoloClub();
  const defaultData = dataWithSyntheticScene({ id: "role_default" });
  const defaultResult = talkAtConfig(defaultData, cfg, "部室");
  assert.equal(defaultResult.ok, true);
  assert.equal(defaultResult.event.type, "fieldTalk");
  assert.equal(defaultResult.event.sceneId, "role_default");
  assert.deepEqual(defaultResult.event.pair, ["player", "sena"]);

  const bothData = dataWithSyntheticScene({ id: "role_both", aRole: "選手", bRole: "選手" });
  const sena = bothData.characters.find((character) => character.id === "sena");
  assert.ok(sena);
  sena.role = "選手";
  const bothResult = talkAtConfig(bothData, cfg, "部室");
  assert.equal(bothResult.ok, true);
  assert.equal(bothResult.event.type, "fieldTalk");
  assert.equal(bothResult.event.sceneId, "role_both");
  assert.deepEqual(bothResult.event.pair, ["player", "sena"]);
});

test("bRole は b 側の役割で判定され一致時は選ばれ不一致時は選ばれない", () => {
  const cfg = configSenaSoloClub();
  const matchData = dataWithSyntheticScene({ id: "role_b_match", bRole: "マネージャー" });
  const match = talkAtConfig(matchData, cfg, "部室");
  assert.equal(match.ok, true);
  assert.equal(match.event.type, "fieldTalk");
  assert.equal(match.event.sceneId, "role_b_match");
  assert.deepEqual(match.event.pair, ["player", "sena"]);

  const mismatchData = dataWithSyntheticScene({ id: "role_b_mismatch", bRole: "監督" });
  const mismatchState = engine.createNewGame(mismatchData, cfg.seed);
  mismatchState.tick = cfg.tick;
  const mismatch = engine.performAction(mismatchData, mismatchState, {
    type: "talk",
    place: "部室",
  });
  assert.equal(mismatch.ok, true);
  assert.equal(mismatch.event.type, "action");
  assert.equal(mismatch.event.sceneId, null);
  assert.equal(mismatch.state.tick, cfg.tick + 1);
  assert.deepEqual(mismatch.state.feelings, mismatchState.feelings);

  const reverseData = dataWithSyntheticScene({ id: "role_b_reverse", bRole: "選手" });
  const reverse = talkAtConfig(reverseData, cfg, "部室");
  assert.equal(reverse.ok, true);
  assert.equal(reverse.event.type, "fieldTalk");
  assert.equal(reverse.event.sceneId, "role_b_reverse");
  assert.deepEqual(reverse.event.pair, ["sena", "player"]);
});

test("fresh の直近窓は tick=last+3 では非fresh、tick=last+4 では fresh になる", () => {
  const data = dataWithScenes(["greeting_warm", "tease"]);
  const cfg = cachedConfig(
    "senaSoloClubAtTick10",
    (locations) => locations.sena === "部室" && locations.minato !== "部室",
    [10],
  );
  const nonFreshState = engine.createNewGame(data, cfg.seed);
  nonFreshState.tick = cfg.tick;
  nonFreshState.sceneLastUsed = {
    "player|sena|greeting_warm": cfg.tick - 3,
    "player|sena|tease": 0,
  };
  const nonFresh = engine.performAction(data, nonFreshState, { type: "talk", place: "部室" });
  assert.equal(nonFresh.ok, true);
  assert.equal(nonFresh.event.type, "fieldTalk");
  assert.equal(nonFresh.event.sceneId, "tease");
  assert.equal(nonFresh.state.sceneLastUsed["player|sena|tease"], cfg.tick);
  assert.equal(nonFresh.state.sceneLastUsed["player|sena|greeting_warm"], cfg.tick - 3);

  const freshState = engine.createNewGame(data, cfg.seed);
  freshState.tick = cfg.tick;
  freshState.sceneLastUsed = {
    "player|sena|greeting_warm": cfg.tick - 4,
    "player|sena|tease": cfg.tick,
  };
  const fresh = engine.performAction(data, freshState, { type: "talk", place: "部室" });
  assert.equal(fresh.ok, true);
  assert.equal(fresh.event.type, "fieldTalk");
  assert.equal(fresh.event.sceneId, "greeting_warm");
  assert.equal(fresh.state.sceneLastUsed["player|sena|greeting_warm"], cfg.tick);
  assert.equal(fresh.state.sceneLastUsed["player|sena|tease"], cfg.tick);
});

test("c_role が無くても話者 c や {c} トークンがある場面は c を必要と判定する", () => {
  const solo = configSenaSoloClub();
  const speakerCData = dataWithSyntheticScene({
    id: "c_speaker_no_role",
    lines: [
      { speaker: "a", text: "{a}" },
      { speaker: "c", text: "{c}" },
    ],
  });
  const speakerCSolo = talkAtConfig(speakerCData, solo, "部室");
  assert.equal(speakerCSolo.ok, true);
  assert.equal(speakerCSolo.event.type, "action");
  assert.equal(speakerCSolo.event.sceneId, null);
  assert.equal(speakerCSolo.state.tick, solo.tick + 1);

  const tokenCData = dataWithSyntheticScene({
    id: "c_token_no_role",
    lines: [{ speaker: "a", text: "{a}は{c}を呼んだ" }],
  });
  const tokenCSolo = talkAtConfig(tokenCData, solo, "部室");
  assert.equal(tokenCSolo.ok, true);
  assert.equal(tokenCSolo.event.type, "action");
  assert.equal(tokenCSolo.event.sceneId, null);

  const baselineData = dataWithSyntheticScene({ id: "c_baseline" });
  const baseline = talkAtConfig(baselineData, solo, "部室");
  assert.equal(baseline.ok, true);
  assert.equal(baseline.event.type, "fieldTalk");
  assert.equal(baseline.event.sceneId, "c_baseline");

  const together = configSenaMinatoClub();
  const speakerCTogether = talkAtConfig(speakerCData, together, "部室");
  assert.equal(speakerCTogether.ok, true);
  assert.equal(speakerCTogether.event.type, "fieldTalk");
  assert.equal(speakerCTogether.event.sceneId, "c_speaker_no_role");
  assert.equal(speakerCTogether.event.pair[0], "player");
  assert.equal(speakerCTogether.event.lines.length, 2);
  assert.equal(speakerCTogether.event.lines[0].speaker, "player");
  assert.equal(speakerCTogether.event.lines[0].text, "蒼井ハヤト");
  const cSpeaker = speakerCTogether.event.lines[1].speaker;
  assert.ok(cSpeaker === "minato" || cSpeaker === "sena");
  assert.equal(speakerCTogether.event.pair.includes(cSpeaker), false);
  assert.equal(speakerCTogether.event.lines[1].text, charName(speakerCData, cSpeaker));
});

// --- sample-game-hardening: RULES contract and UI duplication guard ---

const EXPECTED_RULES = {
  STAT_MAX: 100,
  PRACTICE_GAIN: 9,
  PRACTICE_GAIN_LOW: 3,
  PRACTICE_LOW_STAMINA: 20,
  PRACTICE_STAMINA_COST: 12,
  REST_GAIN: 30,
  GEAR_COST: 1200,
  GEAR_MAX: 5,
  WORK_BASE: 700,
  WORK_PER_PRECISION: 8,
  WORK_STAMINA_COST: 14,
  FINAL_THRESHOLD: 60,
  FRESH_WINDOW: 4,
  LOG_MAX: 50,
  LAST_EFFECTS_MAX: 20,
};

test("engine.RULES は凍結され design 記載の15キーと厳密一致する", () => {
  assert.equal(typeof engine.RULES, "object");
  assert.notEqual(engine.RULES, null);
  assert.equal(Object.isFrozen(engine.RULES), true);
  assert.equal(Object.keys(engine.RULES).length, 15);
  assert.deepEqual(Object.keys(engine.RULES).sort(), Object.keys(EXPECTED_RULES).sort());
  assert.deepEqual(engine.RULES, EXPECTED_RULES);
});

test("RULES の値は各アクションの挙動と一致する", () => {
  const data = freshData();
  const rules = engine.RULES;

  const practiceStartSkill = 10;
  const normal = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.skill = practiceStartSkill;
    s.stats.stamina = rules.PRACTICE_LOW_STAMINA;
  }).result;
  const expectedNormalSkill = Math.min(
    rules.STAT_MAX,
    practiceStartSkill + rules.PRACTICE_GAIN,
  );
  const expectedNormalStamina = Math.max(
    0,
    rules.PRACTICE_LOW_STAMINA - rules.PRACTICE_STAMINA_COST,
  );
  assert.equal(normal.ok, true);
  assert.equal(normal.state.stats.skill, expectedNormalSkill);
  assert.equal(normal.state.stats.stamina, expectedNormalStamina);
  assert.deepEqual(normal.event.statChanges, {
    skill: expectedNormalSkill - practiceStartSkill,
    stamina: expectedNormalStamina - rules.PRACTICE_LOW_STAMINA,
  });

  const lowStaminaStart = rules.PRACTICE_LOW_STAMINA - 1;
  const low = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.skill = practiceStartSkill;
    s.stats.stamina = lowStaminaStart;
  }).result;
  const expectedLowSkill = Math.min(
    rules.STAT_MAX,
    practiceStartSkill + rules.PRACTICE_GAIN_LOW,
  );
  const expectedLowStamina = Math.max(0, lowStaminaStart - rules.PRACTICE_STAMINA_COST);
  assert.equal(low.ok, true);
  assert.equal(low.state.stats.skill, expectedLowSkill);
  assert.equal(low.state.stats.stamina, expectedLowStamina);
  assert.deepEqual(low.event.statChanges, {
    skill: expectedLowSkill - practiceStartSkill,
    stamina: expectedLowStamina - lowStaminaStart,
  });

  const capped = performActionFrom(data, { type: "practice" }, (s) => {
    s.stats.skill = rules.STAT_MAX;
    s.stats.stamina = rules.PRACTICE_LOW_STAMINA;
  }).result;
  assert.equal(capped.ok, true);
  assert.equal(capped.state.stats.skill, rules.STAT_MAX);
  assert.equal(capped.event.statChanges.skill, 0);

  const restStart = 0;
  const rested = performActionFrom(data, { type: "rest" }, (s) => {
    s.stats.stamina = restStart;
  }).result;
  const expectedRestStamina = Math.min(rules.STAT_MAX, restStart + rules.REST_GAIN);
  assert.equal(rested.ok, true);
  assert.equal(rested.state.stats.stamina, expectedRestStamina);
  assert.deepEqual(rested.event.statChanges, { stamina: expectedRestStamina - restStart });

  const restNearCapStart = rules.STAT_MAX - 1;
  const restedNearCap = performActionFrom(data, { type: "rest" }, (s) => {
    s.stats.stamina = restNearCapStart;
  }).result;
  assert.equal(restedNearCap.ok, true);
  assert.equal(restedNearCap.state.stats.stamina, rules.STAT_MAX);
  assert.deepEqual(restedNearCap.event.statChanges, {
    stamina: rules.STAT_MAX - restNearCapStart,
  });

  const gearStartFunds = rules.GEAR_COST;
  const gearStartLv = rules.GEAR_MAX - 1;
  const geared = performActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = gearStartFunds;
    s.stats.gearLv = gearStartLv;
  }).result;
  assert.equal(geared.ok, true);
  assert.equal(geared.state.stats.funds, gearStartFunds - rules.GEAR_COST);
  assert.equal(geared.state.stats.gearLv, gearStartLv + 1);
  assert.equal(geared.state.stats.gearLv, rules.GEAR_MAX);
  assert.deepEqual(geared.event.statChanges, { funds: -rules.GEAR_COST, gearLv: 1 });

  assertRejectedActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = rules.GEAR_COST - 1;
    s.stats.gearLv = 0;
  });
  assertRejectedActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = rules.GEAR_COST;
    s.stats.gearLv = rules.GEAR_MAX;
  });

  const precision = 37.25;
  const workStartFunds = 500;
  const workStartStamina = rules.WORK_STAMINA_COST + 5;
  const worked = performActionFrom(data, { type: "work", precision }, (s) => {
    s.stats.funds = workStartFunds;
    s.stats.stamina = workStartStamina;
  }).result;
  const expectedGain =
    rules.WORK_BASE + Math.round(precision * rules.WORK_PER_PRECISION);
  const expectedWorkStamina = Math.max(0, workStartStamina - rules.WORK_STAMINA_COST);
  assert.equal(worked.ok, true);
  assert.equal(worked.state.stats.funds, workStartFunds + expectedGain);
  assert.equal(worked.state.stats.stamina, expectedWorkStamina);
  assert.deepEqual(worked.event.statChanges, {
    funds: expectedGain,
    stamina: expectedWorkStamina - workStartStamina,
  });
});

test("UI の main.js は RULES を参照しルール由来の数値リテラルを複製しない", () => {
  const source = fs.readFileSync(MAIN_JS_PATH, "utf8");
  assert.equal(/\bRULES\b/.test(source), true, "main.js が RULES を参照する");
  assert.equal(
    /(?<![0-9.])1200(?![0-9.])/.test(source),
    false,
    "ルール由来の数値リテラル 1200 が含まれない",
  );
  for (const literal of ["実力 +9", "体力 -12", "体力 +30", "体力 -14", "¥700"]) {
    assert.equal(source.includes(literal), false, `ルール由来の数値 ${literal} が含まれない`);
  }
});

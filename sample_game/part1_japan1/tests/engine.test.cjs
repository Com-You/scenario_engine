"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const DATA = require("../src/game_data.js");
const FULL_CONTENT = require("../src/game_content.js");
const CAST = require("../src/game_cast.js");
const ENDINGS = require("../src/game_endings.js");
const engine = require("../src/engine.js");
const MAIN_JS_PATH = path.join(__dirname, "..", "src", "main.js");

const DATA_CHAR_IDS = DATA.characters.map((character) => character.id);
const NPC_IDS = DATA_CHAR_IDS.filter((id) => id !== "player");
const AXIS_NAMES = ["affinity", "trust", "romance"];
const AXIS_INITIAL = { affinity: 50, trust: 45, romance: 30 };

const clone = (value) => JSON.parse(JSON.stringify(value));

const CONTENT = clone(FULL_CONTENT);
CONTENT.extraScenes = [];

const freshData = () => clone(DATA);
const freshContent = () => clone(CONTENT);
const freshFullContent = () => clone(FULL_CONTENT);
const freshCast = () => clone(CAST);
const freshEndings = () => clone(ENDINGS);

function buildCtx(options = {}) {
  const context = {
    data: options.data ?? freshData(),
    content: options.content ?? freshContent(),
    cast: options.cast ?? freshCast(),
    endings: options.endings ?? freshEndings(),
  };
  if (options.meta !== undefined) context.meta = options.meta;
  return context;
}

const freshCtx = () => buildCtx();
const newGame = (ctx = freshCtx(), seed = 1) => engine.createNewGame(ctx, seed);

const STATE_KEYS = [
  "version",
  "seed",
  "tick",
  "playerId",
  "chapter",
  "phase",
  "locations",
  "feelings",
  "pairFlags",
  "pairHistory",
  "sceneLastUsed",
  "story",
  "stats",
  "match",
  "bracket",
  "decisions",
  "chapterGoals",
  "matchCount",
  "forceStory",
  "supportUsed",
  "lastEffects",
  "log",
  "world",
  "arcs",
  "routeFlags",
  "endingKey",
];

const RULES_KEYS = [
  "STAT_MAX",
  "PRACTICE_GAIN",
  "PRACTICE_GAIN_LOW",
  "PRACTICE_LOW_STAMINA",
  "PRACTICE_STAMINA_COST",
  "REST_GAIN",
  "GEAR_COST",
  "GEAR_MAX",
  "WORK_BASE",
  "WORK_PER_PRECISION",
  "WORK_STAMINA_COST",
  "FRESH_WINDOW",
  "LOG_MAX",
  "LAST_EFFECTS_MAX",
  "SUPPORT_MIN",
  "MATCH_THRESHOLDS",
  "MATCH_ROUNDS",
  "SUPPORT_POWER_BONUS",
  "FINAL_WORDS_BONUS",
  "RANK_S_GAP",
  "RANK_A_GAP",
  "CHAPTER_COUNT",
  "RENKEI_AFFINITY",
  "RENKEI_TRUST",
  "RENKEI_STAMINA_COST",
  "CHOUSEI_STAMINA_GAIN",
  "CHOUSEI_SKILL_GAIN",
  "GAUGE_PERIOD_MS",
  "WORLD_LOG_MAX",
  "WORLD_EVENTS_PER_TICK",
  "WORLD_PAIRS_MAX",
  "RUMOR_SPREAD_MAX",
  "RUMOR_CHANCE",
  "RUMOR_TTL",
  "PAIR_COOLDOWN",
  "WORLD_EVENT_CHANCE",
  "ARC_STAGES",
  "PAIR_DRAMA_GAP",
  "PAIR_DRAMA_BOND",
  "INTENT_RECENT_TICKS",
  "INTENT_PENALTY",
  "INTENT_REPEAT_PENALTY",
  "INTENT_JITTER",
  "INTENT_CONTEXT_RECENT",
  "ENDING_REGISTRY_MIN",
  "SAVE_SLOTS",
  "READ_LINES_MAX",
  "BACKLOG_MAX",
  "STATE_MAX_BYTES",
  "DAY_MOODS",
  "NG_PLUS_MIN_CLEARS",
];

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
  FRESH_WINDOW: 4,
  LOG_MAX: 50,
  LAST_EFFECTS_MAX: 20,
  SUPPORT_MIN: 55,
  MATCH_THRESHOLDS: { region: 40, semi: 55, final: 60 },
  MATCH_ROUNDS: { region: 1, semi: 2, final: 3 },
  SUPPORT_POWER_BONUS: 6,
  FINAL_WORDS_BONUS: 3,
  RANK_S_GAP: 15,
  RANK_A_GAP: 5,
  CHAPTER_COUNT: 3,
  RENKEI_AFFINITY: 2,
  RENKEI_TRUST: 2,
  RENKEI_STAMINA_COST: 8,
  CHOUSEI_STAMINA_GAIN: 12,
  CHOUSEI_SKILL_GAIN: 2,
  GAUGE_PERIOD_MS: 1600,
  WORLD_LOG_MAX: 80,
  WORLD_EVENTS_PER_TICK: 2,
  WORLD_PAIRS_MAX: 6,
  RUMOR_SPREAD_MAX: 3,
  RUMOR_CHANCE: 40,
  RUMOR_TTL: 3,
  PAIR_COOLDOWN: 4,
  WORLD_EVENT_CHANCE: 60,
  ARC_STAGES: 3,
  PAIR_DRAMA_GAP: 25,
  PAIR_DRAMA_BOND: 70,
  INTENT_RECENT_TICKS: 2,
  INTENT_PENALTY: 20,
  INTENT_REPEAT_PENALTY: 8,
  INTENT_JITTER: 7,
  INTENT_CONTEXT_RECENT: 5,
  ENDING_REGISTRY_MIN: 18,
  SAVE_SLOTS: 3,
  READ_LINES_MAX: 5000,
  BACKLOG_MAX: 200,
  STATE_MAX_BYTES: 128 * 1024,
  DAY_MOODS: 5,
  NG_PLUS_MIN_CLEARS: 1,
};

const EMPTY_META = {
  seenEndings: [],
  seenVignettes: [],
  readLineIds: [],
  clears: 0,
  cards: [],
  titles: [],
  secretsOpened: {},
  hiddenLinesSeen: [],
};

const INITIAL_INTENTS = {
  minato: { kind: "rest", target: null },
  akagi: { kind: "rest", target: null },
  sena: { kind: "rest", target: null },
  kurogane_jr: { kind: "rest", target: null },
};

const DEFAULT_SETTINGS = {
  volume: 80,
  muted: false,
  textSpeed: "normal",
  auto: false,
  skipRead: false,
  fontScale: "m",
  reducedMotion: "auto",
};

function metaFrom(overrides = {}) {
  return { ...clone(EMPTY_META), ...overrides };
}

function parseMeta(overrides = {}) {
  return engine.parseMeta(JSON.stringify(metaFrom(overrides)));
}

function pairKey(a, b) {
  return [a, b].sort().join("|");
}

function charById(data, id) {
  const found = data.characters.find((character) => character.id === id);
  assert.ok(found, `キャラ ${id} が存在する`);
  return found;
}

function charName(data, id) {
  return charById(data, id).name;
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

function assertEffectsMatch(actual, expectedRecords) {
  assert.ok(Array.isArray(actual));
  assert.equal(actual.length, expectedRecords.length);
  assert.deepEqual(effectsMap(actual), effectsMap(expectedRecords));
}

function assertNoPlaceholderToken(text) {
  assert.equal(/\{[A-Za-z_]+\}/.test(text), false, `未解決トークンが残っている: ${text}`);
}

function setBasePlayerFeelings(state, overrides = {}) {
  for (const id of NPC_IDS) {
    state.feelings[`player|${id}|affinity`] = 50;
    state.feelings[`player|${id}|trust`] = 45;
    state.feelings[`player|${id}|romance`] = 30;
  }
  for (const [key, value] of Object.entries(overrides)) state.feelings[key] = value;
}

function setZeroBond(state) {
  for (const id of NPC_IDS) {
    state.feelings[`player|${id}|affinity`] = 0;
    state.feelings[`player|${id}|trust`] = 0;
    state.feelings[`player|${id}|romance`] = 0;
  }
}

function dataWithScenes(ids) {
  const data = freshData();
  data.scenes = data.scenes.filter((scene) => ids.includes(scene.id));
  return data;
}

function emptyStoryData(data = freshData()) {
  const copy = clone(data);
  copy.story = { ...copy.story, beats: [] };
  return copy;
}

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

function stateAtTick(seed, tick, options = {}) {
  const ctx = buildCtx(options);
  const state = newGame(ctx, seed);
  state.tick = tick;
  return { ctx, state };
}

function neutralScheduleCast() {
  const cast = freshCast();
  for (const id of NPC_IDS) {
    cast[id].traits = { social: 0, caring: 0, rivalry: 0, reserve: 0, diligent: 0 };
  }
  return cast;
}

const SCHEDULE_CTX = buildCtx({ cast: neutralScheduleCast() });
const LOCATION_CACHE = new Map();

// 全 NPC を rest 意図に固定した cast で advanceWorld すると、契約上 practice/rest は
// スケジュールの場所を保つため、各 seed/tick のスケジュール配置を公開 API から得られる。
function locationsAt(seed, tick) {
  const key = `${seed}:${tick}`;
  if (!LOCATION_CACHE.has(key)) {
    const state = newGame(SCHEDULE_CTX, seed);
    state.tick = tick;
    LOCATION_CACHE.set(key, engine.advanceWorld(SCHEDULE_CTX, state).locations);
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
  return cachedConfig(
    "senaSoloClub",
    (l) => l.sena === "部室" && NPC_IDS.filter((id) => l[id] === "部室").length === 1,
  );
}
function configSenaMinatoClub() {
  return cachedConfig(
    "senaMinatoClub",
    (l) =>
      l.sena === "部室" &&
      l.minato === "部室" &&
      NPC_IDS.filter((id) => l[id] === "部室").length === 2,
  );
}
function configMinatoSoloClub() {
  return cachedConfig(
    "minatoSoloClub",
    (l) => l.minato === "部室" && NPC_IDS.filter((id) => l[id] === "部室").length === 1,
  );
}
function configMinatoNotRoof() {
  return cachedConfig("minatoNotRoof", (l) => l.minato !== "屋上");
}
function configSenaNotClub() {
  return cachedConfig("senaNotClub", (l) => l.sena !== "部室");
}
function configNoNpcClub() {
  return cachedConfig("noNpcClub", (l) => NPC_IDS.every((id) => l[id] !== "部室"));
}

function talkFromState(data, seed, tick, place, mutate, content = CONTENT, locations = null) {
  const ctx = buildCtx({ data, content });
  let state = newGame(ctx, seed);
  state.tick = tick;
  if (locations) state.locations = clone(locations);
  if (mutate) mutate(state);
  return engine.performAction(ctx, state, { type: "talk", place });
}

function talkAtConfig(data, config, place, mutate, content = CONTENT) {
  return talkFromState(
    data,
    config.seed,
    config.tick,
    place,
    mutate,
    content,
    config.locations,
  );
}

function performActionFrom(ctx, action, mutate) {
  const state = newGame(ctx, 1);
  if (mutate) mutate(state);
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(ctx, state, action);
  assert.equal(JSON.stringify(state), snapshot, "入力 state は非破壊");
  return { result, original: clone(state) };
}

function assertRejectedAction(result, originalState) {
  assert.equal(result.ok, false);
  assert.equal(typeof result.error, "string");
  assert.ok(result.error.length > 0);
  assert.deepEqual(result.state, originalState);
  assert.equal(result.event, undefined);
}

function assertRejectedActionFrom(ctx, action, mutate) {
  const { result, original } = performActionFrom(ctx, action, mutate);
  assertRejectedAction(result, original);
  assert.equal(result.state.tick, original.tick);
  return result;
}

function makeMatchState(kind, mutate) {
  const ctx = freshCtx();
  const state = newGame(ctx);
  state.chapter = 3;
  state.tick = kind === "region" ? 6 : kind === "semi" ? 10 : 18;
  state.bracket = {
    region: kind === "region" ? "pending" : "won",
    semi: kind === "semi" ? "pending" : kind === "final" ? "won" : "pending",
    final: "pending",
  };
  state.decisions = {
    semi: kind === "region" ? null : "silent",
    yuki: "dodge",
    final: null,
  };
  if (kind === "final") state.story.flags = ["物語開始", "決勝戦開始"];
  state.supportUsed = [];
  if (mutate) mutate(state);
  return { ctx, state };
}

function runMatch(ctx, state, kind, strategy, scores) {
  const started = engine.startMatch(ctx, state, kind);
  assert.equal(started.ok, true, started.error);
  let current = engine.chooseStrategy(started.state, strategy);
  assert.equal(current.ok, true, current.error);
  current = current.state;
  for (const score of scores) {
    const submitted = engine.submitTiming(ctx, current, score);
    assert.equal(submitted.ok, true, submitted.error);
    current = submitted.state;
  }
  const finished = engine.finishMatch(ctx, current);
  return {
    started,
    finished,
    state: finished.state,
    event: finished.event,
    result: finished.result,
  };
}

// --- state v3, RULES, helpers ---

test("createNewGame は v3 の26キー初期状態を返す", () => {
  const ctx = freshCtx();
  const state = newGame(ctx, 1);
  assert.deepEqual(Object.keys(state).sort(), [...STATE_KEYS].sort());
  assert.equal(STATE_KEYS.length, 26);
  assert.equal(state.version, 3);
  assert.equal(state.seed, 1);
  assert.equal(state.tick, 0);
  assert.equal(state.playerId, "player");
  assert.equal(state.chapter, 0);
  assert.equal(state.phase, "action");
  assert.deepEqual(Object.keys(state.locations).sort(), [...DATA_CHAR_IDS].sort());
  assert.equal(state.locations.player, "部室");
  for (const id of NPC_IDS) {
    assert.ok(CAST[id].schedule.includes(state.locations[id]), `${id} はスケジュール内`);
  }
  assert.equal(Object.keys(state.feelings).length, DATA_CHAR_IDS.length * (DATA_CHAR_IDS.length - 1) * 3);
  for (const from of DATA_CHAR_IDS) {
    for (const to of DATA_CHAR_IDS) {
      if (from === to) continue;
      for (const [axis, initial] of Object.entries(AXIS_INITIAL)) {
        assert.equal(state.feelings[`${from}|${to}|${axis}`], initial);
      }
    }
  }
  assert.deepEqual(state.pairFlags, {});
  assert.deepEqual(state.pairHistory, {});
  assert.deepEqual(state.sceneLastUsed, {});
  assert.deepEqual(state.story, { flags: ["物語開始"], used: [], lastFired: {}, finished: false });
  assert.deepEqual(state.stats, { skill: 20, stamina: 80, funds: 2000, gearLv: 0 });
  assert.equal(state.match, null);
  assert.deepEqual(state.bracket, { region: "pending", semi: "pending", final: "pending" });
  assert.deepEqual(state.decisions, { semi: null, yuki: null, final: null });
  assert.deepEqual(state.chapterGoals, { talk: 0, practice: 0, gear: 0 });
  assert.equal(state.matchCount, 0);
  assert.equal(state.forceStory, false);
  assert.deepEqual(state.supportUsed, []);
  assert.deepEqual(state.lastEffects, []);
  assert.deepEqual(state.log, []);
  assert.equal("ending" in state, false);
  assert.equal(state.endingKey, null);
  assert.deepEqual(state.world, {
    lastTick: -1,
    log: [],
    mood: 0,
    pairCooldown: {},
    intents: INITIAL_INTENTS,
    intentsFixedTick: null,
  });
  assert.deepEqual(state.arcs, { minato: 0, sena: 0, akagi: 0, kurogane_jr: 0 });
  assert.deepEqual(state.routeFlags, {
    minato_notebook: false,
    sena_tired: false,
    akagi_confession: false,
    ren_past: false,
  });
  assert.deepEqual(engine.createNewGame(ctx), state);
});

test("createNewGame は入力 ctx を破壊せず独立した状態を返す", () => {
  const ctx = freshCtx();
  const dataSnapshot = JSON.stringify(ctx.data);
  const contentSnapshot = JSON.stringify(ctx.content);
  const castSnapshot = JSON.stringify(ctx.cast);
  const endingsSnapshot = JSON.stringify(ctx.endings);
  const first = engine.createNewGame(ctx, 3);
  first.stats.skill = 99;
  first.story.flags.push("追加");
  first.world.log.push({ id: 1 });
  first.arcs.minato = 2;
  assert.equal(JSON.stringify(ctx.data), dataSnapshot);
  assert.equal(JSON.stringify(ctx.content), contentSnapshot);
  assert.equal(JSON.stringify(ctx.cast), castSnapshot);
  assert.equal(JSON.stringify(ctx.endings), endingsSnapshot);
  const second = engine.createNewGame(ctx, 3);
  assert.deepEqual(second.stats, { skill: 20, stamina: 80, funds: 2000, gearLv: 0 });
  assert.deepEqual(second.story.flags, ["物語開始"]);
  assert.equal(second.world.log.length, 0);
  assert.equal(second.arcs.minato, 0);
});

test("ctx の必須フィールド欠落は例外になる", () => {
  const state = newGame();
  assert.throws(() => engine.createNewGame({ data: freshData() }, 1));
  assert.throws(() => engine.resolveTick({ data: freshData() }, state));
  assert.throws(() => engine.advanceWorld({ data: freshData() }, state));
  assert.throws(() => engine.performAction({ data: freshData() }, state, { type: "rest" }));
  assert.throws(() => engine.startMatch({ data: freshData() }, state, "region"));
  assert.throws(() => engine.resolveEnding({ data: freshData() }, state));
});

test("engine.RULES は凍結され設計の固定キーと厳密一致する", () => {
  assert.equal(typeof engine.RULES, "object");
  assert.notEqual(engine.RULES, null);
  assert.equal(Object.isFrozen(engine.RULES), true);
  assert.equal(Object.keys(engine.RULES).length, RULES_KEYS.length);
  assert.deepEqual(Object.keys(engine.RULES).sort(), [...RULES_KEYS].sort());
  assert.deepEqual(engine.RULES, EXPECTED_RULES);
  assert.equal(engine.RULES.STATE_MAX_BYTES, 128 * 1024);
  assert.equal(engine.RULES.WORLD_LOG_MAX, 80);
});

test("slotLabel・dayLabel・getRelationship・moodOf が契約どおり動く", () => {
  const data = freshData();
  const state = newGame(buildCtx({ data }));
  const expectedLabels = [
    [0, "午前", "1日目"],
    [1, "午後", "1日目"],
    [3, "夜", "1日目"],
    [4, "午前", "2日目"],
    [7, "夜", "2日目"],
    [8, "午前", "3日目"],
    [19, "夜", "5日目"],
  ];
  for (const [tick, slot, day] of expectedLabels) {
    const placed = clone(state);
    placed.tick = tick;
    assert.equal(engine.slotLabel(data, placed), slot);
    assert.equal(engine.dayLabel(data, placed), day);
  }
  assert.equal(engine.getRelationship(state, "player", "minato", "affinity"), 50);
  assert.equal(engine.getRelationship(state, "player", "minato", "trust"), 45);
  assert.equal(engine.getRelationship(state, "player", "minato", "romance"), 30);
  state.feelings["player|sena|trust"] = 77;
  assert.equal(engine.getRelationship(state, "player", "sena", "trust"), 77);
  assert.equal(engine.getRelationship(state, "sena", "player", "trust"), 45);
  delete state.feelings["player|akagi|affinity"];
  assert.equal(engine.getRelationship(state, "player", "akagi", "affinity"), 50);
  assert.equal(engine.getRelationship(state, "ghost", "player", "affinity"), 50);

  assert.equal(engine.moodOf(state, "sena"), "穏やか");
  state.lastEffects = [
    { from: "player", to: "minato", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
  ];
  assert.equal(engine.moodOf(state, "sena"), "上機嫌");
  assert.equal(engine.moodOf(state, "akagi"), "穏やか");
  state.lastEffects = [
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
    { from: "sena", to: "player", axis: "trust", delta: -3, before: 45, after: 42 },
  ];
  assert.equal(engine.moodOf(state, "sena"), "不機嫌");
  assert.equal(engine.moodOf(state, "player"), "不機嫌");
  state.lastEffects = [{ from: "player", to: "sena", axis: "romance", delta: 0, before: 30, after: 30 }];
  assert.equal(engine.moodOf(state, "sena"), "穏やか");
});

test("chapterInfo と chapterGoalsMet が章ごとの目標を返し範囲外は空にフォールバックする", () => {
  const state = newGame();
  assert.deepEqual(engine.chapterInfo({ ...clone(state), chapter: 0 }), {
    chapter: 0,
    title: "",
    goals: { talk: 0, practice: 0, gear: 0 },
  });
  const ch1 = { ...clone(state), chapter: 1, chapterGoals: { talk: 1, practice: 1, gear: 0 } };
  assert.deepEqual(engine.chapterInfo(ch1), {
    chapter: 1,
    title: CONTENT.chapters["1"].title,
    goals: { talk: 1, practice: 1, gear: 0 },
  });
  assert.equal(engine.chapterGoalsMet(ch1), true);
  assert.equal(engine.chapterGoalsMet({ ...ch1, chapterGoals: { talk: 1, practice: 0, gear: 0 } }), false);
  const ch2 = { ...clone(state), chapter: 2, chapterGoals: { talk: 2, practice: 0, gear: 1 } };
  assert.deepEqual(engine.chapterInfo(ch2).goals, { talk: 2, practice: 0, gear: 1 });
  assert.equal(engine.chapterGoalsMet(ch2), true);
  assert.deepEqual(engine.chapterInfo({ ...clone(state), chapter: 4 }), {
    chapter: 4,
    title: "",
    goals: { talk: 0, practice: 0, gear: 0 },
  });
  assert.equal(engine.chapterGoalsMet({ ...clone(state), chapter: 4 }), false);
});

test("UI の main.js は RULES を参照し規則数値リテラル 1200/1600 を複製しない", () => {
  const source = fs.readFileSync(MAIN_JS_PATH, "utf8");
  assert.equal(/\bRULES\b/.test(source), true, "main.js が RULES を参照する");
  assert.equal(/(?<![0-9.])1200(?![0-9.])/.test(source), false, "1200 リテラルが無い");
  assert.equal(/(?<![0-9.])1600(?![0-9.])/.test(source), false, "1600 リテラルが無い");
  for (const literal of ["実力 +9", "体力 -12", "体力 +30", "体力 -14", "¥700"]) {
    assert.equal(source.includes(literal), false, `ルール由来の数値 ${literal} が無い`);
  }
});

// --- resolveTick / story / chapter ---

test("章カードは tick と world を進めずに 1→2→3 と進み目標をリセットする", () => {
  const ctx = freshCtx();
  const initial = newGame(ctx);
  const snapshot = JSON.stringify(initial);
  const first = engine.resolveTick(ctx, initial);
  assert.equal(JSON.stringify(initial), snapshot);
  assert.equal(first.event.type, "chapter");
  assert.equal(first.event.chapter, 1);
  assert.equal(first.event.title, CONTENT.chapters["1"].title);
  assert.equal(first.event.text, CONTENT.chapters["1"].text);
  assert.deepEqual(first.event.goals, { talk: 1, practice: 1, gear: 0 });
  assert.equal(first.state.chapter, 1);
  assert.equal(first.state.tick, 0);
  assert.equal(first.state.world.lastTick, 0);
  assert.deepEqual(first.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });

  const beforeSecond = newGame(ctx);
  beforeSecond.chapter = 1;
  beforeSecond.tick = 8;
  beforeSecond.world.lastTick = 8;
  beforeSecond.chapterGoals = { talk: 1, practice: 1, gear: 0 };
  const second = engine.resolveTick(ctx, beforeSecond);
  assert.equal(second.event.type, "chapter");
  assert.equal(second.event.chapter, 2);
  assert.equal(second.state.tick, 8);
  assert.equal(second.state.chapter, 2);
  assert.deepEqual(second.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });

  const beforeThird = newGame(ctx);
  beforeThird.chapter = 2;
  beforeThird.tick = 16;
  beforeThird.world.lastTick = 16;
  beforeThird.chapterGoals = { talk: 2, practice: 0, gear: 1 };
  const third = engine.resolveTick(ctx, beforeThird);
  assert.equal(third.event.type, "chapter");
  assert.equal(third.event.chapter, 3);
  assert.equal(third.state.tick, 16);
  assert.equal(third.state.chapter, 3);
  assert.deepEqual(third.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });
});

test("resolveTick は先頭で world を更新し、章カード→p1_01→自由行動待ちの順に tick を扱う", () => {
  const ctx = freshCtx();
  const data = ctx.data;
  const initial = newGame(ctx);
  const initialSnapshot = JSON.stringify(initial);
  const chapterResult = engine.resolveTick(ctx, initial);
  assert.equal(JSON.stringify(initial), initialSnapshot);
  assert.equal(chapterResult.event.type, "chapter");
  assert.equal(chapterResult.state.chapter, 1);
  assert.equal(chapterResult.state.tick, 0);
  assert.equal(chapterResult.state.world.lastTick, 0);
  assert.ok(chapterResult.state.world.log.length > 0);

  const storyResult = engine.resolveTick(ctx, chapterResult.state);
  assert.equal(storyResult.event.type, "story");
  assert.equal(storyResult.event.beatId, "p1_01_opening");
  assert.equal(storyResult.event.kind, "fixed");
  assert.equal(storyResult.event.title, "ストーリー");
  assert.equal(storyResult.event.tick, 0);
  assert.deepEqual([...storyResult.event.flagsSet].sort(), ["予選前夜", "日常期間"].sort());
  assert.equal(storyResult.state.tick, 1);
  assert.ok(storyResult.state.story.flags.includes("予選前夜"));
  assert.ok(storyResult.state.story.flags.includes("日常期間"));
  assert.equal(storyResult.state.story.lastFired.p1_01_opening, 0);
  assert.equal(storyResult.state.feelings["player|sena|affinity"], 52);
  assert.equal(storyResult.state.feelings["player|akagi|affinity"], 51);
  assert.equal(storyResult.state.feelings["player|minato|trust"], 46);

  const waiting = clone(storyResult.state);
  waiting.tick = 3;
  waiting.world.lastTick = 3;
  const waitingSnapshot = JSON.stringify(waiting);
  const freeWait = engine.resolveTick(ctx, waiting);
  assert.equal(freeWait.event, null);
  assert.equal(freeWait.state.tick, 3);
  assert.equal(freeWait.state.world.lastTick, 3);
  assert.equal(JSON.stringify(waiting), waitingSnapshot);
  assert.equal(data.story.beats.length, 16);
});

test("resolveTick は forceStory と章目標の物語優先で tick を消費し forceStory を戻す", () => {
  const ctx = freshCtx();
  const base = newGame(ctx);
  const withStoryFlags = (state, flags) => {
    state.story = {
      flags: ["物語開始", ...flags],
      used: ["p1_01_opening"],
      lastFired: { p1_01_opening: 0 },
      finished: false,
    };
  };
  const forced = clone(base);
  forced.chapter = 1;
  forced.tick = 3;
  forced.world.lastTick = 3;
  withStoryFlags(forced, ["予選前夜"]);
  forced.forceStory = true;
  const forcedResult = engine.resolveTick(ctx, forced);
  assert.equal(forcedResult.event.type, "story");
  assert.equal(forcedResult.event.beatId, "p1_02_morning_prep");
  assert.equal(forcedResult.event.tick, 3);
  assert.equal(forcedResult.state.tick, 4);
  assert.equal(forcedResult.state.forceStory, false);

  const goal = clone(base);
  goal.chapter = 1;
  goal.tick = 3;
  goal.world.lastTick = 3;
  goal.chapterGoals = { talk: 1, practice: 1, gear: 0 };
  withStoryFlags(goal, ["予選前夜"]);
  const goalResult = engine.resolveTick(ctx, goal);
  assert.equal(goalResult.event.type, "story");
  assert.equal(goalResult.event.beatId, "p1_02_morning_prep");
  assert.equal(goalResult.state.tick, 4);
});

test("resolveTick の場所 Beat p1_16 は屋上・同席・trust 境界 46 で発火する", () => {
  const data = freshData();
  data.story = {
    ...data.story,
    beats: data.story.beats.filter((beat) => beat.id === "p1_16_rooftop_bonus"),
  };
  const ctx = buildCtx({ data });
  const roofConfig = cachedConfig("minatoRoofAtTick12", (l) => l.minato === "屋上", [12]);
  const make = (trust) => {
    const state = newGame(ctx, roofConfig.seed);
    state.chapter = 2;
    state.tick = 12;
    state.world.lastTick = 12;
    state.bracket = { region: "won", semi: "won", final: "pending" };
    state.decisions = { semi: "silent", yuki: "dodge", final: null };
    state.story = { flags: ["物語開始", "準決勝突破"], used: [], lastFired: {}, finished: false };
    state.locations = clone(roofConfig.locations);
    state.locations.player = "屋上";
    state.feelings["player|minato|trust"] = trust;
    return state;
  };
  const fired = engine.resolveTick(ctx, make(46));
  assert.equal(fired.event.type, "story");
  assert.equal(fired.event.beatId, "p1_16_rooftop_bonus");
  assert.equal(fired.event.kind, "special");
  assert.equal(fired.state.tick, 13);
  assert.ok(fired.state.story.flags.includes("屋上の約束"));
  assert.equal(fired.state.locations.player, "屋上");

  const low = engine.resolveTick(ctx, make(45));
  assert.equal(low.event, null);
  assert.equal(low.state.tick, 12);
});

test("resolveTick は試合予定を優先し region 戦を tick 消費なしで開始する", () => {
  const ctx = freshCtx();
  const due = newGame(ctx);
  due.chapter = 1;
  due.tick = 6;
  due.world.lastTick = 6;
  due.chapterGoals = { talk: 1, practice: 1, gear: 0 };
  due.story = {
    flags: ["物語開始", "予選前夜"],
    used: ["p1_01_opening"],
    lastFired: { p1_01_opening: 0 },
    finished: false,
  };
  const snapshot = JSON.stringify(due);
  const result = engine.resolveTick(ctx, due);
  assert.equal(JSON.stringify(due), snapshot);
  assert.equal(result.event.type, "match");
  assert.equal(result.event.stage, "start");
  assert.equal(result.event.kind, "region");
  assert.equal(result.state.tick, 6);
  assert.equal(result.state.match.kind, "region");
  assert.equal(result.state.story.flags.includes("朝練"), false);
});

test("resolveTick は決勝戦開始フラグが無いときストーリーを先に消化し startMatch は決勝を拒否する", () => {
  const only8 = freshData();
  only8.story = {
    ...only8.story,
    beats: only8.story.beats.filter((beat) => beat.id === "p1_08_final_prep"),
  };
  const ctx = buildCtx({ data: only8 });
  const state = newGame(ctx, 1);
  state.chapter = 3;
  state.tick = 18;
  state.world.lastTick = 18;
  state.bracket = { region: "won", semi: "won", final: "pending" };
  state.decisions = { semi: "silent", yuki: "dodge", final: "minato" };
  state.story = {
    flags: ["物語開始", "ユキの支え"],
    used: [],
    lastFired: {},
    finished: false,
  };
  const result = engine.resolveTick(ctx, state);
  assert.equal(result.event.type, "story");
  assert.equal(result.event.beatId, "p1_08_final_prep");
  assert.equal(result.state.tick, 19);
  assert.equal(result.state.match, null);

  const blocked = newGame(ctx);
  blocked.chapter = 3;
  blocked.tick = 18;
  blocked.bracket = { region: "won", semi: "won", final: "pending" };
  blocked.decisions = { semi: "silent", yuki: "dodge", final: "minato" };
  blocked.story = { flags: ["物語開始"], used: [], lastFired: {}, finished: false };
  assert.equal(engine.needsMatch(blocked), null);
  const rejected = engine.startMatch(ctx, blocked, "final");
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.state, blocked);
});

test("resolveTick は決勝戦開始フラグ付きなら決勝 match を tick 消費なしで開始する", () => {
  const ctx = buildCtx({ data: emptyStoryData() });
  const state = newGame(ctx);
  state.chapter = 3;
  state.tick = 18;
  state.world.lastTick = 18;
  state.bracket = { region: "won", semi: "won", final: "pending" };
  state.decisions = { semi: "silent", yuki: "dodge", final: "minato" };
  state.story = { flags: ["物語開始", "決勝戦開始"], used: [], lastFired: {}, finished: false };
  assert.equal(engine.needsMatch(state), "final");
  const result = engine.resolveTick(ctx, state);
  assert.equal(result.event.type, "match");
  assert.equal(result.event.stage, "start");
  assert.equal(result.event.kind, "final");
  assert.equal(result.state.tick, 18);
});

test("pumpStory は最初に p1_01 を発火し null では tick を消費せず入力を壊さない", () => {
  const ctx = freshCtx();
  const state = newGame(ctx);
  const snapshot = JSON.stringify(state);
  const result = engine.pumpStory(ctx, state);
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.event.type, "story");
  assert.equal(result.event.beatId, "p1_01_opening");
  assert.equal(result.event.kind, "fixed");
  assert.equal(result.event.title, "ストーリー");
  assert.equal(result.event.place, "部室");
  assert.equal(result.event.tick, 0);
  assert.equal(result.state.tick, 1);
  assert.ok(result.state.story.used.includes("p1_01_opening"));
  assert.equal(result.state.story.lastFired.p1_01_opening, 0);
  assert.equal(result.state.world.lastTick, -1);
  assert.equal(result.state.world.log.length, 0);

  const emptyCtx = buildCtx({ data: emptyStoryData() });
  const syncedState = newGame(emptyCtx);
  syncedState.tick = 5;
  const syncedSnapshot = JSON.stringify(syncedState);
  const emptyResult = engine.pumpStory(emptyCtx, syncedState);
  assert.equal(emptyResult.event, null);
  assert.equal(emptyResult.state.tick, 5);
  assert.equal(JSON.stringify(syncedState), syncedSnapshot);
});

test("pumpStory は1tick1件・種別順・priority降順・ID昇順で発火し ending Beat で finished になる", () => {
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
  const ctx = buildCtx({ data });
  let state = newGame(ctx);
  const order = [];
  for (let step = 0; step < 4; step++) {
    const result = engine.pumpStory(ctx, state);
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
  const after = engine.pumpStory(ctx, state);
  assert.equal(after.event, null);
  assert.equal(after.state.tick, 4);

  const endingData = freshData();
  endingData.story = {
    ...endingData.story,
    beats: [
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "fixed_top", priority: 1000 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "special_mid", kind: "special", priority: 50 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "ending_low", kind: "ending", priority: 0 }),
    ],
  };
  const endingCtx = buildCtx({ data: endingData });
  const first = engine.pumpStory(endingCtx, newGame(endingCtx));
  assert.equal(first.event.beatId, "ending_low");
  assert.equal(first.event.kind, "ending");
  assert.equal(first.event.title, "エンディング");
  assert.equal(first.state.story.finished, true);
  assert.equal(first.state.tick, 1);
  const second = engine.pumpStory(endingCtx, first.state);
  assert.equal(second.event, null);
  assert.equal(second.state.tick, 1);
});

test("pumpStory は once・cooldown 7 の p1_15 を守る", () => {
  const ctx = freshCtx();
  const data = ctx.data;
  const state = newGame(ctx);
  state.tick = 0;
  state.story = { flags: ["日常期間"], used: [], lastFired: {}, finished: false };
  const first = engine.pumpStory(ctx, state);
  assert.equal(first.event.beatId, "p1_15_daily_practice");
  assert.equal(first.event.tick, 0);
  assert.equal(first.state.tick, 1);
  assert.equal(first.state.story.lastFired.p1_15_daily_practice, 0);
  assert.ok(first.state.story.used.includes("p1_15_daily_practice"));

  let advanced = first.state;
  for (let i = 0; i < 5; i++) {
    const rested = engine.performAction(ctx, advanced, { type: "rest" });
    assert.equal(rested.ok, true);
    advanced = rested.state;
  }
  assert.equal(advanced.tick, 6);
  const cooling = engine.pumpStory(ctx, advanced);
  assert.equal(cooling.event, null);
  assert.equal(cooling.state.tick, 6);
  const restedOnce = engine.performAction(ctx, cooling.state, { type: "rest" });
  const second = engine.pumpStory(ctx, restedOnce.state);
  assert.equal(second.event.beatId, "p1_15_daily_practice");
  assert.equal(second.event.tick, 7);
  assert.equal(second.state.tick, 8);

  const onceData = freshData();
  onceData.story = {
    ...onceData.story,
    beats: [
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "once_beat", once: true }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "repeat_beat", once: false, cooldown: 0 }),
    ],
  };
  const onceCtx = buildCtx({ data: onceData });
  const onceFirst = engine.pumpStory(onceCtx, newGame(onceCtx));
  assert.equal(onceFirst.event.beatId, "once_beat");
  const onceSecond = engine.pumpStory(onceCtx, onceFirst.state);
  assert.equal(onceSecond.event.beatId, "repeat_beat");
  const onceThird = engine.pumpStory(onceCtx, onceSecond.state);
  assert.equal(onceThird.event.beatId, "repeat_beat");
  assert.equal(onceThird.state.story.used.filter((id) => id === "once_beat").length, 1);
  assert.equal(data.story.beats.length, 16);
});

test("Beat の flags_any・forbids・未知キー・place_any_of・time_any_of・min_tick を境界含みで評価する", () => {
  const anyCtx = buildCtx({ data: dataWithSingleBeat({ flags_any: ["X", "Y"] }) });
  const anyState = newGame(anyCtx);
  anyState.story.flags.push("Y");
  assert.equal(engine.pumpStory(anyCtx, anyState).event.beatId, "cond_test");
  assert.equal(engine.pumpStory(anyCtx, newGame(anyCtx)).event, null);

  const forbidsCtx = buildCtx({ data: dataWithSingleBeat({ forbids: ["X"] }) });
  assert.equal(engine.pumpStory(forbidsCtx, newGame(forbidsCtx)).event.beatId, "cond_test");
  const forbidsNg = newGame(forbidsCtx);
  forbidsNg.story.flags.push("X");
  assert.equal(engine.pumpStory(forbidsCtx, forbidsNg).event, null);

  const unknownCtx = buildCtx({
    data: dataWithSingleBeat({ flags_all: ["物語開始"], unknown_key: true }),
  });
  assert.equal(engine.pumpStory(unknownCtx, newGame(unknownCtx)).event, null);

  const placeCtx = buildCtx({ data: dataWithSingleBeat({ place_any_of: ["部室"] }) });
  assert.equal(engine.pumpStory(placeCtx, newGame(placeCtx)).event.beatId, "cond_test");
  const placeNg = buildCtx({ data: dataWithSingleBeat({ place_any_of: ["屋上"] }) });
  assert.equal(engine.pumpStory(placeNg, newGame(placeNg)).event, null);

  const timeCtx = buildCtx({ data: dataWithSingleBeat({ time_any_of: ["午後"] }) });
  assert.equal(engine.pumpStory(timeCtx, stateAtTick(1, 0).state).event, null);
  const afternoon = stateAtTick(1, 1).state;
  assert.equal(engine.pumpStory(timeCtx, afternoon).event.beatId, "cond_test");

  const minCtx = buildCtx({ data: dataWithSingleBeat({ min_tick: 5 }) });
  assert.equal(engine.pumpStory(minCtx, stateAtTick(1, 4).state).event, null);
  const atBoundary = engine.pumpStory(minCtx, stateAtTick(1, 5).state);
  assert.equal(atBoundary.event.beatId, "cond_test");
  assert.equal(atBoundary.event.tick, 5);
  assert.equal(atBoundary.state.tick, 6);
});

test("Beat の all_participants_here は真偽どちらも判定し relationship は a/b と min/max 両端を含む", () => {
  const trueCtx = buildCtx({ data: dataWithSingleBeat({ all_participants_here: true }) });
  const together = configSenaMinatoClub();
  const apart = configSenaNotClub();
  const togetherState = newGame(trueCtx, together.seed);
  togetherState.tick = together.tick;
  togetherState.locations = clone(together.locations);
  assert.equal(engine.pumpStory(trueCtx, togetherState).event.beatId, "cond_test");
  const apartState = newGame(trueCtx, apart.seed);
  apartState.tick = apart.tick;
  apartState.locations = clone(apart.locations);
  assert.equal(engine.pumpStory(trueCtx, apartState).event, null);

  const falseCtx = buildCtx({ data: dataWithSingleBeat({ all_participants_here: false }) });
  const apartFalse = newGame(falseCtx, apart.seed);
  apartFalse.tick = apart.tick;
  apartFalse.locations = clone(apart.locations);
  assert.equal(engine.pumpStory(falseCtx, apartFalse).event.beatId, "cond_test");
  const togetherFalse = newGame(falseCtx, together.seed);
  togetherFalse.tick = together.tick;
  togetherFalse.locations = clone(together.locations);
  assert.equal(engine.pumpStory(falseCtx, togetherFalse).event, null);

  const minCtx = buildCtx({
    data: dataWithSingleBeat({
      relationship: { from: "player", to: "minato", axis: "trust", min: 46 },
    }),
  });
  assert.equal(engine.pumpStory(minCtx, newGame(minCtx)).event, null);
  const minOk = newGame(minCtx);
  minOk.feelings["player|minato|trust"] = 46;
  assert.equal(engine.pumpStory(minCtx, minOk).event.beatId, "cond_test");

  const maxCtx = buildCtx({
    data: dataWithSingleBeat({
      relationship: { from: "player", to: "minato", axis: "trust", max: 45 },
    }),
  });
  assert.equal(engine.pumpStory(maxCtx, newGame(maxCtx)).event.beatId, "cond_test");
  const maxNg = newGame(maxCtx);
  maxNg.feelings["player|minato|trust"] = 46;
  assert.equal(engine.pumpStory(maxCtx, maxNg).event, null);

  const abCtx = buildCtx({
    data: dataWithSingleBeat({
      relationship: { from: "a", to: "b", axis: "affinity", min: 50 },
    }),
  });
  assert.equal(engine.pumpStory(abCtx, newGame(abCtx)).event.beatId, "cond_test");
  const abNg = newGame(abCtx);
  abNg.feelings["player|sena|affinity"] = 49;
  assert.equal(engine.pumpStory(abCtx, abNg).event, null);
});

test("resolveTick は semi/yuki/final の決断を tick 非消費で再提示し選択後に試合・決勝へ進む", () => {
  const ctx = freshCtx();
  const semi = newGame(ctx);
  semi.chapter = 2;
  semi.tick = 10;
  semi.world.lastTick = 10;
  semi.bracket = { region: "won", semi: "pending", final: "pending" };
  semi.decisions = { semi: null, yuki: null, final: null };
  const semiResult = engine.resolveTick(ctx, semi);
  assert.equal(semiResult.event.type, "decision");
  assert.equal(semiResult.event.decisionId, "semi");
  assert.equal(semiResult.event.title, CONTENT.decisions.semi.title);
  assert.deepEqual(
    semiResult.event.options,
    Object.entries(CONTENT.decisions.semi.options).map(([id, option]) => ({
      id,
      label: option.label,
    })),
  );
  assert.equal(semiResult.state.tick, 10);
  const semiAgain = engine.resolveTick(ctx, semiResult.state);
  assert.equal(semiAgain.event.type, "decision");
  assert.equal(semiAgain.event.decisionId, "semi");
  assert.equal(semiAgain.state.tick, 10);
  const semiChosen = engine.chooseDecision(ctx, semiResult.state, "semi", "silent");
  assert.equal(semiChosen.ok, true);
  const semiNext = engine.resolveTick(ctx, semiChosen.state);
  assert.equal(semiNext.event.type, "match");
  assert.equal(semiNext.event.stage, "start");
  assert.equal(semiNext.event.kind, "semi");

  const yuki = newGame(ctx);
  yuki.chapter = 2;
  yuki.tick = 15;
  yuki.world.lastTick = 15;
  yuki.bracket = { region: "won", semi: "won", final: "pending" };
  yuki.decisions = { semi: "silent", yuki: null, final: null };
  const yukiResult = engine.resolveTick(ctx, yuki);
  assert.equal(yukiResult.event.type, "decision");
  assert.equal(yukiResult.event.decisionId, "yuki");
  assert.equal(yukiResult.state.tick, 15);
  const yukiAgain = engine.resolveTick(ctx, yukiResult.state);
  assert.equal(yukiAgain.event.decisionId, "yuki");

  const finalState = newGame(ctx);
  finalState.chapter = 3;
  finalState.tick = 18;
  finalState.world.lastTick = 18;
  finalState.bracket = { region: "won", semi: "won", final: "pending" };
  finalState.decisions = { semi: "silent", yuki: "dodge", final: null };
  finalState.story.flags = ["物語開始", "決勝戦開始"];
  const finalResult = engine.resolveTick(ctx, finalState);
  assert.equal(finalResult.event.type, "decision");
  assert.equal(finalResult.event.decisionId, "final");
  assert.equal(finalResult.event.title, CONTENT.decisions.final.title);
  assert.deepEqual(
    finalResult.event.options,
    Object.entries(CONTENT.decisions.final.options).map(([id, option]) => ({
      id,
      label: option.label,
    })),
  );
  assert.equal(finalResult.state.tick, 18);
  const finalAgain = engine.resolveTick(ctx, finalResult.state);
  assert.equal(finalAgain.event.decisionId, "final");
  const finalChosen = engine.chooseDecision(ctx, finalResult.state, "final", "yuki");
  assert.equal(finalChosen.ok, true);
  const finalNext = engine.resolveTick(ctx, finalChosen.state);
  assert.equal(finalNext.event.type, "match");
  assert.equal(finalNext.event.stage, "start");
  assert.equal(finalNext.event.kind, "final");
});

test("resolveTick は試合中・終了後にはイベントを返さず phase は判断ヒントに過ぎない", () => {
  const ctx = freshCtx();
  const { state: base, ctx: matchCtx } = makeMatchState("region");
  const started = engine.startMatch(matchCtx, base, "region").state;
  const startedSnapshot = JSON.stringify(started);
  const during = engine.resolveTick(matchCtx, started);
  assert.equal(during.event, null);
  assert.equal(JSON.stringify(started), startedSnapshot);

  const ended = newGame(ctx);
  ended.endingKey = "END-champion-none";
  const endedSnapshot = JSON.stringify(ended);
  const afterEnd = engine.resolveTick(ctx, ended);
  assert.equal(afterEnd.event, null);
  assert.equal(JSON.stringify(ended), endedSnapshot);

  const hinted = newGame(ctx);
  hinted.phase = "ending";
  const resolved = engine.resolveTick(ctx, hinted);
  assert.equal(resolved.event.type, "chapter");
  assert.equal(resolved.state.phase, "ending");
});

// --- actions ---

test("RULES の値は日常行動の挙動と一致し practice/rest/gear/work の境界を守る", () => {
  const ctx = freshCtx();
  const rules = engine.RULES;
  const startSkill = 10;
  const normal = performActionFrom(
    ctx,
    { type: "practice", menu: "suguri" },
    (s) => {
      s.chapter = 1;
      s.stats.skill = startSkill;
      s.stats.stamina = rules.PRACTICE_LOW_STAMINA;
    },
  ).result;
  assert.equal(normal.ok, true);
  assert.equal(normal.state.stats.skill, Math.min(rules.STAT_MAX, startSkill + rules.PRACTICE_GAIN));
  assert.equal(
    normal.state.stats.stamina,
    rules.PRACTICE_LOW_STAMINA - rules.PRACTICE_STAMINA_COST,
  );
  assert.deepEqual(normal.event.statChanges, {
    skill: normal.state.stats.skill - startSkill,
    stamina: -rules.PRACTICE_STAMINA_COST,
  });
  assert.equal(normal.event.place, "部室");
  assert.equal(normal.event.tick, 0);
  assert.equal(normal.state.tick, 1);
  assert.equal(normal.state.chapterGoals.practice, 1);

  const low = performActionFrom(
    ctx,
    { type: "practice", menu: "suguri" },
    (s) => {
      s.stats.skill = 95;
      s.stats.stamina = rules.PRACTICE_LOW_STAMINA - 1;
    },
  ).result;
  assert.equal(low.ok, true);
  assert.equal(low.state.stats.skill, 98);
  assert.deepEqual(low.event.statChanges, { skill: 3, stamina: -rules.PRACTICE_STAMINA_COST });

  const rested = performActionFrom(ctx, { type: "rest" }, (s) => {
    s.stats.stamina = 0;
  }).result;
  assert.equal(rested.ok, true);
  assert.equal(rested.state.stats.stamina, rules.REST_GAIN);
  assert.deepEqual(rested.event.statChanges, { stamina: rules.REST_GAIN });

  const geared = performActionFrom(ctx, { type: "gear" }, (s) => {
    s.stats.funds = rules.GEAR_COST;
    s.stats.gearLv = rules.GEAR_MAX - 1;
  }).result;
  assert.equal(geared.ok, true);
  assert.equal(geared.state.stats.funds, 0);
  assert.equal(geared.state.stats.gearLv, rules.GEAR_MAX);
  assert.deepEqual(geared.event.statChanges, { funds: -rules.GEAR_COST, gearLv: 1 });
  assert.equal(geared.state.chapterGoals.gear, 1);
  assertRejectedActionFrom(ctx, { type: "gear" }, (s) => {
    s.stats.funds = rules.GEAR_COST - 1;
    s.stats.gearLv = 0;
  });
  assertRejectedActionFrom(ctx, { type: "gear" }, (s) => {
    s.stats.funds = rules.GEAR_COST;
    s.stats.gearLv = rules.GEAR_MAX;
  });

  const precision = 37.25;
  const startFunds = 500;
  const startStamina = rules.WORK_STAMINA_COST + 5;
  const worked = performActionFrom(ctx, { type: "work", precision }, (s) => {
    s.stats.funds = startFunds;
    s.stats.stamina = startStamina;
  }).result;
  const gain = rules.WORK_BASE + Math.round(precision * rules.WORK_PER_PRECISION);
  assert.equal(worked.ok, true);
  assert.equal(worked.state.stats.funds, startFunds + gain);
  assert.equal(worked.state.stats.stamina, startStamina - rules.WORK_STAMINA_COST);
  assert.deepEqual(worked.event.statChanges, { funds: gain, stamina: -rules.WORK_STAMINA_COST });
});

test("不正な action・practice menu・talk place・precision は ok:false で状態不変", () => {
  const ctx = freshCtx();
  assertRejectedActionFrom(ctx, { type: "dance" });
  assertRejectedActionFrom(ctx, { type: "" });
  assertRejectedActionFrom(ctx, { type: null });
  assertRejectedActionFrom(ctx, {});
  assertRejectedActionFrom(ctx, { type: "practice", menu: "bogus" });
  assertRejectedActionFrom(ctx, { type: "talk" });
  assertRejectedActionFrom(ctx, { type: "talk", place: "月面" });
  assertRejectedActionFrom(ctx, { type: "talk", place: 123 });
  for (const precision of [-1, 101, NaN, Infinity, "50", null, undefined, {}, []]) {
    assertRejectedActionFrom(ctx, { type: "work", precision });
  }
});

test("performAction は章目標を成功した行動だけで数える", () => {
  const ctx = freshCtx();
  const withGoals = (state) => {
    state.chapter = 1;
    state.chapterGoals = { talk: 0, practice: 0, gear: 0 };
  };
  const practice = performActionFrom(ctx, { type: "practice", menu: "suguri" }, withGoals).result;
  assert.equal(practice.ok, true);
  assert.deepEqual(practice.state.chapterGoals, { talk: 0, practice: 1, gear: 0 });

  const cfg = configSenaSoloClub();
  const talk = talkAtConfig(DATA, cfg, "部室", withGoals);
  assert.equal(talk.ok, true);
  assert.equal(talk.event.type, "fieldTalk");
  assert.deepEqual(talk.state.chapterGoals, { talk: 1, practice: 0, gear: 0 });

  const noTalk = talkFromState(DATA, 1, 0, "商店街", withGoals);
  assert.equal(noTalk.ok, true);
  assert.equal(noTalk.event.type, "action");
  assert.equal(noTalk.event.noTalk, true);
  assert.equal(noTalk.state.tick, 0);
  assert.deepEqual(noTalk.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });

  const rest = performActionFrom(ctx, { type: "rest" }, withGoals).result;
  assert.equal(rest.ok, true);
  assert.deepEqual(rest.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });
  const work = performActionFrom(ctx, { type: "work", precision: 50 }, withGoals).result;
  assert.equal(work.ok, true);
  assert.deepEqual(work.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });
  const gearOk = performActionFrom(ctx, { type: "gear" }, withGoals).result;
  assert.equal(gearOk.ok, true);
  assert.deepEqual(gearOk.state.chapterGoals, { talk: 0, practice: 0, gear: 1 });
  const gearFail = performActionFrom(
    ctx,
    { type: "gear" },
    (s) => {
      withGoals(s);
      s.stats.funds = 0;
    },
  ).result;
  assert.equal(gearFail.ok, false);
  assert.deepEqual(gearFail.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });
});

test("練習3メニューの効果が異なり renkei は同席 NPC 不在で ok:false になる", () => {
  const ctx = freshCtx();
  const state = newGame(ctx, 1);
  const snapshot = JSON.stringify(state);
  const suguri = engine.performAction(ctx, state, { type: "practice", menu: "suguri" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(suguri.ok, true);
  assert.deepEqual(suguri.state.stats, { skill: 29, stamina: 68, funds: 2000, gearLv: 0 });
  assert.deepEqual(suguri.event.statChanges, { skill: 9, stamina: -12 });
  assert.equal(suguri.state.locations.player, "部室");
  for (const id of NPC_IDS) {
    assert.ok(CAST[id].schedule.includes(suguri.state.locations[id]), `${id} はスケジュール内`);
  }
  assert.equal(suguri.state.chapterGoals.practice, 1);

  const renkei = engine.performAction(ctx, state, { type: "practice", menu: "renkei" });
  assert.equal(renkei.ok, true);
  assert.equal(renkei.event.menu, "renkei");
  assert.deepEqual(renkei.state.stats, { skill: 20, stamina: 72, funds: 2000, gearLv: 0 });
  assert.deepEqual(renkei.event.statChanges, { stamina: -8 });
  const partner = renkei.event.effects[0].to;
  assert.ok(["minato", "sena"].includes(partner));
  assert.equal(renkei.state.feelings[`player|${partner}|affinity`], 52);
  assert.equal(renkei.state.feelings[`player|${partner}|trust`], 47);
  assert.equal(renkei.state.feelings[`${partner}|player|affinity`], 51);
  assert.equal(renkei.state.feelings[`${partner}|player|trust`], 46);
  assert.equal(renkei.state.tick, 1);

  const noNpcConfig = configNoNpcClub();
  const noNpcCtx = freshCtx();
  const noNpcState = newGame(noNpcCtx, noNpcConfig.seed);
  noNpcState.locations = clone(noNpcConfig.locations);
  const noNpcSnapshot = JSON.stringify(noNpcState);
  const renkeiRejected = engine.performAction(noNpcCtx, noNpcState, {
    type: "practice",
    menu: "renkei",
  });
  assert.equal(renkeiRejected.ok, false);
  assert.equal(typeof renkeiRejected.error, "string");
  assert.deepEqual(renkeiRejected.state, noNpcState);
  assert.equal(JSON.stringify(noNpcState), noNpcSnapshot);

  const chousei = engine.performAction(ctx, state, { type: "practice", menu: "chousei" });
  assert.equal(chousei.ok, true);
  assert.equal(chousei.event.menu, "chousei");
  assert.deepEqual(chousei.state.stats, { skill: 22, stamina: 92, funds: 2000, gearLv: 0 });
  assert.deepEqual(chousei.event.statChanges, { skill: 2, stamina: 12 });
  assert.equal(chousei.state.tick, 1);

  const capState = clone(state);
  capState.stats.skill = 99;
  capState.stats.stamina = 95;
  const capped = engine.performAction(ctx, capState, { type: "practice", menu: "chousei" });
  assert.equal(capped.ok, true);
  assert.deepEqual(capped.state.stats, { skill: 100, stamina: 100, funds: 2000, gearLv: 0 });
  assert.deepEqual(capped.event.statChanges, { skill: 1, stamina: 5 });
});

test("action と resolveTick の tick 進行で NPC 配置はスケジュール／意図移動に同期される", () => {
  const ctx = freshCtx();
  const game = newGame(ctx, 1);
  assert.equal(game.locations.player, "部室");
  for (const id of NPC_IDS) {
    assert.ok(CAST[id].schedule.includes(game.locations[id]), `${id} は初期スケジュール内`);
  }
  const chapter = engine.resolveTick(ctx, game);
  assert.equal(chapter.event.type, "chapter");
  const expectedChapter = engine.advanceWorld(ctx, clone(game));
  assert.deepEqual(chapter.state.locations, expectedChapter.locations);
  assert.deepEqual(chapter.state.world.intents, expectedChapter.world.intents);

  const story = engine.resolveTick(ctx, chapter.state);
  assert.equal(story.event.type, "story");
  assert.equal(story.state.tick, 1);
  assert.equal(story.state.locations.player, "部室");
  for (const id of NPC_IDS) {
    assert.ok(CAST[id].schedule.includes(story.state.locations[id]), `${id} は新 tick のスケジュール内`);
  }
  const rested = engine.performAction(ctx, story.state, { type: "rest" });
  assert.equal(rested.ok, true);
  assert.equal(rested.state.tick, 2);
  assert.equal(rested.state.locations.player, "部室");
  for (const id of NPC_IDS) {
    assert.ok(CAST[id].schedule.includes(rested.state.locations[id]), `${id} は action 後スケジュール内`);
  }

  const talkCfg = configSenaSoloClub();
  const talk = talkAtConfig(DATA, talkCfg, "部室");
  assert.equal(talk.ok, true);
  assert.equal(talk.state.tick, talkCfg.tick + 1);
  assert.equal(talk.state.locations.player, "部室");
  for (const id of NPC_IDS) {
    assert.ok(CAST[id].schedule.includes(talk.state.locations[id]), `${id} は talk 後スケジュール内`);
  }
});

test("試合中と終了後の performAction/chooseDecision は ok:false で状態不変、resolveTick は配置を同期する", () => {
  const { ctx, state } = makeMatchState("region");
  const started = engine.startMatch(ctx, state, "region").state;
  const startedSnapshot = JSON.stringify(started);
  const during = engine.performAction(ctx, started, { type: "practice", menu: "suguri" });
  assert.equal(during.ok, false);
  assert.deepEqual(during.state, started);
  assert.equal(JSON.stringify(started), startedSnapshot);

  const ended = newGame(ctx);
  ended.endingKey = "END-champion-none";
  const endedSnapshot = JSON.stringify(ended);
  assert.equal(engine.performAction(ctx, ended, { type: "rest" }).ok, false);
  assert.equal(engine.chooseDecision(ctx, ended, "semi", "cheer").ok, false);
  assert.equal(JSON.stringify(ended), endedSnapshot);
});

// --- preserved non-regression: field talk conditions, effects, lines ---

test("実データの talk は条件を満たす候補から決定的に場面を選び effects と履歴を適用する", () => {
  const data = freshData();
  const cfg = configSenaSoloClub();
  const ctx = buildCtx({ data });
  const state = newGame(ctx, cfg.seed);
  state.tick = cfg.tick;
  state.locations = clone(cfg.locations);
  const snapshot = JSON.stringify(state);
  const first = engine.performAction(ctx, state, { type: "talk", place: "部室" });
  const second = engine.performAction(ctx, state, { type: "talk", place: "部室" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.deepEqual(first, second);
  assert.equal(first.ok, true);
  const event = first.event;
  const next = first.state;
  assert.equal(event.type, "fieldTalk");
  assert.equal(event.actionType, "talk");
  assert.equal(event.place, "部室");
  assert.equal(event.tick, cfg.tick);
  assert.equal(next.tick, cfg.tick + 1);
  assert.equal(next.locations.player, "部室");
  assert.deepEqual(event.statChanges, {});
  assert.deepEqual([...event.pair].sort(), ["player", "sena"]);
  const scene = data.scenes.find((item) => item.id === event.sceneId);
  assert.ok(scene, `選択場面 ${event.sceneId}`);
  const [a, b] = event.pair;
  assertEffectsMatch(event.effects, expectedFieldTalkEffects(data, state, scene, a, b));
  for (const record of event.effects) {
    assert.equal(next.feelings[`${record.from}|${record.to}|${record.axis}`], record.after);
  }
  for (const line of event.lines) {
    assert.ok(line.speaker === "narrator" || DATA_CHAR_IDS.includes(line.speaker));
    assert.ok(line.text.length > 0);
    assertNoPlaceholderToken(line.text);
  }
  assert.deepEqual(next.lastEffects, event.effects);
  const key = pairKey(a, b);
  assert.equal(next.sceneLastUsed[`${key}|${event.sceneId}`], cfg.tick);
  assert.equal(next.pairHistory[key].length, 1);
  assert.equal(next.pairHistory[key][0].tick, cfg.tick);
  assert.equal(next.pairHistory[key][0].place, "部室");
  assert.ok(next.pairHistory[key][0].summary.length > 0);
  assert.equal(next.log.length, 1);
  assert.equal(next.log[0].tick, cfg.tick);
});

test("低帯域では greeting_warm は選ばれず帯域条件を満たす場面が選ばれる", () => {
  const data = freshData();
  const cfg = configSenaSoloClub();
  const state = newGame(buildCtx({ data }), cfg.seed);
  state.tick = cfg.tick;
  state.locations = clone(cfg.locations);
  state.feelings["player|sena|affinity"] = 10;
  state.feelings["sena|player|affinity"] = 10;
  const snapshot = clone(state);
  const result = talkAtConfig(data, cfg, "部室", (s) => {
    s.feelings["player|sena|affinity"] = 10;
    s.feelings["sena|player|affinity"] = 10;
  });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.notEqual(result.event.sceneId, "greeting_warm");
  const scene = data.scenes.find((item) => item.id === result.event.sceneId);
  assert.ok(scene);
  assert.ok(scene.minPrimary <= 10 && 10 <= scene.maxPrimary);
  const [a, b] = result.event.pair;
  assertEffectsMatch(result.event.effects, expectedFieldTalkEffects(data, snapshot, scene, a, b));
});

test("greeting_warm は効果・台詞展開・履歴更新・clamp を契約どおり行う", () => {
  const data = dataWithScenes(["greeting_warm"]);
  const cfg = configSenaSoloClub();
  const state = newGame(buildCtx({ data }), cfg.seed);
  state.tick = cfg.tick;
  state.locations = clone(cfg.locations);
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(buildCtx({ data }), state, { type: "talk", place: "部室" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.ok, true);
  const event = result.event;
  const next = result.state;
  assert.equal(event.type, "fieldTalk");
  assert.equal(event.sceneId, "greeting_warm");
  assert.deepEqual(event.pair, ["player", "sena"]);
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
  assert.deepEqual(next.pairFlags, {});
  assert.deepEqual(Object.keys(next.pairHistory), ["player|sena"]);
  assert.deepEqual(next.sceneLastUsed, { "player|sena|greeting_warm": cfg.tick });
  assert.deepEqual(next.lastEffects, event.effects);
  assert.equal(next.log.length, 1);
  for (const line of event.lines) assertNoPlaceholderToken(line.text);

  const lowData = dataWithScenes(["conflict_disagree"]);
  const lowState = newGame(buildCtx({ data: lowData }), cfg.seed);
  lowState.tick = cfg.tick;
  lowState.locations = clone(cfg.locations);
  lowState.feelings["player|sena|affinity"] = 1;
  lowState.feelings["sena|player|affinity"] = 0;
  const low = talkAtConfig(lowData, cfg, "部室", (s) => {
    s.feelings["player|sena|affinity"] = 1;
    s.feelings["sena|player|affinity"] = 0;
  });
  assert.equal(low.ok, true);
  assert.equal(low.event.sceneId, "conflict_disagree");
  assertEffectsMatch(low.event.effects, [
    { from: "player", to: "sena", axis: "affinity", delta: -3, before: 1, after: 0 },
    { from: "sena", to: "player", axis: "affinity", delta: 1, before: 0, after: 1 },
    { from: "player", to: "sena", axis: "trust", delta: 1, before: 45, after: 46 },
    { from: "sena", to: "player", axis: "trust", delta: -2, before: 45, after: 43 },
  ]);

  const highData = dataWithScenes(["serious_talk"]);
  const high = talkAtConfig(highData, cfg, "部室", (s) => {
    s.feelings["player|sena|trust"] = 98;
    s.feelings["sena|player|trust"] = 100;
    s.feelings["player|sena|romance"] = 99;
    s.feelings["sena|player|romance"] = 30;
  });
  assert.equal(high.ok, true);
  assert.equal(high.event.sceneId, "serious_talk");
  assert.equal(high.state.feelings["player|sena|trust"], 100);
  assert.equal(high.state.feelings["player|sena|romance"], 100);
  assert.deepEqual(high.state.pairFlags["player|sena"], ["本音を共有"]);
  const repeat = talkAtConfig(highData, cfg, "部室", (s) => {
    s.feelings["player|sena|trust"] = 98;
    s.feelings["sena|player|trust"] = 100;
    s.feelings["player|sena|romance"] = 99;
    s.feelings["sena|player|romance"] = 30;
    s.pairFlags["player|sena"] = ["本音を共有"];
  });
  assert.equal(repeat.ok, true);
  assert.deepEqual(repeat.state.pairFlags["player|sena"], ["本音を共有"]);
});

test("romance ゲートは minato の effects を 0 にし player↔sena では動く", () => {
  const greetData = dataWithScenes(["greeting_warm"]);
  const minatoCfg = configMinatoSoloClub();
  const greetMinato = talkAtConfig(greetData, minatoCfg, "部室");
  assert.equal(greetMinato.ok, true);
  assert.equal(greetMinato.event.type, "fieldTalk");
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

  const awakenData = dataWithScenes(["romance_awakening"]);
  const awakenMinato = talkAtConfig(awakenData, minatoCfg, "部室");
  assert.equal(awakenMinato.ok, true);
  assert.equal(awakenMinato.event.type, "action");
  assert.equal(awakenMinato.event.noTalk, true);
  assert.equal(awakenMinato.event.sceneId, null);
  assert.equal(awakenMinato.state.tick, minatoCfg.tick);

  const senaCfg = configSenaSoloClub();
  const awakenSena = talkAtConfig(awakenData, senaCfg, "部室");
  assert.equal(awakenSena.ok, true);
  assert.equal(awakenSena.event.type, "fieldTalk");
  assert.equal(awakenSena.event.sceneId, "romance_awakening");
  assert.deepEqual(awakenSena.event.pair, ["player", "sena"]);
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
  assert.equal(talkOnesided(["onesided_glance"], 30, 50).event.type, "action");
  assert.equal(talkOnesided(["onesided_glance"], 45, 40).event.sceneId, "onesided_glance");
  assert.equal(talkOnesided(["onesided_glance"], 44, 40).event.sceneId, null);
  assert.equal(talkOnesided(["onesided_glance"], 45, 42).event.sceneId, null);
  assert.equal(talkOnesided(["onesided_oblivious"], 30, 50).event.sceneId, "onesided_oblivious");
  assert.equal(talkOnesided(["onesided_oblivious"], 50, 30).event.type, "action");
});

test("c が必要な場面は同席の監督がいる時だけ選ばれ c の台詞が展開される", () => {
  const data = dataWithScenes(["ensemble_coach_note"]);
  const together = configSenaMinatoClub();
  const result = talkAtConfig(data, together, "部室", (s) => {
    s.feelings["player|sena|affinity"] = 77;
    s.feelings["sena|player|affinity"] = 77;
  });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "ensemble_coach_note");
  assert.deepEqual(result.event.pair, ["player", "sena"]);
  assert.equal(result.event.lines.length, 5);
  assert.deepEqual(
    result.event.lines.map((line) => line.speaker),
    ["player", "minato", "sena", "minato", "player"],
  );
  for (const line of result.event.lines) assertNoPlaceholderToken(line.text);
  assert.ok(result.event.lines[0].text.includes("橘ミナト"));
  assert.ok(result.event.lines[0].text.includes("瀬名ユキ"));
  assert.ok(result.event.lines.some((line) => line.text.includes("私")));
  assert.ok(result.event.effects.every((rec) => rec.from !== "minato" && rec.to !== "minato"));

  const alone = configSenaSoloClub();
  const aloneResult = talkAtConfig(data, alone, "部室", (s) => {
    s.feelings["player|sena|affinity"] = 77;
    s.feelings["sena|player|affinity"] = 77;
  });
  assert.equal(aloneResult.ok, true);
  assert.equal(aloneResult.event.type, "action");
  assert.equal(aloneResult.event.noTalk, true);
  assert.equal(aloneResult.state.tick, alone.tick);
});

test("needs_shared_event は pairHistory 無しでは選ばれ有りでは最新 summary を past_event に使う", () => {
  const data = dataWithScenes(["share_secret_witnessed"]);
  const cfg = configSenaSoloClub();
  const noHistory = talkAtConfig(data, cfg, "部室");
  assert.equal(noHistory.ok, true);
  assert.equal(noHistory.event.type, "action");
  assert.equal(noHistory.event.noTalk, true);
  assert.equal(noHistory.state.tick, cfg.tick);

  const result = talkAtConfig(data, cfg, "部室", (state) => {
    state.pairHistory = {
      "player|sena": [
        { tick: 0, place: "部室", summary: "旧履歴マーカー" },
        { tick: 1, place: "屋上", summary: "最新の共有イベント" },
      ],
    };
  });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "share_secret_witnessed");
  for (const line of result.event.lines) assertNoPlaceholderToken(line.text);
  assert.ok(result.event.lines.some((line) => line.text.includes("最新の共有イベント")));
  assert.ok(result.event.lines.every((line) => !line.text.includes("旧履歴マーカー")));
  assert.equal(result.state.pairHistory["player|sena"].length, 3);
});

test("requiresAll は story.flags と pairFlags の和集合で場所移動と setsFlag が反映される", () => {
  const data = dataWithScenes(["pre_match_vow"]);
  const cfg = cachedConfig(
    "arenaSingleAtZero",
    (locations) => NPC_IDS.filter((id) => locations[id] === "アリーナ控室").length === 1,
    [0],
  );
  const npc = NPC_IDS.find((id) => cfg.locations[id] === "アリーナ控室");
  assert.ok(npc);
  const key = pairKey("player", npc);
  const makeState = (mutate) => {
    const state = newGame(buildCtx({ data }), cfg.seed);
    state.tick = cfg.tick;
    state.locations = clone(cfg.locations);
    state.feelings[`player|${npc}|affinity`] = 60;
    state.feelings[`${npc}|player|affinity`] = 60;
    if (mutate) mutate(state);
    return state;
  };
  const noFlag = engine.performAction(buildCtx({ data }), makeState(), {
    type: "talk",
    place: "アリーナ控室",
  });
  assert.equal(noFlag.ok, true);
  assert.equal(noFlag.event.type, "action");
  assert.equal(noFlag.event.noTalk, true);
  assert.equal(noFlag.state.tick, cfg.tick);
  assert.equal(noFlag.state.locations.player, "部室");

  const storyState = makeState((s) => s.story.flags.push("助言済み"));
  const storyFlag = engine.performAction(buildCtx({ data }), storyState, {
    type: "talk",
    place: "アリーナ控室",
  });
  assert.equal(storyFlag.ok, true);
  assert.equal(storyFlag.event.type, "fieldTalk");
  assert.equal(storyFlag.event.sceneId, "pre_match_vow");
  assert.equal(storyFlag.state.locations.player, "アリーナ控室");
  assert.ok(storyFlag.state.pairFlags[key].includes("誓い"));

  const pairState = makeState((s) => {
    s.pairFlags[key] = ["助言済み"];
  });
  const pairFlag = engine.performAction(buildCtx({ data }), pairState, {
    type: "talk",
    place: "アリーナ控室",
  });
  assert.equal(pairFlag.ok, true);
  assert.equal(pairFlag.event.sceneId, "pre_match_vow");
  assert.ok(pairFlag.state.pairFlags[key].includes("誓い"));
});

test("time 条件は現在の時間帯スロットと一致する時だけ場面を選ぶ", () => {
  const data = dataWithScenes(["post_match_promise"]);
  const predicate = (locations) => NPC_IDS.filter((id) => locations[id] === "アリーナ控室").length === 1;
  const evening = cachedConfig("arenaSingleEvening", predicate, [2, 6, 10, 14]);
  const night = cachedConfig("arenaSingleNight", predicate, [3, 7, 11, 15]);
  assert.equal(engine.slotLabel(data, { tick: evening.tick }), "夕方");
  assert.equal(engine.slotLabel(data, { tick: night.tick }), "夜");
  const npc = NPC_IDS.find((id) => evening.locations[id] === "アリーナ控室");
  assert.ok(npc);
  const eveningResult = talkAtConfig(data, evening, "アリーナ控室", (s) => {
    s.feelings[`player|${npc}|affinity`] = 70;
    s.feelings[`${npc}|player|affinity`] = 70;
    s.story.flags.push("誓い");
  });
  assert.equal(eveningResult.ok, true);
  assert.equal(eveningResult.event.type, "fieldTalk");
  assert.equal(eveningResult.event.sceneId, "post_match_promise");
  assert.deepEqual(eveningResult.event.pair, ["player", npc]);

  const nightNpc = NPC_IDS.find((id) => night.locations[id] === "アリーナ控室");
  assert.ok(nightNpc);
  const nightResult = talkAtConfig(data, night, "アリーナ控室", (s) => {
    s.feelings[`player|${nightNpc}|affinity`] = 70;
    s.feelings[`${nightNpc}|player|affinity`] = 70;
    s.story.flags.push("誓い");
  });
  assert.equal(nightResult.ok, true);
  assert.equal(nightResult.event.type, "action");
  assert.equal(nightResult.event.noTalk, true);
  assert.equal(nightResult.state.tick, night.tick);
});

test("requiresAny と forbids は pairFlags と story.flags の和集合に適用される", () => {
  const data = dataWithSyntheticScene({ requiresAny: ["FLAG_A", "FLAG_B"], forbids: ["FLAG_NG"] });
  const cfg = configSenaSoloClub();
  const key = "player|sena";
  assert.equal(talkAtConfig(data, cfg, "部室").event.type, "action");
  assert.equal(
    talkAtConfig(data, cfg, "部室", (state) => {
      state.story.flags.push("FLAG_A");
    }).event.type,
    "fieldTalk",
  );
  assert.equal(
    talkAtConfig(data, cfg, "部室", (state) => {
      state.pairFlags[key] = ["FLAG_B"];
    }).event.sceneId,
    "synth_scene",
  );
  assert.equal(
    talkAtConfig(data, cfg, "部室", (state) => {
      state.story.flags.push("FLAG_A", "FLAG_NG");
    }).event.type,
    "action",
  );
  assert.equal(
    talkAtConfig(data, cfg, "部室", (state) => {
      state.pairFlags[key] = ["FLAG_A", "FLAG_NG"];
    }).event.type,
    "action",
  );
});

test("fresh 優先は直近使用を避け tick=last+3 は非fresh・tick=last+4 は fresh になる", () => {
  const data = dataWithScenes(["greeting_warm", "tease"]);
  const cfg = configSenaSoloClub();
  const recent = talkAtConfig(data, cfg, "部室", (state) => {
    state.sceneLastUsed = { "player|sena|greeting_warm": cfg.tick };
  });
  assert.equal(recent.ok, true);
  assert.equal(recent.event.type, "fieldTalk");
  assert.equal(recent.event.sceneId, "tease");
  assert.equal(recent.state.sceneLastUsed["player|sena|tease"], cfg.tick);

  const bothRecent = talkAtConfig(data, cfg, "部室", (state) => {
    state.sceneLastUsed = {
      "player|sena|greeting_warm": cfg.tick,
      "player|sena|tease": cfg.tick,
    };
  });
  assert.equal(bothRecent.ok, true);
  assert.ok(["greeting_warm", "tease"].includes(bothRecent.event.sceneId));

  const singleData = dataWithScenes(["greeting_warm"]);
  const fallback = talkAtConfig(singleData, cfg, "部室", (state) => {
    state.sceneLastUsed = { "player|sena|greeting_warm": cfg.tick };
  });
  assert.equal(fallback.event.type, "fieldTalk");
  assert.equal(fallback.event.sceneId, "greeting_warm");

  const tick10 = cachedConfig(
    "senaSoloClubAtTick10",
    (locations) => locations.sena === "部室" && NPC_IDS.filter((id) => locations[id] === "部室").length === 1,
    [10],
  );
  const nonFresh = talkAtConfig(data, tick10, "部室", (state) => {
    state.sceneLastUsed = {
      "player|sena|greeting_warm": tick10.tick - 3,
      "player|sena|tease": 0,
    };
  });
  assert.equal(nonFresh.event.type, "fieldTalk");
  assert.equal(nonFresh.event.sceneId, "tease");
  assert.equal(nonFresh.state.sceneLastUsed["player|sena|greeting_warm"], tick10.tick - 3);

  const fresh = talkAtConfig(data, tick10, "部室", (state) => {
    state.sceneLastUsed = {
      "player|sena|greeting_warm": tick10.tick - 4,
      "player|sena|tease": tick10.tick,
    };
  });
  assert.equal(fresh.event.type, "fieldTalk");
  assert.equal(fresh.event.sceneId, "greeting_warm");
  assert.equal(fresh.state.sceneLastUsed["player|sena|greeting_warm"], tick10.tick);
});

test("aRole・bRole・c_role と話者トークンは役割と同席条件を守る", () => {
  const cfg = configSenaSoloClub();
  const roleA = dataWithSyntheticScene({
    id: "role_a_only_npc",
    aRole: "マネージャー",
    lines: [
      { speaker: "a", text: "{a}" },
      { speaker: "b", text: "{b}" },
    ],
    effects: { primary: 2, secondary: 1 },
    effectsByAxis: {},
  });
  const reverse = talkAtConfig(roleA, cfg, "部室");
  assert.equal(reverse.event.type, "fieldTalk");
  assert.equal(reverse.event.sceneId, "role_a_only_npc");
  assert.deepEqual(reverse.event.pair, ["sena", "player"]);
  assert.deepEqual(reverse.event.lines, [
    { speaker: "sena", text: "瀬名ユキ" },
    { speaker: "player", text: "蒼井ハヤト" },
  ]);

  const defaultData = dataWithSyntheticScene({ id: "role_default" });
  assert.deepEqual(talkAtConfig(defaultData, cfg, "部室").event.pair, ["player", "sena"]);
  const bothData = dataWithSyntheticScene({ id: "role_both", aRole: "選手", bRole: "選手" });
  bothData.characters.find((c) => c.id === "sena").role = "選手";
  assert.deepEqual(talkAtConfig(bothData, cfg, "部室").event.pair, ["player", "sena"]);

  const bMatch = dataWithSyntheticScene({ id: "role_b_match", bRole: "マネージャー" });
  assert.equal(talkAtConfig(bMatch, cfg, "部室").event.sceneId, "role_b_match");
  const bMismatch = dataWithSyntheticScene({ id: "role_b_mismatch", bRole: "監督" });
  const mismatchResult = talkAtConfig(bMismatch, cfg, "部室");
  assert.equal(mismatchResult.event.type, "action");
  assert.equal(mismatchResult.event.noTalk, true);
  const bReverse = dataWithSyntheticScene({ id: "role_b_reverse", bRole: "選手" });
  assert.deepEqual(talkAtConfig(bReverse, cfg, "部室").event.pair, ["sena", "player"]);

  const speakerCData = dataWithSyntheticScene({
    id: "c_speaker_no_role",
    lines: [
      { speaker: "a", text: "{a}" },
      { speaker: "c", text: "{c}" },
    ],
  });
  const soloC = talkAtConfig(speakerCData, cfg, "部室");
  assert.equal(soloC.event.type, "action");
  assert.equal(soloC.event.noTalk, true);
  const tokenCData = dataWithSyntheticScene({
    id: "c_token_no_role",
    lines: [{ speaker: "a", text: "{a}は{c}を呼んだ" }],
  });
  assert.equal(talkAtConfig(tokenCData, cfg, "部室").event.sceneId, null);
  const together = configSenaMinatoClub();
  const cTogether = talkAtConfig(speakerCData, together, "部室");
  assert.equal(cTogether.event.type, "fieldTalk");
  assert.equal(cTogether.event.sceneId, "c_speaker_no_role");
  assert.equal(cTogether.event.lines[0].speaker, "player");
  assert.equal(cTogether.event.lines[0].text, "蒼井ハヤト");
  const cSpeaker = cTogether.event.lines[1].speaker;
  assert.ok(cSpeaker === "minato" || cSpeaker === "sena");
  assert.equal(cTogether.event.pair.includes(cSpeaker), false);
  assert.equal(cTogether.event.lines[1].text, charName(speakerCData, cSpeaker));
});

test("台詞はプレースホルダを置換し by_character と inner を保持し greeting_first も展開する", () => {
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
      { speaker: "b", text: "基本C {place}", by_character: { player: "一致しない上書き" } },
      { speaker: "narrator", text: "固定ナレーション {past_event}" },
    ],
    linesVariants: [],
    effects: { primary: 1, secondary: 2 },
    effectsByAxis: { romance: 1 },
  });
  const together = configSenaMinatoClub();
  const result = talkAtConfig(data, together, "部室", (state) => {
    state.pairHistory = {
      "player|sena": [{ tick: 0, place: "部室", summary: "履歴マーカー" }],
    };
  });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "synth_lines");
  const minatoChar = charById(data, "minato");
  assert.deepEqual(result.event.lines, [
    { speaker: "narrator", text: "（部室に蒼井ハヤトと瀬名ユキと橘ミナト）" },
    { speaker: "player", text: "俺専用::さん/瀬名ユキ", inner: true },
    { speaker: "sena", text: "ユキ専用::私::さん::蒼井ハヤト" },
    {
      speaker: "minato",
      text: `${minatoChar.name}「${minatoChar.firstPerson} ${minatoChar.catchphrase}」`,
    },
    { speaker: "player", text: "口癖A=よし、やるぞ 口癖B=大丈夫、任せて" },
    { speaker: "sena", text: "基本C 部室" },
    { speaker: "narrator", text: "固定ナレーション 履歴マーカー" },
  ]);
  for (const line of result.event.lines) assertNoPlaceholderToken(line.text);
  const cfg = configSenaSoloClub();
  const firstData = dataWithScenes(["greeting_first"]);
  const first = talkAtConfig(firstData, cfg, "部室", (s) => {
    s.feelings["player|sena|affinity"] = 25;
    s.feelings["sena|player|affinity"] = 25;
  });
  assert.equal(first.event.type, "fieldTalk");
  assert.equal(first.event.sceneId, "greeting_first");
  for (const line of first.event.lines) {
    assertNoPlaceholderToken(line.text);
    assert.equal(line.text.includes("_first"), false);
    assert.equal(line.text.includes("_honorific"), false);
    assert.equal(line.text.includes("_catch"), false);
  }
});

test("交流の空振りは tick 非消費・関係値不変・noTalk:true を返し log だけ増える", () => {
  const data = freshData();
  const ctx = buildCtx({ data });
  const state = newGame(ctx, 1);
  const before = clone(state);
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(ctx, state, { type: "talk", place: "商店街" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "action");
  assert.equal(result.event.actionType, "talk");
  assert.equal(result.event.noTalk, true);
  assert.equal(result.event.sceneId, null);
  assert.equal(result.event.place, "商店街");
  assert.equal(result.event.tick, 0);
  assert.deepEqual(result.event.effects, []);
  assert.deepEqual(result.event.statChanges, {});
  const next = result.state;
  assert.equal(next.tick, before.tick);
  assert.deepEqual(next.feelings, before.feelings);
  assert.deepEqual(next.pairHistory, before.pairHistory);
  assert.deepEqual(next.pairFlags, before.pairFlags);
  assert.deepEqual(next.sceneLastUsed, before.sceneLastUsed);
  assert.equal(next.log.length, before.log.length + 1);
  assert.equal(next.log[next.log.length - 1].tick, before.tick);

  const noScene = talkFromState(dataWithScenes([]), 1, 0, "部室");
  assert.equal(noScene.ok, true);
  assert.equal(noScene.event.noTalk, true);
  assert.equal(noScene.state.tick, 0);
});

test("{topic} は既知の話題で注入され、getTopicLines は {kind,text} を返す", () => {
  const data = dataWithSyntheticScene({
    id: "topic_scene",
    lines: [{ speaker: "a", text: "話題: {topic}" }],
  });
  const cfg = configSenaSoloClub();
  const result = talkAtConfig(data, cfg, "部室", (state) => {
    state.world.log = [
      {
        id: 1,
        tick: cfg.tick,
        pairKey: "akagi|sena",
        place: "部室",
        kind: "daily",
        summaryKey: "w_sena_shopping",
        witnessMask: 31,
        knowMask: 31,
      },
    ];
  });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "topic_scene");
  assert.equal(/\{topic\}/.test(result.event.lines[0].text), false);
  assert.ok(result.event.lines[0].text.length > "話題: ".length);
  const lines = engine.getTopicLines(
    result.state,
    freshCast(),
    freshFullContent(),
    "player",
    "sena",
  );
  assert.ok(Array.isArray(lines) && lines.length > 0);
  for (const line of lines) {
    assert.ok(["witnessed", "heard"].includes(line.kind));
    assert.equal(typeof line.text, "string");
    assert.ok(line.text.length > 0);
    assertNoPlaceholderToken(line.text);
  }
});

test("話題は data.characters 順の witnessMask/knowMask で直接と伝聞を区別する", () => {
  const state = newGame();
  state.tick = 0;
  const bitOf = (id) => 1 << DATA_CHAR_IDS.indexOf(id);
  state.world.log = [
    {
      id: 1,
      tick: 0,
      pairKey: "akagi|minato",
      place: "部室",
      kind: "daily",
      summaryKey: "w_sena_shopping",
      witnessMask: bitOf("akagi") | bitOf("minato"),
      knowMask: bitOf("akagi") | bitOf("minato") | bitOf("sena"),
    },
  ];
  const heard = engine.getTopicLines(state, freshCast(), freshFullContent(), "sena", "player");
  assert.ok(heard.length > 0);
  assert.ok(heard.every((line) => line.kind === "heard"));
  assert.ok(heard.every((line) => line.text.includes("らしい")));
  const witnessed = engine.getTopicLines(state, freshCast(), freshFullContent(), "minato", "player");
  assert.ok(witnessed.length > 0);
  assert.ok(witnessed.every((line) => line.kind === "witnessed"));
});

test("extraScenes が候補に入り、pool が data.scenes のみでも gx_ 場面を選ぶ", () => {
  const data = freshData();
  data.scenes = [];
  const content = freshFullContent();
  const ctx = buildCtx({ data, content });
  const state = newGame(ctx, 1);
  const result = engine.performAction(ctx, state, { type: "talk", place: "部室" });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.ok(result.event.sceneId.startsWith("gx_"));
  const extra = content.extraScenes.find((scene) => scene.id === result.event.sceneId);
  assert.ok(extra, "選ばれた場面は content.extraScenes に存在する");
  for (const line of result.event.lines) {
    assertNoPlaceholderToken(line.text);
    assert.ok(line.text.length > 0);
  }
});

// --- matches ---

test("startMatch は needsMatch の kind だけで成功し試合状態とイベントを返す", () => {
  const ctx = freshCtx();
  const { state } = makeMatchState("region");
  const snapshot = JSON.stringify(state);
  const started = engine.startMatch(ctx, state, "region");
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(started.ok, true);
  assert.equal(started.event.type, "match");
  assert.equal(started.event.stage, "start");
  assert.equal(started.event.kind, "region");
  assert.equal(typeof started.event.title, "string");
  assert.ok(Array.isArray(started.event.supports));
  assert.deepEqual(started.state.match, {
    kind: "region",
    strategy: null,
    rounds: 1,
    round: 0,
    scores: [],
    support: [],
    rank: null,
    power: null,
    won: null,
  });
  assert.equal(engine.startMatch(ctx, started.state, "region").ok, false);
  assert.equal(engine.startMatch(ctx, state, "semi").ok, false);
  assert.equal(engine.startMatch(ctx, state, "bogus").ok, false);
  const { state: noFlag } = makeMatchState("final");
  noFlag.story.flags = ["物語開始"];
  const blocked = engine.startMatch(ctx, noFlag, "final");
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.state, noFlag);
});

test("chooseStrategy と submitTiming は境界を守り失敗時に状態を変えない", () => {
  const ctx = freshCtx();
  const { state } = makeMatchState("region");
  const started = engine.startMatch(ctx, state, "region");
  for (const strategy of ["attack", "guard", "bond"]) {
    const chosen = engine.chooseStrategy(started.state, strategy);
    assert.equal(chosen.ok, true);
    assert.equal(chosen.state.match.strategy, strategy);
    assert.equal(started.state.match.strategy, null);
  }
  const snapshot = JSON.stringify(started.state);
  assert.equal(engine.chooseStrategy(started.state, "bogus").ok, false);
  assert.equal(JSON.stringify(started.state), snapshot);
  const noMatch = newGame(ctx);
  const noMatchSnapshot = JSON.stringify(noMatch);
  const noMatchResult = engine.chooseStrategy(noMatch, "attack");
  assert.equal(noMatchResult.ok, false);
  assert.equal(JSON.stringify(noMatch), noMatchSnapshot);

  const chosen = engine.chooseStrategy(started.state, "attack").state;
  for (const bad of [-1, 101, NaN, Infinity, -Infinity, "50", null, undefined, {}]) {
    const before = JSON.stringify(chosen);
    const rejected = engine.submitTiming(ctx, chosen, bad);
    assert.equal(rejected.ok, false);
    assert.equal(rejected.roundEvent, null);
    assert.equal(typeof rejected.error, "string");
    assert.equal(JSON.stringify(chosen), before);
    assert.deepEqual(rejected.state, chosen);
  }
  for (const [precision, expected] of [
    [0, 0],
    [59.4, 59],
    [59.5, 60],
    [100, 100],
  ]) {
    const before = JSON.stringify(chosen);
    const submitted = engine.submitTiming(ctx, chosen, precision);
    assert.equal(submitted.ok, true);
    assert.equal(submitted.roundEvent.type, "match");
    assert.equal(submitted.roundEvent.stage, "round");
    assert.equal(submitted.roundEvent.round, 1);
    assert.equal(submitted.roundEvent.score, expected);
    assert.deepEqual(submitted.roundEvent.scores, [expected]);
    assert.equal(submitted.state.match.round, 1);
    assert.equal(JSON.stringify(chosen), before);
  }
  const completed = engine.submitTiming(ctx, chosen, 50).state;
  assert.equal(engine.submitTiming(ctx, completed, 50).ok, false);
});

test("finishMatch は地区予選の結果・状態・ログ・forceStory を更新し未完了は拒否する", () => {
  const ctx = freshCtx();
  const { state } = makeMatchState("region");
  const started = engine.startMatch(ctx, state, "region");
  const chosen = engine.chooseStrategy(started.state, "attack").state;
  const noStrategy = engine.finishMatch(ctx, started.state);
  assert.equal(noStrategy.ok, false);
  assert.equal(noStrategy.event, null);
  assert.deepEqual(noStrategy.state, started.state);
  const noRounds = engine.finishMatch(ctx, chosen);
  assert.equal(noRounds.ok, false);
  assert.equal(noRounds.event, null);
  assert.deepEqual(noRounds.state, chosen);

  const submitted = engine.submitTiming(ctx, chosen, 80).state;
  const snapshot = JSON.stringify(submitted);
  const finished = engine.finishMatch(ctx, submitted);
  assert.equal(JSON.stringify(submitted), snapshot);
  assert.equal(finished.ok, true);
  assert.equal(finished.event.type, "match");
  assert.equal(finished.event.stage, "result");
  assert.equal(finished.event.kind, "region");
  assert.equal(finished.event.power, 56);
  assert.equal(finished.event.threshold, 40);
  assert.deepEqual(finished.result, {
    power: 56,
    threshold: 40,
    rank: null,
    won: true,
    supports: [],
    avgTiming: 80,
    avgBond: 47.5,
  });
  assert.equal(finished.state.match, null);
  assert.equal(finished.state.tick, 7);
  assert.equal(finished.state.matchCount, 1);
  assert.equal(finished.state.forceStory, true);
  assert.equal(finished.state.log.length, 1);
  assert.deepEqual(finished.state.bracket, { region: "won", semi: "pending", final: "pending" });
  const finishedSnapshot = JSON.stringify(finished.state);
  const again = engine.finishMatch(ctx, finished.state);
  assert.equal(again.ok, false);
  assert.deepEqual(again.state, finished.state);
  assert.equal(JSON.stringify(finished.state), finishedSnapshot);
});

test("power 式は作戦補正・絆×1.5・体力境界・avgBond の向きを守る", () => {
  const { ctx } = makeMatchState("region");
  const baseState = (strategy, stamina = 20) => {
    const made = makeMatchState("region", (s) => {
      s.stats = { skill: 50, stamina, funds: 0, gearLv: 2 };
      for (const id of NPC_IDS) {
        s.feelings[`${"player"}|${id}|affinity`] = 50;
        s.feelings[`player|${id}|trust`] = 50;
      }
    });
    return made.state;
  };
  const attack = runMatch(ctx, baseState("attack"), "region", "attack", [100]);
  assert.deepEqual(attack.result, {
    power: 86,
    threshold: 40,
    rank: null,
    won: true,
    supports: [],
    avgTiming: 100,
    avgBond: 50,
  });
  assert.equal(runMatch(ctx, baseState("guard"), "region", "guard", [100]).result.power, 78);
  const bond = runMatch(ctx, baseState("bond"), "region", "bond", [100]);
  assert.equal(bond.result.power, 91);
  assert.equal(runMatch(ctx, baseState("attack", 19), "region", "attack", [100]).result.power, 76);
});

test("しきい値 40/55/60 の境界と地区・準決勝の進行保証・決勝のみ勝敗を守る", () => {
  const ctx = freshCtx();
  const thresholdState = (kind, skill, stamina, feelings) => {
    const made = makeMatchState(kind, (s) => {
      s.stats = { skill, stamina, funds: 0, gearLv: 0 };
      setZeroBond(s);
      if (feelings) feelings(s);
    });
    return made.state;
  };
  const regionBelow = runMatch(ctx, thresholdState("region", 98, 19), "region", "guard", [0]);
  assert.equal(regionBelow.result.power, 39);
  assert.equal(regionBelow.result.threshold, 40);
  assert.equal(regionBelow.result.won, false);
  assert.equal(regionBelow.state.bracket.region, "won");
  const regionAt = runMatch(ctx, thresholdState("region", 100, 19), "region", "guard", [0]);
  assert.equal(regionAt.result.power, 40);
  assert.equal(regionAt.result.won, true);
  assert.equal(regionAt.state.bracket.region, "won");

  const semiBase = (skill) => {
    const made = makeMatchState("semi", (s) => {
      s.stats = { skill, stamina: 20, funds: 0, gearLv: 0 };
      setZeroBond(s);
    });
    return made.state;
  };
  const semiBelow = runMatch(ctx, semiBase(98), "semi", "bond", [0, 0]);
  assert.equal(semiBelow.result.power, 54);
  assert.equal(semiBelow.result.threshold, 55);
  assert.equal(semiBelow.result.rank, "B");
  assert.equal(semiBelow.result.won, false);
  assert.equal(semiBelow.state.bracket.semi, "won");
  const semiAt = runMatch(ctx, semiBase(100), "semi", "bond", [0, 0]);
  assert.equal(semiAt.result.power, 55);
  assert.equal(semiAt.result.won, true);
  assert.equal(semiAt.state.bracket.semi, "won");

  const finalBase = (avg) => {
    const made = makeMatchState("final", (s) => {
      s.stats = { skill: 100, stamina: 20, funds: 0, gearLv: 0 };
      setZeroBond(s);
      for (const id of NPC_IDS) {
        s.feelings[`player|${id}|affinity`] = avg;
        s.feelings[`player|${id}|trust`] = avg;
      }
    });
    return made.state;
  };
  const finalBelow = runMatch(ctx, finalBase(9), "final", "bond", [0, 0, 0]);
  assert.equal(finalBelow.result.power, 59);
  assert.equal(finalBelow.result.threshold, 60);
  assert.equal(finalBelow.result.won, false);
  assert.deepEqual(finalBelow.state.bracket, { region: "won", semi: "won", final: "lost" });
  assert.equal(finalBelow.state.story.flags.includes("決勝勝利"), false);
  const finalAt = runMatch(ctx, finalBase(10), "final", "bond", [0, 0, 0]);
  assert.equal(finalAt.result.power, 60);
  assert.equal(finalAt.result.won, true);
  assert.equal(finalAt.state.bracket.final, "won");
  assert.equal(finalAt.state.story.flags.includes("決勝勝利"), true);
});

test("rank は差 +15/+5 境界で決まり準決勝の赤城補正が S/A/B で変わる", () => {
  const ctx = freshCtx();
  const semiState = () => {
    const made = makeMatchState("semi", (s) => {
      s.stats = { skill: 100, stamina: 20, funds: 0, gearLv: 0 };
      setZeroBond(s);
    });
    return made.state;
  };
  const cases = [
    [[0, 0], 55, "B", 0, 1],
    [[12, 12], 59, "B", 0, 1],
    [[16, 17], 60, "A", 1, 2],
    [[46, 47], 69, "A", 1, 2],
    [[50, 50], 70, "S", 2, 3],
  ];
  for (const [scores, power, rank, akagiAffinity, akagiTrust] of cases) {
    const result = runMatch(ctx, semiState(), "semi", "bond", scores);
    assert.equal(result.result.power, power);
    assert.equal(result.result.threshold, 55);
    assert.equal(result.result.rank, rank);
    assert.equal(result.state.feelings["player|akagi|affinity"], akagiAffinity);
    assert.equal(result.state.feelings["player|akagi|trust"], akagiTrust);
    assert.equal(result.state.bracket.semi, "won");
  }
  const lowSemi = runMatch(
    ctx,
    makeMatchState("semi", (s) => {
      s.stats = { skill: 0, stamina: 19, funds: 0, gearLv: 0 };
      setZeroBond(s);
    }).state,
    "semi",
    "guard",
    [0, 0],
  );
  assert.equal(lowSemi.result.won, false);
  assert.equal(lowSemi.result.rank, "B");
  assert.equal(lowSemi.state.bracket.semi, "won");
});

test("サポートは player→相手 の軸値 54/55 境界で発動し 54 では内訳に出ない", () => {
  const ctx = freshCtx();
  const finalWith = (value) => {
    const made = makeMatchState("final", (s) => {
      s.stats = { skill: 20, stamina: 80, funds: 0, gearLv: 0 };
      setZeroBond(s);
      s.feelings["player|minato|trust"] = value;
      s.feelings["player|sena|affinity"] = value;
      s.feelings["player|akagi|affinity"] = value;
      s.feelings["player|kurogane_jr|trust"] = value;
      for (const id of NPC_IDS) {
        s.feelings[`${id}|player|affinity`] = 100;
        s.feelings[`${id}|player|trust`] = 100;
      }
    });
    return made.state;
  };
  const at54 = runMatch(ctx, finalWith(54), "final", "guard", [10, 20, 30]);
  assert.deepEqual(at54.result.supports, []);
  assert.deepEqual(at54.started.event.supports, []);
  assert.deepEqual(at54.state.supportUsed, []);

  const at55 = runMatch(ctx, finalWith(55), "final", "guard", [10, 20, 30]);
  assert.equal(at55.result.power, 39);
  assert.equal(at55.result.threshold, 60);
  assert.equal(at55.result.avgTiming, 50);
  assert.equal(at55.result.avgBond, 27.5);
  const ids = ["minato_command", "sena_heal", "akagi_spirit", "kurogane_analyze"];
  assert.deepEqual([...at55.result.supports.map((s) => s.id)].sort(), [...ids].sort());
  assert.deepEqual([...at55.started.event.supports].sort(), [...ids].sort());
  assert.deepEqual([...at55.state.supportUsed].sort(), [...ids].sort());
  for (const support of at55.result.supports) {
    assert.ok(support.name.length > 0);
    assert.ok(support.detail.length > 0);
  }
  const detailById = Object.fromEntries(at55.result.supports.map((s) => [s.id, s.detail]));
  assert.ok(detailById.minato_command.includes("50"));
  assert.ok(detailById.sena_heal.includes("平均"));
  assert.ok(detailById.akagi_spirit.includes("6"));
  assert.ok(detailById.kurogane_analyze.includes("10"));

  const wrongAxes = makeMatchState("final", (s) => {
    s.stats = { skill: 20, stamina: 80, funds: 0, gearLv: 0 };
    setZeroBond(s);
    s.feelings["player|minato|affinity"] = 100;
    s.feelings["player|minato|trust"] = 54;
    s.feelings["player|sena|trust"] = 100;
    s.feelings["player|sena|affinity"] = 54;
    s.feelings["player|akagi|trust"] = 100;
    s.feelings["player|akagi|affinity"] = 54;
    s.feelings["player|kurogane_jr|affinity"] = 100;
    s.feelings["player|kurogane_jr|trust"] = 54;
  });
  const wrong = runMatch(ctx, wrongAxes.state, "final", "guard", [10, 20, 30]);
  assert.deepEqual(wrong.result.supports, []);
  assert.deepEqual(wrong.state.supportUsed, []);
});

test("各サポート効果は采配・手当て・気合は決勝のみ・解析で内訳と結果に一致する", () => {
  const ctx = freshCtx();
  const finalState = (mutate) =>
    makeMatchState("final", (s) => {
      s.stats = { skill: 20, stamina: 80, funds: 0, gearLv: 0 };
      setZeroBond(s);
      mutate(s);
    }).state;
  const minato = runMatch(
    ctx,
    finalState((s) => {
      s.feelings["player|minato|trust"] = 55;
    }),
    "final",
    "guard",
    [10, 40, 60],
  );
  assert.deepEqual(minato.result.supports.map((s) => s.id), ["minato_command"]);
  assert.ok(Math.abs(minato.result.avgTiming - 160 / 3) < 1e-9);
  assert.equal(minato.result.power, 28);
  assert.deepEqual(minato.state.supportUsed, ["minato_command"]);

  const sena = runMatch(
    ctx,
    finalState((s) => {
      s.feelings["player|sena|affinity"] = 55;
    }),
    "final",
    "guard",
    [10, 80, 100],
  );
  assert.deepEqual(sena.result.supports.map((s) => s.id), ["sena_heal"]);
  assert.equal(sena.result.avgTiming, 81);
  assert.equal(sena.result.power, 36);

  const akagiState = (kind) =>
    makeMatchState(kind, (s) => {
      s.stats = { skill: 20, stamina: 80, funds: 0, gearLv: 0 };
      setZeroBond(s);
      s.feelings["player|akagi|affinity"] = 55;
    }).state;
  const akagiFinal = runMatch(ctx, akagiState("final"), "final", "guard", [50, 50, 50]);
  assert.deepEqual(akagiFinal.result.supports.map((s) => s.id), ["akagi_spirit"]);
  assert.equal(akagiFinal.result.power, 33);
  const akagiRegion = runMatch(ctx, akagiState("region"), "region", "guard", [50]);
  assert.equal(akagiRegion.result.power, 27);
  assert.deepEqual(akagiRegion.result.supports, []);
  const akagiSemi = runMatch(ctx, akagiState("semi"), "semi", "guard", [50, 50]);
  assert.deepEqual(akagiSemi.result.supports, []);

  const kurogane = runMatch(
    ctx,
    finalState((s) => {
      s.feelings["player|kurogane_jr|trust"] = 55;
    }),
    "final",
    "guard",
    [50, 50, 50],
  );
  assert.deepEqual(kurogane.result.supports.map((s) => s.id), ["kurogane_analyze"]);
  assert.equal(kurogane.result.power, 27);
});

test("決断 final の選択は決勝 power に +FINAL_WORDS_BONUS を加え、複数試合で matchCount と supportUsed が累積する", () => {
  const ctx = freshCtx();
  const base = (finalChoice) =>
    makeMatchState("final", (s) => {
      s.stats = { skill: 50, stamina: 20, funds: 0, gearLv: 0 };
      setZeroBond(s);
      s.decisions.final = finalChoice;
    }).state;
  const noChoice = runMatch(ctx, base(null), "final", "attack", [80, 80, 80]);
  const chosen = runMatch(ctx, base("minato"), "final", "attack", [80, 80, 80]);
  assert.equal(noChoice.result.power, 57);
  assert.equal(chosen.result.power, 60);
  assert.equal(chosen.result.power - noChoice.result.power, engine.RULES.FINAL_WORDS_BONUS);

  const region = runMatch(
    ctx,
    makeMatchState("region", (s) => {
      s.feelings["player|minato|trust"] = 55;
    }).state,
    "region",
    "attack",
    [80],
  );
  assert.equal(region.state.matchCount, 1);
  assert.deepEqual(region.state.supportUsed, ["minato_command"]);
  const semiState = region.state;
  semiState.tick = 10;
  semiState.bracket.semi = "pending";
  semiState.decisions.semi = "silent";
  const semi = runMatch(ctx, semiState, "semi", "attack", [80, 80]);
  assert.equal(semi.state.matchCount, 2);
  assert.deepEqual(semi.state.supportUsed, ["minato_command", "minato_command"]);
});

test("timingGaugePeriod は基本1600ms・解析サポート発動中1760msを返す", () => {
  const ctx = freshCtx();
  assert.equal(typeof engine.timingGaugePeriod, "function");
  assert.equal(engine.RULES.GAUGE_PERIOD_MS, 1600);
  const state = newGame(ctx, 1);
  for (const kind of ["region", "semi", "final"]) {
    assert.equal(engine.timingGaugePeriod(state, kind), 1600);
  }
  const { state: analyzeState } = makeMatchState("final", (s) => {
    s.match = {
      kind: "final",
      strategy: "attack",
      rounds: 3,
      round: 0,
      scores: [],
      support: ["kurogane_analyze"],
      rank: null,
      power: null,
      won: null,
    };
  });
  assert.equal(engine.timingGaugePeriod(analyzeState, "final"), 1760);
  const { state: otherState } = makeMatchState("final", (s) => {
    s.match = {
      kind: "final",
      strategy: "attack",
      rounds: 3,
      round: 0,
      scores: [],
      support: ["sena_heal"],
      rank: null,
      power: null,
      won: null,
    };
  });
  assert.equal(engine.timingGaugePeriod(otherState, "final"), 1600);
});

// --- decisions ---

test("chooseDecision の semi は選択肢ごとの効果を1回だけ適用する", () => {
  const ctx = freshCtx();
  const makeSemiState = () => {
    const state = newGame(ctx);
    state.chapter = 2;
    state.tick = 10;
    state.bracket = { region: "won", semi: "pending", final: "pending" };
    state.decisions = { semi: null, yuki: null, final: null };
    return state;
  };
  const cases = [
    ["cheer", { "player|akagi|affinity": 53, "player|akagi|trust": 47 }],
    ["provoke", { "player|akagi|affinity": 51, "player|akagi|trust": 48 }],
    ["silent", { "player|akagi|affinity": 50, "player|akagi|trust": 46 }],
  ];
  for (const [option, expectedFeelings] of cases) {
    const state = makeSemiState();
    const snapshot = JSON.stringify(state);
    const result = engine.chooseDecision(ctx, state, "semi", option);
    assert.equal(JSON.stringify(state), snapshot);
    assert.equal(result.ok, true);
    assert.equal(result.event.type, "decision");
    assert.equal(result.event.decisionId, "semi");
    assert.equal(result.event.optionId, option);
    assert.equal(result.event.title, CONTENT.decisions.semi.title);
    assert.ok(result.event.lines.length > 0);
    assert.ok(result.event.effects.length > 0);
    assert.equal(result.state.decisions.semi, option);
    for (const [key, value] of Object.entries(expectedFeelings)) {
      assert.equal(result.state.feelings[key], value);
    }
  }
  const original = makeSemiState();
  const chosen = engine.chooseDecision(ctx, original, "semi", "cheer").state;
  const chosenSnapshot = JSON.stringify(chosen);
  const again = engine.chooseDecision(ctx, chosen, "semi", "provoke");
  assert.equal(again.ok, false);
  assert.equal(JSON.stringify(chosen), chosenSnapshot);
  assert.equal(engine.chooseDecision(ctx, original, "semi", "bogus").ok, false);
  assert.equal(engine.chooseDecision(ctx, original, "bogus", "cheer").ok, false);
});

test("chooseDecision の yuki は本音フラグと数値効果を適用し clamp・1回性を守る", () => {
  const ctx = freshCtx();
  const makeYukiState = () => {
    const state = newGame(ctx);
    state.chapter = 2;
    state.tick = 15;
    state.decisions = { semi: "silent", yuki: null, final: null };
    return state;
  };
  const honestState = makeYukiState();
  const snapshot = JSON.stringify(honestState);
  const honest = engine.chooseDecision(ctx, honestState, "yuki", "honest");
  assert.equal(JSON.stringify(honestState), snapshot);
  assert.equal(honest.ok, true);
  assert.equal(honest.event.optionId, "honest");
  assert.equal(honest.state.decisions.yuki, "honest");
  assert.equal(honest.state.feelings["player|sena|affinity"], 54);
  assert.equal(honest.state.feelings["player|sena|romance"], 33);
  assert.ok(honest.state.story.flags.includes("ユキに本音"));
  assert.equal(honest.event.effects.length, 2);

  const dodge = engine.chooseDecision(ctx, makeYukiState(), "yuki", "dodge");
  assert.equal(dodge.ok, true);
  assert.equal(dodge.state.feelings["player|sena|affinity"], 48);
  assert.equal(dodge.state.story.flags.includes("ユキに本音"), false);

  const clampState = makeYukiState();
  clampState.feelings["player|sena|affinity"] = 1;
  const clamped = engine.chooseDecision(ctx, clampState, "yuki", "dodge");
  assert.equal(clamped.ok, true);
  assert.equal(clamped.state.feelings["player|sena|affinity"], 0);
  assert.equal(clamped.event.effects[0].before, 1);
  assert.equal(clamped.event.effects[0].after, 0);
  assert.equal(engine.chooseDecision(ctx, honest.state, "yuki", "dodge").ok, false);
});

test("chooseDecision の final は全選択肢を受け付け数値効果なしで決断だけを記録する", () => {
  const ctx = freshCtx();
  for (const option of ["minato", "yuki", "akagi", "kurogane"]) {
    const state = newGame(ctx);
    state.chapter = 3;
    state.tick = 18;
    state.decisions = { semi: "silent", yuki: "dodge", final: null };
    const snapshot = JSON.stringify(state);
    const result = engine.chooseDecision(ctx, state, "final", option);
    assert.equal(JSON.stringify(state), snapshot);
    assert.equal(result.ok, true);
    assert.equal(result.event.decisionId, "final");
    assert.equal(result.event.optionId, option);
    assert.equal(result.event.title, CONTENT.decisions.final.title);
    assert.deepEqual(result.event.effects, []);
    assert.ok(result.event.lines.length > 0);
    assert.equal(result.state.decisions.final, option);
    assert.deepEqual(result.state.feelings, state.feelings);
  }
  const state = newGame(ctx);
  state.decisions = { semi: "silent", yuki: "dodge", final: null };
  const chosen = engine.chooseDecision(ctx, state, "final", "minato").state;
  assert.equal(engine.chooseDecision(ctx, chosen, "final", "yuki").ok, false);
  assert.equal(engine.chooseDecision(ctx, state, "final", "bogus").ok, false);
});

// --- world tick (engine layer) ---

test("advanceWorld は同一 tick で冪等で入力を破壊しない", () => {
  const ctx = freshCtx();
  const state = newGame(ctx, 1);
  const snapshot = JSON.stringify(state);
  const first = engine.advanceWorld(ctx, state);
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(first.world.lastTick, 0);
  assert.ok(first.world.log.length > 0);
  const firstSnapshot = JSON.stringify(first);
  const second = engine.advanceWorld(ctx, first);
  assert.equal(JSON.stringify(second), firstSnapshot);
  assert.equal(second.world.lastTick, 0);
  assert.equal(second.world.log.length, first.world.log.length);
});

test("NPC 移動は意図に従い対象の居場所へ移動し practice/rest はスケジュールの場所を保つ", () => {
  const ctx = freshCtx();
  const relationKinds = ["seek", "support", "rival", "avoid"];
  for (let tick = 0; tick < 6; tick++) {
    const state = newGame(ctx, 1);
    state.tick = tick;
    const playerBefore = state.locations.player;
    const moved = engine.advanceWorld(ctx, state);
    const schedule = locationsAt(1, tick);
    assert.equal(moved.locations.player, playerBefore);
    assert.deepEqual(Object.keys(moved.world.intents).sort(), [...NPC_IDS].sort());
    for (const id of NPC_IDS) {
      const intent = moved.world.intents[id];
      assert.ok(["seek", "support", "rival", "avoid", "practice", "rest"].includes(intent.kind));
      if (relationKinds.includes(intent.kind)) {
        assert.ok(NPC_IDS.includes(intent.target));
        assert.notEqual(intent.target, id);
        // 移動は順に確定するため、対象が先に移動していれば対象の最終位置、まだなら対象のスケジュール位置になる。
        const targetCandidates = [schedule[intent.target], moved.locations[intent.target]];
        assert.ok(
          targetCandidates.includes(moved.locations[id]),
          `${id} が対象 ${intent.target} の居場所へ移動する`,
        );
      } else {
        assert.equal(intent.target, null);
        assert.equal(moved.locations[id], schedule[id], `${id} はスケジュールの場所を保つ`);
        assert.ok(CAST[id].schedule.includes(moved.locations[id]), `${id} は schedule 内`);
      }
    }
    const again = engine.advanceWorld(ctx, state);
    assert.deepEqual(again.locations, moved.locations);
  }
  const first = engine.advanceWorld(ctx, newGame(ctx, 1));
  const other = engine.advanceWorld(ctx, newGame(ctx, 2));
  assert.notDeepEqual(first.locations, other.locations);
});

test("遭遇イベントは最大2件/ tick・決定的で 24 tick で20件以上・pairCooldown を守る", () => {
  const ctx = freshCtx();
  const castEventKeys = new Set();
  for (const character of Object.values(CAST)) {
    for (const event of character.worldEvents) castEventKeys.add(event.summaryKey);
  }
  let state = newGame(ctx, 1);
  let offscreenCount = 0;
  const cooldownRespected = [];
  for (let tick = 0; tick < 24; tick++) {
    state = clone(state);
    state.tick = tick;
    const previousCooldown = clone(state.world.pairCooldown);
    const next = engine.advanceWorld(ctx, state);
    const added = next.world.log.filter((entry) => entry.tick === tick);
    const offscreen = added.filter((entry) => castEventKeys.has(entry.summaryKey));
    assert.ok(offscreen.length <= engine.RULES.WORLD_EVENTS_PER_TICK);
    offscreenCount += offscreen.length;
    for (const entry of offscreen) {
      assert.ok(!previousCooldown[entry.pairKey] || previousCooldown[entry.pairKey] <= tick);
      assert.equal(next.world.pairCooldown[entry.pairKey], tick + engine.RULES.PAIR_COOLDOWN);
      assert.notEqual(entry.place, null, "遭遇イベントは同場所で起きる");
      const [a, b] = entry.pairKey.split("|");
      assert.equal(next.locations[a], next.locations[b]);
    }
    cooldownRespected.push(offscreen.length);
    state = next;
  }
  assert.ok(offscreenCount >= 20, `オフスクリーン出来事が20件以上: ${offscreenCount}`);
  assert.ok(cooldownRespected.some((count) => count > 0));
});

test("遭遇イベントの effects は cast の定義どおり参加者へ clamp 付きで適用される", () => {
  const ctx = freshCtx();
  const state = newGame(ctx, 1);
  const before = clone(state);
  const next = engine.advanceWorld(ctx, state);
  const eventsBySummary = new Map();
  for (const character of Object.values(CAST)) {
    for (const event of character.worldEvents) eventsBySummary.set(event.summaryKey, event);
  }
  const added = next.world.log.filter((entry) => entry.tick === 0);
  let applied = 0;
  const expected = clone(before.feelings);
  for (const entry of added) {
    const event = eventsBySummary.get(entry.summaryKey);
    if (!event) continue;
    applied++;
    const [a, b] = entry.pairKey
      .split("|")
      .sort((left, right) => DATA_CHAR_IDS.indexOf(left) - DATA_CHAR_IDS.indexOf(right));
    for (const effect of event.effects || []) {
      const resolve = (token) => (token === "a" ? a : token === "b" ? b : token);
      const from = resolve(effect.from);
      const to = resolve(effect.to);
      const key = `${from}|${to}|${effect.axis}`;
      const current = Object.prototype.hasOwnProperty.call(expected, key) ? expected[key] : 50;
      expected[key] = Math.max(0, Math.min(100, current + effect.delta));
    }
  }
  assert.ok(applied > 0);
  for (const [key, value] of Object.entries(expected)) {
    if (value !== before.feelings[key]) {
      assert.equal(next.feelings[key], value, `${key} の効果が一致する`);
    }
  }
  assert.ok(Object.keys(expected).some((key) => expected[key] !== before.feelings[key]));
});

test("witnessMask は変質せず knowMask の噂拡大は1 tick 最大3人で witness を包含する", () => {
  const ctx = freshCtx();
  const popcount = (n) => {
    let value = n;
    let count = 0;
    while (value) {
      count += value & 1;
      value >>>= 1;
    }
    return count;
  };
  let state = newGame(ctx, 1);
  const observed = new Map();
  for (let tick = 0; tick < 12; tick++) {
    state = clone(state);
    state.tick = tick;
    state = engine.advanceWorld(ctx, state);
    for (const entry of state.world.log) {
      if ((entry.knowMask & entry.witnessMask) !== entry.witnessMask) {
        assert.fail(`witnessMask が knowMask に含まれない: ${entry.id}`);
      }
      if (!observed.has(entry.id)) {
        observed.set(entry.id, { witness: entry.witnessMask, know: entry.knowMask });
        assert.ok(popcount(entry.knowMask & ~entry.witnessMask) <= engine.RULES.RUMOR_SPREAD_MAX);
      } else {
        const previous = observed.get(entry.id);
        assert.equal(entry.witnessMask, previous.witness, "witnessMask は不変");
        const delta = popcount(entry.knowMask & ~previous.know);
        assert.ok(delta <= engine.RULES.RUMOR_SPREAD_MAX, `噂の拡大が上限内: ${delta}`);
        observed.set(entry.id, { witness: entry.witnessMask, know: entry.knowMask });
      }
    }
  }
  assert.ok(observed.size > 0);
});

test("witnessMask/knowMask のビットは data.characters の順で参加者を含む", () => {
  const ctx = freshCtx();
  const bitOf = (id) => 1 << DATA_CHAR_IDS.indexOf(id);
  let state = newGame(ctx, 1);
  const violations = [];
  for (let tick = 0; tick < 6; tick++) {
    state = clone(state);
    state.tick = tick;
    state = engine.advanceWorld(ctx, state);
    for (const entry of state.world.log) {
      if (entry.kind === "arc" || entry.kind === "drift" || entry.kind === "harmony") continue;
      const [a, b] = entry.pairKey.split("|");
      const expected = bitOf(a) | bitOf(b);
      if ((entry.witnessMask & expected) !== expected) {
        violations.push({ tick, pairKey: entry.pairKey, witnessMask: entry.witnessMask, expected });
      }
    }
  }
  assert.deepEqual(violations.slice(0, 3), [], "参加者ビットが data.characters 順で witnessMask に含まれる");
});

test("world.log は80件上限で古い順に削除され mood は day 進行で min(4, floor(tick/4)) になる", () => {
  const ctx = freshCtx();
  let state = newGame(ctx, 1);
  for (let tick = 0; tick < 100; tick++) {
    state = clone(state);
    state.tick = tick;
    state = engine.advanceWorld(ctx, state);
  }
  assert.equal(state.world.log.length, engine.RULES.WORLD_LOG_MAX);
  assert.equal(state.world.log.length, 80);
  assert.equal(state.world.log[0].id, state.world.log[state.world.log.length - 1].id - 79);

  for (const tick of [0, 3, 4, 7, 8, 11, 12, 15, 16, 20, 24, 99]) {
    const fresh = newGame(ctx, 1);
    fresh.tick = tick;
    const moved = engine.advanceWorld(ctx, fresh);
    assert.equal(moved.world.mood, Math.min(4, Math.floor(tick / 4)));
  }
});

test("NPC アークは条件を満たすと 0→1→2→3 と進み最大3で止まり routeFlags と arc log を残す", () => {
  const ctx = freshCtx();
  let state = newGame(ctx, 1);
  state.tick = 18;
  for (const id of NPC_IDS) {
    for (const axis of AXIS_NAMES) state.feelings[`player|${id}|${axis}`] = 100;
  }
  const expectedKeys = {
    minato: ["minato_wall", "minato_notebook", "minato_past"],
    sena: ["sena_smile", "sena_tired", "sena_rest"],
    akagi: ["akagi_pride", "akagi_confession", "akagi_rival"],
    kurogane_jr: ["ren_silence", "ren_past", "ren_place"],
  };
  for (let stage = 1; stage <= 3; stage++) {
    state = clone(state);
    state.tick = 17 + stage;
    const moved = engine.advanceWorld(ctx, state);
    for (const id of NPC_IDS) {
      assert.equal(moved.arcs[id], stage);
      assert.equal(moved.routeFlags[expectedKeys[id][stage - 1]], true);
    }
    const arcLogs = moved.world.log.filter(
      (entry) => entry.tick === 17 + stage && entry.kind === "arc",
    );
    assert.equal(arcLogs.length, 4);
    state = moved;
  }
  state = clone(state);
  state.tick = 22;
  const capped = engine.advanceWorld(ctx, state);
  for (const id of NPC_IDS) assert.equal(capped.arcs[id], 3);
});

function baseIntentTraits(overrides = {}) {
  return {
    social: 0,
    caring: 0,
    rivalry: 0,
    reserve: 0,
    diligent: 0,
    ...overrides,
  };
}

function castWithTraits(traitOverrides) {
  const cast = freshCast();
  for (const id of NPC_IDS) {
    cast[id].traits = baseIntentTraits(traitOverrides[id] || {});
  }
  return cast;
}

function advanceWithIntents(cast, stateMutator = null, seed = 1, tick = 0) {
  const ctx = buildCtx({ cast });
  const state = newGame(ctx, seed);
  state.tick = tick;
  if (stateMutator) stateMutator(state);
  return { ctx, state, next: engine.advanceWorld(ctx, state) };
}

test("意図スコアは traits の6種で決定的に最大候補を選び 入力状態を破壊しない", () => {
  const traitCases = [
    { kind: "seek", trait: "social", value: 100 },
    { kind: "support", trait: "caring", value: 100 },
    { kind: "rival", trait: "rivalry", value: 100 },
    { kind: "avoid", trait: "reserve", value: 100 },
    { kind: "practice", trait: "diligent", value: 100 },
    { kind: "rest", trait: "diligent", value: 0 },
  ];
  for (const { kind, trait, value } of traitCases) {
    const cast = castWithTraits({
      minato: baseIntentTraits({
        social: 0,
        caring: 0,
        rivalry: 0,
        reserve: 0,
        diligent: kind === "practice" || kind === "rest" ? value : 50,
        [trait]: value,
      }),
    });
    const { ctx, state, next } = advanceWithIntents(cast);
    const snapshot = JSON.stringify(state);
    const intent = next.world.intents.minato;
    assert.equal(intent.kind, kind, `traits による ${kind} 選択`);
    if (kind === "practice" || kind === "rest") {
      assert.equal(intent.target, null);
    } else {
      assert.ok(NPC_IDS.includes(intent.target));
      assert.notEqual(intent.target, "minato");
    }
    assert.equal(JSON.stringify(state), snapshot, "advanceWorld は入力を破壊しない");
    const again = engine.advanceWorld(ctx, state);
    assert.deepEqual(again.world.intents, next.world.intents);
  }
});

test("意図スコアの関係項は affinity/trust に応じて rival・seek・support・avoid を切り替える", () => {
  const traits = { social: 40, caring: 40, rivalry: 40, reserve: 40, diligent: 48 };
  const cases = [
    { affinity: 0, trust: 0, expected: "rival" },
    { affinity: 100, trust: 0, expected: "seek" },
    { affinity: 0, trust: 100, expected: "support" },
  ];
  for (const { affinity, trust, expected } of cases) {
    const cast = castWithTraits({
      minato: traits,
      sena: traits,
      akagi: traits,
      kurogane_jr: traits,
    });
    const { next } = advanceWithIntents(
      cast,
      (state) => {
        for (const other of [...NPC_IDS.filter((id) => id !== "minato"), "player"]) {
          state.feelings[`minato|${other}|affinity`] = affinity;
          state.feelings[`minato|${other}|trust`] = trust;
        }
      },
    );
    const intent = next.world.intents.minato;
    assert.equal(intent.kind, expected, `affinity=${affinity} trust=${trust}`);
    assert.ok(NPC_IDS.includes(intent.target));
    assert.notEqual(intent.target, "minato");
  }

  const avoidTraits = { social: 0, caring: 0, rivalry: 0, reserve: 50, diligent: 50 };
  for (const [trust, expected] of [
    [0, "avoid"],
    [100, "practice"],
  ]) {
    const cast = castWithTraits({
      minato: avoidTraits,
      sena: avoidTraits,
      akagi: avoidTraits,
      kurogane_jr: avoidTraits,
    });
    const { next } = advanceWithIntents(cast, (state) => {
      for (const other of [...NPC_IDS.filter((id) => id !== "minato"), "player"]) {
        state.feelings[`minato|${other}|affinity`] = 50;
        state.feelings[`minato|${other}|trust`] = trust;
      }
    });
    const intent = next.world.intents.minato;
    assert.equal(intent.kind, expected, `avoid の trust 項: trust=${trust}`);
    if (expected === "avoid") {
      assert.ok(NPC_IDS.includes(intent.target));
      assert.notEqual(intent.target, "minato");
    } else {
      assert.equal(intent.target, null);
    }
  }
});

test("意図の直近ペアペナルティ 20 は直近2 tick以内の同一ペアで適用され3 tick以上前では適用されない", () => {
  const traits = { social: 0, caring: 0, rivalry: 0, reserve: 0, diligent: 48 };
  const buildAndRun = (logTick) => {
    const cast = castWithTraits({ minato: { ...traits, social: 40 } });
    return advanceWithIntents(
      cast,
      (state) => {
        for (const other of NPC_IDS.filter((id) => id !== "minato")) {
          state.feelings[`minato|${other}|affinity`] = 50;
          state.feelings[`minato|${other}|trust`] = 80;
        }
        if (logTick !== null) {
          state.world.log = NPC_IDS.filter((id) => id !== "minato").map((other, index) => ({
            id: index + 1,
            tick: logTick,
            pairKey: pairKey("minato", other),
            place: "部室",
            kind: "daily",
            summaryKey: "w_minato_tea",
            witnessMask: 0,
            knowMask: 0,
          }));
        }
      },
      1,
      5,
    ).next;
  };
  assert.equal(buildAndRun(null).world.intents.minato.kind, "seek");
  const boundary = buildAndRun(3); // tick 5 - 3 = 2 は直近2 tick以内
  assert.ok(["practice", "rest"].includes(boundary.world.intents.minato.kind));
  const old = buildAndRun(2); // tick 5 - 2 = 3 は範囲外
  assert.equal(old.world.intents.minato.kind, "seek");
});

test("意図の前 tick 同一 kind ペナルティ 8 は rest と practice の選択を反転させる", () => {
  const cast = castWithTraits({ minato: baseIntentTraits({ diligent: 48 }) });
  const ctx = buildCtx({ cast });
  const base = engine.advanceWorld(ctx, newGame(ctx, 1));
  for (const [previousKind, expected] of [
    ["practice", "rest"],
    ["rest", "practice"],
  ]) {
    const state = clone(base);
    state.tick = 1;
    state.world.intents.minato = { kind: previousKind, target: null };
    const snapshot = JSON.stringify(state);
    const next = engine.advanceWorld(ctx, state);
    assert.equal(JSON.stringify(state), snapshot);
    assert.equal(next.world.intents.minato.kind, expected);
    assert.equal(next.world.intents.minato.target, null);
    assert.deepEqual(engine.advanceWorld(ctx, state).world.intents, next.world.intents);
  }
});

test("意図別の移動: seek/support/rival/avoid は対象の居場所へ移動し practice/rest はスケジュールに留まる", () => {
  const relationTraits = [
    ["seek", "social"],
    ["support", "caring"],
    ["rival", "rivalry"],
    ["avoid", "reserve"],
  ];
  for (const [kind, trait] of relationTraits) {
    const cast = castWithTraits({
      minato: baseIntentTraits({ [trait]: 100, diligent: 50 }),
    });
    const { next } = advanceWithIntents(cast);
    const intent = next.world.intents.minato;
    assert.equal(intent.kind, kind);
    assert.ok(NPC_IDS.includes(intent.target));
    assert.notEqual(intent.target, "minato");
    assert.equal(next.locations.minato, next.locations[intent.target]);
    assert.equal(next.locations.player, "部室");
    const targetIntent = next.world.intents[intent.target];
    assert.equal(targetIntent.kind, "rest");
    assert.equal(targetIntent.target, null);
  }

  const restCast = castWithTraits({});
  const { next } = advanceWithIntents(restCast);
  for (const id of NPC_IDS) {
    assert.deepEqual(next.world.intents[id], { kind: "rest", target: null });
    assert.ok(CAST[id].schedule.includes(next.locations[id]));
  }
  assert.equal(next.locations.player, "部室");
});

test("同場所の対象ペアだけが遭遇し kind 優先・cooldown・目撃マスクを守り 遠隔イベントは起きない", () => {
  const allRest = advanceWithIntents(castWithTraits({})).next;
  assert.deepEqual(allRest.world.log, [], "対象意図の無い全 rest では旧来の遠隔イベントが起きない");
  assert.deepEqual(allRest.world.pairCooldown, {});

  const preferences = {
    seek: ["bond", "daily"],
    support: ["bond", "daily"],
    rival: ["rivalry", "conflict", "daily"],
    avoid: ["conflict", "daily"],
  };
  const relationTraits = [
    ["seek", "social"],
    ["support", "caring"],
    ["rival", "rivalry"],
    ["avoid", "reserve"],
  ];
  const allEvents = Object.values(freshCast()).flatMap((character) => character.worldEvents || []);
  const bitOf = (id) => 1 << DATA_CHAR_IDS.indexOf(id);
  for (const [kind, trait] of relationTraits) {
    const cast = castWithTraits({
      minato: baseIntentTraits({ [trait]: 100, diligent: 50 }),
    });
    const { next } = advanceWithIntents(cast);
    const intent = next.world.intents.minato;
    assert.equal(intent.kind, kind);
    const added = next.world.log.filter((entry) => entry.tick === 0);
    assert.equal(added.length, 1, `${kind} の対象ペアが1件遭遇する`);
    const entry = added[0];
    assert.equal(entry.pairKey, pairKey("minato", intent.target));
    assert.equal(entry.place, next.locations.minato);
    assert.equal(next.locations.minato, next.locations[intent.target]);
    assert.equal(next.world.pairCooldown[entry.pairKey], engine.RULES.PAIR_COOLDOWN);
    const definition = allEvents.find((event) => event.summaryKey === entry.summaryKey);
    assert.ok(definition, `${entry.summaryKey} が cast の worldEvents に存在する`);
    assert.ok(
      definition.kinds.some((candidateKind) => preferences[kind].includes(candidateKind)),
      `${kind} の遭遇 kind 優先`,
    );
    const participantBits = bitOf("minato") | bitOf(intent.target);
    assert.equal(entry.witnessMask & participantBits, participantBits);
    assert.equal(entry.knowMask & entry.witnessMask, entry.witnessMask);
  }
});

test("遭遇イベントは affinity 非対称 25 以上で conflict を優先し 24 以下では意図優先に戻る", () => {
  const allEvents = Object.values(freshCast()).flatMap((character) => character.worldEvents || []);
  const definitionOf = (entry) => allEvents.find((event) => event.summaryKey === entry.summaryKey);
  const runWithAsymmetry = (minatoToAkagi, akagiToMinato) => {
    const cast = castWithTraits({ minato: baseIntentTraits({ social: 100, diligent: 50 }) });
    const { next } = advanceWithIntents(
      cast,
      (state) => {
        state.feelings["minato|akagi|affinity"] = minatoToAkagi;
        state.feelings["akagi|minato|affinity"] = akagiToMinato;
      },
      2,
    );
    const intent = next.world.intents.minato;
    assert.equal(intent.kind, "seek");
    assert.equal(intent.target, "akagi");
    const entries = next.world.log.filter((entry) => entry.tick === 0 && entry.pairKey === pairKey("minato", "akagi"));
    assert.equal(entries.length, 1, "対象ペアの遭遇が1件起きる");
    const definition = definitionOf(entries[0]);
    assert.ok(definition, `${entries[0].summaryKey} が cast の worldEvents に存在する`);
    return definition;
  };

  const clash = runWithAsymmetry(60, 35);
  assert.ok(clash.kinds.includes("conflict"), "差 25 以上は conflict 候補を優先する");

  const calm = runWithAsymmetry(60, 36);
  assert.equal(calm.kinds.includes("conflict"), false, "差 24 以下では conflict を優先しない");
  assert.ok(calm.kinds.some((kind) => ["bond", "daily"].includes(kind)), "seek の通常優先に戻る");
});

test("buildIntentContexts は NPC4人分だけを自分視点の関係と witness 直近最大5件で返す", () => {
  const ctx = freshCtx();
  const state = newGame(ctx, 1);
  state.feelings["minato|akagi|affinity"] = 77;
  state.feelings["minato|akagi|trust"] = 66;
  state.feelings["minato|akagi|romance"] = 55;
  state.feelings["akagi|minato|affinity"] = 11;
  state.feelings["akagi|minato|trust"] = 22;
  state.feelings["akagi|minato|romance"] = 33;

  const bitOf = (id) => 1 << DATA_CHAR_IDS.indexOf(id);
  const minatoBit = bitOf("minato");
  const witnessEvents = freshCast().minato.worldEvents.slice(0, 6);
  assert.equal(witnessEvents.length, 6);
  const knowOnlyEvent = freshCast().sena.worldEvents.find(
    (event) => !witnessEvents.some((witness) => witness.summaryKey === event.summaryKey),
  );
  assert.ok(knowOnlyEvent);
  state.world.log = [
    ...witnessEvents.map((event, index) => ({
      id: index + 1,
      tick: index,
      pairKey: "akagi|minato",
      place: "部室",
      kind: "daily",
      summaryKey: event.summaryKey,
      witnessMask: minatoBit,
      knowMask: minatoBit,
    })),
    {
      id: 7,
      tick: 6,
      pairKey: "akagi|minato",
      place: "部室",
      kind: "daily",
      summaryKey: knowOnlyEvent.summaryKey,
      witnessMask: 0,
      knowMask: minatoBit,
    },
  ];

  const contexts = engine.buildIntentContexts(ctx, state);
  assert.deepEqual(Object.keys(contexts).sort(), [...NPC_IDS].sort());
  assert.equal("player" in contexts, false);
  for (const id of NPC_IDS) {
    const context = contexts[id];
    assert.equal(context.self.id, id);
    for (const field of ["name", "personality", "speech", "goal", "worry", "secret"]) {
      assert.equal(typeof context.self[field], "string");
      assert.ok(context.self[field].length > 0, `${id}.self.${field}`);
    }
    assert.deepEqual(context.traits, freshCast()[id].traits);
    assert.equal(context.place, state.locations[id]);
    assert.ok(Array.isArray(context.others));
    assert.deepEqual(
      context.others.map((other) => other.id).sort(),
      NPC_IDS.filter((otherId) => otherId !== id).sort(),
    );
    assert.ok(context.others.every((other) => other.id !== id && other.id !== "player"));
    for (const other of context.others) {
      assert.equal(other.place, state.locations[other.id]);
      assert.equal(other.affinity, state.feelings[`${id}|${other.id}|affinity`]);
      assert.equal(other.trust, state.feelings[`${id}|${other.id}|trust`]);
      assert.equal(other.romance, state.feelings[`${id}|${other.id}|romance`]);
    }
    assert.ok(Array.isArray(context.recent));
    assert.ok(context.recent.length <= engine.RULES.INTENT_CONTEXT_RECENT);
  }
  const minatoOthers = contexts.minato.others;
  const akagiForMinato = minatoOthers.find((other) => other.id === "akagi");
  assert.deepEqual(
    {
      affinity: akagiForMinato.affinity,
      trust: akagiForMinato.trust,
      romance: akagiForMinato.romance,
    },
    { affinity: 77, trust: 66, romance: 55 },
  );
  const minatoForAkagi = contexts.akagi.others.find((other) => other.id === "minato");
  assert.deepEqual(
    {
      affinity: minatoForAkagi.affinity,
      trust: minatoForAkagi.trust,
      romance: minatoForAkagi.romance,
    },
    { affinity: 11, trust: 22, romance: 33 },
  );

  const witnessSummaries = new Set(witnessEvents.map((event) => event.summary));
  assert.equal(contexts.minato.recent.length, 5);
  assert.ok(contexts.minato.recent.every((summary) => witnessSummaries.has(summary)));
  assert.ok(contexts.minato.recent.includes(witnessEvents[5].summary));
  assert.equal(contexts.minato.recent.includes(knowOnlyEvent.summary), false);
  assert.deepEqual(contexts.sena.recent, []);
});

test("setExternalIntents は正常設定で intentsFixedTick を立て 不正は state を変えず拒否する", () => {
  const ctx = freshCtx();
  const state = newGame(ctx, 1);
  const stateSnapshot = JSON.stringify(state);
  const validIntents = {
    minato: { kind: "seek", target: "sena" },
    akagi: { kind: "rest", target: null },
    sena: { kind: "support", target: "akagi" },
    kurogane_jr: { kind: "practice", target: null },
  };
  const set = engine.setExternalIntents(state, validIntents);
  assert.equal(set.ok, true);
  assert.equal(JSON.stringify(state), stateSnapshot, "入力 state は非破壊");
  assert.notEqual(set.state, state);
  assert.deepEqual(set.state.world.intents, validIntents);
  assert.equal(set.state.world.intentsFixedTick, state.tick);
  assert.deepEqual(state.world.intents, INITIAL_INTENTS);
  assert.equal(state.world.intentsFixedTick, null);

  const invalidCases = [
    ["NPC 欠落", (intents) => delete intents.minato],
    ["未知 kind", (intents) => (intents.minato = { kind: "bogus", target: null })],
    ["未知 target", (intents) => (intents.minato = { kind: "seek", target: "ghost" })],
    ["自分 target", (intents) => (intents.minato = { kind: "seek", target: "minato" })],
    ["player target", (intents) => (intents.minato = { kind: "seek", target: "player" })],
    ["practice に target", (intents) => (intents.minato = { kind: "practice", target: "sena" })],
    ["rest に target", (intents) => (intents.minato = { kind: "rest", target: "sena" })],
    ["player 意図の混入", (intents) => (intents.player = { kind: "rest", target: null })],
    ["未知 NPC の混入", (intents) => (intents.ghost = { kind: "rest", target: null })],
    ["余分なキー", (intents) => (intents.minato = { kind: "rest", target: null, extra: true })],
    ["target 欠落", (intents) => (intents.minato = { kind: "rest" })],
  ];
  for (const [label, mutate] of invalidCases) {
    const invalidIntents = clone(validIntents);
    mutate(invalidIntents);
    const input = clone(state);
    const inputSnapshot = JSON.stringify(input);
    const result = engine.setExternalIntents(input, invalidIntents);
    assert.equal(result.ok, false, label);
    assert.equal(typeof result.error, "string", label);
    assert.equal(JSON.stringify(input), inputSnapshot, `${label}: 入力 state は非破壊`);
    assert.deepEqual(result.state, input, `${label}: state 不変`);
  }
});

test("intentsFixedTick の tick では advanceWorld が外部意図で移動し処理後 null に戻る", () => {
  const ctx = freshCtx();
  const state = newGame(ctx, 1);
  const fixedIntents = {
    minato: { kind: "rest", target: null },
    akagi: { kind: "practice", target: null },
    sena: { kind: "seek", target: "minato" },
    kurogane_jr: { kind: "avoid", target: "akagi" },
  };
  const set = engine.setExternalIntents(state, fixedIntents);
  const fixedState = set.state;
  assert.equal(fixedState.world.intentsFixedTick, state.tick);
  const fixedSnapshot = JSON.stringify(fixedState);
  const next = engine.advanceWorld(ctx, fixedState);
  assert.equal(JSON.stringify(fixedState), fixedSnapshot, "advanceWorld は入力 state を破壊しない");
  assert.deepEqual(next.world.intents, fixedIntents);
  assert.equal(next.world.intentsFixedTick, null);
  assert.equal(next.world.lastTick, state.tick);
  const schedule = locationsAt(1, 0);
  assert.equal(next.locations.minato, schedule.minato);
  assert.equal(next.locations.akagi, schedule.akagi);
  assert.equal(next.locations.sena, next.locations.minato);
  assert.equal(next.locations.kurogane_jr, next.locations.akagi);
  assert.equal(next.locations.player, state.locations.player);
  assert.deepEqual(engine.advanceWorld(ctx, fixedState), next);
  const repeated = engine.advanceWorld(ctx, next);
  assert.deepEqual(repeated, next, "同一 tick 再実行で不変");
  const followingTick = clone(next);
  followingTick.tick = 1;
  const following = engine.advanceWorld(ctx, followingTick);
  assert.equal(following.world.intentsFixedTick, null);
  assert.notDeepEqual(following.world.intents, fixedIntents);
});

// --- meta / settings / gallery ---

test("parseMeta は厳密8キーと構造・型・上限を検証し不正を空メタに落とす", () => {
  const valid = metaFrom({
    seenEndings: ["END-champion-none"],
    seenVignettes: ["vig_minato_notebook"],
    readLineIds: ["deadbeef"],
    clears: 100000,
    cards: ["epi_none"],
    titles: ["称号"],
    secretsOpened: { minato: 3 },
    hiddenLinesSeen: ["hl_minato_1"],
  });
  assert.deepEqual(engine.parseMeta(JSON.stringify(valid)), valid);
  assert.deepEqual(engine.parseMeta(null), EMPTY_META);
  assert.deepEqual(engine.parseMeta(undefined), EMPTY_META);
  assert.deepEqual(engine.parseMeta(""), EMPTY_META);
  assert.deepEqual(engine.parseMeta("{"), EMPTY_META);
  assert.deepEqual(engine.parseMeta("[]"), EMPTY_META);
  assert.deepEqual(engine.parseMeta("123"), EMPTY_META);
  assert.deepEqual(engine.parseMeta(JSON.stringify({ ...metaFrom(), extra: 1 })), EMPTY_META);
  const invalidCases = [
    { readLineIds: ["xyz"] },
    { readLineIds: ["DEADBEEF"] },
    { readLineIds: ["deadbeef", "deadbeef"] },
    { seenEndings: ["END-champion-none", "END-champion-none"] },
    { seenVignettes: ["vig_minato_notebook", "vig_minato_notebook"] },
    { cards: ["epi_none", "epi_none"] },
    { hiddenLinesSeen: ["hl_minato_1", "hl_minato_1"] },
    { secretsOpened: [] },
    { secretsOpened: { minato: 4 } },
    { secretsOpened: { minato: -1 } },
    { clears: 100001 },
    { clears: -1 },
    { clears: 1.5 },
    { clears: "1" },
    { seenEndings: "END-champion-none" },
    { cards: "epi_none" },
    { titles: ["a".repeat(101)] },
  ];
  for (const overrides of invalidCases) {
    assert.deepEqual(
      engine.parseMeta(JSON.stringify(metaFrom(overrides))),
      EMPTY_META,
      `不正メタ ${JSON.stringify(overrides)} は空メタ`,
    );
  }
  const unknownSecretKey = engine.parseMeta(
    JSON.stringify(metaFrom({ clears: 7, secretsOpened: { ghost: 1, minato: 2 } })),
  );
  assert.equal(unknownSecretKey.clears, 7);
  assert.equal(unknownSecretKey.secretsOpened.minato, 2);
});

test("parseMeta は未知 ID の照合を行わず通り、galleryEntries は未知 ID を除外する", () => {
  const unknownMeta = metaFrom({
    seenEndings: ["END-bogus"],
    seenVignettes: ["vig-bogus"],
    cards: ["epi_bogus"],
    hiddenLinesSeen: ["hl_bogus_1"],
  });
  assert.deepEqual(engine.parseMeta(JSON.stringify(unknownMeta)), unknownMeta);
  const emptyGallery = engine.galleryEntries(engine.parseMeta(JSON.stringify(unknownMeta)), freshEndings());
  assert.equal(emptyGallery.length, Object.keys(ENDINGS.registry).length);
  assert.equal(emptyGallery.some((entry) => entry.id === "END-bogus"), false);
  assert.equal(emptyGallery.filter((entry) => entry.unlocked).length, 0);

  const mixedMeta = engine.parseMeta(
    JSON.stringify({
      ...unknownMeta,
      seenEndings: ["END-bogus", "END-champion-none"],
      seenVignettes: ["vig-bogus", "vig_minato_notebook"],
      cards: ["epi_bogus", "epi_none"],
    }),
  );
  const gallery = engine.galleryEntries(mixedMeta, freshEndings());
  assert.equal(gallery.length, Object.keys(ENDINGS.registry).length);
  assert.deepEqual(
    gallery.filter((entry) => entry.unlocked).map((entry) => entry.id),
    ["END-champion-none"],
  );
  assert.equal(gallery.some((entry) => entry.id === "END-bogus"), false);
});

test("mergeMeta は一意・上限内で追加し clears を +1 して serializeMeta が往復する", () => {
  const base = engine.parseMeta(null);
  const baseSnapshot = JSON.stringify(base);
  const first = engine.mergeMeta(base, "END-champion-none", "epi_none", "称号A");
  assert.equal(JSON.stringify(base), baseSnapshot);
  assert.deepEqual(first, {
    ...clone(EMPTY_META),
    seenEndings: ["END-champion-none"],
    cards: ["epi_none"],
    titles: ["称号A"],
    clears: 1,
  });
  const second = engine.mergeMeta(first, "END-champion-none", "epi_none", "称号A");
  assert.deepEqual(second.seenEndings, ["END-champion-none"]);
  assert.deepEqual(second.cards, ["epi_none"]);
  assert.deepEqual(second.titles, ["称号A"]);
  assert.equal(second.clears, 2);
  assert.equal(JSON.stringify(first), JSON.stringify({ ...first, clears: 1 }));

  let capped = engine.parseMeta(null);
  for (let i = 0; i < 105; i++) {
    capped = engine.mergeMeta(capped, "END-champion-none", "epi_none", `称号${i}`);
  }
  assert.equal(capped.titles.length, 100);
  assert.equal(new Set(capped.titles).size, capped.titles.length);
  const serialized = engine.serializeMeta(capped);
  assert.equal(typeof serialized, "string");
  assert.deepEqual(engine.parseMeta(serialized), capped);
  const badParsed = engine.parseMeta(engine.serializeMeta({ cards: "x" }));
  assert.deepEqual(badParsed, EMPTY_META);
});

test("mergeMeta は known 指定時に既存の未知 ID を除去し既知だけ残して既知の新規 ending/card を追加する", () => {
  const meta = engine.parseMeta(
    JSON.stringify({
      ...metaFrom({
        seenEndings: ["END-bogus", "END-known"],
        seenVignettes: ["vig-bogus", "vig_minato_notebook"],
        cards: ["epi_bogus", "epi_known"],
        titles: ["旧称号"],
        clears: 2,
        secretsOpened: { minato: 2 },
        hiddenLinesSeen: ["hl_bogus", "hl_known"],
      }),
    }),
  );
  const snapshot = JSON.stringify(meta);
  const known = {
    endingIds: ["END-known", "END-new"],
    cardIds: ["epi_known", "epi_new"],
    hiddenIds: ["hl_known", "hl_new"],
  };
  const merged = engine.mergeMeta(meta, "END-new", "epi_new", "新称号", known);
  assert.equal(JSON.stringify(meta), snapshot, "入力 meta は非破壊");
  assert.deepEqual(merged.seenEndings, ["END-known", "END-new"]);
  assert.deepEqual(merged.cards, ["epi_known", "epi_new"]);
  assert.deepEqual(merged.hiddenLinesSeen, ["hl_known"]);
  assert.deepEqual(merged.titles, ["旧称号", "新称号"]);
  assert.equal(merged.clears, 3);
  assert.equal(merged.seenEndings.includes("END-bogus"), false);
  assert.equal(merged.cards.includes("epi_bogus"), false);
  assert.equal(merged.hiddenLinesSeen.includes("hl_bogus"), false);
  assert.deepEqual(merged.seenVignettes, ["vig-bogus", "vig_minato_notebook"]);
  assert.deepEqual(merged.readLineIds, []);
  const roundTripped = engine.parseMeta(engine.serializeMeta(merged));
  assert.deepEqual(roundTripped, merged);

  const unknownAdded = engine.mergeMeta(meta, "END-bogus-new", "epi_bogus_new", "未知称号", known);
  assert.equal(JSON.stringify(meta), snapshot, "入力 meta は非破壊");
  assert.equal(unknownAdded.seenEndings.includes("END-bogus-new"), false);
  assert.equal(unknownAdded.cards.includes("epi_bogus_new"), false);
  assert.deepEqual(unknownAdded.seenEndings, ["END-known"]);
  assert.deepEqual(unknownAdded.cards, ["epi_known"]);
  assert.equal(unknownAdded.clears, 3);
});

test("mergeMeta は known 省略時は従来どおり既存の未知 ID を保持し新規 ID も追加する", () => {
  const meta = engine.parseMeta(
    JSON.stringify(
      metaFrom({
        seenEndings: ["END-bogus", "END-known"],
        cards: ["epi_bogus", "epi_known"],
        titles: ["旧称号"],
        clears: 1,
        hiddenLinesSeen: ["hl_bogus", "hl_known"],
      }),
    ),
  );
  const snapshot = JSON.stringify(meta);
  const merged = engine.mergeMeta(meta, "END-new", "epi_new", "新称号");
  assert.equal(JSON.stringify(meta), snapshot, "入力 meta は非破壊");
  assert.deepEqual(merged.seenEndings, ["END-bogus", "END-known", "END-new"]);
  assert.deepEqual(merged.cards, ["epi_bogus", "epi_known", "epi_new"]);
  assert.deepEqual(merged.hiddenLinesSeen, ["hl_bogus", "hl_known"]);
  assert.deepEqual(merged.titles, ["旧称号", "新称号"]);
  assert.equal(merged.clears, 2);
  assert.deepEqual(engine.parseMeta(engine.serializeMeta(merged)), merged);
});

test("mergeMeta は known 指定時も 100 件上限と readLineIds 5000 件を維持し往復できる", () => {
  const endingIds = Array.from({ length: 100 }, (_, index) => `END-k${index}`);
  const cardIds = Array.from({ length: 100 }, (_, index) => `epi_k${index}`);
  const hiddenIds = Array.from({ length: 100 }, (_, index) => `hl_k${index}`);
  const readLineIds = Array.from({ length: 5000 }, (_, index) =>
    index.toString(16).padStart(8, "0"),
  );
  const meta = engine.parseMeta(
    JSON.stringify(
      metaFrom({
        seenEndings: endingIds,
        cards: cardIds,
        titles: Array.from({ length: 100 }, (_, index) => `称号${index}`),
        clears: 5,
        readLineIds,
        hiddenLinesSeen: hiddenIds,
      }),
    ),
  );
  const snapshot = JSON.stringify(meta);
  const known = {
    endingIds: [...endingIds, "END-new"],
    cardIds: [...cardIds, "epi_new"],
    hiddenIds: [...hiddenIds, "hl_new"],
  };
  const merged = engine.mergeMeta(meta, "END-new", "epi_new", "新称号", known);
  assert.equal(JSON.stringify(meta), snapshot, "入力 meta は非破壊");
  assert.equal(merged.seenEndings.length, 100);
  assert.equal(new Set(merged.seenEndings).size, 100);
  assert.ok(merged.seenEndings.every((id) => known.endingIds.includes(id)));
  assert.equal(merged.cards.length, 100);
  assert.equal(new Set(merged.cards).size, 100);
  assert.ok(merged.cards.every((id) => known.cardIds.includes(id)));
  assert.equal(merged.hiddenLinesSeen.length, 100);
  assert.equal(new Set(merged.hiddenLinesSeen).size, 100);
  assert.ok(merged.hiddenLinesSeen.every((id) => known.hiddenIds.includes(id)));
  assert.equal(merged.titles.length, 100);
  assert.equal(new Set(merged.titles).size, 100);
  assert.equal(merged.readLineIds.length, 5000);
  assert.deepEqual(merged.readLineIds, readLineIds);
  assert.equal(merged.clears, 6);
  assert.deepEqual(engine.parseMeta(engine.serializeMeta(merged)), merged);
});

test("parseSettings は不正を既定値に落とし項目ごとのフォールバックと serialize 往復を守る", () => {
  assert.deepEqual(engine.parseSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(engine.parseSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(engine.parseSettings(""), DEFAULT_SETTINGS);
  assert.deepEqual(engine.parseSettings("{"), DEFAULT_SETTINGS);
  assert.deepEqual(engine.parseSettings("[]"), DEFAULT_SETTINGS);
  const good = {
    volume: 0,
    muted: true,
    textSpeed: "instant",
    auto: true,
    skipRead: true,
    fontScale: "l",
    reducedMotion: "off",
  };
  assert.deepEqual(engine.parseSettings(JSON.stringify(good)), good);
  assert.deepEqual(engine.parseSettings(engine.serializeSettings(good)), good);
  assert.equal(engine.parseSettings(JSON.stringify({ ...good, volume: 100 })).volume, 100);
  const invalidValues = [
    [{ volume: true }, "volume"],
    [{ volume: 101 }, "volume"],
    [{ volume: -1 }, "volume"],
    [{ volume: 1.5 }, "volume"],
    [{ muted: "true" }, "muted"],
    [{ textSpeed: "turbo" }, "textSpeed"],
    [{ auto: 1 }, "auto"],
    [{ skipRead: "yes" }, "skipRead"],
    [{ fontScale: "xl" }, "fontScale"],
    [{ reducedMotion: "sometimes" }, "reducedMotion"],
  ];
  for (const [overrides, field] of invalidValues) {
    const parsed = engine.parseSettings(JSON.stringify({ ...good, ...overrides }));
    assert.equal(parsed[field], DEFAULT_SETTINGS[field], `${field} は既定値に戻る`);
  }
  const partial = engine.parseSettings(
    JSON.stringify({ volume: 50, muted: true, textSpeed: "bad", auto: "x", fontScale: "l" }),
  );
  assert.equal(partial.volume, 50);
  assert.equal(partial.muted, true);
  assert.equal(partial.fontScale, "l");
  assert.equal(partial.textSpeed, DEFAULT_SETTINGS.textSpeed);
  assert.equal(partial.auto, DEFAULT_SETTINGS.auto);
});

test("galleryEntries は回収帳の全件を返し未回収は ??? とヒント、回収済みはタイトルを出す", () => {
  const registryIds = Object.keys(ENDINGS.registry);
  const locked = engine.galleryEntries(engine.parseMeta(null), freshEndings());
  assert.equal(locked.length, registryIds.length);
  assert.ok(locked.length >= 18);
  for (const entry of locked) {
    assert.ok(registryIds.includes(entry.id));
    assert.equal(entry.unlocked, false);
    assert.equal(entry.title, "???");
    assert.equal(typeof entry.hint, "string");
    assert.ok(entry.hint.length > 0);
  }
  const meta = parseMeta({
    seenEndings: ["END-champion-none", "END-true-five"],
    seenVignettes: ["vig_minato_notebook"],
    cards: ["epi_none"],
  });
  const unlocked = engine.galleryEntries(meta, freshEndings());
  for (const id of ["END-champion-none", "END-true-five"]) {
    const entry = unlocked.find((item) => item.id === id);
    assert.equal(entry.unlocked, true);
    assert.equal(entry.title, ENDINGS.registry[id].title);
    assert.notEqual(entry.title, "???");
  }
  assert.equal(unlocked.filter((item) => item.unlocked).length, 2);
});

// --- save / load / state validation ---

test("serializeState と deserializeState は v3 を round-trip し deep clone を返す", () => {
  const ctx = freshCtx();
  let state = newGame(ctx, 2);
  state = engine.resolveTick(ctx, state).state;
  state = engine.resolveTick(ctx, state).state;
  state = engine.performAction(ctx, state, { type: "practice", menu: "suguri" }).state;
  state = engine.performAction(ctx, state, { type: "talk", place: "部室" }).state;
  const snapshot = JSON.stringify(state);
  const serialized = engine.serializeState(state);
  assert.equal(typeof serialized, "string");
  assert.equal(JSON.parse(serialized).version, 3);
  assert.equal(JSON.stringify(state), snapshot);
  assert.deepEqual(JSON.parse(serialized), state);

  const fromString = engine.deserializeState(ctx.data, serialized);
  assert.equal(fromString.ok, true);
  assert.deepEqual(fromString.state, state);
  const rawObject = clone(state);
  const objectSnapshot = JSON.stringify(rawObject);
  const fromObject = engine.deserializeState(ctx.data, rawObject);
  assert.equal(fromObject.ok, true);
  assert.deepEqual(fromObject.state, state);
  assert.notEqual(fromObject.state, rawObject);
  fromObject.state.locations.player = "屋上";
  fromObject.state.story.flags.push("追加");
  fromObject.state.world.log.push({ id: 999 });
  assert.equal(JSON.stringify(rawObject), objectSnapshot);
  const again = engine.deserializeState(ctx.data, rawObject);
  assert.equal(again.ok, true);
  assert.deepEqual(again.state, state);

  const { state: matchState } = makeMatchState("region");
  const started = engine.startMatch(ctx, matchState, "region");
  const mid = engine.submitTiming(ctx, engine.chooseStrategy(started.state, "attack").state, 80).state;
  const matchRoundTrip = engine.deserializeState(ctx.data, engine.serializeState(mid));
  assert.equal(matchRoundTrip.ok, true);
  assert.deepEqual(matchRoundTrip.state, mid);
});

function assertDeserializeRejected(data, raw) {
  let result;
  assert.doesNotThrow(() => {
    result = engine.deserializeState(data, raw);
  });
  assert.equal(result.ok, false);
  assert.equal(result.state, undefined);
}

function stateWithMutation(state, mutate) {
  const copy = clone(state);
  mutate(copy);
  return copy;
}

test("deserializeState は不正な v3 状態を例外なしで ok:false と state:undefined で拒否する", () => {
  const data = freshData();
  const state = newGame(buildCtx({ data }));
  const dataSnapshot = JSON.stringify(data);
  for (const raw of ["{", "", "null", "[]", "123", "{}", null, undefined, 42, true, [], {}]) {
    assertDeserializeRejected(data, raw);
  }
  for (const key of Object.keys(state)) {
    const missing = stateWithMutation(state, (s) => {
      delete s[key];
    });
    assertDeserializeRejected(data, missing);
  }
  const mutations = [
    (s) => { s.version = 1; },
    (s) => { s.version = 4; },
    (s) => { s.version = "3"; },
    (s) => { s.extra = 1; },
    (s) => { s.ending = null; },
    (s) => { s.tick = -1; },
    (s) => { s.tick = 25; },
    (s) => { s.tick = 1.5; },
    (s) => { s.chapter = 4; },
    (s) => { s.chapter = -1; },
    (s) => { s.playerId = "ghost"; },
    (s) => { s.locations.ghost = "部室"; },
    (s) => { delete s.locations.sena; },
    (s) => { s.locations.sena = "月面"; },
    (s) => { s.feelings["player|sena|weird"] = 50; },
    (s) => { s.feelings["ghost|sena|affinity"] = 50; },
    (s) => { s.feelings["player|sena|affinity"] = 101; },
    (s) => { s.feelings["player|sena|affinity"] = -1; },
    (s) => { s.stats.skill = 101; },
    (s) => { s.stats.stamina = -1; },
    (s) => { s.stats.funds = -1; },
    (s) => { s.stats.gearLv = 6; },
    (s) => { s.bracket.region = "weird"; },
    (s) => { s.decisions.semi = "bogus"; },
    (s) => { s.decisions.final = "bogus"; },
    (s) => { s.decisions.yuki = "bogus"; },
    (s) => { s.story.flags = "物語開始"; },
    (s) => { s.story.used = {}; },
    (s) => { s.story.lastFired = []; },
    (s) => { s.story.finished = "false"; },
    (s) => { s.pairFlags = []; },
    (s) => { s.pairFlags["player|sena"] = "x"; },
    (s) => { s.match = { kind: "bogus" }; },
    (s) => { s.world = null; },
    (s) => { s.world.lastTick = -2; },
    (s) => { s.world.mood = 5; },
    (s) => { s.world.log = "x"; },
    (s) => { s.arcs.minato = 4; },
    (s) => { s.arcs.player = 1; },
    (s) => { s.routeFlags.minato_notebook = "no"; },
    (s) => { s.endingKey = 1; },
    (s) => {
      s.log = Array.from({ length: 51 }, () => ({ tick: 0, type: "x", text: "y" }));
    },
    (s) => {
      s.lastEffects = Array.from({ length: 21 }, () => ({
        from: "player",
        to: "sena",
        axis: "affinity",
        delta: 1,
        before: 50,
        after: 51,
      }));
    },
  ];
  for (const mutate of mutations) {
    assertDeserializeRejected(data, stateWithMutation(state, mutate));
  }
  const boundary = stateWithMutation(state, (s) => {
    s.tick = 24;
    s.chapter = 3;
    s.stats = { skill: 100, stamina: 100, funds: 0, gearLv: 0 };
    s.feelings["player|minato|affinity"] = 0;
    s.feelings["player|minato|trust"] = 100;
    s.log = Array.from({ length: 50 }, () => ({ tick: 0, type: "x", text: "y" }));
    s.lastEffects = Array.from({ length: 20 }, () => ({
      from: "player",
      to: "sena",
      axis: "affinity",
      delta: 1,
      before: 50,
      after: 51,
    }));
  });
  const accepted = engine.deserializeState(data, boundary);
  assert.equal(accepted.ok, true);
  assert.deepEqual(accepted.state, boundary);
  assert.equal(JSON.stringify(data), dataSnapshot);
});

test("deserializeState は world.intents の4人分 kind/target を検証し正常を往復する", () => {
  const data = freshData();
  const base = newGame(buildCtx({ data }));
  assert.deepEqual(base.world.intents, INITIAL_INTENTS);
  assert.equal(engine.deserializeState(data, base).ok, true);

  const relationState = clone(base);
  relationState.world.intents = {
    minato: { kind: "seek", target: "sena" },
    sena: { kind: "support", target: "akagi" },
    akagi: { kind: "rival", target: "kurogane_jr" },
    kurogane_jr: { kind: "avoid", target: "minato" },
  };
  const loaded = engine.deserializeState(data, relationState);
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.state.world.intents, relationState.world.intents);
  assert.deepEqual(
    JSON.parse(engine.serializeState(relationState)).world.intents,
    relationState.world.intents,
  );

  const restPractice = clone(base);
  restPractice.world.intents = {
    minato: { kind: "practice", target: null },
    sena: { kind: "rest", target: null },
    akagi: { kind: "practice", target: null },
    kurogane_jr: { kind: "rest", target: null },
  };
  const loadedRestPractice = engine.deserializeState(data, restPractice);
  assert.equal(loadedRestPractice.ok, true);
  assert.deepEqual(loadedRestPractice.state.world.intents, restPractice.world.intents);

  for (const badIntents of [null, [], "x", {}, { minato: null }]) {
    assertDeserializeRejected(
      data,
      stateWithMutation(base, (state) => {
        state.world.intents = badIntents;
      }),
    );
  }
  const mutators = [
    (intents) => delete intents.minato,
    (intents) => {
      intents.player = { kind: "rest", target: null };
    },
    (intents) => {
      intents.minato = { kind: "bogus", target: null };
    },
    (intents) => {
      intents.minato = { kind: "seek", target: null };
    },
    (intents) => {
      intents.minato = { kind: "seek", target: "minato" };
    },
    (intents) => {
      intents.minato = { kind: "seek", target: "player" };
    },
    (intents) => {
      intents.minato = { kind: "seek", target: "ghost" };
    },
    (intents) => {
      intents.minato = { kind: "practice", target: "sena" };
    },
    (intents) => {
      intents.minato = { kind: "rest", target: "sena" };
    },
    (intents) => {
      intents.minato = { kind: "practice" };
    },
    (intents) => {
      intents.minato = { kind: "seek" };
    },
    (intents) => {
      intents.minato = { kind: "seek", target: 1 };
    },
  ];
  for (const mutateIntents of mutators) {
    const intents = clone(INITIAL_INTENTS);
    mutateIntents(intents);
    assertDeserializeRejected(
      data,
      stateWithMutation(base, (state) => {
        state.world.intents = intents;
      }),
    );
  }
});

test("deserializeState は intentsFixedTick の null と 0〜24 整数を検証し往復する", () => {
  const data = freshData();
  const base = newGame(buildCtx({ data }));
  assert.equal(base.world.intentsFixedTick, null);
  const loadedBase = engine.deserializeState(data, base);
  assert.equal(loadedBase.ok, true);
  assert.equal(loadedBase.state.world.intentsFixedTick, null);

  for (const valid of [0, 24]) {
    const state = stateWithMutation(base, (draft) => {
      draft.world.intentsFixedTick = valid;
    });
    const loaded = engine.deserializeState(data, state);
    assert.equal(loaded.ok, true, `valid ${valid}`);
    assert.equal(loaded.state.world.intentsFixedTick, valid);
    const roundTripped = engine.deserializeState(data, engine.serializeState(loaded.state));
    assert.equal(roundTripped.ok, true);
    assert.deepEqual(roundTripped.state, loaded.state);
  }

  const fixed = engine.setExternalIntents(base, {
    ...INITIAL_INTENTS,
    minato: { kind: "seek", target: "sena" },
  }).state;
  const loadedFixed = engine.deserializeState(data, engine.serializeState(fixed));
  assert.equal(loadedFixed.ok, true);
  assert.equal(loadedFixed.state.world.intentsFixedTick, base.tick);
  assert.deepEqual(loadedFixed.state.world.intents, fixed.world.intents);

  for (const bad of [25, -1, 1.5, "1", true]) {
    const state = stateWithMutation(base, (draft) => {
      draft.world.intentsFixedTick = bad;
    });
    assertDeserializeRejected(data, state);
  }
});

test("旧 v3 セーブは world.intents 欠落を rest で補完し 不正な intents は修復しない", () => {
  const ctx = freshCtx();
  const data = ctx.data;
  const advanced = engine.advanceWorld(ctx, newGame(ctx, 1));
  const legacyState = clone(advanced);
  legacyState.world.mood = 2;
  delete legacyState.world.intents;
  delete legacyState.world.intentsFixedTick;
  assert.deepEqual(Object.keys(legacyState.world).sort(), ["lastTick", "log", "mood", "pairCooldown"]);

  const legacySnapshot = JSON.stringify(legacyState);
  const loaded = engine.deserializeState(data, legacyState);
  assert.equal(loaded.ok, true);
  assert.equal(JSON.stringify(legacyState), legacySnapshot, "入力 state は非破壊");
  assert.deepEqual(loaded.state.world.intents, INITIAL_INTENTS);
  assert.equal(loaded.state.world.intentsFixedTick, null);
  for (const id of NPC_IDS) {
    assert.deepEqual(loaded.state.world.intents[id], { kind: "rest", target: null });
  }
  for (const key of ["lastTick", "log", "mood", "pairCooldown"]) {
    assert.deepEqual(loaded.state.world[key], legacyState.world[key], `world.${key} を保持する`);
  }

  const loadedFromString = engine.deserializeState(data, JSON.stringify(legacyState));
  assert.equal(loadedFromString.ok, true);
  assert.deepEqual(loadedFromString.state, loaded.state);

  const roundTripped = engine.deserializeState(data, engine.serializeState(loaded.state));
  assert.equal(roundTripped.ok, true);
  assert.deepEqual(roundTripped.state, loaded.state);

  const invalidIntents = clone(advanced);
  invalidIntents.world.intents = {
    ...INITIAL_INTENTS,
    minato: { kind: "bogus", target: null },
  };
  const invalidSnapshot = JSON.stringify(invalidIntents);
  assertDeserializeRejected(data, invalidIntents);
  assert.equal(JSON.stringify(invalidIntents), invalidSnapshot, "不正な intents も入力 state を破壊しない");
});

test("スロットラッパは4キー・slot一致・label/savedAt上限を検証する", () => {
  const data = freshData();
  const state = newGame(buildCtx({ data }));
  const makeWrap = (slot, overrides = {}) => ({
    slot,
    label: "スロット",
    savedAt: "2026-12-20T00:00:00Z",
    state,
    ...overrides,
  });
  for (const slot of [1, 2, 3, "auto"]) {
    const wrap = makeWrap(slot);
    const loaded = engine.deserializeState(data, wrap, slot);
    assert.equal(loaded.ok, true, `slot ${slot}`);
    assert.deepEqual(loaded.state, state);
    const fromString = engine.deserializeState(data, JSON.stringify(wrap), slot);
    assert.equal(fromString.ok, true, `slot ${slot} 文字列`);
  }
  assert.equal(engine.deserializeState(data, makeWrap(2), 1).ok, false);
  assert.equal(engine.deserializeState(data, makeWrap("auto"), 1).ok, false);
  for (const badSlot of [0, 4, "1", null, true]) {
    assert.equal(engine.deserializeState(data, makeWrap(badSlot), 1).ok, false);
  }
  assert.equal(engine.deserializeState(data, makeWrap(1, { label: "a".repeat(100) }), 1).ok, true);
  assert.equal(engine.deserializeState(data, makeWrap(1, { label: "b".repeat(101) }), 1).ok, false);
  assert.equal(engine.deserializeState(data, makeWrap(1, { savedAt: "c".repeat(40) }), 1).ok, true);
  assert.equal(engine.deserializeState(data, makeWrap(1, { savedAt: "c".repeat(41) }), 1).ok, false);
  assert.equal(engine.deserializeState(data, makeWrap(1, { label: 1 }), 1).ok, false);
  assert.equal(engine.deserializeState(data, makeWrap(1, { savedAt: 1 }), 1).ok, false);
  assert.equal(
    engine.deserializeState(data, makeWrap(1, { state: JSON.stringify(state) }), 1).ok,
    false,
  );
  assert.equal(engine.deserializeState(data, makeWrap(1, { extra: 1 }), 1).ok, false);
  assert.equal(
    engine.deserializeState(data, { slot: 1, label: "x", savedAt: "y" }, 1).ok,
    false,
  );
});

test("deserializeState は生文字列256KiB境界と state 直列化128KiB境界を受理・拒否する", () => {
  const data = freshData();
  const state = newGame(buildCtx({ data }));
  const raw = JSON.stringify(state);
  const maxRawBytes = 256 * 1024;
  const exact = raw + " ".repeat(maxRawBytes - Buffer.byteLength(raw, "utf8"));
  assert.equal(Buffer.byteLength(exact, "utf8"), maxRawBytes);
  const exactLoaded = engine.deserializeState(data, exact);
  assert.equal(exactLoaded.ok, true);
  assert.deepEqual(exactLoaded.state, state);
  assertDeserializeRejected(data, exact + " ");

  const target = engine.RULES.STATE_MAX_BYTES;
  assert.equal(target, 128 * 1024);
  const buildInnerSize = (targetBytes) => {
    const buildState = (pad, extraCount = 0) => {
      const result = newGame(buildCtx({ data }));
      result.sceneLastUsed = {};
      for (let i = 0; i < 1000; i++) {
        const index = String(i).padStart(4, "0");
        const extra = i < extraCount ? "a" : "";
        const scene = `s${"a".repeat(pad)}${extra}${index}`;
        result.sceneLastUsed[`minato|player|${scene}`] = 0;
      }
      return result;
    };
    const byteLength = (state) => Buffer.byteLength(JSON.stringify(state), "utf8");
    let pad = 0;
    while (byteLength(buildState(pad + 1)) <= targetBytes) pad++;
    const base = buildState(pad);
    const diff = targetBytes - byteLength(base);
    assert.ok(diff >= 0 && diff < 1000);
    const result = buildState(pad, diff);
    assert.equal(Buffer.byteLength(JSON.stringify(result), "utf8"), targetBytes);
    return result;
  };
  const exactState = buildInnerSize(target);
  const accepted = engine.deserializeState(data, exactState);
  assert.equal(accepted.ok, true);
  assert.deepEqual(accepted.state, exactState);
  const overState = buildInnerSize(target + 1);
  assertDeserializeRejected(data, overState);
});

test("旧 v2 セーブは検証に通れば v3 へ移行し破損は非破壊で拒否される", () => {
  const data = freshData();
  const current = newGame(buildCtx({ data }));
  const legacy = clone(current);
  legacy.version = 2;
  delete legacy.world;
  delete legacy.arcs;
  delete legacy.routeFlags;
  delete legacy.endingKey;
  legacy.ending = null;
  assert.equal(Object.keys(legacy).length, 23);
  const migrated = engine.deserializeState(data, JSON.stringify(legacy), 1);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.state.version, 3);
  assert.equal("ending" in migrated.state, false);
  assert.equal(migrated.state.endingKey, null);
  assert.deepEqual(Object.keys(migrated.state).sort(), [...STATE_KEYS].sort());
  assert.deepEqual(migrated.state.world, {
    lastTick: -1,
    log: [],
    mood: 0,
    pairCooldown: {},
    intents: INITIAL_INTENTS,
    intentsFixedTick: null,
  });
  assert.deepEqual(migrated.state.arcs, { minato: 0, sena: 0, akagi: 0, kurogane_jr: 0 });
  assert.deepEqual(migrated.state.routeFlags, {
    minato_notebook: false,
    sena_tired: false,
    akagi_confession: false,
    ren_past: false,
  });

  const corrupt = stateWithMutation(legacy, (s) => {
    s.tick = -1;
  });
  assertDeserializeRejected(data, corrupt);
});

test("旧コレクション API は不正を空にし mergeCollection/serializeCollection が往復する", () => {
  const empty = { cards: [], titles: [], clears: 0 };
  assert.deepEqual(engine.parseCollection(null), empty);
  assert.deepEqual(engine.parseCollection("{"), empty);
  assert.deepEqual(engine.parseCollection(JSON.stringify({ cards: ["epi_x"], titles: [], clears: 0 })), empty);
  assert.deepEqual(
    engine.parseCollection(JSON.stringify({ cards: ["epi_minato", "epi_minato"], titles: [], clears: 0 })),
    empty,
  );
  const valid = { cards: ["epi_minato", "epi_sena"], titles: ["信頼の監督"], clears: 2 };
  const serialized = engine.serializeCollection(valid);
  assert.equal(engine.isValidCollection(serialized), true);
  assert.deepEqual(engine.parseCollection(serialized), valid);
  const merged = engine.mergeCollection(engine.parseCollection(null), {
    clear: true,
    outcomeTitle: "日本一",
    relationTitle: "信頼の監督",
    cardId: "epi_minato",
    beatId: "p1_13_ending_win",
  });
  assert.deepEqual(merged.collection, {
    cards: ["epi_minato"],
    titles: ["日本一・信頼の監督"],
    clears: 1,
  });
  assert.equal(merged.newCard, "epi_minato");
});

// --- endings / NG+ / profiles / diary / rumors ---

function endingBaseState(mutate) {
  const state = newGame(buildCtx({ data: freshData() }), 1);
  for (const id of NPC_IDS) {
    state.feelings[`player|${id}|affinity`] = 51;
    state.feelings[`player|${id}|trust`] = 46;
    state.feelings[`player|${id}|romance`] = 31;
  }
  if (mutate) mutate(state);
  return state;
}

function championState(mutate) {
  const state = endingBaseState();
  state.bracket = { region: "won", semi: "won", final: "won" };
  state.story.flags = ["物語開始", "勝利", "決勝勝利"];
  if (mutate) mutate(state);
  return state;
}

function finalistState(mutate) {
  const state = endingBaseState();
  state.bracket = { region: "won", semi: "won", final: "lost" };
  state.story.flags = ["物語開始", "敗北"];
  if (mutate) mutate(state);
  return state;
}

test("endings.registry は18件以上で必須フィールド・order一意・ID一致・card参照・序列を満たす", () => {
  const registry = ENDINGS.registry;
  const ids = Object.keys(registry);
  assert.ok(ids.length >= engine.RULES.ENDING_REGISTRY_MIN);
  assert.ok(ids.length >= 18);
  const orders = new Set();
  for (const [key, entry] of Object.entries(registry)) {
    assert.equal(entry.id, key);
    assert.equal(Number.isInteger(entry.order), true);
    assert.equal(orders.has(entry.order), false, `order 重複 ${entry.order}`);
    orders.add(entry.order);
    for (const field of ["title", "cardId", "outcome", "requires", "tagline", "hint"]) {
      assert.ok(Object.prototype.hasOwnProperty.call(entry, field), `${key}.${field}`);
    }
    assert.ok(["champion", "finalist", "bad_burnout", "bad_broken", "hidden", "true"].includes(entry.outcome));
    assert.equal(typeof entry.title, "string");
    assert.ok(entry.title.length > 0);
    assert.ok(Object.prototype.hasOwnProperty.call(ENDINGS.cards, entry.cardId), `${key} card 既知`);
    assert.equal(typeof ENDINGS.cards[entry.cardId].title, "string");
    assert.equal(typeof ENDINGS.cards[entry.cardId].text, "string");
  }
  const orderOf = (predicate) => Object.values(registry).filter(predicate).map((entry) => entry.order);
  const minOrder = (values) => Math.min(...values);
  const maxOrder = (values) => Math.max(...values);
  const trueOrders = orderOf((e) => e.outcome === "true");
  const hiddenOrders = orderOf((e) => e.outcome === "hidden");
  const badOrders = orderOf((e) => e.outcome.startsWith("bad_"));
  const charOrders = orderOf(
    (e) => ["champion", "finalist"].includes(e.outcome) && !e.id.endsWith("-none"),
  );
  const noneOrders = orderOf((e) => e.id.endsWith("-none"));
  assert.ok(maxOrder(trueOrders) < minOrder(hiddenOrders));
  assert.ok(maxOrder(hiddenOrders) < minOrder(badOrders));
  assert.ok(maxOrder(badOrders) < minOrder(charOrders));
  assert.ok(maxOrder(charOrders) < minOrder(noneOrders));
  for (const id of Object.keys(ENDINGS.registry)) {
    assert.equal(engine.endingReachable(id, freshEndings()), true, `${id} は静的に到達可能`);
  }
});

test("resolveEnding は true > hidden > bad > character > none の順に最初の1件を選び入力を破壊しない", () => {
  const hiddenState = championState((s) => {
    s.story.flags.push("屋上の約束");
    s.feelings["player|minato|trust"] = 55;
  });
  const normalCtx = freshCtx();
  const hidden = engine.resolveEnding(normalCtx, hiddenState);
  assert.equal(hidden.key, "END-hidden-observer");
  assert.equal(hidden.entry.id, "END-hidden-observer");
  assert.equal(hidden.state.endingKey, "END-hidden-observer");

  const meta1Ctx = buildCtx({ meta: parseMeta({ clears: 1 }) });
  const trueEnd = engine.resolveEnding(meta1Ctx, hiddenState);
  assert.equal(trueEnd.key, "END-true-five");
  assert.equal(trueEnd.state.endingKey, "END-true-five");

  const badOverCharState = championState((s) => {
    s.story.flags.push("燃え尽き");
    s.feelings["player|minato|trust"] = 100;
  });
  assert.equal(engine.resolveEnding(normalCtx, badOverCharState).key, "END-bad-burnout");
  const bothBad = endingBaseState();
  bothBad.story.flags.push("部の亀裂", "孤立");
  assert.equal(engine.resolveEnding(normalCtx, bothBad).key, "END-bad-broken");

  const unresolved = endingBaseState();
  const unresolvedSnapshot = JSON.stringify(unresolved);
  assert.equal(engine.resolveEnding(normalCtx, unresolved), null);
  assert.equal(JSON.stringify(unresolved), unresolvedSnapshot);
  const pureState = championState();
  const pureSnapshot = JSON.stringify(pureState);
  const result = engine.resolveEnding(normalCtx, pureState);
  assert.equal(JSON.stringify(pureState), pureSnapshot);
  assert.equal(pureState.endingKey, null);
  assert.equal(result.state.endingKey, "END-champion-none");
});

test("resolveEnding の hidden-notebook はフラグと sena romance 44/45 の AND 境界を守る", () => {
  const ctx = freshCtx();
  const low = newGame(ctx);
  low.story.flags.push("ユキに本音");
  low.feelings["player|sena|romance"] = 44;
  assert.equal(engine.resolveEnding(ctx, low), null);
  const at = newGame(ctx);
  at.story.flags.push("ユキに本音");
  at.feelings["player|sena|romance"] = 45;
  assert.equal(engine.resolveEnding(ctx, at).key, "END-hidden-notebook");
  const noFlag = newGame(ctx);
  noFlag.feelings["player|sena|romance"] = 100;
  assert.equal(engine.resolveEnding(ctx, noFlag), null);
});

test("resolveEnding の character は関係値境界で priority 順に選ばれ none へフォールバックする", () => {
  const ctx = freshCtx();
  const minato74 = championState((s) => {
    s.feelings["player|minato|trust"] = 74;
  });
  assert.equal(engine.resolveEnding(ctx, minato74).key, "END-champion-minato-bond");
  const minato75 = championState((s) => {
    s.feelings["player|minato|trust"] = 75;
  });
  assert.equal(engine.resolveEnding(ctx, minato75).key, "END-champion-minato-rooftop");

  const sena59 = championState((s) => {
    s.feelings["player|sena|romance"] = 59;
  });
  assert.equal(engine.resolveEnding(ctx, sena59).key, "END-champion-none");
  const sena60 = championState((s) => {
    s.feelings["player|sena|romance"] = 60;
  });
  assert.equal(engine.resolveEnding(ctx, sena60).key, "END-champion-sena-romance");

  const finalist69 = finalistState((s) => {
    s.feelings["player|sena|romance"] = 69;
  });
  assert.equal(engine.resolveEnding(ctx, finalist69).key, "END-finalist-sena-romance");
  const finalist70 = finalistState((s) => {
    s.feelings["player|sena|romance"] = 70;
  });
  assert.equal(engine.resolveEnding(ctx, finalist70).key, "END-finalist-sena-romance-deep");
  assert.equal(engine.resolveEnding(ctx, finalistState()).key, "END-finalist-none");
  assert.equal(engine.resolveEnding(ctx, championState()).key, "END-champion-none");
});

test("導出フラグ 燃え尽き は体力 0 で成立し体力 1 では成立せず state を書き換えない", () => {
  const ctx = freshCtx();
  const zero = championState((state) => {
    state.stats.stamina = 0;
  });
  const zeroSnapshot = JSON.stringify(zero);
  const zeroResult = engine.resolveEnding(ctx, zero);
  assert.equal(zeroResult.key, "END-bad-burnout");
  assert.equal(JSON.stringify(zero), zeroSnapshot, "resolveEnding は入力を破壊しない");
  assert.equal(zero.story.flags.includes("燃え尽き"), false, "導出フラグを state に書き込まない");

  const one = championState((state) => {
    state.stats.stamina = 1;
  });
  assert.equal(engine.resolveEnding(ctx, one).key, "END-champion-none");
});

test("導出フラグ 孤立 は全NPC全軸が初期値以下で成立し いずれか1軸+1で成立しない", () => {
  const ctx = freshCtx();
  const makeIsolated = (variant) =>
    championState((state) => {
      for (const id of NPC_IDS) {
        for (const axis of AXIS_NAMES) {
          state.feelings[`player|${id}|${axis}`] = AXIS_INITIAL[axis];
        }
      }
      if (variant) {
        state.feelings[`player|${variant.id}|${variant.axis}`] = AXIS_INITIAL[variant.axis] + 1;
      }
    });

  const allInitial = makeIsolated(null);
  const snapshot = JSON.stringify(allInitial);
  const result = engine.resolveEnding(ctx, allInitial);
  assert.equal(result.key, "END-bad-alone");
  assert.equal(JSON.stringify(allInitial), snapshot, "resolveEnding は入力を破壊しない");
  assert.equal(allInitial.story.flags.includes("孤立"), false, "導出フラグを state に書き込まない");

  for (const id of NPC_IDS) {
    for (const axis of AXIS_NAMES) {
      const raised = makeIsolated({ id, axis });
      assert.equal(
        engine.resolveEnding(ctx, raised).key,
        "END-champion-none",
        `${id} の ${axis} が初期値+1なら孤立にならない`,
      );
    }
  }
});

test("導出フラグ 部の亀裂 は conflict 2/3 件と player affinity 平均 40/39 の境界で切り替わる", () => {
  const ctx = freshCtx();
  const conflictLog = (id) => ({
    id,
    tick: id - 1,
    pairKey: "akagi|minato",
    place: null,
    kind: "conflict",
    summaryKey: `derived_conflict_${id}`,
    witnessMask: 0,
    knowMask: 0,
  });
  const withConflicts = (count) =>
    championState((state) => {
      state.world.log = Array.from({ length: count }, (_, index) => conflictLog(index + 1));
    });

  const twoConflicts = withConflicts(2);
  assert.equal(engine.resolveEnding(ctx, twoConflicts).key, "END-champion-none");
  const threeConflicts = withConflicts(3);
  const snapshot = JSON.stringify(threeConflicts);
  assert.equal(engine.resolveEnding(ctx, threeConflicts).key, "END-bad-broken");
  assert.equal(JSON.stringify(threeConflicts), snapshot, "resolveEnding は入力を破壊しない");
  assert.equal(threeConflicts.story.flags.includes("部の亀裂"), false, "導出フラグを state に書き込まない");

  const withAffinity = (value) =>
    championState((state) => {
      for (const id of NPC_IDS) state.feelings[`player|${id}|affinity`] = value;
    });
  const average40 = withAffinity(40);
  assert.equal(engine.resolveEnding(ctx, average40).key, "END-champion-none");
  const average39 = withAffinity(39);
  assert.equal(engine.resolveEnding(ctx, average39).key, "END-bad-broken");
});

test("導出フラグ 部の亀裂 は semi=provoke かつ yuki=dodge の組合せだけで成立する", () => {
  const ctx = freshCtx();
  const cases = [
    ["cheer", "dodge", "END-champion-none"],
    ["silent", "dodge", "END-champion-none"],
    ["provoke", "honest", "END-champion-none"],
    ["cheer", "honest", "END-champion-none"],
    ["silent", "honest", "END-champion-none"],
    ["provoke", "dodge", "END-bad-broken"],
  ];
  for (const [semi, yuki, expectedKey] of cases) {
    const state = championState((draft) => {
      draft.decisions = { semi, yuki, final: "minato" };
    });
    const snapshot = JSON.stringify(state);
    const result = engine.resolveEnding(ctx, state);
    assert.equal(result.key, expectedKey, `semi=${semi} yuki=${yuki}`);
    assert.equal(JSON.stringify(state), snapshot, "resolveEnding は入力を破壊しない");
    assert.equal(state.story.flags.includes("部の亀裂"), false, "導出フラグを state に書き込まない");
  }
});

test("getEndingInfo は endingKey と ctx から ended/clear/rank/tagline/card/title/key/outcome を導出する", () => {
  const ctx = freshCtx();
  const initialInfo = engine.getEndingInfo(ctx, newGame(ctx));
  assert.equal(initialInfo.ended, false);
  assert.equal(initialInfo.clear, null);
  assert.equal(initialInfo.rank, "");
  assert.equal(initialInfo.tagline, "");
  assert.equal(initialInfo.card, null);
  assert.equal(initialInfo.title, "");
  assert.equal(initialInfo.key, null);

  const champion = engine.resolveEnding(ctx, championState());
  const info = engine.getEndingInfo(ctx, champion.state);
  assert.equal(info.ended, true);
  assert.equal(info.clear, true);
  assert.equal(info.rank, CONTENT.ui.endingOutcome.champion);
  assert.equal(info.title, ENDINGS.registry["END-champion-none"].title);
  assert.equal(info.tagline, ENDINGS.registry["END-champion-none"].tagline);
  assert.equal(info.card, "epi_none");
  assert.equal(info.key, "END-champion-none");
  assert.equal(info.outcome, "champion");

  const bad = engine.resolveEnding(ctx, endingBaseState());
  assert.equal(bad, null);
  const badState = endingBaseState();
  badState.story.flags.push("燃え尽き");
  const badResult = engine.resolveEnding(ctx, badState);
  const badInfo = engine.getEndingInfo(ctx, badResult.state);
  assert.equal(badInfo.ended, true);
  assert.equal(badInfo.clear, false);
  assert.equal(badInfo.rank, CONTENT.ui.endingOutcome.bad_burnout);
  assert.equal(badInfo.card, "epi_bad_burnout");

  const trueCtx = buildCtx({ meta: parseMeta({ clears: 1 }) });
  const trueResult = engine.resolveEnding(trueCtx, championState());
  const trueInfo = engine.getEndingInfo(trueCtx, trueResult.state);
  assert.equal(trueResult.key, "END-true-five");
  assert.equal(trueInfo.ended, true);
  assert.equal(trueInfo.clear, true);
  assert.equal(trueInfo.rank, CONTENT.ui.endingOutcome.true);
});

function endingPartVariants(content, category, key) {
  const group = content.endingParts && content.endingParts[category];
  if (!group) return [];
  const value = Array.isArray(group) ? group : key === undefined ? null : group[key];
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string" && item.length > 0);
}

function decisionPartVariants(content, decisionId) {
  const group = content.endingParts && content.endingParts.decision;
  const options = group && group[decisionId];
  if (!options || typeof options !== "object") return [];
  return Object.values(options).flatMap((variants) =>
    Array.isArray(variants)
      ? variants.filter((item) => typeof item === "string" && item.length > 0)
      : [],
  );
}

function fullCompositionState() {
  return championState((state) => {
    state.feelings["player|sena|affinity"] = 80;
    state.feelings["player|sena|trust"] = 80;
    state.feelings["player|sena|romance"] = 60;
    state.decisions = { semi: "cheer", yuki: "honest", final: "minato" };
    state.arcs = { minato: 1, sena: 3, akagi: 2, kurogane_jr: 0 };
    state.world.log = [1, 2, 3].map((id) => ({
      id,
      tick: 0,
      pairKey: "akagi|minato",
      place: null,
      kind: "daily",
      summaryKey: `witness_log_${id}`,
      witnessMask: 1,
      knowMask: 1,
    }));
  });
}

test("epilogueFor は未終了で null、終了済みで合成カード {id,title,text,hidden:''} を返す", () => {
  const ctx = freshCtx();
  assert.equal(engine.epilogueFor(ctx, newGame(ctx)), null);
  const champion = engine.resolveEnding(ctx, championState());
  assert.equal(champion.key, "END-champion-none");
  const card = ENDINGS.cards.epi_none;
  const content = ctx.content;
  const base = engine.epilogueFor(ctx, champion.state);
  assert.equal(base.id, "epi_none");
  assert.equal(base.title, card.title);
  assert.equal(base.hidden, "");
  const parts = base.text.split("\n\n");
  assert.equal(parts.length, 2);
  assert.ok(endingPartVariants(content, "outcome", "champion").includes(parts[0]));
  assert.ok(endingPartVariants(content, "relationship", "epi_none").includes(parts[1]));
  assert.equal(base.text, parts.join("\n\n"));

  const collectedCtx = buildCtx({ meta: parseMeta({ cards: ["epi_none"] }) });
  const collected = engine.epilogueFor(collectedCtx, champion.state);
  assert.equal(collected.id, base.id);
  assert.equal(collected.title, base.title);
  assert.equal(collected.hidden, "");
  const collectedParts = collected.text.split("\n\n");
  assert.equal(collectedParts.length, 3);
  assert.deepEqual(collectedParts.slice(0, 2), parts);
  assert.ok(endingPartVariants(content, "hidden").includes(collectedParts[2]));
  assert.notEqual(collected.text, base.text);
});

test("epilogueFor は新エンディングカードでも合成本文と endings.cards の title・hidden 空を返す", () => {
  const ctx = freshCtx();
  const badState = endingBaseState((state) => {
    state.story.flags.push("燃え尽き");
  });
  const bad = engine.resolveEnding(ctx, badState);
  assert.equal(bad.key, "END-bad-burnout");
  const badEpilogue = engine.epilogueFor(ctx, bad.state);
  assert.equal(badEpilogue.id, "epi_bad_burnout");
  assert.equal(badEpilogue.title, ENDINGS.cards.epi_bad_burnout.title);
  assert.equal(badEpilogue.hidden, "");
  assert.ok(endingPartVariants(ctx.content, "outcome", "bad_burnout").includes(badEpilogue.text));
  assert.notEqual(badEpilogue.text, ENDINGS.cards.epi_bad_burnout.text);

  const trueCtx = buildCtx({ meta: parseMeta({ clears: 1 }) });
  const trueResult = engine.resolveEnding(trueCtx, championState());
  assert.equal(trueResult.key, "END-true-five");
  const trueEpilogue = engine.epilogueFor(trueCtx, trueResult.state);
  assert.equal(trueEpilogue.id, "epi_true");
  assert.equal(trueEpilogue.title, ENDINGS.cards.epi_true.title);
  assert.equal(trueEpilogue.hidden, "");
  assert.ok(endingPartVariants(trueCtx.content, "outcome", "true").includes(trueEpilogue.text));
  assert.notEqual(trueEpilogue.text, ENDINGS.cards.epi_true.text);
});

test("合成エンディングは同一 state・同一 content で epilogueFor の text が完全一致する", () => {
  const ctx = freshCtx();
  const state = engine.resolveEnding(ctx, fullCompositionState()).state;
  const first = engine.epilogueFor(ctx, state);
  const second = engine.epilogueFor(ctx, state);
  assert.equal(first.text, second.text);
  assert.deepEqual(first, second);
  const metaCtx = { ...ctx, meta: parseMeta({ cards: [first.id] }) };
  const withHiddenFirst = engine.epilogueFor(metaCtx, state);
  const withHiddenSecond = engine.epilogueFor(metaCtx, state);
  assert.equal(withHiddenFirst.text, withHiddenSecond.text);
  assert.deepEqual(withHiddenFirst, withHiddenSecond);
  assert.notEqual(withHiddenFirst.text, "");
});

test("合成エンディングは outcome→relationship→romance→decision→arc→witness→hidden の順で連結される", () => {
  const ctx = freshCtx();
  const content = ctx.content;
  const resolved = engine.resolveEnding(ctx, fullCompositionState());
  assert.equal(resolved.key, "END-champion-sena-romance");
  const state = resolved.state;
  const base = engine.epilogueFor(ctx, state);
  assert.equal(base.id, ENDINGS.registry[resolved.key].cardId);
  assert.equal(base.title, ENDINGS.cards[base.id].title);
  assert.equal(base.hidden, "");
  const parts = base.text.split("\n\n");
  assert.equal(parts.length, 6);
  assert.ok(endingPartVariants(content, "outcome", "champion").includes(parts[0]));
  assert.ok(endingPartVariants(content, "relationship", base.id).includes(parts[1]));
  assert.ok(endingPartVariants(content, "romance").includes(parts[2]));
  assert.ok(content.endingParts.decision.final.minato.includes(parts[3]));
  assert.ok(endingPartVariants(content, "arc", "sena").includes(parts[4]));
  assert.ok(endingPartVariants(content, "witness").includes(parts[5]));
  assert.equal(base.text, parts.join("\n\n"));

  const metaCtx = { ...ctx, meta: parseMeta({ cards: [base.id] }) };
  const withHidden = engine.epilogueFor(metaCtx, state);
  assert.equal(withHidden.id, base.id);
  assert.equal(withHidden.title, base.title);
  assert.equal(withHidden.hidden, "");
  const allParts = withHidden.text.split("\n\n");
  assert.equal(allParts.length, 7);
  assert.deepEqual(allParts.slice(0, 6), parts);
  assert.ok(endingPartVariants(content, "hidden").includes(allParts[6]));
  assert.equal(withHidden.text, allParts.join("\n\n"));
});

test("合成パート romance は最上位相手の romance 40 以上、decision は final→yuki→semi の優先1つだけを出す", () => {
  const ctx = freshCtx();
  const content = ctx.content;
  const withSenaRomance = (value) =>
    championState((state) => {
      state.feelings["player|sena|affinity"] = 80;
      state.feelings["player|sena|trust"] = 80;
      state.feelings["player|sena|romance"] = value;
    });
  const lowState = engine.resolveEnding(ctx, withSenaRomance(39)).state;
  const lowEpilogue = engine.epilogueFor(ctx, lowState);
  const lowParts = lowEpilogue.text.split("\n\n");
  assert.equal(lowParts.length, 2);
  assert.equal(lowEpilogue.text.includes(content.endingParts.romance[0]), false);
  assert.equal(
    content.endingParts.romance.some((variant) => lowEpilogue.text.includes(variant)),
    false,
  );
  const atState = engine.resolveEnding(ctx, withSenaRomance(40)).state;
  const atEpilogue = engine.epilogueFor(ctx, atState);
  const atParts = atEpilogue.text.split("\n\n");
  assert.equal(atParts.length, 3);
  assert.ok(endingPartVariants(content, "romance").includes(atParts[2]));
  assert.deepEqual(atParts.slice(0, 2), lowParts);

  const decisionCases = [
    { decisions: { semi: null, yuki: null, final: null }, expected: null },
    { decisions: { semi: "cheer", yuki: null, final: null }, expected: ["semi", "cheer"] },
    { decisions: { semi: "cheer", yuki: "honest", final: null }, expected: ["yuki", "honest"] },
    {
      decisions: { semi: "cheer", yuki: "honest", final: "minato" },
      expected: ["final", "minato"],
    },
  ];
  for (const { decisions, expected } of decisionCases) {
    const state = engine.resolveEnding(
      ctx,
      championState((s) => {
        s.decisions = decisions;
      }),
    ).state;
    const epilogue = engine.epilogueFor(ctx, state);
    const parts = epilogue.text.split("\n\n");
    if (!expected) {
      assert.equal(parts.length, 2);
      const allDecisionVariants = [
        ...decisionPartVariants(content, "semi"),
        ...decisionPartVariants(content, "yuki"),
        ...decisionPartVariants(content, "final"),
      ];
      assert.equal(parts.some((part) => allDecisionVariants.includes(part)), false);
    } else {
      assert.equal(parts.length, 3);
      const [decisionId, optionId] = expected;
      assert.ok(content.endingParts.decision[decisionId][optionId].includes(parts[2]));
    }
  }
});

test("合成パート arc は最大段階 3 のときだけ最大段階のキャラの文面を出し 2 以下では出さない", () => {
  const ctx = freshCtx();
  const content = ctx.content;
  const allArcVariants = Object.values(content.endingParts.arc).flat();
  const belowState = engine.resolveEnding(
    ctx,
    championState((state) => {
      state.arcs = { minato: 2, sena: 2, akagi: 1, kurogane_jr: 0 };
    }),
  ).state;
  const below = engine.epilogueFor(ctx, belowState).text.split("\n\n");
  assert.equal(below.length, 2);
  assert.equal(below.some((part) => allArcVariants.includes(part)), false);

  const atState = engine.resolveEnding(
    ctx,
    championState((state) => {
      state.arcs = { minato: 1, sena: 3, akagi: 2, kurogane_jr: 0 };
    }),
  ).state;
  const at = engine.epilogueFor(ctx, atState).text.split("\n\n");
  assert.equal(at.length, 3);
  assert.ok(endingPartVariants(content, "arc", "sena").includes(at[2]));
  assert.deepEqual(at.slice(0, 2), below);
});

test("合成パート witness はプレイヤー目撃が 3 件以上のときだけ入り 2 件以下や他人のみでは入らない", () => {
  const ctx = freshCtx();
  const content = ctx.content;
  const makeLogs = (masks) =>
    masks.map((mask, index) => ({
      id: index + 1,
      tick: 0,
      pairKey: "akagi|minato",
      place: null,
      kind: "daily",
      summaryKey: `witness_case_${index}`,
      witnessMask: mask,
      knowMask: mask,
    }));
  const cases = [
    { masks: [1, 1], present: false },
    { masks: [1, 1, 2], present: false },
    { masks: [2, 2, 2], present: false },
    { masks: [1, 1, 1], present: true },
  ];
  for (const { masks, present } of cases) {
    const state = engine.resolveEnding(
      ctx,
      championState((s) => {
        s.world.log = makeLogs(masks);
      }),
    ).state;
    const parts = engine.epilogueFor(ctx, state).text.split("\n\n");
    if (present) {
      assert.equal(parts.length, 3);
      assert.ok(endingPartVariants(content, "witness").includes(parts[2]));
    } else {
      assert.equal(parts.length, 2);
      assert.equal(
        content.endingParts.witness.some((variant) => parts.includes(variant)),
        false,
      );
    }
  }
});

test("合成パート hidden は meta.cards に cardId があるときだけ入り 条件を外すと消える", () => {
  const ctx = freshCtx();
  const content = ctx.content;
  const state = engine.resolveEnding(ctx, championState()).state;
  const base = engine.epilogueFor(ctx, state);
  assert.equal(base.id, "epi_none");
  assert.equal(base.text.split("\n\n").length, 2);

  const otherCtx = { ...ctx, meta: parseMeta({ cards: ["epi_minato"] }) };
  const other = engine.epilogueFor(otherCtx, state);
  assert.equal(other.text, base.text);
  assert.equal(other.text.split("\n\n").length, 2);

  const enabledCtx = { ...ctx, meta: parseMeta({ cards: [base.id] }) };
  const enabled = engine.epilogueFor(enabledCtx, state);
  assert.equal(enabled.hidden, "");
  const enabledParts = enabled.text.split("\n\n");
  assert.equal(enabledParts.length, 3);
  assert.deepEqual(enabledParts.slice(0, 2), base.text.split("\n\n"));
  assert.ok(endingPartVariants(content, "hidden").includes(enabledParts[2]));
  assert.equal(engine.epilogueFor(ctx, state).text, base.text);
});

test("合成パートは型不正・欠落・空でも例外なくスキップし 有効なパートだけを残す", () => {
  const normalCtx = freshCtx();
  const state = engine.resolveEnding(normalCtx, championState()).state;
  const badContent = freshContent();
  badContent.endingParts = {
    outcome: null,
    relationship: {},
    romance: "oops",
    decision: {
      final: { minato: [null, "", 42] },
      yuki: [],
      semi: {},
    },
    arc: { sena: "not-array" },
    witness: [null, "", 3],
    hidden: undefined,
  };
  const badCtx = buildCtx({ content: badContent });
  let badResult;
  assert.doesNotThrow(() => {
    badResult = engine.epilogueFor(badCtx, state);
  });
  assert.deepEqual(badResult, {
    id: "epi_none",
    title: ENDINGS.cards.epi_none.title,
    text: "",
    hidden: "",
  });

  const partialContent = freshContent();
  partialContent.endingParts = {
    ...badContent.endingParts,
    outcome: { champion: ["有効な結果"] },
    relationship: { epi_none: ["有効な関係"] },
  };
  const partialCtx = buildCtx({ content: partialContent });
  const partial = engine.epilogueFor(partialCtx, state);
  assert.deepEqual(partial, {
    id: "epi_none",
    title: ENDINGS.cards.epi_none.title,
    text: "有効な結果\n\n有効な関係",
    hidden: "",
  });
});

test("endingParts の無い content では epilogueFor は従来のカード本文へフォールバックする", () => {
  const ctx = freshCtx();
  delete ctx.content.endingParts;
  const state = engine.resolveEnding(freshCtx(), championState()).state;
  const result = engine.epilogueFor(ctx, state);
  const card = ENDINGS.cards.epi_none;
  assert.deepEqual(result, {
    id: "epi_none",
    title: card.title,
    text: card.text,
    hidden: card.hidden,
  });
  assert.ok(result.text.length > 0);
  assert.ok(result.hidden.length > 0);
});

test("合成エンディングは seed 1〜10 のいずれかで少なくとも1パートの選択バリアントが変わる", () => {
  const ctx = freshCtx();
  const content = ctx.content;
  const resolved = engine.resolveEnding(ctx, fullCompositionState());
  assert.equal(resolved.key, "END-champion-sena-romance");
  const selectedBySeed = [];
  for (let seed = 1; seed <= 10; seed++) {
    const state = clone(resolved.state);
    state.seed = seed;
    const epilogue = engine.epilogueFor(ctx, state);
    const parts = epilogue.text.split("\n\n");
    assert.equal(parts.length, 6);
    assert.ok(endingPartVariants(content, "outcome", "champion").includes(parts[0]));
    assert.ok(endingPartVariants(content, "relationship", epilogue.id).includes(parts[1]));
    assert.ok(endingPartVariants(content, "romance").includes(parts[2]));
    assert.ok(content.endingParts.decision.final.minato.includes(parts[3]));
    assert.ok(endingPartVariants(content, "arc", "sena").includes(parts[4]));
    assert.ok(endingPartVariants(content, "witness").includes(parts[5]));
    selectedBySeed.push(parts);
  }
  const variedPartIndexes = [];
  for (let partIndex = 0; partIndex < 6; partIndex++) {
    const variants = new Set(selectedBySeed.map((parts) => parts[partIndex]));
    if (variants.size > 1) variedPartIndexes.push(partIndex);
  }
  assert.ok(
    variedPartIndexes.length > 0,
    "seed 1〜10 のいずれかで選択バリアントが変わる（hash 選択の検証）",
  );
});

test("NG+ は ctx.meta の7項目を外部に保持したまま数値・関係値・試合結果・arcs・routeFlags を初期化する", () => {
  const meta = parseMeta({
    seenEndings: ["END-champion-none"],
    seenVignettes: ["vig_minato_notebook"],
    readLineIds: ["deadbeef"],
    clears: 2,
    cards: ["epi_none"],
    titles: ["称号"],
    secretsOpened: { minato: 2 },
    hiddenLinesSeen: ["hl_minato_1"],
  });
  const metaSnapshot = JSON.stringify(meta);
  const ctx = buildCtx({ meta });
  const seedState = newGame(ctx, 1);
  seedState.stats = { skill: 100, stamina: 0, funds: 9999, gearLv: 5 };
  seedState.feelings["player|minato|trust"] = 100;
  seedState.bracket = { region: "won", semi: "won", final: "won" };
  seedState.matchCount = 3;
  seedState.arcs = { minato: 3, sena: 3, akagi: 3, kurogane_jr: 3 };
  seedState.routeFlags.minato_notebook = true;
  seedState.decisions = { semi: "cheer", yuki: "honest", final: "minato" };
  seedState.endingKey = "END-champion-none";

  const state = engine.createNewGame(ctx, 1);
  assert.deepEqual(state.stats, { skill: 20, stamina: 80, funds: 2000, gearLv: 0 });
  assert.equal(state.feelings["player|minato|trust"], 45);
  assert.deepEqual(state.bracket, { region: "pending", semi: "pending", final: "pending" });
  assert.equal(state.matchCount, 0);
  assert.deepEqual(state.arcs, { minato: 0, sena: 0, akagi: 0, kurogane_jr: 0 });
  assert.deepEqual(state.routeFlags, {
    minato_notebook: false,
    sena_tired: false,
    akagi_confession: false,
    ren_past: false,
  });
  assert.deepEqual(state.decisions, { semi: null, yuki: null, final: null });
  assert.equal(state.endingKey, null);
  assert.deepEqual(state.world, {
    lastTick: -1,
    log: [],
    mood: 0,
    pairCooldown: {},
    intents: INITIAL_INTENTS,
    intentsFixedTick: null,
  });
  assert.equal(JSON.stringify(ctx.meta), metaSnapshot, "ctx.meta は保持され破壊されない");
  assert.equal(ctx.meta.clears, 2);
  assert.deepEqual(ctx.meta.secretsOpened, { minato: 2 });
});

test("getCharacterProfile は arcStage と goal/worry/関係値/recentTopics を返し secretsOpened で secret を開示する", () => {
  const ctx = freshCtx();
  const state = newGame(ctx);
  state.arcs.minato = 1;
  const locked = engine.getCharacterProfile(ctx, state, "minato");
  assert.equal(locked.arcStage, 1);
  assert.equal(locked.goal, CAST.minato.goal);
  assert.equal(locked.worry, CAST.minato.worry);
  assert.equal(locked.secret, "???");
  assert.deepEqual(locked.relationship, { affinity: 50, trust: 45, romance: 30 });
  assert.ok(Array.isArray(locked.recentTopics));

  const ctxOpened = buildCtx({ meta: parseMeta({ secretsOpened: { minato: 2 } }) });
  const opened = engine.getCharacterProfile(ctxOpened, state, "minato");
  assert.equal(opened.secret, CAST.minato.secret);
  assert.notEqual(opened.secret, "???");
});

test("getDiary と getRumors は各NPC・直近world log から導出され入力を破壊しない", () => {
  const ctx = freshCtx();
  const emptyState = newGame(ctx);
  const snapshot = JSON.stringify(emptyState);
  const diary = engine.getDiary(emptyState, freshCast());
  assert.equal(diary.length, 4);
  assert.deepEqual([...diary.map((entry) => entry.charId)].sort(), [...NPC_IDS].sort());
  for (const entry of diary) {
    assert.equal(typeof entry.text, "string");
    assert.ok(entry.text.length > 0);
  }
  assert.deepEqual(engine.getRumors(emptyState, freshCast()), []);
  assert.equal(JSON.stringify(emptyState), snapshot);

  const advanced = engine.advanceWorld(ctx, emptyState);
  const advanceSnapshot = JSON.stringify(advanced);
  const diaryAfter = engine.getDiary(advanced, freshCast());
  assert.deepEqual([...diaryAfter.map((entry) => entry.charId)].sort(), [...NPC_IDS].sort());
  for (const entry of diaryAfter) assert.ok(entry.text.length > 0);
  const rumors = engine.getRumors(advanced, freshCast());
  assert.ok(Array.isArray(rumors) && rumors.length > 0);
  for (const rumor of rumors) {
    assert.equal(typeof rumor.pairKey, "string");
    assert.ok(rumor.pairKey.includes("|"));
    assert.equal(typeof rumor.text, "string");
    assert.ok(rumor.text.length > 0);
    assert.equal(typeof rumor.witnessed, "boolean");
  }
  assert.equal(JSON.stringify(advanced), advanceSnapshot);
});

// --- product content contract ---

function countJapaneseCharacters(value) {
  if (typeof value === "string") {
    const matches = value.match(/[\u3040-\u30ff\u4e00-\u9fff]/g);
    return matches ? matches.length : 0;
  }
  if (Array.isArray(value)) {
    return value.reduce((total, item) => total + countJapaneseCharacters(item), 0);
  }
  if (value && typeof value === "object") {
    return Object.values(value).reduce((total, item) => total + countJapaneseCharacters(item), 0);
  }
  return 0;
}

test("コンテンツ量は場面60以上・日本語25,000字以上・トピック15以上を満たす", () => {
  const fullContent = freshFullContent();
  const extraScenes = fullContent.extraScenes;
  assert.ok(Array.isArray(extraScenes));
  assert.ok(DATA.scenes.length + extraScenes.length >= 60);
  assert.equal(extraScenes.length >= 27, true);
  const extraIds = extraScenes.map((scene) => scene.id);
  assert.equal(new Set(extraIds).size, extraIds.length, "extraScenes id は一意");
  for (const id of extraIds) assert.ok(id.startsWith("gx_"), `${id} は gx_ 接頭辞`);
  const japaneseCount =
    countJapaneseCharacters(fullContent) +
    countJapaneseCharacters(CAST) +
    countJapaneseCharacters(ENDINGS);
  assert.ok(japaneseCount >= 25000, `日本語文字数 ${japaneseCount} が 25,000 以上`);
  const topicCount = Object.values(fullContent.topics).reduce(
    (total, list) => total + list.length,
    0,
  );
  assert.ok(topicCount >= 15, `topics 合計 ${topicCount} が 15 以上`);
  assert.deepEqual(Object.keys(fullContent.topics).sort(), [
    "diary",
    "heard",
    "rumor",
    "witnessed",
  ]);
  for (const template of fullContent.topics.heard) {
    assert.ok(template.includes("らしい"), `heard が伝聞表現を含む: ${template}`);
  }
  for (const template of Object.values(fullContent.topics).flat()) {
    assert.ok(template.includes("{name}") || template.includes("{place}"));
  }
});

test("キャスト4人は goal/worry/secret/schedule/arc3段/worldEvents6件以上/隠し台詞を持つ", () => {
  assert.deepEqual(Object.keys(CAST).sort(), [...NPC_IDS].sort());
  assert.equal("player" in CAST, false, "プレイヤーはアーク対象外");
  for (const id of NPC_IDS) {
    const character = CAST[id];
    for (const field of ["goal", "worry", "secret"]) {
      assert.equal(typeof character[field], "string");
      assert.ok(character[field].length > 0, `${id}.${field}`);
    }
    assert.ok(Array.isArray(character.schedule) && character.schedule.length > 0);
    for (const place of character.schedule) assert.ok(DATA.places.includes(place));
    assert.equal(character.arc.length, 3);
    for (const stage of character.arc) {
      assert.equal(typeof stage.flag, "string");
      assert.equal(typeof stage.requires, "object");
      assert.equal(typeof stage.title, "string");
      assert.equal(typeof stage.line, "string");
      assert.ok(stage.line.length > 0);
    }
    assert.ok(Array.isArray(character.worldEvents));
    assert.ok(character.worldEvents.length >= 6, `${id} の worldEvents が6件以上`);
    for (const event of character.worldEvents) {
      assert.equal(typeof event.id, "string");
      assert.equal(typeof event.summaryKey, "string");
      assert.ok(Array.isArray(event.kinds) && event.kinds.length > 0);
      assert.ok(Array.isArray(event.effects));
    }
    assert.ok(Array.isArray(character.spotlights));
    assert.ok(Array.isArray(character.hiddenLines));
  }
});

test("エンディング・カード・vignette・ギャラリーヒント・topics・ui が製品契約を満たす", () => {
  const fullContent = freshFullContent();
  const registryIds = Object.keys(ENDINGS.registry);
  assert.ok(registryIds.length >= 18);
  assert.equal(registryIds.some((id) => id === "END-true-five"), true);
  const cardIds = Object.keys(ENDINGS.cards);
  assert.ok(cardIds.length >= 16);
  for (const cardId of cardIds) {
    assert.ok(cardId.startsWith("epi_"));
    assert.equal(typeof ENDINGS.cards[cardId].title, "string");
    assert.equal(typeof ENDINGS.cards[cardId].text, "string");
    assert.ok(ENDINGS.cards[cardId].title.length > 0);
    assert.ok(ENDINGS.cards[cardId].text.length > 0);
  }
  assert.equal(ENDINGS.vignettes.length, 8);
  const vignetteIds = ENDINGS.vignettes.map((vignette) => vignette.id);
  assert.equal(new Set(vignetteIds).size, 8);
  for (const vignette of ENDINGS.vignettes) {
    assert.equal(typeof vignette.title, "string");
    assert.equal(typeof vignette.requires, "object");
    assert.ok(Array.isArray(vignette.lines) && vignette.lines.length > 0);
  }
  for (const id of registryIds) {
    assert.equal(typeof ENDINGS.galleryHints[id], "string", `${id} の galleryHints`);
    assert.ok(ENDINGS.galleryHints[id].length > 0);
  }
  for (const outcome of ["champion", "finalist", "bad_burnout", "bad_broken", "hidden", "true"]) {
    assert.equal(typeof fullContent.ui.endingOutcome[outcome], "string");
    assert.ok(fullContent.ui.endingOutcome[outcome].length > 0);
  }
  assert.ok(fullContent.matchDrama);
});

// --- determinism and purity ---

test("同一 seed・同一入力列は deep equal で主要 API は入力 data/content/cast/endings/state を破壊しない", () => {
  const runScriptedSequence = (ctx, seed) => {
    let state = engine.createNewGame(ctx, seed);
    const events = [];
    let resolved = engine.resolveTick(ctx, state);
    state = resolved.state;
    events.push(resolved.event);
    resolved = engine.resolveTick(ctx, state);
    state = resolved.state;
    events.push(resolved.event);
    let acted = engine.performAction(ctx, state, { type: "practice", menu: "suguri" });
    assert.equal(acted.ok, true);
    state = acted.state;
    events.push(acted.event);
    acted = engine.performAction(ctx, state, { type: "rest" });
    assert.equal(acted.ok, true);
    state = acted.state;
    events.push(acted.event);
    resolved = engine.resolveTick(ctx, state);
    state = resolved.state;
    events.push(resolved.event);
    return { state, events };
  };
  const ctx = freshCtx();
  const dataSnapshot = JSON.stringify(ctx.data);
  const contentSnapshot = JSON.stringify(ctx.content);
  const castSnapshot = JSON.stringify(ctx.cast);
  const endingsSnapshot = JSON.stringify(ctx.endings);
  const first = runScriptedSequence(ctx, 1);
  const second = runScriptedSequence(ctx, 1);
  assert.deepEqual(first, second);
  const third = runScriptedSequence(ctx, 2);
  assert.notDeepEqual(first.state.locations, third.state.locations);

  const state = newGame(ctx);
  const stateSnapshot = JSON.stringify(state);
  assert.notEqual(engine.resolveTick(ctx, state).state, state);
  assert.equal(JSON.stringify(state), stateSnapshot);
  assert.notEqual(engine.pumpStory(ctx, state).state, state);
  assert.equal(JSON.stringify(state), stateSnapshot);
  assert.notEqual(engine.performAction(ctx, state, { type: "practice", menu: "suguri" }).state, state);
  assert.equal(JSON.stringify(state), stateSnapshot);
  assert.notEqual(engine.advanceWorld(ctx, state), state);
  assert.equal(JSON.stringify(state), stateSnapshot);

  const { state: matchState, ctx: matchCtx } = makeMatchState("region");
  const matchSnapshot = JSON.stringify(matchState);
  const started = engine.startMatch(matchCtx, matchState, "region");
  assert.equal(JSON.stringify(matchState), matchSnapshot);
  const startedSnapshot = JSON.stringify(started.state);
  const chosen = engine.chooseStrategy(started.state, "attack");
  assert.equal(JSON.stringify(started.state), startedSnapshot);
  const chosenSnapshot = JSON.stringify(chosen.state);
  const submitted = engine.submitTiming(matchCtx, chosen.state, 50);
  assert.equal(JSON.stringify(chosen.state), chosenSnapshot);
  const submittedSnapshot = JSON.stringify(submitted.state);
  engine.finishMatch(matchCtx, submitted.state);
  assert.equal(JSON.stringify(submitted.state), submittedSnapshot);

  const decisionState = newGame(ctx);
  decisionState.decisions.semi = null;
  const decisionSnapshot = JSON.stringify(decisionState);
  engine.chooseDecision(ctx, decisionState, "semi", "cheer");
  assert.equal(JSON.stringify(decisionState), decisionSnapshot);

  const endingState = championState();
  const endingSnapshot = JSON.stringify(endingState);
  engine.resolveEnding(ctx, endingState);
  assert.equal(JSON.stringify(endingState), endingSnapshot);

  const meta = parseMeta();
  const metaSnapshot = JSON.stringify(meta);
  engine.mergeMeta(meta, "END-champion-none", "epi_none", "称号");
  engine.galleryEntries(meta, freshEndings());
  engine.parseSettings(JSON.stringify(DEFAULT_SETTINGS));
  assert.equal(JSON.stringify(meta), metaSnapshot);

  assert.equal(JSON.stringify(ctx.data), dataSnapshot);
  assert.equal(JSON.stringify(ctx.content), contentSnapshot);
  assert.equal(JSON.stringify(ctx.cast), castSnapshot);
  assert.equal(JSON.stringify(ctx.endings), endingsSnapshot);
});

test("resolveEnding と createNewGame は NG+ メタを破壊せず同じ入力で同じ状態を返す", () => {
  const meta = parseMeta({ clears: 1, seenEndings: ["END-champion-none"] });
  const ctx = buildCtx({ meta });
  const metaSnapshot = JSON.stringify(meta);
  const first = engine.createNewGame(ctx, 7);
  const second = engine.createNewGame(ctx, 7);
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(meta), metaSnapshot);
  const state = championState();
  const snapshot = JSON.stringify(state);
  const result = engine.resolveEnding(ctx, state);
  assert.equal(result.key, "END-true-five");
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(JSON.stringify(meta), metaSnapshot);
});


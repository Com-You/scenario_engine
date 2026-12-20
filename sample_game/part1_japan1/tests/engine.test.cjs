"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const DATA = require("../src/game_data.js");
const CONTENT = require("../src/game_content.js");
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
];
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
  "ending",
];

const clone = (value) => JSON.parse(JSON.stringify(value));
const freshData = () => clone(DATA);
const freshContent = () => clone(CONTENT);
const newGame = (data = DATA, seed = 1) => engine.createNewGame(data, CONTENT, seed);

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

// --- location fixture helpers (hash implementation treated as black box) ---
const LOCATION_CACHE = new Map();

function syncedEmptyState(seed, tick) {
  const base = engine.createNewGame(EMPTY_STORY_DATA, CONTENT, seed);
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
  let state = newGame(data, seed);
  state.tick = tick;
  if (mutate) mutate(state);
  return engine.performAction(data, CONTENT, state, { type: "talk", place });
}

function talkAtConfig(data, config, place, mutate) {
  return talkFromState(data, config.seed, config.tick, place, mutate);
}

function stateAtTick(data, seed, tick) {
  const state = newGame(data, seed);
  state.tick = tick;
  return state;
}

function performActionFrom(data, action, mutate) {
  const state = newGame(data, 1);
  if (mutate) mutate(state);
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(data, CONTENT, state, action);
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

function assertRejectedActionFrom(data, action, mutate) {
  const { result, original } = performActionFrom(data, action, mutate);
  assertRejectedAction(result, original);
  assert.equal(result.state.tick, original.tick);
  return result;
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

function makeMatchState(kind, mutate) {
  const state = newGame();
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
  return state;
}

function runMatch(data, state, kind, strategy, scores) {
  const started = engine.startMatch(data, CONTENT, state, kind);
  assert.equal(started.ok, true, started.error);
  let current = engine.chooseStrategy(started.state, strategy);
  assert.equal(current.ok, true, current.error);
  current = current.state;
  for (const score of scores) {
    const submitted = engine.submitTiming(data, current, score);
    assert.equal(submitted.ok, true, submitted.error);
    current = submitted.state;
  }
  const finished = engine.finishMatch(data, CONTENT, current);
  return {
    started,
    finished,
    state: finished.state,
    event: finished.event,
    result: finished.result,
  };
}

function playThrough(data, win) {
  let state = engine.createNewGame(data, CONTENT, 1);
  const events = [];
  const options = { semi: "cheer", yuki: "honest", final: "minato" };
  for (let step = 0; step < 150 && !state.ending; step++) {
    const resolved = engine.resolveTick(data, CONTENT, state);
    state = resolved.state;
    const event = resolved.event;
    if (!event) {
      const action = win ? { type: "practice", menu: "suguri" } : { type: "rest" };
      const acted = engine.performAction(data, CONTENT, state, action);
      assert.equal(acted.ok, true, acted.error);
      state = acted.state;
      events.push({ type: "action", actionType: acted.event.actionType, tick: state.tick });
      continue;
    }
    events.push({
      type: event.type,
      stage: event.stage,
      kind: event.kind,
      beatId: event.beatId,
      chapter: event.chapter,
      decisionId: event.decisionId,
      clear: event.clear,
      rank: event.rank,
      card: event.card,
      title: event.title,
      tick: state.tick,
    });
    if (event.type === "decision") {
      const chosen = engine.chooseDecision(data, CONTENT, state, event.decisionId, options[event.decisionId]);
      assert.equal(chosen.ok, true, chosen.error);
      state = chosen.state;
      continue;
    }
    if (event.type === "match" && event.stage === "start") {
      const strategy = engine.chooseStrategy(state, win ? "attack" : "guard");
      assert.equal(strategy.ok, true, strategy.error);
      state = strategy.state;
      for (let round = 0; round < state.match.rounds; round++) {
        const submitted = engine.submitTiming(data, state, win ? 100 : 0);
        assert.equal(submitted.ok, true, submitted.error);
        state = submitted.state;
      }
      const finished = engine.finishMatch(data, CONTENT, state);
      state = finished.state;
      events.push({
        type: "matchResult",
        kind: event.kind,
        result: finished.result,
        bracket: state.bracket,
        flags: clone(state.story.flags),
        tick: state.tick,
      });
      continue;
    }
    if (event.type === "ending") break;
  }
  assert.ok(state.ending, "エンディングまで到達する");
  return { state, events };
}

function fallbackEnding(mutate, options = {}) {
  const data = emptyStoryData(DATA);
  const state = newGame(data, options.seed || 1);
  state.chapter = 3;
  state.tick = 24;
  state.bracket = { region: "won", semi: "won", final: options.final || "lost" };
  state.decisions = { semi: "cheer", yuki: "dodge", final: null };
  state.story = { flags: ["物語開始"], used: [], lastFired: {}, finished: false };
  if (mutate) mutate(state);
  return engine.resolveTick(data, CONTENT, state);
}

// --- v2 initial state, RULES, basic helpers ---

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
};

test("createNewGame は v2 の23キー初期状態を返す", () => {
  const data = freshData();
  const content = freshContent();
  const state = engine.createNewGame(data, content, 1);
  assert.deepEqual(Object.keys(state).sort(), [...STATE_KEYS].sort());
  assert.equal(STATE_KEYS.length, 23);
  assert.equal(state.version, 2);
  assert.equal(state.seed, 1);
  assert.equal(state.tick, 0);
  assert.equal(state.playerId, "player");
  assert.equal(state.chapter, 0);
  assert.equal(state.phase, "action");
  assert.equal(state.locations.player, "部室");
  assert.deepEqual(Object.keys(state.locations).sort(), [...CHAR_IDS].sort());
  for (const id of NPC_IDS) {
    assert.ok(NPC_POOLS[id].includes(state.locations[id]), `${id} は場所プール内`);
  }
  assert.equal(Object.keys(state.feelings).length, CHAR_IDS.length * (CHAR_IDS.length - 1) * 3);
  for (const from of CHAR_IDS) {
    for (const to of CHAR_IDS) {
      if (from === to) continue;
      for (const [axis, initial] of Object.entries(AXIS_INITIAL)) {
        const key = `${from}|${to}|${axis}`;
        assert.equal(state.feelings[key], initial);
        assert.equal(Number.isInteger(state.feelings[key]), true);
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
  assert.equal(state.ending, null);
  assert.deepEqual(engine.createNewGame(data, content), state);
  const serialized = engine.serializeState(state);
  assert.equal(typeof serialized, "string");
  assert.equal(JSON.parse(serialized).version, 2);
});

test("createNewGame は入力 data/content を破壊せず状態を独立に返す", () => {
  const data = freshData();
  const content = freshContent();
  const dataSnapshot = JSON.stringify(data);
  const contentSnapshot = JSON.stringify(content);
  const first = engine.createNewGame(data, content, 3);
  first.stats.skill = 99;
  first.story.flags.push("追加");
  first.decisions.semi = "cheer";
  assert.equal(JSON.stringify(data), dataSnapshot);
  assert.equal(JSON.stringify(content), contentSnapshot);
  const second = engine.createNewGame(data, content, 3);
  assert.deepEqual(second.stats, { skill: 20, stamina: 80, funds: 2000, gearLv: 0 });
  assert.deepEqual(second.story.flags, ["物語開始"]);
  assert.equal(second.decisions.semi, null);
});

test("engine.RULES は凍結され design 記載の28キーと厳密一致する", () => {
  assert.equal(typeof engine.RULES, "object");
  assert.notEqual(engine.RULES, null);
  assert.equal(Object.isFrozen(engine.RULES), true);
  assert.equal(Object.keys(engine.RULES).length, RULES_KEYS.length);
  assert.deepEqual(Object.keys(engine.RULES).sort(), [...RULES_KEYS].sort());
  assert.deepEqual(engine.RULES, EXPECTED_RULES);
});

test("slotLabel・dayLabel・getRelationship・moodOf が契約どおり動く", () => {
  const data = freshData();
  const state = newGame(data);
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
  state.lastEffects = [
    { from: "player", to: "sena", axis: "romance", delta: 0, before: 30, after: 30 },
  ];
  assert.equal(engine.moodOf(state, "sena"), "穏やか");
});

test("RULES の値は日常行動の挙動と一致する", () => {
  const data = freshData();
  const rules = engine.RULES;
  const startSkill = 10;
  const normal = performActionFrom(data, { type: "practice", menu: "suguri" }, (s) => {
    s.chapter = 1;
    s.stats.skill = startSkill;
    s.stats.stamina = rules.PRACTICE_LOW_STAMINA;
  }).result;
  const expectedNormalSkill = Math.min(rules.STAT_MAX, startSkill + rules.PRACTICE_GAIN);
  const expectedNormalStamina = Math.max(
    0,
    rules.PRACTICE_LOW_STAMINA - rules.PRACTICE_STAMINA_COST,
  );
  assert.equal(normal.ok, true);
  assert.equal(normal.state.stats.skill, expectedNormalSkill);
  assert.equal(normal.state.stats.stamina, expectedNormalStamina);
  assertNarrationActionEvent(normal.event, {
    actionType: "practice",
    statChanges: {
      skill: expectedNormalSkill - startSkill,
      stamina: expectedNormalStamina - rules.PRACTICE_LOW_STAMINA,
    },
    place: "部室",
    tick: 0,
  });
  assert.equal(normal.event.menu, "suguri");
  assert.equal(normal.state.chapterGoals.practice, 1);

  const lowStart = rules.PRACTICE_LOW_STAMINA - 1;
  const low = performActionFrom(data, { type: "practice", menu: "suguri" }, (s) => {
    s.stats.skill = startSkill;
    s.stats.stamina = lowStart;
  }).result;
  assert.equal(low.state.stats.skill, Math.min(rules.STAT_MAX, startSkill + rules.PRACTICE_GAIN_LOW));
  assert.equal(low.state.stats.stamina, Math.max(0, lowStart - rules.PRACTICE_STAMINA_COST));

  const rested = performActionFrom(data, { type: "rest" }, (s) => {
    s.stats.stamina = 0;
  }).result;
  assert.equal(rested.state.stats.stamina, Math.min(rules.STAT_MAX, rules.REST_GAIN));
  assertNarrationActionEvent(rested.event, {
    actionType: "rest",
    statChanges: { stamina: rested.state.stats.stamina },
    place: "部室",
    tick: 0,
  });

  const geared = performActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = rules.GEAR_COST;
    s.stats.gearLv = rules.GEAR_MAX - 1;
  }).result;
  assert.equal(geared.ok, true);
  assert.equal(geared.state.stats.funds, 0);
  assert.equal(geared.state.stats.gearLv, rules.GEAR_MAX);
  assert.deepEqual(geared.event.statChanges, { funds: -rules.GEAR_COST, gearLv: 1 });
  assert.equal(geared.state.chapterGoals.gear, 1);
  assertRejectedActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = rules.GEAR_COST - 1;
    s.stats.gearLv = 0;
  });
  assertRejectedActionFrom(data, { type: "gear" }, (s) => {
    s.stats.funds = rules.GEAR_COST;
    s.stats.gearLv = rules.GEAR_MAX;
  });

  const precision = 37.25;
  const startFunds = 500;
  const startStamina = rules.WORK_STAMINA_COST + 5;
  const worked = performActionFrom(data, { type: "work", precision }, (s) => {
    s.stats.funds = startFunds;
    s.stats.stamina = startStamina;
  }).result;
  const gain = rules.WORK_BASE + Math.round(precision * rules.WORK_PER_PRECISION);
  assert.equal(worked.ok, true);
  assert.equal(worked.state.stats.funds, startFunds + gain);
  assert.equal(
    worked.state.stats.stamina,
    Math.max(0, startStamina - rules.WORK_STAMINA_COST),
  );
  assert.deepEqual(worked.event.statChanges, {
    funds: gain,
    stamina: Math.max(0, startStamina - rules.WORK_STAMINA_COST) - startStamina,
  });
});

test("UI の main.js は RULES と保存キーを参照しルール数値リテラルを複製しない", () => {
  const source = fs.readFileSync(MAIN_JS_PATH, "utf8");
  assert.equal(/\bRULES\b/.test(source), true, "main.js が RULES を参照する");
  assert.equal(source.includes("part1_sample_game_save_v2"), true, "main.js が v2 セーブキーを持つ");
  assert.equal(
    source.includes("part1_sample_collection_v1"),
    true,
    "main.js がコレクション別キーを持つ",
  );
  assert.equal(/(?<![0-9.])1200(?![0-9.])/.test(source), false, "1200 リテラルが無い");
  assert.equal(
    /(?<![0-9.])1600(?![0-9.])/.test(source),
    false,
    "ゲージ周期の数値リテラル 1600 が無い",
  );
  for (const literal of ["実力 +9", "体力 -12", "体力 +30", "体力 -14", "¥700"]) {
    assert.equal(source.includes(literal), false, `ルール由来の数値 ${literal} が無い`);
  }
});

// --- chapter director and daily actions ---

test("chapterInfo と chapterGoalsMet が章ごとの目標を返す", () => {
  const data = freshData();
  const base = newGame(data);
  const info0 = engine.chapterInfo({ ...clone(base), chapter: 0 });
  assert.deepEqual(info0, { chapter: 0, title: "", goals: { talk: 0, practice: 0, gear: 0 } });
  assert.equal(engine.chapterGoalsMet({ ...clone(base), chapter: 0 }), false);

  const ch1 = { ...clone(base), chapter: 1, chapterGoals: { talk: 0, practice: 0, gear: 0 } };
  assert.deepEqual(engine.chapterInfo(ch1), {
    chapter: 1,
    title: CONTENT.chapters["1"].title,
    goals: { talk: 1, practice: 1, gear: 0 },
  });
  assert.equal(engine.chapterGoalsMet(ch1), false);
  assert.equal(
    engine.chapterGoalsMet({ ...clone(ch1), chapterGoals: { talk: 1, practice: 0, gear: 0 } }),
    false,
  );
  assert.equal(
    engine.chapterGoalsMet({ ...clone(ch1), chapterGoals: { talk: 1, practice: 1, gear: 0 } }),
    true,
  );

  const ch2 = { ...clone(base), chapter: 2, chapterGoals: { talk: 0, practice: 0, gear: 0 } };
  assert.deepEqual(engine.chapterInfo(ch2), {
    chapter: 2,
    title: CONTENT.chapters["2"].title,
    goals: { talk: 2, practice: 0, gear: 1 },
  });
  assert.equal(engine.chapterGoalsMet(ch2), false);
  assert.equal(
    engine.chapterGoalsMet({ ...clone(ch2), chapterGoals: { talk: 2, practice: 0, gear: 1 } }),
    true,
  );

  const ch3 = { ...clone(base), chapter: 3, chapterGoals: { talk: 0, practice: 0, gear: 0 } };
  assert.deepEqual(engine.chapterInfo(ch3), {
    chapter: 3,
    title: CONTENT.chapters["3"].title,
    goals: { talk: 0, practice: 0, gear: 0 },
  });
  assert.equal(engine.chapterGoalsMet(ch3), false);
});

test("章カードは tick を消費せず 1→2→3 と進み目標をリセットする", () => {
  const data = freshData();
  const initial = newGame(data);
  const initialSnapshot = JSON.stringify(initial);
  const first = engine.resolveTick(data, CONTENT, initial);
  assert.equal(JSON.stringify(initial), initialSnapshot);
  assert.equal(first.event.type, "chapter");
  assert.equal(first.event.chapter, 1);
  assert.equal(first.event.title, CONTENT.chapters["1"].title);
  assert.equal(first.event.text, CONTENT.chapters["1"].text);
  assert.deepEqual(first.event.goals, { talk: 1, practice: 1, gear: 0 });
  assert.equal(first.state.chapter, 1);
  assert.deepEqual(first.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });
  assert.equal(first.state.tick, 0);

  const beforeSecond = newGame(data);
  beforeSecond.chapter = 1;
  beforeSecond.tick = 8;
  beforeSecond.chapterGoals = { talk: 1, practice: 1, gear: 0 };
  const second = engine.resolveTick(data, CONTENT, beforeSecond);
  assert.equal(second.event.type, "chapter");
  assert.equal(second.event.chapter, 2);
  assert.equal(second.event.title, CONTENT.chapters["2"].title);
  assert.equal(second.event.text, CONTENT.chapters["2"].text);
  assert.deepEqual(second.event.goals, { talk: 2, practice: 0, gear: 1 });
  assert.equal(second.state.tick, 8);
  assert.equal(second.state.chapter, 2);
  assert.deepEqual(second.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });

  const beforeThird = newGame(data);
  beforeThird.chapter = 2;
  beforeThird.tick = 16;
  beforeThird.chapterGoals = { talk: 2, practice: 0, gear: 1 };
  const third = engine.resolveTick(data, CONTENT, beforeThird);
  assert.equal(third.event.type, "chapter");
  assert.equal(third.event.chapter, 3);
  assert.equal(third.event.title, CONTENT.chapters["3"].title);
  assert.equal(third.event.text, CONTENT.chapters["3"].text);
  assert.deepEqual(third.event.goals, { talk: 0, practice: 0, gear: 0 });
  assert.equal(third.state.tick, 16);
  assert.equal(third.state.chapter, 3);
  assert.deepEqual(third.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });
});

test("performAction は章目標を成功した行動だけで数える", () => {
  const data = freshData();
  const withGoals = (state) => {
    state.chapter = 1;
    state.chapterGoals = { talk: 0, practice: 0, gear: 0 };
  };
  const practice = performActionFrom(data, { type: "practice", menu: "suguri" }, withGoals).result;
  assert.equal(practice.ok, true);
  assert.deepEqual(practice.state.chapterGoals, { talk: 0, practice: 1, gear: 0 });
  assert.equal(practice.event.actionType, "practice");
  assert.equal(practice.event.menu, "suguri");
  assert.equal(practice.event.tick, 0);
  assert.equal(practice.state.tick, 1);
  assertCommonActionEvent(practice.event, {
    actionType: "practice",
    statChanges: practice.event.statChanges,
    place: "部室",
    tick: 0,
  });

  const talkSuccess = performActionFrom(
    data,
    { type: "talk", place: "部室" },
    withGoals,
  ).result;
  assert.equal(talkSuccess.ok, true);
  assert.equal(talkSuccess.event.type, "fieldTalk");
  assert.deepEqual(talkSuccess.state.chapterGoals, { talk: 1, practice: 0, gear: 0 });

  const talkNoScene = performActionFrom(
    data,
    { type: "talk", place: "商店街" },
    withGoals,
  ).result;
  assert.equal(talkNoScene.ok, true);
  assert.equal(talkNoScene.event.type, "action");
  assert.equal(talkNoScene.event.noTalk, true);
  assert.equal(talkNoScene.event.sceneId, null);
  assert.equal(talkNoScene.state.tick, 0);
  assert.deepEqual(talkNoScene.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });

  const rest = performActionFrom(data, { type: "rest" }, withGoals).result;
  assert.equal(rest.ok, true);
  assert.deepEqual(rest.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });
  const work = performActionFrom(data, { type: "work", precision: 50 }, withGoals).result;
  assert.equal(work.ok, true);
  assert.deepEqual(work.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });

  const gearOk = performActionFrom(data, { type: "gear" }, withGoals).result;
  assert.equal(gearOk.ok, true);
  assert.deepEqual(gearOk.state.chapterGoals, { talk: 0, practice: 0, gear: 1 });
  const gearFail = performActionFrom(data, { type: "gear" }, (s) => {
    withGoals(s);
    s.stats.funds = 0;
  }).result;
  assert.equal(gearFail.ok, false);
  assert.deepEqual(gearFail.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });

  for (const menu of ["suguri", "renkei", "chousei"]) {
    const valid = performActionFrom(data, { type: "practice", menu }, withGoals).result;
    assert.equal(valid.ok, true);
    assert.equal(valid.event.actionType, "practice");
    assert.equal(valid.event.menu, menu);
  }
  assertRejectedActionFrom(data, { type: "practice", menu: "bogus" }, withGoals);
});

test("不正な action・practice menu・talk place・precision は ok:false で状態不変", () => {
  const data = freshData();
  assertRejectedActionFrom(data, { type: "dance" });
  assertRejectedActionFrom(data, { type: "" });
  assertRejectedActionFrom(data, { type: null });
  assertRejectedActionFrom(data, {});
  assertRejectedActionFrom(data, { type: "practice", menu: "bogus" });
  assertRejectedActionFrom(data, { type: "talk" });
  assertRejectedActionFrom(data, { type: "talk", place: "月面" });
  assertRejectedActionFrom(data, { type: "talk", place: 123 });
  for (const precision of [-1, 101, NaN, Infinity, "50", null, undefined, {}, []]) {
    assertRejectedActionFrom(data, { type: "work", precision });
  }
});

// --- resolveTick order, story triggers, pumpStory ---

test("resolveTick は章カード→p1_01→自由行動待ちの順に進み tick を正しく扱う", () => {
  const data = freshData();
  const initial = newGame(data);
  const initialSnapshot = JSON.stringify(initial);
  const chapterResult = engine.resolveTick(data, CONTENT, initial);
  assert.equal(JSON.stringify(initial), initialSnapshot);
  assert.equal(chapterResult.event.type, "chapter");
  assert.equal(chapterResult.event.chapter, 1);
  assert.equal(chapterResult.state.chapter, 1);
  assert.equal(chapterResult.state.tick, 0);

  const storyResult = engine.resolveTick(data, CONTENT, chapterResult.state);
  assert.equal(storyResult.event.type, "story");
  assert.equal(storyResult.event.beatId, "p1_01_opening");
  assert.equal(storyResult.event.kind, "fixed");
  assert.equal(storyResult.event.title, "ストーリー");
  assert.equal(storyResult.event.tick, 0);
  assert.deepEqual([...storyResult.event.flagsSet].sort(), ["予選前夜", "日常期間"].sort());
  assert.deepEqual(storyResult.event.flagsCleared, []);
  assert.ok(Array.isArray(storyResult.event.lines) && storyResult.event.lines.length > 0);
  assert.equal(storyResult.state.tick, 1);
  assert.ok(storyResult.state.story.flags.includes("物語開始"));
  assert.ok(storyResult.state.story.flags.includes("予選前夜"));
  assert.ok(storyResult.state.story.flags.includes("日常期間"));
  assert.ok(storyResult.state.story.used.includes("p1_01_opening"));
  assert.equal(storyResult.state.chapter, 1);
  assert.deepEqual(storyResult.state.chapterGoals, { talk: 0, practice: 0, gear: 0 });

  assert.deepEqual(storyResult.state.locations, locationsAt(1, 1));
  const waiting = clone(storyResult.state);
  waiting.tick = 3;
  const waitingSnapshot = JSON.stringify(waiting);
  const freeWait = engine.resolveTick(data, CONTENT, waiting);
  assert.equal(freeWait.event, null);
  assert.equal(freeWait.state.tick, 3);
  const expectedWaiting = clone(waiting);
  expectedWaiting.locations = locationsAt(1, 3);
  assert.deepEqual(freeWait.state, expectedWaiting);
  assert.equal(JSON.stringify(waiting), waitingSnapshot);
});

test("resolveTick は forceStory・章目標・章末尾・場所 Beat でストーリーを優先する", () => {
  const data = freshData();
  const base = newGame(data);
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
  withStoryFlags(forced, ["予選前夜"]);
  forced.forceStory = true;
  const forcedResult = engine.resolveTick(data, CONTENT, forced);
  assert.equal(forcedResult.event.type, "story");
  assert.equal(forcedResult.event.beatId, "p1_02_morning_prep");
  assert.equal(forcedResult.event.tick, 3);
  assert.equal(forcedResult.state.tick, 4);
  assert.equal(forcedResult.state.forceStory, false);

  const goal = clone(base);
  goal.chapter = 1;
  goal.tick = 3;
  goal.chapterGoals = { talk: 1, practice: 1, gear: 0 };
  withStoryFlags(goal, ["予選前夜"]);
  const goalResult = engine.resolveTick(data, CONTENT, goal);
  assert.equal(goalResult.event.type, "story");
  assert.equal(goalResult.event.beatId, "p1_02_morning_prep");
  assert.equal(goalResult.state.tick, 4);

  const windowEnd = clone(base);
  windowEnd.chapter = 1;
  windowEnd.tick = 7;
  windowEnd.bracket = { region: "won", semi: "pending", final: "pending" };
  windowEnd.chapterGoals = { talk: 0, practice: 0, gear: 0 };
  withStoryFlags(windowEnd, ["予選前夜"]);
  const windowResult = engine.resolveTick(data, CONTENT, windowEnd);
  assert.equal(windowResult.event.type, "story");
  assert.equal(windowResult.event.beatId, "p1_02_morning_prep");
  assert.equal(windowResult.event.tick, 7);
  assert.equal(windowResult.state.tick, 8);

  const placeData = freshData();
  placeData.story = {
    ...placeData.story,
    beats: placeData.story.beats.filter((beat) => beat.id === "p1_16_rooftop_bonus"),
  };
  const place = newGame(placeData, 4);
  place.chapter = 2;
  place.tick = 12;
  place.bracket = { region: "won", semi: "won", final: "pending" };
  place.decisions = { semi: "silent", yuki: "dodge", final: null };
  place.chapterGoals = { talk: 0, practice: 0, gear: 0 };
  place.story = { flags: ["物語開始", "準決勝突破"], used: [], lastFired: {}, finished: false };
  place.locations.player = "屋上";
  place.locations.minato = "屋上";
  place.feelings["player|minato|trust"] = 46;
  const placeResult = engine.resolveTick(placeData, CONTENT, place);
  assert.equal(placeResult.event.type, "story");
  assert.equal(placeResult.event.beatId, "p1_16_rooftop_bonus");
  assert.equal(placeResult.event.kind, "special");
  assert.equal(placeResult.event.tick, 12);
  assert.equal(placeResult.state.tick, 13);
  assert.ok(placeResult.state.story.flags.includes("屋上の約束"));
  assert.equal(placeResult.state.locations.player, "屋上");

  const lowTrust = clone(place);
  lowTrust.feelings["player|minato|trust"] = 45;
  const lowTrustResult = engine.resolveTick(placeData, CONTENT, lowTrust);
  assert.equal(lowTrustResult.event, null);
  assert.equal(lowTrustResult.state.tick, 12);

  const wrongPlace = clone(place);
  wrongPlace.locations.player = "部室";
  const wrongPlaceResult = engine.resolveTick(placeData, CONTENT, wrongPlace);
  assert.equal(wrongPlaceResult.event, null);
  assert.equal(wrongPlaceResult.state.tick, 12);

  const noBeatData = emptyStoryData(data);
  const forcedNull = clone(forced);
  forcedNull.chapter = 1;
  forcedNull.tick = 3;
  forcedNull.forceStory = true;
  withStoryFlags(forcedNull, ["予選前夜"]);
  const nullResult = engine.resolveTick(noBeatData, CONTENT, forcedNull);
  assert.equal(nullResult.event, null);
  assert.equal(nullResult.state.tick, 3);
});

test("resolveTick は試合予定を優先し決勝はフラグ未発火ならストーリーを先に消化する", () => {
  const data = freshData();
  const due = newGame(data);
  due.chapter = 1;
  due.tick = 6;
  due.chapterGoals = { talk: 1, practice: 1, gear: 0 };
  due.story = {
    flags: ["物語開始", "予選前夜"],
    used: ["p1_01_opening"],
    lastFired: { p1_01_opening: 0 },
    finished: false,
  };
  const dueSnapshot = JSON.stringify(due);
  const dueResult = engine.resolveTick(data, CONTENT, due);
  assert.equal(JSON.stringify(due), dueSnapshot);
  assert.equal(dueResult.event.type, "match");
  assert.equal(dueResult.event.stage, "start");
  assert.equal(dueResult.event.kind, "region");
  assert.equal(dueResult.state.tick, 6);
  assert.equal(dueResult.state.match.kind, "region");
  assert.equal(dueResult.state.story.flags.includes("朝練"), false);

  const noBeatData = emptyStoryData(data);
  const gate = newGame(noBeatData);
  gate.chapter = 3;
  gate.tick = 18;
  gate.bracket = { region: "won", semi: "won", final: "pending" };
  gate.decisions = { semi: "silent", yuki: "dodge", final: "minato" };
  gate.story = { flags: ["物語開始"], used: [], lastFired: {}, finished: false };
  const forcedResult = engine.resolveTick(noBeatData, CONTENT, gate);
  assert.equal(forcedResult.event.type, "match");
  assert.equal(forcedResult.event.stage, "start");
  assert.equal(forcedResult.event.kind, "final");
  assert.equal(forcedResult.state.tick, 18);
  assert.equal(forcedResult.state.match.kind, "final");

  const flagged = clone(gate);
  flagged.story.flags = ["物語開始", "決勝戦開始"];
  const flaggedResult = engine.resolveTick(noBeatData, CONTENT, flagged);
  assert.equal(flaggedResult.event.type, "match");
  assert.equal(flaggedResult.event.kind, "final");
  assert.equal(flaggedResult.state.tick, 18);

  const storyFirstData = freshData();
  storyFirstData.story = {
    ...storyFirstData.story,
    beats: storyFirstData.story.beats.filter((beat) => beat.id === "p1_08_final_prep"),
  };
  const storyFirst = newGame(storyFirstData);
  storyFirst.chapter = 3;
  storyFirst.tick = 18;
  storyFirst.bracket = { region: "won", semi: "won", final: "pending" };
  storyFirst.decisions = { semi: "silent", yuki: "dodge", final: "minato" };
  storyFirst.story = {
    flags: ["物語開始", "ユキの支え"],
    used: [],
    lastFired: {},
    finished: false,
  };
  const storyFirstResult = engine.resolveTick(storyFirstData, CONTENT, storyFirst);
  assert.equal(storyFirstResult.event.type, "story");
  assert.equal(storyFirstResult.event.beatId, "p1_08_final_prep");
  assert.equal(storyFirstResult.event.tick, 18);
  assert.equal(storyFirstResult.state.tick, 19);
  assert.equal(storyFirstResult.state.match, null);
  assert.equal(storyFirstResult.state.bracket.final, "pending");

  const postMatch = newGame(data);
  postMatch.chapter = 1;
  postMatch.tick = 7;
  postMatch.bracket = { region: "won", semi: "pending", final: "pending" };
  postMatch.forceStory = true;
  postMatch.story = {
    flags: ["物語開始", "予選前夜"],
    used: ["p1_01_opening"],
    lastFired: { p1_01_opening: 0 },
    finished: false,
  };
  const postResult = engine.resolveTick(data, CONTENT, postMatch);
  assert.equal(postResult.event.type, "story");
  assert.equal(postResult.event.beatId, "p1_02_morning_prep");
  assert.equal(postResult.state.tick, 8);
  assert.equal(postResult.state.forceStory, false);
});

test("needsMatch は試合予定 tick・ブラケット・決勝フラグで判定する", () => {
  const state = newGame();
  assert.equal(engine.needsMatch(state), null);
  const t5 = clone(state);
  t5.tick = 5;
  assert.equal(engine.needsMatch(t5), null);
  const t6 = clone(state);
  t6.tick = 6;
  assert.equal(engine.needsMatch(t6), "region");
  const regionDone = clone(t6);
  regionDone.bracket.region = "won";
  assert.equal(engine.needsMatch(regionDone), null);
  const t10 = clone(regionDone);
  t10.tick = 10;
  assert.equal(engine.needsMatch(t10), "semi");
  const t9 = clone(regionDone);
  t9.tick = 9;
  assert.equal(engine.needsMatch(t9), null);
  const t17 = clone(t10);
  t17.tick = 17;
  t17.bracket = { region: "won", semi: "won", final: "pending" };
  assert.equal(engine.needsMatch(t17), null);
  const t18 = clone(t17);
  t18.tick = 18;
  assert.equal(engine.needsMatch(t18), null);
  t18.story.flags = ["物語開始", "決勝戦開始"];
  assert.equal(engine.needsMatch(t18), "final");
  const ended = clone(t18);
  ended.ending = { clear: true, outcomeTitle: "x", relationTitle: "y", cardId: "epi_minato", beatId: "p1_13_ending_win" };
  assert.equal(engine.needsMatch(ended), null);
});

test("pumpStory は最初に p1_01 を発火し null では tick を消費しない", () => {
  const data = freshData();
  const state = newGame(data);
  const snapshot = JSON.stringify(state);
  const result = engine.pumpStory(data, state);
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.event.type, "story");
  assert.equal(result.event.beatId, "p1_01_opening");
  assert.equal(result.event.kind, "fixed");
  assert.equal(result.event.title, "ストーリー");
  assert.equal(result.event.place, "部室");
  assert.equal(result.event.tick, 0);
  assert.deepEqual([...result.event.flagsSet].sort(), ["予選前夜", "日常期間"].sort());
  assert.deepEqual(result.event.flagsCleared, []);
  assert.equal(result.state.tick, 1);
  assert.ok(result.state.story.used.includes("p1_01_opening"));
  assert.equal(result.state.story.lastFired.p1_01_opening, 0);
  assert.equal(result.state.feelings["player|sena|affinity"], 52);
  assert.equal(result.state.feelings["player|akagi|affinity"], 51);
  assert.equal(result.state.feelings["player|minato|trust"], 46);
  assert.ok(Array.isArray(result.state.lastEffects));
  assert.equal(result.state.lastEffects.length, result.event.effects.length);
  assert.ok(result.state.log.length >= 1);
  assert.equal(result.state.log[result.state.log.length - 1].tick, 0);

  const emptyData = emptyStoryData(data);
  const synced = syncedEmptyState(1, 5);
  const emptyResult = engine.pumpStory(emptyData, synced);
  assert.equal(emptyResult.event, null);
  assert.equal(emptyResult.state.tick, 5);
  assert.equal(synced.tick, 5);
});

test("pumpStory は1tick1件・種別順・priority降順・ID昇順で発火する", () => {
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
  let state = newGame(data);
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

  const endingData = freshData();
  endingData.story = {
    ...endingData.story,
    beats: [
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "fixed_top", priority: 1000 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "special_mid", kind: "special", priority: 50 }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "ending_low", kind: "ending", priority: 0 }),
    ],
  };
  const first = engine.pumpStory(endingData, newGame(endingData));
  assert.equal(first.event.beatId, "ending_low");
  assert.equal(first.event.kind, "ending");
  assert.equal(first.event.title, "エンディング");
  assert.equal(first.state.story.finished, true);
  assert.equal(first.state.tick, 1);
  const second = engine.pumpStory(endingData, first.state);
  assert.equal(second.event, null);
  assert.equal(second.state.tick, 1);
});

test("pumpStory は once と cooldown 7 の p1_15 を守る", () => {
  const data = freshData();
  const state = newGame(data);
  state.tick = 0;
  state.story = { flags: ["日常期間"], used: [], lastFired: {}, finished: false };
  const first = engine.pumpStory(data, state);
  assert.equal(first.event.beatId, "p1_15_daily_practice");
  assert.equal(first.event.tick, 0);
  assert.equal(first.state.tick, 1);
  assert.equal(first.state.story.lastFired.p1_15_daily_practice, 0);
  assert.ok(first.state.story.used.includes("p1_15_daily_practice"));

  let advanced = first.state;
  for (let i = 0; i < 5; i++) {
    const rested = engine.performAction(data, CONTENT, advanced, { type: "rest" });
    assert.equal(rested.ok, true);
    advanced = rested.state;
  }
  assert.equal(advanced.tick, 6);
  const cooling = engine.pumpStory(data, advanced);
  assert.equal(cooling.event, null);
  assert.equal(cooling.state.tick, 6);
  const restedOnce = engine.performAction(data, CONTENT, cooling.state, { type: "rest" });
  assert.equal(restedOnce.state.tick, 7);
  const second = engine.pumpStory(data, restedOnce.state);
  assert.equal(second.event.beatId, "p1_15_daily_practice");
  assert.equal(second.event.tick, 7);
  assert.equal(second.state.tick, 8);
  assert.equal(second.state.story.lastFired.p1_15_daily_practice, 7);

  const onceData = freshData();
  onceData.story = {
    ...onceData.story,
    beats: [
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "once_beat", once: true }),
      makeConditionBeat({ flags_all: ["物語開始"] }, { id: "repeat_beat", once: false, cooldown: 0 }),
    ],
  };
  const onceStart = newGame(onceData);
  const onceFirst = engine.pumpStory(onceData, onceStart);
  assert.equal(onceFirst.event.beatId, "once_beat");
  const onceSecond = engine.pumpStory(onceData, onceFirst.state);
  assert.equal(onceSecond.event.beatId, "repeat_beat");
  const onceThird = engine.pumpStory(onceData, onceSecond.state);
  assert.equal(onceThird.event.beatId, "repeat_beat");
  assert.equal(onceThird.state.story.used.filter((id) => id === "once_beat").length, 1);
});

test("Beat の flags_any・forbids・未知キーを評価する", () => {
  const anyData = dataWithSingleBeat({ flags_any: ["X", "Y"] });
  const anyOkState = newGame(anyData);
  anyOkState.story.flags.push("Y");
  assert.equal(engine.pumpStory(anyData, anyOkState).event.beatId, "cond_test");
  assert.equal(engine.pumpStory(anyData, newGame(anyData)).event, null);

  const forbidsData = dataWithSingleBeat({ forbids: ["X"] });
  assert.equal(engine.pumpStory(forbidsData, newGame(forbidsData)).event.beatId, "cond_test");
  const forbidsNg = newGame(forbidsData);
  forbidsNg.story.flags.push("X");
  assert.equal(engine.pumpStory(forbidsData, forbidsNg).event, null);

  const unknownData = dataWithSingleBeat({ flags_all: ["物語開始"], unknown_key: true });
  const unknownResult = engine.pumpStory(unknownData, newGame(unknownData));
  assert.equal(unknownResult.event, null);
  assert.equal(unknownResult.state.tick, 0);
});

test("Beat の place_any_of・time_any_of・min_tick を境界含みで評価する", () => {
  const placeOkData = dataWithSingleBeat({ place_any_of: ["部室"] });
  assert.equal(engine.pumpStory(placeOkData, newGame(placeOkData)).event.beatId, "cond_test");
  const placeNgData = dataWithSingleBeat({ place_any_of: ["屋上"] });
  assert.equal(engine.pumpStory(placeNgData, newGame(placeNgData)).event, null);

  const timeOkData = dataWithSingleBeat({ time_any_of: ["午前"] });
  const timeOk = engine.pumpStory(timeOkData, newGame(timeOkData));
  assert.equal(timeOk.event.beatId, "cond_test");
  assert.equal(timeOk.event.tick, 0);
  const timeNgData = dataWithSingleBeat({ time_any_of: ["午後"] });
  assert.equal(engine.pumpStory(timeNgData, newGame(timeNgData)).event, null);
  const atAfternoon = engine.pumpStory(timeNgData, stateAtTick(timeNgData, 1, 1));
  assert.equal(atAfternoon.event.beatId, "cond_test");
  assert.equal(atAfternoon.event.tick, 1);

  const minTickData = dataWithSingleBeat({ min_tick: 5 });
  assert.equal(engine.pumpStory(minTickData, stateAtTick(minTickData, 1, 4)).event, null);
  const atBoundary = engine.pumpStory(minTickData, stateAtTick(minTickData, 1, 5));
  assert.equal(atBoundary.event.beatId, "cond_test");
  assert.equal(atBoundary.event.tick, 5);
  assert.equal(atBoundary.state.tick, 6);
});

test("Beat の all_participants_here は真偽どちらの値も判定する", () => {
  const trueData = dataWithSingleBeat({ all_participants_here: true });
  const together = configSenaMinatoClub();
  const apart = configSenaNotClub();
  assert.equal(engine.pumpStory(trueData, newGame(trueData, together.seed)).event.beatId, "cond_test");
  assert.equal(engine.pumpStory(trueData, newGame(trueData, apart.seed)).event, null);

  const falseData = dataWithSingleBeat({ all_participants_here: false });
  assert.equal(engine.pumpStory(falseData, newGame(falseData, apart.seed)).event.beatId, "cond_test");
  assert.equal(engine.pumpStory(falseData, newGame(falseData, together.seed)).event, null);
});

test("Beat の relationship は min/max 両端を含み a/b トークンを解決する", () => {
  const minData = dataWithSingleBeat({
    relationship: { from: "player", to: "minato", axis: "trust", min: 46 },
  });
  assert.equal(engine.pumpStory(minData, newGame(minData)).event, null);
  const minOk = newGame(minData);
  minOk.feelings["player|minato|trust"] = 46;
  assert.equal(engine.pumpStory(minData, minOk).event.beatId, "cond_test");

  const maxData = dataWithSingleBeat({
    relationship: { from: "player", to: "minato", axis: "trust", max: 45 },
  });
  assert.equal(engine.pumpStory(maxData, newGame(maxData)).event.beatId, "cond_test");
  const maxNg = newGame(maxData);
  maxNg.feelings["player|minato|trust"] = 46;
  assert.equal(engine.pumpStory(maxData, maxNg).event, null);

  const abData = dataWithSingleBeat({
    relationship: { from: "a", to: "b", axis: "affinity", min: 50 },
  });
  assert.equal(engine.pumpStory(abData, newGame(abData)).event.beatId, "cond_test");
  const abNg = newGame(abData);
  abNg.feelings["player|sena|affinity"] = 49;
  assert.equal(engine.pumpStory(abData, abNg).event, null);
});

test("p1_16_rooftop_bonus は屋上・同席・trust46 の条件が揃った時だけ発火する", () => {
  const data = freshData();
  data.story = {
    ...data.story,
    beats: data.story.beats.filter((beat) => beat.id === "p1_16_rooftop_bonus"),
  };
  const roof = configMinatoRoof();
  const notRoof = configMinatoNotRoof();
  const baseRoof = newGame(data, roof.seed);
  baseRoof.locations.player = "屋上";
  baseRoof.story.flags = ["準決勝突破"];
  assert.equal(engine.pumpStory(data, baseRoof).event, null);
  const withTrust = clone(baseRoof);
  withTrust.feelings["player|minato|trust"] = 46;
  const fired = engine.pumpStory(data, withTrust);
  assert.equal(fired.event.beatId, "p1_16_rooftop_bonus");
  assert.equal(fired.event.kind, "special");
  assert.equal(fired.event.title, "特別シーン");
  assert.equal(fired.event.tick, 0);
  assert.equal(fired.state.tick, 1);
  assert.ok(fired.state.story.flags.includes("屋上の約束"));

  const notOnRoof = newGame(data, roof.seed);
  notOnRoof.story.flags = ["準決勝突破"];
  notOnRoof.feelings["player|minato|trust"] = 46;
  assert.equal(engine.pumpStory(data, notOnRoof).event, null);

  const elsewhere = newGame(data, notRoof.seed);
  elsewhere.locations.player = "屋上";
  elsewhere.story.flags = ["準決勝突破"];
  elsewhere.feelings["player|minato|trust"] = 46;
  assert.equal(engine.pumpStory(data, elsewhere).event, null);
});

// --- preserved v1 contract: field talk selection, effects, roles, lines ---

test("実データの talk は条件を満たす候補から決定的に場面を選び effects を適用する", () => {
  const data = freshData();
  const cfg = configSenaSoloClub();
  const state = newGame(data, cfg.seed);
  state.tick = cfg.tick;
  const snapshot = JSON.stringify(state);
  const first = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
  const second = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.deepEqual(first, second);
  assert.equal(first.ok, true);
  const event = first.event;
  const next = first.state;
  assert.equal(next.tick, cfg.tick + 1);
  assert.equal(next.locations.player, "部室");
  assert.equal(next.chapterGoals.talk, 1);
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
  assert.equal(next.pairHistory[key][0].tick, cfg.tick);
  assert.equal(next.pairHistory[key][0].place, "部室");
  assert.equal(typeof next.pairHistory[key][0].summary, "string");
  assert.ok(next.pairHistory[key][0].summary.length > 0);
  assert.equal(next.log.length, 1);
  assert.equal(next.log[0].tick, cfg.tick);
  assert.equal(typeof next.log[0].text, "string");
});

test("低帯域では greeting_warm は選ばれず帯域条件を満たす場面が選ばれる", () => {
  const data = freshData();
  const cfg = configSenaSoloClub();
  const state = newGame(data, cfg.seed);
  state.tick = cfg.tick;
  state.feelings["player|sena|affinity"] = 10;
  state.feelings["sena|player|affinity"] = 10;
  const snapshot = clone(state);
  const result = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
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
  const state = newGame(data, cfg.seed);
  state.tick = cfg.tick;
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.ok, true);
  const event = result.event;
  const next = result.state;
  assert.equal(event.type, "fieldTalk");
  assert.equal(event.sceneId, "greeting_warm");
  assert.deepEqual(event.pair, ["player", "sena"]);
  assert.equal(event.tick, cfg.tick);
  assert.equal(next.tick, cfg.tick + 1);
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
  const lowState = newGame(lowData, cfg.seed);
  lowState.tick = cfg.tick;
  lowState.feelings["player|sena|affinity"] = 1;
  lowState.feelings["sena|player|affinity"] = 0;
  const low = engine.performAction(lowData, CONTENT, lowState, { type: "talk", place: "部室" });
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
  const highState = newGame(highData, cfg.seed);
  highState.tick = cfg.tick;
  highState.feelings["player|sena|trust"] = 98;
  highState.feelings["sena|player|trust"] = 100;
  highState.feelings["player|sena|romance"] = 99;
  highState.feelings["sena|player|romance"] = 30;
  const high = engine.performAction(highData, CONTENT, highState, { type: "talk", place: "部室" });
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

  const repeatState = newGame(highData, cfg.seed);
  repeatState.tick = cfg.tick;
  repeatState.pairFlags["player|sena"] = ["本音を共有"];
  const repeat = engine.performAction(highData, CONTENT, repeatState, { type: "talk", place: "部室" });
  assert.equal(repeat.ok, true);
  assert.equal(repeat.event.sceneId, "serious_talk");
  assert.deepEqual(repeat.state.pairFlags["player|sena"], ["本音を共有"]);
});

test("romance ゲートは minato の effects を 0 にし player↔sena では動く", () => {
  const greetData = dataWithScenes(["greeting_warm"]);
  const minatoCfg = configMinatoSoloClub();
  const minatoState = newGame(greetData, minatoCfg.seed);
  minatoState.tick = minatoCfg.tick;
  const greetMinato = engine.performAction(greetData, CONTENT, minatoState, {
    type: "talk",
    place: "部室",
  });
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
  const awakenMinatoState = newGame(awakenData, minatoCfg.seed);
  awakenMinatoState.tick = minatoCfg.tick;
  const awakenMinato = engine.performAction(awakenData, CONTENT, awakenMinatoState, {
    type: "talk",
    place: "部室",
  });
  assert.equal(awakenMinato.ok, true);
  assert.equal(awakenMinato.event.type, "action");
  assert.equal(awakenMinato.event.noTalk, true);
  assert.equal(awakenMinato.event.sceneId, null);
  assert.equal(awakenMinato.state.tick, minatoCfg.tick);
  assert.deepEqual(awakenMinato.state.feelings, awakenMinatoState.feelings);
  assert.deepEqual(awakenMinato.state.pairHistory, {});

  const senaCfg = configSenaSoloClub();
  const awakenSenaState = newGame(awakenData, senaCfg.seed);
  awakenSenaState.tick = senaCfg.tick;
  const awakenSena = engine.performAction(awakenData, CONTENT, awakenSenaState, {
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
  const state = newGame(data, together.seed);
  state.tick = together.tick;
  state.feelings["player|sena|affinity"] = 77;
  state.feelings["sena|player|affinity"] = 77;
  const beforeMinato = {};
  for (const [key, value] of Object.entries(state.feelings)) {
    if (key.includes("minato")) beforeMinato[key] = value;
  }
  const result = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "ensemble_coach_note");
  assert.deepEqual(result.event.pair, ["player", "sena"]);
  assert.equal(result.event.lines.length, 5);
  assert.deepEqual(result.event.lines.map((line) => line.speaker), [
    "player",
    "minato",
    "sena",
    "minato",
    "player",
  ]);
  for (const line of result.event.lines) assertNoPlaceholderToken(line.text);
  assert.ok(result.event.lines[0].text.includes("橘ミナト"));
  assert.ok(result.event.lines[0].text.includes("瀬名ユキ"));
  assert.ok(result.event.lines[1].text.includes("橘ミナト"));
  assert.ok(result.event.lines[1].text.includes("私"));
  assertEffectsMatch(
    result.event.effects,
    expectedFieldTalkEffects(data, state, data.scenes[0], "player", "sena"),
  );
  assert.ok(result.event.effects.every((rec) => rec.from !== "minato" && rec.to !== "minato"));
  for (const [key, value] of Object.entries(beforeMinato)) {
    assert.equal(result.state.feelings[key], value);
  }
  assert.ok(Array.isArray(result.state.pairHistory["player|sena"]));
  assert.deepEqual(result.event.statChanges, {});
  assert.equal(result.state.tick, together.tick + 1);

  const alone = configSenaSoloClub();
  const aloneState = newGame(data, alone.seed);
  aloneState.tick = alone.tick;
  aloneState.feelings["player|sena|affinity"] = 77;
  aloneState.feelings["sena|player|affinity"] = 77;
  const aloneResult = engine.performAction(data, CONTENT, aloneState, { type: "talk", place: "部室" });
  assert.equal(aloneResult.ok, true);
  assert.equal(aloneResult.event.type, "action");
  assert.equal(aloneResult.event.noTalk, true);
  assert.equal(aloneResult.event.sceneId, null);
  assert.equal(aloneResult.state.tick, alone.tick);
  assert.deepEqual(aloneResult.state.feelings, aloneState.feelings);
  assert.deepEqual(aloneResult.state.pairHistory, {});
});

test("needs_shared_event は pairHistory 無しでは選ばれ有りでは最新 summary を past_event に使う", () => {
  const data = dataWithScenes(["share_secret_witnessed"]);
  const cfg = configSenaSoloClub();
  const noHistoryState = newGame(data, cfg.seed);
  noHistoryState.tick = cfg.tick;
  const noHistory = engine.performAction(data, CONTENT, noHistoryState, {
    type: "talk",
    place: "部室",
  });
  assert.equal(noHistory.ok, true);
  assert.equal(noHistory.event.type, "action");
  assert.equal(noHistory.event.noTalk, true);
  assert.equal(noHistory.event.sceneId, null);
  assert.equal(noHistory.state.tick, cfg.tick);
  assert.deepEqual(noHistory.state.feelings, noHistoryState.feelings);
  assert.deepEqual(noHistory.state.pairHistory, {});

  const withHistoryState = newGame(data, cfg.seed);
  withHistoryState.tick = cfg.tick;
  withHistoryState.pairHistory = {
    "player|sena": [
      { tick: 0, place: "部室", summary: "旧履歴マーカー" },
      { tick: 1, place: "屋上", summary: "最新の共有イベント" },
    ],
  };
  const snapshot = clone(withHistoryState);
  const result = engine.performAction(data, CONTENT, withHistoryState, {
    type: "talk",
    place: "部室",
  });
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "fieldTalk");
  assert.equal(result.event.sceneId, "share_secret_witnessed");
  assert.deepEqual(result.event.pair, ["player", "sena"]);
  for (const line of result.event.lines) assertNoPlaceholderToken(line.text);
  assert.ok(result.event.lines.some((line) => line.text.includes("最新の共有イベント")));
  assert.ok(result.event.lines.every((line) => !line.text.includes("旧履歴マーカー")));
  assertEffectsMatch(
    result.event.effects,
    expectedFieldTalkEffects(data, snapshot, data.scenes[0], "player", "sena"),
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
    const state = newGame(data, cfg.seed);
    state.tick = cfg.tick;
    state.feelings[`player|${npc}|affinity`] = 60;
    state.feelings[`${npc}|player|affinity`] = 60;
    return state;
  };
  const baseState = makeBase();
  const expected = expectedFieldTalkEffects(data, baseState, data.scenes[0], "player", npc);

  const noFlag = engine.performAction(data, CONTENT, makeBase(), { type: "talk", place: "アリーナ控室" });
  assert.equal(noFlag.ok, true);
  assert.equal(noFlag.event.type, "action");
  assert.equal(noFlag.event.noTalk, true);
  assert.equal(noFlag.event.sceneId, null);
  assert.equal(noFlag.state.tick, cfg.tick);
  assert.equal(noFlag.state.locations.player, "部室");
  assert.deepEqual(noFlag.state.feelings, baseState.feelings);

  const storyFlagState = makeBase();
  storyFlagState.story.flags.push("助言済み");
  const storyFlag = engine.performAction(data, CONTENT, storyFlagState, {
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
  assert.equal(storyFlag.state.sceneLastUsed[`${key}|pre_match_vow`], cfg.tick);

  const pairFlagState = makeBase();
  pairFlagState.pairFlags[key] = ["助言済み"];
  const pairFlag = engine.performAction(data, CONTENT, pairFlagState, {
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

  const eveningState = newGame(data, evening.seed);
  eveningState.tick = evening.tick;
  eveningState.feelings[`player|${npc}|affinity`] = 70;
  eveningState.feelings[`${npc}|player|affinity`] = 70;
  eveningState.story.flags.push("誓い");
  const eveningResult = engine.performAction(data, CONTENT, eveningState, {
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
  const nightState = newGame(data, night.seed);
  nightState.tick = night.tick;
  nightState.feelings[`player|${nightNpc}|affinity`] = 70;
  nightState.feelings[`${nightNpc}|player|affinity`] = 70;
  nightState.story.flags.push("誓い");
  const nightResult = engine.performAction(data, CONTENT, nightState, {
    type: "talk",
    place: "アリーナ控室",
  });
  assert.equal(nightResult.ok, true);
  assert.equal(nightResult.event.type, "action");
  assert.equal(nightResult.event.noTalk, true);
  assert.equal(nightResult.event.sceneId, null);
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
  const recentState = newGame(data, cfg.seed);
  recentState.tick = cfg.tick;
  recentState.sceneLastUsed = { "player|sena|greeting_warm": cfg.tick };
  const pickedFresh = engine.performAction(data, CONTENT, recentState, { type: "talk", place: "部室" });
  assert.equal(pickedFresh.ok, true);
  assert.equal(pickedFresh.event.type, "fieldTalk");
  assert.equal(pickedFresh.event.sceneId, "tease");
  assert.equal(pickedFresh.state.sceneLastUsed["player|sena|tease"], cfg.tick);

  const bothRecentState = newGame(data, cfg.seed);
  bothRecentState.tick = cfg.tick;
  bothRecentState.sceneLastUsed = {
    "player|sena|greeting_warm": cfg.tick,
    "player|sena|tease": cfg.tick,
  };
  const first = engine.performAction(data, CONTENT, bothRecentState, { type: "talk", place: "部室" });
  const second = engine.performAction(data, CONTENT, bothRecentState, { type: "talk", place: "部室" });
  assert.deepEqual(first, second);
  assert.equal(first.event.type, "fieldTalk");
  assert.ok(["greeting_warm", "tease"].includes(first.event.sceneId));

  const singleData = dataWithScenes(["greeting_warm"]);
  const singleState = newGame(singleData, cfg.seed);
  singleState.tick = cfg.tick;
  singleState.sceneLastUsed = { "player|sena|greeting_warm": cfg.tick };
  const fallback = engine.performAction(singleData, CONTENT, singleState, { type: "talk", place: "部室" });
  assert.equal(fallback.event.type, "fieldTalk");
  assert.equal(fallback.event.sceneId, "greeting_warm");

  const tick10 = cachedConfig(
    "senaSoloClubAtTick10",
    (locations) => locations.sena === "部室" && locations.minato !== "部室",
    [10],
  );
  const nonFreshState = newGame(data, tick10.seed);
  nonFreshState.tick = tick10.tick;
  nonFreshState.sceneLastUsed = {
    "player|sena|greeting_warm": tick10.tick - 3,
    "player|sena|tease": 0,
  };
  const nonFresh = engine.performAction(data, CONTENT, nonFreshState, { type: "talk", place: "部室" });
  assert.equal(nonFresh.event.type, "fieldTalk");
  assert.equal(nonFresh.event.sceneId, "tease");
  assert.equal(nonFresh.state.sceneLastUsed["player|sena|greeting_warm"], tick10.tick - 3);

  const freshState = newGame(data, tick10.seed);
  freshState.tick = tick10.tick;
  freshState.sceneLastUsed = {
    "player|sena|greeting_warm": tick10.tick - 4,
    "player|sena|tease": tick10.tick,
  };
  const fresh = engine.performAction(data, CONTENT, freshState, { type: "talk", place: "部室" });
  assert.equal(fresh.event.type, "fieldTalk");
  assert.equal(fresh.event.sceneId, "greeting_warm");
  assert.equal(fresh.state.sceneLastUsed["player|sena|greeting_warm"], tick10.tick);
});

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
  const state = newGame(data, cfg.seed);
  state.tick = cfg.tick;
  const snapshot = clone(state);
  const result = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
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
  const mismatchState = newGame(mismatchData, cfg.seed);
  mismatchState.tick = cfg.tick;
  const mismatch = engine.performAction(mismatchData, CONTENT, mismatchState, {
    type: "talk",
    place: "部室",
  });
  assert.equal(mismatch.ok, true);
  assert.equal(mismatch.event.type, "action");
  assert.equal(mismatch.event.noTalk, true);
  assert.equal(mismatch.event.sceneId, null);
  assert.equal(mismatch.state.tick, cfg.tick);
  assert.deepEqual(mismatch.state.feelings, mismatchState.feelings);

  const reverseData = dataWithSyntheticScene({ id: "role_b_reverse", bRole: "選手" });
  const reverse = talkAtConfig(reverseData, cfg, "部室");
  assert.equal(reverse.ok, true);
  assert.equal(reverse.event.type, "fieldTalk");
  assert.equal(reverse.event.sceneId, "role_b_reverse");
  assert.deepEqual(reverse.event.pair, ["sena", "player"]);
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
  assert.equal(speakerCSolo.event.noTalk, true);
  assert.equal(speakerCSolo.event.sceneId, null);
  assert.equal(speakerCSolo.state.tick, solo.tick);

  const tokenCData = dataWithSyntheticScene({
    id: "c_token_no_role",
    lines: [{ speaker: "a", text: "{a}は{c}を呼んだ" }],
  });
  const tokenCSolo = talkAtConfig(tokenCData, solo, "部室");
  assert.equal(tokenCSolo.event.type, "action");
  assert.equal(tokenCSolo.event.sceneId, null);

  const baselineData = dataWithSyntheticScene({ id: "c_baseline" });
  const baseline = talkAtConfig(baselineData, solo, "部室");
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
  const state = newGame(data, cfg.seed);
  state.tick = cfg.tick;
  state.pairHistory = {
    "player|sena": [{ tick: 0, place: "部室", summary: "履歴マーカー" }],
  };
  const snapshot = clone(state);
  const result = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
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
  for (const line of result.event.lines) assertNoPlaceholderToken(line.text);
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
  const state = newGame(data, cfg.seed);
  state.tick = cfg.tick;
  state.feelings["player|sena|affinity"] = 25;
  state.feelings["sena|player|affinity"] = 25;
  const snapshot = clone(state);
  const result = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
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

// --- matches: lifecycle, formula, thresholds, ranks, supports ---

test("startMatch は needsMatch の kind だけで成功しイベントと試合状態を返す", () => {
  const data = freshData();
  const state = makeMatchState("region");
  const snapshot = JSON.stringify(state);
  const started = engine.startMatch(data, CONTENT, state, "region");
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(started.ok, true);
  assert.equal(started.event.type, "match");
  assert.equal(started.event.stage, "start");
  assert.equal(started.event.kind, "region");
  assert.equal(typeof started.event.title, "string");
  assert.ok(Array.isArray(started.event.supports));
  assert.equal(started.state.tick, 6);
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

  const again = engine.startMatch(data, CONTENT, started.state, "region");
  assert.equal(again.ok, false);
  assert.equal(typeof again.error, "string");
  assert.deepEqual(again.state, started.state);

  const wrong = engine.startMatch(data, CONTENT, state, "semi");
  assert.equal(wrong.ok, false);
  assert.deepEqual(wrong.state, state);
  const bogus = engine.startMatch(data, CONTENT, state, "bogus");
  assert.equal(bogus.ok, false);
  assert.deepEqual(bogus.state, state);

  const noFlag = makeMatchState("final", (s) => {
    s.story.flags = ["物語開始"];
  });
  const finalBlocked = engine.startMatch(data, CONTENT, noFlag, "final");
  assert.equal(finalBlocked.ok, false);
  assert.deepEqual(finalBlocked.state, noFlag);
});

test("chooseStrategy と submitTiming は境界を守り失敗時に状態を変えない", () => {
  const data = freshData();
  const started = engine.startMatch(data, CONTENT, makeMatchState("region"), "region");
  for (const strategy of ["attack", "guard", "bond"]) {
    const chosen = engine.chooseStrategy(started.state, strategy);
    assert.equal(chosen.ok, true);
    assert.equal(chosen.state.match.strategy, strategy);
    assert.equal(started.state.match.strategy, null);
  }
  const snapshot = JSON.stringify(started.state);
  assert.equal(engine.chooseStrategy(started.state, "bogus").ok, false);
  assert.equal(JSON.stringify(started.state), snapshot);
  const noMatch = newGame(data);
  const noMatchSnapshot = JSON.stringify(noMatch);
  const noMatchResult = engine.chooseStrategy(noMatch, "attack");
  assert.equal(noMatchResult.ok, false);
  assert.equal(JSON.stringify(noMatch), noMatchSnapshot);
  assert.deepEqual(noMatchResult.state, noMatch);

  const chosen = engine.chooseStrategy(started.state, "attack").state;
  for (const bad of [-1, 101, NaN, Infinity, -Infinity, "50", null, undefined, {}]) {
    const before = JSON.stringify(chosen);
    const rejected = engine.submitTiming(data, chosen, bad);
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
    const submitted = engine.submitTiming(data, chosen, precision);
    assert.equal(submitted.ok, true);
    assert.equal(submitted.roundEvent.type, "match");
    assert.equal(submitted.roundEvent.stage, "round");
    assert.equal(submitted.roundEvent.kind, "region");
    assert.equal(submitted.roundEvent.strategy, "attack");
    assert.equal(submitted.roundEvent.round, 1);
    assert.equal(submitted.roundEvent.score, expected);
    assert.deepEqual(submitted.roundEvent.scores, [expected]);
    assert.equal(submitted.state.match.round, 1);
    assert.deepEqual(submitted.state.match.scores, [expected]);
    assert.equal(submitted.state.tick, 6);
    assert.equal(JSON.stringify(chosen), before);
  }
  const completed = engine.submitTiming(data, chosen, 50).state;
  const extra = engine.submitTiming(data, completed, 50);
  assert.equal(extra.ok, false);
  assert.equal(extra.roundEvent, null);
  assert.equal(typeof extra.error, "string");
  assert.deepEqual(extra.state, completed);
});

test("finishMatch は地区予選の結果・状態・ログ・forceStory を更新し入力を壊さない", () => {
  const data = freshData();
  const state = makeMatchState("region");
  const started = engine.startMatch(data, CONTENT, state, "region");
  const chosen = engine.chooseStrategy(started.state, "attack").state;
  const submitted = engine.submitTiming(data, chosen, 80).state;
  const snapshot = JSON.stringify(submitted);
  const finished = engine.finishMatch(data, CONTENT, submitted);
  assert.equal(JSON.stringify(submitted), snapshot);
  assert.equal(finished.ok, true);
  assert.equal(finished.error, undefined);
  assert.equal(finished.event.type, "match");
  assert.equal(finished.event.stage, "result");
  assert.equal(finished.event.kind, "region");
  assert.equal(finished.event.strategy, "attack");
  assert.deepEqual(finished.event.scores, [80]);
  assert.equal(finished.event.power, 56);
  assert.equal(finished.event.threshold, 40);
  assert.equal(finished.event.rank, null);
  assert.equal(finished.event.won, true);
  assert.deepEqual(finished.event.supports, []);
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
  assert.deepEqual(finished.state.locations, locationsAt(1, 7));
  assert.equal(finished.state.matchCount, 1);
  assert.equal(finished.state.forceStory, true);
  assert.deepEqual(finished.state.bracket, { region: "won", semi: "pending", final: "pending" });
  assert.deepEqual(finished.state.supportUsed, []);
  const finishedSnapshot = JSON.stringify(finished.state);
  const again = engine.finishMatch(data, CONTENT, finished.state);
  assert.equal(again.ok, false);
  assert.equal(typeof again.error, "string");
  assert.deepEqual(again.state, finished.state);
  assert.equal(JSON.stringify(finished.state), finishedSnapshot);
  assert.equal(finished.state.log.length, 1);
  assert.equal(finished.state.log[0].tick, 6);
  assert.equal(typeof finished.state.log[0].type, "string");
  assert.equal(typeof finished.state.log[0].text, "string");
  assert.ok(finished.state.log[0].text.length > 0);
});

test("power 式は作戦補正・絆×1.5・体力境界・avgBond の向きを守る", () => {
  const data = freshData();
  const baseState = (strategy, stamina = 20) =>
    makeMatchState("region", (s) => {
      s.stats = { skill: 50, stamina, funds: 0, gearLv: 2 };
      for (const id of NPC_IDS) {
        s.feelings[`player|${id}|affinity`] = 50;
        s.feelings[`player|${id}|trust`] = 50;
      }
    });
  const attack = runMatch(data, baseState("attack"), "region", "attack", [100]);
  assert.deepEqual(attack.result, {
    power: 86,
    threshold: 40,
    rank: null,
    won: true,
    supports: [],
    avgTiming: 100,
    avgBond: 50,
  });
  const guard = runMatch(data, baseState("guard"), "region", "guard", [100]);
  assert.equal(guard.result.power, 78);
  const bond = runMatch(data, baseState("bond"), "region", "bond", [100]);
  assert.equal(bond.result.power, 91);
  assert.equal(bond.result.avgBond, 50);
  assert.equal(bond.result.avgTiming, 100);
  const lowStamina = runMatch(data, baseState("attack", 19), "region", "attack", [100]);
  assert.equal(lowStamina.result.power, 76);

  const custom = makeMatchState("region", (s) => {
    s.stats = { skill: 33, stamina: 19, funds: 0, gearLv: 2 };
    s.feelings["player|minato|affinity"] = 40;
    s.feelings["player|minato|trust"] = 50;
    s.feelings["player|sena|affinity"] = 50;
    s.feelings["player|sena|trust"] = 50;
    s.feelings["player|akagi|affinity"] = 60;
    s.feelings["player|akagi|trust"] = 40;
    s.feelings["player|kurogane_jr|affinity"] = 70;
    s.feelings["player|kurogane_jr|trust"] = 30;
    for (const id of NPC_IDS) {
      s.feelings[`${id}|player|affinity`] = 0;
      s.feelings[`${id}|player|trust`] = 100;
    }
  });
  const customResult = runMatch(data, custom, "region", "attack", [20]);
  assert.deepEqual(customResult.result, {
    power: 43,
    threshold: 40,
    rank: null,
    won: true,
    supports: [],
    avgTiming: 20,
    avgBond: 48.75,
  });
  assert.deepEqual(customResult.state.bracket, { region: "won", semi: "pending", final: "pending" });
});

test("しきい値 40/55/60 の境界と地区・準決勝の進行保証・決勝の勝敗フラグを守る", () => {
  const data = freshData();
  const thresholdState = (kind, skill, stamina, feelings) =>
    makeMatchState(kind, (s) => {
      s.stats = { skill, stamina, funds: 0, gearLv: 0 };
      setZeroBond(s);
      if (feelings) feelings(s);
    });

  const regionBelow = runMatch(data, thresholdState("region", 98, 19), "region", "guard", [0]);
  assert.equal(regionBelow.result.power, 39);
  assert.equal(regionBelow.result.threshold, 40);
  assert.equal(regionBelow.result.rank, null);
  assert.equal(regionBelow.result.won, false);
  assert.equal(regionBelow.state.bracket.region, "won");
  const regionAt = runMatch(data, thresholdState("region", 100, 19), "region", "guard", [0]);
  assert.equal(regionAt.result.power, 40);
  assert.equal(regionAt.result.won, true);
  assert.equal(regionAt.state.bracket.region, "won");

  const semiBase = (skill) =>
    makeMatchState("semi", (s) => {
      s.stats = { skill, stamina: 20, funds: 0, gearLv: 0 };
      setZeroBond(s);
    });
  const semiBelow = runMatch(data, semiBase(98), "semi", "bond", [0, 0]);
  assert.equal(semiBelow.result.power, 54);
  assert.equal(semiBelow.result.threshold, 55);
  assert.equal(semiBelow.result.rank, "B");
  assert.equal(semiBelow.result.won, false);
  assert.equal(semiBelow.state.bracket.semi, "won");
  const semiAt = runMatch(data, semiBase(100), "semi", "bond", [0, 0]);
  assert.equal(semiAt.result.power, 55);
  assert.equal(semiAt.result.won, true);
  assert.equal(semiAt.state.bracket.semi, "won");

  const finalBase = (avg) =>
    makeMatchState("final", (s) => {
      s.stats = { skill: 100, stamina: 20, funds: 0, gearLv: 0 };
      setZeroBond(s);
      for (const id of NPC_IDS) {
        s.feelings[`player|${id}|affinity`] = avg;
        s.feelings[`player|${id}|trust`] = avg;
      }
    });
  const finalBelow = runMatch(data, finalBase(9), "final", "bond", [0, 0, 0]);
  assert.equal(finalBelow.result.power, 59);
  assert.equal(finalBelow.result.threshold, 60);
  assert.equal(finalBelow.result.won, false);
  assert.deepEqual(finalBelow.state.bracket, { region: "won", semi: "won", final: "lost" });
  assert.equal(finalBelow.state.story.flags.includes("決勝勝利"), false);
  const finalAt = runMatch(data, finalBase(10), "final", "bond", [0, 0, 0]);
  assert.equal(finalAt.result.power, 60);
  assert.equal(finalAt.result.won, true);
  assert.equal(finalAt.state.bracket.final, "won");
  assert.equal(finalAt.state.story.flags.includes("決勝勝利"), true);
});

test("rank は差 +15/+5 境界で決まり準決勝の赤城補正が S/A/B で変わる", () => {
  const data = freshData();
  const semiState = () =>
    makeMatchState("semi", (s) => {
      s.stats = { skill: 100, stamina: 20, funds: 0, gearLv: 0 };
      setZeroBond(s);
    });
  const cases = [
    [[0, 0], 55, "B", 0, 1],
    [[12, 12], 59, "B", 0, 1],
    [[16, 17], 60, "A", 1, 2],
    [[46, 47], 69, "A", 1, 2],
    [[50, 50], 70, "S", 2, 3],
  ];
  for (const [scores, power, rank, agakiAffinity, agakiTrust] of cases) {
    const result = runMatch(data, semiState(), "semi", "bond", scores);
    assert.equal(result.result.power, power);
    assert.equal(result.result.threshold, 55);
    assert.equal(result.result.rank, rank);
    assert.equal(result.state.feelings["player|akagi|affinity"], agakiAffinity);
    assert.equal(result.state.feelings["player|akagi|trust"], agakiTrust);
    assert.equal(result.state.bracket.semi, "won");
  }
  const lowSemi = runMatch(
    data,
    makeMatchState("semi", (s) => {
      s.stats = { skill: 0, stamina: 19, funds: 0, gearLv: 0 };
      setZeroBond(s);
    }),
    "semi",
    "guard",
    [0, 0],
  );
  assert.equal(lowSemi.result.won, false);
  assert.equal(lowSemi.result.rank, "B");
  assert.equal(lowSemi.state.bracket.semi, "won");

  const finalState = (strategy, scores) =>
    runMatch(
      data,
      makeMatchState("final", (s) => {
        s.stats = { skill: 100, stamina: 20, funds: 0, gearLv: 0 };
        setZeroBond(s);
      }),
      "final",
      strategy,
      scores,
    );
  assert.equal(finalState("bond", [0, 0, 0]).result.rank, "B");
  assert.equal(finalState("bond", [50, 50, 50]).result.rank, "A");
  assert.equal(finalState("bond", [100, 100, 100]).result.rank, "S");
});

test("サポートは player→相手 の軸値 54/55 境界で発動し 54 では内訳に出ない", () => {
  const data = freshData();
  const finalWith = (value) =>
    makeMatchState("final", (s) => {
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
  const at54 = runMatch(data, finalWith(54), "final", "guard", [10, 20, 30]);
  assert.deepEqual(at54.result, {
    power: 24,
    threshold: 60,
    rank: "B",
    won: false,
    supports: [],
    avgTiming: 20,
    avgBond: 27,
  });
  assert.deepEqual(at54.started.event.supports, []);
  assert.deepEqual(at54.started.state.match.support, []);
  assert.deepEqual(at54.state.supportUsed, []);

  const at55 = runMatch(data, finalWith(55), "final", "guard", [10, 20, 30]);
  assert.equal(at55.result.power, 39);
  assert.equal(at55.result.threshold, 60);
  assert.equal(at55.result.rank, "B");
  assert.equal(at55.result.won, false);
  assert.equal(at55.result.avgTiming, 50);
  assert.equal(at55.result.avgBond, 27.5);
  const ids = ["minato_command", "sena_heal", "akagi_spirit", "kurogane_analyze"];
  assert.deepEqual([...at55.result.supports.map((s) => s.id)].sort(), [...ids].sort());
  assert.deepEqual([...at55.started.event.supports].sort(), [...ids].sort());
  assert.deepEqual([...at55.started.state.match.support].sort(), [...ids].sort());
  assert.deepEqual([...at55.state.supportUsed].sort(), [...ids].sort());
  for (const support of at55.result.supports) {
    assert.equal(typeof support.name, "string");
    assert.ok(support.name.length > 0);
    assert.equal(typeof support.detail, "string");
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
  const wrong = runMatch(data, wrongAxes, "final", "guard", [10, 20, 30]);
  assert.deepEqual(wrong.result.supports, []);
  assert.deepEqual(wrong.state.supportUsed, []);
});

test("各サポート効果（采配・手当て・気合は決勝のみ・解析）が内訳と結果に一致する", () => {
  const data = freshData();
  const finalState = (mutate) =>
    makeMatchState("final", (s) => {
      s.stats = { skill: 20, stamina: 80, funds: 0, gearLv: 0 };
      setZeroBond(s);
      mutate(s);
    });

  const minatoState = finalState((s) => {
    s.feelings["player|minato|trust"] = 55;
  });
  const minato = runMatch(data, minatoState, "final", "guard", [10, 40, 60]);
  assert.deepEqual(minato.result.supports.map((s) => s.id), ["minato_command"]);
  assert.ok(Math.abs(minato.result.avgTiming - 160 / 3) < 1e-9);
  assert.equal(minato.result.power, 28);
  assert.deepEqual(minato.state.supportUsed, ["minato_command"]);
  assert.ok(minato.result.supports[0].detail.includes("50"));

  const senaState = finalState((s) => {
    s.feelings["player|sena|affinity"] = 55;
  });
  const sena = runMatch(data, senaState, "final", "guard", [10, 80, 100]);
  assert.deepEqual(sena.result.supports.map((s) => s.id), ["sena_heal"]);
  assert.equal(sena.result.avgTiming, 81);
  assert.equal(sena.result.power, 36);
  assert.deepEqual(sena.state.supportUsed, ["sena_heal"]);
  assert.ok(sena.result.supports[0].detail.includes("平均"));
  const senaLow = runMatch(data, senaState, "final", "guard", [10, 20, 30]);
  assert.ok(Math.abs(senaLow.result.avgTiming - 70 / 3) < 1e-9);

  const akagiState = (kind) =>
    makeMatchState(kind, (s) => {
      s.stats = { skill: 20, stamina: 80, funds: 0, gearLv: 0 };
      setZeroBond(s);
      s.feelings["player|akagi|affinity"] = 55;
    });
  const akagiFinal = runMatch(data, akagiState("final"), "final", "guard", [50, 50, 50]);
  assert.deepEqual(akagiFinal.result.supports.map((s) => s.id), ["akagi_spirit"]);
  assert.equal(akagiFinal.result.avgTiming, 50);
  assert.equal(akagiFinal.result.power, 33);
  assert.deepEqual(akagiFinal.state.supportUsed, ["akagi_spirit"]);
  assert.ok(akagiFinal.result.supports[0].detail.includes("6"));

  const akagiRegion = runMatch(data, akagiState("region"), "region", "guard", [50]);
  assert.equal(akagiRegion.result.power, 27);
  assert.deepEqual(akagiRegion.result.supports, []);
  assert.deepEqual(akagiRegion.state.supportUsed, []);
  assert.deepEqual(akagiRegion.started.event.supports, []);
  const akagiSemi = runMatch(data, akagiState("semi"), "semi", "guard", [50, 50]);
  assert.equal(akagiSemi.result.power, 27);
  assert.deepEqual(akagiSemi.result.supports, []);
  assert.deepEqual(akagiSemi.state.supportUsed, []);

  const kurogane = runMatch(
    data,
    finalState((s) => {
      s.feelings["player|kurogane_jr|trust"] = 55;
    }),
    "final",
    "guard",
    [50, 50, 50],
  );
  assert.deepEqual(kurogane.result.supports.map((s) => s.id), ["kurogane_analyze"]);
  assert.equal(kurogane.result.power, 27);
  assert.deepEqual(kurogane.state.supportUsed, ["kurogane_analyze"]);
  assert.ok(kurogane.result.supports[0].detail.includes("10"));
});

test("決断 final の選択は決勝 power に +FINAL_WORDS_BONUS を加える", () => {
  const data = freshData();
  const base = (finalChoice) =>
    makeMatchState("final", (s) => {
      s.stats = { skill: 50, stamina: 20, funds: 0, gearLv: 0 };
      setZeroBond(s);
      s.decisions.final = finalChoice;
    });
  const noChoice = runMatch(data, base(null), "final", "attack", [80, 80, 80]);
  const chosen = runMatch(data, base("minato"), "final", "attack", [80, 80, 80]);
  assert.equal(noChoice.result.power, 57);
  assert.equal(chosen.result.power, 60);
  assert.equal(chosen.result.power - noChoice.result.power, engine.RULES.FINAL_WORDS_BONUS);
});

// --- decisions ---

test("resolveTick は semi/yuki/final の決断を tick 非消費で再提示する", () => {
  const data = freshData();
  const semi = newGame(data);
  semi.chapter = 2;
  semi.tick = 10;
  semi.bracket = { region: "won", semi: "pending", final: "pending" };
  semi.decisions = { semi: null, yuki: null, final: null };
  const semiResult = engine.resolveTick(data, CONTENT, semi);
  assert.equal(semiResult.event.type, "decision");
  assert.equal(semiResult.event.decisionId, "semi");
  assert.equal(semiResult.event.title, CONTENT.decisions.semi.title);
  assert.equal(semiResult.event.prompt, CONTENT.decisions.semi.prompt);
  assert.deepEqual(
    semiResult.event.options,
    Object.entries(CONTENT.decisions.semi.options).map(([id, option]) => ({
      id,
      label: option.label,
    })),
  );
  assert.equal(semiResult.state.tick, 10);
  assert.equal(semiResult.state.decisions.semi, null);
  const semiAgain = engine.resolveTick(data, CONTENT, semiResult.state);
  assert.equal(semiAgain.event.type, "decision");
  assert.equal(semiAgain.event.decisionId, "semi");
  assert.equal(semiAgain.state.tick, 10);
  const semiChosen = engine.chooseDecision(data, CONTENT, semiResult.state, "semi", "silent");
  assert.equal(semiChosen.ok, true);
  const semiNext = engine.resolveTick(data, CONTENT, semiChosen.state);
  assert.equal(semiNext.event.type, "match");
  assert.equal(semiNext.event.stage, "start");
  assert.equal(semiNext.event.kind, "semi");
  assert.equal(semiNext.state.tick, 10);

  const yuki = newGame(data);
  yuki.chapter = 2;
  yuki.tick = 15;
  yuki.bracket = { region: "won", semi: "won", final: "pending" };
  yuki.decisions = { semi: "silent", yuki: null, final: null };
  const yukiResult = engine.resolveTick(data, CONTENT, yuki);
  assert.equal(yukiResult.event.type, "decision");
  assert.equal(yukiResult.event.decisionId, "yuki");
  assert.equal(yukiResult.event.title, CONTENT.decisions.yuki.title);
  assert.equal(yukiResult.event.prompt, CONTENT.decisions.yuki.prompt);
  assert.deepEqual(
    yukiResult.event.options,
    Object.entries(CONTENT.decisions.yuki.options).map(([id, option]) => ({
      id,
      label: option.label,
    })),
  );
  assert.equal(yukiResult.state.tick, 15);
  const yukiAgain = engine.resolveTick(data, CONTENT, yukiResult.state);
  assert.equal(yukiAgain.event.type, "decision");
  assert.equal(yukiAgain.event.decisionId, "yuki");
  assert.equal(yukiAgain.state.tick, 15);

  const finalState = newGame(data);
  finalState.chapter = 3;
  finalState.tick = 18;
  finalState.bracket = { region: "won", semi: "won", final: "pending" };
  finalState.decisions = { semi: "silent", yuki: "dodge", final: null };
  finalState.story.flags = ["物語開始", "決勝戦開始"];
  const finalResult = engine.resolveTick(data, CONTENT, finalState);
  assert.equal(finalResult.event.type, "decision");
  assert.equal(finalResult.event.decisionId, "final");
  assert.equal(finalResult.event.title, CONTENT.decisions.final.title);
  assert.equal(finalResult.event.prompt, CONTENT.decisions.final.prompt);
  assert.deepEqual(
    finalResult.event.options,
    Object.entries(CONTENT.decisions.final.options).map(([id, option]) => ({
      id,
      label: option.label,
    })),
  );
  assert.equal(finalResult.state.tick, 18);
  const finalAgain = engine.resolveTick(data, CONTENT, finalResult.state);
  assert.equal(finalAgain.event.type, "decision");
  assert.equal(finalAgain.event.decisionId, "final");
  assert.equal(finalAgain.state.tick, 18);
  const finalChosen = engine.chooseDecision(data, CONTENT, finalResult.state, "final", "yuki");
  assert.equal(finalChosen.ok, true);
  const finalNext = engine.resolveTick(data, CONTENT, finalChosen.state);
  assert.equal(finalNext.event.type, "match");
  assert.equal(finalNext.event.stage, "start");
  assert.equal(finalNext.event.kind, "final");
  assert.equal(finalNext.state.tick, 18);
});

test("chooseDecision の semi は選択肢ごとの効果を1回だけ適用する", () => {
  const data = freshData();
  const makeSemiState = () => {
    const state = newGame(data);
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
    const result = engine.chooseDecision(data, CONTENT, state, "semi", option);
    assert.equal(JSON.stringify(state), snapshot);
    assert.equal(result.ok, true);
    assert.equal(result.event.type, "decision");
    assert.equal(result.event.decisionId, "semi");
    assert.equal(result.event.optionId, option);
    assert.equal(result.event.title, CONTENT.decisions.semi.title);
    assert.ok(Array.isArray(result.event.lines) && result.event.lines.length > 0);
    assert.ok(Array.isArray(result.event.effects) && result.event.effects.length > 0);
    assert.equal(result.state.decisions.semi, option);
    for (const [key, value] of Object.entries(expectedFeelings)) {
      assert.equal(result.state.feelings[key], value);
    }
  }
  const original = makeSemiState();
  const chosen = engine.chooseDecision(data, CONTENT, original, "semi", "cheer").state;
  const chosenSnapshot = JSON.stringify(chosen);
  const again = engine.chooseDecision(data, CONTENT, chosen, "semi", "provoke");
  assert.equal(again.ok, false);
  assert.equal(typeof again.error, "string");
  assert.equal(JSON.stringify(chosen), chosenSnapshot);
  assert.deepEqual(again.state, chosen);
  const badOption = engine.chooseDecision(data, CONTENT, original, "semi", "bogus");
  assert.equal(badOption.ok, false);
  assert.deepEqual(badOption.state, original);
  const badId = engine.chooseDecision(data, CONTENT, original, "bogus", "cheer");
  assert.equal(badId.ok, false);
  assert.deepEqual(badId.state, original);
});

test("chooseDecision の yuki は本音フラグと数値効果を適用し clamp する", () => {
  const data = freshData();
  const makeYukiState = () => {
    const state = newGame(data);
    state.chapter = 2;
    state.tick = 15;
    state.decisions = { semi: "silent", yuki: null, final: null };
    return state;
  };
  const honestState = makeYukiState();
  const snapshot = JSON.stringify(honestState);
  const honest = engine.chooseDecision(data, CONTENT, honestState, "yuki", "honest");
  assert.equal(JSON.stringify(honestState), snapshot);
  assert.equal(honest.ok, true);
  assert.equal(honest.event.type, "decision");
  assert.equal(honest.event.decisionId, "yuki");
  assert.equal(honest.event.optionId, "honest");
  assert.equal(honest.state.decisions.yuki, "honest");
  assert.equal(honest.state.feelings["player|sena|affinity"], 54);
  assert.equal(honest.state.feelings["player|sena|trust"], 45);
  assert.equal(honest.state.feelings["player|sena|romance"], 33);
  assert.ok(honest.state.story.flags.includes("ユキに本音"));
  assert.equal(honest.state.story.flags.filter((flag) => flag === "ユキに本音").length, 1);
  assert.ok(Array.isArray(honest.event.lines) && honest.event.lines.length > 0);
  assert.ok(Array.isArray(honest.event.effects) && honest.event.effects.length === 2);

  const dodge = engine.chooseDecision(data, CONTENT, makeYukiState(), "yuki", "dodge");
  assert.equal(dodge.ok, true);
  assert.equal(dodge.event.optionId, "dodge");
  assert.equal(dodge.state.decisions.yuki, "dodge");
  assert.equal(dodge.state.feelings["player|sena|affinity"], 48);
  assert.equal(dodge.state.feelings["player|sena|trust"], 45);
  assert.equal(dodge.state.feelings["player|sena|romance"], 30);
  assert.equal(dodge.state.story.flags.includes("ユキに本音"), false);

  const clampState = makeYukiState();
  clampState.feelings["player|sena|affinity"] = 1;
  const clamped = engine.chooseDecision(data, CONTENT, clampState, "yuki", "dodge");
  assert.equal(clamped.ok, true);
  assert.equal(clamped.state.feelings["player|sena|affinity"], 0);
  assert.equal(clamped.event.effects[0].before, 1);
  assert.equal(clamped.event.effects[0].after, 0);

  const again = engine.chooseDecision(data, CONTENT, honest.state, "yuki", "dodge");
  assert.equal(again.ok, false);
  assert.deepEqual(again.state, honest.state);
});

test("chooseDecision の final は全選択肢を受け付け数値効果なしで決断だけを記録する", () => {
  const data = freshData();
  for (const option of ["minato", "yuki", "akagi", "kurogane"]) {
    const state = newGame(data);
    state.chapter = 3;
    state.tick = 18;
    state.decisions = { semi: "silent", yuki: "dodge", final: null };
    const snapshot = JSON.stringify(state);
    const result = engine.chooseDecision(data, CONTENT, state, "final", option);
    assert.equal(JSON.stringify(state), snapshot);
    assert.equal(result.ok, true);
    assert.equal(result.event.type, "decision");
    assert.equal(result.event.decisionId, "final");
    assert.equal(result.event.optionId, option);
    assert.equal(result.event.title, CONTENT.decisions.final.title);
    assert.deepEqual(result.event.effects, []);
    assert.ok(Array.isArray(result.event.lines) && result.event.lines.length > 0);
    assert.equal(result.state.decisions.final, option);
    assert.deepEqual(result.state.feelings, state.feelings);
  }
  const state = newGame(data);
  state.decisions = { semi: "silent", yuki: "dodge", final: null };
  const chosen = engine.chooseDecision(data, CONTENT, state, "final", "minato").state;
  const again = engine.chooseDecision(data, CONTENT, chosen, "final", "yuki");
  assert.equal(again.ok, false);
  assert.deepEqual(again.state, chosen);
  const bad = engine.chooseDecision(data, CONTENT, state, "final", "bogus");
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.state, state);
});

// --- endings, cards, collection, tick 24 force finish ---

function endingStateFrom(mutate) {
  const result = fallbackEnding((state) => {
    setBasePlayerFeelings(state);
    if (mutate) mutate(state);
  });
  return { state: result.state, event: result.event, ending: result.state.ending };
}

test("関係スコアはカード ID・同点規則・final +20・全員初期値なしを守る", () => {
  const data = freshData();
  const initialInfo = engine.getEndingInfo(data, CONTENT, newGame(data), null);
  assert.deepEqual(initialInfo, {
    ended: false,
    clear: null,
    rank: "",
    tagline: "",
    card: null,
    title: "",
  });

  const none = endingStateFrom(null);
  assert.equal(none.state.tick, 24);
  assert.equal(none.state.story.finished, false);
  assert.deepEqual(none.ending, {
    clear: false,
    outcomeTitle: CONTENT.titles.lose,
    relationTitle: CONTENT.titles.relation.epi_none,
    cardId: "epi_none",
    beatId: null,
  });
  assert.equal(none.event.type, "ending");
  assert.equal(none.event.clear, false);
  assert.equal(none.event.rank, CONTENT.titles.lose);
  assert.equal(none.event.card, "epi_none");
  assert.equal(none.event.title, `${CONTENT.titles.lose}・${CONTENT.titles.relation.epi_none}`);

  const max129 = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 54;
  });
  assert.equal(max129.ending.cardId, "epi_none");
  const max130 = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 55;
  });
  assert.equal(max130.ending.cardId, "epi_minato");

  const minato = endingStateFrom((s) => {
    s.feelings["player|minato|trust"] = 50;
  });
  assert.equal(minato.ending.cardId, "epi_minato");
  assert.equal(minato.ending.relationTitle, CONTENT.titles.relation.epi_minato);
  assert.equal(minato.event.title, `${CONTENT.titles.lose}・${CONTENT.titles.relation.epi_minato}`);
  const info = engine.getEndingInfo(data, CONTENT, minato.state, null);
  assert.equal(info.ended, true);
  assert.equal(info.clear, false);
  assert.equal(info.rank, CONTENT.titles.lose);
  assert.equal(info.card, "epi_minato");
  assert.equal(info.title, `${CONTENT.titles.lose}・${CONTENT.titles.relation.epi_minato}`);
  const epilogueText = CONTENT.epilogues.epi_minato.text;
  assert.equal(typeof info.tagline, "string");
  assert.ok(info.tagline.length > 0);
  assert.ok(info.tagline.endsWith("…"));
  assert.ok(epilogueText.startsWith(info.tagline.slice(0, -1)));

  const sena = endingStateFrom((s) => {
    s.feelings["player|sena|affinity"] = 60;
  });
  assert.equal(sena.ending.cardId, "epi_sena");
  const akagi = endingStateFrom((s) => {
    s.feelings["player|akagi|affinity"] = 60;
  });
  assert.equal(akagi.ending.cardId, "epi_akagi");
  const kurogane = endingStateFrom((s) => {
    s.feelings["player|kurogane_jr|affinity"] = 60;
  });
  assert.equal(kurogane.ending.cardId, "epi_kurogane");

  const romance = endingStateFrom((s) => {
    s.feelings["player|sena|affinity"] = 55;
    s.feelings["player|sena|romance"] = 40;
    s.story.flags.push("ユキに本音");
  });
  assert.equal(romance.ending.cardId, "epi_sena_romance");
  assert.equal(romance.ending.relationTitle, CONTENT.titles.relation.epi_sena_romance);
  const romanceNoFlag = endingStateFrom((s) => {
    s.feelings["player|sena|affinity"] = 55;
    s.feelings["player|sena|romance"] = 40;
  });
  assert.equal(romanceNoFlag.ending.cardId, "epi_sena");
  const romanceLow = endingStateFrom((s) => {
    s.feelings["player|sena|affinity"] = 55;
    s.feelings["player|sena|romance"] = 39;
    s.story.flags.push("ユキに本音");
  });
  assert.equal(romanceLow.ending.cardId, "epi_sena");

  const tieTrustSena = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 60;
    s.feelings["player|minato|trust"] = 40;
    s.feelings["player|minato|romance"] = 30;
    s.feelings["player|sena|affinity"] = 55;
    s.feelings["player|sena|trust"] = 45;
    s.feelings["player|sena|romance"] = 30;
  });
  assert.equal(tieTrustSena.ending.cardId, "epi_sena");
  const tieTrustMinato = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 55;
    s.feelings["player|minato|trust"] = 45;
    s.feelings["player|minato|romance"] = 30;
    s.feelings["player|sena|affinity"] = 60;
    s.feelings["player|sena|trust"] = 40;
    s.feelings["player|sena|romance"] = 30;
  });
  assert.equal(tieTrustMinato.ending.cardId, "epi_minato");
  const tieOrder = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 60;
    s.feelings["player|minato|trust"] = 40;
    s.feelings["player|minato|romance"] = 30;
    s.feelings["player|akagi|affinity"] = 60;
    s.feelings["player|akagi|trust"] = 40;
    s.feelings["player|akagi|romance"] = 30;
  });
  assert.equal(tieOrder.ending.cardId, "epi_minato");

  const override = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 60;
    s.feelings["player|minato|trust"] = 40;
    s.feelings["player|minato|romance"] = 30;
    s.feelings["player|akagi|affinity"] = 60;
    s.feelings["player|akagi|trust"] = 45;
    s.feelings["player|akagi|romance"] = 30;
    s.decisions.final = "minato";
  });
  assert.equal(override.ending.cardId, "epi_minato");
  const noChoice = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 60;
    s.feelings["player|minato|trust"] = 40;
    s.feelings["player|minato|romance"] = 30;
    s.feelings["player|akagi|affinity"] = 60;
    s.feelings["player|akagi|trust"] = 45;
    s.feelings["player|akagi|romance"] = 30;
  });
  assert.equal(noChoice.ending.cardId, "epi_akagi");
  const bonusTie = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 60;
    s.feelings["player|minato|trust"] = 40;
    s.feelings["player|minato|romance"] = 30;
    s.feelings["player|akagi|affinity"] = 60;
    s.feelings["player|akagi|trust"] = 45;
    s.feelings["player|akagi|romance"] = 45;
    s.decisions.final = "minato";
  });
  assert.equal(bonusTie.ending.cardId, "epi_akagi");
});

test("E10/E11: なし判定は最大130未満・軸別初期値比較・+20 で相殺を誤判定しない", () => {
  const allInitialWithFinal = endingStateFrom((s) => {
    s.decisions.final = "minato";
  });
  assert.equal(allInitialWithFinal.ending.cardId, "epi_none");

  const offsetNoFinal = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 55;
    s.feelings["player|minato|trust"] = 40;
  });
  assert.equal(offsetNoFinal.ending.cardId, "epi_none");

  const offsetWithFinal = endingStateFrom((s) => {
    s.feelings["player|minato|affinity"] = 55;
    s.feelings["player|minato|trust"] = 40;
    s.decisions.final = "minato";
  });
  assert.equal(offsetWithFinal.ending.cardId, "epi_minato");
  assert.equal(offsetWithFinal.ending.relationTitle, CONTENT.titles.relation.epi_minato);

  const romance40 = endingStateFrom((s) => {
    s.feelings["player|sena|affinity"] = 60;
    s.feelings["player|sena|romance"] = 40;
    s.story.flags.push("ユキに本音");
  });
  assert.equal(romance40.ending.cardId, "epi_sena_romance");
  const romance39 = endingStateFrom((s) => {
    s.feelings["player|sena|affinity"] = 60;
    s.feelings["player|sena|romance"] = 39;
    s.story.flags.push("ユキに本音");
  });
  assert.equal(romance39.ending.cardId, "epi_sena");
});

test("epilogueFor はコレクション済みカードに隠し台詞を1行追加する", () => {
  const data = freshData();
  const { state, ending } = endingStateFrom((s) => {
    s.feelings["player|sena|affinity"] = 60;
  });
  assert.equal(ending.cardId, "epi_sena");
  const card = engine.epilogueFor(data, CONTENT, state, null);
  const source = CONTENT.epilogues.epi_sena;
  assert.deepEqual(card, { id: "epi_sena", title: source.title, text: source.text });
  const collection = {
    cards: ["epi_sena"],
    titles: [`${CONTENT.titles.lose}・${CONTENT.titles.relation.epi_sena}`],
    clears: 1,
  };
  const snapshot = JSON.stringify(collection);
  const secondCard = engine.epilogueFor(data, CONTENT, state, collection);
  assert.equal(JSON.stringify(collection), snapshot);
  assert.deepEqual(secondCard, {
    id: "epi_sena",
    title: source.title,
    text: `${source.text}\n${source.hidden}`,
  });
  const info = engine.getEndingInfo(data, CONTENT, state, collection);
  assert.equal(info.card, "epi_sena");
  assert.equal(info.title, `${CONTENT.titles.lose}・${CONTENT.titles.relation.epi_sena}`);
});

test("parseCollection は不正を空にし mergeCollection と serializeCollection が往復する", () => {
  const empty = { cards: [], titles: [], clears: 0 };
  const raw = engine.parseCollection(null);
  assert.deepEqual(raw, empty);
  assert.deepEqual(engine.parseCollection(undefined), empty);
  assert.deepEqual(engine.parseCollection(""), empty);
  assert.deepEqual(engine.parseCollection("{"), empty);
  assert.deepEqual(engine.parseCollection("[]"), empty);
  assert.deepEqual(
    engine.parseCollection(JSON.stringify({ cards: ["epi_x"], titles: [], clears: 0 })),
    empty,
  );
  assert.deepEqual(
    engine.parseCollection(JSON.stringify({ cards: ["epi_minato", "epi_minato"], titles: [], clears: 0 })),
    empty,
  );
  assert.deepEqual(
    engine.parseCollection(
      JSON.stringify({ cards: [], titles: ["信頼の監督", "信頼の監督"], clears: 0 }),
    ),
    empty,
  );
  assert.deepEqual(
    engine.parseCollection(JSON.stringify({ cards: [], titles: [], clears: -1 })),
    empty,
  );
  assert.deepEqual(
    engine.parseCollection(JSON.stringify({ cards: [], titles: [], clears: 1.5 })),
    empty,
  );
  assert.deepEqual(
    engine.parseCollection(JSON.stringify({ cards: [], titles: [], clears: 10001 })),
    empty,
  );
  assert.deepEqual(engine.parseCollection(JSON.stringify({ cards: [] })), empty);
  assert.deepEqual(
    engine.parseCollection(JSON.stringify({ cards: [], titles: [], clears: 0, extra: 1 })),
    empty,
  );
  assert.deepEqual(
    engine.parseCollection(JSON.stringify({ cards: "epi_minato", titles: [], clears: 0 })),
    empty,
  );

  const valid = { cards: ["epi_minato", "epi_sena"], titles: ["信頼の監督", "隣で支えた人"], clears: 2 };
  const parsed = engine.parseCollection(JSON.stringify(valid));
  assert.deepEqual(parsed, valid);
  const serialized = engine.serializeCollection(valid);
  assert.equal(typeof serialized, "string");
  assert.deepEqual(engine.parseCollection(serialized), valid);

  const baseCollection = engine.parseCollection(null);
  const baseSnapshot = JSON.stringify(baseCollection);
  const ending = {
    clear: true,
    outcomeTitle: "日本一の新人",
    relationTitle: "信頼の監督",
    cardId: "epi_minato",
    beatId: "p1_13_ending_win",
  };
  const first = engine.mergeCollection(baseCollection, ending);
  assert.equal(JSON.stringify(baseCollection), baseSnapshot);
  assert.deepEqual(first, {
    collection: {
      cards: ["epi_minato"],
      titles: ["日本一の新人・信頼の監督"],
      clears: 1,
    },
    newCard: "epi_minato",
    newTitle: "日本一の新人・信頼の監督",
  });
  const second = engine.mergeCollection(first.collection, ending);
  assert.deepEqual(second, {
    collection: {
      cards: ["epi_minato"],
      titles: ["日本一の新人・信頼の監督"],
      clears: 2,
    },
    newCard: null,
    newTitle: null,
  });
  const secondEnding = {
    clear: false,
    outcomeTitle: "あと一歩",
    relationTitle: "越えた赤城",
    cardId: "epi_akagi",
    beatId: "p1_14_ending_lose",
  };
  const merged = engine.mergeCollection(second.collection, secondEnding);
  assert.deepEqual(merged.collection, {
    cards: ["epi_minato", "epi_akagi"],
    titles: ["日本一の新人・信頼の監督", "あと一歩・越えた赤城"],
    clears: 2,
  });
  assert.equal(merged.newCard, "epi_akagi");
  assert.equal(merged.newTitle, "あと一歩・越えた赤城");
  assert.equal(Object.keys(CONTENT.epilogues).length, 6);
  assert.ok(Object.prototype.hasOwnProperty.call(CONTENT.epilogues, "epi_none"));
});

test("tick24 は決勝未消化を強制開始し、フォールバック敗北で必ず終了する", () => {
  const data = emptyStoryData(DATA);
  const state = newGame(data);
  state.chapter = 3;
  state.tick = 24;
  state.bracket = { region: "won", semi: "won", final: "pending" };
  state.decisions = { semi: "cheer", yuki: "dodge", final: "minato" };
  state.story = { flags: ["物語開始"], used: [], lastFired: {}, finished: false };
  state.stats = { skill: 100, stamina: 80, funds: 0, gearLv: 5 };
  const forcedStart = engine.resolveTick(data, CONTENT, state);
  assert.equal(forcedStart.event.type, "match");
  assert.equal(forcedStart.event.stage, "start");
  assert.equal(forcedStart.event.kind, "final");
  assert.equal(forcedStart.state.tick, 24);
  assert.equal(forcedStart.state.ending, null);
  assert.equal(forcedStart.state.match.kind, "final");
  let current = engine.chooseStrategy(forcedStart.state, "attack").state;
  for (let round = 0; round < 3; round++) {
    current = engine.submitTiming(data, current, 100).state;
  }
  const finished = engine.finishMatch(data, CONTENT, current);
  assert.equal(finished.result.won, true);
  assert.equal(finished.state.tick, 24);
  assert.equal(finished.state.match, null);
  assert.equal(finished.state.bracket.final, "won");
  assert.ok(finished.state.story.flags.includes("決勝勝利"));
  assert.equal(finished.state.matchCount, 1);
  const ended = engine.resolveTick(data, CONTENT, finished.state);
  assert.equal(ended.event.type, "ending");
  assert.equal(ended.event.clear, false);
  assert.equal(ended.event.rank, CONTENT.titles.lose);
  assert.equal(ended.event.card, "epi_none");
  assert.equal(ended.state.tick, 24);
  assert.equal(ended.state.story.finished, false);
  assert.deepEqual(ended.state.ending, {
    clear: false,
    outcomeTitle: CONTENT.titles.lose,
    relationTitle: CONTENT.titles.relation.epi_none,
    cardId: "epi_none",
    beatId: null,
  });
  assert.ok(ended.state.story.flags.includes("決勝戦開始"));
  assert.ok(ended.state.story.flags.includes("決勝勝利"));
  const afterEnd = engine.resolveTick(data, CONTENT, ended.state);
  assert.equal(afterEnd.event, null);
  assert.equal(afterEnd.state.tick, 24);

  const lostState = newGame(data);
  lostState.chapter = 3;
  lostState.tick = 24;
  lostState.bracket = { region: "won", semi: "won", final: "lost" };
  lostState.decisions = { semi: "cheer", yuki: "dodge", final: null };
  lostState.story = { flags: ["物語開始"], used: [], lastFired: {}, finished: false };
  setBasePlayerFeelings(lostState);
  lostState.feelings["player|sena|affinity"] = 60;
  const lostEnding = engine.resolveTick(data, CONTENT, lostState);
  assert.equal(lostEnding.event.type, "ending");
  assert.equal(lostEnding.event.clear, false);
  assert.equal(lostEnding.event.card, "epi_sena");
  assert.equal(
    lostEnding.event.title,
    `${CONTENT.titles.lose}・${CONTENT.titles.relation.epi_sena}`,
  );
  assert.deepEqual(lostEnding.state.ending, {
    clear: false,
    outcomeTitle: CONTENT.titles.lose,
    relationTitle: CONTENT.titles.relation.epi_sena,
    cardId: "epi_sena",
    beatId: null,
  });
  assert.equal(lostEnding.state.story.finished, false);
  assert.equal(lostEnding.state.story.flags.includes("決勝戦開始"), true);
  assert.equal(lostEnding.state.story.flags.includes("決勝勝利"), false);
  assert.equal(lostEnding.state.tick, 24);
});

// --- full playthrough, save/load, determinism ---

function assertOrderedBeatIds(events, expectedIds) {
  const beatIds = events.filter((event) => event.type === "story").map((event) => event.beatId);
  let position = -1;
  for (const id of expectedIds) {
    const found = beatIds.indexOf(id, position + 1);
    assert.notEqual(found, -1, `Beat ${id} が順序どおりに発火する`);
    position = found;
  }
}

test("seed=1 の新規状態から勝利・敗北の両エンディングに到達し決定論的である", () => {
  const data = freshData();
  const win = playThrough(data, true);
  const winEnding = win.events.find((event) => event.type === "ending");
  assert.ok(winEnding);
  assert.equal(winEnding.clear, true);
  assert.equal(winEnding.rank, CONTENT.titles.win);
  assert.ok(win.state.tick <= 24);
  assert.deepEqual(win.state.bracket, { region: "won", semi: "won", final: "won" });
  assert.equal(win.state.matchCount, 3);
  assert.deepEqual(win.state.decisions, { semi: "cheer", yuki: "honest", final: "minato" });
  assert.equal(win.state.ending.clear, true);
  assert.equal(win.state.ending.outcomeTitle, CONTENT.titles.win);
  assert.equal(win.state.ending.beatId, "p1_13_ending_win");
  assert.ok(win.state.story.flags.includes("勝利"));
  assert.ok(win.state.story.flags.includes("2部フック"));
  assert.ok(win.state.story.flags.includes("決勝勝利"));
  assert.equal(win.state.story.finished, true);
  const winInfo = engine.getEndingInfo(data, CONTENT, win.state, null);
  assert.equal(winInfo.ended, true);
  assert.equal(winInfo.clear, true);
  assert.equal(winInfo.rank, CONTENT.titles.win);
  assert.equal(winInfo.card, win.state.ending.cardId);
  assert.equal(winInfo.title, `${CONTENT.titles.win}・${win.state.ending.relationTitle}`);
  assert.equal(win.events.filter((event) => event.type === "chapter").length, 3);
  assert.equal(win.events.filter((event) => event.type === "decision").length, 3);
  assert.equal(win.events.filter((event) => event.type === "matchResult").length, 3);
  assertOrderedBeatIds(win.events, [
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
  ]);
  const winResults = win.events.filter((event) => event.type === "matchResult");
  assert.deepEqual(winResults.map((entry) => entry.kind), ["region", "semi", "final"]);
  assert.equal(winResults[2].result.won, true);
  assert.deepEqual(playThrough(data, true), win);

  const lose = playThrough(data, false);
  const loseEnding = lose.events.find((event) => event.type === "ending");
  assert.ok(loseEnding);
  assert.equal(loseEnding.clear, false);
  assert.equal(loseEnding.rank, CONTENT.titles.lose);
  assert.ok(lose.state.tick <= 24);
  assert.deepEqual(lose.state.bracket, { region: "won", semi: "won", final: "lost" });
  assert.equal(lose.state.matchCount, 3);
  assert.equal(lose.state.ending.clear, false);
  assert.equal(lose.state.ending.outcomeTitle, CONTENT.titles.lose);
  assert.equal(lose.state.ending.beatId, "p1_14_ending_lose");
  assert.ok(lose.state.story.flags.includes("敗北"));
  assert.ok(lose.state.story.flags.includes("2部フック"));
  assert.equal(lose.state.story.flags.includes("決勝勝利"), false);
  assert.equal(lose.state.story.finished, true);
  const loseInfo = engine.getEndingInfo(data, CONTENT, lose.state, null);
  assert.equal(loseInfo.ended, true);
  assert.equal(loseInfo.clear, false);
  assert.equal(loseInfo.rank, CONTENT.titles.lose);
  assert.equal(loseInfo.card, lose.state.ending.cardId);
  assert.equal(loseInfo.title, `${CONTENT.titles.lose}・${lose.state.ending.relationTitle}`);
  assert.equal(lose.events.filter((event) => event.type === "chapter").length, 3);
  assert.equal(lose.events.filter((event) => event.type === "decision").length, 3);
  assertOrderedBeatIds(lose.events, [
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
  ]);
  const loseResults = lose.events.filter((event) => event.type === "matchResult");
  assert.deepEqual(loseResults.map((entry) => entry.kind), ["region", "semi", "final"]);
  assert.equal(loseResults[0].result.won, false);
  assert.equal(loseResults[0].bracket.region, "won");
  assert.equal(loseResults[1].result.won, false);
  assert.equal(loseResults[1].bracket.semi, "won");
  assert.equal(loseResults[2].result.won, false);
  assert.equal(loseResults[2].bracket.final, "lost");
});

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

test("serializeState と deserializeState は version 2 を round-trip し deep clone を返す", () => {
  const data = freshData();
  let state = newGame(data, 2);
  state = engine.resolveTick(data, CONTENT, state).state;
  state = engine.resolveTick(data, CONTENT, state).state;
  state = engine.performAction(data, CONTENT, state, { type: "practice", menu: "suguri" }).state;
  state = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" }).state;
  const snapshot = JSON.stringify(state);
  const serialized = engine.serializeState(state);
  assert.equal(typeof serialized, "string");
  assert.equal(JSON.parse(serialized).version, 2);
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

  const matchState = makeMatchState("region");
  const started = engine.startMatch(data, CONTENT, matchState, "region");
  const mid = engine.submitTiming(
    data,
    engine.chooseStrategy(started.state, "attack").state,
    80,
  ).state;
  const matchRoundTrip = engine.deserializeState(data, engine.serializeState(mid));
  assert.equal(matchRoundTrip.ok, true);
  assert.deepEqual(matchRoundTrip.state, mid);
});

test("deserializeState は不正な v2 状態を例外なしで ok:false と state:undefined で拒否する", () => {
  const data = freshData();
  const state = newGame(data);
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

  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.version = 1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.version = 3; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.version = "2"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.extra = 1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.phase = 1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.forceStory = "false"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.forceStory = 0; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.tick = -1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.tick = 1.5; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.tick = "0"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.chapter = 4; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.chapter = -1; }));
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
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.skill = 101; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.skill = -1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.stamina = 101; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.funds = -1; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.stats.gearLv = 6; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.bracket.region = "weird"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.decisions.semi = "bogus"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.decisions.final = "bogus"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.story.flags = "物語開始"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.story.used = {}; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.story.lastFired = []; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.story.finished = "false"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.pairFlags = []; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.pairFlags["player|sena"] = "x"; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.match = { kind: "bogus" }; }));
  assertDeserializeRejected(data, stateWithMutation(state, (s) => { s.ending = { foo: 1 }; }));
  assertDeserializeRejected(
    data,
    stateWithMutation(state, (s) => {
      s.log = Array.from({ length: 51 }, () => ({ tick: 0, type: "x", text: "y" }));
    }),
  );
  assertDeserializeRejected(
    data,
    stateWithMutation(state, (s) => {
      s.lastEffects = Array.from({ length: 21 }, () => ({
        from: "player",
        to: "sena",
        axis: "affinity",
        delta: 1,
        before: 50,
        after: 51,
      }));
    }),
  );

  const boundary = stateWithMutation(state, (s) => {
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

function runScriptedSequence(data, seed) {
  let state = engine.createNewGame(data, CONTENT, seed);
  const events = [];
  let resolved = engine.resolveTick(data, CONTENT, state);
  state = resolved.state;
  events.push(resolved.event);
  resolved = engine.resolveTick(data, CONTENT, state);
  state = resolved.state;
  events.push(resolved.event);
  let acted = engine.performAction(data, CONTENT, state, { type: "practice", menu: "suguri" });
  state = acted.state;
  events.push(acted.event);
  acted = engine.performAction(data, CONTENT, state, { type: "talk", place: "部室" });
  state = acted.state;
  events.push(acted.event);
  acted = engine.performAction(data, CONTENT, state, { type: "rest" });
  state = acted.state;
  events.push(acted.event);
  return { state, events };
}

test("同一 seed・同一入力列は deep equal で、主要 API は入力 data/content/state を破壊しない", () => {
  const data = freshData();
  const content = freshContent();
  const dataSnapshot = JSON.stringify(data);
  const contentSnapshot = JSON.stringify(content);
  const first = runScriptedSequence(data, 1);
  const second = runScriptedSequence(data, 1);
  assert.deepEqual(first, second);

  const state = newGame(data);
  const stateSnapshot = JSON.stringify(state);
  const resolved = engine.resolveTick(data, CONTENT, state);
  assert.equal(JSON.stringify(state), stateSnapshot);
  assert.notEqual(resolved.state, state);
  const pumped = engine.pumpStory(data, state);
  assert.equal(JSON.stringify(state), stateSnapshot);
  assert.notEqual(pumped.state, state);
  const acted = engine.performAction(data, CONTENT, state, { type: "practice", menu: "suguri" });
  assert.equal(JSON.stringify(state), stateSnapshot);
  assert.notEqual(acted.state, state);

  const matchState = makeMatchState("region");
  const matchSnapshot = JSON.stringify(matchState);
  const started = engine.startMatch(data, CONTENT, matchState, "region");
  assert.equal(JSON.stringify(matchState), matchSnapshot);
  const startedSnapshot = JSON.stringify(started.state);
  const chosen = engine.chooseStrategy(started.state, "attack");
  assert.equal(JSON.stringify(started.state), startedSnapshot);
  const chosenSnapshot = JSON.stringify(chosen.state);
  const submitted = engine.submitTiming(data, chosen.state, 50);
  assert.equal(JSON.stringify(chosen.state), chosenSnapshot);
  const submittedSnapshot = JSON.stringify(submitted.state);
  engine.finishMatch(data, CONTENT, submitted.state);
  assert.equal(JSON.stringify(submitted.state), submittedSnapshot);

  const decisionState = newGame(data);
  decisionState.decisions.semi = null;
  const decisionSnapshot = JSON.stringify(decisionState);
  engine.chooseDecision(data, CONTENT, decisionState, "semi", "cheer");
  assert.equal(JSON.stringify(decisionState), decisionSnapshot);

  const collection = engine.parseCollection(null);
  const collectionSnapshot = JSON.stringify(collection);
  engine.mergeCollection(collection, {
    clear: true,
    outcomeTitle: "日本一の新人",
    relationTitle: "信頼の監督",
    cardId: "epi_minato",
    beatId: "p1_13_ending_win",
  });
  assert.equal(JSON.stringify(collection), collectionSnapshot);

  assert.equal(JSON.stringify(data), dataSnapshot);
  assert.equal(JSON.stringify(content), contentSnapshot);
});

// --- additional contract edges ---

function endingFixture(overrides = {}) {
  const state = newGame(freshData());
  state.ending = {
    clear: true,
    outcomeTitle: "日本一の新人",
    relationTitle: "信頼の監督",
    cardId: "epi_minato",
    beatId: "p1_13_ending_win",
  };
  for (const [key, value] of Object.entries(overrides)) state[key] = value;
  return state;
}

test("resolveTick は試合中・終了後にはイベントを返さず tick と配置を現 tick に揃える", () => {
  const data = freshData();
  const started = engine.startMatch(data, CONTENT, makeMatchState("region"), "region").state;
  const matchSnapshot = JSON.stringify(started);
  const duringMatch = engine.resolveTick(data, CONTENT, started);
  assert.equal(duringMatch.event, null);
  const expectedDuring = clone(started);
  expectedDuring.locations = locationsAt(1, 6);
  expectedDuring.locations.player = started.locations.player;
  assert.deepEqual(duringMatch.state, expectedDuring);
  assert.equal(JSON.stringify(started), matchSnapshot);

  const ended = endingFixture();
  const endedSnapshot = JSON.stringify(ended);
  const afterEnding = engine.resolveTick(data, CONTENT, ended);
  assert.equal(afterEnding.event, null);
  assert.deepEqual(afterEnding.state, ended);
  assert.equal(JSON.stringify(ended), endedSnapshot);
});

test("performAction と chooseDecision は試合中・終了後を ok:false で拒否する", () => {
  const data = freshData();
  const started = engine.startMatch(data, CONTENT, makeMatchState("region"), "region").state;
  const matchSnapshot = JSON.stringify(started);
  const duringMatch = engine.performAction(data, CONTENT, started, { type: "practice", menu: "suguri" });
  assert.equal(duringMatch.ok, false);
  assert.equal(typeof duringMatch.error, "string");
  assert.deepEqual(duringMatch.state, started);
  assert.equal(JSON.stringify(started), matchSnapshot);

  const ended = endingFixture();
  const endedSnapshot = JSON.stringify(ended);
  const afterEnding = engine.performAction(data, CONTENT, ended, { type: "rest" });
  assert.equal(afterEnding.ok, false);
  assert.deepEqual(afterEnding.state, ended);
  const decision = engine.chooseDecision(data, CONTENT, ended, "semi", "cheer");
  assert.equal(decision.ok, false);
  assert.equal(typeof decision.error, "string");
  assert.deepEqual(decision.state, ended);
  assert.equal(JSON.stringify(ended), endedSnapshot);
});

test("phase は UI の表示ヒントで engine の判断を変えない", () => {
  const data = freshData();
  const hinted = newGame(data);
  hinted.phase = "ending";
  const resolved = engine.resolveTick(data, CONTENT, hinted);
  assert.equal(resolved.event.type, "chapter");
  assert.equal(resolved.event.chapter, 1);
  assert.equal(resolved.state.phase, "ending");

  const acted = engine.performAction(data, CONTENT, hinted, { type: "rest" });
  assert.equal(acted.ok, true);
  assert.equal(acted.state.phase, "ending");
});

test("deserializeState は tick 24・関係値 0/100・正しい ending の境界 state を受け入れる", () => {
  const data = freshData();
  const state = endingFixture({
    tick: 24,
    chapter: 3,
    phase: "night",
    forceStory: true,
    stats: { skill: 100, stamina: 100, funds: 0, gearLv: 5 },
  });
  state.feelings["player|minato|affinity"] = 0;
  state.feelings["player|minato|trust"] = 100;
  const loaded = engine.deserializeState(data, state);
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.state, state);
});

test("epilogueFor は未終了なら null、chapterInfo は範囲外章を空へフォールバックする", () => {
  const data = freshData();
  const state = newGame(data);
  assert.equal(engine.epilogueFor(data, CONTENT, state, null), null);
  const outOfRange = { chapter: 4, title: "", goals: { talk: 0, practice: 0, gear: 0 } };
  assert.deepEqual(engine.chapterInfo({ ...clone(state), chapter: 4 }), outOfRange);
  assert.deepEqual(engine.chapterInfo({ ...clone(state), chapter: -1 }), {
    ...outOfRange,
    chapter: -1,
  });
});

test("createNewGame は initial_flags が無いデータでも空の story で初期化する", () => {
  const data = freshData();
  data.story = { beats: data.story.beats };
  const state = engine.createNewGame(data, CONTENT, 1);
  assert.deepEqual(state.story, { flags: [], used: [], lastFired: {}, finished: false });
});

test("複数試合で matchCount と supportUsed が累積する", () => {
  const data = freshData();
  const region = runMatch(
    data,
    makeMatchState("region", (s) => {
      s.feelings["player|minato|trust"] = 55;
    }),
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
  const semi = runMatch(data, semiState, "semi", "attack", [80, 80]);
  assert.equal(semi.state.matchCount, 2);
  assert.deepEqual(semi.state.supportUsed, ["minato_command", "minato_command"]);
});

// --- review-fixes regressions: E1 / E4 / E5 / E6 / E7 ---

function configNoNpcClub() {
  return cachedConfig("noNpcClub", (locations) =>
    NPC_IDS.every((id) => locations[id] !== "部室"),
  );
}

test("E1: tick を進める経路の返却 state は新 tick の NPC 配置に同期される", () => {
  const data = freshData();
  const game = newGame(data, 1);
  assert.deepEqual(game.locations, locationsAt(1, 0));
  const chapter = engine.resolveTick(data, CONTENT, game);
  assert.equal(chapter.event.type, "chapter");
  assert.deepEqual(chapter.state.locations, locationsAt(1, 0));
  const story = engine.resolveTick(data, CONTENT, chapter.state);
  assert.equal(story.state.tick, 1);
  assert.deepEqual(story.state.locations, locationsAt(1, 1));

  const rested = engine.performAction(data, CONTENT, story.state, { type: "rest" });
  assert.equal(rested.ok, true);
  assert.equal(rested.state.tick, 2);
  assert.deepEqual(rested.state.locations, locationsAt(1, 2));

  const talked = engine.performAction(data, CONTENT, game, { type: "talk", place: "部室" });
  assert.equal(talked.ok, true);
  assert.equal(talked.event.type, "fieldTalk");
  assert.equal(talked.state.tick, 1);
  const expectedTalk = locationsAt(1, 1);
  expectedTalk.player = game.locations.player;
  assert.deepEqual(talked.state.locations, expectedTalk);

  const due = newGame(data, 1);
  due.chapter = 1;
  due.tick = 6;
  due.locations.minato = "商店街";
  const started = engine.resolveTick(data, CONTENT, due);
  assert.equal(started.event.type, "match");
  assert.equal(started.event.stage, "start");
  assert.equal(started.state.tick, 6);
  assert.deepEqual(started.state.locations, locationsAt(1, 6));

  const finished = runMatch(data, makeMatchState("region"), "region", "attack", [80]);
  assert.equal(finished.state.tick, 7);
  assert.deepEqual(finished.state.locations, locationsAt(1, 7));

  const decisionState = newGame(data, 1);
  decisionState.chapter = 2;
  decisionState.tick = 10;
  decisionState.bracket = { region: "won", semi: "pending", final: "pending" };
  decisionState.decisions = { semi: null, yuki: null, final: null };
  decisionState.locations.minato = "商店街";
  const decided = engine.resolveTick(data, CONTENT, decisionState);
  assert.equal(decided.event.type, "decision");
  assert.equal(decided.state.tick, 10);
  assert.deepEqual(decided.state.locations, locationsAt(1, 10));
});

test("E4: finishMatch は未完了・二重呼び出しで ok:false を返し成功時 ok:true で完了する", () => {
  const data = freshData();
  const started = engine.startMatch(data, CONTENT, makeMatchState("region"), "region");
  assert.equal(started.ok, true);
  const startedSnapshot = JSON.stringify(started.state);
  const noStrategy = engine.finishMatch(data, CONTENT, started.state);
  assert.equal(noStrategy.ok, false);
  assert.equal(typeof noStrategy.error, "string");
  assert.equal(noStrategy.event, null);
  assert.equal(noStrategy.result, null);
  assert.deepEqual(noStrategy.state, started.state);
  assert.equal(JSON.stringify(started.state), startedSnapshot);

  const chosen = engine.chooseStrategy(started.state, "attack");
  assert.equal(chosen.ok, true);
  const noRounds = engine.finishMatch(data, CONTENT, chosen.state);
  assert.equal(noRounds.ok, false);
  assert.equal(typeof noRounds.error, "string");
  assert.equal(noRounds.event, null);
  assert.equal(noRounds.result, null);
  assert.deepEqual(noRounds.state, chosen.state);

  const submitted = engine.submitTiming(data, chosen.state, 80);
  assert.equal(submitted.ok, true);
  const finished = engine.finishMatch(data, CONTENT, submitted.state);
  assert.equal(finished.ok, true);
  assert.equal(finished.state.match, null);
  assert.equal(finished.state.bracket.region, "won");
  assert.deepEqual(finished.result, {
    power: 56,
    threshold: 40,
    rank: null,
    won: true,
    supports: [],
    avgTiming: 80,
    avgBond: 47.5,
  });
  const finishedSnapshot = JSON.stringify(finished.state);
  const twice = engine.finishMatch(data, CONTENT, finished.state);
  assert.equal(twice.ok, false);
  assert.equal(typeof twice.error, "string");
  assert.deepEqual(twice.state, finished.state);
  assert.equal(JSON.stringify(finished.state), finishedSnapshot);

  const semiStarted = engine.startMatch(data, CONTENT, makeMatchState("semi"), "semi");
  const semiChosen = engine.chooseStrategy(semiStarted.state, "attack").state;
  const semiOneRound = engine.submitTiming(data, semiChosen, 50).state;
  const semiIncomplete = engine.finishMatch(data, CONTENT, semiOneRound);
  assert.equal(semiIncomplete.ok, false);
  assert.equal(typeof semiIncomplete.error, "string");
  assert.equal(semiIncomplete.event, null);
  assert.equal(semiIncomplete.result, null);
  assert.deepEqual(semiIncomplete.state, semiOneRound);
});

test("E5: 決勝後は行動できず resolveTick はエンディングまでストーリーだけを解決する", () => {
  const data = freshData();
  data.story = {
    ...data.story,
    beats: data.story.beats.filter((beat) =>
      ["p1_10_victory", "p1_12_epilogue", "p1_13_ending_win"].includes(beat.id),
    ),
  };
  const state = newGame(data, 1);
  state.chapter = 3;
  state.tick = 20;
  state.bracket = { region: "won", semi: "won", final: "pending" };
  state.decisions = { semi: "silent", yuki: "dodge", final: "minato" };
  state.story = {
    flags: ["物語開始", "決勝戦開始"],
    used: [],
    lastFired: {},
    finished: false,
  };
  state.stats = { skill: 100, stamina: 80, funds: 0, gearLv: 5 };
  const match = runMatch(data, state, "final", "attack", [100, 100, 100]);
  assert.equal(match.finished.ok, true);
  const finishedState = match.state;
  assert.equal(finishedState.bracket.final, "won");
  assert.equal(finishedState.forceStory, true);
  assert.ok(finishedState.story.flags.includes("決勝勝利"));
  const finishedSnapshot = JSON.stringify(finishedState);
  for (const action of [
    { type: "practice", menu: "suguri" },
    { type: "practice", menu: "renkei" },
    { type: "practice", menu: "chousei" },
    { type: "rest" },
    { type: "work", precision: 50 },
    { type: "gear" },
    { type: "talk", place: "部室" },
  ]) {
    const rejected = engine.performAction(data, CONTENT, finishedState, action);
    assert.equal(rejected.ok, false, `${action.type} は決勝後拒否`);
    assert.equal(typeof rejected.error, "string");
    assert.deepEqual(rejected.state, finishedState);
  }
  assert.equal(JSON.stringify(finishedState), finishedSnapshot);

  let current = finishedState;
  const eventTypes = [];
  for (let step = 0; step < 4 && !current.ending; step++) {
    const resolved = engine.resolveTick(data, CONTENT, current);
    current = resolved.state;
    assert.ok(resolved.event);
    assert.ok(
      ["story", "ending"].includes(resolved.event.type),
      `ストーリー専用のはずが ${resolved.event.type}`,
    );
    eventTypes.push(resolved.event.type);
  }
  assert.deepEqual(eventTypes, ["story", "story", "ending"]);
  assert.ok(current.ending);
  assert.equal(current.ending.clear, true);
  assert.equal(current.ending.outcomeTitle, CONTENT.titles.win);
  assert.equal(current.ending.beatId, "p1_13_ending_win");
  assert.ok(Object.prototype.hasOwnProperty.call(CONTENT.epilogues, current.ending.cardId));
  assert.equal(current.story.finished, true);
  const endTick = current.tick;
  const after = engine.resolveTick(data, CONTENT, current);
  assert.equal(after.event, null);
  assert.equal(after.state.tick, endTick);
});

test("E6: 交流の空振りは tick 非消費・関係値不変・noTalk:true を返す", () => {
  const data = freshData();
  const state = newGame(data, 1);
  const before = clone(state);
  const snapshot = JSON.stringify(state);
  const result = engine.performAction(data, CONTENT, state, { type: "talk", place: "商店街" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(result.ok, true);
  assert.equal(result.event.type, "action");
  assert.equal(result.event.actionType, "talk");
  assert.equal(result.event.noTalk, true);
  assert.equal(result.event.sceneId, null);
  assert.equal(result.event.place, "商店街");
  assert.equal(result.event.tick, 0);
  assert.equal(typeof result.event.title, "string");
  assert.ok(Array.isArray(result.event.lines) && result.event.lines.length > 0);
  assert.equal(result.event.lines[0].speaker, "narrator");
  assert.deepEqual(result.event.effects, []);
  assert.deepEqual(result.event.statChanges, {});
  const next = result.state;
  assert.equal(next.tick, before.tick);
  assert.deepEqual(next.feelings, before.feelings);
  assert.deepEqual(next.pairHistory, before.pairHistory);
  assert.deepEqual(next.pairFlags, before.pairFlags);
  assert.deepEqual(next.sceneLastUsed, before.sceneLastUsed);
  assert.deepEqual(next.chapterGoals, before.chapterGoals);
  assert.equal(next.locations.player, before.locations.player);
  assert.equal(next.log.length, before.log.length + 1);
  assert.equal(next.log[next.log.length - 1].tick, before.tick);

  const noSceneData = dataWithScenes([]);
  const withNpc = newGame(noSceneData, 1);
  const npcSnapshot = JSON.stringify(withNpc);
  const noScene = engine.performAction(noSceneData, CONTENT, withNpc, {
    type: "talk",
    place: "部室",
  });
  assert.equal(noScene.ok, true);
  assert.equal(noScene.event.type, "action");
  assert.equal(noScene.event.noTalk, true);
  assert.equal(noScene.event.sceneId, null);
  assert.equal(noScene.event.tick, 0);
  assert.equal(noScene.state.tick, 0);
  assert.deepEqual(noScene.state.feelings, withNpc.feelings);
  assert.equal(JSON.stringify(withNpc), npcSnapshot);
});

test("E7: 練習3メニューの効果が異なり renkei は同席 NPC 不在で ok:false になる", () => {
  const data = freshData();
  const state = newGame(data, 1);
  const snapshot = JSON.stringify(state);

  const suguri = engine.performAction(data, CONTENT, state, { type: "practice", menu: "suguri" });
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(suguri.ok, true);
  assert.equal(suguri.event.menu, "suguri");
  assert.deepEqual(suguri.state.stats, { skill: 29, stamina: 68, funds: 2000, gearLv: 0 });
  assert.deepEqual(suguri.event.statChanges, { skill: 9, stamina: -12 });
  assert.deepEqual(suguri.event.effects, []);
  assert.equal(suguri.state.tick, 1);
  assert.deepEqual(suguri.state.locations, locationsAt(1, 1));
  assert.equal(suguri.state.chapterGoals.practice, 1);

  const lowState = clone(state);
  lowState.stats.skill = 95;
  lowState.stats.stamina = 19;
  const lowSuguri = engine.performAction(data, CONTENT, lowState, {
    type: "practice",
    menu: "suguri",
  });
  assert.equal(lowSuguri.ok, true);
  assert.deepEqual(lowSuguri.state.stats, { skill: 98, stamina: 7, funds: 2000, gearLv: 0 });
  assert.deepEqual(lowSuguri.event.statChanges, { skill: 3, stamina: -12 });

  const renkei = engine.performAction(data, CONTENT, state, { type: "practice", menu: "renkei" });
  assert.equal(renkei.ok, true);
  assert.equal(renkei.event.menu, "renkei");
  assert.deepEqual(renkei.state.stats, { skill: 20, stamina: 72, funds: 2000, gearLv: 0 });
  assert.deepEqual(renkei.event.statChanges, { stamina: -8 });
  assertEffectsMatch(renkei.event.effects, [
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 50, after: 52 },
    { from: "player", to: "sena", axis: "trust", delta: 2, before: 45, after: 47 },
    { from: "sena", to: "player", axis: "affinity", delta: 1, before: 50, after: 51 },
    { from: "sena", to: "player", axis: "trust", delta: 1, before: 45, after: 46 },
  ]);
  assert.equal(renkei.state.feelings["player|sena|affinity"], 52);
  assert.equal(renkei.state.feelings["player|sena|trust"], 47);
  assert.equal(renkei.state.feelings["sena|player|affinity"], 51);
  assert.equal(renkei.state.feelings["sena|player|trust"], 46);
  assert.equal(renkei.state.feelings["player|minato|affinity"], 50);
  assert.equal(renkei.state.tick, 1);
  assert.equal(renkei.state.chapterGoals.practice, 1);

  const clampState = clone(state);
  for (const key of [
    "player|sena|affinity",
    "player|sena|trust",
    "sena|player|affinity",
    "sena|player|trust",
  ]) {
    clampState.feelings[key] = 99;
  }
  const clamped = engine.performAction(data, CONTENT, clampState, {
    type: "practice",
    menu: "renkei",
  });
  assert.equal(clamped.ok, true);
  assertEffectsMatch(clamped.event.effects, [
    { from: "player", to: "sena", axis: "affinity", delta: 2, before: 99, after: 100 },
    { from: "player", to: "sena", axis: "trust", delta: 2, before: 99, after: 100 },
    { from: "sena", to: "player", axis: "affinity", delta: 1, before: 99, after: 100 },
    { from: "sena", to: "player", axis: "trust", delta: 1, before: 99, after: 100 },
  ]);

  const noNpcConfig = configNoNpcClub();
  const noNpcState = newGame(data, noNpcConfig.seed);
  const noNpcSnapshot = JSON.stringify(noNpcState);
  const renkeiRejected = engine.performAction(data, CONTENT, noNpcState, {
    type: "practice",
    menu: "renkei",
  });
  assert.equal(renkeiRejected.ok, false);
  assert.equal(typeof renkeiRejected.error, "string");
  assert.deepEqual(renkeiRejected.state, noNpcState);
  assert.equal(JSON.stringify(noNpcState), noNpcSnapshot);

  const chousei = engine.performAction(data, CONTENT, state, { type: "practice", menu: "chousei" });
  assert.equal(chousei.ok, true);
  assert.equal(chousei.event.menu, "chousei");
  assert.deepEqual(chousei.state.stats, { skill: 22, stamina: 92, funds: 2000, gearLv: 0 });
  assert.deepEqual(chousei.event.statChanges, { skill: 2, stamina: 12 });
  assert.deepEqual(chousei.event.effects, []);
  assert.equal(chousei.state.tick, 1);
  assert.equal(chousei.state.chapterGoals.practice, 1);

  const capState = clone(state);
  capState.stats.skill = 99;
  capState.stats.stamina = 95;
  const capped = engine.performAction(data, CONTENT, capState, {
    type: "practice",
    menu: "chousei",
  });
  assert.equal(capped.ok, true);
  assert.deepEqual(capped.state.stats, { skill: 100, stamina: 100, funds: 2000, gearLv: 0 });
  assert.deepEqual(capped.event.statChanges, { skill: 1, stamina: 5 });
});

test("E8: コレクションは上限切り詰め・isValidCollection・常時有効な serializeCollection を守る", () => {
  const baseCollection = {
    cards: ["epi_minato"],
    titles: Array.from({ length: 100 }, (_, index) => `称号${index}`),
    clears: 9999,
  };
  const ending = {
    clear: true,
    outcomeTitle: "日本一の新人",
    relationTitle: "信頼の監督",
    cardId: "epi_sena",
    beatId: "p1_13_ending_win",
  };
  const baseSnapshot = JSON.stringify(baseCollection);
  const merged = engine.mergeCollection(baseCollection, ending);
  assert.equal(JSON.stringify(baseCollection), baseSnapshot);
  assert.ok(merged.collection.cards.includes("epi_minato"));
  assert.ok(merged.collection.cards.includes("epi_sena"));
  assert.ok(merged.collection.cards.length <= 100);
  assert.equal(merged.newCard, "epi_sena");
  assert.equal(merged.collection.titles.length, 100);
  assert.equal(merged.collection.titles[0], "称号0");
  assert.equal(merged.collection.titles[99], "称号99");
  assert.equal(merged.collection.clears, 10000);
  const serializedMerged = engine.serializeCollection(merged.collection);
  assert.equal(typeof serializedMerged, "string");
  assert.equal(engine.isValidCollection(serializedMerged), true);
  assert.deepEqual(engine.parseCollection(serializedMerged), merged.collection);

  const cappedClears = engine.mergeCollection({ cards: [], titles: [], clears: 10000 }, ending);
  assert.equal(cappedClears.collection.clears, 10000);
  const loseEnding = {
    clear: false,
    outcomeTitle: "あと一歩",
    relationTitle: "越えた赤城",
    cardId: "epi_akagi",
    beatId: "p1_14_ending_lose",
  };
  const loseMerged = engine.mergeCollection({ cards: [], titles: [], clears: 5 }, loseEnding);
  assert.equal(loseMerged.collection.clears, 5);
  assert.deepEqual(loseMerged.collection.cards, ["epi_akagi"]);

  assert.equal(typeof engine.isValidCollection, "function");
  assert.equal(
    engine.isValidCollection(
      JSON.stringify({ cards: ["epi_minato"], titles: ["信頼の監督"], clears: 2 }),
    ),
    true,
  );
  for (const raw of [
    null,
    undefined,
    "{",
    123,
    "[]",
    JSON.stringify({ cards: ["unknown"], titles: [], clears: 0 }),
    JSON.stringify({ cards: ["epi_minato", "epi_minato"], titles: [], clears: 0 }),
    JSON.stringify({ cards: [], titles: ["x"], clears: 10001 }),
  ]) {
    assert.equal(engine.isValidCollection(raw), false, `不正コレクション ${String(raw)}`);
  }
  for (const bad of [
    null,
    { cards: ["unknown"], titles: [], clears: 0 },
    { cards: [], titles: Array.from({ length: 101 }, (_, index) => `t${index}`), clears: 0 },
    { cards: [], titles: [], clears: -1 },
  ]) {
    const serialized = engine.serializeCollection(bad);
    assert.equal(typeof serialized, "string");
    assert.equal(engine.isValidCollection(serialized), true);
    const parsed = engine.parseCollection(serialized);
    assert.ok(Array.isArray(parsed.cards));
    assert.ok(Array.isArray(parsed.titles));
    assert.equal(Number.isInteger(parsed.clears), true);
  }
});

test("E9: セーブ生文字列256KiB境界とキー数上限を保存・読込で一致させる", () => {
  const data = freshData();
  const state = newGame(data, 1);
  const raw = engine.serializeState(state);
  const maxBytes = 256 * 1024;
  const rawBytes = Buffer.byteLength(raw, "utf8");
  const exact = raw + " ".repeat(maxBytes - rawBytes);
  assert.equal(Buffer.byteLength(exact, "utf8"), maxBytes);
  const exactLoaded = engine.deserializeState(data, exact);
  assert.equal(exactLoaded.ok, true);
  assert.deepEqual(exactLoaded.state, state);
  const over = exact + " ";
  assert.equal(Buffer.byteLength(over, "utf8"), maxBytes + 1);
  assertDeserializeRejected(data, over);

  const stateWithSceneKeys = (count) => {
    const copy = clone(state);
    copy.sceneLastUsed = {};
    for (let i = 0; i < count; i++) copy.sceneLastUsed[`minato|player|scene_${i}`] = 0;
    return copy;
  };
  assert.equal(engine.deserializeState(data, stateWithSceneKeys(1000)).ok, true);
  assertDeserializeRejected(data, stateWithSceneKeys(1001));
  const sceneTruncated = JSON.parse(engine.serializeState(stateWithSceneKeys(1001)));
  assert.equal(Object.keys(sceneTruncated.sceneLastUsed).length, 1000);
  assert.equal(engine.deserializeState(data, sceneTruncated).ok, true);

  const stateWithLastFired = (count) => {
    const copy = clone(state);
    copy.story.lastFired = {};
    for (let i = 0; i < count; i++) copy.story.lastFired[`beat_${i}`] = i;
    return copy;
  };
  assert.equal(engine.deserializeState(data, stateWithLastFired(100)).ok, true);
  assertDeserializeRejected(data, stateWithLastFired(101));
  const lastTruncated = JSON.parse(engine.serializeState(stateWithLastFired(101)));
  assert.equal(Object.keys(lastTruncated.story.lastFired).length, 100);
  assert.equal(engine.deserializeState(data, lastTruncated).ok, true);

  const orderedPairs = [];
  for (const a of CHAR_IDS) {
    for (const b of CHAR_IDS) {
      if (a !== b) orderedPairs.push(`${a}|${b}`);
    }
  }
  const stateWithHistoryKeys = (count) => {
    const copy = clone(state);
    copy.pairHistory = {};
    for (let i = 0; i < count; i++) {
      copy.pairHistory[orderedPairs[i]] = [{ tick: 0, place: "部室", summary: "x" }];
    }
    return copy;
  };
  assert.equal(engine.deserializeState(data, stateWithHistoryKeys(10)).ok, true);
  assertDeserializeRejected(data, stateWithHistoryKeys(11));
  const historyTruncated = JSON.parse(engine.serializeState(stateWithHistoryKeys(20)));
  assert.equal(Object.keys(historyTruncated.pairHistory).length, 10);
  assert.equal(engine.deserializeState(data, historyTruncated).ok, true);
});

test("T5/E13: timingGaugePeriod は基本1600ms・解析サポート発動中1760msを返す", () => {
  const data = freshData();
  assert.equal(typeof engine.timingGaugePeriod, "function");
  assert.equal(engine.RULES.GAUGE_PERIOD_MS, 1600);
  const state = newGame(data, 1);
  for (const kind of ["region", "semi", "final"]) {
    assert.equal(engine.timingGaugePeriod(state, kind), 1600);
  }
  const analyzeState = makeMatchState("final", (s) => {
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
  const otherSupportState = makeMatchState("final", (s) => {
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
  assert.equal(engine.timingGaugePeriod(otherSupportState, "final"), 1600);
  const feelingsOnly = clone(state);
  feelingsOnly.feelings["player|kurogane_jr|trust"] = 100;
  assert.equal(engine.timingGaugePeriod(feelingsOnly, "final"), 1600);
});

test("T2: save/load は未固定フィールドの未知ID・型不正・上限を拒否し境界を受理する", () => {
  const data = freshData();
  const base = newGame(data);
  const rejectMutation = (mutate) => assertDeserializeRejected(data, stateWithMutation(base, mutate));

  rejectMutation((s) => { s.sceneLastUsed["ghost|player|greeting_warm"] = 0; });
  rejectMutation((s) => { s.sceneLastUsed.badkey = 0; });
  rejectMutation((s) => { s.sceneLastUsed["minato|player|greeting_warm"] = -1; });
  rejectMutation((s) => { s.sceneLastUsed["minato|player|greeting_warm"] = "0"; });
  rejectMutation((s) => { s.sceneLastUsed["minato|player|greeting_warm"] = 1.5; });

  rejectMutation((s) => { s.pairHistory["ghost|player"] = [{ tick: 0, place: "部室", summary: "x" }]; });
  rejectMutation((s) => { s.pairHistory["minato|player"] = {}; });
  rejectMutation((s) => { s.pairHistory["minato|player"] = [{ tick: -1, place: "部室", summary: "x" }]; });
  rejectMutation((s) => { s.pairHistory["minato|player"] = [{ tick: 0, place: "部室" }]; });
  rejectMutation((s) => { s.pairHistory["minato|player"] = [{ tick: 0, place: "部室", summary: 1 }]; });
  rejectMutation((s) => { s.pairHistory["minato|player"] = [{ tick: 0, place: "月面", summary: "x" }]; });

  rejectMutation((s) => { s.supportUsed = ["bogus_support"]; });
  rejectMutation((s) => { s.supportUsed = "minato_command"; });
  rejectMutation((s) => { s.supportUsed = [1]; });
  rejectMutation((s) => {
    s.supportUsed = Array.from({ length: 13 }, () => "minato_command");
  });

  rejectMutation((s) => { s.decisions.yuki = "bogus"; });
  rejectMutation((s) => { s.decisions.yuki = 1; });

  rejectMutation((s) => { s.tick = 25; });

  const invalidMatch = (match) => rejectMutation((s) => { s.match = match; });
  invalidMatch({ kind: "bogus", strategy: null, rounds: 1, round: 0, scores: [], support: [], rank: null, power: null, won: null });
  invalidMatch({ kind: "region", strategy: "bogus", rounds: 1, round: 0, scores: [], support: [], rank: null, power: null, won: null });
  invalidMatch({ kind: "region", strategy: null, rounds: 2, round: 0, scores: [], support: [], rank: null, power: null, won: null });
  invalidMatch({ kind: "region", strategy: null, rounds: 1, round: 2, scores: [], support: [], rank: null, power: null, won: null });
  invalidMatch({ kind: "region", strategy: "attack", rounds: 1, round: 1, scores: [101], support: [], rank: null, power: null, won: null });
  invalidMatch({ kind: "region", strategy: "attack", rounds: 1, round: 1, scores: [80, 80], support: [], rank: null, power: null, won: null });
  invalidMatch({ kind: "region", strategy: null, rounds: 1, round: 0, scores: [], support: ["bogus"], rank: null, power: null, won: null });
  invalidMatch({ kind: "semi", strategy: "attack", rounds: 2, round: 2, scores: [50, 50], support: [], rank: "Z", power: null, won: null });
  invalidMatch({ kind: "semi", strategy: "attack", rounds: 2, round: 2, scores: [50, 50], support: [], rank: "A", power: "x", won: false });
  invalidMatch({ kind: "semi", strategy: "attack", rounds: 2, round: 2, scores: [50, 50], support: [], rank: "A", power: 60, won: "yes" });

  rejectMutation((s) => {
    s.ending = {
      clear: true,
      outcomeTitle: "日本一の新人",
      relationTitle: "信頼の監督",
      cardId: "epi_bogus",
      beatId: "p1_13_ending_win",
    };
  });
  rejectMutation((s) => { s.ending = { clear: true, outcomeTitle: "日本一の新人" }; });
  rejectMutation((s) => {
    s.ending = {
      clear: "true",
      outcomeTitle: "日本一の新人",
      relationTitle: "信頼の監督",
      cardId: "epi_minato",
      beatId: "p1_13_ending_win",
    };
  });
  rejectMutation((s) => {
    s.ending = {
      clear: true,
      outcomeTitle: 1,
      relationTitle: "信頼の監督",
      cardId: "epi_minato",
      beatId: "p1_13_ending_win",
    };
  });

  const validScene = stateWithMutation(base, (s) => {
    s.sceneLastUsed["minato|player|greeting_warm"] = 0;
  });
  const loadedScene = engine.deserializeState(data, validScene);
  assert.equal(loadedScene.ok, true);
  assert.deepEqual(loadedScene.state, validScene);

  const validHistory = stateWithMutation(base, (s) => {
    s.pairHistory["minato|player"] = [{ tick: 0, place: "部室", summary: "x" }];
  });
  const loadedHistory = engine.deserializeState(data, validHistory);
  assert.equal(loadedHistory.ok, true);
  assert.deepEqual(loadedHistory.state, validHistory);

  const validSupport = stateWithMutation(base, (s) => {
    s.supportUsed = Array.from({ length: 12 }, () => "minato_command");
  });
  const loadedSupport = engine.deserializeState(data, validSupport);
  assert.equal(loadedSupport.ok, true);
  assert.deepEqual(loadedSupport.state, validSupport);

  for (const option of ["honest", "dodge"]) {
    const validYuki = stateWithMutation(base, (s) => {
      s.decisions.yuki = option;
    });
    const loadedYuki = engine.deserializeState(data, validYuki);
    assert.equal(loadedYuki.ok, true);
    assert.deepEqual(loadedYuki.state, validYuki);
  }

  const tick24 = stateWithMutation(base, (s) => {
    s.tick = 24;
  });
  const loadedTick24 = engine.deserializeState(data, tick24);
  assert.equal(loadedTick24.ok, true);
  assert.deepEqual(loadedTick24.state, tick24);

  const started = engine.startMatch(data, CONTENT, makeMatchState("region"), "region");
  const loadedMatch = engine.deserializeState(data, started.state);
  assert.equal(loadedMatch.ok, true);
  assert.deepEqual(loadedMatch.state, started.state);

  const validEnding = stateWithMutation(base, (s) => {
    s.ending = {
      clear: false,
      outcomeTitle: CONTENT.titles.lose,
      relationTitle: CONTENT.titles.relation.epi_none,
      cardId: "epi_none",
      beatId: null,
    };
  });
  const loadedEnding = engine.deserializeState(data, validEnding);
  assert.equal(loadedEnding.ok, true);
  assert.deepEqual(loadedEnding.state, validEnding);
});

test("T7: parseCollection/isValidCollection は件数100・title 100字・clears 10000の上限を守る", () => {
  const allCards = Object.keys(CONTENT.epilogues);
  assert.equal(allCards.length, 6);
  const valid = {
    cards: allCards,
    titles: Object.values(CONTENT.titles.relation),
    clears: 10000,
  };
  const rawValid = JSON.stringify(valid);
  assert.equal(engine.isValidCollection(rawValid), true);
  assert.deepEqual(engine.parseCollection(rawValid), valid);

  const titles100 = Array.from({ length: 100 }, (_, index) => `称号${index}`);
  const rawTitles100 = JSON.stringify({ cards: [], titles: titles100, clears: 10000 });
  assert.equal(engine.isValidCollection(rawTitles100), true);
  const parsedTitles100 = engine.parseCollection(rawTitles100);
  assert.equal(parsedTitles100.titles.length, 100);
  assert.equal(parsedTitles100.clears, 10000);

  const rawTitles101 = JSON.stringify({
    cards: [],
    titles: Array.from({ length: 101 }, (_, index) => `t${index}`),
    clears: 0,
  });
  assert.equal(engine.isValidCollection(rawTitles101), false);
  assert.deepEqual(engine.parseCollection(rawTitles101), { cards: [], titles: [], clears: 0 });

  const rawTitle100 = JSON.stringify({ cards: [], titles: ["あ".repeat(100)], clears: 0 });
  assert.equal(engine.isValidCollection(rawTitle100), true);
  assert.deepEqual(engine.parseCollection(rawTitle100).titles, ["あ".repeat(100)]);
  const rawTitle101 = JSON.stringify({ cards: [], titles: ["あ".repeat(101)], clears: 0 });
  assert.equal(engine.isValidCollection(rawTitle101), false);
  assert.deepEqual(engine.parseCollection(rawTitle101), { cards: [], titles: [], clears: 0 });

  assert.equal(engine.isValidCollection(JSON.stringify({ cards: [], titles: [], clears: 10000 })), true);
  assert.equal(
    engine.parseCollection(JSON.stringify({ cards: [], titles: [], clears: 10000 })).clears,
    10000,
  );
  for (const clears of [10001, -1, 1.5, "0"]) {
    const raw = JSON.stringify({ cards: [], titles: [], clears });
    assert.equal(engine.isValidCollection(raw), false, `clears=${String(clears)}`);
    assert.deepEqual(engine.parseCollection(raw), { cards: [], titles: [], clears: 0 });
  }

  const rawDuplicateCard = JSON.stringify({
    cards: [...allCards, "epi_minato"],
    titles: [],
    clears: 0,
  });
  assert.equal(engine.isValidCollection(rawDuplicateCard), false);
  const rawUnknownCard = JSON.stringify({ cards: ["unknown"], titles: [], clears: 0 });
  assert.equal(engine.isValidCollection(rawUnknownCard), false);
  const rawCards101 = JSON.stringify({
    cards: Array.from({ length: 101 }, (_, index) => `card${index}`),
    titles: [],
    clears: 0,
  });
  assert.equal(engine.isValidCollection(rawCards101), false);
});

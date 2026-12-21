"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const DATA = require("../src/game_data.js");
const CONTENT = require("../src/game_content.js");
const CAST = require("../src/game_cast.js");
const ENDINGS = require("../src/game_endings.js");
const engine = require("../src/engine.js");

const clone = (value) => JSON.parse(JSON.stringify(value));
const CHAR_IDS = DATA.characters.map((character) => character.id);
const AXES = ["affinity", "trust", "romance"];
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

function makeCtx(metaOverrides = {}) {
  const ctx = {
    data: clone(DATA),
    content: clone(CONTENT),
    cast: clone(CAST),
    endings: clone(ENDINGS),
  };
  if (Object.keys(metaOverrides).length > 0) {
    ctx.meta = engine.parseMeta(JSON.stringify({ ...clone(EMPTY_META), ...metaOverrides }));
  }
  return ctx;
}

function feelingsSnapshot(state) {
  const out = [];
  for (const from of CHAR_IDS) {
    for (const to of CHAR_IDS) {
      if (from === to) continue;
      for (const axis of AXES) out.push(state.feelings[`${from}|${to}|${axis}`]);
    }
  }
  return out;
}

function summaryOf(tick, events, state) {
  return {
    tick,
    events,
    endingKey: state.endingKey,
    flags: [...state.story.flags],
    relationships: feelingsSnapshot(state),
  };
}

function resolveEventLabel(event, state) {
  if (!event) return null;
  if (event.type === "chapter") return `chapter:${event.chapter}`;
  if (event.type === "story") return `story:${event.beatId}`;
  if (event.type === "match") return `match:${event.stage}:${event.kind}`;
  if (event.type === "decision") return `decision:${event.decisionId}`;
  if (event.type === "ending") return `ending:${state.endingKey}`;
  return event.type;
}

// NPC autonomy 契約（意図スコア・同場所遭遇）適用後に公開 API の固定レシピから再生成した golden。
// tick・events・endingKey・flags と player↔NPC の関係値は旧 golden から不変。
// 旧来の遠隔ハッシュ抽選イベントが廃止され、同場所の対象ペア遭遇に一本化されたことで、
// NPC 間（minato/sena/akagi/kurogane_jr 相互）の affinity/trust 推移のみが新契約に従って変化した。
// 遭遇イベントの kind 優先（affinity 非対称≥25 で conflict 優先、rival→rivalry→conflict→daily、
// avoid→conflict→daily、seek/support→bond→daily、最終 daily）適用後に公開 API の固定レシピから再生成した golden。
// tick・events・endingKey・flags と player↔NPC の関係値は旧 golden から不変。
// 優先規則の変更で遭遇イベントの kind 選択が変わり、NPC 間（minato/sena/akagi/kurogane_jr 相互）の
// affinity/trust 推移のみが新契約に従って変化した。
const GOLDEN = [{"tick":0,"events":["chapter:1","story:p1_01_opening"],"endingKey":null,"flags":["物語開始"],"relationships":[50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,51,45,30,50,45,30,50,45,30,50,45,30,50,47,30,50,48,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30]},{"tick":1,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間"],"relationships":[50,46,30,51,45,30,52,45,30,50,45,30,50,45,30,51,45,30,50,45,30,50,45,30,50,45,30,50,47,30,50,48,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30]},{"tick":2,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間"],"relationships":[50,46,30,51,45,30,52,45,30,50,45,30,50,45,30,51,45,30,50,48,30,50,45,30,50,45,30,50,47,30,50,48,30,51,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,45,30,50,47,30,50,45,30]},{"tick":3,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間"],"relationships":[50,46,30,51,45,30,52,45,30,50,45,30,50,45,30,51,45,30,50,48,30,51,45,30,50,45,30,50,47,30,50,48,30,51,45,30,50,45,30,50,45,30,50,45,30,50,47,30,50,45,30,50,47,30,50,47,30,50,47,30]},{"tick":4,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間"],"relationships":[50,46,30,51,45,30,52,45,30,50,45,30,50,45,30,51,45,30,50,48,30,51,45,30,50,45,30,50,47,30,50,48,30,51,45,30,50,45,30,50,45,30,50,45,30,50,47,30,50,45,30,50,47,30,50,47,30,50,47,30]},{"tick":5,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間"],"relationships":[50,46,30,51,45,30,52,45,30,50,45,30,50,45,30,52,45,30,50,48,30,51,45,30,50,45,30,50,49,30,50,50,30,51,45,30,50,45,30,50,45,30,50,47,30,50,47,30,50,45,30,50,47,30,50,47,30,50,47,30]},{"tick":6,"events":["match:start:region","matchResult:region:true"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間"],"relationships":[50,46,30,51,45,30,52,45,30,50,45,30,50,45,30,52,45,30,50,48,30,51,45,30,50,45,30,50,49,30,50,50,30,52,45,30,50,45,30,50,45,30,50,47,30,50,47,30,50,45,30,50,47,30,50,49,30,50,47,30]},{"tick":7,"events":["story:p1_02_morning_prep"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間"],"relationships":[50,46,30,51,45,30,52,45,30,50,45,30,50,45,30,52,45,30,50,48,30,51,45,30,50,45,30,50,49,30,50,50,30,52,45,30,50,45,30,50,45,30,50,47,30,50,49,30,50,45,30,50,47,30,50,49,30,50,49,30]},{"tick":8,"events":["chapter:2","story:p1_03_minato_words"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練"],"relationships":[50,46,30,51,45,30,54,45,30,50,45,30,50,45,30,52,47,30,50,48,30,51,45,30,50,45,30,51,49,30,50,53,30,52,45,30,50,46,30,50,45,30,50,49,30,50,49,30,50,45,30,50,47,30,50,49,30,50,49,30]},{"tick":9,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉"],"relationships":[50,48,30,51,45,30,54,45,30,50,45,30,50,46,30,52,47,30,50,48,30,51,45,30,50,45,30,51,49,30,50,53,30,52,45,30,50,46,30,50,45,30,50,49,30,50,49,30,50,45,30,50,47,30,50,49,30,50,49,30]},{"tick":10,"events":["decision:semi","decisionChosen:semi:cheer","match:start:semi","matchResult:semi:true"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉"],"relationships":[50,48,30,54,47,30,54,45,30,50,45,30,50,46,30,52,47,30,50,51,30,51,45,30,50,45,30,51,49,30,50,53,30,52,47,30,50,46,30,50,47,30,50,49,30,50,52,30,50,45,30,50,47,30,51,49,30,50,49,30]},{"tick":11,"events":["story:p1_04_rival_encounter"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉"],"relationships":[50,48,30,56,50,30,54,45,30,50,45,30,50,46,30,52,47,30,50,51,30,51,45,30,50,45,30,51,49,30,50,53,30,52,47,30,50,46,30,50,47,30,50,49,30,50,52,30,50,45,30,50,47,30,51,49,30,50,49,30]},{"tick":12,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉","ライバル遭遇"],"relationships":[50,48,30,59,50,30,54,45,30,50,45,30,50,46,30,52,47,30,50,51,30,51,45,30,50,47,30,51,49,30,50,53,30,52,47,30,50,46,30,50,47,30,50,49,30,50,52,30,50,45,30,50,47,30,51,49,30,50,49,30]},{"tick":13,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉","ライバル遭遇"],"relationships":[50,48,30,59,50,30,54,45,30,50,45,30,50,46,30,52,47,30,50,51,30,51,45,30,50,47,30,51,49,30,52,53,30,52,47,30,50,46,30,50,47,30,51,49,30,50,52,30,50,45,30,50,47,30,51,49,30,50,49,30]},{"tick":14,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉","ライバル遭遇"],"relationships":[50,48,30,59,50,30,54,45,30,50,45,30,50,46,30,53,47,30,50,51,30,51,45,30,50,47,30,51,51,30,52,53,30,52,47,30,50,46,30,50,47,30,51,49,30,50,52,30,50,45,30,50,47,30,51,49,30,50,49,30]},{"tick":15,"events":["decision:yuki","decisionChosen:yuki:honest","story:p1_05_ren_advice"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉","ライバル遭遇","ユキに本音"],"relationships":[50,48,30,59,50,30,58,45,33,50,45,30,50,46,30,53,47,30,50,51,30,51,45,30,50,47,30,51,51,30,52,53,30,52,49,30,50,46,30,50,47,30,51,49,30,50,53,30,50,45,30,50,47,30,52,49,30,53,49,30]},{"tick":16,"events":["chapter:3","story:p1_06_semifinal"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言"],"relationships":[50,48,30,59,50,30,58,45,33,50,47,30,50,46,30,53,47,30,53,51,30,51,45,30,50,47,30,51,51,30,52,56,30,52,49,30,50,46,30,52,47,30,51,49,30,50,53,30,52,45,30,50,47,30,52,49,30,53,49,30]},{"tick":17,"events":["action:practice:suguri"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言","準決勝突破"],"relationships":[50,48,30,61,50,30,58,45,33,50,47,30,50,46,30,53,47,30,53,51,30,51,45,30,50,49,30,51,51,30,52,56,30,52,49,30,50,46,30,52,47,30,51,49,30,50,53,30,52,45,30,50,47,30,52,49,30,53,49,30]},{"tick":18,"events":["decision:final","decisionChosen:final:minato","story:p1_07_yuki_care"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言","準決勝突破"],"relationships":[50,48,30,61,50,30,58,45,33,50,47,30,50,46,30,54,47,30,53,51,30,51,48,30,50,49,30,51,54,30,52,56,30,52,51,30,50,46,30,52,47,30,51,49,30,50,53,30,52,45,30,50,49,30,53,49,30,53,49,30]},{"tick":19,"events":["story:p1_08_final_prep"],"endingKey":null,"flags":["物語開始","予選前夜","日常期間","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言","準決勝突破","ユキの支え"],"relationships":[50,48,30,61,50,30,61,45,33,50,47,30,50,46,30,54,47,30,53,51,30,51,48,30,50,49,30,51,54,30,52,56,30,52,51,30,50,48,30,52,47,30,51,49,30,50,53,30,52,45,30,50,49,30,53,49,30,53,49,30]},{"tick":20,"events":["story:p1_09_final_signal"],"endingKey":null,"flags":["物語開始","予選前夜","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言","準決勝突破","ユキの支え","決勝前"],"relationships":[50,50,30,61,50,30,62,45,33,50,48,30,50,46,30,54,47,30,53,51,30,51,48,30,50,49,30,51,54,30,52,56,30,52,51,30,50,48,30,52,47,30,51,49,30,53,53,30,52,45,30,50,49,30,53,49,30,56,49,30]},{"tick":21,"events":["match:start:final","matchResult:final:true"],"endingKey":null,"flags":["物語開始","予選前夜","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言","準決勝突破","ユキの支え","決勝前","決勝戦開始"],"relationships":[50,51,30,61,50,30,62,45,33,50,48,30,50,46,30,54,47,30,53,54,30,51,48,30,50,49,30,51,54,30,55,56,30,52,51,30,50,48,30,52,49,30,51,49,30,53,53,30,52,45,30,50,49,30,53,49,30,56,49,30]},{"tick":22,"events":["story:p1_10_victory"],"endingKey":null,"flags":["物語開始","予選前夜","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言","準決勝突破","ユキの支え","決勝前","決勝戦開始","決勝勝利"],"relationships":[50,51,30,61,50,30,62,45,33,50,48,30,50,46,30,54,49,30,53,54,30,51,48,30,50,49,30,52,54,30,55,56,30,52,51,30,50,48,30,52,49,30,51,49,30,53,53,30,52,45,30,50,49,30,53,49,30,56,49,30]},{"tick":23,"events":["story:p1_12_epilogue"],"endingKey":null,"flags":["物語開始","予選前夜","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言","準決勝突破","ユキの支え","決勝前","決勝勝利","勝利"],"relationships":[50,53,30,63,50,30,62,45,33,50,48,30,50,48,30,54,49,30,53,54,30,51,51,30,50,49,30,52,54,30,55,56,30,52,53,30,50,48,30,52,49,30,51,49,30,53,53,30,52,45,30,50,52,30,54,49,30,56,49,30]},{"tick":24,"events":["ending:END-bad-burnout"],"endingKey":"END-bad-burnout","flags":["物語開始","予選前夜","朝練","監督の言葉","ライバル遭遇","ユキに本音","レンの助言","準決勝突破","ユキの支え","決勝前","決勝勝利","勝利","2部フック"],"relationships":[50,55,30,63,50,30,63,45,33,50,49,30,50,50,30,54,49,30,53,57,30,51,51,30,51,49,30,52,54,30,55,56,30,52,53,30,50,48,30,52,49,30,51,49,30,56,53,30,52,45,30,50,52,30,54,49,30,58,49,30]}];

function runGoldenPlaythrough(ctx, seed = 1) {
  let state = engine.createNewGame(ctx, seed);
  const eventsByTick = new Map();
  const snapshotByTick = new Map();
  const addEvent = (tick, label) => {
    if (!eventsByTick.has(tick)) eventsByTick.set(tick, []);
    eventsByTick.get(tick).push(label);
  };
  const record = (tick) => {
    snapshotByTick.set(tick, {
      endingKey: state.endingKey,
      flags: [...state.story.flags],
      relationships: feelingsSnapshot(state),
    });
  };
  record(0);
  const choices = { semi: "cheer", yuki: "honest", final: "minato" };
  let steps = 0;
  while (state.endingKey == null && steps < 160) {
    steps++;
    const resolved = engine.resolveTick(ctx, state);
    state = resolved.state;
    const event = resolved.event;
    const label = resolveEventLabel(event, state);
    if (label) addEvent(event && typeof event.tick === "number" ? event.tick : state.tick, label);
    if (!event) {
      const acted = engine.performAction(ctx, state, { type: "practice", menu: "suguri" });
      assert.equal(acted.ok, true, acted.error);
      addEvent(acted.event.tick, `action:${acted.event.actionType}:${acted.event.menu || ""}`);
      state = acted.state;
      record(state.tick);
      continue;
    }
    if (event.type === "decision") {
      const chosen = engine.chooseDecision(ctx, state, event.decisionId, choices[event.decisionId]);
      assert.equal(chosen.ok, true, chosen.error);
      addEvent(state.tick, `decisionChosen:${event.decisionId}:${choices[event.decisionId]}`);
      state = chosen.state;
      record(state.tick);
      continue;
    }
    if (event.type === "match" && event.stage === "start") {
      const strategy = engine.chooseStrategy(state, "attack");
      assert.equal(strategy.ok, true, strategy.error);
      state = strategy.state;
      for (let round = 0; round < state.match.rounds; round++) {
        const submitted = engine.submitTiming(ctx, state, 100);
        assert.equal(submitted.ok, true, submitted.error);
        state = submitted.state;
      }
      const finished = engine.finishMatch(ctx, state);
      assert.equal(finished.ok, true, finished.error);
      addEvent(state.tick, `matchResult:${event.kind}:${finished.result.won}`);
      state = finished.state;
      record(state.tick);
      continue;
    }
    record(state.tick);
  }
  const ticks = [...snapshotByTick.keys()].sort((a, b) => a - b);
  const golden = ticks.map((tick) => {
    const snap = snapshotByTick.get(tick);
    return {
      tick,
      events: eventsByTick.get(tick) || [],
      endingKey: snap.endingKey,
      flags: snap.flags,
      relationships: snap.relationships,
    };
  });
  return { state, golden, steps };
}

test("seed=1 の固定レシピ進行は tick ごとの golden と完全一致する", () => {
  const ctx = makeCtx();
  const played = runGoldenPlaythrough(ctx, 1);
  assert.deepEqual(played.golden, GOLDEN);
  assert.equal(played.golden.length, 25);
  assert.equal(played.golden[0].tick, 0);
  assert.deepEqual(played.golden[0].events, ["chapter:1", "story:p1_01_opening"]);
  assert.equal(played.golden[24].tick, 24);
  assert.equal(played.golden[24].endingKey, "END-bad-burnout");
  assert.ok(played.golden[24].events.includes("ending:END-bad-burnout"));
  for (const entry of played.golden) {
    assert.equal(entry.relationships.length, 60);
    assert.ok(entry.relationships.every((value) => Number.isInteger(value) && value >= 0 && value <= 100));
  }
  const finalState = played.state;
  assert.equal(finalState.tick, 24);
  assert.equal(finalState.endingKey, "END-bad-burnout");
  assert.deepEqual(finalState.bracket, { region: "won", semi: "won", final: "won" });
  assert.deepEqual(finalState.decisions, { semi: "cheer", yuki: "honest", final: "minato" });
  assert.equal(finalState.matchCount, 3);
  assert.ok(finalState.story.flags.includes("勝利"));
  assert.ok(finalState.story.flags.includes("2部フック"));
  assert.equal(finalState.story.flags.includes("敗北"), false);
  assert.equal(finalState.story.finished, true);
  assert.equal(finalState.match, null);
  assert.ok(finalState.world.log.length >= 20);
  assert.ok(finalState.world.log.length <= engine.RULES.WORLD_LOG_MAX);
});

test("同一 seed・同一入力列は deep equal で入力を破壊せず、別 seed では配置が変わる", () => {
  const ctx = makeCtx();
  const snapshots = {
    data: JSON.stringify(ctx.data),
    content: JSON.stringify(ctx.content),
    cast: JSON.stringify(ctx.cast),
    endings: JSON.stringify(ctx.endings),
  };
  const first = runGoldenPlaythrough(ctx, 1);
  const second = runGoldenPlaythrough(ctx, 1);
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(ctx.data), snapshots.data);
  assert.equal(JSON.stringify(ctx.content), snapshots.content);
  assert.equal(JSON.stringify(ctx.cast), snapshots.cast);
  assert.equal(JSON.stringify(ctx.endings), snapshots.endings);
  const seedOne = engine.createNewGame(ctx, 1);
  const seedTwo = engine.createNewGame(ctx, 2);
  assert.notDeepEqual(seedOne.locations, seedTwo.locations);
  const stateSnapshot = JSON.stringify(seedOne);
  engine.resolveTick(ctx, seedOne);
  assert.equal(JSON.stringify(seedOne), stateSnapshot);
});

// 到達可能性レシピは公開 API のみを順に呼び、state を直接書き換えない。
function restAction() {
  return { type: "rest" };
}

function practiceSuguriAction() {
  return { type: "practice", menu: "suguri" };
}

function talkAtLocation(target) {
  return (state) => ({ type: "talk", place: state.locations[target] });
}

function talkAvoidRoof(target) {
  return (state) =>
    state.locations[target] === "屋上"
      ? restAction()
      : { type: "talk", place: state.locations[target] };
}

function talkNTimesThenRest(target, count) {
  return (state, ctx, actionIndex) =>
    actionIndex < count
      ? { type: "talk", place: state.locations[target] }
      : restAction();
}

function playRecipe(ctx, seed, recipe) {
  let state = engine.createNewGame(ctx, seed);
  const journal = { preludeCount: 0, actionCount: 0, events: [], matches: [] };
  if (recipe.prelude) {
    for (let index = 0; index < recipe.prelude.count; index++) {
      const action = recipe.prelude.action(state, index);
      const acted = engine.performAction(ctx, state, action);
      if (!acted.ok) {
        throw new Error(`prelude action failed at ${index}: ${acted.error}`);
      }
      journal.preludeCount++;
      state = acted.state;
    }
  }
  let actionIndex = 0;
  let steps = 0;
  while (state.endingKey == null && steps < 300) {
    steps++;
    if (recipe.stop && recipe.stop(state, journal)) break;
    const resolved = engine.resolveTick(ctx, state);
    state = resolved.state;
    const event = resolved.event;
    if (!event) {
      const action = recipe.action(state, ctx, actionIndex);
      actionIndex++;
      if (!action) break;
      const acted = engine.performAction(ctx, state, action);
      if (!acted.ok) {
        throw new Error(`action failed at ${actionIndex}: ${acted.error}`);
      }
      journal.actionCount++;
      state = acted.state;
      continue;
    }
    journal.events.push({ type: event.type, stage: event.stage, kind: event.kind });
    if (event.type === "decision") {
      const option =
        typeof recipe.decisions === "function"
          ? recipe.decisions(event.decisionId, state, ctx)
          : recipe.decisions[event.decisionId];
      const chosen = engine.chooseDecision(ctx, state, event.decisionId, option);
      if (!chosen.ok) throw new Error(`decision failed: ${chosen.error}`);
      state = chosen.state;
      continue;
    }
    if (event.type === "match" && event.stage === "start") {
      const policy =
        typeof recipe.match === "function" ? recipe.match(event.kind, state) : recipe.match;
      const started = engine.chooseStrategy(state, policy.strategy);
      if (!started.ok) throw new Error(`strategy failed: ${started.error}`);
      state = started.state;
      while (state.match && state.match.round < state.match.rounds) {
        const submitted = engine.submitTiming(ctx, state, policy.score);
        if (!submitted.ok) throw new Error(`timing failed: ${submitted.error}`);
        state = submitted.state;
      }
      const finished = engine.finishMatch(ctx, state);
      if (!finished.ok) throw new Error(`finish failed: ${finished.error}`);
      journal.matches.push({ kind: event.kind, won: finished.result.won });
      state = finished.state;
      if (recipe.stopAfterMatch && recipe.stopAfterMatch(event.kind, state)) break;
      continue;
    }
    if (event.type === "ending") break;
  }
  const resolved = engine.resolveEnding(ctx, state);
  return { seed, state, resolved, journal };
}

function findReachableRecipe(id, recipe, ctx) {
  const seeds = recipe.seeds ?? [recipe.seed ?? 1];
  const attempts = [];
  for (const seed of seeds) {
    const result = playRecipe(ctx, seed, recipe);
    const key = result.resolved ? result.resolved.key : null;
    if (key === id) return result;
    attempts.push({ seed, resolved: key });
  }
  assert.fail(`${id} に到達できません: ${JSON.stringify(attempts)}`);
}

const SILENT_DODGE = { semi: "silent", yuki: "dodge", final: "minato" };
const PROVOKE_DODGE = { semi: "provoke", yuki: "dodge", final: "minato" };
const CHEER_DODGE = { semi: "cheer", yuki: "dodge", final: "minato" };
const SILENT_HONEST = { semi: "silent", yuki: "honest", final: "minato" };
const WIN_ATTACK = { strategy: "attack", score: 100 };
const WIN_BOND = { strategy: "bond", score: 100 };
const LOSE_GUARD = { strategy: "guard", score: 0 };
const FINAL_ONLY = (kind) => kind === "final";

function senaRomanceRecipe(talkCount, match, seed = 106) {
  return {
    seed,
    prelude: {
      count: 24 + talkCount,
      action: (state, index) =>
        index < 24 ? restAction() : { type: "talk", place: state.locations.sena },
    },
    decisions: SILENT_DODGE,
    match,
    action: restAction,
  };
}

const RECIPES = {
  "END-true-five": {
    seed: 1,
    meta: { clears: 1 },
    decisions: SILENT_DODGE,
    match: WIN_ATTACK,
    action: restAction,
  },
  "END-hidden-observer": {
    seed: 3,
    decisions: SILENT_DODGE,
    match: WIN_BOND,
    action: (state) =>
      state.locations.player === "屋上"
        ? restAction()
        : { type: "talk", place: state.locations.minato },
  },
  "END-hidden-notebook": {
    seed: 1,
    prelude: { count: 15, action: talkAtLocation("sena") },
    decisions: SILENT_HONEST,
    match: WIN_BOND,
    action: talkAtLocation("sena"),
  },
  "END-bad-burnout": {
    seed: 1,
    decisions: SILENT_DODGE,
    match: LOSE_GUARD,
    action: practiceSuguriAction,
  },
  "END-bad-broken": {
    seed: 3,
    decisions: PROVOKE_DODGE,
    match: LOSE_GUARD,
    action: restAction,
  },
  "END-bad-alone": {
    seed: 1,
    prelude: { count: 1, action: restAction },
    stop: () => true,
    decisions: SILENT_DODGE,
    match: LOSE_GUARD,
    action: restAction,
  },
  "END-champion-minato-rooftop": {
    seed: 38,
    decisions: SILENT_DODGE,
    match: WIN_BOND,
    action: talkAvoidRoof("minato"),
  },
  "END-champion-sena-romance": senaRomanceRecipe(24, WIN_BOND),
  "END-champion-akagi-rematch": {
    seed: 146,
    decisions: SILENT_DODGE,
    match: WIN_BOND,
    action: talkAvoidRoof("akagi"),
  },
  "END-champion-minato-bond": {
    seed: 1,
    decisions: SILENT_DODGE,
    match: WIN_BOND,
    action: talkAvoidRoof("minato"),
  },
  "END-champion-sena-warm": {
    seed: 1,
    decisions: SILENT_HONEST,
    match: WIN_ATTACK,
    action: restAction,
  },
  "END-champion-akagi-rival": {
    seed: 1,
    decisions: CHEER_DODGE,
    match: WIN_ATTACK,
    action: restAction,
  },
  "END-champion-kurogane-trust": {
    seed: 14,
    decisions: SILENT_DODGE,
    match: WIN_BOND,
    action: talkAvoidRoof("kurogane_jr"),
  },
  "END-finalist-sena-romance-deep": senaRomanceRecipe(24, LOSE_GUARD),
  "END-finalist-kurogane-word": {
    seed: 14,
    decisions: SILENT_DODGE,
    match: LOSE_GUARD,
    action: talkAvoidRoof("kurogane_jr"),
  },
  "END-finalist-minato-bond": {
    seed: 1,
    decisions: SILENT_DODGE,
    match: LOSE_GUARD,
    action: talkAvoidRoof("minato"),
  },
  "END-finalist-sena-romance": senaRomanceRecipe(21, LOSE_GUARD),
  "END-finalist-sena-warm": {
    seed: 1,
    decisions: SILENT_DODGE,
    match: LOSE_GUARD,
    action: restAction,
  },
  "END-finalist-akagi-rival": {
    seed: 7,
    decisions: CHEER_DODGE,
    match: LOSE_GUARD,
    action: talkNTimesThenRest("akagi", 1),
    stopAfterMatch: FINAL_ONLY,
  },
  "END-finalist-kurogane-trust": {
    seed: 10,
    decisions: SILENT_DODGE,
    match: LOSE_GUARD,
    action: talkNTimesThenRest("kurogane_jr", 7),
    stopAfterMatch: FINAL_ONLY,
  },
  "END-champion-none": {
    seed: 1,
    decisions: SILENT_DODGE,
    match: WIN_ATTACK,
    action: restAction,
  },
  "END-finalist-none": {
    seed: 1,
    decisions: SILENT_DODGE,
    match: LOSE_GUARD,
    action: restAction,
    stopAfterMatch: FINAL_ONLY,
  },
};

test("endings.registry の全 ID は公開 API のみの独立したプレイ戦略レシピで resolveEnding に到達する", () => {
  const registryIds = Object.keys(ENDINGS.registry).sort();
  assert.ok(registryIds.length >= 18);
  assert.deepEqual(Object.keys(RECIPES).sort(), registryIds, "全 registry ID にレシピがある");
  for (const id of registryIds) {
    const recipe = RECIPES[id];
    const ctx = makeCtx(recipe.meta || {});
    const result = findReachableRecipe(id, recipe, ctx);
    assert.ok(result.resolved, `${id} が解決される`);
    assert.equal(result.resolved.key, id);
    assert.equal(result.resolved.entry.id, id);
    assert.ok(result.journal.events.length > 0 || result.journal.preludeCount > 0, `${id} が進行している`);
  }
});

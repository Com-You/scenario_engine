"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RandomSelector, createRng } = require("../scenario_runtime.js");
const { StoryRun, TendencySelector, checkStory, countChoices, replay, turningPoints } = require("../story_runtime.js");

const STORY = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/stories/part1_week.json"), "utf8"));
const LOVES = ["love_player_sena", "love_player_akagi", "love_player_ren", "love_ren_sena"];

async function play(seed, selector = new RandomSelector(createRng(seed + 1000))) {
  const run = new StoryRun({ story: STORY, selector, seed });
  return { run, log: await run.play() };
}

test("同梱の物語は形が正しく、壊れた参照は拒否する", () => {
  checkStory(STORY);
  const broken = structuredClone(STORY);
  broken.scenes[0].options[0].when = { all: ["no_such_flag"] };
  broken.endings.at(-1).when = { all: ["voice"] };
  assert.throws(() => checkStory(broken), /no_such_flag[\s\S]*最後の結末/);
});

test("同じシードなら同じ話になり、乱数で回すとすべての結末に届く", async () => {
  assert.deepEqual((await play(3)).log, (await play(3)).log);
  const seen = new Set();
  for (let seed = 0; seed < 800; seed++) {
    const { run, log } = await play(seed);
    const ending = log.find((e) => e.kind === "ending").id;
    seen.add(`${ending}/${run.state.result}`);
    // 7日分の場面が日付順に並び、恋人がいる周は「ばらばら」の結末にならない
    const days = log.filter((e) => e.kind === "scene").map((e) => e.day);
    assert.deepEqual(days, [...days].sort((a, b) => a - b));
    assert.equal(new Set(days).size, 7);
    if (LOVES.some((flag) => run.state.flags.has(flag))) assert.notEqual(ending, "broken");
  }
  assert.equal(seen.size, STORY.endings.length * 2);
});

test("選ぶ役には、本人の事情と、本人がいた場面の記憶だけを渡す", async () => {
  const requests = [];
  const base = new RandomSelector(createRng(5));
  await play(5, { pick: (request) => { requests.push(request); return base.pick(request); } });
  const secrets = STORY.cast.map((c) => c.secret);
  for (const request of requests) {
    assert.equal(secrets.filter((s) => request.instruction.includes(s)).length, 1);
    assert.ok(request.options.length <= 9);
  }
  // 火曜の控室の裏にハヤトはいない
  const hidden = STORY.scenes.find((s) => s.id === "tue_wrist").options.map((o) => o.memory);
  const mine = requests.filter((r) => r.instruction.startsWith("物語の登場人物ハヤト"));
  assert.ok(mine.length > 5);
  assert.ok(mine.every((r) => !hidden.some((m) => r.question.includes(m))));
});

test("SLMが失敗しても、乱数で最後まで進む", async () => {
  const { run, log } = await play(1, { pick: async () => { throw new Error("接続できない"); } });
  assert.equal(run.counts.slm, 0);
  assert.ok(run.counts.fallback > 20);
  assert.ok(log.some((e) => e.kind === "ending"));
});

/** 人が選ぶ画面と同じように、1場面ずつ進める。 */
async function stepThrough(seed, extras = {}) {
  const selector = new RandomSelector(createRng(seed));
  const run = new StoryRun({ story: STORY, selector, seed });
  const path = [];
  for (let turn = run.nextScene(); turn; turn = run.nextScene()) {
    run.apply(extras[turn.scene.id] || {});
    const entry = await run.act(turn, await run.pickOption(turn));
    path.push([entry.id, entry.option, entry.response].filter(Boolean));
  }
  run.finish();
  return { run, path };
}

test("記録した道筋から同じ物語を作り直せ、途中までの記録なら次の場面の手前で止まる", async () => {
  const selector = new RandomSelector(createRng(1));
  for (let seed = 1; seed <= 30; seed++) {
    const extras = { tue_wrist: { stats: { form: 4 } } };
    const { run, path } = await stepThrough(seed, extras);
    const again = await replay({ story: STORY, selector, seed, path, extras });
    assert.deepEqual(again.log, run.log);
    const half = await replay({ story: STORY, selector, seed, path: path.slice(0, 8), extras });
    assert.equal(half.nextScene().scene.id, path[8][0]);
    assert.ok(turningPoints(run).length > 0);
  }
});

test("ゲームの試合で決めた勝ち負けは、調子の点より優先し、作り直しても変わらない", async () => {
  for (const result of ["win", "lose"]) {
    for (let seed = 1; seed <= 20; seed++) {
      const extras = { sun_final: { result } };
      const { run, path } = await stepThrough(seed, extras);
      assert.equal(run.state.result, result);
      const again = await replay({ story: STORY, selector: new RandomSelector(createRng(1)), seed, path, extras });
      assert.equal(again.state.result, result);
    }
  }
});

test("3つの試合は、どの周でも1回ずつ、試合の始まる行を1つだけ持つ", async () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { run } = await stepThrough(seed);
    const bridges = run.log.filter((e) => e.kind === "bridge");
    assert.deepEqual(bridges.map((b) => b.id), ["region_match", "semi_match", "final_match"]);
    for (const bridge of bridges) assert.equal(bridge.lines.filter((l) => l.duel).length, 1);
  }
});

test("SLMにつながないときは、SLMが多く選んだ行動ほど出やすい", async () => {
  const { plays } = JSON.parse(fs.readFileSync(path.join(__dirname, "../../sample_game/week/plays.json"), "utf8"));
  for (const p of plays) {
    const run = await replay({ story: STORY, selector: new RandomSelector(createRng(1)), seed: p.seed, path: p.path });
    assert.deepEqual([run.ending.id, run.state.result], [p.ending, p.result]);
  }
  const counts = countChoices(plays);
  const selector = new TendencySelector(counts, createRng(4));
  let obey = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const { log } = await play(seed, selector);
    if (log.find((e) => e.id === "wed_menu").option === "obey") obey += 1;
  }
  assert.ok(obey > 25, `ユキが黙って引き受けたのは60周中${obey}周`);
});

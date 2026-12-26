"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RandomSelector, createRng } = require("../scenario_runtime.js");
const { StoryRun, checkStory } = require("../story_runtime.js");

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

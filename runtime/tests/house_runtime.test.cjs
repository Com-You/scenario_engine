"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { RandomSelector, createRng } = require("../scenario_runtime.js");
const { Night, checkHouse, matches } = require("../house_runtime.js");
const story = require("../../data/stories/zero_knock.json");

const ALL = story.facts.map((f) => f.id);
const act = (id) => story.acts.find((a) => a.id === id);
const make = (options = {}) => new Night({ story, selector: new RandomSelector(createRng(1)), seed: 1, facts: new Set(["letter"]), ...options });

/** この時間に起きることを、行動の id で決める。 */
function set(night, ...ids) {
  night.now = ids.map(act);
  return night;
}

test("物語の形が正しく、壊れた物語は断る", () => {
  checkHouse(story);
  const broken = structuredClone(story);
  broken.acts[0].place = "nowhere";
  broken.fates[0].when = { flags: ["never"] };
  assert.throws(() => checkHouse(broken), /人か場所が不正[\s\S]*立つことのない印/);
});

test("見ていない部屋の出来事は、入った部屋の内容に出てこない", () => {
  const night = set(make(), "r_tea", "k_phone");
  const visit = night.enter("kitchen");
  assert.deepEqual([visit.scenes, visit.present, visit.traces, visit.facts], [[], [], [], []]);
  // それでも状態は進む
  assert.equal(night.state.vars.bond, story.start_vars.bond + 2);
});

test("見ていない出来事は、残った跡と本人の話で、一度ずつ伝わる", () => {
  const night = set(make(), "r_tea");
  night.enter("kitchen");
  night.advance();
  assert.deepEqual(night.news("akari").lines, act("r_tea").told.akari);
  assert.equal(night.news("akari"), null);
  assert.deepEqual(set(night).enter("ume").traces, [act("r_tea").trace]);
  assert.deepEqual(set(night).enter("ume").traces, []);
});

test("その場で見た出来事は、あとで聞かされない", () => {
  const night = set(make(), "r_tea");
  assert.deepEqual(night.enter("ume").present.sort(), ["akari", "riku"]);
  night.advance();
  assert.equal(night.news("akari"), null);
  assert.equal(night.news("riku"), null);
});

test("物音は、別の部屋にいるときだけ聞こえる", () => {
  const night = set(make(), "k_phone");
  assert.deepEqual(night.sounds("irori"), [act("k_phone").sound]);
  assert.deepEqual(night.sounds("genkan"), []);
});

test("隠し事に居合わせると止まり、出ていった人とは話せない", () => {
  const night = set(make(), "k_ledger");
  const visit = night.enter("storage");
  assert.deepEqual(visit.scenes[0].lines, act("k_ledger").caught.lines);
  assert.deepEqual(visit.present, []);
  assert.deepEqual(visit.facts, ["debt"]);
  assert.equal(night.state.flags.has("ledger_taken"), false);
});

test("断られた話は、同じ時間には言えず、次の時間にまた言える", () => {
  const night = make();
  const talk = night.talks("sumie").find((t) => t.id === "t_s_sayo");
  assert.equal(night.say(talk).cold, true);
  assert.equal(night.talks("sumie").includes(talk), false);
  night.advance();
  night.state.trust.sumie = talk.need;
  assert.ok(night.talks("sumie").includes(talk));
  assert.deepEqual(night.say(talk).facts, ["sayo"]);
});

test("わかったことは次の夜に残り、ほかは元に戻る", () => {
  const facts = new Set(["letter"]);
  const first = make({ facts });
  first.say(story.talks.find((t) => t.id === "t_h_stone"));
  const second = make({ facts });
  assert.ok(second.state.facts.has("sayo"));
  assert.equal(second.state.trust.hina, 0);
  assert.deepEqual(second.state.vars, story.start_vars);
});

test("保存した夜から、同じ状態で続けられる", async () => {
  const night = make();
  for (let i = 0; i < 3; i++) { await night.plan(); night.enter("irori"); night.advance(); }
  const saved = JSON.parse(JSON.stringify(night.save()));
  const again = make({ facts: night.state.facts, saved });
  assert.deepEqual(again.save(), saved);
  assert.deepEqual(again.omens(), night.omens());
});

const CAUSE = {
  letter: (s) => s.flags.add("letter_given"), fire: (s) => s.flags.add("fire_risk"), lockout: (s) => { s.vars.suspect = 9; },
  snow: (s) => { s.vars.resolve = 9; }, car: (s) => { s.flags.add("car_ready"); s.vars.panic = 9; },
};

test("0時の出来事は、その場にいて事情を知っていれば防げ、離れていれば防げない", () => {
  for (const fate of story.fates) {
    const at = (facts, place) => {
      const night = make({ facts: new Set(facts) });
      CAUSE[fate.id](night.state);
      assert.ok(night.omens().includes(fate.omen), fate.id);
      return night.midnight(place);
    };
    const saved = at(ALL, fate.place);
    assert.equal(saved.events[0].kind, "saved", fate.id);
    assert.equal(saved.victim, null, fate.id);
    const elsewhere = fate.place === "irori" ? "kitchen" : "irori";
    const away = at(ALL, elsewhere);
    assert.deepEqual([away.events[0].kind, away.victim], ["away", fate.victim], fate.id);
    assert.deepEqual(away.events[0].facts, [], fate.id);
    if (fate.fail) assert.equal(at(["letter"], fate.place).victim, fate.victim, fate.id);
  }
});

test("誰も死なない夜の0時に玄関にいると、戸を叩く人がわかる", () => {
  const quiet = (place) => { const n = make(); n.state.vars.resolve = 0; return n.midnight(place); };
  assert.deepEqual(quiet("genkan").events[0].facts, ["ringer"]);
  assert.deepEqual(quiet("irori").events[0].facts, []);
});

test("手帳がうまり、22時を過ぎたときだけ、みんなを集められる", () => {
  const night = make({ facts: new Set(ALL) });
  assert.equal(night.canGather(), false);
  while (night.state.hour < story.end - 1) night.advance();
  assert.equal(night.canGather(), true);
  assert.equal(make({ facts: new Set(ALL.slice(1)), saved: night.save() }).canGather(), false);
});

test("その後の話は、最後の夜の関係で変わる", () => {
  const night = make({ facts: new Set(ALL) });
  const before = night.epilogue().map((p) => p.lines);
  night.apply({ vars: { suspect: 9, bond: 9 }, flags: ["kurobe_told"] });
  const after = night.epilogue().map((p) => p.lines);
  for (const i of [0, 1, 2]) assert.notDeepEqual(before[i], after[i]);
  assert.equal(matches(null, night.state), true);
});

test("選択器には、本人が関わった出来事だけを渡す", async () => {
  const asked = [];
  const night = make({ selector: { pick: async (r) => { asked.push(r); return 0; } } });
  set(night, "r_tea").enter("kitchen");
  night.advance();
  await night.plan();
  const of = (name) => asked.find((r) => r.instruction.includes(`登場人物${name}の`));
  const hint = act("r_tea").hint;
  assert.ok(!of("黒部") || !of("黒部").question.includes(hint));
  assert.ok(["陸", "灯里"].some((n) => of(n) && of(n).question.includes(hint)));
});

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

test("同じ行動は、書き方を変えて見せ、尽きたら短く言い換える", () => {
  const shown = {};
  const see = () => set(make({ shown }), "r_tea").enter("ume").scenes[0].lines;
  const { lines, takes } = act("r_tea");
  assert.deepEqual([see(), see(), see()], [lines, ...takes]);
  assert.deepEqual(see().map((l) => l.text), [`陸が、${act("r_tea").hint}。前の夜にも見た。`]);
});

test("一つの部屋で重なる行動は2つまでで、内緒の行動には誰も居合わせない", async () => {
  for (let seed = 1; seed <= 60; seed++) {
    const night = make({ seed });
    for (; night.state.hour <= story.end; night.advance()) {
      const now = await night.plan();
      for (const place of story.places) {
        const here = now.filter((a) => a.place === place.id);
        // 眠ってしまったひなだけは、行き場がなければ3つ目になる
        assert.ok(here.filter((a) => a.id !== "h_sleep").length <= 2, `${seed}: ${here.map((a) => a.id)}`);
        assert.ok(here.length <= 1 || !here.some((a) => a.private), `${seed}: ${here.map((a) => a.id)}`);
      }
      night.enter(null);
    }
  }
});

test("同じ部屋で2つのことが起きると、つなぎの一文が入る", () => {
  const { scenes } = set(make(), "s_mend", "h_draw").enter("irori");
  assert.ok(story.flow.joins.includes(scenes[1].lines[0].text));
});

test("外へ出ないと約束した灯里は、その夜、雪の中へ出ていかない", () => {
  const night = make({ facts: new Set(ALL) });
  night.state.vars.resolve = 9;
  assert.ok(night.coming().some((f) => f.id === "snow"));
  night.say(story.talks.find((t) => t.id === "t_a_stay"));
  assert.ok(!night.coming().some((f) => f.id === "snow"));
});

test("別れぎわの一言は、親しさで変わる", () => {
  const night = make();
  const among = (tier, lines) => story.flow.part.riku[tier].some((x) => JSON.stringify(night.fit(x)) === JSON.stringify(lines));
  assert.ok(among(0, night.part("riku")));
  night.state.trust.riku = 9;
  assert.ok(among(2, night.part("riku")));
});

const talk = (id) => story.talks.find((t) => t.id === id);
const fate = (id) => story.fates.find((f) => f.id === id);
const at = (night, place, ...present) => Object.assign(night.state, { place, present: new Set(present) }) && night;

test("地の文に出てくる物は、その物がある部屋でだけ使える", () => {
  const broken = structuredClone(story);
  broken.talks.find((t) => t.id === "t_r_akari").lines.push({ text: "陸は、棚から瓶を出した。" });
  assert.throws(() => checkHouse(broken), /t_r_akari: 「棚」は/);
  const lines = (place) => at(make({ facts: new Set(ALL) }), place, "riku").say(talk("t_r_akari")).lines.map((l) => l.text).join("");
  assert.match(lines("kitchen"), /棚から蜂蜜/);
  assert.doesNotMatch(lines("genkan"), /棚/);
});

test("本人の前でその人の話はせず、人目があれば切り出せないとわかる", () => {
  const night = make({ facts: new Set(ALL) });
  at(night, "ume", "riku", "akari");
  assert.ok(!night.talks("riku").includes(talk("t_r_akari")));
  at(night, "ume", "riku");
  assert.ok(night.talks("riku").includes(talk("t_r_akari")));
  const early = make({ facts: new Set(["letter", "sayo"]) });
  assert.equal(at(early, "ume", "akari", "riku").hushed("akari"), true);
  assert.equal(at(early, "ume", "akari").hushed("akari"), false);
});

test("もう本人が知っていることは、言えなくなる", () => {
  const night = at(make({ facts: new Set(ALL) }), "kitchen", "riku");
  night.say(talk("t_r_akari"));
  assert.ok(night.state.flags.has("riku_knows"));
  const other = at(make({ facts: new Set(ALL) }), "kitchen", "riku");
  other.apply({ flags: ["riku_knows"] });
  assert.ok(!other.talks("riku").includes(talk("t_r_akari")));
});

test("手帳には聞いたことだけを書き、新しい中身は書き足し、おおまかな話は重ねない", () => {
  const texts = {};
  const night = make({ texts });
  night.say(talk("t_h_stone"));
  assert.equal(texts.sayo.length, 1);
  assert.doesNotMatch(texts.sayo[0], /十九歳/);
  night.state.trust.sumie = 9;
  night.say(talk("t_s_sayo"));
  assert.match(texts.sayo[1], /十九歳/);
  const reverse = {};
  const later = make({ texts: reverse });
  later.state.trust.sumie = 9;
  later.say(talk("t_s_sayo"));
  later.learn(["sayo"]);
  assert.equal(reverse.sayo.length, 1);
});

test("届く言葉は、知っているか親しいときだけ選べる", () => {
  const night = make();
  const snow = fate("snow");
  assert.ok(night.pleas(snow).every((p) => !p.ok));
  assert.equal(night.confront(snow, night.pleas(snow)[0]).why, snow.lack);
  const wise = make({ facts: new Set(ALL) });
  const right = wise.pleas(snow).find((p) => p.ok);
  const wrong = wise.pleas(snow).find((p) => !p.ok);
  assert.equal(wise.confront(snow, wrong).why, story.missed);
  assert.equal(make({ facts: new Set(ALL) }).confront(snow, right).kind, "saved");
});

test("止めた人は、そのあと同じ夜に同じことをしない", () => {
  const night = make({ facts: new Set(ALL) });
  CAUSE.snow(night.state);
  night.confront(fate("snow"), night.pleas(fate("snow")).find((p) => p.ok));
  assert.ok(!night.coming().some((f) => f.id === "snow"));
});

test("何が効いたかは、したことを取り消して確かめる", () => {
  const night = make({ facts: new Set(ALL) });
  night.apply({ vars: { resolve: 9 } });
  night.say(talk("t_a_stay"));
  night.say(talk("t_h_play"));
  assert.deepEqual(night.causes().map((c) => [c.id, c.by.map((b) => b.say)]), [["snow", [talk("t_a_stay").say]]]);
  // 放っておいても起きなかったことは、手柄にしない
  const calm = make({ facts: new Set(ALL) });
  calm.say(talk("t_a_stay"));
  assert.deepEqual(calm.causes(), []);
  const saved = JSON.parse(JSON.stringify(night.save()));
  assert.deepEqual(make({ facts: new Set(ALL), saved }).causes(), night.causes());
});

test("最後の問いには、答えを1つ含む4つの項目を見せる", () => {
  for (const step of story.finale.steps) {
    for (let seed = 1; seed <= 20; seed++) {
      const list = make({ seed }).evidence(step);
      assert.equal(new Set(list).size, 4);
      assert.ok(list.includes(step.answer) && !list.some((id) => step.near.includes(id)));
    }
  }
});

test("その後の話は、戸を開けた人で変わる", () => {
  const after = story.finale.doorChoices.filter((id) => !story.finale.doorNo[id]).map((id) => {
    const night = make({ facts: new Set(ALL) });
    night.state.flags.add(`opened_${id}`);
    return JSON.stringify(night.epilogue());
  });
  assert.equal(new Set(after).size, after.length);
});

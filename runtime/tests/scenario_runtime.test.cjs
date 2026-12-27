"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HttpSelector, RandomSelector, RelationState, Session, createRng } =
  require("../scenario_runtime.js");

const PACK = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../../data/packs/classroom/pack.json"), "utf8")
);

/** すべての場面と行動に2件ずつ候補がある、試験用の候補集。 */
function statusesOf(pack) {
  const bonds = pack.relations.bonds || [];
  return ["free", ...bonds.map((x) => x.id), ...(bonds.some((x) => x.exclusive) ? ["taken"] : [])];
}

function fullLibrary(change, base = PACK) {
  const pack = structuredClone(base);
  if (change) change(pack);
  const candidates = [];
  const state = new RelationState(pack, { feelings: {}, bonds: [] });
  for (const a of pack.cast) for (const b of pack.cast) {
    if (a.id === b.id) continue;
    const third = pack.cast.find((c) => c.id !== a.id && c.id !== b.id).id;
    for (const band of pack.relations.bands) for (const status of statusesOf(pack)) {
      state.feelings[`${a.id}>${b.id}`] = band.min;
      state.bonds = new Map(
        status === "free" ? [] : [[
          [a.id, status === "taken" ? third : b.id].sort().join("+"),
          status === "taken" ? pack.relations.bonds.find((x) => x.exclusive).id : status,
        ]]
      );
      for (const previous of [null, ...[...pack.acts, ...(pack.events || [])].map((x) => x.id)]) {
        for (const act of state.allowed(a.id, b.id, previous)) for (const n of [1, 2]) {
          candidates.push({
            id: `c${candidates.length}`, kind: "line", scene: pack.scene.id, speaker: a.id,
            to: b.id, previous, band: band.id, status, act: act.id, text: `${act.label}${n}`,
          });
        }
      }
    }
    for (const stage of pack.odd_replies) candidates.push({
      id: `o${candidates.length}`, kind: "odd", scene: pack.scene.id, speaker: a.id, to: b.id,
      stage: stage.id, text: stage.label,
    });
  }
  return { version: 1, pack, candidates };
}

/** 分類では指定した行動を選び、返事では先頭を選ぶ。null は「どれにも当たらない」。 */
function scripted(label) {
  return {
    requests: [],
    async pick(request) {
      this.requests.push(request);
      if (request.purpose === "reply") return 0;
      return label === null ? -1 : request.options.findIndex((o) => o.startsWith(`${label}（`));
    },
  };
}

function newSession(options = {}) {
  const session = new Session({ library: fullLibrary(), selector: scripted("話しかける"), seed: 1, ...options });
  session.start();
  return session;
}

test("同じ種なら同じ物語、違う種なら違う物語になる", async () => {
  const play = async (seed) => {
    const session = newSession({ seed, selector: new RandomSelector(createRng(seed)) });
    while (!session.finished) await session.say("やあ", "natsume");
    return JSON.stringify(session.log);
  };
  assert.equal(await play(1), await play(1));
  assert.notEqual(await play(1), await play(2));
});

test("表示する文章は候補集・設定パック・入力のどれかにある", async () => {
  const library = fullLibrary();
  const known = new Set(library.candidates.map((c) => c.text));
  for (const t of [PACK.silence, PACK.flow.opening, "やあ", ...PACK.endings.map((e) => e.text)]) known.add(t);
  for (let seed = 1; seed <= 30; seed++) {
    const session = newSession({ library, seed, selector: new RandomSelector(createRng(seed)) });
    while (!session.finished) await session.say("やあ", "takashi");
    for (const event of session.log) assert.ok(known.has(event.text), event.text);
  }
});

test("返事の候補は、今の関係と直前の行動に合うものだけになる", async () => {
  for (let seed = 1; seed <= 50; seed++) {
    const session = newSession({ seed, selector: new RandomSelector(createRng(seed)) });
    const original = session.shortlist.bind(session);
    session.shortlist = (speaker, to, previous) => {
      const list = original(speaker, to, previous);
      const { lines, available } = list;
      const selectable = available.map((i) => lines[i]);
      assert.ok(selectable.length >= 1 && lines.length <= 9);
      for (const c of lines) {
        assert.deepEqual(
          [c.speaker, c.to, c.previous, c.band, c.status],
          [speaker, to, previous, session.state.band(speaker, to), session.state.status(speaker, to)]
        );
      }
      const isUsed = selectable.filter((c) => session.used.has(c.id)).length;
      assert.ok(isUsed === 0 || isUsed === selectable.length, "未使用があるのに使用済みを選べた");
      return list;
    };
    while (!session.finished) await session.say("やあ", "natsume");
  }
});

test("自由入力は選ばれた行動として関係に反映され、相手が返事をする", async () => {
  const session = newSession({ selector: scripted("ほめる") });
  session.state.feelings["natsume>player"] = 50;
  session.state.feelings["player>natsume"] = 50;
  session.othersMove = async () => {};
  const events = await session.say("その髪型いいね", "natsume");
  assert.deepEqual(events.map((e) => e.kind), ["input", "line"]);
  assert.equal(events[0].act, "praise");
  assert.equal(events[1].previous, "praise");
  const reply = PACK.acts.find((a) => a.id === events[1].act);
  assert.equal(session.state.feelings["natsume>player"], 50 + 9 + reply.self_delta);
});

test("変な入力が続くと、聞き返す、呆れる、ブチギレるの順に進んで関係が下がる", async () => {
  const session = newSession({ selector: scripted(null) });
  session.othersMove = async () => {};
  session.state.feelings["natsume>player"] = 60;
  const stages = [];
  const values = [];
  for (let i = 0; i < 4; i++) {
    const events = await session.say("ぬるぽガガガ", "natsume");
    stages.push(events.at(-1).stage);
    values.push(session.state.feelings["natsume>player"]);
  }
  assert.deepEqual(stages, ["ask_back", "fed_up", "furious", "furious"]);
  assert.deepEqual(values, [60, 56, 36, 16]);
});

test("まともな入力をはさむと、変な入力の段階は最初に戻る", async () => {
  const selector = scripted(null);
  const session = newSession({ selector });
  session.othersMove = async () => {};
  await session.say("ぬるぽ", "natsume");
  selector.pick = scripted("話しかける").pick.bind({ requests: [] });
  await session.say("今日は暑いね", "natsume");
  selector.pick = scripted(null).pick.bind({ requests: [] });
  const events = await session.say("ぬるぽ", "natsume");
  assert.equal(events.at(-1).stage, "ask_back");
});

test("公序良俗に反する入力はSLMに渡さず、決まった一言で返して関係を変えない", async () => {
  const selector = scripted("話しかける");
  const session = newSession({ selector });
  session.othersMove = async () => {};
  const before = session.state.snapshot();
  const events = await session.say("お前なんか 死 ね", "natsume");
  assert.deepEqual(events.map((e) => [e.kind, e.text]).at(-1), ["blocked", PACK.blocked.reply]);
  assert.deepEqual(session.state.snapshot(), before);
  assert.equal(selector.requests.length, 0);
});

test("SLMが失敗しても範囲外を返しても、乱数で選んで話を続ける", async () => {
  for (const pick of [async () => { throw new Error("時間切れ"); }, async () => 99, async () => 1.5]) {
    const session = newSession({ selector: { pick } });
    while (!session.finished) await session.say("やあ", "natsume");
    assert.equal(session.stats.slm, 0);
    assert.ok(session.stats.fallback > 0);
    assert.equal(session.log.at(-1).kind, "ending");
  }
});

test("候補が無い場面では黙り、関係を変えず、足りない場面を知らせる", async () => {
  const library = { ...fullLibrary(), candidates: [] };
  const misses = [];
  const session = newSession({ library, onMiss: (slot) => misses.push(slot) });
  session.othersMove = async () => {};
  const events = await session.say("やあ", "natsume");
  assert.equal(events.at(-1).kind, "silence");
  assert.equal(misses[0].previous, "chat");
  assert.equal(session.stats.silence, 1);
});

test("話しかけられたら、次の入力はその行動への返事として分類する", async () => {
  const selector = scripted("告白を受け入れる");
  const session = newSession({ selector });
  session.othersMove = async () => {};
  session.pending = { from: "natsume", act: "confess" };
  session.state.feelings["player>natsume"] = 90;
  const events = await session.say("私も好き", "natsume");
  assert.equal(events[0].act, "accept_love");
  assert.equal(events.length, 1);
  assert.ok(session.state.bond("player", "natsume") === "lovers");
});

test("松は結末まで、竹は必ず通る場面まで、梅は始まりだけを固定する", async () => {
  const seen = {};
  for (const tier of ["matsu", "take", "ume"]) {
    const library = fullLibrary((pack) => { pack.flow.tier = tier; });
    const endings = new Set();
    let beats = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const session = newSession({ library, seed, selector: new RandomSelector(createRng(seed)) });
      while (!session.finished) await session.say("やあ", "natsume");
      endings.add(session.log.at(-1).id);
      beats += session.log.filter((e) => e.kind === "narration" && e.text === PACK.flow.beats[0].text).length;
    }
    seen[tier] = [beats, endings.size > 1];
    if (tier === "matsu") assert.deepEqual([...endings], ["tn_lovers"]);
  }
  assert.deepEqual(seen, { matsu: [40, false], take: [40, true], ume: [0, true] });
});

test("端末とサーバーは設定の mode だけで切り替わり、同じ形で尋ねる", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push([url, JSON.parse(init.body)]);
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"n": 2}' } }] }) };
  };
  const config = {
    device: { base_url: "http://127.0.0.1:1234/v1", model: "small" },
    server: { base_url: "https://game.example/v1/", model: "large" },
  };
  config.device.method = config.server.method = "json";
  const request = { instruction: "s", question: "q", options: ["a", "b"], available: [0, 1], allowNone: false, temperature: 0 };
  for (const mode of ["device", "server"]) {
    assert.equal(await new HttpSelector({ ...config, mode }, fakeFetch).pick(request), 1);
  }
  assert.deepEqual(calls.map((c) => [c[0], c[1].model]), [
    ["http://127.0.0.1:1234/v1/chat/completions", "small"],
    ["https://game.example/v1/chat/completions", "large"],
  ]);
  assert.deepEqual({ ...calls[0][1], model: "" }, { ...calls[1][1], model: "" });
});

test("SLMの接続口は、選択肢にない番号・HTTPエラー・時間切れを失敗にする", async () => {
  const config = { mode: "device", device: { base_url: "http://x/v1", model: "m", timeout_ms: 20 } };
  const request = { instruction: "", question: "", options: ["a"], available: [0], allowNone: true, noneLabel: "なし", temperature: 0 };
  const answer = (content) => async () => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) });
  assert.equal(await new HttpSelector(config, answer('{"n": 0}')).pick(request), -1);
  await assert.rejects(new HttpSelector(config, answer('{"n": 5}')).pick(request));
  await assert.rejects(new HttpSelector(config, answer("こんにちは")).pick(request));
  await assert.rejects(new HttpSelector(config, async () => ({ ok: false, status: 500 })).pick(request));
  const hang = (url, init) => new Promise((_, reject) =>
    init.signal.addEventListener("abort", () => reject(new Error("abort"))));
  await assert.rejects(new HttpSelector(config, hang).pick(request));
});

test("不正な接続設定・候補集・入力は受け付けない", async () => {
  assert.throws(() => new HttpSelector({ mode: "cloud" }));
  assert.throws(() => new HttpSelector({ mode: "server", server: { base_url: "javascript:1", model: "m" } }));
  assert.throws(() => newSession({ library: { version: 2, candidates: [] } }));
  const session = newSession();
  await assert.rejects(session.say("  ", "natsume"));
  await assert.rejects(session.say("あ".repeat(201), "natsume"));
  await assert.rejects(session.say("やあ", "player"));
});

test("プレイヤーの気持ちの数値がどうであっても、誘いは誘いとして読む", async () => {
  for (const feeling of [0, 50, 100]) {
    const session = newSession({ selector: scripted("誘う") });
    session.state.feelings["player>natsume"] = feeling;
    const [input] = await session.say("一緒に帰ろうよ", "natsume");
    assert.equal(input.act, "invite");
  }
});

/** 番号ごとの対数確率を返す偽のサーバー。 */
function logitServer(logprobs, calls = []) {
  const top = Object.entries(logprobs).map(([token, logprob]) => ({ token, logprob }));
  return async (url, init) => {
    calls.push(JSON.parse(init.body));
    return { ok: true, json: async () => ({ choices: [{ message: { content: "" }, logprobs: { content: [{ top_logprobs: top }] } }] }) };
  };
}
const LOCAL = { mode: "device", device: { base_url: "http://x/v1", model: "m" } };
const CHOICE = {
  instruction: "選ぶ。", question: "q", options: ["a", "b", "c"], available: [0, 1, 2],
  allowNone: false, temperature: 0,
};

test("logitが最大の番号を、選べるものの中から1トークンで選ぶ", async () => {
  const calls = [];
  const selector = new HttpSelector(LOCAL, logitServer({ 2: -0.1, " 3": -2, x: -0.01, 1: -5 }, calls));
  assert.equal(await selector.pick(CHOICE), 1);
  assert.equal(await selector.pick({ ...CHOICE, available: [0, 2] }), 2);
  assert.equal(calls[0].max_tokens, 1);
  assert.equal(calls[0].logprobs, true);
  // 選べない選択肢があっても、使い回せるように問い合わせは同じ形になる
  assert.deepEqual(calls[0], calls[1]);
});

test("どれにも当たらない番号が最大なら -1 を返す", async () => {
  const selector = new HttpSelector(LOCAL, logitServer({ 0: -0.1, 1: -3 }));
  assert.equal(await selector.pick({ ...CHOICE, allowNone: true, noneLabel: "なし" }), -1);
});

test("温度があるときは、確率に応じて乱数で選ぶ", async () => {
  const selector = new HttpSelector(LOCAL, logitServer({ 1: Math.log(0.7), 2: Math.log(0.3) }));
  const rng = createRng(1);
  const counts = [0, 0, 0];
  for (let i = 0; i < 1000; i++) counts[await selector.pick({ ...CHOICE, temperature: 1, rng })] += 1;
  assert.ok(Math.abs(counts[0] - 700) < 60, String(counts));
  assert.equal(counts[2], 0);
});

test("logitを返さないサーバーでは、番号を書かせる方式に切り替える", async () => {
  const calls = [];
  const server = async (url, init) => {
    calls.push(JSON.parse(init.body));
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"n": 3}' } }] }) };
  };
  const selector = new HttpSelector(LOCAL, server);
  assert.equal(await selector.pick(CHOICE), 2);
  assert.equal(await selector.pick(CHOICE), 2);
  assert.deepEqual(calls.map((c) => Boolean(c.response_format)), [false, true, true]);
});

test("logitの指定を断るサーバーでも、番号を書かせる方式に切り替える", async () => {
  const server = async (url, init) => (JSON.parse(init.body).logprobs
    ? { ok: false, status: 400 }
    : { ok: true, json: async () => ({ choices: [{ message: { content: '{"n": 3}' } }] }) });
  assert.equal(await new HttpSelector(LOCAL, server).pick(CHOICE), 2);
  // 混んでいるだけのときは切り替えず、失敗として返す
  const busy = new HttpSelector(LOCAL, async () => ({ ok: false, status: 503 }));
  await assert.rejects(busy.pick(CHOICE), /503/);
  assert.equal(busy.method, "logit");
});

test("入力を待つ間の温めは、入力の部分だけが違う問い合わせになる", async () => {
  const calls = [];
  const session = newSession({ selector: new HttpSelector(LOCAL, logitServer({ 1: -0.1 }, calls)) });
  await session.warm();
  await session.classify("一緒に帰ろうよ", "natsume", null);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].messages[0], calls[1].messages[0]);
  assert.notDeepEqual(calls[0].messages[1], calls[1].messages[1]);
});

/** 恋愛が主役ではないゲームの例。 */
const RPG = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/packs/dungeon/pack.json"), "utf8"));

test("ゲーム側の出来事で気持ちが動き、された側が反応し、会話の回数は進まない", async () => {
  const session = newSession({ library: fullLibrary(null, RPG), selector: scripted("話しかける") });
  session.state.feelings["celes>player"] = 50;
  const events = await session.event("guarded", "player", "celes");
  assert.deepEqual(events.map((e) => e.kind), ["event", "line"]);
  assert.equal(events[0].text, "ノアがセレスを敵の攻撃からかばった");
  assert.equal(events[1].previous, "guarded");
  assert.ok(session.state.feelings["celes>player"] >= 50 + 16 - 3);
  assert.equal(session.round, 0);
  await assert.rejects(session.event("guarded", "celes", "celes"));
  await assert.rejects(session.event("unknown", "player", "celes"));
});

test("特別な関係を使わないゲームでは、恋愛の言葉がSLMに一切渡らない", async () => {
  const library = fullLibrary((pack) => {
    delete pack.relations.bonds;
    pack.world = "剣と魔法の世界。";
    const removed = ["offer_partner", "confess", "accept_partner", "accept_love", "decline"];
    pack.acts = pack.acts.filter((act) => !removed.includes(act.id));
    for (const act of pack.acts) delete act.statuses;
    pack.endings = pack.endings.filter((e) => e.when.every((cond) => !cond.status));
  }, RPG);
  const calls = [];
  const session = newSession({ library, selector: new HttpSelector(LOCAL, logitServer({ 1: -0.1, 2: -0.5 }, calls)) });
  await session.event("healed", "player", "rina");
  while (!session.finished) await session.say("先へ進もう", "rina");
  assert.ok(calls.length > 10);
  assert.doesNotMatch(JSON.stringify(calls), /恋|付き合|特別な関係|undefined/);
});

test("1人としか結べない関係は、別の人と結んでいる間は選べない", () => {
  const state = new RelationState(RPG, {
    feelings: { "celes>player": 90, "player>celes": 90 },
    bonds: [["celes", "player", "partner"], ["player", "rina", "lovers"]],
  });
  assert.equal(state.status("celes", "player"), "partner");
  assert.ok(!state.allowed("celes", "player", "confess").some((a) => a.id === "accept_love"));
  state.bonds.delete("player+rina");
  assert.ok(state.allowed("celes", "player", "confess").some((a) => a.id === "accept_love"));
});

test("返事を選ぶとき、過去の出来事・気持ちの変化・周りの関係を渡す", async () => {
  const session = newSession({ library: fullLibrary(null, RPG), selector: scripted("話しかける") });
  Object.assign(session.state.feelings, { "celes>player": 40, "celes>rina": 80, "player>rina": 0, "rina>celes": 10 });
  session.startFeelings = { ...session.state.feelings };
  await session.event("abandoned", "player", "celes");
  for (let i = 0; i < 3; i++) await session.say("この壁は何だろう", "rina");
  session.state.feelings["celes>player"] = 10;
  const text = session.recall("celes", "player");
  assert.match(text, /これまで: .*ノアがセレスを置いて逃げた/);
  assert.match(text, /「仲間として見ている」から「信用していない」に変わった/);
  assert.match(text, /周り: セレスはリーナを「深く信頼している」/);
  // プレイヤーの気持ちは数値から決めつけない
  assert.doesNotMatch(text, /ノアはリーナを/);
  // 相手が自分をどう思っているかは、話し手には分からない
  assert.doesNotMatch(session.recall("celes", "rina"), /リーナはセレスを/);
});

test("話した相手の返事は、ほかの役の会話を待たずに受け取れる", async () => {
  const session = newSession({ selector: scripted("ほめる") });
  let early = null;
  session.othersMove = async () => { assert.ok(early, "返事より先に進んだ"); };
  const events = await session.say("その髪型いいね", "natsume", (reply) => { early = reply; });
  assert.deepEqual(early.map((e) => e.kind), ["input", "line"]);
  assert.deepEqual(events.slice(0, 2), early);
});

test("関係の発展は性別で制限されない。どの組み合わせでも恋人になれる", () => {
  for (const pack of [PACK, RPG]) {
    for (const a of pack.cast) {
      for (const b of pack.cast.filter((c) => c.id !== a.id)) {
        const state = RelationState.random(pack, createRng(1));
        state.feelings[`${a.id}>${b.id}`] = state.feelings[`${b.id}>${a.id}`] = 90;
        assert.ok(state.allowed(a.id, b.id, null).some((x) => x.id === "confess"));
        state.apply(b.id, a.id, pack.acts.find((x) => x.id === "accept_love"));
        assert.equal(state.status(a.id, b.id), "lovers");
        assert.ok(state.ending().when.some((cond) =>
          cond.status === "lovers" && cond.pair.includes(a.id) && cond.pair.includes(b.id)));
      }
    }
  }
});

/** 学校の例の別行動の設定を変えて始める。 */
function awaySession(change, options = {}) {
  const library = fullLibrary((pack) => { Object.assign(pack.offscreen, change); });
  return newSession({ library, selector: new RandomSelector(createRng(5)), ...options });
}

test("別行動の間、プレイヤー以外どうしが行動して会話し、関係が動く", async () => {
  const session = awaySession({ solo: 0 });
  const before = session.state.snapshot().feelings;
  const events = await session.passTime("after_school");
  assert.deepEqual(events.map((e) => e.kind), ["period", "event", "line", "line"]);
  assert.ok(events.slice(1).every((e) => e.offscreen && !e.present.includes("player")));
  const after = session.state.snapshot().feelings;
  assert.notDeepEqual(after, before);
  for (const key of Object.keys(before).filter((k) => k.includes("player"))) {
    assert.equal(after[key], before[key]);
  }
  assert.equal(session.round, 1);
  assert.equal(session.present, null);
  await assert.rejects(session.passTime("unknown"));
  await assert.rejects(session.passTime("holiday", { together: ["player"] }));
});

test("別行動だけを続けても、物語は結末まで進む", async () => {
  const session = awaySession({});
  while (!session.finished) await session.passTime("holiday");
  assert.equal(session.log.at(-1).kind, "ending");
});

test("別行動の進み方は設定で変わる", async () => {
  const quiet = awaySession({ solo: 0, talk: 0, pace: 0, uses_round: false });
  const before = quiet.state.snapshot();
  const events = await quiet.passTime("holiday");
  assert.deepEqual(events.map((e) => e.kind), ["period", "event", "event"]);
  assert.deepEqual(quiet.state.snapshot(), before);
  assert.equal(quiet.round, 0);

  for (let seed = 1; seed <= 40; seed++) {
    const session = awaySession({ bond_changes: false }, { seed });
    while (!session.finished) await session.passTime("holiday");
    assert.equal(session.state.bonds.size, 0);
  }
});

test("プレイヤーと一緒にいる役は、別行動の相手にならない", async () => {
  const session = awaySession({});
  const events = await session.passTime("after_school", { together: ["natsume"] });
  assert.deepEqual(events.slice(1).map((e) => [e.kind, e.speaker]), [["solo", "takashi"]]);
});

test("過ごし方は、気持ち・状況・経緯をもとにSLMが選ぶ。いなかった役には伝わらない", async () => {
  const seen = [];
  const selector = { pick: async (q) => { seen.push(q); return 0; } };
  const session = awaySession({ solo: 100, talk: 0 }, { selector });
  await session.passTime("after_school", { situation: "試験の前日" });
  await session.passTime("after_school", { situation: "試験の前日" });
  const asked = seen.filter((q) => q.purpose === "activity");
  assert.equal(asked.length, 2);
  assert.match(asked[0].question, /放課後。試験の前日\n気持ち: /);
  assert.match(asked[1].question, /これまで: /);
  assert.ok(asked[0].allowNone && asked[0].options.length <= 9);
  const text = session.memories[0].text;
  assert.ok(session.recall("takashi", "natsume").includes(text));
  assert.ok(!session.recall("player", "takashi").includes(text));
});

test("起こりやすさとばらつきの設定が、SLMの確率に重なる", async () => {
  const count = async (change) => {
    let quarrels = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const library = fullLibrary((pack) => {
        Object.assign(pack.offscreen, { talk: 0, solo: 0 }, change);
        pack.offscreen.activities = ["study", "quarrel"].map((id) => ({
          ...pack.offscreen.activities.find((a) => a.id === id), bands: undefined,
          weight: id === "quarrel" ? change.quarrel : 100,
        }));
      });
      // SLM は「言い争う」を千分の一ほどにしか見ていない
      const fetchImpl = async (url, options) => {
        const system = JSON.parse(options.body).messages[0].content;
        const bad = system.match(/^(\d)\. .*言い争う/m)[1];
        const top_logprobs = ["1", "2"].map((token) => ({ token, logprob: token === bad ? -7 : -0.001 }));
        return { ok: true, json: async () => ({ choices: [{ logprobs: { content: [{ top_logprobs }] } }] }) };
      };
      const session = newSession({ library, seed, selector: new HttpSelector(LOCAL, fetchImpl) });
      const events = await session.passTime("after_school");
      if (events[1].act === "quarrel") quarrels += 1;
    }
    return quarrels;
  };
  const plain = await count({ variety: 100, quarrel: 100 });
  const varied = await count({ variety: 300, quarrel: 100 });
  const frequent = await count({ variety: 300, quarrel: 1000 });
  assert.ok(plain <= 2 && varied > plain && frequent > varied + 10, `${plain} ${varied} ${frequent}`);
});

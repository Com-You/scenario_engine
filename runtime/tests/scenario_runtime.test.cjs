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
function fullLibrary(change) {
  const pack = structuredClone(PACK);
  if (change) change(pack);
  const candidates = [];
  const state = new RelationState(pack, { feelings: {}, lovers: [] });
  for (const a of pack.cast) for (const b of pack.cast) {
    if (a.id === b.id) continue;
    const third = pack.cast.find((c) => c.id !== a.id && c.id !== b.id).id;
    for (const band of pack.relations.bands) for (const status of ["free", "lovers", "taken"]) {
      state.feelings[`${a.id}>${b.id}`] = band.min;
      state.lovers = new Set(
        status === "free" ? [] : [[a.id, status === "lovers" ? b.id : third].sort().join("+")]
      );
      for (const previous of [null, ...pack.acts.map((x) => x.id)]) {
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
      assert.ok(list.length >= 1 && list.length <= 8);
      for (const c of list) {
        assert.deepEqual(
          [c.speaker, c.to, c.previous, c.band, c.status],
          [speaker, to, previous, session.state.band(speaker, to), session.state.status(speaker, to)]
        );
      }
      const isUsed = list.filter((c) => session.used.has(c.id)).length;
      assert.ok(isUsed === 0 || isUsed === list.length, "未使用があるのに使用済みを混ぜた");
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
  assert.ok(session.state.isLovers("player", "natsume"));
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
  const request = { system: "s", situation: "q", options: ["a", "b"], allowNone: false, temperature: 0 };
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
  const request = { system: "", situation: "", options: ["a"], allowNone: true, noneLabel: "なし", temperature: 0 };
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

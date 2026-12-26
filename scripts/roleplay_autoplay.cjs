/**
 * 候補集を使って自動で何度もプレイし、合格条件を確かめる。
 *
 * node scripts/roleplay_autoplay.cjs --library L [--plays 100] [--seed 1]
 *   [--away 0]              会話せずに別行動をとる割合（%）
 *   [--slm config.json]     SLM の接続設定。省くと乱数で選ぶ
 *   [--misses misses.json]  候補が足りなかった場面を多い順に書き出す
 *   [--min-miss 1]          この回数以上足りなかった場面だけ書き出す
 */
"use strict";
const fs = require("node:fs");
const { HttpSelector, RandomSelector, RelationState, Session, createRng } =
  require("../runtime/scenario_runtime.js");

const SLOT_KEYS = ["speaker", "to", "previous", "band", "status"];

function readArgs(argv) {
  const args = { plays: "100", seed: "1", "min-miss": "1", away: "0" };
  const known = new Set(["library", "plays", "seed", "slm", "misses", "min-miss", "away"]);
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].replace(/^--/, "");
    if (!known.has(name) || argv[i + 1] === undefined) throw new Error(`引数が不正です: ${argv[i]}`);
    args[name] = argv[i + 1];
  }
  if (!args.library) throw new Error("--library が必要です");
  return args;
}

/** 記録を最初の関係から再生し、使った候補の札がその時点の関係と合うかを確かめる。 */
function findViolations(library, start, log) {
  const pack = library.pack;
  const byId = new Map(library.candidates.map((c) => [c.id, c]));
  const state = new RelationState(pack, start);
  const cues = [...(pack.events || []), ...(pack.offscreen ? pack.offscreen.activities : [])];
  const problems = [];
  for (const event of log) {
    if (event.kind === "input" && event.act) {
      state.apply(event.speaker, event.to, pack.acts.find((a) => a.id === event.act));
    } else if (event.kind === "event") {
      state.apply(event.speaker, event.to, cues.find((e) => e.id === event.act), event.offscreen);
    } else if (event.kind === "odd") {
      const c = byId.get(event.candidate);
      if (event.candidate && (!c || c.text !== event.text || c.stage !== event.stage)) {
        problems.push(event);
      }
      state.shift(event.speaker, event.to, pack.odd_replies.find((o) => o.id === event.stage).delta);
    } else if (event.kind === "line") {
      const c = byId.get(event.candidate);
      const ok = c && c.text === event.text && c.scene === pack.scene.id &&
        c.speaker === event.speaker && c.to === event.to && c.previous === event.previous &&
        c.band === state.band(event.speaker, event.to) &&
        c.status === state.status(event.speaker, event.to);
      if (!ok) problems.push(event);
      else state.apply(event.speaker, event.to, pack.acts.find((a) => a.id === c.act), event.offscreen);
    }
  }
  return { problems, end: state.snapshot() };
}

/** プレイヤー以外どうしの間柄を、比べられる形にする。 */
function npcRelations(session) {
  const ids = session.others.map((c) => c.id);
  return JSON.stringify(ids.flatMap((a) => ids.filter((b) => b !== a)
    .map((b) => [session.state.band(a, b), session.state.bond(a, b)])));
}

/** 出来事のあるゲームでは、会話の合間に半々の割合で、誰かが誰かに何かをしたことにする。 */
async function playGameEvent(session, rng) {
  const events = session.pack.events || [];
  if (!events.length || rng() < 0.5) return;
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const source = pick(session.pack.cast);
  const target = pick(session.pack.cast.filter((c) => c.id !== source.id));
  await session.event(pick(events).id, source.id, target.id);
}

/** 事前にLLMが演じたプレイヤー役の台詞を、人間の入力の代わりに使う。 */
function pickInput(session, playerLines, rng) {
  const targets = session.others.map((c) => c.id);
  const to = session.waitingFor || targets[Math.floor(rng() * targets.length)];
  const previous = session.waitingFor ? session.pending.act : null;
  const band = session.state.band(session.player.id, to);
  const fits = (c) => c.to === to && c.previous === previous;
  let pool = playerLines.filter((c) => fits(c) && c.band === band);
  if (!pool.length) pool = playerLines.filter((c) => c.to === to);
  return { to, text: pool[Math.floor(rng() * pool.length)].text };
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  const library = JSON.parse(fs.readFileSync(args.library, "utf8"));
  const slm = args.slm && JSON.parse(fs.readFileSync(args.slm, "utf8"));
  const player = library.pack.cast.find((c) => c.is_player).id;
  const playerLines = library.candidates.filter((c) => c.kind === "line" && c.speaker === player);
  if (!playerLines.length) throw new Error("プレイヤー役の候補がありません");
  const misses = new Map();
  const endings = {};
  const stats = { slm: 0, fallback: 0, silence: 0 };
  let violations = 0;
  let mismatched = 0;
  let lines = 0;
  const used = new Set();
  const replyTimes = [];
  const activities = {};
  let npcChanged = 0;
  const started = Date.now();
  for (let i = 0; i < Number(args.plays); i++) {
    const seed = Number(args.seed) + i;
    const rng = createRng(seed + 1000000);
    const session = new Session({
      library, seed,
      selector: slm ? new HttpSelector(slm) : new RandomSelector(createRng(seed + 2000000)),
      onMiss: (slot) => {
        const key = JSON.stringify(SLOT_KEYS.map((name) => slot[name]));
        misses.set(key, { slot, count: (misses.get(key)?.count || 0) + 1 });
      },
    });
    const start = session.state.snapshot();
    session.start();
    const before = npcRelations(session);
    while (!session.finished) {
      if (rng() * 100 < Number(args.away)) {
        const { periods } = library.pack.offscreen;
        const log = await session.passTime(periods[Math.floor(rng() * periods.length)].id);
        for (const event of log.filter((e) => e.offscreen && ["event", "solo"].includes(e.kind))) {
          const key = event.act || "solo";
          activities[key] = (activities[key] || 0) + 1;
        }
        continue;
      }
      const { text, to } = pickInput(session, playerLines, rng);
      const asked = Date.now();
      await session.say(text, to, () => replyTimes.push(Date.now() - asked));
      if (!session.finished) await playGameEvent(session, rng);
    }
    if (npcRelations(session) !== before) npcChanged += 1;
    const replay = findViolations(library, start, session.log);
    violations += replay.problems.length;
    if (JSON.stringify(replay.end) !== JSON.stringify(session.state.snapshot())) mismatched += 1;
    for (const event of session.log) {
      if (event.kind === "line") { lines += 1; used.add(event.candidate); }
    }
    const ending = session.log.at(-1).label;
    endings[ending] = (endings[ending] || 0) + 1;
    for (const key of Object.keys(stats)) stats[key] += session.stats[key];
  }
  if (args.misses) {
    const rows = [...misses.values()]
      .filter((row) => row.count >= Number(args["min-miss"]))
      .sort((a, b) => b.count - a.count);
    fs.writeFileSync(args.misses, JSON.stringify(rows.map((row) => row.slot), null, 1) + "\n");
  }
  console.log(JSON.stringify({
    plays: Number(args.plays), endings, lines, distinct_lines: used.size, stats,
    violations, state_mismatches: mismatched, missing_slots: misses.size,
    npc_relations_changed: npcChanged, activities,
    median_reply_ms: replyTimes.sort((a, b) => a - b)[Math.floor(replyTimes.length / 2)],
    seconds: Math.round((Date.now() - started) / 100) / 10,
  }, null, 1));
  if (violations || mismatched) process.exitCode = 1;
}

main().catch((error) => { console.error(error.message); process.exitCode = 2; });

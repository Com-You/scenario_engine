/**
 * 自由入力の例を SLM に分類させ、期待する行動に対応づいた割合を測る。
 *
 * node scripts/roleplay_eval_input.cjs --pack P --slm config.json [--cases C]
 * 期待が空の例は「どの行動にも当たらない」が正解。
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { HttpSelector, Session } = require("../runtime/scenario_runtime.js");

async function main() {
  const args = { cases: path.join(__dirname, "../runtime/eval/free_input.json") };
  for (let i = 2; i < process.argv.length; i += 2) {
    args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
  }
  const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
  const pack = read(args.pack);
  const cases = read(args.cases);
  const selector = new HttpSelector(read(args.slm));
  const missed = [];
  const times = [];
  let failures = 0;
  for (const [i, row] of cases.entries()) {
    const session = new Session({
      library: { version: 1, pack, candidates: [] }, selector, seed: i + 1,
    });
    const to = session.others[i % session.others.length].id;
    const band = pack.relations.bands.find((b) => b.id === row.band);
    session.state.feelings[`${session.player.id}>${to}`] = Math.ceil((band.min + band.max) / 2);
    const started = Date.now();
    const act = await session.classify(row.text, to, row.previous);
    times.push(Date.now() - started);
    failures += session.stats.fallback;
    const got = act === null ? null : act.id;
    const ok = row.expect.length ? row.expect.includes(got) : got === null;
    if (!ok) missed.push({ text: row.text, previous: row.previous, expect: row.expect, got });
  }
  times.sort((a, b) => a - b);
  console.log(JSON.stringify({
    total: cases.length, correct: cases.length - missed.length,
    odd_total: cases.filter((c) => !c.expect.length).length,
    odd_missed: missed.filter((m) => !m.expect.length).length,
    slm_failures: failures, median_ms: times[Math.floor(times.length / 2)], missed,
  }, null, 1));
}

main().catch((error) => { console.error(error.message); process.exitCode = 2; });

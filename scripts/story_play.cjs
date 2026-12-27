/**
 * 筋のある物語を何度も回し、結末の散らばりと、周ごとの記録を書き出す。
 *
 * node scripts/story_play.cjs --story data/stories/part1_week.json [--plays 10] [--seed 1]
 *   [--slm config.json]  SLM の接続設定。省くと乱数で選ぶ
 *   [--out plays.json]   周ごとの記録の出力先
 *   [--paths paths.json] 選ばれた行動と反応の列だけの出力先（ゲームに同梱する）
 */
"use strict";
const fs = require("node:fs");
const { HttpSelector, RandomSelector, createRng } = require("../runtime/scenario_runtime.js");
const { StoryRun } = require("../runtime/story_runtime.js");

function readArgs(argv) {
  const args = { plays: "10", seed: "1" };
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].replace(/^--/, "");
    if (!["story", "plays", "seed", "slm", "out", "paths"].includes(name) || argv[i + 1] === undefined) {
      throw new Error(`引数が不正です: ${argv[i]}`);
    }
    args[name] = argv[i + 1];
  }
  if (!args.story) throw new Error("--story が必要です");
  return args;
}

const count = (table, key) => { table[key] = (table[key] || 0) + 1; };

async function main() {
  const args = readArgs(process.argv.slice(2));
  const story = JSON.parse(fs.readFileSync(args.story, "utf8"));
  const slm = args.slm && JSON.parse(fs.readFileSync(args.slm, "utf8"));
  const endings = {};
  const choices = {};
  const paths = new Set();
  const totals = { slm: 0, fallback: 0 };
  const plays = [];
  const started = Date.now();
  for (let i = 0; i < Number(args.plays); i++) {
    const seed = Number(args.seed) + i;
    const selector = slm ? new HttpSelector(slm) : new RandomSelector(createRng(seed + 1000000));
    const run = new StoryRun({ story, selector, seed });
    const log = await run.play();
    const scenes = log.filter((e) => e.kind === "scene");
    for (const s of scenes) count(choices[s.id] ??= {}, s.response ? `${s.option}/${s.response}` : s.option);
    const ending = log.find((e) => e.kind === "ending");
    count(endings, `${ending.title}（${run.state.result}）`);
    paths.add(scenes.map((s) => `${s.option}/${s.response}`).join(","));
    for (const key of Object.keys(totals)) totals[key] += run.counts[key];
    plays.push({
      seed, ending: ending.id, title: ending.title, result: run.state.result, score: run.score,
      stats: run.state.stats, flags: [...run.state.flags], feelings: run.state.feelings, log,
    });
    if (args.out) fs.writeFileSync(args.out, JSON.stringify(plays, null, 1) + "\n");
  }
  if (args.paths) {
    const compact = plays.map((p) => ({
      seed: p.seed, ending: p.ending, result: p.result,
      path: p.log.filter((e) => e.kind === "scene").map((e) => [e.id, e.option, e.response].filter(Boolean)),
    }));
    const lines = compact.map((p) => `  ${JSON.stringify(p)}`).join(",\n");
    const model = slm ? slm[slm.mode].model : "random";
    fs.writeFileSync(args.paths, `{\n "story": "${story.id}", "model": "${model}", "plays": [\n${lines}\n ]\n}\n`);
  }
  console.log(JSON.stringify({
    plays: plays.length, endings, distinct_paths: paths.size, choices, totals,
    seconds: Math.round((Date.now() - started) / 100) / 10,
  }, null, 1));
}

main().catch((error) => { console.error(error.message); process.exitCode = 2; });

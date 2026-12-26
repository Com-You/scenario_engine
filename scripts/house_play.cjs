/**
 * 同じ夜を何度も回し、SLM の選び方の傾向と、0時の結果の散らばりを数える。
 *
 * 使い方: node scripts/house_play.cjs <物語.json> <夜の数> [--url http://127.0.0.1:8110/v1 --model 名前] [--out 傾向.json]
 * --url を省くと乱数で選ぶ。プレイヤー役は、部屋と話を乱数で選ぶ。
 */
"use strict";
const fs = require("fs");
const path = require("path");
const { HttpSelector, RandomSelector, createRng } = require("../runtime/scenario_runtime.js");
const { Night, checkHouse } = require("../runtime/house_runtime.js");

const [file, count, ...rest] = process.argv.slice(2);
const option = (name) => { const i = rest.indexOf(name); return i < 0 ? null : rest[i + 1]; };

async function main() {
  const story = JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));
  checkHouse(story);
  const offered = {};
  const picked = {};
  const ends = {};
  const add = (table, key) => { table[key] = (table[key] || 0) + 1; };
  const url = option("--url");
  const base = url ? new HttpSelector({ mode: "device", device: { base_url: url, model: option("--model"), timeout_ms: 60000 } }) : null;
  let failed = 0;
  for (let n = 1; n <= Number(count); n++) {
    const rng = createRng(n);
    const any = (list) => list[Math.floor(rng() * list.length)];
    const inner = base || new RandomSelector(rng);
    const selector = {
      async pick(request) {
        const index = await inner.pick(request);
        for (const key of request.keys) add(offered, key);
        add(picked, request.keys[index]);
        return index;
      },
    };
    // 物語のどの段階でも偏らないように、知っていることの数を夜ごとに変える
    const known = story.facts.filter((f) => f.id === "letter" || (f.id !== "ringer" && rng() < 0.4)).map((f) => f.id);
    const night = new Night({ story, selector, seed: n, facts: new Set(known) });
    for (; night.state.hour <= story.end; night.advance()) {
      await night.plan();
      const room = night.enter(any(story.places).id);
      for (let k = 0; k < story.talksPerHour && room.present.length; k++) {
        const talks = night.talks(any(room.present));
        if (talks.length) night.say(any(talks));
      }
    }
    failed += night.counts.fallback;
    const { events, victim } = night.midnight(any(story.places).id);
    add(ends, victim ? `${events.at(-1).id}:${victim}` : "quiet");
    if (n % 10 === 0) process.stderr.write(`${n} ${JSON.stringify(ends)}\n`);
  }
  // 選べる場面があったうちの何％で選ばれたか
  const rates = Object.fromEntries(Object.keys(offered).sort().map((k) => [k, Math.round((100 * (picked[k] || 0)) / offered[k])]));
  const result = { nights: Number(count), model: option("--model") || "random", failed, ends, rates };
  if (option("--out")) fs.writeFileSync(option("--out"), `${JSON.stringify(result, null, 1)}\n`);
  console.log(JSON.stringify(result, null, 1));
}

main().catch((error) => { console.error(error); process.exit(1); });

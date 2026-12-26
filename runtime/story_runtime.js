/**
 * 筋のある物語（1週間など）を、SLM の選択で進める。文章はすべて用意済みで、ここでは書かない。
 *
 * 場面ごとに、行動する役が1つの行動を選び、相手の役がその反応を選ぶ。選んだ結果で、気持ち、
 * 数値、印（flags）が変わり、後の場面の出方と結末が決まる。画面は持たない。
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory(require("./scenario_runtime.js"));
  else root.StoryRuntime = factory(root.ScenarioRuntime);
})(typeof globalThis === "undefined" ? this : globalThis, function (runtime) {
  "use strict";

  const { RandomSelector, createRng } = runtime;

  const STORY_VERSION = 1;
  const MEMORY_SHOWN = 5;
  const FEELING_WORDS = [[20, "嫌っている"], [40, "距離を感じている"], [60, "ふつうの仲間"], [75, "信頼している"], [101, "とても大切に思っている"]];

  const feelingWord = (value) => FEELING_WORDS.find(([limit]) => value < limit)[1];
  const clamp = (value) => Math.max(0, Math.min(100, value));

  /** 条件（when）を満たすか。書かれていない項目は問わない。 */
  function matches(when, state) {
    if (!when) return true;
    const within = (value, { min = -Infinity, max = Infinity }) => min <= value && value <= max;
    return (when.all || []).every((flag) => state.flags.has(flag)) &&
      (!when.any || when.any.some((flag) => state.flags.has(flag))) &&
      !(when.none || []).some((flag) => state.flags.has(flag)) &&
      (when.feelings || []).every((c) => within(state.feelings[`${c.from}>${c.to}`], c)) &&
      (when.stats || []).every((c) => within(state.stats[c.id], c)) &&
      (!when.result || when.result === state.result);
  }

  /** 物語の形と参照を確かめる。問題があれば、まとめて例外にする。 */
  function checkStory(story) {
    const problems = [];
    const need = (ok, message) => { if (!ok) problems.push(message); };
    need(story.version === STORY_VERSION, "version が違います");
    const cast = new Set(story.cast.map((c) => c.id));
    const stats = new Set(Object.keys(story.stats));
    const effects = story.scenes.flatMap((s) => s.options.flatMap((o) => [o, ...(o.responses || [])]));
    const flags = new Set(effects.flatMap((e) => e.flags || []));
    const checkWhen = (when, where) => {
      if (!when) return;
      for (const flag of [...(when.all || []), ...(when.any || []), ...(when.none || [])]) {
        need(flags.has(flag), `${where}: 立つことのない印 ${flag}`);
      }
      for (const c of when.feelings || []) need(cast.has(c.from) && cast.has(c.to), `${where}: 役が不正`);
      for (const c of when.stats || []) need(stats.has(c.id), `${where}: 数値 ${c.id} がない`);
    };
    const checkLines = (lines, where) => {
      need(Array.isArray(lines) && lines.length, `${where}: 文章がない`);
      for (const line of lines || []) {
        need(typeof line.text === "string" && line.text.trim(), `${where}: 空の文章`);
        need(!line.speaker || cast.has(line.speaker), `${where}: 話す役が不正`);
      }
    };
    const unique = (ids, where) => need(new Set(ids).size === ids.length, `${where}: id が重複`);
    unique(story.scenes.map((s) => s.id), "scenes");
    for (const scene of story.scenes) {
      const at = scene.id;
      checkWhen(scene.when, at);
      need(scene.present.every((id) => cast.has(id)) && scene.present.includes(scene.chooser), `${at}: いる役が不正`);
      need(scene.setup.length && !scene.setup.at(-1).when, `${at}: 最後の状況は条件なしにする`);
      for (const s of scene.setup) checkWhen(s.when, at);
      need(scene.options.length >= 2 && scene.options.length <= 9, `${at}: 行動は2〜9個にする`);
      need(scene.options.filter((o) => !o.when).length >= 1, `${at}: 条件なしの行動が要る`);
      unique(scene.options.map((o) => o.id), at);
      for (const option of scene.options) {
        const here = `${at}/${option.id}`;
        checkWhen(option.when, here);
        checkLines(option.lines, here);
        if (option.responses) {
          need(scene.present.includes(option.responder) || cast.has(option.responder), `${here}: 反応する役が不正`);
          need(option.responder !== scene.chooser && option.responses.length >= 2, `${here}: 反応が不正`);
        }
        for (const response of option.responses || []) checkLines(response.lines, `${here}/${response.id}`);
        for (const e of [option, ...(option.responses || [])]) {
          for (const key of Object.keys(e.feelings || {})) {
            need(key.split(">").length === 2 && key.split(">").every((id) => cast.has(id)), `${here}: 気持ち ${key} が不正`);
          }
          for (const key of Object.keys(e.stats || {})) need(stats.has(key), `${here}: 数値 ${key} がない`);
        }
      }
    }
    need(stats.has(story.result.stat), "result.stat がない");
    for (const b of story.result.bonus || []) checkWhen(b.when, "result");
    need(story.endings.length && !story.endings.at(-1).when, "最後の結末は条件なしにする");
    for (const ending of story.endings) {
      checkWhen(ending.when, ending.id);
      checkLines(ending.win, `${ending.id}/win`);
      checkLines(ending.lose, `${ending.id}/lose`);
    }
    for (const group of story.epilogue) {
      for (const v of group.variants) { checkWhen(v.when, group.id); checkLines(v.lines, group.id); }
    }
    if (problems.length) throw new Error(`物語の形が不正です:\n${problems.join("\n")}`);
  }

  /** 物語を1回進める。 */
  class StoryRun {
    constructor({ story, selector, seed }) {
      checkStory(story);
      this.story = story;
      this.selector = selector;
      this.rng = createRng(seed);
      this.fallback = new RandomSelector(this.rng);
      this.state = {
        flags: new Set(), stats: { ...story.stats }, result: null,
        feelings: this.startFeelings(),
      };
      this.memories = [];
      this.log = [];
      this.counts = { slm: 0, fallback: 0 };
    }

    /** 周ごとに少し違う関係から始める。 */
    startFeelings() {
      const { initial, spread, pairs = {} } = this.story.feelings;
      const feelings = {};
      for (const a of this.story.cast) {
        for (const b of this.story.cast) {
          if (a.id === b.id) continue;
          const key = `${a.id}>${b.id}`;
          const base = pairs[key] ?? initial;
          feelings[key] = clamp(base + Math.floor(this.rng() * (2 * spread + 1)) - spread);
        }
      }
      return feelings;
    }

    person(id) {
      return this.story.cast.find((c) => c.id === id);
    }

    /** 最初から結末まで進め、起きたことの列を返す。 */
    async play() {
      for (const scene of this.story.scenes) {
        if (matches(scene.when, this.state)) await this.playScene(scene);
      }
      this.finish();
      return this.log;
    }

    async playScene(scene) {
      const { state } = this;
      const setup = scene.setup.find((s) => matches(s.when, state)).text;
      const options = scene.options.filter((o) => matches(o.when, state));
      const option = await this.choose(scene, scene.chooser, setup, scene.question, options, options[0].responder);
      this.apply(option);
      const entry = {
        kind: "scene", id: scene.id, day: scene.day, time: scene.time, place: scene.place,
        title: scene.title, setup, chooser: scene.chooser, option: option.id, label: option.label,
        offered: options.map((o) => o.id), lines: [...option.lines],
      };
      let memory = option.memory;
      if (option.responses) {
        const said = option.lines.map((l) => (l.speaker ? `${this.person(l.speaker).name}「${l.text}」` : l.text)).join("");
        const response = await this.choose(
          scene, option.responder, `${setup}\n${said}`,
          `${this.person(scene.chooser).name}の言葉や行動に、${this.person(option.responder).name}はどう反応するか`,
          option.responses, scene.chooser);
        this.apply(response);
        Object.assign(entry, { responder: option.responder, response: response.id, responseLabel: response.label });
        entry.lines.push(...response.lines);
        memory += `（${this.person(option.responder).name}は、${response.label}）`;
      }
      const known = new Set([...scene.present, option.responder].filter(Boolean));
      this.memories.push({ text: memory, known });
      this.log.push(entry);
    }

    apply({ feelings = {}, stats = {}, flags = [] }) {
      const { state } = this;
      for (const [key, delta] of Object.entries(feelings)) state.feelings[key] = clamp(state.feelings[key] + delta);
      for (const [key, delta] of Object.entries(stats)) state.stats[key] = Math.max(0, state.stats[key] + delta);
      for (const flag of flags) state.flags.add(flag);
    }

    /** 本人が知っていることだけを渡し、選択肢の番号を選ばせる。 */
    async choose(scene, who, setup, question, choices, partner) {
      const me = this.person(who);
      // 並び順の癖が出ないように、毎回混ぜて見せる
      const list = choices.map((c) => [this.rng(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
      const past = this.memories.filter((m) => m.known.has(who)).slice(-MEMORY_SHOWN).map((m) => m.text);
      const people = [...new Set([...scene.present, partner])].filter((id) => id && id !== who);
      const feelings = people.map((id) => `${this.person(id).name}を${feelingWord(this.state.feelings[`${who}>${id}`])}`);
      const request = {
        purpose: "story",
        instruction:
          `物語の登場人物${me.name}の行動を選ぶ。${me.name}の性格: ${me.personality} 本人だけの事情: ${me.secret}\n` +
          "性格、気持ち、これまでの経緯から、いちばん自然な行動の番号を選ぶ。",
        options: list.map((c) => (c.hint ? `${c.label}（${c.hint}）` : c.label)),
        available: list.map((_, i) => i),
        question:
          `${past.length ? `これまで:\n${past.map((t) => `・${t}`).join("\n")}\n` : ""}` +
          `${me.name}の気持ち: ${feelings.join("、")}\n今: ${setup}\n${question}`,
        allowNone: false,
        temperature: this.story.variety / 100,
        weight: (index) => (list[index].weight ?? 100) / 100,
        rng: this.rng,
      };
      try {
        const index = await this.selector.pick(request);
        if (!request.available.includes(index)) throw new Error("選択の結果が範囲外です");
        this.counts.slm += 1;
        return list[index];
      } catch (error) {
        this.counts.fallback += 1;
        this.lastError = error;
        return list[await this.fallback.pick(request)];
      }
    }

    finish() {
      const { state, story } = this;
      const bonus = (story.result.bonus || []).filter((b) => matches(b.when, state)).reduce((sum, b) => sum + b.add, 0);
      this.score = state.stats[story.result.stat] + bonus;
      state.result = this.score >= story.result.min ? "win" : "lose";
      const ending = story.endings.find((e) => matches(e.when, state));
      this.log.push({ kind: "result", result: state.result, lines: story.result[state.result] });
      this.log.push({ kind: "ending", id: ending.id, title: ending.title, lines: ending[state.result] });
      for (const group of story.epilogue) {
        const variant = group.variants.find((v) => matches(v.when, state));
        if (variant && !(ending.skip || []).includes(group.id)) {
          this.log.push({ kind: "epilogue", id: group.id, variant: variant.id, lines: variant.lines });
        }
      }
    }
  }

  return { StoryRun, checkStory, matches };
});

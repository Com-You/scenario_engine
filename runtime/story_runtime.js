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
    const sceneIds = new Set(story.scenes.map((s) => s.id));
    for (const page of story.prologue || []) checkLines(page.lines, "prologue");
    for (const bridge of story.bridges || []) {
      need(sceneIds.has(bridge.before), `${bridge.id}: つなぐ先の場面がない`);
      for (const part of bridge.parts) {
        checkWhen(part.when, bridge.id);
        checkLines(part.lines, bridge.id);
      }
    }
    if (story.days) {
      const days = new Set(story.days.map((d) => d.day));
      for (const scene of story.scenes) need(days.has(scene.day), `${scene.id}: ${scene.day}日目の見出しがない`);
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
      this.seed = seed;
      this.cursor = 0;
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
      for (let turn = this.nextScene(); turn; turn = this.nextScene()) {
        await this.act(turn, await this.pickOption(turn));
      }
      this.finish();
      return this.log;
    }

    /** 条件に合う次の場面を開く。場面の前のつなぎの文章があれば、いっしょに渡す。残りが無ければ null。 */
    nextScene() {
      const { state, story } = this;
      while (this.cursor < story.scenes.length) {
        const scene = story.scenes[this.cursor++];
        if (!matches(scene.when, state)) continue;
        const bridge = (story.bridges || []).find((b) => b.before === scene.id);
        const lines = bridge
          ? bridge.parts.filter((p) => matches(p.when, state)).flatMap((p) => p.lines) : [];
        if (lines.length) {
          const { id, time, place, title, present } = bridge;
          this.log.push({ kind: "bridge", id, day: scene.day, time, place, title, present, lines });
        }
        return {
          scene,
          bridge: lines.length ? this.log.at(-1) : null,
          setup: scene.setup.find((s) => matches(s.when, state)).text,
          options: scene.options.filter((o) => matches(o.when, state)),
        };
      }
      return null;
    }

    /** 行動する役の行動を選ばせる。人が選ぶときは呼ばず、act に直接渡す。 */
    pickOption({ scene, setup, options }) {
      return this.choose(scene, scene.chooser, setup, scene.question, options, options[0].responder);
    }

    /**
     * 選んだ行動を実行し、相手の反応まで進める。respond を渡すと、反応を SLM ではなくその関数で決める
     * （人が演じる役が反応するときに使う）。
     */
    async act({ scene, setup, options }, option, respond) {
      this.apply(option);
      const entry = {
        kind: "scene", id: scene.id, day: scene.day, time: scene.time, place: scene.place,
        title: scene.title, setup, chooser: scene.chooser, option: option.id, label: option.label,
        offered: options.map((o) => o.id), lines: [...option.lines],
      };
      let memory = option.memory;
      if (option.responses) {
        const said = option.lines.map((l) => (l.speaker ? `${this.person(l.speaker).name}「${l.text}」` : l.text)).join("");
        const reaction = respond ? await respond(option.responses) : await this.choose(
          scene, option.responder, `${setup}\n${said}`,
          `${this.person(scene.chooser).name}の言葉や行動に、${this.person(option.responder).name}はどう反応するか`,
          option.responses, scene.chooser, option);
        this.apply(reaction);
        Object.assign(entry, { responder: option.responder, response: reaction.id, responseLabel: reaction.label });
        entry.lines.push(...reaction.lines);
        memory += `（${this.person(option.responder).name}は、${reaction.label}）`;
      }
      const known = new Set([...scene.present, option.responder].filter(Boolean));
      this.memories.push({ text: memory, known, day: scene.day });
      this.log.push(entry);
      return entry;
    }

    /** 効果を反映する。result は、ゲームの側で試合の勝ち負けを決めたときだけ渡す。 */
    apply({ feelings = {}, stats = {}, flags = [], result }) {
      const { state } = this;
      if (result) this.decided = result;
      for (const [key, delta] of Object.entries(feelings)) state.feelings[key] = clamp(state.feelings[key] + delta);
      for (const [key, delta] of Object.entries(stats)) state.stats[key] = Math.max(0, state.stats[key] + delta);
      for (const flag of flags) state.flags.add(flag);
    }

    /** 本人が知っていることだけを渡し、選択肢の番号を選ばせる。 */
    async choose(scene, who, setup, question, choices, partner, option) {
      const me = this.person(who);
      // 並び順の癖が出ないように、毎回混ぜて見せる
      const list = choices.map((c) => [this.rng(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
      const past = this.memories.filter((m) => m.known.has(who)).slice(-MEMORY_SHOWN).map((m) => m.text);
      const people = [...new Set([...scene.present, partner])].filter((id) => id && id !== who);
      const feelings = people.map((id) => `${this.person(id).name}を${feelingWord(this.state.feelings[`${who}>${id}`])}`);
      const request = {
        purpose: "story",
        keys: list.map((c) => `${scene.id}/${option ? `${option.id}/` : ""}${c.id}`),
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
      this.bonus = bonus;
      this.score = state.stats[story.result.stat] + bonus;
      state.result = this.decided || (this.score >= story.result.min ? "win" : "lose");
      const ending = story.endings.find((e) => matches(e.when, state));
      this.log.push({ kind: "result", result: state.result, lines: story.result[state.result] });
      this.ending = ending;
      this.log.push({ kind: "ending", id: ending.id, title: ending.title, lines: ending[state.result] });
      for (const group of story.epilogue) {
        const variant = group.variants.find((v) => matches(v.when, state));
        if (variant && !(ending.skip || []).includes(group.id)) {
          this.log.push({ kind: "epilogue", id: group.id, variant: variant.id, lines: variant.lines });
        }
      }
    }
  }

  /** SLM につながないときに使う。前に SLM で回した周の回数を重みにして選ぶ。 */
  class TendencySelector {
    constructor(counts, rng) {
      this.counts = counts;
      this.random = new RandomSelector(rng);
    }

    pick(request) {
      const weight = (index) => 1 + (this.counts[request.keys[index]] || 0);
      return this.random.pick({ ...request, weight });
    }
  }

  /** 周の記録から、選ばれた回数を数える。 */
  function countChoices(plays) {
    const counts = {};
    const add = (key) => { counts[key] = (counts[key] || 0) + 1; };
    for (const { path } of plays) {
      for (const [scene, option, response] of path) {
        add(`${scene}/${option}`);
        if (response) add(`${scene}/${option}/${response}`);
      }
    }
    return counts;
  }

  /**
   * 選ばれた行動と反応の列から、同じ周をもう一度作る。セーブの読み込みと、見本の周の表示に使う。
   *
   * extras は、試合の出来など、ゲーム側が場面の前に加えた効果（場面の id → 効果）。
   * 列が途中で終わっていれば、その次の場面の直前で止まった周を返す。
   */
  async function replay({ story, selector, seed, path, extras = {} }) {
    const run = new StoryRun({ story, selector, seed });
    const steps = new Map(path.map(([scene, ...step]) => [scene, step]));
    for (;;) {
      const at = { cursor: run.cursor, logged: run.log.length };
      const turn = run.nextScene();
      if (!turn) break;
      const step = steps.get(turn.scene.id);
      if (!step) {
        run.cursor = at.cursor;
        run.log.length = at.logged;
        return run;
      }
      run.apply(extras[turn.scene.id] || {});
      const option = turn.options.find((o) => o.id === step[0]);
      const response = ((option && option.responses) || []).find((r) => r.id === step[1]);
      if (!option || (option.responses && !response)) throw new Error(`${turn.scene.id}: 記録された行動を選べません`);
      await run.act(turn, option, () => response);
    }
    run.finish();
    return run;
  }

  /**
   * 結末を分けた場面を挙げる。why は、made（条件をそろえた）、added（数値を積んだ）、
   * missed（別の行動なら変わった）、moved（気持ちが大きく動いた）のどれか。
   */
  function turningPoints(run, limit = 4) {
    const { story, ending } = run;
    const when = ending.when || {};
    const played = run.log.filter((e) => e.kind === "scene").map((entry) => {
      const scene = story.scenes.find((s) => s.id === entry.id);
      const option = scene.options.find((o) => o.id === entry.option);
      const response = (option.responses || []).find((r) => r.id === entry.response);
      return { entry, scene, done: [option, response].filter(Boolean) };
    });
    const found = new Map();
    const add = ({ entry }, why) => { if (!found.has(entry.id)) found.set(entry.id, { entry, why }); };
    const sets = (effects, flags) => effects.some((e) => (e.flags || []).some((f) => flags.includes(f)));
    const needed = [...(when.all || []), ...(when.any || [])];
    for (const p of played) if (sets(p.done, needed)) add(p, "made");
    for (const c of when.stats || []) {
      if (c.min === undefined) continue;
      played.map((p) => [p.done.reduce((sum, e) => sum + ((e.stats || {})[c.id] || 0), 0), p])
        .filter(([sum]) => sum > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).forEach(([, p]) => add(p, "added"));
    }
    // どの結末の条件にも届かなかったときは、届くはずだった場面を挙げる
    const others = ending.when ? when.none || [] : story.endings.flatMap((e) => [...((e.when || {}).all || []), ...((e.when || {}).any || [])]);
    for (const p of played) {
      const could = p.scene.options.filter((o) => p.entry.offered.includes(o.id)).flatMap((o) => [o, ...(o.responses || [])]);
      if (found.size < limit && sets(could, others) && !sets(p.done, others)) add(p, "missed");
    }
    // 条件からは挙げられないときは、気持ちがいちばん動いた場面を挙げる
    if (!found.size) {
      const moved = ({ done }) => done.flatMap((e) => Object.values(e.feelings || {})).reduce((sum, v) => sum + Math.abs(v), 0);
      [...played].sort((a, b) => moved(b) - moved(a)).slice(0, 3).forEach((p) => add(p, "moved"));
    }
    const order = played.map((p) => p.entry.id);
    return [...found.values()].slice(0, limit).sort((a, b) => order.indexOf(a.entry.id) - order.indexOf(b.entry.id));
  }

  return { StoryRun, TendencySelector, checkStory, countChoices, feelingWord, matches, replay, turningPoints };
});

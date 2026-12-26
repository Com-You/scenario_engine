/**
 * 一つの家で同じ夜をくり返す物語を進める。文章はすべて用意済みで、ここでは書かない。
 *
 * 1時間ごとに、家の人それぞれの行動を選択器（SLM）が選ぶ。プレイヤーが見られるのは、
 * 自分のいる部屋だけ。ほかの部屋の出来事は状態だけを変え、物音、残った跡、あとの会話として
 * 伝わる。0時に、その夜の状態から、誰に何が起きるかが決まる。画面は持たない。
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory(require("./scenario_runtime.js"));
  else root.HouseRuntime = factory(root.ScenarioRuntime);
})(typeof globalThis === "undefined" ? this : globalThis, function (runtime) {
  "use strict";

  const { RandomSelector, createRng } = runtime;
  const VERSION = 1;
  const MEMORY_SHOWN = 5;
  const TRUST_WORDS = [[1, "今日会ったばかりの他人"], [3, "少し気を許している"], [99, "信頼している"]];

  /** 条件を満たすか。書かれていない項目は問わない。 */
  function matches(when, state) {
    if (!when) return true;
    return (when.facts || []).every((f) => state.facts.has(f)) &&
      !(when.nofacts || []).some((f) => state.facts.has(f)) &&
      (when.flags || []).every((f) => state.flags.has(f)) &&
      !(when.noflags || []).some((f) => state.flags.has(f)) &&
      (when.vars || []).every(([id, min, max]) => min <= state.vars[id] && state.vars[id] <= max) &&
      (when.trust || []).every(([id, min]) => state.trust[id] >= min) &&
      (!when.hours || (when.hours[0] <= state.hour && state.hour <= when.hours[1])) &&
      (!when.any || when.any.some((w) => matches(w, state)));
  }

  /** 物語の形と参照を確かめる。問題があれば、まとめて例外にする。 */
  function checkHouse(story) {
    const problems = [];
    const need = (ok, message) => { if (!ok) problems.push(message); };
    need(story.version === VERSION, "version が違います");
    const cast = new Set(story.cast.map((c) => c.id));
    const places = new Set(story.places.map((p) => p.id));
    const facts = new Set([...story.facts.map((f) => f.id), ...story.hiddenFacts]);
    const vars = new Set(Object.keys(story.start_vars));
    const flags = new Set();
    const effectsOf = (e) => (e ? [e] : []);
    const effects = [
      ...story.acts.flatMap((a) => [...effectsOf(a.effects), ...effectsOf(a.caught && a.caught.effects)]),
      ...story.talks.flatMap((t) => [...effectsOf(t.effects), ...effectsOf(t.cold && t.cold.effects)]),
    ];
    for (const e of effects) {
      for (const id of Object.keys(e.vars || {})) need(vars.has(id), `数値 ${id} がない`);
      for (const f of e.flags || []) flags.add(f);
    }
    const checkWhen = (when, at) => {
      if (!when) return;
      for (const f of [...(when.facts || []), ...(when.nofacts || [])]) need(facts.has(f), `${at}: 事実 ${f} がない`);
      for (const f of [...(when.flags || []), ...(when.noflags || [])]) need(flags.has(f), `${at}: 立つことのない印 ${f}`);
      for (const [id] of when.vars || []) need(vars.has(id), `${at}: 数値 ${id} がない`);
      for (const [id] of when.trust || []) need(cast.has(id), `${at}: 人 ${id} がいない`);
      for (const w of when.any || []) checkWhen(w, at);
    };
    const checkLines = (lines, at) => {
      need(Array.isArray(lines) && lines.length > 0, `${at}: 文章がない`);
      for (const l of lines || []) need(l.text && (!l.who || l.who === "you" || cast.has(l.who)), `${at}: 行が不正`);
    };
    for (const act of story.acts) {
      need(cast.has(act.who) && places.has(act.place) && (!act.with || cast.has(act.with)), `${act.id}: 人か場所が不正`);
      if (!act.caught) checkLines(act.lines, act.id);
      else checkLines(act.caught.lines, act.id);
      for (const [who, lines] of Object.entries(act.told || {})) { need(cast.has(who), `${act.id}: 話す人が不正`); checkLines(lines, act.id); }
      for (const f of [...(act.facts || []), ...((act.caught && act.caught.facts) || [])]) need(facts.has(f), `${act.id}: 事実 ${f} がない`);
      checkWhen(act.when, act.id);
    }
    // どの時刻でも、誰もが1人でできることを1つは持つ
    for (const id of cast) {
      for (let hour = story.start; hour <= story.end; hour++) {
        need(story.acts.some((a) => a.who === id && !a.with && !a.when && !a.once && a.hours[0] <= hour && hour <= a.hours[1]),
          `${id}: ${hour}時に、いつでもできる行動がない`);
      }
    }
    for (const talk of story.talks) {
      need(cast.has(talk.to), `${talk.id}: 相手が不正`);
      if (!talk.every) checkLines(talk.lines, talk.id);
      for (const f of talk.facts || []) need(facts.has(f), `${talk.id}: 事実 ${f} がない`);
      checkWhen(talk.when, talk.id);
    }
    for (const s of story.searches) { need(places.has(s.place), `${s.id}: 場所が不正`); checkLines(s.lines, s.id); checkWhen(s.when, s.id); }
    for (const fate of story.fates) {
      need(cast.has(fate.victim) && places.has(fate.place), `${fate.id}: 人か場所が不正`);
      need(fate.omen, `${fate.id}: 気配がない`); checkLines(fate.saved, fate.id); checkLines(fate.away, fate.id);
      checkWhen(fate.when, fate.id); checkWhen(fate.save, fate.id);
    }
    const ids = [...story.acts, ...story.talks, ...story.searches].map((x) => x.id);
    need(new Set(ids).size === ids.length, "id が重複しています");
    for (const f of story.facts) {
      const sources = [...story.acts, ...story.talks, ...story.searches, ...story.fates].filter((x) => (x.facts || []).includes(f.id));
      need(["letter", "ringer"].includes(f.id) || sources.length >= 2, `${f.id}: 知る方法が2つ以上ない`);
    }
    if (problems.length) throw new Error(`物語の形が不正です:\n${problems.join("\n")}`);
  }

  /** 一晩。facts は夜をまたいで残り、ほかは毎晩はじめに戻る。 */
  class Night {
    constructor({ story, selector, seed, facts, saved }) {
      this.story = story;
      this.selector = selector;
      this.rng = createRng(seed);
      this.fallback = new RandomSelector(this.rng);
      this.counts = { slm: 0, fallback: 0 };
      this.picked = [];
      const s = saved || {};
      this.seed = seed;
      this.state = {
        hour: s.hour ?? story.start,
        facts,
        flags: new Set(s.flags || []),
        vars: { ...story.start_vars, ...s.vars },
        trust: { ...Object.fromEntries(story.cast.map((c) => [c.id, 0])), ...s.trust },
      };
      // done: 起きた行動。seen: その場で見たか。heard: 話として聞いた相手
      this.done = (s.done || []).map((d) => ({ ...d, act: story.acts.find((a) => a.id === d.id) }));
      this.said = new Set(s.said || []);
      this.searched = new Set(s.searched || []);
      // 断られた話は、同じ時間のうちはもう言えない
      this.refused = new Map();
      this.now = [];
    }

    save() {
      const { hour, flags, vars, trust } = this.state;
      return {
        hour, flags: [...flags], vars: { ...vars }, trust: { ...trust }, said: [...this.said], searched: [...this.searched],
        done: this.done.map(({ act, ...rest }) => rest),
      };
    }

    apply(effects) {
      if (!effects) return;
      const { vars, flags } = this.state;
      for (const [id, delta] of Object.entries(effects.vars || {})) vars[id] = Math.max(0, vars[id] + delta);
      for (const f of effects.flags || []) flags.add(f);
      for (const f of effects.unset || []) flags.delete(f);
    }

    /** 新しく知ったことだけを返す。 */
    learn(facts = []) {
      const fresh = facts.filter((f) => !this.state.facts.has(f));
      for (const f of fresh) this.state.facts.add(f);
      return fresh;
    }

    /** この時間の、全員の行動を決める。まだ何も起きない。 */
    async plan() {
      const { story, state } = this;
      const free = new Set(story.cast.map((c) => c.id));
      const order = story.cast.map((c) => [this.rng(), c.id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id);
      const now = [];
      for (const who of order) {
        if (!free.has(who)) continue;
        const options = story.acts.filter((a) => a.who === who && (!a.with || free.has(a.with)) &&
          a.hours[0] <= state.hour && state.hour <= a.hours[1] && matches(a.when, state) &&
          !(a.once && this.done.some((d) => d.id === a.id)) &&
          this.done.filter((d) => d.id === a.id && d.hour >= state.hour - 1).length === 0);
        const list = options.length ? options
          : story.acts.filter((a) => a.who === who && !a.with && !a.when && a.hours[0] <= state.hour && state.hour <= a.hours[1]);
        const act = list.length === 1 ? list[0] : await this.choose(who, list);
        free.delete(who);
        if (act.with) free.delete(act.with);
        now.push(act);
        this.picked.push(act.id);
      }
      this.now = now;
      return now;
    }

    /** 本人が知っていることだけを渡し、行動の番号を選ばせる。 */
    async choose(who, acts) {
      const { story, state } = this;
      const name = (id) => story.cast.find((c) => c.id === id).name;
      const me = story.cast.find((c) => c.id === who);
      const list = acts.map((a) => [this.rng(), a]).sort((a, b) => a[0] - b[0]).map(([, a]) => a).slice(0, 9);
      const past = this.done.filter((d) => [d.act.who, d.act.with].includes(who)).slice(-MEMORY_SHOWN)
        .map((d) => `・${d.hour}時 ${d.act.who === who ? "" : `${name(d.act.who)}が、`}${d.act.hint}`);
      const trust = TRUST_WORDS.find(([limit]) => state.trust[who] < limit)[1];
      const request = {
        purpose: "house",
        keys: list.map((a) => a.id),
        instruction:
          `雪で閉ざされた宿の夜。登場人物${me.name}の、次の1時間の行動を選ぶ。${me.name}の性格: ${me.personality} 本人だけの事情: ${me.secret}\n` +
          "性格、事情、今夜の経緯から、いちばん自然な行動の番号を選ぶ。",
        options: list.map((a) => a.hint),
        available: list.map((_, i) => i),
        question: `${past.length ? `今夜したこと:\n${past.join("\n")}\n` : ""}郵便配達の客のことは、${trust}。\n今は${state.hour}時。${me.name}は次に何をするか。`,
        allowNone: false,
        temperature: story.variety / 100,
        weight: (index) => list[index].weight / 100,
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

    /** いまいる場所から聞こえる物音。どの部屋で何が起きたかは言わない。 */
    sounds(from) {
      return this.now.filter((a) => a.sound && a.place !== from).map((a) => a.sound);
    }

    /**
     * 部屋に入る。この時間の全員の行動がここで起きる。
     * 見えるのは、この部屋の出来事と、前に残された跡だけ。
     */
    enter(place) {
      const { hour } = this.state;
      const traces = this.done.filter((d) => d.act.place === place && !d.seen && !d.traced && d.act.trace && d.hour >= hour - 3).slice(-2);
      for (const d of traces) {
        d.traced = true;
        // 燃えかけの火は、見つけたときに消える
        if (d.act.effects && (d.act.effects.flags || []).includes("fire_risk")) this.apply({ unset: ["fire_risk"], vars: { panic: -1 } });
      }
      const scenes = [];
      const facts = [];
      for (const act of this.now) {
        const here = act.place === place;
        const stopped = here && act.caught;
        this.done.push({ id: act.id, hour, seen: here, heard: [], act });
        this.apply(stopped ? act.caught.effects : act.effects);
        if (!here) continue;
        scenes.push({ id: act.id, lines: stopped ? act.caught.lines : act.lines });
        facts.push(...this.learn(stopped ? act.caught.facts : act.facts));
      }
      const present = this.now.filter((a) => a.place === place).flatMap((a) => [a.who, a.with].filter((id) => id && !(a.leaves || []).includes(id)));
      return { place, traces: traces.map((d) => d.act.trace), scenes, present, facts };
    }

    /** 会った人が自分から話す、見ていない出来事。1人につき1つ。 */
    news(who, ask = false) {
      if (who === "hina" && !ask) return null;
      const found = this.done.filter((d) => !d.seen && !d.heard.includes(who) && d.hour < this.state.hour && (d.act.told || {})[who]).at(-1);
      if (!found) return null;
      found.heard.push(who);
      return { id: found.id, lines: found.act.told[who] };
    }

    /** いまここで言えること。大事なものから順に、1人4つまで。 */
    talks(who) {
      return this.story.talks
        .filter((t) => t.to === who && (t.every || !this.said.has(t.id)) && this.refused.get(t.id) !== this.state.hour && matches(t.when, this.state))
        .sort((a, b) => a.rank - b.rank).slice(0, 4);
    }

    say(talk) {
      const { trust } = this.state;
      this.said.add(talk.id);
      if (talk.every) {
        const news = this.news(talk.to, true);
        return { lines: news ? news.lines : this.story.hinaNone, facts: [], cold: false };
      }
      if (talk.cold && trust[talk.to] < talk.need) {
        this.apply(talk.cold.effects);
        this.said.delete(talk.id);
        this.refused.set(talk.id, this.state.hour);
        return { lines: talk.cold.lines, facts: [], cold: true };
      }
      this.apply(talk.effects);
      trust[talk.to] += talk.trust;
      return { lines: talk.lines, facts: this.learn(talk.facts), cold: false };
    }

    /** 誰もいない部屋を調べる。 */
    search(place) {
      const found = this.story.searches.find((s) => s.place === place && !this.searched.has(s.id) && matches(s.when, this.state));
      if (!found) return { lines: this.story.nothing, facts: [] };
      this.searched.add(found.id);
      this.apply(found.effects);
      return { lines: found.lines, facts: this.learn(found.facts) };
    }

    advance() { this.state.hour += 1; }

    canGather() {
      return this.state.hour >= this.story.end - 1 && this.story.facts.every((f) => this.state.facts.has(f.id));
    }

    /** 起きかけていること。危ういものから順に並べる。 */
    coming() {
      const { story, state } = this;
      const danger = (f) => f.base + (f.var ? state.vars[f.var] : 0);
      return story.fates.filter((f) => matches(f.when, state)).sort((a, b) => danger(b) - danger(a));
    }

    /** 0時の直前に、感じ取れる気配。 */
    omens() {
      return this.coming().map((f) => f.omen);
    }

    /** 0時。いた場所の出来事だけに手を出せる。防いでも、次に危ういことが別の場所で起きる。 */
    midnight(place) {
      const { story, state } = this;
      const coming = this.coming();
      const events = [];
      for (const fate of coming) {
        const here = fate.place === place;
        if (here && matches(fate.save, state)) {
          events.push({ id: fate.id, kind: "saved", lines: fate.saved, facts: this.learn(fate.facts) });
          continue;
        }
        const swap = !here && fate.swap && matches(fate.swap.when, state) ? fate.swap : null;
        events.push({
          id: fate.id, kind: here ? "fail" : "away", title: fate.title, victim: swap ? swap.victim : fate.victim,
          lines: here ? fate.fail : (swap || fate).away, facts: here ? this.learn(fate.failFacts) : [],
        });
        return { events, victim: events.at(-1).victim };
      }
      const known = story.quiet.known && matches(story.quiet.known.when, state) ? story.quiet.known : null;
      const listening = place === "genkan";
      events.push({ id: "quiet", kind: "quiet", lines: known ? known.lines : listening ? story.quiet.genkan : story.quiet.other, facts: listening ? this.learn(["ringer"]) : [] });
      return { events, victim: null };
    }

    epilogue() {
      return this.story.epilogue.map((g) => ({ id: g.id, name: g.name, lines: g.variants.find((v) => matches(v.when, this.state)).lines }));
    }
  }

  return { VERSION, checkHouse, matches, Night };
});

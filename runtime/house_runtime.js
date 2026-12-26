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
  const ROOM_LIMIT = 2; // 1つの部屋で同時に起きる行動の数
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
    for (const act of story.acts) for (const take of act.takes || []) checkLines(take, act.id);
    for (const talk of story.talks) for (const take of [...(talk.takes || []), ...((talk.cold && talk.cold.takes) || [])]) checkLines(take, talk.id);
    const { flow } = story;
    for (const id of cast) need((flow.leads[id] || []).length, `flow.leads: ${id} がない`);
    for (const id of cast) {
      const tiers = flow.part[id] || [];
      need(tiers.length === TRUST_WORDS.length, `flow.part: ${id} の段階の数が違う`);
      for (const list of tiers) { need(list.length, `flow.part: ${id} の文章がない`); for (const lines of list) checkLines(lines, `flow.part/${id}`); }
    }
    for (const id of places) need((flow.empty[id] || []).length, `flow.empty: ${id} がない`);
    for (let hour = story.start + 1; hour <= story.end + 1; hour++) need((flow.bells[hour] || []).length, `flow.bells: ${hour} がない`);
    for (const fate of story.fates) need(flow.after[fate.id], `flow.after: ${fate.id} がない`);
    for (const t of flow.thoughts) { checkWhen(t.when, "flow.thoughts"); need(t.texts.length, "flow.thoughts: 文章がない"); }
    for (const [id, list] of Object.entries(flow.nexts)) { need(facts.has(id), `flow.nexts: 事実 ${id} がない`); for (const n of list) checkWhen(n, "flow.nexts"); }
    for (const step of story.finale.steps) if (step.alt) { checkWhen(step.alt.when, "finale"); checkLines(step.alt.lines, "finale"); }
    const ids = [...story.acts, ...story.talks, ...story.searches].map((x) => x.id);
    need(new Set(ids).size === ids.length, "id が重複しています");
    for (const f of story.facts) {
      const sources = [...story.acts, ...story.talks, ...story.searches, ...story.fates].filter((x) => (x.facts || []).includes(f.id));
      need(["letter", "ringer"].includes(f.id) || sources.length >= 2, `${f.id}: 知る方法が2つ以上ない`);
    }
    if (problems.length) throw new Error(`物語の形が不正です:\n${problems.join("\n")}`);
  }

  /** 一晩。facts と shown（見せた文章の数）は夜をまたいで残り、ほかは毎晩はじめに戻る。 */
  class Night {
    constructor({ story, selector, seed, facts, shown = {}, saved }) {
      this.story = story;
      this.selector = selector;
      this.shown = shown;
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

    /** 用意した文章を、見せた回数の順に選ぶ。 */
    turn(key, list) {
      const n = this.shown[key] || 0;
      this.shown[key] = n + 1;
      return list[n % list.length];
    }

    /** 行動の文章。別の書き方をすべて見せたあとは、短く言い換える。 */
    scene(act) {
      const list = [act.lines, ...(act.takes || [])];
      if ((this.shown[act.id] || 0) < list.length) return this.turn(act.id, list);
      const name = this.story.cast.find((c) => c.id === act.who).name;
      return [{ text: `${name}が、${act.hint}。前の夜にも見た。` }];
    }

    /** この時間の、全員の行動を決める。まだ何も起きない。 */
    async plan() {
      const { story, state } = this;
      const free = new Set(story.cast.map((c) => c.id));
      const order = story.cast.map((c) => [this.rng(), c.id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id);
      const now = [];
      // 人に見せられない行動は、誰もいない部屋でだけ起き、あとから誰も入ってこない
      const open = (act) => {
        const there = now.filter((a) => a.place === act.place);
        return there.length < (act.private ? 1 : ROOM_LIMIT) && !there.some((a) => a.private);
      };
      for (const who of order) {
        if (!free.has(who)) continue;
        const options = story.acts.filter((a) => a.who === who && (!a.with || free.has(a.with)) &&
          a.hours[0] <= state.hour && state.hour <= a.hours[1] && matches(a.when, state) &&
          !(a.once && this.done.some((d) => d.id === a.id)) && open(a) &&
          this.done.filter((d) => d.id === a.id && d.hour >= state.hour - 1).length === 0);
        const always = story.acts.filter((a) => a.who === who && !a.with && !a.when && !a.once && a.hours[0] <= state.hour && state.hour <= a.hours[1]);
        const list = [options, always.filter(open), always].find((l) => l.length);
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
      const left = this.done.filter((d) => d.act.place === place && !d.seen && !d.traced && d.act.trace && d.hour >= hour - 3);
      const traces = left.filter((d, i) => left.findLastIndex((x) => x.id === d.id) === i).slice(-2);
      for (const d of left) d.traced = true;
      for (const d of traces) {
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
        const join = scenes.length ? [{ text: this.turn("joins", this.story.flow.joins) }] : [];
        scenes.push({ id: act.id, lines: [...join, ...(stopped ? act.caught.lines : this.scene(act))] });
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
      return { id: found.id, lead: this.turn(`leads/${who}`, this.story.flow.leads[who]), lines: found.act.told[who] };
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
        return { lines: news ? news.lines : this.story.hinaNone, facts: [], cold: false, news: Boolean(news) };
      }
      if (talk.cold && trust[talk.to] < talk.need) {
        this.apply(talk.cold.effects);
        this.said.delete(talk.id);
        this.refused.set(talk.id, this.state.hour);
        return { lines: this.turn(`${talk.id}/cold`, [talk.cold.lines, ...(talk.cold.takes || [])]), facts: [], cold: true };
      }
      this.apply(talk.effects);
      trust[talk.to] += talk.trust;
      return { lines: this.turn(talk.id, [talk.lines, ...(talk.takes || [])]), facts: this.learn(talk.facts), cold: false };
    }

    /** 話を終えて離れるときの一言。親しさで変わる。 */
    part(who) {
      const tier = TRUST_WORDS.findIndex(([limit]) => this.state.trust[who] < limit);
      return this.turn(`part/${who}/${tier}`, this.story.flow.part[who][tier]);
    }

    /** 誰もいない部屋を調べる。 */
    search(place) {
      const found = this.story.searches.find((s) => s.place === place && !this.searched.has(s.id) && matches(s.when, this.state));
      if (!found) return { lines: [{ text: this.turn(`empty/${place}`, this.story.flow.empty[place]) }], facts: [], found: false };
      this.searched.add(found.id);
      this.apply(found.effects);
      return { lines: found.lines, facts: this.learn(found.facts), found: true };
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

    /** 次に確かめたいこと。わかっていないことの先頭から選ぶ。 */
    thought() {
      const found = this.story.flow.thoughts.find((t) => matches(t.when, this.state));
      return found ? this.turn(`thought/${found.texts[0]}`, found.texts) : null;
    }

    /** わかったばかりの事実から浮かぶ、次の疑問。 */
    next(fact) {
      const found = (this.story.flow.nexts[fact] || []).find((n) => matches(n, this.state));
      return found ? found.text : null;
    }

    /** 最後の夜の1段。その夜にもう話が済んでいれば、別の言い方にする。 */
    answer(step) {
      return step.alt && matches(step.alt.when, this.state) ? step.alt.lines : step.right;
    }

    epilogue() {
      return this.story.epilogue.map((g) => ({ id: g.id, name: g.name, lines: g.variants.find((v) => matches(v.when, this.state)).lines }));
    }
  }

  return { VERSION, checkHouse, matches, Night };
});

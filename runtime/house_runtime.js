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

  const inPlace = ({ places, noplaces = [] }, place) => (!places || places.includes(place)) && !noplaces.includes(place);

  /** 条件を満たすか。書かれていない項目は問わない。 */
  function matches(when, state) {
    if (!when) return true;
    return (when.facts || []).every((f) => state.facts.has(f)) &&
      !(when.nofacts || []).some((f) => state.facts.has(f)) &&
      (when.flags || []).every((f) => state.flags.has(f)) &&
      !(when.noflags || []).some((f) => state.flags.has(f)) &&
      (when.vars || []).every(([id, min, max]) => min <= state.vars[id] && state.vars[id] <= max) &&
      (when.trust || []).every(([id, min]) => state.trust[id] >= min) &&
      inPlace(when, state.place) &&
      (when.present || []).every((id) => state.present.has(id)) &&
      !(when.absent || []).some((id) => state.present.has(id)) &&
      (!when.hours || (when.hours[0] <= state.hour && state.hour <= when.hours[1])) &&
      (!when.any || when.any.some((w) => matches(w, state)));
  }

  const takesOf = (x) => [x.lines, ...(x.takes || [])].filter(Boolean);
  const HEAVY = ["sad", "cry", "angry", "serious"];
  /** 重い終わり方か。このあとに、軽い一言を続けない。 */
  const heavy = (lines) => HEAVY.includes((lines.filter((l) => l.mood).at(-1) || {}).mood);

  /** 文章の中で名前や呼び名が出る人。話す本人と相手は数えない。 */
  function mentions(story, texts, except) {
    const text = texts.join("\n").replaceAll("ひなの母親", "");
    return story.cast.filter((c) => !except.includes(c.id) && c.aliases.some((a) => text.includes(a))).map((c) => c.id);
  }
  const words = (lists) => lists.flat().map((l) => l.text);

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
      { flags: story.finale.doorChoices.map((id) => `opened_${id}`) },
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
      for (const id of [...(when.places || []), ...(when.noplaces || [])]) need(places.has(id), `${at}: 場所 ${id} がない`);
      for (const id of [...(when.present || []), ...(when.absent || [])]) need(cast.has(id), `${at}: 人 ${id} がいない`);
      for (const w of when.any || []) checkWhen(w, at);
    };
    const checkLines = (lines, at) => {
      need(Array.isArray(lines) && lines.length > 0, `${at}: 文章がない`);
      for (const l of lines || []) need(l.text && (!l.who || l.who === "you" || cast.has(l.who)), `${at}: 行が不正`);
      for (const l of lines || []) checkWhen(l.when, at);
      need((lines || []).some((l) => !l.when), `${at}: いつでも出せる行がない`);
    };
    // 地の文に出てくる物は、その物がある部屋でだけ使う
    const checkProps = (lines, rooms, at) => {
      for (const l of lines.filter((x) => !x.who)) {
        const used = rooms.filter((place) => !l.when || inPlace(l.when, place));
        for (const [word, where] of Object.entries(story.props)) {
          const wrong = l.text.includes(word) ? used.filter((r) => !where.includes(r)) : [];
          need(!wrong.length, `${at}: 「${word}」は ${wrong.join("、")} に無い（${l.text}）`);
        }
      }
    };
    const roomsOf = (who) => [...new Set(story.acts.filter((a) => [a.who, a.with].includes(who) && !(a.leaves || []).includes(who)).map((a) => a.place))];
    const checkNotes = (x) => { for (const f of Object.keys(x.notes || {})) need([...(x.facts || []), ...(x.failFacts || []), ...((x.caught && x.caught.facts) || [])].includes(f), `${x.id}: 手帳の文 ${f} に、対応する事実がない`); };
    for (const x of [...story.acts, ...story.talks, ...story.searches, ...story.fates]) checkNotes(x);
    for (const act of story.acts) {
      for (const lines of takesOf(act)) checkProps(lines, [act.place], act.id);
      if (act.caught) checkProps(act.caught.lines, [act.place], act.id);
      for (const [who, lines] of Object.entries(act.told || {})) checkProps(lines, roomsOf(who), `${act.id}/${who}`);
      for (const when of Object.values(act.toldWhen || {})) checkWhen(when, act.id);
    }
    for (const talk of story.talks) for (const lines of [...takesOf(talk), ...takesOf(talk.cold || {})]) checkProps(lines, roomsOf(talk.to).filter((place) => !talk.when || inPlace(talk.when, place)), talk.id);
    for (const [who, tiers] of Object.entries(story.flow.part)) for (const lines of tiers.flat()) checkProps(lines, roomsOf(who), `flow.part/${who}`);
    for (const act of story.acts) {
      need(cast.has(act.who) && places.has(act.place) && (!act.with || cast.has(act.with)), `${act.id}: 人か場所が不正`);
      if (!act.caught) checkLines(act.lines, act.id);
      else checkLines(act.caught.lines, act.id);
      for (const [who, lines] of Object.entries(act.told || {})) { need(cast.has(who), `${act.id}: 話す人が不正`); checkLines(lines, act.id); }
      for (const f of [...(act.facts || []), ...((act.caught && act.caught.facts) || [])]) need(facts.has(f), `${act.id}: 事実 ${f} がない`);
      checkWhen(act.when, act.id);
      for (const id of act.apart || []) need(cast.has(id), `${act.id}: 人 ${id} がいない`);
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
      need(fate.missing && fate.calm, `${fate.id}: 姿がないときと、起きなかったときの文がない`);
      checkWhen(fate.when, fate.id);
      if (!fate.pleas) continue;
      checkLines(fate.scene, fate.id); checkLines(fate.fail, fate.id);
      need(fate.lack, `${fate.id}: 届かなかったわけがない`);
      need(fate.pleas.some((p) => p.ok) && fate.pleas.some((p) => !p.ok), `${fate.id}: 届く言葉と、届かない言葉の両方が要る`);
      for (const p of fate.pleas) checkWhen(p.ok, fate.id);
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
    for (const step of story.finale.steps) {
      need(story.facts.some((f) => f.id === step.answer), "finale: 答えの事実がない");
      checkLines(step.right, "finale");
      for (const l of step.lead) checkWhen(l.when, "finale");
      for (const alt of step.alts || []) { checkWhen(alt.when, "finale"); checkLines(alt.lines, "finale"); }
    }
    for (const group of story.epilogue) {
      for (const v of group.variants) { checkWhen(v.when, group.id); checkLines(v.lines, group.id); }
      need(!group.variants.at(-1).when, `${group.id}: いつでも使える文章がない`);
    }
    const ids = [...story.acts, ...story.talks, ...story.searches].map((x) => x.id);
    need(new Set(ids).size === ids.length, "id が重複しています");
    for (const f of story.facts) {
      const sources = [...story.acts, ...story.talks, ...story.searches, ...story.fates].filter((x) => (x.facts || []).includes(f.id));
      checkWhen(f.when, f.id);
      need(f.short && f.clue, `${f.id}: 手帳の言葉がない`);
      need(["letter", "ringer"].includes(f.id) || sources.length >= 2, `${f.id}: 知る方法が2つ以上ない`);
    }
    if (problems.length) throw new Error(`物語の形が不正です:\n${problems.join("\n")}`);
  }

  function change({ vars, flags }, effects) {
    for (const [id, delta] of Object.entries(effects.vars || {})) vars[id] = Math.max(0, vars[id] + delta);
    for (const f of effects.flags || []) flags.add(f);
    for (const f of effects.unset || []) flags.delete(f);
  }

  /** 一晩。facts、shown（見せた文章の数）、texts（手帳の文）は夜をまたいで残り、ほかは毎晩はじめに戻る。 */
  class Night {
    constructor({ story, selector, seed, facts, shown = {}, texts = {}, saved }) {
      this.story = story;
      this.selector = selector;
      this.shown = shown;
      this.texts = texts;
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
        place: null,
        present: new Set(),
      };
      // done: 起きた行動。seen: その場で見たか。heard: 話として聞いた相手
      this.done = (s.done || []).map((d) => ({ ...d, act: story.acts.find((a) => a.id === d.id) }));
      this.said = new Set(s.said || []);
      this.searched = new Set(s.searched || []);
      // この夜に効いたことの記録。by があるものは、プレイヤーがしたこと
      this.log = [...(s.log || [])];
      this.settled = new Set();
      // 断られた話は、同じ時間のうちはもう言えない
      this.refused = new Map();
      this.now = [];
    }

    save() {
      const { hour, flags, vars, trust } = this.state;
      return {
        hour, flags: [...flags], vars: { ...vars }, trust: { ...trust }, said: [...this.said], searched: [...this.searched], log: this.log,
        done: this.done.map(({ act, ...rest }) => rest),
      };
    }

    /** 効果を反映する。by はプレイヤーのしたこと、instead はそれが無かったときの効果。 */
    apply(effects, by = null, instead = null) {
      if (!effects) return;
      this.log.push({ effects, ...(by && { by, instead }) });
      change(this.state, effects);
    }

    /** 新しく知ったことだけを返す。前から知っていることも、新しい中身なら手帳に足す。 */
    learn(facts = [], notes = {}) {
      const fresh = facts.filter((f) => !this.state.facts.has(f));
      for (const f of facts) {
        this.state.facts.add(f);
        const fact = this.story.facts.find((x) => x.id === f);
        if (!fact) continue;
        const list = this.texts[f] = this.texts[f] || [];
        // くわしく知ったあとに、おおまかな話は書き足さない
        if (list.length && fact.rough && !notes[f]) continue;
        const text = notes[f] || fact.text;
        if (!list.includes(text)) list.push(text);
      }
      return fresh;
    }

    /** いまの場所、同席者、知っていることに合う行だけにする。 */
    fit(lines) { return lines.filter((l) => matches(l.when, this.state)); }

    /** 用意した文章を、見せた回数の順に選ぶ。 */
    turn(key, list) {
      const n = this.shown[key] || 0;
      this.shown[key] = n + 1;
      return list[n % list.length];
    }

    /** 行動の文章。別の書き方をすべて見せたあとは、短く言い換える。 */
    scene(act) {
      const list = [act.lines, ...(act.takes || [])];
      if ((this.shown[act.id] || 0) < list.length) return this.fit(this.turn(act.id, list));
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
        const alone = (a, b) => !(a.apart || []).some((id) => [b.who, b.with].includes(id));
        return there.length < (act.private ? 1 : ROOM_LIMIT) && !there.some((a) => a.private || !alone(a, act) || !alone(act, a));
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
      const { state } = this;
      const { hour } = state;
      const here = this.now.filter((a) => a.place === place);
      state.place = place;
      state.present = new Set(here.flatMap((a) => [a.who, a.with]).filter(Boolean));
      const left = this.done.filter((d) => d.act.place === place && !d.seen && !d.traced && d.act.trace && d.hour >= hour - 3);
      const traces = left.filter((d, i) => left.findLastIndex((x) => x.id === d.id) === i).slice(-2);
      for (const d of left) d.traced = true;
      for (const d of traces) {
        // 燃えかけの火は、見つけたときに消える
        if (d.act.effects && (d.act.effects.flags || []).includes("fire_risk")) this.apply({ unset: ["fire_risk"], vars: { panic: -1 } }, { did: this.story.flow.doused });
      }
      const scenes = [];
      const facts = [];
      for (const act of this.now) {
        const seen = here.includes(act);
        const stopped = seen && act.caught;
        this.done.push({ id: act.id, hour, seen, heard: [], act });
        if (stopped) this.apply(act.caught.effects || {}, { met: act.who, hint: act.hint }, act.effects);
        else this.apply(act.effects);
        if (!seen) continue;
        scenes.push({ id: act.id, lines: stopped ? this.fit(act.caught.lines) : this.scene(act) });
        facts.push(...this.learn(stopped ? act.caught.facts : act.facts, act.notes));
      }
      // 重い場面のあとに、軽い場面を続けない
      scenes.sort((a, b) => heavy(a.lines) - heavy(b.lines));
      for (const scene of scenes.slice(1)) scene.lines = [{ text: this.turn("joins", this.story.flow.joins) }, ...scene.lines];
      const present = here.flatMap((a) => [a.who, a.with].filter((id) => id && !(a.leaves || []).includes(id)));
      state.present = new Set(present);
      return { place, traces: traces.map((d) => d.act.trace), scenes, present, facts };
    }

    /** 会った人が自分から話す、見ていない出来事。1人につき1つ。 */
    news(who, ask = false) {
      if (who === "hina" && !ask) return null;
      const found = this.done.filter((d) => !d.seen && !d.heard.includes(who) && d.hour < this.state.hour && (d.act.told || {})[who] &&
        matches((d.act.toldWhen || {})[who], this.state) && !this.overheard(words([d.act.told[who]]), who)).at(-1);
      if (!found) return null;
      found.heard.push(who);
      return { id: found.id, lead: this.turn(`leads/${who}`, this.story.flow.leads[who]), lines: this.fit(found.act.told[who]) };
    }

    /** 話に出てくる人が、いま目の前にいるか。いれば、その話はしない。 */
    overheard(texts, who, absent = []) {
      return [...absent, ...mentions(this.story, texts, [who])].some((id) => this.state.present.has(id));
    }

    /** 人目があって切り出せない話があるか。 */
    hushed(who) {
      return this.sayable(who).some((t) => !t.every && this.watched(t));
    }

    watched(talk) {
      return this.overheard([talk.say, ...words([...takesOf(talk), ...takesOf(talk.cold || {})])], talk.to, talk.absent);
    }

    sayable(who) {
      return this.story.talks.filter((t) => t.to === who && (t.every || !this.said.has(t.id)) && this.refused.get(t.id) !== this.state.hour && matches(t.when, this.state));
    }

    /** いまここで言えること。大事なものから順に、1人4つまで。 */
    talks(who) {
      return this.sayable(who).filter((t) => t.every || !this.watched(t))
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
        return { lines: this.fit(this.turn(`${talk.id}/cold`, takesOf(talk.cold))), facts: [], cold: true };
      }
      const lines = this.fit(this.turn(talk.id, takesOf(talk)));
      this.apply(talk.effects, { to: talk.to, say: talk.say });
      trust[talk.to] += talk.trust;
      return { lines, facts: this.learn(talk.facts, talk.notes), cold: false, heavy: heavy(lines) };
    }

    /** 話を終えて離れるときの一言。親しさで変わる。 */
    part(who) {
      const tier = TRUST_WORDS.findIndex(([limit]) => this.state.trust[who] < limit);
      const list = this.story.flow.part[who][tier].filter((lines) => !this.overheard(words([lines]), who));
      return list.length ? this.fit(this.turn(`part/${who}/${tier}`, list)) : [];
    }

    /** 誰もいない部屋を調べる。 */
    search(place) {
      const found = this.story.searches.find((s) => s.place === place && !this.searched.has(s.id) && matches(s.when, this.state));
      if (!found) return { lines: [{ text: this.turn(`empty/${place}`, this.story.flow.empty[place]) }], facts: [], found: false };
      this.searched.add(found.id);
      this.apply(found.effects);
      return { lines: this.fit(found.lines), facts: this.learn(found.facts, found.notes), found: true };
    }

    advance() { this.state.hour += 1; }

    canGather() {
      return this.state.hour >= this.story.end - 1 && this.story.facts.every((f) => this.state.facts.has(f.id));
    }

    /** 起きかけていること。危ういものから順に並べる。 */
    coming() {
      const { story, state } = this;
      const danger = (f) => f.base + (f.var ? state.vars[f.var] : 0);
      return story.fates.filter((f) => !this.settled.has(f.id) && matches(f.when, state)).sort((a, b) => danger(b) - danger(a));
    }

    /** 0時の直前に、感じ取れる気配。 */
    omens() {
      return this.coming().map((f) => f.omen);
    }

    /**
     * その場で言える言葉。届く言葉は、知っていることか親しさが足りるときだけ混ざる。
     * 知らないうちは、届かない言葉しか思いつかない。
     */
    pleas(fate) {
      const right = fate.pleas.filter((p) => p.ok && matches(p.ok, this.state)).slice(0, 2);
      const list = [...right, ...fate.pleas.filter((p) => !p.ok)];
      const rng = createRng(this.seed + this.story.fates.indexOf(fate));
      return list.map((p) => [rng(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
    }

    /** 目の前で起きかけていることに、言葉をかける。言葉が要らない出来事なら、plea は要らない。 */
    confront(fate, plea = null) {
      const { state, story } = this;
      if (!fate.pleas || (plea && plea.ok && matches(plea.ok, state))) {
        this.settled.add(fate.id);
        return { id: fate.id, kind: "saved", lines: this.fit(fate.saved), facts: this.learn(fate.facts, fate.notes) };
      }
      const knew = fate.pleas.some((p) => p.ok && matches(p.ok, state));
      const why = knew ? story.missed : fate.lack;
      return {
        id: fate.id, kind: "fail", title: fate.title, victim: fate.victim, why,
        lines: [...this.fit(fate.fail), { text: why }], facts: this.learn(fate.failFacts, fate.notes),
      };
    }

    /** 0時に、place で次に起きること。目の前のことなら、まだ決まっていない fate を返す。 */
    strike(place) {
      const { story, state } = this;
      state.place = place;
      // 選んだ場所のことを、先に決める。ほかの場所のことは、そのあとで起きる
      const coming = this.coming();
      const fate = coming.find((f) => f.place === place) || coming[0];
      if (fate && fate.place === place) return { id: fate.id, kind: "here", fate };
      if (fate) {
        const swap = fate.swap && matches(fate.swap.when, state) ? fate.swap : null;
        return { id: fate.id, kind: "away", title: fate.title, victim: swap ? swap.victim : fate.victim, lines: this.fit((swap || fate).away), facts: [] };
      }
      const known = story.quiet.known && matches(story.quiet.known.when, state) ? story.quiet.known : null;
      const listening = place === "genkan";
      return { id: "quiet", kind: "quiet", lines: known ? known.lines : listening ? story.quiet.genkan : story.quiet.other, facts: listening ? this.learn(["ringer"]) : [] };
    }

    /** 0時を通しで進める。言葉は pick が選ぶ。書かなければ、届く言葉があればそれを選ぶ。 */
    midnight(place, pick = (list) => list.find((p) => p.ok) || list[0]) {
      const events = [];
      for (;;) {
        const next = this.strike(place);
        events.push(next.kind === "here" ? this.confront(next.fate, next.fate.pleas ? pick(this.pleas(next.fate)) : null) : next);
        if (events.at(-1).kind !== "saved") return { events, victim: events.at(-1).victim || null };
      }
    }

    /**
     * 起きなかった出来事のうち、プレイヤーがしたことで起きなくなったもの。
     * したことを1つずつ取り消して、同じ夜をたどり直して確かめる。
     */
    causes() {
      const mine = this.log.filter((e) => e.by);
      const without = (skipped) => {
        const state = { ...this.state, vars: { ...this.story.start_vars }, flags: new Set() };
        for (const e of this.log) {
          const effects = skipped.includes(e) ? e.instead : e.effects;
          if (effects) change(state, effects);
        }
        return state;
      };
      const out = [];
      for (const fate of this.story.fates) {
        if (matches(fate.when, this.state)) continue;
        const happens = (skipped) => matches(fate.when, without(skipped));
        let by = mine.filter((e) => happens([e]));
        if (!by.length && happens(mine)) by = mine.filter((e) => fate.var && ((e.effects.vars || {})[fate.var] || 0) < ((e.instead && e.instead.vars) || {})[fate.var] || (e.effects.vars || {})[fate.var] < 0);
        if (by.length) out.push({ id: fate.id, calm: fate.calm, by: by.slice(0, 2).map((e) => e.by) });
      }
      return out;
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
      const alt = (step.alts || []).find((a) => matches(a.when, this.state));
      return this.fit(alt ? alt.lines : step.right);
    }

    /** 最後の夜に見せる手帳の項目。答えのほかに、答えにならないものを3つ混ぜる。 */
    evidence(step) {
      const rng = createRng(this.seed + this.story.finale.steps.indexOf(step));
      const shuffled = (list) => list.map((x) => [rng(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
      const others = this.story.facts.map((f) => f.id).filter((id) => id !== step.answer && !(step.near || []).includes(id));
      return shuffled([step.answer, ...shuffled(others).slice(0, 3)]);
    }

    epilogue() {
      return this.story.epilogue.map((g) => ({ id: g.id, name: g.name, lines: this.fit(g.variants.find((v) => matches(v.when, this.state)).lines) }));
    }
  }

  return { VERSION, checkHouse, matches, Night };
});

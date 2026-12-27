/**
 * ゲーム中の部品。候補集を読み、SLM に番号だけを選ばせて物語を進める。
 *
 * 文章は生成しない。関係の計算・候補の絞り込みは決まった規則で行い、
 * SLM には「入力がどの行動に近いか」と「どの返事が合うか」だけを尋ねる。
 * ブラウザでは window.ScenarioRuntime、Node では require で使う。依存はない。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ScenarioRuntime = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const LIBRARY_VERSION = 1;
  // 1桁の番号は1トークンになる。一度に見せる選択肢をこれ以下にすると、1回の計算で選べる
  const MAX_OPTIONS = 9;
  // 考える過程を先に書くモデルでは、最初の1トークンが答えにならない
  const NO_THINKING = { chat_template_kwargs: { enable_thinking: false } };
  const SLOT_KEYS = ["speaker", "to", "previous", "band", "status"];
  // 要約に載せる出来事の数と、変化とみなす気持ちの差
  const MEMORY_SHOWN = 3;
  const RECENT_LINES = 3;
  const FEELING_MOVED = 10;

  /** 種から決まる乱数（mulberry32）。同じ種なら同じ展開を再現できる。 */
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(items, rng) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function pairKey(a, b) {
    return [a, b].sort().join("+");
  }

  function normalize(text) {
    return text.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  }

  /** 向きのある気持ちと、特別な関係（相棒・恋人など、設定パックで決める）。Python の RelationState と同じ規則。 */
  class RelationState {
    constructor(pack, start) {
      this.pack = pack;
      this.feelings = { ...start.feelings };
      this.bonds = new Map((start.bonds || []).map(([a, b, bond]) => [pairKey(a, b), bond]));
      this.kinds = pack.relations.bonds || [];
    }

    static random(pack, rng) {
      const { initial, spread } = pack.relations;
      const feelings = {};
      for (const a of pack.cast) {
        for (const b of pack.cast) {
          if (a.id === b.id) continue;
          const value = initial + Math.floor(rng() * (2 * spread + 1)) - spread;
          feelings[`${a.id}>${b.id}`] = Math.max(0, Math.min(100, value));
        }
      }
      return new RelationState(pack, { feelings, bonds: [] });
    }

    band(source, target) {
      const value = this.feelings[`${source}>${target}`];
      return this.pack.relations.bands.find((b) => b.min <= value && value <= b.max).id;
    }

    /** 2人が結んでいる特別な関係の ID。無ければ undefined。 */
    bond(a, b) {
      return this.bonds.get(pairKey(a, b));
    }

    status(source, target) {
      const bond = this.bond(source, target);
      if (bond) return bond;
      return this.kinds.some((k) => k.exclusive && this.holds(source, target, k.id)) ? "taken" : "free";
    }

    /** どちらかが、相手以外の人とその関係を結んでいるか。 */
    holds(source, target, kind) {
      return [...this.bonds].some(([key, bond]) => {
        const members = key.split("+");
        return bond === kind && key !== pairKey(source, target) &&
          (members.includes(source) || members.includes(target));
      });
    }

    canChange(source, target, act) {
      const kind = this.kinds.find((k) => k.id === act.status_change);
      return !kind || !kind.exclusive || !this.holds(source, target, kind.id);
    }

    statusLabel(status) {
      if (!this.kinds.length) return "";
      if (status === "free") return "特別な関係はない";
      if (status === "taken") {
        const names = this.kinds.filter((k) => k.exclusive).map((k) => k.label).join("・");
        return `どちらかに別の${names}がいる`;
      }
      return `${this.kinds.find((k) => k.id === status).label}の関係`;
    }

    /** offscreen はプレイヤーのいない間か。設定により、特別な関係を動かす行動を除く。 */
    allowed(source, target, previous, offscreen = false) {
      const band = this.band(source, target);
      const keepBonds = offscreen && this.pack.offscreen.bond_changes === false;
      return this.possible(source, target, previous)
        .filter((act) => (!act.bands || act.bands.includes(band)) && !(keepBonds && act.status_change));
    }

    /** プレイヤーのいない間に、source が target を誘ってできる行動。 */
    activities(source, target, period) {
      const { offscreen } = this.pack;
      if (!offscreen) return [];
      const has = (list, value) => !list || list.includes(value);
      return offscreen.activities.filter((a) =>
        has(a.periods, period) && has(a.who, source) &&
        has(a.bands, this.band(source, target)) && has(a.statuses, this.status(source, target)));
    }

    /** 気持ちの段階を問わず、流れと関係の状態からできる行動。人間の入力に使う。 */
    possible(source, target, previous) {
      const status = this.status(source, target);
      return this.pack.acts.filter((act) => {
        const repliesTo = act.replies_to || [];
        const fits = previous === null ? repliesTo.length === 0 : repliesTo.includes(previous);
        return fits && (!act.statuses || act.statuses.includes(status)) &&
          this.canChange(source, target, act);
      });
    }

    shift(source, target, delta) {
      const key = `${source}>${target}`;
      this.feelings[key] = Math.max(0, Math.min(100, this.feelings[key] + delta));
    }

    apply(source, target, act, offscreen = false) {
      const pace = offscreen ? this.pack.offscreen.pace ?? 100 : 100;
      this.shift(source, target, Math.trunc((act.self_delta * pace) / 100));
      this.shift(target, source, Math.trunc((act.other_delta * pace) / 100));
      if (act.status_change === "end") this.bonds.delete(pairKey(source, target));
      else if (act.status_change) this.bonds.set(pairKey(source, target), act.status_change);
    }

    ending() {
      const { flow, endings } = this.pack;
      if (flow.tier === "matsu") return endings.find((e) => e.id === flow.ending);
      return endings.find((ending) =>
        ending.when.every((cond) => {
          const [a, b] = cond.pair;
          if (cond.status && this.bond(a, b) !== cond.status) return false;
          return !cond.band || (this.band(a, b) === cond.band && this.band(b, a) === cond.band);
        })
      );
    }

    snapshot() {
      return {
        feelings: { ...this.feelings },
        bonds: [...this.bonds].sort().map(([key, bond]) => [...key.split("+"), bond]),
      };
    }
  }

  /** 選べる選択肢だけを番号つきで並べる。番号は、選べないものがあっても変えない。 */
  function optionLines(request) {
    const lines = request.available.map((i) => `${i + 1}. ${request.options[i]}`);
    if (request.allowNone) lines.push(`0. ${request.noneLabel}`);
    return lines;
  }

  /**
   * 次の1トークンの logit だけを読む問い合わせ。
   * - 選択肢までを前に固定し、毎回変わる文だけを最後に置く。前半の計算をサーバーが使い回せる。
   *   使用済みの選択肢も消さずに載せ、選ぶときに外す。
   * - 答えの書き出しをこちらで埋める。埋めないと、小さなモデルは0に偏る。
   */
  function logitBody(request) {
    const shown = { ...request, available: request.options.map((_, i) => i) };
    return {
      temperature: 0,
      max_tokens: 1,
      logprobs: true,
      top_logprobs: 20,
      messages: [
        {
          role: "system",
          content: `${request.instruction}番号だけを答える。\n${optionLines(shown).join("\n")}`,
        },
        { role: "user", content: request.question },
        { role: "assistant", content: "番号: " },
      ],
    };
  }

  /** 番号ごとの対数確率を取り出す。番号が1つも無ければ null。 */
  function readNumberLogits(data, numbers) {
    const first = data.choices[0].logprobs?.content?.[0];
    const found = new Map();
    for (const { token, logprob } of first?.top_logprobs || []) {
      const key = token.trim();
      if (!found.has(key)) found.set(key, logprob);
    }
    if (!numbers.some((n) => found.has(String(n)))) return null;
    return numbers.map((n) => found.get(String(n)) ?? -Infinity);
  }

  /** 対数確率から1つ選ぶ。温度が0なら最大のもの、それ以外は確率に応じて乱数で選ぶ。bias は選択肢ごとの倍率。 */
  function sample(weights, temperature, rng, bias) {
    const best = Math.max(...weights);
    if (!temperature) return weights.indexOf(best);
    const odds = weights.map((w, i) => Math.exp((w - best) / temperature) * (bias ? bias[i] : 1));
    let point = rng() * odds.reduce((sum, x) => sum + x, 0);
    for (const [i, x] of odds.entries()) {
      point -= x;
      if (point < 0) return i;
    }
    return weights.indexOf(best);
  }

  /** 答えを番号だけに縛る指定。llama-cpp-python だけは "json_object" を使う。 */
  function responseFormat(numbers, format) {
    const schema = {
      type: "object",
      properties: { n: { type: "integer", enum: numbers } },
      required: ["n"],
      additionalProperties: false,
    };
    if (format === "json_object") return { type: "json_object", schema };
    return { type: "json_schema", json_schema: { name: "answer", strict: true, schema } };
  }

  const REFUSED = [400, 422, 501]; // 知らない指定を断るときの HTTP の番号

  /**
   * SLM の接続口。端末でもサーバーでも OpenAI 互換 API なので、入力と出力は同じ。
   * 設定: { mode: "device" | "server", device: {base_url, model}, server: {...} }
   * 選べる項目: method（logit / json）、extra_body（問い合わせに足す項目）、timeout_ms、
   *   system_suffix と json_format（json のときだけ使う）
   */
  class HttpSelector {
    constructor(config, fetchImpl) {
      const target = config && config[config.mode];
      if (!["device", "server"].includes(config && config.mode) || !target) {
        throw new Error("SLM の設定は mode（device / server）とその接続先が必要です");
      }
      if (!/^https?:\/\//.test(target.base_url || "") || !target.model) {
        throw new Error("SLM の接続先は http(s) の base_url と model が必要です");
      }
      this.target = target;
      this.method = target.method || "logit";
      if (!["logit", "json"].includes(this.method)) throw new Error("method は logit / json です");
      this.fetch = fetchImpl || ((...args) => fetch(...args));
    }

    /**
     * 選択肢の番号（0始まり）を返す。どれも合わなければ -1。失敗は例外。
     * ふだんは logit で選ぶ。logit を返さないサーバーでは、番号を書かせる方式に切り替える。
     */
    async pick(request) {
      const numbers = request.available.map((i) => i + 1);
      if (request.allowNone) numbers.push(0);
      if (this.method === "logit" && request.options.length <= MAX_OPTIONS) {
        const weights = await this.logits(request, numbers);
        if (weights) {
          const bias = request.weight && numbers.map((n) => request.weight(n - 1));
          return numbers[sample(weights, request.temperature, request.rng, bias)] - 1;
        }
        this.method = "json";
      }
      return (await this.pickByJson(request, numbers)) - 1;
    }

    /** 番号ごとの logit。サーバーが返さないか、指定そのものを受け付けなければ null。 */
    async logits(request, numbers) {
      try {
        return readNumberLogits(await this.post(logitBody(request)), numbers);
      } catch (error) {
        if (REFUSED.includes(error.status)) return null;
        throw error;
      }
    }

    /** 指示と選択肢だけを先に読ませておく。次に選ぶときは、入力の分だけ読めば済む。 */
    async warm(request) {
      if (this.method === "logit") await this.post(logitBody(request));
    }

    async pickByJson(request, numbers) {
      const data = await this.post({
        temperature: Math.min(request.temperature, 1),
        max_tokens: 20,
        messages: [
          {
            role: "system",
            content: `${request.instruction}JSONだけを返す。形式: {"n": 番号}${this.target.system_suffix || ""}`,
          },
          { role: "user", content: `${optionLines(request).join("\n")}\n${request.question}` },
        ],
        response_format: responseFormat(numbers, this.target.json_format),
      });
      const content = data.choices[0].message.content;
      const n = JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1)).n;
      if (!numbers.includes(n)) throw new Error("SLM が選択肢にない番号を返しました");
      return n;
    }

    async post(body) {
      const { base_url, model, extra_body = NO_THINKING, timeout_ms = 15000 } = this.target;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout_ms);
      try {
        const response = await this.fetch(base_url.replace(/\/$/, "") + "/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ model, ...body, ...extra_body }),
        });
        if (!response.ok) {
          throw Object.assign(new Error(`SLM の応答が HTTP ${response.status} でした`), { status: response.status });
        }
        return await response.json();
      } finally {
        clearTimeout(timer);
      }
    }
  }

  /** SLM を使わず乱数で選ぶ。自動確認と、SLM が使えないときの予備に使う。 */
  class RandomSelector {
    constructor(rng) {
      this.rng = rng;
    }

    async pick(request) {
      // 入力の「どれにも当たらない」は乱数では選ばないが、一人で過ごすのは普通の選択肢
      const list = request.purpose === "activity" && request.allowNone
        ? [...request.available, -1] : request.available;
      const weight = request.weight || (() => 1);
      let left = this.rng() * list.reduce((sum, index) => sum + weight(index), 0);
      return list.find((index) => (left -= weight(index)) < 0) ?? list.at(-1);
    }
  }

  function checkLibrary(library) {
    if (!library || library.version !== LIBRARY_VERSION || !Array.isArray(library.candidates)) {
      throw new Error("候補集の形式が違います");
    }
  }

  /** 自由入力と見比べるための、行動の説明。 */
  function describeAct(act) {
    const examples = (act.examples || []).map((text) => `「${text}」`).join("");
    return `${act.label}（${act.hint}）${examples && ` 例: ${examples}`}`;
  }

  /** 1回のプレイ。start → (say)* → ending の順に使う。 */
  class Session {
    constructor({ library, selector, seed, onMiss }) {
      checkLibrary(library);
      this.pack = library.pack;
      this.selector = selector;
      this.rng = createRng(seed);
      this.fallback = new RandomSelector(this.rng);
      this.onMiss = onMiss || (() => {});
      this.state = RelationState.random(this.pack, this.rng);
      this.player = this.pack.cast.find((c) => c.is_player);
      this.others = this.pack.cast.filter((c) => !c.is_player);
      this.startFeelings = { ...this.state.feelings };
      this.memories = [];
      this.round = 0;
      this.log = [];
      this.odd = {};
      this.used = new Set();
      this.pending = null;
      this.present = null; // プレイヤーのいない場面にいる2人。普段は null
      this.stats = { slm: 0, fallback: 0, silence: 0 };
      this.lines = new Map();
      this.oddLines = new Map();
      for (const c of library.candidates) {
        if (c.scene !== this.pack.scene.id) continue;
        const map = c.kind === "odd" ? this.oddLines : this.lines;
        const key =
          c.kind === "odd"
            ? `${c.speaker}|${c.stage}`
            : SLOT_KEYS.map((name) => c[name]).join("|");
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(c);
      }
    }

    get finished() {
      return this.round >= this.pack.flow.rounds;
    }

    name(id) {
      return this.pack.cast.find((c) => c.id === id).name;
    }

    /** 行動、ゲーム側の出来事、別行動中の行動のどれかを ID から返す。 */
    act(id) {
      const { acts, events = [], offscreen } = this.pack;
      return [...acts, ...events, ...(offscreen ? offscreen.activities : [])].find((a) => a.id === id);
    }

    /** 記録に足す。プレイヤーのいない場面なら、その場にいた2人も残す。 */
    record(entry) {
      this.log.push(this.present ? { ...entry, offscreen: true, present: this.present } : entry);
    }

    /** 物語を始める。最初の出来事を返す。 */
    start() {
      this.log.push({ kind: "narration", text: this.pack.flow.opening });
      return this.log.slice();
    }

    /** プレイヤーが答えるべき相手。誰からも話しかけられていなければ null。 */
    get waitingFor() {
      return this.pending ? this.pending.from : null;
    }

    /**
     * 人間の自由入力を1つ受け取り、そのあと起きた出来事を返す。
     * 1入力ごとに「プレイヤーのやり取り」と「ほかの役どうしのやり取り」が進む。
     * onReply には、話した相手の返事が決まった時点の出来事を渡す。画面は続きを待たずに出せる。
     */
    async say(text, to, onReply = () => {}) {
      if (this.finished) throw new Error("この物語は終わっています");
      if (typeof text !== "string" || !text.trim() || text.length > 200) {
        throw new Error("入力は1〜200文字にしてください");
      }
      if (!this.others.some((c) => c.id === to)) throw new Error("話す相手が不正です");
      const from = this.log.length;
      this.beginRound();
      const previous = this.pending && this.pending.from === to ? this.pending.act : null;
      this.pending = null;
      this.log.push({ kind: "input", speaker: this.player.id, to, text });
      if (this.isBlocked(text)) {
        this.log.push({
          kind: "blocked", speaker: to, to: this.player.id, text: this.pack.blocked.reply,
        });
      } else {
        const act = await this.classify(text, to, previous);
        if (act === null) await this.replyOdd(to);
        else {
          this.odd[to] = 0;
          this.log[this.log.length - 1].act = act.id;
          this.apply(this.player.id, to, act);
          if (!(act.replies_to || []).length) await this.speak(to, this.player.id, act.id);
        }
      }
      onReply(this.log.slice(from));
      await this.othersMove();
      this.finishRound();
      return this.log.slice(from);
    }

    /**
     * ゲーム側で起きた出来事（回復した、かばったなど）を伝える。関係が動き、
     * された側がプレイヤー以外なら反応する。会話の回数は進まない。
     */
    async event(id, source, target) {
      if (this.finished) throw new Error("この物語は終わっています");
      const event = (this.pack.events || []).find((e) => e.id === id);
      const known = (who) => this.pack.cast.some((c) => c.id === who);
      if (!event || !known(source) || !known(target) || source === target) {
        throw new Error("出来事の指定が不正です");
      }
      const from = this.log.length;
      this.happen(event, source, target);
      if (target !== this.player.id && this.state.allowed(target, source, id).length) {
        await this.speak(target, source, id);
      }
      return this.log.slice(from);
    }

    /**
     * プレイヤーが別行動をとり、時間が1区切り進む。空いている役がそれぞれ、誰と何をするかを
     * 状況を見て選び、関係が進む。起きたことを返す。どこまで画面に出すかはゲームが決める。
     *   together: プレイヤーと一緒にいて、ほかの役とは会わない役
     *   situation: 選ぶときの参考に SLM へ伝える状況（試験の前日、雨、など）
     */
    async passTime(periodId, { together = [], situation = "" } = {}) {
      if (this.finished) throw new Error("この物語は終わっています");
      const { offscreen } = this.pack;
      const period = offscreen && offscreen.periods.find((p) => p.id === periodId);
      if (!period) throw new Error("時間の区切りの指定が不正です");
      const known = (id) => this.others.some((c) => c.id === id);
      if (!together.every(known) || typeof situation !== "string" || situation.length > 200) {
        throw new Error("別行動の指定が不正です");
      }
      const usesRound = offscreen.uses_round !== false;
      const from = this.log.length;
      if (usesRound) this.beginRound();
      this.pending = null;
      this.log.push({ kind: "period", period: periodId, text: period.label });
      try {
        for (let i = 0; i < (period.moves || 1); i++) {
          const free = shuffled(this.others.map((c) => c.id).filter((id) => !together.includes(id)), this.rng);
          while (free.length) await this.spendTime(free.shift(), free, period, situation);
        }
      } finally {
        this.present = null;
      }
      if (usesRound) this.finishRound();
      return this.log.slice(from);
    }

    /** 1人が過ごし方を選ぶ。誰かを誘ったら、その人を free から外す。 */
    async spendTime(source, free, period, situation) {
      const { offscreen } = this.pack;
      const all = free.flatMap((to) => this.state.activities(source, to, period.id).map((act) => ({ act, to })));
      const options = shuffled(all, this.rng).slice(0, MAX_OPTIONS);
      const solo = offscreen.solo ?? 100;
      const index = !options.length ? -1 : await this.choose(this.activityRequest(source, options, solo, period, situation));
      if (index < 0) {
        this.present = [source];
        this.record({ kind: "solo", speaker: source, text: `${this.name(source)}は一人で過ごした` });
        return;
      }
      const { act, to } = options[index];
      free.splice(free.indexOf(to), 1);
      this.present = [source, to];
      this.happen(act, source, to);
      let [first, second] = [to, source];
      for (let i = 0; i < (offscreen.talk ?? 1); i++) {
        const opener = await this.speak(first, second, null);
        if (opener === null) return;
        await this.speak(second, first, opener);
        [first, second] = [second, first];
      }
    }

    activityRequest(source, options, solo, period, situation) {
      const me = this.pack.cast.find((c) => c.id === source);
      const feelings = [...new Set(options.map((o) => o.to))].map((to) => {
        const label = this.state.statusLabel(this.state.status(source, to));
        return `${this.name(to)}: ${this.bandLabel(this.state.band(source, to))}${label && `。${label}`}`;
      });
      const past = this.memories.filter((m) => m.people.includes(source)).slice(-MEMORY_SHOWN).map((m) => m.text);
      return {
        purpose: "activity",
        instruction:
          `${me.name}の過ごし方を選ぶ。${me.name}の性格: ${me.personality}\n` +
          "性格、相手への気持ち、これまでの経緯に最も合う過ごし方の番号を選ぶ。",
        options: options.map(({ act, to }) => `${this.name(to)}と: ${act.label}（${act.hint}）`),
        available: options.map((_, i) => i),
        question:
          `今: ${period.label}${situation && `。${situation}`}\n気持ち: ${feelings.join(" / ")}\n` +
          (past.length ? `これまで: ${past.join("。")}。\n` : "") + `${me.name}の過ごし方:`,
        allowNone: solo > 0,
        noneLabel: "一人で過ごす",
        // SLM は1つの答えに寄りすぎるので、設定のばらつきと起こりやすさで調整する
        temperature: (this.pack.offscreen.variety ?? 300) / 100,
        weight: (index) => (index < 0 ? solo : options[index].act.weight ?? 100) / 100,
        rng: this.rng,
      };
    }

    /** 台詞の無い出来事を記録し、関係に反映する。 */
    happen(cue, source, target) {
      this.record({ kind: "event", speaker: source, to: target, act: cue.id, text: "" });
      this.apply(source, target, cue);
      this.log.at(-1).text = this.memories.at(-1).text;
    }

    /** 行動や出来事を関係に反映し、後まで残る出来事なら覚える。 */
    apply(source, target, cue) {
      this.state.apply(source, target, cue, Boolean(this.present));
      if (!cue.memory) return;
      const text = cue.memory
        .replaceAll("{from}", this.name(source)).replaceAll("{to}", this.name(target));
      this.memories.push({ people: [source, target], text, at: this.log.length - 1, present: this.present });
    }

    bandLabel(id) {
      return this.pack.relations.bands.find((b) => b.id === id).label;
    }

    /**
     * 返事を選ぶための、これまでの短い要約と直近の会話。文章は数値と出来事の記録からプログラムが組み立てる。
     * 話し手が知りえないこと（相手が自分をどう思っているか）は入れない。
     */
    recall(speaker, to) {
      const parts = [];
      // その場にいなかった会話や出来事は、本人には分からない
      const knows = (e) => !e.present || e.present.includes(speaker);
      const recent = this.log.map((e, at) => ({ ...e, at }))
        .filter((e) => e.to && e.text && knows(e)).slice(-RECENT_LINES);
      const since = recent.length ? recent[0].at : 0;
      // 直近の会話に見えている出来事は、二重に書かない
      const involved = this.memories.filter((m) =>
        m.at < since && knows(m) && (m.people.includes(speaker) || m.people.includes(to)));
      const texts = [...new Set(involved.map((m) => m.text).reverse())].slice(0, MEMORY_SHOWN);
      if (texts.length) parts.push(`これまで: ${texts.reverse().join("。")}。`);

      const key = `${speaker}>${to}`;
      const moved = this.state.feelings[key] - this.startFeelings[key];
      const first = new RelationState(this.pack, { feelings: this.startFeelings }).band(speaker, to);
      const now = this.state.band(speaker, to);
      if (first !== now) {
        parts.push(`気持ちの変化: 「${this.bandLabel(first)}」から「${this.bandLabel(now)}」に変わった。`);
      } else if (Math.abs(moved) >= FEELING_MOVED) {
        parts.push(`気持ちの変化: ${moved > 0 ? "前より良くなった" : "前より悪くなった"}。`);
      }

      const around = this.pack.cast
        .filter((c) => c.id !== speaker && c.id !== to)
        .flatMap((c) => this.around(speaker, to, c));
      if (around.length) parts.push(`周り: ${around.join("。")}。`);
      parts.push("会話:", ...recent.map((e) => e.kind === "event"
        ? `（${e.text}）`
        : `${this.name(e.speaker)}→${this.name(e.to)}: ${e.text}`));
      if (!recent.length) parts.push("（始まったばかり）");
      return `${parts.join("\n")}\n`;
    }

    /** 話し手と相手それぞれの、別の1人との関係。ふつうの関係は書かない。 */
    around(speaker, to, third) {
      const { bands } = this.pack.relations;
      const strong = [bands[0].id, bands.at(-1).id];
      return [speaker, to].flatMap((who) => {
        const pair = `${this.name(who)}と${third.name}`;
        const bond = this.state.bond(who, third.id);
        if (bond) return [`${pair}は${this.state.statusLabel(bond)}`];
        const band = this.state.band(who, third.id);
        // プレイヤーの気持ちは人間が決めるもので、数値からは分からない
        if (who === this.player.id || bands.length < 2 || !strong.includes(band)) return [];
        return [`${this.name(who)}は${third.name}を「${this.bandLabel(band)}」`];
      });
    }

    beginRound() {
      this.round += 1;
      if (this.pack.flow.tier === "ume") return;
      for (const beat of this.pack.flow.beats || []) {
        if (beat.round === this.round) this.log.push({ kind: "narration", text: beat.text });
      }
    }

    finishRound() {
      if (!this.finished) return;
      const ending = this.state.ending();
      this.log.push({ kind: "ending", id: ending.id, label: ending.label, text: ending.text });
    }

    isBlocked(text) {
      const plain = normalize(text);
      return this.pack.blocked.words.some((word) => plain.includes(normalize(word)));
    }

    /**
     * 自由入力を行動に対応づける。どれにも当たらなければ null。
     * 相手の行動への返事待ちなら、先に返事として読み、違えば新しい話として読む。
     * 気持ちは人間が決めるものなので、数値の段階では選択肢を縛らない。
     */
    async classify(text, to, previous) {
      for (const request of this.classifyRequests(text, to, previous)) {
        const index = await this.choose(request);
        if (index >= 0) return request.acts[index];
      }
      return null;
    }

    classifyRequests(text, to, previous) {
      const { state, player } = this;
      const make = (acts, situation, noneLabel) => ({
        purpose: "classify",
        acts,
        instruction: `ゲームの入力を分類する。入力の意味に最も近い種類の番号を選ぶ。${situation}`,
        options: acts.map(describeAct),
        available: acts.map((_, i) => i),
        question: `入力（相手に向けた言葉）: 「${text}」`,
        allowNone: true,
        noneLabel,
        temperature: 0,
      });
      const requests = [make(
        state.possible(player.id, to, null), "入力の種類を選ぶ。",
        "どれにも当たらない（意味不明、会話になっていない）",
      )];
      if (previous !== null) {
        const { label, hint } = this.act(previous);
        requests.unshift(make(
          state.possible(player.id, to, previous),
          `相手がした行動: ${label}（${hint}）。それに対する返事の種類を選ぶ。`,
          "返事になっていない（別の話、意味不明）",
        ));
      }
      return requests.filter((request) => request.acts.length);
    }

    /** 人間が文章を考えている間に、入力を読むための指示を SLM に読ませておく。 */
    async warm() {
      if (this.finished || !this.selector.warm) return;
      const { waitingFor } = this;
      const to = waitingFor || this.others[0].id;
      const requests = this.classifyRequests("", to, waitingFor && this.pending.act);
      // 温めは速さのためだけなので、失敗しても遊びには影響させない
      await Promise.allSettled(requests.map((request) => this.selector.warm(request)));
    }

    /** 変な入力への反応。続けるほど段階が進み、最後は関係が大きく悪くなる。 */
    async replyOdd(speaker) {
      const stages = this.pack.odd_replies;
      const count = this.odd[speaker] || 0;
      const stage = stages[Math.min(count, stages.length - 1)];
      this.odd[speaker] = count + 1;
      const pool = this.oddLines.get(`${speaker}|${stage.id}`) || [];
      const line = pool.length ? pool[Math.floor(this.rng() * pool.length)] : null;
      this.state.shift(speaker, this.player.id, stage.delta);
      this.log.push({
        kind: "odd", speaker, to: this.player.id, stage: stage.id,
        candidate: line ? line.id : null, text: line ? line.text : this.pack.silence,
      });
    }

    /** プレイヤー以外の1人が動く。相手はプレイヤーのことも、別の役のこともある。 */
    async othersMove() {
      const speaker = this.others[(this.round + 1) % this.others.length];
      const targets = this.pack.cast.filter((c) => c.id !== speaker.id);
      const target = targets[Math.floor(this.rng() * targets.length)];
      if (target.is_player && this.finished) return;
      const act = await this.speak(speaker.id, target.id, null);
      if (act === null) return;
      if (target.is_player) this.pending = { from: speaker.id, act };
      else await this.speak(target.id, speaker.id, act);
    }

    /**
     * 使える候補を絞る。lines は SLM に見せる一覧、available はその中で選べる番号。
     * 一覧に収まるときは並びを変えず、使用済みも残す。同じ場面の問い合わせが同じ形になる。
     */
    shortlist(speaker, to, previous) {
      const slot = {
        speaker, to, previous,
        band: this.state.band(speaker, to), status: this.state.status(speaker, to),
      };
      const pool = this.lines.get(SLOT_KEYS.map((name) => slot[name]).join("|")) || [];
      const allowed = new Set(this.state.allowed(speaker, to, previous, Boolean(this.present)).map((act) => act.id));
      const missing = [...allowed].some((id) => !pool.some((c) => c.act === id));
      if (missing) this.onMiss(slot);
      const usable = pool.filter((c) => allowed.has(c.act));
      const unused = usable.filter((c) => !this.used.has(c.id));
      // 同じ台詞の繰り返しは避けるが、使い切ったときは黙るより繰り返す
      const fresh = unused.length ? unused : usable;
      const lines = usable.length <= MAX_OPTIONS ? usable : this.mixActs(fresh);
      return { lines, available: lines.flatMap((c, i) => (fresh.includes(c) ? [i] : [])) };
    }

    /** 行動の種類が偏らないように、見せる件数まで減らす。 */
    mixActs(candidates) {
      const byAct = new Map();
      for (const c of shuffled(candidates, this.rng)) {
        if (!byAct.has(c.act)) byAct.set(c.act, []);
        byAct.get(c.act).push(c);
      }
      const picked = [];
      const queues = shuffled([...byAct.values()], this.rng);
      while (picked.length < MAX_OPTIONS && queues.some((q) => q.length)) {
        for (const queue of queues) {
          if (queue.length && picked.length < MAX_OPTIONS) picked.push(queue.shift());
        }
      }
      return picked;
    }

    /** 1人の発言・行動を SLM に選ばせて反映する。行動の ID（黙ったときは null）を返す。 */
    async speak(speaker, to, previous) {
      const { lines, available } = this.shortlist(speaker, to, previous);
      if (!lines.length) {
        this.stats.silence += 1;
        this.record({ kind: "silence", speaker, to, text: this.pack.silence });
        return null;
      }
      const me = this.pack.cast.find((c) => c.id === speaker);
      const band = this.state.band(speaker, to);
      const status = this.state.status(speaker, to);
      const index = available.length === 1 ? available[0] : await this.choose({
        purpose: "reply",
        instruction:
          `${me.name}が${this.name(to)}に言う台詞を選ぶ。` +
          `${me.name}の性格: ${me.personality}${this.name(to)}への気持ち: ${this.bandLabel(band)}。` +
          `${this.state.statusLabel(status)}\nこれまでの経緯と会話に自然につながり、性格と気持ちに合う台詞の番号を選ぶ。`,
        options: lines.map((c) => `（${this.act(c.act).label}）${c.text}`),
        available,
        question: `${this.recall(speaker, to)}${me.name}→${this.name(to)}:`,
        allowNone: false,
        temperature: 0.8,
        rng: this.rng,
      });
      const chosen = lines[index];
      this.used.add(chosen.id);
      this.record({
        kind: "line", speaker, to, act: chosen.act, previous, band, status,
        candidate: chosen.id, text: chosen.text,
      });
      this.apply(speaker, to, this.act(chosen.act));
      return chosen.act;
    }

    /** SLM に選ばせる。失敗したら乱数で選び、話を止めない。 */
    async choose(request) {
      try {
        const index = await this.selector.pick(request);
        if (!request.available.includes(index) && !(request.allowNone && index === -1)) {
          throw new Error("選択の結果が範囲外です");
        }
        this.stats.slm += 1;
        return index;
      } catch (error) {
        this.stats.fallback += 1;
        this.lastError = error;
        return this.fallback.pick(request);
      }
    }
  }

  return { HttpSelector, RandomSelector, RelationState, Session, createRng, normalize };
});

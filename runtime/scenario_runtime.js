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
  const SHORTLIST = 8;
  const SLOT_KEYS = ["speaker", "to", "previous", "band", "status"];
  const STATUS_LABELS = {
    free: "付き合っていない",
    lovers: "付き合っている",
    taken: "どちらかに別の恋人がいる",
  };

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

  function normalize(text) {
    return text.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  }

  /** 向きのある気持ちと交際の状態。Python の RelationState と同じ規則。 */
  class RelationState {
    constructor(pack, start) {
      this.pack = pack;
      this.feelings = { ...start.feelings };
      this.lovers = new Set(start.lovers.map((pair) => pair.slice().sort().join("+")));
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
      return new RelationState(pack, { feelings, lovers: [] });
    }

    band(source, target) {
      const value = this.feelings[`${source}>${target}`];
      return this.pack.relations.bands.find((b) => b.min <= value && value <= b.max).id;
    }

    isLovers(a, b) {
      return this.lovers.has([a, b].sort().join("+"));
    }

    status(source, target) {
      if (this.isLovers(source, target)) return "lovers";
      for (const pair of this.lovers) {
        const members = pair.split("+");
        if (members.includes(source) || members.includes(target)) return "taken";
      }
      return "free";
    }

    allowed(source, target, previous) {
      const band = this.band(source, target);
      return this.possible(source, target, previous)
        .filter((act) => !act.bands || act.bands.includes(band));
    }

    /** 気持ちの段階を問わず、流れと交際の状態からできる行動。人間の入力に使う。 */
    possible(source, target, previous) {
      const status = this.status(source, target);
      return this.pack.acts.filter((act) => {
        const repliesTo = act.replies_to || [];
        const fits = previous === null ? repliesTo.length === 0 : repliesTo.includes(previous);
        return fits && (!act.statuses || act.statuses.includes(status));
      });
    }

    shift(source, target, delta) {
      const key = `${source}>${target}`;
      this.feelings[key] = Math.max(0, Math.min(100, this.feelings[key] + delta));
    }

    apply(source, target, act) {
      this.shift(source, target, act.self_delta);
      this.shift(target, source, act.other_delta);
      const pair = [source, target].sort().join("+");
      if (act.status_change === "lovers") this.lovers.add(pair);
      else if (act.status_change === "breakup") this.lovers.delete(pair);
    }

    ending() {
      const { flow, endings } = this.pack;
      if (flow.tier === "matsu") return endings.find((e) => e.id === flow.ending);
      return endings.find((ending) =>
        ending.when.every((cond) => {
          const [a, b] = cond.pair;
          if (cond.status && this.isLovers(a, b) !== (cond.status === "lovers")) return false;
          return !cond.band || (this.band(a, b) === cond.band && this.band(b, a) === cond.band);
        })
      );
    }

    snapshot() {
      return {
        feelings: { ...this.feelings },
        lovers: [...this.lovers].sort().map((pair) => pair.split("+")),
      };
    }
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

  /**
   * SLM の接続口。端末でもサーバーでも OpenAI 互換 API なので、入力と出力は同じ。
   * 設定: { mode: "device" | "server", device: {base_url, model}, server: {...} }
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
      this.fetch = fetchImpl || ((...args) => fetch(...args));
    }

    /** 選択肢の番号（0始まり）を返す。どれも合わなければ -1。失敗は例外。 */
    async pick(request) {
      const { base_url, model, system_suffix = "", json_format, timeout_ms = 15000 } = this.target;
      const numbers = request.options.map((_, i) => i + 1);
      const lines = request.options.map((option, i) => `${i + 1}. ${option}`);
      if (request.allowNone) {
        numbers.push(0);
        lines.push(`0. ${request.noneLabel}`);
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout_ms);
      try {
        const response = await this.fetch(base_url.replace(/\/$/, "") + "/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            temperature: request.temperature,
            max_tokens: 20,
            messages: [
              { role: "system", content: request.system + system_suffix },
              { role: "user", content: [request.situation, ...lines, request.question || ""].join("\n").trim() },
            ],
            response_format: responseFormat(numbers, json_format),
          }),
        });
        if (!response.ok) throw new Error(`SLM の応答が HTTP ${response.status} でした`);
        const data = await response.json();
        const content = data.choices[0].message.content;
        const n = JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1)).n;
        if (!numbers.includes(n)) throw new Error("SLM が選択肢にない番号を返しました");
        return n - 1;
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
      return Math.floor(this.rng() * request.options.length);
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
      this.round = 0;
      this.log = [];
      this.odd = {};
      this.used = new Set();
      this.pending = null;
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

    act(id) {
      return this.pack.acts.find((act) => act.id === id);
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
     */
    async say(text, to) {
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
          this.state.apply(this.player.id, to, act);
          if (!(act.replies_to || []).length) await this.speak(to, this.player.id, act.id);
        }
      }
      await this.othersMove();
      this.finishRound();
      return this.log.slice(from);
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
      const { state, player } = this;
      if (previous !== null) {
        const reply = await this.matchAct(
          text, to, state.possible(player.id, to, previous),
          `${this.name(to)}がした行動: ${this.act(previous).label}（${this.act(previous).hint}）\n` +
            "それに対する返事の種類を選ぶ。",
          "返事になっていない（別の話、意味不明）",
        );
        if (reply !== null) return reply;
      }
      return this.matchAct(
        text, to, state.possible(player.id, to, null), "入力の種類を選ぶ。",
        "どれにも当たらない（意味不明、会話になっていない）",
      );
    }

    /** 並びを固定し、入力を最後に置く。前半が毎回同じになり、モデルが使い回せて速い。 */
    async matchAct(text, to, options, situation, noneLabel) {
      if (!options.length) return null;
      const index = await this.choose({
        purpose: "classify",
        system:
          "ゲームの入力を分類する。入力の意味に最も近い種類の番号を選ぶ。" +
          'JSONだけを返す。形式: {"n": 番号}',
        situation,
        options: options.map(describeAct),
        question: `入力（${this.name(to)}に向けた言葉）: 「${text}」`,
        allowNone: true,
        noneLabel,
        temperature: 0,
      });
      return index < 0 ? null : options[index];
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

    /** 使える候補だけに絞り、行動の種類が偏らないように数件を選ぶ。 */
    shortlist(speaker, to, previous) {
      const slot = {
        speaker, to, previous,
        band: this.state.band(speaker, to), status: this.state.status(speaker, to),
      };
      const pool = this.lines.get(SLOT_KEYS.map((name) => slot[name]).join("|")) || [];
      const allowed = new Set(this.state.allowed(speaker, to, previous).map((act) => act.id));
      const missing = [...allowed].some((id) => !pool.some((c) => c.act === id));
      if (missing) this.onMiss(slot);
      const usable = pool.filter((c) => allowed.has(c.act));
      const unused = usable.filter((c) => !this.used.has(c.id));
      // 同じ台詞の繰り返しは避けるが、使い切ったときは黙るより繰り返す
      const fresh = unused.length ? unused : usable;
      const byAct = new Map();
      for (const c of shuffled(fresh, this.rng)) {
        if (!byAct.has(c.act)) byAct.set(c.act, []);
        byAct.get(c.act).push(c);
      }
      const picked = [];
      const queues = shuffled([...byAct.values()], this.rng);
      while (picked.length < SHORTLIST && queues.some((q) => q.length)) {
        for (const queue of queues) {
          if (queue.length && picked.length < SHORTLIST) picked.push(queue.shift());
        }
      }
      return shuffled(picked, this.rng);
    }

    /** 1人の発言・行動を SLM に選ばせて反映する。行動の ID（黙ったときは null）を返す。 */
    async speak(speaker, to, previous) {
      const list = this.shortlist(speaker, to, previous);
      if (!list.length) {
        this.stats.silence += 1;
        this.log.push({ kind: "silence", speaker, to, text: this.pack.silence });
        return null;
      }
      const me = this.pack.cast.find((c) => c.id === speaker);
      const band = this.state.band(speaker, to);
      const status = this.state.status(speaker, to);
      const label = this.pack.relations.bands.find((b) => b.id === band).label;
      const recent = this.log
        .filter((e) => e.speaker && e.text)
        .slice(-4)
        .map((e) => `${this.name(e.speaker)}→${this.name(e.to)}: ${e.text}`);
      const index = list.length === 1 ? 0 : await this.choose({
        purpose: "reply",
        system:
          `${me.name}の次の発言を選ぶ。性格と気持ちに合い、会話が自然につながるものを1つ選ぶ。` +
          'JSONだけを返す。形式: {"n": 番号}',
        situation:
          `性格: ${me.personality}\n${this.name(to)}への気持ち: ${label}。` +
          `${STATUS_LABELS[status]}\n会話:\n${recent.join("\n") || "（始まったばかり）"}\n` +
          `${me.name}から${this.name(to)}への発言の候補:`,
        options: list.map((c) => `（${this.act(c.act).label}）${c.text}`),
        allowNone: false,
        temperature: 0.8,
      });
      const chosen = list[index];
      this.used.add(chosen.id);
      this.log.push({
        kind: "line", speaker, to, act: chosen.act, previous, band, status,
        candidate: chosen.id, text: chosen.text,
      });
      this.state.apply(speaker, to, this.act(chosen.act));
      return chosen.act;
    }

    /** SLM に選ばせる。失敗したら乱数で選び、話を止めない。 */
    async choose(request) {
      try {
        const index = await this.selector.pick(request);
        const lowest = request.allowNone ? -1 : 0;
        if (!Number.isInteger(index) || index < lowest || index >= request.options.length) {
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

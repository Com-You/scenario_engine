(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PART1_ENGINE = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STATE_VERSION = 3;
  const TICK_LIMIT = 24;
  const CHAPTER_SIZE = 8;
  const YUKI_DECISION_TICK = 15;
  const FINAL_START_FLAG = "決勝戦開始";
  const FINAL_WIN_FLAG = "決勝勝利";
  const ROMANCE_CARD_MIN = 40;
  const FINAL_CARD_BONUS = 20;
  const NONE_CARD_MAX_SCORE = 130;
  const GAUGE_ANALYZE_FACTOR = 1.1;
  const SAVE_RAW_MAX_BYTES = 256 * 1024;
  const SCENE_LAST_USED_MAX_KEYS = 1000;
  const PAIR_HISTORY_MAX_KEYS = 10;
  const STORY_LAST_FIRED_MAX_KEYS = 100;
  const PAIR_HISTORY_ENTRIES_MAX = 500;
  const PAIR_FLAGS_MAX = 100;
  const FLAG_TEXT_MAX = 200;
  const SUMMARY_TEXT_MAX = 500;
  const META_TEXT_MAX = 100;
  const META_LIST_MAX = 100;
  const SECRET_STAGE_MAX = 3;
  const CLEARS_MAX = 100000;
  const WORLD_SUMMARY_MAX = 200;
  const WORLD_KIND_MAX = 50;
  const DEFAULT_FALLBACK_ENDING_KEY = "END-fallback";
  const WITNESS_PART_MIN = 3;
  const ROUTE_FLAG_KEYS = Object.freeze([
    "minato_notebook",
    "sena_tired",
    "akagi_confession",
    "ren_past"
  ]);
  const INTENT_KINDS = Object.freeze(["seek", "support", "rival", "avoid", "practice", "rest"]);
  const INTENT_KIND_SET = Object.freeze({
    seek: true,
    support: true,
    rival: true,
    avoid: true,
    practice: true,
    rest: true
  });
  const TARGETED_INTENT_SET = Object.freeze({
    seek: true,
    support: true,
    rival: true,
    avoid: true
  });
  const INTENT_BASE = Object.freeze({
    seek: 10,
    support: 5,
    rival: 5,
    avoid: 0,
    practice: 8,
    rest: 4
  });
  const INTENT_EVENT_KINDS = Object.freeze({
    seek: Object.freeze(["bond", "daily"]),
    support: Object.freeze(["bond", "daily"]),
    rival: Object.freeze(["rivalry", "conflict", "daily"]),
    avoid: Object.freeze(["conflict", "daily"])
  });
  const INTENT_EVENT_PRIORITY = Object.freeze(["rival", "avoid", "support", "seek"]);
  const ENDING_OUTCOMES = Object.freeze([
    "champion",
    "finalist",
    "bad_burnout",
    "bad_broken",
    "hidden",
    "true",
    "character",
    "none"
  ]);
  const READ_LINE_PATTERN = /^[0-9a-f]{8}$/;
  const TEXT_SPEEDS = Object.freeze(["instant", "fast", "normal", "slow"]);
  const FONT_SCALES = Object.freeze(["s", "m", "l"]);
  const REDUCED_MOTIONS = Object.freeze(["auto", "on", "off"]);
  const META_KEYS = Object.freeze([
    "seenEndings",
    "seenVignettes",
    "readLineIds",
    "clears",
    "cards",
    "titles",
    "secretsOpened",
    "hiddenLinesSeen"
  ]);

  const RULES = Object.freeze({
    STAT_MAX: 100,
    PRACTICE_GAIN: 9,
    PRACTICE_GAIN_LOW: 3,
    PRACTICE_LOW_STAMINA: 20,
    PRACTICE_STAMINA_COST: 12,
    REST_GAIN: 30,
    GEAR_COST: 1200,
    GEAR_MAX: 5,
    WORK_BASE: 700,
    WORK_PER_PRECISION: 8,
    WORK_STAMINA_COST: 14,
    FRESH_WINDOW: 4,
    LOG_MAX: 50,
    LAST_EFFECTS_MAX: 20,
    SUPPORT_MIN: 55,
    MATCH_THRESHOLDS: Object.freeze({ region: 40, semi: 55, final: 60 }),
    MATCH_ROUNDS: Object.freeze({ region: 1, semi: 2, final: 3 }),
    SUPPORT_POWER_BONUS: 6,
    FINAL_WORDS_BONUS: 3,
    RANK_S_GAP: 15,
    RANK_A_GAP: 5,
    CHAPTER_COUNT: 3,
    RENKEI_AFFINITY: 2,
    RENKEI_TRUST: 2,
    RENKEI_STAMINA_COST: 8,
    CHOUSEI_STAMINA_GAIN: 12,
    CHOUSEI_SKILL_GAIN: 2,
    GAUGE_PERIOD_MS: 1600,
    WORLD_LOG_MAX: 80,
    WORLD_EVENTS_PER_TICK: 2,
    WORLD_PAIRS_MAX: 6,
    RUMOR_SPREAD_MAX: 3,
    RUMOR_CHANCE: 40,
    RUMOR_TTL: 3,
    PAIR_COOLDOWN: 4,
    WORLD_EVENT_CHANCE: 60,
    ARC_STAGES: 3,
    PAIR_DRAMA_GAP: 25,
    PAIR_DRAMA_BOND: 70,
    INTENT_RECENT_TICKS: 2,
    INTENT_PENALTY: 20,
    INTENT_REPEAT_PENALTY: 8,
    INTENT_JITTER: 7,
    INTENT_CONTEXT_RECENT: 5,
    ENDING_REGISTRY_MIN: 18,
    SAVE_SLOTS: 3,
    READ_LINES_MAX: 5000,
    BACKLOG_MAX: 200,
    STATE_MAX_BYTES: 128 * 1024,
    DAY_MOODS: 5,
    NG_PLUS_MIN_CLEARS: 1
  });

  const KIND_ORDER = Object.freeze({ ending: 0, special: 1, fixed: 2 });
  const MATCH_SCHEDULE = Object.freeze([
    Object.freeze({ tick: 6, kind: "region" }),
    Object.freeze({ tick: 10, kind: "semi" }),
    Object.freeze({ tick: 18, kind: "final" })
  ]);
  const CHAPTERS = Object.freeze([
    Object.freeze({ title: "拾われた新人", goals: Object.freeze({ talk: 1, practice: 1 }) }),
    Object.freeze({ title: "壁と仲間", goals: Object.freeze({ talk: 2, gear: 1 }) }),
    Object.freeze({ title: "日本一", goals: Object.freeze({}) })
  ]);
  const ACTION_TITLES = Object.freeze({
    practice: "練習",
    rest: "休む",
    gear: "整備",
    work: "バイト",
    talk: "交流",
    final: "決勝"
  });
  const C_TOKEN_PATTERN = /\{c(?:_first|_honorific|_catch)?\}/;
  const CARD_ID_SET = Object.freeze({
    epi_minato: true,
    epi_sena: true,
    epi_sena_romance: true,
    epi_akagi: true,
    epi_kurogane: true,
    epi_none: true
  });
  const DECISION_OPTIONS = Object.freeze({
    semi: Object.freeze(["cheer", "provoke", "silent"]),
    yuki: Object.freeze(["honest", "dodge"]),
    final: Object.freeze(["minato", "yuki", "akagi", "kurogane"])
  });
  const FINAL_CHOICE_TO_CHAR = Object.freeze({
    minato: "minato",
    yuki: "sena",
    akagi: "akagi",
    kurogane: "kurogane_jr"
  });
  const SUPPORT_DEFS = Object.freeze([
    Object.freeze({
      id: "minato_command",
      charId: "minato",
      axis: "trust",
      label: "采配",
      detail: "各ラウンドのスコアを50未満から50へ底上げ"
    }),
    Object.freeze({
      id: "sena_heal",
      charId: "sena",
      axis: "affinity",
      label: "手当て",
      detail: "最低スコアを平均値で置換"
    }),
    Object.freeze({
      id: "akagi_spirit",
      charId: "akagi",
      axis: "affinity",
      label: "気合",
      detail: "決勝の power を底上げ"
    }),
    Object.freeze({
      id: "kurogane_analyze",
      charId: "kurogane_jr",
      axis: "trust",
      label: "解析",
      detail: "ゲージ速度 -10%"
    })
  ]);
  const SUPPORT_ID_SET = Object.freeze({
    minato_command: true,
    sena_heal: true,
    akagi_spirit: true,
    kurogane_analyze: true
  });
  const STATE_KEYS = Object.freeze([
    "version",
    "seed",
    "tick",
    "playerId",
    "chapter",
    "phase",
    "locations",
    "feelings",
    "pairFlags",
    "pairHistory",
    "sceneLastUsed",
    "story",
    "stats",
    "match",
    "bracket",
    "decisions",
    "chapterGoals",
    "matchCount",
    "forceStory",
    "supportUsed",
    "lastEffects",
    "log",
    "world",
    "arcs",
    "routeFlags",
    "endingKey"
  ]);
  const STATE_KEYS_V2 = Object.freeze([
    "version",
    "seed",
    "tick",
    "playerId",
    "chapter",
    "phase",
    "locations",
    "feelings",
    "pairFlags",
    "pairHistory",
    "sceneLastUsed",
    "story",
    "stats",
    "match",
    "bracket",
    "decisions",
    "chapterGoals",
    "matchCount",
    "forceStory",
    "supportUsed",
    "lastEffects",
    "log",
    "ending"
  ]);
  const WORLD_ENTRY_KEYS = Object.freeze([
    "id",
    "tick",
    "pairKey",
    "place",
    "kind",
    "summaryKey",
    "witnessMask",
    "knowMask"
  ]);
  const SAVE_WRAPPER_KEYS = Object.freeze(["slot", "label", "savedAt", "state"]);

  /**
   * JSON で deep clone する。
   *
   * @param {*} value 対象の値。
   * @returns {*} 複製。
   */
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * UTF-8 のバイト長を返す。
   *
   * @param {string} text 対象文字列。
   * @returns {number} バイト長。
   */
  function utf8ByteLength(text) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text).length;
    let bytes = 0;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 0x80) {
        bytes += 1;
      } else if (code < 0x800) {
        bytes += 2;
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
        const low = text.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          bytes += 4;
          i += 1;
        } else {
          bytes += 3;
        }
      } else {
        bytes += 3;
      }
    }
    return bytes;
  }

  /**
   * プレーンオブジェクトかを返す。
   *
   * @param {*} value 対象の値。
   * @returns {boolean} オブジェクトなら true。
   */
  function isObj(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  /**
   * 整数かを返す。
   *
   * @param {*} value 対象の値。
   * @returns {boolean} 整数なら true。
   */
  function isInt(value) {
    return typeof value === "number" && Number.isInteger(value);
  }

  /**
   * 有限数かを返す。
   *
   * @param {*} value 対象の値。
   * @returns {boolean} 有限数なら true。
   */
  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  /**
   * 自前キーかを返す。
   *
   * @param {object} obj 対象オブジェクト。
   * @param {string} key キー。
   * @returns {boolean} 自身のキーなら true。
   */
  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  /**
   * 文字列の FNV-1a ハッシュ（32bit）を返す。
   *
   * @param {string} text 対象文字列。
   * @returns {number} 符号なし32bit値。
   */
  function fnv1a(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  /**
   * パーツを区切り文字で連結して決定的なハッシュ値を返す（乱数を使わない）。
   *
   * @param {...(string|number)} parts ハッシュ対象のパーツ。
   * @returns {number} 符号なし32bit値。
   */
  function hash() {
    const strings = [];
    for (let i = 0; i < arguments.length; i += 1) strings.push(String(arguments[i]));
    return fnv1a(strings.join("\u001f"));
  }

  /**
   * ペアキー（ID 昇順を | で連結）を返す。
   *
   * @param {string} a 1人目の ID。
   * @param {string} b 2人目の ID。
   * @returns {string} ペアキー。
   */
  function pairKey(a, b) {
    return [a, b].sort().join("|");
  }

  /**
   * 関係値マップのキーを返す。
   *
   * @param {string} from 起点。
   * @param {string} to 終点。
   * @param {string} axis 軸。
   * @returns {string} キー。
   */
  function feelingsKey(from, to, axis) {
    return from + "|" + to + "|" + axis;
  }

  /**
   * 数値化して切り捨てる（不正は 0）。
   *
   * @param {*} value 値。
   * @returns {number} 整数。
   */
  function toInt(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  }

  /**
   * 関係値を 0〜100 に丸める。
   *
   * @param {number} value 値。
   * @returns {number} 丸めた値。
   */
  function clampRelationship(value) {
    if (value < 0) return 0;
    if (value > 100) return 100;
    return value;
  }

  /**
   * 差分を +/- 付き文字列にする。
   *
   * @param {number} n 差分。
   * @returns {string} 表示文字列。
   */
  function formatDelta(n) {
    return (n >= 0 ? "+" : "") + String(n);
  }

  /**
   * キャラクター ID → 定義のマップを作る。
   *
   * @param {object} data ゲームデータ。
   * @returns {Object<string, object>} マップ。
   */
  function characterMap(data) {
    const map = {};
    const list = data && Array.isArray(data.characters) ? data.characters : [];
    for (const c of list) {
      if (isObj(c) && typeof c.id === "string") map[c.id] = c;
    }
    return map;
  }

  /**
   * キャラクターの表示名を返す。
   *
   * @param {Object<string, object>} chars キャラクターマップ。
   * @param {string} id キャラクター ID。
   * @returns {string} 表示名。
   */
  function characterName(chars, id) {
    const c = chars[id];
    return c && typeof c.name === "string" ? c.name : String(id);
  }

  /**
   * キャラクター定義の文字列フィールドを返す（欠落は空文字）。
   *
   * @param {object} charDef キャラクター定義。
   * @param {string} field フィールド名。
   * @returns {string} 値。
   */
  function charText(charDef, field) {
    if (!charDef || charDef[field] === undefined || charDef[field] === null) return "";
    return String(charDef[field]);
  }

  /**
   * キャラクターの口上（catchphrase、無ければ名前）を返す。
   *
   * @param {object} charDef キャラクター定義。
   * @returns {string} 口上。
   */
  function charCatchphrase(charDef) {
    if (!charDef) return "";
    if (charDef.catchphrase) return String(charDef.catchphrase);
    return charDef.name ? String(charDef.name) : "";
  }

  /**
   * 恋愛対象設定が相手の性別を許容するかを返す。
   *
   * @param {*} interest romanceInterest の値。
   * @param {string} targetGender 相手の性別。
   * @returns {boolean} 許容なら true。
   */
  function romanceInterestAllows(interest, targetGender) {
    if (interest === "none") return false;
    if (interest === "any") return true;
    if (Array.isArray(interest)) return interest.indexOf(targetGender) !== -1;
    return interest === targetGender;
  }

  /**
   * 双方向の恋愛対象設定が噛み合うかを返す。
   *
   * @param {object} data ゲームデータ。
   * @param {string} fromId 起点。
   * @param {string} toId 終点。
   * @returns {boolean} 恋愛イベントが可能なら true。
   */
  function romanceAllowedData(data, fromId, toId) {
    const chars = characterMap(data);
    const from = chars[fromId];
    const to = chars[toId];
    if (!from || !to) return false;
    return (
      romanceInterestAllows(from.romanceInterest, to.gender) &&
      romanceInterestAllows(to.romanceInterest, from.gender)
    );
  }

  /**
   * データの関係軸一覧を返す。
   *
   * @param {object} data ゲームデータ。
   * @returns {Array<object>} 軸定義の配列。
   */
  function axesList(data) {
    return data && Array.isArray(data.axes) ? data.axes : [];
  }

  /**
   * 関係軸キーの集合を作る。
   *
   * @param {object} data ゲームデータ。
   * @returns {Object<string, boolean>} キー集合。
   */
  function axisKeySet(data) {
    const set = {};
    for (const ax of axesList(data)) {
      if (isObj(ax) && typeof ax.key === "string") set[ax.key] = true;
    }
    return set;
  }

  /**
   * ctx を検証して返す（data/content/cast/endings は必須）。
   *
   * @param {object} ctx 文脈 {data, content, cast, endings, meta?}。
   * @returns {object} 検証済み ctx。
   * @throws {TypeError} 必須フィールドが欠けている場合。
   */
  function requireCtx(ctx) {
    if (!isObj(ctx)) throw new TypeError("ctx オブジェクトが必要です");
    for (const key of ["data", "content", "cast", "endings"]) {
      if (!isObj(ctx[key])) throw new TypeError("ctx." + key + " が必要です");
    }
    return ctx;
  }

  /**
   * ctx.meta を正規化して返す（省略時は空メタ）。
   *
   * @param {object} ctx 文脈。
   * @returns {object} 正規化済みメタ。
   */
  function ctxMeta(ctx) {
    return parseMeta(ctx ? ctx.meta : null);
  }

  /**
   * キャスト定義の表示名を返す（無ければ空文字。ID は表示しない）。
   *
   * @param {object} cast キャスト定義。
   * @param {string} id キャラクター ID。
   * @returns {string} 表示名または空文字。
   */
  function castName(cast, id) {
    const def = isObj(cast) ? cast[id] : null;
    return def && typeof def.name === "string" ? def.name : "";
  }

  function pairMembers(key) {
    if (typeof key !== "string") return [];
    return key.split("|").filter((part) => part.length > 0);
  }

  /**
   * 表示名を cast → data.characters の順で解決する。
   *
   * @param {object} cast キャスト定義。
   * @param {string} id キャラクター ID。
   * @param {object} [data] ゲームデータ（任意）。
   * @returns {string} 表示名または空文字。
   */
  function nameOf(cast, id, data) {
    const direct = castName(cast, id);
    if (direct.length > 0) return direct;
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    for (const c of chars) {
      if (isObj(c) && c.id === id && typeof c.name === "string" && c.name.length > 0) return c.name;
    }
    return "";
  }

  /**
   * ペアの表示名を返す（未知は「誰か」、一部不明なら「〜たち」）。
   *
   * @param {object} cast キャスト定義。
   * @param {string} key ペアキー。
   * @param {object} [data] ゲームデータ（任意）。
   * @returns {string} 表示名。
   */
  function pairNames(cast, key, data) {
    const members = pairMembers(key);
    const names = [];
    for (const id of members) {
      const name = nameOf(cast, id, data);
      if (name.length > 0) names.push(name);
    }
    if (names.length === 0) return "誰か";
    if (names.length < members.length) return names.join("と") + "たち";
    return names.join("と");
  }

  /**
   * world log の summaryKey からキャスト定義の summary を引く（無ければ空文字）。
   *
   * @param {object} cast キャスト定義。
   * @param {object} entry world log エントリ。
   * @returns {string} 要約文または空文字。
   */
  function worldSummaryOf(cast, entry) {
    if (!isObj(entry) || typeof entry.summaryKey !== "string" || entry.summaryKey.length === 0) {
      return "";
    }
    const key = entry.summaryKey;
    const members = pairMembers(entry.pairKey);
    const pools = [];
    if (isObj(cast)) {
      for (const id of members) {
        const def = cast[id];
        if (isObj(def) && Array.isArray(def.worldEvents)) pools.push(def.worldEvents);
      }
      for (const id of Object.keys(cast)) {
        if (members.indexOf(id) !== -1) continue;
        const def = cast[id];
        if (isObj(def) && Array.isArray(def.worldEvents)) pools.push(def.worldEvents);
      }
    }
    for (const events of pools) {
      for (const ev of events) {
        if (!isObj(ev) || typeof ev.summary !== "string" || ev.summary.length === 0) continue;
        if (ev.summaryKey === key || ev.id === key) return ev.summary;
      }
    }
    return "";
  }

  /**
   * テンプレートの {key} を値で置換する。
   *
   * @param {string} text テンプレート。
   * @param {Object<string, string>} values 置換値。
   * @returns {string} 置換後の文字列。
   */
  function fillTemplate(text, values) {
    let out = String(text);
    for (const key of Object.keys(values)) {
      out = out.split("{" + key + "}").join(String(values[key]));
    }
    return out;
  }

  /**
   * マスクのビット順序を返す（design 契約は data.characters の並び順）。
   *
   * data が無い導出関数（getTopicLines 等）では state.locations のキー順（createNewGame が
   * data.characters 順で作る）を使い、どちらも無い場合のみ ID 昇順へフォールバックする。
   *
   * @param {object} state ゲーム状態。
   * @param {object} cast キャスト定義。
   * @param {object} [data] ゲームデータ（あれば characters 順を正とする）。
   * @returns {string[]} キャラクター ID の配列。
   */
  function maskOrder(state, cast, data) {
    const ids = [];
    const add = (id) => {
      if (typeof id !== "string" || id.length === 0) return;
      if (ids.indexOf(id) === -1) ids.push(id);
    };
    let ordered = false;
    if (data && Array.isArray(data.characters) && data.characters.length > 0) {
      for (const c of data.characters) {
        if (isObj(c)) add(c.id);
      }
      ordered = ids.length > 0;
    }
    if (!ordered && state && isObj(state.locations)) {
      for (const id of Object.keys(state.locations)) add(id);
      ordered = ids.length > 0;
    }
    if (isObj(cast)) {
      for (const id of Object.keys(cast)) add(id);
    }
    if (state && typeof state.playerId === "string") add(state.playerId);
    if (!ordered) {
      const fallback = [];
      if (state && typeof state.playerId === "string") fallback.push(state.playerId);
      if (isObj(cast)) {
        for (const id of Object.keys(cast)) {
          if (fallback.indexOf(id) === -1) fallback.push(id);
        }
      }
      fallback.sort();
      return fallback;
    }
    return ids;
  }

  /**
   * マスク順序内でのビット値を返す（未知は 0）。
   *
   * @param {string[]} order マスク順序。
   * @param {string} id キャラクター ID。
   * @returns {number} ビット値。
   */
  function charBit(order, id) {
    const index = order.indexOf(id);
    return index === -1 ? 0 : 1 << index;
  }

  /**
   * マスクに指定キャラのビットが立っているかを返す。
   *
   * @param {number} mask マスク値。
   * @param {string[]} order マスク順序。
   * @param {string} id キャラクター ID。
   * @returns {boolean} 立っていれば true。
   */
  function maskHas(mask, order, id) {
    if (!isInt(mask)) return false;
    const bit = charBit(order, id);
    return bit !== 0 && (mask & bit) !== 0;
  }

  function emptyMeta() {
    return {
      seenEndings: [],
      seenVignettes: [],
      readLineIds: [],
      clears: 0,
      cards: [],
      titles: [],
      secretsOpened: {},
      hiddenLinesSeen: []
    };
  }

  function uniqueTextList(value, maxLength, maxItem, pattern) {
    if (!Array.isArray(value) || value.length > maxLength) return null;
    const out = [];
    const seen = {};
    for (const item of value) {
      if (typeof item !== "string" || item.length === 0 || item.length > maxItem) return null;
      if (pattern && !pattern.test(item)) return null;
      if (seen[item]) return null;
      seen[item] = true;
      out.push(item);
    }
    return out;
  }

  /**
   * メタ保存値を検証して復元する（不正は空メタ、例外なし）。
   *
   * @param {(string|object|null)} raw 保存文字列またはメタ。
   * @returns {object} 正規化済みメタ。
   */
  function parseMeta(raw) {
    const fallback = emptyMeta();
    let parsed = raw;
    if (typeof raw === "string") {
      if (raw.length === 0) return fallback;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        return fallback;
      }
    }
    if (!isObj(parsed)) return fallback;
    for (const key of Object.keys(parsed)) {
      if (META_KEYS.indexOf(key) === -1) return fallback;
    }
    const meta = emptyMeta();
    if (hasOwn(parsed, "seenEndings")) {
      const list = uniqueTextList(parsed.seenEndings, META_LIST_MAX, META_TEXT_MAX);
      if (!list) return fallback;
      meta.seenEndings = list;
    }
    if (hasOwn(parsed, "seenVignettes")) {
      const list = uniqueTextList(parsed.seenVignettes, META_LIST_MAX, META_TEXT_MAX);
      if (!list) return fallback;
      meta.seenVignettes = list;
    }
    if (hasOwn(parsed, "cards")) {
      const list = uniqueTextList(parsed.cards, META_LIST_MAX, META_TEXT_MAX);
      if (!list) return fallback;
      meta.cards = list;
    }
    if (hasOwn(parsed, "titles")) {
      const list = uniqueTextList(parsed.titles, META_LIST_MAX, META_TEXT_MAX);
      if (!list) return fallback;
      meta.titles = list;
    }
    if (hasOwn(parsed, "hiddenLinesSeen")) {
      const list = uniqueTextList(parsed.hiddenLinesSeen, META_LIST_MAX, META_TEXT_MAX);
      if (!list) return fallback;
      meta.hiddenLinesSeen = list;
    }
    if (hasOwn(parsed, "readLineIds")) {
      const list = uniqueTextList(parsed.readLineIds, RULES.READ_LINES_MAX, 8, READ_LINE_PATTERN);
      if (!list) return fallback;
      meta.readLineIds = list;
    }
    if (hasOwn(parsed, "clears")) {
      if (!isInt(parsed.clears) || parsed.clears < 0 || parsed.clears > CLEARS_MAX) return fallback;
      meta.clears = parsed.clears;
    }
    if (hasOwn(parsed, "secretsOpened")) {
      if (!isObj(parsed.secretsOpened)) return fallback;
      const opened = {};
      for (const key of Object.keys(parsed.secretsOpened)) {
        if (typeof key !== "string" || key.length === 0 || key.length > 50) return fallback;
        const stage = parsed.secretsOpened[key];
        if (!isInt(stage) || stage < 0 || stage > SECRET_STAGE_MAX) return fallback;
        opened[key] = stage;
      }
      meta.secretsOpened = opened;
    }
    return meta;
  }

  function pushUniqueText(list, value, maxLength) {
    if (typeof value !== "string" || value.length === 0 || value.length > META_TEXT_MAX) return;
    if (list.indexOf(value) !== -1 || list.length >= maxLength) return;
    list.push(value);
  }

  function knownIdLookup(value) {
    if (!Array.isArray(value) && !isObj(value)) return null;
    const lookup = {};
    const list = Array.isArray(value) ? value : Object.keys(value);
    for (const id of list) {
      if (typeof id === "string" && id.length > 0) lookup["$" + id] = true;
    }
    return lookup;
  }

  function isKnownId(lookup, id) {
    if (!lookup || typeof id !== "string" || id.length === 0) return false;
    return hasOwn(lookup, "$" + id);
  }

  /**
   * エンディング結果をメタへ統合する（入力は変更しない）。
   *
   * @param {object} meta 既存メタ。
   * @param {(string|null)} endingKey エンディング ID。
   * @param {(string|null)} cardId 後日談カード ID。
   * @param {(string|null)} title 称号。
   * @param {(object|undefined)} known 既知 ID 集合 {endingIds, cardIds, hiddenIds}。
   *   指定時は既存の未知 ID を除去し、未知のエンディング・カード・称号を追加しない。
   * @returns {object} 新しいメタ。
   */
  function mergeMeta(meta, endingKey, cardId, title, known) {
    const merged = parseMeta(meta);
    const knownObj = isObj(known) ? known : null;
    const endingIds = knownObj ? knownIdLookup(knownObj.endingIds) : null;
    const cardIds = knownObj ? knownIdLookup(knownObj.cardIds) : null;
    const hiddenIds = knownObj ? knownIdLookup(knownObj.hiddenIds) : null;
    if (endingIds) merged.seenEndings = merged.seenEndings.filter((id) => isKnownId(endingIds, id));
    if (cardIds) merged.cards = merged.cards.filter((id) => isKnownId(cardIds, id));
    if (hiddenIds) merged.hiddenLinesSeen = merged.hiddenLinesSeen.filter((id) => isKnownId(hiddenIds, id));
    const endingKnown = !endingIds || !endingKey || isKnownId(endingIds, endingKey);
    const cardKnown = !cardIds || !cardId || isKnownId(cardIds, cardId);
    if (endingKnown) pushUniqueText(merged.seenEndings, endingKey, META_LIST_MAX);
    if (cardKnown) pushUniqueText(merged.cards, cardId, META_LIST_MAX);
    if (endingKnown && cardKnown) pushUniqueText(merged.titles, title, META_LIST_MAX);
    merged.clears = Math.min(CLEARS_MAX, merged.clears + 1);
    return merged;
  }

  /**
   * メタを保存文字列へ変換する（常に parseMeta で受理される）。
   *
   * @param {object} meta メタ。
   * @returns {string} JSON 文字列。
   */
  function serializeMeta(meta) {
    return JSON.stringify(parseMeta(meta));
  }

  const DEFAULT_SETTINGS = Object.freeze({
    volume: 80,
    muted: false,
    textSpeed: "normal",
    auto: false,
    skipRead: false,
    fontScale: "m",
    reducedMotion: "auto"
  });

  /**
   * 設定保存値を検証して復元する（不正項目は既定値、例外なし）。
   *
   * @param {(string|object|null)} raw 保存文字列または設定。
   * @returns {object} 正規化済み設定。
   */
  function parseSettings(raw) {
    const out = {
      volume: DEFAULT_SETTINGS.volume,
      muted: DEFAULT_SETTINGS.muted,
      textSpeed: DEFAULT_SETTINGS.textSpeed,
      auto: DEFAULT_SETTINGS.auto,
      skipRead: DEFAULT_SETTINGS.skipRead,
      fontScale: DEFAULT_SETTINGS.fontScale,
      reducedMotion: DEFAULT_SETTINGS.reducedMotion
    };
    let parsed = raw;
    if (typeof raw === "string") {
      if (raw.length === 0) return out;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        return out;
      }
    }
    if (!isObj(parsed)) return out;
    if (isInt(parsed.volume) && parsed.volume >= 0 && parsed.volume <= 100) out.volume = parsed.volume;
    if (typeof parsed.muted === "boolean") out.muted = parsed.muted;
    if (TEXT_SPEEDS.indexOf(parsed.textSpeed) !== -1) out.textSpeed = parsed.textSpeed;
    if (typeof parsed.auto === "boolean") out.auto = parsed.auto;
    if (typeof parsed.skipRead === "boolean") out.skipRead = parsed.skipRead;
    if (FONT_SCALES.indexOf(parsed.fontScale) !== -1) out.fontScale = parsed.fontScale;
    if (REDUCED_MOTIONS.indexOf(parsed.reducedMotion) !== -1) out.reducedMotion = parsed.reducedMotion;
    return out;
  }

  /**
   * 設定を保存文字列へ変換する。
   *
   * @param {object} settings 設定。
   * @returns {string} JSON 文字列。
   */
  function serializeSettings(settings) {
    return JSON.stringify(parseSettings(settings));
  }

  /**
   * ストーリーフラグとルートフラグ（true のもの）を集合化する。
   *
   * @param {object} state ゲーム状態。
   * @returns {Object<string, boolean>} フラグ集合。
   */
  function flagSet(state) {
    const set = {};
    const flags =
      state && state.story && Array.isArray(state.story.flags) ? state.story.flags : [];
    for (const f of flags) {
      if (typeof f === "string") set[f] = true;
    }
    if (state && isObj(state.routeFlags)) {
      for (const key of Object.keys(state.routeFlags)) {
        if (state.routeFlags[key] === true) set[key] = true;
      }
    }
    return set;
  }

  /**
   * state から読み取り専用の導出フラグを計算する（state は書き換えない）。
   *
   * 導出規則（design §7 追補）:
   * - 燃え尽き: `stats.stamina <= 0`
   * - 孤立: 非プレイヤー全員について `player→相手` の全軸が軸 initial 以下
   * - 部の亀裂: `world.log` の kind が `conflict` のイベントが 3 件以上、
   *   または `player→相手` affinity の平均が 40 未満、
   *   または `decisions.semi === "provoke"` かつ `decisions.yuki === "dodge"`
   *   （挑発し、本音を隠した結果、チームの空気が翳る）
   *
   * すべて決定的で、乱数・時刻は使わない。
   *
   * @param {object} state ゲーム状態。
   * @param {object} data ゲームデータ。
   * @returns {Object<string, boolean>} 該当した導出フラグのみ true の集合。
   */
  function derivedFlags(state, data) {
    const set = {};
    if (!isObj(state)) return set;
    const stats = isObj(state.stats) ? state.stats : {};
    if (isFiniteNumber(stats.stamina) && stats.stamina <= 0) set["燃え尽き"] = true;
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    const axes = axesList(data);
    const playerId = state.playerId;
    let npcCount = 0;
    let grew = false;
    let affinitySum = 0;
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string" || c.id === playerId) continue;
      npcCount += 1;
      for (const ax of axes) {
        if (!isObj(ax) || typeof ax.key !== "string") continue;
        const initial = isFiniteNumber(ax.initial) ? ax.initial : 50;
        if (getRelationship(state, playerId, c.id, ax.key) > initial) grew = true;
      }
      affinitySum += getRelationship(state, playerId, c.id, "affinity");
    }
    if (npcCount > 0 && !grew) set["孤立"] = true;
    const log = isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    let conflicts = 0;
    for (const entry of log) {
      if (isObj(entry) && entry.kind === "conflict") conflicts += 1;
    }
    const avgAffinity = npcCount > 0 ? affinitySum / npcCount : 0;
    const decisions = isObj(state.decisions) ? state.decisions : {};
    const strainedChoices = decisions.semi === "provoke" && decisions.yuki === "dodge";
    if (conflicts >= 3 || (npcCount > 0 && avgAffinity < 40) || strainedChoices) {
      set["部の亀裂"] = true;
    }
    return set;
  }

  /**
   * エンディング・レジストリを検証する（不正は Error）。
   *
   * @param {object} endings {registry, cards, galleryHints?, vignettes?}。
   * @returns {object} 検証済み endings。
   * @throws {Error} キーと id の不一致・order 重複・必須フィールド欠落・未知の cardId など。
   */
  function validateEndings(endings) {
    if (!isObj(endings)) throw new Error("endings オブジェクトが必要です");
    const registry = endings.registry;
    if (!isObj(registry)) throw new Error("endings.registry が必要です");
    const cards = isObj(endings.cards) ? endings.cards : {};
    const orders = {};
    for (const key of Object.keys(registry)) {
      const entry = registry[key];
      if (!isObj(entry)) throw new Error("エンディング定義が不正です: " + key);
      if (entry.id !== key) throw new Error("エンディング ID がキーと一致しません: " + key);
      if (!isFiniteNumber(entry.order)) throw new Error("エンディング order が不正です: " + key);
      if (hasOwn(orders, String(entry.order))) {
        throw new Error("エンディング order が重複しています: " + String(entry.order));
      }
      orders[String(entry.order)] = true;
      if (typeof entry.title !== "string" || entry.title.length === 0) {
        throw new Error("エンディング title が不正です: " + key);
      }
      if (typeof entry.cardId !== "string" || !hasOwn(cards, entry.cardId)) {
        throw new Error("エンディング cardId が未知です: " + key);
      }
      if (ENDING_OUTCOMES.indexOf(entry.outcome) === -1) {
        throw new Error("エンディング outcome が不正です: " + key);
      }
      if (entry.tagline !== undefined && typeof entry.tagline !== "string") {
        throw new Error("エンディング tagline が不正です: " + key);
      }
      if (entry.hint !== undefined && typeof entry.hint !== "string") {
        throw new Error("エンディング hint が不正です: " + key);
      }
      if (entry.requires !== undefined && !isObj(entry.requires)) {
        throw new Error("エンディング requires が不正です: " + key);
      }
    }
    return endings;
  }

  /**
   * レジストリを order 昇順の配列で返す。
   *
   * @param {object} endings エンディング定義。
   * @returns {Array<object>} order 昇順のエントリ。
   */
  function sortedRegistry(endings) {
    validateEndings(endings);
    const registry = endings.registry;
    const list = Object.keys(registry).map((key) => registry[key]);
    list.sort((x, y) => x.order - y.order);
    return list;
  }

  /**
   * プレイ結果から outcome を導出する。
   *
   * @param {object} state ゲーム状態。
   * @returns {string} "champion" | "finalist" | "none"。
   */
  function playOutcome(state) {
    const bracket = state && isObj(state.bracket) ? state.bracket : {};
    if (bracket.final === "won" || hasFlag(state, "勝利")) return "champion";
    if (bracket.final === "lost" || hasFlag(state, "敗北")) return "finalist";
    return "none";
  }

  /**
   * requires の1条件を評価する。
   *
   * flags 条件は story.flags / routeFlags に加え、derivedFlags（燃え尽き・孤立・部の亀裂）を
   * 解決時だけ union して評価する（state は変更しない）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @param {object} entry レジストリエントリ。
   * @param {object} meta 正規化済みメタ。
   * @returns {boolean} 条件を満たすなら true。
   */
  function endingRequiresMet(ctx, state, entry, meta) {
    const requires = entry.requires === undefined ? {} : entry.requires;
    if (!isObj(requires)) return false;
    const flags = flagSet(state);
    const derived = derivedFlags(state, ctx.data);
    for (const key of Object.keys(derived)) {
      if (derived[key] === true) flags[key] = true;
    }
    const playerId = state.playerId;
    const chars = ctx.data && Array.isArray(ctx.data.characters) ? ctx.data.characters : [];
    for (const key of Object.keys(requires)) {
      const value = requires[key];
      if (key === "outcome") {
        if (typeof value !== "string") return false;
        if (value === "champion" || value === "finalist" || value === "none") {
          if (playOutcome(state) !== value) return false;
        } else if (entry.outcome !== value) {
          return false;
        }
      } else if (key === "minRelationship") {
        if (!isObj(value)) return false;
        if (typeof value.charId !== "string" || typeof value.axis !== "string") return false;
        if (!isFiniteNumber(value.min)) return false;
        if (getRelationship(state, playerId, value.charId, value.axis) < value.min) return false;
      } else if (key === "flags") {
        if (!Array.isArray(value)) return false;
        for (const flag of value) {
          if (typeof flag !== "string" || flags[flag] !== true) return false;
        }
      } else if (key === "romance") {
        if (isFiniteNumber(value)) {
          let best = -1;
          for (const c of chars) {
            if (!isObj(c) || typeof c.id !== "string" || c.id === playerId) continue;
            const current = getRelationship(state, playerId, c.id, "romance");
            if (current > best) best = current;
          }
          if (best < value) return false;
        } else if (isObj(value)) {
          if (typeof value.charId !== "string" || !isFiniteNumber(value.min)) return false;
          if (getRelationship(state, playerId, value.charId, "romance") < value.min) return false;
        } else {
          return false;
        }
      } else if (key === "arcMin") {
        const arcs = isObj(state.arcs) ? state.arcs : {};
        if (isInt(value)) {
          let best = -1;
          for (const stage of Object.keys(arcs)) {
            if (isInt(arcs[stage]) && arcs[stage] > best) best = arcs[stage];
          }
          if (best < value) return false;
        } else if (isObj(value)) {
          if (typeof value.charId !== "string" || !isInt(value.min)) return false;
          const stage = isInt(arcs[value.charId]) ? arcs[value.charId] : 0;
          if (stage < value.min) return false;
        } else {
          return false;
        }
      } else if (key === "clearsMin") {
        if (!isInt(value) || value < 0) return false;
        if ((isInt(meta.clears) ? meta.clears : 0) < value) return false;
      } else if (key === "secretsOpened") {
        if (isFiniteNumber(value)) {
          let total = 0;
          for (const id of Object.keys(meta.secretsOpened)) {
            total += isInt(meta.secretsOpened[id]) ? meta.secretsOpened[id] : 0;
          }
          if (total < value) return false;
        } else if (isObj(value)) {
          for (const id of Object.keys(value)) {
            const requiredStage = value[id];
            const opened = isInt(meta.secretsOpened[id]) ? meta.secretsOpened[id] : 0;
            if (!isInt(requiredStage) || opened < requiredStage) return false;
          }
        } else {
          return false;
        }
      } else {
        return false;
      }
    }
    return true;
  }

  /**
   * レジストリを order 昇順に走査し、最初に条件を満たしたエンディングを返す。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態（変更しない）。
   * @returns {(object|null)} {key, entry, state}。該当なしは null。
   */
  function resolveEnding(ctx, state) {
    requireCtx(ctx);
    if (!isObj(state)) throw new TypeError("state が必要です");
    const entries = sortedRegistry(ctx.endings);
    const meta = ctxMeta(ctx);
    for (const entry of entries) {
      if (!endingRequiresMet(ctx, state, entry, meta)) continue;
      const next = clone(state);
      next.endingKey = entry.id;
      return { key: entry.id, entry: entry, state: next };
    }
    return null;
  }

  /**
   * requires が構造的に到達可能かを判定する（テスト補助）。
   *
   * @param {object} requires 条件。
   * @returns {boolean} 到達可能性が否定できないなら true。
   */
  function requiresFeasible(requires) {
    if (requires === undefined) return true;
    if (!isObj(requires)) return false;
    for (const key of Object.keys(requires)) {
      const value = requires[key];
      if (key === "outcome") {
        if (typeof value !== "string" || ENDING_OUTCOMES.indexOf(value) === -1) return false;
      } else if (key === "minRelationship") {
        if (!isObj(value)) return false;
        if (typeof value.charId !== "string" || typeof value.axis !== "string") return false;
        if (!isFiniteNumber(value.min) || value.min < 0 || value.min > 100) return false;
      } else if (key === "flags") {
        if (!Array.isArray(value)) return false;
        for (const flag of value) {
          if (typeof flag !== "string" || flag.length === 0) return false;
        }
      } else if (key === "romance") {
        if (isFiniteNumber(value)) {
          if (value < 0 || value > 100) return false;
        } else if (isObj(value)) {
          if (typeof value.charId !== "string" || !isFiniteNumber(value.min)) return false;
          if (value.min < 0 || value.min > 100) return false;
        } else {
          return false;
        }
      } else if (key === "arcMin") {
        if (isInt(value)) {
          if (value < 0 || value > RULES.ARC_STAGES) return false;
        } else if (isObj(value)) {
          if (typeof value.charId !== "string" || !isInt(value.min)) return false;
          if (value.min < 0 || value.min > RULES.ARC_STAGES) return false;
        } else {
          return false;
        }
      } else if (key === "clearsMin") {
        if (!isInt(value) || value < 0) return false;
      } else if (key === "secretsOpened") {
        if (isFiniteNumber(value)) {
          if (value < 0) return false;
        } else if (isObj(value)) {
          for (const id of Object.keys(value)) {
            if (!isInt(value[id]) || value[id] < 0 || value[id] > SECRET_STAGE_MAX) return false;
          }
        } else {
          return false;
        }
      } else {
        return false;
      }
    }
    return true;
  }

  /**
   * レジストリ上の条件からエンディングが到達し得るかを静的判定する。
   *
   * @param {string} key エンディング ID。
   * @param {object} endings エンディング定義。
   * @returns {boolean} 到達可能性が否定できないなら true。
   */
  function endingReachable(key, endings) {
    validateEndings(endings);
    const registry = endings.registry;
    if (typeof key !== "string" || !hasOwn(registry, key)) return false;
    return requiresFeasible(registry[key].requires);
  }

  /**
   * ギャラリー表示用のエンディング一覧を返す（未回収は ??? とヒント）。
   *
   * @param {object} meta メタ。
   * @param {object} endings エンディング定義。
   * @returns {Array<{id: string, unlocked: boolean, title: string, hint: string}>} 一覧。
   */
  function galleryEntries(meta, endings) {
    const entries = sortedRegistry(endings);
    const normalized = parseMeta(meta);
    const hints = isObj(endings.galleryHints) ? endings.galleryHints : {};
    return entries.map((entry) => {
      const unlocked = normalized.seenEndings.indexOf(entry.id) !== -1;
      let hint = typeof entry.hint === "string" ? entry.hint : "";
      if (typeof hints[entry.id] === "string" && hints[entry.id].length > 0) hint = hints[entry.id];
      return {
        id: entry.id,
        unlocked: unlocked,
        title: unlocked ? entry.title : "???",
        hint: hint
      };
    });
  }

  /**
   * 段階付きのテキスト値（配列なら段階で選ぶ）を返す。
   *
   * @param {*} value 文字列または段階配列。
   * @param {number} stage 段階（0 始まり）。
   * @returns {string} 表示文字列。
   */
  function stageText(value, stage) {
    if (Array.isArray(value)) {
      if (value.length === 0) return "";
      const index = Math.min(Math.max(stage, 0), value.length - 1);
      return value[index] === undefined || value[index] === null ? "" : String(value[index]);
    }
    if (value === undefined || value === null) return "";
    return String(value);
  }

  /**
   * キャラクター詳細（人物帳）を返す。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @param {string} charId キャラクター ID。
   * @returns {(object|null)} {arcStage, goal, worry, secret, relationship, recentTopics}。
   */
  function getCharacterProfile(ctx, state, charId) {
    requireCtx(ctx);
    const cast = ctx.cast;
    const def = isObj(cast) && typeof charId === "string" ? cast[charId] : null;
    if (!isObj(def)) return null;
    const meta = ctxMeta(ctx);
    const arcs = state && isObj(state.arcs) ? state.arcs : {};
    const arcStage = isInt(arcs[charId]) ? arcs[charId] : 0;
    const secretStage = isInt(meta.secretsOpened[charId]) ? meta.secretsOpened[charId] : 0;
    const secretRaw = def.secret;
    let secret = "???";
    if (secretStage > 0) {
      secret = Array.isArray(secretRaw) ? stageText(secretRaw, secretStage - 1) : stageText(secretRaw, 0);
    }
    const relationship = {};
    const playerId = state.playerId;
    for (const ax of axesList(ctx.data)) {
      if (!isObj(ax) || typeof ax.key !== "string") continue;
      relationship[ax.key] = getRelationship(state, playerId, charId, ax.key);
    }
    const topicLines = getTopicLines(state, cast, ctx.content, charId, playerId, ctx.data);
    const recentTopics = topicLines.slice(0, 3).map((line) => line.text);
    return {
      arcStage: arcStage,
      goal: stageText(def.goal, arcStage),
      worry: stageText(def.worry, arcStage),
      secret: secret,
      relationship: relationship,
      recentTopics: recentTopics
    };
  }

  /**
   * 各 NPC の知っている出来事から日記の1行を導出する（保存しない）。
   *
   * 目撃した出来事は「◯◯と△△と居合わせた: 要約」、伝聞は「◯◯と△△の話を聞いた: 要約」の形にする。
   * 要約（cast の worldEvents.summary）を持たないイベントは読み飛ばす。
   * 表示名は cast、無ければ任意の data.characters の name から引く（生の ID は出さない）。
   *
   * @param {object} state ゲーム状態。
   * @param {object} cast キャスト定義。
   * @param {object} [content] コンテンツ（topics.diary に {summary} を含む場合のみ使用）。
   * @param {object} [data] ゲームデータ（表示名の解決に任意で使う）。
   * @returns {Array<{charId: string, text: string}>} 日記行。
   */
  function getDiary(state, cast, content, data) {
    const order = maskOrder(state, cast, data);
    const ids = isObj(cast) ? Object.keys(cast) : [];
    const log = state && isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    const topics = content && isObj(content.topics) ? content.topics : {};
    const templates = Array.isArray(topics.diary) ? topics.diary : [];
    const seed = state && isFiniteNumber(state.seed) ? state.seed : 1;
    const out = [];
    for (const charId of ids) {
      let text = "今日は静かだった。";
      for (let i = log.length - 1; i >= 0; i -= 1) {
        const entry = log[i];
        if (!isObj(entry)) continue;
        if (!maskHas(entry.knowMask, order, charId)) continue;
        const summary = worldSummaryOf(cast, entry);
        if (summary.length === 0) continue;
        const names = pairNames(cast, entry.pairKey, data);
        const witnessed = maskHas(entry.witnessMask, order, charId);
        const place = typeof entry.place === "string" ? entry.place : "";
        let fromTemplate = "";
        if (templates.length > 0) {
          const tpl = String(
            templates[hash(seed, entry.tick, entry.summaryKey, charId, "diary") % templates.length]
          );
          if (tpl.indexOf("{summary}") !== -1) {
            fromTemplate = fillTemplate(tpl, { name: names, place: place, summary: summary });
          }
        }
        text =
          fromTemplate.length > 0
            ? fromTemplate
            : witnessed
              ? names + "と居合わせた: " + summary
              : names + "の話を聞いた: " + summary;
        break;
      }
      out.push({ charId: charId, text: text });
    }
    return out;
  }

  /**
   * 直近の world log から噂一覧を導出する（プレイヤー視点）。
   *
   * ペア名は表示名で組み立て、要約（cast の worldEvents.summary）を持つイベントだけを返す。
   * witnessed はプレイヤーが witnessMask に入っているか（実際に目撃したか）である。
   *
   * @param {object} state ゲーム状態。
   * @param {object} cast キャスト定義。
   * @param {object} [content] コンテンツ（topics.rumor に {summary} を含む場合のみ使用）。
   * @param {object} [data] ゲームデータ（表示名の解決に任意で使う）。
   * @returns {Array<{pairKey: string, text: string, witnessed: boolean}>} 噂（新しい順・ペアごとに最新1件）。
   */
  function getRumors(state, cast, content, data) {
    const order = maskOrder(state, cast, data);
    const playerId = state && typeof state.playerId === "string" ? state.playerId : "player";
    const log = state && isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    const topics = content && isObj(content.topics) ? content.topics : {};
    const templates = Array.isArray(topics.rumor) ? topics.rumor : [];
    const seed = state && isFiniteNumber(state.seed) ? state.seed : 1;
    const seen = {};
    const out = [];
    for (let i = log.length - 1; i >= 0 && out.length < 5; i -= 1) {
      const entry = log[i];
      if (!isObj(entry) || typeof entry.pairKey !== "string") continue;
      if (seen[entry.pairKey]) continue;
      const summary = worldSummaryOf(cast, entry);
      if (summary.length === 0) continue;
      seen[entry.pairKey] = true;
      const witnessed = maskHas(entry.witnessMask, order, playerId);
      const names = pairNames(cast, entry.pairKey, data);
      const place = typeof entry.place === "string" ? entry.place : "";
      let fromTemplate = "";
      if (templates.length > 0) {
        const tpl = String(
          templates[hash(seed, entry.tick, entry.pairKey, "rumor") % templates.length]
        );
        if (tpl.indexOf("{summary}") !== -1) {
          fromTemplate = fillTemplate(tpl, { name: names, place: place, summary: summary });
        }
      }
      const text =
        fromTemplate.length > 0
          ? fromTemplate
          : witnessed
            ? names + "の場面を目撃した: " + summary
            : names + "の話を聞いたらしい: " + summary;
      out.push({ pairKey: entry.pairKey, text: text, witnessed: witnessed });
    }
    return out;
  }

  /**
   * 会話へ差し込む話題行を導出する（目撃は直接、噂は伝聞）。
   *
   * @param {object} state ゲーム状態。
   * @param {object} cast キャスト定義。
   * @param {object} content コンテンツ（topics.witnessed / topics.heard）。
   * @param {string} speakerId 話者。
   * @param {string} listenerId 聞き手（行のバリエーション決定に使う）。
   * @param {object} [data] ゲームデータ（マスクのビット順を data.characters 順に固定する場合）。
   * @returns {Array<{kind: ("witnessed"|"heard"), text: string}>} 話題行。
   */
  function getTopicLines(state, cast, content, speakerId, listenerId, data) {
    const order = maskOrder(state, cast, data);
    const log = state && isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    const topics = content && isObj(content.topics) ? content.topics : {};
    const witnessedTemplates = Array.isArray(topics.witnessed) ? topics.witnessed : [];
    const heardTemplates = Array.isArray(topics.heard) ? topics.heard : [];
    const seed = state && isFiniteNumber(state.seed) ? state.seed : 1;
    const out = [];
    const seen = {};
    for (let i = log.length - 1; i >= 0 && out.length < 3; i -= 1) {
      const entry = log[i];
      if (!isObj(entry)) continue;
      if (!maskHas(entry.knowMask, order, speakerId)) continue;
      const witnessed = maskHas(entry.witnessMask, order, speakerId);
      const kind = witnessed ? "witnessed" : "heard";
      const templates = witnessed ? witnessedTemplates : heardTemplates;
      const others = pairMembers(entry.pairKey).filter((id) => id !== speakerId);
      const name =
        (others.length > 0 ? nameOf(cast, others[0]) : nameOf(cast, speakerId)) || "誰か";
      const place = typeof entry.place === "string" ? entry.place : "";
      let text;
      if (templates.length > 0) {
        const tpl =
          templates[
            hash(seed, entry.tick, entry.summaryKey, speakerId, listenerId, kind) % templates.length
          ];
        text = fillTemplate(String(tpl), { name: name, place: place });
      } else {
        text = witnessed ? name + "の出来事を目撃した。" : name + "の話を聞いたらしい。";
      }
      if (seen[text]) continue;
      seen[text] = true;
      out.push({ kind: kind, text: text });
    }
    return out;
  }

  /**
   * NPC の位置を現在 tick のスケジュールに同期する（cast.schedule が正本）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state ゲーム状態（直接更新する作業用コピー）。
   * @param {object} [cast] キャスト定義。
   * @returns {object} state。
   */
  function syncLocations(data, state, cast) {
    if (!isObj(state.locations)) state.locations = {};
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    const places = data && Array.isArray(data.places) ? data.places : [];
    for (const ch of chars) {
      if (!isObj(ch) || typeof ch.id !== "string") continue;
      if (ch.id === state.playerId) continue;
      const def = isObj(cast) ? cast[ch.id] : null;
      const schedule =
        isObj(def) && Array.isArray(def.schedule)
          ? def.schedule.filter((p) => typeof p === "string" && p.length > 0)
          : [];
      if (schedule.length > 0) {
        const idx = hash(state.seed, state.tick, ch.id, "loc") % schedule.length;
        state.locations[ch.id] = schedule[idx];
        continue;
      }
      if (state.locations[ch.id] === undefined) state.locations[ch.id] = places[0] || "";
    }
    if (isObj(state.world) && state.world.lastTick === state.tick && isObj(state.world.intents)) {
      applyIntentMovement(state, npcIdsOf(data, state.playerId));
    }
    return state;
  }

  /**
   * プレイヤー以外のキャラクター ID（データ順）を返す。
   *
   * @param {object} data ゲームデータ。
   * @param {string} playerId プレイヤー ID。
   * @returns {string[]} NPC ID。
   */
  function npcIdsOf(data, playerId) {
    const ids = [];
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      if (c.id === playerId) continue;
      ids.push(c.id);
    }
    return ids;
  }

  /**
   * 全ペアキー（ID 昇順）を返す。
   *
   * @param {string[]} ids キャラクター ID。
   * @returns {string[]} ソート済みペアキー。
   */
  function pairKeyList(ids) {
    const keys = [];
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) keys.push(pairKey(ids[i], ids[j]));
    }
    keys.sort();
    return keys;
  }

  /**
   * ニューゲームの初期状態（version 3）を生成する。
   *
   * NG+ の回収情報（seenEndings 等）は state には持たず meta 側に保持される。
   * この関数は数値・関係値・arcs・routeFlags を常に初期化する。
   *
   * @param {object} ctx 文脈 {data, content, cast, endings, meta?}。
   * @param {number} [seed=1] 決定性用シード。
   * @returns {object} 初期 state。
   */
  function createNewGame(ctx, seed = 1) {
    const { data } = requireCtx(ctx);
    const initialSeed = isFiniteNumber(seed) ? seed : 1;
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    let player = null;
    for (const c of chars) {
      if (isObj(c) && c.isPlayer) {
        player = c;
        break;
      }
    }
    if (!player) {
      for (const c of chars) {
        if (isObj(c) && c.id === "player") {
          player = c;
          break;
        }
      }
    }
    const playerId = player ? player.id : "player";
    const places = data && Array.isArray(data.places) ? data.places : [];
    const startPlace = places.indexOf("部室") !== -1 ? "部室" : places[0] || "部室";
    const initialFlags =
      data && data.story && Array.isArray(data.story.initial_flags)
        ? data.story.initial_flags.slice()
        : [];
    const state = {
      version: STATE_VERSION,
      seed: initialSeed,
      tick: 0,
      playerId: playerId,
      chapter: 0,
      phase: "action",
      locations: {},
      feelings: {},
      pairFlags: {},
      pairHistory: {},
      sceneLastUsed: {},
      story: { flags: initialFlags, used: [], lastFired: {}, finished: false },
      stats: { skill: 20, stamina: 80, funds: 2000, gearLv: 0 },
      match: null,
      bracket: { region: "pending", semi: "pending", final: "pending" },
      decisions: { semi: null, yuki: null, final: null },
      chapterGoals: { talk: 0, practice: 0, gear: 0 },
      matchCount: 0,
      forceStory: false,
      supportUsed: [],
      lastEffects: [],
      log: [],
      world: { lastTick: -1, log: [], mood: 0, pairCooldown: {}, intents: {}, intentsFixedTick: null },
      arcs: {},
      routeFlags: {},
      endingKey: null
    };
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      state.locations[c.id] = startPlace;
    }
    syncLocations(data, state, ctx.cast);
    const axes = axesList(data);
    const ids = [];
    for (const c of chars) {
      if (isObj(c) && typeof c.id === "string") ids.push(c.id);
    }
    for (const from of ids) {
      for (const to of ids) {
        if (from === to) continue;
        for (const ax of axes) {
          if (!isObj(ax) || typeof ax.key !== "string") continue;
          state.feelings[feelingsKey(from, to, ax.key)] = isFiniteNumber(ax.initial)
            ? ax.initial
            : 50;
        }
      }
    }
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string" || c.id === playerId) continue;
      state.arcs[c.id] = 0;
      state.world.intents[c.id] = { kind: "rest", target: null };
    }
    for (const key of ROUTE_FLAG_KEYS) state.routeFlags[key] = false;
    return state;
  }

  /**
   * 現在 tick の時間帯ラベルを返す。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state ゲーム状態。
   * @returns {string} 時間帯ラベル（例: "午前"）。
   */
  function slotLabel(data, state) {
    const slots = data && Array.isArray(data.slots) ? data.slots : [];
    if (slots.length === 0) return "";
    return slots[state.tick % slots.length];
  }

  /**
   * 現在 tick の日数ラベルを返す。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state ゲーム状態。
   * @returns {string} "N日目" 形式のラベル。
   */
  function dayLabel(data, state) {
    const slots = data && Array.isArray(data.slots) ? data.slots : [];
    const length = slots.length > 0 ? slots.length : 1;
    return String(Math.floor(state.tick / length) + 1) + "日目";
  }

  /**
   * 向き付き関係値（from→to の指定軸）を返す（欠測は 50）。
   *
   * @param {object} state ゲーム状態。
   * @param {string} from 起点キャラID。
   * @param {string} to 終点キャラID。
   * @param {string} axis 軸キー。
   * @returns {number} 関係値（0〜100）。
   */
  function getRelationship(state, from, to, axis) {
    if (state && isObj(state.feelings)) {
      const key = feelingsKey(from, to, axis);
      if (hasOwn(state.feelings, key)) {
        const value = state.feelings[key];
        if (isFiniteNumber(value)) return value;
      }
    }
    return 50;
  }

  /**
   * 直近の関係値変化からキャラの気分ラベルを返す。
   *
   * @param {object} state ゲーム状態。
   * @param {string} charId キャラID。
   * @returns {string} "上機嫌" / "不機嫌" / "穏やか"。
   */
  function moodOf(state, charId) {
    const list = state && Array.isArray(state.lastEffects) ? state.lastEffects : [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const rec = list[i];
      if (!isObj(rec)) continue;
      if (rec.to === charId || rec.from === charId) {
        if (rec.delta > 0) return "上機嫌";
        if (rec.delta < 0) return "不機嫌";
        return "穏やか";
      }
    }
    return "穏やか";
  }

  function samePlace(state, a, b) {
    if (!state || !isObj(state.locations)) return false;
    const pa = state.locations[a];
    const pb = state.locations[b];
    return typeof pa === "string" && pa.length > 0 && pa === pb;
  }

  function pairBond(state, a, b) {
    const ab = getRelationship(state, a, b, "affinity");
    const ba = getRelationship(state, b, a, "affinity");
    return (ab + ba) / 2;
  }

  function resolvePairToken(token, a, b) {
    if (token === "a") return a;
    if (token === "b") return b;
    if (typeof token === "string" && token.length > 0) return token;
    return null;
  }

  function pairOnCooldown(world, key, tick) {
    if (!isObj(world) || !isObj(world.pairCooldown)) return false;
    const until = world.pairCooldown[key];
    return isInt(until) && tick < until;
  }

  /**
   * キャストの性格特性を 0〜100 の整数で返す（欠測は 50）。
   *
   * @param {object} def キャスト定義。
   * @param {string} key 特性キー。
   * @returns {number} 特性値。
   */
  function traitValue(def, key) {
    const traits = isObj(def) && isObj(def.traits) ? def.traits : null;
    if (!traits || !hasOwn(traits, key)) return 50;
    const value = traits[key];
    if (!isFiniteNumber(value)) return 50;
    if (value < 0) return 0;
    if (value > 100) return 100;
    return Math.round(value);
  }

  /**
   * 直近 INTENT_RECENT_TICKS tick 以内に同一ペアの world イベントがあったかを返す。
   *
   * @param {object} state ゲーム状態。
   * @param {string} a ペア1人目。
   * @param {string} b ペア2人目。
   * @param {number} tick 現在 tick。
   * @returns {boolean} 直近イベントがあれば true。
   */
  function pairEventRecently(state, a, b, tick) {
    const log = state && isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    const key = pairKey(a, b);
    for (const entry of log) {
      if (!isObj(entry) || entry.pairKey !== key) continue;
      if (!isInt(entry.tick) || entry.tick > tick) continue;
      if (tick - entry.tick <= RULES.INTENT_RECENT_TICKS) return true;
    }
    return false;
  }

  /**
   * 意図候補のスコアとジッターを計算する（決定的）。
   *
   * @param {object} state ゲーム状態。
   * @param {object} def キャスト定義。
   * @param {string} charId 意図を選ぶ NPC。
   * @param {string} kind 意図種別。
   * @param {(string|null)} target 対象 NPC（対象なしは null）。
   * @param {number} tick 現在 tick。
   * @param {(string|null)} prevKind 前 tick の意図種別。
   * @returns {{score: number, jitter: number}} スコアとジッター。
   */
  function intentScore(state, def, charId, kind, target, tick, prevKind) {
    let score = INTENT_BASE[kind];
    if (kind === "seek") score += traitValue(def, "social");
    else if (kind === "support") score += traitValue(def, "caring");
    else if (kind === "rival") score += traitValue(def, "rivalry");
    else if (kind === "avoid") score += traitValue(def, "reserve");
    else if (kind === "practice") score += traitValue(def, "diligent");
    else if (kind === "rest") score += 100 - traitValue(def, "diligent");
    let targetKey = "";
    if (typeof target === "string") {
      targetKey = target;
      const affinity = getRelationship(state, charId, target, "affinity");
      const trust = getRelationship(state, charId, target, "trust");
      if (kind === "seek") score += (affinity - 50) * 0.4 + trust * 0.2;
      else if (kind === "support") score += trust * 0.4;
      else if (kind === "rival") score += (100 - affinity) * 0.3;
      else if (kind === "avoid") score += (50 - trust) * 0.4;
      if (pairEventRecently(state, charId, target, tick)) score -= RULES.INTENT_PENALTY;
    }
    if (prevKind !== null && prevKind === kind) score -= RULES.INTENT_REPEAT_PENALTY;
    const jitter = hash(state.seed, tick, charId, kind, targetKey) % RULES.INTENT_JITTER;
    return { score: score, jitter: jitter };
  }

  /**
   * 全 NPC の意図を決定的に選ぶ（最大スコア→jitter 小→kind:target 辞書順）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @param {string[]} npcIds 対象 NPC。
   * @param {number} tick 現在 tick。
   * @returns {Object<string, {kind: string, target: (string|null)}>} 意図マップ。
   */
  function computeIntents(ctx, state, npcIds, tick) {
    const world = isObj(state.world) ? state.world : {};
    const previous = isObj(world.intents) ? world.intents : {};
    const hasPrevious =
      isInt(world.lastTick) && world.lastTick >= 0 && world.lastTick === tick - 1;
    const cast = isObj(ctx.cast) ? ctx.cast : {};
    const intents = {};
    for (const charId of npcIds) {
      const def = cast[charId];
      const prev = hasPrevious && isObj(previous[charId]) ? previous[charId] : null;
      const prevKind = prev && INTENT_KIND_SET[prev.kind] === true ? prev.kind : null;
      let best = null;
      for (const kind of INTENT_KINDS) {
        let targets = [null];
        if (TARGETED_INTENT_SET[kind] === true) {
          targets = npcIds.filter((id) => id !== charId);
        }
        for (const target of targets) {
          const scored = intentScore(state, def, charId, kind, target, tick, prevKind);
          const key = kind + ":" + (target === null ? "" : target);
          const better =
            best === null ||
            scored.score > best.score ||
            (scored.score === best.score && scored.jitter < best.jitter) ||
            (scored.score === best.score && scored.jitter === best.jitter && key < best.key);
          if (better) {
            best = {
              kind: kind,
              target: target,
              score: scored.score,
              jitter: scored.jitter,
              key: key
            };
          }
        }
      }
      intents[charId] = { kind: best.kind, target: best.target };
    }
    return intents;
  }

  /**
   * 意図に従って NPC を対象の居る場所へ移動する（practice/rest は動かさない）。
   *
   * npcIds の順に1人ずつ処理するため「対象が動いた後なら、その新しい居場所へ」追従する。
   * 同じ入力からは常に同じ結果になり（決定的）再適用しても同じ位置に落ち着く。
   *
   * @param {object} state ゲーム状態（直接更新する作業用コピー）。
   * @param {string[]} npcIds NPC ID。
   * @returns {void}
   */
  function applyIntentMovement(state, npcIds) {
    if (!isObj(state) || !isObj(state.locations) || !isObj(state.world)) return;
    const intents = state.world.intents;
    if (!isObj(intents)) return;
    for (const id of npcIds) {
      const intent = intents[id];
      if (!isObj(intent) || TARGETED_INTENT_SET[intent.kind] !== true) continue;
      if (typeof intent.target !== "string" || intent.target === id) continue;
      const place = state.locations[intent.target];
      if (typeof place === "string") state.locations[id] = place;
    }
  }

  /**
   * ペアの遭遇で優先するイベント kind を返す（先頭ほど優先）。
   *
   * 1. ペアの affinity 非対称（A→B と B→A の差）が PAIR_DRAMA_GAP 以上なら conflict を最優先。
   * 2. 意図による優先: avoid → conflict → daily、rival → rivalry → conflict → daily、
   *    seek/support → bond → daily。
   * 3. 最後は daily。
   *
   * @param {object} state ゲーム状態。
   * @param {object} intents 意図マップ。
   * @param {string} a ペア1人目。
   * @param {string} b ペア2人目。
   * @returns {string[]} 優先 kind（必ず daily を含む）。
   */
  function preferredEventKinds(state, intents, a, b) {
    const out = [];
    const push = (kind) => {
      if (out.indexOf(kind) === -1) out.push(kind);
    };
    const ab = getRelationship(state, a, b, "affinity");
    const ba = getRelationship(state, b, a, "affinity");
    if (Math.abs(ab - ba) >= RULES.PAIR_DRAMA_GAP) push("conflict");
    const ia = isObj(intents) ? intents[a] : null;
    const ib = isObj(intents) ? intents[b] : null;
    for (const kind of INTENT_EVENT_PRIORITY) {
      const hit =
        (isObj(ia) && ia.kind === kind && ia.target === b) ||
        (isObj(ib) && ib.kind === kind && ib.target === a);
      if (!hit) continue;
      for (const eventKind of INTENT_EVENT_KINDS[kind]) push(eventKind);
    }
    push("daily");
    return out;
  }

  /**
   * 遭遇イベントを優先 kind の順（先頭ほど優先）で選ぶ。
   *
   * 候補が存在する最初の kind のプールから既存のハッシュ規則で1件選ぶ。
   *
   * @param {Array<object>} candidates 候補イベント。
   * @param {string[]} preferred 優先 kind。
   * @param {number} seed シード。
   * @param {number} tick 現在 tick。
   * @param {string} key ペアキー。
   * @returns {(object|null)} 選んだイベント。候補が無ければ null。
   */
  function pickEncounterEvent(candidates, preferred, seed, tick, key) {
    const hasKind = (ev, kind) =>
      Array.isArray(ev.kinds) && ev.kinds.indexOf(kind) !== -1;
    const list = Array.isArray(candidates) ? candidates : [];
    const order = Array.isArray(preferred) ? preferred : [];
    for (const kind of order) {
      const pool = list.filter((ev) => hasKind(ev, kind));
      if (pool.length === 0) continue;
      return pool[hash(seed, tick, key, "pick") % pool.length];
    }
    return null;
  }

  /**
   * 同場所の1ペア分の意図遭遇を起こす（起こしたら true）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state 作業中の状態。
   * @param {string} a ペア1人目。
   * @param {string} b ペア2人目。
   * @param {number} tick 現在 tick。
   * @param {string[]} order マスク順序。
   * @returns {boolean} イベントを起こしたなら true。
   */
  function runIntentEncounter(ctx, state, a, b, tick, order) {
    const key = pairKey(a, b);
    if (pairOnCooldown(state.world, key, tick)) return false;
    const bond = pairBond(state, a, b);
    const candidates = collectPairWorldEvents(ctx.cast, state, a, b, bond);
    if (candidates.length === 0) return false;
    const intents = isObj(state.world.intents) ? state.world.intents : {};
    const ev = pickEncounterEvent(
      candidates,
      preferredEventKinds(state, intents, a, b),
      state.seed,
      tick,
      key
    );
    if (!isObj(ev)) return false;
    const effects = [];
    if (Array.isArray(ev.effects)) {
      for (const eff of ev.effects) {
        if (!isObj(eff)) continue;
        const fromId = resolvePairToken(eff.from, a, b);
        const toId = resolvePairToken(eff.to, a, b);
        if (!fromId || !toId) continue;
        applyEffect(ctx.data, state, fromId, toId, eff.axis, eff.delta, effects);
      }
    }
    pushLastEffects(state, effects);
    const place = samePlace(state, a, b) ? state.locations[a] : null;
    const kind = Array.isArray(ev.kinds) && ev.kinds.length > 0 ? ev.kinds[0] : "world";
    const summaryKey =
      typeof ev.summaryKey === "string" && ev.summaryKey.length > 0 ? ev.summaryKey : ev.id;
    const entry = makeWorldEntry(state, tick, key, place, kind, summaryKey);
    const witness = computeWitnessMask(state, order, place, [a, b]);
    entry.witnessMask = witness;
    entry.knowMask = witness;
    appendWorldLog(state, entry);
    state.world.pairCooldown[key] = tick + RULES.PAIR_COOLDOWN;
    return true;
  }

  /**
   * 同場所の意図ペアを相互優先で解決する（最大 WORLD_EVENTS_PER_TICK 件）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state 作業中の状態。
   * @param {string[]} npcIds NPC ID。
   * @param {number} tick 現在 tick。
   * @param {string[]} order マスク順序。
   * @returns {number} 起こした遭遇の件数。
   */
  function resolveIntentEncounters(ctx, state, npcIds, tick, order) {
    const intents = isObj(state.world) && isObj(state.world.intents) ? state.world.intents : {};
    const pairs = [];
    for (let i = 0; i < npcIds.length; i += 1) {
      for (let j = i + 1; j < npcIds.length; j += 1) {
        const a = npcIds[i];
        const b = npcIds[j];
        if (!samePlace(state, a, b)) continue;
        const ia = intents[a];
        const ib = intents[b];
        const aTargets =
          isObj(ia) && TARGETED_INTENT_SET[ia.kind] === true && ia.target === b;
        const bTargets =
          isObj(ib) && TARGETED_INTENT_SET[ib.kind] === true && ib.target === a;
        if (!aTargets && !bTargets) continue;
        pairs.push({ a: a, b: b, key: pairKey(a, b), mutual: aTargets && bTargets });
      }
    }
    pairs.sort((x, y) => {
      if (x.mutual !== y.mutual) return x.mutual ? -1 : 1;
      return x.key < y.key ? -1 : x.key > y.key ? 1 : 0;
    });
    let count = 0;
    for (const pair of pairs) {
      if (count >= RULES.WORLD_EVENTS_PER_TICK) break;
      if (runIntentEncounter(ctx, state, pair.a, pair.b, tick, order)) count += 1;
    }
    return count;
  }

  /**
   * ペアの世界イベント候補（両者の worldEvents の和集合）を絞り込む。
   *
   * @param {object} cast キャスト定義。
   * @param {object} state ゲーム状態。
   * @param {string} a ペア1人目。
   * @param {string} b ペア2人目。
   * @param {number} bond ペアの絆（affinity 双方向平均）。
   * @returns {Array<object>} ID 昇順の候補。
   */
  function collectPairWorldEvents(cast, state, a, b, bond) {
    const flags = flagSet(state);
    const list = [];
    const seen = {};
    for (const id of [a, b]) {
      const def = isObj(cast) ? cast[id] : null;
      if (!isObj(def) || !Array.isArray(def.worldEvents)) continue;
      for (const ev of def.worldEvents) {
        if (!isObj(ev) || typeof ev.id !== "string" || seen[ev.id]) continue;
        if (isFiniteNumber(ev.minBond) && bond < ev.minBond) continue;
        if (isFiniteNumber(ev.maxBond) && bond > ev.maxBond) continue;
        if (Array.isArray(ev.requiresFlags)) {
          let ok = true;
          for (const flag of ev.requiresFlags) {
            if (typeof flag !== "string" || flags[flag] !== true) {
              ok = false;
              break;
            }
          }
          if (!ok) continue;
        }
        seen[ev.id] = true;
        list.push(ev);
      }
    }
    list.sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
    return list;
  }

  function nextWorldId(state) {
    const log = state && isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    let max = 0;
    for (const entry of log) {
      if (isObj(entry) && isInt(entry.id) && entry.id > max) max = entry.id;
    }
    return max + 1;
  }

  function makeWorldEntry(state, tick, pKey, place, kind, summaryKey) {
    return {
      id: nextWorldId(state),
      tick: tick,
      pairKey: pKey,
      place: typeof place === "string" && place.length > 0 ? place : null,
      kind: String(kind === undefined || kind === null ? "world" : kind).slice(0, WORLD_KIND_MAX),
      summaryKey: String(
        summaryKey === undefined || summaryKey === null ? "world" : summaryKey
      ).slice(0, WORLD_SUMMARY_MAX),
      witnessMask: 0,
      knowMask: 0
    };
  }

  function appendWorldLog(state, entry) {
    if (!isObj(state.world)) {
      state.world = { lastTick: -1, log: [], mood: 0, pairCooldown: {}, intents: {}, intentsFixedTick: null };
    }
    const log = Array.isArray(state.world.log) ? state.world.log : [];
    log.push(entry);
    state.world.log =
      log.length > RULES.WORLD_LOG_MAX ? log.slice(log.length - RULES.WORLD_LOG_MAX) : log;
  }

  /**
   * 目撃マスク（参加者＋同席した第三者）を計算する。
   *
   * @param {object} state ゲーム状態。
   * @param {string[]} order マスク順序。
   * @param {(string|null)} place 場所（null なら同席判定なし）。
   * @param {string[]} participants 参加者。
   * @returns {number} 目撃マスク。
   */
  function computeWitnessMask(state, order, place, participants) {
    let mask = 0;
    for (const id of participants) mask |= charBit(order, id);
    if (typeof place === "string" && place.length > 0 && isObj(state.locations)) {
      for (const id of order) {
        if (state.locations[id] === place) mask |= charBit(order, id);
      }
    }
    return mask >>> 0;
  }

  /**
   * 直近の world log から噂を伝播させる（knowMask のみ広げる）。
   *
   * @param {object} state 作業中の状態。
   * @param {number} tick 現在 tick。
   * @param {string[]} order マスク順序。
   * @param {string[]} npcIds NPC ID。
   * @returns {void}
   */
  function spreadRumors(state, tick, order, npcIds) {
    const log = state && isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    const sorted = npcIds.slice().sort();
    for (const entry of log) {
      if (!isObj(entry) || !isInt(entry.tick)) continue;
      if (entry.tick > tick) continue;
      if (tick - entry.tick > RULES.RUMOR_TTL) continue;
      let spread = 0;
      for (const charId of sorted) {
        if (spread >= RULES.RUMOR_SPREAD_MAX) break;
        const bit = charBit(order, charId);
        if (!bit) continue;
        if ((entry.knowMask & bit) !== 0) continue;
        if (
          hash(state.seed, tick, "rumor:" + entry.pairKey + ":" + charId) % 100 >=
          RULES.RUMOR_CHANCE
        ) {
          continue;
        }
        entry.knowMask = (entry.knowMask | bit) >>> 0;
        spread += 1;
      }
    }
  }

  /**
   * ペアの非対称ドラマ（すれ違い／意気投合）を検出して記録する。
   *
   * @param {object} ctx 文脈。
   * @param {object} state 作業中の状態。
   * @param {string} a ペア1人目。
   * @param {string} b ペア2人目。
   * @param {number} tick 現在 tick。
   * @param {string[]} order マスク順序。
   * @returns {boolean} 記録したなら true。
   */
  function detectPairDrama(ctx, state, a, b, tick, order) {
    const key = pairKey(a, b);
    if (pairOnCooldown(state.world, key, tick)) return false;
    const ab = getRelationship(state, a, b, "affinity");
    const ba = getRelationship(state, b, a, "affinity");
    const gap = Math.abs(ab - ba);
    const avg = (ab + ba) / 2;
    let kind = null;
    let summaryKey = null;
    if (gap >= RULES.PAIR_DRAMA_GAP) {
      kind = "drift";
      summaryKey = "drama_drift";
    } else if (avg >= RULES.PAIR_DRAMA_BOND) {
      kind = "harmony";
      summaryKey = "drama_harmony";
    }
    if (!kind) return false;
    const place = samePlace(state, a, b) ? state.locations[a] : null;
    const entry = makeWorldEntry(state, tick, key, place, kind, summaryKey);
    const witness = computeWitnessMask(state, order, place, [a, b]);
    entry.witnessMask = witness;
    entry.knowMask = witness;
    appendWorldLog(state, entry);
    state.world.pairCooldown[key] = tick + RULES.PAIR_COOLDOWN;
    return true;
  }

  /**
   * アーク進行条件（minRelationship / flagsAny / flagsAll / tickMin）を評価する。
   *
   * @param {object} state ゲーム状態。
   * @param {string} charId 対象 NPC。
   * @param {object} requires 条件。
   * @returns {boolean} 満たすなら true。
   */
  function arcRequiresMet(state, charId, requires) {
    if (requires === undefined || requires === null) return true;
    if (!isObj(requires)) return false;
    const flags = flagSet(state);
    for (const key of Object.keys(requires)) {
      const value = requires[key];
      if (key === "minRelationship") {
        if (!isObj(value)) return false;
        if (typeof value.axis !== "string" || !isFiniteNumber(value.min)) return false;
        const target = typeof value.charId === "string" ? value.charId : charId;
        if (getRelationship(state, state.playerId, target, value.axis) < value.min) return false;
      } else if (key === "flagsAny") {
        if (!Array.isArray(value)) return false;
        let hit = false;
        for (const flag of value) {
          if (flags[flag] === true) {
            hit = true;
            break;
          }
        }
        if (!hit) return false;
      } else if (key === "flagsAll") {
        if (!Array.isArray(value)) return false;
        for (const flag of value) {
          if (flags[flag] !== true) return false;
        }
      } else if (key === "tickMin") {
        if (!isFiniteNumber(value)) return false;
        if (state.tick < value) return false;
      } else {
        return false;
      }
    }
    return true;
  }

  /**
   * NPC のアークを1段階だけ進める（条件を満たすとき）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state 作業中の状態。
   * @param {number} tick 現在 tick。
   * @param {string[]} order マスク順序。
   * @param {string[]} npcIds NPC ID。
   * @returns {void}
   */
  function progressArcs(ctx, state, tick, order, npcIds) {
    if (!isObj(state.arcs)) state.arcs = {};
    if (!isObj(state.routeFlags)) state.routeFlags = {};
    for (const charId of npcIds) {
      const def = ctx.cast[charId];
      if (!isObj(def) || !Array.isArray(def.arc)) continue;
      const stage = isInt(state.arcs[charId]) ? state.arcs[charId] : 0;
      if (stage >= RULES.ARC_STAGES || stage >= def.arc.length) continue;
      const step = def.arc[stage];
      if (!isObj(step)) continue;
      if (!arcRequiresMet(state, charId, step.requires)) continue;
      state.arcs[charId] = stage + 1;
      if (typeof step.flag === "string" && step.flag.length > 0) {
        state.routeFlags[step.flag] = true;
      }
      const place =
        isObj(state.locations) && typeof state.locations[charId] === "string"
          ? state.locations[charId]
          : null;
      let summaryKey = charId + "_arc_" + String(stage + 1);
      if (typeof step.title === "string" && step.title.length > 0) summaryKey = step.title;
      else if (typeof step.flag === "string" && step.flag.length > 0) summaryKey = step.flag;
      const entry = makeWorldEntry(
        state,
        tick,
        pairKey(state.playerId, charId),
        place,
        "arc",
        summaryKey
      );
      const witness = computeWitnessMask(state, order, place, [charId]);
      entry.witnessMask = witness;
      entry.knowMask = witness;
      appendWorldLog(state, entry);
    }
  }

  /**
   * NPC ごとの意図決定用コンテキストを返す（本人が知っていることだけを含む）。
   *
   * self は本人の設定（goal/worry/secret はアーク段階で選ぶ）、others は自分→相手の
   * 関係値のみ、recent は本人が witnessMask に入っている world イベントの summary
   * （新しい順・最大 RULES.INTENT_CONTEXT_RECENT 件）。knowMask だけの噂は含めない。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @returns {Object<string, {self: object, traits: object, place: string, others: Array<object>, recent: string[]}>} コンテキスト。
   */
  function buildIntentContexts(ctx, state) {
    requireCtx(ctx);
    const { data, cast } = ctx;
    const chars = characterMap(data);
    const order = maskOrder(state, cast, data);
    const npcIds = npcIdsOf(data, state.playerId);
    const arcs = isObj(state.arcs) ? state.arcs : {};
    const log = isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    const contexts = {};
    for (const charId of npcIds) {
      const def = isObj(cast) && isObj(cast[charId]) ? cast[charId] : {};
      const charDef = chars[charId];
      const arcStage = isInt(arcs[charId]) ? arcs[charId] : 0;
      const others = [];
      for (const otherId of npcIds) {
        if (otherId === charId) continue;
        others.push({
          id: otherId,
          name: nameOf(cast, otherId, data) || characterName(chars, otherId),
          place:
            isObj(state.locations) && typeof state.locations[otherId] === "string"
              ? state.locations[otherId]
              : "",
          affinity: getRelationship(state, charId, otherId, "affinity"),
          trust: getRelationship(state, charId, otherId, "trust"),
          romance: getRelationship(state, charId, otherId, "romance")
        });
      }
      const recent = [];
      for (
        let i = log.length - 1;
        i >= 0 && recent.length < RULES.INTENT_CONTEXT_RECENT;
        i -= 1
      ) {
        const entry = log[i];
        if (!isObj(entry)) continue;
        if (!maskHas(entry.witnessMask, order, charId)) continue;
        const summary = worldSummaryOf(cast, entry);
        if (summary.length === 0) continue;
        recent.push(summary);
      }
      contexts[charId] = {
        self: {
          id: charId,
          name: nameOf(cast, charId, data) || characterName(chars, charId),
          personality: charText(charDef, "personality"),
          speech: charText(charDef, "speech"),
          goal: stageText(def.goal, arcStage),
          worry: stageText(def.worry, arcStage),
          secret: stageText(def.secret, arcStage)
        },
        traits: isObj(def.traits) ? clone(def.traits) : {},
        place:
          isObj(state.locations) && typeof state.locations[charId] === "string"
            ? state.locations[charId]
            : "",
        others: others,
        recent: recent
      };
    }
    return contexts;
  }

  /**
   * 外部（LLM 等）が決めた意図を world.intents に固定する。
   *
   * 検証規則は world.intents と同じ（全 NPC 分・kind/target の2キーのみ・対象型は別 NPC・
   * 非対象型は target null）。成功時は `world.intentsFixedTick = state.tick` を立て、
   * advanceWorld が同一 tick で自前の意図選択をスキップする。不正時は state を変更しない。
   *
   * @param {object} state ゲーム状態（変更しない）。
   * @param {object} intents {charId: {kind, target}}。
   * @returns {{state: object, ok: boolean, error: (string|undefined)}} 設定結果。
   */
  function setExternalIntents(state, intents) {
    if (!isObj(state)) return { state: state, ok: false, error: "state が必要です" };
    if (!isInt(state.tick) || state.tick < 0 || state.tick > TICK_LIMIT) {
      return { state: clone(state), ok: false, error: "tick が不正です" };
    }
    const locations = isObj(state.locations) ? Object.keys(state.locations) : [];
    const npcIds = locations.filter((id) => id !== state.playerId);
    if (!validateIntentMap(intents, npcIds)) {
      return { state: clone(state), ok: false, error: "intents が不正です" };
    }
    const next = clone(state);
    if (!isObj(next.world)) {
      next.world = {
        lastTick: -1,
        log: [],
        mood: 0,
        pairCooldown: {},
        intents: {},
        intentsFixedTick: null
      };
    }
    const normalized = {};
    for (const id of npcIds) {
      normalized[id] = { kind: intents[id].kind, target: intents[id].target };
    }
    next.world.intents = normalized;
    next.world.intentsFixedTick = next.tick;
    return { state: next, ok: true };
  }

  /**
   * 1 tick 分の世界更新を行う（同一 tick では冪等）。
   *
   * 手順: NPC の意図決定 → 意図に応じた移動 → 同場所の遭遇 → 噂の伝播 → ドラマ検出 → arc 進行 → 章の空気。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態（変更しない）。
   * @returns {object} 新しい state。
   */
  function advanceWorld(ctx, state) {
    const { data, cast } = requireCtx(ctx);
    if (!isObj(state)) throw new TypeError("state が必要です");
    const next = clone(state);
    const tick = isInt(next.tick) ? next.tick : 0;
    if (!isObj(next.world)) {
      next.world = { lastTick: -1, log: [], mood: 0, pairCooldown: {}, intents: {}, intentsFixedTick: null };
    }
    const world = next.world;
    if (!Array.isArray(world.log)) world.log = [];
    if (!isObj(world.pairCooldown)) world.pairCooldown = {};
    if (!isInt(world.lastTick)) world.lastTick = -1;
    if (world.lastTick === tick) return next;

    syncLocations(data, next, cast);
    const order = maskOrder(next, cast, data);
    const npcIds = npcIdsOf(data, next.playerId);
    const keys = pairKeyList(npcIds);

    const external =
      isInt(world.intentsFixedTick) &&
      world.intentsFixedTick === tick &&
      isObj(world.intents);
    if (!external) {
      world.intents = computeIntents(ctx, next, npcIds, tick);
    }
    applyIntentMovement(next, npcIds);
    resolveIntentEncounters(ctx, next, npcIds, tick, order);
    if (external) world.intentsFixedTick = null;

    spreadRumors(next, tick, order, npcIds);

    let dramaCount = 0;
    for (const key of keys) {
      if (dramaCount >= RULES.WORLD_EVENTS_PER_TICK) break;
      const parts = key.split("|");
      if (parts.length !== 2) continue;
      if (detectPairDrama(ctx, next, parts[0], parts[1], tick, order)) dramaCount += 1;
    }

    progressArcs(ctx, next, tick, order, npcIds);

    world.mood = Math.min(RULES.DAY_MOODS - 1, Math.floor(tick / 4));
    world.lastTick = tick;
    return next;
  }

  function trimMapCopy(map, maxKeys) {
    if (!isObj(map)) return map;
    const keys = Object.keys(map);
    if (keys.length <= maxKeys) return map;
    const out = {};
    for (const key of keys.slice(keys.length - maxKeys)) out[key] = map[key];
    return out;
  }

  /**
   * 状態を JSON 文字列へシリアライズする（保存上限を超えるキーは切り詰める）。
   *
   * @param {object} state ゲーム状態。
   * @returns {string} JSON 文字列。
   */
  function serializeState(state) {
    if (!isObj(state)) return JSON.stringify(state);
    const out = {};
    for (const key of Object.keys(state)) out[key] = state[key];
    out.sceneLastUsed = trimMapCopy(state.sceneLastUsed, SCENE_LAST_USED_MAX_KEYS);
    out.pairHistory = trimMapCopy(state.pairHistory, PAIR_HISTORY_MAX_KEYS);
    if (isObj(state.story)) {
      const story = {};
      for (const key of Object.keys(state.story)) story[key] = state.story[key];
      story.lastFired = trimMapCopy(state.story.lastFired, STORY_LAST_FIRED_MAX_KEYS);
      out.story = story;
    }
    return JSON.stringify(out);
  }

  function isBoundedStringArray(value, maxLength, maxItemLength) {
    if (!Array.isArray(value) || value.length > maxLength) return false;
    for (const item of value) {
      if (typeof item !== "string" || item.length === 0 || item.length > maxItemLength) return false;
    }
    return true;
  }

  function validatePairKey(key, charSet) {
    if (typeof key !== "string") return null;
    const parts = key.split("|");
    if (parts.length !== 2) return null;
    if (charSet[parts[0]] !== true || charSet[parts[1]] !== true) return null;
    if (parts[0] === parts[1]) return null;
    return parts;
  }

  function validateMatchShape(raw) {
    if (!isObj(raw)) return false;
    const keys = Object.keys(raw);
    const expected = ["kind", "strategy", "rounds", "round", "scores", "support", "rank", "power", "won"];
    if (keys.length !== expected.length) return false;
    for (const key of expected) {
      if (!hasOwn(raw, key)) return false;
    }
    if (["region", "semi", "final"].indexOf(raw.kind) === -1) return false;
    if (raw.strategy !== null && ["attack", "guard", "bond"].indexOf(raw.strategy) === -1) {
      return false;
    }
    if (!isInt(raw.rounds) || raw.rounds !== RULES.MATCH_ROUNDS[raw.kind]) return false;
    if (!isInt(raw.round) || raw.round < 0 || raw.round > raw.rounds) return false;
    if (!Array.isArray(raw.scores) || raw.scores.length > raw.rounds) return false;
    for (const score of raw.scores) {
      if (!isInt(score) || score < 0 || score > 100) return false;
    }
    if (!Array.isArray(raw.support) || raw.support.length > 4) return false;
    for (const id of raw.support) {
      if (typeof id !== "string" || SUPPORT_ID_SET[id] !== true) return false;
    }
    if (raw.rank !== null && ["S", "A", "B"].indexOf(raw.rank) === -1) return false;
    if (raw.power !== null && !isFiniteNumber(raw.power)) return false;
    if (raw.won !== null && typeof raw.won !== "boolean") return false;
    return true;
  }

  /**
   * world セクションの形を検証する。
   *
   * @param {*} raw world 値。
   * @param {Object<string, boolean>} charSet キャラクター ID 集合。
   * @param {Object<string, boolean>} placeSet 場所集合。
   * @param {number} maskMax マスクの最大値。
   * @param {string[]} charOrder キャラクター順序。
   * @param {string} playerId プレイヤー ID。
   * @returns {boolean} 妥当なら true。
   */
  function validateWorldShape(raw, charSet, placeSet, maskMax, charOrder, playerId) {
    if (!isObj(raw)) return false;
    const keys = Object.keys(raw);
    if (keys.length !== 6) return false;
    for (const key of [
      "lastTick",
      "log",
      "mood",
      "pairCooldown",
      "intents",
      "intentsFixedTick"
    ]) {
      if (!hasOwn(raw, key)) return false;
    }
    if (!isInt(raw.lastTick) || raw.lastTick < -1 || raw.lastTick > TICK_LIMIT) return false;
    if (!isInt(raw.mood) || raw.mood < 0 || raw.mood >= RULES.DAY_MOODS) return false;
    if (
      raw.intentsFixedTick !== null &&
      (!isInt(raw.intentsFixedTick) || raw.intentsFixedTick < 0 || raw.intentsFixedTick > TICK_LIMIT)
    ) {
      return false;
    }
    if (!Array.isArray(raw.log) || raw.log.length > RULES.WORLD_LOG_MAX) return false;
    const ids = {};
    for (const entry of raw.log) {
      if (!isObj(entry)) return false;
      const entryKeys = Object.keys(entry);
      if (entryKeys.length !== WORLD_ENTRY_KEYS.length) return false;
      for (const key of WORLD_ENTRY_KEYS) {
        if (!hasOwn(entry, key)) return false;
      }
      if (!isInt(entry.id) || entry.id < 1 || ids[entry.id]) return false;
      ids[entry.id] = true;
      if (!isInt(entry.tick) || entry.tick < 0 || entry.tick > TICK_LIMIT) return false;
      if (!validatePairKey(entry.pairKey, charSet)) return false;
      if (
        entry.place !== null &&
        (typeof entry.place !== "string" || placeSet[entry.place] !== true)
      ) {
        return false;
      }
      if (typeof entry.kind !== "string" || entry.kind.length === 0 || entry.kind.length > WORLD_KIND_MAX) {
        return false;
      }
      if (
        typeof entry.summaryKey !== "string" ||
        entry.summaryKey.length === 0 ||
        entry.summaryKey.length > WORLD_SUMMARY_MAX
      ) {
        return false;
      }
      if (!isInt(entry.witnessMask) || entry.witnessMask < 0 || entry.witnessMask > maskMax) {
        return false;
      }
      if (!isInt(entry.knowMask) || entry.knowMask < 0 || entry.knowMask > maskMax) return false;
      if ((entry.knowMask & entry.witnessMask) !== entry.witnessMask) return false;
    }
    if (!isObj(raw.pairCooldown)) return false;
    const cooldownKeys = Object.keys(raw.pairCooldown);
    if (cooldownKeys.length > 100) return false;
    for (const key of cooldownKeys) {
      if (!validatePairKey(key, charSet)) return false;
      const value = raw.pairCooldown[key];
      if (!isInt(value) || value < 0 || value > 1000000) return false;
    }
    if (!isObj(raw.intents)) return false;
    const npcIds = charOrder.filter((id) => id !== playerId);
    if (!validateIntentMap(raw.intents, npcIds)) return false;
    return true;
  }

  /**
   * 意図マップ `{charId: {kind, target}}` を search 規則で検証する。
   *
   * キーは npcIds と完全一致し、各意図は kind/target の2キーのみ。
   * target は対象型 kind なら別 NPC、非対象型なら null。
   *
   * @param {object} intents 意図マップ。
   * @param {string[]} npcIds 対象 NPC ID。
   * @returns {boolean} 妥当なら true。
   */
  function validateIntentMap(intents, npcIds) {
    if (!isObj(intents) || !Array.isArray(npcIds)) return false;
    const npcSet = {};
    for (const id of npcIds) npcSet[id] = true;
    const intentKeys = Object.keys(intents);
    if (intentKeys.length !== npcIds.length) return false;
    for (const id of intentKeys) {
      if (npcSet[id] !== true) return false;
    }
    for (const id of npcIds) {
      if (!hasOwn(intents, id)) return false;
      const intent = intents[id];
      if (!isObj(intent)) return false;
      const intentFields = Object.keys(intent);
      if (intentFields.length !== 2) return false;
      if (!hasOwn(intent, "kind") || !hasOwn(intent, "target")) return false;
      if (INTENT_KIND_SET[intent.kind] !== true) return false;
      if (TARGETED_INTENT_SET[intent.kind] === true) {
        if (typeof intent.target !== "string" || npcSet[intent.target] !== true) return false;
        if (intent.target === id) return false;
      } else if (intent.target !== null) {
        return false;
      }
    }
    return true;
  }

  /**
   * state v3 を厳格に検証し、成功時は deep clone を返す。
   *
   * @param {object} data ゲームデータ。
   * @param {*} raw 検証対象。
   * @returns {(object|null)} 正規化済み state。不正は null。
   */
  function validateStateV3(data, raw) {
    if (!isObj(raw)) return null;
    if (raw.version !== STATE_VERSION) return null;
    const keys = Object.keys(raw);
    if (keys.length !== STATE_KEYS.length) return null;
    for (const key of STATE_KEYS) {
      if (!hasOwn(raw, key)) return null;
    }

    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    const charSet = {};
    const charOrder = [];
    let dataPlayerId = null;
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      charSet[c.id] = true;
      charOrder.push(c.id);
      if (c.isPlayer && dataPlayerId === null) dataPlayerId = c.id;
    }
    const placeSet = {};
    const places = data && Array.isArray(data.places) ? data.places : [];
    for (const p of places) {
      if (typeof p === "string") placeSet[p] = true;
    }
    const axisSet = axisKeySet(data);
    const maskMax = charOrder.length > 0 ? (1 << charOrder.length) - 1 : 0;

    if (!isFiniteNumber(raw.seed)) return null;
    if (!isInt(raw.tick) || raw.tick < 0 || raw.tick > TICK_LIMIT) return null;
    if (typeof raw.playerId !== "string" || charSet[raw.playerId] !== true) return null;
    if (dataPlayerId !== null && raw.playerId !== dataPlayerId) return null;
    if (!isInt(raw.chapter) || raw.chapter < 0 || raw.chapter > RULES.CHAPTER_COUNT) return null;
    if (typeof raw.phase !== "string" || raw.phase.length > 50) return null;

    if (!isObj(raw.locations)) return null;
    if (Object.keys(raw.locations).length !== charOrder.length) return null;
    for (const id of charOrder) {
      if (!hasOwn(raw.locations, id)) return null;
      if (typeof raw.locations[id] !== "string" || placeSet[raw.locations[id]] !== true) {
        return null;
      }
    }

    if (!isObj(raw.feelings)) return null;
    for (const key of Object.keys(raw.feelings)) {
      const parts = key.split("|");
      if (parts.length !== 3) return null;
      if (charSet[parts[0]] !== true || charSet[parts[1]] !== true) return null;
      if (parts[0] === parts[1]) return null;
      if (axisSet[parts[2]] !== true) return null;
      const value = raw.feelings[key];
      if (!isInt(value) || value < 0 || value > 100) return null;
    }

    if (!isObj(raw.pairFlags)) return null;
    for (const key of Object.keys(raw.pairFlags)) {
      if (!validatePairKey(key, charSet)) return null;
      const list = raw.pairFlags[key];
      if (!Array.isArray(list) || list.length > PAIR_FLAGS_MAX) return null;
      for (const flag of list) {
        if (typeof flag !== "string" || flag.length === 0 || flag.length > FLAG_TEXT_MAX) return null;
      }
    }

    if (!isObj(raw.pairHistory)) return null;
    if (Object.keys(raw.pairHistory).length > PAIR_HISTORY_MAX_KEYS) return null;
    for (const key of Object.keys(raw.pairHistory)) {
      if (!validatePairKey(key, charSet)) return null;
      const entries = raw.pairHistory[key];
      if (!Array.isArray(entries) || entries.length > PAIR_HISTORY_ENTRIES_MAX) return null;
      for (const entry of entries) {
        if (!isObj(entry)) return null;
        if (!isInt(entry.tick) || entry.tick < 0) return null;
        if (typeof entry.place !== "string" || placeSet[entry.place] !== true) return null;
        if (typeof entry.summary !== "string" || entry.summary.length > SUMMARY_TEXT_MAX) return null;
      }
    }

    if (!isObj(raw.sceneLastUsed)) return null;
    if (Object.keys(raw.sceneLastUsed).length > SCENE_LAST_USED_MAX_KEYS) return null;
    for (const key of Object.keys(raw.sceneLastUsed)) {
      const parts = key.split("|");
      if (parts.length !== 3) return null;
      if (charSet[parts[0]] !== true || charSet[parts[1]] !== true) return null;
      if (parts[0] === parts[1]) return null;
      if (typeof parts[2] !== "string" || parts[2].length === 0 || parts[2].length > FLAG_TEXT_MAX) {
        return null;
      }
      const value = raw.sceneLastUsed[key];
      if (!isInt(value) || value < 0) return null;
    }

    const story = raw.story;
    if (!isObj(story)) return null;
    for (const key of ["flags", "used", "lastFired", "finished"]) {
      if (!hasOwn(story, key)) return null;
    }
    if (!isBoundedStringArray(story.flags, 500, FLAG_TEXT_MAX)) return null;
    if (!isBoundedStringArray(story.used, 500, FLAG_TEXT_MAX)) return null;
    if (!isObj(story.lastFired)) return null;
    if (Object.keys(story.lastFired).length > STORY_LAST_FIRED_MAX_KEYS) return null;
    for (const key of Object.keys(story.lastFired)) {
      if (key.length === 0 || key.length > FLAG_TEXT_MAX) return null;
      const value = story.lastFired[key];
      if (!isInt(value) || value < 0) return null;
    }
    if (typeof story.finished !== "boolean") return null;

    const stats = raw.stats;
    if (!isObj(stats)) return null;
    for (const key of ["skill", "stamina", "funds", "gearLv"]) {
      if (!hasOwn(stats, key)) return null;
    }
    if (!isInt(stats.skill) || stats.skill < 0 || stats.skill > RULES.STAT_MAX) return null;
    if (!isInt(stats.stamina) || stats.stamina < 0 || stats.stamina > RULES.STAT_MAX) return null;
    if (!isInt(stats.funds) || stats.funds < 0) return null;
    if (!isInt(stats.gearLv) || stats.gearLv < 0 || stats.gearLv > RULES.GEAR_MAX) return null;

    if (raw.match !== null && !validateMatchShape(raw.match)) return null;

    if (!isObj(raw.bracket)) return null;
    for (const key of ["region", "semi", "final"]) {
      if (["pending", "won", "lost"].indexOf(raw.bracket[key]) === -1) return null;
    }

    if (!isObj(raw.decisions)) return null;
    for (const key of Object.keys(DECISION_OPTIONS)) {
      const value = raw.decisions[key];
      if (value !== null && DECISION_OPTIONS[key].indexOf(value) === -1) return null;
    }

    if (!isObj(raw.chapterGoals)) return null;
    for (const key of ["talk", "practice", "gear"]) {
      const value = raw.chapterGoals[key];
      if (!isInt(value) || value < 0 || value > 1000) return null;
    }

    if (!isInt(raw.matchCount) || raw.matchCount < 0 || raw.matchCount > 1000) return null;
    if (typeof raw.forceStory !== "boolean") return null;

    if (!Array.isArray(raw.supportUsed) || raw.supportUsed.length > 12) return null;
    for (const id of raw.supportUsed) {
      if (typeof id !== "string" || SUPPORT_ID_SET[id] !== true) return null;
    }

    if (!Array.isArray(raw.lastEffects) || raw.lastEffects.length > RULES.LAST_EFFECTS_MAX) {
      return null;
    }
    for (const rec of raw.lastEffects) {
      if (!isObj(rec)) return null;
      if (typeof rec.from !== "string" || charSet[rec.from] !== true) return null;
      if (typeof rec.to !== "string" || charSet[rec.to] !== true) return null;
      if (typeof rec.axis !== "string" || axisSet[rec.axis] !== true) return null;
      if (!isFiniteNumber(rec.delta)) return null;
      if (!isFiniteNumber(rec.before) || rec.before < 0 || rec.before > 100) return null;
      if (!isFiniteNumber(rec.after) || rec.after < 0 || rec.after > 100) return null;
    }

    if (!Array.isArray(raw.log) || raw.log.length > RULES.LOG_MAX) return null;
    for (const entry of raw.log) {
      if (!isObj(entry)) return null;
      if (!isInt(entry.tick) || entry.tick < 0) return null;
      if (typeof entry.type !== "string" || entry.type.length > 50) return null;
      if (typeof entry.text !== "string" || entry.text.length > 2000) return null;
    }

    if (!validateWorldShape(raw.world, charSet, placeSet, maskMax, charOrder, raw.playerId)) {
      return null;
    }

    if (!isObj(raw.arcs)) return null;
    const arcKeys = Object.keys(raw.arcs);
    if (arcKeys.length > charOrder.length) return null;
    for (const id of arcKeys) {
      if (charSet[id] !== true || id === raw.playerId) return null;
      const stage = raw.arcs[id];
      if (!isInt(stage) || stage < 0 || stage > RULES.ARC_STAGES) return null;
    }

    if (!isObj(raw.routeFlags)) return null;
    const routeKeys = Object.keys(raw.routeFlags);
    if (routeKeys.length > 100) return null;
    for (const key of routeKeys) {
      if (key.length === 0 || key.length > META_TEXT_MAX) return null;
      if (typeof raw.routeFlags[key] !== "boolean") return null;
    }

    if (
      raw.endingKey !== null &&
      (typeof raw.endingKey !== "string" || raw.endingKey.length === 0 || raw.endingKey.length > META_TEXT_MAX)
    ) {
      return null;
    }

    let cloned;
    try {
      cloned = clone(raw);
    } catch (err) {
      return null;
    }
    const orderedLocations = {};
    for (const id of charOrder) orderedLocations[id] = cloned.locations[id];
    cloned.locations = orderedLocations;
    if (utf8ByteLength(serializeState(cloned)) > RULES.STATE_MAX_BYTES) return null;
    return cloned;
  }

  /**
   * version 2 の ending オブジェクト（旧契約）を検証する。
   *
   * @param {*} raw ending 値。
   * @returns {boolean} 妥当なら true。
   */
  function validateEndingShapeV2(raw) {
    if (!isObj(raw)) return false;
    const expected = ["clear", "outcomeTitle", "relationTitle", "cardId", "beatId"];
    const keys = Object.keys(raw);
    if (keys.length !== expected.length) return false;
    for (const key of expected) {
      if (!hasOwn(raw, key)) return false;
    }
    if (typeof raw.clear !== "boolean") return false;
    if (typeof raw.outcomeTitle !== "string") return false;
    if (typeof raw.relationTitle !== "string") return false;
    if (typeof raw.cardId !== "string" || CARD_ID_SET[raw.cardId] !== true) return false;
    if (raw.beatId !== null && typeof raw.beatId !== "string") return false;
    return true;
  }

  /**
   * version 2 の state を v3 の既定キーで移行する（数値・関係値は引き継ぎ、arcs/routeFlags は初期化）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} v2 検証済みの v2 state。
   * @returns {object} v3 形式の state 候補。
   */
  function migrateV2State(data, v2) {
    const migrated = {};
    for (const key of STATE_KEYS) {
      if (key === "version") {
        migrated.version = STATE_VERSION;
      } else if (key === "world") {
        const intents = {};
        const chars = data && Array.isArray(data.characters) ? data.characters : [];
        for (const c of chars) {
          if (isObj(c) && typeof c.id === "string" && c.id !== v2.playerId) {
            intents[c.id] = { kind: "rest", target: null };
          }
        }
        migrated.world = {
          lastTick: -1,
          log: [],
          mood: 0,
          pairCooldown: {},
          intents: intents,
          intentsFixedTick: null
        };
      } else if (key === "arcs") {
        const arcs = {};
        const chars = data && Array.isArray(data.characters) ? data.characters : [];
        for (const c of chars) {
          if (isObj(c) && typeof c.id === "string" && c.id !== v2.playerId) arcs[c.id] = 0;
        }
        migrated.arcs = arcs;
      } else if (key === "routeFlags") {
        const routeFlags = {};
        for (const flag of ROUTE_FLAG_KEYS) routeFlags[flag] = false;
        migrated.routeFlags = routeFlags;
      } else if (key === "endingKey") {
        migrated.endingKey =
          isObj(v2.ending) && typeof v2.ending.cardId === "string" ? v2.ending.cardId : null;
      } else if (hasOwn(v2, key)) {
        migrated[key] = v2[key];
      }
    }
    return migrated;
  }

  /**
   * version 2 の state を厳格に検証する（旧セーブ互換の読み込み専用）。
   *
   * @param {object} data ゲームデータ。
   * @param {*} raw 検証対象。
   * @returns {(object|null)} 検証済みの v2 state。不正は null。
   */
  function validateStateV2(data, raw) {
    if (!isObj(raw)) return null;
    if (raw.version !== 2) return null;
    const keys = Object.keys(raw);
    if (keys.length !== STATE_KEYS_V2.length) return null;
    for (const key of STATE_KEYS_V2) {
      if (!hasOwn(raw, key)) return null;
    }
    if (raw.ending !== null && !validateEndingShapeV2(raw.ending)) return null;
    if (!validateStateV3(data, migrateV2State(data, raw))) return null;
    try {
      return clone(raw);
    } catch (err) {
      return null;
    }
  }

  /**
   * state 本体を v3 として復元する（v2 と、intents/intentsFixedTick 追加前の v3 セーブを移行して受け入れる）。
   *
   * version 3 で `world.intents` が「無い」場合のみ、各 NPC に
   * `{kind: "rest", target: null}` を補完し、`world.intentsFixedTick` が無い場合は null を補完して
   * から検証する（world の他キーはそのまま）。存在するが不正な値は修復せず、検証で拒否する。
   *
   * @param {object} data ゲームデータ。
   * @param {*} raw 検証対象。
   * @returns {(object|null)} v3 state。不正は null。
   */
  function restoreState(data, raw) {
    if (!isObj(raw)) return null;
    if (raw.version === 2) {
      const legacy = validateStateV2(data, raw);
      if (!legacy) return null;
      return validateStateV3(data, migrateV2State(data, legacy));
    }
    const needsIntents = raw.version === STATE_VERSION && isObj(raw.world) && !hasOwn(raw.world, "intents");
    const needsFixedTick =
      raw.version === STATE_VERSION && isObj(raw.world) && !hasOwn(raw.world, "intentsFixedTick");
    if (needsIntents || needsFixedTick) {
      let copy;
      try {
        copy = clone(raw);
      } catch (err) {
        return null;
      }
      if (needsIntents) {
        const intents = {};
        const chars = data && Array.isArray(data.characters) ? data.characters : [];
        for (const c of chars) {
          if (!isObj(c) || typeof c.id !== "string") continue;
          if (c.id === copy.playerId) continue;
          intents[c.id] = { kind: "rest", target: null };
        }
        copy.world.intents = intents;
      }
      if (needsFixedTick) copy.world.intentsFixedTick = null;
      return validateStateV3(data, copy);
    }
    return validateStateV3(data, raw);
  }

  function normalizeSlot(value) {
    if (value === "auto") return "auto";
    if (value === 1 || value === 2 || value === 3) return value;
    return null;
  }

  /**
   * シリアライズ済みの状態（state 本体またはスロットラッパ）を検証して復元する。
   *
   * version 3 は strict 検証（`world.intents` 欠落時のみ rest 意図を補完）。
   * version 2（旧セーブ）は v2 厳格検証に成功した場合のみ、
   * world/arcs/routeFlags/endingKey を既定値で補って v3 へ移行する。不正は ok:false（例外なし）。
   *
   * @param {object} data ゲームデータ。
   * @param {string|object} raw JSON 文字列またはオブジェクト。
   * @param {(number|string)} [expectedSlot] ラッパを読む場合の要求スロット（1|2|3 は数値、"auto" のみ文字列）。
   * @returns {{ok: boolean, state?: object, slot?: (number|string), label?: string, savedAt?: string}} 検証結果。
   */
  function deserializeState(data, raw, expectedSlot) {
    try {
      let parsed;
      if (typeof raw === "string") {
        if (utf8ByteLength(raw) > SAVE_RAW_MAX_BYTES) return { ok: false };
        try {
          parsed = JSON.parse(raw);
        } catch (err) {
          return { ok: false };
        }
      } else if (isObj(raw)) {
        try {
          parsed = JSON.parse(JSON.stringify(raw));
        } catch (err) {
          return { ok: false };
        }
      } else {
        return { ok: false };
      }
      if (!isObj(parsed)) return { ok: false };
      const looksLikeWrapper = hasOwn(parsed, "state") || hasOwn(parsed, "slot");
      if (looksLikeWrapper) {
        const wrapperKeys = Object.keys(parsed);
        if (wrapperKeys.length !== SAVE_WRAPPER_KEYS.length) return { ok: false };
        for (const key of SAVE_WRAPPER_KEYS) {
          if (!hasOwn(parsed, key)) return { ok: false };
        }
        const slot = normalizeSlot(parsed.slot);
        if (slot === null) return { ok: false };
        if (expectedSlot !== undefined && normalizeSlot(expectedSlot) !== slot) {
          return { ok: false };
        }
        if (typeof parsed.label !== "string" || parsed.label.length > META_TEXT_MAX) {
          return { ok: false };
        }
        if (typeof parsed.savedAt !== "string" || parsed.savedAt.length > 40) return { ok: false };
        const state = restoreState(data, parsed.state);
        if (!state) return { ok: false };
        return {
          ok: true,
          state: state,
          slot: slot,
          label: parsed.label,
          savedAt: parsed.savedAt
        };
      }
      const state = restoreState(data, parsed);
      if (!state) return { ok: false };
      return { ok: true, state: state };
    } catch (err) {
      return { ok: false };
    }
  }

  /**
   * 関係値を1件適用する（数値の決定はプログラム側。clamp と恋愛制約を含む）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state 作業中の状態。
   * @param {string} fromId 起点。
   * @param {string} toId 終点。
   * @param {string} axis 軸。
   * @param {number} rawDelta 差分。
   * @param {Array<object>} [records] 適用記録の追記先。
   * @returns {(object|null)} 適用記録。無効なら null。
   */
  function applyEffect(data, state, fromId, toId, axis, rawDelta, records) {
    if (typeof fromId !== "string" || typeof toId !== "string" || fromId === toId) return null;
    if (typeof axis !== "string") return null;
    const chars = characterMap(data);
    if (!chars[fromId] || !chars[toId]) return null;
    if (axisKeySet(data)[axis] !== true) return null;
    let delta = toInt(rawDelta);
    if (axis === "romance" && delta !== 0 && !romanceAllowedData(data, fromId, toId)) {
      delta = 0;
    }
    const key = feelingsKey(fromId, toId, axis);
    const before = getRelationship(state, fromId, toId, axis);
    const after = clampRelationship(before + delta);
    if (!isObj(state.feelings)) state.feelings = {};
    state.feelings[key] = after;
    const record = {
      from: fromId,
      to: toId,
      axis: axis,
      delta: delta,
      before: before,
      after: after
    };
    if (Array.isArray(records)) records.push(record);
    return record;
  }

  function pushLastEffects(state, records) {
    if (!Array.isArray(records) || records.length === 0) return;
    const current = Array.isArray(state.lastEffects) ? state.lastEffects : [];
    const copies = [];
    for (const r of records) {
      copies.push({
        from: r.from,
        to: r.to,
        axis: r.axis,
        delta: r.delta,
        before: r.before,
        after: r.after
      });
    }
    const merged = current.concat(copies);
    state.lastEffects =
      merged.length > RULES.LAST_EFFECTS_MAX
        ? merged.slice(merged.length - RULES.LAST_EFFECTS_MAX)
        : merged;
  }

  function pushLog(state, tick, type, text) {
    const current = Array.isArray(state.log) ? state.log : [];
    current.push({ tick: tick, type: type, text: text });
    state.log =
      current.length > RULES.LOG_MAX ? current.slice(current.length - RULES.LOG_MAX) : current;
  }

  function hasFlag(state, flag) {
    const flags = state && state.story && Array.isArray(state.story.flags) ? state.story.flags : [];
    return flags.indexOf(flag) !== -1;
  }

  function ensureFlag(state, flag) {
    if (!isObj(state.story)) {
      state.story = { flags: [], used: [], lastFired: {}, finished: false };
    }
    const flags = Array.isArray(state.story.flags) ? state.story.flags.slice() : [];
    if (flags.indexOf(flag) === -1) flags.push(flag);
    state.story.flags = flags;
  }

  function resolveParticipantToken(token, participants) {
    if (token === "a") return participants.length >= 1 ? participants[0] : null;
    if (token === "b") return participants.length >= 2 ? participants[1] : null;
    if (typeof token === "string" && token.length > 0) return token;
    return null;
  }

  /**
   * ストーリー Beat の発火条件を評価する。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state ゲーム状態。
   * @param {object} beat Beat 定義。
   * @returns {boolean} 発火可能なら true。
   */
  function evaluateStoryConditions(data, state, beat) {
    const when = beat.when === undefined || beat.when === null ? {} : beat.when;
    if (!isObj(when)) return false;
    const participants = Array.isArray(beat.participants)
      ? beat.participants.filter((p) => typeof p === "string")
      : [];
    const flagList = Array.isArray(state.story && state.story.flags) ? state.story.flags : [];
    const flagMap = {};
    for (const f of flagList) flagMap[f] = true;
    if (isObj(state.routeFlags)) {
      for (const key of Object.keys(state.routeFlags)) {
        if (state.routeFlags[key] === true) flagMap[key] = true;
      }
    }
    const place = state.locations ? state.locations[state.playerId] : undefined;
    const hereSet = {};
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    for (const c of chars) {
      if (isObj(c) && typeof c.id === "string" && state.locations && state.locations[c.id] === place) {
        hereSet[c.id] = true;
      }
    }
    const tick = state.tick;
    const timeText = slotLabel(data, state);
    for (const key of Object.keys(when)) {
      const value = when[key];
      if (key === "flags_all") {
        if (!Array.isArray(value)) return false;
        for (const f of value) {
          if (flagMap[f] !== true) return false;
        }
      } else if (key === "flags_any") {
        if (!Array.isArray(value)) return false;
        let hit = false;
        for (const f of value) {
          if (flagMap[f] === true) {
            hit = true;
            break;
          }
        }
        if (!hit) return false;
      } else if (key === "forbids") {
        if (!Array.isArray(value)) return false;
        for (const f of value) {
          if (flagMap[f] === true) return false;
        }
      } else if (key === "place_any_of") {
        if (!Array.isArray(value)) return false;
        if (value.indexOf(place) === -1) return false;
      } else if (key === "time_any_of") {
        if (!Array.isArray(value)) return false;
        if (value.indexOf(timeText) === -1) return false;
      } else if (key === "all_participants_here") {
        if (typeof value !== "boolean") return false;
        let allHere = true;
        for (const p of participants) {
          if (hereSet[p] !== true) {
            allHere = false;
            break;
          }
        }
        if (allHere !== value) return false;
      } else if (key === "relationship") {
        if (!isObj(value)) return false;
        const fromId = resolveParticipantToken(value.from, participants);
        const toId = resolveParticipantToken(value.to, participants);
        if (!fromId || !toId || typeof value.axis !== "string") return false;
        const current = getRelationship(state, fromId, toId, value.axis);
        if (value.min !== undefined) {
          if (typeof value.min !== "number") return false;
          if (current < value.min) return false;
        }
        if (value.max !== undefined) {
          if (typeof value.max !== "number") return false;
          if (current > value.max) return false;
        }
      } else if (key === "min_tick") {
        if (typeof value !== "number" || !Number.isFinite(value)) return false;
        if (tick < value) return false;
      } else if (key === "last_event_kind") {
        if (typeof value !== "string") return false;
        let lastKind = null;
        const logs = Array.isArray(state.log) ? state.log : [];
        if (logs.length > 0) {
          const lastEntry = logs[logs.length - 1];
          if (isObj(lastEntry) && typeof lastEntry.type === "string") lastKind = lastEntry.type;
        }
        if (lastKind !== value) return false;
      } else {
        return false;
      }
    }
    return true;
  }

  function beatKindRank(kind) {
    return hasOwn(KIND_ORDER, kind) ? KIND_ORDER[kind] : KIND_ORDER.fixed;
  }

  function isBeatBetter(candidate, current) {
    const ra = beatKindRank(candidate.kind);
    const rb = beatKindRank(current.kind);
    if (ra !== rb) return ra < rb;
    const pa = typeof candidate.priority === "number" ? candidate.priority : 0;
    const pb = typeof current.priority === "number" ? current.priority : 0;
    if (pa !== pb) return pa > pb;
    return String(candidate.id) < String(current.id);
  }

  function selectNextBeat(data, state) {
    if (!state.story || state.story.finished) return null;
    const beats = data && data.story && Array.isArray(data.story.beats) ? data.story.beats : [];
    const used = Array.isArray(state.story.used) ? state.story.used : [];
    const lastFired = isObj(state.story.lastFired) ? state.story.lastFired : {};
    let best = null;
    for (const beat of beats) {
      if (!isObj(beat) || typeof beat.id !== "string") continue;
      if (beat.once !== false && used.indexOf(beat.id) !== -1) continue;
      const last = lastFired[beat.id];
      const cooldown = typeof beat.cooldown === "number" ? beat.cooldown : 0;
      if (typeof last === "number" && state.tick - last < cooldown) continue;
      if (!evaluateStoryConditions(data, state, beat)) continue;
      if (best === null || isBeatBetter(beat, best)) best = beat;
    }
    return best;
  }

  function storyTitle(kind) {
    if (kind === "ending") return "エンディング";
    if (kind === "special") return "特別シーン";
    return "ストーリー";
  }

  function recordParticipantsHistory(data, state, participants, tick, place, summary) {
    const chars = characterMap(data);
    const ids = [];
    for (const p of participants) {
      if (typeof p !== "string") continue;
      if (!chars[p]) continue;
      if (ids.indexOf(p) === -1) ids.push(p);
    }
    if (!isObj(state.pairHistory)) state.pairHistory = {};
    const text = String(summary).slice(0, SUMMARY_TEXT_MAX);
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const key = pairKey(ids[i], ids[j]);
        if (!Array.isArray(state.pairHistory[key])) state.pairHistory[key] = [];
        const entries = state.pairHistory[key];
        entries.push({ tick: tick, place: place, summary: text });
        if (entries.length > PAIR_HISTORY_ENTRIES_MAX) {
          entries.splice(0, entries.length - PAIR_HISTORY_ENTRIES_MAX);
        }
      }
    }
  }

  /**
   * ストーリーを1件だけ進める（発火可能な Beat があれば発火し tick を1進める）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state 現在のゲーム状態（変更しない）。
   * @returns {{state: object, event: (object|null)}} 新しい状態と発火イベント。
   */
  function pumpStory(ctx, state) {
    requireCtx(ctx);
    const { data } = ctx;
    const next = clone(state);
    if (!isObj(next.story)) {
      next.story = { flags: [], used: [], lastFired: {}, finished: false };
    }
    if (!isObj(next.locations)) next.locations = {};
    syncLocations(data, next, ctx.cast);
    if (next.story.finished) return { state: next, event: null };
    const beat = selectNextBeat(data, next);
    if (!beat) return { state: next, event: null };

    const fireTick = next.tick;
    const place = next.locations[next.playerId];
    const applied = [];
    const effects = Array.isArray(beat.effects) ? beat.effects : [];
    for (const eff of effects) {
      if (!isObj(eff)) continue;
      if (typeof eff.from !== "string" || typeof eff.to !== "string" || typeof eff.axis !== "string") {
        continue;
      }
      applyEffect(data, next, eff.from, eff.to, eff.axis, eff.delta, applied);
    }

    const clears = Array.isArray(beat.clears_flags) ? beat.clears_flags : [];
    const sets = Array.isArray(beat.sets_flags) ? beat.sets_flags : [];
    let flags = Array.isArray(next.story.flags) ? next.story.flags.slice() : [];
    if (clears.length > 0) flags = flags.filter((f) => clears.indexOf(f) === -1);
    for (const f of sets) {
      if (typeof f === "string" && flags.indexOf(f) === -1) flags.push(f);
    }
    next.story.flags = flags;

    const used = Array.isArray(next.story.used) ? next.story.used.slice() : [];
    if (used.indexOf(beat.id) === -1) used.push(beat.id);
    next.story.used = used;
    if (!isObj(next.story.lastFired)) next.story.lastFired = {};
    next.story.lastFired[beat.id] = fireTick;

    const participants = Array.isArray(beat.participants) ? beat.participants : [];
    const chars = characterMap(data);
    const names = participants.map((id) => characterName(chars, id)).join("、");
    recordParticipantsHistory(data, next, participants, fireTick, place, beat.id + "（" + names + "）");

    const title = storyTitle(beat.kind);
    const rawLines = Array.isArray(beat.lines) ? beat.lines : [];
    const lines = [];
    for (const line of rawLines) {
      if (!isObj(line)) continue;
      const speaker = line.speaker === "narrator" ? "narrator" : String(line.speaker);
      const item = {
        speaker: speaker,
        text: line.text === undefined || line.text === null ? "" : String(line.text)
      };
      if (line.inner === true) item.inner = true;
      lines.push(item);
    }

    pushLastEffects(next, applied);
    next.tick = Math.min(TICK_LIMIT, fireTick + 1);
    syncLocations(data, next, ctx.cast);
    pushLog(next, fireTick, "story", title + ": " + beat.id);
    if (beat.kind === "ending") {
      next.story.finished = true;
      ensureEndingKey(ctx, next);
    }

    const event = {
      type: "story",
      beatId: beat.id,
      kind: beat.kind,
      title: title,
      lines: lines,
      effects: applied,
      place: place,
      tick: fireTick,
      flagsSet: sets.slice(),
      flagsCleared: clears.slice()
    };
    return { state: next, event: event };
  }

  function chapterForTick(tick) {
    return Math.min(RULES.CHAPTER_COUNT, Math.floor(tick / CHAPTER_SIZE) + 1);
  }

  /**
   * 現在の章の情報を返す。
   *
   * @param {object} state ゲーム状態。
   * @returns {{chapter: number, title: string, goals: object}} 章番号・章題・目標。
   */
  function chapterInfo(state) {
    const chapter = state && isInt(state.chapter) ? state.chapter : 0;
    const def = chapter >= 1 && chapter <= CHAPTERS.length ? CHAPTERS[chapter - 1] : null;
    const goals = { talk: 0, practice: 0, gear: 0 };
    if (def) {
      for (const key of Object.keys(def.goals)) goals[key] = def.goals[key];
    }
    return { chapter: chapter, title: def ? def.title : "", goals: goals };
  }

  /**
   * 現在の章の目標をすべて達成しているかを返す（目標なしの章は false）。
   *
   * @param {object} state ゲーム状態。
   * @returns {boolean} 達成なら true。
   */
  function chapterGoalsMet(state) {
    const chapter = state && isInt(state.chapter) ? state.chapter : 0;
    if (chapter < 1 || chapter > CHAPTERS.length) return false;
    const target = CHAPTERS[chapter - 1].goals;
    const keys = Object.keys(target);
    if (keys.length === 0) return false;
    const current = state && isObj(state.chapterGoals) ? state.chapterGoals : {};
    for (const key of keys) {
      const have = isInt(current[key]) ? current[key] : 0;
      if (have < target[key]) return false;
    }
    return true;
  }

  function placeBeatAvailable(data, state) {
    if (!state || !state.story || state.story.finished) return false;
    const beats = data && data.story && Array.isArray(data.story.beats) ? data.story.beats : [];
    const used = Array.isArray(state.story.used) ? state.story.used : [];
    const lastFired = isObj(state.story.lastFired) ? state.story.lastFired : {};
    for (const beat of beats) {
      if (!isObj(beat) || typeof beat.id !== "string") continue;
      if (beat.once !== false && used.indexOf(beat.id) !== -1) continue;
      const last = lastFired[beat.id];
      const cooldown = typeof beat.cooldown === "number" ? beat.cooldown : 0;
      if (typeof last === "number" && state.tick - last < cooldown) continue;
      if (!isObj(beat.when) || !hasOwn(beat.when, "place_any_of")) continue;
      if (evaluateStoryConditions(data, state, beat)) return true;
    }
    return false;
  }

  function dueMatch(state) {
    if (!state || state.endingKey || state.match) return null;
    const bracket = isObj(state.bracket) ? state.bracket : {};
    for (const entry of MATCH_SCHEDULE) {
      if (state.tick >= entry.tick && bracket[entry.kind] === "pending") return entry.kind;
    }
    return null;
  }

  /**
   * 現在開始できる試合種別を返す（予定 tick 到達・未消化・決勝は開始条件を満たす場合のみ）。
   *
   * @param {object} state ゲーム状態。
   * @returns {("region"|"semi"|"final"|null)} 試合種別。無ければ null。
   */
  function needsMatch(state) {
    const kind = dueMatch(state);
    if (!kind) return null;
    if (kind === "final" && !hasFlag(state, FINAL_START_FLAG)) return null;
    return kind;
  }

  function supportIdsFor(data, state, kind) {
    const ids = [];
    for (const def of SUPPORT_DEFS) {
      if (def.id === "akagi_spirit" && kind !== "final") continue;
      const value = getRelationship(state, state.playerId, def.charId, def.axis);
      if (value >= RULES.SUPPORT_MIN) ids.push(def.id);
    }
    return ids;
  }

  function supportEntry(def, chars) {
    let detail = def.detail;
    if (def.id === "akagi_spirit") {
      detail = "決勝の power +" + RULES.SUPPORT_POWER_BONUS;
    }
    return {
      id: def.id,
      name: characterName(chars, def.charId) + "の" + def.label,
      detail: detail
    };
  }

  function startMatchInternal(ctx, state, kind) {
    const { data, content } = ctx;
    const next = clone(state);
    const support = supportIdsFor(data, next, kind);
    next.match = {
      kind: kind,
      strategy: null,
      rounds: RULES.MATCH_ROUNDS[kind],
      round: 0,
      scores: [],
      support: support,
      rank: null,
      power: null,
      won: null
    };
    const meta =
      content && isObj(content.matches) && isObj(content.matches[kind])
        ? content.matches[kind]
        : null;
    const event = {
      type: "match",
      stage: "start",
      kind: kind,
      title: meta && typeof meta.title === "string" ? meta.title : "",
      supports: support.slice()
    };
    return { state: next, event: event };
  }

  /**
   * 試合を開始する（作戦選択待ちの match start イベントを返す）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @param {string} kind "region" | "semi" | "final"。
   * @returns {{state: object, ok: boolean, event: (object|null), error: (string|undefined)}} 開始結果。
   */
  function startMatch(ctx, state, kind) {
    requireCtx(ctx);
    const expected = needsMatch(state);
    if (!expected || expected !== kind) {
      return {
        state: clone(state),
        ok: false,
        event: null,
        error: "試合を開始できない状況です: " + String(kind)
      };
    }
    const result = startMatchInternal(ctx, state, kind);
    return { state: result.state, ok: true, event: result.event };
  }

  /**
   * 試合の作戦を選ぶ（試合開始後・ラウンド開始前のみ）。
   *
   * @param {object} state ゲーム状態。
   * @param {string} strategy "attack" | "guard" | "bond"。
   * @returns {{state: object, ok: boolean, error: (string|undefined)}} 選択結果。
   */
  function chooseStrategy(state, strategy) {
    if (!state || !isObj(state.match)) {
      return { state: clone(state), ok: false, error: "試合中ではありません" };
    }
    if (["attack", "guard", "bond"].indexOf(strategy) === -1) {
      return { state: clone(state), ok: false, error: "未知の作戦です: " + String(strategy) };
    }
    if (state.match.strategy !== null) {
      return { state: clone(state), ok: false, error: "作戦は選択済みです" };
    }
    const next = clone(state);
    next.match.strategy = strategy;
    return { state: next, ok: true };
  }

  /**
   * ラウンドのタイミング精度を記録する。
   *
   * @param {object} ctx 文脈（現状は検証のみ）。
   * @param {object} state ゲーム状態。
   * @param {number} precision タイミング精度（0〜100 の有限数）。
   * @returns {{state: object, ok: boolean, roundEvent: (object|null), error: (string|undefined)}} ラウンド結果。
   */
  function submitTiming(ctx, state, precision) {
    requireCtx(ctx);
    const base = clone(state);
    if (!isObj(base.match)) {
      return { state: base, ok: false, roundEvent: null, error: "試合中ではありません" };
    }
    if (base.match.strategy === null) {
      return { state: base, ok: false, roundEvent: null, error: "作戦が未選択です" };
    }
    if (base.match.round >= base.match.rounds) {
      return { state: base, ok: false, roundEvent: null, error: "全ラウンド終了済みです" };
    }
    if (!isFiniteNumber(precision) || precision < 0 || precision > 100) {
      return {
        state: base,
        ok: false,
        roundEvent: null,
        error: "precision は 0〜100 の有限数で指定してください"
      };
    }
    const score = Math.round(precision);
    base.match.scores.push(score);
    base.match.round += 1;
    const roundEvent = {
      type: "match",
      stage: "round",
      kind: base.match.kind,
      strategy: base.match.strategy,
      round: base.match.round,
      score: score,
      scores: base.match.scores.slice()
    };
    return { state: base, ok: true, roundEvent: roundEvent };
  }

  function matchLabel(kind) {
    if (kind === "region") return "地区予選";
    if (kind === "semi") return "準決勝";
    if (kind === "final") return "決勝";
    return "試合";
  }

  /**
   * 試合を集計して結果を状態へ反映する（power・rank・bracket・サポート・決勝フラグ）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態（全ラウンド記録済み・変更しない）。
   * @returns {{state: object, event: (object|null), result: (object|null)}} 更新後状態・結果イベント・内訳。
   */
  function finishMatch(ctx, state) {
    requireCtx(ctx);
    const { data } = ctx;
    const base = clone(state);
    const m = base.match;
    if (!isObj(m)) {
      return { state: base, ok: false, event: null, result: null, error: "試合中ではありません" };
    }
    if (!m.strategy || !Array.isArray(m.scores) || m.scores.length !== m.rounds) {
      return { state: base, ok: false, event: null, result: null, error: "試合が完了していません" };
    }
    const kind = m.kind;
    const chars = characterMap(data);
    let scores = m.scores.slice();
    const supportIds = Array.isArray(m.support) ? m.support.slice() : [];
    if (supportIds.indexOf("minato_command") !== -1) {
      scores = scores.map((value) => Math.max(value, 50));
    }
    if (supportIds.indexOf("sena_heal") !== -1) {
      let minIndex = 0;
      for (let i = 1; i < scores.length; i += 1) {
        if (scores[i] < scores[minIndex]) minIndex = i;
      }
      let sum = 0;
      for (const value of scores) sum += value;
      scores[minIndex] = Math.round(sum / scores.length);
    }
    let timingSum = 0;
    for (const value of scores) timingSum += value;
    const avgTiming = scores.length > 0 ? timingSum / scores.length : 0;

    const charsList = data && Array.isArray(data.characters) ? data.characters : [];
    let bondSum = 0;
    let bondCount = 0;
    for (const c of charsList) {
      if (!isObj(c) || typeof c.id !== "string" || c.id === base.playerId) continue;
      bondSum +=
        (getRelationship(base, base.playerId, c.id, "affinity") +
          getRelationship(base, base.playerId, c.id, "trust")) /
        2;
      bondCount += 1;
    }
    const avgBond = bondCount > 0 ? bondSum / bondCount : 0;

    const stats = isObj(base.stats) ? base.stats : {};
    const skill = isFiniteNumber(stats.skill) ? stats.skill : 0;
    const stamina = isFiniteNumber(stats.stamina) ? stats.stamina : 0;
    const gearLv = isFiniteNumber(stats.gearLv) ? stats.gearLv : 0;
    const strategyMod = m.strategy === "attack" ? 3 : m.strategy === "guard" ? -5 : 0;
    const bondTerm = avgBond * 0.3 * (m.strategy === "bond" ? 1.5 : 1);
    let power = Math.round(
      skill * 0.5 +
        avgTiming * 0.3 +
        gearLv * 4 +
        bondTerm +
        (stamina >= 20 ? 5 : -5) +
        strategyMod
    );
    if (kind === "final" && supportIds.indexOf("akagi_spirit") !== -1) {
      power += RULES.SUPPORT_POWER_BONUS;
    }
    if (kind === "final" && isObj(base.decisions) && base.decisions.final !== null) {
      power += RULES.FINAL_WORDS_BONUS;
    }

    const threshold = RULES.MATCH_THRESHOLDS[kind];
    const won = power >= threshold;
    let rank = null;
    if (kind !== "region") {
      if (power - threshold >= RULES.RANK_S_GAP) rank = "S";
      else if (power - threshold >= RULES.RANK_A_GAP) rank = "A";
      else rank = "B";
    }

    const supports = [];
    for (const def of SUPPORT_DEFS) {
      if (supportIds.indexOf(def.id) === -1) continue;
      if (def.id === "akagi_spirit" && kind !== "final") continue;
      supports.push(supportEntry(def, chars));
    }

    const applied = [];
    if (kind === "semi" && rank) {
      const rankDelta =
        rank === "S"
          ? { affinity: 2, trust: 3 }
          : rank === "A"
            ? { affinity: 1, trust: 2 }
            : { affinity: 0, trust: 1 };
      applyEffect(data, base, base.playerId, "akagi", "affinity", rankDelta.affinity, applied);
      applyEffect(data, base, base.playerId, "akagi", "trust", rankDelta.trust, applied);
    }

    const eventTick = base.tick;
    base.match = null;
    base.matchCount = (isInt(base.matchCount) ? base.matchCount : 0) + 1;
    if (!isObj(base.bracket)) {
      base.bracket = { region: "pending", semi: "pending", final: "pending" };
    }
    base.bracket[kind] = kind === "final" ? (won ? "won" : "lost") : "won";
    if (kind === "final" && won) ensureFlag(base, FINAL_WIN_FLAG);
    const used = Array.isArray(base.supportUsed) ? base.supportUsed.slice() : [];
    for (const id of supportIds) used.push(id);
    base.supportUsed = used;
    pushLastEffects(base, applied);
    base.forceStory = true;
    base.tick = Math.min(TICK_LIMIT, eventTick + 1);
    syncLocations(data, base, ctx.cast);
    const text =
      matchLabel(kind) +
      " 結果: power " +
      power +
      " / しきい値 " +
      threshold +
      (rank ? " / rank " + rank : "") +
      (won ? " / 勝利" : " / 敗北");
    pushLog(base, eventTick, "match", text);

    const result = {
      power: power,
      threshold: threshold,
      rank: rank,
      won: won,
      supports: supports.map((s) => ({ id: s.id, name: s.name, detail: s.detail })),
      avgTiming: avgTiming,
      avgBond: avgBond
    };
    const event = {
      type: "match",
      stage: "result",
      kind: kind,
      strategy: m.strategy,
      scores: scores.slice(),
      power: power,
      threshold: threshold,
      rank: rank,
      won: won,
      supports: result.supports
    };
    return { state: base, ok: true, event: event, result: result };
  }

  function decisionError(state, message) {
    return { state: isObj(state) ? clone(state) : state, event: null, ok: false, error: message };
  }

  /**
   * 決断を1回だけ選び、効果を適用する（時点の提示は UI 契約）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @param {string} decisionId "semi" | "yuki" | "final"。
   * @param {string} optionId 選択肢 ID。
   * @returns {{state: object, event: (object|null), ok: boolean, error: (string|undefined)}} 選択結果。
   */
  function chooseDecision(ctx, state, decisionId, optionId) {
    requireCtx(ctx);
    const { data, content } = ctx;
    if (!state || state.endingKey) return decisionError(state, "ゲームは終了しています");
    if (!hasOwn(DECISION_OPTIONS, decisionId)) {
      return decisionError(state, "未知の決断です: " + String(decisionId));
    }
    if (DECISION_OPTIONS[decisionId].indexOf(optionId) === -1) {
      return decisionError(state, "未知の選択肢です: " + String(optionId));
    }
    if (
      isObj(state.decisions) &&
      state.decisions[decisionId] !== null &&
      state.decisions[decisionId] !== undefined
    ) {
      return decisionError(state, "すでに選択済みです: " + decisionId);
    }
    const next = clone(state);
    if (!isObj(next.decisions)) next.decisions = { semi: null, yuki: null, final: null };
    next.decisions[decisionId] = optionId;
    const playerId = next.playerId;
    const applied = [];
    if (decisionId === "semi") {
      if (optionId === "cheer") {
        applyEffect(data, next, playerId, "akagi", "affinity", 3, applied);
        applyEffect(data, next, playerId, "akagi", "trust", 2, applied);
      } else if (optionId === "provoke") {
        applyEffect(data, next, playerId, "akagi", "affinity", 1, applied);
        applyEffect(data, next, playerId, "akagi", "trust", 3, applied);
      } else {
        applyEffect(data, next, playerId, "akagi", "trust", 1, applied);
      }
    } else if (decisionId === "yuki") {
      if (optionId === "honest") {
        applyEffect(data, next, playerId, "sena", "affinity", 4, applied);
        applyEffect(data, next, playerId, "sena", "romance", 3, applied);
        ensureFlag(next, "ユキに本音");
      } else {
        applyEffect(data, next, playerId, "sena", "affinity", -2, applied);
      }
    }
    pushLastEffects(next, applied);
    const contentDecision =
      content && isObj(content.decisions) && isObj(content.decisions[decisionId])
        ? content.decisions[decisionId]
        : null;
    const optionContent =
      contentDecision && isObj(contentDecision.options) && isObj(contentDecision.options[optionId])
        ? contentDecision.options[optionId]
        : null;
    const rawLines = optionContent && Array.isArray(optionContent.lines) ? optionContent.lines : [];
    const lines = [];
    for (const text of rawLines) lines.push({ speaker: "narrator", text: String(text) });
    const event = {
      type: "decision",
      decisionId: decisionId,
      optionId: optionId,
      title: contentDecision && typeof contentDecision.title === "string" ? contentDecision.title : "",
      lines: lines,
      effects: applied
    };
    pushLog(next, next.tick, "decision", decisionId + ": " + optionId);
    return { state: next, event: event, ok: true };
  }

  /**
   * データ場面とゲーム専用の追加場面を連結した会話プールを返す。
   *
   * @param {object} ctx 文脈。
   * @returns {Array<object>} 場面配列。
   */
  function allScenes(ctx) {
    const scenes = [];
    const data = ctx && ctx.data;
    const content = ctx && ctx.content;
    if (data && Array.isArray(data.scenes)) {
      for (const scene of data.scenes) scenes.push(scene);
    }
    if (content && Array.isArray(content.extraScenes)) {
      for (const scene of content.extraScenes) scenes.push(scene);
    }
    return scenes;
  }

  function sceneNeedsC(scene) {
    if (scene.cRole) return true;
    const choices = [];
    if (Array.isArray(scene.lines)) choices.push(scene.lines);
    if (Array.isArray(scene.linesVariants)) {
      for (const variant of scene.linesVariants) {
        if (Array.isArray(variant)) choices.push(variant);
      }
    }
    for (const lines of choices) {
      for (const line of lines) {
        if (!isObj(line)) continue;
        if (line.speaker === "c") return true;
        const texts = [line.text === undefined || line.text === null ? "" : String(line.text)];
        if (isObj(line.by_character)) {
          for (const key of Object.keys(line.by_character)) {
            texts.push(String(line.by_character[key]));
          }
        }
        for (const t of texts) {
          if (C_TOKEN_PATTERN.test(t)) return true;
        }
      }
    }
    return false;
  }

  function findCId(data, state, scene, aId, bId, place) {
    const chars = characterMap(data);
    const ids = Object.keys(chars).sort();
    for (const id of ids) {
      if (id === aId || id === bId || id === state.playerId) continue;
      if (!state.locations || state.locations[id] !== place) continue;
      if (scene.cRole && chars[id].role !== scene.cRole) continue;
      return id;
    }
    return null;
  }

  function roleMatches(scene, chars, aId, bId) {
    const a = chars[aId];
    const b = chars[bId];
    if (!a || !b) return false;
    if (scene.aRole && a.role !== scene.aRole) return false;
    if (scene.bRole && b.role !== scene.bRole) return false;
    return true;
  }

  function collectFlags(state, pKey) {
    const set = {};
    const flags = Array.isArray(state.story && state.story.flags) ? state.story.flags : [];
    for (const f of flags) set[f] = true;
    const pairFlags = isObj(state.pairFlags) ? state.pairFlags[pKey] : null;
    if (Array.isArray(pairFlags)) {
      for (const f of pairFlags) set[f] = true;
    }
    return set;
  }

  function sceneMatches(data, state, scene, aId, bId, place, timeText, pKey) {
    const axes = axesList(data);
    if (axes.length === 0) return false;
    const primaryAxis = axes[0].key;
    const minPrimary = typeof scene.minPrimary === "number" ? scene.minPrimary : 0;
    const maxPrimary = typeof scene.maxPrimary === "number" ? scene.maxPrimary : 100;
    const primaryVal = Math.min(
      getRelationship(state, aId, bId, primaryAxis),
      getRelationship(state, bId, aId, primaryAxis)
    );
    if (primaryVal < minPrimary || primaryVal > maxPrimary) return false;
    if (Array.isArray(scene.places) && scene.places.indexOf(place) === -1) return false;
    if (Array.isArray(scene.time) && scene.time.indexOf(timeText) === -1) return false;

    const flagMap = collectFlags(state, pKey);
    const reqAll = Array.isArray(scene.requiresAll) ? scene.requiresAll : [];
    for (const f of reqAll) {
      if (flagMap[f] !== true) return false;
    }
    const reqAny = Array.isArray(scene.requiresAny) ? scene.requiresAny : [];
    if (reqAny.length > 0) {
      let hit = false;
      for (const f of reqAny) {
        if (flagMap[f] === true) {
          hit = true;
          break;
        }
      }
      if (!hit) return false;
    }
    const forbids = Array.isArray(scene.forbids) ? scene.forbids : [];
    for (const f of forbids) {
      if (flagMap[f] === true) return false;
    }
    if (scene.needsSharedEvent) {
      const hist = isObj(state.pairHistory) ? state.pairHistory[pKey] : null;
      if (!Array.isArray(hist) || hist.length === 0) return false;
    }
    const rels = Array.isArray(scene.relationships) ? scene.relationships : [];
    for (const rel of rels) {
      if (!isObj(rel)) return false;
      const fromId = rel.from === "a" ? aId : rel.from === "b" ? bId : rel.from;
      const toId = rel.to === "a" ? aId : rel.to === "b" ? bId : rel.to;
      if (typeof fromId !== "string" || typeof toId !== "string" || typeof rel.axis !== "string") {
        return false;
      }
      const current = getRelationship(state, fromId, toId, rel.axis);
      if (typeof rel.min === "number" && current < rel.min) return false;
      if (typeof rel.max === "number" && current > rel.max) return false;
    }
    if (scene.requiresRomanceAllowed && !romanceAllowedData(data, aId, bId)) return false;
    return true;
  }

  function collectTalkCandidates(ctx, state, place, timeText, playerId) {
    const data = ctx.data;
    const chars = characterMap(data);
    const charList = data && Array.isArray(data.characters) ? data.characters : [];
    const others = [];
    for (const c of charList) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      if (c.id === playerId) continue;
      if (state.locations && state.locations[c.id] === place) others.push(c.id);
    }
    others.sort();
    const scenes = allScenes(ctx);
    const candidates = [];
    for (const npcId of others) {
      for (const scene of scenes) {
        if (!isObj(scene) || typeof scene.id !== "string") continue;
        let aId = null;
        let bId = null;
        if (roleMatches(scene, chars, playerId, npcId)) {
          aId = playerId;
          bId = npcId;
        } else if (roleMatches(scene, chars, npcId, playerId)) {
          aId = npcId;
          bId = playerId;
        } else {
          continue;
        }
        const pKey = pairKey(aId, bId);
        if (!sceneMatches(data, state, scene, aId, bId, place, timeText, pKey)) continue;
        let cId = null;
        if (sceneNeedsC(scene)) {
          cId = findCId(data, state, scene, aId, bId, place);
          if (!cId) continue;
        }
        candidates.push({
          scene: scene,
          a: aId,
          b: bId,
          pairKey: pKey,
          cId: cId,
          key: pKey + "|" + scene.id + "|" + aId + "," + bId
        });
      }
    }
    return candidates;
  }

  function pickTalkCandidate(state, candidates, tick) {
    const fresh = [];
    for (const cand of candidates) {
      const sceneKey = cand.pairKey + "|" + cand.scene.id;
      const last = isObj(state.sceneLastUsed) ? state.sceneLastUsed[sceneKey] : undefined;
      if (typeof last !== "number" || tick - last >= RULES.FRESH_WINDOW) fresh.push(cand);
    }
    const pool = (fresh.length > 0 ? fresh : candidates).slice();
    pool.sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
    if (pool.length === 1) return pool[0];
    const keyList = pool.map((c) => c.key).join(";");
    const index = hash(state.seed, tick, "talk", keyList) % pool.length;
    return pool[index];
  }

  function replaceAllToken(text, token, value) {
    return text.split(token).join(value);
  }

  function applySceneTokens(rawText, aChar, bChar, cChar, place, pastEvent) {
    let text = String(rawText);
    text = replaceAllToken(text, "{a_first}", charText(aChar, "firstPerson"));
    text = replaceAllToken(text, "{b_first}", charText(bChar, "firstPerson"));
    text = replaceAllToken(text, "{a_honorific}", charText(aChar, "honorific"));
    text = replaceAllToken(text, "{b_honorific}", charText(bChar, "honorific"));
    text = replaceAllToken(text, "{a_catch}", charCatchphrase(aChar));
    text = replaceAllToken(text, "{b_catch}", charCatchphrase(bChar));
    text = replaceAllToken(text, "{a}", charText(aChar, "name"));
    text = replaceAllToken(text, "{b}", charText(bChar, "name"));
    text = replaceAllToken(text, "{place}", String(place));
    text = replaceAllToken(text, "{past_event}", String(pastEvent));
    if (cChar) {
      text = replaceAllToken(text, "{c_first}", charText(cChar, "firstPerson"));
      text = replaceAllToken(text, "{c_honorific}", charText(cChar, "honorific"));
      text = replaceAllToken(text, "{c_catch}", charCatchphrase(cChar));
      text = replaceAllToken(text, "{c}", charText(cChar, "name"));
    }
    return text;
  }

  /**
   * 場面の台詞を組み立てる（トークンと {topic} を解決する）。
   *
   * {topic} は getTopicLines から決定的に1行を選んで差し込む（無ければ空）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @param {object} scene 場面定義。
   * @param {string} aId 話者A。
   * @param {string} bId 話者B。
   * @param {(string|null)} cId 第三者。
   * @param {string} pKey ペアキー。
   * @param {string} place 場所。
   * @param {number} tick 現在 tick。
   * @returns {Array<{speaker: string, text: string}>} 台詞。
   */
  function buildSceneLines(ctx, state, scene, aId, bId, cId, pKey, place, tick) {
    const data = ctx.data;
    const choices = [];
    if (Array.isArray(scene.lines) && scene.lines.length > 0) choices.push(scene.lines);
    if (Array.isArray(scene.linesVariants)) {
      for (const variant of scene.linesVariants) {
        if (Array.isArray(variant) && variant.length > 0) choices.push(variant);
      }
    }
    if (choices.length === 0) return [];
    const index = hash(state.seed, tick, "lines", scene.id, pKey) % choices.length;
    const chosen = choices[index];
    const chars = characterMap(data);
    const aChar = chars[aId];
    const bChar = chars[bId];
    const cChar = cId ? chars[cId] : null;
    let pastEvent = "";
    if (scene.needsSharedEvent) {
      const hist = isObj(state.pairHistory) ? state.pairHistory[pKey] : null;
      if (Array.isArray(hist) && hist.length > 0) {
        const latest = hist[hist.length - 1];
        if (isObj(latest) && typeof latest.summary === "string") pastEvent = latest.summary;
      }
    }
    let topic = "";
    const needsTopic = JSON.stringify(chosen).indexOf("{topic}") !== -1;
    if (needsTopic) {
      const topicLines = getTopicLines(state, ctx.cast, ctx.content, aId, bId, ctx.data);
      if (topicLines.length > 0) {
        const topicIndex = hash(state.seed, tick, "topic", scene.id, aId, bId) % topicLines.length;
        topic = topicLines[topicIndex].text;
      }
    }
    const out = [];
    for (const line of chosen) {
      if (!isObj(line)) continue;
      const rawSpeaker = line.speaker;
      let speaker;
      if (rawSpeaker === "narrator") speaker = "narrator";
      else if (rawSpeaker === "c") speaker = cId || aId;
      else if (rawSpeaker === "b") speaker = bId;
      else speaker = aId;
      let rawText = line.text === undefined || line.text === null ? "" : String(line.text);
      if (isObj(line.by_character) && hasOwn(line.by_character, speaker)) {
        rawText = String(line.by_character[speaker]);
      }
      let text = applySceneTokens(rawText, aChar, bChar, cChar, place, pastEvent);
      if (text.indexOf("{topic}") !== -1) text = replaceAllToken(text, "{topic}", topic);
      const item = { speaker: speaker, text: text };
      if (line.inner === true) item.inner = true;
      out.push(item);
    }
    return out;
  }

  function applySceneEffects(data, state, scene, aId, bId, applied) {
    const axes = axesList(data);
    if (axes.length === 0) return;
    const primaryAxis = axes[0].key;
    const eff = isObj(scene.effects) ? scene.effects : {};
    const primary = toInt(eff.primary);
    const secondary = toInt(eff.secondary);
    applyEffect(data, state, aId, bId, primaryAxis, primary, applied);
    applyEffect(data, state, bId, aId, primaryAxis, secondary, applied);
    if (axes.length > 1) {
      const secondAxis = axes[1].key;
      applyEffect(data, state, aId, bId, secondAxis, secondary, applied);
      applyEffect(data, state, bId, aId, secondAxis, Math.floor(primary / 2), applied);
    }
    const byAxis = isObj(scene.effectsByAxis) ? scene.effectsByAxis : {};
    const enabled = axisKeySet(data);
    for (const axisKey of Object.keys(byAxis)) {
      if (enabled[axisKey] !== true) continue;
      const delta = toInt(byAxis[axisKey]);
      applyEffect(data, state, aId, bId, axisKey, delta, applied);
      applyEffect(data, state, bId, aId, axisKey, Math.floor(delta / 2), applied);
    }
  }

  function actionError(state, message) {
    return { state: isObj(state) ? clone(state) : state, ok: false, error: message };
  }

  function ensureChapterGoals(state) {
    if (!isObj(state.chapterGoals)) state.chapterGoals = { talk: 0, practice: 0, gear: 0 };
    for (const key of ["talk", "practice", "gear"]) {
      if (!isInt(state.chapterGoals[key])) state.chapterGoals[key] = 0;
    }
  }

  function actionTitle(content, type) {
    if (content && isObj(content.actions) && typeof content.actions[type] === "string") {
      return content.actions[type];
    }
    return ACTION_TITLES[type] || type;
  }

  /**
   * 日常行動を実行する（practice / rest / gear / work / talk）。tick を1進める。
   *
   * @param {object} ctx 文脈。
   * @param {object} state 現在のゲーム状態（変更しない）。
   * @param {{type: string, menu?: string, place?: string, precision?: number}} action 実行する行動。
   * @returns {{state: object, ok: boolean, event?: object, error?: string}} 実行結果。
   */
  function performAction(ctx, state, action) {
    requireCtx(ctx);
    const { data, content } = ctx;
    if (!isObj(action)) return actionError(state, "action オブジェクトが不正です");
    if (state && state.endingKey) return actionError(state, "ゲームは終了しています");
    if (state && state.match) return actionError(state, "試合中は行動できません");
    if (state && isObj(state.bracket) && state.bracket.final !== "pending") {
      return actionError(state, "決勝後のエピローグ中は行動できません");
    }
    const type = action.type;
    if (["practice", "rest", "gear", "work", "talk"].indexOf(type) === -1) {
      return actionError(state, "未知の action.type です: " + String(type));
    }
    const stats = isObj(state.stats) ? state.stats : {};
    if (type === "gear" && !(stats.funds >= RULES.GEAR_COST && stats.gearLv < RULES.GEAR_MAX)) {
      return actionError(state, "資金が不足しているか、機体Lvが上限のため整備できません");
    }
    if (type === "work") {
      const precision = action.precision;
      if (
        typeof precision !== "number" ||
        !Number.isFinite(precision) ||
        precision < 0 ||
        precision > 100
      ) {
        return actionError(state, "precision は 0〜100 の有限数で指定してください");
      }
    }
    let placeInput = action.place;
    if (type === "talk") {
      if (placeInput === undefined) placeInput = action.placeId;
      const places = data && Array.isArray(data.places) ? data.places : [];
      if (typeof placeInput !== "string" || places.indexOf(placeInput) === -1) {
        return actionError(state, "場所が不正です: " + String(placeInput));
      }
    }
    let menu = "suguri";
    const menuInput = action.menu !== undefined ? action.menu : action.menuId;
    if (type === "practice") {
      if (menuInput !== undefined) {
        if (typeof menuInput !== "string") {
          return actionError(state, "練習メニューが不正です");
        }
        menu = menuInput;
      }
      if (["suguri", "renkei", "chousei"].indexOf(menu) === -1) {
        return actionError(state, "未知の練習メニューです: " + menu);
      }
      if (content && isObj(content.practice) && !hasOwn(content.practice, menu)) {
        return actionError(state, "未知の練習メニューです: " + menu);
      }
    }

    const next = clone(state);
    if (!isObj(next.locations)) next.locations = {};
    if (!isObj(next.stats)) next.stats = { skill: 20, stamina: 80, funds: 2000, gearLv: 0 };
    ensureChapterGoals(next);
    syncLocations(data, next, ctx.cast);
    const playerId = next.playerId;
    const tick = next.tick;
    const place = next.locations[playerId];

    if (type === "practice") {
      const oldSkill = next.stats.skill;
      const oldStamina = next.stats.stamina;
      const applied = [];
      let statChanges;
      let text;
      if (menu === "renkei") {
        const partner = firstNpcAt(next, data, playerId, place);
        if (!partner) {
          return actionError(state, "同席している仲間がいないため連携できません");
        }
        const newStamina = Math.max(0, oldStamina - RULES.RENKEI_STAMINA_COST);
        next.stats.stamina = newStamina;
        applyEffect(data, next, playerId, partner, "affinity", RULES.RENKEI_AFFINITY, applied);
        applyEffect(data, next, playerId, partner, "trust", RULES.RENKEI_TRUST, applied);
        applyEffect(data, next, partner, playerId, "affinity", 1, applied);
        applyEffect(data, next, partner, playerId, "trust", 1, applied);
        statChanges = { stamina: newStamina - oldStamina };
        text = "連携を合わせた。体力 " + formatDelta(statChanges.stamina) + "、絆が深まった。";
      } else if (menu === "chousei") {
        const newStamina = Math.min(RULES.STAT_MAX, oldStamina + RULES.CHOUSEI_STAMINA_GAIN);
        const newSkill = Math.min(RULES.STAT_MAX, oldSkill + RULES.CHOUSEI_SKILL_GAIN);
        next.stats.stamina = newStamina;
        next.stats.skill = newSkill;
        statChanges = { skill: newSkill - oldSkill, stamina: newStamina - oldStamina };
        text =
          "呼吸を整えた。体力 " +
          formatDelta(statChanges.stamina) +
          "、実力 " +
          formatDelta(statChanges.skill) +
          "。";
      } else {
        const gain =
          oldStamina < RULES.PRACTICE_LOW_STAMINA ? RULES.PRACTICE_GAIN_LOW : RULES.PRACTICE_GAIN;
        const newSkill = Math.min(RULES.STAT_MAX, oldSkill + gain);
        const newStamina = Math.max(0, oldStamina - RULES.PRACTICE_STAMINA_COST);
        next.stats.skill = newSkill;
        next.stats.stamina = newStamina;
        statChanges = { skill: newSkill - oldSkill, stamina: newStamina - oldStamina };
        text =
          "素振りをこなした。実力 " +
          formatDelta(statChanges.skill) +
          "、体力 " +
          formatDelta(statChanges.stamina) +
          "。";
      }
      next.chapterGoals.practice += 1;
      const menuContent =
        content && isObj(content.practice) && isObj(content.practice[menu])
          ? content.practice[menu]
          : null;
      const menuName =
        menuContent && typeof menuContent.name === "string" ? menuContent.name : ACTION_TITLES.practice;
      const event = {
        type: "action",
        actionType: "practice",
        menu: menu,
        title: menuName,
        lines: [{ speaker: "narrator", text: text }],
        effects: applied,
        statChanges: statChanges,
        place: place,
        tick: tick
      };
      next.tick = Math.min(TICK_LIMIT, tick + 1);
      syncLocations(data, next, ctx.cast);
      pushLog(next, tick, "action", text);
      return { state: next, ok: true, event: event };
    }

    if (type === "rest") {
      const oldStamina = next.stats.stamina;
      const newStamina = Math.min(RULES.STAT_MAX, oldStamina + RULES.REST_GAIN);
      next.stats.stamina = newStamina;
      const statChanges = { stamina: newStamina - oldStamina };
      const text = "休んだ。体力 " + formatDelta(statChanges.stamina) + "。";
      const event = {
        type: "action",
        actionType: "rest",
        title: ACTION_TITLES.rest,
        lines: [{ speaker: "narrator", text: text }],
        effects: [],
        statChanges: statChanges,
        place: place,
        tick: tick
      };
      next.tick = Math.min(TICK_LIMIT, tick + 1);
      syncLocations(data, next, ctx.cast);
      pushLog(next, tick, "action", text);
      return { state: next, ok: true, event: event };
    }

    if (type === "gear") {
      const oldFunds = next.stats.funds;
      const oldGear = next.stats.gearLv;
      next.stats.funds = oldFunds - RULES.GEAR_COST;
      next.stats.gearLv = oldGear + 1;
      next.chapterGoals.gear += 1;
      const statChanges = {
        funds: next.stats.funds - oldFunds,
        gearLv: next.stats.gearLv - oldGear
      };
      const text = "機体を整備した。資金 -" + RULES.GEAR_COST + "、機体Lv +1。";
      const event = {
        type: "action",
        actionType: "gear",
        title: ACTION_TITLES.gear,
        lines: [{ speaker: "narrator", text: text }],
        effects: [],
        statChanges: statChanges,
        place: place,
        tick: tick
      };
      next.tick = Math.min(TICK_LIMIT, tick + 1);
      syncLocations(data, next, ctx.cast);
      pushLog(next, tick, "action", text);
      return { state: next, ok: true, event: event };
    }

    if (type === "work") {
      const precision = action.precision;
      const oldStamina = next.stats.stamina;
      const gain = RULES.WORK_BASE + Math.round(precision * RULES.WORK_PER_PRECISION);
      next.stats.funds = next.stats.funds + gain;
      const newStamina = Math.max(0, oldStamina - RULES.WORK_STAMINA_COST);
      next.stats.stamina = newStamina;
      const statChanges = { funds: gain, stamina: newStamina - oldStamina };
      const text =
        "バイトをした。資金 " + formatDelta(gain) + "、体力 " + formatDelta(statChanges.stamina) + "。";
      const event = {
        type: "action",
        actionType: "work",
        title: ACTION_TITLES.work,
        lines: [{ speaker: "narrator", text: text }],
        effects: [],
        statChanges: statChanges,
        place: place,
        tick: tick
      };
      next.tick = Math.min(TICK_LIMIT, tick + 1);
      syncLocations(data, next, ctx.cast);
      pushLog(next, tick, "action", text);
      return { state: next, ok: true, event: event };
    }

    const requestedPlace = placeInput;
    const previousPlace = next.locations[playerId];
    next.locations[playerId] = requestedPlace;
    const timeText = slotLabel(data, next);
    const candidates = collectTalkCandidates(ctx, next, requestedPlace, timeText, playerId);
    if (candidates.length === 0) {
      const charList = data && Array.isArray(data.characters) ? data.characters : [];
      let anyHere = false;
      for (const c of charList) {
        if (isObj(c) && c.id !== playerId && next.locations[c.id] === requestedPlace) {
          anyHere = true;
          break;
        }
      }
      const text = anyHere
        ? requestedPlace + "には部員がいたが、会話は生まれなかった。"
        : requestedPlace + "には誰もいない。";
      next.locations[playerId] = previousPlace;
      const event = {
        type: "action",
        actionType: "talk",
        noTalk: true,
        title: ACTION_TITLES.talk,
        lines: [{ speaker: "narrator", text: text }],
        effects: [],
        statChanges: {},
        place: requestedPlace,
        tick: tick,
        sceneId: null
      };
      pushLog(next, tick, "action", text);
      return { state: next, ok: true, event: event };
    }

    const chosen = pickTalkCandidate(next, candidates, tick);
    const scene = chosen.scene;
    const aId = chosen.a;
    const bId = chosen.b;
    const cId = chosen.cId;
    const pKey = chosen.pairKey;
    const lines = buildSceneLines(ctx, next, scene, aId, bId, cId, pKey, requestedPlace, tick);
    const applied = [];
    applySceneEffects(data, next, scene, aId, bId, applied);
    if (
      typeof scene.setsFlag === "string" &&
      scene.setsFlag.length > 0 &&
      scene.setsFlag.length <= FLAG_TEXT_MAX
    ) {
      if (!isObj(next.pairFlags)) next.pairFlags = {};
      if (!Array.isArray(next.pairFlags[pKey])) next.pairFlags[pKey] = [];
      const pairFlags = next.pairFlags[pKey];
      if (pairFlags.indexOf(scene.setsFlag) === -1 && pairFlags.length < PAIR_FLAGS_MAX) {
        pairFlags.push(scene.setsFlag);
      }
    }
    const chars = characterMap(data);
    const participants = [aId, bId];
    if (cId) participants.push(cId);
    const names = participants.map((id) => characterName(chars, id)).join("と");
    const sceneLabel =
      typeof scene.label === "string" && scene.label.length > 0 ? scene.label : scene.id;
    const summary = requestedPlace + "で" + names + "が話した（" + sceneLabel + "）";
    recordParticipantsHistory(data, next, participants, tick, requestedPlace, summary);
    if (!isObj(next.sceneLastUsed)) next.sceneLastUsed = {};
    next.sceneLastUsed[pKey + "|" + scene.id] = tick;
    next.chapterGoals.talk += 1;
    pushLastEffects(next, applied);
    const event = {
      type: "fieldTalk",
      actionType: "talk",
      title: sceneLabel,
      lines: lines,
      effects: applied,
      statChanges: {},
      place: requestedPlace,
      tick: tick,
      sceneId: scene.id,
      pair: [aId, bId]
    };
    next.tick = Math.min(TICK_LIMIT, tick + 1);
    syncLocations(data, next, ctx.cast);
    pushLog(next, tick, "fieldTalk", summary);
    return { state: next, ok: true, event: event };
  }

  function firstNpcAt(state, data, playerId, place) {
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      if (c.id === playerId) continue;
      if (isObj(state.locations) && state.locations[c.id] === place) return c.id;
    }
    return null;
  }

  function decisionUnset(value) {
    return value === null || value === undefined;
  }

  function pendingDecisionId(state) {
    if (!isObj(state.decisions)) return null;
    const matchKind = dueMatch(state);
    if (matchKind === "semi" && decisionUnset(state.decisions.semi)) return "semi";
    if (state.tick >= YUKI_DECISION_TICK && decisionUnset(state.decisions.yuki)) return "yuki";
    if (matchKind === "final" && decisionUnset(state.decisions.final)) return "final";
    return null;
  }

  function decisionPromptEvent(content, decisionId) {
    const decisions = content && isObj(content.decisions) ? content.decisions : {};
    const def = isObj(decisions[decisionId]) ? decisions[decisionId] : null;
    const options = [];
    if (def && isObj(def.options)) {
      for (const id of Object.keys(def.options)) {
        const option = def.options[id];
        options.push({
          id: id,
          label: option && typeof option.label === "string" ? option.label : id
        });
      }
    }
    return {
      type: "decision",
      decisionId: decisionId,
      title: def && typeof def.title === "string" ? def.title : "",
      prompt: def && typeof def.prompt === "string" ? def.prompt : "",
      options: options
    };
  }

  /**
   * 関係スコアの候補を順位付けして返す（final 決断は +20、同点は trust→データ順）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state ゲーム状態。
   * @returns {{candidates: Array<object>, anyChanged: boolean, maxScore: number}} 順位付け結果。
   */
  function relationRanking(data, state) {
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    const axes = axesList(data);
    const playerId = state.playerId;
    const finalChoice =
      state.decisions && typeof state.decisions.final === "string"
        ? FINAL_CHOICE_TO_CHAR[state.decisions.final]
        : null;
    const candidates = [];
    let anyChanged = false;
    let maxScore = -Infinity;
    let order = 0;
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string" || c.id === playerId) continue;
      let rawScore = 0;
      let trust = 0;
      let changed = false;
      for (const ax of axes) {
        if (!isObj(ax) || typeof ax.key !== "string") continue;
        const value = getRelationship(state, playerId, c.id, ax.key);
        const initial = isFiniteNumber(ax.initial) ? ax.initial : 50;
        rawScore += value;
        if (value !== initial) changed = true;
        if (ax.key === "trust") trust = value;
      }
      if (changed) anyChanged = true;
      const score = rawScore + (finalChoice === c.id ? FINAL_CARD_BONUS : 0);
      if (score > maxScore) maxScore = score;
      candidates.push({ id: c.id, score: score, trust: trust, order: order });
      order += 1;
    }
    candidates.sort((x, y) => {
      if (x.score !== y.score) return y.score - x.score;
      if (x.trust !== y.trust) return y.trust - x.trust;
      return x.order - y.order;
    });
    return { candidates: candidates, anyChanged: anyChanged, maxScore: maxScore };
  }

  function relationCard(data, state) {
    const ranking = relationRanking(data, state);
    if (ranking.candidates.length === 0) return "epi_none";
    if (!ranking.anyChanged || ranking.maxScore < NONE_CARD_MAX_SCORE) return "epi_none";
    const winner = ranking.candidates[0].id;
    const playerId = state.playerId;
    if (winner === "sena") {
      const romance = getRelationship(state, playerId, "sena", "romance");
      if (romance >= ROMANCE_CARD_MIN && hasFlag(state, "ユキに本音")) return "epi_sena_romance";
      return "epi_sena";
    }
    if (winner === "minato") return "epi_minato";
    if (winner === "akagi") return "epi_akagi";
    if (winner === "kurogane_jr") return "epi_kurogane";
    return "epi_none";
  }

  /**
   * 最上位の関係相手（関係スコア1位）を返す。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state ゲーム状態。
   * @returns {(string|null)} キャラクター ID。候補が無ければ null。
   */
  function topRelationPartner(data, state) {
    const ranking = relationRanking(data, state);
    return ranking.candidates.length > 0 ? ranking.candidates[0].id : null;
  }

  function epilogueSummary(content, cardId) {
    const epilogues = content && isObj(content.epilogues) ? content.epilogues : {};
    const epi = isObj(epilogues[cardId]) ? epilogues[cardId] : null;
    const text = epi && typeof epi.text === "string" ? epi.text : "";
    const normalized = text.replace(/\s+/g, " ").trim();
    if (normalized.length <= 60) return normalized;
    return normalized.slice(0, 60) + "…";
  }

  /**
   * state の endingKey に対応するレジストリエントリを返す。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @returns {(object|null)} エントリ。無ければ null。
   */
  function endingEntryOf(ctx, state) {
    if (!state || typeof state.endingKey !== "string" || state.endingKey.length === 0) return null;
    const registry =
      ctx && isObj(ctx.endings) && isObj(ctx.endings.registry) ? ctx.endings.registry : {};
    return isObj(registry[state.endingKey]) ? registry[state.endingKey] : null;
  }

  function isClearOutcome(outcome, state) {
    if (outcome === "champion" || outcome === "true") return true;
    if (outcome === "bad_burnout" || outcome === "bad_broken") return false;
    const bracket = isObj(state.bracket) ? state.bracket : {};
    return bracket.final === "won" || hasFlag(state, "勝利");
  }

  /**
   * endingKey が未設定なら解決して保存する（レジストリが空なら予備キー）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state 作業中の状態（endingKey を更新する）。
   * @returns {string} 設定された endingKey。
   */
  function ensureEndingKey(ctx, state) {
    if (typeof state.endingKey === "string" && state.endingKey.length > 0) return state.endingKey;
    const resolved = resolveEnding(ctx, state);
    if (resolved) {
      state.endingKey = resolved.key;
      return resolved.key;
    }
    const registry =
      isObj(ctx.endings) && isObj(ctx.endings.registry) ? ctx.endings.registry : {};
    let best = null;
    for (const key of Object.keys(registry)) {
      const entry = registry[key];
      if (!isObj(entry) || !isFiniteNumber(entry.order)) continue;
      if (best === null || entry.order > best.order) best = entry;
    }
    if (best && typeof best.id === "string" && best.id.length > 0) {
      state.endingKey = best.id;
      return best.id;
    }
    state.endingKey = DEFAULT_FALLBACK_ENDING_KEY;
    return state.endingKey;
  }

  /**
   * エンディング表示イベントを endingKey から組み立てる。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @returns {(object|null)} エンディングイベント。
   */
  function endingEventFromState(ctx, state) {
    if (!state || typeof state.endingKey !== "string" || state.endingKey.length === 0) return null;
    const data = ctx.data;
    const content = ctx.content;
    const entry = endingEntryOf(ctx, state);
    const cardId = entry ? entry.cardId : relationCard(data, state);
    const derived = playOutcome(state);
    const outcome =
      entry && typeof entry.outcome === "string" && entry.outcome.length > 0
        ? entry.outcome
        : derived === "champion"
          ? "champion"
          : derived === "finalist"
            ? "finalist"
            : "none";
    const titles = content && isObj(content.titles) ? content.titles : {};
    const outcomeMap =
      content && isObj(content.ui) && isObj(content.ui.endingOutcome)
        ? content.ui.endingOutcome
        : {};
    let outcomeTitle = typeof outcomeMap[outcome] === "string" ? outcomeMap[outcome] : "";
    if (outcomeTitle.length === 0) {
      const win = isClearOutcome(outcome, state);
      outcomeTitle =
        typeof titles[win ? "win" : "lose"] === "string" ? titles[win ? "win" : "lose"] : "";
    }
    const relationMap = isObj(titles.relation) ? titles.relation : {};
    const relationTitle = typeof relationMap[cardId] === "string" ? relationMap[cardId] : "";
    const clear = isClearOutcome(outcome, state);
    const tagline =
      entry && typeof entry.tagline === "string" && entry.tagline.length > 0
        ? entry.tagline
        : epilogueSummary(content, cardId);
    const title =
      entry && typeof entry.title === "string" && entry.title.length > 0
        ? entry.title
        : relationTitle.length > 0
          ? outcomeTitle + "・" + relationTitle
          : outcomeTitle;
    return {
      type: "ending",
      clear: clear,
      rank: outcomeTitle,
      tagline: tagline,
      card: cardId,
      title: title,
      key: state.endingKey,
      outcome: outcome
    };
  }

  function toEndingIfNeeded(ctx, result) {
    if (result && result.event && result.event.kind === "ending") {
      const event = endingEventFromState(ctx, result.state);
      if (event && result.event.lines !== undefined) event.lines = result.event.lines;
      return { state: result.state, event: event };
    }
    return result;
  }

  /**
   * エンディング表示用の情報を返す（終了判定は endingKey を正とする）。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態。
   * @returns {{ended: boolean, clear: (boolean|null), rank: string, tagline: string, card: (string|null), title: string, key: (string|null), outcome: (string|null)}} 表示情報。
   */
  function getEndingInfo(ctx, state) {
    requireCtx(ctx);
    if (!state || typeof state.endingKey !== "string" || state.endingKey.length === 0) {
      return {
        ended: false,
        clear: null,
        rank: "",
        tagline: "",
        card: null,
        title: "",
        key: null,
        outcome: null
      };
    }
    const event = endingEventFromState(ctx, state);
    return {
      ended: true,
      clear: event.clear,
      rank: event.rank,
      tagline: event.tagline,
      card: event.card,
      title: event.title,
      key: event.key,
      outcome: event.outcome
    };
  }

  /**
   * バリアント値を文字列配列へ正規化する（文字列以外・空文字は捨てる）。
   *
   * @param {*} value 文字列または文字列配列。
   * @returns {string[]} 有効なバリアント。
   */
  function stringVariants(value) {
    const out = [];
    const list = Array.isArray(value) ? value : [value];
    for (const item of list) {
      if (typeof item !== "string" || item.length === 0) continue;
      out.push(item);
    }
    return out;
  }

  /**
   * content.endingParts からカテゴリのバリアントを引く（無い・型不正は空配列）。
   *
   * keys を順に辿る。途中で配列・文字列に到達した場合は空を返す（より深いキーは無い）。
   *
   * @param {object} parts endingParts。
   * @param {string} category パート名。
   * @param {string[]} keys 参照キー。
   * @returns {string[]} バリアント。
   */
  function resolveEndingPart(parts, category, keys) {
    if (!isObj(parts)) return [];
    let node = parts[category];
    if (node === undefined) return [];
    for (const key of keys) {
      if (!isObj(node)) return [];
      if (!hasOwn(node, key)) return [];
      node = node[key];
    }
    return stringVariants(node);
  }

  /**
   * パートのバリアントを決定的に1つ選ぶ（hash(seed, "ending", パート名)）。
   *
   * @param {object} state ゲーム状態。
   * @param {string} partName パート名。
   * @param {string[]} variants バリアント。
   * @returns {string} 選ばれた文。無ければ空文字。
   */
  function pickEndingVariant(state, partName, variants) {
    if (!Array.isArray(variants) || variants.length === 0) return "";
    const seed = state && isFiniteNumber(state.seed) ? state.seed : 1;
    return variants[hash(seed, "ending", partName) % variants.length];
  }

  /**
   * エンディングの後日談を返す。
   *
   * v3 形式 `epilogueFor(ctx, state)` と旧形式 `epilogueFor(data, content, state, collection)` の
   * 両方を受け付ける。content に endingParts があれば
   * outcome → relationship → romance → decision → arc → witness → hidden の順に
   * 決定的に合成して `\n\n` で連結する（無い・空・型不正のパートは黙ってスキップ）。
   * endingParts が無い content では従来のカード本文へフォールバックする。
   * title は endings.cards[cardId].title、hidden は合成時は空文字（隠し文は本文に含める）。
   *
   * @param {object} arg1 文脈（ctx）またはゲームデータ。
   * @param {object} arg2 ゲーム状態（ctx 形式）またはコンテンツ。
   * @param {object} [arg3] ゲーム状態（旧形式）。
   * @param {object} [arg4] コレクション（旧形式）。
   * @returns {(object|null)} {id, title, text, hidden}。未終了なら null。
   */
  function epilogueFor(arg1, arg2, arg3, arg4) {
    let data;
    let content;
    let state;
    let endings;
    let collection;
    let cast;
    const looksLikeCtx =
      isObj(arg1) &&
      (hasOwn(arg1, "data") || hasOwn(arg1, "content") || hasOwn(arg1, "cast") || hasOwn(arg1, "endings"));
    if (looksLikeCtx) {
      requireCtx(arg1);
      data = arg1.data;
      content = arg1.content;
      endings = arg1.endings;
      cast = arg1.cast;
      state = arg2;
      collection = { cards: ctxMeta(arg1).cards };
    } else {
      data = arg1;
      content = arg2;
      state = arg3;
      endings = { registry: {}, cards: {} };
      collection = isObj(arg4) ? arg4 : { cards: [], titles: [], clears: 0 };
      cast = undefined;
    }
    if (!isObj(state)) return null;
    const hasEndingKey = typeof state.endingKey === "string" && state.endingKey.length > 0;
    const legacyEnding = isObj(state.ending) ? state.ending : null;
    if (!hasEndingKey && !legacyEnding) return null;

    const registry = isObj(endings) && isObj(endings.registry) ? endings.registry : {};
    const entry = hasEndingKey && isObj(registry[state.endingKey]) ? registry[state.endingKey] : null;
    const cardId = entry
      ? entry.cardId
      : legacyEnding && typeof legacyEnding.cardId === "string"
        ? legacyEnding.cardId
        : relationCard(data, state);
    const cards = isObj(endings) && isObj(endings.cards) ? endings.cards : {};
    const epilogues = content && isObj(content.epilogues) ? content.epilogues : {};
    const cardDef = isObj(cards[cardId]) ? cards[cardId] : null;
    const epiDef = isObj(epilogues[cardId]) ? epilogues[cardId] : null;
    const title =
      cardDef && typeof cardDef.title === "string"
        ? cardDef.title
        : epiDef && typeof epiDef.title === "string"
          ? epiDef.title
          : "";
    const endingParts = content && isObj(content.endingParts) ? content.endingParts : null;
    if (!endingParts) {
      const source = cardDef || epiDef || {};
      return {
        id: cardId,
        title: title,
        text: typeof source.text === "string" ? source.text : "",
        hidden: typeof source.hidden === "string" ? source.hidden : ""
      };
    }

    const outcome = entry
      ? entry.outcome
      : legacyEnding && typeof legacyEnding.outcome === "string"
        ? legacyEnding.outcome
        : playOutcome(state);
    const parts = [];
    const appendPart = (partName, variants) => {
      const picked = pickEndingVariant(state, partName, variants);
      if (picked.length > 0) parts.push(picked);
    };

    appendPart("outcome", resolveEndingPart(endingParts, "outcome", [String(outcome)]));
    appendPart("relationship", resolveEndingPart(endingParts, "relationship", [cardId]));

    const partner = topRelationPartner(data, state);
    if (
      partner &&
      getRelationship(state, state.playerId, partner, "romance") >= ROMANCE_CARD_MIN
    ) {
      let variants = resolveEndingPart(endingParts, "romance", [partner]);
      if (variants.length === 0) variants = resolveEndingPart(endingParts, "romance", []);
      appendPart("romance", variants);
    }

    const decisions = isObj(state.decisions) ? state.decisions : {};
    let decisionId = null;
    for (const id of ["final", "yuki", "semi"]) {
      if (typeof decisions[id] === "string" && decisions[id].length > 0) {
        decisionId = id;
        break;
      }
    }
    if (decisionId) {
      const optionId = decisions[decisionId];
      let variants = resolveEndingPart(endingParts, "decision", [decisionId, optionId]);
      if (variants.length === 0) {
        variants = resolveEndingPart(endingParts, "decision", [decisionId + ":" + optionId]);
      }
      appendPart("decision", variants);
    }

    const arcs = isObj(state.arcs) ? state.arcs : {};
    const charList = data && Array.isArray(data.characters) ? data.characters : [];
    let arcCharId = null;
    let arcStage = -1;
    for (const c of charList) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      const stage = isInt(arcs[c.id]) ? arcs[c.id] : 0;
      if (stage > arcStage) {
        arcStage = stage;
        arcCharId = c.id;
      }
    }
    if (arcCharId && arcStage >= RULES.ARC_STAGES) {
      appendPart("arc", resolveEndingPart(endingParts, "arc", [arcCharId]));
    }

    const order = maskOrder(state, cast, data);
    const playerId = state.playerId;
    const worldLog = isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    let witnessed = 0;
    for (const worldEntry of worldLog) {
      if (isObj(worldEntry) && maskHas(worldEntry.witnessMask, order, playerId)) witnessed += 1;
    }
    if (witnessed >= WITNESS_PART_MIN) {
      appendPart("witness", resolveEndingPart(endingParts, "witness", []));
    }

    const ownedCards = collection && Array.isArray(collection.cards) ? collection.cards : [];
    if (ownedCards.indexOf(cardId) !== -1) {
      appendPart("hidden", resolveEndingPart(endingParts, "hidden", []));
    }

    return { id: cardId, title: title, text: parts.join("\n\n"), hidden: "" };
  }

  function emptyCollection() {
    return { cards: [], titles: [], clears: 0 };
  }

  function parseCollectionStrict(raw) {
    if (typeof raw !== "string") return null;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return null;
    }
    if (!isObj(parsed)) return null;
    const cards = parsed.cards;
    const titles = parsed.titles;
    const clears = parsed.clears;
    if (!Array.isArray(cards) || cards.length > 100) return null;
    if (!Array.isArray(titles) || titles.length > 100) return null;
    if (!isInt(clears) || clears < 0 || clears > 10000) return null;
    const cardSeen = {};
    for (const card of cards) {
      if (typeof card !== "string" || card.length === 0 || card.length > 100) {
        return null;
      }
      if (CARD_ID_SET[card] !== true) return null;
      if (cardSeen[card]) return null;
      cardSeen[card] = true;
    }
    const titleSeen = {};
    for (const title of titles) {
      if (typeof title !== "string" || title.length === 0 || title.length > 100) {
        return null;
      }
      if (titleSeen[title]) return null;
      titleSeen[title] = true;
    }
    return { cards: cards.slice(), titles: titles.slice(), clears: clears };
  }

  /**
   * コレクションの保存文字列を検証して復元する（不正は空コレクション）。
   *
   * @param {(string|null)} raw 保存文字列。
   * @returns {{cards: string[], titles: string[], clears: number}} コレクション。
   */
  function parseCollection(raw) {
    return parseCollectionStrict(raw) || emptyCollection();
  }

  /**
   * コレクションの保存文字列が厳格検証を通るかを例外なしで判定する。
   *
   * @param {(string|null)} raw 保存文字列。
   * @returns {boolean} 妥当なら true。
   */
  function isValidCollection(raw) {
    return parseCollectionStrict(raw) !== null;
  }

  function collectionToRaw(collection) {
    try {
      return JSON.stringify(collection === undefined ? null : collection);
    } catch (err) {
      return null;
    }
  }

  /**
   * エンディング結果をコレクションへ統合する（入力は変更しない）。
   *
   * @param {object} collection 既存コレクション。
   * @param {object} ending ending state または ending イベント。
   * @returns {{collection: object, newCard: (string|null), newTitle: (string|null)}} 統合結果。
   */
  function mergeCollection(collection, ending) {
    const base = parseCollection(collectionToRaw(collection));
    const cards = base.cards.slice();
    const titles = base.titles.slice();
    let cardId = null;
    let title = null;
    let clear = false;
    if (isObj(ending)) {
      if (typeof ending.cardId === "string") cardId = ending.cardId;
      else if (typeof ending.card === "string") cardId = ending.card;
      if (typeof ending.title === "string") {
        title = ending.title;
      } else {
        const outcome =
          typeof ending.outcomeTitle === "string"
            ? ending.outcomeTitle
            : typeof ending.rank === "string"
              ? ending.rank
              : "";
        const relation = typeof ending.relationTitle === "string" ? ending.relationTitle : "";
        title = relation.length > 0 ? outcome + "・" + relation : outcome;
      }
      clear = ending.clear === true;
    }
    let newCard = null;
    let newTitle = null;
    if (cardId && CARD_ID_SET[cardId] === true && cards.indexOf(cardId) === -1 && cards.length < 100) {
      cards.push(cardId);
      newCard = cardId;
    }
    const titleValue = typeof title === "string" ? title.slice(0, 100) : "";
    if (titleValue.length > 0 && titles.indexOf(titleValue) === -1 && titles.length < 100) {
      titles.push(titleValue);
      newTitle = titleValue;
    }
    return {
      collection: {
        cards: cards.slice(0, 100),
        titles: titles.slice(0, 100),
        clears: Math.min(10000, base.clears + (clear ? 1 : 0))
      },
      newCard: newCard,
      newTitle: newTitle
    };
  }

  /**
   * コレクションを保存文字列へ変換する。
   *
   * @param {object} collection コレクション。
   * @returns {string} JSON 文字列。
   */
  function serializeCollection(collection) {
    const base = parseCollection(collectionToRaw(collection));
    return JSON.stringify(base);
  }

  function forceFinish(ctx, state) {
    const { data } = ctx;
    const s = clone(state);
    s.tick = TICK_LIMIT;
    syncLocations(data, s, ctx.cast);
    if (!isObj(s.bracket)) {
      s.bracket = { region: "pending", semi: "pending", final: "pending" };
    }
    if (s.bracket.final === "pending") {
      return startMatchInternal(ctx, s, "final");
    }
    const used = isObj(s.story) && Array.isArray(s.story.used) ? s.story.used : [];
    if (s.bracket.final === "won") {
      ensureFlag(s, FINAL_WIN_FLAG);
      if (used.indexOf("p1_10_victory") === -1) ensureFlag(s, FINAL_START_FLAG);
    } else if (used.indexOf("p1_11_defeat") === -1) {
      ensureFlag(s, FINAL_START_FLAG);
    }
    const r = pumpStory(ctx, s);
    r.state.tick = TICK_LIMIT;
    if (r.event) return toEndingIfNeeded(ctx, r);
    ensureEndingKey(ctx, r.state);
    r.state.forceStory = false;
    return { state: r.state, event: endingEventFromState(ctx, r.state) };
  }

  function worldMaxId(state) {
    const log = state && isObj(state.world) && Array.isArray(state.world.log) ? state.world.log : [];
    let max = 0;
    for (const entry of log) {
      if (isObj(entry) && isInt(entry.id) && entry.id > max) max = entry.id;
    }
    return max;
  }

  /**
   * 1 tick 分を解決する（world 更新→試合予定→ストーリー→自由行動待ち）。
   *
   * 先頭で advanceWorld を実行する（同一 tick では冪等）。戻り値の worldEvents は
   * この呼び出しで新規に生まれた世界イベント（噂・ドラマ・arc）である。
   *
   * @param {object} ctx 文脈。
   * @param {object} state ゲーム状態（変更しない）。
   * @returns {{state: object, event: (object|null), worldEvents: Array<object>}} 新しい状態・イベント・世界イベント。
   */
  function resolveTick(ctx, state) {
    requireCtx(ctx);
    const { data } = ctx;
    const beforeId = worldMaxId(state);
    const s = advanceWorld(ctx, state);
    const worldEvents =
      isObj(s.world) && Array.isArray(s.world.log)
        ? s.world.log.filter((entry) => isObj(entry) && isInt(entry.id) && entry.id > beforeId)
        : [];
    const finish = (result) => ({
      state: result.state,
      event: result.event === undefined ? null : result.event,
      worldEvents: worldEvents
    });
    syncLocations(data, s, ctx.cast);
    if (s.endingKey) return finish({ state: s, event: null });
    if (s.match) return finish({ state: s, event: null });
    if (isObj(s.bracket) && s.bracket.final !== "pending") {
      let cur = s;
      while (cur.tick < TICK_LIMIT) {
        const finalStory = pumpStory(ctx, cur);
        if (finalStory.event) {
          finalStory.state.forceStory = false;
          return finish(toEndingIfNeeded(ctx, finalStory));
        }
        cur = finalStory.state;
        cur.tick = Math.min(TICK_LIMIT, cur.tick + 1);
        syncLocations(data, cur, ctx.cast);
      }
      return finish(forceFinish(ctx, cur));
    }
    const ch = chapterForTick(s.tick);
    if (ch !== s.chapter) {
      s.chapter = ch;
      s.chapterGoals = { talk: 0, practice: 0, gear: 0 };
      const info = chapterInfo(s);
      const chapterContent =
        ctx.content && isObj(ctx.content.chapters) && isObj(ctx.content.chapters[String(ch)])
          ? ctx.content.chapters[String(ch)]
          : null;
      const text = chapterContent && typeof chapterContent.text === "string" ? chapterContent.text : "";
      return finish({
        state: s,
        event: {
          type: "chapter",
          chapter: ch,
          title: info.title,
          text: text,
          goals: info.goals
        }
      });
    }
    if (s.tick >= TICK_LIMIT) return finish(forceFinish(ctx, s));
    const decisionId = pendingDecisionId(s);
    if (decisionId) {
      return finish({ state: s, event: decisionPromptEvent(ctx.content, decisionId) });
    }
    const kind = dueMatch(s);
    if (kind) {
      if (kind === "final" && !hasFlag(s, FINAL_START_FLAG)) {
        const r = pumpStory(ctx, s);
        if (r.event) return finish(toEndingIfNeeded(ctx, r));
        return finish(startMatchInternal(ctx, r.state, kind));
      }
      return finish(startMatchInternal(ctx, s, kind));
    }
    const windowEnd = s.chapter * CHAPTER_SIZE - 1;
    const chapterStart = s.tick === (s.chapter - 1) * CHAPTER_SIZE;
    const shouldPump =
      chapterGoalsMet(s) ||
      s.tick === windowEnd ||
      chapterStart ||
      placeBeatAvailable(data, s) ||
      s.forceStory;
    if (shouldPump) {
      const r = pumpStory(ctx, s);
      if (r.event) {
        r.state.forceStory = false;
        return finish(toEndingIfNeeded(ctx, r));
      }
      return finish({ state: r.state, event: null });
    }
    return finish({ state: s, event: null });
  }

  /**
   * タイミングゲージの1周期（ミリ秒）を返す。
   *
   * @param {object} state ゲーム状態。
   * @param {string} kind 試合種別（現状は判定に使わない）。
   * @returns {number} 周期（ms）。解析サポート発動中は 1.1 倍。
   */
  function timingGaugePeriod(state, kind) {
    const base = RULES.GAUGE_PERIOD_MS;
    const match = state && isObj(state.match) ? state.match : null;
    const support = match && Array.isArray(match.support) ? match.support : [];
    if (support.indexOf("kurogane_analyze") !== -1) {
      return Math.round(base * GAUGE_ANALYZE_FACTOR);
    }
    return base;
  }

  return {
    RULES: RULES,
    createNewGame: createNewGame,
    slotLabel: slotLabel,
    dayLabel: dayLabel,
    getRelationship: getRelationship,
    moodOf: moodOf,
    serializeState: serializeState,
    deserializeState: deserializeState,
    resolveTick: resolveTick,
    pumpStory: pumpStory,
    needsMatch: needsMatch,
    performAction: performAction,
    chapterGoalsMet: chapterGoalsMet,
    chapterInfo: chapterInfo,
    startMatch: startMatch,
    chooseStrategy: chooseStrategy,
    submitTiming: submitTiming,
    finishMatch: finishMatch,
    chooseDecision: chooseDecision,
    parseCollection: parseCollection,
    isValidCollection: isValidCollection,
    mergeCollection: mergeCollection,
    serializeCollection: serializeCollection,
    getEndingInfo: getEndingInfo,
    epilogueFor: epilogueFor,
    timingGaugePeriod: timingGaugePeriod,
    advanceWorld: advanceWorld,
    resolveEnding: resolveEnding,
    getCharacterProfile: getCharacterProfile,
    getDiary: getDiary,
    getRumors: getRumors,
    parseMeta: parseMeta,
    mergeMeta: mergeMeta,
    serializeMeta: serializeMeta,
    parseSettings: parseSettings,
    serializeSettings: serializeSettings,
    galleryEntries: galleryEntries,
    getTopicLines: getTopicLines,
    endingReachable: endingReachable,
    buildIntentContexts: buildIntentContexts,
    setExternalIntents: setExternalIntents
  };
});

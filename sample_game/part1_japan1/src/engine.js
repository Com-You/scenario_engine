(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PART1_ENGINE = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STATE_VERSION = 2;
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
    GAUGE_PERIOD_MS: 1600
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
  const NPC_LOCATION_POOLS = Object.freeze({
    minato: Object.freeze(["部室", "アリーナ控室", "部室", "屋上"]),
    sena: Object.freeze(["部室", "商店街", "アリーナ控室", "部室"]),
    akagi: Object.freeze(["ゲーセン", "アリーナ控室", "屋上", "ゲーセン"]),
    kurogane_jr: Object.freeze(["ゲーセン", "屋上", "アリーナ控室", "ゲーセン"])
  });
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
    "ending"
  ]);

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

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

  function isObj(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isInt(value) {
    return typeof value === "number" && Number.isInteger(value);
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function fnv1a(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function hash(...parts) {
    const strings = [];
    for (const part of parts) strings.push(String(part));
    return fnv1a(strings.join("\u001f"));
  }

  function pairKey(a, b) {
    return [a, b].sort().join("|");
  }

  function feelingsKey(from, to, axis) {
    return from + "|" + to + "|" + axis;
  }

  function toInt(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  }

  function clampRelationship(value) {
    if (value < 0) return 0;
    if (value > 100) return 100;
    return value;
  }

  function formatDelta(n) {
    return (n >= 0 ? "+" : "") + String(n);
  }

  function characterMap(data) {
    const map = {};
    const list = data && Array.isArray(data.characters) ? data.characters : [];
    for (const c of list) {
      if (isObj(c) && typeof c.id === "string") map[c.id] = c;
    }
    return map;
  }

  function characterName(chars, id) {
    const c = chars[id];
    return c && typeof c.name === "string" ? c.name : String(id);
  }

  function charText(charDef, field) {
    if (!charDef || charDef[field] === undefined || charDef[field] === null) return "";
    return String(charDef[field]);
  }

  function charCatchphrase(charDef) {
    if (!charDef) return "";
    if (charDef.catchphrase) return String(charDef.catchphrase);
    return charDef.name ? String(charDef.name) : "";
  }

  function romanceInterestAllows(interest, targetGender) {
    if (interest === "none") return false;
    if (interest === "any") return true;
    if (Array.isArray(interest)) return interest.indexOf(targetGender) !== -1;
    return interest === targetGender;
  }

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

  function axesList(data) {
    return data && Array.isArray(data.axes) ? data.axes : [];
  }

  function axisKeySet(data) {
    const set = {};
    for (const ax of axesList(data)) {
      if (isObj(ax) && typeof ax.key === "string") set[ax.key] = true;
    }
    return set;
  }

  function syncLocations(data, state) {
    if (!isObj(state.locations)) state.locations = {};
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    const places = data && Array.isArray(data.places) ? data.places : [];
    for (const ch of chars) {
      if (!isObj(ch) || typeof ch.id !== "string") continue;
      if (ch.id === state.playerId) continue;
      if (!hasOwn(NPC_LOCATION_POOLS, ch.id)) {
        if (state.locations[ch.id] === undefined) state.locations[ch.id] = places[0] || "";
        continue;
      }
      const pool = NPC_LOCATION_POOLS[ch.id];
      const idx = hash(state.seed, state.tick, ch.id, "loc") % pool.length;
      state.locations[ch.id] = pool[idx];
    }
    return state;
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

  /**
   * ニューゲームの初期状態（version 2）を生成する。
   *
   * @param {object} data PART1_GAME_DATA 形式のゲームデータ。
   * @param {object} [content] PART1_GAME_CONTENT 形式のコンテンツ（初期化では未使用）。
   * @param {number} [seed=1] 決定性用シード。
   * @returns {object} 初期 state。
   */
  function createNewGame(data, content, seed = 1) {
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
      ending: null
    };
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      state.locations[c.id] = startPlace;
    }
    syncLocations(data, state);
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

  function validateEndingShape(raw) {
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

  function validateStateV2(data, raw) {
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

    if (!isFiniteNumber(raw.seed)) return null;
    if (!isInt(raw.tick) || raw.tick < 0 || raw.tick > TICK_LIMIT) return null;
    if (typeof raw.playerId !== "string" || charSet[raw.playerId] !== true) return null;
    if (dataPlayerId !== null && raw.playerId !== dataPlayerId) return null;
    if (!isInt(raw.chapter) || raw.chapter < 0 || raw.chapter > RULES.CHAPTER_COUNT) {
      return null;
    }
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
      if (!Array.isArray(list) || list.length > 100) return null;
      for (const flag of list) {
        if (typeof flag !== "string" || flag.length === 0 || flag.length > 200) return null;
      }
    }

    if (!isObj(raw.pairHistory)) return null;
    if (Object.keys(raw.pairHistory).length > PAIR_HISTORY_MAX_KEYS) return null;
    for (const key of Object.keys(raw.pairHistory)) {
      if (!validatePairKey(key, charSet)) return null;
      const entries = raw.pairHistory[key];
      if (!Array.isArray(entries) || entries.length > 500) return null;
      for (const entry of entries) {
        if (!isObj(entry)) return null;
        if (!isInt(entry.tick) || entry.tick < 0) return null;
        if (typeof entry.place !== "string" || placeSet[entry.place] !== true) return null;
        if (typeof entry.summary !== "string" || entry.summary.length > 500) return null;
      }
    }

    if (!isObj(raw.sceneLastUsed)) return null;
    if (Object.keys(raw.sceneLastUsed).length > SCENE_LAST_USED_MAX_KEYS) return null;
    for (const key of Object.keys(raw.sceneLastUsed)) {
      const parts = key.split("|");
      if (parts.length !== 3) return null;
      if (charSet[parts[0]] !== true || charSet[parts[1]] !== true) return null;
      if (parts[0] === parts[1]) return null;
      if (typeof parts[2] !== "string" || parts[2].length === 0 || parts[2].length > 200) return null;
      const value = raw.sceneLastUsed[key];
      if (!isInt(value) || value < 0) return null;
    }

    const story = raw.story;
    if (!isObj(story)) return null;
    for (const key of ["flags", "used", "lastFired", "finished"]) {
      if (!hasOwn(story, key)) return null;
    }
    if (!isBoundedStringArray(story.flags, 500, 200)) return null;
    if (!isBoundedStringArray(story.used, 500, 200)) return null;
    if (!isObj(story.lastFired)) return null;
    if (Object.keys(story.lastFired).length > STORY_LAST_FIRED_MAX_KEYS) return null;
    for (const key of Object.keys(story.lastFired)) {
      if (key.length === 0 || key.length > 200) return null;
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

    if (raw.ending !== null && !validateEndingShape(raw.ending)) return null;

    try {
      return clone(raw);
    } catch (err) {
      return null;
    }
  }

  /**
   * シリアライズ済みの状態（JSON 文字列またはオブジェクト）を検証して復元する。
   *
   * @param {object} data ゲームデータ。
   * @param {string|object} raw JSON 文字列または state オブジェクト。
   * @returns {{ok: boolean, state?: object}} 検証成功時は deep clone の state を返す。
   */
  function deserializeState(data, raw) {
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
      const state = validateStateV2(data, parsed);
      if (!state) return { ok: false };
      return { ok: true, state: state };
    } catch (err) {
      return { ok: false };
    }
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

  function evaluateStoryConditions(data, state, beat) {
    const when = beat.when === undefined || beat.when === null ? {} : beat.when;
    if (!isObj(when)) return false;
    const participants = Array.isArray(beat.participants)
      ? beat.participants.filter((p) => typeof p === "string")
      : [];
    const flagList = Array.isArray(state.story && state.story.flags) ? state.story.flags : [];
    const flagSet = {};
    for (const f of flagList) flagSet[f] = true;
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
          if (flagSet[f] !== true) return false;
        }
      } else if (key === "flags_any") {
        if (!Array.isArray(value)) return false;
        let hit = false;
        for (const f of value) {
          if (flagSet[f] === true) {
            hit = true;
            break;
          }
        }
        if (!hit) return false;
      } else if (key === "forbids") {
        if (!Array.isArray(value)) return false;
        for (const f of value) {
          if (flagSet[f] === true) return false;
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
   * @param {object} data ゲームデータ。
   * @param {object} state 現在のゲーム状態（変更しない）。
   * @param {object} [content] ゲームコンテンツ（エンディング称号の導出に使う）。
   * @returns {{state: object, event: (object|null)}} 新しい状態と発火イベント。
   */
  function pumpStory(data, state, content) {
    const next = clone(state);
    if (!isObj(next.story)) {
      next.story = { flags: [], used: [], lastFired: {}, finished: false };
    }
    if (!isObj(next.locations)) next.locations = {};
    syncLocations(data, next);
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
    if (beat.kind === "ending") next.story.finished = true;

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
    syncLocations(data, next);
    pushLog(next, fireTick, "story", title + ": " + beat.id);
    if (beat.kind === "ending") {
      next.ending = buildEnding(data, content, next, beat.id);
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
    if (!state || state.ending || state.match) return null;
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

  function startMatchInternal(data, content, state, kind) {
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
   * @param {object} data ゲームデータ。
   * @param {object} content ゲームコンテンツ。
   * @param {object} state ゲーム状態。
   * @param {string} kind "region" | "semi" | "final"。
   * @returns {{state: object, ok: boolean, event: (object|null), error: (string|undefined)}} 開始結果。
   */
  function startMatch(data, content, state, kind) {
    const expected = needsMatch(state);
    if (!expected || expected !== kind) {
      return {
        state: clone(state),
        ok: false,
        event: null,
        error: "試合を開始できない状況です: " + String(kind)
      };
    }
    const result = startMatchInternal(data, content, state, kind);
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
   * @param {object} data ゲームデータ（現状は未使用）。
   * @param {object} state ゲーム状態。
   * @param {number} precision タイミング精度（0〜100 の有限数）。
   * @returns {{state: object, ok: boolean, roundEvent: (object|null), error: (string|undefined)}} ラウンド結果。
   */
  function submitTiming(data, state, precision) {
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
   * @param {object} data ゲームデータ。
   * @param {object} content ゲームコンテンツ。
   * @param {object} state ゲーム状態（全ラウンド記録済み・変更しない）。
   * @returns {{state: object, event: (object|null), result: (object|null)}} 更新後状態・結果イベント・内訳。
   */
  function finishMatch(data, content, state) {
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
    syncLocations(data, base);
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

  function relationCard(data, state) {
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
    if (candidates.length === 0) return "epi_none";
    if (!anyChanged || maxScore < NONE_CARD_MAX_SCORE) return "epi_none";
    candidates.sort((x, y) => {
      if (x.score !== y.score) return y.score - x.score;
      if (x.trust !== y.trust) return y.trust - x.trust;
      return x.order - y.order;
    });
    const winner = candidates[0].id;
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

  function buildEnding(data, content, state, beatId) {
    const clear = hasFlag(state, "勝利")
      ? true
      : hasFlag(state, "敗北")
        ? false
        : /win/i.test(String(beatId));
    const cardId = relationCard(data, state);
    const titles = content && isObj(content.titles) ? content.titles : {};
    const outcomeTitle =
      typeof titles[clear ? "win" : "lose"] === "string" ? titles[clear ? "win" : "lose"] : "";
    const relationMap = isObj(titles.relation) ? titles.relation : {};
    const relationTitle = typeof relationMap[cardId] === "string" ? relationMap[cardId] : "";
    return {
      clear: clear,
      outcomeTitle: outcomeTitle,
      relationTitle: relationTitle,
      cardId: cardId,
      beatId: beatId === undefined ? null : beatId
    };
  }

  function epilogueSummary(content, cardId) {
    const epilogues = content && isObj(content.epilogues) ? content.epilogues : {};
    const epi = isObj(epilogues[cardId]) ? epilogues[cardId] : null;
    const text = epi && typeof epi.text === "string" ? epi.text : "";
    const normalized = text.replace(/\s+/g, " ").trim();
    if (normalized.length <= 60) return normalized;
    return normalized.slice(0, 60) + "…";
  }

  function endingEventFromState(data, content, state) {
    const ending = state && isObj(state.ending) ? state.ending : null;
    if (!ending) return null;
    const titles = content && isObj(content.titles) ? content.titles : {};
    const fallbackOutcome =
      typeof titles[ending.clear ? "win" : "lose"] === "string"
        ? titles[ending.clear ? "win" : "lose"]
        : "";
    const outcome =
      typeof ending.outcomeTitle === "string" && ending.outcomeTitle.length > 0
        ? ending.outcomeTitle
        : fallbackOutcome;
    const relationMap = isObj(titles.relation) ? titles.relation : {};
    const fallbackRelation =
      typeof relationMap[ending.cardId] === "string" ? relationMap[ending.cardId] : "";
    const relation =
      typeof ending.relationTitle === "string" && ending.relationTitle.length > 0
        ? ending.relationTitle
        : fallbackRelation;
    const title = relation.length > 0 ? outcome + "・" + relation : outcome;
    return {
      type: "ending",
      clear: ending.clear === true,
      rank: outcome,
      tagline: epilogueSummary(content, ending.cardId),
      card: ending.cardId,
      title: title
    };
  }

  function toEndingIfNeeded(data, content, result) {
    if (result && result.event && result.event.kind === "ending") {
      const event = endingEventFromState(data, content, result.state);
      if (event && result.event.lines !== undefined) event.lines = result.event.lines;
      return { state: result.state, event: event };
    }
    return result;
  }

  /**
   * エンディング表示用の情報を返す（終了判定は state.ending を正とする）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} content ゲームコンテンツ。
   * @param {object} state ゲーム状態。
   * @param {object} [collection] コレクション（表示要約の参照用）。
   * @returns {{ended: boolean, clear: (boolean|null), rank: string, tagline: string, card: (string|null), title: string}} 表示情報。
   */
  function getEndingInfo(data, content, state, collection) {
    if (!state || !isObj(state.ending)) {
      return { ended: false, clear: null, rank: "", tagline: "", card: null, title: "" };
    }
    const event = endingEventFromState(data, content, state);
    return {
      ended: true,
      clear: event.clear,
      rank: event.rank,
      tagline: event.tagline,
      card: event.card,
      title: event.title
    };
  }

  /**
   * エンディングの後日談カードを返す（2周目は既収集カードに隠し台詞を1行追加）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} content ゲームコンテンツ。
   * @param {object} state ゲーム状態。
   * @param {object} [collection] コレクション。
   * @returns {(object|null)} {id, title, text}。未終了なら null。
   */
  function epilogueFor(data, content, state, collection) {
    if (!state || !isObj(state.ending)) return null;
    const cardId = state.ending.cardId;
    const epilogues = content && isObj(content.epilogues) ? content.epilogues : {};
    const epi = isObj(epilogues[cardId]) ? epilogues[cardId] : {};
    const already =
      collection && Array.isArray(collection.cards) && collection.cards.indexOf(cardId) !== -1;
    let text = typeof epi.text === "string" ? epi.text : "";
    if (already && typeof epi.hidden === "string" && epi.hidden.length > 0) {
      text = text.length > 0 ? text + "\n" + epi.hidden : epi.hidden;
    }
    return {
      id: cardId,
      title: typeof epi.title === "string" ? epi.title : "",
      text: text
    };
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

  function decisionError(state, message) {
    return { state: isObj(state) ? clone(state) : state, event: null, ok: false, error: message };
  }

  /**
   * 決断を1回だけ選び、効果を適用する（時点の提示は UI 契約）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} content ゲームコンテンツ。
   * @param {object} state ゲーム状態。
   * @param {string} decisionId "semi" | "yuki" | "final"。
   * @param {string} optionId 選択肢 ID。
   * @returns {{state: object, event: (object|null), ok: boolean, error: (string|undefined)}} 選択結果。
   */
  function chooseDecision(data, content, state, decisionId, optionId) {
    if (!state || state.ending) return decisionError(state, "ゲームは終了しています");
    if (!hasOwn(DECISION_OPTIONS, decisionId)) {
      return decisionError(state, "未知の決断です: " + String(decisionId));
    }
    if (DECISION_OPTIONS[decisionId].indexOf(optionId) === -1) {
      return decisionError(state, "未知の選択肢です: " + String(optionId));
    }
    if (isObj(state.decisions) && state.decisions[decisionId] !== null && state.decisions[decisionId] !== undefined) {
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

    const flagSet = collectFlags(state, pKey);
    const reqAll = Array.isArray(scene.requiresAll) ? scene.requiresAll : [];
    for (const f of reqAll) {
      if (flagSet[f] !== true) return false;
    }
    const reqAny = Array.isArray(scene.requiresAny) ? scene.requiresAny : [];
    if (reqAny.length > 0) {
      let hit = false;
      for (const f of reqAny) {
        if (flagSet[f] === true) {
          hit = true;
          break;
        }
      }
      if (!hit) return false;
    }
    const forbids = Array.isArray(scene.forbids) ? scene.forbids : [];
    for (const f of forbids) {
      if (flagSet[f] === true) return false;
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

  function collectTalkCandidates(data, state, place, timeText, playerId) {
    const chars = characterMap(data);
    const charList = data && Array.isArray(data.characters) ? data.characters : [];
    const others = [];
    for (const c of charList) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      if (c.id === playerId) continue;
      if (state.locations && state.locations[c.id] === place) others.push(c.id);
    }
    others.sort();
    const scenes = data && Array.isArray(data.scenes) ? data.scenes : [];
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

  function buildSceneLines(data, state, scene, aId, bId, cId, pKey, place, tick) {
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
      const text = applySceneTokens(rawText, aChar, bChar, cChar, place, pastEvent);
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
   * @param {object} data ゲームデータ。
   * @param {object} content ゲームコンテンツ。
   * @param {object} state 現在のゲーム状態（変更しない）。
   * @param {{type: string, menu?: string, place?: string, precision?: number}} action 実行する行動。
   * @returns {{state: object, ok: boolean, event?: object, error?: string}} 実行結果。
   */
  function performAction(data, content, state, action) {
    if (!isObj(action)) return actionError(state, "action オブジェクトが不正です");
    if (state && state.ending) return actionError(state, "ゲームは終了しています");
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
    syncLocations(data, next);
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
      syncLocations(data, next);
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
      syncLocations(data, next);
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
      syncLocations(data, next);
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
      syncLocations(data, next);
      pushLog(next, tick, "action", text);
      return { state: next, ok: true, event: event };
    }

    const requestedPlace = placeInput;
    const previousPlace = next.locations[playerId];
    next.locations[playerId] = requestedPlace;
    const timeText = slotLabel(data, next);
    const candidates = collectTalkCandidates(data, next, requestedPlace, timeText, playerId);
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
    const lines = buildSceneLines(data, next, scene, aId, bId, cId, pKey, requestedPlace, tick);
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
    const sceneLabel = typeof scene.label === "string" && scene.label.length > 0 ? scene.label : scene.id;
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
    syncLocations(data, next);
    pushLog(next, tick, "fieldTalk", summary);
    return { state: next, ok: true, event: event };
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

  function forceFinish(data, content, state) {
    const s = clone(state);
    s.tick = TICK_LIMIT;
    syncLocations(data, s);
    if (!isObj(s.bracket)) {
      s.bracket = { region: "pending", semi: "pending", final: "pending" };
    }
    if (s.bracket.final === "pending") {
      return startMatchInternal(data, content, s, "final");
    }
    const used = isObj(s.story) && Array.isArray(s.story.used) ? s.story.used : [];
    if (s.bracket.final === "won") {
      ensureFlag(s, FINAL_WIN_FLAG);
      if (used.indexOf("p1_10_victory") === -1) ensureFlag(s, FINAL_START_FLAG);
    } else if (used.indexOf("p1_11_defeat") === -1) {
      ensureFlag(s, FINAL_START_FLAG);
    }
    const r = pumpStory(data, s, content);
    r.state.tick = TICK_LIMIT;
    if (r.event) return toEndingIfNeeded(data, content, r);
    const cardId = relationCard(data, r.state);
    const titles = content && isObj(content.titles) ? content.titles : {};
    const outcomeTitle = typeof titles.lose === "string" ? titles.lose : "";
    const relationMap = isObj(titles.relation) ? titles.relation : {};
    const relationTitle = typeof relationMap[cardId] === "string" ? relationMap[cardId] : "";
    r.state.ending = {
      clear: false,
      outcomeTitle: outcomeTitle,
      relationTitle: relationTitle,
      cardId: cardId,
      beatId: null
    };
    return { state: r.state, event: endingEventFromState(data, content, r.state) };
  }

  /**
   * 1 tick 分を解決する（試合予定→ストーリー→自由行動待ち）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} content ゲームコンテンツ。
   * @param {object} state ゲーム状態（変更しない）。
   * @returns {{state: object, event: (object|null)}} 新しい状態とイベント（無ければ自由行動待ち）。
   */
  function resolveTick(data, content, state) {
    const s = clone(state);
    syncLocations(data, s);
    if (s.ending) return { state: s, event: null };
    if (s.match) return { state: s, event: null };
    if (isObj(s.bracket) && s.bracket.final !== "pending") {
      let cur = s;
      while (cur.tick < TICK_LIMIT) {
        const finalStory = pumpStory(data, cur, content);
        if (finalStory.event) {
          finalStory.state.forceStory = false;
          return toEndingIfNeeded(data, content, finalStory);
        }
        cur = finalStory.state;
        cur.tick = Math.min(TICK_LIMIT, cur.tick + 1);
        syncLocations(data, cur);
      }
      return forceFinish(data, content, cur);
    }
    const ch = chapterForTick(s.tick);
    if (ch !== s.chapter) {
      s.chapter = ch;
      s.chapterGoals = { talk: 0, practice: 0, gear: 0 };
      const info = chapterInfo(s);
      const chapterContent =
        content && isObj(content.chapters) && isObj(content.chapters[String(ch)])
          ? content.chapters[String(ch)]
          : null;
      const text = chapterContent && typeof chapterContent.text === "string" ? chapterContent.text : "";
      return {
        state: s,
        event: {
          type: "chapter",
          chapter: ch,
          title: info.title,
          text: text,
          goals: info.goals
        }
      };
    }
    if (s.tick >= TICK_LIMIT) return forceFinish(data, content, s);
    const decisionId = pendingDecisionId(s);
    if (decisionId) {
      return { state: s, event: decisionPromptEvent(content, decisionId) };
    }
    const kind = dueMatch(s);
    if (kind) {
      if (kind === "final" && !hasFlag(s, FINAL_START_FLAG)) {
        const r = pumpStory(data, s, content);
        if (r.event) return toEndingIfNeeded(data, content, r);
        return startMatchInternal(data, content, r.state, kind);
      }
      return startMatchInternal(data, content, s, kind);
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
      const r = pumpStory(data, s, content);
      if (r.event) {
        r.state.forceStory = false;
        return toEndingIfNeeded(data, content, r);
      }
      return { state: r.state, event: null };
    }
    return { state: s, event: null };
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
    timingGaugePeriod: timingGaugePeriod
  };
});

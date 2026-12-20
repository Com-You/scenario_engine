(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PART1_ENGINE = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STATE_VERSION = 1;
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
    FINAL_THRESHOLD: 60,
    FRESH_WINDOW: 4,
    LOG_MAX: 50,
    LAST_EFFECTS_MAX: 20,
  });
  const FINAL_BATTLE_MIN_TICK = 18;
  const FINAL_BATTLE_TICK = 20;
  const FINAL_START_FLAG = "決勝戦開始";
  const FINAL_WIN_FLAG = "決勝勝利";
  const KIND_ORDER = { ending: 0, special: 1, fixed: 2 };
  const NPC_LOCATION_POOLS = {
    minato: ["部室", "アリーナ控室", "部室", "屋上"],
    sena: ["部室", "商店街", "アリーナ控室", "部室"],
    akagi: ["ゲーセン", "アリーナ控室", "屋上", "ゲーセン"],
    kurogane_jr: ["ゲーセン", "屋上", "アリーナ控室", "ゲーセン"]
  };
  const ACTION_TITLES = {
    practice: "練習",
    rest: "休憩",
    gear: "機体整備",
    work: "バイト",
    talk: "交流"
  };
  const C_TOKEN_PATTERN = /\{c(?:_first|_honorific|_catch)?\}/;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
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

  function applyEffect(data, state, fromId, toId, axis, rawDelta, records) {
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
   * ニューゲームの初期状態を生成する。
   *
   * @param {object} data PART1_GAME_DATA 形式のゲームデータ。
   * @param {number} [seed=1] 決定性用シード。
   * @returns {object} 初期 state（version 1）。
   */
  function createNewGame(data, seed = 1) {
    const initialSeed = seed === undefined ? 1 : seed;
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
      locations: {},
      feelings: {},
      pairFlags: {},
      pairHistory: {},
      sceneLastUsed: {},
      story: { flags: initialFlags, used: [], lastFired: {}, finished: false },
      stats: { skill: 20, stamina: 80, funds: 2000, gearLv: 0 },
      finalDone: false,
      lastEffects: [],
      log: []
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

  /**
   * 決勝戦を実行できる状態かを返す。
   *
   * @param {object} state ゲーム状態。
   * @returns {boolean} 決勝戦実行可能なら true。
   */
  function needsFinalBattle(state) {
    if (!state || !state.story) return false;
    if (state.story.finished || state.finalDone) return false;
    if (!(state.tick >= FINAL_BATTLE_MIN_TICK)) return false;
    const flags = Array.isArray(state.story.flags) ? state.story.flags : [];
    return flags.indexOf(FINAL_START_FLAG) !== -1;
  }

  /**
   * 状態を JSON 文字列へシリアライズする。
   *
   * @param {object} state ゲーム状態。
   * @returns {string} JSON 文字列。
   */
  function serializeState(state) {
    return JSON.stringify(state);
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

  function recordParticipantsHistory(state, participants, tick, place, summary) {
    const ids = [];
    for (const p of participants) {
      if (typeof p === "string" && ids.indexOf(p) === -1) ids.push(p);
    }
    if (!isObj(state.pairHistory)) state.pairHistory = {};
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const key = pairKey(ids[i], ids[j]);
        if (!Array.isArray(state.pairHistory[key])) state.pairHistory[key] = [];
        state.pairHistory[key].push({ tick: tick, place: place, summary: summary });
      }
    }
  }

  /**
   * ストーリーを1件だけ進める（発火可能な Beat があれば発火し tick を1進める）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state 現在のゲーム状態（変更しない）。
   * @returns {{state: object, event: (object|null)}} 新しい状態と発火イベント。
   */
  function pumpStory(data, state) {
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
    recordParticipantsHistory(next, participants, fireTick, place, beat.id + "（" + names + "）");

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
    next.tick = fireTick + 1;
    pushLog(next, fireTick, "story", title + ": " + beat.id);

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
    return { state: clone(state), ok: false, error: message };
  }

  /**
   * 日常行動を実行する（practice / rest / gear / work / talk）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state 現在のゲーム状態（変更しない）。
   * @param {{type: string, place?: string, precision?: number}} action 実行する行動。
   * @returns {{state: object, ok: boolean, event?: object, error?: string}} 実行結果。
   */
  function performAction(data, state, action) {
    if (!isObj(action)) return actionError(state, "action オブジェクトが不正です");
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
    if (type === "talk") {
      const places = data && Array.isArray(data.places) ? data.places : [];
      if (typeof action.place !== "string" || places.indexOf(action.place) === -1) {
        return actionError(state, "場所が不正です: " + String(action.place));
      }
    }

    const next = clone(state);
    if (!isObj(next.locations)) next.locations = {};
    if (!isObj(next.stats)) next.stats = { skill: 20, stamina: 80, funds: 2000, gearLv: 0 };
    syncLocations(data, next);
    const playerId = next.playerId;
    const tick = next.tick;
    const place = next.locations[playerId];

    if (type === "practice") {
      const oldSkill = next.stats.skill;
      const oldStamina = next.stats.stamina;
      const gain =
        oldStamina < RULES.PRACTICE_LOW_STAMINA ? RULES.PRACTICE_GAIN_LOW : RULES.PRACTICE_GAIN;
      const newSkill = Math.min(RULES.STAT_MAX, oldSkill + gain);
      const newStamina = Math.max(0, oldStamina - RULES.PRACTICE_STAMINA_COST);
      next.stats.skill = newSkill;
      next.stats.stamina = newStamina;
      const statChanges = { skill: newSkill - oldSkill, stamina: newStamina - oldStamina };
      const text =
        "練習した。実力 " +
        formatDelta(statChanges.skill) +
        "、体力 " +
        formatDelta(statChanges.stamina) +
        "。";
      const event = {
        type: "action",
        actionType: "practice",
        title: ACTION_TITLES.practice,
        lines: [{ speaker: "narrator", text: text }],
        effects: [],
        statChanges: statChanges,
        place: place,
        tick: tick
      };
      next.tick = tick + 1;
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
      next.tick = tick + 1;
      pushLog(next, tick, "action", text);
      return { state: next, ok: true, event: event };
    }

    if (type === "gear") {
      const oldFunds = next.stats.funds;
      const oldGear = next.stats.gearLv;
      next.stats.funds = oldFunds - RULES.GEAR_COST;
      next.stats.gearLv = oldGear + 1;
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
      next.tick = tick + 1;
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
      next.tick = tick + 1;
      pushLog(next, tick, "action", text);
      return { state: next, ok: true, event: event };
    }

    const requestedPlace = action.place;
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
      const event = {
        type: "action",
        actionType: "talk",
        title: ACTION_TITLES.talk,
        lines: [{ speaker: "narrator", text: text }],
        effects: [],
        statChanges: {},
        place: requestedPlace,
        tick: tick,
        sceneId: null
      };
      next.tick = tick + 1;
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
    if (typeof scene.setsFlag === "string" && scene.setsFlag.length > 0) {
      if (!isObj(next.pairFlags)) next.pairFlags = {};
      if (!Array.isArray(next.pairFlags[pKey])) next.pairFlags[pKey] = [];
      if (next.pairFlags[pKey].indexOf(scene.setsFlag) === -1) {
        next.pairFlags[pKey].push(scene.setsFlag);
      }
    }
    const chars = characterMap(data);
    const participants = [aId, bId];
    if (cId) participants.push(cId);
    const names = participants.map((id) => characterName(chars, id)).join("と");
    const sceneLabel = typeof scene.label === "string" && scene.label.length > 0 ? scene.label : scene.id;
    const summary = requestedPlace + "で" + names + "が話した（" + sceneLabel + "）";
    recordParticipantsHistory(next, participants, tick, requestedPlace, summary);
    if (!isObj(next.sceneLastUsed)) next.sceneLastUsed = {};
    next.sceneLastUsed[pKey + "|" + scene.id] = tick;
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
    next.tick = tick + 1;
    pushLog(next, tick, "fieldTalk", summary);
    return { state: next, ok: true, event: event };
  }

  function validateTimingScores(timingScores) {
    if (!Array.isArray(timingScores)) {
      throw new TypeError("timingScores は長さ3の配列で指定してください");
    }
    if (timingScores.length !== 3) {
      throw new RangeError("timingScores は長さ3の配列で指定してください");
    }
    for (let i = 0; i < timingScores.length; i += 1) {
      const value = timingScores[i];
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError("timingScores の要素は有限数で指定してください");
      }
      if (value < 0 || value > 100) {
        throw new RangeError("timingScores の要素は 0〜100 で指定してください");
      }
    }
  }

  /**
   * 決勝戦の勝敗と数値を計算する（状態は変更しない）。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state ゲーム状態。
   * @param {number[]} timingScores タイミング精度3回分（各 0〜100 の有限数）。
   * @returns {{power: number, threshold: number, won: boolean, avgTiming: number, avgBond: number}} 計算結果。
   */
  function finalBattleResult(data, state, timingScores) {
    validateTimingScores(timingScores);
    const avgTiming = (timingScores[0] + timingScores[1] + timingScores[2]) / 3;
    const playerId = state.playerId;
    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    let bondSum = 0;
    let bondCount = 0;
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string" || c.id === playerId) continue;
      const affinity = getRelationship(state, playerId, c.id, "affinity");
      const trust = getRelationship(state, playerId, c.id, "trust");
      bondSum += (affinity + trust) / 2;
      bondCount += 1;
    }
    const avgBond = bondCount > 0 ? bondSum / bondCount : 0;
    const stats = isObj(state.stats) ? state.stats : {};
    const skill = isFiniteNumber(stats.skill) ? stats.skill : 0;
    const stamina = isFiniteNumber(stats.stamina) ? stats.stamina : 0;
    const gearLv = isFiniteNumber(stats.gearLv) ? stats.gearLv : 0;
    const power = Math.round(
      skill * 0.5 +
        avgTiming * 0.3 +
        gearLv * 4 +
        avgBond * 0.2 +
        (stamina >= 20 ? 5 : -5)
    );
    const threshold = RULES.FINAL_THRESHOLD;
    return {
      power: power,
      threshold: threshold,
      won: power >= threshold,
      avgTiming: avgTiming,
      avgBond: avgBond
    };
  }

  /**
   * 決勝戦の結果を状態へ反映する。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state 現在のゲーム状態（変更しない）。
   * @param {number[]} timingScores タイミング精度3回分（各 0〜100 の有限数）。
   * @returns {{state: object, event: object, result: object}} 更新後状態・イベント・計算結果。
   */
  function applyFinalBattle(data, state, timingScores) {
    const result = finalBattleResult(data, state, timingScores);
    const next = clone(state);
    if (!isObj(next.story)) {
      next.story = { flags: [], used: [], lastFired: {}, finished: false };
    }
    const eventTick = next.tick;
    const place = next.locations ? next.locations[next.playerId] : undefined;
    next.finalDone = true;
    next.tick = Math.max(eventTick, FINAL_BATTLE_TICK);
    if (result.won) {
      const flags = Array.isArray(next.story.flags) ? next.story.flags.slice() : [];
      if (flags.indexOf(FINAL_WIN_FLAG) === -1) flags.push(FINAL_WIN_FLAG);
      next.story.flags = flags;
    }
    const name = characterName(characterMap(data), next.playerId);
    const text = result.won
      ? "日本一決定戦、勝利！ " + name + "が日本一の頂点に立った！"
      : "日本一決定戦、敗北……。" + name + "は頂点にあと一歩届かなかった。";
    const event = {
      type: "finalBattle",
      actionType: "final",
      title: "日本一決定戦",
      lines: [{ speaker: "narrator", text: text }],
      effects: [],
      statChanges: {},
      place: place,
      tick: eventTick,
      result: {
        power: result.power,
        threshold: result.threshold,
        won: result.won,
        avgTiming: result.avgTiming,
        avgBond: result.avgBond
      }
    };
    pushLog(next, eventTick, "finalBattle", text);
    return { state: next, event: event, result: result };
  }

  /**
   * 現在状態のエンディング情報を返す。
   *
   * @param {object} data ゲームデータ。
   * @param {object} state ゲーム状態。
   * @returns {{ended: boolean, clear: (boolean|null), beatId: (string|null), rank: string, tagline: string}} エンディング表示用情報。
   */
  function getEndingInfo(data, state) {
    const story = state && isObj(state.story) ? state.story : {};
    const ended = story.finished === true;
    const used = Array.isArray(story.used) ? story.used : [];
    const beats =
      data && data.story && Array.isArray(data.story.beats) ? data.story.beats : [];
    let beatId = null;
    for (const beat of beats) {
      if (isObj(beat) && beat.kind === "ending" && used.indexOf(beat.id) !== -1) {
        beatId = beat.id;
        break;
      }
    }
    if (beatId === null) {
      if (used.indexOf("p1_13_ending_win") !== -1) beatId = "p1_13_ending_win";
      else if (used.indexOf("p1_14_ending_lose") !== -1) beatId = "p1_14_ending_lose";
    }
    let isWin = false;
    let isLose = false;
    if (beatId === "p1_13_ending_win") isWin = true;
    else if (beatId === "p1_14_ending_lose") isLose = true;
    else if (beatId !== null) {
      if (/win/i.test(beatId)) isWin = true;
      else if (/lose/i.test(beatId)) isLose = true;
    }
    let clear = null;
    let rank = "";
    let tagline = "";
    if (isWin) {
      clear = true;
      rank = "日本一の新人";
      tagline = "弱小チームの新人が日本一に輝いた！";
    } else if (isLose) {
      clear = false;
      rank = "あと一歩";
      tagline = "決勝の扉は目前で閉じた。次はきっと掴める。";
    }
    return {
      ended: ended,
      clear: clear,
      beatId: beatId,
      rank: rank,
      tagline: tagline
    };
  }

  function isStrArray(value) {
    if (!Array.isArray(value)) return false;
    for (const item of value) {
      if (typeof item !== "string") return false;
    }
    return true;
  }

  function isNonEmptyStrArray(value) {
    if (!Array.isArray(value)) return false;
    for (const item of value) {
      if (typeof item !== "string" || item.length === 0) return false;
    }
    return true;
  }

  function validateAndCloneState(data, rawState) {
    if (!isObj(rawState)) return null;
    if (rawState.version !== STATE_VERSION) return null;
    const requiredKeys = [
      "version",
      "seed",
      "tick",
      "playerId",
      "locations",
      "feelings",
      "pairFlags",
      "pairHistory",
      "sceneLastUsed",
      "story",
      "stats",
      "finalDone",
      "lastEffects",
      "log"
    ];
    for (const key of requiredKeys) {
      if (!hasOwn(rawState, key)) return null;
    }

    const chars = data && Array.isArray(data.characters) ? data.characters : [];
    const charSet = {};
    const playerCharIds = [];
    for (const c of chars) {
      if (!isObj(c) || typeof c.id !== "string") continue;
      charSet[c.id] = true;
      if (c.isPlayer) playerCharIds.push(c.id);
    }
    const charIds = Object.keys(charSet);
    const placeSet = {};
    const places = data && Array.isArray(data.places) ? data.places : [];
    for (const p of places) {
      if (typeof p === "string") placeSet[p] = true;
    }
    const axisSet = {};
    for (const ax of axesList(data)) {
      if (isObj(ax) && typeof ax.key === "string") axisSet[ax.key] = true;
    }

    if (!isFiniteNumber(rawState.seed)) return null;
    if (!(isInt(rawState.tick) && rawState.tick >= 0)) return null;
    if (typeof rawState.playerId !== "string" || charSet[rawState.playerId] !== true) return null;
    if (playerCharIds.length > 0 && playerCharIds.indexOf(rawState.playerId) === -1) return null;

    const locations = rawState.locations;
    if (!isObj(locations)) return null;
    if (Object.keys(locations).length !== charIds.length) return null;
    for (const id of charIds) {
      if (!hasOwn(locations, id)) return null;
      if (typeof locations[id] !== "string" || placeSet[locations[id]] !== true) return null;
    }

    const feelings = rawState.feelings;
    if (!isObj(feelings)) return null;
    for (const key of Object.keys(feelings)) {
      const parts = key.split("|");
      if (parts.length !== 3) return null;
      if (charSet[parts[0]] !== true || charSet[parts[1]] !== true) return null;
      if (parts[0] === parts[1]) return null;
      if (axisSet[parts[2]] !== true) return null;
      const value = feelings[key];
      if (!(isInt(value) && value >= 0 && value <= 100)) return null;
    }

    const pairFlags = rawState.pairFlags;
    if (!isObj(pairFlags)) return null;
    for (const key of Object.keys(pairFlags)) {
      const parts = key.split("|");
      if (parts.length !== 2) return null;
      if (charSet[parts[0]] !== true || charSet[parts[1]] !== true) return null;
      if (parts[0] === parts[1]) return null;
      if (!isStrArray(pairFlags[key])) return null;
    }

    const pairHistory = rawState.pairHistory;
    if (!isObj(pairHistory)) return null;
    for (const key of Object.keys(pairHistory)) {
      const parts = key.split("|");
      if (parts.length !== 2) return null;
      if (charSet[parts[0]] !== true || charSet[parts[1]] !== true) return null;
      if (parts[0] === parts[1]) return null;
      const entries = pairHistory[key];
      if (!Array.isArray(entries)) return null;
      for (const entry of entries) {
        if (!isObj(entry)) return null;
        if (!(isInt(entry.tick) && entry.tick >= 0)) return null;
        if (typeof entry.place !== "string" || placeSet[entry.place] !== true) return null;
        if (typeof entry.summary !== "string") return null;
      }
    }

    const sceneLastUsed = rawState.sceneLastUsed;
    if (!isObj(sceneLastUsed)) return null;
    for (const key of Object.keys(sceneLastUsed)) {
      const parts = key.split("|");
      if (parts.length !== 3) return null;
      if (charSet[parts[0]] !== true || charSet[parts[1]] !== true) return null;
      if (parts[0] === parts[1]) return null;
      if (parts[2].length === 0) return null;
      const value = sceneLastUsed[key];
      if (!(isInt(value) && value >= 0)) return null;
    }

    const story = rawState.story;
    if (!isObj(story)) return null;
    for (const key of ["flags", "used", "lastFired", "finished"]) {
      if (!hasOwn(story, key)) return null;
    }
    if (!isNonEmptyStrArray(story.flags)) return null;
    if (!isNonEmptyStrArray(story.used)) return null;
    if (!isObj(story.lastFired)) return null;
    for (const key of Object.keys(story.lastFired)) {
      if (key.length === 0) return null;
      const value = story.lastFired[key];
      if (!(isInt(value) && value >= 0)) return null;
    }
    if (typeof story.finished !== "boolean") return null;

    const stats = rawState.stats;
    if (!isObj(stats)) return null;
    for (const key of ["skill", "stamina", "funds", "gearLv"]) {
      if (!hasOwn(stats, key)) return null;
    }
    if (!(isInt(stats.skill) && stats.skill >= 0 && stats.skill <= RULES.STAT_MAX)) return null;
    if (!(isInt(stats.stamina) && stats.stamina >= 0 && stats.stamina <= RULES.STAT_MAX)) return null;
    if (!(isInt(stats.funds) && stats.funds >= 0)) return null;
    if (!(isInt(stats.gearLv) && stats.gearLv >= 0 && stats.gearLv <= RULES.GEAR_MAX)) return null;

    if (typeof rawState.finalDone !== "boolean") return null;

    const lastEffects = rawState.lastEffects;
    if (!Array.isArray(lastEffects)) return null;
    for (const rec of lastEffects) {
      if (!isObj(rec)) return null;
      if (typeof rec.from !== "string" || charSet[rec.from] !== true) return null;
      if (typeof rec.to !== "string" || charSet[rec.to] !== true) return null;
      if (typeof rec.axis !== "string" || axisSet[rec.axis] !== true) return null;
      if (!isFiniteNumber(rec.delta)) return null;
      if (!(isFiniteNumber(rec.before) && rec.before >= 0 && rec.before <= 100)) return null;
      if (!(isFiniteNumber(rec.after) && rec.after >= 0 && rec.after <= 100)) return null;
    }

    const logs = rawState.log;
    if (!Array.isArray(logs)) return null;
    for (const entry of logs) {
      if (!isObj(entry)) return null;
      if (!(isInt(entry.tick) && entry.tick >= 0)) return null;
      if (typeof entry.type !== "string") return null;
      if (typeof entry.text !== "string") return null;
    }

    try {
      return clone(rawState);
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
      const state = validateAndCloneState(data, parsed);
      if (!state) return { ok: false };
      return { ok: true, state: state };
    } catch (err) {
      return { ok: false };
    }
  }

  return {
    RULES: RULES,
    createNewGame: createNewGame,
    slotLabel: slotLabel,
    dayLabel: dayLabel,
    getRelationship: getRelationship,
    pumpStory: pumpStory,
    needsFinalBattle: needsFinalBattle,
    performAction: performAction,
    finalBattleResult: finalBattleResult,
    applyFinalBattle: applyFinalBattle,
    getEndingInfo: getEndingInfo,
    moodOf: moodOf,
    serializeState: serializeState,
    deserializeState: deserializeState
  };
});

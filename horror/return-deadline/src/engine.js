/*
 * 返却期限 (Return Deadline) engine.
 *
 * 純粋関数のみ: DOM・通信・非決定的な乱数・現在時刻の取得は使わない。
 * 状態更新は deep clone して新しい state を返す。
 * 乱数は hash(seed, night, turn, key) の FNV-1a だけを使う。
 */
(function (root, factory) {
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    root.RETURN_DEADLINE_ENGINE = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var VERSION = 1;
  var START_CLOCK = 1380;
  var ACTION_MINUTES = 10;
  var MAX_TURN = 34;
  var NIGHT_END_CLOCK = 1724;
  var MIDNIGHT = 1440;
  var WORK_PHASE_TURNS = 6;
  var WORK_UNLOCK_COUNT = 3;
  var MAX_CORROSION = 5;
  var MAX_ITEMS = 6;
  var MAX_SLIPS = 7;
  var SAVE_LIMIT_BYTES = 64 * 1024;
  var TAPE_STEP = 1;
  var TAPE_MAX = 7200;
  var DEFAULT_TAPE_TARGETS = [1063, 1425, 284];
  var DEFAULT_PIN = "0333";
  var DEFAULT_MEMBER = 187;
  var SAVE_KEYS = ["slot", "label", "savedAt", "state"];
  var DANGEROUS_KEYS = ["__proto__", "constructor", "prototype"];
  var FLAG_LIMITS = {
    f_slips: [0, 7],
    f_tape: [0, 3],
    f_cam: [0, 2]
  };
  var ENDING_TYPES = {
    A: "BAD",
    B: "BAD",
    C: "BAD",
    D: "NORMAL",
    E: "NORMAL",
    F: "BAD",
    G: "HIDDEN",
    H: "TRUE"
  };
  var DEFAULT_CAMERA_EVENTS = [
    { at: "2:22", flag: "f_cam", value: 1, text: "四番の映像に、もう一人の自分が映っている。" },
    { at: "3:33", flag: "f_cam", value: 2, text: "地下へ続く扉が、ひとりでに開いていく。" }
  ];

  var INITIAL_FLAGS = {
    f_tape: 0,
    f_diary: 0,
    f_cam: 0,
    f_slips: 0,
    f_member: false,
    f_receipt: false,
    f_phone: false,
    f_pin: false,
    f_shelf: false,
    f_box: false,
    f_burn: false,
    f_exit: false,
    f_hide: false,
    f_gave_midori: false,
    f_manager_given: false,
    f_mirror_name: false,
    f_sister_returned: false,
    f_clockout: false
  };

  var SCENE_LINKS = {
    parking: ["entrance"],
    entrance: ["sales"],
    sales: ["entrance", "register", "booth", "toilet"],
    register: ["sales", "backroom"],
    booth: ["sales"],
    backroom: ["register", "basement"],
    toilet: ["sales"],
    basement: ["backroom"],
    managerRoom: ["backroom"],
    incinerator: ["parking"]
  };

  // ---- 汎用ユーティリティ ----

  function isFiniteNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  function isInteger(value) {
    return isFiniteNumber(value) && Math.floor(value) === value;
  }

  function isPlainObject(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
    var proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function toNumber(value, fallback) {
    if (typeof value === "number" && isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      var parsed = Number(value);
      if (isFinite(parsed)) return parsed;
    }
    return fallback;
  }

  function asNumber(value) {
    if (typeof value === "number" && isFinite(value)) return value;
    if (value === true) return 1;
    if (value === false || value === null || value === undefined) return 0;
    var parsed = Number(value);
    return isFinite(parsed) ? parsed : 0;
  }

  function deepClone(value) {
    if (value === null || typeof value !== "object") return value;
    if (Array.isArray(value)) {
      var array = [];
      for (var i = 0; i < value.length; i++) array.push(deepClone(value[i]));
      return array;
    }
    var out = {};
    var keys = Object.keys(value);
    for (var j = 0; j < keys.length; j++) {
      var key = keys[j];
      if (DANGEROUS_KEYS.indexOf(key) !== -1) continue;
      out[key] = deepClone(value[key]);
    }
    return out;
  }

  function normalizeList(value) {
    if (value === undefined || value === null) return [];
    return Array.isArray(value) ? value : [value];
  }

  function normalizeStringList(value) {
    var out = [];
    var list = normalizeList(value);
    for (var i = 0; i < list.length; i++) {
      if (typeof list[i] === "string" && list[i].length > 0 && out.indexOf(list[i]) === -1) out.push(list[i]);
    }
    return out;
  }

  function flagNumber(flags, name) {
    return asNumber(flags ? flags[name] : 0);
  }

  function flagTruthy(flags, name) {
    var value = flags ? flags[name] : undefined;
    if (typeof value === "number") return value !== 0;
    return Boolean(value);
  }

  function utf8Length(text) {
    var total = 0;
    for (var i = 0; i < text.length; i++) {
      var code = text.codePointAt ? text.codePointAt(i) : text.charCodeAt(i);
      if (code > 0xffff) i++;
      total += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    }
    return total;
  }

  /**
   * FNV-1a 32bit の決定的ハッシュ。
   *
   * ゲーム内の乱数はこの関数だけを使う。同じ引数なら常に同じ値を返す。
   *
   * @param {number} seed ゲームのシード。
   * @param {number} night 夜番号。
   * @param {number} turn 行動番号。
   * @param {string} key 用途を分けるキー。
   * @returns {number} 0〜4294967295 の整数。
   */
  function hash(seed, night, turn, key) {
    var text = String(seed) + "|" + String(night) + "|" + String(turn) + "|" + String(key === undefined ? "" : key);
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  /**
   * 分単位の時刻を HH:MM 表記にする。
   *
   * @param {number} minutes 0 時起点の分。
   * @returns {string} 24時間表記の時刻。
   */
  function formatClock(minutes) {
    var total = Math.floor(toNumber(minutes, 0));
    var hour = Math.floor(total / 60) % 24;
    var minute = total % 60;
    return (hour < 10 ? "0" + hour : String(hour)) + ":" + (minute < 10 ? "0" + minute : String(minute));
  }

  function appendText(event, text) {
    if (typeof text !== "string" || text.length === 0) return;
    event.text = event.text ? event.text + "\n" + text : text;
  }

  // ---- 状態 ----

  function distinctWork(state) {
    var out = [];
    var list = Array.isArray(state.workDone) ? state.workDone : [];
    for (var i = 0; i < list.length; i++) {
      if (out.indexOf(list[i]) === -1) out.push(list[i]);
    }
    return out;
  }

  function isExplorationUnlocked(state) {
    return state.turn >= WORK_PHASE_TURNS || state.clock >= MIDNIGHT || distinctWork(state).length >= WORK_UNLOCK_COUNT;
  }

  /**
   * 現在の進行フェーズを返す。
   *
   * @param {Object} state 状態。
   * @returns {string} "work" または "explore"。
   */
  function getPhase(state) {
    return isExplorationUnlocked(state) ? "explore" : "work";
  }

  /**
   * 夜が終了したかどうか。
   *
   * turn 上限（34）か、4:44（1724 分）に達したら true。
   *
   * @param {Object} state 状態。
   * @returns {boolean} 終了なら true。
   */
  function isNightOver(state) {
    return state.turn >= MAX_TURN || state.clock >= NIGHT_END_CLOCK;
  }

  /**
   * 新しい夜の状態（state v1）を作る。
   *
   * 互換: `createNewGame(seed, meta)` は従来どおり return-deadline の初期値
   * （場面 parking・18フラグ）を返す。
   * 正: `createNewGame(ctx, seed, meta)` はパックの content から初期場面
   * （`content.startScene` → `content.meta.startScene` → `scenes` の先頭キー）と
   * 初期フラグ（`content.initialFlags`、無ければ組込みの INITIAL_FLAGS）を引く。
   *
   * @param {(number|Object)} seedOrCtx シード、またはコンテンツ ctx。
   * @param {(Object|number)} [metaOrSeed] 周回メタ、またはシード（ctx 形式）。
   * @param {Object} [metaInput] 周回メタ（ctx 形式）。指定すると loop / tapePos / 予約票を引き継ぐ。
   * @returns {Object} 新しい state。
   */
  function createNewGame(seedOrCtx, metaOrSeed, metaInput) {
    var ctx = null;
    var seed = seedOrCtx;
    var meta = metaOrSeed;
    if (isPlainObject(seedOrCtx)) {
      ctx = seedOrCtx;
      seed = metaOrSeed;
      meta = metaInput;
    }
    var startScene = "parking";
    var initialFlags = deepClone(INITIAL_FLAGS);
    if (ctx && isPlainObject(ctx.content)) {
      var pack = ctx.content;
      var scenes = isPlainObject(pack.scenes) ? pack.scenes : null;
      var requested =
        pack.startScene !== undefined
          ? pack.startScene
          : isPlainObject(pack.meta)
            ? pack.meta.startScene
            : undefined;
      if (typeof requested === "string" && requested.length > 0) {
        startScene = requested;
      } else if (scenes) {
        var sceneIds = Object.keys(scenes);
        if (sceneIds.length > 0) startScene = sceneIds[0];
      }
      if (isPlainObject(pack.initialFlags)) initialFlags = deepClone(pack.initialFlags);
    }
    var loop = 1;
    var carriedTape = 0;
    var carriedSlips = 0;
    if (meta !== null && meta !== undefined) {
      var parsed = typeof meta === "string" ? parseMeta(meta) : normalizeMeta(meta);
      loop = parsed.loop;
      carriedTape = parsed.tapePos;
      carriedSlips = parsed.slipsSeen;
    }
    var state = {
      version: VERSION,
      seed: isFiniteNumber(seed) ? seed : 1,
      night: loop,
      clock: START_CLOCK,
      turn: 0,
      scene: startScene,
      flags: initialFlags,
      items: [],
      corrosion: 0,
      tapePos: carriedTape,
      log: [],
      workDone: [],
      loop: loop
    };
    state.flags.f_slips = clamp(carriedSlips, 0, MAX_SLIPS);
    return state;
  }

  function validateState(state) {
    if (!isPlainObject(state)) return { ok: false, error: "not-object" };
    if (state.version !== VERSION) return { ok: false, error: "version" };
    if (!isFiniteNumber(state.seed)) return { ok: false, error: "seed" };
    if (!isInteger(state.night) || state.night < 1) return { ok: false, error: "night" };
    if (!isFiniteNumber(state.clock) || state.clock < 0) return { ok: false, error: "clock" };
    if (!isInteger(state.turn) || state.turn < 0) return { ok: false, error: "turn" };
    if (typeof state.scene !== "string" || state.scene.length === 0) return { ok: false, error: "scene" };
    if (!isPlainObject(state.flags)) return { ok: false, error: "flags" };
    var flagNames = Object.keys(state.flags);
    for (var i = 0; i < flagNames.length; i++) {
      var name = flagNames[i];
      if (DANGEROUS_KEYS.indexOf(name) !== -1) return { ok: false, error: "flags" };
      var flag = state.flags[name];
      if (typeof flag !== "boolean" && typeof flag !== "string" && !isFiniteNumber(flag)) {
        return { ok: false, error: "flags" };
      }
    }
    if (!Array.isArray(state.items) || state.items.length > MAX_ITEMS) return { ok: false, error: "items" };
    for (var j = 0; j < state.items.length; j++) {
      if (typeof state.items[j] !== "string" || state.items[j].length === 0) return { ok: false, error: "items" };
      if (state.items.indexOf(state.items[j]) !== j) return { ok: false, error: "items" };
    }
    if (!isInteger(state.corrosion) || state.corrosion < 0 || state.corrosion > MAX_CORROSION) {
      return { ok: false, error: "corrosion" };
    }
    if (!isFiniteNumber(state.tapePos) || state.tapePos < 0) return { ok: false, error: "tapePos" };
    if (!Array.isArray(state.log)) return { ok: false, error: "log" };
    for (var k = 0; k < state.log.length; k++) {
      if (!isPlainObject(state.log[k])) return { ok: false, error: "log" };
    }
    if (!Array.isArray(state.workDone)) return { ok: false, error: "workDone" };
    for (var w = 0; w < state.workDone.length; w++) {
      if (typeof state.workDone[w] !== "string") return { ok: false, error: "workDone" };
    }
    if (state.loop !== undefined && (!isInteger(state.loop) || state.loop < 1)) {
      return { ok: false, error: "loop" };
    }
    return { ok: true };
  }

  // ---- 場面移動 ----

  function canMove(from, to) {
    if (from === to) return true;
    var fromLinks = SCENE_LINKS[from];
    var toLinks = SCENE_LINKS[to];
    if (!fromLinks || !toLinks) return false;
    return fromLinks.indexOf(to) !== -1 || toLinks.indexOf(from) !== -1;
  }

  /**
   * 現在のパックの場面 exits を返す（exits 未定義・型不正は null）。
   *
   * @param {Object} ctx コンテンツ。
   * @param {string} sceneId 場面 ID。
   * @returns {(string[]|null)} 正規化済み exits。未定義は null。
   */
  function sceneExits(ctx, sceneId) {
    var scenes = ctx && ctx.content ? ctx.content.scenes : null;
    if (!isPlainObject(scenes)) return null;
    var scene = scenes[sceneId];
    if (!isPlainObject(scene)) return null;
    if (scene.exits === undefined || scene.exits === null) return null;
    if (typeof scene.exits !== "string" && !Array.isArray(scene.exits)) return null;
    return normalizeStringList(scene.exits);
  }

  /**
   * 場面を移動する。時間は消費しない。
   *
   * 正: `moveTo(ctx, state, sceneId)`。現在のパックの
   * `content.scenes[state.scene].exits` に sceneId があれば許可し、
   * exits が無い場面だけ従来の組込み接続表（SCENE_LINKS）へフォールバックする。
   * 互換: `moveTo(state, sceneId)`（ctx 省略）は従来どおり組込み表だけを使う。
   *
   * @param {Object} ctxOrState コンテンツ ctx または state。
   * @param {(Object|string)} stateOrSceneId state または 場面 ID。
   * @param {string} [sceneId] 移動先の場面 ID（ctx 形式）。
   * @returns {{state: Object, ok: boolean, error: (string|undefined)}} 新しい状態と成否。
   */
  function moveTo(ctxOrState, stateOrSceneId, sceneId) {
    var ctx = null;
    var state;
    var target;
    if (sceneId === undefined && typeof stateOrSceneId === "string") {
      state = ctxOrState;
      target = stateOrSceneId;
    } else {
      ctx = ctxOrState;
      state = stateOrSceneId;
      target = sceneId;
    }
    if (!isPlainObject(state) || typeof state.scene !== "string") {
      return { state: state, ok: false, error: "invalid-state" };
    }
    if (typeof target !== "string" || target.length === 0) {
      return { state: state, ok: false, error: "unknown-scene" };
    }
    var exits = sceneExits(ctx, state.scene);
    if (exits !== null) {
      if (target !== state.scene && exits.indexOf(target) === -1) {
        return { state: state, ok: false, error: "not-connected" };
      }
      var next = deepClone(state);
      next.scene = target;
      return { state: next, ok: true };
    }
    if (!SCENE_LINKS[target]) {
      return { state: state, ok: false, error: "unknown-scene" };
    }
    if (!canMove(state.scene, target)) {
      return { state: state, ok: false, error: "not-connected" };
    }
    var moved = deepClone(state);
    moved.scene = target;
    return { state: moved, ok: true };
  }

  // ---- 条件評価 ----

  function compareOperators(actual, spec) {
    var ops = Object.keys(spec);
    for (var i = 0; i < ops.length; i++) {
      var op = ops[i];
      var expected = spec[op];
      switch (op) {
        case "eq":
          if (!compareFlag(actual, expected)) return false;
          break;
        case "ne":
          if (compareFlag(actual, expected)) return false;
          break;
        case "gt":
          if (!(asNumber(actual) > toNumber(expected, NaN))) return false;
          break;
        case "gte":
        case "min":
          if (!(asNumber(actual) >= toNumber(expected, NaN))) return false;
          break;
        case "lt":
          if (!(asNumber(actual) < toNumber(expected, NaN))) return false;
          break;
        case "lte":
        case "max":
          if (!(asNumber(actual) <= toNumber(expected, NaN))) return false;
          break;
        case "in":
          if (!Array.isArray(expected)) return false;
          var inMatch = false;
          for (var a = 0; a < expected.length; a++) {
            if (compareFlag(actual, expected[a])) inMatch = true;
          }
          if (!inMatch) return false;
          break;
        case "nin":
          if (Array.isArray(expected)) {
            for (var b = 0; b < expected.length; b++) {
              if (compareFlag(actual, expected[b])) return false;
            }
          }
          break;
        case "truthy":
          if (Boolean(actual) !== Boolean(expected)) return false;
          break;
        case "falsy":
          if (Boolean(actual) === Boolean(expected)) return false;
          break;
        case "between":
          if (!Array.isArray(expected) || expected.length < 2) return false;
          if (asNumber(actual) < toNumber(expected[0], NaN) || asNumber(actual) > toNumber(expected[1], NaN)) return false;
          break;
        default:
          return false;
      }
    }
    return true;
  }

  function compareFlag(actual, expected) {
    if (Array.isArray(expected)) {
      for (var i = 0; i < expected.length; i++) {
        if (compareFlag(actual, expected[i])) return true;
      }
      return false;
    }
    if (isPlainObject(expected)) return compareOperators(actual, expected);
    if (typeof expected === "boolean") return Boolean(actual) === expected;
    if (typeof expected === "number") return asNumber(actual) === expected;
    if (expected === null) return actual === null || actual === undefined;
    return String(actual) === String(expected);
  }

  function compareNumber(actual, expected) {
    if (isPlainObject(expected)) return compareOperators(actual, expected);
    if (Array.isArray(expected)) {
      for (var i = 0; i < expected.length; i++) {
        if (compareNumber(actual, expected[i])) return true;
      }
      return false;
    }
    var n = toNumber(expected, NaN);
    if (isNaN(n)) return false;
    return actual >= n;
  }

  function checkFlagSpec(flags, spec) {
    if (spec === undefined || spec === null) return true;
    if (typeof spec === "string") return flagTruthy(flags, spec);
    if (Array.isArray(spec)) {
      for (var i = 0; i < spec.length; i++) {
        var entry = spec[i];
        if (typeof entry === "string") {
          if (!flagTruthy(flags, entry)) return false;
        } else if (Array.isArray(entry)) {
          if (!compareFlag(flags ? flags[entry[0]] : undefined, entry[1])) return false;
        } else if (isPlainObject(entry)) {
          if (!checkFlagSpec(flags, entry)) return false;
        } else {
          return false;
        }
      }
      return true;
    }
    if (isPlainObject(spec)) {
      var names = Object.keys(spec);
      for (var j = 0; j < names.length; j++) {
        if (!compareFlag(flags ? flags[names[j]] : undefined, spec[names[j]])) return false;
      }
      return true;
    }
    return false;
  }

  function checkNotFlags(flags, spec) {
    var list = normalizeList(spec);
    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      if (typeof entry === "string") {
        if (flagTruthy(flags, entry)) return false;
      } else if (Array.isArray(entry)) {
        if (compareFlag(flags ? flags[entry[0]] : undefined, entry[1])) return false;
      } else if (isPlainObject(entry)) {
        if (checkFlagSpec(flags, entry)) return false;
      }
    }
    return true;
  }

  function checkFlagsMin(flags, spec) {
    if (!isPlainObject(spec)) return false;
    var names = Object.keys(spec);
    for (var i = 0; i < names.length; i++) {
      if (flagNumber(flags, names[i]) < toNumber(spec[names[i]], 0)) return false;
    }
    return true;
  }

  function checkFlagsMax(flags, spec) {
    if (!isPlainObject(spec)) return false;
    var names = Object.keys(spec);
    for (var i = 0; i < names.length; i++) {
      if (flagNumber(flags, names[i]) > toNumber(spec[names[i]], 0)) return false;
    }
    return true;
  }

  function checkItemSpec(items, spec) {
    if (spec === undefined || spec === null) return true;
    if (typeof spec === "string") return items.indexOf(spec) !== -1;
    if (Array.isArray(spec)) {
      for (var i = 0; i < spec.length; i++) {
        if (items.indexOf(spec[i]) === -1) return false;
      }
      return true;
    }
    if (isPlainObject(spec)) {
      var all = normalizeList(spec.all);
      for (var a = 0; a < all.length; a++) if (items.indexOf(all[a]) === -1) return false;
      if (spec.any !== undefined) {
        var any = normalizeList(spec.any);
        var found = false;
        for (var b = 0; b < any.length; b++) if (items.indexOf(any[b]) !== -1) found = true;
        if (!found) return false;
      }
      var none = normalizeList(spec.none);
      for (var c = 0; c < none.length; c++) if (items.indexOf(none[c]) !== -1) return false;
      if (spec.min !== undefined && items.length < toNumber(spec.min, 0)) return false;
      return true;
    }
    return false;
  }

  var PUZZLE_FLAG_MAP = {
    tape: "f_tape",
    slips: "f_slips",
    ledger: "f_member",
    member: "f_member",
    camera: "f_cam",
    cam: "f_cam",
    phone: "f_phone",
    pin: "f_pin"
  };

  function puzzleFlag(name) {
    return PUZZLE_FLAG_MAP[name] || name;
  }

  function checkPuzzleSolved(flags, spec) {
    if (typeof spec === "string") return flagTruthy(flags, puzzleFlag(spec));
    if (Array.isArray(spec)) {
      for (var i = 0; i < spec.length; i++) {
        if (!flagTruthy(flags, puzzleFlag(spec[i]))) return false;
      }
      return true;
    }
    if (isPlainObject(spec)) {
      var names = Object.keys(spec);
      for (var j = 0; j < names.length; j++) {
        var flag = puzzleFlag(names[j]);
        var expected = spec[names[j]];
        if (typeof expected === "boolean") {
          if (Boolean(flags ? flags[flag] : false) !== expected) return false;
        } else if (flagNumber(flags, flag) < toNumber(expected, 0)) {
          return false;
        }
      }
      return true;
    }
    return false;
  }

  function checkCondition(state, key, value) {
    var flags = state.flags || {};
    switch (key) {
      case "flags":
        return checkFlagSpec(flags, value);
      case "notFlags":
        return checkNotFlags(flags, value);
      case "flagsMin":
        return checkFlagsMin(flags, value);
      case "flagsMax":
        return checkFlagsMax(flags, value);
      case "items":
        return checkItemSpec(state.items || [], value);
      case "notItems":
      case "itemsNone": {
        var none = normalizeList(value);
        for (var i = 0; i < none.length; i++) if ((state.items || []).indexOf(none[i]) !== -1) return false;
        return true;
      }
      case "corrosion":
        return compareNumber(state.corrosion || 0, value);
      case "minCorrosion":
        return (state.corrosion || 0) >= toNumber(value, 0);
      case "maxCorrosion":
        return (state.corrosion || 0) <= toNumber(value, 0);
      case "clockMin":
      case "clockFrom":
        return state.clock >= toNumber(value, 0);
      case "clockMax":
      case "clockTo":
        return state.clock <= toNumber(value, 0);
      case "turnMin":
        return state.turn >= toNumber(value, 0);
      case "turnMax":
        return state.turn <= toNumber(value, 0);
      case "workDoneMin":
        return distinctWork(state).length >= toNumber(value, 0);
      case "workDone": {
        var wanted = normalizeList(value);
        for (var w = 0; w < wanted.length; w++) {
          if ((state.workDone || []).indexOf(wanted[w]) === -1) return false;
        }
        return true;
      }
      case "puzzleSolved":
        return checkPuzzleSolved(flags, value);
      case "night":
        return compareNumber(state.night || 1, value);
      case "loop":
      case "minLoop":
        return compareNumber(state.loop || 1, value);
      case "scene":
        return Array.isArray(value) ? value.indexOf(state.scene) !== -1 : state.scene === value;
      case "explore": {
        var unlocked = isExplorationUnlocked(state);
        return value ? unlocked : !unlocked;
      }
      case "not":
        return !checkRequires(state, value);
      case "any":
        if (!Array.isArray(value)) return false;
        for (var a = 0; a < value.length; a++) if (checkRequires(state, value[a])) return true;
        return false;
      case "all":
        if (!Array.isArray(value)) return false;
        for (var b = 0; b < value.length; b++) if (!checkRequires(state, value[b])) return false;
        return true;
      default:
        if (key.indexOf("f_") === 0) return compareFlag(flags[key], value);
        return false;
    }
  }

  function checkRequires(state, requires) {
    if (requires === undefined || requires === null) return true;
    if (Array.isArray(requires)) {
      for (var i = 0; i < requires.length; i++) if (!checkRequires(state, requires[i])) return false;
      return true;
    }
    if (typeof requires !== "object") return Boolean(requires);
    var keys = Object.keys(requires);
    for (var j = 0; j < keys.length; j++) {
      if (!checkCondition(state, keys[j], requires[keys[j]])) return false;
    }
    return true;
  }

  // ---- 汎用効果適用 ----

  function eachFlagAssignment(value, callback) {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length; i++) {
        var entry = value[i];
        if (Array.isArray(entry)) {
          if (entry.length >= 1) callback(entry[0], entry[1]);
        } else if (isPlainObject(entry) && entry.flag !== undefined) {
          callback(entry.flag, entry.value);
        } else if (isPlainObject(entry)) {
          var names = Object.keys(entry);
          for (var j = 0; j < names.length; j++) callback(names[j], entry[names[j]]);
        }
      }
      return;
    }
    if (isPlainObject(value)) {
      if (value.flag !== undefined) {
        callback(value.flag, value.value);
        return;
      }
      var keys = Object.keys(value);
      for (var k = 0; k < keys.length; k++) callback(keys[k], value[keys[k]]);
    }
  }

  function setFlagValues(state, value) {
    eachFlagAssignment(value, function (name, flagValue) {
      if (typeof name !== "string" || name.length === 0) return;
      if (DANGEROUS_KEYS.indexOf(name) !== -1) return;
      state.flags[name] = clampKnownFlag(name, deepClone(flagValue));
    });
  }

  function addFlagValues(state, value) {
    eachFlagAssignment(value, function (name, delta) {
      if (typeof name !== "string" || name.length === 0) return;
      if (DANGEROUS_KEYS.indexOf(name) !== -1) return;
      state.flags[name] = clampKnownFlag(name, asNumber(state.flags[name]) + toNumber(delta, 0));
    });
  }

  function clampKnownFlag(name, value) {
    var limit = FLAG_LIMITS[name];
    if (!limit || typeof value !== "number" || !isFinite(value)) return value;
    return clamp(value, limit[0], limit[1]);
  }

  function addItems(state, value, event) {
    var list = normalizeList(value);
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (typeof item !== "string" || item.length === 0) continue;
      if (state.items.indexOf(item) !== -1) continue;
      if (state.items.length >= MAX_ITEMS) {
        if (event) event.itemFull = true;
        continue;
      }
      state.items.push(item);
    }
  }

  function removeItems(state, value) {
    var list = normalizeList(value);
    var kept = [];
    for (var i = 0; i < state.items.length; i++) {
      if (list.indexOf(state.items[i]) === -1) kept.push(state.items[i]);
    }
    state.items = kept;
  }

  function applyCorrosion(state, value) {
    var next = state.corrosion;
    if (isPlainObject(value)) {
      if (value.set !== undefined) next = toNumber(value.set, next);
      if (value.add !== undefined) next = next + toNumber(value.add, 0);
    } else {
      next = next + toNumber(value, 0);
    }
    state.corrosion = clamp(Math.round(next), 0, MAX_CORROSION);
  }

  function applyTime(state, value) {
    if (isPlainObject(value)) {
      if (value.set !== undefined) state.clock = Math.max(0, toNumber(value.set, state.clock));
      if (value.add !== undefined) state.clock = Math.max(0, state.clock + toNumber(value.add, 0));
    } else {
      state.clock = Math.max(0, state.clock + toNumber(value, 0));
    }
  }

  function addWorkDone(state, value) {
    var list = normalizeList(value);
    for (var i = 0; i < list.length; i++) {
      if (typeof list[i] !== "string" || list[i].length === 0) continue;
      if (state.workDone.indexOf(list[i]) === -1) state.workDone.push(list[i]);
    }
  }

  function firstDefined(values) {
    for (var i = 0; i < values.length; i++) {
      if (values[i] !== undefined && values[i] !== null) return values[i];
    }
    return undefined;
  }

  function applyRoll(state, spec, event, ctx, actionId) {
    if (!isPlainObject(spec)) return;
    var table = Array.isArray(spec.table) ? spec.table : Array.isArray(spec.outcomes) ? spec.outcomes : [];
    if (table.length === 0) return;
    var weights = [];
    var total = 0;
    for (var i = 0; i < table.length; i++) {
      var weight = Math.max(0, toNumber(table[i] && table[i].weight, 1));
      weights.push(weight);
      total += weight;
    }
    if (total <= 0) return;
    var key = spec.key === undefined ? "roll" : String(spec.key);
    var pick = hash(state.seed, state.night, state.turn, key) % total;
    var chosen = table[table.length - 1];
    for (var j = 0; j < table.length; j++) {
      pick -= weights[j];
      if (pick < 0) {
        chosen = table[j];
        break;
      }
    }
    if (chosen && chosen.text !== undefined) appendText(event, chosen.text);
    if (chosen && chosen.effects !== undefined) applyEffects(state, chosen.effects, event, ctx, actionId);
  }

  function applyEffects(state, effects, event, ctx, actionId) {
    if (effects === undefined || effects === null) return;
    if (Array.isArray(effects)) {
      for (var i = 0; i < effects.length; i++) applyEffects(state, effects[i], event, ctx, actionId);
      return;
    }
    if (!isPlainObject(effects)) return;
    var keys = Object.keys(effects);
    for (var j = 0; j < keys.length; j++) applyEffect(state, keys[j], effects[keys[j]], event, ctx, actionId);
  }

  function applyEffect(state, key, value, event, ctx, actionId) {
    switch (key) {
      case "setFlag":
      case "setFlags":
        setFlagValues(state, value);
        break;
      case "incFlag":
      case "addFlags":
        addFlagValues(state, value);
        break;
      case "addItem":
      case "addItems":
        addItems(state, value, event);
        break;
      case "removeItem":
      case "removeItems":
        removeItems(state, value);
        break;
      case "corrosion":
        applyCorrosion(state, value);
        break;
      case "setCorrosion":
        state.corrosion = clamp(Math.round(toNumber(value, state.corrosion)), 0, MAX_CORROSION);
        break;
      case "goto":
      case "scene":
        if (typeof value === "string" && value.length > 0) {
          state.scene = value;
          event.goto = value;
        }
        break;
      case "unlock": {
        var unlocks = normalizeList(value);
        for (var i = 0; i < unlocks.length; i++) {
          if (typeof unlocks[i] === "string" && unlocks[i].length > 0) {
            state.flags["f_unlocked_" + unlocks[i]] = true;
          }
        }
        break;
      }
      case "time":
      case "advanceTime":
        applyTime(state, value);
        break;
      case "setTime":
        state.clock = Math.max(0, toNumber(value, state.clock));
        break;
      case "work":
      case "workDone":
        addWorkDone(state, value);
        break;
      case "text":
        appendText(event, value);
        break;
      case "roll":
        applyRoll(state, value, event, ctx, actionId);
        break;
      default:
        break;
    }
  }

  // ---- パズル ----

  function puzzleConfig(ctx, kind) {
    var puzzles = ctx && ctx.content ? ctx.content.puzzles : null;
    if (!isPlainObject(puzzles)) return {};
    if (isPlainObject(puzzles[kind])) return puzzles[kind];
    var ids = Object.keys(puzzles);
    for (var i = 0; i < ids.length; i++) {
      var entry = puzzles[ids[i]];
      if (isPlainObject(entry) && (entry.kind === kind || entry.type === kind)) return entry;
    }
    return {};
  }

  function resolvePuzzleSpec(ctx, def, payload) {
    var raw = def.puzzle;
    var table = ctx && ctx.content && isPlainObject(ctx.content.puzzles) ? ctx.content.puzzles : null;
    var spec = null;
    if (typeof raw === "string") {
      var found = table ? table[raw] : null;
      spec = isPlainObject(found) ? deepClone(found) : { kind: raw };
      if (spec.id === undefined) spec.id = raw;
    } else if (isPlainObject(raw)) {
      spec = deepClone(raw);
      if (spec.id !== undefined && table && isPlainObject(table[spec.id])) {
        var base = deepClone(table[spec.id]);
        var overrides = Object.keys(spec);
        for (var i = 0; i < overrides.length; i++) base[overrides[i]] = spec[overrides[i]];
        spec = base;
      }
    } else if (raw === true) {
      spec = {};
    } else {
      return null;
    }
    var kind = firstDefined([spec.kind, spec.type, def.puzzleKind, payload ? payload.kind : undefined]);
    if (kind === undefined) kind = inferPuzzleKind(spec);
    if (kind !== undefined) spec.kind = kind;
    var op = firstDefined([payload ? payload.op : undefined, def.puzzleOp, spec.op]);
    if (op !== undefined) spec.op = op;
    return spec;
  }

  function inferPuzzleKind(spec) {
    var id = spec.id === undefined ? "" : String(spec.id).toLowerCase();
    if (id === "p1") return "tape";
    if (id === "p2") return "ledger";
    if (id === "p3") return "camera";
    if (id === "p4") return "pin";
    if (Array.isArray(spec.targets) || isPlainObject(spec.controls)) return "tape";
    if (Array.isArray(spec.slips) || Array.isArray(spec.ledgerCards)) return "ledger";
    if (isPlainObject(spec.footage)) return "camera";
    if (isPlainObject(spec.keypad)) return "pin";
    if (Array.isArray(spec.answeringMachine)) return "phone";
    return undefined;
  }

  function normalizePuzzleKind(kind) {
    var k = String(kind === undefined || kind === null ? "" : kind).toLowerCase();
    if (k === "tape" || k === "vhs" || k === "counter" || k === "p1") return "tape";
    if (k === "slips" || k === "slip" || k === "reservation") return "slips";
    if (k === "ledger" || k === "member" || k === "p2") return "ledger";
    if (k === "camera" || k === "cam" || k === "p3") return "camera";
    if (k === "phone" || k === "call" || k === "voicemail") return "phone";
    if (k === "pin" || k === "keypad" || k === "code" || k === "p4") return "pin";
    return k;
  }

  function parseTapeTime(value) {
    if (typeof value === "number" && isFinite(value)) return value;
    if (typeof value !== "string") return null;
    var parts = value.split(":");
    var total = 0;
    var multiplier = 1;
    for (var i = parts.length - 1; i >= 0; i--) {
      var part = Number(parts[i]);
      if (!isFinite(part)) return null;
      total += part * multiplier;
      multiplier *= 60;
    }
    return total;
  }

  function parseTimestamp(value) {
    if (typeof value === "number" && isFinite(value)) return value;
    if (typeof value !== "string") return null;
    var match = value.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
  }

  function countLogAction(log, actionId) {
    var count = 0;
    if (!Array.isArray(log)) return 0;
    for (var i = 0; i < log.length; i++) {
      if (isPlainObject(log[i]) && log[i].action === actionId) count++;
    }
    return count;
  }

  function joinText(value) {
    if (typeof value === "string") return value;
    if (!Array.isArray(value)) return "";
    var out = [];
    for (var i = 0; i < value.length; i++) {
      if (typeof value[i] === "string") out.push(value[i]);
    }
    return out.join("\n");
  }

  function normalizeTapeOp(op) {
    var value = String(op === undefined || op === null ? "check" : op).toLowerCase();
    if (value === "ff" || value === "forward" || value === "fastforward" || value === "fast-forward" || value === "fast_forward") return "ff";
    if (value === "rew" || value === "rewind" || value === "back") return "rew";
    if (value === "seek" || value === "set") return "seek";
    if (value === "reset") return "reset";
    return "check";
  }

  function tapeLabel(seconds) {
    var total = Math.max(0, Math.floor(seconds));
    var minutes = Math.floor(total / 60);
    var rest = total % 60;
    return (minutes < 10 ? "0" + minutes : String(minutes)) + ":" + (rest < 10 ? "0" + rest : String(rest));
  }

  function puzzleTape(ctx, state, spec, payload) {
    var config = puzzleConfig(ctx, "tape");
    var rawTargets = Array.isArray(spec.targets) ? spec.targets : config.targets;
    var targets = [];
    if (Array.isArray(rawTargets)) {
      for (var i = 0; i < rawTargets.length; i++) {
        var parsed = parseTapeTime(rawTargets[i]);
        if (parsed !== null) targets.push(parsed);
      }
    }
    if (targets.length === 0) targets = DEFAULT_TAPE_TARGETS.slice();
    var step = parseTapeTime(firstDefined([spec.step, config.step]));
    if (step === null || step <= 0) step = TAPE_STEP;
    var max = toNumber(firstDefined([spec.max, config.max]), TAPE_MAX);
    if (max <= 0) max = TAPE_MAX;
    var op = normalizeTapeOp(firstDefined([spec.op, "check"]));
    var progress = flagNumber(state.flags, "f_tape");
    var value = firstDefined([payload.value, payload.tapePos, payload.time]);
    if (op === "seek" || (op === "check" && value !== undefined)) {
      var seekValue = parseTapeTime(value);
      if (seekValue !== null) state.tapePos = clamp(seekValue, 0, max);
      if (op === "seek") return { ok: true, intermediate: true, event: { kind: "tape", op: "seek", tapePos: state.tapePos } };
    }
    if (op === "ff" || op === "rew") {
      var direction = op === "ff" ? 1 : -1;
      var delta = parseTapeTime(firstDefined([payload.amount, payload.delta, spec.amount, spec.delta]));
      if (delta === null || delta <= 0) delta = step;
      state.tapePos = clamp(state.tapePos + direction * delta, 0, max);
      return { ok: true, intermediate: true, event: { kind: "tape", op: op, tapePos: state.tapePos } };
    }
    if (op === "reset") {
      state.tapePos = 0;
      return { ok: true, intermediate: true, event: { kind: "tape", op: "reset", tapePos: 0 } };
    }
    if (progress >= targets.length) {
      return { ok: false, event: { kind: "tape", op: "check", ok: false, done: true, f_tape: progress, text: joinText(spec.complete) } };
    }
    var target = parseTapeTime(firstDefined([spec.target, targets[progress]]));
    if (target === null) target = targets[progress];
    if (state.tapePos === target) {
      var successText = isPlainObject(spec.success) ? joinText(spec.success[tapeLabel(target)]) : "";
      return { ok: true, event: { kind: "tape", op: "check", ok: true, target: target, f_tape: progress, text: successText } };
    }
    var hint = Math.abs(state.tapePos - target) <= step ? "near" : state.tapePos < target ? "forward" : "rewind";
    return {
      ok: false,
      event: { kind: "tape", op: "check", ok: false, target: target, tapePos: state.tapePos, hint: hint, text: joinText(spec.fail) }
    };
  }

  function puzzleSlips(ctx, state, spec) {
    var config = puzzleConfig(ctx, "slips");
    var max = toNumber(firstDefined([spec.max, config.max]), MAX_SLIPS);
    var amount = toNumber(firstDefined([spec.amount, spec.count]), 1);
    var before = flagNumber(state.flags, "f_slips");
    var after = clamp(before + amount, 0, max);
    state.flags.f_slips = after;
    return { ok: true, event: { kind: "slips", added: after - before, f_slips: after } };
  }

  function normalizeMember(value) {
    if (isPlainObject(value)) value = firstDefined([value.member, value.memberId, value.id]);
    if (value === undefined || value === null) return "";
    var text = String(value).trim();
    if (/^\d+$/.test(text)) return String(Number(text));
    return text;
  }

  function ledgerAnswer(spec) {
    if (spec.answer !== undefined) return spec.answer;
    if (spec.memberId !== undefined) return spec.memberId;
    var cards = Array.isArray(spec.ledgerCards) ? spec.ledgerCards : null;
    if (cards) {
      for (var i = 0; i < cards.length; i++) {
        var card = cards[i];
        if (!isPlainObject(card)) continue;
        if (card.phone === "" || card.status === "黒" || card.status === "black") return card.member;
      }
    }
    return DEFAULT_MEMBER;
  }

  function puzzleLedger(ctx, state, spec, payload) {
    var answer = ledgerAnswer(spec);
    var guess = firstDefined([payload.memberId, payload.member, payload.card, payload.id, payload.value]);
    if (guess === undefined) {
      return { ok: false, event: { kind: "ledger", ok: false, hint: spec.hint || "会員番号を選ぶ。", text: "" } };
    }
    if (normalizeMember(guess) === normalizeMember(answer)) {
      return { ok: true, event: { kind: "ledger", ok: true, member: answer, text: joinText(spec.identify) } };
    }
    return { ok: false, event: { kind: "ledger", ok: false, hint: spec.hint || "電話番号の欄が空の会員を探す。", text: joinText(spec.wrong) } };
  }

  function cameraEvents(spec, config) {
    if (Array.isArray(spec.events) && spec.events.length > 0) return spec.events;
    if (Array.isArray(config.events) && config.events.length > 0) return config.events;
    var footage = isPlainObject(spec.footage) ? spec.footage : isPlainObject(config.footage) ? config.footage : null;
    if (footage) {
      var keys = Object.keys(footage);
      var out = [];
      for (var i = 0; i < keys.length; i++) out.push({ at: keys[i], text: joinText(footage[keys[i]]) });
      return out;
    }
    return DEFAULT_CAMERA_EVENTS;
  }

  function puzzleCamera(ctx, state, spec, payload) {
    var config = puzzleConfig(ctx, "camera");
    var events = cameraEvents(spec, config);
    var seen = flagNumber(state.flags, "f_cam");
    if (seen >= events.length) {
      return { ok: false, event: { kind: "camera", ok: false, done: true, text: joinText(spec.static) } };
    }
    var next = events[seen];
    var nextAt = parseTimestamp(next.at);
    var at = parseTimestamp(firstDefined([payload.at, payload.time, spec.at, spec.time]));
    if (at === null) at = nextAt;
    if (at !== null && nextAt !== null && at === nextAt) {
      var footageText = isPlainObject(spec.footage) ? joinText(spec.footage[next.at]) : "";
      if (!footageText && isPlainObject(spec.success)) footageText = joinText(spec.success[next.at]);
      if (!footageText && typeof next.text === "string") footageText = next.text;
      return { ok: true, event: { kind: "camera", ok: true, at: at, atLabel: next.at, text: footageText } };
    }
    return {
      ok: false,
      event: {
        kind: "camera",
        ok: false,
        hint: nextAt !== null && at !== null && at < nextAt ? "もっと先へ早送りする。" : "戻しすぎた。",
        text: joinText(spec.static)
      }
    };
  }

  function puzzlePhone(ctx, state, spec, payload) {
    var answer = firstDefined([spec.answer, spec.number, DEFAULT_MEMBER]);
    var dialed = firstDefined([payload.number, payload.value, spec.dial]);
    if (dialed === undefined) dialed = answer;
    if (String(dialed) === String(answer)) {
      return {
        ok: true,
        event: { kind: "phone", ok: true, number: String(answer), text: joinText(firstDefined([spec.text, spec.answeringMachine])) }
      };
    }
    return { ok: false, event: { kind: "phone", ok: false, hint: spec.hint || "呼び出し音だけが続く。" } };
  }

  function puzzlePin(ctx, state, spec, payload, actionId) {
    var config = puzzleConfig(ctx, "pin");
    var keypad = isPlainObject(spec.keypad) ? spec.keypad : isPlainObject(config.keypad) ? config.keypad : {};
    var answer = String(firstDefined([spec.answer, keypad.code, spec.code, config.answer, DEFAULT_PIN]));
    var raw = firstDefined([payload.code, payload.pin, payload.digits, payload.value, payload.answer, spec.entry]);
    var digits = String(raw === undefined ? "" : raw).replace(/[^0-9]/g, "");
    var expected = answer.replace(/[^0-9]/g, "");
    if (digits.length > 0 && digits === expected) {
      return { ok: true, event: { kind: "pin", ok: true, text: joinText(keypad.correct) } };
    }
    var hints = Array.isArray(keypad.hints)
      ? keypad.hints
      : Array.isArray(config.hints)
        ? config.hints
        : Array.isArray(spec.hints)
          ? spec.hints
          : ["4桁の数字。", "日付を数字に。", "三月三日は 0333。"];
    var attempts = countLogAction(state.log, actionId);
    var hint = hints.length ? hints[Math.min(attempts, hints.length - 1)] : "";
    return { ok: false, event: { kind: "pin", ok: false, hint: hint, text: joinText(keypad.wrong) } };
  }

  function puzzleGeneric(state, spec, payload) {
    if (spec.answer !== undefined) {
      var guess = firstDefined([payload.code, payload.value, payload.answer, payload.memberId, payload.number, payload.id]);
      if (guess !== undefined && String(guess) === String(spec.answer)) {
        if (typeof spec.flag === "string") state.flags[spec.flag] = firstDefined([spec.value, true]);
        return { ok: true, event: { kind: "generic", ok: true } };
      }
      return { ok: false, event: { kind: "generic", ok: false, hint: typeof spec.hint === "string" ? spec.hint : "" } };
    }
    return { ok: true, event: { kind: spec.kind || "generic", ok: true } };
  }

  function applyPuzzle(ctx, state, def, payload, actionId) {
    var spec = resolvePuzzleSpec(ctx, def, payload);
    if (!spec) return { ok: true, event: null };
    var kind = normalizePuzzleKind(firstDefined([spec.kind, spec.type, ""]));
    switch (kind) {
      case "tape":
        return puzzleTape(ctx, state, spec, payload);
      case "slips":
        return puzzleSlips(ctx, state, spec);
      case "ledger":
        return puzzleLedger(ctx, state, spec, payload);
      case "camera":
        return puzzleCamera(ctx, state, spec, payload);
      case "phone":
        return puzzlePhone(ctx, state, spec, payload);
      case "pin":
        return puzzlePin(ctx, state, spec, payload, actionId);
      default:
        return puzzleGeneric(state, spec, payload);
    }
  }

  // ---- 行動 ----

  function sceneActionEntries(scene) {
    var actions = scene ? scene.actions : null;
    if (actions === undefined || actions === null) return [];
    if (Array.isArray(actions)) return actions;
    if (isPlainObject(actions)) {
      var ids = Object.keys(actions);
      var out = [];
      for (var i = 0; i < ids.length; i++) {
        var def = actions[ids[i]];
        if (isPlainObject(def) && def.id === undefined) {
          var copy = deepClone(def);
          copy.id = ids[i];
          out.push(copy);
        } else {
          out.push(def);
        }
      }
      return out;
    }
    return [];
  }

  function findAction(content, actionId) {
    if (!content || typeof actionId !== "string" || actionId.length === 0) return null;
    var table = content.actions;
    if (isPlainObject(table) && isPlainObject(table[actionId])) {
      var def = table[actionId];
      if (def.id === undefined) {
        var copy = deepClone(def);
        copy.id = actionId;
        return copy;
      }
      return def;
    }
    var scenes = content.scenes;
    if (isPlainObject(scenes)) {
      var ids = Object.keys(scenes);
      for (var i = 0; i < ids.length; i++) {
        var entries = sceneActionEntries(scenes[ids[i]]);
        for (var j = 0; j < entries.length; j++) {
          if (isPlainObject(entries[j]) && entries[j].id === actionId) return entries[j];
        }
      }
    }
    return null;
  }

  function actionWasUsed(state, actionId) {
    var log = Array.isArray(state.log) ? state.log : [];
    for (var i = 0; i < log.length; i++) {
      if (isPlainObject(log[i]) && log[i].action === actionId && log[i].ok !== false) return true;
    }
    return false;
  }

  function resolveActionText(state, def) {
    var text = def.desc !== undefined ? def.desc : def.text;
    var variants = def.descVariants;
    if (Array.isArray(variants)) {
      for (var i = 0; i < variants.length; i++) {
        var variant = variants[i];
        if (!isPlainObject(variant)) continue;
        var spec = {};
        if (variant.minCorrosion !== undefined) spec.minCorrosion = variant.minCorrosion;
        if (variant.maxCorrosion !== undefined) spec.maxCorrosion = variant.maxCorrosion;
        if (variant.clockFrom !== undefined) spec.clockFrom = variant.clockFrom;
        if (variant.clockTo !== undefined) spec.clockMax = variant.clockTo;
        if (variant.flags !== undefined) spec.flags = variant.flags;
        if (variant.notFlags !== undefined) spec.notFlags = variant.notFlags;
        if (variant.flagsMin !== undefined) spec.flagsMin = variant.flagsMin;
        if (variant.flagsMax !== undefined) spec.flagsMax = variant.flagsMax;
        if (variant.items !== undefined) spec.items = variant.items;
        if (variant.workDone !== undefined) spec.workDone = variant.workDone;
        if (variant.minLoop !== undefined) spec.minLoop = variant.minLoop;
        if (checkRequires(state, spec)) text = variant.desc;
      }
    }
    if (Array.isArray(text)) return joinText(text);
    return typeof text === "string" ? text : "";
  }

  /**
   * 現在の場面で選べる行動 ID を返す。
   *
   * requires・phase・oneTime を満たすものだけを、コンテンツの定義順で返す。
   *
   * @param {{content: Object}} ctx コンテンツ。
   * @param {Object} state 状態。
   * @returns {string[]} 行動 ID の配列。
   */
  function availableActions(ctx, state) {
    var content = ctx && ctx.content ? ctx.content : {};
    var scenes = content.scenes;
    var scene = isPlainObject(scenes) ? scenes[state.scene] : null;
    if (!scene) return [];
    var entries = sceneActionEntries(scene);
    var out = [];
    for (var i = 0; i < entries.length; i++) {
      var def = typeof entries[i] === "string" ? findAction(content, entries[i]) : entries[i];
      if (!isPlainObject(def) || typeof def.id !== "string") continue;
      if (def.hidden) continue;
      if (def.oneTime && actionWasUsed(state, def.id)) continue;
      if (def.phase && def.phase !== getPhase(state)) continue;
      if (!checkRequires(state, def.requires)) continue;
      if (out.indexOf(def.id) === -1) out.push(def.id);
    }
    return out;
  }

  /**
   * 行動を 1 つ実行する。
   *
   * content の定義（requires / effects / desc / goto / consume / oneTime / puzzle）を
   * 評価し、時間・フラグ・所持品などをプログラム側で適用して新しい state を返す。
   * 行動として成立した場合は ok=true（パズルの正誤は event.puzzle.ok で示す）。
   *
   * @param {{content: Object}} ctx コンテンツ。
   * @param {Object} state 状態。
   * @param {string} actionId 行動 ID。
   * @param {Object} [payload] パズル入力などの追加データ。
   * @returns {{state: Object, ok: boolean, event: (Object|undefined), error: (string|undefined)}} 結果。
   */
  function performAction(ctx, state, actionId, payload) {
    if (!isPlainObject(state)) return { state: state, ok: false, error: "invalid-state" };
    var content = ctx && ctx.content ? ctx.content : {};
    var def = findAction(content, actionId);
    if (!def) return { state: state, ok: false, error: "unknown-action" };
    var id = typeof def.id === "string" ? def.id : actionId;
    if (def.oneTime && actionWasUsed(state, id)) return { state: state, ok: false, error: "one-time" };
    if (def.phase && def.phase !== getPhase(state)) return { state: state, ok: false, error: "phase" };
    if (!checkRequires(state, def.requires)) return { state: state, ok: false, error: "requires" };
    var input = isPlainObject(payload) ? payload : {};
    var next = deepClone(state);
    var event = {
      type: "action",
      actionId: id,
      text: "",
      puzzle: null,
      goto: null,
      phase: null,
      nightEnd: false,
      nightEndReason: null,
      consumed: 0
    };
    var puzzleResult = def.puzzle ? applyPuzzle(ctx, next, def, input, id) : { ok: true, event: null };
    event.puzzle = puzzleResult.event || null;
    if (puzzleResult.ok && puzzleResult.intermediate !== true) {
      appendText(event, resolveActionText(state, def));
      applyEffects(next, def.effects, event, ctx, id);
      if (typeof def.goto === "string" && def.goto.length > 0) {
        next.scene = def.goto;
        event.goto = def.goto;
      }
      if (def.work !== undefined && def.work !== false) {
        addWorkDone(next, typeof def.work === "string" ? def.work : def.workId !== undefined ? def.workId : String(id).replace(/^work_/, ""));
      } else if (String(id).indexOf("work_") === 0) {
        addWorkDone(next, def.workId !== undefined ? def.workId : String(id).replace(/^work_/, ""));
      }
    } else if (!puzzleResult.ok && def.onFail !== undefined) {
      applyEffects(next, def.onFail, event, ctx, id);
    }
    if (def.consume === true) {
      next.clock += ACTION_MINUTES;
      next.turn += 1;
      event.consumed = ACTION_MINUTES;
    }
    next.log.push({ turn: next.turn, clock: next.clock, action: id, ok: puzzleResult.ok !== false });
    if (isExplorationUnlocked(next) && !isExplorationUnlocked(state)) event.phase = "explore";
    if (isNightOver(next)) {
      event.nightEnd = true;
      event.nightEndReason = next.clock >= NIGHT_END_CLOCK ? "clock" : "turn";
    }
    return { state: next, ok: true, event: event };
  }

  // ---- エンディング決定表 ----

  function pickEndingId(state) {
    var flags = state.flags || {};
    if (flagTruthy(flags, "f_shelf") && flagNumber(flags, "f_slips") === MAX_SLIPS && (state.loop || 1) >= 3) return "H";
    if (flagTruthy(flags, "f_mirror_name") && flagNumber(flags, "f_tape") >= 2) return "G";
    if (flagTruthy(flags, "f_gave_midori")) return "E";
    if (flagTruthy(flags, "f_sister_returned")) return "D";
    if (flagTruthy(flags, "f_manager_given")) return "F";
    if (flagNumber(flags, "f_tape") === 3 || (state.corrosion || 0) >= MAX_CORROSION) return "C";
    if (flagTruthy(flags, "f_hide")) return "B";
    return "A";
  }

  /**
   * パックの endingRules（順序付き {id, requires}）を評価し、無ければ組込みの決定表を使う。
   *
   * @param {Object} state 状態。
   * @param {Object} content パック。
   * @returns {string} エンディング ID。
   */
  function pickEndingIdFromContent(state, content) {
    var rules = content && Array.isArray(content.endingRules) ? content.endingRules : [];
    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      if (!isPlainObject(rule) || typeof rule.id !== "string" || rule.id.length === 0) continue;
      if (!checkRequires(state, rule.requires)) continue;
      return rule.id;
    }
    return pickEndingId(state);
  }

  /**
   * 夜の終了時のエンディングを決める。
   *
   * content.endingRules があれば優先順に評価し、無ければ決定表の優先順
   * （H→G→E→D→F→C→B→A）でちょうど 1 件を選ぶ。
   * タイトル・本文・ヒントは content.endings から取得する。
   *
   * @param {{content: Object}} ctx コンテンツ。
   * @param {Object} state 状態。
   * @returns {{state: Object, ending: Object}} ログを追記した状態とエンディング。
   */
  function resolveNightEnding(ctx, state) {
    var next = deepClone(state);
    var content = ctx && ctx.content ? ctx.content : {};
    var id = pickEndingIdFromContent(next, content);
    var source = content.endings && isPlainObject(content.endings[id]) ? content.endings[id] : null;
    var ending = source ? deepClone(source) : { id: id, title: id, body: "", hint: "" };
    if (ending.id === undefined) ending.id = id;
    if (ending.type === undefined) {
      var typeMap = isPlainObject(content.endingTypes) ? content.endingTypes : null;
      ending.type = (typeMap && typeMap[id]) || ENDING_TYPES[id] || ending.kind || "BAD";
    }
    next.log.push({ turn: next.turn, clock: next.clock, ending: id });
    return { state: next, ending: ending };
  }

  // ---- セーブ / メタ ----

  function normalizeSlot(slot) {
    if (slot === 1 || slot === 2 || slot === 3) return String(slot);
    if (slot === "1" || slot === "2" || slot === "3" || slot === "auto") return slot;
    return null;
  }

  function gameStamp(state) {
    var night = isInteger(state.night) ? state.night : 1;
    var clock = isFiniteNumber(state.clock) ? state.clock : START_CLOCK;
    return "第" + night + "夜 " + formatClock(clock);
  }

  /**
   * セーブスロットを文字列に変換する。
   *
   * @param {Object} state 保存する状態。
   * @param {(number|string)} slot スロット（1〜3 または "auto"）。
   * @param {string} label 表示ラベル。
   * @param {(number|string)} [savedAt] 保存時刻。省略時はゲーム内時刻から作る。
   * @returns {string} JSON 文字列。
   * @throws {TypeError} state か slot が不正な場合。
   * @throws {RangeError} 64 KiB を超える場合。
   */
  function serializeSlot(state, slot, label, savedAt) {
    var normalized = normalizeSlot(slot);
    if (normalized === null) throw new TypeError("invalid save slot");
    var check = validateState(state);
    if (!check.ok) throw new TypeError("invalid state: " + check.error);
    var wrapper = {
      slot: normalized,
      label: typeof label === "string" ? label : "",
      savedAt: savedAt === undefined ? gameStamp(state) : savedAt,
      state: deepClone(state)
    };
    var raw = JSON.stringify(wrapper);
    if (utf8Length(raw) > SAVE_LIMIT_BYTES) throw new RangeError("save slot exceeds 64 KiB");
    return raw;
  }

  /**
   * セーブスロットを検証して state を取り出す。
   *
   * 不正な JSON・ラッパー・サイズ超過・state 不整合は ok=false を返し、例外を投げない。
   *
   * @param {string} raw 保存された文字列。
   * @param {(number|string)} [slot] 期待するスロット。
   * @returns {{ok: boolean, state: (Object|undefined), error: (string|undefined)}} 結果。
   */
  function parseSlot(raw, slot) {
    if (raw === null || raw === undefined || raw === "") return { ok: false, error: "empty" };
    if (typeof raw !== "string") return { ok: false, error: "not-string" };
    if (utf8Length(raw) > SAVE_LIMIT_BYTES) return { ok: false, error: "too-large" };
    var data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      return { ok: false, error: "invalid-json" };
    }
    if (!isPlainObject(data)) return { ok: false, error: "invalid-wrapper" };
    var keys = Object.keys(data);
    for (var i = 0; i < keys.length; i++) {
      if (SAVE_KEYS.indexOf(keys[i]) === -1) return { ok: false, error: "invalid-wrapper" };
    }
    for (var j = 0; j < SAVE_KEYS.length; j++) {
      if (!(SAVE_KEYS[j] in data)) return { ok: false, error: "invalid-wrapper" };
    }
    var wrapperSlot = normalizeSlot(data.slot);
    var requested = slot === undefined || slot === null ? wrapperSlot : normalizeSlot(slot);
    if (wrapperSlot === null || requested === null || wrapperSlot !== requested) {
      return { ok: false, error: "slot-mismatch" };
    }
    if (typeof data.label !== "string") return { ok: false, error: "invalid-wrapper" };
    if (typeof data.savedAt !== "string" && !isFiniteNumber(data.savedAt)) {
      return { ok: false, error: "invalid-wrapper" };
    }
    var check = validateState(data.state);
    if (!check.ok) return { ok: false, error: "invalid-state:" + check.error };
    return { ok: true, state: data.state };
  }

  function normalizeMeta(raw) {
    var out = { loop: 1, slipsSeen: 0, tapePos: 0, seenEndings: [], seenVignettes: [], readLines: [] };
    if (!isPlainObject(raw)) return out;
    if (isInteger(raw.loop) && raw.loop >= 1) out.loop = raw.loop;
    if (isInteger(raw.slipsSeen)) out.slipsSeen = clamp(raw.slipsSeen, 0, MAX_SLIPS);
    if (isFiniteNumber(raw.tapePos) && raw.tapePos >= 0) out.tapePos = raw.tapePos;
    out.seenEndings = normalizeStringList(raw.seenEndings);
    out.seenVignettes = normalizeStringList(raw.seenVignettes);
    out.readLines = normalizeStringList(raw.readLines);
    return out;
  }

  /**
   * 周回メタを検証する。不正な値は空のメタとして扱う（例外を投げない）。
   *
   * @param {(string|Object|null)} raw 保存された JSON かオブジェクト。
   * @returns {Object} 正規化されたメタ。
   */
  function parseMeta(raw) {
    if (raw === null || raw === undefined || raw === "") return normalizeMeta(null);
    var data = raw;
    if (typeof raw === "string") {
      try {
        data = JSON.parse(raw);
      } catch (error) {
        return normalizeMeta(null);
      }
    }
    if (Array.isArray(data)) return normalizeMeta(null);
    return normalizeMeta(data);
  }

  /**
   * 到達したエンディングをメタへ記録し、周回数を進める。
   *
   * 1 夜の終了につき 1 回呼ぶ。seenEndings は重複しない。
   *
   * @param {Object} meta 現在のメタ。
   * @param {string} endingId 到達したエンディング ID。
   * @returns {Object} 新しいメタ。
   */
  function mergeMeta(meta, endingId) {
    var out = normalizeMeta(meta);
    if (typeof endingId === "string" && endingId.length > 0) {
      if (out.seenEndings.indexOf(endingId) === -1) out.seenEndings.push(endingId);
      out.loop = out.loop + 1;
    }
    return out;
  }

  /**
   * メタを JSON 文字列にする。
   *
   * @param {Object} meta メタ。
   * @returns {string} JSON 文字列。
   */
  function serializeMeta(meta) {
    return JSON.stringify(normalizeMeta(meta));
  }

  /**
   * 次の夜の状態を作る。
   *
   * 物理フラグ・所持品・侵蝕は初期化し、loop・tapePos・予約票（slipsSeen）は引き継ぐ。
   * seenEndings・既読行はメタ側に残る（この関数はメタを変更しない）。
   *
   * @param {Object} meta 現在のメタ。
   * @param {number} [seed=1] 次の夜のシード。
   * @returns {Object} 新しい state。
   */
  function startNextNight(meta, seed) {
    var normalized = typeof meta === "string" ? parseMeta(meta) : normalizeMeta(meta);
    return createNewGame(seed, normalized);
  }

  return {
    createNewGame: createNewGame,
    moveTo: moveTo,
    performAction: performAction,
    availableActions: availableActions,
    resolveNightEnding: resolveNightEnding,
    parseSlot: parseSlot,
    serializeSlot: serializeSlot,
    parseMeta: parseMeta,
    mergeMeta: mergeMeta,
    serializeMeta: serializeMeta,
    startNextNight: startNextNight,
    hash: hash,
    getPhase: getPhase,
    isNightOver: isNightOver,
    formatClock: formatClock
  };
});

(function () {
  "use strict";

  /* ---------- Constants ---------- */

  var PHASES = {
    TITLE: "title",
    MORNING: "morning",
    ACTION: "action",
    DIALOGUE: "dialogue",
    MATCH: "match",
    NIGHT: "night",
    ENDING: "ending"
  };

  var SAVE_SLOT_KEYS = {
    "1": "part1_sample_game_save_v2",
    "2": "part1_sample_game_save_slot2",
    "3": "part1_sample_game_save_slot3",
    auto: "part1_sample_game_save_auto"
  };
  var SAVE_SLOT_ORDER = ["1", "2", "3", "auto"];
  var SAVE_SLOT_LABELS = { "1": "スロット1", "2": "スロット2", "3": "スロット3", auto: "オート" };
  var META_KEY = "part1_meta_v1";
  var SETTINGS_KEY = "part1_settings_v1";
  var BACKLOG_KEY = "part1_backlog_v1";
  var LEGACY_COLLECTION_KEY = "part1_sample_collection_v1";
  var SAVE_RAW_MAX_BYTES = 256 * 1024;

  var TEXT_SPEED_MS = { instant: 0, fast: 9, normal: 20, slow: 36 };
  var TEXT_SPEEDS = ["instant", "fast", "normal", "slow"];
  var FONT_SCALES = ["s", "m", "l"];
  var MOTION_MODES = ["auto", "on", "off"];

  var POSITIONS = ["left", "center", "right"];
  var MAX_STAGE_NPCS = 3;
  var TOAST_MS = 2600;
  var MAX_DAY_DISPLAY = 5;
  var SR_LIVE_MAX = 4;
  var GAUGE_A11Y_INTERVAL_MS = 100;
  var AUTO_ADVANCE_MS = 1250;
  var SKIP_ADVANCE_MS = 70;
  var ENDING_STEP_MS = 2400;

  /* ウォッチ（自動再生）の演出定数。ルール数値は RULES を参照する。 */
  var WATCH_POLL_MS = 120;
  var WATCH_ADVANCE_MS = 600;
  var WATCH_ACTION_DELAY_MS = 350;
  var WATCH_STRATEGY_DELAY_MS = 450;
  var WATCH_MATCH_TIMING_MS = 700;
  var WATCH_MATCH_RESULT_MS = 900;
  var WATCH_ENDING_MS = 8000;
  var WATCH_REST_STAMINA = 30;
  var WATCH_ACCURACY_BASE = 60;
  var WATCH_ACCURACY_SPAN = 36;

  var CHAR_COLORS = {
    player: "#38bdf8",
    minato: "#60a5fa",
    sena: "#f472b6",
    akagi: "#f97316",
    kurogane_jr: "#a5b4fc"
  };
  var FALLBACK_COLORS = ["#facc15", "#34d399", "#c084fc", "#fb7185", "#94a3b8"];
  var GOAL_LABELS = { talk: "交流", practice: "練習", gear: "整備" };
  var STAT_LABELS = { skill: "実力", stamina: "体力", funds: "資金", gearLv: "機体Lv" };
  var LOG_TYPE_LABELS = { story: "物語", fieldTalk: "会話", action: "行動", match: "試合", world: "世界", arc: "アーク", ending: "終幕" };
  var STRATEGY_FALLBACK = { attack: "攻め", guard: "守り", bond: "連携" };
  var STRATEGY_HINTS = {
    attack: "パワーを伸ばす攻めの作戦。",
    guard: "安定を重視して守る作戦。",
    bond: "仲間との絆を力に変える作戦。"
  };
  var MATCH_FALLBACK = { region: "地区予選", semi: "準決勝", final: "決勝" };
  var BRACKET_LABELS = { pending: "未消化", won: "突破", lost: "敗退" };
  var SUPPORT_LABELS = {
    minato_command: "采配",
    sena_heal: "手当て",
    akagi_spirit: "気合",
    kurogane_analyze: "解析"
  };
  var ENDING_STEPS = ["stamp", "title", "epilogue", "collection", "confetti"];
  var ENDING_STEP_LABELS = {
    stamp: "結果",
    title: "称号",
    epilogue: "後日談",
    collection: "回収帳",
    confetti: "祝福"
  };
  var ENCOUNTER_KIND_LABELS = {
    rivalry: "すれ違い",
    bond: "意気投合",
    drama: "ドラマ",
    event: "出来事",
    arc: "変化",
    move: "移動"
  };
  var ENCOUNTER_DISPLAY_MAX = 5;

  /* LLM 連携。UI 固有設定は engine 所有の part1_settings_v1 と分けて保存する。 */
  var UI_SETTINGS_KEY = "part1_ui_settings_v1";
  var DEFAULT_LLM_ENDPOINT = "http://127.0.0.1:1234/v1";
  var DEFAULT_LLM_MODEL = "local-model";
  var LLM_TIMEOUT_MS = 15000;
  var LLM_RETRY_TICKS = 3;
  var LLM_RESPONSE_MAX_CHARS = 256 * 1024;
  var INTENT_KINDS = ["seek", "support", "rival", "avoid", "practice", "rest"];
  var INTENT_SYSTEM_PROMPT =
    "あなたは次のキャラクターとして、この時間帯に何をするか1つ選んでください。" +
    "出力はJSONのみ（例: {\"kind\":\"seek\",\"target\":\"sena\"}）。" +
    "kind は seek/support/rival/avoid/practice/rest、target は他のNPC ID（practice/rest は null）。" +
    "説明文は付けないでください。";

  /* 場所ごとの立ち位置スロット（x 位置 %）。同じ場所でも並びが変わる。 */
  var PLACE_STAGE_SLOTS = {
    "部室": [16, 50, 84],
    "アリーナ控室": [22, 50, 78],
    "ゲーセン": [12, 44, 80],
    "屋上": [30, 55, 79],
    "商店街": [10, 50, 90]
  };

  /* ---------- Data / engine ---------- */

  var data = (typeof window !== "undefined" && window.PART1_GAME_DATA) ? window.PART1_GAME_DATA : null;
  var content = (typeof window !== "undefined" && window.PART1_GAME_CONTENT) ? window.PART1_GAME_CONTENT : null;
  var cast = (typeof window !== "undefined" && window.PART1_GAME_CAST) ? window.PART1_GAME_CAST : {};
  var endings = normalizeEndings((typeof window !== "undefined" && window.PART1_GAME_ENDINGS) ? window.PART1_GAME_ENDINGS : null);
  var engine = (typeof window !== "undefined" && window.PART1_ENGINE) ? window.PART1_ENGINE : null;
  var RULES = (engine && engine.RULES) ? engine.RULES : null;
  var engineV3 = !!(engine && (typeof engine.resolveEnding === "function" ||
    typeof engine.parseMeta === "function" ||
    (engine.RULES && typeof engine.RULES.SAVE_SLOTS === "number")));

  var READ_LINES_MAX = (RULES && RULES.READ_LINES_MAX) ? RULES.READ_LINES_MAX : 5000;
  var BACKLOG_MAX = (RULES && RULES.BACKLOG_MAX) ? RULES.BACKLOG_MAX : 200;

  /* ---------- Mutable state ---------- */

  var state = null;
  var meta = emptyMeta();
  var settings = defaultSettings();
  var backlog = [];
  var metaDirty = false;
  var dom = {};
  var characters = [];
  var charById = {};
  var axes = [];
  var playerId = "player";
  var phase = PHASES.TITLE;
  var currentScreen = null;
  var dialogue = null;
  var matchSession = null;
  var workSession = null;
  var busy = false;
  var currentAxis = "affinity";
  var morningTick = -1;
  var nightTick = -1;
  var placePickerOpen = false;
  var lastStagePlace = null;
  var toastTimer = null;
  var floatIndex = 0;
  var endingDone = false;
  var endingSeq = null;
  var modalStack = [];
  var galleryReturnScreen = "title";
  var autoTimer = null;
  var skipTimer = null;
  var supportBannerTimer = null;
  var vsCutinTimer = null;
  var impactTimer = null;
  var lastTimelineAnnounce = "";
  var metaCorruptNotified = false;
  var watch = null;
  var uiSettings = defaultUiSettings();
  var llmRequestToken = 0;
  var llmAbortController = null;
  var llmCooldownUntilTick = -1;
  var llmIntentsApplied = false;
  var llmPending = false;
  var llmBusy = false;
  var llmCancelled = false;
  var llmPreparedTick = -1;

  /* ---------- Small helpers ---------- */

  function $(id) {
    return document.getElementById(id);
  }

  function make(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function clear(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function clamp(n, min, max) {
    var v = Number(n);
    if (!isFinite(v)) return min;
    if (v < min) return min;
    if (v > max) return max;
    return v;
  }

  function isPlainObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function safeFocus(el) {
    if (!el || typeof el.focus !== "function") return;
    try {
      el.focus({ preventScroll: true });
    } catch (err) {
      el.focus();
    }
  }

  function nowMs() {
    if (window.performance && typeof window.performance.now === "function") return window.performance.now();
    return Date.now();
  }

  function formatSigned(n) {
    var v = Number(n) || 0;
    return (v > 0 ? "+" : "") + String(v);
  }

  function formatMoney(n) {
    var v = Number(n);
    if (!isFinite(v)) v = 0;
    return "¥" + Math.round(v).toLocaleString("ja-JP");
  }

  function formatNumber(n) {
    if (typeof n !== "number" || !isFinite(n)) return "-";
    return String(Math.round(n * 10) / 10);
  }

  function utf8Length(text) {
    try {
      if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(String(text)).length;
    } catch (err) {
      /* 概算へ */
    }
    return String(text).length * 2;
  }

  function reducedMotion() {
    if (settings.reducedMotion === "on") return true;
    if (settings.reducedMotion === "off") return false;
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (err) {
      return false;
    }
  }

  /* ---------- Data helpers ---------- */

  function normalizeEndings(raw) {
    var out = { registry: {}, cards: {}, galleryHints: {}, vignettes: [] };
    if (!isPlainObject(raw)) return out;
    if (isPlainObject(raw.registry)) out.registry = raw.registry;
    if (isPlainObject(raw.cards)) out.cards = raw.cards;
    if (isPlainObject(raw.galleryHints)) out.galleryHints = raw.galleryHints;
    if (Array.isArray(raw.vignettes)) out.vignettes = raw.vignettes;
    return out;
  }

  function makeCtx() {
    return { data: data, content: content, cast: cast, endings: endings, meta: meta };
  }

  function callEngine(name, v3Args, v2Args) {
    var fn = engine && engine[name];
    if (typeof fn !== "function") return null;
    return fn.apply(engine, engineV3 ? v3Args : v2Args);
  }

  function legacyCollection() {
    return { cards: meta.cards.slice(), titles: meta.titles.slice(), clears: meta.clears };
  }

  function buildCharacterIndex() {
    characters = [];
    charById = {};
    var raw = (data && data.characters) ? data.characters : null;
    if (!raw) return;
    var list = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (typeof raw === "object") {
      list = Object.keys(raw).map(function (key) {
        var ch = raw[key];
        if (ch && !ch.id) ch.id = key;
        return ch;
      });
    }
    list.forEach(function (ch) {
      if (!ch || !ch.id) return;
      characters.push(ch);
      charById[ch.id] = ch;
    });
    for (var i = 0; i < characters.length; i += 1) {
      if (characters[i].isPlayer) {
        playerId = characters[i].id;
        break;
      }
    }
    if (!charById[playerId] && characters.length > 0) playerId = characters[0].id;
  }

  function charName(id) {
    if (id === "narrator") return "ナレーター";
    var ch = charById[id];
    return (ch && ch.name) ? ch.name : String(id === undefined || id === null ? "" : id);
  }

  function charIndex(id) {
    for (var i = 0; i < characters.length; i += 1) {
      if (characters[i].id === id) return i;
    }
    return -1;
  }

  function charColor(id) {
    if (CHAR_COLORS[id]) return CHAR_COLORS[id];
    var idx = charIndex(id);
    return FALLBACK_COLORS[(idx < 0 ? 0 : idx) % FALLBACK_COLORS.length];
  }

  function charInitial(id) {
    var name = charName(id);
    return name ? name.charAt(0) : "?";
  }

  function npcIds() {
    var out = [];
    characters.forEach(function (ch) {
      if (!ch || !ch.id) return;
      if (ch.id === playerId || ch.isPlayer) return;
      out.push(ch.id);
    });
    return out;
  }

  function axisLabel(axisKey) {
    for (var i = 0; i < axes.length; i += 1) {
      if (axes[i] && axes[i].key === axisKey) return axes[i].label || axes[i].key;
    }
    return String(axisKey || "");
  }

  function axisGlyph(axisKey) {
    if (axisKey === "trust") return "⛨";
    if (axisKey === "romance") return "★";
    return "♥";
  }

  function moodClass(mood) {
    if (mood === "上機嫌") return "mood-up";
    if (mood === "不機嫌") return "mood-down";
    return "mood-calm";
  }

  function slots() {
    return (data && Array.isArray(data.slots) && data.slots.length) ? data.slots : ["午前"];
  }

  function pseudoState(tick) {
    return { tick: Math.max(0, Number(tick) || 0) };
  }

  function formatTick(tick) {
    var pseudo = pseudoState(tick);
    try {
      return engine.dayLabel(data, pseudo) + " " + engine.slotLabel(data, pseudo);
    } catch (err) {
      return "";
    }
  }

  function finalMatchDone() {
    var bracket = (state && state.bracket) ? state.bracket : {};
    return bracket.final !== undefined && bracket.final !== "pending";
  }

  function hasEnded() {
    if (!state) return false;
    if (state.endingKey !== undefined && state.endingKey !== null) return true;
    return !!state.ending;
  }

  function isEpilogueMode() {
    if (!state) return false;
    return !!(hasEnded() || finalMatchDone());
  }

  function isStoryOnlyMode() {
    if (!state) return false;
    return !!(state.forceStory || hasEnded() || finalMatchDone());
  }

  function headerDayLabel() {
    if (!state) return "";
    if (isEpilogueMode()) return "エピローグ";
    try {
      var label = engine.dayLabel(data, state);
      var number = parseInt(label, 10);
      if (isFinite(number) && number > MAX_DAY_DISPLAY) return "エピローグ";
      return label;
    } catch (err) {
      return "";
    }
  }

  /* ---------- Meta (read lines / endings / clears) ---------- */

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

  function uniqueStrings(list, maxLen, maxItems) {
    var out = [];
    var seen = {};
    if (!Array.isArray(list)) return out;
    list.forEach(function (item) {
      if (typeof item !== "string" || !item || item.length > maxLen || seen[item]) return;
      if (out.length >= maxItems) return;
      seen[item] = true;
      out.push(item);
    });
    return out;
  }

  function normalizeMetaLocal(raw) {
    var out = emptyMeta();
    if (!isPlainObject(raw)) return out;
    out.seenEndings = uniqueStrings(raw.seenEndings, 100, 100);
    out.seenVignettes = uniqueStrings(raw.seenVignettes, 100, 100);
    out.readLineIds = uniqueStrings(raw.readLineIds, 8, READ_LINES_MAX).filter(function (id) {
      return /^[0-9a-f]{8}$/.test(id);
    });
    var clears = Number(raw.clears);
    out.clears = isFinite(clears) ? Math.max(0, Math.min(100000, Math.floor(clears))) : 0;
    out.cards = uniqueStrings(raw.cards, 100, 100);
    out.titles = uniqueStrings(raw.titles, 100, 100);
    out.hiddenLinesSeen = uniqueStrings(raw.hiddenLinesSeen, 100, 100);
    if (isPlainObject(raw.secretsOpened)) {
      Object.keys(raw.secretsOpened).forEach(function (id) {
        var ch = charById[id];
        if (!ch || ch.isPlayer) return;
        var value = raw.secretsOpened[id];
        if (typeof value !== "number" || !isFinite(value)) return;
        out.secretsOpened[id] = Math.max(0, Math.min(3, Math.floor(value)));
      });
    }
    return out;
  }

  function evacuateMeta(raw) {
    try {
      window.localStorage.setItem(META_KEY + ".corrupt", raw);
      window.localStorage.removeItem(META_KEY);
    } catch (err) {
      /* 退避できなくても続行 */
    }
    if (!metaCorruptNotified) {
      metaCorruptNotified = true;
      toast("回収データが壊れていたため退避しました（" + META_KEY + ".corrupt）。新しい回収帳で再開します。", "bad");
    }
  }

  function readMeta() {
    var raw = readRawStorage(META_KEY);
    if (raw === null || raw === undefined || raw === "") return emptyMeta();
    var parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      parsed = null;
    }
    var valid = isPlainObject(parsed);
    if (valid) {
      var allowed = {
        seenEndings: 1, seenVignettes: 1, readLineIds: 1, clears: 1,
        cards: 1, titles: 1, secretsOpened: 1, hiddenLinesSeen: 1
      };
      valid = Object.keys(parsed).every(function (key) { return allowed[key] === 1; });
    }
    if (!valid) {
      evacuateMeta(raw);
      return emptyMeta();
    }
    if (engineV3 && typeof engine.parseMeta === "function") {
      try {
        return normalizeMetaLocal(engine.parseMeta(raw));
      } catch (err) {
        /* ローカル正規化へ */
      }
    }
    return normalizeMetaLocal(parsed);
  }

  function saveMeta() {
    metaDirty = false;
    try {
      var raw = (engineV3 && typeof engine.serializeMeta === "function")
        ? engine.serializeMeta(meta)
        : JSON.stringify(meta);
      if (typeof raw === "string") window.localStorage.setItem(META_KEY, raw);
    } catch (err) {
      /* 保存できなくても進行は止めない */
    }
  }

  function flushMeta() {
    if (metaDirty) saveMeta();
  }

  function migrateLegacyCollection() {
    if (readRawStorage(META_KEY) !== null) return;
    var raw = readRawStorage(LEGACY_COLLECTION_KEY);
    if (!raw) return;
    var parsed = null;
    if (engine && typeof engine.isValidCollection === "function") {
      var valid = false;
      try {
        valid = !!engine.isValidCollection(raw);
      } catch (err) {
        valid = false;
      }
      if (!valid) return;
      try {
        parsed = engine.parseCollection(raw);
      } catch (err) {
        parsed = null;
      }
    } else {
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        return;
      }
      if (!isPlainObject(parsed) || !Array.isArray(parsed.cards) || !Array.isArray(parsed.titles)) return;
    }
    if (!isPlainObject(parsed)) return;
    meta = normalizeMetaLocal({
      seenEndings: [],
      seenVignettes: [],
      readLineIds: [],
      clears: parsed.clears,
      cards: parsed.cards,
      titles: parsed.titles,
      secretsOpened: {},
      hiddenLinesSeen: []
    });
    saveMeta();
  }

  function fnv1aHex(text) {
    var h = 0x811c9dc5;
    var source = String(text);
    for (var i = 0; i < source.length; i += 1) {
      h ^= source.charCodeAt(i);
      h = (h * 0x01000193) >>> 0;
    }
    return ("0000000" + h.toString(16)).slice(-8);
  }

  function lineIdFor(speaker, text) {
    return fnv1aHex(String(speaker || "narrator") + "\u0000" + String(text || ""));
  }

  function isLineRead(id) {
    return !!(id && meta.readLineIds && meta.readLineIds.indexOf(id) !== -1);
  }

  function recordReadLine(id) {
    if (!id || isLineRead(id)) return;
    meta.readLineIds.push(id);
    if (meta.readLineIds.length > READ_LINES_MAX) {
      meta.readLineIds.splice(0, meta.readLineIds.length - READ_LINES_MAX);
    }
    metaDirty = true;
  }

  /* ---------- Settings ---------- */

  function defaultSettings() {
    return {
      volume: 70,
      muted: false,
      textSpeed: "normal",
      auto: false,
      skipRead: false,
      fontScale: "m",
      reducedMotion: "auto"
    };
  }

  function normalizeSettingsLocal(raw) {
    var out = defaultSettings();
    if (!isPlainObject(raw)) return out;
    if (typeof raw.volume === "number" && isFinite(raw.volume)) out.volume = Math.max(0, Math.min(100, Math.round(raw.volume)));
    if (typeof raw.muted === "boolean") out.muted = raw.muted;
    if (typeof raw.auto === "boolean") out.auto = raw.auto;
    if (typeof raw.skipRead === "boolean") out.skipRead = raw.skipRead;
    if (TEXT_SPEEDS.indexOf(raw.textSpeed) !== -1) out.textSpeed = raw.textSpeed;
    if (FONT_SCALES.indexOf(raw.fontScale) !== -1) out.fontScale = raw.fontScale;
    if (MOTION_MODES.indexOf(raw.reducedMotion) !== -1) out.reducedMotion = raw.reducedMotion;
    return out;
  }

  function readSettings() {
    var raw = readRawStorage(SETTINGS_KEY);
    if (!raw) return defaultSettings();
    if (engineV3 && typeof engine.parseSettings === "function") {
      try {
        return normalizeSettingsLocal(engine.parseSettings(raw));
      } catch (err) {
        /* ローカルへ */
      }
    }
    try {
      return normalizeSettingsLocal(JSON.parse(raw));
    } catch (err) {
      return defaultSettings();
    }
  }

  function saveSettings() {
    try {
      var raw = (engineV3 && typeof engine.serializeSettings === "function")
        ? engine.serializeSettings(settings)
        : JSON.stringify(settings);
      if (typeof raw === "string") window.localStorage.setItem(SETTINGS_KEY, raw);
    } catch (err) {
      /* 設定を保存できなくても進行は止めない */
    }
  }

  function applySettings() {
    document.documentElement.setAttribute("data-font-scale", settings.fontScale);
    document.documentElement.setAttribute("data-motion", reducedMotion() ? "reduce" : "full");
    syncMuteButton();
    syncDialogueToggles();
  }

  function updateSetting(key, value) {
    settings[key] = value;
    saveSettings();
    applySettings();
  }

  /* ---------- UI 固有設定（LLM 連携。engine の設定キーとは分離） ---------- */

  function defaultUiSettings() {
    return {
      llmIntents: false,
      llmEndpoint: DEFAULT_LLM_ENDPOINT,
      llmModel: DEFAULT_LLM_MODEL
    };
  }

  function normalizeUiSettings(raw) {
    var out = defaultUiSettings();
    if (!isPlainObject(raw)) return out;
    if (typeof raw.llmIntents === "boolean") out.llmIntents = raw.llmIntents;
    if (typeof raw.llmEndpoint === "string" && raw.llmEndpoint.trim()) {
      out.llmEndpoint = raw.llmEndpoint.trim().slice(0, 200);
    }
    if (typeof raw.llmModel === "string" && raw.llmModel.trim()) {
      out.llmModel = raw.llmModel.trim().slice(0, 100);
    }
    return out;
  }

  function readUiSettings() {
    var raw = readRawStorage(UI_SETTINGS_KEY);
    if (!raw) return defaultUiSettings();
    try {
      return normalizeUiSettings(JSON.parse(raw));
    } catch (err) {
      return defaultUiSettings();
    }
  }

  function saveUiSettings() {
    try {
      window.localStorage.setItem(UI_SETTINGS_KEY, JSON.stringify(uiSettings));
    } catch (err) {
      /* 保存できなくてもゲームは続ける */
    }
  }

  /* ---------- Storage / save slots ---------- */

  function readRawStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function writeRawStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (err) {
      return false;
    }
  }

  function removeRawStorage(key) {
    try {
      window.localStorage.removeItem(key);
      return true;
    } catch (err) {
      return false;
    }
  }

  function parseSlotRaw(slotKey, raw) {
    if (raw === null || raw === undefined || raw === "") return { status: "empty", slot: slotKey };
    if (utf8Length(raw) > SAVE_RAW_MAX_BYTES) return { status: "corrupt", slot: slotKey, raw: raw };
    var parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return { status: "corrupt", slot: slotKey, raw: raw };
    }
    if (isPlainObject(parsed) && ("state" in parsed || "slot" in parsed)) {
      var keys = Object.keys(parsed).sort();
      if (keys.join(",") !== "label,savedAt,slot,state") return { status: "corrupt", slot: slotKey, raw: raw };
      if (String(parsed.slot) !== String(slotKey)) return { status: "corrupt", slot: slotKey, raw: raw };
      if (typeof parsed.label !== "string" || parsed.label.length > 100) return { status: "corrupt", slot: slotKey, raw: raw };
      if (typeof parsed.savedAt !== "string" || parsed.savedAt.length > 40) return { status: "corrupt", slot: slotKey, raw: raw };
      var wrapped = null;
      try {
        wrapped = engine.deserializeState(data, parsed.state);
      } catch (err) {
        wrapped = null;
      }
      if (!wrapped || !wrapped.ok || !wrapped.state) return { status: "corrupt", slot: slotKey, raw: raw };
      return {
        status: "ok",
        slot: slotKey,
        label: parsed.label,
        savedAt: parsed.savedAt,
        state: wrapped.state,
        legacy: false
      };
    }
    if (slotKey !== "1") return { status: "corrupt", slot: slotKey, raw: raw };
    var legacy = null;
    try {
      legacy = engine.deserializeState(data, raw);
    } catch (err) {
      legacy = null;
    }
    if (!legacy || !legacy.ok || !legacy.state) return { status: "corrupt", slot: slotKey, raw: raw };
    return {
      status: "ok",
      slot: "1",
      label: "旧セーブ",
      savedAt: "",
      state: legacy.state,
      legacy: true
    };
  }

  function readSlot(slotKey) {
    return parseSlotRaw(slotKey, readRawStorage(SAVE_SLOT_KEYS[slotKey]));
  }

  function readAllSlots() {
    var out = {};
    SAVE_SLOT_ORDER.forEach(function (key) {
      out[key] = readSlot(key);
    });
    return out;
  }

  function latestSlotInfo() {
    var slots = readAllSlots();
    var best = null;
    SAVE_SLOT_ORDER.forEach(function (key) {
      var info = slots[key];
      if (!info || info.status !== "ok") return;
      if (!best) {
        best = info;
        return;
      }
      var a = info.savedAt || "";
      var b = best.savedAt || "";
      if (a > b) best = info;
    });
    return best;
  }

  function slotLabelForState(snapshot) {
    try {
      var place = (snapshot.locations && snapshot.locations[snapshot.playerId]) || "";
      var text = engine.dayLabel(data, snapshot) + " " + engine.slotLabel(data, snapshot) + (place ? "・" + place : "");
      return text.slice(0, 100);
    } catch (err) {
      return "セーブデータ";
    }
  }

  /* 保存前の安全化: log / lastEffects / world.log を RULES 上限へ切り詰めたコピーを返す。
     元の state は変更しない（画面表示中の履歴を壊さない）。 */
  function trimStateForSave(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return snapshot;
    var next = snapshot;
    var copied = false;
    function copyTop() {
      if (copied) return;
      copied = true;
      next = {};
      Object.keys(snapshot).forEach(function (key) { next[key] = snapshot[key]; });
    }
    function maxOf(key) {
      return (RULES && typeof RULES[key] === "number") ? RULES[key] : null;
    }
    var logMax = maxOf("LOG_MAX");
    if (logMax !== null && Array.isArray(next.log) && next.log.length > logMax) {
      copyTop();
      next.log = next.log.slice(next.log.length - logMax);
    }
    var effectsMax = maxOf("LAST_EFFECTS_MAX");
    if (effectsMax !== null && Array.isArray(next.lastEffects) && next.lastEffects.length > effectsMax) {
      copyTop();
      next.lastEffects = next.lastEffects.slice(next.lastEffects.length - effectsMax);
    }
    var worldMax = maxOf("WORLD_LOG_MAX");
    if (worldMax !== null && next.world && Array.isArray(next.world.log) && next.world.log.length > worldMax) {
      copyTop();
      var world = {};
      Object.keys(next.world).forEach(function (key) { world[key] = next.world[key]; });
      world.log = next.world.log.slice(next.world.log.length - worldMax);
      next.world = world;
    }
    return next;
  }

  function writeSlot(slotKey, snapshot) {
    if (!snapshot) return false;
    var candidate = trimStateForSave(snapshot);
    var stateMax = (RULES && typeof RULES.STATE_MAX_BYTES === "number") ? RULES.STATE_MAX_BYTES : 0;
    if (stateMax > 0 && engine && typeof engine.serializeState === "function") {
      var serialized = null;
      try {
        serialized = engine.serializeState(candidate);
      } catch (err) {
        serialized = null;
      }
      if (typeof serialized !== "string" || utf8Length(serialized) > stateMax) {
        toast("セーブサイズが上限を超えたため保存できません（ログ/履歴を整理してください）。", "bad");
        sfx.fail();
        return false;
      }
    }
    var wrapper = {
      slot: slotKey === "auto" ? "auto" : Number(slotKey),
      label: slotLabelForState(candidate),
      savedAt: new Date().toISOString(),
      state: candidate
    };
    var raw = null;
    try {
      raw = JSON.stringify(wrapper);
    } catch (err) {
      raw = null;
    }
    if (!raw || utf8Length(raw) > SAVE_RAW_MAX_BYTES) {
      toast("セーブデータが大きすぎるため保存できませんでした。", "bad");
      return false;
    }
    if (!writeRawStorage(SAVE_SLOT_KEYS[slotKey], raw)) {
      toast("この環境ではセーブできません（ストレージ不可）。", "bad");
      return false;
    }
    return true;
  }

  function autoSave() {
    if (!state) return;
    writeSlot("auto", state);
  }

  function deleteSlot(slotKey) {
    var label = SAVE_SLOT_LABELS[slotKey] || slotKey;
    var confirmed = true;
    try {
      confirmed = window.confirm(label + "のセーブデータを削除します。よろしいですか？（元に戻せません）");
    } catch (err) {
      confirmed = true;
    }
    if (!confirmed) return;
    removeRawStorage(SAVE_SLOT_KEYS[slotKey]);
    sfx.fail();
    toast(label + "を削除しました。");
    renderSaveSlots();
    updateTitleScreen();
  }

  /* ---------- Audio (Web Audio synthesis only) ---------- */

  var audio = null;

  function ensureAudio() {
    if (settings.muted || settings.volume <= 0) return null;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      if (!audio) audio = new Ctx();
      if (audio.state === "suspended" && typeof audio.resume === "function") audio.resume();
      return audio;
    } catch (err) {
      return null;
    }
  }

  function masterGain() {
    if (settings.muted) return 0;
    return Math.max(0, Math.min(100, settings.volume)) / 100;
  }

  function beep(freq, duration, wave, volume, offset) {
    var master = masterGain();
    if (master <= 0) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var start = ctx.currentTime + (offset || 0);
      osc.type = wave || "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, (volume || 0.05) * master), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    } catch (err) {
      /* 効果音の失敗でゲームを止めない */
    }
  }

  var sfx = {
    ui: function () { beep(560, 0.035, "square", 0.03); },
    text: function () { beep(780, 0.018, "sine", 0.012); },
    success: function () { beep(660, 0.1, "triangle", 0.06); beep(990, 0.16, "triangle", 0.05, 0.09); },
    fail: function () { beep(330, 0.12, "sawtooth", 0.05); beep(220, 0.2, "sawtooth", 0.04, 0.11); },
    relationUp: function () { beep(880, 0.16, "sine", 0.05); beep(1320, 0.24, "sine", 0.035, 0.08); },
    relationDown: function () { beep(392, 0.16, "sine", 0.045); beep(262, 0.26, "sine", 0.035, 0.1); },
    chapter: function () { beep(523, 0.18, "triangle", 0.05); beep(659, 0.18, "triangle", 0.05, 0.14); beep(784, 0.26, "triangle", 0.05, 0.28); },
    matchGood: function () { beep(740, 0.08, "square", 0.05); beep(1110, 0.12, "square", 0.04, 0.06); },
    matchBad: function () { beep(220, 0.14, "square", 0.05); },
    perfect: function () { beep(1046, 0.08, "triangle", 0.06); beep(1318, 0.08, "triangle", 0.06, 0.07); beep(1568, 0.2, "triangle", 0.06, 0.14); },
    support: function () { beep(440, 0.14, "sine", 0.05); beep(660, 0.14, "sine", 0.05, 0.12); beep(880, 0.22, "sine", 0.05, 0.24); },
    win: function () { beep(523, 0.14, "triangle", 0.06); beep(659, 0.14, "triangle", 0.06, 0.12); beep(784, 0.14, "triangle", 0.06, 0.24); beep(1046, 0.32, "triangle", 0.06, 0.36); },
    lose: function () { beep(392, 0.2, "sine", 0.05); beep(311, 0.2, "sine", 0.05, 0.18); beep(233, 0.34, "sine", 0.05, 0.36); },
    ending: function () { beep(523, 0.22, "sine", 0.05); beep(659, 0.22, "sine", 0.05, 0.18); beep(784, 0.22, "sine", 0.05, 0.36); beep(1046, 0.5, "sine", 0.05, 0.54); },
    stamp: function () { beep(180, 0.1, "square", 0.07); beep(90, 0.2, "square", 0.06, 0.02); },
    save: function () { beep(880, 0.07, "triangle", 0.05); beep(1174, 0.14, "triangle", 0.05, 0.07); },
    load: function () { beep(587, 0.09, "triangle", 0.05); beep(880, 0.16, "triangle", 0.05, 0.09); }
  };

  function syncMuteButton() {
    if (!dom.btnMute) return;
    dom.btnMute.setAttribute("aria-pressed", settings.muted ? "true" : "false");
    dom.btnMute.setAttribute("aria-label", settings.muted ? "消音中。クリックで音を出す" : "音あり。クリックで消音する");
    dom.btnMute.textContent = settings.muted ? "🔇" : "🔊";
  }

  function toggleMute() {
    updateSetting("muted", !settings.muted);
    if (!settings.muted) sfx.ui();
  }

  /* ---------- Toast / live region ---------- */

  function toast(message, tone) {
    if (!dom.toast) return;
    dom.toast.hidden = false;
    dom.toast.className = "toast" + (tone ? " toast-" + tone : "");
    dom.toast.textContent = String(message || "");
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      if (dom.toast) dom.toast.hidden = true;
      toastTimer = null;
    }, TOAST_MS);
  }

  function announceToSr(text) {
    if (!dom.srLive || !text) return;
    var item = make("p", "sr-live-line", String(text));
    dom.srLive.appendChild(item);
    while (dom.srLive.childNodes.length > SR_LIVE_MAX) {
      dom.srLive.removeChild(dom.srLive.firstChild);
    }
  }

  function setPhase(next) {
    phase = next;
    if (dom.app) dom.app.setAttribute("data-phase", next);
    if (state && typeof state === "object") state.phase = next;
  }

  /* ---------- Screens ---------- */

  function screenHeading(name) {
    var screen = null;
    if (name === "title") screen = dom.titleScreen;
    else if (name === "main") screen = dom.mainScreen;
    else if (name === "match") screen = dom.matchScreen;
    else if (name === "ending") screen = dom.endingScreen;
    else if (name === "gallery") screen = dom.galleryScreen;
    return screen ? screen.querySelector("h1, h2") : null;
  }

  function focusHeading(el) {
    if (!el) return;
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    safeFocus(el);
  }

  function showScreen(name) {
    if (dom.titleScreen) dom.titleScreen.hidden = name !== "title";
    if (dom.mainScreen) dom.mainScreen.hidden = name !== "main";
    if (dom.matchScreen) dom.matchScreen.hidden = name !== "match";
    if (dom.endingScreen) dom.endingScreen.hidden = name !== "ending";
    if (dom.galleryScreen) dom.galleryScreen.hidden = name !== "gallery";
    document.body.dataset.screen = name;
    var changed = currentScreen !== null && currentScreen !== name;
    currentScreen = name;
    if (changed) focusHeading(screenHeading(name));
  }

  /* ---------- Modal stack (focus trap / inert background) ---------- */

  var MODAL_IDS = ["menu-overlay", "settings-modal", "backlog-modal", "character-modal", "relationship-map", "save-modal"];

  function modalEl(id) {
    return $(id);
  }

  function isModalOpen(id) {
    return modalStack.indexOf(id) !== -1;
  }

  function topModalId() {
    return modalStack.length ? modalStack[modalStack.length - 1] : null;
  }

  function anyModalOpen() {
    return modalStack.length > 0;
  }

  function modalFocusables(el) {
    if (!el) return [];
    var nodes = el.querySelectorAll(
      "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
    );
    return Array.prototype.filter.call(nodes, function (node) {
      return !node.closest("[hidden]");
    });
  }

  function setInert(el, on) {
    if (!el) return;
    if (on) {
      if ("inert" in el) el.inert = true;
      else el.setAttribute("inert", "");
      el.setAttribute("aria-hidden", "true");
    } else {
      if ("inert" in el) el.inert = false;
      el.removeAttribute("inert");
      el.removeAttribute("aria-hidden");
    }
  }

  function syncModalInert() {
    if (!dom.app) return;
    var top = topModalId();
    Array.prototype.forEach.call(dom.app.children, function (child) {
      if (child === dom.toast || child === dom.srLive) {
        setInert(child, false);
        return;
      }
      setInert(child, !!top && child !== modalEl(top));
    });
  }

  function openModal(id, opener) {
    var el = modalEl(id);
    if (!el || isModalOpen(id)) return false;
    el.hidden = false;
    el.__opener = opener || document.activeElement;
    modalStack.push(id);
    syncModalInert();
    clearAdvanceTimers();
    var focusables = modalFocusables(el);
    safeFocus(focusables[0] || el);
    return true;
  }

  function closeModal(id) {
    var index = modalStack.indexOf(id);
    if (index === -1) return;
    modalStack.splice(index, 1);
    var el = modalEl(id);
    if (el) el.hidden = true;
    syncModalInert();
    var opener = el ? el.__opener : null;
    if (el) el.__opener = null;
    if (opener && document.contains(opener) && !opener.closest("[hidden]")) {
      safeFocus(opener);
    } else if (modalStack.length) {
      var top = modalEl(topModalId());
      var focusables = top ? modalFocusables(top) : [];
      safeFocus(focusables[0] || top);
    }
    if (!modalStack.length && dialogue && !dialogue.typing) scheduleAdvance();
  }

  function closeTopModal() {
    if (modalStack.length) closeModal(topModalId());
  }

  function closeAllModals() {
    while (modalStack.length) closeModal(modalStack[modalStack.length - 1]);
  }

  function trapModalFocus(e) {
    if (e.key !== "Tab") return false;
    var top = topModalId();
    if (!top) return false;
    var el = modalEl(top);
    var items = modalFocusables(el);
    if (!items.length) {
      e.preventDefault();
      return true;
    }
    var first = items[0];
    var last = items[items.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !el.contains(active)) {
        e.preventDefault();
        safeFocus(last);
      }
    } else if (active === last || !el.contains(active)) {
      e.preventDefault();
      safeFocus(first);
    }
    return true;
  }

  /* ---------- Face / bust art (static templates only) ---------- */

  var FACE_SVG =
    '<g class="bust-face">' +
    '<path class="face-brow face-brow-l" d="M43 52 L53 54"/>' +
    '<path class="face-brow face-brow-r" d="M67 54 L77 52"/>' +
    '<ellipse class="face-eye face-eye-l" cx="48" cy="62" rx="3.2" ry="4"/>' +
    '<ellipse class="face-eye face-eye-r" cx="72" cy="62" rx="3.2" ry="4"/>' +
    '<circle class="face-pupil face-pupil-l" cx="48" cy="62" r="1.5"/>' +
    '<circle class="face-pupil face-pupil-r" cx="72" cy="62" r="1.5"/>' +
    '<ellipse class="face-cheek face-cheek-l" cx="41" cy="70" rx="4.4" ry="2.6"/>' +
    '<ellipse class="face-cheek face-cheek-r" cx="79" cy="70" rx="4.4" ry="2.6"/>' +
    '<path class="face-mouth mouth-smile" d="M53 76 Q60 82 67 76"/>' +
    '<path class="face-mouth mouth-flat" d="M53 78 L67 78"/>' +
    '<path class="face-mouth mouth-frown" d="M53 81 Q60 75 67 81"/>' +
    '</g>';

  function bustTemplate(hairPath, extra) {
    return '<svg viewBox="0 0 120 140" class="bust" aria-hidden="true" focusable="false">' +
      '<path class="bust-body" d="M18 140 C20 108 38 96 60 96 C82 96 100 108 102 140 Z"/>' +
      '<rect class="bust-collar" x="47" y="94" width="26" height="22" rx="8"/>' +
      '<ellipse class="bust-head" cx="60" cy="58" rx="28" ry="32"/>' +
      '<path class="bust-hair" d="' + hairPath + '"/>' +
      (extra || "") +
      FACE_SVG +
      '</svg>';
  }

  var BUST_TEMPLATES = {
    player: bustTemplate("M32 56 L27 30 L41 39 L43 21 L53 34 L60 16 L67 34 L77 21 L79 39 L93 30 L88 56 C86 38 75 30 60 30 C45 30 34 38 32 56 Z"),
    minato: bustTemplate("M31 62 C27 32 43 20 60 20 C77 20 93 32 89 62 L91 102 L79 102 L80 60 C79 41 71 32 60 32 C49 32 41 41 40 60 L41 102 L29 102 Z"),
    sena: bustTemplate(
      "M31 60 C28 32 44 21 60 21 C76 21 92 32 89 60 L86 74 L84 48 C80 37 71 31 60 31 C49 31 40 37 36 48 L34 74 Z",
      '<path class="bust-hair-2" d="M88 44 C104 48 106 66 98 82 C96 68 92 58 84 52 Z"/>'
    ),
    akagi: bustTemplate("M31 58 L22 34 L38 40 L37 18 L50 32 L60 12 L70 32 L83 18 L82 40 L98 34 L89 58 C86 39 75 30 60 30 C45 30 34 39 31 58 Z"),
    kurogane_jr: bustTemplate(
      "M31 60 C29 30 44 20 60 20 C76 20 91 30 89 60 L88 46 C84 38 74 34 60 34 C46 34 36 38 32 46 Z",
      '<path class="bust-hair-2" d="M32 50 L36 92 L42 92 L39 54 Z M88 50 L84 92 L78 92 L81 54 Z"/>'
    ),
    generic: bustTemplate("M31 58 C30 32 44 22 60 22 C76 22 90 32 89 58 C86 40 75 32 60 32 C45 32 34 40 31 58 Z")
  };

  function bustSvg(id) {
    return BUST_TEMPLATES[id] || BUST_TEMPLATES.generic;
  }

  var GLYPH_SVG = {
    affinity:
      '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 14C4 11 1 8.6 1 5.6 1 3.5 2.6 2 4.5 2 5.8 2 7 2.8 8 4c1-1.2 2.2-2 3.5-2C13.4 2 15 3.5 15 5.6c0 3-3 5.4-7 8.4z"/></svg>',
    trust:
      '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 1l6 2.2v4.3c0 3.6-2.4 6.4-6 7.5-3.6-1.1-6-3.9-6-7.5V3.2L8 1z"/></svg>',
    romance:
      '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 1.5l1.9 4 4.4.5-3.3 3 .9 4.4L8 11.2 4.1 13.4l.9-4.4-3.3-3 4.4-.5L8 1.5z"/></svg>'
  };

  /* ---------- Scenery (static inline SVG) ---------- */

  var SCENERY = {
    "部室":
      '<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMax slice" class="scenery" aria-hidden="true" focusable="false">' +
      '<rect class="sc-wall" x="0" y="0" width="640" height="312"/>' +
      '<rect class="sc-floor" x="0" y="300" width="640" height="60"/>' +
      '<rect class="sc-board" x="58" y="58" width="228" height="132" rx="8"/>' +
      '<rect class="sc-line" x="76" y="82" width="150" height="5" rx="2"/>' +
      '<rect class="sc-line" x="76" y="100" width="190" height="5" rx="2"/>' +
      '<rect class="sc-line" x="76" y="118" width="120" height="5" rx="2"/>' +
      '<rect class="sc-accent" x="76" y="146" width="100" height="28" rx="4"/>' +
      '<rect class="sc-soft" x="468" y="64" width="126" height="238" rx="5"/>' +
      '<rect class="sc-line" x="482" y="92" width="98" height="6" rx="3"/>' +
      '<rect class="sc-line" x="482" y="132" width="98" height="6" rx="3"/>' +
      '<rect class="sc-line" x="482" y="172" width="98" height="6" rx="3"/>' +
      '<rect class="sc-accent" x="486" y="222" width="22" height="46" rx="3"/>' +
      '<rect class="sc-accent" x="514" y="206" width="22" height="62" rx="3"/>' +
      '<rect class="sc-accent" x="542" y="234" width="22" height="34" rx="3"/>' +
      '<path class="sc-soft" d="M42 330 L42 272 Q120 250 218 272 L218 330 Z"/>' +
      '<rect class="sc-accent" x="250" y="296" width="110" height="14" rx="7"/>' +
      '<rect class="sc-line" x="266" y="310" width="10" height="22"/>' +
      '<rect class="sc-line" x="332" y="310" width="10" height="22"/>' +
      '</svg>',
    "アリーナ控室":
      '<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMax slice" class="scenery" aria-hidden="true" focusable="false">' +
      '<rect class="sc-wall" x="0" y="0" width="640" height="312"/>' +
      '<rect class="sc-floor" x="0" y="300" width="640" height="60"/>' +
      '<polygon class="sc-glow" points="120,0 220,0 330,300 40,300"/>' +
      '<polygon class="sc-glow" points="430,0 500,0 600,300 350,300"/>' +
      '<rect class="sc-soft" x="46" y="88" width="118" height="222" rx="6"/>' +
      '<rect class="sc-soft" x="178" y="88" width="118" height="222" rx="6"/>' +
      '<rect class="sc-line" x="60" y="112" width="90" height="4"/>' +
      '<rect class="sc-line" x="60" y="160" width="90" height="4"/>' +
      '<rect class="sc-line" x="60" y="208" width="90" height="4"/>' +
      '<rect class="sc-line" x="192" y="112" width="90" height="4"/>' +
      '<rect class="sc-line" x="192" y="160" width="90" height="4"/>' +
      '<rect class="sc-line" x="192" y="208" width="90" height="4"/>' +
      '<rect class="sc-board" x="366" y="72" width="196" height="112" rx="8"/>' +
      '<rect class="sc-accent" x="384" y="92" width="160" height="8" rx="4"/>' +
      '<rect class="sc-line" x="384" y="114" width="120" height="6" rx="3"/>' +
      '<rect class="sc-line" x="384" y="132" width="144" height="6" rx="3"/>' +
      '<rect class="sc-line" x="384" y="150" width="96" height="6" rx="3"/>' +
      '<rect class="sc-soft" x="300" y="304" width="290" height="26" rx="8"/>' +
      '</svg>',
    "ゲーセン":
      '<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMax slice" class="scenery" aria-hidden="true" focusable="false">' +
      '<rect class="sc-wall" x="0" y="0" width="640" height="312"/>' +
      '<rect class="sc-floor" x="0" y="300" width="640" height="60"/>' +
      '<rect class="sc-soft" x="52" y="120" width="120" height="192" rx="6"/>' +
      '<rect class="sc-board" x="66" y="140" width="92" height="66" rx="5"/>' +
      '<rect class="sc-accent" x="66" y="216" width="92" height="10" rx="3"/>' +
      '<rect class="sc-soft" x="220" y="120" width="120" height="192" rx="6"/>' +
      '<rect class="sc-board" x="234" y="140" width="92" height="66" rx="5"/>' +
      '<rect class="sc-accent" x="234" y="216" width="92" height="10" rx="3"/>' +
      '<rect class="sc-soft" x="388" y="120" width="120" height="192" rx="6"/>' +
      '<rect class="sc-board" x="402" y="140" width="92" height="66" rx="5"/>' +
      '<rect class="sc-accent" x="402" y="216" width="92" height="10" rx="3"/>' +
      '<rect class="sc-glow" x="548" y="70" width="12" height="200" rx="6"/>' +
      '<rect class="sc-glow" x="576" y="110" width="8" height="160" rx="4"/>' +
      '<rect class="sc-accent" x="0" y="316" width="640" height="4"/>' +
      '</svg>',
    "屋上":
      '<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMax slice" class="scenery" aria-hidden="true" focusable="false">' +
      '<rect class="sc-far" x="0" y="222" width="96" height="110"/>' +
      '<rect class="sc-far" x="104" y="198" width="76" height="134"/>' +
      '<rect class="sc-far" x="190" y="238" width="120" height="94"/>' +
      '<rect class="sc-far" x="320" y="204" width="82" height="128"/>' +
      '<rect class="sc-far" x="412" y="232" width="112" height="100"/>' +
      '<rect class="sc-far" x="534" y="190" width="106" height="142"/>' +
      '<rect class="sc-floor" x="0" y="300" width="640" height="60"/>' +
      '<path class="sc-fence-line" d="M40 160 V300 M80 160 V300 M120 160 V300 M160 160 V300 M200 160 V300 M240 160 V300 M280 160 V300 M320 160 V300 M360 160 V300 M400 160 V300 M440 160 V300 M480 160 V300 M520 160 V300 M560 160 V300 M600 160 V300"/>' +
      '<path class="sc-fence-line" d="M30 180 H610 M30 240 H610 M30 298 H610"/>' +
      '</svg>',
    "商店街":
      '<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMax slice" class="scenery" aria-hidden="true" focusable="false">' +
      '<rect class="sc-far" x="0" y="96" width="190" height="240"/>' +
      '<rect class="sc-soft" x="452" y="76" width="188" height="260"/>' +
      '<rect class="sc-floor" x="0" y="300" width="640" height="60"/>' +
      '<rect class="sc-board" x="42" y="150" width="118" height="80" rx="6"/>' +
      '<rect class="sc-accent" x="26" y="118" width="150" height="18" rx="4"/>' +
      '<rect class="sc-board" x="476" y="160" width="130" height="78" rx="6"/>' +
      '<rect class="sc-accent" x="462" y="128" width="158" height="18" rx="4"/>' +
      '<path class="sc-line" d="M0 44 Q160 84 320 38 Q480 84 640 50"/>' +
      '<circle class="sc-lantern" cx="120" cy="66" r="16"/>' +
      '<circle class="sc-lantern" cx="320" cy="42" r="18"/>' +
      '<circle class="sc-lantern" cx="520" cy="68" r="14"/>' +
      '</svg>',
    generic:
      '<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMax slice" class="scenery" aria-hidden="true" focusable="false">' +
      '<rect class="sc-wall" x="0" y="0" width="640" height="312"/>' +
      '<rect class="sc-floor" x="0" y="300" width="640" height="60"/>' +
      '<rect class="sc-soft" x="80" y="120" width="200" height="180" rx="8"/>' +
      '<rect class="sc-board" x="360" y="96" width="200" height="120" rx="8"/>' +
      '<rect class="sc-accent" x="384" y="120" width="150" height="8" rx="4"/>' +
      '</svg>'
  };

  function stageBackgroundHtml(place) {
    return '<div class="stage-sky"></div>' +
      '<div class="stage-stars"></div>' +
      '<div class="stage-celestial"></div>' +
      '<div class="stage-scenery">' + (SCENERY[place] || SCENERY.generic) + '</div>' +
      '<div class="stage-light"></div>';
  }

  function applyStageBackground(el, place, slot) {
    if (!el) return;
    if (el.getAttribute("data-place") === place && el.getAttribute("data-slot") === slot && el.firstChild) return;
    el.setAttribute("data-place", place);
    el.setAttribute("data-slot", slot);
    el.innerHTML = stageBackgroundHtml(place);
  }

  /* ---------- Stage ---------- */

  function playerPlace() {
    if (!state || !state.locations) return "";
    return state.locations[state.playerId] || state.locations[playerId] || "";
  }

  function occupantsAt(place) {
    if (!state) return [];
    return npcIds().filter(function (id) {
      return state.locations && state.locations[id] === place;
    });
  }

  function stageXs(place, count) {
    var base = PLACE_STAGE_SLOTS[place] || [16, 50, 84];
    if (count <= 1) return [50];
    if (count === 2) return [base[0], base[2]];
    return base.slice(0, 3);
  }

  function moodGlyphRow(id) {
    var row = make("span", "mood-glyphs");
    axes.forEach(function (ax) {
      if (!ax || !ax.key) return;
      var value = 0;
      try {
        value = engine.getRelationship(state, state.playerId || playerId, id, ax.key);
      } catch (err) {
        value = 0;
      }
      var glyph = make("span", "mood-glyph mood-glyph-" + ax.key);
      glyph.setAttribute("data-axis", ax.key);
      glyph.setAttribute("role", "img");
      glyph.setAttribute("aria-label", axisLabel(ax.key) + " " + value);
      glyph.innerHTML = GLYPH_SVG[ax.key] || GLYPH_SVG.affinity;
      glyph.appendChild(make("span", "mood-glyph-value", String(value)));
      row.appendChild(glyph);
    });
    return row;
  }

  /* ---------- NPC intent (state.world.intents) ---------- */

  function intentOf(charId) {
    if (!state || !charId) return null;
    var world = state.world;
    if (!world || typeof world !== "object") return null;
    var intents = world.intents;
    if (!intents || typeof intents !== "object") return null;
    var raw = intents[charId];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var kind = typeof raw.kind === "string" ? raw.kind.trim().slice(0, 40) : "";
    if (!kind) return null;
    var target = null;
    if (typeof raw.target === "string" && raw.target && charById[raw.target]) target = raw.target;
    return { kind: kind, target: target };
  }

  function intentLabel(charId, intent) {
    if (!intent) return "";
    var def = cast[charId] || {};
    var labels = (def.intentLabels && typeof def.intentLabels === "object") ? def.intentLabels : {};
    var label = typeof labels[intent.kind] === "string" ? labels[intent.kind].slice(0, 120) : intent.kind;
    var targetName = intent.target ? charName(intent.target) : "";
    if (!targetName) return label;
    if (label.indexOf("{name}") !== -1) return label.replace(/\{name\}/g, targetName);
    if (label.indexOf("{target}") !== -1) return label.replace(/\{target\}/g, targetName);
    if (label.indexOf(targetName) !== -1) return label;
    return label + "（" + targetName + "）";
  }

  function intentFlavor(charId, intent) {
    if (!intent) return "";
    var def = cast[charId] || {};
    var flavors = (def.intentFlavors && typeof def.intentFlavors === "object") ? def.intentFlavors : {};
    return typeof flavors[intent.kind] === "string" ? flavors[intent.kind].slice(0, 200) : "";
  }

  function renderStageNpcs(place) {
    clear(dom.stageNpcs);
    var here = occupantsAt(place);
    var visible = here.slice(0, MAX_STAGE_NPCS);
    var xs = stageXs(place, visible.length);
    visible.forEach(function (id, index) {
      var ch = charById[id] || {};
      var mood = engine.moodOf(state, id);
      var pos = POSITIONS[index] || "right";
      var btn = make("button", "npc npc-slot-" + index + " npc-" + pos + " " + moodClass(mood));
      btn.type = "button";
      btn.setAttribute("data-char-id", id);
      btn.setAttribute("data-position", pos);
      btn.setAttribute("data-slot-index", String(index));
      btn.setAttribute("aria-label", (ch.name || id) + "と交流する。気分: " + mood + "。人物帳も開ける");
      btn.style.setProperty("--char-color", charColor(id));
      btn.style.setProperty("--npc-delay", (index * -1.7).toFixed(1) + "s");
      btn.style.left = xs[index] + "%";
      var art = make("span", "npc-art");
      art.innerHTML = bustSvg(id);
      btn.appendChild(art);
      var plate = make("span", "npc-plate");
      plate.appendChild(make("span", "npc-name", ch.name || id));
      plate.appendChild(make("span", "npc-mood", mood));
      plate.appendChild(moodGlyphRow(id));
      var intent = intentOf(id);
      if (intent) {
        btn.setAttribute("data-intent", intent.kind);
        var intentEl = make("span", "npc-intent", intentLabel(id, intent));
        var flavor = intentFlavor(id, intent);
        if (flavor) intentEl.setAttribute("title", flavor);
        plate.appendChild(intentEl);
      }
      btn.appendChild(plate);
      dom.stageNpcs.appendChild(btn);
    });
    if (here.length > MAX_STAGE_NPCS) {
      dom.stageNpcs.appendChild(make("span", "npc-more", "他 " + (here.length - MAX_STAGE_NPCS) + " 人"));
    }
    if (here.length === 0) {
      dom.stageNpcs.appendChild(make("p", "stage-empty", "いまは一人。ミニマップで移動しよう。"));
    }
  }

  function renderStage() {
    if (!state) return;
    var place = playerPlace();
    var slot = engine.slotLabel(data, state);
    dom.stage.setAttribute("data-place", place);
    dom.stage.setAttribute("data-slot", slot);
    dom.stagePlaceName.textContent = place;
    dom.stageSlotName.textContent = slot;
    var placeDef = (content && content.places) ? content.places[place] : null;
    dom.stageSceneDesc.textContent = (placeDef && placeDef.desc) ? placeDef.desc : "";
    applyStageBackground(dom.stageBg, place, slot);
    renderStageNpcs(place);
    if (lastStagePlace !== null && lastStagePlace !== place && !reducedMotion()) {
      dom.stage.classList.remove("is-shifting");
      void dom.stage.offsetWidth;
      dom.stage.classList.add("is-shifting");
    }
    lastStagePlace = place;
    clearSpotlight();
  }

  function highlightSpeaker(speaker) {
    if (!dom.stageNpcs) return;
    var nodes = dom.stageNpcs.querySelectorAll("[data-char-id]");
    var found = null;
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.getAttribute("data-char-id") === speaker) found = node;
    });
    Array.prototype.forEach.call(nodes, function (node) {
      node.classList.toggle("is-speaking", node === found);
      node.classList.toggle("is-dimmed", !!found && node !== found);
    });
    if (found && dom.stageSpotlight) {
      dom.stageSpotlight.style.setProperty("--spot-x", found.style.left || "50%");
      dom.stageSpotlight.classList.add("is-active");
    } else if (dom.stageSpotlight) {
      dom.stageSpotlight.classList.remove("is-active");
    }
  }

  function clearSpotlight() {
    if (dom.stageSpotlight) dom.stageSpotlight.classList.remove("is-active");
    if (!dom.stageNpcs) return;
    var nodes = dom.stageNpcs.querySelectorAll("[data-char-id]");
    Array.prototype.forEach.call(nodes, function (node) {
      node.classList.remove("is-speaking", "is-dimmed");
    });
  }

  function renderIntentTicker() {
    if (!dom.intentTicker) return;
    clear(dom.intentTicker);
    if (!state) {
      dom.intentTicker.hidden = true;
      return;
    }
    var parts = [];
    npcIds().forEach(function (id) {
      var intent = intentOf(id);
      if (!intent) return;
      parts.push(charName(id) + ": " + intentLabel(id, intent));
    });
    if (!parts.length && !llmPending) {
      dom.intentTicker.hidden = true;
      dom.intentTicker.removeAttribute("data-tick");
      return;
    }
    dom.intentTicker.hidden = false;
    dom.intentTicker.setAttribute("data-tick", String(state.tick));
    if (llmPending || llmIntentsApplied) {
      var badge = make("span", "intent-llm-badge", "LLM");
      badge.setAttribute("aria-label", llmPending ? "LLM が意図を生成中" : "LLM が選んだ意図");
      dom.intentTicker.appendChild(badge);
    }
    if (parts.length) {
      dom.intentTicker.appendChild(make("span", "intent-ticker-text", parts.join(" ／ ")));
    }
    if (llmPending) {
      dom.intentTicker.appendChild(make("span", "intent-ticker-pending", parts.length ? "考え中…" : "意図を生成中…"));
    }
  }

  /* ---------- LLM intents (LM Studio / OpenAI-compatible) ---------- */

  function normalizeLlmEndpoint(raw) {
    var text = typeof raw === "string" ? raw.trim().slice(0, 200) : "";
    if (!text) return DEFAULT_LLM_ENDPOINT;
    text = text.replace(/\/+$/, "");
    try {
      var url = new URL(text);
      if (!url.pathname || url.pathname === "/") text += "/v1";
    } catch (err) {
      /* 不正な URL は接続失敗としてフォールバック */
    }
    return text;
  }

  function extractChoiceText(raw) {
    if (typeof raw !== "string" || !raw) return "";
    if (raw.length > LLM_RESPONSE_MAX_CHARS) return "";
    var parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return raw;
    }
    if (!parsed || !Array.isArray(parsed.choices) || !parsed.choices.length) return raw;
    var choice = parsed.choices[0] || {};
    if (choice.message && typeof choice.message.content === "string") return choice.message.content;
    if (typeof choice.text === "string") return choice.text;
    return "";
  }

  function validateLlmIntent(raw, charId) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var kind = typeof raw.kind === "string" ? raw.kind : "";
    if (INTENT_KINDS.indexOf(kind) === -1) return null;
    var target = raw.target === undefined ? null : raw.target;
    if (target !== null && typeof target !== "string") return null;
    if (kind === "practice" || kind === "rest") {
      return target === null ? { kind: kind, target: null } : null;
    }
    if (!target || target === charId) return null;
    var targetChar = charById[target];
    if (!targetChar || targetChar.isPlayer) return null;
    return { kind: kind, target: target };
  }

  function parseIntentResponse(raw, charId) {
    var text = extractChoiceText(raw);
    if (!text) return null;
    var start = text.lastIndexOf("{");
    var end = text.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    var parsed = null;
    try {
      parsed = JSON.parse(text.slice(start, end + 1));
    } catch (err) {
      return null;
    }
    return validateLlmIntent(parsed, charId);
  }

  function invalidateLlmRequest() {
    llmRequestToken += 1;
    llmBusy = false;
    llmPending = false;
    llmCancelled = false;
    llmPreparedTick = -1;
    if (llmAbortController) {
      try {
        llmAbortController.abort();
      } catch (err) {
        /* 中断できなくても続行 */
      }
      llmAbortController = null;
    }
  }

  function cancelLlmRequest() {
    llmPreparedTick = -1;
    if (!llmPending) return;
    llmCancelled = true;
    if (llmAbortController) {
      try {
        llmAbortController.abort();
      } catch (err) {
        /* 中断できなくても続行 */
      }
      llmAbortController = null;
    }
  }

  function shouldUseLlmIntents() {
    if (!uiSettings.llmIntents || !engineV3 || !state) return false;
    if (typeof engine.buildIntentContexts !== "function" || typeof engine.setExternalIntents !== "function") return false;
    if (state.world && state.world.lastTick === state.tick) return false;
    if (llmPreparedTick === state.tick) return false;
    return state.tick > llmCooldownUntilTick;
  }

  function noteLlmFailure(message) {
    if (state) llmCooldownUntilTick = state.tick + LLM_RETRY_TICKS;
    toast(message || "LLM に接続できないため、いつもの判断で進みます。", "bad");
    sfx.fail();
  }

  function requestIntentFor(charId, context, token) {
    return new Promise(function (resolve) {
      if (token !== llmRequestToken) {
        resolve(null);
        return;
      }
      var payload = {
        model: uiSettings.llmModel || DEFAULT_LLM_MODEL,
        messages: [
          { role: "system", content: INTENT_SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify(context) }
        ],
        temperature: 0.7,
        max_tokens: 200
      };
      var controller = null;
      try {
        controller = new AbortController();
      } catch (err) {
        controller = null;
      }
      if (controller) llmAbortController = controller;
      var settled = false;
      var timer = window.setTimeout(function () {
        if (settled) return;
        if (controller) {
          try {
            controller.abort();
          } catch (err) {
            /* 中断できなくてもタイムアウト扱いにする */
          }
        }
        done(null);
      }, LLM_TIMEOUT_MS);
      function done(intent) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (llmAbortController === controller) llmAbortController = null;
        resolve(intent);
      }
      var options = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      };
      if (controller) options.signal = controller.signal;
      try {
        fetch(normalizeLlmEndpoint(uiSettings.llmEndpoint) + "/chat/completions", options)
          .then(function (response) {
            if (!response || !response.ok) throw new Error("http");
            return response.text();
          })
          .then(function (text) {
            done(parseIntentResponse(text, charId));
          })
          .catch(function () {
            done(null);
          });
      } catch (err) {
        done(null);
      }
    });
  }

  function prepareLlmIntents() {
    if (!shouldUseLlmIntents()) return Promise.resolve(false);
    var contexts = null;
    try {
      contexts = engine.buildIntentContexts(makeCtx(), state);
    } catch (err) {
      contexts = null;
    }
    if (!contexts || typeof contexts !== "object") return Promise.resolve(false);
    var allIds = npcIds();
    var ids = allIds.filter(function (id) {
      return contexts[id] && typeof contexts[id] === "object";
    });
    if (!ids.length || ids.length !== allIds.length) return Promise.resolve(false);

    var token = ++llmRequestToken;
    var collected = {};
    var failed = false;
    llmPreparedTick = state.tick;
    llmCancelled = false;
    llmBusy = true;
    llmPending = true;
    renderIntentTicker();

    var chain = Promise.resolve();
    ids.forEach(function (id) {
      chain = chain.then(function () {
        if (token !== llmRequestToken || failed) return null;
        return requestIntentFor(id, contexts[id], token).then(function (intent) {
          if (!intent) {
            failed = true;
            return;
          }
          collected[id] = intent;
        });
      });
    });

    return chain.then(function () {
      if (token !== llmRequestToken) return null;
      llmBusy = false;
      llmPending = false;
      if (llmCancelled) {
        llmCancelled = false;
        renderIntentTicker();
        return false;
      }
      var complete = ids.every(function (id) { return !!collected[id]; });
      if (!complete) {
        noteLlmFailure("LLM から有効な意図が揃わなかったため、いつもの判断で進みます。");
        renderIntentTicker();
        return false;
      }
      var res = null;
      try {
        res = engine.setExternalIntents(state, collected);
      } catch (err) {
        res = null;
      }
      if (res && res.ok && res.state) {
        state = res.state;
        autoSave();
        renderIntentTicker();
        return true;
      }
      noteLlmFailure((res && res.error)
        ? "LLM の意図を適用できませんでした: " + res.error
        : "LLM の意図を適用できませんでした。");
      renderIntentTicker();
      return false;
    });
  }

  /* ---------- Minimap ---------- */

  function shortPlaceName(place) {
    var text = String(place || "").replace("控室", "");
    return text.length > 4 ? text.slice(0, 4) : text;
  }

  function occupantInitials(place) {
    return occupantsAt(place).map(charInitial).join("");
  }

  function renderMinimap() {
    if (!state) return;
    var places = (data && Array.isArray(data.places)) ? data.places : [];
    clear(dom.minimapLinks);
    clear(dom.minimapNodes);
    if (!places.length) return;
    var ns = dom.minimapSvg.namespaceURI;
    var cx = 110;
    var cy = 84;
    var rx = 78;
    var ry = 56;
    var points = places.map(function (place, index) {
      var angle = (-Math.PI / 2) + (index * 2 * Math.PI / places.length);
      return { place: place, x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
    });
    for (var i = 0; i < points.length; i += 1) {
      var a = points[i];
      var b = points[(i + 1) % points.length];
      var line = document.createElementNS(ns, "line");
      line.setAttribute("x1", a.x.toFixed(1));
      line.setAttribute("y1", a.y.toFixed(1));
      line.setAttribute("x2", b.x.toFixed(1));
      line.setAttribute("y2", b.y.toFixed(1));
      line.setAttribute("class", "map-link");
      dom.minimapLinks.appendChild(line);
    }
    var current = playerPlace();
    points.forEach(function (pt) {
      var g = document.createElementNS(ns, "g");
      g.setAttribute("class", "map-node" + (pt.place === current ? " is-current" : ""));
      g.setAttribute("data-place", pt.place);
      g.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ")");
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", pt.place + "へ移動して交流する");
      var ring = document.createElementNS(ns, "circle");
      ring.setAttribute("r", "22");
      ring.setAttribute("class", "map-node-ring");
      g.appendChild(ring);
      var label = document.createElementNS(ns, "text");
      label.setAttribute("class", "map-node-label");
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("y", "4");
      label.textContent = shortPlaceName(pt.place);
      g.appendChild(label);
      var occ = document.createElementNS(ns, "text");
      occ.setAttribute("class", "map-node-occupants");
      occ.setAttribute("text-anchor", "middle");
      occ.setAttribute("y", "34");
      occ.textContent = occupantInitials(pt.place);
      g.appendChild(occ);
      dom.minimapNodes.appendChild(g);
    });
  }

  /* ---------- Derived labels ---------- */

  function matchName(kind) {
    var def = (content && content.matches) ? content.matches[kind] : null;
    return (def && def.title) ? def.title : (MATCH_FALLBACK[kind] || String(kind || ""));
  }

  function callStateFn(name, extraArgs) {
    var fn = engine && engine[name];
    if (typeof fn !== "function") return null;
    try {
      var extra = extraArgs || [];
      var args = (engineV3 && fn.length >= 2 + extra.length)
        ? [makeCtx(), state].concat(extra)
        : [state].concat(extra);
      return fn.apply(engine, args);
    } catch (err) {
      return null;
    }
  }

  function chapterInfoSafe() {
    if (!state) return null;
    return callStateFn("chapterInfo");
  }

  function needsMatchSafe() {
    if (!state) return null;
    var due = callStateFn("needsMatch");
    return (typeof due === "string" && due) ? due : null;
  }

  function chapterNumber(info) {
    var raw = (info && typeof info.chapter === "number")
      ? info.chapter
      : (state && typeof state.chapter === "number" ? state.chapter : 1);
    var n = Math.floor(Number(raw));
    if (!isFinite(n)) n = 1;
    return Math.max(1, n);
  }

  function goalEntries(info) {
    var goals = info ? info.goals : null;
    var out = [];
    if (!goals) return out;
    if (Array.isArray(goals)) {
      goals.forEach(function (item) {
        if (typeof item === "string") {
          out.push({ key: item, target: 1 });
        } else if (item && typeof item === "object") {
          var key = item.key || item.id || item.type;
          var target = (typeof item.target === "number") ? item.target
            : (typeof item.count === "number") ? item.count
              : (typeof item.required === "number") ? item.required : 1;
          if (key) out.push({ key: key, target: target });
        }
      });
      return out;
    }
    if (typeof goals === "object") {
      Object.keys(goals).forEach(function (key) {
        if (typeof goals[key] === "number") out.push({ key: key, target: goals[key] });
      });
    }
    return out;
  }

  function goalSummary(info) {
    if (!state) return "";
    if (hasEnded()) return "エンディング";
    var due = needsMatchSafe();
    if (due) return "試合: " + matchName(due);
    var entries = goalEntries(info);
    var parts = [];
    entries.forEach(function (entry) {
      if (entry.target <= 0) return;
      var current = (state.chapterGoals && typeof state.chapterGoals[entry.key] === "number") ? state.chapterGoals[entry.key] : 0;
      parts.push((GOAL_LABELS[entry.key] || entry.key) + " " + current + "/" + entry.target);
    });
    if (parts.length) return parts.join("・");
    return "自由行動";
  }

  function describeEffects(effects) {
    var out = [];
    if (!Array.isArray(effects)) return out;
    effects.forEach(function (e) {
      if (!e || typeof e.delta !== "number" || !isFinite(e.delta) || e.delta === 0) return;
      out.push({
        text: charName(e.from) + " → " + charName(e.to) + " " + axisLabel(e.axis) + " " + formatSigned(e.delta),
        tone: e.delta > 0 ? "up" : "down"
      });
    });
    return out;
  }

  function describeStats(changes) {
    var out = [];
    if (!changes || typeof changes !== "object") return out;
    Object.keys(changes).forEach(function (key) {
      var value = changes[key];
      if (typeof value !== "number" || !isFinite(value) || value === 0) return;
      var text;
      if (key === "funds") {
        text = "資金 " + (value > 0 ? "+" : "-") + formatMoney(Math.abs(value));
      } else {
        text = (STAT_LABELS[key] || key) + " " + formatSigned(value);
      }
      out.push({ text: text, tone: value > 0 ? "up" : "down" });
    });
    return out;
  }

  /* ---------- Render: header ---------- */

  function renderHeader() {
    if (!state) return;
    var info = chapterInfoSafe();
    var chapter = chapterNumber(info);
    var epilogue = isEpilogueMode();
    dom.hdrDay.textContent = headerDayLabel();
    dom.hdrSlot.textContent = epilogue ? "" : engine.slotLabel(data, state);
    dom.hdrPlace.textContent = playerPlace();
    var chapterTitle = (info && info.title) || "";
    var chapterDef = (content && content.chapters) ? content.chapters[String(chapter)] : null;
    if (chapterDef && chapterDef.title) chapterTitle = chapterDef.title;
    dom.hdrChapter.textContent = "第" + chapter + "章 " + chapterTitle;
    dom.hdrGoal.textContent = goalSummary(info);
    dom.actionTick.textContent = epilogue
      ? "エピローグ"
      : engine.dayLabel(data, state) + " " + engine.slotLabel(data, state);
    document.body.dataset.place = playerPlace();
  }

  /* ---------- Render: status / relations ---------- */

  function renderStatus() {
    if (!state) return;
    clear(dom.statusPanel);
    var stats = state.stats || {};
    var rows = [
      { key: "skill", label: STAT_LABELS.skill, value: stats.skill, max: RULES.STAT_MAX, display: String(stats.skill) + " / " + RULES.STAT_MAX },
      { key: "stamina", label: STAT_LABELS.stamina, value: stats.stamina, max: RULES.STAT_MAX, display: String(stats.stamina) + " / " + RULES.STAT_MAX },
      { key: "funds", label: STAT_LABELS.funds, value: stats.funds, max: RULES.GEAR_COST * RULES.GEAR_MAX, display: formatMoney(stats.funds) },
      { key: "gearLv", label: STAT_LABELS.gearLv, value: stats.gearLv, max: RULES.GEAR_MAX, display: "Lv " + stats.gearLv + " / " + RULES.GEAR_MAX }
    ];
    rows.forEach(function (row) {
      var card = make("div", "stat-card stat-" + row.key);
      card.setAttribute("data-stat", row.key);
      if (row.key === "stamina" && Number(row.value) < RULES.PRACTICE_LOW_STAMINA) card.classList.add("is-low");
      var top = make("div", "stat-top");
      top.appendChild(make("span", "stat-label", row.label));
      top.appendChild(make("span", "stat-value", row.display));
      card.appendChild(top);
      var bar = make("div", "stat-bar");
      bar.setAttribute("aria-hidden", "true");
      var fill = make("span", "stat-fill stat-fill-" + row.key);
      fill.style.width = clamp((Number(row.value) || 0) / (row.max || 1) * 100, 0, 100) + "%";
      bar.appendChild(fill);
      card.appendChild(bar);
      dom.statusPanel.appendChild(card);
    });
  }

  function buildRelRow(fromId, toId, axisKey) {
    var forward = engine.getRelationship(state, fromId, toId, axisKey);
    var backward = engine.getRelationship(state, toId, fromId, axisKey);
    var label = axisLabel(axisKey);
    var row = make("div", "rel-row");
    row.setAttribute("role", "img");
    row.setAttribute("aria-label",
      charName(fromId) + "から" + charName(toId) + " " + label + " " + forward +
      "、逆方向 " + backward);
    var bars = make("div", "rel-bars");
    bars.setAttribute("aria-hidden", "true");
    var f = make("div", "rel-bar rel-bar-forward");
    var fFill = make("span", "rel-fill");
    fFill.style.width = clamp(forward, 0, 100) + "%";
    f.appendChild(fFill);
    var b = make("div", "rel-bar rel-bar-back");
    var bFill = make("span", "rel-fill");
    bFill.style.width = clamp(backward, 0, 100) + "%";
    b.appendChild(bFill);
    bars.appendChild(f);
    bars.appendChild(b);
    row.appendChild(bars);
    var nums = make("span", "rel-nums");
    nums.setAttribute("aria-hidden", "true");
    nums.appendChild(make("span", "rel-num rel-num-forward", String(forward)));
    nums.appendChild(make("span", "rel-num-sep", "/"));
    nums.appendChild(make("span", "rel-num rel-num-back", String(backward)));
    row.appendChild(nums);
    return row;
  }

  function renderRelations() {
    if (!state) return;
    clear(dom.axisTabs);
    if (axes.length && !axes.some(function (ax) { return ax.key === currentAxis; })) {
      currentAxis = axes[0].key;
    }
    axes.forEach(function (ax) {
      var selected = ax.key === currentAxis;
      var btn = make("button", "axis-tab" + (selected ? " is-active" : ""), (axisGlyph(ax.key) + " " + (ax.label || ax.key)));
      btn.type = "button";
      btn.id = "axis-tab-" + ax.key;
      btn.setAttribute("role", "tab");
      btn.setAttribute("data-axis", ax.key);
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.setAttribute("aria-controls", "relations-dashboard");
      btn.setAttribute("tabindex", selected ? "0" : "-1");
      dom.axisTabs.appendChild(btn);
    });
    dom.relationsNote.textContent = "サポート目安 " + RULES.SUPPORT_MIN;
    if (dom.relationsDashboard) {
      dom.relationsDashboard.setAttribute("role", "tabpanel");
      dom.relationsDashboard.setAttribute("aria-labelledby", "axis-tab-" + currentAxis);
      dom.relationsDashboard.setAttribute("tabindex", "0");
    }
    clear(dom.relationsDashboard);
    npcIds().forEach(function (id) {
      var ch = charById[id] || {};
      var card = make("div", "rel-card");
      var head = make("div", "rel-head");
      var open = make("button", "rel-open");
      open.type = "button";
      open.setAttribute("data-char-id", id);
      open.setAttribute("aria-label", (ch.name || id) + "の人物帳を開く");
      var avatar = make("span", "rel-avatar", charInitial(id));
      avatar.style.setProperty("--char-color", charColor(id));
      open.appendChild(avatar);
      open.appendChild(make("span", "rel-name", ch.name || id));
      open.appendChild(make("span", "rel-role", ch.role || ""));
      head.appendChild(open);
      card.appendChild(head);
      card.appendChild(buildRelRow(state.playerId || playerId, id, currentAxis));
      var legend = make("div", "rel-legend");
      legend.appendChild(make("span", "rel-legend-item rel-legend-fwd", "あなた → " + (ch.name || id)));
      legend.appendChild(make("span", "rel-legend-item rel-legend-back", (ch.name || id) + " → あなた"));
      card.appendChild(legend);
      dom.relationsDashboard.appendChild(card);
    });
  }

  /* ---------- Render: action panel ---------- */

  function buildActionBtn(action, label, hint) {
    var btn = make("button", "btn action-btn action-" + action);
    btn.type = "button";
    btn.setAttribute("data-action", action);
    btn.appendChild(make("span", "action-name", label));
    btn.appendChild(make("span", "action-hint", hint));
    return btn;
  }

  function renderPlacePicker() {
    var wrap = make("div", "place-picker");
    wrap.appendChild(make("p", "place-picker-lead", "交流する場所を選ぶ（移動して、同じ場所にいる仲間と話す）"));
    var list = make("div", "place-list");
    var places = (data && Array.isArray(data.places)) ? data.places : [];
    var current = playerPlace();
    places.forEach(function (place) {
      var btn = make("button", "btn place-btn" + (place === current ? " is-current" : ""));
      btn.type = "button";
      btn.setAttribute("data-place", place);
      btn.appendChild(make("span", "place-name", place));
      if (place === current) btn.appendChild(make("span", "place-current", "現在地"));
      var occupants = occupantsAt(place);
      var names = occupants.map(charName);
      btn.appendChild(make("span", "place-occupants",
        names.length ? "同席: " + names.join("、") : "同席: 誰もいない"));
      btn.setAttribute("aria-label", place + "へ移動して交流。" + (names.length ? names.join("、") + "がいる" : "誰もいない"));
      list.appendChild(btn);
    });
    wrap.appendChild(list);
    return wrap;
  }

  function renderActionPanel() {
    if (!state) return;
    clear(dom.actionPanel);
    if (isStoryOnlyMode()) {
      var epi = make("div", "action-epilogue");
      epi.appendChild(make("p", "action-epilogue-title", isEpilogueMode() ? "エピローグ" : "物語"));
      epi.appendChild(make("p", "action-epilogue-text", isEpilogueMode()
        ? "大会を終えました。残りの物語を読み進めます。"
        : "試合を終えました。続きの物語を読み進めます。"));
      var epiGrid = make("div", "action-grid action-grid-daily");
      epiGrid.appendChild(buildActionBtn("epilogue-next", "物語を進める", "エピローグを読み進める"));
      epi.appendChild(epiGrid);
      dom.actionPanel.appendChild(epi);
      return;
    }
    var err = make("p", "action-error", "");
    err.setAttribute("role", "alert");
    err.hidden = true;
    dom.actionPanel.appendChild(err);

    var practiceDefs = (content && content.practice) ? content.practice : {};
    var practiceKeys = Object.keys(practiceDefs);
    if (practiceKeys.length) {
      var group = make("div", "action-group");
      group.appendChild(make("h3", "action-group-title", "練習"));
      var grid = make("div", "action-grid action-grid-practice");
      practiceKeys.forEach(function (key, index) {
        var def = practiceDefs[key] || {};
        var stamina = (state.stats && state.stats.stamina) || 0;
        var gain = stamina < RULES.PRACTICE_LOW_STAMINA ? RULES.PRACTICE_GAIN_LOW : RULES.PRACTICE_GAIN;
        var hint = (def.desc ? def.desc + " ／ " : "") + "実力 +" + gain + "・体力 -" + RULES.PRACTICE_STAMINA_COST;
        var btn = buildActionBtn("practice", def.name || key, hint);
        btn.setAttribute("data-menu", key);
        btn.appendChild(make("span", "action-key", String(index + 1)));
        grid.appendChild(btn);
      });
      group.appendChild(grid);
      dom.actionPanel.appendChild(group);
    }

    var actionLabels = (content && content.actions) ? content.actions : {};
    var grid2 = make("div", "action-grid action-grid-daily");
    grid2.appendChild(buildActionBtn("work", actionLabels.work || "バイト",
      "タイミングで報酬 ／ 体力 -" + RULES.WORK_STAMINA_COST));
    grid2.appendChild(buildActionBtn("rest", actionLabels.rest || "休む",
      "体力 +" + RULES.REST_GAIN + "（最大 " + RULES.STAT_MAX + "）"));

    var stats = state.stats || {};
    var gearBtn = buildActionBtn("gear", actionLabels.gear || "整備",
      "資金 -" + formatMoney(RULES.GEAR_COST) + " で機体Lv +1");
    if (stats.gearLv >= RULES.GEAR_MAX) {
      gearBtn.disabled = true;
      gearBtn.appendChild(make("span", "action-reason", "機体Lvが最大"));
    } else if (stats.funds < RULES.GEAR_COST) {
      gearBtn.disabled = true;
      gearBtn.appendChild(make("span", "action-reason", "資金不足（あと " + formatMoney(RULES.GEAR_COST - stats.funds) + "）"));
    }
    grid2.appendChild(gearBtn);

    var talkBtn = buildActionBtn("talk", actionLabels.talk || "交流", "場所を選んで仲間と話す");
    talkBtn.setAttribute("aria-expanded", placePickerOpen ? "true" : "false");
    grid2.appendChild(talkBtn);
    dom.actionPanel.appendChild(grid2);

    if (placePickerOpen) dom.actionPanel.appendChild(renderPlacePicker());
  }

  /* ---------- Render: timeline ---------- */

  function logTypeLabel(type) {
    var typeLabels = (content && content.ui && content.ui.logTypes) ? content.ui.logTypes : null;
    return (typeLabels && typeLabels[type]) || LOG_TYPE_LABELS[type] || type || "記録";
  }

  function displayLogText(entry) {
    var text = (entry && entry.text !== undefined && entry.text !== null) ? String(entry.text) : "";
    /* region / semi は進行保証で必ず突破するため、engine 記録の「敗北」語を UI では出さない */
    if (entry && entry.type === "match" && /^(地区予選|準決勝) 結果:/.test(text)) {
      return text.replace(/ \/ 敗北$/, " / 通過");
    }
    return text;
  }

  function renderTimeline() {
    if (!state) return;
    clear(dom.timeline);
    var log = Array.isArray(state.log) ? state.log : [];
    if (!log.length) {
      dom.timeline.appendChild(make("p", "timeline-empty", "まだ記録はありません。"));
      return;
    }
    log.slice(-14).forEach(function (entry) {
      var item = make("div", "log-item log-" + (entry.type || "action"));
      item.appendChild(make("span", "log-time", formatTick(entry.tick)));
      item.appendChild(make("span", "log-type", logTypeLabel(entry.type)));
      item.appendChild(make("span", "log-text", displayLogText(entry)));
      dom.timeline.appendChild(item);
    });
    dom.timeline.scrollTop = dom.timeline.scrollHeight;

    var latest = log[log.length - 1];
    var announceKey = latest.tick + "|" + (latest.type || "") + "|" + (latest.text || "");
    if (dom.timelineLive && announceKey !== lastTimelineAnnounce) {
      lastTimelineAnnounce = announceKey;
      dom.timelineLive.textContent =
        formatTick(latest.tick) + " " + logTypeLabel(latest.type) + " " + displayLogText(latest);
    }
  }

  /* ---------- Render: morning / night boards ---------- */

  function showMorningBoard(tick) {
    morningTick = tick;
    setPhase(PHASES.MORNING);
    dom.morningBoard.hidden = false;
    dom.nightBoard.hidden = true;
    dom.actionSection.hidden = true;
    dom.workPanel.hidden = true;
    renderMorningBoard();
    safeFocus(dom.btnMorningStart);
  }

  function showNightBoard(tick) {
    nightTick = tick;
    setPhase(PHASES.NIGHT);
    dom.nightBoard.hidden = false;
    dom.morningBoard.hidden = true;
    dom.actionSection.hidden = true;
    dom.workPanel.hidden = true;
    renderNightBoard();
    safeFocus(dom.btnNightNext);
  }

  function hideBoards() {
    dom.morningBoard.hidden = true;
    dom.nightBoard.hidden = true;
    dom.actionSection.hidden = false;
  }

  function renderMorningBoard() {
    clear(dom.morningChapter);
    clear(dom.morningGoals);
    clear(dom.morningCompany);
    clear(dom.morningEvents);

    var info = chapterInfoSafe();
    var chapter = chapterNumber(info);
    var chapterDef = (content && content.chapters) ? content.chapters[String(chapter)] : null;
    var head = make("div", "chapter-card");
    head.appendChild(make("span", "chapter-badge", "第" + chapter + "章"));
    head.appendChild(make("h3", "chapter-title", (chapterDef && chapterDef.title) || (info && info.title) || ""));
    head.appendChild(make("p", "chapter-text", (chapterDef && chapterDef.text) || ""));
    dom.morningChapter.appendChild(head);
    dom.morningChapter.appendChild(make("p", "board-day", engine.dayLabel(data, state) + "の朝。今日も一歩ずつ。"));

    var entries = goalEntries(info);
    if (!entries.length) {
      dom.morningGoals.appendChild(make("p", "board-empty", "この章の目標はなし。自由に動こう。"));
    } else {
      entries.forEach(function (entry) {
        var target = entry.target;
        if (typeof target !== "number" || target <= 0) return;
        var current = (state.chapterGoals && typeof state.chapterGoals[entry.key] === "number") ? state.chapterGoals[entry.key] : 0;
        var row = make("div", "goal-row");
        row.appendChild(make("span", "goal-label", GOAL_LABELS[entry.key] || entry.key));
        row.appendChild(make("span", "goal-count", current + " / " + target));
        var bar = make("div", "goal-bar");
        var fill = make("span", "goal-fill");
        fill.style.width = clamp(current / target * 100, 0, 100) + "%";
        bar.appendChild(fill);
        row.appendChild(bar);
        dom.morningGoals.appendChild(row);
      });
    }

    var here = occupantsAt(playerPlace());
    dom.morningCompany.appendChild(make("p", "company-current", "現在地: " + playerPlace()));
    dom.morningCompany.appendChild(make("p", "company-here",
      here.length ? "同席: " + here.map(charName).join("、") : "同席: 誰もいない"));
    var locList = make("ul", "company-list");
    npcIds().forEach(function (id) {
      var place = state.locations ? state.locations[id] : "";
      var li = make("li", "company-item" + (place === playerPlace() ? " is-here" : ""));
      var dot = make("span", "company-dot", charInitial(id));
      dot.style.setProperty("--char-color", charColor(id));
      li.appendChild(dot);
      li.appendChild(make("span", "company-name", charName(id)));
      li.appendChild(make("span", "company-place", place || "？"));
      locList.appendChild(li);
    });
    dom.morningCompany.appendChild(locList);

    var due = needsMatchSafe();
    if (due) {
      dom.morningEvents.appendChild(make("p", "event-line event-match", "本日の試合: " + matchName(due)));
    } else {
      var bracket = state.bracket || {};
      var next = null;
      ["region", "semi", "final"].forEach(function (key) {
        if (!next && bracket[key] === "pending") next = key;
      });
      if (next) {
        dom.morningEvents.appendChild(make("p", "event-line", "次の試合: " + matchName(next) + "（未消化）"));
      } else {
        dom.morningEvents.appendChild(make("p", "event-line", "大会日程は消化済み。決勝の行方を見届けよう。"));
      }
    }
    dom.morningEvents.appendChild(make("p", "event-line",
      "物語 Beat 発火 " + ((state.story && Array.isArray(state.story.used)) ? state.story.used.length : 0) + " 件"));
    dom.morningEvents.appendChild(make("p", "event-line",
      "章イベントは条件達成か日末で自動発生。"));
  }

  function diaryEntries() {
    if (engineV3 && typeof engine.getDiary === "function") {
      try {
        var list = engine.getDiary(state, cast, content, data);
        if (Array.isArray(list)) return list;
      } catch (err) {
        /* フォールバックへ */
      }
    }
    return npcIds().map(function (id) {
      var place = state.locations ? state.locations[id] : "";
      var mood = engine.moodOf(state, id);
      return { charId: id, text: (place ? place + "にいた。" : "どこかにいた。") + "気分は" + mood + "。" };
    });
  }

  function rumorEntries() {
    if (engineV3 && typeof engine.getRumors === "function") {
      try {
        var list = engine.getRumors(state, cast, content, data);
        if (Array.isArray(list)) return list;
      } catch (err) {
        /* フォールバックへ */
      }
    }
    var out = [];
    var history = (state && state.pairHistory && typeof state.pairHistory === "object") ? state.pairHistory : {};
    Object.keys(history).slice(-4).forEach(function (key) {
      var parts = String(key).split("|");
      if (parts.length < 2) return;
      out.push({
        pairKey: key,
        text: charName(parts[0]) + "と" + charName(parts[1]) + "が何か話していたらしい。",
        witnessed: false
      });
    });
    return out;
  }

  function renderNightFeeds() {
    if (!dom.diaryPanel || !dom.rumorFeed) return;
    clear(dom.diaryPanel);
    clear(dom.rumorFeed);
    var diary = diaryEntries();
    if (!diary.length) dom.diaryPanel.appendChild(make("p", "board-empty", "日記はまだない。"));
    diary.slice(0, 6).forEach(function (entry) {
      var row = make("div", "diary-item");
      var head = make("div", "diary-head");
      var avatar = make("span", "rel-avatar", charInitial(entry.charId));
      avatar.style.setProperty("--char-color", charColor(entry.charId));
      head.appendChild(avatar);
      head.appendChild(make("span", "diary-name", charName(entry.charId)));
      row.appendChild(head);
      row.appendChild(make("p", "diary-text", entry.text || ""));
      dom.diaryPanel.appendChild(row);
    });
    var rumors = rumorEntries();
    if (!rumors.length) dom.rumorFeed.appendChild(make("p", "board-empty", "噂はまだない。"));
    rumors.slice(0, 6).forEach(function (rumor) {
      var item = make("div", "rumor-item" + (rumor.witnessed ? " is-witnessed" : ""));
      item.appendChild(make("span", "rumor-badge", rumor.witnessed ? "目撃" : "伝聞"));
      item.appendChild(make("span", "rumor-text", rumor.text || ""));
      dom.rumorFeed.appendChild(item);
    });
    renderIntentSummary();
  }

  function renderIntentSummary() {
    if (!dom.intentSummary || !state) return;
    clear(dom.intentSummary);
    var list = make("ul", "intent-list");
    var count = 0;
    npcIds().forEach(function (id) {
      var intent = intentOf(id);
      if (!intent) return;
      count += 1;
      var li = make("li", "intent-item");
      li.setAttribute("data-intent", intent.kind);
      li.setAttribute("data-char-id", id);
      var avatar = make("span", "rel-avatar", charInitial(id));
      avatar.style.setProperty("--char-color", charColor(id));
      li.appendChild(avatar);
      var body = make("span", "intent-body");
      var head = make("span", "intent-head");
      head.appendChild(make("span", "intent-name", charName(id)));
      head.appendChild(make("span", "intent-label", intentLabel(id, intent)));
      body.appendChild(head);
      var flavor = intentFlavor(id, intent);
      if (flavor) body.appendChild(make("span", "intent-flavor", flavor));
      li.appendChild(body);
      list.appendChild(li);
    });
    if (count) dom.intentSummary.appendChild(list);
    else dom.intentSummary.appendChild(make("p", "board-empty", "意図はまだ見えていない。"));

    dom.intentSummary.appendChild(make("p", "intent-encounter-title", "遭遇（知っている範囲）"));
    var encounters = encounterLines();
    if (!encounters.length) {
      dom.intentSummary.appendChild(make("p", "board-empty", "目撃も噂もまだない。"));
      return;
    }
    var encList = make("ul", "intent-encounter-list");
    encounters.forEach(function (enc) {
      var li = make("li", "intent-encounter" + (enc.witnessed ? " is-witnessed" : " is-heard"));
      li.appendChild(make("span", "intent-encounter-badge", enc.witnessed ? "目撃" : "伝聞"));
      li.appendChild(make("span", "intent-encounter-text", enc.text));
      encList.appendChild(li);
    });
    dom.intentSummary.appendChild(encList);
  }

  function playerMaskBit() {
    if (!state) return -1;
    var pid = state.playerId || playerId;
    for (var i = 0; i < characters.length; i += 1) {
      if (characters[i].id === pid) return i;
    }
    return -1;
  }

  function maskHas(mask, bit) {
    if (bit < 0 || typeof mask !== "number" || !isFinite(mask)) return false;
    return ((mask >> bit) & 1) === 1;
  }

  function encounterLines() {
    if (!state || !state.world || !Array.isArray(state.world.log)) return [];
    var logMax = (RULES && typeof RULES.WORLD_LOG_MAX === "number")
      ? RULES.WORLD_LOG_MAX
      : state.world.log.length;
    var bit = playerMaskBit();
    var out = [];
    state.world.log.slice(-logMax).slice(-ENCOUNTER_DISPLAY_MAX).forEach(function (entry) {
      if (!entry || typeof entry !== "object") return;
      var witnessed = maskHas(entry.witnessMask, bit);
      var heard = maskHas(entry.knowMask, bit);
      if (!witnessed && !heard) return;
      var names = [];
      if (typeof entry.pairKey === "string") {
        entry.pairKey.split("|").forEach(function (pid) {
          if (!pid) return;
          names.push(charById[pid] ? charName(pid) : pid.slice(0, 40));
        });
      }
      var who = names.length ? names.join("と") : "誰か";
      var kindLabel = ENCOUNTER_KIND_LABELS[entry.kind] || "出来事";
      if (witnessed) {
        out.push({
          witnessed: true,
          text: who + "の" + kindLabel + "を" + (entry.place ? entry.place + "で" : "") + "目撃。"
        });
      } else {
        out.push({ witnessed: false, text: who + "の話を噂で聞いた。" });
      }
    });
    return out;
  }

  function renderNightBoard() {
    clear(dom.nightLog);
    clear(dom.nightEffects);
    clear(dom.nightStats);

    var todayLabel = engine.dayLabel(data, state);
    var entries = (Array.isArray(state.log) ? state.log : []).filter(function (entry) {
      return engine.dayLabel(data, pseudoState(entry.tick)) === todayLabel;
    });
    if (!entries.length) {
      dom.nightLog.appendChild(make("p", "board-empty", "今日の記録はまだありません。"));
    } else {
      entries.slice(-10).forEach(function (entry) {
        var row = make("div", "night-log-item log-" + (entry.type || "action"));
        row.appendChild(make("span", "night-log-time", engine.slotLabel(data, pseudoState(entry.tick))));
        row.appendChild(make("span", "night-log-text", displayLogText(entry)));
        dom.nightLog.appendChild(row);
      });
    }

    var effects = describeEffects(state.lastEffects).slice(-8);
    if (!effects.length) {
      dom.nightEffects.appendChild(make("p", "board-empty", "関係値の変化はまだありません。"));
    } else {
      effects.forEach(function (item) {
        dom.nightEffects.appendChild(make("span", "effect-chip tone-" + item.tone, item.text));
      });
    }

    var stats = state.stats || {};
    [["skill", String(stats.skill) + " / " + RULES.STAT_MAX],
     ["stamina", String(stats.stamina) + " / " + RULES.STAT_MAX],
     ["funds", formatMoney(stats.funds)],
     ["gearLv", "Lv " + stats.gearLv + " / " + RULES.GEAR_MAX]].forEach(function (pair) {
      var row = make("div", "night-stat-row");
      row.appendChild(make("span", "night-stat-label", STAT_LABELS[pair[0]] || pair[0]));
      row.appendChild(make("span", "night-stat-value", pair[1]));
      dom.nightStats.appendChild(row);
    });

    renderNightFeeds();
  }

  /* ---------- Render: all ---------- */

  function renderAll() {
    if (!state) return;
    renderHeader();
    renderStage();
    renderStatus();
    renderRelations();
    renderMinimap();
    renderActionPanel();
    renderTimeline();
    renderIntentTicker();
    if (dom.morningBoard && !dom.morningBoard.hidden) renderMorningBoard();
    if (dom.nightBoard && !dom.nightBoard.hidden) renderNightBoard();
  }

  /* ---------- Backlog (state 外のリングバッファ) ---------- */

  function loadBacklog() {
    var raw = readRawStorage(BACKLOG_KEY);
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      if (!isPlainObject(parsed) || !Array.isArray(parsed.entries)) return [];
      return parsed.entries.filter(function (entry) {
        return isPlainObject(entry) && typeof entry.text === "string";
      }).slice(-BACKLOG_MAX).map(function (entry) {
        return {
          speaker: typeof entry.speaker === "string" ? entry.speaker : "narrator",
          text: entry.text.slice(0, 2000),
          time: typeof entry.time === "string" ? entry.time.slice(0, 40) : ""
        };
      });
    } catch (err) {
      return [];
    }
  }

  function saveBacklog() {
    try {
      window.localStorage.setItem(BACKLOG_KEY, JSON.stringify({ entries: backlog.slice(-BACKLOG_MAX) }));
    } catch (err) {
      /* 保存できなくても進行は止めない */
    }
  }

  function appendBacklog(entry) {
    if (!entry || typeof entry.text !== "string" || !entry.text) return;
    backlog.push({
      speaker: entry.speaker || "narrator",
      text: entry.text.slice(0, 2000),
      time: entry.time || ""
    });
    if (backlog.length > BACKLOG_MAX) backlog.splice(0, backlog.length - BACKLOG_MAX);
    saveBacklog();
  }

  function renderBacklog() {
    if (!dom.backlogList) return;
    clear(dom.backlogList);
    if (!backlog.length) {
      dom.backlogList.appendChild(make("p", "backlog-empty", "まだ台詞はありません。"));
      return;
    }
    backlog.forEach(function (entry) {
      var row = make("div", "backlog-item");
      var head = make("div", "backlog-head");
      head.appendChild(make("span", "backlog-speaker", entry.speaker === "narrator" ? "ナレーター" : charName(entry.speaker)));
      if (entry.time) head.appendChild(make("span", "backlog-time", entry.time));
      row.appendChild(head);
      row.appendChild(make("p", "backlog-text", entry.text));
      dom.backlogList.appendChild(row);
    });
    dom.backlogList.scrollTop = dom.backlogList.scrollHeight;
  }

  function openBacklog() {
    renderBacklog();
    openModal("backlog-modal");
  }

  function toggleBacklog() {
    if (isModalOpen("backlog-modal")) closeModal("backlog-modal");
    else openBacklog();
  }

  /* ---------- Dialogue dock ---------- */

  function eventTypeTitle(ev) {
    var type = ev && ev.type;
    if (type === "story") return "ストーリー";
    if (type === "fieldTalk") return "交流";
    if (type === "action") return "行動";
    if (type === "chapter") return "章";
    if (type === "decision") return "決断";
    if (type === "ending") return "エンディング";
    if (type === "match") return "試合";
    if (type === "world") return "世界";
    if (type === "arc") return "アーク";
    return "出来事";
  }

  function buildLineEl(line) {
    var speaker = line.speaker || "narrator";
    if (speaker === "narrator") {
      var narr = make("div", "line line-narrator");
      narr.setAttribute("data-speaker", "narrator");
      narr.appendChild(make("p", "line-text", ""));
      return narr;
    }
    var isPlayer = speaker === playerId;
    var el = make("div", "line " + (isPlayer ? "line-player" : "line-npc") + (line.inner ? " is-inner" : ""));
    el.setAttribute("data-speaker", speaker);
    el.style.setProperty("--avatar-color", charColor(speaker));
    var avatar = make("span", "line-avatar", charInitial(speaker));
    avatar.setAttribute("aria-hidden", "true");
    el.appendChild(avatar);
    var bubble = make("div", "bubble");
    var nameRow = make("div", "line-speaker-row");
    nameRow.appendChild(make("span", "line-speaker", charName(speaker)));
    if (line.inner) nameRow.appendChild(make("span", "inner-tag", "心の声"));
    bubble.appendChild(nameRow);
    bubble.appendChild(make("p", "line-text", ""));
    el.appendChild(bubble);
    return el;
  }

  function renderChoices() {
    clear(dom.dialogueChoices);
    if (!dialogue || !dialogue.choices || !dialogue.choices.length) {
      dom.dialogueChoices.hidden = true;
      return;
    }
    dialogue.choices.forEach(function (choice) {
      var btn = make("button", "btn choice-btn");
      btn.type = "button";
      btn.setAttribute("data-option", choice.id);
      btn.appendChild(make("span", "choice-label", choice.label || choice.id));
      if (choice.desc) btn.appendChild(make("span", "choice-desc", choice.desc));
      dom.dialogueChoices.appendChild(btn);
    });
    dom.dialogueChoices.hidden = false;
  }

  function renderDialogueEffects(spec) {
    clear(dom.dialogueEffects);
    var groups = [];
    function addGroup(label, items) {
      if (!items || !items.length) return;
      var group = make("div", "effect-group");
      group.appendChild(make("span", "effect-group-label", label));
      var chips = make("div", "effect-chips");
      items.forEach(function (item) {
        chips.appendChild(make("span", "effect-chip tone-" + (item.tone || "info"), item.text));
      });
      group.appendChild(chips);
      groups.push(group);
    }
    addGroup("関係値の変化", describeEffects(spec.effects));
    addGroup("ステータス変化", describeStats(spec.stats));
    addGroup("結果", spec.extras);
    if (!groups.length) {
      dom.dialogueEffects.hidden = true;
      return;
    }
    groups.forEach(function (group) { dom.dialogueEffects.appendChild(group); });
    dom.dialogueEffects.hidden = false;
  }

  function dialogueModeText() {
    var parts = [];
    if (settings.auto) parts.push("オート");
    if (settings.skipRead) parts.push("既読スキップ");
    return parts.join(" / ");
  }

  function syncDialogueToggles() {
    if (dom.dialogueAuto) dom.dialogueAuto.setAttribute("aria-pressed", settings.auto ? "true" : "false");
    if (dom.dialogueSkip) dom.dialogueSkip.setAttribute("aria-pressed", settings.skipRead ? "true" : "false");
    if (dom.dialogueMode) {
      var text = dialogueModeText();
      dom.dialogueMode.textContent = text;
      dom.dialogueMode.hidden = !text;
    }
  }

  function updateDialogueControls() {
    if (!dialogue) return;
    var d = dialogue;
    var hasChoices = !!(d.choices && d.choices.length);
    var more = d.index < d.lines.length - 1;
    dom.dialogueProgress.textContent = (d.lines.length ? Math.min(d.index + 1, d.lines.length) : 0) + " / " + d.lines.length;
    if (hasChoices) {
      dom.dialogueNext.disabled = true;
      dom.dialogueNext.textContent = "選んでください";
    } else if (d.typing) {
      dom.dialogueNext.disabled = false;
      dom.dialogueNext.textContent = "全文";
    } else {
      dom.dialogueNext.disabled = false;
      dom.dialogueNext.textContent = more ? "次へ" : "閉じる";
    }
    syncDialogueToggles();
  }

  function announceDialogueLine() {
    if (!dialogue || dialogue.announced) return;
    dialogue.announced = true;
    var line = dialogue.lines[dialogue.index] || {};
    var speaker = line.speaker || "narrator";
    var prefix = speaker === "narrator" ? "" : charName(speaker) + "。";
    announceToSr(prefix + dialogue.fullText);
  }

  function typeBaseDelay() {
    var value = TEXT_SPEED_MS[settings.textSpeed];
    return typeof value === "number" ? value : TEXT_SPEED_MS.normal;
  }

  function typeDelayFor(ch) {
    var base = typeBaseDelay();
    if (base <= 0) return 0;
    if ("、，".indexOf(ch) !== -1) return base + 80;
    if ("。！？!?…".indexOf(ch) !== -1) return base + 110;
    return base;
  }

  function clearAdvanceTimers() {
    if (autoTimer !== null) {
      window.clearTimeout(autoTimer);
      autoTimer = null;
    }
    if (skipTimer !== null) {
      window.clearTimeout(skipTimer);
      skipTimer = null;
    }
  }

  function scheduleAdvance() {
    clearAdvanceTimers();
    if (isWatching()) return;
    if (!dialogue || dialogue.typing || (dialogue.choices && dialogue.choices.length)) return;
    if (anyModalOpen()) return;
    if (settings.auto) {
      autoTimer = window.setTimeout(function () {
        autoTimer = null;
        if (anyModalOpen()) {
          scheduleAdvance();
          return;
        }
        if (dialogue) advanceDialogue();
      }, AUTO_ADVANCE_MS);
    } else if (settings.skipRead && isLineRead(dialogue.lineId)) {
      skipTimer = window.setTimeout(function () {
        skipTimer = null;
        if (anyModalOpen()) {
          scheduleAdvance();
          return;
        }
        if (dialogue) advanceDialogue();
      }, SKIP_ADVANCE_MS);
    }
  }

  function typeNext() {
    if (!dialogue || !dialogue.typing) return;
    var d = dialogue;
    if (d.shown >= d.fullText.length) {
      completeLine();
      return;
    }
    d.shown += 1;
    if (d.textEl) d.textEl.textContent = d.fullText.slice(0, d.shown);
    var ch = d.fullText.charAt(d.shown - 1);
    if (d.shown % 3 === 0) sfx.text();
    d.timer = window.setTimeout(typeNext, typeDelayFor(ch));
    if (dom.dialogueLines) dom.dialogueLines.scrollTop = dom.dialogueLines.scrollHeight;
  }

  function startLine() {
    if (!dialogue) return;
    clearAdvanceTimers();
    var line = dialogue.lines[dialogue.index] || {};
    var el = buildLineEl(line);
    dialogue.lineEl = el;
    dialogue.textEl = el.querySelector(".line-text");
    dialogue.fullText = (line.text === undefined || line.text === null) ? "" : String(line.text);
    dialogue.shown = 0;
    dialogue.typing = true;
    dialogue.completed = false;
    dialogue.announced = false;
    dialogue.lineId = lineIdFor(line.speaker || "narrator", dialogue.fullText);
    if (dialogue.textEl) dialogue.textEl.textContent = "";
    dom.dialogueLines.appendChild(el);
    dom.dialogueLines.scrollTop = dom.dialogueLines.scrollHeight;
    highlightSpeaker(line.speaker || "narrator");
    updateDialogueControls();
    var autoComplete = reducedMotion() || typeBaseDelay() <= 0 || (settings.skipRead && isLineRead(dialogue.lineId));
    if (autoComplete) {
      completeLine();
      return;
    }
    typeNext();
  }

  function completeLine() {
    if (!dialogue || dialogue.completed) return;
    if (dialogue.timer !== null) {
      window.clearTimeout(dialogue.timer);
      dialogue.timer = null;
    }
    dialogue.typing = false;
    dialogue.completed = true;
    dialogue.shown = dialogue.fullText.length;
    if (dialogue.textEl) dialogue.textEl.textContent = dialogue.fullText;
    announceDialogueLine();
    recordReadLine(dialogue.lineId);
    var line = dialogue.lines[dialogue.index] || {};
    appendBacklog({
      speaker: line.speaker || "narrator",
      text: dialogue.fullText,
      time: state ? formatTick(state.tick) : ""
    });
    updateDialogueControls();
    scheduleAdvance();
  }

  function openDialogue(spec, onClose) {
    if (dialogue) return false;
    var s = spec || {};
    dialogue = {
      lines: Array.isArray(s.lines) ? s.lines.slice() : [],
      index: 0,
      shown: 0,
      fullText: "",
      typing: false,
      completed: false,
      timer: null,
      textEl: null,
      lineEl: null,
      lineId: "",
      onClose: typeof onClose === "function" ? onClose : null,
      choices: Array.isArray(s.choices) ? s.choices.slice() : null,
      onChoose: typeof s.onChoose === "function" ? s.onChoose : null,
      chosen: false,
      announced: false,
      focusReturn: document.activeElement
    };
    dom.dialogueTitle.textContent = s.title || "出来事";
    dom.dialoguePlace.textContent = s.place ? "場所: " + s.place : "";
    clear(dom.dialogueLines);
    clear(dom.dialogueChoices);
    dom.dialogueChoices.hidden = true;
    renderDialogueEffects(s);
    dom.dialogueProgress.textContent = "0 / " + dialogue.lines.length;
    dom.dialogueNext.disabled = false;
    dom.dialogueOverlay.hidden = false;
    setPhase(PHASES.DIALOGUE);
    if (dialogue.lines.length) startLine();
    else updateDialogueControls();
    if (dialogue.choices) {
      renderChoices();
      var firstChoice = dom.dialogueChoices.querySelector("button");
      safeFocus(firstChoice || dom.dialogueNext);
    } else {
      safeFocus(dom.dialogueNext);
    }
    return true;
  }

  function advanceDialogue() {
    if (!dialogue) return;
    clearAdvanceTimers();
    if (dialogue.choices && dialogue.choices.length) return;
    if (dialogue.typing) {
      completeLine();
      return;
    }
    if (dialogue.index < dialogue.lines.length - 1) {
      dialogue.index += 1;
      startLine();
      return;
    }
    closeDialogue();
  }

  function closeDialogue() {
    if (!dialogue) return;
    clearAdvanceTimers();
    flushMeta();
    var cb = dialogue.onClose;
    var focusReturn = dialogue.focusReturn;
    if (dialogue.timer !== null) window.clearTimeout(dialogue.timer);
    dialogue = null;
    dom.dialogueOverlay.hidden = true;
    dom.dialogueChoices.hidden = true;
    dom.dialogueEffects.hidden = true;
    clear(dom.dialogueLines);
    clear(dom.dialogueEffects);
    clear(dom.dialogueChoices);
    clearSpotlight();
    if (focusReturn && document.contains(focusReturn) && !focusReturn.closest("[hidden]")) safeFocus(focusReturn);
    if (cb) cb();
  }

  function floatNumber(text, tone) {
    if (!dom.stageFloatLayer) return;
    var el = make("span", "float-num " + (tone === "down" ? "is-down" : "is-up"), text);
    var offsets = ["10%", "34%", "58%", "82%"];
    el.style.left = offsets[floatIndex % offsets.length];
    floatIndex += 1;
    dom.stageFloatLayer.appendChild(el);
    window.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1400);
  }

  function spawnEventFloats(ev) {
    var effects = Array.isArray(ev.effects) ? ev.effects : [];
    effects.forEach(function (e) {
      if (!e || typeof e.delta !== "number" || !isFinite(e.delta) || e.delta === 0) return;
      floatNumber(axisGlyph(e.axis) + " " + (axisLabel(e.axis) || "") + " " + formatSigned(e.delta), e.delta > 0 ? "up" : "down");
    });
    var stats = ev.statChanges || {};
    Object.keys(stats).forEach(function (key) {
      var value = stats[key];
      if (typeof value !== "number" || !isFinite(value) || value === 0) return;
      floatNumber((STAT_LABELS[key] || key) + " " + formatSigned(value), value > 0 ? "up" : "down");
    });
  }

  function eventDialogueSpec(ev) {
    var extras = [];
    if (ev && ev.type === "match") {
      if (typeof ev.power === "number") extras.push({ text: "パワー " + ev.power + " / 基準 " + ev.threshold, tone: "info" });
      if (ev.rank) extras.push({ text: "ランク " + ev.rank, tone: "info" });
      if (ev.won !== undefined) {
        if (ev.kind === "final") {
          extras.push({ text: ev.won ? "勝利" : "敗北", tone: ev.won ? "up" : "down" });
        } else {
          extras.push({ text: "通過", tone: "up" });
          if (typeof ev.power === "number" && typeof ev.threshold === "number" && ev.power < ev.threshold) {
            extras.push({ text: "辛勝（判定は相手、連携で突破）", tone: "info" });
          }
        }
      }
      if (Array.isArray(ev.supports)) {
        ev.supports.forEach(function (support) {
          if (!support) return;
          extras.push({ text: (support.name || support.id || "サポート") + (support.detail ? "（" + support.detail + "）" : ""), tone: "info" });
        });
      }
    }
    return {
      title: ev.title || eventTypeTitle(ev),
      place: ev.place || "",
      lines: Array.isArray(ev.lines) ? ev.lines : [],
      effects: ev.effects || [],
      stats: ev.statChanges || {},
      extras: extras
    };
  }

  function openEventDialogue(ev, onClose) {
    var spec = eventDialogueSpec(ev || {});
    var opened = openDialogue(spec, onClose);
    if (!opened) return false;
    spawnEventFloats(ev || {});
    var effects = Array.isArray(ev && ev.effects) ? ev.effects : [];
    var up = effects.some(function (e) { return e && e.delta > 0; });
    var down = effects.some(function (e) { return e && e.delta < 0; });
    if (up) sfx.relationUp();
    else if (down) sfx.relationDown();
    return true;
  }

  /* ---------- Timing gauge (work) ---------- */

  function precisionFromPos(pos) {
    return clamp(Math.round(100 - Math.abs(pos - 50) * 2), 0, 100);
  }

  function gaugePeriod(kind) {
    if (engine && typeof engine.timingGaugePeriod === "function") {
      try {
        var period = (engineV3 && engine.timingGaugePeriod.length >= 3)
          ? engine.timingGaugePeriod(makeCtx(), state, kind)
          : engine.timingGaugePeriod(state, kind);
        if (typeof period === "number" && isFinite(period) && period > 0) return period;
      } catch (err) {
        /* RULES へ */
      }
    }
    return RULES.GAUGE_PERIOD_MS;
  }

  function updateGaugeA11y(gaugeEl, valueEl, session, t) {
    if (!gaugeEl) return;
    if (session.lastA11yAt !== null && t - session.lastA11yAt < GAUGE_A11Y_INTERVAL_MS) return;
    session.lastA11yAt = t;
    var value = Math.round(session.pos);
    gaugeEl.setAttribute("aria-valuenow", String(value));
    gaugeEl.setAttribute("aria-valuetext", "位置 " + value + " / 100");
    if (valueEl) valueEl.textContent = String(value);
  }

  function resetGaugeA11y(gaugeEl, valueEl) {
    if (!gaugeEl) return;
    gaugeEl.setAttribute("aria-valuenow", "50");
    gaugeEl.setAttribute("aria-valuetext", "位置 50 / 100");
    if (valueEl) valueEl.textContent = "50";
  }

  function startWorkLoop() {
    if (!workSession) return;
    var session = workSession;
    session.active = true;
    session.pos = 50;
    session.lastA11yAt = null;
    var period = gaugePeriod("work");
    var start = nowMs();
    function frame(ts) {
      if (workSession !== session || !session.active) return;
      var t = typeof ts === "number" ? ts : nowMs();
      var phaseT = ((t - start) / period) % 1;
      var pos = phaseT < 0.5 ? phaseT * 200 : (1 - phaseT) * 200;
      session.pos = clamp(pos, 0, 100);
      dom.workMarker.style.left = session.pos.toFixed(2) + "%";
      updateGaugeA11y(dom.workGauge, dom.workGaugeValue, session, t);
      session.raf = window.requestAnimationFrame(frame);
    }
    session.raf = window.requestAnimationFrame(frame);
  }

  function openWorkGauge() {
    if (!state || dialogue || matchSession || workSession) return;
    workSession = { active: false, pos: 50, raf: null, lastA11yAt: null };
    dom.workPanel.hidden = false;
    dom.workResult.textContent = "";
    dom.workStop.disabled = false;
    resetGaugeA11y(dom.workGauge, dom.workGaugeValue);
    if (dom.actionSection) dom.actionSection.classList.add("is-busy");
    startWorkLoop();
    safeFocus(dom.workStop);
  }

  function stopWorkGauge() {
    if (!workSession || !workSession.active) return;
    var session = workSession;
    workSession.active = false;
    if (workSession.raf !== null) {
      window.cancelAnimationFrame(workSession.raf);
      workSession.raf = null;
    }
    var precision = precisionFromPos(workSession.pos);
    dom.workStop.disabled = true;
    if (precision >= 70) sfx.success();
    else sfx.fail();
    var beforeFunds = (state.stats && typeof state.stats.funds === "number") ? state.stats.funds : 0;
    var applied = applyAction({ type: "work", precision: precision });
    if (!applied) {
      workSession = null;
      dom.workPanel.hidden = true;
      dom.workResult.textContent = "";
      if (dom.actionSection) dom.actionSection.classList.remove("is-busy");
      return;
    }
    var afterFunds = (applied.state.stats && typeof applied.state.stats.funds === "number")
      ? applied.state.stats.funds
      : beforeFunds;
    dom.workResult.textContent = "精度 " + precision + " ／ 獲得 " + formatMoney(afterFunds - beforeFunds);
    window.requestAnimationFrame(function () {
      window.setTimeout(function () {
        if (workSession !== session) return;
        workSession = null;
        if (dom.actionSection) dom.actionSection.classList.remove("is-busy");
        dom.workPanel.hidden = true;
        dom.workResult.textContent = "";
        if (applied.event) openEventDialogue(applied.event, function () { proceed(); });
        else proceed();
      }, 700);
    });
  }

  /* ---------- Match screen ---------- */

  function opponentFor(kind) {
    if (kind === "final") {
      return { name: charName("kurogane_jr"), charId: "kurogane_jr", color: charColor("kurogane_jr") };
    }
    if (kind === "semi") {
      return { name: charName("akagi"), charId: "akagi", color: charColor("akagi") };
    }
    return { name: "予選ブロック代表", charId: null, color: "#94a3b8" };
  }

  function createMatchSession(kind) {
    var rounds = 1;
    if (RULES.MATCH_ROUNDS && typeof RULES.MATCH_ROUNDS[kind] === "number") rounds = RULES.MATCH_ROUNDS[kind];
    if (state.match && typeof state.match.rounds === "number") rounds = state.match.rounds;
    var scores = (state.match && Array.isArray(state.match.scores)) ? state.match.scores.slice() : [];
    var completed = scores.length;
    if (!completed && state.match && typeof state.match.round === "number") {
      completed = Math.min(rounds, state.match.round);
    }
    return {
      kind: kind,
      rounds: rounds,
      completed: completed,
      pos: 50,
      gaugeActive: false,
      raf: null,
      scores: scores,
      result: null,
      resultEvent: null
    };
  }

  function beginMatch(kind) {
    var matchKind = kind || (state.match && state.match.kind) || "region";
    if (!state.match) {
      var res = null;
      try {
        res = callEngine("startMatch",
          [makeCtx(), state, matchKind],
          [data, content, state, matchKind]);
      } catch (err) {
        toast("試合を開始できませんでした: " + (err && err.message ? err.message : err), "bad");
        return;
      }
      if (!res || !res.ok) {
        setPhase(PHASES.ACTION);
        renderAll();
        toast((res && res.error) ? res.error : "試合を開始できませんでした", "bad");
        return;
      }
      state = res.state;
      autoSave();
    }
    matchSession = createMatchSession(matchKind);
    openMatchScreen();
  }

  function renderMatchBracket() {
    clear(dom.matchBracket);
    var bracket = (state && state.bracket) ? state.bracket : {};
    ["region", "semi", "final"].forEach(function (key) {
      var value = bracket[key] || "pending";
      var item = make("div", "bracket-item bracket-" + value +
        (matchSession && matchSession.kind === key ? " is-current" : ""));
      item.appendChild(make("span", "bracket-label", MATCH_FALLBACK[key]));
      item.appendChild(make("span", "bracket-state", BRACKET_LABELS[value] || value));
      dom.matchBracket.appendChild(item);
    });
  }

  function renderMatchStrategy() {
    clear(dom.matchStrategies);
    var kind = matchSession ? matchSession.kind : "region";
    var def = (content && content.matches) ? content.matches[kind] : null;
    var labels = (def && def.strategy) ? def.strategy : {};
    ["attack", "guard", "bond"].forEach(function (key) {
      var btn = make("button", "btn strategy-btn strategy-" + key);
      btn.type = "button";
      btn.setAttribute("data-strategy", key);
      btn.appendChild(make("span", "strategy-name", labels[key] || STRATEGY_FALLBACK[key]));
      btn.appendChild(make("span", "strategy-desc", STRATEGY_HINTS[key]));
      dom.matchStrategies.appendChild(btn);
    });
    clear(dom.matchTips);
    var tips = (def && Array.isArray(def.tips)) ? def.tips : [];
    tips.forEach(function (tip) {
      dom.matchTips.appendChild(make("li", "match-tip", String(tip)));
    });
    dom.matchTips.hidden = tips.length === 0;
  }

  function matchIsComplete() {
    if (!matchSession) return false;
    var rounds = matchSession.rounds;
    var match = (state && state.match) ? state.match : null;
    var scores = (match && Array.isArray(match.scores)) ? match.scores : matchSession.scores;
    var round = (match && typeof match.round === "number") ? match.round : matchSession.completed;
    return (Array.isArray(scores) && scores.length >= rounds) || round >= rounds;
  }

  function supportLabel(id) {
    return SUPPORT_LABELS[id] || String(id || "サポート");
  }

  function showSupportBanner() {
    if (!dom.matchSupportBanner) return;
    if (supportBannerTimer !== null) {
      window.clearTimeout(supportBannerTimer);
      supportBannerTimer = null;
    }
    var ids = (state && state.match && Array.isArray(state.match.support)) ? state.match.support : [];
    if (!ids.length) {
      dom.matchSupportBanner.hidden = true;
      return;
    }
    dom.matchSupportBanner.hidden = false;
    dom.matchSupportBanner.textContent = "サポート発動: " + ids.map(supportLabel).join(" / ");
    dom.matchSupportBanner.classList.remove("is-active");
    void dom.matchSupportBanner.offsetWidth;
    dom.matchSupportBanner.classList.add("is-active");
    sfx.support();
    supportBannerTimer = window.setTimeout(function () {
      supportBannerTimer = null;
      if (dom.matchSupportBanner) dom.matchSupportBanner.hidden = true;
    }, 2800);
  }

  function showVsCutin(opponentName) {
    if (!dom.matchVsCutin) return;
    if (vsCutinTimer !== null) {
      window.clearTimeout(vsCutinTimer);
      vsCutinTimer = null;
    }
    if (reducedMotion()) {
      dom.matchVsCutin.hidden = true;
      return;
    }
    if (dom.matchVsPlayerName) dom.matchVsPlayerName.textContent = charName(playerId);
    if (dom.matchVsOpponentName) dom.matchVsOpponentName.textContent = opponentName || "相手";
    dom.matchVsCutin.hidden = false;
    dom.matchVsCutin.classList.remove("is-active");
    void dom.matchVsCutin.offsetWidth;
    dom.matchVsCutin.classList.add("is-active");
    vsCutinTimer = window.setTimeout(function () {
      vsCutinTimer = null;
      if (dom.matchVsCutin) {
        dom.matchVsCutin.hidden = true;
        dom.matchVsCutin.classList.remove("is-active");
      }
    }, 1150);
  }

  function openMatchScreen() {
    if (!matchSession) return;
    setPhase(PHASES.MATCH);
    showScreen("match");
    var kind = matchSession.kind;
    var def = (content && content.matches) ? content.matches[kind] : null;
    dom.matchTitle.textContent = (def && def.title) ? def.title : matchName(kind) + " 試合";
    dom.matchKind.textContent = matchName(kind);
    var opp = opponentFor(kind);
    dom.matchOpponentName.textContent = opp.name;
    dom.matchOpponentVisual.innerHTML = bustSvg(opp.charId);
    dom.matchOpponentVisual.style.setProperty("--char-color", opp.color);
    dom.matchPlayerVisual.innerHTML = bustSvg(state.playerId || playerId);
    dom.matchPlayerVisual.style.setProperty("--char-color", charColor(playerId));
    dom.matchPlayerName.textContent = charName(playerId);
    dom.matchCommentary.textContent = (def && def.intro) ? def.intro : "";
    hideMatchError();
    resetMatchResultPanel();
    dom.matchGaugePanel.hidden = true;
    dom.matchStrategyPanel.hidden = false;
    dom.matchTimingResult.textContent = "";
    dom.matchTimingResult.className = "match-timing-result";
    renderMatchBracket();
    renderMatchStrategy();
    renderMatchStatus();
    showVsCutin(opp.name);
    showSupportBanner();
    if (state.match && matchIsComplete()) {
      /* 最終ラウンド保存後に閉じたセーブの再開: ゲージを再開せず結果確定へ直行する */
      matchSession.completed = matchSession.rounds;
      if (state.match && Array.isArray(state.match.scores)) {
        matchSession.scores = state.match.scores.slice();
      }
      dom.matchStrategyPanel.hidden = true;
      dom.matchGaugePanel.hidden = true;
      renderMatchStatus();
      finishMatchFlow();
      return;
    }
    if (state.match && state.match.strategy) {
      dom.matchStrategyPanel.hidden = true;
      startMatchGauge();
    } else {
      var first = dom.matchStrategies.querySelector("button");
      safeFocus(first);
    }
  }

  function showMatchError(message, retry) {
    var text = message || "試合を続けられませんでした";
    if (!dom.matchError) {
      toast(text, "bad");
      return;
    }
    dom.matchError.hidden = false;
    dom.matchError.textContent = text;
    if (dom.matchRetry) {
      dom.matchRetry.hidden = !retry;
      if (retry && !anyModalOpen()) safeFocus(dom.matchRetry);
    }
  }

  function hideMatchError() {
    if (dom.matchError) {
      dom.matchError.hidden = true;
      dom.matchError.textContent = "";
    }
    if (dom.matchRetry) dom.matchRetry.hidden = true;
  }

  function chooseMatchStrategy(strategy) {
    if (!matchSession || matchSession.result) return;
    var res = null;
    try {
      res = (engineV3 && engine.chooseStrategy.length >= 3)
        ? engine.chooseStrategy(makeCtx(), state, strategy)
        : engine.chooseStrategy(state, strategy);
    } catch (err) {
      showMatchError("作戦を選べませんでした。", false);
      return;
    }
    if (!res || !res.ok) {
      showMatchError((res && res.error) ? res.error : "作戦を選べませんでした。", false);
      return;
    }
    state = res.state;
    autoSave();
    sfx.ui();
    dom.matchStrategyPanel.hidden = true;
    renderMatchStatus();
    startMatchGauge();
  }

  function renderMatchStatus() {
    if (!matchSession) return;
    var scores = (state.match && Array.isArray(state.match.scores)) ? state.match.scores : matchSession.scores;
    var completed = Math.max(matchSession.completed, scores.length);
    var current = Math.min(matchSession.rounds, completed + 1);
    dom.matchRound.textContent = "ラウンド " + current + " / " + matchSession.rounds;
    dom.matchScoreList.textContent = scores.length ? "スコア: " + scores.join(" / ") : "";
  }

  function matchGaugePeriodMs() {
    var base = gaugePeriod("match");
    var roundIndex = matchSession ? Math.max(0, matchSession.completed) : 0;
    var factor = Math.min(1.8, 1 + roundIndex * 0.18);
    return Math.max(360, Math.round(base / factor));
  }

  function startMatchGauge() {
    if (!matchSession || matchSession.result || matchSession.gaugeActive) return;
    matchSession.gaugeActive = true;
    matchSession.pos = 50;
    matchSession.lastA11yAt = null;
    hideMatchError();
    dom.matchGaugePanel.hidden = false;
    dom.matchStop.disabled = false;
    resetGaugeA11y(dom.matchGauge, dom.matchGaugeValue);
    dom.matchTimingResult.textContent = "";
    dom.matchTimingResult.className = "match-timing-result";
    var period = matchGaugePeriodMs();
    var start = nowMs();
    var session = matchSession;
    function frame(ts) {
      if (matchSession !== session || !session.gaugeActive) return;
      var t = typeof ts === "number" ? ts : nowMs();
      var phaseT = ((t - start) / period) % 1;
      var pos = phaseT < 0.5 ? phaseT * 200 : (1 - phaseT) * 200;
      session.pos = clamp(pos, 0, 100);
      dom.matchMarker.style.left = session.pos.toFixed(2) + "%";
      updateGaugeA11y(dom.matchGauge, dom.matchGaugeValue, session, t);
      session.raf = window.requestAnimationFrame(frame);
    }
    session.raf = window.requestAnimationFrame(frame);
    safeFocus(dom.matchStop);
  }

  function matchImpact(perfect) {
    if (!dom.matchArena || reducedMotion()) return;
    dom.matchArena.classList.remove("is-impact", "is-perfect");
    void dom.matchArena.offsetWidth;
    dom.matchArena.classList.add("is-impact");
    if (perfect) dom.matchArena.classList.add("is-perfect");
    if (impactTimer !== null) window.clearTimeout(impactTimer);
    impactTimer = window.setTimeout(function () {
      impactTimer = null;
      if (dom.matchArena) dom.matchArena.classList.remove("is-impact", "is-perfect");
    }, 280);
  }

  function stopMatchGauge() {
    if (!matchSession || !matchSession.gaugeActive) return;
    matchSession.gaugeActive = false;
    if (matchSession.raf !== null) {
      window.cancelAnimationFrame(matchSession.raf);
      matchSession.raf = null;
    }
    recordMatchTiming(precisionFromPos(matchSession.pos));
  }

  /* 手動ゲージ停止とウォッチ自動適用の共通後処理。 */
  function recordMatchTiming(precision) {
    if (!matchSession) return;
    var perfect = precision >= 90;
    matchImpact(perfect);
    var res = null;
    try {
      res = callEngine("submitTiming",
        [makeCtx(), state, precision],
        [data, state, precision]);
    } catch (err) {
      showMatchError("タイミングを記録できませんでした。", true);
      return;
    }
    if (!res || res.ok === false || !res.state) {
      showMatchError((res && res.error) ? res.error : "タイミングを記録できませんでした。", true);
      return;
    }
    state = res.state;
    autoSave();
    matchSession.completed += 1;
    matchSession.scores = (state.match && Array.isArray(state.match.scores))
      ? state.match.scores.slice()
      : matchSession.scores.concat([precision]);
    if (matchSession.scores.length > matchSession.completed) matchSession.completed = matchSession.scores.length;
    var good = precision >= 70;
    dom.matchTimingResult.textContent = perfect
      ? "PERFECT! 精度 " + precision
      : "精度 " + precision + (good ? " — 好調！" : " — まだ伸びる");
    dom.matchTimingResult.classList.toggle("is-perfect", perfect);
    dom.matchTimingResult.classList.toggle("is-good", good && !perfect);
    dom.matchTimingResult.classList.toggle("is-bad", !good);
    dom.matchTimingResult.classList.remove("is-sparkle", "is-shake");
    void dom.matchTimingResult.offsetWidth;
    dom.matchTimingResult.classList.add(good ? "is-sparkle" : "is-shake");
    if (perfect) sfx.perfect();
    else if (good) sfx.matchGood();
    else sfx.matchBad();
    renderMatchStatus();
    var matchDef = (content && content.matches) ? content.matches[matchSession.kind] : null;
    var roundLines = (matchDef && Array.isArray(matchDef.roundLines)) ? matchDef.roundLines : [];
    var roundLine = roundLines[matchSession.completed - 1];
    if (roundLine) {
      dom.matchCommentary.textContent = "第" + matchSession.completed + "ラウンド: " + String(roundLine);
    }
    var session = matchSession;
    if (session.completed >= session.rounds) {
      window.setTimeout(function () {
        if (matchSession === session) finishMatchFlow();
      }, 900);
    } else {
      window.setTimeout(function () {
        if (matchSession === session && !session.result) startMatchGauge();
      }, 900);
    }
  }

  function resetMatchResultPanel() {
    if (dom.matchResultTitle) dom.matchResultTitle.textContent = "結果";
    if (dom.matchPower) dom.matchPower.textContent = "-";
    if (dom.matchThreshold) dom.matchThreshold.textContent = "-";
    if (dom.matchRank) dom.matchRank.textContent = "-";
    if (dom.matchVerdict) {
      dom.matchVerdict.hidden = true;
      dom.matchVerdict.textContent = "";
      dom.matchVerdict.className = "match-verdict";
    }
    if (dom.matchSupports) clear(dom.matchSupports);
    if (dom.matchBreakdown) clear(dom.matchBreakdown);
    if (dom.matchResult) {
      dom.matchResult.hidden = true;
      dom.matchResult.classList.remove("is-win", "is-lose", "is-pass");
    }
  }

  function renderMatchBreakdown(result) {
    if (!dom.matchBreakdown) return;
    clear(dom.matchBreakdown);
    function row(label, value) {
      var li = make("li", "breakdown-row");
      li.appendChild(make("span", "breakdown-label", label));
      li.appendChild(make("span", "breakdown-value", value));
      dom.matchBreakdown.appendChild(li);
    }
    var scores = matchSession && Array.isArray(matchSession.scores) ? matchSession.scores : [];
    if (scores.length) row("ラウンドスコア", scores.join(" / "));
    if (typeof result.avgTiming === "number") row("タイミング平均", formatNumber(result.avgTiming));
    if (typeof result.avgBond === "number") row("絆平均", formatNumber(result.avgBond));
    if (result.strategy) row("作戦", STRATEGY_FALLBACK[result.strategy] || result.strategy);
    var supports = Array.isArray(result.supports) ? result.supports : [];
    row("サポート", supports.length ? supports.map(function (s) { return s.name || s.id; }).join(" / ") : "なし");
    if (typeof result.power === "number" && typeof result.threshold === "number") {
      row("判定", "パワー " + result.power + " / 基準 " + result.threshold +
        (result.power >= result.threshold ? "（到達）" : "（不足）"));
    }
  }

  function renderMatchResult(result, ev) {
    var kind = matchSession ? matchSession.kind : "region";
    var isFinal = kind === "final";
    var passed = isFinal ? !!result.won : true;
    dom.matchPower.textContent = (typeof result.power === "number") ? String(result.power) : "-";
    dom.matchThreshold.textContent = (typeof result.threshold === "number") ? String(result.threshold) : "-";
    dom.matchRank.textContent = result.rank || "—";
    clear(dom.matchSupports);
    var supports = Array.isArray(result.supports) ? result.supports : [];
    if (!supports.length) {
      dom.matchSupports.appendChild(make("li", "support-none", "発動サポートなし"));
    } else {
      supports.forEach(function (support) {
        if (!support) return;
        var li = make("li", "support-item");
        li.appendChild(make("span", "support-name", support.name || support.id || "サポート"));
        if (support.detail) li.appendChild(make("span", "support-detail", String(support.detail)));
        dom.matchSupports.appendChild(li);
      });
    }
    renderMatchBreakdown(result);
    dom.matchResult.hidden = false;
    dom.matchResult.classList.toggle("is-win", passed);
    dom.matchResult.classList.toggle("is-pass", !isFinal);
    dom.matchResult.classList.toggle("is-lose", !passed);
    if (dom.matchResultTitle) dom.matchResultTitle.textContent = isFinal ? "結果" : "結果: 通過";
    if (dom.matchVerdict) {
      var verdictText;
      var verdictClass;
      if (isFinal) {
        verdictText = result.won ? "勝利" : "敗北";
        verdictClass = result.won ? "is-win" : "is-lose";
      } else {
        verdictText = "通過";
        verdictClass = "is-pass";
        if (typeof result.power === "number" && typeof result.threshold === "number" && result.power < result.threshold) {
          verdictText = "通過（辛勝: 判定は相手、連携で突破）";
        }
      }
      dom.matchVerdict.hidden = false;
      dom.matchVerdict.textContent = verdictText;
      dom.matchVerdict.className = "match-verdict " + verdictClass;
    }
    safeFocus(dom.matchContinue);
    if (passed) sfx.win();
    else sfx.lose();
    if (isFinal && result.won && !reducedMotion()) spawnConfetti(dom.matchScreen);
  }

  function spawnConfetti(host) {
    if (!host || reducedMotion()) return;
    var colors = ["#f59e0b", "#38bdf8", "#f472b6", "#4ade80", "#a78bfa"];
    for (var i = 0; i < 26; i += 1) {
      var piece = make("span", "confetti");
      piece.style.left = ((i * 37) % 100) + "%";
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = ((i % 8) * 60) + "ms";
      piece.style.setProperty("--drift", ((i % 7) - 3) * 12 + "px");
      host.appendChild(piece);
      (function (el) {
        window.setTimeout(function () {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 2400);
      })(piece);
    }
  }

  function retryMatchAfterError() {
    if (!matchSession || matchSession.result) return;
    hideMatchError();
    if (matchIsComplete()) finishMatchFlow();
    else startMatchGauge();
  }

  function finishMatchFlow() {
    if (!matchSession || matchSession.result) return;
    var res = null;
    try {
      res = callEngine("finishMatch",
        [makeCtx(), state],
        [data, content, state]);
    } catch (err) {
      showMatchError("試合結果の計算に失敗しました。", true);
      return;
    }
    if (!res || res.ok === false || !res.state) {
      showMatchError((res && res.error) ? res.error : "試合結果を取得できませんでした。", true);
      return;
    }
    hideMatchError();
    state = res.state;
    autoSave();
    matchSession.result = res.result || {};
    matchSession.resultEvent = res.event || null;
    dom.matchGaugePanel.hidden = true;
    dom.matchStrategyPanel.hidden = true;
    if (typeof matchSession.result.avgTiming === "number" || typeof matchSession.result.avgBond === "number") {
      var avgText =
        "タイミング平均 " + formatNumber(matchSession.result.avgTiming) +
        " ／ 絆平均 " + formatNumber(matchSession.result.avgBond);
      dom.matchCommentary.textContent = dom.matchCommentary.textContent
        ? dom.matchCommentary.textContent + " ／ " + avgText
        : avgText;
    }
    renderMatchBracket();
    renderMatchResult(matchSession.result, matchSession.resultEvent);
    renderAll();
  }

  function copyObject(src) {
    var out = {};
    if (!src) return out;
    Object.keys(src).forEach(function (key) { out[key] = src[key]; });
    return out;
  }

  function closeMatchScreen() {
    if (matchSession) {
      matchSession.gaugeActive = false;
      if (matchSession.raf !== null) window.cancelAnimationFrame(matchSession.raf);
    }
    matchSession = null;
    hideMatchError();
    dom.matchGaugePanel.hidden = true;
    dom.matchResult.hidden = true;
    dom.matchStrategyPanel.hidden = false;
    showScreen("main");
    setPhase(PHASES.ACTION);
    renderAll();
  }

  function onMatchContinue() {
    if (!matchSession || !matchSession.result) return;
    var kind = matchSession.kind;
    var result = matchSession.result;
    var ev = matchSession.resultEvent;
    var def = (content && content.matches) ? content.matches[kind] : null;
    var isFinal = kind === "final";
    var passed = isFinal ? !!result.won : true;
    var textLines = passed
      ? ((def && Array.isArray(def.resultWin)) ? def.resultWin : [])
      : ((def && Array.isArray(def.resultLose)) ? def.resultLose : []);
    var lines = textLines.map(function (text) {
      return { speaker: "narrator", text: String(text) };
    });
    closeMatchScreen();
    if (!ev) {
      ev = {
        type: "match",
        kind: kind,
        title: matchName(kind),
        place: playerPlace(),
        lines: lines,
        effects: [],
        power: result.power,
        threshold: result.threshold,
        rank: result.rank,
        won: passed,
        supports: result.supports
      };
    } else if (lines.length && (!Array.isArray(ev.lines) || !ev.lines.length)) {
      ev = copyObject(ev);
      ev.lines = lines;
    }
    openEventDialogue(ev, proceed);
  }

  /* ---------- Ending ---------- */

  var OUTCOME_STAMP = { champion: "日本一", finalist: "準優勝", bad_burnout: "燃え尽き", bad_broken: "挫折", hidden: "秘話", "true": "真 END" };

  function registryEntries() {
    var registry = endings.registry || {};
    return Object.keys(registry).map(function (id) {
      return { id: id, entry: registry[id] || {} };
    }).sort(function (a, b) {
      return (Number(a.entry.order) || 0) - (Number(b.entry.order) || 0);
    });
  }

  function totals() {
    var epilogues = (content && content.epilogues) ? content.epilogues : {};
    var registry = registryEntries();
    return {
      endings: registry.length || Object.keys(epilogues).length,
      cards: Object.keys(endings.cards || {}).length || Object.keys(epilogues).length
    };
  }

  function seenEndingCount() {
    return registryEntries().length ? meta.seenEndings.length : meta.cards.length;
  }

  function endingRate() {
    var total = totals().endings;
    return total ? Math.floor(seenEndingCount() / total * 100) : 0;
  }

  function cardRate() {
    var total = totals().cards;
    return total ? Math.floor(meta.cards.length / total * 100) : 0;
  }

  function resolveEndingSafe() {
    if (!engineV3 || typeof engine.resolveEnding !== "function" || !state) return null;
    try {
      return engine.resolveEnding(makeCtx(), state);
    } catch (err) {
      return null;
    }
  }

  function getEndingInfoSafe() {
    var info = null;
    try {
      info = callEngine("getEndingInfo",
        [makeCtx(), state],
        [data, content, state, legacyCollection()]);
    } catch (err) {
      info = null;
    }
    return info;
  }

  function epilogueSafe(info) {
    var epi = null;
    try {
      epi = callEngine("epilogueFor",
        [makeCtx(), state],
        [data, content, state, legacyCollection()]);
    } catch (err) {
      epi = null;
    }
    if (!epi) {
      var cardId = info && info.card;
      if (cardId && content && content.epilogues) epi = content.epilogues[cardId];
    }
    return epi;
  }

  function knownMetaIds() {
    var hiddenIds = [];
    Object.keys(cast || {}).forEach(function (charId) {
      var ch = cast[charId];
      if (!ch || !Array.isArray(ch.hiddenLines)) return;
      ch.hiddenLines.forEach(function (line) {
        if (line && typeof line.id === "string" && line.id) hiddenIds.push(line.id);
      });
    });
    return {
      endingIds: Object.keys(endings.registry || {}),
      cardIds: Object.keys(endings.cards || {}),
      hiddenIds: hiddenIds
    };
  }

  function recordEnding(resolved, info) {
    if (!state) return;
    var key = (resolved && resolved.key) || state.endingKey || "";
    var cardId = (resolved && resolved.entry && resolved.entry.cardId) || (info && info.card) || "";
    var title = (resolved && resolved.entry && resolved.entry.title) || (info && info.title) || "";
    var already = key
      ? meta.seenEndings.indexOf(key) !== -1
      : (cardId ? meta.cards.indexOf(cardId) !== -1 : false);
    if (already) {
      if (cardId && meta.cards.indexOf(cardId) === -1) meta.cards.push(cardId);
      if (title && meta.titles.indexOf(title) === -1) meta.titles.push(title);
      saveMeta();
      return;
    }
    if (engineV3 && typeof engine.mergeMeta === "function") {
      try {
        meta = normalizeMetaLocal(engine.mergeMeta(meta, key, cardId, title, knownMetaIds()));
        saveMeta();
        return;
      } catch (err) {
        /* ローカルへ */
      }
    }
    if (key && meta.seenEndings.indexOf(key) === -1) meta.seenEndings.push(key);
    if (cardId && meta.cards.indexOf(cardId) === -1) meta.cards.push(cardId);
    if (title && meta.titles.indexOf(title) === -1) meta.titles.push(title);
    meta.clears += 1;
    saveMeta();
  }

  function outcomeStamp(resolved, info) {
    var outcome = resolved && resolved.entry ? resolved.entry.outcome : "";
    var uiMap = (content && content.ui && content.ui.endingOutcome) ? content.ui.endingOutcome : null;
    if (outcome && uiMap && typeof uiMap[outcome] === "string") return uiMap[outcome];
    if (outcome && OUTCOME_STAMP[outcome]) return OUTCOME_STAMP[outcome];
    if (info && info.rank) return info.rank;
    return (info && info.clear) ? "日本一" : "完走";
  }

  function renderEnding(info, epilogue, resolved) {
    var isClear = !!info.clear;
    dom.endingCard.classList.toggle("is-clear", isClear);
    dom.endingCard.classList.toggle("is-ending", !isClear);
    dom.endingHeadline.textContent = isClear ? "CLEAR" : "ENDING";
    dom.endingRank.textContent = info.rank || (isClear ? "日本一" : "あと一歩");
    dom.endingTitle.textContent = info.title || "";
    dom.endingTagline.textContent = info.tagline || "";
    if (dom.endingOutcome) {
      dom.endingOutcome.textContent = (resolved && resolved.entry && resolved.entry.title) || info.rank || "";
    }
    if (dom.endingStamp) {
      dom.endingStamp.textContent = outcomeStamp(resolved, info);
      dom.endingStamp.setAttribute("data-outcome", (resolved && resolved.entry && resolved.entry.outcome) || "");
    }

    var epiTitle = "";
    var epiText = "";
    if (epilogue) {
      if (typeof epilogue === "string") {
        epiText = epilogue;
      } else {
        epiTitle = epilogue.title || "";
        epiText = epilogue.text || "";
      }
    }
    dom.endingEpilogueTitle.textContent = epiTitle;
    dom.endingEpilogueText.textContent = epiText;

    clear(dom.endingStats);
    var stats = state.stats || {};
    [
      ["実力", String(stats.skill) + " / " + RULES.STAT_MAX],
      ["体力", String(stats.stamina) + " / " + RULES.STAT_MAX],
      ["資金", formatMoney(stats.funds)],
      ["機体Lv", "Lv " + stats.gearLv + " / " + RULES.GEAR_MAX],
      ["到達", engine.dayLabel(data, state)]
    ].forEach(function (pair) {
      var card = make("div", "ending-stat");
      card.appendChild(make("span", "ending-stat-label", pair[0]));
      card.appendChild(make("span", "ending-stat-value", pair[1]));
      dom.endingStats.appendChild(card);
    });

    clear(dom.endingRelations);
    npcIds().forEach(function (id) {
      var ch = charById[id] || {};
      var card = make("div", "ending-rel-card");
      var head = make("div", "ending-rel-head");
      var avatar = make("span", "rel-avatar", charInitial(id));
      avatar.style.setProperty("--char-color", charColor(id));
      head.appendChild(avatar);
      head.appendChild(make("span", "ending-rel-name", ch.name || id));
      card.appendChild(head);
      axes.forEach(function (ax) {
        card.appendChild(buildRelRow(state.playerId || playerId, id, ax.key));
      });
      dom.endingRelations.appendChild(card);
    });

    clear(dom.endingCollection);
    var total = totals();
    var head = make("div", "collection-head");
    head.appendChild(make("span", "collection-rate", "エンディング回収率 " + endingRate() + "%"));
    head.appendChild(make("span", "collection-count",
      "エンディング " + seenEndingCount() + " / " + total.endings +
      "・後日談 " + meta.cards.length + " / " + total.cards +
      "・称号 " + meta.titles.length +
      "・クリア " + meta.clears + "回"));
    dom.endingCollection.appendChild(head);
    var cardList = make("ul", "collection-list");
    if (!meta.cards.length) {
      cardList.appendChild(make("li", "collection-empty", "まだ後日談カードはありません。"));
    } else {
      meta.cards.forEach(function (cardId) {
        var def = (content && content.epilogues) ? content.epilogues[cardId] : null;
        cardList.appendChild(make("li", "collection-item", (def && def.title) ? def.title : cardId));
      });
    }
    dom.endingCollection.appendChild(cardList);
    if (meta.titles.length) {
      var titleList = make("ul", "collection-titles");
      meta.titles.forEach(function (title) {
        titleList.appendChild(make("li", "collection-title-item", title));
      });
      dom.endingCollection.appendChild(titleList);
    }
  }

  /* ---------- Ending sequence ---------- */

  function endingSteps() {
    return dom.endingSequence
      ? Array.prototype.slice.call(dom.endingSequence.querySelectorAll("[data-ending-step]"))
      : [];
  }

  function revealEndingStep(index) {
    var steps = endingSteps();
    steps.forEach(function (step, i) {
      step.hidden = i > index;
      step.classList.toggle("is-current", i === index);
      step.classList.toggle("is-revealed", i <= index);
    });
    if (dom.endingSequence) dom.endingSequence.setAttribute("data-step", String(index));
    if (dom.endingStepLabel) {
      var name = steps[index] ? steps[index].getAttribute("data-ending-step") : "";
      dom.endingStepLabel.textContent = steps.length
        ? "ステップ " + Math.min(index + 1, steps.length) + " / " + steps.length + (ENDING_STEP_LABELS[name] ? " " + ENDING_STEP_LABELS[name] : "")
        : "";
    }
    var last = steps.length - 1;
    if (dom.endingNext) dom.endingNext.hidden = index >= last;
    if (dom.endingSkip) dom.endingSkip.hidden = index >= last;
    if (index >= last) spawnConfetti(dom.endingConfetti);
  }

  function scheduleEndingStep() {
    if (!endingSeq || reducedMotion()) return;
    if (endingSeq.timer !== null) window.clearTimeout(endingSeq.timer);
    endingSeq.timer = window.setTimeout(function () {
      endingSeq.timer = null;
      if (endingSeq) advanceEndingStep();
    }, ENDING_STEP_MS);
  }

  function advanceEndingStep() {
    if (!endingSeq) return;
    var steps = endingSteps();
    if (endingSeq.index >= steps.length - 1) {
      revealEndingStep(steps.length - 1);
      return;
    }
    endingSeq.index += 1;
    revealEndingStep(endingSeq.index);
    if (endingSeq.index === 1) sfx.stamp();
    else sfx.ui();
    if (endingSeq.index >= steps.length - 1) sfx.ending();
    scheduleEndingStep();
  }

  function skipEndingSequence() {
    if (!endingSeq) return;
    if (endingSeq.timer !== null) {
      window.clearTimeout(endingSeq.timer);
      endingSeq.timer = null;
    }
    endingSeq.index = endingSteps().length - 1;
    revealEndingStep(endingSeq.index);
    sfx.ending();
  }

  function startEndingSequence() {
    stopEndingSequence();
    endingSeq = { index: 0, timer: null };
    if (reducedMotion()) {
      endingSeq.index = endingSteps().length - 1;
      revealEndingStep(endingSeq.index);
      if (dom.endingNext) dom.endingNext.hidden = true;
      if (dom.endingSkip) dom.endingSkip.hidden = true;
      return;
    }
    revealEndingStep(0);
    sfx.stamp();
    scheduleEndingStep();
  }

  function stopEndingSequence() {
    if (endingSeq && endingSeq.timer !== null) {
      window.clearTimeout(endingSeq.timer);
      endingSeq.timer = null;
    }
    endingSeq = null;
  }

  function showEnding(ev) {
    if (!state || endingDone) return;
    endingDone = true;
    var resolved = resolveEndingSafe();
    var info = getEndingInfoSafe();
    if (!info || !info.ended) {
      info = {
        ended: true,
        clear: ev ? !!ev.clear : false,
        rank: (ev && ev.rank) || "",
        tagline: (ev && ev.tagline) || "",
        card: (ev && ev.card) || "",
        title: (ev && ev.title) || ""
      };
    }
    recordEnding(resolved, info);
    var epilogue = epilogueSafe(info);
    setPhase(PHASES.ENDING);
    showScreen("ending");
    renderEnding(info, epilogue, resolved);
    startEndingSequence();
  }

  /* ---------- Gallery ---------- */

  function galleryEntriesSafe() {
    if (engineV3 && typeof engine.galleryEntries === "function") {
      try {
        var list = engine.galleryEntries(meta, endings);
        if (Array.isArray(list) && list.length) return list;
      } catch (err) {
        /* ローカルへ */
      }
    }
    var out = [];
    var registry = registryEntries();
    if (registry.length) {
      registry.forEach(function (item) {
        var unlocked = meta.seenEndings.indexOf(item.id) !== -1;
        out.push({
          id: item.id,
          unlocked: unlocked,
          title: unlocked ? (item.entry.title || item.id) : "???",
          hint: (endings.galleryHints && endings.galleryHints[item.id]) || item.entry.hint || ""
        });
      });
      return out;
    }
    var epilogues = (content && content.epilogues) ? content.epilogues : {};
    Object.keys(epilogues).forEach(function (id) {
      var unlocked = meta.cards.indexOf(id) !== -1;
      out.push({
        id: id,
        unlocked: unlocked,
        title: unlocked ? (epilogues[id].title || id) : "???",
        hint: "後日談カード"
      });
    });
    return out;
  }

  function renderGallery() {
    if (!dom.galleryList) return;
    var entries = galleryEntriesSafe();
    var unlocked = entries.filter(function (entry) { return entry.unlocked; }).length;
    var total = totals();
    dom.galleryRate.textContent =
      "回収率 " + (entries.length ? Math.floor(unlocked / entries.length * 100) : 0) + "%" +
      "（エンディング " + unlocked + " / " + entries.length +
      "・後日談 " + meta.cards.length + " / " + total.cards +
      "・称号 " + meta.titles.length + "・クリア " + meta.clears + " 回）";

    clear(dom.galleryList);
    entries.forEach(function (entry) {
      var li = make("li", "gallery-item" + (entry.unlocked ? " is-unlocked" : " is-locked"));
      li.setAttribute("data-ending-id", entry.id);
      li.setAttribute("data-unlocked", entry.unlocked ? "true" : "false");
      var head = make("div", "gallery-item-head");
      head.appendChild(make("span", "gallery-item-title", entry.unlocked ? (entry.title || entry.id) : "???"));
      if (entry.unlocked) {
        var reg = (endings.registry || {})[entry.id];
        if (reg && reg.outcome) head.appendChild(make("span", "gallery-item-tag", OUTCOME_STAMP[reg.outcome] || reg.outcome));
      } else {
        head.appendChild(make("span", "gallery-item-tag", "未回収"));
      }
      li.appendChild(head);
      if (!entry.unlocked && entry.hint) {
        li.appendChild(make("p", "gallery-item-hint", "ヒント: " + entry.hint));
      } else {
        var reg2 = (endings.registry || {})[entry.id];
        if (reg2 && reg2.tagline) li.appendChild(make("p", "gallery-item-desc", reg2.tagline));
      }
      dom.galleryList.appendChild(li);
    });

    clear(dom.galleryCards);
    var cardKeys = endings.cards && Object.keys(endings.cards).length
      ? Object.keys(endings.cards)
      : ((content && content.epilogues) ? Object.keys(content.epilogues) : []);
    if (!cardKeys.length) {
      dom.galleryCards.appendChild(make("p", "gallery-empty", "後日談カードはまだありません。"));
    }
    cardKeys.forEach(function (cardId) {
      var unlockedCard = meta.cards.indexOf(cardId) !== -1;
      var def = (endings.cards && endings.cards[cardId]) ||
        ((content && content.epilogues) ? content.epilogues[cardId] : null) || {};
      if (!unlockedCard) {
        dom.galleryCards.appendChild(make("span", "gallery-chip is-locked", "???"));
        return;
      }
      var details = make("details", "gallery-card");
      details.appendChild(make("summary", "gallery-card-title", def.title || cardId));
      if (def.text) details.appendChild(make("p", "gallery-card-text", def.text));
      dom.galleryCards.appendChild(details);
    });

    clear(dom.galleryVignettes);
    var vignettes = Array.isArray(endings.vignettes) ? endings.vignettes : [];
    if (!vignettes.length) {
      dom.galleryVignettes.appendChild(make("p", "gallery-empty", "裏ばなしはまだありません。"));
    }
    vignettes.forEach(function (vignette) {
      if (!vignette || !vignette.id) return;
      var seen = meta.seenVignettes.indexOf(vignette.id) !== -1;
      dom.galleryVignettes.appendChild(make("span", "gallery-chip" + (seen ? "" : " is-locked"), seen ? (vignette.title || vignette.id) : "???"));
    });

    clear(dom.galleryTitles);
    if (!meta.titles.length) {
      dom.galleryTitles.appendChild(make("p", "gallery-empty", "まだ称号はありません。"));
    } else {
      meta.titles.forEach(function (title) {
        dom.galleryTitles.appendChild(make("span", "gallery-chip", title));
      });
    }
  }

  function openGallery() {
    galleryReturnScreen = (currentScreen && currentScreen !== "gallery") ? currentScreen : "title";
    renderGallery();
    showScreen("gallery");
    sfx.ui();
  }

  function closeGallery() {
    showScreen(galleryReturnScreen || "title");
    if (currentScreen === "title") updateTitleScreen();
    sfx.ui();
  }

  /* ---------- Settings modal ---------- */

  function renderSettings() {
    if (dom.settingVolume) dom.settingVolume.value = String(settings.volume);
    if (dom.settingVolumeValue) dom.settingVolumeValue.textContent = String(settings.volume);
    if (dom.settingMuted) dom.settingMuted.checked = settings.muted;
    if (dom.settingTextSpeed) dom.settingTextSpeed.value = settings.textSpeed;
    if (dom.settingAuto) dom.settingAuto.checked = settings.auto;
    if (dom.settingSkipRead) dom.settingSkipRead.checked = settings.skipRead;
    if (dom.settingFontScale) dom.settingFontScale.value = settings.fontScale;
    if (dom.settingReducedMotion) dom.settingReducedMotion.value = settings.reducedMotion;
    if (dom.settingLlmIntents) dom.settingLlmIntents.checked = uiSettings.llmIntents;
    if (dom.settingLlmEndpoint) dom.settingLlmEndpoint.value = uiSettings.llmEndpoint;
    if (dom.settingLlmModel) dom.settingLlmModel.value = uiSettings.llmModel;
  }

  function openSettings() {
    renderSettings();
    openModal("settings-modal");
  }

  function onSettingChange(e) {
    var target = e.target;
    if (!target || !target.id) return;
    if (target.id === "setting-volume") {
      updateSetting("volume", clamp(Number(target.value), 0, 100));
      if (dom.settingVolumeValue) dom.settingVolumeValue.textContent = String(settings.volume);
      if (e.type === "change") sfx.ui();
      return;
    }
    if (target.id === "setting-llm-intents") {
      var nextLlm = !!target.checked;
      if (nextLlm === uiSettings.llmIntents) return;
      uiSettings.llmIntents = nextLlm;
      saveUiSettings();
      if (!uiSettings.llmIntents) cancelLlmRequest();
      if (uiSettings.llmIntents && (!engineV3 || typeof engine.buildIntentContexts !== "function" || typeof engine.setExternalIntents !== "function")) {
        toast("このエンジンは LLM 意図に未対応です。従来の判断で進みます。", "bad");
      } else {
        toast(uiSettings.llmIntents
          ? "LLM 連携: オン。接続できないときは従来の判断で進みます。"
          : "LLM 連携: オフ（通信しません）");
      }
      sfx.ui();
      return;
    }
    if (target.id === "setting-llm-endpoint" || target.id === "setting-llm-model") {
      if (e.type !== "change") return;
      var raw = String(target.value || "").trim();
      if (target.id === "setting-llm-endpoint") {
        uiSettings.llmEndpoint = raw.slice(0, 200) || DEFAULT_LLM_ENDPOINT;
        target.value = uiSettings.llmEndpoint;
      } else {
        uiSettings.llmModel = raw.slice(0, 100) || DEFAULT_LLM_MODEL;
        target.value = uiSettings.llmModel;
      }
      saveUiSettings();
      sfx.ui();
      return;
    }
    if (target.id === "setting-muted") updateSetting("muted", !!target.checked);
    else if (target.id === "setting-text-speed") updateSetting("textSpeed", target.value);
    else if (target.id === "setting-auto") updateSetting("auto", !!target.checked);
    else if (target.id === "setting-skip-read") updateSetting("skipRead", !!target.checked);
    else if (target.id === "setting-font-scale") updateSetting("fontScale", target.value);
    else if (target.id === "setting-reduced-motion") updateSetting("reducedMotion", target.value);
    else return;
    sfx.ui();
    if (dialogue) scheduleAdvance();
  }

  function resetSettings() {
    settings = defaultSettings();
    uiSettings = defaultUiSettings();
    saveSettings();
    saveUiSettings();
    invalidateLlmRequest();
    applySettings();
    renderSettings();
    sfx.success();
    toast("設定を初期値に戻しました。");
  }

  /* ---------- Character modal ---------- */

  function profileFor(id) {
    if (engineV3 && typeof engine.getCharacterProfile === "function" && state) {
      try {
        return engine.getCharacterProfile(makeCtx(), state, id);
      } catch (err) {
        /* フォールバックへ */
      }
    }
    var def = cast[id] || {};
    var arcStage = (state && state.arcs && typeof state.arcs[id] === "number") ? state.arcs[id] : 0;
    var rel = {};
    axes.forEach(function (ax) {
      rel[ax.key] = state ? engine.getRelationship(state, state.playerId || playerId, id, ax.key) : 0;
    });
    return {
      arcStage: arcStage,
      goal: def.goal || "",
      worry: def.worry || "",
      secret: def.secret || "",
      relationship: rel,
      recentTopics: []
    };
  }

  function secretStage(id) {
    var value = meta.secretsOpened ? meta.secretsOpened[id] : 0;
    return typeof value === "number" ? value : 0;
  }

  function openCharacterModal(id) {
    if (!id) return;
    var profile = profileFor(id);
    var stage = (profile && typeof profile.arcStage === "number") ? profile.arcStage : 0;
    if (stage > secretStage(id)) {
      if (!isPlainObject(meta.secretsOpened)) meta.secretsOpened = {};
      meta.secretsOpened[id] = Math.min(3, stage);
      saveMeta();
      profile = profileFor(id);
    }
    renderCharacterModal(id, profile);
    openModal("character-modal");
  }

  function characterFact(label, value) {
    var box = make("div", "character-fact");
    box.appendChild(make("span", "character-fact-label", label));
    box.appendChild(make("p", "character-fact-value", value));
    return box;
  }

  function renderCharacterModal(id, profile) {
    if (!dom.characterBody) return;
    var def = cast[id] || {};
    var ch = charById[id] || {};
    if (dom.characterTitle) dom.characterTitle.textContent = (ch.name || id) + " の人物帳";
    clear(dom.characterBody);

    var top = make("div", "character-top");
    var art = make("div", "character-art");
    art.style.setProperty("--char-color", charColor(id));
    art.innerHTML = bustSvg(id);
    top.appendChild(art);

    var info = make("div", "character-info");
    info.appendChild(make("h3", "character-name", ch.name || id));
    info.appendChild(make("p", "character-role", ch.role || ""));
    var bio = def.bio || ch.personality || "";
    if (bio) info.appendChild(make("p", "character-bio", bio));

    var relWrap = make("div", "character-relations");
    axes.forEach(function (ax) {
      var value = (profile && profile.relationship && typeof profile.relationship[ax.key] === "number")
        ? profile.relationship[ax.key] : 0;
      var row = make("div", "character-axis");
      row.appendChild(make("span", "character-axis-label", axisGlyph(ax.key) + " " + axisLabel(ax.key)));
      var bar = make("div", "rel-bar");
      var fill = make("span", "rel-fill");
      fill.style.width = clamp(value, 0, 100) + "%";
      bar.appendChild(fill);
      row.appendChild(bar);
      row.appendChild(make("span", "character-axis-value", String(value)));
      relWrap.appendChild(row);
    });
    info.appendChild(relWrap);
    top.appendChild(info);
    dom.characterBody.appendChild(top);

    var grid = make("div", "character-grid");
    grid.appendChild(characterFact("目標", (profile && profile.goal) || def.goal || "?"));
    grid.appendChild(characterFact("悩み", (profile && profile.worry) || def.worry || "?"));
    var opened = secretStage(id);
    grid.appendChild(characterFact("秘密",
      opened > 0 ? ((profile && profile.secret) || def.secret || "?") : "???（アークを進めると開示）"));
    dom.characterBody.appendChild(grid);

    var arcs = Array.isArray(def.arc) ? def.arc : [];
    var arcStage = (profile && typeof profile.arcStage === "number") ? profile.arcStage : 0;
    var arcBlock = make("section", "character-arc");
    arcBlock.appendChild(make("h3", "character-section-title", "アーク " + arcStage + " / " + Math.max(1, arcs.length)));
    if (!arcs.length) {
      arcBlock.appendChild(make("p", "character-empty", "アーク情報はまだありません。"));
    } else {
      var arcList = make("ol", "arc-list");
      arcs.forEach(function (arc, index) {
        var li = make("li", "arc-item" + (index < arcStage ? " is-done" : index === arcStage ? " is-current" : ""));
        li.appendChild(make("span", "arc-stage", String(index + 1)));
        li.appendChild(make("span", "arc-title", (arc && arc.title) || "???"));
        if (index < arcStage && arc && arc.line) li.appendChild(make("p", "arc-line", arc.line));
        arcList.appendChild(li);
      });
      arcBlock.appendChild(arcList);
    }
    dom.characterBody.appendChild(arcBlock);

    var topics = (profile && Array.isArray(profile.recentTopics)) ? profile.recentTopics : [];
    var topicBlock = make("section", "character-topics");
    topicBlock.appendChild(make("h3", "character-section-title", "最近の話題"));
    if (!topics.length) topicBlock.appendChild(make("p", "character-empty", "まだ話題はありません。"));
    topics.slice(0, 5).forEach(function (topic) {
      var text = typeof topic === "string" ? topic : (topic && (topic.text || topic.topic)) || "";
      if (text) topicBlock.appendChild(make("p", "character-topic", text));
    });
    dom.characterBody.appendChild(topicBlock);
  }

  /* ---------- Relationship map ---------- */

  function renderRelationshipMap() {
    if (!state || !dom.relationshipSvg) return;
    clear(dom.relationshipEdges);
    clear(dom.relationshipNodes);
    var ns = dom.relationshipSvg.namespaceURI;
    var cx = 180;
    var cy = 160;
    var rx = 112;
    var ry = 102;
    var npcs = npcIds();
    var center = { id: state.playerId || playerId, x: cx, y: cy, player: true };
    var points = [center];
    npcs.forEach(function (id, index) {
      var angle = (-Math.PI / 2) + (index * 2 * Math.PI / Math.max(1, npcs.length));
      points.push({ id: id, x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry, player: false });
    });

    var tbody = dom.relationshipTable ? dom.relationshipTable.querySelector("tbody") : null;
    if (tbody) clear(tbody);

    function addEdge(x1, y1, x2, y2, axisKey, back, strength) {
      var line = document.createElementNS(ns, "line");
      line.setAttribute("x1", x1.toFixed(1));
      line.setAttribute("y1", y1.toFixed(1));
      line.setAttribute("x2", x2.toFixed(1));
      line.setAttribute("y2", y2.toFixed(1));
      line.setAttribute("class", "rel-edge rel-edge-" + axisKey + (back ? " rel-edge-back" : ""));
      line.setAttribute("marker-end", back ? "url(#rel-arrow-back)" : "url(#rel-arrow)");
      line.setAttribute("stroke-width", clamp(strength, 0.7, 5).toFixed(1));
      dom.relationshipEdges.appendChild(line);
    }

    points.slice(1).forEach(function (pt) {
      var tr = make("tr");
      var nameTd = make("td");
      var nameBtn = make("button", "rel-table-name");
      nameBtn.type = "button";
      nameBtn.setAttribute("data-char-id", pt.id);
      nameBtn.textContent = charName(pt.id);
      nameTd.appendChild(nameBtn);
      tr.appendChild(nameTd);

      var dx = pt.x - center.x;
      var dy = pt.y - center.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / len;
      var uy = dy / len;
      var perpX = -uy;
      var perpY = ux;

      axes.forEach(function (ax, axisIndex) {
        var fwd = engine.getRelationship(state, center.id, pt.id, ax.key);
        var back = engine.getRelationship(state, pt.id, center.id, ax.key);
        var td = make("td");
        td.appendChild(make("span", "rel-table-fwd", "→ " + fwd));
        td.appendChild(make("span", "rel-table-back", "← " + back));
        tr.appendChild(td);

        var off = (axisIndex - (axes.length - 1) / 2) * 5;
        var startX = center.x + ux * 28 + perpX * off;
        var startY = center.y + uy * 28 + perpY * off;
        var endX = pt.x - ux * 23 + perpX * off;
        var endY = pt.y - uy * 23 + perpY * off;
        addEdge(startX, startY, endX, endY, ax.key, false, 1 + fwd / 22);
        addEdge(endX, endY, startX, startY, ax.key, true, 0.8 + back / 40);
      });
      if (tbody) tbody.appendChild(tr);

      var g = document.createElementNS(ns, "g");
      g.setAttribute("class", "relationship-node" + (pt.player ? " is-player" : ""));
      g.setAttribute("data-char-id", pt.id);
      g.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ")");
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", charName(pt.id) + "の人物帳を開く");
      var circle = document.createElementNS(ns, "circle");
      circle.setAttribute("r", "21");
      circle.setAttribute("class", "relationship-node-ring");
      circle.style.setProperty("--char-color", charColor(pt.id));
      g.appendChild(circle);
      var text = document.createElementNS(ns, "text");
      text.setAttribute("class", "relationship-node-label");
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("y", "4");
      text.textContent = charInitial(pt.id);
      g.appendChild(text);
      dom.relationshipNodes.appendChild(g);
    });

    /* プレイヤーは最後に描いて前面へ */
    var pg = document.createElementNS(ns, "g");
    pg.setAttribute("class", "relationship-node is-player");
    pg.setAttribute("data-char-id", center.id);
    pg.setAttribute("transform", "translate(" + center.x + " " + center.y + ")");
    pg.setAttribute("tabindex", "0");
    pg.setAttribute("role", "button");
    pg.setAttribute("aria-label", charName(center.id) + "（あなた）");
    var pc = document.createElementNS(ns, "circle");
    pc.setAttribute("r", "27");
    pc.setAttribute("class", "relationship-node-ring");
    pc.style.setProperty("--char-color", charColor(center.id));
    pg.appendChild(pc);
    var ptext = document.createElementNS(ns, "text");
    ptext.setAttribute("class", "relationship-node-label");
    ptext.setAttribute("text-anchor", "middle");
    ptext.setAttribute("y", "4");
    ptext.textContent = charInitial(center.id);
    pg.appendChild(ptext);
    dom.relationshipNodes.appendChild(pg);
  }

  function openRelationshipMap() {
    if (!state) {
      toast("ゲーム中に開けます。");
      return;
    }
    renderRelationshipMap();
    openModal("relationship-map");
  }

  /* ---------- Save slots ---------- */

  function slotInfoText(info) {
    if (!info || info.status === "empty") return "空きスロット";
    if (info.status === "corrupt") return "読み込めないデータ（破損）。上書き保存か削除ができます。";
    var text = info.label || "セーブデータ";
    try {
      text += " ／ " + engine.dayLabel(data, info.state) + " " + engine.slotLabel(data, info.state);
    } catch (err) {
      /* 概要なし */
    }
    if (info.savedAt) text += " ／ " + info.savedAt.replace("T", " ").slice(0, 16);
    return text;
  }

  function renderSaveSlots() {
    if (!dom.saveSlots) return;
    clear(dom.saveSlots);
    var all = readAllSlots();
    SAVE_SLOT_ORDER.forEach(function (key) {
      var info = all[key];
      var card = make("article", "save-slot save-slot-" + key);
      card.setAttribute("data-slot", key);
      var head = make("div", "save-slot-head");
      head.appendChild(make("h3", "save-slot-title", SAVE_SLOT_LABELS[key]));
      if (key === "1") head.appendChild(make("span", "save-slot-badge", "旧セーブ互換"));
      if (key === "auto") head.appendChild(make("span", "save-slot-badge", "自動"));
      if (info.status === "ok" && info.legacy) head.appendChild(make("span", "save-slot-badge", "旧形式"));
      if (info.status === "corrupt") head.appendChild(make("span", "save-slot-badge is-bad", "破損"));
      card.appendChild(head);
      card.appendChild(make("p", "save-slot-info", slotInfoText(info)));
      var actions = make("div", "save-slot-actions");

      var saveBtn = make("button", "btn btn-secondary btn-small", "保存");
      saveBtn.type = "button";
      saveBtn.setAttribute("data-slot-action", "save");
      saveBtn.setAttribute("data-slot-key", key);
      saveBtn.disabled = !state || key === "auto";
      if (key === "auto") saveBtn.title = "オートスロットは自動保存のみです";
      actions.appendChild(saveBtn);

      var loadBtn = make("button", "btn btn-secondary btn-small", "読み込み");
      loadBtn.type = "button";
      loadBtn.setAttribute("data-slot-action", "load");
      loadBtn.setAttribute("data-slot-key", key);
      loadBtn.disabled = info.status !== "ok";
      actions.appendChild(loadBtn);

      var deleteBtn = make("button", "btn btn-ghost btn-small", "削除");
      deleteBtn.type = "button";
      deleteBtn.setAttribute("data-slot-action", "delete");
      deleteBtn.setAttribute("data-slot-key", key);
      deleteBtn.disabled = info.status === "empty";
      actions.appendChild(deleteBtn);

      card.appendChild(actions);
      dom.saveSlots.appendChild(card);
    });
  }

  function saveToSlot(key) {
    if (!state || key === "auto") return;
    var info = readSlot(key);
    if (info.status === "ok") {
      var ok = true;
      try {
        ok = window.confirm(SAVE_SLOT_LABELS[key] + "に上書き保存します。よろしいですか？");
      } catch (err) {
        ok = true;
      }
      if (!ok) return;
    }
    if (writeSlot(key, state)) {
      sfx.save();
      toast(SAVE_SLOT_LABELS[key] + "に保存しました。");
      renderSaveSlots();
      updateTitleScreen();
    }
  }

  function loadFromSlot(key) {
    var info = readSlot(key);
    if (info.status !== "ok") {
      toast("このスロットは読み込めません。", "bad");
      return;
    }
    if (state) {
      var ok = true;
      try {
        ok = window.confirm("現在の進行を閉じて、" + SAVE_SLOT_LABELS[key] + "を読み込みます。よろしいですか？（オートセーブは残ります）");
      } catch (err) {
        ok = true;
      }
      if (!ok) return;
    }
    closeAllModals();
    sfx.load();
    applySavedState(info.state);
  }

  function onSaveSlotClick(e) {
    var btn = (e.target && e.target.closest) ? e.target.closest("[data-slot-action]") : null;
    if (!btn || btn.disabled) return;
    var action = btn.getAttribute("data-slot-action");
    var key = btn.getAttribute("data-slot-key");
    if (action === "save") saveToSlot(key);
    else if (action === "load") loadFromSlot(key);
    else if (action === "delete") deleteSlot(key);
  }

  function openSaveModal() {
    renderSaveSlots();
    openModal("save-modal");
  }

  /* ---------- Session / flow ---------- */

  function dropDialogue() {
    if (!dialogue) return;
    clearAdvanceTimers();
    if (dialogue.timer !== null) window.clearTimeout(dialogue.timer);
    dialogue = null;
    dom.dialogueOverlay.hidden = true;
    dom.dialogueChoices.hidden = true;
    dom.dialogueEffects.hidden = true;
    clear(dom.dialogueLines);
    clear(dom.dialogueEffects);
    clear(dom.dialogueChoices);
    clearSpotlight();
  }

  function resetSession() {
    morningTick = -1;
    nightTick = -1;
    placePickerOpen = false;
    lastStagePlace = null;
    endingDone = false;
    lastTimelineAnnounce = "";
    stopEndingSequence();
    clearAdvanceTimers();
    llmCooldownUntilTick = -1;
    llmIntentsApplied = false;
    if (dom.actionSection) dom.actionSection.classList.remove("is-busy");
    if (dom.workPanel) dom.workPanel.hidden = true;
  }

  function stopAllLoops() {
    if (matchSession) {
      matchSession.gaugeActive = false;
      if (matchSession.raf !== null) window.cancelAnimationFrame(matchSession.raf);
      matchSession.raf = null;
    }
    if (workSession) {
      workSession.active = false;
      if (workSession.raf !== null) window.cancelAnimationFrame(workSession.raf);
      workSession.raf = null;
    }
    if (dialogue && dialogue.timer !== null) {
      window.clearTimeout(dialogue.timer);
      dialogue.timer = null;
    }
    invalidateLlmRequest();
    clearAdvanceTimers();
    stopEndingSequence();
  }

  function updateTitleScreen() {
    var latest = latestSlotInfo();
    var all = readAllSlots();
    var corruptAny = SAVE_SLOT_ORDER.some(function (key) { return all[key].status === "corrupt"; });
    if (dom.btnContinue) dom.btnContinue.disabled = !latest;
    if (dom.titleSaveInfo) {
      if (latest) {
        try {
          dom.titleSaveInfo.textContent = "最新のセーブ: " + SAVE_SLOT_LABELS[latest.slot] + " ／ " + latest.label +
            "（" + engine.dayLabel(data, latest.state) + " " + engine.slotLabel(data, latest.state) + "）";
        } catch (err) {
          dom.titleSaveInfo.textContent = "セーブデータがあります。";
        }
      } else if (corruptAny) {
        dom.titleSaveInfo.textContent = "セーブデータを読み込めませんでした（データは保持しています）。セーブデータ画面で確認してください。";
      } else {
        dom.titleSaveInfo.textContent = "セーブデータはありません。";
      }
    }
    if (dom.titleCollection) {
      dom.titleCollection.textContent =
        "エンディング回収率 " + endingRate() + "%（" + seenEndingCount() + " / " + totals().endings + "）" +
        "・後日談 " + meta.cards.length + " / " + totals().cards +
        "・称号 " + meta.titles.length +
        "・クリア " + meta.clears + "回";
    }
    if (dom.titleNgplus) {
      if (meta.clears >= 1) {
        dom.titleNgplus.hidden = false;
        dom.titleNgplus.textContent = "周回ボーナス: クリア " + meta.clears +
          " 回。はじめからで回収・既読・人物帳を引き継ぎます（真エンディングは周回限定）。";
      } else {
        dom.titleNgplus.hidden = true;
        dom.titleNgplus.textContent = "";
      }
    }
  }

  function confirmOverwriteSave() {
    var any = SAVE_SLOT_ORDER.some(function (key) { return readSlot(key).status !== "empty"; });
    if (!any) return true;
    try {
      return window.confirm("セーブデータがあります。はじめから開始するとオートセーブは上書きされます。よろしいですか？");
    } catch (err) {
      return true;
    }
  }

  function startNewGame(options) {
    if (!engine) return;
    if (!(options && options.skipConfirm) && !confirmOverwriteSave()) return;
    stopAllLoops();
    closeAllModals();
    dropDialogue();
    matchSession = null;
    workSession = null;
    if (dom.workPanel) dom.workPanel.hidden = true;
    resetSession();
    var seed = (options && typeof options.seed === "number" && isFinite(options.seed)) ? options.seed : 1;
    try {
      state = callEngine("createNewGame", [makeCtx(), seed], [data, content, seed]);
    } catch (err) {
      toast("ゲームを開始できませんでした: " + (err && err.message ? err.message : err), "bad");
      return;
    }
    if (!state) {
      toast("ゲームを開始できませんでした。", "bad");
      return;
    }
    hideBoards();
    showScreen("main");
    setPhase(PHASES.ACTION);
    autoSave();
    renderAll();
    proceed();
  }

  function applySavedState(snapshot) {
    if (!snapshot) return;
    stopAllLoops();
    dropDialogue();
    matchSession = null;
    workSession = null;
    if (dom.workPanel) dom.workPanel.hidden = true;
    state = snapshot;
    playerId = state.playerId || playerId;
    resetSession();
    hideBoards();
    showScreen("main");
    renderAll();
    if (hasEnded()) {
      showEnding(null);
      return;
    }
    if (state.match) {
      matchSession = createMatchSession(state.match.kind || "region");
      openMatchScreen();
      return;
    }
    setPhase(PHASES.ACTION);
    proceed();
  }

  function continueGame(slotKey) {
    var info = slotKey ? readSlot(slotKey) : latestSlotInfo();
    if (!info || info.status !== "ok") {
      updateTitleScreen();
      return;
    }
    closeAllModals();
    applySavedState(info.state);
  }

  function returnToTitle() {
    stopAllLoops();
    closeAllModals();
    matchSession = null;
    workSession = null;
    if (dom.workPanel) dom.workPanel.hidden = true;
    dropDialogue();
    flushMeta();
    state = null;
    resetSession();
    setPhase(PHASES.TITLE);
    document.body.dataset.place = "部室";
    showScreen("title");
    updateTitleScreen();
  }

  /* ---------- Watch mode（自動再生） ---------- */

  function isWatching() {
    return !!(watch && watch.active);
  }

  /* engine.hash は非公開のため、同じ FNV-1a を決定的な精度算出に使う。 */
  function watchHash() {
    var parts = [];
    for (var i = 0; i < arguments.length; i += 1) parts.push(String(arguments[i]));
    var source = parts.join("\u001f");
    var h = 0x811c9dc5;
    for (var j = 0; j < source.length; j += 1) {
      h ^= source.charCodeAt(j);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function syncWatchControls() {
    if (dom.btnWatchPause) {
      var paused = !!(watch && watch.paused);
      dom.btnWatchPause.setAttribute("aria-pressed", paused ? "true" : "false");
      dom.btnWatchPause.textContent = paused ? "再開" : "一時停止";
    }
    if (dom.btnWatchSpeed) dom.btnWatchSpeed.textContent = "速度 " + (watch ? watch.speed : 1) + "x";
    if (dom.watchLabel) dom.watchLabel.textContent = (watch && watch.paused) ? "一時停止中" : "ウォッチ中";
  }

  function watchArmPoll() {
    if (!watch || !watch.active || watch.paused || watch.poll !== null) return;
    watch.poll = window.setInterval(watchStep, WATCH_POLL_MS);
  }

  function watchDisarmPoll() {
    if (watch && watch.poll !== null) {
      window.clearInterval(watch.poll);
      watch.poll = null;
    }
  }

  function startWatch() {
    if (watch || !engine) return;
    watch = {
      active: true,
      paused: false,
      speed: 1,
      poll: null,
      pendingKey: null,
      pendingFn: null,
      readyAt: 0,
      remaining: 0,
      acting: false,
      context: "",
      endingHandled: false,
      gaugePaused: false
    };
    if (dom.app) dom.app.setAttribute("data-watch", "on");
    if (dom.watchControls) dom.watchControls.hidden = false;
    syncWatchControls();
    startNewGame({ skipConfirm: true, seed: 1 });
    watchArmPoll();
  }

  function watchTogglePause() {
    if (!watch) return;
    if (watch.paused) {
      watch.paused = false;
      if (watch.pendingKey) watch.readyAt = nowMs() + watch.remaining;
      watch.remaining = 0;
      if (watch.gaugePaused) {
        watch.gaugePaused = false;
        startMatchGauge();
      }
      if (dialogue && dialogue.typing && dialogue.timer === null) typeNext();
      watchArmPoll();
    } else {
      watch.paused = true;
      watch.remaining = watch.pendingKey ? Math.max(0, watch.readyAt - nowMs()) : 0;
      watchDisarmPoll();
      if (dialogue && dialogue.timer !== null) {
        window.clearTimeout(dialogue.timer);
        dialogue.timer = null;
      }
      if (matchSession && matchSession.gaugeActive) {
        matchSession.gaugeActive = false;
        if (matchSession.raf !== null) {
          window.cancelAnimationFrame(matchSession.raf);
          matchSession.raf = null;
        }
        watch.gaugePaused = true;
      }
    }
    syncWatchControls();
  }

  function watchToggleSpeed() {
    if (!watch) return;
    watch.speed = watch.speed === 1 ? 2 : 1;
    watch.pendingKey = null;
    syncWatchControls();
    sfx.ui();
  }

  function watchExit() {
    if (!watch) return;
    watchDisarmPoll();
    watch.pendingKey = null;
    watch.pendingFn = null;
    watch = null;
    if (dom.app) dom.app.removeAttribute("data-watch");
    if (dom.watchControls) dom.watchControls.hidden = true;
    returnToTitle();
  }

  function watchAct(fn) {
    if (!watch || typeof fn !== "function") return;
    watch.acting = true;
    try {
      fn();
    } catch (err) {
      watch.acting = false;
      watch.paused = true;
      watchDisarmPoll();
      syncWatchControls();
      toast("ウォッチを一時停止しました: " + (err && err.message ? err.message : err), "bad");
      return;
    }
    watch.acting = false;
  }

  function watchWait(key, delayMs, fn, fixed) {
    if (!watch) return;
    if (watch.pendingKey !== key) {
      watch.pendingKey = key;
      watch.pendingFn = fn;
      watch.readyAt = nowMs() + (fixed ? delayMs : delayMs / watch.speed);
    }
    if (nowMs() < watch.readyAt) return;
    var action = watch.pendingFn;
    watch.pendingKey = null;
    watch.pendingFn = null;
    watch.readyAt = 0;
    watchAct(action);
  }

  function watchStep() {
    if (!watch || !watch.active || watch.paused || watch.acting) return;
    var context = (phase === PHASES.ENDING || endingDone)
      ? "ending"
      : dialogue
        ? "dialogue"
        : matchSession
          ? "match"
          : (dom.morningBoard && !dom.morningBoard.hidden)
            ? "morning"
            : (dom.nightBoard && !dom.nightBoard.hidden)
              ? "night"
              : "action";
    if (watch.context !== context) {
      watch.context = context;
      watch.pendingKey = null;
      watch.pendingFn = null;
      watch.readyAt = 0;
    }
    if (context === "ending") {
      watchEndingStep();
      return;
    }
    if (context === "dialogue") {
      watchDialogueStep();
      return;
    }
    if (context === "match") {
      watchMatchStep();
      return;
    }
    if (context === "morning") {
      watchWait("morning", WATCH_ACTION_DELAY_MS, function () { dom.btnMorningStart.click(); });
      return;
    }
    if (context === "night") {
      watchWait("night", WATCH_ACTION_DELAY_MS, function () { dom.btnNightNext.click(); });
      return;
    }
    if (phase === PHASES.ACTION && state) watchActionStep();
  }

  function watchDialogueStep() {
    if (!dialogue || dialogue.typing) return;
    var hasChoices = !!(dialogue.choices && dialogue.choices.length);
    if (hasChoices) {
      if (dialogue.chosen) return;
      watchWait(
        "choice:" + dialogue.index + ":" + dialogue.lines.length + ":" + dialogue.choices.length,
        WATCH_ADVANCE_MS,
        function () {
          if (!dialogue) return;
          var first = dom.dialogueChoices.querySelector("button");
          if (first) first.click();
        }
      );
      return;
    }
    watchWait("line:" + dialogue.index + ":" + dialogue.lineId, WATCH_ADVANCE_MS, advanceDialogue);
  }

  function watchMatchStep() {
    if (!matchSession) return;
    if (dom.matchRetry && !dom.matchRetry.hidden) {
      watchWait("retry:" + matchSession.completed, WATCH_ADVANCE_MS, function () {
        if (dom.matchRetry) dom.matchRetry.click();
      });
      return;
    }
    if (matchSession.result) {
      watchWait("result:" + matchSession.completed, WATCH_MATCH_RESULT_MS, function () {
        if (dom.matchContinue) dom.matchContinue.click();
      });
      return;
    }
    if (matchSession.gaugeActive) {
      var round = (state && state.match && typeof state.match.round === "number")
        ? state.match.round
        : matchSession.completed;
      watchWait("timing:" + round, WATCH_MATCH_TIMING_MS, watchApplyTiming);
      return;
    }
    if (dom.matchStrategyPanel && !dom.matchStrategyPanel.hidden) {
      watchWait("strategy:" + matchSession.kind, WATCH_STRATEGY_DELAY_MS, function () {
        var btn = dom.matchStrategies.querySelector('[data-strategy="attack"]');
        if (btn) btn.click();
      });
    }
  }

  function watchApplyTiming() {
    if (!matchSession || !matchSession.gaugeActive) return;
    matchSession.gaugeActive = false;
    if (matchSession.raf !== null) {
      window.cancelAnimationFrame(matchSession.raf);
      matchSession.raf = null;
    }
    var seed = (state && typeof state.seed === "number" && isFinite(state.seed)) ? state.seed : 1;
    var tick = (state && typeof state.tick === "number") ? state.tick : 0;
    var round = (state && state.match && typeof state.match.round === "number")
      ? state.match.round + 1
      : matchSession.completed + 1;
    var value = watchHash(seed, tick, "watch", round) % WATCH_ACCURACY_SPAN + WATCH_ACCURACY_BASE;
    matchSession.pos = value;
    if (dom.matchMarker) dom.matchMarker.style.left = value + "%";
    if (dom.matchGauge) {
      dom.matchGauge.setAttribute("aria-valuenow", String(value));
      dom.matchGauge.setAttribute("aria-valuetext", "位置 " + value + " / 100");
    }
    if (dom.matchGaugeValue) dom.matchGaugeValue.textContent = String(value);
    recordMatchTiming(value);
  }

  function watchActionStep() {
    if (!state) return;
    if (isStoryOnlyMode()) {
      watchWait("epilogue:" + state.tick, WATCH_ACTION_DELAY_MS, proceed);
      return;
    }
    watchWait("action:" + state.tick, WATCH_ACTION_DELAY_MS, watchFreeAction);
  }

  function watchFreeAction() {
    if (!state || dialogue || matchSession || workSession) return;
    var place = playerPlace();
    var stamina = (state.stats && typeof state.stats.stamina === "number") ? state.stats.stamina : 0;
    var action;
    if (occupantsAt(place).length) action = { type: "talk", place: place };
    else if (stamina < WATCH_REST_STAMINA) action = { type: "rest" };
    else action = { type: "practice", menu: "suguri" };
    var res = applyAction(action);
    if (!res && action.type !== "rest") res = applyAction({ type: "rest" });
    if (!res && action.type !== "practice") res = applyAction({ type: "practice", menu: "suguri" });
    if (!res) return;
    if (res.event) openEventDialogue(res.event, function () { proceed(); });
    else proceed();
  }

  function watchEndingStep() {
    if (!watch.endingHandled) {
      watch.endingHandled = true;
      if (endingSeq) skipEndingSequence();
    }
    watchWait("ending", WATCH_ENDING_MS, function () {
      var seed = (state && typeof state.seed === "number" && isFinite(state.seed)) ? state.seed : 1;
      watch.endingHandled = false;
      startNewGame({ skipConfirm: true, seed: seed + 1 });
    }, true);
  }

  function proceed() {
    if (!state || busy || llmBusy) return;
    if (dialogue || matchSession || workSession) return;
    if (hasEnded()) {
      showEnding(null);
      return;
    }
    if (!isStoryOnlyMode()) {
      var slotText = engine.slotLabel(data, state);
      var slotList = slots();
      if (slotText === slotList[0] && morningTick !== state.tick) {
        showMorningBoard(state.tick);
        return;
      }
      if (slotText === slotList[slotList.length - 1] && nightTick !== state.tick) {
        showNightBoard(state.tick);
        return;
      }
    }
    if (shouldUseLlmIntents()) {
      prepareLlmIntents().then(function (result) {
        if (result === null || !state) return;
        llmIntentsApplied = result === true;
        runTick();
      });
      return;
    }
    llmIntentsApplied = false;
    runTick();
  }

  function runTick() {
    var res = null;
    busy = true;
    try {
      res = callEngine("resolveTick", [makeCtx(), state], [data, content, state]);
    } catch (err) {
      busy = false;
      toast("進行エラー: " + (err && err.message ? err.message : err), "bad");
      setPhase(PHASES.ACTION);
      renderAll();
      return;
    }
    busy = false;
    if (!res || !res.state) {
      setPhase(PHASES.ACTION);
      renderAll();
      return;
    }
    state = res.state;
    autoSave();
    if (res.event) {
      handleEvent(res.event);
      return;
    }
    setPhase(PHASES.ACTION);
    renderAll();
  }

  function handleEvent(ev) {
    if (!ev || !ev.type) {
      proceed();
      return;
    }
    if (ev.type === "chapter") {
      var info = chapterInfoSafe();
      var ch = Math.max(1, Number(ev.chapter) || chapterNumber(info));
      var def = (content && content.chapters) ? content.chapters[String(ch)] : null;
      sfx.chapter();
      openDialogue({
        title: ev.title || ((def && def.title) ? "第" + ch + "章 " + def.title : "第" + ch + "章"),
        lines: [{ speaker: "narrator", text: ev.text || (def && def.text) || "" }]
      }, proceed);
      return;
    }
    if (ev.type === "story" || ev.type === "fieldTalk" || ev.type === "action" || ev.type === "world" || ev.type === "arc") {
      openEventDialogue(ev, proceed);
      return;
    }
    if (ev.type === "match") {
      if (ev.stage === "start") handleMatchStart(ev);
      else openEventDialogue(ev, proceed);
      return;
    }
    if (ev.type === "decision") {
      handleDecisionEvent(ev);
      return;
    }
    if (ev.type === "ending") {
      showEnding(ev);
      return;
    }
    openDialogue({
      title: eventTypeTitle(ev),
      lines: [{ speaker: "narrator", text: ev.title || ev.type }]
    }, proceed);
  }

  function handleMatchStart(ev) {
    var kind = ev.kind || "region";
    var decisionId = kind === "semi" ? "semi" : (kind === "final" ? "final" : null);
    if (decisionId && state.decisions && state.decisions[decisionId] == null) {
      openDecisionPrompt(decisionId, function () { beginMatch(kind); }, ev.lines);
      return;
    }
    beginMatch(kind);
  }

  function handleDecisionEvent(ev, done) {
    var after = done || proceed;
    if (!ev) {
      after();
      return;
    }
    if (ev.decisionId && ev.optionId) {
      openEventDialogue(ev, after);
      return;
    }
    if (ev.decisionId) {
      openDecisionPrompt(ev.decisionId, after, ev.lines);
      return;
    }
    openEventDialogue(ev, after);
  }

  function openDecisionPrompt(decisionId, done, extraLines) {
    var def = (content && content.decisions) ? content.decisions[decisionId] : null;
    var after = done || proceed;
    if (!def) {
      after();
      return;
    }
    var options = def.options || {};
    var keys = Object.keys(options);
    if (!keys.length) {
      after();
      return;
    }
    var lines = (Array.isArray(extraLines) && extraLines.length)
      ? extraLines
      : [{ speaker: "narrator", text: def.prompt || def.title || "どうする？" }];
    var choices = keys.map(function (key) {
      var opt = options[key] || {};
      return { id: key, label: opt.label || key, desc: opt.desc || "" };
    });
    openDialogue({
      title: def.title || "決断",
      lines: lines,
      choices: choices,
      onChoose: function (optionId) {
        var res = null;
        try {
          res = callEngine("chooseDecision",
            [makeCtx(), state, decisionId, optionId],
            [data, content, state, decisionId, optionId]);
        } catch (err) {
          toast("決断を適用できませんでした", "bad");
        }
        if (res && res.state) {
          state = res.state;
          autoSave();
        }
        if (res && res.ok === false) toast(res.error || "決断を適用できませんでした", "bad");
        if (res && res.event) {
          if (!openEventDialogue(res.event, after)) after();
        } else {
          after();
        }
      }
    }, null);
  }

  /* ---------- Actions ---------- */

  function showActionError(message) {
    var errEl = dom.actionPanel ? dom.actionPanel.querySelector(".action-error") : null;
    if (!errEl) {
      toast(message, "bad");
      return;
    }
    errEl.hidden = false;
    errEl.textContent = message || "行動できませんでした。";
  }

  function applyAction(action) {
    if (!state || dialogue || matchSession || (workSession && workSession.active)) return null;
    var res = null;
    try {
      res = callEngine("performAction",
        [makeCtx(), state, action],
        [data, content, state, action]);
    } catch (err) {
      showActionError("行動エラー: " + (err && err.message ? err.message : err));
      return null;
    }
    if (!res || !res.ok) {
      showActionError((res && res.error) ? res.error : "その行動は実行できません。");
      return null;
    }
    state = res.state;
    placePickerOpen = false;
    autoSave();
    renderAll();
    return res;
  }

  function doAction(action) {
    var res = applyAction(action);
    if (!res) return;
    if (res.event) {
      openEventDialogue(res.event, function () { proceed(); });
    } else {
      proceed();
    }
  }

  function doPractice(menuKey) {
    doAction({ type: "practice", menu: menuKey });
  }

  function doTalk(place) {
    if (!place) return;
    doAction({ type: "talk", place: place });
  }

  /* ---------- Menu ---------- */

  function showMenu() {
    if (!state) return;
    openModal("menu-overlay");
  }

  function hideMenu() {
    if (isModalOpen("menu-overlay")) closeModal("menu-overlay");
  }

  /* ---------- Interaction handlers ---------- */

  function toggleAuto() {
    updateSetting("auto", !settings.auto);
    if (settings.auto) {
      if (dialogue && !dialogue.typing && !anyModalOpen()) scheduleAdvance();
    } else {
      clearAdvanceTimers();
    }
    if (isModalOpen("settings-modal")) renderSettings();
    toast(settings.auto ? "オート送り: オン" : "オート送り: オフ");
    sfx.ui();
  }

  function toggleSkipRead() {
    updateSetting("skipRead", !settings.skipRead);
    if (settings.skipRead) {
      if (dialogue && !dialogue.typing && !anyModalOpen()) scheduleAdvance();
    } else {
      clearAdvanceTimers();
    }
    if (isModalOpen("settings-modal")) renderSettings();
    toast(settings.skipRead ? "既読スキップ: オン" : "既読スキップ: オフ");
    sfx.ui();
  }

  function onActionClick(e) {
    if (dialogue || matchSession || workSession) return;
    var btn = (e.target && e.target.closest) ? e.target.closest("button") : null;
    if (!btn || !dom.actionPanel.contains(btn) || btn.disabled) return;
    var place = btn.getAttribute("data-place");
    if (place) {
      doTalk(place);
      return;
    }
    var action = btn.getAttribute("data-action");
    if (action === "practice") doPractice(btn.getAttribute("data-menu"));
    else if (action === "work") openWorkGauge();
    else if (action === "rest") doAction({ type: "rest" });
    else if (action === "gear") doAction({ type: "gear" });
    else if (action === "epilogue-next") proceed();
    else if (action === "talk") {
      placePickerOpen = !placePickerOpen;
      renderActionPanel();
    }
  }

  function onStageNpcClick(e) {
    if (dialogue || matchSession || workSession) return;
    var btn = (e.target && e.target.closest) ? e.target.closest("[data-char-id]") : null;
    if (!btn || !dom.stageNpcs.contains(btn)) return;
    doTalk(playerPlace());
  }

  function onStageNpcContext(e) {
    var btn = (e.target && e.target.closest) ? e.target.closest("[data-char-id]") : null;
    if (!btn) return;
    e.preventDefault();
    openCharacterModal(btn.getAttribute("data-char-id"));
  }

  function onMinimapClick(e) {
    if (dialogue || matchSession || workSession) return;
    var node = (e.target && e.target.closest) ? e.target.closest("[data-place]") : null;
    if (!node) return;
    doTalk(node.getAttribute("data-place"));
  }

  function onMinimapKeydown(e) {
    if (dialogue || matchSession || workSession) return;
    var key = e.key;
    if (key !== "Enter" && key !== " " && key !== "Spacebar") return;
    var node = (e.target && e.target.closest) ? e.target.closest("[data-place]") : null;
    if (!node) return;
    e.preventDefault();
    doTalk(node.getAttribute("data-place"));
  }

  function onAxisTabClick(e) {
    var tab = (e.target && e.target.closest) ? e.target.closest("[data-axis]") : null;
    if (!tab) return;
    currentAxis = tab.getAttribute("data-axis");
    sfx.ui();
    renderRelations();
    var active = dom.axisTabs.querySelector("[data-axis='" + currentAxis + "']");
    safeFocus(active);
  }

  function onAxisTabKeydown(e) {
    var key = e.key;
    if (key !== "ArrowRight" && key !== "ArrowLeft" && key !== "Home" && key !== "End") return;
    var tabs = Array.prototype.slice.call(dom.axisTabs.querySelectorAll("[role='tab']"));
    if (!tabs.length) return;
    var index = tabs.indexOf(document.activeElement);
    if (index === -1) index = tabs.findIndex(function (tab) { return tab.getAttribute("aria-selected") === "true"; });
    if (index === -1) index = 0;
    var nextIndex = index;
    if (key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (key === "Home") nextIndex = 0;
    else nextIndex = tabs.length - 1;
    e.preventDefault();
    currentAxis = tabs[nextIndex].getAttribute("data-axis");
    renderRelations();
    var active = dom.axisTabs.querySelector("[data-axis='" + currentAxis + "']");
    safeFocus(active);
  }

  function onRelationsClick(e) {
    var btn = (e.target && e.target.closest) ? e.target.closest("[data-char-id]") : null;
    if (!btn) return;
    openCharacterModal(btn.getAttribute("data-char-id"));
  }

  function onMatchStrategyClick(e) {
    var btn = (e.target && e.target.closest) ? e.target.closest("[data-strategy]") : null;
    if (!btn) return;
    chooseMatchStrategy(btn.getAttribute("data-strategy"));
  }

  function onDialogueChoiceClick(e) {
    var btn = (e.target && e.target.closest) ? e.target.closest("[data-option]") : null;
    if (!btn || !dialogue || !dialogue.onChoose || dialogue.chosen) return;
    var optionId = btn.getAttribute("data-option");
    dialogue.chosen = true;
    var choose = dialogue.onChoose;
    var buttons = dom.dialogueChoices.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i += 1) buttons[i].disabled = true;
    closeDialogue();
    choose(optionId);
  }

  function onDialoguePanelClick(e) {
    if (!dialogue) return;
    var target = e.target;
    if (target && target.closest) {
      if (target.closest("button")) return;
      if (target.closest("#dialogue-choices")) return;
    }
    advanceDialogue();
  }

  function onRelationshipActivate(e) {
    if (e.type === "keydown") {
      var key = e.key;
      if (key !== "Enter" && key !== " " && key !== "Spacebar") return;
    }
    var node = (e.target && e.target.closest) ? e.target.closest("[data-char-id]") : null;
    if (!node) return;
    if (e.type === "keydown") e.preventDefault();
    openCharacterModal(node.getAttribute("data-char-id"));
  }

  function setMobileTab(tab) {
    if (dom.mainScreen) dom.mainScreen.setAttribute("data-mobile-tab", tab);
    if (dom.mobileTabs) {
      Array.prototype.forEach.call(dom.mobileTabs.querySelectorAll("[data-mobile-tab]"), function (btn) {
        var active = btn.getAttribute("data-mobile-tab") === tab;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
  }

  function onMobileTabClick(e) {
    var btn = (e.target && e.target.closest) ? e.target.closest("[data-mobile-tab]") : null;
    if (!btn) return;
    setMobileTab(btn.getAttribute("data-mobile-tab"));
  }

  function isTextEntry(el) {
    if (!el) return false;
    var tag = el.tagName;
    return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el.isContentEditable;
  }

  function onDocumentKeydown(e) {
    if (e.repeat) return;
    if (isWatching()) {
      var watchTarget = e.target;
      var inWatchBar = !!(watchTarget && watchTarget.closest && watchTarget.closest("#watch-controls"));
      var watchKeyAllowed = e.key === "Tab" ||
        (inWatchBar && (e.key === "Enter" || e.key === " " || e.key === "Spacebar"));
      if (!watchKeyAllowed) {
        e.preventDefault();
        return;
      }
    }
    if (trapModalFocus(e)) return;
    var key = e.key;
    var isActivate = key === "Enter" || key === " " || key === "Spacebar";
    var target = e.target;
    var onButton = !!(target && target.closest && target.closest("button"));

    if (key === "Escape") {
      if (anyModalOpen()) {
        e.preventDefault();
        closeTopModal();
        return;
      }
      if (currentScreen === "gallery") {
        closeGallery();
        return;
      }
      if (!state) return;
      showMenu();
      return;
    }

    if (anyModalOpen()) return;
    if (isTextEntry(target)) return;

    if (key === "b" || key === "B") {
      e.preventDefault();
      toggleBacklog();
      return;
    }
    if (key === "a" || key === "A") {
      e.preventDefault();
      toggleAuto();
      return;
    }
    if (key === "s" || key === "S") {
      e.preventDefault();
      toggleSkipRead();
      return;
    }

    if (dialogue) {
      if (!isActivate || onButton) return;
      e.preventDefault();
      advanceDialogue();
      return;
    }

    if (matchSession && matchSession.gaugeActive) {
      if (!isActivate || onButton) return;
      e.preventDefault();
      stopMatchGauge();
      return;
    }

    if (workSession && workSession.active) {
      if (!isActivate || onButton) return;
      e.preventDefault();
      stopWorkGauge();
      return;
    }

    if (phase === PHASES.ACTION && /^[1-9]$/.test(key)) {
      var buttons = dom.actionPanel.querySelectorAll(".action-btn");
      var btn = buttons[Number(key) - 1];
      if (btn && !btn.disabled) btn.click();
    }
  }

  /* ---------- DOM cache ---------- */

  function cacheDom() {
    dom.app = $("app");

    dom.titleScreen = $("title-screen");
    dom.titleStageBg = $("title-stage-bg");
    dom.btnNewGame = $("btn-new-game");
    dom.btnContinue = $("btn-continue");
    dom.btnWatch = $("btn-watch");
    dom.btnGallery = $("btn-gallery");
    dom.btnSettings = $("btn-settings");
    dom.btnSaves = $("btn-saves");
    dom.titleSaveInfo = $("title-save-info");
    dom.titleCollection = $("title-collection");
    dom.titleNgplus = $("title-ngplus");

    dom.mainScreen = $("main-screen");
    dom.hdrDay = $("hdr-day");
    dom.hdrSlot = $("hdr-slot");
    dom.hdrPlace = $("hdr-place");
    dom.hdrChapter = $("hdr-chapter");
    dom.hdrGoal = $("hdr-goal");
    dom.btnMute = $("btn-mute");
    dom.btnMenu = $("btn-menu");
    dom.btnTitle = $("btn-title");
    dom.intentTicker = $("intent-ticker");

    dom.stage = $("stage");
    dom.stageBg = $("stage-bg");
    dom.stageSpotlight = $("stage-spotlight");
    dom.stageNpcs = $("stage-npcs");
    dom.stageFloatLayer = $("stage-float-layer");
    dom.stagePlaceName = $("stage-place-name");
    dom.stageSlotName = $("stage-slot-name");
    dom.stageSceneDesc = $("stage-scene-desc");

    dom.morningBoard = $("morning-board");
    dom.morningChapter = $("morning-chapter");
    dom.morningGoals = $("morning-goals");
    dom.morningCompany = $("morning-company");
    dom.morningEvents = $("morning-events");
    dom.btnMorningStart = $("btn-morning-start");

    dom.nightBoard = $("night-board");
    dom.nightLog = $("night-log");
    dom.nightEffects = $("night-effects");
    dom.nightStats = $("night-stats");
    dom.diaryPanel = $("diary-panel");
    dom.rumorFeed = $("rumor-feed");
    dom.intentSummary = $("intent-summary");
    dom.btnNightNext = $("btn-night-next");

    dom.actionSection = $("action-section");
    dom.actionPanel = $("action-panel");
    dom.actionTick = $("action-tick");

    dom.workPanel = $("work-panel");
    dom.workGauge = $("work-gauge");
    dom.workGaugeValue = $("work-gauge-value");
    dom.workMarker = $("work-marker");
    dom.workResult = $("work-result");
    dom.workStop = $("work-stop");

    dom.relationsNote = $("relations-note");
    dom.axisTabs = $("axis-tabs");
    dom.relationsDashboard = $("relations-dashboard");
    dom.btnRelationship = $("btn-relationship");
    dom.statusPanel = $("status-panel");
    dom.minimapSvg = $("minimap-svg");
    dom.minimapLinks = $("minimap-links");
    dom.minimapNodes = $("minimap-nodes");
    dom.timeline = $("timeline");
    dom.timelineLive = $("timeline-live");

    dom.mobileTabs = $("mobile-tabs");
    dom.btnOpenSettings = $("btn-open-settings");
    dom.btnOpenBacklog = $("btn-open-backlog");
    dom.btnOpenSaves = $("btn-open-saves");
    dom.btnOpenRelations = $("btn-open-relations");
    dom.btnOpenGallery = $("btn-open-gallery");

    dom.matchScreen = $("match-screen");
    dom.matchArena = $("match-arena");
    dom.matchTitle = $("match-title");
    dom.matchKind = $("match-kind");
    dom.matchBracket = $("match-bracket");
    dom.matchVsCutin = $("match-vs-cutin");
    dom.matchVsPlayerName = $("match-vs-player-name");
    dom.matchVsOpponentName = $("match-vs-opponent-name");
    dom.matchOpponentVisual = $("match-opponent-visual");
    dom.matchOpponentName = $("match-opponent-name");
    dom.matchPlayerVisual = $("match-player-visual");
    dom.matchPlayerName = $("match-player-name");
    dom.matchRound = $("match-round");
    dom.matchScoreList = $("match-score-list");
    dom.matchCommentary = $("match-commentary");
    dom.matchSupportBanner = $("match-support-banner");
    dom.matchStrategyPanel = $("match-strategy-panel");
    dom.matchStrategies = $("match-strategies");
    dom.matchTips = $("match-tips");
    dom.matchGaugePanel = $("match-gauge-panel");
    dom.matchGauge = $("match-gauge");
    dom.matchGaugeValue = $("match-gauge-value");
    dom.matchMarker = $("match-marker");
    dom.matchError = $("match-error");
    dom.matchRetry = $("match-retry");
    dom.matchTimingResult = $("match-timing-result");
    dom.matchStop = $("match-stop");
    dom.matchResult = $("match-result");
    dom.matchResultTitle = $("match-result-title");
    dom.matchPower = $("match-power");
    dom.matchThreshold = $("match-threshold");
    dom.matchRank = $("match-rank");
    dom.matchVerdict = $("match-verdict");
    dom.matchSupports = $("match-supports");
    dom.matchBreakdown = $("match-breakdown");
    dom.matchContinue = $("match-continue");

    dom.galleryScreen = $("gallery-screen");
    dom.galleryRate = $("gallery-rate");
    dom.galleryList = $("gallery-list");
    dom.galleryCards = $("gallery-cards");
    dom.galleryVignettes = $("gallery-vignettes");
    dom.galleryTitles = $("gallery-titles");
    dom.galleryBack = $("gallery-back");

    dom.endingScreen = $("ending-screen");
    dom.endingStageBg = $("ending-stage-bg");
    dom.endingCard = $("ending-card");
    dom.endingSequence = $("ending-sequence");
    dom.endingStepLabel = $("ending-step-label");
    dom.endingNext = $("ending-next");
    dom.endingSkip = $("ending-skip");
    dom.endingStamp = $("ending-stamp");
    dom.endingOutcome = $("ending-outcome");
    dom.endingHeadline = $("ending-headline");
    dom.endingRank = $("ending-rank");
    dom.endingTitle = $("ending-title");
    dom.endingTagline = $("ending-tagline");
    dom.endingEpilogueTitle = $("ending-epilogue-title");
    dom.endingEpilogueText = $("ending-epilogue-text");
    dom.endingStats = $("ending-stats");
    dom.endingRelations = $("ending-relations");
    dom.endingCollection = $("ending-collection");
    dom.endingConfetti = $("ending-confetti");
    dom.btnRestart = $("btn-restart");
    dom.btnEndingTitle = $("btn-ending-title");

    dom.menuOverlay = $("menu-overlay");
    dom.btnMenuResume = $("btn-menu-resume");
    dom.btnMenuSettings = $("btn-menu-settings");
    dom.btnMenuSaves = $("btn-menu-saves");
    dom.btnMenuTitle = $("btn-menu-title");

    dom.settingsModal = $("settings-modal");
    dom.settingVolume = $("setting-volume");
    dom.settingVolumeValue = $("setting-volume-value");
    dom.settingMuted = $("setting-muted");
    dom.settingTextSpeed = $("setting-text-speed");
    dom.settingAuto = $("setting-auto");
    dom.settingSkipRead = $("setting-skip-read");
    dom.settingFontScale = $("setting-font-scale");
    dom.settingReducedMotion = $("setting-reduced-motion");
    dom.settingLlmIntents = $("setting-llm-intents");
    dom.settingLlmEndpoint = $("setting-llm-endpoint");
    dom.settingLlmModel = $("setting-llm-model");
    dom.settingsClose = $("settings-close");
    dom.settingsReset = $("settings-reset");

    dom.backlogModal = $("backlog-modal");
    dom.backlogList = $("backlog-list");
    dom.backlogClose = $("backlog-close");

    dom.characterModal = $("character-modal");
    dom.characterTitle = $("character-title");
    dom.characterBody = $("character-body");
    dom.characterClose = $("character-close");

    dom.relationshipMap = $("relationship-map");
    dom.relationshipSvg = $("relationship-svg");
    dom.relationshipEdges = $("relationship-edges");
    dom.relationshipNodes = $("relationship-nodes");
    dom.relationshipTable = $("relationship-table");
    dom.relationshipClose = $("relationship-close");

    dom.saveModal = $("save-modal");
    dom.saveSlots = $("save-slots");
    dom.saveClose = $("save-close");

    dom.toast = $("toast");
    dom.srLive = $("sr-live");

    dom.dialogueOverlay = $("dialogue-overlay");
    dom.dialogueTitle = $("dialogue-title");
    dom.dialoguePlace = $("dialogue-place");
    dom.dialogueProgress = $("dialogue-progress");
    dom.dialogueLines = $("dialogue-lines");
    dom.dialogueEffects = $("dialogue-effects");
    dom.dialogueChoices = $("dialogue-choices");
    dom.dialogueNext = $("dialogue-next");
    dom.dialogueMode = $("dialogue-mode");
    dom.dialogueAuto = $("dialogue-auto");
    dom.dialogueSkip = $("dialogue-skip");
    dom.dialogueBacklog = $("dialogue-backlog");

    dom.fatalError = $("fatal-error");
    dom.fatalMessage = $("fatal-message");

    dom.watchControls = $("watch-controls");
    dom.watchLabel = $("watch-label");
    dom.btnWatchPause = $("btn-watch-pause");
    dom.btnWatchSpeed = $("btn-watch-speed");
    dom.btnWatchExit = $("btn-watch-exit");
  }

  /* ---------- Bind events ---------- */

  function bindEvents() {
    dom.btnNewGame.addEventListener("click", function () { startNewGame(); });
    dom.btnContinue.addEventListener("click", function () { continueGame(); });
    if (dom.btnWatch) dom.btnWatch.addEventListener("click", startWatch);
    if (dom.btnWatchPause) dom.btnWatchPause.addEventListener("click", watchTogglePause);
    if (dom.btnWatchSpeed) dom.btnWatchSpeed.addEventListener("click", watchToggleSpeed);
    if (dom.btnWatchExit) dom.btnWatchExit.addEventListener("click", watchExit);
    if (dom.btnGallery) dom.btnGallery.addEventListener("click", openGallery);
    if (dom.btnSettings) dom.btnSettings.addEventListener("click", openSettings);
    if (dom.btnSaves) dom.btnSaves.addEventListener("click", openSaveModal);
    dom.btnTitle.addEventListener("click", returnToTitle);
    dom.btnMute.addEventListener("click", toggleMute);
    if (dom.btnMenu) dom.btnMenu.addEventListener("click", showMenu);
    dom.btnMorningStart.addEventListener("click", function () {
      hideBoards();
      setPhase(PHASES.ACTION);
      renderAll();
      proceed();
    });
    dom.btnNightNext.addEventListener("click", function () {
      hideBoards();
      setPhase(PHASES.ACTION);
      renderAll();
      proceed();
    });
    dom.btnRestart.addEventListener("click", function () { startNewGame({ skipConfirm: true }); });
    dom.btnEndingTitle.addEventListener("click", returnToTitle);
    if (dom.endingNext) dom.endingNext.addEventListener("click", advanceEndingStep);
    if (dom.endingSkip) dom.endingSkip.addEventListener("click", skipEndingSequence);

    dom.dialogueNext.addEventListener("click", advanceDialogue);
    dom.dialogueOverlay.addEventListener("click", onDialoguePanelClick);
    dom.dialogueChoices.addEventListener("click", onDialogueChoiceClick);
    if (dom.dialogueAuto) dom.dialogueAuto.addEventListener("click", toggleAuto);
    if (dom.dialogueSkip) dom.dialogueSkip.addEventListener("click", toggleSkipRead);
    if (dom.dialogueBacklog) dom.dialogueBacklog.addEventListener("click", openBacklog);

    dom.actionPanel.addEventListener("click", onActionClick);
    dom.stageNpcs.addEventListener("click", onStageNpcClick);
    dom.stageNpcs.addEventListener("contextmenu", onStageNpcContext);
    dom.minimapSvg.addEventListener("click", onMinimapClick);
    dom.minimapSvg.addEventListener("keydown", onMinimapKeydown);
    dom.axisTabs.addEventListener("click", onAxisTabClick);
    dom.axisTabs.addEventListener("keydown", onAxisTabKeydown);
    dom.relationsDashboard.addEventListener("click", onRelationsClick);
    if (dom.btnRelationship) dom.btnRelationship.addEventListener("click", openRelationshipMap);
    dom.matchStrategies.addEventListener("click", onMatchStrategyClick);
    dom.matchStop.addEventListener("click", stopMatchGauge);
    dom.matchContinue.addEventListener("click", onMatchContinue);
    if (dom.matchRetry) dom.matchRetry.addEventListener("click", retryMatchAfterError);
    dom.workStop.addEventListener("click", stopWorkGauge);

    dom.btnMenuResume.addEventListener("click", hideMenu);
    dom.btnMenuSettings.addEventListener("click", openSettings);
    dom.btnMenuSaves.addEventListener("click", openSaveModal);
    dom.btnMenuTitle.addEventListener("click", function () { hideMenu(); returnToTitle(); });

    if (dom.btnOpenSettings) dom.btnOpenSettings.addEventListener("click", openSettings);
    if (dom.btnOpenBacklog) dom.btnOpenBacklog.addEventListener("click", openBacklog);
    if (dom.btnOpenSaves) dom.btnOpenSaves.addEventListener("click", openSaveModal);
    if (dom.btnOpenRelations) dom.btnOpenRelations.addEventListener("click", openRelationshipMap);
    if (dom.btnOpenGallery) dom.btnOpenGallery.addEventListener("click", openGallery);

    if (dom.mobileTabs) dom.mobileTabs.addEventListener("click", onMobileTabClick);
    if (dom.galleryBack) dom.galleryBack.addEventListener("click", closeGallery);

    if (dom.settingsClose) dom.settingsClose.addEventListener("click", function () { closeModal("settings-modal"); });
    if (dom.settingsModal) {
      dom.settingsModal.addEventListener("input", onSettingChange);
      dom.settingsModal.addEventListener("change", onSettingChange);
    }
    if (dom.settingsReset) dom.settingsReset.addEventListener("click", resetSettings);
    if (dom.backlogClose) dom.backlogClose.addEventListener("click", function () { closeModal("backlog-modal"); });
    if (dom.characterClose) dom.characterClose.addEventListener("click", function () { closeModal("character-modal"); });
    if (dom.relationshipClose) dom.relationshipClose.addEventListener("click", function () { closeModal("relationship-map"); });
    if (dom.relationshipMap) {
      dom.relationshipMap.addEventListener("click", onRelationshipActivate);
      dom.relationshipMap.addEventListener("keydown", onRelationshipActivate);
    }
    if (dom.saveClose) dom.saveClose.addEventListener("click", function () { closeModal("save-modal"); });
    if (dom.saveSlots) dom.saveSlots.addEventListener("click", onSaveSlotClick);

    document.addEventListener("keydown", onDocumentKeydown);
    document.addEventListener("click", function (e) {
      var btn = (e.target && e.target.closest) ? e.target.closest("button") : null;
      if (btn && !btn.disabled) sfx.ui();
    }, true);
    document.addEventListener("pointerdown", function () { ensureAudio(); }, { once: true });
    window.addEventListener("pagehide", flushMeta);
    try {
      var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
      if (mq && typeof mq.addEventListener === "function") {
        mq.addEventListener("change", function () { applySettings(); });
      }
    } catch (err) {
      /* 端末が未対応なら無視 */
    }
  }

  /* ---------- Boot ---------- */

  function showFatalError(message) {
    if (dom.fatalError) dom.fatalError.hidden = false;
    if (dom.fatalMessage) dom.fatalMessage.textContent = message;
    if (dom.app) dom.app.hidden = true;
  }

  function init() {
    buildCharacterIndex();
    meta = readMeta();
    migrateLegacyCollection();
    settings = readSettings();
    uiSettings = readUiSettings();
    backlog = loadBacklog();
    cacheDom();
    applySettings();
    if (typeof window !== "undefined") {
      window.PART1_SAMPLE_APP = {
        getState: function () { return state; },
        getMeta: function () { return meta; },
        getSettings: function () { return settings; },
        getUiSettings: function () { return uiSettings; },
        data: data,
        engine: engine,
        content: content,
        cast: cast,
        endings: endings
      };
    }
    if (!data || !content || !engine || !engine.RULES) {
      showFatalError("ゲームデータ（game_data.js）、ゲームコンテンツ（game_content.js）、エンジン（engine.js）のいずれかが読み込まれていません。index.html と同じフォルダの src/ を確認してください。");
      return;
    }
    axes = Array.isArray(data.axes) ? data.axes : [];
    if (axes.length) currentAxis = axes[0].key;
    bindEvents();
    applyStageBackground(dom.titleStageBg, "部室", "午後");
    applyStageBackground(dom.endingStageBg, "アリーナ控室", "夕方");
    setMobileTab("stage");
    updateTitleScreen();
    showScreen("title");
    setPhase(PHASES.TITLE);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

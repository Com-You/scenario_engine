(function () {
  "use strict";

  /* ---------- Constants ---------- */

  var SAVE_KEY = "part1_sample_game_save_v2";
  var COLLECTION_KEY = "part1_sample_collection_v1";
  var TYPE_SPEED_MS = 20;
  var PUNCT_PAUSE_MS = 110;
  var GAUGE_A11Y_INTERVAL_MS = 100;
  var MAX_STAGE_NPCS = 3;
  var TOAST_MS = 2600;
  var MAX_DAY_DISPLAY = 5;
  var SR_LIVE_MAX = 4;

  var PHASES = {
    TITLE: "title",
    MORNING: "morning",
    ACTION: "action",
    DIALOGUE: "dialogue",
    MATCH: "match",
    NIGHT: "night",
    ENDING: "ending"
  };
  var GOAL_LABELS = { talk: "交流", practice: "練習", gear: "整備" };
  var STAT_LABELS = { skill: "実力", stamina: "体力", funds: "資金", gearLv: "機体Lv" };
  var LOG_TYPE_LABELS = { story: "物語", fieldTalk: "会話", action: "行動", match: "試合" };
  var POSITIONS = ["left", "center", "right"];
  var CHAR_COLORS = {
    player: "#38bdf8",
    minato: "#60a5fa",
    sena: "#f472b6",
    akagi: "#f97316",
    kurogane_jr: "#a5b4fc"
  };
  var FALLBACK_COLORS = ["#facc15", "#34d399", "#c084fc", "#fb7185", "#94a3b8"];
  var STRATEGY_FALLBACK = { attack: "攻め", guard: "守り", bond: "連携" };
  var STRATEGY_HINTS = {
    attack: "パワーを伸ばす攻めの作戦。",
    guard: "安定を重視して守る作戦。",
    bond: "仲間との絆を力に変える作戦。"
  };
  var MATCH_FALLBACK = { region: "地区予選", semi: "準決勝", final: "決勝" };
  var BRACKET_LABELS = { pending: "未消化", won: "突破", lost: "敗退" };

  /* ---------- Data / state ---------- */

  var data = (typeof window !== "undefined" && window.PART1_GAME_DATA) ? window.PART1_GAME_DATA : null;
  var content = (typeof window !== "undefined" && window.PART1_GAME_CONTENT) ? window.PART1_GAME_CONTENT : null;
  var engine = (typeof window !== "undefined" && window.PART1_ENGINE) ? window.PART1_ENGINE : null;
  var RULES = (engine && engine.RULES) ? engine.RULES : null;

  var state = null;
  var dom = {};
  var characters = [];
  var charById = {};
  var axes = [];
  var playerId = "player";
  var phase = PHASES.TITLE;
  var dialogue = null;
  var matchSession = null;
  var workSession = null;
  var busy = false;
  var currentAxis = "affinity";
  var morningTick = -1;
  var nightTick = -1;
  var placePickerOpen = false;
  var lastStagePlace = null;
  var audio = null;
  var muted = false;
  var toastTimer = null;
  var floatIndex = 0;
  var endingDone = false;
  var currentScreen = null;
  var menuFocusReturn = null;
  var collectionCorruptNotified = false;
  var lastTimelineAnnounce = "";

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

  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (err) {
      return false;
    }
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

  /* ---------- Characters / labels ---------- */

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
    return engine.dayLabel(data, pseudo) + " " + engine.slotLabel(data, pseudo);
  }

  function finalMatchDone() {
    var bracket = (state && state.bracket) ? state.bracket : {};
    return bracket.final !== undefined && bracket.final !== "pending";
  }

  function isEpilogueMode() {
    if (!state) return false;
    return !!(state.ending || finalMatchDone());
  }

  function isStoryOnlyMode() {
    if (!state) return false;
    return !!(state.forceStory || state.ending || finalMatchDone());
  }

  function headerDayLabel() {
    if (!state) return "";
    if (isEpilogueMode()) return "エピローグ";
    var label = engine.dayLabel(data, state);
    var number = parseInt(label, 10);
    if (isFinite(number) && number > MAX_DAY_DISPLAY) return "エピローグ";
    return label;
  }

  /* ---------- Storage ---------- */

  function saveState() {
    if (!state) return;
    try {
      window.localStorage.setItem(SAVE_KEY, engine.serializeState(state));
    } catch (err) {
      /* ストレージ不可の環境でも進行は止めない */
    }
  }

  function readRawStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function readSavedStateInfo() {
    var raw = readRawStorage(SAVE_KEY);
    if (raw === null || raw === undefined || raw === "") {
      return { state: null, corrupt: false, hasRaw: false };
    }
    try {
      var res = engine.deserializeState(data, raw);
      if (res && res.ok && res.state) return { state: res.state, corrupt: false, hasRaw: true };
    } catch (err) {
      /* 破損セーブは生値を保持したまま明示扱いにする */
    }
    return { state: null, corrupt: true, hasRaw: true };
  }

  function readSavedState() {
    return readSavedStateInfo().state;
  }

  function collectionIsValid(raw) {
    if (engine && typeof engine.isValidCollection === "function") {
      try {
        return !!engine.isValidCollection(raw);
      } catch (err) {
        return false;
      }
    }
    try {
      var parsed = JSON.parse(raw);
      return !!(parsed && typeof parsed === "object" &&
        Array.isArray(parsed.cards) && Array.isArray(parsed.titles) &&
        typeof parsed.clears === "number");
    } catch (err) {
      return false;
    }
  }

  function readCollectionInfo() {
    var empty = { cards: [], titles: [], clears: 0 };
    var raw = readRawStorage(COLLECTION_KEY);
    if (raw === null || raw === undefined || raw === "") return { collection: empty, valid: true };
    if (collectionIsValid(raw)) {
      try {
        var parsed = engine.parseCollection(raw);
        if (parsed && Array.isArray(parsed.cards) && Array.isArray(parsed.titles)) {
          return { collection: parsed, valid: true };
        }
      } catch (err) {
        /* 下の退避処理へ */
      }
    }
    var evacuated = false;
    try {
      window.localStorage.setItem(COLLECTION_KEY + ".corrupt", raw);
      window.localStorage.removeItem(COLLECTION_KEY);
      evacuated = true;
    } catch (err) {
      evacuated = false;
    }
    if (!collectionCorruptNotified) {
      collectionCorruptNotified = true;
      toast(evacuated
        ? "回収帳データが壊れていたため退避しました（" + COLLECTION_KEY + ".corrupt）。新しい回収帳で再開します。"
        : "回収帳データを読み込めませんでした。新しい回収帳で再開します。", "bad");
    }
    return { collection: empty, valid: evacuated };
  }

  function readCollection() {
    return readCollectionInfo().collection;
  }

  function saveCollection(collection) {
    try {
      window.localStorage.setItem(COLLECTION_KEY, engine.serializeCollection(collection));
    } catch (err) {
      /* 保存できなくてもゲームは続ける */
    }
  }

  function collectionRate(collection) {
    var total = (content && content.epilogues) ? Object.keys(content.epilogues).length : 0;
    if (!total) return 0;
    var seen = {};
    var cards = (collection && Array.isArray(collection.cards)) ? collection.cards : [];
    cards.forEach(function (id) { seen[id] = true; });
    return Math.floor((Object.keys(seen).length / total) * 100);
  }

  /* ---------- DOM cache / screens ---------- */

  function cacheDom() {
    dom.app = document.getElementById("app");

    dom.titleScreen = $("title-screen");
    dom.titleStageBg = $("title-stage-bg");
    dom.btnNewGame = $("btn-new-game");
    dom.btnContinue = $("btn-continue");
    dom.titleSaveInfo = $("title-save-info");
    dom.titleCollection = $("title-collection");

    dom.mainScreen = $("main-screen");
    dom.hdrDay = $("hdr-day");
    dom.hdrSlot = $("hdr-slot");
    dom.hdrPlace = $("hdr-place");
    dom.hdrChapter = $("hdr-chapter");
    dom.hdrGoal = $("hdr-goal");
    dom.btnMute = $("btn-mute");
    dom.btnTitle = $("btn-title");

    dom.stage = $("stage");
    dom.stageBg = $("stage-bg");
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
    dom.statusPanel = $("status-panel");
    dom.minimapSvg = $("minimap-svg");
    dom.minimapLinks = $("minimap-links");
    dom.minimapNodes = $("minimap-nodes");
    dom.timeline = $("timeline");

    dom.matchScreen = $("match-screen");
    dom.matchTitle = $("match-title");
    dom.matchKind = $("match-kind");
    dom.matchBracket = $("match-bracket");
    dom.matchOpponentVisual = $("match-opponent-visual");
    dom.matchOpponentName = $("match-opponent-name");
    dom.matchPlayerVisual = $("match-player-visual");
    dom.matchPlayerName = $("match-player-name");
    dom.matchRound = $("match-round");
    dom.matchScoreList = $("match-score-list");
    dom.matchCommentary = $("match-commentary");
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
    dom.matchContinue = $("match-continue");

    dom.endingScreen = $("ending-screen");
    dom.endingStageBg = $("ending-stage-bg");
    dom.endingCard = $("ending-card");
    dom.endingHeadline = $("ending-headline");
    dom.endingRank = $("ending-rank");
    dom.endingTitle = $("ending-title");
    dom.endingTagline = $("ending-tagline");
    dom.endingEpilogueTitle = $("ending-epilogue-title");
    dom.endingEpilogueText = $("ending-epilogue-text");
    dom.endingStats = $("ending-stats");
    dom.endingRelations = $("ending-relations");
    dom.endingCollection = $("ending-collection");
    dom.btnRestart = $("btn-restart");
    dom.btnEndingTitle = $("btn-ending-title");

    dom.menuOverlay = $("menu-overlay");
    dom.menuPanel = dom.menuOverlay ? dom.menuOverlay.querySelector(".menu-panel") : null;
    dom.btnMenuResume = $("btn-menu-resume");
    dom.btnMenuTitle = $("btn-menu-title");
    dom.toast = $("toast");
    dom.srLive = $("sr-live");
    dom.timelineLive = $("timeline-live");

    dom.dialogueOverlay = $("dialogue-overlay");
    dom.dialogueTitle = $("dialogue-title");
    dom.dialoguePlace = $("dialogue-place");
    dom.dialogueProgress = $("dialogue-progress");
    dom.dialogueLines = $("dialogue-lines");
    dom.dialogueEffects = $("dialogue-effects");
    dom.dialogueChoices = $("dialogue-choices");
    dom.dialogueNext = $("dialogue-next");

    dom.fatalError = $("fatal-error");
    dom.fatalMessage = $("fatal-message");
  }

  function screenHeading(name) {
    var screen = null;
    if (name === "title") screen = dom.titleScreen;
    else if (name === "main") screen = dom.mainScreen;
    else if (name === "match") screen = dom.matchScreen;
    else if (name === "ending") screen = dom.endingScreen;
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
    document.body.dataset.screen = name;
    var changed = currentScreen !== null && currentScreen !== name;
    currentScreen = name;
    if (changed) focusHeading(screenHeading(name));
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

  /* ---------- Audio (Web Audio synthesis only) ---------- */

  function ensureAudio() {
    if (muted) return null;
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

  function beep(freq, duration, wave, volume, offset) {
    if (muted) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var start = ctx.currentTime + (offset || 0);
      osc.type = wave || "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume || 0.05, start + 0.012);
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
    click: function () { beep(620, 0.06, "square", 0.04); },
    success: function () { beep(660, 0.1, "triangle", 0.06); beep(990, 0.16, "triangle", 0.05, 0.09); },
    fail: function () { beep(330, 0.12, "sawtooth", 0.05); beep(220, 0.2, "sawtooth", 0.04, 0.11); },
    relation: function () { beep(880, 0.16, "sine", 0.05); beep(1320, 0.24, "sine", 0.035, 0.08); }
  };

  function toggleMute() {
    muted = !muted;
    if (dom.btnMute) {
      dom.btnMute.setAttribute("aria-pressed", muted ? "true" : "false");
      dom.btnMute.setAttribute("aria-label", muted ? "消音中。クリックで音を出す" : "音あり。クリックで消音する");
      dom.btnMute.textContent = muted ? "🔇" : "🔊";
    }
    if (!muted) {
      ensureAudio();
      sfx.click();
    }
  }

  /* ---------- Toast ---------- */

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

  /* ---------- Inline SVG art (static templates only) ---------- */

  var FACE_SVG =
    '<g class="bust-face">' +
    '<path class="face-brow face-brow-l" d="M43 52 L53 54"/>' +
    '<path class="face-brow face-brow-r" d="M67 54 L77 52"/>' +
    '<ellipse class="face-eye" cx="48" cy="62" rx="3.2" ry="4"/>' +
    '<ellipse class="face-eye" cx="72" cy="62" rx="3.2" ry="4"/>' +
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

  /* ---------- Derived labels ---------- */

  function playerPlace() {
    if (!state || !state.locations) return "";
    return state.locations[state.playerId] || state.locations[playerId] || "";
  }

  function occupantsAt(place) {
    return npcIds().filter(function (id) {
      return state && state.locations && state.locations[id] === place;
    });
  }

  function matchName(kind) {
    var def = (content && content.matches) ? content.matches[kind] : null;
    return (def && def.title) ? def.title : (MATCH_FALLBACK[kind] || String(kind || ""));
  }

  function chapterInfoSafe() {
    if (!state) return null;
    try {
      return engine.chapterInfo(state);
    } catch (err) {
      return null;
    }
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
    if (state.ending) return "エンディング";
    var due = null;
    try {
      due = engine.needsMatch(state);
    } catch (err) {
      due = null;
    }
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

  /* ---------- Render: header / stage ---------- */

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

  function positionFor(count, index) {
    if (count <= 1) return "center";
    if (count === 2) return index === 0 ? "left" : "right";
    return POSITIONS[index] || "right";
  }

  function renderStageNpcs(place) {
    clear(dom.stageNpcs);
    var here = occupantsAt(place);
    here.slice(0, MAX_STAGE_NPCS).forEach(function (id, index) {
      var ch = charById[id] || {};
      var mood = engine.moodOf(state, id);
      var pos = positionFor(Math.min(here.length, MAX_STAGE_NPCS), index);
      var btn = make("button", "npc npc-" + pos + " " + moodClass(mood));
      btn.type = "button";
      btn.setAttribute("data-char-id", id);
      btn.setAttribute("data-position", pos);
      btn.setAttribute("aria-label", (ch.name || id) + "と交流する。気分: " + mood);
      btn.style.setProperty("--char-color", charColor(id));
      var art = make("span", "npc-art");
      art.innerHTML = bustSvg(id);
      btn.appendChild(art);
      var plate = make("span", "npc-plate");
      plate.appendChild(make("span", "npc-name", ch.name || id));
      plate.appendChild(make("span", "npc-mood", mood));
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
  }

  /* ---------- Render: minimap ---------- */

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
      var btn = make("button", "axis-tab" + (selected ? " is-active" : ""), ax.label || ax.key);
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
      var avatar = make("span", "rel-avatar", charInitial(id));
      avatar.style.setProperty("--char-color", charColor(id));
      head.appendChild(avatar);
      head.appendChild(make("span", "rel-name", ch.name || id));
      head.appendChild(make("span", "rel-role", ch.role || ""));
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

    var due = null;
    try {
      due = engine.needsMatch(state);
    } catch (err) {
      due = null;
    }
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
    if (dom.morningBoard && !dom.morningBoard.hidden) renderMorningBoard();
    if (dom.nightBoard && !dom.nightBoard.hidden) renderNightBoard();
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
  }

  function announceDialogueLine() {
    if (!dialogue || dialogue.announced) return;
    dialogue.announced = true;
    var line = dialogue.lines[dialogue.index] || {};
    var speaker = line.speaker || "narrator";
    var prefix = speaker === "narrator" ? "" : charName(speaker) + "。";
    announceToSr(prefix + dialogue.fullText);
  }

  function typeNext() {
    if (!dialogue || !dialogue.typing) return;
    var d = dialogue;
    if (d.shown >= d.fullText.length) {
      d.typing = false;
      announceDialogueLine();
      updateDialogueControls();
      return;
    }
    d.shown += 1;
    if (d.textEl) d.textEl.textContent = d.fullText.slice(0, d.shown);
    var ch = d.fullText.charAt(d.shown - 1);
    var delay = TYPE_SPEED_MS;
    if ("、，".indexOf(ch) !== -1) delay += 80;
    else if ("。！？!?…".indexOf(ch) !== -1) delay += PUNCT_PAUSE_MS;
    d.timer = window.setTimeout(typeNext, delay);
    dom.dialogueLines.scrollTop = dom.dialogueLines.scrollHeight;
  }

  function startLine() {
    if (!dialogue) return;
    var line = dialogue.lines[dialogue.index] || {};
    var el = buildLineEl(line);
    dialogue.lineEl = el;
    dialogue.textEl = el.querySelector(".line-text");
    dialogue.fullText = (line.text === undefined || line.text === null) ? "" : String(line.text);
    dialogue.shown = 0;
    dialogue.typing = true;
    dialogue.announced = false;
    if (dialogue.textEl) dialogue.textEl.textContent = "";
    dom.dialogueLines.appendChild(el);
    dom.dialogueLines.scrollTop = dom.dialogueLines.scrollHeight;
    if (reducedMotion()) {
      dialogue.shown = dialogue.fullText.length;
      dialogue.typing = false;
      if (dialogue.textEl) dialogue.textEl.textContent = dialogue.fullText;
      announceDialogueLine();
      updateDialogueControls();
      return;
    }
    updateDialogueControls();
    typeNext();
  }

  function completeLine() {
    if (!dialogue) return;
    if (dialogue.timer !== null) {
      window.clearTimeout(dialogue.timer);
      dialogue.timer = null;
    }
    dialogue.typing = false;
    dialogue.shown = dialogue.fullText.length;
    if (dialogue.textEl) dialogue.textEl.textContent = dialogue.fullText;
    announceDialogueLine();
    updateDialogueControls();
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
      timer: null,
      textEl: null,
      lineEl: null,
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
      floatNumber(axisLabel(e.axis) + " " + formatSigned(e.delta), e.delta > 0 ? "up" : "down");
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
    if (up) sfx.relation();
    else if (down) sfx.fail();
    return true;
  }

  /* ---------- Work timing gauge ---------- */

  function precisionFromPos(pos) {
    return clamp(Math.round(100 - Math.abs(pos - 50) * 2), 0, 100);
  }

  function gaugePeriod(kind) {
    if (engine && typeof engine.timingGaugePeriod === "function") {
      try {
        var period = engine.timingGaugePeriod(state, kind);
        if (typeof period === "number" && isFinite(period) && period > 0) return period;
      } catch (err) {
        /* 下の RULES 参照へ */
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
      var res;
      try {
        res = engine.startMatch(data, content, state, matchKind);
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
      saveState();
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
      if (retry && (!dom.menuOverlay || dom.menuOverlay.hidden)) safeFocus(dom.matchRetry);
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
    var res;
    try {
      res = engine.chooseStrategy(state, strategy);
    } catch (err) {
      showMatchError("作戦を選べませんでした。", false);
      return;
    }
    if (!res || !res.ok) {
      showMatchError((res && res.error) ? res.error : "作戦を選べませんでした。", false);
      return;
    }
    state = res.state;
    saveState();
    sfx.click();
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
    var period = gaugePeriod("match");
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

  function stopMatchGauge() {
    if (!matchSession || !matchSession.gaugeActive) return;
    matchSession.gaugeActive = false;
    if (matchSession.raf !== null) {
      window.cancelAnimationFrame(matchSession.raf);
      matchSession.raf = null;
    }
    var precision = precisionFromPos(matchSession.pos);
    var res;
    try {
      res = engine.submitTiming(data, state, precision);
    } catch (err) {
      showMatchError("タイミングを記録できませんでした。", true);
      return;
    }
    if (!res || res.ok === false || !res.state) {
      showMatchError((res && res.error) ? res.error : "タイミングを記録できませんでした。", true);
      return;
    }
    state = res.state;
    saveState();
    matchSession.completed += 1;
    matchSession.scores = (state.match && Array.isArray(state.match.scores))
      ? state.match.scores.slice()
      : matchSession.scores.concat([precision]);
    if (matchSession.scores.length > matchSession.completed) matchSession.completed = matchSession.scores.length;
    var good = precision >= 70;
    dom.matchTimingResult.textContent = "精度 " + precision + (good ? " — 好調！" : " — まだ伸びる");
    dom.matchTimingResult.classList.toggle("is-good", good);
    dom.matchTimingResult.classList.toggle("is-bad", !good);
    dom.matchTimingResult.classList.remove("is-sparkle", "is-shake");
    void dom.matchTimingResult.offsetWidth;
    dom.matchTimingResult.classList.add(good ? "is-sparkle" : "is-shake");
    if (good) sfx.success();
    else sfx.fail();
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
      }, 850);
    } else {
      window.setTimeout(function () {
        if (matchSession === session && !session.result) startMatchGauge();
      }, 850);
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
    if (dom.matchResult) {
      dom.matchResult.hidden = true;
      dom.matchResult.classList.remove("is-win", "is-lose", "is-pass");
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
    if (passed) sfx.success();
    else sfx.fail();
    if (isFinal && result.won && !reducedMotion()) spawnConfetti();
  }

  function spawnConfetti() {
    var host = dom.matchScreen;
    if (!host) return;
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
    var res;
    try {
      res = engine.finishMatch(data, content, state);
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
    saveState();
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

  function renderEnding(info, epilogue, collection) {
    var isClear = !!info.clear;
    dom.endingCard.classList.toggle("is-clear", isClear);
    dom.endingCard.classList.toggle("is-ending", !isClear);
    dom.endingHeadline.textContent = isClear ? "CLEAR" : "ENDING";
    dom.endingRank.textContent = info.rank || (isClear ? "日本一の新人" : "あと一歩");
    dom.endingTitle.textContent = info.title || "";
    dom.endingTagline.textContent = info.tagline || "";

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
    var total = (content && content.epilogues) ? Object.keys(content.epilogues).length : 0;
    var cards = (collection && Array.isArray(collection.cards)) ? collection.cards : [];
    var titles = (collection && Array.isArray(collection.titles)) ? collection.titles : [];
    var rate = collectionRate(collection);
    var head = make("div", "collection-head");
    head.appendChild(make("span", "collection-rate", "回収率 " + rate + "%"));
    head.appendChild(make("span", "collection-count", "後日談 " + cards.length + " / " + total + "・称号 " + titles.length + "・クリア " + ((collection && collection.clears) || 0) + "回"));
    dom.endingCollection.appendChild(head);
    var cardList = make("ul", "collection-list");
    if (!cards.length) {
      cardList.appendChild(make("li", "collection-empty", "まだ後日談カードはありません。"));
    } else {
      cards.forEach(function (cardId) {
        var def = (content && content.epilogues) ? content.epilogues[cardId] : null;
        cardList.appendChild(make("li", "collection-item", (def && def.title) ? def.title : cardId));
      });
    }
    dom.endingCollection.appendChild(cardList);
    if (titles.length) {
      var titleList = make("ul", "collection-titles");
      titles.forEach(function (title) {
        titleList.appendChild(make("li", "collection-title-item", title));
      });
      dom.endingCollection.appendChild(titleList);
    }
  }

  function endingMergeInput(info) {
    var input = copyObject(info);
    var ending = state && state.ending;
    if (ending && typeof ending === "object") {
      if (input.clear === null || input.clear === undefined) input.clear = !!ending.clear;
      input.cardId = ending.cardId;
      input.outcomeTitle = ending.outcomeTitle;
      input.relationTitle = ending.relationTitle;
      input.beatId = ending.beatId;
      if (!input.card && ending.cardId) input.card = ending.cardId;
      if (!input.title && ending.relationTitle) input.title = ending.relationTitle;
    }
    return input;
  }

  function collectionHasNewEntries(before, after) {
    var cards = {};
    var titles = {};
    if (before) {
      (Array.isArray(before.cards) ? before.cards : []).forEach(function (id) { cards[id] = true; });
      (Array.isArray(before.titles) ? before.titles : []).forEach(function (id) { titles[id] = true; });
    }
    var afterCards = (after && Array.isArray(after.cards)) ? after.cards : [];
    var afterTitles = (after && Array.isArray(after.titles)) ? after.titles : [];
    for (var i = 0; i < afterCards.length; i += 1) {
      if (!cards[afterCards[i]]) return true;
    }
    for (var j = 0; j < afterTitles.length; j += 1) {
      if (!titles[afterTitles[j]]) return true;
    }
    return false;
  }

  function syncEndingCollection(collectionBefore, info, allowSave) {
    var merged = null;
    try {
      var res = engine.mergeCollection(collectionBefore, endingMergeInput(info));
      if (res && res.collection) merged = res.collection;
    } catch (err) {
      merged = null;
    }
    if (!merged) return collectionBefore;
    if (!collectionHasNewEntries(collectionBefore, merged)) return collectionBefore;
    if (!allowSave) return collectionBefore;
    saveCollection(merged);
    updateTitleScreen();
    return merged;
  }

  function showEnding(ev) {
    if (!state || endingDone) return;
    endingDone = true;
    var collectionInfo = readCollectionInfo();
    var collectionBefore = collectionInfo.collection;
    var info = null;
    try {
      info = engine.getEndingInfo(data, content, state, collectionBefore);
    } catch (err) {
      info = null;
    }
    if (!info || !info.ended) {
      info = {
        ended: true,
        clear: ev ? !!ev.clear : !!(state.ending && state.ending.clear),
        rank: (ev && ev.rank) || "",
        tagline: (ev && ev.tagline) || "",
        card: (ev && ev.card) || "epi_none",
        title: (ev && ev.title) || ""
      };
    }
    var collectionAfter = syncEndingCollection(collectionBefore, info, collectionInfo.valid);
    var epilogue = null;
    try {
      epilogue = engine.epilogueFor(data, content, state, collectionBefore);
    } catch (err) {
      epilogue = null;
    }
    if (!epilogue && info.card && content && content.epilogues) epilogue = content.epilogues[info.card];
    setPhase(PHASES.ENDING);
    showScreen("ending");
    renderEnding(info, epilogue, collectionAfter);
  }

  /* ---------- Session / flow ---------- */

  function resetSession() {
    morningTick = -1;
    nightTick = -1;
    placePickerOpen = false;
    lastStagePlace = null;
    endingDone = false;
    lastTimelineAnnounce = "";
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
  }

  function updateTitleScreen() {
    var savedInfo = readSavedStateInfo();
    var saved = savedInfo.state;
    dom.btnContinue.disabled = !saved;
    if (savedInfo.corrupt) {
      dom.titleSaveInfo.textContent = "セーブデータを読み込めませんでした（データは保持しています）。「はじめから」で新規開始できます。";
    } else if (saved) {
      try {
        var place = (saved.locations && saved.locations[saved.playerId]) || "？";
        dom.titleSaveInfo.textContent = "セーブデータ: " + engine.dayLabel(data, saved) + " " + engine.slotLabel(data, saved) + "／現在地: " + place;
      } catch (err) {
        dom.titleSaveInfo.textContent = "セーブデータがあります。";
      }
    } else {
      dom.titleSaveInfo.textContent = "セーブデータはありません。";
    }
    var collection = readCollection();
    var total = (content && content.epilogues) ? Object.keys(content.epilogues).length : 0;
    dom.titleCollection.textContent =
      "回収率 " + collectionRate(collection) + "%" +
      "（後日談 " + ((collection.cards && collection.cards.length) || 0) + " / " + total +
      "・称号 " + ((collection.titles && collection.titles.length) || 0) +
      "・クリア " + (collection.clears || 0) + "回）";
  }

  function confirmOverwriteSave() {
    var raw = readRawStorage(SAVE_KEY);
    if (raw === null || raw === undefined || raw === "") return true;
    try {
      return window.confirm("セーブデータがあります。はじめから開始すると上書きされます。よろしいですか？");
    } catch (err) {
      return true;
    }
  }

  function startNewGame(options) {
    if (!engine) return;
    if (!(options && options.skipConfirm) && !confirmOverwriteSave()) return;
    stopAllLoops();
    hideMenu();
    if (dialogue) {
      dialogue = null;
      dom.dialogueOverlay.hidden = true;
    }
    matchSession = null;
    workSession = null;
    dom.workPanel.hidden = true;
    resetSession();
    try {
      state = engine.createNewGame(data, content, 1);
    } catch (err) {
      toast("ゲームを開始できませんでした", "bad");
      return;
    }
    hideBoards();
    showScreen("main");
    setPhase(PHASES.ACTION);
    saveState();
    renderAll();
    proceed();
  }

  function continueGame() {
    var restored = readSavedState();
    if (!restored) {
      updateTitleScreen();
      return;
    }
    stopAllLoops();
    hideMenu();
    matchSession = null;
    workSession = null;
    dom.workPanel.hidden = true;
    state = restored;
    playerId = state.playerId || playerId;
    resetSession();
    hideBoards();
    showScreen("main");
    renderAll();
    if (state.ending) {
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

  function returnToTitle() {
    stopAllLoops();
    hideMenu();
    matchSession = null;
    workSession = null;
    if (dom.workPanel) dom.workPanel.hidden = true;
    if (dialogue) {
      dialogue = null;
      dom.dialogueOverlay.hidden = true;
      dom.dialogueChoices.hidden = true;
      dom.dialogueEffects.hidden = true;
      clear(dom.dialogueLines);
      clear(dom.dialogueEffects);
      clear(dom.dialogueChoices);
    }
    state = null;
    resetSession();
    setPhase(PHASES.TITLE);
    document.body.dataset.place = "部室";
    showScreen("title");
    updateTitleScreen();
  }

  function proceed() {
    if (!state || busy) return;
    if (dialogue || matchSession || workSession) return;
    if (state.ending) {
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
    var res = null;
    busy = true;
    try {
      res = engine.resolveTick(data, content, state);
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
    saveState();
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
      openDialogue({
        title: ev.title || ((def && def.title) ? "第" + ch + "章 " + def.title : "第" + ch + "章"),
        lines: [{ speaker: "narrator", text: ev.text || (def && def.text) || "" }]
      }, proceed);
      return;
    }
    if (ev.type === "story" || ev.type === "fieldTalk" || ev.type === "action") {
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
          res = engine.chooseDecision(data, content, state, decisionId, optionId);
        } catch (err) {
          toast("決断を適用できませんでした", "bad");
        }
        if (res && res.state) {
          state = res.state;
          saveState();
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
      res = engine.performAction(data, content, state, action);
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
    saveState();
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

  function backgroundScreens() {
    return [dom.titleScreen, dom.mainScreen, dom.matchScreen, dom.endingScreen, dom.dialogueOverlay];
  }

  function setBackgroundInert(active) {
    backgroundScreens().forEach(function (el) {
      if (!el) return;
      if (active) {
        if ("inert" in el) el.inert = true;
        else el.setAttribute("aria-hidden", "true");
      } else if ("inert" in el) {
        el.inert = false;
      } else {
        el.removeAttribute("aria-hidden");
      }
    });
  }

  function showMenu() {
    if (!state || !dom.menuOverlay) return;
    menuFocusReturn = document.activeElement;
    dom.menuOverlay.hidden = false;
    setBackgroundInert(true);
    safeFocus(dom.btnMenuResume);
  }

  function hideMenu() {
    if (!dom.menuOverlay || dom.menuOverlay.hidden) return;
    dom.menuOverlay.hidden = true;
    setBackgroundInert(false);
    if (menuFocusReturn && document.contains(menuFocusReturn)) safeFocus(menuFocusReturn);
    menuFocusReturn = null;
  }

  /* ---------- Event handlers ---------- */

  function onActionClick(e) {
    if (dialogue || matchSession || workSession) return;
    var btn = (e.target && e.target.closest) ? e.target.closest("button") : null;
    if (!btn || !dom.actionPanel.contains(btn) || btn.disabled) return;
    sfx.click();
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
    sfx.click();
    doTalk(playerPlace());
  }

  function onMinimapClick(e) {
    if (dialogue || matchSession || workSession) return;
    var node = (e.target && e.target.closest) ? e.target.closest("[data-place]") : null;
    if (!node) return;
    sfx.click();
    doTalk(node.getAttribute("data-place"));
  }

  function onMinimapKeydown(e) {
    if (dialogue || matchSession || workSession) return;
    var key = e.key;
    if (key !== "Enter" && key !== " " && key !== "Spacebar") return;
    var node = (e.target && e.target.closest) ? e.target.closest("[data-place]") : null;
    if (!node) return;
    e.preventDefault();
    sfx.click();
    doTalk(node.getAttribute("data-place"));
  }

  function onAxisTabClick(e) {
    var tab = (e.target && e.target.closest) ? e.target.closest("[data-axis]") : null;
    if (!tab) return;
    currentAxis = tab.getAttribute("data-axis");
    sfx.click();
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

  function trapMenuFocus(e) {
    if (e.key !== "Tab") return false;
    if (!dom.menuOverlay || dom.menuOverlay.hidden) return false;
    var focusables = dom.menuOverlay.querySelectorAll(
      "button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"
    );
    if (!focusables.length) return false;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !dom.menuOverlay.contains(active)) {
        e.preventDefault();
        safeFocus(last);
      }
    } else if (active === last || !dom.menuOverlay.contains(active)) {
      e.preventDefault();
      safeFocus(first);
    }
    return true;
  }

  function onDocumentKeydown(e) {
    if (e.repeat) return;
    if (trapMenuFocus(e)) return;
    var key = e.key;
    var isActivate = key === "Enter" || key === " " || key === "Spacebar";
    var target = e.target;
    var onButton = !!(target && target.closest && target.closest("button"));

    if (key === "Escape") {
      if (!state) return;
      if (dom.menuOverlay && !dom.menuOverlay.hidden) {
        hideMenu();
        return;
      }
      if (dialogue) return;
      showMenu();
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

  function bindEvents() {
    dom.btnNewGame.addEventListener("click", function () { sfx.click(); startNewGame(); });
    dom.btnContinue.addEventListener("click", function () { sfx.click(); continueGame(); });
    dom.btnTitle.addEventListener("click", function () { sfx.click(); returnToTitle(); });
    dom.btnMute.addEventListener("click", function () { toggleMute(); });
    dom.btnMorningStart.addEventListener("click", function () {
      sfx.click();
      hideBoards();
      setPhase(PHASES.ACTION);
      renderAll();
      proceed();
    });
    dom.btnNightNext.addEventListener("click", function () {
      sfx.click();
      hideBoards();
      setPhase(PHASES.ACTION);
      renderAll();
      proceed();
    });
    dom.btnRestart.addEventListener("click", function () { sfx.click(); startNewGame({ skipConfirm: true }); });
    dom.btnEndingTitle.addEventListener("click", function () { sfx.click(); returnToTitle(); });

    dom.dialogueNext.addEventListener("click", function () { advanceDialogue(); });
    dom.dialogueOverlay.addEventListener("click", onDialoguePanelClick);
    dom.dialogueChoices.addEventListener("click", onDialogueChoiceClick);

    dom.actionPanel.addEventListener("click", onActionClick);
    dom.stageNpcs.addEventListener("click", onStageNpcClick);
    dom.minimapSvg.addEventListener("click", onMinimapClick);
    dom.minimapSvg.addEventListener("keydown", onMinimapKeydown);
    dom.axisTabs.addEventListener("click", onAxisTabClick);
    dom.axisTabs.addEventListener("keydown", onAxisTabKeydown);
    dom.matchStrategies.addEventListener("click", onMatchStrategyClick);
    dom.matchStop.addEventListener("click", function () { stopMatchGauge(); });
    dom.matchContinue.addEventListener("click", function () { sfx.click(); onMatchContinue(); });
    if (dom.matchRetry) dom.matchRetry.addEventListener("click", function () { sfx.click(); retryMatchAfterError(); });
    dom.workStop.addEventListener("click", function () { stopWorkGauge(); });

    dom.btnMenuResume.addEventListener("click", function () { sfx.click(); hideMenu(); });
    dom.btnMenuTitle.addEventListener("click", function () { sfx.click(); hideMenu(); returnToTitle(); });

    document.addEventListener("keydown", onDocumentKeydown);
    document.addEventListener("pointerdown", function () { ensureAudio(); }, { once: true });
  }

  /* ---------- Boot ---------- */

  function showFatalError(message) {
    if (dom.fatalError) dom.fatalError.hidden = false;
    if (dom.fatalMessage) dom.fatalMessage.textContent = message;
    if (dom.app) dom.app.hidden = true;
  }

  function init() {
    cacheDom();
    if (typeof window !== "undefined") {
      window.PART1_SAMPLE_APP = {
        getState: function () { return state; },
        data: data,
        engine: engine,
        content: content
      };
    }
    if (!data || !content || !engine || !engine.RULES) {
      showFatalError("ゲームデータ（game_data.js）、ゲームコンテンツ（game_content.js）、エンジン（engine.js）のいずれかが読み込まれていません。index.html と同じフォルダの src/ を確認してください。");
      return;
    }
    buildCharacterIndex();
    axes = Array.isArray(data.axes) ? data.axes : [];
    if (axes.length) currentAxis = axes[0].key;
    bindEvents();
    applyStageBackground(dom.titleStageBg, "部室", "午後");
    applyStageBackground(dom.endingStageBg, "アリーナ控室", "夕方");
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

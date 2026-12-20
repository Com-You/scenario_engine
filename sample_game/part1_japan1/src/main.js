(function () {
  "use strict";

  var SAVE_KEY = "part1_sample_game_save_v1";
  var MAX_LOG_ITEMS = 30;
  var MAX_TICKER_ITEMS = 12;
  var MINIGAME_PERIOD_MS = 1800;
  var MINIGAME_PHASE_OFFSET = 0.25;
  var FINAL_ROUNDS = 3;
  var STAT_LABELS = { skill: "実力", stamina: "体力", funds: "資金", gearLv: "機体Lv" };
  var LOG_TYPE_LABELS = { story: "物語", action: "行動", fieldTalk: "会話", finalBattle: "決勝" };
  var CHAR_VISUALS = {
    player: { emoji: "🤖", color: "#38bdf8" },
    minato: { emoji: "🎧", color: "#60a5fa" },
    akagi: { emoji: "🔥", color: "#f97316" },
    sena: { emoji: "🌸", color: "#f472b6" },
    kurogane_jr: { emoji: "❄️", color: "#94a3b8" }
  };
  var FALLBACK_VISUALS = [
    { emoji: "🌟", color: "#facc15" },
    { emoji: "🎮", color: "#a78bfa" },
    { emoji: "🛡️", color: "#34d399" },
    { emoji: "⚙️", color: "#cbd5e1" }
  ];

  var data = (typeof window !== "undefined" && window.PART1_GAME_DATA) ? window.PART1_GAME_DATA : null;
  var engine = (typeof window !== "undefined" && window.PART1_ENGINE) ? window.PART1_ENGINE : null;
  var RULES = (engine && engine.RULES) ? engine.RULES : null;

  var state = null;
  var savedState = null;
  var pumping = false;
  var dialogue = null;
  var minigame = null;
  var placePickerOpen = false;
  var lastLocations = null;
  var tickerEntries = [];
  var lastAnimatedLogKey = null;
  var dom = {};
  var characterList = [];
  var characterById = {};

  if (typeof window !== "undefined") {
    window.PART1_SAMPLE_APP = {
      getState: function () { return state; },
      data: data,
      engine: engine
    };
  }

  /* ---------- Small DOM helpers ---------- */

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

  function clampPercent(value) {
    var n = Number(value);
    if (!isFinite(n)) return 0;
    if (n < 0) return 0;
    if (n > 100) return 100;
    return n;
  }

  function safeFocus(el) {
    if (!el || typeof el.focus !== "function") return;
    try {
      el.focus({ preventScroll: true });
    } catch (err) {
      el.focus();
    }
  }

  // data.characters は配列（export 形式）と id キーのオブジェクトの両方を受け付ける
  function buildCharacterIndex() {
    characterList = [];
    characterById = {};
    var raw = (data && data.characters) ? data.characters : null;
    if (!raw) return;
    if (Array.isArray(raw)) {
      raw.forEach(function (ch) {
        if (ch && ch.id) {
          characterList.push(ch);
          characterById[ch.id] = ch;
        }
      });
    } else if (typeof raw === "object") {
      Object.keys(raw).forEach(function (key) {
        var ch = raw[key];
        if (!ch) return;
        var id = ch.id || key;
        characterList.push(ch);
        characterById[id] = ch;
      });
    }
  }

  function charName(id) {
    if (id === "narrator") return "ナレーター";
    if (characterById[id] && characterById[id].name) return characterById[id].name;
    return String(id === undefined || id === null ? "" : id);
  }

  function visualFor(id, index) {
    if (CHAR_VISUALS[id]) return CHAR_VISUALS[id];
    var i = Math.abs(Number(index) || 0) % FALLBACK_VISUALS.length;
    return FALLBACK_VISUALS[i];
  }

  function characterIndex(id) {
    for (var i = 0; i < characterList.length; i++) {
      if (characterList[i].id === id) return i;
    }
    return -1;
  }

  function avatarFor(id) {
    if (CHAR_VISUALS[id]) return CHAR_VISUALS[id].emoji;
    var idx = characterIndex(id);
    return visualFor(id, idx < 0 ? 0 : idx).emoji;
  }

  function colorFor(id) {
    if (CHAR_VISUALS[id]) return CHAR_VISUALS[id].color;
    var idx = characterIndex(id);
    return visualFor(id, idx < 0 ? 0 : idx).color;
  }

  function formatMoney(n) {
    var num = Number(n);
    if (!isFinite(num)) num = 0;
    return "¥" + Math.round(num).toLocaleString("ja-JP");
  }

  function formatSigned(n) {
    return (n > 0 ? "+" : "") + String(n);
  }

  function formatNumber(n) {
    if (typeof n !== "number" || !isFinite(n)) return "-";
    return String(Math.round(n * 10) / 10);
  }

  function axisLabel(axisKey) {
    var axes = (data && Array.isArray(data.axes)) ? data.axes : [];
    for (var i = 0; i < axes.length; i++) {
      if (axes[i] && axes[i].key === axisKey) return axes[i].label || axes[i].key;
    }
    return String(axisKey || "");
  }

  function describeEffects(effects) {
    var out = [];
    if (!Array.isArray(effects)) return out;
    for (var i = 0; i < effects.length; i++) {
      var e = effects[i];
      if (!e || typeof e.delta !== "number" || !isFinite(e.delta) || e.delta === 0) continue;
      out.push({
        text: charName(e.from) + " → " + charName(e.to) + " " + axisLabel(e.axis) + " " + formatSigned(e.delta),
        tone: e.delta > 0 ? "up" : "down"
      });
    }
    return out;
  }

  function describeStats(statChanges) {
    var out = [];
    if (!statChanges || typeof statChanges !== "object") return out;
    var keys = ["skill", "stamina", "funds", "gearLv"];
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var val = statChanges[key];
      if (typeof val !== "number" || !isFinite(val) || val === 0) continue;
      var text;
      if (key === "funds") {
        text = "資金 " + (val > 0 ? "+" : "-") + formatMoney(Math.abs(val));
      } else {
        text = STAT_LABELS[key] + " " + formatSigned(val);
      }
      out.push({ text: text, tone: val > 0 ? "up" : "down" });
    }
    return out;
  }

  /* ---------- DOM cache / screens ---------- */

  function cacheDom() {
    dom.titleScreen = $("title-screen");
    dom.btnNewGame = $("btn-new-game");
    dom.btnContinue = $("btn-continue");
    dom.titleSaveInfo = $("title-save-info");

    dom.mainScreen = $("main-screen");
    dom.hdrDay = $("hdr-day");
    dom.hdrSlot = $("hdr-slot");
    dom.hdrPlace = $("hdr-place");
    dom.hdrGoal = $("hdr-goal");
    dom.btnTitle = $("btn-title");
    dom.characterStage = $("character-stage");
    dom.statusPanel = $("status-panel");
    dom.actionPanel = $("action-panel");
    dom.timeline = $("timeline");
    dom.relationChanges = $("relation-changes");
    dom.npcTicker = $("npc-ticker");

    dom.endingScreen = $("ending-screen");
    dom.endingCard = dom.endingScreen ? dom.endingScreen.querySelector(".ending-card") : null;
    dom.endingHeadline = $("ending-headline");
    dom.endingRank = $("ending-rank");
    dom.endingTagline = $("ending-tagline");
    dom.endingStats = $("ending-stats");
    dom.endingRelations = $("ending-relations");
    dom.btnRestart = $("btn-restart");
    dom.btnEndingTitle = $("btn-ending-title");

    dom.dialogueOverlay = $("dialogue-overlay");
    dom.dialogueTitle = $("dialogue-title");
    dom.dialoguePlace = $("dialogue-place");
    dom.dialogueProgress = $("dialogue-progress");
    dom.dialogueLines = $("dialogue-lines");
    dom.dialogueEffects = $("dialogue-effects");
    dom.dialogueNext = $("dialogue-next");

    dom.minigameOverlay = $("minigame-overlay");
    dom.minigameTitle = $("minigame-title");
    dom.minigameRound = $("minigame-round");
    dom.minigameDesc = $("minigame-desc");
    dom.minigameStatus = $("minigame-status");
    dom.minigameMarker = $("minigame-marker");
    dom.minigameResult = $("minigame-result");
    dom.minigameStop = $("minigame-stop");
  }

  function showScreen(name) {
    if (dom.titleScreen) dom.titleScreen.hidden = name !== "title";
    if (dom.mainScreen) dom.mainScreen.hidden = name !== "main";
    if (dom.endingScreen) dom.endingScreen.hidden = name !== "ending";
    document.body.dataset.screen = name;
  }

  /* ---------- Save / load ---------- */

  function saveState() {
    if (!state) return;
    try {
      window.localStorage.setItem(SAVE_KEY, engine.serializeState(state));
    } catch (err) {
      // ストレージが使えない環境でもゲーム進行は止めない（セーブのみ諦める）
    }
  }

  function readSavedState() {
    var raw = null;
    try {
      raw = window.localStorage.getItem(SAVE_KEY);
    } catch (err) {
      // ストレージ参照不可（プライベートモード等）はセーブ無しとして扱う
      return null;
    }
    if (raw === null || raw === undefined || raw === "") return null;
    var res = null;
    try {
      res = engine.deserializeState(data, raw);
    } catch (err) {
      // 破損セーブは deserializeState が ok:false を返す契約だが、防御的に無視する
      return null;
    }
    if (!res || !res.ok || !res.state) return null;
    return res.state;
  }

  function resetTracking() {
    lastLocations = null;
    tickerEntries = [];
    lastAnimatedLogKey = null;
  }

  function updateTitleScreen() {
    savedState = readSavedState();
    var hasSave = !!savedState;
    if (hasSave) {
      try {
        engine.getEndingInfo(data, savedState);
        engine.dayLabel(data, savedState);
        engine.slotLabel(data, savedState);
      } catch (err) {
        savedState = null;
        hasSave = false;
      }
    }
    if (dom.btnContinue) dom.btnContinue.disabled = !hasSave;
    if (!dom.titleSaveInfo) return;
    if (!hasSave) {
      dom.titleSaveInfo.textContent = "セーブデータはありません。";
      return;
    }
    var info = engine.getEndingInfo(data, savedState);
    if (info && info.ended) {
      dom.titleSaveInfo.textContent = "セーブデータあり: クリア済み（エンディング）";
      return;
    }
    var timeLabel = engine.dayLabel(data, savedState) + " " + engine.slotLabel(data, savedState);
    var place = (savedState.locations && savedState.locations[savedState.playerId]) || "";
    dom.titleSaveInfo.textContent = "セーブデータあり: " + timeLabel + (place ? "／現在地: " + place : "");
  }

  /* ---------- Flow control ---------- */

  function startNewGame() {
    if (!engine) return;
    cancelMinigameLoop();
    minigame = null;
    if (dom.minigameOverlay) dom.minigameOverlay.hidden = true;
    dialogue = null;
    if (dom.dialogueOverlay) dom.dialogueOverlay.hidden = true;
    clear(dom.dialogueLines);

    state = engine.createNewGame(data, 1);
    resetTracking();
    placePickerOpen = false;
    saveState();
    showScreen("main");
    renderAll();
    runPump();
  }

  function continueGame() {
    var restored = readSavedState();
    if (!restored) {
      updateTitleScreen();
      return;
    }
    cancelMinigameLoop();
    minigame = null;
    if (dom.minigameOverlay) dom.minigameOverlay.hidden = true;
    dialogue = null;
    if (dom.dialogueOverlay) dom.dialogueOverlay.hidden = true;
    clear(dom.dialogueLines);

    savedState = restored;
    state = restored;
    resetTracking();
    placePickerOpen = false;
    showScreen("main");
    renderAll();
    var info = engine.getEndingInfo(data, state);
    if (info && info.ended) {
      showEnding();
      return;
    }
    runPump();
  }

  function returnToTitle() {
    cancelMinigameLoop();
    minigame = null;
    if (dom.minigameOverlay) dom.minigameOverlay.hidden = true;
    dialogue = null;
    if (dom.dialogueOverlay) dom.dialogueOverlay.hidden = true;
    clear(dom.dialogueLines);
    state = null;
    resetTracking();
    updateTitleScreen();
    showScreen("title");
  }

  function showEnding() {
    if (!state) return;
    var info = engine.getEndingInfo(data, state);
    if (!info || !info.ended) {
      showScreen("main");
      renderAll();
      return;
    }
    saveState();
    renderEnding(info);
    showScreen("ending");
  }

  function runPump() {
    if (!state || pumping || dialogue || minigame) return;
    pumping = true;
    try {
      if (engine.getEndingInfo(data, state).ended) {
        saveState();
        showEnding();
        return;
      }
      var res = engine.pumpStory(data, state);
      if (res && res.state) state = res.state;
      if (res && res.event) {
        saveState();
        showScreen("main");
        renderAll();
        var opened = openDialogue(buildDialogueSpec(res.event), function () {
          pumping = false;
          runPump();
        });
        if (!opened) renderAll();
        return;
      }
      saveState();
      showScreen("main");
      renderAll();
      if (engine.getEndingInfo(data, state).ended) {
        showEnding();
      }
    } finally {
      pumping = false;
    }
  }

  function handleAction(action) {
    if (!state || dialogue || minigame) return;
    var res;
    try {
      res = engine.performAction(data, state, action);
    } catch (err) {
      showActionError("行動の実行でエラーが発生しました: " + (err && err.message ? err.message : err));
      return;
    }
    if (!res || !res.ok) {
      showActionError(res && res.error ? res.error : "その行動は実行できません。");
      return;
    }
    state = res.state;
    placePickerOpen = false;
    saveState();
    renderAll();
    if (res.event) {
      openDialogue(buildDialogueSpec(res.event), function () { runPump(); });
    } else {
      runPump();
    }
  }

  function showActionError(message) {
    var errEl = document.getElementById("action-error");
    if (!errEl) return;
    errEl.hidden = false;
    errEl.textContent = message || "行動できませんでした。";
  }

  /* ---------- Rendering ---------- */

  function playerPlace() {
    if (!state) return "";
    var locs = state.locations || {};
    return locs[state.playerId] || locs.player || "";
  }

  function npcIds() {
    var out = [];
    var playerId = state ? state.playerId : "player";
    characterList.forEach(function (ch) {
      if (!ch || !ch.id) return;
      if (ch.id === playerId || ch.isPlayer) return;
      out.push(ch.id);
    });
    return out;
  }

  function goalText() {
    var info = engine.getEndingInfo(data, state);
    if (info && info.ended) return "エンディング";
    if (engine.needsFinalBattle(state)) return "日本一決定戦へ出場";
    if (state.finalDone) return "エンディングへ";
    return "日本一決定戦まで";
  }

  function renderHeader() {
    var place = playerPlace();
    document.body.dataset.place = place;
    dom.hdrDay.textContent = engine.dayLabel(data, state);
    dom.hdrSlot.textContent = engine.slotLabel(data, state);
    dom.hdrPlace.textContent = place;
    dom.hdrGoal.textContent = goalText();
  }

  function buildRelationRow(playerId, otherId, axis) {
    var forward = engine.getRelationship(state, playerId, otherId, axis.key);
    var backward = engine.getRelationship(state, otherId, playerId, axis.key);
    var labelText = axis.label || axis.key;
    var row = make("div", "rel-row");
    var desc = charName(playerId) + " → " + charName(otherId) + ": " + labelText + " " + forward +
      " ／ " + charName(otherId) + " → " + charName(playerId) + ": " + labelText + " " + backward;
    row.title = desc;
    row.setAttribute("role", "img");
    row.setAttribute("aria-label", desc);

    row.appendChild(make("span", "rel-axis", labelText));

    var bars = make("div", "rel-bars");
    bars.setAttribute("aria-hidden", "true");
    var forwardBar = make("div", "rel-bar rel-bar-forward");
    var forwardFill = make("span", "rel-fill");
    forwardFill.style.width = clampPercent(forward) + "%";
    forwardBar.appendChild(forwardFill);
    var backBar = make("div", "rel-bar rel-bar-back");
    var backFill = make("span", "rel-fill");
    backFill.style.width = clampPercent(backward) + "%";
    backBar.appendChild(backFill);
    bars.appendChild(forwardBar);
    bars.appendChild(backBar);
    row.appendChild(bars);

    var nums = make("span", "rel-nums");
    nums.setAttribute("aria-hidden", "true");
    nums.appendChild(make("span", "rel-num rel-num-forward", String(forward)));
    nums.appendChild(make("span", "rel-num-sep", "/"));
    nums.appendChild(make("span", "rel-num rel-num-back", String(backward)));
    row.appendChild(nums);
    return row;
  }

  function renderCharacterStage() {
    var playerId = state.playerId;
    var place = playerPlace();
    var axes = Array.isArray(data.axes) ? data.axes : [];
    clear(dom.characterStage);
    npcIds().forEach(function (id, index) {
      var ch = characterById[id] || {};
      var loc = (state.locations && state.locations[id]) || "";
      var here = loc === place;
      var mood = engine.moodOf(state, id);
      var card = make("article", "char-card" + (here ? " is-here" : ""));
      card.setAttribute("data-char-id", id);
      card.setAttribute("data-here", here ? "true" : "false");
      card.setAttribute("aria-label",
        (ch.name || id) + "（" + (ch.role || "") + "）現在地 " + loc + (here ? "、同席" : "") + "、状態 " + mood);

      var head = make("div", "char-head");
      var vis = visualFor(id, index);
      var avatar = make("div", "char-avatar", vis.emoji);
      avatar.style.setProperty("--avatar-color", vis.color);
      avatar.setAttribute("aria-hidden", "true");
      head.appendChild(avatar);
      var who = make("div", "char-who");
      who.appendChild(make("h3", "char-name", ch.name || id));
      who.appendChild(make("p", "char-role", ch.role || ""));
      head.appendChild(who);
      card.appendChild(head);

      var badges = make("div", "char-badges");
      badges.appendChild(make("span", "badge badge-place", "📍 " + loc));
      var moodClass = mood === "上機嫌" ? "mood-good" : (mood === "不機嫌" ? "mood-bad" : "mood-calm");
      badges.appendChild(make("span", "badge badge-mood " + moodClass, mood));
      if (here) badges.appendChild(make("span", "badge badge-here", "同席"));
      card.appendChild(badges);

      var rels = make("div", "char-relations");
      axes.forEach(function (axis) {
        rels.appendChild(buildRelationRow(playerId, id, axis));
      });
      card.appendChild(rels);
      dom.characterStage.appendChild(card);
    });
  }

  function renderStatus() {
    clear(dom.statusPanel);
    var stats = state.stats || {};
    var rows = [
      { key: "skill", label: "実力", value: stats.skill, max: RULES.STAT_MAX, display: String(stats.skill) + " / " + RULES.STAT_MAX },
      { key: "stamina", label: "体力", value: stats.stamina, max: RULES.STAT_MAX, display: String(stats.stamina) + " / " + RULES.STAT_MAX },
      { key: "funds", label: "資金", value: stats.funds, max: 12000, display: formatMoney(stats.funds) },
      { key: "gearLv", label: "機体Lv", value: stats.gearLv, max: RULES.GEAR_MAX, display: "Lv " + stats.gearLv + " / " + RULES.GEAR_MAX }
    ];
    rows.forEach(function (r) {
      var card = make("div", "stat-card stat-" + r.key);
      card.setAttribute("data-stat", r.key);
      if (r.key === "stamina" && Number(r.value) < RULES.PRACTICE_LOW_STAMINA) card.classList.add("is-low");

      var top = make("div", "stat-top");
      top.appendChild(make("span", "stat-label", r.label));
      var valueEl = make("span", "stat-value", r.display);
      valueEl.id = "stat-" + r.key + "-value";
      top.appendChild(valueEl);
      card.appendChild(top);

      var bar = make("div", "stat-bar");
      bar.setAttribute("aria-hidden", "true");
      var fill = make("span", "stat-fill");
      fill.id = "stat-" + r.key + "-fill";
      fill.style.width = clampPercent((Number(r.value) || 0) / r.max * 100) + "%";
      if (r.key === "gearLv") fill.classList.add("stat-fill-gear");
      if (r.key === "funds") fill.classList.add("stat-fill-funds");
      bar.appendChild(fill);
      card.appendChild(bar);
      dom.statusPanel.appendChild(card);
    });
  }

  function buildActionButton(kind, label, hint, disabled, reason) {
    var btn = make("button", "btn action-btn action-" + kind);
    btn.type = "button";
    btn.id = "action-" + kind;
    btn.setAttribute("data-action", kind);
    btn.appendChild(make("span", "action-name", label));
    btn.appendChild(make("span", "action-hint", hint));
    if (reason) btn.appendChild(make("span", "action-reason", reason));
    if (disabled) {
      btn.disabled = true;
      btn.setAttribute("aria-disabled", "true");
      btn.classList.add("is-disabled");
    }
    return btn;
  }

  function buildPlacePicker() {
    var wrap = make("div", "place-picker");
    wrap.id = "place-picker";
    if (!placePickerOpen) wrap.hidden = true;
    wrap.appendChild(make("p", "place-picker-lead", "交流する場所を選ぶ（移動して、同じ場所にいる仲間と話します）"));

    var list = make("div", "place-list");
    var places = Array.isArray(data.places) ? data.places : [];
    var current = playerPlace();
    var ns = npcIds();
    places.forEach(function (place, index) {
      var btn = make("button", "btn place-btn" + (place === current ? " is-current" : ""));
      btn.type = "button";
      btn.id = "place-" + index;
      btn.setAttribute("data-place", place);
      btn.appendChild(make("span", "place-name", place));
      if (place === current) btn.appendChild(make("span", "place-current", "現在地"));
      var occupants = [];
      ns.forEach(function (id) {
        if (state.locations && state.locations[id] === place) occupants.push(charName(id));
      });
      var occText = occupants.length > 0 ? "同席: " + occupants.join("、") : "同席: 誰もいない";
      btn.appendChild(make("span", "place-occupants", occText));
      btn.setAttribute("aria-label", place + " へ移動して交流。" + occText);
      list.appendChild(btn);
    });
    wrap.appendChild(list);
    return wrap;
  }

  function buildFinalCta() {
    var wrap = make("div", "final-cta");
    wrap.id = "final-cta";

    var cutin = make("div", "final-cutin");
    cutin.setAttribute("aria-hidden", "true");
    cutin.appendChild(make("span", "final-cutin-badge", "FINAL"));
    cutin.appendChild(make("span", "final-cutin-text", "日本一決定戦 開幕"));
    wrap.appendChild(cutin);

    wrap.appendChild(make("h3", "final-title", "日本一決定戦"));

    var opp = make("p", "final-opponent");
    opp.appendChild(document.createTextNode("決勝の相手: "));
    opp.appendChild(make("strong", "final-opponent-name", "前年度王者"));
    wrap.appendChild(opp);

    wrap.appendChild(make("p", "final-note", "3回のタイミング勝負。実力・機体Lv・仲間との絆、そして体力が勝敗を決める。"));
    var btn = make("button", "btn btn-final btn-large", "日本一決定戦へ");
    btn.type = "button";
    btn.id = "btn-final";
    wrap.appendChild(btn);
    return wrap;
  }

  function renderActionPanel() {
    clear(dom.actionPanel);
    var finalMode = engine.needsFinalBattle(state);
    dom.actionPanel.setAttribute("data-mode", finalMode ? "final" : "daily");
    if (finalMode) {
      dom.actionPanel.appendChild(buildFinalCta());
      return;
    }
    dom.actionPanel.appendChild(make("p", "action-lead", "行動を選ぶ"));
    var err = make("p", "action-error", "");
    err.id = "action-error";
    err.setAttribute("role", "alert");
    err.hidden = true;
    dom.actionPanel.appendChild(err);

    var stats = state.stats || {};
    var grid = make("div", "action-grid");
    var practiceDelta =
      stats.stamina < RULES.PRACTICE_LOW_STAMINA ? RULES.PRACTICE_GAIN_LOW : RULES.PRACTICE_GAIN;
    grid.appendChild(buildActionButton(
      "practice", "練習", "実力 +" + practiceDelta + " ／ 体力 -" + RULES.PRACTICE_STAMINA_COST, false, ""));
    grid.appendChild(buildActionButton(
      "work", "バイト", "タイミング勝負で資金獲得 ／ 体力 -" + RULES.WORK_STAMINA_COST, false, ""));
    grid.appendChild(buildActionButton(
      "rest", "休む", "体力 +" + RULES.REST_GAIN + "（最大" + RULES.STAT_MAX + "）", false, ""));

    var gearDisabled = false;
    var gearReason = "";
    if (stats.gearLv >= RULES.GEAR_MAX) {
      gearDisabled = true;
      gearReason = "機体Lvが最大（Lv" + RULES.GEAR_MAX + "）";
    } else if (stats.funds < RULES.GEAR_COST) {
      gearDisabled = true;
      gearReason = "資金不足（あと " + formatMoney(RULES.GEAR_COST - stats.funds) + "）";
    }
    grid.appendChild(buildActionButton(
      "gear", "整備", "資金 -" + formatMoney(RULES.GEAR_COST) + " で機体Lv +1", gearDisabled, gearReason));
    grid.appendChild(buildActionButton("talk", "交流", "行き先を選んで仲間と話す", false, ""));

    var talkBtn = grid.querySelector("#action-talk");
    if (talkBtn) {
      talkBtn.setAttribute("aria-expanded", placePickerOpen ? "true" : "false");
      talkBtn.setAttribute("aria-controls", "place-picker");
    }
    dom.actionPanel.appendChild(grid);
    dom.actionPanel.appendChild(buildPlacePicker());
  }

  function formatTickTime(tick) {
    var slots = (Array.isArray(data.slots) && data.slots.length) ? data.slots : ["午前"];
    var t = Math.max(0, Math.floor(Number(tick) || 0));
    return (Math.floor(t / slots.length) + 1) + "日目 " + slots[t % slots.length];
  }

  function logTypeLabel(type) {
    return LOG_TYPE_LABELS[type] || type || "出来事";
  }

  function renderTimeline() {
    clear(dom.timeline);
    var log = Array.isArray(state.log) ? state.log : [];
    if (log.length === 0) {
      dom.timeline.appendChild(make("p", "timeline-empty", "まだ出来事はありません。行動を選ぶと物語が動き出します。"));
      lastAnimatedLogKey = null;
      return;
    }
    var recent = log.slice(-MAX_LOG_ITEMS);
    var last = recent[recent.length - 1];
    var latestKey = last ? (last.tick + "|" + last.type + "|" + last.text) : "";
    var animate = latestKey !== lastAnimatedLogKey;

    recent.forEach(function (entry, idx) {
      var item = make("div", "log-item log-" + (entry.type || "action"));
      item.appendChild(make("span", "log-time", formatTickTime(entry.tick)));
      item.appendChild(make("span", "log-type", logTypeLabel(entry.type)));
      item.appendChild(make("span", "log-text", entry.text || ""));
      if (animate && idx === recent.length - 1) item.classList.add("is-new");
      dom.timeline.appendChild(item);
    });
    lastAnimatedLogKey = latestKey;
    dom.timeline.scrollTop = dom.timeline.scrollHeight;
  }

  function renderRelationChanges() {
    clear(dom.relationChanges);
    var effects = Array.isArray(state.lastEffects) ? state.lastEffects : [];
    var items = describeEffects(effects);
    if (items.length === 0) {
      dom.relationChanges.appendChild(make("p", "muted", "関係値の変化はまだありません。"));
      return;
    }
    items.slice(-8).forEach(function (it) {
      var chip = make("span", "effect-chip " + (it.tone === "up" ? "is-up" : "is-down"), it.text);
      dom.relationChanges.appendChild(chip);
    });
  }

  function pushTickerEntry(tick, text) {
    tickerEntries.push({ tick: tick, text: text });
    while (tickerEntries.length > MAX_TICKER_ITEMS) tickerEntries.shift();
  }

  function snapshotLocations(ids, locs) {
    var snap = {};
    ids.forEach(function (id) { snap[id] = locs[id] || ""; });
    return snap;
  }

  function updateNpcTicker() {
    var locs = state.locations || {};
    var ids = npcIds();
    if (lastLocations === null) {
      ids.forEach(function (id) {
        pushTickerEntry(state.tick, charName(id) + " は " + (locs[id] || "？") + " にいる");
      });
      lastLocations = snapshotLocations(ids, locs);
    } else {
      var changed = false;
      ids.forEach(function (id) {
        var loc = locs[id] || "";
        var prev = lastLocations[id];
        if (prev !== loc) {
          pushTickerEntry(state.tick, charName(id) + " が " + (prev || "？") + " → " + loc + " へ移動");
          changed = true;
        }
      });
      if (changed) lastLocations = snapshotLocations(ids, locs);
    }
    clear(dom.npcTicker);
    if (tickerEntries.length === 0) {
      dom.npcTicker.appendChild(make("p", "muted", "まだ動きはありません。"));
      return;
    }
    tickerEntries.forEach(function (entry) {
      var row = make("div", "ticker-item");
      row.appendChild(make("span", "ticker-time", "[" + formatTickTime(entry.tick) + "]"));
      row.appendChild(make("span", "ticker-text", entry.text));
      dom.npcTicker.appendChild(row);
    });
  }

  function renderAll() {
    if (!state) return;
    renderHeader();
    renderCharacterStage();
    renderStatus();
    renderActionPanel();
    renderTimeline();
    renderRelationChanges();
    updateNpcTicker();
  }

  function renderEnding(info) {
    var isClear = !!info.clear;
    if (dom.endingCard) {
      dom.endingCard.classList.toggle("is-clear", isClear);
      dom.endingCard.classList.toggle("is-ending", !isClear);
    }
    dom.endingHeadline.textContent = isClear ? "CLEAR" : "ENDING";
    dom.endingRank.textContent = info.rank || (isClear ? "日本一の新人" : "あと一歩");
    dom.endingTagline.textContent = info.tagline || "";

    clear(dom.endingStats);
    var stats = state.stats || {};
    var defs = [
      { label: "実力", value: String(stats.skill) + " / " + RULES.STAT_MAX },
      { label: "体力", value: String(stats.stamina) + " / " + RULES.STAT_MAX },
      { label: "資金", value: formatMoney(stats.funds) },
      { label: "機体Lv", value: "Lv " + stats.gearLv + " / " + RULES.GEAR_MAX },
      { label: "到達", value: engine.dayLabel(data, state) }
    ];
    defs.forEach(function (d) {
      var card = make("div", "ending-stat");
      card.appendChild(make("span", "ending-stat-label", d.label));
      card.appendChild(make("span", "ending-stat-value", d.value));
      dom.endingStats.appendChild(card);
    });

    clear(dom.endingRelations);
    var axes = Array.isArray(data.axes) ? data.axes : [];
    npcIds().forEach(function (id, index) {
      var ch = characterById[id] || {};
      var card = make("div", "ending-rel-card");
      card.setAttribute("data-char-id", id);
      var head = make("div", "ending-rel-head");
      var vis = visualFor(id, index);
      var av = make("div", "char-avatar", vis.emoji);
      av.style.setProperty("--avatar-color", vis.color);
      av.setAttribute("aria-hidden", "true");
      head.appendChild(av);
      var who = make("div", "ending-rel-who");
      who.appendChild(make("span", "ending-rel-name", ch.name || id));
      who.appendChild(make("span", "ending-rel-role", " ／ " + (ch.role || "")));
      head.appendChild(who);
      card.appendChild(head);
      axes.forEach(function (axis) {
        card.appendChild(buildRelationRow(state.playerId, id, axis));
      });
      dom.endingRelations.appendChild(card);
    });
  }

  /* ---------- Dialogue overlay ---------- */

  function dialogTitleForType(type) {
    if (type === "story") return "ストーリー";
    if (type === "fieldTalk") return "フィールド会話";
    if (type === "finalBattle") return "日本一決定戦";
    if (type === "action") return "行動";
    return "出来事";
  }

  function buildDialogueSpec(ev) {
    var e = ev || {};
    var lines = Array.isArray(e.lines) ? e.lines : [];
    var extras = [];
    if (e.type === "finalBattle" && e.result) {
      var r = e.result;
      if (typeof r.power === "number") {
        extras.push({ text: "パワー " + r.power + " ／ 基準 " + r.threshold, tone: "info" });
      }
      extras.push({ text: "結果: " + (r.won ? "勝利" : "敗北"), tone: r.won ? "up" : "down" });
      if (typeof r.avgTiming === "number") extras.push({ text: "タイミング平均 " + formatNumber(r.avgTiming), tone: "info" });
      if (typeof r.avgBond === "number") extras.push({ text: "絆平均 " + formatNumber(r.avgBond), tone: "info" });
    }
    return {
      title: e.title || dialogTitleForType(e.type),
      place: e.place || "",
      lines: lines,
      effects: describeEffects(e.effects),
      stats: describeStats(e.statChanges),
      extras: extras
    };
  }

  function renderDialogueEffects(spec) {
    clear(dom.dialogueEffects);
    var groups = [];
    function addGroup(label, items, cls) {
      if (!items || items.length === 0) return;
      var group = make("div", "effect-group " + cls);
      group.appendChild(make("span", "effect-group-label", label));
      var chips = make("div", "effect-chips");
      items.forEach(function (it) {
        var text = typeof it === "string" ? it : it.text;
        var tone = typeof it === "string" ? "info" : (it.tone || "info");
        chips.appendChild(make("span", "effect-chip tone-" + tone, text));
      });
      group.appendChild(chips);
      groups.push(group);
    }
    addGroup("関係値の変化", spec.effects, "effect-group-rel");
    addGroup("ステータス変化", spec.stats, "effect-group-stat");
    addGroup("結果", spec.extras, "effect-group-result");
    if (groups.length === 0) {
      dom.dialogueEffects.hidden = true;
      return;
    }
    groups.forEach(function (g) { dom.dialogueEffects.appendChild(g); });
    dom.dialogueEffects.hidden = false;
  }

  function buildDialogueLineEl(line) {
    var speaker = line.speaker || "narrator";
    if (speaker === "narrator") {
      var narr = make("div", "line line-narrator");
      narr.setAttribute("data-speaker", "narrator");
      narr.appendChild(make("p", "line-text", line.text || ""));
      return narr;
    }
    var ch = characterById[speaker] || null;
    var isPlayer = (state && speaker === state.playerId) || !!(ch && ch.isPlayer);
    var el = make("div", "line " + (isPlayer ? "line-player" : "line-npc") + (line.inner ? " is-inner" : ""));
    el.setAttribute("data-speaker", speaker);

    var avatar = make("div", "line-avatar", avatarFor(speaker));
    avatar.style.setProperty("--avatar-color", colorFor(speaker));
    avatar.setAttribute("aria-hidden", "true");
    el.appendChild(avatar);

    var bubble = make("div", "bubble");
    var nameRow = make("div", "line-speaker-row");
    nameRow.appendChild(make("span", "line-speaker", ch ? ch.name : speaker));
    if (line.inner) nameRow.appendChild(make("span", "inner-tag", "心の声"));
    bubble.appendChild(nameRow);
    bubble.appendChild(make("p", "line-text", line.text || ""));
    el.appendChild(bubble);
    return el;
  }

  function updateDialogueButton() {
    if (!dialogue) return;
    var more = dialogue.shown < dialogue.lines.length;
    dom.dialogueNext.textContent = more ? "次へ" : "閉じる";
    dom.dialogueNext.setAttribute("data-action", more ? "next" : "close");
    dom.dialogueNext.classList.toggle("is-close", !more);
  }

  function appendDialogueLine() {
    if (!dialogue) return;
    if (dialogue.shown >= dialogue.lines.length) return;
    var line = dialogue.lines[dialogue.shown] || {};
    dialogue.shown += 1;
    dom.dialogueLines.appendChild(buildDialogueLineEl(line));
    dom.dialogueProgress.textContent = dialogue.shown + " / " + dialogue.lines.length;
    updateDialogueButton();
    dom.dialogueLines.scrollTop = dom.dialogueLines.scrollHeight;
  }

  function openDialogue(spec, onClose) {
    if (dialogue || minigame) return false;
    var s = spec || {};
    var lines = Array.isArray(s.lines) ? s.lines.slice() : [];
    dialogue = {
      lines: lines,
      shown: 0,
      done: false,
      onClose: typeof onClose === "function" ? onClose : null
    };
    dom.dialogueTitle.textContent = s.title || "出来事";
    dom.dialoguePlace.textContent = s.place ? "場所: " + s.place : "";
    clear(dom.dialogueLines);
    renderDialogueEffects(s);
    dom.dialogueProgress.textContent = "0 / " + lines.length;
    dom.dialogueNext.disabled = false;
    dom.dialogueLines.scrollTop = 0;
    dom.dialogueOverlay.hidden = false;

    if (lines.length > 0) {
      appendDialogueLine();
    } else {
      updateDialogueButton();
    }
    safeFocus(dom.dialogueNext);
    return true;
  }

  function advanceDialogue() {
    if (!dialogue || dialogue.done) return;
    if (dialogue.shown < dialogue.lines.length) {
      appendDialogueLine();
      return;
    }
    closeDialogue();
  }

  function closeDialogue() {
    if (!dialogue || dialogue.done) return;
    dialogue.done = true;
    var cb = dialogue.onClose;
    dialogue = null;
    dom.dialogueOverlay.hidden = true;
    clear(dom.dialogueLines);
    clear(dom.dialogueEffects);
    dom.dialogueEffects.hidden = true;
    if (cb) cb();
  }

  /* ---------- Timing minigame (バイト / 決勝 共通) ---------- */

  function nowMs() {
    if (window.performance && typeof window.performance.now === "function") return window.performance.now();
    return Date.now();
  }

  function cancelMinigameLoop() {
    if (!minigame) return;
    minigame.running = false;
    if (minigame.rafId !== null && minigame.rafId !== undefined) {
      window.cancelAnimationFrame(minigame.rafId);
      minigame.rafId = null;
    }
  }

  function startMinigameLoop() {
    var sess = minigame;
    if (!sess || sess.done) return;
    sess.running = true;
    sess.startTime = nowMs();
    sess.pos = 50;
    dom.minigameMarker.style.left = "50%";
    function frame(ts) {
      if (minigame !== sess || !sess.running || sess.done) return;
      var t = typeof ts === "number" ? ts : nowMs();
      var elapsed = Math.max(0, t - sess.startTime);
      var phase = ((elapsed / MINIGAME_PERIOD_MS) + MINIGAME_PHASE_OFFSET) % 1;
      var pos = phase < 0.5 ? phase * 200 : (1 - phase) * 200;
      if (pos < 0) pos = 0;
      if (pos > 100) pos = 100;
      sess.pos = pos;
      dom.minigameMarker.style.left = pos.toFixed(2) + "%";
      sess.rafId = window.requestAnimationFrame(frame);
    }
    sess.rafId = window.requestAnimationFrame(frame);
  }

  function updateFinalMinigameStatus() {
    if (!minigame || !state) return;
    clear(dom.minigameStatus);
    var stats = state.stats || {};
    var chips = [
      "実力 " + stats.skill,
      "体力 " + stats.stamina,
      "機体Lv " + stats.gearLv,
      "相手: 前年度王者"
    ];
    var remaining = FINAL_ROUNDS - minigame.scores.length;
    var filler = [];
    for (var i = 0; i < remaining; i++) filler.push(50);
    var previewScores = minigame.scores.concat(filler);
    var preview = null;
    try {
      preview = engine.finalBattleResult(data, state, previewScores);
    } catch (err) {
      preview = null;
    }
    if (preview && typeof preview.power === "number") {
      chips.push("予想パワー " + preview.power + "（基準 " + preview.threshold + "）");
      if (typeof preview.avgBond === "number") chips.push("絆平均 " + formatNumber(preview.avgBond));
    }
    chips.forEach(function (text) {
      dom.minigameStatus.appendChild(make("span", "mg-chip", text));
    });
    var note = minigame.scores.length > 0
      ? "取得済み: " + minigame.scores.join(" / ") + "（残りは精度50で仮計算）"
      : "未計測ラウンドは精度50で仮計算";
    dom.minigameStatus.appendChild(make("span", "mg-chip mg-chip-note", note));
  }

  function startMinigameSession(mode, view) {
    minigame = {
      mode: mode,
      scores: [],
      round: 0,
      running: false,
      rafId: null,
      startTime: 0,
      pos: 50,
      done: false
    };
    dom.minigameOverlay.hidden = false;
    dom.minigameOverlay.setAttribute("data-mode", mode);
    dom.minigameOverlay.setAttribute("data-round", "1");
    dom.minigameTitle.textContent = view.title;
    dom.minigameDesc.textContent = view.desc;
    dom.minigameRound.textContent = view.roundText;
    dom.minigameResult.textContent = "";
    dom.minigameStop.disabled = false;
    dom.minigameStop.textContent = "ストップ";
    dom.minigameMarker.style.left = "50%";
    clear(dom.minigameStatus);
    if (mode === "final") {
      updateFinalMinigameStatus();
    } else {
      dom.minigameStatus.appendChild(make("span", "mg-chip", view.status));
    }
    startMinigameLoop();
    safeFocus(dom.minigameStop);
  }

  function openWorkMinigame() {
    if (!state || dialogue || minigame) return;
    startMinigameSession("work", {
      title: "バイト — タイミング勝負",
      desc: "ゲージが中央に近い瞬間に「ストップ」！ 精度が高いほど報酬が増えます。",
      roundText: "1回勝負",
      status: "報酬: " + formatMoney(RULES.WORK_BASE) + "〜" +
        formatMoney(RULES.WORK_BASE + RULES.WORK_PER_PRECISION * 100) +
        " ／ 体力 -" + RULES.WORK_STAMINA_COST
    });
  }

  function startFinalMinigame() {
    if (!state || dialogue || minigame) return;
    startMinigameSession("final", {
      title: "日本一決定戦",
      desc: "3回のタイミング勝負。ゲージが中央に近いほど高精度。合計スコアが決勝パワーに乗る。",
      roundText: "ラウンド 1 / " + FINAL_ROUNDS,
      status: ""
    });
  }

  function closeMinigame() {
    if (minigame) {
      minigame.running = false;
      if (minigame.rafId !== null && minigame.rafId !== undefined) {
        window.cancelAnimationFrame(minigame.rafId);
        minigame.rafId = null;
      }
    }
    minigame = null;
    if (dom.minigameOverlay) {
      dom.minigameOverlay.hidden = true;
      dom.minigameOverlay.setAttribute("data-mode", "");
      dom.minigameOverlay.setAttribute("data-round", "");
    }
    if (dom.minigameResult) dom.minigameResult.textContent = "";
  }

  function stopMinigame() {
    var sess = minigame;
    if (!sess || !sess.running || sess.done) return;
    cancelMinigameLoop();

    var pos = sess.pos;
    var precision = Math.max(0, Math.round(100 - Math.abs(pos - 50) * 2));
    if (precision > 100) precision = 100;
    dom.minigameMarker.style.left = pos.toFixed(2) + "%";

    if (sess.mode === "work") {
      sess.done = true;
      dom.minigameStop.disabled = true;
      var gain = RULES.WORK_BASE + Math.round(precision * RULES.WORK_PER_PRECISION);
      dom.minigameResult.textContent = "精度 " + precision + "（報酬 +" + formatMoney(gain) + "）";
      closeMinigame();
      handleAction({ type: "work", precision: precision });
      return;
    }

    // 決勝: 3回合計
    sess.scores.push(precision);
    dom.minigameResult.textContent = "ラウンド " + sess.scores.length + ": 精度 " + precision;
    if (sess.scores.length >= FINAL_ROUNDS) {
      sess.done = true;
      dom.minigameStop.disabled = true;
      var scores = sess.scores.slice();
      closeMinigame();
      finishFinalBattle(scores);
      return;
    }
    sess.round = sess.scores.length;
    dom.minigameOverlay.setAttribute("data-round", String(sess.round + 1));
    dom.minigameRound.textContent = "ラウンド " + (sess.round + 1) + " / " + FINAL_ROUNDS;
    updateFinalMinigameStatus();
    startMinigameLoop();
  }

  function finishFinalBattle(scores) {
    if (!state) return;
    var applied;
    try {
      applied = engine.applyFinalBattle(data, state, scores);
    } catch (err) {
      showActionError("決勝戦の計算に失敗しました: " + (err && err.message ? err.message : err));
      return;
    }
    state = applied.state;
    saveState();
    showScreen("main");
    renderAll();
    var ev = applied.event || {
      type: "finalBattle",
      title: "日本一決定戦",
      lines: [],
      effects: [],
      place: playerPlace(),
      result: applied.result
    };
    openDialogue(buildDialogueSpec(ev), function () { runPump(); });
  }

  /* ---------- Events ---------- */

  function onActionPanelClick(e) {
    var target = e.target;
    var btn = (target && typeof target.closest === "function") ? target.closest("button") : null;
    if (!btn || !dom.actionPanel.contains(btn) || btn.disabled) return;
    if (btn.id === "btn-final") {
      startFinalMinigame();
      return;
    }
    var place = btn.getAttribute("data-place");
    if (place) {
      handleAction({ type: "talk", place: place });
      return;
    }
    var action = btn.getAttribute("data-action");
    if (action === "practice") handleAction({ type: "practice" });
    else if (action === "rest") handleAction({ type: "rest" });
    else if (action === "gear") handleAction({ type: "gear" });
    else if (action === "work") openWorkMinigame();
    else if (action === "talk") {
      placePickerOpen = !placePickerOpen;
      renderActionPanel();
    }
  }

  function onDocumentKeydown(e) {
    if (e.repeat) return;
    var key = e.key;
    var isActivate = (key === "Enter" || key === " " || key === "Spacebar");
    if (!isActivate) return;
    if (dialogue) {
      if (e.target === dom.dialogueNext) return; // ボタン自身のクリックに任せる
      e.preventDefault();
      advanceDialogue();
      return;
    }
    if (minigame) {
      if (e.target === dom.minigameStop) return; // ボタン自身のクリックに任せる
      e.preventDefault();
      stopMinigame();
    }
  }

  function bindEvents() {
    dom.btnNewGame.addEventListener("click", function () { startNewGame(); });
    dom.btnContinue.addEventListener("click", function () { continueGame(); });
    dom.btnTitle.addEventListener("click", function () { returnToTitle(); });
    dom.dialogueNext.addEventListener("click", function () { advanceDialogue(); });
    dom.minigameStop.addEventListener("click", function () { stopMinigame(); });
    dom.btnRestart.addEventListener("click", function () { startNewGame(); });
    dom.btnEndingTitle.addEventListener("click", function () { returnToTitle(); });
    dom.actionPanel.addEventListener("click", onActionPanelClick);
    document.addEventListener("keydown", onDocumentKeydown);
  }

  /* ---------- Boot ---------- */

  function showFatalError() {
    var box = document.createElement("div");
    box.id = "fatal-error";
    box.className = "fatal-error";
    box.setAttribute("role", "alert");
    box.appendChild(make("h1", "fatal-title", "読み込みエラー"));
    box.appendChild(make("p", "fatal-message",
      "ゲームデータまたはエンジンが読み込まれていません。index.html と同じフォルダの src/ にある game_data.js と engine.js を確認してください。"));
    document.body.appendChild(box);
    ["title-screen", "main-screen", "ending-screen"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = true;
    });
    document.body.dataset.screen = "error";
  }

  function init() {
    if (!data || !engine) {
      showFatalError();
      return;
    }
    cacheDom();
    if (!dom.titleScreen || !dom.mainScreen || !dom.actionPanel) {
      showFatalError();
      return;
    }
    buildCharacterIndex();
    bindEvents();
    updateTitleScreen();
    showScreen("title");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

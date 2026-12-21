(function () {
  "use strict";

  var ENGINE_KEY = "RETURN_DEADLINE_ENGINE";
  var CONTENT_KEY = "RETURN_DEADLINE_CONTENT";
  var PACKS_KEY = "RETURN_DEADLINE_GAME_PACKS";
  var GAME_LIST_KEY = "RETURN_DEADLINE_GAME_LIST";
  var SETTINGS_KEY = "return_deadline_settings_v1";
  var META_KEY = "return_deadline_meta_v1";
  var DEFAULT_GAME_ID = "return-deadline";
  var DEFAULT_LANGUAGE = "ja";
  var LANGUAGES = ["ja", "en"];
  var SAVE_SLOTS = ["auto", "1", "2", "3"];
  var MAX_SAVE_BYTES = 64 * 1024;
  var MAX_TURNS = 34;
  var LATE_CLOCK = 1724;
  var ENDING_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
  var DEFAULT_SETTINGS = {
    textSpeed: 30,
    instant: false,
    volume: 60,
    muted: false,
    dim: false,
    reducedMotion: false,
    fontSize: 100,
    highContrast: false,
    gameId: "return-deadline",
    language: "ja"
  };
  var SPEAKER_COLORS = {
    "千夏": "#8fe3c0",
    "店長": "#d8b46a",
    "みどり": "#9aa7d8",
    "回収人": "#d9544f",
    "灯": "#e8a7c8",
    "ナレーション": "#82968c"
  };

  var LOCALE = {
    ja: {
      "common.back": "戻る",
      "common.close": "閉じる",
      "title.menu": "タイトルメニュー",
      "title.newGame": "はじめから",
      "title.continue": "つづきから",
      "title.gallery": "ギャラリー",
      "title.settings": "設定",
      "title.footer": "クリック / Enter / Space で操作　・　音が出ます",
      "title.noSave": "セーブデータはありません。",
      "title.continueInfo": "つづきから: {summary}（{date}）",
      "title.collection": "エンディング回収 {seen} / {total}",
      "title.games": "ゲームを選ぶ",
      "title.language": "言語",
      "hud.clock": "時刻",
      "hud.turn": "行動",
      "hud.corrosion": "侵蝕",
      "hud.corrosionAria": "侵蝕度",
      "hud.items": "持ち物",
      "hud.settings": "設定",
      "hud.settingsAria": "設定を開く",
      "hud.none": "なし",
      "game.screen": "ゲーム画面",
      "game.textBox": "本文",
      "game.choices": "選択肢",
      "game.endNight": "夜を終える",
      "game.nothingLeft": "できることはもうない",
      "game.operateFailed": "操作できなかった",
      "game.loaded": "——記録を読み込んだ。",
      "game.parenthesized": "（{text}）",
      "toolbar.aria": "ゲーム操作",
      "toolbar.map": "地図",
      "toolbar.skip": "スキップ",
      "toolbar.auto": "オート",
      "toolbar.backlog": "ログ",
      "toolbar.save": "セーブ",
      "toolbar.title": "タイトル",
      "map.aria": "店内マップ",
      "map.title": "店内マップ",
      "map.close": "地図を閉じる",
      "map.note": "現在地から移動できる場所を選べます。移動は時間を消費しません。",
      "map.current": "現在地",
      "backlog.aria": "バックログ",
      "backlog.title": "バックログ",
      "backlog.close": "ログを閉じる",
      "backlog.empty": "まだログはありません。",
      "inventory.aria": "持ち物",
      "inventory.title": "持ち物",
      "inventory.close": "持ち物を閉じる",
      "inventory.empty": "持ち物はない。",
      "puzzle.input": "入力",
      "puzzle.panel": "パズル入力",
      "puzzle.close": "入力を閉じる",
      "puzzle.tapeCounter": "テープカウンタ {value}",
      "puzzle.targetProgress": "目標 {index} / {total}: {value}",
      "puzzle.counter": "カウンタ: {value}",
      "puzzle.target": "目標: {value}",
      "puzzle.rewindMin": "◀◀ 1分",
      "puzzle.forwardMin": "▶▶ 1分",
      "puzzle.rewind10": "◀ 10秒",
      "puzzle.forward10": "▶ 10秒",
      "puzzle.rewind1": "◀ 1秒",
      "puzzle.forward1": "▶ 1秒",
      "puzzle.checkCounter": "カウンタを確認",
      "puzzle.rewind": "◀◀ 巻き戻し",
      "puzzle.forward": "早送り ▶▶",
      "puzzle.submit": "決定",
      "puzzle.clear": "クリア",
      "puzzle.member": "会員 {member}",
      "puzzle.memberPhone": "会員 {member} / 電話 {phone}",
      "puzzle.phoneNone": "―",
      "puzzle.noCards": "台帳のカードがない。",
      "puzzle.noLedger": "照合する台帳データがない。",
      "puzzle.noFootage": "早送りできる時刻がまだない。",
      "puzzle.cameraTime": "監視カメラの時刻",
      "puzzle.forwardAt": "早送り {time}",
      "puzzle.submitAt": "この時刻で決定",
      "puzzle.rejected": "（入力を受け付けられなかった。）",
      "tape.near": "あと少し。",
      "tape.forward": "目標より手前。早送りで進める。",
      "tape.rewind": "目標より先。巻き戻しで戻す。",
      "ending.next": "次の夜へ",
      "ending.title": "タイトルへ",
      "ending.hint": "ヒント: {hint}",
      "ending.fallback": "エンディング {id}",
      "gallery.title": "エンディングギャラリー",
      "gallery.lockedAria": "未回収のエンディング {id}",
      "gallery.lockedDetail": "未回収。",
      "save.title": "セーブデータ",
      "save.modeSave": "保存先を選んでください。オートセーブは自動で上書きされます。",
      "save.modeLoad": "読み込むデータを選んでください。",
      "save.auto": "オートセーブ",
      "save.slot": "スロット {slot}",
      "save.badgeOn": "記録あり",
      "save.badgeOff": "空き",
      "save.noRecord": "まだ記録がありません。",
      "save.action": "保存",
      "save.load": "読込",
      "save.delete": "削除",
      "save.savedToast": "スロット {slot} に保存しました",
      "save.deleteConfirm": "スロット {slot} のセーブデータを削除しますか？",
      "save.deletedToast": "削除しました",
      "save.createFailed": "セーブデータを作成できませんでした",
      "save.tooLarge": "セーブデータが上限（64KB）を超えています",
      "save.storageFailed": "保存できませんでした（ブラウザの保存領域）",
      "save.noRecordToast": "記録がありません",
      "save.switchConfirm": "進行中のデータを保存できませんでした。破棄して切り替えますか？",
      "toast.moveFailed": "移動できませんでした",
      "summary.night": "第{night}夜",
      "summary.turn": "行動 {turn}",
      "summary.record": "記録",
      "settings.title": "設定",
      "settings.close": "設定を閉じる",
      "settings.language": "言語",
      "settings.textSpeed": "文字速度",
      "settings.instant": "文字を即時表示",
      "settings.volume": "音量",
      "settings.mute": "ミュート",
      "settings.fontSize": "文字サイズ",
      "settings.dim": "光量抑制（点滅・明滅を抑える）",
      "settings.reducedMotion": "動きを減らす",
      "settings.contrast": "高コントラスト",
      "settings.osMotion": "OSの設定（prefers-reduced-motion）により動きを低減しています。",
      "settings.reset": "初期化",
      "settings.done": "閉じる",
      "errors.requires": "今は必要な条件を満たしていない。",
      "errors.phase": "今の時間帯ではできない。",
      "errors.oneTime": "それはもう済ませた。",
      "errors.unknownAction": "その行動は存在しない。",
      "errors.invalidState": "状態が不正だ。",
      "errors.notConnected": "そこへは行けない。",
      "errors.unknownScene": "場所が見つからない。",
      "errors.engineApi": "エンジン API がありません: {name}",
      "errors.fallback": "それはできない。",
      "fatal.start": "ゲームを開始できませんでした: {reason}",
      "fatal.reasonFallback": "エンジンエラー",
      "fatal.noState": "エンジンが初期状態を返しませんでした（engine.js の読み込み順を確認してください）。",
      "toast.language": "言語を切り替えました"
    },
    en: {
      "common.back": "Back",
      "common.close": "Close",
      "title.menu": "Title menu",
      "title.newGame": "New game",
      "title.continue": "Continue",
      "title.gallery": "Gallery",
      "title.settings": "Settings",
      "title.footer": "Click / Enter / Space to operate · Sound on",
      "title.noSave": "No save data.",
      "title.continueInfo": "Continue: {summary} ({date})",
      "title.collection": "Endings collected {seen} / {total}",
      "title.games": "Choose a game",
      "title.language": "Language",
      "hud.clock": "Time",
      "hud.turn": "Moves",
      "hud.corrosion": "Corruption",
      "hud.corrosionAria": "Corruption level",
      "hud.items": "Items",
      "hud.settings": "Settings",
      "hud.settingsAria": "Open settings",
      "hud.none": "None",
      "game.screen": "Game screen",
      "game.textBox": "Story text",
      "game.choices": "Choices",
      "game.endNight": "End the night",
      "game.nothingLeft": "Nothing left to do",
      "game.operateFailed": "The action failed",
      "game.loaded": "— Record loaded.",
      "game.parenthesized": "({text})",
      "toolbar.aria": "Game controls",
      "toolbar.map": "Map",
      "toolbar.skip": "Skip",
      "toolbar.auto": "Auto",
      "toolbar.backlog": "Log",
      "toolbar.save": "Save",
      "toolbar.title": "Title",
      "map.aria": "Store map",
      "map.title": "Store map",
      "map.close": "Close map",
      "map.note": "Choose a connected location. Moving does not consume time.",
      "map.current": "You are here",
      "backlog.aria": "Backlog",
      "backlog.title": "Backlog",
      "backlog.close": "Close log",
      "backlog.empty": "No log yet.",
      "inventory.aria": "Items",
      "inventory.title": "Items",
      "inventory.close": "Close items",
      "inventory.empty": "You have nothing.",
      "puzzle.input": "Input",
      "puzzle.panel": "Puzzle input",
      "puzzle.close": "Close input",
      "puzzle.tapeCounter": "Tape counter {value}",
      "puzzle.targetProgress": "Target {index} / {total}: {value}",
      "puzzle.counter": "Counter: {value}",
      "puzzle.target": "Target: {value}",
      "puzzle.rewindMin": "◀◀ 1 min",
      "puzzle.forwardMin": "▶▶ 1 min",
      "puzzle.rewind10": "◀ 10 sec",
      "puzzle.forward10": "▶ 10 sec",
      "puzzle.rewind1": "◀ 1 sec",
      "puzzle.forward1": "▶ 1 sec",
      "puzzle.checkCounter": "Check counter",
      "puzzle.rewind": "◀◀ Rewind",
      "puzzle.forward": "Fast-forward ▶▶",
      "puzzle.submit": "Enter",
      "puzzle.clear": "Clear",
      "puzzle.member": "Member {member}",
      "puzzle.memberPhone": "Member {member} / Phone {phone}",
      "puzzle.phoneNone": "―",
      "puzzle.noCards": "No ledger cards.",
      "puzzle.noLedger": "No ledger data to check.",
      "puzzle.noFootage": "No timestamps to fast-forward to yet.",
      "puzzle.cameraTime": "Security camera time",
      "puzzle.forwardAt": "Fast-forward {time}",
      "puzzle.submitAt": "Enter at this time",
      "puzzle.rejected": "(The input was rejected.)",
      "tape.near": "Almost there.",
      "tape.forward": "Before the target. Fast-forward.",
      "tape.rewind": "Past the target. Rewind.",
      "ending.next": "Next night",
      "ending.title": "To title",
      "ending.hint": "Hint: {hint}",
      "ending.fallback": "Ending {id}",
      "gallery.title": "Ending gallery",
      "gallery.lockedAria": "Uncollected ending {id}",
      "gallery.lockedDetail": "Not collected.",
      "save.title": "Save data",
      "save.modeSave": "Choose a slot to save. Autosave is overwritten automatically.",
      "save.modeLoad": "Choose a record to load.",
      "save.auto": "Autosave",
      "save.slot": "Slot {slot}",
      "save.badgeOn": "Recorded",
      "save.badgeOff": "Empty",
      "save.noRecord": "No record yet.",
      "save.action": "Save",
      "save.load": "Load",
      "save.delete": "Delete",
      "save.savedToast": "Saved to slot {slot}",
      "save.deleteConfirm": "Delete the save data in slot {slot}?",
      "save.deletedToast": "Deleted",
      "save.createFailed": "Could not create the save data",
      "save.tooLarge": "The save data exceeds the 64KB limit",
      "save.storageFailed": "Could not save (browser storage)",
      "save.noRecordToast": "No record",
      "save.switchConfirm": "Could not save the current progress. Discard it and switch?",
      "toast.moveFailed": "Could not move",
      "summary.night": "Night {night}",
      "summary.turn": "Moves {turn}",
      "summary.record": "Record",
      "settings.title": "Settings",
      "settings.close": "Close settings",
      "settings.language": "Language",
      "settings.textSpeed": "Text speed",
      "settings.instant": "Show text instantly",
      "settings.volume": "Volume",
      "settings.mute": "Mute",
      "settings.fontSize": "Text size",
      "settings.dim": "Dim lights (reduce flicker)",
      "settings.reducedMotion": "Reduce motion",
      "settings.contrast": "High contrast",
      "settings.osMotion": "Motion is reduced by your OS setting (prefers-reduced-motion).",
      "settings.reset": "Reset",
      "settings.done": "Close",
      "errors.requires": "Requirements are not met yet.",
      "errors.phase": "Not possible at this time.",
      "errors.oneTime": "Already done.",
      "errors.unknownAction": "That action does not exist.",
      "errors.invalidState": "Invalid state.",
      "errors.notConnected": "You cannot go there.",
      "errors.unknownScene": "Location not found.",
      "errors.engineApi": "Engine API is missing: {name}",
      "errors.fallback": "That cannot be done.",
      "fatal.start": "Could not start the game: {reason}",
      "fatal.reasonFallback": "engine error",
      "fatal.noState": "The engine did not return an initial state (check the script order for engine.js).",
      "toast.language": "Language changed"
    }
  };

  function t(key, vars) {
    var table = LOCALE[settings.language] || LOCALE.ja;
    var value = table[key];
    if (value == null) value = LOCALE.ja[key];
    if (value == null) return safeText(key);
    return safeText(value).replace(/\{(\w+)\}/g, function (match, name) {
      return vars && vars[name] != null ? safeText(vars[name]) : match;
    });
  }

  function gameList() {
    var list = window[GAME_LIST_KEY];
    if (list && typeof list === "object" && typeof list.length === "number" && list.length) {
      return Array.prototype.slice.call(list);
    }
    return [{
      id: DEFAULT_GAME_ID,
      order: 1,
      title: { ja: "返却期限", en: "Return Deadline" },
      tagline: { ja: "", en: "" },
      theme: { accent: "#8fe3c0" }
    }];
  }

  function gameEntry(id) {
    var list = gameList();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function currentGame() {
    return gameEntry(settings.gameId) || gameList()[0];
  }

  function currentLanguage() {
    return settings.language === "en" ? "en" : "ja";
  }

  function localized(value) {
    if (value && typeof value === "object") {
      var lang = currentLanguage();
      if (value[lang] != null) return safeText(value[lang]);
      if (value.ja != null) return safeText(value.ja);
      return safeText(value.en);
    }
    return safeText(value);
  }

  function themeAccent() {
    var game = currentGame();
    return game && game.theme && game.theme.accent ? game.theme.accent : "#8fe3c0";
  }

  var SCENES = {
    parking: { name: "駐車場", links: ["entrance"] },
    entrance: { name: "玄関・返却ポスト", links: ["parking", "sales"] },
    sales: { name: "売り場", links: ["entrance", "register", "booth", "toilet"] },
    register: { name: "レジ", links: ["sales", "backroom"] },
    booth: { name: "視聴ブース", links: ["sales"] },
    backroom: { name: "バックヤード", links: ["register", "basement", "managerRoom"] },
    toilet: { name: "トイレ", links: ["sales"] },
    basement: { name: "地下保管庫", links: ["backroom"] },
    managerRoom: { name: "店長室", links: ["backroom"] },
    incinerator: { name: "焼却炉", links: ["parking"] }
  };

  var app = null;
  var state = null;
  var meta = defaultMeta();
  var settings = loadSettings();
  var uiLog = [];
  var textQueue = [];
  var afterSequence = null;
  var waitingAdvance = false;
  var typing = { active: false, done: true, full: "", shown: 0, timer: null, line: null };
  var currentChoices = [];
  var autoTimer = null;
  var autoMode = false;
  var skipMode = false;
  var pressTimer = null;
  var pressInterval = null;
  var pressFired = false;
  var saveMode = "load";
  var saveReturnScreen = "title";
  var settingsReturnScreen = "title";
  var settingsReturnFocus = null;
  var lastCall = { name: "", ok: true, error: null };
  var toastTimer = null;
  var endingShown = false;

  function $(id) {
    return document.getElementById(id);
  }

  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var source = arguments[i];
      if (!source) continue;
      for (var key in source) {
        if (Object.prototype.hasOwnProperty.call(source, key)) target[key] = source[key];
      }
    }
    return target;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function pad2(value) {
    return (value < 10 ? "0" : "") + value;
  }

  function safeText(value) {
    return value == null ? "" : String(value);
  }

  function formatClock(minutes) {
    if (typeof minutes !== "number" || !isFinite(minutes)) return "--:--";
    var total = ((Math.floor(minutes) % 1440) + 1440) % 1440;
    return pad2(Math.floor(total / 60)) + ":" + pad2(total % 60);
  }

  function formatSavedAt(value) {
    if (!value) return "";
    var date = new Date(value);
    if (isNaN(date.getTime())) return safeText(value);
    return date.getFullYear() + "/" + pad2(date.getMonth() + 1) + "/" + pad2(date.getDate()) +
      " " + pad2(date.getHours()) + ":" + pad2(date.getMinutes());
  }

  function formatCameraTime(minutes) {
    var total = Math.max(0, Math.floor(Number(minutes) || 0));
    return pad2(Math.floor(total / 60) % 24) + ":" + pad2(total % 60);
  }

  function lsGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function lsSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (err) {
      return false;
    }
  }

  function lsRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (err) {
      return false;
    }
    return true;
  }

  function engine() {
    var candidate = window[ENGINE_KEY];
    return candidate && typeof candidate === "object" ? candidate : null;
  }

  function content() {
    var packs = window[PACKS_KEY];
    var gameId = settings.gameId || DEFAULT_GAME_ID;
    var lang = currentLanguage();
    if (packs && typeof packs === "object") {
      var game = packs[gameId];
      if (game && typeof game === "object") {
        if (game[lang] && typeof game[lang] === "object") return game[lang];
        if (game.ja && typeof game.ja === "object") return game.ja;
      }
      var fallback = packs[DEFAULT_GAME_ID];
      if (fallback && fallback.ja && typeof fallback.ja === "object") return fallback.ja;
    }
    var legacy = window[CONTENT_KEY];
    return legacy && typeof legacy === "object" ? legacy : null;
  }

  function engineContext() {
    return { content: content() || {} };
  }

  function callEngine(name) {
    var target = engine();
    if (!target || typeof target[name] !== "function") {
      lastCall = { name: name, ok: false, error: new Error(t("errors.engineApi", { name: name })) };
      return undefined;
    }
    var args = Array.prototype.slice.call(arguments, 1);
    try {
      var result = target[name].apply(target, args);
      lastCall = { name: name, ok: true, error: null };
      return result;
    } catch (err) {
      lastCall = { name: name, ok: false, error: err };
      if (window.console && console.error) console.error("[return-deadline] " + name, err);
      return undefined;
    }
  }

  function isStateLike(value) {
    return !!value && typeof value === "object" &&
      ("scene" in value || "clock" in value || "version" in value || "night" in value);
  }

  function extractState(result) {
    if (!result || typeof result !== "object") return null;
    if (result.state && typeof result.state === "object") return result.state;
    if (isStateLike(result)) return result;
    if (result.result && isStateLike(result.result)) return result.result;
    return null;
  }

  function normalizeLine(value) {
    if (typeof value === "string") return { speaker: "", text: value, sfx: "" };
    if (value && typeof value === "object") {
      var text = value.text != null ? value.text : (value.line != null ? value.line : value.message);
      var speaker = value.speaker != null ? value.speaker : (value.name != null ? value.name : "");
      return { speaker: safeText(speaker), text: safeText(text), sfx: safeText(value.sfx || value.sound || "") };
    }
    return { speaker: "", text: safeText(value), sfx: "" };
  }

  function formatTapeTime(seconds) {
    var total = Math.max(0, Math.floor(Number(seconds) || 0));
    var hours = Math.floor(total / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var secs = total % 60;
    return hours > 0 ? hours + ":" + pad2(minutes) + ":" + pad2(secs) : minutes + ":" + pad2(secs);
  }

  function pushParagraphs(target, value) {
    if (value == null) return;
    var list = Array.isArray(value) ? value : [value];
    list.forEach(function (entry) {
      if (entry == null) return;
      if (typeof entry === "string") {
        entry.split(/\r?\n/).forEach(function (part) {
          if (part.length > 0) target.push({ speaker: "", text: part, sfx: "" });
        });
        return;
      }
      if (typeof entry === "object") {
        var line = normalizeLine(entry);
        if (line.text) target.push(line);
      }
    });
  }

  function joinParagraphs(value) {
    if (Array.isArray(value)) {
      return value.filter(function (entry) { return typeof entry === "string" && entry.length > 0; }).join("\n");
    }
    return safeText(value);
  }

  function tapeHint(hint) {
    var key = safeText(hint);
    if (key === "near" || key === "forward" || key === "rewind") return t("tape." + key);
    return key;
  }

  function extractLines(result) {
    if (result == null) return [];
    if (typeof result === "string") return [normalizeLine(result)];
    if (typeof result !== "object") return [];
    var out = [];
    var event = result.event && typeof result.event === "object" ? result.event : null;
    if (event) {
      pushParagraphs(out, event.text);
      pushParagraphs(out, event.lines);
      var puzzle = event.puzzle && typeof event.puzzle === "object" ? event.puzzle : null;
      if (puzzle) {
        pushParagraphs(out, puzzle.text);
        if (!puzzle.text && puzzle.hint) pushParagraphs(out, tapeHint(puzzle.hint));
        if (!puzzle.text && puzzle.kind === "tape" && typeof puzzle.tapePos === "number") {
          pushParagraphs(out, t("puzzle.counter", { value: formatTapeTime(puzzle.tapePos) }));
        }
      }
    }
    pushParagraphs(out, result.lines);
    pushParagraphs(out, result.text);
    pushParagraphs(out, result.message);
    if (result.result && typeof result.result === "object") {
      pushParagraphs(out, result.result.lines);
      pushParagraphs(out, result.result.text);
    }
    var deduped = [];
    out.forEach(function (line) {
      var last = deduped[deduped.length - 1];
      if (last && last.speaker === line.speaker && last.text === line.text) return;
      deduped.push(line);
    });
    return deduped;
  }

  function normalizeEndingId(value) {
    var raw = safeText(value).trim();
    if (!raw) return "";
    var stripped = raw.replace(/^(end|ending)[-_ ]?/i, "");
    var match = stripped.match(/^([A-H])/i);
    if (match) return match[1].toUpperCase();
    return stripped.toUpperCase();
  }

  function extractEnding(result) {
    if (!result) return null;
    var raw = result.ending;
    if (raw == null) raw = result.endingId;
    if (raw == null && result.result) raw = result.result.ending || result.result.endingId;
    if (raw == null) return null;
    if (typeof raw === "string") return { id: normalizeEndingId(raw) };
    if (typeof raw === "object") {
      return {
        id: normalizeEndingId(raw.id || raw.endingId || raw.key || ""),
        title: raw.title,
        body: raw.body || raw.text,
        hint: raw.hint
      };
    }
    return null;
  }
  function loadSettings() {
    var out = assign({}, DEFAULT_SETTINGS);
    var raw = lsGet(SETTINGS_KEY);
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          Object.keys(DEFAULT_SETTINGS).forEach(function (key) {
            if (key in parsed && typeof parsed[key] === typeof DEFAULT_SETTINGS[key]) out[key] = parsed[key];
          });
        }
      } catch (err) {
        out = assign({}, DEFAULT_SETTINGS);
      }
    }
    var ids = gameList().map(function (game) { return game.id; });
    if (ids.indexOf(out.gameId) < 0) out.gameId = DEFAULT_GAME_ID;
    if (LANGUAGES.indexOf(out.language) < 0) out.language = DEFAULT_LANGUAGE;
    out.textSpeed = clamp(Number(out.textSpeed) || 30, 10, 100);
    out.volume = clamp(Number(out.volume) || 0, 0, 100);
    out.fontSize = clamp(Number(out.fontSize) || 100, 80, 140);
    return out;
  }

  function saveSettings() {
    lsSet(SETTINGS_KEY, JSON.stringify(settings));
  }

  function prefersReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (err) {
      return false;
    }
  }

  function effectiveReduceMotion() {
    return !!settings.reducedMotion || prefersReducedMotion();
  }

  function applySettings() {
    applyLocale();
    try {
      document.documentElement.style.setProperty("--font-scale", String(clamp(Number(settings.fontSize) || 100, 80, 140) / 100));
    } catch (err) {
      return;
    }
    if (app) {
      app.classList.toggle("dim", !!settings.dim);
      app.classList.toggle("reduce-motion", effectiveReduceMotion());
      app.classList.toggle("high-contrast", !!settings.highContrast);
    }
    audio.applySettings();
    syncSettingsControls();
  }

  function syncSettingsControls() {
    var language = $("set-language");
    if (language) language.value = currentLanguage();
    var speed = $("set-text-speed");
    if (speed) speed.value = String(settings.textSpeed);
    var instant = $("set-instant");
    if (instant) instant.checked = !!settings.instant;
    var volume = $("set-volume");
    if (volume) volume.value = String(settings.volume);
    var mute = $("set-mute");
    if (mute) mute.checked = !!settings.muted;
    var font = $("set-font-size");
    if (font) font.value = String(settings.fontSize);
    var dim = $("set-dim");
    if (dim) dim.checked = !!settings.dim;
    var motion = $("set-reduced-motion");
    if (motion) motion.checked = !!settings.reducedMotion;
    var contrast = $("set-contrast");
    if (contrast) contrast.checked = !!settings.highContrast;
    setText($("out-text-speed"), settings.textSpeed + "ms");
    setText($("out-volume"), settings.volume + "%");
    setText($("out-font-size"), settings.fontSize + "%");
    setText($("settings-motion-note"), prefersReducedMotion() ? t("settings.osMotion") : "");
  }

  function setText(element, value) {
    if (element) element.textContent = safeText(value);
  }

  function setTextBusy(busy) {
    var box = $("text-box");
    if (box) box.setAttribute("aria-busy", busy ? "true" : "false");
  }

  function applyLocale() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n]"), function (element) {
      element.textContent = t(element.getAttribute("data-i18n"));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-aria]"), function (element) {
      element.setAttribute("aria-label", t(element.getAttribute("data-i18n-aria")));
    });
    try {
      document.documentElement.setAttribute("lang", currentLanguage());
    } catch (err) {
      /* lang 属性の失敗で進行を止めない */
    }
  }

  function resetSettings() {
    var keepGame = settings.gameId;
    settings = assign({}, DEFAULT_SETTINGS);
    settings.gameId = keepGame;
    saveSettings();
    applySettings();
    renderTitle();
  }

  function defaultMeta() {
    return { loop: 1, slipsSeen: 0, tapePos: 0, seenEndings: [], seenVignettes: [], readLines: [] };
  }

  function metaKey() {
    return META_KEY + "_" + (settings.gameId || DEFAULT_GAME_ID);
  }

  function readMetaRaw() {
    var raw = lsGet(metaKey());
    if (!raw && (settings.gameId || DEFAULT_GAME_ID) === DEFAULT_GAME_ID) raw = lsGet(META_KEY);
    return raw;
  }

  function loadMeta() {
    var raw = readMetaRaw();
    if (!raw) return defaultMeta();
    var target = engine();
    if (target && typeof target.parseMeta === "function") {
      try {
        var out = target.parseMeta(raw);
        if (out && out.ok === false) return defaultMeta();
        if (out && out.meta) return out.meta;
        if (out && typeof out === "object") return out;
      } catch (err) {
        if (window.console && console.warn) console.warn("[return-deadline] parseMeta failed", err);
      }
    }
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : defaultMeta();
    } catch (err) {
      return defaultMeta();
    }
  }

  function saveMeta() {
    var raw = null;
    var target = engine();
    if (target && typeof target.serializeMeta === "function") {
      try {
        var out = target.serializeMeta(meta);
        if (typeof out === "string") raw = out;
        else if (out && typeof out.data === "string") raw = out.data;
        else if (out && typeof out.meta === "string") raw = out.meta;
      } catch (err) {
        raw = null;
      }
    }
    if (!raw) {
      try {
        raw = JSON.stringify(meta);
      } catch (err) {
        return;
      }
    }
    lsSet(metaKey(), raw);
  }

  function seenEndingSet() {
    var seen = {};
    var raw = meta.seenEndings;
    if (Array.isArray(raw)) {
      raw.forEach(function (value) {
        var key = normalizeEndingId(value);
        if (key) seen[key] = true;
      });
    } else if (raw && typeof raw === "object") {
      Object.keys(raw).forEach(function (key) {
        if (raw[key]) {
          var normalized = normalizeEndingId(key);
          if (normalized) seen[normalized] = true;
        }
      });
    }
    return seen;
  }

  function syncRunMeta() {
    if (!state) return;
    var flags = state.flags && typeof state.flags === "object" ? state.flags : {};
    var slips = Number(flags.f_slips);
    if (isFinite(slips)) meta.slipsSeen = Math.min(7, Math.max(0, Math.floor(slips)));
    if (typeof state.tapePos === "number" && isFinite(state.tapePos)) meta.tapePos = state.tapePos;
  }

  function recordSeenEnding(id) {
    var key = normalizeEndingId(id);
    if (!key) return;
    syncRunMeta();
    var target = engine();
    if (target && typeof target.mergeMeta === "function") {
      var merged = callEngine("mergeMeta", meta, key);
      if (merged && typeof merged === "object") {
        meta = merged;
        saveMeta();
        return;
      }
    }
    if (Array.isArray(meta.seenEndings)) {
      if (meta.seenEndings.map(normalizeEndingId).indexOf(key) < 0) meta.seenEndings.push(key);
    } else if (meta.seenEndings && typeof meta.seenEndings === "object") {
      meta.seenEndings[key] = true;
    } else {
      meta.seenEndings = [key];
    }
    saveMeta();
  }

  function saveKey(slot) {
    return "return_deadline_save_" + (settings.gameId || DEFAULT_GAME_ID) + "_" + slot;
  }

  function legacySaveKey(slot) {
    return "return_deadline_save_" + slot;
  }

  function readSaveRaw(slot) {
    var raw = lsGet(saveKey(slot));
    if (raw) return raw;
    if ((settings.gameId || DEFAULT_GAME_ID) === DEFAULT_GAME_ID) return lsGet(legacySaveKey(slot));
    return null;
  }

  function removeSave(slot) {
    lsRemove(saveKey(slot));
    if ((settings.gameId || DEFAULT_GAME_ID) === DEFAULT_GAME_ID) lsRemove(legacySaveKey(slot));
  }

  function pickSerialized(out) {
    if (typeof out === "string") return out;
    if (!out || typeof out !== "object") return null;
    if (typeof out.data === "string") return out.data;
    if (typeof out.json === "string") return out.json;
    if (typeof out.slot === "string") return out.slot;
    return null;
  }

  function encodeSlot(wrapper) {
    var target = engine();
    if (target && typeof target.serializeSlot === "function") {
      try {
        var out = target.serializeSlot(wrapper.state, wrapper.slot, wrapper.label, wrapper.savedAt);
        var picked = pickSerialized(out);
        if (picked) return picked;
      } catch (err) {
        if (window.console && console.warn) console.warn("[return-deadline] serializeSlot failed", err);
      }
    }
    try {
      return JSON.stringify(wrapper);
    } catch (err) {
      return null;
    }
  }

  function readSlot(slot) {
    var raw = readSaveRaw(slot);
    if (!raw) return null;
    var target = engine();
    if (target && typeof target.parseSlot === "function") {
      try {
        var out = target.parseSlot(raw, slot);
        if (out && out.ok === false) return null;
        if (out && out.state) return { state: out.state, savedAt: out.savedAt || null, label: out.label || "" };
        if (isStateLike(out)) return { state: out, savedAt: null, label: "" };
      } catch (err) {
        if (window.console && console.warn) console.warn("[return-deadline] parseSlot failed", err);
      }
    }
    try {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.state) return { state: parsed.state, savedAt: parsed.savedAt || null, label: parsed.label || "" };
      if (isStateLike(parsed)) return { state: parsed, savedAt: null, label: "" };
    } catch (err) {
      return null;
    }
    return null;
  }

  function byteLength(text) {
    try {
      return new Blob([text]).size;
    } catch (err) {
      return text.length;
    }
  }

  function writeSlot(slot) {
    if (!state) return false;
    var wrapper = {
      slot: String(slot),
      label: slot === "auto" ? t("save.auto") : t("save.slot", { slot: slot }),
      savedAt: new Date().toISOString(),
      state: state
    };
    var raw = encodeSlot(wrapper);
    if (!raw) {
      toast(t("save.createFailed"));
      return false;
    }
    if (byteLength(raw) > MAX_SAVE_BYTES) {
      toast(t("save.tooLarge"));
      return false;
    }
    if (!lsSet(saveKey(slot), raw)) {
      toast(t("save.storageFailed"));
      return false;
    }
    return true;
  }

  function autoSave() {
    if (!state || endingShown) return;
    writeSlot("auto");
  }

  function latestSlot() {
    var best = null;
    SAVE_SLOTS.forEach(function (slot) {
      var data = readSlot(slot);
      if (!data) return;
      var time = data.savedAt ? Date.parse(data.savedAt) : 0;
      if (isNaN(time)) time = 0;
      if (!best || time > best.time) best = { slot: slot, time: time, data: data };
    });
    return best;
  }

  function slotSummary(data) {
    var snapshot = data && data.state ? data.state : {};
    var parts = [];
    if (snapshot.night != null) parts.push(t("summary.night", { night: snapshot.night }));
    if (typeof snapshot.clock === "number") parts.push(formatClock(snapshot.clock));
    if (snapshot.scene) parts.push(sceneName(snapshot.scene));
    if (snapshot.turn != null) parts.push(t("summary.turn", { turn: snapshot.turn }));
    return parts.join(" / ") || t("summary.record");
  }
  var SCENE_SOUNDS = {
    title: ["rain", "hum"],
    ending: ["drone", "rain"],
    gallery: ["hum", "drone"],
    save: ["hum"],
    parking: ["rain", "hum"],
    entrance: ["rain", "hum", "tape"],
    sales: ["hum", "tape"],
    register: ["hum", "fridge", "monitor"],
    booth: ["tape", "hum", "drone"],
    backroom: ["fridge", "monitor", "hum"],
    toilet: ["hum"],
    basement: ["drone", "tape", "hum"],
    managerRoom: ["fridge", "hum"],
    incinerator: ["fire", "rain", "drone"]
  };

  var audio = (function () {
    var ctx = null;
    var master = null;
    var sceneGain = null;
    var layers = [];
    var noiseBuffer = null;
    var activeTags = "";
    var pendingScene = "";

    function ensure() {
      if (ctx) {
        if (ctx.state === "suspended" && ctx.resume) ctx.resume();
        return true;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ctx = new AC();
      } catch (err) {
        ctx = null;
        return false;
      }
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      sceneGain = ctx.createGain();
      sceneGain.gain.value = 0.9;
      sceneGain.connect(master);
      applySettings();
      return true;
    }

    function applySettings() {
      if (!ctx || !master) return;
      var volume = clamp(Number(settings.volume) || 0, 0, 100) / 100;
      var target = settings.muted ? 0 : volume * 0.6;
      try {
        master.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      } catch (err) {
        master.gain.value = target;
      }
    }

    function unlock() {
      if (!ensure()) return;
      if (ctx.state === "suspended" && ctx.resume) {
        ctx.resume().catch(function () {
          /* 自動再生制限: 次の操作で再試行する */
        });
      }
      if (pendingScene) {
        var scene = pendingScene;
        pendingScene = "";
        setScene(scene);
      }
    }

    function makeNoise() {
      if (noiseBuffer || !ctx) return noiseBuffer;
      var length = Math.floor(ctx.sampleRate * 2);
      var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      var seed = 987654321;
      for (var i = 0; i < length; i++) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        data[i] = (seed / 2147483648) * 2 - 1;
      }
      noiseBuffer = buffer;
      return buffer;
    }

    function addLayer(tag) {
      if (!ctx || !sceneGain) return;
      if (["hum", "rain", "fridge", "tape", "monitor", "drone", "fire"].indexOf(tag) < 0) return;
      var gain = ctx.createGain();
      gain.gain.value = 0.0001;
      gain.connect(sceneGain);
      var nodes = [];
      var target = 0.04;
      var osc;
      var filter;
      var g;
      var lfo;
      var lfoGain;
      var noise;
      if (tag === "hum") {
        osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = 120;
        filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 420;
        g = ctx.createGain();
        g.gain.value = 0.5;
        osc.connect(filter);
        filter.connect(g);
        g.connect(gain);
        nodes.push(osc);
        var buzz = ctx.createOscillator();
        buzz.type = "square";
        buzz.frequency.value = 240;
        var band = ctx.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 1800;
        band.Q.value = 6;
        var buzzGain = ctx.createGain();
        buzzGain.gain.value = 0.06;
        buzz.connect(band);
        band.connect(buzzGain);
        buzzGain.connect(gain);
        nodes.push(buzz);
        target = 0.03;
      } else if (tag === "rain") {
        noise = ctx.createBufferSource();
        noise.buffer = makeNoise();
        noise.loop = true;
        filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 1400;
        g = ctx.createGain();
        g.gain.value = 0.5;
        noise.connect(filter);
        filter.connect(g);
        g.connect(gain);
        nodes.push(noise);
        var noise2 = ctx.createBufferSource();
        noise2.buffer = noise.buffer;
        noise2.loop = true;
        var low = ctx.createBiquadFilter();
        low.type = "lowpass";
        low.frequency.value = 480;
        var lowGain = ctx.createGain();
        lowGain.gain.value = 0.5;
        noise2.connect(low);
        low.connect(lowGain);
        lowGain.connect(gain);
        nodes.push(noise2);
        target = 0.035;
      } else if (tag === "fridge") {
        osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = 49;
        g = ctx.createGain();
        g.gain.value = 0.7;
        osc.connect(g);
        g.connect(gain);
        lfo = ctx.createOscillator();
        lfo.frequency.value = 0.13;
        lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.25;
        lfo.connect(lfoGain);
        lfoGain.connect(g.gain);
        nodes.push(osc, lfo);
        target = 0.05;
      } else if (tag === "tape") {
        osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = 32;
        filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 220;
        g = ctx.createGain();
        g.gain.value = 0.6;
        osc.connect(filter);
        filter.connect(g);
        g.connect(gain);
        nodes.push(osc);
        noise = ctx.createBufferSource();
        noise.buffer = makeNoise();
        noise.loop = true;
        var hiss = ctx.createBiquadFilter();
        hiss.type = "bandpass";
        hiss.frequency.value = 2400;
        hiss.Q.value = 0.8;
        var hissGain = ctx.createGain();
        hissGain.gain.value = 0.05;
        noise.connect(hiss);
        hiss.connect(hissGain);
        hissGain.connect(gain);
        nodes.push(noise);
        target = 0.035;
      } else if (tag === "monitor") {
        osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = 7800;
        g = ctx.createGain();
        g.gain.value = 0.03;
        osc.connect(g);
        g.connect(gain);
        nodes.push(osc);
        noise = ctx.createBufferSource();
        noise.buffer = makeNoise();
        noise.loop = true;
        var monitorFilter = ctx.createBiquadFilter();
        monitorFilter.type = "bandpass";
        monitorFilter.frequency.value = 5000;
        var monitorGain = ctx.createGain();
        monitorGain.gain.value = 0.04;
        noise.connect(monitorFilter);
        monitorFilter.connect(monitorGain);
        monitorGain.connect(gain);
        nodes.push(noise);
        target = 0.018;
      } else if (tag === "drone") {
        osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = 55;
        var osc2 = ctx.createOscillator();
        osc2.type = "triangle";
        osc2.frequency.value = 82.4;
        osc2.detune.value = 6;
        g = ctx.createGain();
        g.gain.value = 0.3;
        osc.connect(g);
        osc2.connect(g);
        g.connect(gain);
        lfo = ctx.createOscillator();
        lfo.frequency.value = 0.05;
        lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.12;
        lfo.connect(lfoGain);
        lfoGain.connect(g.gain);
        nodes.push(osc, osc2, lfo);
        target = 0.04;
      } else if (tag === "fire") {
        noise = ctx.createBufferSource();
        noise.buffer = makeNoise();
        noise.loop = true;
        filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 700;
        g = ctx.createGain();
        g.gain.value = 0.4;
        noise.connect(filter);
        filter.connect(g);
        g.connect(gain);
        lfo = ctx.createOscillator();
        lfo.frequency.value = 7;
        lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.25;
        lfo.connect(lfoGain);
        lfoGain.connect(g.gain);
        nodes.push(noise, lfo);
        target = 0.05;
      }
      nodes.forEach(function (node) {
        try {
          node.start();
        } catch (err) {
          /* start 済みノードは無視する */
        }
      });
      gain.gain.setTargetAtTime(target, ctx.currentTime, 0.8);
      layers.push({ gain: gain, nodes: nodes });
    }

    function stopLayers() {
      var old = layers;
      layers = [];
      old.forEach(function (layer) {
        try {
          layer.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.1);
          setTimeout(function () {
            layer.nodes.forEach(function (node) {
              try {
                if (node.stop) node.stop();
              } catch (err) {
                /* 停止済み */
              }
            });
          }, 600);
        } catch (err) {
          /* 既に破棄済み */
        }
      });
    }

    function setScene(scene) {
      pendingScene = scene || "";
      if (!ctx) return;
      var tags = (SCENE_SOUNDS[scene] || SCENE_SOUNDS.title || ["hum"]).join(",");
      if (tags === activeTags) return;
      activeTags = tags;
      stopLayers();
      tags.split(",").forEach(addLayer);
    }

    function seClick() {
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.04);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.02, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.08);
    }

    function seDoor() {
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(70, t);
      osc.frequency.linearRampToValueAtTime(140, t + 0.5);
      osc.frequency.linearRampToValueAtTime(90, t + 0.9);
      var filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 600;
      filter.Q.value = 7;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.02, t + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 1.05);
    }

    function seSteps() {
      [0, 0.22].forEach(function (offset) {
        var t = ctx.currentTime + offset;
        var src = ctx.createBufferSource();
        src.buffer = makeNoise();
        var lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 420;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.03, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        src.connect(lp);
        lp.connect(g);
        g.connect(master);
        src.start(t);
        src.stop(t + 0.14);
      });
    }

    function seChime() {
      [880, 660, 440].forEach(function (freq, index) {
        var t = ctx.currentTime + index * 0.35;
        var osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.02, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + 1.05);
      });
    }

    function seBuzzer() {
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = 110;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.025, t + 0.01);
      g.gain.setValueAtTime(0.025, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.4);
    }

    function sePhone() {
      [0, 0.9].forEach(function (offset) {
        var t = ctx.currentTime + offset;
        [440, 480].forEach(function (freq) {
          var osc = ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.value = freq;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.012, t + 0.02);
          g.gain.setValueAtTime(0.012, t + 0.35);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
          osc.connect(g);
          g.connect(master);
          osc.start(t);
          osc.stop(t + 0.42);
        });
      });
    }

    function seReverse() {
      var t = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = makeNoise();
      var bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 2;
      bp.frequency.setValueAtTime(300, t);
      bp.frequency.exponentialRampToValueAtTime(3000, t + 1.1);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03, t + 1.0);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + 1.25);
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(60, t + 1.1);
      var og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.015, t + 1.0);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      osc.connect(og);
      og.connect(master);
      osc.start(t);
      osc.stop(t + 1.25);
    }

    function play(name) {
      if (!ctx || !master) return;
      try {
        if (name === "click") seClick();
        else if (name === "door") seDoor();
        else if (name === "steps") seSteps();
        else if (name === "chime") seChime();
        else if (name === "buzzer") seBuzzer();
        else if (name === "phone") sePhone();
        else if (name === "reverse") seReverse();
      } catch (err) {
        /* 効果音の失敗で進行を止めない */
      }
    }

    return {
      unlock: unlock,
      setScene: setScene,
      play: play,
      applySettings: applySettings,
      ready: function () { return !!ctx; }
    };
  })();
  var PALETTES = {
    parking: { top: "#0a1018", bottom: "#05070a", accent: "#9fb4c8" },
    entrance: { top: "#0d1210", bottom: "#070907", accent: "#8fae9a" },
    sales: { top: "#0e1411", bottom: "#050806", accent: "#9fe8c8" },
    register: { top: "#12140f", bottom: "#070806", accent: "#d8b46a" },
    booth: { top: "#0b0d14", bottom: "#05060a", accent: "#9aa7d8" },
    backroom: { top: "#0f1210", bottom: "#060707", accent: "#8fa89a" },
    toilet: { top: "#101513", bottom: "#070a09", accent: "#a8c4b4" },
    basement: { top: "#0a0908", bottom: "#030303", accent: "#c9a273" },
    managerRoom: { top: "#12100c", bottom: "#080604", accent: "#d8b46a" },
    incinerator: { top: "#160f0a", bottom: "#070403", accent: "#e08050" }
  };

  function floorBase(pal) {
    return '<rect y="318" width="800" height="132" fill="#050605"/>' +
      '<path d="M0 450 L250 318 L550 318 L800 450 Z" fill="#0c0e0c"/>' +
      '<path d="M0 450 L250 318 M800 450 L550 318" stroke="' + pal.accent + '" stroke-opacity="0.1"/>' +
      '<path d="M120 450 L300 318 M400 450 L400 318 M680 450 L500 318" stroke="' + pal.accent + '" stroke-opacity="0.05"/>';
  }

  function ceilingLights(pal) {
    return '<rect x="180" y="18" width="160" height="10" fill="' + pal.accent + '" opacity="0.35"/>' +
      '<rect x="470" y="18" width="160" height="10" fill="' + pal.accent + '" opacity="0.25"/>' +
      '<path d="M260 28 L180 318 L420 318 Z" fill="' + pal.accent + '" opacity="0.045"/>' +
      '<path d="M550 28 L470 318 L760 318 Z" fill="' + pal.accent + '" opacity="0.035"/>';
  }

  function rainLines(count) {
    var out = "";
    for (var i = 0; i < count; i++) {
      var x = (i * 97 + 31) % 780;
      var y = (i * 53 + 20) % 300;
      out += '<path d="M' + x + ' ' + y + ' l-5 22" stroke="#a8c0c8" stroke-opacity="0.18"/>';
    }
    return out;
  }

  function shelfBlock(x0, y0) {
    var out = "";
    [0, 62, 124].forEach(function (dy) {
      var y = y0 + dy;
      out += '<path d="M' + x0 + ' ' + y + ' L' + (x0 + 240) + ' ' + y + ' L' + (x0 + 210) + ' ' + (y + 26) + ' L' + (x0 - 20) + ' ' + (y + 26) + ' Z" fill="#0d1310" stroke="#223528"/>';
      for (var i = 0; i < 8; i++) {
        out += '<rect x="' + (x0 + 8 + i * 26) + '" y="' + (y + 5) + '" width="17" height="15" fill="#16211a"/>';
      }
    });
    out += '<path d="M' + x0 + ' ' + y0 + ' L' + x0 + ' ' + (y0 + 150) + '" stroke="#223528"/>';
    return out;
  }

  function artParking(pal) {
    return '<path d="M0 250 Q120 196 250 244 T520 236 T800 250 L800 320 L0 320 Z" fill="#080d0c"/>' +
      '<rect x="470" y="176" width="300" height="128" fill="#0b100e" stroke="#1d2a24"/>' +
      '<rect x="492" y="190" width="256" height="32" fill="#0d1410" stroke="#2c4438"/>' +
      '<text x="620" y="212" text-anchor="middle" fill="#9fe8c8" font-size="18" letter-spacing="7" opacity="0.85">返却期限</text>' +
      '<rect x="500" y="238" width="60" height="66" fill="#0f1712"/>' +
      '<rect x="512" y="246" width="36" height="26" fill="#d8b46a" opacity="0.18"/>' +
      '<rect x="590" y="236" width="90" height="68" fill="#0a1510" stroke="#223528"/>' +
      '<rect x="640" y="250" width="22" height="40" fill="#d8b46a" opacity="0.14"/>' +
      floorBase(pal) +
      '<path d="M80 450 L240 330 L320 330 L240 450 Z" fill="none" stroke="#3a4a40" stroke-opacity="0.25"/>' +
      '<path d="M410 450 L470 330 L560 330 L620 450 Z" fill="none" stroke="#3a4a40" stroke-opacity="0.25"/>' +
      '<path d="M120 330 L120 130" stroke="#1c2420" stroke-width="3"/>' +
      '<path d="M120 132 L200 132" stroke="#1c2420" stroke-width="3"/>' +
      '<ellipse cx="200" cy="140" rx="10" ry="4" fill="#cfe6d8" opacity="0.6"/>' +
      '<path d="M200 142 L120 330 L300 330 Z" fill="#cfe6d8" opacity="0.04"/>' +
      rainLines(18) +
      '<path d="M620 300 L760 300 L740 320 L640 320 Z" fill="#0d1210" stroke="#1d2a24"/>';
  }

  function artEntrance(pal) {
    return '<rect x="0" y="90" width="800" height="230" fill="#0a0f0c"/>' +
      '<rect x="40" y="110" width="300" height="210" fill="#0b110e" stroke="#1d2a24"/>' +
      '<rect x="70" y="130" width="240" height="170" fill="#0d1614" stroke="#22352b"/>' +
      '<rect x="82" y="142" width="216" height="146" fill="#081014"/>' +
      '<path d="M90 288 L290 288 M90 142 L90 288 M290 142 L290 288" stroke="#2a4438" stroke-width="3"/>' +
      '<rect x="176" y="150" width="28" height="130" fill="#0a0f0c"/>' +
      '<circle cx="160" cy="220" r="3" fill="#9fe8c8" opacity="0.6"/>' +
      '<circle cx="222" cy="220" r="3" fill="#9fe8c8" opacity="0.6"/>' +
      '<rect x="470" y="150" width="120" height="150" fill="#0d1210" stroke="#243228"/>' +
      '<rect x="486" y="166" width="88" height="54" fill="#050807" stroke="#2c4438"/>' +
      '<text x="530" y="198" text-anchor="middle" fill="#8fe3c0" font-size="12" letter-spacing="3" opacity="0.8">返却口</text>' +
      '<rect x="486" y="236" width="88" height="10" fill="#050807"/>' +
      '<rect x="620" y="140" width="120" height="170" fill="#0b0f0d" stroke="#1e2a24"/>' +
      '<rect x="634" y="156" width="92" height="70" fill="#cfd6cc" opacity="0.1"/>' +
      '<path d="M640 168 L720 168 M640 180 L706 180 M640 192 L714 192 M640 204 L690 204" stroke="#cfd6cc" stroke-opacity="0.25"/>' +
      '<rect x="634" y="240" width="92" height="40" fill="#121814" stroke="#223528"/>' +
      ceilingLights(pal) +
      floorBase(pal) +
      '<rect x="330" y="330" width="150" height="24" fill="#101512" stroke="#223528"/>';
  }

  function artSales(pal) {
    return '<rect x="0" y="80" width="800" height="240" fill="#0a0e0b"/>' +
      shelfBlock(70, 120) +
      shelfBlock(510, 120) +
      '<path d="M340 130 L460 130 L480 318 L320 318 Z" fill="#0b100d" stroke="#1e2a24"/>' +
      '<rect x="368" y="150" width="64" height="120" fill="#111a15" stroke="#223528"/>' +
      '<text x="400" y="190" text-anchor="middle" fill="#8fe3c0" font-size="13" letter-spacing="4" opacity="0.7">新作</text>' +
      '<rect x="368" y="210" width="64" height="40" fill="#0d1510" stroke="#223528"/>' +
      '<path d="M300 60 L500 60" stroke="#223528"/>' +
      '<rect x="352" y="62" width="96" height="26" fill="#0d1310" stroke="#2c4438"/>' +
      '<text x="400" y="80" text-anchor="middle" fill="#8fe3c0" font-size="12" letter-spacing="3" opacity="0.75">VHS</text>' +
      ceilingLights(pal) +
      floorBase(pal);
  }

  function artRegister(pal) {
    return '<rect x="0" y="90" width="800" height="230" fill="#0b0d0a"/>' +
      '<rect x="80" y="120" width="640" height="70" fill="#0d110d" stroke="#22302a"/>' +
      '<rect x="110" y="132" width="120" height="46" fill="#111813"/>' +
      '<rect x="250" y="132" width="120" height="46" fill="#111813"/>' +
      '<rect x="390" y="132" width="120" height="46" fill="#111813"/>' +
      '<rect x="530" y="132" width="120" height="46" fill="#111813"/>' +
      '<rect x="40" y="260" width="720" height="30" fill="#121610" stroke="#2a362c"/>' +
      '<rect x="120" y="290" width="560" height="28" fill="#0d110d" stroke="#22302a"/>' +
      '<rect x="200" y="238" width="110" height="52" fill="#141a13" stroke="#3a4a3a"/>' +
      '<rect x="214" y="248" width="82" height="16" fill="#0a0d0a"/>' +
      '<rect x="214" y="268" width="82" height="12" fill="#0a0d0a"/>' +
      '<rect x="400" y="210" width="120" height="80" rx="6" fill="#0e120e" stroke="#33443a"/>' +
      '<rect x="412" y="222" width="96" height="52" fill="#0a1510"/>' +
      '<path d="M418 232 L502 232 M418 242 L490 242 M418 252 L498 252 M418 262 L470 262" stroke="#8fe3c0" stroke-opacity="0.25"/>' +
      '<rect x="560" y="244" width="80" height="46" fill="#141a13" stroke="#3a4a3a"/>' +
      '<rect x="572" y="232" width="56" height="12" rx="6" fill="#1a221a" stroke="#3a4a3a"/>' +
      '<circle cx="600" cy="268" r="14" fill="#0a0d0a" stroke="#3a4a3a"/>' +
      '<rect x="660" y="240" width="70" height="50" fill="#141a13" stroke="#3a4a3a"/>' +
      '<circle cx="682" cy="262" r="10" fill="#0a0d0a" stroke="#3a4a3a"/>' +
      ceilingLights(pal) +
      floorBase(pal);
  }

  function artBooth(pal) {
    return '<rect x="0" y="70" width="800" height="250" fill="#090b11"/>' +
      '<path d="M0 60 L150 60 Q110 180 140 320 L0 320 Z" fill="#170f16"/>' +
      '<path d="M800 60 L650 60 Q690 180 660 320 L800 320 Z" fill="#170f16"/>' +
      '<path d="M20 70 Q40 190 20 320 M70 70 Q90 190 70 320 M120 70 Q140 190 120 320" stroke="#241822" fill="none"/>' +
      '<path d="M780 70 Q760 190 780 320 M730 70 Q710 190 730 320 M680 70 Q660 190 680 320" stroke="#241822" fill="none"/>' +
      '<rect x="270" y="170" width="260" height="160" fill="#0d1014" stroke="#2a3440"/>' +
      '<rect x="286" y="186" width="228" height="112" fill="#08100e"/>' +
      '<path d="M290 198 L510 198 M290 212 L506 212 M290 226 L512 226 M290 240 L500 240 M290 254 L510 254 M290 268 L494 268 M290 282 L508 282" stroke="#8fe3c0" stroke-opacity="0.12"/>' +
      '<rect x="330" y="330" width="140" height="14" fill="#0d1014"/>' +
      '<path d="M180 300 L240 300 L230 380 L170 380 Z" fill="#111318"/>' +
      '<rect x="600" y="150" width="80" height="110" fill="#0a1012" stroke="#2a3440"/>' +
      '<rect x="608" y="158" width="64" height="94" fill="#0e1a1c"/>' +
      '<path d="M612 200 Q640 188 668 198" stroke="#22343a" fill="none"/>' +
      '<circle cx="400" cy="90" r="6" fill="#d9544f" opacity="0.7"/>' +
      '<circle cx="400" cy="90" r="18" fill="#d9544f" opacity="0.08"/>' +
      floorBase(pal);
  }

  function artBackroom(pal) {
    var monitors = "";
    [0, 1, 2, 3].forEach(function (i) {
      var x = 120 + (i % 2) * 150;
      var y = 110 + Math.floor(i / 2) * 110;
      monitors += '<rect x="' + x + '" y="' + y + '" width="130" height="92" fill="#0b0e0c" stroke="#2a362e"/>';
      if (i === 3) {
        monitors += '<rect x="' + (x + 8) + '" y="' + (y + 8) + '" width="114" height="68" fill="#0d1a12"/>' +
          '<circle cx="' + (x + 65) + '" cy="' + (y + 42) + '" r="16" fill="#1a2a20" stroke="#3f5a4b"/>';
      } else {
        monitors += '<rect x="' + (x + 8) + '" y="' + (y + 8) + '" width="114" height="68" fill="#0a120e"/>' +
          '<path d="M' + (x + 16) + ' ' + (y + 20) + ' L' + (x + 110) + ' ' + (y + 20) + '" stroke="#8fe3c0" stroke-opacity="0.1"/>';
      }
    });
    return '<rect x="0" y="80" width="800" height="240" fill="#0a0d0b"/>' + monitors +
      '<rect x="560" y="130" width="120" height="190" fill="#0c110e" stroke="#26342c"/>' +
      '<rect x="576" y="146" width="88" height="60" fill="#0a0f0c"/>' +
      '<circle cx="664" cy="230" r="5" fill="#8fa89a" opacity="0.6"/>' +
      '<rect x="580" y="322" width="180" height="50" fill="#121814" stroke="#223528"/>' +
      '<rect x="600" y="300" width="120" height="26" fill="#101713" stroke="#223528"/>' +
      '<path d="M470 330 L490 330 L480 260 L470 260 Z" fill="#1a221c"/>' +
      ceilingLights(pal) +
      floorBase(pal);
  }

  function artToilet(pal) {
    var tiles = "";
    for (var x = 0; x < 800; x += 80) tiles += '<path d="M' + x + ' 90 L' + x + ' 318" stroke="#1a2620" stroke-opacity="0.5"/>';
    for (var y = 90; y < 318; y += 60) tiles += '<path d="M0 ' + y + ' L800 ' + y + '" stroke="#1a2620" stroke-opacity="0.5"/>';
    return '<rect x="0" y="80" width="800" height="240" fill="#0b100d"/>' + tiles +
      '<rect x="120" y="140" width="220" height="110" fill="#0d1512" stroke="#2a3a30"/>' +
      '<rect x="128" y="148" width="204" height="94" fill="#101c18"/>' +
      '<path d="M128 220 Q200 200 332 216" stroke="#1e3028" fill="none"/>' +
      '<rect x="150" y="270" width="160" height="24" fill="#121a16" stroke="#2a3a30"/>' +
      '<rect x="210" y="254" width="40" height="18" fill="#0d1412" stroke="#2a3a30"/>' +
      '<rect x="470" y="120" width="200" height="200" fill="#0c110e" stroke="#243228"/>' +
      '<path d="M470 140 L670 140 M470 300 L670 300" stroke="#1d2a24"/>' +
      '<circle cx="640" cy="220" r="4" fill="#8fa89a" opacity="0.5"/>' +
      ceilingLights(pal) +
      floorBase(pal);
  }

  function artBasement(pal) {
    var shelves = "";
    [0, 1, 2].forEach(function (i) {
      var x = 420 + i * 130;
      shelves += '<rect x="' + x + '" y="120" width="104" height="200" fill="#0b0a08" stroke="#2a2318"/>';
      for (var row = 0; row < 4; row++) {
        shelves += '<path d="M' + x + ' ' + (152 + row * 42) + ' L' + (x + 104) + ' ' + (152 + row * 42) + '" stroke="#2a2318"/>';
        for (var t = 0; t < 4; t++) {
          shelves += '<rect x="' + (x + 8 + t * 24) + '" y="' + (134 + row * 42) + '" width="13" height="16" fill="#1a1710"/>';
        }
      }
    });
    return '<rect x="0" y="70" width="800" height="250" fill="#080705"/>' +
      '<path d="M0 320 L170 320 L170 180 L260 180 L260 320 L0 320 Z" fill="#0a0907"/>' +
      '<path d="M20 320 L20 300 L60 300 L60 280 L100 280 L100 260 L140 260 L140 240 L180 240 L180 220 L220 220" stroke="#2a2318" fill="none"/>' +
      shelves +
      '<rect x="270" y="130" width="110" height="180" fill="#0a0908" stroke="#2a2318"/>' +
      '<rect x="296" y="238" width="60" height="38" fill="#0d110d" stroke="#3a3a2a"/>' +
      '<circle cx="308" cy="256" r="3" fill="#c9a273" opacity="0.5"/>' +
      '<circle cx="326" cy="256" r="3" fill="#c9a273" opacity="0.5"/>' +
      '<circle cx="344" cy="256" r="3" fill="#c9a273" opacity="0.5"/>' +
      '<path d="M320 40 L320 70" stroke="#2a2318"/>' +
      '<circle cx="320" cy="80" r="10" fill="#d8b46a" opacity="0.25"/>' +
      '<path d="M320 90 L240 320 L400 320 Z" fill="#d8b46a" opacity="0.05"/>' +
      floorBase(pal);
  }

  function artManagerRoom(pal) {
    var blinds = "";
    for (var i = 0; i < 8; i++) blinds += '<path d="M520 ' + (100 + i * 18) + ' L740 ' + (100 + i * 18) + '" stroke="#3a3428"/>';
    return '<rect x="0" y="70" width="800" height="250" fill="#0c0a07"/>' +
      '<rect x="500" y="80" width="250" height="170" fill="#0e0c08" stroke="#2e2a1e"/>' + blinds +
      '<rect x="120" y="240" width="380" height="40" fill="#14110c" stroke="#3a3428"/>' +
      '<rect x="150" y="280" width="40" height="40" fill="#100e0a"/>' +
      '<rect x="420" y="280" width="40" height="40" fill="#100e0a"/>' +
      '<rect x="180" y="200" width="120" height="42" fill="#0d0b08" stroke="#3a3428"/>' +
      '<rect x="190" y="208" width="100" height="26" fill="#141810"/>' +
      '<rect x="330" y="214" width="80" height="26" fill="#1a1610" stroke="#3a3428"/>' +
      '<rect x="540" y="280" width="110" height="90" fill="#0f0d09" stroke="#3a3428"/>' +
      '<circle cx="620" cy="330" r="12" fill="#15120c" stroke="#3a3428"/>' +
      '<rect x="60" y="150" width="90" height="160" fill="#0e0c09" stroke="#2e2a1e"/>' +
      '<path d="M60 200 L150 200 M60 250 L150 250" stroke="#2e2a1e"/>' +
      ceilingLights(pal) +
      floorBase(pal);
  }

  function artIncinerator(pal) {
    return '<rect x="0" y="80" width="800" height="240" fill="#0b0806"/>' +
      '<rect x="420" y="150" width="220" height="170" fill="#0d0a07" stroke="#2e2018"/>' +
      '<rect x="450" y="200" width="120" height="80" fill="#1a0d05"/>' +
      '<rect x="460" y="210" width="100" height="60" fill="#e08050" opacity="0.35"/>' +
      '<path d="M470 260 Q500 230 520 258 Q545 226 560 260 L560 270 L470 270 Z" fill="#e08050" opacity="0.5"/>' +
      '<rect x="510" y="90" width="40" height="70" fill="#0d0a07" stroke="#2e2018"/>' +
      '<path d="M520 90 Q510 60 530 40" stroke="#5a4a3a" stroke-opacity="0.3" fill="none"/>' +
      '<path d="M0 320 L800 320" stroke="#1a1410"/>' +
      '<path d="M60 320 L60 260 M120 320 L120 260 M180 320 L180 260 M240 320 L240 260" stroke="#2a2018"/>' +
      '<path d="M40 270 L260 270 M40 300 L260 300" stroke="#2a2018"/>' +
      rainLines(20) +
      floorBase(pal);
  }

  function artGeneric(pal) {
    return '<rect x="0" y="90" width="800" height="230" fill="#0a0e0b"/>' +
      '<rect x="60" y="130" width="180" height="190" fill="#0b100d" stroke="#22302a"/>' +
      '<rect x="560" y="120" width="180" height="200" fill="#0b100d" stroke="#22302a"/>' +
      '<rect x="300" y="170" width="200" height="150" fill="#0d1210" stroke="#22302a"/>' +
      '<path d="M320 190 L480 190 M320 210 L462 210 M320 230 L470 230" stroke="' + pal.accent + '" stroke-opacity="0.16"/>' +
      '<circle cx="400" cy="90" r="6" fill="' + pal.accent + '" opacity="0.7"/>' +
      '<circle cx="400" cy="90" r="18" fill="' + pal.accent + '" opacity="0.08"/>' +
      ceilingLights(pal) +
      floorBase(pal);
  }

  var SCENE_ART = {
    parking: artParking,
    entrance: artEntrance,
    sales: artSales,
    register: artRegister,
    booth: artBooth,
    backroom: artBackroom,
    toilet: artToilet,
    basement: artBasement,
    managerRoom: artManagerRoom,
    incinerator: artIncinerator
  };

  function stageSvg(scene) {
    var pal = PALETTES[scene] || { top: "#0a0f0c", bottom: "#040605", accent: themeAccent() };
    var art = SCENE_ART[scene] || artGeneric;
    return '<svg class="stage-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<linearGradient id="stage-sky" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + pal.top + '"/>' +
      '<stop offset="1" stop-color="' + pal.bottom + '"/>' +
      '</linearGradient>' +
      '<radialGradient id="stage-glow" cx="0.5" cy="0.35" r="0.7">' +
      '<stop offset="0" stop-color="' + pal.accent + '" stop-opacity="0.16"/>' +
      '<stop offset="1" stop-color="' + pal.accent + '" stop-opacity="0"/>' +
      '</radialGradient>' +
      '</defs>' +
      '<rect width="800" height="450" fill="url(#stage-sky)"/>' +
      '<rect width="800" height="450" fill="url(#stage-glow)"/>' +
      art(pal) +
      '</svg>';
  }

  function sceneTable() {
    var source = content();
    var scenes = source && (source.scenes || source.SCENES);
    if (scenes && typeof scenes === "object" && !Array.isArray(scenes)) return scenes;
    return SCENES;
  }

  function sceneEntry(id) {
    var scenes = sceneTable();
    return scenes[id] || null;
  }

  function sceneName(id) {
    var entry = sceneEntry(id);
    if (entry && (entry.name || entry.title)) return safeText(entry.name || entry.title);
    return SCENES[id] ? SCENES[id].name : safeText(id);
  }

  function sceneLinks(id) {
    var entry = sceneEntry(id);
    if (entry) {
      if (Array.isArray(entry.links)) return entry.links;
      if (Array.isArray(entry.connections)) return entry.connections;
      if (Array.isArray(entry.exits)) return entry.exits;
    }
    return SCENES[id] ? SCENES[id].links : [];
  }

  function isIndoor(id) {
    var entry = sceneEntry(id);
    if (entry && typeof entry.indoor === "boolean") return entry.indoor;
    return id !== "parking" && id !== "incinerator";
  }
  function setSpeaker(name) {
    var box = $("speaker-name");
    var label = $("speaker-label");
    var textBox = $("text-box");
    if (!box || !label) return;
    if (!name) {
      box.hidden = true;
      label.textContent = "";
      if (textBox) textBox.style.setProperty("--speaker-color", "var(--accent)");
      return;
    }
    box.hidden = false;
    label.textContent = name;
    if (textBox) textBox.style.setProperty("--speaker-color", SPEAKER_COLORS[name] || "var(--accent)");
  }

  function pushLog(line) {
    if (!line || !line.text) return;
    uiLog.push({ speaker: line.speaker, text: line.text });
    if (uiLog.length > 300) uiLog.shift();
  }

  function showSequence(lines, done) {
    textQueue = (lines || []).slice();
    afterSequence = typeof done === "function" ? done : null;
    clearChoices();
    closePuzzle();
    hidePanels();
    nextLine();
  }

  function sameLineText(a, b) {
    var left = normalizeLine(a);
    var right = normalizeLine(b);
    return left.speaker === right.speaker && left.text === right.text;
  }

  function nextLine() {
    while (textQueue.length) {
      var candidate = textQueue.shift();
      if (waitingAdvance && typing.line && sameLineText(candidate, typing.line)) continue;
      showLine(candidate);
      return;
    }
    waitingAdvance = false;
    var callback = afterSequence;
    afterSequence = null;
    if (callback) callback();
  }

  function showLine(line) {
    var normalized = normalizeLine(line);
    setTextBusy(true);
    setSpeaker(normalized.speaker);
    pushLog(normalized);
    if (normalized.sfx) audio.play(normalized.sfx);
    typing.full = normalized.text;
    typing.shown = 0;
    typing.line = normalized;
    typing.active = true;
    typing.done = false;
    waitingAdvance = false;
    setText($("text-typed"), "");
    setText($("sr-live"), "");
    var caret = $("text-caret");
    if (caret) caret.classList.add("is-typing");
    var hint = $("advance-hint");
    if (hint) hint.classList.remove("visible");
    if (settings.instant || skipMode) {
      completeTyping();
      return;
    }
    scheduleChar();
  }

  function scheduleChar() {
    clearTimeout(typing.timer);
    var speed = clamp(Number(settings.textSpeed) || 30, 10, 120);
    typing.timer = setTimeout(function () {
      if (!typing.active) return;
      typing.shown += 1;
      setText($("text-typed"), typing.full.slice(0, typing.shown));
      if (typing.shown >= typing.full.length) completeTyping();
      else scheduleChar();
    }, speed);
  }

  function completeTyping() {
    clearTimeout(typing.timer);
    typing.shown = typing.full.length;
    typing.done = true;
    typing.active = false;
    setText($("text-typed"), typing.full);
    var caret = $("text-caret");
    if (caret) caret.classList.remove("is-typing");
    setTextBusy(false);
    waitingAdvance = true;
    var hint = $("advance-hint");
    if (hint) hint.classList.add("visible");
    if (skipMode || autoMode) scheduleAuto();
  }

  function scheduleAuto() {
    clearTimeout(autoTimer);
    if (!waitingAdvance) return;
    if (skipMode) autoTimer = setTimeout(advance, 130);
    else if (autoMode) autoTimer = setTimeout(advance, 1500);
  }

  function advance() {
    if (modalOpen() || panelOpen()) return;
    clearTimeout(autoTimer);
    if (typing.active && !typing.done) {
      completeTyping();
      return;
    }
    if (textQueue.length) {
      nextLine();
      return;
    }
    if (waitingAdvance) {
      waitingAdvance = false;
      var hint = $("advance-hint");
      if (hint) hint.classList.remove("visible");
      var callback = afterSequence;
      afterSequence = null;
      if (callback) callback();
    }
  }

  function setAuto(on) {
    autoMode = !!on;
    var button = $("btn-auto");
    if (button) button.setAttribute("aria-pressed", autoMode ? "true" : "false");
    clearTimeout(autoTimer);
    if (!autoMode) return;
    if (skipMode) setSkip(false);
    if (waitingAdvance) scheduleAuto();
  }

  function setSkip(on) {
    skipMode = !!on;
    var button = $("btn-skip");
    if (button) button.setAttribute("aria-pressed", skipMode ? "true" : "false");
    clearTimeout(autoTimer);
    if (!skipMode) return;
    if (autoMode) setAuto(false);
    if (typing.active) completeTyping();
    else if (waitingAdvance) scheduleAuto();
  }

  function stopPress() {
    clearTimeout(pressTimer);
    pressTimer = null;
    if (pressInterval) {
      clearInterval(pressInterval);
      pressInterval = null;
    }
  }

  function startPress(event) {
    if (event.button != null && event.button !== 0) return;
    if (isUiTarget(event.target) || panelOpen() || modalOpen()) return;
    pressFired = false;
    stopPress();
    pressTimer = setTimeout(function () {
      pressFired = true;
      if (typing.active) completeTyping();
      pressInterval = setInterval(function () {
        if (modalOpen() || choicesVisible()) {
          stopPress();
          return;
        }
        advance();
      }, 140);
    }, 350);
  }

  function isUiTarget(target) {
    if (!target || !target.closest) return false;
    return !!target.closest("button, a, input, select, textarea, label, [role='button'], #choices, #map-panel, #backlog, #inventory-panel, #puzzle-panel, #hud, #game-toolbar, #settings-modal");
  }

  function choicesVisible() {
    var box = $("choices");
    return !!(box && box.querySelector(".choice"));
  }

  function panelOpen() {
    var ids = ["map-panel", "backlog", "inventory-panel", "puzzle-panel"];
    for (var i = 0; i < ids.length; i++) {
      var element = $(ids[i]);
      if (element && !element.hidden) return true;
    }
    return false;
  }

  function modalOpen() {
    var modal = $("settings-modal");
    return !!(modal && !modal.hidden);
  }

  function contentActionTable() {
    var source = content();
    var table = source && (source.actions || source.ACTIONS);
    return table && typeof table === "object" ? table : null;
  }

  function findContentAction(id) {
    var table = contentActionTable();
    if (!table || !id) return null;
    if (Array.isArray(table)) {
      for (var i = 0; i < table.length; i++) {
        if (table[i] && safeText(table[i].id) === id) return table[i];
      }
      return null;
    }
    return Object.prototype.hasOwnProperty.call(table, id) ? table[id] : null;
  }

  function actionLabel(id) {
    var def = findContentAction(id);
    return def && def.label ? safeText(def.label) : safeText(id);
  }

  function actionDetail(id) {
    var def = findContentAction(id);
    return def && def.hint ? safeText(def.hint) : "";
  }

  function normalizeActions(raw) {
    if (!Array.isArray(raw)) {
      if (raw && Array.isArray(raw.actions)) raw = raw.actions;
      else return [];
    }
    var out = [];
    raw.forEach(function (entry, index) {
      if (typeof entry === "string") {
        var def = findContentAction(entry);
        out.push({ id: entry, label: actionLabel(entry), detail: actionDetail(entry), raw: def || entry });
        return;
      }
      if (!entry || typeof entry !== "object") return;
      var id = entry.id != null ? entry.id : (entry.actionId != null ? entry.actionId : (entry.key != null ? entry.key : "action_" + index));
      var contentDef = findContentAction(safeText(id));
      var rawEntry = contentDef ? assign({}, contentDef, entry) : entry;
      var label = entry.label != null ? entry.label : (contentDef && contentDef.label != null ? contentDef.label : (entry.name != null ? entry.name : (entry.text != null ? entry.text : id)));
      var detail = entry.detail != null ? entry.detail : (entry.hint != null ? entry.hint : (contentDef && contentDef.hint != null ? contentDef.hint : ""));
      out.push({ id: safeText(id), label: safeText(label), detail: safeText(detail), raw: rawEntry });
    });
    return out.filter(function (action) { return action.id; });
  }

  function clearChoices() {
    currentChoices = [];
    var box = $("choices");
    if (box) box.textContent = "";
  }

  function renderChoices(actions) {
    clearChoices();
    var box = $("choices");
    if (!box) return;
    currentChoices = actions || [];
    currentChoices.forEach(function (action, index) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "choice";
      button.setAttribute("data-action-id", action.id);
      if (index < 9) {
        button.setAttribute("data-index", String(index + 1));
        button.setAttribute("aria-keyshortcuts", String(index + 1));
      }
      var number = document.createElement("span");
      number.className = "choice-num";
      number.setAttribute("aria-hidden", "true");
      number.textContent = index < 9 ? String(index + 1) : "・";
      var label = document.createElement("span");
      label.className = "choice-label";
      label.textContent = action.label;
      button.appendChild(number);
      button.appendChild(label);
      if (action.detail) {
        var detail = document.createElement("span");
        detail.className = "choice-detail";
        detail.textContent = action.detail;
        button.appendChild(detail);
      }
      button.addEventListener("click", function () { chooseAction(action); });
      box.appendChild(button);
    });
    if (skipMode) setSkip(false);
    updatePuzzle(currentChoices);
  }

  function chooseAction(action) {
    if (!state || !action) return;
    if (action.id === "__end_night__") {
      finishNight();
      return;
    }
    setAuto(false);
    setSkip(false);
    clearChoices();
    closePuzzle();
    if (action.raw && typeof action.raw === "object" && (action.raw.sfx || action.raw.sound)) {
      audio.play(action.raw.sfx || action.raw.sound);
    }
    var result = callEngine("performAction", engineContext(), state, action.id);
    if (!lastCall.ok) {
      var reason = lastCall.error && lastCall.error.message ? lastCall.error.message : t("game.operateFailed");
      showSequence([normalizeLine(t("game.parenthesized", { text: reason }))], renderTurn);
      return;
    }
    applyResult(result);
  }

  var ERROR_KEYS = {
    requires: "errors.requires",
    phase: "errors.phase",
    "one-time": "errors.oneTime",
    "unknown-action": "errors.unknownAction",
    "invalid-state": "errors.invalidState",
    "not-connected": "errors.notConnected",
    "unknown-scene": "errors.unknownScene"
  };

  function errorMessage(code) {
    var key = safeText(code);
    if (ERROR_KEYS[key]) return t(ERROR_KEYS[key]);
    return key ? t("game.parenthesized", { text: key }) : t("errors.fallback");
  }

  function applyResult(result) {
    var nextState = extractState(result);
    if (nextState) state = nextState;
    if (result && (result.sfx || result.sound)) audio.play(result.sfx || result.sound);
    var ending = extractEnding(result);
    var lines = extractLines(result);
    if (result && result.ok === false) {
      ending = null;
      if (!lines.length) lines = [normalizeLine(errorMessage(result.error || result.message))];
    }
    var done = function () {
      if (ending) {
        showEnding(ending);
        return;
      }
      afterTurn();
    };
    if (lines.length) showSequence(lines, done);
    else done();
  }

  function afterTurn() {
    if (!state) return;
    renderScene();
    updateHud();
    renderMap();
    autoSave();
    if (nightOver()) {
      finishNight();
      return;
    }
    renderTurn();
  }

  function nightOver() {
    if (!state) return false;
    var target = engine();
    if (target && typeof target.isNightOver === "function") {
      var over = callEngine("isNightOver", state);
      if (typeof over === "boolean") return over;
    }
    var clock = typeof state.clock === "number" ? state.clock : 0;
    var turn = typeof state.turn === "number" ? state.turn : 0;
    return clock >= LATE_CLOCK || turn >= MAX_TURNS;
  }

  function renderTurn() {
    if (!state) return;
    renderScene();
    updateHud();
    renderMap();
    var raw = callEngine("availableActions", engineContext(), state);
    var actions = normalizeActions(raw);
    if (!actions.length && Array.isArray(state.choices)) actions = normalizeActions(state.choices);
    if (!actions.length) {
      if (nightOver() || (typeof state.clock === "number" && state.clock >= LATE_CLOCK)) {
        finishNight();
        return;
      }
      actions = [{ id: "__end_night__", label: t("game.endNight"), detail: t("game.nothingLeft"), raw: {} }];
    }
    renderChoices(actions);
  }

  function finishNight() {
    if (endingShown) return;
    clearChoices();
    closePuzzle();
    stopPress();
    clearTimeout(autoTimer);
    var result = callEngine("resolveNightEnding", engineContext(), state);
    var ending = extractEnding(result);
    if (!ending) {
      var raw = null;
      if (typeof result === "string") raw = result;
      else if (result && typeof result === "object") raw = result.endingId || result.id || result.ending;
      if (raw) ending = { id: normalizeEndingId(raw) };
    }
    if (!ending) ending = { id: "A" };
    showEnding(ending);
  }

  function showEnding(ending) {
    endingShown = true;
    setAuto(false);
    setSkip(false);
    hidePanels();
    closePuzzle();
    var id = normalizeEndingId(ending.id);
    var info = endingInfo(id);
    var title = ending.title || info.title;
    var body = joinParagraphs(ending.body || info.body);
    var hint = ending.hint || info.hint;
    setText($("ending-id"), id ? "END " + id : "END");
    setText($("ending-title"), title);
    setText($("ending-body"), body);
    setText($("ending-hint"), hint ? t("ending.hint", { hint: hint }) : "");
    recordSeenEnding(id);
    saveMeta();
    setScreen("ending");
    audio.setScene("ending");
    audio.play(id === "H" || id === "G" ? "chime" : "reverse");
  }

  function introLines() {
    var source = content();
    var raw = source && ((source.meta && source.meta.intro) || source.intro || (source.flow && source.flow.intro));
    if (!raw) return [];
    var lines = [];
    pushParagraphs(lines, raw);
    return lines;
  }

  function startNewGame() {
    setAuto(false);
    setSkip(false);
    hidePanels();
    closePuzzle();
    endingShown = false;
    var result = callEngine("createNewGame", engineContext());
    if (!lastCall.ok) {
      var startReason = lastCall.error && lastCall.error.message ? lastCall.error.message : t("fatal.reasonFallback");
      showFatal(t("fatal.start", { reason: startReason }));
      return;
    }
    var nextState = extractState(result);
    if (!nextState) {
      showFatal(t("fatal.noState"));
      return;
    }
    state = nextState;
    uiLog = [];
    enterGame();
    var lines = extractLines(result);
    if (!lines.length) lines = introLines();
    if (lines.length) showSequence(lines, renderTurn);
    else renderTurn();
  }

  function startNextNight() {
    setAuto(false);
    setSkip(false);
    hidePanels();
    closePuzzle();
    endingShown = false;
    var target = engine();
    var result;
    if (target && typeof target.startNextNight === "function" && target.startNextNight.length >= 3) {
      result = callEngine("startNextNight", engineContext(), meta, state && state.seed);
    } else {
      // 現行の startNextNight は ctx 非対応のため、ctx 対応の createNewGame で同等に開始する
      result = callEngine("createNewGame", engineContext(), state && state.seed, meta);
    }
    if (result && result.meta) meta = result.meta;
    saveMeta();
    var nextState = extractState(result);
    if (!nextState) {
      startNewGame();
      return;
    }
    state = nextState;
    uiLog = [];
    enterGame();
    var lines = extractLines(result);
    if (lines.length) showSequence(lines, renderTurn);
    else renderTurn();
  }

  function enterGame() {
    setScreen("game");
    hidePanels();
    closePuzzle();
    setTextBusy(true);
    setText($("text-typed"), "");
    setText($("sr-live"), "");
    setSpeaker("");
    renderScene(true);
    updateHud();
    renderMap();
  }
  function transitionStage(update) {
    var stage = $("stage");
    if (!stage || effectiveReduceMotion()) {
      update();
      return;
    }
    stage.classList.add("fade-out");
    setTimeout(function () {
      update();
      stage.classList.remove("fade-out");
      stage.classList.add("fade-in");
      setTimeout(function () { stage.classList.remove("fade-in"); }, 340);
    }, 300);
  }

  function renderScene(initial) {
    if (!state) return;
    var scene = safeText(state.scene || "entrance");
    var stage = $("stage");
    var previous = stage ? stage.getAttribute("data-scene") : "";
    var changed = !!previous && previous !== scene && !initial;
    var apply = function () {
      if (stage) {
        stage.setAttribute("data-scene", scene);
        stage.setAttribute("data-clock", String(state.clock != null ? state.clock : ""));
      }
      if (app) app.setAttribute("data-scene", scene);
      var bg = $("stage-bg");
      if (bg) bg.innerHTML = stageSvg(scene);
      setText($("osd-location"), sceneName(scene));
      updateClockText();
      if (changed && isIndoor(previous) && isIndoor(scene)) audio.play("door");
      audio.setScene(scene);
    };
    if (changed) transitionStage(apply);
    else apply();
  }

  function updateClockText() {
    var text = formatClock(state && state.clock);
    setText($("hud-clock"), text);
    setText($("osd-time"), text);
  }

  function updateHud() {
    if (!state) return;
    updateClockText();
    setText($("hud-turn"), (state.turn != null ? state.turn : 0) + " / " + MAX_TURNS);
    var corrosion = clamp(Number(state.corrosion) || 0, 0, 5);
    var meter = $("hud-corrosion");
    if (meter) {
      meter.setAttribute("aria-valuenow", String(corrosion));
      var pips = meter.querySelector(".corrosion-pips");
      if (pips) {
        pips.textContent = "";
        for (var i = 0; i < 5; i++) {
          var pip = document.createElement("span");
          pip.className = "pip" + (i < corrosion ? " on" : "");
          pip.textContent = i < corrosion ? "●" : "○";
          pips.appendChild(pip);
        }
      }
      var valueElement = meter.querySelector(".corrosion-value");
      if (valueElement) valueElement.textContent = corrosion + "/5";
    }
    var list = $("hud-items");
    if (list) {
      list.textContent = "";
      var items = Array.isArray(state.items) ? state.items : [];
      if (!items.length) {
        var empty = document.createElement("li");
        empty.className = "item-chip empty";
        empty.textContent = t("hud.none");
        list.appendChild(empty);
      } else {
        items.slice(0, 6).forEach(function (item) {
          var chip = document.createElement("li");
          chip.className = "item-chip";
          chip.textContent = itemName(item);
          list.appendChild(chip);
        });
      }
    }
    renderInventory();
  }

  function renderMap() {
    var list = $("map-list");
    if (!list) return;
    list.textContent = "";
    Object.keys(sceneTable()).forEach(function (id) {
      var current = !!(state && state.scene === id);
      var item = document.createElement("li");
      item.className = "map-item" + (current ? " current" : "");
      item.setAttribute("data-scene-id", id);
      var button = document.createElement("button");
      button.type = "button";
      button.className = "map-btn";
      var name = document.createElement("span");
      name.className = "map-name";
      name.textContent = sceneName(id);
      button.appendChild(name);
      var connected = state && sceneLinks(state.scene).indexOf(id) >= 0;
      var canMove = !current && connected && !!engine() && typeof engine().moveTo === "function";
      button.disabled = !canMove;
      if (current) {
        var mark = document.createElement("span");
        mark.className = "map-mark";
        mark.textContent = t("map.current");
        button.appendChild(mark);
      }
      button.addEventListener("click", function () {
        if (canMove) travelTo(id);
      });
      item.appendChild(button);
      list.appendChild(item);
    });
  }

  function travelTo(id) {
    if (!state) return;
    hidePanels();
    var result = callEngine("moveTo", engineContext(), state, id);
    if (!lastCall.ok) {
      toast(t("toast.moveFailed"));
      return;
    }
    applyResult(result);
  }

  function itemId(item) {
    if (item && typeof item === "object") {
      return safeText(item.id != null ? item.id : (item.key != null ? item.key : item.name));
    }
    return safeText(item);
  }

  function itemDef(item) {
    var source = content();
    var defs = source && (source.items || source.ITEMS);
    var id = itemId(item);
    if (!defs) return null;
    if (Array.isArray(defs)) {
      for (var i = 0; i < defs.length; i++) {
        if (defs[i] && safeText(defs[i].id) === id) return defs[i];
      }
      return null;
    }
    return defs[id] || null;
  }

  function itemName(item) {
    if (item && typeof item === "object" && item.name) return safeText(item.name);
    var def = itemDef(item);
    if (def && def.name) return safeText(def.name);
    return itemId(item);
  }

  function itemDescription(item) {
    if (item && typeof item === "object" && (item.description || item.desc)) return safeText(item.description || item.desc);
    var def = itemDef(item);
    return def ? safeText(def.description || def.desc || "") : "";
  }

  function renderInventory() {
    var list = $("inventory-list");
    if (!list) return;
    list.textContent = "";
    var items = state && Array.isArray(state.items) ? state.items : [];
    if (!items.length) {
      var empty = document.createElement("li");
      empty.className = "inventory-empty";
      empty.textContent = t("inventory.empty");
      list.appendChild(empty);
      return;
    }
    items.forEach(function (item) {
      var entry = document.createElement("li");
      entry.className = "inventory-item";
      var name = document.createElement("strong");
      name.textContent = itemName(item);
      entry.appendChild(name);
      var description = itemDescription(item);
      if (description) {
        var detail = document.createElement("span");
        detail.className = "inventory-desc";
        detail.textContent = description;
        entry.appendChild(detail);
      }
      list.appendChild(entry);
    });
  }

  function renderBacklog() {
    var list = $("backlog-list");
    if (!list) return;
    list.textContent = "";
    if (!uiLog.length) {
      var empty = document.createElement("li");
      empty.className = "backlog-empty";
      empty.textContent = t("backlog.empty");
      list.appendChild(empty);
    } else {
      uiLog.forEach(function (entry) {
        var item = document.createElement("li");
        item.className = "backlog-item";
        if (entry.speaker) {
          var speaker = document.createElement("span");
          speaker.className = "backlog-speaker";
          speaker.textContent = entry.speaker;
          item.appendChild(speaker);
        }
        var text = document.createElement("span");
        text.className = "backlog-text";
        text.textContent = entry.text;
        item.appendChild(text);
        list.appendChild(item);
      });
    }
    var panel = $("backlog");
    if (panel) panel.scrollTop = panel.scrollHeight;
  }

  function hidePanels() {
    ["map-panel", "backlog", "inventory-panel"].forEach(function (id) {
      var element = $(id);
      if (element) element.hidden = true;
    });
    var toggle = $("map-toggle");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }

  function toggleMap() {
    var panel = $("map-panel");
    if (!panel) return;
    var willOpen = panel.hidden;
    hidePanels();
    if (!willOpen) return;
    renderMap();
    panel.hidden = false;
    var toggle = $("map-toggle");
    if (toggle) toggle.setAttribute("aria-expanded", "true");
  }

  function toggleInventory() {
    var panel = $("inventory-panel");
    if (!panel) return;
    var willOpen = panel.hidden;
    hidePanels();
    if (!willOpen) return;
    renderInventory();
    panel.hidden = false;
  }

  function openBacklog() {
    var panel = $("backlog");
    if (!panel) return;
    hidePanels();
    renderBacklog();
    panel.hidden = false;
  }

  function makeButton(label, className, handler) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", handler);
    return button;
  }

  function findContentPuzzle(ref) {
    var source = content();
    var table = source && source.puzzles;
    if (!table || typeof table !== "object") return null;
    var spec = Object.prototype.hasOwnProperty.call(table, ref) ? table[ref] : null;
    return spec && typeof spec === "object" ? spec : null;
  }

  function describeContentPuzzle(spec, ref) {
    var type = "";
    if (Array.isArray(spec.targets) || spec.controls) type = "counter";
    else if (Array.isArray(spec.ledgerCards) || Array.isArray(spec.slips)) type = "ledger";
    else if (spec.footage || spec.dateNote) type = "camera";
    else if (spec.keypad || spec.answeringMachine) type = "keypad";
    return { type: type, title: safeText(spec.title), ref: ref, spec: spec };
  }

  function puzzleOf(action) {
    var raw = action && action.raw ? action.raw : action;
    if (!raw || typeof raw !== "object") return null;
    var ref = raw.puzzle != null ? raw.puzzle : raw.input;
    if (ref == null) return null;
    if (typeof ref === "string") {
      var spec = findContentPuzzle(ref);
      return spec ? describeContentPuzzle(spec, ref) : { type: ref };
    }
    if (typeof ref === "object") return ref;
    return null;
  }

  function closePuzzle() {
    var panel = $("puzzle-panel");
    if (panel) panel.hidden = true;
    var body = $("puzzle-body");
    if (body) body.textContent = "";
  }

  function updatePuzzle(actions) {
    var found = null;
    (actions || []).some(function (action) {
      var puzzle = puzzleOf(action);
      if (puzzle && ["counter", "keypad", "ledger", "camera"].indexOf(puzzle.type) >= 0) {
        found = { action: action, puzzle: puzzle };
        return true;
      }
      return false;
    });
    if (!found) {
      closePuzzle();
      return;
    }
    renderPuzzle(found.action, found.puzzle);
  }

  function renderPuzzle(action, puzzle) {
    var panel = $("puzzle-panel");
    var body = $("puzzle-body");
    if (!panel || !body) return;
    panel.hidden = false;
    setText($("puzzle-title"), puzzle.title || action.label || t("puzzle.input"));
    body.textContent = "";
    if (puzzle.type === "counter") buildCounterPuzzle(body, action, puzzle);
    else if (puzzle.type === "keypad") buildKeypadPuzzle(body, action, puzzle);
    else if (puzzle.type === "ledger") buildLedgerPuzzle(body, action, puzzle);
    else if (puzzle.type === "camera") buildCameraPuzzle(body, action, puzzle);
  }

  function appendParagraphList(parent, value, className) {
    if (value == null) return;
    var list = Array.isArray(value) ? value : [value];
    var valid = list.filter(function (entry) { return typeof entry === "string" && entry.length > 0; });
    if (!valid.length) return;
    var box = document.createElement("div");
    box.className = className || "puzzle-memo";
    valid.forEach(function (entry) {
      var paragraph = document.createElement("p");
      paragraph.textContent = entry;
      box.appendChild(paragraph);
    });
    parent.appendChild(box);
  }

  function buildCounterPuzzle(body, action, puzzle) {
    var spec = puzzle.spec;
    if (spec) {
      var current = state ? state.tapePos : 0;
      var display = document.createElement("div");
      display.className = "counter-display";
      display.textContent = formatTapeTime(current);
      display.setAttribute("aria-label", t("puzzle.tapeCounter", { value: formatTapeTime(current) }));
      body.appendChild(display);
      var targets = Array.isArray(spec.targets) ? spec.targets : [];
      if (targets.length) {
        var progress = state && state.flags ? clamp(Number(state.flags.f_tape) || 0, 0, targets.length) : 0;
        var targetLine = document.createElement("p");
        targetLine.className = "puzzle-target";
        targetLine.textContent = t("puzzle.targetProgress", {
          index: Math.min(progress + 1, targets.length),
          total: targets.length,
          value: safeText(targets[Math.min(progress, targets.length - 1)])
        });
        body.appendChild(targetLine);
      }
      appendParagraphList(body, spec.memo, "puzzle-memo");
      var localValue = Math.max(0, Math.floor(Number(current) || 0));
      var shiftCounter = function (delta) {
        localValue = Math.max(0, localValue + delta);
        display.textContent = formatTapeTime(localValue);
        display.setAttribute("aria-label", t("puzzle.tapeCounter", { value: formatTapeTime(localValue) }));
      };
      var controls = document.createElement("div");
      controls.className = "puzzle-controls";
      controls.appendChild(makeButton(t("puzzle.rewindMin"), "btn btn-small", function () { shiftCounter(-60); }));
      controls.appendChild(makeButton(t("puzzle.forwardMin"), "btn btn-small", function () { shiftCounter(60); }));
      controls.appendChild(makeButton(t("puzzle.rewind10"), "btn btn-small", function () { shiftCounter(-10); }));
      controls.appendChild(makeButton(t("puzzle.forward10"), "btn btn-small", function () { shiftCounter(10); }));
      controls.appendChild(makeButton(t("puzzle.rewind1"), "btn btn-small", function () { shiftCounter(-1); }));
      controls.appendChild(makeButton(t("puzzle.forward1"), "btn btn-small", function () { shiftCounter(1); }));
      controls.appendChild(makeButton(t("puzzle.checkCounter"), "btn btn-small btn-primary", function () {
        dispatchPuzzle(action, action.id, { op: "check", value: formatTapeTime(localValue) });
      }));
      body.appendChild(controls);
      return;
    }
    var display = document.createElement("div");
    display.className = "counter-display";
    display.textContent = safeText(puzzle.value != null ? puzzle.value : "--:--:--");
    body.appendChild(display);
    if (puzzle.target != null) {
      var target = document.createElement("p");
      target.className = "puzzle-target";
      target.textContent = t("puzzle.target", { value: safeText(puzzle.target) });
      body.appendChild(target);
    }
    var controls = document.createElement("div");
    controls.className = "puzzle-controls";
    var actions = puzzle.actions || {};
    if (actions.rew) controls.appendChild(makeButton(t("puzzle.rewind"), "btn btn-small", function () { dispatchPuzzle(action, actions.rew); }));
    if (actions.ff) controls.appendChild(makeButton(t("puzzle.forward"), "btn btn-small", function () { dispatchPuzzle(action, actions.ff); }));
    if (actions.submit) controls.appendChild(makeButton(t("puzzle.submit"), "btn btn-small btn-primary", function () { dispatchPuzzle(action, actions.submit); }));
    body.appendChild(controls);
  }

  function buildKeypadPuzzle(body, action, puzzle) {
    var spec = puzzle.spec;
    if (spec) appendParagraphList(body, spec.keypad && spec.keypad.prompt, "puzzle-memo");
    var length = clamp(Number(puzzle.length) || 4, 1, 8);
    var entry = "";
    var display = document.createElement("div");
    display.className = "keypad-display";
    display.textContent = Array(length + 1).join("-");
    body.appendChild(display);
    var pad = document.createElement("div");
    pad.className = "keypad";
    ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0"].forEach(function (digit) {
      pad.appendChild(makeButton(digit, "keypad-key", function () {
        if (entry.length >= length) return;
        entry += digit;
        display.textContent = entry + Array(length - entry.length + 1).join("-");
        if (!spec && entry.length === length && puzzle.actions && puzzle.actions.submit) {
          dispatchPuzzle(action, puzzle.actions.submit, entry);
        }
      }));
    });
    pad.appendChild(makeButton(t("puzzle.clear"), "keypad-key keypad-key-wide", function () {
      entry = "";
      display.textContent = Array(length + 1).join("-");
    }));
    var submit = document.createElement("button");
    submit.type = "button";
    submit.className = "keypad-key keypad-key-wide keypad-enter";
    submit.textContent = t("puzzle.submit");
    submit.addEventListener("click", function () {
      if (entry.length !== length) {
        display.classList.add("shake-error");
        setTimeout(function () { display.classList.remove("shake-error"); }, 400);
        return;
      }
      if (spec) dispatchPuzzle(action, action.id, { code: entry });
      else dispatchPuzzle(action, (puzzle.actions && puzzle.actions.submit) || action.id, entry);
    });
    pad.appendChild(submit);
    body.appendChild(pad);
    if (!spec && puzzle.hint) {
      var hint = document.createElement("p");
      hint.className = "puzzle-hint";
      hint.textContent = safeText(puzzle.hint);
      body.appendChild(hint);
    }
  }

  function buildLedgerPuzzle(body, action, puzzle) {
    var spec = puzzle.spec;
    if (spec) {
      var cards = Array.isArray(spec.ledgerCards) ? spec.ledgerCards : [];
      appendParagraphList(body, spec.hint, "puzzle-memo");
      if (!cards.length) {
        var none = document.createElement("p");
        none.className = "puzzle-hint";
        none.textContent = t("puzzle.noCards");
        body.appendChild(none);
        return;
      }
      var cardList = document.createElement("div");
      cardList.className = "ledger-list";
      cards.forEach(function (card, index) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "ledger-entry";
        button.setAttribute("data-entry-index", String(index));
        var name = document.createElement("span");
        name.className = "ledger-name";
        name.textContent = safeText(card.name || t("puzzle.member", { member: safeText(card.member) }));
        button.appendChild(name);
        var detail = document.createElement("span");
        detail.className = "ledger-detail";
        detail.textContent = t("puzzle.memberPhone", {
          member: safeText(card.member),
          phone: card.phone ? safeText(card.phone) : t("puzzle.phoneNone")
        });
        button.appendChild(detail);
        button.addEventListener("click", function () { dispatchPuzzle(action, action.id, { memberId: card.member }); });
        cardList.appendChild(button);
      });
      body.appendChild(cardList);
      return;
    }
    var entries = Array.isArray(puzzle.entries) ? puzzle.entries : [];
    if (!entries.length) {
      var empty = document.createElement("p");
      empty.className = "puzzle-hint";
      empty.textContent = t("puzzle.noLedger");
      body.appendChild(empty);
      return;
    }
    var list = document.createElement("div");
    list.className = "ledger-list";
    entries.forEach(function (entry, index) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "ledger-entry";
      button.setAttribute("data-entry-index", String(index));
      var name = document.createElement("span");
      name.className = "ledger-name";
      name.textContent = safeText(entry.label || entry.name || t("puzzle.member", { member: index + 1 }));
      button.appendChild(name);
      var detail = document.createElement("span");
      detail.className = "ledger-detail";
      detail.textContent = safeText(entry.detail || entry.value || "");
      button.appendChild(detail);
      button.addEventListener("click", function () {
        dispatchPuzzle(action, entry.action || action.id, entry.value != null ? entry.value : entry.id);
      });
      list.appendChild(button);
    });
    body.appendChild(list);
    if (puzzle.hint) {
      var hint = document.createElement("p");
      hint.className = "puzzle-hint";
      hint.textContent = safeText(puzzle.hint);
      body.appendChild(hint);
    }
  }

  function buildCameraPuzzle(body, action, puzzle) {
    var spec = puzzle.spec;
    if (spec) {
      appendParagraphList(body, spec.dateNote, "puzzle-memo");
      var footage = spec.footage && typeof spec.footage === "object" ? spec.footage : {};
      var keys = Object.keys(footage);
      var controls = document.createElement("div");
      controls.className = "puzzle-controls";
      keys.forEach(function (key) {
        controls.appendChild(makeButton(t("puzzle.forwardAt", { time: key }), "btn btn-small", function () { dispatchPuzzle(action, action.id, { at: key }); }));
      });
      body.appendChild(controls);
      if (!keys.length) {
        var empty = document.createElement("p");
        empty.className = "puzzle-hint";
        empty.textContent = t("puzzle.noFootage");
        body.appendChild(empty);
      }
      return;
    }
    var max = Math.max(1, Number(puzzle.max) || 240);
    var display = document.createElement("div");
    display.className = "camera-display";
    var range = document.createElement("input");
    range.type = "range";
    range.min = "0";
    range.max = String(max);
    range.step = "1";
    range.value = String(clamp(Number(puzzle.value) || 0, 0, max));
    range.className = "camera-range";
    range.setAttribute("aria-label", t("puzzle.cameraTime"));
    display.textContent = formatCameraTime(Number(range.value));
    body.appendChild(display);
    body.appendChild(range);
    var marks = document.createElement("div");
    marks.className = "camera-marks";
    (Array.isArray(puzzle.marks) ? puzzle.marks : []).forEach(function (mark) {
      var label = document.createElement("span");
      label.className = "camera-mark";
      label.textContent = safeText(mark.label || formatCameraTime(Number(mark.at) || 0));
      marks.appendChild(label);
    });
    body.appendChild(marks);
    range.addEventListener("input", function () {
      display.textContent = formatCameraTime(Number(range.value));
    });
    var controls = document.createElement("div");
    controls.className = "puzzle-controls";
    var ff = puzzle.actions && puzzle.actions.ff;
    controls.appendChild(makeButton(t("puzzle.forward"), "btn btn-small", function () {
      if (ff) {
        dispatchPuzzle(action, ff);
      } else {
        range.value = String(Math.min(max, Number(range.value) + 30));
        display.textContent = formatCameraTime(Number(range.value));
      }
    }));
    controls.appendChild(makeButton(t("puzzle.submitAt"), "btn btn-small btn-primary", function () {
      dispatchPuzzle(action, (puzzle.actions && puzzle.actions.submit) || action.id, Number(range.value));
    }));
    body.appendChild(controls);
  }

  function dispatchPuzzle(action, actionId, value) {
    var id = actionId || (action && action.id);
    if (!id) return;
    clearChoices();
    closePuzzle();
    var target = engine();
    var result;
    if (target && typeof target.submitPuzzle === "function") result = callEngine("submitPuzzle", engineContext(), state, id, value);
    else result = callEngine("performAction", engineContext(), state, id, value);
    if (!lastCall.ok) {
      showSequence([normalizeLine(t("puzzle.rejected"))], renderTurn);
      return;
    }
    applyResult(result);
  }
  function setScreen(name) {
    var screens = { title: "screen-title", game: "screen-game", ending: "screen-ending", gallery: "screen-gallery", save: "screen-save" };
    Object.keys(screens).forEach(function (key) {
      var element = $(screens[key]);
      if (element) element.hidden = key !== name;
    });
    if (app) app.setAttribute("data-screen", name);
    if (name !== "game") {
      hidePanels();
      closePuzzle();
    }
  }

  function currentScreen() {
    return app ? app.getAttribute("data-screen") : "title";
  }

  function endingSource() {
    var source = content();
    var raw = source && (source.endings || source.ENDINGS);
    if (!raw) return {};
    if (Array.isArray(raw)) {
      var map = {};
      raw.forEach(function (entry) {
        if (entry && entry.id) map[safeText(entry.id)] = entry;
      });
      return map;
    }
    return raw;
  }

  function endingIds() {
    var ids = [];
    var source = endingSource();
    Object.keys(source || {}).forEach(function (key) {
      var id = normalizeEndingId(key);
      if (id && ids.indexOf(id) < 0) ids.push(id);
    });
    if (!ids.length) {
      ENDING_LETTERS.forEach(function (letter) { ids.push(letter); });
    }
    return ids.sort();
  }

  function endingInfo(id) {
    var key = normalizeEndingId(id);
    var source = endingSource();
    var info = source[key] || source["END-" + key] || source["END_" + key] || source[id] || {};
    return {
      id: key,
      title: safeText(info.title || info.name || t("ending.fallback", { id: key })),
      body: joinParagraphs(info.body || info.text || info.summary || ""),
      hint: safeText(info.hint || "")
    };
  }

  function renderTitleHero() {
    var game = currentGame();
    var titles = game.title || {};
    var title = localized(titles);
    var main = document.querySelector("#game-title .game-title-main");
    if (main) {
      main.textContent = title;
      main.setAttribute("data-text", title);
    }
    var sub = document.querySelector("#game-title .game-title-sub");
    if (sub) {
      sub.textContent = safeText(currentLanguage() === "ja" ? titles.en : titles.ja);
    }
    var kicker = document.querySelector(".title-kicker");
    if (kicker) kicker.textContent = "VHS HORROR / TAPE " + pad2(Number(game.order) || 1);
    setText($("title-tagline"), localized(game.tagline));
    var source = content();
    var desc = "";
    if (source && source.meta) {
      if (Array.isArray(source.meta.intro) && source.meta.intro.length) desc = safeText(source.meta.intro[0]);
      else if (source.meta.subtitle) desc = safeText(source.meta.subtitle);
    }
    if (!desc) desc = localized(game.tagline);
    setText($("title-desc"), desc);
    try {
      document.title = title + " | VHS HORROR";
    } catch (err) {
      /* タイトル変更の失敗で進行を止めない */
    }
  }

  function renderGameCards() {
    var box = $("title-games");
    if (!box) return;
    box.textContent = "";
    gameList().forEach(function (game) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "game-card";
      button.setAttribute("data-game-id", game.id);
      button.setAttribute("aria-pressed", game.id === settings.gameId ? "true" : "false");
      if (game.theme && game.theme.accent) button.style.setProperty("--card-accent", game.theme.accent);
      var title = document.createElement("span");
      title.className = "game-card-title";
      title.textContent = localized(game.title);
      button.appendChild(title);
      var tagline = document.createElement("span");
      tagline.className = "game-card-tagline";
      tagline.textContent = localized(game.tagline);
      button.appendChild(tagline);
      box.appendChild(button);
    });
  }

  function renderLanguageButtons() {
    var buttons = document.querySelectorAll("#title-lang [data-lang]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.setAttribute("aria-pressed", button.getAttribute("data-lang") === currentLanguage() ? "true" : "false");
    });
  }

  function renderTitle() {
    renderTitleHero();
    renderGameCards();
    renderLanguageButtons();
    var latest = latestSlot();
    var continueButton = $("btn-continue");
    if (continueButton) continueButton.disabled = !latest;
    var info = $("title-save-info");
    if (info) {
      if (latest) info.textContent = t("title.continueInfo", { summary: slotSummary(latest.data), date: formatSavedAt(latest.data.savedAt) });
      else info.textContent = t("title.noSave");
    }
    var collection = $("title-collection");
    if (collection) {
      var seen = Object.keys(seenEndingSet()).length;
      collection.textContent = t("title.collection", { seen: seen, total: endingIds().length });
    }
  }

  function openGallery() {
    renderGallery();
    setScreen("gallery");
    audio.setScene("gallery");
  }

  function renderGallery() {
    var list = $("gallery-list");
    if (!list) return;
    list.textContent = "";
    var seen = seenEndingSet();
    endingIds().forEach(function (id) {
      var info = endingInfo(id);
      var gained = !!seen[id];
      var button = document.createElement("button");
      button.type = "button";
      button.className = "gallery-item" + (gained ? " seen" : " locked");
      button.setAttribute("data-ending-id", id);
      button.setAttribute("aria-label", gained ? info.title : t("gallery.lockedAria", { id: id }));
      var tag = document.createElement("span");
      tag.className = "gallery-tag";
      tag.textContent = "END " + id;
      var title = document.createElement("span");
      title.className = "gallery-title";
      title.textContent = gained ? info.title : "???";
      button.appendChild(tag);
      button.appendChild(title);
      if (!gained && info.hint) {
        var hint = document.createElement("span");
        hint.className = "gallery-hint";
        hint.textContent = info.hint;
        button.appendChild(hint);
      }
      button.addEventListener("click", function () { showGalleryDetail(id); });
      list.appendChild(button);
    });
    setText($("gallery-detail"), "");
  }

  function showGalleryDetail(id) {
    var detail = $("gallery-detail");
    if (!detail) return;
    var seen = seenEndingSet();
    var info = endingInfo(id);
    detail.textContent = "";
    var heading = document.createElement("h3");
    heading.textContent = "END " + info.id;
    detail.appendChild(heading);
    if (!seen[id]) {
      var locked = document.createElement("p");
      locked.className = "gallery-locked";
      locked.textContent = t("gallery.lockedDetail") + (info.hint ? t("ending.hint", { hint: info.hint }) : "");
      detail.appendChild(locked);
      return;
    }
    var title = document.createElement("p");
    title.className = "gallery-detail-title";
    title.textContent = info.title;
    detail.appendChild(title);
    var body = document.createElement("p");
    body.className = "gallery-detail-body";
    body.textContent = info.body;
    detail.appendChild(body);
  }

  function openSave(mode) {
    saveMode = mode || "load";
    saveReturnScreen = currentScreen() === "game" ? "game" : "title";
    setText($("save-mode-label"), saveMode === "save" ? t("save.modeSave") : t("save.modeLoad"));
    renderSlots();
    setScreen("save");
    audio.setScene("save");
  }

  function renderSlots() {
    var box = $("save-slots");
    if (!box) return;
    box.textContent = "";
    SAVE_SLOTS.forEach(function (slot) {
      var data = readSlot(slot);
      var card = document.createElement("article");
      card.className = "save-slot";
      card.setAttribute("data-slot", String(slot));
      var head = document.createElement("div");
      head.className = "save-slot-head";
      var name = document.createElement("h3");
      name.textContent = slot === "auto" ? t("save.auto") : t("save.slot", { slot: slot });
      head.appendChild(name);
      var badge = document.createElement("span");
      badge.className = "save-slot-badge";
      badge.textContent = data ? t("save.badgeOn") : t("save.badgeOff");
      head.appendChild(badge);
      card.appendChild(head);
      var info = document.createElement("p");
      info.className = "save-slot-info";
      info.textContent = data ? slotSummary(data) + " ・ " + formatSavedAt(data.savedAt) : t("save.noRecord");
      card.appendChild(info);
      var actions = document.createElement("div");
      actions.className = "save-slot-actions";
      if (saveMode === "save" && slot !== "auto") {
        actions.appendChild(makeButton(t("save.action"), "btn btn-small", function () {
          if (writeSlot(slot)) {
            renderSlots();
            renderTitle();
            toast(t("save.savedToast", { slot: slot }));
          }
        }));
      }
      if (data) {
        actions.appendChild(makeButton(t("save.load"), "btn btn-small", function () { loadSlot(slot); }));
      }
      if (data && slot !== "auto") {
        actions.appendChild(makeButton(t("save.delete"), "btn btn-small btn-danger", function () {
          if (!window.confirm(t("save.deleteConfirm", { slot: slot }))) return;
          removeSave(slot);
          renderSlots();
          renderTitle();
          toast(t("save.deletedToast"));
        }));
      }
      card.appendChild(actions);
      box.appendChild(card);
    });
  }

  function loadSlot(slot) {
    var data = readSlot(slot);
    if (!data) {
      toast(t("save.noRecordToast"));
      return;
    }
    state = data.state;
    uiLog = [];
    endingShown = false;
    setAuto(false);
    setSkip(false);
    hidePanels();
    closePuzzle();
    setScreen("game");
    renderScene(true);
    updateHud();
    renderMap();
    showSequence([normalizeLine(t("game.loaded"))], renderTurn);
  }

  function returnToTitle() {
    clearTimeout(autoTimer);
    setAuto(false);
    setSkip(false);
    stopPress();
    hidePanels();
    closePuzzle();
    renderTitle();
    renderGallery();
    setScreen("title");
    audio.setScene("title");
  }

  function setLanguage(lang) {
    var next = LANGUAGES.indexOf(lang) >= 0 ? lang : DEFAULT_LANGUAGE;
    if (next === settings.language) return;
    settings.language = next;
    saveSettings();
    applySettings();
    renderTitle();
    renderGallery();
    if (state && currentScreen() === "game") {
      renderScene();
      updateHud();
      renderMap();
      if (choicesVisible() && !panelOpen()) renderTurn();
    }
    toast(t("toast.language"), 1600);
  }

  function setGame(id) {
    var entry = gameEntry(id);
    if (!entry || id === settings.gameId) return;
    if (state && !endingShown && !writeSlot("auto")) {
      if (!window.confirm(t("save.switchConfirm"))) return;
    }
    state = null;
    uiLog = [];
    endingShown = false;
    settings.gameId = id;
    saveSettings();
    meta = loadMeta();
    if (app) app.setAttribute("data-game", id);
    applySettings();
    renderTitle();
    renderGallery();
    setScreen("title");
    audio.setScene("title");
  }

  function openSettings() {
    var modal = $("settings-modal");
    if (!modal || !modal.hidden) return;
    settingsReturnScreen = currentScreen() || "title";
    settingsReturnFocus = document.activeElement;
    if (app) app.setAttribute("data-screen", "settings");
    modal.hidden = false;
    setBackgroundInert(true);
    syncSettingsControls();
    var first = $("set-text-speed");
    if (first) first.focus();
  }

  function closeSettings() {
    var modal = $("settings-modal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (app) app.setAttribute("data-screen", settingsReturnScreen || "title");
    setBackgroundInert(false);
    if (settingsReturnFocus && settingsReturnFocus.focus) settingsReturnFocus.focus();
  }

  function setBackgroundInert(on) {
    Array.prototype.forEach.call(document.querySelectorAll("#app > .screen"), function (element) {
      if (on) {
        element.setAttribute("aria-hidden", "true");
        if ("inert" in element) element.inert = true;
      } else {
        element.removeAttribute("aria-hidden");
        if ("inert" in element) element.inert = false;
      }
    });
  }

  function trapTab(event, container) {
    if (!container) return;
    var nodes = container.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
    var list = Array.prototype.filter.call(nodes, function (node) {
      return !node.disabled && node.offsetParent !== null;
    });
    if (!list.length) return;
    var first = list[0];
    var last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function toast(message, duration) {
    var element = $("toast");
    if (!element) return;
    element.textContent = message;
    element.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { element.hidden = true; }, duration || 2400);
  }

  function showFatal(message) {
    toast(message, 6000);
    if (window.console && console.error) console.error("[return-deadline]", message);
  }

  function handleKeydown(event) {
    if (event.defaultPrevented) return;
    var key = event.key;
    if (modalOpen()) {
      if (key === "Escape") {
        event.preventDefault();
        closeSettings();
        return;
      }
      if (key === "Tab") {
        trapTab(event, $("settings-modal"));
        return;
      }
      return;
    }
    if (key === "Escape") {
      if (panelOpen()) {
        event.preventDefault();
        hidePanels();
        closePuzzle();
      }
      return;
    }
    if (key === "m" || key === "M") {
      if (currentScreen() === "game") {
        event.preventDefault();
        toggleMap();
      }
      return;
    }
    if (key === "i" || key === "I") {
      if (currentScreen() === "game") {
        event.preventDefault();
        toggleInventory();
      }
      return;
    }
    if (currentScreen() !== "game") return;
    if (panelOpen()) return;
    if (/^[1-9]$/.test(key)) {
      var button = document.querySelector('#choices .choice[data-index="' + key + '"]');
      if (button) {
        event.preventDefault();
        button.click();
      }
      return;
    }
    if (key === "Enter" || key === " " || key === "Spacebar") {
      var target = event.target;
      if (target && target.closest && target.closest("button, a, input, select, textarea")) return;
      event.preventDefault();
      advance();
    }
  }

  function onAdvanceClick(event) {
    if (pressFired) {
      pressFired = false;
      return;
    }
    if (isUiTarget(event.target) || panelOpen() || modalOpen()) return;
    advance();
  }

  function on(id, type, handler) {
    var element = $(id);
    if (element) element.addEventListener(type, handler);
  }

  function bindEvents() {
    on("btn-new-game", "click", startNewGame);
    on("btn-continue", "click", function () {
      var latest = latestSlot();
      if (latest) loadSlot(latest.slot);
    });
    on("btn-gallery", "click", openGallery);
    on("btn-title-settings", "click", openSettings);
    on("btn-lang-ja", "click", function () { setLanguage("ja"); });
    on("btn-lang-en", "click", function () { setLanguage("en"); });
    var gamesBox = $("title-games");
    if (gamesBox) {
      gamesBox.addEventListener("click", function (event) {
        var target = event.target && event.target.closest ? event.target.closest("button[data-game-id]") : null;
        if (target) setGame(target.getAttribute("data-game-id"));
      });
    }
    on("btn-settings", "click", openSettings);
    on("settings-close", "click", closeSettings);
    on("settings-done", "click", closeSettings);
    on("settings-reset", "click", resetSettings);
    on("btn-next-night", "click", startNextNight);
    on("btn-ending-title", "click", returnToTitle);
    on("btn-gallery-back", "click", returnToTitle);
    on("btn-save-back", "click", function () {
      setScreen(saveReturnScreen === "game" && state ? "game" : "title");
    });
    on("btn-save", "click", function () { openSave("save"); });
    on("btn-menu", "click", returnToTitle);
    on("map-toggle", "click", toggleMap);
    on("map-close", "click", hidePanels);
    on("backlog-close", "click", hidePanels);
    on("inventory-close", "click", hidePanels);
    on("puzzle-close", "click", closePuzzle);
    on("btn-skip", "click", function () { setSkip(!skipMode); });
    on("btn-auto", "click", function () { setAuto(!autoMode); });
    on("btn-backlog", "click", openBacklog);

    var stage = $("stage");
    if (stage) {
      stage.addEventListener("click", onAdvanceClick);
      stage.addEventListener("pointerdown", startPress);
      ["pointerup", "pointercancel", "pointerleave"].forEach(function (type) {
        stage.addEventListener(type, stopPress);
      });
    }
    var textBox = $("text-box");
    if (textBox) {
      textBox.addEventListener("click", onAdvanceClick);
      textBox.addEventListener("pointerdown", startPress);
      ["pointerup", "pointercancel", "pointerleave"].forEach(function (type) {
        textBox.addEventListener(type, stopPress);
      });
    }

    on("set-language", "change", function (event) {
      setLanguage(event.target.value);
    });
    on("set-text-speed", "input", function (event) {
      settings.textSpeed = clamp(Number(event.target.value) || 30, 10, 100);
      saveSettings();
      syncSettingsControls();
    });
    on("set-instant", "change", function (event) {
      settings.instant = !!event.target.checked;
      saveSettings();
      syncSettingsControls();
    });
    on("set-volume", "input", function (event) {
      settings.volume = clamp(Number(event.target.value) || 0, 0, 100);
      saveSettings();
      audio.applySettings();
      syncSettingsControls();
    });
    on("set-mute", "change", function (event) {
      settings.muted = !!event.target.checked;
      saveSettings();
      audio.applySettings();
      syncSettingsControls();
    });
    on("set-font-size", "input", function (event) {
      settings.fontSize = clamp(Number(event.target.value) || 100, 80, 140);
      saveSettings();
      applySettings();
    });
    on("set-dim", "change", function (event) {
      settings.dim = !!event.target.checked;
      saveSettings();
      applySettings();
    });
    on("set-reduced-motion", "change", function (event) {
      settings.reducedMotion = !!event.target.checked;
      saveSettings();
      applySettings();
    });
    on("set-contrast", "change", function (event) {
      settings.highContrast = !!event.target.checked;
      saveSettings();
      applySettings();
    });

    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("pointerdown", audio.unlock, { once: true });
    document.addEventListener("keydown", audio.unlock, { once: true });

    try {
      var query = window.matchMedia("(prefers-reduced-motion: reduce)");
      if (query && query.addEventListener) query.addEventListener("change", applySettings);
      else if (query && query.addListener) query.addListener(applySettings);
    } catch (err) {
      if (window.console && console.warn) console.warn("[return-deadline] matchMedia unavailable", err);
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden && state && !endingShown) writeSlot("auto");
    });
    window.addEventListener("pagehide", function () {
      if (state && !endingShown) writeSlot("auto");
    });
  }

  function init() {
    app = $("app");
    if (!app) return;
    app.setAttribute("data-game", settings.gameId || DEFAULT_GAME_ID);
    var textBody = $("text-body");
    if (textBody) textBody.removeAttribute("aria-hidden");
    var speakerName = $("speaker-name");
    if (speakerName) speakerName.removeAttribute("aria-hidden");
    var caret = $("text-caret");
    if (caret) caret.setAttribute("aria-hidden", "true");
    setTextBusy(false);
    meta = loadMeta();
    bindEvents();
    applySettings();
    renderTitle();
    renderGallery();
    setScreen("title");
    audio.setScene("title");
    window.RETURN_DEADLINE_UI = {
      version: 1,
      getState: function () { return state; },
      getSettings: function () { return assign({}, settings); },
      getGameId: function () { return settings.gameId; },
      getLanguage: currentLanguage,
      getGameList: gameList,
      getContent: content,
      setGame: setGame,
      setLanguage: setLanguage,
      advance: advance,
      openSettings: openSettings,
      showEnding: showEnding
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

})();

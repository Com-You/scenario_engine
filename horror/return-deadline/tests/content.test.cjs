"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const registryExport = require("../src/games/registry.js");
const GAME_LIST = globalThis.RETURN_DEADLINE_GAME_LIST || registryExport;
const GAME_IDS = [
  "return-deadline",
  "closing-time",
  "spin-cycle",
  "caretaker",
  "night-shift-tower",
  "last-bath",
  "rail-crossing",
  "photo-studio",
  "midnight-gym",
];
const LANGUAGES = ["ja", "en"];
const GAMES_DIR = path.join(__dirname, "..", "src", "games");

const PACK_FILES = [];
for (const gameId of GAME_IDS) {
  for (const language of LANGUAGES) {
    const fileName = `${gameId}.${language}.js`;
    require(path.join(GAMES_DIR, fileName));
    PACK_FILES.push(fileName);
  }
}
const PACKS = globalThis.RETURN_DEADLINE_GAME_PACKS;
const EXPECTED_PACK_KEYS = ["actions", "endingRules", "endings", "hints", "meta", "puzzles", "scenes", "vignettes"];
const OPTIONAL_PACK_KEYS = ["initialFlags", "startScene"];
const SOURCE_FILES = ["registry.js", ...PACK_FILES];

const BASE_FLAGS = [
  "f_tape",
  "f_diary",
  "f_cam",
  "f_slips",
  "f_member",
  "f_receipt",
  "f_phone",
  "f_pin",
  "f_shelf",
  "f_box",
  "f_burn",
  "f_exit",
  "f_hide",
  "f_gave_midori",
  "f_manager_given",
  "f_mirror_name",
  "f_sister_returned",
  "f_clockout",
];
const BASE_ITEMS = ["懐中電灯", "店長室鍵", "テープ#0", "予約票束", "監視テープ", "缶コーヒー"];
const BASE_WORK = ["returns", "rewind", "shelve", "register", "trash", "phone"];

function packEntries() {
  const entries = [];
  for (const gameId of GAME_IDS) {
    for (const language of LANGUAGES) {
      entries.push({ gameId, language, pack: PACKS[gameId][language] });
    }
  }
  return entries;
}

function collectStrings(value, visit, prefix = "") {
  if (typeof value === "string") {
    visit(value, prefix);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectStrings(item, visit, `${prefix}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      collectStrings(item, visit, `${prefix}.${key}`);
    }
  }
}

function objectKeyPaths(value, prefix = "", out = new Set()) {
  if (Array.isArray(value)) {
    for (const item of value) objectKeyPaths(item, `${prefix}[]`, out);
    return out;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      out.add(`${prefix}.${key}`);
      objectKeyPaths(item, `${prefix}.${key}`, out);
    }
  }
  return out;
}

function arrayLengths(value, prefix = "", out = {}) {
  if (Array.isArray(value)) {
    out[prefix] = value.length;
    value.forEach((item, index) => arrayLengths(item, `${prefix}[${index}]`, out));
    return out;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      arrayLengths(item, `${prefix}.${key}`, out);
    }
  }
  return out;
}

function conditionRefs(condition, refs) {
  if (!condition || typeof condition !== "object") return;
  for (const key of ["flags", "notFlags"]) {
    for (const value of condition[key] || []) refs.flags.add(value);
  }
  for (const value of Object.keys(condition.flagsMin || {})) refs.flags.add(value);
  for (const value of Object.keys(condition.flagsMax || {})) refs.flags.add(value);
  for (const value of condition.items || []) refs.items.add(value);
  for (const value of condition.workDone || []) refs.workDone.add(value);
  for (const sub of condition.any || []) conditionRefs(sub, refs);
  for (const sub of condition.all || []) conditionRefs(sub, refs);
}

test("registry は9作品を order 順に持ち title と tagline が ja/en を持つ", () => {
  assert.ok(Array.isArray(GAME_LIST));
  assert.equal(GAME_LIST.length, 9);
  assert.deepEqual(
    GAME_LIST.map((item) => item.id),
    GAME_IDS,
  );
  assert.deepEqual(
    GAME_LIST.map((item) => item.order),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
  );
  for (const item of GAME_LIST) {
    for (const field of ["title", "tagline"]) {
      assert.ok(item[field] && typeof item[field] === "object", `${item.id}.${field}`);
      for (const language of LANGUAGES) {
        assert.equal(typeof item[field][language], "string", `${item.id}.${field}.${language}`);
        assert.ok(item[field][language].trim().length > 0, `${item.id}.${field}.${language}`);
      }
    }
    assert.ok(item.theme && typeof item.theme === "object", `${item.id}.theme`);
    assert.match(item.theme.accent, /^#[0-9a-f]{6}$/i, `${item.id}.theme.accent`);
  }
});

test("RETURN_DEADLINE_GAME_PACKS は9作品×2言語のパックを持ち 必須キー集合が一致する", () => {
  assert.ok(PACKS && typeof PACKS === "object");
  assert.deepEqual(Object.keys(PACKS).sort(), [...GAME_IDS].sort());
  for (const gameId of GAME_IDS) {
    assert.ok(PACKS[gameId], `${gameId} パック`);
    assert.deepEqual(Object.keys(PACKS[gameId]).sort(), [...LANGUAGES].sort());
    for (const language of LANGUAGES) {
      const pack = PACKS[gameId][language];
      assert.ok(pack && typeof pack === "object", `${gameId}.${language}`);
      for (const key of EXPECTED_PACK_KEYS) {
        assert.ok(Object.prototype.hasOwnProperty.call(pack, key), `${gameId}.${language}.${key}`);
      }
      const unknownKeys = Object.keys(pack).filter(
        (key) => !EXPECTED_PACK_KEYS.includes(key) && !OPTIONAL_PACK_KEYS.includes(key),
      );
      assert.deepEqual(unknownKeys, [], `${gameId}.${language}: 未知のパックキー`);
      if (pack.startScene !== undefined) {
        assert.ok(typeof pack.startScene === "string" && pack.startScene.length > 0);
      }
      if (pack.initialFlags !== undefined) {
        assert.ok(
          pack.initialFlags &&
            typeof pack.initialFlags === "object" &&
            !Array.isArray(pack.initialFlags),
        );
      }
      assert.ok(pack.meta && typeof pack.meta === "object", `${gameId}.${language}.meta`);
    }
  }
});

test("各作品の ja/en はキー集合と場面/行動/パズル/END/vignette/hint ID が一致する", () => {
  for (const gameId of GAME_IDS) {
    const ja = PACKS[gameId].ja;
    const en = PACKS[gameId].en;
    const jaKeys = [...objectKeyPaths(ja)].sort();
    const enKeys = [...objectKeyPaths(en)].sort();
    assert.deepEqual(jaKeys, enKeys, `${gameId}: ネストしたキー集合`);
    for (const section of ["scenes", "actions", "puzzles", "endings", "hints"]) {
      assert.deepEqual(
        Object.keys(ja[section]).sort(),
        Object.keys(en[section]).sort(),
        `${gameId}.${section} ID`,
      );
    }
    assert.deepEqual(
      ja.vignettes.map((item) => item.id),
      en.vignettes.map((item) => item.id),
      `${gameId}.vignettes ID`,
    );
  }
});

test("各作品の ja/en は全配列の長さが一致する", () => {
  for (const gameId of GAME_IDS) {
    const jaLengths = arrayLengths(PACKS[gameId].ja);
    const enLengths = arrayLengths(PACKS[gameId].en);
    const keys = new Set([...Object.keys(jaLengths), ...Object.keys(enLengths)]);
    const diffs = [];
    for (const key of keys) {
      if (jaLengths[key] !== enLengths[key]) {
        diffs.push([key, jaLengths[key], enLengths[key]]);
      }
    }
    assert.deepEqual(diffs, [], `${gameId}: 配列長差分`);
  }
});

test("9作品×2言語の全テキストが非空である（元から空の台帳フィールドを除く）", () => {
  const allowedEmpty = /\.puzzles\.p2\.ledgerCards\[\d+\]\.(note|phone)$/;
  const empties = [];
  for (const { gameId, language, pack } of packEntries()) {
    collectStrings(pack, (text, textPath) => {
      if (text.length === 0 && !allowedEmpty.test(textPath)) {
        empties.push(`${gameId}:${language}:${textPath}`);
      }
    });
  }
  assert.deepEqual(empties, []);
});

test("全パックの action の scene と goto は実在する場面を参照する", () => {
  for (const { gameId, language, pack } of packEntries()) {
    const sceneIds = new Set(Object.keys(pack.scenes));
    for (const [actionId, action] of Object.entries(pack.actions)) {
      assert.ok(sceneIds.has(action.scene), `${gameId}:${language}:${actionId}.scene`);
      if (action.goto !== undefined && action.goto !== null) {
        assert.ok(sceneIds.has(action.goto), `${gameId}:${language}:${actionId}.goto`);
      }
    }
  }
});

test("全パックの scene の actions と exits は実在し 接続は双方向で閉包している", () => {
  for (const { gameId, language, pack } of packEntries()) {
    for (const [sceneId, scene] of Object.entries(pack.scenes)) {
      for (const actionId of scene.actions) {
        assert.ok(
          Object.prototype.hasOwnProperty.call(pack.actions, actionId),
          `${gameId}:${language}:${sceneId}.actions ${actionId}`,
        );
      }
      for (const exitId of scene.exits) {
        assert.ok(
          Object.prototype.hasOwnProperty.call(pack.scenes, exitId),
          `${gameId}:${language}:${sceneId}.exits ${exitId}`,
        );
        assert.ok(
          pack.scenes[exitId].exits.includes(sceneId),
          `${gameId}:${language}:${sceneId}<->${exitId} の双方向接続`,
        );
      }
    }
  }
});

test("全パックは開始場面から全場面へ exits 経由で到達可能である", () => {
  for (const { gameId, language, pack } of packEntries()) {
    const startScene = pack.startScene || pack.meta?.startScene || Object.keys(pack.scenes)[0];
    assert.ok(pack.scenes[startScene], `${gameId}:${language}:startScene ${startScene}`);
    const reachable = new Set([startScene]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const sceneId of [...reachable]) {
        for (const exitId of pack.scenes[sceneId].exits) {
          if (!reachable.has(exitId)) {
            reachable.add(exitId);
            changed = true;
          }
        }
      }
    }
    const unreachable = Object.keys(pack.scenes).filter((sceneId) => !reachable.has(sceneId));
    assert.deepEqual(unreachable, [], `${gameId}:${language}:未到達場面`);
  }
});

test("全パックは全 END に本文とヒントを持つ", () => {
  for (const { gameId, language, pack } of packEntries()) {
    assert.ok(Object.keys(pack.endings).length > 0, `${gameId}:${language}:endings`);
    for (const [endingId, ending] of Object.entries(pack.endings)) {
      assert.equal(typeof ending.title, "string", `${gameId}:${language}:${endingId}.title`);
      assert.ok(ending.title.trim().length > 0, `${gameId}:${language}:${endingId}.title`);
      assert.equal(typeof ending.hint, "string", `${gameId}:${language}:${endingId}.hint`);
      assert.ok(ending.hint.trim().length > 0, `${gameId}:${language}:${endingId}.hint`);
      assert.ok(Array.isArray(ending.text), `${gameId}:${language}:${endingId}.text`);
      assert.ok(ending.text.length >= 5, `${gameId}:${language}:${endingId}.text 行数`);
      for (const line of ending.text) {
        assert.ok(typeof line === "string" && line.trim().length > 0);
      }
    }
  }
});

test("全パックは puzzle を1つ以上と vignette を持ち ヒントが3段階である", () => {
  for (const { gameId, language, pack } of packEntries()) {
    assert.ok(Object.keys(pack.puzzles).length >= 1, `${gameId}:${language}:puzzles`);
    assert.ok(Array.isArray(pack.vignettes) && pack.vignettes.length > 0, `${gameId}:${language}:vignettes`);
    const vignetteIds = new Set();
    for (const vignette of pack.vignettes) {
      assert.ok(typeof vignette.id === "string" && vignette.id.length > 0);
      assert.equal(vignetteIds.has(vignette.id), false, `${gameId}:${language}:重複 ${vignette.id}`);
      vignetteIds.add(vignette.id);
      assert.ok(vignette.unlock && typeof vignette.unlock === "object");
      assert.ok(Array.isArray(vignette.text) && vignette.text.length > 0);
    }
    assert.ok(Object.keys(pack.hints).length > 0, `${gameId}:${language}:hints`);
    for (const [key, stages] of Object.entries(pack.hints)) {
      assert.ok(Array.isArray(stages), `${gameId}:${language}:${key} は配列`);
      assert.equal(stages.length, 3, `${gameId}:${language}:${key} は3段階`);
      for (const stage of stages) {
        assert.ok(typeof stage === "string" && stage.trim().length > 0);
      }
    }
  }
});

test("全パックの requires が参照する flags/items/workDone は既知の定義域に属する", () => {
  for (const { gameId, language, pack } of packEntries()) {
    const knownFlags = new Set(BASE_FLAGS);
    const knownItems = new Set(BASE_ITEMS);
    const knownWork = new Set(BASE_WORK);
    for (const key of Object.keys(pack.initialFlags || {})) knownFlags.add(key);
    for (const key of Object.keys(pack.meta?.initialFlags || {})) knownFlags.add(key);
    for (const action of Object.values(pack.actions)) {
      const effects = action.effects || {};
      for (const key of Object.keys(effects.setFlags || {})) knownFlags.add(key);
      for (const key of Object.keys(effects.addFlags || {})) knownFlags.add(key);
      for (const item of effects.addItems || []) knownItems.add(item);
      for (const item of effects.removeItems || []) knownItems.add(item);
      if (effects.work) knownWork.add(effects.work);
    }
    const refs = { flags: new Set(), items: new Set(), workDone: new Set() };
    for (const action of Object.values(pack.actions)) conditionRefs(action.requires, refs);
    for (const ending of Object.values(pack.endings)) conditionRefs(ending.requires, refs);
    const unknown = [];
    for (const flag of refs.flags) {
      if (!knownFlags.has(flag)) unknown.push(`flag:${flag}`);
    }
    for (const item of refs.items) {
      if (!knownItems.has(item)) unknown.push(`item:${item}`);
    }
    for (const work of refs.workDone) {
      if (!knownWork.has(work)) unknown.push(`workDone:${work}`);
    }
    assert.deepEqual(unknown, [], `${gameId}:${language}:未知の requires 参照`);
  }
});

test("全パックと registry のソースに </script と </style の終了タグ文字列が無い", () => {
  for (const fileName of SOURCE_FILES) {
    const source = fs.readFileSync(path.join(GAMES_DIR, fileName), "utf8");
    assert.equal(source.toLowerCase().includes("</script"), false, `${fileName} に </script`);
    assert.equal(source.toLowerCase().includes("</style"), false, `${fileName} に </style`);
  }
});

test("全パックと registry のソースに外部 URL が無い", () => {
  for (const fileName of SOURCE_FILES) {
    const source = fs.readFileSync(path.join(GAMES_DIR, fileName), "utf8");
    const urls = [...source.matchAll(/https?:\/\/[^\s"'`<>)]+/gi)].map((match) => match[0]);
    assert.deepEqual(urls, [], `${fileName} に外部 URL`);
  }
});

test("返却期限(ja)は4種のパズル(P1〜P4)と設計上の主要データを持つ", () => {
  const pack = PACKS["return-deadline"].ja;
  assert.deepEqual(Object.keys(pack.puzzles).sort(), ["p1", "p2", "p3", "p4"]);
  assert.deepEqual(pack.puzzles.p1.targets, ["17:43", "23:45", "04:44"]);
  assert.equal(pack.puzzles.p2.slips.length, 7);
  assert.ok(Array.isArray(pack.puzzles.p2.ledgerCards));
  assert.ok(pack.puzzles.p3.footage["2:22"]);
  assert.ok(pack.puzzles.p3.footage["3:33"]);
  assert.equal(pack.puzzles.p4.keypad.code, "0333");
});

test("返却期限(ja)の vignette は6件で ID・タイトル・本文・解放条件を持つ", () => {
  const pack = PACKS["return-deadline"].ja;
  assert.equal(pack.vignettes.length, 6);
  const ids = new Set();
  for (const vignette of pack.vignettes) {
    assert.equal(ids.has(vignette.id), false, `重複 ${vignette.id}`);
    ids.add(vignette.id);
    assert.ok(typeof vignette.title === "string" && vignette.title.length > 0);
    assert.ok(vignette.unlock && typeof vignette.unlock === "object");
    assert.ok(Array.isArray(vignette.text) && vignette.text.length > 0);
  }
});

test("返却期限(ja)のヒントは全項目3段階の非空文字列を持つ", () => {
  const pack = PACKS["return-deadline"].ja;
  const expectedKeys = ["p1", "p2", "p3", "p4", "endG", "endH", "midori", "manager", "hide"];
  assert.deepEqual(Object.keys(pack.hints).sort(), [...expectedKeys].sort());
  for (const key of expectedKeys) {
    assert.equal(pack.hints[key].length, 3);
    for (const stage of pack.hints[key]) {
      assert.ok(typeof stage === "string" && stage.length > 0);
    }
  }
});

test("返却期限(ja)の全 END A〜H に5行以上の本文とヒントとタイトルがある", () => {
  const pack = PACKS["return-deadline"].ja;
  assert.deepEqual(Object.keys(pack.endings).sort(), ["A", "B", "C", "D", "E", "F", "G", "H"]);
  for (const id of ["A", "B", "C", "D", "E", "F", "G", "H"]) {
    const ending = pack.endings[id];
    assert.equal(ending.id, id);
    assert.ok(typeof ending.title === "string" && ending.title.length > 0, `${id}.title`);
    assert.ok(typeof ending.hint === "string" && ending.hint.length > 0, `${id}.hint`);
    assert.ok(Array.isArray(ending.text) && ending.text.length >= 5, `${id}.text`);
  }
});

test("返却期限(ja)の台詞話者名は bible の表記のみを使う", () => {
  const pack = PACKS["return-deadline"].ja;
  const allowed = new Set(["千夏", "店長", "みどり", "回収人", "灯", "ナレーション"]);
  const found = new Set();
  collectStrings(pack, (text) => {
    const match = text.match(/^([\u3040-\u30ff\u4e00-\u9faf]{1,6})[:：]/);
    if (match) found.add(match[1]);
  });
  assert.ok(found.size > 0, "話者付き台詞が存在する");
  for (const speaker of found) {
    assert.ok(allowed.has(speaker), `bible に無い話者名: ${speaker}`);
  }
});

test("各パックの endingRules は実在する END をすべてカバーし 最後は無条件である", () => {
  for (const gameId of GAME_IDS) {
    for (const language of LANGUAGES) {
      const pack = PACKS[gameId][language];
      const rules = pack.endingRules;
      assert.ok(Array.isArray(rules) && rules.length > 0, `${gameId}:${language}:endingRules`);
      const covered = [];
      for (const rule of rules) {
        assert.ok(rule && typeof rule.id === "string", `${gameId}:${language}:rule.id`);
        assert.ok(pack.endings[rule.id], `${gameId}:${language}:rule ${rule.id} が endings に無い`);
        assert.ok(
          String(pack.endings[rule.id].text || "").trim().length > 0,
          `${gameId}:${language}:${rule.id} の本文が空`,
        );
        covered.push(rule.id);
      }
      assert.deepEqual(
        [...new Set(covered)].sort(),
        Object.keys(pack.endings).sort(),
        `${gameId}:${language}:ENDING カバレッジ`,
      );
      const last = rules[rules.length - 1];
      assert.deepEqual(Object.keys(last.requires || {}), [], `${gameId}:${language}:最後のルールは無条件`);
    }
    assert.deepEqual(
      PACKS[gameId].ja.endingRules.map((rule) => rule.id),
      PACKS[gameId].en.endingRules.map((rule) => rule.id),
      `${gameId}: endingRules の ID 列`,
    );
  }
});

test("各作品の ja/en は実際に異なる文章を持つ", () => {
  for (const gameId of GAME_IDS) {
    const ja = PACKS[gameId].ja;
    const en = PACKS[gameId].en;
    assert.notEqual(ja.meta.title, en.meta.title, `${gameId}: meta.title`);
    const jaStrings = [];
    const enStrings = [];
    collectStrings(ja, (text) => jaStrings.push(text));
    collectStrings(en, (text) => enStrings.push(text));
    assert.equal(jaStrings.length, enStrings.length, `${gameId}: 文字列数`);
    let diffs = 0;
    for (let i = 0; i < jaStrings.length; i += 1) {
      if (jaStrings[i] !== enStrings[i]) diffs += 1;
    }
    assert.ok(diffs >= 10, `${gameId}: ja/en の差分が少なすぎる (${diffs})`);
  }
});

test("新5作品の規模は契約の範囲内で 既存作品の規模は維持される", () => {
  const newRange = { scenes: [4, 6], actions: [10, 20], puzzles: [1, 2], endings: [3, 4], vignettes: [2, 2] };
  const ranges = {
    "night-shift-tower": newRange,
    "last-bath": newRange,
    "rail-crossing": newRange,
    "photo-studio": newRange,
    "midnight-gym": newRange,
    "closing-time": { scenes: [6, 8], actions: [20, 40], puzzles: [2, 3], endings: [5, 6], vignettes: [3, 4] },
    "spin-cycle": { scenes: [6, 8], actions: [20, 40], puzzles: [2, 3], endings: [5, 6], vignettes: [3, 4] },
    caretaker: { scenes: [6, 8], actions: [20, 40], puzzles: [2, 3], endings: [5, 6], vignettes: [3, 4] },
  };
  for (const [gameId, range] of Object.entries(ranges)) {
    const pack = PACKS[gameId].ja;
    const counts = {
      scenes: Object.keys(pack.scenes).length,
      actions: Object.keys(pack.actions).length,
      puzzles: Object.keys(pack.puzzles).length,
      endings: Object.keys(pack.endings).length,
      vignettes: pack.vignettes.length,
    };
    for (const [key, [min, max]] of Object.entries(range)) {
      assert.ok(counts[key] >= min && counts[key] <= max, `${gameId}:${key}=${counts[key]}`);
    }
  }
  assert.equal(Object.keys(PACKS["return-deadline"].ja.scenes).length, 10);
});

test("新5作品のピッチが5件存在し 作品名 ja/en を含む", () => {
  const pitchDir = path.join(GAMES_DIR, "pitches");
  const newIds = ["night-shift-tower", "last-bath", "rail-crossing", "photo-studio", "midnight-gym"];
  const files = fs
    .readdirSync(pitchDir)
    .filter((name) => name.endsWith(".md"))
    .sort();
  assert.deepEqual(files, newIds.map((id) => `${id}.md`).sort());
  for (const gameId of newIds) {
    const text = fs.readFileSync(path.join(pitchDir, `${gameId}.md`), "utf8");
    assert.ok(text.trim().length > 0, `${gameId}.md が空`);
    for (const language of LANGUAGES) {
      const title = PACKS[gameId][language].meta.title;
      assert.ok(title && title.trim().length > 0, `${gameId}.${language}.meta.title`);
      assert.ok(text.includes(title), `${gameId}.md に ${language} の作品名「${title}」`);
    }
  }
});

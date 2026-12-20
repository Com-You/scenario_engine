"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const GAME_ROOT = path.join(__dirname, "..");
const INDEX_HTML_PATH = path.join(GAME_ROOT, "index.html");
const MAIN_JS_PATH = path.join(GAME_ROOT, "src", "main.js");
const ENGINE_JS_PATH = path.join(GAME_ROOT, "src", "engine.js");
const STYLES_CSS_PATH = path.join(GAME_ROOT, "src", "styles.css");

const indexHtml = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const mainSource = fs.readFileSync(MAIN_JS_PATH, "utf8");
const engineSource = fs.readFileSync(ENGINE_JS_PATH, "utf8");
const stylesSource = fs.readFileSync(STYLES_CSS_PATH, "utf8");

const REQUIRED_DEV_TAGS = [
  '<link rel="stylesheet" href="src/styles.css">',
  '<script src="src/game_data.js"></script>',
  '<script src="src/game_content.js"></script>',
  '<script src="src/engine.js"></script>',
  '<script src="src/main.js"></script>',
];

const PHASE_VALUES = ["morning", "action", "dialogue", "match", "night", "ending"];
const PLACE_VALUES = ["部室", "アリーナ控室", "ゲーセン", "屋上", "商店街"];

// index.html に静的に存在しないが、UI が実行時に生成・操作する要素の ID。
// ID 参照監査では動的生成分を除外し、静的な結線漏れだけを検出する。
// action-panel は実行時に再描画され、その内部に action-talk / action-error を生成する。
const DYNAMIC_ID_EXCLUSIONS = new Set(["action-error", "action-talk"]);

function collectIndexIds(html) {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, "");
  const ids = new Set();
  const pattern = /(?:^|\s)id\s*=\s*["']([^"']+)["']/g;
  for (const match of withoutComments.matchAll(pattern)) {
    ids.add(match[1]);
  }
  return ids;
}

function collectReferencedIds(source) {
  const ids = new Set();
  const patterns = [
    /\bgetElementById\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\bquerySelector(?:All)?\s*\(\s*["']#([A-Za-z0-9_-]+)["']\s*\)/g,
    /(?:^|[^\w$])\$\s*\(\s*["']#([A-Za-z0-9_-]+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      ids.add(match[1]);
    }
  }
  return ids;
}

function stripJsComments(source) {
  const pattern =
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
  return source.replace(pattern, (match, stringLiteral) =>
    stringLiteral ? stringLiteral : "",
  );
}

function stripHtmlComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

test("main.js が参照する静的 DOM ID はすべて index.html に存在する", () => {
  const indexIds = collectIndexIds(indexHtml);
  assert.ok(indexIds.size > 0, "index.html に id 属性がある");
  const referencedIds = collectReferencedIds(mainSource);
  assert.ok(referencedIds.size > 0, "main.js に ID 参照がある");
  const staticReferencedIds = [...referencedIds].filter(
    (id) => !DYNAMIC_ID_EXCLUSIONS.has(id),
  );
  const missingIds = staticReferencedIds.filter((id) => !indexIds.has(id));
  assert.deepEqual(
    missingIds,
    [],
    `index.html に存在しない ID 参照: ${missingIds.join(", ")}`,
  );
});

test("index.html は単一HTMLビルド用の exact タグ5つを正しい順で含む", () => {
  for (const tag of REQUIRED_DEV_TAGS) {
    assert.equal(indexHtml.includes(tag), true, `必須タグが含まれる: ${tag}`);
  }
  const contentTag = '<script src="src/game_content.js"></script>';
  const engineTag = '<script src="src/engine.js"></script>';
  assert.ok(
    indexHtml.indexOf(contentTag) < indexHtml.indexOf(engineTag),
    "game_content.js は engine.js より前に読み込まれる",
  );
});

test("main.js と engine.js に </script> と </style の文字列が無い", () => {
  for (const [name, source] of [
    ["main.js", mainSource],
    ["engine.js", engineSource],
  ]) {
    assert.equal(source.includes("</script>"), false, `${name} に </script> が無い`);
    assert.equal(source.includes("</style"), false, `${name} に </style が無い`);
  }
});

test("index.html と main.js にコメント外の外部URL参照が無い", () => {
  const htmlWithoutComments = stripHtmlComments(indexHtml);
  const jsWithoutComments = stripJsComments(mainSource);
  assert.equal(/https?:\/\//i.test(htmlWithoutComments), false, "index.html に外部URLが無い");
  assert.equal(/https?:\/\//i.test(jsWithoutComments), false, "main.js に外部URLが無い");
});

test("game_data.js と styles.css に </script> と </style の文字列が無い", () => {
  for (const [name, relativePath] of [
    ["game_data.js", "src/game_data.js"],
    ["styles.css", "src/styles.css"],
  ]) {
    const source = fs.readFileSync(path.join(GAME_ROOT, relativePath), "utf8");
    assert.equal(source.indexOf("</script>"), -1, `${name} に </script> が無い`);
    assert.equal(source.indexOf("</style"), -1, `${name} に </style が無い`);
  }
});

test("architecture-rules の allowed に sample_game_export を指す抑止エントリが無い", () => {
  const rulesPath = path.join(
    GAME_ROOT,
    "..",
    "..",
    "docs",
    "architecture-rules.json",
  );
  const rules = JSON.parse(fs.readFileSync(rulesPath, "utf8"));
  assert.ok(Array.isArray(rules.allowed), "allowed 配列がある");
  const offending = rules.allowed.filter((entry) => {
    const to = entry && typeof entry.to === "string" ? entry.to : "";
    const file = entry && typeof entry.file === "string" ? entry.file : "";
    return (
      to === "sample_game_export" ||
      file === "sample_game_export" ||
      file.includes("sample_game_export")
    );
  });
  assert.deepEqual(offending, [], "sample_game_export を指す allowed エントリが無い");
});

test("main.js は dataset.phase / data-phase を設定し6フェーズ値を持つ", () => {
  const setsPhase =
    /\.dataset\.phase\s*=/.test(mainSource) ||
    /setAttribute\s*\(\s*["']data-phase["']/.test(mainSource);
  assert.equal(setsPhase, true, "main.js が dataset.phase または data-phase を設定する");
  assert.ok(
    mainSource.includes("dataset.phase") || mainSource.includes("data-phase"),
    "main.js に phase 設定の参照がある",
  );
  for (const phase of PHASE_VALUES) {
    const quoted = new RegExp(`["'\`]${phase}["'\`]`);
    assert.ok(quoted.test(mainSource), `フェーズ値 ${phase} が文字列として含まれる`);
  }
});

test("main.js は舞台 #stage に dataset.place と dataset.slot を代入する", () => {
  const referencedIds = collectReferencedIds(mainSource);
  const stageReferenced =
    referencedIds.has("stage") ||
    /\$\s*\(\s*["']stage["']\s*\)/.test(mainSource) ||
    mainSource.includes("#stage");
  assert.equal(stageReferenced, true, "main.js が #stage を参照する");
  // 属性設定は dataset プロパティでも setAttribute("data-place"/"data-slot") でもよい。
  const setsPlace =
    /\.dataset\.place\s*=/.test(mainSource) ||
    /setAttribute\s*\(\s*["']data-place["']\s*,/.test(mainSource);
  const setsSlot =
    /\.dataset\.slot\s*=/.test(mainSource) ||
    /setAttribute\s*\(\s*["']data-slot["']\s*,/.test(mainSource);
  assert.equal(setsPlace, true, "main.js が data-place を設定する");
  assert.equal(setsSlot, true, "main.js が data-slot を設定する");
  assert.ok(
    mainSource.includes("dataset.place") || mainSource.includes("data-place"),
    "place 設定の参照がある",
  );
  assert.ok(
    mainSource.includes("dataset.slot") || mainSource.includes("data-slot"),
    "slot 設定の参照がある",
  );
});

test("#btn-mute は index.html に aria-pressed を持ち main.js が更新する", () => {
  const openTags = indexHtml.match(/<[^>]+>/g) || [];
  const btnMuteTag = openTags.find((tag) => /id=["']btn-mute["']/.test(tag));
  assert.ok(btnMuteTag, "index.html に #btn-mute が存在する");
  assert.equal(/aria-pressed\s*=/.test(btnMuteTag), true, "#btn-mute が aria-pressed を持つ");
  assert.ok(
    /setAttribute\s*\(\s*["']aria-pressed["']\s*,/.test(mainSource),
    "main.js が aria-pressed を setAttribute で更新する",
  );
});

test("試合内訳の4 ID が index.html に存在し main.js から参照される", () => {
  const indexIds = collectIndexIds(indexHtml);
  const referencedIds = collectReferencedIds(mainSource);
  for (const id of ["match-power", "match-threshold", "match-rank", "match-supports"]) {
    assert.ok(indexIds.has(id), `index.html に #${id} が存在する`);
    const bareDollar = new RegExp(`\\$\\s*\\(\\s*["']${id}["']\\s*\\)`).test(mainSource);
    const quoted = new RegExp(`["'\`]${id}["'\`]`).test(mainSource);
    assert.ok(referencedIds.has(id) || bareDollar || quoted, `main.js が #${id} を参照する`);
  }
});

test("ミニマップの data-place は5場所すべてを保持する", () => {
  // 根拠: index.html の静的な data-place は stage/背景用で全5場所を網羅しないため、
  // 動的生成側の main.js が data-place 属性を設定し、5場所すべての文字列を保持することを表明する。
  const dynamicDataPlace =
    /setAttribute\s*\(\s*["']data-place["']\s*,/.test(mainSource) ||
    /\.dataset\.place\s*=/.test(mainSource) ||
    /data-place\s*=\s*["']?\$\{/.test(mainSource);
  assert.equal(dynamicDataPlace, true, "main.js が data-place を動的に設定する");
  const combined = `${indexHtml}\n${mainSource}`;
  for (const place of PLACE_VALUES) {
    const literal = new RegExp(`data-place\\s*=\\s*["']${place}["']`).test(combined);
    const quotedInMain = new RegExp(`["'\`]${place}["'\`]`).test(mainSource);
    assert.ok(literal || quotedInMain, `${place} の data-place 文字列が存在する`);
  }
});

test("styles.css の .btn は min-height 44px 以上を持つ", () => {
  const withoutComments = stylesSource.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [...withoutComments.matchAll(/\.btn\s*\{([^}]*)\}/g)].map((m) => m[1]);
  assert.ok(blocks.length > 0, "styles.css に .btn ルールがある");
  const heights = [];
  for (const block of blocks) {
    const match = block.match(/(?:^|;)\s*min-height\s*:\s*([0-9.]+)px\b/);
    if (match) heights.push(Number(match[1]));
  }
  assert.ok(
    heights.some((height) => height >= 44),
    `.btn の min-height が 44px 以上である: ${heights.join(", ")}`,
  );
});

test("engine.js に Math.random と Date.now が含まれない", () => {
  // main.js の Date.now は演出フォールバックのみ許可し、決定論を担う engine.js は禁止する。
  assert.equal(engineSource.includes("Math.random"), false, "engine.js に Math.random が無い");
  assert.equal(engineSource.includes("Date.now"), false, "engine.js に Date.now が無い");
});

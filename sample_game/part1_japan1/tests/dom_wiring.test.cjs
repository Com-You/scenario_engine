"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const GAME_ROOT = path.join(__dirname, "..");
const INDEX_HTML_PATH = path.join(GAME_ROOT, "index.html");
const MAIN_JS_PATH = path.join(GAME_ROOT, "src", "main.js");
const ENGINE_JS_PATH = path.join(GAME_ROOT, "src", "engine.js");

const indexHtml = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const mainSource = fs.readFileSync(MAIN_JS_PATH, "utf8");
const engineSource = fs.readFileSync(ENGINE_JS_PATH, "utf8");

const REQUIRED_DEV_TAGS = [
  '<link rel="stylesheet" href="src/styles.css">',
  '<script src="src/game_data.js"></script>',
  '<script src="src/engine.js"></script>',
  '<script src="src/main.js"></script>',
];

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

test("index.html は単一HTMLビルド用の exact タグ4つを含む", () => {
  for (const tag of REQUIRED_DEV_TAGS) {
    assert.equal(indexHtml.includes(tag), true, `必須タグが含まれる: ${tag}`);
  }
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

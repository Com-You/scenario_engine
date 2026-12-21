"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const GAME_ROOT = path.join(__dirname, "..");
const INDEX_HTML_PATH = path.join(GAME_ROOT, "index.html");
const SRC_DIR = path.join(GAME_ROOT, "src");
const UI_JS_PATH = path.join(SRC_DIR, "ui.js");
const ENGINE_JS_PATH = path.join(SRC_DIR, "engine.js");
const STYLES_CSS_PATH = path.join(SRC_DIR, "styles.css");

const EXPECTED_LOCAL_REFS = [
  "src/styles.css",
  "src/games/registry.js",
  "src/games/return-deadline.ja.js",
  "src/games/return-deadline.en.js",
  "src/games/closing-time.ja.js",
  "src/games/closing-time.en.js",
  "src/games/spin-cycle.ja.js",
  "src/games/spin-cycle.en.js",
  "src/games/caretaker.ja.js",
  "src/games/caretaker.en.js",
  "src/games/night-shift-tower.ja.js",
  "src/games/night-shift-tower.en.js",
  "src/games/last-bath.ja.js",
  "src/games/last-bath.en.js",
  "src/games/rail-crossing.ja.js",
  "src/games/rail-crossing.en.js",
  "src/games/photo-studio.ja.js",
  "src/games/photo-studio.en.js",
  "src/games/midnight-gym.ja.js",
  "src/games/midnight-gym.en.js",
  "src/engine.js",
  "src/ui.js",
];

const indexHtml = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const uiSource = fs.readFileSync(UI_JS_PATH, "utf8");
const engineSource = fs.readFileSync(ENGINE_JS_PATH, "utf8");
const stylesSource = fs.readFileSync(STYLES_CSS_PATH, "utf8");

function collectIndexIds(html) {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, "");
  const ids = new Set();
  const pattern = /(?:^|\s)id\s*=\s*["']([^"']+)["']/g;
  for (const match of withoutComments.matchAll(pattern)) ids.add(match[1]);
  return ids;
}

function collectReferencedIds(source) {
  const ids = new Set();
  const patterns = [
    /\bgetElementById\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\bquerySelector(?:All)?\s*\(\s*["']#([A-Za-z0-9_-]+)["']\s*\)/g,
    /(?:^|[^\w$])\$\s*\(\s*["']#([A-Za-z0-9_-]+)["']\s*\)/g,
    /(?:^|[^\w$])\$\s*\(\s*["']([A-Za-z0-9_-]+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) ids.add(match[1]);
  }
  return ids;
}

function collectLocalRefs(html) {
  const refs = [];
  for (const match of html.matchAll(/<(?:link|script)\b[^>]*>/gi)) {
    const tag = match[0];
    const attr = /^<link\b/i.test(tag)
      ? tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)
      : tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (attr) refs.push(attr[1]);
  }
  return refs;
}

function stripJsComments(source) {
  const pattern =
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
  return source.replace(pattern, (match, stringLiteral) => (stringLiteral ? stringLiteral : ""));
}

function stripCssComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "");
}

function stripHtmlComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

function readLocalAsset(ref) {
  return fs.readFileSync(path.join(GAME_ROOT, ref), "utf8");
}

test("index.html と ui.js の ID が突合され bare $(\"id\") を含み参照件数が30件超である", () => {
  const indexIds = collectIndexIds(indexHtml);
  const referencedIds = collectReferencedIds(uiSource);
  assert.ok(indexIds.size > 30, `index.html の ID 件数: ${indexIds.size}`);
  assert.ok(referencedIds.size > 30, `ui.js の参照 ID 件数: ${referencedIds.size}`);
  const bareDollarIds = [
    ...uiSource.matchAll(/(?:^|[^\w$])\$\s*\(\s*["']([A-Za-z0-9_-]+)["']\s*\)/g),
  ].map((match) => match[1]);
  assert.ok(bareDollarIds.length > 0, 'bare $"id" 参照を収集できる');
  const missing = [...referencedIds].filter((id) => !indexIds.has(id));
  assert.deepEqual(missing, [], `index.html に無い ID 参照: ${missing.join(", ")}`);
});

test("index.html のローカル参照は styles・registry・18パック・engine・ui の22件である", () => {
  const refs = collectLocalRefs(indexHtml);
  assert.equal(refs.length, 22);
  assert.deepEqual(refs, EXPECTED_LOCAL_REFS);
  for (const ref of refs) {
    assert.equal(fs.existsSync(path.join(GAME_ROOT, ref)), true, `${ref} が存在する`);
  }
});

test("ゲームカードと言語切替の新 ID が index.html に存在し ui.js が参照する", () => {
  const indexIds = collectIndexIds(indexHtml);
  for (const id of ["title-games", "title-lang", "btn-lang-ja", "btn-lang-en", "set-language"]) {
    assert.ok(indexIds.has(id), `index.html に #${id} が存在する`);
  }
  const referencedIds = collectReferencedIds(uiSource);
  for (const id of ["title-games", "set-language"]) {
    assert.ok(referencedIds.has(id), `ui.js が #${id} を参照する`);
  }
  assert.ok(/(?:^|\s)data-lang=["']ja["']/.test(indexHtml), "言語切替 ja ボタン");
  assert.ok(/(?:^|\s)data-lang=["']en["']/.test(indexHtml), "言語切替 en ボタン");
  assert.ok(/<select[^>]*\bid=["']set-language["']/.test(indexHtml), "設定の言語 select");
  assert.ok(/data-lang|dataset\.lang/.test(`${indexHtml}\n${uiSource}`), "data-lang 属性を使う");
  assert.ok(
    /data-game-id|dataset\.gameId/.test(uiSource),
    "ゲームカードに data-game-id 相当の属性を使う",
  );
});

test("index.html は CSP meta を持つ", () => {
  const cspTag = indexHtml.match(/<meta[^>]*Content-Security-Policy[^>]*>/i);
  assert.ok(cspTag, "CSP meta が存在する");
  const contentMatch = cspTag[0].match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i);
  assert.ok(contentMatch, "CSP meta に content 属性がある");
  assert.ok(contentMatch[2].trim().length > 0, "CSP content が空でない");
  for (const directive of ["default-src 'none'", "form-action 'none'", "base-uri 'none'"]) {
    assert.ok(contentMatch[2].includes(directive), `CSP に ${directive} がある`);
  }
});

test("src のローカル参照資産に </script と </style の文字列が無い", () => {
  for (const ref of EXPECTED_LOCAL_REFS) {
    const source = readLocalAsset(ref);
    assert.equal(source.toLowerCase().includes("</script"), false, `${ref} に </script が無い`);
    assert.equal(source.toLowerCase().includes("</style"), false, `${ref} に </style が無い`);
  }
});

test("index.html と src 資産に loopback 以外の外部 URL が無い（SVG 名前空間は許可）", () => {
  const audit = (name, source, strip = (value) => value) => {
    const withoutNamespace = strip(source).replaceAll("http://www.w3.org/2000/svg", "");
    const urls = [...withoutNamespace.matchAll(/https?:\/\/[^\s"'`<>)]+/gi)].map(
      (match) => match[0],
    );
    assert.deepEqual(urls, [], `${name} に許可外の外部URLが無い`);
  };
  audit("index.html", indexHtml, stripHtmlComments);
  for (const ref of EXPECTED_LOCAL_REFS) {
    const source = readLocalAsset(ref);
    const strip = ref.endsWith(".css") ? stripCssComments : stripJsComments;
    audit(ref, source, strip);
  }
});

test("ui.js に eval と new Function が無い", () => {
  const code = stripJsComments(uiSource);
  assert.equal(/\beval\s*\(/.test(code), false, "eval( が無い");
  assert.equal(/\bnew\s+Function\s*\(/.test(code), false, "new Function( が無い");
});

test("ui.js に fetch/XMLHttpRequest/WebSocket/EventSource が無い", () => {
  const code = stripJsComments(uiSource);
  assert.equal(/\bfetch\s*\(/.test(code), false, "fetch( が無い");
  assert.equal(/\bXMLHttpRequest\b/.test(code), false, "XMLHttpRequest が無い");
  assert.equal(/\bWebSocket\b/.test(code), false, "WebSocket が無い");
  assert.equal(/\bEventSource\b/.test(code), false, "EventSource が無い");
});

test("engine.js に Math.random が含まれない", () => {
  const code = stripJsComments(engineSource);
  assert.equal(/\bMath\.random\b/.test(code), false, "Math.random が無い");
});

test("engine.js に Date.now が含まれない", () => {
  const code = stripJsComments(engineSource);
  assert.equal(/\bDate\.now\b/.test(code), false, "Date.now が無い");
});

test("styles.css の .btn は min-height 44px 以上を持つ", () => {
  const withoutComments = stripCssComments(stylesSource);
  const blocks = [...withoutComments.matchAll(/\.btn\s*\{([^}]*)\}/g)].map((match) => match[1]);
  assert.ok(blocks.length > 0, "styles.css に .btn ルールがある");
  const heights = [];
  for (const block of blocks) {
    const match = block.match(/(?:^|;)\s*min-height\s*:\s*([0-9.]+)px\b/);
    if (match) heights.push(Number(match[1]));
  }
  assert.ok(heights.length > 0, ".btn に min-height 指定がある");
  assert.ok(
    heights.every((height) => height >= 44),
    `.btn の min-height がすべて 44px 以上である: ${heights.join(", ")}`,
  );
});

test("ui.js は content 駆動 API に engineContext を渡す", () => {
  const source = stripJsComments(uiSource);
  for (const fn of ["moveTo", "createNewGame"]) {
    const pattern = new RegExp(`callEngine\\(\\s*"${fn}"\\s*,\\s*engineContext\\(\\)`);
    assert.match(source, pattern, `${fn} に engineContext() が渡っていない`);
  }
});

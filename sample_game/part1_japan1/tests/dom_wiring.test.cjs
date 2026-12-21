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
const ASSET_PATHS = {
  styles: path.join(GAME_ROOT, "src", "styles.css"),
  game_data: path.join(GAME_ROOT, "src", "game_data.js"),
  game_content: path.join(GAME_ROOT, "src", "game_content.js"),
  game_cast: path.join(GAME_ROOT, "src", "game_cast.js"),
  game_endings: path.join(GAME_ROOT, "src", "game_endings.js"),
  engine: path.join(GAME_ROOT, "src", "engine.js"),
  main: path.join(GAME_ROOT, "src", "main.js"),
};

const indexHtml = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const mainSource = fs.readFileSync(MAIN_JS_PATH, "utf8");
const engineSource = fs.readFileSync(ENGINE_JS_PATH, "utf8");
const stylesSource = fs.readFileSync(STYLES_CSS_PATH, "utf8");
const gameData = require("../src/game_data.js");

const REQUIRED_DEV_TAGS = [
  '<link rel="stylesheet" href="src/styles.css">',
  '<script src="src/game_data.js"></script>',
  '<script src="src/game_content.js"></script>',
  '<script src="src/game_cast.js"></script>',
  '<script src="src/game_endings.js"></script>',
  '<script src="src/engine.js"></script>',
  '<script src="src/main.js"></script>',
];

const PHASE_VALUES = ["morning", "action", "dialogue", "match", "night", "ending"];
const PLACE_VALUES = ["部室", "アリーナ控室", "ゲーセン", "屋上", "商店街"];
const PRODUCT_SCREEN_IDS = [
  "gallery-screen",
  "gallery-list",
  "settings-modal",
  "backlog-modal",
  "character-modal",
  "relationship-map",
  "save-slots",
  "diary-panel",
  "rumor-feed",
  "ending-sequence",
];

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
    // main.js の $ は getElementById ヘルパのため bare-id 形式も収集する。
    /(?:^|[^\w$])\$\s*\(\s*["']([A-Za-z0-9_-]+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) ids.add(match[1]);
  }
  return ids;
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

function isLoopbackHttpUrl(url) {
  return (
    url === "http://127.0.0.1" ||
    url.startsWith("http://127.0.0.1:") ||
    url.startsWith("http://127.0.0.1/")
  );
}

function assertNoExternalUrl(name, source, strip = (value) => value) {
  const withoutAllowedNamespace = strip(source).replaceAll(
    "http://www.w3.org/2000/svg",
    "",
  );
  const urls = [...withoutAllowedNamespace.matchAll(/https?:\/\/[^\s"'`<>)]+/gi)].map(
    (match) => match[0],
  );
  const disallowed = urls.filter((url) => !isLoopbackHttpUrl(url));
  assert.deepEqual(disallowed, [], `${name} に loopback 以外の外部URLが無い`);
}

test("main.js が参照する静的 DOM ID はすべて index.html に存在し bare-id を50件以上収集する", () => {
  const indexIds = collectIndexIds(indexHtml);
  assert.ok(indexIds.size > 50, "index.html に十分な id 属性がある");
  const referencedIds = collectReferencedIds(mainSource);
  assert.ok(
    referencedIds.size > 50,
    `main.js の ID 参照収集件数が少なすぎます（空振り防止）: ${referencedIds.size}`,
  );
  const bareDollarIds = [
    ...mainSource.matchAll(/(?:^|[^\w$])\$\s*\(\s*["']([A-Za-z0-9_-]+)["']\s*\)/g),
  ].map((match) => match[1]);
  assert.ok(bareDollarIds.length > 0, 'main.js の $("id") 形式の参照を収集できる');
  const missingIds = [...referencedIds].filter((id) => !indexIds.has(id));
  assert.deepEqual(
    missingIds,
    [],
    `index.html に存在しない ID 参照: ${missingIds.join(", ")}`,
  );
});

test("index.html は単一HTMLビルド用の exact タグ7つを完全一致の順序で含む", () => {
  const tagPattern =
    /<link rel="stylesheet" href="src\/styles\.css">|<script src="src\/(?:game_data|game_content|game_cast|game_endings|engine|main)\.js"><\/script>/g;
  const actualTags = [...indexHtml.matchAll(tagPattern)].map((match) => match[0]);
  assert.deepEqual(actualTags, REQUIRED_DEV_TAGS);
  const positions = REQUIRED_DEV_TAGS.map((tag) => indexHtml.indexOf(tag));
  assert.ok(positions.every((position) => position >= 0));
  for (let i = 1; i < positions.length; i++) assert.ok(positions[i - 1] < positions[i]);
});

test("7資産すべてに </script> と </style の文字列が無い", () => {
  for (const [name, assetPath] of Object.entries(ASSET_PATHS)) {
    const source = fs.readFileSync(assetPath, "utf8");
    assert.equal(source.includes("</script>"), false, `${name} に </script> が無い`);
    assert.equal(source.includes("</style"), false, `${name} に </style が無い`);
  }
});

test("index.html と7資産に loopback 以外の外部URL参照が無い（SVG名前空間は許可）", () => {
  assertNoExternalUrl("index.html", indexHtml, stripHtmlComments);
  for (const [name, assetPath] of Object.entries(ASSET_PATHS)) {
    const source = fs.readFileSync(assetPath, "utf8");
    const strip = name === "styles" ? stripCssComments : name === "styles.css" ? stripCssComments : stripJsComments;
    assertNoExternalUrl(name, source, strip);
  }
});

test("architecture-rules の allowed に sample_game_export を指す抑止エントリが無い", () => {
  const rulesPath = path.join(GAME_ROOT, "..", "..", "docs", "architecture-rules.json");
  const rules = JSON.parse(fs.readFileSync(rulesPath, "utf8"));
  assert.ok(Array.isArray(rules.allowed), "allowed 配列がある");
  const offending = rules.allowed.filter((entry) => {
    const to = entry && typeof entry.to === "string" ? entry.to : "";
    const file = entry && typeof entry.file === "string" ? entry.file : "";
    return to === "sample_game_export" || file === "sample_game_export" || file.includes("sample_game_export");
  });
  assert.deepEqual(offending, [], "sample_game_export を指す allowed エントリが無い");
});

test("main.js は dataset.phase / data-phase を設定し6フェーズ値を持つ", () => {
  const setsPhase =
    /\.dataset\.phase\s*=/.test(mainSource) || /setAttribute\s*\(\s*["']data-phase["']/.test(mainSource);
  assert.equal(setsPhase, true, "main.js が dataset.phase または data-phase を設定する");
  assert.ok(mainSource.includes("dataset.phase") || mainSource.includes("data-phase"));
  for (const phase of PHASE_VALUES) {
    const quoted = new RegExp(`["'\`]${phase}["'\`]`);
    assert.ok(quoted.test(mainSource), `フェーズ値 ${phase} が文字列として含まれる`);
  }
});

test("main.js は舞台 #stage に data-place と data-slot を設定する", () => {
  const referencedIds = collectReferencedIds(mainSource);
  assert.ok(indexHtml.includes('id="stage"') || indexHtml.includes("id='stage'"));
  const stageReferenced =
    referencedIds.has("stage") ||
    /\$\s*\(\s*["']stage["']\s*\)/.test(mainSource) ||
    mainSource.includes("#stage");
  assert.equal(stageReferenced, true, "main.js が #stage を参照する");
  const setsPlace =
    /\.dataset\.place\s*=/.test(mainSource) ||
    /setAttribute\s*\(\s*["']data-place["']\s*,/.test(mainSource);
  const setsSlot =
    /\.dataset\.slot\s*=/.test(mainSource) ||
    /setAttribute\s*\(\s*["']data-slot["']\s*,/.test(mainSource);
  assert.equal(setsPlace, true, "main.js が data-place を設定する");
  assert.equal(setsSlot, true, "main.js が data-slot を設定する");
  assert.ok(mainSource.includes("dataset.place") || mainSource.includes("data-place"));
  assert.ok(mainSource.includes("dataset.slot") || mainSource.includes("data-slot"));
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

test("ミニマップは #minimap-svg 配下に data.places の全5件を g[data-place] として生成する", () => {
  assert.ok(collectIndexIds(indexHtml).has("minimap-svg"), "index.html に #minimap-svg がある");
  const dataPlaces = gameData.places;
  assert.ok(Array.isArray(dataPlaces), "game_data.js の places が配列である");
  assert.deepEqual([...dataPlaces].sort(), [...PLACE_VALUES].sort());
  assert.equal(dataPlaces.length, 5);
  const placesIteration =
    /data\.places[\s\S]{0,240}?\.forEach\s*\(/.test(mainSource) ||
    /data\.places\s*\.\s*(?:forEach|map)\s*\(/.test(mainSource) ||
    /for\s*\([^)]*\bof\s+data\.places\b/.test(mainSource);
  assert.equal(placesIteration, true, "main.js が data.places を反復する");
  const assignsDataPlace =
    /data\.places[\s\S]{0,240}?\.forEach\s*\([\s\S]{0,1200}?(?:\.dataset\.place\s*=|setAttribute\s*\(\s*["']data-place["']\s*,)/.test(
      mainSource,
    ) ||
    /data\.places[\s\S]{0,240}?\.(?:map|forEach)\s*\([\s\S]{0,1200}?(?:\.dataset\.place\s*=|setAttribute\s*\(\s*["']data-place["']\s*,)/.test(
      mainSource,
    );
  assert.equal(
    assignsDataPlace,
    true,
    "main.js が data.places の反復内で data-place を設定する",
  );
  const generatedPlaces = new Set(dataPlaces);
  assert.deepEqual([...generatedPlaces].sort(), [...PLACE_VALUES].sort());
  assert.equal(generatedPlaces.size, dataPlaces.length);
});

test("新画面の機械可読 ID が index.html に存在し参照できる", () => {
  const indexIds = collectIndexIds(indexHtml);
  const referencedIds = collectReferencedIds(mainSource);
  for (const id of PRODUCT_SCREEN_IDS) {
    assert.ok(indexIds.has(id), `index.html に #${id} が存在する`);
    const bareDollar = new RegExp(`\\$\\s*\\(\\s*["']${id}["']\\s*\\)`).test(mainSource);
    const quoted = new RegExp(`["'\`]${id}["'\`]`).test(mainSource);
    assert.ok(
      referencedIds.has(id) || bareDollar || quoted,
      `main.js が #${id} を参照または生成する`,
    );
  }
});

test("LLM 設定の機械可読 ID が index.html に存在し main.js が参照する", () => {
  const indexIds = collectIndexIds(indexHtml);
  const referencedIds = collectReferencedIds(mainSource);
  for (const id of ["setting-llm-intents", "setting-llm-endpoint", "setting-llm-model"]) {
    assert.ok(indexIds.has(id), `index.html に #${id} が存在する`);
    const bareDollar = new RegExp(`\\$\\s*\\(\\s*["']${id}["']\\s*\\)`).test(mainSource);
    const quoted = new RegExp(`["'\`]${id}["'\`]`).test(mainSource);
    assert.ok(
      referencedIds.has(id) || bareDollar || quoted,
      `main.js が #${id} を参照する`,
    );
  }
});

test("ギャラリー一覧の data-ending-id とセーブスロットの data-slot 属性が実装される", () => {
  const indexIds = collectIndexIds(indexHtml);
  assert.ok(indexIds.has("gallery-list"));
  assert.ok(indexIds.has("save-slots"));
  const endingAttr =
    /setAttribute\s*\(\s*["']data-ending-id["']\s*,/.test(mainSource) ||
    /\.dataset\.endingId\s*=/.test(mainSource) ||
    /data-ending-id\s*=/.test(mainSource);
  assert.equal(endingAttr, true, "main.js が data-ending-id を設定する");
  const slotAttr =
    /setAttribute\s*\(\s*["']data-slot["']\s*,/.test(mainSource) ||
    /\.dataset\.slot\s*=/.test(mainSource) ||
    /data-slot\s*=/.test(mainSource) ||
    /data-slot=/.test(indexHtml);
  assert.equal(slotAttr, true, "data-slot 属性が実装される");
});

test("index.html は CSP meta を持ち main.js に eval/new Function が無く fetch が存在し XMLHttpRequest/WebSocket/EventSource が無い", () => {
  const cspTag = indexHtml.match(/<meta[^>]*Content-Security-Policy[^>]*>/i);
  assert.ok(cspTag, "CSP meta が存在する");
  for (const directive of ["default-src 'none'", "form-action 'none'", "base-uri 'none'"]) {
    assert.ok(cspTag[0].includes(directive), `CSP に ${directive} がある`);
  }
  const code = stripJsComments(mainSource);
  assert.equal(/\beval\s*\(/.test(code), false, "eval( が無い");
  assert.equal(/\bnew\s+Function\s*\(/.test(code), false, "new Function( が無い");
  assert.equal(/\bfetch\s*\(/.test(code), true, "fetch( が LLM 連携のため存在する");
  assert.equal(/\bXMLHttpRequest\b/.test(code), false, "XMLHttpRequest が無い");
  assert.equal(/\bWebSocket\b/.test(code), false, "WebSocket が無い");
  assert.equal(/\bEventSource\b/.test(code), false, "EventSource が無い");
});

test("index.html の CSP connect-src は loopback のみを許可し wildcard や外部ホストを許可しない", () => {
  const cspTag = indexHtml.match(/<meta[^>]*Content-Security-Policy[^>]*>/i);
  assert.ok(cspTag, "CSP meta が存在する");
  const contentMatch = cspTag[0].match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i);
  assert.ok(contentMatch, "CSP meta に content 属性がある");
  const connectSrcMatch = contentMatch[2].match(/(?:^|;)\s*connect-src\s+([^;]*)/i);
  assert.ok(connectSrcMatch, "CSP に connect-src ディレクティブがある");
  const connectSrc = connectSrcMatch[1].trim();
  assert.notEqual(connectSrc, "", "connect-src が空でない");
  const tokens = connectSrc.split(/\s+/);
  assert.ok(tokens.includes("http://127.0.0.1:*"), "connect-src に http://127.0.0.1:* がある");
  assert.ok(tokens.includes("ws://127.0.0.1:*"), "connect-src に ws://127.0.0.1:* がある");
  assert.equal(/\*/.test(connectSrc.replaceAll("http://127.0.0.1:*", "").replaceAll("ws://127.0.0.1:*", "")), false, "connect-src に単独 * や他の wildcard が無い");
  for (const token of tokens) {
    assert.notEqual(token, "*", "connect-src に単独 * を許可しない");
    const loopbackOnly =
      token === "http://127.0.0.1:*" ||
      token === "ws://127.0.0.1:*" ||
      /^http:\/\/127\.0\.0\.1:\d+$/.test(token) ||
      /^ws:\/\/127\.0\.0\.1:\d+$/.test(token);
    assert.equal(loopbackOnly, true, `connect-src は loopback のみ許可: ${token}`);
  }
  assert.equal(/\bconnect-src\s+\*/i.test(contentMatch[2]), false, "connect-src * が無い");
  assert.equal(/\bconnect-src\s+https:/i.test(contentMatch[2]), false, "connect-src https: が無い");
});

test("styles.css の .btn は min-height 44px 以上を持つ", () => {
  const withoutComments = stripCssComments(stylesSource);
  const blocks = [...withoutComments.matchAll(/\.btn\s*\{([^}]*)\}/g)].map((m) => m[1]);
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

test("index.html にウォッチモードの操作要素と pause の aria-pressed が存在する", () => {
  const indexIds = collectIndexIds(indexHtml);
  for (const id of [
    "btn-watch",
    "watch-controls",
    "btn-watch-pause",
    "btn-watch-speed",
    "btn-watch-exit",
  ]) {
    assert.ok(indexIds.has(id), `index.html に #${id} が存在する`);
  }
  const openTags = indexHtml.match(/<[^>]+>/g) || [];
  const pauseTag = openTags.find((tag) => /id=["']btn-watch-pause["']/.test(tag));
  assert.ok(pauseTag, "index.html に #btn-watch-pause の要素がある");
  assert.equal(/aria-pressed\s*=/.test(pauseTag), true, "#btn-watch-pause が aria-pressed を持つ");
});

test("main.js は data-watch を設定しウォッチ操作 ID をすべて参照し aria-pressed を更新する", () => {
  const setsWatch =
    /\.dataset\.watch\s*=/.test(mainSource) ||
    /setAttribute\s*\(\s*["']data-watch["']\s*,/.test(mainSource);
  assert.equal(setsWatch, true, "main.js が dataset.watch または data-watch を設定する");
  const referencedIds = collectReferencedIds(mainSource);
  for (const id of [
    "btn-watch",
    "watch-controls",
    "btn-watch-pause",
    "btn-watch-speed",
    "btn-watch-exit",
  ]) {
    assert.ok(referencedIds.has(id), `main.js が #${id} を参照する`);
  }
  assert.ok(
    /setAttribute\s*\(\s*["']aria-pressed["']\s*,/.test(mainSource),
    "main.js が aria-pressed を更新する（pause の状態表示）",
  );
});

test("engine.js に Math.random と Date.now が含まれない", () => {
  // main.js の Date.now は演出フォールバックのみ許可し、決定論を担う engine.js は禁止する。
  assert.equal(engineSource.includes("Math.random"), false, "engine.js に Math.random が無い");
  assert.equal(engineSource.includes("Date.now"), false, "engine.js に Date.now が無い");
});


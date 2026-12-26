/**
 * 3D戦闘を、素材まで入った1つの HTML（dist/battle.html）にまとめる。
 *
 * 使い方: cd sample_game/week/battle && npm install && npm run build
 * 元のゲーム（リポジトリ直下の「鉄屑の逃走経路-…」）は読むだけで、変えない。
 * 床や壁の画像は、textures/ にある縮小版を使う。
 */
import { build } from "esbuild";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const base = join(root, readdirSync(root).find((name) => name.startsWith("鉄屑の逃走経路")));
const base64 = (path) => readFileSync(path).toString("base64");

const { outputFiles } = await build({
  entryPoints: [join(here, "match.ts")],
  bundle: true, minify: true, write: false, format: "iife", target: "es2022", charset: "utf8",
  nodePaths: [join(here, "node_modules")],
  plugins: [{
    name: "game",
    setup(b) {
      b.onResolve({ filter: /^@game\// }, ({ path }) => ({ path: join(base, "src", path.slice(6).replace(/\.js$/, ".ts")) }));
    },
  }],
});

const assets = {};
for (const name of readdirSync(join(base, "assets/models"))) assets[`assets/models/${name}`] = base64(join(base, "assets/models", name));
for (const name of ["e", "a", "s"]) assets[`assets/audio/bgm_arena_tier_${name}.mp3`] = base64(join(base, `assets/audio/bgm_arena_tier_${name}.mp3`));
for (const name of readdirSync(join(here, "textures"))) assets[`assets/textures/${name.replace(".webp", ".png")}`] = base64(join(here, "textures", name));

const replaceOnce = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`1か所にあるはずの ${from} が見つかりません`);
  return text.replace(from, () => to);
};
let html = readFileSync(join(base, "index.html"), "utf8")
  .replace(/<script src="https:[^>]*><\/script>/, "")
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, "")
  .replace(/url\('(assets\/fonts\/[^']+)'\)/g, (_, path) => `url(data:font/ttf;base64,${base64(join(base, path))})`);
html = replaceOnce(html, "</head>", `<style>${readFileSync(join(here, "battle.css"), "utf8")}</style>\n</head>`);
const script = outputFiles[0].text.replace(/<\/(script)/gi, "<\\/$1");
html = replaceOnce(html, '<script type="module" src="dist/bundle.js"></script>',
  `<div id="loading">機体を準備しています…</div><div id="decided"><p id="decided-text"></p></div>\n` +
  `<script>window.BATTLE_ASSETS=${JSON.stringify(assets)};</script>\n<script>${script}</script>`);
if (/<script[^>]+src=/.test(html)) throw new Error("外部のスクリプトが残っています");
writeFileSync(join(here, "dist", "battle.html"), html);
console.log(`battle.html: ${(html.length / 1048576).toFixed(1)} MB`);

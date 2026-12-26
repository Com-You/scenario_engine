/**
 * 物語画面の絵。人物、背景、機体をすべて SVG で描く。外部の画像は使わない。
 *
 * WEEK_ART.figure(役, 表情) / .scenery(場所, 時間帯) / .mecha(役)
 */
(function (root) {
  "use strict";

  /* ---------- 人物 ---------- */

  const SKIN = "#f6d3bd";
  const SKIN_SHADE = "#e3b19a";
  const LINE = "#2a2230";

  // 眉、目、口、頬。目は (0,0) を中心に描き、左右に置く
  const FACES = {
    normal: { brow: [0, 0], eye: "open", mouth: "flat" },
    gentle: { brow: [-3, -2], eye: "open", mouth: "smile" },
    smile: { brow: [-5, -3], eye: "arc", mouth: "smile", cheek: 0.45 },
    grin: { brow: [2, 6], eye: "open", mouth: "grin", cheek: 0.25 },
    serious: { brow: [4, 9], eye: "open", mouth: "flat" },
    shout: { brow: [3, 10], eye: "open", mouth: "open" },
    angry: { brow: [6, 14], eye: "narrow", mouth: "frown" },
    sad: { brow: [-2, -11], eye: "half", mouth: "frown" },
    surprise: { brow: [-10, -4], eye: "wide", mouth: "small" },
    shy: { brow: [-3, -8], eye: "aside", mouth: "wave", cheek: 0.8 },
    tired: { brow: [-1, -6], eye: "half", mouth: "smile", shadow: true },
    cry: { brow: [-2, -12], eye: "half", mouth: "wave", cheek: 0.5, tear: true },
    closed: { brow: [-2, -3], eye: "closed", mouth: "flat" },
  };

  const MOUTHS = {
    flat: '<path d="M190 236 q10 2 20 0" class="ln"/>',
    smile: '<path d="M186 232 q14 13 28 0" class="ln"/>',
    grin: `<path d="M183 229 q17 5 34 0 q-3 19 -17 19 q-14 0 -17 -19z" fill="#8c3340" stroke="${LINE}" stroke-width="2"/><path d="M186 231 q14 4 28 0 l-2 5 q-12 3 -24 0z" fill="#fff"/>`,
    open: `<path d="M188 230 q12 -5 24 0 q3 20 -12 20 q-15 0 -12 -20z" fill="#8c3340" stroke="${LINE}" stroke-width="2"/>`,
    frown: '<path d="M188 240 q12 -9 24 0" class="ln"/>',
    small: `<ellipse cx="200" cy="238" rx="5" ry="6.5" fill="#8c3340" stroke="${LINE}" stroke-width="2"/>`,
    wave: '<path d="M187 236 q6 -6 13 0 t13 0" class="ln"/>',
  };

  function eye(kind, color, side) {
    const lash = side < 0
      ? "M-17 -4 Q-12 -17 3 -17 Q15 -15 17 -3" : "M17 -4 Q12 -17 -3 -17 Q-15 -15 -17 -3";
    if (kind === "arc") return '<path d="M-15 2 Q0 -17 15 2" class="lash"/>';
    if (kind === "closed") return '<path d="M-15 -2 Q0 9 15 -2" class="lash"/>';
    const size = { wide: 1.12, narrow: 0.86 }[kind] || 1;
    const dx = kind === "aside" ? 5 : 0;
    const top = kind === "half" ? -5 : kind === "narrow" ? -9 : -16;
    const id = `c${side < 0 ? "l" : "r"}`;
    return `<g transform="scale(1 ${size})">
      <path d="M-15 -3 Q-12 -15 2 -15 Q14 -14 15 -3 Q14 13 0 14 Q-13 13 -15 -3z" fill="#fff"/>
      <g transform="translate(${dx} 0)">
        <ellipse cx="0" cy="0" rx="9.6" ry="13.4" fill="${color}"/>
        <ellipse cx="0" cy="-3" rx="9" ry="8" fill="${LINE}" opacity=".45"/>
        <ellipse cx="0" cy="1" rx="4.4" ry="6.4" fill="${LINE}"/>
        <ellipse cx="0" cy="8" rx="5.6" ry="3.6" fill="#fff" opacity=".35"/>
        <circle cx="-3.6" cy="-5.6" r="3.4" fill="#fff"/><circle cx="4" cy="4.6" r="1.6" fill="#fff"/>
      </g>
      ${top > -16 ? `<path d="M-19 -20 H19 V${top} Q0 ${top - 3} -19 ${top}z" fill="${SKIN}"/>` : ""}
      <path d="${top > -16 ? `M-17 ${top + 2} Q0 ${top - 5} 17 ${top + 2}` : lash}" class="lash" data-eye="${id}"/>
    </g>`;
  }

  function face(mood, look) {
    const f = FACES[mood] || FACES.normal;
    const [lift, tilt] = f.brow;
    const y = 160 + lift;
    return `
      ${f.shadow ? '<path d="M157 203 q13 7 27 0 M216 203 q13 7 27 0" stroke="#a9788f" stroke-width="3" fill="none" opacity=".55"/>' : ""}
      ${f.cheek ? `<g fill="#ee7f86" opacity="${f.cheek}"><ellipse cx="160" cy="212" rx="13" ry="6.5"/><ellipse cx="240" cy="212" rx="13" ry="6.5"/></g>` : ""}
      <g transform="translate(171 189)">${eye(f.eye, look.iris, -1)}</g>
      <g transform="translate(229 189)">${eye(f.eye, look.iris, 1)}</g>
      <path d="M153 ${y - tilt / 3} Q168 ${y - 6} 186 ${y + tilt}" class="brow" stroke="${look.brow}"/>
      <path d="M247 ${y - tilt / 3} Q232 ${y - 6} 214 ${y + tilt}" class="brow" stroke="${look.brow}"/>
      <path d="M200 209 l-3 7 l4 1" stroke="${SKIN_SHADE}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      ${f.tear ? '<path d="M158 204 q-6 15 0 20 q7 -4 2 -20z M243 204 q6 15 0 20 q-7 -4 -2 -20z" fill="#bfe4ff" opacity=".9"/>' : ""}
      ${MOUTHS[f.mouth]}`;
  }

  const HEAD = `
    <path d="M178 250 V300 Q200 322 222 300 V250z" fill="${SKIN_SHADE}"/>
    <ellipse cx="133" cy="196" rx="10" ry="16" fill="${SKIN_SHADE}"/><ellipse cx="267" cy="196" rx="10" ry="16" fill="${SKIN_SHADE}"/>
    <path d="M134 150 Q131 222 160 249 Q184 272 200 274 Q216 272 240 249 Q269 222 266 150 Q262 92 200 92 Q138 92 134 150z" fill="${SKIN}"/>`;

  // 部のジャージ。色と前の開き方だけを変える
  function jersey(main, dark, trim, inner) {
    return `
      <path d="M60 640 Q58 392 118 346 Q152 324 176 306 Q200 330 224 306 Q248 324 282 346 Q342 392 340 640z" fill="${main}"/>
      <path d="M60 640 Q58 392 118 346 Q128 470 112 640z M340 640 Q342 392 282 346 Q272 470 288 640z" fill="${dark}"/>
      <path d="M176 306 L200 402 L224 306 Q200 330 176 306z" fill="${inner}"/>
      <path d="M172 303 Q160 316 158 332 L198 412 V640 M228 303 Q240 316 242 332 L202 412" fill="none" stroke="${trim}" stroke-width="7" stroke-linejoin="round"/>
      <path d="M88 398 Q104 366 140 344 M312 398 Q296 366 260 344" fill="none" stroke="${trim}" stroke-width="6" opacity=".9"/>
      <g transform="translate(262 452)"><path d="M0 -17 L15 -8 V9 L0 18 L-15 9 V-8z" fill="${trim}"/><path d="M-7 -4 H7 M0 -4 V10" stroke="${dark}" stroke-width="4"/></g>`;
  }

  const LOOKS = {
    player: {
      iris: "#2f7fc4", brow: "#33283a",
      back: '<path d="M128 178 Q116 96 200 74 Q286 94 272 178 L262 214 Q200 236 138 214z" fill="#33283f"/>',
      body: jersey("#2d5f9e", "#214877", "#f2f4f8", "#eef1f6"),
      hair: `<path d="M126 176 L112 132 L131 142 L124 96 L150 112 L158 66 L184 92 L208 54 L222 90 L254 68 L252 108 L284 100 L268 140 L288 140 L274 178 Q270 150 254 134 L246 160 L228 126 L214 158 L194 124 L178 162 L162 132 L150 158 Q134 154 126 176z" fill="#4a3a56"/>
        <path d="M150 112 L166 100 L184 92 L196 112 M222 90 L230 108 L252 108" fill="none" stroke="#6d5a7c" stroke-width="5" stroke-linecap="round" opacity=".8"/>`,
    },
    sena: {
      iris: "#8a4fb0", brow: "#7a4563",
      back: `<path d="M126 190 Q112 92 200 78 Q290 92 274 190 L270 262 Q236 250 200 250 Q164 250 130 262z" fill="#a85a83"/>
        <path d="M262 118 Q330 122 332 214 Q334 286 296 330 Q306 262 286 214 Q276 176 254 158z" fill="#b9678f"/>
        <path d="M290 150 Q318 184 314 256" fill="none" stroke="#d58fb1" stroke-width="6" stroke-linecap="round"/>`,
      body: `<path d="M78 640 Q72 404 126 356 Q158 332 178 308 Q200 330 222 308 Q242 332 274 356 Q328 404 322 640z" fill="#f3e7d5"/>
        <path d="M78 640 Q72 404 126 356 Q136 480 126 640z M322 640 Q328 404 274 356 Q264 480 274 640z" fill="#dcc9b0"/>
        <path d="M176 306 L200 396 L224 306 Q200 330 176 306z" fill="#fff"/>
        <path d="M172 304 L150 338 L196 396 L200 372z M228 304 L250 338 L204 396 L200 372z" fill="#fff" stroke="#c7b6a4" stroke-width="2"/>
        <path d="M200 380 L172 366 L174 402z M200 380 L228 366 L226 402z" fill="#c2527c"/><circle cx="200" cy="383" r="8" fill="#a23c64"/>
        <path d="M200 396 V640" stroke="#dcc9b0" stroke-width="3"/><circle cx="210" cy="452" r="5" fill="#b99f7f"/><circle cx="210" cy="520" r="5" fill="#b99f7f"/>
        <path d="M92 372 Q108 346 142 332 L166 640 H118 Q124 470 92 372z" fill="#fdfdfd" opacity=".96"/><path d="M121 600 H163 M120 584 H162" stroke="#7fb2d9" stroke-width="5"/>`,
      hair: `<path d="M126 196 Q112 92 200 74 Q290 92 274 196 Q272 160 258 136 Q240 148 214 118 Q196 152 150 146 Q134 164 126 196z" fill="#c4739b"/>
        <path d="M130 170 Q122 220 140 262 Q146 216 144 168z M270 170 Q278 220 260 262 Q254 216 256 168z" fill="#b9678f"/>
        <path d="M152 112 Q178 92 212 94" fill="none" stroke="#e5a5c4" stroke-width="7" stroke-linecap="round" opacity=".85"/>
        <g transform="translate(268 128) rotate(28)"><path d="M0 0 L-20 -13 V13z M0 0 L20 -13 V13z" fill="#ffd479"/><circle r="6" fill="#e8a93a"/></g>`,
    },
    akagi: {
      iris: "#b5421f", brow: "#7c2a18",
      back: '<path d="M126 180 Q114 92 200 72 Q288 92 274 180 L264 216 Q200 238 136 216z" fill="#8f2c1b"/>',
      body: jersey("#c23b2c", "#92281f", "#ffd9a0", "#2b2430"),
      hair: `<path d="M124 178 L98 140 L126 140 L104 88 L146 104 L142 48 L180 84 L204 34 L226 82 L264 46 L258 104 L298 90 L274 140 L302 142 L276 178 Q272 148 250 132 L232 150 L222 122 L200 146 L180 122 L168 150 L150 132 Q130 148 124 178z" fill="#d9492c"/>
        <path d="M146 104 L164 92 M204 60 L208 88 M258 104 L242 94 M126 140 L142 130" stroke="#ff8b5c" stroke-width="7" stroke-linecap="round" opacity=".8"/>
        <path d="M140 122 Q200 100 260 122 L262 136 Q200 114 138 136z" fill="#f6f0e6"/>`,
      extra: `<path d="M240 214 l14 -8 M243 221 l13 -7" stroke="${SKIN_SHADE}" stroke-width="3" stroke-linecap="round"/>`,
    },
    kurogane_jr: {
      iris: "#6d72b8", brow: "#1d1a28",
      back: '<path d="M124 190 Q110 88 200 72 Q292 88 276 190 L278 256 Q256 276 240 246 L160 246 Q144 276 122 256z" fill="#15131f"/>',
      body: `<path d="M62 640 Q60 396 120 348 Q154 326 176 310 Q200 326 224 310 Q246 326 280 348 Q340 396 338 640z" fill="#2c2b40"/>
        <path d="M62 640 Q60 396 120 348 Q130 470 114 640z M338 640 Q340 396 280 348 Q270 470 286 640z" fill="#1f1e2e"/>
        <path d="M168 282 Q200 306 232 282 L236 336 Q200 360 164 336z" fill="#12111b"/><path d="M168 300 Q200 322 232 300" stroke="#2f2d45" stroke-width="4" fill="none"/>
        <path d="M166 330 L196 440 V640 M234 330 L204 440" stroke="#7f82c9" stroke-width="5" fill="none"/>
        <g transform="translate(262 456)"><path d="M0 -17 L15 -8 V9 L0 18 L-15 9 V-8z" fill="#7f82c9"/><path d="M-7 -4 H7 M0 -4 V10" stroke="#1f1e2e" stroke-width="4"/></g>`,
      hair: `<path d="M124 200 Q108 86 200 68 Q294 86 276 200 Q274 166 262 146 L250 178 L240 132 L216 172 L206 126 L176 184 L172 134 L150 192 L146 150 Q132 168 124 200z" fill="#26233a"/>
        <path d="M126 176 Q114 226 132 270 Q142 226 142 172z M274 176 Q286 226 268 270 Q258 226 258 172z" fill="#1d1a2b"/>
        <path d="M150 116 Q176 88 220 92" fill="none" stroke="#5b5890" stroke-width="7" stroke-linecap="round" opacity=".8"/>`,
    },
    minato: {
      iris: "#3e6f8e", brow: "#27364f",
      back: '<path d="M122 190 Q108 84 200 70 Q294 84 278 190 L300 430 Q276 452 254 430 L246 250 H154 L146 430 Q124 452 100 430z" fill="#263a5c"/>',
      body: `<path d="M74 640 Q70 402 124 354 Q158 330 178 308 Q200 328 222 308 Q242 330 276 354 Q330 402 326 640z" fill="#39424f"/>
        <path d="M74 640 Q70 402 124 354 Q134 480 122 640z M326 640 Q330 402 276 354 Q266 480 278 640z" fill="#2a313c"/>
        <path d="M176 306 L200 430 L224 306 Q200 328 176 306z" fill="#f4f6f8"/>
        <path d="M172 304 L146 340 L166 366 L156 380 L198 470 L200 420z M228 304 L254 340 L234 366 L244 380 L202 470 L200 420z" fill="#4a5563" stroke="#2a313c" stroke-width="2"/>
        <path d="M180 322 Q188 400 214 442" stroke="#d9a441" stroke-width="4" fill="none"/><g transform="translate(219 452) rotate(20)"><rect x="-13" y="-8" width="24" height="15" rx="6" fill="#d9a441"/><circle cx="8" cy="0" r="4" fill="#8a6420"/></g>
        <path d="M202 470 V640" stroke="#2a313c" stroke-width="3"/>`,
      hair: `<path d="M124 200 Q108 84 200 66 Q294 84 276 200 Q276 150 226 112 Q206 150 146 148 Q130 164 124 200z" fill="#33507c"/>
        <path d="M128 164 Q110 270 118 372 Q138 380 142 360 Q132 260 146 160z M272 164 Q290 270 282 372 Q262 380 258 360 Q268 260 254 160z" fill="#2d466d"/>
        <path d="M150 112 Q180 86 222 96" fill="none" stroke="#6d92c4" stroke-width="7" stroke-linecap="round" opacity=".8"/>`,
      extra: `<circle cx="222" cy="222" r="1.8" fill="${LINE}"/>`,
    },
  };

  function figure(id, mood) {
    const look = LOOKS[id];
    if (!look) return "";
    return `<svg viewBox="40 24 320 540" class="figure" aria-hidden="true" focusable="false">
      ${look.back}${look.body}${HEAD}${face(mood, look)}${look.extra || ""}
      <path d="M137 138 Q160 118 200 116 Q240 118 263 138 L262 150 Q200 128 138 150z" fill="${SKIN_SHADE}" opacity=".55"/>
      ${look.hair}</svg>`;
  }

  /** 顔だけの丸い絵。一覧と発言の記録に使う。 */
  function portrait(id, mood) {
    return figure(id, mood || "normal").replace("40 24 320 540", "90 60 220 220").replace("figure", "portrait");
  }

  /* ---------- 機体 ---------- */

  function mecha(id) {
    const [main, dark, glow] = {
      player: ["#3f77bb", "#27496f", "#9fe0ff"], akagi: ["#c9462f", "#7f2a1c", "#ffd08a"],
      kurogane_jr: ["#3d3b57", "#232236", "#b6b9ff"], rival: ["#7d7a66", "#4d4b3e", "#ffe48a"],
    }[id] || ["#777", "#444", "#fff"];
    return `<svg viewBox="0 0 400 520" class="mecha" aria-hidden="true" focusable="false">
      <path d="M150 330 L132 480 H186 L196 340z M250 330 L268 480 H214 L204 340z" fill="${dark}"/>
      <path d="M112 474 H194 V506 H100z M206 474 H288 L300 506 H206z" fill="${main}"/>
      <path d="M142 380 H190 M210 380 H258" stroke="${main}" stroke-width="22"/>
      <path d="M124 146 L200 122 L276 146 L262 286 L200 340 L138 286z" fill="${main}"/>
      <path d="M124 146 L200 172 L276 146 L270 210 L200 236 L130 210z" fill="${dark}" opacity=".55"/>
      <path d="M174 212 H226 L218 262 H182z" fill="#e9e4d4"/><circle cx="200" cy="237" r="13" fill="#c93b32"/>
      <path d="M166 66 H234 L246 112 L200 134 L154 112z" fill="${main}"/><path d="M164 88 H236 L230 104 H170z" fill="${glow}"/>
      <path d="M176 66 L188 34 L196 66z" fill="${dark}"/>
      <path d="M66 138 L128 132 L122 200 L58 196z M334 138 L272 132 L278 200 L342 196z" fill="${main}"/>
      <path d="M66 156 L122 152 M334 156 L278 152" stroke="${dark}" stroke-width="7"/>
      <path d="M72 198 L58 300 H98 L108 198z M328 198 L342 300 H302 L292 198z" fill="${dark}"/>
      <path d="M44 296 H106 L100 356 H50z M356 296 H294 L300 356 H350z" fill="${main}"/>
      <path d="M58 312 H94 M58 330 H94 M306 312 H342 M306 330 H342" stroke="${dark}" stroke-width="6"/>
      <path d="M140 268 l18 10 M250 160 l12 26 M86 172 l14 10" stroke="#e8dcc8" stroke-width="3" opacity=".55"/>
    </svg>`;
  }

  /* ---------- 背景 ---------- */

  const TIMES = {
    morning: { sky: ["#8fbfe6", "#dcecf3", "#fbe7c8"], tint: "#fff0d0", tintO: 0.12, lamp: 0 },
    noon: { sky: ["#5da7e0", "#a9d3ee", "#e8f3f5"], tint: "#ffffff", tintO: 0.04, lamp: 0 },
    evening: { sky: ["#50477f", "#d9775b", "#ffc46e"], tint: "#ff8a3c", tintO: 0.24, lamp: 0.35 },
    night: { sky: ["#0b1330", "#1d2a55", "#3c4678"], tint: "#0f1b48", tintO: 0.46, lamp: 1 },
  };
  const TIME_OF = { 朝: "morning", 昼: "noon", 午後: "noon", 放課後: "evening", 夕方: "evening", 夜: "night" };

  const rects = (list, fill, extra) =>
    list.map(([x, y, w, h, r]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r || 0}" fill="${fill}" ${extra || ""}/>`).join("");
  const windowPane = (x, y, w, h) => `
    <rect x="${x - 14}" y="${y - 14}" width="${w + 28}" height="${h + 28}" fill="#5c4a3e"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#sky)"/>
    <path d="M${x} ${y + h * 0.72} l${w * 0.18} -26 l${w * 0.16} 20 l${w * 0.22} -40 l${w * 0.2} 34 l${w * 0.24} -18 V${y + h} H${x}z" fill="#2c3352" opacity=".55"/>
    <path d="M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}" stroke="#5c4a3e" stroke-width="10"/>`;
  const skyline = (y, color, opacity) => `<path d="M0 ${y} V${y - 90} H90 V${y - 160} H200 V${y - 70} H290 V${y - 210} H380 V${y - 120} H520 V${y - 180} H610 V${y - 60} H740 V${y - 230} H830 V${y - 130} H960 V${y - 90} H1060 V${y - 200} H1160 V${y - 110} H1290 V${y - 170} H1400 V${y - 80} H1500 V${y - 150} H1600 V${y}z" fill="${color}" opacity="${opacity}"/>`;
  const litWindows = (y, lamp) => lamp ? `<g fill="#ffd98a" opacity="${0.75 * lamp}">${rects([[110, y - 140, 14, 18], [150, y - 100, 14, 18], [310, y - 180, 14, 18], [340, y - 120, 14, 18], [545, y - 150, 14, 18], [580, y - 90, 14, 18], [760, y - 200, 14, 18], [800, y - 130, 14, 18], [1080, y - 170, 14, 18], [1120, y - 100, 14, 18], [1320, y - 140, 14, 18], [1360, y - 90, 14, 18]], "#ffd98a")}</g>` : "";
  const stars = (t) => t.lamp === 1 ? `<g fill="#fff">${[[120, 80], [310, 150], [470, 60], [640, 130], [820, 50], [980, 160], [1130, 80], [1290, 140], [1450, 70], [1540, 190], [220, 230], [720, 220]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1.6 + (i % 3)}" opacity="${0.5 + (i % 4) / 8}"/>`).join("")}</g><circle cx="1330" cy="130" r="46" fill="#f5eecb"/><circle cx="1312" cy="118" r="42" fill="#0f1a3d" opacity=".9"/>` : "";
  const spot = (x, w, o) => `<path d="M${x} -20 L${x - w} 900 H${x + w}z" fill="url(#beam)" opacity="${o}"/>`;
  const crowd = (y, rows) => Array.from({ length: rows }, (_, r) =>
    `<path d="M0 ${y + r * 46} ${Array.from({ length: 41 }, (_, i) => `q20 ${-34 - ((i * 7 + r * 5) % 4) * 5} 40 0`).join(" ")} V${y + 300} H0z" fill="${["#1b2038", "#161a30", "#101426"][r % 3]}"/>`).join("");
  const lockers = (x, n) => Array.from({ length: n }, (_, i) => `<g transform="translate(${x + i * 116} 210)"><rect width="110" height="470" fill="#59667a"/><rect x="6" y="6" width="98" height="458" fill="#6b7a90"/><path d="M26 40 H84 M26 56 H84 M26 72 H84" stroke="#4b5768" stroke-width="6"/><rect x="82" y="230" width="9" height="42" fill="#39424f"/></g>`).join("");

  const PLACES = {
    部室: () => `
      <rect width="1600" height="900" fill="#c9ad8b"/><path d="M0 690 H1600 V900 H0z" fill="#8a6444"/><path d="M0 690 H1600" stroke="#5f4430" stroke-width="12"/>
      <path d="M0 760 H1600 M0 836 H1600 M210 690 L120 900 M560 690 L520 900 M1010 690 L1050 900 M1380 690 L1480 900" stroke="#755338" stroke-width="4" opacity=".7"/>
      ${windowPane(1120, 150, 380, 330)}
      <rect x="150" y="140" width="640" height="370" rx="6" fill="#71808c"/><rect x="164" y="154" width="612" height="342" fill="#f3f5f2"/>
      <path d="M220 420 V330 H330 V420 M275 330 V270 H470 V330 M420 420 V330 H530 V420 M600 420 V270 H470 M372 270 V216" stroke="#3b4a5e" stroke-width="6" fill="none"/>
      <path d="M560 196 H730 M560 222 H700 M560 248 H738" stroke="#c4412f" stroke-width="7" stroke-linecap="round"/>
      <circle cx="372" cy="204" r="13" fill="#e8a93a"/>
      <g transform="translate(860 360)"><rect width="190" height="330" fill="#7b5a3e"/>${rects([[14, 18, 162, 84], [14, 120, 162, 84], [14, 222, 162, 90]], "#5c422d")}${rects([[26, 46, 20, 56], [50, 36, 18, 66], [74, 50, 24, 52], [30, 158, 50, 46], [96, 146, 60, 58]], "#c9cfd6")}<circle cx="136" cy="74" r="25" fill="#e8a93a"/><path d="M60 276 h70 v36 h-70z" fill="#c4412f"/></g>
      <path d="M1080 640 H1560 V676 H1080z" fill="#a47a52"/><path d="M1110 676 V860 M1530 676 V860" stroke="#7a583a" stroke-width="18"/>
      <g transform="translate(1180 596)">${[0, 60, 120, 180, 240].map((x, i) => `<path d="M${x} 8 h34 l-4 36 h-26z" fill="${["#e9eef2", "#f2d3c4", "#d5e3ee", "#f0e6c8", "#dedcf0"][i]}"/><path d="M${x + 12} -4 q8 -12 0 -24" stroke="#fff" stroke-width="3" fill="none" opacity=".5"/>`).join("")}</g>
      <path d="M90 700 Q90 612 170 610 H470 Q548 612 548 700 V800 H90z" fill="#4f6f62"/><path d="M130 700 H508 V770 H130z" fill="#64897a"/>`,
    練習場: () => `
      <rect width="1600" height="900" fill="#8d98a3"/><path d="M0 0 H1600 L1420 130 H180z" fill="#66727e"/>
      ${[260, 520, 780, 1040, 1300].map((x) => `<path d="M${x} 130 V660" stroke="#74818d" stroke-width="16"/><rect x="${x - 84}" y="44" width="168" height="16" fill="#fff6d8"/>`).join("")}
      <path d="M0 660 H1600 V900 H0z" fill="#5f6a74"/><path d="M200 900 L560 660 M800 900 V660 M1400 900 L1040 660" stroke="#e8c25a" stroke-width="9" opacity=".7"/>
      <rect x="1240" y="260" width="300" height="400" fill="#505b66"/>${[290, 330, 370, 410, 450, 490, 530, 570, 610].map((y) => `<path d="M1240 ${y} H1540" stroke="#66727e" stroke-width="8"/>`).join("")}
      <g transform="translate(560 170) scale(1.02)" opacity=".96">${mecha("player").replace(/<\/?svg[^>]*>/g, "")}</g>
      <path d="M90 610 h210 v60 h-210z" fill="#c4412f"/><path d="M160 610 v-22 h70 v22" fill="none" stroke="#8f2c1b" stroke-width="12"/>`,
    用具室: () => `
      <rect width="1600" height="900" fill="#8b7a69"/><path d="M0 720 H1600 V900 H0z" fill="#5e4d40"/>
      ${[70, 560, 1060].map((x) => `<g transform="translate(${x} 130)"><rect width="430" height="590" fill="#6d5746"/>${[24, 166, 308, 450].map((y) => `<rect x="16" y="${y}" width="398" height="122" fill="#47382c"/>`).join("")}</g>`).join("")}
      ${rects([[110, 200, 96, 76, 6], [226, 220, 130, 56, 6], [600, 206, 150, 70, 6], [1110, 192, 100, 84, 6], [1240, 210, 190, 66, 6]], "#cfd6db")}
      ${rects([[110, 352, 150, 66, 4], [620, 344, 90, 74, 4], [1120, 350, 230, 68, 4]], "#c4412f")}
      <g fill="#fdfdfd">${[300, 348, 396, 780, 828, 876, 1390].map((x) => `<circle cx="${x}" cy="394" r="24"/><circle cx="${x}" cy="394" r="8" fill="#ccc"/>`).join("")}</g>
      ${rects([[120, 490, 280, 68, 4], [620, 480, 140, 78, 4], [800, 494, 150, 64, 4], [1130, 486, 110, 72, 4]], "#b98f56")}
      <rect x="700" y="640" width="170" height="104" rx="10" fill="#fff"/><path d="M785 660 v62 M754 691 h62" stroke="#c93b32" stroke-width="16"/>
      <path d="M800 0 V64" stroke="#3b2f27" stroke-width="7"/><circle cx="800" cy="84" r="24" fill="#fff2c4"/><circle cx="800" cy="84" r="260" fill="url(#lamp)"/>`,
    ゲーセン: () => `
      <rect width="1600" height="900" fill="#221a40"/><path d="M0 700 H1600 V900 H0z" fill="#171230"/>
      ${[[60, "#ff5fa2"], [360, "#4ad6ff"], [1020, "#ffd34f"], [1320, "#8f7bff"]].map(([x, c]) => `<g transform="translate(${x} 200)"><path d="M0 0 H220 V520 H0z" fill="#33275e"/><path d="M0 0 H220 V64 H0z" fill="${c}"/><rect x="22" y="92" width="176" height="150" fill="#0c0a1c"/><path d="M34 210 L78 150 L112 190 L150 128 L186 210z" fill="${c}" opacity=".75"/><path d="M-12 276 H232 V330 H-12z" fill="#4a3a80"/><circle cx="52" cy="300" r="13" fill="${c}"/><circle cx="130" cy="302" r="9" fill="#fff"/><circle cx="162" cy="302" r="9" fill="${c}"/></g>`).join("")}
      <g transform="translate(650 240)"><path d="M0 0 H300 V460 H0z" fill="#2b3a66"/><rect x="24" y="30" width="252" height="178" fill="#0a1020"/><path d="M60 170 l34 -70 l26 40 M240 170 l-34 -70 l-26 40" stroke="#9fe0ff" stroke-width="9" fill="none"/><path d="M-20 240 H320 V300 H-20z" fill="#3e5290"/><circle cx="60" cy="268" r="15" fill="#c93b32"/><circle cx="240" cy="268" r="15" fill="#3f77bb"/><ellipse cx="140" cy="258" rx="15" ry="6" fill="#e8c25a"/><ellipse cx="172" cy="258" rx="15" ry="6" fill="#e8c25a"/></g>
      <path d="M0 96 H1600" stroke="#ff5fa2" stroke-width="7"/><path d="M0 128 H1600" stroke="#4ad6ff" stroke-width="4"/>
      <circle cx="800" cy="380" r="430" fill="url(#neon)"/><path d="M80 760 H270 M380 790 H570 M1040 770 H1230 M1340 800 H1530" stroke="#fff" stroke-width="5" opacity=".12"/>`,
    屋上: (t) => `
      <rect width="1600" height="900" fill="url(#sky)"/>${stars(t)}${skyline(640, "#39436b", 0.75)}${litWindows(640, t.lamp)}
      <g transform="translate(980 440)"><path d="M0 200 V80 Q160 -20 320 80 V200z" fill="#2c3352"/><path d="M20 96 Q160 6 300 96" stroke="#ffd98a" stroke-width="8" fill="none" opacity="${0.35 + t.lamp * 0.6}"/></g>
      <path d="M0 640 H1600 V900 H0z" fill="#8b8f98"/><path d="M0 760 H1600 M400 640 L300 900 M800 640 V900 M1200 640 L1300 900" stroke="#757a84" stroke-width="5"/>
      <g stroke="#59606d" fill="none"><path d="M0 330 H1600 M0 640 H1600" stroke-width="13"/><path d="${Array.from({ length: 9 }, (_, i) => `M${i * 200} 330 V640`).join(" ")}" stroke-width="13"/><path d="${Array.from({ length: 40 }, (_, i) => `M${i * 44 - 80} 640 L${i * 44 + 120} 330 M${i * 44 + 120} 640 L${i * 44 - 80} 330`).join(" ")}" stroke-width="2" opacity=".55"/></g>
      <g transform="translate(90 420)"><path d="M0 0 H330" stroke="#dfe3e8" stroke-width="8"/>${[14, 92, 170, 248].map((x, i) => `<path d="M${x} 2 h62 v${110 + (i % 2) * 14} q-31 10 -62 0z" fill="${i % 2 ? "#dcecf7" : "#fff"}"/><path d="M${x} 92 h62" stroke="#7fb2d9" stroke-width="7"/>`).join("")}</g>`,
    商店街: (t) => `
      <rect width="1600" height="900" fill="url(#sky)"/>${stars(t)}${skyline(480, "#232b4c", 0.8)}
      <path d="M0 160 L520 330 V690 H0z" fill="#43364a"/><path d="M1600 120 L1060 320 V690 H1600z" fill="#4c3b41"/>
      <path d="M520 690 H1060 L1600 900 H0z" fill="#4a4757"/><path d="M790 690 L760 900" stroke="#6b6778" stroke-width="6"/>
      <path d="M0 330 L500 420 V480 L0 420z" fill="#b8503c"/><path d="M80 344 L90 434 M200 366 L205 452 M320 388 L322 466 M430 408 L430 476" stroke="#f4e5cf" stroke-width="26" opacity=".85"/>
      <path d="M40 470 L470 500 V676 L40 720z" fill="#ffdf9b" opacity=".88"/>
      <g transform="translate(1130 300)"><path d="M0 40 L450 -34 V72 L0 118z" fill="#2f6f73"/><path d="M20 128 L430 92 V420 L20 390z" fill="#ffd98a"/><path d="M20 280 L430 278 V420 L20 390z" fill="#7a4f34"/>
        <text x="66" y="96" font-size="58" font-weight="700" fill="#fff" transform="rotate(-9 66 96)" font-family="sans-serif">たい焼き</text>
        ${[80, 180, 280].map((x) => `<g transform="translate(${x} 250)"><path d="M0 0 q34 -28 62 0 l22 -16 v34 l-22 -14 q-28 26 -62 -4z" fill="#c07a35"/><circle cx="14" cy="-3" r="3" fill="#5c3414"/></g>`).join("")}</g>
      ${[[250, 190], [520, 250], [790, 270], [1040, 244]].map(([x, y]) => `<g><circle cx="${x}" cy="${y}" r="130" fill="url(#lamp)"/><ellipse cx="${x}" cy="${y}" rx="30" ry="36" fill="#e4573d"/><path d="M${x - 16} ${y - 36} h32 M${x - 16} ${y + 36} h32" stroke="#2a2230" stroke-width="7"/></g>`).join("")}
      <path d="M0 130 Q400 240 800 226 T1600 100" stroke="#2a2230" stroke-width="5" fill="none"/>`,
    帰り道: (t) => `
      <rect width="1600" height="900" fill="url(#sky)"/>${stars(t)}${skyline(560, "#202a4d", 0.85)}${litWindows(560, t.lamp)}
      <path d="M0 560 H1600 V900 H0z" fill="#2f3a4d"/><path d="M640 560 H900 L1500 900 H120z" fill="#4b5366"/><path d="M768 580 L752 640 M744 680 L720 770 M706 810 L680 900" stroke="#d9dde6" stroke-width="10" opacity=".7"/>
      <path d="M0 470 H520 V600 H0z" fill="#59506a"/><path d="M0 500 H520 M0 536 H520 M0 572 H520" stroke="#483f58" stroke-width="5"/>
      ${[[420, 1], [1230, 1.25]].map(([x, k]) => `<g transform="translate(${x} ${620 - 440 * k}) scale(${k})"><path d="M0 440 V20 Q0 0 24 0 H60" stroke="#1d2233" stroke-width="13" fill="none"/><circle cx="66" cy="14" r="190" fill="url(#lamp)"/><path d="M42 4 h48 l10 18 h-68z" fill="#fff0bf"/></g>`).join("")}
      <path d="M1290 560 Q1330 430 1430 440 Q1560 420 1600 520 V600 H1290z" fill="#1f2c33"/>`,
    アリーナ外周: (t) => PLACES.帰り道(t) + `<g transform="translate(560 300)"><path d="M0 262 V120 Q240 -40 480 120 V262z" fill="#161d38"/><path d="M20 138 Q240 -14 460 138" stroke="#ffd98a" stroke-width="9" fill="none"/><path d="M40 190 H440" stroke="#ffd98a" stroke-width="7" opacity=".55" stroke-dasharray="26 20"/></g>`,
    アリーナ控室: () => `
      <rect width="1600" height="900" fill="#b9bfc6"/><path d="M0 690 H1600 V900 H0z" fill="#6f7780"/>${lockers(60, 6)}
      <rect x="930" y="180" width="440" height="250" rx="10" fill="#2b323c"/><rect x="948" y="198" width="404" height="214" fill="#3c5c86"/><path d="M948 352 q100 -70 202 -20 t202 -30 v110 h-404z" fill="#2a4263"/><path d="M1010 260 h110 M1180 260 h110" stroke="#ffd98a" stroke-width="12"/><circle cx="1150" cy="260" r="12" fill="#fff"/>
      <path d="M860 640 H1500 V690 H860z" fill="#8c6a4a"/><path d="M900 690 V800 M1460 690 V800" stroke="#5b442f" stroke-width="18"/>
      <path d="M1440 0 H1600 V690 H1440z" fill="#8d959e"/><rect x="1462" y="180" width="118" height="510" fill="#a65342"/><circle cx="1484" cy="450" r="10" fill="#f2d08a"/>
      <path d="M0 40 H1440" stroke="#fff8e0" stroke-width="22"/>`,
    控室の裏: () => `
      <rect width="1600" height="900" fill="#7f868d"/><path d="M0 0 H1600 L1080 260 H520z" fill="#5f666d"/><path d="M0 900 L520 620 H1080 L1600 900z" fill="#565d64"/><path d="M520 260 H1080 V620 H520z" fill="#a4abb1"/>
      <path d="M700 340 H900 V620 H700z" fill="#ffe9b8"/><circle cx="800" cy="480" r="330" fill="url(#lamp)"/><path d="M0 120 L520 320 M0 160 L520 336" stroke="#c4412f" stroke-width="14"/><path d="M0 330 L520 400" stroke="#4d545b" stroke-width="20"/>
      <path d="M1180 470 h230 v190 h-230z" fill="#9b7446"/><path d="M1180 540 h230 M1295 470 v190" stroke="#7d5b35" stroke-width="8"/><path d="M1270 380 h190 v90 h-190z" fill="#b38a58"/><path d="M1080 260 L1600 60 M1080 300 L1600 170" stroke="#4d545b" stroke-width="10"/>`,
    アリーナの裏: (t) => `
      <rect width="1600" height="900" fill="url(#sky)"/>${skyline(560, "#4a3b5c", 0.7)}
      <path d="M0 0 H420 V700 H0z M1180 0 H1600 V700 H1180z M0 0 H1600 V150 H0z" fill="#474b57"/><path d="M420 150 H1180 V190 H420z" fill="#e8c25a"/><path d="${Array.from({ length: 13 }, (_, i) => `M${430 + i * 60} 190 l30 -40`).join(" ")}" stroke="#2a2230" stroke-width="16"/>
      <path d="M0 700 H1600 V900 H0z" fill="#5b5a63"/><path d="M420 700 H1180 L1420 900 H180z" fill="#ffb669" opacity=".45"/>
      <path d="M60 500 h220 v200 h-220z" fill="#8a6b45"/><path d="M100 380 h180 v120 h-180z" fill="#9d7c52"/><path d="M1280 560 h240 v140 h-240z" fill="#66707c"/><path d="M1300 520 h200 v40 h-200z" fill="#7a8592"/>`,
    アリーナ: () => `
      <rect width="1600" height="900" fill="#141931"/>${spot(320, 300, 0.75)}${spot(1280, 300, 0.75)}${spot(800, 260, 0.45)}
      ${crowd(430, 3)}<path d="M0 600 H1600 V900 H0z" fill="#39415f"/><ellipse cx="800" cy="760" rx="720" ry="120" fill="#4b557a"/><ellipse cx="800" cy="760" rx="720" ry="120" fill="none" stroke="#ffd98a" stroke-width="7"/><path d="M800 640 V880" stroke="#ffd98a" stroke-width="5" opacity=".6"/>
      <rect x="600" y="70" width="400" height="140" rx="8" fill="#0b0f20" stroke="#5a658f" stroke-width="8"/><path d="M650 120 h120 M830 120 h120" stroke="#ffd34f" stroke-width="16"/><circle cx="800" cy="120" r="8" fill="#fff"/><path d="M650 168 h300" stroke="#4ad6ff" stroke-width="7" opacity=".7"/>`,
    日本一決定戦: () => `
      <rect width="1600" height="900" fill="#10142c"/>${[140, 460, 800, 1140, 1460].map((x, i) => spot(x, 230 + (i % 2) * 60, 0.62)).join("")}
      ${crowd(360, 5)}<path d="M0 620 H1600 V900 H0z" fill="#3b3354"/><ellipse cx="800" cy="770" rx="740" ry="125" fill="#574a78"/><ellipse cx="800" cy="770" rx="740" ry="125" fill="none" stroke="#ffd34f" stroke-width="10"/>
      <rect x="470" y="40" width="660" height="190" rx="10" fill="#0b0f20" stroke="#ffd34f" stroke-width="8"/>
      <text x="800" y="118" text-anchor="middle" font-size="46" font-weight="700" fill="#ffd34f" font-family="sans-serif">日本一決定戦</text>
      <text x="800" y="190" text-anchor="middle" font-size="38" fill="#fff" font-family="sans-serif">蒼井ハヤト　対　黒羽レン</text>
      <g fill="#ffd98a" opacity=".85">${Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 173) % 1600}" cy="${300 + ((i * 67) % 210)}" r="${2 + (i % 3)}"/>`).join("")}</g>`,
    病院: () => `
      <rect width="1600" height="900" fill="#d7e0e2"/><path d="M0 700 H1600 V900 H0z" fill="#aebbbf"/>${windowPane(160, 150, 400, 330)}
      <path d="M700 520 H1420 V640 H700z" fill="#fff"/><path d="M700 640 H1420 V690 H700z" fill="#9fb4bd"/><path d="M720 690 V800 M1400 690 V800" stroke="#7d8f97" stroke-width="16"/><path d="M690 420 h26 v270 h-26z" fill="#7d8f97"/><path d="M730 470 h170 q20 0 20 50 h-190z" fill="#eef4f6"/>
      <path d="M1500 200 V800 M1460 206 H1540" stroke="#8c9ba2" stroke-width="9"/><path d="M1462 210 h34 v80 h-34z" fill="#cfe8f3"/><path d="M1479 290 Q1460 440 1330 520" stroke="#9fc3d3" stroke-width="4" fill="none"/>
      <path d="M1000 0 V500" stroke="#c3d2d5" stroke-width="180" opacity=".45"/>`,
    居間: () => `
      <rect width="1600" height="900" fill="#a28566"/><path d="M0 660 H1600 V900 H0z" fill="#7b8a55"/><path d="M400 660 L300 900 M800 660 V900 M1200 660 L1300 900" stroke="#4d5736" stroke-width="10"/>
      ${[120, 460, 800, 1140].map((x) => `<g><rect x="${x}" y="130" width="330" height="530" fill="#5a422e"/><rect x="${x + 14}" y="146" width="302" height="498" fill="#efe4cc"/><path d="M${x + 114} 146 V644 M${x + 216} 146 V644 M${x + 14} 312 H${x + 316} M${x + 14} 478 H${x + 316}" stroke="#5a422e" stroke-width="7"/></g>`).join("")}
      <path d="M420 720 H1180 L1240 790 H360z" fill="#6b4a30"/><path d="M700 690 h44 l-6 34 h-32z M880 690 h44 l-6 34 h-32z" fill="#dfe6e2"/><circle cx="800" cy="60" r="330" fill="url(#lamp)"/>`,
  };
  PLACES.アリーナ通路 = PLACES.控室の裏;

  let drawn = 0;

  function scenery(place, time) {
    const key = TIME_OF[time] || "noon";
    const t = TIMES[key];
    const draw = PLACES[place] || PLACES.部室;
    const indoorShow = ["アリーナ", "日本一決定戦", "ゲーセン"].includes(place);
    const markup = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" class="scenery" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.sky[0]}"/><stop offset=".6" stop-color="${t.sky[1]}"/><stop offset="1" stop-color="${t.sky[2]}"/></linearGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff5cf" stop-opacity=".7"/><stop offset="1" stop-color="#fff5cf" stop-opacity="0"/></linearGradient>
        <radialGradient id="lamp"><stop offset="0" stop-color="#ffe5a0" stop-opacity=".7"/><stop offset="1" stop-color="#ffe5a0" stop-opacity="0"/></radialGradient>
        <radialGradient id="neon"><stop offset="0" stop-color="#8f7bff" stop-opacity=".35"/><stop offset="1" stop-color="#8f7bff" stop-opacity="0"/></radialGradient>
      </defs>
      ${draw(t)}
      ${indoorShow ? "" : `<rect width="1600" height="900" fill="${t.tint}" opacity="${t.tintO}" style="mix-blend-mode:${key === "night" ? "multiply" : "soft-light"}"/>`}
    </svg>`;
    // 2枚の背景を重ねて切り替えるので、グラデーションの id を1枚ごとに変える
    drawn += 1;
    return markup.replace(/(id="|url\(#)(sky|beam|lamp|neon)/g, `$1$2-${drawn}`);
  }

  root.WEEK_ART = { figure, portrait, mecha, scenery, moods: Object.keys(FACES), places: Object.keys(PLACES), figures: Object.keys(LOOKS) };
})(typeof window === "undefined" ? globalThis : window);

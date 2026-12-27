/**
 * 宿の部屋、人、見取り図の絵。すべて SVG で描き、外部の画像は使わない。
 *
 * KNOCK_ART.room(場所) / .figure(人, 表情) / .plan(場所の一覧)
 */
(function (root) {
  "use strict";

  const LINE = "#2b1d1a";

  /* ---------- 人 ---------- */

  // 眉の高さと傾き、目、口
  const FACES = {
    normal: [0, 0, "open", "flat"], gentle: [-1, -3, "soft", "smile"], smile: [-3, -3, "arc", "smile"], grin: [-1, 4, "open", "grin"],
    serious: [3, 7, "open", "flat"], angry: [5, 13, "narrow", "bared"], shout: [2, 10, "wide", "open"], sad: [-1, -10, "down", "frown"],
    surprise: [-8, -3, "wide", "small"], shy: [-2, -6, "down", "smile"], tired: [0, -6, "soft", "frown"], cry: [-1, -12, "down", "frown", true],
  };
  const MOUTHS = {
    flat: '<path d="M187 243 q13 2 26 0"/>', smile: '<path d="M184 239 q16 11 32 0"/>', frown: '<path d="M187 246 q13 -7 26 0"/>',
    grin: '<path d="M181 237 q19 5 38 0 q-4 17 -19 17 q-15 0 -19 -17z" fill="#6e2b2b"/><path d="M185 239 q15 4 30 0 l-2 5 q-13 3 -26 0z" fill="#fff" stroke="none"/>',
    open: '<path d="M186 236 q14 -5 28 0 q2 22 -14 22 q-16 0 -14 -22z" fill="#6e2b2b"/>', small: '<ellipse cx="200" cy="244" rx="5" ry="6" fill="#6e2b2b"/>',
    bared: '<path d="M183 243 q17 -8 34 0 q-2 10 -17 10 q-15 0 -17 -10z" fill="#6e2b2b"/><path d="M187 243 h26" stroke="#fff" stroke-width="4"/>',
  };

  function eye(kind, look, side) {
    const w = look.eye || 1;
    if (kind === "arc") return `<path d="M-14 3 Q0 -11 14 3" class="lash"/>`;
    const open = { open: 9, soft: 7, wide: 12, narrow: 6, down: 5 }[kind] * w;
    const drop = kind === "down" ? 3 : 0;
    return `<path d="M-15 0 Q-4 ${-open - 3} 15 ${side * -1} Q6 ${open} -8 ${open * 0.7} Q-14 5 -15 0z" fill="#fbf6ee" transform="scale(${side} 1)"/>
      <circle cx="0" cy="${drop - 0.5}" r="${Math.min(7.2, open * 0.86)}" fill="${look.iris}"/><circle cx="0" cy="${drop - 0.5}" r="${Math.min(3.6, open * 0.4)}" fill="#1a1010"/>
      <circle cx="-2.4" cy="${drop - 3.4}" r="1.9" fill="#fff"/>
      <path d="M-16 1 Q-4 ${-open - 4} 16 ${side * -1}" class="lash" transform="scale(${side} 1)"/>
      ${kind === "down" ? `<path d="M-14 -6 Q0 -12 14 -6" class="lid"/>` : ""}`;
  }

  function face(mood, look) {
    const [lift, tilt, kind, mouth, tear] = FACES[mood] || FACES.normal;
    const y = 172 + lift;
    const b = look.browWidth || 4.5;
    return `
      <g transform="translate(170 196)">${eye(kind, look, -1)}</g><g transform="translate(230 196)">${eye(kind, look, 1)}</g>
      <g fill="none" stroke="${look.brow}" stroke-width="${b}" stroke-linecap="round">
        <path d="M152 ${y - tilt / 3} Q168 ${y - 7} 186 ${y + tilt}"/><path d="M248 ${y - tilt / 3} Q232 ${y - 7} 214 ${y + tilt}"/></g>
      <path d="M200 198 q-6 16 -5 22 q4 4 10 1" fill="none" stroke="${look.shade}" stroke-width="2.6" stroke-linecap="round"/>
      ${tear ? '<path d="M160 208 q-6 20 0 26 q7 -5 2 -26z M240 208 q6 20 0 26 q-7 -5 -2 -26z" fill="#cfe6f5" opacity=".85"/>' : ""}
      <g fill="none" stroke="${LINE}" stroke-width="2.6" stroke-linecap="round">${MOUTHS[mouth]}</g>`;
  }

  const LOOKS = {
    sumie: {
      skin: "#efc8a8", shade: "#cf9c7c", iris: "#5a4033", brow: "#7d746f", eye: 0.85, jaw: 0,
      back: '<ellipse cx="200" cy="76" rx="44" ry="30" fill="#8d8682"/><path d="M128 190 Q112 88 200 80 Q288 88 272 190 L262 220 H138z" fill="#77706d"/>',
      hair: '<path d="M130 190 Q116 92 200 86 Q284 92 270 190 Q268 146 234 122 Q200 106 166 122 Q132 146 130 190z" fill="#a09995"/><path d="M150 128 Q174 104 200 104 Q226 104 250 128 M166 114 Q184 100 200 98" fill="none" stroke="#c9c3bf" stroke-width="4"/><path d="M168 70 L236 82" stroke="#b0413a" stroke-width="6" stroke-linecap="round"/><circle cx="238" cy="82" r="8" fill="#d9a441"/>',
      extra: '<path d="M150 214 q-5 6 -4 12 M250 214 q5 6 4 12 M172 232 q-6 8 -4 16 M228 232 q6 8 4 16 M176 152 q24 -5 48 0" fill="none" stroke="#cf9c7c" stroke-width="2.4" stroke-linecap="round"/>',
      body: '<path d="M62 640 Q60 414 116 356 Q158 330 180 300 H220 Q242 330 284 356 Q340 414 338 640z" fill="#2c3a5a"/><path d="M62 640 Q60 414 116 356 Q132 480 116 640z M338 640 Q340 414 284 356 Q268 480 284 640z" fill="#212c46"/><path d="M178 300 L214 420 L160 470 L132 350 Q160 330 178 300z" fill="#33446a"/><path d="M222 300 L186 420 L240 470 L268 350 Q240 330 222 300z" fill="#2c3a5a"/><path d="M176 304 L202 388 L224 304 L232 316 L202 412 L168 316z" fill="#f1ebdf"/><path d="M118 480 H282 L290 640 H110z" fill="#f3efe6"/><path d="M118 480 H282 M112 520 q88 14 176 0" fill="none" stroke="#d5cdbd" stroke-width="4"/>',
    },
    riku: {
      skin: "#e9bd98", shade: "#c68f6c", iris: "#3a2a22", brow: "#241a18", browWidth: 6, jaw: 4,
      back: '<path d="M130 184 Q120 92 200 84 Q280 92 270 184 L262 214 H138z" fill="#1d1717"/>',
      hair: '<path d="M128 184 L120 138 L138 146 L142 104 L166 122 L186 88 L206 118 L238 94 L244 128 L272 122 L266 154 L280 160 L270 184 Q266 160 250 148 L226 158 L212 140 L190 162 L172 144 L150 162 Q134 164 128 184z" fill="#2c2322"/><path d="M126 138 Q200 104 274 138 L278 158 Q200 122 122 158z" fill="#e8e2d4"/><path d="M270 144 l26 -10 l-6 18 l14 12 l-32 -6z" fill="#d6cfbe"/>',
      body: '<path d="M54 640 Q50 398 116 350 Q156 330 176 304 H224 Q244 330 284 350 Q350 398 346 640z" fill="#e9e4d8"/><path d="M54 640 Q50 398 116 350 Q128 480 112 640z M346 640 Q350 398 284 350 Q272 480 288 640z" fill="#cbc4b4"/><path d="M176 304 L200 376 L224 304 L240 330 L206 404 H194 L160 330z" fill="#fbf8f0"/><path d="M132 400 H268 L282 640 H118z" fill="#27455a"/><path d="M132 400 L156 346 M268 400 L244 346" stroke="#27455a" stroke-width="11"/><path d="M158 500 H242 V570 H158z" fill="#1f394b"/><path d="M226 498 q8 18 2 30" fill="none" stroke="#c0392b" stroke-width="4"/><circle cx="228" cy="532" r="6" fill="#d9a441"/>',
    },
    akari: {
      skin: "#f4d5c0", shade: "#d3a58c", iris: "#4d5a66", brow: "#3a2c2c", browWidth: 3.8, jaw: -3,
      back: '<path d="M122 200 Q108 84 200 78 Q292 84 278 200 L284 292 Q250 312 236 280 H164 Q150 312 116 292z" fill="#33272a"/>',
      hair: '<path d="M124 206 Q108 86 200 80 Q292 86 276 206 Q274 160 244 132 Q220 164 150 170 Q132 176 124 206z" fill="#4a393b"/><path d="M126 176 Q112 250 122 296 Q142 300 146 280 Q134 228 142 172z M274 176 Q288 250 278 296 Q258 300 254 280 Q266 228 258 168z" fill="#40312f"/><path d="M150 116 Q178 96 214 98" fill="none" stroke="#7c6460" stroke-width="6" stroke-linecap="round" opacity=".7"/>',
      body: '<path d="M66 640 Q62 410 122 358 Q158 338 178 306 H222 Q242 338 278 358 Q338 410 334 640z" fill="#6d6a75"/><path d="M66 640 Q62 410 122 358 Q136 480 122 640z M334 640 Q338 410 278 358 Q264 480 278 640z" fill="#55525d"/><path d="M160 290 Q200 326 240 290 L254 336 Q200 372 146 336z" fill="#e7ddd0"/><path d="M150 318 Q200 352 250 318" fill="none" stroke="#c9bdac" stroke-width="5"/><path d="M200 366 V640" stroke="#48454f" stroke-width="4"/><path d="M188 420 h-14 M188 480 h-14 M188 540 h-14" stroke="#c9a56a" stroke-width="8" stroke-linecap="round"/>',
    },
    kurobe: {
      skin: "#dfa983", shade: "#b57e5b", iris: "#33241f", brow: "#2a211f", browWidth: 8.5, eye: 0.82, jaw: 14,
      back: '<path d="M126 180 Q120 92 200 84 Q280 92 274 180 L266 206 H134z" fill="#2b2523"/>',
      hair: '<path d="M126 186 Q118 90 200 84 Q282 90 274 186 Q272 152 250 134 Q206 118 150 134 Q128 152 126 186z" fill="#37302d"/><path d="M146 124 Q200 92 254 124 M156 112 Q200 86 244 112" fill="none" stroke="#5e5550" stroke-width="4"/><path d="M130 170 l-2 26 M270 170 l2 26" stroke="#8a817b" stroke-width="8"/>',
      extra: '<path d="M172 231 Q186 224 200 230 Q214 224 228 231 Q216 238 200 234 Q184 238 172 231z" fill="#2a211f"/><path d="M160 214 q-4 8 0 14 M240 214 q4 8 0 14 M174 150 q26 -6 52 0 M178 142 q22 -5 44 0" fill="none" stroke="#b57e5b" stroke-width="2.6" stroke-linecap="round"/>',
      body: '<path d="M30 640 Q30 392 104 346 Q156 326 172 306 H228 Q244 326 296 346 Q370 392 370 640z" fill="#4a3426"/><path d="M30 640 Q30 392 104 346 Q124 480 104 640z M370 640 Q370 392 296 346 Q276 480 296 640z" fill="#38271c"/><path d="M170 308 L200 440 L230 308z" fill="#efe9dc"/><path d="M190 342 h20 l-4 18 l8 74 l-14 18 l-14 -18 l8 -74z" fill="#8c2f2a"/><path d="M168 300 Q104 330 92 382 Q124 392 138 420 Q150 446 176 470 Q168 380 180 330z M232 300 Q296 330 308 382 Q276 392 262 420 Q250 446 224 470 Q232 380 220 330z" fill="#a58a6a"/><path d="M118 350 l14 14 M112 374 l20 8 M146 338 l8 18 M150 420 l14 4 M282 350 l-14 14 M288 374 l-20 8 M254 338 l-8 18 M250 420 l-14 4" stroke="#7d6549" stroke-width="5" stroke-linecap="round"/>',
    },
    hina: {
      skin: "#f7d7bd", shade: "#dba786", iris: "#5b3a24", brow: "#33211a", browWidth: 4, eye: 1.25, jaw: -8, scale: 0.76,
      back: '<path d="M118 200 Q104 82 200 74 Q296 82 282 200 L276 246 Q200 262 124 246z" fill="#2c1d1a"/>',
      hair: '<path d="M120 200 Q104 82 200 76 Q296 82 280 200 L274 238 L258 236 L256 168 H144 L142 236 L126 238z" fill="#3d2924"/><path d="M144 120 Q172 96 214 98" fill="none" stroke="#7b5548" stroke-width="7" stroke-linecap="round" opacity=".7"/><path d="M252 112 l24 -14 v28z M252 112 l-22 -16 v30z" fill="#e4b04a"/><circle cx="252" cy="112" r="6" fill="#b9822a"/>',
      extra: '<g fill="#e8866e" opacity=".4"><ellipse cx="156" cy="222" rx="13" ry="7"/><ellipse cx="244" cy="222" rx="13" ry="7"/></g>',
      body: '<path d="M64 640 Q58 420 122 360 Q160 338 180 308 H220 Q240 338 278 360 Q342 420 336 640z" fill="#a8332c"/><path d="M64 640 Q58 420 122 360 Q136 480 122 640z M336 640 Q342 420 278 360 Q264 480 278 640z" fill="#842620"/><path d="M174 306 L190 640 H210 L226 306 Q200 332 174 306z" fill="#f0e2c4"/><path d="M168 304 L184 640 M232 304 L216 640" stroke="#2a1d1c" stroke-width="17"/><g fill="#e4b04a"><circle cx="104" cy="450" r="10"/><circle cx="138" cy="530" r="10"/><circle cx="296" cy="450" r="10"/><circle cx="262" cy="530" r="10"/><circle cx="98" cy="590" r="10"/><circle cx="302" cy="590" r="10"/></g>',
    },
  };

  function figure(id, mood) {
    const k = LOOKS[id];
    if (!k) return "";
    const j = k.jaw;
    const s = k.scale || 1;
    return `<svg viewBox="10 30 380 610" preserveAspectRatio="xMidYMax" class="figure" aria-hidden="true" focusable="false">
      <defs><filter id="lit-${id}" x="0" y="0" width="1" height="1"><feOffset in="SourceAlpha" dx="-20" dy="6" result="a"/><feGaussianBlur in="a" stdDeviation="12" result="b"/><feFlood flood-color="#0b1030" flood-opacity=".55"/><feComposite in2="b" operator="out"/><feComposite in2="SourceAlpha" operator="in" result="cold"/><feOffset in="SourceAlpha" dx="12" dy="4" result="c"/><feGaussianBlur in="c" stdDeviation="7" result="d"/><feFlood flood-color="#ffb45a" flood-opacity=".6"/><feComposite in2="d" operator="out"/><feComposite in2="SourceAlpha" operator="in" result="warm"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="cold"/><feMergeNode in="warm"/></feMerge></filter></defs>
      <g transform="translate(${200 - 200 * s} ${640 - 640 * s}) scale(${s})" filter="url(#lit-${id})">
      ${k.back}${k.body}
      <path d="M176 254 V304 Q200 326 224 304 V254z" fill="${k.shade}"/>
      <ellipse cx="131" cy="204" rx="10" ry="17" fill="${k.shade}"/><ellipse cx="269" cy="204" rx="10" ry="17" fill="${k.shade}"/>
      <path d="M133 158 Q${130 - j / 3} 230 ${160 - j} ${258 + j / 3} Q184 280 200 282 Q216 280 ${240 + j} ${258 + j / 3} Q${270 + j / 3} 230 267 158 Q262 100 200 100 Q138 100 133 158z" fill="${k.skin}"/>
      <path d="M233 110 Q262 130 267 160 Q${270 + j / 3} 230 ${240 + j} ${258 + j / 3} Q222 276 206 281 Q246 240 242 190 Q240 140 233 110z" fill="${k.shade}" opacity=".35"/>
      ${face(mood, k)}${k.extra || ""}
      <path d="M136 152 Q200 118 264 152 L262 168 Q200 134 138 168z" fill="${k.shade}" opacity=".45"/>
      ${k.hair}</g></svg>`;
  }

  /* ---------- 部屋 ---------- */

  const lamp = (x, y, r, color, id) => `<radialGradient id="${id}" cx="${x}" cy="${y}" r="${r}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${color}" stop-opacity=".85"/><stop offset=".35" stop-color="${color}" stop-opacity=".32"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
  const glow = (id) => `<rect width="1600" height="900" fill="url(#${id})" class="glow"/>`;
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const boards = (y, color, line) => `<rect y="${y}" width="1600" height="${900 - y}" fill="${color}"/>${repeat(13, (i) => `<path d="M${800 + (i - 6) * 74} ${y} L${800 + (i - 6) * 330} 900" stroke="${line}" stroke-width="4"/>`)}`;
  const tatami = (y) => `<rect y="${y}" width="1600" height="${900 - y}" fill="#5d5836"/><path d="M0 ${y + 70} H1600 M0 ${y + 190} H1600" stroke="#2f2c1c" stroke-width="9"/><path d="M620 ${y} L420 900 M980 ${y} L1180 900" stroke="#2f2c1c" stroke-width="9"/>`;
  const beams = '<path d="M0 0 H1600 V56 H0z M118 0 h54 V900 h-54z M1428 0 h54 V900 h-54z" fill="#22150f"/><path d="M0 56 H1600" stroke="#110a07" stroke-width="8"/>';
  const shoji = (x, y, w, h, light) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${light}"/><path d="M${x} ${y} h${w} v${h} h${-w}z ${repeat(3, (i) => `M${x + (w * (i + 1)) / 4} ${y} v${h}`)} ${repeat(4, (i) => `M${x} ${y + (h * (i + 1)) / 5} h${w}`)}" fill="none" stroke="#2c1b12" stroke-width="8"/>`;
  const night = (x, y, w, h, id) => `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1b2747"/><g clip-path="url(#${id})" fill="#e6edf7">${repeat(46, (i) => `<circle cx="${x + ((i * 97) % w)}" cy="${y + ((i * 61) % h)}" r="${2 + (i % 3) * 1.6}" opacity="${0.4 + (i % 4) * 0.15}" class="flake"/>`)}<path d="M${x} ${y + h} v-34 q${w / 4} -26 ${w / 2} -8 t${w / 2} 2 v40z" fill="#aebfd8"/></g>`;

  const ROOMS = {
    genkan: () => `<defs>${lamp(1090, 210, 760, "#ffb45e", "g1")}</defs>
      <rect width="1600" height="900" fill="#3a2719"/><rect y="56" width="1600" height="500" fill="#4c3522"/>${boards(690, "#33211a", "#20140e")}
      <path d="M330 690 H1270 L1400 800 H200z" fill="#4e4a49"/><path d="M330 690 H1270" stroke="#26201d" stroke-width="10"/>
      ${night(500, 150, 600, 540, "gn")}
      <path d="M500 150 h600 v540 h-600z M800 150 V690 ${repeat(9, (i) => `M${560 + i * 60 - (i > 3 ? 0 : 0)} 150 V690`)} M500 300 H1100 M500 560 H1100" fill="none" stroke="#1e120c" stroke-width="11"/>
      <rect x="470" y="418" width="660" height="38" rx="5" fill="#a77c4c"/><path d="M480 430 H1120" stroke="#caa06c" stroke-width="4"/><path d="M540 400 v74 M1060 400 v74" stroke="#20140e" stroke-width="22"/>
      <g transform="translate(300 200)"><rect x="-50" y="-60" width="100" height="250" rx="8" fill="#26160f"/><circle r="40" cy="-6" fill="#e9dcbd"/><path d="M0 -6 V-34" stroke="#26160f" stroke-width="4"/><path class="hour-hand" d="M0 -6 V-26" stroke="#26160f" stroke-width="6"/><path d="M0 60 V140" stroke="#c99a4b" stroke-width="5" class="pendulum"/><circle cy="146" r="15" fill="#c99a4b"/></g>
      <path d="M1180 470 h210 v26 h-210z" fill="#2a1a12"/><path d="M1230 470 q-6 -56 54 -58 q62 2 56 58z" fill="#15110f"/><path d="M1218 416 q66 -36 134 0 l-6 18 q-60 -22 -122 0z" fill="#231d1a"/><circle cx="1285" cy="446" r="17" fill="#d8cdb6"/>
      <path d="M560 742 q40 -20 78 0 l8 22 h-92z M662 742 q40 -20 78 0 l8 22 h-92z" fill="#5a2620"/><path d="M880 748 h64 v24 h-64z M960 748 h64 v24 h-64z" fill="#22252d"/>
      <path d="M1090 56 V130" stroke="#120b08" stroke-width="6"/><path d="M1040 170 L1062 126 H1118 L1140 170z" fill="#f7dca4"/>${beams}${glow("g1")}`,
    irori: () => `<defs>${lamp(800, 730, 820, "#ff8f3a", "i1")}${lamp(800, 760, 190, "#ffd27a", "i2")}</defs>
      <rect width="1600" height="900" fill="#36241a"/>${shoji(260, 130, 380, 420, "#8d7a5a")}${shoji(960, 130, 380, 420, "#8d7a5a")}
      <rect x="640" y="56" width="320" height="494" fill="#2a1a12"/><rect x="690" y="180" width="220" height="250" fill="#1d120c"/><path d="M690 300 H910" stroke="#4a3121" stroke-width="12"/><path d="M724 262 h38 v36 h-38z M784 250 h30 v48 h-30z M842 268 h42 v30 h-42z" fill="#8c6a43"/><path d="M730 392 h34 v36 h-34z M790 392 h34 v36 h-34z M850 392 h34 v36 h-34z" fill="#b9b09b"/>
      ${boards(550, "#40291b", "#28180f")}
      <path d="M470 660 H1130 L1260 860 H340z" fill="#1a100b"/><path d="M530 682 H1070 L1160 836 H440z" fill="#5a534d"/><path d="M530 682 H1070 L1080 700 H520z" fill="#39332f"/>
      <path d="M690 768 l110 -34 l106 38 l-104 38z" fill="#2a1510"/><path d="M716 768 l84 -22 l80 24 l-80 26z" fill="#ff6a24" class="ember"/><path d="M752 768 l48 -12 l46 14 l-46 14z" fill="#ffd27a" class="ember"/>
      <path d="M800 56 V600" stroke="#120b08" stroke-width="13"/><path d="M770 380 q30 -34 60 0 q-30 26 -60 0z" fill="#241711"/><path d="M730 640 q0 -52 70 -52 q70 0 70 52 q0 58 -70 58 q-70 0 -70 -58z" fill="#17120f"/><path d="M748 612 Q800 540 852 612" fill="none" stroke="#17120f" stroke-width="9"/><path d="M868 628 l40 -20 l6 12 l-40 30z" fill="#17120f"/>
      <g fill="#7a3328"><ellipse cx="300" cy="720" rx="112" ry="30"/><ellipse cx="1300" cy="720" rx="112" ry="30"/><ellipse cx="420" cy="604" rx="86" ry="19"/><ellipse cx="1180" cy="604" rx="86" ry="19"/></g>
      <g fill="#d9cfb8"><path d="M480 646 h30 l-4 28 h-22z M560 640 h28 l-4 26 h-20z M1010 640 h28 l-4 26 h-20z M1090 646 h30 l-4 28 h-22z"/></g>
      ${beams}${glow("i1")}${glow("i2")}`,
    kitchen: () => `<defs>${lamp(760, 190, 780, "#ffd08a", "k1")}</defs>
      <rect width="1600" height="900" fill="#4a3a2a"/><rect y="56" width="1600" height="504" fill="#5b4a37"/>${boards(700, "#32231a", "#1f150f")}
      ${night(960, 150, 320, 230, "kn")}<rect x="960" y="150" width="320" height="230" fill="#cdd6de" opacity=".32"/><path d="M960 150 h320 v230 h-320z M1120 150 v230 M960 265 h320" fill="none" stroke="#24170f" stroke-width="10"/>
      <path d="M230 170 h540 v18 h-540z M230 300 h540 v18 h-540z" fill="#2a1a12"/><g fill="#d8cdb6">${repeat(7, (i) => `<path d="M${252 + i * 70} 142 h48 q-3 28 -24 28 q-21 0 -24 -28z"/>`)}</g><g fill="#80563a">${repeat(5, (i) => `<rect x="${258 + i * 98}" y="236" width="56" height="64" rx="7"/>`)}</g><g fill="#a5432f"><rect x="364" y="246" width="38" height="20"/><rect x="560" y="246" width="38" height="20"/></g>
      <rect x="190" y="520" width="1220" height="34" fill="#87674a"/><rect x="200" y="554" width="1200" height="190" fill="#38271c"/><path d="M500 554 V744 M800 554 V744 M1100 554 V744" stroke="#20140e" stroke-width="7"/>
      <rect x="250" y="490" width="230" height="30" fill="#1d1a19"/><path d="M286 420 h158 v70 h-158z" fill="#3b3836"/><path d="M278 412 h174 v14 h-174z" fill="#55514d"/><path d="M330 400 q-16 -34 4 -60 q18 -30 0 -60 M394 400 q-16 -34 4 -60 q18 -30 0 -60" fill="none" stroke="#efe9dd" stroke-width="9" opacity=".22" class="steam"/>
      <path d="M620 500 h230 v20 h-230z" fill="#d1ab78"/><path d="M650 480 q40 -20 86 0 v20 h-86z" fill="#f1ecdc"/><path d="M768 496 l80 -26 l6 10 l-74 26z" fill="#c9ced2"/><path d="M1000 470 h200 v50 h-200z" fill="#8f979b"/><path d="M1096 470 v-56 h40 v16" fill="none" stroke="#b4bbbf" stroke-width="10"/>
      <path d="M760 56 V140" stroke="#120b08" stroke-width="5"/><path d="M718 176 L742 138 H778 L802 176z" fill="#2d3b34"/><circle cx="760" cy="184" r="17" fill="#fff0c4"/>
      <path d="M172 56 h1256 v64 H172z" fill="#23385a"/><path d="M590 56 v64 M1010 56 v64" stroke="#16233a" stroke-width="6"/>${beams}${glow("k1")}`,
    ume: () => `<defs>${lamp(480, 560, 620, "#ffc574", "u1")}</defs>
      <rect width="1600" height="900" fill="#4a3f38"/><rect y="56" width="1600" height="504" fill="#6b5b4c"/>${tatami(560)}
      ${night(860, 140, 440, 340, "un")}<path d="M860 140 h440 v340 h-440z M1080 140 v340 M860 310 h440" fill="none" stroke="#24170f" stroke-width="13"/>
      <rect x="280" y="120" width="330" height="440" fill="#3c3028"/><path d="M370 150 h140 v300 h-140z" fill="#e4d9c0"/><path d="M430 430 Q418 330 462 270 Q440 250 470 200 M444 330 Q480 320 486 290" fill="none" stroke="#3b2a22" stroke-width="7"/><g fill="#c9576a"><circle cx="470" cy="204" r="11"/><circle cx="488" cy="288" r="11"/><circle cx="452" cy="262" r="10"/><circle cx="424" cy="352" r="10"/><circle cx="458" cy="308" r="8"/></g>
      <path d="M420 600 h90 v86 h-90z" fill="#f8d99a"/><path d="M412 592 h106 v12 h-106z M412 684 h106 v12 h-106z M464 596 v92" stroke="#2a1a12" stroke-width="7" fill="#2a1a12"/>
      <path d="M700 660 h340 l30 40 h-400z" fill="#5a3824"/><path d="M690 700 v74 M1050 700 v74" stroke="#3a2417" stroke-width="16"/><path d="M850 636 h30 l-4 24 h-22z" fill="#d9cfb8"/>
      <path d="M1180 690 q0 -44 60 -44 q60 0 60 44 v66 h-120z" fill="#4f5866"/><path d="M1212 650 q28 -40 56 0" fill="none" stroke="#2f3540" stroke-width="8"/>
      ${beams}${glow("u1")}`,
    matsu: () => `<defs>${lamp(1130, 660, 600, "#ff7a38", "m1")}${lamp(700, 160, 640, "#e9c98a", "m2")}</defs>
      <rect width="1600" height="900" fill="#3d332d"/><rect y="56" width="1600" height="504" fill="#5a4a3b"/>${tatami(560)}
      ${night(270, 150, 380, 320, "mn")}<path d="M270 150 h380 v320 h-380z M460 150 v320" fill="none" stroke="#24170f" stroke-width="13"/>
      <rect x="760" y="110" width="320" height="450" fill="#352922"/><path d="M850 140 h140 v310 h-140z" fill="#dfd3b8"/><path d="M930 440 Q900 350 936 290 Q960 240 916 190" fill="none" stroke="#3b2a22" stroke-width="13"/><g fill="#3d5a43"><ellipse cx="900" cy="220" rx="42" ry="15"/><ellipse cx="952" cy="272" rx="38" ry="14"/><ellipse cx="898" cy="332" rx="34" ry="13"/></g>
      <path d="M1200 150 h180" stroke="#24170f" stroke-width="11"/><path d="M1240 160 Q1290 130 1340 160 L1372 470 H1208z" fill="#4a3426"/><path d="M1252 162 Q1290 210 1328 162 L1340 230 Q1290 262 1240 230z" fill="#a58a6a"/>
      <rect x="1050" y="610" width="170" height="170" rx="12" fill="#2b2a2c"/><rect x="1072" y="640" width="126" height="96" rx="6" fill="#ff6a2a" class="ember"/><path d="M1072 664 h126 M1072 688 h126 M1072 712 h126" stroke="#431a10" stroke-width="6"/>
      <path d="M560 690 h300 l26 36 h-352z" fill="#4a2e1e"/><path d="M620 596 h40 v94 h-40z M630 566 h20 v32 h-20z" fill="#4e6b4a"/><path d="M700 660 h32 l-4 30 h-24z" fill="#d9cfb8"/><path d="M776 676 h60 v14 h-60z" fill="#efe6d2"/><path d="M330 700 h170 v84 h-170z" fill="#30231c"/><path d="M380 700 q35 -36 70 0" fill="none" stroke="#1d1511" stroke-width="9"/>
      ${beams}${glow("m2")}${glow("m1")}`,
    storage: () => `<defs>${lamp(830, 200, 620, "#ffe0a0", "s1")}</defs>
      <rect width="1600" height="900" fill="#241c18"/><rect y="0" width="1600" height="620" fill="#352a22"/>${repeat(14, (i) => `<path d="M${i * 120} 0 V620" stroke="#221a15" stroke-width="7"/>`)}${boards(620, "#2a201a", "#17110d")}
      <path d="M210 150 h470 v22 h-470z M210 320 h470 v22 h-470z M210 490 h470 v22 h-470z M210 150 h20 V680 h-20z M660 150 h20 V680 h-20z" fill="#1b120d"/>
      <g fill="#a98d62">${repeat(9, (i) => `<rect x="${250 + i * 30}" y="${232 + (i % 3) * 8}" width="24" height="${88 - (i % 3) * 8}"/>`)}</g><g fill="#6d3a2c"><rect x="280" y="232" width="24" height="88"/><rect x="400" y="248" width="24" height="72"/></g><rect x="548" y="250" width="92" height="70" fill="#6b5238"/>
      <rect x="250" y="400" width="140" height="90" fill="#7a5c3d"/><rect x="420" y="380" width="110" height="110" fill="#5d4630"/><rect x="556" y="416" width="80" height="74" fill="#7a5c3d"/><rect x="246" y="570" width="180" height="110" fill="#5d4630"/><path d="M246 610 h180 M336 570 v110" stroke="#3b2a1c" stroke-width="6"/>
      <g>${["#c7bda6", "#8e4038", "#b3aa95", "#46566e", "#c7bda6"].map((c, i) => `<rect x="960" y="${650 - i * 52}" width="${360 - i * 8}" height="50" rx="20" fill="${c}"/>`).join("")}</g>
      <path d="M760 690 q0 -34 66 -34 q66 0 66 34 l-14 74 h-104z" fill="#6f757c"/><ellipse cx="826" cy="690" rx="66" ry="17" fill="#2d2624"/>
      <path d="M1330 120 L1450 640 M1300 120 L1400 640 ${repeat(7, (i) => `M${1310 + i * 17} ${180 + i * 66} h42`)}" stroke="#4c3826" stroke-width="12"/>
      <path d="M830 0 V160" stroke="#0e0a08" stroke-width="5"/><circle cx="830" cy="182" r="22" fill="#fff3cf"/>${glow("s1")}`,
    outside: () => `<defs>${lamp(520, 420, 760, "#ffb657", "o1")}<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1026"/><stop offset="1" stop-color="#25335a"/></linearGradient></defs>
      <rect width="1600" height="900" fill="url(#sky)"/>
      <path d="M900 560 L980 300 L1060 560z M1040 570 L1140 250 L1240 570z M1200 560 L1300 330 L1390 560z M1360 570 L1470 270 L1580 570z" fill="#131b35"/><path d="M948 400 L980 300 L1012 400z M1100 380 L1140 250 L1180 380z M1428 390 L1470 270 L1512 390z" fill="#5b6c93" opacity=".6"/>
      <path d="M0 640 Q500 560 900 610 T1600 590 V900 H0z" fill="#8c9dbd"/>
      <path d="M40 620 V270 H820 V620z" fill="#2c1c13"/><path d="M-40 290 L150 120 H720 L900 290z" fill="#c4d1e4"/><path d="M-40 290 H900 V314 H-40z" fill="#1c120c"/>
      <rect x="120" y="350" width="150" height="110" fill="#ffcf7d"/><path d="M120 350 h150 v110 h-150z M195 350 v110 M120 405 h150" fill="none" stroke="#1c120c" stroke-width="9"/>
      <rect x="370" y="360" width="240" height="260" fill="#ffc56a"/><path d="M370 360 h240 v260 h-240z ${repeat(5, (i) => `M${410 + i * 40} 360 V620`)} M370 450 h240" fill="none" stroke="#1c120c" stroke-width="10"/>
      <rect x="680" y="350" width="100" height="110" fill="#e09a48"/><path d="M680 350 h100 v110 h-100z M730 350 v110" fill="none" stroke="#1c120c" stroke-width="9"/>
      <path d="M646 392 h22 v66 h-22z" fill="#f7dca4"/><path d="M340 322 h300 v34 h-300z" fill="#4e3423"/>
      <path d="M0 690 Q420 620 860 676 T1600 650 V900 H0z" fill="#b7c5dc"/><path d="M360 640 L620 640 L760 900 H240z" fill="#d8c6a2" opacity=".55"/>
      <g transform="translate(810 720)"><ellipse rx="86" ry="20" cy="36" fill="#8093b6"/><path d="M-60 34 Q-66 -40 0 -46 Q66 -40 60 34z" fill="#6c7180"/><path d="M-52 -14 Q-20 -58 34 -40 Q56 -30 56 -12 Q0 -34 -52 -14z" fill="#e8eef7"/><path d="M-6 -6 v24 M6 -6 v24" stroke="#4c515e" stroke-width="4"/></g>
      <g transform="translate(1210 640)"><path d="M-150 60 V10 Q-140 -8 -100 -10 L-60 -58 H60 L104 -10 Q150 -6 152 20 V60z" fill="#d9dde4"/><path d="M-46 -48 H-4 V-12 H-78z M8 -48 H54 L84 -12 H8z" fill="#28324f"/><path d="M-150 26 l34 -4 v22 l-32 6z" fill="#9da3b0"/><circle cx="-92" cy="62" r="27" fill="#15151b"/><circle cx="96" cy="62" r="27" fill="#15151b"/><path d="M-76 -62 Q0 -88 76 -62 L70 -54 H-66z M-108 -14 Q-124 -22 -146 6 L-130 8z" fill="#f1f5fb"/></g>
      <path d="M0 800 Q500 740 1000 796 T1600 770 V900 H0z" fill="#ccd7e9"/>${glow("o1")}`,
  };

  function room(id) {
    return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" class="room" aria-hidden="true" focusable="false">${ROOMS[id]()}</svg>`;
  }

  /* ---------- 手帳に描いた見取り図 ---------- */

  const PLAN = {
    matsu: [260, 96, 250, 130], ume: [530, 96, 250, 130], genkan: [120, 250, 210, 150], irori: [350, 250, 250, 150],
    kitchen: [620, 250, 200, 150], storage: [860, 280, 150, 120], outside: [-20, 290, 120, 110],
  };
  const SKETCH = {
    matsu: '<path d="M30 92 h44 v-34 h-44z M36 66 h32 M36 76 h32"/><path d="M190 30 q22 -10 42 0 l8 60 h-58z"/>',
    ume: '<path d="M34 92 h70 M44 92 v16 M94 92 v16"/><path d="M160 24 h64 v52 h-64z M192 24 v52"/>',
    genkan: '<path d="M60 26 h90 v112 h-90z M105 26 v112 M48 78 h114"/><circle cx="26" cy="40" r="12"/>',
    irori: '<path d="M70 112 h110 l18 28 h-146z"/><path d="M125 6 v66 M106 84 q19 -26 38 0 q-6 20 -19 20 q-13 0 -19 -20"/>',
    kitchen: '<path d="M20 92 h160 M38 92 v-26 h40 v26 M20 40 h120 M30 40 v-12 h16 v12 M60 40 v-12 h16 v12"/>',
    storage: '<path d="M18 34 h60 M18 66 h60 M18 98 h60 M26 34 v-16 M36 34 v-16 M46 34 v-16 M100 98 h34 v-34 h-34z"/>',
    outside: '<path d="M44 96 q0 -34 24 -34 q24 0 24 34z"/><path d="M20 24 l6 6 M60 14 l6 6 M96 34 l6 6 M30 56 l6 6"/>',
  };

  /** 押せる部屋の並んだ見取り図。部屋の名前と押したときの動きは呼び出し側で付ける。 */
  function plan() {
    return `<svg viewBox="-40 -10 1080 440" class="plan" focusable="false"><g fill="none" stroke="#3b2e27" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M232 92 L520 14 L808 92 M96 402 H1026 M842 280 h18 M846 276 L930 236 L1022 276" /></g>
      ${Object.entries(PLAN).map(([id, [x, y, w, h]]) => `<g class="spot" transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="5"/><g class="sketch">${SKETCH[id]}</g></g>`).join("")}</svg>`;
  }

  root.KNOCK_ART = { figure, room, plan, PLAN, moods: Object.keys(FACES), rooms: Object.keys(ROOMS), figures: Object.keys(LOOKS) };
})(typeof window === "undefined" ? globalThis : window);

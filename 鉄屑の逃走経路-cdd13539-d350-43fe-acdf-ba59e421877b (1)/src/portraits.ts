export type BuiltinPortraitId =
  | 'ren'
  | 'sara'
  | 'gordo'
  | 'kurogane'
  | 'elena'
  | 'enemy_ace'
  | 'enemy_comms'
  | 'narrator'
  | 'ai_commander'
  | 'system';

/** Extensible portrait ID (preserves autocomplete for built-ins while accepting custom IDs). */
export type PortraitId = BuiltinPortraitId | (string & {});

export interface SpeakerMeta {
  id: PortraitId;
  name: string;
  callsign: string;
  accentColor: string;
  frameClass: string;
}

export interface PortraitEntry extends SpeakerMeta {
  /** Optional external portrait image (PNG/JPG/WebP). Falls back to procedural CRT SVG on error or omission. */
  imageUrl?: string;
  /** Optional custom badge label on the CRT frame (defaults to callsign). */
  badgeText?: string;
  /** Background gradient top/bottom colors for procedural CRT SVG fallback. */
  bgTop?: string;
  bgBot?: string;
  /** Inner SVG markup for procedural fallback portrait. */
  svgInner?: string;
}

function wrapCrtSvg(
  accent: string,
  bgTop: string,
  bgBot: string,
  badgeText: string,
  innerSvg: string
): string {
  const safeId = badgeText.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `<svg viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" class="crt-portrait-svg" aria-hidden="true">
  <defs>
    <linearGradient id="bg_${safeId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bgTop}"/>
      <stop offset="100%" stop-color="${bgBot}"/>
    </linearGradient>
    <pattern id="scan_${safeId}" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="1.5" fill="rgba(0,0,0,0.28)"/>
    </pattern>
  </defs>
  <rect width="96" height="96" fill="url(#bg_${safeId})"/>
  <g opacity="0.16" stroke="${accent}" stroke-width="0.7">
    <line x1="0" y1="24" x2="96" y2="24"/>
    <line x1="0" y1="48" x2="96" y2="48"/>
    <line x1="0" y1="72" x2="96" y2="72"/>
    <line x1="24" y1="0" x2="24" y2="96"/>
    <line x1="72" y1="0" x2="72" y2="96"/>
  </g>
  ${innerSvg}
  <rect width="96" height="96" fill="url(#scan_${safeId})"/>
  <path d="M4 14 V4 H14 M82 4 H92 V14 M4 82 V92 H14 M82 92 H92 V82" fill="none" stroke="${accent}" stroke-width="2" opacity="0.85"/>
  <rect x="4" y="80" width="88" height="12" fill="rgba(6,10,7,0.82)"/>
  <text x="48" y="89" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="700" fill="${accent}" letter-spacing="1">${badgeText}</text>
</svg>`;
}

function buildGenericSilhouetteInner(accent: string): string {
  return `
    <circle cx="48" cy="36" r="14" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.5"/>
    <path d="M20 82 C22 60 32 54 48 54 C64 54 74 60 76 82 Z" fill="rgba(255,255,255,0.10)" stroke="${accent}" stroke-width="1.5"/>
    <rect x="38" y="33" width="20" height="4.5" fill="${accent}" opacity="0.85"/>
  `;
}

// --- Extensible Data-Driven Character Portrait Registry ---

const PORTRAIT_REGISTRY = new Map<string, PortraitEntry>();
const PORTRAIT_SVG_CACHE = new Map<string, string>();

export const SPEAKER_META: Record<string, SpeakerMeta> = {};

/**
 * Register a new character portrait (with optional external imageUrl and/or procedural SVG fallback).
 * New characters can be added at any time without modifying UI or game logic.
 */
export function registerPortrait(entry: PortraitEntry): void {
  PORTRAIT_REGISTRY.set(entry.id, entry);
  SPEAKER_META[entry.id] = {
    id: entry.id,
    name: entry.name,
    callsign: entry.callsign,
    accentColor: entry.accentColor,
    frameClass: entry.frameClass,
  };
  const svg = wrapCrtSvg(
    entry.accentColor,
    entry.bgTop ?? '#141e16',
    entry.bgBot ?? '#090e0a',
    entry.badgeText ?? entry.callsign,
    entry.svgInner ?? buildGenericSilhouetteInner(entry.accentColor)
  );
  PORTRAIT_SVG_CACHE.set(entry.id, svg);
}

export function registerPortraits(entries: PortraitEntry[]): void {
  for (const e of entries) registerPortrait(e);
}

/** Attach or swap an external portrait image asset for an already-registered character. */
export function setPortraitImage(id: PortraitId, imageUrl: string | undefined): void {
  const existing = PORTRAIT_REGISTRY.get(id);
  if (existing) {
    existing.imageUrl = imageUrl;
  }
}

export function getPortraitEntry(id: PortraitId): PortraitEntry {
  return PORTRAIT_REGISTRY.get(id) ?? PORTRAIT_REGISTRY.get('system')!;
}

export function getAllPortraits(): PortraitEntry[] {
  return Array.from(PORTRAIT_REGISTRY.values());
}

export function getPortraitSvg(id: PortraitId): string {
  return PORTRAIT_SVG_CACHE.get(id) ?? PORTRAIT_SVG_CACHE.get('system')!;
}

export function getSpeakerMeta(id: PortraitId): SpeakerMeta {
  return SPEAKER_META[id] ?? SPEAKER_META.system;
}

/**
 * Returns the inner HTML for a CRT portrait frame.
 * When `imageUrl` is registered, renders the external portrait image with CRT scanlines,
 * corner brackets, and callsign badge — and automatically falls back to the procedural
 * SVG if the image fails to load.
 */
export function getPortraitContentHtml(id: PortraitId): string {
  const entry = getPortraitEntry(id);
  const svgFallback = getPortraitSvg(id);
  if (!entry.imageUrl) {
    return svgFallback;
  }
  const badge = entry.badgeText ?? entry.callsign;
  return `
    <div class="crt-portrait-media" style="--portrait-accent:${entry.accentColor};">
      <img class="crt-portrait-img" src="${entry.imageUrl}" alt="${entry.name}" loading="eager"
        onerror="this.parentElement.style.display='none';if(this.parentElement.nextElementSibling)this.parentElement.nextElementSibling.style.display='block';" />
      <div class="crt-portrait-scan"></div>
      <div class="crt-portrait-badge">${badge}</div>
    </div>
    <div class="crt-portrait-fallback" style="display:none;width:100%;height:100%;">${svgFallback}</div>
  `;
}

export function renderPortraitHtml(id: PortraitId, sizeClass: 'sm' | 'md' | 'lg' = 'md'): string {
  const meta = getSpeakerMeta(id);
  return `<div class="crt-portrait ${meta.frameClass} crt-portrait-${sizeClass}" title="${meta.name} (${meta.callsign})">${getPortraitContentHtml(id)}</div>`;
}

// --- INITIAL BUILT-IN CHARACTER PORTRAIT CATALOG ---

registerPortraits([
  {
    id: 'ren',
    name: 'レン・カガミ',
    callsign: 'HOUND-01',
    accentColor: '#9be885',
    frameClass: 'portrait-green',
    imageUrl: 'assets/portraits/ren.jpg',
    bgTop: '#152417',
    bgBot: '#0a110b',
    badgeText: 'HOUND-01',
    svgInner: `
      <path d="M12 92 L20 68 L34 62 H62 L76 68 L84 92 Z" fill="#253324" stroke="#9be885" stroke-width="1.3"/>
      <path d="M34 62 L48 76 L62 62" fill="#172017" stroke="#9be885" stroke-width="1"/>
      <rect x="24" y="70" width="10" height="4" fill="#d99b43" opacity="0.8"/>
      <rect x="41" y="53" width="14" height="12" fill="#8fa382"/>
      <path d="M33 34 C33 21 63 21 63 34 L62 48 C60 55 54 58 48 58 C42 58 36 55 34 48 Z" fill="#a8ba9b" stroke="#243322" stroke-width="1.2"/>
      <path d="M31 35 C30 19 42 14 51 15 C61 16 66 23 65 35 L61 28 L55 31 L48 25 L40 30 L34 27 Z" fill="#1a241b" stroke="#5d7858" stroke-width="0.8"/>
      <path d="M37 37 L45 38.5 M51 38.5 L59 37" stroke="#182218" stroke-width="2.1" stroke-linecap="round"/>
      <circle cx="41.5" cy="40.7" r="1.2" fill="#9be885"/>
      <circle cx="54.5" cy="40.7" r="1.2" fill="#9be885"/>
      <path d="M53 44 L59 49" stroke="#5c2a24" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M43 50.5 Q48 49.5 53 50.5" fill="none" stroke="#2a3828" stroke-width="1.4"/>
      <rect x="29.5" y="35" width="4.5" height="12" rx="1.5" fill="#2c3a2b" stroke="#9be885" stroke-width="1"/>
      <path d="M31 45 Q34 53 45 52" fill="none" stroke="#9be885" stroke-width="1.3"/>
      <circle cx="45.5" cy="52" r="1.8" fill="#f0b252"/>
    `,
  },
  {
    id: 'sara',
    name: 'サラ・ヴェンツ',
    callsign: 'MOLE-02',
    accentColor: '#72e0ee',
    frameClass: 'portrait-cyan',
    imageUrl: 'assets/portraits/sara.jpg',
    bgTop: '#10242b',
    bgBot: '#071116',
    badgeText: 'MOLE-02',
    svgInner: `
      <path d="M14 92 L22 69 L36 63 H60 L74 69 L82 92 Z" fill="#1c323a" stroke="#72e0ee" stroke-width="1.3"/>
      <rect x="42" y="53" width="12" height="12" fill="#9bc2c9"/>
      <path d="M29 34 C29 17 67 17 67 34 L69 54 L61 52 L61 32 H35 L35 52 L27 54 Z" fill="#162830" stroke="#4f8e9c" stroke-width="0.9"/>
      <path d="M35 33 C35 23 61 23 61 33 L60 46 C58 53 53 56 48 56 C43 56 38 53 36 46 Z" fill="#b4d4da" stroke="#1e363f" stroke-width="1.1"/>
      <path d="M34 33 C35 21 61 21 62 33 L56 27 L49 32 L43 27 L36 31 Z" fill="#162830"/>
      <circle cx="41.5" cy="40.5" r="1.6" fill="#17282e"/>
      <path d="M49 35.5 H63 L61 44 H50 Z" fill="rgba(114,224,238,0.45)" stroke="#72e0ee" stroke-width="1.4"/>
      <path d="M44 49.5 Q48 51 52 49.5" fill="none" stroke="#24424c" stroke-width="1.3"/>
    `,
  },
  {
    id: 'gordo',
    name: 'ゴルド・バルガス',
    callsign: 'ANCHOR-BASE',
    accentColor: '#f0b252',
    frameClass: 'portrait-amber',
    imageUrl: 'assets/portraits/gordo.jpg',
    bgTop: '#291f11',
    bgBot: '#140e08',
    badgeText: 'ANCHOR',
    svgInner: `
      <path d="M10 92 L18 66 L34 60 H62 L78 66 L86 92 Z" fill="#3a2d1d" stroke="#f0b252" stroke-width="1.3"/>
      <rect x="40" y="52" width="16" height="12" fill="#b39268"/>
      <path d="M31 32 C31 19 65 19 65 32 L64 49 C62 57 55 60 48 60 C41 60 34 57 32 49 Z" fill="#c7a579" stroke="#362818" stroke-width="1.2"/>
      <path d="M32 46 C33 57 41 62 48 62 C55 62 63 57 64 46 L59 51 H37 Z" fill="#4f4337"/>
      <rect x="30" y="21" width="36" height="10" rx="4" fill="#2d241b" stroke="#f0b252" stroke-width="1.2"/>
      <circle cx="40" cy="26" r="4.2" fill="#f0b252" opacity="0.6"/>
      <circle cx="56" cy="26" r="4.2" fill="#f0b252" opacity="0.6"/>
      <ellipse cx="55" cy="39" rx="5" ry="4" fill="#1e1711" stroke="#f0b252" stroke-width="0.9"/>
    `,
  },
  {
    id: 'kurogane',
    name: 'ヴァルター・クロガネ',
    callsign: 'AUDIT-01',
    accentColor: '#ff604d',
    frameClass: 'portrait-red',
    imageUrl: 'assets/portraits/kurogane.jpg',
    bgTop: '#2b1111',
    bgBot: '#120606',
    badgeText: 'AUDIT-01',
    svgInner: `
      <path d="M12 92 L20 65 L35 58 H61 L76 65 L84 92 Z" fill="#1e1718" stroke="#ff604d" stroke-width="1.4"/>
      <path d="M33 32 C33 19 63 19 63 32 L61 50 C59 56 54 59 48 59 C42 59 37 56 35 50 Z" fill="#8f8688"/>
      <path d="M33 35 H63 L60 43 H51 L48 40 L45 43 H36 Z" fill="#180d0e" stroke="#ff604d" stroke-width="1.3"/>
      <rect x="37" y="37.5" width="7" height="3" fill="#ff4530"/>
      <rect x="52" y="37.5" width="7" height="3" fill="#ff4530"/>
      <path d="M38 47 H58 L55 57 H41 Z" fill="#261c1d" stroke="#ff604d" stroke-width="1"/>
    `,
  },
  {
    id: 'elena',
    name: 'エレナ・ロストワ',
    callsign: 'GRAY-CROW',
    accentColor: '#d9b5ff',
    frameClass: 'portrait-violet',
    imageUrl: 'assets/portraits/elena.jpg',
    bgTop: '#20172b',
    bgBot: '#0d0814',
    badgeText: 'GRAY-CROW',
    svgInner: `
      <path d="M12 92 L20 62 C22 20 34 12 48 12 C62 12 74 20 76 62 L84 92 Z" fill="#231a2e" stroke="#d9b5ff" stroke-width="1.3"/>
      <path d="M27 64 C28 28 36 20 48 20 C60 20 68 28 69 64 Z" fill="#130d1a"/>
      <path d="M36 35 C36 24 60 24 60 35 L59 48 C57 54 53 57 48 57 C43 57 39 54 37 48 Z" fill="#c7bbd4"/>
      <circle cx="42" cy="41.2" r="1.5" fill="#22172e"/>
      <circle cx="54" cy="41.2" r="1.5" fill="#22172e"/>
    `,
  },
  {
    id: 'enemy_ace',
    name: '敵特務機',
    callsign: 'HOSTILE-ACE',
    accentColor: '#ff7b47',
    frameClass: 'portrait-red',
    bgTop: '#2b150e',
    bgBot: '#120805',
    badgeText: 'HOSTILE',
    svgInner: `
      <path d="M22 86 L28 54 L38 48 H58 L68 54 L74 86 Z" fill="#2c1c18" stroke="#ff7b47" stroke-width="1.5"/>
      <path d="M34 46 L38 22 H58 L62 46 Z" fill="#3a231c" stroke="#ff7b47" stroke-width="1.4"/>
      <rect x="38" y="31" width="20" height="5" fill="#ff3b28"/>
      <line x1="48" y1="14" x2="48" y2="22" stroke="#ff7b47" stroke-width="2"/>
      <polygon points="48,10 52,15 44,15" fill="#ff7b47"/>
      <path d="M14 22 L24 14 M82 22 L72 14" stroke="#ff7b47" stroke-width="1.5" opacity="0.7"/>
    `,
  },
  {
    id: 'enemy_comms',
    name: '傍受通信',
    callsign: 'INTERCEPT',
    accentColor: '#ff8a65',
    frameClass: 'portrait-red',
    bgTop: '#241410',
    bgBot: '#100806',
    badgeText: 'INTERCEPT',
    svgInner: `
      <circle cx="48" cy="42" r="22" fill="none" stroke="#ff8a65" stroke-width="1.3" stroke-dasharray="5 3"/>
      <path d="M14 42 H26 L31 28 L37 56 L43 22 L49 60 L55 30 L61 50 L66 42 H82" fill="none" stroke="#ff604d" stroke-width="2.2" stroke-linejoin="round"/>
      <text x="48" y="20" text-anchor="middle" font-family="monospace" font-size="7.5" fill="#ff8a65">FREQ 142.8</text>
    `,
  },
  {
    id: 'narrator',
    name: '戦況記録アーカイブ',
    callsign: 'CHRONICLE',
    accentColor: '#f0b252',
    frameClass: 'portrait-amber',
    bgTop: '#231c10',
    bgBot: '#0d0a06',
    badgeText: 'CHRONICLE',
    svgInner: `
      <circle cx="48" cy="42" r="24" fill="none" stroke="#f0b252" stroke-width="1.4" opacity="0.85"/>
      <ellipse cx="48" cy="42" rx="12" ry="24" fill="none" stroke="#f0b252" stroke-width="1.1" opacity="0.65"/>
      <line x1="24" y1="42" x2="72" y2="42" stroke="#f0b252" stroke-width="1.1" opacity="0.7"/>
      <circle cx="48" cy="42" r="4.2" fill="#f0b252"/>
      <path d="M16 18 L24 18 M72 18 L80 18 M16 66 L24 66 M72 66 L80 66" stroke="#9be885" stroke-width="1.5"/>
      <text x="48" y="15" text-anchor="middle" font-family="monospace" font-size="7" fill="#f0b252" letter-spacing="1">SAT-FEED 2148</text>
    `,
  },
  {
    id: 'ai_commander',
    name: 'ギデオン・ハルトマン',
    callsign: 'HQ-CMD',
    accentColor: '#ffd24c',
    frameClass: 'portrait-amber',
    bgTop: '#2a2210',
    bgBot: '#120e07',
    badgeText: 'HQ-CMD',
    svgInner: `
      <path d="M10 92 L18 65 L34 59 H62 L78 65 L86 92 Z" fill="#2a2d28" stroke="#ffd24c" stroke-width="1.4"/>
      <rect x="20" y="66" width="12" height="5" fill="#ffd24c" opacity="0.88"/>
      <rect x="64" y="66" width="12" height="5" fill="#ffd24c" opacity="0.88"/>
      <rect x="41" y="52" width="14" height="11" fill="#a8987c"/>
      <path d="M32 32 C32 19 64 19 64 32 L62 49 C60 56 54 59 48 59 C42 59 36 56 34 49 Z" fill="#baa98b" stroke="#2e2618" stroke-width="1.2"/>
      <path d="M29 28 L48 16 L67 28 L63 32 H33 Z" fill="#1f2520" stroke="#ffd24c" stroke-width="1.2"/>
      <rect x="44" y="21" width="8" height="4" fill="#ffd24c"/>
      <path d="M36 37 L45 39 M51 39 L60 37" stroke="#1b1812" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="41" cy="41.5" r="1.4" fill="#181612"/>
      <circle cx="55" cy="41.5" r="1.4" fill="#181612"/>
      <path d="M41 50 Q48 48 55 50" fill="none" stroke="#2a2218" stroke-width="1.6"/>
      <rect x="28" y="34" width="5" height="13" rx="1.5" fill="#252925" stroke="#ffd24c" stroke-width="1"/>
      <path d="M30 45 Q34 53 45 52" fill="none" stroke="#ffd24c" stroke-width="1.3"/>
      <circle cx="46" cy="52" r="2" fill="#ff6e48"/>
    `,
  },
  {
    id: 'system',
    name: '戦術端末',
    callsign: 'SYS-LINK',
    accentColor: '#9be885',
    frameClass: 'portrait-green',
    bgTop: '#112013',
    bgBot: '#070e08',
    badgeText: 'SYS-LINK',
    svgInner: `
      <polygon points="48,16 74,31 74,57 48,72 22,57 22,31" fill="rgba(155,232,133,0.1)" stroke="#9be885" stroke-width="1.5"/>
      <polygon points="48,25 65,35 65,53 48,63 31,53 31,35" fill="none" stroke="#f0b252" stroke-width="1.2" stroke-dasharray="4 2"/>
      <circle cx="48" cy="44" r="6" fill="#9be885" opacity="0.85"/>
    `,
  },
]);

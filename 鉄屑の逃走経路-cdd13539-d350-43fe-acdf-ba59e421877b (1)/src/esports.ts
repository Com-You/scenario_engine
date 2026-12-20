import {
  BattleModePlugin,
  BattleObjectiveEvaluation,
  BattlePluginContext,
} from './battle_plugin.js';
import { MapId, ObjectiveCheckItem, PilotGender } from './types.js';
import {
  countEquippedOccurrences,
  DEFAULT_EQUIPPED,
  DEFAULT_INVENTORY,
  EquippedLoadout,
  getPartById,
  PART_SLOTS,
  PartDefinition,
  PartSlot,
} from './parts.js';
import {
  awardMissionXp,
  createDefaultPilotProfile,
  MissionXpBreakdown,
  PilotProfile,
  sanitizePilotProfile,
} from './pilot.js';
import { ArenaPersonaId } from './arena_ai.js';
import { registerArenaParts } from './arena_parts.js';
import { registerPortraits, PortraitId } from './portraits.js';
import { debugLog } from './debug_logger.js';

const ESPORTS_SAVE_KEY = 'iron_scrap_esports_save_v1';
const esportsMemFallback = new Map<string, unknown>();

let esportsPortraitsRegistered = false;

export function ensureEsportsPortraitsRegistered(): void {
  if (esportsPortraitsRegistered) return;
  esportsPortraitsRegistered = true;

  registerPortraits([
    {
      id: 'esports_hayato',
      name: '蒼井 ハヤト',
      callsign: 'STRIKER-07',
      accentColor: '#38e8ff',
      frameClass: 'portrait-cyan',
      bgTop: '#0d2233',
      bgBot: '#06101a',
      badgeText: 'STRIKER-07',
      svgInner: `
        <path d="M12 92 L20 66 L35 60 H61 L76 66 L84 92 Z" fill="#173047" stroke="#38e8ff" stroke-width="1.4"/>
        <path d="M35 60 L48 75 L61 60" fill="#0d1d2c" stroke="#38e8ff" stroke-width="1.1"/>
        <rect x="42" y="52" width="12" height="10" fill="#d9c2ae"/>
        <path d="M33 34 C33 21 63 21 63 34 L61 48 C59 55 54 58 48 58 C42 58 37 55 35 48 Z" fill="#ebd2bd" stroke="#243a4c" stroke-width="1.1"/>
        <path d="M29 36 C28 18 42 12 52 14 C63 15 68 23 66 36 L60 27 L53 31 L47 24 L39 30 L33 27 Z" fill="#142336" stroke="#38e8ff" stroke-width="0.9"/>
        <path d="M37 37 L45 38.5 M51 38.5 L59 37" stroke="#142336" stroke-width="2" stroke-linecap="round"/>
        <circle cx="41.5" cy="40.5" r="1.5" fill="#1a85ff"/>
        <circle cx="54.5" cy="40.5" r="1.5" fill="#1a85ff"/>
        <path d="M43 50 Q48 52.5 53 50" fill="none" stroke="#6d4839" stroke-width="1.4"/>
        <rect x="28" y="34" width="5" height="12" rx="2" fill="#1b3042" stroke="#38e8ff" stroke-width="1.2"/>
        <path d="M31 44 Q35 53 45 52" fill="none" stroke="#38e8ff" stroke-width="1.3"/>
      `,
    },
    {
      id: 'esports_minato',
      name: '橘 ミナト',
      callsign: 'COACH-M',
      accentColor: '#72f29b',
      frameClass: 'portrait-green',
      bgTop: '#122a20',
      bgBot: '#07130e',
      badgeText: 'COACH-M',
      svgInner: `
        <path d="M12 92 L20 66 L35 61 H61 L76 66 L84 92 Z" fill="#1c382c" stroke="#72f29b" stroke-width="1.4"/>
        <rect x="42" y="52" width="12" height="10" fill="#dfc7b2"/>
        <path d="M30 34 C30 16 66 16 66 34 L68 54 L60 52 L60 32 H36 L36 52 L28 54 Z" fill="#2c211b" stroke="#72f29b" stroke-width="0.8"/>
        <path d="M35 33 C35 23 61 23 61 33 L60 47 C58 54 53 57 48 57 C43 57 38 54 36 47 Z" fill="#efd8c4" stroke="#293d32" stroke-width="1"/>
        <rect x="36" y="37" width="10" height="6" rx="1.5" fill="rgba(114,242,155,0.22)" stroke="#72f29b" stroke-width="1.2"/>
        <rect x="50" y="37" width="10" height="6" rx="1.5" fill="rgba(114,242,155,0.22)" stroke="#72f29b" stroke-width="1.2"/>
        <line x1="46" y1="40" x2="50" y2="40" stroke="#72f29b" stroke-width="1.2"/>
        <path d="M44 50 Q48 52 52 50" fill="none" stroke="#6c493b" stroke-width="1.3"/>
      `,
    },
    {
      id: 'esports_hibiki',
      name: '響 ケンジ',
      callsign: 'MC-LIVE',
      accentColor: '#ffd24c',
      frameClass: 'portrait-amber',
      bgTop: '#2f230e',
      bgBot: '#150f05',
      badgeText: 'MC-LIVE',
      svgInner: `
        <path d="M12 92 L20 65 L35 60 H61 L76 65 L84 92 Z" fill="#3b2c15" stroke="#ffd24c" stroke-width="1.4"/>
        <polygon points="44,62 52,62 49,76 47,76" fill="#ff5442"/>
        <rect x="42" y="52" width="12" height="10" fill="#e0c2a8"/>
        <path d="M33 34 C33 20 63 20 63 34 L62 49 C60 56 54 59 48 59 C42 59 36 56 34 49 Z" fill="#edd1b8" stroke="#3b2b14" stroke-width="1.1"/>
        <path d="M31 32 C32 16 64 16 65 32 L58 24 L48 27 L38 23 Z" fill="#2d1d12"/>
        <circle cx="41.5" cy="40" r="1.6" fill="#20160e"/>
        <circle cx="54.5" cy="40" r="1.6" fill="#20160e"/>
        <path d="M42 49 Q48 54 54 49" fill="#5e241c" stroke="#2c1911" stroke-width="1"/>
        <rect x="27" y="33" width="6" height="14" rx="2.5" fill="#292116" stroke="#ffd24c" stroke-width="1.3"/>
        <path d="M30 45 Q36 55 46 53" fill="none" stroke="#ffd24c" stroke-width="1.5"/>
        <circle cx="46.5" cy="53" r="2.2" fill="#ffd24c"/>
      `,
    },
    {
      id: 'esports_reiko',
      name: '霧島 レイコ',
      callsign: 'ANALYST',
      accentColor: '#d2a8ff',
      frameClass: 'portrait-violet',
      bgTop: '#241736',
      bgBot: '#0f0918',
      badgeText: 'ANALYST',
      svgInner: `
        <path d="M12 92 L20 66 L35 61 H61 L76 66 L84 92 Z" fill="#2b1e3d" stroke="#d2a8ff" stroke-width="1.4"/>
        <path d="M28 34 C28 15 68 15 68 34 L70 60 L60 56 L60 32 H36 L36 56 L26 60 Z" fill="#1b1228" stroke="#d2a8ff" stroke-width="0.9"/>
        <path d="M35 34 C35 23 61 23 61 34 L60 47 C58 54 53 57 48 57 C43 57 38 54 36 47 Z" fill="#edd9cd"/>
        <circle cx="41.5" cy="40.5" r="1.5" fill="#241636"/>
        <circle cx="54.5" cy="40.5" r="1.5" fill="#241636"/>
        <path d="M44 50 Q48 51.5 52 50" fill="none" stroke="#6d4756" stroke-width="1.3"/>
      `,
    },
    {
      id: 'esports_akagi',
      name: '赤城 リョウタ',
      callsign: 'IGNITE-R',
      accentColor: '#ff7b47',
      frameClass: 'portrait-red',
      bgTop: '#33170d',
      bgBot: '#150805',
      badgeText: 'IGNITE-R',
      svgInner: `
        <path d="M12 92 L20 65 L35 60 H61 L76 65 L84 92 Z" fill="#421d12" stroke="#ff7b47" stroke-width="1.4"/>
        <path d="M33 34 C33 21 63 21 63 34 L61 49 C59 55 54 58 48 58 C42 58 37 55 35 49 Z" fill="#e6c4aa"/>
        <path d="M28 35 L33 17 L44 23 L50 13 L58 22 L67 18 L66 35 L58 28 L48 31 L38 27 Z" fill="#7c2012" stroke="#ff7b47" stroke-width="0.9"/>
        <path d="M36 37 L45 39.5 M51 39.5 L60 37" stroke="#2c120a" stroke-width="2.2"/>
        <circle cx="41.5" cy="41" r="1.5" fill="#ff5522"/>
        <circle cx="54.5" cy="41" r="1.5" fill="#ff5522"/>
        <path d="M42 50 Q48 48 54 51" fill="none" stroke="#472116" stroke-width="1.5"/>
      `,
    },
    {
      id: 'esports_himuro',
      name: '氷室 サヤカ',
      callsign: 'FROST-S',
      accentColor: '#7be3ff',
      frameClass: 'portrait-cyan',
      bgTop: '#102636',
      bgBot: '#07121b',
      badgeText: 'FROST-S',
      svgInner: `
        <path d="M12 92 L20 66 L35 61 H61 L76 66 L84 92 Z" fill="#183245" stroke="#7be3ff" stroke-width="1.4"/>
        <path d="M29 33 C29 16 67 16 67 33 L67 58 L59 54 L59 32 H37 L37 54 L29 58 Z" fill="#c7e6f5" stroke="#7be3ff" stroke-width="0.9"/>
        <path d="M35 34 C35 24 61 24 61 34 L60 47 C58 54 53 57 48 57 C43 57 38 54 36 47 Z" fill="#f0e2dc"/>
        <path d="M36 38 H46 M50 38 H60" stroke="#2c4e66" stroke-width="1.8"/>
        <circle cx="41.5" cy="41" r="1.5" fill="#2a94d6"/>
        <circle cx="54.5" cy="41" r="1.5" fill="#2a94d6"/>
        <path d="M44 50 H52" stroke="#644f55" stroke-width="1.3"/>
      `,
    },
    {
      id: 'esports_goda',
      name: '剛田 テツオ',
      callsign: 'IRON-T',
      accentColor: '#f0b252',
      frameClass: 'portrait-amber',
      bgTop: '#2e2110',
      bgBot: '#140d06',
      badgeText: 'IRON-T',
      svgInner: `
        <path d="M8 92 L16 62 L32 56 H64 L80 62 L88 92 Z" fill="#402f1b" stroke="#f0b252" stroke-width="1.5"/>
        <path d="M31 32 C31 19 65 19 65 32 L64 50 C62 58 55 61 48 61 C41 61 34 58 32 50 Z" fill="#cfa684"/>
        <rect x="31" y="21" width="34" height="8" rx="3" fill="#241c13" stroke="#f0b252" stroke-width="1.2"/>
        <path d="M35 36 L45 38 M51 38 L61 36" stroke="#24190e" stroke-width="2.5"/>
        <circle cx="41" cy="41" r="1.6" fill="#24190e"/>
        <circle cx="55" cy="41" r="1.6" fill="#24190e"/>
        <path d="M36 51 Q48 57 60 51" fill="#3a2a1c"/>
      `,
    },
    {
      id: 'esports_kazama',
      name: '風間 ユウキ',
      callsign: 'GALE-Y',
      accentColor: '#66f5a3',
      frameClass: 'portrait-green',
      bgTop: '#0e2c21',
      bgBot: '#06140f',
      badgeText: 'GALE-Y',
      svgInner: `
        <path d="M12 92 L20 66 L35 60 H61 L76 66 L84 92 Z" fill="#173d2e" stroke="#66f5a3" stroke-width="1.4"/>
        <path d="M33 34 C33 21 63 21 63 34 L61 48 C59 55 54 58 48 58 C42 58 37 55 35 48 Z" fill="#ebd2bf"/>
        <path d="M27 36 C28 17 44 13 55 15 C64 17 70 25 68 35 L58 27 L49 30 L38 24 Z" fill="#154032" stroke="#66f5a3" stroke-width="0.9"/>
        <rect x="35" y="36" width="26" height="6" rx="2" fill="rgba(102,245,163,0.35)" stroke="#66f5a3" stroke-width="1.3"/>
        <path d="M43 50 Q48 52.5 53 49.5" fill="none" stroke="#5c4237" stroke-width="1.4"/>
      `,
    },
    {
      id: 'esports_shirogane',
      name: '白銀 カエデ',
      callsign: 'AEGIS-K',
      accentColor: '#e2d4ff',
      frameClass: 'portrait-violet',
      bgTop: '#241b38',
      bgBot: '#100a1c',
      badgeText: 'AEGIS-K',
      svgInner: `
        <path d="M12 92 L20 65 L35 60 H61 L76 65 L84 92 Z" fill="#2d2444" stroke="#e2d4ff" stroke-width="1.5"/>
        <path d="M29 34 C29 16 67 16 67 34 L66 54 L59 50 L59 31 H37 L37 50 L30 54 Z" fill="#d9dce8" stroke="#e2d4ff" stroke-width="0.9"/>
        <path d="M35 34 C35 23 61 23 61 34 L60 47 C58 54 53 57 48 57 C43 57 38 54 36 47 Z" fill="#f2e4df"/>
        <path d="M37 37.5 L45 38.5 M51 38.5 L59 37.5" stroke="#2c2440" stroke-width="1.8"/>
        <circle cx="41.5" cy="40.8" r="1.5" fill="#9a6bff"/>
        <circle cx="54.5" cy="40.8" r="1.5" fill="#9a6bff"/>
        <path d="M44 50 Q48 51 52 50" fill="none" stroke="#634b5c" stroke-width="1.3"/>
      `,
    },
    {
      id: 'esports_kurosaki',
      name: '黒崎 ジン',
      callsign: 'KING-Z',
      accentColor: '#ff5266',
      frameClass: 'portrait-red',
      bgTop: '#330d15',
      bgBot: '#140408',
      badgeText: 'CHAMPION',
      svgInner: `
        <path d="M10 92 L18 63 L34 57 H62 L78 63 L86 92 Z" fill="#1e1419" stroke="#ffd24c" stroke-width="1.6"/>
        <path d="M34 57 L48 74 L62 57" fill="#3a0d16" stroke="#ff5266" stroke-width="1.2"/>
        <path d="M33 33 C33 20 63 20 63 33 L62 49 C60 56 54 59 48 59 C42 59 36 56 34 49 Z" fill="#e0c7b7"/>
        <path d="M30 33 C30 16 46 13 54 14 C64 16 67 24 66 34 L59 26 L50 29 L41 24 L34 28 Z" fill="#141016" stroke="#ffd24c" stroke-width="0.9"/>
        <path d="M36 37 L45 39 M51 39 L60 37" stroke="#180a0e" stroke-width="2.2"/>
        <circle cx="41.5" cy="41" r="1.6" fill="#ff3850"/>
        <circle cx="54.5" cy="41" r="1.6" fill="#ff3850"/>
        <path d="M42 50 Q48 49 54 50.5" fill="none" stroke="#422226" stroke-width="1.5"/>
      `,
    },
  ]);
}

export interface EsportsDialogueLine {
  speaker: PortraitId;
  roleTag: string;
  text: string;
  hypePct?: number;
}

export interface EsportsChapterSpec {
  chapterNum: number;
  id: string;
  roundShort: string;
  roundTitle: string;
  venueName: string;
  mapId: MapId;
  difficultyLabel: string;
  prizeCredits: number;
  firstClearBonus: number;
  bgmUrl: string;
  bgmTitle: string;
  opponent: {
    name: string;
    callsign: string;
    teamName: string;
    title: string;
    portraitId: PortraitId;
    gender: PilotGender;
    mechName: string;
    mechClass: string;
    tacticsNote: string;
    loadout: EquippedLoadout;
    armorTint: number;
    accentTint: number;
    visorColor: number;
    accentColor: string;
    arenaRank: number;
    personaId: ArenaPersonaId;
    pilotLevel: number;
    hpMult: number;
    damageMult: number;
    introLine: string;
    midBattleLine: string;
    defeatLine: string;
  };
  mcOpenLine: string;
  mcMidLine: string;
  mcWinLine: string;
  coachTip: string;
  preMatchDialogue: EsportsDialogueLine[];
  postMatchWinDialogue: EsportsDialogueLine[];
  postMatchLoseDialogue: EsportsDialogueLine[];
}

export const ESPORTS_CHAPTERS: EsportsChapterSpec[] = [
  {
    chapterNum: 1,
    id: 'ch1_kanto_qual',
    roundShort: '地区予選',
    roundTitle: '第1章：関東地区予選・開幕戦',
    venueName: '秋葉原・旧精錬所特設コロシアム',
    mapId: 'rustbelt',
    difficultyLabel: '★☆☆ 入門',
    prizeCredits: 900,
    firstClearBonus: 450,
    bgmUrl: 'assets/audio/bgm_arena_tier_e.mp3',
    bgmTitle: 'IGNITION CIRCUIT',
    opponent: {
      name: '赤城 リョウタ',
      callsign: 'IGNITE-R',
      teamName: 'レッド・スパーク',
      title: '関東地区の新星アタッカー',
      portraitId: 'esports_akagi',
      gender: 'male',
      mechName: 'RS-01 ブレイズホーク',
      mechClass: '軽量突撃フレーム',
      tacticsNote: 'SMGとショットガンで真っ直ぐ距離を詰めてくる熱血ファイター。引き撃ちとダッシュ回避が有効。',
      loadout: {
        weaponR: 'wpn_autocannon',
        weaponL: 'wpn_smg',
        shoulder: 'shd_missile',
        pack: 'pack_thruster',
        head: 'head_std',
        torso: 'torso_std',
        arms: 'arm_std',
        legs: 'leg_boost_biped',
      },
      armorTint: 0xb83a28,
      accentTint: 0xffa84c,
      visorColor: 0xffdd55,
      accentColor: '#ff7b47',
      arenaRank: 88,
      personaId: 'infighter',
      pilotLevel: 2,
      hpMult: 0.92,
      damageMult: 0.85,
      introLine: 'おいおい、アマチュア枠のルーキーかよ！ 俺のブレイズホークが30秒で焼き払ってやるぜ！',
      midBattleLine: 'くそっ、動きが速いじゃねぇか……だが、こっからが本番だ！',
      defeatLine: 'ぐわっ……マジかよ！ お前、本当に無名の新人なのか……！？',
    },
    mcOpenLine: 'さあ開幕しましたJ-MGP関東地区予選！ 無名の挑戦者・蒼井ハヤト、プロ予備軍の赤城にどう挑むか！',
    mcMidLine: 'おおっと！ ハヤト選手が赤城選手の突撃を完璧に見切っている！ 会場のボルテージが一気に上がった！',
    mcWinLine: '決まったーーッ！！ 蒼井ハヤト、鮮烈な公式戦デビュー勝利！ チーム・アークライトが初陣を飾りました！',
    coachTip: '赤城は近距離の正面衝突を好むわ。距離を保ちつつ肩部兵装とブースト回避を絡めれば必ず勝てる！',
    preMatchDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 45,
        text: '全国の機甲バトルファンの皆さん、お待たせしました！ 全日本プロリーグ「J-MGP」関東地区予選、第1試合の幕開けです！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 50,
        text: 'ハヤト、いよいよ公式戦デビューね。相手は「レッド・スパーク」の赤城リョウタ。機体は近接特化のブレイズホークよ。',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 58,
        text: '秋葉原の小さなガレージからでも、日本一は獲れるって証明してみせます。ストラトス・ゼロ、調整はバッチリです！',
      },
      {
        speaker: 'esports_akagi',
        roleTag: '対戦相手',
        hypePct: 68,
        text: 'はっ、ガレージ組の素人チームか！ 地区予選の踏み台にしてやるから、せいぜい配信映えするやられ方を見せろよ！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 75,
        text: 'それはリングの上で確かめようぜ、赤城！ ――ストラトス・ゼロ、アリーナへ出撃する！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 92,
        text: '見事なKO勝利！！ 無名チーム「アークライト」の蒼井ハヤト、堂々の関東地区予選突破です！',
      },
      {
        speaker: 'esports_akagi',
        roleTag: '対戦相手',
        hypePct: 80,
        text: 'ちっ……俺の完敗だ。お前の操縦、マジでキレがあったぜ。どうせならブロック代表戦も勝ち上がって、俺の分まで暴れてこい！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 85,
        text: 'やったわねハヤト！ 賞金も振り込まれたわ。次の相手は精密射撃のエキスパートだから、ショップでパーツを強化してから挑みましょう！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 35,
        text: '惜しかったわ、ハヤト！ でもファイトマネーは出ているわ。格納庫とショップで武装や装甲を見直して、もう一度リベンジしましょう！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 48,
        text: 'くそっ、赤城の動きはもう見えた。機体を組み直して、次は絶対に勝ちます！',
      },
    ],
  },
  {
    chapterNum: 2,
    id: 'ch2_kanto_final',
    roundShort: 'ブロック代表戦',
    roundTitle: '第2章：関東ブロック代表決定戦',
    venueName: '札幌ドーム特設・極寒アリーナ',
    mapId: 'frostbase',
    difficultyLabel: '★★☆ 中級',
    prizeCredits: 1400,
    firstClearBonus: 650,
    bgmUrl: 'assets/audio/bgm_arena_tier_d.mp3',
    bgmTitle: 'ZERO DEGREE LOCK-ON',
    opponent: {
      name: '氷室 サヤカ',
      callsign: 'FROST-S',
      teamName: 'クリスタル・エッジ',
      title: '氷の精密狙撃手',
      portraitId: 'esports_himuro',
      gender: 'female',
      mechName: 'CE-04 サイレントランス',
      mechClass: '中長距離スナイプ機',
      tacticsNote: 'レールガンとレーザーで遠距離から正確に部位を狙い撃つ。障害物で射線を切りながら一気に間合いを詰めろ。',
      loadout: {
        weaponR: 'wpn_sniper',
        weaponL: 'wpn_laser',
        shoulder: 'shd_rail',
        pack: 'pack_thruster',
        head: 'head_targeter',
        torso: 'torso_stealth',
        arms: 'arm_longbarrel',
        legs: 'leg_hover',
      },
      armorTint: 0x3b7aa8,
      accentTint: 0xa6f0ff,
      visorColor: 0x6ef3ff,
      accentColor: '#7be3ff',
      arenaRank: 68,
      personaId: 'outrange_sniper',
      pilotLevel: 4,
      hpMult: 1.0,
      damageMult: 0.92,
      introLine: 'あなたの動きはすべてデータ化済みです。距離を詰める前に、狙撃で終わらせます。',
      midBattleLine: '予測軌道から外れた……？ いいえ、まだ計算の範疇です！',
      defeatLine: '見事なステップワーク……私の照準システムが追いつきませんでした。',
    },
    mcOpenLine: '全国大会への切符を懸けた関東ブロック代表決定戦！ 精密狙撃の女王・氷室サヤカが登場です！',
    mcMidLine: 'ハヤト選手、氷室選手の狙撃線を紙一重でかわして肉薄した！ 解説の霧島さん、これは凄い展開です！',
    mcWinLine: '制したーーッ！！ 蒼井ハヤト、関東ブロック代表の座を獲得！ いよいよ夢の全国大会へ進出です！',
    coachTip: '氷室はホバー脚部で距離を取りながら狙撃してくるわ。正面から走らず、遮蔽物と横ダッシュで一気に懐へ飛び込んで！',
    preMatchDialogue: [
      {
        speaker: 'esports_reiko',
        roleTag: '公式解説',
        hypePct: 55,
        text: '関東ブロック代表決定戦。注目はクリスタル・エッジ所属、命中率リーグトップクラスの氷室サヤカ選手です。',
      },
      {
        speaker: 'esports_himuro',
        roleTag: '対戦相手',
        hypePct: 60,
        text: '蒼井ハヤト選手ですね。初戦の映像は拝見しました。勢いだけの戦法は、私のサイレントランスには通じません。',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 65,
        text: '彼女に勝てば全国大会出場が決まるわ。遠距離戦に付き合わず、立体機動でリズムを崩すのが鍵よ！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 78,
        text: 'データ通りに動いてやるつもりはないよ、氷室さん。俺たちの「全国への切符」、ここで掴み取る！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 94,
        text: 'やりました！ チーム・アークライト、関東ブロック制覇！ 全国大会本戦への出場権を堂々獲得です！',
      },
      {
        speaker: 'esports_himuro',
        roleTag: '対戦相手',
        hypePct: 82,
        text: '完敗です。予測不能な踏み込み……全国大会の強豪たちにも、そのスタイルをぶつけてきてください。応援しています。',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 88,
        text: '全国大会よ、ハヤト！ ここから先は全国のプロチームばかり。賞金でしっかり機体をアップグレードして挑みましょう！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 38,
        text: '氷室さんの射線が鋭いわね……。脚部パーツや対エネルギー防御を強化して、遮蔽を使いながら詰めてみて！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 50,
        text: '狙撃のタイミングは掴んだ。パーツを組み直して、次こそ全国への扉をこじ開ける！',
      },
    ],
  },
  {
    chapterNum: 3,
    id: 'ch3_nationals_r1',
    roundShort: '全国1回戦',
    roundTitle: '第3章：全国大会 1回戦',
    venueName: '大阪湾岸スタジアム・砂塵セクター',
    mapId: 'outpost',
    difficultyLabel: '★★☆ 中上級',
    prizeCredits: 2000,
    firstClearBonus: 900,
    bgmUrl: 'assets/audio/bgm_arena_tier_c.mp3',
    bgmTitle: 'HEAVY METAL COLOSSEUM',
    opponent: {
      name: '剛田 テツオ',
      callsign: 'IRON-T',
      teamName: 'ナニワ・ヘビーワークス',
      title: '関西の重装甲ミサイル要塞',
      portraitId: 'esports_goda',
      gender: 'male',
      mechName: 'NH-09 ギガバンカー',
      mechClass: '超重装甲タンク機',
      tacticsNote: '圧倒的な装甲値とロケット・クラスター弾幕の使い手。機動力は低いため、側面や上空からの連続攻撃で装甲を削り切れ。',
      loadout: {
        weaponR: 'wpn_rocket',
        weaponL: 'wpn_heavy_mg',
        shoulder: 'shd_cluster',
        pack: 'pack_missile',
        head: 'head_armored',
        torso: 'torso_heavy',
        arms: 'arm_bastion',
        legs: 'leg_tank',
      },
      armorTint: 0x8f6b2e,
      accentTint: 0xffd058,
      visorColor: 0xff8c24,
      accentColor: '#f0b252',
      arenaRank: 52,
      personaId: 'heavy_suppressor',
      pilotLevel: 6,
      hpMult: 1.05,
      damageMult: 0.96,
      introLine: 'ガハハ！ 関東の新人さんやな！ ウチのギガバンカーの弾幕、何秒耐えられるか見物やで！',
      midBattleLine: 'おおっ、やるやないか！ 装甲が悲鳴上げとる……わしも本気でいくでぇ！',
      defeatLine: 'ガハハハ……まいったわ！ ええ機体とええ腕しとるな、アンタ！',
    },
    mcOpenLine: 'いよいよ全国大会本戦が開幕！ 満員の大阪湾岸スタジアム、立ちはだかるは関西の巨壁・剛田テツオ選手だ！',
    mcMidLine: '凄まじいミサイルの雨！ しかしハヤト選手、空中ブーストで華麗に弾幕を抜け、ギガバンカーの側面を捉えた！',
    mcWinLine: '巨壁陥落ーーッ！！ 蒼井ハヤト、重装甲の剛田選手を撃破し全国ベスト8進出です！',
    coachTip: '剛田の正面火力は凄まじいわ。ホバーや飛行スラスターで上空・側背面に回り込めば、タンク脚部の旋回は追いつかないはずよ！',
    preMatchDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 68,
        text: '全国大会1回戦！ 観客3万人の大歓声の中、関東代表・蒼井ハヤトが関西の強豪「ナニワ・ヘビーワークス」に挑みます！',
      },
      {
        speaker: 'esports_goda',
        roleTag: '対戦相手',
        hypePct: 72,
        text: 'よう来たな若いの！ プロの全国大会っちゅうのはな、小手先の技だけじゃ勝てんのや。ウチの極厚装甲、ぶち抜いてみい！',
      },
      {
        speaker: 'esports_reiko',
        roleTag: '公式解説',
        hypePct: 74,
        text: '剛田選手のギガバンカーは大会随一の耐久力を誇ります。ハヤト選手が高火力武装や機動戦をどう組み立てるかが見どころですね。',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 82,
        text: '正面から受け止めはしない。立体機動で懐を崩して、必ず突破してみせる！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 95,
        text: '全国1回戦突破！！ アークライト旋風が大阪スタジアムを席巻しています！',
      },
      {
        speaker: 'esports_goda',
        roleTag: '対戦相手',
        hypePct: 86,
        text: 'いやぁ、熱い試合やったわ！ 若い力がここまで強いとはな。準々決勝もその勢いで暴れたれや！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 88,
        text: 'ベスト8進出おめでとう、ハヤト！ 観客も配信のコメント欄も大盛り上がりよ。次は超高速のブレード使いが相手だから気を引き締めて！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 40,
        text: '剛田選手の装甲と弾幕、さすが全国レベルね……。高貫通の武器か爆発兵装を揃えて、側面から攻める構成を試してみて！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 52,
        text: 'あの重装甲を割る火力と、ミサイルをかわす足回り……よし、格納庫で組み直して再戦だ！',
      },
    ],
  },
  {
    chapterNum: 4,
    id: 'ch4_quarterfinal',
    roundShort: '準々決勝',
    roundTitle: '第4章：全国大会 準々決勝',
    venueName: '東京スカイアリーナ・高架フィールド',
    mapId: 'highway',
    difficultyLabel: '★★★ 上級',
    prizeCredits: 2700,
    firstClearBonus: 1200,
    bgmUrl: 'assets/audio/bgm_arena_tier_b.mp3',
    bgmTitle: 'SONIC BLADE OVERDRIVE',
    opponent: {
      name: '風間 ユウキ',
      callsign: 'GALE-Y',
      teamName: 'スカイライン・プロ',
      title: '音速の空中ブレード使い',
      portraitId: 'esports_kazama',
      gender: 'male',
      mechName: 'SL-12 ゼファー・ブレード',
      mechClass: '超高速近接格闘機',
      tacticsNote: '逆関節脚部とヒートブレードで目にも留まらぬ高速斬撃を仕掛けてくる。距離管理とカウンター射撃が勝負を分ける。',
      loadout: {
        weaponR: 'wpn_heat_blade',
        weaponL: 'wpn_assault_shotgun',
        shoulder: 'shd_gatling_pod',
        pack: 'pack_vtol_wing',
        head: 'head_visor_wide',
        torso: 'torso_turbine',
        arms: 'arm_blade_duelist',
        legs: 'leg_reverse_joint',
      },
      armorTint: 0x1e8058,
      accentTint: 0x72ffc2,
      visorColor: 0x38ff99,
      accentColor: '#66f5a3',
      arenaRank: 36,
      personaId: 'aerial_ace',
      pilotLevel: 8,
      hpMult: 1.05,
      damageMult: 1.0,
      introLine: '配信の視聴者数が50万人突破だってさ。最高に速くて派手なショーを見せてやろうぜ！',
      midBattleLine: 'ハハッ、俺のスピードに食らいつくとはな！ 面白ぇ、ギアをもう一段上げるぜ！',
      defeatLine: 'っ……マジかよ、俺の斬撃を完全に見切ったのか……最高に熱い試合だったぜ！',
    },
    mcOpenLine: '全国ベスト4を懸けた準々決勝！ スター選手・風間ユウキの超高速機「ゼファー・ブレード」が宙を舞う！',
    mcMidLine: '凄まじいハイスピードバトル！ カメラが追いつかないほどの斬撃とダッシュの応酬だーーッ！',
    mcWinLine: '決着ーーッ！！ 音速の風間を制したのは蒼井ハヤト！ 全国ベスト4進出、日本一まであと2勝だ！',
    coachTip: '風間はブレードの間合いに入った瞬間が一番危険よ。バックダッシュと中距離連射で踏み込みを潰せば、脆い装甲を撃ち抜けるわ！',
    preMatchDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 75,
        text: '全国大会準々決勝！ 会場は超満員の東京スカイアリーナ！ 人気プロ選手・風間ユウキに快進撃の蒼井ハヤトが挑みます！',
      },
      {
        speaker: 'esports_kazama',
        roleTag: '対戦相手',
        hypePct: 80,
        text: '噂のルーキー、蒼井ハヤトだな。SNSでもトレンド入りしてるぜ？ だが、スピードの世界じゃ俺が最速だ。ついてこいよ！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 85,
        text: '風間選手の対戦動画は何度も見て研究してきた。あなたの最速を超えて、準決勝へ行くのは俺だ！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 86,
        text: '冷静に間合いを読んで！ ハヤトなら必ず見切れるわ！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 97,
        text: 'なんというスピード決戦！ 蒼井ハヤト、プロ屈指のスピードスターを撃破し堂々の全国ベスト4進出です！',
      },
      {
        speaker: 'esports_kazama',
        roleTag: '対戦相手',
        hypePct: 90,
        text: 'ふぅ……参ったな。お前、間違いなく今年の台風の目だ。次の白銀カエデ、そして王者・黒崎にもその牙を突き立ててこい！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 92,
        text: 'ついに準決勝よ！ 次の相手は全国ランク2位・白銀カエデ。ハヤト、ここからが本当の頂上決戦ね。',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 45,
        text: '風間選手の踏み込みが速いわね……。スラスター容量を増やすか、近距離で迎え撃てるショットガン・ブレード系を装備してみて！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 56,
        text: '斬撃の軌道は目に焼き付けた。次はスピード負けしないセッティングで決める！',
      },
    ],
  },
  {
    chapterNum: 5,
    id: 'ch5_semifinal',
    roundShort: '準決勝',
    roundTitle: '第5章：全国大会 準決勝',
    venueName: '幕張メッセ・リアクターアリーナ',
    mapId: 'reactor',
    difficultyLabel: '★★★☆ 超上級',
    prizeCredits: 3600,
    firstClearBonus: 1600,
    bgmUrl: 'assets/audio/bgm_arena_tier_a.mp3',
    bgmTitle: 'ORBITAL PHANTOM DUEL',
    opponent: {
      name: '白銀 カエデ',
      callsign: 'AEGIS-K',
      teamName: 'オービタル・ワークス',
      title: '全国ランク2位・白銀の戦術家',
      portraitId: 'esports_shirogane',
      gender: 'female',
      mechName: 'OW-02 セラフィム・改',
      mechClass: '高出力エネルギー決戦機',
      tacticsNote: 'ツインレーザーとビームランス、さらにシールドドローンを操る完璧主義のライバル。息をつかせぬ連続圧力を凌ぎ切れ。',
      loadout: {
        weaponR: 'wpn_twin_laser',
        weaponL: 'wpn_plasma',
        shoulder: 'shd_beam_lance',
        pack: 'pack_shield_drone',
        head: 'head_valkyrie_crest',
        torso: 'torso_reactor',
        arms: 'arm_capacitor',
        legs: 'leg_strider_aero',
      },
      armorTint: 0xd8dcf0,
      accentTint: 0x9b72ff,
      visorColor: 0xc28cff,
      accentColor: '#e2d4ff',
      arenaRank: 20,
      personaId: 'cunning_tactical',
      pilotLevel: 10,
      hpMult: 1.08,
      damageMult: 1.02,
      introLine: 'ついにここまで来たわね、ハヤト。全国2位の私が、決勝の舞台に相応しい実力か試してあげる！',
      midBattleLine: '素晴らしい反応速度……！ でも、私のセラフィムはまだ本気を出していないわ！',
      defeatLine: 'くっ……私の全力を受け切ったというの……？ 見事よ、ハヤト。決勝で黒崎さんを倒せるのは、あなただけかもしれないわね。',
    },
    mcOpenLine: '運命の準決勝！ 絶対王者に最も近い女・白銀カエデに対し、奇跡のルーキー蒼井ハヤトが真っ向勝負を挑む！',
    mcMidLine: 'レーザーと実弾が交錯する極限の読み合い！ 両者一歩も譲らない、これぞ全国準決勝のレベルです！',
    mcWinLine: '勝ったーーッ！！ 蒼井ハヤト、全国2位・白銀カエデを撃破！ ついに日本一決定戦・グランドファイナル進出決定だーーッ！！',
    coachTip: 'カエデはエネルギー兵装のスペシャリストよ。対EN防御の高いパーツと高機動ダッシュでビームの射線を外し続けて！',
    preMatchDialogue: [
      {
        speaker: 'esports_reiko',
        roleTag: '公式解説',
        hypePct: 82,
        text: '準決勝のカードは、昨年準優勝の白銀カエデ選手対、快進撃を続ける蒼井ハヤト選手。今大会最大の注目カードです。',
      },
      {
        speaker: 'esports_shirogane',
        roleTag: '対戦相手',
        hypePct: 86,
        text: 'アマチュア時代のオンライン対戦以来ね、ハヤト。あの頃からあなたの閃きは特別だった。――だからこそ、全力で叩き潰すわ。',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 90,
        text: 'ずっと背中を追ってきたカエデさんと、全国の準決勝で戦えるなんて最高だ。俺のすべてをぶつける！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 92,
        text: 'あと1勝で決勝よ！ ストラトス・ゼロの出力を最大限まで引き出して、悔いのない一戦にしてきて！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 99,
        text: '歴史が動いたーーッ！！ チーム・アークライトの蒼井ハヤト、堂々のグランドファイナル進出！！ 日本一まで、残すはあと1戦のみ！！',
      },
      {
        speaker: 'esports_shirogane',
        roleTag: '対戦相手',
        hypePct: 94,
        text: '悔しいけれど……最高の試合だったわ、ハヤト。決勝の相手は3連覇中の絶対王者・黒崎ジン。私たちの想いも背負って、王座を奪ってみせて！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 96,
        text: 'ありがとう、カエデさん！ 次がいよいよ日本一決定戦……絶対に勝って、頂点に立つ！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 50,
        text: 'さすが全国2位ね……でもあと一歩だったわ！ ショップの上位パーツとパイロットスキルを最大限に整えて、もう一度挑みましょう！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 60,
        text: 'カエデさんのビームのリズムは見切った。機体を限界までチューンして、必ず決勝へ行く！',
      },
    ],
  },
  {
    chapterNum: 6,
    id: 'ch6_grand_final',
    roundShort: '日本一決定戦',
    roundTitle: '第6章：日本一決定戦・グランドファイナル',
    venueName: '日本武道アリーナ・特設決戦コロシアム',
    mapId: 'scrapyard',
    difficultyLabel: '★★★★ 頂上決戦',
    prizeCredits: 5500,
    firstClearBonus: 3000,
    bgmUrl: 'assets/audio/bgm_arena_tier_s.mp3',
    bgmTitle: 'CROWN OF STEEL — GRAND FINAL',
    opponent: {
      name: '黒崎 ジン',
      callsign: 'KING-Z',
      teamName: 'ゼニス・インペリアル',
      title: 'J-MGP 3連覇・絶対王者',
      portraitId: 'esports_kurosaki',
      gender: 'male',
      mechName: 'ZI-00 エンペラー・ゼロ',
      mechClass: '全領域制圧・王者専用機',
      tacticsNote: '全距離で隙のない最強カスタム。レールガン、レーザーブレード、スウォームミサイルを完璧に使いこなす。持てるすべてを懸けて挑め！',
      loadout: {
        weaponR: 'wpn_heavy_railgun',
        weaponL: 'wpn_laser_blade',
        shoulder: 'shd_swarm_hive',
        pack: 'pack_reactive_core',
        head: 'head_radar_crown',
        torso: 'torso_gladiator',
        arms: 'arm_servo_striker',
        legs: 'leg_kurogane_stride',
      },
      armorTint: 0x1e1b24,
      accentTint: 0xffc83d,
      visorColor: 0xff3048,
      accentColor: '#ff5266',
      arenaRank: 8,
      personaId: 'cunning_tactical',
      pilotLevel: 12,
      hpMult: 1.12,
      damageMult: 1.05,
      introLine: 'よくぞこの舞台まで辿り着いたな、蒼井ハヤト。だが日本一の玉座は甘くない――王者の格を教えてやろう。',
      midBattleLine: 'ほう……俺のエンペラー・ゼロをここまで追い込むか！ 良いだろう、全リミッターを解除して相手をしてやる！',
      defeatLine: '見事だ……蒼井ハヤト。俺の3連覇を止めたのは、紛れもなくお前の魂と技術だ。新王者の誕生を祝福しよう。',
    },
    mcOpenLine: '日本中の視線が今、日本武道アリーナに注がれています！ 3連覇の絶対王者・黒崎ジン対、無名から駆け上がった蒼井ハヤト！ 日本一決定戦、スタート！！',
    mcMidLine: '信じられない！！ 王者・黒崎ジンの猛攻を凌ぎ切り、ハヤト選手が真っ向から押し返している！！ 会場総立ちの大歓声だーーッ！！',
    mcWinLine: '決まったあああああーーッ！！ 新王者誕生！！ 蒼井ハヤト、絶対王者・黒崎ジンを撃破し、全日本機甲バトル・日本一の頂点に立ちました！！',
    coachTip: '黒崎は遠近どちらも最強クラスよ。でもハヤトがここまで勝ち抜いた経験とカスタム機体があれば勝てる！ 特殊スキル[X]のタイミングを逃さないで！',
    preMatchDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 92,
        text: 'ついにこの瞬間がやって参りました！ 全日本機甲バトル・プロリーグ「J-MGP」日本一決定戦・グランドファイナル！！',
      },
      {
        speaker: 'esports_reiko',
        roleTag: '公式解説',
        hypePct: 94,
        text: '無敗の3連覇王者・黒崎ジン選手に、地区予選から全勝で駆け上がったインディーズの星・蒼井ハヤト選手が挑みます。伝説になる一戦です。',
      },
      {
        speaker: 'esports_kurosaki',
        roleTag: '絶対王者',
        hypePct: 96,
        text: '秋葉原の小さなガレージから、よくここまで来たな、蒼井ハヤト。観客の熱気を感じるか？ お前のすべてで俺の玉座を奪ってみせろ。',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 98,
        text: 'ハヤト……ここまで本当に長かったね。でも今、私たちが日本一に一番近い場所にいる。いってらっしゃい、最高のパイロット！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 100,
        text: '俺たちの夢はここで終わらない。――行くぞ、ストラトス・ゼロ！ 日本一を掴み取る！！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '公式実況',
        hypePct: 100,
        text: '試合終了ーーーッ！！ 倒れた！ 絶対王者エンペラー・ゼロがついに膝をついた！ 日本一の栄冠は、チーム・アークライト・蒼井ハヤトの手に！！',
      },
      {
        speaker: 'esports_kurosaki',
        roleTag: '前王者',
        hypePct: 100,
        text: '……ふっ、完敗だ。お前の操縦には迷いがなかった。今日から日本一はお前だ、蒼井ハヤト。次は俺が挑戦者としてお前を倒しに行くぞ。',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 100,
        text: 'やった……やったわ、ハヤト！！ 私たちが、日本一よ！！ ――さあ、優勝セレモニーのステージへ上がりましょう！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 60,
        text: 'さすが絶対王者ね……でもハヤトは確実に黒崎さんを追い詰めていたわ！ 最高級のパーツとスキルで最終調整して、今度こそ王座を奪いましょう！',
      },
      {
        speaker: 'esports_hayato',
        roleTag: '主人公',
        hypePct: 72,
        text: 'あともう少しだった……！ 絶対王者の壁、次は必ず超えてみせる！',
      },
    ],
  },
];

export const ESPORTS_ENDING_DIALOGUE: EsportsDialogueLine[] = [
  {
    speaker: 'esports_hibiki',
    roleTag: '優勝セレモニー',
    hypePct: 100,
    text: '金色の紙吹雪が舞う日本武道アリーナ！ 新たな日本一・蒼井ハヤト選手に、黄金のチャンピオンズトロフィーが授与されます！！',
  },
  {
    speaker: 'esports_reiko',
    roleTag: '公式解説',
    hypePct: 100,
    text: '地区予選の無名ルーキーが、強豪プロを次々と撃破して日本一へ――間違いなく、日本のEスポーツ史に永遠に残る快挙です。',
  },
  {
    speaker: 'esports_shirogane',
    roleTag: 'ライバル',
    hypePct: 100,
    text: 'おめでとう、ハヤト。本当にやってのけたわね。来シーズンは、私があなたのタイトルを奪いにいくから覚悟しておいて。',
  },
  {
    speaker: 'esports_kurosaki',
    roleTag: '前王者',
    hypePct: 100,
    text: '日本一の称号は重いぞ、蒼井ハヤト。だがお前なら、この競技をさらに高みへ連れていけるだろう。次は世界大会の舞台でまた会おう。',
  },
  {
    speaker: 'esports_minato',
    roleTag: '監督・コーチ',
    hypePct: 100,
    text: '秋葉原の小さなガレージから始まった私たちの挑戦が、ついに日本の頂点に届いたわね。本当におめでとう、ハヤト！',
  },
  {
    speaker: 'esports_hayato',
    roleTag: '日本一王者',
    hypePct: 100,
    text: 'みんな、ありがとう！ これがゴールじゃない――日本一として、もっと熱いバトルを世界中のファンに届けてみせる！',
  },
];

export function getEsportsChapter(chapterNum: number): EsportsChapterSpec {
  const idx = Math.max(0, Math.min(ESPORTS_CHAPTERS.length - 1, Math.floor(chapterNum) - 1));
  return ESPORTS_CHAPTERS[idx];
}

export interface EsportsLastMatchReport {
  chapterNum: number;
  roundTitle: string;
  opponentName: string;
  opponentMechName: string;
  won: boolean;
  firstClear: boolean;
  becameChampion: boolean;
  prizeCredits: number;
  xpResult: MissionXpBreakdown;
}

export interface EsportsSave {
  schemaVersion: number;
  credits: number;
  wins: number;
  losses: number;
  unlockedChapter: number;
  selectedChapter: number;
  clearedChapters: number[];
  championCleared: boolean;
  equipped: EquippedLoadout;
  inventory: Record<string, number>;
  pilot: PilotProfile;
  lastReport: EsportsLastMatchReport | null;
  relationships: Record<string, number>;
  talkFlags: string[];
  appliedTalkScenes: string[];
}

export function createDefaultEsportsSave(): EsportsSave {
  registerArenaParts();
  ensureEsportsPortraitsRegistered();
  return {
    schemaVersion: 1,
    credits: 1500,
    wins: 0,
    losses: 0,
    unlockedChapter: 1,
    selectedChapter: 1,
    clearedChapters: [],
    championCleared: false,
    equipped: { ...DEFAULT_EQUIPPED },
    inventory: { ...DEFAULT_INVENTORY },
    pilot: createDefaultPilotProfile(),
    lastReport: null,
    relationships: {},
    talkFlags: [],
    appliedTalkScenes: [],
  };
}

function sanitizeEsportsSave(raw: unknown): EsportsSave {
  const def = createDefaultEsportsSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<EsportsSave>;

  const clearedChapters = Array.isArray(r.clearedChapters)
    ? Array.from(
        new Set(
          r.clearedChapters
            .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= ESPORTS_CHAPTERS.length)
            .map((n) => Math.floor(n))
        )
      ).sort((a, b) => a - b)
    : [];

  const unlockedChapter = Number.isFinite(r.unlockedChapter)
    ? Math.max(1, Math.min(ESPORTS_CHAPTERS.length, Math.floor(r.unlockedChapter!)))
    : Math.max(1, Math.min(ESPORTS_CHAPTERS.length, clearedChapters.length + 1));

  const selectedChapter = Number.isFinite(r.selectedChapter)
    ? Math.max(1, Math.min(unlockedChapter, Math.floor(r.selectedChapter!)))
    : unlockedChapter;

  const equipped: EquippedLoadout = { ...def.equipped };
  if (r.equipped && typeof r.equipped === 'object') {
    for (const s of PART_SLOTS) {
      const pid = (r.equipped as Partial<EquippedLoadout>)[s.slot];
      if (typeof pid === 'string' && getPartById(pid)) {
        equipped[s.slot] = pid;
      }
    }
  }

  const inventory: Record<string, number> = { ...def.inventory };
  if (r.inventory && typeof r.inventory === 'object') {
    for (const [k, v] of Object.entries(r.inventory)) {
      if (getPartById(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        inventory[k] = Math.min(99, Math.floor(v));
      }
    }
  }

  for (const s of PART_SLOTS) {
    const pid = equipped[s.slot];
    const used = countEquippedOccurrences(equipped, pid);
    if ((inventory[pid] ?? 0) < used) {
      inventory[pid] = used;
    }
  }

  const relationships: Record<string, number> = {};
  if (r.relationships && typeof r.relationships === 'object') {
    for (const [key, value] of Object.entries(r.relationships)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        relationships[key] = Math.max(0, Math.min(100, Math.floor(value)));
      }
    }
  }

  const talkFlags = Array.isArray(r.talkFlags)
    ? Array.from(
        new Set(r.talkFlags.filter((f): f is string => typeof f === 'string' && f.length > 0)),
      )
    : [];

  const appliedTalkScenes = Array.isArray(r.appliedTalkScenes)
    ? Array.from(
        new Set(r.appliedTalkScenes.filter((s): s is string => typeof s === 'string' && s.length > 0)),
      )
    : [];

  return {
    schemaVersion: 1,
    credits: Number.isFinite(r.credits) ? Math.max(0, Math.floor(r.credits!)) : def.credits,
    wins: Number.isFinite(r.wins) ? Math.max(0, Math.floor(r.wins!)) : 0,
    losses: Number.isFinite(r.losses) ? Math.max(0, Math.floor(r.losses!)) : 0,
    unlockedChapter,
    selectedChapter,
    clearedChapters,
    championCleared: Boolean(r.championCleared) || clearedChapters.includes(ESPORTS_CHAPTERS.length),
    equipped,
    inventory,
    pilot: sanitizePilotProfile(r.pilot),
    lastReport: r.lastReport ?? null,
    relationships,
    talkFlags,
    appliedTalkScenes,
  };
}

export async function loadEsportsSave(): Promise<EsportsSave> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const res = await Promise.race([
        storage.get<EsportsSave>(ESPORTS_SAVE_KEY, createDefaultEsportsSave()),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (res) return sanitizeEsportsSave(res);
    } catch {
      // Fall through to localStorage
    }
  }
  try {
    const raw = window.localStorage?.getItem(ESPORTS_SAVE_KEY);
    if (raw) return sanitizeEsportsSave(JSON.parse(raw));
  } catch {
    const mem = esportsMemFallback.get(ESPORTS_SAVE_KEY);
    if (mem) return sanitizeEsportsSave(mem);
  }
  return createDefaultEsportsSave();
}

export async function persistEsportsSave(save: EsportsSave): Promise<void> {
  const clean = sanitizeEsportsSave(save);
  esportsMemFallback.set(ESPORTS_SAVE_KEY, clean);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(ESPORTS_SAVE_KEY, clean);
      return;
    } catch {
      // Fall through
    }
  }
  try {
    window.localStorage?.setItem(ESPORTS_SAVE_KEY, JSON.stringify(clean));
  } catch {
    // Kept in memory fallback
  }
}

export function getEsportsOwnedCount(save: EsportsSave, partId: string): number {
  return save.inventory[partId] ?? 0;
}

export function getEsportsSellableCount(save: EsportsSave, partId: string): number {
  const owned = getEsportsOwnedCount(save, partId);
  const used = countEquippedOccurrences(save.equipped, partId);
  return Math.max(0, owned - used);
}

export function buyEsportsPart(save: EsportsSave, part: PartDefinition): boolean {
  if (part.buyPrice <= 0 || save.credits < part.buyPrice) return false;
  save.credits -= part.buyPrice;
  save.inventory[part.id] = getEsportsOwnedCount(save, part.id) + 1;
  debugLog('UI', `[Eスポーツ] パーツ購入: ${part.name} (-${part.buyPrice}CR / 残高:${save.credits}CR)`);
  return true;
}

export function sellEsportsPart(save: EsportsSave, part: PartDefinition): boolean {
  if (getEsportsSellableCount(save, part.id) <= 0) return false;
  save.inventory[part.id] = getEsportsOwnedCount(save, part.id) - 1;
  if (save.inventory[part.id] <= 0) {
    delete save.inventory[part.id];
  }
  save.credits += part.sellPrice;
  debugLog('UI', `[Eスポーツ] パーツ売却: ${part.name} (+${part.sellPrice}CR / 残高:${save.credits}CR)`);
  return true;
}

export function equipEsportsPart(save: EsportsSave, slot: PartSlot, partId: string): boolean {
  const owned = getEsportsOwnedCount(save, partId);
  if (owned <= 0) return false;
  if ((slot === 'weaponR' || slot === 'weaponL') && owned === 1) {
    const other: PartSlot = slot === 'weaponR' ? 'weaponL' : 'weaponR';
    if (save.equipped[other] === partId) {
      save.equipped[other] = save.equipped[slot];
    }
  }
  save.equipped[slot] = partId;
  return true;
}

export function applyEsportsMatchOutcome(
  save: EsportsSave,
  chapterNum: number,
  won: boolean,
  leadTorsoPct: number
): EsportsLastMatchReport {
  const ch = getEsportsChapter(chapterNum);
  const alreadyCleared = save.clearedChapters.includes(ch.chapterNum);
  const firstClear = won && !alreadyCleared;
  const becameChampion = won && ch.chapterNum === ESPORTS_CHAPTERS.length;

  let prizeCredits = 0;
  if (won) {
    save.wins += 1;
    if (!alreadyCleared) {
      save.clearedChapters.push(ch.chapterNum);
      save.clearedChapters.sort((a, b) => a - b);
    }
    prizeCredits = firstClear ? ch.prizeCredits + ch.firstClearBonus : Math.round(ch.prizeCredits * 0.65);
    save.credits += prizeCredits;

    if (ch.chapterNum < ESPORTS_CHAPTERS.length && save.unlockedChapter <= ch.chapterNum) {
      save.unlockedChapter = ch.chapterNum + 1;
    }
    if (firstClear && ch.chapterNum < ESPORTS_CHAPTERS.length) {
      save.selectedChapter = ch.chapterNum + 1;
    }
    if (becameChampion) {
      save.championCleared = true;
    }
  } else {
    save.losses += 1;
    // Fight money allowance so player can always upgrade and retry
    prizeCredits = Math.max(250, Math.round(ch.prizeCredits * 0.25));
    save.credits += prizeCredits;
  }

  const xpResult = awardMissionXp(save.pilot, {
    cleared: won,
    kills: won ? 1 : 0,
    eliteKills: won && ch.chapterNum >= 3 ? 1 : 0,
    aceKills: won && ch.chapterNum >= 5 ? 1 : 0,
    targetsDestroyed: 0,
    intelCount: 0,
    chapterNum: ch.chapterNum,
    leadTorsoPct,
  });

  const report: EsportsLastMatchReport = {
    chapterNum: ch.chapterNum,
    roundTitle: ch.roundTitle,
    opponentName: ch.opponent.name,
    opponentMechName: ch.opponent.mechName,
    won,
    firstClear,
    becameChampion,
    prizeCredits,
    xpResult,
  };
  save.lastReport = report;
  return report;
}

export class EsportsBattlePlugin implements BattleModePlugin {
  public readonly modeId = 'esports' as const;
  public readonly modeName: string;
  public readonly leadCallsign = 'STRIKER-07';
  public readonly missionClearRadioText = '試合決着！ [E/Space/クリック長押し]で勝利インタビュー＆賞金精算へ進みます！';
  public readonly disableStoryPursuit = true;
  public readonly disableWingman = true;

  private chapter: EsportsChapterSpec;
  private opponentDefeated = false;
  private openCommentFired = false;
  private midCommentFired = false;
  private cutinTriggered = false;

  constructor(chapter: EsportsChapterSpec) {
    this.chapter = chapter;
    this.modeName = `J-MGP ${chapter.roundShort} vs ${chapter.opponent.name}`;
  }

  public onMissionStart(ctx: BattlePluginContext): void {
    ensureEsportsPortraitsRegistered();
    this.opponentDefeated = false;
    this.openCommentFired = false;
    this.midCommentFired = false;
    this.cutinTriggered = false;
    ctx.setBackupWalkerCount(0);

    const opp = this.chapter.opponent;
    const px = 0;
    const pz = 52;
    const ox = 0;
    const oz = -52;

    ctx.spawnEnemy(ox, oz, px, pz, 'bruiser', true, undefined, {
      hpMult: opp.hpMult,
      damageMult: opp.damageMult,
      pilotLevel: opp.pilotLevel,
      pilotGender: opp.gender,
      customLabel: `[${opp.teamName}] ${opp.name}`,
      suppressVariantDialogue: true,
      customLoadout: opp.loadout,
      armorTint: opp.armorTint,
      accentTint: opp.accentTint,
      visorColor: opp.visorColor,
      scaleMult: this.chapter.chapterNum >= 6 ? 1.1 : this.chapter.chapterNum >= 5 ? 1.05 : 1.0,
      isArenaBoss: true,
      arenaPersonaId: opp.personaId,
      arenaRank: opp.arenaRank,
    });

    ctx.playCustomBgm?.(this.chapter.bgmUrl, `♪ ${this.chapter.bgmTitle} (${this.chapter.roundShort})`);

    if (!this.cutinTriggered) {
      this.cutinTriggered = true;
      const introPayload = {
        code: `J-MGP 第${this.chapter.chapterNum}章 // ${this.chapter.roundShort}`,
        title: `${opp.teamName} // ${opp.callsign}`,
        callsign: opp.name,
        mechName: opp.mechName,
        mechClass: `${opp.mechClass} ／ ${this.chapter.venueName}`,
        entryLine: opp.introLine,
        accentColor: opp.accentColor,
        portraitId: opp.portraitId,
        gender: opp.gender,
      };
      if (ctx.startArenaIntro) {
        ctx.startArenaIntro(introPayload);
      } else {
        ctx.triggerBossCutin?.(introPayload);
      }
    }
  }

  public onStep(ctx: BattlePluginContext, _dt: number): void {
    if (this.opponentDefeated) return;

    if (!this.openCommentFired && ctx.elapsedSec >= 4.5) {
      this.openCommentFired = true;
      ctx.emitRadioLine?.(
        'esports_hibiki',
        `【実況】響ケンジ: ${this.chapter.mcOpenLine}`,
        this.chapter.mcOpenLine
      );
    }

    if (!this.midCommentFired) {
      const opp = ctx.getEnemies().find((e) => e.alive);
      if (opp && opp.maxHp > 0 && opp.hp / opp.maxHp <= 0.55) {
        this.midCommentFired = true;
        ctx.emitRadioLine?.(
          this.chapter.opponent.portraitId,
          `${this.chapter.opponent.name}: ${this.chapter.opponent.midBattleLine}`,
          this.chapter.opponent.midBattleLine
        );
        ctx.setPhaseBanner(`【実況】${this.chapter.mcMidLine}`, 4.5, 'phase');
      }
    }
  }

  public onEnemyKilled(ctx: BattlePluginContext): void {
    if (this.opponentDefeated) return;
    this.opponentDefeated = true;
    ctx.emitRadioLine?.(
      'esports_hibiki',
      `【実況】響ケンジ: ${this.chapter.mcWinLine}`,
      this.chapter.mcWinLine
    );
    ctx.setPhaseBanner(
      `VICTORY // ${this.chapter.roundShort} 勝利！ (${this.chapter.opponent.name} 撃破)`,
      5.0,
      'clear'
    );
  }

  public evaluateObjectives(ctx: BattlePluginContext): BattleObjectiveEvaluation {
    const aliveCount = ctx.getEnemies().filter((e) => e.alive).length;
    const won = this.opponentDefeated || (ctx.elapsedSec > 1.0 && aliveCount === 0);
    const opp = this.chapter.opponent;
    const items: ObjectiveCheckItem[] = [
      {
        label: `${this.chapter.roundShort}：${opp.name}（${opp.mechName}）を撃破`,
        done: won,
        progressText: won ? '勝利！' : '試合中',
      },
    ];
    return {
      allMet: won,
      summary: won
        ? `試合勝利！ ${this.chapter.roundShort}を制しました！`
        : `J-MGP公式戦: ${opp.name}（${opp.mechName}）を撃破せよ`,
      missionTypeLabel: `J-MGP ${this.chapter.roundShort}`,
      items,
      metricLabel: '対戦カード',
      metricValue: `vs ${opp.name}`,
    };
  }

  public onDebugCompleteObjective(ctx: BattlePluginContext): void {
    this.opponentDefeated = true;
    ctx.setPhaseBanner(`VICTORY // ${this.chapter.roundShort} CLEAR`, 3.0, 'clear');
  }

  public onMissionEnd(ctx: BattlePluginContext, cleared: boolean): Record<string, unknown> {
    ctx.stopCustomBgm?.();
    return {
      chapterNum: this.chapter.chapterNum,
      won: cleared,
    };
  }

  public cleanup(ctx: BattlePluginContext): void {
    ctx.stopCustomBgm?.();
  }
}

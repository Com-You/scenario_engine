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
import { ensureEsportsPortraitsRegistered, EsportsDialogueLine } from './esports.js';
import { debugLog } from './debug_logger.js';

const ESPORTS_WORLD_SAVE_KEY = 'iron_scrap_esports_world_save_v1';
const esportsWorldMemFallback = new Map<string, unknown>();

let esportsWorldPortraitsRegistered = false;

export function ensureEsportsWorldPortraitsRegistered(): void {
  ensureEsportsPortraitsRegistered();
  if (esportsWorldPortraitsRegistered) return;
  esportsWorldPortraitsRegistered = true;

  registerPortraits([
    {
      id: 'esports_world_ren',
      name: 'レン・カガミ',
      callsign: 'ARCLIGHT-01',
      accentColor: '#4cf5ff',
      frameClass: 'portrait-cyan',
      bgTop: '#0d2638',
      bgBot: '#05121d',
      badgeText: 'JPN-REP',
      svgInner: `
        <path d="M12 92 L20 65 L35 59 H61 L76 65 L84 92 Z" fill="#132e44" stroke="#ffd24c" stroke-width="1.5"/>
        <path d="M35 59 L48 76 L61 59" fill="#0a1c2b" stroke="#4cf5ff" stroke-width="1.2"/>
        <rect x="42" y="51" width="12" height="10" fill="#dcc4b0"/>
        <path d="M33 34 C33 21 63 21 63 34 L61 48 C59 55 54 58 48 58 C42 58 37 55 35 48 Z" fill="#ecd4c0" stroke="#223648" stroke-width="1.1"/>
        <path d="M28 36 C28 17 44 12 54 14 C65 16 69 24 67 36 L60 26 L52 30 L46 23 L38 29 L32 26 Z" fill="#182233" stroke="#4cf5ff" stroke-width="0.9"/>
        <path d="M36 37 L45 38.5 M51 38.5 L60 37" stroke="#182233" stroke-width="2" stroke-linecap="round"/>
        <circle cx="41.5" cy="40.5" r="1.5" fill="#2cc8ff"/>
        <circle cx="54.5" cy="40.5" r="1.5" fill="#2cc8ff"/>
        <path d="M43 50 Q48 52 53 50" fill="none" stroke="#6d4839" stroke-width="1.4"/>
        <rect x="27" y="34" width="5" height="13" rx="2" fill="#182d3f" stroke="#ffd24c" stroke-width="1.2"/>
        <path d="M30 45 Q35 54 45 53" fill="none" stroke="#ffd24c" stroke-width="1.3"/>
      `,
    },
    {
      id: 'esports_world_lin',
      name: 'リン・フェイ',
      callsign: 'LOTUS-09',
      accentColor: '#52ffb8',
      frameClass: 'portrait-green',
      bgTop: '#0d2e26',
      bgBot: '#061612',
      badgeText: 'APAC-01',
      svgInner: `
        <path d="M12 92 L20 66 L35 60 H61 L76 66 L84 92 Z" fill="#133d32" stroke="#52ffb8" stroke-width="1.4"/>
        <path d="M29 34 C29 16 67 16 67 34 L67 56 L59 53 L59 31 H37 L37 53 L29 56 Z" fill="#152424" stroke="#52ffb8" stroke-width="0.9"/>
        <path d="M35 34 C35 23 61 23 61 34 L60 47 C58 54 53 57 48 57 C43 57 38 54 36 47 Z" fill="#f1d9c6"/>
        <path d="M36 37.5 L45 38.5 M51 38.5 L60 37.5" stroke="#182c26" stroke-width="1.8"/>
        <circle cx="41.5" cy="40.8" r="1.5" fill="#12d68a"/>
        <circle cx="54.5" cy="40.8" r="1.5" fill="#12d68a"/>
        <path d="M43.5 50 Q48 52 52.5 50" fill="none" stroke="#6c453e" stroke-width="1.3"/>
      `,
    },
    {
      id: 'esports_world_klaus',
      name: 'クラウス・フォン・シュタール',
      callsign: 'IRON-V',
      accentColor: '#ffb84d',
      frameClass: 'portrait-amber',
      bgTop: '#2e2212',
      bgBot: '#150f06',
      badgeText: 'EURO-KING',
      svgInner: `
        <path d="M8 92 L16 62 L32 56 H64 L80 62 L88 92 Z" fill="#3a2f22" stroke="#ffb84d" stroke-width="1.5"/>
        <path d="M31 32 C31 19 65 19 65 32 L64 50 C62 58 55 61 48 61 C41 61 34 58 32 50 Z" fill="#e2c2a8"/>
        <path d="M30 31 C31 16 65 16 66 31 L59 24 L48 26 L37 24 Z" fill="#b89b6a" stroke="#ffb84d" stroke-width="0.9"/>
        <path d="M35 36 L45 38 M51 38 L61 36" stroke="#362814" stroke-width="2.2"/>
        <circle cx="41" cy="41" r="1.6" fill="#3b5e85"/>
        <circle cx="55" cy="41" r="1.6" fill="#3b5e85"/>
        <path d="M41 51 H55" stroke="#5a3c28" stroke-width="1.6"/>
      `,
    },
    {
      id: 'esports_world_jax',
      name: 'ジャックス・ヴァンス',
      callsign: 'MACH-7',
      accentColor: '#ff6e4a',
      frameClass: 'portrait-red',
      bgTop: '#331810',
      bgBot: '#170a06',
      badgeText: 'NA-ACE',
      svgInner: `
        <path d="M12 92 L20 65 L35 60 H61 L76 65 L84 92 Z" fill="#3e1f16" stroke="#ff6e4a" stroke-width="1.4"/>
        <path d="M33 34 C33 21 63 21 63 34 L61 49 C59 55 54 58 48 58 C42 58 37 55 35 49 Z" fill="#d9b091"/>
        <path d="M29 33 C30 16 66 16 67 33 L58 24 L48 27 L38 23 Z" fill="#2a1912" stroke="#ff6e4a" stroke-width="0.9"/>
        <rect x="35" y="36" width="26" height="6.5" rx="2" fill="rgba(255,110,74,0.4)" stroke="#ff6e4a" stroke-width="1.3"/>
        <path d="M42 50 Q48 53 54 49" fill="none" stroke="#4d281a" stroke-width="1.5"/>
      `,
    },
    {
      id: 'esports_world_mateo',
      name: 'マテオ・シルヴァ',
      callsign: 'JAGUAR-X',
      accentColor: '#a6ff4d',
      frameClass: 'portrait-green',
      bgTop: '#1d2e10',
      bgBot: '#0c1506',
      badgeText: 'SA-GUERRILLA',
      svgInner: `
        <path d="M12 92 L20 65 L35 60 H61 L76 65 L84 92 Z" fill="#273a18" stroke="#a6ff4d" stroke-width="1.4"/>
        <path d="M33 34 C33 21 63 21 63 34 L61 49 C59 55 54 58 48 58 C42 58 37 55 35 49 Z" fill="#c79772"/>
        <path d="M28 35 C29 17 45 13 55 15 C65 17 69 26 67 36 L58 27 L47 30 L37 25 Z" fill="#1e1c14" stroke="#a6ff4d" stroke-width="0.9"/>
        <path d="M36 37 L45 39 M51 39 L60 37" stroke="#1c1a10" stroke-width="2.1"/>
        <circle cx="41.5" cy="41" r="1.5" fill="#9cff2e"/>
        <circle cx="54.5" cy="41" r="1.5" fill="#9cff2e"/>
        <path d="M42 50 Q48 48.5 54 51" fill="none" stroke="#452b1a" stroke-width="1.4"/>
      `,
    },
    {
      id: 'esports_world_elena',
      name: 'エレナ・ヴァルキリア',
      callsign: 'VALKYRIE-0',
      accentColor: '#d9a6ff',
      frameClass: 'portrait-violet',
      bgTop: '#26183b',
      bgBot: '#10081c',
      badgeText: 'INVITED-0',
      svgInner: `
        <path d="M12 92 L20 65 L35 60 H61 L76 65 L84 92 Z" fill="#2c1d45" stroke="#d9a6ff" stroke-width="1.5"/>
        <path d="M28 33 C28 15 68 15 68 33 L69 57 L59 53 L59 31 H37 L37 53 L27 57 Z" fill="#e4dff2" stroke="#d9a6ff" stroke-width="1"/>
        <path d="M35 34 C35 23 61 23 61 34 L60 47 C58 54 53 57 48 57 C43 57 38 54 36 47 Z" fill="#f3e6e1"/>
        <path d="M36 37.5 H46 M50 37.5 H60" stroke="#311f4d" stroke-width="1.8"/>
        <circle cx="41.5" cy="41" r="1.5" fill="#b46eff"/>
        <circle cx="54.5" cy="41" r="1.5" fill="#b46eff"/>
        <path d="M44 50 H52" stroke="#6b4a62" stroke-width="1.3"/>
      `,
    },
    {
      id: 'esports_world_victor',
      name: 'ヴィクター・クロノス',
      callsign: 'APEX-00',
      accentColor: '#ffd24c',
      frameClass: 'portrait-amber',
      bgTop: '#33220a',
      bgBot: '#140c02',
      badgeText: 'WORLD-KING',
      svgInner: `
        <path d="M10 92 L18 62 L34 56 H62 L78 62 L86 92 Z" fill="#241c12" stroke="#ffd24c" stroke-width="1.8"/>
        <path d="M34 56 L48 74 L62 56" fill="#3d280b" stroke="#ffd24c" stroke-width="1.3"/>
        <path d="M33 33 C33 20 63 20 63 33 L62 49 C60 56 54 59 48 59 C42 59 36 56 34 49 Z" fill="#e5cbb8"/>
        <path d="M29 33 C30 15 47 12 55 14 C65 16 68 24 66 34 L58 25 L49 28 L40 23 L33 28 Z" fill="#e8e1d5" stroke="#ffd24c" stroke-width="1"/>
        <path d="M36 37 L45 39 M51 39 L60 37" stroke="#2b1e0e" stroke-width="2.2"/>
        <circle cx="41.5" cy="41" r="1.6" fill="#ffae1a"/>
        <circle cx="54.5" cy="41" r="1.6" fill="#ffae1a"/>
        <path d="M42 50 Q48 49 54 50.5" fill="none" stroke="#4f3422" stroke-width="1.5"/>
      `,
    },
  ]);
}

export interface EsportsWorldChapterSpec {
  chapterNum: number;
  id: string;
  roundShort: string;
  roundTitle: string;
  regionLabel: string;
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

export const ESPORTS_WORLD_CHAPTERS: EsportsWorldChapterSpec[] = [
  {
    chapterNum: 1,
    id: 'w_ch1_apac',
    roundShort: '開幕戦・APAC',
    roundTitle: '第1章：アジア・パシフィック代表戦（グループ開幕戦）',
    regionLabel: 'ASIA-PACIFIC DIVISION',
    venueName: 'シンガポール・ベイフロント特設アリーナ',
    mapId: 'highway',
    difficultyLabel: '★★☆ 世界開幕戦',
    prizeCredits: 1800,
    firstClearBonus: 900,
    bgmUrl: 'assets/audio/bgm_arena_tier_d.mp3',
    bgmTitle: 'PACIFIC NEON IGNITION',
    opponent: {
      name: 'リン・フェイ',
      callsign: 'LOTUS-09',
      teamName: 'ネオン・ロータス',
      title: 'APACリーグ最速の電脳戦術家',
      portraitId: 'esports_world_lin',
      gender: 'female',
      mechName: 'NL-07 ジェイド・ファルコン',
      mechClass: '高速電子戦フレーム',
      tacticsNote: 'パルスライフルとEMPキャノンで電子妨害を絡めながら高速周回してくる。遮蔽で射線を切りつつ高火力で押し切れ。',
      loadout: {
        weaponR: 'wpn_pulse_rifle',
        weaponL: 'wpn_laser',
        shoulder: 'shd_emp_cannon',
        pack: 'pack_thruster',
        head: 'head_jammer',
        torso: 'torso_striker_lite',
        arms: 'arm_stabilizer',
        legs: 'leg_hover_skimmer',
      },
      armorTint: 0x1a785c,
      accentTint: 0x52ffb8,
      visorColor: 0x38ffaa,
      accentColor: '#52ffb8',
      arenaRank: 45,
      personaId: 'cunning_tactical',
      pilotLevel: 5,
      hpMult: 1.0,
      damageMult: 0.94,
      introLine: 'ようこそ世界大会へ、日本代表チーム・アークライト。APACのスピードにどこまで食らいつけるか見せてもらうわ！',
      midBattleLine: 'なるほど、日本王者の実力は本物ね……電子戦のギアを一段上げるわよ！',
      defeatLine: '見事な読み合いだったわ、レン・カガミ。世界大会の台風の目は、間違いなくあなたたちね。',
    },
    mcOpenLine: '世界中の視聴者200万人が見守るW-MGP開幕戦！ 日本代表チーム・アークライトのレン・カガミが、APAC王者リン・フェイに挑みます！',
    mcMidLine: 'おおっと！ レン・カガミ選手、EMP妨害を華麗にかわしてカウンターを叩き込んだ！ 世界デビュー戦とは思えない落ち着きだ！',
    mcWinLine: '決まったーーッ！！ 日本代表チーム・アークライト、堂々の世界大会初勝利！ グループステージ突破へ最高のスタートです！',
    coachTip: 'リン・フェイはEMPとホバー機動でこちらのリズムを崩してくるわ。焦らず中距離で確実に当てていけば主導権を握れるわよ！',
    preMatchDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 58,
        text: '全世界の機甲Eスポーツファンの皆さん、ついに開幕です！ 世界最高峰の祭典「W-MGP ワールドグランプリ」！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 62,
        text: 'レン、いよいよ世界の舞台よ。日本代表「チーム・アークライト」の初戦相手は、アジア・パシフィック代表「ネオン・ロータス」のリン・フェイ！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 70,
        text: '日本の看板と、チームのみんなの想いを背負ってここに来た。ストラトス・アーク、世界基準の調整は完璧だ。',
      },
      {
        speaker: 'esports_world_lin',
        roleTag: 'APAC代表',
        hypePct: 76,
        text: '日本リーグの映像はすべて解析済みよ、レン・カガミ。でも世界大会のテンポは次元が違う――まずは私が洗礼を浴びせてあげる！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 82,
        text: 'そのスピード、真っ向から超えてみせる。――チーム・アークライト、世界開幕戦へ出撃する！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 92,
        text: '見事な白星発進！！ 日本代表チーム・アークライト、APACの強豪ネオン・ロータスを撃破しました！！',
      },
      {
        speaker: 'esports_world_lin',
        roleTag: 'APAC代表',
        hypePct: 84,
        text: 'ふふ、完敗ね。あなたの判断力と機体制御、世界でも十分通用するわ。欧州の重装王者にもその勢いでぶつかっていきなさい！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 88,
        text: 'やったわねレン！ 世界大会の賞金は桁違いよ。次は欧州の重装甲チームが相手だから、ショップで対重装甲の武装を整えましょう！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 40,
        text: 'さすがに世界レベルね……でも賞金手当は入っているわ。格納庫とショップで武装と脚部を見直して、もう一度リベンジしましょう！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 52,
        text: 'リン・フェイの電子戦の癖は掴んだ。機体を組み直して、次は必ず初戦を獲る！',
      },
    ],
  },
  {
    chapterNum: 2,
    id: 'w_ch2_europe',
    roundShort: '準々決勝・欧州',
    roundTitle: '第2章：欧州重装機甲リーグ王者戦（準々決勝）',
    regionLabel: 'EUROPEAN HEAVY DIVISION',
    venueName: 'フランクフルト・鉄鋼ドーム・コロシアム',
    mapId: 'rustbelt',
    difficultyLabel: '★★★ 強豪',
    prizeCredits: 2500,
    firstClearBonus: 1200,
    bgmUrl: 'assets/audio/bgm_arena_tier_c.mp3',
    bgmTitle: 'IRON CITADEL MARCH',
    opponent: {
      name: 'クラウス・フォン・シュタール',
      callsign: 'IRON-V',
      teamName: 'アイアン・バスティオン',
      title: '欧州重装機甲リーグ不動の王者',
      portraitId: 'esports_world_klaus',
      gender: 'male',
      mechName: 'IB-11 ケーニヒ・ツヴァイ',
      mechClass: '超重装砲撃要塞機',
      tacticsNote: 'シージ榴弾砲とロータリー機関砲、クラスター弾幕で戦場を制圧する鉄壁の重戦車型。正面の撃ち合いを避け、高機動で側面と背面を突け。',
      loadout: {
        weaponR: 'wpn_siege_howitzer',
        weaponL: 'wpn_rotary_autocannon',
        shoulder: 'shd_cluster',
        pack: 'pack_mortar_barrage',
        head: 'head_cyclops_heavy',
        torso: 'torso_juggernaut',
        arms: 'arm_shield_gauntlet',
        legs: 'leg_fortress_tread',
      },
      armorTint: 0x5c5346,
      accentTint: 0xffb84d,
      visorColor: 0xffaa33,
      accentColor: '#ffb84d',
      arenaRank: 32,
      personaId: 'heavy_suppressor',
      pilotLevel: 7,
      hpMult: 1.08,
      damageMult: 0.98,
      introLine: 'フランクフルトの鉄鋼ドームへようこそ。我がアイアン・バスティオンの重装甲を貫けるか、試させてもらおう。',
      midBattleLine: 'ほう……この装甲をここまで削るとはな。敬意を表して全砲門を開放しよう！',
      defeatLine: '見事だ、レン・カガミ。重厚な盾をも打ち砕くその刃、まさに世界王者の器だ。',
    },
    mcOpenLine: '準々決勝の舞台は欧州・フランクフルト！ 鉄壁の要塞「ケーニヒ・ツヴァイ」を駆る欧州王者クラウスが立ちはだかります！',
    mcMidLine: '凄まじい重砲撃の嵐！ しかしレン選手、障害物を盾に巧みに距離を詰め、重装甲の死角を撃ち抜いている！！',
    mcWinLine: '鉄壁陥落ーーッ！！ 日本代表チーム・アークライト、欧州重装王者を撃破し堂々のワールドベスト4進出です！！',
    coachTip: 'クラウスは砲撃戦の王様よ。正面に留まると一瞬で削られるから、横ブーストと空中移動で側面を取り続けて！',
    preMatchDialogue: [
      {
        speaker: 'esports_reiko',
        roleTag: '世界大会解説',
        hypePct: 65,
        text: '準々決勝の相手は欧州リーグ3連覇の「アイアン・バスティオン」。クラウス選手の防御力と制圧火力は今大会トップクラスです。',
      },
      {
        speaker: 'esports_world_klaus',
        roleTag: '欧州王者',
        hypePct: 70,
        text: '軽快な機動は美しい。だが戦場の覇権を決めるのは圧倒的な装甲と火力だ。日本代表よ、我らが欧州機甲の重みを受け止めてみよ。',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 74,
        text: '重装甲相手には高貫通武器かエネルギー兵装が効果的よ。正面の弾幕をかわし切れば必ず勝機があるわ！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 82,
        text: 'どんなに分厚い壁でも、必ず突破口はある。――ストラトス・アーク、欧州の要塞を貫く！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 95,
        text: 'やったあああっ！！ 欧州の鉄壁ケーニヒ・ツヴァイがついに沈黙！ チーム・アークライト、ベスト4進出です！！',
      },
      {
        speaker: 'esports_world_klaus',
        roleTag: '欧州王者',
        hypePct: 88,
        text: '素晴らしい戦術眼だった。我が盾を破った者として、次の北米高速エースにも必ず打ち勝ってくれ。健闘を祈る。',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 90,
        text: 'ベスト4よ、レン！ 次は北米リーグ最速のスター選手・ジャックスが相手。機動力と反応速度をさらに研ぎ澄ませましょう！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 42,
        text: 'クラウスの砲撃火力は凄まじいわね……。高貫通のレールガンやレーザー系、機動力の高い脚部を検討してみて！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 54,
        text: '砲撃のインターバルは見切った。装備を見直して、次こそ鉄壁を打ち崩す！',
      },
    ],
  },
  {
    chapterNum: 3,
    id: 'w_ch3_north_america',
    roundShort: '準決勝・北米',
    roundTitle: '第3章：北米高速機動エース戦（準決勝）',
    regionLabel: 'NORTH AMERICA PRO CIRCUIT',
    venueName: 'ラスベガス・ネオン・スカイアリーナ',
    mapId: 'outpost',
    difficultyLabel: '★★★☆ 激戦',
    prizeCredits: 3400,
    firstClearBonus: 1600,
    bgmUrl: 'assets/audio/bgm_arena_tier_b.mp3',
    bgmTitle: 'SUPERSONIC VEGAS OVERDRIVE',
    opponent: {
      name: 'ジャックス・ヴァンス',
      callsign: 'MACH-7',
      teamName: 'ヴァルチャー・エアロ',
      title: '北米最速の空中アクロバット・エース',
      portraitId: 'esports_world_jax',
      gender: 'male',
      mechName: 'VA-08 マッハ・ホーク',
      mechClass: '超高速VTOL空中強襲機',
      tacticsNote: 'VTOLウイングと逆関節脚部で立体的に飛び回り、デュアルSMGとスキャッターレーザーを浴びせてくる。着地際とブースト切れを狙い撃て。',
      loadout: {
        weaponR: 'wpn_dual_smg_heavy',
        weaponL: 'wpn_scatter_laser',
        shoulder: 'shd_gatling_pod',
        pack: 'pack_vtol_wing',
        head: 'head_visor_wide',
        torso: 'torso_turbine',
        arms: 'arm_servo_striker',
        legs: 'leg_reverse_joint',
      },
      armorTint: 0x993224,
      accentTint: 0xff825c,
      visorColor: 0xff5238,
      accentColor: '#ff6e4a',
      arenaRank: 24,
      personaId: 'aerial_ace',
      pilotLevel: 9,
      hpMult: 1.1,
      damageMult: 1.02,
      introLine: 'よう、日本チャンピオン！ ラスベガスの夜は派手に行こうぜ。俺の空中ショーについてこられるか！？',
      midBattleLine: 'ハハッ、最高だぜレン！ 俺のマッハ・ホークにここまで食らいつく奴は久々だ！',
      defeatLine: 'くそっ、撃ち落とされたか……！ だが最高にエキサイティングな試合だったぜ、ブラザー！',
    },
    mcOpenLine: '熱狂のラスベガス・スカイアリーナ！ 北米人気No.1の高速エース・ジャックス・ヴァンス対、日本代表レン・カガミの準決勝です！',
    mcMidLine: '空と地上が目まぐるしく入れ替わる超高速ドッグファイト！ 全世界の配信コメントが爆発しています！！',
    mcWinLine: '撃墜ーーッ！！ 音速のジャックス・ヴァンスを制したのはレン・カガミ！ 日本代表、怒涛の3連勝だーーッ！！',
    coachTip: 'ジャックスは空中機動で翻弄してくるわ。射程の長い連射兵器かロックオンミサイルで空中戦を制するのが有効よ！',
    preMatchDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 74,
        text: '世界大会準決勝！ 5万人の大歓声が揺らすラスベガスで、北米最速のスター選手・ジャックスが日本代表を迎え撃ちます！',
      },
      {
        speaker: 'esports_world_jax',
        roleTag: '北米エース',
        hypePct: 78,
        text: 'ヘイ、レン・カガミ！ 欧州の重戦車を倒したって聞いたぜ？ だが俺は止まらない――一瞬でも目を離したら終わりだぜ！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 84,
        text: '速さなら日本リーグでも散々揉まれてきた。空中戦だろうと、真っ向から撃ち落とすだけだ。',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 86,
        text: '相手のブーストの切れ目を見逃さないで！ レンの照準精度なら必ず捉えられるわ！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 96,
        text: '凄まじい空中決戦を制したのはチーム・アークライト！！ 北米のスピードスターを見事撃破しました！！',
      },
      {
        speaker: 'esports_world_jax',
        roleTag: '北米エース',
        hypePct: 90,
        text: 'いやぁ、完全に一本取られたな！ お前の反射神経、マジで化け物だぜ。次の南米のトリックスターには気をつけなよ！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 92,
        text: 'よくやったわ、レン！ 次は決戦前哨・プレイオフ、南米最強のゲリラ戦術チーム「セルヴァ・ファントム」が相手よ！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 45,
        text: 'ジャックスの空中機動は厄介ね……。連射速度の高い武器や誘導ミサイル、高機動スラスターを装備して再戦しましょう！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 58,
        text: '滞空のタイミングは読めた。次は空中で確実に捉えてみせる！',
      },
    ],
  },
  {
    chapterNum: 4,
    id: 'w_ch4_south_america',
    roundShort: '決戦前哨・南米',
    roundTitle: '第4章：南米ゲリラ戦術チーム戦（決戦前哨プレイオフ）',
    regionLabel: 'SOUTH AMERICA GUERRILLA LEAGUE',
    venueName: 'アンデス高地・密林シミュレータ戦区',
    mapId: 'frostbase',
    difficultyLabel: '★★★★ 超上級',
    prizeCredits: 4400,
    firstClearBonus: 2000,
    bgmUrl: 'assets/audio/bgm_arena_tier_a.mp3',
    bgmTitle: 'PHANTOM JUNGLE AMBUSH',
    opponent: {
      name: 'マテオ・シルヴァ',
      callsign: 'JAGUAR-X',
      teamName: 'セルヴァ・ファントム',
      title: '南米最強のゲリラ戦術指揮官',
      portraitId: 'esports_world_mateo',
      gender: 'male',
      mechName: 'SF-05 エル・ハグアル',
      mechClass: '高機動奇襲・焼夷強襲機',
      tacticsNote: 'ステルス胴体とサーマイト焼夷弾、キネティックランスで死角から一気に急襲する変則ファイター。距離を取りつつ確実に捕捉し続けろ。',
      loadout: {
        weaponR: 'wpn_kinetic_lance',
        weaponL: 'wpn_thermite_launcher',
        shoulder: 'shd_twin_plasma',
        pack: 'pack_scatter_pod',
        head: 'head_targeter',
        torso: 'torso_stealth',
        arms: 'arm_blade_duelist',
        legs: 'leg_strider_aero',
      },
      armorTint: 0x354d22,
      accentTint: 0xa6ff4d,
      visorColor: 0xb8ff38,
      accentColor: '#a6ff4d',
      arenaRank: 16,
      personaId: 'infighter',
      pilotLevel: 11,
      hpMult: 1.12,
      damageMult: 1.05,
      introLine: '正攻法だけが戦いじゃない。ここは俺たちのジャングルだ――一瞬の油断で、その機体を焼き尽くしてやるよ。',
      midBattleLine: 'チッ、奇襲を見切るか……！ 面白い、獲物としては最高だぜ！',
      defeatLine: 'ハハ……俺の罠を全部踏み抜いて勝ちやがったか。大した男だぜ、レン・カガミ。',
    },
    mcOpenLine: 'ワールドファイナル進出を懸けた決戦前哨戦！ 変幻自在のゲリラ戦術を操る南米王者マテオ・シルヴァが登場です！',
    mcMidLine: '焼夷弾とランスの猛攻！ 視界を奪う変則戦術に対し、レン・カガミ選手が一歩も引かずにカウンターを返している！！',
    mcWinLine: '突破ーーッ！！ チーム・アークライト、南米最強のゲリラ戦術を完全攻略！ ついに世界頂上ブロックへ突入です！！',
    coachTip: 'マテオは近距離の奇襲と焼夷弾が危険よ。常にレーダーで位置を追い、踏み込みにカウンターを合わせて押し返して！',
    preMatchDialogue: [
      {
        speaker: 'esports_reiko',
        roleTag: '世界大会解説',
        hypePct: 80,
        text: 'ここからは世界トップ4による決勝リーグです。南米代表マテオ・シルヴァ選手は、相手を翻弄する奇襲と近接強襲で数々の強豪を沈めてきました。',
      },
      {
        speaker: 'esports_world_mateo',
        roleTag: '南米代表',
        hypePct: 84,
        text: '綺麗なスポーツマンシップはお上品なリーグに置いてきな。俺のエル・ハグアルが、お前の死角から牙を突き立ててやるよ。',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 88,
        text: '泥臭い戦場なら望むところだ。どんな奇襲だろうと、全部見切って正面から叩き伏せる！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 90,
        text: '相手にペースを握らせないで！ 冷静に距離をコントロールできれば必ず勝てるわ！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 97,
        text: '見事な完全勝利！！ 南米のジャガー・マテオを退け、日本代表チーム・アークライトがファイナル予選へ駒を進めました！！',
      },
      {
        speaker: 'esports_world_mateo',
        roleTag: '南米代表',
        hypePct: 90,
        text: '参ったな、俺の奇襲がまるで通用しねぇとは。次の「招待枠・無敗の機械化特務チーム」は化け物揃いだ。生き残って王座を獲れよ！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 92,
        text: '次がいよいよワールドファイナル予選……相手は公式戦無敗の謎の招待チーム「イージス・プロトコル」よ。万全の準備で挑みましょう！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 48,
        text: 'マテオの近接奇襲と焼夷火力が鋭いわね……。対爆・耐熱装甲と、中距離から押し返せる高火力武装を揃えてリベンジよ！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 60,
        text: 'あの奇襲の間合いは覚えた。次はジャガーの牙を折ってやる！',
      },
    ],
  },
  {
    chapterNum: 5,
    id: 'w_ch5_invited_specops',
    roundShort: '決勝予選・無敗招待枠',
    roundTitle: '第5章：招待枠・無敗の機械化特務チーム戦（ワールドファイナル予選）',
    regionLabel: 'SPECIAL INVITED DIVISION',
    venueName: 'ジュネーブ・オービタル・リアクターアリーナ',
    mapId: 'reactor',
    difficultyLabel: '★★★★☆ 極限',
    prizeCredits: 5800,
    firstClearBonus: 2600,
    bgmUrl: 'assets/audio/bgm_ace_phantom.mp3',
    bgmTitle: 'UNDEFEATED PROTOCOL',
    opponent: {
      name: 'エレナ・ヴァルキリア',
      callsign: 'VALKYRIE-0',
      teamName: 'イージス・プロトコル',
      title: '公式戦無敗・機械化特務エース',
      portraitId: 'esports_world_elena',
      gender: 'female',
      mechName: 'AP-X0 ヴァルキュリア・プライム',
      mechClass: '次世代自律ドローン連携機',
      tacticsNote: 'ツインレーザー、ビームランス、アサルトドローンによる隙のない多角攻撃を繰り出す無敗の強敵。特殊スキル[X]と連続回避で波状攻撃を凌ぎ切れ。',
      loadout: {
        weaponR: 'wpn_twin_laser',
        weaponL: 'wpn_plasma',
        shoulder: 'shd_beam_lance',
        pack: 'pack_assault_drone',
        head: 'head_valkyrie_crest',
        torso: 'torso_reactor',
        arms: 'arm_capacitor',
        legs: 'leg_kurogane_stride',
      },
      armorTint: 0xd0cce6,
      accentTint: 0xc28cff,
      visorColor: 0xd9a6ff,
      accentColor: '#d9a6ff',
      arenaRank: 6,
      personaId: 'cunning_tactical',
      pilotLevel: 13,
      hpMult: 1.16,
      damageMult: 1.08,
      introLine: '特別招待枠「イージス・プロトコル」、エレナ・ヴァルキリア。無敗の記録はここで更新される――あなたの限界を計測させて。',
      midBattleLine: '予測モデルを超過……！ 興味深いわ、レン・カガミ。全戦術ドローン、出力最大！',
      defeatLine: '私の無敗記録を破るなんて……見事よ、レン・カガミ。現世界王者ヴィクターと戦う資格があるのは、あなただけね。',
    },
    mcOpenLine: 'グランドファイナルへの最後の関門！ 国際連盟特別招待枠、公式戦無敗の「イージス・プロトコル」エレナ・ヴァルキリアが出撃します！',
    mcMidLine: 'レーザーとドローンが織りなす光の弾幕！ それを紙一重で潜り抜け、レン・カガミ選手が真っ向から斬り込んでいる！！',
    mcWinLine: '無敗神話崩壊ーーッ！！ レン・カガミ、機械化特務エース・エレナを撃破！ ついに世界一決定戦・グランドファイナル進出決定だーーッ！！',
    coachTip: 'エレナの多角ビーム攻撃は一撃が重いわ。対EN防御を固めて、ドローン展開時は遮蔽物と高機動ブーストでやり過ごして！',
    preMatchDialogue: [
      {
        speaker: 'esports_reiko',
        roleTag: '世界大会解説',
        hypePct: 86,
        text: 'ついにワールドファイナル予選。相手は最新鋭の機械化特務プロトタイプを駆り、これまで一敗もしていないエレナ・ヴァルキリア選手です。',
      },
      {
        speaker: 'esports_world_elena',
        roleTag: '無敗招待エース',
        hypePct: 90,
        text: '日本代表チーム・アークライト。あなたたちの勝率はシミュレーション上18.4%。それを覆せるというなら、今ここで証明してみせて。',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 94,
        text: '確率なんて関係ない。俺たちは数字を覆してここまで来た――無敗の壁ごと突破して、決勝の舞台へ行く！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 95,
        text: 'あと1勝でグランドファイナルよ！ レン、あなたのすべてを信じてるわ！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 99,
        text: '歴史が塗り替わったーーッ！！ 無敗のエレナ・ヴァルキリアがついに敗北！ 日本代表チーム・アークライト、堂々の世界決勝進出です！！',
      },
      {
        speaker: 'esports_world_elena',
        roleTag: '無敗招待エース',
        hypePct: 95,
        text: 'シミュレーションを完全に超えたわね……心地よい敗北よ。決勝の相手は絶対世界王者ヴィクター・クロノス。彼にもその奇跡を見せてあげて。',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 98,
        text: 'ありがとう、エレナ。次がいよいよ世界一決定戦――必ず勝って、世界の頂点に立つ！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 52,
        text: 'さすが無敗の特務チームね……でも確実に追い詰めていたわ！ ショップの最高位パーツとパイロットスキルを極限まで強化して再挑戦しましょう！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 64,
        text: 'ドローンとビームの周期は完全に読めた。機体を限界までチューンして、無敗神話を止める！',
      },
    ],
  },
  {
    chapterNum: 6,
    id: 'w_ch6_grand_final',
    roundShort: '世界一決定戦',
    roundTitle: '第6章：グランドファイナル・現世界王者戦（世界大会決勝）',
    regionLabel: 'WORLD CHAMPIONSHIP GRAND FINAL',
    venueName: 'ロンドン・ワールドグランドコロシアム',
    mapId: 'scrapyard',
    difficultyLabel: '★★★★★ 世界頂上決戦',
    prizeCredits: 8000,
    firstClearBonus: 4500,
    bgmUrl: 'assets/audio/bgm_arena_tier_s.mp3',
    bgmTitle: 'CROWN OF THE WORLD — GRAND FINAL',
    opponent: {
      name: 'ヴィクター・クロノス',
      callsign: 'APEX-00',
      teamName: 'クロノス・ワールドワイド',
      title: 'W-MGP 5連覇・現世界王者',
      portraitId: 'esports_world_victor',
      gender: 'male',
      mechName: 'CW-00 ソヴリン・クロノス',
      mechClass: '世界王者専用・全領域制圧機',
      tacticsNote: '重レールガン、レーザーブレード、スウォームハイヴ、リアクティブコアを完璧に操る現世界王者。持てる全ての技術・武装・スキル[X]を注ぎ込め！',
      loadout: {
        weaponR: 'wpn_heavy_railgun',
        weaponL: 'wpn_laser_blade',
        shoulder: 'shd_swarm_hive',
        pack: 'pack_reactive_core',
        head: 'head_radar_crown',
        torso: 'torso_gladiator',
        arms: 'arm_precision_rig',
        legs: 'leg_kurogane_stride',
      },
      armorTint: 0x26211a,
      accentTint: 0xffd24c,
      visorColor: 0xffae1a,
      accentColor: '#ffd24c',
      arenaRank: 1,
      personaId: 'cunning_tactical',
      pilotLevel: 15,
      hpMult: 1.22,
      damageMult: 1.12,
      introLine: 'よくぞこのロンドンの頂上まで登り詰めたな、レン・カガミ。5連覇の重みと世界王者の格――その身をもって体感するがいい！',
      midBattleLine: '素晴らしい……！ 私のソヴリン・クロノスがここまで本気を強いられるとはな！ 全リミッター解除、真の頂上決戦を始めよう！',
      defeatLine: '見事だ……レン・カガミ。私の時代を終わらせたのは、間違いなくお前とチーム・アークライトだ。新たな世界王者の誕生を祝福しよう！',
    },
    mcOpenLine: '全世界1,000万人が固唾を飲んで見守るグランドファイナル！ 5連覇の絶対世界王者ヴィクター・クロノス対、日本代表レン・カガミ！ 世界一決定戦、スタート！！',
    mcMidLine: '信じられない激闘だ！！ 絶対王者ソヴリン・クロノスの猛攻を紙一重で凌ぎ、レン・カガミ選手が真っ向から押し返している！！ コロシアム総立ちだーーッ！！',
    mcWinLine: '試合終了おおおおおーーッ！！ 新・世界王者誕生！！ レン・カガミ、絶対王者ヴィクター・クロノスを撃破し、世界の頂点に立ちましたーーッ！！',
    coachTip: 'ヴィクターは遠近すべてのレンジが世界最強クラスよ。でもレンがここまで勝ち抜いてきたカスタムと経験があれば必ず届く！ 特殊スキル[X]で決め切って！',
    preMatchDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 94,
        text: 'ついにこの瞬間がやって参りました！ ワールドグランプリ「W-MGP」世界一決定戦・グランドファイナル、ロンドン決戦です！！',
      },
      {
        speaker: 'esports_reiko',
        roleTag: '世界大会解説',
        hypePct: 96,
        text: '前人未到の5連覇を誇る世界王者ヴィクター・クロノス選手に、日本王者チーム・アークライトのレン・カガミ選手が挑みます。歴史的瞬間です。',
      },
      {
        speaker: 'esports_world_victor',
        roleTag: '現世界王者',
        hypePct: 98,
        text: '各大陸の王者をすべて退けてここまで来た実力、敬意を表しよう。だが世界の玉座はそう安くはない――お前の魂のすべてを私にぶつけてみろ！',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 99,
        text: 'レン……日本から世界へ、ついに最後の1戦ね。ここまで支えてくれた仲間とファンのためにも――最高のバトルを見せてきて！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 100,
        text: '俺たちの挑戦は、世界の頂点で結実する。――行くぞ、ストラトス・アーク！ 世界一を掴み取る！！',
      },
    ],
    postMatchWinDialogue: [
      {
        speaker: 'esports_hibiki',
        roleTag: '世界大会実況',
        hypePct: 100,
        text: '決着ーーーッ！！ 倒れた！ 5連覇の絶対王者ソヴリン・クロノスがついに膝をついた！ 世界一の栄冠は、日本代表チーム・アークライト・レン・カガミの手に！！',
      },
      {
        speaker: 'esports_world_victor',
        roleTag: '前世界王者',
        hypePct: 100,
        text: '……見事な完敗だ。お前の操縦には一点の迷いもなかった。今日から世界の頂点はお前だ、レン・カガミ。胸を張って王冠を受け取れ。',
      },
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 100,
        text: 'やった……やったわ、レン！！ 私たちが、世界一よ！！ ――さあ、世界中が待つワールドチャンピオン表彰式へ上がりましょう！',
      },
    ],
    postMatchLoseDialogue: [
      {
        speaker: 'esports_minato',
        roleTag: '監督・コーチ',
        hypePct: 62,
        text: 'さすが5連覇の世界王者ね……でもレンは確実にヴィクターを追い詰めていたわ！ 最高級の武装とパイロットスキルで最終調整して、今度こそ世界王座を奪いましょう！',
      },
      {
        speaker: 'esports_world_ren',
        roleTag: '日本代表エース',
        hypePct: 74,
        text: 'あと一歩だった……！ 絶対世界王者の壁、次は必ず打ち砕いてみせる！',
      },
    ],
  },
];

export const ESPORTS_WORLD_ENDING_DIALOGUE: EsportsDialogueLine[] = [
  {
    speaker: 'esports_hibiki',
    roleTag: '世界優勝セレモニー',
    hypePct: 100,
    text: '黄金と蒼のスポットライトが降り注ぐロンドン・ワールドグランドコロシアム！ 新たな世界王者・レン・カガミ選手に、ワールドグランプリ優勝杯が授与されます！！',
  },
  {
    speaker: 'esports_reiko',
    roleTag: '世界大会解説',
    hypePct: 100,
    text: 'アジア、欧州、北米、南米、そして無敗の特務チームと5連覇王者をも撃破しての世界制覇――間違いなくEスポーツ史に刻まれる不滅の伝説です。',
  },
  {
    speaker: 'esports_world_elena',
    roleTag: 'ライバル',
    hypePct: 100,
    text: 'おめでとう、レン・カガミ。あなたの勝利はデータでは測れない人間の可能性そのものだったわ。来季は私もさらに進化して挑むから覚悟して。',
  },
  {
    speaker: 'esports_world_victor',
    roleTag: '前世界王者',
    hypePct: 100,
    text: '世界王者の座は、世界中の挑戦者が牙を研いで狙う場所だ。だがチーム・アークライトなら、この競技をさらに高みへ導いてくれるだろう。',
  },
  {
    speaker: 'esports_minato',
    roleTag: '監督・コーチ',
    hypePct: 100,
    text: '日本の小さなガレージから始まった私たちの挑戦が、ついに世界の頂点に届いたわね。本当におめでとう、レン！ 世界一のパイロット！',
  },
  {
    speaker: 'esports_world_ren',
    roleTag: '新・世界王者',
    hypePct: 100,
    text: '世界中のファン、仲間、そして全力で戦ってくれたライバルたちに感謝を！ チーム・アークライトの伝説は、ここからさらに加速する！！',
  },
];

export function getEsportsWorldChapter(chapterNum: number): EsportsWorldChapterSpec {
  const idx = Math.max(0, Math.min(ESPORTS_WORLD_CHAPTERS.length - 1, Math.floor(chapterNum) - 1));
  return ESPORTS_WORLD_CHAPTERS[idx];
}

export interface EsportsWorldLastMatchReport {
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

export interface EsportsWorldSave {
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
  lastReport: EsportsWorldLastMatchReport | null;
}

export function createDefaultEsportsWorldSave(): EsportsWorldSave {
  registerArenaParts();
  ensureEsportsWorldPortraitsRegistered();
  return {
    schemaVersion: 1,
    credits: 2500,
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
  };
}

function sanitizeEsportsWorldSave(raw: unknown): EsportsWorldSave {
  const def = createDefaultEsportsWorldSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<EsportsWorldSave>;

  const clearedChapters = Array.isArray(r.clearedChapters)
    ? Array.from(
        new Set(
          r.clearedChapters
            .filter(
              (n): n is number =>
                typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= ESPORTS_WORLD_CHAPTERS.length
            )
            .map((n) => Math.floor(n))
        )
      ).sort((a, b) => a - b)
    : [];

  const unlockedChapter = Number.isFinite(r.unlockedChapter)
    ? Math.max(1, Math.min(ESPORTS_WORLD_CHAPTERS.length, Math.floor(r.unlockedChapter!)))
    : Math.max(1, Math.min(ESPORTS_WORLD_CHAPTERS.length, clearedChapters.length + 1));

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

  return {
    schemaVersion: 1,
    credits: Number.isFinite(r.credits) ? Math.max(0, Math.floor(r.credits!)) : def.credits,
    wins: Number.isFinite(r.wins) ? Math.max(0, Math.floor(r.wins!)) : 0,
    losses: Number.isFinite(r.losses) ? Math.max(0, Math.floor(r.losses!)) : 0,
    unlockedChapter,
    selectedChapter,
    clearedChapters,
    championCleared: Boolean(r.championCleared) || clearedChapters.includes(ESPORTS_WORLD_CHAPTERS.length),
    equipped,
    inventory,
    pilot: sanitizePilotProfile(r.pilot),
    lastReport: r.lastReport ?? null,
  };
}

export async function loadEsportsWorldSave(): Promise<EsportsWorldSave> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const res = await Promise.race([
        storage.get<EsportsWorldSave>(ESPORTS_WORLD_SAVE_KEY, createDefaultEsportsWorldSave()),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (res) return sanitizeEsportsWorldSave(res);
    } catch {
      // Fall through to localStorage
    }
  }
  try {
    const raw = window.localStorage?.getItem(ESPORTS_WORLD_SAVE_KEY);
    if (raw) return sanitizeEsportsWorldSave(JSON.parse(raw));
  } catch {
    const mem = esportsWorldMemFallback.get(ESPORTS_WORLD_SAVE_KEY);
    if (mem) return sanitizeEsportsWorldSave(mem);
  }
  return createDefaultEsportsWorldSave();
}

export async function persistEsportsWorldSave(save: EsportsWorldSave): Promise<void> {
  const clean = sanitizeEsportsWorldSave(save);
  esportsWorldMemFallback.set(ESPORTS_WORLD_SAVE_KEY, clean);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(ESPORTS_WORLD_SAVE_KEY, clean);
      return;
    } catch {
      // Fall through
    }
  }
  try {
    window.localStorage?.setItem(ESPORTS_WORLD_SAVE_KEY, JSON.stringify(clean));
  } catch {
    // Kept in memory fallback
  }
}

export function getEsportsWorldOwnedCount(save: EsportsWorldSave, partId: string): number {
  return save.inventory[partId] ?? 0;
}

export function getEsportsWorldSellableCount(save: EsportsWorldSave, partId: string): number {
  const owned = getEsportsWorldOwnedCount(save, partId);
  const used = countEquippedOccurrences(save.equipped, partId);
  return Math.max(0, owned - used);
}

export function buyEsportsWorldPart(save: EsportsWorldSave, part: PartDefinition): boolean {
  if (part.buyPrice <= 0 || save.credits < part.buyPrice) return false;
  save.credits -= part.buyPrice;
  save.inventory[part.id] = getEsportsWorldOwnedCount(save, part.id) + 1;
  debugLog('UI', `[Eスポーツ世界大会] パーツ購入: ${part.name} (-${part.buyPrice}CR / 残高:${save.credits}CR)`);
  return true;
}

export function sellEsportsWorldPart(save: EsportsWorldSave, part: PartDefinition): boolean {
  if (getEsportsWorldSellableCount(save, part.id) <= 0) return false;
  save.inventory[part.id] = getEsportsWorldOwnedCount(save, part.id) - 1;
  if (save.inventory[part.id] <= 0) {
    delete save.inventory[part.id];
  }
  save.credits += part.sellPrice;
  debugLog('UI', `[Eスポーツ世界大会] パーツ売却: ${part.name} (+${part.sellPrice}CR / 残高:${save.credits}CR)`);
  return true;
}

export function equipEsportsWorldPart(save: EsportsWorldSave, slot: PartSlot, partId: string): boolean {
  const owned = getEsportsWorldOwnedCount(save, partId);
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

export function applyEsportsWorldMatchOutcome(
  save: EsportsWorldSave,
  chapterNum: number,
  won: boolean,
  leadTorsoPct: number
): EsportsWorldLastMatchReport {
  const ch = getEsportsWorldChapter(chapterNum);
  const alreadyCleared = save.clearedChapters.includes(ch.chapterNum);
  const firstClear = won && !alreadyCleared;
  const becameChampion = won && ch.chapterNum === ESPORTS_WORLD_CHAPTERS.length;

  let prizeCredits = 0;
  if (won) {
    save.wins += 1;
    if (!alreadyCleared) {
      save.clearedChapters.push(ch.chapterNum);
      save.clearedChapters.sort((a, b) => a - b);
    }
    prizeCredits = firstClear ? ch.prizeCredits + ch.firstClearBonus : Math.round(ch.prizeCredits * 0.65);
    save.credits += prizeCredits;

    if (ch.chapterNum < ESPORTS_WORLD_CHAPTERS.length && save.unlockedChapter <= ch.chapterNum) {
      save.unlockedChapter = ch.chapterNum + 1;
    }
    if (firstClear && ch.chapterNum < ESPORTS_WORLD_CHAPTERS.length) {
      save.selectedChapter = ch.chapterNum + 1;
    }
    if (becameChampion) {
      save.championCleared = true;
    }
  } else {
    save.losses += 1;
    // World-tier fight money allowance so player can always upgrade and retry
    prizeCredits = Math.max(450, Math.round(ch.prizeCredits * 0.25));
    save.credits += prizeCredits;
  }

  const xpResult = awardMissionXp(save.pilot, {
    cleared: won,
    kills: won ? 1 : 0,
    eliteKills: won && ch.chapterNum >= 2 ? 1 : 0,
    aceKills: won && ch.chapterNum >= 4 ? 1 : 0,
    targetsDestroyed: 0,
    intelCount: 0,
    chapterNum: ch.chapterNum + 2,
    leadTorsoPct,
  });

  const report: EsportsWorldLastMatchReport = {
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

export class EsportsWorldBattlePlugin implements BattleModePlugin {
  public readonly modeId = 'esports_world' as const;
  public readonly modeName: string;
  public readonly leadCallsign = 'ARCLIGHT-01';
  public readonly missionClearRadioText = '試合決着！ [E/Space/クリック長押し]で世界大会インタビュー＆賞金精算へ進みます！';
  public readonly disableStoryPursuit = true;
  public readonly disableWingman = true;

  private chapter: EsportsWorldChapterSpec;
  private opponentDefeated = false;
  private openCommentFired = false;
  private midCommentFired = false;
  private cutinTriggered = false;

  constructor(chapter: EsportsWorldChapterSpec) {
    this.chapter = chapter;
    this.modeName = `W-MGP ${chapter.roundShort} vs ${chapter.opponent.name}`;
  }

  public onMissionStart(ctx: BattlePluginContext): void {
    ensureEsportsWorldPortraitsRegistered();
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
      scaleMult: this.chapter.chapterNum >= 6 ? 1.12 : this.chapter.chapterNum >= 5 ? 1.06 : 1.0,
      isArenaBoss: true,
      arenaPersonaId: opp.personaId,
      arenaRank: opp.arenaRank,
    });

    ctx.playCustomBgm?.(this.chapter.bgmUrl, `♪ ${this.chapter.bgmTitle} (${this.chapter.roundShort})`);

    if (!this.cutinTriggered) {
      this.cutinTriggered = true;
      const introPayload = {
        code: `W-MGP 第${this.chapter.chapterNum}章 // ${this.chapter.roundShort}`,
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
        `【世界実況】響ケンジ: ${this.chapter.mcOpenLine}`,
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
        ctx.setPhaseBanner(`【世界実況】${this.chapter.mcMidLine}`, 4.5, 'phase');
      }
    }
  }

  public onEnemyKilled(ctx: BattlePluginContext): void {
    if (this.opponentDefeated) return;
    this.opponentDefeated = true;
    ctx.emitRadioLine?.(
      'esports_hibiki',
      `【世界実況】響ケンジ: ${this.chapter.mcWinLine}`,
      this.chapter.mcWinLine
    );
    ctx.setPhaseBanner(
      `WORLD VICTORY // ${this.chapter.roundShort} 勝利！ (${this.chapter.opponent.name} 撃破)`,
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
        : `W-MGP公式戦: ${opp.name}（${opp.mechName}）を撃破せよ`,
      missionTypeLabel: `W-MGP ${this.chapter.roundShort}`,
      items,
      metricLabel: '世界戦カード',
      metricValue: `vs ${opp.name}`,
    };
  }

  public onDebugCompleteObjective(ctx: BattlePluginContext): void {
    this.opponentDefeated = true;
    ctx.setPhaseBanner(`WORLD VICTORY // ${this.chapter.roundShort} CLEAR`, 3.0, 'clear');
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

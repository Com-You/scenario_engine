import * as THREE from 'three';
import {
  BattleModePlugin,
  BattleObjectiveEvaluation,
  BattlePluginContext,
} from './battle_plugin.js';
import {
  EnemyArchetypeRole,
  MapId,
  ObjectiveCheckItem,
} from './types.js';
import { CompassTargetItem, WorldMarkerItem } from './hud.js';
import { AABB, buildCapturePointOutpost } from './world.js';

export type WarlordClanId = 'kurogane' | 'akaboshi' | 'soukai' | 'shiramine' | 'koujin';

export type WarlordUnitType = 'vanguard' | 'rifle' | 'artillery' | 'armored' | 'cavalry';

export type WarlordTraitId =
  | 'iron_wall'
  | 'swift_gale'
  | 'prosperity'
  | 'great_cannon'
  | 'stratagem'
  | 'fierce_blade'
  | 'master_builder'
  | 'peoples_heart';

export type WarlordFacilityId =
  | 'grand_market'
  | 'irrigation'
  | 'mech_foundry'
  | 'council_hall'
  | 'iron_rampart';

export type WarlordDistrictKind = 'agri' | 'comm' | 'mil';

export type WarlordOfficerRole = 'lord' | 'magistrate' | 'unassigned';

export type WarlordProposalKind =
  | 'recruit_officer'
  | 'develop_district'
  | 'build_facility'
  | 'diplomacy_goodwill'
  | 'launch_expedition'
  | 'levy_troops';

export type WarlordTacticId = 'charge' | 'flank' | 'barrage' | 'fortify';

export interface WarlordTraitSpec {
  id: WarlordTraitId;
  name: string;
  bonusText: string;
  drawbackText: string;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
  incomeMult: number;
  diplomacyBonus: number;
  flankBonus: number;
  facilityDiscount: number;
  laborBonus: number;
  upkeepMult: number;
  foodUseMult: number;
  devCostMult: number;
}

export const WARLORD_TRAITS: Record<WarlordTraitId, WarlordTraitSpec> = {
  iron_wall: {
    id: 'iron_wall',
    name: '鉄壁の志',
    bonusText: '装甲耐久+25%・籠城防御+20%',
    drawbackText: '機動速度-12%',
    hpMult: 1.25,
    dmgMult: 1.0,
    speedMult: 0.88,
    incomeMult: 1.0,
    diplomacyBonus: 0,
    flankBonus: 0,
    facilityDiscount: 0,
    laborBonus: 0,
    upkeepMult: 1.0,
    foodUseMult: 1.0,
    devCostMult: 1.0,
  },
  swift_gale: {
    id: 'swift_gale',
    name: '疾風迅雷',
    bonusText: '行軍・戦闘速度+22%・偵察火力+18%',
    drawbackText: '兵糧消費+15%',
    hpMult: 1.0,
    dmgMult: 1.12,
    speedMult: 1.22,
    incomeMult: 1.0,
    diplomacyBonus: 0,
    flankBonus: 0.15,
    facilityDiscount: 0,
    laborBonus: 0,
    upkeepMult: 1.0,
    foodUseMult: 1.15,
    devCostMult: 1.0,
  },
  prosperity: {
    id: 'prosperity',
    name: '富国強兵',
    bonusText: '領地商業・農業収入+25%',
    drawbackText: '部隊攻撃力-8%',
    hpMult: 1.0,
    dmgMult: 0.92,
    speedMult: 1.0,
    incomeMult: 1.25,
    diplomacyBonus: 0,
    flankBonus: 0,
    facilityDiscount: 0,
    laborBonus: 0,
    upkeepMult: 0.95,
    foodUseMult: 1.0,
    devCostMult: 0.9,
  },
  great_cannon: {
    id: 'great_cannon',
    name: '大筒の極み',
    bonusText: '砲撃・射撃火力+28%',
    drawbackText: '維持資金+18%',
    hpMult: 1.0,
    dmgMult: 1.28,
    speedMult: 0.95,
    incomeMult: 1.0,
    diplomacyBonus: 0,
    flankBonus: 0,
    facilityDiscount: 0,
    laborBonus: 0,
    upkeepMult: 1.18,
    foodUseMult: 1.0,
    devCostMult: 1.0,
  },
  stratagem: {
    id: 'stratagem',
    name: '奇策縦横',
    bonusText: '外交信用+30%・挟撃威力+25%',
    drawbackText: '正面耐久-12%',
    hpMult: 0.88,
    dmgMult: 1.08,
    speedMult: 1.05,
    incomeMult: 1.0,
    diplomacyBonus: 0.3,
    flankBonus: 0.25,
    facilityDiscount: 0,
    laborBonus: 0,
    upkeepMult: 1.0,
    foodUseMult: 1.0,
    devCostMult: 1.0,
  },
  fierce_blade: {
    id: 'fierce_blade',
    name: '猛将無双',
    bonusText: '突撃火力+26%・開戦士気+12',
    drawbackText: '内政開発費+15%',
    hpMult: 1.08,
    dmgMult: 1.26,
    speedMult: 1.06,
    incomeMult: 0.94,
    diplomacyBonus: 0,
    flankBonus: 0.1,
    facilityDiscount: 0,
    laborBonus: 0,
    upkeepMult: 1.0,
    foodUseMult: 1.0,
    devCostMult: 1.15,
  },
  master_builder: {
    id: 'master_builder',
    name: '築城巧者',
    bonusText: '城下施設建築費-22%・耐久回復+30%',
    drawbackText: '部隊速度-8%',
    hpMult: 1.12,
    dmgMult: 0.98,
    speedMult: 0.92,
    incomeMult: 1.08,
    diplomacyBonus: 0,
    flankBonus: 0,
    facilityDiscount: 0.22,
    laborBonus: 0,
    upkeepMult: 1.0,
    foodUseMult: 1.0,
    devCostMult: 0.92,
  },
  peoples_heart: {
    id: 'peoples_heart',
    name: '民心掌握',
    bonusText: '毎月労力+1・農業開発+20%',
    drawbackText: '攻撃火力-6%',
    hpMult: 1.04,
    dmgMult: 0.94,
    speedMult: 1.0,
    incomeMult: 1.16,
    diplomacyBonus: 0.15,
    flankBonus: 0,
    facilityDiscount: 0,
    laborBonus: 1,
    upkeepMult: 0.94,
    foodUseMult: 0.95,
    devCostMult: 0.88,
  },
};

export const WARLORD_UNIT_LABELS: Record<WarlordUnitType, { name: string; role: EnemyArchetypeRole }> = {
  vanguard: { name: '先陣歩行機', role: 'bruiser' },
  rifle: { name: '鉄砲中隊', role: 'trooper' },
  artillery: { name: '大筒砲兵隊', role: 'artillery' },
  armored: { name: '重装機甲隊', role: 'heavy' },
  cavalry: { name: '機動偵察隊', role: 'recon' },
};

export interface WarlordFacilitySpec {
  id: WarlordFacilityId;
  name: string;
  costFunds: number;
  costLabor: number;
  summary: string;
  fundsBonus: number;
  foodBonus: number;
  maxTroopsBonus: number;
  defenseBonus: number;
  laborBonus: number;
}

export const WARLORD_FACILITIES: Record<WarlordFacilityId, WarlordFacilitySpec> = {
  grand_market: {
    id: 'grand_market',
    name: '大市・商館街',
    costFunds: 420,
    costLabor: 2,
    summary: '毎月資金 +180',
    fundsBonus: 180,
    foodBonus: 0,
    maxTroopsBonus: 0,
    defenseBonus: 0,
    laborBonus: 0,
  },
  irrigation: {
    id: 'irrigation',
    name: '灌漑水路網',
    costFunds: 380,
    costLabor: 2,
    summary: '毎月兵糧 +170',
    fundsBonus: 0,
    foodBonus: 170,
    maxTroopsBonus: 0,
    defenseBonus: 0,
    laborBonus: 0,
  },
  mech_foundry: {
    id: 'mech_foundry',
    name: '機甲鍛冶場',
    costFunds: 520,
    costLabor: 2,
    summary: '最大兵力 +650・部隊火力+6%',
    fundsBonus: 0,
    foodBonus: 0,
    maxTroopsBonus: 650,
    defenseBonus: 0,
    laborBonus: 0,
  },
  council_hall: {
    id: 'council_hall',
    name: '評定所',
    costFunds: 460,
    costLabor: 2,
    summary: '最大労力 +1・内政効率向上',
    fundsBonus: 40,
    foodBonus: 0,
    maxTroopsBonus: 0,
    defenseBonus: 0,
    laborBonus: 1,
  },
  iron_rampart: {
    id: 'iron_rampart',
    name: '堅牢鉄壁',
    costFunds: 480,
    costLabor: 2,
    summary: '城耐久 +400・籠城防御+20%',
    fundsBonus: 0,
    foodBonus: 0,
    maxTroopsBonus: 200,
    defenseBonus: 400,
    laborBonus: 0,
  },
};

export interface WarlordClan {
  id: WarlordClanId;
  name: string;
  shortName: string;
  lordName: string;
  color: string;
  motto: string;
  isPlayer: boolean;
  funds: number;
  food: number;
}

export interface WarlordCastle {
  id: string;
  name: string;
  region: string;
  clanId: WarlordClanId;
  x: number; // 0..100 SVG coordinate
  y: number; // 0..100 SVG coordinate
  mapId: MapId;
  neighbors: string[];
  agriLv: number; // 1..5
  commLv: number; // 1..5
  milLv: number; // 1..5
  troops: number;
  maxTroops: number;
  defense: number;
  maxDefense: number;
  facilities: WarlordFacilityId[];
}

export interface WarlordOfficer {
  id: string;
  name: string;
  title: string;
  clanId: WarlordClanId | null; // null = wandering ronin
  isDaimyo?: boolean;
  leadership: number; // 統率
  valor: number; // 武勇
  intellect: number; // 知略
  politics: number; // 内政
  unitType: WarlordUnitType;
  traitId: WarlordTraitId;
  castleId: string | null;
  role: WarlordOfficerRole;
}

export interface WarlordDiplomacyState {
  clanId: WarlordClanId;
  trust: number; // 0..100
  goodwillActive: boolean;
  allianceMonths: number;
  truceMonths: number;
  relation: 'ally' | 'truce' | 'neutral' | 'hostile';
}

export interface WarlordProposal {
  id: string;
  kind: WarlordProposalKind;
  officerId: string;
  officerName: string;
  title: string;
  reason: string;
  costFunds: number;
  costLabor: number;
  targetCastleId?: string;
  targetClanId?: WarlordClanId;
  targetOfficerId?: string;
  districtKind?: WarlordDistrictKind;
  facilityId?: WarlordFacilityId;
}

export interface WarlordArmy {
  id: string;
  clanId: WarlordClanId;
  fromCastleId: string;
  toCastleId: string;
  officerIds: string[];
  troops: number;
  maxTroops: number;
  morale: number; // 0..100
  progress: number; // 0..1 along route
  speed: number; // progress per second at 1x
  isReinforced?: boolean;
}

export interface WarlordTacticalState {
  turn: number;
  maxTurns: number;
  allyTroops: number;
  enemyTroops: number;
  allyMorale: number;
  enemyMorale: number;
  logs: string[];
  finished: boolean;
  victory: boolean;
}

export interface WarlordPendingBattle {
  id: string;
  kind: 'siege' | 'defense' | 'field';
  castleId: string;
  castleName: string;
  mapId: MapId;
  attackerClanId: WarlordClanId;
  defenderClanId: WarlordClanId;
  attackerArmyId: string;
  defenderArmyId?: string;
  playerIsAttacker: boolean;
  playerOfficerIds: string[];
  enemyOfficerIds: string[];
  playerTroops: number;
  enemyTroops: number;
  playerMorale: number;
  enemyMorale: number;
  isGrandBattle: boolean; // 大名含む複数部隊出陣
  allyReinforcementTroops: number;
  tactical?: WarlordTacticalState;
}

export interface WarlordLogEntry {
  dateText: string;
  text: string;
  kind: 'info' | 'good' | 'warn' | 'battle';
}

export interface WarlordSave {
  schemaVersion: number;
  year: number;
  month: number; // 1..12
  dayProgress: number; // 0..1 within current month
  funds: number;
  food: number;
  labor: number;
  maxLabor: number;
  reinforcementPool: number; // bonus troops from allied 援軍要請 for next battle
  battlesWon: number;
  battlesLost: number;
  unified: boolean;
  clans: Record<WarlordClanId, WarlordClan>;
  castles: WarlordCastle[];
  officers: WarlordOfficer[];
  diplomacy: Record<WarlordClanId, WarlordDiplomacyState>;
  proposals: WarlordProposal[];
  armies: WarlordArmy[];
  pendingBattle: WarlordPendingBattle | null;
  logs: WarlordLogEntry[];
}

const WARLORD_SAVE_KEY = 'iron_scrap_warlord_v1';
const memWarlordFallback = new Map<string, unknown>();

export function getSeasonLabel(month: number): { name: string; color: string } {
  if (month >= 3 && month <= 5) return { name: '春', color: '#8ac478' };
  if (month >= 6 && month <= 8) return { name: '夏', color: '#f0b65a' };
  if (month >= 9 && month <= 11) return { name: '秋', color: '#e08b4f' };
  return { name: '冬', color: '#84c5d8' };
}

export function formatWarlordDate(save: WarlordSave): string {
  const s = getSeasonLabel(save.month);
  return `鉄暦${save.year}年 ${save.month}月【${s.name}】`;
}

export function createDefaultWarlordSave(): WarlordSave {
  const clans: Record<WarlordClanId, WarlordClan> = {
    kurogane: {
      id: 'kurogane',
      name: '黒鉄家',
      shortName: '黒鉄',
      lordName: '黒鉄 宗厳',
      color: '#d9963b',
      motto: '鉄と規律で乱世を統べる',
      isPlayer: true,
      funds: 1600,
      food: 2200,
    },
    akaboshi: {
      id: 'akaboshi',
      name: '赤星衆',
      shortName: '赤星',
      lordName: '赤星 烈火',
      color: '#d95342',
      motto: '紅蓮の機甲で敵陣を焼き払う',
      isPlayer: false,
      funds: 1500,
      food: 2000,
    },
    soukai: {
      id: 'soukai',
      name: '蒼海家',
      shortName: '蒼海',
      lordName: '蒼海 澄明',
      color: '#58a8cc',
      motto: '交易と海路で富を築く',
      isPlayer: false,
      funds: 1850,
      food: 2100,
    },
    shiramine: {
      id: 'shiramine',
      name: '白峰党',
      shortName: '白峰',
      lordName: '白峰 銀嶺',
      color: '#88b87a',
      motto: '雪峰の堅城と長射程砲で守る',
      isPlayer: false,
      funds: 1400,
      food: 2050,
    },
    koujin: {
      id: 'koujin',
      name: '黄塵会',
      shortName: '黄塵',
      lordName: '黄塵 玄策',
      color: '#b682cc',
      motto: '奇策と傭兵網で覇を競う',
      isPlayer: false,
      funds: 1550,
      food: 1950,
    },
  };

  const castles: WarlordCastle[] = [
    {
      id: 'c_kurogane',
      name: '黒鉄本城',
      region: '南西鉄脈',
      clanId: 'kurogane',
      x: 26,
      y: 72,
      mapId: 'rustbelt',
      neighbors: ['c_haitani', 'c_shionari'],
      agriLv: 2,
      commLv: 2,
      milLv: 2,
      troops: 1400,
      maxTroops: 2400,
      defense: 1100,
      maxDefense: 1100,
      facilities: ['mech_foundry'],
    },
    {
      id: 'c_haitani',
      name: '灰谷砦',
      region: '中央街道',
      clanId: 'kurogane',
      x: 44,
      y: 66,
      mapId: 'highway',
      neighbors: ['c_kurogane', 'c_hekikou', 'c_kirigamine', 'c_tekkyou'],
      agriLv: 1,
      commLv: 2,
      milLv: 2,
      troops: 1050,
      maxTroops: 1900,
      defense: 900,
      maxDefense: 900,
      facilities: [],
    },
    {
      id: 'c_shionari',
      name: '潮鳴城',
      region: '西海湾',
      clanId: 'soukai',
      x: 13,
      y: 52,
      mapId: 'outpost',
      neighbors: ['c_kurogane', 'c_hekikou'],
      agriLv: 2,
      commLv: 3,
      milLv: 2,
      troops: 1200,
      maxTroops: 2100,
      defense: 1000,
      maxDefense: 1000,
      facilities: ['grand_market'],
    },
    {
      id: 'c_hekikou',
      name: '碧港砦',
      region: '北海運河',
      clanId: 'soukai',
      x: 25,
      y: 34,
      mapId: 'highway',
      neighbors: ['c_shionari', 'c_haitani', 'c_shiramine'],
      agriLv: 2,
      commLv: 2,
      milLv: 1,
      troops: 950,
      maxTroops: 1800,
      defense: 850,
      maxDefense: 850,
      facilities: [],
    },
    {
      id: 'c_shiramine',
      name: '白嶺城',
      region: '北方雪峰',
      clanId: 'shiramine',
      x: 41,
      y: 17,
      mapId: 'frostbase',
      neighbors: ['c_hekikou', 'c_kirigamine', 'c_enkou'],
      agriLv: 2,
      commLv: 2,
      milLv: 3,
      troops: 1350,
      maxTroops: 2300,
      defense: 1200,
      maxDefense: 1200,
      facilities: ['iron_rampart'],
    },
    {
      id: 'c_kirigamine',
      name: '霧峰関',
      region: '霧峡谷',
      clanId: 'shiramine',
      x: 53,
      y: 36,
      mapId: 'frostbase',
      neighbors: ['c_shiramine', 'c_haitani', 'c_guren', 'c_tekkyou'],
      agriLv: 1,
      commLv: 1,
      milLv: 2,
      troops: 1000,
      maxTroops: 1850,
      defense: 950,
      maxDefense: 950,
      facilities: [],
    },
    {
      id: 'c_enkou',
      name: '焔鋼城',
      region: '東炉心帯',
      clanId: 'akaboshi',
      x: 82,
      y: 22,
      mapId: 'reactor',
      neighbors: ['c_shiramine', 'c_guren'],
      agriLv: 2,
      commLv: 2,
      milLv: 3,
      troops: 1500,
      maxTroops: 2500,
      defense: 1150,
      maxDefense: 1150,
      facilities: ['mech_foundry'],
    },
    {
      id: 'c_guren',
      name: '紅蓮関',
      region: '赤土丘陵',
      clanId: 'akaboshi',
      x: 70,
      y: 42,
      mapId: 'rustbelt',
      neighbors: ['c_enkou', 'c_kirigamine', 'c_tekkyou', 'c_koujin'],
      agriLv: 1,
      commLv: 2,
      milLv: 2,
      troops: 1100,
      maxTroops: 1950,
      defense: 950,
      maxDefense: 950,
      facilities: [],
    },
    {
      id: 'c_tekkyou',
      name: '鉄橋要塞',
      region: '大鉄橋',
      clanId: 'koujin',
      x: 62,
      y: 63,
      mapId: 'outpost',
      neighbors: ['c_haitani', 'c_kirigamine', 'c_guren', 'c_koujin'],
      agriLv: 2,
      commLv: 2,
      milLv: 2,
      troops: 1050,
      maxTroops: 1900,
      defense: 920,
      maxDefense: 920,
      facilities: [],
    },
    {
      id: 'c_koujin',
      name: '黄塵城',
      region: '南東砂海',
      clanId: 'koujin',
      x: 82,
      y: 76,
      mapId: 'scrapyard',
      neighbors: ['c_tekkyou', 'c_guren'],
      agriLv: 2,
      commLv: 3,
      milLv: 2,
      troops: 1350,
      maxTroops: 2250,
      defense: 1050,
      maxDefense: 1050,
      facilities: ['grand_market'],
    },
  ];

  const officers: WarlordOfficer[] = [
    // Player Clan (黒鉄家)
    {
      id: 'off_muneyoshi',
      name: '黒鉄 宗厳',
      title: '黒鉄家当主',
      clanId: 'kurogane',
      isDaimyo: true,
      leadership: 86,
      valor: 82,
      intellect: 78,
      politics: 80,
      unitType: 'armored',
      traitId: 'iron_wall',
      castleId: 'c_kurogane',
      role: 'lord',
    },
    {
      id: 'off_takamaru',
      name: '橘 鷹丸',
      title: '先鋒筆頭',
      clanId: 'kurogane',
      leadership: 78,
      valor: 88,
      intellect: 62,
      politics: 58,
      unitType: 'vanguard',
      traitId: 'fierce_blade',
      castleId: 'c_haitani',
      role: 'lord',
    },
    {
      id: 'off_shiori',
      name: '水無月 栞',
      title: '勘定奉行',
      clanId: 'kurogane',
      leadership: 66,
      valor: 54,
      intellect: 88,
      politics: 92,
      unitType: 'rifle',
      traitId: 'prosperity',
      castleId: 'c_kurogane',
      role: 'magistrate',
    },
    {
      id: 'off_gotetsu',
      name: '雷堂 豪鉄',
      title: '大筒組頭',
      clanId: 'kurogane',
      leadership: 76,
      valor: 80,
      intellect: 70,
      politics: 60,
      unitType: 'artillery',
      traitId: 'great_cannon',
      castleId: 'c_haitani',
      role: 'magistrate',
    },
    {
      id: 'off_jin',
      name: '風間 迅',
      title: '疾風偵察長',
      clanId: 'kurogane',
      leadership: 74,
      valor: 77,
      intellect: 82,
      politics: 64,
      unitType: 'cavalry',
      traitId: 'swift_gale',
      castleId: null,
      role: 'unassigned',
    },

    // Wandering Ronin (浪人 — recruitable via 具申!)
    {
      id: 'off_sae',
      name: '霧島 冴',
      title: '流離いの軍師',
      clanId: null,
      leadership: 75,
      valor: 64,
      intellect: 91,
      politics: 84,
      unitType: 'rifle',
      traitId: 'stratagem',
      castleId: null,
      role: 'unassigned',
    },
    {
      id: 'off_iwao',
      name: '岩倉 磐',
      title: '築城の鬼',
      clanId: null,
      leadership: 72,
      valor: 70,
      intellect: 78,
      politics: 88,
      unitType: 'armored',
      traitId: 'master_builder',
      castleId: null,
      role: 'unassigned',
    },
    {
      id: 'off_akane',
      name: '緋村 茜',
      title: '紅翼の槍騎',
      clanId: null,
      leadership: 79,
      valor: 89,
      intellect: 68,
      politics: 56,
      unitType: 'cavalry',
      traitId: 'swift_gale',
      castleId: null,
      role: 'unassigned',
    },
    {
      id: 'off_renji',
      name: '白鷺 蓮治',
      title: '仁政の代官',
      clanId: null,
      leadership: 68,
      valor: 58,
      intellect: 82,
      politics: 90,
      unitType: 'rifle',
      traitId: 'peoples_heart',
      castleId: null,
      role: 'unassigned',
    },
    {
      id: 'off_tetsu',
      name: '鋼山 徹',
      title: '轟砲の傭兵',
      clanId: null,
      leadership: 77,
      valor: 84,
      intellect: 66,
      politics: 55,
      unitType: 'artillery',
      traitId: 'great_cannon',
      castleId: null,
      role: 'unassigned',
    },

    // Rival Clan Officers
    {
      id: 'off_rekka',
      name: '赤星 烈火',
      title: '赤星衆頭領',
      clanId: 'akaboshi',
      isDaimyo: true,
      leadership: 88,
      valor: 92,
      intellect: 68,
      politics: 62,
      unitType: 'vanguard',
      traitId: 'fierce_blade',
      castleId: 'c_enkou',
      role: 'lord',
    },
    {
      id: 'off_homura',
      name: '焔野 猛',
      title: '赤星侍大将',
      clanId: 'akaboshi',
      leadership: 76,
      valor: 82,
      intellect: 60,
      politics: 56,
      unitType: 'artillery',
      traitId: 'great_cannon',
      castleId: 'c_guren',
      role: 'lord',
    },
    {
      id: 'off_sumiaki',
      name: '蒼海 澄明',
      title: '蒼海家当主',
      clanId: 'soukai',
      isDaimyo: true,
      leadership: 79,
      valor: 70,
      intellect: 86,
      politics: 90,
      unitType: 'rifle',
      traitId: 'prosperity',
      castleId: 'c_shionari',
      role: 'lord',
    },
    {
      id: 'off_nagisa',
      name: '潮見 凪',
      title: '蒼海海防長',
      clanId: 'soukai',
      leadership: 74,
      valor: 72,
      intellect: 78,
      politics: 74,
      unitType: 'cavalry',
      traitId: 'swift_gale',
      castleId: 'c_hekikou',
      role: 'lord',
    },
    {
      id: 'off_ginrei',
      name: '白峰 銀嶺',
      title: '白峰党総帥',
      clanId: 'shiramine',
      isDaimyo: true,
      leadership: 85,
      valor: 78,
      intellect: 82,
      politics: 78,
      unitType: 'armored',
      traitId: 'iron_wall',
      castleId: 'c_shiramine',
      role: 'lord',
    },
    {
      id: 'off_fubuki',
      name: '氷室 吹雪',
      title: '霧峰関守',
      clanId: 'shiramine',
      leadership: 74,
      valor: 76,
      intellect: 75,
      politics: 68,
      unitType: 'artillery',
      traitId: 'master_builder',
      castleId: 'c_kirigamine',
      role: 'lord',
    },
    {
      id: 'off_gensaku',
      name: '黄塵 玄策',
      title: '黄塵会総代',
      clanId: 'koujin',
      isDaimyo: true,
      leadership: 81,
      valor: 74,
      intellect: 92,
      politics: 82,
      unitType: 'rifle',
      traitId: 'stratagem',
      castleId: 'c_koujin',
      role: 'lord',
    },
    {
      id: 'off_sajin',
      name: '砂原 陣',
      title: '鉄橋守備長',
      clanId: 'koujin',
      leadership: 75,
      valor: 79,
      intellect: 74,
      politics: 64,
      unitType: 'vanguard',
      traitId: 'swift_gale',
      castleId: 'c_tekkyou',
      role: 'lord',
    },
  ];

  const diplomacy: Record<WarlordClanId, WarlordDiplomacyState> = {
    kurogane: { clanId: 'kurogane', trust: 100, goodwillActive: false, allianceMonths: 0, truceMonths: 0, relation: 'ally' },
    soukai: { clanId: 'soukai', trust: 35, goodwillActive: false, allianceMonths: 0, truceMonths: 0, relation: 'neutral' },
    shiramine: { clanId: 'shiramine', trust: 25, goodwillActive: false, allianceMonths: 0, truceMonths: 0, relation: 'neutral' },
    koujin: { clanId: 'koujin', trust: 15, goodwillActive: false, allianceMonths: 0, truceMonths: 0, relation: 'hostile' },
    akaboshi: { clanId: 'akaboshi', trust: 10, goodwillActive: false, allianceMonths: 0, truceMonths: 0, relation: 'hostile' },
  };

  const save: WarlordSave = {
    schemaVersion: 1,
    year: 14,
    month: 4,
    dayProgress: 0,
    funds: 1600,
    food: 2200,
    labor: 6,
    maxLabor: 6,
    reinforcementPool: 0,
    battlesWon: 0,
    battlesLost: 0,
    unified: false,
    clans,
    castles,
    officers,
    diplomacy,
    proposals: [],
    armies: [],
    pendingBattle: null,
    logs: [
      {
        dateText: '鉄暦14年 4月【春】',
        text: '黒鉄宗厳、鉄環列島統一の旗を掲ぐ。内政・外交・合戦を采配し全10城を制覇せよ！',
        kind: 'good',
      },
    ],
  };
  save.proposals = generateVassalProposals(save);
  return save;
}

export function getPlayerCastles(save: WarlordSave): WarlordCastle[] {
  return save.castles.filter((c) => c.clanId === 'kurogane');
}

export function getCastleById(save: WarlordSave, id: string): WarlordCastle | undefined {
  return save.castles.find((c) => c.id === id);
}

export function getOfficerById(save: WarlordSave, id: string): WarlordOfficer | undefined {
  return save.officers.find((o) => o.id === id);
}

export function getCastleOfficers(save: WarlordSave, castleId: string): {
  lord: WarlordOfficer | null;
  magistrate: WarlordOfficer | null;
} {
  let lord: WarlordOfficer | null = null;
  let magistrate: WarlordOfficer | null = null;
  for (const o of save.officers) {
    if (o.castleId === castleId && o.clanId === getCastleById(save, castleId)?.clanId) {
      if (o.role === 'lord') lord = o;
      if (o.role === 'magistrate') magistrate = o;
    }
  }
  return { lord, magistrate };
}

export function computeCastleMonthlyIncome(save: WarlordSave, castle: WarlordCastle): {
  funds: number;
  food: number;
  maxTroops: number;
  maxDefense: number;
  laborBonus: number;
} {
  const { lord, magistrate } = getCastleOfficers(save, castle.id);
  const polScore = ((lord?.politics ?? 40) * 0.5 + (magistrate?.politics ?? 35) * 0.65) / 100;
  let incomeMult = 1 + polScore * 0.35;
  let laborBonus = 0;
  let upkeepMult = 1;
  for (const o of [lord, magistrate]) {
    if (!o) continue;
    const t = WARLORD_TRAITS[o.traitId];
    incomeMult *= t.incomeMult;
    laborBonus += t.laborBonus;
    upkeepMult *= t.upkeepMult;
  }

  let facFunds = 0;
  let facFood = 0;
  let facTroops = 0;
  let facDef = 0;
  for (const fid of castle.facilities) {
    const f = WARLORD_FACILITIES[fid];
    if (!f) continue;
    facFunds += f.fundsBonus;
    facFood += f.foodBonus;
    facTroops += f.maxTroopsBonus;
    facDef += f.defenseBonus;
    laborBonus += f.laborBonus;
  }

  const seasonMultFood = save.month >= 9 && save.month <= 11 ? 1.35 : save.month === 12 || save.month <= 2 ? 0.75 : 1.0;
  const rawFunds = (110 + castle.commLv * 95 + facFunds) * incomeMult;
  const upkeep = Math.round(castle.troops * 0.045 * upkeepMult);
  const funds = Math.max(40, Math.round(rawFunds - upkeep));
  const food = Math.round((120 + castle.agriLv * 105 + facFood) * incomeMult * seasonMultFood);
  const maxTroops = 1200 + castle.milLv * 450 + facTroops;
  const maxDefense = 750 + castle.milLv * 180 + facDef;

  return { funds, food, maxTroops, maxDefense, laborBonus };
}

export function computePlayerMonthlySummary(save: WarlordSave): {
  netFunds: number;
  netFood: number;
  maxLabor: number;
  totalTroops: number;
} {
  let netFunds = 0;
  let netFood = 0;
  let maxLabor = 4;
  let totalTroops = 0;
  for (const c of getPlayerCastles(save)) {
    const inc = computeCastleMonthlyIncome(save, c);
    netFunds += inc.funds;
    netFood += inc.food;
    maxLabor += 1 + inc.laborBonus;
    totalTroops += c.troops;
  }
  // Goodwill costs
  for (const d of Object.values(save.diplomacy)) {
    if (d.clanId !== 'kurogane' && d.goodwillActive) {
      netFunds -= 120;
    }
  }
  // Marching army food consumption
  for (const a of save.armies) {
    if (a.clanId === 'kurogane') {
      totalTroops += a.troops;
      netFood -= Math.round(a.troops * 0.08);
    }
  }
  return { netFunds, netFood, maxLabor: Math.min(12, maxLabor), totalTroops };
}

export function pushWarlordLog(
  save: WarlordSave,
  text: string,
  kind: WarlordLogEntry['kind'] = 'info'
): void {
  save.logs.unshift({
    dateText: formatWarlordDate(save),
    text,
    kind,
  });
  if (save.logs.length > 40) {
    save.logs.length = 40;
  }
}

export function generateVassalProposals(save: WarlordSave): WarlordProposal[] {
  const playerOfficers = save.officers.filter((o) => o.clanId === 'kurogane');
  const playerCastles = getPlayerCastles(save);
  if (playerOfficers.length === 0 || playerCastles.length === 0) return [];

  const proposals: WarlordProposal[] = [];
  let seq = 1;
  const pickOfficer = (stat: 'politics' | 'intellect' | 'leadership' | 'valor'): WarlordOfficer => {
    const sorted = [...playerOfficers].sort((a, b) => b[stat] - a[stat]);
    return sorted[Math.floor(Math.random() * Math.min(2, sorted.length))] ?? sorted[0];
  };

  // 1. Wandering officer recruitment proposal
  const ronins = save.officers.filter((o) => o.clanId === null);
  if (ronins.length > 0) {
    const target = ronins[Math.floor(Math.random() * ronins.length)];
    const proposer = pickOfficer('intellect');
    const trait = WARLORD_TRAITS[target.traitId];
    proposals.push({
      id: `prop_${save.year}_${save.month}_${seq++}`,
      kind: 'recruit_officer',
      officerId: proposer.id,
      officerName: proposer.name,
      title: `浪人「${target.name}」の登用`,
      reason: `「${target.name}（${target.title}・特性:${trait.name}）が領内を訪れております。仕官の誘いを掛ける好機です！」`,
      costFunds: 320,
      costLabor: 1,
      targetOfficerId: target.id,
    });
  }

  // 2. District development proposal
  const devCastle = playerCastles.find((c) => c.commLv < 5 || c.agriLv < 5 || c.milLv < 5);
  if (devCastle) {
    const proposer = pickOfficer('politics');
    const kind: WarlordDistrictKind =
      devCastle.commLv <= devCastle.agriLv && devCastle.commLv < 5
        ? 'comm'
        : devCastle.agriLv < 5
        ? 'agri'
        : 'mil';
    const label = kind === 'comm' ? '商業郡' : kind === 'agri' ? '農業郡' : '軍備郡';
    proposals.push({
      id: `prop_${save.year}_${save.month}_${seq++}`,
      kind: 'develop_district',
      officerId: proposer.id,
      officerName: proposer.name,
      title: `${devCastle.name}の${label}を優先開発`,
      reason: `「${devCastle.name}の${label}を整えれば、通常より割安で領国収入を底上げできます。」`,
      costFunds: 200,
      costLabor: 1,
      targetCastleId: devCastle.id,
      districtKind: kind,
    });
  }

  // 3. Diplomacy goodwill proposal (for a non-allied living rival)
  const livingRivals = (['soukai', 'shiramine', 'koujin', 'akaboshi'] as WarlordClanId[]).filter(
    (cid) => save.castles.some((c) => c.clanId === cid) && save.diplomacy[cid].allianceMonths <= 0
  );
  if (livingRivals.length > 0) {
    const targetClanId = livingRivals[Math.floor(Math.random() * livingRivals.length)];
    const proposer = pickOfficer('intellect');
    const clan = save.clans[targetClanId];
    proposals.push({
      id: `prop_${save.year}_${save.month}_${seq++}`,
      kind: 'diplomacy_goodwill',
      officerId: proposer.id,
      officerName: proposer.name,
      title: `${clan.name}へ特別親善使節を派遣`,
      reason: `「${clan.name}と友好を深め信用+22を得ておけば、背後の憂いを断ち同盟・援軍へ繋げられます。」`,
      costFunds: 240,
      costLabor: 1,
      targetClanId,
    });
  }

  // 4. Military levy or expedition proposal
  const weakestNeighbor = save.castles
    .filter(
      (c) =>
        c.clanId !== 'kurogane' &&
        save.diplomacy[c.clanId].allianceMonths <= 0 &&
        c.neighbors.some((nid) => getCastleById(save, nid)?.clanId === 'kurogane')
    )
    .sort((a, b) => a.troops - b.troops)[0];

  if (weakestNeighbor) {
    const proposer = pickOfficer('valor');
    proposals.push({
      id: `prop_${save.year}_${save.month}_${seq++}`,
      kind: 'levy_troops',
      officerId: proposer.id,
      officerName: proposer.name,
      title: `${weakestNeighbor.name}攻略に向けた緊急徴兵`,
      reason: `「敵城『${weakestNeighbor.name}』の守備は${weakestNeighbor.troops}兵。今のうちに本城へ+450兵を緊急招集し攻勢に出ましょう！」`,
      costFunds: 260,
      costLabor: 1,
      targetCastleId: playerCastles[0].id,
    });
  }

  return proposals.slice(0, 4);
}

export function assignOfficerRole(
  save: WarlordSave,
  officerId: string,
  castleId: string | null,
  role: WarlordOfficerRole
): boolean {
  const officer = getOfficerById(save, officerId);
  if (!officer || officer.clanId !== 'kurogane') return false;
  if (castleId && role !== 'unassigned') {
    // Clear existing holder of this slot in that castle
    for (const o of save.officers) {
      if (o.clanId === 'kurogane' && o.castleId === castleId && o.role === role) {
        o.castleId = null;
        o.role = 'unassigned';
      }
    }
    officer.castleId = castleId;
    officer.role = role;
    const castle = getCastleById(save, castleId);
    pushWarlordLog(
      save,
      `${officer.name}を${castle?.name ?? '領地'}の${role === 'lord' ? '城主' : '領主'}に任命。`,
      'info'
    );
  } else {
    officer.castleId = null;
    officer.role = 'unassigned';
  }
  return true;
}

export function developDistrict(
  save: WarlordSave,
  castleId: string,
  kind: WarlordDistrictKind
): { ok: boolean; message: string } {
  const castle = getCastleById(save, castleId);
  if (!castle || castle.clanId !== 'kurogane') return { ok: false, message: '自領の城ではありません。' };
  const curLv = kind === 'agri' ? castle.agriLv : kind === 'comm' ? castle.commLv : castle.milLv;
  if (curLv >= 5) return { ok: false, message: 'すでに最大レベル(Lv.5)です。' };

  const { lord, magistrate } = getCastleOfficers(save, castle.id);
  let costMult = 1;
  if (lord) costMult *= WARLORD_TRAITS[lord.traitId].devCostMult;
  if (magistrate) costMult *= WARLORD_TRAITS[magistrate.traitId].devCostMult;

  const costFunds = Math.round((220 + curLv * 110) * costMult);
  const costLabor = 1;
  if (save.funds < costFunds) return { ok: false, message: `資金が不足しています（必要: ${costFunds}）` };
  if (save.labor < costLabor) return { ok: false, message: '労力が不足しています（翌月回復）' };

  save.funds -= costFunds;
  save.labor -= costLabor;
  if (kind === 'agri') castle.agriLv += 1;
  else if (kind === 'comm') castle.commLv += 1;
  else {
    castle.milLv += 1;
    const inc = computeCastleMonthlyIncome(save, castle);
    castle.maxTroops = inc.maxTroops;
    castle.maxDefense = inc.maxDefense;
    castle.troops = Math.min(castle.maxTroops, castle.troops + 200);
  }
  const label = kind === 'agri' ? '農業郡' : kind === 'comm' ? '商業郡' : '軍備郡';
  pushWarlordLog(save, `${castle.name}の${label}を Lv.${curLv + 1} へ開発！`, 'good');
  return { ok: true, message: `${castle.name}の${label}が Lv.${curLv + 1} に上昇しました。` };
}

export function buildCastleFacility(
  save: WarlordSave,
  castleId: string,
  facilityId: WarlordFacilityId
): { ok: boolean; message: string } {
  const castle = getCastleById(save, castleId);
  if (!castle || castle.clanId !== 'kurogane') return { ok: false, message: '自領の城ではありません。' };
  if (castle.facilities.length >= 3) return { ok: false, message: '城下施設枠（最大3）が満杯です。' };
  if (castle.facilities.includes(facilityId)) return { ok: false, message: '同じ施設はすでに建設済みです。' };

  const spec = WARLORD_FACILITIES[facilityId];
  const { lord, magistrate } = getCastleOfficers(save, castle.id);
  let discount = 0;
  if (lord) discount += WARLORD_TRAITS[lord.traitId].facilityDiscount;
  if (magistrate) discount += WARLORD_TRAITS[magistrate.traitId].facilityDiscount;
  const costFunds = Math.round(spec.costFunds * Math.max(0.6, 1 - discount));

  if (save.funds < costFunds) return { ok: false, message: `資金が不足しています（必要: ${costFunds}）` };
  if (save.labor < spec.costLabor) return { ok: false, message: `労力が不足しています（必要: ${spec.costLabor}）` };

  save.funds -= costFunds;
  save.labor -= spec.costLabor;
  castle.facilities.push(facilityId);
  const inc = computeCastleMonthlyIncome(save, castle);
  castle.maxTroops = inc.maxTroops;
  castle.maxDefense = inc.maxDefense;
  castle.defense = Math.min(castle.maxDefense, castle.defense + spec.defenseBonus);
  pushWarlordLog(save, `${castle.name}に城下施設「${spec.name}」を建設！`, 'good');
  return { ok: true, message: `${spec.name}を建設しました。` };
}

export function levyCastleTroops(save: WarlordSave, castleId: string): { ok: boolean; message: string } {
  const castle = getCastleById(save, castleId);
  if (!castle || castle.clanId !== 'kurogane') return { ok: false, message: '自領の城ではありません。' };
  if (castle.troops >= castle.maxTroops) return { ok: false, message: 'すでに最大兵力です。' };
  const costFunds = 240;
  const costFood = 200;
  if (save.funds < costFunds || save.food < costFood || save.labor < 1) {
    return { ok: false, message: '資金240・兵糧200・労力1が必要です。' };
  }
  save.funds -= costFunds;
  save.food -= costFood;
  save.labor -= 1;
  const gained = Math.min(castle.maxTroops - castle.troops, 420);
  castle.troops += gained;
  pushWarlordLog(save, `${castle.name}で緊急徴兵を実施（兵力 +${gained}）。`, 'info');
  return { ok: true, message: `兵力 +${gained} を招集しました。` };
}

export function adoptProposal(save: WarlordSave, proposalId: string): { ok: boolean; message: string } {
  const idx = save.proposals.findIndex((p) => p.id === proposalId);
  if (idx < 0) return { ok: false, message: '具申が見つかりません。' };
  const p = save.proposals[idx];
  if (save.funds < p.costFunds) return { ok: false, message: `資金が不足しています（必要: ${p.costFunds}）` };
  if (save.labor < p.costLabor) return { ok: false, message: `労力が不足しています（必要: ${p.costLabor}）` };

  save.funds -= p.costFunds;
  save.labor -= p.costLabor;
  save.proposals.splice(idx, 1);

  if (p.kind === 'recruit_officer' && p.targetOfficerId) {
    const off = getOfficerById(save, p.targetOfficerId);
    if (off && off.clanId === null) {
      off.clanId = 'kurogane';
      off.role = 'unassigned';
      off.castleId = null;
      pushWarlordLog(save, `具申採用：${off.name}（${off.title}）を家臣として登用！`, 'good');
      return { ok: true, message: `${off.name}を登用しました！` };
    }
  } else if (p.kind === 'develop_district' && p.targetCastleId && p.districtKind) {
    const c = getCastleById(save, p.targetCastleId);
    if (c && c.clanId === 'kurogane') {
      if (p.districtKind === 'agri' && c.agriLv < 5) c.agriLv += 1;
      if (p.districtKind === 'comm' && c.commLv < 5) c.commLv += 1;
      if (p.districtKind === 'mil' && c.milLv < 5) {
        c.milLv += 1;
        const inc = computeCastleMonthlyIncome(save, c);
        c.maxTroops = inc.maxTroops;
        c.maxDefense = inc.maxDefense;
      }
      pushWarlordLog(save, `具申採用：${p.officerName}の進言により${c.name}の開発を進展！`, 'good');
      return { ok: true, message: `${c.name}の開発を完了しました！` };
    }
  } else if (p.kind === 'diplomacy_goodwill' && p.targetClanId) {
    const dip = save.diplomacy[p.targetClanId];
    if (dip) {
      dip.trust = Math.min(100, dip.trust + 22);
      if (dip.trust >= 35 && dip.relation === 'hostile') dip.relation = 'neutral';
      pushWarlordLog(save, `具申採用：${save.clans[p.targetClanId].name}へ特別親善（信用 +22）。`, 'good');
      return { ok: true, message: `${save.clans[p.targetClanId].name}との信用が +22 上昇！` };
    }
  } else if (p.kind === 'levy_troops' && p.targetCastleId) {
    const c = getCastleById(save, p.targetCastleId);
    if (c && c.clanId === 'kurogane') {
      const add = Math.min(c.maxTroops - c.troops, 450);
      c.troops += add;
      pushWarlordLog(save, `具申採用：${c.name}にて兵力 +${add} を緊急徴募！`, 'good');
      return { ok: true, message: `${c.name}の兵力が +${add} 増加しました！` };
    }
  }
  return { ok: true, message: '具申を実行しました。' };
}

export function dismissProposal(save: WarlordSave, proposalId: string): void {
  save.proposals = save.proposals.filter((p) => p.id !== proposalId);
}

export function toggleGoodwill(save: WarlordSave, clanId: WarlordClanId): { ok: boolean; message: string } {
  const dip = save.diplomacy[clanId];
  if (!dip || clanId === 'kurogane') return { ok: false, message: '対象外です。' };
  if (!dip.goodwillActive) {
    if (save.labor < 1) return { ok: false, message: '親善派遣には労力1が必要です。' };
    save.labor -= 1;
    dip.goodwillActive = true;
    pushWarlordLog(save, `${save.clans[clanId].name}へ親善使者を派遣開始（毎月資金120で信用上昇）。`, 'info');
    return { ok: true, message: '親善派遣を開始しました。' };
  }
  dip.goodwillActive = false;
  pushWarlordLog(save, `${save.clans[clanId].name}への親善派遣を終了。`, 'info');
  return { ok: true, message: '親善派遣を解除しました。' };
}

export function formAlliance(save: WarlordSave, clanId: WarlordClanId): { ok: boolean; message: string } {
  const dip = save.diplomacy[clanId];
  if (!dip || clanId === 'kurogane') return { ok: false, message: '対象外です。' };
  if (dip.allianceMonths > 0) return { ok: false, message: 'すでに同盟締結中です。' };
  if (dip.trust < 60) return { ok: false, message: '同盟締結には信用60が必要です。' };
  dip.trust -= 60;
  dip.allianceMonths = 12;
  dip.relation = 'ally';
  pushWarlordLog(save, `${save.clans[clanId].name}と12ヶ月間の同盟を締結！`, 'good');
  return { ok: true, message: `${save.clans[clanId].name}と同盟を結びました！` };
}

export function requestReinforcements(save: WarlordSave, clanId: WarlordClanId): { ok: boolean; message: string } {
  const dip = save.diplomacy[clanId];
  if (!dip || clanId === 'kurogane') return { ok: false, message: '対象外です。' };
  if (dip.allianceMonths <= 0) return { ok: false, message: '援軍要請は同盟勢力にのみ可能です。' };
  if (dip.trust < 30) return { ok: false, message: '援軍要請には信用30が必要です。' };
  dip.trust -= 30;
  save.reinforcementPool = Math.min(1800, save.reinforcementPool + 600);
  pushWarlordLog(save, `${save.clans[clanId].name}より援軍600兵を要請（次期合戦に自動参戦）。`, 'good');
  return { ok: true, message: '同盟援軍 +600兵 を確保しました！' };
}

export function negotiateTruce(save: WarlordSave, clanId: WarlordClanId): { ok: boolean; message: string } {
  const dip = save.diplomacy[clanId];
  if (!dip || clanId === 'kurogane') return { ok: false, message: '対象外です。' };
  if (dip.allianceMonths > 0) return { ok: false, message: '同盟中です。' };
  if (dip.trust < 40) return { ok: false, message: '停戦交渉には信用40が必要です。' };
  dip.trust -= 40;
  dip.truceMonths = 8;
  dip.relation = 'truce';
  pushWarlordLog(save, `${save.clans[clanId].name}と8ヶ月間の停戦協定を締結。`, 'good');
  return { ok: true, message: '8ヶ月間の停戦を締結しました。' };
}

export function launchMarch(
  save: WarlordSave,
  fromCastleId: string,
  toCastleId: string,
  officerIds: string[],
  troopAmount: number
): { ok: boolean; message: string } {
  const from = getCastleById(save, fromCastleId);
  const to = getCastleById(save, toCastleId);
  if (!from || !to) return { ok: false, message: '城が見つかりません。' };
  if (from.clanId !== 'kurogane') return { ok: false, message: '自領の城から出陣してください。' };
  if (!from.neighbors.includes(to.id)) return { ok: false, message: '隣接する城へのみ直接出陣できます。' };
  if (to.clanId !== 'kurogane') {
    const dip = save.diplomacy[to.clanId];
    if (dip.allianceMonths > 0) return { ok: false, message: '同盟勢力の城には攻撃できません。' };
    if (dip.truceMonths > 0) return { ok: false, message: '停戦中の勢力には攻撃できません。' };
  }
  if (officerIds.length === 0) return { ok: false, message: '出陣武将を1名以上選択してください。' };
  const troops = Math.max(200, Math.min(from.troops - 100, Math.round(troopAmount)));
  if (from.troops < 300 || troops < 200) {
    return { ok: false, message: '出陣に必要な兵力が不足しています（城に最低100兵残す必要あり）。' };
  }
  const foodCost = Math.round(troops * 0.25);
  if (save.food < foodCost) {
    return { ok: false, message: `行軍兵糧が不足しています（必要: ${foodCost}）` };
  }

  from.troops -= troops;
  save.food -= foodCost;

  let speedMult = 1;
  let morale = 82;
  for (const oid of officerIds) {
    const o = getOfficerById(save, oid);
    if (!o) continue;
    const t = WARLORD_TRAITS[o.traitId];
    speedMult = Math.max(speedMult, t.speedMult);
    if (o.traitId === 'fierce_blade') morale = Math.min(100, morale + 10);
    if (o.isDaimyo) morale = Math.min(100, morale + 8);
  }

  const army: WarlordArmy = {
    id: `army_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    clanId: 'kurogane',
    fromCastleId: from.id,
    toCastleId: to.id,
    officerIds: [...officerIds],
    troops,
    maxTroops: troops,
    morale,
    progress: 0,
    speed: 0.28 * speedMult,
    isReinforced: save.reinforcementPool > 0 && to.clanId !== 'kurogane',
  };
  save.armies.push(army);
  const leader = getOfficerById(save, officerIds[0])?.name ?? '部隊';
  const grandTag = officerIds.length >= 2 && officerIds.some((id) => getOfficerById(save, id)?.isDaimyo) ? '【大合戦編成】' : '';
  pushWarlordLog(save, `${grandTag}${leader}隊（${troops}兵）が${from.name}より${to.name}へ出陣！`, 'battle');
  return { ok: true, message: `${to.name}へ出陣しました！` };
}

function processWarlordMonth(save: WarlordSave): void {
  save.month += 1;
  if (save.month > 12) {
    save.month = 1;
    save.year += 1;
  }

  const summary = computePlayerMonthlySummary(save);
  save.funds = Math.max(0, save.funds + summary.netFunds);
  save.food = Math.max(0, save.food + summary.netFood);
  save.maxLabor = summary.maxLabor;
  save.labor = save.maxLabor;

  // Recover castle troops & defense
  for (const c of save.castles) {
    const inc = computeCastleMonthlyIncome(save, c);
    c.maxTroops = inc.maxTroops;
    c.maxDefense = inc.maxDefense;
    const regen = Math.round(90 + c.milLv * 35);
    c.troops = Math.min(c.maxTroops, c.troops + regen);
    c.defense = Math.min(c.maxDefense, c.defense + 60);
  }

  // Diplomacy progression
  const bestInt = Math.max(
    60,
    ...save.officers.filter((o) => o.clanId === 'kurogane').map((o) => o.intellect)
  );
  const hasStratagem = save.officers.some(
    (o) => o.clanId === 'kurogane' && o.traitId === 'stratagem'
  );
  for (const dip of Object.values(save.diplomacy)) {
    if (dip.clanId === 'kurogane') continue;
    if (dip.goodwillActive) {
      if (save.funds >= 120) {
        const gain = Math.round((8 + (bestInt - 60) * 0.14) * (hasStratagem ? 1.3 : 1));
        dip.trust = Math.min(100, dip.trust + gain);
        if (dip.trust >= 35 && dip.relation === 'hostile') dip.relation = 'neutral';
      } else {
        dip.goodwillActive = false;
      }
    }
    if (dip.allianceMonths > 0) {
      dip.allianceMonths -= 1;
      if (dip.allianceMonths === 0) {
        dip.relation = 'neutral';
        pushWarlordLog(save, `${save.clans[dip.clanId].name}との同盟期限が満了しました。`, 'warn');
      }
    }
    if (dip.truceMonths > 0) {
      dip.truceMonths -= 1;
      if (dip.truceMonths === 0 && dip.allianceMonths === 0) {
        dip.relation = 'neutral';
      }
    }
  }

  // Rival Clan AI: occasional domain growth & march
  const rivalIds: WarlordClanId[] = ['akaboshi', 'soukai', 'shiramine', 'koujin'];
  for (const cid of rivalIds) {
    const owned = save.castles.filter((c) => c.clanId === cid);
    if (owned.length === 0) continue;
    // Slight AI troop buildup
    const home = owned[Math.floor(Math.random() * owned.length)];
    home.troops = Math.min(home.maxTroops, home.troops + 110);

    // Occasional AI attack (only if no army already marching for this clan)
    const hasActiveMarch = save.armies.some((a) => a.clanId === cid);
    if (!hasActiveMarch && home.troops >= 1150 && Math.random() < 0.24) {
      const targets = home.neighbors
        .map((nid) => getCastleById(save, nid))
        .filter((t): t is WarlordCastle => {
          if (!t || t.clanId === cid) return false;
          if (t.clanId === 'kurogane') {
            const d = save.diplomacy[cid];
            if (d.allianceMonths > 0 || d.truceMonths > 0) return false;
          }
          return true;
        });
      if (targets.length > 0) {
        const target = targets[Math.floor(Math.random() * targets.length)];
        const sendTroops = Math.round(home.troops * 0.58);
        home.troops -= sendTroops;
        const clanOffs = save.officers.filter((o) => o.clanId === cid).map((o) => o.id);
        save.armies.push({
          id: `ai_army_${Date.now()}_${Math.floor(Math.random() * 999)}`,
          clanId: cid,
          fromCastleId: home.id,
          toCastleId: target.id,
          officerIds: clanOffs.slice(0, 2),
          troops: sendTroops,
          maxTroops: sendTroops,
          morale: 80,
          progress: 0,
          speed: 0.21,
        });
        if (target.clanId === 'kurogane') {
          pushWarlordLog(
            save,
            `警告！${save.clans[cid].name}（${sendTroops}兵）が${target.name}へ進軍開始！`,
            'warn'
          );
        }
      }
    }
  }

  // Refresh AI Vassal Proposals
  save.proposals = generateVassalProposals(save);
}

export function tickWarlordRealTime(save: WarlordSave, dtSec: number): {
  monthChanged: boolean;
  battleTriggered: boolean;
} {
  if (save.pendingBattle || save.unified) {
    return { monthChanged: false, battleTriggered: false };
  }

  let monthChanged = false;
  let battleTriggered = false;

  // 1 month = ~4.2 seconds at 1x
  save.dayProgress += dtSec / 4.2;
  if (save.dayProgress >= 1) {
    save.dayProgress -= 1;
    processWarlordMonth(save);
    monthChanged = true;
  }

  // Move marching armies
  for (let i = save.armies.length - 1; i >= 0; i--) {
    const army = save.armies[i];
    army.progress = Math.min(1, army.progress + army.speed * dtSec);

    if (army.progress >= 1) {
      const target = getCastleById(save, army.toCastleId);
      if (!target) {
        save.armies.splice(i, 1);
        continue;
      }

      // Friendly transfer / reinforcement
      if (target.clanId === army.clanId) {
        target.troops = Math.min(target.maxTroops, target.troops + army.troops);
        if (army.clanId === 'kurogane') {
          pushWarlordLog(save, `${target.name}へ増援 ${army.troops}兵 が到着。`, 'info');
        }
        save.armies.splice(i, 1);
        continue;
      }

      // Player attacking enemy castle OR enemy attacking player castle
      if (army.clanId === 'kurogane' || target.clanId === 'kurogane') {
        const playerIsAttacker = army.clanId === 'kurogane';
        const enemyClanId = playerIsAttacker ? target.clanId : army.clanId;
        const defenderOfficers = save.officers
          .filter((o) => o.clanId === target.clanId && (o.castleId === target.id || o.isDaimyo))
          .map((o) => o.id);
        const fallbackDef = save.officers.filter((o) => o.clanId === target.clanId).slice(0, 2).map((o) => o.id);
        const defIds = defenderOfficers.length > 0 ? defenderOfficers : fallbackDef;

        const playerOfficerIds = playerIsAttacker ? army.officerIds : defIds;
        const enemyOfficerIds = playerIsAttacker ? defIds : army.officerIds;
        const reinTroops = playerIsAttacker && army.isReinforced ? save.reinforcementPool : 0;
        if (reinTroops > 0) save.reinforcementPool = 0;

        const isGrandBattle =
          playerOfficerIds.length >= 2 &&
          playerOfficerIds.some((oid) => getOfficerById(save, oid)?.isDaimyo);

        save.pendingBattle = {
          id: `bat_${Date.now()}`,
          kind: playerIsAttacker ? 'siege' : 'defense',
          castleId: target.id,
          castleName: target.name,
          mapId: target.mapId,
          attackerClanId: army.clanId,
          defenderClanId: target.clanId,
          attackerArmyId: army.id,
          playerIsAttacker,
          playerOfficerIds,
          enemyOfficerIds,
          playerTroops: (playerIsAttacker ? army.troops : target.troops) + reinTroops,
          enemyTroops: playerIsAttacker ? target.troops : army.troops,
          playerMorale: playerIsAttacker ? army.morale : 85,
          enemyMorale: playerIsAttacker ? 82 : army.morale,
          isGrandBattle,
          allyReinforcementTroops: reinTroops,
        };
        battleTriggered = true;
        break;
      } else {
        // AI vs AI auto resolution
        const atkPow = army.troops * (0.9 + Math.random() * 0.25);
        const defPow = target.troops * 1.1;
        if (atkPow > defPow) {
          const prevClan = save.clans[target.clanId].name;
          target.clanId = army.clanId;
          target.troops = Math.max(300, Math.round(army.troops * 0.55));
          pushWarlordLog(
            save,
            `${save.clans[army.clanId].name}が${prevClan}の${target.name}を攻略！`,
            'info'
          );
        } else {
          target.troops = Math.max(250, Math.round(target.troops * 0.65));
        }
        save.armies.splice(i, 1);
      }
    }
  }

  return { monthChanged, battleTriggered };
}

export function initTacticalCommandBattle(battle: WarlordPendingBattle): WarlordTacticalState {
  const st: WarlordTacticalState = {
    turn: 1,
    maxTurns: 3,
    allyTroops: battle.playerTroops,
    enemyTroops: battle.enemyTroops,
    allyMorale: battle.playerMorale,
    enemyMorale: battle.enemyMorale,
    logs: [
      `【開戦】${battle.castleName}にて${battle.kind === 'siege' ? '攻城決戦' : '防衛決戦'}が開幕！（全3ターン采配）`,
    ],
    finished: false,
    victory: false,
  };
  battle.tactical = st;
  return st;
}

export function stepTacticalCommandBattle(
  save: WarlordSave,
  battle: WarlordPendingBattle,
  tactic: WarlordTacticId
): WarlordTacticalState {
  const st = battle.tactical ?? initTacticalCommandBattle(battle);
  if (st.finished) return st;

  const pOffs = battle.playerOfficerIds
    .map((id) => getOfficerById(save, id))
    .filter((o): o is WarlordOfficer => Boolean(o));
  const avgLead = pOffs.reduce((a, o) => a + o.leadership, 0) / Math.max(1, pOffs.length);
  const avgVal = pOffs.reduce((a, o) => a + o.valor, 0) / Math.max(1, pOffs.length);
  const avgInt = pOffs.reduce((a, o) => a + o.intellect, 0) / Math.max(1, pOffs.length);
  const flankBonus = pOffs.reduce((a, o) => a + WARLORD_TRAITS[o.traitId].flankBonus, 0);

  const enemyTactics: WarlordTacticId[] = ['charge', 'flank', 'barrage', 'fortify'];
  const enemyTactic = enemyTactics[Math.floor(Math.random() * enemyTactics.length)];

  let atkMult = 1.0;
  let defMult = 1.0;
  let moraleHit = 18;
  let tacticLabel = '正面突破';

  if (tactic === 'charge') {
    tacticLabel = '正面突破';
    atkMult = 1.18 + (avgVal - 60) * 0.005;
    defMult = 0.88;
    moraleHit = 20;
    if (enemyTactic === 'barrage') atkMult += 0.22;
  } else if (tactic === 'flank') {
    tacticLabel = '側面挟撃';
    atkMult = 1.14 + (avgInt - 60) * 0.005 + flankBonus;
    moraleHit = 30 + Math.round(flankBonus * 28);
    if (enemyTactic === 'fortify' || enemyTactic === 'charge') {
      atkMult += 0.2;
      moraleHit += 10;
    }
  } else if (tactic === 'barrage') {
    tacticLabel = '一斉砲撃';
    atkMult = 1.2 + (avgLead - 60) * 0.004;
    defMult = 1.04;
    moraleHit = 22;
  } else {
    tacticLabel = '鉄壁防御';
    atkMult = 0.86;
    defMult = 1.38;
    moraleHit = 14;
    st.allyMorale = Math.min(100, st.allyMorale + 10);
  }

  if (battle.isGrandBattle) {
    atkMult += 0.14;
    moraleHit += 8;
  }

  const enemyDmg = Math.max(
    90,
    Math.round(st.allyTroops * 0.24 * atkMult * (0.92 + Math.random() * 0.18))
  );
  const allyDmg = Math.max(
    60,
    Math.round((st.enemyTroops * 0.21) / defMult * (0.9 + Math.random() * 0.2))
  );

  st.enemyTroops = Math.max(0, st.enemyTroops - enemyDmg);
  st.allyTroops = Math.max(0, st.allyTroops - allyDmg);
  st.enemyMorale = Math.max(0, st.enemyMorale - moraleHit);
  st.allyMorale = Math.max(0, st.allyMorale - Math.round(14 / defMult));

  st.logs.unshift(
    `第${st.turn}ターン【${tacticLabel}】: 敵へ${enemyDmg}損害・敵士気-${moraleHit} ／ 味方損害${allyDmg}`
  );

  if (st.enemyTroops <= 0 || st.enemyMorale <= 0) {
    st.finished = true;
    st.victory = true;
    st.logs.unshift('★ 敵軍の士気が崩壊！我が軍の大勝利！');
  } else if (st.allyTroops <= 0 || st.allyMorale <= 0) {
    st.finished = true;
    st.victory = false;
    st.logs.unshift('× 我が軍の戦線が崩壊…撤退を余儀なくされた。');
  } else if (st.turn >= st.maxTurns) {
    st.finished = true;
    st.victory = st.allyTroops + st.allyMorale * 8 >= st.enemyTroops + st.enemyMorale * 8;
    st.logs.unshift(
      st.victory
        ? '★ 最終判定：戦場優勢により我が軍の勝利！'
        : '× 最終判定：敵軍優勢のため撤退。'
    );
  } else {
    st.turn += 1;
  }

  return st;
}

export function applyWarlordBattleOutcome(
  save: WarlordSave,
  battle: WarlordPendingBattle,
  victory: boolean,
  survivingAllyRatio = 0.72
): string {
  const castle = getCastleById(save, battle.castleId);
  // Remove attacking army
  save.armies = save.armies.filter((a) => a.id !== battle.attackerArmyId);
  save.pendingBattle = null;

  const clampedRatio = Math.max(0.2, Math.min(0.95, survivingAllyRatio));
  const survivingPlayerTroops = Math.max(250, Math.round(battle.playerTroops * clampedRatio));

  let summary = '';
  if (victory) {
    save.battlesWon += 1;
    if (battle.playerIsAttacker && castle) {
      const prevClan = save.clans[castle.clanId]?.name ?? '敵勢力';
      castle.clanId = 'kurogane';
      castle.troops = Math.min(castle.maxTroops, survivingPlayerTroops);
      castle.defense = Math.round(castle.maxDefense * 0.75);
      // Capture enemy officers in that castle if their clan lost its last castle
      const prevClanLeft = save.castles.some((c) => c.clanId === battle.defenderClanId);
      const spoils = 350 + castle.commLv * 80;
      save.funds += spoils;
      save.food += 300;
      summary = `${castle.name}を${prevClan}より奪取！ 戦利資金 +${spoils}・兵糧 +300`;
      if (!prevClanLeft) {
        summary += `（${prevClan}は滅亡！）`;
      }
      pushWarlordLog(save, summary, 'good');
    } else if (castle) {
      castle.troops = Math.min(castle.maxTroops, survivingPlayerTroops);
      save.funds += 220;
      summary = `${castle.name}の防衛戦に勝利！ 敵軍を撃退（報奨資金 +220）。`;
      pushWarlordLog(save, summary, 'good');
    }
  } else {
    save.battlesLost += 1;
    if (battle.playerIsAttacker && castle) {
      castle.troops = Math.max(300, Math.round(battle.enemyTroops * 0.65));
      // Return remnants to home castle
      const home = getPlayerCastles(save)[0];
      if (home) {
        home.troops = Math.min(home.maxTroops, home.troops + Math.round(battle.playerTroops * 0.3));
      }
      summary = `${castle.name}攻略に失敗…残存部隊は本領へ撤収した。`;
      pushWarlordLog(save, summary, 'warn');
    } else if (castle) {
      castle.clanId = battle.attackerClanId;
      castle.troops = Math.max(400, Math.round(battle.enemyTroops * 0.65));
      // Unassign player officers from lost castle
      for (const o of save.officers) {
        if (o.clanId === 'kurogane' && o.castleId === castle.id) {
          o.castleId = null;
          o.role = 'unassigned';
        }
      }
      summary = `無念…${castle.name}が${save.clans[battle.attackerClanId].name}の手に落ちた！`;
      pushWarlordLog(save, summary, 'warn');
    }
  }

  // Check unification victory
  if (getPlayerCastles(save).length >= save.castles.length) {
    save.unified = true;
    pushWarlordLog(save, '★ 鉄環列島・全10城を統一！黒鉄家の覇道が成し遂げられた！', 'good');
  }

  return summary;
}

// ============================================================================
// 3D Real-Time Tactical Skirmish Plugin (WarlordBattlePlugin)
// ============================================================================

interface WarlordCaptureNode {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  progress: number; // 0..100
  captured: boolean;
  ringMesh: THREE.Mesh;
  fillMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  outpostGroup: THREE.Group;
  addedColliders: AABB[];
}

export class WarlordBattlePlugin implements BattleModePlugin {
  public readonly modeId = 'warlord' as const;
  public readonly modeName = '領国覇道・3Dリアルタイム合戦';
  public readonly leadCallsign = '黒鉄本陣';
  public readonly wingmanCallsign = '旗本直衛';
  public readonly disableStoryPursuit = true;
  public readonly supportBoundaryWithdrawal = true;

  private readonly save: WarlordSave;
  private readonly battle: WarlordPendingBattle;
  private captureNodes: WarlordCaptureNode[] = [];
  private enemyKills = 0;

  constructor(save: WarlordSave, battle: WarlordPendingBattle) {
    this.save = save;
    this.battle = battle;
  }

  public onMissionStart(ctx: BattlePluginContext): void {
    ctx.setBackupWalkerCount(2);
    const pPos = ctx.getPlayerPos();

    // Build 2 strategic waypoints (要所) in the 3D battlefield
    const nodeCoords: Array<{ label: string; x: number; z: number }> = [
      { label: `${this.battle.castleName}・前哨要所`, x: -34, z: 58 },
      { label: `${this.battle.castleName}・本丸城門`, x: 24, z: -26 },
    ];

    this.captureNodes = nodeCoords.map((nc, idx) => {
      const y = ctx.getFloorHeightAt(nc.x, nc.z, 0, 2);
      const radius = 16;
      const ringGeo = new THREE.RingGeometry(radius - 0.8, radius, 40);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf0b65a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(nc.x, y + 0.18, nc.z);
      ctx.scene.add(ringMesh);

      const fillGeo = new THREE.CircleGeometry(radius - 1, 32);
      fillGeo.rotateX(-Math.PI / 2);
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xd9963b,
        transparent: true,
        opacity: 0.18,
      });
      const fillMesh = new THREE.Mesh(fillGeo, fillMat);
      fillMesh.position.set(nc.x, y + 0.12, nc.z);
      ctx.scene.add(fillMesh);

      const beaconGeo = new THREE.CylinderGeometry(0.45, 0.9, 28, 12, 1, true);
      const beaconMat = new THREE.MeshBasicMaterial({
        color: 0xf0b65a,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
      });
      const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.position.set(nc.x, y + 14, nc.z);
      ctx.scene.add(beaconMesh);

      const outpost = buildCapturePointOutpost(ctx.world, nc.x, nc.z, y, idx, ctx.currentMapId);
      ctx.scene.add(outpost.group);

      return {
        id: `wl_node_${idx}`,
        label: nc.label,
        x: nc.x,
        z: nc.z,
        radius,
        progress: 0,
        captured: false,
        ringMesh,
        fillMesh,
        beaconMesh,
        outpostGroup: outpost.group,
        addedColliders: outpost.addedColliders,
      };
    });

    // Spawn allied officer squads (scaled by player officers & troops)
    const allyOfficers = this.battle.playerOfficerIds
      .map((id) => getOfficerById(this.save, id))
      .filter((o): o is WarlordOfficer => Boolean(o));

    const allyCount = Math.max(2, Math.min(6, allyOfficers.length + (this.battle.allyReinforcementTroops > 0 ? 2 : 1)));
    for (let i = 0; i < allyCount; i++) {
      const off = allyOfficers[i % Math.max(1, allyOfficers.length)];
      const trait = off ? WARLORD_TRAITS[off.traitId] : WARLORD_TRAITS.iron_wall;
      const unitInfo = off ? WARLORD_UNIT_LABELS[off.unitType] : WARLORD_UNIT_LABELS.rifle;
      const offsetX = (i - (allyCount - 1) / 2) * 14;
      ctx.spawnAllyUnit({
        unitUid: `wl_ally_${i}`,
        name: off ? `${off.name}隊` : `黒鉄旗本隊${i + 1}`,
        role: unitInfo.role,
        x: pPos.x + offsetX,
        z: pPos.z - 12 - (i % 2) * 8,
        hpRatio: trait.hpMult * (1 + (off?.leadership ?? 70) / 300),
        firepowerMult: trait.dmgMult * (1 + (off?.valor ?? 70) / 320),
        speedMult: trait.speedMult,
        goalX: this.captureNodes[0].x,
        goalZ: this.captureNodes[0].z,
      });
    }

    // Spawn enemy clan garrison & officers
    const enemyOfficers = this.battle.enemyOfficerIds
      .map((id) => getOfficerById(this.save, id))
      .filter((o): o is WarlordOfficer => Boolean(o));
    const enemyClan = this.save.clans[this.battle.playerIsAttacker ? this.battle.defenderClanId : this.battle.attackerClanId];
    const enemyCount = Math.max(4, Math.min(9, Math.round(this.battle.enemyTroops / 260) + 2));

    for (let i = 0; i < enemyCount; i++) {
      const off = enemyOfficers[i % Math.max(1, enemyOfficers.length)];
      const node = this.captureNodes[i < Math.ceil(enemyCount / 2) ? 0 : 1];
      const angle = (i / enemyCount) * Math.PI * 2;
      const ex = node.x + Math.cos(angle) * (14 + (i % 3) * 8);
      const ez = node.z + Math.sin(angle) * (14 + (i % 3) * 8);
      const role: EnemyArchetypeRole =
        i === enemyCount - 1
          ? 'heavy'
          : off
          ? WARLORD_UNIT_LABELS[off.unitType].role
          : i % 3 === 0
          ? 'tank'
          : 'trooper';
      ctx.spawnEnemy(ex, ez, node.x, node.z, role, true, undefined, {
        customLabel: i === enemyCount - 1 && off ? `${enemyClan.shortName}総大将 ${off.name}` : `${enemyClan.shortName}軍`,
        hpMult: i === enemyCount - 1 ? 1.35 : 0.95,
        damageMult: 0.9,
      });
    }

    ctx.setPhaseBanner(
      `${this.battle.castleName} ${this.battle.kind === 'siege' ? '攻城合戦' : '防衛合戦'} 開戦！`,
      4.5,
      'phase'
    );
    ctx.setRadioMessage(
      `${this.battle.castleName}の要所2箇所を制圧、または敵軍を撃滅せよ！味方武将隊と連携して突破せよ！`
    );
  }

  public onStep(ctx: BattlePluginContext, dt: number): void {
    const pPos = ctx.getPlayerPos();
    const allies = ctx.getAllyUnits();
    const enemies = ctx.getEnemies();

    let nextTarget: WarlordCaptureNode | null = null;
    for (const node of this.captureNodes) {
      if (node.captured) continue;
      if (!nextTarget) nextTarget = node;

      const playerIn = Math.hypot(pPos.x - node.x, pPos.z - node.z) <= node.radius + 3;
      const alliesIn = allies.filter(
        (a) => a.alive && !a.evacuated && Math.hypot(a.x - node.x, a.z - node.z) <= node.radius + 4
      ).length;
      const enemiesIn = enemies.filter(
        (e) => e.alive && Math.hypot(e.x - node.x, e.z - node.z) <= node.radius + 5
      ).length;

      if ((playerIn || alliesIn > 0) && enemiesIn === 0) {
        const rate = (playerIn ? 18 : 0) + alliesIn * 9;
        node.progress = Math.min(100, node.progress + rate * dt);
        if (node.progress >= 100) {
          node.captured = true;
          (node.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(0x8ac478);
          (node.fillMesh.material as THREE.MeshBasicMaterial).color.setHex(0x8ac478);
          (node.beaconMesh.material as THREE.MeshBasicMaterial).color.setHex(0x8ac478);
          ctx.setPhaseBanner(`要所確保：${node.label}`, 3.0, 'clear');
          ctx.playPickup?.();
        }
      }
      const scale = 0.2 + (node.progress / 100) * 0.8;
      node.fillMesh.scale.set(scale, scale, 1);
    }

    if (nextTarget) {
      ctx.setAllyAdvanceGoal(nextTarget.x, nextTarget.z);
    }
  }

  public onEnemyKilled(_ctx: BattlePluginContext, _info: { role: EnemyArchetypeRole; isAce: boolean }): void {
    this.enemyKills += 1;
  }

  public evaluateObjectives(ctx: BattlePluginContext): BattleObjectiveEvaluation {
    const aliveEnemies = ctx.getEnemies().filter((e) => e.alive).length;
    const totalEnemies = ctx.getEnemies().length;
    const capturedCount = this.captureNodes.filter((n) => n.captured).length;
    const allNodesCaptured = this.captureNodes.length > 0 && capturedCount >= this.captureNodes.length;
    const allEnemiesDown = totalEnemies > 0 && aliveEnemies === 0;
    const allMet = allNodesCaptured || allEnemiesDown;

    const items: ObjectiveCheckItem[] = this.captureNodes.map((n) => ({
      label: n.label,
      done: n.captured,
      progressText: n.captured ? '制圧済' : `${Math.round(n.progress)}%`,
    }));
    items.push({
      label: '敵本陣・守備隊撃破',
      done: allEnemiesDown,
      progressText: `残敵 ${aliveEnemies}/${totalEnemies}機`,
    });

    return {
      allMet,
      summary: `${this.battle.castleName}の要所全確保、または敵軍全滅で勝利`,
      missionTypeLabel: '領国覇道・3D合戦',
      items,
      metricLabel: '要所制圧 / 残敵',
      metricValue: `${capturedCount}/${this.captureNodes.length} ・ 残${aliveEnemies}機`,
    };
  }

  public onBeforeHudUpdate(
    ctx: BattlePluginContext,
    project: (wx: number, wy: number, wz: number) => { sx: number; sy: number; inFront: boolean },
    clampEdge: (sx: number, sy: number, inFront: boolean) => { mx: number; my: number; offscreen: boolean },
    worldMarkers: WorldMarkerItem[],
    compassTargets: CompassTargetItem[]
  ): void {
    const pPos = ctx.getPlayerPos();
    for (const n of this.captureNodes) {
      if (n.captured) continue;
      const dist = Math.round(Math.hypot(n.x - pPos.x, n.z - pPos.z));
      const { sx, sy, inFront } = project(n.x, 11, n.z);
      const { mx, my, offscreen } = clampEdge(sx, sy, inFront);
      worldMarkers.push({
        kind: 'target',
        label: `◆ ${n.label} (${Math.round(n.progress)}%)`,
        dist,
        x: mx,
        y: my,
        color: '#f0b65a',
        offscreen,
        hpPct: Math.round(n.progress),
      });
      compassTargets.push({
        shortTag: n.label.split('・')[1] ?? '要所',
        x: n.x,
        z: n.z,
        color: '#f0b65a',
        isPriority: true,
      });
    }
  }

  public resolveAutoBattleOutcome(
    ctx: BattlePluginContext,
    _reason: 'withdrawal' | 'out_of_units'
  ): { cleared: boolean; label: string; summary: string } {
    const aliveAllies = ctx.getAllyUnits().filter((a) => a.alive).length;
    const aliveEnemies = ctx.getEnemies().filter((e) => e.alive).length;
    const cleared = aliveAllies > aliveEnemies || this.captureNodes.every((n) => n.captured);
    return {
      cleared,
      label: cleared ? '合戦勝利' : '戦線撤退',
      summary: cleared ? '優勢判定により勝利を収めた！' : '戦線維持困難のため撤退した。',
    };
  }

  public onDebugCompleteObjective(): void {
    for (const n of this.captureNodes) {
      n.progress = 100;
      n.captured = true;
    }
  }

  public onMissionEnd(ctx: BattlePluginContext, _cleared: boolean): Record<string, unknown> {
    const allies = ctx.getAllyUnits();
    const aliveAllies = allies.filter((a) => a.alive).length;
    const ratio = allies.length > 0 ? Math.max(0.35, aliveAllies / allies.length) : 0.7;
    return {
      survivingAllyRatio: ratio,
      enemyKills: this.enemyKills,
    };
  }

  public cleanup(ctx: BattlePluginContext): void {
    for (const n of this.captureNodes) {
      ctx.scene.remove(n.ringMesh);
      ctx.scene.remove(n.fillMesh);
      ctx.scene.remove(n.beaconMesh);
      ctx.scene.remove(n.outpostGroup);
      n.ringMesh.geometry.dispose();
      n.fillMesh.geometry.dispose();
      n.beaconMesh.geometry.dispose();
      for (const box of n.addedColliders) {
        const idx = ctx.world.colliders.indexOf(box);
        if (idx >= 0) ctx.world.colliders.splice(idx, 1);
      }
    }
    this.captureNodes = [];
  }
}

// ============================================================================
// Persistent Save / Load (Independent Storage Key)
// ============================================================================

function sanitizeWarlordSave(raw: unknown): WarlordSave {
  if (!raw || typeof raw !== 'object') return createDefaultWarlordSave();
  const r = raw as Partial<WarlordSave>;
  if (
    typeof r.year !== 'number' ||
    typeof r.month !== 'number' ||
    !Array.isArray(r.castles) ||
    r.castles.length < 8 ||
    !Array.isArray(r.officers) ||
    !r.clans ||
    !r.diplomacy
  ) {
    return createDefaultWarlordSave();
  }
  const def = createDefaultWarlordSave();
  return {
    ...def,
    ...r,
    pendingBattle: r.pendingBattle ?? null,
    armies: Array.isArray(r.armies) ? r.armies : [],
    proposals: Array.isArray(r.proposals) ? r.proposals : [],
    logs: Array.isArray(r.logs) ? r.logs : def.logs,
  };
}

export async function loadWarlordSave(): Promise<WarlordSave> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<WarlordSave>(WARLORD_SAVE_KEY),
        new Promise<null>((res) => setTimeout(() => res(null), 1200)),
      ]);
      if (val) {
        return sanitizeWarlordSave(val);
      }
    } catch {
      // Fallback below
    }
  }
  try {
    const raw = window.localStorage.getItem(WARLORD_SAVE_KEY);
    if (raw) return sanitizeWarlordSave(JSON.parse(raw));
  } catch {
    const mem = memWarlordFallback.get(WARLORD_SAVE_KEY);
    if (mem) return sanitizeWarlordSave(mem);
  }
  return createDefaultWarlordSave();
}

export function persistWarlordSave(save: WarlordSave): void {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      void storage.set(WARLORD_SAVE_KEY, save);
    } catch {
      // Ignore
    }
  }
  try {
    window.localStorage.setItem(WARLORD_SAVE_KEY, JSON.stringify(save));
  } catch {
    memWarlordFallback.set(WARLORD_SAVE_KEY, JSON.parse(JSON.stringify(save)));
  }
}

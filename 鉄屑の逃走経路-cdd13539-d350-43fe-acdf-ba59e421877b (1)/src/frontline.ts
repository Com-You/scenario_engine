import * as THREE from 'three';
import {
  BattleModePlugin,
  BattleObjectiveEvaluation,
  BattlePluginContext,
} from './battle_plugin.js';
import {
  DefenseMissionConfig,
  EnemyArchetypeRole,
  getMapScenario,
  isValidMapId,
  MapId,
  ObjectiveCheckItem,
} from './types.js';
import { EnemyVariantId } from './story.js';
import { CompassTargetItem, WorldMarkerItem } from './hud.js';
import { AABB, buildCapturePointOutpost, resolveCircleAABB } from './world.js';
import { debugLog, debugLogThrottled, isDebugMode } from './debug_logger.js';

export type UnitClassId = 'recon' | 'trooper' | 'bruiser' | 'artillery' | 'heavy' | 'tank';
export type UnitModId = 'standard' | 'reactive_armor' | 'fire_control' | 'turbo_drive';
export type FrontlinePhase = 'prep' | 'war';
export type FrontlineMissionKind = 'capture' | 'armored_clash' | 'base_defense';

export const MAX_BACKUP_WALKERS = 5;

export interface UnitModSpec {
  id: UnitModId;
  name: string;
  shortTag: string;
  costFunds: number;
  costSupplies: number;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
  description: string;
}

export const UNIT_MODS: UnitModSpec[] = [
  {
    id: 'standard',
    name: '標準軍用仕様',
    shortTag: 'STD',
    costFunds: 0,
    costSupplies: 0,
    hpMult: 1.0,
    dmgMult: 1.0,
    speedMult: 1.0,
    description: 'NDC正規軍の標準仕様。バランス重視。',
  },
  {
    id: 'reactive_armor',
    name: '爆発反応装甲パッケージ',
    shortTag: 'ARM+',
    costFunds: 260,
    costSupplies: 14,
    hpMult: 1.32,
    dmgMult: 1.0,
    speedMult: 0.94,
    description: '装甲耐久 +32%。前線突破・基地防衛の壁役に最適。',
  },
  {
    id: 'fire_control',
    name: '精密射撃管制システム',
    shortTag: 'FCS+',
    costFunds: 300,
    costSupplies: 16,
    hpMult: 1.0,
    dmgMult: 1.28,
    speedMult: 1.0,
    description: '武装火力 +28%。砲撃機・戦車小隊の殲滅力を大幅強化。',
  },
  {
    id: 'turbo_drive',
    name: '高出力ターボ駆動系',
    shortTag: 'MOB+',
    costFunds: 240,
    costSupplies: 12,
    hpMult: 1.05,
    dmgMult: 1.05,
    speedMult: 1.24,
    description: '機動力 +24%・耐久/火力 +5%。拠点制圧と側面展開に有効。',
  },
];

export function getUnitModSpec(id: UnitModId): UnitModSpec {
  return UNIT_MODS.find((m) => m.id === id) ?? UNIT_MODS[0];
}

export interface UnitClassSpec {
  id: UnitClassId;
  name: string;
  code: string;
  roleLabel: string;
  isTank: boolean;
  recruitCost: number;
  supplyCost: number;
  personnelReq: number;
  maxHp: number;
  powerRating: number;
  description: string;
}

export const UNIT_CATALOG: UnitClassSpec[] = [
  {
    id: 'tank',
    name: 'M-42 グラナイト主力戦車',
    code: 'MBT-42',
    roleLabel: '主力戦車',
    isTank: true,
    recruitCost: 380,
    supplyCost: 15,
    personnelReq: 1,
    maxHp: 115,
    powerRating: 14,
    description: '低コストで量産可能な正規軍の主力戦車。榴弾砲による火力支援と装甲の壁として活躍。',
  },
  {
    id: 'recon',
    name: 'ハウンド・スカウト偵察機',
    code: 'WLK-R1',
    roleLabel: '偵察歩行機',
    isTank: false,
    recruitCost: 450,
    supplyCost: 15,
    personnelReq: 1,
    maxHp: 120,
    powerRating: 16,
    description: '高機動・側面奇襲用の軽量歩行機。拠点制圧の先行確保や敵砲兵の攪乱に最適。',
  },
  {
    id: 'trooper',
    name: 'アイアン・トルーパー量産機',
    code: 'WLK-T4',
    roleLabel: '量産歩行機',
    isTank: false,
    recruitCost: 520,
    supplyCost: 20,
    personnelReq: 1,
    maxHp: 155,
    powerRating: 20,
    description: 'NDC正規軍の標準歩行機。安定した機関砲火力と耐久で戦線を押し上げる主力。',
  },
  {
    id: 'bruiser',
    name: 'ブレイカー・ブル強襲機',
    code: 'WLK-B7',
    roleLabel: '強襲歩行機',
    isTank: false,
    recruitCost: 780,
    supplyCost: 28,
    personnelReq: 1,
    maxHp: 225,
    powerRating: 28,
    description: '前面装甲を強化した近中距離突破機。敵戦車小隊へ切り込む前衛の要。',
  },
  {
    id: 'artillery',
    name: 'ロング・バレル砲撃支援機',
    code: 'WLK-A5',
    roleLabel: '砲撃支援機',
    isTank: false,
    recruitCost: 880,
    supplyCost: 32,
    personnelReq: 1,
    maxHp: 175,
    powerRating: 30,
    description: '長射程榴弾キャノン搭載。後衛から敵集団と戦車群を爆風で粉砕する。',
  },
  {
    id: 'heavy',
    name: 'バスティオン重装歩行機',
    code: 'WLK-H9',
    roleLabel: '重装歩行機',
    isTank: false,
    recruitCost: 1200,
    supplyCost: 42,
    personnelReq: 1,
    maxHp: 330,
    powerRating: 40,
    description: '圧倒的な重装甲と大口径砲を誇る決戦型歩行機。基地防衛の最後の砦となる。',
  },
];

export function getUnitClassSpec(id: UnitClassId): UnitClassSpec {
  return UNIT_CATALOG.find((u) => u.id === id) ?? UNIT_CATALOG[0];
}

export interface SquadPilot {
  id: string;
  name: string;
  callsign: string;
  level: number; // 1..10
  xp: number;
  sorties: number;
}

export interface KiaRecord {
  name: string;
  callsign: string;
  level: number;
  unitCallsign: string;
  turn: number;
  battleTitle: string;
}

export function getPilotRankLabel(level: number): string {
  if (level >= 9) return '大尉';
  if (level >= 7) return '中尉';
  if (level >= 5) return '少尉';
  if (level >= 4) return '曹長';
  if (level >= 3) return '軍曹';
  if (level >= 2) return '伍長';
  return '上等兵';
}

export function getSquadPilotXpNeeded(level: number): number {
  return 80 + (level - 1) * 60;
}

const PILOT_NAMES_POOL = [
  'カイト・サトウ',
  'ミナ・タカハシ',
  'レオン・ハヤシ',
  'アヤメ・クドウ',
  'ハルト・ナカムラ',
  'セナ・モリタ',
  'リク・フジワラ',
  'ユイ・オガワ',
  'ソウタ・イシイ',
  'ノア・シラカワ',
  'ケンジ・オカダ',
  'サキ・ミヤザキ',
  'ダイチ・エンドウ',
  'レイナ・アオキ',
  'タケル・マエダ',
  'ハルカ・ニシダ',
];

const PILOT_CALLSIGNS_POOL = [
  'ファング',
  'ボルト',
  'スパロー',
  'アイアン',
  'コブラ',
  'ホーク',
  'ジャッカル',
  'リンクス',
  'ハンマー',
  'ダガー',
  'ヴァイパー',
  'レイヴン',
];

export function createSquadPilot(seq: number, level = 1): SquadPilot {
  const name = PILOT_NAMES_POOL[(seq - 1) % PILOT_NAMES_POOL.length];
  const cs = `${PILOT_CALLSIGNS_POOL[(seq - 1) % PILOT_CALLSIGNS_POOL.length]}-${String(seq).padStart(2, '0')}`;
  return {
    id: `p${seq}`,
    name,
    callsign: cs,
    level: Math.max(1, Math.min(10, level)),
    xp: 0,
    sorties: 0,
  };
}

export function grantSquadPilotXp(pilot: SquadPilot, amount: number): number {
  if (pilot.level >= 10) return 0;
  pilot.xp += amount;
  let gained = 0;
  while (pilot.level < 10) {
    const need = getSquadPilotXpNeeded(pilot.level);
    if (pilot.xp >= need) {
      pilot.xp -= need;
      pilot.level += 1;
      gained += 1;
    } else {
      break;
    }
  }
  return gained;
}

export interface StrategicUnit {
  uid: string;
  classId: UnitClassId;
  callsign: string;
  hpPct: number; // 0..100 (0 = 大破・要再建)
  modId: UnitModId;
  deployed: boolean;
  battles: number;
  pilot: SquadPilot | null; // null when pilot was KIA (permadeath) -> must recruit replacement!
}

export interface FrontlinePilotTraining {
  commandLevel: number; // 1..10
  gunneryLv: number;    // 0..5
  armorLv: number;      // 0..5
  tacticsLv: number;    // 0..5
  xp: number;
}

export interface EnemyFactionState {
  funds: number;
  supplies: number;
  personnel: number;
  reserveWalkers: number;
  reserveTanks: number;
  aggression: number; // 1..5
  lastActionSummary: string;
}

export type SubSectorOwner = 'ally' | 'enemy';

export interface FrontlineSubSector {
  id: string;
  code: string;
  name: string;
  owner: SubSectorOwner;
  missionKind: FrontlineMissionKind;
  missionLabel: string;
  threat: number; // 1..5
  enemyWalkers: number;
  enemyTanks: number;
  rewardFunds: number;
  rewardSupplies: number;
  briefing: string;
  posX: number; // 15..85 (% on base tactical schematic)
  posY: number; // 20..80 (% on base tactical schematic)
}

export interface FrontlineSector {
  id: MapId;
  name: string;
  code: string;
  missionKind: FrontlineMissionKind;
  missionLabel: string;
  control: number; // 0..100 (synced from subSectors owned/total)
  threat: number; // 1..5
  enemyWalkers: number;
  enemyTanks: number;
  rewardFunds: number;
  rewardSupplies: number;
  incomeFunds: number;
  incomeSupplies: number;
  briefing: string;
  mapX: number;
  mapY: number;
  subSectors: FrontlineSubSector[];
}

export interface BaseDefenseAlert {
  active: boolean;
  mapId: MapId;
  targetSectorName: string;
  targetSubSectorId?: string;
  targetSubSectorName?: string;
  title: string;
  threatLevel: number;
  enemyWalkers: number;
  enemyTanks: number;
  rewardFunds: number;
  rewardSupplies: number;
  turnsRemaining: number;
}

export interface FrontlineSave {
  schemaVersion: number;
  turn: number;
  phase: FrontlinePhase;
  funds: number;
  supplies: number;
  personnel: number;       // reserve unassigned pilots available to assign to empty units or new machines
  backupWalkers: number;   // 0..5 backup sub-units prepared at rear base for player re-boarding!
  hqLevel: number;         // 1..3
  hqIntegrity: number;     // 0..100
  maxUnitSlots: number;    // 8, 11, 14
  battlesWon: number;
  battlesLost: number;
  totalKills: number;
  nextUnitSeq: number;
  nextPilotSeq: number;
  selectedSectorId: MapId;
  selectedSubSectorId: string;
  pilotTraining: FrontlinePilotTraining;
  enemyFaction: EnemyFactionState;
  roster: StrategicUnit[];
  kiaMemorial: KiaRecord[];
  sectors: FrontlineSector[];
  baseDefenseAlert: BaseDefenseAlert | null;
  battleLog: string[];
}

export interface FrontlineOperation {
  isBaseDefense: boolean;
  sectorId: MapId;
  sectorName: string;
  subSectorId?: string;
  subSectorName?: string;
  title: string;
  missionKind: FrontlineMissionKind;
  missionLabel: string;
  threat: number;
  enemyWalkers: number;
  enemyTanks: number;
  rewardFunds: number;
  rewardSupplies: number;
  deployedUnits: StrategicUnit[];
  backupWalkers: number;
  pilotTraining: FrontlinePilotTraining;
  hqLevel: number;
}

export interface FrontlineBattleSummary {
  cleared: boolean;
  autoResolved: boolean;
  resolutionNote: string;
  isBaseDefense: boolean;
  sectorId: MapId;
  sectorName: string;
  subSectorName?: string;
  title: string;
  missionLabel: string;
  kills: number;
  tanksDestroyed: number;
  fundsEarned: number;
  suppliesEarned: number;
  pilotXpEarned: number;
  backupUsed: number;
  backupRemaining: number;
  controlDelta: number;
  newControl: number;
  sectorOwnedBefore: number;
  sectorOwnedAfter: number;
  sectorTotal: number;
  subSectorCaptured: boolean;
  baseFullySecured: boolean;
  hqIntegrityDelta: number;
  unitReports: Array<{
    uid: string;
    callsign: string;
    className: string;
    pilotName: string;
    pilotLevel: number;
    pilotLevelsGained: number;
    prevHp: number;
    afterHp: number;
    destroyed: boolean;
    pilotKia: boolean;
    pilotEvacuated: boolean;
  }>;
  enemyAiReport: string;
  alertTriggered: boolean;
  warVictory: boolean;
}

const FRONTLINE_SAVE_KEY = 'iron_scrap_frontline_v1';
const frontlineMemFallback = new Map<string, unknown>();

const CALLSIGN_PREFIX: Record<UnitClassId, string> = {
  tank: 'グラナイト',
  recon: 'スカウト',
  trooper: 'トルーパー',
  bruiser: 'ブレイカー',
  artillery: 'ロング砲',
  heavy: 'バスティオン',
};

export function getSectorCaptureCounts(sector: FrontlineSector): {
  owned: number;
  enemy: number;
  total: number;
  fullySecured: boolean;
} {
  const total = sector.subSectors.length;
  const owned = sector.subSectors.filter((sub) => sub.owner === 'ally').length;
  const enemy = Math.max(0, total - owned);
  return { owned, enemy, total, fullySecured: total > 0 && owned >= total };
}

export function syncSectorControlFromSubSectors(sector: FrontlineSector): void {
  const c = getSectorCaptureCounts(sector);
  sector.control = c.total > 0 ? Math.round((c.owned / c.total) * 100) : 0;
}

export function getWarCaptureCounts(save: FrontlineSave): {
  ownedSubSectors: number;
  enemySubSectors: number;
  totalSubSectors: number;
  securedBases: number;
  totalBases: number;
} {
  let ownedSubSectors = 0;
  let totalSubSectors = 0;
  let securedBases = 0;
  for (const s of save.sectors) {
    const c = getSectorCaptureCounts(s);
    ownedSubSectors += c.owned;
    totalSubSectors += c.total;
    if (c.fullySecured) securedBases += 1;
  }
  return {
    ownedSubSectors,
    enemySubSectors: Math.max(0, totalSubSectors - ownedSubSectors),
    totalSubSectors,
    securedBases,
    totalBases: save.sectors.length,
  };
}

export function getDefaultSubSectorForSector(sector: FrontlineSector): FrontlineSubSector {
  return sector.subSectors.find((sub) => sub.owner === 'enemy') ?? sector.subSectors[0];
}

export function getSelectedSubSector(save: FrontlineSave): FrontlineSubSector {
  const sector = save.sectors.find((s) => s.id === save.selectedSectorId) ?? save.sectors[0];
  const found = sector.subSectors.find((sub) => sub.id === save.selectedSubSectorId);
  return found ?? getDefaultSubSectorForSector(sector);
}

export function createInitialSectors(): FrontlineSector[] {
  const sectors: FrontlineSector[] = [
    {
      id: 'rustbelt',
      name: '第09戦区・廃鉱精錬所',
      code: 'SEC-09 // INDUSTRIAL',
      missionKind: 'capture',
      missionLabel: '基地制圧',
      control: 33,
      threat: 2,
      enemyWalkers: 10,
      enemyTanks: 4,
      rewardFunds: 950,
      rewardSupplies: 45,
      incomeFunds: 240,
      incomeSupplies: 14,
      briefing: '製鉄プラント群を巡る最前線拠点。西防衛ゲート・補給廠・高炉司令塔の3エリアを制圧せよ。',
      mapX: 22,
      mapY: 66,
      subSectors: [
        {
          id: 'rustbelt_gate',
          code: 'AREA-A',
          name: '前衛陣地・西防衛ゲート',
          owner: 'ally',
          missionKind: 'base_defense',
          missionLabel: 'エリア防衛',
          threat: 1,
          enemyWalkers: 8,
          enemyTanks: 3,
          rewardFunds: 780,
          rewardSupplies: 40,
          briefing: 'NDC先遣隊が確保済みの西側ゲート陣地。CRCの偵察・反撃部隊を迎撃し防衛線を維持せよ。',
          posX: 22,
          posY: 68,
        },
        {
          id: 'rustbelt_depot',
          code: 'AREA-B',
          name: '第2精錬補給廠',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 2,
          enemyWalkers: 10,
          enemyTanks: 4,
          rewardFunds: 950,
          rewardSupplies: 50,
          briefing: 'CRCの弾薬・燃料集積プラント。味方中隊と突撃し、補給廠内の制圧ポイントを確保せよ。',
          posX: 52,
          posY: 36,
        },
        {
          id: 'rustbelt_tower',
          code: 'AREA-C',
          name: '高炉中央司令塔',
          owner: 'enemy',
          missionKind: 'armored_clash',
          missionLabel: '機甲撃滅',
          threat: 2,
          enemyWalkers: 11,
          enemyTanks: 5,
          rewardFunds: 1080,
          rewardSupplies: 45,
          briefing: '精錬所全域を統括するCRC前線司令塔。周囲に展開する敵戦車・歩行機小隊を完全撃滅せよ。',
          posX: 78,
          posY: 62,
        },
      ],
    },
    {
      id: 'highway',
      name: '第14戦区・高架高速渓谷',
      code: 'SEC-14 // SUPPLY LINE',
      missionKind: 'armored_clash',
      missionLabel: '機甲部隊撃滅',
      control: 33,
      threat: 3,
      enemyWalkers: 11,
      enemyTanks: 6,
      rewardFunds: 1150,
      rewardSupplies: 60,
      incomeFunds: 220,
      incomeSupplies: 22,
      briefing: '幹線高架を巡る補給線拠点。南ランプを確保済みだが、中央高架と北端関門をCRCが封鎖中。',
      mapX: 46,
      mapY: 68,
      subSectors: [
        {
          id: 'highway_ramp',
          code: 'AREA-A',
          name: '南側進入ランプ陣地',
          owner: 'ally',
          missionKind: 'base_defense',
          missionLabel: 'エリア防衛',
          threat: 2,
          enemyWalkers: 9,
          enemyTanks: 4,
          rewardFunds: 920,
          rewardSupplies: 48,
          briefing: 'NDC機甲部隊が橋頭堡として確保中の南ランプ。高架から迫る敵襲を撃退せよ。',
          posX: 20,
          posY: 72,
        },
        {
          id: 'highway_viaduct',
          code: 'AREA-B',
          name: '中央二層高架ジャンクション',
          owner: 'enemy',
          missionKind: 'armored_clash',
          missionLabel: '機甲撃滅',
          threat: 3,
          enemyWalkers: 11,
          enemyTanks: 6,
          rewardFunds: 1150,
          rewardSupplies: 60,
          briefing: '幹線高架を塞ぐCRC戦車・歩行機旅団との正面決戦区画。敵機甲部隊を粉砕し通行権を奪え。',
          posX: 50,
          posY: 50,
        },
        {
          id: 'highway_toll',
          code: 'AREA-C',
          name: '北端料金所・補給関門',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 3,
          enemyWalkers: 12,
          enemyTanks: 5,
          rewardFunds: 1220,
          rewardSupplies: 68,
          briefing: 'CRC輸送縦隊の中継関門。要所を制圧すれば高架渓谷全体の補給路を完全に掌握できる。',
          posX: 80,
          posY: 28,
        },
      ],
    },
    {
      id: 'frostbase',
      name: '第27戦区・極寒燃料廠',
      code: 'SEC-27 // FUEL DEPOT',
      missionKind: 'base_defense',
      missionLabel: '基地防衛',
      control: 67,
      threat: 2,
      enemyWalkers: 11,
      enemyTanks: 5,
      rewardFunds: 1050,
      rewardSupplies: 75,
      incomeFunds: 180,
      incomeSupplies: 30,
      briefing: 'NDC北方燃料廠の重要補給拠点。2エリアを確保中だが、東翼監視哨をCRC偵察隊に占拠されている。',
      mapX: 28,
      mapY: 26,
      subSectors: [
        {
          id: 'frostbase_helipad',
          code: 'AREA-A',
          name: '北方輸送発着場',
          owner: 'ally',
          missionKind: 'base_defense',
          missionLabel: 'エリア防衛',
          threat: 2,
          enemyWalkers: 10,
          enemyTanks: 4,
          rewardFunds: 980,
          rewardSupplies: 65,
          briefing: 'NDC輸送部隊が確保する重要発着場。襲来するCRC強襲波から発着施設を死守せよ。',
          posX: 24,
          posY: 36,
        },
        {
          id: 'frostbase_tanks',
          code: 'AREA-B',
          name: '低温燃料貯蔵タンク群',
          owner: 'ally',
          missionKind: 'base_defense',
          missionLabel: 'エリア防衛',
          threat: 2,
          enemyWalkers: 11,
          enemyTanks: 5,
          rewardFunds: 1050,
          rewardSupplies: 75,
          briefing: '前線全体を支える燃料貯蔵区画。防衛に成功すれば大量の補給物資を確保できる。',
          posX: 52,
          posY: 66,
        },
        {
          id: 'frostbase_radar',
          code: 'AREA-C',
          name: '東翼雪原監視哨',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 3,
          enemyWalkers: 11,
          enemyTanks: 5,
          rewardFunds: 1180,
          rewardSupplies: 70,
          briefing: 'CRC偵察機甲隊が占拠する外周監視陣地。ここを奪還すれば極寒燃料廠の完全制圧となる。',
          posX: 78,
          posY: 34,
        },
      ],
    },
    {
      id: 'outpost',
      name: '第21戦区・赤砂レーダー要塞',
      code: 'SEC-21 // RADAR LINE',
      missionKind: 'capture',
      missionLabel: '基地制圧',
      control: 0,
      threat: 3,
      enemyWalkers: 12,
      enemyTanks: 6,
      rewardFunds: 1350,
      rewardSupplies: 55,
      incomeFunds: 320,
      incomeSupplies: 16,
      briefing: '赤砂盆地に築かれたCRCレーダー防衛線。外郭ゲート・重砲陣地・司令中枢の3エリアを順次奪取せよ。',
      mapX: 56,
      mapY: 36,
      subSectors: [
        {
          id: 'outpost_gate',
          code: 'AREA-A',
          name: '外郭防衛ゲート',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 3,
          enemyWalkers: 11,
          enemyTanks: 5,
          rewardFunds: 1250,
          rewardSupplies: 52,
          briefing: '赤砂要塞の正面防衛ライン。まず外郭ゲートを突破し橋頭堡を確保せよ。',
          posX: 22,
          posY: 64,
        },
        {
          id: 'outpost_battery',
          code: 'AREA-B',
          name: '重砲兵支援陣地',
          owner: 'enemy',
          missionKind: 'armored_clash',
          missionLabel: '機甲撃滅',
          threat: 3,
          enemyWalkers: 12,
          enemyTanks: 6,
          rewardFunds: 1380,
          rewardSupplies: 58,
          briefing: '要塞全域へ砲撃支援を行うCRC砲兵・戦車陣地。長射程砲兵隊を各個撃破せよ。',
          posX: 52,
          posY: 32,
        },
        {
          id: 'outpost_citadel',
          code: 'AREA-C',
          name: 'レーダー司令中枢',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 4,
          enemyWalkers: 13,
          enemyTanks: 6,
          rewardFunds: 1500,
          rewardSupplies: 64,
          briefing: '広域索敵網の中枢司令塔。制圧すれば赤砂盆地の索敵主導権を完全に掌握できる。',
          posX: 80,
          posY: 58,
        },
      ],
    },
    {
      id: 'reactor',
      name: '第33戦区・地下反応炉区画',
      code: 'SEC-33 // POWER GRID',
      missionKind: 'armored_clash',
      missionLabel: '機甲部隊撃滅',
      control: 0,
      threat: 4,
      enemyWalkers: 14,
      enemyTanks: 6,
      rewardFunds: 1600,
      rewardSupplies: 70,
      incomeFunds: 380,
      incomeSupplies: 24,
      briefing: '工業地帯の電力中枢を巡る激戦拠点。4つの重要施設をCRC精鋭大隊から奪還せよ。',
      mapX: 74,
      mapY: 62,
      subSectors: [
        {
          id: 'reactor_shaft',
          code: 'AREA-A',
          name: '搬入縦坑・前衛陣地',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 3,
          enemyWalkers: 12,
          enemyTanks: 5,
          rewardFunds: 1420,
          rewardSupplies: 62,
          briefing: '地下区画への降下拠点。縦坑防衛線を制圧し後続部隊の展開路を切り開け。',
          posX: 18,
          posY: 68,
        },
        {
          id: 'reactor_cooling',
          code: 'AREA-B',
          name: '第1冷却プラント',
          owner: 'enemy',
          missionKind: 'armored_clash',
          missionLabel: '機甲撃滅',
          threat: 4,
          enemyWalkers: 14,
          enemyTanks: 6,
          rewardFunds: 1580,
          rewardSupplies: 68,
          briefing: '冷却パイプ群に潜むCRC重装機甲隊を排除し、プラントの安全を確保せよ。',
          posX: 44,
          posY: 32,
        },
        {
          id: 'reactor_substation',
          code: 'AREA-C',
          name: '高圧変電補給廠',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 4,
          enemyWalkers: 14,
          enemyTanks: 6,
          rewardFunds: 1640,
          rewardSupplies: 78,
          briefing: '電力供給と整備施設が集中する要衝。制圧でCRCの補給力を大きく削げる。',
          posX: 60,
          posY: 70,
        },
        {
          id: 'reactor_core',
          code: 'AREA-D',
          name: '炉心統制司令室',
          owner: 'enemy',
          missionKind: 'armored_clash',
          missionLabel: '機甲撃滅',
          threat: 4,
          enemyWalkers: 15,
          enemyTanks: 7,
          rewardFunds: 1780,
          rewardSupplies: 76,
          briefing: '地下反応炉の最終防衛中枢。重装歩行機と戦車が守るCRC精鋭大隊を粉砕せよ。',
          posX: 82,
          posY: 36,
        },
      ],
    },
    {
      id: 'scrapyard',
      name: '第40戦区・沿岸揚陸ドック',
      code: 'SEC-40 // CRC HQ DOCK',
      missionKind: 'capture',
      missionLabel: '総力制圧戦',
      control: 0,
      threat: 5,
      enemyWalkers: 15,
      enemyTanks: 7,
      rewardFunds: 2200,
      rewardSupplies: 90,
      incomeFunds: 450,
      incomeSupplies: 30,
      briefing: 'CRC前線司令部が置かれた沿岸ドック。全4エリアを制圧し敵司令部の無力化を完遂せよ。',
      mapX: 84,
      mapY: 28,
      subSectors: [
        {
          id: 'scrapyard_pier',
          code: 'AREA-A',
          name: '第1揚陸桟橋',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 4,
          enemyWalkers: 14,
          enemyTanks: 6,
          rewardFunds: 1850,
          rewardSupplies: 80,
          briefing: 'CRC海上補給の玄関口。桟橋陣地を制圧して沿岸ドックへの橋頭堡を築け。',
          posX: 18,
          posY: 66,
        },
        {
          id: 'scrapyard_depot',
          code: 'AREA-B',
          name: '大型コンテナ補給廠',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: 'エリア制圧',
          threat: 4,
          enemyWalkers: 15,
          enemyTanks: 6,
          rewardFunds: 1980,
          rewardSupplies: 88,
          briefing: '装甲コンテナが並ぶ迷宮補給区画。敵守備隊を一掃して物資集積地を確保せよ。',
          posX: 44,
          posY: 30,
        },
        {
          id: 'scrapyard_battery',
          code: 'AREA-C',
          name: '沿岸重砲台陣地',
          owner: 'enemy',
          missionKind: 'armored_clash',
          missionLabel: '機甲撃滅',
          threat: 5,
          enemyWalkers: 15,
          enemyTanks: 7,
          rewardFunds: 2150,
          rewardSupplies: 90,
          briefing: '海岸線を睨むCRC重戦車・重装歩行機の砲台群。正面突破で敵砲兵網を破壊せよ。',
          posX: 60,
          posY: 70,
        },
        {
          id: 'scrapyard_hq',
          code: 'AREA-D',
          name: 'CRC前線総司令塔',
          owner: 'enemy',
          missionKind: 'capture',
          missionLabel: '総力制圧戦',
          threat: 5,
          enemyWalkers: 16,
          enemyTanks: 8,
          rewardFunds: 2450,
          rewardSupplies: 105,
          briefing: 'アッシュベルト戦線の敵中枢。全戦力を投入し最終司令塔の制圧を完遂せよ！',
          posX: 83,
          posY: 36,
        },
      ],
    },
  ];
  for (const s of sectors) {
    syncSectorControlFromSubSectors(s);
  }
  return sectors;
}

export function createDefaultFrontlineSave(): FrontlineSave {
  return {
    schemaVersion: 4,
    turn: 1,
    phase: 'prep',
    funds: 1500,
    supplies: 95,
    personnel: 3, // 3 reserve recruits in barracks ready for new units or KIA replacement
    backupWalkers: 2, // starts with 2 backup sub-units prepared (max 5)
    hqLevel: 1,
    hqIntegrity: 100,
    maxUnitSlots: 8,
    battlesWon: 0,
    battlesLost: 0,
    totalKills: 0,
    nextUnitSeq: 7,
    nextPilotSeq: 7,
    selectedSectorId: 'rustbelt',
    selectedSubSectorId: 'rustbelt_depot',
    pilotTraining: {
      commandLevel: 1,
      gunneryLv: 0,
      armorLv: 0,
      tacticsLv: 0,
      xp: 0,
    },
    enemyFaction: {
      funds: 1200,
      supplies: 80,
      personnel: 14,
      reserveWalkers: 12,
      reserveTanks: 6,
      aggression: 2,
      lastActionSummary: 'CRC機甲師団が各戦区で防衛陣地を構築し、反攻物資を集積中。',
    },
    roster: [
      { uid: 'u1', classId: 'trooper', callsign: 'トルーパー-01', hpPct: 100, modId: 'standard', deployed: true, battles: 0, pilot: createSquadPilot(1, 2) },
      { uid: 'u2', classId: 'trooper', callsign: 'トルーパー-02', hpPct: 100, modId: 'standard', deployed: true, battles: 0, pilot: createSquadPilot(2, 1) },
      { uid: 'u3', classId: 'recon', callsign: 'スカウト-03', hpPct: 100, modId: 'standard', deployed: true, battles: 0, pilot: createSquadPilot(3, 1) },
      { uid: 'u4', classId: 'bruiser', callsign: 'ブレイカー-04', hpPct: 100, modId: 'standard', deployed: true, battles: 0, pilot: createSquadPilot(4, 2) },
      { uid: 'u5', classId: 'tank', callsign: 'グラナイト-05', hpPct: 100, modId: 'standard', deployed: true, battles: 0, pilot: createSquadPilot(5, 1) },
      { uid: 'u6', classId: 'tank', callsign: 'グラナイト-06', hpPct: 100, modId: 'standard', deployed: true, battles: 0, pilot: createSquadPilot(6, 1) },
    ],
    kiaMemorial: [],
    sectors: createInitialSectors(),
    baseDefenseAlert: null,
    battleLog: [
      '2142年 第1週【準備フェイズ】: NDC第4機甲偵察大隊・特務中隊「アイアン・ハウンド」着任。レン中尉が前線指揮権を拝命。',
    ],
  };
}

export function sanitizeFrontlineSave(raw: unknown): FrontlineSave {
  const def = createDefaultFrontlineSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<FrontlineSave>;

  const validClasses: UnitClassId[] = ['recon', 'trooper', 'bruiser', 'artillery', 'heavy', 'tank'];
  const validMods: UnitModId[] = ['standard', 'reactive_armor', 'fire_control', 'turbo_drive'];
  const roster: StrategicUnit[] = [];
  let seqPilot = Number.isFinite(r.nextPilotSeq) ? Math.max(1, Math.round(r.nextPilotSeq!)) : 1;

  if (Array.isArray(r.roster)) {
    for (const item of r.roster) {
      if (!item || typeof item !== 'object') continue;
      const u = item as Partial<StrategicUnit>;
      const classId = validClasses.includes(u.classId as UnitClassId) ? (u.classId as UnitClassId) : 'trooper';
      const modId = validMods.includes(u.modId as UnitModId) ? (u.modId as UnitModId) : 'standard';
      let pilot: SquadPilot | null = null;
      if (u.pilot === null) {
        pilot = null;
      } else if (u.pilot && typeof u.pilot === 'object') {
        const p = u.pilot as Partial<SquadPilot>;
        pilot = {
          id: typeof p.id === 'string' && p.id ? p.id : `p${seqPilot++}`,
          name: typeof p.name === 'string' && p.name ? p.name : PILOT_NAMES_POOL[0],
          callsign: typeof p.callsign === 'string' && p.callsign ? p.callsign : 'ハウンド-01',
          level: Number.isFinite(p.level) ? Math.max(1, Math.min(10, Math.round(p.level!))) : 1,
          xp: Number.isFinite(p.xp) ? Math.max(0, Math.round(p.xp!)) : 0,
          sorties: Number.isFinite(p.sorties) ? Math.max(0, Math.round(p.sorties!)) : 0,
        };
      } else {
        // Legacy save migration: assign a pilot
        pilot = createSquadPilot(seqPilot++, 1);
      }
      roster.push({
        uid: typeof u.uid === 'string' && u.uid ? u.uid : `u_${roster.length + 1}`,
        classId,
        callsign: typeof u.callsign === 'string' && u.callsign ? u.callsign : `${CALLSIGN_PREFIX[classId]}-01`,
        hpPct: Number.isFinite(u.hpPct) ? Math.max(0, Math.min(100, Math.round(u.hpPct!))) : 100,
        modId,
        deployed: Boolean(u.deployed) && pilot !== null,
        battles: Number.isFinite(u.battles) ? Math.max(0, Math.round(u.battles!)) : 0,
        pilot,
      });
    }
  } else {
    roster.push(...def.roster);
    seqPilot = def.nextPilotSeq;
  }

  const baseSectors = createInitialSectors();
  const sectors: FrontlineSector[] = baseSectors.map((bs) => {
    const saved = Array.isArray(r.sectors) ? r.sectors.find((s) => s && s.id === bs.id) : undefined;
    if (!saved) return bs;
    let subSectors: FrontlineSubSector[];
    if (Array.isArray(saved.subSectors) && saved.subSectors.length > 0) {
      subSectors = bs.subSectors.map((baseSub) => {
        const savedSub = saved.subSectors.find((x) => x && x.id === baseSub.id);
        if (!savedSub) return baseSub;
        const owner: SubSectorOwner = savedSub.owner === 'ally' ? 'ally' : 'enemy';
        return {
          ...baseSub,
          owner,
          threat: Number.isFinite(savedSub.threat) ? Math.max(1, Math.min(5, Math.round(savedSub.threat))) : baseSub.threat,
          enemyWalkers: Number.isFinite(savedSub.enemyWalkers)
            ? Math.max(6, Math.min(20, Math.round(savedSub.enemyWalkers)))
            : baseSub.enemyWalkers,
          enemyTanks: Number.isFinite(savedSub.enemyTanks)
            ? Math.max(2, Math.min(10, Math.round(savedSub.enemyTanks)))
            : baseSub.enemyTanks,
        };
      });
    } else {
      // Legacy save migration: convert percentage control into discrete owned sub-sector count
      const pct = Number.isFinite(saved.control) ? Math.max(0, Math.min(100, Math.round(saved.control))) : bs.control;
      const ownedCount = Math.round((pct / 100) * bs.subSectors.length);
      subSectors = bs.subSectors.map((baseSub, idx) => ({
        ...baseSub,
        owner: idx < ownedCount ? 'ally' : 'enemy',
      }));
    }
    const merged: FrontlineSector = {
      ...bs,
      threat: Number.isFinite(saved.threat) ? Math.max(1, Math.min(5, Math.round(saved.threat))) : bs.threat,
      enemyWalkers: Number.isFinite(saved.enemyWalkers) ? Math.max(6, Math.min(20, Math.round(saved.enemyWalkers))) : bs.enemyWalkers,
      enemyTanks: Number.isFinite(saved.enemyTanks) ? Math.max(2, Math.min(10, Math.round(saved.enemyTanks))) : bs.enemyTanks,
      subSectors,
    };
    syncSectorControlFromSubSectors(merged);
    return merged;
  });

  const hqLevel = Number.isFinite(r.hqLevel) ? Math.max(1, Math.min(3, Math.round(r.hqLevel!))) : 1;
  const maxUnitSlots = hqLevel === 1 ? 8 : hqLevel === 2 ? 11 : 14;
  const selectedSectorId: MapId =
    typeof r.selectedSectorId === 'string' && isValidMapId(r.selectedSectorId) ? r.selectedSectorId : 'rustbelt';
  const selSectorObj = sectors.find((s) => s.id === selectedSectorId) ?? sectors[0];
  const savedSubId = typeof r.selectedSubSectorId === 'string' ? r.selectedSubSectorId : '';
  const selectedSubSectorId = selSectorObj.subSectors.some((sub) => sub.id === savedSubId)
    ? savedSubId
    : getDefaultSubSectorForSector(selSectorObj).id;

  const pt = r.pilotTraining && typeof r.pilotTraining === 'object' ? r.pilotTraining : def.pilotTraining;
  const pilotTraining: FrontlinePilotTraining = {
    commandLevel: Number.isFinite(pt.commandLevel) ? Math.max(1, Math.min(10, Math.round(pt.commandLevel))) : 1,
    gunneryLv: Number.isFinite(pt.gunneryLv) ? Math.max(0, Math.min(5, Math.round(pt.gunneryLv))) : 0,
    armorLv: Number.isFinite(pt.armorLv) ? Math.max(0, Math.min(5, Math.round(pt.armorLv))) : 0,
    tacticsLv: Number.isFinite(pt.tacticsLv) ? Math.max(0, Math.min(5, Math.round(pt.tacticsLv))) : 0,
    xp: Number.isFinite(pt.xp) ? Math.max(0, Math.round(pt.xp)) : 0,
  };

  const ef = r.enemyFaction && typeof r.enemyFaction === 'object' ? r.enemyFaction : def.enemyFaction;
  const enemyFaction: EnemyFactionState = {
    funds: Number.isFinite(ef.funds) ? Math.max(0, Math.round(ef.funds)) : def.enemyFaction.funds,
    supplies: Number.isFinite(ef.supplies) ? Math.max(0, Math.round(ef.supplies)) : def.enemyFaction.supplies,
    personnel: Number.isFinite(ef.personnel) ? Math.max(4, Math.round(ef.personnel)) : def.enemyFaction.personnel,
    reserveWalkers: Number.isFinite(ef.reserveWalkers) ? Math.max(0, Math.round(ef.reserveWalkers)) : def.enemyFaction.reserveWalkers,
    reserveTanks: Number.isFinite(ef.reserveTanks) ? Math.max(0, Math.round(ef.reserveTanks)) : def.enemyFaction.reserveTanks,
    aggression: Number.isFinite(ef.aggression) ? Math.max(1, Math.min(5, Math.round(ef.aggression))) : def.enemyFaction.aggression,
    lastActionSummary: typeof ef.lastActionSummary === 'string' && ef.lastActionSummary ? ef.lastActionSummary : def.enemyFaction.lastActionSummary,
  };

  let baseDefenseAlert: BaseDefenseAlert | null = null;
  if (r.baseDefenseAlert && typeof r.baseDefenseAlert === 'object' && r.baseDefenseAlert.active) {
    const a = r.baseDefenseAlert;
    baseDefenseAlert = {
      active: true,
      mapId: isValidMapId(a.mapId) ? a.mapId : 'frostbase',
      targetSectorName: typeof a.targetSectorName === 'string' ? a.targetSectorName : 'NDC前線司令部',
      targetSubSectorId: typeof a.targetSubSectorId === 'string' ? a.targetSubSectorId : undefined,
      targetSubSectorName: typeof a.targetSubSectorName === 'string' ? a.targetSubSectorName : undefined,
      title: typeof a.title === 'string' ? a.title : 'NDC前線司令部・緊急防衛戦',
      threatLevel: Number.isFinite(a.threatLevel) ? Math.max(1, Math.min(5, Math.round(a.threatLevel))) : 3,
      enemyWalkers: Number.isFinite(a.enemyWalkers) ? Math.max(6, Math.round(a.enemyWalkers)) : 12,
      enemyTanks: Number.isFinite(a.enemyTanks) ? Math.max(3, Math.round(a.enemyTanks)) : 6,
      rewardFunds: Number.isFinite(a.rewardFunds) ? Math.max(400, Math.round(a.rewardFunds)) : 1400,
      rewardSupplies: Number.isFinite(a.rewardSupplies) ? Math.max(20, Math.round(a.rewardSupplies)) : 75,
      turnsRemaining: Number.isFinite(a.turnsRemaining) ? Math.max(1, Math.round(a.turnsRemaining)) : 1,
    };
  }

  const kiaMemorial: KiaRecord[] = Array.isArray(r.kiaMemorial)
    ? r.kiaMemorial.filter((x): x is KiaRecord => Boolean(x && typeof x === 'object' && typeof x.name === 'string')).slice(0, 40)
    : [];

  return {
    schemaVersion: 4,
    turn: Number.isFinite(r.turn) ? Math.max(1, Math.round(r.turn!)) : 1,
    phase: r.phase === 'war' ? 'war' : 'prep',
    funds: Number.isFinite(r.funds) ? Math.max(0, Math.round(r.funds!)) : def.funds,
    supplies: Number.isFinite(r.supplies) ? Math.max(0, Math.round(r.supplies!)) : def.supplies,
    personnel: Number.isFinite(r.personnel) ? Math.max(0, Math.round(r.personnel!)) : def.personnel,
    backupWalkers: Number.isFinite(r.backupWalkers)
      ? Math.max(0, Math.min(MAX_BACKUP_WALKERS, Math.round(r.backupWalkers!)))
      : def.backupWalkers,
    hqLevel,
    hqIntegrity: Number.isFinite(r.hqIntegrity) ? Math.max(10, Math.min(100, Math.round(r.hqIntegrity!))) : 100,
    maxUnitSlots,
    battlesWon: Number.isFinite(r.battlesWon) ? Math.max(0, Math.round(r.battlesWon!)) : 0,
    battlesLost: Number.isFinite(r.battlesLost) ? Math.max(0, Math.round(r.battlesLost!)) : 0,
    totalKills: Number.isFinite(r.totalKills) ? Math.max(0, Math.round(r.totalKills!)) : 0,
    nextUnitSeq: Number.isFinite(r.nextUnitSeq) ? Math.max(roster.length + 1, Math.round(r.nextUnitSeq!)) : roster.length + 1,
    nextPilotSeq: Math.max(seqPilot, roster.length + 1),
    selectedSectorId,
    selectedSubSectorId,
    pilotTraining,
    enemyFaction,
    roster,
    kiaMemorial,
    sectors,
    baseDefenseAlert,
    battleLog: Array.isArray(r.battleLog)
      ? r.battleLog.filter((x): x is string => typeof x === 'string').slice(0, 28)
      : [...def.battleLog],
  };
}

export async function loadFrontlineSave(): Promise<FrontlineSave> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const res = await Promise.race([
        storage.get<FrontlineSave>(FRONTLINE_SAVE_KEY),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (res) {
        const clean = sanitizeFrontlineSave(res);
        debugLog(
          'SYSTEM',
          `前線セーブ読込完了 [Platform]: 第${clean.turn}週 / 資金${clean.funds}CR / 中隊${clean.roster.length}両`
        );
        return clean;
      }
    } catch (err) {
      debugLog('WARN', `前線セーブ読込失敗 [Platform]: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  try {
    const raw = window.localStorage?.getItem(FRONTLINE_SAVE_KEY);
    if (raw) {
      const clean = sanitizeFrontlineSave(JSON.parse(raw));
      debugLog(
        'SYSTEM',
        `前線セーブ読込完了 [localStorage]: 第${clean.turn}週 / 資金${clean.funds}CR / 中隊${clean.roster.length}両`
      );
      return clean;
    }
  } catch (err) {
    const cached = frontlineMemFallback.get(FRONTLINE_SAVE_KEY);
    if (cached) {
      debugLog('WARN', `前線localStorage読込不可（メモリ退避データを使用）: ${err instanceof Error ? err.message : String(err)}`);
      return sanitizeFrontlineSave(cached);
    }
  }
  debugLog('SYSTEM', '前線セーブ未検出（新規キャンペーンデータを作成）');
  return createDefaultFrontlineSave();
}

export async function persistFrontlineSave(save: FrontlineSave): Promise<void> {
  const clean = sanitizeFrontlineSave(save);
  frontlineMemFallback.set(FRONTLINE_SAVE_KEY, clean);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(FRONTLINE_SAVE_KEY, clean);
      debugLogThrottled(
        'save_frontline',
        'SYSTEM',
        `前線セーブ保存完了 [Platform]: 第${clean.turn}週 / 資金${clean.funds}CR / 中隊${clean.roster.length}両`,
        1500
      );
      return;
    } catch (err) {
      debugLog('WARN', `前線セーブ保存失敗 [Platform]: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  try {
    window.localStorage?.setItem(FRONTLINE_SAVE_KEY, JSON.stringify(clean));
    debugLogThrottled(
      'save_frontline',
      'SYSTEM',
      `前線セーブ保存完了 [localStorage]: 第${clean.turn}週 / 資金${clean.funds}CR / 中隊${clean.roster.length}両`,
      1500
    );
  } catch {
    debugLogThrottled('save_frontline_mem', 'SYSTEM', '前線セーブ保存完了 [メモリ退避]', 3000);
  }
}

export function computeWarControlPct(save: FrontlineSave): number {
  const c = getWarCaptureCounts(save);
  if (c.totalSubSectors === 0) return 0;
  return Math.round((c.ownedSubSectors / c.totalSubSectors) * 100);
}

export function computeWeeklyIncome(save: FrontlineSave): { funds: number; supplies: number } {
  let funds = 280 + save.hqLevel * 120;
  let supplies = 22 + save.hqLevel * 10;
  for (const s of save.sectors) {
    const c = getSectorCaptureCounts(s);
    const frac = c.total > 0 ? c.owned / c.total : 0;
    funds += Math.round(s.incomeFunds * frac);
    supplies += Math.round(s.incomeSupplies * frac);
  }
  return { funds, supplies };
}

export function getUnitRepairCost(u: StrategicUnit): { funds: number; supplies: number } {
  if (u.hpPct >= 100) return { funds: 0, supplies: 0 };
  const spec = getUnitClassSpec(u.classId);
  const missingFrac = (100 - u.hpPct) / 100;
  const rebuildMult = u.hpPct <= 0 ? 0.65 : 0.42;
  return {
    funds: Math.max(30, Math.round(spec.recruitCost * missingFrac * rebuildMult)),
    supplies: Math.max(3, Math.round(spec.supplyCost * missingFrac * 0.7)),
  };
}

// --- PREP PHASE ACTIONS ---

export function procureFrontlineSupplies(save: FrontlineSave): { ok: boolean; msg: string } {
  const costFunds = 320;
  const gainSupplies = 35;
  if (save.funds < costFunds) {
    return { ok: false, msg: '軍資金が不足しています（必要: 320 CR）' };
  }
  save.funds -= costFunds;
  save.supplies += gainSupplies;
  save.battleLog.unshift(`第${save.turn}週【準備】: 物資調達輸送便を受領（軍資金 -${costFunds}CR → 補給物資 +${gainSupplies}SUP）。`);
  save.battleLog = save.battleLog.slice(0, 28);
  return { ok: true, msg: `補給物資 +${gainSupplies} SUP 調達完了` };
}

export function recruitFrontlinePersonnel(save: FrontlineSave): { ok: boolean; msg: string } {
  const costFunds = 260;
  const costSupplies = 10;
  const gainCrew = 2;
  if (save.funds < costFunds || save.supplies < costSupplies) {
    return { ok: false, msg: '軍資金または補給物資が不足しています（必要: 260CR / 10SUP）' };
  }
  save.funds -= costFunds;
  save.supplies -= costSupplies;
  save.personnel += gainCrew;
  save.battleLog.unshift(`第${save.turn}週【準備】: 新規パイロット候補生 ${gainCrew}名を招集（待機人員 ${save.personnel}名）。`);
  save.battleLog = save.battleLog.slice(0, 28);
  return { ok: true, msg: `待機パイロット +${gainCrew}名 招集完了` };
}

export function buyBackupWalker(save: FrontlineSave): { ok: boolean; msg: string } {
  if (save.backupWalkers >= MAX_BACKUP_WALKERS) {
    return { ok: false, msg: `予備サブ機体は最大${MAX_BACKUP_WALKERS}機までです` };
  }
  const costFunds = 420;
  const costSupplies = 18;
  if (save.funds < costFunds || save.supplies < costSupplies) {
    return { ok: false, msg: `軍資金 ${costFunds}CR ／ 物資 ${costSupplies}SUP が必要です` };
  }
  save.funds -= costFunds;
  save.supplies -= costSupplies;
  save.backupWalkers += 1;
  save.battleLog.unshift(
    `第${save.turn}週【準備】: 後方基地へ予備サブ機体を1機搬入（現在 ${save.backupWalkers}/${MAX_BACKUP_WALKERS}機）。`
  );
  save.battleLog = save.battleLog.slice(0, 28);
  return { ok: true, msg: `予備サブ機体 +1機 配備完了（計 ${save.backupWalkers}/${MAX_BACKUP_WALKERS}機）` };
}

export function assignNewPilotToUnit(save: FrontlineSave, uid: string): { ok: boolean; msg: string } {
  const u = save.roster.find((x) => x.uid === uid);
  if (!u) return { ok: false, msg: '対象機体が見つかりません' };
  if (u.pilot) return { ok: false, msg: '既にパイロットが搭乗中です' };
  if (save.personnel < 1) {
    return { ok: false, msg: '待機パイロットがいません。先に「新規パイロット雇用」を行ってください' };
  }
  save.personnel -= 1;
  const newPilot = createSquadPilot(save.nextPilotSeq++, 1);
  u.pilot = newPilot;
  if (u.hpPct > 0) u.deployed = true;
  save.battleLog.unshift(
    `第${save.turn}週【配属】: 新人パイロット ${newPilot.name}（${newPilot.callsign}）を ${u.callsign} へ配属。`
  );
  save.battleLog = save.battleLog.slice(0, 28);
  return { ok: true, msg: `${newPilot.name} を配属しました` };
}

export function trainIndividualSquadPilot(save: FrontlineSave, uid: string): { ok: boolean; msg: string } {
  const u = save.roster.find((x) => x.uid === uid);
  if (!u || !u.pilot) return { ok: false, msg: 'パイロットが搭乗していません' };
  if (u.pilot.level >= 10) return { ok: false, msg: '既に最大熟練度(LV.10)です' };
  const costFunds = 180 + u.pilot.level * 55;
  const costSupplies = 8;
  if (save.funds < costFunds || save.supplies < costSupplies) {
    return { ok: false, msg: `資金 ${costFunds}CR ／ 物資 ${costSupplies}SUP が必要です` };
  }
  save.funds -= costFunds;
  save.supplies -= costSupplies;
  const gained = grantSquadPilotXp(u.pilot, 95);
  save.battleLog.unshift(
    `第${save.turn}週【個別訓練】: ${u.pilot.name}（${u.callsign}）が模擬演習を完了${gained > 0 ? ` → LV.${u.pilot.level}（${getPilotRankLabel(u.pilot.level)}）へ昇格！` : '（XP +95）'}`
  );
  save.battleLog = save.battleLog.slice(0, 28);
  return {
    ok: true,
    msg: gained > 0 ? `${u.pilot.name} LV.${u.pilot.level} 昇格！` : `${u.pilot.name} XP +95`,
  };
}

export function trainFrontlinePilot(
  save: FrontlineSave,
  stat: 'gunnery' | 'armor' | 'tactics'
): { ok: boolean; msg: string } {
  const curLv =
    stat === 'gunnery'
      ? save.pilotTraining.gunneryLv
      : stat === 'armor'
      ? save.pilotTraining.armorLv
      : save.pilotTraining.tacticsLv;
  if (curLv >= 5) {
    return { ok: false, msg: 'この訓練項目は最大レベル(LV.5)です' };
  }
  const costFunds = 340 + curLv * 180;
  const costSupplies = 12 + curLv * 6;
  if (save.funds < costFunds || save.supplies < costSupplies) {
    return { ok: false, msg: `資金 ${costFunds}CR ／ 物資 ${costSupplies}SUP が必要です` };
  }
  save.funds -= costFunds;
  save.supplies -= costSupplies;
  if (stat === 'gunnery') save.pilotTraining.gunneryLv += 1;
  else if (stat === 'armor') save.pilotTraining.armorLv += 1;
  else save.pilotTraining.tacticsLv += 1;
  save.pilotTraining.commandLevel = Math.min(
    10,
    1 + Math.floor((save.pilotTraining.gunneryLv + save.pilotTraining.armorLv + save.pilotTraining.tacticsLv) / 2)
  );
  const label = stat === 'gunnery' ? '中隊砲撃・射撃訓練' : stat === 'armor' ? '装甲防御・被弾制御' : '機甲戦術・機動指揮';
  save.battleLog.unshift(`第${save.turn}週【中隊訓練】: ${label} LV.${curLv + 1} 完了（中隊全体へ戦術ボーナス反映）。`);
  save.battleLog = save.battleLog.slice(0, 28);
  return { ok: true, msg: `${label} LV.${curLv + 1} 達成！` };
}

export function applyUnitCustomMod(save: FrontlineSave, uid: string, modId: UnitModId): { ok: boolean; msg: string } {
  const u = save.roster.find((x) => x.uid === uid);
  if (!u) return { ok: false, msg: '対象機体が見つかりません' };
  if (u.modId === modId) return { ok: false, msg: 'すでに装着済みです' };
  const mod = getUnitModSpec(modId);
  if (save.funds < mod.costFunds || save.supplies < mod.costSupplies) {
    return { ok: false, msg: `資金 ${mod.costFunds}CR ／ 物資 ${mod.costSupplies}SUP が必要です` };
  }
  save.funds -= mod.costFunds;
  save.supplies -= mod.costSupplies;
  u.modId = modId;
  save.battleLog.unshift(`第${save.turn}週【カスタム】: ${u.callsign}に「${mod.name}」を換装。`);
  save.battleLog = save.battleLog.slice(0, 28);
  return { ok: true, msg: `${u.callsign} → ${mod.name}` };
}

export function recruitStrategicUnit(save: FrontlineSave, classId: UnitClassId): { ok: boolean; reason?: string } {
  const spec = getUnitClassSpec(classId);
  if (save.roster.length >= save.maxUnitSlots) {
    return { ok: false, reason: '編成枠が上限です（司令部増築で拡張可能）' };
  }
  if (save.personnel < spec.personnelReq) {
    return { ok: false, reason: `待機パイロットが不足（必要:${spec.personnelReq}名／待機:${save.personnel}名）。先にパイロットを雇用してください` };
  }
  if (save.funds < spec.recruitCost || save.supplies < spec.supplyCost) {
    return { ok: false, reason: '軍資金または補給物資が不足しています' };
  }
  save.funds -= spec.recruitCost;
  save.supplies -= spec.supplyCost;
  save.personnel -= spec.personnelReq;
  const seq = save.nextUnitSeq++;
  const numStr = String(seq).padStart(2, '0');
  const pilot = createSquadPilot(save.nextPilotSeq++, 1);
  const unit: StrategicUnit = {
    uid: `u${seq}`,
    classId,
    callsign: `${CALLSIGN_PREFIX[classId]}-${numStr}`,
    hpPct: 100,
    modId: 'standard',
    deployed: true,
    battles: 0,
    pilot,
  };
  save.roster.push(unit);
  save.battleLog.unshift(`第${save.turn}週【配備】: ${spec.name}（${unit.callsign} ／ 操縦: ${pilot.name}）を中隊へ編入。`);
  save.battleLog = save.battleLog.slice(0, 28);
  return { ok: true };
}

export function repairStrategicUnit(save: FrontlineSave, uid: string): boolean {
  const u = save.roster.find((x) => x.uid === uid);
  if (!u || u.hpPct >= 100) return false;
  const cost = getUnitRepairCost(u);
  if (save.funds < cost.funds || save.supplies < cost.supplies) return false;
  save.funds -= cost.funds;
  save.supplies -= cost.supplies;
  u.hpPct = 100;
  if (u.pilot) u.deployed = true;
  return true;
}

export function repairAllStrategicUnits(save: FrontlineSave): number {
  let repaired = 0;
  for (const u of save.roster) {
    if (u.hpPct < 100 && repairStrategicUnit(save, u.uid)) {
      repaired++;
    }
  }
  if (repaired > 0) {
    save.battleLog.unshift(`第${save.turn}週【整備】: 損傷機 ${repaired}両の装甲修復・再補給を完了。`);
    save.battleLog = save.battleLog.slice(0, 28);
  }
  return repaired;
}

export function getHqUpgradeCost(hqLevel: number): { funds: number; supplies: number; nextSlots: number } | null {
  if (hqLevel >= 3) return null;
  if (hqLevel === 1) return { funds: 1600, supplies: 70, nextSlots: 11 };
  return { funds: 2600, supplies: 110, nextSlots: 14 };
}

export function upgradeFrontlineHq(save: FrontlineSave): boolean {
  const cost = getHqUpgradeCost(save.hqLevel);
  if (!cost) return false;
  if (save.funds < cost.funds || save.supplies < cost.supplies) return false;
  save.funds -= cost.funds;
  save.supplies -= cost.supplies;
  save.hqLevel += 1;
  save.maxUnitSlots = cost.nextSlots;
  save.hqIntegrity = Math.min(100, save.hqIntegrity + 25);
  save.battleLog.unshift(
    `第${save.turn}週【増築】: 前線司令部Lv.${save.hqLevel}へ拡張完了（編成枠 ${save.maxUnitSlots}両）。`
  );
  save.battleLog = save.battleLog.slice(0, 28);
  return true;
}

// --- SYMMETRIC ENEMY AI TURN EXECUTION ---

export function executeSymmetricEnemyAiTurn(save: FrontlineSave): { report: string; alertTriggered: boolean } {
  const ef = save.enemyFaction;
  const actions: string[] = [];

  let crcFundsGain = 320;
  let crcSuppliesGain = 24;
  for (const s of save.sectors) {
    const c = getSectorCaptureCounts(s);
    const crcFrac = c.total > 0 ? c.enemy / c.total : 0;
    crcFundsGain += Math.round(s.incomeFunds * crcFrac * 0.9);
    crcSuppliesGain += Math.round(s.incomeSupplies * crcFrac * 0.9);
  }
  ef.funds += crcFundsGain;
  ef.supplies += crcSuppliesGain;

  if (ef.supplies < 45 && ef.funds >= 320) {
    ef.funds -= 320;
    ef.supplies += 35;
    actions.push('補給物資を緊急調達');
  }

  let builtWalkers = 0;
  let builtTanks = 0;
  while (ef.funds >= 480 && ef.supplies >= 18 && ef.reserveWalkers < 24 && builtWalkers < 2) {
    ef.funds -= 480;
    ef.supplies -= 18;
    ef.reserveWalkers += 2;
    builtWalkers += 2;
  }
  while (ef.funds >= 360 && ef.supplies >= 14 && ef.reserveTanks < 12 && builtTanks < 2) {
    ef.funds -= 360;
    ef.supplies -= 14;
    ef.reserveTanks += 1;
    builtTanks += 1;
  }
  if (builtWalkers > 0 || builtTanks > 0) {
    actions.push(`予備戦力を増産（歩行機+${builtWalkers}・戦車+${builtTanks}）`);
  }

  const contested = save.sectors
    .filter((s) => {
      const c = getSectorCaptureCounts(s);
      return c.owned > 0 && c.enemy > 0;
    })
    .sort((a, b) => getSectorCaptureCounts(b).owned - getSectorCaptureCounts(a).owned);

  if (contested.length > 0 && ef.reserveWalkers >= 2 && ef.reserveTanks >= 1) {
    const tgt = contested[0];
    const enemySub = tgt.subSectors.find((sub) => sub.owner === 'enemy');
    if (enemySub) {
      ef.reserveWalkers -= 2;
      ef.reserveTanks -= 1;
      enemySub.enemyWalkers = Math.min(18, enemySub.enemyWalkers + 1);
      enemySub.enemyTanks = Math.min(9, enemySub.enemyTanks + 1);
      enemySub.threat = Math.min(5, enemySub.threat + 1);
      tgt.enemyWalkers = Math.min(18, tgt.enemyWalkers + 1);
      tgt.enemyTanks = Math.min(9, tgt.enemyTanks + 1);
      tgt.threat = Math.min(5, tgt.threat + 1);
      actions.push(`${tgt.name.split('・')[0]}「${enemySub.name}」へ敵増援を配備（歩行機+1・戦車+1）`);
    }
  }

  let alertTriggered = false;
  if (!save.baseDefenseAlert?.active) {
    const canAttack = ef.reserveWalkers >= 6 && ef.reserveTanks >= 3 && (save.turn >= 2 || ef.aggression >= 3);
    if (canAttack && (save.turn % 2 === 0 || Math.random() < 0.55)) {
      const atkWalkers = Math.min(16, Math.max(8, Math.round(ef.reserveWalkers * 0.65)));
      const atkTanks = Math.min(8, Math.max(4, Math.round(ef.reserveTanks * 0.65)));
      ef.reserveWalkers = Math.max(4, ef.reserveWalkers - Math.round(atkWalkers * 0.5));
      ef.reserveTanks = Math.max(2, ef.reserveTanks - Math.round(atkTanks * 0.5));

      const ndcSectors = [...save.sectors]
        .filter((s) => getSectorCaptureCounts(s).owned > 0)
        .sort((a, b) => getSectorCaptureCounts(b).owned - getSectorCaptureCounts(a).owned);
      const targetSec = ndcSectors[0] ?? save.sectors[0];
      const targetSub = targetSec.subSectors.find((sub) => sub.owner === 'ally') ?? targetSec.subSectors[0];
      const threat = Math.min(5, Math.max(2, Math.floor(save.turn / 2) + 1));

      save.baseDefenseAlert = {
        active: true,
        mapId: targetSec.id,
        targetSectorName: targetSec.name,
        targetSubSectorId: targetSub.id,
        targetSubSectorName: targetSub.name,
        title: `CRC反攻 — ${targetSec.name.split('・')[0]}「${targetSub.name}」緊急防衛戦`,
        threatLevel: threat,
        enemyWalkers: atkWalkers,
        enemyTanks: atkTanks,
        rewardFunds: 1150 + threat * 220,
        rewardSupplies: 65 + threat * 15,
        turnsRemaining: 1,
      };
      alertTriggered = true;
      actions.push(`⚠ ${targetSec.name.split('・')[0]}「${targetSub.name}」へ反攻部隊（歩行機${atkWalkers}・戦車${atkTanks}）が進撃！`);
    }
  } else {
    save.baseDefenseAlert.turnsRemaining -= 1;
    if (save.baseDefenseAlert.turnsRemaining <= 0) {
      save.hqIntegrity = Math.max(15, save.hqIntegrity - 22);
      const tgt = save.sectors.find((s) => s.id === save.baseDefenseAlert!.mapId);
      let lostAreaNote = '';
      if (tgt) {
        const sub =
          (save.baseDefenseAlert.targetSubSectorId
            ? tgt.subSectors.find((x) => x.id === save.baseDefenseAlert!.targetSubSectorId)
            : undefined) ?? tgt.subSectors.find((x) => x.owner === 'ally');
        if (sub && sub.owner === 'ally') {
          sub.owner = 'enemy';
          syncSectorControlFromSubSectors(tgt);
          const cnt = getSectorCaptureCounts(tgt);
          lostAreaNote = `「${sub.name}」が奪還（味方確保 ${cnt.owned}/${cnt.total}エリア）`;
        }
      }
      actions.push(
        `⚠ 防衛手薄の${save.baseDefenseAlert.targetSectorName}を突破された${lostAreaNote ? `：${lostAreaNote}` : ''}`
      );
      save.baseDefenseAlert = null;
    }
  }

  ef.aggression = Math.min(5, 2 + Math.floor(save.turn / 3));
  const report =
    actions.length > 0
      ? `CRC敵軍行動: ${actions.join(' ／ ')}`
      : 'CRC敵軍行動: 前線陣地の再編と補給線の維持を実施。';
  ef.lastActionSummary = report;
  save.battleLog.unshift(`第${save.turn}週【敵軍AI】: ${report}`);
  save.battleLog = save.battleLog.slice(0, 28);
  return { report, alertTriggered };
}

export function enterWarPhase(save: FrontlineSave): void {
  save.phase = 'war';
}

export function skipWarPhaseAndEndTurn(save: FrontlineSave): {
  funds: number;
  supplies: number;
  enemyReport: string;
  alertTriggered: boolean;
} {
  const inc = computeWeeklyIncome(save);
  save.funds += inc.funds;
  save.supplies += inc.supplies;
  save.hqIntegrity = Math.min(100, save.hqIntegrity + 8);
  const aiRes = executeSymmetricEnemyAiTurn(save);
  save.turn += 1;
  save.phase = 'prep';
  save.battleLog.unshift(
    `第${save.turn}週【準備フェイズ】: 戦線維持・週次収入受領（資金 +${inc.funds}CR ／ 物資 +${inc.supplies}SUP）。`
  );
  save.battleLog = save.battleLog.slice(0, 28);
  return {
    funds: inc.funds,
    supplies: inc.supplies,
    enemyReport: aiRes.report,
    alertTriggered: aiRes.alertTriggered,
  };
}

export function buildFrontlineOperation(save: FrontlineSave, isBaseDefense: boolean): FrontlineOperation {
  // Only units with HP > 0 AND an assigned living pilot can deploy!
  const deployedUnits = save.roster.filter((u) => u.deployed && u.hpPct > 0 && u.pilot !== null);
  if (isBaseDefense && save.baseDefenseAlert?.active) {
    const a = save.baseDefenseAlert;
    return {
      isBaseDefense: true,
      sectorId: a.mapId,
      sectorName: a.targetSectorName,
      subSectorId: a.targetSubSectorId,
      subSectorName: a.targetSubSectorName,
      title: a.title,
      missionKind: 'base_defense',
      missionLabel: '緊急防衛戦',
      threat: a.threatLevel,
      enemyWalkers: a.enemyWalkers,
      enemyTanks: a.enemyTanks,
      rewardFunds: a.rewardFunds,
      rewardSupplies: a.rewardSupplies,
      deployedUnits,
      backupWalkers: save.backupWalkers,
      pilotTraining: { ...save.pilotTraining },
      hqLevel: save.hqLevel,
    };
  }
  const sector = save.sectors.find((s) => s.id === save.selectedSectorId) ?? save.sectors[0];
  const sub = getSelectedSubSector(save);
  const isAllyDef = sub.owner === 'ally';
  const missionKind: FrontlineMissionKind = isAllyDef ? 'base_defense' : sub.missionKind;
  const missionLabel = isAllyDef ? 'エリア防衛' : sub.missionLabel;
  return {
    isBaseDefense: false,
    sectorId: sector.id,
    sectorName: sector.name,
    subSectorId: sub.id,
    subSectorName: sub.name,
    title: `${sector.name.split('・')[0]}「${sub.name}」${isAllyDef ? '防衛作戦' : '制圧作戦'}`,
    missionKind,
    missionLabel,
    threat: sub.threat,
    enemyWalkers: sub.enemyWalkers,
    enemyTanks: sub.enemyTanks,
    rewardFunds: sub.rewardFunds,
    rewardSupplies: sub.rewardSupplies,
    deployedUnits,
    backupWalkers: save.backupWalkers,
    pilotTraining: { ...save.pilotTraining },
    hqLevel: save.hqLevel,
  };
}

export function applyFrontlineBattleOutcome(
  save: FrontlineSave,
  op: FrontlineOperation,
  cleared: boolean,
  kills: number,
  payload?: Record<string, unknown>,
  autoResolved = false
): FrontlineBattleSummary {
  const inc = computeWeeklyIncome(save);
  const tanksDestroyed = Number(payload?.tanksDestroyed ?? 0) || 0;
  const resolutionNote =
    typeof payload?.resolutionNote === 'string' && payload.resolutionNote
      ? payload.resolutionNote
      : cleared
      ? '作戦目標達成によりエリアを制圧'
      : '戦線後退により作戦終了';
  const rawUnits = (payload?.unitStates ?? []) as Array<{
    uid: string;
    hpPct: number;
    alive: boolean;
    evacuated?: boolean;
    pilotAlive?: boolean;
  }>;
  const backupRemainingRaw = payload?.remainingBackupWalkers;
  const backupRemaining =
    typeof backupRemainingRaw === 'number' && Number.isFinite(backupRemainingRaw)
      ? Math.max(0, Math.min(op.backupWalkers, Math.round(backupRemainingRaw)))
      : op.backupWalkers;
  const backupUsed = Math.max(0, op.backupWalkers - backupRemaining);
  save.backupWalkers = backupRemaining;

  const pilotXpEarned = (cleared ? 115 : 55) + kills * 12 + tanksDestroyed * 10;
  save.pilotTraining.xp += pilotXpEarned;

  const unitReports: FrontlineBattleSummary['unitReports'] = [];
  for (const dep of op.deployedUnits) {
    const u = save.roster.find((x) => x.uid === dep.uid);
    if (!u || !u.pilot) continue;
    const prevHp = u.hpPct;
    const st = rawUnits.find((x) => x.uid === u.uid);
    let afterHp = prevHp;
    let pilotEvacuated = false;
    let pilotSurvived = true;

    if (st) {
      afterHp = st.alive ? Math.max(10, Math.min(100, Math.round(st.hpPct))) : 0;
      pilotEvacuated = Boolean(st.evacuated);
      if (st.evacuated) {
        pilotSurvived = true;
      } else if (st.alive) {
        pilotSurvived = cleared ? true : Math.random() < 0.85;
        if (!pilotSurvived) afterHp = 0;
      } else {
        pilotSurvived = Boolean(st.pilotAlive) && (cleared ? Math.random() < 0.78 : Math.random() < 0.38);
        if (pilotSurvived) pilotEvacuated = true;
      }
    } else if (!cleared) {
      afterHp = Math.max(0, prevHp - 35);
      pilotSurvived = afterHp > 0;
    }

    u.hpPct = afterHp;
    u.battles += 1;

    const pilotName = u.pilot.name;
    let pilotLevel = u.pilot.level;
    let pilotLevelsGained = 0;
    let pilotKia = false;

    if (!pilotSurvived) {
      pilotKia = true;
      u.deployed = false;
      save.kiaMemorial.unshift({
        name: u.pilot.name,
        callsign: u.pilot.callsign,
        level: u.pilot.level,
        unitCallsign: u.callsign,
        turn: save.turn,
        battleTitle: op.title,
      });
      save.kiaMemorial = save.kiaMemorial.slice(0, 40);
      save.battleLog.unshift(
        `第${save.turn}週【戦死・ロスト】: † ${u.pilot.name}（LV.${u.pilot.level}／${u.callsign}）が${op.title}で戦死。`
      );
      u.pilot = null;
    } else {
      u.pilot.sorties += 1;
      pilotLevelsGained = grantSquadPilotXp(u.pilot, pilotEvacuated ? Math.round(pilotXpEarned * 0.65) : pilotXpEarned);
      pilotLevel = u.pilot.level;
      if (afterHp <= 0) {
        u.deployed = false;
      }
    }

    unitReports.push({
      uid: u.uid,
      callsign: u.callsign,
      className: getUnitClassSpec(u.classId).name,
      pilotName,
      pilotLevel,
      pilotLevelsGained,
      prevHp,
      afterHp,
      destroyed: afterHp <= 0,
      pilotKia,
      pilotEvacuated,
    });
  }

  let fundsEarned = inc.funds;
  let suppliesEarned = inc.supplies;
  let controlDelta = 0;
  let newControl = 0;
  let hqIntegrityDelta = 0;
  let subSectorCaptured = false;
  let baseFullySecured = false;

  const sector = save.sectors.find((s) => s.id === op.sectorId) ?? save.sectors[0];
  const beforeCounts = getSectorCaptureCounts(sector);
  const sectorOwnedBefore = beforeCounts.owned;
  const sectorTotal = beforeCounts.total;

  // Military Command bounty scaled to player's actual battle performance (kills + tanks + outcome)
  const performanceBounty = kills * 40 + tanksDestroyed * 65;

  if (cleared) {
    save.battlesWon += 1;
    fundsEarned += Math.round(op.rewardFunds * (autoResolved ? 0.85 : 1.0)) + performanceBounty;
    suppliesEarned += Math.round(op.rewardSupplies * (autoResolved ? 0.85 : 1.0)) + Math.round(tanksDestroyed * 5);
    save.enemyFaction.reserveWalkers = Math.max(2, save.enemyFaction.reserveWalkers - Math.min(4, Math.ceil(kills * 0.25)));
    save.enemyFaction.reserveTanks = Math.max(1, save.enemyFaction.reserveTanks - Math.min(2, tanksDestroyed));

    if (op.isBaseDefense) {
      save.baseDefenseAlert = null;
      hqIntegrityDelta = 15;
      save.hqIntegrity = Math.min(100, save.hqIntegrity + hqIntegrityDelta);
      for (const s of save.sectors) {
        s.threat = Math.max(1, s.threat - 1);
      }
      save.battleLog.unshift(`第${save.turn}週【戦争フェイズ勝利】: ★${op.title} — 撃破${kills}両（戦車${tanksDestroyed}両）`);
    } else {
      const beforeCtrl = sector.control;
      const targetSub =
        (op.subSectorId ? sector.subSectors.find((x) => x.id === op.subSectorId) : undefined) ??
        sector.subSectors.find((x) => x.owner === 'enemy');
      if (targetSub && targetSub.owner === 'enemy') {
        targetSub.owner = 'ally';
        subSectorCaptured = true;
      }
      syncSectorControlFromSubSectors(sector);
      controlDelta = sector.control - beforeCtrl;
      newControl = sector.control;
      const afterCounts = getSectorCaptureCounts(sector);
      baseFullySecured = afterCounts.fullySecured;
      if (baseFullySecured) {
        sector.threat = Math.max(1, sector.threat - 1);
      }
      // Auto-advance selectedSubSectorId to next enemy area in this base if any remain
      const nextEnemy = sector.subSectors.find((x) => x.owner === 'enemy');
      if (nextEnemy) {
        save.selectedSubSectorId = nextEnemy.id;
      }
      save.battleLog.unshift(
        `第${save.turn}週【戦争フェイズ勝利】: ★${op.title}（撃破${kills}両）— ${
          subSectorCaptured ? `「${targetSub!.name}」制圧！ ` : 'エリア防衛成功！ '
        }${sector.name.split('・')[0]} 確保 ${afterCounts.owned}/${afterCounts.total}エリア`
      );
    }
  } else {
    save.battlesLost += 1;
    fundsEarned += Math.round(performanceBounty * 0.65);
    suppliesEarned += Math.round(tanksDestroyed * 2);
    if (op.isBaseDefense) {
      const lostSubId = save.baseDefenseAlert?.targetSubSectorId;
      save.baseDefenseAlert = null;
      hqIntegrityDelta = -25;
      save.hqIntegrity = Math.max(10, save.hqIntegrity + hqIntegrityDelta);
      const lostSub =
        (lostSubId ? sector.subSectors.find((x) => x.id === lostSubId) : undefined) ??
        sector.subSectors.find((x) => x.owner === 'ally');
      if (lostSub && lostSub.owner === 'ally') {
        lostSub.owner = 'enemy';
        syncSectorControlFromSubSectors(sector);
      }
      const afterCounts = getSectorCaptureCounts(sector);
      save.battleLog.unshift(
        `第${save.turn}週【戦争フェイズ敗退】: ✕基地防衛失敗 — ${sector.name.split('・')[0]} 確保 ${afterCounts.owned}/${afterCounts.total}エリア。`
      );
    } else {
      const targetSub = op.subSectorId ? sector.subSectors.find((x) => x.id === op.subSectorId) : undefined;
      if (targetSub && targetSub.owner === 'ally') {
        // Failed defense of an owned sub-sector -> lost to enemy
        targetSub.owner = 'enemy';
        syncSectorControlFromSubSectors(sector);
      }
      const afterCounts = getSectorCaptureCounts(sector);
      newControl = sector.control;
      save.battleLog.unshift(
        `第${save.turn}週【戦争フェイズ撤退】: ✕${op.title} — ${resolutionNote}（${sector.name.split('・')[0]} 確保 ${afterCounts.owned}/${afterCounts.total}エリア）`
      );
    }
  }

  const sectorOwnedAfter = getSectorCaptureCounts(sector).owned;

  save.funds += fundsEarned;
  save.supplies += suppliesEarned;
  save.totalKills += kills;

  const aiRes = executeSymmetricEnemyAiTurn(save);

  save.turn += 1;
  save.phase = 'prep';
  save.battleLog = save.battleLog.slice(0, 28);
  const warVictory = getWarCaptureCounts(save).enemySubSectors === 0;

  return {
    cleared,
    autoResolved,
    resolutionNote,
    isBaseDefense: op.isBaseDefense,
    sectorId: op.sectorId,
    sectorName: op.sectorName,
    subSectorName: op.subSectorName,
    title: op.title,
    missionLabel: op.missionLabel,
    kills,
    tanksDestroyed,
    fundsEarned,
    suppliesEarned,
    pilotXpEarned,
    backupUsed,
    backupRemaining,
    controlDelta,
    newControl,
    sectorOwnedBefore,
    sectorOwnedAfter,
    sectorTotal,
    subSectorCaptured,
    baseFullySecured,
    hqIntegrityDelta,
    unitReports,
    enemyAiReport: aiRes.report,
    alertTriggered: aiRes.alertTriggered,
    warVictory,
  };
}

// ============================================================================
// FRONTLINE BATTLE PLUGIN (Layered on top of MercenaryGame's shared 3D engine)
// ============================================================================

interface CaptureZone {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  progress: number;
  captured: boolean;
  lastLoggedMilestone: number;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  fillMesh: THREE.Mesh;
  outpostGroup: THREE.Group;
  statusMaterials: THREE.MeshBasicMaterial[];
  radarDishes: THREE.Object3D[];
  addedColliders: AABB[];
}

export class FrontlineBattlePlugin implements BattleModePlugin {
  public readonly modeId = 'frontline' as const;
  public readonly modeName = '前線作戦モード';
  public readonly leadCallsign = 'NDC第4大隊 レン中尉機';
  public readonly wingmanCallsign = '副官機 ヴァルター・クロガネ';
  public readonly disableStoryPursuit = true;
  public readonly supportBoundaryWithdrawal = true;

  private op: FrontlineOperation;
  private captureZones: CaptureZone[] = [];
  private tanksDestroyed = 0;
  private reinforceTimer = 22;
  private reinforceWavesLeft = 2;
  private defenseSpawnedWaves = new Set<number>();
  private defenseWaves: DefenseMissionConfig['waves'] = [];
  private lastAutoResolutionNote = '';

  constructor(op: FrontlineOperation) {
    this.op = op;
  }

  public onMissionStart(ctx: BattlePluginContext): void {
    this.captureZones = [];
    this.tanksDestroyed = 0;
    this.reinforceTimer = 22;
    this.reinforceWavesLeft = this.op.missionKind === 'capture' ? 2 : 0;
    this.defenseSpawnedWaves.clear();
    this.defenseWaves = [];
    this.lastAutoResolutionNote = '';

    ctx.setBackupWalkerCount(this.op.backupWalkers);

    const sc = getMapScenario(ctx.currentMapId);
    const px = sc.playerSpawn[0];
    const pz = sc.playerSpawn[1];

    let goalX = 0;
    let goalZ = -20;

    if (this.op.missionKind === 'base_defense') {
      goalX = px;
      goalZ = pz - 32;
      this.setupBaseDefense(ctx, goalX, goalZ);
    } else if (this.op.missionKind === 'capture') {
      this.setupCaptureZones(ctx, px, pz);
      if (this.captureZones.length > 0) {
        goalX = this.captureZones[0].x;
        goalZ = this.captureZones[0].z;
      }
      this.spawnFrontlineEnemyBattalion(ctx, px, pz, 0.78);
    } else {
      goalX = 0;
      goalZ = 20;
      this.spawnFrontlineEnemyBattalion(ctx, px, pz, 1.0);
    }

    const armorBonusMult = 1 + this.op.pilotTraining.armorLv * 0.07;
    const gunneryBonusMult = 1 + this.op.pilotTraining.gunneryLv * 0.06;
    const tacticsSpeedMult = 1 + this.op.pilotTraining.tacticsLv * 0.05;
    const deployed = this.op.deployedUnits;

    const spawnedEntries: Array<{
      unit: StrategicUnit;
      spawned: ReturnType<BattlePluginContext['spawnAllyUnit']>;
    }> = [];

    for (let i = 0; i < deployed.length; i++) {
      const u = deployed[i];
      const row = Math.floor(i / 4);
      const col = (i % 4) - 1.5;
      const ox = px + col * 15 + (row % 2 === 0 ? 4 : -4);
      const oz = pz - 16 - row * 14;
      const mod = getUnitModSpec(u.modId);
      const pLv = u.pilot?.level ?? 1;
      const pilotHpMult = 1 + (pLv - 1) * 0.06;
      const pilotDmgMult = 1 + (pLv - 1) * 0.07;
      const maxHpMult = Math.max(0.25, mod.hpMult * armorBonusMult * pilotHpMult);

      const spawned = ctx.spawnAllyUnit({
        unitUid: u.uid,
        name: `${u.callsign} (${u.pilot ? `${u.pilot.name} Lv.${pLv}` : '無人'})`,
        role: u.classId,
        x: ox,
        z: oz,
        hpRatio: maxHpMult,
        startHpPct: u.hpPct,
        firepowerMult: mod.dmgMult * gunneryBonusMult * pilotDmgMult,
        speedMult: mod.speedMult * tacticsSpeedMult,
        goalX,
        goalZ,
      });
      spawnedEntries.push({ unit: u, spawned });
    }

    ctx.setAllyAdvanceGoal(goalX, goalZ);

    if (isDebugMode()) {
      const pt = this.op.pilotTraining;
      const actualSpawned = spawnedEntries.filter((e) => e.spawned !== null).length;
      const backupLeft = ctx.getRemainingBackupWalkers();
      debugLog(
        'MISSION',
        `[前線編成] ${this.op.title} (${this.op.missionLabel}) | 随伴出撃:${actualSpawned}/${deployed.length}両 | 予備サブ機体:${backupLeft}/${MAX_BACKUP_WALKERS}機 | 中隊訓練:射撃Lv.${pt.gunneryLv}/装甲Lv.${pt.armorLv}/戦術Lv.${pt.tacticsLv}`,
        0
      );
      if (deployed.length === 0) {
        debugLog('MISSION', '[前線編成] 随伴中隊ユニットなし（指揮官機＋副官機のみで出撃）', 0);
      } else {
        for (let i = 0; i < spawnedEntries.length; i++) {
          const { unit: u, spawned } = spawnedEntries[i];
          const spec = getUnitClassSpec(u.classId);
          const mod = getUnitModSpec(u.modId);
          const pilotText = u.pilot
            ? `${u.pilot.name} (${getPilotRankLabel(u.pilot.level)} LV.${u.pilot.level})`
            : '無人';
          const weaponLabel =
            u.classId === 'tank'
              ? '戦車主砲(榴弾)'
              : u.classId === 'artillery' || u.classId === 'heavy'
              ? '重砲(榴弾)'
              : '機関砲(実弾)';
          if (spawned) {
            debugLog(
              'MISSION',
              `[随伴 ${i + 1}/${deployed.length}] ${u.callsign} [${spec.code} ${spec.roleLabel}] | 搭乗:${pilotText} | 換装:${mod.name}(${mod.shortTag}) | 武装:${weaponLabel} | HP:${spawned.hp}/${spawned.maxHp}(${u.hpPct}%) 火力x${spawned.firepowerMult.toFixed(2)} 機動${spawned.speed.toFixed(1)}`,
              0
            );
          } else {
            debugLog('WARN', `[随伴 ${i + 1}/${deployed.length}] ${u.callsign} の生成に失敗しました`, 0);
          }
        }
      }
    }

    const allyCount = deployed.length + 2;
    const enemyTotal = this.op.enemyWalkers + this.op.enemyTanks;
    const backupNote = this.op.backupWalkers > 0 ? `／予備サブ機${this.op.backupWalkers}機待機` : '';
    const areaTag = this.op.subSectorName ? `【${this.op.subSectorName}】` : '';
    if (this.op.missionKind === 'base_defense') {
      ctx.setPhaseBanner(
        `${areaTag}エリア防衛戦 // 味方${allyCount}両${backupNote} — 拠点を死守せよ！`,
        4.6,
        'defense'
      );
      ctx.setRadioMessage(
        `クロガネ「レン、${this.op.subSectorName ?? '防衛線'}へCRC機甲師団が殺到している！ 味方戦車小隊と連携し死守しろ！」`
      );
    } else if (this.op.missionKind === 'capture') {
      ctx.setPhaseBanner(
        `${areaTag}制圧作戦 // 味方${allyCount}両${backupNote} — 拠点ポイント${this.captureZones.length}箇所を確保せよ！`,
        4.6,
        'phase'
      );
      ctx.setRadioMessage(
        `クロガネ「第4大隊・${this.op.subSectorName ?? '作戦エリア'}へ展開完了！ 味方中隊と共に全${this.captureZones.length}箇所の制圧ポイントを確保しろ！」`
      );
    } else {
      ctx.setPhaseBanner(
        `${areaTag}機甲撃滅戦 // 味方${allyCount}両 vs 敵機甲大隊(${enemyTotal}両)${backupNote}`,
        4.6,
        'phase'
      );
      ctx.setRadioMessage(
        `クロガネ「${this.op.subSectorName ?? '前方全域'}にCRC歩行機と戦車群を確認！ 敵機甲大隊を全滅させてこのエリアを奪取しろ！」`
      );
    }
  }

  private setupBaseDefense(ctx: BattlePluginContext, bx: number, bz: number): void {
    const safe = resolveCircleAABB(bx, bz, 9, ctx.world.colliders, ctx.world.mapLimit - 35);
    const totalDur = 85;
    const hqMaxHp = 1350 + this.op.hqLevel * 280;

    const wave1Walkers = Math.max(3, Math.round(this.op.enemyWalkers * 0.35));
    const wave1Tanks = Math.max(2, Math.round(this.op.enemyTanks * 0.35));
    const wave2Walkers = Math.max(4, Math.round(this.op.enemyWalkers * 0.35));
    const wave2Tanks = Math.max(2, Math.round(this.op.enemyTanks * 0.35));
    const wave3Walkers = Math.max(4, this.op.enemyWalkers - wave1Walkers - wave2Walkers);
    const wave3Tanks = Math.max(2, this.op.enemyTanks - wave1Tanks - wave2Tanks);

    const buildWaveSpawns = (
      walkers: number,
      tanks: number,
      dist: number,
      includeAce: boolean
    ): DefenseMissionConfig['waves'][number]['spawns'] => {
      const list: DefenseMissionConfig['waves'][number]['spawns'] = [];
      const roles: EnemyArchetypeRole[] = ['trooper', 'recon', 'bruiser', 'artillery', 'heavy'];
      for (let i = 0; i < walkers; i++) {
        const angle = -Math.PI * 0.38 + (i / Math.max(1, walkers - 1)) * Math.PI * 0.76;
        const sx = safe.x + Math.sin(angle) * dist;
        const sz = safe.z - Math.cos(angle) * dist;
        const role = includeAce && i === 0 ? 'heavy' : roles[i % roles.length];
        list.push({
          x: sx,
          z: sz,
          role,
          variantId: includeAce && i === 0 ? 'ace_warden' : undefined,
        });
      }
      for (let i = 0; i < tanks; i++) {
        const angle = -Math.PI * 0.32 + ((i + 0.5) / Math.max(1, tanks)) * Math.PI * 0.64;
        const sx = safe.x + Math.sin(angle) * (dist + 18);
        const sz = safe.z - Math.cos(angle) * (dist + 18);
        list.push({ x: sx, z: sz, role: 'tank' });
      }
      return list;
    };

    const waves: DefenseMissionConfig['waves'] = [
      {
        delaySec: 18,
        announceText: '第2波・CRC戦車中隊と強襲歩行機が左右から包囲接近！',
        spawns: buildWaveSpawns(wave2Walkers, wave2Tanks, 118, false),
      },
      {
        delaySec: 44,
        announceText: '第3波・敵機甲師団の本隊および指揮官機が総攻撃を開始！',
        spawns: buildWaveSpawns(wave3Walkers, wave3Tanks, 132, true),
      },
    ];
    this.defenseWaves = waves;

    ctx.spawnDefenseTarget({
      label: 'NDC前線司令部・補給拠点',
      x: safe.x,
      z: safe.z,
      maxHp: hqMaxHp,
      durationSec: totalDur,
      waves,
    });

    const w1 = buildWaveSpawns(wave1Walkers, wave1Tanks, 96, false);
    for (const sp of w1) {
      ctx.spawnEnemy(sp.x, sp.z, safe.x, safe.z, sp.role, true, sp.variantId as EnemyVariantId | undefined);
    }
  }

  private setupCaptureZones(ctx: BattlePluginContext, _px: number, pz: number): void {
    const zoneCount = this.op.threat >= 3 ? 3 : 2;
    const rawCoords: Array<[number, number, string]> =
      zoneCount === 3
        ? [
            [-58, pz - 115, '拠点 ALPHA（西翼）'],
            [58, pz - 125, '拠点 BRAVO（東翼）'],
            [0, pz - 220, '拠点 CHARLIE（中央司令）'],
          ]
        : [
            [-48, pz - 118, '拠点 ALPHA（西側プラント）'],
            [48, pz - 178, '拠点 BRAVO（東側司令塔）'],
          ];

    for (let i = 0; i < rawCoords.length; i++) {
      const [rx, rz, label] = rawCoords[i];
      const safe = resolveCircleAABB(rx, rz, 20, ctx.world.colliders, ctx.world.mapLimit - 34);
      const fy = ctx.getFloorHeightAt(safe.x, safe.z, 0.5, 4);
      const radius = 19;

      const outpost = buildCapturePointOutpost(ctx.world, safe.x, safe.z, fy, i, ctx.currentMapId);
      ctx.scene.add(outpost.group);

      const ringGeo = new THREE.RingGeometry(radius - 1.1, radius, 40);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff5a42,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(safe.x, fy + 0.28, safe.z);
      ctx.scene.add(ringMesh);

      const fillGeo = new THREE.CircleGeometry(radius - 1.2, 32);
      fillGeo.rotateX(-Math.PI / 2);
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xff5a42,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.14,
      });
      const fillMesh = new THREE.Mesh(fillGeo, fillMat);
      fillMesh.position.set(safe.x, fy + 0.25, safe.z);
      ctx.scene.add(fillMesh);

      const beaconGeo = new THREE.CylinderGeometry(0.65, 1.15, 28, 12, 1, true);
      const beaconMat = new THREE.MeshBasicMaterial({
        color: 0xff5a42,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });
      const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.position.set(safe.x, fy + 14.2, safe.z);
      ctx.scene.add(beaconMesh);

      this.captureZones.push({
        id: `cap_${i}`,
        label,
        x: safe.x,
        z: safe.z,
        radius,
        progress: 0,
        captured: false,
        lastLoggedMilestone: 0,
        ringMesh,
        beaconMesh,
        fillMesh,
        outpostGroup: outpost.group,
        statusMaterials: outpost.statusMaterials,
        radarDishes: outpost.radarDishes,
        addedColliders: outpost.addedColliders,
      });
    }
    if (isDebugMode() && this.captureZones.length > 0) {
      const zoneNames = this.captureZones.map((z) => `${z.label}(${Math.round(z.x)},${Math.round(z.z)})`).join(' / ');
      debugLog('OBJ', `制圧ポイント展開: 全${this.captureZones.length}箇所 [${zoneNames}]`, ctx.elapsedSec);
    }
  }

  private spawnFrontlineEnemyBattalion(
    ctx: BattlePluginContext,
    _px: number,
    pz: number,
    fraction: number
  ): void {
    const walkerCount = Math.max(6, Math.round(this.op.enemyWalkers * fraction));
    const tankCount = Math.max(3, Math.round(this.op.enemyTanks * fraction));
    const roles: EnemyArchetypeRole[] = ['trooper', 'recon', 'bruiser', 'artillery', 'sniper', 'heavy'];

    for (let i = 0; i < walkerCount; i++) {
      const lane = (i % 5) - 2;
      const depth = Math.floor(i / 5);
      const ax = lane * 38 + (Math.random() - 0.5) * 14;
      const az = pz - 96 - depth * 46 + (Math.random() - 0.5) * 16;
      const bx = ax * 0.6;
      const bz = pz - 32;
      const isCommander = this.op.missionKind === 'armored_clash' && i === walkerCount - 1;
      const role: EnemyArchetypeRole = isCommander ? 'heavy' : roles[i % roles.length];
      const variantId: EnemyVariantId | undefined = isCommander ? 'ace_warden' : undefined;
      ctx.spawnEnemy(ax, az, bx, bz, role, true, variantId);
    }

    for (let i = 0; i < tankCount; i++) {
      const spread = (i - (tankCount - 1) * 0.5) * 30;
      const ax = spread + (Math.random() - 0.5) * 10;
      const az = pz - 110 - (i % 2) * 42;
      ctx.spawnEnemy(ax, az, ax * 0.5, pz - 36, 'tank', true);
    }
  }

  public onStep(ctx: BattlePluginContext, dt: number): void {
    const def = ctx.getDefenseTarget();
    if (this.op.missionKind === 'base_defense' && def && def.alive) {
      const elapsedDef = def.totalDuration - def.timeLeft;
      for (let wi = 0; wi < this.defenseWaves.length; wi++) {
        if (this.defenseSpawnedWaves.has(wi)) continue;
        const wave = this.defenseWaves[wi];
        if (elapsedDef >= wave.delaySec) {
          this.defenseSpawnedWaves.add(wi);
          def.waveIndex = wi + 1;
          for (const sp of wave.spawns) {
            ctx.spawnEnemy(sp.x, sp.z, def.x, def.z, sp.role, true, sp.variantId as EnemyVariantId | undefined);
          }
          ctx.setPhaseBanner(`WAVE ${wi + 2}/${this.defenseWaves.length + 1} // ${wave.announceText}`, 4.4, 'phase');
          ctx.playAlarm(540);
          ctx.setRadioMessage(`クロガネ「${wave.announceText}」`);
          if (isDebugMode()) {
            debugLog(
              'OBJ',
              `防衛WAVE ${wi + 2}/${this.defenseWaves.length + 1} 出現 (${wave.spawns.length}両 / 拠点残耐久 ${Math.round(def.hp)}/${Math.round(def.maxHp)})`,
              ctx.elapsedSec
            );
          }
        }
      }
      // Guide allied units to intercept the closest enemy threatening the defense target
      let nearestThreat: { x: number; z: number } | null = null;
      let nearestD = Infinity;
      for (const e of ctx.getEnemies()) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - def.x, e.z - def.z);
        if (d < nearestD) {
          nearestD = d;
          nearestThreat = { x: e.x, z: e.z };
        }
      }
      if (nearestThreat) {
        ctx.setAllyAdvanceGoal(nearestThreat.x, nearestThreat.z);
      } else {
        ctx.setAllyAdvanceGoal(def.x, def.z - 18);
      }
      return;
    }

    if (this.op.missionKind === 'capture') {
      const pPos = ctx.getPlayerPos();
      const allies = ctx.getAllyUnits();
      const enemies = ctx.getEnemies();
      const tacticsMult = 1 + this.op.pilotTraining.tacticsLv * 0.08;
      let firstUncaptured: CaptureZone | null = null;
      const totalZones = this.captureZones.length;

      for (const z of this.captureZones) {
        const pulse = 0.96 + Math.sin(ctx.elapsedSec * 3.4 + z.x) * 0.04;
        z.ringMesh.scale.set(pulse, pulse, 1);
        for (const dish of z.radarDishes) {
          dish.rotation.y += dt * (z.captured ? 1.15 : 0.65);
        }

        if (z.captured) continue;
        if (!firstUncaptured) firstUncaptured = z;

        let friendlyPower = 0;
        if (Math.hypot(pPos.x - z.x, pPos.z - z.z) <= z.radius + 2.5) {
          friendlyPower += 2.2;
        }
        for (const a of allies) {
          if (a.alive && !a.evacuated && Math.hypot(a.x - z.x, a.z - z.z) <= z.radius + 4) {
            friendlyPower += 1.0;
          }
        }
        let enemyPower = 0;
        for (const e of enemies) {
          if (e.alive && Math.hypot(e.x - z.x, e.z - z.z) <= z.radius + 5) {
            enemyPower += 1.0;
          }
        }

        if (friendlyPower > 0 && friendlyPower >= enemyPower) {
          const rate = (9.5 + Math.min(10, (friendlyPower - enemyPower) * 2.8)) * tacticsMult;
          z.progress = Math.min(100, z.progress + dt * rate);
          if (z.progress >= 100) {
            z.captured = true;
            const green = 0x5eead4;
            (z.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(green);
            (z.fillMesh.material as THREE.MeshBasicMaterial).color.setHex(green);
            (z.beaconMesh.material as THREE.MeshBasicMaterial).color.setHex(green);
            for (const sm of z.statusMaterials) sm.color.setHex(green);
            ctx.playExtractionSiren();
            ctx.setPhaseBanner(`拠点確保完了 // ${z.label} をNDC支配下に収めた！`, 3.6, 'phase');
            ctx.setRadioMessage(`クロガネ「よし、${z.label}を制圧したぞ！ 次の目標拠点へ部隊を前進させろ！」`);
            if (isDebugMode()) {
              const capturedCount = this.captureZones.filter((cz) => cz.captured).length;
              const prevPct = z.lastLoggedMilestone;
              z.lastLoggedMilestone = 100;
              debugLog(
                'OBJ',
                `${z.label} 制圧進捗 ${prevPct}%→100% 拠点確保完了 (確保 ${capturedCount}/${totalZones})`,
                ctx.elapsedSec
              );
            }
          }
        } else if (enemyPower > friendlyPower && z.progress > 0) {
          z.progress = Math.max(0, z.progress - dt * 3.5);
        }

        if (!z.captured && isDebugMode()) {
          const milestone = Math.floor(z.progress / 25) * 25;
          if (milestone !== z.lastLoggedMilestone && (milestone > z.lastLoggedMilestone || milestone < z.lastLoggedMilestone)) {
            const capturedCount = this.captureZones.filter((cz) => cz.captured).length;
            debugLog(
              'OBJ',
              `${z.label} 制圧進捗 ${z.lastLoggedMilestone}%→${milestone}% (確保 ${capturedCount}/${totalZones} / 味方戦力:${friendlyPower.toFixed(1)} 敵戦力:${enemyPower.toFixed(1)})`,
              ctx.elapsedSec
            );
            z.lastLoggedMilestone = milestone;
          }
        }

        const col = z.captured ? 0x5eead4 : z.progress > 10 ? 0xf0b65a : 0xff5a42;
        (z.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(col);
        (z.fillMesh.material as THREE.MeshBasicMaterial).color.setHex(col);
        (z.beaconMesh.material as THREE.MeshBasicMaterial).color.setHex(col);
        for (const sm of z.statusMaterials) sm.color.setHex(col);
      }

      if (firstUncaptured) {
        ctx.setAllyAdvanceGoal(firstUncaptured.x, firstUncaptured.z);
      }

      if (this.reinforceWavesLeft > 0) {
        this.reinforceTimer -= dt;
        const aliveEnemies = enemies.filter((e) => e.alive).length;
        if (this.reinforceTimer <= 0 && aliveEnemies < 14 && firstUncaptured) {
          this.reinforceWavesLeft -= 1;
          this.reinforceTimer = 26;
          const rz = firstUncaptured.z - 55;
          ctx.spawnEnemy(firstUncaptured.x - 24, rz, firstUncaptured.x, firstUncaptured.z, 'trooper', true);
          ctx.spawnEnemy(firstUncaptured.x + 24, rz, firstUncaptured.x, firstUncaptured.z, 'bruiser', true);
          ctx.spawnEnemy(firstUncaptured.x, rz - 18, firstUncaptured.x, firstUncaptured.z, 'tank', true);
          ctx.setRadioMessage(`クロガネ「CRCの増援戦車小隊が${firstUncaptured.label}へ反撃に向かっている！ 迎え撃て！」`);
          if (isDebugMode()) {
            debugLog(
              'MISSION',
              `敵増援投入: ${firstUncaptured.label}方面へ3両出現 (残増援波:${this.reinforceWavesLeft})`,
              ctx.elapsedSec
            );
          }
        }
      }
      return;
    }

    // Armored Clash (機甲撃滅戦): continuously direct allied battalion toward active enemy formations
    const pPos = ctx.getPlayerPos();
    let bestEnemy: { x: number; z: number } | null = null;
    let bestDist = Infinity;
    for (const e of ctx.getEnemies()) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - pPos.x, e.z - pPos.z);
      if (d < bestDist) {
        bestDist = d;
        bestEnemy = { x: e.x, z: e.z };
      }
    }
    if (bestEnemy) {
      ctx.setAllyAdvanceGoal(bestEnemy.x, bestEnemy.z);
    }
  }

  public onEnemyKilled(_ctx: BattlePluginContext, info: { role: EnemyArchetypeRole; isAce: boolean }): void {
    if (info.role === 'tank') {
      this.tanksDestroyed += 1;
    }
  }

  public resolveAutoBattleOutcome(
    ctx: BattlePluginContext,
    reason: 'withdrawal' | 'out_of_units'
  ): { cleared: boolean; label: string; summary: string } {
    const allies = ctx.getAllyUnits();
    const enemies = ctx.getEnemies();
    let allyPower = 0;
    for (const a of allies) {
      if (a.alive && !a.evacuated) {
        allyPower += 24 * (a.hp / Math.max(1, a.maxHp));
      }
    }
    let enemyPower = 0;
    for (const e of enemies) {
      if (e.alive) {
        enemyPower += (e.role === 'heavy' ? 36 : e.role === 'tank' ? 22 : 20) * (e.hp / Math.max(1, e.maxHp));
      }
    }
    // Player combat contribution + objective progress
    let objectiveBonus = ctx.kills * 18 + this.tanksDestroyed * 14;
    if (this.op.missionKind === 'capture') {
      const capSum = this.captureZones.reduce((acc, z) => acc + (z.captured ? 100 : z.progress), 0);
      objectiveBonus += capSum * 0.7;
    } else if (this.op.missionKind === 'base_defense') {
      const def = ctx.getDefenseTarget();
      if (def && def.alive) {
        objectiveBonus += (def.hp / Math.max(1, def.maxHp)) * 90;
      }
    }

    const cleared = allyPower + objectiveBonus >= enemyPower;
    const reasonText = reason === 'withdrawal' ? 'マップ外縁からの戦術離脱' : '稼働自機・予備機全損';
    const summary = cleared
      ? `${reasonText}後に自動判定 — 味方残存戦力と戦果により優勢勝利！`
      : `${reasonText}後に自動判定 — 敵機甲戦力が優勢のため戦線後退。`;
    this.lastAutoResolutionNote = summary;
    return {
      cleared,
      label: cleared ? '自動判定・優勢勝利' : '自動判定・戦線撤退',
      summary,
    };
  }

  public evaluateObjectives(ctx: BattlePluginContext): BattleObjectiveEvaluation {
    const aliveEnemies = ctx.getEnemies().filter((e) => e.alive).length;
    const aliveAllies = ctx.getAllyUnits().filter((a) => a.alive && !a.evacuated).length;
    const totalAllies = ctx.getAllyUnits().length;

    if (this.op.missionKind === 'base_defense') {
      const def = ctx.getDefenseTarget();
      const timeLeft = def ? Math.ceil(def.timeLeft) : 0;
      const hpCur = def ? Math.max(0, Math.round(def.hp)) : 0;
      const hpMax = def ? Math.max(1, Math.round(def.maxHp)) : 1;
      const allWavesDone = this.defenseSpawnedWaves.size >= this.defenseWaves.length && aliveEnemies === 0;
      const survived = Boolean(def && def.alive && (def.timeLeft <= 0 || allWavesDone));
      const areaLabel = this.op.subSectorName ?? '前線拠点';
      const items: ObjectiveCheckItem[] = [
        {
          label: `${areaLabel}の防衛`,
          done: survived,
          progressText: `残 ${timeLeft}秒 ／ 耐久 ${hpCur}/${hpMax}`,
        },
        {
          label: '味方展開中隊',
          done: aliveAllies > 0,
          progressText: `${aliveAllies}/${totalAllies}両 稼働`,
        },
      ];
      return {
        allMet: survived,
        failed: Boolean(def && !def.alive),
        failReason: `${areaLabel}が破壊された`,
        summary: `${areaLabel}をCRC機甲師団の猛攻から死守せよ`,
        missionTypeLabel: '前線・エリア防衛戦',
        items,
        metricLabel: '防衛残時間',
        metricValue: `${timeLeft}秒 / 残敵${aliveEnemies}両`,
      };
    }

    if (this.op.missionKind === 'capture') {
      const capturedCount = this.captureZones.filter((z) => z.captured).length;
      const totalZones = this.captureZones.length;
      const allCaptured = totalZones > 0 && capturedCount >= totalZones;
      const items: ObjectiveCheckItem[] = this.captureZones.map((z) => {
        const steps = z.captured ? 10 : Math.min(9, Math.floor(z.progress / 10));
        return {
          label: z.label,
          done: z.captured,
          progressText: z.captured ? '確保済 (10/10)' : `制圧 ${steps}/10`,
        };
      });
      items.push({
        label: '味方中隊 / 残存敵',
        done: allCaptured,
        progressText: `味方${aliveAllies}両 vs 敵${aliveEnemies}両`,
      });
      return {
        allMet: allCaptured,
        summary: `全${totalZones}箇所の制圧ポイントを味方中隊と共同で確保せよ（確保済 ${capturedCount}/${totalZones}箇所）`,
        missionTypeLabel: '前線・エリア制圧戦',
        items,
        metricLabel: '制圧済ポイント',
        metricValue: `${capturedCount} / ${totalZones} 箇所`,
      };
    }

    const totalEnemies = ctx.getEnemies().length;
    const destroyed = totalEnemies - aliveEnemies;
    const allMet = totalEnemies > 0 && aliveEnemies === 0;
    const items: ObjectiveCheckItem[] = [
      {
        label: 'CRC機甲大隊の撃滅',
        done: allMet,
        progressText: `${destroyed}/${totalEnemies}両 撃破`,
      },
      {
        label: '味方中隊 稼働数',
        done: aliveAllies > 0,
        progressText: `${aliveAllies}/${totalAllies}両`,
      },
    ];
    return {
      allMet,
      summary: `${this.op.subSectorName ?? '作戦エリア'}のCRC歩行機・戦車大隊を完全撃滅せよ`,
      missionTypeLabel: '前線・機甲撃滅戦',
      items,
      metricLabel: '敵残存機甲',
      metricValue: `残 ${aliveEnemies}両`,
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
    for (const z of this.captureZones) {
      if (z.captured) continue;
      const dist = Math.round(Math.hypot(z.x - pPos.x, z.z - pPos.z));
      const { sx, sy, inFront } = project(z.x, 12, z.z);
      const { mx, my, offscreen } = clampEdge(sx, sy, inFront);
      const steps = Math.min(9, Math.floor(z.progress / 10));
      worldMarkers.push({
        kind: 'target',
        label: `◆ ${z.label} [${steps}/10]`,
        dist,
        x: mx,
        y: my,
        color: z.progress > 10 ? '#f0b65a' : '#ff6a4d',
        offscreen,
        hpPct: Math.round(z.progress),
      });
      compassTargets.push({
        shortTag: z.label.split('（')[0],
        x: z.x,
        z: z.z,
        color: '#f0b65a',
        isPriority: true,
      });
    }
  }

  public onDebugCompleteObjective(ctx: BattlePluginContext): void {
    for (const z of this.captureZones) {
      z.progress = 100;
      z.captured = true;
    }
    const def = ctx.getDefenseTarget();
    if (def && def.alive) {
      def.timeLeft = 0;
    }
  }

  public onMissionEnd(ctx: BattlePluginContext, _cleared: boolean): Record<string, unknown> {
    const unitStates = ctx.getAllyUnits().map((u) => ({
      uid: u.unitUid,
      hpPct: u.alive ? Math.round((u.hp / Math.max(1, u.maxHp)) * 100) : 0,
      alive: u.alive,
      evacuated: u.evacuated,
      pilotAlive: u.pilotAlive,
    }));
    return {
      tanksDestroyed: this.tanksDestroyed,
      remainingBackupWalkers: ctx.getRemainingBackupWalkers(),
      resolutionNote: this.lastAutoResolutionNote,
      unitStates,
    };
  }

  public cleanup(ctx: BattlePluginContext): void {
    for (const z of this.captureZones) {
      ctx.scene.remove(z.ringMesh);
      ctx.scene.remove(z.fillMesh);
      ctx.scene.remove(z.beaconMesh);
      ctx.scene.remove(z.outpostGroup);
      z.ringMesh.geometry.dispose();
      z.fillMesh.geometry.dispose();
      z.beaconMesh.geometry.dispose();
      for (const box of z.addedColliders) {
        const idx = ctx.world.colliders.indexOf(box);
        if (idx >= 0) ctx.world.colliders.splice(idx, 1);
      }
    }
    this.captureZones = [];
  }
}


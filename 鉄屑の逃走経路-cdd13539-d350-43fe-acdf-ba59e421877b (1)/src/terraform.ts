import * as THREE from 'three';
import {
  BattleModePlugin,
  BattleObjectiveEvaluation,
  BattlePluginContext,
} from './battle_plugin.js';
import {
  EnemyArchetypeRole,
  ObjectiveCheckItem,
} from './types.js';
import {
  countEquippedOccurrences,
  DEFAULT_EQUIPPED,
  DEFAULT_INVENTORY,
  EquippedLoadout,
  getPartById,
  PART_SLOTS,
  PartDefinition,
  PartSlot,
  slotMatchesCategory,
} from './parts.js';
import {
  awardMissionXp,
  createDefaultPilotProfile,
  MissionXpBreakdown,
  PilotProfile,
  sanitizePilotProfile,
} from './pilot.js';
import { CompassTargetItem, WorldMarkerItem } from './hud.js';
import { debugLog } from './debug_logger.js';
import { PioneerMechPlugin } from './pioneer_mech_plugin.js';

const TERRAFORM_SAVE_KEY = 'iron_scrap_terraform_v2';
const TERRAFORM_LEGACY_KEY = 'iron_scrap_terraform_v1';
const terraformMemFallback = new Map<string, unknown>();

export type BuildableFacilityId =
  | 'solar_gen'
  | 'atmo_tower'
  | 'ice_drill'
  | 'bio_dome'
  | 'workbench'
  | 'auto_turret';

export type FrontierUpgradeId =
  | 'mining_laser'
  | 'env_shield'
  | 'cargo_bay'
  | 'frontier_thruster';

export type FrontierConsumableId = 'o2_pack' | 'repair_kit';

export type FrontierWeatherId = 'calm' | 'sandstorm' | 'coldsnap';

export interface ResourceCost {
  iron: number;
  ice: number;
  crystal: number;
}

export interface BuildableFacilitySpec {
  id: BuildableFacilityId;
  hotkey: string;
  name: string;
  shortName: string;
  code: string;
  cost: ResourceCost;
  powerDelta: number; // positive = supply, negative = demand
  maxHp: number;
  radius: number;
  accentHex: number;
  summary: string;
  roleTag: string;
}

export const BUILDABLE_FACILITIES: BuildableFacilitySpec[] = [
  {
    id: 'solar_gen',
    hotkey: '1',
    name: 'ソーラー発電機',
    shortName: '発電機',
    code: 'BLD-PWR',
    cost: { iron: 12, ice: 0, crystal: 2 },
    powerDelta: 25,
    maxHp: 180,
    radius: 3.4,
    accentHex: 0xfacc15,
    summary: '拠点電力網へ +25kW を供給。大気タワーやドリル稼働の基盤となる。',
    roleTag: '電力供給 +25kW',
  },
  {
    id: 'atmo_tower',
    hotkey: '2',
    name: '大気生成タワー',
    shortName: '大気塔',
    code: 'BLD-ATMO',
    cost: { iron: 20, ice: 6, crystal: 4 },
    powerDelta: -15,
    maxHp: 260,
    radius: 4.4,
    accentHex: 0x38bdf8,
    summary: '電力15kWを消費し、大気濃度を自動で継続上昇させる大型プラント。',
    roleTag: '大気上昇 / -15kW',
  },
  {
    id: 'ice_drill',
    hotkey: '3',
    name: '氷床抽出ドリル',
    shortName: '採掘ドリル',
    code: 'BLD-DRILL',
    cost: { iron: 18, ice: 0, crystal: 3 },
    powerDelta: -12,
    maxHp: 220,
    radius: 3.8,
    accentHex: 0x67e8f9,
    summary: '電力12kWで地下氷床と鉄材を自動採掘し、水循環・気温を上昇させる。',
    roleTag: '資源自動生産・水循環',
  },
  {
    id: 'bio_dome',
    hotkey: '4',
    name: 'バイオドーム',
    shortName: 'ドーム',
    code: 'BLD-BIO',
    cost: { iron: 22, ice: 14, crystal: 6 },
    powerDelta: -15,
    maxHp: 240,
    radius: 5.2,
    accentHex: 0x4ade80,
    summary: '植生定着を進め、周囲16mに酸素・体温・歩兵HPを急速回復するシェルターを形成。',
    roleTag: '植生定着・環境シェルター',
  },
  {
    id: 'workbench',
    hotkey: '5',
    name: 'クラフト作業台＆倉庫',
    shortName: '作業台',
    code: 'BLD-CRAFT',
    cost: { iron: 16, ice: 0, crystal: 3 },
    powerDelta: -5,
    maxHp: 220,
    radius: 3.8,
    accentHex: 0xf59e0b,
    summary: '資源保管上限 +60。周囲でウォーカー装甲・燃料を自動修復＆クラフト拠点化。',
    roleTag: '上限+60・修復・クラフト',
  },
  {
    id: 'auto_turret',
    hotkey: '6',
    name: '自動防衛タレット',
    shortName: 'タレット',
    code: 'BLD-DEF',
    cost: { iron: 20, ice: 0, crystal: 5 },
    powerDelta: -10,
    maxHp: 200,
    radius: 3.0,
    accentHex: 0xf97316,
    summary: '拠点襲撃時にスカベンジャーや暴走ドローンを自動で迎撃するパルス砲塔。',
    roleTag: '自動迎撃 / -10kW',
  },
];

export function getBuildableFacilitySpec(id: BuildableFacilityId): BuildableFacilitySpec {
  return BUILDABLE_FACILITIES.find((f) => f.id === id) ?? BUILDABLE_FACILITIES[0];
}

export interface FrontierUpgradeSpec {
  id: FrontierUpgradeId;
  name: string;
  code: string;
  maxLevel: number;
  baseCost: ResourceCost;
  effectText: string;
}

export const FRONTIER_UPGRADES: FrontierUpgradeSpec[] = [
  {
    id: 'mining_laser',
    name: '高出力採掘レーザー',
    code: 'CRF-MINE',
    maxLevel: 3,
    baseCost: { iron: 18, ice: 6, crystal: 4 },
    effectText: '鉱脈・氷床への採掘速度＆資源獲得量 +40%/Lv',
  },
  {
    id: 'env_shield',
    name: '耐熱・耐寒環境シールド',
    code: 'CRF-ENV',
    maxLevel: 3,
    baseCost: { iron: 16, ice: 12, crystal: 5 },
    effectText: '砂嵐・極寒波による酸素・体温低下を -25%/Lv 軽減',
  },
  {
    id: 'cargo_bay',
    name: '大容量カーゴコンテナ',
    code: 'CRF-CARGO',
    maxLevel: 3,
    baseCost: { iron: 24, ice: 4, crystal: 3 },
    effectText: '各種開拓資源の最大保管上限 +80/Lv',
  },
  {
    id: 'frontier_thruster',
    name: '開拓用補助スラスター',
    code: 'CRF-THRUST',
    maxLevel: 3,
    baseCost: { iron: 20, ice: 8, crystal: 6 },
    effectText: '施設修理量 +35%/Lv・ウォーカー燃料自然回復強化',
  },
];

export interface FrontierConsumableSpec {
  id: FrontierConsumableId;
  hotkey: string;
  name: string;
  cost: ResourceCost;
  effectText: string;
}

export const FRONTIER_CONSUMABLES: FrontierConsumableSpec[] = [
  {
    id: 'o2_pack',
    hotkey: '7',
    name: '携帯酸素・保温パック',
    cost: { iron: 4, ice: 6, crystal: 1 },
    effectText: '使用時：酸素100%・環境温度100%・人間HP全回復',
  },
  {
    id: 'repair_kit',
    hotkey: '8',
    name: 'ウォーカー緊急修理キット',
    cost: { iron: 10, ice: 0, crystal: 2 },
    effectText: '使用時：ウォーカー全装甲 +50%・燃料全回復',
  },
];

export interface PlacedFacilityRecord {
  uid: string;
  type: BuildableFacilityId;
  x: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
}

export interface TerraformPhaseInfo {
  phaseNum: 1 | 2 | 3 | 4;
  title: string;
  code: string;
  description: string;
  accentColor: string;
  badgeText: string;
}

export function getTerraformOverallProgress(
  save: Pick<TerraformSave, 'atmosphere' | 'hydrosphere' | 'biosphere'>
): number {
  const avg = (save.atmosphere + save.hydrosphere + save.biosphere) / 3;
  return Math.max(0, Math.min(100, Math.round(avg)));
}

export function getTerraformPhaseInfo(overallProgress: number): TerraformPhaseInfo {
  if (overallProgress >= 85) {
    return {
      phaseNum: 4,
      title: '第4段階：緑化・青空の新天地',
      code: 'PHASE 04 // VERDANT FRONTIER',
      description:
        '青空と清浄な大気が惑星全体を包み、水辺と広大な植生帯が定着。第4開拓惑星『レド・アース』は新たな居住圏へと生まれ変わりつつある。',
      accentColor: '#76e89a',
      badgeText: '緑化定着期',
    };
  }
  if (overallProgress >= 55) {
    return {
      phaseNum: 3,
      title: '第3段階：水脈・湖の出現',
      code: 'PHASE 03 // HYDROSPHERE BASINS',
      description:
        '氷床抽出と地熱融解により盆地各所に水脈と浅い湖が形成。空は淡い青灰色へ変化し、バイオドームによる大規模緑化の準備が整った。',
      accentColor: '#6ad2f0',
      badgeText: '水脈形成期',
    };
  }
  if (overallProgress >= 25) {
    return {
      phaseNum: 2,
      title: '第2段階：大気生成・薄曇り',
      code: 'PHASE 02 // ATMOSPHERIC HAZE',
      description:
        '大気生成タワー群の稼働により気圧が上昇し、赤砂の空に薄曇りの大気層が定着。過酷な砂嵐が和らぎ、拠点拡張が進みやすくなった。',
      accentColor: '#f0c975',
      badgeText: '大気生成期',
    };
  }
  return {
    phaseNum: 1,
    title: '第1段階：赤砂の荒野',
    code: 'PHASE 01 // RED DUST WASTELAND',
    description:
      '希薄な大気と酸化鉄の赤砂に覆われた未開拓の荒野。人間モードで設備を建設し、ウォーカーで重採掘＆襲撃迎撃を行いながら開拓を進めよ。',
    accentColor: '#e88b5a',
    badgeText: '初期荒野期',
  };
}

export interface TerraformLastReport {
  returnedSafely: boolean;
  durationSec: number;
  nodesMined: number;
  facilitiesBuilt: number;
  itemsCrafted: number;
  raidsRepelled: number;
  kills: number;
  creditsEarned: number;
  prevOverall: number;
  newOverall: number;
  phaseAdvanced: boolean;
  reachedFullCompletion: boolean;
  xpResult: MissionXpBreakdown;
}

export interface TerraformSave {
  schemaVersion: number;
  credits: number;
  iron: number;
  ice: number;
  crystal: number;
  atmosphere: number;
  hydrosphere: number;
  biosphere: number;
  placedFacilities: PlacedFacilityRecord[];
  upgrades: Record<FrontierUpgradeId, number>;
  consumables: Record<FrontierConsumableId, number>;
  raidsEnabled: boolean;
  totalNodesMined: number;
  totalFacilitiesBuilt: number;
  totalItemsCrafted: number;
  totalRaidsRepelled: number;
  totalKills: number;
  playTimeSec: number;
  completionCelebrated: boolean;
  equipped: EquippedLoadout;
  inventory: Record<string, number>;
  pilot: PilotProfile;
  lastReport: TerraformLastReport | null;
}

export function createDefaultTerraformSave(): TerraformSave {
  return {
    schemaVersion: 2,
    credits: 1500,
    iron: 45,
    ice: 20,
    crystal: 10,
    atmosphere: 6,
    hydrosphere: 4,
    biosphere: 2,
    placedFacilities: [],
    upgrades: {
      mining_laser: 0,
      env_shield: 0,
      cargo_bay: 0,
      frontier_thruster: 0,
    },
    consumables: {
      o2_pack: 2,
      repair_kit: 1,
    },
    raidsEnabled: true,
    totalNodesMined: 0,
    totalFacilitiesBuilt: 0,
    totalItemsCrafted: 0,
    totalRaidsRepelled: 0,
    totalKills: 0,
    playTimeSec: 0,
    completionCelebrated: false,
    equipped: { ...DEFAULT_EQUIPPED },
    inventory: { ...DEFAULT_INVENTORY },
    pilot: createDefaultPilotProfile(),
    lastReport: null,
  };
}

export function getResourceStorageCap(save: TerraformSave): number {
  const workbenches = save.placedFacilities.filter((f) => f.type === 'workbench').length;
  const cargoLv = save.upgrades.cargo_bay ?? 0;
  return 180 + workbenches * 60 + cargoLv * 80;
}

export function getPowerBalance(save: TerraformSave): { supply: number; demand: number; efficiency: number } {
  let supply = 20; // Base Command Pad starter generator
  let demand = 0;
  for (const f of save.placedFacilities) {
    const spec = getBuildableFacilitySpec(f.type);
    if (spec.powerDelta >= 0) supply += spec.powerDelta;
    else demand += Math.abs(spec.powerDelta);
  }
  const efficiency = demand <= 0 || supply >= demand ? 1.0 : Math.max(0.25, supply / demand);
  return { supply, demand, efficiency };
}

export function getDiscountedBuildCost(cost: ResourceCost, onFoot: boolean): ResourceCost {
  if (!onFoot) return { ...cost };
  // Human mode craftsman efficiency bonus: -15% resource cost!
  return {
    iron: cost.iron > 0 ? Math.max(1, Math.floor(cost.iron * 0.85)) : 0,
    ice: cost.ice > 0 ? Math.max(1, Math.floor(cost.ice * 0.85)) : 0,
    crystal: cost.crystal > 0 ? Math.max(1, Math.floor(cost.crystal * 0.85)) : 0,
  };
}

export function canAffordCost(save: TerraformSave, cost: ResourceCost): boolean {
  return save.iron >= cost.iron && save.ice >= cost.ice && save.crystal >= cost.crystal;
}

export function spendCost(save: TerraformSave, cost: ResourceCost): boolean {
  if (!canAffordCost(save, cost)) return false;
  save.iron -= cost.iron;
  save.ice -= cost.ice;
  save.crystal -= cost.crystal;
  return true;
}

export function addResourceCapped(
  save: TerraformSave,
  delta: Partial<ResourceCost>
): { iron: number; ice: number; crystal: number } {
  const cap = getResourceStorageCap(save);
  const addI = Math.max(0, Math.min(cap - save.iron, Math.round(delta.iron ?? 0)));
  const addW = Math.max(0, Math.min(cap - save.ice, Math.round(delta.ice ?? 0)));
  const addC = Math.max(0, Math.min(cap - save.crystal, Math.round(delta.crystal ?? 0)));
  save.iron += addI;
  save.ice += addW;
  save.crystal += addC;
  return { iron: addI, ice: addW, crystal: addC };
}

export function getUpgradeCost(spec: FrontierUpgradeSpec, currentLv: number): ResourceCost {
  const mult = 1 + currentLv * 0.75;
  return {
    iron: Math.round(spec.baseCost.iron * mult),
    ice: Math.round(spec.baseCost.ice * mult),
    crystal: Math.round(spec.baseCost.crystal * mult),
  };
}

export function craftFrontierUpgrade(
  save: TerraformSave,
  upgradeId: FrontierUpgradeId
): { ok: boolean; reason?: string; newLevel?: number } {
  const spec = FRONTIER_UPGRADES.find((u) => u.id === upgradeId);
  if (!spec) return { ok: false, reason: '設計図が見つかりません。' };
  const curLv = save.upgrades[upgradeId] ?? 0;
  if (curLv >= spec.maxLevel) return { ok: false, reason: 'すでに最大レベルです。' };
  const cost = getUpgradeCost(spec, curLv);
  if (!canAffordCost(save, cost)) {
    return {
      ok: false,
      reason: `資源不足（必要: 鉄${cost.iron} / 氷${cost.ice} / 結晶${cost.crystal}）`,
    };
  }
  spendCost(save, cost);
  save.upgrades[upgradeId] = curLv + 1;
  save.totalItemsCrafted += 1;
  debugLog('UI', `[惑星開拓] クラフト強化: ${spec.name} LV.${curLv}→${curLv + 1}`);
  return { ok: true, newLevel: curLv + 1 };
}

export function craftFrontierConsumable(
  save: TerraformSave,
  consumableId: FrontierConsumableId
): { ok: boolean; reason?: string; newCount?: number } {
  const spec = FRONTIER_CONSUMABLES.find((c) => c.id === consumableId);
  if (!spec) return { ok: false, reason: 'アイテム定義が見つかりません。' };
  const cur = save.consumables[consumableId] ?? 0;
  if (cur >= 9) return { ok: false, reason: '携帯上限（9個）に達しています。' };
  if (!canAffordCost(save, spec.cost)) {
    return {
      ok: false,
      reason: `資源不足（必要: 鉄${spec.cost.iron} / 氷${spec.cost.ice} / 結晶${spec.cost.crystal}）`,
    };
  }
  spendCost(save, spec.cost);
  save.consumables[consumableId] = cur + 1;
  save.totalItemsCrafted += 1;
  debugLog('UI', `[惑星開拓] 消耗品クラフト: ${spec.name} (所持:${cur + 1})`);
  return { ok: true, newCount: cur + 1 };
}

function clampPctFloat(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(100, Math.round(v * 10) / 10));
}

function sanitizeTerraformSave(raw: unknown): TerraformSave {
  const def = createDefaultTerraformSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<TerraformSave> & { resources?: number };

  const inventory: Record<string, number> = {};
  if (r.inventory && typeof r.inventory === 'object') {
    for (const [k, v] of Object.entries(r.inventory)) {
      if (getPartById(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        inventory[k] = Math.min(99, Math.floor(v));
      }
    }
  } else {
    Object.assign(inventory, DEFAULT_INVENTORY);
  }

  const equipped: EquippedLoadout = { ...def.equipped };
  if (r.equipped && typeof r.equipped === 'object') {
    for (const { slot } of PART_SLOTS) {
      const candidate = r.equipped[slot];
      const part = candidate ? getPartById(candidate) : undefined;
      if (part && slotMatchesCategory(slot, part.category) && (inventory[part.id] ?? 0) > 0) {
        equipped[slot] = part.id;
      }
    }
  }
  for (const { slot } of PART_SLOTS) {
    const pid = equipped[slot];
    const used = countEquippedOccurrences(equipped, pid);
    if ((inventory[pid] ?? 0) < used) {
      inventory[pid] = used;
    }
  }

  const validFacilityIds = new Set<string>(BUILDABLE_FACILITIES.map((f) => f.id));
  const placedFacilities: PlacedFacilityRecord[] = [];
  if (Array.isArray(r.placedFacilities)) {
    for (const item of r.placedFacilities) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.type === 'string' &&
        validFacilityIds.has(item.type) &&
        Number.isFinite(item.x) &&
        Number.isFinite(item.z)
      ) {
        const spec = getBuildableFacilitySpec(item.type as BuildableFacilityId);
        placedFacilities.push({
          uid: typeof item.uid === 'string' ? item.uid : `fac_${placedFacilities.length + 1}`,
          type: item.type as BuildableFacilityId,
          x: Math.max(-195, Math.min(195, item.x)),
          z: Math.max(-195, Math.min(195, item.z)),
          rotY: Number.isFinite(item.rotY) ? item.rotY : 0,
          hp: Number.isFinite(item.hp) ? Math.max(10, Math.min(spec.maxHp, item.hp)) : spec.maxHp,
          maxHp: spec.maxHp,
        });
      }
    }
  }

  const upgrades: Record<FrontierUpgradeId, number> = { ...def.upgrades };
  if (r.upgrades && typeof r.upgrades === 'object') {
    for (const spec of FRONTIER_UPGRADES) {
      const lv = r.upgrades[spec.id];
      if (typeof lv === 'number' && Number.isFinite(lv)) {
        upgrades[spec.id] = Math.max(0, Math.min(spec.maxLevel, Math.floor(lv)));
      }
    }
  }

  const consumables: Record<FrontierConsumableId, number> = { ...def.consumables };
  if (r.consumables && typeof r.consumables === 'object') {
    for (const spec of FRONTIER_CONSUMABLES) {
      const cnt = r.consumables[spec.id];
      if (typeof cnt === 'number' && Number.isFinite(cnt)) {
        consumables[spec.id] = Math.max(0, Math.min(9, Math.floor(cnt)));
      }
    }
  }

  // Migrate legacy single `resources` count if upgrading from v1
  const legacyRes = typeof r.resources === 'number' && Number.isFinite(r.resources) ? Math.max(0, Math.floor(r.resources)) : null;
  const iron = Number.isFinite(r.iron)
    ? Math.max(0, Math.floor(r.iron!))
    : legacyRes !== null
    ? Math.max(def.iron, legacyRes)
    : def.iron;
  const ice = Number.isFinite(r.ice)
    ? Math.max(0, Math.floor(r.ice!))
    : legacyRes !== null
    ? Math.max(def.ice, Math.floor(legacyRes * 0.5))
    : def.ice;
  const crystal = Number.isFinite(r.crystal)
    ? Math.max(0, Math.floor(r.crystal!))
    : legacyRes !== null
    ? Math.max(def.crystal, Math.floor(legacyRes * 0.25))
    : def.crystal;

  return {
    schemaVersion: 2,
    credits: Number.isFinite(r.credits) ? Math.max(0, Math.floor(r.credits!)) : def.credits,
    iron,
    ice,
    crystal,
    atmosphere: clampPctFloat(r.atmosphere, def.atmosphere),
    hydrosphere: clampPctFloat(r.hydrosphere, def.hydrosphere),
    biosphere: clampPctFloat(r.biosphere, def.biosphere),
    placedFacilities,
    upgrades,
    consumables,
    raidsEnabled: typeof r.raidsEnabled === 'boolean' ? r.raidsEnabled : true,
    totalNodesMined: Number.isFinite(r.totalNodesMined) ? Math.max(0, Math.floor(r.totalNodesMined!)) : 0,
    totalFacilitiesBuilt: Number.isFinite(r.totalFacilitiesBuilt) ? Math.max(0, Math.floor(r.totalFacilitiesBuilt!)) : 0,
    totalItemsCrafted: Number.isFinite(r.totalItemsCrafted) ? Math.max(0, Math.floor(r.totalItemsCrafted!)) : 0,
    totalRaidsRepelled: Number.isFinite(r.totalRaidsRepelled) ? Math.max(0, Math.floor(r.totalRaidsRepelled!)) : 0,
    totalKills: Number.isFinite(r.totalKills) ? Math.max(0, Math.floor(r.totalKills!)) : 0,
    playTimeSec: Number.isFinite(r.playTimeSec) ? Math.max(0, Math.floor(r.playTimeSec!)) : 0,
    completionCelebrated: Boolean(r.completionCelebrated),
    equipped,
    inventory,
    pilot: sanitizePilotProfile(r.pilot),
    lastReport: r.lastReport && typeof r.lastReport === 'object' && 'returnedSafely' in r.lastReport ? r.lastReport : null,
  };
}

export async function loadTerraformSave(): Promise<TerraformSave> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const res = await Promise.race([
        storage.get<TerraformSave | null>(TERRAFORM_SAVE_KEY, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (res) return sanitizeTerraformSave(res);
      const legacy = await Promise.race([
        storage.get<unknown>(TERRAFORM_LEGACY_KEY, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 350)),
      ]);
      if (legacy) return sanitizeTerraformSave(legacy);
    } catch {
      // fall through
    }
  }
  try {
    const raw = window.localStorage?.getItem(TERRAFORM_SAVE_KEY) ?? window.localStorage?.getItem(TERRAFORM_LEGACY_KEY);
    if (raw) return sanitizeTerraformSave(JSON.parse(raw));
  } catch {
    const cached = terraformMemFallback.get(TERRAFORM_SAVE_KEY);
    if (cached) return sanitizeTerraformSave(cached);
  }
  return createDefaultTerraformSave();
}

export async function persistTerraformSave(save: TerraformSave): Promise<void> {
  const clean = sanitizeTerraformSave(save);
  terraformMemFallback.set(TERRAFORM_SAVE_KEY, clean);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(TERRAFORM_SAVE_KEY, clean);
      return;
    } catch {
      // fallback
    }
  }
  try {
    window.localStorage?.setItem(TERRAFORM_SAVE_KEY, JSON.stringify(clean));
  } catch {
    // memory fallback only
  }
}

export function getTerraformOwnedCount(save: TerraformSave, partId: string): number {
  return save.inventory[partId] ?? 0;
}

export function getTerraformSellableCount(save: TerraformSave, partId: string): number {
  const owned = getTerraformOwnedCount(save, partId);
  const used = countEquippedOccurrences(save.equipped, partId);
  return Math.max(0, owned - used);
}

export function buyTerraformPart(save: TerraformSave, part: PartDefinition): boolean {
  if (part.buyPrice <= 0 || save.credits < part.buyPrice) return false;
  save.credits -= part.buyPrice;
  save.inventory[part.id] = getTerraformOwnedCount(save, part.id) + 1;
  debugLog('UI', `[惑星開拓] パーツ購入: ${part.name} (-${part.buyPrice}CR)`);
  return true;
}

export function sellTerraformPart(save: TerraformSave, part: PartDefinition): boolean {
  if (getTerraformSellableCount(save, part.id) <= 0) return false;
  save.inventory[part.id] = getTerraformOwnedCount(save, part.id) - 1;
  if (save.inventory[part.id] <= 0) delete save.inventory[part.id];
  save.credits += part.sellPrice;
  debugLog('UI', `[惑星開拓] パーツ売却: ${part.name} (+${part.sellPrice}CR)`);
  return true;
}

export function equipTerraformPart(save: TerraformSave, slot: PartSlot, partId: string): boolean {
  const owned = getTerraformOwnedCount(save, partId);
  if (owned <= 0) return false;
  if ((slot === 'weaponR' || slot === 'weaponL') && owned === 1) {
    const otherSlot: PartSlot = slot === 'weaponR' ? 'weaponL' : 'weaponR';
    if (save.equipped[otherSlot] === partId) {
      save.equipped[otherSlot] = save.equipped[slot];
    }
  }
  save.equipped[slot] = partId;
  debugLog('UI', `[惑星開拓] 機体換装 [${slot}]: ${getPartById(partId)?.name ?? partId}`);
  return true;
}

export function applyTerraformShiftOutcome(
  save: TerraformSave,
  returnedSafely: boolean,
  kills: number,
  leadTorsoPct: number,
  pluginPayload?: Record<string, unknown>
): TerraformLastReport {
  const durationSec = typeof pluginPayload?.durationSec === 'number' ? Math.round(pluginPayload.durationSec) : 0;
  const nodesMined = typeof pluginPayload?.nodesMined === 'number' ? Math.floor(pluginPayload.nodesMined) : 0;
  const facilitiesBuilt = typeof pluginPayload?.facilitiesBuilt === 'number' ? Math.floor(pluginPayload.facilitiesBuilt) : 0;
  const itemsCrafted = typeof pluginPayload?.itemsCrafted === 'number' ? Math.floor(pluginPayload.itemsCrafted) : 0;
  const raidsRepelled = typeof pluginPayload?.raidsRepelled === 'number' ? Math.floor(pluginPayload.raidsRepelled) : 0;
  const prevOverall = typeof pluginPayload?.prevOverall === 'number' ? Math.round(pluginPayload.prevOverall) : getTerraformOverallProgress(save);
  const creditsEarned = typeof pluginPayload?.creditsEarned === 'number' ? Math.round(pluginPayload.creditsEarned) : 0;

  save.playTimeSec += durationSec;
  save.totalKills += kills;

  const xpResult = awardMissionXp(save.pilot, {
    cleared: returnedSafely,
    chapterNum: Math.min(6, Math.max(1, getTerraformPhaseInfo(getTerraformOverallProgress(save)).phaseNum + 1)),
    kills,
    eliteKills: raidsRepelled,
    aceKills: 0,
    intelCount: nodesMined + facilitiesBuilt,
    targetsDestroyed: facilitiesBuilt,
    leadTorsoPct,
  });

  const newOverall = getTerraformOverallProgress(save);
  const prevPhase = getTerraformPhaseInfo(prevOverall).phaseNum;
  const newPhase = getTerraformPhaseInfo(newOverall).phaseNum;
  const reachedFullCompletion = prevOverall < 100 && newOverall >= 100;

  const report: TerraformLastReport = {
    returnedSafely,
    durationSec,
    nodesMined,
    facilitiesBuilt,
    itemsCrafted,
    raidsRepelled,
    kills,
    creditsEarned,
    prevOverall,
    newOverall,
    phaseAdvanced: newPhase > prevPhase,
    reachedFullCompletion,
    xpResult,
  };
  save.lastReport = report;
  debugLog(
    'MISSION',
    `[惑星開拓] フィールド作業終了(${returnedSafely ? '帰還保存' : '緊急撤収'}) 建設:${facilitiesBuilt} 採掘:${nodesMined} 襲撃撃退:${raidsRepelled} 開拓度:${prevOverall}%→${newOverall}%`
  );
  return report;
}

// ============================================================================
// INDEPENDENT 3D FRONTIER SANDBOX & CRAFT-SURVIVAL ENGINE
// (Separate axis from combat missions; shares only 3D walker/pilot foundation)
// ============================================================================

type ResourceNodeKind = 'iron_vein' | 'ice_vein' | 'crystal_vein' | 'small_scrap';

interface FieldResourceNode {
  id: string;
  kind: ResourceNodeKind;
  label: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  mined: boolean;
  respawnTimer: number;
  isSmallFootNode: boolean;
  group: THREE.Group;
  ring: THREE.Mesh;
  core: THREE.Mesh;
}

interface PlacedFacilityRuntime {
  record: PlacedFacilityRecord;
  y: number;
  group: THREE.Group;
  animPart: THREE.Object3D | null;
  turretCooldown: number;
  hpBar: THREE.Mesh;
}

interface TerraAtmospherePreset {
  skyColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  groundTint: number;
}

function computeTerraAtmosphere(overallProgress: number, weather: FrontierWeatherId): TerraAtmospherePreset {
  const t = Math.max(0, Math.min(1, overallProgress / 100));
  const lerpHex = (a: number, b: number, k: number): number => {
    const ca = new THREE.Color(a);
    const cb = new THREE.Color(b);
    ca.lerp(cb, k);
    return ca.getHex();
  };
  const lerpNum = (a: number, b: number, k: number): number => a + (b - a) * k;

  let base: TerraAtmospherePreset;
  if (t < 0.35) {
    const k = t / 0.35;
    base = {
      skyColor: lerpHex(0x82442a, 0x917761, k),
      fogDensity: lerpNum(0.0026, 0.0020, k),
      sunColor: lerpHex(0xffb57a, 0xffe0b5, k),
      sunIntensity: lerpNum(3.1, 3.3, k),
      hemiSky: lerpHex(0xe8a87c, 0xd8c6b0, k),
      hemiGround: lerpHex(0x6b321d, 0x614c38, k),
      groundTint: lerpHex(0xc86442, 0xb0805c, k),
    };
  } else if (t < 0.68) {
    const k = (t - 0.35) / 0.33;
    base = {
      skyColor: lerpHex(0x917761, 0x6a9bc2, k),
      fogDensity: lerpNum(0.0020, 0.00135, k),
      sunColor: lerpHex(0xffe0b5, 0xfff3de, k),
      sunIntensity: lerpNum(3.3, 3.5, k),
      hemiSky: lerpHex(0xd8c6b0, 0xb8dcf5, k),
      hemiGround: lerpHex(0x614c38, 0x4c5e54, k),
      groundTint: lerpHex(0xb0805c, 0x868a6d, k),
    };
  } else {
    const k = (t - 0.68) / 0.32;
    base = {
      skyColor: lerpHex(0x6a9bc2, 0x4a94dc, k),
      fogDensity: lerpNum(0.00135, 0.00095, k),
      sunColor: lerpHex(0xfff3de, 0xfffaf0, k),
      sunIntensity: lerpNum(3.5, 3.7, k),
      hemiSky: lerpHex(0xb8dcf5, 0xcceaff, k),
      hemiGround: lerpHex(0x4c5e54, 0x3b633c, k),
      groundTint: lerpHex(0x868a6d, 0x628c56, k),
    };
  }

  if (weather === 'sandstorm') {
    return {
      ...base,
      skyColor: lerpHex(base.skyColor, 0xa86438, 0.58),
      fogDensity: base.fogDensity + 0.0046,
      sunIntensity: base.sunIntensity * 0.72,
    };
  }
  if (weather === 'coldsnap') {
    return {
      ...base,
      skyColor: lerpHex(base.skyColor, 0x6b8fb8, 0.55),
      fogDensity: base.fogDensity + 0.0028,
      sunColor: lerpHex(base.sunColor, 0xcce8ff, 0.5),
      sunIntensity: base.sunIntensity * 0.85,
    };
  }
  return base;
}

function createFacilityMesh(type: BuildableFacilityId, isGhost = false): {
  group: THREE.Group;
  animPart: THREE.Object3D | null;
} {
  const g = new THREE.Group();
  const spec = getBuildableFacilitySpec(type);
  const ghostOpts = isGhost
    ? { transparent: true, opacity: 0.45, depthWrite: false }
    : {};

  const steelMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0x52f295 : 0x505c64,
    roughness: 0.52,
    metalness: 0.68,
    ...ghostOpts,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0x52f295 : spec.accentHex,
    emissive: isGhost ? 0x22c55e : spec.accentHex,
    emissiveIntensity: isGhost ? 0.45 : 0.35,
    roughness: 0.35,
    metalness: 0.4,
    ...ghostOpts,
  });

  let animPart: THREE.Object3D | null = null;

  if (type === 'solar_gen') {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 0.7, 8), steelMat);
    pad.position.y = 0.35;
    g.add(pad);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 3.8, 8), steelMat);
    mast.position.y = 2.2;
    g.add(mast);
    const panelPivot = new THREE.Group();
    panelPivot.position.y = 4.2;
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.22, 3.4),
      new THREE.MeshStandardMaterial({
        color: isGhost ? 0x52f295 : 0x1e3a5f,
        emissive: isGhost ? 0x22c55e : 0x1d4ed8,
        emissiveIntensity: 0.32,
        roughness: 0.2,
        metalness: 0.8,
        ...ghostOpts,
      })
    );
    panel.rotation.x = 0.38;
    panelPivot.add(panel);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.14, 0.25), accentMat);
    frame.position.y = -0.1;
    panelPivot.add(frame);
    g.add(panelPivot);
    animPart = panelPivot;
  } else if (type === 'atmo_tower') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.2, 1.4, 10), steelMat);
    base.position.y = 0.7;
    g.add(base);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.3, 14, 10), steelMat);
    spire.position.y = 7.6;
    g.add(spire);
    const rotor = new THREE.Group();
    rotor.position.y = 11.2;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.4, 3.4), accentMat);
      fin.position.set(Math.cos(ang) * 2.5, 0, Math.sin(ang) * 2.5);
      fin.rotation.y = -ang;
      rotor.add(fin);
    }
    g.add(rotor);
    animPart = rotor;
  } else if (type === 'ice_drill') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.1, 5.2), steelMat);
    base.position.y = 0.55;
    g.add(base);
    for (const [lx, lz] of [
      [-2.1, -2.1],
      [2.1, -2.1],
      [-2.1, 2.1],
      [2.1, 2.1],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 7.2, 6), steelMat);
      leg.position.set(lx, 4.1, lz);
      g.add(leg);
    }
    const crown = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.0, 4.8), steelMat);
    crown.position.y = 7.8;
    g.add(crown);
    const auger = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6.2, 8), accentMat);
    auger.rotation.x = Math.PI;
    auger.position.y = 3.8;
    g.add(auger);
    animPart = auger;
  } else if (type === 'bio_dome') {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.4, 1.1, 16), steelMat);
    ring.position.y = 0.55;
    g.add(ring);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(4.8, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({
        color: isGhost ? 0x52f295 : 0x86efac,
        emissive: isGhost ? 0x22c55e : 0x15803d,
        emissiveIntensity: 0.32,
        roughness: 0.15,
        metalness: 0.15,
        transparent: true,
        opacity: isGhost ? 0.42 : 0.62,
      })
    );
    dome.position.y = 1.0;
    g.add(dome);
    const treeCore = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.6, 8), accentMat);
    treeCore.position.y = 2.8;
    g.add(treeCore);
    animPart = treeCore;
  } else if (type === 'workbench') {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.7, 4.6), steelMat);
    pad.position.y = 0.35;
    g.add(pad);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.5, 2.2), steelMat);
    bench.position.set(0, 1.45, -0.6);
    g.add(bench);
    const holo = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.18), accentMat);
    holo.position.set(0, 3.0, -0.6);
    g.add(holo);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.4, 1.7), accentMat);
    crate.position.set(-2.0, 1.4, 1.1);
    g.add(crate);
    animPart = holo;
  } else {
    // auto_turret
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.7, 2.4, 8), steelMat);
    ped.position.y = 1.2;
    g.add(ped);
    const head = new THREE.Group();
    head.position.y = 2.8;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 2.1), steelMat);
    head.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 2.6, 6), accentMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.1, 1.45);
    head.add(barrel);
    g.add(head);
    animPart = head;
  }

  return { group: g, animPart };
}

export class TerraformBattlePlugin implements BattleModePlugin {
  public readonly modeId = 'terraform' as const;
  public readonly modeName = '惑星環境開拓';
  public readonly leadCallsign = '開拓1号機 テラ・ウォーカー';
  public readonly disableStoryPursuit = true;
  public readonly disableWingman = true;
  public readonly isSandboxFrontier = true;

  private save: TerraformSave;
  private onSaveDirty: () => void;

  private rootGroup: THREE.Group | null = null;
  private sceneryGroup: THREE.Group | null = null;
  private waterMeshes: THREE.Mesh[] = [];
  private nodes: FieldResourceNode[] = [];
  private builtFacilities: PlacedFacilityRuntime[] = [];

  private basePadPos = { x: 0, y: 0, z: 162 };
  private baseBeaconMesh: THREE.Mesh | null = null;

  // Build Mode state
  private buildMode = false;
  private selectedBuildId: BuildableFacilityId = 'solar_gen';
  private buildRotY = 0;
  private ghostGroup: THREE.Group | null = null;
  private ghostType: BuildableFacilityId | null = null;
  private ghostPos = { x: 0, y: 0, z: 0 };
  private ghostValid = false;
  private ghostInvalidReason = '';

  // Field Craft Overlay state
  private craftModalOpen = false;
  private lastCtx: BattlePluginContext | null = null;

  // Survival & Environment state
  private o2 = 100;
  private temp = 100;
  private weather: FrontierWeatherId = 'calm';
  private weatherTimer = 58;
  private productionTimer = 0;
  private survivalAlarmCd = 0;
  private hudSyncTimer = 0;

  // Base Raid state (Human -> Rush to Walker -> Intercept!)
  private raidState: 'peace' | 'warning' | 'active' = 'peace';
  private raidTimer = 85;
  private raidCountThisShift = 0;

  // Session stats
  private startOverall = 0;
  private lastRenderedPhase = 0;
  private lastAtmoVisualProgress = -10;
  private shiftElapsed = 0;
  private shiftNodesMined = 0;
  private shiftFacilitiesBuilt = 0;
  private shiftItemsCrafted = 0;
  private shiftRaidsRepelled = 0;
  private shiftCreditsEarned = 0;

  private groundMatRef: THREE.MeshStandardMaterial | null = null;
  private savedGroundColor: THREE.Color | null = null;
  private boundHudClicks: Array<{ el: HTMLElement; handler: EventListener }> = [];
  private pioneer: PioneerMechPlugin;

  constructor(save: TerraformSave, onSaveDirty: () => void) {
    this.save = save;
    this.onSaveDirty = onSaveDirty;
    this.startOverall = getTerraformOverallProgress(save);
    this.pioneer = new PioneerMechPlugin({
      getUpgradeLevel: (id) => this.save.upgrades[id] ?? 0,
      addResources: (delta, credits = 0) => {
        const added = addResourceCapped(this.save, delta);
        if (credits > 0) {
          this.save.credits += credits;
          this.shiftCreditsEarned += credits;
        }
        return added;
      },
      boostTerraforming: (delta) => {
        if (delta.atmosphere) {
          this.save.atmosphere = Math.min(100, Math.round((this.save.atmosphere + delta.atmosphere) * 10) / 10);
        }
        if (delta.hydrosphere) {
          this.save.hydrosphere = Math.min(100, Math.round((this.save.hydrosphere + delta.hydrosphere) * 10) / 10);
        }
        if (delta.biosphere) {
          this.save.biosphere = Math.min(100, Math.round((this.save.biosphere + delta.biosphere) * 10) / 10);
        }
        if (this.lastCtx) {
          this.refreshAtmosphereAndScenery(this.lastCtx);
        }
      },
      damageNearbyResourceNodes: (ctx, x, z, radius, damage) => {
        let hit = false;
        for (const node of this.nodes) {
          if (node.mined) continue;
          if (Math.hypot(node.x - x, node.z - z) <= radius) {
            hit = true;
            node.hp -= damage;
            if (node.hp <= 0) {
              this.harvestResourceNode(ctx, node, true);
            }
          }
        }
        return hit;
      },
      isBuildOrModalOpen: () => this.buildMode || this.craftModalOpen,
      getBasePadPos: () => this.basePadPos,
      onDirty: () => this.onSaveDirty(),
    });
  }

  public getGroundHeightOffset(x: number, z: number): number {
    return this.pioneer.getGroundHeightOffset(x, z);
  }

  public suppressDefaultCombatFire(): boolean {
    return this.pioneer.suppressDefaultCombatFire();
  }

  public onMissionStart(ctx: BattlePluginContext): void {
    this.cleanup(ctx);
    this.lastCtx = ctx;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'terraform_sandbox_root';
    ctx.scene.add(this.rootGroup);

    this.sceneryGroup = new THREE.Group();
    this.rootGroup.add(this.sceneryGroup);

    this.nodes = [];
    this.builtFacilities = [];
    this.waterMeshes = [];
    this.buildMode = false;
    this.craftModalOpen = false;
    this.o2 = 100;
    this.temp = 100;
    this.weather = 'calm';
    this.weatherTimer = 55;
    this.productionTimer = 0;
    this.raidState = 'peace';
    this.raidTimer = 82;
    this.shiftElapsed = 0;
    this.shiftNodesMined = 0;
    this.shiftFacilitiesBuilt = 0;
    this.shiftItemsCrafted = 0;
    this.shiftRaidsRepelled = 0;
    this.shiftCreditsEarned = 0;
    this.startOverall = getTerraformOverallProgress(this.save);
    this.lastRenderedPhase = 0;
    this.lastAtmoVisualProgress = -10;

    // Set base pad right behind initial spawn so sightline is wide open
    const playerStart = ctx.getPlayerPos();
    const padX = playerStart.x;
    const padZ = playerStart.z - 16;
    const padY = ctx.getFloorHeightAt(padX, padZ, 0, 4);
    this.basePadPos = { x: padX, y: padY, z: padZ };

    // 0. Initialize Terraforming-only Pioneer Mech Plugin (Rotary Drill, Deformable Terrain, Sonar)
    this.pioneer.init(ctx, this.rootGroup);

    // 1. Atmosphere & Scenery reflecting live planetary progress
    this.refreshAtmosphereAndScenery(ctx, true);

    // 2. Spawn Outpost Command Pad (Shelter + Return Terminal + +20kW starter power)
    this.spawnOutpostCommandPad();

    // 3. Reload all persisted 3D facilities from save
    for (const rec of this.save.placedFacilities) {
      this.spawnBuiltFacilityMesh(ctx, rec);
    }

    // 4. Spawn Resource Veins (Large veins for Walker + Small scrap for Human mode)
    this.spawnFieldResourceNodes(ctx);

    // 5. Show dedicated Frontier Survival HUD & bind interactive buttons
    this.showFieldHud(true);
    this.bindFieldHudButtons();
    this.syncFieldHud(ctx);
    this.pioneer.syncPioneerHud(ctx);

    const overall = getTerraformOverallProgress(this.save);
    ctx.setPhaseBanner(
      `レド・アース開拓フィールド // [左クリック/F]ドリル掘削・[Q]地下スキャン・[V]開拓⇔戦闘・[B]建設`,
      5.0,
      'phase'
    );
    ctx.setRadioMessage(
      `開拓管制「開拓仕様ウォーカー降下完了（総合開拓度${overall}%）。[左クリック/F]で回転ドリル掘削、[Q]で地下鉱脈スキャナー、[右クリック]で緑化・整地！ 襲撃時は[V]で戦闘武装仕様へ切替できます！」`
    );
    debugLog(
      'MISSION',
      `[惑星開拓] サンドボックス出撃: 開拓度${overall}% / 設置済施設:${this.builtFacilities.length} / 襲撃:${this.save.raidsEnabled ? 'ON' : 'OFF'}`
    );
  }

  private applyGroundTint(ctx: BattlePluginContext, tintHex: number): void {
    this.pioneer.setGroundTint(tintHex);
    if (!this.groundMatRef) {
      ctx.world.worldGroup.traverse((obj) => {
        if (this.groundMatRef) return;
        if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.PlaneGeometry) {
          const mat = obj.material;
          if (mat instanceof THREE.MeshStandardMaterial) {
            this.groundMatRef = mat;
            this.savedGroundColor = mat.color.clone();
          }
        }
      });
    }
    if (this.groundMatRef) {
      this.groundMatRef.color.setHex(tintHex);
      this.groundMatRef.needsUpdate = true;
    }
  }

  private refreshAtmosphereAndScenery(ctx: BattlePluginContext, force = false): void {
    const overall = getTerraformOverallProgress(this.save);
    const phaseNum = getTerraformPhaseInfo(overall).phaseNum;
    if (force || Math.abs(overall - this.lastAtmoVisualProgress) >= 1) {
      this.lastAtmoVisualProgress = overall;
      const atmo = computeTerraAtmosphere(overall, this.weather);
      ctx.setAtmosphere?.(atmo);
      this.applyGroundTint(ctx, atmo.groundTint);
    }
    if (force || phaseNum !== this.lastRenderedPhase) {
      this.lastRenderedPhase = phaseNum;
      this.rebuildEnvironmentScenery(ctx, phaseNum);
    }
  }

  private rebuildEnvironmentScenery(ctx: BattlePluginContext, phaseNum: 1 | 2 | 3 | 4): void {
    if (!this.sceneryGroup) return;
    while (this.sceneryGroup.children.length > 0) {
      this.sceneryGroup.remove(this.sceneryGroup.children[0]);
    }
    this.waterMeshes = [];

    const rockMat = new THREE.MeshStandardMaterial({
      color: phaseNum >= 4 ? 0x5c6858 : phaseNum >= 3 ? 0x736355 : 0x994c31,
      roughness: 0.92,
      metalness: 0.05,
    });
    const rockSpots: Array<[number, number, number]> = [
      [-145, 165, 5.5],
      [148, 160, 6.2],
      [-170, 35, 7.0],
      [172, 22, 6.4],
      [-150, -90, 6.8],
      [152, -95, 7.2],
    ];
    for (const [rx, rz, scale] of rockSpots) {
      const y = ctx.getFloorHeightAt(rx, rz, 0, 2);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 0), rockMat);
      rock.position.set(rx, y + scale * 0.42, rz);
      rock.scale.set(1.3, 0.72, 1.1);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.sceneryGroup.add(rock);
    }

    if (phaseNum >= 3) {
      const waterMat = new THREE.MeshStandardMaterial({
        color: phaseNum >= 4 ? 0x2692c4 : 0x2c789c,
        emissive: 0x0c3448,
        emissiveIntensity: 0.35,
        roughness: 0.16,
        metalness: 0.35,
        transparent: true,
        opacity: 0.84,
      });
      const shoreMat = new THREE.MeshStandardMaterial({
        color: phaseNum >= 4 ? 0x3b6e3f : 0x4f4a3c,
        roughness: 0.95,
      });
      const lakeSpots: Array<[number, number, number]> = [
        [-95, 138, 24],
        [96, 132, 22],
        [-112, -52, 26],
        [114, -46, 25],
      ];
      for (const [lx, lz, radius] of lakeSpots) {
        const ly = ctx.getFloorHeightAt(lx, lz, 0, 2);
        const shore = new THREE.Mesh(new THREE.CircleGeometry(radius + 4.5, 24), shoreMat);
        shore.rotation.x = -Math.PI / 2;
        shore.position.set(lx, ly + 0.08, lz);
        this.sceneryGroup.add(shore);
        const water = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.set(lx, ly + 0.15, lz);
        this.sceneryGroup.add(water);
        this.waterMeshes.push(water);
      }
    }

    if (phaseNum >= 4) {
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.9 });
      const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x357d3b, roughness: 0.82 });
      const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x4ca34c, roughness: 0.78 });
      const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f8c45, roughness: 0.9 });
      const treeSpots: Array<[number, number, number]> = [
        [-68, 165, 1.15],
        [-122, 148, 1.0],
        [70, 160, 1.2],
        [124, 140, 1.05],
        [-138, -28, 1.25],
        [136, -24, 1.15],
        [-48, -110, 1.0],
        [54, -108, 1.05],
      ];
      for (const [tx, tz, sc] of treeSpots) {
        const ty = ctx.getFloorHeightAt(tx, tz, 0, 2);
        const tree = new THREE.Group();
        tree.position.set(tx, ty, tz);
        const patch = new THREE.Mesh(new THREE.CircleGeometry(6.5 * sc, 12), grassMat);
        patch.rotation.x = -Math.PI / 2;
        patch.position.y = 0.12;
        tree.add(patch);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * sc, 0.75 * sc, 5.5 * sc, 7), trunkMat);
        trunk.position.y = 2.75 * sc;
        tree.add(trunk);
        const cone1 = new THREE.Mesh(new THREE.ConeGeometry(3.4 * sc, 6.2 * sc, 8), leafMat1);
        cone1.position.y = 6.8 * sc;
        tree.add(cone1);
        const cone2 = new THREE.Mesh(new THREE.ConeGeometry(2.5 * sc, 5.0 * sc, 8), leafMat2);
        cone2.position.y = 10.2 * sc;
        tree.add(cone2);
        this.sceneryGroup.add(tree);
      }
    }
  }

  private spawnOutpostCommandPad(): void {
    if (!this.rootGroup) return;
    const g = new THREE.Group();
    g.position.set(this.basePadPos.x, this.basePadPos.y, this.basePadPos.z);

    const padMat = new THREE.MeshStandardMaterial({ color: 0x3b484f, roughness: 0.6, metalness: 0.7 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8.5, 0.6, 12), padMat);
    pad.position.y = 0.3;
    pad.receiveShadow = true;
    g.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6.2, 6.8, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.65;
    g.add(ring);

    const terminal = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 1.4), padMat);
    terminal.position.set(0, 1.9, -4.8);
    g.add(terminal);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 0.15), trimMat);
    screen.position.set(0, 2.4, -4.05);
    g.add(screen);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.85, 28, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.16, depthWrite: false })
    );
    beacon.position.y = 14;
    g.add(beacon);
    this.baseBeaconMesh = beacon;

    this.rootGroup.add(g);
  }

  private spawnBuiltFacilityMesh(ctx: BattlePluginContext, rec: PlacedFacilityRecord): PlacedFacilityRuntime {
    const y = ctx.getFloorHeightAt(rec.x, rec.z, 0, 2);
    const { group, animPart } = createFacilityMesh(rec.type, false);
    group.position.set(rec.x, y, rec.z);
    group.rotation.y = rec.rotY;

    const hpBar = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 0.35),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
    );
    hpBar.position.set(0, rec.type === 'atmo_tower' ? 15.5 : 8.2, 0);
    hpBar.visible = rec.hp < rec.maxHp;
    group.add(hpBar);

    this.rootGroup?.add(group);
    const runtime: PlacedFacilityRuntime = {
      record: rec,
      y,
      group,
      animPart,
      turretCooldown: 0.5,
      hpBar,
    };
    this.builtFacilities.push(runtime);
    return runtime;
  }

  private spawnFieldResourceNodes(ctx: BattlePluginContext): void {
    if (!this.rootGroup) return;
    const spots: Array<{ x: number; z: number; kind: ResourceNodeKind }> = [
      // Close small scrap & crystal clusters (easy to gather on foot!)
      { x: this.basePadPos.x - 24, z: this.basePadPos.z + 8, kind: 'small_scrap' },
      { x: this.basePadPos.x + 26, z: this.basePadPos.z + 4, kind: 'small_scrap' },
      { x: this.basePadPos.x - 18, z: this.basePadPos.z - 22, kind: 'small_scrap' },
      { x: this.basePadPos.x + 22, z: this.basePadPos.z - 26, kind: 'small_scrap' },
      // Mid/Outer heavy veins (great for Walker mining!)
      { x: -56, z: 122, kind: 'iron_vein' },
      { x: 58, z: 118, kind: 'ice_vein' },
      { x: -78, z: 54, kind: 'ice_vein' },
      { x: 76, z: 48, kind: 'iron_vein' },
      { x: -46, z: 22, kind: 'crystal_vein' },
      { x: 48, z: 16, kind: 'crystal_vein' },
      { x: -72, z: -48, kind: 'iron_vein' },
      { x: 70, z: -44, kind: 'ice_vein' },
      { x: 0, z: -68, kind: 'crystal_vein' },
    ];

    spots.forEach((sp, idx) => {
      const ny = ctx.getFloorHeightAt(sp.x, sp.z, 0, 2);
      const isSmall = sp.kind === 'small_scrap';
      const colorHex =
        sp.kind === 'ice_vein'
          ? 0x67e8f9
          : sp.kind === 'crystal_vein'
          ? 0xc084fc
          : sp.kind === 'small_scrap'
          ? 0xfbbf24
          : 0xd97706;
      const label =
        sp.kind === 'ice_vein'
          ? '大型地下氷床'
          : sp.kind === 'crystal_vein'
          ? '希少結晶鉱脈'
          : sp.kind === 'small_scrap'
          ? '表層スクラップ塊（徒歩回収向）'
          : '大型赤鉄鉱脈';

      const group = new THREE.Group();
      group.position.set(sp.x, ny, sp.z);

      const coreMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: isSmall ? 0.35 : 0.55,
        roughness: 0.3,
        metalness: 0.35,
      });
      const core = new THREE.Mesh(
        isSmall ? new THREE.DodecahedronGeometry(1.1, 0) : new THREE.OctahedronGeometry(2.4, 0),
        coreMat
      );
      core.position.y = isSmall ? 1.1 : 3.0;
      if (!isSmall) core.scale.set(0.9, 1.45, 0.9);
      core.castShadow = true;
      group.add(core);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(isSmall ? 1.8 : 3.4, isSmall ? 2.2 : 4.0, 20),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.2;
      group.add(ring);

      this.rootGroup!.add(group);
      const maxHp = isSmall ? 20 : 60;
      this.nodes.push({
        id: `res_${idx + 1}`,
        kind: sp.kind,
        label,
        x: sp.x,
        y: ny,
        z: sp.z,
        hp: maxHp,
        maxHp,
        mined: false,
        respawnTimer: 0,
        isSmallFootNode: isSmall,
        group,
        ring,
        core,
      });
    });
  }

  private harvestResourceNode(ctx: BattlePluginContext, node: FieldResourceNode, viaWalkerAttack: boolean): void {
    if (node.mined) return;
    node.mined = true;
    node.hp = 0;
    node.respawnTimer = 42;
    node.group.visible = false;

    const laserLv = this.save.upgrades.mining_laser ?? 0;
    const yieldMult = 1 + laserLv * 0.4;
    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    const walkerHeavyBonus = !onFoot && !node.isSmallFootNode ? 1.25 : 1.0;
    const mult = yieldMult * walkerHeavyBonus;

    let gain: Partial<ResourceCost> = {};
    if (node.kind === 'small_scrap') {
      gain = { iron: Math.round(9 * mult), crystal: Math.round(2 * mult) };
    } else if (node.kind === 'iron_vein') {
      gain = { iron: Math.round(22 * mult), crystal: Math.round(2 * mult) };
    } else if (node.kind === 'ice_vein') {
      gain = { ice: Math.round(20 * mult), iron: Math.round(4 * mult) };
    } else {
      gain = { crystal: Math.round(9 * mult), iron: Math.round(6 * mult) };
    }

    const added = addResourceCapped(this.save, gain);
    this.shiftNodesMined += 1;
    this.save.totalNodesMined += 1;
    this.shiftCreditsEarned += node.isSmallFootNode ? 35 : 80;
    this.save.credits += node.isSmallFootNode ? 35 : 80;
    this.onSaveDirty();

    ctx.playPickup?.();
    ctx.spawnSparks(node.x, node.y + 2.0, node.z, 0x67e8f9, 18);
    if (viaWalkerAttack) {
      ctx.spawnExplosion(node.x, node.y + 1.8, node.z, 0.65);
    }

    const gainParts = [
      added.iron > 0 ? `鉄材+${added.iron}` : '',
      added.ice > 0 ? `氷/水+${added.ice}` : '',
      added.crystal > 0 ? `結晶+${added.crystal}` : '',
    ]
      .filter(Boolean)
      .join(' / ');
    ctx.setRadioMessage(
      `開拓管制「${node.label}を採掘！（${gainParts || '倉庫満杯――作業台・カーゴ増設推奨'}）」`
    );
    this.syncFieldHud(ctx);
  }

  private ensureGhostMesh(type: BuildableFacilityId): void {
    if (!this.rootGroup) return;
    if (this.ghostGroup && this.ghostType === type) return;
    if (this.ghostGroup) {
      this.rootGroup.remove(this.ghostGroup);
      this.ghostGroup = null;
    }
    const built = createFacilityMesh(type, true);
    this.ghostGroup = built.group;
    this.ghostType = type;
    this.rootGroup.add(this.ghostGroup);
  }

  private updateBuildGhost(ctx: BattlePluginContext): void {
    if (!this.buildMode) {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      return;
    }
    this.ensureGhostMesh(this.selectedBuildId);
    if (!this.ghostGroup) return;

    const pos = ctx.getPlayerPos();
    const yaw = ctx.getCameraYaw?.() ?? 0;
    const dist = ctx.getActiveUnit?.() === 'pilot' ? 9.5 : 13.5;
    const gx = Math.max(-185, Math.min(185, pos.x - Math.sin(yaw) * dist));
    const gz = Math.max(-185, Math.min(185, pos.z - Math.cos(yaw) * dist));
    const gy = ctx.getFloorHeightAt(gx, gz, pos.y, 2.5);

    this.ghostPos = { x: gx, y: gy, z: gz };
    this.ghostGroup.visible = true;
    this.ghostGroup.position.set(gx, gy, gz);
    this.ghostGroup.rotation.y = this.buildRotY;

    const spec = getBuildableFacilitySpec(this.selectedBuildId);
    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    const cost = getDiscountedBuildCost(spec.cost, onFoot);

    let valid = true;
    let reason = '';
    if (!canAffordCost(this.save, cost)) {
      valid = false;
      reason = `資源不足（鉄${cost.iron}/氷${cost.ice}/結晶${cost.crystal}）`;
    } else if (Math.hypot(gx - this.basePadPos.x, gz - this.basePadPos.z) < 10.5) {
      valid = false;
      reason = '拠点コマンドパッドに近すぎます';
    } else {
      for (const f of this.builtFacilities) {
        const fSpec = getBuildableFacilitySpec(f.record.type);
        if (Math.hypot(gx - f.record.x, gz - f.record.z) < spec.radius + fSpec.radius + 1.8) {
          valid = false;
          reason = '他の設備と干渉しています';
          break;
        }
      }
    }

    this.ghostValid = valid;
    this.ghostInvalidReason = reason;
    const tint = valid ? 0x4ade80 : 0xef4444;
    this.ghostGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.color.setHex(tint);
        obj.material.emissive.setHex(tint);
      }
    });
  }

  private tryPlaceSelectedFacility(ctx: BattlePluginContext): boolean {
    if (!this.buildMode) return false;
    this.updateBuildGhost(ctx);
    if (!this.ghostValid) {
      ctx.playAlarm(310);
      ctx.setRadioMessage(`建設エラー「${this.ghostInvalidReason || 'ここには設置できません'}」`);
      return true;
    }
    const spec = getBuildableFacilitySpec(this.selectedBuildId);
    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    const cost = getDiscountedBuildCost(spec.cost, onFoot);
    if (!spendCost(this.save, cost)) {
      ctx.playAlarm(310);
      return true;
    }

    const rec: PlacedFacilityRecord = {
      uid: `fac_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
      type: spec.id,
      x: Math.round(this.ghostPos.x * 10) / 10,
      z: Math.round(this.ghostPos.z * 10) / 10,
      rotY: this.buildRotY,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
    };
    this.save.placedFacilities.push(rec);
    this.save.totalFacilitiesBuilt += 1;
    this.shiftFacilitiesBuilt += 1;

    // Immediate small terraforming boost on construction!
    if (spec.id === 'atmo_tower') this.save.atmosphere = Math.min(100, Math.round((this.save.atmosphere + 2.5) * 10) / 10);
    if (spec.id === 'ice_drill') this.save.hydrosphere = Math.min(100, Math.round((this.save.hydrosphere + 2.5) * 10) / 10);
    if (spec.id === 'bio_dome') this.save.biosphere = Math.min(100, Math.round((this.save.biosphere + 3.0) * 10) / 10);

    this.spawnBuiltFacilityMesh(ctx, rec);
    this.onSaveDirty();
    ctx.playPurchase?.();
    ctx.spawnSparks(rec.x, this.ghostPos.y + 2.4, rec.z, spec.accentHex, 24);
    ctx.setRadioMessage(
      `開拓管制「${spec.name} を現地建設完了！${onFoot ? '（人間モード職人割引 -15% 適用）' : ''}」`
    );
    this.refreshAtmosphereAndScenery(ctx);
    this.syncFieldHud(ctx);
    return true;
  }

  private tryDismantleNearestFacility(ctx: BattlePluginContext): boolean {
    const pos = ctx.getPlayerPos();
    let bestIdx = -1;
    let bestD = 12.0;
    for (let i = 0; i < this.builtFacilities.length; i++) {
      const f = this.builtFacilities[i];
      const d = Math.hypot(pos.x - f.record.x, pos.z - f.record.z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return false;
    const target = this.builtFacilities[bestIdx];
    const spec = getBuildableFacilitySpec(target.record.type);
    this.rootGroup?.remove(target.group);
    this.builtFacilities.splice(bestIdx, 1);
    const saveIdx = this.save.placedFacilities.findIndex((x) => x.uid === target.record.uid);
    if (saveIdx >= 0) this.save.placedFacilities.splice(saveIdx, 1);

    // 70% refund
    addResourceCapped(this.save, {
      iron: Math.round(spec.cost.iron * 0.7),
      ice: Math.round(spec.cost.ice * 0.7),
      crystal: Math.round(spec.cost.crystal * 0.7),
    });
    this.onSaveDirty();
    ctx.playUiClick?.();
    ctx.spawnSparks(target.record.x, target.y + 2, target.record.z, 0xfbbf24, 14);
    ctx.setRadioMessage(`開拓管制「${spec.name} を解体撤去しました（資材70%回収）。」`);
    this.syncFieldHud(ctx);
    return true;
  }

  private useConsumable(ctx: BattlePluginContext, id: FrontierConsumableId): boolean {
    const cnt = this.save.consumables[id] ?? 0;
    if (cnt <= 0) {
      ctx.playAlarm(300);
      ctx.setRadioMessage('開拓管制「在庫がありません。[K]クラフトメニューで作成してください。」');
      return true;
    }
    this.save.consumables[id] = cnt - 1;
    this.onSaveDirty();
    ctx.playPickup?.();
    if (id === 'o2_pack') {
      this.o2 = 100;
      this.temp = 100;
      ctx.healPlayer?.({ pilotHp: 100 });
      ctx.setRadioMessage('開拓管制「携帯酸素・保温パックを使用！ 酸素・環境温度・歩兵HPが全回復！」');
    } else {
      ctx.healPlayer?.({ walkerArmor: 50, walkerFuel: 100 });
      ctx.setRadioMessage('開拓管制「ウォーカー緊急修理キットを使用！ 全装甲+50%・燃料全回復！」');
    }
    this.syncFieldHud(ctx);
    return true;
  }

  private toggleCraftModal(ctx: BattlePluginContext, forceState?: boolean): void {
    const next = typeof forceState === 'boolean' ? forceState : !this.craftModalOpen;
    this.craftModalOpen = next;
    const modal = document.getElementById('tf-craft-modal');
    if (modal) {
      modal.classList.toggle('hidden', !next);
    }
    if (next) {
      this.buildMode = false;
      ctx.exitPointerLock?.();
      this.renderCraftModal(ctx);
    }
    this.syncFieldHud(ctx);
  }

  public onKeyDown(ctx: BattlePluginContext, code: string, repeat: boolean): boolean {
    if (repeat) return false;
    this.lastCtx = ctx;

    if (code === 'Escape' && this.craftModalOpen) {
      this.toggleCraftModal(ctx, false);
      return true;
    }
    if (code === 'KeyK') {
      ctx.playUiClick?.();
      this.toggleCraftModal(ctx);
      return true;
    }
    if (this.craftModalOpen) {
      return false;
    }
    if (code === 'KeyB') {
      this.buildMode = !this.buildMode;
      ctx.playUiClick?.();
      if (this.buildMode) {
        const spec = getBuildableFacilitySpec(this.selectedBuildId);
        ctx.setRadioMessage(
          `建設モードON「${spec.name} を選択中。[1-6]切替 / [R]回転 / [E・左クリック]設置 / [X]解体 / [B]終了」`
        );
      } else {
        ctx.setRadioMessage('建設モードOFF「通常操作へ戻りました。」');
      }
      this.syncFieldHud(ctx);
      return true;
    }
    if (code === 'KeyT') {
      const res = ctx.togglePilotDismount?.() ?? 'none';
      if (res === 'dismounted') {
        ctx.setRadioMessage(
          '開拓管制「人間モードへ移行！ [B]建設コスト-15%割引・設備修理・小型スクラップ回収に最適です。」'
        );
      } else if (res === 'reboarded') {
        ctx.setRadioMessage(
          '開拓管制「ウォーカーへ再搭乗！ 環境シールド稼働・重採掘・襲撃迎撃が可能です！」'
        );
      } else if (res === 'too_far') {
        ctx.playAlarm(320);
        ctx.setRadioMessage('開拓管制「駐機中のウォーカーから離れています！ 機体へ接近して[E]または[T]で搭乗してください。」');
      }
      this.syncFieldHud(ctx);
      return true;
    }
    if (code === 'KeyJ') {
      ctx.playPurchase?.();
      this.onSaveDirty();
      ctx.requestReturnToBase?.();
      return true;
    }
    if (code === 'Digit7') {
      return this.useConsumable(ctx, 'o2_pack');
    }
    if (code === 'Digit8') {
      return this.useConsumable(ctx, 'repair_kit');
    }

    if (this.buildMode) {
      const idxMap: Record<string, BuildableFacilityId> = {
        Digit1: 'solar_gen',
        Digit2: 'atmo_tower',
        Digit3: 'ice_drill',
        Digit4: 'bio_dome',
        Digit5: 'workbench',
        Digit6: 'auto_turret',
      };
      if (idxMap[code]) {
        this.selectedBuildId = idxMap[code];
        ctx.playUiClick?.();
        this.syncFieldHud(ctx);
        return true;
      }
      if (code === 'KeyR') {
        this.buildRotY = (this.buildRotY + Math.PI / 4) % (Math.PI * 2);
        ctx.playUiClick?.();
        return true;
      }
      if (code === 'KeyX' || code === 'Delete') {
        return this.tryDismantleNearestFacility(ctx);
      }
    } else if (this.pioneer.onKeyDown(ctx, code, repeat)) {
      return true;
    }
    return false;
  }

  public onMouseDown(ctx: BattlePluginContext, button: number): boolean {
    if (this.craftModalOpen) return true;
    if (this.buildMode && button === 0) {
      return this.tryPlaceSelectedFacility(ctx);
    }
    if (this.buildMode && button === 2) {
      this.buildMode = false;
      ctx.playUiClick?.();
      this.syncFieldHud(ctx);
      return true;
    }
    return false;
  }

  public onInteract(ctx: BattlePluginContext): boolean {
    if (this.buildMode) {
      return this.tryPlaceSelectedFacility(ctx);
    }
    const pos = ctx.getPlayerPos();
    const onFoot = ctx.getActiveUnit?.() === 'pilot';

    // 1. If on foot and right next to parked walker, let game.ts re-board immediately (especially during raids!)
    const parked = ctx.getParkedWalkerPos?.();
    if (onFoot && parked && Math.hypot(pos.x - parked.x, pos.z - parked.z) <= 7.2) {
      return false;
    }

    // 2. Check resource nodes within reach
    for (const node of this.nodes) {
      if (node.mined) continue;
      const reach = node.isSmallFootNode ? 9.5 : 13.5;
      if (Math.hypot(pos.x - node.x, pos.z - node.z) <= reach) {
        if (!node.isSmallFootNode && onFoot) {
          // On foot can chip away at large veins slowly, encouraging walker use for heavy mining
          node.hp -= 18;
          ctx.playPickup?.();
          ctx.spawnSparks(node.x, node.y + 2.0, node.z, 0x67e8f9, 10);
          if (node.hp <= 0) {
            this.harvestResourceNode(ctx, node, false);
          } else {
            ctx.setRadioMessage(
              `開拓管制「大型鉱脈を掘削中（残${Math.ceil(node.hp)}）――ウォーカー搭乗で高速採掘＆獲得量+25%！」`
            );
          }
          return true;
        }
        this.harvestResourceNode(ctx, node, false);
        return true;
      }
    }

    // 3. Check damaged built facilities for on-foot repair or workbench craft
    for (const f of this.builtFacilities) {
      if (Math.hypot(pos.x - f.record.x, pos.z - f.record.z) <= 10.0) {
        if (f.record.hp < f.record.maxHp) {
          const thrLv = this.save.upgrades.frontier_thruster ?? 0;
          const repairAmt = Math.round((onFoot ? 45 : 22) * (1 + thrLv * 0.35));
          f.record.hp = Math.min(f.record.maxHp, f.record.hp + repairAmt);
          f.hpBar.visible = f.record.hp < f.record.maxHp;
          f.hpBar.scale.x = Math.max(0.05, f.record.hp / f.record.maxHp);
          ctx.playPurchase?.();
          ctx.spawnSparks(f.record.x, f.y + 2.5, f.record.z, 0x4ade80, 14);
          ctx.setRadioMessage(
            `開拓管制「${getBuildableFacilitySpec(f.record.type).name} を修理しました（耐久 ${Math.round(f.record.hp)}/${f.record.maxHp}）」`
          );
          this.onSaveDirty();
          return true;
        }
        if (f.record.type === 'workbench') {
          this.toggleCraftModal(ctx, true);
          return true;
        }
      }
    }

    // 4. Outpost Command Pad: Return to Base & Save
    if (Math.hypot(pos.x - this.basePadPos.x, pos.z - this.basePadPos.z) <= 11.0) {
      ctx.playPurchase?.();
      this.onSaveDirty();
      ctx.requestReturnToBase?.();
      return true;
    }

    return false;
  }

  public getInteractPrompt(ctx: BattlePluginContext): string | null {
    if (this.buildMode) {
      const spec = getBuildableFacilitySpec(this.selectedBuildId);
      return this.ghostValid
        ? `[E / 左クリック] ${spec.name} を建設 ／ [R]回転 ／ [B]終了`
        : `建設不可: ${this.ghostInvalidReason}（[1-6]設備変更 / [B]終了）`;
    }
    const pos = ctx.getPlayerPos();
    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    const parked = ctx.getParkedWalkerPos?.();
    if (onFoot && parked && Math.hypot(pos.x - parked.x, pos.z - parked.z) <= 7.2) {
      return this.raidState !== 'peace'
        ? '⚠ [E / F] 駐機ウォーカーへ急いで搭乗！（迎撃態勢）'
        : '[E / F] 駐機中のテラ・ウォーカーに搭乗';
    }
    for (const node of this.nodes) {
      if (node.mined) continue;
      const reach = node.isSmallFootNode ? 9.5 : 13.5;
      if (Math.hypot(pos.x - node.x, pos.z - node.z) <= reach) {
        return `[E] ${node.label} を採掘${!node.isSmallFootNode && !onFoot ? '（重機ボーナス+25%）' : ''}`;
      }
    }
    for (const f of this.builtFacilities) {
      if (Math.hypot(pos.x - f.record.x, pos.z - f.record.z) <= 10.0) {
        if (f.record.hp < f.record.maxHp) {
          return `[E] ${getBuildableFacilitySpec(f.record.type).name} を修理 (${Math.round(f.record.hp)}/${f.record.maxHp})`;
        }
        if (f.record.type === 'workbench') {
          return '[E / K] クラフト作業台を開く';
        }
      }
    }
    if (Math.hypot(pos.x - this.basePadPos.x, pos.z - this.basePadPos.z) <= 11.0) {
      return '[E / H] 開拓拠点へ帰還してセーブ（格納庫・カスタムへ）';
    }
    return null;
  }

  public onProjectileHitCheck(
    ctx: BattlePluginContext,
    _ox: number,
    _oy: number,
    _oz: number,
    nx: number,
    ny: number,
    nz: number,
    damage: number
  ): boolean {
    const laserMult = 1 + (this.save.upgrades.mining_laser ?? 0) * 0.4;
    for (const node of this.nodes) {
      if (node.mined) continue;
      const hitR = node.isSmallFootNode ? 2.4 : 4.2;
      if (Math.hypot(nx - node.x, nz - node.z) <= hitR && ny >= node.y - 0.5 && ny <= node.y + 6.5) {
        node.hp -= Math.max(12, damage * laserMult);
        ctx.spawnSparks(nx, ny, nz, 0x67e8f9, 10);
        if (node.hp <= 0) {
          this.harvestResourceNode(ctx, node, true);
        }
        return true;
      }
    }
    return false;
  }

  public onMeleeHitCheck(
    ctx: BattlePluginContext,
    x: number,
    z: number,
    _fwdX: number,
    _fwdZ: number,
    range: number,
    damage: number
  ): boolean {
    const laserMult = 1 + (this.save.upgrades.mining_laser ?? 0) * 0.4;
    let hit = false;
    for (const node of this.nodes) {
      if (node.mined) continue;
      if (Math.hypot(node.x - x, node.z - z) <= range + 3.5) {
        hit = true;
        node.hp -= Math.max(24, damage * 1.45 * laserMult);
        ctx.spawnSparks(node.x, node.y + 2.2, node.z, 0x67e8f9, 14);
        if (node.hp <= 0) {
          this.harvestResourceNode(ctx, node, true);
        }
      }
    }
    return hit;
  }

  public onEnemyKilled(ctx: BattlePluginContext): void {
    const bonus = addResourceCapped(this.save, { iron: 6, crystal: 3 });
    this.save.credits += 110;
    this.shiftCreditsEarned += 110;
    this.onSaveDirty();
    if (bonus.iron > 0 || bonus.crystal > 0) {
      ctx.setRadioMessage(`開拓管制「襲撃機を撃破！ 鉄材+${bonus.iron} / 結晶+${bonus.crystal} / +110 CR 回収！」`);
    }
  }

  public onStep(ctx: BattlePluginContext, dt: number): void {
    this.lastCtx = ctx;
    this.shiftElapsed += dt;
    this.survivalAlarmCd = Math.max(0, this.survivalAlarmCd - dt);

    // 1. Update Build Mode Hologram Ghost & Pioneer-Spec Mech Plugin
    this.updateBuildGhost(ctx);
    this.pioneer.onStep(ctx, dt);

    // 2. Animate Resource Nodes & Respawn depleted veins
    for (const node of this.nodes) {
      if (node.mined) {
        node.respawnTimer -= dt;
        if (node.respawnTimer <= 0) {
          node.mined = false;
          node.hp = node.maxHp;
          node.group.visible = true;
        }
        continue;
      }
      node.ring.rotation.z += dt * 1.2;
      node.core.rotation.y += dt * 0.85;
    }

    // 3. Animate Built Facilities & Auto-Turrets
    const enemies = ctx.getEnemies();
    const power = getPowerBalance(this.save);
    for (const f of this.builtFacilities) {
      if (f.record.type === 'atmo_tower' && f.animPart) {
        f.animPart.rotation.y += dt * (2.2 * power.efficiency);
      } else if (f.record.type === 'ice_drill' && f.animPart) {
        f.animPart.rotation.y += dt * (4.5 * power.efficiency);
      } else if (f.record.type === 'solar_gen' && f.animPart) {
        f.animPart.rotation.y = Math.sin(this.shiftElapsed * 0.25) * 0.4;
      } else if (f.record.type === 'auto_turret' && f.animPart && power.efficiency >= 0.35) {
        f.turretCooldown = Math.max(0, f.turretCooldown - dt);
        let nearest: (typeof enemies)[number] | null = null;
        let bestD = 125;
        for (const e of enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - f.record.x, e.z - f.record.z);
          if (d < bestD) {
            bestD = d;
            nearest = e;
          }
        }
        if (nearest) {
          f.animPart.rotation.y = Math.atan2(nearest.x - f.record.x, nearest.z - f.record.z);
          if (f.turretCooldown <= 0) {
            f.turretCooldown = 0.82;
            const dir = new THREE.Vector3(
              nearest.x - f.record.x,
              nearest.y + 3.0 - (f.y + 2.8),
              nearest.z - f.record.z
            ).normalize();
            ctx.spawnProjectile({
              x: f.record.x,
              y: f.y + 2.8,
              z: f.record.z,
              dir,
              speed: 145,
              fromEnemy: false,
              damage: 15,
              damageType: 'laser',
              visualKind: 'laser',
              gravity: 0,
              drag: 0,
              accel: 0,
              splashRadius: 0,
              homing: false,
              pierceFrontArmor: false,
              life: 1.4,
              color: 0xf97316,
              scale: 0.85,
              attacker: '自動防衛タレット',
              weapon: '自動迎撃パルス砲',
            });
          }
        }
      }

      // Raiders damaging nearby facilities if close
      if (this.raidState === 'active') {
        for (const e of enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - f.record.x, e.z - f.record.z) < 16) {
            f.record.hp = Math.max(0, f.record.hp - dt * 5.5);
            f.hpBar.visible = f.record.hp < f.record.maxHp;
            f.hpBar.scale.x = Math.max(0.05, f.record.hp / f.record.maxHp);
          }
        }
      }
    }

    // Remove any destroyed facilities
    for (let i = this.builtFacilities.length - 1; i >= 0; i--) {
      const f = this.builtFacilities[i];
      if (f.record.hp <= 0) {
        const spec = getBuildableFacilitySpec(f.record.type);
        ctx.spawnExplosion(f.record.x, f.y + 2.5, f.record.z, 1.3);
        this.rootGroup?.remove(f.group);
        this.builtFacilities.splice(i, 1);
        const sIdx = this.save.placedFacilities.findIndex((x) => x.uid === f.record.uid);
        if (sIdx >= 0) this.save.placedFacilities.splice(sIdx, 1);
        ctx.setRadioMessage(`警告「${spec.name} が襲撃により破壊されました！」`);
        this.onSaveDirty();
      }
    }

    // 4. Shimmer lakes & base beacon
    if (this.waterMeshes.length > 0) {
      const shimmer = 0.28 + Math.sin(ctx.elapsedSec * 1.6) * 0.1;
      for (const wm of this.waterMeshes) {
        (wm.material as THREE.MeshStandardMaterial).emissiveIntensity = shimmer;
      }
    }
    if (this.baseBeaconMesh) {
      this.baseBeaconMesh.rotation.y += dt * 0.5;
    }

    // 5. Periodic Facility Production & Real-time Terraforming (every 5s)
    this.productionTimer += dt;
    if (this.productionTimer >= 5.0) {
      this.productionTimer -= 5.0;
      const eff = power.efficiency;
      let dAtmo = 0;
      let dHydro = 0;
      let dBio = 0;
      let prodIron = 0;
      let prodIce = 0;
      for (const f of this.builtFacilities) {
        if (f.record.type === 'atmo_tower') dAtmo += 0.55 * eff;
        if (f.record.type === 'ice_drill') {
          dHydro += 0.5 * eff;
          prodIron += 2 * eff;
          prodIce += 3 * eff;
        }
        if (f.record.type === 'bio_dome') dBio += 0.6 * eff;
      }
      if (dAtmo > 0 || dHydro > 0 || dBio > 0 || prodIron > 0 || prodIce > 0) {
        const prevPhase = getTerraformPhaseInfo(getTerraformOverallProgress(this.save)).phaseNum;
        this.save.atmosphere = Math.min(100, Math.round((this.save.atmosphere + dAtmo) * 10) / 10);
        this.save.hydrosphere = Math.min(100, Math.round((this.save.hydrosphere + dHydro) * 10) / 10);
        this.save.biosphere = Math.min(100, Math.round((this.save.biosphere + dBio) * 10) / 10);
        if (prodIron > 0 || prodIce > 0) {
          addResourceCapped(this.save, { iron: Math.round(prodIron), ice: Math.round(prodIce) });
        }
        const newOverall = getTerraformOverallProgress(this.save);
        const newPhase = getTerraformPhaseInfo(newOverall).phaseNum;
        if (newPhase > prevPhase) {
          const info = getTerraformPhaseInfo(newOverall);
          ctx.playPurchase?.();
          ctx.setPhaseBanner(`★ 惑星フェーズ進化！ ${info.title}`, 4.5, 'clear');
          ctx.setRadioMessage(`開拓管制「惑星環境が進化しました！ ${info.title}（総合開拓度${newOverall}%）！」`);
        }
        this.refreshAtmosphereAndScenery(ctx);
        this.onSaveDirty();
      }
    }

    // 6. Weather & Survival (O2 / Temperature / Shelter Recovery)
    this.updateWeatherAndSurvival(ctx, dt);

    // 7. Occasional Base Raids (Human -> Rush to Walker -> Intercept!)
    this.updateRaidDirector(ctx, dt);

    // 8. Sync Field HUD at ~8Hz
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.12) {
      this.hudSyncTimer = 0;
      this.syncFieldHud(ctx);
    }
  }

  private updateWeatherAndSurvival(ctx: BattlePluginContext, dt: number): void {
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      const overall = getTerraformOverallProgress(this.save);
      if (this.weather !== 'calm') {
        this.weather = 'calm';
        this.weatherTimer = 50 + Math.random() * 30;
        ctx.setRadioMessage('気象管制「悪天候が収束しました。通常気象へ回復しています。」');
      } else {
        // As planet gets greener, harsh weather is shorter and rarer
        const calmChance = overall >= 80 ? 0.65 : overall >= 45 ? 0.35 : 0.15;
        if (Math.random() < calmChance) {
          this.weather = 'calm';
          this.weatherTimer = 45;
        } else {
          this.weather = Math.random() < 0.55 ? 'sandstorm' : 'coldsnap';
          this.weatherTimer = 26 + Math.random() * 12;
          const label = this.weather === 'sandstorm' ? '砂嵐発生！' : '極寒波襲来！';
          ctx.playAlarm(380);
          ctx.setPhaseBanner(`⚠ 気象警報: ${label} ウォーカー搭乗またはバイオドームへ退避せよ`, 4.0, 'defense');
          ctx.setRadioMessage(
            `気象管制「${label} 徒歩状態では環境維持が急速低下します――ウォーカーに搭乗するかバイオドーム付近へ退避してください！」`
          );
        }
      }
      this.refreshAtmosphereAndScenery(ctx, true);
    }

    const pos = ctx.getPlayerPos();
    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    const envLv = this.save.upgrades.env_shield ?? 0;
    const shieldFactor = Math.max(0.25, 1 - envLv * 0.25);

    const nearPad = Math.hypot(pos.x - this.basePadPos.x, pos.z - this.basePadPos.z) <= 15.0;
    const nearBioDome = this.builtFacilities.some(
      (f) => f.record.type === 'bio_dome' && Math.hypot(pos.x - f.record.x, pos.z - f.record.z) <= 16.5
    );
    const nearWorkbench = this.builtFacilities.some(
      (f) => f.record.type === 'workbench' && Math.hypot(pos.x - f.record.x, pos.z - f.record.z) <= 14.5
    );

    // Shelter / Base recovery
    if (nearPad || nearBioDome) {
      this.o2 = Math.min(100, this.o2 + dt * 18);
      this.temp = Math.min(100, this.temp + dt * 20);
      if (onFoot) ctx.healPlayer?.({ pilotHp: dt * 12 });
    } else if (!onFoot) {
      // Walker sealed cockpit protects from harsh atmosphere!
      this.o2 = Math.min(100, this.o2 + dt * 6);
      const walkerTempDelta =
        this.weather === 'calm' ? 8 : -(this.weather === 'coldsnap' ? 0.9 : 0.7) * shieldFactor;
      this.temp = Math.max(0, Math.min(100, this.temp + dt * walkerTempDelta));
    } else {
      // On foot in open frontier
      const atmoHelp = 1 - Math.min(0.75, this.save.atmosphere / 115);
      const o2Drain = (1.1 + (this.weather === 'sandstorm' ? 0.8 : 0)) * atmoHelp * shieldFactor;
      const tempDrain =
        this.weather === 'coldsnap'
          ? 3.4 * shieldFactor
          : this.weather === 'sandstorm'
          ? 2.4 * shieldFactor
          : -4.0;
      this.o2 = Math.max(0, Math.min(100, this.o2 - dt * o2Drain));
      this.temp = Math.max(0, Math.min(100, this.temp - dt * tempDrain));
    }

    // Workbench or Base Pad repairs & refuels walker gently
    if (nearPad || nearWorkbench) {
      const thrLv = this.save.upgrades.frontier_thruster ?? 0;
      ctx.healPlayer?.({ walkerArmor: dt * (4 + thrLv * 1.5), walkerFuel: dt * 14 });
    } else if (!onFoot && (this.save.upgrades.frontier_thruster ?? 0) > 0) {
      ctx.healPlayer?.({ walkerFuel: dt * (this.save.upgrades.frontier_thruster * 2.5) });
    }

    // Hazard damage when O2 or Temp depleted
    if (this.o2 <= 0 || this.temp <= 0) {
      const reason = this.o2 <= 0 ? '酸素欠乏' : '極限環境温度';
      ctx.damagePlayerSurvival?.(dt * 8.5, reason);
      if (this.survivalAlarmCd <= 0) {
        this.survivalAlarmCd = 4.0;
        ctx.playAlarm(460);
        ctx.setRadioMessage(
          `生命維持警報「${reason}！ [7]酸素パック使用、ウォーカー搭乗([T])、またはバイオドームへ退避してください！」`
        );
      }
    }
  }

  private updateRaidDirector(ctx: BattlePluginContext, dt: number): void {
    if (!this.save.raidsEnabled) {
      this.raidState = 'peace';
      return;
    }

    if (this.raidState === 'peace') {
      this.raidTimer -= dt;
      if (this.raidTimer <= 0) {
        this.raidState = 'warning';
        this.raidTimer = 15.0;
        ctx.playExtractionSiren();
        const onFoot = ctx.getActiveUnit?.() === 'pilot';
        const inPioneer = !onFoot && this.pioneer.getMode() === 'pioneer';
        ctx.setPhaseBanner(
          onFoot
            ? '⚠ 襲撃警報（あと15秒）！ 急いでウォーカーへ搭乗して迎え撃て！'
            : inPioneer
            ? '⚠ 襲撃警報（あと15秒）！ [V]で戦闘武装仕様へ切替して迎え撃て！'
            : '⚠ 襲撃警報（あと15秒）！ 暴走ドローン・スカベンジャー隊が拠点へ接近中！',
          5.0,
          'defense'
        );
        ctx.setRadioMessage(
          onFoot
            ? '開拓管制「⚠ 拠点襲撃警報！ あと15秒で敵性機が到達します――駐機中のウォーカーへ急行し[E/T]で搭乗して迎え撃て！」'
            : inPioneer
            ? '開拓管制「⚠ 拠点襲撃警報！ 暴走ドローン・スカベンジャー隊が接近中！ [V]キーで開拓ドリルから戦闘武装仕様へ換装して迎え撃ってください！」'
            : '開拓管制「⚠ 拠点襲撃警報！ 暴走ドローンとスカベンジャー隊が接近中！ 建設した設備を守り抜け！」'
        );
      }
      return;
    }

    if (this.raidState === 'warning') {
      this.raidTimer -= dt;
      if (this.raidTimer <= 0) {
        this.raidState = 'active';
        this.raidCountThisShift += 1;
        this.spawnRaiderSquad(ctx);
      }
      return;
    }

    // Active raid: check if all raiders eliminated
    const aliveRaiders = ctx.getEnemies().filter((e) => e.alive).length;
    if (aliveRaiders === 0) {
      this.raidState = 'peace';
      this.raidTimer = 115 + Math.random() * 35;
      this.shiftRaidsRepelled += 1;
      this.save.totalRaidsRepelled += 1;
      const reward = addResourceCapped(this.save, { iron: 16, crystal: 6 });
      this.save.credits += 320;
      this.shiftCreditsEarned += 320;
      this.onSaveDirty();
      ctx.playPurchase?.();
      ctx.setPhaseBanner('✓ 拠点防衛成功！ 襲撃隊を撃退（報酬回収）', 4.0, 'clear');
      ctx.setRadioMessage(
        `開拓管制「拠点防衛完了！ 鉄材+${reward.iron} / 結晶+${reward.crystal} / +320 CR を獲得。開拓作業を再開できます！」`
      );
    }
  }

  private spawnRaiderSquad(ctx: BattlePluginContext): void {
    const target =
      this.builtFacilities.length > 0
        ? { x: this.builtFacilities[0].record.x, z: this.builtFacilities[0].record.z }
        : { x: this.basePadPos.x, z: this.basePadPos.z };

    const count = Math.min(4, 2 + Math.floor(this.raidCountThisShift / 2));
    const roles: EnemyArchetypeRole[] = ['recon', 'trooper', 'bruiser', 'recon'];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 1.4 - 0.7;
      const sx = Math.max(-175, Math.min(175, target.x + Math.sin(ang) * 105));
      const sz = Math.max(-175, Math.min(175, target.z - Math.cos(ang) * 105));
      const role = roles[i % roles.length];
      ctx.spawnEnemy(sx, sz, target.x, target.z, role, true, undefined, {
        hpMult: 0.72 + this.raidCountThisShift * 0.08,
        damageMult: 0.72,
        customLabel: role === 'recon' ? '暴走採掘ドローン' : '荒野スカベンジャー機',
        suppressVariantDialogue: true,
        armorTint: role === 'recon' ? 0x6b7880 : 0x8f432b,
      });
    }
    ctx.setPhaseBanner(`⚔ 拠点襲撃開始！ 襲撃機 ${count}機 を迎撃せよ！`, 3.6, 'defense');
    debugLog('OBJ', `[惑星開拓] 拠点襲撃発生: ${count}機 (第${this.raidCountThisShift}回)`, ctx.elapsedSec);
  }

  public evaluateObjectives(ctx: BattlePluginContext): BattleObjectiveEvaluation {
    const overall = getTerraformOverallProgress(this.save);
    const power = getPowerBalance(this.save);
    const aliveRaiders = ctx.getEnemies().filter((e) => e.alive).length;

    const items: ObjectiveCheckItem[] = [
      {
        label: '現地設備の建設 [B]',
        done: this.builtFacilities.length > 0,
        progressText: `${this.builtFacilities.length} 基稼働中`,
      },
      {
        label: '拠点電力バランス',
        done: power.supply >= power.demand,
        progressText: `${power.supply} / ${power.demand} kW`,
      },
      {
        label: '惑星開拓進行度',
        done: overall >= 100,
        progressText: `${overall}% (大気${Math.round(this.save.atmosphere)}/水${Math.round(this.save.hydrosphere)}/植${Math.round(this.save.biosphere)})`,
      },
    ];

    if (this.raidState === 'warning') {
      items.unshift({
        label: '⚠ 襲撃警報・ロボ搭乗 [F/E]',
        done: false,
        progressText: `到達まで ${Math.ceil(this.raidTimer)}秒`,
      });
    } else if (this.raidState === 'active') {
      items.unshift({
        label: '⚔ 襲撃隊を迎撃',
        done: aliveRaiders === 0,
        progressText: `残敵 ${aliveRaiders}機`,
      });
    }

    return {
      allMet: false, // Sandbox mode: player returns freely with [H] or Base Pad [E]
      summary: '[B]設備建設 / [K]クラフト / [T]人間↔ロボ切替 / [H]拠点へ帰還セーブ',
      missionTypeLabel: `開拓サバイバル // 開拓度 ${overall}%`,
      items,
      metricLabel: this.raidState === 'active' ? '襲撃迎撃' : '総合開拓度',
      metricValue: this.raidState === 'active' ? `残${aliveRaiders}機` : `${overall}%`,
    };
  }

  public onBeforeHudUpdate(
    ctx: BattlePluginContext,
    project: (wx: number, wy: number, wz: number) => { sx: number; sy: number; inFront: boolean },
    clampEdge: (sx: number, sy: number, inFront: boolean) => { mx: number; my: number; offscreen: boolean },
    worldMarkers: WorldMarkerItem[],
    compassTargets: CompassTargetItem[]
  ): void {
    const pos = ctx.getPlayerPos();
    const onFoot = ctx.getActiveUnit?.() === 'pilot';

    // Always mark Outpost Command Pad
    {
      const dist = Math.round(Math.hypot(this.basePadPos.x - pos.x, this.basePadPos.z - pos.z));
      const p = project(this.basePadPos.x, this.basePadPos.y + 6.5, this.basePadPos.z);
      const clamped = clampEdge(p.sx, p.sy, p.inFront);
      worldMarkers.push({
        kind: 'ally',
        label: '🏠 開拓拠点パッド（補給・帰還）',
        dist,
        x: clamped.mx,
        y: clamped.my,
        color: '#4ade80',
        offscreen: clamped.offscreen,
      });
      compassTargets.push({
        shortTag: '拠点',
        x: this.basePadPos.x,
        z: this.basePadPos.z,
        color: '#4ade80',
        isPriority: false,
      });
    }

    // Highlight Parked Walker brightly when on foot (especially urgent during raids/storms!)
    const parked = ctx.getParkedWalkerPos?.();
    if (onFoot && parked) {
      const urgent = this.raidState !== 'peace' || this.weather !== 'calm';
      const dist = Math.round(Math.hypot(parked.x - pos.x, parked.z - pos.z));
      const p = project(parked.x, parked.y + 7.0, parked.z);
      const clamped = clampEdge(p.sx, p.sy, p.inFront);
      worldMarkers.push({
        kind: urgent ? 'defense' : 'ally',
        label: urgent ? '⚠ 🤖 駐機ウォーカーへ急行 [E/T]搭乗！' : '🤖 駐機ウォーカー [E/T]搭乗',
        dist,
        x: clamped.mx,
        y: clamped.my,
        color: urgent ? '#fbbf24' : '#38bdf8',
        offscreen: clamped.offscreen,
      });
      compassTargets.push({
        shortTag: urgent ? 'ロボ急行' : 'ウォーカー',
        x: parked.x,
        z: parked.z,
        color: urgent ? '#fbbf24' : '#38bdf8',
        isPriority: urgent,
      });
    }

    // Nearby unmined resource nodes (within 95m)
    for (const node of this.nodes) {
      if (node.mined) continue;
      const dist = Math.round(Math.hypot(node.x - pos.x, node.z - pos.z));
      if (dist > 95) continue;
      const p = project(node.x, node.y + (node.isSmallFootNode ? 2.5 : 4.6), node.z);
      if (!p.inFront) continue;
      const clamped = clampEdge(p.sx, p.sy, p.inFront);
      const col =
        node.kind === 'ice_vein'
          ? '#67e8f9'
          : node.kind === 'crystal_vein'
          ? '#c084fc'
          : '#fbbf24';
      worldMarkers.push({
        kind: 'target',
        label: `⛏ ${node.label}`,
        dist,
        x: clamped.mx,
        y: clamped.my,
        color: col,
        offscreen: clamped.offscreen,
      });
    }

    this.pioneer.onBeforeHudUpdate(ctx, project, clampEdge, worldMarkers, compassTargets);
  }

  private showFieldHud(visible: boolean): void {
    document.getElementById('tf-field-hud')?.classList.toggle('hidden', !visible);
    const objStrip = document.getElementById('objective-strip');
    if (objStrip) objStrip.style.display = visible ? 'none' : '';
    if (!visible) {
      document.getElementById('tf-craft-modal')?.classList.add('hidden');
    }
  }

  private bindFieldHudButtons(): void {
    this.unbindFieldHudButtons();
    const bind = (id: string, fn: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      const handler = (e: Event) => {
        e.stopPropagation();
        fn();
      };
      el.addEventListener('click', handler);
      this.boundHudClicks.push({ el, handler });
    };

    bind('tf-fhud-btn-build', () => {
      if (this.lastCtx) this.onKeyDown(this.lastCtx, 'KeyB', false);
    });
    bind('tf-fhud-btn-craft', () => {
      if (this.lastCtx) this.onKeyDown(this.lastCtx, 'KeyK', false);
    });
    bind('tf-fhud-btn-mode', () => {
      if (this.lastCtx) this.onKeyDown(this.lastCtx, 'KeyT', false);
    });
    bind('tf-fhud-btn-return', () => {
      if (this.lastCtx) this.onKeyDown(this.lastCtx, 'KeyJ', false);
    });
    bind('tf-craft-close', () => {
      if (this.lastCtx) this.toggleCraftModal(this.lastCtx, false);
    });
  }

  private unbindFieldHudButtons(): void {
    for (const { el, handler } of this.boundHudClicks) {
      el.removeEventListener('click', handler);
    }
    this.boundHudClicks = [];
  }

  private syncFieldHud(ctx: BattlePluginContext): void {
    const hudEl = document.getElementById('tf-field-hud');
    if (!hudEl || hudEl.classList.contains('hidden')) return;

    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    const power = getPowerBalance(this.save);
    const cap = getResourceStorageCap(this.save);
    const overall = getTerraformOverallProgress(this.save);

    const modeBadge = document.getElementById('tf-fhud-mode');
    if (modeBadge) {
      modeBadge.textContent = onFoot
        ? '🚶 人間モード（建設-15%・修理・細部作業）'
        : '🤖 ウォーカー搭乗中（耐環境・重採掘・迎撃）';
      modeBadge.className = `tf-fhud-mode ${onFoot ? 'pilot' : 'walker'}`;
    }

    const weatherBadge = document.getElementById('tf-fhud-weather');
    if (weatherBadge) {
      if (this.raidState === 'warning') {
        weatherBadge.textContent = `⚠ 襲撃警報 あと${Math.ceil(this.raidTimer)}秒！`;
        weatherBadge.className = 'tf-fhud-weather danger';
      } else if (this.raidState === 'active') {
        const left = ctx.getEnemies().filter((e) => e.alive).length;
        weatherBadge.textContent = `⚔ 拠点襲撃中（残敵${left}機）`;
        weatherBadge.className = 'tf-fhud-weather danger';
      } else if (this.weather === 'sandstorm') {
        weatherBadge.textContent = '🌪 砂嵐発生中（徒歩注意）';
        weatherBadge.className = 'tf-fhud-weather warn';
      } else if (this.weather === 'coldsnap') {
        weatherBadge.textContent = '❄ 極寒波襲来（徒歩注意）';
        weatherBadge.className = 'tf-fhud-weather cold';
      } else {
        weatherBadge.textContent = this.save.raidsEnabled ? '☀ 気象安定' : '☀ 気象安定（平和開拓）';
        weatherBadge.className = 'tf-fhud-weather calm';
      }
    }

    const o2Bar = document.getElementById('tf-fhud-o2-bar');
    const o2Val = document.getElementById('tf-fhud-o2-val');
    if (o2Bar) o2Bar.style.width = `${Math.round(this.o2)}%`;
    if (o2Val) o2Val.textContent = `${Math.round(this.o2)}%`;

    const tempBar = document.getElementById('tf-fhud-temp-bar');
    const tempVal = document.getElementById('tf-fhud-temp-val');
    if (tempBar) tempBar.style.width = `${Math.round(this.temp)}%`;
    if (tempVal) tempVal.textContent = `${Math.round(this.temp)}%`;

    const resEl = document.getElementById('tf-fhud-res');
    if (resEl) {
      resEl.innerHTML = `
        <span>鉄材 <strong>${this.save.iron}</strong>/${cap}</span>
        <span>氷・水 <strong>${this.save.ice}</strong>/${cap}</span>
        <span>結晶 <strong>${this.save.crystal}</strong>/${cap}</span>
        <span class="${power.supply < power.demand ? 'low' : ''}">電力 <strong>${power.supply}/${power.demand}kW</strong></span>
        <span>開拓度 <strong>${overall}%</strong></span>
      `;
    }

    const buildPalette = document.getElementById('tf-build-palette');
    if (buildPalette) {
      buildPalette.classList.toggle('hidden', !this.buildMode);
      if (this.buildMode) {
        buildPalette.innerHTML = `
          <div class="tf-build-palette-head">
            <span>🔨 建設モード（${onFoot ? '人間モード職人割引 -15%適用中' : 'ウォーカー建設中'}）</span>
            <span>[1-6]選択 / [R]回転 / [E・左クリック]配置 / [X]近くを解体 / [B]終了</span>
          </div>
          <div class="tf-build-cards">
            ${BUILDABLE_FACILITIES.map((spec) => {
              const cost = getDiscountedBuildCost(spec.cost, onFoot);
              const ok = canAffordCost(this.save, cost);
              const sel = spec.id === this.selectedBuildId;
              return `
                <button type="button" class="tf-build-card${sel ? ' selected' : ''}${!ok ? ' cant' : ''}" data-tf-bld="${spec.id}">
                  <div class="tf-build-card-top"><span>[${spec.hotkey}] ${spec.shortName}</span><span class="tf-build-pwr">${spec.powerDelta >= 0 ? `+${spec.powerDelta}kW` : `${spec.powerDelta}kW`}</span></div>
                  <div class="tf-build-card-cost">鉄${cost.iron} 氷${cost.ice} 結${cost.crystal}</div>
                </button>
              `;
            }).join('')}
          </div>
        `;
        buildPalette.querySelectorAll<HTMLButtonElement>('[data-tf-bld]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.dataset.tfBld as BuildableFacilityId | undefined;
            if (!id) return;
            this.selectedBuildId = id;
            ctx.playUiClick?.();
            this.syncFieldHud(ctx);
          });
        });
      }
    }
  }

  private renderCraftModal(ctx: BattlePluginContext): void {
    const body = document.getElementById('tf-craft-body');
    if (!body) return;
    const cap = getResourceStorageCap(this.save);
    body.innerHTML = `
      <div class="tf-craft-res-strip">
        <span>鉄材: <strong>${this.save.iron}</strong> / ${cap}</span>
        <span>氷・水: <strong>${this.save.ice}</strong> / ${cap}</span>
        <span>希少結晶: <strong>${this.save.crystal}</strong> / ${cap}</span>
        <button type="button" id="tf-craft-toggle-raids" class="btn-part">
          襲撃イベント: ${this.save.raidsEnabled ? 'ON（迎撃あり）' : 'OFF（平和開拓）'}
        </button>
      </div>
      <div class="tf-craft-section-title">機体・開拓ツール強化クラフト</div>
      <div class="tf-craft-grid">
        ${FRONTIER_UPGRADES.map((u) => {
          const lv = this.save.upgrades[u.id] ?? 0;
          const maxed = lv >= u.maxLevel;
          const cost = getUpgradeCost(u, lv);
          const ok = !maxed && canAffordCost(this.save, cost);
          return `
            <div class="tf-craft-card">
              <div class="tf-craft-card-head"><strong>${u.name}</strong><span>LV.${lv}/${u.maxLevel}</span></div>
              <div class="tf-craft-card-desc">${u.effectText}</div>
              <div class="tf-craft-card-foot">
                <span>${maxed ? '最大強化済' : `鉄${cost.iron} / 氷${cost.ice} / 結晶${cost.crystal}`}</span>
                <button type="button" class="btn-part${ok ? ' equip' : ''}" data-tf-craft-upg="${u.id}" ${!ok ? 'disabled' : ''}>${maxed ? 'MAX' : 'クラフト'}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="tf-craft-section-title">サバイバル消耗品（作成・即時使用）</div>
      <div class="tf-craft-grid">
        ${FRONTIER_CONSUMABLES.map((c) => {
          const cnt = this.save.consumables[c.id] ?? 0;
          const ok = cnt < 9 && canAffordCost(this.save, c.cost);
          return `
            <div class="tf-craft-card">
              <div class="tf-craft-card-head"><strong>[${c.hotkey}] ${c.name}</strong><span>所持: ${cnt}/9</span></div>
              <div class="tf-craft-card-desc">${c.effectText}</div>
              <div class="tf-craft-card-foot">
                <span>鉄${c.cost.iron} / 氷${c.cost.ice} / 結晶${c.cost.crystal}</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn-part${ok ? ' equip' : ''}" data-tf-craft-con="${c.id}" ${!ok ? 'disabled' : ''}>作成</button>
                  <button type="button" class="btn-part" data-tf-use-con="${c.id}" ${cnt <= 0 ? 'disabled' : ''}>使用</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    body.querySelector('#tf-craft-toggle-raids')?.addEventListener('click', () => {
      this.save.raidsEnabled = !this.save.raidsEnabled;
      if (!this.save.raidsEnabled) this.raidState = 'peace';
      ctx.playUiClick?.();
      this.onSaveDirty();
      this.renderCraftModal(ctx);
      this.syncFieldHud(ctx);
    });

    body.querySelectorAll<HTMLButtonElement>('[data-tf-craft-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tfCraftUpg as FrontierUpgradeId | undefined;
        if (!id) return;
        const res = craftFrontierUpgrade(this.save, id);
        if (res.ok) {
          this.shiftItemsCrafted += 1;
          ctx.playPurchase?.();
          this.onSaveDirty();
          this.renderCraftModal(ctx);
          this.syncFieldHud(ctx);
        } else {
          ctx.playAlarm(310);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-tf-craft-con]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tfCraftCon as FrontierConsumableId | undefined;
        if (!id) return;
        const res = craftFrontierConsumable(this.save, id);
        if (res.ok) {
          this.shiftItemsCrafted += 1;
          ctx.playPurchase?.();
          this.onSaveDirty();
          this.renderCraftModal(ctx);
          this.syncFieldHud(ctx);
        } else {
          ctx.playAlarm(310);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-tf-use-con]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tfUseCon as FrontierConsumableId | undefined;
        if (!id) return;
        this.useConsumable(ctx, id);
        this.renderCraftModal(ctx);
      });
    });
  }

  public onDebugCompleteObjective(ctx: BattlePluginContext): void {
    this.save.atmosphere = Math.min(100, this.save.atmosphere + 25);
    this.save.hydrosphere = Math.min(100, this.save.hydrosphere + 25);
    this.save.biosphere = Math.min(100, this.save.biosphere + 25);
    this.refreshAtmosphereAndScenery(ctx, true);
    this.onSaveDirty();
    ctx.requestReturnToBase?.();
  }

  public onMissionEnd(_ctx: BattlePluginContext, _cleared: boolean): Record<string, unknown> {
    this.showFieldHud(false);
    this.unbindFieldHudButtons();
    return {
      durationSec: this.shiftElapsed,
      nodesMined: this.shiftNodesMined,
      facilitiesBuilt: this.shiftFacilitiesBuilt,
      itemsCrafted: this.shiftItemsCrafted,
      raidsRepelled: this.shiftRaidsRepelled,
      prevOverall: this.startOverall,
      creditsEarned: this.shiftCreditsEarned,
    };
  }

  public cleanup(ctx: BattlePluginContext): void {
    this.pioneer.cleanup(ctx);
    this.showFieldHud(false);
    this.unbindFieldHudButtons();
    if (this.groundMatRef && this.savedGroundColor) {
      this.groundMatRef.color.copy(this.savedGroundColor);
      this.groundMatRef.needsUpdate = true;
    }
    this.groundMatRef = null;
    this.savedGroundColor = null;

    if (this.rootGroup) {
      ctx.scene.remove(this.rootGroup);
      this.rootGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      this.rootGroup = null;
      this.sceneryGroup = null;
      this.ghostGroup = null;
      this.ghostType = null;
    }
    this.nodes = [];
    this.builtFacilities = [];
    this.waterMeshes = [];
    this.baseBeaconMesh = null;
  }
}

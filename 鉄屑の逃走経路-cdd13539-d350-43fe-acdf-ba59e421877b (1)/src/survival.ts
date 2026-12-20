import {
  BattleModePlugin,
  BattleObjectiveEvaluation,
  BattlePluginContext,
} from './battle_plugin.js';
import {
  EnemyArchetypeRole,
  getMapScenario,
  MAP_SCENARIOS,
  MapId,
  ObjectiveCheckItem,
  WingmanPresetId,
} from './types.js';
import {
  ACTIVE_SKILLS,
  ActiveSkillId,
  CATEGORY_LABELS,
  countEquippedOccurrences,
  DEFAULT_EQUIPPED,
  DEFAULT_INVENTORY,
  EquippedLoadout,
  getAllParts,
  getPartById,
  PART_SLOTS,
  PartDefinition,
  PartSlot,
  slotMatchesCategory,
} from './parts.js';
import {
  awardMissionXp,
  createDefaultPilotProfile,
  getPilotRankTitle,
  getXpForNextLevel,
  MissionXpBreakdown,
  PILOT_MAX_LEVEL,
  PILOT_SP_PER_LEVEL,
  PilotProfile,
} from './pilot.js';
import {
  getUnitClassSpec,
  UnitClassId,
} from './frontline.js';
import { EnemyVariantId } from './story.js';
import {
  ensureSurvivalPilotPortraitsRegistered,
  getAllyPilotById,
  pickAllyPilotForUnit,
  pickRandomLine,
  pickRandomSurvivalBoss,
  SURVIVAL_BOSS_ROSTER,
  SurvivalBossSpec,
} from './survival_pilots.js';
import { debugLog } from './debug_logger.js';

export const SURVIVAL_MAX_ALLIES = 6;
/** Scaled so pilot gains ~1 level per 5 cleared survival stages instead of every battle. */
export const SURVIVAL_XP_SCALE = 0.072;
export const SURVIVAL_MAX_SPECIAL_SKILL_LEVEL = 5;
const SURVIVAL_RECORD_KEY = 'iron_scrap_survival_record_v1';
const survivalMemFallback = new Map<string, unknown>();

const ALL_ACTIVE_SKILL_IDS: ActiveSkillId[] = Object.keys(ACTIVE_SKILLS) as ActiveSkillId[];

export interface SurvivalRecord {
  bestStage: number;
  bestKills: number;
  totalRuns: number;
  totalStagesCleared: number;
  defeatedBossIds: string[];
}

export interface SurvivalAllyUnit {
  uid: string;
  classId: UnitClassId;
  callsign: string;
  pilotId: string;
  upgradeLevel: number; // 0..5
  hpMult: number;
  dmgMult: number;
  speedMult: number;
  hpPct: number; // Always restored to 100 after victory
}

export type SurvivalDraftKind =
  | 'ally_recruit'
  | 'ally_boost'
  | 'part_grant'
  | 'special_skill'
  | 'tactical_boost';

export interface SurvivalDraftChoice {
  id: string;
  kind: SurvivalDraftKind;
  categoryBadge: string;
  title: string;
  subtitle: string;
  description: string;
  accentColor: string;
  isRare?: boolean;
  // Payload fields depending on kind
  allyClassId?: UnitClassId;
  allyUpgradeLevel?: number;
  partId?: string;
  targetSlot?: PartSlot;
  specialSkillId?: ActiveSkillId;
  specialSkillLevelDelta?: number;
  bonusCredits?: number;
  bonusXp?: number;
  bonusSp?: number;
  allyHpBoostPct?: number;
  allyDmgBoostPct?: number;
}

export interface SurvivalLastBattleReport {
  cleared: boolean;
  stage: number;
  mapName: string;
  kills: number;
  eliteKills: number;
  aceKills: number;
  creditsEarned: number;
  xpResult: MissionXpBreakdown;
  fullRecoveryApplied: boolean;
  isNewBestStage: boolean;
  defeatedBossName?: string;
  newlyUnlockedBoss?: boolean;
}

export interface SurvivalStageEnemySpec {
  role: EnemyArchetypeRole;
  variantId?: EnemyVariantId;
  hpMult: number;
  damageMult: number;
  pilotLevel: number;
}

export interface SurvivalStageConfig {
  stage: number;
  mapId: MapId;
  mapName: string;
  threatLabel: string;
  isBossStage: boolean;
  bossName?: string;
  enemies: SurvivalStageEnemySpec[];
  expectedCredits: number;
  briefingText: string;
}

export type SurvivalPhase = 'draft' | 'intermission' | 'gameover';

export interface SurvivalRunState {
  stage: number; // Next stage to deploy (starts at 1)
  stagesCleared: number;
  credits: number;
  totalKills: number;
  totalEliteKills: number;
  totalAceKills: number;
  equipped: EquippedLoadout;
  inventory: Record<string, number>;
  pilot: PilotProfile;
  wingmanPreset: WingmanPresetId;
  allies: SurvivalAllyUnit[];
  allyHpBonusPct: number;
  allyDmgBonusPct: number;
  nextAllySeq: number;
  mapCycle: MapId[];
  phase: SurvivalPhase;
  draftChoices: SurvivalDraftChoice[];
  draftPicked: boolean;
  /** Always empty in Roguelite Survival: equipment/weapons cannot be purchased. */
  shopPartIds: string[];
  unlockedSpecialSkills: ActiveSkillId[];
  activeSkillOverride: ActiveSkillId | null;
  specialSkillLevel: number;
  lastBossId: string | null;
  lastReport: SurvivalLastBattleReport | null;
}

const SURVIVAL_CALLSIGN_PREFIX: Record<UnitClassId, string> = {
  tank: 'グラナイト',
  recon: 'スカウト',
  trooper: 'トルーパー',
  bruiser: 'ブレイカー',
  artillery: 'ロング砲',
  heavy: 'バスティオン',
};

const ALL_MAP_IDS: MapId[] = MAP_SCENARIOS.map((m) => m.id);

export function createDefaultSurvivalRecord(): SurvivalRecord {
  return {
    bestStage: 0,
    bestKills: 0,
    totalRuns: 0,
    totalStagesCleared: 0,
    defeatedBossIds: [],
  };
}

function sanitizeSurvivalRecord(raw: unknown): SurvivalRecord {
  const def = createDefaultSurvivalRecord();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<SurvivalRecord>;
  const validBossIds = new Set(SURVIVAL_BOSS_ROSTER.map((b) => b.id));
  const rawDefeated = Array.isArray(r.defeatedBossIds) ? r.defeatedBossIds : [];
  const defeatedBossIds = Array.from(
    new Set(rawDefeated.filter((id): id is string => typeof id === 'string' && validBossIds.has(id)))
  );
  return {
    bestStage: Number.isFinite(r.bestStage) ? Math.max(0, Math.floor(r.bestStage!)) : 0,
    bestKills: Number.isFinite(r.bestKills) ? Math.max(0, Math.floor(r.bestKills!)) : 0,
    totalRuns: Number.isFinite(r.totalRuns) ? Math.max(0, Math.floor(r.totalRuns!)) : 0,
    totalStagesCleared: Number.isFinite(r.totalStagesCleared)
      ? Math.max(0, Math.floor(r.totalStagesCleared!))
      : 0,
    defeatedBossIds,
  };
}

export async function loadSurvivalRecord(): Promise<SurvivalRecord> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const res = await Promise.race([
        storage.get<SurvivalRecord>(SURVIVAL_RECORD_KEY, createDefaultSurvivalRecord()),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (res) return sanitizeSurvivalRecord(res);
    } catch {
      // Fall through to localStorage
    }
  }
  try {
    const raw = window.localStorage?.getItem(SURVIVAL_RECORD_KEY);
    if (raw) return sanitizeSurvivalRecord(JSON.parse(raw));
  } catch {
    const mem = survivalMemFallback.get(SURVIVAL_RECORD_KEY);
    if (mem) return sanitizeSurvivalRecord(mem);
  }
  return createDefaultSurvivalRecord();
}

export async function persistSurvivalRecord(record: SurvivalRecord): Promise<void> {
  const clean = sanitizeSurvivalRecord(record);
  survivalMemFallback.set(SURVIVAL_RECORD_KEY, clean);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(SURVIVAL_RECORD_KEY, clean);
      return;
    } catch {
      // Fallback
    }
  }
  try {
    window.localStorage?.setItem(SURVIVAL_RECORD_KEY, JSON.stringify(clean));
  } catch {
    // Kept in memory fallback
  }
}

function buildShuffledMapCycle(): MapId[] {
  const rest = ALL_MAP_IDS.filter((id) => id !== 'rustbelt');
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return ['rustbelt', ...rest];
}

export function createNewSurvivalRun(): SurvivalRunState {
  ensureSurvivalPilotPortraitsRegistered();
  const run: SurvivalRunState = {
    stage: 1,
    stagesCleared: 0,
    credits: 400,
    totalKills: 0,
    totalEliteKills: 0,
    totalAceKills: 0,
    equipped: { ...DEFAULT_EQUIPPED },
    inventory: { ...DEFAULT_INVENTORY },
    pilot: createDefaultPilotProfile(),
    wingmanPreset: 'iron_mole',
    allies: [],
    allyHpBonusPct: 0,
    allyDmgBonusPct: 0,
    nextAllySeq: 1,
    mapCycle: buildShuffledMapCycle(),
    phase: 'intermission',
    draftChoices: [],
    draftPicked: true,
    shopPartIds: [],
    unlockedSpecialSkills: [],
    activeSkillOverride: null,
    specialSkillLevel: 0,
    lastBossId: null,
    lastReport: null,
  };
  return run;
}

export function getSurvivalMapForStage(run: SurvivalRunState, stage: number): MapId {
  const idx = Math.max(0, stage - 1) % run.mapCycle.length;
  return run.mapCycle[idx] ?? 'rustbelt';
}

const ACE_ROTATION: Array<{ variantId: EnemyVariantId; role: EnemyArchetypeRole; name: string }> = [
  { variantId: 'ace_scout', role: 'recon', name: '★疾風偵察エース' },
  { variantId: 'ace_phantom', role: 'sniper', name: '★ファントム・アイ' },
  { variantId: 'ace_warden', role: 'heavy', name: '★レッド・ウォードン' },
  { variantId: 'ace_wolf', role: 'bruiser', name: '★シルバー・ウルフ' },
  { variantId: 'ace_kurogane', role: 'heavy', name: '★ヴァルター・クロガネ' },
  { variantId: 'ace_kurogane_final', role: 'heavy', name: '★クロガネ最終決戦仕様' },
];

const ELITE_ROTATION: Array<{ variantId: EnemyVariantId; role: EnemyArchetypeRole; name: string }> = [
  { variantId: 'audit_striker', role: 'recon', name: '監査局強襲精鋭' },
  { variantId: 'ndc_bastion', role: 'heavy', name: '重装防壁機' },
  { variantId: 'frost_sentinel', role: 'sniper', name: '極寒狙撃精鋭' },
  { variantId: 'aegis_core', role: 'heavy', name: 'イージス重装精鋭' },
  { variantId: 'purge_elite', role: 'bruiser', name: '粛清突撃精鋭' },
];

export function buildSurvivalStageConfig(run: SurvivalRunState, stage = run.stage): SurvivalStageConfig {
  const mapId = getSurvivalMapForStage(run, stage);
  const scenario = getMapScenario(mapId);

  // Smooth difficulty curve: Stages 1-3 are forgiving for starter gear, escalating gently from Stage 4+
  const hpMult =
    stage === 1
      ? 0.56
      : stage === 2
      ? 0.66
      : stage === 3
      ? 0.78
      : stage === 4
      ? 0.92
      : Number((0.98 + (stage - 5) * 0.085).toFixed(2));

  const damageMult =
    stage === 1
      ? 0.52
      : stage === 2
      ? 0.62
      : stage === 3
      ? 0.72
      : stage === 4
      ? 0.84
      : Number((0.90 + (stage - 5) * 0.055).toFixed(2));

  const pilotLevel = Math.min(20, stage);
  const enemies: SurvivalStageEnemySpec[] = [];
  let isBossStage = false;
  let bossName: string | undefined;

  if (stage === 1) {
    // Welcoming intro: 2 light/basic units so starter loadout clears smoothly
    const roles: EnemyArchetypeRole[] = ['trooper', 'recon'];
    for (const role of roles) {
      enemies.push({ role, hpMult, damageMult, pilotLevel: 1 });
    }
  } else if (stage === 2) {
    // Gentle step-up: 3 units introducing a tank
    const roles: EnemyArchetypeRole[] = ['trooper', 'recon', 'tank'];
    for (const role of roles) {
      enemies.push({ role, hpMult, damageMult, pilotLevel: 1 });
    }
  } else if (stage === 3) {
    // Manageable step-up: 3 regular units + 1 softened elite
    const roles: EnemyArchetypeRole[] = ['trooper', 'recon', 'tank'];
    for (const role of roles) {
      enemies.push({ role, hpMult, damageMult, pilotLevel: 2 });
    }
    const elite = ELITE_ROTATION[0];
    enemies.push({
      role: elite.role,
      variantId: elite.variantId,
      hpMult: Number((hpMult * 0.85).toFixed(2)),
      damageMult: Number((damageMult * 0.92).toFixed(2)),
      pilotLevel: 3,
    });
    bossName = elite.name;
  } else if (stage === 4) {
    // Stage 4: introduce bruiser & artillery with 5 units before Stage 5+ ramp
    const roles: EnemyArchetypeRole[] = ['trooper', 'bruiser', 'artillery', 'tank', 'recon'];
    for (const role of roles) {
      enemies.push({ role, hpMult, damageMult, pilotLevel: 4 });
    }
  } else {
    // Stage 5+: scalable squad composition with periodic Ace bosses every 3 stages (5, 6, 9, 12...)
    const totalCount = Math.min(13, 4 + Math.floor(stage * 0.72));
    isBossStage = stage === 5 || (stage >= 6 && stage % 3 === 0);
    const hasElite = !isBossStage && stage % 2 === 1;

    const pool: EnemyArchetypeRole[] =
      stage <= 6
        ? ['trooper', 'recon', 'bruiser', 'tank', 'artillery', 'sniper']
        : ['bruiser', 'artillery', 'sniper', 'heavy', 'tank', 'recon', 'trooper'];

    const normalCount = totalCount - (isBossStage || hasElite ? 1 : 0);
    for (let i = 0; i < normalCount; i++) {
      const role = pool[(i + stage) % pool.length];
      enemies.push({
        role,
        hpMult,
        damageMult,
        pilotLevel,
      });
    }

    if (isBossStage) {
      const aceIdx = stage === 5 ? 0 : Math.floor((stage - 3) / 3) % ACE_ROTATION.length;
      const ace = ACE_ROTATION[aceIdx];
      bossName = ace.name;
      enemies.push({
        role: ace.role,
        variantId: ace.variantId,
        hpMult: Math.max(0.85, hpMult * 0.88),
        damageMult: Math.min(1.5, damageMult * 1.04),
        pilotLevel: Math.min(20, pilotLevel + 2),
      });
    } else if (hasElite) {
      const elite = ELITE_ROTATION[stage % ELITE_ROTATION.length];
      bossName = elite.name;
      enemies.push({
        role: elite.role,
        variantId: elite.variantId,
        hpMult: hpMult * 0.96,
        damageMult,
        pilotLevel: Math.min(20, pilotLevel + 1),
      });
    }
  }

  const threatLabel =
    stage <= 2
      ? '軽度 ★☆☆'
      : stage <= 4
      ? '中度 ★★☆'
      : stage <= 7
      ? '激戦 ★★★'
      : stage <= 10
      ? '過酷 ★★★★'
      : '極限 ★★★★★';

  const expectedCredits = 580 + stage * 165 + enemies.length * 75 + (isBossStage ? 320 : 0);
  const briefingText = isBossStage
    ? `第${stage}戦区【エース強襲警戒】: ${bossName}を含む敵${enemies.length}機を殲滅せよ！`
    : bossName
    ? `第${stage}戦区【精鋭部隊確認】: ${bossName}率いる敵${enemies.length}機を全滅させ突破せよ。`
    : `第${stage}戦区【突破殲滅戦】: 展開中の敵部隊${enemies.length}機をすべて撃破せよ。`;

  return {
    stage,
    mapId,
    mapName: scenario.name,
    threatLabel,
    isBossStage,
    bossName,
    enemies,
    expectedCredits,
    briefingText,
  };
}

export function addSurvivalAlly(
  run: SurvivalRunState,
  classId: UnitClassId,
  upgradeLevel = 0
): SurvivalAllyUnit | null {
  if (run.allies.length >= SURVIVAL_MAX_ALLIES) return null;
  const seq = run.nextAllySeq++;
  const prefix = SURVIVAL_CALLSIGN_PREFIX[classId];
  const lv = Math.max(0, Math.min(5, upgradeLevel));
  const usedPilotIds = new Set(run.allies.map((a) => a.pilotId));
  const pilot = pickAllyPilotForUnit(usedPilotIds);
  const unit: SurvivalAllyUnit = {
    uid: `surv_ally_${seq}`,
    classId,
    callsign: `${prefix}-${String(seq).padStart(2, '0')}`,
    pilotId: pilot.id,
    upgradeLevel: lv,
    hpMult: Number((1 + lv * 0.2).toFixed(2)),
    dmgMult: Number((1 + lv * 0.18).toFixed(2)),
    speedMult: Number((1 + lv * 0.07).toFixed(2)),
    hpPct: 100,
  };
  run.allies.push(unit);
  return unit;
}

export function upgradeSurvivalAlly(
  run: SurvivalRunState,
  uid: string
): { ok: boolean; cost: number; unit?: SurvivalAllyUnit } {
  const unit = run.allies.find((a) => a.uid === uid);
  if (!unit || unit.upgradeLevel >= 5) return { ok: false, cost: 0 };
  const cost = 240 + unit.upgradeLevel * 120;
  if (run.credits < cost) return { ok: false, cost };
  run.credits -= cost;
  unit.upgradeLevel += 1;
  unit.hpMult = Number((1 + unit.upgradeLevel * 0.2).toFixed(2));
  unit.dmgMult = Number((1 + unit.upgradeLevel * 0.18).toFixed(2));
  unit.speedMult = Number((1 + unit.upgradeLevel * 0.07).toFixed(2));
  unit.hpPct = 100;
  return { ok: true, cost, unit };
}

export function getAllyUpgradeCost(unit: SurvivalAllyUnit): number {
  return 240 + unit.upgradeLevel * 120;
}

export function recruitSurvivalAllyWithCredits(
  run: SurvivalRunState,
  classId: UnitClassId
): { ok: boolean; cost: number; unit?: SurvivalAllyUnit } {
  if (run.allies.length >= SURVIVAL_MAX_ALLIES) return { ok: false, cost: 0 };
  const spec = getUnitClassSpec(classId);
  if (run.credits < spec.recruitCost) return { ok: false, cost: spec.recruitCost };
  run.credits -= spec.recruitCost;
  const unit = addSurvivalAlly(run, classId, 0);
  return { ok: Boolean(unit), cost: spec.recruitCost, unit: unit ?? undefined };
}

export function equipSurvivalPart(run: SurvivalRunState, slot: PartSlot, partId: string): boolean {
  const owned = run.inventory[partId] ?? 0;
  if (owned <= 0) return false;
  if ((slot === 'weaponR' || slot === 'weaponL') && owned === 1) {
    const other: PartSlot = slot === 'weaponR' ? 'weaponL' : 'weaponR';
    if (run.equipped[other] === partId) {
      run.equipped[other] = run.equipped[slot];
    }
  }
  run.equipped[slot] = partId;
  return true;
}

export function selectSurvivalSpecialSkill(
  run: SurvivalRunState,
  skillId: ActiveSkillId | null
): boolean {
  if (skillId !== null && !run.unlockedSpecialSkills.includes(skillId)) {
    return false;
  }
  run.activeSkillOverride = skillId;
  return true;
}

/**
 * Disabled in Roguelite Continuous Breakthrough Survival:
 * Weapons, frames, and parts cannot be purchased with CR and are only acquired
 * from post-battle 3-choice random rewards.
 */
export function buySurvivalPart(
  _run: SurvivalRunState,
  _partId: string,
  _autoEquip = true
): { ok: boolean; part?: PartDefinition; cost: number } {
  return { ok: false, cost: 0 };
}

function pickAutoEquipSlotForPart(run: SurvivalRunState, part: PartDefinition): PartSlot | null {
  if (part.category === 'salvage') return null;
  if (part.category === 'hand_weapon') {
    // Prefer replacing whichever starter hand weapon is still equipped, otherwise right hand
    if (run.equipped.weaponR === DEFAULT_EQUIPPED.weaponR) return 'weaponR';
    if (run.equipped.weaponL === DEFAULT_EQUIPPED.weaponL) return 'weaponL';
    return 'weaponR';
  }
  return part.category as PartSlot;
}

function pickStageWeightedParts(
  run: SurvivalRunState,
  excludeIds: Set<string>,
  preferredCategories?: PartDefinition['category'][],
  rareOnly = false
): PartDefinition[] {
  const stage = run.stage;
  const minPrice = rareOnly ? 960 : stage <= 2 ? 480 : stage <= 4 ? 680 : 860;
  const maxPrice = rareOnly ? 9999 : stage <= 2 ? 1120 : stage <= 4 ? 1450 : 9999;

  const equippable = getAllParts().filter(
    (p) => p.category !== 'salvage' && p.buyPrice > 0 && !excludeIds.has(p.id)
  );

  const unownedInTier = equippable.filter((p) => {
    const owned = run.inventory[p.id] ?? 0;
    const catOk = !preferredCategories || preferredCategories.includes(p.category);
    return owned === 0 && catOk && p.buyPrice >= minPrice && p.buyPrice <= maxPrice;
  });

  if (unownedInTier.length > 0) return unownedInTier;

  if (rareOnly) {
    // Fallback to highest-tier unowned parts if all >=960 are owned
    const sorted = equippable
      .filter((p) => (run.inventory[p.id] ?? 0) === 0 && (!preferredCategories || preferredCategories.includes(p.category)))
      .sort((a, b) => b.buyPrice - a.buyPrice);
    if (sorted.length > 0) return sorted.slice(0, 4);
  }

  const anyUnowned = equippable.filter((p) => {
    const owned = run.inventory[p.id] ?? 0;
    const catOk = !preferredCategories || preferredCategories.includes(p.category);
    return owned === 0 && catOk;
  });
  if (anyUnowned.length > 0) return anyUnowned;

  return equippable.filter((p) => !preferredCategories || preferredCategories.includes(p.category));
}

export function generateSurvivalShopStock(_run: SurvivalRunState): string[] {
  return [];
}

function buildSpecialSkillDraftChoice(run: SurvivalRunState): SurvivalDraftChoice | null {
  const unownedSkills = ALL_ACTIVE_SKILL_IDS.filter((id) => !run.unlockedSpecialSkills.includes(id));
  const canUpgradeLevel = run.specialSkillLevel < SURVIVAL_MAX_SPECIAL_SKILL_LEVEL;

  // Prefer unlocking a new special skill (65% when available), otherwise upgrade skill level
  if (unownedSkills.length > 0 && (!canUpgradeLevel || Math.random() < 0.65)) {
    const pickedId = unownedSkills[Math.floor(Math.random() * unownedSkills.length)];
    const sk = ACTIVE_SKILLS[pickedId];
    return {
      id: `draft_skill_unlock_${pickedId}`,
      kind: 'special_skill',
      categoryBadge: '★ 特殊スキル[X] 解放',
      title: `${sk.icon} 特殊スキル「${sk.name}」`,
      subtitle: `${sk.code} ／ 即時セット＆換装画面でいつでも切替可（基本CT ${sk.cooldown.toFixed(0)}秒）`,
      description: sk.description,
      accentColor: sk.accentColor,
      isRare: true,
      specialSkillId: pickedId,
      specialSkillLevelDelta: 0,
    };
  }

  if (canUpgradeLevel) {
    const nextLv = run.specialSkillLevel + 1;
    return {
      id: `draft_skill_upgrade_lv${nextLv}`,
      kind: 'special_skill',
      categoryBadge: '★ 特殊スキル[X] 出力強化',
      title: `特殊スキル出力改修 Lv.${nextLv}`,
      subtitle: `特殊スキルCT -14%（累計 -${nextLv * 14}%） ／ 全火力 +8%`,
      description: 'コア直結の特殊スキル制御系をオーバークロックし、再使用時間の短縮と攻撃出力を大幅に引き上げる。',
      accentColor: '#c084fc',
      isRare: true,
      specialSkillLevelDelta: 1,
    };
  }

  return null;
}

export function generateSurvivalDraftChoices(run: SurvivalRunState): SurvivalDraftChoice[] {
  const stage = run.stage;
  const choices: SurvivalDraftChoice[] = [];
  const usedPartIds = new Set<string>();

  // --- CHOICE 1: 味方部隊の追加 (or 部隊全体強化 if full) ---
  if (run.allies.length < SURVIVAL_MAX_ALLIES) {
    const allyPool: UnitClassId[] =
      stage <= 2
        ? ['tank', 'recon', 'trooper']
        : stage <= 4
        ? ['trooper', 'bruiser', 'artillery', 'tank']
        : ['bruiser', 'artillery', 'heavy'];
    const pickedClass = allyPool[Math.floor(Math.random() * allyPool.length)];
    const spec = getUnitClassSpec(pickedClass);
    const bonusLv = stage >= 5 ? 2 : stage >= 2 ? 1 : 0;
    choices.push({
      id: `draft_ally_${pickedClass}`,
      kind: 'ally_recruit',
      categoryBadge: '味方部隊の追加',
      title: `${spec.roleLabel}「${spec.name}」配備`,
      subtitle: `${spec.code} ／ 耐久 ${Math.round(spec.maxHp * (1 + bonusLv * 0.2))} ${bonusLv > 0 ? `(強化Lv.${bonusLv})` : ''}`,
      description: `${spec.description} 個性豊かな専属パイロットが搭乗し、次戦区から共に出撃する。`,
      accentColor: '#5eead4',
      allyClassId: pickedClass,
      allyUpgradeLevel: bonusLv,
    });
  } else {
    choices.push({
      id: 'draft_ally_overhaul',
      kind: 'ally_boost',
      categoryBadge: '味方部隊 全体強化',
      title: '随伴中隊・装甲＆火器管制改修',
      subtitle: '全味方機 耐久 +28% ／ 火力 +24%',
      description: '配備中の全味方歩行機・戦車の装甲と火器管制を一斉強化する。',
      accentColor: '#5eead4',
      allyHpBoostPct: 28,
      allyDmgBoostPct: 24,
    });
  }

  // --- CHOICE 2: 武装・兵装パーツ提供 (Chance for ★ レアパーツ high-tier drop!) ---
  const rareWeaponChance = stage >= 4 ? 0.6 : stage >= 2 ? 0.45 : 0.35;
  const rollRareWeapon = Math.random() < rareWeaponChance;
  const weaponCandidates = pickStageWeightedParts(
    run,
    usedPartIds,
    ['hand_weapon', 'shoulder', 'pack'],
    rollRareWeapon
  );
  const pickedWeapon =
    weaponCandidates[Math.floor(Math.random() * weaponCandidates.length)] ??
    getPartById('wpn_shotgun')!;
  usedPartIds.add(pickedWeapon.id);
  const isRareWeapon = pickedWeapon.buyPrice >= 960;
  const wSlot = pickAutoEquipSlotForPart(run, pickedWeapon) ?? 'weaponR';
  const wSlotLabel = PART_SLOTS.find((s) => s.slot === wSlot)?.shortLabel ?? CATEGORY_LABELS[pickedWeapon.category];
  choices.push({
    id: `draft_part_${pickedWeapon.id}`,
    kind: 'part_grant',
    categoryBadge: isRareWeapon
      ? `★ レアパーツ提供 [${wSlotLabel}]`
      : `機体武装提供 [${wSlotLabel}]`,
    title: isRareWeapon ? `★ ${pickedWeapon.name}` : pickedWeapon.name,
    subtitle: `${CATEGORY_LABELS[pickedWeapon.category]} ／ ${isRareWeapon ? '希少高出力装備・即時換装' : '獲得＆即時換装'} ／ 整備資金 +150 CR`,
    description: `${pickedWeapon.statsSummary} — ${pickedWeapon.description}`,
    accentColor: isRareWeapon ? '#ff79c6' : '#f0b65a',
    isRare: isRareWeapon,
    partId: pickedWeapon.id,
    targetSlot: wSlot,
    bonusCredits: 150,
  });

  // --- CHOICE 3: 特殊スキル[X]解放/強化 OR レア/通常フレームパーツ OR 戦術強化 ---
  const c3Roll = Math.random();
  const skillChoice = c3Roll < 0.42 ? buildSpecialSkillDraftChoice(run) : null;
  if (skillChoice) {
    choices.push(skillChoice);
  } else if (c3Roll < 0.78) {
    const rollRareFrame = Math.random() < (stage >= 3 ? 0.55 : 0.38);
    const frameCandidates = pickStageWeightedParts(
      run,
      usedPartIds,
      ['head', 'torso', 'arms', 'legs'],
      rollRareFrame
    );
    if (frameCandidates.length > 0) {
      const pickedFrame = frameCandidates[Math.floor(Math.random() * frameCandidates.length)];
      usedPartIds.add(pickedFrame.id);
      const isRareFrame = pickedFrame.buyPrice >= 960;
      const fSlot = pickAutoEquipSlotForPart(run, pickedFrame) ?? 'torso';
      const fSlotLabel = PART_SLOTS.find((s) => s.slot === fSlot)?.shortLabel ?? CATEGORY_LABELS[pickedFrame.category];
      choices.push({
        id: `draft_part_${pickedFrame.id}`,
        kind: 'part_grant',
        categoryBadge: isRareFrame
          ? `★ レアフレーム提供 [${fSlotLabel}]`
          : `機体フレーム提供 [${fSlotLabel}]`,
        title: isRareFrame ? `★ ${pickedFrame.name}` : pickedFrame.name,
        subtitle: `${CATEGORY_LABELS[pickedFrame.category]} ／ ${isRareFrame ? '希少特注フレーム・即時換装' : '獲得＆即時換装'} ／ 整備資金 +150 CR`,
        description: `${pickedFrame.statsSummary} — ${pickedFrame.description}`,
        accentColor: isRareFrame ? '#fbbf24' : '#6db8c4',
        isRare: isRareFrame,
        partId: pickedFrame.id,
        targetSlot: fSlot,
        bonusCredits: 150,
      });
    }
  }

  // Fallback for Choice 3 if neither special skill nor frame was pushed
  if (choices.length < 3) {
    const roll = Math.random();
    if (roll < 0.38) {
      const crBonus = 700 + stage * 150;
      const xpBonus = 50 + stage * 12;
      choices.push({
        id: 'draft_tactical_supply',
        kind: 'tactical_boost',
        categoryBadge: '戦術物資＆データ回収',
        title: '前線軍資金＆実戦データ回収',
        subtitle: `資金 +${crBonus.toLocaleString()} CR ／ 経験値 +${xpBonus} XP`,
        description: '追加の作戦資金と戦闘解析データを確保。味方部隊の配備や機体強化を大きく加速できる。',
        accentColor: '#8ac478',
        bonusCredits: crBonus,
        bonusXp: xpBonus,
      });
    } else if (roll < 0.72) {
      const drillXp = 70 + stage * 14;
      choices.push({
        id: 'draft_pilot_drill',
        kind: 'tactical_boost',
        categoryBadge: 'パイロット特訓',
        title: '集中戦術シミュレータ特訓',
        subtitle: `パイロット SP +2 ／ 経験値 +${drillXp} XP`,
        description: 'スキルポイントを2獲得し、射撃・機動・装甲適性などの操縦能力を大幅に底上げする。',
        accentColor: '#c39cf7',
        bonusSp: 2,
        bonusXp: drillXp,
      });
    } else {
      choices.push({
        id: 'draft_squad_doctrine',
        kind: 'ally_boost',
        categoryBadge: '部隊戦術強化',
        title: '統合火器リンク＆装甲増設',
        subtitle: '全味方機 耐久 +24% ／ 火力 +20% ／ 資金 +400 CR',
        description: '現在および今後配備される全味方機の装甲と火力を恒久強化し、予備資金も確保する。',
        accentColor: '#5eead4',
        allyHpBoostPct: 24,
        allyDmgBoostPct: 20,
        bonusCredits: 400,
      });
    }
  }

  return choices;
}

export function applySurvivalDraftChoice(
  run: SurvivalRunState,
  choiceId: string
): { ok: boolean; summary: string } {
  if (run.draftPicked) return { ok: false, summary: 'すでに選択済みです。' };
  const choice = run.draftChoices.find((c) => c.id === choiceId);
  if (!choice) return { ok: false, summary: '選択肢が見つかりません。' };

  let summary = choice.title;

  if (choice.kind === 'ally_recruit' && choice.allyClassId) {
    const unit = addSurvivalAlly(run, choice.allyClassId, choice.allyUpgradeLevel ?? 0);
    if (unit) {
      const spec = getUnitClassSpec(unit.classId);
      const pilot = getAllyPilotById(unit.pilotId);
      summary = `味方部隊追加: ${unit.callsign} (${spec.roleLabel} / 搭乗:${pilot.name})`;
    }
  } else if (choice.kind === 'ally_boost') {
    run.allyHpBonusPct += choice.allyHpBoostPct ?? 0;
    run.allyDmgBonusPct += choice.allyDmgBoostPct ?? 0;
    if (choice.bonusCredits) run.credits += choice.bonusCredits;
    summary = `部隊強化適用: 耐久+${choice.allyHpBoostPct ?? 0}% / 火力+${choice.allyDmgBoostPct ?? 0}%`;
  } else if (choice.kind === 'part_grant' && choice.partId) {
    const part = getPartById(choice.partId);
    if (part) {
      run.inventory[part.id] = (run.inventory[part.id] ?? 0) + 1;
      const slot = choice.targetSlot ?? pickAutoEquipSlotForPart(run, part);
      if (slot) {
        equipSurvivalPart(run, slot, part.id);
      }
      if (choice.bonusCredits) run.credits += choice.bonusCredits;
      const crNote = choice.bonusCredits ? ` (+${choice.bonusCredits} CR)` : '';
      summary = `${choice.isRare ? '★レアパーツ' : 'パーツ'}獲得＆即時換装: ${part.name}${crNote}`;
    }
  } else if (choice.kind === 'special_skill') {
    if (choice.specialSkillId) {
      if (!run.unlockedSpecialSkills.includes(choice.specialSkillId)) {
        run.unlockedSpecialSkills.push(choice.specialSkillId);
      }
      run.activeSkillOverride = choice.specialSkillId;
      const sk = ACTIVE_SKILLS[choice.specialSkillId];
      summary = `特殊スキル解放＆セット: ${sk.name}`;
    }
    if (choice.specialSkillLevelDelta && choice.specialSkillLevelDelta > 0) {
      run.specialSkillLevel = Math.min(
        SURVIVAL_MAX_SPECIAL_SKILL_LEVEL,
        run.specialSkillLevel + choice.specialSkillLevelDelta
      );
      summary = `特殊スキル出力強化: Lv.${run.specialSkillLevel} (CT -${run.specialSkillLevel * 14}% / 全火力 +${run.specialSkillLevel * 8}%)`;
    }
  } else if (choice.kind === 'tactical_boost') {
    if (choice.bonusCredits) run.credits += choice.bonusCredits;
    if (choice.bonusSp) run.pilot.sp += choice.bonusSp;
    if (choice.bonusXp && choice.bonusXp > 0) {
      grantRawPilotXp(run.pilot, choice.bonusXp);
    }
    summary = `戦術強化適用: ${choice.subtitle}`;
  }

  run.draftPicked = true;
  run.phase = 'intermission';
  run.shopPartIds = [];
  debugLog('MISSION', `[サバイバル3択強化] 選択: ${summary}`);
  return { ok: true, summary };
}

function grantRawPilotXp(pilot: PilotProfile, xpAmount: number): { levelsGained: number; spGained: number } {
  pilot.totalXp += xpAmount;
  let levelsGained = 0;
  let spGained = 0;
  if (pilot.level < PILOT_MAX_LEVEL) {
    pilot.xp += xpAmount;
    while (pilot.level < PILOT_MAX_LEVEL) {
      const need = getXpForNextLevel(pilot.level);
      if (pilot.xp >= need) {
        pilot.xp -= need;
        pilot.level += 1;
        pilot.sp += PILOT_SP_PER_LEVEL;
        levelsGained += 1;
        spGained += PILOT_SP_PER_LEVEL;
      } else {
        break;
      }
    }
    if (pilot.level >= PILOT_MAX_LEVEL) {
      pilot.xp = 0;
    }
  }
  return { levelsGained, spGained };
}

export function applySurvivalBattleOutcome(
  run: SurvivalRunState,
  record: SurvivalRecord,
  params: {
    cleared: boolean;
    kills: number;
    eliteKills: number;
    aceKills: number;
    leadTorsoPct: number;
    mapId: MapId;
    defeatedBossId?: string | null;
  }
): SurvivalLastBattleReport {
  const stageJustPlayed = run.stage;
  const scenario = getMapScenario(params.mapId);
  run.totalKills += params.kills;
  run.totalEliteKills += params.eliteKills;
  run.totalAceKills += params.aceKills;

  // Scaled Pilot XP: ~5 cleared stages per 1 level up so progression feels rewarding without maxing immediately
  const xpResult = awardMissionXp(run.pilot, {
    cleared: params.cleared,
    chapterNum: stageJustPlayed,
    kills: params.kills,
    eliteKills: params.eliteKills,
    aceKills: params.aceKills,
    intelCount: 0,
    targetsDestroyed: 0,
    leadTorsoPct: params.leadTorsoPct,
    xpScale: SURVIVAL_XP_SCALE,
  });

  // Track defeated survival boss for the Pilot Encyclopedia collection
  let defeatedBossName: string | undefined;
  let newlyUnlockedBoss = false;
  if (params.cleared && params.defeatedBossId) {
    const bossSpec = SURVIVAL_BOSS_ROSTER.find((b) => b.id === params.defeatedBossId);
    if (bossSpec) {
      defeatedBossName = `${bossSpec.title}「${bossSpec.callsign}」`;
      run.lastBossId = bossSpec.id;
      if (!record.defeatedBossIds.includes(bossSpec.id)) {
        record.defeatedBossIds.push(bossSpec.id);
        newlyUnlockedBoss = true;
      }
    }
  }

  // Guaranteed Credits on every victory (+ bonus for defeating a random boss ambush)
  const bossBonusCredits = defeatedBossName ? 420 : 0;
  const creditsEarned = params.cleared
    ? 580 +
      stageJustPlayed * 165 +
      params.kills * 75 +
      params.eliteKills * 130 +
      params.aceKills * 320 +
      bossBonusCredits
    : 0;

  let isNewBestStage = false;

  if (params.cleared) {
    run.credits += creditsEarned;
    run.stagesCleared += 1;
    // FULL RECOVERY: All allied squad units 100% restored; player & wingman restored 100% on next stage start
    for (const ally of run.allies) {
      ally.hpPct = 100;
    }

    if (stageJustPlayed > record.bestStage) {
      record.bestStage = stageJustPlayed;
      isNewBestStage = true;
    }
    if (run.totalKills > record.bestKills) {
      record.bestKills = run.totalKills;
    }
    record.totalStagesCleared += 1;

    run.stage = stageJustPlayed + 1;
    run.draftChoices = generateSurvivalDraftChoices(run);
    run.draftPicked = false;
    run.phase = 'draft';

    const rank = getPilotRankTitle(run.pilot.level);
    debugLog(
      'MISSION',
      `[サバイバル突破] 第${stageJustPlayed}戦区クリア！ 資金+${creditsEarned}CR / 経験値+${xpResult.totalXp}XP (LV.${run.pilot.level} ${rank.title})${defeatedBossName ? ` / 乱入ボス撃破:${defeatedBossName}` : ''} / 全機体HP100%完全回復`
    );
  } else {
    if (run.totalKills > record.bestKills) {
      record.bestKills = run.totalKills;
    }
    run.phase = 'gameover';
    debugLog(
      'MISSION',
      `[サバイバル終了] 第${stageJustPlayed}戦区にて撃破（突破数:${run.stagesCleared} / 累計撃破:${run.totalKills}）`
    );
  }

  const report: SurvivalLastBattleReport = {
    cleared: params.cleared,
    stage: stageJustPlayed,
    mapName: scenario.name,
    kills: params.kills,
    eliteKills: params.eliteKills,
    aceKills: params.aceKills,
    creditsEarned,
    xpResult,
    fullRecoveryApplied: params.cleared,
    isNewBestStage,
    defeatedBossName,
    newlyUnlockedBoss,
  };
  run.lastReport = report;
  return report;
}

export function getSurvivalPartCount(run: SurvivalRunState, partId: string): number {
  return run.inventory[partId] ?? 0;
}

export function isSurvivalPartEquipped(run: SurvivalRunState, partId: string): boolean {
  return countEquippedOccurrences(run.equipped, partId) > 0;
}

export function getSurvivalOwnedPartsForSlot(run: SurvivalRunState, slot: PartSlot): PartDefinition[] {
  return getAllParts().filter(
    (p) => slotMatchesCategory(slot, p.category) && (run.inventory[p.id] ?? 0) > 0
  );
}

/**
 * BattleModePlugin for Roguelite Continuous Breakthrough Survival Mode.
 * Reuses the core 3D mech combat engine with full ally squad, diverse pilot banter,
 * and random end-of-battle boss encounters with dramatic side-sliding cut-ins.
 */
export class SurvivalBattlePlugin implements BattleModePlugin {
  public readonly modeId = 'survival' as const;
  public readonly modeName = '連続突破サバイバル';
  public readonly leadCallsign = '1号機 ラスティハウンド';
  public readonly disableStoryPursuit = true;
  public readonly supportBoundaryWithdrawal = false;

  private stageConfig: SurvivalStageConfig;
  private runSnapshot: SurvivalRunState;
  private enemiesTotal = 0;
  private willTriggerEndBoss = false;
  private endBossSpawned = false;
  private endBossDefeated = false;
  private activeBoss: SurvivalBossSpec | null = null;
  private forceEndBoss?: boolean;
  private allyChatterCooldown = 4.0;
  private bossChatterCooldown = 14.0;
  private pendingAllyBossWarnTimer = -1;
  private debugSkipBossOnce = false;

  constructor(
    run: SurvivalRunState,
    stageConfig: SurvivalStageConfig,
    opts?: { forceEndBoss?: boolean }
  ) {
    this.runSnapshot = run;
    this.stageConfig = stageConfig;
    this.forceEndBoss = opts?.forceEndBoss;
  }

  public getActiveBoss(): SurvivalBossSpec | null {
    return this.activeBoss;
  }

  public onMissionStart(ctx: BattlePluginContext): void {
    ensureSurvivalPilotPortraitsRegistered();
    const pPos = ctx.getPlayerPos();
    // 1 spare walker per stage
    ctx.setBackupWalkerCount(1);

    this.endBossSpawned = false;
    this.endBossDefeated = false;
    this.activeBoss = null;
    this.allyChatterCooldown = 6.0;
    this.bossChatterCooldown = 14.0;
    this.pendingAllyBossWarnTimer = -1;
    this.debugSkipBossOnce = false;

    // Never ambush during Stages 1-2 while player still has starter gear;
    // from Stage 3+, ramp random ambush chance gently (25% -> 35% -> 45%, guaranteed on designated boss stages).
    const stg = this.stageConfig.stage;
    const randomBossChance = stg < 3 ? 0 : stg === 3 ? 0.25 : stg === 4 ? 0.35 : 0.45;
    this.willTriggerEndBoss =
      typeof this.forceEndBoss === 'boolean'
        ? this.forceEndBoss
        : stg >= 3 && (this.stageConfig.isBossStage || Math.random() < randomBossChance);

    // Spawn all allied squad units at 100% HP (full recovery guaranteed)
    const hpGlobalMult = 1 + this.runSnapshot.allyHpBonusPct / 100;
    const dmgGlobalMult = 1 + this.runSnapshot.allyDmgBonusPct / 100;
    const allyCount = this.runSnapshot.allies.length;

    for (let i = 0; i < allyCount; i++) {
      const u = this.runSnapshot.allies[i];
      const pilot = getAllyPilotById(u.pilotId);
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3);
      const ax = pPos.x + col * 15 + (row % 2 === 0 ? -4 : 4);
      const az = pPos.z - 12 - row * 12;
      ctx.spawnAllyUnit({
        unitUid: u.uid,
        name: `${u.callsign} (${pilot.name.split('・')[0]})`,
        role: u.classId,
        x: ax,
        z: az,
        hpRatio: u.hpMult * hpGlobalMult,
        startHpPct: 100,
        firepowerMult: u.dmgMult * dmgGlobalMult,
        speedMult: u.speedMult,
        goalX: pPos.x,
        goalZ: pPos.z - 120,
      });
    }

    // Spawn regular enemies for this stage (if designated boss stage, boss arrives as dramatic ambush at end)
    const list = this.stageConfig.enemies;
    this.enemiesTotal = list.length;
    for (let i = 0; i < list.length; i++) {
      const spec = list[i];
      const lane = (i % 4) - 1.5;
      const depth = Math.floor(i / 4);
      const ax = lane * 42 + (Math.random() - 0.5) * 16;
      const az = pPos.z - 105 - depth * 48 + (Math.random() - 0.5) * 18;
      const bx = ax * 0.55;
      const bz = pPos.z - 38;
      ctx.spawnEnemy(ax, az, bx, bz, spec.role, true, spec.variantId, {
        hpMult: spec.hpMult,
        damageMult: spec.damageMult,
        pilotLevel: spec.pilotLevel,
        suppressVariantDialogue: true,
      });
    }

    const bannerPrefix = this.stageConfig.isBossStage
      ? `★ STAGE ${this.stageConfig.stage} BOSS // `
      : `STAGE ${this.stageConfig.stage} // `;
    ctx.setPhaseBanner(
      `${bannerPrefix}${this.stageConfig.mapName} — 敵${list.length}機を殲滅せよ！`,
      4.4,
      'phase'
    );

    if (this.runSnapshot.allies.length > 0) {
      const leadAlly = this.runSnapshot.allies[Math.floor(Math.random() * this.runSnapshot.allies.length)];
      const pilot = getAllyPilotById(leadAlly.pilotId);
      const line = pickRandomLine(pilot.sortieLines);
      if (ctx.emitRadioLine) {
        ctx.emitRadioLine(pilot.portraitId, `${pilot.name}（${pilot.title}）${line.text}`, line.text, line.voiceId);
      } else {
        ctx.setRadioMessage(`${pilot.name}（${pilot.title}）${line.text}`);
      }
    } else {
      ctx.setRadioMessage(
        `サラ「第${this.stageConfig.stage}戦区へ降下完了！ ${this.stageConfig.briefingText} 全機体100%稼働中、突破するよ！」`
      );
    }
  }

  private spawnEndBossAmbush(ctx: BattlePluginContext): void {
    if (this.endBossSpawned) return;
    this.endBossSpawned = true;
    const boss = pickRandomSurvivalBoss(this.runSnapshot.lastBossId);
    this.activeBoss = boss;
    this.runSnapshot.lastBossId = boss.id;

    const pPos = ctx.getPlayerPos();
    const angle = (Math.random() - 0.5) * 0.9;
    const dist = 82;
    const rawX = pPos.x + Math.sin(angle) * dist;
    const rawZ = pPos.z - Math.cos(angle) * dist;
    const bx = Math.max(-170, Math.min(170, rawX));
    const bz = Math.max(-170, Math.min(170, rawZ));
    const by = ctx.getFloorHeightAt(bx, bz, 0, 4);

    const stage = this.stageConfig.stage;
    const hpMult =
      stage <= 3
        ? 0.68
        : stage === 4
        ? 0.78
        : Number((0.86 + Math.min(10, stage - 5) * 0.075).toFixed(2));
    const damageMult =
      stage <= 3
        ? 0.66
        : stage === 4
        ? 0.74
        : Number((0.80 + Math.min(10, stage - 5) * 0.05).toFixed(2));
    const pilotLevel = stage <= 3 ? 3 : stage === 4 ? 4 : Math.min(20, stage + 1);

    ctx.spawnExplosion(bx, by + 3, bz, 7.5);
    ctx.spawnSparks(bx, by + 4, bz, 0xff5a3d, 28);
    ctx.spawnEnemy(bx, bz, pPos.x, pPos.z, boss.role, true, boss.variantId, {
      hpMult,
      damageMult,
      pilotLevel,
      pilotGender: boss.gender,
      customLabel: `★${boss.title}「${boss.callsign}」`,
      suppressVariantDialogue: true,
    });
    this.enemiesTotal += 1;

    ctx.setPhaseBanner(
      `⚠ BOSS INTERCEPT // ${boss.title}「${boss.callsign}」乱入！`,
      5.0,
      'defense'
    );

    if (ctx.triggerBossCutin) {
      ctx.triggerBossCutin({
        code: boss.code,
        title: boss.title,
        callsign: boss.callsign,
        mechName: boss.mechName,
        mechClass: boss.mechClass,
        entryLine: boss.entryLine,
        entryVoiceId: boss.entryVoiceId,
        accentColor: boss.accentColor,
        portraitId: boss.portraitId,
        gender: boss.gender,
      });
    } else {
      ctx.playExtractionSiren();
      ctx.setRadioMessage(`${boss.title} ${boss.callsign}${boss.entryLine}`);
    }

    // Schedule an ally pilot reaction right after the cut-in completes
    this.pendingAllyBossWarnTimer = 3.5;
    this.bossChatterCooldown = 14.0;
    debugLog('MISSION', `[サバイバル乱入ボス] ${boss.title}「${boss.callsign}」出現 (第${stage}戦区)`);
  }

  public onEnemyKilled(
    ctx: BattlePluginContext,
    _info: { role: EnemyArchetypeRole; isAce: boolean }
  ): void {
    const aliveAfter = ctx.getEnemies().filter((e) => e.alive).length;
    if (this.endBossSpawned && this.activeBoss && aliveAfter === 0 && !this.endBossDefeated) {
      this.endBossDefeated = true;
      const b = this.activeBoss;
      if (ctx.emitRadioLine) {
        ctx.emitRadioLine(b.portraitId, `${b.callsign}${b.defeatLine}`, b.defeatLine, b.defeatVoiceId);
      } else {
        ctx.setRadioMessage(`${b.callsign}${b.defeatLine}`);
      }
      debugLog('MISSION', `[サバイバル乱入ボス撃破] ${b.title}「${b.callsign}」撃破！`);
      return;
    }

    // Ally victory line when final enemy of a non-boss stage is eliminated
    if (aliveAfter === 0 && !this.willTriggerEndBoss && this.runSnapshot.allies.length > 0) {
      const candidates = this.runSnapshot.allies
        .map((a) => getAllyPilotById(a.pilotId))
        .filter((p) => p.victoryLines.length > 0);
      if (candidates.length > 0) {
        const pilot = candidates[Math.floor(Math.random() * candidates.length)];
        const line = pickRandomLine(pilot.victoryLines);
        if (ctx.emitRadioLine) {
          ctx.emitRadioLine(pilot.portraitId, `${pilot.name}（${pilot.title}）${line.text}`, line.text, line.voiceId);
        } else {
          ctx.setRadioMessage(`${pilot.name}（${pilot.title}）${line.text}`);
        }
      }
      return;
    }

    // Diverse ally pilot kill reaction chatter
    if (this.allyChatterCooldown <= 0 && this.runSnapshot.allies.length > 0 && Math.random() < 0.65) {
      const candidates = this.runSnapshot.allies
        .map((a) => getAllyPilotById(a.pilotId))
        .filter((p) => p.killLines.length > 0);
      if (candidates.length > 0) {
        const pilot = candidates[Math.floor(Math.random() * candidates.length)];
        const line = pickRandomLine(pilot.killLines);
        if (ctx.emitRadioLine) {
          ctx.emitRadioLine(pilot.portraitId, `${pilot.name}（${pilot.title}）${line.text}`, line.text, line.voiceId);
        } else {
          ctx.setRadioMessage(`${pilot.name}（${pilot.title}）${line.text}`);
        }
        this.allyChatterCooldown = 11.0;
      }
    }
  }

  public onStep(ctx: BattlePluginContext, dt: number): void {
    if (this.allyChatterCooldown > 0) this.allyChatterCooldown = Math.max(0, this.allyChatterCooldown - dt);
    if (this.bossChatterCooldown > 0) this.bossChatterCooldown = Math.max(0, this.bossChatterCooldown - dt);

    if (this.pendingAllyBossWarnTimer > 0) {
      this.pendingAllyBossWarnTimer -= dt;
      if (this.pendingAllyBossWarnTimer <= 0 && !this.endBossDefeated) {
        const candidates = this.runSnapshot.allies
          .map((a) => getAllyPilotById(a.pilotId))
          .filter((p) => p.bossWarnLines.length > 0);
        if (candidates.length > 0) {
          const pilot = candidates[Math.floor(Math.random() * candidates.length)];
          const line = pickRandomLine(pilot.bossWarnLines);
          if (ctx.emitRadioLine) {
            ctx.emitRadioLine(pilot.portraitId, `${pilot.name}（${pilot.title}）${line.text}`, line.text, line.voiceId);
          } else {
            ctx.setRadioMessage(`${pilot.name}（${pilot.title}）${line.text}`);
          }
        }
      }
    }

    const enemies = ctx.getEnemies();
    const aliveEnemies = enemies.filter((e) => e.alive);

    // Trigger random end-of-battle boss ambush once all regular enemies are cleared
    if (
      aliveEnemies.length === 0 &&
      this.willTriggerEndBoss &&
      !this.endBossSpawned &&
      !this.debugSkipBossOnce
    ) {
      this.spawnEndBossAmbush(ctx);
      return;
    }

    // Periodic boss mid-battle taunt
    if (
      this.endBossSpawned &&
      !this.endBossDefeated &&
      this.activeBoss &&
      aliveEnemies.length > 0 &&
      this.bossChatterCooldown <= 0
    ) {
      const b = this.activeBoss;
      const line = pickRandomLine(b.midBattleLines);
      if (ctx.emitRadioLine) {
        ctx.emitRadioLine(b.portraitId, `${b.callsign}${line.text}`, line.text, line.voiceId);
      } else {
        ctx.setRadioMessage(`${b.callsign}${line.text}`);
      }
      this.bossChatterCooldown = 16.0;
    }

    const pPos = ctx.getPlayerPos();
    let bestEnemy: { x: number; z: number } | null = null;
    let bestDist = Infinity;
    for (const e of aliveEnemies) {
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

  public evaluateObjectives(ctx: BattlePluginContext): BattleObjectiveEvaluation {
    const enemies = ctx.getEnemies();
    const aliveEnemies = enemies.filter((e) => e.alive).length;
    const total = Math.max(this.enemiesTotal, enemies.length);
    const destroyed = Math.max(0, total - aliveEnemies);
    const waitingForBoss = this.willTriggerEndBoss && !this.endBossSpawned && !this.debugSkipBossOnce;
    const allMet = total > 0 && aliveEnemies === 0 && !waitingForBoss;
    const aliveAllies = ctx.getAllyUnits().filter((a) => a.alive && !a.evacuated).length;
    const totalAllies = ctx.getAllyUnits().length;

    const items: ObjectiveCheckItem[] = [];
    if (this.endBossSpawned && this.activeBoss) {
      items.push({
        label: `★ 乱入ボス撃破: ${this.activeBoss.title} ${this.activeBoss.callsign}`,
        done: aliveEnemies === 0,
        progressText: aliveEnemies === 0 ? '撃破完了' : '交戦中',
      });
    } else {
      items.push({
        label: `第${this.stageConfig.stage}戦区・敵部隊殲滅`,
        done: allMet,
        progressText: `${destroyed}/${total}機 撃破`,
      });
    }
    if (totalAllies > 0) {
      items.push({
        label: '随伴味方部隊',
        done: aliveAllies > 0,
        progressText: `${aliveAllies}/${totalAllies}両 稼働`,
      });
    }

    return {
      allMet,
      summary:
        this.endBossSpawned && this.activeBoss
          ? `乱入エース「${this.activeBoss.title} ${this.activeBoss.callsign}」を撃破せよ！`
          : this.stageConfig.briefingText,
      missionTypeLabel: `連続突破・第${this.stageConfig.stage}戦区`,
      items,
      metricLabel: this.endBossSpawned ? '乱入ボス' : '残存敵機',
      metricValue: this.endBossSpawned
        ? aliveEnemies === 0
          ? '撃破'
          : '交戦中'
        : `残 ${aliveEnemies}機`,
    };
  }

  public onDebugCompleteObjective(ctx: BattlePluginContext): void {
    // If end boss hasn't spawned yet and was scheduled, spawn it so debug can test the boss encounter;
    // if already spawned, let debugCompleteObjective kill it and finish the stage.
    if (this.willTriggerEndBoss && !this.endBossSpawned) {
      this.spawnEndBossAmbush(ctx);
      return;
    }
    if (this.endBossSpawned && this.activeBoss) {
      this.endBossDefeated = true;
    }
  }

  public onMissionEnd(_ctx: BattlePluginContext, cleared: boolean): Record<string, unknown> {
    return {
      stage: this.stageConfig.stage,
      cleared,
      isBossStage: this.stageConfig.isBossStage || this.endBossSpawned,
      defeatedBossId: cleared && this.endBossSpawned && this.activeBoss ? this.activeBoss.id : null,
    };
  }
}

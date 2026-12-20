export type PilotSkillId =
  | 'fireControl'
  | 'meleeMastery'
  | 'mobilityControl'
  | 'thermalManagement'
  | 'armorHandling'
  | 'tacticalLink';

export type PilotTraitId = 'balanced' | 'assault' | 'sniper' | 'fortress' | 'acrobat';

export type PilotSkillLevels = Record<PilotSkillId, number>;

export interface PilotProfile {
  level: number;
  xp: number;
  totalXp: number;
  sp: number;
  skills: PilotSkillLevels;
  trait: PilotTraitId;
  totalKills: number;
  eliteKills: number;
  aceKills: number;
}

export interface PilotSkillDefinition {
  id: PilotSkillId;
  code: string;
  name: string;
  maxLevel: number;
  accentColor: string;
  shortDesc: string;
  formatBonus: (level: number) => string;
}

export interface PilotTraitDefinition {
  id: PilotTraitId;
  code: string;
  name: string;
  roleTag: string;
  accentColor: string;
  description: string;
  prosText: string;
  consText: string;
}

export interface PilotCombatBonuses {
  rangedDamageMult: number;
  rangedSpreadMult: number;
  rangedRecoilMult: number;
  meleeDamageMult: number;
  meleeLungeMult: number;
  meleeCooldownMult: number;
  moveSpeedMult: number;
  dashSpeedMult: number;
  dashHeatMult: number;
  coolingMult: number;
  overheatLimit: number;
  overheatRecoveryMult: number;
  incomingDamageMult: number;
  defenseFlatBonus: number;
  skillCooldownMult: number;
  ordnanceCooldownMult: number;
  radarBonus: number;
  xpGainMult: number;
}

export interface MissionXpBreakdown {
  baseClearXp: number;
  combatXp: number;
  performanceXp: number;
  traitBonusXp: number;
  totalXp: number;
  prevLevel: number;
  newLevel: number;
  levelsGained: number;
  spGained: number;
}

export const PILOT_MAX_LEVEL = 20;
export const PILOT_SKILL_MAX_LEVEL = 5;
export const PILOT_STARTING_SP = 2;
export const PILOT_SP_PER_LEVEL = 2;

export const PILOT_SKILL_IDS: PilotSkillId[] = [
  'fireControl',
  'meleeMastery',
  'mobilityControl',
  'thermalManagement',
  'armorHandling',
  'tacticalLink',
];

export const PILOT_SKILLS: PilotSkillDefinition[] = [
  {
    id: 'fireControl',
    code: 'FCS-LINK',
    name: '射撃管制',
    maxLevel: PILOT_SKILL_MAX_LEVEL,
    accentColor: '#f0b65a',
    shortDesc: '射撃武器の威力を高め、集弾性と反動制御を向上させる。',
    formatBonus: (lv) =>
      lv <= 0
        ? '未強化 (Lv.1で射撃威力+5% / 拡散-6% / 反動-7%)'
        : `射撃威力 +${lv * 5}% ／ 拡散 -${lv * 6}% ／ 反動 -${lv * 7}%`,
  },
  {
    id: 'meleeMastery',
    code: 'CQC-DRIVE',
    name: '近接格闘',
    maxLevel: PILOT_SKILL_MAX_LEVEL,
    accentColor: '#ff6b72',
    shortDesc: '近接武装の威力・踏み込み距離・振りの連撃応答性を強化する。',
    formatBonus: (lv) =>
      lv <= 0
        ? '未強化 (Lv.1で近接威力+7% / 踏み込み+6% / 連撃+5%)'
        : `近接威力 +${lv * 7}% ／ 踏み込み +${lv * 6}% ／ 連撃速度 +${lv * 5}%`,
  },
  {
    id: 'mobilityControl',
    code: 'THRUST-OPT',
    name: '機動制御',
    maxLevel: PILOT_SKILL_MAX_LEVEL,
    accentColor: '#6db8c4',
    shortDesc: 'スラスターダッシュ速度と通常機動力を高め、ダッシュ時の発熱を抑える。',
    formatBonus: (lv) =>
      lv <= 0
        ? '未強化 (Lv.1でダッシュ速度+4% / 移動+2% / ダッシュ発熱-7%)'
        : `ダッシュ速度 +${lv * 4}% ／ 移動 +${lv * 2}% ／ ダッシュ発熱 -${lv * 7}%`,
  },
  {
    id: 'thermalManagement',
    code: 'THERM-REG',
    name: '冷却・排熱',
    maxLevel: PILOT_SKILL_MAX_LEVEL,
    accentColor: '#72e0ee',
    shortDesc: '排熱冷却速度を高め、高熱領域での強制冷却と耐熱上限を改善する。',
    formatBonus: (lv) =>
      lv <= 0
        ? '未強化 (Lv.1で排熱+9% / 高熱冷却+12% / 耐熱上限+0.8)'
        : `排熱速度 +${lv * 9}% ／ 高熱時冷却 +${lv * 12}% ／ 耐熱上限 +${(lv * 0.8).toFixed(1)}`,
  },
  {
    id: 'armorHandling',
    code: 'FRAME-SYNC',
    name: '装甲適正',
    maxLevel: PILOT_SKILL_MAX_LEVEL,
    accentColor: '#8ac478',
    shortDesc: '機体姿勢制御で直撃を逸らし、全部位の被ダメージを軽減する。',
    formatBonus: (lv) =>
      lv <= 0
        ? '未強化 (Lv.1で全部位被ダメージ-4.5% / 防御+4)'
        : `全部位被ダメージ -${(lv * 4.5).toFixed(1)}% ／ 実効装甲防御 +${lv * 4}`,
  },
  {
    id: 'tacticalLink',
    code: 'EX-SYNC',
    name: '戦術スキル',
    maxLevel: PILOT_SKILL_MAX_LEVEL,
    accentColor: '#c39cf7',
    shortDesc: '連動特殊スキル[X]および肩部・背面兵装の再使用時間を短縮する。',
    formatBonus: (lv) =>
      lv <= 0
        ? '未強化 (Lv.1で特殊スキルCT-6% / 肩・背面CT-4%)'
        : `特殊スキルCT -${lv * 6}% ／ 肩部・背面CT -${lv * 4}%`,
  },
];

export const PILOT_TRAITS: PilotTraitDefinition[] = [
  {
    id: 'balanced',
    code: 'STD-OPS',
    name: '標準戦術',
    roleTag: '汎用バランス型',
    accentColor: '#d9963b',
    description: 'あらゆる戦局と武装編成に対応できる基礎重視の戦術教義。弱点がない。',
    prosText: '全火力 +3% ／ 排熱 +5% ／ 獲得XP +5%',
    consText: 'デメリットなし',
  },
  {
    id: 'assault',
    code: 'VANGUARD',
    name: '突撃兵',
    roleTag: '近接強襲・前衛型',
    accentColor: '#ff6b72',
    description: '敵懐へ一気に踏み込み、高周波ブレードや散弾で叩き潰す近接強襲特化。',
    prosText: '近接威力 +15% ／ 踏み込み +12% ／ 機動 +6%',
    consText: '射撃拡散 +8%',
  },
  {
    id: 'sniper',
    code: 'MARKSMAN',
    name: '狙撃手',
    roleTag: '精密射撃・遠距離型',
    accentColor: '#6db8c4',
    description: '光学照準と火器管制の最適化により、遠距離から正確に弱点を射抜く。',
    prosText: '射撃威力 +12% ／ 射撃拡散 -22% ／ 索敵 +20m',
    consText: '近接威力 -8%',
  },
  {
    id: 'fortress',
    code: 'BASTION',
    name: '鉄壁',
    roleTag: '重装甲・耐弾戦型',
    accentColor: '#8ac478',
    description: '被弾角度の制御と冷却維持に特化し、砲火の只中でも前線を支え抜く。',
    prosText: '被ダメージ -12% ／ 装甲防御 +14 ／ 排熱 +10%',
    consText: '通常移動速度 -5%',
  },
  {
    id: 'acrobat',
    code: 'SKIRMISHER',
    name: '軽業師',
    roleTag: '高速機動・遊撃型',
    accentColor: '#c39cf7',
    description: 'スラスター噴射と特殊スキル回転率を極限まで高めた高速遊撃スタイル。',
    prosText: 'ダッシュ速度 +12% ／ ダッシュ発熱 -20% ／ 特殊スキルCT -12%',
    consText: '被ダメージ +6%',
  },
];

export function isValidPilotTrait(id: string): id is PilotTraitId {
  return PILOT_TRAITS.some((t) => t.id === id);
}

export function getPilotTraitDef(id: PilotTraitId): PilotTraitDefinition {
  return PILOT_TRAITS.find((t) => t.id === id) ?? PILOT_TRAITS[0];
}

export function getXpForNextLevel(level: number): number {
  const lv = Math.max(1, Math.min(PILOT_MAX_LEVEL, Math.floor(level)));
  return Math.round(180 + (lv - 1) * 95 + Math.pow(lv - 1, 1.5) * 35);
}

export function getPilotRankTitle(level: number): { title: string; code: string } {
  if (level >= 17) return { title: '伝説の猟犬', code: 'LEGEND' };
  if (level >= 13) return { title: '辺境のエース', code: 'ACE PILOT' };
  if (level >= 9) return { title: '精鋭戦術士', code: 'ELITE' };
  if (level >= 6) return { title: '熟練傭兵', code: 'VETERAN' };
  if (level >= 3) return { title: '前線操縦士', code: 'OPERATOR' };
  return { title: '独立傭兵', code: 'ROOKIE' };
}

export function createDefaultPilotProfile(): PilotProfile {
  return {
    level: 1,
    xp: 0,
    totalXp: 0,
    sp: PILOT_STARTING_SP,
    skills: {
      fireControl: 0,
      meleeMastery: 0,
      mobilityControl: 0,
      thermalManagement: 0,
      armorHandling: 0,
      tacticalLink: 0,
    },
    trait: 'balanced',
    totalKills: 0,
    eliteKills: 0,
    aceKills: 0,
  };
}

export function getSpentSkillPoints(skills: PilotSkillLevels): number {
  let sum = 0;
  for (const id of PILOT_SKILL_IDS) {
    sum += Math.max(0, Math.min(PILOT_SKILL_MAX_LEVEL, Math.round(skills[id] ?? 0)));
  }
  return sum;
}

export function getTotalEarnedSp(level: number): number {
  const lv = Math.max(1, Math.min(PILOT_MAX_LEVEL, Math.floor(level)));
  return PILOT_STARTING_SP + (lv - 1) * PILOT_SP_PER_LEVEL;
}

export function sanitizePilotProfile(raw: unknown): PilotProfile {
  const def = createDefaultPilotProfile();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<PilotProfile>;

  const level = Number.isFinite(r.level)
    ? Math.max(1, Math.min(PILOT_MAX_LEVEL, Math.floor(r.level!)))
    : def.level;
  const xpCap = getXpForNextLevel(level);
  const xp =
    level >= PILOT_MAX_LEVEL
      ? 0
      : Number.isFinite(r.xp)
      ? Math.max(0, Math.min(xpCap - 1, Math.floor(r.xp!)))
      : 0;
  const totalXp = Number.isFinite(r.totalXp) ? Math.max(xp, Math.floor(r.totalXp!)) : xp;

  const rawSkills = (r.skills && typeof r.skills === 'object' ? r.skills : {}) as Partial<PilotSkillLevels>;
  const skills: PilotSkillLevels = {
    fireControl: 0,
    meleeMastery: 0,
    mobilityControl: 0,
    thermalManagement: 0,
    armorHandling: 0,
    tacticalLink: 0,
  };
  for (const id of PILOT_SKILL_IDS) {
    const v = rawSkills[id];
    skills[id] = Number.isFinite(v) ? Math.max(0, Math.min(PILOT_SKILL_MAX_LEVEL, Math.floor(v!))) : 0;
  }

  // Ensure spent SP never exceeds earned SP for current level
  const totalEarned = getTotalEarnedSp(level);
  let spent = getSpentSkillPoints(skills);
  if (spent > totalEarned) {
    // Trim excess safely from last skills
    for (let i = PILOT_SKILL_IDS.length - 1; i >= 0 && spent > totalEarned; i--) {
      const id = PILOT_SKILL_IDS[i];
      const cut = Math.min(skills[id], spent - totalEarned);
      skills[id] -= cut;
      spent -= cut;
    }
  }
  const sp = Math.max(0, totalEarned - spent);

  const trait: PilotTraitId =
    typeof r.trait === 'string' && isValidPilotTrait(r.trait) ? r.trait : 'balanced';

  return {
    level,
    xp,
    totalXp,
    sp,
    skills,
    trait,
    totalKills: Number.isFinite(r.totalKills) ? Math.max(0, Math.floor(r.totalKills!)) : 0,
    eliteKills: Number.isFinite(r.eliteKills) ? Math.max(0, Math.floor(r.eliteKills!)) : 0,
    aceKills: Number.isFinite(r.aceKills) ? Math.max(0, Math.floor(r.aceKills!)) : 0,
  };
}

export function investPilotSkill(profile: PilotProfile, skillId: PilotSkillId): boolean {
  if (profile.sp <= 0) return false;
  const cur = profile.skills[skillId] ?? 0;
  if (cur >= PILOT_SKILL_MAX_LEVEL) return false;
  profile.skills[skillId] = cur + 1;
  profile.sp -= 1;
  return true;
}

export function refundPilotSkill(profile: PilotProfile, skillId: PilotSkillId): boolean {
  const cur = profile.skills[skillId] ?? 0;
  if (cur <= 0) return false;
  profile.skills[skillId] = cur - 1;
  profile.sp += 1;
  return true;
}

export function resetPilotSkills(profile: PilotProfile): boolean {
  const spent = getSpentSkillPoints(profile.skills);
  if (spent <= 0) return false;
  for (const id of PILOT_SKILL_IDS) {
    profile.skills[id] = 0;
  }
  profile.sp = getTotalEarnedSp(profile.level);
  return true;
}

export function computePilotBonuses(profile?: PilotProfile | null): PilotCombatBonuses {
  if (!profile) {
    return {
      rangedDamageMult: 1,
      rangedSpreadMult: 1,
      rangedRecoilMult: 1,
      meleeDamageMult: 1,
      meleeLungeMult: 1,
      meleeCooldownMult: 1,
      moveSpeedMult: 1,
      dashSpeedMult: 1,
      dashHeatMult: 1,
      coolingMult: 1,
      overheatLimit: 95,
      overheatRecoveryMult: 1,
      incomingDamageMult: 1,
      defenseFlatBonus: 0,
      skillCooldownMult: 1,
      ordnanceCooldownMult: 1,
      radarBonus: 0,
      xpGainMult: 1,
    };
  }

  const s = profile.skills;
  let rangedDamageMult = 1 + s.fireControl * 0.05;
  let rangedSpreadMult = Math.max(0.55, 1 - s.fireControl * 0.06);
  let rangedRecoilMult = Math.max(0.55, 1 - s.fireControl * 0.07);

  let meleeDamageMult = 1 + s.meleeMastery * 0.07;
  let meleeLungeMult = 1 + s.meleeMastery * 0.06;
  let meleeCooldownMult = Math.max(0.7, 1 - s.meleeMastery * 0.05);

  let moveSpeedMult = 1 + s.mobilityControl * 0.02;
  let dashSpeedMult = 1 + s.mobilityControl * 0.04;
  let dashHeatMult = Math.max(0.5, 1 - s.mobilityControl * 0.07);

  let coolingMult = 1 + s.thermalManagement * 0.09;
  const overheatLimit = Math.min(99, 95 + s.thermalManagement * 0.8);
  const overheatRecoveryMult = 1 + s.thermalManagement * 0.12;

  let incomingDamageMult = Math.max(0.62, 1 - s.armorHandling * 0.045);
  let defenseFlatBonus = s.armorHandling * 4;

  let skillCooldownMult = Math.max(0.58, 1 - s.tacticalLink * 0.06);
  const ordnanceCooldownMult = Math.max(0.75, 1 - s.tacticalLink * 0.04);

  let radarBonus = 0;
  let xpGainMult = 1.0;

  // Apply Pilot Trait / Specialization
  switch (profile.trait) {
    case 'balanced':
      rangedDamageMult *= 1.03;
      meleeDamageMult *= 1.03;
      coolingMult *= 1.05;
      xpGainMult = 1.05;
      break;
    case 'assault':
      meleeDamageMult *= 1.15;
      meleeLungeMult *= 1.12;
      moveSpeedMult *= 1.06;
      dashSpeedMult *= 1.06;
      rangedSpreadMult *= 1.08;
      break;
    case 'sniper':
      rangedDamageMult *= 1.12;
      rangedSpreadMult *= 0.78;
      radarBonus += 20;
      meleeDamageMult *= 0.92;
      break;
    case 'fortress':
      incomingDamageMult *= 0.88;
      defenseFlatBonus += 14;
      coolingMult *= 1.1;
      moveSpeedMult *= 0.95;
      break;
    case 'acrobat':
      dashSpeedMult *= 1.12;
      dashHeatMult *= 0.8;
      skillCooldownMult *= 0.88;
      incomingDamageMult *= 1.06;
      break;
  }

  return {
    rangedDamageMult,
    rangedSpreadMult: Math.max(0.45, rangedSpreadMult),
    rangedRecoilMult,
    meleeDamageMult,
    meleeLungeMult,
    meleeCooldownMult,
    moveSpeedMult,
    dashSpeedMult,
    dashHeatMult: Math.max(0.42, dashHeatMult),
    coolingMult,
    overheatLimit,
    overheatRecoveryMult,
    incomingDamageMult: Math.max(0.58, Math.min(1.15, incomingDamageMult)),
    defenseFlatBonus,
    skillCooldownMult: Math.max(0.52, skillCooldownMult),
    ordnanceCooldownMult,
    radarBonus,
    xpGainMult,
  };
}

export function awardMissionXp(
  profile: PilotProfile,
  params: {
    cleared: boolean;
    chapterNum: number;
    kills: number;
    eliteKills: number;
    aceKills: number;
    intelCount: number;
    targetsDestroyed: number;
    leadTorsoPct: number;
    xpScale?: number;
  }
): MissionXpBreakdown {
  const bonuses = computePilotBonuses(profile);
  const scale =
    typeof params.xpScale === 'number' && Number.isFinite(params.xpScale) && params.xpScale > 0
      ? params.xpScale
      : 1;
  const normalKills = Math.max(0, params.kills - params.eliteKills - params.aceKills);
  const rawCombatXp =
    normalKills * 28 +
    params.eliteKills * 65 +
    params.aceKills * 150 +
    params.targetsDestroyed * 40 +
    params.intelCount * 30;

  const baseClearXp = params.cleared ? Math.round((140 + params.chapterNum * 45) * scale) : 0;
  const combatXp = Math.round((params.cleared ? rawCombatXp : rawCombatXp * 0.45) * scale);
  let performanceXp = 0;
  if (params.cleared) {
    if (params.leadTorsoPct >= 60) performanceXp += 60;
    if (params.kills >= 6) performanceXp += 40;
  }
  performanceXp = Math.round(performanceXp * scale);

  const subtotal = baseClearXp + combatXp + performanceXp;
  const traitBonusXp = Math.max(0, Math.round(subtotal * (bonuses.xpGainMult - 1)));
  const minFloor = Math.max(1, Math.round((params.cleared ? 120 : 25) * scale));
  const totalXp = Math.max(minFloor, subtotal + traitBonusXp);

  const prevLevel = profile.level;
  profile.totalXp += totalXp;
  profile.totalKills += params.kills;
  profile.eliteKills += params.eliteKills;
  profile.aceKills += params.aceKills;

  let levelsGained = 0;
  let spGained = 0;
  if (profile.level < PILOT_MAX_LEVEL) {
    profile.xp += totalXp;
    while (profile.level < PILOT_MAX_LEVEL) {
      const needed = getXpForNextLevel(profile.level);
      if (profile.xp >= needed) {
        profile.xp -= needed;
        profile.level += 1;
        profile.sp += PILOT_SP_PER_LEVEL;
        levelsGained += 1;
        spGained += PILOT_SP_PER_LEVEL;
      } else {
        break;
      }
    }
    if (profile.level >= PILOT_MAX_LEVEL) {
      profile.xp = 0;
    }
  }

  return {
    baseClearXp,
    combatXp,
    performanceXp,
    traitBonusXp,
    totalXp,
    prevLevel,
    newLevel: profile.level,
    levelsGained,
    spGained,
  };
}

/**
 * Distributes SP across a prioritized list of pilot skills respecting the exact
 * same per-skill cap (PILOT_SKILL_MAX_LEVEL) and level SP budget as the player.
 */
function allocateSkillsByPriority(
  level: number,
  spBudget: number,
  priorityOrder: PilotSkillId[],
  trait: PilotTraitId
): PilotProfile {
  const clampedLevel = Math.max(1, Math.min(PILOT_MAX_LEVEL, Math.floor(level)));
  const maxSp = getTotalEarnedSp(clampedLevel);
  let remaining = Math.max(0, Math.min(maxSp, Math.floor(spBudget)));

  const skills: PilotSkillLevels = {
    fireControl: 0,
    meleeMastery: 0,
    mobilityControl: 0,
    thermalManagement: 0,
    armorHandling: 0,
    tacticalLink: 0,
  };

  // Weighted round-robin so primary skills climb ahead of secondary skills naturally
  const weights = [3, 2, 2, 1, 1, 1];
  let guard = 0;
  while (remaining > 0 && guard < 60) {
    guard++;
    let spentThisPass = false;
    for (let i = 0; i < priorityOrder.length && remaining > 0; i++) {
      const skillId = priorityOrder[i];
      const step = Math.min(weights[i] ?? 1, remaining, PILOT_SKILL_MAX_LEVEL - skills[skillId]);
      if (step > 0) {
        skills[skillId] += step;
        remaining -= step;
        spentThisPass = true;
      }
    }
    if (!spentThisPass) break;
  }

  return {
    level: clampedLevel,
    xp: 0,
    totalXp: 0,
    sp: maxSp - getSpentSkillPoints(skills),
    skills,
    trait,
    totalKills: 0,
    eliteKills: 0,
    aceKills: 0,
  };
}

export interface WingmanPilotBuildSpec {
  trait: PilotTraitId;
  priority: PilotSkillId[];
}

const WINGMAN_PILOT_SPECS: Record<string, WingmanPilotBuildSpec> = {
  iron_mole: {
    trait: 'fortress',
    priority: ['armorHandling', 'fireControl', 'thermalManagement', 'tacticalLink', 'mobilityControl', 'meleeMastery'],
  },
  swift_falcon: {
    trait: 'acrobat',
    priority: ['mobilityControl', 'thermalManagement', 'fireControl', 'tacticalLink', 'meleeMastery', 'armorHandling'],
  },
  long_kestrel: {
    trait: 'sniper',
    priority: ['fireControl', 'thermalManagement', 'tacticalLink', 'armorHandling', 'mobilityControl', 'meleeMastery'],
  },
  hailstorm_v: {
    trait: 'balanced',
    priority: ['fireControl', 'thermalManagement', 'tacticalLink', 'armorHandling', 'mobilityControl', 'meleeMastery'],
  },
  breaker_bull: {
    trait: 'assault',
    priority: ['meleeMastery', 'mobilityControl', 'armorHandling', 'thermalManagement', 'tacticalLink', 'fireControl'],
  },
};

/**
 * Builds the allied Wingman's (Sara / Unit 02) PilotProfile synchronized with the
 * player's progression level, allocating SP into skills & traits tailored to her
 * selected unit role/preset.
 */
export function buildWingmanPilotProfile(
  playerProfile: PilotProfile,
  presetId: string
): PilotProfile {
  const spec = WINGMAN_PILOT_SPECS[presetId] ?? WINGMAN_PILOT_SPECS.iron_mole;
  const level = Math.max(1, Math.min(PILOT_MAX_LEVEL, playerProfile.level));
  // Spend SP matching the player's earned SP (with a small floor so Lv.1 Sara matches starting 2 SP)
  const spBudget = getTotalEarnedSp(level);
  return allocateSkillsByPriority(level, spBudget, spec.priority, spec.trait);
}

export interface EnemyPilotBuildParams {
  tier: 'grunt' | 'specialist' | 'elite' | 'ace';
  role: 'trooper' | 'recon' | 'sniper' | 'artillery' | 'bruiser' | 'heavy' | 'tank';
  variantId?: string;
  chapterNum?: number;
  levelOverride?: number;
}

const ROLE_SKILL_SPECS: Record<
  EnemyPilotBuildParams['role'],
  { trait: PilotTraitId; priority: PilotSkillId[] }
> = {
  trooper: {
    trait: 'balanced',
    priority: ['fireControl', 'armorHandling', 'mobilityControl', 'thermalManagement', 'tacticalLink', 'meleeMastery'],
  },
  recon: {
    trait: 'acrobat',
    priority: ['mobilityControl', 'thermalManagement', 'fireControl', 'tacticalLink', 'meleeMastery', 'armorHandling'],
  },
  sniper: {
    trait: 'sniper',
    priority: ['fireControl', 'thermalManagement', 'tacticalLink', 'mobilityControl', 'armorHandling', 'meleeMastery'],
  },
  artillery: {
    trait: 'balanced',
    priority: ['fireControl', 'tacticalLink', 'thermalManagement', 'armorHandling', 'mobilityControl', 'meleeMastery'],
  },
  bruiser: {
    trait: 'assault',
    priority: ['meleeMastery', 'mobilityControl', 'armorHandling', 'thermalManagement', 'fireControl', 'tacticalLink'],
  },
  heavy: {
    trait: 'fortress',
    priority: ['armorHandling', 'fireControl', 'thermalManagement', 'tacticalLink', 'meleeMastery', 'mobilityControl'],
  },
  tank: {
    trait: 'balanced',
    priority: ['fireControl', 'armorHandling', 'tacticalLink', 'thermalManagement', 'mobilityControl', 'meleeMastery'],
  },
};

const NAMED_VARIANT_PILOT_OVERRIDES: Record<
  string,
  { level: number; spBudget: number; trait: PilotTraitId; priority: PilotSkillId[] }
> = {
  // Grunts
  corp_guard: {
    level: 1,
    spBudget: 0,
    trait: 'balanced',
    priority: ['fireControl', 'armorHandling', 'mobilityControl', 'thermalManagement', 'tacticalLink', 'meleeMastery'],
  },
  // Elites (mid-level trained pilots)
  audit_striker: {
    level: 7,
    spBudget: 11,
    trait: 'acrobat',
    priority: ['mobilityControl', 'fireControl', 'thermalManagement', 'tacticalLink', 'meleeMastery', 'armorHandling'],
  },
  ndc_bastion: {
    level: 8,
    spBudget: 12,
    trait: 'fortress',
    priority: ['armorHandling', 'fireControl', 'thermalManagement', 'tacticalLink', 'mobilityControl', 'meleeMastery'],
  },
  frost_sentinel: {
    level: 8,
    spBudget: 13,
    trait: 'sniper',
    priority: ['fireControl', 'thermalManagement', 'tacticalLink', 'armorHandling', 'mobilityControl', 'meleeMastery'],
  },
  aegis_core: {
    level: 9,
    spBudget: 14,
    trait: 'fortress',
    priority: ['armorHandling', 'thermalManagement', 'fireControl', 'tacticalLink', 'meleeMastery', 'mobilityControl'],
  },
  purge_elite: {
    level: 10,
    spBudget: 16,
    trait: 'assault',
    priority: ['meleeMastery', 'mobilityControl', 'fireControl', 'armorHandling', 'thermalManagement', 'tacticalLink'],
  },
  // Named Aces (high-level specialized veteran pilots)
  ace_scout: {
    level: 11,
    spBudget: 18,
    trait: 'acrobat',
    priority: ['mobilityControl', 'fireControl', 'thermalManagement', 'tacticalLink', 'armorHandling', 'meleeMastery'],
  },
  ace_phantom: {
    level: 12,
    spBudget: 20,
    trait: 'sniper',
    priority: ['fireControl', 'thermalManagement', 'tacticalLink', 'mobilityControl', 'armorHandling', 'meleeMastery'],
  },
  ace_warden: {
    level: 13,
    spBudget: 22,
    trait: 'fortress',
    priority: ['armorHandling', 'fireControl', 'thermalManagement', 'tacticalLink', 'meleeMastery', 'mobilityControl'],
  },
  ace_wolf: {
    level: 14,
    spBudget: 24,
    trait: 'assault',
    priority: ['meleeMastery', 'mobilityControl', 'thermalManagement', 'fireControl', 'armorHandling', 'tacticalLink'],
  },
  ace_kurogane: {
    level: 15,
    spBudget: 26,
    trait: 'assault',
    priority: ['fireControl', 'meleeMastery', 'mobilityControl', 'armorHandling', 'thermalManagement', 'tacticalLink'],
  },
  ace_kurogane_final: {
    level: 16,
    spBudget: 28,
    trait: 'acrobat',
    priority: ['fireControl', 'meleeMastery', 'mobilityControl', 'thermalManagement', 'armorHandling', 'tacticalLink'],
  },
};

/**
 * Builds an EnemyUnit's PilotProfile using the exact same level, SP, skill, and trait
 * system as the player:
 * - Grunt (雑魚敵): Lv.1-2, 0-1 SP (rookie / unallocated)
 * - Specialist (特化型): Lv.3-5, role-aligned skills
 * - Elite (精鋭機): Lv.7-10, mid-level trained pilot
 * - Ace (エース機): Lv.11-16, high-level specialized ace pilot
 */
export function buildEnemyPilotProfile(params: EnemyPilotBuildParams): PilotProfile {
  const ch = Math.max(1, Math.min(6, params.chapterNum ?? 1));
  const roleSpec = ROLE_SKILL_SPECS[params.role] ?? ROLE_SKILL_SPECS.trooper;
  if (typeof params.levelOverride === 'number' && Number.isFinite(params.levelOverride)) {
    const lv = Math.max(1, Math.min(PILOT_MAX_LEVEL, Math.round(params.levelOverride)));
    const spBudget = lv <= 1 ? 0 : Math.max(1, Math.round((lv - 1) * 1.5));
    const trait: PilotTraitId = lv <= 2 ? 'balanced' : roleSpec.trait;
    return allocateSkillsByPriority(lv, spBudget, roleSpec.priority, trait);
  }
  if (params.variantId && NAMED_VARIANT_PILOT_OVERRIDES[params.variantId]) {
    const ov = NAMED_VARIANT_PILOT_OVERRIDES[params.variantId];
    return allocateSkillsByPriority(ov.level, ov.spBudget, ov.priority, ov.trait);
  }
  if (params.tier === 'grunt') {
    const lv = ch >= 4 ? 2 : 1;
    const spBudget = ch >= 4 ? 1 : 0; // Rookie: 0 SP in Ch1-3, 1 SP in Ch4-6
    return allocateSkillsByPriority(lv, spBudget, roleSpec.priority, 'balanced');
  }
  if (params.tier === 'specialist') {
    const lv = Math.min(5, 2 + Math.ceil(ch * 0.5));
    const spBudget = Math.min(6, 2 + Math.floor(ch * 0.7));
    return allocateSkillsByPriority(lv, spBudget, roleSpec.priority, roleSpec.trait);
  }
  if (params.tier === 'elite') {
    const lv = Math.min(10, 6 + Math.floor(ch * 0.7));
    const spBudget = Math.min(16, 10 + ch);
    return allocateSkillsByPriority(lv, spBudget, roleSpec.priority, roleSpec.trait);
  }
  // Generic ace fallback
  const lv = Math.min(16, 10 + ch);
  const spBudget = Math.min(28, 16 + ch * 2);
  return allocateSkillsByPriority(lv, spBudget, roleSpec.priority, roleSpec.trait);
}


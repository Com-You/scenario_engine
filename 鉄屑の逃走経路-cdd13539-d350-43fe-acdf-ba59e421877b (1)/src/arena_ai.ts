import {
  ComputedWalkerStats,
  computeWalkerStats,
  DamageType,
  EquippedLoadout,
  getPartById,
} from './parts.js';
import { PilotProfile } from './pilot.js';
import { ArmorParts, EnemyArchetypeRole } from './types.js';

/**
 * Shared Arena durability scale so both Player and Arena Opponent operate on
 * 100% symmetric part-based HP, defense, weapon damage, heat, reload, and limb math.
 * Standard 1.0x torsoArmorMult => 100 * ARENA_DURABILITY_SCALE effective torso HP.
 */
export const ARENA_DURABILITY_SCALE = 4.2;

export type ArenaPersonaId =
  | 'infighter'
  | 'aerial_ace'
  | 'outrange_sniper'
  | 'heavy_suppressor'
  | 'cunning_tactical';

export interface ArenaPersonaProfile {
  id: ArenaPersonaId;
  nameJa: string;
  shortTagJa: string;
  accentColor: string;
  descriptionJa: string;
  /** Ideal combat engagement range band (meters) */
  minRange: number;
  idealRange: number;
  maxRange: number;
  /** Heat % threshold at which AI prioritizes cooling / landing */
  heatCoolThreshold: number;
  /** Resume aggressive thruster/weapon usage once heat cools below this % */
  heatResumeThreshold: number;
  /** Relative propensity (0..1.5) for aerial hover / high-ground flight */
  flightBias: number;
  /** Relative propensity (0..1.5) for using cover during reload/cooling/damage */
  coverBias: number;
  /** Relative propensity (0..1.5) for reactive & offensive shot-dashes */
  shotDashBias: number;
  /** Relative propensity (0..1.5) for flanking/zig-zag movement */
  flankBias: number;
  /** Relative propensity (0..1.5) for tactical backpack deployment (smoke/drone/overboost) */
  packBias: number;
  /** Distance under which this persona tries to kite backward */
  kiteDist: number;
}

export const ARENA_AI_MELEE_TUNING = {
  /** Damage multiplier applied to Arena AI melee weapon hits (player melee untouched) */
  meleeDamageMult: 0.62,
  /** Damage multiplier applied to Arena AI bare-handed punch hits */
  punchDamageMult: 0.72,
  /** Additional cooldown multiplier on Arena AI melee swing interval */
  meleeCooldownMult: 1.65,
  /** Minimum per-hand melee cooldown (seconds) */
  minHandCooldown: 1.15,
  /** Global lockout between any R/L melee swings to prevent same-frame dual burst */
  globalCooldownLowRank: 1.45,
  globalCooldownHighRank: 1.05,
  /** Windup (telegraph) duration before impact (seconds) */
  windupLightLowRank: 0.52,
  windupLightHighRank: 0.42,
  windupHeavyLowRank: 0.62,
  windupHeavyHighRank: 0.50,
  /** Post-swing recovery (end-lag) duration where AI slows down and cannot dash */
  recoveryLight: 0.56,
  recoveryHeavy: 0.72,
  /** Speed multiplier during melee windup & recovery */
  windupSpeedMult: 0.30,
  recoverySpeedMult: 0.36,
  /** Approach speed moderation for melee-equipped / infighter Arena opponents */
  meleeApproachSpeedMult: 0.82,
  /** Shot-dash cooldown for melee/infighter vs other Arena AI (player is 0.72s) */
  meleeShotDashCooldown: 1.85,
  otherShotDashCooldown: 1.25,
  /** Shot-dash burst speed multiplier (player is 1.72) */
  meleeShotDashBurstMult: 1.32,
  otherShotDashBurstMult: 1.55,
};

export const ARENA_PERSONA_PROFILES: Record<ArenaPersonaId, ArenaPersonaProfile> = {
  infighter: {
    id: 'infighter',
    nameJa: '強襲インファイター',
    shortTagJa: '強襲近接',
    accentColor: '#ff5c5c',
    descriptionJa: '遮蔽とジグザグ機動で間合いを詰め、ショットダッシュで死角へ踏み込み近接・散弾を叩き込む。',
    minRange: 8,
    idealRange: 15,
    maxRange: 28,
    heatCoolThreshold: 68,
    heatResumeThreshold: 38,
    flightBias: 0.35,
    coverBias: 0.82,
    shotDashBias: 0.78,
    flankBias: 1.05,
    packBias: 0.80,
    kiteDist: 0,
  },
  aerial_ace: {
    id: 'aerial_ace',
    nameJa: '立体機動エース',
    shortTagJa: '立体機動',
    accentColor: '#52f0ff',
    descriptionJa: 'ジャンプとホバー飛行で高所と射角を制圧。熱量70%前後で計画的に着地冷却する空戦巧者。',
    minRange: 20,
    idealRange: 34,
    maxRange: 54,
    heatCoolThreshold: 68,
    heatResumeThreshold: 34,
    flightBias: 1.35,
    coverBias: 0.60,
    shotDashBias: 1.12,
    flankBias: 1.15,
    packBias: 0.90,
    kiteDist: 16,
  },
  outrange_sniper: {
    id: 'outrange_sniper',
    nameJa: '精密アウトレンジ',
    shortTagJa: '精密狙撃',
    accentColor: '#ffca4b',
    descriptionJa: '最適長距離を維持し、接近されればバックブーストで引き撃ち。高精度の偏差射撃で弱点を射抜く。',
    minRange: 44,
    idealRange: 64,
    maxRange: 92,
    heatCoolThreshold: 74,
    heatResumeThreshold: 40,
    flightBias: 0.72,
    coverBias: 0.95,
    shotDashBias: 1.05,
    flankBias: 0.68,
    packBias: 0.92,
    kiteDist: 38,
  },
  heavy_suppressor: {
    id: 'heavy_suppressor',
    nameJa: '重装制圧',
    shortTagJa: '重装制圧',
    accentColor: '#ff8a42',
    descriptionJa: '正面装甲と遮蔽を盾にミサイル・爆発弾幕で制圧。リロードや排熱中は堅実に遮蔽へ退避する。',
    minRange: 20,
    idealRange: 34,
    maxRange: 52,
    heatCoolThreshold: 75,
    heatResumeThreshold: 40,
    flightBias: 0.30,
    coverBias: 1.42,
    shotDashBias: 0.72,
    flankBias: 0.55,
    packBias: 1.05,
    kiteDist: 16,
  },
  cunning_tactical: {
    id: 'cunning_tactical',
    nameJa: '狡猾タクティカル',
    shortTagJa: '戦術攪乱',
    accentColor: '#c39cf7',
    descriptionJa: '被弾・冷却時に煙幕やドローンを的確に展開。遮蔽を伝いながら側面・背後から奇襲を仕掛ける。',
    minRange: 22,
    idealRange: 36,
    maxRange: 54,
    heatCoolThreshold: 72,
    heatResumeThreshold: 38,
    flightBias: 0.65,
    coverBias: 1.30,
    shotDashBias: 1.12,
    flankBias: 1.28,
    packBias: 1.50,
    kiteDist: 18,
  },
};

export interface ArenaRankSkill {
  /** Normalized progression 0.0 (Rank 100) -> 1.0 (Rank 1) */
  prog: number;
  /** Reaction delay (seconds) before executing reactive evasion/re-targeting */
  reactionDelay: number;
  /** Lead-aiming velocity prediction accuracy (0..1) */
  leadAccuracy: number;
  /** Additional aim error multiplier on weapon spread */
  aimErrorMult: number;
  /** Additive angular aim jitter (radians) so low-rank snipers/lasers don't have pinpoint aimbot */
  aimJitterRad: number;
  /** Heat/cooling discipline (0..1): adherence to cool thresholds & avoiding overheat */
  heatDiscipline: number;
  /** Cover-seeking discipline (0..1): taking cover during reload/cooling/heavy damage */
  coverDiscipline: number;
  /** Probability (0..1) of executing a reactive shot-dash against incoming projectiles/aim */
  shotDashEvasionRate: number;
  /** Probability/efficiency (0..1) of using backpack smoke/drone/overboost at optimal timing */
  packTacticalRate: number;
  /** Dual-hand weapon fire cadence efficiency (0..1) */
  dualFireEfficiency: number;
}

/**
 * Pure skill-based rank scaling (Rank 100 -> Rank 1) with NO unfair stat inflation.
 * Tuned via automated multi-persona Arena balance simulations.
 */
export const ARENA_RANK_SKILL_TUNING = {
  reactionDelayLow: 0.82,
  reactionDelayHigh: 0.18,
  leadAccLow: 0.06,
  leadAccHigh: 0.44,
  aimErrorLow: 2.85,
  aimErrorHigh: 1.55,
  aimJitterLow: 0.225,
  aimJitterHigh: 0.068,
  heatDiscLow: 0.22,
  heatDiscHigh: 0.94,
  coverDiscLow: 0.20,
  coverDiscHigh: 0.92,
  shotDashLow: 0.10,
  shotDashHigh: 0.72,
  packRateLow: 0.22,
  packRateHigh: 0.90,
  dualFireLow: 0.14,
  dualFireHigh: 0.84,
  /** Nonlinear curve exponent: >1 keeps low/mid fair while top ranks ramp cleanly */
  curveExp: 1.38,
};

export function computeArenaRankSkill(rank: number): ArenaRankSkill {
  const clamped = Math.max(1, Math.min(100, rank));
  const linearProg = (100 - clamped) / 99; // 0.0 at Rank 100 -> 1.0 at Rank 1
  const prog = Math.pow(linearProg, ARENA_RANK_SKILL_TUNING.curveExp);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const T = ARENA_RANK_SKILL_TUNING;
  return {
    prog: linearProg,
    reactionDelay: Number(lerp(T.reactionDelayLow, T.reactionDelayHigh, prog).toFixed(3)),
    leadAccuracy: Number(lerp(T.leadAccLow, T.leadAccHigh, prog).toFixed(3)),
    aimErrorMult: Number(lerp(T.aimErrorLow, T.aimErrorHigh, prog).toFixed(3)),
    aimJitterRad: Number(lerp(T.aimJitterLow, T.aimJitterHigh, prog).toFixed(4)),
    heatDiscipline: Number(lerp(T.heatDiscLow, T.heatDiscHigh, prog).toFixed(3)),
    coverDiscipline: Number(lerp(T.coverDiscLow, T.coverDiscHigh, prog).toFixed(3)),
    shotDashEvasionRate: Number(lerp(T.shotDashLow, T.shotDashHigh, prog).toFixed(3)),
    packTacticalRate: Number(lerp(T.packRateLow, T.packRateHigh, prog).toFixed(3)),
    dualFireEfficiency: Number(lerp(T.dualFireLow, T.dualFireHigh, prog).toFixed(3)),
  };
}

/**
 * Deterministically assigns one of the 5 Tactical AI Personas to an Arena pilot
 * based on their equipped parts (weapons, shoulder, backpack, legs, torso) and combat role.
 */
export function assignArenaPersona(seed: {
  role: EnemyArchetypeRole;
  loadout: EquippedLoadout;
  rank: number;
}): ArenaPersonaId {
  const wR = getPartById(seed.loadout.weaponR)?.weaponSpec;
  const wL = getPartById(seed.loadout.weaponL)?.weaponSpec;
  const shd = getPartById(seed.loadout.shoulder)?.shoulderSpec;
  const pack = getPartById(seed.loadout.pack)?.backpackSpec;
  const legs = getPartById(seed.loadout.legs);
  const torso = getPartById(seed.loadout.torso);

  const scores: Record<ArenaPersonaId, number> = {
    infighter: 0,
    aerial_ace: 0,
    outrange_sniper: 0,
    heavy_suppressor: 0,
    cunning_tactical: 0,
  };

  // Role baseline
  switch (seed.role) {
    case 'bruiser':
      scores.infighter += 4.2;
      break;
    case 'recon':
      scores.aerial_ace += 3.2;
      scores.infighter += 1.2;
      scores.cunning_tactical += 1.0;
      break;
    case 'sniper':
      scores.outrange_sniper += 4.2;
      scores.cunning_tactical += 0.8;
      break;
    case 'artillery':
      scores.heavy_suppressor += 4.0;
      break;
    case 'heavy':
    case 'tank':
      scores.heavy_suppressor += 3.8;
      break;
    case 'trooper':
      scores.cunning_tactical += 2.2;
      scores.aerial_ace += 1.2;
      scores.infighter += 1.0;
      break;
  }

  // Hand weapons analysis
  for (const ws of [wR, wL]) {
    if (!ws) continue;
    if (ws.isMelee) scores.infighter += 3.6;
    if (ws.visualKind === 'shotgun' || ws.visualKind === 'flame') scores.infighter += 2.4;
    if (ws.visualKind === 'smg') {
      scores.infighter += 1.0;
      scores.aerial_ace += 1.2;
      scores.cunning_tactical += 0.8;
    }
    if (ws.visualKind === 'sniper' || ws.visualKind === 'rail' || ws.visualKind === 'beam') {
      scores.outrange_sniper += 2.8;
    }
    if (ws.visualKind === 'laser' || ws.visualKind === 'pulse') {
      scores.aerial_ace += 1.4;
      scores.outrange_sniper += 1.0;
    }
    if (
      ws.visualKind === 'rocket' ||
      ws.visualKind === 'missile' ||
      ws.visualKind === 'grenade' ||
      ws.visualKind === 'heavy_cannon' ||
      ws.visualKind === 'gatling'
    ) {
      scores.heavy_suppressor += 2.2;
    }
  }

  // Shoulder weapon analysis
  if (shd) {
    if (shd.kind === 'missile' || shd.splashRadius >= 3.0) scores.heavy_suppressor += 1.8;
    if (shd.kind === 'rail') scores.outrange_sniper += 1.5;
    if (shd.kind === 'flare') scores.cunning_tactical += 1.8;
  }

  // Backpack analysis (key signature for Cunning Tactical & Aerial Ace!)
  if (pack) {
    if (pack.kind === 'smoke') scores.cunning_tactical += 3.4;
    if (pack.kind === 'drone') scores.cunning_tactical += 3.2;
    if (pack.kind === 'missile') scores.heavy_suppressor += 2.2;
    if (pack.kind === 'overboost') {
      if (seed.loadout.pack === 'pack_vtol_wing') {
        scores.aerial_ace += 4.2;
      } else {
        scores.infighter += 0.9;
        scores.aerial_ace += 0.9;
      }
    }
  }

  // Legs & torso analysis
  if (seed.loadout.legs === 'leg_strider_aero' || seed.loadout.legs === 'leg_reverse_joint') {
    scores.aerial_ace += 2.4;
  }
  if (legs?.modifiers?.locomotion === 'hover') {
    scores.aerial_ace += 1.6;
    scores.outrange_sniper += 0.8;
  }
  if (legs?.modifiers?.locomotion === 'tank' || seed.loadout.legs === 'leg_colossus_heavy') {
    scores.heavy_suppressor += 2.2;
    scores.aerial_ace -= 2.5;
  }
  if (torso?.id === 'torso_stealth') {
    scores.cunning_tactical += 2.0;
    scores.outrange_sniper += 1.2;
  }
  if (torso?.id === 'torso_striker_lite' || torso?.id === 'torso_turbine') {
    scores.aerial_ace += 1.6;
  }
  if (torso?.id === 'torso_juggernaut' || torso?.id === 'torso_heavy') {
    scores.heavy_suppressor += 1.8;
  }

  // Pick highest scoring persona (deterministic tie-break)
  const order: ArenaPersonaId[] = [
    'infighter',
    'aerial_ace',
    'outrange_sniper',
    'heavy_suppressor',
    'cunning_tactical',
  ];
  let best: ArenaPersonaId = order[0];
  let bestScore = scores[best];
  for (let i = 1; i < order.length; i++) {
    const pid = order[i];
    if (scores[pid] > bestScore) {
      best = pid;
      bestScore = scores[pid];
    }
  }
  return best;
}

export interface ArenaHandRuntime {
  ammo: number;
  maxAmmo: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadTimer: number;
  fireCooldown: number;
  thrown: boolean;
}

export interface ArenaParityState {
  personaId: ArenaPersonaId;
  persona: ArenaPersonaProfile;
  rank: number;
  skill: ArenaRankSkill;
  stats: ComputedWalkerStats;
  armor: ArmorParts; // 0..100 per limb, identical to player WalkerUnit.armor
  heat: number; // 0..100
  overheated: boolean;
  handR: ArenaHandRuntime;
  handL: ArenaHandRuntime;
  shoulderCharges: number;
  shoulderCooldown: number;
  packCharges: number;
  packCooldown: number;
  shotDashTimer: number;
  shotDashCooldown: number;
  shotDashDirX: number;
  shotDashDirZ: number;
  shotDashSpeed: number;
  zigZagSign: number;
  zigZagTimer: number;
  coverTargetX: number | null;
  coverTargetZ: number | null;
  coverHoldTimer: number;
  coolingLanding: boolean;
  /** Telegraphed melee windup state so player can read & evade before impact */
  meleeWindupTimer: number;
  meleeWindupDuration: number;
  meleeWindupIsLeft: boolean;
  meleeWindupIsBarePunch: boolean;
  meleeWindupDirX: number;
  meleeWindupDirZ: number;
  meleeWindupFxTimer: number;
  /** Post-melee recovery / end-lag timer (slow movement, no dash/swing) */
  meleeRecoveryTimer: number;
  /** Shared R/L melee lockout timer preventing simultaneous dual hits & rapid chaining */
  meleeGlobalCooldown: number;
  /** Telemetry counters for automated balance evaluation */
  overheatCount: number;
  limbBreaks: {
    head: boolean;
    arms: boolean;
    legs: boolean;
  };
}

export function createArenaParityState(
  loadout: EquippedLoadout,
  pilotProfile: PilotProfile | null | undefined,
  personaId: ArenaPersonaId,
  rank: number
): ArenaParityState {
  const stats = computeWalkerStats(loadout, pilotProfile);
  const persona = ARENA_PERSONA_PROFILES[personaId];
  const skill = computeArenaRankSkill(rank);

  const makeHand = (spec: ComputedWalkerStats['weaponRSpec']): ArenaHandRuntime => ({
    ammo: spec.magSize,
    maxAmmo: spec.magSize,
    reserveAmmo: Math.round(spec.reserveAmmo * stats.ammoCapMult),
    reloading: false,
    reloadTimer: 0,
    fireCooldown: 0.25 + (1 - skill.prog) * 0.25,
    thrown: false,
  });

  return {
    personaId,
    persona,
    rank,
    skill,
    stats,
    armor: { head: 100, arms: 100, torso: 100, legs: 100 },
    heat: 0,
    overheated: false,
    handR: makeHand(stats.weaponRSpec),
    handL: makeHand(stats.weaponLSpec),
    shoulderCharges: stats.shoulderSpec.maxCharges,
    shoulderCooldown: 1.4,
    packCharges: stats.backpackSpec.maxCharges,
    packCooldown: 2.0,
    shotDashTimer: 0,
    shotDashCooldown: 0,
    shotDashDirX: 0,
    shotDashDirZ: 0,
    shotDashSpeed: 0,
    zigZagSign: rank % 2 === 0 ? 1 : -1,
    zigZagTimer: 1.2,
    coverTargetX: null,
    coverTargetZ: null,
    coverHoldTimer: 0,
    coolingLanding: false,
    meleeWindupTimer: 0,
    meleeWindupDuration: 0,
    meleeWindupIsLeft: false,
    meleeWindupIsBarePunch: false,
    meleeWindupDirX: 0,
    meleeWindupDirZ: -1,
    meleeWindupFxTimer: 0,
    meleeRecoveryTimer: 0,
    meleeGlobalCooldown: 0,
    overheatCount: 0,
    limbBreaks: { head: false, arms: false, legs: false },
  };
}

/**
 * Exact player-parity leg damage speed multiplier.
 * Ground walk/run slows down when legs < 60%; thruster dash & shot-dash are immune.
 */
export function getArenaLegSpeedMult(legsArmor: number, isThrusterBoosting: boolean): number {
  if (isThrusterBoosting) return 1.0;
  if (legsArmor >= 60) return 1.0;
  const legRatio = Math.max(0, Math.min(1, legsArmor / 60));
  return 0.46 + legRatio * 0.54;
}

/**
 * Exact player-parity head sensor damage penalty.
 * When head armor drops below 50%, lock-on range shrinks, lead-aim degrades, and spread widens.
 */
export function getArenaHeadPenalties(headArmor: number): {
  leadMult: number;
  spreadMult: number;
  rangeMult: number;
} {
  if (headArmor >= 50) {
    return { leadMult: 1.0, spreadMult: 1.0, rangeMult: 1.0 };
  }
  const ratio = Math.max(0, headArmor / 50); // 0..1
  return {
    leadMult: 0.35 + ratio * 0.65,
    spreadMult: 1.0 + (1 - ratio) * 0.75,
    rangeMult: 0.62 + ratio * 0.38,
  };
}

/**
 * Exact player-parity arm damage penalty (matches game.ts updateHandWeapon).
 */
export function getArenaArmPenalties(armsArmor: number): {
  fireIntervalMult: number;
  spreadMult: number;
} {
  if (armsArmor >= 45) {
    return { fireIntervalMult: 1.0, spreadMult: 1.0 };
  }
  return { fireIntervalMult: 1.55, spreadMult: 1.8 };
}

/**
 * Computes Arena effective max torso HP from part stats (identical scale for player and AI).
 */
export function getArenaMaxTorsoHp(stats: ComputedWalkerStats): number {
  return Math.max(180, Math.round(100 * ARENA_DURABILITY_SCALE * stats.torsoArmorMult));
}

/**
 * Applies incoming damage to an Arena unit's 4-part armor (0..100 scale) using the exact same
 * part-based defense, torsoArmorMult/limbArmorMult, and spatial hit-part rules as the player.
 */
export function applyArenaParityArmorDamage(
  armor: ArmorParts,
  stats: ComputedWalkerStats,
  rawDamage: number,
  damageType: DamageType,
  opts: {
    hitPart?: keyof ArmorParts;
    isSplash?: boolean;
    relY?: number;
    localX?: number;
  }
): {
  primaryPart: keyof ArmorParts;
  torsoLossPct: number;
  effectiveHpLoss: number;
} {
  const prevTorso = armor.torso;
  let primaryPart: keyof ArmorParts = opts.hitPart ?? 'torso';

  const torsoScale = ARENA_DURABILITY_SCALE * stats.torsoArmorMult;
  const headScale = ARENA_DURABILITY_SCALE * stats.headArmorMult;
  const armScale = ARENA_DURABILITY_SCALE * stats.armArmorMult;
  const legScale = ARENA_DURABILITY_SCALE * stats.legArmorMult;

  if (opts.isSplash) {
    primaryPart = 'torso';
    const totalDef = stats.totalDef[damageType] ?? 100;
    const mitigated = rawDamage * (100 / totalDef);
    armor.torso = Math.max(0, armor.torso - (mitigated * 0.65) / torsoScale);
    armor.legs = Math.max(0, armor.legs - (mitigated * 0.40) / legScale);
    armor.arms = Math.max(0, armor.arms - (mitigated * 0.35) / armScale);
    armor.head = Math.max(0, armor.head - (mitigated * 0.25) / headScale);
  } else {
    if (!opts.hitPart && opts.relY !== undefined) {
      if (opts.relY >= 5.2) {
        primaryPart = 'head';
      } else if (opts.relY <= 2.55) {
        primaryPart = 'legs';
      } else if (opts.localX !== undefined && Math.abs(opts.localX) > 1.18) {
        primaryPart = 'arms';
      } else {
        primaryPart = 'torso';
      }
    }

    if (primaryPart === 'head') {
      const def = stats.headDef[damageType] ?? 100;
      armor.head = Math.max(0, armor.head - (rawDamage * 1.1 * (100 / def)) / headScale);
    } else if (primaryPart === 'legs') {
      const def = stats.legDef[damageType] ?? 100;
      armor.legs = Math.max(0, armor.legs - (rawDamage * 1.1 * (100 / def)) / legScale);
    } else if (primaryPart === 'arms') {
      const def = stats.armDef[damageType] ?? 100;
      armor.arms = Math.max(0, armor.arms - (rawDamage * 1.05 * (100 / def)) / armScale);
    } else {
      const def = stats.torsoDef[damageType] ?? 100;
      armor.torso = Math.max(0, armor.torso - (rawDamage * (100 / def)) / torsoScale);
    }
    // Same 18% structural transfer to torso as player walker
    const totalDef = stats.totalDef[damageType] ?? 100;
    armor.torso = Math.max(0, armor.torso - (rawDamage * 0.18 * (100 / totalDef)) / torsoScale);
  }

  const torsoLossPct = Math.max(0, prevTorso - armor.torso);
  const effectiveHpLoss = (torsoLossPct / 100) * getArenaMaxTorsoHp(stats);
  return { primaryPart, torsoLossPct, effectiveHpLoss };
}

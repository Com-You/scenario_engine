import { ArenaPersonaId } from './arena_ai.js';
import { EquippedLoadout } from './parts.js';
import { PilotProfile, PilotTraitId } from './pilot.js';

export type TestPlayerPersonaId =
  | 'assault_melee'
  | 'balanced_mid'
  | 'kiting_sniper'
  | 'heavy_firepower';

export type LoadoutTier = 'starter' | 'mid' | 'high';

export interface TestPlayerPersona {
  id: TestPlayerPersonaId;
  nameJa: string;
  descriptionJa: string;
  /** Closest matching tactical AI behavior archetype for autonomous Arena piloting */
  behaviorPersona: ArenaPersonaId;
  /** Human-like player skill baseline (0..1) */
  reactionDelay: number;
  leadAccuracy: number;
  aimErrorMult: number;
  aimJitterRad: number;
  heatDiscipline: number;
  coverDiscipline: number;
  shotDashEvasionRate: number;
  packTacticalRate: number;
  dualFireEfficiency: number;
  trait: PilotTraitId;
  loadouts: Record<LoadoutTier, EquippedLoadout>;
}

export const TEST_PLAYER_PERSONAS: Record<TestPlayerPersonaId, TestPlayerPersona> = {
  assault_melee: {
    id: 'assault_melee',
    nameJa: '突撃近接型',
    descriptionJa: '高機動脚と散弾・ブレードで遮蔽を縫いながら接近し、ショットダッシュで死角から斬り込むプレイヤー。',
    behaviorPersona: 'infighter',
    reactionDelay: 0.18,
    leadAccuracy: 0.68,
    aimErrorMult: 1.05,
    aimJitterRad: 0.026,
    heatDiscipline: 0.72,
    coverDiscipline: 0.65,
    shotDashEvasionRate: 0.66,
    packTacticalRate: 0.75,
    dualFireEfficiency: 0.86,
    trait: 'assault',
    loadouts: {
      starter: {
        weaponR: 'wpn_shotgun',
        weaponL: 'wpn_smg',
        shoulder: 'shd_cannon',
        pack: 'pack_smoke',
        head: 'head_std',
        torso: 'torso_std',
        arms: 'arm_std',
        legs: 'leg_std',
      },
      mid: {
        weaponR: 'wpn_shotgun',
        weaponL: 'wpn_laser_blade',
        shoulder: 'shd_missile',
        pack: 'pack_thruster',
        head: 'head_visor_wide',
        torso: 'torso_gladiator',
        arms: 'arm_servo_striker',
        legs: 'leg_boost_biped',
      },
      high: {
        weaponR: 'wpn_kinetic_lance',
        weaponL: 'wpn_dual_smg_heavy',
        shoulder: 'shd_swarm_hive',
        pack: 'pack_omega_booster',
        head: 'head_valkyrie_crest',
        torso: 'torso_gladiator',
        arms: 'arm_servo_striker',
        legs: 'leg_strider_aero',
      },
    },
  },
  balanced_mid: {
    id: 'balanced_mid',
    nameJa: 'バランス中距離型',
    descriptionJa: '機関砲・パルス火器と煙幕/ドローンで中距離戦を堅実に戦う標準プレイヤー。',
    behaviorPersona: 'cunning_tactical',
    reactionDelay: 0.20,
    leadAccuracy: 0.72,
    aimErrorMult: 0.96,
    aimJitterRad: 0.024,
    heatDiscipline: 0.78,
    coverDiscipline: 0.76,
    shotDashEvasionRate: 0.60,
    packTacticalRate: 0.78,
    dualFireEfficiency: 0.88,
    trait: 'balanced',
    loadouts: {
      starter: {
        weaponR: 'wpn_autocannon',
        weaponL: 'wpn_smg',
        shoulder: 'shd_cannon',
        pack: 'pack_smoke',
        head: 'head_std',
        torso: 'torso_std',
        arms: 'arm_std',
        legs: 'leg_std',
      },
      mid: {
        weaponR: 'wpn_autocannon',
        weaponL: 'wpn_pulse_rifle',
        shoulder: 'shd_gatling_pod',
        pack: 'pack_smoke',
        head: 'head_valkyrie_crest',
        torso: 'torso_gladiator',
        arms: 'arm_stabilizer',
        legs: 'leg_boost_biped',
      },
      high: {
        weaponR: 'wpn_rotary_autocannon',
        weaponL: 'wpn_scatter_laser',
        shoulder: 'shd_emp_cannon',
        pack: 'pack_assault_drone',
        head: 'head_valkyrie_crest',
        torso: 'torso_gladiator',
        arms: 'arm_shield_gauntlet',
        legs: 'leg_hover_skimmer',
      },
    },
  },
  kiting_sniper: {
    id: 'kiting_sniper',
    nameJa: '引き撃ち狙撃型',
    descriptionJa: '長距離レール・レーザーとホバー機動で距離を保ち、接近されたらバックブーストで引き撃ちするプレイヤー。',
    behaviorPersona: 'outrange_sniper',
    reactionDelay: 0.17,
    leadAccuracy: 0.80,
    aimErrorMult: 0.90,
    aimJitterRad: 0.020,
    heatDiscipline: 0.80,
    coverDiscipline: 0.74,
    shotDashEvasionRate: 0.64,
    packTacticalRate: 0.72,
    dualFireEfficiency: 0.84,
    trait: 'sniper',
    loadouts: {
      starter: {
        weaponR: 'wpn_sniper',
        weaponL: 'wpn_autocannon',
        shoulder: 'shd_cannon',
        pack: 'pack_smoke',
        head: 'head_recon',
        torso: 'torso_std',
        arms: 'arm_std',
        legs: 'leg_std',
      },
      mid: {
        weaponR: 'wpn_sniper',
        weaponL: 'wpn_laser',
        shoulder: 'shd_rail',
        pack: 'pack_reactive_core',
        head: 'head_targeter',
        torso: 'torso_striker_lite',
        arms: 'arm_precision_rig',
        legs: 'leg_hover',
      },
      high: {
        weaponR: 'wpn_heavy_railgun',
        weaponL: 'wpn_laser',
        shoulder: 'shd_emp_cannon',
        pack: 'pack_vtol_wing',
        head: 'head_radar_crown',
        torso: 'torso_striker_lite',
        arms: 'arm_precision_rig',
        legs: 'leg_hover_skimmer',
      },
    },
  },
  heavy_firepower: {
    id: 'heavy_firepower',
    nameJa: '重装火力型',
    descriptionJa: '重装甲フレームと重機関砲・榴弾・ミサイルで正面から押し潰し、リロード中は遮蔽を取るプレイヤー。',
    behaviorPersona: 'heavy_suppressor',
    reactionDelay: 0.24,
    leadAccuracy: 0.68,
    aimErrorMult: 1.02,
    aimJitterRad: 0.026,
    heatDiscipline: 0.74,
    coverDiscipline: 0.82,
    shotDashEvasionRate: 0.48,
    packTacticalRate: 0.76,
    dualFireEfficiency: 0.90,
    trait: 'fortress',
    loadouts: {
      starter: {
        weaponR: 'wpn_autocannon',
        weaponL: 'wpn_heavy_mg',
        shoulder: 'shd_cannon',
        pack: 'pack_smoke',
        head: 'head_armored',
        torso: 'torso_heavy',
        arms: 'arm_std',
        legs: 'leg_heavy',
      },
      mid: {
        weaponR: 'wpn_rotary_autocannon',
        weaponL: 'wpn_rocket',
        shoulder: 'shd_missile',
        pack: 'pack_reactive_core',
        head: 'head_cyclops_heavy',
        torso: 'torso_juggernaut',
        arms: 'arm_shield_gauntlet',
        legs: 'leg_colossus_heavy',
      },
      high: {
        weaponR: 'wpn_siege_howitzer',
        weaponL: 'wpn_rotary_autocannon',
        shoulder: 'shd_swarm_hive',
        pack: 'pack_reactive_core',
        head: 'head_cyclops_heavy',
        torso: 'torso_juggernaut',
        arms: 'arm_shield_gauntlet',
        legs: 'leg_colossus_heavy',
      },
    },
  },
};

export const TEST_PLAYER_PERSONA_LIST: TestPlayerPersona[] = [
  TEST_PLAYER_PERSONAS.assault_melee,
  TEST_PLAYER_PERSONAS.balanced_mid,
  TEST_PLAYER_PERSONAS.kiting_sniper,
  TEST_PLAYER_PERSONAS.heavy_firepower,
];

/**
 * Builds a realistic player PilotProfile for a given Arena progression tier.
 */
export function buildTestPlayerPilotProfile(persona: TestPlayerPersona, tier: LoadoutTier): PilotProfile {
  const level = tier === 'starter' ? 3 : tier === 'mid' ? 11 : 19;
  const baseSkill = tier === 'starter' ? 1 : tier === 'mid' ? 3 : 5;
  const focus = (bonus: boolean) => Math.min(5, bonus ? baseSkill + 1 : Math.max(0, baseSkill - 1));
  return {
    level,
    xp: 0,
    totalXp: 0,
    sp: 0,
    trait: persona.trait,
    skills: {
      fireControl: focus(persona.id === 'kiting_sniper' || persona.id === 'balanced_mid' || persona.id === 'heavy_firepower'),
      meleeMastery: focus(persona.id === 'assault_melee'),
      mobilityControl: focus(persona.id === 'assault_melee' || persona.id === 'kiting_sniper'),
      thermalManagement: focus(persona.id === 'balanced_mid' || persona.id === 'kiting_sniper'),
      armorHandling: focus(persona.id === 'heavy_firepower' || persona.id === 'balanced_mid'),
      tacticalLink: focus(persona.id === 'balanced_mid' || persona.id === 'heavy_firepower'),
    },
    totalKills: 0,
    eliteKills: 0,
    aceKills: 0,
  };
}

/**
 * Returns the recommended loadout tier a player would realistically have when challenging a given Arena rank.
 */
export function getExpectedLoadoutTierForRank(rank: number): LoadoutTier {
  if (rank >= 70) return 'starter';
  if (rank >= 30) return 'mid';
  return 'high';
}

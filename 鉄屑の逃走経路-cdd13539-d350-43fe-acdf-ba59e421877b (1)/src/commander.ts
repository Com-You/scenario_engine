import * as THREE from 'three';
import {
  ARENA_PILOT_ROSTER,
  ArenaPilotSpec,
  ensureArenaPilotsRegistered,
  getArenaPilotById,
  getArenaPilotByRank,
} from './arena_pilots.js';
import {
  ARENA_PERSONA_PROFILES,
  ArenaPersonaProfile,
  ArenaRankSkill,
  computeArenaRankSkill,
} from './arena_ai.js';
import { AudioEngine } from './audio.js';
import {
  AABB,
  buildMapWorld,
  resolveCircleAABB,
  segmentHitsCollider,
  WorldData,
} from './world.js';
import {
  computeWalkerStats,
  ComputedWalkerStats,
  DamageType,
  DEFAULT_EQUIPPED,
  DefenseProfile,
  EquippedLoadout,
  getPartById,
  PART_SLOTS,
  slotMatchesCategory,
  WeaponSpec,
} from './parts.js';
import {
  animateWalkerRig,
  applyWalkerVisualCustomization,
  createRigFromTemplate,
  getModelForArchetype,
  loadAllModels,
  LoadedModels,
  triggerWalkerFlinch,
  triggerWalkerMeleeSwing,
  triggerWalkerRangedFire,
  triggerWalkerShoulderFire,
  WalkerRig,
} from './entities.js';
import { getMapScenario, MapId, WalkerArchetype } from './types.js';
import { VoiceEngine } from './voice.js';
import { PortraitId } from './portraits.js';
import {
  ALL_COMMANDER_AI_VOICE_IDS,
  CommanderAiRadioBank,
  CommanderAiRadioCategory,
} from './commander_ai_radio.js';

export type SquadRoleId = 'assault' | 'artillery' | 'recon' | 'heavy' | 'general';
export type SquadFormationType = 'tight' | 'spread';
export type SquadOrderType = 'move' | 'attack_squad' | 'defend_base' | 'assault_tower' | 'hold';
export type CommanderMapId = 'ash_canyon' | 'red_bastion' | 'frost_ridge';
export type CommanderBattlePhase = 'planning' | 'combat' | 'finished';
export type CommanderSkillId = 'overdrive' | 'smoke' | 'resupply' | 'focus_fire';

export interface CommanderSkillSpec {
  id: CommanderSkillId;
  keyLabel: string;
  keyCode: string;
  altKeyCode: string;
  nameJa: string;
  shortJa: string;
  cpCost: number;
  cooldownSec: number;
  durationSec: number;
  accentColor: string;
  descJa: string;
  radioJa: string;
}

export const COMMANDER_SKILLS: CommanderSkillSpec[] = [
  {
    id: 'overdrive',
    keyLabel: 'Z',
    keyCode: 'KeyZ',
    altKeyCode: 'F1',
    nameJa: '一斉突撃（オーバードライブ）',
    shortJa: '一斉突撃',
    cpCost: 25,
    cooldownSec: 22,
    durationSec: 9,
    accentColor: '#ff8a3d',
    descJa: '選択部隊の移動速度+45%・連射+50%・火力+30%・スラスター連続ダッシュ解禁（9秒）',
    radioJa: '全機リミッター解除！オーバードライブ発動、一気に敵陣を食い破れ！',
  },
  {
    id: 'smoke',
    keyLabel: 'C',
    keyCode: 'KeyC',
    altKeyCode: 'F2',
    nameJa: '煙幕散布（スモーク展開）',
    shortJa: '煙幕散布',
    cpCost: 20,
    cooldownSec: 20,
    durationSec: 11,
    accentColor: '#7be8f5',
    descJa: '選択部隊の周囲に3D煙幕を展開。敵ロックオンを遮断し遠距離被ダメ-65%（11秒）',
    radioJa: '煙幕弾展開！敵の測距とロックオンを遮断、陣形を立て直せ！',
  },
  {
    id: 'resupply',
    keyLabel: 'R',
    keyCode: 'KeyR',
    altKeyCode: 'F3',
    nameJa: '緊急補給・応急修復',
    shortJa: '緊急補給',
    cpCost: 30,
    cooldownSec: 28,
    durationSec: 4,
    accentColor: '#78f08a',
    descJa: '選択部隊の生存機のHPを35%回復し、弾薬・過熱・スラスター燃料を即時完全回復',
    radioJa: '補給ポッド投下完了！各機、応急修復と弾薬装填・強制冷却を完了した！',
  },
  {
    id: 'focus_fire',
    keyLabel: 'H',
    keyCode: 'KeyH',
    altKeyCode: 'F4',
    nameJa: '集中砲火（精密射撃）',
    shortJa: '集中砲火',
    cpCost: 25,
    cooldownSec: 24,
    durationSec: 10,
    accentColor: '#ffd24c',
    descJa: '選択部隊の射程+28%・弾速+30%・拡散-65%・装甲貫通＆精密火力+35%（10秒）',
    radioJa: '火器管制リンク同期！全砲門、照準を一点に集中――撃ち抜け！',
  },
];

export function getCommanderSkillSpec(id: CommanderSkillId): CommanderSkillSpec {
  return COMMANDER_SKILLS.find((s) => s.id === id) ?? COMMANDER_SKILLS[0];
}

export interface SquadRoleSpec {
  id: SquadRoleId;
  nameJa: string;
  shortJa: string;
  accentColor: string;
  tintHex: number;
  archetype: WalkerArchetype;
  wingmanLoadout: EquippedLoadout;
  descJa: string;
  hp: number;
  speed: number;
  range: number;
  damage: number;
  fireRate: number;
  projSpeed: number;
  splashRadius: number;
  towerMult: number;
  scale: number;
  statBars: { atk: number; def: number; spd: number; rng: number };
}

export const SQUAD_ROLE_LIST: SquadRoleSpec[] = [
  {
    id: 'assault',
    nameJa: '強襲部隊',
    shortJa: '強襲',
    accentColor: '#ff7849',
    tintHex: 0x5c728a,
    archetype: 'bruiser',
    wingmanLoadout: {
      weaponR: 'wpn_autocannon',
      weaponL: 'wpn_laser_blade',
      shoulder: 'shd_missile',
      pack: 'pack_thruster',
      head: 'head_visor_wide',
      torso: 'torso_turbine',
      arms: 'arm_blade_duelist',
      legs: 'leg_boost_biped',
    },
    descJa: '高連射と機動力を両立した中近距離の主力突撃部隊。近接ブレードとミサイルで前線を突破。',
    hp: 360,
    speed: 19.5,
    range: 76,
    damage: 26,
    fireRate: 1.65,
    projSpeed: 120,
    splashRadius: 0,
    towerMult: 1.0,
    scale: 1.0,
    statBars: { atk: 78, def: 64, spd: 76, rng: 62 },
  },
  {
    id: 'artillery',
    nameJa: '砲撃支援',
    shortJa: '砲撃',
    accentColor: '#ffca4b',
    tintHex: 0x7a6b48,
    archetype: 'artillery',
    wingmanLoadout: {
      weaponR: 'wpn_rocket',
      weaponL: 'wpn_grenade',
      shoulder: 'shd_cannon',
      pack: 'pack_mortar_barrage',
      head: 'head_siege_dome',
      torso: 'torso_reactive',
      arms: 'arm_longbarrel',
      legs: 'leg_quad',
    },
    descJa: '長射程・範囲爆発砲撃で密集部隊と作戦基地を粉砕する後方火力支援部隊。',
    hp: 290,
    speed: 14.5,
    range: 128,
    damage: 62,
    fireRate: 0.65,
    projSpeed: 88,
    splashRadius: 12.5,
    towerMult: 1.38,
    scale: 1.06,
    statBars: { atk: 95, def: 46, spd: 45, rng: 98 },
  },
  {
    id: 'recon',
    nameJa: '偵察機動',
    shortJa: '偵察',
    accentColor: '#52f0ff',
    tintHex: 0x3f7b82,
    archetype: 'recon',
    wingmanLoadout: {
      weaponR: 'wpn_smg',
      weaponL: 'wpn_pulse_rifle',
      shoulder: 'shd_flare',
      pack: 'pack_thruster',
      head: 'head_recon',
      torso: 'torso_stealth',
      arms: 'arm_stabilizer',
      legs: 'leg_hover',
    },
    descJa: '最速のホバー機動と連続スラスターで側面・背面を突き、敵砲撃隊を奇襲する遊撃部隊。',
    hp: 270,
    speed: 25.5,
    range: 68,
    damage: 22,
    fireRate: 2.0,
    projSpeed: 132,
    splashRadius: 0,
    towerMult: 0.92,
    scale: 0.92,
    statBars: { atk: 68, def: 44, spd: 98, rng: 54 },
  },
  {
    id: 'heavy',
    nameJa: '重装突撃',
    shortJa: '重装',
    accentColor: '#9be885',
    tintHex: 0x4b5c4d,
    archetype: 'heavy',
    wingmanLoadout: {
      weaponR: 'wpn_heavy_mg',
      weaponL: 'wpn_pile_cannon',
      shoulder: 'shd_rail',
      pack: 'pack_shield_drone',
      head: 'head_armored',
      torso: 'torso_heavy',
      arms: 'arm_bastion',
      legs: 'leg_tank',
    },
    descJa: '分厚い重装甲とレールガンで弾幕を受け止め、作戦基地防衛や中央突破の盾となる重装部隊。',
    hp: 560,
    speed: 13.6,
    range: 82,
    damage: 42,
    fireRate: 1.1,
    projSpeed: 112,
    splashRadius: 4.5,
    towerMult: 1.22,
    scale: 1.16,
    statBars: { atk: 80, def: 98, spd: 40, rng: 56 },
  },
  {
    id: 'general',
    nameJa: '汎用戦術',
    shortJa: '汎用',
    accentColor: '#c4d0e0',
    tintHex: 0x5d6770,
    archetype: 'trooper',
    wingmanLoadout: {
      weaponR: 'wpn_autocannon',
      weaponL: 'wpn_laser',
      shoulder: 'shd_missile',
      pack: 'pack_smoke',
      head: 'head_std',
      torso: 'torso_std',
      arms: 'arm_std',
      legs: 'leg_std',
    },
    descJa: '実弾・レーザー両対応の万能戦術部隊。戦況に応じた柔軟な進軍・防衛・支援に対応。',
    hp: 390,
    speed: 17.8,
    range: 92,
    damage: 30,
    fireRate: 1.38,
    projSpeed: 122,
    splashRadius: 0,
    towerMult: 1.08,
    scale: 1.0,
    statBars: { atk: 74, def: 72, spd: 70, rng: 74 },
  },
];

export function getSquadRoleSpec(id: SquadRoleId): SquadRoleSpec {
  return SQUAD_ROLE_LIST.find((r) => r.id === id) ?? SQUAD_ROLE_LIST[0];
}

export interface CommanderMapConfig {
  id: CommanderMapId;
  worldMapId: MapId;
  nameJa: string;
  code: string;
  descJa: string;
}

export const COMMANDER_MAPS: CommanderMapConfig[] = [
  {
    id: 'ash_canyon',
    worldMapId: 'rustbelt',
    nameJa: '灰燼の工業渓谷（第09精錬所）',
    code: 'SECTOR-C1 // RUSTBELT FRONT',
    descJa: '3本の装甲幹線路と高炉・工場棟が交錯する標準3D戦場。側面奇襲と中央突破の駆け引きが熱い。',
  },
  {
    id: 'red_bastion',
    worldMapId: 'outpost',
    nameJa: '赤砂の要塞防衛線（レーダー基地）',
    code: 'SECTOR-C2 // RED-DUST CITADEL',
    descJa: '広大な赤砂盆地に双子要塞と防壁が並ぶ高火力3D戦場。砲撃支援と重装部隊の連携が鍵。',
  },
  {
    id: 'frost_ridge',
    worldMapId: 'frostbase',
    nameJa: '凍土の前線基地（極寒燃料廠）',
    code: 'SECTOR-C3 // FROSTBASE DEPOT',
    descJa: '燃料サイロが林立する極寒戦場。高機動偵察部隊による迂回奇襲と煙幕戦術が決まりやすい。',
  },
];

export function getCommanderMapConfig(id: CommanderMapId): CommanderMapConfig {
  return COMMANDER_MAPS.find((m) => m.id === id) ?? COMMANDER_MAPS[0];
}

export interface CommanderSquadConfig {
  slotIndex: number; // 0..9
  role: SquadRoleId;
  acePilotId: string;
}

export interface CommanderSave {
  schemaVersion: number;
  wins: number;
  losses: number;
  totalKills: number;
  selectedMap: CommanderMapId;
  squads: CommanderSquadConfig[];
  allyAiSpectator?: boolean;
  playerParticipates?: boolean;
  playerSquadIndex?: number;
  playerLoadout?: EquippedLoadout;
}

export interface AceSquadBuff {
  atkMult: number;
  hpMult: number;
  spdMult: number;
  rangeMult: number;
  summaryJa: string;
}

export function computeAceSquadBuff(pilot: ArenaPilotSpec): AceSquadBuff {
  const rankFactor = (101 - Math.max(1, Math.min(100, pilot.rank))) / 100;
  let atkMult = 1.06 + rankFactor * 0.18;
  let hpMult = 1.05 + rankFactor * 0.16;
  let spdMult = 1.02 + rankFactor * 0.08;
  let rangeMult = 1.0;

  switch (pilot.personaId) {
    case 'infighter':
      atkMult += 0.08;
      spdMult += 0.06;
      break;
    case 'aerial_ace':
      spdMult += 0.12;
      hpMult += 0.04;
      break;
    case 'outrange_sniper':
      atkMult += 0.06;
      rangeMult += 0.14;
      break;
    case 'heavy_suppressor':
      hpMult += 0.12;
      atkMult += 0.04;
      break;
    case 'cunning_tactical':
      atkMult += 0.05;
      hpMult += 0.06;
      spdMult += 0.05;
      rangeMult += 0.06;
      break;
  }

  const atkPct = Math.round((atkMult - 1) * 100);
  const hpPct = Math.round((hpMult - 1) * 100);
  const spdPct = Math.round((spdMult - 1) * 100);
  const rngPct = Math.round((rangeMult - 1) * 100);
  const parts = [`火力+${atkPct}%`, `耐久+${hpPct}%`, `機動+${spdPct}%`];
  if (rngPct > 0) parts.push(`射程+${rngPct}%`);

  return {
    atkMult,
    hpMult,
    spdMult,
    rangeMult,
    summaryJa: parts.join(' / '),
  };
}

const DEFAULT_ROLE_MIX: SquadRoleId[] = [
  'heavy',
  'heavy',
  'assault',
  'assault',
  'assault',
  'general',
  'general',
  'recon',
  'artillery',
  'artillery',
];

export function buildAutoPlayerSquads(randomize = false): CommanderSquadConfig[] {
  ensureArenaPilotsRegistered();
  const pool = [...ARENA_PILOT_ROSTER];
  if (randomize) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const roles: SquadRoleId[] = [...DEFAULT_ROLE_MIX];
    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = roles[i];
      roles[i] = roles[j];
      roles[j] = tmp;
    }
    return roles.map((role, idx) => ({
      slotIndex: idx,
      role,
      acePilotId: pool[idx].id,
    }));
  }

  const preferredByRole: Record<SquadRoleId, string[]> = {
    heavy: ['heavy', 'tank'],
    assault: ['bruiser', 'trooper'],
    general: ['trooper', 'recon'],
    recon: ['recon', 'sniper'],
    artillery: ['artillery', 'sniper'],
  };
  const used = new Set<string>();
  const squads: CommanderSquadConfig[] = [];
  for (let idx = 0; idx < 10; idx++) {
    const role = DEFAULT_ROLE_MIX[idx];
    const matchRoles = preferredByRole[role];
    const candidate =
      pool.find((p) => !used.has(p.id) && matchRoles.includes(p.role)) ??
      pool.find((p) => !used.has(p.id))!;
    used.add(candidate.id);
    squads.push({
      slotIndex: idx,
      role,
      acePilotId: candidate.id,
    });
  }
  return squads;
}

export function buildEnemyCommanderSquads(playerSquads: CommanderSquadConfig[]): CommanderSquadConfig[] {
  ensureArenaPilotsRegistered();
  const playerIds = new Set(playerSquads.map((s) => s.acePilotId));
  const available = ARENA_PILOT_ROSTER.filter((p) => !playerIds.has(p.id));

  const playerRanks = playerSquads.map((s) => getArenaPilotById(s.acePilotId)?.rank ?? 50);
  const avgRank = playerRanks.reduce((a, b) => a + b, 0) / Math.max(1, playerRanks.length);

  const targetRank = Math.min(90, Math.max(8, avgRank + 5));
  const sorted = [...available].sort((a, b) => {
    const da = Math.abs(a.rank - targetRank) + ((a.rank * 7) % 13) * 0.4;
    const db = Math.abs(b.rank - targetRank) + ((b.rank * 7) % 13) * 0.4;
    return da - db;
  });

  const enemyRoles: SquadRoleId[] = [
    'heavy',
    'heavy',
    'assault',
    'assault',
    'assault',
    'general',
    'general',
    'recon',
    'artillery',
    'artillery',
  ];

  const used = new Set<string>();
  const result: CommanderSquadConfig[] = [];
  for (let i = 0; i < 10; i++) {
    const pick = sorted.find((p) => !used.has(p.id)) ?? available[i];
    used.add(pick.id);
    result.push({
      slotIndex: i,
      role: enemyRoles[i],
      acePilotId: pick.id,
    });
  }
  return result;
}

const COMMANDER_SAVE_KEY = 'iron_scrap_commander_v1';
const memCommanderFallback = new Map<string, CommanderSave>();

export function createDefaultCommanderSave(): CommanderSave {
  return {
    schemaVersion: 1,
    wins: 0,
    losses: 0,
    totalKills: 0,
    selectedMap: 'ash_canyon',
    squads: buildAutoPlayerSquads(false),
    allyAiSpectator: false,
    playerParticipates: false,
    playerSquadIndex: 0,
    playerLoadout: { ...DEFAULT_EQUIPPED },
  };
}

function sanitizePlayerLoadout(raw: unknown): EquippedLoadout {
  const out: EquippedLoadout = { ...DEFAULT_EQUIPPED };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Partial<Record<string, unknown>>;
  for (const s of PART_SLOTS) {
    const id = r[s.slot];
    if (typeof id === 'string') {
      const def = getPartById(id);
      if (def && slotMatchesCategory(s.slot, def.category)) {
        out[s.slot] = id;
      }
    }
  }
  return out;
}

function sanitizeCommanderSave(raw: unknown): CommanderSave {
  const def = createDefaultCommanderSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<CommanderSave>;
  const validMaps: CommanderMapId[] = ['ash_canyon', 'red_bastion', 'frost_ridge'];
  const selectedMap: CommanderMapId =
    typeof r.selectedMap === 'string' && validMaps.includes(r.selectedMap as CommanderMapId)
      ? (r.selectedMap as CommanderMapId)
      : 'ash_canyon';

  let squads = def.squads;
  if (Array.isArray(r.squads) && r.squads.length === 10) {
    const used = new Set<string>();
    const validRoles: SquadRoleId[] = ['assault', 'artillery', 'recon', 'heavy', 'general'];
    const rebuilt: CommanderSquadConfig[] = [];
    for (let i = 0; i < 10; i++) {
      const s = r.squads[i];
      const role: SquadRoleId = s && validRoles.includes(s.role) ? s.role : DEFAULT_ROLE_MIX[i];
      let pilotId = s?.acePilotId ?? '';
      if (!getArenaPilotById(pilotId) || used.has(pilotId)) {
        const fallback = ARENA_PILOT_ROSTER.find((p) => !used.has(p.id)) ?? getArenaPilotByRank(i + 1)!;
        pilotId = fallback.id;
      }
      used.add(pilotId);
      rebuilt.push({ slotIndex: i, role, acePilotId: pilotId });
    }
    squads = rebuilt;
  }

  const playerSquadIndex =
    typeof r.playerSquadIndex === 'number' && Number.isFinite(r.playerSquadIndex)
      ? Math.max(0, Math.min(9, Math.floor(r.playerSquadIndex)))
      : 0;

  return {
    schemaVersion: 1,
    wins: Number.isFinite(r.wins) ? Math.max(0, Math.round(r.wins!)) : 0,
    losses: Number.isFinite(r.losses) ? Math.max(0, Math.round(r.losses!)) : 0,
    totalKills: Number.isFinite(r.totalKills) ? Math.max(0, Math.round(r.totalKills!)) : 0,
    selectedMap,
    squads,
    allyAiSpectator: Boolean(r.allyAiSpectator),
    playerParticipates: Boolean(r.playerParticipates),
    playerSquadIndex,
    playerLoadout: sanitizePlayerLoadout(r.playerLoadout),
  };
}

export async function loadCommanderSave(): Promise<CommanderSave> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<CommanderSave>(COMMANDER_SAVE_KEY),
        new Promise<null>((res) => setTimeout(() => res(null), 1200)),
      ]);
      if (val) return sanitizeCommanderSave(val);
    } catch {
      // fall through
    }
  } else {
    try {
      const raw = window.localStorage.getItem(COMMANDER_SAVE_KEY);
      if (raw) return sanitizeCommanderSave(JSON.parse(raw));
    } catch {
      const mem = memCommanderFallback.get(COMMANDER_SAVE_KEY);
      if (mem) return sanitizeCommanderSave(mem);
    }
  }
  return createDefaultCommanderSave();
}

export function persistCommanderSave(save: CommanderSave): void {
  memCommanderFallback.set(COMMANDER_SAVE_KEY, save);
  const storage = window.pillowfort?.storage;
  if (storage) {
    void storage.set(COMMANDER_SAVE_KEY, save).catch(() => {});
  } else {
    try {
      window.localStorage.setItem(COMMANDER_SAVE_KEY, JSON.stringify(save));
    } catch {
      // ignore
    }
  }
}

// ============================================================================
// REAL-TIME 50 vs 50 3D OVERHEAD RTS BATTLEFIELD ENGINE
// Shared 3D World (buildMapWorld), Real Articulated 3D Walkers (WalkerRig),
// Shared Weapons/Defense/Thruster/Melee Engine, Pre-Battle Planning,
// Multi-Waypoint Pathing, Drag-Box Selection, and 4 Tactical Skills
// ============================================================================

export type FactionId = 'player' | 'enemy';

export interface Waypoint {
  x: number;
  z: number;
}

export interface SmokeCloudZone {
  id: number;
  faction: FactionId;
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  group: THREE.Group;
}

export interface TacticalWalker {
  id: number;
  faction: FactionId;
  squadIndex: number; // 0..9
  memberIndex: number; // 0 = Ace Leader, 1..4 = Wingmen
  isAce: boolean;
  isPlayerControlled?: boolean;
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  aimYaw: number;
  hp: number;
  maxHp: number;
  // Shared combat stats from computeWalkerStats
  stats: ComputedWalkerStats;
  defense: DefenseProfile;
  primaryWeapon: WeaponSpec;
  secondaryWeapon: WeaponSpec;
  hasMeleeWeapon: boolean;
  ammo: number;
  magSize: number;
  reloadTimer: number;
  heat: number;
  overheated: boolean;
  fireCd: number;
  shoulderCd: number;
  meleeCd: number;
  // Thruster dash & emergency shot-dash evasion state
  fuel: number;
  maxFuel: number;
  dashCd: number;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
  shotDashTimer: number;
  shotDashDuration: number;
  shotDashCd: number;
  shotDashDirX: number;
  shotDashDirZ: number;
  shotDashSpeed: number;
  evadeReactTimer: number;
  // 3D Jump & Hover Flight state
  grounded: boolean;
  flying: boolean;
  flightTimer: number;
  flightCooldown: number;
  flightTargetAlt: number;
  maxAlt: number;
  coolingLanding: boolean;
  // Threat awareness, strafing & cover utilization
  incomingThreatTimer: number;
  incomingThreatX: number;
  incomingThreatZ: number;
  incomingThreatIsSplash: boolean;
  recentDamage: number;
  zigZagSign: number;
  zigZagTimer: number;
  coverTargetX: number | null;
  coverTargetZ: number | null;
  coverHoldTimer: number;
  coverSearchCd: number;
  // Arena Ace AI profile (populated for Aces; null for regular wingmen)
  persona: ArenaPersonaProfile | null;
  rankSkill: ArenaRankSkill | null;
  trailFxTimer: number;
  hitFlash: number;
  kills: number;
  damageDealt: number;
  role: SquadRoleSpec;
  aceBuff: AceSquadBuff;
  rig: WalkerRig | null;
}

export interface TacticalSquad {
  faction: FactionId;
  index: number; // 0..9
  label: string;
  role: SquadRoleSpec;
  acePilot: ArenaPilotSpec;
  aceBuff: AceSquadBuff;
  formation: SquadFormationType;
  order: SquadOrderType;
  targetX: number;
  targetZ: number;
  waypoints: Waypoint[];
  targetSquadIndex: number | null;
  walkers: TacticalWalker[];
  centroidX: number;
  centroidZ: number;
  aliveCount: number;
  aceAlive: boolean;
  hpRatio: number;
  kills: number;
  damageDealt: number;
  aiThinkTimer: number;
  // Active tactical skill buff timers (seconds remaining)
  overdriveTimer: number;
  focusFireTimer: number;
  repairGlowTimer: number;
  inSmoke: boolean;
}

interface PooledProjectile {
  active: boolean;
  faction: FactionId;
  ownerWalkerId: number;
  ownerSquadIdx: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  damageType: DamageType;
  armorPierce: number;
  splashRadius: number;
  towerMult: number;
  gravity: number;
  colorHex: number;
  scale: number;
  isLaser: boolean;
  isArtillery: boolean;
  homingTargetId: number; // -1 if none
}

interface PooledFx {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  color: THREE.Color;
}

interface PooledTrail {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  length: number;
  thickness: number;
  age: number;
  maxAge: number;
  color: THREE.Color;
}

export interface CommanderManeuverTelemetry {
  totalShotDashes: number;
  aceShotDashes: number;
  totalJumps: number;
  aceJumps: number;
  coverSeeks: number;
  airborneNow: number;
  dashingNow: number;
}

export interface CommanderHudSquadSummary {
  index: number;
  faction: FactionId;
  roleId: SquadRoleId;
  roleShort: string;
  roleColor: string;
  aceName: string;
  aceRank: number;
  aceTier: string;
  aceAlive: boolean;
  aliveCount: number;
  hpRatio: number;
  order: SquadOrderType;
  formation: SquadFormationType;
  selected: boolean;
  kills: number;
  waypointCount: number;
  overdriveActive: boolean;
  focusFireActive: boolean;
  repairGlowActive: boolean;
  inSmoke: boolean;
  reloadingCount: number;
  screenX: number;
  screenY: number;
  screenVisible: boolean;
}

export interface CommanderSkillStateSnapshot {
  id: CommanderSkillId;
  cooldownLeft: number;
  cooldownMax: number;
  cpCost: number;
  canCast: boolean;
}

export interface CommanderDragBoxState {
  active: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CommanderCameraMode = 'free' | 'follow' | 'overview';
export type CommanderViewMode = 'command' | 'action';

export interface CommanderAiOrderSnapshot {
  type: 'advance' | 'defend' | 'attack' | 'assault';
  labelJa: string;
  targetX: number;
  targetZ: number;
  distMeters: number;
  angerLevel: 0 | 1 | 2 | 3;
  disobeyCount: number;
  statusJa: string;
}

export interface CommanderBattleSnapshot {
  active: boolean;
  phase: CommanderBattlePhase;
  finished: boolean;
  victory: boolean | null;
  reasonJa: string;
  elapsedSec: number;
  speedMult: number;
  paused: boolean;
  allyAiControl: boolean;
  playerParticipates: boolean;
  playerSquadIndex: number;
  viewMode: CommanderViewMode;
  tacticalPause: boolean;
  playerAlive: boolean;
  playerHp: number;
  playerMaxHp: number;
  playerFuel: number;
  playerMaxFuel: number;
  playerHeat: number;
  playerOverheated: boolean;
  playerAmmoR: number;
  playerMagR: number;
  playerReloadingR: boolean;
  playerWeaponRName: string;
  playerWeaponLName: string;
  playerShoulderName: string;
  playerShoulderCd: number;
  playerPackName: string;
  playerPackActionLabel: string;
  playerPackCd: number;
  playerSkillName: string;
  playerSkillIcon: string;
  playerSkillColor: string;
  playerSkillCd: number;
  playerOverdriveActive: boolean;
  playerTargetLocked: boolean;
  playerTargetName: string;
  playerKills: number;
  aiOrder: CommanderAiOrderSnapshot | null;
  cameraMode: CommanderCameraMode;
  followSquadIndex: number | null;
  followSquadFaction: FactionId | null;
  followSquadLabel: string;
  mapId: CommanderMapId;
  mapNameJa: string;
  commandPoints: number;
  maxCommandPoints: number;
  skills: CommanderSkillStateSnapshot[];
  playerTowerHp: number;
  playerTowerMaxHp: number;
  enemyTowerHp: number;
  enemyTowerMaxHp: number;
  playerTowerScreen: { x: number; y: number; visible: boolean };
  enemyTowerScreen: { x: number; y: number; visible: boolean };
  playerWalkersAlive: number;
  enemyWalkersAlive: number;
  playerSquadsAlive: number;
  enemySquadsAlive: number;
  selectedSquadIndices: number[];
  activeOrderMode: 'default' | 'move' | 'attack' | 'waypoint' | 'reposition';
  dragBox: CommanderDragBoxState;
  playerSquads: CommanderHudSquadSummary[];
  enemySquads: CommanderHudSquadSummary[];
  maneuverTelemetry?: CommanderManeuverTelemetry;
}

export interface CommanderAcePerformance {
  faction: FactionId;
  squadIndex: number;
  pilot: ArenaPilotSpec;
  roleNameJa: string;
  kills: number;
  damageDealt: number;
  aceAlive: boolean;
  survivingMembers: number;
}

export interface CommanderBattleResult {
  victory: boolean;
  wasSpectatorMode: boolean;
  reasonJa: string;
  elapsedSec: number;
  playerTowerHpPct: number;
  enemyTowerHpPct: number;
  playerSquadsAlive: number;
  playerWalkersAlive: number;
  enemySquadsAlive: number;
  enemyWalkersAlive: number;
  playerTotalKills: number;
  acePerformances: CommanderAcePerformance[];
}

export interface CommanderBattleCallbacks {
  audio: AudioEngine;
  voice?: VoiceEngine;
  getPlayerLoadout?: () => EquippedLoadout;
  getResources: () => { models: LoadedModels; rustedMetalTex: THREE.Texture | null } | null;
  onLog: (msg: string, tone?: 'info' | 'warn' | 'alert' | 'good') => void;
  onRadio?: (speaker: string, line: string, accentColor?: string, portraitId?: PortraitId, angerLevel?: number) => void;
  onHudUpdate: (snap: CommanderBattleSnapshot) => void;
  onBattleEnd: (result: CommanderBattleResult) => void;
}

// Battlefield dimensions aligned with buildFrontlineMap (world spans +/-356m)
const FIELD_HALF_W = 270;
const FIELD_HALF_H = 290;
const PLAYER_TOWER_POS = { x: 0, z: 248 };
const ENEMY_TOWER_POS = { x: 0, z: -248 };
const DEPLOY_ZONE = { minX: -190, maxX: 190, minZ: 148, maxZ: 258 };
const TOWER_MAX_HP = 15000;
const TOWER_RADIUS = 10.5;
const TOWER_DEFENSE_RANGE = 76;
const MAX_WALKERS = 100;
const MAX_PROJECTILES = 340;
const MAX_FX = 400;
const MAX_TRAILS = 260;
const MAX_WAYPOINT_MARKERS = 48;
const MAX_CP = 100;
const START_CP = 60;
const CP_REGEN_PER_SEC = 3.5;

export class CommanderBattleEngine {
  private canvas: HTMLCanvasElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private cb: CommanderBattleCallbacks;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 16 / 9, 1.5, 1100);
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private loadedModels: LoadedModels | null = null;
  private rustedMetalTex: THREE.Texture | null = null;
  private worldData: WorldData | null = null;

  private active = false;
  private phase: CommanderBattlePhase = 'planning';
  private finished = false;
  private victory: boolean | null = null;
  private reasonJa = '';
  private paused = false;
  private speedMult = 1;
  private elapsedSec = 0;
  private frameCount = 0;
  private rafId: number | null = null;
  private lastTimeMs = 0;
  private hudEmitAccum = 0;
  private enemyCommanderTimer = 0;
  private allyCommanderTimer = 0;
  private allyAiControl = false;
  private usedAiSpectatorInBattle = false;
  private allyAiLogCooldown = 0;
  private allyLastDirectiveKey = '';
  private cameraMode: CommanderCameraMode = 'free';
  private followSquadFaction: FactionId | null = null;
  private followSquadIndex: number | null = null;
  private towerFireCdPlayer = 0;
  private towerFireCdEnemy = 0;

  // Player Direct Participation & [M] Tactical Pause state
  private playerParticipates = false;
  private playerSquadIndex = 0;
  private playerWalker: TacticalWalker | null = null;
  private viewMode: CommanderViewMode = 'command';
  private tacticalPause = false;
  private playerAimYaw = Math.PI; // Facing North (-Z)
  private playerAimPitch = 0.08;
  private actionMouseDownL = false;
  private actionMouseDownR = false;
  private actionFireLCd = 0;
  private playerPackCd = 0;
  private playerSkillCd = 0;
  private playerOverdriveTimer = 0;
  private pointerLocked = false;
  private playerTargetLocked = false;
  private playerTargetName = '';

  // AI Commander Full-Voice Radio Orders & Disobedience Escalation state
  private aiRadioBank = new CommanderAiRadioBank();
  private activeAiOrder: {
    type: 'advance' | 'defend' | 'attack' | 'assault';
    labelJa: string;
    targetX: number;
    targetZ: number;
    targetSquadIndex: number | null;
    issuedAt: number;
    initialDist: number;
    bestDist: number;
    evalTimer: number;
    warningsForOrder: number;
    statusJa: string;
  } | null = null;
  private aiOrderNextTimer = 2.5;
  private aiDisobeyCount = 0;
  private aiAngerLevel: 0 | 1 | 2 | 3 = 0;
  private aiOrderBeaconGroup: THREE.Group | null = null;

  // Command Points & Tactical Skills
  private commandPoints = START_CP;
  private skillCooldowns: Record<CommanderSkillId, number> = {
    overdrive: 0,
    smoke: 0,
    resupply: 0,
    focus_fire: 0,
  };
  private smokeZones: SmokeCloudZone[] = [];
  private nextSmokeId = 1;

  private mapCfg: CommanderMapConfig = COMMANDER_MAPS[0];
  private playerTowerHp = TOWER_MAX_HP;
  private enemyTowerHp = TOWER_MAX_HP;

  private playerSquads: TacticalSquad[] = [];
  private enemySquads: TacticalSquad[] = [];
  private allWalkers: TacticalWalker[] = [];
  private selectedSquads = new Set<number>([0]);
  private activeOrderMode: 'default' | 'move' | 'attack' | 'waypoint' | 'reposition' = 'default';

  // Camera rig state (South looking North by default: yaw = 0 looks toward -Z)
  private camTarget = new THREE.Vector3(0, 0, 115);
  private camYaw = 0;
  private camPitch = 0.92;
  private camDist = 185;
  private keys = new Set<string>();
  private draggingRotate = false;
  private draggingBox = false;
  private dragStartClient = { x: 0, y: 0 };
  private dragCurrClient = { x: 0, y: 0 };
  private rightDownPos = { x: 0, y: 0 };
  private rightDragged = false;
  private lastMouse = { x: 0, y: 0 };
  private minimapDragging = false;

  // Scene groups
  private worldHostGroup = new THREE.Group();
  private walkerGroup = new THREE.Group();
  private smokeGroup = new THREE.Group();
  private orderLinesGroup = new THREE.Group();
  private deployZoneMesh: THREE.Group | null = null;
  private playerTowerGroup: THREE.Group | null = null;
  private enemyTowerGroup: THREE.Group | null = null;
  private playerRadarDish: THREE.Object3D | null = null;
  private enemyRadarDish: THREE.Object3D | null = null;

  // Tactical visual pools
  private orderLinePool: THREE.Line[] = [];
  private selectRingPool: THREE.Mesh[] = [];
  private buffRingPool: THREE.Mesh[] = [];
  private waypointMarkerPool: THREE.Mesh[] = [];

  // Instanced pools for shadows, ace halos, projectiles, FX, and thruster trails (1 draw call each!)
  private instAceRing: THREE.InstancedMesh | null = null;
  private instShadow: THREE.InstancedMesh | null = null;
  private instProj: THREE.InstancedMesh | null = null;
  private instFx: THREE.InstancedMesh | null = null;
  private instTrail: THREE.InstancedMesh | null = null;

  private projectiles: PooledProjectile[] = [];
  private fxList: PooledFx[] = [];
  private trails: PooledTrail[] = [];
  private maneuverStats = {
    totalShotDashes: 0,
    aceShotDashes: 0,
    totalJumps: 0,
    aceJumps: 0,
    coverSeeks: 0,
  };
  private dummyObj = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpVec3 = new THREE.Vector3();

  private listenersBound = false;

  constructor(canvas: HTMLCanvasElement, minimapCanvas: HTMLCanvasElement | null, cb: CommanderBattleCallbacks) {
    this.canvas = canvas;
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    this.cb = cb;

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false,
        faction: 'player',
        ownerWalkerId: -1,
        ownerSquadIdx: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        damage: 0,
        damageType: 'ballistic',
        armorPierce: 0,
        splashRadius: 0,
        towerMult: 1,
        gravity: 0,
        colorHex: 0x62f4ff,
        scale: 1,
        isLaser: false,
        isArtillery: false,
        homingTargetId: -1,
      });
    }
    for (let i = 0; i < MAX_FX; i++) {
      this.fxList.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.4,
        startScale: 1,
        endScale: 3,
        color: new THREE.Color(0xffaa44),
      });
    }
    for (let i = 0; i < MAX_TRAILS; i++) {
      this.trails.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
        length: 6,
        thickness: 0.9,
        age: 0,
        maxAge: 0.25,
        color: new THREE.Color(0x62f4ff),
      });
    }
  }

  private ensureRenderer(): void {
    if (this.renderer) return;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = false; // Fast blob shadows for 100-walker 60FPS RTS
    this.handleResize();

    this.scene.add(this.worldHostGroup);
    this.scene.add(this.walkerGroup);
    this.scene.add(this.smokeGroup);
    this.scene.add(this.orderLinesGroup);
    this.buildVisualPools();
    this.bindInputListeners();
  }

  private buildVisualPools(): void {
    // 1. Ace Command Halo Rings (20 Aces max)
    const ringGeo = new THREE.RingGeometry(3.1, 4.1, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.instAceRing = new THREE.InstancedMesh(ringGeo, ringMat, 20);
    this.instAceRing.frustumCulled = false;

    // 2. Ground contact shadows (100 walkers in 1 draw call)
    const shadowGeo = new THREE.CircleGeometry(2.6, 12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.instShadow = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_WALKERS);
    this.instShadow.frustumCulled = false;

    // 3. Projectiles (tracers, artillery shells, laser bolts, missiles)
    const projGeo = new THREE.BoxGeometry(0.45, 0.45, 3.6);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.instProj = new THREE.InstancedMesh(projGeo, projMat, MAX_PROJECTILES);
    this.instProj.frustumCulled = false;

    // 4. Explosions / Muzzle / Skill FX
    const fxGeo = new THREE.IcosahedronGeometry(0.95, 0);
    const fxMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    this.instFx = new THREE.InstancedMesh(fxGeo, fxMat, MAX_FX);
    this.instFx.frustumCulled = false;

    // 5. Directional Thruster & Evasion Boost Streaks (high visibility from top-down camera!)
    const trailGeo = new THREE.BoxGeometry(0.75, 0.45, 1.0);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.instTrail = new THREE.InstancedMesh(trailGeo, trailMat, MAX_TRAILS);
    this.instTrail.frustumCulled = false;

    this.scene.add(this.instAceRing, this.instShadow, this.instProj, this.instFx, this.instTrail);

    // 5. Multi-segment Route Lines & Selection/Buff Rings (10 player squads)
    const selRingGeo = new THREE.RingGeometry(11.0, 12.6, 28);
    selRingGeo.rotateX(-Math.PI / 2);
    const buffRingGeo = new THREE.RingGeometry(13.2, 14.8, 28);
    buffRingGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 10; i++) {
      // Reserve up to 16 vertices per route polyline
      const positions = new Float32Array(16 * 3);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      lineGeo.setDrawRange(0, 0);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x52f0ff,
        transparent: true,
        opacity: 0.9,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      line.frustumCulled = false;
      line.visible = false;
      this.orderLinePool.push(line);
      this.orderLinesGroup.add(line);

      const sMat = new THREE.MeshBasicMaterial({
        color: 0xffd24c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const selRing = new THREE.Mesh(selRingGeo, sMat);
      selRing.position.y = 0.25;
      selRing.visible = false;
      this.selectRingPool.push(selRing);
      this.orderLinesGroup.add(selRing);

      const bMat = new THREE.MeshBasicMaterial({
        color: 0xff8a3d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const buffRing = new THREE.Mesh(buffRingGeo, bMat);
      buffRing.position.y = 0.3;
      buffRing.visible = false;
      this.buffRingPool.push(buffRing);
      this.orderLinesGroup.add(buffRing);
    }

    // 6. Waypoint ring markers pool (shared across all visible squad waypoints)
    const wpGeo = new THREE.RingGeometry(2.2, 3.4, 18);
    wpGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_WAYPOINT_MARKERS; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        color: 0x52f0ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const marker = new THREE.Mesh(wpGeo, mMat);
      marker.position.y = 0.32;
      marker.visible = false;
      this.waypointMarkerPool.push(marker);
      this.orderLinesGroup.add(marker);
    }

    // 7. AI Commander Objective Beacon (visible when player participates + AI Commander issues radio order)
    const beaconGroup = new THREE.Group();
    const beamGeo = new THREE.CylinderGeometry(1.1, 2.2, 65, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = 32.5;
    beaconGroup.add(beamMesh);

    const bRingGeo = new THREE.RingGeometry(7.5, 9.6, 28);
    bRingGeo.rotateX(-Math.PI / 2);
    const bRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bRingMesh = new THREE.Mesh(bRingGeo, bRingMat);
    bRingMesh.position.y = 0.4;
    beaconGroup.add(bRingMesh);
    beaconGroup.visible = false;
    this.aiOrderBeaconGroup = beaconGroup;
    this.orderLinesGroup.add(beaconGroup);
  }

  private buildTowerMesh(faction: FactionId): { group: THREE.Group; radar: THREE.Object3D } {
    const group = new THREE.Group();
    const isPlayer = faction === 'player';
    const primary = isPlayer ? 0x325672 : 0x6b2c2a;
    const accent = isPlayer ? 0x4de8ff : 0xff4c3b;
    const metal = 0x2a2e33;

    const baseMat = new THREE.MeshStandardMaterial({ color: metal, roughness: 0.65, metalness: 0.55 });
    const armorMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.5, metalness: 0.52 });
    const glowMat = new THREE.MeshBasicMaterial({ color: accent });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(10.2, 12.0, 4.2, 8), baseMat);
    plinth.position.y = 2.1;
    group.add(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 7.2, 20.0, 8), armorMat);
    shaft.position.y = 13.8;
    group.add(shaft);

    const finGeo = new THREE.BoxGeometry(2.8, 15.0, 5.4);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.Mesh(finGeo, baseMat);
      fin.position.set(Math.cos(ang) * 6.6, 9.2, Math.sin(ang) * 6.6);
      fin.rotation.y = -ang;
      group.add(fin);
    }

    const coreRing = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 3.0, 12), glowMat);
    coreRing.position.y = 17.6;
    group.add(coreRing);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(7.0, 5.2, 4.2, 8), armorMat);
    crown.position.y = 25.0;
    group.add(crown);

    const radar = new THREE.Group();
    radar.position.y = 29.0;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 4.8, 6), baseMat);
    radar.add(mast);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.5, 1.1), glowMat);
    bar.position.y = 2.0;
    radar.add(bar);
    group.add(radar);

    const perimGeo = new THREE.RingGeometry(14.5, 16.0, 32);
    perimGeo.rotateX(-Math.PI / 2);
    const perim = new THREE.Mesh(
      perimGeo,
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false })
    );
    perim.position.y = 0.2;
    group.add(perim);

    return { group, radar };
  }

  private buildDeploymentZoneOverlay(): THREE.Group {
    const g = new THREE.Group();
    const w = DEPLOY_ZONE.maxX - DEPLOY_ZONE.minX;
    const d = DEPLOY_ZONE.maxZ - DEPLOY_ZONE.minZ;
    const cx = (DEPLOY_ZONE.minX + DEPLOY_ZONE.maxX) * 0.5;
    const cz = (DEPLOY_ZONE.minZ + DEPLOY_ZONE.maxZ) * 0.5;

    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        color: 0x32d4ff,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(cx, 0.16, cz);
    g.add(fill);

    // Perimeter border lines
    const pts = [
      new THREE.Vector3(DEPLOY_ZONE.minX, 0.35, DEPLOY_ZONE.minZ),
      new THREE.Vector3(DEPLOY_ZONE.maxX, 0.35, DEPLOY_ZONE.minZ),
      new THREE.Vector3(DEPLOY_ZONE.maxX, 0.35, DEPLOY_ZONE.maxZ),
      new THREE.Vector3(DEPLOY_ZONE.minX, 0.35, DEPLOY_ZONE.maxZ),
      new THREE.Vector3(DEPLOY_ZONE.minX, 0.35, DEPLOY_ZONE.minZ),
    ];
    const border = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x52f0ff, transparent: true, opacity: 0.85 })
    );
    g.add(border);
    return g;
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private rebuildWorld(cfg: CommanderMapConfig): void {
    this.clearGroup(this.worldHostGroup);
    this.clearGroup(this.smokeGroup);
    this.smokeZones = [];

    const scenario = getMapScenario(cfg.worldMapId);
    this.scene.background = new THREE.Color(scenario.skyColor);
    this.scene.fog = new THREE.FogExp2(scenario.skyColor, scenario.fogDensity * 0.72);

    // Rich 3-point lighting matching the main 3D engine
    const hemi = new THREE.HemisphereLight(scenario.hemiSky, scenario.hemiGround, 1.85);
    this.worldHostGroup.add(hemi);

    const sun = new THREE.DirectionalLight(scenario.sunColor, scenario.sunIntensity * 1.05);
    sun.position.set(120, 220, 110);
    this.worldHostGroup.add(sun);

    const rim = new THREE.DirectionalLight(0x88b8e0, 0.95);
    rim.position.set(-140, 95, -130);
    this.worldHostGroup.add(rim);

    // Build the ACTUAL shared 3D battlefield map from src/world.ts!
    const tmpScene = new THREE.Scene();
    this.worldData = buildMapWorld(tmpScene, cfg.worldMapId, 'frontline');
    this.worldHostGroup.add(this.worldData.worldGroup);

    // Place actual 3D wreck .glb models at battlefield wreck spots
    if (this.loadedModels?.wreck) {
      for (const wp of this.worldData.wreckPositions) {
        const wClone = this.loadedModels.wreck.clone(true);
        wClone.position.set(wp.x, 0, wp.z);
        wClone.rotation.y = wp.rotY;
        this.worldHostGroup.add(wClone);
      }
    }

    // Center frontline tactical divider line
    const midLine = new THREE.Mesh(
      new THREE.PlaneGeometry(FIELD_HALF_W * 2, 1.6),
      new THREE.MeshBasicMaterial({ color: 0xd9a844, transparent: true, opacity: 0.22, depthWrite: false })
    );
    midLine.rotation.x = -Math.PI / 2;
    midLine.position.set(0, 0.12, 0);
    this.worldHostGroup.add(midLine);

    // Deployment zone overlay (visible during Planning phase)
    this.deployZoneMesh = this.buildDeploymentZoneOverlay();
    this.worldHostGroup.add(this.deployZoneMesh);

    // Player (South) & Enemy (North) Command Towers
    const pTower = this.buildTowerMesh('player');
    pTower.group.position.set(PLAYER_TOWER_POS.x, 0, PLAYER_TOWER_POS.z);
    this.playerTowerGroup = pTower.group;
    this.playerRadarDish = pTower.radar;
    this.worldHostGroup.add(pTower.group);

    const eTower = this.buildTowerMesh('enemy');
    eTower.group.position.set(ENEMY_TOWER_POS.x, 0, ENEMY_TOWER_POS.z);
    this.enemyTowerGroup = eTower.group;
    this.enemyRadarDish = eTower.radar;
    this.worldHostGroup.add(eTower.group);
  }

  private async ensureModelsLoaded(): Promise<void> {
    if (this.loadedModels) return;
    const res = this.cb.getResources();
    if (res?.models) {
      this.loadedModels = res.models;
      this.rustedMetalTex = res.rustedMetalTex;
      return;
    }
    // Fallback: load directly if game.init() hasn't populated models yet
    const dummyTex = new THREE.DataTexture(new Uint8Array([160, 160, 160, 255]), 1, 1);
    dummyTex.needsUpdate = true;
    this.loadedModels = await loadAllModels(this.rustedMetalTex ?? dummyTex);
  }

  public startBattle(
    playerConfigs: CommanderSquadConfig[],
    enemyConfigs: CommanderSquadConfig[],
    mapId: CommanderMapId,
    options?: { allyAiControl?: boolean; playerParticipates?: boolean; playerSquadIndex?: number }
  ): void {
    this.ensureRenderer();
    const res = this.cb.getResources();
    if (res?.models) {
      this.loadedModels = res.models;
      this.rustedMetalTex = res.rustedMetalTex;
    }

    this.mapCfg = getCommanderMapConfig(mapId);
    this.rebuildWorld(this.mapCfg);

    this.active = true;
    this.playerParticipates = Boolean(options?.playerParticipates);
    this.playerSquadIndex = Math.max(0, Math.min(9, options?.playerSquadIndex ?? 0));
    this.playerWalker = null;
    this.viewMode = this.playerParticipates ? 'action' : 'command';
    this.tacticalPause = false;
    this.playerAimYaw = Math.PI;
    this.playerAimPitch = 0.08;
    this.actionMouseDownL = false;
    this.actionMouseDownR = false;
    this.actionFireLCd = 0;
    this.playerPackCd = 0;
    this.playerSkillCd = 0;
    this.playerOverdriveTimer = 0;
    this.playerTargetLocked = false;
    this.playerTargetName = '';

    this.aiRadioBank.reset();
    this.activeAiOrder = null;
    this.aiOrderNextTimer = 2.2;
    this.aiDisobeyCount = 0;
    this.aiAngerLevel = 0;
    if (this.aiOrderBeaconGroup) this.aiOrderBeaconGroup.visible = false;

    // Preload AI Commander full-voice Japanese clips
    this.cb.voice?.preload([...ALL_COMMANDER_AI_VOICE_IDS]);

    this.phase = this.playerParticipates ? 'combat' : 'planning';
    this.finished = false;
    this.victory = null;
    this.reasonJa = '';
    this.paused = false;
    this.speedMult = 1;
    this.elapsedSec = 0;
    this.frameCount = 0;
    this.enemyCommanderTimer = 0.8;
    this.allyCommanderTimer = 0.6;
    this.allyAiControl = Boolean(options?.allyAiControl);
    this.usedAiSpectatorInBattle = this.allyAiControl && !this.playerParticipates;
    this.allyAiLogCooldown = 0;
    this.allyLastDirectiveKey = '';
    this.cameraMode = this.allyAiControl ? 'overview' : 'free';
    this.followSquadFaction = null;
    this.followSquadIndex = null;
    this.towerFireCdPlayer = 0;
    this.towerFireCdEnemy = 0;
    this.playerTowerHp = TOWER_MAX_HP;
    this.enemyTowerHp = TOWER_MAX_HP;
    this.commandPoints = START_CP;
    this.skillCooldowns = { overdrive: 0, smoke: 0, resupply: 0, focus_fire: 0 };

    this.selectedSquads.clear();
    this.selectedSquads.add(this.playerParticipates ? this.playerSquadIndex : 0);
    this.activeOrderMode = 'default';
    this.draggingBox = false;
    this.draggingRotate = false;

    if (this.deployZoneMesh) {
      this.deployZoneMesh.visible = this.phase === 'planning';
    }

    if (this.allyAiControl && !this.playerParticipates) {
      // Spectator mode starts with a commanding overview of the entire 50v50 battlefield
      this.camTarget.set(0, 0, 0);
      this.camYaw = 0;
      this.camPitch = 1.15;
      this.camDist = 415;
    } else {
      // Camera starts overlooking Player's South deployment zone, all 10 friendly squads & forward avenues
      this.camTarget.set(0, 0, 168);
      this.camYaw = 0;
      this.camPitch = 0.82;
      this.camDist = 210;
    }

    for (const p of this.projectiles) p.active = false;
    for (const fx of this.fxList) fx.active = false;
    for (const tr of this.trails) tr.active = false;
    this.maneuverStats = {
      totalShotDashes: 0,
      aceShotDashes: 0,
      totalJumps: 0,
      aceJumps: 0,
      coverSeeks: 0,
    };

    this.clearGroup(this.walkerGroup);
    this.allWalkers = [];
    this.playerSquads = this.spawnFactionSquads('player', playerConfigs, 0);
    this.enemySquads = this.spawnFactionSquads('enemy', enemyConfigs, 50);

    if (this.playerParticipates) {
      const pSq = this.playerSquads[this.playerSquadIndex];
      this.playerWalker = pSq?.walkers[0] ?? null;
      if (this.playerWalker) {
        this.camTarget.set(this.playerWalker.x, 0, this.playerWalker.z);
      }
    }

    // If models weren't synchronously ready yet, async-load & attach rigs
    if (!this.loadedModels) {
      void this.ensureModelsLoaded().then(() => {
        if (!this.active) return;
        this.attachRigsToAllWalkers();
      });
    } else {
      this.attachRigsToAllWalkers();
    }

    // Prepare enemy initial plan (and ally AI initial plan when spectator/delegation mode is enabled)
    this.assignInitialEnemyPlan();
    if (this.playerParticipates) {
      this.assignInitialAllyPlan();
      this.cb.onLog(
        `★ 【自機参戦】第${String(this.playerSquadIndex + 1).padStart(2, '0')}部隊の隊長として前線へ直接出撃！（[M]キーで戦術指揮画面へ一時停止切替）`,
        'good'
      );
      if (this.allyAiControl) {
        this.cb.onLog('【AI指揮官モード有効】他9部隊はAIが自動指揮。自機へは司令官AIからフルボイス無線で指示が届きます！', 'warn');
        this.emitAiCommanderVoice('delegate');
      } else {
        this.cb.onRadio?.(
          '作戦司令部',
          `第${String(this.playerSquadIndex + 1).padStart(2, '0')}部隊、前線降下完了！ [M]キーで一時停止して全体指揮またはAI委任へ切替可能だ！`,
          '#52f0ff',
          'ai_commander',
          0
        );
      }
    } else if (this.allyAiControl) {
      this.assignInitialAllyPlan();
      this.cb.onLog(`【AI観戦モード・作戦準備】戦場: ${this.mapCfg.nameJa}（味方AI 50機 vs 敵AI 50機）`, 'good');
      this.cb.onLog('自軍AI委任がONです。[Space]または「戦闘開始」でAI同士の自動戦術決戦を観戦できます（手動切替も随時可能）。', 'info');
      this.cb.onRadio?.('作戦司令部', `AI観戦モード起動。味方指揮官AIが初期進軍ルートを策定完了――開戦命令で自動戦闘を開始します！`, '#52f0ff');
    } else {
      this.cb.onLog(`【作戦準備フェーズ】戦場: ${this.mapCfg.nameJa}（味方50機 vs 敵50機）`, 'good');
      this.cb.onLog('開戦前に初期配置[P]や複数経由ルート[Shift+右クリック]を設定し、[Space]または「戦闘開始」で開戦せよ！', 'info');
      this.cb.onRadio?.('作戦司令部', `全10部隊、${this.mapCfg.nameJa}へ展開完了。初期配置と進軍ルートを指示し、開戦命令を下せ！`, '#52f0ff');
    }
    this.cb.audio.playCustomBgmUrl('assets/audio/bgm_combat.mp3', 'COMMANDER BATTLE');

    this.updateCameraTransform();
    this.syncVisuals(0.016);
    this.emitHudSnapshot();
    this.startLoop();
  }

  public beginCombat(): void {
    if (!this.active || this.phase !== 'planning') return;
    this.phase = 'combat';
    if (this.deployZoneMesh) this.deployZoneMesh.visible = false;
    if (this.activeOrderMode === 'reposition') this.activeOrderMode = 'default';
    this.cb.audio.playRadioSquelch('open', 1.2);
    if (this.allyAiControl) {
      this.assignInitialAllyPlan();
      this.allyCommanderTimer = 0.7;
      this.cb.onLog('★ AI観戦バトル開戦！ 味方AI軍（50機） vs 敵AI軍（50機）、自動交戦フェーズ突入！', 'good');
      this.cb.onRadio?.('作戦司令部', '全軍自動指揮開始！ 味方指揮官AIと敵指揮官AIによる50対50の戦術決戦を監視中！', '#ffd24c');
    } else {
      this.cb.onLog('★ 戦闘開始！ 全50機 vs 敵50機、リアルタイム交戦フェーズ突入！', 'good');
      this.cb.onRadio?.('作戦司令部', '全軍突撃開始！ 敵作戦基地（司令タワー）を破壊、または敵全10部隊を殲滅せよ！', '#ffd24c');
    }
    this.emitHudSnapshot();
  }

  private attachRigsToAllWalkers(): void {
    if (!this.loadedModels) return;
    this.clearGroup(this.walkerGroup);

    for (const w of this.allWalkers) {
      if (!w.alive) continue;
      const sq = w.faction === 'player' ? this.playerSquads[w.squadIndex] : this.enemySquads[w.squadIndex];
      const archetype: WalkerArchetype = w.isPlayerControlled
        ? 'player'
        : w.isAce
        ? sq.acePilot.role
        : w.faction === 'player' && w.role.archetype === 'trooper'
        ? 'player'
        : w.role.archetype;
      const template = getModelForArchetype(this.loadedModels, archetype);

      const armorTint = w.isPlayerControlled
        ? (w.stats.torso.modifiers?.visualTint ?? 0x4b6e57)
        : w.isAce
        ? sq.acePilot.armorTint
        : w.faction === 'player'
        ? new THREE.Color(0x3a6e92).lerp(new THREE.Color(w.role.tintHex), 0.35).getHex()
        : new THREE.Color(0x8e3330).lerp(new THREE.Color(w.role.tintHex), 0.32).getHex();
      const accentTint = w.isPlayerControlled
        ? 0xffd24c
        : w.isAce
        ? sq.acePilot.accentTint
        : w.faction === 'player'
        ? 0x52f0ff
        : 0xff5a42;
      const visorColor = w.isPlayerControlled
        ? 0x78ffaa
        : w.isAce
        ? sq.acePilot.visorColor
        : w.faction === 'player'
        ? 0x62f4ff
        : 0xff4636;

      const rig = createRigFromTemplate(template, this.rustedMetalTex, {
        armorTint,
        accentTint,
        visorColor,
      });

      // Aces and Player mount their full modular loadout visuals!
      if ((w.isAce || w.isPlayerControlled) && !rig.isTank) {
        applyWalkerVisualCustomization(rig, w.stats, { armorTint, accentTint, visorColor });
      }

      // Scale slightly so 3D walkers read crisply from overhead RTS altitude
      const rScale = w.isPlayerControlled ? 1.24 : w.role.scale * (w.isAce ? 1.38 : 1.08);
      rig.root.scale.setScalar(rScale);
      rig.root.position.set(w.x, 0, w.z);
      rig.root.rotation.y = w.yaw;

      // Disable per-mesh shadow casting on 100 walkers for silky 60FPS (blob shadows handle grounding)
      rig.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
        }
      });

      this.walkerGroup.add(rig.root);
      w.rig = rig;
    }
  }

  private spawnFactionSquads(
    faction: FactionId,
    configs: CommanderSquadConfig[],
    idOffset: number
  ): TacticalSquad[] {
    const isPlayer = faction === 'player';
    const colliders = this.worldData?.colliders ?? [];
    const squads: TacticalSquad[] = [];
    let nextId = idOffset;

    for (let i = 0; i < 10; i++) {
      const cfg = configs[i];
      const role = getSquadRoleSpec(cfg.role);
      const isPlayerSquad = isPlayer && this.playerParticipates && i === this.playerSquadIndex;
      const acePilot = getArenaPilotById(cfg.acePilotId) ?? ARENA_PILOT_ROSTER[i];
      const aceBuff = computeAceSquadBuff(acePilot);

      // Arrange 10 squads in 2 lines × 5 columns across X (-152..+152) in front of their Command Tower
      const row = Math.floor(i / 5); // 0 = vanguard, 1 = rear guard
      const col = i % 5; // 0..4 spanning X
      const rawX = (col - 2) * 72;
      const rawZ = isPlayer ? (row === 0 ? 176 : 216) : row === 0 ? -176 : -216;
      const safeAnchor = resolveCircleAABB(rawX, rawZ, 10, colliders, FIELD_HALF_W);

      const walkers: TacticalWalker[] = [];
      const initFacing = isPlayer ? Math.PI : 0; // Player faces North (-Z => yaw PI in Three.js model forward)
      for (let m = 0; m < 5; m++) {
        const isAce = m === 0;
        const isPlayerUnit = isPlayerSquad && m === 0;
        const loadout = isPlayerUnit
          ? (this.cb.getPlayerLoadout?.() ?? DEFAULT_EQUIPPED)
          : isAce
          ? acePilot.loadout
          : role.wingmanLoadout;
        const stats = computeWalkerStats(loadout);
        const primaryWeapon = stats.weaponRSpec;
        const secondaryWeapon = stats.weaponLSpec;
        const hasMeleeWeapon = Boolean(primaryWeapon.isMelee || secondaryWeapon.isMelee);

        const off = this.getFormationOffset(m, 'tight', isPlayer ? -Math.PI / 2 : Math.PI / 2);
        const pos = resolveCircleAABB(safeAnchor.x + off.x, safeAnchor.z + off.z, 3.0, colliders, FIELD_HALF_W);
        const armorFactor = (stats.torsoArmorMult + stats.legArmorMult) * 0.5;
        const baseHp = Math.round(role.hp * aceBuff.hpMult * Math.max(0.85, Math.min(1.4, armorFactor)) * (isAce ? 1.6 : 1.0));
        const maxHp = isPlayerUnit ? Math.round(Math.max(920, baseHp * 1.65)) : baseHp;
        const magSize = Math.max(4, Math.round(primaryWeapon.magSize * stats.ammoCapMult));

        const acePersona = isAce ? (ARENA_PERSONA_PROFILES[acePilot.personaId] ?? ARENA_PERSONA_PROFILES.cunning_tactical) : null;
        const aceRankSkill = isAce ? computeArenaRankSkill(acePilot.rank) : null;
        const maxAlt =
          stats.locomotion === 'tank'
            ? 0
            : isPlayerUnit
            ? 28
            : isAce && acePersona?.id === 'aerial_ace'
            ? 24
            : isAce
            ? 19
            : role.id === 'recon'
            ? 16
            : 13;

        const w: TacticalWalker = {
          id: nextId++,
          faction,
          squadIndex: i,
          memberIndex: m,
          isAce,
          isPlayerControlled: isPlayerUnit,
          alive: true,
          x: pos.x,
          y: 0,
          z: pos.z,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: initFacing,
          aimYaw: initFacing,
          hp: maxHp,
          maxHp,
          stats,
          defense: { ...stats.totalDef },
          primaryWeapon,
          secondaryWeapon,
          hasMeleeWeapon,
          ammo: magSize,
          magSize,
          reloadTimer: 0,
          heat: 0,
          overheated: false,
          fireCd: Math.random() * 0.5,
          shoulderCd: 2.0 + Math.random() * 4.0,
          meleeCd: 0,
          fuel: stats.maxFuel,
          maxFuel: stats.maxFuel,
          dashCd: 0.6 + Math.random() * 1.4,
          dashTimer: 0,
          dashDirX: 0,
          dashDirZ: 0,
          shotDashTimer: 0,
          shotDashDuration: isAce ? 0.25 : 0.22,
          shotDashCd: 0.3 + Math.random() * 0.8,
          shotDashDirX: 0,
          shotDashDirZ: 0,
          shotDashSpeed: 0,
          evadeReactTimer: Math.random() * 0.25,
          grounded: true,
          flying: false,
          flightTimer: 0,
          flightCooldown: 0.8 + Math.random() * 1.6,
          flightTargetAlt: 10,
          maxAlt,
          coolingLanding: false,
          incomingThreatTimer: 0,
          incomingThreatX: 0,
          incomingThreatZ: 0,
          incomingThreatIsSplash: false,
          recentDamage: 0,
          zigZagSign: (nextId % 2 === 0 ? 1 : -1),
          zigZagTimer: 0.9 + Math.random() * 1.1,
          coverTargetX: null,
          coverTargetZ: null,
          coverHoldTimer: 0,
          coverSearchCd: Math.random() * 0.8,
          persona: acePersona,
          rankSkill: aceRankSkill,
          trailFxTimer: 0,
          hitFlash: 0,
          kills: 0,
          damageDealt: 0,
          role,
          aceBuff,
          rig: null,
        };
        walkers.push(w);
        this.allWalkers.push(w);
      }

      const defaultAdvZ = isPlayer ? safeAnchor.z - 55 : safeAnchor.z + 55;
      squads.push({
        faction,
        index: i,
        label: `第${String(i + 1).padStart(2, '0')}部隊`,
        role,
        acePilot,
        aceBuff,
        formation: 'tight',
        order: 'move',
        targetX: safeAnchor.x,
        targetZ: defaultAdvZ,
        waypoints: [{ x: safeAnchor.x, z: defaultAdvZ }],
        targetSquadIndex: null,
        walkers,
        centroidX: safeAnchor.x,
        centroidZ: safeAnchor.z,
        aliveCount: 5,
        aceAlive: true,
        hpRatio: 1,
        kills: 0,
        damageDealt: 0,
        aiThinkTimer: 0.25 + i * 0.1,
        overdriveTimer: 0,
        focusFireTimer: 0,
        repairGlowTimer: 0,
        inSmoke: false,
      });
    }
    return squads;
  }

  private getFormationOffset(memberIdx: number, formation: SquadFormationType, headingRad: number): { x: number; z: number } {
    const spread = formation === 'spread' ? 1.85 : 1.0;
    // Chevron formation: Ace in front, 4 wingmen flanking behind
    const pts: Array<[number, number]> = [
      [0, 0],
      [-6.2 * spread, -6.8 * spread],
      [-6.2 * spread, 6.8 * spread],
      [-12.2 * spread, -12.6 * spread],
      [-12.2 * spread, 12.6 * spread],
    ];
    const [lx, lz] = pts[memberIdx] ?? [0, 0];
    const c = Math.cos(headingRad);
    const s = Math.sin(headingRad);
    return {
      x: lx * c - lz * s,
      z: lx * s + lz * c,
    };
  }

  private assignInitialEnemyPlan(): void {
    for (const sq of this.enemySquads) {
      if (sq.role.id === 'recon') {
        const flankX = sq.index % 2 === 0 ? -158 : 158;
        sq.order = 'move';
        sq.waypoints = [
          { x: flankX, z: -20 },
          { x: flankX * 0.7, z: 110 },
        ];
        sq.targetX = sq.waypoints[0].x;
        sq.targetZ = sq.waypoints[0].z;
        sq.formation = 'spread';
      } else if (sq.role.id === 'artillery') {
        sq.order = 'move';
        const ax = sq.index % 2 === 0 ? -72 : 72;
        sq.waypoints = [{ x: ax, z: -96 }];
        sq.targetX = ax;
        sq.targetZ = -96;
        sq.formation = 'spread';
      } else if (sq.role.id === 'heavy') {
        sq.order = 'move';
        const hx = sq.index % 2 === 0 ? -28 : 28;
        sq.waypoints = [{ x: hx, z: -18 }];
        sq.targetX = hx;
        sq.targetZ = -18;
        sq.formation = 'tight';
      } else {
        sq.order = 'move';
        const laneX = ((sq.index % 5) - 2) * 58;
        sq.waypoints = [{ x: laneX, z: 18 }];
        sq.targetX = laneX;
        sq.targetZ = 18;
      }
    }
  }

  private assignInitialAllyPlan(): void {
    for (const sq of this.playerSquads) {
      if (sq.aliveCount <= 0) continue;
      sq.targetSquadIndex = null;
      if (sq.role.id === 'recon') {
        const flankX = sq.index % 2 === 0 ? -158 : 158;
        sq.order = 'move';
        sq.waypoints = [
          { x: flankX, z: 20 },
          { x: flankX * 0.7, z: -110 },
        ];
        sq.targetX = sq.waypoints[0].x;
        sq.targetZ = sq.waypoints[0].z;
        sq.formation = 'spread';
      } else if (sq.role.id === 'artillery') {
        sq.order = 'move';
        const ax = sq.index % 2 === 0 ? -72 : 72;
        sq.waypoints = [{ x: ax, z: 96 }];
        sq.targetX = ax;
        sq.targetZ = 96;
        sq.formation = 'spread';
      } else if (sq.role.id === 'heavy') {
        sq.order = 'move';
        const hx = sq.index % 2 === 0 ? -28 : 28;
        sq.waypoints = [{ x: hx, z: 18 }];
        sq.targetX = hx;
        sq.targetZ = 18;
        sq.formation = 'tight';
      } else {
        sq.order = 'move';
        const laneX = ((sq.index % 5) - 2) * 58;
        sq.waypoints = [{ x: laneX, z: -18 }];
        sq.targetX = laneX;
        sq.targetZ = -18;
        sq.formation = 'tight';
      }
    }
  }

  public isAllyAiControl(): boolean {
    return this.allyAiControl;
  }

  public isPlayerParticipating(): boolean {
    return this.playerParticipates;
  }

  public getViewMode(): CommanderViewMode {
    return this.viewMode;
  }

  public toggleTacticalCommandMode(): void {
    if (!this.active || this.finished || !this.playerParticipates) return;
    if (this.viewMode === 'action') {
      this.viewMode = 'command';
      this.tacticalPause = true;
      this.paused = true;
      this.actionMouseDownL = false;
      this.actionMouseDownR = false;
      this.activeOrderMode = 'default';
      if (document.pointerLockElement === this.canvas) {
        try {
          document.exitPointerLock();
        } catch {
          // ignore
        }
      }
      if (this.playerWalker && this.playerWalker.alive) {
        this.camTarget.set(this.playerWalker.x, 0, this.playerWalker.z);
      }
      this.cameraMode = 'free';
      this.camDist = 195;
      this.camPitch = 0.94;
      this.cb.audio.playRadioSquelch('open', 1.15);
      this.cb.onLog('【戦術指揮モード（一時停止）】各部隊への指揮・スキル・AI委任切替が可能（[M]で戦闘再開）', 'info');
      this.emitHudSnapshot();
    } else {
      if (!this.playerWalker || !this.playerWalker.alive) {
        this.cb.onLog('自機は大破済みのため、引き続き指揮画面から残存部隊を指揮してください。', 'warn');
        this.paused = false;
        this.tacticalPause = false;
        this.emitHudSnapshot();
        return;
      }
      this.viewMode = 'action';
      this.tacticalPause = false;
      this.paused = false;
      this.activeOrderMode = 'default';
      this.cb.audio.playRadioSquelch('close', 1.12);
      this.cb.onLog('【直接戦闘へ復帰】自機操作を再開！', 'good');
      this.emitHudSnapshot();
    }
  }

  private emitAiCommanderVoice(category: CommanderAiRadioCategory): void {
    const line = this.aiRadioBank.pick(category);
    const angerTag =
      line.angerLevel >= 3
        ? ' [激怒]'
        : line.angerLevel === 2
        ? ' [怒気]'
        : line.angerLevel === 1
        ? ' [苛立ち]'
        : '';
    const speakerLabel = `司令官AI・ハルトマン${angerTag}`;
    this.cb.onRadio?.(speakerLabel, line.text, line.accentColor, 'ai_commander', line.angerLevel);
    this.cb.onLog(
      `[無線:${speakerLabel}] ${line.text}`,
      line.angerLevel >= 3 ? 'alert' : line.angerLevel >= 1 ? 'warn' : 'good'
    );
    this.cb.voice?.speak('ai_commander', line.text, {
      voiceId: line.voiceId,
      priority: 'radio',
      radioSfx: true,
    });
  }

  private issueAiRadioOrderToPlayer(): void {
    const pw = this.playerWalker;
    if (!pw || !pw.alive || !this.allyAiControl || !this.playerParticipates) return;
    const aliveEnemies = this.enemySquads.filter((s) => s.aliveCount > 0);
    if (aliveEnemies.length === 0 && this.enemyTowerHp <= 0) return;

    let type: 'advance' | 'defend' | 'attack' | 'assault' = 'advance';
    let targetX = 0;
    let targetZ = -18;
    let targetSquadIndex: number | null = null;
    let labelJa = '中央前線へ進軍せよ';

    // 1. Urgent base defense if enemy squads threaten allied HQ tower
    const threatsNearBase = aliveEnemies.filter(
      (s) => Math.hypot(s.centroidX - PLAYER_TOWER_POS.x, s.centroidZ - PLAYER_TOWER_POS.z) < 135
    );
    if (threatsNearBase.length > 0 && Math.hypot(pw.x - PLAYER_TOWER_POS.x, pw.z - PLAYER_TOWER_POS.z) > 65) {
      const t = threatsNearBase[0];
      type = 'defend';
      targetX = t.centroidX;
      targetZ = t.centroidZ;
      targetSquadIndex = t.index;
      labelJa = `味方基地を防衛（敵${t.label}迎撃）`;
    } else if (
      this.enemyTowerHp > 0 &&
      (pw.z < -25 || aliveEnemies.length <= 4 || this.elapsedSec > 48)
    ) {
      // 2. Assault Enemy HQ Tower
      type = 'assault';
      targetX = ENEMY_TOWER_POS.x;
      targetZ = ENEMY_TOWER_POS.z + 24;
      labelJa = '敵司令タワーを強襲・破壊せよ';
    } else if (aliveEnemies.length > 0) {
      // 3. Pick a meaningful enemy squad at least 70m away so the player has to actually move/follow
      const sorted = [...aliveEnemies].sort((a, b) => {
        const da = Math.hypot(a.centroidX - pw.x, a.centroidZ - pw.z);
        const db = Math.hypot(b.centroidX - pw.x, b.centroidZ - pw.z);
        const pa = da < 55 ? da + 220 : da;
        const pb = db < 55 ? db + 220 : db;
        return pa - pb;
      });
      const chosen = sorted[0];
      const dChosen = Math.hypot(chosen.centroidX - pw.x, chosen.centroidZ - pw.z);
      if (dChosen > 58) {
        type = 'attack';
        targetX = chosen.centroidX;
        targetZ = chosen.centroidZ;
        targetSquadIndex = chosen.index;
        labelJa = `敵${chosen.label}【${chosen.acePilot.name}】を撃破せよ`;
      } else {
        type = 'advance';
        targetX = Math.max(-130, Math.min(130, -pw.x * 0.4));
        targetZ = Math.max(-180, pw.z - 110);
        labelJa = '前線突破ポイントへ進軍せよ';
      }
    }

    const initDist = Math.hypot(targetX - pw.x, targetZ - pw.z);
    this.activeAiOrder = {
      type,
      labelJa,
      targetX,
      targetZ,
      targetSquadIndex,
      issuedAt: this.elapsedSec,
      initialDist: initDist,
      bestDist: initDist,
      evalTimer: 10.0,
      warningsForOrder: 0,
      statusJa: '指令遂行中',
    };
    this.emitAiCommanderVoice(type);
  }

  private stepAiCommanderOrdersForPlayer(dt: number): void {
    if (!this.playerParticipates || !this.allyAiControl || this.phase !== 'combat' || this.finished) {
      if (this.aiOrderBeaconGroup) this.aiOrderBeaconGroup.visible = false;
      return;
    }
    const pw = this.playerWalker;
    if (!pw || !pw.alive) {
      this.activeAiOrder = null;
      if (this.aiOrderBeaconGroup) this.aiOrderBeaconGroup.visible = false;
      return;
    }

    if (!this.activeAiOrder) {
      this.aiOrderNextTimer -= dt;
      if (this.aiOrderNextTimer <= 0) {
        this.issueAiRadioOrderToPlayer();
      }
      return;
    }

    const ord = this.activeAiOrder;
    // Track moving enemy squad target
    if (ord.targetSquadIndex !== null) {
      const esq = this.enemySquads[ord.targetSquadIndex];
      if (!esq || esq.aliveCount <= 0) {
        // Target squad eliminated -> order fulfilled!
        this.aiDisobeyCount = Math.max(0, this.aiDisobeyCount - 1);
        this.aiAngerLevel = Math.max(0, this.aiAngerLevel - 1) as 0 | 1 | 2 | 3;
        this.activeAiOrder = null;
        this.aiOrderNextTimer = 6.5;
        this.emitAiCommanderVoice('praise');
        return;
      }
      ord.targetX = esq.centroidX;
      ord.targetZ = esq.centroidZ;
    }

    const curDist = Math.hypot(ord.targetX - pw.x, ord.targetZ - pw.z);
    if (curDist < ord.bestDist) {
      ord.bestDist = curDist;
    }

    // Check compliance: arrived near objective or made strong progress into engagement zone
    const progress = ord.initialDist - curDist;
    if (curDist <= 50 || (progress >= 48 && curDist <= 78)) {
      this.aiDisobeyCount = Math.max(0, this.aiDisobeyCount - 1);
      this.aiAngerLevel = Math.max(0, this.aiAngerLevel - 1) as 0 | 1 | 2 | 3;
      this.activeAiOrder = null;
      this.aiOrderNextTimer = 7.0;
      this.emitAiCommanderVoice('praise');
      return;
    }

    // Periodic disobedience check
    ord.evalTimer -= dt;
    if (ord.evalTimer <= 0) {
      // Did the player meaningfully approach the objective since order/last check?
      const movedCloser = ord.initialDist - ord.bestDist >= 26 && curDist <= ord.bestDist + 18;
      if (movedCloser) {
        ord.statusJa = '移動確認・そのまま進め';
        ord.initialDist = curDist;
        ord.bestDist = curDist;
        ord.evalTimer = 9.0;
      } else {
        this.triggerAiCommanderDisobedienceReaction();
      }
    }
  }

  private triggerAiCommanderDisobedienceReaction(): void {
    const ord = this.activeAiOrder;
    if (!ord) return;
    this.aiDisobeyCount += 1;
    ord.warningsForOrder += 1;

    let cat: CommanderAiRadioCategory = 'warn1';
    if (this.aiDisobeyCount >= 3) {
      this.aiAngerLevel = 3;
      cat = 'fury';
      ord.statusJa = '司令官激怒！！命令無視';
    } else if (this.aiDisobeyCount === 2) {
      this.aiAngerLevel = 2;
      cat = 'warn2';
      ord.statusJa = '司令官怒気・指示無視警告';
    } else {
      this.aiAngerLevel = 1;
      cat = 'warn1';
      ord.statusJa = '進路逸脱・指示再通達';
    }

    this.emitAiCommanderVoice(cat);
    ord.evalTimer = 10.0;

    // After 4 warnings on a stale order, cycle to a fresh tactical order while keeping anger level
    if (ord.warningsForOrder >= 4) {
      this.activeAiOrder = null;
      this.aiOrderNextTimer = 5.5;
    }
  }

  public debugForceAiDisobey(): void {
    if (!this.active || !this.playerParticipates) return;
    if (!this.allyAiControl) {
      this.setAllyAiControl(true);
    }
    if (!this.activeAiOrder) {
      this.issueAiRadioOrderToPlayer();
    }
    this.triggerAiCommanderDisobedienceReaction();
    this.emitHudSnapshot();
  }

  public setAllyAiControl(enabled: boolean): void {
    if (!this.active || this.finished) return;
    if (this.allyAiControl === enabled) return;
    this.allyAiControl = enabled;
    this.activeOrderMode = 'default';
    if (enabled) {
      if (!this.playerParticipates) {
        this.usedAiSpectatorInBattle = true;
      }
      if (this.phase === 'planning') {
        this.assignInitialAllyPlan();
      } else if (this.phase === 'combat') {
        this.allyCommanderTimer = 0.05;
        this.stepAllyCommanderAi();
      }
      this.cb.audio.playRadioSquelch('open', 1.15);
      if (this.playerParticipates) {
        this.activeAiOrder = null;
        this.aiOrderNextTimer = 2.4;
        this.cb.onLog('【全体AI委任 ON】他9部隊はAI指揮官が自動指揮。自機へはフルボイス無線で指示が飛びます！', 'good');
        this.emitAiCommanderVoice('delegate');
      } else {
        this.cb.onLog('【自軍AI委任 ON】味方指揮官AIが全10部隊の指揮・戦術スキルを自動運用します（観戦モード）', 'good');
        this.cb.onRadio?.('作戦司令部', '自軍指揮権を味方戦術AIへ委任。AI同士の自動戦闘を観戦モードで監視します！', '#52f0ff');
      }
    } else {
      this.activeAiOrder = null;
      if (this.aiOrderBeaconGroup) this.aiOrderBeaconGroup.visible = false;
      if (this.cameraMode === 'follow' || this.cameraMode === 'overview') {
        this.cameraMode = 'free';
        this.followSquadFaction = null;
        this.followSquadIndex = null;
      }
      this.cb.audio.playRadioSquelch('blip', 1.05);
      this.cb.onLog('【自軍AI委任 OFF】手動指揮へ復帰しました。全10部隊の指揮権を掌握！', 'warn');
      this.cb.onRadio?.('作戦司令部', '手動指揮へ切り替え完了。司令官、各部隊への直接下令をどうぞ！', '#ffd24c', 'ai_commander', 0);
    }
    this.emitHudSnapshot();
  }

  public setCameraMode(mode: CommanderCameraMode): void {
    if (!this.active) return;
    this.cb.audio.playUiClick();
    if (mode === 'free') {
      this.cameraMode = 'free';
      this.followSquadFaction = null;
      this.followSquadIndex = null;
      this.emitHudSnapshot();
      return;
    }
    if (mode === 'overview') {
      this.cameraMode = 'overview';
      this.followSquadFaction = null;
      this.followSquadIndex = null;
      this.emitHudSnapshot();
      return;
    }
    // Follow mode: pick currently selected living player squad, or most forward living player squad
    let targetIdx = -1;
    for (const idx of this.selectedSquads) {
      if (this.playerSquads[idx]?.aliveCount > 0) {
        targetIdx = idx;
        break;
      }
    }
    if (targetIdx < 0) {
      const living = this.playerSquads.filter((s) => s.aliveCount > 0).sort((a, b) => a.centroidZ - b.centroidZ);
      if (living.length > 0) targetIdx = living[0].index;
    }
    if (targetIdx >= 0) {
      this.followSquad('player', targetIdx);
    } else {
      const livingEnemy = this.enemySquads.find((s) => s.aliveCount > 0);
      if (livingEnemy) {
        this.followSquad('enemy', livingEnemy.index);
      } else {
        this.cameraMode = 'free';
        this.emitHudSnapshot();
      }
    }
  }

  public followSquad(faction: FactionId, index: number): void {
    const list = faction === 'player' ? this.playerSquads : this.enemySquads;
    const sq = list[index];
    if (!sq || sq.aliveCount <= 0) return;
    this.cameraMode = 'follow';
    this.followSquadFaction = faction;
    this.followSquadIndex = index;
    if (faction === 'player') {
      this.selectedSquads.clear();
      this.selectedSquads.add(index);
    }
    this.camDist = Math.min(this.camDist, 165);
    this.camPitch = 0.78;
    this.emitHudSnapshot();
  }

  public cycleFollowSquad(): void {
    if (!this.active) return;
    const livingPlayer = this.playerSquads.filter((s) => s.aliveCount > 0);
    const livingEnemy = this.enemySquads.filter((s) => s.aliveCount > 0);
    const allLiving: Array<{ faction: FactionId; index: number }> = [
      ...livingPlayer.map((s) => ({ faction: 'player' as const, index: s.index })),
      ...livingEnemy.map((s) => ({ faction: 'enemy' as const, index: s.index })),
    ];
    if (allLiving.length === 0) return;
    let nextPos = 0;
    if (this.cameraMode === 'follow' && this.followSquadFaction && this.followSquadIndex !== null) {
      const curPos = allLiving.findIndex(
        (x) => x.faction === this.followSquadFaction && x.index === this.followSquadIndex
      );
      if (curPos >= 0) nextPos = (curPos + 1) % allLiving.length;
    }
    this.cb.audio.playUiClick();
    this.followSquad(allLiving[nextPos].faction, allLiving[nextPos].index);
  }

  public stopBattle(): void {
    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (document.pointerLockElement === this.canvas) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
    this.keys.clear();
    this.actionMouseDownL = false;
    this.actionMouseDownR = false;
    this.draggingRotate = false;
    this.draggingBox = false;
    this.minimapDragging = false;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getPhase(): CommanderBattlePhase {
    return this.phase;
  }

  public getElapsedSec(): number {
    return this.elapsedSec;
  }

  public setPaused(p: boolean): void {
    if (this.phase === 'planning') return;
    this.paused = p;
    this.emitHudSnapshot();
  }

  public setSpeedMult(mult: number): void {
    if (this.phase === 'planning') {
      this.beginCombat();
    }
    this.speedMult = mult;
    this.paused = false;
    this.emitHudSnapshot();
  }

  public selectSquad(index: number, additive = false): void {
    if (index < 0 || index >= 10) return;
    if (!additive) {
      this.selectedSquads.clear();
    }
    if (additive && this.selectedSquads.has(index) && this.selectedSquads.size > 1) {
      this.selectedSquads.delete(index);
    } else {
      this.selectedSquads.add(index);
    }
    this.cb.audio.playUiClick();
    this.emitHudSnapshot();
  }

  public selectAllSquads(): void {
    this.selectedSquads.clear();
    for (let i = 0; i < 10; i++) {
      if (this.playerSquads[i]?.aliveCount > 0) {
        this.selectedSquads.add(i);
      }
    }
    this.cb.audio.playUiClick();
    this.emitHudSnapshot();
  }

  public focusSquadCamera(index: number): void {
    const sq = this.playerSquads[index];
    if (!sq || sq.aliveCount <= 0) return;
    this.camTarget.set(sq.centroidX, 0, sq.centroidZ);
  }

  public setOrderMode(mode: 'default' | 'move' | 'attack' | 'waypoint' | 'reposition'): void {
    if (mode === 'reposition' && this.phase !== 'planning') return;
    this.activeOrderMode = this.activeOrderMode === mode ? 'default' : mode;
    this.cb.audio.playUiClick();
    this.emitHudSnapshot();
  }

  public repositionSelectedSquadsInDeployZone(x: number, z: number): void {
    if (this.phase !== 'planning' || this.selectedSquads.size === 0) return;
    const cx = Math.max(DEPLOY_ZONE.minX + 12, Math.min(DEPLOY_ZONE.maxX - 12, x));
    const cz = Math.max(DEPLOY_ZONE.minZ + 10, Math.min(DEPLOY_ZONE.maxZ - 10, z));
    const list = Array.from(this.selectedSquads).filter((i) => this.playerSquads[i]?.aliveCount > 0);
    if (list.length === 0) return;

    const colliders = this.worldData?.colliders ?? [];
    list.forEach((sIdx, n) => {
      const sq = this.playerSquads[sIdx];
      const spreadX = list.length > 1 ? (n - (list.length - 1) / 2) * 32 : 0;
      const spreadZ = list.length > 4 ? (n % 2 === 0 ? -16 : 16) : 0;
      const anchor = resolveCircleAABB(
        Math.max(DEPLOY_ZONE.minX + 10, Math.min(DEPLOY_ZONE.maxX - 10, cx + spreadX)),
        Math.max(DEPLOY_ZONE.minZ + 8, Math.min(DEPLOY_ZONE.maxZ - 8, cz + spreadZ)),
        10,
        colliders,
        FIELD_HALF_W
      );
      sq.centroidX = anchor.x;
      sq.centroidZ = anchor.z;
      for (const w of sq.walkers) {
        if (!w.alive) continue;
        const off = this.getFormationOffset(w.memberIndex, sq.formation, -Math.PI / 2);
        const pos = resolveCircleAABB(anchor.x + off.x, anchor.z + off.z, 3.0, colliders, FIELD_HALF_W);
        w.x = pos.x;
        w.z = pos.z;
        w.vx = 0;
        w.vz = 0;
        if (w.rig) {
          w.rig.root.position.set(w.x, 0, w.z);
        }
      }
      // Keep default forward waypoint aligned if no custom route set
      if (sq.waypoints.length <= 1) {
        sq.targetX = anchor.x;
        sq.targetZ = anchor.z - 55;
        sq.waypoints = [{ x: sq.targetX, z: sq.targetZ }];
      }
    });

    this.cb.audio.playRadioSquelch('blip', 1.15);
    this.cb.onLog(`選択部隊（${list.length}部隊）の初期配置を変更しました`, 'info');
    this.emitHudSnapshot();
  }

  public issueOrderDefendBase(): void {
    if (this.selectedSquads.size === 0) return;
    let idx = 0;
    for (const sIdx of this.selectedSquads) {
      const sq = this.playerSquads[sIdx];
      if (!sq || sq.aliveCount <= 0) continue;
      const ang = (idx / Math.max(1, this.selectedSquads.size)) * Math.PI - Math.PI;
      const tx = PLAYER_TOWER_POS.x + Math.cos(ang) * 44;
      const tz = PLAYER_TOWER_POS.z - 30 + Math.sin(ang) * 18;
      sq.order = 'defend_base';
      sq.targetX = tx;
      sq.targetZ = tz;
      sq.waypoints = [{ x: tx, z: tz }];
      sq.targetSquadIndex = null;
      idx++;
    }
    this.activeOrderMode = 'default';
    this.cb.audio.playRadioSquelch('blip', 1.1);
    this.cb.onLog(`選択部隊（${idx}部隊）に【基地防衛】を下令！`, 'info');
    this.emitHudSnapshot();
  }

  public issueOrderAssaultTower(): void {
    if (this.selectedSquads.size === 0) return;
    let idx = 0;
    for (const sIdx of this.selectedSquads) {
      const sq = this.playerSquads[sIdx];
      if (!sq || sq.aliveCount <= 0) continue;
      const offsetX = ((idx % 5) - 2) * 24;
      const tx = ENEMY_TOWER_POS.x + offsetX;
      const tz = ENEMY_TOWER_POS.z + 28;
      sq.order = 'assault_tower';
      sq.targetX = tx;
      sq.targetZ = tz;
      sq.waypoints = [{ x: tx, z: tz }];
      sq.targetSquadIndex = null;
      idx++;
    }
    this.activeOrderMode = 'default';
    this.cb.audio.playRadioSquelch('open', 1.18);
    this.cb.onLog(`選択部隊（${idx}部隊）に【敵司令タワー強襲】を下令！`, 'good');
    this.emitHudSnapshot();
  }

  public toggleFormationForSelected(): void {
    if (this.selectedSquads.size === 0) return;
    let firstForm: SquadFormationType = 'tight';
    for (const sIdx of this.selectedSquads) {
      const sq = this.playerSquads[sIdx];
      if (sq && sq.aliveCount > 0) {
        firstForm = sq.formation;
        break;
      }
    }
    const nextForm: SquadFormationType = firstForm === 'tight' ? 'spread' : 'tight';
    for (const sIdx of this.selectedSquads) {
      const sq = this.playerSquads[sIdx];
      if (sq && sq.aliveCount > 0) {
        sq.formation = nextForm;
      }
    }
    this.cb.audio.playUiClick();
    this.cb.onLog(
      `選択部隊の陣形を【${nextForm === 'tight' ? '密集陣形（集中火力・正面防御）' : '散開陣形（範囲砲撃回避・側面展開）'}】へ変更`,
      'info'
    );
    this.emitHudSnapshot();
  }

  public issueMoveOrderToPoint(x: number, z: number, appendWaypoint = false): void {
    if (this.selectedSquads.size === 0) return;
    const cx = Math.max(-FIELD_HALF_W + 12, Math.min(FIELD_HALF_W - 12, x));
    const cz = Math.max(-FIELD_HALF_H + 12, Math.min(FIELD_HALF_H - 12, z));
    const list = Array.from(this.selectedSquads).filter((i) => this.playerSquads[i]?.aliveCount > 0);
    if (list.length === 0) return;

    list.forEach((sIdx, n) => {
      const sq = this.playerSquads[sIdx];
      const spreadX = list.length > 1 ? (n - (list.length - 1) / 2) * 26 : 0;
      const spreadZ = list.length > 3 ? (n % 2 === 0 ? -16 : 16) : 0;
      const wx = Math.max(-FIELD_HALF_W + 12, Math.min(FIELD_HALF_W - 12, cx + spreadX));
      const wz = Math.max(-FIELD_HALF_H + 12, Math.min(FIELD_HALF_H - 12, cz + spreadZ));

      if (appendWaypoint && sq.order === 'move' && sq.waypoints.length > 0 && sq.waypoints.length < 8) {
        sq.waypoints.push({ x: wx, z: wz });
      } else {
        sq.order = 'move';
        sq.targetSquadIndex = null;
        sq.waypoints = [{ x: wx, z: wz }];
        sq.targetX = wx;
        sq.targetZ = wz;
      }
    });

    if (!appendWaypoint && this.activeOrderMode !== 'waypoint') {
      this.activeOrderMode = 'default';
    }
    this.cb.audio.playRadioSquelch('blip', appendWaypoint ? 1.25 : 1.0);
    if (appendWaypoint) {
      const maxWp = Math.max(...list.map((i) => this.playerSquads[i].waypoints.length));
      this.cb.onLog(`選択部隊（${list.length}部隊）に経由ポイントを追加（計${maxWp}地点）`, 'info');
    }
    this.emitHudSnapshot();
  }

  public issueAttackSquadOrder(enemySquadIdx: number): void {
    const targetSq = this.enemySquads[enemySquadIdx];
    if (!targetSq || targetSq.aliveCount <= 0 || this.selectedSquads.size === 0) return;
    let count = 0;
    for (const sIdx of this.selectedSquads) {
      const sq = this.playerSquads[sIdx];
      if (!sq || sq.aliveCount <= 0) continue;
      sq.order = 'attack_squad';
      sq.targetSquadIndex = enemySquadIdx;
      sq.targetX = targetSq.centroidX;
      sq.targetZ = targetSq.centroidZ;
      sq.waypoints = [{ x: targetSq.centroidX, z: targetSq.centroidZ }];
      count++;
    }
    this.activeOrderMode = 'default';
    this.cb.audio.playRadioSquelch('open', 1.24);
    this.cb.onLog(`選択部隊（${count}部隊）に敵${targetSq.label}【${targetSq.acePilot.name}】への集中攻撃を下令！`, 'warn');
    this.emitHudSnapshot();
  }

  // ==================== TACTICAL SKILLS ====================

  public triggerTacticalSkill(
    skillId: CommanderSkillId,
    overrideTargets?: TacticalSquad[],
    issuedByAi = false
  ): boolean {
    if (!this.active || this.finished) return false;
    if (this.phase === 'planning') {
      if (!issuedByAi) {
        this.cb.onLog('戦術スキルは戦闘開始後に発動可能です。', 'warn');
        this.cb.audio.playAlarm(280);
      }
      return false;
    }

    const spec = getCommanderSkillSpec(skillId);
    const targets = (
      overrideTargets ??
      Array.from(this.selectedSquads).map((idx) => this.playerSquads[idx])
    ).filter((sq): sq is TacticalSquad => Boolean(sq && sq.aliveCount > 0));

    if (targets.length === 0) {
      if (!issuedByAi) {
        this.cb.onLog('戦術スキルを発動する部隊を選択してください。', 'warn');
        this.cb.audio.playAlarm(280);
      }
      return false;
    }

    if (this.skillCooldowns[skillId] > 0.05) {
      if (!issuedByAi) {
        this.cb.onLog(`【${spec.shortJa}】はクールタイム中です（残り ${Math.ceil(this.skillCooldowns[skillId])}秒）`, 'warn');
        this.cb.audio.playAlarm(260);
      }
      return false;
    }

    if (this.commandPoints < spec.cpCost) {
      if (!issuedByAi) {
        this.cb.onLog(`指揮ポイント(CP)が不足しています（必要 ${spec.cpCost} / 現在 ${Math.floor(this.commandPoints)}）`, 'warn');
        this.cb.audio.playAlarm(260);
      }
      return false;
    }

    this.commandPoints = Math.max(0, this.commandPoints - spec.cpCost);
    this.skillCooldowns[skillId] = spec.cooldownSec;

    for (const sq of targets) {
      if (skillId === 'overdrive') {
        sq.overdriveTimer = spec.durationSec;
        for (const w of sq.walkers) {
          if (!w.alive) continue;
          w.fuel = w.maxFuel;
          w.dashCd = 0;
          this.spawnFx(w.x, 3.2, w.z, 0xff8a3d, 1.5, 5.2, 0.45);
        }
      } else if (skillId === 'smoke') {
        this.spawnSmokeZone('player', sq.centroidX, sq.centroidZ, 28, spec.durationSec);
        for (const w of sq.walkers) {
          if (!w.alive) continue;
          this.spawnFx(w.x, 2.5, w.z, 0x99d8e4, 2.0, 6.0, 0.55);
        }
      } else if (skillId === 'resupply') {
        sq.repairGlowTimer = spec.durationSec;
        for (const w of sq.walkers) {
          if (!w.alive) continue;
          w.hp = Math.min(w.maxHp, w.hp + w.maxHp * 0.35);
          w.ammo = w.magSize;
          w.reloadTimer = 0;
          w.heat = 0;
          w.overheated = false;
          w.fuel = w.maxFuel;
          this.spawnFx(w.x, 3.8, w.z, 0x78f08a, 1.6, 5.4, 0.55);
        }
      } else if (skillId === 'focus_fire') {
        sq.focusFireTimer = spec.durationSec;
        for (const w of sq.walkers) {
          if (!w.alive) continue;
          w.fireCd = 0;
          this.spawnFx(w.x, 4.2, w.z, 0xffd24c, 1.4, 4.6, 0.45);
        }
      }
    }

    const leadAce = targets[0].acePilot;
    this.cb.audio.playRadioSquelch('open', 1.28);
    if (issuedByAi) {
      const targetNames =
        targets.length === 1
          ? `${targets[0].label}`
          : `${targets[0].label}ほか${targets.length - 1}部隊`;
      this.cb.onLog(`⚡ [味方AI] 戦術スキル【${spec.nameJa}】を ${targetNames} に発動！`, 'good');
      this.cb.onRadio?.(`[味方AI] ${targets[0].label} ${leadAce.name}`, spec.radioJa, spec.accentColor);
    } else {
      this.cb.onLog(`⚡ 戦術スキル【${spec.nameJa}】を ${targets.length}部隊に発動！`, 'good');
      this.cb.onRadio?.(`${targets[0].label} ${leadAce.name}`, spec.radioJa, spec.accentColor);
    }
    this.emitHudSnapshot();
    return true;
  }

  private spawnSmokeZone(faction: FactionId, x: number, z: number, radius: number, duration: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const puffMat = new THREE.MeshBasicMaterial({
      color: faction === 'player' ? 0xb8dce4 : 0xd8b4b0,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    const puffGeo = new THREE.IcosahedronGeometry(7.2, 1);

    // 7 billowing 3D smoke puffs per screen
    for (let i = 0; i < 7; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const dist = i === 0 ? 0 : radius * 0.48;
      const puff = new THREE.Mesh(puffGeo, puffMat);
      puff.position.set(Math.cos(ang) * dist, 4.2 + (i % 3) * 1.8, Math.sin(ang) * dist);
      const sc = i === 0 ? 1.45 : 1.05 + (i % 2) * 0.25;
      puff.scale.set(sc, sc * 0.72, sc);
      group.add(puff);
    }

    const ringGeo = new THREE.RingGeometry(radius - 1.2, radius, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x7be8f5,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.position.y = 0.28;
    group.add(ring);

    this.smokeGroup.add(group);
    this.smokeZones.push({
      id: this.nextSmokeId++,
      faction,
      x,
      z,
      radius,
      life: duration,
      maxLife: duration,
      group,
    });
  }

  private isWalkerConcealedBySmoke(w: TacticalWalker): boolean {
    for (const s of this.smokeZones) {
      if (s.life <= 0) continue;
      const dx = w.x - s.x;
      const dz = w.z - s.z;
      if (dx * dx + dz * dz <= s.radius * s.radius) {
        return true;
      }
    }
    return false;
  }

  public handleResize(): void {
    if (!this.renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private startLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.lastTimeMs = performance.now();
    const tick = (now: number) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) / 1000));
      this.lastTimeMs = now;
      this.frameCount++;

      this.updateCameraInput(rawDt);
      if (this.phase === 'combat' && !this.paused && !this.finished) {
        this.stepSimulation(rawDt * this.speedMult);
      } else if (this.phase === 'planning') {
        // Animate idle radar & gentle mech idle breathing during planning
        if (this.playerRadarDish) this.playerRadarDish.rotation.y += rawDt * 0.9;
        if (this.enemyRadarDish) this.enemyRadarDish.rotation.y -= rawDt * 0.9;
        this.updateSquadStats(this.playerSquads);
        this.updateSquadStats(this.enemySquads);
      }

      this.updateCameraTransform();
      this.syncVisuals(rawDt);
      this.renderer?.render(this.scene, this.camera);
      this.renderMinimap();

      this.hudEmitAccum += rawDt;
      if (this.hudEmitAccum >= 0.08) {
        this.hudEmitAccum = 0;
        this.emitHudSnapshot();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public sim(seconds: number): void {
    if (!this.active) return;
    if (this.phase === 'planning') {
      this.beginCombat();
    }
    const stepDt = 1 / 30;
    let rem = Math.max(0, seconds);
    while (rem > 0.0001 && !this.finished) {
      const dt = Math.min(stepDt, rem);
      this.stepSimulation(dt);
      rem -= dt;
    }
    this.updateCameraTransform();
    this.syncVisuals(stepDt);
    this.renderer?.render(this.scene, this.camera);
    this.renderMinimap();
    this.emitHudSnapshot();
  }

  private updateCameraInput(dt: number): void {
    if (this.viewMode === 'action' && this.playerParticipates && this.playerWalker?.alive) {
      // Keyboard yaw/pitch fallback for accessibility & non-pointerlock play
      const turnRate = 1.9 * dt;
      if (this.keys.has('ArrowLeft')) this.playerAimYaw += turnRate;
      if (this.keys.has('ArrowRight')) this.playerAimYaw -= turnRate;
      if (this.keys.has('ArrowUp')) this.playerAimPitch = Math.max(-0.45, this.playerAimPitch - 1.1 * dt);
      if (this.keys.has('ArrowDown')) this.playerAimPitch = Math.min(0.55, this.playerAimPitch + 1.1 * dt);
      return;
    }

    const panSpeed = (95 + this.camDist * 0.85) * dt;
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const panUp = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const panDown = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const panLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const panRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const manualPan = panUp || panDown || panLeft || panRight;

    if (manualPan && this.cameraMode !== 'free') {
      this.cameraMode = 'free';
      this.followSquadFaction = null;
      this.followSquadIndex = null;
    }

    if (panUp) {
      this.camTarget.x += fwdX * panSpeed;
      this.camTarget.z += fwdZ * panSpeed;
    }
    if (panDown) {
      this.camTarget.x -= fwdX * panSpeed;
      this.camTarget.z -= fwdZ * panSpeed;
    }
    if (panLeft) {
      this.camTarget.x -= rightX * panSpeed;
      this.camTarget.z -= rightZ * panSpeed;
    }
    if (panRight) {
      this.camTarget.x += rightX * panSpeed;
      this.camTarget.z += rightZ * panSpeed;
    }
    // Q / E rotate camera smoothly around battlefield focus
    if (this.keys.has('KeyQ')) {
      this.camYaw += 1.25 * dt;
    }
    if (this.keys.has('KeyE')) {
      this.camYaw -= 1.25 * dt;
    }

    // Spectator assisted camera modes
    const lerpT = Math.min(1, dt * 5.0);
    if (this.cameraMode === 'overview') {
      this.camTarget.x += (0 - this.camTarget.x) * lerpT;
      this.camTarget.z += (0 - this.camTarget.z) * lerpT;
      this.camDist += (415 - this.camDist) * lerpT;
      this.camPitch += (1.15 - this.camPitch) * lerpT;
    } else if (this.cameraMode === 'follow') {
      let sq: TacticalSquad | undefined;
      if (this.followSquadFaction && this.followSquadIndex !== null) {
        const list = this.followSquadFaction === 'enemy' ? this.enemySquads : this.playerSquads;
        sq = list[this.followSquadIndex];
      }
      if (!sq || sq.aliveCount <= 0) {
        // Auto-switch to another living squad (preferring same faction)
        const primary = this.followSquadFaction === 'enemy' ? this.enemySquads : this.playerSquads;
        const secondary = this.followSquadFaction === 'enemy' ? this.playerSquads : this.enemySquads;
        const nextSq = primary.find((s) => s.aliveCount > 0) ?? secondary.find((s) => s.aliveCount > 0);
        if (nextSq) {
          this.followSquadFaction = nextSq.faction;
          this.followSquadIndex = nextSq.index;
          sq = nextSq;
        } else {
          this.cameraMode = 'free';
          this.followSquadFaction = null;
          this.followSquadIndex = null;
        }
      }
      if (sq && sq.aliveCount > 0) {
        this.camTarget.x += (sq.centroidX - this.camTarget.x) * lerpT;
        this.camTarget.z += (sq.centroidZ - this.camTarget.z) * lerpT;
      }
    }

    this.camTarget.x = Math.max(-FIELD_HALF_W, Math.min(FIELD_HALF_W, this.camTarget.x));
    this.camTarget.z = Math.max(-FIELD_HALF_H, Math.min(FIELD_HALF_H, this.camTarget.z));
  }

  private updateCameraTransform(): void {
    if (this.viewMode === 'action' && this.playerParticipates && this.playerWalker?.alive) {
      if (this.camera.fov !== 56) {
        this.camera.fov = 56;
        this.camera.updateProjectionMatrix();
      }
      const pw = this.playerWalker;
      const fwdX = Math.sin(this.playerAimYaw);
      const fwdZ = Math.cos(this.playerAimYaw);
      const rightX = Math.cos(this.playerAimYaw);
      const rightZ = -Math.sin(this.playerAimYaw);
      const camBack = 15.5;
      const camShoulder = 2.6;
      const camHeight = Math.max(2.6, pw.y + 6.9 + Math.sin(this.playerAimPitch) * 6.5);
      const cx = pw.x - fwdX * camBack + rightX * camShoulder;
      const cz = pw.z - fwdZ * camBack + rightZ * camShoulder;
      this.camera.position.set(cx, camHeight, cz);

      const lookDist = 60;
      const lookX = pw.x + fwdX * lookDist + rightX * 0.7;
      const lookY = Math.max(0.5, pw.y + 4.4 - Math.sin(this.playerAimPitch) * lookDist * 0.85);
      const lookZ = pw.z + fwdZ * lookDist + rightZ * 0.7;
      this.camera.lookAt(lookX, lookY, lookZ);
      this.camTarget.set(pw.x, 0, pw.z);
      return;
    }

    if (this.camera.fov !== 46) {
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
    }
    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist;
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.camYaw) * horiz,
      vert,
      this.camTarget.z + Math.cos(this.camYaw) * horiz
    );
    this.camera.lookAt(this.camTarget);
  }

  private stepSimulation(dt: number): void {
    this.elapsedSec += dt;
    if (this.allyAiLogCooldown > 0) {
      this.allyAiLogCooldown = Math.max(0, this.allyAiLogCooldown - dt);
    }

    // Spin tower radar dishes
    if (this.playerRadarDish) this.playerRadarDish.rotation.y += dt * 1.1;
    if (this.enemyRadarDish) this.enemyRadarDish.rotation.y -= dt * 1.1;

    // Regenerate Command Points & tick skill cooldowns
    this.commandPoints = Math.min(MAX_CP, this.commandPoints + CP_REGEN_PER_SEC * dt);
    for (const sk of COMMANDER_SKILLS) {
      if (this.skillCooldowns[sk.id] > 0) {
        this.skillCooldowns[sk.id] = Math.max(0, this.skillCooldowns[sk.id] - dt);
      }
    }

    // Update smoke zones
    for (let i = this.smokeZones.length - 1; i >= 0; i--) {
      const sz = this.smokeZones[i];
      sz.life -= dt;
      sz.group.rotation.y += dt * 0.18;
      const fade = Math.min(1, sz.life / 2.0);
      sz.group.scale.setScalar(0.92 + (1 - sz.life / sz.maxLife) * 0.16);
      sz.group.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          const mat = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (mat && mat.transparent) mat.opacity = 0.44 * fade;
        }
      });
      if (sz.life <= 0) {
        this.smokeGroup.remove(sz.group);
        this.smokeZones.splice(i, 1);
      }
    }

    // 1. Update Squad centroids, timers & stats
    this.updateSquadStats(this.playerSquads, dt);
    this.updateSquadStats(this.enemySquads, dt);

    // 2. Ally Commander AI (when Spectator / AI Delegation is enabled)
    if (this.allyAiControl) {
      this.allyCommanderTimer -= dt;
      if (this.allyCommanderTimer <= 0) {
        this.allyCommanderTimer = 1.35;
        this.stepAllyCommanderAi();
      }
    }

    // 2a. AI Commander Full-Voice Radio Orders & Disobedience Tracking for Participating Player
    this.stepAiCommanderOrdersForPlayer(dt);

    // 2b. Enemy Commander Real-Time AI
    this.enemyCommanderTimer -= dt;
    if (this.enemyCommanderTimer <= 0) {
      this.enemyCommanderTimer = 1.35;
      this.stepEnemyCommanderAi();
    }

    // 3. Step all 100 Walkers (shared physics, player direct action control, thruster dash, ammo/reload, combat)
    this.stepWalkers(dt);

    // 4. Tower auto-defense turrets
    this.stepTowerDefense(dt);

    // 5. Step Projectiles, FX & Thruster Trails
    this.stepProjectiles(dt);
    this.stepFx(dt);
    this.stepTrails(dt);

    // 6. Check Victory / Defeat conditions
    this.checkBattleOutcome();
  }

  private updateSquadStats(squads: TacticalSquad[], dt = 0): void {
    for (const sq of squads) {
      if (dt > 0) {
        if (sq.overdriveTimer > 0) sq.overdriveTimer = Math.max(0, sq.overdriveTimer - dt);
        if (sq.focusFireTimer > 0) sq.focusFireTimer = Math.max(0, sq.focusFireTimer - dt);
        if (sq.repairGlowTimer > 0) sq.repairGlowTimer = Math.max(0, sq.repairGlowTimer - dt);
      }

      let cx = 0;
      let cz = 0;
      let alive = 0;
      let hpSum = 0;
      let maxHpSum = 0;
      let aceAlive = false;
      let kills = 0;
      let dmg = 0;
      let anyInSmoke = false;

      for (const w of sq.walkers) {
        maxHpSum += w.maxHp;
        kills += w.kills;
        dmg += w.damageDealt;
        if (w.alive) {
          alive++;
          cx += w.x;
          cz += w.z;
          hpSum += w.hp;
          if (w.isAce) aceAlive = true;
          if (!anyInSmoke && this.smokeZones.length > 0 && this.isWalkerConcealedBySmoke(w)) {
            anyInSmoke = true;
          }
        }
      }
      sq.aliveCount = alive;
      sq.aceAlive = aceAlive;
      sq.hpRatio = maxHpSum > 0 ? hpSum / maxHpSum : 0;
      sq.kills = kills;
      sq.damageDealt = dmg;
      sq.inSmoke = anyInSmoke;
      if (alive > 0) {
        sq.centroidX = cx / alive;
        sq.centroidZ = cz / alive;
      }

      // Advance multi-waypoint queue when squad centroid reaches current waypoint
      if (sq.order === 'move' && sq.waypoints.length > 1 && alive > 0) {
        const curr = sq.waypoints[0];
        if (Math.hypot(curr.x - sq.centroidX, curr.z - sq.centroidZ) < 20) {
          sq.waypoints.shift();
          sq.targetX = sq.waypoints[0].x;
          sq.targetZ = sq.waypoints[0].z;
        }
      }
    }
  }

  private stepAllyCommanderAi(): void {
    const skipPlayerSq = this.playerParticipates && Boolean(this.playerWalker?.alive);
    const alivePlayerSquads = this.playerSquads.filter(
      (s) => s.aliveCount > 0 && (!skipPlayerSq || s.index !== this.playerSquadIndex)
    );
    const aliveEnemySquads = this.enemySquads.filter((s) => s.aliveCount > 0);
    if (alivePlayerSquads.length === 0 || aliveEnemySquads.length === 0) return;

    const threatsNearPlayerTower = aliveEnemySquads.filter(
      (s) => Math.hypot(s.centroidX - PLAYER_TOWER_POS.x, s.centroidZ - PLAYER_TOWER_POS.z) < 125
    );
    const playerTowerDamaged = this.playerTowerHp < TOWER_MAX_HP * 0.88;
    const defendersNeeded =
      threatsNearPlayerTower.length > 0 ? Math.min(4, threatsNearPlayerTower.length + (playerTowerDamaged ? 1 : 0)) : 0;

    const defenderSquads: TacticalSquad[] = [];
    const defenderSet = new Set<number>();
    if (defendersNeeded > 0) {
      const sortedByBase = [...alivePlayerSquads].sort(
        (a, b) =>
          Math.hypot(a.centroidX - PLAYER_TOWER_POS.x, a.centroidZ - PLAYER_TOWER_POS.z) -
          Math.hypot(b.centroidX - PLAYER_TOWER_POS.x, b.centroidZ - PLAYER_TOWER_POS.z)
      );
      for (let i = 0; i < Math.min(defendersNeeded, sortedByBase.length); i++) {
        const defSq = sortedByBase[i];
        defenderSet.add(defSq.index);
        defenderSquads.push(defSq);
        const threat = threatsNearPlayerTower[i % threatsNearPlayerTower.length];
        defSq.order = 'defend_base';
        defSq.targetSquadIndex = threat.index;
        defSq.targetX = threat.centroidX;
        defSq.targetZ = threat.centroidZ;
        defSq.waypoints = [{ x: threat.centroidX, z: threat.centroidZ }];
        defSq.formation = 'tight';
      }
    }

    const allyAdvantage = alivePlayerSquads.length >= aliveEnemySquads.length;
    const assaultSquads: TacticalSquad[] = [];
    const attackSquads: TacticalSquad[] = [];
    let notableFlank: { ally: TacticalSquad; enemy: TacticalSquad } | null = null;

    for (const sq of alivePlayerSquads) {
      if (defenderSet.has(sq.index)) continue;

      if (sq.centroidZ < -35 || (this.elapsedSec > 34 && allyAdvantage && sq.role.id !== 'artillery')) {
        sq.order = 'assault_tower';
        sq.targetX = ENEMY_TOWER_POS.x + ((sq.index % 5) - 2) * 22;
        sq.targetZ = ENEMY_TOWER_POS.z + 26;
        sq.waypoints = [{ x: sq.targetX, z: sq.targetZ }];
        sq.targetSquadIndex = null;
        sq.formation = sq.role.id === 'recon' ? 'spread' : 'tight';
        assaultSquads.push(sq);
        continue;
      }

      let bestTarget: TacticalSquad | null = null;
      let bestScore = Infinity;
      for (const es of aliveEnemySquads) {
        const d = Math.hypot(es.centroidX - sq.centroidX, es.centroidZ - sq.centroidZ);
        const roleBonus = sq.role.id === 'recon' && es.role.id === 'artillery' ? -60 : 0;
        const artBonus = sq.role.id === 'artillery' && es.formation === 'tight' ? -25 : 0;
        const weakBonus = es.hpRatio < 0.5 ? -38 : 0;
        const smokePenalty = es.inSmoke ? 80 : 0;
        const score = d + roleBonus + artBonus + weakBonus + smokePenalty;
        if (score < bestScore) {
          bestScore = score;
          bestTarget = es;
        }
      }

      if (bestTarget && bestScore < 235) {
        sq.order = 'attack_squad';
        sq.targetSquadIndex = bestTarget.index;
        sq.targetX = bestTarget.centroidX;
        sq.targetZ = bestTarget.centroidZ;
        sq.waypoints = [{ x: bestTarget.centroidX, z: bestTarget.centroidZ }];
        sq.formation = sq.role.id === 'artillery' || sq.role.id === 'recon' ? 'spread' : 'tight';
        attackSquads.push(sq);
        if (!notableFlank && sq.role.id === 'recon' && bestTarget.role.id === 'artillery') {
          notableFlank = { ally: sq, enemy: bestTarget };
        }
      } else {
        sq.order = 'assault_tower';
        sq.targetX = ENEMY_TOWER_POS.x + ((sq.index % 5) - 2) * 28;
        sq.targetZ = ENEMY_TOWER_POS.z + 32;
        sq.waypoints = [{ x: sq.targetX, z: sq.targetZ }];
        sq.targetSquadIndex = null;
        sq.formation = sq.role.id === 'artillery' || sq.role.id === 'recon' ? 'spread' : 'tight';
        assaultSquads.push(sq);
      }
    }

    // Emit throttled, readable tactical status notifications for spectators
    if (this.allyAiLogCooldown <= 0) {
      let directiveKey = '';
      let msg = '';
      let tone: 'info' | 'warn' | 'alert' | 'good' = 'info';

      if (defenderSquads.length > 0) {
        directiveKey = `defend_${defenderSquads.length}`;
        const lead = defenderSquads[0];
        const extra = defenderSquads.length > 1 ? `ほか${defenderSquads.length - 1}部隊` : '';
        msg = `[味方AI] ${lead.label}${extra} → 味方作戦基地の防衛・迎撃へ急行！`;
        tone = 'warn';
      } else if (assaultSquads.length >= 2) {
        directiveKey = `assault_${assaultSquads.length}`;
        const lead = assaultSquads[0];
        msg = `[味方AI] ${lead.label}ほか${assaultSquads.length - 1}部隊 → 敵司令タワー強襲を下令！`;
        tone = 'good';
      } else if (notableFlank) {
        directiveKey = `flank_${notableFlank.ally.index}_${notableFlank.enemy.index}`;
        msg = `[味方AI] ${notableFlank.ally.label}（偵察）→ 敵${notableFlank.enemy.label}（砲撃）へ側面奇襲！`;
        tone = 'info';
      } else if (attackSquads.length > 0) {
        directiveKey = `engage_${attackSquads[0].index}_${attackSquads[0].targetSquadIndex ?? -1}`;
        const lead = attackSquads[0];
        const target = lead.targetSquadIndex !== null ? this.enemySquads[lead.targetSquadIndex] : null;
        if (target && target.aliveCount > 0) {
          msg = `[味方AI] ${lead.label}ほか${Math.max(0, attackSquads.length - 1)}部隊 → 敵${target.label}【${target.acePilot.name}】と交戦指示`;
          tone = 'info';
        }
      }

      if (msg && directiveKey !== this.allyLastDirectiveKey) {
        this.allyLastDirectiveKey = directiveKey;
        this.allyAiLogCooldown = 5.5;
        this.cb.onLog(msg, tone);
      }
    }

    // Automatically evaluate & activate Tactical Skills using shared CP and cooldowns
    this.stepAllyCommanderSkills(alivePlayerSquads, aliveEnemySquads);
  }

  private stepAllyCommanderSkills(
    alivePlayerSquads: TacticalSquad[],
    aliveEnemySquads: TacticalSquad[]
  ): void {
    if (this.elapsedSec < 4.5) return;

    const minDistToEnemy = (sq: TacticalSquad): number => {
      let best = Infinity;
      for (const es of aliveEnemySquads) {
        const d = Math.hypot(es.centroidX - sq.centroidX, es.centroidZ - sq.centroidZ);
        if (d < best) best = d;
      }
      if (this.enemyTowerHp > 0) {
        const td = Math.hypot(ENEMY_TOWER_POS.x - sq.centroidX, ENEMY_TOWER_POS.z - sq.centroidZ);
        if (td < best) best = td;
      }
      return best;
    };

    // 1. Emergency Resupply / Repair when frontline squads are damaged
    const resupplySpec = getCommanderSkillSpec('resupply');
    if (this.skillCooldowns.resupply <= 0.05 && this.commandPoints >= resupplySpec.cpCost) {
      const damaged = alivePlayerSquads
        .filter((s) => s.hpRatio < 0.65 && s.repairGlowTimer <= 0)
        .sort((a, b) => a.hpRatio - b.hpRatio)
        .slice(0, 3);
      if (damaged.length >= 2 || (damaged.length === 1 && damaged[0].hpRatio < 0.45)) {
        this.triggerTacticalSkill('resupply', damaged, true);
        return;
      }
    }

    // 2. Smoke Screen for threatened artillery / damaged engaged squads
    const smokeSpec = getCommanderSkillSpec('smoke');
    if (this.skillCooldowns.smoke <= 0.05 && this.commandPoints >= smokeSpec.cpCost) {
      const threatened = alivePlayerSquads
        .filter((s) => !s.inSmoke && minDistToEnemy(s) < 115 && (s.hpRatio < 0.72 || s.role.id === 'artillery'))
        .sort((a, b) => a.hpRatio - b.hpRatio)
        .slice(0, 2);
      if (threatened.length > 0) {
        this.triggerTacticalSkill('smoke', threatened, true);
        return;
      }
    }

    // 3. Focus Fire for engaged ranged / artillery / heavy squads
    const focusSpec = getCommanderSkillSpec('focus_fire');
    if (this.skillCooldowns.focus_fire <= 0.05 && this.commandPoints >= focusSpec.cpCost) {
      const shooters = alivePlayerSquads
        .filter((s) => s.focusFireTimer <= 0 && minDistToEnemy(s) < s.role.range * 1.35)
        .sort((a, b) => (b.role.id === 'artillery' ? 1 : 0) - (a.role.id === 'artillery' ? 1 : 0))
        .slice(0, 4);
      if (shooters.length >= 2) {
        this.triggerTacticalSkill('focus_fire', shooters, true);
        return;
      }
    }

    // 4. Overdrive for offensive push / tower assault
    const odSpec = getCommanderSkillSpec('overdrive');
    if (this.skillCooldowns.overdrive <= 0.05 && this.commandPoints >= odSpec.cpCost) {
      const pushers = alivePlayerSquads
        .filter(
          (s) =>
            s.overdriveTimer <= 0 &&
            (s.order === 'assault_tower' || s.order === 'attack_squad') &&
            minDistToEnemy(s) < 145
        )
        .slice(0, 4);
      if (pushers.length >= 2) {
        this.triggerTacticalSkill('overdrive', pushers, true);
      }
    }
  }

  private stepEnemyCommanderAi(): void {
    const threatsNearEnemyTower = this.playerSquads.filter(
      (s) => s.aliveCount > 0 && Math.hypot(s.centroidX - ENEMY_TOWER_POS.x, s.centroidZ - ENEMY_TOWER_POS.z) < 125
    );

    const alivePlayerSquads = this.playerSquads.filter((s) => s.aliveCount > 0);
    const aliveEnemySquads = this.enemySquads.filter((s) => s.aliveCount > 0);
    if (alivePlayerSquads.length === 0 || aliveEnemySquads.length === 0) return;

    const enemyTowerDamaged = this.enemyTowerHp < TOWER_MAX_HP * 0.88;
    const defendersNeeded =
      threatsNearEnemyTower.length > 0 ? Math.min(4, threatsNearEnemyTower.length + (enemyTowerDamaged ? 1 : 0)) : 0;

    const defenderSet = new Set<number>();
    if (defendersNeeded > 0) {
      const sortedByBase = [...aliveEnemySquads].sort(
        (a, b) =>
          Math.hypot(a.centroidX - ENEMY_TOWER_POS.x, a.centroidZ - ENEMY_TOWER_POS.z) -
          Math.hypot(b.centroidX - ENEMY_TOWER_POS.x, b.centroidZ - ENEMY_TOWER_POS.z)
      );
      for (let i = 0; i < Math.min(defendersNeeded, sortedByBase.length); i++) {
        const defSq = sortedByBase[i];
        defenderSet.add(defSq.index);
        const threat = threatsNearEnemyTower[i % threatsNearEnemyTower.length];
        defSq.order = 'attack_squad';
        defSq.targetSquadIndex = threat.index;
        defSq.targetX = threat.centroidX;
        defSq.targetZ = threat.centroidZ;
        defSq.waypoints = [{ x: threat.centroidX, z: threat.centroidZ }];
        defSq.formation = 'tight';
      }
    }

    const enemyAdvantage = aliveEnemySquads.length >= alivePlayerSquads.length;
    for (const sq of aliveEnemySquads) {
      if (defenderSet.has(sq.index)) continue;

      if (sq.centroidZ > 35 || (this.elapsedSec > 34 && enemyAdvantage && sq.role.id !== 'artillery')) {
        sq.order = 'assault_tower';
        sq.targetX = PLAYER_TOWER_POS.x + ((sq.index % 5) - 2) * 22;
        sq.targetZ = PLAYER_TOWER_POS.z - 26;
        sq.waypoints = [{ x: sq.targetX, z: sq.targetZ }];
        sq.targetSquadIndex = null;
        sq.formation = sq.role.id === 'recon' ? 'spread' : 'tight';
        continue;
      }

      let bestTarget: TacticalSquad | null = null;
      let bestScore = Infinity;
      for (const ps of alivePlayerSquads) {
        const d = Math.hypot(ps.centroidX - sq.centroidX, ps.centroidZ - sq.centroidZ);
        const roleBonus = sq.role.id === 'recon' && ps.role.id === 'artillery' ? -60 : 0;
        const weakBonus = ps.hpRatio < 0.5 ? -38 : 0;
        const smokePenalty = ps.inSmoke ? 80 : 0;
        const score = d + roleBonus + weakBonus + smokePenalty;
        if (score < bestScore) {
          bestScore = score;
          bestTarget = ps;
        }
      }

      if (bestTarget && bestScore < 230) {
        sq.order = 'attack_squad';
        sq.targetSquadIndex = bestTarget.index;
        sq.targetX = bestTarget.centroidX;
        sq.targetZ = bestTarget.centroidZ;
        sq.waypoints = [{ x: bestTarget.centroidX, z: bestTarget.centroidZ }];
        sq.formation = sq.role.id === 'artillery' || sq.role.id === 'recon' ? 'spread' : 'tight';
      } else {
        sq.order = 'assault_tower';
        sq.targetX = PLAYER_TOWER_POS.x + ((sq.index % 5) - 2) * 28;
        sq.targetZ = PLAYER_TOWER_POS.z - 32;
        sq.waypoints = [{ x: sq.targetX, z: sq.targetZ }];
        sq.targetSquadIndex = null;
      }
    }
  }

  private getBoostColorHex(w: TacticalWalker, isShotDash: boolean): number {
    if (w.isAce) {
      if (w.faction === 'player') return isShotDash ? 0xffe46b : 0x6ef8ff;
      return isShotDash ? 0xff52b8 : 0xff8a3d;
    }
    if (w.faction === 'player') return isShotDash ? 0x7ef6ff : 0x45c8ff;
    return isShotDash ? 0xff7c48 : 0xff4e3b;
  }

  private spawnTrail(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    length: number,
    thickness: number,
    hexColor: number,
    maxAge = 0.24
  ): void {
    const slot = this.trails.find((t) => !t.active);
    if (!slot) return;
    const horiz = Math.hypot(dirX, dirZ) || 0.0001;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.yaw = Math.atan2(dirX, dirZ);
    slot.pitch = -Math.atan2(dirY, horiz);
    slot.length = length;
    slot.thickness = thickness;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.color.setHex(hexColor);
  }

  private findCommanderCoverPoint(
    wx: number,
    wz: number,
    threatX: number,
    threatZ: number,
    anchorX: number,
    anchorZ: number,
    maxLeash: number,
    colliders: AABB[]
  ): { x: number; z: number } | null {
    let bestX = 0;
    let bestZ = 0;
    let bestScore = Infinity;
    let found = false;
    const maxLeashSq = (maxLeash + 12) * (maxLeash + 12);

    for (let k = 0; k < colliders.length; k++) {
      const c = colliders[k];
      if (c.height < 3.0) continue;
      if (Math.abs(c.minX) > FIELD_HALF_W - 8 || Math.abs(c.minZ) > FIELD_HALF_H - 8) continue;
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const dSelfSq = (cx - wx) * (cx - wx) + (cz - wz) * (cz - wz);
      if (dSelfSq > 34 * 34) continue;

      const awayX = cx - threatX;
      const awayZ = cz - threatZ;
      const awayLen = Math.hypot(awayX, awayZ);
      if (awayLen < 1.0) continue;

      const halfW = (c.maxX - c.minX) * 0.5;
      const halfD = (c.maxZ - c.minZ) * 0.5;
      const offset = Math.max(halfW, halfD) + 3.6;
      const px = Math.max(-FIELD_HALF_W + 10, Math.min(FIELD_HALF_W - 10, cx + (awayX / awayLen) * offset));
      const pz = Math.max(-FIELD_HALF_H + 10, Math.min(FIELD_HALF_H - 10, cz + (awayZ / awayLen) * offset));

      const dAnchorSq = (px - anchorX) * (px - anchorX) + (pz - anchorZ) * (pz - anchorZ);
      if (dAnchorSq > maxLeashSq) continue;

      const score = Math.sqrt(dSelfSq) + Math.sqrt(dAnchorSq) * 0.35;
      if (score < bestScore) {
        bestScore = score;
        bestX = px;
        bestZ = pz;
        found = true;
      }
    }
    return found ? { x: bestX, z: bestZ } : null;
  }

  private triggerWalkerShotDash(
    w: TacticalWalker,
    dirX: number,
    dirZ: number,
    baseSpeed: number,
    overdriveOn: boolean
  ): void {
    const len = Math.hypot(dirX, dirZ);
    if (len < 0.01) return;
    const nx = dirX / len;
    const nz = dirZ / len;

    w.shotDashDuration = w.isAce ? 0.26 : 0.22;
    w.shotDashTimer = w.shotDashDuration;
    w.shotDashDirX = nx;
    w.shotDashDirZ = nz;
    const burstMult = w.isAce ? 2.55 : w.role.id === 'recon' ? 2.35 : 2.1;
    w.shotDashSpeed = baseSpeed * burstMult * (overdriveOn ? 1.2 : 1.0);

    if (w.isAce && w.rankSkill) {
      const baseCd = 1.48 - w.rankSkill.prog * 0.62;
      w.shotDashCd = Math.max(0.68, baseCd * (overdriveOn ? 0.52 : 1.0));
    } else {
      const roleCd =
        w.role.id === 'recon'
          ? 1.5
          : w.role.id === 'assault'
          ? 1.95
          : w.role.id === 'general'
          ? 2.5
          : w.role.id === 'artillery'
          ? 2.9
          : 3.6;
      w.shotDashCd = roleCd * (overdriveOn ? 0.58 : 1.0);
    }

    w.fuel = Math.max(0, w.fuel - (w.isAce ? 11 : 14));
    w.heat = Math.min(100, w.heat + (w.isAce ? 4.5 : 6.0));
    w.trailFxTimer = 0;

    // Vivid overhead burst + directional jet streak so evasions pop from top-down camera
    const boostCol = this.getBoostColorHex(w, true);
    this.spawnFx(w.x - nx * 1.8, w.y + 2.6, w.z - nz * 1.8, boostCol, w.isAce ? 1.5 : 1.1, w.isAce ? 4.2 : 3.0, 0.26);
    this.spawnTrail(
      w.x - nx * 3.2,
      w.y + 2.5,
      w.z - nz * 3.2,
      nx,
      0,
      nz,
      w.isAce ? 11.5 : 8.5,
      w.isAce ? 1.45 : 1.05,
      boostCol,
      0.30
    );

    this.maneuverStats.totalShotDashes++;
    if (w.isAce) this.maneuverStats.aceShotDashes++;
  }

  private triggerWalkerJumpOrHover(
    w: TacticalWalker,
    wantHover: boolean,
    targetAlt: number,
    overdriveOn: boolean
  ): void {
    if (w.stats.locomotion === 'tank' || w.maxAlt <= 0) return;

    if (w.grounded) {
      w.vy = Math.max(17.5, w.stats.jumpPower * 1.18);
      w.grounded = false;
    } else if (w.vy < 8) {
      w.vy = Math.max(w.vy + 11, 12);
    }

    if (wantHover) {
      w.flying = true;
      w.flightTargetAlt = Math.max(7.5, Math.min(w.maxAlt, targetAlt));
      w.flightTimer =
        w.isAce && w.persona?.id === 'aerial_ace'
          ? 2.2 + Math.random() * 1.3
          : w.isAce
          ? 1.5 + Math.random() * 1.0
          : 1.1 + Math.random() * 0.8;
    }

    const baseCd =
      w.isAce && w.persona?.id === 'aerial_ace'
        ? 2.1
        : w.isAce
        ? 3.0
        : w.role.id === 'recon'
        ? 3.2
        : 4.4;
    w.flightCooldown = baseCd * (overdriveOn ? 0.65 : 1.0);
    w.fuel = Math.max(0, w.fuel - 12);
    w.heat = Math.min(100, w.heat + 5.0);

    // Takeoff thruster plume & vertical streak visible from overhead view
    const boostCol = this.getBoostColorHex(w, false);
    this.spawnFx(w.x, w.y + 1.0, w.z, boostCol, 1.4, w.isAce ? 4.8 : 3.6, 0.30);
    this.spawnTrail(w.x, w.y + 2.4, w.z, 0.001, 1.0, 0.001, w.isAce ? 7.2 : 5.4, w.isAce ? 1.25 : 0.95, boostCol, 0.28);

    this.maneuverStats.totalJumps++;
    if (w.isAce) this.maneuverStats.aceJumps++;
  }

  private findPlayerAimTarget(pw: TacticalWalker): {
    tx: number;
    ty: number;
    tz: number;
    targetWalker: TacticalWalker | null;
    targetTower: boolean;
  } {
    const fwdX = Math.sin(this.playerAimYaw) * Math.cos(this.playerAimPitch);
    const fwdY = -Math.sin(this.playerAimPitch);
    const fwdZ = Math.cos(this.playerAimYaw) * Math.cos(this.playerAimPitch);
    const originX = pw.x;
    const originY = pw.y + 4.2;
    const originZ = pw.z;

    let bestWalker: TacticalWalker | null = null;
    let bestScore = Infinity;
    const weaponRange = Math.max(125, pw.primaryWeapon.projectileSpeed * pw.primaryWeapon.projectileLife);
    const maxAimRange = Math.min(240, weaponRange * 1.15);

    for (const ew of this.allWalkers) {
      if (!ew.alive || ew.faction !== 'enemy') continue;
      const dx = ew.x - originX;
      const dy = ew.y + 3.2 - originY;
      const dz = ew.z - originZ;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxAimRange || dist < 1.5) continue;
      const dot = (dx * fwdX + dy * fwdY + dz * fwdZ) / dist;
      if (dot < 0.935) continue; // ~20 deg soft aim cone
      const score = (1 - dot) * 320 + dist * 0.25;
      if (score < bestScore) {
        bestScore = score;
        bestWalker = ew;
      }
    }

    if (bestWalker) {
      this.playerTargetLocked = true;
      const esq = this.enemySquads[bestWalker.squadIndex];
      this.playerTargetName = bestWalker.isAce && esq ? `敵エース ${esq.acePilot.name}` : `敵${esq?.label ?? '機体'}`;
      return { tx: bestWalker.x, ty: bestWalker.y + 3.2, tz: bestWalker.z, targetWalker: bestWalker, targetTower: false };
    }

    // Check Enemy Command Tower under crosshair
    if (this.enemyTowerHp > 0) {
      const dx = ENEMY_TOWER_POS.x - originX;
      const dy = 14 - originY;
      const dz = ENEMY_TOWER_POS.z - originZ;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < maxAimRange + 25) {
        const dot = (dx * fwdX + dy * fwdY + dz * fwdZ) / Math.max(1, dist);
        if (dot > 0.92) {
          this.playerTargetLocked = true;
          this.playerTargetName = '敵作戦基地（司令タワー）';
          return { tx: ENEMY_TOWER_POS.x, ty: 12, tz: ENEMY_TOWER_POS.z, targetWalker: null, targetTower: true };
        }
      }
    }

    this.playerTargetLocked = false;
    this.playerTargetName = '';
    const fallbackDist = 110;
    return {
      tx: originX + fwdX * fallbackDist,
      ty: Math.max(1.2, originY + fwdY * fallbackDist),
      tz: originZ + fwdZ * fallbackDist,
      targetWalker: null,
      targetTower: false,
    };
  }

  private stepPlayerDirectControl(w: TacticalWalker, dt: number, colliders: AABB[]): void {
    const squad = this.playerSquads[w.squadIndex];
    if (this.playerPackCd > 0) this.playerPackCd = Math.max(0, this.playerPackCd - dt);
    if (this.playerSkillCd > 0) this.playerSkillCd = Math.max(0, this.playerSkillCd - dt);
    if (this.playerOverdriveTimer > 0) this.playerOverdriveTimer = Math.max(0, this.playerOverdriveTimer - dt);
    const selfOverdrive = this.playerOverdriveTimer > 0;
    const overdriveOn = squad.overdriveTimer > 0 || selfOverdrive;
    const focusOn = squad.focusFireTimer > 0;
    if (this.actionFireLCd > 0) this.actionFireLCd = Math.max(0, this.actionFireLCd - dt);

    // Camera-relative movement (W/S/A/D)
    let moveFwd = 0;
    let moveStrafe = 0;
    if (this.viewMode === 'action') {
      if (this.keys.has('KeyW')) moveFwd += 1;
      if (this.keys.has('KeyS')) moveFwd -= 1;
      if (this.keys.has('KeyD')) moveStrafe += 1;
      if (this.keys.has('KeyA')) moveStrafe -= 1;
    }

    const fwdX = Math.sin(this.playerAimYaw);
    const fwdZ = Math.cos(this.playerAimYaw);
    const rightX = -Math.cos(this.playerAimYaw);
    const rightZ = Math.sin(this.playerAimYaw);

    let dirX = fwdX * moveFwd + rightX * moveStrafe;
    let dirZ = fwdZ * moveFwd + rightZ * moveStrafe;
    const dirLen = Math.hypot(dirX, dirZ);
    if (dirLen > 0.01) {
      dirX /= dirLen;
      dirZ /= dirLen;
    }

    const wantDash =
      this.viewMode === 'action' &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      w.fuel > 4 &&
      !w.overheated &&
      dirLen > 0.01;

    const baseSpeed = Math.max(22, w.role.speed * 1.28 * Math.max(0.78, Math.min(1.42, w.stats.speedMult)));
    const dashMult = wantDash ? Math.max(1.65, w.stats.dashMult * 1.38) : 1.0;
    const maxSpeed = baseSpeed * dashMult * (overdriveOn ? 1.36 : 1.0);
    const heatFactor = selfOverdrive ? 0.4 : 1.0;

    if (wantDash) {
      w.dashTimer = 0.14;
      w.fuel = Math.max(0, w.fuel - 24 * w.stats.fuelBurnMult * dt);
      w.heat = Math.min(100, w.heat + 10 * w.stats.dashHeatMult * heatFactor * dt);
      if (w.heat >= 100) w.overheated = true;
      if (w.trailFxTimer <= 0) {
        w.trailFxTimer = 0.07;
        this.spawnTrail(w.x - dirX * 2.2, w.y + 2.4, w.z - dirZ * 2.2, dirX, 0, dirZ, 8.5, 1.15, 0x78ffaa, 0.24);
      }
    }

    const accel = Math.min(1, dt * (wantDash ? 12 : 8.5) * Math.max(0.8, Math.min(1.35, w.stats.accelMult)));
    w.vx += (dirX * maxSpeed - w.vx) * accel;
    w.vz += (dirZ * maxSpeed - w.vz) * accel;

    // Jump & Hover Flight (Space)
    const holdSpace = this.viewMode === 'action' && this.keys.has('Space');
    if (holdSpace && w.maxAlt > 0 && w.fuel > 3 && !w.overheated) {
      if (w.grounded) {
        w.vy = Math.max(19, w.stats.jumpPower * 1.25);
        w.grounded = false;
        w.flying = true;
        w.fuel = Math.max(0, w.fuel - 8 * w.stats.fuelBurnMult);
        this.spawnFx(w.x, w.y + 1.0, w.z, 0x78ffaa, 1.2, 3.8, 0.24);
      } else {
        w.flying = true;
        w.vy = Math.min(14, w.vy + Math.max(36, w.stats.flightThrust * 1.6) * dt);
        w.fuel = Math.max(0, w.fuel - 22 * w.stats.fuelBurnMult * dt);
        w.heat = Math.min(100, w.heat + 8 * heatFactor * dt);
      }
    } else {
      w.flying = false;
    }

    // Vertical physics
    if (!w.grounded || w.y > 0) {
      w.vy -= 30 * dt;
      w.y += w.vy * dt;
      if (w.y > w.maxAlt) {
        w.y = w.maxAlt;
        if (w.vy > 0) w.vy = 0;
      }
      if (w.y <= 0) {
        w.y = 0;
        w.vy = 0;
        w.grounded = true;
        w.flying = false;
      }
    }

    // Horizontal collision & bounds
    const nextX = Math.max(-FIELD_HALF_W + 10, Math.min(FIELD_HALF_W - 10, w.x + w.vx * dt));
    const nextZ = Math.max(-FIELD_HALF_H + 10, Math.min(FIELD_HALF_H - 10, w.z + w.vz * dt));
    if (w.y < 6.5) {
      const resolved = resolveCircleAABB(nextX, nextZ, 2.8, colliders, FIELD_HALF_W);
      w.x = resolved.x;
      w.z = resolved.z;
    } else {
      w.x = nextX;
      w.z = nextZ;
    }

    w.yaw = this.playerAimYaw + Math.PI;
    w.aimYaw = this.playerAimYaw;

    // Crosshair target lock
    const aim = this.findPlayerAimTarget(w);

    // Manual Reload (KeyR)
    const reloadMult = w.stats.reloadMult * (selfOverdrive ? 0.65 : 1.0);
    if (this.viewMode === 'action' && this.keys.has('KeyR') && w.reloadTimer <= 0 && w.ammo < w.magSize) {
      w.reloadTimer = Math.max(0.7, w.primaryWeapon.reloadTime * reloadMult);
    }

    const rangedPowerMult = w.stats.damageMult * w.stats.rangedDamageMult;

    // Right-Hand Primary Weapon (Left Click or KeyJ)
    const wantFireR = this.viewMode === 'action' && (this.actionMouseDownL || this.keys.has('KeyJ'));
    if (wantFireR && w.fireCd <= 0 && w.reloadTimer <= 0 && !w.overheated) {
      if (w.primaryWeapon.isMelee) {
        this.performPlayerMelee(w, w.primaryWeapon, false);
        w.fireCd = Math.max(0.32, w.primaryWeapon.fireInterval * w.stats.meleeCooldownMult);
      } else {
        const dmg =
          Math.max(24, w.primaryWeapon.damage * 1.15) *
          rangedPowerMult *
          (overdriveOn ? 1.3 : 1.0) *
          (focusOn ? 1.35 : 1.0);
        this.spawnProjectile(w, w.primaryWeapon, aim.tx, aim.ty, aim.tz, dmg, focusOn);
        if (w.rig) triggerWalkerRangedFire(w.rig, false);
        this.cb.audio.playWeaponSound(w.primaryWeapon.sound);
        w.fireCd = Math.max(0.09, w.primaryWeapon.fireInterval * (overdriveOn ? 0.62 : 0.85));
        w.ammo = Math.max(0, w.ammo - 1);
        w.heat = Math.min(100, w.heat + (w.primaryWeapon.heatPerShot ?? 2.2) * 0.55 * heatFactor);
        if (w.ammo <= 0) {
          w.reloadTimer = Math.max(0.8, w.primaryWeapon.reloadTime * reloadMult);
        }
      }
    }

    // Left-Hand Secondary Weapon (Right Click or KeyK)
    const wantFireL = this.viewMode === 'action' && (this.actionMouseDownR || this.keys.has('KeyK'));
    if (wantFireL && this.actionFireLCd <= 0 && !w.overheated) {
      if (w.secondaryWeapon.isMelee) {
        this.performPlayerMelee(w, w.secondaryWeapon, true);
        this.actionFireLCd = Math.max(0.35, w.secondaryWeapon.fireInterval * w.stats.meleeCooldownMult);
      } else {
        const dmg =
          Math.max(20, w.secondaryWeapon.damage * 1.1) *
          rangedPowerMult *
          (overdriveOn ? 1.3 : 1.0) *
          (focusOn ? 1.35 : 1.0);
        this.spawnProjectile(w, w.secondaryWeapon, aim.tx, aim.ty, aim.tz, dmg, focusOn);
        if (w.rig) triggerWalkerRangedFire(w.rig, true);
        this.cb.audio.playWeaponSound(w.secondaryWeapon.sound);
        this.actionFireLCd = Math.max(0.11, w.secondaryWeapon.fireInterval * (overdriveOn ? 0.62 : 0.88));
        w.heat = Math.min(100, w.heat + (w.secondaryWeapon.heatPerShot ?? 2.2) * 0.5 * heatFactor);
      }
    }

    // Shoulder Ordnance (KeyE / KeyG / KeyF)
    const wantShoulder =
      this.viewMode === 'action' && (this.keys.has('KeyE') || this.keys.has('KeyG') || this.keys.has('KeyF'));
    if (wantShoulder && w.shoulderCd <= 0 && !w.overheated) {
      const shd = w.stats.shoulderSpec;
      const dmg = Math.max(70, shd.damage * 1.15) * w.stats.damageMult * (overdriveOn ? 1.25 : 1.0);
      this.spawnShoulderProjectile(
        w,
        aim.tx,
        aim.ty,
        aim.tz,
        dmg,
        aim.targetWalker ? aim.targetWalker.id : -1,
        focusOn
      );
      if (w.rig) triggerWalkerShoulderFire(w.rig);
      this.cb.audio.playWeaponSound('rocket');
      w.shoulderCd = Math.max(2.2, shd.cooldown * 0.72 * w.stats.ordnanceCooldownMult);
      w.heat = Math.min(100, w.heat + 10 * heatFactor);
    }

    // Backpack Equipment (KeyQ)
    if (this.viewMode === 'action' && this.keys.has('KeyQ') && this.playerPackCd <= 0) {
      this.triggerPlayerBackpack(w, aim);
    }

    // Special Active Skill (KeyX)
    if (this.viewMode === 'action' && this.keys.has('KeyX') && this.playerSkillCd <= 0) {
      this.triggerPlayerActiveSkill(w, aim);
    }

    // Keep player's squad anchor synced with player position for HUD & minimap clarity
    squad.targetX = w.x;
    squad.targetZ = w.z;
  }

  private triggerPlayerBackpack(
    w: TacticalWalker,
    aim: { tx: number; ty: number; tz: number; targetWalker: TacticalWalker | null; targetTower: boolean }
  ): void {
    const bp = w.stats.backpackSpec;
    this.playerPackCd = Math.max(4.0, bp.cooldown * w.stats.ordnanceCooldownMult);

    if (bp.kind === 'smoke') {
      const radius = Math.max(22, bp.smokeRadius ?? 26);
      const dur = Math.max(7, bp.smokeDuration ?? 9);
      this.spawnSmokeZone('player', w.x, w.z, radius, dur);
      this.cb.audio.playWeaponSound('smoke' as never);
      this.cb.onLog(`☁ 自機バックパック【${w.stats.pack.name}】発動！煙幕展開`, 'good');
    } else if (bp.kind === 'missile') {
      const count = Math.max(3, Math.min(8, bp.salvoCount ?? 4));
      const dmg = Math.max(45, (bp.damage ?? 55) * w.stats.damageMult);
      for (let i = 0; i < count; i++) {
        const offAng = ((i - (count - 1) * 0.5) / Math.max(1, count)) * 0.55;
        const spreadX = aim.tx + Math.sin(this.playerAimYaw + offAng) * 10;
        const spreadZ = aim.tz + Math.cos(this.playerAimYaw + offAng) * 10;
        this.spawnShoulderProjectile(
          w,
          spreadX,
          aim.ty,
          spreadZ,
          dmg,
          aim.targetWalker ? aim.targetWalker.id : -1,
          false
        );
      }
      this.cb.audio.playWeaponSound('missile');
      this.cb.onLog(`🚀 自機バックパック【${w.stats.pack.name}】斉射（${count}発）！`, 'good');
    } else if (bp.kind === 'drone') {
      if ((bp.droneHealPerSec ?? 0) > 0) {
        const heal = Math.round(w.maxHp * 0.24);
        w.hp = Math.min(w.maxHp, w.hp + heal);
        this.spawnFx(w.x, w.y + 4.2, w.z, 0x78ffaa, 2.2, 6.2, 0.45);
      }
      // Fire 4 autonomous drone laser bolts at nearest enemies within 85m
      const enemies = this.allWalkers
        .filter((ew) => ew.alive && ew.faction === 'enemy' && Math.hypot(ew.x - w.x, ew.z - w.z) <= 95)
        .sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z))
        .slice(0, 4);
      const dmg = Math.max(42, (bp.droneDamage ?? 34) * 1.45 * w.stats.damageMult);
      for (const ew of enemies) {
        this.damageWalker(ew, dmg, 'laser', w.id, w.x, w.z, 0.2);
        this.spawnTrail(w.x, w.y + 5.5, w.z, ew.x - w.x, ew.y + 3.2 - (w.y + 5.5), ew.z - w.z, Math.hypot(ew.x - w.x, ew.z - w.z), 0.55, 0x52f0ff, 0.28);
        this.spawnFx(ew.x, ew.y + 3.2, ew.z, 0x52f0ff, 1.4, 3.6, 0.25);
      }
      this.cb.audio.playWeaponSound('laser');
      this.cb.onLog(`🛰 自機ドローン【${w.stats.pack.name}】起動！`, 'good');
    } else {
      // overboost
      w.fuel = Math.min(w.maxFuel, w.fuel + (bp.overboostFuel ?? 65));
      w.heat = Math.max(0, w.heat - (bp.overboostCool ?? 55));
      w.overheated = false;
      const fwdX = Math.sin(this.playerAimYaw);
      const fwdZ = Math.cos(this.playerAimYaw);
      w.vx += fwdX * 32;
      w.vz += fwdZ * 32;
      this.spawnFx(w.x, w.y + 2.8, w.z, 0x52f0ff, 2.0, 6.4, 0.35);
      this.cb.audio.playUiClick();
      this.cb.onLog(`⚡ 自機オーバーブースト【${w.stats.pack.name}】噴射！燃料＆排熱回復`, 'good');
    }
  }

  public triggerPlayerActiveSkillDebug(): boolean {
    const w = this.playerWalker;
    if (!this.active || !this.playerParticipates || !w || !w.alive || this.playerSkillCd > 0) return false;
    const aim = this.findPlayerAimTarget(w);
    this.triggerPlayerActiveSkill(w, aim);
    return true;
  }

  private triggerPlayerActiveSkill(
    w: TacticalWalker,
    aim: { tx: number; ty: number; tz: number; targetWalker: TacticalWalker | null; targetTower: boolean }
  ): void {
    const sk = w.stats.activeSkill;
    this.playerSkillCd = Math.max(6.0, w.stats.effectiveSkillCooldown);

    if (sk.id === 'overload_salvo') {
      const dmg = Math.round(78 * w.stats.damageMult);
      for (let i = 0; i < 8; i++) {
        const angOff = ((i - 3.5) / 4) * 0.65;
        const tx = aim.tx + Math.sin(this.playerAimYaw + angOff) * 14;
        const tz = aim.tz + Math.cos(this.playerAimYaw + angOff) * 14;
        this.spawnShoulderProjectile(w, tx, aim.ty, tz, dmg, aim.targetWalker ? aim.targetWalker.id : -1, true);
      }
      this.cb.audio.playWeaponSound('missile');
      this.spawnFx(w.x, w.y + 5.0, w.z, 0xff9442, 2.2, 6.8, 0.35);
    } else if (sk.id === 'hyper_beam') {
      const fwdX = Math.sin(this.playerAimYaw);
      const fwdZ = Math.cos(this.playerAimYaw);
      const beamLen = 135;
      const beamDmg = Math.round(210 * w.stats.damageMult);
      this.spawnTrail(w.x + fwdX * 4, w.y + 4.4, w.z + fwdZ * 4, fwdX, 0, fwdZ, beamLen, 2.4, 0x52f0ff, 0.5);
      for (const ew of this.allWalkers) {
        if (!ew.alive || ew.faction !== 'enemy') continue;
        const dx = ew.x - w.x;
        const dz = ew.z - w.z;
        const proj = dx * fwdX + dz * fwdZ;
        if (proj < 0 || proj > beamLen) continue;
        const perp = Math.abs(dx * -fwdZ + dz * fwdX);
        if (perp <= 8.5) {
          this.damageWalker(ew, beamDmg, 'laser', w.id, w.x, w.z, 0.55);
          this.spawnFx(ew.x, ew.y + 3.4, ew.z, 0x52f0ff, 2.2, 6.2, 0.36);
        }
      }
      if (this.enemyTowerHp > 0) {
        const tdx = ENEMY_TOWER_POS.x - w.x;
        const tdz = ENEMY_TOWER_POS.z - w.z;
        const tProj = tdx * fwdX + tdz * fwdZ;
        const tPerp = Math.abs(tdx * -fwdZ + tdz * fwdX);
        if (tProj > 0 && tProj <= beamLen + TOWER_RADIUS && tPerp <= TOWER_RADIUS + 8) {
          this.enemyTowerHp = Math.max(0, this.enemyTowerHp - beamDmg * 1.4);
          w.damageDealt += beamDmg * 1.4;
          this.spawnFx(ENEMY_TOWER_POS.x, 8, ENEMY_TOWER_POS.z, 0x52f0ff, 2.6, 6.8, 0.38);
        }
      }
      this.cb.audio.playWeaponSound('beam');
    } else if (sk.id === 'blade_tempest') {
      const fwdX = Math.sin(this.playerAimYaw);
      const fwdZ = Math.cos(this.playerAimYaw);
      w.vx += fwdX * 42;
      w.vz += fwdZ * 42;
      const dmg = Math.round(185 * w.stats.damageMult * w.stats.meleeDamageMult);
      this.spawnFx(w.x, w.y + 3.4, w.z, 0xff5272, 4.0, 18.0, 0.42);
      for (const ew of this.allWalkers) {
        if (!ew.alive || ew.faction !== 'enemy') continue;
        const dx = ew.x - w.x;
        const dz = ew.z - w.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 24) {
          this.damageWalker(ew, dmg, 'laser', w.id, w.x, w.z, 0.45);
          const nx = dx / Math.max(0.1, dist);
          const nz = dz / Math.max(0.1, dist);
          ew.vx += nx * 30;
          ew.vz += nz * 30;
          this.spawnFx(ew.x, ew.y + 3.0, ew.z, 0xff5272, 2.0, 5.2, 0.3);
        }
      }
      if (w.rig) triggerWalkerMeleeSwing(w.rig, false);
      this.cb.audio.playMeleeImpact('heavy');
    } else if (sk.id === 'emp_shockwave') {
      const dmg = Math.round(115 * w.stats.damageMult);
      this.spawnFx(w.x, w.y + 3.2, w.z, 0x72e0ee, 5.0, 32.0, 0.55);
      for (const ew of this.allWalkers) {
        if (!ew.alive || ew.faction !== 'enemy') continue;
        const dist = Math.hypot(ew.x - w.x, ew.z - w.z);
        if (dist <= 36) {
          this.damageWalker(ew, dmg, 'laser', w.id, w.x, w.z, 0.35);
          ew.fireCd = Math.max(ew.fireCd, 3.5);
          ew.overheated = true;
          ew.heat = 100;
          this.spawnFx(ew.x, ew.y + 3.2, ew.z, 0x72e0ee, 1.5, 4.0, 0.35);
        }
      }
      this.cb.audio.playWeaponSound('plasma');
    } else {
      // tactical_overdrive
      this.playerOverdriveTimer = Math.max(7.0, sk.duration || 7.0);
      w.heat = 0;
      w.overheated = false;
      w.fuel = w.maxFuel;
      this.spawnFx(w.x, w.y + 3.2, w.z, 0x9be885, 2.4, 8.2, 0.48);
      this.cb.audio.playRadioSquelch('open', 1.15);
    }

    this.cb.onLog(`✦ 自機特殊スキル【${sk.name}】発動！`, 'good');
    this.cb.onRadio?.('自機システム', `${sk.icon} ${sk.name} [${sk.code}] 発動完了！`, sk.accentColor);
    this.emitHudSnapshot();
  }

  private performPlayerMelee(w: TacticalWalker, spec: WeaponSpec, isLeft: boolean): void {
    if (w.rig) triggerWalkerMeleeSwing(w.rig, isLeft);
    this.cb.audio.playMeleeImpact('heavy');
    const fwdX = Math.sin(this.playerAimYaw);
    const fwdZ = Math.cos(this.playerAimYaw);
    // Forward lunge burst
    const lunge = 26 * w.stats.meleeLungeMult;
    w.vx += fwdX * lunge;
    w.vz += fwdZ * lunge;
    this.spawnFx(w.x + fwdX * 4.5, w.y + 3.2, w.z + fwdZ * 4.5, spec.damageType === 'laser' ? 0x52f0ff : 0xffd24c, 1.4, 4.6, 0.24);

    const meleeRange = Math.max(14, (spec.meleeRange ?? 10) * 1.4);
    const meleeDmg = Math.max(85, spec.damage * 1.3) * w.stats.damageMult * w.stats.meleeDamageMult;
    for (const ew of this.allWalkers) {
      if (!ew.alive || ew.faction !== 'enemy') continue;
      const dx = ew.x - w.x;
      const dz = ew.z - w.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= meleeRange) {
        const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.1, dist);
        if (dot > 0.25 || dist < 6) {
          this.damageWalker(ew, meleeDmg, spec.damageType, w.id, w.x, w.z, 0.35);
          this.spawnFx(ew.x, ew.y + 3.0, ew.z, 0xffaa44, 1.5, 4.2, 0.25);
        }
      }
    }
    // Also allow meleeing Enemy HQ Tower
    if (this.enemyTowerHp > 0 && Math.hypot(ENEMY_TOWER_POS.x - w.x, ENEMY_TOWER_POS.z - w.z) <= meleeRange + TOWER_RADIUS) {
      this.enemyTowerHp = Math.max(0, this.enemyTowerHp - meleeDmg * 1.4);
      w.damageDealt += meleeDmg * 1.4;
      this.spawnFx(ENEMY_TOWER_POS.x, 8, ENEMY_TOWER_POS.z, 0x52f0ff, 2.0, 5.2, 0.3);
    }
  }

  private stepWalkers(dt: number): void {
    const colliders = this.worldData?.colliders ?? [];

    for (let i = 0; i < this.allWalkers.length; i++) {
      const w = this.allWalkers[i];
      if (!w.alive) continue;

      if (w.hitFlash > 0) w.hitFlash = Math.max(0, w.hitFlash - dt * 5);
      if (w.fireCd > 0) w.fireCd -= dt;
      if (w.shoulderCd > 0) w.shoulderCd -= dt;
      if (w.meleeCd > 0) w.meleeCd -= dt;
      if (w.dashCd > 0) w.dashCd -= dt;
      if (w.dashTimer > 0) w.dashTimer = Math.max(0, w.dashTimer - dt);
      if (w.shotDashCd > 0) w.shotDashCd -= dt;
      if (w.shotDashTimer > 0) w.shotDashTimer = Math.max(0, w.shotDashTimer - dt);
      if (w.evadeReactTimer > 0) w.evadeReactTimer -= dt;
      if (w.incomingThreatTimer > 0) w.incomingThreatTimer = Math.max(0, w.incomingThreatTimer - dt);
      if (w.recentDamage > 0) w.recentDamage *= Math.exp(-1.75 * dt);
      if (w.zigZagTimer > 0) w.zigZagTimer -= dt;
      if (w.coverHoldTimer > 0) w.coverHoldTimer -= dt;
      if (w.coverSearchCd > 0) w.coverSearchCd -= dt;
      if (w.flightCooldown > 0) w.flightCooldown -= dt;
      if (w.flightTimer > 0) w.flightTimer = Math.max(0, w.flightTimer - dt);
      if (w.trailFxTimer > 0) w.trailFxTimer -= dt;

      // Fuel regen & heat cooling (ground cools faster than airborne, matching Arena/Story!)
      const isActivelyBoosting = w.shotDashTimer > 0 || w.dashTimer > 0 || w.flying;
      if (!isActivelyBoosting) {
        w.fuel = Math.min(w.maxFuel, w.fuel + (w.grounded ? 22 : 10) * dt);
      }
      if (w.heat > 0) {
        const coolRate = (w.grounded ? 26 : 12) * w.stats.coolingMult;
        w.heat = Math.max(0, w.heat - coolRate * dt);
        if (w.overheated && w.heat < 35) w.overheated = false;
      }

      // Heat discipline for planned landing & cooling (Arena AI parity!)
      const coolThresh = w.persona ? w.persona.heatCoolThreshold : 78;
      const resumeThresh = w.persona ? w.persona.heatResumeThreshold : 40;
      if (w.heat >= coolThresh) {
        w.coolingLanding = true;
      } else if (w.coolingLanding && w.heat <= resumeThresh) {
        w.coolingLanding = false;
      }

      if (w.reloadTimer > 0) {
        w.reloadTimer -= dt;
        if (w.reloadTimer <= 0) {
          w.reloadTimer = 0;
          w.ammo = w.magSize;
        }
      }

      // Direct Player Action Control for the player's own mech!
      if (w.isPlayerControlled) {
        this.stepPlayerDirectControl(w, dt, colliders);
        continue;
      }

      const squad = w.faction === 'player' ? this.playerSquads[w.squadIndex] : this.enemySquads[w.squadIndex];
      const oppSquads = w.faction === 'player' ? this.enemySquads : this.playerSquads;
      const oppTower = w.faction === 'player' ? ENEMY_TOWER_POS : PLAYER_TOWER_POS;
      const oppTowerAlive = w.faction === 'player' ? this.enemyTowerHp > 0 : this.playerTowerHp > 0;

      const overdriveOn = squad.overdriveTimer > 0;
      const focusOn = squad.focusFireTimer > 0;

      // 1. Resolve Squad Order & Formation Anchor (waypoints, attack_squad, assault_tower, defend_base)
      let goalX = squad.waypoints.length > 0 ? squad.waypoints[0].x : squad.targetX;
      let goalZ = squad.waypoints.length > 0 ? squad.waypoints[0].z : squad.targetZ;

      // Player's squad wingmen automatically escort & form up around the player's mech!
      const isPlayerWingman =
        this.playerParticipates &&
        w.faction === 'player' &&
        w.squadIndex === this.playerSquadIndex &&
        Boolean(this.playerWalker?.alive);

      if (isPlayerWingman && this.playerWalker) {
        goalX = this.playerWalker.x;
        goalZ = this.playerWalker.z;
      } else if (squad.order === 'attack_squad' && squad.targetSquadIndex !== null) {
        const tsq = oppSquads[squad.targetSquadIndex];
        if (tsq && tsq.aliveCount > 0) {
          goalX = tsq.centroidX;
          goalZ = tsq.centroidZ;
        } else {
          squad.order = 'assault_tower';
          squad.targetSquadIndex = null;
          goalX = oppTower.x;
          goalZ = oppTower.z + (w.faction === 'player' ? 28 : -28);
          squad.waypoints = [{ x: goalX, z: goalZ }];
        }
      } else if (squad.order === 'assault_tower') {
        goalX = oppTower.x + ((squad.index % 5) - 2) * 18;
        goalZ = oppTower.z + (w.faction === 'player' ? 26 : -26);
      }

      const dirToGoalYaw = Math.atan2(goalZ - squad.centroidZ, goalX - squad.centroidX);
      const fOff = this.getFormationOffset(w.memberIndex, squad.formation, dirToGoalYaw);
      const destX = Math.max(-FIELD_HALF_W + 10, Math.min(FIELD_HALF_W - 10, goalX + fOff.x));
      const destZ = Math.max(-FIELD_HALF_H + 10, Math.min(FIELD_HALF_H - 10, goalZ + fOff.z));

      // 2. Acquire target within effective weapon range (respecting Smoke concealment!)
      const aceAura = squad.aceAlive ? 1.0 : 0.85;
      const effRange = w.role.range * w.aceBuff.rangeMult * (focusOn ? 1.28 : 1.0);
      let targetWalker: TacticalWalker | null = null;
      let bestDistSq = (effRange * 1.18) * (effRange * 1.18);

      const considerCandidate = (ew: TacticalWalker) => {
        if (!ew.alive) return;
        const dsq = (ew.x - w.x) * (ew.x - w.x) + (ew.z - w.z) * (ew.z - w.z);
        if (dsq >= bestDistSq) return;
        // Smoke blocks lock-on from outside close range (> 26m)
        if (dsq > 26 * 26 && this.smokeZones.length > 0 && this.isWalkerConcealedBySmoke(ew)) {
          return;
        }
        bestDistSq = dsq;
        targetWalker = ew;
      };

      if (squad.order === 'attack_squad' && squad.targetSquadIndex !== null) {
        const focusSq = oppSquads[squad.targetSquadIndex];
        if (focusSq && focusSq.aliveCount > 0) {
          for (const ew of focusSq.walkers) considerCandidate(ew);
        }
      }

      if (!targetWalker) {
        for (let s = 0; s < oppSquads.length; s++) {
          const osq = oppSquads[s];
          if (osq.aliveCount <= 0) continue;
          const scDist = Math.hypot(osq.centroidX - w.x, osq.centroidZ - w.z);
          if (scDist > effRange + 46) continue;
          for (let m = 0; m < osq.walkers.length; m++) {
            considerCandidate(osq.walkers[m]);
          }
        }
      }

      const distToOppTower = Math.hypot(oppTower.x - w.x, oppTower.z - w.z);
      const canShootTower = oppTowerAlive && distToOppTower <= effRange + TOWER_RADIUS;

      // 3. Formation Anchor & Leash Calculation
      const anchorDx = destX - w.x;
      const anchorDz = destZ - w.z;
      const distToDest = Math.hypot(anchorDx, anchorDz);
      const anchorNx = distToDest > 0.01 ? anchorDx / distToDest : 0;
      const anchorNz = distToDest > 0.01 ? anchorDz / distToDest : 0;

      const roleLeashBonus =
        w.role.id === 'recon' ? 10 : w.role.id === 'assault' ? 5 : w.role.id === 'artillery' ? -2 : w.role.id === 'heavy' ? -6 : 0;
      const maxDeviation = (squad.formation === 'spread' ? 28 : 20) + (w.isAce ? 14 : 0) + roleLeashBonus;

      const dTarget = targetWalker ? Math.sqrt(bestDistSq) : Infinity;
      let nx = 0;
      let nz = 0;
      let perpX = 0;
      let perpZ = 0;
      if (targetWalker) {
        const tw = targetWalker as TacticalWalker;
        const tdx = tw.x - w.x;
        const tdz = tw.z - w.z;
        const dInv = 1 / Math.max(0.01, dTarget);
        nx = tdx * dInv;
        nz = tdz * dInv;
        perpX = -nz * w.zigZagSign;
        perpZ = nx * w.zigZagSign;
      }

      // Flip strafe / zig-zag sign periodically so units weave naturally
      if (w.zigZagTimer <= 0) {
        w.zigZagSign *= -1;
        w.zigZagTimer = w.isAce
          ? w.persona?.id === 'infighter' || w.persona?.id === 'aerial_ace'
            ? 0.85 + Math.random() * 0.75
            : 1.1 + Math.random() * 0.9
          : 1.3 + Math.random() * 1.1;
      }

      const baseSpeed =
        w.role.speed *
        w.aceBuff.spdMult *
        Math.max(0.82, Math.min(1.32, w.stats.speedMult)) *
        (squad.aceAlive ? 1.0 : 0.92) *
        (w.isAce ? 1.1 : 1.0);
      const airSpeedBonus = w.grounded ? 1.0 : 1.16;
      const maxSpeed = baseSpeed * (overdriveOn ? 1.45 : 1.0) * airSpeedBonus;

      // 4. REACTIVE EVASION (Shot-Dash side-step / back-boost / jump-evade on incoming fire or hits!)
      const dmgThreshold = w.isAce ? 12 : 24;
      const hasImmediateThreat = w.incomingThreatTimer > 0 || w.recentDamage > dmgThreshold;
      if (
        hasImmediateThreat &&
        w.evadeReactTimer <= 0 &&
        w.shotDashTimer <= 0 &&
        !w.overheated &&
        !w.coolingLanding
      ) {
        let evadeChance: number;
        if (w.isAce && w.persona && w.rankSkill) {
          evadeChance = Math.min(0.94, (0.38 + w.rankSkill.shotDashEvasionRate * 0.85) * w.persona.shotDashBias);
        } else {
          evadeChance =
            w.role.id === 'recon'
              ? 0.60
              : w.role.id === 'assault'
              ? 0.46
              : w.role.id === 'general'
              ? 0.34
              : w.role.id === 'artillery'
              ? 0.28
              : 0.14;
        }
        if (overdriveOn) evadeChance = Math.min(0.96, evadeChance + 0.22);

        if (Math.random() < evadeChance) {
          w.zigZagSign *= -1;
          // Evade perpendicular to incoming projectile/threat direction
          let tx = w.incomingThreatTimer > 0 ? w.incomingThreatX : nx;
          let tz = w.incomingThreatTimer > 0 ? w.incomingThreatZ : nz;
          const tLen = Math.hypot(tx, tz);
          if (tLen > 0.01) {
            tx /= tLen;
            tz /= tLen;
          } else {
            tx = 0;
            tz = 1;
          }
          let evX = -tz * w.zigZagSign;
          let evZ = tx * w.zigZagSign;

          // Snipers & Artillery blend back-boost when enemy closes in
          if ((w.persona?.id === 'outrange_sniper' || w.role.id === 'artillery') && dTarget < 44) {
            evX = evX * 0.65 - nx * 0.65;
            evZ = evZ * 0.65 - nz * 0.65;
          } else if (w.persona?.id === 'infighter' && dTarget > 14 && dTarget < 42) {
            // Infighter Aces dodge diagonally forward into enemy blind spot!
            evX = evX * 0.78 + nx * 0.48;
            evZ = evZ * 0.78 + nz * 0.48;
          }

          // Gently bias evasion back toward formation anchor if already drifted far from ordered route
          if (distToDest > maxDeviation * 0.8) {
            evX = evX * 0.68 + anchorNx * 0.45;
            evZ = evZ * 0.68 + anchorNz * 0.45;
          }

          if (w.shotDashCd <= 0 && w.fuel >= 12) {
            this.triggerWalkerShotDash(w, evX, evZ, baseSpeed, overdriveOn);
          }

          // Jump / Hover Evade (especially against splash shells, or for Aerial Aces / Recon / Assault!)
          if (w.stats.locomotion !== 'tank' && w.grounded && w.flightCooldown <= 0 && w.fuel >= 16) {
            const jumpProb = w.incomingThreatIsSplash
              ? w.isAce
                ? 0.78
                : 0.45
              : w.isAce && w.persona
              ? Math.min(0.85, 0.32 + w.persona.flightBias * 0.42)
              : w.role.id === 'recon'
              ? 0.36
              : w.role.id === 'assault'
              ? 0.25
              : 0.12;
            if (Math.random() < jumpProb) {
              const wantHover = Boolean(
                (w.isAce && w.persona && w.persona.flightBias >= 0.65) || w.role.id === 'recon'
              );
              const alt = w.isAce && w.persona?.id === 'aerial_ace' ? 13 + Math.random() * 7 : 9 + Math.random() * 5;
              this.triggerWalkerJumpOrHover(w, wantHover, alt, overdriveOn);
            }
          }
        }
        w.evadeReactTimer =
          w.isAce && w.rankSkill
            ? Math.max(0.16, w.rankSkill.reactionDelay * 0.65 + 0.12)
            : 0.48 + Math.random() * 0.35;
      }

      // 5. COVER SEEKING (Duck behind nearby 3D buildings/cover during reload, overheat, cooling, or heavy damage)
      const wantsCoverNow =
        targetWalker !== null &&
        (w.reloadTimer > 0.35 || w.overheated || w.coolingLanding || w.recentDamage > (w.isAce ? 26 : 36));
      if (targetWalker && wantsCoverNow && w.coverSearchCd <= 0 && w.coverHoldTimer <= 0 && distToDest < maxDeviation * 1.35) {
        const coverChance =
          w.isAce && w.persona && w.rankSkill
            ? Math.min(0.9, w.rankSkill.coverDiscipline * w.persona.coverBias)
            : w.role.id === 'artillery'
            ? 0.55
            : w.role.id === 'general'
            ? 0.42
            : w.role.id === 'heavy'
            ? 0.38
            : w.role.id === 'recon'
            ? 0.30
            : 0.24;
        if (Math.random() < coverChance) {
          const tw: TacticalWalker = targetWalker;
          const cov = this.findCommanderCoverPoint(w.x, w.z, tw.x, tw.z, destX, destZ, maxDeviation, colliders);
          if (cov) {
            w.coverTargetX = cov.x;
            w.coverTargetZ = cov.z;
            w.coverHoldTimer = 1.4 + Math.random() * 1.0;
            this.maneuverStats.coverSeeks++;
          }
        }
        w.coverSearchCd = 1.6;
      }
      if (
        w.coverTargetX !== null &&
        (w.coverHoldTimer <= 0 ||
          distToDest > maxDeviation * 1.75 ||
          (!w.overheated && w.reloadTimer <= 0 && !w.coolingLanding && w.recentDamage < 10))
      ) {
        w.coverTargetX = null;
        w.coverTargetZ = null;
      }

      // 6. PROACTIVE JUMP / HOVER FLIGHT (Aerial Aces & agile units take high ground / leap during combat!)
      const canProactiveFly =
        targetWalker !== null &&
        w.stats.locomotion !== 'tank' &&
        !w.flying &&
        !w.overheated &&
        !w.coolingLanding &&
        w.flightCooldown <= 0 &&
        w.fuel >= 24 &&
        w.heat < coolThresh;
      if (canProactiveFly) {
        let flightRate = 0;
        if (w.isAce && w.persona) {
          flightRate =
            w.persona.id === 'aerial_ace'
              ? 1.75
              : w.persona.id === 'outrange_sniper' && dTarget < 38
              ? 0.95
              : 0.38 * w.persona.flightBias;
        } else {
          flightRate =
            w.role.id === 'recon'
              ? 0.48
              : w.role.id === 'assault'
              ? 0.30
              : w.role.id === 'general'
              ? 0.16
              : w.role.id === 'artillery'
              ? 0.06
              : 0;
        }
        if (flightRate > 0 && Math.random() < dt * flightRate) {
          const wantHover = Boolean(
            (w.isAce && w.persona && (w.persona.id === 'aerial_ace' || w.persona.flightBias >= 0.6)) ||
              w.role.id === 'recon'
          );
          const alt =
            w.isAce && w.persona?.id === 'aerial_ace'
              ? 12.5 + Math.random() * 8.0
              : w.isAce
              ? 9.5 + Math.random() * 5.5
              : 7.5 + Math.random() * 4.5;
          this.triggerWalkerJumpOrHover(w, wantHover, alt, overdriveOn);
        }
      }

      // 7. COMPUTE COMBAT MANEUVER VECTOR (Persona-driven for Aces, Role-driven for Wingmen)
      let combatDirX = 0;
      let combatDirZ = 0;
      let wantsThrusterDash = false;

      if (targetWalker) {
        if (w.coverTargetX !== null && w.coverTargetZ !== null) {
          const cdx = w.coverTargetX - w.x;
          const cdz = w.coverTargetZ - w.z;
          const cd = Math.hypot(cdx, cdz);
          if (cd > 2.4) {
            combatDirX = cdx / cd;
            combatDirZ = cdz / cd;
            wantsThrusterDash = cd > 10 && !w.overheated && !w.coolingLanding;
          }
        } else if (w.isAce && w.persona) {
          const p = w.persona;
          if (p.id === 'infighter') {
            if (dTarget > p.idealRange) {
              combatDirX = nx * 0.72 + perpX * 0.70;
              combatDirZ = nz * 0.72 + perpZ * 0.70;
              wantsThrusterDash = dTarget > 20 && !w.overheated && !w.coolingLanding;
              // Offensive gap-closing shot-dash!
              if (
                dTarget > 16 &&
                dTarget < 42 &&
                w.shotDashTimer <= 0 &&
                w.shotDashCd <= 0 &&
                w.fuel >= 18 &&
                !w.coolingLanding &&
                Math.random() < dt * (1.2 + (w.rankSkill?.shotDashEvasionRate ?? 0.4) * 1.4)
              ) {
                this.triggerWalkerShotDash(w, nx * 0.66 + perpX * 0.75, nz * 0.66 + perpZ * 0.75, baseSpeed, overdriveOn);
              }
            } else {
              // Fast aggressive circling at blade/shotgun range
              combatDirX = perpX * 0.96 + nx * 0.18;
              combatDirZ = perpZ * 0.96 + nz * 0.18;
            }
          } else if (p.id === 'aerial_ace') {
            const radial = dTarget > p.maxRange ? 0.55 : dTarget < p.minRange ? -0.45 : 0.12;
            combatDirX = nx * radial + perpX * 0.94;
            combatDirZ = nz * radial + perpZ * 0.94;
            wantsThrusterDash = (!w.grounded || dTarget > 26) && !w.overheated && !w.coolingLanding;
            // Mid-air / high-speed lateral shot-dash jukes!
            if (
              w.shotDashTimer <= 0 &&
              w.shotDashCd <= 0 &&
              w.fuel >= 16 &&
              !w.coolingLanding &&
              Math.random() < dt * (1.05 + (w.rankSkill?.shotDashEvasionRate ?? 0.4) * 1.35)
            ) {
              w.zigZagSign *= -1;
              this.triggerWalkerShotDash(w, -nz * w.zigZagSign, nx * w.zigZagSign, baseSpeed, overdriveOn);
            }
          } else if (p.id === 'outrange_sniper') {
            if (dTarget < p.kiteDist) {
              combatDirX = -nx * 0.80 + perpX * 0.60;
              combatDirZ = -nz * 0.80 + perpZ * 0.60;
              wantsThrusterDash = !w.overheated && !w.coolingLanding;
              if (
                dTarget < 30 &&
                w.shotDashTimer <= 0 &&
                w.shotDashCd <= 0 &&
                w.fuel >= 16 &&
                Math.random() < dt * 2.2
              ) {
                this.triggerWalkerShotDash(w, -nx * 0.84 + perpX * 0.54, -nz * 0.84 + perpZ * 0.54, baseSpeed, overdriveOn);
              }
            } else if (dTarget > p.maxRange) {
              combatDirX = nx * 0.68 + perpX * 0.55;
              combatDirZ = nz * 0.68 + perpZ * 0.55;
            } else {
              combatDirX = perpX * 0.82;
              combatDirZ = perpZ * 0.82;
            }
          } else if (p.id === 'heavy_suppressor') {
            const radial = dTarget > p.maxRange ? 0.62 : dTarget < p.minRange ? -0.40 : 0.0;
            combatDirX = nx * radial + perpX * 0.54;
            combatDirZ = nz * radial + perpZ * 0.54;
            wantsThrusterDash = dTarget > 56 && !w.overheated && w.stats.locomotion !== 'tank';
          } else {
            // cunning_tactical: aggressive lateral flanking & quick side-steps
            const radial = dTarget > p.maxRange ? 0.56 : dTarget < p.minRange ? -0.42 : 0.14;
            combatDirX = nx * radial + perpX * 0.92;
            combatDirZ = nz * radial + perpZ * 0.92;
            wantsThrusterDash = dTarget > 24 && !w.overheated && !w.coolingLanding;
            if (
              w.shotDashTimer <= 0 &&
              w.shotDashCd <= 0 &&
              w.fuel >= 16 &&
              Math.random() < dt * (0.95 + (w.rankSkill?.shotDashEvasionRate ?? 0.4) * 1.1)
            ) {
              this.triggerWalkerShotDash(w, perpX, perpZ, baseSpeed, overdriveOn);
            }
          }
        } else {
          // Regular Wingmen: distinct natural combat movement per role!
          if (w.role.id === 'recon') {
            const radial = dTarget > 48 ? 0.52 : dTarget < 20 ? -0.45 : 0.1;
            combatDirX = nx * radial + perpX * 0.92;
            combatDirZ = nz * radial + perpZ * 0.92;
            wantsThrusterDash = dTarget > 24 && !w.overheated && !w.coolingLanding;
          } else if (w.role.id === 'assault') {
            if (w.hasMeleeWeapon && dTarget < 30 && dTarget > 8.5) {
              combatDirX = nx * 0.78 + perpX * 0.62;
              combatDirZ = nz * 0.78 + perpZ * 0.62;
              wantsThrusterDash = dTarget > 14 && !w.overheated;
            } else {
              const radial = dTarget > 52 ? 0.65 : dTarget < 16 ? -0.25 : 0.25;
              combatDirX = nx * radial + perpX * 0.76;
              combatDirZ = nz * radial + perpZ * 0.76;
            }
          } else if (w.role.id === 'artillery') {
            if (dTarget < 46) {
              combatDirX = -nx * 0.78 + perpX * 0.58;
              combatDirZ = -nz * 0.78 + perpZ * 0.58;
            } else {
              combatDirX = perpX * 0.45;
              combatDirZ = perpZ * 0.45;
            }
          } else if (w.role.id === 'heavy') {
            const radial = dTarget > 56 ? 0.62 : dTarget < 18 ? -0.25 : 0.05;
            combatDirX = nx * radial + perpX * 0.40;
            combatDirZ = nz * radial + perpZ * 0.40;
          } else {
            // general
            const radial = dTarget > 62 ? 0.58 : dTarget < 22 ? -0.35 : 0.08;
            combatDirX = nx * radial + perpX * 0.74;
            combatDirZ = nz * radial + perpZ * 0.74;
          }
        }
      }

      const cLen = Math.hypot(combatDirX, combatDirZ);
      if (cLen > 0.01) {
        combatDirX /= cLen;
        combatDirZ /= cLen;
      }

      // 8. BLEND SQUAD ORDER / FORMATION RETURN WITH AUTONOMOUS COMBAT MANEUVERS
      let desiredVx = 0;
      let desiredVz = 0;

      if (!targetWalker) {
        // Not engaged: follow waypoints & formation crisply
        if (distToDest > 2.8) {
          let moveWeight = 1.0;
          if (canShootTower && squad.order === 'assault_tower' && distToOppTower < effRange * 0.82) {
            moveWeight = 0.25;
          }
          const sp = maxSpeed * moveWeight * Math.min(1, distToDest / 9);
          desiredVx = anchorNx * sp;
          desiredVz = anchorNz * sp;
          if (
            (overdriveOn && distToDest > 18) ||
            (w.role.id === 'recon' && distToDest > 32) ||
            (w.isAce && distToDest > 42)
          ) {
            wantsThrusterDash = true;
          }
        }
      } else {
        // Engaged in combat: fight freely within leash, then smoothly pull back to ordered route/formation!
        const leashRatio = distToDest / Math.max(10, maxDeviation);
        let orderWeight: number;
        if (leashRatio <= 0.6) {
          orderWeight = 0.16;
        } else if (leashRatio <= 1.35) {
          const t = (leashRatio - 0.6) / 0.75;
          orderWeight = 0.16 + t * 0.68;
        } else {
          orderWeight = 0.88;
        }

        // If player issued an active move order and unit is still far from waypoint, prioritize advancing while weaving
        if (squad.order === 'move' && distToDest > 28) {
          orderWeight = Math.max(orderWeight, 0.62);
        }
        // If actively ducking into cover, let cover maneuver lead
        if (w.coverTargetX !== null && leashRatio < 1.35) {
          orderWeight = Math.min(orderWeight, 0.18);
        }
        // Infighter / melee closing in very close
        if (w.hasMeleeWeapon && dTarget < 24 && leashRatio < 1.4) {
          orderWeight = Math.min(orderWeight, 0.15);
        }

        const combatWeight = 1.0 - orderWeight;
        const orderScale = distToDest > 3.0 ? Math.min(1, distToDest / 10) : 0;
        const blendX = anchorNx * orderScale * orderWeight + combatDirX * combatWeight;
        const blendZ = anchorNz * orderScale * orderWeight + combatDirZ * combatWeight;
        const bLen = Math.hypot(blendX, blendZ);
        if (bLen > 0.01) {
          const paceMult = w.role.id === 'heavy' && !w.isAce ? 0.9 : 1.0;
          desiredVx = (blendX / bLen) * maxSpeed * paceMult;
          desiredVz = (blendZ / bLen) * maxSpeed * paceMult;
        }
      }

      // 9. SUSTAINED THRUSTER DASH (distinct from explosive Shot-Dash!)
      if (
        wantsThrusterDash &&
        w.shotDashTimer <= 0 &&
        w.dashCd <= 0 &&
        w.fuel >= 20 &&
        !w.overheated &&
        !w.coolingLanding &&
        w.stats.locomotion !== 'tank' &&
        Math.abs(desiredVx) + Math.abs(desiredVz) > 2
      ) {
        const dm = Math.hypot(desiredVx, desiredVz) || 1;
        w.dashDirX = desiredVx / dm;
        w.dashDirZ = desiredVz / dm;
        w.dashTimer = 0.44;
        w.dashCd = overdriveOn ? 1.2 : Math.max(1.8, w.stats.dashCooldown * 1.85);
        w.fuel = Math.max(0, w.fuel - 16);
        w.heat = Math.min(100, w.heat + 5);
        const boostCol = this.getBoostColorHex(w, false);
        this.spawnTrail(w.x - w.dashDirX * 2.5, w.y + 2.4, w.z - w.dashDirZ * 2.5, w.dashDirX, 0, w.dashDirZ, 8.5, 1.0, boostCol, 0.24);
      }

      // Apply Shot-Dash or Thruster Dash velocity override
      if (w.shotDashTimer > 0) {
        const prog = 1 - w.shotDashTimer / Math.max(0.05, w.shotDashDuration);
        const burstSpd = w.shotDashSpeed * (1.2 - 0.5 * prog);
        desiredVx = w.shotDashDirX * burstSpd;
        desiredVz = w.shotDashDirZ * burstSpd;
      } else if (w.dashTimer > 0) {
        const dashSpeed = maxSpeed * (1.78 + w.stats.dashMult * 0.32);
        desiredVx = w.dashDirX * dashSpeed;
        desiredVz = w.dashDirZ * dashSpeed;
      }

      // 10. Local separation from nearby walkers (skip vertical separation when flying well above ground units!)
      let sepX = 0;
      let sepZ = 0;
      const sepRad = squad.formation === 'spread' ? 8.2 : 5.4;
      const sepRadSq = sepRad * sepRad;
      for (let j = 0; j < this.allWalkers.length; j++) {
        if (i === j) continue;
        const other = this.allWalkers[j];
        if (!other.alive) continue;
        if (Math.abs(w.y - other.y) > 6.0) continue;
        const rx = w.x - other.x;
        const rz = w.z - other.z;
        const rsq = rx * rx + rz * rz;
        if (rsq > 0.001 && rsq < sepRadSq) {
          const r = Math.sqrt(rsq);
          const push = ((sepRad - r) / sepRad) * 20;
          sepX += (rx / r) * push;
          sepZ += (rz / r) * push;
        }
      }

      // 11. Horizontal velocity integration & height-aware 3D world collision!
      const accelRate = w.shotDashTimer > 0 ? 28.0 : w.dashTimer > 0 ? 12.0 : w.grounded ? 8.5 : 5.8;
      const blend = 1 - Math.exp(-accelRate * dt);
      w.vx += (desiredVx + sepX - w.vx) * blend;
      w.vz += (desiredVz + sepZ - w.vz) * blend;

      const activeColliders =
        w.y > 7.5 ? colliders.filter((c) => c.height > w.y - 1.0) : colliders;
      const nextPos = resolveCircleAABB(w.x + w.vx * dt, w.z + w.vz * dt, 2.8, activeColliders, FIELD_HALF_W);
      w.x = Math.max(-FIELD_HALF_W + 6, Math.min(FIELD_HALF_W - 6, nextPos.x));
      w.z = Math.max(-FIELD_HALF_H + 6, Math.min(FIELD_HALF_H - 6, nextPos.z));

      // 12. 3D Vertical Jump & Hover Flight Physics
      if (w.flying) {
        if (w.flightTimer <= 0 || w.fuel <= 6 || w.overheated || w.coolingLanding) {
          w.flying = false;
        } else {
          const altErr = w.flightTargetAlt - w.y;
          const hoverAccel = Math.max(-18, Math.min(52, altErr * 6.5 - w.vy * 2.4));
          w.vy += hoverAccel * dt;
          w.fuel = Math.max(0, w.fuel - 15 * dt);
          w.heat = Math.min(100, w.heat + 9.5 * dt);
          if (w.heat >= 100) w.overheated = true;
        }
      }
      if (!w.grounded) {
        if (!w.flying) {
          w.vy -= 28.0 * dt;
        }
        w.y += w.vy * dt;
        if (w.y <= 0) {
          const impactVy = w.vy;
          w.y = 0;
          w.vy = 0;
          w.grounded = true;
          w.flying = false;
          if (impactVy < -10) {
            this.spawnFx(w.x, 0.7, w.z, 0xc8c0b4, 1.2, 3.2, 0.24);
          }
        }
      }

      // 13. Continuous Overhead Thruster Trails during Shot-Dash, Dash, and Aerial Flight
      const spdNow = Math.hypot(w.vx, w.vz);
      if ((w.shotDashTimer > 0 || w.dashTimer > 0 || w.flying || !w.grounded) && w.trailFxTimer <= 0) {
        const isSD = w.shotDashTimer > 0;
        const boostCol = this.getBoostColorHex(w, isSD);
        if (spdNow > 3.0) {
          const inv = 1 / spdNow;
          const tLen = isSD ? (w.isAce ? 10.5 : 8.0) : w.flying ? (w.isAce ? 7.5 : 5.5) : 6.8;
          const tThick = isSD ? (w.isAce ? 1.35 : 1.0) : w.isAce ? 1.05 : 0.78;
          this.spawnTrail(
            w.x - w.vx * inv * 2.2,
            w.y + 2.4,
            w.z - w.vz * inv * 2.2,
            w.vx * inv,
            w.vy / Math.max(10, spdNow),
            w.vz * inv,
            tLen,
            tThick,
            boostCol,
            isSD ? 0.26 : 0.20
          );
        }
        w.trailFxTimer = isSD ? 0.045 : w.flying ? 0.095 : 0.08;
      }

      // 14. Aiming (with Arena-grade Lead-Aiming / 偏差射撃!) & Firing
      let aimX: number | null = null;
      let aimY = 3.4;
      let aimZ: number | null = null;
      let aimTargetWalker: TacticalWalker | null = null;

      if (squad.order === 'assault_tower' && canShootTower) {
        aimX = oppTower.x;
        aimY = 9.0;
        aimZ = oppTower.z;
      } else if (targetWalker) {
        aimTargetWalker = targetWalker as TacticalWalker;
        aimX = aimTargetWalker.x;
        aimY = aimTargetWalker.y + 3.4;
        aimZ = aimTargetWalker.z;
      } else if (canShootTower) {
        aimX = oppTower.x;
        aimY = 9.0;
        aimZ = oppTower.z;
      }

      if (aimX !== null && aimZ !== null) {
        // Apply Lead-Aiming (偏差射撃) when targeting a moving walker
        if (aimTargetWalker) {
          const leadFactor =
            w.isAce && w.rankSkill
              ? Math.min(0.96, 0.46 + w.rankSkill.leadAccuracy * 0.56)
              : w.role.id === 'artillery'
              ? 0.42
              : w.role.id === 'recon'
              ? 0.36
              : w.role.id === 'general'
              ? 0.32
              : w.role.id === 'assault'
              ? 0.28
              : 0.24;
          const projSpd = Math.max(45, w.role.projSpeed * (focusOn ? 1.3 : 1.0));
          const tFlight = Math.min(1.5, dTarget / projSpd);
          aimX += aimTargetWalker.vx * tFlight * leadFactor;
          aimZ += aimTargetWalker.vz * tFlight * leadFactor;
          aimY = Math.max(2.0, aimTargetWalker.y + 3.4 + aimTargetWalker.vy * tFlight * leadFactor * 0.45);
        }

        w.aimYaw = Math.atan2(aimX - w.x, aimZ - w.z);
        w.yaw = w.aimYaw;

        // 1. Melee Attack if close enough and equipped with a melee weapon
        if (targetWalker && w.hasMeleeWeapon && dTarget <= 13.5 && Math.abs(w.y - (targetWalker as TacticalWalker).y) < 7.0 && w.meleeCd <= 0) {
          const tw = targetWalker as TacticalWalker;
          const meleeSpec = w.primaryWeapon.isMelee ? w.primaryWeapon : w.secondaryWeapon;
          const meleeDmg =
            Math.max(38, meleeSpec.damage * 0.72) *
            w.aceBuff.atkMult *
            aceAura *
            (overdriveOn ? 1.3 : 1.0) *
            (w.isAce ? 1.35 : 1.0);
          this.damageWalker(tw, meleeDmg, meleeSpec.damageType, w.id, w.x, w.z, focusOn ? 0.25 : 0.1);
          w.meleeCd = Math.max(0.75, meleeSpec.fireInterval * 1.15);
          if (w.rig) {
            triggerWalkerMeleeSwing(w.rig, !w.primaryWeapon.isMelee, meleeSpec.damageType === 'blunt' ? 'smash' : 'slash');
          }
          this.spawnFx((w.x + tw.x) * 0.5, (w.y + tw.y) * 0.5 + 3.2, (w.z + tw.z) * 0.5, meleeSpec.projectileColor || 0xff6288, 1.4, 4.4, 0.26);
        }

        // 2. Primary Ranged Fire (respecting ammo, reload, heat & height-aware line-of-sight)
        if (w.fireCd <= 0 && w.reloadTimer <= 0 && !w.overheated) {
          const rangedSpec = w.primaryWeapon.isMelee ? (w.secondaryWeapon.isMelee ? null : w.secondaryWeapon) : w.primaryWeapon;
          if (rangedSpec) {
            const losHeight = Math.max(3.8, Math.max(w.y, aimY));
            const blocked = !rangedSpec.gravity && segmentHitsCollider(w.x, w.z, aimX, aimZ, colliders, losHeight);
            if (!blocked) {
              const tightBonus = squad.formation === 'tight' ? 1.1 : 1.0;
              const skillDmgMult = (overdriveOn ? 1.3 : 1.0) * (focusOn ? 1.35 : 1.0);
              const dmg =
                w.role.damage *
                w.aceBuff.atkMult *
                aceAura *
                tightBonus *
                skillDmgMult *
                (w.isAce ? 1.34 : 1.0);

              this.spawnProjectile(w, rangedSpec, aimX, aimY, aimZ, dmg, focusOn);

              if (w.rig) {
                triggerWalkerRangedFire(w.rig, Boolean(w.primaryWeapon.isMelee), 0.9, rangedSpec.damage >= 50 ? 'heavy' : 'medium');
              }

              // Ammo & Heat tracking
              w.ammo -= 1;
              w.heat = Math.min(100, w.heat + Math.max(3, rangedSpec.heatPerShot * 0.45));
              if (w.heat >= 100) w.overheated = true;
              if (w.ammo <= 0) {
                w.reloadTimer = Math.max(1.1, rangedSpec.reloadTime * w.stats.reloadMult * (overdriveOn ? 0.65 : 1.0));
              }

              const rofMult = overdriveOn ? 1.5 : 1.0;
              w.fireCd = (1 / (w.role.fireRate * rofMult)) * (0.86 + Math.random() * 0.28);
            }
          }
        }

        // 3. Shoulder Ordnance Salvo (Aces & Artillery/Heavy units fire periodic homing missiles / rail shots!)
        if (w.shoulderCd <= 0 && (w.isAce || w.role.id === 'artillery' || w.role.id === 'heavy')) {
          const shd = w.stats.shoulderSpec;
          if (shd && shd.kind !== 'flare' && shd.damage > 0) {
            const salvoDmg = Math.max(24, shd.damage * 0.55) * w.aceBuff.atkMult * (focusOn ? 1.35 : 1.0);
            this.spawnShoulderProjectile(w, aimX, aimY, aimZ, salvoDmg, targetWalker ? (targetWalker as TacticalWalker).id : -1, focusOn);
            if (w.rig) triggerWalkerShoulderFire(w.rig, 1.0);
            w.shoulderCd = Math.max(5.5, shd.cooldown * 1.15);
          } else {
            w.shoulderCd = 9.0;
          }
        }
      } else if (spdNow > 0.8) {
        w.yaw = Math.atan2(w.vx, w.vz);
        w.aimYaw = w.yaw;
      }
    }
  }

  private stepTowerDefense(dt: number): void {
    this.towerFireCdPlayer -= dt;
    this.towerFireCdEnemy -= dt;

    if (this.playerTowerHp > 0 && this.towerFireCdPlayer <= 0) {
      const target = this.findNearestWalkerTo(PLAYER_TOWER_POS.x, PLAYER_TOWER_POS.z, 'enemy', TOWER_DEFENSE_RANGE);
      if (target) {
        this.spawnTowerShot('player', PLAYER_TOWER_POS.x, PLAYER_TOWER_POS.z, target.x, target.z);
        this.towerFireCdPlayer = 0.58;
      }
    }
    if (this.enemyTowerHp > 0 && this.towerFireCdEnemy <= 0) {
      const target = this.findNearestWalkerTo(ENEMY_TOWER_POS.x, ENEMY_TOWER_POS.z, 'player', TOWER_DEFENSE_RANGE);
      if (target) {
        this.spawnTowerShot('enemy', ENEMY_TOWER_POS.x, ENEMY_TOWER_POS.z, target.x, target.z);
        this.towerFireCdEnemy = 0.58;
      }
    }
  }

  private findNearestWalkerTo(x: number, z: number, faction: FactionId, maxRange: number): TacticalWalker | null {
    let best: TacticalWalker | null = null;
    let bestSq = maxRange * maxRange;
    for (const w of this.allWalkers) {
      if (!w.alive || w.faction !== faction) continue;
      const dsq = (w.x - x) * (w.x - x) + (w.z - z) * (w.z - z);
      if (dsq < bestSq) {
        bestSq = dsq;
        best = w;
      }
    }
    return best;
  }

  private spawnProjectile(
    shooter: TacticalWalker,
    spec: WeaponSpec,
    tx: number,
    ty: number,
    tz: number,
    damage: number,
    focusFire: boolean
  ): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;
    const baseSpread = shooter.isAce ? 1.85 : 3.2;
    const spreadAmp = focusFire ? baseSpread * 0.42 : baseSpread;
    const dx = tx - shooter.x + (Math.random() - 0.5) * spreadAmp;
    const dz = tz - shooter.z + (Math.random() - 0.5) * spreadAmp;
    const dist = Math.max(1, Math.hypot(dx, dz));
    const speed = shooter.role.projSpeed * (focusFire ? 1.3 : 1.0);
    const isArt = shooter.role.id === 'artillery' || spec.gravity > 3;
    const isLaser = spec.damageType === 'laser';
    const startY = shooter.y + 3.8;
    const flightTime = Math.max(0.08, dist / speed);

    slot.active = true;
    slot.faction = shooter.faction;
    slot.ownerWalkerId = shooter.id;
    slot.ownerSquadIdx = shooter.squadIndex;
    slot.x = shooter.x + (dx / dist) * 2.4;
    slot.y = startY;
    slot.z = shooter.z + (dz / dist) * 2.4;
    slot.vx = (dx / dist) * speed;
    slot.vz = (dz / dist) * speed;
    slot.vy = isArt ? 18 + (ty - startY) / Math.max(0.4, flightTime) : Math.max(-45, Math.min(45, (ty - startY) / flightTime));
    slot.gravity = isArt ? 32 : 0;
    slot.life = Math.min(2.8, flightTime + 0.45);
    slot.damage = damage;
    slot.damageType = spec.damageType;
    slot.armorPierce = focusFire ? 0.25 : 0;
    slot.splashRadius = Math.max(shooter.role.splashRadius, spec.splashRadius > 0 ? spec.splashRadius * 0.9 : 0);
    slot.towerMult = shooter.role.towerMult;
    slot.isArtillery = isArt;
    slot.isLaser = isLaser;
    slot.scale = isArt ? 1.9 : isLaser ? 1.35 : 1.05;
    slot.colorHex = isLaser
      ? shooter.faction === 'player'
        ? 0x4ef6ff
        : 0xff52b8
      : isArt
      ? 0xffd24c
      : shooter.faction === 'player'
      ? 0x72f0ff
      : 0xff6244;
    slot.homingTargetId = -1;

    this.spawnFx(slot.x, slot.y, slot.z, slot.colorHex, 0.7, 1.4, 0.12);
  }

  private spawnShoulderProjectile(
    shooter: TacticalWalker,
    tx: number,
    ty: number,
    tz: number,
    damage: number,
    targetId: number,
    focusFire: boolean
  ): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;
    const shd = shooter.stats.shoulderSpec;
    const dx = tx - shooter.x;
    const dz = tz - shooter.z;
    const dist = Math.max(1, Math.hypot(dx, dz));
    const speed = shd.homing ? 72 : 148;
    const startY = shooter.y + 5.6;
    const flightTime = Math.max(0.1, dist / speed);

    slot.active = true;
    slot.faction = shooter.faction;
    slot.ownerWalkerId = shooter.id;
    slot.ownerSquadIdx = shooter.squadIndex;
    slot.x = shooter.x;
    slot.y = startY;
    slot.z = shooter.z;
    slot.vx = (dx / dist) * speed;
    slot.vz = (dz / dist) * speed;
    slot.vy = shd.homing ? 8.5 : Math.max(-40, Math.min(40, (ty - startY) / flightTime));
    slot.gravity = shd.homing ? 8 : 0;
    slot.life = Math.min(3.2, flightTime + 0.65);
    slot.damage = damage;
    slot.damageType = shd.damageType;
    slot.armorPierce = focusFire ? 0.3 : 0.1;
    slot.splashRadius = Math.max(5.5, shd.splashRadius);
    slot.towerMult = 1.25;
    slot.isArtillery = shd.homing;
    slot.isLaser = shd.damageType === 'laser';
    slot.scale = 1.85;
    slot.colorHex = shd.projectileColor || (shooter.faction === 'player' ? 0x62f4ff : 0xff7044);
    slot.homingTargetId = shd.homing ? targetId : -1;
  }

  private spawnTowerShot(faction: FactionId, fx: number, fz: number, tx: number, tz: number): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;
    const dx = tx - fx;
    const dz = tz - fz;
    const dist = Math.max(1, Math.hypot(dx, dz));
    const speed = 135;
    slot.active = true;
    slot.faction = faction;
    slot.ownerWalkerId = -1;
    slot.ownerSquadIdx = -1;
    slot.x = fx;
    slot.y = 19.0;
    slot.z = fz;
    slot.vx = (dx / dist) * speed;
    slot.vz = (dz / dist) * speed;
    slot.vy = -15.5 / (dist / speed);
    slot.gravity = 0;
    slot.life = dist / speed + 0.18;
    slot.damage = 52;
    slot.damageType = 'explosive';
    slot.armorPierce = 0.15;
    slot.splashRadius = 5.2;
    slot.towerMult = 1.0;
    slot.isArtillery = false;
    slot.isLaser = false;
    slot.scale = 1.7;
    slot.colorHex = faction === 'player' ? 0x62f4ff : 0xff5242;
    slot.homingTargetId = -1;
  }

  private spawnFx(
    x: number,
    y: number,
    z: number,
    hexColor: number,
    startScale: number,
    endScale: number,
    maxAge: number
  ): void {
    const slot = this.fxList.find((f) => !f.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = (Math.random() - 0.5) * 5;
    slot.vy = 2.5 + Math.random() * 6;
    slot.vz = (Math.random() - 0.5) * 5;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.color.setHex(hexColor);
  }

  private stepProjectiles(dt: number): void {
    const colliders = this.worldData?.colliders ?? [];

    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.gravity > 0) {
        p.vy -= p.gravity * dt;
      }

      // Gentle 3D homing steering for shoulder missiles
      if (p.homingTargetId >= 0) {
        const ht = this.allWalkers[p.homingTargetId];
        if (ht && ht.alive) {
          const dx = ht.x - p.x;
          const dy = ht.y + 3.4 - p.y;
          const dz = ht.z - p.z;
          const dist = Math.hypot(dx, dz) || 1;
          const spd = Math.hypot(p.vx, p.vz) || 72;
          p.vx += ((dx / dist) * spd - p.vx) * Math.min(1, dt * 4.5);
          p.vz += ((dz / dist) * spd - p.vz) * Math.min(1, dt * 4.5);
          p.vy += (dy * 1.4 - p.vy) * Math.min(1, dt * 3.0);
        }
      }

      const prevX = p.x;
      const prevZ = p.z;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      // World obstacle impact
      if (!p.isArtillery && p.y < 8 && segmentHitsCollider(prevX, prevZ, p.x, p.z, colliders, p.y)) {
        if (p.splashRadius > 0) this.applySplashDamage(p);
        else this.spawnFx(p.x, Math.max(1.5, p.y), p.z, 0xffaa55, 0.8, 2.2, 0.2);
        p.active = false;
        continue;
      }

      if (p.life <= 0 || p.y <= 0.3) {
        if (p.splashRadius > 0) {
          this.applySplashDamage(p);
        }
        p.active = false;
        continue;
      }

      // Check hit on opposing Command Tower
      const oppTower = p.faction === 'player' ? ENEMY_TOWER_POS : PLAYER_TOWER_POS;
      const distTower = Math.hypot(p.x - oppTower.x, p.z - oppTower.z);
      if (distTower < TOWER_RADIUS) {
        const dmg = p.damage * p.towerMult;
        if (p.faction === 'player') {
          this.enemyTowerHp = Math.max(0, this.enemyTowerHp - dmg);
        } else {
          this.playerTowerHp = Math.max(0, this.playerTowerHp - dmg);
        }
        if (p.ownerWalkerId >= 0) {
          const owner = this.allWalkers[p.ownerWalkerId];
          if (owner) owner.damageDealt += dmg;
        }
        this.spawnFx(p.x, Math.max(3.0, p.y), p.z, p.faction === 'player' ? 0x62f4ff : 0xff5a3a, 1.5, 4.4, 0.3);
        p.active = false;
        continue;
      }

      // Check hit & incoming threat alert on opposing walkers
      const oppFaction: FactionId = p.faction === 'player' ? 'enemy' : 'player';
      let hit = false;
      for (let j = 0; j < this.allWalkers.length; j++) {
        const w = this.allWalkers[j];
        if (!w.alive || w.faction !== oppFaction) continue;
        const dx = w.x - p.x;
        const dz = w.z - p.z;
        const dsq = dx * dx + dz * dz;
        if (dsq < 11.5 && Math.abs(p.y - (w.y + 3.2)) < 4.8) {
          if (p.splashRadius > 0) {
            this.applySplashDamage(p);
          } else {
            this.damageWalker(w, p.damage, p.damageType, p.ownerWalkerId, prevX, prevZ, p.armorPierce);
            this.spawnFx(p.x, Math.max(2.0, p.y), p.z, p.isLaser ? 0x52f0ff : 0xffaa44, 1.0, 2.6, 0.22);
          }
          hit = true;
          break;
        } else if (dsq < 26 * 26) {
          // Incoming projectile proximity detection -> triggers reactive Shot-Dash / Jump Evade!
          const approaching = dx * p.vx + dz * p.vz;
          if (approaching > 40) {
            w.incomingThreatTimer = 0.34;
            w.incomingThreatX = p.vx;
            w.incomingThreatZ = p.vz;
            w.incomingThreatIsSplash = p.splashRadius > 0 || p.isArtillery;
          }
        }
      }
      if (hit) {
        p.active = false;
      }
    }
  }

  private applySplashDamage(p: PooledProjectile): void {
    const oppFaction: FactionId = p.faction === 'player' ? 'enemy' : 'player';
    const rSq = p.splashRadius * p.splashRadius;
    for (const w of this.allWalkers) {
      if (!w.alive || w.faction !== oppFaction) continue;
      const dsq = (w.x - p.x) * (w.x - p.x) + (w.z - p.z) * (w.z - p.z);
      if (dsq <= rSq) {
        // Airborne units clear ground-level explosions!
        const altDiff = Math.abs(w.y - Math.max(0, p.y));
        if (altDiff > 8.5) continue;
        const altMitigation = altDiff > 3.5 ? 0.55 : 1.0;
        const sq = w.faction === 'player' ? this.playerSquads[w.squadIndex] : this.enemySquads[w.squadIndex];
        const spreadMitigation = sq.formation === 'spread' ? 0.72 : 1.0;
        const falloff = 1 - Math.sqrt(dsq) / (p.splashRadius * 1.25);
        this.damageWalker(
          w,
          p.damage * Math.max(0.35, falloff) * spreadMitigation * altMitigation,
          p.damageType,
          p.ownerWalkerId,
          p.x,
          p.z,
          p.armorPierce
        );
      }
    }
    this.spawnFx(p.x, Math.max(2.0, p.y), p.z, 0xff8c38, 2.2, p.splashRadius * 0.72, 0.38);
  }

  private damageWalker(
    target: TacticalWalker,
    rawDmg: number,
    damageType: DamageType,
    attackerId: number,
    fromX: number,
    fromZ: number,
    armorPierce = 0
  ): void {
    const sq = target.faction === 'player' ? this.playerSquads[target.squadIndex] : this.enemySquads[target.squadIndex];

    // 1. Shared DefenseProfile calculation (exact same 100 / defVal formula as game.ts!)
    const baseDef = target.defense[damageType] ?? 100;
    const effectiveDef = Math.max(55, baseDef * (1 - armorPierce));
    const typeMult = 100 / effectiveDef;

    // 2. Directional armor flanking bonus (rear/flank hits deal 1.25x!)
    const incomingAngle = Math.atan2(fromX - target.x, fromZ - target.z);
    let angDiff = Math.abs(incomingAngle - target.yaw) % (Math.PI * 2);
    if (angDiff > Math.PI) angDiff = Math.PI * 2 - angDiff;
    const flankMult = angDiff > 1.9 ? 1.25 : 1.0;

    // 3. Formation & Smoke concealment mitigation
    const formMult = sq.formation === 'tight' && flankMult === 1.0 ? 0.9 : 1.0;
    const smokeMult = sq.inSmoke && damageType !== 'piercing' && damageType !== 'blunt' ? 0.35 : 1.0;

    const dmg = Math.max(1, rawDmg * typeMult * flankMult * formMult * smokeMult);
    target.hp -= dmg;
    target.hitFlash = 1.0;
    target.recentDamage += dmg;
    target.incomingThreatTimer = Math.max(target.incomingThreatTimer, 0.38);
    target.incomingThreatX = target.x - fromX;
    target.incomingThreatZ = target.z - fromZ;
    if (target.rig) {
      triggerWalkerFlinch(target.rig, target.x - fromX, target.z - fromZ, 0.65);
    }

    if (attackerId >= 0) {
      const atk = this.allWalkers[attackerId];
      if (atk) atk.damageDealt += dmg;
    }

    if (target.hp <= 0 && target.alive) {
      target.alive = false;
      target.hp = 0;
      if (target.rig) {
        target.rig.root.visible = false;
      }
      if (attackerId >= 0) {
        const atk = this.allWalkers[attackerId];
        if (atk) atk.kills += 1;
      }
      // Bonus CP on enemy kill
      if (target.faction === 'enemy') {
        this.commandPoints = Math.min(MAX_CP, this.commandPoints + (target.isAce ? 10 : 2));
      }

      this.spawnFx(target.x, target.y + 3.0, target.z, 0xff6a28, 2.4, 7.2, 0.52);
      this.spawnFx(target.x, target.y + 4.2, target.z, 0xffd24c, 1.4, 4.6, 0.34);

      if (target.isPlayerControlled) {
        this.cb.audio.playExplosion(0.85, 'explosive');
        this.cb.onLog(`⚠ 自機が大破しました！ 戦術指揮画面へ移行して残存部隊を指揮してください！`, 'alert');
        this.cb.onRadio?.('作戦司令部', '自機大破を確認！ 無事か！？ 指揮画面へ切り替えた、残りの部隊を頼むぞ！', '#ff6250', 'ai_commander', 0);
        this.viewMode = 'command';
        this.tacticalPause = false;
        this.paused = false;
        this.actionMouseDownL = false;
        this.actionMouseDownR = false;
        if (document.pointerLockElement === this.canvas) {
          try {
            document.exitPointerLock();
          } catch {
            // ignore
          }
        }
        this.camTarget.set(target.x, 0, target.z);
        this.camDist = 195;
        this.camPitch = 0.94;
      } else if (target.isAce) {
        this.cb.audio.playExplosion(0.65, 'explosive');
        if (target.faction === 'enemy') {
          this.cb.onLog(`★ 敵エース【#${String(sq.acePilot.rank).padStart(3, '0')} ${sq.acePilot.name}】を撃破！（CP +10）`, 'good');
          this.cb.onRadio?.('戦術管制', `敵エース ${sq.acePilot.name} の撃破を確認！ 敵${sq.label}の指揮系統が混乱している！`, '#78f08a');
        } else {
          this.cb.onLog(`⚠ 味方エース【${sq.label} ${sq.acePilot.name}】が撃破された！`, 'alert');
          this.cb.onRadio?.(sq.acePilot.name, 'くっ……機体がもたない……！ 残りの部隊に任せたぞ……！', '#ff6250');
        }
      }
    }
  }

  private stepFx(dt: number): void {
    for (const f of this.fxList) {
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.maxAge) {
        f.active = false;
        continue;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
    }
  }

  private stepTrails(dt: number): void {
    for (const tr of this.trails) {
      if (!tr.active) continue;
      tr.age += dt;
      if (tr.age >= tr.maxAge) {
        tr.active = false;
      }
    }
  }

  private checkBattleOutcome(): void {
    if (this.finished) return;
    const playerAlive = this.playerSquads.reduce((acc, s) => acc + s.aliveCount, 0);
    const enemyAlive = this.enemySquads.reduce((acc, s) => acc + s.aliveCount, 0);

    let done = false;
    let win = false;
    let reason = '';

    if (this.enemyTowerHp <= 0) {
      done = true;
      win = true;
      reason = '敵作戦基地（司令タワー）を完全破壊！';
    } else if (enemyAlive <= 0) {
      done = true;
      win = true;
      reason = '敵全10部隊（50機）を完全殲滅！';
    } else if (this.playerTowerHp <= 0) {
      done = true;
      win = false;
      reason = '味方作戦基地（司令タワー）が破壊された……';
    } else if (playerAlive <= 0) {
      done = true;
      win = false;
      reason = '味方全10部隊が壊滅した……';
    }

    if (done) {
      this.finished = true;
      this.phase = 'finished';
      this.victory = win;
      this.reasonJa = reason;
      this.cb.audio.playExplosion(1.0, 'explosive');
      if (win) {
        this.cb.audio.playExtractStinger(true);
        this.cb.onLog(`★ 作戦勝利！ ${reason}`, 'good');
      } else {
        this.cb.audio.playDefeatSequence();
        this.cb.onLog(`✖ 作戦失敗…… ${reason}`, 'alert');
      }

      const acePerfs: CommanderAcePerformance[] = [];
      for (const sq of this.playerSquads) {
        acePerfs.push({
          faction: 'player',
          squadIndex: sq.index,
          pilot: sq.acePilot,
          roleNameJa: sq.role.nameJa,
          kills: sq.kills,
          damageDealt: Math.round(sq.damageDealt),
          aceAlive: sq.aceAlive,
          survivingMembers: sq.aliveCount,
        });
      }
      acePerfs.sort((a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt);

      const playerTotalKills = this.playerSquads.reduce((acc, s) => acc + s.kills, 0);
      const res: CommanderBattleResult = {
        victory: win,
        wasSpectatorMode: this.usedAiSpectatorInBattle,
        reasonJa: reason,
        elapsedSec: this.elapsedSec,
        playerTowerHpPct: Math.round((this.playerTowerHp / TOWER_MAX_HP) * 100),
        enemyTowerHpPct: Math.round((this.enemyTowerHp / TOWER_MAX_HP) * 100),
        playerSquadsAlive: this.playerSquads.filter((s) => s.aliveCount > 0).length,
        playerWalkersAlive: playerAlive,
        enemySquadsAlive: this.enemySquads.filter((s) => s.aliveCount > 0).length,
        enemyWalkersAlive: enemyAlive,
        playerTotalKills,
        acePerformances: acePerfs,
      };
      this.emitHudSnapshot();
      this.cb.onBattleEnd(res);
    }
  }

  private syncVisuals(dt: number): void {
    if (!this.instAceRing || !this.instShadow || !this.instProj || !this.instFx || !this.instTrail) {
      return;
    }

    const animDt = this.phase === 'combat' && !this.paused ? dt * this.speedMult : dt * 0.4;
    let aceSlot = 0;

    for (let i = 0; i < MAX_WALKERS; i++) {
      const w = this.allWalkers[i];
      if (!w || !w.alive) {
        this.dummyObj.position.set(0, -300, 0);
        this.dummyObj.scale.set(0.001, 0.001, 0.001);
        this.dummyObj.updateMatrix();
        this.instShadow.setMatrixAt(i, this.dummyObj.matrix);
        if (w?.rig) w.rig.root.visible = false;
        continue;
      }

      const sc = w.role.scale * (w.isAce ? 1.38 : 1.08);
      const spdNow = Math.hypot(w.vx, w.vz);

      // Update real 3D WalkerRig transform (including real 3D jump/hover altitude w.y!) & skeletal animation
      if (w.rig) {
        w.rig.root.visible = true;
        w.rig.root.position.set(w.x, w.y, w.z);
        w.rig.root.rotation.y = w.yaw;

        const distCamSq = (w.x - this.camTarget.x) ** 2 + (w.z - this.camTarget.z) ** 2;
        const farUnit = distCamSq > 200 * 200;
        if (!farUnit || (i & 1) === (this.frameCount & 1)) {
          const stepDt = farUnit ? animDt * 2 : animDt;
          const sq = w.faction === 'player' ? this.playerSquads[w.squadIndex] : this.enemySquads[w.squadIndex];
          const isDashing = w.dashTimer > 0 || w.shotDashTimer > 0;
          const isFlying = w.flying || !w.grounded;
          const boosting = isDashing || isFlying || sq.overdriveTimer > 0;
          const fwdX = Math.sin(w.yaw);
          const fwdZ = Math.cos(w.yaw);
          const rightX = Math.cos(w.yaw);
          const rightZ = -Math.sin(w.yaw);
          const forwardVel = w.vx * fwdX + w.vz * fwdZ;
          const strafeVel = w.vx * rightX + w.vz * rightZ;
          animateWalkerRig(
            w.rig,
            stepDt,
            this.phase === 'combat' ? spdNow : 0,
            0,
            w.hp < w.maxHp * 0.3,
            undefined,
            w.stats.locomotion,
            boosting,
            {
              grounded: w.grounded,
              dashing: isDashing,
              flying: isFlying,
              vy: w.vy,
              forwardVel,
              strafeVel,
              yaw: w.yaw,
            }
          );
        }
      }

      // Ground contact shadow (shrinks cleanly with altitude so jumps & hover flight read unmistakably from overhead!)
      const altShadowScale = Math.max(0.42, 1.0 - w.y * 0.025);
      this.dummyObj.position.set(w.x, 0.14, w.z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(sc * altShadowScale, 1, sc * altShadowScale);
      this.dummyObj.updateMatrix();
      this.instShadow.setMatrixAt(i, this.dummyObj.matrix);

      // Ace Halo Ring (stays grounded under the Ace and flares bright during shot-dash / aerial flight!)
      if (w.isAce && aceSlot < 20) {
        const ringPulse = w.shotDashTimer > 0 ? 1.38 : !w.grounded ? 1.2 : 1.0;
        this.dummyObj.position.set(w.x, 0.28, w.z);
        this.dummyObj.rotation.set(0, this.elapsedSec * (w.shotDashTimer > 0 ? 5.0 : 1.6), 0);
        this.dummyObj.scale.set(ringPulse, 1, ringPulse);
        this.dummyObj.updateMatrix();
        this.instAceRing.setMatrixAt(aceSlot, this.dummyObj.matrix);
        const haloCol =
          w.shotDashTimer > 0
            ? w.faction === 'player'
              ? 0x7ef8ff
              : 0xff62cc
            : w.faction === 'player'
            ? 0xffd24c
            : 0xff4242;
        this.tmpColor.setHex(haloCol);
        this.instAceRing.setColorAt(aceSlot, this.tmpColor);
        aceSlot++;
      }
    }

    for (let k = aceSlot; k < 20; k++) {
      this.dummyObj.position.set(0, -300, 0);
      this.dummyObj.scale.set(0.001, 0.001, 0.001);
      this.dummyObj.updateMatrix();
      this.instAceRing.setMatrixAt(k, this.dummyObj.matrix);
    }

    this.instShadow.instanceMatrix.needsUpdate = true;
    this.instAceRing.instanceMatrix.needsUpdate = true;
    if (this.instAceRing.instanceColor) this.instAceRing.instanceColor.needsUpdate = true;

    // Projectiles
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = this.projectiles[i];
      if (!p.active) {
        this.dummyObj.position.set(0, -300, 0);
        this.dummyObj.scale.set(0.001, 0.001, 0.001);
        this.dummyObj.updateMatrix();
        this.instProj.setMatrixAt(i, this.dummyObj.matrix);
        continue;
      }
      const hSpd = Math.hypot(p.vx, p.vz) || 1;
      this.dummyObj.position.set(p.x, p.y, p.z);
      this.dummyObj.rotation.set(-Math.atan2(p.vy, hSpd), Math.atan2(p.vx, p.vz), 0, 'YXZ');
      this.dummyObj.scale.set(p.scale, p.scale, p.isLaser ? p.scale * 2.4 : p.scale);
      this.dummyObj.updateMatrix();
      this.instProj.setMatrixAt(i, this.dummyObj.matrix);
      this.tmpColor.setHex(p.colorHex);
      this.instProj.setColorAt(i, this.tmpColor);
    }
    this.instProj.instanceMatrix.needsUpdate = true;
    if (this.instProj.instanceColor) this.instProj.instanceColor.needsUpdate = true;

    // FX particles
    for (let i = 0; i < MAX_FX; i++) {
      const f = this.fxList[i];
      if (!f.active) {
        this.dummyObj.position.set(0, -300, 0);
        this.dummyObj.scale.set(0.001, 0.001, 0.001);
        this.dummyObj.updateMatrix();
        this.instFx.setMatrixAt(i, this.dummyObj.matrix);
        continue;
      }
      const t = f.age / f.maxAge;
      const sc = f.startScale + (f.endScale - f.startScale) * t;
      this.dummyObj.position.set(f.x, f.y, f.z);
      this.dummyObj.rotation.set(t * 2, t * 3, 0);
      this.dummyObj.scale.set(sc, sc, sc);
      this.dummyObj.updateMatrix();
      this.instFx.setMatrixAt(i, this.dummyObj.matrix);
      this.instFx.setColorAt(i, f.color);
    }
    this.instFx.instanceMatrix.needsUpdate = true;
    if (this.instFx.instanceColor) this.instFx.instanceColor.needsUpdate = true;

    // Directional Thruster & Shot-Dash Boost Streaks
    for (let i = 0; i < MAX_TRAILS; i++) {
      const tr = this.trails[i];
      if (!tr.active) {
        this.dummyObj.position.set(0, -300, 0);
        this.dummyObj.scale.set(0.001, 0.001, 0.001);
        this.dummyObj.updateMatrix();
        this.instTrail.setMatrixAt(i, this.dummyObj.matrix);
        continue;
      }
      const remain = Math.max(0.05, 1 - tr.age / tr.maxAge);
      this.dummyObj.position.set(tr.x, tr.y, tr.z);
      this.dummyObj.rotation.set(tr.pitch, tr.yaw, 0, 'YXZ');
      this.dummyObj.scale.set(tr.thickness * remain, tr.thickness * remain, tr.length * (0.45 + 0.55 * remain));
      this.dummyObj.updateMatrix();
      this.instTrail.setMatrixAt(i, this.dummyObj.matrix);
      this.instTrail.setColorAt(i, tr.color);
    }
    this.instTrail.instanceMatrix.needsUpdate = true;
    if (this.instTrail.instanceColor) this.instTrail.instanceColor.needsUpdate = true;

    // Multi-Waypoint Route Lines, Selection Rings & Active Skill Buff Rings
    let wpSlot = 0;
    const pulse = 0.9 + Math.sin(performance.now() * 0.006) * 0.16;

    for (let i = 0; i < 10; i++) {
      const sq = this.playerSquads[i];
      const line = this.orderLinePool[i];
      const ring = this.selectRingPool[i];
      const buffRing = this.buffRingPool[i];
      if (!sq || sq.aliveCount <= 0) {
        line.visible = false;
        ring.visible = false;
        buffRing.visible = false;
        continue;
      }

      const isSel = this.viewMode === 'command' && this.selectedSquads.has(i);
      ring.visible = isSel;
      if (isSel) {
        ring.position.set(sq.centroidX, 0.25, sq.centroidZ);
      }

      // Active Tactical Skill Aura Ring
      if (sq.overdriveTimer > 0 || sq.focusFireTimer > 0 || sq.repairGlowTimer > 0) {
        buffRing.visible = true;
        buffRing.position.set(sq.centroidX, 0.32, sq.centroidZ);
        buffRing.scale.set(pulse, pulse, 1);
        const bCol =
          sq.overdriveTimer > 0 ? 0xff8a3d : sq.focusFireTimer > 0 ? 0xffd24c : 0x78f08a;
        (buffRing.material as THREE.MeshBasicMaterial).color.setHex(bCol);
      } else {
        buffRing.visible = false;
      }

      // Show route polyline for selected squads (or ALL squads during Planning / AI Spectator mode!)
      const showRoute = this.viewMode === 'command' && (isSel || this.phase === 'planning' || this.allyAiControl);
      const pts: Array<{ x: number; z: number }> = [];
      if (sq.order === 'attack_squad' && sq.targetSquadIndex !== null) {
        const esq = this.enemySquads[sq.targetSquadIndex];
        if (esq && esq.aliveCount > 0) pts.push({ x: esq.centroidX, z: esq.centroidZ });
      } else if (sq.order === 'assault_tower') {
        pts.push({ x: ENEMY_TOWER_POS.x, z: ENEMY_TOWER_POS.z });
      } else if (sq.waypoints.length > 0) {
        for (const wp of sq.waypoints) pts.push(wp);
      }

      if (showRoute && pts.length > 0 && Math.hypot(pts[0].x - sq.centroidX, pts[0].z - sq.centroidZ) > 8) {
        const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, sq.centroidX, 0.85, sq.centroidZ);
        let vertCount = 1;
        const lineColor =
          sq.order === 'attack_squad' || sq.order === 'assault_tower'
            ? 0xff6848
            : sq.order === 'defend_base'
            ? 0x72f296
            : isSel
            ? 0x52f0ff
            : 0x3a9eb8;

        for (let k = 0; k < pts.length && vertCount < 16; k++) {
          posAttr.setXYZ(vertCount, pts[k].x, 0.85, pts[k].z);
          vertCount++;
          if (isSel && wpSlot < MAX_WAYPOINT_MARKERS) {
            const m = this.waypointMarkerPool[wpSlot++];
            m.visible = true;
            m.position.set(pts[k].x, 0.34, pts[k].z);
            m.scale.set(pulse, pulse, 1);
            (m.material as THREE.MeshBasicMaterial).color.setHex(lineColor);
          }
        }
        posAttr.needsUpdate = true;
        line.geometry.setDrawRange(0, vertCount);
        (line.material as THREE.LineBasicMaterial).color.setHex(lineColor);
        (line.material as THREE.LineBasicMaterial).opacity = isSel ? 0.92 : 0.42;
        line.visible = true;
      } else {
        line.visible = false;
      }
    }

    for (let k = wpSlot; k < MAX_WAYPOINT_MARKERS; k++) {
      this.waypointMarkerPool[k].visible = false;
    }

    if (this.aiOrderBeaconGroup) {
      if (this.playerParticipates && this.allyAiControl && this.activeAiOrder && this.playerWalker?.alive) {
        this.aiOrderBeaconGroup.visible = true;
        this.aiOrderBeaconGroup.position.set(this.activeAiOrder.targetX, 0, this.activeAiOrder.targetZ);
        const bPulse = 0.88 + Math.sin(performance.now() * 0.008) * 0.18;
        this.aiOrderBeaconGroup.scale.set(bPulse, 1, bPulse);
        const bCol = this.aiAngerLevel >= 3 ? 0xff4238 : this.aiAngerLevel >= 2 ? 0xff8a3d : 0xffd24c;
        this.aiOrderBeaconGroup.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            const mat = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial;
            if (mat) mat.color.setHex(bCol);
          }
        });
      } else {
        this.aiOrderBeaconGroup.visible = false;
      }
    }

    if (this.playerTowerGroup) this.playerTowerGroup.visible = this.playerTowerHp > 0;
    if (this.enemyTowerGroup) this.enemyTowerGroup.visible = this.enemyTowerHp > 0;
  }

  private renderMinimap(): void {
    if (!this.minimapCanvas || !this.minimapCtx) return;
    const ctx = this.minimapCtx;
    const W = this.minimapCanvas.width;
    const H = this.minimapCanvas.height;

    const toMx = (x: number) => ((x + FIELD_HALF_W) / (FIELD_HALF_W * 2)) * W;
    const toMy = (z: number) => ((z + FIELD_HALF_H) / (FIELD_HALF_H * 2)) * H;

    ctx.fillStyle = '#0e1412';
    ctx.fillRect(0, 0, W, H);

    // Subtle grid
    ctx.strokeStyle = 'rgba(130, 175, 145, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.stroke();

    // Planning deployment zone on minimap
    if (this.phase === 'planning') {
      ctx.fillStyle = 'rgba(82, 240, 255, 0.12)';
      ctx.strokeStyle = 'rgba(82, 240, 255, 0.55)';
      const dx1 = toMx(DEPLOY_ZONE.minX);
      const dy1 = toMy(DEPLOY_ZONE.minZ);
      const dx2 = toMx(DEPLOY_ZONE.maxX);
      const dy2 = toMy(DEPLOY_ZONE.maxZ);
      ctx.fillRect(dx1, dy1, dx2 - dx1, dy2 - dy1);
      ctx.strokeRect(dx1, dy1, dx2 - dx1, dy2 - dy1);
    }

    // World colliders (buildings / cover)
    if (this.worldData) {
      ctx.fillStyle = 'rgba(128, 138, 132, 0.48)';
      for (const c of this.worldData.colliders) {
        // Skip outer perimeter walls
        if (Math.abs(c.minX) > FIELD_HALF_W || Math.abs(c.minZ) > FIELD_HALF_H) continue;
        const rx = toMx(c.minX);
        const ry = toMy(c.minZ);
        const rw = Math.max(2, toMx(c.maxX) - rx);
        const rh = Math.max(2, toMy(c.maxZ) - ry);
        ctx.fillRect(rx, ry, rw, rh);
      }
    }

    // Smoke zones on minimap
    for (const sz of this.smokeZones) {
      ctx.fillStyle = 'rgba(123, 232, 245, 0.28)';
      ctx.beginPath();
      ctx.arc(toMx(sz.x), toMy(sz.z), (sz.radius / (FIELD_HALF_W * 2)) * W, 0, Math.PI * 2);
      ctx.fill();
    }

    // Multi-waypoint order lines on minimap
    ctx.lineWidth = 1.25;
    const minimapSquadIndices = this.allyAiControl
      ? this.playerSquads.map((s) => s.index)
      : Array.from(this.selectedSquads);
    for (const sIdx of minimapSquadIndices) {
      const sq = this.playerSquads[sIdx];
      if (!sq || sq.aliveCount <= 0) continue;
      const isSel = this.selectedSquads.has(sIdx);
      const alpha = !this.allyAiControl || isSel ? 0.85 : 0.35;
      ctx.strokeStyle =
        sq.order === 'assault_tower' || sq.order === 'attack_squad'
          ? `rgba(255,110,72,${alpha})`
          : sq.order === 'defend_base'
          ? `rgba(120,240,145,${alpha})`
          : `rgba(82,240,255,${alpha})`;
      ctx.beginPath();
      ctx.moveTo(toMx(sq.centroidX), toMy(sq.centroidZ));
      for (const wp of sq.waypoints) {
        ctx.lineTo(toMx(wp.x), toMy(wp.z));
      }
      ctx.stroke();
    }

    // Command Towers
    const drawTower = (x: number, z: number, color: string, hp: number) => {
      if (hp <= 0) return;
      const mx = toMx(x);
      const my = toMy(z);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(mx, my - 6);
      ctx.lineTo(mx + 6, my);
      ctx.lineTo(mx, my + 6);
      ctx.lineTo(mx - 6, my);
      ctx.closePath();
      ctx.fill();
    };
    drawTower(PLAYER_TOWER_POS.x, PLAYER_TOWER_POS.z, '#52f0ff', this.playerTowerHp);
    drawTower(ENEMY_TOWER_POS.x, ENEMY_TOWER_POS.z, '#ff5040', this.enemyTowerHp);

    // Walkers
    for (const w of this.allWalkers) {
      if (!w.alive) continue;
      const mx = toMx(w.x);
      const my = toMy(w.z);
      if (w.isPlayerControlled) {
        ctx.fillStyle = '#78ffaa';
        ctx.beginPath();
        ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (w.isAce) {
        ctx.fillStyle = w.faction === 'player' ? '#ffd24c' : '#ff9442';
        ctx.fillRect(mx - 2.3, my - 2.3, 4.6, 4.6);
      } else {
        ctx.fillStyle = w.faction === 'player' ? '#62e0ff' : '#ff4d42';
        ctx.fillRect(mx - 1.3, my - 1.3, 2.6, 2.6);
      }
    }

    // AI Commander Objective Marker on Minimap
    if (this.playerParticipates && this.allyAiControl && this.activeAiOrder && this.playerWalker?.alive) {
      const ox = toMx(this.activeAiOrder.targetX);
      const oy = toMy(this.activeAiOrder.targetZ);
      const px = toMx(this.playerWalker.x);
      const py = toMy(this.playerWalker.z);
      const col = this.aiAngerLevel >= 3 ? '#ff4238' : this.aiAngerLevel >= 2 ? '#ff8a3d' : '#ffd24c';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(ox, oy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(ox, oy, 6.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Camera viewport box
    const cx = toMx(this.camTarget.x);
    const cy = toMy(this.camTarget.z);
    const boxW = Math.max(20, (this.camDist / 310) * W * 0.48);
    const boxH = Math.max(14, (this.camDist / 310) * H * 0.42);
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.9)';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
  }

  private projectToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this.tmpVec3.set(x, y, z).project(this.camera);
    const visible = this.tmpVec3.z >= -1 && this.tmpVec3.z <= 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    return {
      x: (this.tmpVec3.x * 0.5 + 0.5) * w,
      y: (-this.tmpVec3.y * 0.5 + 0.5) * h,
      visible,
    };
  }

  public getSnapshot(): CommanderBattleSnapshot {
    const mapSquad = (sq: TacticalSquad): CommanderHudSquadSummary => {
      const proj = this.projectToScreen(sq.centroidX, 9.5, sq.centroidZ);
      let reloadingCount = 0;
      for (const w of sq.walkers) {
        if (w.alive && (w.reloadTimer > 0 || w.overheated)) reloadingCount++;
      }
      return {
        index: sq.index,
        faction: sq.faction,
        roleId: sq.role.id,
        roleShort: sq.role.shortJa,
        roleColor: sq.role.accentColor,
        aceName: sq.acePilot.name,
        aceRank: sq.acePilot.rank,
        aceTier: sq.acePilot.tier,
        aceAlive: sq.aceAlive,
        aliveCount: sq.aliveCount,
        hpRatio: sq.hpRatio,
        order: sq.order,
        formation: sq.formation,
        selected: sq.faction === 'player' && this.selectedSquads.has(sq.index),
        kills: sq.kills,
        waypointCount: sq.waypoints.length,
        overdriveActive: sq.overdriveTimer > 0,
        focusFireActive: sq.focusFireTimer > 0,
        repairGlowActive: sq.repairGlowTimer > 0,
        inSmoke: sq.inSmoke,
        reloadingCount,
        screenX: proj.x,
        screenY: proj.y,
        screenVisible: proj.visible && sq.aliveCount > 0,
      };
    };

    const pWalkers = this.playerSquads.reduce((a, s) => a + s.aliveCount, 0);
    const eWalkers = this.enemySquads.reduce((a, s) => a + s.aliveCount, 0);
    const hasLivingSelected = Array.from(this.selectedSquads).some((i) => (this.playerSquads[i]?.aliveCount ?? 0) > 0);

    const skills: CommanderSkillStateSnapshot[] = COMMANDER_SKILLS.map((sk) => ({
      id: sk.id,
      cooldownLeft: this.skillCooldowns[sk.id],
      cooldownMax: sk.cooldownSec,
      cpCost: sk.cpCost,
      canCast:
        !this.allyAiControl &&
        this.phase === 'combat' &&
        !this.finished &&
        hasLivingSelected &&
        this.skillCooldowns[sk.id] <= 0.05 &&
        this.commandPoints >= sk.cpCost,
    }));

    const dragBox: CommanderDragBoxState = this.draggingBox
      ? {
          active: true,
          x: Math.min(this.dragStartClient.x, this.dragCurrClient.x),
          y: Math.min(this.dragStartClient.y, this.dragCurrClient.y),
          w: Math.abs(this.dragCurrClient.x - this.dragStartClient.x),
          h: Math.abs(this.dragCurrClient.y - this.dragStartClient.y),
        }
      : { active: false, x: 0, y: 0, w: 0, h: 0 };

    let airborneNow = 0;
    let dashingNow = 0;
    for (const w of this.allWalkers) {
      if (!w.alive) continue;
      if (!w.grounded || w.y > 0.6) airborneNow++;
      if (w.shotDashTimer > 0 || w.dashTimer > 0) dashingNow++;
    }

    let followSquadLabel = '';
    if (this.cameraMode === 'follow' && this.followSquadFaction && this.followSquadIndex !== null) {
      const fList = this.followSquadFaction === 'enemy' ? this.enemySquads : this.playerSquads;
      const fSq = fList[this.followSquadIndex];
      if (fSq) {
        const prefix = this.followSquadFaction === 'enemy' ? '敵' : '味方';
        followSquadLabel = `${prefix}${fSq.label}（${fSq.role.shortJa}）`;
      }
    }

    const pw = this.playerWalker;
    const aiOrderSnap: CommanderAiOrderSnapshot | null =
      this.playerParticipates && this.allyAiControl && this.activeAiOrder && pw?.alive
        ? {
            type: this.activeAiOrder.type,
            labelJa: this.activeAiOrder.labelJa,
            targetX: this.activeAiOrder.targetX,
            targetZ: this.activeAiOrder.targetZ,
            distMeters: Math.round(Math.hypot(this.activeAiOrder.targetX - pw.x, this.activeAiOrder.targetZ - pw.z)),
            angerLevel: this.aiAngerLevel,
            disobeyCount: this.aiDisobeyCount,
            statusJa: this.activeAiOrder.statusJa,
          }
        : null;

    return {
      active: this.active,
      phase: this.phase,
      finished: this.finished,
      victory: this.victory,
      reasonJa: this.reasonJa,
      elapsedSec: this.elapsedSec,
      speedMult: this.speedMult,
      paused: this.paused,
      allyAiControl: this.allyAiControl,
      playerParticipates: this.playerParticipates,
      playerSquadIndex: this.playerSquadIndex,
      viewMode: this.viewMode,
      tacticalPause: this.tacticalPause,
      playerAlive: Boolean(pw?.alive),
      playerHp: pw ? Math.max(0, Math.round(pw.hp)) : 0,
      playerMaxHp: pw ? Math.round(pw.maxHp) : 0,
      playerFuel: pw ? Math.round(pw.fuel) : 0,
      playerMaxFuel: pw ? Math.round(pw.maxFuel) : 100,
      playerHeat: pw ? Math.round(pw.heat) : 0,
      playerOverheated: Boolean(pw?.overheated),
      playerAmmoR: pw ? pw.ammo : 0,
      playerMagR: pw ? pw.magSize : 0,
      playerReloadingR: Boolean(pw && pw.reloadTimer > 0),
      playerWeaponRName: pw ? pw.stats.weaponR.name : '',
      playerWeaponLName: pw ? pw.stats.weaponL.name : '',
      playerShoulderName: pw ? pw.stats.shoulder.name : '',
      playerShoulderCd: pw ? Math.max(0, Number(pw.shoulderCd.toFixed(1))) : 0,
      playerPackName: pw ? pw.stats.pack.name : '',
      playerPackActionLabel: pw ? pw.stats.backpackSpec.actionLabel : '',
      playerPackCd: Math.max(0, Number(this.playerPackCd.toFixed(1))),
      playerSkillName: pw ? pw.stats.activeSkill.name : '',
      playerSkillIcon: pw ? pw.stats.activeSkill.icon : '',
      playerSkillColor: pw ? pw.stats.activeSkill.accentColor : '#78ffaa',
      playerSkillCd: Math.max(0, Number(this.playerSkillCd.toFixed(1))),
      playerOverdriveActive: this.playerOverdriveTimer > 0,
      playerTargetLocked: this.playerTargetLocked,
      playerTargetName: this.playerTargetName,
      playerKills: pw ? pw.kills : 0,
      aiOrder: aiOrderSnap,
      cameraMode: this.cameraMode,
      followSquadIndex: this.followSquadIndex,
      followSquadFaction: this.followSquadFaction,
      followSquadLabel,
      mapId: this.mapCfg.id,
      mapNameJa: this.mapCfg.nameJa,
      commandPoints: Math.floor(this.commandPoints),
      maxCommandPoints: MAX_CP,
      skills,
      playerTowerHp: Math.round(this.playerTowerHp),
      playerTowerMaxHp: TOWER_MAX_HP,
      enemyTowerHp: Math.round(this.enemyTowerHp),
      enemyTowerMaxHp: TOWER_MAX_HP,
      playerTowerScreen: this.projectToScreen(PLAYER_TOWER_POS.x, 34, PLAYER_TOWER_POS.z),
      enemyTowerScreen: this.projectToScreen(ENEMY_TOWER_POS.x, 34, ENEMY_TOWER_POS.z),
      playerWalkersAlive: pWalkers,
      enemyWalkersAlive: eWalkers,
      playerSquadsAlive: this.playerSquads.filter((s) => s.aliveCount > 0).length,
      enemySquadsAlive: this.enemySquads.filter((s) => s.aliveCount > 0).length,
      selectedSquadIndices: Array.from(this.selectedSquads),
      activeOrderMode: this.activeOrderMode,
      dragBox,
      playerSquads: this.playerSquads.map(mapSquad),
      enemySquads: this.enemySquads.map(mapSquad),
      maneuverTelemetry: {
        totalShotDashes: this.maneuverStats.totalShotDashes,
        aceShotDashes: this.maneuverStats.aceShotDashes,
        totalJumps: this.maneuverStats.totalJumps,
        aceJumps: this.maneuverStats.aceJumps,
        coverSeeks: this.maneuverStats.coverSeeks,
        airborneNow,
        dashingNow,
      },
    };
  }

  private emitHudSnapshot(): void {
    this.cb.onHudUpdate(this.getSnapshot());
  }

  private screenToWorldGround(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, hit) ? hit : null;
  }

  private handleContextClick(worldPt: THREE.Vector3, shiftKey: boolean, altKey: boolean): void {
    // 0. Pre-battle Reposition in Deployment Zone
    if (this.phase === 'planning' && (this.activeOrderMode === 'reposition' || altKey)) {
      this.repositionSelectedSquadsInDeployZone(worldPt.x, worldPt.z);
      return;
    }

    // 1. Check Enemy Tower hit -> Assault Tower
    if (
      this.enemyTowerHp > 0 &&
      Math.hypot(worldPt.x - ENEMY_TOWER_POS.x, worldPt.z - ENEMY_TOWER_POS.z) < TOWER_RADIUS + 10
    ) {
      this.issueOrderAssaultTower();
      return;
    }

    // 2. Check Friendly Tower hit -> Defend Base
    if (
      this.playerTowerHp > 0 &&
      Math.hypot(worldPt.x - PLAYER_TOWER_POS.x, worldPt.z - PLAYER_TOWER_POS.z) < TOWER_RADIUS + 10
    ) {
      this.issueOrderDefendBase();
      return;
    }

    // 3. Check Enemy Squad near click -> Attack Squad
    let bestEnemyIdx = -1;
    let bestEnemyDist = 20;
    for (const esq of this.enemySquads) {
      if (esq.aliveCount <= 0) continue;
      const d = Math.hypot(worldPt.x - esq.centroidX, worldPt.z - esq.centroidZ);
      if (d < bestEnemyDist) {
        bestEnemyDist = d;
        bestEnemyIdx = esq.index;
      }
    }
    if (bestEnemyIdx >= 0 && !shiftKey && this.activeOrderMode !== 'waypoint') {
      this.issueAttackSquadOrder(bestEnemyIdx);
      return;
    }

    // 4. Ground Move / Multi-Waypoint
    const appendWp = shiftKey || this.activeOrderMode === 'waypoint';
    this.issueMoveOrderToPoint(worldPt.x, worldPt.z, appendWp);
  }

  private completeDragBoxSelection(additive: boolean): void {
    const x1 = Math.min(this.dragStartClient.x, this.dragCurrClient.x);
    const x2 = Math.max(this.dragStartClient.x, this.dragCurrClient.x);
    const y1 = Math.min(this.dragStartClient.y, this.dragCurrClient.y);
    const y2 = Math.max(this.dragStartClient.y, this.dragCurrClient.y);

    const found: number[] = [];
    for (const sq of this.playerSquads) {
      if (sq.aliveCount <= 0) continue;
      const proj = this.projectToScreen(sq.centroidX, 3.0, sq.centroidZ);
      if (proj.visible && proj.x >= x1 && proj.x <= x2 && proj.y >= y1 && proj.y <= y2) {
        found.push(sq.index);
      }
    }

    if (found.length > 0) {
      if (!additive) this.selectedSquads.clear();
      for (const idx of found) this.selectedSquads.add(idx);
      this.cb.audio.playUiClick();
      this.emitHudSnapshot();
    }
  }

  private bindInputListeners(): void {
    if (this.listenersBound) return;
    this.listenersBound = true;

    window.addEventListener('resize', () => {
      if (this.active) this.handleResize();
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      this.keys.add(e.code);

      if (this.finished) return;

      // [M] Key Tactical Pause & Command Screen Toggle when player participates
      if (e.code === 'KeyM' && this.playerParticipates) {
        e.preventDefault();
        this.toggleTacticalCommandMode();
        return;
      }

      // In Direct Action Control mode, do not trigger RTS command hotkeys
      if (this.viewMode === 'action') {
        if (e.code === 'Space') {
          e.preventDefault();
        }
        return;
      }

      // 1..9, 0 select squads 1..10 (in AI spectator mode, also focuses/follows if in follow mode)
      if (e.code >= 'Digit1' && e.code <= 'Digit9') {
        const idx = Number.parseInt(e.code.replace('Digit', ''), 10) - 1;
        this.selectSquad(idx, e.shiftKey);
        if (this.allyAiControl && this.cameraMode === 'follow') {
          this.followSquad('player', idx);
        }
      } else if (e.code === 'Digit0') {
        this.selectSquad(9, e.shiftKey);
        if (this.allyAiControl && this.cameraMode === 'follow') {
          this.followSquad('player', 9);
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (this.phase === 'planning') {
          this.beginCombat();
        } else if (this.tacticalPause && this.playerParticipates) {
          this.toggleTacticalCommandMode();
        } else {
          this.setPaused(!this.paused);
        }
      } else if (!this.allyAiControl) {
        if (e.code === 'KeyG') {
          this.issueOrderAssaultTower();
        } else if (e.code === 'KeyB') {
          this.issueOrderDefendBase();
        } else if (e.code === 'KeyF') {
          this.toggleFormationForSelected();
        } else if (e.code === 'KeyM') {
          this.setOrderMode('move');
        } else if (e.code === 'KeyT') {
          this.setOrderMode('attack');
        } else if (e.code === 'KeyV') {
          this.setOrderMode('waypoint');
        } else if (e.code === 'KeyP' && this.phase === 'planning') {
          this.setOrderMode('reposition');
        } else if (e.code === 'KeyX') {
          this.selectAllSquads();
        } else {
          // Tactical Skill hotkeys (Z/C/R/H or F1..F4)
          for (const sk of COMMANDER_SKILLS) {
            if (e.code === sk.keyCode || e.code === sk.altKeyCode) {
              e.preventDefault();
              this.triggerTacticalSkill(sk.id);
              break;
            }
          }
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active || this.finished) return;
      if (this.viewMode === 'action') {
        this.cb.audio.unlock();
        if (!this.pointerLocked && this.canvas.requestPointerLock) {
          try {
            this.canvas.requestPointerLock();
          } catch {
            // ignore pointer lock rejections
          }
        }
        if (e.button === 0) this.actionMouseDownL = true;
        if (e.button === 2) this.actionMouseDownR = true;
        return;
      }
      if (e.button === 2 || e.button === 1) {
        this.draggingRotate = true;
        this.rightDragged = false;
        this.rightDownPos = { x: e.clientX, y: e.clientY };
        this.lastMouse = { x: e.clientX, y: e.clientY };
      } else if (e.button === 0) {
        if (!this.allyAiControl && this.activeOrderMode !== 'default') {
          const pt = this.screenToWorldGround(e.clientX, e.clientY);
          if (pt) this.handleContextClick(pt, e.shiftKey, e.altKey);
        } else {
          // Begin potential drag-box selection
          this.draggingBox = true;
          this.dragStartClient = { x: e.clientX, y: e.clientY };
          this.dragCurrClient = { x: e.clientX, y: e.clientY };
        }
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      if (this.viewMode === 'action') {
        if (this.pointerLocked || this.actionMouseDownL || this.actionMouseDownR) {
          const sens = 0.0028;
          this.playerAimYaw -= e.movementX * sens;
          this.playerAimPitch = Math.max(-0.48, Math.min(0.55, this.playerAimPitch + e.movementY * sens));
        }
        return;
      }
      if (this.draggingRotate) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.lastMouse = { x: e.clientX, y: e.clientY };
        if (Math.hypot(e.clientX - this.rightDownPos.x, e.clientY - this.rightDownPos.y) > 6) {
          this.rightDragged = true;
        }
        this.camYaw -= dx * 0.0065;
        this.camPitch = Math.max(0.45, Math.min(1.36, this.camPitch + dy * 0.0045));
      } else if (this.draggingBox) {
        this.dragCurrClient = { x: e.clientX, y: e.clientY };
        this.emitHudSnapshot();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.active) return;
      if (e.button === 0) this.actionMouseDownL = false;
      if (e.button === 2) this.actionMouseDownR = false;
      if (this.viewMode === 'action') return;
      if ((e.button === 2 || e.button === 1) && this.draggingRotate) {
        this.draggingRotate = false;
        if (e.button === 2 && !this.rightDragged && !this.finished && !this.allyAiControl) {
          const pt = this.screenToWorldGround(e.clientX, e.clientY);
          if (pt) this.handleContextClick(pt, e.shiftKey, e.altKey);
        }
      } else if (e.button === 0 && this.draggingBox) {
        this.draggingBox = false;
        const dist = Math.hypot(e.clientX - this.dragStartClient.x, e.clientY - this.dragStartClient.y);
        if (dist > 10) {
          this.completeDragBoxSelection(e.shiftKey);
        } else {
          // Single left-click: select friendly squad (or in spectator mode, click any squad to follow)
          const pt = this.screenToWorldGround(e.clientX, e.clientY);
          if (pt) {
            let pickedFriendly = -1;
            let bestFriendlyD = 20;
            for (const psq of this.playerSquads) {
              if (psq.aliveCount <= 0) continue;
              const d = Math.hypot(pt.x - psq.centroidX, pt.z - psq.centroidZ);
              if (d < bestFriendlyD) {
                bestFriendlyD = d;
                pickedFriendly = psq.index;
              }
            }
            if (this.allyAiControl) {
              let pickedEnemy = -1;
              let bestEnemyD = 20;
              for (const esq of this.enemySquads) {
                if (esq.aliveCount <= 0) continue;
                const d = Math.hypot(pt.x - esq.centroidX, pt.z - esq.centroidZ);
                if (d < bestEnemyD) {
                  bestEnemyD = d;
                  pickedEnemy = esq.index;
                }
              }
              if (pickedFriendly >= 0 && (pickedEnemy < 0 || bestFriendlyD <= bestEnemyD)) {
                this.followSquad('player', pickedFriendly);
              } else if (pickedEnemy >= 0) {
                this.followSquad('enemy', pickedEnemy);
              }
            } else if (pickedFriendly >= 0) {
              this.selectSquad(pickedFriendly, e.shiftKey);
            }
          }
        }
        this.emitHudSnapshot();
      }
      this.minimapDragging = false;
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return;
        e.preventDefault();
        if (this.cameraMode === 'overview') {
          this.cameraMode = 'free';
        }
        this.camDist = Math.max(58, Math.min(440, this.camDist + Math.sign(e.deltaY) * 18));
        // Smoothly adjust overhead pitch as player zooms in/out
        const t = (this.camDist - 58) / (440 - 58);
        this.camPitch = 0.62 + t * 0.56;
      },
      { passive: false }
    );

    if (this.minimapCanvas) {
      this.minimapCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
      const minimapToWorld = (clientX: number, clientY: number) => {
        const rect = this.minimapCanvas!.getBoundingClientRect();
        const rx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        const ry = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
        return {
          wx: (rx * 2 - 1) * FIELD_HALF_W,
          wz: (ry * 2 - 1) * FIELD_HALF_H,
        };
      };
      this.minimapCanvas.addEventListener('mousedown', (e) => {
        if (!this.active || !this.minimapCanvas) return;
        const { wx, wz } = minimapToWorld(e.clientX, e.clientY);
        if (e.button === 2) {
          if (!this.allyAiControl) {
            this.issueMoveOrderToPoint(wx, wz, e.shiftKey || this.activeOrderMode === 'waypoint');
          }
        } else {
          this.minimapDragging = true;
          this.cameraMode = 'free';
          this.followSquadFaction = null;
          this.followSquadIndex = null;
          this.camTarget.set(wx, 0, wz);
        }
      });
      this.minimapCanvas.addEventListener('mousemove', (e) => {
        if (!this.active || !this.minimapDragging || !this.minimapCanvas) return;
        const { wx, wz } = minimapToWorld(e.clientX, e.clientY);
        this.camTarget.set(wx, 0, wz);
      });
    }
  }
}

export function getPersonaShortLabel(pilot: ArenaPilotSpec): string {
  return ARENA_PERSONA_PROFILES[pilot.personaId]?.shortTagJa ?? '戦術';
}

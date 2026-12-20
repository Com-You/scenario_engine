import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  ArmorParts,
  DefenseMissionConfig,
  ExtractionRouteId,
  GameStateSnapshot,
  getMapScenario,
  MapId,
  MissionResult,
  MissionTargetConfig,
  ObjectiveCheckItem,
  PilotGender,
  PrepOutcome,
  ScreenMode,
  WingmanOrder,
  WingmanPresetId,
} from './types.js';
import {
  AllySpawnSpec,
  AllySquadUnit,
  BattleModeId,
  BattleModePlugin,
  BattlePluginContext,
  BossCutinPayload,
  EnemySpawnOverride,
} from './battle_plugin.js';
import {
  debugLog,
  debugLogThrottled,
  getDebugLogCount,
  isDebugMode,
  updateDebugDiagnostics,
} from './debug_logger.js';
import {
  ACTIVE_SKILLS,
  ActiveSkillId,
  ComputedWalkerStats,
  computeWalkerStats,
  DamageType,
  DEFAULT_EQUIPPED,
  DefenseProfile,
  EquippedLoadout,
  getPartById,
  getWingmanPreset,
  LOCOMOTION_LABELS,
  MINE_BLAST_RADIUS,
  pickSalvageDropForCrate,
  pickSalvageDropForEnemyKill,
  ProjectileVisualKind,
  WeaponSpec,
  WingmanPreset,
} from './parts.js';
import {
  applyArenaParityArmorDamage,
  ARENA_AI_MELEE_TUNING,
  ArenaParityState,
  createArenaParityState,
  getArenaArmPenalties,
  getArenaHeadPenalties,
  getArenaLegSpeedMult,
  getArenaMaxTorsoHp,
} from './arena_ai.js';
import {
  buildMapWorld,
  ExtractionZone,
  resolveCircleAABB,
  segmentColliderHitT,
  segmentHitsCollider,
  WorldData,
} from './world.js';
import {
  animatePilotRig,
  animateWalkerRig,
  applyWalkerVisualCustomization,
  attachEnemyAceVisuals,
  createRigFromTemplate,
  detachWalkerHandWeapon,
  getModelForArchetype,
  getPilotMuzzleWorldPosition,
  loadAllModels,
  LoadedModels,
  MeleeAnimStyle,
  RangedRecoilStyle,
  restoreWalkerHandWeapons,
  triggerPilotMineAnim,
  triggerWalkerBackpackAction,
  triggerWalkerFlinch,
  triggerWalkerLanding,
  triggerWalkerMeleeSwing,
  triggerWalkerRangedFire,
  triggerWalkerShoulderFire,
  WALKER_SCALE,
  WalkerRig,
} from './entities.js';
import { createWalkerEnvMap } from './mech_visuals.js';
import { AudioEngine } from './audio.js';
import { VoiceEngine } from './voice.js';
import { AimTargetInfo, CompassTargetItem, HudRenderer, WorldMarkerItem } from './hud.js';
import { GamepadFrameState, GamepadManager } from './gamepad.js';
import { AceComboStyle, EnemyTier, EnemyVariantId, getChapterByMapId, getEnemyVariant } from './story.js';
import { getPortraitSvg, PortraitId } from './portraits.js';
import {
  buildEnemyPilotProfile,
  buildWingmanPilotProfile,
  computePilotBonuses,
  createDefaultPilotProfile,
  getPilotTraitDef,
  PilotCombatBonuses,
  PilotProfile,
} from './pilot.js';
import {
  ALL_CHATTER_VOICE_IDS,
  PickChatterOptions,
  RadioChatterCategory,
  RadioChatterManager,
} from './radio_chatter.js';

const BARE_HAND_PUNCH_SPEC: WeaponSpec = {
  damage: 28,
  damageType: 'blunt',
  fireInterval: 0.44,
  magSize: 1,
  reserveAmmo: 0,
  pellets: 1,
  spread: 0,
  projectileSpeed: 0,
  projectileLife: 0.1,
  projectileColor: 0xffd27a,
  projectileScale: 0.25,
  heatPerShot: 2.2,
  reloadTime: 0.5,
  splashRadius: 0,
  recoil: 0.6,
  sound: 'melee_blunt',
  visualKind: 'autocannon',
  gravity: 0,
  drag: 0,
  accel: 0,
  isMelee: true,
  meleeRange: 8.6,
  meleeArc: 1.05,
  meleeLunge: 16.5,
};

interface HandWeaponState {
  ammo: number;
  maxAmmo: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadTimer: number;
  fireCooldown: number;
  thrown: boolean;
}

interface WalkerUnit {
  id: 'lead' | 'wingman';
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  coyoteTimer: number;
  flying: boolean;
  dashing: boolean;
  sprinting: boolean;
  wasDashing: boolean;
  armor: ArmorParts;
  alive: boolean;
  fuel: number;
  maxFuel: number;
  heat: number;
  handR: HandWeaponState;
  handL: HandWeaponState;
  shoulderCharges: number;
  shoulderCooldown: number;
  packCharges: number;
  packCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  shotDashTimer: number;
  shotDashCooldown: number;
  shotDashDirX: number;
  shotDashDirZ: number;
  shotDashSpeed: number;
  skillCooldown: number;
  overdriveTimer: number;
  skillReadyFlashTimer: number;
  rig: WalkerRig;
}

interface PilotUnit {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  yaw: number;
  hp: number;
  ammo: number;
  maxAmmo: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadTimer: number;
  fireCooldown: number;
  mineCharges: number;
  mineCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  sprinting: boolean;
  invulnTimer: number;
  rig: WalkerRig;
}

type EnemyRole = 'trooper' | 'recon' | 'sniper' | 'artillery' | 'bruiser' | 'heavy' | 'tank';

interface EnemyMobilityProfile {
  maxFuel: number;
  fuelRegen: number;
  dashSpeedMult: number;
  dashDurMin: number;
  dashDurMax: number;
  dashCdMin: number;
  dashCdMax: number;
  dashFuelBurn: number;
  jumpVel: number;
  flightThrust: number;
  flightDurMin: number;
  flightDurMax: number;
  flightCdMin: number;
  flightCdMax: number;
  flightFuelBurn: number;
  maxAlt: number;
  weightFactor: number;
  exhaustColor: number;
}

const ENEMY_MOBILITY: Record<EnemyRole, EnemyMobilityProfile> = {
  recon: {
    maxFuel: 130,
    fuelRegen: 30,
    dashSpeedMult: 2.08,
    dashDurMin: 0.72,
    dashDurMax: 1.38,
    dashCdMin: 1.15,
    dashCdMax: 2.15,
    dashFuelBurn: 22,
    jumpVel: 16.8,
    flightThrust: 38.5,
    flightDurMin: 1.35,
    flightDurMax: 2.5,
    flightCdMin: 2.8,
    flightCdMax: 4.8,
    flightFuelBurn: 23,
    maxAlt: 20.5,
    weightFactor: 0.76,
    exhaustColor: 0x67f0ff,
  },
  trooper: {
    maxFuel: 96,
    fuelRegen: 20,
    dashSpeedMult: 1.92,
    dashDurMin: 0.52,
    dashDurMax: 0.92,
    dashCdMin: 2.8,
    dashCdMax: 4.6,
    dashFuelBurn: 28,
    jumpVel: 14.5,
    flightThrust: 35.0,
    flightDurMin: 0.9,
    flightDurMax: 1.65,
    flightCdMin: 5.2,
    flightCdMax: 8.2,
    flightFuelBurn: 29,
    maxAlt: 14.5,
    weightFactor: 1.0,
    exhaustColor: 0xff8c3a,
  },
  bruiser: {
    maxFuel: 118,
    fuelRegen: 25,
    dashSpeedMult: 2.04,
    dashDurMin: 0.68,
    dashDurMax: 1.25,
    dashCdMin: 1.45,
    dashCdMax: 2.65,
    dashFuelBurn: 24,
    jumpVel: 15.8,
    flightThrust: 36.8,
    flightDurMin: 1.1,
    flightDurMax: 2.0,
    flightCdMin: 3.4,
    flightCdMax: 5.6,
    flightFuelBurn: 25,
    maxAlt: 16.5,
    weightFactor: 1.1,
    exhaustColor: 0xff6a28,
  },
  sniper: {
    maxFuel: 122,
    fuelRegen: 24,
    dashSpeedMult: 2.02,
    dashDurMin: 0.58,
    dashDurMax: 1.08,
    dashCdMin: 1.95,
    dashCdMax: 3.25,
    dashFuelBurn: 24,
    jumpVel: 18.0,
    flightThrust: 40.5,
    flightDurMin: 1.85,
    flightDurMax: 3.2,
    flightCdMin: 3.2,
    flightCdMax: 5.2,
    flightFuelBurn: 20,
    maxAlt: 26.0,
    weightFactor: 0.88,
    exhaustColor: 0xffe066,
  },
  artillery: {
    maxFuel: 108,
    fuelRegen: 21,
    dashSpeedMult: 1.82,
    dashDurMin: 0.5,
    dashDurMax: 0.9,
    dashCdMin: 2.4,
    dashCdMax: 4.0,
    dashFuelBurn: 26,
    jumpVel: 16.2,
    flightThrust: 37.5,
    flightDurMin: 1.65,
    flightDurMax: 2.8,
    flightCdMin: 3.8,
    flightCdMax: 6.2,
    flightFuelBurn: 23,
    maxAlt: 22.0,
    weightFactor: 1.15,
    exhaustColor: 0xffa640,
  },
  heavy: {
    maxFuel: 100,
    fuelRegen: 19,
    dashSpeedMult: 1.9,
    dashDurMin: 0.48,
    dashDurMax: 0.88,
    dashCdMin: 2.8,
    dashCdMax: 4.6,
    dashFuelBurn: 30,
    jumpVel: 13.8,
    flightThrust: 34.5,
    flightDurMin: 0.95,
    flightDurMax: 1.7,
    flightCdMin: 4.8,
    flightCdMax: 7.4,
    flightFuelBurn: 30,
    maxAlt: 14.0,
    weightFactor: 1.32,
    exhaustColor: 0xff5a22,
  },
  tank: {
    maxFuel: 0,
    fuelRegen: 0,
    dashSpeedMult: 1.0,
    dashDurMin: 0,
    dashDurMax: 0,
    dashCdMin: 99,
    dashCdMax: 99,
    dashFuelBurn: 0,
    jumpVel: 0,
    flightThrust: 0,
    flightDurMin: 0,
    flightDurMax: 0,
    flightCdMin: 99,
    flightCdMax: 99,
    flightFuelBurn: 0,
    maxAlt: 0,
    weightFactor: 1.25,
    exhaustColor: 0xd98636,
  },
};

const ENEMY_PILOT_CALLSIGNS: Record<PilotGender, readonly string[]> = {
  male: [
    'ハウンド隊員',
    'アイアン-02',
    'クロウ-04',
    'ボルト-05',
    'グレイ-07',
    'ダガー-03',
    'ジャッカル-06',
    'ルーク-08',
  ],
  female: [
    'ヴァルキリー-02',
    'スカーレット-04',
    'リンクス-03',
    'ケストレル-05',
    'シエラ-06',
    'ノヴァ-07',
    'ファルコン-08',
    'アリア-09',
  ],
};

interface EnemyUnit {
  id: number;
  role: EnemyRole;
  tier: EnemyTier;
  pilotGender: PilotGender;
  pilotCallsign: string;
  pilotProfile: PilotProfile;
  pilotBonuses: PilotCombatBonuses;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  moveYaw: number;
  grounded: boolean;
  dashing: boolean;
  flying: boolean;
  fuel: number;
  maxFuel: number;
  fuelRegen: number;
  dashSpeedMult: number;
  dashCdMult: number;
  flightCdMult: number;
  flightDurMult: number;
  maxAlt: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirZ: number;
  flightTimer: number;
  flightCooldown: number;
  flightTargetAlt: number;
  fxTimer: number;
  recentDamage: number;
  hp: number;
  maxHp: number;
  defense: DefenseProfile;
  alive: boolean;
  patrolA: { x: number; z: number };
  patrolB: { x: number; z: number };
  toB: boolean;
  alerted: boolean;
  lastKnownX: number;
  lastKnownZ: number;
  hasLastKnown: boolean;
  investigateTimer: number;
  aiState: 'scavenge' | 'looting' | 'patrol' | 'advance' | 'flank' | 'cover' | 'investigate' | 'extracting';
  aiStateTimer: number;
  aiStateHoldTimer: number;
  losLostTimer: number;
  flankDir: number;
  burstLeft: number;
  fireCooldown: number;
  fireRateMult: number;
  damageMult: number;
  spreadMult: number;
  leadFactor: number;
  reactionDelay: number;
  evadeReactTimer: number;
  aggression: number;
  comboStyle: AceComboStyle;
  comboCooldown: number;
  meleeCharging: boolean;
  meleeChargeTimer: number;
  meleeCooldown: number;
  meleeBladeColor?: number;
  exhaustColor: number;
  speed: number;
  detectRange: number;
  targetLootId: string | null;
  lootTimer: number;
  carriedLootValue: number;
  carriedIntel: number;
  carriedParts: string[];
  extractGoal: ExtractionZone | null;
  extractProgress: number;
  extractAnnounced: boolean;
  lootThreshold: number;
  extracted: boolean;
  rig: WalkerRig;
  hpBarMesh: THREE.Mesh;
  lootIndicatorMesh: THREE.Mesh;
  variantId?: EnemyVariantId;
  customLabel?: string;
  isAce?: boolean;
  spotAnnounced?: boolean;
  suppressVariantDialogue?: boolean;
  empStunTimer: number;
  lastAiLogTime?: number;
  suppressedAiLogCount?: number;
  empSlowTimer: number;
  /** Arena-only player-parity state (part stats, heat, reload, limb armor, tactical persona) */
  arenaParity?: ArenaParityState;
}

interface EnemyPilot {
  id: number;
  gender: PilotGender;
  callsign: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  alive: boolean;
  invulnTimer: number;
  ejectTimer: number;
  ejectDuration: number;
  ejectStartX: number;
  ejectStartZ: number;
  ejectTargetX: number;
  ejectTargetZ: number;
  fireCooldown: number;
  mineCooldown: number;
  minesLeft: number;
  strafeSign: number;
  panicTimer: number;
  screamed: boolean;
  taunted: boolean;
  rig: WalkerRig;
  markerMesh: THREE.Mesh;
}

interface AntiWalkerMine {
  x: number;
  z: number;
  fromEnemy: boolean;
  armedTimer: number;
  mesh: THREE.Group;
  ledMesh: THREE.Mesh;
}

interface ActiveDrone {
  x: number;
  y: number;
  z: number;
  angle: number;
  life: number;
  fireCooldown: number;
  fireInterval: number;
  damage: number;
  healPerSec: number;
  mesh: THREE.Group;
}

interface Projectile {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fromEnemy: boolean;
  damage: number;
  damageType: DamageType;
  visualKind: ProjectileVisualKind;
  gravity: number;
  drag: number;
  accel: number;
  splashRadius: number;
  homing: boolean;
  pierceFrontArmor: boolean;
  life: number;
  age: number;
  trailTimer: number;
  weavePhase: number;
  color: number;
  baseScale: number;
  attacker?: string;
  weapon?: string;
  spinSpeed?: number;
  knockback?: number;
  mesh: THREE.Object3D;
}

interface TransientVfx {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  expandRate: number;
  fadeMat?: THREE.Material;
  disposeGeo?: boolean;
}

interface SmokeCloud {
  x: number;
  y: number;
  z: number;
  radius: number;
  verticalRadius: number;
  currentRadius: number;
  currentVerticalRadius: number;
  life: number;
  maxLife: number;
  mesh: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  outerMat: THREE.MeshStandardMaterial;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

interface PhysicsDebris {
  mesh: THREE.Object3D;
  body: RAPIER.RigidBody | null;
  // Fallback kinematic state if Rapier is unavailable
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  age: number;
  smokeTimer: number;
}

interface PursuitZoneState {
  x: number;
  z: number;
  radius: number;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  light: THREE.PointLight;
}

interface DestructibleTarget {
  id: string;
  label: string;
  kind: 'relay' | 'radar' | 'reactor' | 'battery';
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  bounty: number;
  alive: boolean;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  spinMesh?: THREE.Object3D;
  hpBarMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
}

interface DefenseTargetState {
  label: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  alive: boolean;
  group: THREE.Group;
  hpBarMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  timeLeft: number;
  totalDuration: number;
  waveIndex: number;
  totalWaves: number;
  config: DefenseMissionConfig;
  spawnedWaves: Set<number>;
  underAttackWarnCd: number;
}

export class MercenaryGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private timer = new THREE.Timer();

  private currentMapId: MapId = 'rustbelt';
  private world!: WorldData;
  private models: LoadedModels | null = null;
  public audio = new AudioEngine();
  public voice = new VoiceEngine(this.audio);
  private hud = new HudRenderer();

  // Rapier3D physics world for flying destroyed walker debris
  private rapierWorld: RAPIER.World | null = null;
  private rapierReady = false;
  private debrisList: PhysicsDebris[] = [];

  private screen: ScreenMode = 'title';
  private paused = false;
  private ready = false;
  private titleOrbitAngle = 0;
  private cutsceneShotIndex = 0;
  private cutsceneShotTimer = 0;
  private cutsceneCamPos = new THREE.Vector3();
  private cutsceneCamLook = new THREE.Vector3();
  private cutsceneCamInit = false;

  // Player Loadout & Computed Stats
  private equipped: EquippedLoadout = { ...DEFAULT_EQUIPPED };
  private pilotProfile: PilotProfile = createDefaultPilotProfile();
  private stats: ComputedWalkerStats = computeWalkerStats(DEFAULT_EQUIPPED, this.pilotProfile);
  private wingmanPreset: WingmanPreset = getWingmanPreset('iron_mole');
  private wingmanPilotProfile: PilotProfile = buildWingmanPilotProfile(this.pilotProfile, this.wingmanPreset.id);
  private wingmanStats: ComputedWalkerStats = computeWalkerStats(this.wingmanPreset.loadout, this.wingmanPilotProfile);

  // Squad state
  private lead!: WalkerUnit;
  private wingman!: WalkerUnit;
  private pilot!: PilotUnit;
  private spareWalkerRig: WalkerRig | null = null;
  private spareWalkerAvailable = true;
  private spareWalkerCount = 1;
  private dismountedWalkerId: 'lead' | 'wingman' | null = null;
  private allyWarnTier: Record<'lead' | 'wingman', number> = { lead: 0, wingman: 0 };
  private allyRadioCooldown: Record<'lead' | 'wingman', number> = { lead: 0, wingman: 0 };
  private wingmanHitFlashTimer = 0;
  private activeUnit: 'lead' | 'wingman' | 'pilot' = 'lead';
  private wingmanOrder: WingmanOrder = 'cover';
  private wingmanWaypoint: { x: number; z: number } | null = null;
  private waypointMesh: THREE.Group | null = null;

  // Extensible Battle Mode Plugin layer (null = Story/Chronicle mode)
  private activePlugin: BattleModePlugin | null = null;
  private allyUnits: AllySquadUnit[] = [];
  private allyAdvanceGoal: { x: number; z: number } = { x: 0, z: 0 };
  private boundaryWithdrawTimer = 0;
  private pendingAutoResolved = false;

  private enemies: EnemyUnit[] = [];
  private enemyPilots: EnemyPilot[] = [];
  private enemyPilotsSpawned = 0;
  private enemyGenderBag: PilotGender[] = [];
  private mines: AntiWalkerMine[] = [];
  private activeDrone: ActiveDrone | null = null;
  private enemyDrones: Array<{
    ownerId: number;
    x: number;
    y: number;
    z: number;
    angle: number;
    life: number;
    fireCooldown: number;
    fireInterval: number;
    damage: number;
    healPerSec: number;
    mesh: THREE.Group;
  }> = [];
  private projectiles: Projectile[] = [];
  private vfxList: TransientVfx[] = [];
  private smokes: SmokeCloud[] = [];
  private particles: Particle[] = [];
  private nextEntityId = 1;
  private flightFxTimer = 0;
  private dashFxTimer = 0;

  // Mission stats & Alert/Pursuit system
  private credits = 1200;
  private lootValue = 0;
  private missionSalvage: string[] = [];
  private intelCount = 0;
  private kills = 0;
  private eliteKills = 0;
  private aceKills = 0;
  private targetsDestroyed = 0;
  private rivalsExtractedCount = 0;
  private elapsedSec = 0;
  private alertLevel = 10; // 0..100
  private debugFpsAccumTime = 0;
  private debugFpsFrames = 0;
  private debugDiagAccumTime = 0;
  private debugDiagFrames = 0;
  private debugMissionTotalTime = 0;
  private debugMissionTotalFrames = 0;
  private debugSummaryNextSec = 30;
  private debugDamageDealtPlayer = 0;
  private debugDamageDealtAlly = 0;
  private debugDamageTakenPlayer = 0;
  private debugDamageTakenAlly = 0;
  private pursuitZone: PursuitZoneState | null = null;
  private pursuitTriggered = false;
  private storyIntelTriggered = false;
  private storyLowArmorTriggered = false;
  private storyEjectTriggered = false;
  private storyExtractTriggered = false;
  private radioChatter = new RadioChatterManager();
  private killStreakCount = 0;
  private killStreakWindowTimer = 0;
  private outnumberedCheckTimer = 0;
  private prepChatterPending: 'prep_success' | 'prep_fail' | null = null;
  private prepChatterDelayTimer = 0;
  private aceEngageTriggeredIds = new Set<number>();
  private overheatWarned = false;
  private radarRangeBonus = 0;
  private enemyAccuracyMult = 1.0;
  private enemyAlertMult = 1.0;
  private prepLootValueMult = 1.0;
  private prepEnemyDropBonusChance = 0.0;
  private prepEnemyHpMult = 1.0;
  private prepAceHpMult = 1.0;
  private prepAceAggroBoost = false;
  private prepBountyMult = 1.0;
  private prepPursuitThreshold = 70;
  private prepPursuitExtraUnits = 0;

  // Mission Objective, Destructible Targets, Defense & Victory state
  private destructibleTargets: DestructibleTarget[] = [];
  private defenseTarget: DefenseTargetState | null = null;
  private missionPhase: 1 | 2 = 1;
  private missionClearTimer = 0;
  private readonly missionClearDuration = 2.4;
  private missionClearedAwaitingProceed = false;
  private missionClearHoldProgress = 0;
  private readonly missionClearHoldDuration = 1.35;
  private readonly missionClearDrainRate = 1.85;
  private missionClearPointerHeld = false;
  private missionClearHoldWasActive = false;
  private missionClearHoldTickAccum = 0;
  private phaseBannerTimer = 0;
  private phaseBannerText = '';
  private phaseBannerKind: 'clear' | 'phase' | 'defense' | null = null;
  private activeExtraction: ExtractionZone | null = null;
  private extractionTimer = 0;
  private sirenCooldown = 0;
  private toxicTickTimer = 0;
  private aceDefeated = false;
  private objectiveCompleteAnnounced = false;
  private extractBlockedWarnCooldown = 0;
  private extractBlockedLabel: string | null = null;

  // Camera & Input (over-the-shoulder clear-sightline framing + dynamic impact shake)
  private camYaw = 0;
  private camPitch = 0.04;
  private camShake = 0;
  private camTrauma = 0;
  private camShakeTime = 0;
  private camKickPitch = 0;
  private camKickYaw = 0;
  private camKickRoll = 0;
  private camHitTilt = 0;
  private camFovKick = 0;
  private camLagOffset = new THREE.Vector3();
  private hitStopTimer = 0;
  private hitSlowMoTimer = 0;
  private smoothCamFov = 68;
  private smoothCamDist = 8.85;
  private smoothCamWalkBob = 0;
  private smoothCamLookAt = new THREE.Vector3();
  private hasCamLookInit = false;
  private pointerLocked = false;
  private mouseSensitivity = 1.0;
  private keys = new Set<string>();
  private normalDashMode = true; // Alt toggles between Normal Dash (true) and Walk (false)
  private lastMoveTapDir: 'fwd' | 'back' | 'left' | 'right' | null = null;
  private lastMoveTapTime = 0;
  private shotDashFxTimer = 0;
  private readonly shotDashDuration = 0.21;
  private readonly shotDashCooldownSec = 0.72;
  private readonly doubleTapWindowMs = 260;
  private firingR = false;
  private firingL = false;
  private gamepad = new GamepadManager();
  private gpState: GamepadFrameState | null = null;
  private helpController: { toggle: () => void; close: () => void; isOpen: () => boolean } | null = null;
  private ejectHoldTimer = 0;
  private eConsumedByInteract = false;
  private hitMarkerTimer = 0;
  private hitMarkerKill = false;
  private damageFlashEl = document.getElementById('damage-flash')!;
  private visorChromaEl = document.getElementById('visor-chroma');
  private armorWarnEl = document.getElementById('armor-impact-banner');
  private hitDirArcEl = document.getElementById('hit-dir-arc')!;
  private crtBlackoutEl = document.getElementById('crt-blackout')!;
  private hudRootEl = document.getElementById('hud')!;
  private crtStaticEl = document.getElementById('crt-static')!;
  private damageFlashTimer = 0;
  private damageFlashMax = 0.45;
  private damageFlashIsPilot = false;
  private damageFlashHeavy = false;
  private visorChromaTimer = 0;
  private armorWarnTimer = 0;
  private hitDirTimer = 0;
  private hitDirMax = 0.65;
  private hitDirAngle = 0;
  private hitDirHeavy = false;
  private hitDirIsPilot = false;
  private crtGlitchTimer = 0;
  private crtGlitchHeavy = false;
  private partHitFlash: ArmorParts = { head: 0, arms: 0, torso: 0, legs: 0 };
  private dmgSmokeTimer = 0;
  private defeatSeqTimer = 0;
  private defeatSeqReason = '';

  // Shared geometries for weapon-differentiated projectiles & VFX
  private projGeo = new THREE.SphereGeometry(0.18, 6, 6);
  private projTracerGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6);
  private projSmgGeo = new THREE.BoxGeometry(0.09, 1.6, 0.09);
  private projPelletGeo = new THREE.OctahedronGeometry(0.15, 0);
  private projSniperGeo = new THREE.CylinderGeometry(0.055, 0.095, 4.4, 6);
  private projLaserGeo = new THREE.CylinderGeometry(0.085, 0.085, 5.6, 8);
  private projPulseGeo = new THREE.CylinderGeometry(0.065, 0.065, 3.2, 6);
  private projPlasmaGeo = new THREE.SphereGeometry(0.32, 10, 10);
  private projFlameGeo = new THREE.DodecahedronGeometry(0.38, 0);
  private projGrenadeGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.42, 8);
  private projSlugGeo = new THREE.CylinderGeometry(0.075, 0.125, 3.6, 6);
  private projRocketGeo = new THREE.CylinderGeometry(0.15, 0.21, 1.55, 8);
  private projMissileGeo = new THREE.CylinderGeometry(0.11, 0.15, 1.25, 8);
  private projRailGeo = new THREE.CylinderGeometry(0.11, 0.11, 6.6, 8);
  private shockwaveGeo = new THREE.SphereGeometry(1, 14, 10);
  private railRingGeo = new THREE.TorusGeometry(0.65, 0.07, 6, 16);
  private sparkGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  private pilotMarkerGeo = new THREE.OctahedronGeometry(0.32, 0);
  private projMats = new Map<number, THREE.MeshBasicMaterial>();
  private tmpUp = new THREE.Vector3(0, 1, 0);
  private tmpDir = new THREE.Vector3();
  private tmpProjVec = new THREE.Vector3();

  private onMissionEndCallback: (res: MissionResult) => void;
  private resizeHandler: () => void;

  constructor(canvas: HTMLCanvasElement, onMissionEnd: (res: MissionResult) => void) {
    this.canvas = canvas;
    this.onMissionEndCallback = onMissionEnd;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x4b453a);
    this.scene.fog = new THREE.FogExp2(0x4b453a, 0.0022);
    this.scene.environment = createWalkerEnvMap(this.renderer);
    this.scene.environmentIntensity = 0.56;

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.25, 1150);

    this.hemiLight = new THREE.HemisphereLight(0xd8ceb8, 0x4a4236, 1.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe6c2, 3.2);
    this.sunLight.position.set(35, 52, 28);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 210;
    const d = 64;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool/neutral counter-rim directional light so backlit walkers & beveled armor edges always pop
    const rimLight = new THREE.DirectionalLight(0x9ed4ff, 1.15);
    rimLight.position.set(-42, 30, -36);
    this.scene.add(rimLight);

    this.world = buildMapWorld(this.scene, this.currentMapId, 'story');
    this.applyMapAtmosphere(this.currentMapId);

    this.resizeHandler = () => this.handleResize();
    window.addEventListener('resize', this.resizeHandler);
    this.handleResize();

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      updateDebugDiagnostics({ webglLost: true });
      debugLog('ERROR', 'WebGLコンテキスト喪失（メイン3Dレンダラー）', this.screen === 'playing' ? this.elapsedSec : null);
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      updateDebugDiagnostics({ webglLost: false });
      debugLog('SYSTEM', 'WebGLコンテキスト復旧（メイン3Dレンダラー）', this.screen === 'playing' ? this.elapsedSec : null);
    });

    this.bindInput();
  }

  private applyMapAtmosphere(mapId: MapId): void {
    const sc = getMapScenario(mapId);
    this.scene.background = new THREE.Color(sc.skyColor);
    this.scene.fog = new THREE.FogExp2(sc.skyColor, sc.fogDensity);
    this.sunLight.color.setHex(sc.sunColor);
    this.sunLight.intensity = sc.sunIntensity;
    this.hemiLight.color.setHex(sc.hemiSky);
    this.hemiLight.groundColor.setHex(sc.hemiGround);
  }

  public setMap(mapId: MapId, mode?: BattleModeId): void {
    const targetMode: BattleModeId = mode ?? this.getActiveBattleMode();
    this.audio.preloadStageTrack(mapId);
    if (this.currentMapId === mapId && this.world?.mapId === mapId && this.world?.mode === targetMode) return;
    this.currentMapId = mapId;
    if (this.world?.worldGroup) {
      this.scene.remove(this.world.worldGroup);
    }
    this.spareWalkerRig = null;
    this.world = buildMapWorld(this.scene, mapId, targetMode);
    this.applyMapAtmosphere(mapId);
    if (this.ready) {
      this.rebuildPhysicsWorld();
      this.spawnWorldProps();
    }
    if (this.screen === 'playing') {
      this.audio.setMusicContext({
        screen: this.screen,
        mapId: this.currentMapId,
        onFoot: this.activeUnit === 'pilot',
        alertLevel: this.alertLevel,
        pursuitActive: Boolean(this.pursuitZone),
        inCombat: false,
        damaged: false,
        aceEngaged: false,
      });
    }
  }

  private getProjMat(color: number): THREE.MeshBasicMaterial {
    let m = this.projMats.get(color);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color });
      this.projMats.set(color, m);
    }
    return m;
  }

  public async init(): Promise<void> {
    const initStartMs = performance.now();
    const [, loaded] = await Promise.all([
      RAPIER.init()
        .then(() => {
          this.rapierReady = true;
          debugLog('SYSTEM', 'Rapier3D物理エンジン初期化完了');
        })
        .catch((err) => {
          this.rapierReady = false;
          debugLog('WARN', `Rapier3D物理エンジン初期化失敗（簡易物理フォールバック）: ${err instanceof Error ? err.message : String(err)}`);
        }),
      loadAllModels(this.world.rustedMetalTex),
    ]);
    this.models = loaded;
    this.rebuildPhysicsWorld();
    this.spawnWorldProps();
    this.setupSquadEntities();
    this.ready = true;
    debugLog('SYSTEM', `ゲームエンジン起動完了 (${Math.round(performance.now() - initStartMs)}ms)`);
    this.startLoop();
  }

  private rebuildPhysicsWorld(): void {
    this.clearDebris();
    if (this.rapierWorld) {
      this.rapierWorld.free();
      this.rapierWorld = null;
    }
    if (!this.rapierReady) return;
    const pw = new RAPIER.World({ x: 0, y: -22.0, z: 0 });
    // Static ground slab matching 720m+ expanded battlefield
    const groundDesc = RAPIER.ColliderDesc.cuboid(920, 0.5, 920).setTranslation(0, -0.5, 0).setRestitution(0.35).setFriction(0.75);
    pw.createCollider(groundDesc);
    // Sync static world building colliders so flying mech debris bounces off walls & rooftops
    for (const c of this.world.colliders) {
      const hx = Math.max(0.25, (c.maxX - c.minX) * 0.5);
      const hy = Math.max(0.25, c.height * 0.5);
      const hz = Math.max(0.25, (c.maxZ - c.minZ) * 0.5);
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      pw.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, hy, cz).setRestitution(0.32).setFriction(0.65)
      );
    }
    this.rapierWorld = pw;
  }

  private clearDebris(): void {
    for (const d of this.debrisList) {
      this.scene.remove(d.mesh);
      if (d.body && this.rapierWorld) {
        try {
          this.rapierWorld.removeRigidBody(d.body);
        } catch {
          // ignore already freed
        }
      }
    }
    this.debrisList = [];
  }

  public setCredits(credits: number): void {
    this.credits = credits;
  }

  private survivalSkillOverride: ActiveSkillId | null = null;
  private survivalSkillLevel = 0;
  private bossCutinTimer = 0;
  private arenaIntroActive = false;
  private arenaIntroAngle = 0;
  private arenaIntroElapsed = 0;
  private arenaIntroVoiceDone = false;
  private arenaIntroAutoDismissTimer = 0;
  private arenaIntroPayload: BossCutinPayload | null = null;

  private applySurvivalSkillOverride(): void {
    if (this.survivalSkillOverride && ACTIVE_SKILLS[this.survivalSkillOverride]) {
      const sk = ACTIVE_SKILLS[this.survivalSkillOverride];
      this.stats.activeSkill = sk;
      this.stats.activeSkillSource = 'サバイバル特殊スキル';
      const bonuses = computePilotBonuses(this.pilotProfile);
      this.stats.effectiveSkillCooldown = Number(
        (sk.cooldown * bonuses.skillCooldownMult).toFixed(2)
      );
    }
    if (this.survivalSkillLevel > 0) {
      const cdMult = Math.max(0.3, 1 - this.survivalSkillLevel * 0.14);
      this.stats.effectiveSkillCooldown = Number(
        (this.stats.effectiveSkillCooldown * cdMult).toFixed(2)
      );
      this.stats.damageMult = Number(
        (this.stats.damageMult * (1 + this.survivalSkillLevel * 0.08)).toFixed(3)
      );
    }
  }

  public setSurvivalSkillOverride(skillId: ActiveSkillId | null, skillLevel: number): void {
    this.survivalSkillOverride = skillId;
    this.survivalSkillLevel = Math.max(0, Math.min(5, Math.floor(skillLevel)));
    this.stats = computeWalkerStats(this.equipped, this.pilotProfile);
    this.applySurvivalSkillOverride();
  }

  public hideBossCutin(): void {
    this.bossCutinTimer = 0;
    const overlay = document.getElementById('boss-cutin-overlay');
    if (overlay) {
      overlay.classList.remove('active');
      overlay.classList.add('hidden');
    }
  }

  public hideArenaIntro(): void {
    const wasActive = this.arenaIntroActive;
    this.arenaIntroActive = false;
    this.arenaIntroVoiceDone = false;
    this.arenaIntroAutoDismissTimer = 0;
    this.arenaIntroPayload = null;
    if (wasActive) {
      this.voice.stop();
    }
    const overlay = document.getElementById('arena-intro-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
    }
    if (this.screen === 'playing') {
      this.hudRootEl.classList.remove('hidden');
    }
  }

  public startArenaIntro(payload: BossCutinPayload): void {
    this.hideBossCutin();
    this.arenaIntroActive = true;
    this.arenaIntroAngle = 0.45;
    this.arenaIntroElapsed = 0;
    this.arenaIntroVoiceDone = false;
    this.arenaIntroAutoDismissTimer = 0;
    this.arenaIntroPayload = payload;
    this.keys.clear();
    this.firingR = false;
    this.firingL = false;

    const overlay = document.getElementById('arena-intro-overlay');
    if (overlay) {
      overlay.style.setProperty('--intro-accent', payload.accentColor || '#ff9a3c');
      const elPortrait = document.getElementById('arena-intro-portrait');
      const elCode = document.getElementById('arena-intro-code');
      const elName = document.getElementById('arena-intro-name');
      const elCallsign = document.getElementById('arena-intro-callsign');
      const elMech = document.getElementById('arena-intro-mech');
      const elQuote = document.getElementById('arena-intro-quote');
      if (elPortrait) elPortrait.innerHTML = getPortraitSvg(payload.portraitId);
      if (elCode) elCode.textContent = payload.code;
      if (elName) elName.textContent = payload.callsign;
      if (elCallsign) elCallsign.textContent = `【${payload.title}】`;
      if (elMech) elMech.textContent = `搭乗機: ${payload.mechName}（${payload.mechClass}）`;
      if (elQuote) elQuote.textContent = payload.entryLine;
      overlay.classList.remove('hidden');
    }
    this.hudRootEl.classList.add('hidden');

    this.audio.playAlarm(520);
    this.radioChatter.notifyExternalRadio('high', 6.5);
    this.voice.speak(payload.portraitId as PortraitId, payload.entryLine, {
      voiceId: payload.entryVoiceId,
      priority: 'cutscene',
      radioSfx: true,
      onEnd: () => {
        if (!this.arenaIntroActive || this.arenaIntroPayload !== payload) return;
        this.arenaIntroVoiceDone = true;
        this.arenaIntroAutoDismissTimer = 0.35;
      },
    });
  }

  public dismissArenaIntro(): void {
    if (!this.arenaIntroActive) return;
    const payload = this.arenaIntroPayload;
    this.voice.stop();
    this.hideArenaIntro();
    for (const e of this.enemies) {
      if (e.alive) e.hpBarMesh.visible = true;
    }
    this.camYaw = 0;
    this.camPitch = 0.04;
    this.keys.clear();
    this.firingR = false;
    this.firingL = false;
    this.audio.playUiClick();
    this.audio.playExtractionSiren();
    if (payload) {
      this.phaseBannerText = `DUEL START // ${payload.callsign}【${payload.title}】 戦闘開始！`;
      this.phaseBannerTimer = 3.2;
      this.phaseBannerKind = 'phase';
      this.hud.setRadioMessage(`${payload.callsign}「${payload.entryLine.replace(/^「|」$/g, '')}」`);
    }
  }

  public triggerBossCutin(payload: BossCutinPayload): void {
    this.audio.playExtractionSiren();
    this.audio.playAlarm(520);
    this.camShake = Math.max(this.camShake, 0.36);

    const overlay = document.getElementById('boss-cutin-overlay');
    if (overlay) {
      overlay.style.setProperty('--cutin-accent', payload.accentColor || '#ff4d3d');
      const elPortrait = document.getElementById('boss-cutin-portrait');
      const elKicker = document.getElementById('boss-cutin-kicker');
      const elTitle = document.getElementById('boss-cutin-title');
      const elName = document.getElementById('boss-cutin-name');
      const elMech = document.getElementById('boss-cutin-mech');
      const elQuote = document.getElementById('boss-cutin-quote');
      if (elPortrait) elPortrait.innerHTML = getPortraitSvg(payload.portraitId);
      if (elKicker) elKicker.textContent = `${payload.code} // 戦区終盤・強敵乱入`;
      if (elTitle) elTitle.textContent = payload.title;
      if (elName) elName.textContent = payload.callsign;
      if (elMech) elMech.textContent = `搭乗機: ${payload.mechName}（${payload.mechClass}）`;
      if (elQuote) elQuote.textContent = payload.entryLine;

      overlay.classList.remove('hidden');
      overlay.classList.remove('active');
      // Force reflow so CSS side-sliding keyframes replay cleanly on consecutive bosses
      void overlay.offsetWidth;
      overlay.classList.add('active');
      this.bossCutinTimer = 3.25;
    }

    const displayLine = `${payload.title} ${payload.callsign}${payload.entryLine}`;
    this.radioChatter.notifyExternalRadio('high', 6.5);
    this.hud.setRadioComm(payload.portraitId as PortraitId, displayLine, (sp) => {
      this.voice.speak(sp, payload.entryLine, { voiceId: payload.entryVoiceId, priority: 'radio' });
    });
  }

  public setLoadout(equipped: EquippedLoadout): void {
    this.equipped = { ...equipped };
    this.stats = computeWalkerStats(this.equipped, this.pilotProfile);
    this.applySurvivalSkillOverride();
    if (this.ready && this.lead) {
      applyWalkerVisualCustomization(this.lead.rig, this.stats);
    }
  }

  public setPilotProfile(profile: PilotProfile): void {
    this.pilotProfile = {
      ...profile,
      skills: { ...profile.skills },
    };
    this.stats = computeWalkerStats(this.equipped, this.pilotProfile);
    this.applySurvivalSkillOverride();
    this.wingmanPilotProfile = buildWingmanPilotProfile(this.pilotProfile, this.wingmanPreset.id);
    this.wingmanStats = computeWalkerStats(this.wingmanPreset.loadout, this.wingmanPilotProfile);
  }

  public setWingmanPreset(id: WingmanPresetId): void {
    this.wingmanPreset = getWingmanPreset(id);
    this.wingmanPilotProfile = buildWingmanPilotProfile(this.pilotProfile, this.wingmanPreset.id);
    this.wingmanStats = computeWalkerStats(this.wingmanPreset.loadout, this.wingmanPilotProfile);
    if (this.ready && this.models && this.wingman) {
      const oldX = this.wingman.x;
      const oldZ = this.wingman.z;
      this.scene.remove(this.wingman.rig.root);
      const tmpl = getModelForArchetype(this.models, this.wingmanPreset.archetype);
      const newRig = createRigFromTemplate(tmpl, this.world.rustedMetalTex, {
        armorTint: this.wingmanPreset.armorTint,
        accentTint: this.wingmanPreset.accentTint,
        visorColor: this.wingmanPreset.visorColor,
      });
      this.scene.add(newRig.root);
      this.wingman = this.makeWalkerUnit('wingman', this.wingmanPreset.name, oldX, oldZ, newRig);
      applyWalkerVisualCustomization(this.wingman.rig, this.wingmanStats);
    }
  }

  public setMouseSensitivity(mult: number): void {
    this.mouseSensitivity = Math.max(0.3, Math.min(3.0, mult));
  }

  public setHelpModalController(ctrl: { toggle: () => void; close: () => void; isOpen: () => boolean }): void {
    this.helpController = ctrl;
  }

  public isGamepadConnected(): boolean {
    return this.gamepad.isConnected();
  }

  public getGamepadName(): string {
    return this.gamepad.getGamepadName();
  }

  public getPreviewResources(): { playerWalkerTemplate: THREE.Group; rustedMetalTex: THREE.Texture | null } | null {
    if (!this.ready || !this.models) return null;
    return {
      playerWalkerTemplate: this.models.playerWalker,
      rustedMetalTex: this.world?.rustedMetalTex ?? null,
    };
  }

  public getCommanderResources(): { models: LoadedModels; rustedMetalTex: THREE.Texture | null } | null {
    if (!this.ready || !this.models) return null;
    return {
      models: this.models,
      rustedMetalTex: this.world?.rustedMetalTex ?? null,
    };
  }

  public setCutsceneCameraShot(shotIndex: number): void {
    this.cutsceneShotIndex = Math.max(0, shotIndex);
    this.cutsceneShotTimer = 0;
  }

  /**
   * Prepares the 3D stage for a dynamic pre-mission briefing movie:
   * loads the selected map and places both the player's customized walker
   * and Sara's wingman walker in hero staging formation at the drop zone.
   */
  public prepareBriefingStage(mapId: MapId): void {
    this.setMap(mapId);
    this.cutsceneCamInit = false;
    this.cutsceneShotTimer = 0;
    if (!this.ready || !this.lead || !this.wingman) return;

    const scenario = getMapScenario(mapId);
    this.lead.x = scenario.playerSpawn[0];
    this.lead.y = 0;
    this.lead.z = scenario.playerSpawn[1];
    this.lead.yaw = 0.14;
    this.lead.rig.root.visible = true;
    this.lead.rig.root.position.set(this.lead.x, 0, this.lead.z);
    this.lead.rig.root.rotation.y = this.lead.yaw;
    applyWalkerVisualCustomization(this.lead.rig, this.stats);

    this.wingman.x = scenario.wingmanSpawn[0];
    this.wingman.y = 0;
    this.wingman.z = scenario.wingmanSpawn[1];
    this.wingman.yaw = -0.18;
    this.wingman.rig.root.visible = true;
    this.wingman.rig.root.position.set(this.wingman.x, 0, this.wingman.z);
    this.wingman.rig.root.rotation.y = this.wingman.yaw;
    applyWalkerVisualCustomization(this.wingman.rig, this.wingmanStats);

    if (this.pilot) {
      this.pilot.active = false;
      this.pilot.rig.root.visible = false;
    }
  }

  private emitStoryRadio(speaker: PortraitId, displayText: string, spokenText?: string, voiceId?: string): void {
    if (this.getActiveBattleMode() !== 'story') return;
    this.radioChatter.notifyExternalRadio('high', 5.8);
    this.hud.setRadioComm(speaker, displayText, (sp) => {
      this.voice.speak(sp, spokenText ?? displayText, { voiceId, priority: 'radio' });
    });
  }

  private isWingmanDisabled(): boolean {
    return Boolean(this.activePlugin?.disableWingman);
  }

  private tryEmitCombatRadio(
    category: RadioChatterCategory,
    opts: PickChatterOptions = {},
    displaySuffix?: string
  ): boolean {
    if (this.isWingmanDisabled() && category.startsWith('wing_')) {
      return false;
    }
    const excludeSpeakers = opts.excludeSpeakers ? [...opts.excludeSpeakers] : [];
    // If wingman is disabled or Sara's walker is destroyed and player isn't piloting her, avoid Sara chatter
    if (
      (this.isWingmanDisabled() ||
        (!category.startsWith('wing_') && !this.wingman.alive && this.activeUnit !== 'wingman')) &&
      !excludeSpeakers.includes('sara')
    ) {
      excludeSpeakers.push('sara');
    }
    const line = this.radioChatter.pick(
      category,
      { ...opts, excludeSpeakers },
      this.voice.isSpeaking()
    );
    if (!line) return false;
    if (line.alertLevel) {
      this.hud.flashRadioAlert(line.alertLevel);
    }
    const displayText = displaySuffix ? `${line.text} ${displaySuffix}` : line.text;
    this.hud.setRadioComm(line.speaker, displayText, (sp) => {
      this.voice.speak(sp, line.text, { voiceId: line.voiceId, priority: 'radio' });
    });
    return true;
  }

  public setScreen(mode: ScreenMode): void {
    this.screen = mode;
    if (mode !== 'playing') {
      this.hideArenaIntro();
      this.firingR = false;
      this.firingL = false;
      this.keys.clear();
      this.audio.setThrusterActive(false);
      this.audio.resetCombatAudioState();
      this.hud.clearWorldMarkers();
      this.hud.resetSensorInterference();
      this.crtGlitchTimer = 0;
      this.crtGlitchHeavy = false;
      this.visorChromaTimer = 0;
      this.damageFlashTimer = 0;
      this.damageFlashEl.style.opacity = '0';
      this.damageFlashEl.classList.remove('heavy-hit', 'pilot-hit');
      if (this.visorChromaEl) {
        this.visorChromaEl.style.opacity = '0';
        this.visorChromaEl.style.transform = '';
        this.visorChromaEl.classList.remove('pilot-hit');
      }
      this.hudRootEl.classList.remove('crt-glitch', 'crt-glitch-heavy');
      this.hudRootEl.style.transform = '';
      const chTag = document.getElementById('crosshair-tag');
      if (chTag) chTag.classList.remove('active', 'melee', 'warn');
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
    }
    if (mode === 'title' || mode === 'prep') {
      this.voice.stop();
    }
    const ch = document.getElementById('crosshair');
    if (ch) ch.classList.toggle('hidden', mode !== 'playing');
    const ra = document.getElementById('reticle-arcs-canvas');
    if (ra) ra.classList.toggle('hidden', mode !== 'playing');
    this.audio.setMusicContext({
      screen: mode,
      mapId: this.currentMapId,
      onFoot: this.activeUnit === 'pilot',
      alertLevel: this.alertLevel,
      pursuitActive: Boolean(this.pursuitZone),
      inCombat: false,
      damaged: false,
      aceEngaged: false,
    });
  }

  public pause(): void {
    this.paused = true;
    this.audio.setThrusterActive(false);
    this.audio.resetCombatAudioState();
  }

  public resume(): void {
    this.paused = false;
  }

  private handleResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private createLootNodeVisual(node: WorldData['lootNodes'][number], parent: THREE.Object3D): void {
    if (!this.models) return;
    const ny = node.y ?? 0;
    const group = new THREE.Group();
    group.position.set(node.x, ny, node.z);

    const beaconColor =
      node.kind === 'intel'
        ? 0x62e8ff
        : node.kind === 'armory'
        ? 0xffd24c
        : node.kind === 'fuel_pod'
        ? 0x4af0c8
        : node.kind === 'supply'
        ? 0x8fd47a
        : node.kind === 'enemy_drop'
        ? 0xff66cc
        : 0xf0a848;

    // Base crate scaled for crisp mech-scale readability
    const crate = this.models.crate.clone(true);
    crate.scale.setScalar(node.kind === 'armory' ? 1.55 : node.kind === 'enemy_drop' ? 1.45 : 1.35);
    crate.rotation.y = (node.x * 0.37 + node.z * 0.19) % Math.PI;
    group.add(crate);

    // Distinct 3D silhouette props per loot spot type
    if (node.kind === 'intel') {
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.2, 2.8, 8),
        new THREE.MeshStandardMaterial({ color: 0x2e3b42, metalness: 0.8, roughness: 0.35 })
      );
      mast.position.set(0, 1.4, 0);
      const holoRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.06, 6, 18),
        new THREE.MeshBasicMaterial({ color: beaconColor })
      );
      holoRing.rotation.x = Math.PI / 2;
      holoRing.position.set(0, 2.2, 0);
      group.add(mast, holoRing);
    } else if (node.kind === 'armory') {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 1.45, 1.55),
        new THREE.MeshStandardMaterial({ color: 0x3b352a, metalness: 0.72, roughness: 0.42 })
      );
      frame.position.set(0, 0.75, 0);
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(2.38, 0.18, 1.62),
        new THREE.MeshBasicMaterial({ color: beaconColor })
      );
      stripe.position.set(0, 1.25, 0);
      group.add(frame, stripe);
    } else if (node.kind === 'fuel_pod') {
      const tankMat = new THREE.MeshStandardMaterial({ color: 0x2c4b44, metalness: 0.65, roughness: 0.38 });
      const glowMat = new THREE.MeshBasicMaterial({ color: beaconColor });
      for (const side of [-0.65, 0.65]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.1, 10), tankMat);
        cyl.position.set(side, 1.05, 0);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.22, 10), glowMat);
        band.position.set(side, 1.45, 0);
        group.add(cyl, band);
      }
    }

    // Ground locator ring + subtle translucent light pillar so supply spots read cleanly at distance
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 2.15, 24),
      new THREE.MeshBasicMaterial({ color: beaconColor, side: THREE.DoubleSide, transparent: true, opacity: 0.68 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    const beamHeight = node.kind === 'enemy_drop' ? 14 : node.kind === 'intel' || node.kind === 'armory' ? 10 : 7.0;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.35, beamHeight, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: beaconColor,
        transparent: true,
        opacity: node.kind === 'enemy_drop' ? 0.36 : 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = beamHeight * 0.5;
    group.add(beam);

    parent.add(group);
    node.mesh = group;

    const bGeo = new THREE.OctahedronGeometry(node.kind === 'enemy_drop' ? 0.55 : 0.42, 0);
    const bMat = new THREE.MeshBasicMaterial({ color: beaconColor });
    const beacon = new THREE.Mesh(bGeo, bMat);
    beacon.position.set(node.x, ny + 2.55, node.z);
    parent.add(beacon);
    node.beacon = beacon;
  }

  private spawnWorldProps(): void {
    if (!this.models) return;
    const wg = this.world.worldGroup;

    for (const w of this.world.wreckPositions) {
      const clone = this.models.wreck.clone(true);
      clone.position.set(w.x, 0, w.z);
      clone.rotation.y = w.rotY;
      wg.add(clone);
    }

    for (const node of this.world.lootNodes) {
      this.createLootNodeVisual(node, wg);
    }

    this.spareWalkerRig = createRigFromTemplate(this.models.playerWalker, this.world.rustedMetalTex, 0x6f6246);
    this.spareWalkerRig.root.position.set(this.world.spareWalkerPos.x, 0.24, this.world.spareWalkerPos.z);
    this.spareWalkerRig.root.rotation.y = 0;
    applyWalkerVisualCustomization(this.spareWalkerRig, this.stats);
    wg.add(this.spareWalkerRig.root);
    this.spareWalkerAvailable = true;

    // Wingman waypoint marker (created once on scene)
    if (!this.waypointMesh) {
      const wpGroup = new THREE.Group();
      const wpRing = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.5, 24),
        new THREE.MeshBasicMaterial({ color: 0x67f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      wpRing.rotation.x = -Math.PI / 2;
      wpRing.position.y = 0.12;
      const wpBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.24, 9, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x67f0ff, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
      );
      wpBeam.position.y = 4.5;
      wpGroup.add(wpRing, wpBeam);
      wpGroup.visible = false;
      this.scene.add(wpGroup);
      this.waypointMesh = wpGroup;
    }
  }

  private setupSquadEntities(): void {
    if (!this.models) return;
    const leadRig = createRigFromTemplate(this.models.playerWalker, this.world.rustedMetalTex);
    const wingTmpl = getModelForArchetype(this.models, this.wingmanPreset.archetype);
    const wingRig = createRigFromTemplate(wingTmpl, this.world.rustedMetalTex, {
      armorTint: this.wingmanPreset.armorTint,
      accentTint: this.wingmanPreset.accentTint,
      visorColor: this.wingmanPreset.visorColor,
    });
    const pilotRig = createRigFromTemplate(this.models.pilot, null, { pilotTheme: 'ally' });

    this.scene.add(leadRig.root);
    this.scene.add(wingRig.root);
    this.scene.add(pilotRig.root);
    pilotRig.root.visible = false;

    this.lead = this.makeWalkerUnit('lead', '1号機 ラスティハウンド', -10, 292, leadRig);
    this.wingman = this.makeWalkerUnit('wingman', this.wingmanPreset.name, 10, 296, wingRig);
    applyWalkerVisualCustomization(this.lead.rig, this.stats);
    applyWalkerVisualCustomization(this.wingman.rig, this.wingmanStats);

    this.pilot = {
      active: false,
      x: 0,
      y: 0,
      z: 292,
      vy: 0,
      grounded: true,
      yaw: 0,
      hp: 100,
      ammo: 18,
      maxAmmo: 18,
      reserveAmmo: 72,
      reloading: false,
      reloadTimer: 0,
      fireCooldown: 0,
      mineCharges: 3,
      mineCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      sprinting: false,
      invulnTimer: 0,
      rig: pilotRig,
    };
  }

  private makeHandState(spec: WeaponSpec, ammoCapMult: number): HandWeaponState {
    return {
      ammo: spec.magSize,
      maxAmmo: spec.magSize,
      reserveAmmo: Math.round(spec.reserveAmmo * ammoCapMult),
      reloading: false,
      reloadTimer: 0,
      fireCooldown: 0,
      thrown: false,
    };
  }

  private makeWalkerUnit(
    id: 'lead' | 'wingman',
    name: string,
    x: number,
    z: number,
    rig: WalkerRig
  ): WalkerUnit {
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = 0;
    const st = id === 'lead' ? this.stats : this.wingmanStats;
    return {
      id,
      name,
      x,
      y: 0,
      z,
      yaw: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      coyoteTimer: 0,
      flying: false,
      dashing: false,
      sprinting: false,
      wasDashing: false,
      armor: { head: 100, arms: 100, torso: 100, legs: 100 },
      alive: true,
      fuel: st.maxFuel,
      maxFuel: st.maxFuel,
      heat: 0,
      handR: this.makeHandState(st.weaponRSpec, st.ammoCapMult),
      handL: this.makeHandState(st.weaponLSpec, st.ammoCapMult),
      shoulderCharges: st.shoulderSpec.maxCharges,
      shoulderCooldown: 0,
      packCharges: st.backpackSpec.maxCharges,
      packCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      shotDashTimer: 0,
      shotDashCooldown: 0,
      shotDashDirX: 0,
      shotDashDirZ: 0,
      shotDashSpeed: 0,
      skillCooldown: 0,
      overdriveTimer: 0,
      skillReadyFlashTimer: 0,
      rig,
    };
  }

  private getUnitStats(u: WalkerUnit): ComputedWalkerStats {
    return u.id === 'lead' ? this.stats : this.wingmanStats;
  }

  public setBattlePlugin(plugin: BattleModePlugin | null): void {
    if (this.activePlugin && this.activePlugin !== plugin && this.ready && this.models) {
      this.activePlugin.cleanup?.(this.createPluginContext());
    }
    this.activePlugin = plugin;
  }

  public getActiveBattleMode(): BattleModeId {
    return this.activePlugin ? this.activePlugin.modeId : 'story';
  }

  private createPluginContext(): BattlePluginContext {
    return {
      scene: this.scene,
      world: this.world,
      models: this.models!,
      currentMapId: this.currentMapId,
      elapsedSec: this.elapsedSec,
      kills: this.kills,
      getPlayerPos: () => this.getPlayerPos(),
      getFloorHeightAt: (x, z, curY, radius) => this.getFloorHeightAt(x, z, curY, radius),
      getEnemies: () => this.enemies,
      getAllyUnits: () => this.allyUnits,
      getDefenseTarget: () => this.defenseTarget,
      setBackupWalkerCount: (count: number) => {
        this.spareWalkerCount = Math.max(0, Math.min(5, Math.round(count)));
        this.spareWalkerAvailable = this.spareWalkerCount > 0;
        if (this.spareWalkerRig) {
          this.spareWalkerRig.root.visible = this.spareWalkerAvailable;
        }
      },
      getRemainingBackupWalkers: () => this.spareWalkerCount,
      spawnEnemy: (ax, az, bx, bz, role, alertedImmediately, variantId, override) =>
        this.spawnEnemy(ax, az, bx, bz, role, alertedImmediately, variantId, override),
      spawnAllyUnit: (spec) => this.spawnAllyUnit(spec),
      spawnDefenseTarget: (cfg) => this.spawnDefenseTarget(cfg),
      spawnDestructibleTarget: (cfg) => this.spawnDestructibleTarget(cfg),
      spawnExplosion: (x, y, z, scale) => this.spawnShockwave(x, y, z, scale, 0xff7b32),
      spawnSparks: (x, y, z, colorHex, count) => this.spawnSparks(x, y, z, colorHex, count),
      setPhaseBanner: (text, durationSec, kind) => {
        this.phaseBannerText = text;
        this.phaseBannerTimer = durationSec;
        this.phaseBannerKind = kind;
      },
      setRadioMessage: (msg) => this.hud.setRadioMessage(msg),
      emitRadioLine: (speakerId, displayText, spokenText, voiceId) => {
        this.radioChatter.notifyExternalRadio('normal', 4.8);
        this.hud.setRadioComm(speakerId as PortraitId, displayText, (sp) => {
          this.voice.speak(sp, spokenText ?? displayText, { voiceId, priority: 'radio' });
        });
      },
      preloadVoices: (voiceIds) => this.voice.preload(voiceIds),
      triggerBossCutin: (payload) => this.triggerBossCutin(payload),
      startArenaIntro: (payload) => this.startArenaIntro(payload),
      playCustomBgm: (url, label) => this.audio.playCustomBgmUrl(url, label),
      stopCustomBgm: () => this.audio.stopCustomBgm(),
      playAlarm: (freq) => this.audio.playAlarm(freq),
      playExtractionSiren: () => this.audio.playExtractionSiren(),
      playPickup: () => this.audio.playPickup(),
      playPurchase: () => this.audio.playPurchase(),
      setAtmosphere: (opts) => {
        this.scene.background = new THREE.Color(opts.skyColor);
        this.scene.fog = new THREE.FogExp2(opts.skyColor, opts.fogDensity);
        this.sunLight.color.setHex(opts.sunColor);
        this.sunLight.intensity = opts.sunIntensity;
        this.hemiLight.color.setHex(opts.hemiSky);
        this.hemiLight.groundColor.setHex(opts.hemiGround);
      },
      getActiveUnit: () => this.activeUnit,
      getCameraYaw: () => this.camYaw,
      getCameraPitch: () => this.camPitch,
      getLeadWalkerRig: () => (this.lead?.alive ? this.lead.rig : null),
      isPrimaryFireHeld: () => this.firingR || this.keys.has('KeyF') || Boolean(this.gpState?.fireR),
      isSecondaryFireHeld: () => this.firingL || Boolean(this.gpState?.fireL),
      addCameraShake: (intensity: number) => {
        if (intensity > 0) {
          this.camShake = Math.min(1.6, Math.max(this.camShake, intensity));
        }
      },
      getAudioContext: () => this.audio.getContext(),
      getAudioDestination: () => this.audio.getVoiceDestination(),
      getParkedWalkerPos: () => {
        const parked = this.getParkedDismountedWalker();
        return parked ? { x: parked.x, y: parked.y, z: parked.z } : null;
      },
      togglePilotDismount: () => {
        if (this.activeUnit !== 'pilot') {
          const u = this.getControlledWalker();
          if (u && u.alive) {
            this.triggerEmergencyEject('manual');
            return 'dismounted';
          }
          return 'none';
        }
        const parked = this.getParkedDismountedWalker();
        if (!parked) return 'none';
        const pos = this.getPlayerPos();
        if (Math.hypot(pos.x - parked.x, pos.z - parked.z) <= 11.5) {
          this.reboardWalker(parked);
          return 'reboarded';
        }
        return 'too_far';
      },
      healPlayer: (opts) => {
        if (opts.pilotHp && this.pilot.active) {
          this.pilot.hp = Math.min(100, this.pilot.hp + opts.pilotHp);
        }
        if (opts.walkerArmor && this.lead.alive) {
          this.lead.armor.head = Math.min(100, this.lead.armor.head + opts.walkerArmor);
          this.lead.armor.arms = Math.min(100, this.lead.armor.arms + opts.walkerArmor);
          this.lead.armor.torso = Math.min(100, this.lead.armor.torso + opts.walkerArmor);
          this.lead.armor.legs = Math.min(100, this.lead.armor.legs + opts.walkerArmor);
        }
        if (opts.walkerFuel && this.lead.alive) {
          this.lead.fuel = Math.min(this.lead.maxFuel, this.lead.fuel + opts.walkerFuel);
        }
      },
      damagePlayerSurvival: (amount, reason) => {
        if (amount <= 0) return;
        if (this.activeUnit === 'pilot') {
          this.pilot.hp = Math.max(0, this.pilot.hp - amount);
          if (this.pilot.hp <= 0) {
            this.hud.setRadioMessage(`緊急警報「${reason}により限界到達――緊急帰還プロトコル起動！」`);
            this.finishMission(false, `${reason}・緊急撤収`);
          }
        } else if (this.lead.alive) {
          this.lead.armor.torso = Math.max(1, this.lead.armor.torso - amount * 0.45);
        }
      },
      requestReturnToBase: () => {
        if (this.screen === 'playing') {
          this.finishMission(true, '惑星環境開拓・拠点帰還');
        }
      },
      exitPointerLock: () => {
        if (document.pointerLockElement === this.canvas) {
          try {
            document.exitPointerLock();
          } catch {
            // ignore
          }
        }
      },
      playUiClick: () => this.audio.playUiClick(),
      setAllyAdvanceGoal: (x, z) => {
        this.allyAdvanceGoal = { x, z };
        for (const a of this.allyUnits) {
          if (a.alive && !a.retreating) {
            a.goalX = x;
            a.goalZ = z;
          }
        }
      },
      spawnProjectile: (opts) => this.spawnProjectile(opts),
    };
  }

  private clearAllyUnits(): void {
    for (const a of this.allyUnits) {
      this.scene.remove(a.rig.root);
      if (a.pilotRig) {
        this.scene.remove(a.pilotRig.root);
      }
    }
    this.allyUnits = [];
  }

  private spawnAllyUnit(spec: AllySpawnSpec): AllySquadUnit | null {
    if (!this.models) return null;
    const isTank = spec.role === 'tank';
    const isHeavy = spec.role === 'heavy';
    const tmpl = getModelForArchetype(this.models, spec.role);
    // NDC Regular Army military olive-drab & steel-blue livery with cyan-green visor
    const tint = isTank
      ? { armorTint: 0x4b5c48, accentTint: 0x56a3d9, visorColor: 0x6cf2ff }
      : isHeavy
      ? { armorTint: 0x3f4e45, accentTint: 0x4ea8de, visorColor: 0x62f5c8 }
      : { armorTint: 0x4f614c, accentTint: 0x5eb2e8, visorColor: 0x6cf2ff };

    const rig = createRigFromTemplate(tmpl, this.world.rustedMetalTex, tint);
    const safe = resolveCircleAABB(spec.x, spec.z, isHeavy || isTank ? 2.6 : 2.1, this.world.colliders, this.world.mapLimit - 10);
    const startY = this.getFloorHeightAt(safe.x, safe.z, 0.5, isHeavy ? 2.4 : 1.95);
    rig.root.position.set(safe.x, startY, safe.z);
    if (isHeavy) rig.root.scale.set(1.2, 1.15, 1.2);
    else if (spec.role === 'bruiser') rig.root.scale.set(1.08, 1.05, 1.08);
    else if (spec.role === 'recon') rig.root.scale.set(0.92, 0.96, 0.92);

    const barWidth = isHeavy ? 4.2 : isTank ? 3.5 : 3.2;
    const barGeo = new THREE.PlaneGeometry(barWidth, 0.34);
    const barMat = new THREE.MeshBasicMaterial({ color: isTank ? 0x38bdf8 : 0x5eead4, side: THREE.DoubleSide });
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(0, isTank ? 4.8 : isHeavy ? 8.4 : 7.3, 0);
    rig.root.add(bar);
    this.scene.add(rig.root);

    const baseHp =
      spec.role === 'heavy'
        ? 330
        : spec.role === 'bruiser'
        ? 225
        : spec.role === 'artillery'
        ? 175
        : spec.role === 'trooper'
        ? 155
        : spec.role === 'recon'
        ? 120
        : 115;
    const maxHp = Math.max(40, Math.round(baseHp * Math.max(0.25, spec.hpRatio)));
    const startHpFrac = Math.max(0.01, Math.min(1, (spec.startHpPct ?? 100) / 100));
    const startHp = Math.max(1, Math.min(maxHp, Math.round(maxHp * startHpFrac)));
    bar.scale.x = Math.max(0.05, startHp / Math.max(1, maxHp));
    const baseSpeed =
      spec.role === 'recon'
        ? 18.5
        : spec.role === 'bruiser'
        ? 15.5
        : spec.role === 'trooper'
        ? 14.0
        : spec.role === 'artillery'
        ? 12.0
        : spec.role === 'tank'
        ? 8.5
        : 11.2;

    const unit: AllySquadUnit = {
      id: this.nextEntityId++,
      unitUid: spec.unitUid,
      name: spec.name,
      role: spec.role,
      isTank,
      x: safe.x,
      y: startY,
      z: safe.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      moveYaw: 0,
      hp: startHp,
      maxHp,
      alive: true,
      retreating: false,
      evacuated: false,
      pilotEjected: false,
      pilotAlive: true,
      pilotX: safe.x,
      pilotZ: safe.z,
      firepowerMult: spec.firepowerMult ?? 1.0,
      speedMult: spec.speedMult ?? 1.0,
      speed: baseSpeed * (spec.speedMult ?? 1.0),
      fireCooldown: 0.4 + Math.random() * 0.6,
      burstLeft: 0,
      aiThinkTimer: Math.random() * 0.35,
      targetEnemyId: null,
      goalX: spec.goalX,
      goalZ: spec.goalZ,
      rig,
      hpBarMesh: bar,
    };
    this.allyUnits.push(unit);
    return unit;
  }

  private damageAllyUnit(
    u: AllySquadUnit,
    rawDamage: number,
    hitX: number,
    hitZ: number,
    attacker = '敵機',
    weapon = '不明武装'
  ): void {
    if (!u.alive || u.evacuated) return;
    const dmg = Math.max(1, Math.round(rawDamage * 0.85));
    u.hp = Math.max(0, u.hp - dmg);
    this.debugDamageTakenAlly += dmg;
    u.hpBarMesh.scale.x = Math.max(0.05, u.hp / Math.max(1, u.maxHp));
    this.spawnSparks(hitX, u.y + 3.0, hitZ, 0xffb347, 5);

    if (u.hp > 0 && u.hp <= u.maxHp * 0.22 && !u.retreating) {
      u.retreating = true;
      if (isDebugMode()) {
        debugLog('AI', `味方退避開始: ${u.name} (理由:HP低下 ${Math.round(u.hp)}/${u.maxHp})`, this.elapsedSec);
      }
      this.hud.setRadioMessage(`通信「${u.name}、大破寸前！ 戦線外縁へ退避を開始する！」`);
    }

    if (u.hp <= 0) {
      u.alive = false;
      this.scene.remove(u.rig.root);
      this.spawnShockwave(u.x, u.y + 2.6, u.z, 5.2, 0xff6b2b);
      this.spawnSparks(u.x, u.y + 2.6, u.z, 0xffaa44, 20);
      this.audio.playExplosion(Math.hypot(u.x - this.getPlayerPos().x, u.z - this.getPlayerPos().z));

      // 72% chance the allied pilot ejects and sprints toward map edge to survive!
      if (Math.random() < 0.72 && this.models) {
        u.pilotEjected = true;
        u.pilotAlive = true;
        u.pilotX = u.x + (Math.random() - 0.5) * 4;
        u.pilotZ = u.z + (Math.random() - 0.5) * 4;
        const pRig = createRigFromTemplate(this.models.pilot, this.world.rustedMetalTex, {
          pilotTheme: 'ally',
          pilotGender: 'male',
        });
        pRig.root.position.set(u.pilotX, this.getFloorHeightAt(u.pilotX, u.pilotZ, 0.5, 0.6), u.pilotZ);
        this.scene.add(pRig.root);
        u.pilotRig = pRig;
        if (isDebugMode()) {
          debugLog('COMBAT', `味方撃破・緊急脱出: ${u.name} ← ${attacker} [${weapon}] (致死ダメ ${dmg} / パイロット生還退避中)`, this.elapsedSec);
        }
        this.hud.setRadioMessage(`通信「${u.name} 撃破されたがパイロット緊急脱出！ マップ外縁へ退避中！」`);
      } else {
        u.pilotAlive = false;
        if (isDebugMode()) {
          debugLog('COMBAT', `味方撃破・パイロット戦死: ${u.name} ← ${attacker} [${weapon}] (致死ダメ ${dmg})`, this.elapsedSec);
        }
        this.hud.setRadioMessage(`通信「⚠ ${u.name} 撃破・応答途絶……パイロット反応ロスト！」`);
      }
    } else if (isDebugMode() && dmg >= 8) {
      debugLog('COMBAT', `味方被弾: ${u.name} ← ${attacker} [${weapon}] -${dmg} (残HP ${Math.round(u.hp)}/${u.maxHp})`, this.elapsedSec);
    }
  }

  private updateAllyUnits(dt: number): void {
    if (this.allyUnits.length === 0) return;
    const limit = this.world.mapLimit;

    for (const u of this.allyUnits) {
      if (u.evacuated) continue;

      // Update fleeing ejected allied pilot toward nearest map edge!
      if (!u.alive) {
        if (u.pilotEjected && u.pilotAlive && u.pilotRig) {
          const edgeX = u.pilotX >= 0 ? limit : -limit;
          const edgeZ = u.pilotZ >= 0 ? limit : -limit;
          const toX = Math.abs(edgeX - u.pilotX) < Math.abs(edgeZ - u.pilotZ);
          const dx = toX ? edgeX - u.pilotX : 0;
          const dz = toX ? 0 : edgeZ - u.pilotZ;
          const dist = Math.hypot(dx, dz) || 1;
          const spd = 11.5;
          u.pilotX += (dx / dist) * spd * dt;
          u.pilotZ += (dz / dist) * spd * dt;
          const py = this.getFloorHeightAt(u.pilotX, u.pilotZ, 0.5, 0.6);
          const yaw = Math.atan2(-dx, -dz);
          u.pilotRig.root.position.set(u.pilotX, py, u.pilotZ);
          u.pilotRig.root.rotation.y = yaw;
          animatePilotRig(u.pilotRig, dt, spd, undefined, { grounded: true, sprinting: true });

          if (Math.abs(u.pilotX) >= limit - 14 || Math.abs(u.pilotZ) >= limit - 14) {
            u.evacuated = true;
            this.scene.remove(u.pilotRig.root);
            u.pilotRig = undefined;
            if (isDebugMode()) {
              debugLog('AI', `味方脱出パイロット退避完了: ${u.name}`, this.elapsedSec);
            }
            this.hud.setRadioMessage(`通信「脱出パイロット(${u.name})、マップ外へ退避完了！ 生還を確認！」`);
          }
        }
        continue;
      }

      u.hpBarMesh.lookAt(this.camera.position);
      u.aiThinkTimer -= dt;
      u.fireCooldown = Math.max(0, u.fireCooldown - dt);

      // If retreating (critical HP), sprint to nearest map boundary to save pilot & chassis!
      if (u.retreating) {
        const edgeX = u.x >= 0 ? limit : -limit;
        const edgeZ = u.z >= 0 ? limit : -limit;
        const toX = Math.abs(edgeX - u.x) < Math.abs(edgeZ - u.z);
        const dx = toX ? edgeX - u.x : 0;
        const dz = toX ? 0 : edgeZ - u.z;
        const d = Math.hypot(dx, dz) || 1;
        const vx = (dx / d) * u.speed * 1.12;
        const vz = (dz / d) * u.speed * 1.12;
        const next = resolveCircleAABB(u.x + vx * dt, u.z + vz * dt, u.isTank ? 2.6 : 2.0, this.world.colliders, limit - 4);
        u.x = next.x;
        u.z = next.z;
        u.y = this.getFloorHeightAt(u.x, u.z, u.y, u.isTank ? 2.5 : 2.0);
        u.yaw = Math.atan2(-dx, -dz);
        u.rig.root.position.set(u.x, u.y, u.z);
        u.rig.root.rotation.y = u.yaw;
        animateWalkerRig(u.rig, dt, Math.hypot(vx, vz), 0, false, undefined, u.isTank ? 'tank' : 'biped', false, {
          grounded: true,
          yaw: u.yaw,
        });
        if (Math.abs(u.x) >= limit - 14 || Math.abs(u.z) >= limit - 14) {
          u.evacuated = true;
          this.scene.remove(u.rig.root);
          if (isDebugMode()) {
            debugLog('AI', `味方機体退避完了: ${u.name} (残HP ${Math.round(u.hp)}/${u.maxHp})`, this.elapsedSec);
          }
          this.hud.setRadioMessage(`通信「${u.name}、マップ外縁へ退避完了！ パイロット生還！」`);
        }
        continue;
      }

      // Throttled target search for high performance even with 30+ units on field
      // In Frontline Operations Mode, search map-wide so allies always hunt down surviving enemies!
      const prevTargetId = u.targetEnemyId;
      let target: EnemyUnit | null = null;
      if (u.targetEnemyId !== null) {
        const existing = this.enemies.find((e) => e.id === u.targetEnemyId && e.alive);
        if (existing) {
          target = existing;
        } else {
          u.targetEnemyId = null;
        }
      }
      if (u.aiThinkTimer <= 0 || !target) {
        u.aiThinkTimer = 0.35 + Math.random() * 0.25;
        let bestScore = Infinity;
        let bestEnemy: EnemyUnit | null = null;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - u.x, e.z - u.z);
          const losH = Math.max(2.6, (u.y + e.y) * 0.5 + 3.0);
          const clearLos = d < 165 && !segmentHitsCollider(u.x, u.z, e.x, e.z, this.world.colliders, losH);
          const score = d - (clearLos ? 28 : 0);
          if (score < bestScore) {
            bestScore = score;
            bestEnemy = e;
          }
        }
        target = bestEnemy;
        u.targetEnemyId = target ? target.id : null;
        if (isDebugMode() && target && target.id !== prevTargetId) {
          debugLog('AI', `味方目標捕捉: ${u.name} → 敵#${target.id}(${target.role})`, this.elapsedSec);
        }
      }

      let moveX = 0;
      let moveZ = 0;
      const prefRange =
        u.role === 'artillery' ? 76 : u.role === 'tank' ? 58 : u.role === 'heavy' ? 42 : u.role === 'bruiser' ? 24 : 38;

      const gdx = u.goalX - u.x;
      const gdz = u.goalZ - u.z;
      const gd = Math.hypot(gdx, gdz);

      if (target) {
        const dx = target.x - u.x;
        const dz = target.z - u.z;
        const d = Math.hypot(dx, dz) || 1;
        const aimYaw = Math.atan2(-dx, -dz);
        let diff = aimYaw - u.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        u.yaw += diff * Math.min(1, dt * (u.isTank ? 5.2 : 8.8));

        const losH = Math.max(2.6, (u.y + target.y) * 0.5 + 3.0);
        const hasLos = !segmentHitsCollider(u.x, u.z, target.x, target.z, this.world.colliders, losH);
        const strafeDir = u.id % 2 === 0 ? 1 : -1;

        if (!hasLos) {
          // Blocked by cover/bunker: push forward with lateral flanking offset to clear LOS!
          const fx = (dx / d) * 0.76 + (-dz / d) * strafeDir * 0.65;
          const fz = (dz / d) * 0.76 + (dx / d) * strafeDir * 0.65;
          const fl = Math.hypot(fx, fz) || 1;
          moveX = (fx / fl) * u.speed;
          moveZ = (fz / fl) * u.speed;
        } else if (d > prefRange + 10) {
          // Close distance aggressively toward enemy (while slightly favoring objective vector if far)
          moveX = (dx / d) * u.speed;
          moveZ = (dz / d) * u.speed;
        } else if (d < prefRange * 0.42 && !u.isTank) {
          moveX = (-(dx / d) * 0.5 + (-dz / d) * strafeDir * 0.6) * u.speed;
          moveZ = (-(dz / d) * 0.5 + (dx / d) * strafeDir * 0.6) * u.speed;
        } else if (gd > 26 && d > 48) {
          // While fighting at medium range, keep pressing toward the tactical objective!
          const mx = (dx / d) * 0.45 + (gdx / gd) * 0.55;
          const mz = (dz / d) * 0.45 + (gdz / gd) * 0.55;
          const ml = Math.hypot(mx, mz) || 1;
          moveX = (mx / ml) * u.speed * 0.85;
          moveZ = (mz / ml) * u.speed * 0.85;
        } else {
          moveX = (-dz / d) * strafeDir * u.speed * 0.52;
          moveZ = (dx / d) * strafeDir * u.speed * 0.52;
        }

        // Fire at enemy if within range & projectiles below performance soft cap
        const fireRange = u.role === 'artillery' ? 138 : u.role === 'tank' ? 118 : 98;
        if (d <= fireRange && u.fireCooldown <= 0 && this.projectiles.length < 135) {
          if (hasLos) {
            const muzzleY = u.y + (u.isTank ? 2.5 : 3.4);
            const aimY = target.y + (target.role === 'tank' ? 1.8 : 3.2);
            const dir = new THREE.Vector3(
              target.x - u.x + (Math.random() - 0.5) * 2.6,
              aimY - muzzleY + (Math.random() - 0.5) * 1.2,
              target.z - u.z + (Math.random() - 0.5) * 2.6
            ).normalize();

            const isHeavyShell = u.isTank || u.role === 'artillery' || u.role === 'heavy';
            const dmg = Math.round(
              (u.role === 'artillery' ? 30 : u.role === 'heavy' ? 28 : u.isTank ? 26 : u.role === 'bruiser' ? 18 : 13) *
                u.firepowerMult
            );
            this.spawnProjectile({
              x: u.x - Math.sin(u.yaw) * 2.2,
              y: muzzleY,
              z: u.z - Math.cos(u.yaw) * 2.2,
              dir,
              speed: isHeavyShell ? 95 : 132,
              fromEnemy: false,
              damage: dmg,
              damageType: isHeavyShell ? 'explosive' : 'ballistic',
              visualKind: isHeavyShell ? 'heavy_cannon' : 'autocannon',
              gravity: isHeavyShell ? 6.5 : 0,
              drag: 0,
              accel: 0,
              splashRadius: isHeavyShell ? 4.8 : 0,
              homing: false,
              pierceFrontArmor: false,
              life: 2.2,
              color: isHeavyShell ? 0x67f0ff : 0x7df5a8,
              scale: isHeavyShell ? 1.05 : 0.72,
              attacker: `味方:${u.name.split(' (')[0]}`,
              weapon: isHeavyShell ? (u.isTank ? '戦車主砲' : '重砲') : '機関砲',
            });
            u.fireCooldown = u.role === 'artillery' ? 1.75 : u.isTank ? 1.65 : u.role === 'heavy' ? 1.18 : 0.58;
            triggerWalkerRangedFire(u.rig, false, isHeavyShell ? 1.5 : 0.85, isHeavyShell ? 'heavy' : 'light');
          } else {
            u.fireCooldown = 0.25;
          }
        }
      } else {
        // Advance toward tactical objective goal
        if (gd > 14) {
          moveX = (gdx / gd) * u.speed * 0.92;
          moveZ = (gdz / gd) * u.speed * 0.92;
          const aimYaw = Math.atan2(-gdx, -gdz);
          let diff = aimYaw - u.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          u.yaw += diff * Math.min(1, dt * 6.5);
        }
      }

      // Soft ally-to-ally separation so Walkers & Tanks don't stack
      for (const other of this.allyUnits) {
        if (other === u || !other.alive || other.evacuated) continue;
        const sdx = u.x - other.x;
        const sdz = u.z - other.z;
        const sd = Math.hypot(sdx, sdz);
        if (sd > 0.01 && sd < 6.8) {
          const push = (6.8 - sd) * 2.4;
          moveX += (sdx / sd) * push;
          moveZ += (sdz / sd) * push;
        }
      }

      const next = resolveCircleAABB(
        u.x + moveX * dt,
        u.z + moveZ * dt,
        u.isTank ? 2.6 : 2.0,
        this.world.colliders,
        limit - 8
      );
      u.vx = (next.x - u.x) / Math.max(0.001, dt);
      u.vz = (next.z - u.z) / Math.max(0.001, dt);
      u.x = next.x;
      u.z = next.z;
      u.y = this.getFloorHeightAt(u.x, u.z, u.y, u.isTank ? 2.5 : 2.0);
      u.rig.root.position.set(u.x, u.y, u.z);
      u.rig.root.rotation.y = u.yaw;
      animateWalkerRig(
        u.rig,
        dt,
        Math.hypot(u.vx, u.vz),
        0,
        false,
        undefined,
        u.isTank ? 'tank' : 'biped',
        false,
        { grounded: true, yaw: u.yaw }
      );
    }
  }

  public triggerFrontlineWithdrawal(): void {
    if (this.screen !== 'playing' || !this.activePlugin?.resolveAutoBattleOutcome) return;
    debugLog('MISSION', '前線作戦: 戦線撤退（自動決着）を実行', this.elapsedSec);
    const outcome = this.activePlugin.resolveAutoBattleOutcome(this.createPluginContext(), 'withdrawal');
    this.pendingAutoResolved = true;
    this.finishMission(outcome.cleared, outcome.label);
  }

  private checkBoundaryWithdrawal(dt: number): void {
    if (!this.activePlugin?.supportBoundaryWithdrawal) return;
    if (this.missionClearedAwaitingProceed || this.defeatSeqTimer > 0) return;
    const pos = this.getPlayerPos();
    const edgeDist = this.world.mapLimit - Math.max(Math.abs(pos.x), Math.abs(pos.z));
    if (edgeDist <= 18) {
      this.boundaryWithdrawTimer += dt;
      if (this.boundaryWithdrawTimer >= 2.2) {
        this.boundaryWithdrawTimer = 0;
        this.triggerFrontlineWithdrawal();
      }
    } else {
      this.boundaryWithdrawTimer = Math.max(0, this.boundaryWithdrawTimer - dt * 2);
    }
  }

  public startMission(outcomes: PrepOutcome[]): void {
    if (!this.ready || !this.models) return;

    this.hud.setPrepTags(outcomes);
    this.audio.setThrusterActive(false);

    // Clear old dynamic entities & physics debris
    this.clearDebris();
    this.clearAllyUnits();
    if (this.activePlugin) {
      this.activePlugin.cleanup?.(this.createPluginContext());
    }
    this.boundaryWithdrawTimer = 0;
    this.pendingAutoResolved = false;
    for (const dt of this.destructibleTargets) this.scene.remove(dt.group);
    this.destructibleTargets = [];
    if (this.defenseTarget) {
      this.scene.remove(this.defenseTarget.group);
      this.defenseTarget = null;
    }
    for (const e of this.enemies) this.scene.remove(e.rig.root);
    this.enemies = [];
    for (const ep of this.enemyPilots) this.scene.remove(ep.rig.root);
    this.enemyPilots = [];
    this.enemyPilotsSpawned = 0;
    this.enemyGenderBag = [];
    for (const m of this.mines) this.scene.remove(m.mesh);
    this.mines = [];
    if (this.activeDrone) {
      this.scene.remove(this.activeDrone.mesh);
      this.activeDrone = null;
    }
    if (this.pursuitZone) {
      this.scene.remove(this.pursuitZone.ringMesh);
      this.scene.remove(this.pursuitZone.beaconMesh);
      this.scene.remove(this.pursuitZone.light);
      this.pursuitZone = null;
    }
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const ed of this.enemyDrones) this.scene.remove(ed.mesh);
    this.enemyDrones = [];
    for (const v of this.vfxList) this.scene.remove(v.mesh);
    this.vfxList = [];
    for (const s of this.smokes) this.scene.remove(s.mesh);
    this.smokes = [];
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.particles = [];
    this.debugFpsAccumTime = 0;
    this.debugFpsFrames = 0;
    this.debugMissionTotalTime = 0;
    this.debugMissionTotalFrames = 0;
    this.debugSummaryNextSec = 30;
    this.debugDamageDealtPlayer = 0;
    this.debugDamageDealtAlly = 0;
    this.debugDamageTakenPlayer = 0;
    this.debugDamageTakenAlly = 0;

    this.hideArenaIntro();

    const activeMode = this.getActiveBattleMode();
    if (this.world.mode !== activeMode) {
      this.setMap(this.currentMapId, activeMode);
    }

    // Remove dynamically spawned blackmarket & enemy-drop crates from previous run,
    // and enforce strict per-mode stage item separation (frontline/arena: none, survival: surv_* supply/repair only).
    const isDuelArena = activeMode === 'arena' || activeMode === 'esports' || activeMode === 'esports_world';
    for (let i = this.world.lootNodes.length - 1; i >= 0; i--) {
      const n = this.world.lootNodes[i];
      const disallowedForSurvival =
        activeMode === 'survival' && (!n.id.startsWith('surv_') || (n.kind !== 'supply' && n.kind !== 'fuel_pod'));
      if (
        activeMode === 'frontline' ||
        activeMode === 'warlord' ||
        isDuelArena ||
        disallowedForSurvival ||
        n.id === 'loot_blackmarket' ||
        n.id.startsWith('loot_prep_') ||
        n.kind === 'enemy_drop'
      ) {
        if (n.mesh) this.world.worldGroup.remove(n.mesh);
        if (n.beacon) this.world.worldGroup.remove(n.beacon);
        this.world.lootNodes.splice(i, 1);
      } else {
        n.collected = false;
        if (n.mesh) n.mesh.visible = true;
        if (n.beacon) n.beacon.visible = true;
      }
    }

    const scenario = getMapScenario(this.currentMapId);
    const spawnX = isDuelArena ? 0 : scenario.playerSpawn[0];
    const spawnZ = isDuelArena ? 52 : scenario.playerSpawn[1];
    applyWalkerVisualCustomization(this.lead.rig, this.stats);
    this.resetWalker(this.lead, spawnX, spawnZ);
    this.lead.name = this.activePlugin?.leadCallsign ?? '1号機 ラスティハウンド';
    if (this.isWingmanDisabled()) {
      this.wingman.alive = false;
      this.wingman.x = 0;
      this.wingman.y = -500;
      this.wingman.z = 0;
      this.wingman.vx = 0;
      this.wingman.vy = 0;
      this.wingman.vz = 0;
      this.wingman.armor = { head: 0, arms: 0, torso: 0, legs: 0 };
      this.wingman.rig.root.visible = false;
      this.wingman.rig.root.position.set(0, -500, 0);
      this.wingman.name = '僚機なし';
    } else {
      applyWalkerVisualCustomization(this.wingman.rig, this.wingmanStats);
      this.resetWalker(this.wingman, scenario.wingmanSpawn[0], scenario.wingmanSpawn[1]);
      this.wingman.name = this.activePlugin?.wingmanCallsign ?? this.wingmanPreset.name;
    }

    this.pilot.active = false;
    this.pilot.y = 0;
    this.pilot.vy = 0;
    this.pilot.grounded = true;
    this.pilot.hp = 100;
    this.pilot.ammo = 18;
    this.pilot.reserveAmmo = 72;
    this.pilot.reloading = false;
    this.pilot.reloadTimer = 0;
    this.pilot.fireCooldown = 0;
    this.pilot.mineCharges = 3;
    this.pilot.mineCooldown = 0;
    this.pilot.dashTimer = 0;
    this.pilot.dashCooldown = 0;
    this.pilot.sprinting = false;
    this.pilot.invulnTimer = 0;
    this.pilot.rig.root.visible = false;

    if (isDuelArena) {
      this.spareWalkerCount = 0;
      this.spareWalkerAvailable = false;
      if (this.spareWalkerRig) this.spareWalkerRig.root.visible = false;
    } else {
      this.spareWalkerCount = 1;
      this.spareWalkerAvailable = true;
      if (this.spareWalkerRig) this.spareWalkerRig.root.visible = true;
    }

    this.activeUnit = 'lead';
    this.wingmanOrder = 'cover';
    this.wingmanWaypoint = null;
    if (this.waypointMesh) this.waypointMesh.visible = false;

    this.camYaw = 0;
    this.camPitch = 0.04;
    this.camShake = 0;
    this.camTrauma = 0;
    this.camShakeTime = 0;
    this.camKickPitch = 0;
    this.camKickYaw = 0;
    this.camKickRoll = 0;
    this.camHitTilt = 0;
    this.camFovKick = 0;
    this.camLagOffset.set(0, 0, 0);
    this.hitStopTimer = 0;
    this.hitSlowMoTimer = 0;
    this.smoothCamFov = 68;
    if (this.camera.fov !== 68) {
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();
    }
    this.lastMoveTapDir = null;
    this.lastMoveTapTime = 0;
    this.shotDashFxTimer = 0;
    this.damageFlashTimer = 0;
    this.damageFlashMax = 0.45;
    this.damageFlashIsPilot = false;
    this.damageFlashHeavy = false;
    this.visorChromaTimer = 0;
    this.armorWarnTimer = 0;
    this.hitDirTimer = 0;
    this.hitDirMax = 0.65;
    this.hitDirHeavy = false;
    this.hitDirIsPilot = false;
    this.crtGlitchTimer = 0;
    this.crtGlitchHeavy = false;
    this.partHitFlash = { head: 0, arms: 0, torso: 0, legs: 0 };
    this.dmgSmokeTimer = 0;
    this.defeatSeqTimer = 0;
    this.defeatSeqReason = '';
    this.damageFlashEl.style.opacity = '0';
    this.damageFlashEl.classList.remove('heavy-hit', 'pilot-hit');
    if (this.visorChromaEl) {
      this.visorChromaEl.style.opacity = '0';
      this.visorChromaEl.classList.remove('pilot-hit');
    }
    if (this.armorWarnEl) {
      this.armorWarnEl.classList.remove('active', 'pilot-hit');
      this.armorWarnEl.textContent = '';
    }
    this.hitDirArcEl.style.opacity = '0';
    this.hitDirArcEl.classList.remove('heavy', 'pilot-hit');
    this.crtBlackoutEl.style.opacity = '0';
    this.crtBlackoutEl.classList.remove('poweroff');
    this.hudRootEl.classList.remove('crt-glitch', 'crt-glitch-heavy');
    this.hudRootEl.style.transform = '';
    this.hud.resetSensorInterference();
    this.lootValue = 0;
    this.missionSalvage = [];
    this.intelCount = 0;
    this.kills = 0;
    this.eliteKills = 0;
    this.aceKills = 0;
    this.targetsDestroyed = 0;
    this.rivalsExtractedCount = 0;
    this.elapsedSec = 0;
    this.alertLevel = 12;
    this.pursuitTriggered = false;
    this.storyIntelTriggered = false;
    this.storyLowArmorTriggered = false;
    this.storyEjectTriggered = false;
    this.storyExtractTriggered = false;
    this.radioChatter.reset();
    this.killStreakCount = 0;
    this.killStreakWindowTimer = 0;
    this.outnumberedCheckTimer = 3.0;
    this.prepChatterPending = null;
    this.prepChatterDelayTimer = 0;
    this.aceEngageTriggeredIds.clear();
    this.overheatWarned = false;
    this.missionPhase = 1;
    this.missionClearTimer = 0;
    this.missionClearedAwaitingProceed = false;
    this.missionClearHoldProgress = 0;
    this.missionClearPointerHeld = false;
    this.missionClearHoldWasActive = false;
    this.missionClearHoldTickAccum = 0;
    this.dismountedWalkerId = null;
    this.allyWarnTier = { lead: 0, wingman: 0 };
    this.allyRadioCooldown = { lead: 0, wingman: 0 };
    this.wingmanHitFlashTimer = 0;
    this.voice.preload(ALL_CHATTER_VOICE_IDS);
    if (this.spareWalkerRig) {
      applyWalkerVisualCustomization(this.spareWalkerRig, this.stats);
    }
    this.phaseBannerTimer = 0;
    this.phaseBannerText = '';
    this.phaseBannerKind = null;
    this.hideBossCutin();
    this.activeExtraction = null;
    this.extractionTimer = 0;
    this.aceDefeated = false;
    this.objectiveCompleteAnnounced = false;
    this.extractBlockedWarnCooldown = 0;
    this.extractBlockedLabel = null;
    this.ejectHoldTimer = 0;
    this.eConsumedByInteract = false;
    this.hitMarkerTimer = 0;
    this.hitMarkerKill = false;
    this.nextEntityId = 1;

    this.radarRangeBonus = 0;
    this.enemyAccuracyMult = 1.0;
    this.enemyAlertMult = 1.0;
    this.prepLootValueMult = 1.0;
    this.prepEnemyDropBonusChance = 0.0;
    this.prepEnemyHpMult = 1.0;
    this.prepAceHpMult = 1.0;
    this.prepAceAggroBoost = false;
    this.prepBountyMult = 1.0;
    this.prepPursuitThreshold = 70;
    this.prepPursuitExtraUnits = 0;

    let skipPatrolCount = 0;
    const ambushRoles: Array<{ role: EnemyRole; alerted: boolean }> = [];
    let removeSupplyCount = 0;

    const spawnPrepCrate = (
      id: string,
      kind: 'supply' | 'armory' | 'fuel_pod',
      label: string,
      x: number,
      z: number,
      value: number
    ) => {
      const safe = resolveCircleAABB(x, z, 3.0, this.world.colliders, this.world.mapLimit - 14);
      const y = this.getFloorHeightAt(safe.x, safe.z, 1.5, 2.2);
      const node: WorldData['lootNodes'][number] = {
        id,
        kind,
        spotType: kind === 'armory' ? 'armory' : 'depot',
        label,
        x: safe.x,
        y,
        z: safe.z,
        value,
        collected: false,
      };
      this.createLootNodeVisual(node, this.world.worldGroup);
      this.world.lootNodes.push(node);
    };

    for (const o of activeMode === 'story' ? outcomes : []) {
      if (o.id === 'bribe') {
        if (o.success) {
          skipPatrolCount += 2;
          this.radarRangeBonus += 40;
        } else {
          ambushRoles.push({ role: 'recon', alerted: false }, { role: 'bruiser', alerted: false });
          this.alertLevel += 25;
        }
      } else if (o.id === 'jamming') {
        if (o.success) {
          this.enemyAccuracyMult = 0.65;
          this.enemyAlertMult = 0.72;
          this.prepPursuitThreshold = Math.min(90, this.prepPursuitThreshold + 15);
        } else {
          this.enemyAlertMult = 1.3;
          this.alertLevel += 32;
          this.prepPursuitThreshold = Math.max(50, this.prepPursuitThreshold - 15);
        }
      } else if (o.id === 'blackmarket') {
        if (o.success) {
          spawnPrepCrate(
            'loot_prep_blackmarket_supply',
            'supply',
            '前線補給ポッド（全補給＋換金部品）',
            scenario.playerSpawn[0] + 8,
            scenario.playerSpawn[1] - 24,
            350
          );
          spawnPrepCrate(
            'loot_prep_blackmarket_armory',
            'armory',
            '密輸武器庫クレート（弾薬＋部品）',
            scenario.playerSpawn[0] - 12,
            scenario.playerSpawn[1] - 32,
            280
          );
        } else {
          ambushRoles.push({ role: 'bruiser', alerted: false });
          this.alertLevel += 20;
        }
      } else if (o.id === 'depot_raid') {
        if (o.success) {
          this.prepLootValueMult = 1.35;
          this.prepEnemyDropBonusChance = Math.max(this.prepEnemyDropBonusChance, 0.45);
          spawnPrepCrate(
            'loot_prep_depot_armory',
            'armory',
            '強奪座標・高級武器庫（部品＋弾薬）',
            scenario.playerSpawn[0] + 44,
            scenario.playerSpawn[1] - 68,
            420
          );
          spawnPrepCrate(
            'loot_prep_depot_repair',
            'fuel_pod',
            '強奪座標・緊急整備ポッド（装甲修復）',
            scenario.playerSpawn[0] - 44,
            scenario.playerSpawn[1] - 78,
            320
          );
        } else {
          removeSupplyCount += 2;
          ambushRoles.push({ role: 'heavy', alerted: true }, { role: 'recon', alerted: true });
          this.alertLevel += 28;
        }
      } else if (o.id === 'armor_sabotage') {
        if (o.success) {
          this.prepEnemyHpMult = 0.78;
          this.prepPursuitExtraUnits -= 1;
        } else {
          ambushRoles.push({ role: 'heavy', alerted: false });
          this.prepPursuitExtraUnits += 1;
          this.alertLevel += 24;
        }
      } else if (o.id === 'false_flag') {
        if (o.success) {
          skipPatrolCount += 3;
          this.prepBountyMult = 1.4;
          this.prepAceHpMult = 0.8;
          this.prepEnemyDropBonusChance = Math.max(this.prepEnemyDropBonusChance, 0.35);
        } else {
          this.alertLevel += 48;
          this.prepAceAggroBoost = true;
          ambushRoles.push(
            { role: 'heavy', alerted: true },
            { role: 'bruiser', alerted: true },
            { role: 'recon', alerted: true }
          );
        }
      }
    }

    // Apply supply confiscation penalty if depot_raid failed
    if (removeSupplyCount > 0) {
      let removed = 0;
      for (const n of this.world.lootNodes) {
        if (removed >= removeSupplyCount) break;
        if (n.collected || n.kind === 'intel' || n.id.startsWith('loot_prep_')) continue;
        if (n.kind === 'supply' || n.kind === 'armory' || n.kind === 'scrap') {
          n.collected = true;
          if (n.mesh) n.mesh.visible = false;
          if (n.beacon) n.beacon.visible = false;
          removed++;
        }
      }
    }

    // Keep initial alert just below immediate frame-0 pursuit trigger so player sees the warning escalate cleanly
    this.alertLevel = Math.min(this.prepPursuitThreshold - 4, this.alertLevel);

    if (this.activePlugin) {
      if (isDebugMode()) {
        const pTrait = getPilotTraitDef(this.pilotProfile.trait).name;
        debugLog(
          'MISSION',
          `[指揮官機] ${this.lead.name} | 搭乗:レン・カガミ(LV.${this.pilotProfile.level}/${pTrait}) | 構成:頭[${this.stats.head.name}] 胴[${this.stats.torso.name}] 腕[${this.stats.arms.name}] 脚[${this.stats.legs.name}] | 武装:右[${this.stats.weaponR.name}] 左[${this.stats.weaponL.name}] 肩[${this.stats.shoulder.name}] 背面[${this.stats.pack.name}]`,
          0
        );
        if (!this.isWingmanDisabled()) {
          const wTrait = getPilotTraitDef(this.wingmanPilotProfile.trait).name;
          debugLog(
            'MISSION',
            `[副官機] ${this.wingman.name} (${this.wingmanPreset.roleLabel}) | 搭乗:LV.${this.wingmanPilotProfile.level}/${wTrait} | 構成:頭[${this.wingmanStats.head.name}] 胴[${this.wingmanStats.torso.name}] 腕[${this.wingmanStats.arms.name}] 脚[${this.wingmanStats.legs.name}] | 武装:右[${this.wingmanStats.weaponR.name}] 左[${this.wingmanStats.weaponL.name}] 肩[${this.wingmanStats.shoulder.name}]`,
            0
          );
        }
      }
      this.activePlugin.onMissionStart(this.createPluginContext());
      if (isDebugMode()) {
        const allySummary = this.isWingmanDisabled()
          ? `味方計:${this.allyUnits.length + 1}両(自機のみ / 僚機なし)`
          : `味方計:${this.allyUnits.length + 2}両(自機+僚機+随伴${this.allyUnits.length})`;
        debugLog(
          'MISSION',
          `作戦開始 [${this.activePlugin.modeName}] 戦区:${scenario.name} (${this.currentMapId}) / ${allySummary} / 予備サブ機:${this.spareWalkerCount}機 / 敵:${this.enemies.length}両`,
          0
        );
      }
      this.setScreen('playing');
      return;
    }

    const chapter = getChapterByMapId(this.currentMapId);
    const cc = chapter.clearCondition;

    // Spawn mission-specific destructible structures (Ch 2 Relay Towers, Ch 3 Radar Core, Ch 5 Reactor Cores, Ch 6 Coastal Batteries)
    if (cc.destructibleTargets && cc.destructibleTargets.length > 0) {
      for (const tCfg of cc.destructibleTargets) {
        this.spawnDestructibleTarget(tCfg);
      }
    }

    // Spawn Allied Defense Objective (Ch 4 Transport "Gray Ark")
    if (cc.defenseConfig) {
      this.spawnDefenseTarget(cc.defenseConfig);
    }

    const overrideMap = new Map<number, EnemyVariantId>();
    for (const ov of chapter.enemyOverrides) {
      overrideMap.set(ov.spawnIndex, ov.variantId);
    }

    const minSpawns = cc.missionType === 'defense' ? scenario.enemySpawns.length : Math.min(scenario.enemySpawns.length, 4);
    const activeSpawns = scenario.enemySpawns.slice(0, Math.max(minSpawns, scenario.enemySpawns.length - skipPatrolCount));
    for (let idx = 0; idx < activeSpawns.length; idx++) {
      const [ax, az, bx, bz, role] = activeSpawns[idx];
      const variantId = overrideMap.get(idx);
      const effRole = variantId ? getEnemyVariant(variantId).baseRole : role;
      this.spawnEnemy(ax, az, bx, bz, effRole, cc.missionType === 'defense', variantId);
    }

    for (let i = 0; i < ambushRoles.length; i++) {
      const [baseX, baseZ] = scenario.ambushSpots[i % scenario.ambushSpots.length];
      const ringOffset = Math.floor(i / scenario.ambushSpots.length) * 14;
      const ax = baseX + (i % 2 === 0 ? ringOffset : -ringOffset);
      const az = baseZ - ringOffset * 0.6;
      const spec = ambushRoles[i];
      this.spawnEnemy(ax, az, ax + 14, az - 14, spec.role, spec.alerted);
    }

    if (outcomes.length > 0) {
      const summary = outcomes.map((o) => `${o.name}:${o.success ? '成功' : '露見'}`).join(' / ');
      const anyFailed = outcomes.some((o) => !o.success);
      this.prepChatterPending = anyFailed ? 'prep_fail' : 'prep_success';
      this.prepChatterDelayTimer = 7.5;
      this.emitStoryRadio(
        chapter.radioStart.speaker,
        `【${chapter.chapterTitle}】工作結果 → ${summary}。${chapter.radioStart.text}`,
        chapter.radioStart.text,
        chapter.radioStart.voiceId
      );
    } else {
      this.emitStoryRadio(chapter.radioStart.speaker, chapter.radioStart.text, undefined, chapter.radioStart.voiceId);
    }

    if (isDebugMode()) {
      const prepStr = outcomes.length > 0
        ? ` / 事前工作:${outcomes.map((o) => `${o.name}(${o.success ? '成功' : '露見'})`).join(',')}`
        : '';
      debugLog(
        'MISSION',
        `作戦開始 [戦記モード] 第${chapter.chapterNum}章 ${scenario.name} (${this.currentMapId}) / 種別:${cc.missionTypeLabel} / 敵:${this.enemies.length}機${prepStr}`,
        0
      );
    }

    this.setScreen('playing');
  }

  private spawnDestructibleTarget(cfg: MissionTargetConfig): void {
    const safe = resolveCircleAABB(cfg.x, cfg.z, 5.2, this.world.colliders, this.world.mapLimit - 12);
    const baseY = this.getFloorHeightAt(safe.x, safe.z, Math.max(cfg.y, 12), 2.5);
    const group = new THREE.Group();
    group.position.set(safe.x, baseY, safe.z);

    const metalMat = new THREE.MeshStandardMaterial({
      color: cfg.kind === 'reactor' ? 0x2c3e4c : cfg.kind === 'battery' ? 0x3b3832 : 0x454a42,
      roughness: 0.72,
      metalness: 0.68,
    });
    const accentColor =
      cfg.kind === 'reactor'
        ? 0x4af0c8
        : cfg.kind === 'radar'
        ? 0xff8c33
        : cfg.kind === 'battery'
        ? 0xff5238
        : 0xffb238;
    const coreMat = new THREE.MeshBasicMaterial({ color: accentColor });

    // Armored base plinth
    const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.8, 2.2, 8), metalMat);
    baseMesh.position.y = 1.1;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // Central tower/core body
    const coreHeight = cfg.kind === 'relay' ? 8.5 : cfg.kind === 'radar' ? 7.2 : cfg.kind === 'reactor' ? 7.8 : 5.4;
    const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.1, coreHeight, 10), coreMat);
    coreMesh.position.y = 2.2 + coreHeight * 0.5;
    group.add(coreMesh);

    // Armored structural ribs around core
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.9, coreHeight + 1.0, 1.3), metalMat);
      rib.position.set(Math.cos(a) * 2.45, 2.2 + coreHeight * 0.5, Math.sin(a) * 2.45);
      rib.rotation.y = -a;
      rib.castShadow = true;
      group.add(rib);
    }

    // Rotating top assembly (radar dish / reactor ring / turret barrel)
    const spinGroup = new THREE.Group();
    spinGroup.position.y = 2.6 + coreHeight;
    if (cfg.kind === 'relay' || cfg.kind === 'radar') {
      const dish = new THREE.Mesh(new THREE.ConeGeometry(cfg.kind === 'radar' ? 3.8 : 2.6, 1.8, 10, 1, true), metalMat);
      dish.rotation.x = Math.PI * 0.35;
      dish.position.z = 0.8;
      spinGroup.add(dish);
      const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 8), coreMat);
      emitter.position.set(0, 0.4, 1.6);
      spinGroup.add(emitter);
    } else if (cfg.kind === 'reactor') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.35, 8, 20), coreMat);
      ring.rotation.x = Math.PI / 2;
      spinGroup.add(ring);
    } else {
      // Coastal battery twin barrels
      const turret = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 4.8), metalMat);
      spinGroup.add(turret);
      for (const ox of [-1.0, 1.0]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 6.2, 8), metalMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(ox, 0.2, 4.0);
        spinGroup.add(barrel);
      }
    }
    group.add(spinGroup);

    // Tall vertical target beacon beam
    const beaconGeo = new THREE.CylinderGeometry(0.45, 0.85, 52, 10, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    beaconMesh.position.y = 26;
    group.add(beaconMesh);

    // Floating HP bar
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 0.52),
      new THREE.MeshBasicMaterial({ color: 0x111510, side: THREE.DoubleSide })
    );
    hpBg.position.y = coreHeight + 5.6;
    group.add(hpBg);
    const hpBarMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 0.38),
      new THREE.MeshBasicMaterial({ color: accentColor, side: THREE.DoubleSide })
    );
    hpBarMesh.position.set(0, coreHeight + 5.6, 0.04);
    group.add(hpBarMesh);

    this.scene.add(group);
    this.destructibleTargets.push({
      id: cfg.id,
      label: cfg.label,
      kind: cfg.kind,
      x: safe.x,
      y: baseY,
      z: safe.z,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      radius: 4.8,
      height: coreHeight + 3.5,
      bounty: cfg.bounty,
      alive: true,
      group,
      coreMesh,
      spinMesh: spinGroup,
      hpBarMesh,
      beaconMesh,
    });
  }

  private spawnDefenseTarget(cfg: DefenseMissionConfig): void {
    const safe = resolveCircleAABB(cfg.x, cfg.z, 7.0, this.world.colliders, this.world.mapLimit - 16);
    const baseY = this.getFloorHeightAt(safe.x, safe.z, 4, 2.5);
    const group = new THREE.Group();
    group.position.set(safe.x, baseY, safe.z);

    const hullMat = new THREE.MeshStandardMaterial({ color: 0x3b525c, roughness: 0.62, metalness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x243038, roughness: 0.78, metalness: 0.72 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x4af0c8 });

    // Armored VTOL Transport Hull ("Gray Ark")
    const hull = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 13.5), hullMat);
    hull.position.y = 2.6;
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Cockpit nose & canopy
    const nose = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 3.6), trimMat);
    nose.position.set(0, 2.4, -7.8);
    group.add(nose);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.1, 1.8), glowMat);
    canopy.position.set(0, 3.2, -8.8);
    group.add(canopy);

    // Twin side VTOL thruster pods
    for (const sx of [-4.8, 4.8]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 5.4, 10), trimMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(sx, 3.4, 0.8);
      pod.castShadow = true;
      group.add(pod);
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 0.8, 10), glowMat);
      jet.position.set(sx, 1.2, 0.8);
      group.add(jet);
    }

    // Perimeter defense ring on ground
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(11.5, 12.6, 48),
      new THREE.MeshBasicMaterial({ color: 0x4af0c8, side: THREE.DoubleSide, transparent: true, opacity: 0.68 })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.16;
    group.add(ringMesh);

    const beaconMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.9, 44, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x4af0c8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    beaconMesh.position.y = 22;
    group.add(beaconMesh);

    const hpBarMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 0.5),
      new THREE.MeshBasicMaterial({ color: 0x4af0c8, side: THREE.DoubleSide })
    );
    hpBarMesh.position.set(0, 7.6, 0);
    group.add(hpBarMesh);

    this.scene.add(group);
    this.defenseTarget = {
      label: cfg.label,
      x: safe.x,
      y: baseY,
      z: safe.z,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      radius: 7.2,
      height: 5.5,
      alive: true,
      group,
      hpBarMesh,
      ringMesh,
      beaconMesh,
      timeLeft: cfg.durationSec,
      totalDuration: cfg.durationSec,
      waveIndex: 1,
      totalWaves: cfg.waves.length,
      config: cfg,
      spawnedWaves: new Set<number>([0]),
      underAttackWarnCd: 0,
    };
  }

  private damageDestructibleTarget(t: DestructibleTarget, amount: number, hitX: number, hitZ: number): void {
    if (!t.alive) return;
    t.hp = Math.max(0, t.hp - amount);
    this.hitMarkerTimer = 0.22;
    this.hitMarkerKill = t.hp <= 0;
    this.audio.playMetalImpact(true);
    this.spawnSparks(hitX, t.y + 4.0, hitZ, 0xffaa44, 9);
    t.hpBarMesh.scale.x = Math.max(0.01, t.hp / t.maxHp);

    if (t.hp <= 0) {
      t.alive = false;
      this.targetsDestroyed++;
      this.lootValue += t.bounty;
      this.raiseAlert(16);
      this.scene.remove(t.group);
      this.audio.playExplosion();
      this.spawnBlastEffect(t.x, t.y + 4.5, t.z, 9.5, 'explosive');
      this.spawnShockwave(t.x, t.y + 4.0, t.z, 14.0, 0xff9d3b);
      this.spawnWalkerDebris(t.x, t.y + 2.0, t.z, 0x3b3e42, true);
      this.camShake = Math.max(this.camShake, 0.45);

      const remaining = this.destructibleTargets.filter((dt) => dt.alive).length;
      if (remaining > 0) {
        const spoken = this.tryEmitCombatRadio(
          'target_destroyed',
          { force: true },
          `（${t.label}撃破 +${t.bounty} CR / 残り${remaining}基）`
        );
        if (!spoken) {
          this.hud.setRadioMessage(
            `サラ「『${t.label}』を破壊！（+${t.bounty} CR） 残りの目標はあと${remaining}基よ！」`
          );
        }
      } else if (this.getActiveBattleMode() === 'story') {
        const ch = getChapterByMapId(this.currentMapId);
        this.emitStoryRadio(ch.radioIntel.speaker, ch.radioIntel.text, undefined, ch.radioIntel.voiceId);
      } else {
        this.hud.setRadioMessage(`システム「目標『${t.label}』を破壊完了！」`);
      }
    }
  }

  private damageDefenseTarget(amount: number, hitX: number, hitZ: number): void {
    const def = this.defenseTarget;
    if (!def || !def.alive || this.missionClearedAwaitingProceed || this.missionClearTimer > 0) return;
    def.hp = Math.max(0, def.hp - amount);
    this.spawnSparks(hitX, def.y + 3.0, hitZ, 0xff8040, 6);
    const ratio = Math.max(0.01, def.hp / def.maxHp);
    def.hpBarMesh.scale.x = ratio;
    (def.hpBarMesh.material as THREE.MeshBasicMaterial).color.setHex(
      ratio > 0.5 ? 0x4af0c8 : ratio > 0.25 ? 0xf0b252 : 0xff4b38
    );

    if (def.underAttackWarnCd <= 0 && def.hp > 0) {
      def.underAttackWarnCd = ratio <= 0.35 ? 7.5 : 8.5;
      this.audio.playAlarm(ratio <= 0.35 ? 580 : 460);
      const cat: RadioChatterCategory = ratio <= 0.35 ? 'defense_critical' : 'defense_warn';
      const spoken = this.tryEmitCombatRadio(
        cat,
        { ignoreGlobalCooldown: ratio <= 0.35 },
        `（${def.label} 残存耐久 ${Math.round(ratio * 100)}%）`
      );
      if (!spoken) {
        this.hud.setRadioMessage(
          `警告「${def.label}が被弾中！（残存耐久 ${Math.round(ratio * 100)}%） 敵機を迎撃せよ！」`
        );
      }
    }

    if (def.hp <= 0) {
      def.alive = false;
      this.scene.remove(def.group);
      this.audio.playExplosion();
      this.spawnBlastEffect(def.x, def.y + 3.5, def.z, 12.0, 'explosive');
      this.spawnWalkerDebris(def.x, def.y + 2.0, def.z, 0x3b525c, true);
      this.triggerDefeatSequence(`${def.label}が撃破された`);
    }
  }

  private resetWalker(u: WalkerUnit, x: number, z: number): void {
    const st = this.getUnitStats(u);
    u.x = x;
    u.y = 0;
    u.z = z;
    u.yaw = 0;
    u.vx = 0;
    u.vy = 0;
    u.vz = 0;
    u.grounded = true;
    u.coyoteTimer = 0;
    u.flying = false;
    u.dashing = false;
    u.sprinting = false;
    u.wasDashing = false;
    u.armor = { head: 100, arms: 100, torso: 100, legs: 100 };
    u.alive = true;
    u.maxFuel = st.maxFuel;
    u.fuel = st.maxFuel;
    u.heat = 0;
    u.handR = this.makeHandState(st.weaponRSpec, st.ammoCapMult);
    u.handL = this.makeHandState(st.weaponLSpec, st.ammoCapMult);
    restoreWalkerHandWeapons(u.rig);
    u.shoulderCharges = st.shoulderSpec.maxCharges;
    u.shoulderCooldown = 0;
    u.packCharges = st.backpackSpec.maxCharges;
    u.packCooldown = 0;
    u.dashTimer = 0;
    u.dashCooldown = 0;
    u.shotDashTimer = 0;
    u.shotDashCooldown = 0;
    u.shotDashDirX = 0;
    u.shotDashDirZ = 0;
    u.shotDashSpeed = 0;
    u.skillCooldown = 0;
    u.overdriveTimer = 0;
    u.skillReadyFlashTimer = 0;
    u.rig.root.visible = true;
    u.rig.root.position.set(x, 0, z);
    u.rig.root.rotation.set(0, 0, 0);
  }

  private pickBalancedEnemyGender(): PilotGender {
    if (this.enemyGenderBag.length === 0) {
      this.enemyGenderBag = Math.random() < 0.5 ? ['male', 'female'] : ['female', 'male'];
    }
    return this.enemyGenderBag.pop()!;
  }

  private spawnEnemy(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    role: EnemyRole,
    alertedImmediately = false,
    variantId?: EnemyVariantId,
    override?: EnemySpawnOverride
  ): void {
    if (!this.models) return;
    const variant = variantId ? getEnemyVariant(variantId) : undefined;
    const isHeavy = role === 'heavy' || Boolean(variant?.isAce) || Boolean(override?.isArenaBoss);
    const useCustomChassis = Boolean(override?.customLoadout);
    const tmpl = useCustomChassis ? this.models.playerWalker : getModelForArchetype(this.models, role);
    const tintMap: Record<EnemyRole, { armorTint: number; accentTint: number; visorColor: number }> = {
      trooper:   { armorTint: 0x4b4844, accentTint: 0x824432, visorColor: 0xff3b28 },
      recon:     { armorTint: 0x4e5e68, accentTint: 0x2e8294, visorColor: 0xff42b8 },
      sniper:    { armorTint: 0x3b443a, accentTint: 0x998038, visorColor: 0xffd23a },
      artillery: { armorTint: 0x615238, accentTint: 0xa65f29, visorColor: 0xff8c2b },
      bruiser:   { armorTint: 0x663430, accentTint: 0x302b2c, visorColor: 0xff2820 },
      heavy:     { armorTint: 0x323338, accentTint: 0xb85e24, visorColor: 0xff4518 },
      tank:      { armorTint: 0x525846, accentTint: 0x9e7434, visorColor: 0xff6228 },
    };
    const baseTint = variant
      ? { armorTint: variant.armorTint, accentTint: variant.accentTint, visorColor: variant.visorColor }
      : tintMap[role];
    const chosenTint = {
      armorTint: override?.armorTint ?? baseTint.armorTint,
      accentTint: override?.accentTint ?? baseTint.accentTint,
      visorColor: override?.visorColor ?? baseTint.visorColor,
    };
    const rig = createRigFromTemplate(tmpl, this.world.rustedMetalTex, chosenTint);
    if (override?.customLoadout) {
      const customStats = computeWalkerStats(override.customLoadout);
      applyWalkerVisualCustomization(rig, customStats, chosenTint);
    }
    const tier: EnemyTier = override?.isArenaBoss
      ? 'ace'
      : variant?.tier ?? (role === 'trooper' || role === 'tank' ? 'grunt' : 'specialist');
    if ((tier === 'ace' || tier === 'elite') && !useCustomChassis) {
      attachEnemyAceVisuals(rig, {
        accentColor: chosenTint.accentTint,
        glowColor: chosenTint.visorColor,
        meleeBladeColor: variant?.meleeBladeColor,
        isAce: tier === 'ace',
      });
    }
    const safeSpawn = resolveCircleAABB(ax, az, isHeavy || role === 'tank' ? 2.6 : 2.1, this.world.colliders, this.world.mapLimit - 6);
    const sx = safeSpawn.x;
    const sz = safeSpawn.z;
    rig.root.position.set(sx, 0, sz);
    const vScale = override?.scaleMult ?? variant?.scaleMult ?? 1.0;
    if (role === 'heavy') {
      rig.root.scale.set(1.24 * vScale, 1.18 * vScale, 1.24 * vScale);
    } else if (role === 'bruiser') {
      rig.root.scale.set(1.10 * vScale, 1.06 * vScale, 1.10 * vScale);
    } else if (role === 'recon') {
      rig.root.scale.set(0.92 * vScale, 0.96 * vScale, 0.92 * vScale);
    } else if (vScale !== 1.0) {
      rig.root.scale.setScalar(vScale);
    }

    const isAceBar = Boolean(variant?.isAce || override?.isArenaBoss);
    const barWidth = isAceBar ? 5.6 : tier === 'elite' ? 4.6 : isHeavy ? 4.4 : role === 'bruiser' ? 3.8 : role === 'tank' ? 3.4 : 3.2;
    const barGeo = new THREE.PlaneGeometry(barWidth, isAceBar ? 0.52 : tier === 'elite' ? 0.42 : 0.34);
    const barColor = isAceBar
      ? 0xffd24c
      : tier === 'elite'
      ? 0x67f0ff
      : isHeavy
      ? 0xff9d3b
      : role === 'sniper'
      ? 0xffe04a
      : role === 'recon'
      ? 0xff52c8
      : role === 'artillery'
      ? 0xff7832
      : role === 'tank'
      ? 0xeb9238
      : 0xd95241;
    const barMat = new THREE.MeshBasicMaterial({ color: barColor, side: THREE.DoubleSide });
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(0, role === 'tank' ? 4.8 : isHeavy ? 8.6 : 7.4, 0);
    rig.root.add(bar);

    // Floating loot-haul indicator diamond (lights up gold when carrying loot, magenta when extracting!)
    const lootIndicatorMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd24c })
    );
    lootIndicatorMesh.position.set(0, role === 'tank' ? 5.8 : isHeavy ? 9.8 : 8.5, 0);
    lootIndicatorMesh.visible = false;
    rig.root.add(lootIndicatorMesh);

    this.scene.add(rig.root);

    const chapterNum = getChapterByMapId(this.currentMapId).chapterNum;
    const enemyPilot = buildEnemyPilotProfile({
      tier,
      role,
      variantId,
      chapterNum,
      levelOverride: override?.pilotLevel,
    });
    const pilotBonuses = computePilotBonuses(enemyPilot);

    // Arena-only Player-Parity: compute exact part-based stats (HP, 5-type defense, mobility, weapons, heat, reload, limbs)
    const arenaParity: ArenaParityState | undefined =
      override?.isArenaBoss && override?.customLoadout
        ? createArenaParityState(
            override.customLoadout,
            enemyPilot,
            override.arenaPersonaId ?? 'cunning_tactical',
            override.arenaRank ?? 50
          )
        : undefined;

    // Clear HP differentiation: Legacy Tanks (62) < Grunts (88) < Specialists (95-275) < Elites (1.3-1.65x) < Named Aces (340-920 HP)
    // In Arena Mode, use exact part-based torso HP from arenaParity.stats with ZERO arbitrary role multipliers.
    const baseHp = role === 'heavy'
      ? 275
      : role === 'bruiser'
      ? 175
      : role === 'artillery'
      ? 145
      : role === 'sniper'
      ? 95
      : role === 'recon'
      ? 95
      : role === 'tank'
      ? 62
      : 88;
    const maxHp = arenaParity
      ? getArenaMaxTorsoHp(arenaParity.stats)
      : Math.max(30, Math.round(baseHp * (variant?.hpMult ?? 1.0) * (override?.hpMult ?? 1.0)));

    // Scaled up baseline speeds to match player's pacing, modulated by pilot mobilityControl & trait
    const roleBaseSpeed =
      role === 'recon'
        ? 19.5
        : role === 'bruiser'
        ? 16.5
        : role === 'sniper'
        ? 14.5
        : role === 'trooper'
        ? 13.5
        : role === 'artillery'
        ? 12.5
        : role === 'tank'
        ? 7.8
        : 11.5;
    const speed = arenaParity
      ? 21.5 * arenaParity.stats.speedMult
      : (variant?.baseSpeedOverride ?? roleBaseSpeed) *
        (variant?.speedMult ?? 1.0) *
        (override?.speedMult ?? 1.0) *
        pilotBonuses.moveSpeedMult;

    const baseDefense: DefenseProfile =
      role === 'heavy'
        ? { ballistic: 158, explosive: 132, laser: 88, piercing: 118, blunt: 148 }
        : role === 'bruiser'
        ? { ballistic: 142, explosive: 118, laser: 98, piercing: 122, blunt: 138 }
        : role === 'recon'
        ? { ballistic: 85, explosive: 88, laser: 128, piercing: 82, blunt: 80 }
        : role === 'sniper'
        ? { ballistic: 92, explosive: 90, laser: 120, piercing: 88, blunt: 84 }
        : role === 'artillery'
        ? { ballistic: 112, explosive: 128, laser: 94, piercing: 95, blunt: 108 }
        : role === 'tank'
        ? { ballistic: 98, explosive: 72, laser: 78, piercing: 74, blunt: 76 }
        : { ballistic: 88, explosive: 86, laser: 90, piercing: 86, blunt: 86 };
    // Apply pilot's armorHandling & trait flat defense bonus directly (identical to player computeWalkerStats)
    const defBonus = pilotBonuses.defenseFlatBonus;
    const defense: DefenseProfile = arenaParity
      ? { ...arenaParity.stats.totalDef }
      : {
          ballistic: Math.round(baseDefense.ballistic + defBonus),
          explosive: Math.round(baseDefense.explosive + defBonus),
          laser: Math.round(baseDefense.laser + defBonus),
          piercing: Math.round(baseDefense.piercing + defBonus),
          blunt: Math.round(baseDefense.blunt + defBonus),
        };

    const aceAggroMult = this.prepAceAggroBoost && (variant?.isAce || role === 'heavy') ? 1.24 : 1.0;
    const detectBase = arenaParity
      ? 90 + arenaParity.stats.radarBonus
      : ((role === 'sniper' ? 105 : role === 'tank' ? 92 : role === 'artillery' ? 88 : role === 'recon' ? 76 : isHeavy ? 68 : 60) +
          pilotBonuses.radarBonus) *
        aceAggroMult;
    const id = this.nextEntityId++;
    const pPos = this.ready ? this.getPlayerPos() : { x: 0, z: 292 };

    const mob = ENEMY_MOBILITY[role];
    const fuelMult = variant?.fuelMult ?? (tier === 'ace' ? 1.35 : tier === 'elite' ? 1.12 : 1.0);
    const maxFuel = arenaParity
      ? arenaParity.stats.maxFuel
      : Math.round(mob.maxFuel * fuelMult * (pilotBonuses.overheatLimit / 95));
    const fuelRegen = mob.fuelRegen * pilotBonuses.coolingMult;
    const dashSpeedMult = arenaParity
      ? arenaParity.stats.dashMult
      : (variant?.dashSpeedMult ?? mob.dashSpeedMult) * pilotBonuses.dashSpeedMult;
    const dashCdMult =
      (override?.dashCdMult ?? variant?.dashCdMult ?? (tier === 'grunt' ? 1.15 : 1.0)) * pilotBonuses.dashHeatMult;
    const flightCdMult =
      (override?.flightCdMult ?? variant?.flightCdMult ?? (tier === 'grunt' ? 1.2 : 1.0)) /
      Math.sqrt(pilotBonuses.coolingMult);
    const flightDurMult = variant?.flightDurMult ?? 1.0;
    const maxAlt = arenaParity
      ? arenaParity.stats.locomotion === 'hover'
        ? 38.0
        : arenaParity.stats.locomotion === 'tank'
        ? 24.0
        : 32.0
      : variant?.maxAltOverride ?? mob.maxAlt;
    const fireRateMult = arenaParity
      ? 1.0
      : (override?.fireRateMult ?? variant?.fireRateMult ?? (tier === 'grunt' ? 1.15 : 1.0)) *
        pilotBonuses.ordnanceCooldownMult;
    const damageMult = arenaParity
      ? 1.0
      : (variant?.damageMult ?? (tier === 'grunt' ? 0.88 : 1.0)) *
        pilotBonuses.rangedDamageMult *
        (override?.damageMult ?? 1.0);
    const spreadMult = arenaParity
      ? arenaParity.skill.aimErrorMult
      : (override?.spreadMult ?? variant?.spreadMult ?? (tier === 'grunt' ? 1.32 : 1.0)) *
        pilotBonuses.rangedSpreadMult;
    const leadFactor = arenaParity
      ? arenaParity.skill.leadAccuracy
      : override?.leadFactor ??
        variant?.leadFactor ??
        (role === 'trooper'
          ? 0.16
          : role === 'tank'
          ? 0.22
          : role === 'sniper'
          ? 0.65
          : role === 'recon'
          ? 0.48
          : role === 'bruiser'
          ? 0.42
          : 0.45);
    const reactionDelay = arenaParity
      ? arenaParity.skill.reactionDelay
      : override?.reactionDelay ??
        variant?.reactionDelay ??
        (role === 'trooper' ? 0.48 : role === 'tank' ? 0.38 : role === 'recon' ? 0.18 : role === 'sniper' ? 0.2 : 0.28);
    const aggression =
      (override?.aggression ??
        variant?.aggression ??
        (role === 'trooper' ? 0.7 : role === 'tank' ? 0.88 : role === 'bruiser' || role === 'recon' ? 1.1 : 0.95)) *
      aceAggroMult;
    const comboStyle: AceComboStyle = override?.comboStyle ?? variant?.comboStyle ?? 'none';
    const exhaustColor = variant?.exhaustColor ?? mob.exhaustColor;

    const startY = this.getFloorHeightAt(sx, sz, 0.5, isHeavy ? 2.4 : 1.95);
    rig.root.position.set(sx, startY, sz);

    const startHpMult = arenaParity ? 1.0 : this.prepEnemyHpMult * (variant?.isAce ? this.prepAceHpMult : 1.0);
    const startHp = Math.max(25, Math.round(maxHp * startHpMult));
    if (startHp < maxHp) {
      bar.scale.x = Math.max(0.05, startHp / Math.max(1, maxHp));
    }

    const lootThreshold =
      role === 'recon' ? 620 : role === 'sniper' ? 680 : role === 'heavy' ? 920 : 740;
    const startScavenging = !alertedImmediately && !variant?.isAce && !override?.isArenaBoss && id % 2 === 1;
    const pilotGender: PilotGender = override?.pilotGender ?? variant?.pilotGender ?? this.pickBalancedEnemyGender();
    const callsignPool = ENEMY_PILOT_CALLSIGNS[pilotGender];
    const pilotCallsign = override?.customLabel
      ? override.customLabel.replace(/^★/, '')
      : variant?.isAce
      ? variant.displayName.replace(/^★/, '')
      : callsignPool[id % callsignPool.length];

    this.enemies.push({
      id,
      role,
      tier,
      pilotGender,
      pilotCallsign,
      pilotProfile: enemyPilot,
      pilotBonuses,
      x: sx,
      y: startY,
      z: sz,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      moveYaw: 0,
      grounded: true,
      dashing: false,
      flying: false,
      fuel: maxFuel,
      maxFuel,
      fuelRegen,
      dashSpeedMult,
      dashCdMult,
      flightCdMult,
      flightDurMult,
      maxAlt,
      dashTimer: 0,
      dashCooldown: (0.6 + Math.random() * 1.1) * dashCdMult,
      dashDirX: 0,
      dashDirZ: 0,
      flightTimer: 0,
      flightCooldown: (1.2 + Math.random() * 1.8) * flightCdMult,
      flightTargetAlt: 0,
      fxTimer: 0,
      recentDamage: 0,
      hp: startHp,
      maxHp,
      defense,
      alive: true,
      patrolA: { x: sx, z: sz },
      patrolB: { x: bx, z: bz },
      toB: true,
      alerted: alertedImmediately,
      lastKnownX: pPos.x,
      lastKnownZ: pPos.z,
      hasLastKnown: alertedImmediately,
      investigateTimer: alertedImmediately ? 12 : 0,
      aiState: alertedImmediately ? (role === 'recon' ? 'flank' : 'advance') : startScavenging ? 'scavenge' : 'patrol',
      aiStateTimer: startScavenging ? 2.5 : 8.0 + (id % 5) * 4.5,
      aiStateHoldTimer: 0,
      losLostTimer: 0,
      flankDir: id % 2 === 0 ? 1 : -1,
      burstLeft: 0,
      fireCooldown: (0.45 + Math.random() * 0.65) * fireRateMult,
      fireRateMult,
      damageMult,
      spreadMult,
      leadFactor,
      reactionDelay,
      evadeReactTimer: 0,
      aggression,
      comboStyle,
      comboCooldown: tier === 'ace' ? 3.0 + Math.random() * 2.0 : 99,
      meleeCharging: false,
      meleeChargeTimer: 0,
      meleeCooldown: 0,
      meleeBladeColor: variant?.meleeBladeColor,
      exhaustColor,
      speed,
      detectRange: detectBase * this.enemyAlertMult,
      targetLootId: null,
      lootTimer: 0,
      carriedLootValue: 0,
      carriedIntel: 0,
      carriedParts: [],
      extractGoal: null,
      extractProgress: 0,
      extractAnnounced: false,
      lootThreshold,
      extracted: false,
      rig,
      hpBarMesh: bar,
      lootIndicatorMesh,
      variantId,
      customLabel: override?.customLabel ?? variant?.displayName,
      isAce: Boolean(variant?.isAce || override?.isArenaBoss),
      spotAnnounced: Boolean(override?.suppressVariantDialogue),
      suppressVariantDialogue: Boolean(override?.suppressVariantDialogue),
      empStunTimer: 0,
      empSlowTimer: 0,
      arenaParity,
    });
  }

  private raiseAlert(amount: number): void {
    if (this.activePlugin?.disableStoryPursuit) return;
    this.alertLevel = Math.min(100, this.alertLevel + amount);
    if (!this.pursuitTriggered && this.alertLevel >= this.prepPursuitThreshold) {
      this.activatePursuitZone();
    }
  }

  private activatePursuitZone(): void {
    if (this.activePlugin?.disableStoryPursuit) return;
    this.pursuitTriggered = true;
    const pPos = this.getPlayerPos();
    const px = Math.max(-260, Math.min(260, pPos.x * 0.6));
    const pz = Math.max(-230, Math.min(160, pPos.z - 84));
    const radius = 42;

    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius - 1.1, radius, 48),
      new THREE.MeshBasicMaterial({ color: 0xff3b28, side: THREE.DoubleSide, transparent: true, opacity: 0.52 })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(px, 0.12, pz);
    this.scene.add(ringMesh);

    const beaconMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.5, 48, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff3b28, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })
    );
    beaconMesh.position.set(px, 24, pz);
    this.scene.add(beaconMesh);

    const light = new THREE.PointLight(0xff3b28, 65, 65, 1.4);
    light.position.set(px, 9, pz);
    this.scene.add(light);

    this.pursuitZone = { x: px, z: pz, radius, ringMesh, beaconMesh, light };
    this.audio.playExtractionSiren();
    this.audio.playPursuitStinger();

    // Scale Pursuit Squad based on sabotage outcomes
    const spawnOffsets: Array<[number, number, EnemyRole]> =
      this.prepPursuitExtraUnits < 0
        ? [
            [0, -6, 'heavy'],
            [-12, 6, 'recon'],
          ]
        : this.prepPursuitExtraUnits > 0
        ? [
            [0, -6, 'heavy'],
            [-12, 6, 'recon'],
            [12, 6, 'bruiser'],
            [0, 14, 'sniper'],
          ]
        : [
            [0, -6, 'heavy'],
            [-12, 6, 'recon'],
            [12, 6, 'bruiser'],
          ];
    const squadDesc =
      spawnOffsets.length >= 4
        ? '重装甲・近接・斥候・狙撃の増強追撃小隊(4機)'
        : spawnOffsets.length <= 2
        ? '工作により弱体化した追撃部隊(2機)'
        : '重装甲・近接・斥候の混成追撃部隊(3機)';
    const spoken = this.tryEmitCombatRadio('pursuit', { ignoreGlobalCooldown: true }, `（${squadDesc}）`);
    if (!spoken) {
      this.hud.setRadioMessage(`警告「警戒度が限界を突破！ 追撃エリア展開――${squadDesc}が接近中！」`);
    }

    for (const [ox, oz, role] of spawnOffsets) {
      const safe = resolveCircleAABB(px + ox, pz + oz, 2.4, this.world.colliders, this.world.mapLimit - 8);
      this.spawnEnemy(safe.x, safe.z, pPos.x, pPos.z, role, true);
    }
  }

  private bindInput(): void {
    document.getElementById('arena-intro-overlay')?.addEventListener('pointerdown', (e) => {
      if (!this.arenaIntroActive || this.screen !== 'playing' || this.paused) return;
      if (this.arenaIntroElapsed < 0.2) return;
      e.preventDefault();
      this.dismissArenaIntro();
    });

    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'playing' || this.paused) return;
      if (this.arenaIntroActive) {
        if (!e.repeat && this.arenaIntroElapsed >= 0.2) {
          e.preventDefault();
          this.dismissArenaIntro();
        }
        return;
      }
      const code = e.code;
      const wasDown = this.keys.has(code);
      this.keys.add(code);

      // Double-tap movement key detection for short-distance emergency thruster dodge (ショットダッシュ)
      if (!e.repeat && !wasDown) {
        let tapDir: 'fwd' | 'back' | 'left' | 'right' | null = null;
        let tapFwd = 0;
        let tapStrafe = 0;
        if (code === 'KeyW' || code === 'ArrowUp') {
          tapDir = 'fwd';
          tapFwd = 1;
        } else if (code === 'KeyS' || code === 'ArrowDown') {
          tapDir = 'back';
          tapFwd = -1;
        } else if (code === 'KeyA') {
          tapDir = 'left';
          tapStrafe = -1;
        } else if (code === 'KeyD') {
          tapDir = 'right';
          tapStrafe = 1;
        }
        if (tapDir !== null) {
          const nowMs = performance.now();
          if (this.lastMoveTapDir === tapDir && nowMs - this.lastMoveTapTime <= this.doubleTapWindowMs) {
            this.lastMoveTapDir = null;
            this.lastMoveTapTime = 0;
            this.triggerShotDash(tapFwd, tapStrafe);
          } else {
            this.lastMoveTapDir = tapDir;
            this.lastMoveTapTime = nowMs;
          }
        }
      }

      if (this.activePlugin?.onKeyDown && this.activePlugin.onKeyDown(this.createPluginContext(), code, e.repeat)) {
        e.preventDefault();
        return;
      }

      if (code === 'Tab' || code === 'KeyC') {
        e.preventDefault();
        this.switchControlUnit();
      } else if (code === 'Digit1') {
        this.setWingmanOrder('cover');
      } else if (code === 'Digit2') {
        this.setWingmanOrder('follow');
      } else if (code === 'Digit3') {
        this.setWingmanOrder('decoy');
      } else if (code === 'Digit4') {
        this.commandWingmanMoveToAim();
      } else if (code === 'Digit5') {
        this.setWingmanOrder('hold');
      } else if (code === 'KeyG') {
        this.triggerShoulderWeapon();
      } else if (code === 'KeyQ') {
        this.triggerBackpackOrMine();
      } else if (code === 'KeyX' && !e.repeat) {
        this.triggerActiveSkill();
      } else if (code === 'KeyR') {
        this.startReload();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        // Thruster Dash is handled continuously in updatePlayerWalker while Shift is held;
        // on-foot pilot keeps a quick evade dash on press.
        if (this.activeUnit === 'pilot' && !e.repeat) {
          this.triggerPilotDash();
        }
      } else if (code === 'AltLeft' || code === 'AltRight') {
        e.preventDefault();
        if (!e.repeat && this.activeUnit !== 'pilot') {
          this.normalDashMode = !this.normalDashMode;
          this.audio.playUiClick();
        }
      } else if (code === 'Space') {
        e.preventDefault();
        if (!e.repeat && !this.missionClearedAwaitingProceed) {
          this.triggerJump();
        }
      } else if (code === 'Enter' || code === 'NumpadEnter') {
        if (this.missionClearedAwaitingProceed) {
          e.preventDefault();
        }
      } else if (code === 'KeyE' && !e.repeat) {
        if (this.tryQuickInteract()) {
          this.eConsumedByInteract = true;
          this.ejectHoldTimer = 0;
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'AltLeft' || e.code === 'AltRight') {
        e.preventDefault();
      }
      this.keys.delete(e.code);
      if (e.code === 'KeyE') {
        this.ejectHoldTimer = 0;
        this.eConsumedByInteract = false;
      }
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.firingR = false;
      this.firingL = false;
      this.missionClearPointerHeld = false;
      this.lastMoveTapDir = null;
      this.lastMoveTapTime = 0;
    });

    const elMissionClearHold = document.getElementById('mission-clear-hold');
    if (elMissionClearHold) {
      elMissionClearHold.addEventListener('pointerdown', (e) => {
        if (this.screen !== 'playing' || this.paused || !this.missionClearedAwaitingProceed) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        this.audio.unlock();
        this.missionClearPointerHeld = true;
      });
      const releaseMissionClearPointer = () => {
        this.missionClearPointerHeld = false;
      };
      elMissionClearHold.addEventListener('pointerup', releaseMissionClearPointer);
      elMissionClearHold.addEventListener('pointercancel', releaseMissionClearPointer);
      elMissionClearHold.addEventListener('pointerleave', releaseMissionClearPointer);
    }

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.screen !== 'playing' || this.paused) return;
      this.audio.unlock();
      if (this.activePlugin?.onMouseDown && this.activePlugin.onMouseDown(this.createPluginContext(), e.button)) {
        e.preventDefault();
        return;
      }
      if (e.button === 0) {
        this.firingR = true;
        if (!this.pointerLocked && this.canvas.isConnected && this.canvas.requestPointerLock) {
          try {
            Promise.resolve(this.canvas.requestPointerLock()).catch(() => {});
          } catch {
            // Pointer lock may be blocked in headless contexts
          }
        }
      } else if (e.button === 2) {
        this.firingL = true;
      } else if (e.button === 1) {
        e.preventDefault();
        this.triggerShoulderWeapon();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.firingR = false;
        this.missionClearPointerHeld = false;
      }
      if (e.button === 2) this.firingL = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.screen !== 'playing' || this.paused) return;
      if (this.pointerLocked) {
        this.camYaw -= e.movementX * 0.0028 * this.mouseSensitivity;
        // Wide vertical pitch range [-0.85..+1.15] so aerial walkers can smoothly aim & shoot down!
        this.camPitch = Math.max(-0.85, Math.min(1.15, this.camPitch + e.movementY * 0.0026 * this.mouseSensitivity));
      }
    });
  }

  private triggerShotDash(fwd: number, strafe: number): void {
    if (this.activeUnit === 'pilot') {
      this.triggerPilotDash();
      return;
    }
    const u = this.getControlledWalker();
    if (!u || !u.alive) return;
    if (u.shotDashCooldown > 0 || u.shotDashTimer > 0) return;

    const st = this.getUnitStats(u);
    if (u.heat >= st.overheatLimit) return;

    const len = Math.hypot(fwd, strafe) || 1;
    const nf = fwd / len;
    const ns = strafe / len;
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const dirX = -sinY * nf + cosY * ns;
    const dirZ = -cosY * nf - sinY * ns;

    // Explosive short-distance burst (~1.75x faster than sustained Shift thruster dash, immune to leg damage)
    const burstSpeed = 21.5 * st.speedMult * st.dashMult * 1.72 * (u.grounded ? 1.0 : 1.08);
    u.shotDashTimer = this.shotDashDuration;
    u.shotDashCooldown = this.shotDashCooldownSec;
    u.shotDashDirX = dirX;
    u.shotDashDirZ = dirZ;
    u.shotDashSpeed = burstSpeed;
    u.vx = dirX * burstSpeed * 1.15;
    u.vz = dirZ * burstSpeed * 1.15;

    // In mid-air, arrest downward fall slightly so air-dash feels crisp and horizontal
    if (!u.grounded && u.vy < 0) {
      u.vy = Math.max(u.vy * 0.25, -1.5);
    }

    // Consume quick burst of heat (no fuel cost)
    u.heat = Math.min(98, u.heat + 8.5 * st.dashHeatMult);
    this.shotDashFxTimer = 0;

    // Crisp audio + camera FOV kick, directional tilt & shake
    this.audio.playShotDash();
    this.camFovKick = Math.max(this.camFovKick, 8.0);
    if (ns !== 0) {
      this.camKickRoll = -ns * 0.055;
    } else if (nf !== 0) {
      this.camKickPitch = nf * 0.028;
    }
    this.camShake = Math.max(this.camShake, 0.14);

    // Explosive thruster burst ring & bright exhaust flash opposite the dodge vector
    const exhaustColor = st.locomotion === 'hover' ? 0x72f2ff : 0xffb84d;
    const bx = u.x - dirX * 1.8;
    const bz = u.z - dirZ * 1.8;
    this.spawnThrusterBurstRing(bx, u.y + 3.1, bz, 0x9cf7ff, 1.45);
    this.spawnSparks(bx, u.y + 3.1, bz, exhaustColor, 12);
    this.spawnSparks(bx, u.y + 3.1, bz, 0xffffff, 6);
    debugLogThrottled(
      'input_shot_dash',
      'INPUT',
      `ショットダッシュ発動 (${u.name} / 熱量:${Math.round(u.heat)}%)`,
      1500,
      this.elapsedSec
    );
  }

  public issueWingmanOrder(order: WingmanOrder): void {
    if (this.screen !== 'playing') return;
    if (this.isWingmanDisabled()) return;
    if (isDebugMode()) {
      debugLog('AI', `僚機指示変更: ${order}`, this.elapsedSec);
    }
    if (order === 'move') {
      this.commandWingmanMoveToAim();
    } else {
      this.setWingmanOrder(order);
    }
  }

  public switchControlUnit(): void {
    if (this.activeUnit === 'pilot') {
      const target = !this.isWingmanDisabled() && this.wingman.alive ? 'wingman' : this.lead.alive ? 'lead' : null;
      if (!target) {
        this.hud.setRadioMessage('システム「稼働中の味方ウォーカーが存在しない。歩兵状態で生存・任務続行せよ！」');
        this.audio.playAlarm(420);
        return;
      }
      const targetUnit = target === 'lead' ? this.lead : this.wingman;
      this.pilot.active = false;
      this.pilot.rig.root.visible = false;
      this.activeUnit = target;
      if (this.dismountedWalkerId === target) {
        this.dismountedWalkerId = null;
      }
      this.hud.resetSensorInterference();
      this.camYaw = targetUnit.yaw;
      this.audio.playUiClick();
      if (isDebugMode()) {
        debugLog('SYSTEM', `操縦機体切替: 歩兵 → ${targetUnit.name}`, this.elapsedSec);
      }
      this.hud.setRadioMessage(`システム「緊急合流――操縦権を ${targetUnit.name} へ切替！」`);
      return;
    }
    if (this.isWingmanDisabled()) {
      this.hud.setRadioMessage('システム「1対1決闘モード（僚機なし）のため機体切替不可。」');
      this.audio.playAlarm(420);
      return;
    }
    const target = this.activeUnit === 'lead' ? 'wingman' : 'lead';
    const targetUnit = target === 'lead' ? this.lead : this.wingman;
    if (!targetUnit.alive) {
      this.hud.setRadioMessage('システム「対象機体は大破しているため切替不可。」');
      this.audio.playAlarm(420);
      return;
    }
    const prev = this.getControlledWalker();
    if (prev) {
      prev.dashing = false;
      prev.flying = false;
      prev.shotDashTimer = 0;
    }
    this.lastMoveTapDir = null;
    this.lastMoveTapTime = 0;
    this.audio.setThrusterActive(false);
    this.activeUnit = target;
    if (this.dismountedWalkerId === target) {
      this.dismountedWalkerId = null;
    }
    this.hud.resetSensorInterference();
    this.camYaw = targetUnit.yaw;
    this.audio.playUiClick();
    if (isDebugMode()) {
      debugLog('SYSTEM', `操縦機体切替: ${prev?.name ?? '不明'} → ${targetUnit.name}`, this.elapsedSec);
    }
    this.hud.setRadioMessage(`システム「操縦権を ${targetUnit.name} へ切替。」`);
  }

  private setWingmanOrder(order: WingmanOrder): void {
    if (this.isWingmanDisabled()) return;
    this.wingmanOrder = order;
    if (order !== 'move') {
      this.wingmanWaypoint = null;
      if (this.waypointMesh) this.waypointMesh.visible = false;
    }
    this.audio.playUiClick();
    const msg =
      order === 'cover'
        ? '僚機「了解、援護射撃モードへ移行する！」'
        : order === 'follow'
        ? '僚機「了解、ぴったり追従する。」'
        : order === 'decoy'
        ? '僚機「了解、左翼へ展開して敵の注意を引く！」'
        : order === 'hold'
        ? '僚機「了解、現在位置で待機し周囲を警戒する。」'
        : '僚機「了解、指定ポイントへ移動する！」';
    this.hud.setRadioMessage(msg);
  }

  private commandWingmanMoveToAim(): void {
    if (this.isWingmanDisabled()) return;
    const pos = this.getPlayerPos();
    // Project aim point 24m ahead along camera horizontal heading
    const dist = Math.max(12, Math.min(44, 24 - this.camPitch * 22));
    const tx = pos.x - Math.sin(this.camYaw) * dist;
    const tz = pos.z - Math.cos(this.camYaw) * dist;
    const safe = resolveCircleAABB(tx, tz, 2.0, this.world.colliders, this.world.mapLimit);
    this.wingmanWaypoint = { x: safe.x, z: safe.z };
    if (this.waypointMesh) {
      this.waypointMesh.position.set(safe.x, 0, safe.z);
      this.waypointMesh.visible = true;
    }
    this.wingmanOrder = 'move';
    this.audio.playUiClick();
    this.hud.setRadioMessage('僚機「了解！ 指定ポイントへ急行し防衛態勢に入る！」');
  }

  private getControlledWalker(): WalkerUnit | null {
    if (this.activeUnit === 'lead') return this.lead;
    if (this.activeUnit === 'wingman') return this.wingman;
    return null;
  }

  private getParkedDismountedWalker(): WalkerUnit | null {
    if (!this.dismountedWalkerId) return null;
    const u = this.dismountedWalkerId === 'lead' ? this.lead : this.wingman;
    return u.alive ? u : null;
  }

  private getAiWingman(): WalkerUnit | null {
    if (this.isWingmanDisabled()) return null;
    if (this.activeUnit === 'lead') {
      return this.wingman.alive && this.dismountedWalkerId !== 'wingman' ? this.wingman : null;
    }
    if (this.activeUnit === 'wingman') {
      return this.lead.alive && this.dismountedWalkerId !== 'lead' ? this.lead : null;
    }
    // On foot: keep manually dismounted walker parked; let the other alive mech act as AI wingman
    if (this.wingman.alive && this.dismountedWalkerId !== 'wingman') return this.wingman;
    if (this.lead.alive && this.dismountedWalkerId !== 'lead') return this.lead;
    return null;
  }

  private triggerPilotDash(): void {
    if (this.pilot.dashCooldown > 0) return;
    this.pilot.dashTimer = 0.24;
    this.pilot.dashCooldown = 1.1;
    this.audio.playBoost();
    this.spawnSparks(this.pilot.x, this.pilot.y + 0.6, this.pilot.z, 0xd99b43, 5);
  }

  private triggerJump(): void {
    if (this.activeUnit === 'pilot') {
      if (!this.pilot.grounded) return;
      this.pilot.vy = 9.2;
      this.pilot.grounded = false;
      this.audio.playFootstep(false);
      return;
    }
    const u = this.getControlledWalker();
    if (!u || !u.alive) return;
    const st = this.getUnitStats(u);
    if (u.grounded || u.coyoteTimer > 0) {
      const legMult = u.armor.legs < 45 ? 0.72 : 1.0;
      u.vy = st.jumpPower * 1.12 * legMult;
      u.grounded = false;
      u.coyoteTimer = 0;
      u.heat = Math.min(100, u.heat + 4.5);
      this.audio.playBoost();
      this.spawnSparks(u.x, u.y + 0.8, u.z, 0x67f0ff, 12);
    }
  }

  private triggerShoulderWeapon(): void {
    const u = this.getControlledWalker();
    if (!u || !u.alive) return;
    const st = this.getUnitStats(u);
    const shd = st.shoulderSpec;
    if (u.shoulderCharges <= 0 || u.shoulderCooldown > 0 || u.heat > 92) {
      this.audio.playAlarm(350);
      return;
    }
    u.shoulderCharges--;
    u.shoulderCooldown = shd.cooldown * st.ordnanceCooldownMult;
    u.heat = Math.min(100, u.heat + shd.heat);

    if (shd.kind === 'flare') {
      triggerWalkerShoulderFire(u.rig, 0.75);
      this.audio.playSmoke();
      this.spawnSmokeCloud(u.x, u.y, u.z, 21.0, 7.5);
      this.spawnSparks(u.x, u.y + 5.2, u.z, 0xeef8ff, 16);
      // Disrupt nearby enemies' alert/aim
      for (const e of this.enemies) {
        if (e.alive && Math.hypot(e.x - u.x, e.z - u.z) < shd.splashRadius) {
          e.fireCooldown = Math.max(e.fireCooldown, 2.2);
          e.hasLastKnown = false;
        }
      }
      this.hud.setRadioMessage('システム「肩部チャフ・閃光弾展開！ 敵の照準と索敵を撹乱！」');
      return;
    }

    const isHeavyShd = shd.kind === 'rail' || shd.visualKind === 'plasma' || shd.visualKind === 'beam';
    triggerWalkerShoulderFire(u.rig, isHeavyShd ? 1.75 : shd.kind === 'missile' ? 1.15 : 1.35);
    this.camShake = Math.max(this.camShake, isHeavyShd ? 0.34 : 0.2);
    this.camKickPitch = Math.max(-0.18, this.camKickPitch - (isHeavyShd ? 0.065 : 0.036));
    this.camKickRoll += isHeavyShd ? 0.032 : 0.018;

    this.audio.playWeaponSound(shd.sound === 'smoke' ? 'autocannon' : shd.sound);
    this.raiseAlert(shd.kind === 'rail' ? 7 : 5);
    const baseX = u.x + Math.cos(this.camYaw) * 1.45 - Math.sin(this.camYaw) * 1.9;
    const baseY = u.y + 5.65;
    const baseZ = u.z - Math.sin(this.camYaw) * 1.45 - Math.cos(this.camYaw) * 1.9;
    this.spawnMuzzleFlash(baseX, baseY, baseZ, shd.projectileColor, shd.kind === 'rail' ? 1.8 : 1.35, shd.visualKind);
    if (shd.kind === 'cannon' && shd.damageType === 'ballistic') {
      this.spawnShellCasing(baseX, baseY, baseZ, this.camYaw, 1);
    }

    for (let i = 0; i < shd.salvoCount; i++) {
      const isCarpet = shd.visualKind === 'grenade' && shd.salvoCount >= 7;
      const spread = isCarpet ? 0.14 : shd.salvoCount > 1 ? 0.16 : 0.006;
      const dir = this.getAimDirection(spread, baseX, baseY, baseZ, shd.projectileSpeed);
      let projSpeed = shd.projectileSpeed;
      if (shd.homing) {
        // Lofted arc launch for curving missiles
        dir.y += 0.34 + (i % 2) * 0.1;
        dir.normalize();
      } else if (isCarpet) {
        // Wide carpet-bombing fan with staggered range bands
        const t = shd.salvoCount > 1 ? (i / (shd.salvoCount - 1)) - 0.5 : 0;
        const fanAngle = t * 0.52;
        const cosF = Math.cos(fanAngle);
        const sinF = Math.sin(fanAngle);
        const nx = dir.x * cosF - dir.z * sinF;
        const nz = dir.x * sinF + dir.z * cosF;
        dir.x = nx;
        dir.z = nz;
        dir.y += 0.28 + (i % 3) * 0.1;
        dir.normalize();
        projSpeed = shd.projectileSpeed * (0.82 + (i % 3) * 0.16);
      } else if (shd.visualKind === 'grenade') {
        // Lobbed cluster grenade fan
        dir.y += 0.28 + (i % 2) * 0.08;
        dir.normalize();
      }
      const px = baseX + (i - (shd.salvoCount - 1) / 2) * (isCarpet ? 0.28 : 0.45);
      if (shd.kind === 'rail') {
        this.spawnRailBeam(px, baseY, baseZ, dir, shd.projectileColor, shd.visualKind === 'beam');
      }
      this.spawnProjectile({
        x: px,
        y: baseY,
        z: baseZ,
        dir,
        speed: projSpeed,
        fromEnemy: false,
        damage: Math.round(shd.damage * st.damageMult * st.rangedDamageMult),
        damageType: shd.damageType,
        visualKind: shd.visualKind,
        gravity: shd.gravity,
        drag: 0,
        accel: shd.accel,
        splashRadius: shd.blastRadius ?? shd.splashRadius,
        homing: shd.homing,
        pierceFrontArmor: shd.kind === 'rail' || shd.homing || shd.visualKind === 'plasma',
        life: shd.homing ? 3.5 : 2.6,
        color: shd.projectileColor,
        scale: shd.projectileScale,
        attacker: '自機',
        weapon: st.shoulder.name,
      });
    }
  }

  private triggerBackpackOrMine(): void {
    // On foot: deploy Anti-Walker Mine!
    if (this.activeUnit === 'pilot') {
      if (this.pilot.mineCharges <= 0 || this.pilot.mineCooldown > 0) {
        this.audio.playAlarm(340);
        return;
      }
      this.pilot.mineCharges--;
      this.pilot.mineCooldown = 1.4;
      triggerPilotMineAnim(this.pilot.rig);
      this.placeAntiWalkerMine(this.pilot.x, this.pilot.z, false);
      this.audio.playUiClick();
      this.hud.setRadioMessage(`システム「対ウォーカー地雷を設置（残り${this.pilot.mineCharges}個）。敵歩行機を誘導せよ！」`);
      return;
    }

    const u = this.getControlledWalker();
    if (!u || !u.alive) return;
    const st = this.getUnitStats(u);
    const bp = st.backpackSpec;
    if (u.packCharges <= 0 || u.packCooldown > 0) {
      this.audio.playAlarm(340);
      return;
    }
    u.packCharges--;
    u.packCooldown = bp.cooldown * st.ordnanceCooldownMult;
    triggerWalkerBackpackAction(u.rig, bp.kind === 'missile' ? 1.65 : 1.15);

    if (bp.kind === 'smoke') {
      this.audio.playSmoke();
      this.spawnSmokeCloud(u.x, u.y, u.z, bp.smokeRadius ?? 19.0, bp.smokeDuration ?? 8.5);
      this.spawnSparks(u.x, u.y + 5.2, u.z, 0xd9e2cc, 14);
      this.hud.setRadioMessage(`システム「${bp.actionLabel}を展開。広域煙幕で敵の視線とロックを遮断！」`);
    } else if (bp.kind === 'overboost') {
      u.heat = Math.max(0, u.heat - (bp.overboostCool ?? 60));
      u.fuel = Math.min(u.maxFuel, u.fuel + (bp.overboostFuel ?? 160));
      this.audio.playOverboost();
      this.camFovKick = Math.max(this.camFovKick, 4.5);
      this.spawnShockwave(u.x, u.y + 3.5, u.z, 5.5, 0x4ae8ff);
      this.spawnSparks(u.x, u.y + 3.5, u.z, 0x67f0ff, 18);
      this.hud.setRadioMessage('システム「緊急推進冷却完了！ スラスター出力全開！」');
    } else if (bp.kind === 'missile') {
      this.audio.playWeaponSound('missile');
      this.raiseAlert(8);
      this.camShake = Math.max(this.camShake, 0.24);
      this.camKickPitch = Math.max(-0.16, this.camKickPitch - 0.035);
      this.spawnMuzzleFlash(u.x, u.y + 5.9, u.z, 0xff8438, 1.45, 'missile');
      const count = bp.salvoCount ?? 6;
      const isScatterPod = count >= 12;
      for (let i = 0; i < count; i++) {
        const angleSpread = (i - (count - 1) / 2) * (isScatterPod ? 0.11 : count > 6 ? 0.14 : 0.18);
        const yaw = this.camYaw + angleSpread;
        const loftY = isScatterPod ? 0.36 + (i % 3) * 0.13 : 0.48 + (i % 2) * 0.12;
        const dir = new THREE.Vector3(-Math.sin(yaw), loftY, -Math.cos(yaw)).normalize();
        this.spawnProjectile({
          x: u.x,
          y: u.y + 6.0,
          z: u.z,
          dir,
          speed: isScatterPod ? 58 + (i % 3) * 6 : 62,
          fromEnemy: false,
          damage: bp.damage ?? 32,
          damageType: 'explosive',
          visualKind: 'missile',
          gravity: 2.0,
          drag: 0,
          accel: 38,
          splashRadius: bp.blastRadius ?? bp.splashRadius ?? 6.8,
          homing: true,
          pierceFrontArmor: true,
          life: 3.6,
          color: 0xff7038,
          scale: isScatterPod ? 1.25 : 1.4,
          attacker: '自機',
          weapon: bp.actionLabel || 'ミサイルポッド',
        });
      }
      this.hud.setRadioMessage(`システム「${bp.actionLabel}発動！ 目標へ自動追尾中！」`);
    } else if (bp.kind === 'drone') {
      this.spawnSparks(u.x, u.y + 5.6, u.z, 0x67f0ff, 10);
      this.deployAttackDrone(
        u,
        bp.droneDuration ?? 14,
        bp.droneFireInterval ?? 0.34,
        bp.droneDamage ?? 16,
        bp.droneHealPerSec ?? 0
      );
    }
  }

  public triggerActiveSkill(): boolean {
    if (this.screen !== 'playing' || this.paused) return false;
    if (this.activeUnit === 'pilot') {
      const before = this.pilot.mineCharges;
      this.triggerBackpackOrMine();
      return this.pilot.mineCharges < before;
    }
    const u = this.getControlledWalker();
    if (!u || !u.alive) return false;
    if (u.skillCooldown > 0.05) {
      this.audio.playAlarm(340);
      return false;
    }

    const st = this.getUnitStats(u);
    const sk = st.activeSkill;
    u.skillCooldown = st.effectiveSkillCooldown;
    u.skillReadyFlashTimer = 0;
    debugLog(
      'INPUT',
      `特殊スキル発動: ${sk.name} (${u.name} / CT:${st.effectiveSkillCooldown.toFixed(1)}秒)`,
      this.elapsedSec
    );

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;

    if (sk.id === 'overload_salvo') {
      // 8 homing micro-missiles in an upward fan arc
      this.audio.playSkillSalvo();
      this.raiseAlert(10);
      this.camShake = Math.max(this.camShake, 0.34);
      triggerWalkerShoulderFire(u.rig, 1.6);
      triggerWalkerBackpackAction(u.rig, 1.7);
      u.heat = Math.min(100, u.heat + 14);
      const count = 8;
      this.spawnShockwave(u.x, u.y + 5.8, u.z, 5.2, 0xff9442);
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1) - 0.5;
        const yaw = this.camYaw + t * 0.72;
        const dir = new THREE.Vector3(-Math.sin(yaw), 0.38 + (i % 2) * 0.14, -Math.cos(yaw)).normalize();
        const sx = u.x + cosY * (t * 2.8);
        const sy = u.y + 5.8 + (i % 2) * 0.4;
        const sz = u.z - sinY * (t * 2.8);
        this.spawnMuzzleFlash(sx, sy, sz, 0xff9442, 1.45, 'missile');
        this.spawnProjectile({
          x: sx,
          y: sy,
          z: sz,
          dir,
          speed: 68,
          fromEnemy: false,
          damage: Math.round(38 * st.damageMult),
          damageType: 'explosive',
          visualKind: 'missile',
          gravity: 1.8,
          drag: 0,
          accel: 46,
          splashRadius: 7.0,
          homing: true,
          pierceFrontArmor: true,
          life: 3.8,
          color: 0xff8438,
          scale: 1.45,
          attacker: '自機',
          weapon: 'オーバーロード斉射',
        });
      }
      this.hud.setRadioMessage('システム「【特殊スキル】オーバーロード斉射発動！ 8連誘導ミサイル一斉発射！」');
      return true;
    }

    if (sk.id === 'hyper_beam') {
      // Massive piercing plasma beam along aim direction
      this.audio.playSkillHyperBeam();
      this.raiseAlert(12);
      this.camShake = Math.max(this.camShake, 0.55);
      this.camKickPitch = Math.max(-0.2, this.camKickPitch - 0.08);
      u.heat = Math.min(100, u.heat + 22);
      u.vx -= fwdX * 10.5;
      u.vz -= fwdZ * 10.5;
      triggerWalkerRangedFire(u.rig, false, 2.2, 'heavy');
      triggerWalkerRangedFire(u.rig, true, 2.2, 'heavy');

      const ox = u.x + fwdX * 2.2;
      const oy = u.y + 4.8;
      const oz = u.z + fwdZ * 2.2;
      const dir = this.getAimDirection(0, ox, oy, oz);
      const beamLen = 165;

      // Double-layer thick plasma beam + shock rings
      this.spawnLineBeam(ox, oy, oz, dir, beamLen, 0x38e8ff, 0.85, 0.72);
      this.spawnLineBeam(ox, oy, oz, dir, beamLen, 0xffffff, 0.36, 0.56);
      this.spawnMuzzleFlash(ox, oy, oz, 0x52f0ff, 2.6, 'beam');
      this.spawnShockwave(ox, oy, oz, 6.0, 0x52f0ff);

      for (let k = 1; k <= 6; k++) {
        const dist = k * 14.0;
        const rMat = new THREE.MeshBasicMaterial({ color: 0x72f2ff, transparent: true, opacity: 0.9 });
        const ring = new THREE.Mesh(this.railRingGeo, rMat);
        ring.position.set(ox + dir.x * dist, oy + dir.y * dist, oz + dir.z * dist);
        ring.scale.setScalar(1.9);
        ring.lookAt(ring.position.x + dir.x, ring.position.y + dir.y, ring.position.z + dir.z);
        this.scene.add(ring);
        this.vfxList.push({ mesh: ring, life: 0.45, maxLife: 0.45, expandRate: 8.5, fadeMat: rMat });
      }

      const beamDmg = Math.round(185 * st.damageMult);
      const hitRadius = 3.6;
      let hitCount = 0;

      // Ray-sphere piercing hit check against all enemies
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const ex = e.x - ox;
        const ey = e.y + 4.0 - oy;
        const ez = e.z - oz;
        const proj = ex * dir.x + ey * dir.y + ez * dir.z;
        if (proj < 0 || proj > beamLen) continue;
        const px = ox + dir.x * proj;
        const py = oy + dir.y * proj;
        const pz = oz + dir.z * proj;
        const distSq = (e.x - px) ** 2 + (e.y + 4.0 - py) ** 2 + (e.z - pz) ** 2;
        const r = hitRadius + (e.role === 'heavy' ? 2.4 : 1.6);
        if (distSq <= r * r) {
          hitCount++;
          this.damageEnemy(e, beamDmg, px, pz, true, 'laser', '自機', 'プラズマ・ビーム');
          this.spawnShockwave(px, py, pz, 5.5, 0x52f0ff);
          this.spawnSparks(px, py, pz, 0xb8fbff, 18);
        }
      }

      // Piercing hit check against destructible mission targets
      for (const dtTarget of this.destructibleTargets) {
        if (!dtTarget.alive) continue;
        const tx = dtTarget.x - ox;
        const ty = dtTarget.y + dtTarget.height * 0.5 - oy;
        const tz = dtTarget.z - oz;
        const proj = tx * dir.x + ty * dir.y + tz * dir.z;
        if (proj < 0 || proj > beamLen) continue;
        const px = ox + dir.x * proj;
        const py = oy + dir.y * proj;
        const pz = oz + dir.z * proj;
        const distSq = (dtTarget.x - px) ** 2 + (dtTarget.y + dtTarget.height * 0.5 - py) ** 2 + (dtTarget.z - pz) ** 2;
        const r = hitRadius + dtTarget.radius;
        if (distSq <= r * r) {
          hitCount++;
          this.damageDestructibleTarget(dtTarget, Math.round(beamDmg * 1.15), px, pz);
          this.spawnShockwave(px, py, pz, 6.2, 0x52f0ff);
          this.spawnSparks(px, py, pz, 0xb8fbff, 18);
        }
      }

      // Piercing hit check against enemy pilots
      for (const ep of this.enemyPilots) {
        if (!ep.alive || ep.invulnTimer > 0) continue;
        const ex = ep.x - ox;
        const ey = ep.y + 1.0 - oy;
        const ez = ep.z - oz;
        const proj = ex * dir.x + ey * dir.y + ez * dir.z;
        if (proj < 0 || proj > beamLen) continue;
        const px = ox + dir.x * proj;
        const py = oy + dir.y * proj;
        const pz = oz + dir.z * proj;
        if ((ep.x - px) ** 2 + (ep.y + 1.0 - py) ** 2 + (ep.z - pz) ** 2 <= 9.0) {
          hitCount++;
          this.killEnemyPilot(ep, false);
        }
      }

      if (hitCount > 0) {
        this.hitMarkerTimer = 0.32;
      }
      this.hud.setRadioMessage('システム「【特殊スキル】高出力プラズマ・ビーム発射！ 装甲貫通照射！」');
      return true;
    }

    if (sk.id === 'blade_tempest') {
      // Forward surge + massive 360° dual-layered energy vortex slash
      this.audio.playSkillBladeTempest();
      this.raiseAlert(9);
      this.camShake = Math.max(this.camShake, 0.42);
      u.heat = Math.min(100, u.heat + 12);
      triggerWalkerMeleeSwing(u.rig, false);
      triggerWalkerMeleeSwing(u.rig, true);

      // Explosive forward surge
      u.vx = fwdX * 32.0;
      u.vz = fwdZ * 32.0;
      const slashRadius = 18.5;

      // Double-layered 360° crimson + white-cyan vortex slash rings
      const makeVortexRing = (innerR: number, outerR: number, color: number, tiltX: number, dur: number, expand: number) => {
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
        });
        const geo = new THREE.RingGeometry(innerR, outerR, 36);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(u.x + fwdX * 2.5, u.y + 4.2, u.z + fwdZ * 2.5);
        mesh.rotation.order = 'YXZ';
        mesh.rotation.y = this.camYaw;
        mesh.rotation.x = -Math.PI / 2 + tiltX;
        this.scene.add(mesh);
        this.vfxList.push({ mesh, life: dur, maxLife: dur, expandRate: expand, fadeMat: mat, disposeGeo: true });
      };
      makeVortexRing(3.5, slashRadius * 0.88, 0xff3b68, 0.14, 0.36, 6.2);
      makeVortexRing(6.5, slashRadius * 0.82, 0xffe4f0, -0.18, 0.28, 7.0);
      makeVortexRing(4.0, slashRadius * 0.72, 0x52f0ff, 0.32, 0.32, 5.5);

      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const sx = u.x + Math.cos(ang) * (slashRadius * 0.55);
        const sz = u.z + Math.sin(ang) * (slashRadius * 0.55);
        this.spawnSparks(sx, u.y + 4.0, sz, i % 2 === 0 ? 0xff5272 : 0x67f0ff, 5);
      }

      const dmg = Math.round(165 * st.damageMult);
      let hitAny = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.x - u.x;
        const dz = e.z - u.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= slashRadius + (e.role === 'heavy' ? 2.6 : 1.8)) {
          hitAny = true;
          this.damageEnemy(e, dmg, e.x, e.z, true, 'laser', '自機', '旋風エネルギー斬撃');
          if (e.alive) {
            const nx = dist > 0.1 ? dx / dist : fwdX;
            const nz = dist > 0.1 ? dz / dist : fwdZ;
            const pushed = resolveCircleAABB(e.x + nx * 7.5, e.z + nz * 7.5, 2.0, this.world.colliders, this.world.mapLimit);
            e.x = pushed.x;
            e.z = pushed.z;
          }
        }
      }
      for (const dtTarget of this.destructibleTargets) {
        if (!dtTarget.alive) continue;
        const dist = Math.hypot(dtTarget.x - u.x, dtTarget.z - u.z);
        if (dist <= slashRadius + dtTarget.radius) {
          hitAny = true;
          this.damageDestructibleTarget(dtTarget, Math.round(dmg * 1.15), dtTarget.x, dtTarget.z);
        }
      }
      for (const ep of this.enemyPilots) {
        if (!ep.alive || ep.invulnTimer > 0) continue;
        if (Math.hypot(ep.x - u.x, ep.z - u.z) <= slashRadius) {
          hitAny = true;
          this.killEnemyPilot(ep, false);
        }
      }
      if (hitAny) {
        this.hitMarkerTimer = 0.3;
      }
      this.hud.setRadioMessage('システム「【特殊スキル】旋風エネルギー斬撃！ 周囲の敵機を一閃！」');
      return true;
    }

    if (sk.id === 'emp_shockwave') {
      // Expanding electromagnetic pulse dome + triple shock rings, damages & stuns/slows nearby enemies
      this.audio.playSkillEmp();
      this.raiseAlert(8);
      this.camShake = Math.max(this.camShake, 0.38);
      u.heat = Math.min(100, u.heat + 10);

      const empRadius = 32.0;
      this.spawnShockwave(u.x, u.y + 3.6, u.z, empRadius * 0.42, 0x72e0ee);
      this.spawnShockwave(u.x, u.y + 3.6, u.z, empRadius * 0.28, 0xc4fbff);
      for (let r = 0; r < 3; r++) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: r === 1 ? 0xd4fcff : 0x4ae8ff,
          transparent: true,
          opacity: 0.9,
        });
        const ring = new THREE.Mesh(this.railRingGeo, ringMat);
        ring.position.set(u.x, u.y + 2.2 + r * 1.2, u.z);
        ring.rotation.x = Math.PI / 2;
        ring.scale.setScalar(1.6 + r * 0.5);
        this.scene.add(ring);
        this.vfxList.push({ mesh: ring, life: 0.48, maxLife: 0.48, expandRate: 24.0 + r * 5.0, fadeMat: ringMat });
      }
      this.spawnSparks(u.x, u.y + 3.8, u.z, 0x72f2ff, 26);

      const dmg = Math.round(75 * st.damageMult);
      let stunnedCount = 0;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dist = Math.hypot(e.x - u.x, e.z - u.z);
        if (dist <= empRadius) {
          stunnedCount++;
          e.empStunTimer = Math.max(e.empStunTimer, 3.5);
          e.empSlowTimer = Math.max(e.empSlowTimer, 4.5);
          e.fireCooldown = Math.max(e.fireCooldown, 3.5);
          e.meleeCharging = false;
          e.dashing = false;
          e.flying = false;
          this.damageEnemy(e, dmg, e.x, e.z, true, 'laser', '自機', 'EMPショックウェーブ');
          this.spawnSparks(e.x, e.y + 4.0, e.z, 0x72f2ff, 14);
        }
      }
      for (const dtTarget of this.destructibleTargets) {
        if (!dtTarget.alive) continue;
        if (Math.hypot(dtTarget.x - u.x, dtTarget.z - u.z) <= empRadius + dtTarget.radius) {
          this.damageDestructibleTarget(dtTarget, dmg, dtTarget.x, dtTarget.z);
        }
      }
      if (stunnedCount > 0) {
        this.hitMarkerTimer = 0.28;
      }
      this.hud.setRadioMessage(
        stunnedCount > 0
          ? `システム「【特殊スキル】EMPショックウェーブ炸裂！ 敵${stunnedCount}機の火器管制を麻痺！」`
          : 'システム「【特殊スキル】EMPショックウェーブ放射！ 広域電磁妨害展開！」'
      );
      return true;
    }

    // tactical_overdrive: temporary buff for speed, fire rate, reduced heat & fast reload
    this.audio.playSkillOverdrive();
    this.camShake = Math.max(this.camShake, 0.22);
    u.overdriveTimer = sk.duration > 0 ? sk.duration : 7.0;
    u.heat = Math.max(0, u.heat - 45);
    u.fuel = Math.min(u.maxFuel, u.fuel + 160);
    this.spawnShockwave(u.x, u.y + 3.6, u.z, 7.2, 0x9be885);
    this.spawnSparks(u.x, u.y + 3.6, u.z, 0x9be885, 24);
    this.hud.setRadioMessage('システム「【特殊スキル】タクティカル・オーバードライブ発動！ 機動・連射・冷却を7秒間極限強化！」');
    return true;
  }

  private deployAttackDrone(
    u: WalkerUnit,
    duration: number,
    fireInterval: number,
    damage: number,
    healPerSec = 0
  ): void {
    if (this.activeDrone) {
      this.scene.remove(this.activeDrone.mesh);
      this.activeDrone = null;
    }
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.68, 0),
      new THREE.MeshStandardMaterial({ color: healPerSec > 0 ? 0x4b7054 : 0x5c6858, metalness: 0.7, roughness: 0.4 })
    );
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.05, 16),
      new THREE.MeshBasicMaterial({ color: healPerSec > 0 ? 0x6dff8c : 0x67f0ff, side: THREE.DoubleSide })
    );
    halo.rotation.x = Math.PI / 2;
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 6, 6),
      new THREE.MeshBasicMaterial({ color: healPerSec > 0 ? 0x8fd47a : 0xffd27a })
    );
    eye.position.set(0, -0.1, -0.6);
    g.add(body, halo, eye);
    g.position.set(u.x, u.y + 7.2, u.z);
    this.scene.add(g);

    this.activeDrone = {
      x: u.x,
      y: u.y + 7.2,
      z: u.z,
      angle: 0,
      life: duration,
      fireCooldown: 0.25,
      fireInterval,
      damage,
      healPerSec,
      mesh: g,
    };
    this.audio.playDroneLaunch();
    this.hud.setRadioMessage(
      healPerSec > 0
        ? 'システム「修復・迎撃ドローン射出！ 装甲を継続修復しつつ周囲の敵を迎撃中！」'
        : 'システム「遠隔攻撃ドローン射出！ 自律旋回しながら周囲の敵を銃撃中！」'
    );
  }

  private spawnSmokeCloud(x: number, y: number, z: number, radius: number, duration: number): void {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x7c7a72,
      roughness: 1.0,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const outerMat = new THREE.MeshStandardMaterial({
      color: 0x929086,
      roughness: 1.0,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    });

    // Central dense core puffs engulfing the mech at its current 3D altitude
    for (let i = 0; i < 4; i++) {
      const puffR = radius * (0.34 + Math.random() * 0.12);
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(puffR, 1), coreMat);
      const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.4;
      const dist = radius * (0.14 + Math.random() * 0.12);
      s.position.set(
        Math.cos(ang) * dist,
        2.8 + (Math.random() - 0.3) * radius * 0.28,
        Math.sin(ang) * dist
      );
      group.add(s);
    }

    // Wide outer smoke ring covering the full effective radius
    const outerCount = 10;
    for (let i = 0; i < outerCount; i++) {
      const puffR = radius * (0.30 + Math.random() * 0.14);
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(puffR, 1), outerMat);
      const ang = (i / outerCount) * Math.PI * 2 + Math.random() * 0.25;
      const dist = radius * (0.48 + Math.random() * 0.22);
      s.position.set(
        Math.cos(ang) * dist,
        2.2 + (Math.random() - 0.35) * radius * 0.38,
        Math.sin(ang) * dist
      );
      group.add(s);
    }

    // Upper canopy puffs so hovering/flying mechs are fully concealed from above and sides
    for (let i = 0; i < 3; i++) {
      const puffR = radius * (0.32 + Math.random() * 0.1);
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(puffR, 1), outerMat);
      const ang = (i / 3) * Math.PI * 2 + 0.5;
      const dist = radius * 0.24;
      s.position.set(
        Math.cos(ang) * dist,
        3.6 + radius * (0.26 + Math.random() * 0.14),
        Math.sin(ang) * dist
      );
      group.add(s);
    }

    group.position.set(x, y, z);
    this.scene.add(group);
    const verticalRadius = Math.max(9.5, radius * 0.65);
    this.smokes.push({
      x,
      y,
      z,
      radius,
      verticalRadius,
      currentRadius: radius,
      currentVerticalRadius: verticalRadius,
      life: duration,
      maxLife: duration,
      mesh: group,
      coreMat,
      outerMat,
    });

    // Immediately break lock-on / melee rush for any enemy (including bosses & aces) now obscured by smoke
    const pPos = this.getPlayerPos();
    const playerNowInSmoke = this.isPosInSmoke(pPos.x, pPos.y, pPos.z);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (
        playerNowInSmoke ||
        this.segmentHitsSmoke(e.x, e.y + 3.2, e.z, pPos.x, pPos.y + 2.8, pPos.z)
      ) {
        e.meleeCharging = false;
        e.burstLeft = 0;
        e.fireCooldown = Math.max(e.fireCooldown, 0.85);
      }
    }
  }

  private placeAntiWalkerMine(x: number, z: number, fromEnemy: boolean): void {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.65, 0.18, 12),
      new THREE.MeshStandardMaterial({ color: 0x32342e, roughness: 0.8, metalness: 0.6 })
    );
    disc.position.y = 0.09;
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 6, 6),
      new THREE.MeshBasicMaterial({ color: fromEnemy ? 0xff3b28 : 0x67f0ff })
    );
    led.position.y = 0.22;
    g.add(disc, led);
    g.position.set(x, 0, z);
    this.scene.add(g);

    this.mines.push({
      x,
      z,
      fromEnemy,
      armedTimer: 0.9,
      mesh: g,
      ledMesh: led,
    });
  }

  private startReload(): void {
    if (this.activeUnit === 'pilot') {
      if (!this.pilot.reloading && this.pilot.ammo < this.pilot.maxAmmo && this.pilot.reserveAmmo > 0) {
        this.pilot.reloading = true;
        this.pilot.reloadTimer = 1.15;
        this.audio.playUiClick();
      }
      return;
    }
    const u = this.getControlledWalker();
    if (!u) return;
    const st = this.getUnitStats(u);
    let started = false;
    if (!st.weaponRSpec.isMelee && !u.handR.thrown && !u.handR.reloading && u.handR.ammo < u.handR.maxAmmo && u.handR.reserveAmmo > 0) {
      u.handR.reloading = true;
      u.handR.reloadTimer = st.weaponRSpec.reloadTime * st.reloadMult;
      started = true;
    }
    if (!st.weaponLSpec.isMelee && !u.handL.thrown && !u.handL.reloading && u.handL.ammo < u.handL.maxAmmo && u.handL.reserveAmmo > 0) {
      u.handL.reloading = true;
      u.handL.reloadTimer = st.weaponLSpec.reloadTime * st.reloadMult;
      started = true;
    }
    if (started) this.audio.playUiClick();
  }

  private isNodeInPickupRange(pos: { x: number; y: number; z: number }, node: WorldData['lootNodes'][number]): boolean {
    const ny = node.y ?? 0;
    return Math.hypot(pos.x - node.x, pos.z - node.z) < 7.5 && Math.abs(pos.y - ny) < 5.5;
  }

  private tryQuickInteract(): boolean {
    if (this.activePlugin?.onInteract && this.activePlugin.onInteract(this.createPluginContext())) {
      return true;
    }
    const pos = this.getPlayerPos();
    let closest: WorldData['lootNodes'][number] | null = null;
    let bestD = Infinity;
    for (const node of this.world.lootNodes) {
      if (node.collected) continue;
      if (this.isNodeInPickupRange(pos, node)) {
        const d = Math.hypot(pos.x - node.x, pos.z - node.z);
        if (d < bestD) {
          bestD = d;
          closest = node;
        }
      }
    }
    if (closest) {
      this.collectLoot(closest);
      return true;
    }
    if (this.activeUnit === 'pilot') {
      const parked = this.getParkedDismountedWalker();
      if (parked && Math.hypot(pos.x - parked.x, pos.z - parked.z) < 7.2) {
        this.reboardWalker(parked);
        return true;
      }
      if (this.spareWalkerAvailable) {
        const sp = this.world.spareWalkerPos;
        if (Math.hypot(pos.x - sp.x, pos.z - sp.z) < 8.0) {
          this.boardSpareWalker();
          return true;
        }
      }
    }
    return false;
  }

  private collectLoot(node: WorldData['lootNodes'][number]): void {
    const activeMode = this.getActiveBattleMode();
    const u = this.getControlledWalker();

    if (activeMode !== 'story') {
      // Non-story modes (Survival / Frontline) NEVER trigger Story Mode intel/salvage pickups or Story radio lines.
      if (node.kind !== 'supply' && node.kind !== 'fuel_pod') {
        node.collected = true;
        if (node.mesh) node.mesh.visible = false;
        if (node.beacon) node.beacon.visible = false;
        return;
      }
      node.collected = true;
      if (node.mesh) node.mesh.visible = false;
      if (node.beacon) node.beacon.visible = false;
      this.audio.playPickup();
      this.spawnSparks(node.x, (node.y ?? 0) + 1.5, node.z, 0xffe066, 12);

      if (node.kind === 'fuel_pod') {
        if (u) {
          u.fuel = u.maxFuel;
          u.armor.head = Math.min(100, u.armor.head + 45);
          u.armor.arms = Math.min(100, u.armor.arms + 45);
          u.armor.torso = Math.min(100, u.armor.torso + 45);
          u.armor.legs = Math.min(100, u.armor.legs + 45);
        } else {
          this.pilot.hp = 100;
        }
        this.hud.setRadioMessage(`システム「${node.label} を回収。装甲大幅修復・燃料全回復！」`);
      } else {
        if (u) {
          const st = this.getUnitStats(u);
          u.handR.reserveAmmo = Math.min(Math.round(st.weaponRSpec.reserveAmmo * st.ammoCapMult * 1.4), u.handR.reserveAmmo + Math.round(st.weaponRSpec.magSize * 1.5));
          u.handL.reserveAmmo = Math.min(Math.round(st.weaponLSpec.reserveAmmo * st.ammoCapMult * 1.4), u.handL.reserveAmmo + Math.round(st.weaponLSpec.magSize * 1.5));
          u.shoulderCharges = Math.min(st.shoulderSpec.maxCharges, u.shoulderCharges + 2);
          u.packCharges = Math.min(st.backpackSpec.maxCharges, u.packCharges + 1);
          u.armor.head = Math.min(100, u.armor.head + 28);
          u.armor.arms = Math.min(100, u.armor.arms + 28);
          u.armor.torso = Math.min(100, u.armor.torso + 28);
          u.armor.legs = Math.min(100, u.armor.legs + 28);
        } else {
          this.pilot.reserveAmmo = Math.min(120, this.pilot.reserveAmmo + 36);
          this.pilot.mineCharges = Math.min(5, this.pilot.mineCharges + 2);
        }
        this.hud.setRadioMessage(`システム「${node.label} を回収。弾薬・装備補充および簡易修理完了。」`);
      }
      return;
    }

    node.collected = true;
    if (node.mesh) node.mesh.visible = false;
    if (node.beacon) node.beacon.visible = false;
    this.audio.playPickup();
    this.spawnSparks(node.x, (node.y ?? 0) + 1.5, node.z, 0xffe066, 12);

    if (node.kind === 'intel') {
      this.intelCount++;
      this.lootValue += node.value;
      if (!this.storyIntelTriggered) {
        this.storyIntelTriggered = true;
        const ch = getChapterByMapId(this.currentMapId);
        this.emitStoryRadio(ch.radioIntel.speaker, ch.radioIntel.text, undefined, ch.radioIntel.voiceId);
      } else {
        this.emitStoryRadio(
          'sara',
          `「機密データを確保！ 情報報酬が加算されたわ。」（${node.label} / +${node.value} CR）`,
          '機密データを確保！ 情報報酬が加算されたわ。',
          'common_intel_bonus'
        );
      }
    } else if (node.kind === 'enemy_drop') {
      const gainedVal = Math.round(node.value * this.prepLootValueMult);
      this.lootValue += gainedVal;
      const gainedIntel = node.savedIntel ?? 0;
      this.intelCount += gainedIntel;
      const parts = node.savedParts ?? [];
      for (const pid of parts) {
        this.missionSalvage.push(pid);
      }
      const extras: string[] = [];
      if (gainedIntel > 0) extras.push(`作戦情報×${gainedIntel}`);
      if (parts.length > 0) extras.push(`部品×${parts.length}`);
      const extraTxt = extras.length > 0 ? ` ＋ ${extras.join('・')}` : '';
      this.hud.setRadioMessage(`システム「敵スカベンジャーの奪取物資を回収 (+${gainedVal} CR${extraTxt})！」`);
    } else if (node.kind === 'armory') {
      const gainedVal = Math.round(node.value * this.prepLootValueMult);
      this.lootValue += gainedVal;
      const partId = pickSalvageDropForCrate(node.id);
      this.missionSalvage.push(partId);
      const partName = getPartById(partId)?.name ?? '回収部品';
      if (u) {
        const st = this.getUnitStats(u);
        u.handR.reserveAmmo = Math.min(Math.round(st.weaponRSpec.reserveAmmo * st.ammoCapMult * 1.5), u.handR.reserveAmmo + Math.round(st.weaponRSpec.magSize * 2.0));
        u.handL.reserveAmmo = Math.min(Math.round(st.weaponLSpec.reserveAmmo * st.ammoCapMult * 1.5), u.handL.reserveAmmo + Math.round(st.weaponLSpec.magSize * 2.0));
        u.shoulderCharges = Math.min(st.shoulderSpec.maxCharges, u.shoulderCharges + 2);
      } else {
        this.pilot.reserveAmmo = Math.min(120, this.pilot.reserveAmmo + 36);
        this.pilot.mineCharges = Math.min(5, this.pilot.mineCharges + 2);
      }
      this.hud.setRadioMessage(`システム「武器庫『${node.label}』を回収 (+${gainedVal} CR) ＋ 部品『${partName}』＆弾薬補充！」`);
    } else if (node.kind === 'fuel_pod') {
      const gainedVal = Math.round(node.value * this.prepLootValueMult);
      this.lootValue += gainedVal;
      if (u) {
        u.fuel = u.maxFuel;
        u.armor.head = Math.min(100, u.armor.head + 45);
        u.armor.arms = Math.min(100, u.armor.arms + 45);
        u.armor.torso = Math.min(100, u.armor.torso + 45);
        u.armor.legs = Math.min(100, u.armor.legs + 45);
      } else {
        this.pilot.hp = 100;
      }
      this.hud.setRadioMessage(`システム「${node.label} を回収 (+${gainedVal} CR)。装甲大幅修復！」`);
    } else if (node.kind === 'supply') {
      const gainedVal = Math.round(node.value * this.prepLootValueMult);
      this.lootValue += gainedVal;
      if (u) {
        const st = this.getUnitStats(u);
        u.handR.reserveAmmo = Math.min(Math.round(st.weaponRSpec.reserveAmmo * st.ammoCapMult * 1.4), u.handR.reserveAmmo + Math.round(st.weaponRSpec.magSize * 1.5));
        u.handL.reserveAmmo = Math.min(Math.round(st.weaponLSpec.reserveAmmo * st.ammoCapMult * 1.4), u.handL.reserveAmmo + Math.round(st.weaponLSpec.magSize * 1.5));
        u.shoulderCharges = Math.min(st.shoulderSpec.maxCharges, u.shoulderCharges + 2);
        u.packCharges = Math.min(st.backpackSpec.maxCharges, u.packCharges + 1);
        u.armor.head = Math.min(100, u.armor.head + 28);
        u.armor.arms = Math.min(100, u.armor.arms + 28);
        u.armor.torso = Math.min(100, u.armor.torso + 28);
        u.armor.legs = Math.min(100, u.armor.legs + 28);
      } else {
        this.pilot.reserveAmmo = Math.min(120, this.pilot.reserveAmmo + 36);
        this.pilot.mineCharges = Math.min(5, this.pilot.mineCharges + 2);
      }
      this.hud.setRadioMessage(`システム「${node.label} を回収 (+${gainedVal} CR)。弾薬・簡易修理完了。」`);
    } else {
      const gainedVal = Math.round(node.value * this.prepLootValueMult);
      this.lootValue += gainedVal;
      const partId = pickSalvageDropForCrate(node.id);
      this.missionSalvage.push(partId);
      const partName = getPartById(partId)?.name ?? '回収部品';
      this.hud.setRadioMessage(`システム「${node.label} を回収 (+${gainedVal} CR) ＋ 部品『${partName}』獲得！」`);
    }
  }

  private spawnEnemyDropCrate(e: EnemyUnit): void {
    const floorY = this.getFloorHeightAt(e.x, e.z, e.y + 0.5, 1.8);
    const safe =
      floorY <= 0.1
        ? resolveCircleAABB(e.x, e.z, 2.2, this.world.colliders, this.world.mapLimit - 6)
        : { x: e.x, z: e.z };
    const dropNode: WorldData['lootNodes'][number] = {
      id: `loot_drop_${this.nextEntityId++}`,
      kind: 'enemy_drop',
      spotType: 'drop',
      label: `奪取物資クレート（${e.carriedLootValue} CR${e.carriedIntel > 0 ? `＋情報×${e.carriedIntel}` : ''}）`,
      x: safe.x,
      y: floorY,
      z: safe.z,
      value: e.carriedLootValue,
      collected: false,
      savedParts: [...e.carriedParts],
      savedIntel: e.carriedIntel,
    };
    this.createLootNodeVisual(dropNode, this.world.worldGroup);
    this.world.lootNodes.push(dropNode);
    this.spawnSparks(safe.x, floorY + 2.0, safe.z, 0xff66cc, 16);
  }

  public triggerEmergencyEject(reason: 'destroyed' | 'manual' = 'destroyed'): void {
    const u = this.getControlledWalker();
    if (!u || !u.alive || this.activeUnit === 'pilot') return;

    const isManualIntact = reason === 'manual' && u.armor.torso > 0;
    u.dashing = false;
    u.flying = false;
    u.vx = 0;
    u.vy = 0;
    u.vz = 0;
    u.shotDashTimer = 0;
    this.firingR = false;
    this.firingL = false;
    this.audio.setThrusterActive(false);

    if (isManualIntact) {
      // Manual dismount while mech still has HP: leave the walker intact on the battlefield for re-boarding!
      u.rig.root.visible = true;
      this.dismountedWalkerId = u.id;
      this.audio.playEject();
    } else {
      // Mech destroyed: blow up the walker and emergency-eject the pilot
      u.alive = false;
      u.armor.torso = 0;
      u.rig.root.visible = false;
      if (this.dismountedWalkerId === u.id) {
        this.dismountedWalkerId = null;
      }
      this.spawnWalkerDebris(u.x, u.y, u.z, 0x5c6858, false);
      this.spawnShockwave(u.x, u.y + 3.2, u.z, 5.2, 0xff6b35);
      this.spawnSparks(u.x, u.y + 3.5, u.z, 0xff6b35, 22);
      this.audio.playExplosion();
      this.audio.playEject();
    }

    const offsetDist = isManualIntact ? 3.6 : 3.8;
    const ex = u.x + Math.cos(this.camYaw) * offsetDist;
    const ez = u.z - Math.sin(this.camYaw) * offsetDist;
    const resolved = this.resolveHorizontalAtHeight(ex, ez, u.y + 1.0, 0.7);
    this.pilot.active = true;
    this.pilot.x = resolved.x;
    this.pilot.y = isManualIntact ? u.y + 0.8 : u.y + 3.8;
    this.pilot.vy = isManualIntact ? 2.4 : 7.2;
    this.pilot.grounded = false;
    this.pilot.z = resolved.z;
    this.pilot.yaw = this.camYaw;
    this.pilot.hp = 100;
    this.pilot.invulnTimer = isManualIntact ? 0.65 : 1.15;
    this.pilot.sprinting = false;
    this.pilot.dashTimer = 0;
    this.pilot.rig.root.visible = true;
    this.pilot.rig.root.position.set(this.pilot.x, this.pilot.y, this.pilot.z);
    this.pilot.rig.root.rotation.y = this.pilot.yaw;
    this.activeUnit = 'pilot';
    this.ejectHoldTimer = 0;
    this.hud.resetSensorInterference();

    if (isManualIntact) {
      if (isDebugMode()) {
        debugLog('AI', `手動降機: ${u.name} (胴体残${Math.round(u.armor.torso)}%) → 歩兵移行`, this.elapsedSec);
      }
      this.hud.setRadioMessage(
        `システム「${u.name} から降機。機体は無傷で待機中――接近して [E / Select] で再搭乗可能。」`
      );
      return;
    }

    if (isDebugMode()) {
      debugLog('COMBAT', `緊急脱出: ${u.name} 大破により歩兵脱出`, this.elapsedSec);
    }

    const hasWing = Boolean(this.getAiWingman());
    const tip = this.spareWalkerAvailable
      ? '後方拠点のサブ機へ急行して搭乗せよ！' + (hasWing ? '（[Tab]僚機切替可）' : '')
      : hasWing
      ? '[Q/X]対ウォーカー地雷・[Tab]僚機切替可'
      : '[Q/X]対ウォーカー地雷で生き延びよ';
    if (this.getActiveBattleMode() === 'story') {
      if (!this.storyEjectTriggered) {
        this.storyEjectTriggered = true;
        const chEject = getChapterByMapId(this.currentMapId);
        this.emitStoryRadio(
          chEject.radioEject.speaker,
          `${chEject.radioEject.text}（${tip}）`,
          chEject.radioEject.text,
          chEject.radioEject.voiceId
        );
      } else {
        const spoken = this.tryEmitCombatRadio('eject', { force: true }, `（${tip}）`);
        if (!spoken) {
          const chEject = getChapterByMapId(this.currentMapId);
          this.emitStoryRadio(
            chEject.radioEject.speaker,
            `${chEject.radioEject.text}（${tip}）`,
            chEject.radioEject.text,
            chEject.radioEject.voiceId
          );
        }
      }
    } else {
      const spoken = this.tryEmitCombatRadio('eject', { force: true }, `（${tip}）`);
      if (!spoken) {
        this.hud.setRadioMessage(`緊急警報「機体大破・緊急脱出完了！（${tip}）」`);
      }
    }
  }

  private reboardWalker(u: WalkerUnit): void {
    if (!u.alive) return;
    this.pilot.active = false;
    this.pilot.rig.root.visible = false;
    this.activeUnit = u.id;
    this.dismountedWalkerId = null;
    this.hud.resetSensorInterference();
    this.camYaw = u.yaw;
    this.audio.playPickup();
    this.hud.setRadioMessage(`システム「${u.name} に再搭乗完了！ 全系統オンライン。」`);
  }

  private boardSpareWalker(): void {
    this.spareWalkerCount = Math.max(0, this.spareWalkerCount - 1);
    this.spareWalkerAvailable = this.spareWalkerCount > 0;
    if (this.spareWalkerRig) this.spareWalkerRig.root.visible = this.spareWalkerAvailable;

    const sp = this.world.spareWalkerPos;
    this.resetWalker(this.lead, sp.x, sp.z);
    this.lead.yaw = 0;
    this.lead.rig.root.rotation.y = 0;
    this.lead.name = this.activePlugin?.leadCallsign
      ? `${this.activePlugin.leadCallsign}（予備機）`
      : 'サブ機 ラスティハウンド';
    this.lead.armor = { head: 90, arms: 90, torso: 95, legs: 90 };
    if (this.dismountedWalkerId === 'lead') {
      this.dismountedWalkerId = null;
    }
    this.pilot.active = false;
    this.pilot.rig.root.visible = false;
    this.activeUnit = 'lead';
    this.hud.resetSensorInterference();
    this.camYaw = 0;
    this.audio.playPickup();
    const remainTxt = this.spareWalkerCount > 0 ? `（後方予備機 残${this.spareWalkerCount}機）` : '';
    if (isDebugMode()) {
      debugLog(
        'SYSTEM',
        `予備サブ機体へ乗換完了: ${this.lead.name} (武装:右[${this.stats.weaponR.name}] 左[${this.stats.weaponL.name}] / 残予備機:${this.spareWalkerCount}機)`,
        this.elapsedSec
      );
    }
    this.hud.setRadioMessage(`システム「後方拠点のサブ機を起動！ 装甲95%・武装装填完了、戦線へ復帰せよ！${remainTxt}」`);
  }

  private getPlayerPos(): { x: number; y: number; z: number } {
    if (this.activeUnit === 'pilot') return { x: this.pilot.x, y: this.pilot.y, z: this.pilot.z };
    const u = this.getControlledWalker()!;
    return { x: u.x, y: u.y, z: u.z };
  }

  private getFloorHeightAt(x: number, z: number, curY: number, radius: number): number {
    let floorY = this.activePlugin?.getGroundHeightOffset ? this.activePlugin.getGroundHeightOffset(x, z) : 0;
    for (const c of this.world.colliders) {
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        if (curY >= c.height - 0.65 && c.height > floorY) {
          floorY = c.height;
        }
      }
    }
    return floorY;
  }

  private resolveHorizontalAtHeight(x: number, z: number, curY: number, radius: number): { x: number; z: number } {
    const activeColliders = this.world.colliders.filter((c) => c.height > curY + 0.55);
    return resolveCircleAABB(x, z, radius, activeColliders, this.world.mapLimit);
  }

  private pollGamepadInputs(dt: number): void {
    const gp = this.gamepad.poll(performance.now());
    this.gpState = gp;
    if (!gp.connected) return;

    if (gp.anyInput) {
      this.audio.unlock();
    }

    if (this.screen !== 'playing') return;

    // Start / Options toggles Help & Pause modal even when paused
    if (gp.pausePressed) {
      this.audio.playUiClick();
      this.helpController?.toggle();
      return;
    }

    // B / Circle closes Help modal when paused
    if (this.paused) {
      if (gp.cancelPressed && this.helpController?.isOpen()) {
        this.audio.playUiClick();
        this.helpController.close();
      }
      return;
    }

    if (this.defeatSeqTimer > 0) return;

    // Right Stick: Camera / Aim look scaled by sensitivity
    if (Math.abs(gp.lookYaw) > 0.001 || Math.abs(gp.lookPitch) > 0.001) {
      this.camYaw -= gp.lookYaw * 2.75 * this.mouseSensitivity * dt;
      this.camPitch = Math.max(-0.85, Math.min(1.15, this.camPitch + gp.lookPitch * 2.05 * this.mouseSensitivity * dt));
    }

    // Left Stick double-flick: Shot-Dash emergency dodge
    if (gp.shotDashTrigger) {
      this.triggerShotDash(gp.shotDashTrigger.fwd, gp.shotDashTrigger.strafe);
    }

    // Face buttons, bumpers, D-Pad & system buttons
    if (gp.jumpPressed && !this.missionClearedAwaitingProceed) {
      this.triggerJump();
    }
    if (gp.shoulderPressed) {
      this.triggerShoulderWeapon();
    }
    if (gp.packPressed) {
      this.triggerBackpackOrMine();
    }
    if (gp.skillPressed) {
      this.triggerActiveSkill();
    }
    if (gp.switchUnitPressed) {
      this.switchControlUnit();
    }
    if (gp.interactPressed) {
      if (!this.tryQuickInteract()) {
        this.startReload();
      }
    }
    if (gp.reloadPressed) {
      this.startReload();
    }
    if (gp.dpadUpPressed) {
      this.setWingmanOrder('cover');
    } else if (gp.dpadRightPressed) {
      this.setWingmanOrder('follow');
    } else if (gp.dpadDownPressed) {
      this.setWingmanOrder('decoy');
    } else if (gp.dpadLeftPressed) {
      this.commandWingmanMoveToAim();
    }
  }

  private getJsHeapInfo(): { usedMb: number; limitMb: number; ratio: number } | null {
    const perf = performance as Performance & {
      memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
    };
    if (!perf.memory || !Number.isFinite(perf.memory.usedJSHeapSize)) return null;
    const usedMb = Math.round(perf.memory.usedJSHeapSize / (1024 * 1024));
    const limitMb = Math.max(1, Math.round(perf.memory.jsHeapSizeLimit / (1024 * 1024)));
    return { usedMb, limitMb, ratio: usedMb / limitMb };
  }

  private sampleLiveDiagnostics(dt: number): void {
    if (!isDebugMode()) return;
    if (dt > 0.0001 && dt < 0.25) {
      this.debugDiagAccumTime += dt;
      this.debugDiagFrames += 1;
    }
    if (this.debugDiagAccumTime < 1.0) return;

    const fps = Math.round(this.debugDiagFrames / this.debugDiagAccumTime);
    this.debugDiagAccumTime = 0;
    this.debugDiagFrames = 0;

    const aliveEnemies = this.enemies.filter((e) => e.alive).length;
    const aliveAllies = this.allyUnits.filter((a) => a.alive && !a.evacuated).length;
    const totalEntities = aliveEnemies + aliveAllies + (this.lead?.alive ? 1 : 0) + (this.wingman?.alive ? 1 : 0);
    const projCount = this.projectiles.length;
    const fxCount = this.particles.length + this.debrisList.length;
    const heap = this.getJsHeapInfo();

    updateDebugDiagnostics({
      fps,
      entities: totalEntities,
      projectiles: projCount,
      particles: fxCount,
      heapMb: heap ? heap.usedMb : null,
    });

    const elapsed = this.screen === 'playing' ? this.elapsedSec : null;
    if (this.screen === 'playing' && !this.paused) {
      if (fps > 0 && fps < 30) {
        debugLogThrottled(
          'perf_low_fps',
          'WARN',
          `FPS低下検知: ${fps}fps (機体:${totalEntities} 弾:${projCount} FX:${fxCount}${heap ? ` Heap:${heap.usedMb}MB` : ''})`,
          5000,
          elapsed
        );
      }
      if (totalEntities > 35 || projCount > 60 || fxCount > 180) {
        debugLogThrottled(
          'perf_high_load',
          'WARN',
          `エンティティ高負荷検知: 機体:${totalEntities} 弾:${projCount} FX/破片:${fxCount}`,
          6000,
          elapsed
        );
      }
    }
    if (heap && (heap.ratio >= 0.8 || heap.usedMb >= 350)) {
      debugLogThrottled(
        'perf_high_mem',
        'WARN',
        `JSヒープ使用量警戒: ${heap.usedMb}MB / ${heap.limitMb}MB (${Math.round(heap.ratio * 100)}%)`,
        10000,
        elapsed
      );
    }
  }

  private startLoop(): void {
    const tick = (time: number) => {
      requestAnimationFrame(tick);
      this.timer.update(time);
      const dt = Math.min(0.05, this.timer.getDelta());
      this.sampleLiveDiagnostics(dt);
      this.pollGamepadInputs(dt);
      if (this.screen !== 'commander_battle') {
        if (!this.paused) {
          this.step(dt);
        }
        this.renderer.render(this.scene, this.camera);
      }
    };
    requestAnimationFrame(tick);
  }

  public sim(seconds: number): void {
    const stepDt = 1 / 60;
    let remaining = Math.max(0, seconds);
    while (remaining > 0.0001) {
      const dt = Math.min(stepDt, remaining);
      this.step(dt);
      remaining -= dt;
    }
    this.renderer.render(this.scene, this.camera);
  }

  private step(dt: number): void {
    if (!this.ready) return;

    const nowSec = performance.now() * 0.001;
    for (const ez of this.world.extractions) {
      if (ez.ringMesh) {
        const s = 0.96 + Math.sin(nowSec * 3.0) * 0.04;
        ez.ringMesh.scale.set(s, s, 1);
      }
      if (ez.beaconMesh) {
        (ez.beaconMesh.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.abs(Math.sin(nowSec * 2.2)) * 0.16;
      }
    }
    for (const node of this.world.lootNodes) {
      if (!node.collected && node.beacon) {
        node.beacon.rotation.y += dt * (node.kind === 'enemy_drop' ? 4.2 : 2.2);
        node.beacon.position.y = (node.y ?? 0) + 2.55 + Math.sin(nowSec * 3.2 + node.x) * 0.22;
      }
    }
    if (this.pursuitZone) {
      const pulse = 0.95 + Math.sin(nowSec * 4.5) * 0.05;
      this.pursuitZone.ringMesh.scale.set(pulse, pulse, 1);
    }

    if (this.screen === 'cutscene' || this.screen === 'ending') {
      this.cutsceneShotTimer += dt;
      const t = this.cutsceneShotTimer;
      const shot = this.cutsceneShotIndex % 5;
      const leadX = this.lead?.x ?? -10;
      const leadZ = this.lead?.z ?? 292;

      // Keep both staged walkers alive with subtle breathing & scanner idle animation
      if (this.lead?.rig) {
        animateWalkerRig(this.lead.rig, dt, 0, 0, false, undefined, this.stats.locomotion, false, {
          grounded: true,
          dashing: false,
          flying: false,
          vy: 0,
          forwardVel: 0,
          strafeVel: 0,
          aimPitch: Math.sin(nowSec * 0.7) * 0.08,
          yaw: this.lead.yaw,
          weightFactor: 1.0,
        });
      }
      if (this.wingman?.rig) {
        animateWalkerRig(this.wingman.rig, dt, 0, 0, false, undefined, this.wingmanStats.locomotion, false, {
          grounded: true,
          dashing: false,
          flying: false,
          vy: 0,
          forwardVel: 0,
          strafeVel: 0,
          aimPitch: Math.cos(nowSec * 0.65) * 0.07,
          yaw: this.wingman.yaw,
          weightFactor: 1.0,
        });
      }

      let tx = 0;
      let ty = 14;
      let tz = 0;
      let lx = 0;
      let ly = 6;
      let lz = 0;

      if (shot === 0) {
        // Shot 0: Hero low-angle orbit around customized Lead & Wingman walkers
        const ang = 0.42 + t * 0.16;
        const dist = 24.5;
        tx = leadX + 5.5 + Math.sin(ang) * dist;
        ty = 8.4 + Math.sin(t * 0.55) * 1.1;
        tz = leadZ + 1.5 + Math.cos(ang) * dist;
        lx = leadX + 4.8;
        ly = 5.4;
        lz = leadZ + 1.5;
      } else if (shot === 1) {
        // Shot 1: Sweeping low-altitude industrial tracking shot across central sector
        const sweep = -82 + Math.sin(t * 0.22) * 62;
        tx = sweep;
        ty = 21 + Math.cos(t * 0.35) * 3.0;
        tz = 122 - t * 3.8;
        lx = 0;
        ly = 8;
        lz = -28;
      } else if (shot === 2) {
        // Shot 2: Diagonal tactical flyover across the combat corridor
        const pan = t * 0.17;
        tx = Math.cos(pan) * 104;
        ty = 35 + Math.sin(t * 0.3) * 2.5;
        tz = 42 + Math.sin(pan) * 80;
        lx = -12;
        ly = 7.5;
        lz = -40;
      } else if (shot === 3) {
        // Shot 3: High surveillance dive over hostile stronghold / objective sector
        const ang = -0.75 + t * 0.19;
        tx = Math.sin(ang) * 86;
        ty = Math.max(24, 44 - t * 1.4);
        tz = -105 + Math.cos(ang) * 64;
        lx = 0;
        ly = 6.5;
        lz = -148;
      } else {
        // Shot 4: Over-the-shoulder launch-ready pullback framing squad against battlefield horizon
        tx = leadX - 9.5 + t * 1.6;
        ty = 9.2 + t * 0.45;
        tz = leadZ + 22.0 + t * 1.1;
        lx = leadX + 6;
        ly = 6.5;
        lz = leadZ - 140;
      }

      // Subtle cinematic handheld drift
      tx += Math.sin(nowSec * 0.9) * 0.35;
      ty += Math.cos(nowSec * 1.15) * 0.22;

      if (!this.cutsceneCamInit) {
        this.cutsceneCamPos.set(tx, ty, tz);
        this.cutsceneCamLook.set(lx, ly, lz);
        this.cutsceneCamInit = true;
      } else {
        const blend = 1 - Math.exp(-3.4 * dt);
        this.cutsceneCamPos.x += (tx - this.cutsceneCamPos.x) * blend;
        this.cutsceneCamPos.y += (ty - this.cutsceneCamPos.y) * blend;
        this.cutsceneCamPos.z += (tz - this.cutsceneCamPos.z) * blend;
        this.cutsceneCamLook.x += (lx - this.cutsceneCamLook.x) * blend;
        this.cutsceneCamLook.y += (ly - this.cutsceneCamLook.y) * blend;
        this.cutsceneCamLook.z += (lz - this.cutsceneCamLook.z) * blend;
      }

      this.camera.position.copy(this.cutsceneCamPos);
      this.camera.lookAt(this.cutsceneCamLook);
      return;
    }

    if (this.screen !== 'playing') {
      this.titleOrbitAngle += dt * 0.12;
      const r = 98;
      this.camera.position.set(
        Math.sin(this.titleOrbitAngle) * r,
        34.0,
        165 + Math.cos(this.titleOrbitAngle) * 52
      );
      this.camera.lookAt(0, 8.0, 12);
      return;
    }

    // Dramatic slow-motion defeat sequence (CRT power-off + camera tilt + shockwave)
    if (this.defeatSeqTimer > 0) {
      this.defeatSeqTimer = Math.max(0, this.defeatSeqTimer - dt);
      const progress = 1 - this.defeatSeqTimer / 1.35;
      this.camShake = Math.max(0, this.camShake - dt * 1.4);
      this.camHitTilt = Math.min(0.42, this.camHitTilt + dt * 0.55);
      this.damageFlashEl.style.opacity = Math.min(0.92, 0.55 + progress * 0.35).toFixed(2);
      this.crtBlackoutEl.style.opacity = Math.min(0.95, progress * 1.15).toFixed(2);
      if (progress > 0.55) {
        this.crtBlackoutEl.classList.add('poweroff');
      }
      this.crtStaticEl.style.opacity = Math.min(0.85, 0.3 + progress * 0.55).toFixed(2);
      this.hudRootEl.classList.add('crt-glitch');

      const slowDt = dt * 0.25;
      this.updateDebris(slowDt);
      this.updateVfx(slowDt);
      this.updateSmokes(slowDt);
      this.updateParticles(slowDt);
      this.updateCamera(dt);
      if (this.defeatSeqTimer <= 0) {
        this.crtBlackoutEl.style.opacity = '0';
        this.crtBlackoutEl.classList.remove('poweroff');
        this.hudRootEl.classList.remove('crt-glitch');
        this.finishMission(false, this.defeatSeqReason);
      }
      return;
    }

    // Arena 1v1 Pre-Duel Opponent Intro Cutscene: slowly orbit around opponent mech while voice & quote play
    if (this.arenaIntroActive) {
      this.arenaIntroElapsed += dt;
      this.arenaIntroAngle += dt * 0.45;

      const opp = this.enemies.find((e) => e.alive);
      if (opp) {
        opp.yaw = Math.PI; // Face South toward the challenger
        opp.rig.root.position.set(opp.x, opp.y, opp.z);
        opp.rig.root.rotation.y = opp.yaw;
        animateWalkerRig(opp.rig, dt, 0, 0, false, undefined, 'biped', false, {
          grounded: true,
          flying: false,
          dashing: false,
          yaw: opp.yaw,
          aimPitch: 0,
        });
        opp.hpBarMesh.visible = false;

        const orbitDist = 14.5;
        const camX = opp.x + Math.sin(this.arenaIntroAngle) * orbitDist;
        const camZ = opp.z + Math.cos(this.arenaIntroAngle) * orbitDist;
        const camY = opp.y + 5.6 + Math.sin(this.arenaIntroElapsed * 0.65) * 0.65;
        this.camera.position.set(camX, camY, camZ);
        this.camera.lookAt(opp.x, opp.y + 4.0, opp.z);
      }
      if (this.lead?.rig) {
        animateWalkerRig(this.lead.rig, dt, 0, 0, false, undefined, this.stats.locomotion, false, {
          grounded: true,
          flying: false,
          dashing: false,
          yaw: this.lead.yaw,
          aimPitch: 0,
        });
      }

      // Auto-transition to combat shortly after the pre-duel intro voice finishes
      if (this.arenaIntroVoiceDone) {
        this.arenaIntroAutoDismissTimer -= dt;
        if (this.arenaIntroAutoDismissTimer <= 0) {
          this.dismissArenaIntro();
          return;
        }
      }

      // Allow any hardware gamepad button press after 0.25s grace period to start combat
      if (this.arenaIntroElapsed >= 0.25 && typeof navigator !== 'undefined' && navigator.getGamepads) {
        const pads = navigator.getGamepads();
        for (const pad of pads) {
          if (pad && pad.buttons.some((b) => b && b.pressed)) {
            this.dismissArenaIntro();
            break;
          }
        }
      }
      return;
    }

    this.elapsedSec += dt;
    if (dt > 0.0001 && dt < 0.25) {
      this.debugFpsAccumTime += dt;
      this.debugFpsFrames += 1;
      this.debugMissionTotalTime += dt;
      this.debugMissionTotalFrames += 1;
    }
    if (isDebugMode() && this.elapsedSec >= this.debugSummaryNextSec) {
      const avgFps =
        this.debugFpsAccumTime > 0.05 ? Math.round(this.debugFpsFrames / this.debugFpsAccumTime) : 60;
      const aliveEnemies = this.enemies.filter((e) => e.alive).length;
      const aliveAllies = this.allyUnits.filter((a) => a.alive && !a.evacuated).length;
      const allySummary =
        this.allyUnits.length > 0 ? `味方:${aliveAllies}/${this.allyUnits.length} ` : '';
      const heap = this.getJsHeapInfo();
      const heapStr = heap ? ` Heap:${heap.usedMb}MB` : '';
      debugLog(
        'STAT',
        `定期集計: 平均FPS:${avgFps}${heapStr} / 稼働(${allySummary}敵:${aliveEnemies} 弾:${this.projectiles.length}) / 与ダメ:自機${Math.round(this.debugDamageDealtPlayer)}+味方${Math.round(this.debugDamageDealtAlly)} / 被ダメ:自機${Math.round(this.debugDamageTakenPlayer)} 味方${Math.round(this.debugDamageTakenAlly)}`,
        this.elapsedSec
      );
      this.debugFpsAccumTime = 0;
      this.debugFpsFrames = 0;
      this.debugSummaryNextSec += 30;
    }
    // Slight passive alert decay if not in pursuit
    if (!this.pursuitTriggered) {
      this.alertLevel = Math.max(10, this.alertLevel - dt * 0.45);
    }

    // Update visor / CRT damage feedback overlays at full real-time dt
    this.camShakeTime += dt;
    const isPilotLowHp = this.activeUnit === 'pilot' && this.pilot.hp > 0 && this.pilot.hp < 100;
    const pilotPainPulse = isPilotLowHp ? 0.16 + Math.abs(Math.sin(nowSec * 5.2)) * 0.14 : 0;

    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
      const frac = Math.min(1, this.damageFlashTimer / Math.max(0.12, this.damageFlashMax));
      const baseOp = this.damageFlashIsPilot ? 0.92 : this.damageFlashHeavy ? 0.88 : 0.72;
      const op = Math.max(pilotPainPulse, Math.pow(frac, 0.72) * baseOp);
      this.damageFlashEl.style.opacity = Math.min(0.95, op).toFixed(2);
      this.damageFlashEl.classList.toggle('pilot-hit', this.damageFlashIsPilot || isPilotLowHp);
      this.damageFlashEl.classList.toggle('heavy-hit', !this.damageFlashIsPilot && this.damageFlashHeavy);
    } else if (pilotPainPulse > 0.01) {
      this.damageFlashEl.style.opacity = pilotPainPulse.toFixed(2);
      this.damageFlashEl.classList.add('pilot-hit');
      this.damageFlashEl.classList.remove('heavy-hit');
    } else {
      this.damageFlashEl.style.opacity = '0';
      this.damageFlashEl.classList.remove('heavy-hit', 'pilot-hit');
    }

    if (this.visorChromaEl) {
      if (this.visorChromaTimer > 0) {
        this.visorChromaTimer = Math.max(0, this.visorChromaTimer - dt);
        const chromaOp = Math.min(0.9, this.visorChromaTimer * 3.4);
        const tearX = (Math.random() - 0.5) * 8 * chromaOp;
        this.visorChromaEl.style.opacity = chromaOp.toFixed(2);
        this.visorChromaEl.style.transform = `translate3d(${tearX.toFixed(1)}px, 0, 0)`;
        this.visorChromaEl.classList.toggle('pilot-hit', this.damageFlashIsPilot);
      } else {
        this.visorChromaEl.style.opacity = '0';
        this.visorChromaEl.style.transform = '';
      }
    }

    if (this.armorWarnEl) {
      if (this.armorWarnTimer > 0) {
        this.armorWarnTimer = Math.max(0, this.armorWarnTimer - dt);
        this.armorWarnEl.classList.add('active');
        this.armorWarnEl.classList.toggle('pilot-hit', this.damageFlashIsPilot);
      } else {
        this.armorWarnEl.classList.remove('active', 'pilot-hit');
      }
    }

    if (this.hitDirTimer > 0) {
      this.hitDirTimer = Math.max(0, this.hitDirTimer - dt);
      const frac = Math.min(1, this.hitDirTimer / Math.max(0.2, this.hitDirMax));
      const popScale = 1.0 + (this.hitDirHeavy ? 0.22 : 0.1) * Math.pow(frac, 2.2);
      this.hitDirArcEl.style.opacity = Math.min(0.98, frac * 1.45).toFixed(2);
      this.hitDirArcEl.style.transform = `rotate(${this.hitDirAngle.toFixed(1)}deg) scale(${popScale.toFixed(3)})`;
      this.hitDirArcEl.classList.toggle('heavy', this.hitDirHeavy);
      this.hitDirArcEl.classList.toggle('pilot-hit', this.hitDirIsPilot);
    } else {
      this.hitDirArcEl.style.opacity = '0';
      this.hitDirArcEl.classList.remove('heavy', 'pilot-hit');
    }

    if (this.crtGlitchTimer > 0) {
      this.crtGlitchTimer = Math.max(0, this.crtGlitchTimer - dt);
      this.hudRootEl.classList.add('crt-glitch');
      this.hudRootEl.classList.toggle('crt-glitch-heavy', this.crtGlitchHeavy && this.crtGlitchTimer > 0.08);
    } else {
      this.crtGlitchHeavy = false;
      this.hudRootEl.classList.remove('crt-glitch', 'crt-glitch-heavy');
    }

    // Decay per-part armor hit flash timers
    this.partHitFlash.head = Math.max(0, this.partHitFlash.head - dt * 2.4);
    this.partHitFlash.arms = Math.max(0, this.partHitFlash.arms - dt * 2.4);
    this.partHitFlash.torso = Math.max(0, this.partHitFlash.torso - dt * 2.4);
    this.partHitFlash.legs = Math.max(0, this.partHitFlash.legs - dt * 2.4);

    // Subtle cockpit CRT HUD micro-jolt synced to heavy impact trauma
    const traumaSq = this.camTrauma * this.camTrauma;
    if (traumaSq > 0.02) {
      const hudAmp = Math.min(11, traumaSq * 10.5);
      const hjx = Math.sin(this.camShakeTime * 68) * hudAmp + (Math.random() - 0.5) * hudAmp * 0.5;
      const hjy = Math.cos(this.camShakeTime * 54) * hudAmp * 0.85;
      this.hudRootEl.style.transform = `translate3d(${hjx.toFixed(1)}px, ${hjy.toFixed(1)}px, 0)`;
    } else if (this.hudRootEl.style.transform) {
      this.hudRootEl.style.transform = '';
    }

    // Smooth decay of camera shake, trauma, impact recoil & hit marker (always real-time)
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.wingmanHitFlashTimer = Math.max(0, this.wingmanHitFlashTimer - dt);
    this.allyRadioCooldown.lead = Math.max(0, this.allyRadioCooldown.lead - dt);
    this.allyRadioCooldown.wingman = Math.max(0, this.allyRadioCooldown.wingman - dt);
    this.radioChatter.update(dt);
    if (this.killStreakWindowTimer > 0) {
      this.killStreakWindowTimer = Math.max(0, this.killStreakWindowTimer - dt);
      if (this.killStreakWindowTimer <= 0) {
        this.killStreakCount = 0;
      }
    }
    if (this.prepChatterPending && !this.missionClearedAwaitingProceed && this.missionClearTimer <= 0) {
      this.prepChatterDelayTimer -= dt;
      if (this.prepChatterDelayTimer <= 0 && !this.voice.isSpeaking()) {
        const cat = this.prepChatterPending;
        this.prepChatterPending = null;
        this.tryEmitCombatRadio(cat);
      }
    }
    if (!this.missionClearedAwaitingProceed && this.missionClearTimer <= 0) {
      this.outnumberedCheckTimer -= dt;
      if (this.outnumberedCheckTimer <= 0) {
        this.outnumberedCheckTimer = 1.6;
        const pPos = this.getPlayerPos();
        let nearbyAlerted = 0;
        for (const e of this.enemies) {
          if (!e.alive || !e.alerted) continue;
          if (Math.hypot(e.x - pPos.x, e.z - pPos.z) <= 58) {
            nearbyAlerted++;
            if (nearbyAlerted >= 3) break;
          }
        }
        if (nearbyAlerted >= 3) {
          this.tryEmitCombatRadio('outnumbered');
        }
      }
    }
    this.camShake = Math.max(0, this.camShake - dt * 2.85);
    this.camTrauma = Math.max(0, this.camTrauma - dt * 1.95);
    this.camKickPitch *= Math.exp(-9.2 * dt);
    this.camKickYaw *= Math.exp(-10.5 * dt);
    this.camKickRoll *= Math.exp(-8.2 * dt);
    this.camHitTilt *= Math.exp(-5.4 * dt);
    this.camFovKick *= Math.exp(-8.8 * dt);
    this.camLagOffset.multiplyScalar(Math.exp(-11.0 * dt));

    if (this.keys.has('ArrowLeft')) this.camYaw += dt * 2.45;
    if (this.keys.has('ArrowRight')) this.camYaw -= dt * 2.45;

    // Brief punchy hit-stop on heavy impacts (camera & look still update at full real-time dt!)
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.updateCamera(dt);
      this.pushHud(dt);
      return;
    }

    // Subtle micro-time-dilation tail after heavy impacts for kinetic weight without sluggish controls
    let simDt = dt;
    if (this.hitSlowMoTimer > 0) {
      this.hitSlowMoTimer = Math.max(0, this.hitSlowMoTimer - dt);
      simDt = dt * 0.48;
    }

    if (this.activeUnit === 'pilot') {
      this.audio.setThrusterActive(false);
      this.updatePilot(simDt);
    } else {
      const u = this.getControlledWalker()!;
      this.updatePlayerWalker(u, simDt);
      // Continuous sparking & smoke from critically damaged mech
      const lowPart = u.armor.torso < 38 || u.armor.legs < 30 || u.armor.arms < 30 || u.armor.head < 30;
      if (lowPart) {
        this.dmgSmokeTimer -= simDt;
        if (this.dmgSmokeTimer <= 0) {
          this.dmgSmokeTimer = u.armor.torso < 25 ? 0.16 : 0.32;
          this.spawnSparks(
            u.x + (Math.random() - 0.5) * 1.6,
            u.y + 3.2 + Math.random() * 1.6,
            u.z + (Math.random() - 0.5) * 1.6,
            Math.random() < 0.45 ? 0x3b3d3a : 0xff9d3b,
            3
          );
        }
      }
    }

    const aiWing = this.getAiWingman();
    if (aiWing) {
      this.updateAiWingman(aiWing, simDt);
    }

    this.updateDrone(simDt);
    this.updateEnemies(simDt);
    this.updateEnemyPilots(simDt);
    this.updateMines(simDt);
    this.updateAllyUnits(simDt);
    this.updateProjectiles(simDt);
    this.updateDebris(simDt);
    this.updateVfx(simDt);
    this.updateSmokes(simDt);
    this.updateParticles(simDt);
    if (this.activePlugin) {
      this.activePlugin.onStep(this.createPluginContext(), simDt);
    }
    this.checkBoundaryWithdrawal(simDt);
    this.updateExtraction(simDt);
    this.updateCamera(dt);
    this.pushHud(dt);

    // Update adaptive stage-specific and Ace-specific BGM smoothly
    const pPos = this.getPlayerPos();
    let engagedAce: (typeof this.enemies)[number] | null = null;
    let engagedAceDist = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || !e.isAce) continue;
      const d = Math.hypot(e.x - pPos.x, e.z - pPos.z);
      if (e.alerted || e.spotAnnounced || d < 95) {
        if (d < engagedAceDist) {
          engagedAceDist = d;
          engagedAce = e;
        }
      }
    }
    const aceEngaged = Boolean(engagedAce);
    const inCombat = this.enemies.some((e) => e.alive && e.alerted && e.investigateTimer > 2.5);
    const activeWalker = this.getControlledWalker();
    const criticallyDamaged = activeWalker ? activeWalker.armor.torso < 28 : this.damageFlashTimer > 0.05;
    this.audio.setMusicContext({
      screen: this.screen,
      mapId: this.currentMapId,
      onFoot: this.activeUnit === 'pilot',
      alertLevel: this.alertLevel,
      pursuitActive: Boolean(this.pursuitZone),
      inCombat,
      damaged: criticallyDamaged,
      aceEngaged,
      aceVariantId: engagedAce?.variantId ?? null,
    });

    // Feed real-time combat telemetry to enhanced cockpit/pilot ambience & warning system
    let closestMissileDist: number | null = null;
    for (const p of this.projectiles) {
      if (!p.fromEnemy || p.visualKind !== 'missile') continue;
      const md = Math.hypot(p.x - pPos.x, p.z - pPos.z);
      if (closestMissileDist === null || md < closestMissileDist) {
        closestMissileDist = md;
      }
    }
    const activeStats = activeWalker ? this.getUnitStats(activeWalker) : null;
    const isMoving = activeWalker ? Math.hypot(activeWalker.vx, activeWalker.vz) > 1.2 : false;
    this.audio.updateCombatAudioState(
      {
        active: this.screen === 'playing' && !this.paused,
        onFoot: this.activeUnit === 'pilot',
        alive: activeWalker ? activeWalker.alive : this.pilot.hp > 0,
        armor: activeWalker ? activeWalker.armor : null,
        pilotHp: this.pilot.hp,
        heat: activeWalker ? activeWalker.heat : 0,
        overheatLimit: activeStats ? activeStats.overheatLimit : 100,
        moving: isMoving,
        closestMissileDist,
      },
      dt
    );
  }

  private getMeleeAnimStyle(weaponId: string, spec: WeaponSpec): MeleeAnimStyle {
    if (weaponId === 'wpn_pilebunker') return 'thrust';
    if (weaponId === 'wpn_impact_hammer') return 'smash';
    if (weaponId === 'wpn_power_knuckle') return 'punch';
    if (spec.damageType === 'blunt') return spec.splashRadius >= 4.5 ? 'smash' : 'punch';
    return 'slash';
  }

  private getRangedRecoilStyle(spec: WeaponSpec): RangedRecoilStyle {
    if (
      spec.recoil >= 1.5 ||
      spec.visualKind === 'rocket' ||
      spec.visualKind === 'missile' ||
      spec.visualKind === 'rail' ||
      spec.visualKind === 'heavy_slug' ||
      spec.visualKind === 'sniper' ||
      spec.visualKind === 'shotgun' ||
      spec.visualKind === 'grenade' ||
      spec.visualKind === 'beam'
    ) {
      return 'heavy';
    }
    if (
      spec.fireInterval <= 0.15 ||
      spec.recoil <= 0.7 ||
      spec.visualKind === 'smg' ||
      spec.visualKind === 'gatling' ||
      spec.visualKind === 'pulse' ||
      spec.visualKind === 'flame'
    ) {
      return 'light';
    }
    return 'medium';
  }

  private performMeleeAttack(
    u: WalkerUnit,
    spec: WeaponSpec,
    st: ComputedWalkerStats,
    isLeft: boolean,
    customWeaponName?: string
  ): void {
    const dmg = Math.round(spec.damage * st.damageMult * st.meleeDamageMult);
    const range = spec.meleeRange ?? 10.5;
    const arc = spec.meleeArc ?? 1.0;
    const lunge = (spec.meleeLunge ?? 12) * st.meleeLungeMult;
    const weaponId = customWeaponName ? 'bare_hand_punch' : isLeft ? st.weaponL.id : st.weaponR.id;
    const meleeStyle = customWeaponName ? 'punch' : this.getMeleeAnimStyle(weaponId, spec);

    triggerWalkerMeleeSwing(u.rig, isLeft, meleeStyle);
    const comboStep = isLeft ? u.rig.meleeComboL : u.rig.meleeComboR;
    const isBackhand = comboStep % 2 === 1;

    // Tactile melee swing camera punch & directional roll synced to swing arc
    const swingSideSign = isLeft ? -1 : 1;
    this.camFovKick = Math.max(this.camFovKick, meleeStyle === 'smash' ? 3.8 : 2.6);
    this.camKickRoll += (isBackhand ? -1 : 1) * swingSideSign * (meleeStyle === 'smash' ? 0.036 : 0.026);
    this.camKickPitch = Math.max(-0.18, this.camKickPitch + (meleeStyle === 'smash' ? 0.045 : -0.02));
    this.camShake = Math.max(this.camShake, meleeStyle === 'smash' || meleeStyle === 'thrust' ? 0.24 : 0.14);

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;

    // Lunge impulse forward into the strike
    u.vx += fwdX * lunge;
    u.vz += fwdZ * lunge;

    const sideSign = isLeft ? -1.85 : 1.85;
    const fxX = u.x + cosY * sideSign * 0.5 + fwdX * (range * 0.55);
    const fxY = u.y + 4.0;
    const fxZ = u.z - sinY * sideSign * 0.5 + fwdZ * (range * 0.55);

    if (spec.damageType === 'laser') {
      // High-Frequency Laser Blade wide glowing energy slash arc & luminous trail (alternating diagonal combo tilt!)
      const tilt = (isLeft ? -0.3 : 0.3) * (isBackhand ? -1 : 1);
      const outerMat = new THREE.MeshBasicMaterial({
        color: spec.projectileColor,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      });
      const outerGeo = new THREE.RingGeometry(range * 0.28, range * 0.85, 24, 1, -arc * 0.68, arc * 1.36);
      const outerSlash = new THREE.Mesh(outerGeo, outerMat);
      outerSlash.position.set(u.x, u.y + 4.2, u.z);
      outerSlash.rotation.order = 'YXZ';
      outerSlash.rotation.y = this.camYaw + Math.PI / 2;
      outerSlash.rotation.x = -Math.PI / 2 + tilt;
      this.scene.add(outerSlash);
      this.vfxList.push({
        mesh: outerSlash,
        life: 0.3,
        maxLife: 0.3,
        expandRate: 4.0,
        fadeMat: outerMat,
        disposeGeo: true,
      });

      // Inner incandescent white-cyan plasma edge
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xeaffff,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
      });
      const coreGeo = new THREE.RingGeometry(range * 0.52, range * 0.8, 24, 1, -arc * 0.64, arc * 1.28);
      const coreSlash = new THREE.Mesh(coreGeo, coreMat);
      coreSlash.position.set(u.x, u.y + 4.26, u.z);
      coreSlash.rotation.order = 'YXZ';
      coreSlash.rotation.y = this.camYaw + Math.PI / 2;
      coreSlash.rotation.x = -Math.PI / 2 + tilt;
      this.scene.add(coreSlash);
      this.vfxList.push({
        mesh: coreSlash,
        life: 0.24,
        maxLife: 0.24,
        expandRate: 4.4,
        fadeMat: coreMat,
        disposeGeo: true,
      });

      // Luminous plasma sparks swept along the slash arc
      for (let i = -2; i <= 2; i++) {
        const a = this.camYaw + i * (arc * 0.28);
        const sx = u.x - Math.sin(a) * (range * 0.62);
        const sz = u.z - Math.cos(a) * (range * 0.62);
        this.spawnSparks(sx, fxY + i * tilt * 1.4, sz, i % 2 === 0 ? 0x38f6ff : 0xe8ffff, 5);
      }
    } else if (spec.damageType === 'piercing') {
      // Piercing spike/blade thrust or slash arc VFX
      const dir = new THREE.Vector3(fwdX, -Math.sin(this.camPitch) * 0.4, fwdZ).normalize();
      this.spawnLineBeam(
        u.x + cosY * sideSign,
        u.y + 4.1,
        u.z - sinY * sideSign,
        dir,
        range,
        spec.projectileColor,
        arc > 1.0 ? 0.38 : 0.28,
        0.22
      );
      if (meleeStyle === 'thrust') {
        // Pile bunker supersonic shock rings along the thrust vector
        for (let k = 1; k <= 3; k++) {
          const dist = k * (range * 0.26);
          const rMat = new THREE.MeshBasicMaterial({ color: 0xffe484, transparent: true, opacity: 0.9 });
          const ring = new THREE.Mesh(this.railRingGeo, rMat);
          ring.position.set(u.x + fwdX * dist, u.y + 4.05, u.z + fwdZ * dist);
          ring.scale.setScalar(0.65 + k * 0.25);
          ring.lookAt(ring.position.x + fwdX, ring.position.y, ring.position.z + fwdZ);
          this.scene.add(ring);
          this.vfxList.push({ mesh: ring, life: 0.24, maxLife: 0.24, expandRate: 7.5, fadeMat: rMat });
        }
      } else if (arc > 1.0) {
        // Wide glowing slash crescent ring (alternating diagonal tilt)
        const tilt = (isLeft ? -0.24 : 0.24) * (isBackhand ? -1 : 1);
        const slashMat = new THREE.MeshBasicMaterial({ color: spec.projectileColor, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
        const slashGeo = new THREE.RingGeometry(range * 0.3, range * 0.72, 18, 1, -arc * 0.62, arc * 1.24);
        const slashMesh = new THREE.Mesh(slashGeo, slashMat);
        slashMesh.position.set(u.x, u.y + 4.1, u.z);
        slashMesh.rotation.order = 'YXZ';
        slashMesh.rotation.y = this.camYaw + Math.PI / 2;
        slashMesh.rotation.x = -Math.PI / 2 + tilt;
        this.scene.add(slashMesh);
        this.vfxList.push({ mesh: slashMesh, life: 0.24, maxLife: 0.24, expandRate: 3.8, fadeMat: slashMat, disposeGeo: true });
      }
      this.spawnSparks(fxX, fxY, fxZ, spec.projectileColor, 16);
    } else {
      // Blunt heavy shockwave slam / power knuckle impact VFX
      this.spawnShockwave(fxX, fxY - 0.6, fxZ, Math.max(3.6, spec.splashRadius || 4.2), spec.projectileColor);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe49c, transparent: true, opacity: 0.88 });
      const ring = new THREE.Mesh(this.railRingGeo, ringMat);
      ring.position.set(fxX, fxY - 0.5, fxZ);
      ring.rotation.x = Math.PI / 2;
      ring.scale.setScalar(1.4);
      this.scene.add(ring);
      this.vfxList.push({ mesh: ring, life: 0.3, maxLife: 0.3, expandRate: 12.0, fadeMat: ringMat });
      this.spawnSparks(fxX, fxY, fxZ, spec.projectileColor, 20);
    }

    const isBarePunch = customWeaponName === '素手パンチ';
    let hitAny = false;
    const minCos = Math.cos(arc);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - u.x;
      const dz = e.z - u.z;
      const dist = Math.hypot(dx, dz);
      const reach = range + (e.role === 'heavy' ? 2.6 : 1.8);
      if (dist <= reach) {
        const dot = dist > 0.01 ? (dx / dist) * fwdX + (dz / dist) * fwdZ : 1;
        if (dot >= minCos || dist < 4.5) {
          hitAny = true;
          const meleeWeaponName = customWeaponName ?? (isLeft ? st.weaponL.name : st.weaponR.name);
          this.damageEnemy(e, dmg, e.x, e.z, true, spec.damageType, '自機', meleeWeaponName);
          this.spawnSparks(e.x, e.y + 3.8, e.z, spec.projectileColor, isBarePunch ? 18 : 14);
          this.spawnSparks(e.x, e.y + 3.8, e.z, 0xffffff, isBarePunch ? 10 : 6);
          // Heavy knockback, velocity shove & brief stagger on melee impact
          if (e.alive) {
            const kb = isBarePunch ? 6.2 : spec.damageType === 'blunt' ? 5.8 : spec.damageType === 'laser' ? 3.2 : 2.8;
            const pushed = resolveCircleAABB(e.x + fwdX * kb, e.z + fwdZ * kb, 2.0, this.world.colliders, this.world.mapLimit);
            e.x = pushed.x;
            e.z = pushed.z;
            if (isBarePunch || spec.damageType === 'blunt') {
              e.vx += fwdX * (isBarePunch ? 18.0 : 15.0);
              e.vz += fwdZ * (isBarePunch ? 18.0 : 15.0);
              e.fireCooldown = Math.max(e.fireCooldown, isBarePunch ? 0.45 : 0.55);
              if (e.arenaParity) {
                e.arenaParity.handR.fireCooldown = Math.max(e.arenaParity.handR.fireCooldown, isBarePunch ? 0.45 : 0.55);
                e.arenaParity.handL.fireCooldown = Math.max(e.arenaParity.handL.fireCooldown, isBarePunch ? 0.45 : 0.55);
              }
            }
          }
        }
      }
    }
    for (const dtTarget of this.destructibleTargets) {
      if (!dtTarget.alive) continue;
      const dx = dtTarget.x - u.x;
      const dz = dtTarget.z - u.z;
      const dist = Math.hypot(dx, dz);
      const reach = range + dtTarget.radius;
      if (dist <= reach) {
        const dot = dist > 0.01 ? (dx / dist) * fwdX + (dz / dist) * fwdZ : 1;
        if (dot >= minCos || dist < dtTarget.radius + 3.0) {
          hitAny = true;
          this.damageDestructibleTarget(dtTarget, Math.round(dmg * 1.15), dtTarget.x, dtTarget.z);
          this.spawnSparks(dtTarget.x, dtTarget.y + 3.0, dtTarget.z, spec.projectileColor, 12);
        }
      }
    }
    if (this.activePlugin?.onMeleeHitCheck) {
      if (this.activePlugin.onMeleeHitCheck(this.createPluginContext(), u.x, u.z, fwdX, fwdZ, range, dmg)) {
        hitAny = true;
      }
    }
    for (const ep of this.enemyPilots) {
      if (!ep.alive || ep.invulnTimer > 0) continue;
      const dx = ep.x - u.x;
      const dz = ep.z - u.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= range) {
        const dot = dist > 0.01 ? (dx / dist) * fwdX + (dz / dist) * fwdZ : 1;
        if (dot >= minCos || dist < 4.0) {
          hitAny = true;
          this.killEnemyPilot(ep, false);
        }
      }
    }
    if (hitAny) {
      // Crisp hitstop, tactile impact SFX, inward FOV punch & directional camera jolt on melee contact
      const impactHitStop = meleeStyle === 'smash' || meleeStyle === 'thrust' ? 0.056 : isBarePunch ? 0.048 : 0.036;
      this.hitStopTimer = Math.max(this.hitStopTimer, impactHitStop);
      this.audio.playMeleeImpact(meleeStyle === 'smash' || meleeStyle === 'thrust' ? 'heavy' : 'punch');
      this.camShake = Math.max(this.camShake, meleeStyle === 'smash' || meleeStyle === 'thrust' ? 0.46 : isBarePunch ? 0.36 : 0.32);
      this.camFovKick = Math.min(this.camFovKick, isBarePunch ? -3.2 : meleeStyle === 'smash' ? -4.2 : -2.4);
      this.camKickRoll += (isBackhand ? -1 : 1) * swingSideSign * (isBarePunch ? 0.032 : 0.022);
      this.spawnShockwave(fxX, fxY, fxZ, meleeStyle === 'smash' ? 4.8 : isBarePunch ? 3.8 : 3.2, spec.projectileColor);
      if (spec.splashRadius > 0) {
        this.applySplashExplosion(fxX, fxY - 1.0, fxZ, spec.splashRadius, Math.round(dmg * 0.45), false, spec.damageType, {
          attacker: '自機',
          weapon: customWeaponName ?? (isLeft ? st.weaponL.name : st.weaponR.name),
        });
      }
    }
  }

  private throwEmptyHandWeapon(
    u: WalkerUnit,
    hand: HandWeaponState,
    spec: WeaponSpec,
    st: ComputedWalkerStats,
    isLeft: boolean
  ): void {
    hand.thrown = true;
    hand.reloading = false;
    hand.reloadTimer = 0;
    hand.ammo = 0;
    hand.reserveAmmo = 0;
    hand.fireCooldown = 0.56;

    const origName = isLeft ? st.weaponL.name : st.weaponR.name;
    const handLabel = isLeft ? '左手' : '右手';
    const thrownMesh = detachWalkerHandWeapon(u.rig, isLeft);
    triggerWalkerMeleeSwing(u.rig, isLeft, 'throw');

    const sideSignDir = isLeft ? -1 : 1;
    this.camFovKick = Math.max(this.camFovKick, 3.2);
    this.camKickRoll += sideSignDir * 0.036;
    this.camKickPitch = Math.max(-0.14, this.camKickPitch - 0.032);
    this.camShake = Math.max(this.camShake, 0.22);
    this.audio.playWeaponThrowWhoosh();

    const sideSign = isLeft ? -1.85 : 1.85;
    const mx = u.x + Math.cos(this.camYaw) * sideSign - Math.sin(this.camYaw) * 2.2;
    const my = u.y + 4.35;
    const mz = u.z - Math.sin(this.camYaw) * sideSign - Math.cos(this.camYaw) * 2.2;

    const throwSpeed = 68;
    const dir = this.getAimDirection(0.008, mx, my, mz, throwSpeed);
    dir.y += 0.065;
    dir.normalize();

    const throwDmg = Math.round((34 + Math.min(18, spec.recoil * 7)) * st.damageMult * st.meleeDamageMult);
    this.spawnProjectile({
      x: mx,
      y: my,
      z: mz,
      dir,
      speed: throwSpeed,
      fromEnemy: false,
      damage: throwDmg,
      damageType: 'blunt',
      visualKind: 'grenade',
      gravity: 12.5,
      drag: 0.08,
      accel: 0,
      splashRadius: 0,
      homing: false,
      pierceFrontArmor: true,
      life: 2.4,
      color: 0xffd27a,
      scale: 1.5,
      attacker: '自機',
      weapon: `${origName}（投擲）`,
      customMesh: thrownMesh ?? undefined,
      spinSpeed: 18.5,
      knockback: 8.5,
    });

    this.hud.setRadioMessage(`システム「${handLabel}武装『${origName}』を投擲！ 以後${handLabel}は素手パンチ攻撃へ移行！」`);
    debugLog('COMBAT', `武器投擲(自機): ${handLabel}[${origName}] → 素手パンチ移行 (dmg=${throwDmg})`, this.elapsedSec);
  }

  private updateHandWeapon(
    u: WalkerUnit,
    hand: HandWeaponState,
    spec: WeaponSpec,
    st: ComputedWalkerStats,
    wantFire: boolean,
    isLeft: boolean,
    dt: number
  ): void {
    if (hand.reloading && !hand.thrown) {
      hand.reloadTimer -= dt * (u.overdriveTimer > 0 ? 1.5 : 1.0);
      if (hand.reloadTimer <= 0) {
        hand.reloading = false;
        const needed = hand.maxAmmo - hand.ammo;
        const take = Math.min(needed, hand.reserveAmmo);
        hand.ammo += take;
        hand.reserveAmmo -= take;
      }
    }

    hand.fireCooldown = Math.max(0, hand.fireCooldown - dt);
    if (wantFire && !hand.reloading && hand.fireCooldown <= 0) {
      // Thrown empty gun -> this hand now attacks exclusively with bare-handed punches!
      if (hand.thrown) {
        if (u.heat < st.overheatLimit + 1) {
          const armRateMult = u.armor.arms < 45 ? 1.45 : 1.0;
          const overdriveActive = u.overdriveTimer > 0;
          hand.fireCooldown =
            BARE_HAND_PUNCH_SPEC.fireInterval *
            armRateMult *
            (overdriveActive ? 0.68 : 1.0) *
            st.meleeCooldownMult;
          u.heat = Math.min(100, u.heat + BARE_HAND_PUNCH_SPEC.heatPerShot * (overdriveActive ? 0.4 : 1.0));
          this.audio.playWeaponSound('melee_blunt');
          this.raiseAlert(0.5);
          this.performMeleeAttack(u, BARE_HAND_PUNCH_SPEC, st, isLeft, '素手パンチ');
        }
        return;
      }

      if ((spec.isMelee || hand.ammo > 0) && u.heat < st.overheatLimit + 1) {
        const armRateMult = u.armor.arms < 45 ? 1.55 : 1.0;
        const armSpreadMult = u.armor.arms < 45 ? 1.8 : 1.0;
        const overdriveActive = u.overdriveTimer > 0;
        const spread = spec.spread * st.spreadMult * armSpreadMult;
        hand.fireCooldown =
          spec.fireInterval *
          armRateMult *
          (overdriveActive ? 0.68 : 1.0) *
          (spec.isMelee ? st.meleeCooldownMult : 1.0);
        if (!spec.isMelee) {
          hand.ammo--;
        }
        u.heat = Math.min(100, u.heat + spec.heatPerShot * (overdriveActive ? 0.4 : 1.0));
        this.audio.playWeaponSound(spec.sound);
        this.raiseAlert(spec.splashRadius > 0 ? 2.8 : 0.7);

        if (spec.isMelee) {
          this.performMeleeAttack(u, spec, st, isLeft);
          return;
        }

        const recoilStyle = this.getRangedRecoilStyle(spec);
        triggerWalkerRangedFire(u.rig, isLeft, spec.recoil * st.rangedRecoilMult, recoilStyle);

        // Weapon-scaled camera kickback & shake so shooting feels kinetic (dampened by Pilot Fire Control)
        const sideSignDir = isLeft ? -1 : 1;
        const recM = st.rangedRecoilMult;
        if (recoilStyle === 'heavy') {
          this.camShake = Math.max(this.camShake, 0.24 * recM);
          this.camKickPitch = Math.max(-0.16, this.camKickPitch - 0.042 * recM);
          this.camKickRoll += sideSignDir * 0.018 * recM;
        } else if (recoilStyle === 'medium') {
          this.camShake = Math.max(this.camShake, 0.11 * recM);
          this.camKickPitch = Math.max(-0.12, this.camKickPitch - 0.016 * recM);
          this.camKickRoll += sideSignDir * 0.007 * recM;
        } else {
          this.camShake = Math.max(this.camShake, 0.055 * recM);
          this.camKickPitch = Math.max(-0.1, this.camKickPitch - 0.007 * recM);
        }

        const sideSign = isLeft ? -1.85 : 1.85;
        const mx = u.x + Math.cos(this.camYaw) * sideSign - Math.sin(this.camYaw) * 2.45;
        const my = u.y + 4.35;
        const mz = u.z - Math.sin(this.camYaw) * sideSign - Math.cos(this.camYaw) * 2.45;
        const dmg = Math.round(spec.damage * st.damageMult * st.rangedDamageMult);

        // Weapon-specific muzzle flash + brass shell ejection for ballistic weapons!
        const flashScale =
          spec.visualKind === 'shotgun' || spec.visualKind === 'heavy_slug' || spec.visualKind === 'rail'
            ? 1.55
            : spec.visualKind === 'rocket' || spec.visualKind === 'missile' || spec.visualKind === 'plasma' || spec.visualKind === 'grenade'
            ? 1.6
            : spec.visualKind === 'laser' || spec.visualKind === 'pulse'
            ? 1.15
            : 0.92;
        this.spawnMuzzleFlash(mx, my, mz, spec.projectileColor, flashScale, spec.visualKind);
        if (spec.damageType === 'ballistic') {
          this.spawnShellCasing(
            u.x + Math.cos(this.camYaw) * (sideSign * 0.95) - Math.sin(this.camYaw) * 1.25,
            my + 0.12,
            u.z - Math.sin(this.camYaw) * (sideSign * 0.95) - Math.cos(this.camYaw) * 1.25,
            this.camYaw,
            sideSignDir
          );
        }

        const blastR = spec.blastRadius ?? spec.splashRadius;
        for (let p = 0; p < spec.pellets; p++) {
          const dir = this.getAimDirection(spread, mx, my, mz, spec.projectileSpeed);
          let projSpeed = spec.projectileSpeed;
          if (spec.homing) {
            // Lofted curving launch for portable hand missiles
            if (spec.pellets > 1) {
              const fanAngle = ((p / Math.max(1, spec.pellets - 1)) - 0.5) * (spec.pellets >= 4 ? 0.36 : 0.18);
              const cosF = Math.cos(fanAngle);
              const sinF = Math.sin(fanAngle);
              const nx = dir.x * cosF - dir.z * sinF;
              const nz = dir.x * sinF + dir.z * cosF;
              dir.x = nx;
              dir.z = nz;
            }
            dir.y += 0.24 + (p % 2) * 0.09;
            dir.normalize();
          } else if (spec.visualKind === 'shotgun' || (spec.visualKind === 'laser' && spec.pellets >= 4)) {
            // Horizontal-biased fan cone for scatterguns & laser shotguns!
            const fanSpan = spec.pellets >= 10 ? 0.30 : 0.24;
            const fanAngle = ((p / Math.max(1, spec.pellets - 1)) - 0.5) * fanSpan;
            const cosF = Math.cos(fanAngle);
            const sinF = Math.sin(fanAngle);
            const nx = dir.x * cosF - dir.z * sinF;
            const nz = dir.x * sinF + dir.z * cosF;
            dir.x = nx;
            dir.z = nz;
            dir.y += (Math.random() - 0.44) * 0.08;
            dir.normalize();
            if (spec.visualKind === 'laser') {
              this.spawnLineBeam(mx, my, mz, dir, 44, spec.projectileColor, 0.11, 0.18);
            }
          } else if (spec.visualKind === 'grenade') {
            if (spec.pellets > 1) {
              // Carpet-style cluster bomblet fan with staggered ranges
              const fanAngle = ((p / Math.max(1, spec.pellets - 1)) - 0.5) * 0.38;
              const cosF = Math.cos(fanAngle);
              const sinF = Math.sin(fanAngle);
              const nx = dir.x * cosF - dir.z * sinF;
              const nz = dir.x * sinF + dir.z * cosF;
              dir.x = nx;
              dir.z = nz;
              dir.y += 0.24 + (p % 2) * 0.08;
              dir.normalize();
              projSpeed = spec.projectileSpeed * (0.86 + (p % 3) * 0.13);
            } else {
              dir.y += 0.22;
              dir.normalize();
            }
          } else if (spec.visualKind === 'sniper' || spec.visualKind === 'laser') {
            this.spawnLineBeam(
              mx,
              my,
              mz,
              dir,
              spec.visualKind === 'laser' ? 60 : 72,
              spec.projectileColor,
              spec.visualKind === 'laser' ? 0.16 : 0.07,
              spec.visualKind === 'laser' ? 0.24 : 0.34
            );
          } else if (spec.visualKind === 'heavy_slug' || spec.visualKind === 'rail') {
            this.spawnRailBeam(mx, my, mz, dir, spec.projectileColor, false);
          }

          this.spawnProjectile({
            x: mx,
            y: my,
            z: mz,
            dir,
            speed: projSpeed,
            fromEnemy: false,
            damage: dmg,
            damageType: spec.damageType,
            visualKind: spec.visualKind,
            gravity: spec.gravity,
            drag: spec.drag,
            accel: spec.accel,
            splashRadius: blastR,
            homing: Boolean(spec.homing),
            pierceFrontArmor:
              blastR > 0 ||
              Boolean(spec.homing) ||
              spec.sound === 'sniper' ||
              spec.damageType === 'laser' ||
              spec.visualKind === 'heavy_slug',
            life: spec.projectileLife,
            color: spec.projectileColor,
            scale: spec.projectileScale,
            attacker: '自機',
            weapon: isLeft ? st.weaponL.name : st.weaponR.name,
          });
        }
      } else if (!spec.isMelee && hand.ammo <= 0 && hand.reserveAmmo > 0) {
        hand.reloading = true;
        hand.reloadTimer = spec.reloadTime * st.reloadMult;
        this.audio.playUiClick();
      } else if (!spec.isMelee && hand.ammo <= 0 && hand.reserveAmmo <= 0 && !hand.thrown) {
        // Completely out of ammo on this ranged hand weapon -> throw it once at the enemy!
        this.throwEmptyHandWeapon(u, hand, spec, st, isLeft);
      }
    }
  }

  private updatePlayerWalker(u: WalkerUnit, dt: number): void {
    const st = this.getUnitStats(u);

    if (this.keys.has('KeyE') && !this.eConsumedByInteract && !this.missionClearedAwaitingProceed) {
      this.ejectHoldTimer += dt;
      if (this.ejectHoldTimer >= 0.85) {
        this.triggerEmergencyEject('manual');
        return;
      }
    } else if (this.missionClearedAwaitingProceed) {
      this.ejectHoldTimer = 0;
    }

    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyA')) strafe -= 1;
    if (this.keys.has('KeyD')) strafe += 1;

    if (this.gpState?.connected) {
      fwd += this.gpState.moveFwd;
      strafe += this.gpState.moveStrafe;
    }

    // Control scheme:
    // - Double-tap WASD / Left Stick double-flick: Shot Dash (short explosive emergency dodge, leg-damage immune)
    // - Hold Shift / B / L3: Thruster Dash (NOT affected by leg damage, consumes fuel & heat, thruster VFX)
    // - Alt toggle (this.normalDashMode): Normal Dash (Run) vs Walk for standard movement (affected by leg damage)
    u.shotDashCooldown = Math.max(0, u.shotDashCooldown - dt);
    const shotDashing = u.shotDashTimer > 0 && u.alive;
    if (shotDashing) {
      u.shotDashTimer = Math.max(0, u.shotDashTimer - dt);
    }

    const thrusterKeyHeld =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Boolean(this.gpState?.thrusterDashHeld);
    const canThrusterDash = thrusterKeyHeld && u.alive && u.heat < st.overheatLimit;
    const startedDash = canThrusterDash && !u.wasDashing && !shotDashing;
    if (startedDash) {
      debugLogThrottled(
        'input_thruster_dash',
        'INPUT',
        `スラスターダッシュ開始 (${u.name} / 熱量:${Math.round(u.heat)}%)`,
        2500,
        this.elapsedSec
      );
    }
    u.dashing = canThrusterDash;
    u.wasDashing = canThrusterDash;

    let inputLen = Math.hypot(fwd, strafe);
    if (u.dashing && inputLen === 0) {
      // Holding Thruster Dash without movement input propels straight forward along aim heading
      fwd = 1;
      inputLen = 1;
    }
    if (inputLen > 1) {
      fwd /= inputLen;
      strafe /= inputLen;
      inputLen = 1;
    }

    const canNormalDash = this.normalDashMode && !u.dashing && !shotDashing && u.alive && u.grounded && inputLen > 0;
    u.sprinting = canNormalDash;

    // Leg damage affects normal walk & Normal Dash, but does NOT affect Thruster Dash or Shot Dash!
    const legRatio = Math.max(0, Math.min(1, u.armor.legs / 60));
    const legMult = u.armor.legs < 60 ? 0.46 + legRatio * 0.54 : 1.0;
    const effectiveLegMult = u.dashing || shotDashing ? 1.0 : legMult;
    // Rebalanced pacing: Standard Normal Dash (~31.4 m/s) matches former Thruster Dash speed;
    // Walk (~21.5 m/s) is controlled tactical stride; Thruster Dash (~45.9 m/s standard) is high-speed boost.
    const normalDashMult = u.sprinting ? 1.0 + 0.46 * legRatio : 1.0;
    const dashMult = u.dashing ? st.dashMult : normalDashMult;
    const airMult = u.grounded ? 1.0 : 1.18;
    const overdriveActive = u.overdriveTimer > 0;
    const overdriveSpeedMult = overdriveActive ? 1.32 : 1.0;
    const baseSpeed = 21.5 * st.speedMult * effectiveLegMult * dashMult * airMult * overdriveSpeedMult;

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const dirX = -sinY * fwd + cosY * strafe;
    const dirZ = -cosY * fwd - sinY * strafe;
    const moveX = dirX * baseSpeed;
    const moveZ = dirZ * baseSpeed;

    if (shotDashing) {
      // Explosive short-distance burst with snappy front-loaded velocity profile
      const progress = 1 - u.shotDashTimer / Math.max(0.01, this.shotDashDuration);
      const burstSpd = u.shotDashSpeed * (1.15 - 0.55 * progress);
      const burstAlpha = 1 - Math.exp(-36.0 * dt);
      u.vx += (u.shotDashDirX * burstSpd - u.vx) * burstAlpha;
      u.vz += (u.shotDashDirZ * burstSpd - u.vz) * burstAlpha;
    } else {
      // Snappy initial kick on Thruster Dash start for responsive evasion
      if (startedDash) {
        u.vx += dirX * 9.5;
        u.vz += dirZ * 9.5;
      }

      const isStopping = inputLen === 0 && !u.dashing;
      const isReversing = !isStopping && u.vx * moveX + u.vz * moveZ < -0.5;
      const accel = isStopping
        ? (u.grounded ? 28.0 : 13.5) * Math.max(0.78, st.accelMult)
        : (u.grounded ? 24.0 : 15.0) *
          st.accelMult *
          (u.dashing ? 1.8 : u.sprinting ? 1.35 : 1.1) *
          (isReversing ? 1.4 : 1.0);
      const velAlpha = 1 - Math.exp(-accel * dt);
      u.vx += (moveX - u.vx) * velAlpha;
      u.vz += (moveZ - u.vz) * velAlpha;
    }

    const next = this.resolveHorizontalAtHeight(u.x + u.vx * dt, u.z + u.vz * dt, u.y, 2.0);
    u.x = next.x;
    u.z = next.z;

    // High-density burst exhaust trail during Shot Dash
    if (shotDashing) {
      this.shotDashFxTimer -= dt;
      if (this.shotDashFxTimer <= 0) {
        this.shotDashFxTimer = 0.025;
        const bx = u.x - u.shotDashDirX * 1.9;
        const bz = u.z - u.shotDashDirZ * 1.9;
        const exhaustColor = st.locomotion === 'hover' ? 0x72f2ff : 0xffb84d;
        this.spawnSparks(bx, u.y + 3.1, bz, exhaustColor, 3);
      }
    }

    // Continuous Thruster Dash heat build & exhaust particles (unlimited fuel)
    if (u.dashing && !shotDashing) {
      u.heat = Math.min(98, u.heat + 5.5 * st.dashHeatMult * (overdriveActive ? 0.4 : 1.0) * dt);
      this.dashFxTimer -= dt;
      if (this.dashFxTimer <= 0) {
        this.dashFxTimer = 0.04;
        const spd = Math.hypot(u.vx, u.vz) || 1;
        const bx = u.x - (u.vx / spd) * 1.9;
        const bz = u.z - (u.vz / spd) * 1.9;
        const exhaustColor = overdriveActive ? 0x9be885 : st.locomotion === 'hover' ? 0x67f0ff : 0xff9d42;
        this.spawnSparks(bx, u.y + 3.2, bz, exhaustColor, 2);
      }
      if (u.heat >= st.overheatLimit) {
        u.dashing = false;
      }
    }

    // Vertical Jump & High-Altitude Flight Thrusters (hold Space or A/Cross while airborne, unlimited fuel)
    const holdingFlight =
      !this.missionClearedAwaitingProceed &&
      (this.keys.has('Space') || Boolean(this.gpState?.flightHeld)) &&
      !u.grounded &&
      u.heat < st.overheatLimit;
    if (holdingFlight) {
      u.flying = true;
      const maxAlt = st.locomotion === 'hover' ? 38.0 : st.locomotion === 'tank' ? 24.0 : 32.0;
      const lift = u.y < maxAlt ? st.flightThrust * 1.08 : 26.2; // responsive climb + smooth hover ceiling
      const fallArrestMult = u.vy < 0 ? 1.55 : 1.0;
      u.vy = Math.min(18.5, u.vy + (lift - 26.0) * fallArrestMult * dt);
      u.heat = Math.min(100, u.heat + 11.5 * st.dashHeatMult * (overdriveActive ? 0.4 : 1.0) * dt);
      this.flightFxTimer -= dt;
      if (this.flightFxTimer <= 0) {
        this.flightFxTimer = 0.045;
        this.spawnSparks(u.x, u.y + 1.4, u.z, overdriveActive ? 0x9be885 : st.locomotion === 'hover' ? 0x67f0ff : 0xff8c3a, 3);
      }
    } else {
      u.flying = false;
      u.vy -= 26.0 * dt;
    }

    const floorY = this.getFloorHeightAt(u.x, u.z, u.y, 1.75);
    u.y += u.vy * dt;
    if (u.y <= floorY) {
      if (!u.grounded && u.vy < -4.5) {
        const impact = -u.vy;
        triggerWalkerLanding(u.rig, impact);
        this.audio.playLandingThud(0, st.weight >= 42);
        this.spawnSparks(u.x, floorY + 0.25, u.z, 0xa89b82, impact > 11 ? 14 : 8);
        if (impact > 9) {
          this.camShake = Math.max(this.camShake, Math.min(0.28, (impact - 8) * 0.025));
        }
      }
      u.y = floorY;
      u.vy = 0;
      u.grounded = true;
      u.coyoteTimer = 0.16;
      u.flying = false;
    } else {
      u.grounded = false;
      u.coyoteTimer = Math.max(0, u.coyoteTimer - dt);
    }

    // Continuous thruster audio: active while sustained dashing or flying, immediately stops on release
    this.audio.setThrusterActive(u.dashing || u.flying, u.flying ? 'flight' : 'dash');

    const speed = Math.hypot(u.vx, u.vz);
    u.fuel = u.maxFuel;

    if (!u.flying && !u.dashing && !shotDashing) {
      const highHeatBoost = u.heat >= 70 ? st.overheatRecoveryMult : 1.0;
      u.heat = Math.max(0, u.heat - dt * 14 * st.coolingMult * highHeatBoost * (overdriveActive ? 1.65 : 1.0));
    }
    if (u.heat >= st.overheatLimit) {
      if (!this.overheatWarned) {
        this.overheatWarned = true;
        this.audio.playOverheatWarning(true);
        this.tryEmitCombatRadio('overheat');
      }
    } else if (u.heat < st.overheatLimit * 0.65) {
      this.overheatWarned = false;
    }
    const anyDash = u.dashing || shotDashing;
    u.dashTimer = anyDash ? 0.1 : 0;
    u.dashCooldown = 0;
    u.shoulderCooldown = Math.max(0, u.shoulderCooldown - dt);
    u.packCooldown = Math.max(0, u.packCooldown - dt);

    const prevSkillCd = u.skillCooldown;
    u.skillCooldown = Math.max(0, u.skillCooldown - dt);
    if (prevSkillCd > 0.05 && u.skillCooldown <= 0.05) {
      u.skillCooldown = 0;
      u.skillReadyFlashTimer = 0.7;
      this.audio.playSkillReady();
    }
    u.skillReadyFlashTimer = Math.max(0, u.skillReadyFlashTimer - dt);
    if (u.overdriveTimer > 0) {
      u.overdriveTimer = Math.max(0, u.overdriveTimer - dt);
      if (Math.random() < dt * 12) {
        this.spawnSparks(u.x + (Math.random() - 0.5) * 2.4, u.y + 3.2 + Math.random() * 1.4, u.z + (Math.random() - 0.5) * 2.4, 0x9be885, 2);
      }
    }

    if (speed > 0.45) {
      const moveAngle = Math.atan2(-u.vx, -u.vz);
      let diff = moveAngle - u.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = st.locomotion === 'tank' ? 8.0 : anyDash || !u.grounded ? 20.0 : 16.5;
      u.yaw += diff * (1 - Math.exp(-turnRate * dt));
    }
    u.rig.root.position.set(u.x, u.y, u.z);
    u.rig.root.rotation.y = u.yaw;

    const bodyFwdX = -Math.sin(u.yaw);
    const bodyFwdZ = -Math.cos(u.yaw);
    const bodyRightX = Math.cos(u.yaw);
    const bodyRightZ = -Math.sin(u.yaw);
    const localForwardVel = u.vx * bodyFwdX + u.vz * bodyFwdZ;
    const localStrafeVel = u.vx * bodyRightX + u.vz * bodyRightZ;
    const weightFactor = Math.max(0.75, Math.min(1.35, st.weight / 44));

    animateWalkerRig(
      u.rig,
      dt,
      u.grounded && !anyDash ? speed : 0.25,
      this.camYaw - u.yaw,
      u.armor.legs < 45,
      u.grounded && !anyDash ? () => this.audio.playFootstep(true) : undefined,
      st.locomotion,
      u.flying || anyDash,
      {
        grounded: u.grounded,
        dashing: anyDash,
        flying: u.flying,
        vy: u.vy,
        forwardVel: localForwardVel,
        strafeVel: localStrafeVel,
        aimPitch: -this.camPitch,
        yaw: u.yaw,
        weightFactor,
      }
    );

    const suppressFire = Boolean(this.activePlugin?.suppressDefaultCombatFire?.());
    const wantFireR = !suppressFire && (this.firingR || this.keys.has('KeyF') || Boolean(this.gpState?.fireR));
    const wantFireL = !suppressFire && (this.firingL || this.keys.has('KeyV') || Boolean(this.gpState?.fireL));
    this.updateHandWeapon(u, u.handR, st.weaponRSpec, st, wantFireR, false, dt);
    this.updateHandWeapon(u, u.handL, st.weaponLSpec, st, wantFireL, true, dt);
  }

  private updatePilot(dt: number): void {
    this.pilot.invulnTimer = Math.max(0, this.pilot.invulnTimer - dt);

    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyA')) strafe -= 1;
    if (this.keys.has('KeyD')) strafe += 1;
    if (this.gpState?.connected) {
      fwd += this.gpState.moveFwd;
      strafe += this.gpState.moveStrafe;
    }
    const len = Math.hypot(fwd, strafe);
    if (len > 1) {
      fwd /= len;
      strafe /= len;
    }

    this.pilot.dashTimer = Math.max(0, this.pilot.dashTimer - dt);
    this.pilot.dashCooldown = Math.max(0, this.pilot.dashCooldown - dt);
    const sprintHeld =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Boolean(this.gpState?.thrusterDashHeld);
    this.pilot.sprinting = sprintHeld && len > 0.1 && this.pilot.dashTimer <= 0;
    const speed = this.pilot.dashTimer > 0 ? 14.5 : this.pilot.sprinting ? 10.8 : 7.4;
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const vx = (-sinY * fwd + cosY * strafe) * speed;
    const vz = (-cosY * fwd - sinY * strafe) * speed;

    const next = this.resolveHorizontalAtHeight(
      this.pilot.x + vx * dt,
      this.pilot.z + vz * dt,
      this.pilot.y,
      0.55
    );
    this.pilot.x = next.x;
    this.pilot.z = next.z;

    // Pilot gravity & landing
    this.pilot.vy -= 24.0 * dt;
    const floorY = this.getFloorHeightAt(this.pilot.x, this.pilot.z, this.pilot.y, 0.5);
    this.pilot.y += this.pilot.vy * dt;
    if (this.pilot.y <= floorY) {
      this.pilot.y = floorY;
      this.pilot.vy = 0;
      this.pilot.grounded = true;
    } else {
      this.pilot.grounded = false;
    }

    this.pilot.yaw = this.camYaw;
    this.pilot.rig.root.position.set(this.pilot.x, this.pilot.y, this.pilot.z);
    this.pilot.rig.root.rotation.y = this.pilot.yaw;

    animatePilotRig(
      this.pilot.rig,
      dt,
      this.pilot.grounded ? Math.hypot(vx, vz) : 0.1,
      this.pilot.grounded
        ? () => {
            this.audio.playFootstep(false);
          }
        : undefined,
      {
        grounded: this.pilot.grounded,
        sprinting: this.pilot.sprinting,
        dashing: this.pilot.dashTimer > 0,
        vy: this.pilot.vy,
        aimPitch: this.camPitch,
        reloading: this.pilot.reloading,
        firing: this.firingR || this.keys.has('KeyF') || Boolean(this.gpState?.fireR),
      }
    );

    this.pilot.mineCooldown = Math.max(0, this.pilot.mineCooldown - dt);

    // Check if crushed by any alive enemy walker (only after ejection invuln and when near ground level)!
    if (this.pilot.invulnTimer <= 0 && this.pilot.y < 2.2) {
      for (const e of this.enemies) {
        if (!e.alive || e.y >= 1.8) continue;
        const crushRadius = e.role === 'heavy' ? 3.2 : 2.65;
        if (Math.hypot(this.pilot.x - e.x, this.pilot.z - e.z) < crushRadius) {
          this.pilot.hp = 0;
          this.damageFlashTimer = 0.7;
          this.audio.playMetalImpact(true);
          this.triggerDefeatSequence('歩兵状態で敵ウォーカーに踏み潰された');
          return;
        }
      }
    }

    if (this.pilot.reloading) {
      this.pilot.reloadTimer -= dt;
      if (this.pilot.reloadTimer <= 0) {
        this.pilot.reloading = false;
        const need = this.pilot.maxAmmo - this.pilot.ammo;
        const take = Math.min(need, this.pilot.reserveAmmo);
        this.pilot.ammo += take;
        this.pilot.reserveAmmo -= take;
      }
    }

    this.pilot.fireCooldown = Math.max(0, this.pilot.fireCooldown - dt);
    const wantPilotFire = this.firingR || this.keys.has('KeyF') || Boolean(this.gpState?.fireR);
    if (wantPilotFire && !this.pilot.reloading && this.pilot.fireCooldown <= 0) {
      if (this.pilot.ammo > 0) {
        this.pilot.fireCooldown = 0.22;
        this.pilot.ammo--;
        this.pilot.rig.recoil = 1.0;
        this.audio.playWeaponSound('smg');
        const dir = this.getAimDirection(0.028);
        const muzzlePos = getPilotMuzzleWorldPosition(this.pilot.rig);
        const mx = muzzlePos.x;
        const my = muzzlePos.y;
        const mz = muzzlePos.z;
        this.spawnMuzzleFlash(mx, my, mz, 0xffe88c, 0.45, 'smg');
        this.spawnProjectile({
          x: mx,
          y: my,
          z: mz,
          dir,
          speed: 118,
          fromEnemy: false,
          damage: 14,
          damageType: 'ballistic',
          visualKind: 'smg',
          gravity: 2.2,
          drag: 0,
          accel: 0,
          splashRadius: 0,
          homing: false,
          pierceFrontArmor: false,
          life: 1.25,
          color: 0xffe88c,
          scale: 0.75,
          attacker: '自機(歩兵)',
          weapon: '歩兵SMG',
        });
      } else if (this.pilot.reserveAmmo > 0) {
        this.startReload();
      }
    }
  }

  private getAimDirection(
    spread: number,
    muzzleX?: number,
    muzzleY?: number,
    muzzleZ?: number,
    projSpeed?: number
  ): THREE.Vector3 {
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    if (camDir.lengthSq() < 0.001) {
      camDir
        .set(
          -Math.sin(this.camYaw) * Math.cos(this.camPitch),
          -Math.sin(this.camPitch),
          -Math.cos(this.camYaw) * Math.cos(this.camPitch)
        )
        .normalize();
    }

    const dir = camDir.clone();

    if (muzzleX !== undefined && muzzleY !== undefined && muzzleZ !== undefined) {
      const camPos = this.camera.position;
      let targetX = camPos.x + camDir.x * 72;
      let targetY = camPos.y + camDir.y * 72;
      let targetZ = camPos.z + camDir.z * 72;
      let lockedTarget = false;

      // 1) Check enemies near the screen-center reticle ray with generous aim forgiveness
      let bestScore = Infinity;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const aimH = e.role === 'heavy' ? 4.3 : e.role === 'tank' ? 2.1 : 3.6;
        const ex = e.x;
        const ey = e.y + aimH;
        const ez = e.z;
        const rx = ex - camPos.x;
        const ry = ey - camPos.y;
        const rz = ez - camPos.z;
        const along = rx * camDir.x + ry * camDir.y + rz * camDir.z;
        if (along < 3.0 || along > 165) continue;
        const cx = camPos.x + camDir.x * along;
        const cy = camPos.y + camDir.y * along;
        const cz = camPos.z + camDir.z * along;
        const perp = Math.hypot(ex - cx, ey - cy, ez - cz);
        const baseR = e.role === 'heavy' ? 3.5 : e.role === 'tank' ? 3.2 : 2.85;
        const assistR = baseR + 1.55 + Math.min(2.6, along * 0.022);
        if (perp <= assistR) {
          const losH = Math.max(2.4, (muzzleY + ey) * 0.5);
          if (!segmentHitsCollider(muzzleX, muzzleZ, ex, ez, this.world.colliders, losH)) {
            const score = perp / assistR;
            if (score < bestScore) {
              bestScore = score;
              const distFromMuzzle = Math.hypot(ex - muzzleX, ey - muzzleY, ez - muzzleZ);
              const softLeadT = projSpeed && projSpeed > 15 ? Math.min(0.65, distFromMuzzle / projSpeed) * 0.25 : 0;
              targetX = ex + e.vx * softLeadT;
              targetY = ey + e.vy * softLeadT * 0.35;
              targetZ = ez + e.vz * softLeadT;
              lockedTarget = true;
            }
          }
        }
      }

      // 2) Check destructible targets & enemy pilots if no enemy walker matched
      if (!lockedTarget) {
        for (const dtTarget of this.destructibleTargets) {
          if (!dtTarget.alive) continue;
          const ex = dtTarget.x;
          const ey = dtTarget.y + dtTarget.height * 0.5;
          const ez = dtTarget.z;
          const rx = ex - camPos.x;
          const ry = ey - camPos.y;
          const rz = ez - camPos.z;
          const along = rx * camDir.x + ry * camDir.y + rz * camDir.z;
          if (along < 3.0 || along > 150) continue;
          const perp = Math.hypot(
            ex - (camPos.x + camDir.x * along),
            ey - (camPos.y + camDir.y * along),
            ez - (camPos.z + camDir.z * along)
          );
          const assistR = dtTarget.radius + 1.35 + Math.min(2.0, along * 0.018);
          if (perp <= assistR) {
            const score = perp / assistR;
            if (score < bestScore) {
              bestScore = score;
              targetX = ex;
              targetY = ey;
              targetZ = ez;
              lockedTarget = true;
            }
          }
        }
      }

      if (!lockedTarget) {
        for (const ep of this.enemyPilots) {
          if (!ep.alive || ep.invulnTimer > 0) continue;
          const ex = ep.x;
          const ey = ep.y + 1.25;
          const ez = ep.z;
          const rx = ex - camPos.x;
          const ry = ey - camPos.y;
          const rz = ez - camPos.z;
          const along = rx * camDir.x + ry * camDir.y + rz * camDir.z;
          if (along < 2.5 || along > 95) continue;
          const perp = Math.hypot(
            ex - (camPos.x + camDir.x * along),
            ey - (camPos.y + camDir.y * along),
            ez - (camPos.z + camDir.z * along)
          );
          const assistR = 1.65 + Math.min(1.4, along * 0.015);
          if (perp <= assistR) {
            const score = perp / assistR;
            if (score < bestScore) {
              bestScore = score;
              targetX = ex;
              targetY = ey;
              targetZ = ez;
              lockedTarget = true;
            }
          }
        }
      }

      // 3) World wall / ground convergence if shooting into open scenery
      if (!lockedTarget) {
        const maxRay = 95;
        const endX = camPos.x + camDir.x * maxRay;
        const endY = camPos.y + camDir.y * maxRay;
        const endZ = camPos.z + camDir.z * maxRay;
        let hitT = 1.0;
        const wallT = segmentColliderHitT(camPos.x, camPos.y, camPos.z, endX, endY, endZ, this.world.colliders);
        if (wallT !== null && wallT > 0.08 && wallT < hitT) {
          hitT = wallT;
        }
        if (camDir.y < -0.02 && camPos.y > 0.2) {
          const groundT = (0.2 - camPos.y) / (endY - camPos.y);
          if (groundT > 0.08 && groundT < hitT) {
            hitT = groundT;
          }
        }
        if (hitT < 1.0) {
          targetX = camPos.x + (endX - camPos.x) * hitT;
          targetY = camPos.y + (endY - camPos.y) * hitT;
          targetZ = camPos.z + (endZ - camPos.z) * hitT;
        }
      }

      const toTarget = new THREE.Vector3(targetX - muzzleX, targetY - muzzleY, targetZ - muzzleZ);
      if (toTarget.lengthSq() > 0.25) {
        toTarget.normalize();
        if (toTarget.dot(camDir) >= 0.25) {
          dir.copy(toTarget);
        }
      }
    }

    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread * 0.5;
      dir.z += (Math.random() - 0.5) * spread;
      dir.normalize();
    }
    return dir;
  }

  private updateAiWingman(w: WalkerUnit, dt: number): void {
    const p = this.getPlayerPos();
    let goalX = w.x;
    let goalZ = w.z;
    let shouldMove = true;

    if (this.wingmanOrder === 'hold') {
      shouldMove = false;
    } else if (this.wingmanOrder === 'move' && this.wingmanWaypoint) {
      goalX = this.wingmanWaypoint.x;
      goalZ = this.wingmanWaypoint.z;
    } else if (this.wingmanOrder === 'follow') {
      goalX = p.x + Math.cos(this.camYaw) * 5.2 + Math.sin(this.camYaw) * 3.5;
      goalZ = p.z - Math.sin(this.camYaw) * 5.2 + Math.cos(this.camYaw) * 3.5;
    } else if (this.wingmanOrder === 'decoy') {
      goalX = p.x - Math.cos(this.camYaw) * 14 - Math.sin(this.camYaw) * 12;
      goalZ = p.z + Math.sin(this.camYaw) * 14 - Math.cos(this.camYaw) * 12;
    } else {
      // cover
      goalX = p.x + Math.cos(this.camYaw) * 8.5;
      goalZ = p.z - Math.sin(this.camYaw) * 8.5;
    }

    const st = this.getUnitStats(w);
    const preset = w.id === 'wingman' ? this.wingmanPreset : null;

    let wingDashing = false;
    let targetVx = 0;
    let targetVz = 0;
    if (shouldMove) {
      const dx = goalX - w.x;
      const dz = goalZ - w.z;
      const dist = Math.hypot(dx, dz);
      const stopDist = this.wingmanOrder === 'move' ? 1.6 : 2.2;
      if (dist > stopDist) {
        wingDashing = dist > 18 && w.fuel > 10;
        const legSpeedMult = !wingDashing && w.armor.legs < 60 ? 0.52 + 0.48 * (w.armor.legs / 60) : 1.0;
        const maxSpd = 19.5 * st.speedMult * legSpeedMult * (wingDashing ? 1.65 : 1.0);
        const spd = Math.min(maxSpd, dist * 2.8);
        targetVx = (dx / dist) * spd;
        targetVz = (dz / dist) * spd;
        const desiredYaw = Math.atan2(-dx, -dz);
        let yd = desiredYaw - w.yaw;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        w.yaw += yd * (1 - Math.exp(-8.5 * dt));
      }
    }
    const wingVelAlpha = 1 - Math.exp(-9.0 * dt);
    w.vx += (targetVx - w.vx) * wingVelAlpha;
    w.vz += (targetVz - w.vz) * wingVelAlpha;
    const speed = Math.hypot(w.vx, w.vz);
    if (speed > 0.05) {
      const next = resolveCircleAABB(
        w.x + w.vx * dt,
        w.z + w.vz * dt,
        1.55,
        this.world.colliders,
        this.world.mapLimit
      );
      w.x = next.x;
      w.z = next.z;
    }
    w.dashing = wingDashing;
    const targetFloorY = this.getFloorHeightAt(w.x, w.z, w.y, 1.55);
    w.y += (targetFloorY - w.y) * (1 - Math.exp(-16.0 * dt));
    w.grounded = true;
    w.rig.root.position.set(w.x, w.y, w.z);
    w.rig.root.rotation.y = w.yaw;

    // Find nearest visible enemy walker or landed enemy pilot within preset engage range (affected by head sensor damage)
    let targetX = 0;
    let targetY = 0;
    let targetZ = 0;
    let aimTargetVx = 0;
    let aimTargetVy = 0;
    let aimTargetVz = 0;
    let foundTarget = false;
    const headRangeMult = w.armor.head < 50 ? 0.72 : 1.0;
    let bestD = (preset ? preset.engageRange : 48) * headRangeMult;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - w.x, e.z - w.z);
      const losH = Math.max(2.6, (w.y + e.y) * 0.5 + 3.0);
      if (d < bestD && !segmentHitsCollider(w.x, w.z, e.x, e.z, this.world.colliders, losH)) {
        bestD = d;
        targetX = e.x;
        targetY = e.y + 3.0;
        targetZ = e.z;
        aimTargetVx = e.vx;
        aimTargetVy = e.vy;
        aimTargetVz = e.vz;
        foundTarget = true;
      }
    }
    if (!foundTarget) {
      for (const ep of this.enemyPilots) {
        if (!ep.alive || ep.invulnTimer > 0) continue;
        const d = Math.hypot(ep.x - w.x, ep.z - w.z);
        if (d < bestD && !segmentHitsCollider(w.x, w.z, ep.x, ep.z, this.world.colliders)) {
          bestD = d;
          targetX = ep.x;
          targetY = ep.y + 1.1;
          targetZ = ep.z;
          aimTargetVx = 0;
          aimTargetVy = 0;
          aimTargetVz = 0;
          foundTarget = true;
        }
      }
    }

    let torsoYaw = 0;
    let aimPitch = 0;
    w.handR.fireCooldown = Math.max(0, w.handR.fireCooldown - dt);
    if (foundTarget) {
      const aimYaw = Math.atan2(-(targetX - w.x), -(targetZ - w.z));
      torsoYaw = aimYaw - w.yaw;
      const horizD = Math.max(1, Math.hypot(targetX - w.x, targetZ - w.z));
      aimPitch = Math.atan2(targetY - (w.y + 2.65), horizD);
      if (w.handR.fireCooldown <= 0) {
        const baseCd = (preset ? preset.aiFireInterval : 0.44) * (w.armor.arms < 45 ? 1.38 : 1.0);
        w.handR.fireCooldown = this.wingmanOrder === 'cover' || this.wingmanOrder === 'hold' ? baseCd : baseCd * 1.35;
        const spec = st.weaponRSpec;
        const recoilStyle = this.getRangedRecoilStyle(spec);
        triggerWalkerRangedFire(w.rig, false, spec.recoil, recoilStyle);
        const wMx = w.x + Math.cos(aimYaw) * 1.65 - Math.sin(aimYaw) * 2.2;
        const wMy = w.y + 4.15;
        const wMz = w.z - Math.sin(aimYaw) * 1.65 - Math.cos(aimYaw) * 2.2;
        this.spawnMuzzleFlash(wMx, wMy, wMz, spec.projectileColor, recoilStyle === 'heavy' ? 1.35 : 0.9, spec.visualKind);
        if (spec.damageType === 'ballistic') {
          this.spawnShellCasing(wMx, wMy, wMz, aimYaw, 1);
        }
        const pellets = Math.min(5, spec.pellets);
        const leadT = Math.min(0.85, bestD / Math.max(45, spec.projectileSpeed)) * 0.7;
        const aimX = targetX + aimTargetVx * leadT;
        const aimY = targetY + aimTargetVy * leadT * 0.4;
        const aimZ = targetZ + aimTargetVz * leadT;
        for (let p = 0; p < pellets; p++) {
          const dir = new THREE.Vector3(aimX - wMx, aimY - wMy, aimZ - wMz).normalize();
          const sp = Math.max(0.025, spec.spread * (w.armor.arms < 45 ? 1.75 : 1.2));
          dir.x += (Math.random() - 0.5) * sp;
          dir.y += (Math.random() - 0.5) * sp * 0.5;
          dir.z += (Math.random() - 0.5) * sp;
          dir.normalize();
          if (spec.visualKind === 'laser' || spec.visualKind === 'sniper') {
            this.spawnLineBeam(wMx, wMy, wMz, dir, Math.min(62, bestD), spec.projectileColor, 0.10, 0.20);
          }
          this.spawnProjectile({
            x: wMx,
            y: wMy,
            z: wMz,
            dir,
            speed: spec.projectileSpeed,
            fromEnemy: false,
            damage: Math.round(spec.damage * 0.72),
            damageType: spec.damageType,
            visualKind: spec.visualKind,
            gravity: spec.gravity,
            drag: spec.drag,
            accel: spec.accel,
            splashRadius: spec.splashRadius,
            homing: preset?.archetype === 'artillery',
            pierceFrontArmor: spec.damageType === 'laser' || spec.splashRadius > 0,
            life: spec.projectileLife,
            color: spec.projectileColor,
            scale: spec.projectileScale,
            attacker: `僚機:${w.name}`,
            weapon: st.weaponR.name,
          });
        }
      }
    }

    const wFwdX = -Math.sin(w.yaw);
    const wFwdZ = -Math.cos(w.yaw);
    const wRightX = Math.cos(w.yaw);
    const wRightZ = -Math.sin(w.yaw);
    animateWalkerRig(
      w.rig,
      dt,
      speed,
      torsoYaw,
      w.armor.legs < 45,
      undefined,
      st.locomotion,
      wingDashing || (st.locomotion === 'hover' && speed > 4),
      {
        grounded: true,
        dashing: wingDashing,
        flying: false,
        forwardVel: w.vx * wFwdX + w.vz * wFwdZ,
        strafeVel: w.vx * wRightX + w.vz * wRightZ,
        aimPitch,
        yaw: w.yaw,
        weightFactor: Math.max(0.75, Math.min(1.35, st.weight / 44)),
      }
    );
  }

  private updateDrone(dt: number): void {
    const dr = this.activeDrone;
    if (!dr) return;
    dr.life -= dt;
    if (dr.life <= 0) {
      this.scene.remove(dr.mesh);
      this.activeDrone = null;
      this.hud.setRadioMessage('システム「遠隔攻撃ドローンの稼働時間が終了し帰投した。」');
      return;
    }

    const p = this.getPlayerPos();
    dr.angle += dt * 2.1;
    const desiredX = p.x + Math.cos(dr.angle) * 6.8;
    const desiredZ = p.z + Math.sin(dr.angle) * 6.8;
    dr.x += (desiredX - dr.x) * Math.min(1, dt * 5);
    dr.z += (desiredZ - dr.z) * Math.min(1, dt * 5);
    dr.y = p.y + 7.2 + Math.sin(dr.angle * 2.2) * 0.45;
    dr.mesh.position.set(dr.x, dr.y, dr.z);
    dr.mesh.rotation.y += dt * 4.5;

    if (dr.healPerSec > 0) {
      const u = this.getControlledWalker();
      if (u && u.alive) {
        const h = dr.healPerSec * dt;
        u.armor.head = Math.min(100, u.armor.head + h);
        u.armor.arms = Math.min(100, u.armor.arms + h);
        u.armor.torso = Math.min(100, u.armor.torso + h);
        u.armor.legs = Math.min(100, u.armor.legs + h);
      }
    }

    dr.fireCooldown -= dt;
    if (dr.fireCooldown <= 0) {
      let target: { x: number; y: number; z: number } | null = null;
      let bestD = 46;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - dr.x, e.z - dr.z);
        if (d < bestD) {
          bestD = d;
          target = { x: e.x, y: e.y + 3.4, z: e.z };
        }
      }
      if (!target) {
        for (const ep of this.enemyPilots) {
          if (!ep.alive || ep.invulnTimer > 0) continue;
          const d = Math.hypot(ep.x - dr.x, ep.z - dr.z);
          if (d < bestD) {
            bestD = d;
            target = { x: ep.x, y: ep.y + 1.1, z: ep.z };
          }
        }
      }
      if (target) {
        dr.fireCooldown = dr.fireInterval;
        const dir = new THREE.Vector3(target.x - dr.x, target.y - dr.y, target.z - dr.z).normalize();
        this.audio.playWeaponSound('pulse');
        this.spawnProjectile({
          x: dr.x,
          y: dr.y - 0.2,
          z: dr.z,
          dir,
          speed: 155,
          fromEnemy: false,
          damage: dr.damage,
          damageType: 'laser',
          visualKind: 'pulse',
          gravity: 0,
          drag: 0,
          accel: 0,
          splashRadius: 0,
          homing: false,
          pierceFrontArmor: false,
          life: 1.1,
          color: dr.healPerSec > 0 ? 0x6dff8c : 0x67f0ff,
          scale: 0.85,
          attacker: '自機(ドローン)',
          weapon: 'パルス砲',
        });
      }
    }
  }

  private spawnEnemyDrone(
    owner: EnemyUnit,
    duration: number,
    fireInterval: number,
    damage: number,
    healPerSec: number
  ): void {
    // Replace any existing drone owned by this enemy
    for (let i = this.enemyDrones.length - 1; i >= 0; i--) {
      if (this.enemyDrones[i].ownerId === owner.id) {
        this.scene.remove(this.enemyDrones[i].mesh);
        this.enemyDrones.splice(i, 1);
      }
    }
    const g = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: healPerSec > 0 ? 0x6dff8c : 0xff6242,
      emissive: healPerSec > 0 ? 0x226633 : 0x661a10,
      roughness: 0.35,
      metalness: 0.7,
    });
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), coreMat);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.08, 6, 14),
      new THREE.MeshBasicMaterial({ color: healPerSec > 0 ? 0x9be885 : 0xff9a44 })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(body, ring);
    g.position.set(owner.x, owner.y + 7.2, owner.z);
    this.scene.add(g);
    this.enemyDrones.push({
      ownerId: owner.id,
      x: owner.x,
      y: owner.y + 7.2,
      z: owner.z,
      angle: 0,
      life: duration,
      fireCooldown: 0.4,
      fireInterval,
      damage,
      healPerSec,
      mesh: g,
    });
  }

  private updateEnemyDrones(dt: number): void {
    const pPos = this.getPlayerPos();
    for (let i = this.enemyDrones.length - 1; i >= 0; i--) {
      const dr = this.enemyDrones[i];
      const owner = this.enemies.find((e) => e.id === dr.ownerId && e.alive);
      dr.life -= dt;
      if (!owner || dr.life <= 0) {
        this.scene.remove(dr.mesh);
        this.enemyDrones.splice(i, 1);
        continue;
      }
      dr.angle += dt * 2.1;
      const desiredX = owner.x + Math.cos(dr.angle) * 6.8;
      const desiredZ = owner.z + Math.sin(dr.angle) * 6.8;
      dr.x += (desiredX - dr.x) * Math.min(1, dt * 5);
      dr.z += (desiredZ - dr.z) * Math.min(1, dt * 5);
      dr.y = owner.y + 7.2 + Math.sin(dr.angle * 2.2) * 0.45;
      dr.mesh.position.set(dr.x, dr.y, dr.z);
      dr.mesh.rotation.y += dt * 4.5;

      if (dr.healPerSec > 0 && owner.arenaParity) {
        const h = dr.healPerSec * dt;
        const ar = owner.arenaParity.armor;
        ar.head = Math.min(100, ar.head + h);
        ar.arms = Math.min(100, ar.arms + h);
        ar.torso = Math.min(100, ar.torso + h);
        ar.legs = Math.min(100, ar.legs + h);
        owner.hp = Math.min(owner.maxHp, (ar.torso / 100) * owner.maxHp);
        owner.hpBarMesh.scale.x = Math.max(0.01, owner.hp / owner.maxHp);
      }

      dr.fireCooldown -= dt;
      if (dr.fireCooldown <= 0 && dr.damage > 0) {
        const d = Math.hypot(pPos.x - dr.x, pPos.z - dr.z);
        const smokeBlocked =
          this.isPosInSmoke(pPos.x, pPos.y, pPos.z) ||
          this.segmentHitsSmoke(dr.x, dr.y, dr.z, pPos.x, pPos.y + 2.8, pPos.z);
        if (d < 52 && !smokeBlocked && !segmentHitsCollider(dr.x, dr.z, pPos.x, pPos.z, this.world.colliders, Math.max(2.6, dr.y))) {
          dr.fireCooldown = dr.fireInterval;
          const dir = new THREE.Vector3(pPos.x - dr.x, pPos.y + 2.8 - dr.y, pPos.z - dr.z).normalize();
          this.spawnProjectile({
            x: dr.x,
            y: dr.y - 0.2,
            z: dr.z,
            dir,
            speed: 155,
            fromEnemy: true,
            damage: dr.damage,
            damageType: 'laser',
            visualKind: 'pulse',
            gravity: 0,
            drag: 0,
            accel: 0,
            splashRadius: 0,
            homing: false,
            pierceFrontArmor: false,
            life: 1.1,
            color: dr.healPerSec > 0 ? 0x6dff8c : 0xff7b42,
            scale: 0.85,
            attacker: `${owner.pilotCallsign || owner.role}(ドローン)`,
            weapon: '追従ドローン',
          });
        }
      }
    }
  }

  private isPosInSmoke(x: number, y: number, z: number): boolean {
    for (const s of this.smokes) {
      if (s.life <= 0) continue;
      if (
        Math.hypot(x - s.x, z - s.z) <= s.currentRadius &&
        y >= s.y - 3.0 &&
        y <= s.y + s.currentVerticalRadius
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns true if the 3D line-of-sight segment A->B intersects any active smoke cloud volume.
   * Works even when both observer and target are outside the smoke cloud.
   */
  private segmentHitsSmoke(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ): boolean {
    if (this.smokes.length === 0) return false;
    const dx = bx - ax;
    const dz = bz - az;
    const segLenSq = dx * dx + dz * dz;
    for (const s of this.smokes) {
      if (s.life <= 0) continue;
      const effR = s.currentRadius * 0.92;
      let t = 0;
      if (segLenSq > 1e-4) {
        t = ((s.x - ax) * dx + (s.z - az) * dz) / segLenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
      }
      const cx = ax + dx * t;
      const cz = az + dz * t;
      const distSq = (cx - s.x) * (cx - s.x) + (cz - s.z) * (cz - s.z);
      if (distSq <= effR * effR) {
        const cy = ay + (by - ay) * t;
        if (cy >= s.y - 2.5 && cy <= s.y + s.currentVerticalRadius) {
          return true;
        }
      }
    }
    return false;
  }

  private spawnThrusterBurstRing(x: number, y: number, z: number, color: number, scale = 1.0): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.railRingGeo, ringMat);
    ring.position.set(x, y, z);
    ring.rotation.x = Math.PI / 2;
    ring.scale.setScalar(scale);
    this.scene.add(ring);
    this.vfxList.push({
      mesh: ring,
      life: 0.24,
      maxLife: 0.24,
      expandRate: 5.5 * scale,
      fadeMat: ringMat,
      disposeGeo: false,
    });
  }

  private startEnemyDash(
    e: EnemyUnit,
    dirX: number,
    dirZ: number,
    distToPlayer: number,
    durMult = 1.0
  ): void {
    const mob = ENEMY_MOBILITY[e.role];
    const len = Math.hypot(dirX, dirZ) || 1;
    e.dashDirX = dirX / len;
    e.dashDirZ = dirZ / len;
    e.dashTimer = (mob.dashDurMin + Math.random() * (mob.dashDurMax - mob.dashDurMin)) * durMult;
    e.dashCooldown =
      (mob.dashCdMin + Math.random() * (mob.dashCdMax - mob.dashCdMin)) * e.dashCdMult;
    e.dashing = true;

    // Snappy initial thruster impulse matching player Shift-dash responsiveness
    const kick = e.isAce ? 13.5 : e.tier === 'elite' ? 10.5 : 8.0;
    e.vx += e.dashDirX * kick;
    e.vz += e.dashDirZ * kick;

    this.audio.playEnemyThrusterBurst(distToPlayer, 'dash', e.role === 'heavy' && !e.isAce, Boolean(e.isAce));
    this.spawnSparks(
      e.x - e.dashDirX * 1.8,
      e.y + 3.0,
      e.z - e.dashDirZ * 1.8,
      e.exhaustColor,
      e.isAce ? 10 : 6
    );
    if (e.isAce || e.tier === 'elite' || distToPlayer < 72) {
      this.spawnThrusterBurstRing(
        e.x - e.dashDirX * 1.6,
        e.y + 3.0,
        e.z - e.dashDirZ * 1.6,
        e.exhaustColor,
        e.isAce ? 1.55 : 1.05
      );
    }
  }

  private startEnemyFlight(
    e: EnemyUnit,
    desiredAlt: number,
    distToPlayer: number,
    durMult = 1.0
  ): void {
    const mob = ENEMY_MOBILITY[e.role];
    const jumpBoost = e.isAce ? mob.jumpVel * 1.18 : mob.jumpVel;
    if (e.grounded) {
      e.vy = jumpBoost;
      e.grounded = false;
    } else {
      e.vy = Math.max(e.vy, jumpBoost * 0.62);
    }
    e.flightTargetAlt = Math.min(e.maxAlt, Math.max(5.5, desiredAlt));
    e.flightTimer =
      (mob.flightDurMin + Math.random() * (mob.flightDurMax - mob.flightDurMin)) *
      e.flightDurMult *
      durMult;
    e.flightCooldown =
      (mob.flightCdMin + Math.random() * (mob.flightCdMax - mob.flightCdMin)) * e.flightCdMult;
    e.flying = true;
    this.audio.playEnemyThrusterBurst(distToPlayer, 'flight', e.role === 'heavy' && !e.isAce, Boolean(e.isAce));
    this.spawnSparks(e.x, e.y + 1.0, e.z, e.exhaustColor, e.isAce ? 12 : e.role === 'heavy' ? 10 : 7);
    if (e.isAce || e.tier === 'elite' || distToPlayer < 75) {
      this.spawnThrusterBurstRing(e.x, e.y + 0.6, e.z, e.exhaustColor, e.isAce ? 1.85 : 1.25);
    }
  }

  private performEnemyMeleeSlash(
    e: EnemyUnit,
    tx: number,
    ty: number,
    tz: number,
    distToPlayer: number,
    targetKind: 'lead' | 'wingman' | 'pilot' | 'defense'
  ): void {
    triggerWalkerMeleeSwing(e.rig, true, 'slash');
    const isBackhand = e.rig.meleeComboL % 2 === 1;
    const bladeColor = e.meleeBladeColor ?? e.exhaustColor;
    const slashRange = e.isAce ? 12.2 : 9.8;
    const arc = 1.15;
    const slashTilt = (isBackhand ? -1 : 1) * 0.28;

    // Lunge forward into the slash (scaled by pilot meleeMastery & trait)
    const lungeForce = (e.isAce ? 13.5 : 9.2) * e.pilotBonuses.meleeLungeMult;
    e.vx += -Math.sin(e.yaw) * lungeForce;
    e.vz += -Math.cos(e.yaw) * lungeForce;

    // Dramatic glowing energy slash crescent VFX
    const outerMat = new THREE.MeshBasicMaterial({
      color: bladeColor,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const outerGeo = new THREE.RingGeometry(slashRange * 0.25, slashRange * 0.85, 20, 1, -arc * 0.65, arc * 1.3);
    const outerSlash = new THREE.Mesh(outerGeo, outerMat);
    outerSlash.position.set(e.x, e.y + 4.1, e.z);
    outerSlash.rotation.order = 'YXZ';
    outerSlash.rotation.y = e.yaw + Math.PI / 2;
    outerSlash.rotation.x = -Math.PI / 2 + slashTilt;
    this.scene.add(outerSlash);
    this.vfxList.push({
      mesh: outerSlash,
      life: 0.28,
      maxLife: 0.28,
      expandRate: 4.0,
      fadeMat: outerMat,
      disposeGeo: true,
    });

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const coreGeo = new THREE.RingGeometry(slashRange * 0.5, slashRange * 0.8, 20, 1, -arc * 0.6, arc * 1.2);
    const coreSlash = new THREE.Mesh(coreGeo, coreMat);
    coreSlash.position.set(e.x, e.y + 4.18, e.z);
    coreSlash.rotation.order = 'YXZ';
    coreSlash.rotation.y = e.yaw + Math.PI / 2;
    coreSlash.rotation.x = -Math.PI / 2 + slashTilt;
    this.scene.add(coreSlash);
    this.vfxList.push({
      mesh: coreSlash,
      life: 0.22,
      maxLife: 0.22,
      expandRate: 4.4,
      fadeMat: coreMat,
      disposeGeo: true,
    });

    for (let i = -2; i <= 2; i++) {
      const a = e.yaw + i * 0.3;
      this.spawnSparks(
        e.x - Math.sin(a) * (slashRange * 0.62),
        e.y + 4.0,
        e.z - Math.cos(a) * (slashRange * 0.62),
        bladeColor,
        4
      );
    }

    this.audio.playEnemyMeleeSlash(distToPlayer);

    const d3d = Math.hypot(tx - e.x, (ty - e.y) * 0.7, tz - e.z);
    if (d3d <= slashRange) {
      const baseMeleeDmg = e.comboStyle === 'kurogane_final' ? 28 : e.isAce ? 22 : 16;
      const dmg = Math.round(baseMeleeDmg * e.pilotBonuses.meleeDamageMult);
      if (targetKind === 'defense') {
        this.damageDefenseTarget(dmg, tx, tz);
      } else {
        this.applyHitToFriendly(targetKind, dmg, 'laser', {
          hitX: tx,
          hitY: ty + 3.6,
          hitZ: tz,
          weaponKind: 'melee',
          attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
          weapon: '近接ブレード',
        });
      }
    }
  }

  private getEnemyRoleLabel(role: EnemyRole): string {
    switch (role) {
      case 'recon':
        return '斥候機';
      case 'sniper':
        return '狙撃機';
      case 'artillery':
        return '砲撃機';
      case 'bruiser':
        return '突撃機';
      case 'heavy':
        return '重装甲機';
      case 'tank':
        return '戦車';
      default:
        return '歩兵機';
    }
  }

  private pickBestLootForEnemy(e: EnemyUnit): WorldData['lootNodes'][number] | null {
    const mode = this.getActiveBattleMode();
    if (mode === 'frontline' || mode === 'survival') return null;
    const claimed = new Set<string>();
    for (const other of this.enemies) {
      if (other.alive && other.id !== e.id && other.targetLootId) {
        claimed.add(other.targetLootId);
      }
    }

    const reqIntel = getChapterByMapId(this.currentMapId).clearCondition.requiredIntel ?? 0;
    const uncollectedIntel =
      reqIntel > 0 ? this.world.lootNodes.filter((n) => !n.collected && n.kind === 'intel').length : 0;

    let best: WorldData['lootNodes'][number] | null = null;
    let bestScore = Infinity;
    for (const node of this.world.lootNodes) {
      if (node.collected) continue;
      // Never let enemy scavengers permanently starve the player of chapter-required intel
      if (node.kind === 'intel' && reqIntel > 0 && this.intelCount + uncollectedIntel <= reqIntel) {
        continue;
      }
      // Heavy walkers prefer ground-level caches rather than high rooftops
      const ny = node.y ?? 0;
      if (e.role === 'heavy' && ny > 4.0) continue;
      const d = Math.hypot(node.x - e.x, node.z - e.z);
      const valueBonus =
        node.kind === 'intel'
          ? -65
          : node.kind === 'armory'
          ? -55
          : node.kind === 'enemy_drop'
          ? -75
          : node.kind === 'fuel_pod' && e.hp < e.maxHp * 0.7
          ? -60
          : 0;
      const claimPenalty = claimed.has(node.id) ? 140 : 0;
      const score = d + valueBonus + claimPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = node;
      }
    }
    return best;
  }

  private pickNearestExtractionForEnemy(e: EnemyUnit): ExtractionZone | null {
    let best: ExtractionZone | null = null;
    let bestD = Infinity;
    for (const ez of this.world.extractions) {
      const d = Math.hypot(ez.x - e.x, ez.z - e.z);
      if (d < bestD) {
        bestD = d;
        best = ez;
      }
    }
    return best;
  }

  private beginEnemyExtraction(e: EnemyUnit): void {
    e.aiState = 'extracting';
    e.targetLootId = null;
    e.lootTimer = 0;
    if (!e.extractGoal) {
      e.extractGoal = this.pickNearestExtractionForEnemy(e);
    }
    if (!e.extractAnnounced && e.extractGoal && (e.carriedLootValue >= 280 || e.carriedIntel > 0)) {
      e.extractAnnounced = true;
      const roleTxt = this.getEnemyRoleLabel(e.role);
      const intelTxt = e.carriedIntel > 0 ? `＋情報×${e.carriedIntel}` : '';
      this.hud.setRadioMessage(
        `警告「敵スカベンジャー(${roleTxt})が物資 ${e.carriedLootValue}CR${intelTxt} を抱えて『${e.extractGoal.name}』へ離脱開始！ 阻止せよ！」`
      );
      this.audio.playAlarm(580);
    }
  }

  private completeEnemyLootCollection(e: EnemyUnit, node: WorldData['lootNodes'][number]): void {
    if (node.collected) return;
    node.collected = true;
    if (node.mesh) node.mesh.visible = false;
    if (node.beacon) node.beacon.visible = false;
    this.spawnSparks(node.x, (node.y ?? 0) + 1.8, node.z, 0xffd24c, 12);

    e.carriedLootValue += node.value;
    if (node.kind === 'intel') {
      e.carriedIntel += 1;
    } else if (node.kind === 'enemy_drop') {
      e.carriedIntel += node.savedIntel ?? 0;
      if (node.savedParts) e.carriedParts.push(...node.savedParts);
    } else if (node.kind === 'armory' || node.kind === 'scrap') {
      e.carriedParts.push(pickSalvageDropForCrate(node.id));
    } else if (node.kind === 'supply' || node.kind === 'fuel_pod') {
      const healFrac = node.kind === 'fuel_pod' ? 0.35 : 0.22;
      e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * healFrac));
      e.fuel = e.maxFuel;
      e.hpBarMesh.scale.x = Math.max(0.01, e.hp / e.maxHp);
    }

    e.lootIndicatorMesh.visible = true;
    e.targetLootId = null;

    const pPos = this.getPlayerPos();
    const distToPlayer = Math.hypot(e.x - pPos.x, e.z - pPos.z);
    if (node.kind === 'intel' || node.kind === 'armory' || distToPlayer < 190) {
      const roleTxt = this.getEnemyRoleLabel(e.role);
      this.hud.setRadioMessage(
        `傍受通信「敵スカベンジャー(${roleTxt})が『${node.label}』を回収！ 撃破すれば奪い返せるぞ！」`
      );
    }

    if (e.carriedLootValue >= e.lootThreshold || e.carriedIntel > 0) {
      this.beginEnemyExtraction(e);
    } else {
      e.aiState = 'scavenge';
    }
  }

  private completeEnemyExtraction(e: EnemyUnit): void {
    if (!e.alive) return;
    e.alive = false;
    e.extracted = true;
    this.rivalsExtractedCount++;
    this.scene.remove(e.rig.root);
    this.spawnShockwave(e.x, e.y + 4.0, e.z, 8.0, 0xff66cc);
    this.spawnSparks(e.x, e.y + 4.0, e.z, 0xffe066, 20);
    const roleTxt = this.getEnemyRoleLabel(e.role);
    const intelTxt = e.carriedIntel > 0 ? `＋作戦情報×${e.carriedIntel}` : '';
    this.hud.setRadioMessage(
      `通信「敵スカベンジャー(${roleTxt})が物資 ${e.carriedLootValue}CR${intelTxt} を持ち逃げし戦区から離脱した！」`
    );
  }

  private findArenaCoverPoint(
    ex: number,
    ez: number,
    tx: number,
    tz: number
  ): { x: number; z: number } | null {
    // Pick the nearest Arena pillar/barricade whose opposite side shields from (tx, tz)
    const toTargetX = tx - ex;
    const toTargetZ = tz - ez;
    const toTargetD = Math.hypot(toTargetX, toTargetZ) || 1;
    const dirX = toTargetX / toTargetD;
    const dirZ = toTargetZ / toTargetD;

    let bestX = 0;
    let bestZ = 0;
    let bestScore = Infinity;
    for (const c of this.world.colliders) {
      if (c.height < 4.0) continue;
      const w = c.maxX - c.minX;
      const d = c.maxZ - c.minZ;
      if (w > 40 || d > 40) continue; // skip outer perimeter walls
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const halfR = Math.max(w, d) * 0.5 + 3.2;
      // Stand on the side opposite the player
      const candX = cx - dirX * halfR;
      const candZ = cz - dirZ * halfR;
      const distMe = Math.hypot(candX - ex, candZ - ez);
      if (distMe > 56) continue;
      if (Math.abs(candX) > this.world.mapLimit - 6 || Math.abs(candZ) > this.world.mapLimit - 6) continue;
      if (segmentHitsCollider(candX, candZ, tx, tz, this.world.colliders, 3.6)) {
        const score = distMe;
        if (score < bestScore) {
          bestScore = score;
          bestX = candX;
          bestZ = candZ;
        }
      }
    }
    return bestScore < Infinity ? { x: bestX, z: bestZ } : null;
  }

  private executeArenaMeleeImpact(
    e: EnemyUnit,
    ap: ArenaParityState,
    tx: number,
    ty: number,
    tz: number,
    distToTarget: number,
    targetKind: 'lead' | 'wingman' | 'pilot' | 'defense'
  ): void {
    const st = ap.stats;
    const isLeft = ap.meleeWindupIsLeft;
    const isBarePunch = ap.meleeWindupIsBarePunch;
    const hand = isLeft ? ap.handL : ap.handR;
    const spec = isBarePunch ? BARE_HAND_PUNCH_SPEC : isLeft ? st.weaponLSpec : st.weaponRSpec;
    const partName = isBarePunch ? '素手パンチ' : isLeft ? st.weaponL.name : st.weaponR.name;
    const weaponId = isBarePunch ? 'bare_hand_punch' : isLeft ? st.weaponL.id : st.weaponR.id;
    const armPen = getArenaArmPenalties(ap.armor.arms);
    const cadenceMult = 1.0 + Math.pow(1 - ap.skill.dualFireEfficiency, 1.15) * 1.45;
    const T = ARENA_AI_MELEE_TUNING;
    const isHeavyMelee = !isBarePunch && (spec.damage >= 120 || spec.damageType === 'blunt' || spec.fireInterval >= 0.65);

    // Apply per-hand cooldown, shared R/L lockout, and post-swing recovery end-lag
    const baseInterval = spec.fireInterval * armPen.fireIntervalMult * st.meleeCooldownMult * cadenceMult * T.meleeCooldownMult;
    hand.fireCooldown = Math.max(T.minHandCooldown, baseInterval);
    ap.meleeGlobalCooldown =
      T.globalCooldownLowRank + (T.globalCooldownHighRank - T.globalCooldownLowRank) * ap.skill.prog;
    ap.meleeRecoveryTimer = isHeavyMelee ? T.recoveryHeavy : T.recoveryLight;
    ap.heat = Math.min(100, ap.heat + spec.heatPerShot);

    const meleeStyle = isBarePunch ? 'punch' : this.getMeleeAnimStyle(weaponId, spec);
    triggerWalkerMeleeSwing(e.rig, isLeft, meleeStyle);

    // Lock swing direction from windup so lateral dodging / shot-dash cleanly evades
    const fwdX = ap.meleeWindupDirX;
    const fwdZ = ap.meleeWindupDirZ;
    const swingYaw = Math.atan2(-fwdX, -fwdZ);
    e.yaw = swingYaw;

    // Moderate lunge impulse so AI doesn't clip/stick endlessly onto the player
    const lunge = (spec.meleeLunge ?? 14) * (isBarePunch ? 0.36 : 0.32) * st.meleeLungeMult;
    e.vx = fwdX * lunge;
    e.vz = fwdZ * lunge;
    this.audio.playWeaponSound(isBarePunch ? 'melee_blunt' : spec.sound);

    // High-visibility melee slash / thrust / slam VFX so player always reads the strike
    const range = spec.meleeRange ?? (isBarePunch ? 8.8 : 10.0);
    const arc = spec.meleeArc ?? 1.05;
    const fxX = e.x + fwdX * (range * 0.55);
    const fxY = e.y + 4.0;
    const fxZ = e.z + fwdZ * (range * 0.55);

    if (spec.damageType === 'laser' || (!isBarePunch && spec.damageType === 'piercing' && arc > 1.0)) {
      const slashMat = new THREE.MeshBasicMaterial({
        color: spec.projectileColor,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      });
      const slashGeo = new THREE.RingGeometry(range * 0.28, range * 0.86, 20, 1, -arc * 0.65, arc * 1.3);
      const slashMesh = new THREE.Mesh(slashGeo, slashMat);
      slashMesh.position.set(e.x, e.y + 4.1, e.z);
      slashMesh.rotation.order = 'YXZ';
      slashMesh.rotation.y = swingYaw + Math.PI / 2;
      slashMesh.rotation.x = -Math.PI / 2 + (isLeft ? -0.24 : 0.24);
      this.scene.add(slashMesh);
      this.vfxList.push({
        mesh: slashMesh,
        life: 0.28,
        maxLife: 0.28,
        expandRate: 3.8,
        fadeMat: slashMat,
        disposeGeo: true,
      });
      this.spawnSparks(fxX, fxY, fxZ, spec.projectileColor, 14);
    } else if (!isBarePunch && spec.damageType === 'piercing') {
      const dir = new THREE.Vector3(fwdX, 0, fwdZ).normalize();
      this.spawnLineBeam(e.x, e.y + 4.05, e.z, dir, range, spec.projectileColor, 0.34, 0.24);
      this.spawnSparks(fxX, fxY, fxZ, spec.projectileColor, 14);
    } else {
      this.spawnShockwave(fxX, fxY - 0.5, fxZ, Math.max(3.4, spec.splashRadius || 4.0), spec.projectileColor);
      this.spawnSparks(fxX, fxY, fxZ, spec.projectileColor, 16);
    }

    // Dodgeable hit check:
    // 1) Active player shot-dash cleanly evades the strike
    const targetWalker = targetKind === 'lead' ? this.lead : targetKind === 'wingman' ? this.wingman : null;
    if (targetWalker && targetWalker.shotDashTimer > 0) {
      return;
    }

    // 2) Range, vertical clearance, and locked-direction arc check
    const hitRange = range + 0.35;
    if (distToTarget > hitRange || Math.abs(ty - e.y) > 4.8) {
      return;
    }
    const toTargetX = tx - e.x;
    const toTargetZ = tz - e.z;
    const toLen = Math.hypot(toTargetX, toTargetZ) || 1;
    const dot = (toTargetX / toLen) * fwdX + (toTargetZ / toLen) * fwdZ;
    const minCos = Math.cos(Math.min(1.45, arc * 0.92));
    if (dot < minCos && distToTarget > 3.6) {
      return;
    }

    const dmgMult = isBarePunch ? T.punchDamageMult : T.meleeDamageMult;
    const meleeDmg = Math.max(12, Math.round(spec.damage * st.damageMult * st.meleeDamageMult * dmgMult));

    if (targetKind === 'lead' || targetKind === 'wingman' || targetKind === 'pilot') {
      this.applyHitToFriendly(targetKind, meleeDmg, spec.damageType, {
        weaponKind: 'melee',
        hitX: tx,
        hitY: ty + 3.2,
        hitZ: tz,
        attacker: e.pilotCallsign || e.role,
        weapon: partName,
      });
      if (isBarePunch && (targetKind === 'lead' || targetKind === 'wingman')) {
        const fu = targetKind === 'lead' ? this.lead : this.wingman;
        fu.vx += (toTargetX / toLen) * 14;
        fu.vz += (toTargetZ / toLen) * 14;
        this.audio.playMeleeImpact('punch');
      }
      this.spawnSparks(tx, ty + 3.2, tz, isBarePunch ? 0xffd27a : spec.projectileColor, 14);
    }
  }

  private fireArenaHandWeapon(
    e: EnemyUnit,
    ap: ArenaParityState,
    isLeft: boolean,
    tx: number,
    ty: number,
    tz: number,
    tvx: number,
    tvy: number,
    tvz: number,
    distToTarget: number,
    targetKind: 'lead' | 'wingman' | 'pilot' | 'defense',
    targetSmokeBlocked: boolean
  ): boolean {
    const st = ap.stats;
    const hand = isLeft ? ap.handL : ap.handR;
    const spec = isLeft ? st.weaponLSpec : st.weaponRSpec;
    const partName = isLeft ? st.weaponL.name : st.weaponR.name;

    if (hand.reloading || hand.fireCooldown > 0) return false;
    if (ap.overheated || ap.heat >= st.overheatLimit) return false;

    const headPen = getArenaHeadPenalties(ap.armor.head);
    const armPen = getArenaArmPenalties(ap.armor.arms);
    const cadenceMult = 1.0 + Math.pow(1 - ap.skill.dualFireEfficiency, 1.15) * 1.45;
    const T = ARENA_AI_MELEE_TUNING;

    // 1) Already threw this hand's empty gun -> telegraphed bare-handed punch in close range!
    if (hand.thrown) {
      if (ap.meleeWindupTimer > 0 || ap.meleeRecoveryTimer > 0 || ap.meleeGlobalCooldown > 0) return false;
      const punchRange = (BARE_HAND_PUNCH_SPEC.meleeRange ?? 8.8) + 0.35;
      if (distToTarget > punchRange || Math.abs(ty - e.y) > 4.8) return false;
      const dx = tx - e.x;
      const dz = tz - e.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const windup = T.windupLightLowRank + (T.windupLightHighRank - T.windupLightLowRank) * ap.skill.prog;
      ap.meleeWindupTimer = windup;
      ap.meleeWindupDuration = windup;
      ap.meleeWindupIsLeft = isLeft;
      ap.meleeWindupIsBarePunch = true;
      ap.meleeWindupDirX = dx / dLen;
      ap.meleeWindupDirZ = dz / dLen;
      ap.meleeWindupFxTimer = 0.08;
      e.dashing = false;
      this.spawnThrusterBurstRing(e.x, e.y + 3.6, e.z, 0xff5a3a, 1.25);
      this.spawnSparks(e.x, e.y + 3.8, e.z, 0xffd27a, 10);
      this.audio.playEnemyThrusterBurst(distToTarget, 'dash', false, false);
      return true;
    }

    // 2) Ranged weapon out of ammo: reload if reserve remains, otherwise throw the empty gun once!
    if (!spec.isMelee && hand.ammo <= 0) {
      if (hand.reserveAmmo > 0) {
        hand.reloading = true;
        hand.reloadTimer = spec.reloadTime * st.reloadMult;
        return false;
      }
      // Out of both magazine and reserve ammo -> throw weapon once when within throwing range!
      if (distToTarget <= 46) {
        hand.thrown = true;
        hand.reloading = false;
        hand.fireCooldown = 0.65 * armPen.fireIntervalMult;
        const thrownMesh = detachWalkerHandWeapon(e.rig, isLeft);
        triggerWalkerMeleeSwing(e.rig, isLeft, 'throw');
        if (distToTarget < 95) {
          this.audio.playWeaponThrowWhoosh();
        }
        const sideSign = isLeft ? -1.75 : 1.75;
        const eMx = e.x + Math.cos(e.yaw) * sideSign - Math.sin(e.yaw) * 2.1;
        const muzzleY = e.y + 4.15;
        const eMz = e.z - Math.sin(e.yaw) * sideSign - Math.cos(e.yaw) * 2.1;
        const throwSpd = 64;
        const travelT = Math.min(1.2, distToTarget / throwSpd) * ap.skill.leadAccuracy * headPen.leadMult;
        const dropComp = 0.5 * 12.5 * Math.pow(distToTarget / throwSpd, 2);
        const aimX = tx + tvx * travelT;
        const aimY = ty + 3.3 + Math.min(8.5, dropComp) + tvy * travelT * 0.35;
        const aimZ = tz + tvz * travelT;
        const dir = new THREE.Vector3(aimX - eMx, aimY - muzzleY, aimZ - eMz).normalize();
        const throwDmg = Math.round((34 + Math.min(18, spec.recoil * 7)) * st.damageMult * st.meleeDamageMult);
        this.spawnProjectile({
          x: eMx,
          y: muzzleY,
          z: eMz,
          dir,
          speed: throwSpd,
          fromEnemy: true,
          damage: throwDmg,
          damageType: 'blunt',
          visualKind: 'grenade',
          gravity: 12.5,
          drag: 0.08,
          accel: 0,
          splashRadius: 0,
          homing: false,
          pierceFrontArmor: true,
          life: 2.4,
          color: 0xffd27a,
          scale: 1.5,
          attacker: e.pilotCallsign || e.role,
          weapon: `${partName}（投擲）`,
          customMesh: thrownMesh ?? undefined,
          spinSpeed: 18.5,
          knockback: 8.5,
        });
        debugLog(
          'COMBAT',
          `武器投擲(敵AI): ${e.pilotCallsign || e.role} ${isLeft ? '左手' : '右手'}[${partName}] → 素手パンチ移行`,
          this.elapsedSec
        );
        return true;
      }
      return false;
    }

    if (spec.isMelee) {
      // Never start a new melee swing during an active windup, recovery, or global melee lockout
      if (ap.meleeWindupTimer > 0 || ap.meleeRecoveryTimer > 0 || ap.meleeGlobalCooldown > 0) return false;
      const range = (spec.meleeRange ?? 9.5) + 0.35;
      if (distToTarget > range || Math.abs(ty - e.y) > 4.8) return false;
      const dx = tx - e.x;
      const dz = tz - e.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const isHeavyMelee = spec.damage >= 120 || spec.damageType === 'blunt' || spec.fireInterval >= 0.65;
      const windup = isHeavyMelee
        ? T.windupHeavyLowRank + (T.windupHeavyHighRank - T.windupHeavyLowRank) * ap.skill.prog
        : T.windupLightLowRank + (T.windupLightHighRank - T.windupLightLowRank) * ap.skill.prog;
      ap.meleeWindupTimer = windup;
      ap.meleeWindupDuration = windup;
      ap.meleeWindupIsLeft = isLeft;
      ap.meleeWindupIsBarePunch = false;
      ap.meleeWindupDirX = dx / dLen;
      ap.meleeWindupDirZ = dz / dLen;
      ap.meleeWindupFxTimer = 0.08;
      e.dashing = false;
      // Clear red/weapon-colored telegraph ring & charge sparks so player sees the windup and can evade
      this.spawnThrusterBurstRing(e.x, e.y + 3.8, e.z, 0xff3b3b, isHeavyMelee ? 1.55 : 1.3);
      this.spawnSparks(e.x, e.y + 4.0, e.z, spec.projectileColor, 12);
      this.audio.playEnemyThrusterBurst(distToTarget, 'dash', false, false);
      return true;
    }

    // Ranged weapon range check
    const maxWeaponRange = Math.max(
      28,
      Math.min(135, spec.projectileSpeed * spec.projectileLife * (spec.drag > 0 ? 0.65 : 0.92))
    );
    if (distToTarget > maxWeaponRange) return false;

    hand.ammo = Math.max(0, hand.ammo - 1);
    hand.fireCooldown = spec.fireInterval * armPen.fireIntervalMult * cadenceMult;
    ap.heat = Math.min(100, ap.heat + spec.heatPerShot);

    if (hand.ammo <= 0 && hand.reserveAmmo > 0) {
      hand.reloading = true;
      hand.reloadTimer = spec.reloadTime * st.reloadMult;
    }

    const sideSign = isLeft ? -1.75 : 1.75;
    const eMx = e.x + Math.cos(e.yaw) * sideSign - Math.sin(e.yaw) * 2.2;
    const muzzleY = e.y + 4.15;
    const eMz = e.z - Math.sin(e.yaw) * sideSign - Math.cos(e.yaw) * 2.2;

    // Evasion penalty: moving, dashing, or airborne targets disrupt AI tracking & widen angular error
    const targetHorizSpeed = Math.hypot(tvx, tvz);
    const targetWalker =
      targetKind === 'lead' ? this.lead : targetKind === 'wingman' ? this.wingman : null;
    const targetDashing = Boolean(targetWalker && (targetWalker.dashing || targetWalker.shotDashTimer > 0));
    const targetAirborne = Boolean(targetWalker && !targetWalker.grounded);
    const evasionLeadMult = targetDashing ? 0.48 : targetHorizSpeed > 14 ? 0.72 : 0.9;
    const evasionSpreadAdd =
      Math.min(0.105, targetHorizSpeed * 0.0022) +
      (targetDashing ? 0.055 : 0) +
      (targetAirborne ? 0.035 : 0);

    const effLead = ap.skill.leadAccuracy * headPen.leadMult * evasionLeadMult * (targetSmokeBlocked ? 0.2 : 1.0);
    const travelT = Math.min(1.8, distToTarget / Math.max(24, spec.projectileSpeed)) * effLead;
    const dropComp = spec.gravity > 0 ? Math.min(9.5, 0.5 * spec.gravity * Math.pow(distToTarget / Math.max(24, spec.projectileSpeed), 2)) : 0;
    const aimBaseY =
      spec.gravity >= 12 && spec.splashRadius > 0
        ? 2.2
        : ap.personaId === 'outrange_sniper' || ap.personaId === 'aerial_ace'
        ? 3.95
        : 3.55;
    const aimX = tx + tvx * travelT;
    const aimY = ty + aimBaseY + dropComp + tvy * travelT * 0.4;
    const aimZ = tz + tvz * travelT;

    const effSpread =
      (Math.max(0.012, spec.spread) * st.spreadMult * armPen.spreadMult * ap.skill.aimErrorMult +
        ap.skill.aimJitterRad +
        evasionSpreadAdd) *
      headPen.spreadMult *
      (targetSmokeBlocked ? 2.4 : 1.0);
    const dmg = Math.round(spec.damage * st.damageMult * st.rangedDamageMult);

    const recoilStyle = this.getRangedRecoilStyle(spec);
    triggerWalkerRangedFire(e.rig, isLeft, spec.recoil * st.rangedRecoilMult, recoilStyle);
    this.spawnMuzzleFlash(eMx, muzzleY, eMz, spec.projectileColor, spec.splashRadius > 0 ? 1.45 : 1.0, spec.visualKind);
    if (spec.damageType === 'ballistic') {
      this.spawnShellCasing(eMx, muzzleY, eMz, e.yaw, isLeft ? -1 : 1);
    }
    if (distToTarget < 115) {
      this.audio.playWeaponSound(spec.sound);
    }

    const aiBlastR = spec.blastRadius ?? spec.splashRadius;
    for (let p = 0; p < spec.pellets; p++) {
      const dir = new THREE.Vector3(aimX - eMx, aimY - muzzleY, aimZ - eMz).normalize();
      if (spec.visualKind === 'shotgun' || (spec.visualKind === 'laser' && spec.pellets >= 4)) {
        const fanAngle = ((p / Math.max(1, spec.pellets - 1)) - 0.5) * 0.24;
        const cosF = Math.cos(fanAngle);
        const sinF = Math.sin(fanAngle);
        const rx = dir.x * cosF - dir.z * sinF;
        const rz = dir.x * sinF + dir.z * cosF;
        dir.x = rx;
        dir.z = rz;
      } else if (spec.homing) {
        dir.y += 0.22 + (p % 2) * 0.08;
      }
      dir.x += (Math.random() - 0.5) * effSpread;
      dir.y += (Math.random() - 0.5) * effSpread * 0.72;
      dir.z += (Math.random() - 0.5) * effSpread;
      dir.normalize();

      if (spec.visualKind === 'sniper' || spec.visualKind === 'laser' || spec.visualKind === 'rail') {
        this.spawnLineBeam(eMx, muzzleY, eMz, dir, Math.min(110, distToTarget + 6), spec.projectileColor, 0.09, 0.22);
      }

      this.spawnProjectile({
        x: eMx,
        y: muzzleY,
        z: eMz,
        dir,
        speed: spec.projectileSpeed,
        fromEnemy: true,
        damage: dmg,
        damageType: spec.damageType,
        visualKind: spec.visualKind,
        gravity: spec.gravity,
        drag: spec.drag,
        accel: spec.accel,
        splashRadius: aiBlastR,
        homing: Boolean(spec.homing),
        pierceFrontArmor:
          aiBlastR > 0 ||
          Boolean(spec.homing) ||
          spec.sound === 'sniper' ||
          spec.damageType === 'laser' ||
          spec.visualKind === 'heavy_slug',
        life: spec.projectileLife,
        color: spec.projectileColor,
        scale: spec.projectileScale,
        attacker: e.pilotCallsign || e.role,
        weapon: partName,
      });
    }
    return true;
  }

  private updateArenaOpponent(
    e: EnemyUnit,
    ap: ArenaParityState,
    dt: number,
    pPos: { x: number; y: number; z: number },
    playerVx: number,
    playerVy: number,
    playerVz: number,
    playerAimX: number,
    playerAimZ: number,
    playerDashing: boolean,
    playerInSmoke: boolean
  ): void {
    const st = ap.stats;
    const persona = ap.persona;
    const skill = ap.skill;
    const radius = st.locomotion === 'tank' ? 2.65 : st.weight > 125 ? 2.35 : 2.0;

    e.hpBarMesh.lookAt(this.camera.position);
    e.dashCooldown = Math.max(0, e.dashCooldown - dt);
    e.flightCooldown = Math.max(0, e.flightCooldown - dt);
    e.evadeReactTimer = Math.max(0, e.evadeReactTimer - dt);
    e.recentDamage = Math.max(0, e.recentDamage - dt * 16);
    e.empStunTimer = Math.max(0, e.empStunTimer - dt);
    e.empSlowTimer = Math.max(0, e.empSlowTimer - dt);
    ap.shotDashCooldown = Math.max(0, ap.shotDashCooldown - dt);
    ap.shoulderCooldown = Math.max(0, ap.shoulderCooldown - dt);
    ap.packCooldown = Math.max(0, ap.packCooldown - dt);
    ap.zigZagTimer = Math.max(0, ap.zigZagTimer - dt);
    ap.coverHoldTimer = Math.max(0, ap.coverHoldTimer - dt);
    ap.meleeRecoveryTimer = Math.max(0, ap.meleeRecoveryTimer - dt);
    ap.meleeGlobalCooldown = Math.max(0, ap.meleeGlobalCooldown - dt);

    const TMelee = ARENA_AI_MELEE_TUNING;
    const hasMeleeEquip =
      Boolean(st.weaponRSpec.isMelee) || Boolean(st.weaponLSpec.isMelee) || ap.handR.thrown || ap.handL.thrown;
    const isMeleeOrInfighter = hasMeleeEquip || persona.id === 'infighter';

    // Hand reload & cooldown timers (identical to player updateHandWeapon)
    for (const hand of [ap.handR, ap.handL]) {
      hand.fireCooldown = Math.max(0, hand.fireCooldown - dt);
      if (hand.reloading) {
        hand.reloadTimer -= dt;
        if (hand.reloadTimer <= 0) {
          hand.reloading = false;
          const needed = hand.maxAmmo - hand.ammo;
          const take = Math.min(needed, hand.reserveAmmo);
          hand.ammo += take;
          hand.reserveAmmo -= take;
        }
      }
    }

    const tx = pPos.x;
    const ty = pPos.y;
    const tz = pPos.z;
    const dx = tx - e.x;
    const dz = tz - e.z;
    const d = Math.hypot(dx, dz);
    const nx = dx / Math.max(0.01, d);
    const nz = dz / Math.max(0.01, d);
    const perpX = -nz * ap.zigZagSign;
    const perpZ = nx * ap.zigZagSign;

    // Cancel pending melee windup if stunned or overheated; otherwise advance windup telegraph to impact
    if (ap.meleeWindupTimer > 0) {
      if (e.empStunTimer > 0 || ap.overheated) {
        ap.meleeWindupTimer = 0;
      } else {
        ap.meleeWindupTimer = Math.max(0, ap.meleeWindupTimer - dt);
        ap.meleeWindupFxTimer -= dt;
        if (ap.meleeWindupFxTimer <= 0) {
          ap.meleeWindupFxTimer = 0.12;
          const wSpec = ap.meleeWindupIsBarePunch
            ? BARE_HAND_PUNCH_SPEC
            : ap.meleeWindupIsLeft
            ? st.weaponLSpec
            : st.weaponRSpec;
          this.spawnSparks(e.x, e.y + 4.1, e.z, wSpec.projectileColor, 6);
        }
        if (ap.meleeWindupTimer <= 0) {
          this.executeArenaMeleeImpact(e, ap, tx, ty, tz, d, this.activeUnit);
        }
      }
    }

    const inMeleeWindup = ap.meleeWindupTimer > 0;
    const inMeleeRecovery = ap.meleeRecoveryTimer > 0;
    const inMeleeLock = inMeleeWindup || inMeleeRecovery;

    const headPen = getArenaHeadPenalties(ap.armor.head);
    const targetSmokeBlocked =
      playerInSmoke || this.segmentHitsSmoke(e.x, e.y + 3.2, e.z, tx, ty + 2.8, tz);
    const smokeBlocksLOS = targetSmokeBlocked && d >= 14.0;
    const effDetectRange = (135 + st.radarBonus) * headPen.rangeMult * (targetSmokeBlocked ? 0.30 : 1.0);
    const losCheckH = Math.max(2.6, (e.y + ty) * 0.5 + 3.0);
    const hasLOS =
      !smokeBlocksLOS &&
      d < effDetectRange &&
      !segmentHitsCollider(e.x, e.z, tx, tz, this.world.colliders, losCheckH);

    // Facing / yaw tracking toward player (locked toward committed swing direction during windup)
    const aimYaw = inMeleeWindup ? Math.atan2(-ap.meleeWindupDirX, -ap.meleeWindupDirZ) : Math.atan2(-dx, -dz);
    let yawDiff = aimYaw - e.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const turnRate = inMeleeLock ? 4.5 : st.locomotion === 'tank' ? 7.5 : 14.5;
    e.yaw += yawDiff * Math.min(1, dt * turnRate);
    const aimPitch = Math.atan2(ty + 2.2 - (e.y + 3.8), Math.max(1.5, d));

    // Overheat state machine (exact player parity)
    if (ap.heat >= st.overheatLimit) {
      if (!ap.overheated) {
        ap.overheated = true;
        ap.overheatCount += 1;
        e.dashing = false;
        e.flying = false;
      }
    } else if (ap.overheated && ap.heat < st.overheatLimit * 0.65) {
      ap.overheated = false;
    }

    // Heat discipline (especially Aerial Ace landing around ~70% heat!)
    const effectiveCoolThresh =
      persona.heatCoolThreshold + (1 - skill.heatDiscipline) * (st.overheatLimit - persona.heatCoolThreshold);
    if (ap.heat >= effectiveCoolThresh) {
      ap.coolingLanding = true;
    } else if (ap.heat <= persona.heatResumeThreshold) {
      ap.coolingLanding = false;
    }

    // --- BACKPACK TACTICAL DEPLOYMENT (Smoke / Drone / Overboost / Missile) ---
    if (ap.packCharges > 0 && ap.packCooldown <= 0 && e.empStunTimer <= 0 && !inMeleeLock) {
      const bp = st.backpackSpec;
      const shouldDeployPack =
        (bp.kind === 'smoke' &&
          (e.recentDamage > 14 || ap.coolingLanding || ap.armor.torso < 72 || (ap.handR.reloading && ap.handL.reloading)) &&
          Math.random() < dt * (1.8 * persona.packBias * skill.packTacticalRate)) ||
        (bp.kind === 'drone' &&
          !this.enemyDrones.some((dr) => dr.ownerId === e.id) &&
          (d < 68 || ap.armor.torso < 85) &&
          Math.random() < dt * (2.2 * persona.packBias * skill.packTacticalRate)) ||
        (bp.kind === 'overboost' &&
          ap.heat >= 62 &&
          Math.random() < dt * (2.6 * persona.packBias * skill.packTacticalRate)) ||
        (bp.kind === 'missile' &&
          hasLOS &&
          d > 18 &&
          d < 86 &&
          Math.random() < dt * (1.4 * persona.packBias * skill.packTacticalRate));

      if (shouldDeployPack) {
        ap.packCharges -= 1;
        ap.packCooldown = bp.cooldown * st.ordnanceCooldownMult;
        triggerWalkerBackpackAction(e.rig, 1.2);
        if (bp.kind === 'smoke') {
          this.spawnSmokeCloud(e.x, e.y, e.z, bp.smokeRadius ?? 19.0, bp.smokeDuration ?? 8.5);
        } else if (bp.kind === 'drone') {
          this.spawnEnemyDrone(
            e,
            bp.droneDuration ?? 15,
            bp.droneFireInterval ?? 0.48,
            bp.droneDamage ?? 20,
            bp.droneHealPerSec ?? 0
          );
        } else if (bp.kind === 'overboost') {
          ap.heat = Math.max(0, ap.heat - (bp.overboostCool ?? 45));
          ap.overheated = false;
          ap.coolingLanding = false;
          this.spawnThrusterBurstRing(e.x, e.y + 3.0, e.z, 0x67f0ff, 1.5);
        } else if (bp.kind === 'missile') {
          const salvo = bp.salvoCount ?? 4;
          for (let m = 0; m < salvo; m++) {
            const fan = (m - (salvo - 1) * 0.5) * 0.25;
            const dir = new THREE.Vector3(
              tx - e.x + perpX * fan * d * 0.35,
              Math.max(5.0, 9.0 + d * 0.12),
              tz - e.z + perpZ * fan * d * 0.35
            ).normalize();
            this.spawnProjectile({
              x: e.x,
              y: e.y + 4.4,
              z: e.z,
              dir,
              speed: 62,
              fromEnemy: true,
              damage: Math.round((bp.damage ?? 26) * st.damageMult),
              damageType: 'explosive',
              visualKind: 'missile',
              gravity: 6.5,
              drag: 0,
              accel: 36,
              splashRadius: bp.splashRadius ?? 3.6,
              homing: true,
              pierceFrontArmor: false,
              life: 2.8,
              color: 0xff8c3a,
              scale: 1.15,
              attacker: e.pilotCallsign || e.role,
              weapon: st.pack.name,
            });
          }
        }
      }
    }

    // --- REACTIVE SHOT-DASH EVASION (Moderated for melee/infighter readability) ---
    const shotDashing = ap.shotDashTimer > 0 && !inMeleeLock;
    if (ap.shotDashTimer > 0) {
      ap.shotDashTimer = inMeleeLock ? 0 : Math.max(0, ap.shotDashTimer - dt);
    }

    const triggerArenaShotDash = (dirX: number, dirZ: number) => {
      if (inMeleeLock || ap.shotDashCooldown > 0 || ap.shotDashTimer > 0 || ap.overheated || ap.heat >= st.overheatLimit) {
        return false;
      }
      const len = Math.hypot(dirX, dirZ) || 1;
      const dxN = dirX / len;
      const dzN = dirZ / len;
      const burstMult = isMeleeOrInfighter ? TMelee.meleeShotDashBurstMult : TMelee.otherShotDashBurstMult;
      const burstSpeed = 21.5 * st.speedMult * st.dashMult * burstMult * (e.grounded ? 1.0 : 1.05);
      ap.shotDashTimer = this.shotDashDuration;
      ap.shotDashCooldown = isMeleeOrInfighter ? TMelee.meleeShotDashCooldown : TMelee.otherShotDashCooldown;
      ap.shotDashDirX = dxN;
      ap.shotDashDirZ = dzN;
      ap.shotDashSpeed = burstSpeed;
      e.vx = dxN * burstSpeed * 1.08;
      e.vz = dzN * burstSpeed * 1.08;
      ap.heat = Math.min(98, ap.heat + 8.5 * st.dashHeatMult);
      this.spawnThrusterBurstRing(e.x - dxN * 1.6, e.y + 3.0, e.z - dzN * 1.6, e.exhaustColor, 1.45);
      this.audio.playEnemyThrusterBurst(d, 'dash', false, true);
      return true;
    };

    if (!shotDashing && !inMeleeLock && ap.shotDashCooldown <= 0 && !ap.overheated && e.evadeReactTimer <= 0 && st.locomotion !== 'tank') {
      let threatX = 0;
      let threatZ = 0;
      let threatDetected = false;
      for (const p of this.projectiles) {
        if (p.fromEnemy) continue;
        const pdx = e.x - p.x;
        const pdz = e.z - p.z;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist < 34 && Math.abs(e.y + 2.6 - p.y) < 7.0 && pdx * p.vx + pdz * p.vz > 0) {
          const pSpd = Math.hypot(p.vx, p.vz) || 1;
          threatX = -(p.vz / pSpd) * ap.zigZagSign;
          threatZ = (p.vx / pSpd) * ap.zigZagSign;
          threatDetected = true;
          break;
        }
      }
      if (!threatDetected && hasLOS) {
        const toMeX = e.x - tx;
        const toMeZ = e.z - tz;
        const toMeLen = Math.hypot(toMeX, toMeZ) || 1;
        const aimDot = (toMeX / toMeLen) * playerAimX + (toMeZ / toMeLen) * playerAimZ;
        if (playerDashing && d < 24 && toMeX * playerVx + toMeZ * playerVz > 110) {
          threatX = -nx * 0.65 + perpX * 0.85;
          threatZ = -nz * 0.65 + perpZ * 0.85;
          threatDetected = true;
        } else if (aimDot > 0.96 && d < 76 && Math.random() < dt * (isMeleeOrInfighter ? 1.2 : 2.2)) {
          threatX = perpX;
          threatZ = perpZ;
          threatDetected = true;
        }
      }
      if (threatDetected) {
        const maxEvade = isMeleeOrInfighter ? 0.52 : 0.85;
        const evadeChance = Math.min(maxEvade, skill.shotDashEvasionRate * persona.shotDashBias);
        if (Math.random() < evadeChance) {
          ap.zigZagSign *= -1;
          triggerArenaShotDash(threatX, threatZ);
        }
        e.evadeReactTimer = skill.reactionDelay + (isMeleeOrInfighter ? 0.45 : 0.2);
      }
    }

    // --- PERSONA-SPECIFIC TACTICAL DECISION (Cover / Kiting / Zig-Zag / Flight) ---
    const bothReloading = ap.handR.reloading && ap.handL.reloading;
    const anyReloading = ap.handR.reloading || ap.handL.reloading;
    const wantsCover =
      (ap.overheated ||
        (ap.coolingLanding && persona.coverBias >= 0.9) ||
        (persona.id === 'heavy_suppressor' && anyReloading) ||
        (persona.id === 'cunning_tactical' && (bothReloading || e.recentDamage > 16)) ||
        (bothReloading && persona.coverBias >= 0.7)) &&
      Math.random() < skill.coverDiscipline * persona.coverBias;

    if (wantsCover && ap.coverHoldTimer <= 0) {
      const cov = this.findArenaCoverPoint(e.x, e.z, tx, tz);
      if (cov) {
        ap.coverTargetX = cov.x;
        ap.coverTargetZ = cov.z;
        ap.coverHoldTimer = 2.0 + Math.random() * 1.2;
      }
    }
    if (ap.coverHoldTimer <= 0 || (!ap.overheated && !anyReloading && !ap.coolingLanding && e.recentDamage < 8)) {
      ap.coverTargetX = null;
      ap.coverTargetZ = null;
    }

    if (ap.zigZagTimer <= 0) {
      ap.zigZagSign *= -1;
      ap.zigZagTimer = persona.id === 'infighter' ? 1.25 + Math.random() * 0.85 : 1.5 + Math.random() * 1.2;
    }

    let moveDirX = 0;
    let moveDirZ = 0;
    let wantThrusterDash = false;

    const hasUsableRangedR = !st.weaponRSpec.isMelee && !ap.handR.thrown && (ap.handR.ammo > 0 || ap.handR.reserveAmmo > 0);
    const hasUsableRangedL = !st.weaponLSpec.isMelee && !ap.handL.thrown && (ap.handL.ammo > 0 || ap.handL.reserveAmmo > 0);
    const hasPendingThrowR = !st.weaponRSpec.isMelee && !ap.handR.thrown && ap.handR.ammo <= 0 && ap.handR.reserveAmmo <= 0;
    const hasPendingThrowL = !st.weaponLSpec.isMelee && !ap.handL.thrown && ap.handL.ammo <= 0 && ap.handL.reserveAmmo <= 0;
    const outOfRangedAmmo = !hasUsableRangedR && !hasUsableRangedL;

    if (outOfRangedAmmo) {
      // No ranged ammo left in either hand: close distance at a readable pace to throw or punch
      const targetCloseRange = hasPendingThrowR || hasPendingThrowL ? 32 : 8.5;
      if (d > targetCloseRange) {
        moveDirX = nx * 0.82 + perpX * 0.57;
        moveDirZ = nz * 0.82 + perpZ * 0.57;
        wantThrusterDash = !inMeleeLock && d > Math.max(28, targetCloseRange + 14) && !ap.coolingLanding && !ap.overheated && st.locomotion !== 'tank';
        if (
          !inMeleeLock &&
          d > 18 &&
          d < 36 &&
          hasLOS &&
          !shotDashing &&
          ap.shotDashCooldown <= 0 &&
          !ap.coolingLanding &&
          st.locomotion !== 'tank' &&
          Math.random() < dt * (0.85 * skill.shotDashEvasionRate + 0.15)
        ) {
          triggerArenaShotDash(nx * 0.72 + perpX * 0.68, nz * 0.72 + perpZ * 0.68);
        }
      } else {
        // Circle at melee distance without glue-sticking on top of the player
        moveDirX = nx * 0.22 + perpX * 0.96;
        moveDirZ = nz * 0.22 + perpZ * 0.96;
      }
    } else if (ap.coverTargetX !== null && ap.coverTargetZ !== null) {
      const cdx = ap.coverTargetX - e.x;
      const cdz = ap.coverTargetZ - e.z;
      const cd = Math.hypot(cdx, cdz);
      if (cd > 2.5) {
        moveDirX = cdx / cd;
        moveDirZ = cdz / cd;
        wantThrusterDash = !inMeleeLock && cd > 12 && !ap.coolingLanding && !ap.overheated;
      }
    } else if (persona.id === 'infighter') {
      // Measured zig-zag close-in so player can spot approach, kite, or evade with shot-dash
      if (d > persona.idealRange) {
        moveDirX = nx * 0.74 + perpX * 0.67;
        moveDirZ = nz * 0.74 + perpZ * 0.67;
        wantThrusterDash = !inMeleeLock && d > 30 && !ap.coolingLanding && !ap.overheated;
        if (
          !inMeleeLock &&
          d > 20 &&
          d < 36 &&
          hasLOS &&
          !shotDashing &&
          ap.shotDashCooldown <= 0 &&
          !ap.coolingLanding &&
          Math.random() < dt * (0.75 * skill.shotDashEvasionRate + 0.12)
        ) {
          triggerArenaShotDash(nx * 0.62 + perpX * 0.78, nz * 0.62 + perpZ * 0.78);
        }
      } else {
        moveDirX = perpX * 0.95 + nx * 0.15;
        moveDirZ = perpZ * 0.95 + nz * 0.15;
      }
    } else if (persona.id === 'outrange_sniper') {
      // Maintain optimal long range; kite with back-boost when approached!
      if (d < persona.kiteDist) {
        moveDirX = -nx * 0.82 + perpX * 0.56;
        moveDirZ = -nz * 0.82 + perpZ * 0.56;
        wantThrusterDash = !ap.coolingLanding && !ap.overheated;
        if (d < 24 && !shotDashing && ap.shotDashCooldown <= 0 && !ap.coolingLanding && Math.random() < dt * (2.6 * skill.shotDashEvasionRate + 0.4)) {
          triggerArenaShotDash(-nx * 0.85 + perpX * 0.5, -nz * 0.85 + perpZ * 0.5);
        }
      } else if (d > persona.maxRange) {
        moveDirX = nx * 0.7 + perpX * 0.5;
        moveDirZ = nz * 0.7 + perpZ * 0.5;
      } else {
        moveDirX = perpX * 0.75;
        moveDirZ = perpZ * 0.75;
      }
    } else if (persona.id === 'aerial_ace') {
      // Aerial Ace holds high ground / hover angles, strafes laterally around mid-range
      const radial = d > persona.maxRange ? 0.55 : d < persona.minRange ? -0.45 : 0.1;
      moveDirX = nx * radial + perpX * 0.92;
      moveDirZ = nz * radial + perpZ * 0.92;
      wantThrusterDash = !inMeleeLock && !e.grounded && !ap.coolingLanding && !ap.overheated && d > 28;
    } else if (persona.id === 'heavy_suppressor') {
      // Heavy Suppressor holds steady firing lane with frontal armor facing player
      const radial = d > persona.maxRange ? 0.65 : d < persona.minRange ? -0.45 : 0.0;
      moveDirX = nx * radial + perpX * 0.56;
      moveDirZ = nz * radial + perpZ * 0.56;
      wantThrusterDash = !inMeleeLock && d > 62 && !ap.coolingLanding && !ap.overheated && st.locomotion !== 'tank';
    } else {
      // Cunning Tactical: flanks from cover at mid-range
      const radial = d > persona.maxRange ? 0.58 : d < persona.minRange ? -0.42 : 0.14;
      moveDirX = nx * radial + perpX * 0.90;
      moveDirZ = nz * radial + perpZ * 0.90;
      wantThrusterDash = !inMeleeLock && !hasLOS && d > 24 && !ap.coolingLanding && !ap.overheated;
    }

    const mLen = Math.hypot(moveDirX, moveDirZ);
    if (mLen > 0.01) {
      moveDirX /= mLen;
      moveDirZ /= mLen;
    }

    // --- JUMP & HOVER FLIGHT MANAGEMENT (Heat-aware! Aerial Ace lands ~70% heat) ---
    const canFly =
      !inMeleeLock &&
      st.locomotion !== 'tank' &&
      !ap.overheated &&
      !ap.coolingLanding &&
      ap.heat < effectiveCoolThresh;
    if (canFly && !e.flying && e.flightCooldown <= 0) {
      const flightRate =
        persona.id === 'aerial_ace'
          ? 2.1
          : persona.id === 'outrange_sniper' && d < 32
          ? 1.5
          : !hasLOS && d > 18
          ? 0.9
          : 0.45 * persona.flightBias;
      if (Math.random() < dt * flightRate) {
        e.flying = true;
        if (e.grounded) {
          e.vy = st.jumpPower;
          e.grounded = false;
        }
        e.flightTargetAlt =
          persona.id === 'aerial_ace' ? Math.min(e.maxAlt, 12 + Math.random() * 9) : Math.min(e.maxAlt, 8 + Math.random() * 6);
        e.flightTimer = persona.id === 'aerial_ace' ? 2.2 + Math.random() * 1.2 : 1.4 + Math.random() * 1.0;
        e.flightCooldown = (persona.id === 'aerial_ace' ? 2.2 : 3.6) * e.flightCdMult;
        this.audio.playEnemyThrusterBurst(d, 'flight', false, true);
      }
    }
    if (e.flying && (inMeleeLock || ap.coolingLanding || ap.overheated || ap.heat >= effectiveCoolThresh)) {
      e.flying = false; // Planned landing to cool or commit to melee stance!
    }

    // --- MOVEMENT PHYSICS (Moderated for melee/infighter approach & windup/recovery) ---
    e.dashing = !inMeleeLock && wantThrusterDash && !shotDashing && !ap.overheated && !ap.coolingLanding && mLen > 0.01;
    const isBoosting = e.dashing || shotDashing;
    const legMult = getArenaLegSpeedMult(ap.armor.legs, isBoosting);
    const groundRunBonus = isMeleeOrInfighter ? 0.18 : 0.46;
    const normalDashMult = !isBoosting && e.grounded ? 1.0 + groundRunBonus * Math.min(1, ap.armor.legs / 60) : 1.0;
    const dashMult = e.dashing ? (isMeleeOrInfighter ? Math.min(st.dashMult, 1.38) : st.dashMult) : normalDashMult;
    const airMult = e.grounded ? 1.0 : 1.18;
    const empMult = e.empSlowTimer > 0 ? 0.45 : 1.0;
    const meleePaceMult = inMeleeWindup
      ? TMelee.windupSpeedMult
      : inMeleeRecovery
      ? TMelee.recoverySpeedMult
      : isMeleeOrInfighter && d < 36
      ? TMelee.meleeApproachSpeedMult
      : 1.0;
    const targetSpeed = 21.5 * st.speedMult * legMult * dashMult * airMult * empMult * meleePaceMult;

    if (shotDashing) {
      const progress = 1 - ap.shotDashTimer / Math.max(0.01, this.shotDashDuration);
      const burstSpd = ap.shotDashSpeed * (1.15 - 0.55 * progress);
      const burstAlpha = 1 - Math.exp(-36.0 * dt);
      e.vx += (ap.shotDashDirX * burstSpd - e.vx) * burstAlpha;
      e.vz += (ap.shotDashDirZ * burstSpd - e.vz) * burstAlpha;
    } else {
      const desiredVx = moveDirX * targetSpeed;
      const desiredVz = moveDirZ * targetSpeed;
      const accel = (e.grounded ? 22.0 : 14.0) * st.accelMult * (e.dashing ? 1.65 : 1.15);
      const velAlpha = 1 - Math.exp(-accel * dt);
      e.vx += (desiredVx - e.vx) * velAlpha;
      e.vz += (desiredVz - e.vz) * velAlpha;
    }

    const next = this.resolveHorizontalAtHeight(e.x + e.vx * dt, e.z + e.vz * dt, e.y, radius);
    e.x = next.x;
    e.z = next.z;

    // Thruster dash heat (exact player rate: 5.5 * dashHeatMult * dt)
    if (e.dashing && !shotDashing) {
      ap.heat = Math.min(98, ap.heat + 5.5 * st.dashHeatMult * dt);
    }

    // Vertical hover / flight thrust & gravity (exact player rate: 11.5 * dashHeatMult * dt)
    if (e.flying && st.locomotion !== 'tank') {
      e.flightTimer -= dt;
      ap.heat = Math.min(100, ap.heat + 11.5 * st.dashHeatMult * dt);
      const lift = e.y < e.flightTargetAlt ? st.flightThrust * 1.08 : 26.2;
      const fallArrest = e.vy < 0 ? 1.55 : 1.0;
      e.vy = Math.min(18.5, e.vy + (lift - 26.0) * fallArrest * dt);
      if (e.flightTimer <= 0 || ap.heat >= st.overheatLimit) {
        e.flying = false;
      }
    } else {
      e.vy -= 26.0 * dt;
    }

    const floorY = this.getFloorHeightAt(e.x, e.z, e.y, radius);
    e.y += e.vy * dt;
    if (e.y <= floorY) {
      if (!e.grounded && e.vy < -5.0) {
        triggerWalkerLanding(e.rig, -e.vy);
        this.audio.playLandingThud(d, st.weight >= 120);
      }
      e.y = floorY;
      e.vy = 0;
      e.grounded = true;
      e.flying = false;
    } else {
      e.grounded = false;
    }

    // Cooling when not boosting/flying (exact player formula!)
    if (!e.flying && !e.dashing && !shotDashing) {
      const highHeatBoost = ap.heat >= 70 ? st.overheatRecoveryMult : 1.0;
      ap.heat = Math.max(0, ap.heat - dt * 14 * st.coolingMult * highHeatBoost);
    }

    // --- WEAPON FIRING (Dual-Hand + Shoulder, Part-Parity Specs!) ---
    if (hasLOS && e.empStunTimer <= 0 && !ap.overheated && !inMeleeLock) {
      // Respect heat discipline: hold non-essential fire if cooling unless target is very close
      const heatOkToFire = !ap.coolingLanding || d < 22 || ap.heat < st.overheatLimit - 12;
      if (heatOkToFire) {
        this.fireArenaHandWeapon(e, ap, false, tx, ty, tz, playerVx, playerVy, playerVz, d, this.activeUnit, targetSmokeBlocked);
        this.fireArenaHandWeapon(e, ap, true, tx, ty, tz, playerVx, playerVy, playerVz, d, this.activeUnit, targetSmokeBlocked);
      }

      // Shoulder weapon firing
      if (ap.shoulderCharges > 0 && ap.shoulderCooldown <= 0 && ap.heat + st.shoulderSpec.heat < st.overheatLimit) {
        const shd = st.shoulderSpec;
        if (shd.kind !== 'flare' && d > 10 && d < 105) {
          ap.shoulderCharges -= 1;
          ap.shoulderCooldown = shd.cooldown * st.ordnanceCooldownMult;
          ap.heat = Math.min(100, ap.heat + shd.heat);
          triggerWalkerShoulderFire(e.rig, 1.3);
          const shdDmg = Math.round(shd.damage * st.damageMult * st.rangedDamageMult);
          const effLead = skill.leadAccuracy * headPen.leadMult * (targetSmokeBlocked ? 0.2 : 1.0);
          const travelT = Math.min(1.4, d / Math.max(24, shd.projectileSpeed)) * effLead;
          const aimX = tx + playerVx * travelT;
          const aimY = ty + 2.6 + playerVy * travelT * 0.4;
          const aimZ = tz + playerVz * travelT;
          for (let s = 0; s < shd.salvoCount; s++) {
            const fan = (s - (shd.salvoCount - 1) * 0.5) * (shd.homing ? 0.22 : 0.04);
            const dir = new THREE.Vector3(
              aimX - e.x + perpX * fan * d * 0.35,
              shd.homing ? Math.max(4.5, 9.0 + d * 0.12) : aimY - (e.y + 4.8),
              aimZ - e.z + perpZ * fan * d * 0.35
            ).normalize();
            this.spawnProjectile({
              x: e.x,
              y: e.y + 4.8,
              z: e.z,
              dir,
              speed: shd.projectileSpeed,
              fromEnemy: true,
              damage: shdDmg,
              damageType: shd.damageType,
              visualKind: shd.visualKind,
              gravity: shd.gravity,
              drag: 0,
              accel: shd.accel,
              splashRadius: shd.splashRadius,
              homing: shd.homing,
              pierceFrontArmor: shd.kind === 'rail' || shd.splashRadius > 0,
              life: 2.6,
              color: shd.projectileColor,
              scale: shd.projectileScale,
              attacker: e.pilotCallsign || e.role,
              weapon: st.shoulder.name,
            });
          }
        }
      }
    }

    // Exhaust particles during dash/flight
    if (e.dashing || e.flying || shotDashing) {
      e.fxTimer -= dt;
      if (e.fxTimer <= 0) {
        e.fxTimer = 0.04;
        this.spawnSparks(e.x, e.y + (e.flying ? 1.3 : 3.0), e.z, e.exhaustColor, 3);
      }
    }

    // Animate rig using exact locomotion type from equipped legs
    const speed = Math.hypot(e.vx, e.vz);
    const desiredMoveYaw = speed > 0.7 ? Math.atan2(-e.vx, -e.vz) : st.locomotion === 'tank' ? e.moveYaw : e.yaw;
    let mDiff = desiredMoveYaw - e.moveYaw;
    while (mDiff > Math.PI) mDiff -= Math.PI * 2;
    while (mDiff < -Math.PI) mDiff += Math.PI * 2;
    e.moveYaw += mDiff * (1 - Math.exp(-(st.locomotion === 'tank' ? 4.5 : 14.0) * dt));
    e.rig.root.position.set(e.x, e.y, e.z);
    e.rig.root.rotation.y = e.moveYaw;

    const bodyFwdX = -Math.sin(e.moveYaw);
    const bodyFwdZ = -Math.cos(e.moveYaw);
    const bodyRightX = Math.cos(e.moveYaw);
    const bodyRightZ = -Math.sin(e.moveYaw);
    animateWalkerRig(
      e.rig,
      dt,
      e.grounded && !isBoosting ? speed : 0.25,
      e.yaw - e.moveYaw,
      ap.armor.legs < 45,
      undefined,
      st.locomotion,
      e.dashing || e.flying || shotDashing || (st.locomotion === 'hover' && speed > 10.0),
      {
        grounded: e.grounded,
        dashing: isBoosting,
        flying: e.flying,
        vy: e.vy,
        forwardVel: e.vx * bodyFwdX + e.vz * bodyFwdZ,
        strafeVel: e.vx * bodyRightX + e.vz * bodyRightZ,
        aimPitch,
        yaw: e.moveYaw,
        weightFactor: Math.max(0.75, Math.min(1.35, st.weight / 110)),
      }
    );
  }

  private updateEnemies(dt: number): void {
    const pPos = this.getPlayerPos();
    const playerInSmoke = this.isPosInSmoke(pPos.x, pPos.y, pPos.z);
    const playerStealthMult = this.activeUnit === 'pilot' ? 0.56 : 1.0;

    // Player velocity & aim direction for predictive lead-targeting and aim-line evasion
    const activeWalker =
      this.activeUnit === 'lead' ? this.lead : this.activeUnit === 'wingman' ? this.wingman : null;
    const playerVx = activeWalker ? activeWalker.vx : 0;
    const playerVy = activeWalker ? activeWalker.vy : 0;
    const playerVz = activeWalker ? activeWalker.vz : 0;
    const playerAimX = -Math.sin(this.camYaw);
    const playerAimZ = -Math.cos(this.camYaw);
    const playerDashing = Boolean(activeWalker && activeWalker.dashing);

    // Find any alive heavy walker for formation support
    const aliveHeavy = this.enemies.find((e) => e.alive && e.role === 'heavy') ?? null;

    for (const e of this.enemies) {
      if (!e.alive) continue;

      if (e.arenaParity) {
        this.updateArenaOpponent(
          e,
          e.arenaParity,
          dt,
          pPos,
          playerVx,
          playerVy,
          playerVz,
          playerAimX,
          playerAimZ,
          playerDashing,
          playerInSmoke
        );
        continue;
      }

      const mob = ENEMY_MOBILITY[e.role];
      const radius = e.role === 'tank' ? 2.65 : e.role === 'heavy' ? 2.45 : e.role === 'bruiser' ? 2.15 : 1.95;

      e.hpBarMesh.lookAt(this.camera.position);
      e.dashCooldown = Math.max(0, e.dashCooldown - dt);
      e.flightCooldown = Math.max(0, e.flightCooldown - dt);
      e.comboCooldown = Math.max(0, e.comboCooldown - dt);
      e.meleeCooldown = Math.max(0, e.meleeCooldown - dt);
      e.evadeReactTimer = Math.max(0, e.evadeReactTimer - dt);
      e.recentDamage = Math.max(0, e.recentDamage - dt * (e.isAce ? 16 : 12));
      e.empStunTimer = Math.max(0, e.empStunTimer - dt);
      e.empSlowTimer = Math.max(0, e.empSlowTimer - dt);
      if (e.empStunTimer > 0 && Math.random() < dt * 7) {
        this.spawnSparks(e.x, e.y + 3.8, e.z, 0x72f2ff, 2);
      }

      // Update floating loot-haul emblem above rival walker
      const hasLoot = e.carriedLootValue > 0 || e.carriedIntel > 0;
      e.lootIndicatorMesh.visible = hasLoot;
      if (hasLoot) {
        const isEscaping = e.aiState === 'extracting';
        e.lootIndicatorMesh.rotation.y += dt * (isEscaping ? 6.5 : 2.6);
        const s = isEscaping ? 1.15 + Math.sin(this.elapsedSec * 9.0 + e.id) * 0.25 : 0.9;
        e.lootIndicatorMesh.scale.setScalar(s);
        (e.lootIndicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(
          isEscaping ? 0xff66cc : 0xffd24c
        );
      }

      let tx = pPos.x;
      let ty = pPos.y;
      let tz = pPos.z;
      let tvx = playerVx;
      let tvy = playerVy;
      let tvz = playerVz;
      let targetKind: 'lead' | 'wingman' | 'pilot' | 'defense' = this.activeUnit;
      let targetingDefense = false;
      const SMOKE_CLOSE_DETECT_DIST = 14.0;
      const distToPlayer = Math.hypot(pPos.x - e.x, pPos.z - e.z);
      const playerSmokeBlocked =
        playerInSmoke || this.segmentHitsSmoke(e.x, e.y + 3.2, e.z, pPos.x, pPos.y + 2.8, pPos.z);
      const playerEffRange = e.detectRange * playerStealthMult * (playerSmokeBlocked ? 0.30 : 1.0);
      const playerLosH = Math.max(2.6, (e.y + pPos.y) * 0.5 + 3.0);
      const playerHasLOS =
        (!playerSmokeBlocked || distToPlayer < SMOKE_CLOSE_DETECT_DIST) &&
        distToPlayer < playerEffRange &&
        !segmentHitsCollider(e.x, e.z, pPos.x, pPos.z, this.world.colliders, playerLosH);

      const aiWing = this.getAiWingman();
      if (aiWing && aiWing.alive) {
        const dWing = Math.hypot(aiWing.x - e.x, aiWing.z - e.z);
        const wingLosH = Math.max(2.6, (e.y + aiWing.y) * 0.5 + 3.0);
        const wingSmokeBlocked =
          this.isPosInSmoke(aiWing.x, aiWing.y, aiWing.z) ||
          this.segmentHitsSmoke(e.x, e.y + 3.2, e.z, aiWing.x, aiWing.y + 2.8, aiWing.z);
        const wingHasLOS =
          (!wingSmokeBlocked || dWing < SMOKE_CLOSE_DETECT_DIST) &&
          dWing < e.detectRange * 1.05 &&
          !segmentHitsCollider(e.x, e.z, aiWing.x, aiWing.z, this.world.colliders, wingLosH);
        const isDecoyAggro = this.wingmanOrder === 'decoy' && dWing < 72 && (wingHasLOS || dWing < 42);
        const wingCloserThreat =
          (wingHasLOS && (!playerHasLOS || dWing < distToPlayer * 0.96)) ||
          (dWing < 26 && dWing < distToPlayer);
        if (isDecoyAggro || wingCloserThreat) {
          tx = aiWing.x;
          ty = aiWing.y;
          tz = aiWing.z;
          tvx = aiWing.vx;
          tvy = aiWing.vy;
          tvz = aiWing.vz;
          targetKind = aiWing.id;
        }
      }

      const activeMode = this.getActiveBattleMode();
      const isFrontline = activeMode === 'frontline' || activeMode === 'survival' || activeMode === 'warlord';

      // In Frontline large-scale battles, enemies aggressively engage ANY opposing Allied Company Walker, Tank, Wingman, or Player across the entire battlefield!
      if (this.allyUnits.length > 0) {
        let bestAlly: AllySquadUnit | null = null;
        const playerScoreBase = distToPlayer + (playerSmokeBlocked ? 48 : 0);
        let bestAllyScore = isFrontline ? playerScoreBase : Math.min(playerScoreBase * 0.94, 118);
        for (const a of this.allyUnits) {
          if (!a.alive || a.evacuated) continue;
          const dA = Math.hypot(a.x - e.x, a.z - e.z);
          if (isFrontline) {
            const aLosH = Math.max(2.6, (e.y + a.y) * 0.5 + 3.0);
            const aSmokeBlocked =
              this.isPosInSmoke(a.x, a.y, a.z) ||
              this.segmentHitsSmoke(e.x, e.y + 3.2, e.z, a.x, a.y + 2.8, a.z);
            const aHasLos =
              (!aSmokeBlocked || dA < SMOKE_CLOSE_DETECT_DIST) &&
              dA < 165 &&
              !segmentHitsCollider(e.x, e.z, a.x, a.z, this.world.colliders, aLosH);
            const score = dA - (aHasLos ? 24 : 0) + (aSmokeBlocked ? 36 : 0);
            if (score < bestAllyScore) {
              bestAllyScore = score;
              bestAlly = a;
            }
          } else if (dA < bestAllyScore) {
            bestAllyScore = dA;
            bestAlly = a;
          }
        }
        if (bestAlly) {
          tx = bestAlly.x;
          ty = bestAlly.y;
          tz = bestAlly.z;
          tvx = bestAlly.vx;
          tvy = bestAlly.vy;
          tvz = bestAlly.vz;
          e.alerted = true;
          e.lastKnownX = bestAlly.x;
          e.lastKnownZ = bestAlly.z;
          e.hasLastKnown = true;
          e.investigateTimer = 10.0;
        }
      }

      // In Defense missions, enemies march on and attack the Allied Transport unless engaged closely by player
      if (this.defenseTarget && this.defenseTarget.alive) {
        const def = this.defenseTarget;
        const dDef = Math.hypot(def.x - e.x, def.z - e.z);
        if (e.recentDamage < 8 && distToPlayer > 36 && dDef < distToPlayer + 45) {
          tx = def.x;
          ty = def.y + 1.8;
          tz = def.z;
          tvx = 0;
          tvy = 0;
          tvz = 0;
          targetKind = 'defense';
          targetingDefense = true;
          e.alerted = true;
          e.lastKnownX = def.x;
          e.lastKnownZ = def.z;
          e.hasLastKnown = true;
          e.investigateTimer = 10.0;
        }
      }

      const distToTarget = Math.hypot(tx - e.x, tz - e.z);
      const targetSmokeBlocked =
        this.isPosInSmoke(tx, ty, tz) ||
        this.segmentHitsSmoke(e.x, e.y + 3.2, e.z, tx, ty + 2.8, tz);
      const smokeBlocksLOS = targetSmokeBlocked && distToTarget >= SMOKE_CLOSE_DETECT_DIST;
      const isAlwaysAlerted = isFrontline || activeMode === 'arena' || activeMode === 'esports' || activeMode === 'esports_world';
      const effectiveRange = targetingDefense
        ? 155
        : isAlwaysAlerted
        ? Math.max(155, e.detectRange * 1.25) * (targetSmokeBlocked ? 0.30 : 1.0)
        : e.detectRange * playerStealthMult * (targetSmokeBlocked ? 0.30 : 1.0);
      const losCheckHeight = Math.max(2.6, (e.y + ty) * 0.5 + 3.0);
      const hasLOS =
        !smokeBlocksLOS &&
        distToTarget < effectiveRange &&
        !segmentHitsCollider(e.x, e.z, tx, tz, this.world.colliders, losCheckHeight);

      if (smokeBlocksLOS) {
        e.meleeCharging = false;
      }

      const prevAiState = e.aiState;
      const wasAlerted = e.alerted;

      if (isAlwaysAlerted) {
        // Frontline, Survival & Arena Modes: stay battle-alerted, while respecting smoke concealment (no X-ray tracking through smoke)
        e.alerted = true;
        if (hasLOS && !targetSmokeBlocked) {
          e.lastKnownX = tx;
          e.lastKnownZ = tz;
          e.hasLastKnown = true;
          e.investigateTimer = 12.0;
        } else if (!e.hasLastKnown) {
          e.lastKnownX = tx;
          e.lastKnownZ = tz;
          e.hasLastKnown = true;
          e.investigateTimer = 8.0;
        } else {
          e.investigateTimer = Math.max(1.5, e.investigateTimer - dt);
        }
      } else if (hasLOS) {
        if (!e.alerted) {
          this.raiseAlert(5);
        }
        e.alerted = true;
        e.lastKnownX = tx;
        e.lastKnownZ = tz;
        e.hasLastKnown = true;
        e.investigateTimer = e.isAce ? 14.0 : 9.0;
      } else if (e.alerted) {
        e.investigateTimer = Math.max(0, e.investigateTimer - dt);
        if (e.investigateTimer <= 0) {
          e.alerted = false;
          e.hasLastKnown = false;
          e.aiState = 'patrol';
          e.meleeCharging = false;
        }
      }

      if (isDebugMode() && !wasAlerted && e.alerted) {
        debugLog(
          'AI',
          `敵目標捕捉: 敵#${e.id}(${e.pilotCallsign || e.role}) → 対象:${targetKind} (距離 ${Math.round(distToTarget)}m)`,
          this.elapsedSec
        );
      }

      // Ensure war-chronicle combat squads stay in combat/patrol rather than scavenging/extracting
      if (e.aiState === 'scavenge' || e.aiState === 'looting' || e.aiState === 'extracting') {
        e.aiState = 'patrol';
      }

      let desiredVx = 0;
      let desiredVz = 0;
      let aimPitch = 0;
      let wantsFire = false;
      let fireDist = distToTarget;

      e.aiStateTimer -= dt;
      e.aiStateHoldTimer = Math.max(0, e.aiStateHoldTimer - dt);
      if (hasLOS) {
        e.losLostTimer = 0;
      } else {
        e.losLostTimer += dt;
      }

      if (e.alerted) {
        // --- COMBAT / CONTENTION STATE ---
        const goalX = hasLOS ? tx : e.lastKnownX;
        const goalZ = hasLOS ? tz : e.lastKnownZ;
        const dx = goalX - e.x;
        const dz = goalZ - e.z;
        const d = Math.hypot(dx, dz);
        const nx = dx / Math.max(0.01, d);
        const nz = dz / Math.max(0.01, d);
        const perpX = -nz * e.flankDir;
        const perpZ = nx * e.flankDir;
        const aimYaw = Math.atan2(-dx, -dz);

        let yawDiff = aimYaw - e.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        const turnSpeed = e.isAce ? 15.0 : e.tier === 'elite' ? 11.5 : e.role === 'tank' ? 4.2 : e.role === 'heavy' ? 6.5 : 9.0;
        e.yaw += yawDiff * Math.min(1, dt * turnSpeed);

        const muzzleOffset = e.role === 'tank' ? 2.45 : e.role === 'artillery' ? 3.6 : e.role === 'heavy' || e.role === 'sniper' ? 2.9 : 2.5;
        const targetAimY = ty + 1.8;
        aimPitch = Math.atan2(targetAimY - (e.y + muzzleOffset), Math.max(1.5, d));

        let transitionReason = '';
        const canLeaveCurrentState = e.aiStateHoldTimer <= 0;
        // Require sustained LOS loss before entering investigate, and don't break out of an active cover hold immediately
        const shouldInvestigate =
          !hasLOS &&
          e.hasLastKnown &&
          e.investigateTimer > 0 &&
          (e.aiState === 'investigate' || (e.losLostTimer >= 0.75 && canLeaveCurrentState));

        if (shouldInvestigate) {
          if (e.aiState !== 'investigate') {
            e.aiState = 'investigate';
            e.aiStateHoldTimer = 1.6;
            transitionReason =
              distToTarget >= effectiveRange
                ? `距離超過(${Math.round(distToTarget)}m/${Math.round(effectiveRange)}m)`
                : `視界ロスト(${Math.round(distToTarget)}m)`;
          }
        } else if (!hasLOS && e.aiState === 'cover') {
          // Maintain cover stance while hold timer is active even if cover blocks LOS
        } else if (e.aiState === 'investigate' && !canLeaveCurrentState && d > 18) {
          // Hold investigate briefly when LOS flickers at corner edges
        } else if (e.role === 'tank') {
          const nextState: EnemyUnit['aiState'] =
            e.aiState === 'cover' ? (d > 27 && canLeaveCurrentState ? 'advance' : 'cover') : d < 20 && canLeaveCurrentState ? 'cover' : 'advance';
          if (nextState !== e.aiState) {
            e.aiState = nextState;
            e.aiStateHoldTimer = 2.2;
            transitionReason = nextState === 'cover' ? `近接回避(${Math.round(d)}m)` : `射線確保(${Math.round(d)}m)`;
          }
        } else if (e.role === 'trooper' && e.hp < e.maxHp * 0.45) {
          if (e.aiStateTimer <= 0 && canLeaveCurrentState) {
            e.aiState = e.aiState === 'cover' ? 'advance' : 'cover';
            e.aiStateTimer = e.aiState === 'cover' ? 3.6 : 4.2;
            e.aiStateHoldTimer = e.aiState === 'cover' ? 2.8 : 2.6;
            transitionReason =
              e.aiState === 'cover'
                ? `HP低下(${Math.round((e.hp / Math.max(1, e.maxHp)) * 100)}%)`
                : '遮蔽離脱・前進';
          } else if (e.aiState === 'investigate' && hasLOS && canLeaveCurrentState) {
            e.aiState = 'cover';
            e.aiStateTimer = 3.6;
            e.aiStateHoldTimer = 2.8;
            transitionReason = `視界復帰・遮蔽(${Math.round((e.hp / Math.max(1, e.maxHp)) * 100)}%)`;
          }
        } else if (e.role === 'recon' || e.comboStyle === 'strafe_burst' || e.comboStyle === 'kurogane_blade' || e.comboStyle === 'kurogane_final') {
          if (e.aiState !== 'flank') {
            e.aiState = 'flank';
            e.aiStateHoldTimer = 1.6;
            transitionReason = prevAiState === 'investigate' ? '視界復帰・側面展開' : '側面機動';
          }
          if (e.aiStateTimer <= 0) {
            e.flankDir *= -1;
            e.aiStateTimer = e.isAce ? 1.4 + Math.random() * 1.4 : 2.2 + Math.random() * 1.8;
          }
        } else if (e.role === 'sniper' || e.role === 'artillery') {
          const nextState: EnemyUnit['aiState'] =
            e.aiState === 'cover' ? (d > 36 && canLeaveCurrentState ? 'advance' : 'cover') : d < 26 && canLeaveCurrentState ? 'cover' : 'advance';
          if (nextState !== e.aiState) {
            e.aiState = nextState;
            e.aiStateHoldTimer = 2.4;
            transitionReason = nextState === 'cover' ? `距離離脱(${Math.round(d)}m)` : `長距離射撃体勢(${Math.round(d)}m)`;
          }
        } else if (e.aiState !== 'advance' && (e.aiStateTimer <= 0 || (prevAiState === 'investigate' && canLeaveCurrentState))) {
          e.aiState = 'advance';
          e.aiStateTimer = 3.2;
          e.aiStateHoldTimer = 2.0;
          transitionReason = prevAiState === 'investigate' ? '視界復帰・前進' : '前進指示';
        }

        if (isDebugMode() && prevAiState !== e.aiState) {
          const isOscillation =
            (prevAiState === 'investigate' && (e.aiState === 'advance' || e.aiState === 'flank' || e.aiState === 'cover')) ||
            (e.aiState === 'investigate' && (prevAiState === 'advance' || prevAiState === 'flank' || prevAiState === 'cover')) ||
            (prevAiState === 'cover' && e.aiState === 'advance') ||
            (prevAiState === 'advance' && e.aiState === 'cover');
          const lastLog = e.lastAiLogTime ?? -99;
          if (!isOscillation || this.elapsedSec - lastLog >= 2.5) {
            const suppressed = e.suppressedAiLogCount ?? 0;
            const supTag = suppressed > 0 ? ` [直前${suppressed}回抑制]` : '';
            const reasonTag = transitionReason ? ` (理由:${transitionReason})` : '';
            debugLog(
              'AI',
              `敵AI状態遷移: 敵#${e.id}(${e.pilotCallsign || e.role}) ${prevAiState} → ${e.aiState}${reasonTag}${supTag}`,
              this.elapsedSec
            );
            e.lastAiLogTime = this.elapsedSec;
            e.suppressedAiLogCount = 0;
          } else {
            e.suppressedAiLogCount = (e.suppressedAiLogCount ?? 0) + 1;
          }
        }

        // --- ACE MELEE CHARGE RESOLUTION ---
        if (e.meleeCharging) {
          e.meleeChargeTimer -= dt;
          e.dashDirX = nx;
          e.dashDirZ = nz;
          if (d < 11.4 && Math.abs(ty - e.y) < 6.5) {
            this.performEnemyMeleeSlash(e, tx, ty, tz, distToPlayer, targetKind);
            e.meleeCharging = false;
            e.meleeCooldown = (e.comboStyle === 'kurogane_final' ? 2.6 : 3.6) * e.pilotBonuses.meleeCooldownMult;
            e.comboCooldown = (e.comboStyle === 'kurogane_final' ? 4.5 : 6.0) * e.pilotBonuses.skillCooldownMult;
            // Follow-up evasive side-back boost after slash!
            e.flankDir *= -1;
            this.startEnemyDash(e, -nx * 0.45 + perpX * 0.9, -nz * 0.45 + perpZ * 0.9, distToPlayer, 0.72);
          } else if (e.meleeChargeTimer <= 0 || !e.dashing) {
            e.meleeCharging = false;
          }
        }

        // --- EVASIVE THRUSTER SENSING (projectiles, player aim-line, close-range melee rush) ---
        let evadeX = 0;
        let evadeZ = 0;
        let threatIncoming = false;
        let threatUrgent = false;

        if (e.role !== 'tank' && !e.dashing && !e.meleeCharging && e.dashCooldown <= 0 && e.fuel > 20 && e.evadeReactTimer <= 0) {
          const detectProjDist = e.isAce ? 38.0 : e.tier === 'elite' ? 30.0 : e.tier === 'grunt' ? 20.0 : 25.0;
          const minProjDmg = e.isAce ? 15 : e.tier === 'elite' ? 20 : 28;
          for (const p of this.projectiles) {
            if (p.fromEnemy) continue;
            if (p.splashRadius <= 0 && p.damage < minProjDmg) continue;
            const pdx = e.x - p.x;
            const pdz = e.z - p.z;
            const pDist = Math.hypot(pdx, pdz);
            if (pDist < detectProjDist && Math.abs(e.y + 2.5 - p.y) < 7.5) {
              const approachDot = pdx * p.vx + pdz * p.vz;
              if (approachDot > 0) {
                const pSpd = Math.hypot(p.vx, p.vz) || 1;
                evadeX = -(p.vz / pSpd) * e.flankDir;
                evadeZ = (p.vx / pSpd) * e.flankDir;
                threatIncoming = true;
                threatUrgent = p.splashRadius > 0 || p.damage >= 26;
                break;
              }
            }
          }

          // Aces & agile specialists also evade when the player aims directly at them or dashes into melee range
          if (!threatIncoming && !targetingDefense && hasLOS && (e.isAce || e.tier === 'elite' || e.role === 'recon')) {
            const toEnemyX = e.x - pPos.x;
            const toEnemyZ = e.z - pPos.z;
            const toEnemyLen = Math.hypot(toEnemyX, toEnemyZ) || 1;
            const aimDot = (toEnemyX / toEnemyLen) * playerAimX + (toEnemyZ / toEnemyLen) * playerAimZ;
            const playerApproachingFast =
              playerDashing && distToPlayer < 22 && (toEnemyX * playerVx + toEnemyZ * playerVz) > 120;
            if (playerApproachingFast) {
              evadeX = -nx * 0.55 + perpX * 0.92;
              evadeZ = -nz * 0.55 + perpZ * 0.92;
              threatIncoming = true;
              threatUrgent = true;
            } else if (aimDot > 0.955 && distToPlayer < 72 && Math.random() < dt * (e.isAce ? 4.5 : 2.0)) {
              e.flankDir *= Math.random() < 0.5 ? -1 : 1;
              evadeX = -nz * e.flankDir;
              evadeZ = nx * e.flankDir;
              threatIncoming = true;
            }
          }
        }

        // --- TACTICAL THRUSTER DASH & ACE COMBO EXECUTION ---
        if (e.role !== 'tank' && !e.dashing && !e.meleeCharging && e.dashCooldown <= 0 && e.fuel > 22) {
          if (threatIncoming) {
            const reactRoll = e.tier === 'grunt' ? 0.52 : e.tier === 'specialist' ? 0.8 : 0.96;
            if (Math.random() < reactRoll) {
              this.startEnemyDash(e, evadeX, evadeZ, distToPlayer, e.isAce ? 0.82 : 0.9);
              if (threatUrgent && (e.isAce || e.role === 'recon' || e.role === 'sniper') && e.grounded && e.flightCooldown <= 0 && e.fuel > 42) {
                this.startEnemyFlight(e, Math.max(9, ty + 7) + Math.random() * 6, distToPlayer, 0.85);
              }
            } else {
              e.evadeReactTimer = e.reactionDelay;
            }
          } else if (e.isAce && e.comboCooldown <= 0 && hasLOS) {
            // Signature Named Ace Thruster Combos!
            if (
              (e.comboStyle === 'blade_rush' || e.comboStyle === 'kurogane_blade' || e.comboStyle === 'kurogane_final') &&
              d > 10 &&
              d < 52 &&
              e.meleeCooldown <= 0
            ) {
              e.meleeCharging = true;
              e.meleeChargeTimer = 1.45;
              this.startEnemyDash(e, nx, nz, distToPlayer, 1.35);
              if (ty > e.y + 3.0 && !e.flying && e.fuel > 38) {
                this.startEnemyFlight(e, ty + 3.5, distToPlayer, 0.9);
              }
            } else if (
              (e.comboStyle === 'barrage_salvo' || e.comboStyle === 'kurogane_final') &&
              d > 18 &&
              d < 92
            ) {
              e.comboCooldown = e.comboStyle === 'kurogane_final' ? 5.2 : 6.4;
              e.flankDir *= -1;
              this.startEnemyDash(e, perpX * 0.95 + nx * 0.25, perpZ * 0.95 + nz * 0.25, distToPlayer, 0.95);
              if (e.grounded && e.flightCooldown <= 0 && e.fuel > 45) {
                this.startEnemyFlight(e, 11 + Math.random() * 6, distToPlayer, 0.9);
              }
              // Launch 3-4 homing missiles in an intimidating arc fan!
              const salvoCount = e.comboStyle === 'kurogane_final' ? 4 : 3;
              const muzzleY = e.y + 3.5;
              this.spawnMuzzleFlash(e.x, muzzleY, e.z, e.exhaustColor, 1.3);
              if (distToPlayer < 96) {
                this.audio.playLockOnAlert('lock', 0.9);
              }
              for (let m = 0; m < salvoCount; m++) {
                const fan = (m - (salvoCount - 1) * 0.5) * 0.28;
                const dir = new THREE.Vector3(
                  tx - e.x + perpX * fan * d * 0.45,
                  Math.max(5.5, 10.0 + d * 0.14 - e.y * 0.25),
                  tz - e.z + perpZ * fan * d * 0.45
                ).normalize();
                this.spawnProjectile({
                  x: e.x, y: muzzleY, z: e.z, dir, speed: 74, fromEnemy: true,
                  damage: Math.round(16 * e.damageMult), damageType: 'explosive', visualKind: 'missile',
                  gravity: 8.5, drag: 0, accel: 32, splashRadius: 3.8,
                  homing: true, pierceFrontArmor: false, life: 2.9, color: e.exhaustColor, scale: 1.25,
                  attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
                  weapon: '誘導ミサイル斉射',
                });
              }
            } else if (e.comboStyle === 'aerial_snipe' && d < 120) {
              e.comboCooldown = 5.4;
              this.startEnemyFlight(e, Math.min(e.maxAlt, 18 + Math.random() * 10), distToPlayer, 1.3);
              this.startEnemyDash(e, -nx * 0.35 + perpX * 0.9, -nz * 0.35 + perpZ * 0.9, distToPlayer, 0.95);
              e.burstLeft = 1; // Triggers rapid twin rail-beam follow-up
              e.fireCooldown = 0.22;
            } else if (e.comboStyle === 'strafe_burst' && d < 74) {
              e.comboCooldown = 4.2;
              e.flankDir *= -1;
              this.startEnemyDash(e, nx * 0.3 + perpX * 0.95, nz * 0.3 + perpZ * 0.95, distToPlayer, 1.15);
              e.burstLeft = 3;
              e.fireCooldown = 0.1;
            }
          } else if (e.recentDamage > (e.isAce ? 10 : 16) && d < 78) {
            e.flankDir *= Math.random() < 0.6 ? -1 : 1;
            const backBias = e.role === 'sniper' || e.role === 'artillery' ? -0.72 : 0.12;
            this.startEnemyDash(e, nx * backBias + perpX * 0.92, nz * backBias + perpZ * 0.92, distToPlayer, 0.92);
            e.recentDamage = 0;
            if ((e.isAce || e.role === 'recon' || e.role === 'sniper') && e.grounded && e.flightCooldown <= 0 && e.fuel > 42) {
              this.startEnemyFlight(e, 9.5 + Math.random() * 6.5, distToPlayer, 0.9);
            }
          } else if (e.role === 'recon' || e.comboStyle === 'strafe_burst') {
            if (d < 78 && d > 8) {
              const appr = d > 28 ? 0.58 : d < 14 ? -0.35 : 0.1;
              this.startEnemyDash(e, nx * appr + perpX * 0.94, nz * appr + perpZ * 0.94, distToPlayer);
            }
          } else if (e.role === 'bruiser' || e.comboStyle === 'blade_rush' || e.comboStyle === 'kurogane_blade' || e.comboStyle === 'kurogane_final') {
            if (d > 14 && d < 78) {
              const lat = e.isAce ? 0.58 : 0.38;
              this.startEnemyDash(e, nx * 0.86 + perpX * lat, nz * 0.86 + perpZ * lat, distToPlayer);
            }
          } else if (e.role === 'trooper') {
            // Grunts use occasional short thruster hops/dashes rather than constant boosting
            if (d > 18 && d < 66 && Math.random() < dt * 1.1) {
              this.startEnemyDash(e, nx * 0.8 + perpX * 0.55, nz * 0.8 + perpZ * 0.55, distToPlayer, 0.85);
            }
          } else if (e.role === 'sniper' || e.role === 'artillery') {
            if (d < 30) {
              this.startEnemyDash(e, -nx * 0.88 + perpX * 0.55, -nz * 0.88 + perpZ * 0.55, distToPlayer, 1.08);
            } else if (e.isAce && d < 95 && Math.random() < dt * 1.3) {
              this.startEnemyDash(e, perpX * 0.95, perpZ * 0.95, distToPlayer, 0.85);
            }
          } else if (e.role === 'heavy') {
            if (d > 20 && d < 68 && Math.random() < dt * (e.isAce ? 2.6 : 1.4)) {
              this.startEnemyDash(e, nx * 0.88 + perpX * 0.32, nz * 0.88 + perpZ * 0.32, distToPlayer);
            }
          }
        }

        // --- TACTICAL JUMP / HOVER FLIGHT (high ground, aerial hover-strafing, elevation pursuit) ---
        if (e.role !== 'tank' && !e.flying && e.flightCooldown <= 0 && e.fuel > 34) {
          if ((e.role === 'sniper' || e.role === 'artillery') && d < 28) {
            this.startEnemyFlight(e, 14 + Math.random() * 8, distToPlayer, 1.1);
          } else if ((e.role === 'sniper' || e.role === 'artillery') && d >= 24 && d < 105 && e.y < 5.0) {
            if (!hasLOS || Math.random() < dt * (e.isAce ? 1.5 : 0.8)) {
              this.startEnemyFlight(e, 14 + Math.random() * 10, distToPlayer, 1.15);
            }
          } else if ((e.isAce || e.role === 'recon') && d > 12 && d < 68 && Math.random() < dt * (e.isAce ? 1.45 : 0.85)) {
            this.startEnemyFlight(e, Math.max(10, ty + 7) + Math.random() * 8, distToPlayer, 1.05);
          } else if (e.role === 'bruiser' && d > 12 && d < 54 && (!hasLOS || ty > e.y + 3.0 || Math.random() < dt * 0.65)) {
            this.startEnemyFlight(e, Math.max(9, ty + 6) + Math.random() * 5, distToPlayer, 0.95);
          } else if (e.role === 'trooper' && d > 14 && d < 46 && (!hasLOS || ty > e.y + 3.5) && Math.random() < dt * 0.45) {
            this.startEnemyFlight(e, Math.max(7.5, ty + 4.5) + Math.random() * 3, distToPlayer, 0.85);
          } else if (e.role === 'heavy' && d > 14 && d < 48 && (!hasLOS || ty > e.y + 4.0) && Math.random() < dt * 0.55) {
            this.startEnemyFlight(e, 7.5 + Math.random() * 4.0, distToPlayer, 0.9);
          }
        }

        // Bruiser / Specialist close-range melee swipe if player gets right in their face
        if (!e.meleeCharging && e.meleeCooldown <= 0 && (e.role === 'bruiser' || e.isAce) && d < 9.6 && Math.abs(ty - e.y) < 5.0) {
          this.performEnemyMeleeSlash(e, tx, ty, tz, distToPlayer, targetKind);
          e.meleeCooldown = e.isAce ? 2.6 : 4.2;
        }

        if (e.aiState === 'investigate') {
          if (d > 3.5) {
            if (isFrontline) {
              // Steer around bunkers/obstacles while closing in for active frontline combat
              const fx = nx * 0.78 + perpX * 0.62;
              const fz = nz * 0.78 + perpZ * 0.62;
              const fl = Math.hypot(fx, fz) || 1;
              desiredVx = (fx / fl) * e.speed;
              desiredVz = (fz / fl) * e.speed;
            } else {
              const spd = e.speed * 0.9;
              desiredVx = nx * spd;
              desiredVz = nz * spd;
            }
          } else {
            e.hasLastKnown = false;
          }
        } else if (e.aiState === 'cover') {
          const spd = e.speed * (e.role === 'tank' ? 0.62 : 0.9);
          desiredVx = (-nx * 0.65 + perpX * (e.role === 'tank' ? 0.35 : 0.78)) * spd;
          desiredVz = (-nz * 0.65 + perpZ * (e.role === 'tank' ? 0.35 : 0.78)) * spd;
        } else if (e.aiState === 'flank') {
          const approach = d > 30 ? 0.62 : d < 14 ? -0.35 : 0.16;
          const vx = nx * approach + perpX * 0.9;
          const vz = nz * approach + perpZ * 0.9;
          const vlen = Math.hypot(vx, vz) || 1;
          desiredVx = (vx / vlen) * e.speed;
          desiredVz = (vz / vlen) * e.speed;
        } else {
          let targetAdvX = goalX;
          let targetAdvZ = goalZ;
          if (e.role === 'trooper' && aliveHeavy && aliveHeavy.id !== e.id) {
            const dHeavy = Math.hypot(aliveHeavy.x - e.x, aliveHeavy.z - e.z);
            if (dHeavy < 32 && dHeavy > 6) {
              targetAdvX = aliveHeavy.x + Math.cos(aimYaw) * 6.0 * e.flankDir;
              targetAdvZ = aliveHeavy.z - Math.sin(aimYaw) * 6.0 * e.flankDir;
            }
          }
          const adx = targetAdvX - e.x;
          const adz = targetAdvZ - e.z;
          const ad = Math.hypot(adx, adz);
          const preferredDist =
            e.role === 'bruiser'
              ? 12
              : e.role === 'heavy'
              ? 18
              : e.role === 'sniper'
              ? 50
              : e.role === 'tank'
              ? 44
              : e.role === 'artillery'
              ? 44
              : 22;
          if (ad > preferredDist) {
            desiredVx = (adx / ad) * e.speed;
            desiredVz = (adz / ad) * e.speed;
          } else if (e.role === 'tank') {
            // Tanks hold firing lanes and only shift slowly to maintain clear suppressive fire
            const laneShiftSpd = e.speed * 0.28;
            desiredVx = perpX * laneShiftSpd;
            desiredVz = perpZ * laneShiftSpd;
          } else {
            const strafeSpd = e.speed * (e.role === 'heavy' || e.role === 'artillery' ? 0.45 : 0.72);
            desiredVx = perpX * strafeSpd;
            desiredVz = perpZ * strafeSpd;
          }
        }

        wantsFire = hasLOS && !e.meleeCharging;
        fireDist = d;
      } else if (e.aiState === 'patrol' && e.aiStateTimer > 0) {
        const dest = e.toB ? e.patrolB : e.patrolA;
        const dx = dest.x - e.x;
        const dz = dest.z - e.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.0) {
          e.toB = !e.toB;
        } else {
          const pSpd = e.speed * 0.55;
          desiredVx = (dx / d) * pSpd;
          desiredVz = (dz / d) * pSpd;
          const pYaw = Math.atan2(-dx, -dz);
          let yd = pYaw - e.yaw;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          e.yaw += yd * Math.min(1, dt * 6);
        }
      } else {
        // Fallback patrol
        e.aiState = 'patrol';
        const dest = e.toB ? e.patrolB : e.patrolA;
        const dx = dest.x - e.x;
        const dz = dest.z - e.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.0) {
          e.toB = !e.toB;
        } else {
          const pSpd = e.speed * 0.55;
          desiredVx = (dx / d) * pSpd;
          desiredVz = (dz / d) * pSpd;
          const pYaw = Math.atan2(-dx, -dz);
          let yd = pYaw - e.yaw;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          e.yaw += yd * Math.min(1, dt * 6);
        }
      }

      // --- PREDICTIVE LEAD-TARGETING FIRING LOGIC ---
      e.fireCooldown -= dt;
      const maxFireDist =
        (e.role === 'sniper'
          ? 112
          : e.role === 'tank'
          ? 94
          : e.role === 'artillery'
          ? 96
          : e.role === 'heavy'
          ? 78
          : e.role === 'bruiser'
          ? 40
          : 68) * (e.isAce ? 1.18 : 1.0);
      if (wantsFire && e.empStunTimer <= 0 && e.fireCooldown <= 0 && fireDist < maxFireDist) {
        const muzzleOffset =
          e.role === 'tank'
            ? 2.45
            : e.role === 'artillery'
            ? 4.8
            : e.role === 'heavy' || e.role === 'sniper'
            ? 4.2
            : 3.9;
        const muzzleY = e.y + muzzleOffset;
        const eMx =
          e.role === 'tank'
            ? e.x - Math.sin(e.yaw) * 4.4
            : e.x + Math.cos(e.yaw) * 1.55 - Math.sin(e.yaw) * 2.0;
        const eMz =
          e.role === 'tank'
            ? e.z - Math.cos(e.yaw) * 4.4
            : e.z - Math.sin(e.yaw) * 1.55 - Math.cos(e.yaw) * 2.0;
        const d = fireDist;
        const targetHorizSpeed = Math.hypot(tvx, tvz);
        const ctrl = this.getControlledWalker();
        const targetDashing = Boolean(ctrl && (ctrl.dashing || ctrl.shotDashTimer > 0));
        const targetAirborne = Boolean(ctrl && !ctrl.grounded);
        const moveSpreadBoost =
          1.0 +
          Math.min(1.1, targetHorizSpeed * 0.025) +
          (targetDashing ? 0.65 : 0) +
          (targetAirborne ? 0.35 : 0);
        const moveLeadPenalty = targetDashing ? 0.45 : targetHorizSpeed > 14 ? 0.68 : 0.85;
        const effSpreadMult = e.spreadMult * 1.22 * moveSpreadBoost * (targetSmokeBlocked ? 2.6 : 1.0);
        const effLeadFactor = e.leadFactor * moveLeadPenalty * (targetSmokeBlocked ? 0.25 : 1.0);
        const leadPoint = (projSpeed: number, extraY = 1.8) => {
          const travelT = Math.min(1.4, d / Math.max(20, projSpeed)) * effLeadFactor;
          return {
            x: tx + tvx * travelT,
            y: ty + extraY + tvy * travelT * 0.45,
            z: tz + tvz * travelT,
          };
        };

        if (e.comboStyle === 'kurogane_blade' || e.comboStyle === 'kurogane_final') {
          // Kurogane fires high-velocity crimson rail-cannon bursts between blade rushes!
          const projSpeed = e.comboStyle === 'kurogane_final' ? 210 : 180;
          const lp = leadPoint(projSpeed, 1.85);
          e.fireCooldown = (e.burstLeft > 0 ? 0.24 : 1.15 + Math.random() * 0.35) * e.fireRateMult;
          e.burstLeft = e.burstLeft > 0 ? e.burstLeft - 1 : e.comboStyle === 'kurogane_final' ? 2 : 1;
          triggerWalkerRangedFire(e.rig, false, 1.75, 'heavy');
          const spread = (0.028 * effSpreadMult) / this.enemyAccuracyMult;
          const dir = new THREE.Vector3(lp.x - eMx, lp.y - muzzleY, lp.z - eMz).normalize();
          dir.x += (Math.random() - 0.5) * spread;
          dir.z += (Math.random() - 0.5) * spread;
          dir.normalize();
          const beamCol = e.comboStyle === 'kurogane_final' ? 0xffd23a : 0xff2b38;
          this.spawnMuzzleFlash(eMx, muzzleY, eMz, beamCol, 1.3, 'rail');
          this.spawnLineBeam(eMx, muzzleY, eMz, dir, Math.min(95, d + 4), beamCol, 0.1, 0.22);
          this.spawnProjectile({
            x: eMx, y: muzzleY, z: eMz, dir, speed: projSpeed, fromEnemy: true,
            damage: Math.round(19 * e.damageMult), damageType: 'laser', visualKind: 'rail',
            gravity: 0, drag: 0, accel: 0, splashRadius: 0,
            homing: false, pierceFrontArmor: true, life: 1.4, color: beamCol, scale: 1.25,
            attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
            weapon: '高出力レールビーム',
          });
        } else if (e.role === 'tank') {
          // Legacy Tank Fire Support:
          // 1) Periodic low-velocity lobbed explosive main cannon shell (every ~4.2-5.5s via comboCooldown)
          // 2) Sustained rapid-fire wide-spread autocannon/MG barrage curtain (6-8 rounds per burst)
          if (e.comboCooldown <= 0 && e.burstLeft <= 0) {
            e.comboCooldown = 4.2 + Math.random() * 1.4;
            e.fireCooldown = (0.72 + Math.random() * 0.22) * e.fireRateMult;
            const shellSpeed = 78;
            const shellGravity = 12.0;
            const dropComp = Math.min(5.0, 0.5 * shellGravity * Math.pow(d / shellSpeed, 2));
            const lp = leadPoint(shellSpeed, 1.6 + dropComp);
            triggerWalkerRangedFire(e.rig, false, 1.85, 'heavy');
            const spread = (0.075 * effSpreadMult) / this.enemyAccuracyMult;
            const dir = new THREE.Vector3(lp.x - eMx, lp.y - muzzleY, lp.z - eMz).normalize();
            dir.x += (Math.random() - 0.5) * spread;
            dir.z += (Math.random() - 0.5) * spread;
            dir.normalize();
            this.spawnMuzzleFlash(eMx, muzzleY, eMz, 0xff7b28, 1.45, 'heavy_cannon');
            this.spawnShellCasing(e.x, e.y + 3.0, e.z, e.yaw, 1);
            this.spawnProjectile({
              x: eMx, y: muzzleY, z: eMz, dir, speed: shellSpeed, fromEnemy: true,
              damage: Math.round(16 * e.damageMult), damageType: 'explosive', visualKind: 'heavy_cannon',
              gravity: shellGravity, drag: 0, accel: 0, splashRadius: 2.8,
              homing: false, pierceFrontArmor: false, life: 2.2, color: 0xff7b28, scale: 1.35,
              attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
              weapon: '戦車主砲',
            });
          } else {
            // Sustained suppressive barrage: rapid wide-spread tracer stream from pintle twin-MG!
            const mgY = e.y + 3.05;
            const mgX = e.x + Math.cos(e.yaw) * 0.65 - Math.sin(e.yaw) * 2.2;
            const mgZ = e.z - Math.sin(e.yaw) * 0.65 - Math.cos(e.yaw) * 2.2;
            const projSpeed = 96;
            const lp = leadPoint(projSpeed, 1.6);
            const continuingBurst = e.burstLeft > 0;
            e.burstLeft = continuingBurst ? e.burstLeft - 1 : 6 + (e.id % 3);
            e.fireCooldown = (continuingBurst ? 0.11 : 1.15 + Math.random() * 0.4) * e.fireRateMult;
            triggerWalkerRangedFire(e.rig, true, 0.72, 'light');

            // Sweep a deliberate horizontal fan across the target lane to form a visible bullet curtain!
            const sweepPhase = (e.burstLeft - 3.5) * 0.045;
            const rightX = Math.cos(e.yaw);
            const rightZ = -Math.sin(e.yaw);
            const spread = (0.14 * effSpreadMult) / this.enemyAccuracyMult;
            const dir = new THREE.Vector3(
              lp.x - mgX + rightX * sweepPhase * d * 0.35,
              lp.y + (Math.random() - 0.5) * 1.4 - mgY,
              lp.z - mgZ + rightZ * sweepPhase * d * 0.35
            ).normalize();
            dir.x += (Math.random() - 0.5) * spread;
            dir.y += (Math.random() - 0.5) * spread * 0.45;
            dir.z += (Math.random() - 0.5) * spread;
            dir.normalize();

            this.spawnMuzzleFlash(mgX, mgY, mgZ, 0xffaa38, 0.82, 'autocannon');
            this.spawnProjectile({
              x: mgX, y: mgY, z: mgZ, dir, speed: projSpeed, fromEnemy: true,
              damage: Math.round(5 * e.damageMult), damageType: 'ballistic', visualKind: 'autocannon',
              gravity: 3.0, drag: 0, accel: 0, splashRadius: 0,
              homing: false, pierceFrontArmor: false, life: 1.55, color: 0xffaa38, scale: 0.92,
              attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
              weapon: '戦車機銃',
            });
          }
        } else if (e.role === 'heavy') {
          const projSpeed = e.isAce ? 108 : 92;
          const heavyGravity = 15.0;
          const dropComp = Math.min(5.2, 0.5 * heavyGravity * Math.pow(d / projSpeed, 2));
          const lp = leadPoint(projSpeed, 1.8 + dropComp);
          e.fireCooldown = (e.burstLeft > 0 ? 0.3 : 1.65 + Math.random() * 0.45) * e.fireRateMult;
          e.burstLeft = e.burstLeft > 0 ? e.burstLeft - 1 : e.isAce ? 2 : 1;
          triggerWalkerRangedFire(e.rig, false, 1.85, 'heavy');
          const spread = (0.052 * effSpreadMult) / this.enemyAccuracyMult;
          const dir = new THREE.Vector3(lp.x - eMx, lp.y - muzzleY, lp.z - eMz).normalize();
          dir.x += (Math.random() - 0.5) * spread;
          dir.z += (Math.random() - 0.5) * spread;
          dir.normalize();
          this.spawnMuzzleFlash(eMx, muzzleY, eMz, 0xff6230, 1.35, 'heavy_cannon');
          this.spawnShellCasing(eMx, muzzleY, eMz, e.yaw, 1);
          this.spawnProjectile({
            x: eMx, y: muzzleY, z: eMz, dir, speed: projSpeed, fromEnemy: true,
            damage: Math.round(22 * e.damageMult), damageType: 'explosive', visualKind: 'heavy_cannon',
            gravity: heavyGravity, drag: 0, accel: 0, splashRadius: 3.4,
            homing: false, pierceFrontArmor: false, life: 2.1, color: 0xff6230, scale: 1.55,
            attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
            weapon: '重砲',
          });
        } else if (e.role === 'sniper') {
          const projSpeed = e.isAce ? 255 : 225;
          const lp = leadPoint(projSpeed, 1.85);
          e.fireCooldown = (e.burstLeft > 0 ? 0.32 : 2.0 + Math.random() * 0.45) * e.fireRateMult;
          if (e.burstLeft > 0) e.burstLeft--;
          triggerWalkerRangedFire(e.rig, false, 1.9, 'heavy');
          const spread = (0.024 * effSpreadMult) / this.enemyAccuracyMult;
          const dir = new THREE.Vector3(lp.x - eMx, lp.y - muzzleY, lp.z - eMz).normalize();
          dir.x += (Math.random() - 0.5) * spread;
          dir.z += (Math.random() - 0.5) * spread;
          dir.normalize();
          const col = e.isAce ? 0xff3366 : 0xffe04a;
          this.spawnMuzzleFlash(eMx, muzzleY, eMz, col, 1.25, 'rail');
          if (distToPlayer < 125) {
            this.audio.playLockOnAlert('lock', e.isAce ? 0.95 : 0.72);
          }
          this.spawnLineBeam(eMx, muzzleY, eMz, dir, Math.min(115, d + 4), col, 0.09, 0.28);
          this.spawnProjectile({
            x: eMx, y: muzzleY, z: eMz, dir, speed: projSpeed, fromEnemy: true,
            damage: Math.round(23 * e.damageMult), damageType: 'laser', visualKind: 'rail',
            gravity: 0, drag: 0, accel: 0, splashRadius: 0,
            homing: false, pierceFrontArmor: true, life: 1.35, color: col, scale: 1.2,
            attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
            weapon: '狙撃レール砲',
          });
        } else if (e.role === 'artillery') {
          e.fireCooldown = (e.burstLeft > 0 ? 0.26 : 2.25 + Math.random() * 0.5) * e.fireRateMult;
          e.burstLeft = e.burstLeft > 0 ? e.burstLeft - 1 : e.tier === 'elite' ? 2 : 1;
          triggerWalkerShoulderFire(e.rig, 1.35);
          triggerWalkerBackpackAction(e.rig, 1.2);
          triggerWalkerRangedFire(e.rig, false, 1.2, 'medium');
          const artSpeed = 68;
          const lp = leadPoint(artSpeed + 18, 2.0);
          const dir = new THREE.Vector3(lp.x - eMx, Math.max(4.5, 9.5 + d * 0.14 - e.y * 0.35), lp.z - eMz).normalize();
          dir.x += (Math.random() - 0.5) * 0.1 * effSpreadMult;
          dir.z += (Math.random() - 0.5) * 0.1 * effSpreadMult;
          dir.normalize();
          this.spawnMuzzleFlash(eMx, muzzleY, eMz, 0xff8c2b, 1.2, 'missile');
          if (distToPlayer < 105) {
            this.audio.playLockOnAlert('lock', 0.8);
          }
          this.spawnProjectile({
            x: eMx, y: muzzleY, z: eMz, dir, speed: artSpeed, fromEnemy: true,
            damage: Math.round(18 * e.damageMult), damageType: 'explosive', visualKind: 'missile',
            gravity: 9.5, drag: 0, accel: 28, splashRadius: 4.0,
            homing: true, pierceFrontArmor: false, life: 2.9, color: 0xff8c2b, scale: 1.3,
            attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
            weapon: '誘導ミサイル',
          });
        } else if (e.role === 'bruiser') {
          const projSpeed = e.isAce ? 122 : 108;
          const lp = leadPoint(projSpeed, 1.6);
          e.fireCooldown = (1.18 + Math.random() * 0.32) * e.fireRateMult;
          triggerWalkerRangedFire(e.rig, false, 1.75, 'heavy');
          this.spawnMuzzleFlash(eMx, muzzleY, eMz, e.isAce ? 0x67f0ff : 0xff7733, 1.35, 'shotgun');
          this.spawnShellCasing(eMx, muzzleY, eMz, e.yaw, 1);
          const pellets = e.isAce ? 6 : 5;
          for (let p = 0; p < pellets; p++) {
            const dir = new THREE.Vector3(lp.x - eMx, lp.y + (Math.random() - 0.5) * 1.4 - muzzleY, lp.z - eMz).normalize();
            dir.x += (Math.random() - 0.5) * 0.17 * effSpreadMult;
            dir.y += (Math.random() - 0.5) * 0.08 * effSpreadMult;
            dir.z += (Math.random() - 0.5) * 0.17 * effSpreadMult;
            dir.normalize();
            this.spawnProjectile({
              x: eMx, y: muzzleY, z: eMz, dir, speed: projSpeed, fromEnemy: true,
              damage: Math.round(7 * e.damageMult), damageType: 'ballistic', visualKind: 'shotgun',
              gravity: 8.0, drag: 1.45, accel: 0, splashRadius: 0,
              homing: false, pierceFrontArmor: false, life: 0.62, color: e.isAce ? 0x72f2ff : 0xff9a44, scale: 0.85,
              attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
              weapon: '散弾砲',
            });
          }
        } else {
          const isRecon = e.role === 'recon';
          const isAceTrooper = !isRecon && Boolean(e.isAce);
          const projSpeed = isRecon ? (e.isAce ? 155 : 135) : isAceTrooper ? 128 : 108;
          const lp = leadPoint(projSpeed, 1.65);
          e.fireCooldown = (isRecon
            ? (e.burstLeft > 0 ? 0.13 : 0.88 + Math.random() * 0.35)
            : isAceTrooper
            ? (e.burstLeft > 0 ? 0.16 : 0.78 + Math.random() * 0.34)
            : 1.05 + Math.random() * 0.55) * e.fireRateMult;
          if (isRecon) {
            e.burstLeft = e.burstLeft > 0 ? e.burstLeft - 1 : e.isAce ? 3 : 2;
          } else if (isAceTrooper) {
            e.burstLeft = e.burstLeft > 0 ? e.burstLeft - 1 : 2;
          }
          triggerWalkerRangedFire(e.rig, false, isRecon ? 0.8 : 1.1, isRecon ? 'light' : 'medium');
          const spread = ((isRecon ? 0.055 : isAceTrooper ? 0.062 : 0.085) * effSpreadMult) / this.enemyAccuracyMult;
          const dir = new THREE.Vector3(lp.x - eMx, lp.y + (Math.random() - 0.5) * 1.2 - muzzleY, lp.z - eMz).normalize();
          dir.x += (Math.random() - 0.5) * spread;
          dir.z += (Math.random() - 0.5) * spread;
          dir.normalize();
          const col = e.isAce ? 0xffe04a : isRecon ? 0xff4ca8 : 0xff4c3b;
          this.spawnMuzzleFlash(eMx, muzzleY, eMz, col, 0.9, isRecon ? 'laser' : 'autocannon');
          if (!isRecon) this.spawnShellCasing(eMx, muzzleY, eMz, e.yaw, 1);
          this.spawnProjectile({
            x: eMx, y: muzzleY, z: eMz, dir, speed: projSpeed, fromEnemy: true,
            damage: Math.round((isRecon ? 9 : 13) * e.damageMult),
            damageType: isRecon ? 'laser' : 'ballistic',
            visualKind: isRecon ? 'laser' : 'autocannon',
            gravity: isRecon ? 0 : 4.0, drag: 0, accel: 0, splashRadius: 0,
            homing: false, pierceFrontArmor: false, life: 1.55,
            color: col, scale: isRecon ? 0.9 : 1.0,
            attacker: `敵#${e.id}(${e.pilotCallsign || e.role})`,
            weapon: isRecon ? 'レーザーライフル' : '機関砲',
          });
        }
      }

      // Active thruster dash velocity override & fuel consumption
      if (e.dashing) {
        e.dashTimer -= dt;
        e.fuel = Math.max(0, e.fuel - mob.dashFuelBurn * (e.isAce ? 0.75 : 1.0) * dt);
        const dashSpd = e.speed * e.dashSpeedMult * (e.grounded ? 1.0 : 1.15);
        desiredVx = e.dashDirX * dashSpd;
        desiredVz = e.dashDirZ * dashSpd;
        if (e.dashTimer <= 0 || e.fuel <= 2) {
          e.dashing = false;
        }
      }

      // Smooth, snappy horizontal acceleration matching player thruster agility
      if (e.empSlowTimer > 0) {
        desiredVx *= 0.45;
        desiredVz *= 0.45;
      }
      const horizAccel = e.role === 'tank' ? 5.2 : e.dashing ? (e.isAce ? 22.0 : 18.0) : e.grounded ? 13.5 : 8.5;
      const velAlpha = 1 - Math.exp(-horizAccel * dt);
      e.vx += (desiredVx - e.vx) * velAlpha;
      e.vz += (desiredVz - e.vz) * velAlpha;

      // Height-aware horizontal collision (allows flying cleanly over walls & landing on roofs!)
      const prevX = e.x;
      const prevZ = e.z;
      const next = this.resolveHorizontalAtHeight(e.x + e.vx * dt, e.z + e.vz * dt, e.y, radius);
      e.x = next.x;
      e.z = next.z;

      // Obstacle vaulting: if blocked horizontally while moving, jump & fly over it! (Tanks stay grounded)
      if (e.role !== 'tank' && e.grounded && !e.flying && e.flightCooldown <= 0 && e.fuel > 30) {
        const intendedStep = Math.hypot(e.vx * dt, e.vz * dt);
        const actualStep = Math.hypot(e.x - prevX, e.z - prevZ);
        if (intendedStep > 0.08 && actualStep < intendedStep * 0.38) {
          this.startEnemyFlight(e, 12.0 + Math.random() * 5.0, distToPlayer, 0.95);
        }
      }

      // Vertical hover / flight thrust & gravity
      if (e.flying && e.role !== 'tank') {
        e.flightTimer -= dt;
        e.fuel = Math.max(0, e.fuel - mob.flightFuelBurn * (e.isAce ? 0.72 : 1.0) * dt);
        const targetAlt = Math.min(e.maxAlt, e.flightTargetAlt);
        if (e.y < targetAlt) {
          const climbCap = e.isAce ? 17.0 : 14.5;
          const thrustLift = e.isAce ? mob.flightThrust * 1.16 : mob.flightThrust;
          e.vy = Math.min(climbCap, e.vy + (thrustLift - 26.0) * dt);
        } else {
          // Smooth hover hold near target altitude
          e.vy += (0 - e.vy) * Math.min(1, dt * 6.5);
        }
        if (e.flightTimer <= 0 || e.fuel <= 4) {
          e.flying = false;
        }
      } else {
        e.vy -= 26.0 * dt;
      }

      const floorY = this.getFloorHeightAt(e.x, e.z, e.y, radius);
      e.y += e.vy * dt;
      if (e.y <= floorY) {
        if (!e.grounded && e.vy < -5.0) {
          const impact = -e.vy;
          triggerWalkerLanding(e.rig, impact);
          this.spawnSparks(e.x, floorY + 0.25, e.z, 0xa89b82, e.role === 'heavy' ? 12 : 7);
          this.audio.playLandingThud(distToPlayer, e.role === 'heavy' || e.role === 'bruiser');
        }
        e.y = floorY;
        e.vy = 0;
        e.grounded = true;
        e.flying = false;
      } else {
        e.grounded = false;
      }

      // Regenerate thruster fuel when not actively boosting (faster when grounded)
      if (!e.dashing && !e.flying) {
        const regenMult = e.grounded ? 1.0 : 0.42;
        e.fuel = Math.min(e.maxFuel, e.fuel + e.fuelRegen * regenMult * dt);
      }

      // Continuous thruster exhaust spark particles during dash & flight
      if (e.dashing || e.flying) {
        e.fxTimer -= dt;
        if (e.fxTimer <= 0) {
          e.fxTimer = e.isAce ? 0.036 : 0.05;
          if (e.flying) {
            this.spawnSparks(e.x, e.y + 1.3, e.z, e.exhaustColor, e.isAce ? 3 : 2);
          }
          if (e.dashing) {
            const spd = Math.hypot(e.vx, e.vz) || 1;
            const bx = e.x - (e.vx / spd) * 1.9;
            const bz = e.z - (e.vz / spd) * 1.9;
            this.spawnSparks(bx, e.y + 3.1, bz, e.exhaustColor, e.isAce ? 4 : 2);
          }
        }
      }

      // Separate leg/hull movement heading (moveYaw) from aim heading (yaw) so upper torso/turret tracks independently!
      const speed = Math.hypot(e.vx, e.vz);
      const desiredMoveYaw = speed > 0.7 ? Math.atan2(-e.vx, -e.vz) : e.role === 'tank' ? e.moveYaw : e.yaw;
      let mDiff = desiredMoveYaw - e.moveYaw;
      while (mDiff > Math.PI) mDiff -= Math.PI * 2;
      while (mDiff < -Math.PI) mDiff += Math.PI * 2;
      const moveTurnRate = e.role === 'tank' ? 2.6 : e.isAce ? 15.0 : e.dashing ? 13.0 : e.role === 'heavy' ? 6.5 : 10.0;
      e.moveYaw += mDiff * (1 - Math.exp(-moveTurnRate * dt));

      e.rig.root.position.set(e.x, e.y, e.z);
      e.rig.root.rotation.y = e.moveYaw;

      const bodyFwdX = -Math.sin(e.moveYaw);
      const bodyFwdZ = -Math.cos(e.moveYaw);
      const bodyRightX = Math.cos(e.moveYaw);
      const bodyRightZ = -Math.sin(e.moveYaw);
      const localForwardVel = e.vx * bodyFwdX + e.vz * bodyFwdZ;
      const localStrafeVel = e.vx * bodyRightX + e.vz * bodyRightZ;

      const enemyLoco = e.role === 'tank' ? 'tank' : e.role === 'recon' ? 'hover' : 'biped';
      const torsoOffset = e.yaw - e.moveYaw;
      animateWalkerRig(
        e.rig,
        dt,
        e.grounded && !e.dashing ? speed : 0.25,
        torsoOffset,
        e.hp < e.maxHp * 0.35,
        undefined,
        enemyLoco,
        e.dashing || e.flying || (e.role === 'recon' && speed > 10.0),
        {
          grounded: e.grounded,
          dashing: e.dashing,
          flying: e.flying,
          vy: e.vy,
          forwardVel: localForwardVel,
          strafeVel: localStrafeVel,
          aimPitch,
          yaw: e.moveYaw,
          weightFactor: mob.weightFactor,
        }
      );
    }
  }

  private spawnEnemyPilot(
    x: number,
    z: number,
    startY = 0,
    ejectCry?: string,
    gender: PilotGender = this.pickBalancedEnemyGender(),
    callsign?: string
  ): void {
    if (!this.models) return;
    this.enemyPilotsSpawned++;

    // Pick a safe landing offset away from the player so human-scale pilot is clearly visible
    const pPos = this.getPlayerPos();
    const awayX = x - pPos.x;
    const awayZ = z - pPos.z;
    const baseAngle = Math.hypot(awayX, awayZ) > 0.5 ? Math.atan2(awayZ, awayX) : Math.random() * Math.PI * 2;
    const ejectAngle = baseAngle + (Math.random() - 0.5) * 1.4;
    const ejectDist = 4.6 + Math.random() * 1.8;
    const targetX = x + Math.cos(ejectAngle) * ejectDist;
    const targetZ = z + Math.sin(ejectAngle) * ejectDist;
    const safe = resolveCircleAABB(targetX, targetZ, 0.7, this.world.colliders, this.world.mapLimit);

    // True human scale (1.0) next to 1.65x towering walkers, with distinct charcoal/crimson hostile flight suit + overhead diamond marker
    const launchY = Math.max(0, startY) + 4.2;
    const rig = createRigFromTemplate(this.models.pilot, null, { pilotTheme: 'enemy', pilotGender: gender });
    rig.root.scale.setScalar(1.0);
    rig.root.position.set(x, launchY, z);

    const markerMat = new THREE.MeshBasicMaterial({ color: gender === 'female' ? 0xff4d7a : 0xff6228 });
    const markerMesh = new THREE.Mesh(this.pilotMarkerGeo, markerMat);
    markerMesh.position.set(0, 2.5, 0);
    rig.root.add(markerMesh);

    this.scene.add(rig.root);
    this.audio.playEject();
    this.spawnSparks(x, launchY + 0.2, z, 0xffaa44, 12);

    const id = this.nextEntityId++;
    const resolvedCallsign =
      callsign ?? ENEMY_PILOT_CALLSIGNS[gender][id % ENEMY_PILOT_CALLSIGNS[gender].length];
    const ejectDuration = 0.65;
    this.enemyPilots.push({
      id,
      gender,
      callsign: resolvedCallsign,
      x,
      y: launchY,
      z,
      yaw: Math.atan2(-(pPos.x - safe.x), -(pPos.z - safe.z)),
      alive: true,
      invulnTimer: 1.1,
      ejectTimer: ejectDuration,
      ejectDuration,
      ejectStartX: x,
      ejectStartZ: z,
      ejectTargetX: safe.x,
      ejectTargetZ: safe.z,
      fireCooldown: 1.05,
      mineCooldown: 2.0,
      minesLeft: 2,
      strafeSign: Math.random() < 0.5 ? 1 : -1,
      panicTimer: 0,
      screamed: false,
      taunted: false,
      rig,
      markerMesh,
    });
    const ejectMsg = ejectCry
      ? `${ejectCry} / 副操縦士「敵パイロット(${resolvedCallsign})が緊急脱出！ 射撃か踏圧で排除せよ！」`
      : `副操縦士「敵パイロット(${resolvedCallsign})が緊急脱出！ ウォーカーで突撃すれば逃げ惑うぞ――射撃か踏圧で排除せよ！」`;
    this.hud.setRadioMessage(ejectMsg);
  }

  private updateEnemyPilots(dt: number): void {
    const pPos = this.getPlayerPos();
    const friendlyWalkers: WalkerUnit[] = [];
    if (this.lead.alive) friendlyWalkers.push(this.lead);
    if (this.wingman.alive) friendlyWalkers.push(this.wingman);

    for (let i = this.enemyPilots.length - 1; i >= 0; i--) {
      const ep = this.enemyPilots[i];
      if (!ep.alive) continue;

      ep.invulnTimer = Math.max(0, ep.invulnTimer - dt);
      ep.markerMesh.rotation.y += dt * (ep.panicTimer > 0 ? 8.5 : 3.5);

      // Parabolic ejection arc out of the towering destroyed walker cockpit!
      if (ep.ejectTimer > 0) {
        ep.ejectTimer = Math.max(0, ep.ejectTimer - dt);
        const t = 1 - ep.ejectTimer / ep.ejectDuration;
        ep.x = ep.ejectStartX + (ep.ejectTargetX - ep.ejectStartX) * t;
        ep.z = ep.ejectStartZ + (ep.ejectTargetZ - ep.ejectStartZ) * t;
        ep.y = Math.max(0, 4.2 * (1 - t) + Math.sin(t * Math.PI) * 3.0);
        ep.rig.root.position.set(ep.x, ep.y, ep.z);
        ep.rig.root.rotation.y = ep.yaw;
        animatePilotRig(ep.rig, dt, 4.0, undefined, { grounded: false, ejecting: true });
        continue;
      }

      // Check if crushed by friendly walker (only after ejection invuln ends and walker is near ground)!
      if (ep.invulnTimer <= 0) {
        let crushed = false;
        for (const fw of friendlyWalkers) {
          if (fw.y < 1.8 && Math.hypot(fw.x - ep.x, fw.z - ep.z) < 2.75) {
            this.killEnemyPilot(ep, true);
            crushed = true;
            break;
          }
        }
        if (crushed) continue;
      }

      // Detect towering friendly mech charging / closing in -> PANIC & FLEE!
      let nearestThreat: WalkerUnit | null = null;
      let nearestThreatDist = Infinity;
      for (const fw of friendlyWalkers) {
        const dFw = Math.hypot(fw.x - ep.x, fw.z - ep.z);
        if (dFw < nearestThreatDist) {
          nearestThreatDist = dFw;
          nearestThreat = fw;
        }
      }

      const mechCharging =
        nearestThreat !== null &&
        (nearestThreatDist < 17 ||
          (nearestThreat.dashing && nearestThreatDist < 28) ||
          (Math.hypot(nearestThreat.vx, nearestThreat.vz) > 7.5 && nearestThreatDist < 23));

      if (mechCharging) {
        const wasPanicking = ep.panicTimer > 0;
        ep.panicTimer = 3.2;
        if (!wasPanicking || !ep.screamed) {
          ep.screamed = true;
          const panicVoice = this.audio.playRadioVoice('panic', ep.gender);
          this.hud.setRadioMessage(panicVoice.text);
        }
      } else {
        ep.panicTimer = Math.max(0, ep.panicTimer - dt);
        if (ep.panicTimer <= 0) {
          ep.screamed = false;
        }
      }

      const markerMat = ep.markerMesh.material as THREE.MeshBasicMaterial;
      markerMat.color.setHex(ep.panicTimer > 0 ? 0xffee55 : ep.gender === 'female' ? 0xff4d7a : 0xff6228);

      const dx = pPos.x - ep.x;
      const dz = pPos.z - ep.z;
      const dist = Math.hypot(dx, dz) || 1;

      if (ep.panicTimer > 0 && nearestThreat) {
        // Turn away from the charging mech and sprint in erratic panic!
        const awayX = ep.x - nearestThreat.x;
        const awayZ = ep.z - nearestThreat.z;
        const awayLen = Math.hypot(awayX, awayZ) || 1;
        const fleeAngle = Math.atan2(awayZ, awayX) + Math.sin(this.elapsedSec * 5.2 + ep.id) * 0.48 * ep.strafeSign;
        const panicSpd = 9.6;
        const vx = Math.cos(fleeAngle) * panicSpd;
        const vz = Math.sin(fleeAngle) * panicSpd;
        const next = resolveCircleAABB(ep.x + vx * dt, ep.z + vz * dt, 0.55, this.world.colliders, this.world.mapLimit);
        ep.x = next.x;
        ep.y = 0;
        ep.z = next.z;
        ep.yaw = Math.atan2(-vx, -vz);
        ep.rig.root.position.set(ep.x, 0, ep.z);
        ep.rig.root.rotation.y = ep.yaw;
        animatePilotRig(ep.rig, dt, panicSpd * 1.25, undefined, {
          grounded: true,
          sprinting: true,
          panicking: true,
        });
        continue;
      }

      const aimYaw = Math.atan2(-dx, -dz);

      // Keep mid-range distance & strafe around walkers
      const desiredMove = dist < 14 ? -0.8 : dist > 26 ? 0.65 : 0.0;
      const spd = 6.2;
      const vx = ((dx / dist) * desiredMove + Math.cos(aimYaw) * 0.72 * ep.strafeSign) * spd;
      const vz = ((dz / dist) * desiredMove - Math.sin(aimYaw) * 0.72 * ep.strafeSign) * spd;

      const next = resolveCircleAABB(ep.x + vx * dt, ep.z + vz * dt, 0.55, this.world.colliders, this.world.mapLimit);
      ep.x = next.x;
      ep.y = 0;
      ep.z = next.z;
      ep.yaw = aimYaw;
      ep.rig.root.position.set(ep.x, 0, ep.z);
      ep.rig.root.rotation.y = ep.yaw;
      animatePilotRig(ep.rig, dt, Math.hypot(vx, vz), undefined, {
        grounded: true,
        sprinting: false,
        panicking: false,
      });

      // Place anti-walker mines when walker is approaching
      ep.mineCooldown -= dt;
      if (ep.mineCooldown <= 0 && ep.minesLeft > 0 && dist < 24 && dist > 5) {
        ep.minesLeft--;
        ep.mineCooldown = 5.5;
        triggerPilotMineAnim(ep.rig);
        this.placeAntiWalkerMine(ep.x, ep.z, true);
        if (!ep.taunted) {
          ep.taunted = true;
          const tauntVoice = this.audio.playRadioVoice('taunt', ep.gender);
          this.hud.setRadioMessage(tauntVoice.text);
        }
      }

      // Shoot infantry rifle
      ep.fireCooldown -= dt;
      if (ep.fireCooldown <= 0 && dist < 34 && !segmentHitsCollider(ep.x, ep.z, pPos.x, pPos.z, this.world.colliders)) {
        ep.fireCooldown = 1.25 + Math.random() * 0.45;
        ep.rig.recoil = 0.9;
        const muzzlePos = getPilotMuzzleWorldPosition(ep.rig);
        const dir = new THREE.Vector3(pPos.x - muzzlePos.x, pPos.y + 2.4 - muzzlePos.y, pPos.z - muzzlePos.z).normalize();
        dir.x += (Math.random() - 0.5) * 0.09;
        dir.z += (Math.random() - 0.5) * 0.09;
        dir.normalize();
        this.spawnMuzzleFlash(muzzlePos.x, muzzlePos.y, muzzlePos.z, 0xff8052, 0.42, 'smg');
        this.spawnProjectile({
          x: muzzlePos.x,
          y: muzzlePos.y,
          z: muzzlePos.z,
          dir,
          speed: 92,
          fromEnemy: true,
          damage: 7,
          damageType: 'ballistic',
          visualKind: 'smg',
          gravity: 2.2,
          drag: 0,
          accel: 0,
          splashRadius: 0,
          homing: false,
          pierceFrontArmor: false,
          life: 1.2,
          color: 0xff8052,
          scale: 0.72,
          attacker: '敵歩兵',
          weapon: '歩兵ライフル',
        });
      }
    }
  }

  private killEnemyPilot(ep: EnemyPilot, crushed: boolean): void {
    if (!ep.alive) return;
    ep.alive = false;
    this.lootValue += 80;
    this.scene.remove(ep.rig.root);
    this.spawnSparks(ep.x, 1.0, ep.z, 0xff5a32, 12);
    this.audio.playMetalImpact(crushed);
    const pilotDeathVoice = this.audio.playRadioVoice('pilot_death', ep.gender);
    if (crushed) {
      this.camShake = Math.max(this.camShake, 0.25);
      this.hud.setRadioMessage(`${pilotDeathVoice.text} / 僚機「敵脱出パイロット(${ep.callsign})を踏圧排除！ (+80 CR)」`);
    } else {
      this.hud.setRadioMessage(`${pilotDeathVoice.text} / 僚機「敵脱出パイロット(${ep.callsign})を排除！ (+80 CR)」`);
    }
  }

  private updateMines(dt: number): void {
    const blink = Math.sin(performance.now() * 0.012) > 0;
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.armedTimer = Math.max(0, m.armedTimer - dt);
      m.ledMesh.visible = m.armedTimer <= 0 ? blink : false;
      if (m.armedTimer > 0) continue;

      let triggered = false;
      let directEnemyId: number | undefined;
      let directFriendly: 'lead' | 'wingman' | undefined;
      // Mines ONLY trigger on grounded walkers (never humans or high-flying walkers!)
      if (m.fromEnemy) {
        const walkers: Array<{ kind: 'lead' | 'wingman'; u: WalkerUnit }> = [];
        if (this.lead.alive) walkers.push({ kind: 'lead', u: this.lead });
        if (this.wingman.alive) walkers.push({ kind: 'wingman', u: this.wingman });
        for (const w of walkers) {
          if (w.u.y < 1.8 && Math.hypot(w.u.x - m.x, w.u.z - m.z) < 3.2) {
            triggered = true;
            directFriendly = w.kind;
            this.hud.setRadioMessage('警告「対ウォーカー地雷を踏んだ！ 脚部・胴体に爆発ダメージ！」');
            break;
          }
        }
      } else {
        for (const e of this.enemies) {
          if (!e.alive || e.y >= 1.8) continue;
          const r = e.role === 'heavy' ? 3.8 : 3.2;
          if (Math.hypot(e.x - m.x, e.z - m.z) < r) {
            triggered = true;
            directEnemyId = e.id;
            this.hud.setRadioMessage('システム「対ウォーカー地雷が起爆！ 敵歩行機に大打撃！」');
            break;
          }
        }
      }

      if (triggered) {
        this.applySplashExplosion(
          m.x,
          0.9,
          m.z,
          MINE_BLAST_RADIUS,
          m.fromEnemy ? 48 : 96,
          m.fromEnemy,
          'explosive',
          { directEnemyId, directFriendly }
        );
        this.scene.remove(m.mesh);
        this.mines.splice(i, 1);
      }
    }
  }

  private spawnShellCasing(x: number, y: number, z: number, yaw: number, sideSign: number): void {
    // Cap particle pool cleanly
    if (this.particles.length >= MercenaryGame.HIGH_LOAD_PARTICLES) return;
    const mat = this.getProjMat(0xffe074);
    const mesh = new THREE.Mesh(this.sparkGeo, mat);
    mesh.scale.set(0.46, 0.46, 1.35);
    mesh.rotation.set(Math.random() * Math.PI, yaw + Math.random(), Math.random() * Math.PI);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    const rightX = Math.cos(yaw) * sideSign;
    const rightZ = -Math.sin(yaw) * sideSign;
    const ejectSpd = 6.2 + Math.random() * 4.0;
    this.particles.push({
      x,
      y,
      z,
      vx: rightX * ejectSpd + (Math.random() - 0.5) * 2.2,
      vy: 4.2 + Math.random() * 2.8,
      vz: rightZ * ejectSpd + (Math.random() - 0.5) * 2.2,
      life: 0.62,
      maxLife: 0.62,
      mesh,
    });
  }

  private spawnMuzzleFlash(
    x: number,
    y: number,
    z: number,
    color: number,
    scale: number,
    visualKind?: ProjectileVisualKind
  ): void {
    const highLoad = this.vfxList.length >= 55 || this.particles.length >= MercenaryGame.HIGH_LOAD_PARTICLES;
    // Incandescent core flash + crossed star burst blades (clearly readable from 3rd-person camera!)
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96 });
    const core = new THREE.Mesh(this.projPelletGeo, coreMat);
    core.position.set(x, y, z);
    core.scale.setScalar(scale * 1.9);
    this.scene.add(core);
    this.pushVfx({ mesh: core, life: 0.065, maxLife: 0.065, expandRate: 5.5, fadeMat: coreMat });

    const flareMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const geo =
      visualKind === 'plasma' || visualKind === 'flame'
        ? this.projPlasmaGeo
        : visualKind === 'beam' || visualKind === 'laser' || visualKind === 'pulse'
        ? this.projGeo
        : this.projPelletGeo;
    const flare = new THREE.Mesh(geo, flareMat);
    flare.position.set(x, y, z);
    flare.scale.set(scale * 3.4, scale * 1.15, scale * 3.4);
    flare.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    this.scene.add(flare);
    this.pushVfx({ mesh: flare, life: 0.095, maxLife: 0.095, expandRate: 5.2, fadeMat: flareMat });

    if (highLoad) return;

    // Translucent expanding heat-shimmer / shockwave distortion ring at the barrel tip
    const shimmerColor =
      visualKind === 'plasma' || visualKind === 'laser' || visualKind === 'pulse' || visualKind === 'beam' || visualKind === 'rail'
        ? color
        : 0xffe4b8;
    const shimmerMat = new THREE.MeshBasicMaterial({
      color: shimmerColor,
      transparent: true,
      opacity: visualKind === 'plasma' || visualKind === 'laser' || visualKind === 'rail' || visualKind === 'beam' ? 0.85 : 0.42,
    });
    const shimmerRing = new THREE.Mesh(this.railRingGeo, shimmerMat);
    shimmerRing.position.set(x, y, z);
    shimmerRing.scale.setScalar(scale * 0.58);
    shimmerRing.lookAt(this.camera.position);
    this.scene.add(shimmerRing);
    this.pushVfx({ mesh: shimmerRing, life: 0.16, maxLife: 0.16, expandRate: 7.4, fadeMat: shimmerMat });

    // Multi-puff rising propellant smoke plume + muzzle sparks for ballistic/explosive weapons
    if (visualKind !== 'plasma' && visualKind !== 'laser' && visualKind !== 'pulse' && visualKind !== 'beam') {
      for (let s = 0; s < 2; s++) {
        const smokeMat = new THREE.MeshBasicMaterial({
          color: s === 0 ? 0xcac3b6 : 0x9c968b,
          transparent: true,
          opacity: s === 0 ? 0.42 : 0.28,
        });
        const smoke = new THREE.Mesh(this.projGeo, smokeMat);
        smoke.position.set(
          x + (Math.random() - 0.5) * 0.45 * scale,
          y + 0.14 + s * 0.28,
          z + (Math.random() - 0.5) * 0.45 * scale
        );
        smoke.scale.setScalar(scale * (1.35 + s * 0.65));
        this.scene.add(smoke);
        this.pushVfx({
          mesh: smoke,
          life: 0.26 + s * 0.12,
          maxLife: 0.26 + s * 0.12,
          expandRate: 4.8 + s * 1.4,
          fadeMat: smokeMat,
        });
      }
      if (
        visualKind === 'shotgun' ||
        visualKind === 'heavy_slug' ||
        visualKind === 'rocket' ||
        visualKind === 'grenade' ||
        visualKind === 'heavy_cannon' ||
        visualKind === 'missile' ||
        visualKind === 'autocannon'
      ) {
        this.spawnSparks(x, y, z, color, visualKind === 'autocannon' ? 4 : 8);
      }
    }
  }

  private spawnLineBeam(
    x: number,
    y: number,
    z: number,
    dir: THREE.Vector3,
    length: number,
    color: number,
    radius: number,
    duration: number
  ): void {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + dir.x * (length * 0.5), y + dir.y * (length * 0.5), z + dir.z * (length * 0.5));
    mesh.quaternion.setFromUnitVectors(this.tmpUp, dir);
    this.scene.add(mesh);
    this.pushVfx({ mesh, life: duration, maxLife: duration, expandRate: 0, fadeMat: mat, disposeGeo: true });
  }

  private spawnRailBeam(x: number, y: number, z: number, dir: THREE.Vector3, color: number, isHeavyBeam = false): void {
    this.spawnLineBeam(x, y, z, dir, isHeavyBeam ? 96 : 82, color, isHeavyBeam ? 0.34 : 0.18, isHeavyBeam ? 0.55 : 0.42);
    if (isHeavyBeam) {
      // Bright white-hot inner core beam
      this.spawnLineBeam(x, y, z, dir, 96, 0xffffff, 0.14, 0.45);
    }
    // Concentric electromagnetic shock rings along the firing path
    const ringCount = isHeavyBeam ? 5 : 3;
    for (let k = 1; k <= ringCount; k++) {
      const dist = k * (isHeavyBeam ? 6.5 : 5.5);
      const mat = new THREE.MeshBasicMaterial({ color: isHeavyBeam ? color : 0xb8fbff, transparent: true, opacity: 0.88 });
      const ring = new THREE.Mesh(this.railRingGeo, mat);
      ring.position.set(x + dir.x * dist, y + dir.y * dist, z + dir.z * dist);
      ring.scale.setScalar(isHeavyBeam ? 1.45 : 1.0);
      ring.lookAt(ring.position.x + dir.x, ring.position.y + dir.y, ring.position.z + dir.z);
      this.scene.add(ring);
      this.pushVfx({ mesh: ring, life: 0.36, maxLife: 0.36, expandRate: isHeavyBeam ? 6.5 : 4.5, fadeMat: mat });
    }
  }

  private spawnShockwave(x: number, y: number, z: number, maxRadius: number, color: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65, wireframe: false });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);
    this.pushVfx({ mesh, life: 0.34, maxLife: 0.34, expandRate: maxRadius * 3.0, fadeMat: mat });
  }

  private spawnImpactVfx(x: number, y: number, z: number, visualKind: ProjectileVisualKind, damageType: DamageType, color: number): void {
    if (visualKind === 'plasma') {
      this.spawnShockwave(x, y, z, 3.2, color);
      const rMat = new THREE.MeshBasicMaterial({ color: 0xe8b8ff, transparent: true, opacity: 0.9 });
      const ring = new THREE.Mesh(this.railRingGeo, rMat);
      ring.position.set(x, y, z);
      ring.rotation.x = Math.PI / 2;
      this.scene.add(ring);
      this.pushVfx({ mesh: ring, life: 0.28, maxLife: 0.28, expandRate: 11.0, fadeMat: rMat });
      this.spawnSparks(x, y, z, color, 12);
    } else if (visualKind === 'flame') {
      this.spawnShockwave(x, y, z, 1.8, 0xff6a1a);
      this.spawnSparks(x, y, z, 0xffae33, 6);
    } else if (damageType === 'laser' || visualKind === 'beam' || visualKind === 'rail' || visualKind === 'pulse') {
      this.spawnShockwave(x, y, z, visualKind === 'beam' ? 3.5 : 1.5, color);
      this.spawnSparks(x, y, z, color, 8);
    } else {
      this.spawnSparks(x, y, z, damageType === 'explosive' ? 0xff7038 : 0xffbe55, 7);
    }
  }

  private spawnWalkerDebris(
    x: number,
    y: number,
    z: number,
    hullTint: number,
    isHeavy: boolean,
    isTank = false
  ): void {
    // Cap total active debris so framerate stays silky-smooth
    while (this.debrisList.length > MercenaryGame.MAX_DEBRIS - 5) {
      const oldest = this.debrisList.shift()!;
      this.scene.remove(oldest.mesh);
      if (oldest.body && this.rapierWorld) {
        try {
          this.rapierWorld.removeRigidBody(oldest.body);
        } catch {
          // ignore
        }
      }
    }

    const scale = isHeavy ? WALKER_SCALE * 1.2 : WALKER_SCALE;
    const charredMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hullTint).multiplyScalar(0.32),
      roughness: 0.92,
      metalness: 0.55,
      emissive: 0x3a1206,
      emissiveIntensity: 0.6,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e2022,
      roughness: 0.85,
      metalness: 0.72,
    });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6228 });

    // Distinct detached parts: tank turret/barrel/treads vs walker limbs/backpack/head
    const specs: Array<{ sx: number; sy: number; sz: number; ox: number; oy: number; oz: number; hasEmber?: boolean }> = isTank
      ? [
          { sx: 1.35, sy: 0.62, sz: 1.48, ox: 0.0, oy: 1.85, oz: 0.0, hasEmber: true },   // Blown-off armored turret
          { sx: 0.24, sy: 0.24, sz: 2.05, ox: 0.4, oy: 2.05, oz: -0.9, hasEmber: true },  // Snapped main cannon barrel
          { sx: 1.45, sy: 0.28, sz: 1.15, ox: -0.6, oy: 1.05, oz: 0.6 },                  // Charred glacis armor plate
          { sx: 0.46, sy: 0.48, sz: 1.75, ox: 1.1, oy: 0.65, oz: 0.2 },                   // Torn caterpillar track segment
          { sx: 0.46, sy: 0.48, sz: 1.65, ox: -1.1, oy: 0.65, oz: -0.3, hasEmber: true }, // Shattered side-skirt & roadwheel
        ]
      : [
          { sx: 0.55, sy: 1.55, sz: 0.55, ox: 1.2, oy: 2.6, oz: 0.3, hasEmber: true },   // Severed weapon arm
          { sx: 1.25, sy: 0.35, sz: 1.1, ox: -0.9, oy: 3.1, oz: 0.5 },                  // Blown armor plate
          { sx: 0.95, sy: 0.85, sz: 0.75, ox: 0.2, oy: 3.3, oz: -1.1, hasEmber: true }, // Charred backpack/thruster
          { sx: 0.65, sy: 0.58, sz: 0.68, ox: 0.0, oy: 3.8, oz: 0.2, hasEmber: true },  // Detached sensor head
          { sx: 0.52, sy: 1.45, sz: 0.58, ox: -0.8, oy: 1.3, oz: -0.3 },                // Shattered leg strut
        ];

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const hx = sp.sx * scale * 0.5;
      const hy = sp.sy * scale * 0.5;
      const hz = sp.sz * scale * 0.5;

      const group = new THREE.Group();
      const mainMesh = new THREE.Mesh(
        new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2),
        i % 2 === 0 ? charredMat : frameMat
      );
      mainMesh.castShadow = true;
      mainMesh.receiveShadow = true;
      group.add(mainMesh);
      if (sp.hasEmber) {
        const glow = new THREE.Mesh(new THREE.BoxGeometry(hx * 1.1, hy * 0.45, hz * 1.1), emberMat);
        glow.position.y = hy * 0.4;
        group.add(glow);
      }

      const px = x + sp.ox * scale * 0.65;
      const py = y + sp.oy * scale * 0.68;
      const pz = z + sp.oz * scale * 0.65;
      group.position.set(px, py, pz);
      this.scene.add(group);

      const angle = (i / specs.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.7;
      const horizSpeed = 10 + Math.random() * 14;
      const upSpeed = 9 + Math.random() * 11;
      const vx = Math.cos(angle) * horizSpeed;
      const vy = upSpeed;
      const vz = Math.sin(angle) * horizSpeed;

      let body: RAPIER.RigidBody | null = null;
      if (this.rapierWorld) {
        const rbDesc = RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(px, py, pz)
          .setLinearDamping(0.18)
          .setAngularDamping(0.28);
        body = this.rapierWorld.createRigidBody(rbDesc);
        const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setRestitution(0.42).setFriction(0.68).setDensity(1.4);
        this.rapierWorld.createCollider(colDesc, body);
        body.setLinvel({ x: vx, y: vy, z: vz }, true);
        body.setAngvel(
          { x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 14, z: (Math.random() - 0.5) * 14 },
          true
        );
      }

      this.debrisList.push({
        mesh: group,
        body,
        x: px,
        y: py,
        z: pz,
        vx,
        vy,
        vz,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
        rz: (Math.random() - 0.5) * 10,
        age: 0,
        smokeTimer: 0.05,
      });
    }
  }

  private updateDebris(dt: number): void {
    if (this.debrisList.length === 0) return;

    if (this.rapierWorld) {
      this.rapierWorld.timestep = Math.min(0.033, dt);
      this.rapierWorld.step();
    }

    const maxDebrisAge = this.debrisList.length > 16 ? 6.5 : 12.0;
    for (let i = this.debrisList.length - 1; i >= 0; i--) {
      const d = this.debrisList[i];
      d.age += dt;
      if (d.age > maxDebrisAge) {
        this.scene.remove(d.mesh);
        if (d.body && this.rapierWorld) {
          try {
            this.rapierWorld.removeRigidBody(d.body);
          } catch {
            // ignore
          }
        }
        this.debrisList.splice(i, 1);
        continue;
      }
      if (d.body && this.rapierWorld) {
        const t = d.body.translation();
        const r = d.body.rotation();
        d.mesh.position.set(t.x, t.y, t.z);
        d.mesh.quaternion.set(r.x, r.y, r.z, r.w);
        if (d.age < 2.0 && this.particles.length < 90) {
          d.smokeTimer -= dt;
          if (d.smokeTimer <= 0) {
            d.smokeTimer = 0.16;
            this.spawnSparks(t.x, t.y, t.z, 0x554d46, 1);
          }
        }
      } else {
        // Fallback kinematic tumble & ground bounce
        d.vy -= 22.0 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 0.45) {
          d.y = 0.45;
          d.vy = Math.abs(d.vy) > 2.2 ? -d.vy * 0.42 : 0;
          d.vx *= 0.78;
          d.vz *= 0.78;
          d.rx *= 0.75;
          d.ry *= 0.75;
          d.rz *= 0.75;
        }
        d.mesh.position.set(d.x, d.y, d.z);
        d.mesh.rotation.x += d.rx * dt;
        d.mesh.rotation.y += d.ry * dt;
        d.mesh.rotation.z += d.rz * dt;
      }
    }
  }

  private updateVfx(dt: number): void {
    for (let i = this.vfxList.length - 1; i >= 0; i--) {
      const v = this.vfxList[i];
      v.life -= dt;
      if (v.life <= 0) {
        this.scene.remove(v.mesh);
        if (v.fadeMat) v.fadeMat.dispose();
        if (v.disposeGeo && (v.mesh as THREE.Mesh).geometry) {
          (v.mesh as THREE.Mesh).geometry.dispose();
        }
        this.vfxList.splice(i, 1);
        continue;
      }
      const ratio = v.life / v.maxLife;
      if (v.expandRate > 0) {
        const s = v.mesh.scale.x + v.expandRate * dt;
        v.mesh.scale.setScalar(s);
      }
      if (v.fadeMat) {
        (v.fadeMat as THREE.MeshBasicMaterial).opacity = ratio * 0.85;
      }
    }
  }

  private buildProjectileMesh(visualKind: ProjectileVisualKind, color: number, scale: number): THREE.Object3D {
    const mat = this.getProjMat(color);
    let mesh: THREE.Object3D;
    if (visualKind === 'autocannon' || visualKind === 'gatling') {
      mesh = new THREE.Mesh(this.projTracerGeo, mat);
      mesh.scale.setScalar(scale * (visualKind === 'gatling' ? 1.15 : 1.0));
    } else if (visualKind === 'smg') {
      mesh = new THREE.Mesh(this.projSmgGeo, mat);
      mesh.scale.setScalar(scale);
    } else if (visualKind === 'shotgun') {
      mesh = new THREE.Mesh(this.projPelletGeo, mat);
      mesh.scale.setScalar(scale * 1.15);
    } else if (visualKind === 'sniper') {
      mesh = new THREE.Mesh(this.projSniperGeo, mat);
      mesh.scale.setScalar(scale);
    } else if (visualKind === 'laser') {
      mesh = new THREE.Mesh(this.projLaserGeo, mat);
      mesh.scale.setScalar(scale);
    } else if (visualKind === 'pulse') {
      mesh = new THREE.Mesh(this.projPulseGeo, mat);
      mesh.scale.setScalar(scale);
    } else if (visualKind === 'plasma') {
      const g = new THREE.Group();
      const core = new THREE.Mesh(this.projPlasmaGeo, this.getProjMat(0xffffff));
      core.scale.setScalar(0.55);
      const halo = new THREE.Mesh(
        this.projPlasmaGeo,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72 })
      );
      halo.scale.setScalar(1.35);
      g.add(core, halo);
      g.scale.setScalar(scale);
      mesh = g;
    } else if (visualKind === 'flame') {
      mesh = new THREE.Mesh(this.projFlameGeo, mat);
      mesh.scale.setScalar(scale * 0.85);
    } else if (visualKind === 'grenade') {
      const g = new THREE.Group();
      const shell = new THREE.Mesh(this.projGrenadeGeo, this.getProjMat(0x3a3d38));
      const beacon = new THREE.Mesh(this.projGeo, mat);
      beacon.position.y = 0.24;
      beacon.scale.setScalar(0.85);
      g.add(shell, beacon);
      g.scale.setScalar(scale);
      mesh = g;
    } else if (visualKind === 'heavy_slug') {
      const g = new THREE.Group();
      const rod = new THREE.Mesh(this.projSlugGeo, mat);
      const tip = new THREE.Mesh(this.projPelletGeo, this.getProjMat(0xffffff));
      tip.position.y = 1.2;
      g.add(rod, tip);
      g.scale.setScalar(scale);
      mesh = g;
    } else if (visualKind === 'rail' || visualKind === 'beam') {
      mesh = new THREE.Mesh(this.projRailGeo, mat);
      mesh.scale.setScalar(scale * (visualKind === 'beam' ? 1.35 : 1.0));
    } else if (visualKind === 'rocket' || visualKind === 'missile') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(visualKind === 'rocket' ? this.projRocketGeo : this.projMissileGeo, this.getProjMat(0x525754));
      const flare = new THREE.Mesh(this.projPelletGeo, mat);
      flare.position.y = visualKind === 'rocket' ? -0.78 : -0.62;
      flare.scale.setScalar(1.35);
      g.add(body, flare);
      g.scale.setScalar(scale * 0.76);
      mesh = g;
    } else {
      mesh = new THREE.Mesh(this.projGeo, mat);
      mesh.scale.setScalar(scale * 1.25);
    }
    return mesh;
  }

  private spawnProjectile(opts: {
    x: number;
    y: number;
    z: number;
    dir: THREE.Vector3;
    speed: number;
    fromEnemy: boolean;
    damage: number;
    damageType: DamageType;
    visualKind: ProjectileVisualKind;
    gravity: number;
    drag: number;
    accel: number;
    splashRadius: number;
    homing: boolean;
    pierceFrontArmor: boolean;
    life: number;
    color: number;
    scale: number;
    attacker?: string;
    weapon?: string;
    customMesh?: THREE.Object3D;
    spinSpeed?: number;
    knockback?: number;
  }): void {
    const mesh = opts.customMesh ?? this.buildProjectileMesh(opts.visualKind, opts.color, opts.scale);
    mesh.position.set(opts.x, opts.y, opts.z);
    if (!opts.customMesh) {
      mesh.quaternion.setFromUnitVectors(this.tmpUp, opts.dir);
    }
    this.scene.add(mesh);
    this.projectiles.push({
      x: opts.x,
      y: opts.y,
      z: opts.z,
      vx: opts.dir.x * opts.speed,
      vy: opts.dir.y * opts.speed,
      vz: opts.dir.z * opts.speed,
      fromEnemy: opts.fromEnemy,
      damage: opts.damage,
      damageType: opts.damageType,
      visualKind: opts.visualKind,
      gravity: opts.gravity,
      drag: opts.drag,
      accel: opts.accel,
      splashRadius: opts.splashRadius,
      homing: opts.homing,
      pierceFrontArmor: opts.pierceFrontArmor,
      life: opts.life,
      age: 0,
      trailTimer: 0,
      weavePhase: Math.random() * Math.PI * 2,
      color: opts.color,
      baseScale: opts.scale,
      attacker: opts.attacker,
      weapon: opts.weapon,
      spinSpeed: opts.spinSpeed,
      knockback: opts.knockback,
      mesh,
    });
  }

  private damageEnemy(
    e: EnemyUnit,
    rawDamage: number,
    hitX: number,
    hitZ: number,
    pierceFrontArmor: boolean,
    damageType: DamageType = 'ballistic',
    attacker = '自機',
    weapon?: string,
    hitY?: number,
    isSplash = false
  ): void {
    if (!e.alive) return;
    let dmg = 1;
    if (e.arenaParity) {
      // Arena-only Player-Parity: 4-limb directional/height armor damage using equipped parts' exact defenses
      const ap = e.arenaParity;
      const relY = hitY !== undefined ? hitY - e.y : 3.6;
      const dxH = hitX - e.x;
      const dzH = hitZ - e.z;
      const localX = dxH * Math.cos(e.yaw) - dzH * Math.sin(e.yaw);
      const res = applyArenaParityArmorDamage(ap.armor, ap.stats, rawDamage, damageType, {
        isSplash,
        relY,
        localX,
      });
      if (ap.armor.head <= 0) ap.limbBreaks.head = true;
      if (ap.armor.arms <= 0) ap.limbBreaks.arms = true;
      if (ap.armor.legs <= 0) ap.limbBreaks.legs = true;
      dmg = Math.max(1, Math.round(res.effectiveHpLoss));
      e.hp = Math.max(0, (ap.armor.torso / 100) * e.maxHp);
    } else {
      // Apply enemy's 5-type defense parameter + pilot armorHandling/trait damage mitigation
      const defVal = e.defense[damageType] ?? 100;
      dmg = Math.max(1, Math.round(rawDamage * (100 / defVal) * e.pilotBonuses.incomingDamageMult));

      // Heavy-Armored Walker directional front armor against non-piercing ballistic fire!
      if (e.role === 'heavy' && !pierceFrontArmor && damageType === 'ballistic') {
        const toHitX = hitX - e.x;
        const toHitZ = hitZ - e.z;
        const len = Math.hypot(toHitX, toHitZ) || 1;
        const fwdX = -Math.sin(e.yaw);
        const fwdZ = -Math.cos(e.yaw);
        const dot = (toHitX / len) * fwdX + (toHitZ / len) * fwdZ;
        if (dot > 0.45) {
          dmg = Math.max(1, Math.round(dmg * 0.65));
        }
      }
      e.hp -= dmg;
    }
    e.recentDamage += dmg;
    if (attacker.startsWith('味方:') || attacker.startsWith('僚機:')) {
      this.debugDamageDealtAlly += dmg;
    } else {
      this.debugDamageDealtPlayer += dmg;
    }
    e.alerted = true;
    const isKill = e.hp <= 0;
    const weaponTag = weapon ? `${weapon}/${damageType}` : damageType;
    if (isDebugMode() && !isKill) {
      debugLog(
        'COMBAT',
        `敵被弾: 敵#${e.id}(${e.pilotCallsign || e.role}) ← ${attacker} [${weaponTag}] raw=${Math.round(rawDamage)}→実=${dmg} 残HP:${Math.max(0, Math.round(e.hp))}/${e.maxHp}`,
        this.elapsedSec
      );
    }
    this.hitMarkerTimer = isKill ? 0.34 : 0.18;
    this.hitMarkerKill = isKill || (this.hitMarkerKill && this.hitMarkerTimer > 0.15);
    const pPos = this.getPlayerPos();
    e.lastKnownX = pPos.x;
    e.lastKnownZ = pPos.z;
    e.hasLastKnown = true;
    e.investigateTimer = 10;

    // Trigger visible mechanical flinch/stagger on heavy or explosive/blunt hits
    const flinchThreshold = e.role === 'heavy' ? 18 : 10;
    if (dmg >= flinchThreshold || damageType === 'explosive' || damageType === 'blunt') {
      const toHitX = hitX - e.x;
      const toHitZ = hitZ - e.z;
      const hLen = Math.hypot(toHitX, toHitZ) || 1;
      const cosM = Math.cos(e.moveYaw);
      const sinM = Math.sin(e.moveYaw);
      const localX = (toHitX / hLen) * cosM - (toHitZ / hLen) * sinM;
      const localZ = (toHitX / hLen) * -sinM + (toHitZ / hLen) * -cosM;
      const flinchAmt = Math.min(1.0, (dmg / (e.role === 'heavy' ? 48 : 26)) * (damageType === 'explosive' || damageType === 'blunt' ? 1.35 : 1.0));
      triggerWalkerFlinch(e.rig, flinchAmt, -localX, -localZ);
    }

    this.audio.playMetalImpact(e.role === 'heavy' || damageType === 'blunt', damageType);
    const sparkCol =
      damageType === 'laser'
        ? 0x67f0ff
        : damageType === 'explosive'
        ? 0xff6230
        : damageType === 'piercing'
        ? 0xffe484
        : damageType === 'blunt'
        ? 0xff9d42
        : 0xffaa44;
    this.spawnSparks(hitX, e.y + (e.role === 'tank' ? 2.0 : 3.6), hitZ, sparkCol, 7);
    e.hpBarMesh.scale.x = Math.max(0.01, e.hp / e.maxHp);

    const isStoryModeCombat = this.getActiveBattleMode() === 'story';
    const variant = e.variantId ? getEnemyVariant(e.variantId) : undefined;
    if (isStoryModeCombat && variant?.spotDialogue && !e.spotAnnounced && !e.suppressVariantDialogue && e.hp > 0) {
      e.spotAnnounced = true;
      this.emitStoryRadio(variant.spotDialogue.speaker, variant.spotDialogue.text, undefined, variant.spotDialogue.voiceId);
    } else if (
      (e.isAce || e.tier === 'ace') &&
      e.spotAnnounced &&
      e.hp > 0 &&
      e.hp / e.maxHp <= 0.65 &&
      !this.aceEngageTriggeredIds.has(e.id)
    ) {
      this.aceEngageTriggeredIds.add(e.id);
      this.tryEmitCombatRadio('ace_engage', { preferredGender: e.pilotGender });
    }

    if (e.hp <= 0) {
      e.alive = false;
      this.kills++;
      this.killStreakCount++;
      this.killStreakWindowTimer = 9.0;
      if (e.isAce || e.tier === 'ace') {
        this.aceKills++;
        this.aceDefeated = true;
      } else if (e.tier === 'elite' || e.role === 'heavy') {
        this.eliteKills++;
      }
      this.raiseAlert(e.role === 'heavy' || e.isAce ? 18 : e.role === 'tank' ? 8 : 11);
      const baseBounty = (e.role === 'heavy' ? 180 : e.role === 'tank' ? 70 : 90) + (variant?.bountyBonus ?? 0);
      const bounty = Math.round(baseBounty * this.prepBountyMult);
      this.lootValue += bounty;
      if (isDebugMode()) {
        const rankTag = e.isAce || e.tier === 'ace' ? ' [エース]' : e.tier === 'elite' ? ' [精鋭]' : '';
        debugLog(
          'COMBAT',
          `敵撃破: 敵#${e.id}(${e.pilotCallsign || e.role})${rankTag} ← ${attacker} [${weaponTag}] 致死ダメ=${dmg} 報奨+${bounty}CR (累計撃破:${this.kills})`,
          this.elapsedSec
        );
      }
      const salvageId =
        variant?.guaranteedDropPartId ??
        (e.role === 'heavy' ? 'salvage_core' : pickSalvageDropForEnemyKill());
      if (isStoryModeCombat) {
        this.missionSalvage.push(salvageId);
      }
      const partName = getPartById(salvageId)?.name ?? '回収部品';

      if (
        isStoryModeCombat &&
        this.prepEnemyDropBonusChance > 0 &&
        e.carriedLootValue <= 0 &&
        e.carriedParts.length === 0 &&
        Math.random() < this.prepEnemyDropBonusChance
      ) {
        e.carriedLootValue = e.role === 'heavy' || e.isAce ? 260 : 160;
        e.carriedParts.push(pickSalvageDropForEnemyKill());
      }

      const droppedHaul =
        isStoryModeCombat && (e.carriedLootValue > 0 || e.carriedIntel > 0 || e.carriedParts.length > 0);
      if (droppedHaul) {
        this.spawnEnemyDropCrate(e);
      }

      // Remove intact dead unit completely so it's never confused with a living enemy,
      // and blast charred detached parts across the battlefield using Rapier3D physics!
      this.scene.remove(e.rig.root);
      const tintByRole: Record<EnemyRole, number> = {
        trooper: 0x4b4844,
        recon: 0x4e5e68,
        sniper: 0x3b443a,
        artillery: 0x615238,
        bruiser: 0x663430,
        heavy: 0x323338,
        tank: 0x525846,
      };
      this.spawnWalkerDebris(
        e.x,
        e.y,
        e.z,
        variant?.armorTint ?? tintByRole[e.role],
        e.role === 'heavy' || Boolean(e.isAce),
        e.role === 'tank'
      );
      this.audio.playExplosion(e.role === 'heavy' || e.isAce ? 1.38 : 1.08);
      this.spawnBlastEffect(
        e.x,
        e.y + (e.role === 'tank' ? 1.8 : 3.2),
        e.z,
        e.role === 'heavy' || e.isAce ? 6.5 : e.role === 'tank' ? 5.2 : 4.6,
        'explosive'
      );

      const pPosKill = this.getPlayerPos();
      const killDist = Math.hypot(e.x - pPosKill.x, e.z - pPosKill.z);
      if (killDist < 36) {
        this.camShake = Math.max(this.camShake, (1 - killDist / 36) * (e.role === 'heavy' || e.isAce ? 0.55 : 0.32));
      }

      if (e.suppressVariantDialogue || !isStoryModeCombat) {
        // Survival bosses handle their own unique voiced defeat line via activePlugin.onEnemyKilled
      } else if (variant?.defeatDialogue) {
        this.emitStoryRadio(
          variant.defeatDialogue.speaker,
          `${variant.defeatDialogue.text}（+${bounty} CR /『${partName}』獲得）`,
          variant.defeatDialogue.text,
          variant.defeatDialogue.voiceId
        );
      } else {
        const shouldEject = e.role === 'tank' ? false : Math.random() < 0.48;
        let streakSpoken = false;
        if (this.killStreakCount >= 3 && !droppedHaul) {
          streakSpoken = this.tryEmitCombatRadio(
            'multikill',
            {},
            `（${this.killStreakCount}連続撃破 / +${bounty} CR）`
          );
          if (streakSpoken) {
            this.killStreakCount = 0;
          }
        }
        if (shouldEject) {
          const ejectVoice = this.audio.playRadioVoice('eject', e.pilotGender);
          this.spawnEnemyPilot(e.x, e.z, e.y, ejectVoice.text, e.pilotGender, e.pilotCallsign);
          if (droppedHaul) {
            this.hud.setRadioMessage(
              `${ejectVoice.text} / 副操縦士「敵スカベンジャー(${e.pilotCallsign})撃破＆緊急脱出！ 奪取物資クレート(${e.carriedLootValue} CR)もドロップ――[E]で回収せよ！」`
            );
          }
        } else {
          const deathVoice = this.audio.playRadioVoice('death', e.pilotGender);
          if (droppedHaul) {
            this.hud.setRadioMessage(
              `${deathVoice.text} / 副操縦士「敵スカベンジャー(${e.pilotCallsign})撃破！ 奪取物資クレート(${e.carriedLootValue} CR)をドロップ――[E]で回収せよ！」`
            );
          } else if (!streakSpoken) {
            const label =
              e.customLabel ?? (e.role === 'heavy' ? '重装甲型ウォーカー' : e.role === 'tank' ? '戦車' : '敵ウォーカー');
            this.hud.setRadioMessage(`${deathVoice.text} / ${label}撃破 (+${bounty} CR /『${partName}』)`);
          }
        }
      }
      if (this.activePlugin?.onEnemyKilled) {
        this.activePlugin.onEnemyKilled(this.createPluginContext(), {
          role: e.role,
          isAce: Boolean(e.isAce),
        });
      }
    }
  }

  private spawnBlastEffect(
    x: number,
    y: number,
    z: number,
    blastRadius: number,
    damageType: DamageType = 'explosive'
  ): void {
    const r = Math.max(1.4, blastRadius);
    const by = Math.max(0.65, y);
    const primaryCol = damageType === 'laser' ? 0xc05cff : damageType === 'blunt' ? 0xffb347 : 0xff6b2b;
    const coreCol = damageType === 'laser' ? 0xf2d4ff : 0xfff0b0;
    const highLoad = this.particles.length >= MercenaryGame.HIGH_LOAD_PARTICLES || this.vfxList.length >= 60;

    // 1) Blinding inner fireball core
    const coreMat = new THREE.MeshBasicMaterial({ color: coreCol, transparent: true, opacity: 0.94 });
    const coreMesh = new THREE.Mesh(this.shockwaveGeo, coreMat);
    coreMesh.position.set(x, by, z);
    coreMesh.scale.setScalar(0.35);
    this.scene.add(coreMesh);
    this.pushVfx({ mesh: coreMesh, life: 0.24, maxLife: 0.24, expandRate: r * 2.85, fadeMat: coreMat });

    // 2) Main blast dome expanding to match full blastRadius
    const domeMat = new THREE.MeshBasicMaterial({ color: primaryCol, transparent: true, opacity: 0.58 });
    const domeMesh = new THREE.Mesh(this.shockwaveGeo, domeMat);
    domeMesh.position.set(x, by, z);
    domeMesh.scale.setScalar(0.45);
    this.scene.add(domeMesh);
    this.pushVfx({ mesh: domeMesh, life: 0.40, maxLife: 0.40, expandRate: r * 2.65, fadeMat: domeMat });

    // 3) Ground / equatorial shockwave ring scaled to exact blastRadius (railRingGeo outer radius = 0.65)
    const ringMat = new THREE.MeshBasicMaterial({ color: primaryCol, transparent: true, opacity: 0.88 });
    const ringMesh = new THREE.Mesh(this.railRingGeo, ringMat);
    ringMesh.position.set(x, by, z);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.scale.setScalar(0.5);
    this.scene.add(ringMesh);
    this.pushVfx({ mesh: ringMesh, life: 0.44, maxLife: 0.44, expandRate: (r / 0.65) * 2.35, fadeMat: ringMat });

    // 3b) Secondary upper pressure ring for large explosions (r >= 6.5m)
    if (r >= 6.5 && !highLoad) {
      const outerRingMat = new THREE.MeshBasicMaterial({ color: coreCol, transparent: true, opacity: 0.62 });
      const outerRing = new THREE.Mesh(this.railRingGeo, outerRingMat);
      outerRing.position.set(x, by + 0.45, z);
      outerRing.rotation.x = Math.PI / 2;
      outerRing.scale.setScalar(0.35);
      this.scene.add(outerRing);
      this.pushVfx({ mesh: outerRing, life: 0.50, maxLife: 0.50, expandRate: (r / 0.65) * 2.15, fadeMat: outerRingMat });
    }

    // 4) Expanding blast smoke plume puffs scaled to blastRadius
    const basePuffs = Math.min(7, Math.max(2, Math.round(r * 0.72)));
    const puffCount = highLoad ? Math.max(1, Math.floor(basePuffs * 0.5)) : basePuffs;
    for (let i = 0; i < puffCount; i++) {
      const ang = (i / puffCount) * Math.PI * 2 + Math.random() * 0.8;
      const off = r * (0.20 + Math.random() * 0.30);
      const smokeMat = new THREE.MeshBasicMaterial({
        color: damageType === 'laser' ? 0x4b2a66 : 0x352c26,
        transparent: true,
        opacity: 0.54,
      });
      const puff = new THREE.Mesh(this.shockwaveGeo, smokeMat);
      puff.position.set(x + Math.cos(ang) * off, by + 0.35 + Math.random() * (r * 0.32), z + Math.sin(ang) * off);
      puff.scale.setScalar(0.45 + r * 0.16);
      this.scene.add(puff);
      this.pushVfx({
        mesh: puff,
        life: 0.62 + Math.random() * 0.26,
        maxLife: 0.88,
        expandRate: r * 1.12,
        fadeMat: smokeMat,
      });
    }

    // 5) Scaled sparks/debris burst + proximity camera shake
    const sparkCount = Math.min(34, Math.max(10, Math.round(8 + r * 2.6)));
    this.spawnSparks(x, by, z, primaryCol, sparkCount);
    const pPos = this.getPlayerPos();
    const dist = Math.hypot(x - pPos.x, z - pPos.z);
    const shakeRange = 22 + r * 5.0;
    if (dist < shakeRange) {
      const shake = (1 - dist / shakeRange) * Math.min(0.68, 0.15 + r * 0.055);
      this.camShake = Math.max(this.camShake, shake);
    }
  }

  private applySplashExplosion(
    x: number,
    y: number,
    z: number,
    blastRadius: number,
    damage: number,
    fromEnemy: boolean,
    damageType: DamageType = 'explosive',
    opts: { directEnemyId?: number; directFriendly?: 'lead' | 'wingman' | 'pilot'; attacker?: string; weapon?: string } = {}
  ): void {
    const r = Math.max(1.2, blastRadius);
    this.audio.playExplosion(Math.max(0.8, Math.min(1.65, r / 4.4)), damageType);
    this.spawnBlastEffect(x, y, z, r, damageType);

    const calcFalloff = (effectiveDist: number, isDirect: boolean): number => {
      if (isDirect || effectiveDist <= 0.65) return 1.0;
      const t = Math.min(1, effectiveDist / r);
      // Direct hit = 100%, smooth curved decay down to 20% at the outer edge of blastRadius
      return 0.20 + 0.80 * Math.pow(1 - t, 1.45);
    };

    const splashAttacker = opts.attacker ?? (fromEnemy ? '敵機' : '自機');
    const splashWeapon = opts.weapon ? `${opts.weapon}(爆風)` : '爆発';

    if (!fromEnemy) {
      const existingPilots = this.enemyPilots.filter((ep) => ep.alive && ep.invulnTimer <= 0);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const bodyR = e.role === 'heavy' ? 2.45 : e.role === 'bruiser' ? 2.15 : 1.95;
        const d3 = Math.hypot(e.x - x, (e.y + 3.0) - y, e.z - z);
        const effD = Math.max(0, d3 - bodyR);
        const isDirect = opts.directEnemyId === e.id;
        if (isDirect || effD <= r) {
          const falloff = calcFalloff(effD, isDirect);
          this.damageEnemy(
            e,
            Math.max(1, Math.round(damage * falloff)),
            x,
            z,
            true,
            damageType,
            splashAttacker,
            isDirect ? (opts.weapon ?? '爆発') : splashWeapon,
            y,
            !isDirect
          );
        }
      }
      for (const dtTarget of this.destructibleTargets) {
        if (!dtTarget.alive) continue;
        const d3 = Math.hypot(dtTarget.x - x, (dtTarget.y + 4.0) - y, dtTarget.z - z);
        const effD = Math.max(0, d3 - dtTarget.radius);
        if (effD <= r) {
          const falloff = calcFalloff(effD, false);
          this.damageDestructibleTarget(dtTarget, Math.max(1, Math.round(damage * falloff)), x, z);
        }
      }
      for (const ep of existingPilots) {
        if (!ep.alive) continue;
        const d3 = Math.hypot(ep.x - x, (ep.y + 1.0) - y, ep.z - z);
        if (d3 <= r) {
          this.killEnemyPilot(ep, false);
        }
      }
    } else {
      if (this.defenseTarget && this.defenseTarget.alive) {
        const def = this.defenseTarget;
        const dDef = Math.max(0, Math.hypot(def.x - x, (def.y + 2.8) - y, def.z - z) - def.radius);
        if (dDef <= r) {
          const falloff = calcFalloff(dDef, false);
          this.damageDefenseTarget(Math.max(1, Math.round(damage * falloff * 0.75)), x, z);
        }
      }
      if (this.activeUnit === 'pilot') {
        const dP = Math.hypot(this.pilot.x - x, (this.pilot.y + 1.0) - y, this.pilot.z - z);
        if (opts.directFriendly === 'pilot' || dP <= r) {
          const falloff = calcFalloff(dP, opts.directFriendly === 'pilot');
          this.applyHitToFriendly('pilot', Math.max(1, Math.round(damage * falloff)), damageType, {
            isSplash: opts.directFriendly !== 'pilot',
            hitX: x,
            hitY: y,
            hitZ: z,
            weaponKind: 'explosion',
            attacker: splashAttacker,
            weapon: opts.directFriendly === 'pilot' ? (opts.weapon ?? '爆発') : splashWeapon,
          });
        }
      }
      if (this.lead.alive) {
        const dL = Math.max(0, Math.hypot(this.lead.x - x, (this.lead.y + 3.0) - y, this.lead.z - z) - 2.1);
        const isDirect = opts.directFriendly === 'lead';
        if (isDirect || dL <= r) {
          const falloff = calcFalloff(dL, isDirect);
          this.applyHitToFriendly('lead', Math.max(1, Math.round(damage * falloff)), damageType, {
            isSplash: !isDirect,
            hitX: x,
            hitY: y,
            hitZ: z,
            weaponKind: 'explosion',
            attacker: splashAttacker,
            weapon: isDirect ? (opts.weapon ?? '爆発') : splashWeapon,
          });
        }
      }
      if (this.wingman.alive) {
        const dW = Math.max(0, Math.hypot(this.wingman.x - x, (this.wingman.y + 3.0) - y, this.wingman.z - z) - 2.1);
        const isDirect = opts.directFriendly === 'wingman';
        if (isDirect || dW <= r) {
          const falloff = calcFalloff(dW, isDirect);
          this.applyHitToFriendly('wingman', Math.max(1, Math.round(damage * falloff)), damageType, {
            isSplash: !isDirect,
            hitX: x,
            hitY: y,
            hitZ: z,
            weaponKind: 'explosion',
            attacker: splashAttacker,
            weapon: isDirect ? (opts.weapon ?? '爆発') : splashWeapon,
          });
        }
      }
      for (const a of this.allyUnits) {
        if (!a.alive || a.evacuated) continue;
        const dA = Math.max(0, Math.hypot(a.x - x, (a.y + 3.0) - y, a.z - z) - 2.3);
        if (dA <= r) {
          const falloff = calcFalloff(dA, false);
          this.damageAllyUnit(a, Math.max(1, Math.round(damage * falloff)), x, z, splashAttacker, splashWeapon);
        }
      }
    }
  }

  private segmentCylinderHitT(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cyMin: number,
    cyMax: number,
    cz: number,
    radius: number
  ): number | null {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;

    let tyMin = 0;
    let tyMax = 1;
    if (Math.abs(dy) < 1e-6) {
      if (ay < cyMin || ay > cyMax) return null;
    } else {
      const t1 = (cyMin - ay) / dy;
      const t2 = (cyMax - ay) / dy;
      tyMin = Math.max(0, Math.min(t1, t2));
      tyMax = Math.min(1, Math.max(t1, t2));
      if (tyMin > tyMax) return null;
    }

    const ox = ax - cx;
    const oz = az - cz;
    const a = dx * dx + dz * dz;
    const c = ox * ox + oz * oz - radius * radius;
    if (a < 1e-8) {
      return c <= 0 ? tyMin : null;
    }
    const b = 2 * (ox * dx + oz * dz);
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const sqrtD = Math.sqrt(disc);
    const tcMin = (-b - sqrtD) / (2 * a);
    const tcMax = (-b + sqrtD) / (2 * a);

    const tEnter = Math.max(tyMin, tcMin);
    const tExit = Math.min(tyMax, tcMax);
    if (tEnter <= tExit && tExit >= 0 && tEnter <= 1) {
      return Math.max(0, tEnter);
    }
    return null;
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.age += dt;

      // 1) Gravity drop (or negative buoyancy for flame)
      if (p.gravity !== 0) {
        p.vy -= p.gravity * dt;
      }
      // 2) Air drag (shotgun pellets & flame clouds decelerate)
      if (p.drag > 0) {
        const damp = Math.max(0.2, 1 - p.drag * dt);
        p.vx *= damp;
        p.vy *= damp;
        p.vz *= damp;
      }
      // 3) Rocket / missile / rail propellant acceleration (never throttle above cap)
      if (p.accel > 0) {
        const spd = Math.hypot(p.vx, p.vy, p.vz) || 1;
        const maxAccelSpd = p.visualKind === 'rail' || p.visualKind === 'beam' ? 380 : 148;
        if (spd < maxAccelSpd) {
          const nextSpd = Math.min(maxAccelSpd, spd + p.accel * dt);
          const factor = nextSpd / spd;
          p.vx *= factor;
          p.vy *= factor;
          p.vz *= factor;
        }
      }

      // 4) Homing missile curving loft & tracking
      if (p.homing && !p.fromEnemy && p.age > 0.14) {
        let bestE: EnemyUnit | null = null;
        let bestD = 96;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - p.x, e.z - p.z);
          if (d < bestD) {
            bestD = d;
            bestE = e;
          }
        }
        if (bestE) {
          const spd = Math.hypot(p.vx, p.vy, p.vz) || 64;
          const aimH = bestE.role === 'tank' ? 2.0 : 3.6;
          const desired = new THREE.Vector3(bestE.x - p.x, bestE.y + aimH - p.y, bestE.z - p.z).normalize();
          const weave = Math.sin(p.age * 11 + p.weavePhase) * 0.12;
          desired.x += -desired.z * weave;
          desired.z += desired.x * weave;
          desired.normalize();
          const cur = new THREE.Vector3(p.vx, p.vy, p.vz).normalize();
          cur.lerp(desired, Math.min(1, dt * 9.5)).normalize();
          p.vx = cur.x * spd;
          p.vy = cur.y * spd;
          p.vz = cur.z * spd;
        }
      }

      // 5) Weapon-specific in-flight visual trails & growth
      if (p.visualKind === 'flame') {
        const grow = p.baseScale * (0.85 + p.age * 3.8);
        p.mesh.scale.setScalar(grow);
        p.trailTimer -= dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = 0.036;
          this.spawnSparks(p.x, p.y, p.z, 0xffaa33, 1);
        }
      } else if (p.visualKind === 'plasma') {
        const pulse = p.baseScale * (0.95 + Math.sin(p.age * 28) * 0.18);
        p.mesh.scale.setScalar(pulse);
        p.trailTimer -= dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = 0.022;
          this.spawnSparks(p.x, p.y, p.z, p.color, 1);
        }
      } else if (
        p.visualKind === 'rocket' ||
        p.visualKind === 'missile' ||
        p.visualKind === 'grenade' ||
        p.visualKind === 'heavy_cannon' ||
        p.visualKind === 'heavy_slug'
      ) {
        p.trailTimer -= dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = p.visualKind === 'missile' ? 0.022 : 0.028;
          const tCol = p.visualKind === 'heavy_slug' ? 0xffc864 : p.visualKind === 'heavy_cannon' ? 0x8a7d72 : 0xd4cfc4;
          this.spawnSparks(p.x, p.y, p.z, tCol, 1);
        }
      }

      const ox = p.x;
      const oy = p.y;
      const oz = p.z;
      const nx = ox + p.vx * dt;
      const ny = oy + p.vy * dt;
      const nz = oz + p.vz * dt;

      // Swept collision detection between (ox, oy, oz) and (nx, ny, nz) to prevent high-speed tunneling
      let bestT = 2.0;
      let hitKind: 'none' | 'expire' | 'ground' | 'wall' | 'enemy' | 'destructible' | 'enemyPilot' | 'defense' | 'friendly' | 'allyUnit' = 'none';
      let hitEnemy: EnemyUnit | null = null;
      let hitDestructible: DestructibleTarget | null = null;
      let hitEnemyPilot: EnemyPilot | null = null;
      let hitFriendlyKind: 'lead' | 'wingman' | 'pilot' | null = null;
      let hitAllyUnit: AllySquadUnit | null = null;

      if (ny < 0.1) {
        const gT = oy > 0.1 && oy !== ny ? Math.max(0, Math.min(1, (0.1 - oy) / (ny - oy))) : 0;
        if (gT < bestT) {
          bestT = gT;
          hitKind = 'ground';
        }
      }

      const wallT = segmentColliderHitT(ox, oy, oz, nx, ny, nz, this.world.colliders);
      if (wallT !== null && wallT < bestT) {
        bestT = wallT;
        hitKind = 'wall';
      }

      if (!p.fromEnemy) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const hitR = e.role === 'heavy' ? 3.5 : e.role === 'tank' ? 3.2 : e.role === 'bruiser' ? 3.0 : 2.75;
          const hitH = e.role === 'heavy' ? 8.4 : e.role === 'tank' ? 4.4 : 7.1;
          const t = this.segmentCylinderHitT(ox, oy, oz, nx, ny, nz, e.x, e.y - 0.35, e.y + hitH, e.z, hitR);
          if (t !== null && t < bestT) {
            bestT = t;
            hitKind = 'enemy';
            hitEnemy = e;
          }
        }
        for (const dtTarget of this.destructibleTargets) {
          if (!dtTarget.alive) continue;
          const t = this.segmentCylinderHitT(
            ox, oy, oz, nx, ny, nz,
            dtTarget.x, dtTarget.y - 0.3, dtTarget.y + dtTarget.height, dtTarget.z, dtTarget.radius
          );
          if (t !== null && t < bestT) {
            bestT = t;
            hitKind = 'destructible';
            hitDestructible = dtTarget;
          }
        }
        for (const ep of this.enemyPilots) {
          if (!ep.alive || ep.invulnTimer > 0) continue;
          const t = this.segmentCylinderHitT(
            ox, oy, oz, nx, ny, nz,
            ep.x, ep.y - 0.55, ep.y + 2.55, ep.z, 1.2
          );
          if (t !== null && t < bestT) {
            bestT = t;
            hitKind = 'enemyPilot';
            hitEnemyPilot = ep;
          }
        }
      } else {
        if (this.defenseTarget && this.defenseTarget.alive) {
          const def = this.defenseTarget;
          const t = this.segmentCylinderHitT(
            ox, oy, oz, nx, ny, nz,
            def.x, def.y - 0.3, def.y + def.height, def.z, def.radius
          );
          if (t !== null && t < bestT) {
            bestT = t;
            hitKind = 'defense';
          }
        }
        const targets: Array<{ kind: 'lead' | 'wingman' | 'pilot'; x: number; y: number; z: number; r: number; h: number }> = [];
        if (this.activeUnit === 'pilot') {
          targets.push({ kind: 'pilot', x: this.pilot.x, y: this.pilot.y, z: this.pilot.z, r: 0.9, h: 2.0 });
        }
        if (this.lead.alive) targets.push({ kind: 'lead', x: this.lead.x, y: this.lead.y, z: this.lead.z, r: 2.45, h: 7.1 });
        if (this.wingman.alive) targets.push({ kind: 'wingman', x: this.wingman.x, y: this.wingman.y, z: this.wingman.z, r: 2.45, h: 7.1 });

        for (const tgt of targets) {
          const t = this.segmentCylinderHitT(
            ox, oy, oz, nx, ny, nz,
            tgt.x, tgt.y - 0.3, tgt.y + tgt.h, tgt.z, tgt.r
          );
          if (t !== null && t < bestT) {
            bestT = t;
            hitKind = 'friendly';
            hitFriendlyKind = tgt.kind;
          }
        }
        for (const a of this.allyUnits) {
          if (!a.alive || a.evacuated) continue;
          const hitR = a.role === 'heavy' ? 3.4 : a.isTank ? 3.2 : 2.65;
          const hitH = a.role === 'heavy' ? 8.2 : a.isTank ? 4.4 : 7.0;
          const t = this.segmentCylinderHitT(
            ox, oy, oz, nx, ny, nz,
            a.x, a.y - 0.3, a.y + hitH, a.z, hitR
          );
          if (t !== null && t < bestT) {
            bestT = t;
            hitKind = 'allyUnit';
            hitAllyUnit = a;
          }
        }
      }

      if (!p.fromEnemy && hitKind === 'none' && this.activePlugin?.onProjectileHitCheck) {
        if (this.activePlugin.onProjectileHitCheck(this.createPluginContext(), ox, oy, oz, nx, ny, nz, p.damage)) {
          hitKind = 'expire';
          bestT = 1.0;
        }
      }

      if (hitKind === 'none' && (p.life <= 0 || Math.abs(nx) > this.world.mapLimit || Math.abs(nz) > this.world.mapLimit)) {
        hitKind = 'expire';
        bestT = 1.0;
      }

      if (hitKind !== 'none') {
        const clampedT = Math.max(0, Math.min(1, bestT));
        const hx = ox + (nx - ox) * clampedT;
        const hy = Math.max(0.1, oy + (ny - oy) * clampedT);
        const hz = oz + (nz - oz) * clampedT;
        let directHitHandled = false;

        const pAttacker = p.attacker ?? (p.fromEnemy ? '敵機' : '自機');
        const pWeapon = p.weapon ?? p.visualKind;

        if (hitKind === 'wall') {
          this.spawnImpactVfx(hx, hy, hz, p.visualKind, p.damageType, p.color);
        } else if (hitKind === 'enemy' && hitEnemy) {
          if (p.splashRadius > 0) {
            this.applySplashExplosion(hx, hy, hz, p.splashRadius, p.damage, false, p.damageType, {
              directEnemyId: hitEnemy.id,
              attacker: pAttacker,
              weapon: pWeapon,
            });
            directHitHandled = true;
          } else {
            this.spawnImpactVfx(hx, hy, hz, p.visualKind, p.damageType, p.color);
            this.damageEnemy(hitEnemy, p.damage, hx, hz, p.pierceFrontArmor, p.damageType, pAttacker, pWeapon, hy);
            if (p.knockback && p.knockback > 0) {
              const spdH = Math.hypot(p.vx, p.vz) || 1;
              const kdx = p.vx / spdH;
              const kdz = p.vz / spdH;
              if (hitEnemy.alive) {
                const pushed = resolveCircleAABB(
                  hitEnemy.x + kdx * p.knockback,
                  hitEnemy.z + kdz * p.knockback,
                  2.0,
                  this.world.colliders,
                  this.world.mapLimit
                );
                hitEnemy.x = pushed.x;
                hitEnemy.z = pushed.z;
                hitEnemy.vx += kdx * p.knockback * 2.8;
                hitEnemy.vz += kdz * p.knockback * 2.8;
                // Brief stagger interruption on heavy thrown weapon collision
                hitEnemy.fireCooldown = Math.max(hitEnemy.fireCooldown, 0.65);
                if (hitEnemy.arenaParity) {
                  hitEnemy.arenaParity.handR.fireCooldown = Math.max(hitEnemy.arenaParity.handR.fireCooldown, 0.65);
                  hitEnemy.arenaParity.handL.fireCooldown = Math.max(hitEnemy.arenaParity.handL.fireCooldown, 0.65);
                }
              }
              this.hitStopTimer = Math.max(this.hitStopTimer, 0.062);
              this.spawnShockwave(hx, hy, hz, 4.4, p.color);
              this.spawnSparks(hx, hy, hz, 0xffd27a, 22);
              this.spawnSparks(hx, hy, hz, 0xffffff, 10);
              this.audio.playMeleeImpact('throw');
              this.camShake = Math.max(this.camShake, 0.36);
              this.camFovKick = Math.min(this.camFovKick, -3.6);
            }
          }
        } else if (hitKind === 'destructible' && hitDestructible) {
          if (p.splashRadius > 0) {
            this.applySplashExplosion(hx, hy, hz, p.splashRadius, p.damage, false, p.damageType, {
              attacker: pAttacker,
              weapon: pWeapon,
            });
            directHitHandled = true;
          } else {
            this.spawnImpactVfx(hx, hy, hz, p.visualKind, p.damageType, p.color);
            this.damageDestructibleTarget(hitDestructible, p.damage, hx, hz);
          }
        } else if (hitKind === 'enemyPilot' && hitEnemyPilot) {
          this.killEnemyPilot(hitEnemyPilot, false);
        } else if (hitKind === 'defense') {
          if (p.splashRadius > 0) {
            this.applySplashExplosion(hx, hy, hz, p.splashRadius, p.damage, true, p.damageType, {
              attacker: pAttacker,
              weapon: pWeapon,
            });
            directHitHandled = true;
          } else {
            this.spawnImpactVfx(hx, hy, hz, p.visualKind, p.damageType, p.color);
            this.damageDefenseTarget(Math.max(1, Math.round(p.damage * 0.75)), hx, hz);
          }
        } else if (hitKind === 'allyUnit' && hitAllyUnit) {
          if (p.splashRadius > 0) {
            this.applySplashExplosion(hx, hy, hz, p.splashRadius, p.damage, true, p.damageType, {
              attacker: pAttacker,
              weapon: pWeapon,
            });
            directHitHandled = true;
          } else {
            this.spawnImpactVfx(hx, hy, hz, p.visualKind, p.damageType, p.color);
            this.damageAllyUnit(hitAllyUnit, p.damage, hx, hz, pAttacker, pWeapon);
          }
        } else if (hitKind === 'friendly' && hitFriendlyKind) {
          if (p.splashRadius > 0) {
            this.applySplashExplosion(hx, hy, hz, p.splashRadius, p.damage, true, p.damageType, {
              directFriendly: hitFriendlyKind,
              attacker: pAttacker,
              weapon: pWeapon,
            });
            directHitHandled = true;
          } else {
            this.applyHitToFriendly(hitFriendlyKind, p.damage, p.damageType, {
              hitX: hx,
              hitY: hy,
              hitZ: hz,
              weaponKind: p.visualKind,
              attacker: pAttacker,
              weapon: pWeapon,
            });
            this.spawnImpactVfx(hx, hy, hz, p.visualKind, p.damageType, p.color);
            if (p.knockback && p.knockback > 0) {
              const spdH = Math.hypot(p.vx, p.vz) || 1;
              const kdx = p.vx / spdH;
              const kdz = p.vz / spdH;
              if (hitFriendlyKind === 'lead' || hitFriendlyKind === 'wingman') {
                const fu = hitFriendlyKind === 'lead' ? this.lead : this.wingman;
                fu.vx += kdx * p.knockback * 2.8;
                fu.vz += kdz * p.knockback * 2.8;
              }
              this.hitStopTimer = Math.max(this.hitStopTimer, 0.052);
              this.spawnShockwave(hx, hy, hz, 4.0, p.color);
              this.spawnSparks(hx, hy, hz, 0xffd27a, 20);
              this.spawnSparks(hx, hy, hz, 0xffffff, 8);
              this.audio.playMeleeImpact('throw');
              this.camShake = Math.max(this.camShake, 0.40);
            }
          }
        }

        if (!directHitHandled && p.splashRadius > 0 && hitKind !== 'expire') {
          this.applySplashExplosion(hx, hy, hz, p.splashRadius, p.damage, p.fromEnemy, p.damageType, {
            attacker: pAttacker,
            weapon: pWeapon,
          });
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      } else {
        p.x = nx;
        p.y = ny;
        p.z = nz;
        p.mesh.position.set(nx, ny, nz);
        if (p.spinSpeed && p.spinSpeed > 0) {
          p.mesh.rotation.x += dt * p.spinSpeed;
          p.mesh.rotation.z += dt * (p.spinSpeed * 0.72);
        } else if (p.visualKind === 'grenade') {
          p.mesh.rotation.x += dt * 9;
          p.mesh.rotation.z += dt * 7;
        } else {
          this.tmpDir.set(p.vx, p.vy, p.vz).normalize();
          p.mesh.quaternion.setFromUnitVectors(this.tmpUp, this.tmpDir);
        }
      }
    }
  }

  private triggerDefeatSequence(reason: string): void {
    if (this.defeatSeqTimer > 0 || this.missionClearedAwaitingProceed) return;
    this.defeatSeqTimer = 1.35;
    this.defeatSeqReason = reason;
    this.firingR = false;
    this.firingL = false;
    this.audio.setThrusterActive(false);
    this.audio.playDefeatSequence();
    this.camShake = 1.55;
    this.camTrauma = 1.35;
    this.camKickPitch = -0.22;
    this.camKickRoll = (Math.random() < 0.5 ? -1 : 1) * 0.28;
    this.camFovKick = -7.5;
    const pos = this.getPlayerPos();
    this.spawnShockwave(pos.x, pos.y + 2.2, pos.z, 6.2, 0xff4528);
    this.spawnSparks(pos.x, pos.y + 2.2, pos.z, 0xff6a35, 30);
    this.hud.setRadioMessage('システム「致命的損傷を検知――バイタル信号ロスト……緊急救難ビーコン発信！」');
  }

  private showArmorImpactBanner(text: string, duration: number, isPilot = false): void {
    if (!this.armorWarnEl) return;
    this.armorWarnEl.textContent = text;
    this.armorWarnTimer = Math.max(this.armorWarnTimer, duration);
    this.armorWarnEl.classList.add('active');
    this.armorWarnEl.classList.toggle('pilot-hit', isPilot);
  }

  private spawnPlayerHitVfx(
    sx: number,
    sy: number,
    sz: number,
    unitX: number,
    unitZ: number,
    intensity: number,
    damageType: DamageType,
    isPilot: boolean
  ): void {
    // Outward normal from player center to impact point (for directional spark & armor debris spray)
    let nx = sx - unitX;
    let nz = sz - unitZ;
    const nLen = Math.hypot(nx, nz);
    if (nLen > 0.15) {
      nx /= nLen;
      nz /= nLen;
    } else {
      nx = Math.sin(this.camYaw);
      nz = Math.cos(this.camYaw);
    }

    if (isPilot) {
      // Sharp crimson/amber visceral hit burst on on-foot pilot
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xff322e,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const core = new THREE.Mesh(this.shockwaveGeo, coreMat);
      core.position.set(sx, sy, sz);
      core.scale.setScalar(0.32 + intensity * 0.28);
      this.scene.add(core);
      this.pushVfx({
        mesh: core,
        life: 0.18,
        maxLife: 0.18,
        expandRate: 3.6,
        fadeMat: coreMat,
      });

      const mistMat = this.getProjMat(0xcc1d1f);
      const sparkMat = this.getProjMat(0xff9b52);
      const rawCount = Math.round(10 + intensity * 10);
      const count =
        this.particles.length >= MercenaryGame.HIGH_LOAD_PARTICLES
          ? Math.max(4, Math.ceil(rawCount * 0.5))
          : rawCount;
      if (this.particles.length + count > MercenaryGame.MAX_PARTICLES) {
        this.trimParticlesTo(MercenaryGame.MAX_PARTICLES - count);
      }
      for (let i = 0; i < count; i++) {
        const isMist = i < count * 0.65;
        const m = new THREE.Mesh(this.sparkGeo, isMist ? mistMat : sparkMat);
        m.position.set(sx, sy, sz);
        m.scale.setScalar(isMist ? 0.65 + Math.random() * 0.55 : 0.45);
        this.scene.add(m);
        const spread = 3.5 + Math.random() * 5.5;
        this.particles.push({
          x: sx,
          y: sy,
          z: sz,
          vx: nx * (3.0 + Math.random() * 4.5) + (Math.random() - 0.5) * spread,
          vy: 1.4 + Math.random() * 4.2,
          vz: nz * (3.0 + Math.random() * 4.5) + (Math.random() - 0.5) * spread,
          life: 0.28 + Math.random() * 0.26,
          maxLife: 0.54,
          mesh: m,
        });
      }
      return;
    }

    // Walker hit: hot directional metallic spark cone + scorched armor shards + impact flash sphere + shock ring
    const sparkHex =
      damageType === 'laser' ? 0x67f0ff : damageType === 'explosive' ? 0xff7b2e : 0xffbe52;
    const flashHex =
      damageType === 'laser' ? 0xb4f8ff : damageType === 'explosive' ? 0xff9442 : 0xffe29a;

    // 1. Hot directional impact flash bloom
    const flashMat = new THREE.MeshBasicMaterial({
      color: flashHex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const flashMesh = new THREE.Mesh(this.shockwaveGeo, flashMat);
    flashMesh.position.set(sx, sy, sz);
    flashMesh.scale.setScalar(0.55 + intensity * 0.85);
    this.scene.add(flashMesh);
    this.pushVfx({
      mesh: flashMesh,
      life: 0.14 + intensity * 0.1,
      maxLife: 0.14 + intensity * 0.1,
      expandRate: 5.5 + intensity * 5.0,
      fadeMat: flashMat,
    });

    // 2. Heavy impact shock ring on medium/heavy blows
    if (intensity >= 0.48) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: sparkHex,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.railRingGeo, ringMat);
      ring.position.set(sx, sy, sz);
      ring.lookAt(sx + nx, sy + 0.15, sz + nz);
      ring.scale.setScalar(0.5 + intensity * 0.9);
      this.scene.add(ring);
      this.pushVfx({
        mesh: ring,
        life: 0.22 + intensity * 0.12,
        maxLife: 0.22 + intensity * 0.12,
        expandRate: 7.5 + intensity * 6.0,
        fadeMat: ringMat,
      });
    }

    // 3. Directional high-velocity metallic sparks spraying off armor plating
    const highLoad = this.particles.length >= MercenaryGame.HIGH_LOAD_PARTICLES;
    const sparkMat = this.getProjMat(sparkHex);
    const rawSparkCount = Math.round(12 + intensity * 18);
    const sparkCount = highLoad ? Math.max(5, Math.ceil(rawSparkCount * 0.45)) : rawSparkCount;
    const rawShardCount = Math.round(3 + intensity * 7);
    const shardCount = highLoad ? Math.max(2, Math.ceil(rawShardCount * 0.45)) : rawShardCount;
    if (this.particles.length + sparkCount + shardCount > MercenaryGame.MAX_PARTICLES) {
      this.trimParticlesTo(MercenaryGame.MAX_PARTICLES - (sparkCount + shardCount));
    }
    for (let i = 0; i < sparkCount; i++) {
      const m = new THREE.Mesh(this.sparkGeo, sparkMat);
      m.position.set(sx, sy, sz);
      m.scale.setScalar(0.6 + Math.random() * (0.65 + intensity * 0.5));
      this.scene.add(m);
      const speed = 6.5 + Math.random() * (9.5 + intensity * 7.0);
      this.particles.push({
        x: sx,
        y: sy,
        z: sz,
        vx: nx * speed + (Math.random() - 0.5) * 9.5,
        vy: 2.2 + Math.random() * (6.8 + intensity * 4.2),
        vz: nz * speed + (Math.random() - 0.5) * 9.5,
        life: 0.36 + Math.random() * 0.34,
        maxLife: 0.7,
        mesh: m,
      });
    }

    // 4. Dark scorched armor shard / debris chunks flying off on medium & heavy hits
    const shardMat = this.getProjMat(0x2d312c);
    for (let i = 0; i < shardCount; i++) {
      const m = new THREE.Mesh(this.sparkGeo, shardMat);
      m.position.set(sx, sy, sz);
      m.scale.set(1.1 + Math.random() * 1.1, 0.55 + Math.random() * 0.6, 1.0 + Math.random() * 1.0);
      this.scene.add(m);
      const spd = 4.0 + Math.random() * (6.5 + intensity * 5.0);
      this.particles.push({
        x: sx,
        y: sy,
        z: sz,
        vx: nx * spd + (Math.random() - 0.5) * 7.0,
        vy: 3.4 + Math.random() * (5.5 + intensity * 3.5),
        vz: nz * spd + (Math.random() - 0.5) * 7.0,
        life: 0.52 + Math.random() * 0.38,
        maxLife: 0.9,
        mesh: m,
      });
    }
  }

  private applyHitToFriendly(
    kind: 'lead' | 'wingman' | 'pilot',
    damage: number,
    damageType: DamageType = 'ballistic',
    opts: {
      hitX?: number;
      hitY?: number;
      hitZ?: number;
      forceLegs?: boolean;
      isSplash?: boolean;
      weaponKind?: ProjectileVisualKind | 'melee' | 'explosion' | 'mine';
      attacker?: string;
      weapon?: string;
    } = {}
  ): void {
    if (this.defeatSeqTimer > 0) return;

    const wKind = opts.weaponKind;
    const hitAttacker = opts.attacker ?? '敵機';
    const hitWeapon = opts.weapon ? `${opts.weapon}/${damageType}` : damageType;
    const isHeavyWeapon =
      wKind === 'explosion' ||
      wKind === 'rocket' ||
      wKind === 'missile' ||
      wKind === 'rail' ||
      wKind === 'sniper' ||
      wKind === 'grenade' ||
      wKind === 'melee' ||
      wKind === 'mine' ||
      damageType === 'explosive' ||
      damageType === 'blunt';

    if (kind === 'pilot') {
      if (this.pilot.invulnTimer > 0) return;
      const lethal = damage >= 28 || damageType === 'explosive' || damageType === 'blunt' || wKind === 'melee';
      const hpLoss = lethal ? 100 : 55;
      this.pilot.hp = Math.max(0, this.pilot.hp - hpLoss);
      this.debugDamageTakenPlayer += hpLoss;

      // Compute directional vector relative to camera so pilot flinches away from impact
      let relRight = (Math.random() < 0.5 ? -1 : 1) * 0.7;
      let relFwd = 0.6;
      if (opts.hitX !== undefined && opts.hitZ !== undefined) {
        const dxH = opts.hitX - this.pilot.x;
        const dzH = opts.hitZ - this.pilot.z;
        const hLen = Math.hypot(dxH, dzH);
        if (hLen > 0.15) {
          const worldAngle = Math.atan2(dxH, -dzH);
          const relRad = worldAngle + this.camYaw;
          this.hitDirAngle = (relRad * 180) / Math.PI;
          relRight = Math.sin(relRad);
          relFwd = Math.cos(relRad);
        }
      }

      const pilotIntensity = lethal ? 1.0 : Math.min(0.95, 0.68 + damage / 50);
      // Sharper, more vulnerable camera flinch & crimson red-out vignette on foot
      this.damageFlashIsPilot = true;
      this.damageFlashHeavy = true;
      this.damageFlashMax = 0.78;
      this.damageFlashTimer = Math.max(this.damageFlashTimer, 0.78);
      this.visorChromaTimer = Math.max(this.visorChromaTimer, 0.34);
      this.hitDirIsPilot = true;
      this.hitDirHeavy = true;
      this.hitDirMax = 0.92;
      this.hitDirTimer = Math.max(this.hitDirTimer, 0.92);
      this.crtGlitchTimer = Math.max(this.crtGlitchTimer, 0.32);
      this.crtGlitchHeavy = true;
      this.partHitFlash = { head: 1, arms: 1, torso: 1, legs: 1 };

      // Sharp vulnerable rotational flinch + inward FOV punch + micro hit-stop
      this.camShake = Math.min(1.65, Math.max(this.camShake, 0.72 + pilotIntensity * 0.52));
      this.camTrauma = Math.min(1.35, Math.max(this.camTrauma, 0.78 + pilotIntensity * 0.42));
      this.camKickPitch = Math.max(-0.24, Math.min(0.22, this.camKickPitch - (0.09 + pilotIntensity * 0.08) * (relFwd >= -0.15 ? 1 : -0.75)));
      this.camKickYaw += -Math.sign(relRight || 1) * (0.065 + pilotIntensity * 0.065);
      this.camKickRoll += -Math.sign(relRight || 1) * (0.11 + pilotIntensity * 0.11);
      this.camHitTilt = Math.max(-0.26, Math.min(0.26, -Math.sign(relRight || 1) * (0.08 + pilotIntensity * 0.08)));
      this.camFovKick = Math.min(this.camFovKick, -(4.2 + pilotIntensity * 3.8));
      this.hitStopTimer = Math.max(this.hitStopTimer, lethal ? 0.065 : 0.045);
      this.hitSlowMoTimer = Math.max(this.hitSlowMoTimer, 0.18);

      // Physical 3D stagger on pilot rig & visceral hit burst
      triggerWalkerFlinch(this.pilot.rig, 1.0, -relRight, -relFwd);
      const px = opts.hitX ?? this.pilot.x;
      const py = opts.hitY ?? this.pilot.y + 1.2;
      const pz = opts.hitZ ?? this.pilot.z;
      this.spawnPlayerHitVfx(px, py, pz, this.pilot.x, this.pilot.z, pilotIntensity, damageType, true);
      this.audio.playPlayerHitImpact(0.95, damageType, true);
      this.showArmorImpactBanner('重傷警報 // パイロット被弾！', 1.35, true);

      if (isDebugMode()) {
        debugLog(
          'COMBAT',
          `歩兵被弾: ← ${hitAttacker} [${hitWeapon}] -${hpLoss} (raw=${Math.round(damage)}) 残HP:${Math.round(this.pilot.hp)}`,
          this.elapsedSec
        );
      }
      if (this.pilot.hp <= 0) {
        this.triggerDefeatSequence('歩兵状態での被弾により戦死');
      } else {
        this.pilot.invulnTimer = 0.35;
        const spoken = this.tryEmitCombatRadio('pilot_hurt', { ignoreGlobalCooldown: true });
        if (!spoken) {
          this.hud.setRadioMessage('緊急警告「パイロット負傷！ 次弾命中で戦死する――遮蔽へ退避せよ！」');
        }
      }
      return;
    }

    const u = kind === 'lead' ? this.lead : this.wingman;
    const st = this.getUnitStats(u);
    const isPlayerControlled = this.activeUnit === kind;
    const prevArmor: ArmorParts = { ...u.armor };
    let primaryPart: keyof ArmorParts = 'torso';

    const curMode = this.getActiveBattleMode();
    if (curMode === 'arena' || curMode === 'esports' || curMode === 'esports_world') {
      const relY = opts.hitY !== undefined ? opts.hitY - u.y : undefined;
      const localX =
        opts.hitX !== undefined && opts.hitZ !== undefined
          ? (opts.hitX - u.x) * Math.cos(u.yaw) - (opts.hitZ - u.z) * Math.sin(u.yaw)
          : undefined;
      const res = applyArenaParityArmorDamage(u.armor, st, damage, damageType, {
        hitPart: opts.forceLegs ? 'legs' : undefined,
        isSplash: opts.isSplash || opts.hitY === undefined || opts.hitX === undefined || opts.hitZ === undefined,
        relY,
        localX,
      });
      primaryPart = res.primaryPart;
    } else if (opts.forceLegs) {
      primaryPart = 'legs';
      const legDef = st.legDef[damageType] ?? 100;
      const totalDef = st.totalDef[damageType] ?? 100;
      u.armor.legs = Math.max(0, u.armor.legs - damage * 1.1 * (100 / legDef));
      u.armor.torso = Math.max(0, u.armor.torso - damage * 0.55 * (100 / totalDef));
    } else if (opts.isSplash || opts.hitY === undefined || opts.hitX === undefined || opts.hitZ === undefined) {
      primaryPart = 'torso';
      const totalDef = st.totalDef[damageType] ?? 100;
      const mitigated = damage * (100 / totalDef);
      u.armor.torso = Math.max(0, u.armor.torso - mitigated * 0.65);
      u.armor.legs = Math.max(0, u.armor.legs - mitigated * 0.4);
      u.armor.arms = Math.max(0, u.armor.arms - mitigated * 0.35);
      u.armor.head = Math.max(0, u.armor.head - mitigated * 0.25);
    } else {
      // Spatial hit-part detection scaled to WALKER_SCALE (1.65x)
      const relY = opts.hitY - u.y;
      const dx = opts.hitX - u.x;
      const dz = opts.hitZ - u.z;
      const localX = dx * Math.cos(u.yaw) - dz * Math.sin(u.yaw);

      if (relY >= 5.2) {
        primaryPart = 'head';
        const def = st.headDef[damageType] ?? 100;
        u.armor.head = Math.max(0, u.armor.head - damage * 1.1 * (100 / def));
      } else if (relY <= 2.55) {
        primaryPart = 'legs';
        const def = st.legDef[damageType] ?? 100;
        u.armor.legs = Math.max(0, u.armor.legs - damage * 1.1 * (100 / def));
      } else if (Math.abs(localX) > 1.18) {
        primaryPart = 'arms';
        const def = st.armDef[damageType] ?? 100;
        u.armor.arms = Math.max(0, u.armor.arms - damage * 1.05 * (100 / def));
      } else {
        primaryPart = 'torso';
        const def = st.torsoDef[damageType] ?? 100;
        u.armor.torso = Math.max(0, u.armor.torso - damage * (100 / def));
      }
      u.armor.torso = Math.max(0, u.armor.torso - damage * 0.18 * (100 / (st.totalDef[damageType] ?? 100)));
    }

    // Physical 3D hydraulic flinch on struck friendly walker (both lead & wingman)
    const dxW = (opts.hitX ?? u.x) - u.x;
    const dzW = (opts.hitZ ?? u.z) - u.z;
    const dWLen = Math.hypot(dxW, dzW);
    const hitLocalX = dWLen > 0.15 ? (dxW * Math.cos(u.yaw) - dzW * Math.sin(u.yaw)) / dWLen : 0.4;
    const hitLocalZ = dWLen > 0.15 ? (dxW * Math.sin(u.yaw) + dzW * Math.cos(u.yaw)) / dWLen : -1;
    const weaponMult =
      wKind === 'explosion' || wKind === 'rocket' || wKind === 'rail' || wKind === 'mine'
        ? 1.55
        : wKind === 'melee' || wKind === 'sniper' || wKind === 'missile' || wKind === 'grenade'
        ? 1.4
        : damageType === 'explosive' || damageType === 'blunt'
        ? 1.45
        : damageType === 'laser'
        ? 1.15
        : 0.95;
    const intensity = Math.min(1.0, Math.max(0.28, (damage / 22) * weaponMult));
    triggerWalkerFlinch(u.rig, Math.min(1.0, 0.35 + intensity * 0.7), -hitLocalX, -hitLocalZ);

    if (isPlayerControlled) {
      const heavyHit = isHeavyWeapon || damage >= 18 || intensity >= 0.72;

      // Compute directional hit indicator & camera-relative impact direction
      let relRight = (Math.random() < 0.5 ? -1 : 1) * 0.6;
      let relFwd = 0.7;
      if (opts.hitX !== undefined && opts.hitZ !== undefined) {
        const dxH = opts.hitX - u.x;
        const dzH = opts.hitZ - u.z;
        if (Math.hypot(dxH, dzH) > 0.2) {
          const worldAngle = Math.atan2(dxH, -dzH);
          const relRad = worldAngle + this.camYaw;
          this.hitDirAngle = (relRad * 180) / Math.PI;
          relRight = Math.sin(relRad);
          relFwd = Math.cos(relRad);
        }
      }

      // Scale visor flash, chromatic tear, CRT glitch, and directional hit arc
      this.damageFlashIsPilot = false;
      this.damageFlashHeavy = heavyHit;
      const flashDur = 0.26 + intensity * (heavyHit ? 0.38 : 0.24);
      this.damageFlashMax = Math.max(this.damageFlashMax, flashDur);
      this.damageFlashTimer = Math.max(this.damageFlashTimer, flashDur);

      this.visorChromaTimer = Math.max(this.visorChromaTimer, heavyHit ? 0.24 + intensity * 0.16 : 0.1 + intensity * 0.1);
      this.crtGlitchTimer = Math.max(this.crtGlitchTimer, 0.18 + intensity * (heavyHit ? 0.34 : 0.2));
      if (heavyHit) this.crtGlitchHeavy = true;

      this.hitDirIsPilot = false;
      this.hitDirHeavy = heavyHit;
      const dirDur = 0.58 + intensity * 0.42;
      this.hitDirMax = Math.max(this.hitDirMax, dirDur);
      this.hitDirTimer = Math.max(this.hitDirTimer, dirDur);

      // Highlight struck armor part(s) on HUD bars & wireframe
      if (opts.isSplash) {
        this.partHitFlash.torso = 1.0;
        this.partHitFlash.legs = Math.max(this.partHitFlash.legs, 0.85);
        this.partHitFlash.arms = Math.max(this.partHitFlash.arms, 0.75);
        this.partHitFlash.head = Math.max(this.partHitFlash.head, 0.65);
      } else {
        this.partHitFlash[primaryPart] = 1.0;
        this.partHitFlash.torso = Math.max(this.partHitFlash.torso, 0.5);
      }

      // Heavy directional camera shake, rotational kick (pitch/yaw/roll), FOV punch & camera-lag knockback
      const shakeAdd = 0.38 + intensity * (heavyHit ? 0.95 : 0.62);
      this.camShake = Math.min(1.85, Math.max(this.camShake, shakeAdd));
      this.camTrauma = Math.min(1.4, Math.max(this.camTrauma, 0.42 + intensity * (heavyHit ? 0.82 : 0.52)));

      const pitchDir = relFwd >= -0.2 ? -1 : 0.75; // Front hits snap view up, rear hits jolt forward
      this.camKickPitch = Math.max(
        -0.24,
        Math.min(0.2, this.camKickPitch + pitchDir * (0.036 + intensity * (heavyHit ? 0.095 : 0.055)))
      );
      const sideSign = Math.abs(relRight) > 0.18 ? -Math.sign(relRight) : Math.random() < 0.5 ? -1 : 1;
      this.camKickYaw = Math.max(
        -0.16,
        Math.min(0.16, this.camKickYaw + sideSign * (0.02 + intensity * (heavyHit ? 0.068 : 0.035)))
      );
      this.camKickRoll = Math.max(
        -0.26,
        Math.min(0.26, this.camKickRoll + sideSign * (0.045 + intensity * (heavyHit ? 0.135 : 0.075)))
      );
      if (heavyHit) {
        this.camHitTilt = Math.max(-0.18, Math.min(0.18, sideSign * (0.045 + intensity * 0.065)));
      }

      // Punchy FOV kick: heavy hits compress FOV sharply for visceral impact weight
      const fovPunch = -(1.8 + intensity * (heavyHit ? 5.6 : 2.6));
      this.camFovKick = Math.max(-8.5, Math.min(this.camFovKick, fovPunch));

      // Directional camera-lag knockback impulse (pushed slightly opposite impact)
      if (dWLen > 0.15) {
        const lagAmp = (heavyHit ? 0.72 : 0.32) * intensity;
        this.camLagOffset.x = Math.max(-1.1, Math.min(1.1, this.camLagOffset.x - (dxW / dWLen) * lagAmp));
        this.camLagOffset.y = Math.max(-0.55, Math.min(0.55, this.camLagOffset.y - (heavyHit ? 0.24 : 0.1) * intensity));
        this.camLagOffset.z = Math.max(-1.1, Math.min(1.1, this.camLagOffset.z - (dzW / dWLen) * lagAmp));
      }

      // Brief, punchy hit-stop + micro-time-dilation on heavy blows (controls/camera stay live!)
      if (heavyHit) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.032 + intensity * 0.028);
        this.hitSlowMoTimer = Math.max(this.hitSlowMoTimer, 0.12 + intensity * 0.08);
      }

      // 3D directional metallic sparks, armor shards, impact flash & heavy cockpit audio
      const sx = opts.hitX ?? u.x;
      const sy = opts.hitY ?? u.y + 3.8;
      const sz = opts.hitZ ?? u.z;
      this.spawnPlayerHitVfx(sx, sy, sz, u.x, u.z, intensity, damageType, false);
      this.audio.playPlayerHitImpact(intensity, damageType, false, {
        weaponKind: wKind,
        part: primaryPart,
        damage,
      });

      // Armor impact banner on heavy hits
      const partLabelMap: Record<keyof ArmorParts, string> = {
        head: '頭部センサー',
        arms: '腕部装甲',
        torso: '胴体装甲',
        legs: '脚部駆動系',
      };
      const rawPartLoss = Math.max(0, prevArmor[primaryPart] - u.armor[primaryPart]);
      const rawTorsoLoss = Math.max(0, prevArmor.torso - u.armor.torso);
      const partDelta = rawPartLoss > 0.05 ? Math.max(1, Math.round(rawPartLoss)) : 0;
      const torsoDelta = rawTorsoLoss > 0.05 ? Math.max(1, Math.round(rawTorsoLoss)) : 0;
      const penetratedToTorso = primaryPart !== 'torso' && prevArmor[primaryPart] <= 0;
      const loggedDelta = penetratedToTorso ? torsoDelta : partDelta;
      this.debugDamageTakenPlayer += Math.max(partDelta, torsoDelta);
      if (isDebugMode()) {
        const partTag = penetratedToTorso
          ? `${partLabelMap[primaryPart]}(大破→胴貫通)`
          : partLabelMap[primaryPart];
        debugLog(
          'COMBAT',
          `自機被弾: ${u.name} ← ${hitAttacker} [${hitWeapon}] [${partTag}] -${loggedDelta} (raw=${Math.round(damage)}) 胴:${Math.round(u.armor.torso)}%`,
          this.elapsedSec
        );
      }
      if (heavyHit) {
        this.showArmorImpactBanner(`被弾衝撃 // ${partLabelMap[primaryPart]} 損傷`, 0.95, false);
      }

      // Critical part damage / destruction alerts
      let criticalRadioFired = false;
      const checkCritical = (part: keyof ArmorParts, label: string, cat: RadioChatterCategory) => {
        if ((prevArmor[part] >= 30 && u.armor[part] < 30) || (prevArmor[part] > 0 && u.armor[part] <= 0)) {
          this.audio.playPartCriticalAlarm();
          this.audio.playPartDamageAlert(part, u.armor[part] <= 0);
          this.crtGlitchTimer = Math.max(this.crtGlitchTimer, 0.62);
          this.crtGlitchHeavy = true;
          this.visorChromaTimer = Math.max(this.visorChromaTimer, 0.42);
          this.camTrauma = Math.min(1.4, Math.max(this.camTrauma, 1.05));
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.055);
          this.partHitFlash[part] = 1.0;
          this.spawnPlayerHitVfx(u.x, u.y + 3.8, u.z, u.x, u.z, 1.0, 'explosive', false);
          const isDestroyed = u.armor[part] <= 0;
          const status = isDestroyed ? '大破' : '限界接近';
          if (isDebugMode()) {
            debugLog('WARN', `部位損傷警報: ${u.name} ${label} ${status} (残${Math.round(u.armor[part])}%)`, this.elapsedSec);
          }
          this.showArmorImpactBanner(`警告 // ${label} ${status}！`, 1.65, false);
          const spoken = this.tryEmitCombatRadio(cat, {
            priority: isDestroyed ? 'critical' : 'high',
            ignoreGlobalCooldown: true,
          });
          if (spoken) {
            criticalRadioFired = true;
          } else {
            this.hud.setRadioMessage(`警報「${label}が${status}！ 機体損傷に注意せよ！」`);
          }
        }
      };
      checkCritical('legs', '脚部駆動系', 'part_legs');
      checkCritical('arms', '腕部火器管制', 'part_arms');
      checkCritical('head', '頭部センサー', 'part_head');
      if (prevArmor.torso >= 28 && u.armor.torso < 28 && u.armor.torso > 0) {
        this.audio.playPartCriticalAlarm();
        this.audio.playPartDamageAlert('torso', false);
        this.crtGlitchTimer = Math.max(this.crtGlitchTimer, 0.72);
        this.crtGlitchHeavy = true;
        this.visorChromaTimer = Math.max(this.visorChromaTimer, 0.48);
        this.showArmorImpactBanner('緊急警告 // 胴体装甲限界！ 緊急脱出準備！', 1.9, false);
        criticalRadioFired = true;
        if (this.getActiveBattleMode() === 'story' && !this.storyLowArmorTriggered) {
          this.storyLowArmorTriggered = true;
          const chLow = getChapterByMapId(this.currentMapId);
          this.emitStoryRadio(chLow.radioLowArmor.speaker, chLow.radioLowArmor.text, undefined, chLow.radioLowArmor.voiceId);
        } else if (!this.tryEmitCombatRadio('low_hp', { ignoreGlobalCooldown: true })) {
          this.hud.setRadioMessage('緊急警報「胴体装甲が限界！ [E長押し] で緊急脱出の準備をせよ！」');
        }
      } else if (!criticalRadioFired && u.armor.torso > 0 && u.armor.torso < 28 && prevArmor.torso - u.armor.torso >= 4) {
        criticalRadioFired = this.tryEmitCombatRadio('low_hp');
      } else if (!criticalRadioFired && heavyHit && u.armor.torso > 0) {
        this.tryEmitCombatRadio('heavy_hit');
      }

      if (u.armor.torso <= 0) {
        this.camShake = 1.65;
        this.camTrauma = 1.35;
        this.crtGlitchTimer = 0.85;
        this.crtGlitchHeavy = true;
        this.triggerEmergencyEject('destroyed');
      }
    } else {
      // Non-controlled friendly walker (AI wingman or parked dismounted walker) takes full part-based armor damage
      const sx = opts.hitX ?? u.x;
      const sy = opts.hitY ?? u.y + 3.6;
      const sz = opts.hitZ ?? u.z;
      this.spawnSparks(sx, sy, sz, 0xffaa44, isHeavyWeapon ? 12 : 6);

      const companionId: 'lead' | 'wingman' = this.activeUnit === 'wingman' ? 'lead' : 'wingman';
      if (u.id === companionId) {
        this.wingmanHitFlashTimer = 0.65;
      }

      const isParked = this.dismountedWalkerId === u.id;
      const isSara = u.id === 'wingman';
      const torsoLoss = Math.max(0, prevArmor.torso - u.armor.torso);
      const totalLoss =
        Math.max(0, prevArmor.head - u.armor.head) +
        Math.max(0, prevArmor.arms - u.armor.arms) +
        torsoLoss +
        Math.max(0, prevArmor.legs - u.armor.legs);

      if (!isParked && u.armor.torso > 0) {
        if (u.armor.torso <= 25 && this.allyWarnTier[u.id] < 2) {
          this.allyWarnTier[u.id] = 2;
          this.allyRadioCooldown[u.id] = 10.0;
          this.audio.playPartCriticalAlarm();
          this.tryEmitCombatRadio(isSara ? 'wing_sara_crit' : 'wing_ren_crit', { force: true });
        } else if (u.armor.torso <= 50 && this.allyWarnTier[u.id] < 1) {
          this.allyWarnTier[u.id] = 1;
          this.allyRadioCooldown[u.id] = 9.0;
          this.tryEmitCombatRadio(isSara ? 'wing_sara_half' : 'wing_ren_half', { ignoreGlobalCooldown: true });
        } else if (
          (isHeavyWeapon || torsoLoss >= 12 || totalLoss >= 22) &&
          this.allyRadioCooldown[u.id] <= 0
        ) {
          this.allyRadioCooldown[u.id] = 13.0;
          const cat: RadioChatterCategory =
            u.armor.torso <= 25
              ? isSara
                ? 'wing_sara_crit'
                : 'wing_ren_crit'
              : isSara
              ? 'wing_sara_heavy'
              : 'wing_ren_heavy';
          this.tryEmitCombatRadio(cat);
        }
      }

      if (u.armor.torso <= 0) {
        u.alive = false;
        u.dashing = false;
        u.flying = false;
        u.rig.root.visible = false;
        if (this.dismountedWalkerId === u.id) {
          this.dismountedWalkerId = null;
        }
        this.allyWarnTier[u.id] = 3;
        this.spawnWalkerDebris(u.x, u.y, u.z, 0x455961, false);
        this.spawnShockwave(u.x, u.y + 3.2, u.z, 5.0, 0xff6b35);
        this.spawnSparks(u.x, u.y + 3.4, u.z, 0xff6b35, 22);
        this.audio.playExplosion();
        this.audio.playPartCriticalAlarm();
        if (!isParked) {
          this.tryEmitCombatRadio(isSara ? 'wing_sara_down' : 'wing_ren_down', { force: true });
        } else {
          this.hud.flashRadioAlert('critical');
          this.hud.setRadioMessage(`警告「待機中の ${u.name} が被弾・大破した！」`);
        }
      }
    }
  }

  private updateSmokes(dt: number): void {
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.life -= dt;
      s.mesh.rotation.y += dt * 0.3;
      const scale = 1 + (s.maxLife - s.life) * 0.08;
      s.mesh.scale.set(scale, scale * 0.85, scale);
      s.currentRadius = s.radius * scale;
      s.currentVerticalRadius = s.verticalRadius * scale * 0.85;
      const fade = s.life < 1.5 ? Math.max(0, s.life / 1.5) : 1.0;
      s.coreMat.opacity = 0.82 * fade;
      s.outerMat.opacity = 0.66 * fade;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.coreMat.dispose();
        s.outerMat.dispose();
        this.smokes.splice(i, 1);
      }
    }
  }

  private static readonly MAX_PARTICLES = 180;
  private static readonly HIGH_LOAD_PARTICLES = 110;
  private static readonly MAX_DEBRIS = 26;
  private static readonly MAX_VFX = 90;

  private trimParticlesTo(maxCount: number): void {
    const target = Math.max(0, maxCount);
    while (this.particles.length > target) {
      const oldest = this.particles.shift()!;
      this.scene.remove(oldest.mesh);
    }
  }

  private pushVfx(vfx: TransientVfx): void {
    while (this.vfxList.length >= MercenaryGame.MAX_VFX) {
      const oldest = this.vfxList.shift()!;
      this.scene.remove(oldest.mesh);
      if (oldest.fadeMat) oldest.fadeMat.dispose();
      if (oldest.disposeGeo && (oldest.mesh as THREE.Mesh).geometry) {
        (oldest.mesh as THREE.Mesh).geometry.dispose();
      }
    }
    this.vfxList.push(vfx);
  }

  private spawnSparks(x: number, y: number, z: number, colorHex: number, count: number): void {
    let spawnCount = count;
    if (this.particles.length >= MercenaryGame.HIGH_LOAD_PARTICLES) {
      spawnCount = Math.max(1, Math.ceil(count * 0.45));
    }
    if (this.particles.length + spawnCount > MercenaryGame.MAX_PARTICLES) {
      this.trimParticlesTo(MercenaryGame.MAX_PARTICLES - spawnCount);
    }
    const mat = this.getProjMat(colorHex);
    for (let i = 0; i < spawnCount; i++) {
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 10,
        vy: 2 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 10,
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.7,
        mesh: m,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 14 * dt;
      pt.x += pt.vx * dt;
      pt.y = Math.max(0.05, pt.y + pt.vy * dt);
      pt.z += pt.vz * dt;
      pt.mesh.position.set(pt.x, pt.y, pt.z);
      const s = Math.max(0.01, pt.life / pt.maxLife);
      pt.mesh.scale.setScalar(s);
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private evaluateClearConditions(): {
    allMet: boolean;
    summary: string;
    missionTypeLabel: string;
    items: ObjectiveCheckItem[];
    metricLabel: string;
    metricValue: string;
  } {
    if (this.activePlugin) {
      return this.activePlugin.evaluateObjectives(this.createPluginContext());
    }
    const ch = getChapterByMapId(this.currentMapId);
    const cc = ch.clearCondition;
    const items: ObjectiveCheckItem[] = [];
    let allMet = false;
    let metricLabel = '残存目標';
    let metricValue = '0';

    const aliveEnemies = this.enemies.filter((e) => e.alive).length;
    const totalEnemies = Math.max(1, this.enemies.length);
    const aliveTargets = this.destructibleTargets.filter((t) => t.alive).length;
    const totalTargets = this.destructibleTargets.length;
    const destroyedTargets = totalTargets - aliveTargets;

    if (cc.missionType === 'annihilation') {
      const doneAll = aliveEnemies === 0;
      items.push({
        label: '敵部隊殲滅',
        done: doneAll,
        progressText: `${totalEnemies - aliveEnemies}/${totalEnemies}`,
      });
      if (cc.requireAceDefeat) {
        const aceName = cc.aceLabel ?? '★標的エース';
        items.push({
          label: `${aceName}撃破`,
          done: this.aceDefeated,
          progressText: this.aceDefeated ? '撃破済' : '未撃破',
        });
      }
      metricLabel = '残存敵機';
      metricValue = `${aliveEnemies} / ${totalEnemies}`;
      allMet = doneAll && (!cc.requireAceDefeat || this.aceDefeated);
    } else if (cc.missionType === 'destroy_targets') {
      const doneTargets = totalTargets > 0 && aliveTargets === 0;
      items.push({
        label: '妨害中継塔破壊',
        done: doneTargets,
        progressText: `${destroyedTargets}/${totalTargets}`,
      });
      metricLabel = '破壊目標';
      metricValue = `${destroyedTargets} / ${totalTargets}`;
      allMet = doneTargets;
    } else if (cc.missionType === 'ace_strike') {
      const doneTargets = totalTargets === 0 || aliveTargets === 0;
      if (totalTargets > 0) {
        items.push({
          label: '要塞レーダー中枢破壊',
          done: doneTargets,
          progressText: `${destroyedTargets}/${totalTargets}`,
        });
      }
      const aceName = cc.aceLabel ?? '★標的エース';
      items.push({
        label: `${aceName}撃破`,
        done: this.aceDefeated,
        progressText: this.aceDefeated ? '撃破済' : '未撃破',
      });
      metricLabel = '主要目標';
      metricValue = `${(doneTargets ? 1 : 0) + (this.aceDefeated ? 1 : 0)} / 2`;
      allMet = doneTargets && this.aceDefeated;
    } else if (cc.missionType === 'defense' && this.defenseTarget) {
      const def = this.defenseTarget;
      const hpPct = Math.max(0, Math.round((def.hp / Math.max(1, def.maxHp)) * 100));
      const allWavesDone = def.spawnedWaves.size >= def.totalWaves && aliveEnemies === 0;
      const timeDone = def.timeLeft <= 0;
      const doneDef = def.alive && (timeDone || allWavesDone);
      items.push({
        label: `輸送艇防衛 (WAVE ${def.waveIndex}/${def.totalWaves})`,
        done: doneDef,
        progressText: doneDef ? '防衛完了' : `残${Math.ceil(def.timeLeft)}秒`,
      });
      items.push({
        label: '輸送艇耐久',
        done: def.alive && hpPct > 0,
        progressText: `${hpPct}%`,
      });
      metricLabel = '防衛残り';
      metricValue = `${Math.ceil(def.timeLeft)}s (W${def.waveIndex}/${def.totalWaves})`;
      allMet = doneDef;
    } else if (cc.missionType === 'multi_phase') {
      const p1Done = this.missionPhase >= 2 || (totalTargets > 0 && aliveTargets === 0);
      items.push({
        label: 'PHASE 1: 施設破壊',
        done: p1Done,
        progressText: `${destroyedTargets}/${totalTargets}`,
      });
      const aceName = cc.aceLabel ?? '★宿敵ボス';
      items.push({
        label: `PHASE 2: ${aceName}撃破`,
        done: this.missionPhase >= 2 && this.aceDefeated,
        progressText: this.missionPhase < 2 ? '待機中' : this.aceDefeated ? '撃破済' : '交戦中',
      });
      metricLabel = `PHASE ${this.missionPhase}/2`;
      metricValue = this.missionPhase === 1 ? `目標 ${destroyedTargets}/${totalTargets}` : this.aceDefeated ? '撃破済' : 'ボス交戦';
      allMet = this.missionPhase >= 2 && this.aceDefeated;
    }

    return {
      allMet,
      summary: this.missionPhase >= 2 && cc.phase2Summary ? cc.phase2Summary : cc.summary,
      missionTypeLabel: cc.missionTypeLabel,
      items,
      metricLabel,
      metricValue,
    };
  }

  private isMissionClearProceedHeld(): boolean {
    return (
      this.missionClearPointerHeld ||
      this.keys.has('KeyE') ||
      this.keys.has('Space') ||
      this.keys.has('Enter') ||
      this.keys.has('NumpadEnter') ||
      Boolean(this.gpState?.flightHeld)
    );
  }

  private triggerMissionClear(): void {
    if (this.missionClearedAwaitingProceed || this.missionClearTimer > 0) return;
    const ch = getChapterByMapId(this.currentMapId);
    const modeLabel = this.activePlugin
      ? this.evaluateClearConditions().missionTypeLabel
      : ch.clearCondition.missionTypeLabel;
    this.missionClearedAwaitingProceed = true;
    this.missionClearHoldProgress = 0;
    this.missionClearPointerHeld = false;
    this.missionClearHoldWasActive = false;
    this.missionClearHoldTickAccum = 0;
    this.ejectHoldTimer = 0;
    this.objectiveCompleteAnnounced = true;
    this.phaseBannerText = `MISSION CLEAR // ${modeLabel}・作戦目標達成！`;
    this.phaseBannerTimer = 0;
    this.phaseBannerKind = 'clear';
    this.audio.playExtractStinger(true);
    if (this.activePlugin) {
      if (this.activePlugin.missionClearRadioText) {
        this.hud.setRadioMessage(this.activePlugin.missionClearRadioText);
      } else if (this.activePlugin.modeId === 'survival') {
        this.hud.setRadioMessage('サラ「戦区突破完了！ 全機HP完全回復を手配するよ――[E/Space/クリック長押し]で3択強化フェイズへ進もう！」');
      } else {
        this.hud.setRadioMessage('クロガネ「目標達成を確認！ 周辺掃討完了――[E/Space/クリック長押し]で司令部へ帰還しろ！」');
      }
    } else {
      this.emitStoryRadio(
        ch.radioExtractStart.speaker,
        ch.radioExtractStart.text,
        undefined,
        ch.radioExtractStart.voiceId
      );
    }
  }

  private updateExtraction(dt: number): void {
    // Animate destructible targets & defense transport
    for (const t of this.destructibleTargets) {
      if (!t.alive) continue;
      if (t.spinMesh) t.spinMesh.rotation.y += dt * (t.kind === 'reactor' ? 1.8 : 1.1);
      t.hpBarMesh.lookAt(this.camera.position);
    }

    if (this.defenseTarget && this.defenseTarget.alive) {
      this.defenseTarget.hpBarMesh.lookAt(this.camera.position);
      this.defenseTarget.underAttackWarnCd = Math.max(0, this.defenseTarget.underAttackWarnCd - dt);
    }

    if (this.phaseBannerTimer > 0) {
      this.phaseBannerTimer = Math.max(0, this.phaseBannerTimer - dt);
    }

    if (this.bossCutinTimer > 0) {
      this.bossCutinTimer -= dt;
      if (this.bossCutinTimer <= 0) {
        this.hideBossCutin();
      }
    }

    // Post-victory hold-to-proceed sequence bar before entering debriefing/narration cutscene
    if (this.missionClearedAwaitingProceed) {
      const holding = this.isMissionClearProceedHeld();
      if (holding) {
        if (!this.missionClearHoldWasActive) {
          this.audio.playUiClick();
          this.missionClearHoldTickAccum = 0;
        }
        this.missionClearHoldProgress = Math.min(
          1,
          this.missionClearHoldProgress + dt / this.missionClearHoldDuration
        );
        this.missionClearHoldTickAccum += dt;
        if (this.missionClearHoldTickAccum >= 0.28 && this.missionClearHoldProgress < 1) {
          this.missionClearHoldTickAccum = 0;
          this.audio.playUiClick();
        }
        if (this.missionClearHoldProgress >= 1) {
          this.missionClearedAwaitingProceed = false;
          this.missionClearPointerHeld = false;
          this.missionClearHoldWasActive = false;
          this.missionClearHoldTickAccum = 0;
          this.audio.playUiClick();
          const label = this.activePlugin
            ? this.evaluateClearConditions().missionTypeLabel
            : getChapterByMapId(this.currentMapId).clearCondition.missionTypeLabel;
          this.finishMission(true, label);
          return;
        }
      } else {
        this.missionClearHoldProgress = Math.max(
          0,
          this.missionClearHoldProgress - dt * this.missionClearDrainRate
        );
        this.missionClearHoldTickAccum = 0;
      }
      this.missionClearHoldWasActive = holding;
      return;
    }

    // Legacy fallback timer if ever set directly
    if (this.missionClearTimer > 0) {
      this.missionClearTimer -= dt;
      if (this.missionClearTimer <= 0) {
        const label = this.activePlugin
          ? this.evaluateClearConditions().missionTypeLabel
          : getChapterByMapId(this.currentMapId).clearCondition.missionTypeLabel;
        this.finishMission(true, label);
      }
      return;
    }

    // In plugin mode, tick defenseTarget timer if present and evaluate plugin objectives
    if (this.activePlugin) {
      if (this.defenseTarget && this.defenseTarget.alive) {
        this.defenseTarget.timeLeft = Math.max(0, this.defenseTarget.timeLeft - dt);
      }
      const obj = this.evaluateClearConditions();
      if (obj.allMet) {
        this.triggerMissionClear();
      }
      return;
    }

    const ch = getChapterByMapId(this.currentMapId);
    const cc = ch.clearCondition;

    // Defense Mission Timer & Enemy Assault Waves (Chapter 4)
    if (cc.missionType === 'defense' && this.defenseTarget && this.defenseTarget.alive) {
      const def = this.defenseTarget;
      def.timeLeft = Math.max(0, def.timeLeft - dt);
      const elapsedDef = def.totalDuration - def.timeLeft;

      for (let wi = 0; wi < def.config.waves.length; wi++) {
        if (def.spawnedWaves.has(wi)) continue;
        const wave = def.config.waves[wi];
        if (elapsedDef >= wave.delaySec) {
          def.spawnedWaves.add(wi);
          def.waveIndex = wi + 1;
          for (const sp of wave.spawns) {
            const vId = sp.variantId as EnemyVariantId | undefined;
            const role = vId ? getEnemyVariant(vId).baseRole : sp.role;
            this.spawnEnemy(sp.x, sp.z, def.x, def.z, role, true, vId);
          }
          this.phaseBannerText = `WAVE ${def.waveIndex}/${def.totalWaves} // ${wave.announceText}`;
          this.phaseBannerTimer = 4.2;
          this.phaseBannerKind = 'phase';
          this.audio.playAlarm(540);
          this.hud.setRadioMessage(`サラ「${wave.announceText}」`);
        }
      }
    }

    // Multi-Phase Transition (Chapters 5 & 6): Phase 1 Targets Destroyed -> Spawn Phase 2 Boss & Escorts
    if (cc.missionType === 'multi_phase' && this.missionPhase === 1) {
      const remainingTargets = this.destructibleTargets.filter((t) => t.alive).length;
      if (this.destructibleTargets.length > 0 && remainingTargets === 0) {
        this.missionPhase = 2;
        if (cc.phase2AceSpawn) {
          const aceV = getEnemyVariant(cc.phase2AceSpawn.variantId);
          this.spawnEnemy(
            cc.phase2AceSpawn.x,
            cc.phase2AceSpawn.z,
            0,
            40,
            aceV.baseRole,
            true,
            cc.phase2AceSpawn.variantId
          );
        }
        if (cc.phase2Escorts) {
          for (const esc of cc.phase2Escorts) {
            const role = esc.variantId ? getEnemyVariant(esc.variantId).baseRole : esc.role;
            this.spawnEnemy(esc.x, esc.z, 0, 40, role, true, esc.variantId);
          }
        }
        this.phaseBannerText = `PHASE 2 // ${cc.aceLabel ?? '宿敵ボス'}出現！ 決戦開始！`;
        this.phaseBannerTimer = 4.8;
        this.phaseBannerKind = 'phase';
        this.audio.playExtractionSiren();
        if (cc.phase2Radio) {
          this.emitStoryRadio(
            cc.phase2Radio.speaker,
            cc.phase2Radio.text,
            undefined,
            cc.phase2Radio.voiceId
          );
        }
      }
    }

    // Check if primary objective is complete -> Trigger Mission Clear immediately!
    const obj = this.evaluateClearConditions();
    if (obj.allMet) {
      this.triggerMissionClear();
    }
  }

  private finishMission(cleared: boolean, missionLabel: string): void {
    this.hideArenaIntro();
    const intelBonus = cleared ? this.intelCount * 220 : 0;
    const grossLoot = cleared ? this.lootValue : 0;
    let evalBonus = 0;
    if (cleared) {
      evalBonus = 250 + this.kills * 35;
      if (this.lead.alive && this.lead.armor.torso >= 60) {
        evalBonus += 150;
      }
      if (this.defenseTarget && this.defenseTarget.alive) {
        evalBonus += Math.round((this.defenseTarget.hp / Math.max(1, this.defenseTarget.maxHp)) * 350);
      }
    }

    const leadLoss = 400 - (this.lead.armor.head + this.lead.armor.arms + this.lead.armor.torso + this.lead.armor.legs);
    const wingLoss = this.isWingmanDisabled()
      ? 0
      : 400 - (this.wingman.armor.head + this.wingman.armor.arms + this.wingman.armor.torso + this.wingman.armor.legs);
    const repairCost = cleared ? Math.round(leadLoss * 0.4 + wingLoss * 0.2) : 280;
    const netProfit = cleared ? grossLoot + intelBonus + evalBonus - repairCost : -repairCost;
    const ch = getChapterByMapId(this.currentMapId);

    const pluginPayload = this.activePlugin?.onMissionEnd
      ? this.activePlugin.onMissionEnd(this.createPluginContext(), cleared)
      : undefined;
    const modeId = this.activePlugin ? this.activePlugin.modeId : 'story';

    const result: MissionResult = {
      extracted: cleared,
      routeName: missionLabel,
      lootValue: grossLoot,
      intelCount: this.intelCount,
      intelBonus,
      routeAdjustment: evalBonus,
      repairCost,
      netProfit,
      kills: this.kills,
      eliteKills: this.eliteKills,
      aceKills: this.aceKills,
      targetsDestroyed: this.targetsDestroyed,
      leadTorsoPct: this.lead.alive ? Math.round(this.lead.armor.torso) : 0,
      onFootEscape: this.activeUnit === 'pilot',
      salvagedParts: cleared ? [...this.missionSalvage] : [],
      mapId: this.currentMapId,
      chapterNum: ch.chapterNum,
      modeId,
      autoResolved: this.pendingAutoResolved,
      pluginPayload,
    };

    if (isDebugMode()) {
      const modeLabel =
        modeId === 'frontline'
          ? '前線作戦モード'
          : modeId === 'survival'
          ? '連続突破サバイバル'
          : '戦記モード';
      debugLog(
        'MISSION',
        `作戦終了 [${modeLabel}] 結果:${cleared ? '成功' : '失敗'} (${missionLabel}) / 撃破:${this.kills} 報酬:${netProfit}CR 経過:${Math.round(this.elapsedSec)}秒`,
        this.elapsedSec
      );
      const missionAvgFps =
        this.debugMissionTotalTime > 0.05
          ? Math.round(this.debugMissionTotalFrames / this.debugMissionTotalTime)
          : 60;
      const aliveEnemies = this.enemies.filter((e) => e.alive).length;
      let allyStatusStr = '味方中隊なし';
      if (this.allyUnits.length > 0) {
        const activeCount = this.allyUnits.filter((a) => a.alive && !a.evacuated).length;
        const retreatedCount = this.allyUnits.filter((a) => a.alive && a.evacuated).length;
        const ejectedSavedCount = this.allyUnits.filter((a) => !a.alive && a.pilotAlive).length;
        const kiaCount = this.allyUnits.filter((a) => !a.alive && !a.pilotAlive).length;
        allyStatusStr = `稼働:${activeCount} 機体退避:${retreatedCount} 脱出生還:${ejectedSavedCount} 戦死:${kiaCount}`;
      }
      debugLog(
        'STAT',
        `作戦統計: 平均FPS:${missionAvgFps} / 残敵:${aliveEnemies} 撃破:${this.kills}(精鋭:${this.eliteKills} エース:${this.aceKills}) / 与ダメ:自機${Math.round(this.debugDamageDealtPlayer)}+味方${Math.round(this.debugDamageDealtAlly)} / 被ダメ:自機${Math.round(this.debugDamageTakenPlayer)} 味方${Math.round(this.debugDamageTakenAlly)} / 味方状況[${allyStatusStr}]`,
        this.elapsedSec
      );
    }

    if (!cleared) {
      this.audio.playExtractStinger(false);
    }
    this.setScreen('gameover');
    this.onMissionEndCallback(result);
  }

  private updateCamera(dt: number): void {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    const pos = this.getPlayerPos();
    const isPilot = this.activeUnit === 'pilot';
    const controlled = this.getControlledWalker();
    const isShotDashing = !isPilot && Boolean(controlled && controlled.shotDashTimer > 0);
    const dashPull = !isPilot && controlled?.dashing ? 1.15 : 0;
    const shotDashPull = isShotDashing ? 1.55 : 0;
    const flightPull = !isPilot && controlled?.flying ? 1.45 : 0;
    const defeatPull = this.defeatSeqTimer > 0 ? 3.2 : 0;

    // Clean over-the-shoulder framing with smooth distance damping on dash/flight transitions
    const targetDist = (isPilot ? 2.65 : 8.85) + Math.max(dashPull, shotDashPull) + flightPull + defeatPull;
    this.smoothCamDist += (targetDist - this.smoothCamDist) * (1 - Math.exp(-8.5 * safeDt));
    const dist = this.smoothCamDist;

    // Punchy FOV kick: positive on dash burst, sharp inward compression on heavy incoming hits
    const targetFov = Math.max(56, Math.min(82, 68 + this.camFovKick));
    this.smoothCamFov += (targetFov - this.smoothCamFov) * (1 - Math.exp(-22.0 * safeDt));
    if (Math.abs(this.camera.fov - this.smoothCamFov) > 0.02) {
      this.camera.fov = this.smoothCamFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle weighty mechanical walk bob & landing shock-absorption dip (smoothly damped)
    let targetWalkBobY = 0;
    if (!isPilot && controlled) {
      const horizSpd = Math.hypot(controlled.vx, controlled.vz);
      const bobFactor = controlled.grounded && !controlled.dashing && !isShotDashing ? Math.min(1, horizSpd / 6.0) : 0;
      const crouch = controlled.rig.smoothLandCrouch;
      targetWalkBobY =
        Math.abs(Math.cos(controlled.rig.walkPhase)) * 0.11 * bobFactor -
        crouch * crouch * 0.32;
    }
    this.smoothCamWalkBob += (targetWalkBobY - this.smoothCamWalkBob) * (1 - Math.exp(-12.0 * safeDt));
    const eyeHeight = pos.y + (isPilot ? 1.85 : 7.35) + this.smoothCamWalkBob;
    const shoulderOffset = isPilot ? 0.82 : 3.95;

    // Multi-frequency damped trauma shake (low-freq heavy hydraulic jolt + high-freq metallic rattle)
    const traumaSq = Math.min(1.8, this.camTrauma * this.camTrauma);
    const t = this.camShakeTime;
    const traumaPitch = traumaSq > 0.002 ? (Math.sin(t * 43.0) * 0.65 + Math.sin(t * 97.0) * 0.35) * traumaSq * (isPilot ? 0.048 : 0.036) : 0;
    const traumaYaw = traumaSq > 0.002 ? (Math.cos(t * 37.0) * 0.65 + Math.sin(t * 89.0) * 0.35) * traumaSq * (isPilot ? 0.052 : 0.038) : 0;
    const traumaRoll = traumaSq > 0.002 ? (Math.sin(t * 51.0) * 0.7 + Math.cos(t * 107.0) * 0.3) * traumaSq * (isPilot ? 0.095 : 0.072) : 0;

    const effYaw = this.camYaw + this.camKickYaw + traumaYaw;
    const effPitch = Math.max(-0.88, Math.min(1.18, this.camPitch + this.camKickPitch + traumaPitch));
    const sinY = Math.sin(effYaw);
    const cosY = Math.cos(effYaw);
    const sinP = Math.sin(effPitch);
    const cosP = Math.cos(effPitch);

    // Impact shake jitter in world space (scaled appropriately for pilot vs towering walker)
    const shakeScale = isPilot ? 0.34 : 0.68;
    const shakeAmp = this.camShake * shakeScale + traumaSq * (isPilot ? 0.16 : 0.34);
    const jx = shakeAmp > 0.005 ? (Math.sin(t * 62.0) * 0.45 + (Math.random() - 0.5)) * shakeAmp : 0;
    const jy = shakeAmp > 0.005 ? (Math.cos(t * 54.0) * 0.45 + (Math.random() - 0.5)) * shakeAmp : 0;
    const jz = shakeAmp > 0.005 ? (Math.sin(t * 48.0) * 0.45 + (Math.random() - 0.5)) * shakeAmp : 0;

    // Frame-rate independent exponential camera follow + directional impact lag recoil
    const desiredX = pos.x + sinY * dist * Math.max(0.55, cosP) + cosY * shoulderOffset + jx + this.camLagOffset.x;
    let desiredY = eyeHeight + sinP * (isPilot ? 1.25 : 3.0) + jy + this.camLagOffset.y;
    if (this.currentMapId === 'reactor') {
      desiredY = Math.min(39.5, desiredY);
    }
    const desiredZ = pos.z + cosY * dist * Math.max(0.55, cosP) - sinY * shoulderOffset + jz + this.camLagOffset.z;

    const posAlpha = 1 - Math.exp(-19.5 * safeDt);
    this.camera.position.lerp(
      new THREE.Vector3(desiredX, Math.max(1.05, desiredY), desiredZ),
      posAlpha
    );

    // Responsive look-at smoothing: silky on walker bob/displacement with zero mouse aim lag
    const lookDist = 48;
    const lookRightOffset = shoulderOffset * (isPilot ? 0.72 : 0.80);
    const lookX = pos.x - sinY * cosP * lookDist + cosY * lookRightOffset + jx * 0.85;
    const lookY = eyeHeight - sinP * lookDist - (isPilot ? 0.1 : 0.45) + jy * 0.85;
    const lookZ = pos.z - cosY * cosP * lookDist - sinY * lookRightOffset + jz * 0.85;
    if (!this.hasCamLookInit) {
      this.smoothCamLookAt.set(lookX, lookY, lookZ);
      this.hasCamLookInit = true;
    } else {
      const lookAlpha = 1 - Math.exp(-34.0 * safeDt);
      this.smoothCamLookAt.x += (lookX - this.smoothCamLookAt.x) * lookAlpha;
      this.smoothCamLookAt.y += (lookY - this.smoothCamLookAt.y) * lookAlpha;
      this.smoothCamLookAt.z += (lookZ - this.smoothCamLookAt.z) * lookAlpha;
    }
    this.camera.lookAt(this.smoothCamLookAt);

    // Apply tactile roll recoil, impact trauma roll & defeat tilt
    const totalRoll = this.camKickRoll + this.camHitTilt + traumaRoll;
    if (Math.abs(totalRoll) > 0.0005) {
      this.camera.rotateZ(totalRoll);
    }

    this.sunLight.position.set(pos.x + 35, 58, pos.z + 28);
    this.sunLight.target.position.set(pos.x, pos.y, pos.z);
    this.sunLight.target.updateMatrixWorld();
  }

  private pushHud(dt: number): void {
    const pos = this.getPlayerPos();
    const u = this.getControlledWalker();
    const st = u ? this.getUnitStats(u) : this.stats;
    const aiWing = this.getAiWingman();

    let interactPrompt: string | null = null;
    for (const node of this.world.lootNodes) {
      if (!node.collected && this.isNodeInPickupRange(pos, node)) {
        interactPrompt =
          node.value > 0
            ? `[E / Select] ${node.label} を回収 (+${node.value} CR)`
            : `[E / Select] ${node.label} を回収`;
        break;
      }
    }
    if (!interactPrompt && this.activeUnit === 'pilot') {
      const parked = this.getParkedDismountedWalker();
      if (parked && Math.hypot(pos.x - parked.x, pos.z - parked.z) < 7.2) {
        interactPrompt = `[E / Select] ${parked.name} に再搭乗`;
      } else if (this.spareWalkerAvailable) {
        const sp = this.world.spareWalkerPos;
        if (Math.hypot(pos.x - sp.x, pos.z - sp.z) < 8.0) {
          interactPrompt =
            this.spareWalkerCount > 1
              ? `[E / Select] 後方拠点のサブ機に搭乗（残${this.spareWalkerCount}機）`
              : '[E / Select] 後方拠点のサブ機に搭乗';
        }
      }
    }
    if (!interactPrompt && this.activePlugin?.getInteractPrompt) {
      interactPrompt = this.activePlugin.getInteractPrompt(this.createPluginContext());
    }
    if (!interactPrompt && this.activePlugin?.supportBoundaryWithdrawal && this.boundaryWithdrawTimer > 0.05) {
      const pct = Math.min(100, Math.round((this.boundaryWithdrawTimer / 2.2) * 100));
      interactPrompt = `⚠ マップ外縁・戦術撤退中 (${pct}%) — 自動勝敗判定へ移行`;
    }
    const ejectProgress =
      !interactPrompt && !this.missionClearedAwaitingProceed && this.ejectHoldTimer > 0.1 && this.activeUnit !== 'pilot'
        ? Math.min(1, this.ejectHoldTimer / 0.85)
        : 0;
    if (ejectProgress > 0) {
      interactPrompt = `降機シーケンス中... ${Math.round(ejectProgress * 100)}%（機体は無傷で待機）`;
    }

    const headIntegrity = u ? u.armor.head : 100;
    const baseRadar = 175 + this.radarRangeBonus + (u ? st.radarBonus : 0);
    const radarRange = headIntegrity < 45 ? baseRadar * 0.62 : baseRadar;

    const objStatus = this.evaluateClearConditions();

    // Determine mission status / victory / phase / defense banner
    let missionBannerText: string | null = null;
    let missionBannerProgress = 0;
    let missionBannerKind: 'clear' | 'phase' | 'defense' | null = null;
    if (this.missionClearTimer > 0) {
      missionBannerText = this.phaseBannerText || 'MISSION CLEAR // 作戦目標達成！';
      missionBannerProgress = 1 - this.missionClearTimer / this.missionClearDuration;
      missionBannerKind = 'clear';
    } else if (this.phaseBannerTimer > 0 && this.phaseBannerText) {
      missionBannerText = this.phaseBannerText;
      missionBannerProgress = Math.min(1, this.phaseBannerTimer / 4.2);
      missionBannerKind = this.phaseBannerKind ?? 'phase';
    } else if (this.defenseTarget && this.defenseTarget.alive) {
      const def = this.defenseTarget;
      const hpPct = Math.max(0, Math.round((def.hp / Math.max(1, def.maxHp)) * 100));
      missionBannerText = `防衛中: ${def.label} 耐久 ${hpPct}% ｜ 離陸まで残り ${Math.ceil(def.timeLeft)}秒 (WAVE ${def.waveIndex}/${def.totalWaves})`;
      missionBannerProgress = def.hp / Math.max(1, def.maxHp);
      missionBannerKind = 'defense';
    }

    // Weapon reload progress & melee reach info
    const thrownR = Boolean(u && u.handR.thrown);
    const thrownL = Boolean(u && u.handL.thrown);
    const isMeleeR = !this.activeUnit || this.activeUnit === 'pilot' ? false : thrownR || Boolean(st.weaponRSpec.isMelee);
    const isMeleeL = !this.activeUnit || this.activeUnit === 'pilot' ? false : thrownL || Boolean(st.weaponLSpec.isMelee);
    const maxMeleeReach = Math.max(
      isMeleeR ? (thrownR ? BARE_HAND_PUNCH_SPEC.meleeRange ?? 8.8 : st.weaponRSpec.meleeRange ?? 10.5) : 0,
      isMeleeL ? (thrownL ? BARE_HAND_PUNCH_SPEC.meleeRange ?? 8.8 : st.weaponLSpec.meleeRange ?? 10.5) : 0
    );

    const reloadDurR = this.activeUnit === 'pilot' ? 1.15 : Math.max(0.1, st.weaponRSpec.reloadTime * st.reloadMult);
    const reloadDurL = Math.max(0.1, st.weaponLSpec.reloadTime * st.reloadMult);
    const reloadProgressR =
      this.activeUnit === 'pilot'
        ? this.pilot.reloading
          ? Math.max(0, Math.min(1, 1 - this.pilot.reloadTimer / reloadDurR))
          : 0
        : u && u.handR.reloading
        ? Math.max(0, Math.min(1, 1 - u.handR.reloadTimer / reloadDurR))
        : 0;
    const reloadProgressL =
      u && u.handL.reloading ? Math.max(0, Math.min(1, 1 - u.handL.reloadTimer / reloadDurL)) : 0;

    // Project 3D-to-2D World Markers, Tactical Compass & Aim Target
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const halfW = vw * 0.5;
    const halfH = vh * 0.5;
    const worldMarkers: WorldMarkerItem[] = [];
    const compassTargets: CompassTargetItem[] = [];
    let aimTarget: AimTargetInfo | null = null;
    let bestAimScore = Infinity;

    const enemyRoleLabels: Record<EnemyRole, string> = {
      trooper: '歩兵機',
      recon: '斥候機',
      sniper: '狙撃機',
      artillery: '砲撃機',
      bruiser: '突撃機',
      heavy: '重装甲',
      tank: '戦車',
    };

    const projectPoint = (wx: number, wy: number, wz: number) => {
      this.tmpProjVec.set(wx, wy, wz).project(this.camera);
      const inFront = this.tmpProjVec.z < 1.0;
      const sx = (this.tmpProjVec.x * 0.5 + 0.5) * vw;
      const sy = (-this.tmpProjVec.y * 0.5 + 0.5) * vh;
      return { sx, sy, inFront };
    };

    const clampEdgePos = (sx: number, sy: number, inFront: boolean) => {
      const padX = 78;
      const padTop = 98;
      const padBot = 104;
      let mx = sx;
      let my = sy;
      const offscreen = !inFront || sx < padX || sx > vw - padX || sy < padTop || sy > vh - padBot;
      if (!inFront) {
        mx = vw - sx;
        my = vh - padBot;
      }
      mx = Math.max(padX, Math.min(vw - padX, mx));
      my = Math.max(padTop, Math.min(vh - padBot, my));
      return { mx, my, offscreen };
    };

    // 1) Destructible Mission Targets (always tracked on compass & clamped 3D edge markers)
    for (const dtTarget of this.destructibleTargets) {
      if (!dtTarget.alive) continue;
      const dist = Math.round(Math.hypot(dtTarget.x - pos.x, dtTarget.z - pos.z));
      const hpPct = Math.max(0, Math.min(100, Math.round((dtTarget.hp / Math.max(1, dtTarget.maxHp)) * 100)));
      const col = dtTarget.kind === 'reactor' ? '#4af0c8' : '#ff9838';
      const { sx, sy, inFront } = projectPoint(dtTarget.x, dtTarget.y + dtTarget.height + 3.2, dtTarget.z);
      const { mx, my, offscreen } = clampEdgePos(sx, sy, inFront);
      worldMarkers.push({
        kind: 'target',
        label: `★${dtTarget.label}`,
        dist,
        x: mx,
        y: my,
        color: col,
        offscreen,
        hpPct,
        isHeavy: true,
      });
      compassTargets.push({
        shortTag: dtTarget.label.slice(0, 7),
        x: dtTarget.x,
        z: dtTarget.z,
        color: col,
        isPriority: true,
      });

      const centerProj = projectPoint(dtTarget.x, dtTarget.y + dtTarget.height * 0.5, dtTarget.z);
      if (centerProj.inFront && dist <= 160) {
        const dScreen = Math.hypot(centerProj.sx - halfW, centerProj.sy - halfH);
        if (dScreen < 85 && dScreen < bestAimScore) {
          bestAimScore = dScreen;
          aimTarget = {
            label: `★${dtTarget.label}`,
            hpPct,
            dist,
            inMeleeRange: maxMeleeReach > 0 && dist <= maxMeleeReach + dtTarget.radius,
            isHeavy: true,
          };
        }
      }
    }

    // 2) Allied Defense Objective (Ch 4)
    if (this.defenseTarget && this.defenseTarget.alive) {
      const def = this.defenseTarget;
      const dist = Math.round(Math.hypot(def.x - pos.x, def.z - pos.z));
      const hpPct = Math.max(0, Math.min(100, Math.round((def.hp / Math.max(1, def.maxHp)) * 100)));
      const col = hpPct > 50 ? '#4af0c8' : hpPct > 25 ? '#f0b252' : '#ff604d';
      const { sx, sy, inFront } = projectPoint(def.x, def.y + def.height + 3.4, def.z);
      const { mx, my, offscreen } = clampEdgePos(sx, sy, inFront);
      worldMarkers.push({
        kind: 'defense',
        label: `◆防衛: グレイ・アーク`,
        dist,
        x: mx,
        y: my,
        color: col,
        offscreen,
        hpPct,
      });
      compassTargets.push({
        shortTag: `輸送艇(${hpPct}%)`,
        x: def.x,
        z: def.z,
        color: col,
        isPriority: true,
      });
    }

    // 3) Nearby bonus supply/fuel crates (within 85m, up to 4)
    const nearbyLoots = this.world.lootNodes
      .filter((n) => !n.collected)
      .map((n) => ({ node: n, dist: Math.hypot(n.x - pos.x, n.z - pos.z) }))
      .filter((item) => item.dist <= 85)
      .sort((a, b) => a.dist - b.dist);

    let lootShown = 0;
    for (const { node, dist } of nearbyLoots) {
      if (lootShown >= 4) break;
      const { sx, sy, inFront } = projectPoint(node.x, (node.y ?? 0) + 3.2, node.z);
      if (!inFront || sx < 40 || sx > vw - 40 || sy < 72 || sy > vh - 90) continue;
      const col =
        node.kind === 'armory'
          ? '#ffd24c'
          : node.kind === 'fuel_pod'
          ? '#4af0c8'
          : node.kind === 'supply'
          ? '#9be885'
          : '#f0b252';
      const tag =
        node.kind === 'armory'
          ? '武器庫'
          : node.kind === 'fuel_pod'
          ? '緊急修理ポッド'
          : node.kind === 'supply'
          ? '補給箱'
          : '戦場資材';
      worldMarkers.push({
        kind: 'loot',
        label: tag,
        dist: Math.round(dist),
        x: sx,
        y: sy,
        color: col,
      });
      lootShown++;
    }

    // 4) Parked intact walker & Rear Deployment Base sub-walker markers when on foot
    if (this.activeUnit === 'pilot') {
      const parked = this.getParkedDismountedWalker();
      if (parked) {
        const dist = Math.round(Math.hypot(parked.x - pos.x, parked.z - pos.z));
        const { sx, sy, inFront } = projectPoint(parked.x, parked.y + 6.4, parked.z);
        const { mx, my, offscreen } = clampEdgePos(sx, sy, inFront);
        worldMarkers.push({
          kind: 'spare',
          label: `待機機体 [E]再搭乗`,
          dist,
          x: mx,
          y: my,
          color: '#ffd24c',
          offscreen,
        });
        compassTargets.push({
          shortTag: '待機機体',
          x: parked.x,
          z: parked.z,
          color: '#ffd24c',
          isPriority: true,
        });
      }
      if (this.spareWalkerAvailable) {
        const sp = this.world.spareWalkerPos;
        const dist = Math.round(Math.hypot(sp.x - pos.x, sp.z - pos.z));
        const { sx, sy, inFront } = projectPoint(sp.x, 7.2, sp.z);
        const { mx, my, offscreen } = clampEdgePos(sx, sy, inFront);
        worldMarkers.push({
          kind: 'spare',
          label: '後方拠点 // サブ機',
          dist,
          x: mx,
          y: my,
          color: '#9be885',
          offscreen,
        });
        compassTargets.push({
          shortTag: '後方拠点',
          x: sp.x,
          z: sp.z,
          color: '#9be885',
          isPriority: !parked,
        });
      }
    }

    // 5) Visible enemies + Ace bosses + Annihilation remaining enemy tracking
    const isStoryHudMode = this.getActiveBattleMode() === 'story';
    const ch = isStoryHudMode ? getChapterByMapId(this.currentMapId) : null;
    const aliveEnemiesList = this.enemies.filter((e) => e.alive);
    const trackAllRemaining = isStoryHudMode && ch
      ? (ch.clearCondition.missionType === 'annihilation' && aliveEnemiesList.length <= 4) ||
        ch.clearCondition.missionType === 'defense'
      : aliveEnemiesList.length <= 4;

    let nearestEnemyForCompass: { e: EnemyUnit; dist: number } | null = null;
    for (const e of aliveEnemiesList) {
      const dist = Math.hypot(e.x - pos.x, e.z - pos.z);
      if (!e.isAce && (!nearestEnemyForCompass || dist < nearestEnemyForCompass.dist)) {
        nearestEnemyForCompass = { e, dist };
      }
      if (isStoryHudMode && e.isAce && e.variantId && !e.spotAnnounced && !e.suppressVariantDialogue && dist < 88) {
        const v = getEnemyVariant(e.variantId);
        if (v.spotDialogue) {
          e.spotAnnounced = true;
          this.emitStoryRadio(v.spotDialogue.speaker, v.spotDialogue.text, undefined, v.spotDialogue.voiceId);
        }
      }
      if (e.isAce) {
        compassTargets.push({
          shortTag: (e.customLabel ?? 'エース機').replace(/^★/, '').slice(0, 8),
          x: e.x,
          z: e.z,
          color: '#ffd24c',
          isPriority: true,
        });
      }

      const forceTrack = Boolean(e.isAce) || trackAllRemaining;
      if (!forceTrack && dist > 135) continue;
      const isHeavy = e.role === 'heavy' || Boolean(e.isAce);
      const headY = e.y + (e.role === 'tank' ? 5.2 : isHeavy ? 9.4 : 8.2);
      const { sx, sy, inFront } = projectPoint(e.x, headY, e.z);
      const centerProj = projectPoint(e.x, e.y + (e.role === 'tank' ? 2.2 : isHeavy ? 4.4 : 3.8), e.z);

      const hpPct = Math.max(0, Math.min(100, Math.round((e.hp / Math.max(1, e.maxHp)) * 100)));
      const label = e.customLabel ?? enemyRoleLabels[e.role];
      const boostTag =
        e.empStunTimer > 0
          ? '⚡EMP麻痺'
          : e.meleeCharging
          ? '⚡斬撃突進'
          : e.flying && e.dashing
          ? '▲高速飛行'
          : e.flying
          ? '▲飛行'
          : e.dashing
          ? '⚡ブースト'
          : undefined;

      if (centerProj.inFront && dist <= 135) {
        const dScreen = Math.hypot(centerProj.sx - halfW, centerProj.sy - halfH);
        const coneRadius = dist < 24 ? 115 : 68;
        if (dScreen < coneRadius && dScreen < bestAimScore) {
          bestAimScore = dScreen;
          const meleeReach = maxMeleeReach > 0 ? maxMeleeReach + (isHeavy ? 2.6 : 1.8) : 0;
          const traitName = getPilotTraitDef(e.pilotProfile.trait).name;
          const pilotTag =
            e.tier === 'grunt'
              ? `Lv.${e.pilotProfile.level}`
              : `Lv.${e.pilotProfile.level}・${traitName}`;
          aimTarget = {
            label: `${label} [${pilotTag}]`,
            hpPct,
            dist: Math.round(dist),
            inMeleeRange: meleeReach > 0 && dist <= meleeReach,
            isHeavy,
            tier: e.tier,
            boostTag,
          };
        }
      }

      if (!forceTrack && dist > 105 && !e.alerted && hpPct >= 100) continue;
      const col = e.isAce
        ? '#ffd24c'
        : e.tier === 'elite'
        ? '#67f0ff'
        : isHeavy
        ? '#ffb347'
        : e.role === 'tank'
        ? '#eb9238'
        : e.role === 'sniper'
        ? '#ffe04a'
        : '#ff604d';
      if (forceTrack) {
        const { mx, my, offscreen } = clampEdgePos(sx, sy, inFront);
        worldMarkers.push({
          kind: 'enemy',
          label,
          dist: Math.round(dist),
          x: mx,
          y: my,
          color: col,
          offscreen,
          hpPct,
          isHeavy,
          tier: e.tier,
          boostTag: e.isAce || e.tier === 'elite' ? boostTag : undefined,
        });
      } else {
        if (!inFront || sx < 44 || sx > vw - 44 || sy < 74 || sy > vh - 96) continue;
        worldMarkers.push({
          kind: 'enemy',
          label,
          dist: Math.round(dist),
          x: sx,
          y: sy,
          color: col,
          hpPct,
          isHeavy,
          tier: e.tier,
          boostTag: e.isAce || e.tier === 'elite' ? boostTag : undefined,
        });
      }
    }

    const isAnnihilationCompass = isStoryHudMode
      ? ch?.clearCondition.missionType === 'annihilation'
      : this.getActiveBattleMode() === 'survival';
    if (nearestEnemyForCompass && (compassTargets.length < 2 || isAnnihilationCompass)) {
      compassTargets.push({
        shortTag: '最寄敵機',
        x: nearestEnemyForCompass.e.x,
        z: nearestEnemyForCompass.e.z,
        color: '#ff604d',
        isPriority: isAnnihilationCompass,
      });
    }

    if (this.activePlugin?.onBeforeHudUpdate) {
      this.activePlugin.onBeforeHudUpdate(
        this.createPluginContext(),
        projectPoint,
        clampEdgePos,
        worldMarkers,
        compassTargets
      );
    }

    const wingmanDisabled = this.isWingmanDisabled();
    const companionUnit = this.activeUnit === 'wingman' ? this.lead : this.wingman;
    const companionAlive = !wingmanDisabled && Boolean(companionUnit && companionUnit.alive);
    const companionParked = companionAlive && this.dismountedWalkerId === companionUnit.id;
    const companionHpPct = companionAlive ? Math.max(0, Math.min(100, companionUnit.armor.torso)) : 0;
    const companionShortName = wingmanDisabled
      ? '1対1決闘（僚機なし）'
      : this.activePlugin?.wingmanCallsign && companionUnit.id === 'wingman'
      ? `副官: クロガネ`
      : companionUnit.id === 'wingman'
      ? `僚機: 2号機 (サラ)`
      : companionParked
      ? `待機: 1号機 (レン)`
      : `僚機: 1号機 (レン)`;

    if (!wingmanDisabled && aiWing && aiWing.alive && aiWing.armor.torso <= 50) {
      const dist = Math.round(Math.hypot(aiWing.x - pos.x, aiWing.z - pos.z));
      const hpPct = Math.max(0, Math.min(100, Math.round(aiWing.armor.torso)));
      const isCrit = hpPct <= 25;
      const col = isCrit ? '#ff5a46' : '#f0b252';
      const allyCall = aiWing.id === 'wingman' ? 'サラ' : 'レン';
      const { sx, sy, inFront } = projectPoint(aiWing.x, aiWing.y + 6.4, aiWing.z);
      if (isCrit) {
        const { mx, my, offscreen } = clampEdgePos(sx, sy, inFront);
        worldMarkers.push({
          kind: 'ally',
          label: `⚠ 僚機 ${allyCall} [危険]`,
          dist,
          x: mx,
          y: my,
          color: col,
          offscreen,
          hpPct,
        });
      } else if (inFront && sx >= 44 && sx <= vw - 44 && sy >= 74 && sy <= vh - 96) {
        worldMarkers.push({
          kind: 'ally',
          label: `僚機 ${allyCall} [損傷]`,
          dist,
          x: sx,
          y: sy,
          color: col,
          hpPct,
        });
      }
    }

    this.hud.update(
      {
        unitName: u ? u.name : 'パイロット（歩兵状態）',
        modeBadge: u ? (this.activeUnit === 'lead' ? '1号機' : '2号機') : '緊急脱出',
        locomotionLabel: LOCOMOTION_LABELS[st.locomotion],
        onFoot: this.activeUnit === 'pilot',
        wingmanDisabled,
        wingmanName: companionShortName,
        wingmanAlive: companionAlive,
        wingmanParked: companionParked,
        wingmanHpPct: companionHpPct,
        wingmanArmor: companionAlive ? companionUnit.armor : null,
        wingmanHitFlash: this.wingmanHitFlashTimer,
        wingmanOrder: this.wingmanOrder,
        lootValue: this.lootValue,
        salvageCount: this.missionSalvage.length,
        intelCount: this.intelCount,
        missionMetricLabel: objStatus.metricLabel,
        missionMetricValue: objStatus.metricValue,
        kills: this.kills,
        elapsedSec: this.elapsedSec,
        alertLevel: this.alertLevel,
        pursuitZone: this.pursuitZone
          ? { x: this.pursuitZone.x, z: this.pursuitZone.z, radius: this.pursuitZone.radius }
          : null,
        armor: u ? u.armor : { head: this.pilot.hp, arms: this.pilot.hp, torso: this.pilot.hp, legs: this.pilot.hp },
        pilotHp: this.pilot.hp,
        fuel: u ? u.fuel : 100,
        maxFuel: u ? u.maxFuel : 100,
        heat: u ? u.heat : 0,
        ammo: u ? u.handR.ammo : this.pilot.ammo,
        maxAmmo: u ? u.handR.maxAmmo : this.pilot.maxAmmo,
        reserveAmmo: u ? u.handR.reserveAmmo : this.pilot.reserveAmmo,
        reloading: u ? u.handR.reloading : this.pilot.reloading,
        reloadProgressR,
        isMeleeR,
        weaponRName: thrownR ? '素手パンチ' : st.weaponR.name,
        weaponLName: thrownL ? '素手パンチ' : st.weaponL.name,
        ammoL: u ? u.handL.ammo : 0,
        maxAmmoL: u ? u.handL.maxAmmo : 1,
        reserveAmmoL: u ? u.handL.reserveAmmo : 0,
        reloadingL: u ? u.handL.reloading : false,
        reloadProgressL,
        isMeleeL,
        shoulderLabel: st.shoulder.name.replace('肩部', ''),
        shoulderCharges: u ? u.shoulderCharges : 0,
        shoulderMaxCharges: st.shoulderSpec.maxCharges,
        shoulderCooldown: u ? u.shoulderCooldown : 0,
        shoulderMaxCooldown: st.shoulderSpec.cooldown * st.ordnanceCooldownMult,
        packLabel: this.activeUnit === 'pilot' ? '対ウォーカー地雷' : st.backpackSpec.actionLabel,
        packCharges: u ? u.packCharges : this.pilot.mineCharges,
        packMaxCharges: this.activeUnit === 'pilot' ? 3 : st.backpackSpec.maxCharges,
        packCooldown: u ? u.packCooldown : this.pilot.mineCooldown,
        packMaxCooldown: this.activeUnit === 'pilot' ? 1.4 : st.backpackSpec.cooldown * st.ordnanceCooldownMult,
        skillName: st.activeSkill.name,
        skillCode: st.activeSkill.code,
        skillIcon: st.activeSkill.icon,
        skillAccent: st.activeSkill.accentColor,
        skillCooldown: u ? u.skillCooldown : 0,
        skillMaxCooldown: st.effectiveSkillCooldown,
        skillActiveTimer: u ? u.overdriveTimer : 0,
        skillActiveMaxDuration: st.activeSkill.duration,
        skillReadyFlash: Boolean(u && u.skillReadyFlashTimer > 0),
        droneTimeLeft: this.activeDrone ? this.activeDrone.life : 0,
        altitude: pos.y,
        flying: u ? u.flying : false,
        dashing: u ? u.dashing : this.pilot.dashTimer > 0,
        shotDashing: u ? u.shotDashTimer > 0 : false,
        sprinting: u ? u.sprinting : this.pilot.sprinting,
        normalDashMode: this.normalDashMode,
        crtNoiseMult: st.crtNoiseMult,
        crtGlitchTimer: this.crtGlitchTimer,
        partHitFlash: { ...this.partHitFlash },
        missionBannerText,
        missionBannerProgress,
        missionBannerKind,
        missionClearAwaitingProceed: this.missionClearedAwaitingProceed,
        missionClearHoldProgress: this.missionClearHoldProgress,
        missionClearHolding: this.missionClearedAwaitingProceed && this.isMissionClearProceedHeld(),
        missionClearSubtitle: `【${objStatus.missionTypeLabel}】作戦目標達成 — 長押しで帰還・デブリーフィングへ`,
        objectiveComplete: objStatus.allMet,
        objectiveSummary: objStatus.summary,
        objectiveItems: objStatus.items,
        missionTypeLabel: objStatus.missionTypeLabel,
        compassTargets,
        interactPrompt,
        ejectProgress,
        pointerLocked: this.pointerLocked,
        gamepadConnected: this.gamepad.isConnected(),
        gamepadName: this.gamepad.getGamepadName(),
        hitMarkerTimer: this.hitMarkerTimer,
        hitMarkerKill: this.hitMarkerKill,
        aimTarget,
        worldMarkers,
        playerX: pos.x,
        playerZ: pos.z,
        playerYaw: this.camYaw,
        radarRange,
        wingmanPos: aiWing ? { x: aiWing.x, z: aiWing.z } : null,
        wingmanWaypoint: this.wingmanWaypoint,
        dronePos: this.activeDrone ? { x: this.activeDrone.x, z: this.activeDrone.z } : null,
        sparePos: this.spareWalkerAvailable ? this.world.spareWalkerPos : null,
        enemies: this.enemies.map((e) => ({
          x: e.x,
          z: e.z,
          alive: e.alive,
          isHeavy: e.role === 'heavy',
          isAce: Boolean(e.isAce),
          isTank: e.role === 'tank',
        })),
        allies: this.allyUnits.map((a) => ({
          x: a.x,
          z: a.z,
          alive: a.alive,
          isTank: a.isTank,
          evacuated: a.evacuated,
        })),
        enemyPilots: this.enemyPilots.map((ep) => ({ x: ep.x, z: ep.z, alive: ep.alive })),
        lootNodes: this.world.lootNodes,
        destructibleTargets: this.destructibleTargets.map((t) => ({
          x: t.x,
          z: t.z,
          alive: t.alive,
          label: t.label,
        })),
        defenseTarget: this.defenseTarget
          ? {
              x: this.defenseTarget.x,
              z: this.defenseTarget.z,
              hpPct: Math.max(0, Math.round((this.defenseTarget.hp / Math.max(1, this.defenseTarget.maxHp)) * 100)),
              alive: this.defenseTarget.alive,
            }
          : null,
        extractions: this.world.extractions,
      },
      dt
    );
  }

  public debugTeleport(x: number, z: number): void {
    if (this.activeUnit === 'pilot') {
      this.pilot.x = x;
      this.pilot.z = z;
    } else {
      const u = this.getControlledWalker();
      if (u) {
        u.x = x;
        u.z = z;
      }
    }
  }

  public debugDamageWingman(amount = 30): void {
    const targetKind: 'lead' | 'wingman' = this.activeUnit === 'wingman' ? 'lead' : 'wingman';
    const target = targetKind === 'lead' ? this.lead : this.wingman;
    if (!target || !target.alive) return;
    this.applyHitToFriendly(targetKind, amount, 'explosive', {
      hitX: target.x,
      hitY: target.y + 3.8,
      hitZ: target.z,
      weaponKind: amount >= 25 ? 'rocket' : undefined,
    });
  }

  public debugSetPartHp(part: keyof ArmorParts, hp: number): void {
    const u = this.getControlledWalker();
    if (!u || !u.alive) return;
    u.armor[part] = Math.max(0, Math.min(100, hp));
  }

  public debugTriggerRadioChatter(category: string, force = true): boolean {
    return this.tryEmitCombatRadio(category as RadioChatterCategory, { force });
  }

  public debugKillNearestEnemy(): void {
    const pos = this.getPlayerPos();
    let best: EnemyUnit | null = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - pos.x, e.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (best) {
      this.damageEnemy(best, 9999, best.x, best.z, true, 'explosive');
    }
  }

  public debugCompleteObjective(): void {
    if (this.activePlugin?.onDebugCompleteObjective) {
      this.activePlugin.onDebugCompleteObjective(this.createPluginContext());
      for (const e of this.enemies) {
        if (e.alive) this.damageEnemy(e, 99999, e.x, e.z, true, 'explosive');
      }
      return;
    }
    for (const t of this.destructibleTargets) {
      if (t.alive) {
        this.damageDestructibleTarget(t, 99999, t.x, t.z);
      }
    }
    if (this.defenseTarget && this.defenseTarget.alive) {
      this.defenseTarget.timeLeft = 0;
    }
    const ch = getChapterByMapId(this.currentMapId);
    if (ch.clearCondition.missionType === 'annihilation') {
      for (const e of this.enemies) {
        if (e.alive) this.damageEnemy(e, 99999, e.x, e.z, true, 'explosive');
      }
    } else if (ch.clearCondition.requireAceDefeat) {
      for (const e of this.enemies) {
        if (e.alive && e.isAce) this.damageEnemy(e, 99999, e.x, e.z, true, 'explosive');
      }
    }
  }

  public getStateSnapshot(): GameStateSnapshot {
    const pos = this.ready ? this.getPlayerPos() : { x: 0, y: 0, z: 220 };
    const u = this.ready ? this.getControlledWalker() : null;
    const st = u ? this.getUnitStats(u) : this.stats;
    const ch = getChapterByMapId(this.currentMapId);
    const obj = this.evaluateClearConditions();
    return {
      screen: this.screen,
      modeId: this.activePlugin ? this.activePlugin.modeId : 'story',
      allyUnitsAlive: this.allyUnits.filter((a) => a.alive && !a.evacuated).length,
      allyUnitsTotal: this.allyUnits.length,
      backupWalkersLeft: this.spareWalkerCount,
      mapId: this.currentMapId,
      chapterNum: ch.chapterNum,
      missionType: ch.clearCondition.missionType,
      missionPhase: this.missionPhase,
      targetsRemaining: this.destructibleTargets.filter((t) => t.alive).length,
      defenseHpPct: this.defenseTarget
        ? Math.max(0, Math.round((this.defenseTarget.hp / Math.max(1, this.defenseTarget.maxHp)) * 100))
        : null,
      defenseTimeLeft: this.defenseTarget ? Math.ceil(this.defenseTarget.timeLeft) : null,
      waveCurrent: this.defenseTarget ? this.defenseTarget.waveIndex : 0,
      waveTotal: this.defenseTarget ? this.defenseTarget.totalWaves : 0,
      missionClearTimer: Math.round(this.missionClearTimer * 100) / 100,
      missionClearedAwaitingProceed: this.missionClearedAwaitingProceed,
      missionClearHoldProgress: Math.round(this.missionClearHoldProgress * 1000) / 1000,
      score: this.lootValue + this.intelCount * 220 + this.kills * 50,
      lives: this.activeUnit === 'pilot' ? (this.pilot?.hp > 0 ? 1 : 0) : 2,
      credits: this.credits,
      lootValue: this.lootValue,
      intelCount: this.intelCount,
      kills: this.kills,
      pilotLevel: this.pilotProfile.level,
      pilotSp: this.pilotProfile.sp,
      pilotTrait: this.pilotProfile.trait,
      onFoot: this.activeUnit === 'pilot',
      activeUnit: this.activeUnit,
      wingmanOrder: this.wingmanOrder,
      wingmanPreset: this.wingmanPreset.id,
      wingmanAlive: this.wingman ? this.wingman.alive : false,
      wingmanTorsoHp: this.wingman ? Math.round(this.wingman.armor.torso) : 0,
      dismountedWalkerId: this.dismountedWalkerId,
      spareWalkerAvailable: this.spareWalkerAvailable,
      rearBasePos: this.world ? { x: Math.round(this.world.spareWalkerPos.x * 10) / 10, z: Math.round(this.world.spareWalkerPos.z * 10) / 10 } : null,
      bgmTrack: this.audio.getCurrentTrack(),
      audioMode: this.audio.getAudioMode(),
      extractionProgress: this.missionClearedAwaitingProceed
        ? Math.round(this.missionClearHoldProgress * 1000) / 1000
        : this.missionClearTimer > 0
        ? 1 - this.missionClearTimer / this.missionClearDuration
        : 0,
      extractionRoute: null,
      objectiveComplete: obj.allMet,
      clearConditionSummary: obj.summary,
      equippedWeapon: this.equipped.weaponR,
      salvageCount: this.missionSalvage.length,
      enemyPilotsAlive: this.enemyPilots.filter((ep) => ep.alive).length,
      lootSpotsRemaining: this.world ? this.world.lootNodes.filter((n) => !n.collected).length : 0,
      rivalsExtracting: 0,
      rivalsExtracted: this.rivalsExtractedCount,
      mapLimit: this.world ? this.world.mapLimit : 356,
      gamepadConnected: this.gamepad.isConnected(),
      debugMode: isDebugMode(),
      debugLogCount: getDebugLogCount(),
      player: {
        x: Math.round(pos.x * 10) / 10,
        y: Math.round(pos.y * 10) / 10,
        z: Math.round(pos.z * 10) / 10,
        torsoHp: u ? Math.round(u.armor.torso) : Math.round(this.pilot?.hp ?? 100),
        headHp: u ? Math.round(u.armor.head) : Math.round(this.pilot?.hp ?? 100),
        fuel: u ? Math.round(u.fuel) : st.maxFuel,
        maxFuel: st.maxFuel,
        weight: st.weight,
        ammo: u ? u.handR.ammo : this.pilot?.ammo ?? 0,
        dashing: u ? u.dashing : this.pilot?.dashTimer > 0,
        shotDashing: u ? u.shotDashTimer > 0 : false,
        shotDashCooldown: u ? Math.round(u.shotDashCooldown * 100) / 100 : 0,
        normalDashMode: this.normalDashMode,
        skillId: st.activeSkill.id,
        skillName: st.activeSkill.name,
        skillCooldown: u ? Math.round(u.skillCooldown * 100) / 100 : 0,
        skillMaxCooldown: st.effectiveSkillCooldown,
        overdriveTimer: u ? Math.round(u.overdriveTimer * 100) / 100 : 0,
      },
    };
  }
}

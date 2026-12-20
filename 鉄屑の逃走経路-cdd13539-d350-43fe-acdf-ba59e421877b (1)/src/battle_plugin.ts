import * as THREE from 'three';
import {
  BattleModeId,
  DefenseMissionConfig,
  EnemyArchetypeRole,
  MapId,
  MissionTargetConfig,
  ObjectiveCheckItem,
} from './types.js';
import { DamageType, EquippedLoadout, ProjectileVisualKind } from './parts.js';
import type { ArenaPersonaId } from './arena_ai.js';
import { LoadedModels, WalkerRig } from './entities.js';
import { WorldData } from './world.js';
import { EnemyVariantId } from './story.js';
import { CompassTargetItem, WorldMarkerItem } from './hud.js';

export type { BattleModeId };

export interface AllySquadUnit {
  id: number;
  unitUid: string;
  name: string;
  role: EnemyArchetypeRole;
  isTank: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  moveYaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  retreating: boolean;
  evacuated: boolean;
  pilotEjected: boolean;
  pilotAlive: boolean;
  pilotX: number;
  pilotZ: number;
  pilotRig?: WalkerRig;
  firepowerMult: number;
  speedMult: number;
  speed: number;
  fireCooldown: number;
  burstLeft: number;
  aiThinkTimer: number;
  targetEnemyId: number | null;
  goalX: number;
  goalZ: number;
  rig: WalkerRig;
  hpBarMesh: THREE.Mesh;
}

export interface BattleObjectiveEvaluation {
  allMet: boolean;
  failed?: boolean;
  failReason?: string;
  summary: string;
  missionTypeLabel: string;
  items: ObjectiveCheckItem[];
  metricLabel: string;
  metricValue: string;
}

export interface PluginEnemyRef {
  id: number;
  role: EnemyArchetypeRole;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isAce?: boolean;
}

export interface PluginDefenseTargetRef {
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  timeLeft: number;
  totalDuration: number;
  waveIndex: number;
  totalWaves: number;
}

export interface AllySpawnSpec {
  unitUid: string;
  name: string;
  role: EnemyArchetypeRole;
  x: number;
  z: number;
  hpRatio: number; // max HP multiplier (mod * armor training * pilot level)
  startHpPct?: number; // 1..100 initial HP percentage before sortie (default 100)
  firepowerMult?: number;
  speedMult?: number;
  goalX: number;
  goalZ: number;
}

export interface EnemySpawnOverride {
  hpMult?: number;
  damageMult?: number;
  pilotLevel?: number;
  pilotGender?: 'male' | 'female';
  customLabel?: string;
  suppressVariantDialogue?: boolean;
  customLoadout?: EquippedLoadout;
  armorTint?: number;
  accentTint?: number;
  visorColor?: number;
  scaleMult?: number;
  isArenaBoss?: boolean;
  arenaPersonaId?: ArenaPersonaId;
  arenaRank?: number;
  fireRateMult?: number;
  dashCdMult?: number;
  flightCdMult?: number;
  leadFactor?: number;
  spreadMult?: number;
  reactionDelay?: number;
  aggression?: number;
  speedMult?: number;
  comboStyle?:
    | 'none'
    | 'blade_rush'
    | 'barrage_salvo'
    | 'aerial_snipe'
    | 'strafe_burst'
    | 'kurogane_blade'
    | 'kurogane_final';
}

export interface BossCutinPayload {
  code: string;
  title: string;
  callsign: string;
  mechName: string;
  mechClass: string;
  entryLine: string;
  entryVoiceId?: string;
  accentColor: string;
  portraitId: string;
  gender?: 'male' | 'female';
}

export interface BattlePluginContext {
  scene: THREE.Scene;
  world: WorldData;
  models: LoadedModels;
  currentMapId: MapId;
  elapsedSec: number;
  kills: number;
  getPlayerPos(): { x: number; y: number; z: number };
  getFloorHeightAt(x: number, z: number, curY: number, radius: number): number;
  getEnemies(): readonly PluginEnemyRef[];
  getAllyUnits(): readonly AllySquadUnit[];
  getDefenseTarget(): PluginDefenseTargetRef | null;
  setBackupWalkerCount(count: number): void;
  getRemainingBackupWalkers(): number;
  spawnEnemy(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    role: EnemyArchetypeRole,
    alertedImmediately?: boolean,
    variantId?: EnemyVariantId,
    override?: EnemySpawnOverride
  ): void;
  spawnAllyUnit(spec: AllySpawnSpec): AllySquadUnit | null;
  spawnDefenseTarget(cfg: DefenseMissionConfig): void;
  spawnDestructibleTarget(cfg: MissionTargetConfig): void;
  spawnExplosion(x: number, y: number, z: number, scale: number): void;
  spawnSparks(x: number, y: number, z: number, colorHex: number, count: number): void;
  setPhaseBanner(text: string, durationSec: number, kind: 'clear' | 'phase' | 'defense'): void;
  setRadioMessage(msg: string): void;
  emitRadioLine?(speakerId: string, displayText: string, spokenText?: string, voiceId?: string): void;
  preloadVoices?(voiceIds: (string | undefined)[]): void;
  triggerBossCutin?(payload: BossCutinPayload): void;
  startArenaIntro?(payload: BossCutinPayload): void;
  playCustomBgm?(url: string, label: string): void;
  stopCustomBgm?(): void;
  playAlarm(freq?: number): void;
  playExtractionSiren(): void;
  playPickup?(): void;
  playPurchase?(): void;
  setAtmosphere?(opts: {
    skyColor: number;
    fogDensity: number;
    sunColor: number;
    sunIntensity: number;
    hemiSky: number;
    hemiGround: number;
  }): void;
  getActiveUnit?: () => 'lead' | 'wingman' | 'pilot';
  getCameraYaw?: () => number;
  getCameraPitch?: () => number;
  getLeadWalkerRig?: () => WalkerRig | null;
  isPrimaryFireHeld?: () => boolean;
  isSecondaryFireHeld?: () => boolean;
  addCameraShake?: (intensity: number) => void;
  getAudioContext?: () => AudioContext | null;
  getAudioDestination?: () => AudioNode | null;
  getParkedWalkerPos?: () => { x: number; y: number; z: number } | null;
  togglePilotDismount?: () => 'dismounted' | 'reboarded' | 'too_far' | 'none';
  healPlayer?: (opts: { pilotHp?: number; walkerArmor?: number; walkerFuel?: number }) => void;
  damagePlayerSurvival?: (amount: number, reason: string) => void;
  requestReturnToBase?: () => void;
  exitPointerLock?: () => void;
  playUiClick?: () => void;
  setAllyAdvanceGoal(x: number, z: number): void;
  spawnProjectile(opts: {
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
  }): void;
}

export interface BattleModePlugin {
  readonly modeId: BattleModeId;
  readonly modeName: string;
  readonly leadCallsign?: string;
  readonly wingmanCallsign?: string;
  readonly missionClearRadioText?: string;
  readonly disableStoryPursuit?: boolean;
  readonly disableWingman?: boolean;
  readonly supportBoundaryWithdrawal?: boolean;
  readonly isSandboxFrontier?: boolean;
  onMissionStart(ctx: BattlePluginContext): void;
  onStep(ctx: BattlePluginContext, dt: number): void;
  evaluateObjectives(ctx: BattlePluginContext): BattleObjectiveEvaluation;
  onKeyDown?(ctx: BattlePluginContext, code: string, repeat: boolean): boolean;
  onMouseDown?(ctx: BattlePluginContext, button: number): boolean;
  onInteract?(ctx: BattlePluginContext): boolean;
  getInteractPrompt?(ctx: BattlePluginContext): string | null;
  getGroundHeightOffset?(x: number, z: number): number;
  suppressDefaultCombatFire?(): boolean;
  onProjectileHitCheck?(
    ctx: BattlePluginContext,
    ox: number,
    oy: number,
    oz: number,
    nx: number,
    ny: number,
    nz: number,
    damage: number
  ): boolean;
  onMeleeHitCheck?(
    ctx: BattlePluginContext,
    x: number,
    z: number,
    fwdX: number,
    fwdZ: number,
    range: number,
    damage: number
  ): boolean;
  resolveAutoBattleOutcome?(
    ctx: BattlePluginContext,
    reason: 'withdrawal' | 'out_of_units'
  ): { cleared: boolean; label: string; summary: string };
  onEnemyKilled?(ctx: BattlePluginContext, info: { role: EnemyArchetypeRole; isAce: boolean }): void;
  onBeforeHudUpdate?(
    ctx: BattlePluginContext,
    project: (wx: number, wy: number, wz: number) => { sx: number; sy: number; inFront: boolean },
    clampEdge: (sx: number, sy: number, inFront: boolean) => { mx: number; my: number; offscreen: boolean },
    worldMarkers: WorldMarkerItem[],
    compassTargets: CompassTargetItem[]
  ): void;
  onDebugCompleteObjective?(ctx: BattlePluginContext): void;
  onMissionEnd?(ctx: BattlePluginContext, cleared: boolean): Record<string, unknown>;
  cleanup?(ctx: BattlePluginContext): void;
}

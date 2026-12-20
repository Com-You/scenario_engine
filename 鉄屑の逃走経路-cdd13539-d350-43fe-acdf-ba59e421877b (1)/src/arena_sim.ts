import {
  applyArenaParityArmorDamage,
  ARENA_AI_MELEE_TUNING,
  ARENA_PERSONA_PROFILES,
  ArenaParityState,
  ArenaPersonaId,
  ArenaRankSkill,
  createArenaParityState,
  getArenaArmPenalties,
  getArenaHeadPenalties,
  getArenaLegSpeedMult,
  getArenaMaxTorsoHp,
} from './arena_ai.js';
import {
  ArenaPilotSpec,
  ensureArenaPilotsRegistered,
  getArenaPilotByRank,
} from './arena_pilots.js';
import {
  buildTestPlayerPilotProfile,
  getExpectedLoadoutTierForRank,
  LoadoutTier,
  TEST_PLAYER_PERSONA_LIST,
  TEST_PLAYER_PERSONAS,
  TestPlayerPersona,
  TestPlayerPersonaId,
} from './arena_test_personas.js';
import { DamageType, EquippedLoadout } from './parts.js';
import { buildEnemyPilotProfile } from './pilot.js';

interface SimBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const ARENA_LIMIT = 84;
const SHOT_DASH_DURATION = 0.21;
const SHOT_DASH_COOLDOWN = 0.72;

function buildArenaSimColliders(): SimBox[] {
  const boxes: SimBox[] = [];
  const addBox = (cx: number, by: number, cz: number, sx: number, sy: number, sz: number) => {
    boxes.push({
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minY: by,
      maxY: by + sy,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5,
    });
  };
  // 4 Tactical Cover Pillars
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(sx * 28, 0, sz * 24, 8.2, 12.5, 8.2);
      addBox(sx * 18, 0, sz * 44, 11.0, 4.8, 3.2);
    }
    // Outer flank blast walls
    addBox(sx * 46, 0, 0, 4.2, 6.2, 16.0);
    // Elevated East & West firing decks + ramps
    addBox(sx * 68, 0, 0, 18, 7.5, 44);
    for (const sz of [-1, 1]) {
      addBox(sx * 68, 0, sz * 26, 14, 5.0, 8);
      addBox(sx * 68, 0, sz * 34, 14, 2.5, 8);
    }
  }
  return boxes;
}

const SIM_COLLIDERS = buildArenaSimColliders();

/** Deterministic PRNG (Mulberry32) so balance tests are reproducible */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simSegmentHitsBox(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  height: number
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  for (const c of SIM_COLLIDERS) {
    if (height >= c.maxY - 0.1 || height <= c.minY) continue;
    let tMin = 0;
    let tMax = 1;
    if (Math.abs(dx) < 1e-6) {
      if (ax < c.minX || ax > c.maxX) continue;
    } else {
      let t1 = (c.minX - ax) / dx;
      let t2 = (c.maxX - ax) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }
    if (Math.abs(dz) < 1e-6) {
      if (az < c.minZ || az > c.maxZ) continue;
    } else {
      let t1 = (c.minZ - az) / dz;
      let t2 = (c.maxZ - az) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }
    if (tMax >= 0 && tMin <= 1) return true;
  }
  return false;
}

function simResolveHorizontal(x: number, z: number, y: number, radius: number): { x: number; z: number } {
  let nx = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, x));
  let nz = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, z));
  for (const c of SIM_COLLIDERS) {
    if (y >= c.maxY - 0.6 || y + 5.0 <= c.minY) continue;
    const closestX = Math.max(c.minX, Math.min(c.maxX, nx));
    const closestZ = Math.max(c.minZ, Math.min(c.maxZ, nz));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 1e-5) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        nx += (dx / d) * push;
        nz += (dz / d) * push;
      } else {
        const penL = Math.abs(nx - c.minX);
        const penR = Math.abs(c.maxX - nx);
        const penT = Math.abs(nz - c.minZ);
        const penB = Math.abs(c.maxZ - nz);
        const m = Math.min(penL, penR, penT, penB);
        if (m === penL) nx = c.minX - radius;
        else if (m === penR) nx = c.maxX + radius;
        else if (m === penT) nz = c.minZ - radius;
        else nz = c.maxZ + radius;
      }
    }
  }
  return {
    x: Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, nx)),
    z: Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, nz)),
  };
}

function simFloorHeightAt(x: number, z: number, curY: number, radius: number): number {
  let floor = 0;
  for (const c of SIM_COLLIDERS) {
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ &&
      curY >= c.maxY - 1.1
    ) {
      floor = Math.max(floor, c.maxY);
    }
  }
  return floor;
}

function simFindCoverPoint(ex: number, ez: number, tx: number, tz: number): { x: number; z: number } | null {
  const dx = tx - ex;
  const dz = tz - ez;
  const d = Math.hypot(dx, dz) || 1;
  const dirX = dx / d;
  const dirZ = dz / d;
  let bestX = 0;
  let bestZ = 0;
  let bestDist = Infinity;
  for (const c of SIM_COLLIDERS) {
    if (c.maxY < 4.0) continue;
    const w = c.maxX - c.minX;
    const dep = c.maxZ - c.minZ;
    if (w > 24 || dep > 24) continue;
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const r = Math.max(w, dep) * 0.5 + 3.2;
    const candX = cx - dirX * r;
    const candZ = cz - dirZ * r;
    if (Math.abs(candX) > ARENA_LIMIT - 4 || Math.abs(candZ) > ARENA_LIMIT - 4) continue;
    const distMe = Math.hypot(candX - ex, candZ - ez);
    if (distMe < 52 && distMe < bestDist && simSegmentHitsBox(candX, candZ, tx, tz, 3.6)) {
      bestDist = distMe;
      bestX = candX;
      bestZ = candZ;
    }
  }
  return bestDist < Infinity ? { x: bestX, z: bestZ } : null;
}

interface SimUnit {
  side: 'player' | 'opponent';
  label: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  dashing: boolean;
  flying: boolean;
  flightTimer: number;
  flightCooldown: number;
  flightTargetAlt: number;
  evadeReactTimer: number;
  recentDamage: number;
  parity: ArenaParityState;
  shotDashesUsed: number;
  packsUsed: number;
  shotsFired: number;
  shotsHit: number;
}

interface SimProjectile {
  owner: 'player' | 'opponent';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  damageType: DamageType;
  gravity: number;
  drag: number;
  accel: number;
  splashRadius: number;
  homing: boolean;
  life: number;
  weaponName: string;
}

interface SimSmoke {
  x: number;
  y: number;
  z: number;
  radius: number;
  life: number;
}

interface SimDrone {
  owner: 'player' | 'opponent';
  life: number;
  fireCooldown: number;
  fireInterval: number;
  damage: number;
  healPerSec: number;
}

export interface ArenaMatchResult {
  winner: 'player' | 'opponent' | 'timeout';
  durationSec: number;
  playerTorsoPct: number;
  opponentTorsoPct: number;
  playerOverheats: number;
  opponentOverheats: number;
  playerLimbBreaks: { head: boolean; arms: boolean; legs: boolean };
  opponentLimbBreaks: { head: boolean; arms: boolean; legs: boolean };
  playerShotDashes: number;
  opponentShotDashes: number;
  playerAccuracyPct: number;
  opponentAccuracyPct: number;
  eventLog: string[];
}

export interface ArenaBatchSummary {
  playerPersonaId: TestPlayerPersonaId;
  playerPersonaName: string;
  loadoutTier: LoadoutTier;
  opponentRank: number;
  opponentName: string;
  opponentMechName: string;
  opponentPersonaId: ArenaPersonaId;
  opponentPersonaName: string;
  matches: number;
  playerWins: number;
  opponentWins: number;
  timeouts: number;
  winRatePct: number;
  avgDurationSec: number;
  avgPlayerTorsoPct: number;
  avgOpponentTorsoPct: number;
  playerOverheatAvg: number;
  opponentOverheatAvg: number;
  playerLimbBreakPct: { head: number; arms: number; legs: number };
  opponentLimbBreakPct: { head: number; arms: number; legs: number };
  sampleLog: string[];
}

function buildSimUnit(
  side: 'player' | 'opponent',
  label: string,
  x: number,
  z: number,
  yaw: number,
  loadout: EquippedLoadout,
  pilotProfile: ReturnType<typeof buildTestPlayerPilotProfile>,
  personaId: ArenaPersonaId,
  rank: number,
  skillOverride?: Partial<ArenaRankSkill>
): SimUnit {
  const parity = createArenaParityState(loadout, pilotProfile, personaId, rank);
  if (skillOverride) {
    parity.skill = { ...parity.skill, ...skillOverride };
  }
  return {
    side,
    label,
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    grounded: true,
    dashing: false,
    flying: false,
    flightTimer: 0,
    flightCooldown: 1.0,
    flightTargetAlt: 12,
    evadeReactTimer: 0,
    recentDamage: 0,
    parity,
    shotDashesUsed: 0,
    packsUsed: 0,
    shotsFired: 0,
    shotsHit: 0,
  };
}

export function simulateArenaMatch(opts: {
  playerPersonaId: TestPlayerPersonaId;
  opponentRank: number;
  loadoutTier?: LoadoutTier;
  customPlayerLoadout?: EquippedLoadout;
  seed?: number;
  maxDurationSec?: number;
  recordLog?: boolean;
}): ArenaMatchResult {
  ensureArenaPilotsRegistered();
  const rng = makeRng(opts.seed ?? 1337);
  const playerPersona: TestPlayerPersona = TEST_PLAYER_PERSONAS[opts.playerPersonaId];
  const tier: LoadoutTier = opts.loadoutTier ?? getExpectedLoadoutTierForRank(opts.opponentRank);
  const playerLoadout = opts.customPlayerLoadout ?? playerPersona.loadouts[tier];
  const playerPilot = buildTestPlayerPilotProfile(playerPersona, tier);

  const oppSpec: ArenaPilotSpec =
    getArenaPilotByRank(opts.opponentRank) ?? getArenaPilotByRank(100)!;
  const oppPilot = buildEnemyPilotProfile({
    tier: 'ace',
    role: oppSpec.role,
    chapterNum: 3,
    levelOverride: oppSpec.pilotLevel,
  });

  const playerUnit = buildSimUnit(
    'player',
    `試験機[${playerPersona.nameJa}]`,
    0,
    52,
    0,
    playerLoadout,
    playerPilot,
    playerPersona.behaviorPersona,
    50,
    {
      reactionDelay: playerPersona.reactionDelay,
      leadAccuracy: playerPersona.leadAccuracy,
      aimErrorMult: playerPersona.aimErrorMult,
      aimJitterRad: playerPersona.aimJitterRad,
      heatDiscipline: playerPersona.heatDiscipline,
      coverDiscipline: playerPersona.coverDiscipline,
      shotDashEvasionRate: playerPersona.shotDashEvasionRate,
      packTacticalRate: playerPersona.packTacticalRate,
      dualFireEfficiency: playerPersona.dualFireEfficiency,
    }
  );

  const oppUnit = buildSimUnit(
    'opponent',
    `#${String(oppSpec.rank).padStart(3, '0')} ${oppSpec.name}`,
    0,
    -52,
    Math.PI,
    oppSpec.loadout,
    oppPilot,
    oppSpec.personaId,
    oppSpec.rank
  );

  const projectiles: SimProjectile[] = [];
  const smokes: SimSmoke[] = [];
  const drones: SimDrone[] = [];
  const log: string[] = [];
  const pushLog = (t: number, msg: string) => {
    if (opts.recordLog && log.length < 48) {
      log.push(`[${t.toFixed(1)}s] ${msg}`);
    }
  };

  pushLog(
    0,
    `開戦: ${playerUnit.label} (最大耐久${getArenaMaxTorsoHp(playerUnit.parity.stats)}) vs ${oppUnit.label} [${oppUnit.parity.persona.nameJa}] (最大耐久${getArenaMaxTorsoHp(oppUnit.parity.stats)})`
  );

  const dt = 0.05; // 20 Hz deterministic simulation step
  const maxTime = opts.maxDurationSec ?? 120;
  let elapsed = 0;

  const isInSmoke = (x: number, y: number, z: number) => {
    for (const s of smokes) {
      if (s.life > 0 && Math.hypot(x - s.x, z - s.z) <= s.radius && Math.abs(y - s.y) <= 10) {
        return true;
      }
    }
    return false;
  };

  const stepUnit = (me: SimUnit, foe: SimUnit) => {
    const ap = me.parity;
    const st = ap.stats;
    const persona = ap.persona;
    const skill = ap.skill;
    const radius = st.locomotion === 'tank' ? 2.65 : st.weight > 125 ? 2.35 : 2.0;

    me.flightCooldown = Math.max(0, me.flightCooldown - dt);
    me.evadeReactTimer = Math.max(0, me.evadeReactTimer - dt);
    me.recentDamage = Math.max(0, me.recentDamage - dt * 16);
    ap.shotDashCooldown = Math.max(0, ap.shotDashCooldown - dt);
    ap.shoulderCooldown = Math.max(0, ap.shoulderCooldown - dt);
    ap.packCooldown = Math.max(0, ap.packCooldown - dt);
    ap.zigZagTimer = Math.max(0, ap.zigZagTimer - dt);
    ap.coverHoldTimer = Math.max(0, ap.coverHoldTimer - dt);
    ap.meleeRecoveryTimer = Math.max(0, ap.meleeRecoveryTimer - dt);
    ap.meleeGlobalCooldown = Math.max(0, ap.meleeGlobalCooldown - dt);

    const isOpponent = me.side === 'opponent';
    const TMelee = ARENA_AI_MELEE_TUNING;
    const hasMeleeEquip = Boolean(st.weaponRSpec.isMelee) || Boolean(st.weaponLSpec.isMelee);
    const isOppMeleeOrInfighter = isOpponent && (hasMeleeEquip || persona.id === 'infighter');

    for (const hand of [ap.handR, ap.handL]) {
      hand.fireCooldown = Math.max(0, hand.fireCooldown - dt);
      if (hand.reloading) {
        hand.reloadTimer -= dt;
        if (hand.reloadTimer <= 0) {
          hand.reloading = false;
          const take = Math.min(hand.maxAmmo - hand.ammo, hand.reserveAmmo);
          hand.ammo += take;
          hand.reserveAmmo -= take;
        }
      }
    }

    const dx = foe.x - me.x;
    const dz = foe.z - me.z;
    const d = Math.hypot(dx, dz);
    const nx = dx / Math.max(0.01, d);
    const nz = dz / Math.max(0.01, d);
    const perpX = -nz * ap.zigZagSign;
    const perpZ = nx * ap.zigZagSign;
    me.yaw = Math.atan2(-dx, -dz);

    // Advance opponent telegraphed melee windup to impact
    if (isOpponent && ap.meleeWindupTimer > 0) {
      if (ap.overheated) {
        ap.meleeWindupTimer = 0;
      } else {
        ap.meleeWindupTimer = Math.max(0, ap.meleeWindupTimer - dt);
        if (ap.meleeWindupTimer <= 0) {
          const isLeft = ap.meleeWindupIsLeft;
          const hand = isLeft ? ap.handL : ap.handR;
          const spec = isLeft ? st.weaponLSpec : st.weaponRSpec;
          const partName = isLeft ? st.weaponL.name : st.weaponR.name;
          const armPen = getArenaArmPenalties(ap.armor.arms);
          const cadenceMult = 1.0 + Math.pow(1 - skill.dualFireEfficiency, 1.15) * 1.45;
          const isHeavyMelee = spec.damage >= 120 || spec.damageType === 'blunt' || spec.fireInterval >= 0.65;
          hand.fireCooldown = Math.max(
            TMelee.minHandCooldown,
            spec.fireInterval * armPen.fireIntervalMult * st.meleeCooldownMult * cadenceMult * TMelee.meleeCooldownMult
          );
          ap.meleeGlobalCooldown =
            TMelee.globalCooldownLowRank + (TMelee.globalCooldownHighRank - TMelee.globalCooldownLowRank) * skill.prog;
          ap.meleeRecoveryTimer = isHeavyMelee ? TMelee.recoveryHeavy : TMelee.recoveryLight;
          ap.heat = Math.min(100, ap.heat + spec.heatPerShot);
          me.shotsFired += 1;
          const range = (spec.meleeRange ?? 9.5) + 0.35;
          const foeSpd = Math.hypot(foe.vx, foe.vz);
          const meleeHitChance =
            foe.parity.shotDashTimer > 0 || d > range || Math.abs(foe.y - me.y) > 4.8
              ? 0
              : foeSpd > 18
              ? 0.35 + 0.35 * skill.leadAccuracy
              : 0.85;
          if (rng() <= meleeHitChance) {
            const mDmg = Math.max(12, Math.round(spec.damage * st.damageMult * st.meleeDamageMult * TMelee.meleeDamageMult));
            const prevHead = foe.parity.armor.head;
            const prevArms = foe.parity.armor.arms;
            const prevLegs = foe.parity.armor.legs;
            applyArenaParityArmorDamage(foe.parity.armor, foe.parity.stats, mDmg, spec.damageType, {
              relY: 3.5,
              localX: 0,
            });
            foe.recentDamage += mDmg * 0.4;
            me.shotsHit += 1;
            if (prevHead > 0 && foe.parity.armor.head <= 0) foe.parity.limbBreaks.head = true;
            if (prevArms > 0 && foe.parity.armor.arms <= 0) foe.parity.limbBreaks.arms = true;
            if (prevLegs > 0 && foe.parity.armor.legs <= 0) foe.parity.limbBreaks.legs = true;
            pushLog(elapsed, `${me.label} 近接命中 [${partName}] → ${foe.label} 胴:${Math.round(foe.parity.armor.torso)}%`);
          }
        }
      }
    }
    const inMeleeWindup = isOpponent && ap.meleeWindupTimer > 0;
    const inMeleeRecovery = isOpponent && ap.meleeRecoveryTimer > 0;
    const inMeleeLock = inMeleeWindup || inMeleeRecovery;

    const headPen = getArenaHeadPenalties(ap.armor.head);
    const targetSmoked = isInSmoke(foe.x, foe.y, foe.z) || isInSmoke(me.x, me.y, me.z);
    const smokeBlocksLOS = targetSmoked && d >= 14.0;
    const effRange = (135 + st.radarBonus) * headPen.rangeMult * (targetSmoked ? 0.30 : 1.0);
    const losH = Math.max(2.6, (me.y + foe.y) * 0.5 + 3.0);
    const hasLOS = !smokeBlocksLOS && d < effRange && !simSegmentHitsBox(me.x, me.z, foe.x, foe.z, losH);

    // Overheat state machine
    if (ap.heat >= st.overheatLimit) {
      if (!ap.overheated) {
        ap.overheated = true;
        ap.overheatCount += 1;
        me.dashing = false;
        me.flying = false;
        pushLog(elapsed, `${me.label} オーバーヒート発生！ (熱量:${Math.round(ap.heat)}%)`);
      }
    } else if (ap.overheated && ap.heat < st.overheatLimit * 0.65) {
      ap.overheated = false;
    }

    const effCoolThresh =
      persona.heatCoolThreshold + (1 - skill.heatDiscipline) * (st.overheatLimit - persona.heatCoolThreshold);
    if (ap.heat >= effCoolThresh) {
      ap.coolingLanding = true;
    } else if (ap.heat <= persona.heatResumeThreshold) {
      ap.coolingLanding = false;
    }

    // Backpack activation
    if (ap.packCharges > 0 && ap.packCooldown <= 0) {
      const bp = st.backpackSpec;
      const wantPack =
        (bp.kind === 'smoke' &&
          (me.recentDamage > 14 || ap.coolingLanding || ap.armor.torso < 72) &&
          rng() < dt * (1.8 * persona.packBias * skill.packTacticalRate)) ||
        (bp.kind === 'drone' &&
          !drones.some((dr) => dr.owner === me.side) &&
          (d < 70 || ap.armor.torso < 85) &&
          rng() < dt * (2.2 * persona.packBias * skill.packTacticalRate)) ||
        (bp.kind === 'overboost' &&
          ap.heat >= 62 &&
          rng() < dt * (2.6 * persona.packBias * skill.packTacticalRate)) ||
        (bp.kind === 'missile' &&
          hasLOS &&
          d > 18 &&
          d < 86 &&
          rng() < dt * (1.4 * persona.packBias * skill.packTacticalRate));

      if (wantPack) {
        ap.packCharges -= 1;
        ap.packCooldown = bp.cooldown * st.ordnanceCooldownMult;
        me.packsUsed += 1;
        if (bp.kind === 'smoke') {
          smokes.push({ x: me.x, y: me.y, z: me.z, radius: bp.smokeRadius ?? 19, life: bp.smokeDuration ?? 8.5 });
          pushLog(elapsed, `${me.label} 煙幕展開 (${st.pack.name})`);
        } else if (bp.kind === 'drone') {
          drones.push({
            owner: me.side,
            life: bp.droneDuration ?? 15,
            fireCooldown: 0.4,
            fireInterval: bp.droneFireInterval ?? 0.48,
            damage: bp.droneDamage ?? 20,
            healPerSec: bp.droneHealPerSec ?? 0,
          });
          pushLog(elapsed, `${me.label} ドローン展開 (${st.pack.name})`);
        } else if (bp.kind === 'overboost') {
          ap.heat = Math.max(0, ap.heat - (bp.overboostCool ?? 45));
          ap.overheated = false;
          ap.coolingLanding = false;
          pushLog(elapsed, `${me.label} 強制冷却・過給発動`);
        } else if (bp.kind === 'missile') {
          const salvo = bp.salvoCount ?? 4;
          for (let m = 0; m < salvo; m++) {
            const fan = (m - (salvo - 1) * 0.5) * 0.25;
            const vx = foe.x - me.x + perpX * fan * d * 0.35;
            const vy = Math.max(5, 9 + d * 0.12);
            const vz = foe.z - me.z + perpZ * fan * d * 0.35;
            const len = Math.hypot(vx, vy, vz) || 1;
            projectiles.push({
              owner: me.side,
              x: me.x,
              y: me.y + 4.4,
              z: me.z,
              vx: (vx / len) * 62,
              vy: (vy / len) * 62,
              vz: (vz / len) * 62,
              damage: Math.round((bp.damage ?? 26) * st.damageMult),
              damageType: 'explosive',
              gravity: 6.5,
              drag: 0,
              accel: 36,
              splashRadius: bp.splashRadius ?? 3.6,
              homing: true,
              life: 2.8,
              weaponName: st.pack.name,
            });
            me.shotsFired += 1;
          }
        }
      }
    }

    // Reactive Shot-Dash
    const shotDashing = ap.shotDashTimer > 0 && !inMeleeLock;
    if (ap.shotDashTimer > 0) {
      ap.shotDashTimer = inMeleeLock ? 0 : Math.max(0, ap.shotDashTimer - dt);
    }

    const doShotDash = (dirX: number, dirZ: number): boolean => {
      if (inMeleeLock || ap.shotDashCooldown > 0 || ap.shotDashTimer > 0 || ap.overheated || ap.heat >= st.overheatLimit) return false;
      const len = Math.hypot(dirX, dirZ) || 1;
      const dxN = dirX / len;
      const dzN = dirZ / len;
      const burstMult = isOpponent
        ? isOppMeleeOrInfighter
          ? TMelee.meleeShotDashBurstMult
          : TMelee.otherShotDashBurstMult
        : 1.72;
      const burst = 21.5 * st.speedMult * st.dashMult * burstMult * (me.grounded ? 1.0 : 1.05);
      ap.shotDashTimer = SHOT_DASH_DURATION;
      ap.shotDashCooldown = isOpponent
        ? isOppMeleeOrInfighter
          ? TMelee.meleeShotDashCooldown
          : TMelee.otherShotDashCooldown
        : SHOT_DASH_COOLDOWN;
      ap.shotDashDirX = dxN;
      ap.shotDashDirZ = dzN;
      ap.shotDashSpeed = burst;
      me.vx = dxN * burst * 1.08;
      me.vz = dzN * burst * 1.08;
      ap.heat = Math.min(98, ap.heat + 8.5 * st.dashHeatMult);
      me.shotDashesUsed += 1;
      return true;
    };

    if (!shotDashing && !inMeleeLock && ap.shotDashCooldown <= 0 && !ap.overheated && me.evadeReactTimer <= 0 && st.locomotion !== 'tank') {
      let threatX = 0;
      let threatZ = 0;
      let threatFound = false;
      for (const p of projectiles) {
        if (p.owner === me.side) continue;
        const pdx = me.x - p.x;
        const pdz = me.z - p.z;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist < 32 && Math.abs(me.y + 2.6 - p.y) < 7.0 && pdx * p.vx + pdz * p.vz > 0) {
          const pSpd = Math.hypot(p.vx, p.vz) || 1;
          threatX = -(p.vz / pSpd) * ap.zigZagSign;
          threatZ = (p.vx / pSpd) * ap.zigZagSign;
          threatFound = true;
          break;
        }
      }
      if (threatFound) {
        const maxEvade = isOppMeleeOrInfighter ? 0.52 : 0.85;
        const evadeProb = Math.min(maxEvade, skill.shotDashEvasionRate * persona.shotDashBias);
        if (rng() < evadeProb) {
          ap.zigZagSign *= -1;
          doShotDash(threatX, threatZ);
        }
        me.evadeReactTimer = skill.reactionDelay + (isOppMeleeOrInfighter ? 0.45 : 0.2);
      }
    }

    // Cover decision
    const bothReloading = ap.handR.reloading && ap.handL.reloading;
    const anyReloading = ap.handR.reloading || ap.handL.reloading;
    const wantsCover =
      (ap.overheated ||
        (ap.coolingLanding && persona.coverBias >= 0.9) ||
        (persona.id === 'heavy_suppressor' && anyReloading) ||
        (persona.id === 'cunning_tactical' && (bothReloading || me.recentDamage > 16)) ||
        (bothReloading && persona.coverBias >= 0.7)) &&
      rng() < skill.coverDiscipline * persona.coverBias;

    if (wantsCover && ap.coverHoldTimer <= 0) {
      const cov = simFindCoverPoint(me.x, me.z, foe.x, foe.z);
      if (cov) {
        ap.coverTargetX = cov.x;
        ap.coverTargetZ = cov.z;
        ap.coverHoldTimer = 2.0 + rng() * 1.2;
      }
    }
    if (ap.coverHoldTimer <= 0 || (!ap.overheated && !anyReloading && !ap.coolingLanding && me.recentDamage < 8)) {
      ap.coverTargetX = null;
      ap.coverTargetZ = null;
    }

    if (ap.zigZagTimer <= 0) {
      ap.zigZagSign *= -1;
      ap.zigZagTimer = persona.id === 'infighter' ? 1.25 + rng() * 0.85 : 1.5 + rng() * 1.2;
    }

    let moveDirX = 0;
    let moveDirZ = 0;
    let wantDash = false;

    if (ap.coverTargetX !== null && ap.coverTargetZ !== null) {
      const cdx = ap.coverTargetX - me.x;
      const cdz = ap.coverTargetZ - me.z;
      const cd = Math.hypot(cdx, cdz);
      if (cd > 2.5) {
        moveDirX = cdx / cd;
        moveDirZ = cdz / cd;
        wantDash = !inMeleeLock && cd > 12 && !ap.coolingLanding && !ap.overheated;
      }
    } else if (persona.id === 'infighter') {
      if (d > persona.idealRange) {
        moveDirX = nx * 0.74 + perpX * 0.67;
        moveDirZ = nz * 0.74 + perpZ * 0.67;
        wantDash = !inMeleeLock && d > (isOpponent ? 30 : 22) && !ap.coolingLanding && !ap.overheated;
        if (
          !inMeleeLock &&
          d > (isOpponent ? 20 : 14) &&
          d < 36 &&
          hasLOS &&
          !shotDashing &&
          ap.shotDashCooldown <= 0 &&
          !ap.coolingLanding &&
          rng() < dt * (isOpponent ? 0.75 * skill.shotDashEvasionRate + 0.12 : 2.4 * skill.shotDashEvasionRate + 0.5)
        ) {
          doShotDash(nx * 0.62 + perpX * 0.78, nz * 0.62 + perpZ * 0.78);
        }
      } else {
        moveDirX = perpX * 0.95 + nx * 0.15;
        moveDirZ = perpZ * 0.95 + nz * 0.15;
      }
    } else if (persona.id === 'outrange_sniper') {
      if (d < persona.kiteDist) {
        moveDirX = -nx * 0.82 + perpX * 0.56;
        moveDirZ = -nz * 0.82 + perpZ * 0.56;
        wantDash = !ap.coolingLanding && !ap.overheated;
        if (d < 24 && !shotDashing && ap.shotDashCooldown <= 0 && !ap.coolingLanding && rng() < dt * (2.6 * skill.shotDashEvasionRate + 0.4)) {
          doShotDash(-nx * 0.85 + perpX * 0.5, -nz * 0.85 + perpZ * 0.5);
        }
      } else if (d > persona.maxRange) {
        moveDirX = nx * 0.7 + perpX * 0.5;
        moveDirZ = nz * 0.7 + perpZ * 0.5;
      } else {
        moveDirX = perpX * 0.75;
        moveDirZ = perpZ * 0.75;
      }
    } else if (persona.id === 'aerial_ace') {
      const radial = d > persona.maxRange ? 0.55 : d < persona.minRange ? -0.45 : 0.1;
      moveDirX = nx * radial + perpX * 0.92;
      moveDirZ = nz * radial + perpZ * 0.92;
      wantDash = !inMeleeLock && !me.grounded && !ap.coolingLanding && !ap.overheated && d > 28;
    } else if (persona.id === 'heavy_suppressor') {
      const radial = d > persona.maxRange ? 0.65 : d < persona.minRange ? -0.45 : 0.0;
      moveDirX = nx * radial + perpX * 0.56;
      moveDirZ = nz * radial + perpZ * 0.56;
      wantDash = !inMeleeLock && d > 62 && !ap.coolingLanding && !ap.overheated && st.locomotion !== 'tank';
    } else {
      const radial = d > persona.maxRange ? 0.58 : d < persona.minRange ? -0.42 : 0.14;
      moveDirX = nx * radial + perpX * 0.90;
      moveDirZ = nz * radial + perpZ * 0.90;
      wantDash = !inMeleeLock && !hasLOS && d > 24 && !ap.coolingLanding && !ap.overheated;
    }

    const mLen = Math.hypot(moveDirX, moveDirZ);
    if (mLen > 0.01) {
      moveDirX /= mLen;
      moveDirZ /= mLen;
    }

    // Flight management
    const maxAlt = st.locomotion === 'hover' ? 38.0 : st.locomotion === 'tank' ? 24.0 : 32.0;
    const canFly = !inMeleeLock && st.locomotion !== 'tank' && !ap.overheated && !ap.coolingLanding && ap.heat < effCoolThresh;
    if (canFly && !me.flying && me.flightCooldown <= 0) {
      const fRate = persona.id === 'aerial_ace' ? 2.1 : !hasLOS && d > 18 ? 0.9 : 0.45 * persona.flightBias;
      if (rng() < dt * fRate) {
        me.flying = true;
        if (me.grounded) {
          me.vy = st.jumpPower;
          me.grounded = false;
        }
        me.flightTargetAlt = persona.id === 'aerial_ace' ? Math.min(maxAlt, 12 + rng() * 9) : Math.min(maxAlt, 8 + rng() * 6);
        me.flightTimer = persona.id === 'aerial_ace' ? 2.2 + rng() * 1.2 : 1.4 + rng() * 1.0;
        me.flightCooldown = persona.id === 'aerial_ace' ? 2.2 : 3.6;
      }
    }
    if (me.flying && (inMeleeLock || ap.coolingLanding || ap.overheated || ap.heat >= effCoolThresh)) {
      me.flying = false;
    }

    // Movement physics (moderated for opponent melee/infighter & windup/recovery)
    me.dashing = !inMeleeLock && wantDash && !shotDashing && !ap.overheated && !ap.coolingLanding && mLen > 0.01;
    const isBoosting = me.dashing || shotDashing;
    const legMult = getArenaLegSpeedMult(ap.armor.legs, isBoosting);
    const groundRunBonus = isOppMeleeOrInfighter ? 0.18 : 0.46;
    const normalDashMult = !isBoosting && me.grounded ? 1.0 + groundRunBonus * Math.min(1, ap.armor.legs / 60) : 1.0;
    const dashMult = me.dashing ? (isOppMeleeOrInfighter ? Math.min(st.dashMult, 1.38) : st.dashMult) : normalDashMult;
    const airMult = me.grounded ? 1.0 : 1.18;
    const meleePaceMult = inMeleeWindup
      ? TMelee.windupSpeedMult
      : inMeleeRecovery
      ? TMelee.recoverySpeedMult
      : isOppMeleeOrInfighter && d < 36
      ? TMelee.meleeApproachSpeedMult
      : 1.0;
    const targetSpd = 21.5 * st.speedMult * legMult * dashMult * airMult * meleePaceMult;

    if (shotDashing) {
      const progress = 1 - ap.shotDashTimer / SHOT_DASH_DURATION;
      const burstSpd = ap.shotDashSpeed * (1.15 - 0.55 * progress);
      const a = 1 - Math.exp(-36 * dt);
      me.vx += (ap.shotDashDirX * burstSpd - me.vx) * a;
      me.vz += (ap.shotDashDirZ * burstSpd - me.vz) * a;
    } else {
      const a = 1 - Math.exp(-(me.grounded ? 22 : 14) * st.accelMult * (me.dashing ? 1.65 : 1.15) * dt);
      me.vx += (moveDirX * targetSpd - me.vx) * a;
      me.vz += (moveDirZ * targetSpd - me.vz) * a;
    }

    const resPos = simResolveHorizontal(me.x + me.vx * dt, me.z + me.vz * dt, me.y, radius);
    me.x = resPos.x;
    me.z = resPos.z;

    if (me.dashing && !shotDashing) {
      ap.heat = Math.min(98, ap.heat + 5.5 * st.dashHeatMult * dt);
    }

    if (me.flying && st.locomotion !== 'tank') {
      me.flightTimer -= dt;
      ap.heat = Math.min(100, ap.heat + 11.5 * st.dashHeatMult * dt);
      const lift = me.y < me.flightTargetAlt ? st.flightThrust * 1.08 : 26.2;
      me.vy = Math.min(18.5, me.vy + (lift - 26.0) * (me.vy < 0 ? 1.55 : 1.0) * dt);
      if (me.flightTimer <= 0 || ap.heat >= st.overheatLimit) me.flying = false;
    } else {
      me.vy -= 26.0 * dt;
    }

    const floorY = simFloorHeightAt(me.x, me.z, me.y, radius);
    me.y += me.vy * dt;
    if (me.y <= floorY) {
      me.y = floorY;
      me.vy = 0;
      me.grounded = true;
      me.flying = false;
    } else {
      me.grounded = false;
    }

    if (!me.flying && !me.dashing && !shotDashing) {
      const highHeatBoost = ap.heat >= 70 ? st.overheatRecoveryMult : 1.0;
      ap.heat = Math.max(0, ap.heat - dt * 14 * st.coolingMult * highHeatBoost);
    }

    // Firing dual-hand weapons & shoulder
    if (hasLOS && !ap.overheated && !inMeleeLock) {
      const heatOk = !ap.coolingLanding || d < 22 || ap.heat < st.overheatLimit - 12;
      const armPen = getArenaArmPenalties(ap.armor.arms);
      const cadenceMult = 1.0 + Math.pow(1 - skill.dualFireEfficiency, 1.15) * 1.45;
      if (heatOk) {
        for (const isLeft of [false, true]) {
          const hand = isLeft ? ap.handL : ap.handR;
          const spec = isLeft ? st.weaponLSpec : st.weaponRSpec;
          const partName = isLeft ? st.weaponL.name : st.weaponR.name;
          if (hand.reloading || hand.fireCooldown > 0) continue;
          if (!spec.isMelee && hand.ammo <= 0) {
            if (hand.reserveAmmo > 0) {
              hand.reloading = true;
              hand.reloadTimer = spec.reloadTime * st.reloadMult;
            }
            continue;
          }
          if (spec.isMelee) {
            if (isOpponent) {
              if (ap.meleeWindupTimer > 0 || ap.meleeRecoveryTimer > 0 || ap.meleeGlobalCooldown > 0) continue;
              const range = (spec.meleeRange ?? 9.5) + 0.35;
              if (d <= range && Math.abs(foe.y - me.y) <= 4.8) {
                const isHeavyMelee = spec.damage >= 120 || spec.damageType === 'blunt' || spec.fireInterval >= 0.65;
                const windup = isHeavyMelee
                  ? TMelee.windupHeavyLowRank + (TMelee.windupHeavyHighRank - TMelee.windupHeavyLowRank) * skill.prog
                  : TMelee.windupLightLowRank + (TMelee.windupLightHighRank - TMelee.windupLightLowRank) * skill.prog;
                ap.meleeWindupTimer = windup;
                ap.meleeWindupDuration = windup;
                ap.meleeWindupIsLeft = isLeft;
                ap.meleeWindupIsBarePunch = false;
                ap.meleeWindupDirX = nx;
                ap.meleeWindupDirZ = nz;
              }
              continue;
            }
            const range = (spec.meleeRange ?? 9.5) + 1.4;
            if (d <= range && Math.abs(foe.y - me.y) <= 5.5) {
              hand.fireCooldown = spec.fireInterval * armPen.fireIntervalMult * st.meleeCooldownMult * cadenceMult;
              ap.heat = Math.min(100, ap.heat + spec.heatPerShot);
              me.shotsFired += 1;
              const foeSpd = Math.hypot(foe.vx, foe.vz);
              const meleeHitChance = foe.parity.shotDashTimer > 0 ? 0 : foeSpd > 20 ? 0.45 + 0.45 * skill.leadAccuracy : 0.92;
              if (rng() > meleeHitChance) {
                continue;
              }
              const mDmg = Math.round(spec.damage * st.damageMult * st.meleeDamageMult);
              const prevHead = foe.parity.armor.head;
              const prevArms = foe.parity.armor.arms;
              const prevLegs = foe.parity.armor.legs;
              applyArenaParityArmorDamage(foe.parity.armor, foe.parity.stats, mDmg, spec.damageType, {
                relY: 3.5,
                localX: 0,
              });
              foe.recentDamage += mDmg * 0.4;
              me.shotsHit += 1;
              if (prevHead > 0 && foe.parity.armor.head <= 0) foe.parity.limbBreaks.head = true;
              if (prevArms > 0 && foe.parity.armor.arms <= 0) foe.parity.limbBreaks.arms = true;
              if (prevLegs > 0 && foe.parity.armor.legs <= 0) foe.parity.limbBreaks.legs = true;
              pushLog(elapsed, `${me.label} 近接命中 [${partName}] → ${foe.label} 胴:${Math.round(foe.parity.armor.torso)}%`);
            }
            continue;
          }
          const maxR = Math.max(28, Math.min(135, spec.projectileSpeed * spec.projectileLife * (spec.drag > 0 ? 0.65 : 0.92)));
          if (d > maxR) continue;
          hand.ammo = Math.max(0, hand.ammo - 1);
          hand.fireCooldown = spec.fireInterval * armPen.fireIntervalMult * cadenceMult;
          ap.heat = Math.min(100, ap.heat + spec.heatPerShot);
          if (hand.ammo <= 0 && hand.reserveAmmo > 0) {
            hand.reloading = true;
            hand.reloadTimer = spec.reloadTime * st.reloadMult;
          }
          const effLead = skill.leadAccuracy * headPen.leadMult * (targetSmoked ? 0.2 : 1.0);
          const travelT = Math.min(1.8, d / Math.max(24, spec.projectileSpeed)) * effLead;
          const dropComp = spec.gravity > 0 ? Math.min(9.5, 0.5 * spec.gravity * Math.pow(d / Math.max(24, spec.projectileSpeed), 2)) : 0;
          const aimBaseY =
            spec.gravity >= 12 && spec.splashRadius > 0
              ? 2.2
              : persona.id === 'outrange_sniper' || persona.id === 'aerial_ace'
              ? 3.95
              : 3.55;
          const aimX = foe.x + foe.vx * travelT;
          const aimY = foe.y + aimBaseY + dropComp + foe.vy * travelT * 0.4;
          const aimZ = foe.z + foe.vz * travelT;
          const effSpread =
            (Math.max(0.008, spec.spread) * st.spreadMult * armPen.spreadMult * skill.aimErrorMult +
              skill.aimJitterRad) *
            headPen.spreadMult *
            (targetSmoked ? 2.4 : 1.0);
          const dmg = Math.round(spec.damage * st.damageMult * st.rangedDamageMult);
          const my = me.y + 4.15;
          for (let p = 0; p < spec.pellets; p++) {
            let vx = aimX - me.x;
            let vy = aimY - my;
            let vz = aimZ - me.z;
            const l = Math.hypot(vx, vy, vz) || 1;
            vx = vx / l + (rng() - 0.5) * effSpread;
            vy = vy / l + (rng() - 0.5) * effSpread * 0.72;
            vz = vz / l + (rng() - 0.5) * effSpread;
            const l2 = Math.hypot(vx, vy, vz) || 1;
            projectiles.push({
              owner: me.side,
              x: me.x,
              y: my,
              z: me.z,
              vx: (vx / l2) * spec.projectileSpeed,
              vy: (vy / l2) * spec.projectileSpeed,
              vz: (vz / l2) * spec.projectileSpeed,
              damage: dmg,
              damageType: spec.damageType,
              gravity: spec.gravity,
              drag: spec.drag,
              accel: spec.accel,
              splashRadius: spec.blastRadius ?? spec.splashRadius,
              homing: Boolean(spec.homing),
              life: spec.projectileLife,
              weaponName: partName,
            });
            me.shotsFired += 1;
          }
        }
      }

      // Shoulder weapon
      if (ap.shoulderCharges > 0 && ap.shoulderCooldown <= 0 && ap.heat + st.shoulderSpec.heat < st.overheatLimit) {
        const shd = st.shoulderSpec;
        if (shd.kind !== 'flare' && d > 10 && d < 105) {
          ap.shoulderCharges -= 1;
          ap.shoulderCooldown = shd.cooldown * st.ordnanceCooldownMult;
          ap.heat = Math.min(100, ap.heat + shd.heat);
          const sDmg = Math.round(shd.damage * st.damageMult * st.rangedDamageMult);
          const effLead = skill.leadAccuracy * headPen.leadMult * (targetSmoked ? 0.2 : 1.0);
          const travelT = Math.min(1.4, d / Math.max(24, shd.projectileSpeed)) * effLead;
          const aimX = foe.x + foe.vx * travelT;
          const aimY = foe.y + 2.6 + foe.vy * travelT * 0.4;
          const aimZ = foe.z + foe.vz * travelT;
          for (let s = 0; s < shd.salvoCount; s++) {
            const fan = (s - (shd.salvoCount - 1) * 0.5) * (shd.homing ? 0.22 : 0.04);
            const vx = aimX - me.x + perpX * fan * d * 0.35;
            const vy = shd.homing ? Math.max(4.5, 9 + d * 0.12) : aimY - (me.y + 4.8);
            const vz = aimZ - me.z + perpZ * fan * d * 0.35;
            const l = Math.hypot(vx, vy, vz) || 1;
            projectiles.push({
              owner: me.side,
              x: me.x,
              y: me.y + 4.8,
              z: me.z,
              vx: (vx / l) * shd.projectileSpeed,
              vy: (vy / l) * shd.projectileSpeed,
              vz: (vz / l) * shd.projectileSpeed,
              damage: sDmg,
              damageType: shd.damageType,
              gravity: shd.gravity,
              drag: 0,
              accel: shd.accel,
              splashRadius: shd.blastRadius ?? shd.splashRadius,
              homing: shd.homing,
              life: 2.6,
              weaponName: st.shoulder.name,
            });
            me.shotsFired += 1;
          }
        }
      }
    }
  };

  while (elapsed < maxTime) {
    elapsed += dt;
    stepUnit(playerUnit, oppUnit);
    stepUnit(oppUnit, playerUnit);

    // Update smokes
    for (let i = smokes.length - 1; i >= 0; i--) {
      smokes[i].life -= dt;
      if (smokes[i].life <= 0) smokes.splice(i, 1);
    }

    // Update drones
    for (let i = drones.length - 1; i >= 0; i--) {
      const dr = drones[i];
      dr.life -= dt;
      if (dr.life <= 0) {
        drones.splice(i, 1);
        continue;
      }
      const owner = dr.owner === 'player' ? playerUnit : oppUnit;
      const target = dr.owner === 'player' ? oppUnit : playerUnit;
      if (dr.healPerSec > 0) {
        const h = dr.healPerSec * dt;
        owner.parity.armor.head = Math.min(100, owner.parity.armor.head + h);
        owner.parity.armor.arms = Math.min(100, owner.parity.armor.arms + h);
        owner.parity.armor.torso = Math.min(100, owner.parity.armor.torso + h);
        owner.parity.armor.legs = Math.min(100, owner.parity.armor.legs + h);
      }
      dr.fireCooldown -= dt;
      if (dr.fireCooldown <= 0 && dr.damage > 0) {
        const d = Math.hypot(target.x - owner.x, target.z - owner.z);
        if (d < 52 && !isInSmoke(target.x, target.y, target.z) && !simSegmentHitsBox(owner.x, owner.z, target.x, target.z, owner.y + 6.5)) {
          dr.fireCooldown = dr.fireInterval;
          const vx = target.x - owner.x;
          const vy = target.y + 2.8 - (owner.y + 7.0);
          const vz = target.z - owner.z;
          const l = Math.hypot(vx, vy, vz) || 1;
          projectiles.push({
            owner: dr.owner,
            x: owner.x,
            y: owner.y + 7.0,
            z: owner.z,
            vx: (vx / l) * 155,
            vy: (vy / l) * 155,
            vz: (vz / l) * 155,
            damage: dr.damage,
            damageType: 'laser',
            gravity: 0,
            drag: 0,
            accel: 0,
            splashRadius: 0,
            homing: false,
            life: 1.1,
            weaponName: '追従ドローン',
          });
        }
      }
    }

    // Update projectiles & hits
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      const target = p.owner === 'player' ? oppUnit : playerUnit;
      const attacker = p.owner === 'player' ? playerUnit : oppUnit;

      if (p.homing && !isInSmoke(target.x, target.y, target.z)) {
        const tx = target.x - p.x;
        const ty = target.y + 3.0 - p.y;
        const tz = target.z - p.z;
        const td = Math.hypot(tx, ty, tz) || 1;
        const spd = Math.hypot(p.vx, p.vy, p.vz) || 1;
        const turn = Math.min(1, dt * 3.8);
        p.vx += ((tx / td) * spd - p.vx) * turn;
        p.vy += ((ty / td) * spd - p.vy) * turn;
        p.vz += ((tz / td) * spd - p.vz) * turn;
      }

      if (p.accel > 0) {
        const spd = Math.hypot(p.vx, p.vy, p.vz) || 1;
        const nSpd = spd + p.accel * dt;
        p.vx = (p.vx / spd) * nSpd;
        p.vy = (p.vy / spd) * nSpd;
        p.vz = (p.vz / spd) * nSpd;
      }
      if (p.drag > 0) {
        const f = Math.max(0.2, 1 - p.drag * dt);
        p.vx *= f;
        p.vy *= f;
        p.vz *= f;
      }
      p.vy -= p.gravity * dt;

      const ox = p.x;
      const oy = p.y;
      const oz = p.z;
      const nx = ox + p.vx * dt;
      const ny = oy + p.vy * dt;
      const nz = oz + p.vz * dt;

      // Closest point on segment to target torso cylinder
      const segX = nx - ox;
      const segY = ny - oy;
      const segZ = nz - oz;
      const segLen2 = segX * segX + segY * segY + segZ * segZ;
      const tProj =
        segLen2 > 1e-6
          ? Math.max(
              0,
              Math.min(
                1,
                ((target.x - ox) * segX + (target.y + 3.2 - oy) * segY + (target.z - oz) * segZ) / segLen2
              )
            )
          : 0;
      const cx = ox + segX * tProj;
      const cy = oy + segY * tProj;
      const cz = oz + segZ * tProj;
      const hitDistXZ = Math.hypot(cx - target.x, cz - target.z);
      const hitRelY = cy - target.y;
      const directHit = hitDistXZ <= 2.35 && hitRelY >= -0.4 && hitRelY <= 6.4;

      const hitWall = simSegmentHitsBox(ox, oz, nx, nz, Math.max(0.5, (oy + ny) * 0.5));
      const hitFloor = ny <= 0.1;
      const expired = p.life <= 0 || Math.abs(nx) > ARENA_LIMIT + 2 || Math.abs(nz) > ARENA_LIMIT + 2;

      if (directHit) {
        const localX = (cx - target.x) * Math.cos(target.yaw) - (cz - target.z) * Math.sin(target.yaw);
        const prevH = target.parity.armor.head;
        const prevA = target.parity.armor.arms;
        const prevL = target.parity.armor.legs;
        const res = applyArenaParityArmorDamage(target.parity.armor, target.parity.stats, p.damage, p.damageType, {
          isSplash: false,
          relY: hitRelY,
          localX,
        });
        target.recentDamage += res.effectiveHpLoss;
        attacker.shotsHit += 1;
        if (prevH > 0 && target.parity.armor.head <= 0) {
          target.parity.limbBreaks.head = true;
          pushLog(elapsed, `${target.label} 頭部センサー破壊！(命中・偏差低下)`);
        }
        if (prevA > 0 && target.parity.armor.arms <= 0) {
          target.parity.limbBreaks.arms = true;
          pushLog(elapsed, `${target.label} 両腕破損！(連射・集弾低下)`);
        }
        if (prevL > 0 && target.parity.armor.legs <= 0) {
          target.parity.limbBreaks.legs = true;
          pushLog(elapsed, `${target.label} 脚部破損！(地上移動低下)`);
        }
        projectiles.splice(i, 1);
      } else if (hitWall || hitFloor || expired) {
        if ((hitWall || hitFloor) && p.splashRadius > 0) {
          const dSplash = Math.hypot(nx - target.x, ny - (target.y + 3.0), nz - target.z);
          if (dSplash <= p.splashRadius + 2.0) {
            const falloff = Math.max(0.2, 1 - dSplash / (p.splashRadius + 2.0));
            const res = applyArenaParityArmorDamage(
              target.parity.armor,
              target.parity.stats,
              Math.round(p.damage * falloff),
              p.damageType,
              { isSplash: true }
            );
            target.recentDamage += res.effectiveHpLoss;
            attacker.shotsHit += 1;
            if (target.parity.armor.head <= 0) target.parity.limbBreaks.head = true;
            if (target.parity.armor.arms <= 0) target.parity.limbBreaks.arms = true;
            if (target.parity.armor.legs <= 0) target.parity.limbBreaks.legs = true;
          }
        }
        projectiles.splice(i, 1);
      } else {
        p.x = nx;
        p.y = ny;
        p.z = nz;
      }
    }

    if (playerUnit.parity.armor.torso <= 0 || oppUnit.parity.armor.torso <= 0) {
      break;
    }
  }

  const winner: ArenaMatchResult['winner'] =
    oppUnit.parity.armor.torso <= 0 && playerUnit.parity.armor.torso > 0
      ? 'player'
      : playerUnit.parity.armor.torso <= 0
      ? 'opponent'
      : 'timeout';

  pushLog(
    elapsed,
    winner === 'player'
      ? `決着: ${playerUnit.label} 勝利！ (残胴体 ${Math.round(playerUnit.parity.armor.torso)}%)`
      : winner === 'opponent'
      ? `決着: ${oppUnit.label} 勝利！ (残胴体 ${Math.round(oppUnit.parity.armor.torso)}%)`
      : `時間切れ引き分け (試験機 ${Math.round(playerUnit.parity.armor.torso)}% vs 対戦相手 ${Math.round(oppUnit.parity.armor.torso)}%)`
  );

  return {
    winner,
    durationSec: Number(elapsed.toFixed(1)),
    playerTorsoPct: Number(playerUnit.parity.armor.torso.toFixed(1)),
    opponentTorsoPct: Number(oppUnit.parity.armor.torso.toFixed(1)),
    playerOverheats: playerUnit.parity.overheatCount,
    opponentOverheats: oppUnit.parity.overheatCount,
    playerLimbBreaks: { ...playerUnit.parity.limbBreaks },
    opponentLimbBreaks: { ...oppUnit.parity.limbBreaks },
    playerShotDashes: playerUnit.shotDashesUsed,
    opponentShotDashes: oppUnit.shotDashesUsed,
    playerAccuracyPct:
      playerUnit.shotsFired > 0 ? Number(((playerUnit.shotsHit / playerUnit.shotsFired) * 100).toFixed(1)) : 0,
    opponentAccuracyPct:
      oppUnit.shotsFired > 0 ? Number(((oppUnit.shotsHit / oppUnit.shotsFired) * 100).toFixed(1)) : 0,
    eventLog: log,
  };
}

export function runArenaBatchSimulation(opts: {
  playerPersonaId: TestPlayerPersonaId;
  opponentRank: number;
  matches: number;
  loadoutTier?: LoadoutTier;
  customPlayerLoadout?: EquippedLoadout;
  baseSeed?: number;
}): ArenaBatchSummary {
  ensureArenaPilotsRegistered();
  const playerPersona = TEST_PLAYER_PERSONAS[opts.playerPersonaId];
  const oppSpec = getArenaPilotByRank(opts.opponentRank) ?? getArenaPilotByRank(100)!;
  const tier = opts.loadoutTier ?? getExpectedLoadoutTierForRank(opts.opponentRank);
  const baseSeed = opts.baseSeed ?? 202601;

  let playerWins = 0;
  let opponentWins = 0;
  let timeouts = 0;
  let totalDur = 0;
  let totalPTorso = 0;
  let totalOTorso = 0;
  let totalPOH = 0;
  let totalOOH = 0;
  const pLimb = { head: 0, arms: 0, legs: 0 };
  const oLimb = { head: 0, arms: 0, legs: 0 };
  let sampleLog: string[] = [];

  for (let i = 0; i < opts.matches; i++) {
    const res = simulateArenaMatch({
      playerPersonaId: opts.playerPersonaId,
      opponentRank: opts.opponentRank,
      loadoutTier: tier,
      customPlayerLoadout: opts.customPlayerLoadout,
      seed: baseSeed + i * 7919 + opts.opponentRank * 31,
      recordLog: i === 0,
    });
    if (i === 0) sampleLog = res.eventLog;
    if (res.winner === 'player') playerWins++;
    else if (res.winner === 'opponent') opponentWins++;
    else timeouts++;
    totalDur += res.durationSec;
    totalPTorso += res.playerTorsoPct;
    totalOTorso += res.opponentTorsoPct;
    totalPOH += res.playerOverheats;
    totalOOH += res.opponentOverheats;
    if (res.playerLimbBreaks.head) pLimb.head++;
    if (res.playerLimbBreaks.arms) pLimb.arms++;
    if (res.playerLimbBreaks.legs) pLimb.legs++;
    if (res.opponentLimbBreaks.head) oLimb.head++;
    if (res.opponentLimbBreaks.arms) oLimb.arms++;
    if (res.opponentLimbBreaks.legs) oLimb.legs++;
  }

  const n = Math.max(1, opts.matches);
  return {
    playerPersonaId: opts.playerPersonaId,
    playerPersonaName: playerPersona.nameJa,
    loadoutTier: tier,
    opponentRank: oppSpec.rank,
    opponentName: oppSpec.name,
    opponentMechName: oppSpec.mechName,
    opponentPersonaId: oppSpec.personaId,
    opponentPersonaName: ARENA_PERSONA_PROFILES[oppSpec.personaId].nameJa,
    matches: opts.matches,
    playerWins,
    opponentWins,
    timeouts,
    winRatePct: Number(((playerWins / n) * 100).toFixed(1)),
    avgDurationSec: Number((totalDur / n).toFixed(1)),
    avgPlayerTorsoPct: Number((totalPTorso / n).toFixed(1)),
    avgOpponentTorsoPct: Number((totalOTorso / n).toFixed(1)),
    playerOverheatAvg: Number((totalPOH / n).toFixed(2)),
    opponentOverheatAvg: Number((totalOOH / n).toFixed(2)),
    playerLimbBreakPct: {
      head: Number(((pLimb.head / n) * 100).toFixed(0)),
      arms: Number(((pLimb.arms / n) * 100).toFixed(0)),
      legs: Number(((pLimb.legs / n) * 100).toFixed(0)),
    },
    opponentLimbBreakPct: {
      head: Number(((oLimb.head / n) * 100).toFixed(0)),
      arms: Number(((oLimb.arms / n) * 100).toFixed(0)),
      legs: Number(((oLimb.legs / n) * 100).toFixed(0)),
    },
    sampleLog,
  };
}

export function runArenaBenchmarkSuite(
  ranks: number[] = [95, 50, 20, 1],
  matchesPerPair = 8
): ArenaBatchSummary[] {
  const results: ArenaBatchSummary[] = [];
  for (const rank of ranks) {
    for (const p of TEST_PLAYER_PERSONA_LIST) {
      results.push(
        runArenaBatchSimulation({
          playerPersonaId: p.id,
          opponentRank: rank,
          matches: matchesPerPair,
        })
      );
    }
  }
  return results;
}

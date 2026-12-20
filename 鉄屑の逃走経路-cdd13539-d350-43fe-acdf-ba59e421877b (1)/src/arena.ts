import {
  BattleModePlugin,
  BattleObjectiveEvaluation,
  BattlePluginContext,
} from './battle_plugin.js';
import {
  getMapScenario,
  MapId,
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
} from './parts.js';
import {
  awardMissionXp,
  createDefaultPilotProfile,
  MissionXpBreakdown,
  PilotProfile,
} from './pilot.js';
import {
  ARENA_PILOT_ROSTER,
  ArenaPilotSpec,
  ensureArenaPilotsRegistered,
  getArenaPilotById,
  getArenaPilotByRank,
  getTierInfo,
} from './arena_pilots.js';
import { registerArenaParts } from './arena_parts.js';
import { debugLog } from './debug_logger.js';

const ARENA_SAVE_KEY = 'iron_scrap_arena_save_v1';
const arenaMemFallback = new Map<string, unknown>();

export interface ArenaLastMatchReport {
  won: boolean;
  opponentId: string;
  opponentRank: number;
  opponentName: string;
  opponentCallsign: string;
  opponentMechName: string;
  firstClear: boolean;
  prizeCredits: number;
  xpResult: MissionXpBreakdown;
  defeatedTotal: number;
}

export interface ArenaSave {
  schemaVersion: number;
  credits: number;
  wins: number;
  losses: number;
  defeatedIds: string[];
  winCounts: Record<string, number>;
  equipped: EquippedLoadout;
  inventory: Record<string, number>;
  pilot: PilotProfile;
  selectedRank: number;
  selectedMap: MapId | 'auto';
  lastReport: ArenaLastMatchReport | null;
}

export function createDefaultArenaSave(): ArenaSave {
  registerArenaParts();
  ensureArenaPilotsRegistered();
  return {
    schemaVersion: 1,
    credits: 1200,
    wins: 0,
    losses: 0,
    defeatedIds: [],
    winCounts: {},
    equipped: { ...DEFAULT_EQUIPPED },
    inventory: { ...DEFAULT_INVENTORY },
    pilot: createDefaultPilotProfile(),
    selectedRank: 100,
    selectedMap: 'auto',
    lastReport: null,
  };
}

function sanitizeArenaSave(raw: unknown): ArenaSave {
  const def = createDefaultArenaSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<ArenaSave>;
  const validPilotIds = new Set(ARENA_PILOT_ROSTER.map((p) => p.id));
  const defeatedIds = Array.isArray(r.defeatedIds)
    ? Array.from(new Set(r.defeatedIds.filter((id): id is string => typeof id === 'string' && validPilotIds.has(id))))
    : [];
  const winCounts: Record<string, number> = {};
  if (r.winCounts && typeof r.winCounts === 'object') {
    for (const [k, v] of Object.entries(r.winCounts)) {
      if (validPilotIds.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        winCounts[k] = Math.floor(v);
      }
    }
  }
  const equipped: EquippedLoadout = { ...def.equipped };
  if (r.equipped && typeof r.equipped === 'object') {
    for (const s of PART_SLOTS) {
      const pid = (r.equipped as Partial<EquippedLoadout>)[s.slot];
      if (typeof pid === 'string' && getPartById(pid)) {
        equipped[s.slot] = pid;
      }
    }
  }
  const inventory: Record<string, number> = { ...def.inventory };
  if (r.inventory && typeof r.inventory === 'object') {
    for (const [k, v] of Object.entries(r.inventory)) {
      if (getPartById(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        inventory[k] = Math.floor(v);
      }
    }
  }
  // Ensure every equipped part exists in inventory
  for (const s of PART_SLOTS) {
    const pid = equipped[s.slot];
    const used = countEquippedOccurrences(equipped, pid);
    if ((inventory[pid] ?? 0) < used) {
      inventory[pid] = used;
    }
  }

  return {
    schemaVersion: 1,
    credits: Number.isFinite(r.credits) ? Math.max(0, Math.floor(r.credits!)) : def.credits,
    wins: Number.isFinite(r.wins) ? Math.max(0, Math.floor(r.wins!)) : 0,
    losses: Number.isFinite(r.losses) ? Math.max(0, Math.floor(r.losses!)) : 0,
    defeatedIds,
    winCounts,
    equipped,
    inventory,
    pilot: r.pilot && typeof r.pilot === 'object' ? { ...def.pilot, ...r.pilot } : def.pilot,
    selectedRank:
      typeof r.selectedRank === 'number' && r.selectedRank >= 1 && r.selectedRank <= 100
        ? Math.floor(r.selectedRank)
        : 100,
    selectedMap: r.selectedMap ?? 'auto',
    lastReport: r.lastReport ?? null,
  };
}

export async function loadArenaSave(): Promise<ArenaSave> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const res = await Promise.race([
        storage.get<ArenaSave>(ARENA_SAVE_KEY, createDefaultArenaSave()),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (res) return sanitizeArenaSave(res);
    } catch {
      // Fall through to localStorage
    }
  }
  try {
    const raw = window.localStorage?.getItem(ARENA_SAVE_KEY);
    if (raw) return sanitizeArenaSave(JSON.parse(raw));
  } catch {
    const mem = arenaMemFallback.get(ARENA_SAVE_KEY);
    if (mem) return sanitizeArenaSave(mem);
  }
  return createDefaultArenaSave();
}

export async function persistArenaSave(save: ArenaSave): Promise<void> {
  const clean = sanitizeArenaSave(save);
  arenaMemFallback.set(ARENA_SAVE_KEY, clean);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(ARENA_SAVE_KEY, clean);
      return;
    } catch {
      // Fall through
    }
  }
  try {
    window.localStorage?.setItem(ARENA_SAVE_KEY, JSON.stringify(clean));
  } catch {
    // Kept in memory fallback
  }
}

export function getArenaOwnedCount(save: ArenaSave, partId: string): number {
  return save.inventory[partId] ?? 0;
}

export function getArenaSellableCount(save: ArenaSave, partId: string): number {
  const owned = getArenaOwnedCount(save, partId);
  const used = countEquippedOccurrences(save.equipped, partId);
  return Math.max(0, owned - used);
}

export function buyArenaPart(save: ArenaSave, part: PartDefinition): boolean {
  if (part.buyPrice <= 0 || save.credits < part.buyPrice) return false;
  save.credits -= part.buyPrice;
  save.inventory[part.id] = getArenaOwnedCount(save, part.id) + 1;
  debugLog('UI', `[アリーナ] パーツ購入: ${part.name} (-${part.buyPrice}CR / 残高:${save.credits}CR)`);
  return true;
}

export function sellArenaPart(save: ArenaSave, part: PartDefinition): boolean {
  if (getArenaSellableCount(save, part.id) <= 0) return false;
  save.inventory[part.id] = getArenaOwnedCount(save, part.id) - 1;
  if (save.inventory[part.id] <= 0) {
    delete save.inventory[part.id];
  }
  save.credits += part.sellPrice;
  debugLog('UI', `[アリーナ] パーツ売却: ${part.name} (+${part.sellPrice}CR / 残高:${save.credits}CR)`);
  return true;
}

export function equipArenaPart(save: ArenaSave, slot: PartSlot, partId: string): boolean {
  const owned = getArenaOwnedCount(save, partId);
  if (owned <= 0) return false;
  if ((slot === 'weaponR' || slot === 'weaponL') && owned === 1) {
    const other: PartSlot = slot === 'weaponR' ? 'weaponL' : 'weaponR';
    if (save.equipped[other] === partId) {
      save.equipped[other] = save.equipped[slot];
    }
  }
  save.equipped[slot] = partId;
  return true;
}

export function applyArenaMatchOutcome(
  save: ArenaSave,
  opponentId: string,
  won: boolean,
  leadTorsoPct: number
): ArenaLastMatchReport {
  const opp = getArenaPilotById(opponentId) ?? getArenaPilotByRank(100)!;
  const alreadyDefeated = save.defeatedIds.includes(opp.id);
  const firstClear = won && !alreadyDefeated;

  let prizeCredits = 0;
  if (won) {
    save.wins += 1;
    save.winCounts[opp.id] = (save.winCounts[opp.id] ?? 0) + 1;
    if (!alreadyDefeated) {
      save.defeatedIds.push(opp.id);
    }
    prizeCredits = firstClear ? opp.prizeCredits : Math.round(opp.prizeCredits * 0.55);
    save.credits += prizeCredits;
  } else {
    save.losses += 1;
    // Small participation allowance so player never gets softlocked
    prizeCredits = Math.max(120, Math.round(opp.prizeCredits * 0.15));
    save.credits += prizeCredits;
  }

  const xpResult = awardMissionXp(save.pilot, {
    cleared: won,
    kills: won ? 1 : 0,
    eliteKills: won && opp.rank <= 60 ? 1 : 0,
    aceKills: won && opp.rank <= 20 ? 1 : 0,
    targetsDestroyed: 0,
    intelCount: 0,
    chapterNum: Math.max(1, Math.min(6, Math.ceil((101 - opp.rank) / 17))),
    leadTorsoPct,
  });

  // Auto-advance selection to next higher-ranked undefeated opponent after a first clear
  if (firstClear && opp.rank > 1) {
    let nextRank = opp.rank - 1;
    while (nextRank >= 1 && save.defeatedIds.includes(`arena_${String(nextRank).padStart(3, '0')}`)) {
      nextRank -= 1;
    }
    if (nextRank >= 1) {
      save.selectedRank = nextRank;
    }
  }

  const report: ArenaLastMatchReport = {
    won,
    opponentId: opp.id,
    opponentRank: opp.rank,
    opponentName: opp.name,
    opponentCallsign: opp.callsign,
    opponentMechName: opp.mechName,
    firstClear,
    prizeCredits,
    xpResult,
    defeatedTotal: save.defeatedIds.length,
  };
  save.lastReport = report;
  return report;
}

export class ArenaBattlePlugin implements BattleModePlugin {
  public readonly modeId = 'arena' as const;
  public readonly modeName: string;
  public readonly leadCallsign = 'CHALLENGER-01';
  public readonly disableStoryPursuit = true;
  public readonly disableWingman = true;

  private opponent: ArenaPilotSpec;
  private opponentDefeated = false;
  private tauntTriggered = false;
  private cutinTriggered = false;

  constructor(opponent: ArenaPilotSpec) {
    this.opponent = opponent;
    this.modeName = `100人アリーナ RANK #${String(opponent.rank).padStart(3, '0')} ${opponent.name}`;
  }

  public onMissionStart(ctx: BattlePluginContext): void {
    this.opponentDefeated = false;
    this.tauntTriggered = false;
    this.cutinTriggered = false;
    ctx.setBackupWalkerCount(0);

    // Symmetrical 1v1 duel spawn inside the dedicated enclosed Arena Colosseum:
    // Player spawns at South (0, +52), Opponent spawns at North (0, -52) across the center duel ring.
    const px = 0;
    const pz = 52;
    const ox = 0;
    const oz = -52;

    ctx.spawnEnemy(ox, oz, px, pz, this.opponent.role, true, undefined, {
      hpMult: this.opponent.hpMult,
      damageMult: this.opponent.damageMult,
      pilotLevel: this.opponent.pilotLevel,
      pilotGender: this.opponent.gender,
      customLabel: `RANK #${String(this.opponent.rank).padStart(3, '0')} ${this.opponent.name}`,
      suppressVariantDialogue: true,
      customLoadout: this.opponent.loadout,
      armorTint: this.opponent.armorTint,
      accentTint: this.opponent.accentTint,
      visorColor: this.opponent.visorColor,
      scaleMult: this.opponent.rank <= 5 ? 1.12 : this.opponent.rank <= 20 ? 1.06 : 1.0,
      isArenaBoss: true,
      arenaPersonaId: this.opponent.personaId,
      arenaRank: this.opponent.rank,
      fireRateMult: this.opponent.fireRateMult,
      dashCdMult: this.opponent.dashCdMult,
      flightCdMult: this.opponent.flightCdMult,
      leadFactor: this.opponent.leadFactor,
      spreadMult: this.opponent.spreadMult,
      reactionDelay: this.opponent.reactionDelay,
      aggression: this.opponent.aggression,
      speedMult: this.opponent.speedMult,
      comboStyle: this.opponent.comboStyle,
    });

    // Preload all 3 natural AI voice clips (intro, mid-battle taunt, defeat) for zero-latency playback
    ctx.preloadVoices?.([this.opponent.introVoiceId, this.opponent.tauntVoiceId, this.opponent.defeatVoiceId]);

    // Play high-quality tier-matched industrial/orchestral metal Arena BGM
    ctx.playCustomBgm?.(this.opponent.bgmUrl, `♪ ${this.opponent.bgmTitle} (${this.opponent.name})`);

    const tierInfo = getTierInfo(this.opponent.tier);

    if (!this.cutinTriggered) {
      this.cutinTriggered = true;
      const introPayload = {
        code: `ARENA RANK #${String(this.opponent.rank).padStart(3, '0')} // ${tierInfo.label}`,
        title: this.opponent.callsign,
        callsign: this.opponent.name,
        mechName: this.opponent.mechName,
        mechClass: `${this.opponent.mechClass} ／ ♪ ${this.opponent.bgmTitle}`,
        entryLine: this.opponent.introLine,
        entryVoiceId: this.opponent.introVoiceId,
        accentColor: this.opponent.accentColor,
        portraitId: this.opponent.portraitId,
        gender: this.opponent.gender,
      };
      if (ctx.startArenaIntro) {
        ctx.startArenaIntro(introPayload);
      } else {
        ctx.triggerBossCutin?.(introPayload);
      }
    }
  }

  public onStep(ctx: BattlePluginContext, _dt: number): void {
    if (this.opponentDefeated || this.tauntTriggered) return;
    const enemies = ctx.getEnemies();
    const opp = enemies.find((e) => e.alive);
    if (opp && opp.maxHp > 0 && opp.hp / opp.maxHp <= 0.52) {
      this.tauntTriggered = true;
      ctx.emitRadioLine?.(
        this.opponent.portraitId,
        `${this.opponent.name}: ${this.opponent.tauntLine}`,
        this.opponent.tauntLine,
        this.opponent.tauntVoiceId
      );
    }
  }

  public onEnemyKilled(ctx: BattlePluginContext): void {
    if (this.opponentDefeated) return;
    this.opponentDefeated = true;
    ctx.emitRadioLine?.(
      this.opponent.portraitId,
      `${this.opponent.name}: ${this.opponent.defeatLine}`,
      this.opponent.defeatLine,
      this.opponent.defeatVoiceId
    );
    ctx.setPhaseBanner(
      `VICTORY // RANK #${String(this.opponent.rank).padStart(3, '0')} ${this.opponent.name} 撃破！`,
      5.0,
      'clear'
    );
  }

  public evaluateObjectives(ctx: BattlePluginContext): BattleObjectiveEvaluation {
    const aliveCount = ctx.getEnemies().filter((e) => e.alive).length;
    const won = this.opponentDefeated || (ctx.elapsedSec > 1.0 && aliveCount === 0);
    const items: ObjectiveCheckItem[] = [
      {
        label: `RANK #${String(this.opponent.rank).padStart(3, '0')} ${this.opponent.name} 撃破`,
        done: won,
        progressText: won ? '撃破済' : '交戦中',
      },
    ];
    return {
      allMet: won,
      summary: won
        ? `決闘勝利！ ${this.opponent.name}を撃破しました。`
        : `1対1決闘: RANK #${String(this.opponent.rank).padStart(3, '0')} ${this.opponent.name}（${this.opponent.mechName}）を撃破せよ`,
      missionTypeLabel: 'アリーナ1v1決闘',
      items,
      metricLabel: '対戦相手',
      metricValue: `#${String(this.opponent.rank).padStart(3, '0')} ${this.opponent.name}`,
    };
  }

  public onDebugCompleteObjective(ctx: BattlePluginContext): void {
    this.opponentDefeated = true;
    ctx.setPhaseBanner(`DEBUG VICTORY // ${this.opponent.name}`, 3.0, 'clear');
  }

  public onMissionEnd(ctx: BattlePluginContext, cleared: boolean): Record<string, unknown> {
    ctx.stopCustomBgm?.();
    return {
      opponentId: this.opponent.id,
      opponentRank: this.opponent.rank,
      won: cleared,
    };
  }

  public cleanup(ctx: BattlePluginContext): void {
    ctx.stopCustomBgm?.();
  }
}

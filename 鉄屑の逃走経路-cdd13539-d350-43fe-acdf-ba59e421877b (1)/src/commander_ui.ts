import * as THREE from 'three';
import {
  ARENA_PILOT_ROSTER,
  ARENA_TIERS,
  ArenaTierId,
  ensureArenaPilotsRegistered,
  getArenaPilotById,
  getTierInfo,
} from './arena_pilots.js';
import { ARENA_PERSONA_PROFILES } from './arena_ai.js';
import { PortraitId, renderPortraitHtml } from './portraits.js';
import { AudioEngine } from './audio.js';
import { VoiceEngine } from './voice.js';
import {
  computeWalkerStats,
  DEFAULT_EQUIPPED,
  EquippedLoadout,
  getPartById,
  getPartsForSlot,
  LOCOMOTION_LABELS,
  PART_SLOTS,
  PartSlot,
  slotMatchesCategory,
} from './parts.js';
import { HangarCameraPreset, HangarPreview } from './hangar_preview.js';
import { renderPartIconHtml } from './mech_visuals.js';
import { LoadedModels } from './entities.js';
import {
  buildAutoPlayerSquads,
  buildEnemyCommanderSquads,
  COMMANDER_MAPS,
  COMMANDER_SKILLS,
  CommanderBattleEngine,
  CommanderBattleResult,
  CommanderBattleSnapshot,
  CommanderCameraMode,
  CommanderMapId,
  CommanderSave,
  CommanderSkillId,
  CommanderSquadConfig,
  computeAceSquadBuff,
  getCommanderMapConfig,
  getSquadRoleSpec,
  SQUAD_ROLE_LIST,
  SquadOrderType,
  SquadRoleId,
} from './commander.js';

export interface CommanderUiCallbacks {
  getSave: () => CommanderSave;
  persist: () => void;
  audio: AudioEngine;
  voice?: VoiceEngine;
  getPlayerLoadout?: () => EquippedLoadout;
  getCommanderResources: () => { models: LoadedModels; rustedMetalTex: THREE.Texture | null } | null;
  onEnterBattleScreen: () => void;
  onExitBattleToFormation: () => void;
  onReturnTitle: () => void;
}

const ORDER_LABEL_JA: Record<SquadOrderType, string> = {
  move: '移動',
  attack_squad: '攻撃',
  defend_base: '防衛',
  assault_tower: '強襲',
  hold: '待機',
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTimer(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

const COMMANDER_LOADOUT_PRESETS: Record<'default' | 'heavy' | 'agile', { label: string; loadout: EquippedLoadout }> = {
  default: {
    label: '標準装備',
    loadout: { ...DEFAULT_EQUIPPED },
  },
  heavy: {
    label: '重装火力型',
    loadout: {
      weaponR: 'wpn_heavy_mg',
      weaponL: 'wpn_rocket',
      shoulder: 'shd_rail',
      pack: 'pack_mortar_barrage',
      head: 'head_armored',
      torso: 'torso_heavy',
      arms: 'arm_bastion',
      legs: 'leg_tank',
    },
  },
  agile: {
    label: '高機動近接型',
    loadout: {
      weaponR: 'wpn_pulse_rifle',
      weaponL: 'wpn_laser_blade',
      shoulder: 'shd_missile',
      pack: 'pack_thruster',
      head: 'head_recon',
      torso: 'torso_turbine',
      arms: 'arm_blade_duelist',
      legs: 'leg_hover',
    },
  },
};

function formatStatDelta(diff: number, unit = '', lowerIsBetter = false): string {
  if (Math.abs(diff) < 0.05) return '';
  const isGood = lowerIsBetter ? diff < 0 : diff > 0;
  const sign = diff > 0 ? '+' : '';
  const txt = Number.isInteger(diff) ? `${sign}${diff}${unit}` : `${sign}${diff.toFixed(1)}${unit}`;
  return `<span class="${isGood ? 'stat-delta-up' : 'stat-delta-down'}">${txt}</span>`;
}

export class CommanderUiController {
  private cb: CommanderUiCallbacks;
  private selectedSlot = 0; // 0..9
  private tierFilter: 'all' | ArenaTierId = 'all';
  private searchQuery = '';
  private engine: CommanderBattleEngine | null = null;
  private enemyPreviewSquads: CommanderSquadConfig[] = [];
  private logLines: Array<{ text: string; tone: string }> = [];
  private lastSnapshot: CommanderBattleSnapshot | null = null;
  private toastTimer: number | null = null;
  private radioTimer: number | null = null;
  private radioLockUntil = 0;

  // Player Mech Customization Hangar Modal state
  private hangarPreview: HangarPreview | null = null;
  private screenVisible = false;
  private customizeOpen = false;
  private activeCustomizeSlot: PartSlot = 'weaponR';
  private previewTemplate: THREE.Group | null = null;
  private previewTex: THREE.Texture | null = null;

  // Formation DOM refs
  private elSquadGrid: HTMLElement | null = null;
  private elSelectedHeader: HTMLElement | null = null;
  private elRoleGrid: HTMLElement | null = null;
  private elRosterList: HTMLElement | null = null;
  private elTierTabs: HTMLElement | null = null;
  private elSearchInput: HTMLInputElement | null = null;
  private elMapSelect: HTMLElement | null = null;
  private elEnemyStrip: HTMLElement | null = null;
  private elRecordChip: HTMLElement | null = null;
  private elToast: HTMLElement | null = null;
  private elFormationPlayerJoinBtn: HTMLButtonElement | null = null;
  private elCustomizeBtn: HTMLButtonElement | null = null;
  private elFormationSpectatorBtn: HTMLButtonElement | null = null;
  private elDeployBtn: HTMLButtonElement | null = null;

  // Hangar Modal DOM refs
  private elHangarModal: HTMLElement | null = null;
  private elHangarStats: HTMLElement | null = null;
  private elHangarSkill: HTMLElement | null = null;
  private elHangarSlots: HTMLElement | null = null;
  private elHangarPartsList: HTMLElement | null = null;
  private elHangarSlotTitle: HTMLElement | null = null;
  private elHangarSlotCount: HTMLElement | null = null;
  private elHangarVpBadge: HTMLElement | null = null;
  private elHangarVpSpec: HTMLElement | null = null;
  private elHangarJoinToggle: HTMLButtonElement | null = null;
  private elHangarRotBtn: HTMLButtonElement | null = null;

  // Battle HUD DOM refs
  private elBattleCanvas: HTMLCanvasElement | null = null;
  private elMinimap: HTMLCanvasElement | null = null;
  private elWorldTags: HTMLElement | null = null;
  private elDragBox: HTMLElement | null = null;
  private elPlanningBanner: HTMLElement | null = null;
  private elTacticalPauseBanner: HTMLElement | null = null;
  private elPlanTitle: HTMLElement | null = null;
  private elPlanSub: HTMLElement | null = null;
  private elRadioBanner: HTMLElement | null = null;
  private elRadioPortrait: HTMLElement | null = null;
  private elRadioSpeaker: HTMLElement | null = null;
  private elRadioText: HTMLElement | null = null;
  private elBottomDock: HTMLElement | null = null;
  private elSpecBadgeText: HTMLElement | null = null;
  private elActionHud: HTMLElement | null = null;
  private elReticle: HTMLElement | null = null;
  private elReticleTarget: HTMLElement | null = null;
  private elAiOrderCard: HTMLElement | null = null;
  private elAiOrdLabel: HTMLElement | null = null;
  private elAiOrdDist: HTMLElement | null = null;
  private elAiOrdStatus: HTMLElement | null = null;
  private elAmSquad: HTMLElement | null = null;
  private elAmKills: HTMLElement | null = null;
  private elAmHpBar: HTMLElement | null = null;
  private elAmHpTxt: HTMLElement | null = null;
  private elAmFuelBar: HTMLElement | null = null;
  private elAmFuelTxt: HTMLElement | null = null;
  private elAmHeatBar: HTMLElement | null = null;
  private elAmHeatTxt: HTMLElement | null = null;
  private elAmWpnR: HTMLElement | null = null;
  private elAmWpnL: HTMLElement | null = null;
  private elAmWpnS: HTMLElement | null = null;
  private elAmWpnP: HTMLElement | null = null;
  private elAmSkill: HTMLElement | null = null;
  private elPlayerTowerBar: HTMLElement | null = null;
  private elPlayerTowerText: HTMLElement | null = null;
  private elEnemyTowerBar: HTMLElement | null = null;
  private elEnemyTowerText: HTMLElement | null = null;
  private elBattleTimer: HTMLElement | null = null;
  private elUnitCounts: HTMLElement | null = null;
  private elMapTag: HTMLElement | null = null;
  private elBattleLog: HTMLElement | null = null;
  private elSquadDeck: HTMLElement | null = null;
  private elCpBar: HTMLElement | null = null;
  private elCpText: HTMLElement | null = null;
  private elSkillBar: HTMLElement | null = null;
  private elRepositionBtn: HTMLButtonElement | null = null;
  private elAiDelegateBtn: HTMLButtonElement | null = null;
  private elOrderBar: HTMLElement | null = null;
  private elSpectatorBar: HTMLElement | null = null;
  private elCamFollowBtn: HTMLButtonElement | null = null;
  private elCamOverviewBtn: HTMLButtonElement | null = null;
  private elCamFreeBtn: HTMLButtonElement | null = null;
  private elCamStatus: HTMLElement | null = null;
  private elSpeedBtns: NodeListOf<HTMLButtonElement> | null = null;
  private elOrderBtns: NodeListOf<HTMLButtonElement> | null = null;
  private elResultOverlay: HTMLElement | null = null;
  private elResultContent: HTMLElement | null = null;

  constructor(cb: CommanderUiCallbacks) {
    this.cb = cb;
    ensureArenaPilotsRegistered();
    this.bindDom();
  }

  public initPreviewModel(playerWalkerTemplate: THREE.Group, rustedMetalTex: THREE.Texture | null): void {
    this.previewTemplate = playerWalkerTemplate;
    this.previewTex = rustedMetalTex;
    this.ensureHangarPreview();
    if (this.hangarPreview) {
      this.hangarPreview.initModel(playerWalkerTemplate, rustedMetalTex);
      this.hangarPreview.setLoadout(this.getActivePlayerLoadout());
    }
  }

  private ensureHangarPreview(): void {
    if (this.hangarPreview) return;
    const canvas = document.getElementById('cmd-hangar-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    this.hangarPreview = new HangarPreview(canvas);
    if (this.previewTemplate) {
      this.hangarPreview.initModel(this.previewTemplate, this.previewTex);
      this.hangarPreview.setLoadout(this.getActivePlayerLoadout());
    }
  }

  public setScreenVisible(visible: boolean): void {
    this.screenVisible = visible;
    if (!visible && this.customizeOpen) {
      this.customizeOpen = false;
      this.elHangarModal?.classList.add('hidden');
    }
    this.hangarPreview?.setVisible(visible && this.customizeOpen);
  }

  public getActivePlayerLoadout(): EquippedLoadout {
    const save = this.cb.getSave();
    if (!save.playerLoadout) {
      save.playerLoadout = { ...(this.cb.getPlayerLoadout?.() ?? DEFAULT_EQUIPPED) };
    }
    return save.playerLoadout;
  }

  private bindDom(): void {
    this.elSquadGrid = document.getElementById('cmd-squad-grid');
    this.elSelectedHeader = document.getElementById('cmd-selected-header');
    this.elRoleGrid = document.getElementById('cmd-role-grid');
    this.elRosterList = document.getElementById('cmd-roster-list');
    this.elTierTabs = document.getElementById('cmd-tier-tabs');
    this.elSearchInput = document.getElementById('cmd-roster-search') as HTMLInputElement | null;
    this.elMapSelect = document.getElementById('cmd-map-select');
    this.elEnemyStrip = document.getElementById('cmd-enemy-preview');
    this.elRecordChip = document.getElementById('cmd-record-chip');
    this.elToast = document.getElementById('cmd-toast');
    this.elFormationPlayerJoinBtn = document.getElementById('cmd-btn-player-join') as HTMLButtonElement | null;
    this.elCustomizeBtn = document.getElementById('cmd-btn-customize-mech') as HTMLButtonElement | null;
    this.elFormationSpectatorBtn = document.getElementById('cmd-btn-spectator-toggle') as HTMLButtonElement | null;
    this.elDeployBtn = document.getElementById('cmd-btn-deploy') as HTMLButtonElement | null;

    this.elHangarModal = document.getElementById('cmd-hangar-modal');
    this.elHangarStats = document.getElementById('cmd-hangar-stats');
    this.elHangarSkill = document.getElementById('cmd-hangar-skill');
    this.elHangarSlots = document.getElementById('cmd-hangar-slots');
    this.elHangarPartsList = document.getElementById('cmd-hangar-parts-list');
    this.elHangarSlotTitle = document.getElementById('cmd-hangar-slot-title');
    this.elHangarSlotCount = document.getElementById('cmd-hangar-slot-count');
    this.elHangarVpBadge = document.getElementById('cmd-hangar-vp-badge');
    this.elHangarVpSpec = document.getElementById('cmd-hangar-vp-spec');
    this.elHangarJoinToggle = document.getElementById('cmd-hangar-join-toggle') as HTMLButtonElement | null;
    this.elHangarRotBtn = document.getElementById('cmd-hangar-rot-btn') as HTMLButtonElement | null;

    this.elBattleCanvas = document.getElementById('commander-canvas') as HTMLCanvasElement | null;
    this.elMinimap = document.getElementById('cmd-minimap') as HTMLCanvasElement | null;
    this.elWorldTags = document.getElementById('cmd-world-tags');
    this.elDragBox = document.getElementById('cmd-drag-box');
    this.elPlanningBanner = document.getElementById('cmd-planning-banner');
    this.elTacticalPauseBanner = document.getElementById('cmd-tactical-pause-banner');
    this.elPlanTitle = document.getElementById('cmd-plan-title');
    this.elPlanSub = document.getElementById('cmd-plan-sub');
    this.elRadioBanner = document.getElementById('cmd-radio-banner');
    this.elRadioPortrait = document.getElementById('cmd-radio-portrait');
    this.elRadioSpeaker = document.getElementById('cmd-radio-speaker');
    this.elRadioText = document.getElementById('cmd-radio-text');
    this.elBottomDock = document.getElementById('cmd-bottom-dock');
    this.elSpecBadgeText = document.getElementById('cmd-spec-badge-text');
    this.elActionHud = document.getElementById('cmd-action-hud');
    this.elReticle = document.getElementById('cmd-reticle');
    this.elReticleTarget = document.getElementById('cmd-reticle-target');
    this.elAiOrderCard = document.getElementById('cmd-ai-order-card');
    this.elAiOrdLabel = document.getElementById('cmd-ai-ord-label');
    this.elAiOrdDist = document.getElementById('cmd-ai-ord-dist');
    this.elAiOrdStatus = document.getElementById('cmd-ai-ord-status');
    this.elAmSquad = document.getElementById('cmd-am-squad');
    this.elAmKills = document.getElementById('cmd-am-kills');
    this.elAmHpBar = document.getElementById('cmd-am-hp-bar');
    this.elAmHpTxt = document.getElementById('cmd-am-hp-txt');
    this.elAmFuelBar = document.getElementById('cmd-am-fuel-bar');
    this.elAmFuelTxt = document.getElementById('cmd-am-fuel-txt');
    this.elAmHeatBar = document.getElementById('cmd-am-heat-bar');
    this.elAmHeatTxt = document.getElementById('cmd-am-heat-txt');
    this.elAmWpnR = document.getElementById('cmd-am-wpn-r');
    this.elAmWpnL = document.getElementById('cmd-am-wpn-l');
    this.elAmWpnS = document.getElementById('cmd-am-wpn-s');
    this.elAmWpnP = document.getElementById('cmd-am-wpn-p');
    this.elAmSkill = document.getElementById('cmd-am-skill');
    this.elPlayerTowerBar = document.getElementById('cmd-ptower-bar');
    this.elPlayerTowerText = document.getElementById('cmd-ptower-text');
    this.elEnemyTowerBar = document.getElementById('cmd-etower-bar');
    this.elEnemyTowerText = document.getElementById('cmd-etower-text');
    this.elBattleTimer = document.getElementById('cmd-battle-timer');
    this.elUnitCounts = document.getElementById('cmd-unit-counts');
    this.elMapTag = document.getElementById('cmd-battle-map-tag');
    this.elBattleLog = document.getElementById('cmd-battle-log');
    this.elSquadDeck = document.getElementById('cmd-squad-deck');
    this.elCpBar = document.getElementById('cmd-cp-bar');
    this.elCpText = document.getElementById('cmd-cp-text');
    this.elSkillBar = document.getElementById('cmd-skill-bar');
    this.elRepositionBtn = document.getElementById('cmd-ord-reposition') as HTMLButtonElement | null;
    this.elAiDelegateBtn = document.getElementById('cmd-btn-ai-delegate') as HTMLButtonElement | null;
    this.elOrderBar = document.getElementById('cmd-order-bar');
    this.elSpectatorBar = document.getElementById('cmd-spectator-bar');
    this.elCamFollowBtn = document.getElementById('cmd-cam-follow') as HTMLButtonElement | null;
    this.elCamOverviewBtn = document.getElementById('cmd-cam-overview') as HTMLButtonElement | null;
    this.elCamFreeBtn = document.getElementById('cmd-cam-free') as HTMLButtonElement | null;
    this.elCamStatus = document.getElementById('cmd-cam-status');
    this.elSpeedBtns = document.querySelectorAll<HTMLButtonElement>('.cmd-speed-btn');
    this.elOrderBtns = document.querySelectorAll<HTMLButtonElement>('.cmd-order-btn');
    this.elResultOverlay = document.getElementById('cmd-result-overlay');
    this.elResultContent = document.getElementById('cmd-result-content');

    // Formation header buttons
    document.getElementById('cmd-btn-auto')?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.cb.audio.playUiClick();
      const save = this.cb.getSave();
      save.squads = buildAutoPlayerSquads(false);
      this.enemyPreviewSquads = buildEnemyCommanderSquads(save.squads);
      this.cb.persist();
      this.showToast('推奨バランスで10部隊・10エースを自動編成しました');
      this.renderFormation();
    });

    document.getElementById('cmd-btn-random')?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.cb.audio.playUiClick();
      const save = this.cb.getSave();
      save.squads = buildAutoPlayerSquads(true);
      this.enemyPreviewSquads = buildEnemyCommanderSquads(save.squads);
      this.cb.persist();
      this.showToast('100人名簿からランダムに10部隊を編成しました');
      this.renderFormation();
    });

    this.elFormationPlayerJoinBtn?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.cb.audio.playUiClick();
      const save = this.cb.getSave();
      save.playerParticipates = !save.playerParticipates;
      if (save.playerParticipates) {
        save.playerSquadIndex = this.selectedSlot;
      }
      this.cb.persist();
      this.showToast(
        save.playerParticipates
          ? `自機参戦ON！ 第${String((save.playerSquadIndex ?? 0) + 1).padStart(2, '0')}部隊の隊長として直接出撃します（⚙ 自機カスタマイズ可能）`
          : '自機参戦をOFFにしました（司令官視点のみで指揮）'
      );
      this.renderFormation();
    });

    this.elCustomizeBtn?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.cb.audio.playUiClick();
      this.openCustomizeModal();
    });

    document.getElementById('cmd-hangar-close')?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      this.closeCustomizeModal();
    });

    this.elHangarModal?.addEventListener('click', (e) => {
      if (e.target === this.elHangarModal) {
        this.cb.audio.playUiClick();
        this.closeCustomizeModal();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.customizeOpen) {
        e.preventDefault();
        this.closeCustomizeModal();
      }
    });

    this.elHangarJoinToggle?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.cb.audio.playUiClick();
      const save = this.cb.getSave();
      save.playerParticipates = !save.playerParticipates;
      if (save.playerParticipates) {
        save.playerSquadIndex = this.selectedSlot;
      }
      this.cb.persist();
      this.renderCustomizeModal();
      this.renderFormation();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-cmd-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.cmdPreset as keyof typeof COMMANDER_LOADOUT_PRESETS | undefined;
        if (!key || !COMMANDER_LOADOUT_PRESETS[key]) return;
        this.cb.audio.unlock();
        this.cb.audio.playPurchase();
        const save = this.cb.getSave();
        save.playerLoadout = { ...COMMANDER_LOADOUT_PRESETS[key].loadout };
        this.cb.persist();
        this.showToast(`自機プリセット適用: ${COMMANDER_LOADOUT_PRESETS[key].label}`);
        this.renderCustomizeModal();
        this.renderFormation();
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-cmd-hcam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.cmdHcam as HangarCameraPreset | undefined;
        if (!preset) return;
        this.cb.audio.playUiClick();
        document.querySelectorAll<HTMLButtonElement>('[data-cmd-hcam]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.hangarPreview?.setCameraPreset(preset);
      });
    });

    this.elHangarRotBtn?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      if (!this.hangarPreview) return;
      const next = !this.hangarPreview.isAutoRotate();
      this.hangarPreview.setAutoRotate(next);
      this.elHangarRotBtn?.classList.toggle('active', next);
    });

    this.elFormationSpectatorBtn?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.cb.audio.playUiClick();
      const save = this.cb.getSave();
      save.allyAiSpectator = !save.allyAiSpectator;
      this.cb.persist();
      this.showToast(
        save.allyAiSpectator
          ? '自軍AI委任をONにしました'
          : '自軍AI委任をOFF（手動指揮）にしました'
      );
      this.renderFormation();
    });

    document.getElementById('cmd-btn-deploy')?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.cb.audio.playUiClick();
      this.launchBattle();
    });

    document.getElementById('cmd-btn-back-title')?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      this.cb.onReturnTitle();
    });

    this.elSearchInput?.addEventListener('input', () => {
      this.searchQuery = (this.elSearchInput?.value ?? '').trim().toLowerCase();
      this.renderRosterList();
    });

    // Planning Phase Begin Combat CTA
    document.getElementById('cmd-btn-begin-combat')?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.cb.audio.playUiClick();
      this.engine?.beginCombat();
    });

    // Tactical Pause <-> Direct Action Resume/Open Buttons
    document.getElementById('cmd-btn-resume-action')?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.engine?.toggleTacticalCommandMode();
    });
    document.getElementById('cmd-btn-open-tacmap')?.addEventListener('click', () => {
      this.cb.audio.unlock();
      this.engine?.toggleTacticalCommandMode();
    });

    // Battle HUD AI Delegation / Spectator Mode toggle
    this.elAiDelegateBtn?.addEventListener('click', () => {
      if (!this.engine) return;
      this.cb.audio.unlock();
      const next = !this.engine.isAllyAiControl();
      const save = this.cb.getSave();
      save.allyAiSpectator = next;
      this.cb.persist();
      this.engine.setAllyAiControl(next);
    });

    document.getElementById('cmd-btn-take-manual')?.addEventListener('click', () => {
      if (!this.engine) return;
      this.cb.audio.unlock();
      const save = this.cb.getSave();
      save.allyAiSpectator = false;
      this.cb.persist();
      this.engine.setAllyAiControl(false);
    });

    // Spectator Camera Controls
    this.elCamFollowBtn?.addEventListener('click', () => {
      this.engine?.setCameraMode('follow');
    });
    document.getElementById('cmd-cam-next')?.addEventListener('click', () => {
      this.engine?.cycleFollowSquad();
    });
    this.elCamOverviewBtn?.addEventListener('click', () => {
      this.engine?.setCameraMode('overview');
    });
    this.elCamFreeBtn?.addEventListener('click', () => {
      this.engine?.setCameraMode('free');
    });

    // Battle HUD speed controls
    document.getElementById('cmd-spd-pause')?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      this.engine?.setPaused(true);
    });
    document.getElementById('cmd-spd-1x')?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      this.engine?.setSpeedMult(1);
    });
    document.getElementById('cmd-spd-2x')?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      this.engine?.setSpeedMult(2);
    });

    document.getElementById('cmd-btn-retreat')?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      this.stopBattle();
      this.cb.onExitBattleToFormation();
    });

    // Battle Order buttons
    document.getElementById('cmd-ord-all')?.addEventListener('click', () => {
      this.engine?.selectAllSquads();
    });
    document.getElementById('cmd-ord-reposition')?.addEventListener('click', () => {
      this.engine?.setOrderMode('reposition');
    });
    document.getElementById('cmd-ord-move')?.addEventListener('click', () => {
      this.engine?.setOrderMode('move');
    });
    document.getElementById('cmd-ord-waypoint')?.addEventListener('click', () => {
      this.engine?.setOrderMode('waypoint');
    });
    document.getElementById('cmd-ord-attack')?.addEventListener('click', () => {
      this.engine?.setOrderMode('attack');
    });
    document.getElementById('cmd-ord-defend')?.addEventListener('click', () => {
      this.engine?.issueOrderDefendBase();
    });
    document.getElementById('cmd-ord-assault')?.addEventListener('click', () => {
      this.engine?.issueOrderAssaultTower();
    });
    document.getElementById('cmd-ord-formation')?.addEventListener('click', () => {
      this.engine?.toggleFormationForSelected();
    });

    // Post-Battle Result Buttons
    document.getElementById('cmd-res-formation')?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      this.stopBattle();
      this.cb.onExitBattleToFormation();
    });
    document.getElementById('cmd-res-title')?.addEventListener('click', () => {
      this.cb.audio.playUiClick();
      this.stopBattle();
      this.cb.onReturnTitle();
    });

    this.initSkillButtons();
  }

  private initSkillButtons(): void {
    if (!this.elSkillBar) return;
    this.elSkillBar.innerHTML = COMMANDER_SKILLS.map(
      (sk) => `
      <button type="button" class="cmd-skill-btn" data-cmd-skill="${sk.id}" title="${escapeHtml(sk.descJa)}" style="--sk-col:${sk.accentColor};">
        <span class="cmd-sk-key">${sk.keyLabel}</span>
        <span class="cmd-sk-name">${escapeHtml(sk.shortJa)}</span>
        <span class="cmd-sk-meta" data-sk-meta="${sk.id}">${sk.cpCost}CP</span>
      </button>
    `
    ).join('');

    this.elSkillBar.querySelectorAll<HTMLButtonElement>('[data-cmd-skill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.cmdSkill as CommanderSkillId | undefined;
        if (!id) return;
        this.cb.audio.unlock();
        this.engine?.triggerTacticalSkill(id);
      });
    });
  }

  private showToast(msg: string): void {
    if (!this.elToast) return;
    this.elToast.textContent = msg;
    this.elToast.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.elToast?.classList.add('hidden');
    }, 2600);
  }

  private showRadio(
    speaker: string,
    line: string,
    accentColor = '#52f0ff',
    portraitId?: PortraitId,
    angerLevel = 0
  ): void {
    if (!this.elRadioBanner || !this.elRadioSpeaker || !this.elRadioText) return;
    const now = performance.now();
    // Do not let generic non-portrait squad skill text overwrite an active AI Commander voice banner
    if (!portraitId && now < this.radioLockUntil) {
      return;
    }
    if (portraitId === 'ai_commander') {
      this.radioLockUntil = now + (angerLevel >= 2 ? 7000 : 4800);
    }
    this.elRadioSpeaker.textContent = speaker;
    this.elRadioSpeaker.style.color = accentColor;
    this.elRadioText.textContent = line;
    this.elRadioBanner.style.borderColor = accentColor;
    this.elRadioBanner.classList.toggle('anger-2', angerLevel === 2);
    this.elRadioBanner.classList.toggle('anger-3', angerLevel >= 3);
    if (this.elRadioPortrait) {
      if (portraitId) {
        this.elRadioPortrait.innerHTML = renderPortraitHtml(portraitId, 'sm');
        this.elRadioPortrait.classList.remove('hidden');
      } else {
        this.elRadioPortrait.innerHTML = '';
        this.elRadioPortrait.classList.add('hidden');
      }
    }
    this.elRadioBanner.classList.remove('hidden');
    if (this.radioTimer !== null) window.clearTimeout(this.radioTimer);
    this.radioTimer = window.setTimeout(() => {
      this.elRadioBanner?.classList.add('hidden');
    }, angerLevel >= 2 ? 7500 : 5500);
  }

  public openFormation(): void {
    const save = this.cb.getSave();
    this.enemyPreviewSquads = buildEnemyCommanderSquads(save.squads);
    this.renderFormation();
  }

  public renderFormation(): void {
    const save = this.cb.getSave();
    if (this.enemyPreviewSquads.length !== 10) {
      this.enemyPreviewSquads = buildEnemyCommanderSquads(save.squads);
    }

    if (this.elRecordChip) {
      this.elRecordChip.textContent = `${save.wins}勝 ${save.losses}敗 / 撃破 ${save.totalKills}`;
    }

    const aiOn = Boolean(save.allyAiSpectator);
    const pJoin = Boolean(save.playerParticipates);
    const pIdx = Math.max(0, Math.min(9, save.playerSquadIndex ?? 0));

    if (this.elFormationPlayerJoinBtn) {
      this.elFormationPlayerJoinBtn.textContent = pJoin
        ? `自分も参戦: ON（第${String(pIdx + 1).padStart(2, '0')}部隊）`
        : '自分も参戦: OFF';
      this.elFormationPlayerJoinBtn.classList.toggle('active', pJoin);
    }
    if (this.elCustomizeBtn) {
      this.elCustomizeBtn.classList.toggle('highlight', pJoin);
      this.elCustomizeBtn.textContent = pJoin ? '⚙ 自機カスタマイズ（整備ハンガー）' : '⚙ 自機カスタマイズ';
    }
    if (this.elFormationSpectatorBtn) {
      this.elFormationSpectatorBtn.textContent = aiOn
        ? pJoin
          ? '全体AI委任（無線指示）: ON'
          : '自軍AI委任（観戦）: ON'
        : '自軍AI委任: OFF';
      this.elFormationSpectatorBtn.classList.toggle('active', aiOn);
    }
    if (this.elDeployBtn) {
      this.elDeployBtn.textContent = pJoin
        ? aiOn
          ? '自機参戦＋AI指揮官で出撃 ▶'
          : '自機参戦で出撃 ▶'
        : aiOn
        ? 'AI観戦で出撃 ▶'
        : '出撃・作戦開始 ▶';
    }

    this.renderMapSelector(save);
    this.renderSquadCards(save);
    this.renderSelectedSquadEditor(save);
    this.renderTierTabs();
    this.renderRosterList();
    this.renderEnemyPreview();
  }

  private renderMapSelector(save: CommanderSave): void {
    if (!this.elMapSelect) return;
    this.elMapSelect.innerHTML = COMMANDER_MAPS.map((m) => {
      const active = m.id === save.selectedMap ? 'active' : '';
      return `<button type="button" class="cmd-map-pill ${active}" data-cmd-map="${m.id}" title="${escapeHtml(m.descJa)}">${escapeHtml(m.nameJa)}</button>`;
    }).join('');

    this.elMapSelect.querySelectorAll<HTMLButtonElement>('[data-cmd-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.cmdMap as CommanderMapId | undefined;
        if (!id) return;
        this.cb.audio.playUiClick();
        save.selectedMap = id;
        this.cb.persist();
        this.renderMapSelector(save);
      });
    });
  }

  private renderSquadCards(save: CommanderSave): void {
    if (!this.elSquadGrid) return;
    const pJoin = Boolean(save.playerParticipates);
    const pIdx = Math.max(0, Math.min(9, save.playerSquadIndex ?? 0));
    const pStats = pJoin ? computeWalkerStats(this.getActivePlayerLoadout()) : null;

    this.elSquadGrid.innerHTML = save.squads
      .map((sq, idx) => {
        const role = getSquadRoleSpec(sq.role);
        const isPlayerSq = pJoin && idx === pIdx;
        const pilot = getArenaPilotById(sq.acePilotId) ?? ARENA_PILOT_ROSTER[idx];
        const tier = getTierInfo(pilot.tier);
        const persona = ARENA_PERSONA_PROFILES[pilot.personaId];
        const buff = computeAceSquadBuff(pilot);
        const selectedCls = idx === this.selectedSlot ? 'selected' : '';
        const playerCls = isPlayerSq ? 'is-player-squad' : '';

        if (isPlayerSq && pStats) {
          return `
            <button type="button" class="cmd-squad-card ${selectedCls} ${playerCls}" data-cmd-slot="${idx}">
              <div class="cmd-sq-top">
                <span class="cmd-sq-num">第${String(idx + 1).padStart(2, '0')}部隊</span>
                <span class="cmd-player-badge">★ 自機参戦</span>
                <span class="cmd-sq-count">自機+4</span>
              </div>
              <div class="cmd-sq-body">
                <div class="cmd-sq-portrait">${renderPortraitHtml('ren', 'sm')}</div>
                <div class="cmd-sq-meta">
                  <div class="cmd-sq-ace-row">
                    <span class="cmd-sq-ace-name" style="color:#78ffaa;">あなた（直接操作）</span>
                    <span class="cmd-persona-chip" style="color:${pStats.activeSkill.accentColor};">${pStats.activeSkill.icon}${escapeHtml(pStats.activeSkill.name)}</span>
                  </div>
                  <div class="cmd-sq-sub">
                    <span>右:${escapeHtml(pStats.weaponR.name)}</span>
                  </div>
                  <div class="cmd-sq-buff">左:${escapeHtml(pStats.weaponL.name)} / 肩:${escapeHtml(pStats.shoulder.name)}</div>
                </div>
              </div>
            </button>
          `;
        }

        return `
          <button type="button" class="cmd-squad-card ${selectedCls}" data-cmd-slot="${idx}">
            <div class="cmd-sq-top">
              <span class="cmd-sq-num">第${String(idx + 1).padStart(2, '0')}部隊</span>
              <span class="cmd-sq-role" style="border-color:${role.accentColor};color:${role.accentColor};">${escapeHtml(role.nameJa)}</span>
              <span class="cmd-sq-count">5機</span>
            </div>
            <div class="cmd-sq-body">
              <div class="cmd-sq-portrait">${renderPortraitHtml(pilot.portraitId, 'sm')}</div>
              <div class="cmd-sq-meta">
                <div class="cmd-sq-ace-row">
                  <span class="cmd-rank-badge" style="color:${tier.accentColor};border-color:${tier.accentColor};">#${String(pilot.rank).padStart(3, '0')}</span>
                  <span class="cmd-sq-ace-name">${escapeHtml(pilot.name)}</span>
                </div>
                <div class="cmd-sq-sub">
                  <span>${escapeHtml(pilot.callsign)}</span>
                  <span class="cmd-persona-chip" style="color:${persona.accentColor};">${escapeHtml(persona.shortTagJa)}</span>
                </div>
                <div class="cmd-sq-buff">${escapeHtml(buff.summaryJa)}</div>
              </div>
            </div>
          </button>
        `;
      })
      .join('');

    this.elSquadGrid.querySelectorAll<HTMLButtonElement>('[data-cmd-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number.parseInt(btn.dataset.cmdSlot ?? '0', 10);
        if (!Number.isFinite(idx)) return;
        this.cb.audio.playUiClick();
        this.selectedSlot = idx;
        this.renderSquadCards(save);
        this.renderSelectedSquadEditor(save);
        this.renderRosterList();
      });
    });
  }

  private renderSelectedSquadEditor(save: CommanderSave): void {
    const sq = save.squads[this.selectedSlot];
    if (!sq) return;
    const role = getSquadRoleSpec(sq.role);
    const pilot = getArenaPilotById(sq.acePilotId) ?? ARENA_PILOT_ROSTER[this.selectedSlot];
    const persona = ARENA_PERSONA_PROFILES[pilot.personaId];
    const buff = computeAceSquadBuff(pilot);
    const isPlayerHere = Boolean(save.playerParticipates) && (save.playerSquadIndex ?? 0) === this.selectedSlot;
    const pStats = computeWalkerStats(this.getActivePlayerLoadout());

    if (this.elSelectedHeader) {
      const loadoutStripHtml = isPlayerHere
        ? `
          <div class="cmd-ed-loadout-strip">
            <span>駆動: <strong>${LOCOMOTION_LABELS[pStats.locomotion]}</strong> (${pStats.weight}t)</span>
            <span>右: <strong>${escapeHtml(pStats.weaponR.name)}</strong></span>
            <span>左: <strong>${escapeHtml(pStats.weaponL.name)}</strong></span>
            <span>肩: <strong>${escapeHtml(pStats.shoulder.name)}</strong></span>
            <span>背面: <strong>${escapeHtml(pStats.pack.name)}</strong></span>
            <span>特殊[X]: <strong style="color:${pStats.activeSkill.accentColor};">${pStats.activeSkill.icon} ${escapeHtml(pStats.activeSkill.name)}</strong></span>
          </div>
        `
        : '';

      this.elSelectedHeader.innerHTML = `
        <div class="cmd-ed-title">
          <strong>第${String(this.selectedSlot + 1).padStart(2, '0')}部隊</strong>
          <span>${isPlayerHere ? '（自機1機＋随伴僚機4機 / 直接参戦中）' : '（エース1機＋僚機4機）'}</span>
        </div>
        <div class="cmd-ed-ace">
          <span>${isPlayerHere ? '部隊長: <strong style="color:#78ffaa;">あなた（カスタム自機で直接操作）</strong>' : `配属エース: <strong>#${String(pilot.rank).padStart(3, '0')} ${escapeHtml(pilot.name)}</strong>（${escapeHtml(persona.nameJa)}）`}</span>
          <span class="cmd-ed-buff">${escapeHtml(buff.summaryJa)}</span>
        </div>
        <div class="cmd-ed-player-row">
          <span style="font-size:10px;color:#9ed4be;">この部隊に自分のカスタム機を編入して直接参戦できます（戦闘中[M]で戦術指揮）</span>
          <div class="cmd-ed-player-actions">
            <button type="button" id="cmd-btn-open-hangar-inline" class="cmd-btn-sm cmd-customize-btn ${isPlayerHere ? 'highlight' : ''}">
              ⚙ 自機カスタマイズ
            </button>
            <button type="button" id="cmd-btn-assign-player-slot" class="cmd-btn-sm cmd-player-join-btn ${isPlayerHere ? 'active' : ''}">
              ${isPlayerHere ? '★ 自分の参戦を解除' : '★ この部隊の隊長として自分が参戦'}
            </button>
          </div>
        </div>
        ${loadoutStripHtml}
      `;

      document.getElementById('cmd-btn-open-hangar-inline')?.addEventListener('click', () => {
        this.cb.audio.unlock();
        this.cb.audio.playUiClick();
        this.openCustomizeModal();
      });

      document.getElementById('cmd-btn-assign-player-slot')?.addEventListener('click', () => {
        this.cb.audio.unlock();
        this.cb.audio.playUiClick();
        if (isPlayerHere) {
          save.playerParticipates = false;
          this.showToast('自機参戦を解除しました');
        } else {
          save.playerParticipates = true;
          save.playerSquadIndex = this.selectedSlot;
          this.showToast(`第${String(this.selectedSlot + 1).padStart(2, '0')}部隊の隊長として自機を編入しました！`);
        }
        this.cb.persist();
        this.renderFormation();
      });
    }

    if (this.elRoleGrid) {
      this.elRoleGrid.innerHTML =
        `<div class="cmd-role-pills">` +
        SQUAD_ROLE_LIST.map((r) => {
          const active = r.id === sq.role ? 'active' : '';
          return `<button type="button" class="cmd-role-btn ${active}" data-cmd-role="${r.id}" style="--role-col:${r.accentColor};">${escapeHtml(r.nameJa)}</button>`;
        }).join('') +
        `</div>` +
        `<div class="cmd-role-detail">
          <div class="cmd-role-desc">${escapeHtml(role.descJa)}</div>
          <div class="cmd-role-bars">
            <div class="cmd-bar-row"><span>火力</span><div class="cmd-bar-track"><div style="width:${role.statBars.atk}%;background:#ff7849;"></div></div></div>
            <div class="cmd-bar-row"><span>装甲</span><div class="cmd-bar-track"><div style="width:${role.statBars.def}%;background:#9be885;"></div></div></div>
            <div class="cmd-bar-row"><span>機動</span><div class="cmd-bar-track"><div style="width:${role.statBars.spd}%;background:#52f0ff;"></div></div></div>
            <div class="cmd-bar-row"><span>射程</span><div class="cmd-bar-track"><div style="width:${role.statBars.rng}%;background:#ffca4b;"></div></div></div>
          </div>
        </div>`;

      this.elRoleGrid.querySelectorAll<HTMLButtonElement>('[data-cmd-role]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rId = btn.dataset.cmdRole as SquadRoleId | undefined;
          if (!rId) return;
          this.cb.audio.playUiClick();
          sq.role = rId;
          this.cb.persist();
          this.renderSquadCards(save);
          this.renderSelectedSquadEditor(save);
        });
      });
    }
  }

  public openCustomizeModal(slot?: PartSlot): void {
    if (slot) this.activeCustomizeSlot = slot;
    this.customizeOpen = true;
    this.elHangarModal?.classList.remove('hidden');
    this.ensureHangarPreview();
    if (!this.previewTemplate) {
      const res = this.cb.getCommanderResources();
      if (res?.models?.playerWalker) {
        this.initPreviewModel(res.models.playerWalker, res.rustedMetalTex);
      }
    }
    this.renderCustomizeModal();
    this.hangarPreview?.setVisible(true);
    this.hangarPreview?.resize();
  }

  public closeCustomizeModal(): void {
    this.customizeOpen = false;
    this.elHangarModal?.classList.add('hidden');
    this.hangarPreview?.setPreviewLoadout(null);
    this.hangarPreview?.setVisible(false);
    this.renderFormation();
  }

  private renderCustomizeStatsBar(equipped: EquippedLoadout, preview: EquippedLoadout | null = null): void {
    if (!this.elHangarStats) return;
    const base = computeWalkerStats(equipped);
    const st = preview ? computeWalkerStats(preview) : base;

    const baseDefAvg = Math.round(
      (base.totalDef.ballistic + base.totalDef.explosive + base.totalDef.laser + base.totalDef.piercing + base.totalDef.blunt) / 5
    );
    const stDefAvg = Math.round(
      (st.totalDef.ballistic + st.totalDef.explosive + st.totalDef.laser + st.totalDef.piercing + st.totalDef.blunt) / 5
    );
    const baseSpeedPct = Math.round(base.speedMult * 100);
    const stSpeedPct = Math.round(st.speedMult * 100);
    const baseRangedPct = Math.round(base.damageMult * base.rangedDamageMult * 100);
    const stRangedPct = Math.round(st.damageMult * st.rangedDamageMult * 100);
    const stMeleePct = Math.round(st.damageMult * st.meleeDamageMult * 100);

    const save = this.cb.getSave();
    const sqIdx = Math.max(0, Math.min(9, save.playerSquadIndex ?? this.selectedSlot));
    const sq = save.squads[sqIdx];
    const role = getSquadRoleSpec(sq?.role ?? 'assault');
    const pilot = getArenaPilotById(sq?.acePilotId ?? '') ?? ARENA_PILOT_ROSTER[sqIdx];
    const buff = computeAceSquadBuff(pilot);
    const calcHp = (s: ReturnType<typeof computeWalkerStats>) => {
      const af = (s.torsoArmorMult + s.legArmorMult) * 0.5;
      const baseHp = Math.round(role.hp * buff.hpMult * Math.max(0.85, Math.min(1.4, af)) * 1.6);
      return Math.round(Math.max(920, baseHp * 1.65));
    };
    const baseEstHp = calcHp(base);
    const stEstHp = calcHp(st);

    this.elHangarStats.innerHTML = `
      <div class="cmd-hangar-stat">
        <div class="cmd-hangar-stat-lbl"><span>駆動・総重量</span><em>${LOCOMOTION_LABELS[st.locomotion]}</em></div>
        <div class="cmd-hangar-stat-val">${st.weight}t ${preview ? formatStatDelta(st.weight - base.weight, 't', true) : ''}</div>
        <div class="cmd-hangar-stat-track"><div class="cmd-hangar-stat-fill amber" style="width:${Math.min(100, Math.round((st.weight / 160) * 100))}%"></div></div>
      </div>
      <div class="cmd-hangar-stat">
        <div class="cmd-hangar-stat-lbl"><span>機動速度</span><em>推力${Math.round(st.flightThrust)} / 冷却${Math.round(st.coolingMult * 100)}%</em></div>
        <div class="cmd-hangar-stat-val">${stSpeedPct}% ${preview ? formatStatDelta(stSpeedPct - baseSpeedPct, '%') : ''}</div>
        <div class="cmd-hangar-stat-track"><div class="cmd-hangar-stat-fill cyan" style="width:${Math.min(100, Math.round((stSpeedPct / 150) * 100))}%"></div></div>
      </div>
      <div class="cmd-hangar-stat">
        <div class="cmd-hangar-stat-lbl"><span>平均装甲防御</span><em>実${st.totalDef.ballistic}/爆${st.totalDef.explosive}/光${st.totalDef.laser}</em></div>
        <div class="cmd-hangar-stat-val">${stDefAvg} ${preview ? formatStatDelta(stDefAvg - baseDefAvg) : ''}</div>
        <div class="cmd-hangar-stat-track"><div class="cmd-hangar-stat-fill" style="width:${Math.min(100, Math.round((stDefAvg / 180) * 100))}%"></div></div>
      </div>
      <div class="cmd-hangar-stat">
        <div class="cmd-hangar-stat-lbl"><span>射撃 / 近接火力</span><em>近接${stMeleePct}% ・ 装填${Math.round((1 / st.reloadMult) * 100)}%</em></div>
        <div class="cmd-hangar-stat-val">${stRangedPct}% ${preview ? formatStatDelta(stRangedPct - baseRangedPct, '%') : ''}</div>
        <div class="cmd-hangar-stat-track"><div class="cmd-hangar-stat-fill amber" style="width:${Math.min(100, Math.round((stRangedPct / 165) * 100))}%"></div></div>
      </div>
      <div class="cmd-hangar-stat">
        <div class="cmd-hangar-stat-lbl"><span>参戦時 推定HP</span><em>燃料 ${Math.round(st.maxFuel)}</em></div>
        <div class="cmd-hangar-stat-val">${stEstHp.toLocaleString()} ${preview ? formatStatDelta(stEstHp - baseEstHp) : ''}</div>
        <div class="cmd-hangar-stat-track"><div class="cmd-hangar-stat-fill" style="width:${Math.min(100, Math.round((stEstHp / 2000) * 100))}%"></div></div>
      </div>
    `;

    if (this.elHangarVpSpec) {
      this.elHangarVpSpec.textContent = `${LOCOMOTION_LABELS[st.locomotion]} / ${st.weight}t`;
    }
    if (this.elHangarVpBadge) {
      this.elHangarVpBadge.textContent = preview ? '換装プレビュー' : '装備反映中';
      this.elHangarVpBadge.classList.toggle('previewing', Boolean(preview));
    }
    if (this.elHangarSkill) {
      const sk = st.activeSkill;
      this.elHangarSkill.style.setProperty('--cmd-skill-col', sk.accentColor);
      this.elHangarSkill.innerHTML = `
        <div class="cmd-hangar-skill-head">
          <span class="cmd-hangar-skill-key">X</span>
          <span style="color:${sk.accentColor};">${sk.icon}</span>
          <span>連動特殊スキル: ${escapeHtml(sk.name)}</span>
          <span style="font-family:var(--font-mono);font-size:10px;color:#8cb29e;">[${sk.code}]</span>
        </div>
        <div class="cmd-hangar-skill-desc">${escapeHtml(sk.description)}</div>
        <div class="cmd-hangar-skill-meta">
          <span>CT <strong style="color:${sk.accentColor};">${st.effectiveSkillCooldown.toFixed(1)}秒</strong>${sk.duration > 0 ? ` ／ 効果 ${sk.duration.toFixed(0)}秒` : ''}</span>
          <span>連動元: ${escapeHtml(st.activeSkillSource)}</span>
        </div>
      `;
    }
  }

  private renderCustomizeModal(): void {
    const save = this.cb.getSave();
    const equipped = this.getActivePlayerLoadout();
    const pJoin = Boolean(save.playerParticipates);
    const pIdx = Math.max(0, Math.min(9, save.playerSquadIndex ?? 0));

    if (this.elHangarJoinToggle) {
      this.elHangarJoinToggle.textContent = pJoin
        ? `★ 自分も参戦: ON（第${String(pIdx + 1).padStart(2, '0')}部隊）`
        : '★ 自分も参戦: OFF（クリックでON）';
      this.elHangarJoinToggle.classList.toggle('active', pJoin);
    }

    this.renderCustomizeStatsBar(equipped, null);
    this.hangarPreview?.setPreviewLoadout(null);
    this.hangarPreview?.setCustomTint({
      armorTint: computeWalkerStats(equipped).torso.modifiers?.visualTint ?? 0x4b6e57,
      accentTint: 0xffd24c,
      visorColor: 0x78ffaa,
    });
    this.hangarPreview?.setLoadout(equipped);

    const weaponSlots = PART_SLOTS.slice(0, 4);
    const frameSlots = PART_SLOTS.slice(4);
    const renderSlotBtn = (s: (typeof PART_SLOTS)[number]) => {
      const cur = getPartById(equipped[s.slot]);
      const active = this.activeCustomizeSlot === s.slot ? 'active' : '';
      return `
        <button type="button" class="cmd-hangar-slot-btn ${active}" data-cmd-hslot="${s.slot}">
          <span class="cmd-hangar-slot-lbl">${escapeHtml(s.label)}</span>
          <span class="cmd-hangar-slot-name">${escapeHtml(cur?.name ?? '—')}</span>
        </button>
      `;
    };

    if (this.elHangarSlots) {
      this.elHangarSlots.innerHTML =
        `<div class="cmd-hangar-slot-group">武装スロット（4枠）</div>` +
        weaponSlots.map(renderSlotBtn).join('') +
        `<div class="cmd-hangar-slot-group">機体フレーム（4部位）</div>` +
        frameSlots.map(renderSlotBtn).join('');

      this.elHangarSlots.querySelectorAll<HTMLButtonElement>('[data-cmd-hslot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slot = btn.dataset.cmdHslot as PartSlot | undefined;
          if (!slot) return;
          this.cb.audio.playUiClick();
          this.activeCustomizeSlot = slot;
          if (slot === 'legs') this.hangarPreview?.setCameraPreset('legs');
          else if (slot === 'pack') this.hangarPreview?.setCameraPreset('back');
          else if (slot === 'weaponR' || slot === 'weaponL' || slot === 'shoulder') {
            this.hangarPreview?.setCameraPreset('weapons');
          } else {
            this.hangarPreview?.setCameraPreset('full');
          }
          this.renderCustomizeModal();
        });
      });
    }

    const activeSlotDesc = PART_SLOTS.find((s) => s.slot === this.activeCustomizeSlot) ?? PART_SLOTS[0];
    const parts = getPartsForSlot(this.activeCustomizeSlot);

    if (this.elHangarSlotTitle) {
      this.elHangarSlotTitle.textContent = `${activeSlotDesc.label} — 換装パーツ一覧（全パーツ自由装備）`;
    }
    if (this.elHangarSlotCount) {
      this.elHangarSlotCount.textContent = `${parts.length}種`;
    }

    if (this.elHangarPartsList) {
      this.elHangarPartsList.innerHTML = parts
        .map((p) => {
          const isEq = equipped[this.activeCustomizeSlot] === p.id;
          return `
            <div class="cmd-hangar-part-card ${isEq ? 'equipped' : ''}" data-cmd-part-card="${p.id}">
              <div class="cmd-hangar-part-top">
                ${renderPartIconHtml(p)}
                <div class="cmd-hangar-part-info">
                  <div class="cmd-hangar-part-name">${escapeHtml(p.name)}</div>
                  <div class="cmd-hangar-part-stats">${escapeHtml(p.statsSummary)}</div>
                </div>
                <button type="button" class="cmd-hangar-equip-btn" data-cmd-equip-id="${p.id}" ${isEq ? 'disabled' : ''}>
                  ${isEq ? '装備中' : '換装'}
                </button>
              </div>
              <div class="cmd-hangar-part-desc">${escapeHtml(p.description)}</div>
            </div>
          `;
        })
        .join('');

      this.elHangarPartsList.querySelectorAll<HTMLElement>('[data-cmd-part-card]').forEach((card) => {
        const pid = card.dataset.cmdPartCard;
        if (!pid) return;
        card.addEventListener('mouseenter', () => {
          if (equipped[this.activeCustomizeSlot] === pid) return;
          const previewLoadout: EquippedLoadout = { ...equipped, [this.activeCustomizeSlot]: pid };
          this.renderCustomizeStatsBar(equipped, previewLoadout);
          this.hangarPreview?.setCustomTint({
            armorTint: computeWalkerStats(previewLoadout).torso.modifiers?.visualTint ?? 0x4b6e57,
            accentTint: 0xffd24c,
            visorColor: 0x78ffaa,
          });
          this.hangarPreview?.setPreviewLoadout(previewLoadout);
        });
        card.addEventListener('mouseleave', () => {
          this.renderCustomizeStatsBar(equipped, null);
          this.hangarPreview?.setCustomTint({
            armorTint: computeWalkerStats(equipped).torso.modifiers?.visualTint ?? 0x4b6e57,
            accentTint: 0xffd24c,
            visorColor: 0x78ffaa,
          });
          this.hangarPreview?.setPreviewLoadout(null);
        });
      });

      this.elHangarPartsList.querySelectorAll<HTMLButtonElement>('[data-cmd-equip-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pid = btn.dataset.cmdEquipId;
          if (!pid) return;
          this.equipPlayerPart(this.activeCustomizeSlot, pid);
        });
      });
    }
  }

  public equipPlayerPart(slot: PartSlot, partId: string): boolean {
    const def = getPartById(partId);
    if (!def || !slotMatchesCategory(slot, def.category)) return false;
    const loadout = this.getActivePlayerLoadout();
    loadout[slot] = partId;
    this.cb.persist();
    this.cb.audio.unlock();
    this.cb.audio.playPurchase();
    this.showToast(`自機換装完了: ${def.name}`);
    if (this.customizeOpen) {
      this.renderCustomizeModal();
    }
    this.renderFormation();
    return true;
  }

  private renderTierTabs(): void {
    if (!this.elTierTabs) return;
    const tabs: Array<{ id: 'all' | ArenaTierId; label: string }> = [
      { id: 'all', label: '全100名' },
      ...ARENA_TIERS.map((t) => ({ id: t.id, label: `${t.id}級` })),
    ];
    this.elTierTabs.innerHTML = tabs
      .map(
        (t) =>
          `<button type="button" class="cmd-tier-tab ${this.tierFilter === t.id ? 'active' : ''}" data-cmd-tier="${t.id}">${t.label}</button>`
      )
      .join('');

    this.elTierTabs.querySelectorAll<HTMLButtonElement>('[data-cmd-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = btn.dataset.cmdTier as 'all' | ArenaTierId | undefined;
        if (!tier) return;
        this.cb.audio.playUiClick();
        this.tierFilter = tier;
        this.renderTierTabs();
        this.renderRosterList();
      });
    });
  }

  private renderRosterList(): void {
    if (!this.elRosterList) return;
    const save = this.cb.getSave();
    const assignedSlotByPilot = new Map<string, number>();
    save.squads.forEach((s, idx) => assignedSlotByPilot.set(s.acePilotId, idx));

    const filtered = ARENA_PILOT_ROSTER.filter((p) => {
      if (this.tierFilter !== 'all' && p.tier !== this.tierFilter) return false;
      if (this.searchQuery) {
        const hay = `${p.rank} ${p.name} ${p.callsign} ${p.faction} ${p.mechClass}`.toLowerCase();
        if (!hay.includes(this.searchQuery)) return false;
      }
      return true;
    });

    this.elRosterList.innerHTML = filtered
      .map((p) => {
        const assignedSlot = assignedSlotByPilot.get(p.id);
        const isCurrent = assignedSlot === this.selectedSlot;
        const isOther = assignedSlot !== undefined && assignedSlot !== this.selectedSlot;
        const tier = getTierInfo(p.tier);
        const persona = ARENA_PERSONA_PROFILES[p.personaId];
        const buff = computeAceSquadBuff(p);
        const cls = isCurrent ? 'is-current' : isOther ? 'is-assigned-other' : '';
        const statusHtml = isCurrent
          ? `<span class="cmd-roster-badge current">配属中（第${String(this.selectedSlot + 1).padStart(2, '0')}部隊）</span>`
          : isOther
          ? `<span class="cmd-roster-badge locked">第${String(assignedSlot! + 1).padStart(2, '0')}部隊に配属済</span>`
          : `<span class="cmd-roster-badge avail">配属可能</span>`;

        return `
          <button type="button" class="cmd-roster-row ${cls}" data-cmd-pilot="${p.id}" ${isOther ? 'disabled' : ''}>
            <div class="cmd-rr-rank" style="color:${tier.accentColor};">#${String(p.rank).padStart(3, '0')}</div>
            <div class="cmd-rr-main">
              <div class="cmd-rr-top">
                <span class="cmd-rr-name">${escapeHtml(p.name)}</span>
                <span class="cmd-rr-call">${escapeHtml(p.callsign)}</span>
                <span class="cmd-persona-chip" style="color:${persona.accentColor};">${escapeHtml(persona.shortTagJa)}</span>
              </div>
              <div class="cmd-rr-sub">${escapeHtml(p.mechClass)} / ${escapeHtml(buff.summaryJa)}</div>
            </div>
            <div class="cmd-rr-status">${statusHtml}</div>
          </button>
        `;
      })
      .join('');

    this.elRosterList.querySelectorAll<HTMLButtonElement>('[data-cmd-pilot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.cmdPilot;
        if (!pid) return;
        const existingSlot = save.squads.findIndex((s) => s.acePilotId === pid);
        if (existingSlot >= 0 && existingSlot !== this.selectedSlot) {
          this.cb.audio.playAlarm(320);
          return;
        }
        this.cb.audio.playPurchase();
        save.squads[this.selectedSlot].acePilotId = pid;
        this.enemyPreviewSquads = buildEnemyCommanderSquads(save.squads);
        this.cb.persist();
        const pilot = getArenaPilotById(pid);
        if (pilot) {
          this.showToast(`第${String(this.selectedSlot + 1).padStart(2, '0')}部隊に #${String(pilot.rank).padStart(3, '0')} ${pilot.name} を配属`);
        }
        this.renderSquadCards(save);
        this.renderSelectedSquadEditor(save);
        this.renderRosterList();
        this.renderEnemyPreview();
      });
    });
  }

  private renderEnemyPreview(): void {
    if (!this.elEnemyStrip) return;
    const names = this.enemyPreviewSquads.slice(0, 5).map((s) => {
      const p = getArenaPilotById(s.acePilotId);
      return p ? `#${String(p.rank).padStart(3, '0')} ${p.name}` : '???';
    });
    this.elEnemyStrip.textContent = `敵司令官 予定主力エース（計10部隊・50機）: ${names.join(' / ')} ほか5名`;
  }

  public launchBattle(): void {
    if (!this.elBattleCanvas) return;
    if (this.customizeOpen) {
      this.closeCustomizeModal();
    }
    const save = this.cb.getSave();
    const enemySquads = buildEnemyCommanderSquads(save.squads);
    this.enemyPreviewSquads = enemySquads;
    this.logLines = [];
    if (this.elResultOverlay) this.elResultOverlay.classList.add('hidden');

    if (!this.engine) {
      this.engine = new CommanderBattleEngine(this.elBattleCanvas, this.elMinimap, {
        audio: this.cb.audio,
        voice: this.cb.voice,
        getPlayerLoadout: () => this.getActivePlayerLoadout(),
        getResources: () => this.cb.getCommanderResources(),
        onLog: (msg, tone = 'info') => this.pushBattleLog(msg, tone),
        onRadio: (speaker, line, accentColor, portraitId, angerLevel) =>
          this.showRadio(speaker, line, accentColor, portraitId, angerLevel),
        onHudUpdate: (snap) => this.updateBattleHud(snap),
        onBattleEnd: (res) => this.handleBattleEnd(res),
      });
    }

    this.cb.onEnterBattleScreen();
    this.engine.startBattle(save.squads, enemySquads, save.selectedMap, {
      allyAiControl: Boolean(save.allyAiSpectator),
      playerParticipates: Boolean(save.playerParticipates),
      playerSquadIndex: save.playerSquadIndex ?? 0,
    });
  }

  public stopBattle(): void {
    this.engine?.stopBattle();
    if (this.elResultOverlay) this.elResultOverlay.classList.add('hidden');
    if (this.elRadioBanner) this.elRadioBanner.classList.add('hidden');
    if (this.elActionHud) this.elActionHud.classList.add('hidden');
    if (this.elTacticalPauseBanner) this.elTacticalPauseBanner.classList.add('hidden');
  }

  public isBattleActive(): boolean {
    return this.engine?.isActive() ?? false;
  }

  public simBattle(seconds: number): void {
    this.engine?.sim(seconds);
  }

  public getBattleSnapshot(): CommanderBattleSnapshot | null {
    return this.engine?.isActive() ? this.engine.getSnapshot() : this.lastSnapshot;
  }

  public debugBeginCombat(): void {
    this.engine?.beginCombat();
  }

  public debugSetAllyAiControl(enabled: boolean): void {
    const save = this.cb.getSave();
    save.allyAiSpectator = enabled;
    this.cb.persist();
    if (this.engine?.isActive()) {
      this.engine.setAllyAiControl(enabled);
    } else {
      this.renderFormation();
    }
  }

  public debugSetPlayerParticipates(enabled: boolean, squadIndex = 0): void {
    const save = this.cb.getSave();
    save.playerParticipates = enabled;
    save.playerSquadIndex = Math.max(0, Math.min(9, squadIndex));
    this.cb.persist();
    this.renderFormation();
  }

  public debugOpenCustomizeModal(slot?: PartSlot): void {
    this.openCustomizeModal(slot);
  }

  public debugCloseCustomizeModal(): void {
    this.closeCustomizeModal();
  }

  public debugEquipPlayerPart(slot: PartSlot, partId: string): boolean {
    return this.equipPlayerPart(slot, partId);
  }

  public debugGetPlayerLoadout(): EquippedLoadout {
    return { ...this.getActivePlayerLoadout() };
  }

  public debugTriggerPlayerSkill(): boolean {
    return this.engine?.triggerPlayerActiveSkillDebug() ?? false;
  }

  public debugToggleTacticalMap(): void {
    this.engine?.toggleTacticalCommandMode();
  }

  public debugForceAiDisobey(): void {
    this.engine?.debugForceAiDisobey();
  }

  public debugSetCameraMode(mode: CommanderCameraMode): void {
    this.engine?.setCameraMode(mode);
  }

  public debugOrderAllAssault(): void {
    if (!this.engine || !this.engine.isActive()) return;
    this.engine.selectAllSquads();
    this.engine.issueOrderAssaultTower();
  }

  public debugTriggerSkill(skillId: CommanderSkillId): boolean {
    if (!this.engine || !this.engine.isActive()) return false;
    return this.engine.triggerTacticalSkill(skillId);
  }

  public debugAddWaypoints(pts: Array<{ x: number; z: number }>): void {
    if (!this.engine || !this.engine.isActive()) return;
    pts.forEach((p, idx) => {
      this.engine!.issueMoveOrderToPoint(p.x, p.z, idx > 0);
    });
  }

  private pushBattleLog(msg: string, tone: string): void {
    const t = formatTimer(this.engine?.getElapsedSec() ?? this.lastSnapshot?.elapsedSec ?? 0);
    this.logLines.unshift({ text: `[${t}] ${msg}`, tone });
    if (this.logLines.length > 24) this.logLines.pop();
    if (this.elBattleLog) {
      this.elBattleLog.innerHTML = this.logLines
        .slice(0, 6)
        .map((l) => `<div class="cmd-log-line tone-${l.tone}">${escapeHtml(l.text)}</div>`)
        .join('');
    }
  }

  private updateBattleHud(snap: CommanderBattleSnapshot): void {
    this.lastSnapshot = snap;

    const pPct = Math.max(0, Math.round((snap.playerTowerHp / Math.max(1, snap.playerTowerMaxHp)) * 100));
    const ePct = Math.max(0, Math.round((snap.enemyTowerHp / Math.max(1, snap.enemyTowerMaxHp)) * 100));

    if (this.elPlayerTowerBar) this.elPlayerTowerBar.style.width = `${pPct}%`;
    if (this.elPlayerTowerText) this.elPlayerTowerText.textContent = `${snap.playerTowerHp.toLocaleString()} (${pPct}%)`;
    if (this.elEnemyTowerBar) this.elEnemyTowerBar.style.width = `${ePct}%`;
    if (this.elEnemyTowerText) this.elEnemyTowerText.textContent = `${snap.enemyTowerHp.toLocaleString()} (${ePct}%)`;
    if (this.elBattleTimer) {
      this.elBattleTimer.textContent =
        snap.phase === 'planning'
          ? snap.allyAiControl
            ? 'AI観戦準備'
            : '作戦準備'
          : formatTimer(snap.elapsedSec);
    }
    if (this.elUnitCounts) {
      const allyLabel = snap.allyAiControl ? '味方AI' : '味方';
      this.elUnitCounts.textContent = `${allyLabel} ${snap.playerWalkersAlive}/50機 (${snap.playerSquadsAlive}部隊)  VS  敵 ${snap.enemyWalkersAlive}/50機 (${snap.enemySquadsAlive}部隊)`;
    }
    if (this.elMapTag) this.elMapTag.textContent = snap.mapNameJa;

    const isActionView = snap.playerParticipates && snap.viewMode === 'action' && !snap.finished;

    document.querySelector('.cmd-battle-hud')?.classList.toggle('action-mode', isActionView);

    // Toggle Direct Action HUD vs Overhead RTS Command Dock
    if (this.elActionHud) {
      this.elActionHud.classList.toggle('hidden', !isActionView);
    }
    if (this.elBottomDock) {
      this.elBottomDock.classList.toggle('hidden', isActionView);
    }
    if (this.elTacticalPauseBanner) {
      this.elTacticalPauseBanner.classList.toggle(
        'hidden',
        !(snap.playerParticipates && snap.viewMode === 'command' && snap.tacticalPause && !snap.finished)
      );
    }
    if (this.elWorldTags) {
      this.elWorldTags.classList.toggle('hidden', isActionView);
    }
    if (this.elSpecBadgeText) {
      this.elSpecBadgeText.textContent = snap.playerParticipates
        ? '全体AI委任中（他9部隊はAI指揮・自機へ無線指示）'
        : 'AI観戦モード（味方AI vs 敵AI）';
    }

    // Update Direct Action Mech HUD when piloting
    if (isActionView) {
      if (this.elReticle) this.elReticle.classList.toggle('locked', snap.playerTargetLocked);
      if (this.elReticleTarget) {
        this.elReticleTarget.textContent = snap.playerTargetLocked ? `LOCK // ${snap.playerTargetName}` : '';
      }
      if (this.elAmSquad) {
        const pSq = snap.playerSquads[snap.playerSquadIndex];
        this.elAmSquad.textContent = `自機参戦 // 第${String(snap.playerSquadIndex + 1).padStart(2, '0')}部隊 (${pSq?.aliveCount ?? 0}/5)`;
      }
      if (this.elAmKills) this.elAmKills.textContent = `自機撃破 ${snap.playerKills}`;
      const hpPct = Math.max(0, Math.min(100, Math.round((snap.playerHp / Math.max(1, snap.playerMaxHp)) * 100)));
      const fuelPct = Math.max(0, Math.min(100, Math.round((snap.playerFuel / Math.max(1, snap.playerMaxFuel)) * 100)));
      const heatPct = Math.max(0, Math.min(100, snap.playerHeat));
      if (this.elAmHpBar) {
        this.elAmHpBar.style.width = `${hpPct}%`;
        this.elAmHpBar.style.background = hpPct > 50 ? '#78ffaa' : hpPct > 25 ? '#ffd24c' : '#ff4e42';
      }
      if (this.elAmHpTxt) this.elAmHpTxt.textContent = `${snap.playerHp}/${snap.playerMaxHp}`;
      if (this.elAmFuelBar) this.elAmFuelBar.style.width = `${fuelPct}%`;
      if (this.elAmFuelTxt) this.elAmFuelTxt.textContent = `${fuelPct}%`;
      if (this.elAmHeatBar) {
        this.elAmHeatBar.style.width = `${heatPct}%`;
        this.elAmHeatBar.style.background = snap.playerOverheated ? '#ff3838' : '#ff8a3d';
      }
      if (this.elAmHeatTxt) this.elAmHeatTxt.textContent = snap.playerOverheated ? '過熱!' : `${heatPct}%`;
      if (this.elAmWpnR) {
        this.elAmWpnR.textContent = `右武装[左]: ${snap.playerWeaponRName} (${snap.playerReloadingR ? '装填中...' : `${snap.playerAmmoR}/${snap.playerMagR}`})`;
      }
      if (this.elAmWpnL) {
        this.elAmWpnL.textContent = `左武装[右]: ${snap.playerWeaponLName}`;
      }
      if (this.elAmWpnS) {
        this.elAmWpnS.textContent = `肩兵装[E/G]: ${snap.playerShoulderName} (${snap.playerShoulderCd > 0 ? `CD ${snap.playerShoulderCd}s` : 'READY'})`;
      }
      if (this.elAmWpnP) {
        this.elAmWpnP.textContent = `背面[Q]: ${snap.playerPackName} (${snap.playerPackCd > 0 ? `CD ${snap.playerPackCd}s` : 'READY'})`;
      }
      if (this.elAmSkill) {
        const skStatus = snap.playerOverdriveActive
          ? '発動中!'
          : snap.playerSkillCd > 0
          ? `CD ${snap.playerSkillCd}s`
          : 'READY';
        this.elAmSkill.style.color = snap.playerSkillCd <= 0 ? snap.playerSkillColor : '#9db8ab';
        this.elAmSkill.textContent = `特殊[X]: ${snap.playerSkillIcon} ${snap.playerSkillName} (${skStatus})`;
      }
      if (this.elAiOrderCard) {
        if (snap.aiOrder) {
          this.elAiOrderCard.classList.remove('hidden');
          this.elAiOrderCard.classList.toggle('anger-2', snap.aiOrder.angerLevel === 2);
          this.elAiOrderCard.classList.toggle('anger-3', snap.aiOrder.angerLevel >= 3);
          if (this.elAiOrdLabel) this.elAiOrdLabel.textContent = snap.aiOrder.labelJa;
          if (this.elAiOrdDist) this.elAiOrdDist.textContent = `残り ${snap.aiOrder.distMeters}m`;
          if (this.elAiOrdStatus) this.elAiOrdStatus.textContent = snap.aiOrder.statusJa;
        } else {
          this.elAiOrderCard.classList.add('hidden');
        }
      }
    }

    // AI Delegation / Spectator Mode toggle button & bars
    if (this.elAiDelegateBtn) {
      this.elAiDelegateBtn.textContent = snap.allyAiControl ? 'AI委任: ON' : 'AI委任: OFF';
      this.elAiDelegateBtn.classList.toggle('active-ai', snap.allyAiControl);
    }
    if (this.elOrderBar) {
      this.elOrderBar.classList.toggle('hidden', snap.allyAiControl);
    }
    if (this.elSpectatorBar) {
      this.elSpectatorBar.classList.toggle('hidden', !snap.allyAiControl);
    }
    if (this.elCamFollowBtn) {
      this.elCamFollowBtn.classList.toggle('active', snap.cameraMode === 'follow');
    }
    if (this.elCamOverviewBtn) {
      this.elCamOverviewBtn.classList.toggle('active', snap.cameraMode === 'overview');
    }
    if (this.elCamFreeBtn) {
      this.elCamFreeBtn.classList.toggle('active', snap.cameraMode === 'free');
    }
    if (this.elCamStatus) {
      if (snap.cameraMode === 'overview') {
        this.elCamStatus.textContent = 'カメラ: 戦況全体俯瞰';
      } else if (snap.cameraMode === 'follow') {
        this.elCamStatus.textContent = `追従中: ${snap.followSquadLabel || '注目部隊'}`;
      } else {
        this.elCamStatus.textContent = 'カメラ: 自由操作（WASD/ホイール）';
      }
    }

    // Pre-Battle Planning Phase Banner & Reposition button visibility
    if (this.elPlanningBanner) {
      this.elPlanningBanner.classList.toggle('hidden', snap.phase !== 'planning');
    }
    if (this.elPlanTitle && this.elPlanSub) {
      if (snap.allyAiControl) {
        this.elPlanTitle.textContent = '作戦準備フェーズ // AI観戦モード有効';
        this.elPlanSub.textContent =
          '自軍AI委任がONです。「戦闘開始」または[Space]で味方AIと敵AIの自動戦術バトルを観戦できます（手動切替も随時可能）。';
      } else {
        this.elPlanTitle.textContent = '作戦準備フェーズ // PRE-BATTLE PLANNING';
        this.elPlanSub.textContent =
          '青枠内で初期配置移動[P]、右クリック／Shift+右クリックで初期進軍ルートを指定して開戦せよ！';
      }
    }
    if (this.elRepositionBtn) {
      this.elRepositionBtn.classList.toggle('hidden', snap.phase !== 'planning');
    }

    // Drag-Box Selection Overlay
    if (this.elDragBox) {
      if (snap.dragBox.active && (snap.dragBox.w > 6 || snap.dragBox.h > 6)) {
        this.elDragBox.classList.remove('hidden');
        this.elDragBox.style.left = `${snap.dragBox.x}px`;
        this.elDragBox.style.top = `${snap.dragBox.y}px`;
        this.elDragBox.style.width = `${snap.dragBox.w}px`;
        this.elDragBox.style.height = `${snap.dragBox.h}px`;
      } else {
        this.elDragBox.classList.add('hidden');
      }
    }

    // Command Points (CP) Gauge & Tactical Skill Buttons
    const cpPct = Math.max(0, Math.min(100, Math.round((snap.commandPoints / Math.max(1, snap.maxCommandPoints)) * 100)));
    if (this.elCpBar) this.elCpBar.style.width = `${cpPct}%`;
    if (this.elCpText) this.elCpText.textContent = `${snap.commandPoints} / ${snap.maxCommandPoints} CP`;

    if (this.elSkillBar) {
      for (const sk of snap.skills) {
        const btn = this.elSkillBar.querySelector<HTMLButtonElement>(`[data-cmd-skill="${sk.id}"]`);
        const meta = this.elSkillBar.querySelector<HTMLElement>(`[data-sk-meta="${sk.id}"]`);
        if (btn) {
          btn.disabled = !sk.canCast;
          btn.classList.toggle('ready', sk.canCast);
          btn.classList.toggle('on-cd', sk.cooldownLeft > 0.05);
        }
        if (meta) {
          meta.textContent =
            sk.cooldownLeft > 0.05
              ? `CD ${Math.ceil(sk.cooldownLeft)}s`
              : snap.allyAiControl
              ? `AI運用 ${sk.cpCost}CP`
              : `${sk.cpCost}CP`;
        }
      }
    }

    // Speed buttons active state (exclude AI delegate toggle button)
    this.elSpeedBtns?.forEach((b) => {
      const id = b.id;
      if (id === 'cmd-btn-ai-delegate') return;
      const isAct =
        (id === 'cmd-spd-pause' && (snap.paused || snap.phase === 'planning')) ||
        (id === 'cmd-spd-1x' && snap.phase === 'combat' && !snap.paused && snap.speedMult === 1) ||
        (id === 'cmd-spd-2x' && snap.phase === 'combat' && !snap.paused && snap.speedMult === 2);
      b.classList.toggle('active', isAct);
    });

    // Order buttons active state (exclude spectator camera buttons)
    this.elOrderBtns?.forEach((b) => {
      const id = b.id;
      if (id.startsWith('cmd-cam-') || id === 'cmd-btn-take-manual') return;
      const isAct =
        (id === 'cmd-ord-move' && snap.activeOrderMode === 'move') ||
        (id === 'cmd-ord-attack' && snap.activeOrderMode === 'attack') ||
        (id === 'cmd-ord-waypoint' && snap.activeOrderMode === 'waypoint') ||
        (id === 'cmd-ord-reposition' && snap.activeOrderMode === 'reposition');
      b.classList.toggle('active', isAct);
    });

    // Bottom 10-squad command deck
    if (this.elSquadDeck) {
      this.elSquadDeck.innerHTML = snap.playerSquads
        .map((sq) => {
          const keyLabel = sq.index === 9 ? '0' : String(sq.index + 1);
          const deadCls = sq.aliveCount <= 0 ? 'dead' : '';
          const isFollowed =
            snap.cameraMode === 'follow' &&
            snap.followSquadFaction === 'player' &&
            snap.followSquadIndex === sq.index;
          const selCls = sq.selected || isFollowed ? 'selected' : '';
          const hpPct = Math.round(sq.hpRatio * 100);
          const buffs: string[] = [];
          if (sq.overdriveActive) buffs.push('突撃');
          if (sq.focusFireActive) buffs.push('集中');
          if (sq.inSmoke) buffs.push('煙幕');
          if (sq.repairGlowActive) buffs.push('修復');
          const buffBadge = buffs.length > 0 ? `<span class="cmd-dc-buff">${buffs.join('/')}</span>` : '';
          const wpBadge = sq.waypointCount > 1 ? `(${sq.waypointCount}点)` : '';
          return `
            <button type="button" class="cmd-deck-card ${selCls} ${deadCls}" data-deck-idx="${sq.index}">
              <div class="cmd-dc-head">
                <span class="cmd-dc-key">${keyLabel}</span>
                <span class="cmd-dc-role" style="color:${sq.roleColor};">${escapeHtml(sq.roleShort)}</span>
                <span class="cmd-dc-alive">${sq.aliveCount}/5</span>
              </div>
              <div class="cmd-dc-ace">${sq.aceAlive ? '★' : '✖'}${escapeHtml(sq.aceName.split('・')[0])}${buffBadge}</div>
              <div class="cmd-dc-bar"><div style="width:${hpPct}%;"></div></div>
              <div class="cmd-dc-foot">
                <span>${ORDER_LABEL_JA[sq.order]}${wpBadge}</span>
                <span>${sq.formation === 'tight' ? '密集' : '散開'}</span>
              </div>
            </button>
          `;
        })
        .join('');

      this.elSquadDeck.querySelectorAll<HTMLButtonElement>('[data-deck-idx]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const idx = Number.parseInt(btn.dataset.deckIdx ?? '0', 10);
          if (this.lastSnapshot?.allyAiControl) {
            this.engine?.followSquad('player', idx);
            return;
          }
          if (e.detail >= 2) {
            this.engine?.focusSquadCamera(idx);
          } else {
            this.engine?.selectSquad(idx, e.shiftKey || e.ctrlKey);
          }
        });
      });
    }

    // 3D-to-2D Projected World Tags (Towers + Squads with Buff Icons)
    if (this.elWorldTags) {
      let html = '';
      if (snap.playerTowerScreen.visible && snap.playerTowerHp > 0) {
        html += `<div class="cmd-wtag tower-player" style="left:${snap.playerTowerScreen.x.toFixed(0)}px;top:${snap.playerTowerScreen.y.toFixed(0)}px;">味方司令タワー ${pPct}%</div>`;
      }
      if (snap.enemyTowerScreen.visible && snap.enemyTowerHp > 0) {
        html += `<div class="cmd-wtag tower-enemy" style="left:${snap.enemyTowerScreen.x.toFixed(0)}px;top:${snap.enemyTowerScreen.y.toFixed(0)}px;">敵司令タワー ${ePct}%</div>`;
      }
      for (const sq of snap.playerSquads) {
        if (!sq.screenVisible) continue;
        const isFollowed =
          snap.cameraMode === 'follow' &&
          snap.followSquadFaction === 'player' &&
          snap.followSquadIndex === sq.index;
        const sel = sq.selected ? 'selected' : '';
        const fol = isFollowed ? 'followed' : '';
        const icons =
          (sq.overdriveActive ? '⚡' : '') +
          (sq.inSmoke ? '☁' : '') +
          (sq.focusFireActive ? '◎' : '') +
          (sq.repairGlowActive ? '✚' : '');
        const orderTag = snap.allyAiControl ? ` [${ORDER_LABEL_JA[sq.order]}]` : '';
        html += `<div class="cmd-wtag sq-player ${sel} ${fol}" style="left:${sq.screenX.toFixed(0)}px;top:${sq.screenY.toFixed(0)}px;">
          <span>${isFollowed ? '追従 ' : ''}${String(sq.index + 1).padStart(2, '0')} ${escapeHtml(sq.roleShort)} ${sq.aliveCount}/5${orderTag} ${icons}</span>
          <div class="cmd-wtag-bar"><div style="width:${Math.round(sq.hpRatio * 100)}%;"></div></div>
        </div>`;
      }
      for (const sq of snap.enemySquads) {
        if (!sq.screenVisible) continue;
        const isFollowed =
          snap.cameraMode === 'follow' &&
          snap.followSquadFaction === 'enemy' &&
          snap.followSquadIndex === sq.index;
        const fol = isFollowed ? 'followed' : '';
        html += `<div class="cmd-wtag sq-enemy ${fol}" style="left:${sq.screenX.toFixed(0)}px;top:${sq.screenY.toFixed(0)}px;">
          <span>${isFollowed ? '追従 ' : ''}E${String(sq.index + 1).padStart(2, '0')} ${escapeHtml(sq.roleShort)} ${sq.aliveCount}/5</span>
          <div class="cmd-wtag-bar"><div style="width:${Math.round(sq.hpRatio * 100)}%;"></div></div>
        </div>`;
      }
      this.elWorldTags.innerHTML = html;
    }
  }

  private handleBattleEnd(res: CommanderBattleResult): void {
    const save = this.cb.getSave();
    if (res.victory) save.wins += 1;
    else save.losses += 1;
    save.totalKills += res.playerTotalKills;
    this.cb.persist();

    if (!this.elResultOverlay || !this.elResultContent) return;
    const mvpList = res.acePerformances.slice(0, 5);
    const kickerText = res.wasSpectatorMode
      ? res.victory
        ? 'AI観戦バトル決着 // ALLY AI VICTORY'
        : 'AI観戦バトル決着 // ENEMY AI VICTORY'
      : res.victory
      ? 'OPERATION COMPLETE // VICTORY'
      : 'OPERATION FAILED // DEFEAT';
    const titleText = res.wasSpectatorMode
      ? res.victory
        ? '味方AI軍 勝利'
        : '敵AI軍 勝利'
      : res.victory
      ? '作戦勝利'
      : '作戦失敗';
    this.elResultContent.innerHTML = `
      <div class="cmd-res-banner ${res.victory ? 'win' : 'lose'}">
        <div class="cmd-res-kicker">${kickerText}</div>
        <h2>${titleText}</h2>
        <p>${escapeHtml(res.reasonJa)}</p>
      </div>
      <div class="cmd-res-stats">
        <div class="cmd-res-stat"><span>作戦時間</span><strong>${formatTimer(res.elapsedSec)}</strong></div>
        <div class="cmd-res-stat"><span>味方司令タワー</span><strong>${res.playerTowerHpPct}%</strong></div>
        <div class="cmd-res-stat"><span>敵司令タワー</span><strong>${res.enemyTowerHpPct}%</strong></div>
        <div class="cmd-res-stat"><span>味方残存戦力</span><strong>${res.playerSquadsAlive}/10部隊（${res.playerWalkersAlive}/50機）</strong></div>
        <div class="cmd-res-stat"><span>敵残存戦力</span><strong>${res.enemySquadsAlive}/10部隊（${res.enemyWalkersAlive}/50機）</strong></div>
        <div class="cmd-res-stat"><span>総撃破数</span><strong>${res.playerTotalKills}機</strong></div>
      </div>
      <div class="cmd-res-mvp-title">主力エース戦果（上位5部隊）</div>
      <div class="cmd-res-mvp-list">
        ${mvpList
          .map(
            (a) => `
            <div class="cmd-res-mvp-row">
              <div class="cmd-res-mvp-port">${renderPortraitHtml(a.pilot.portraitId, 'sm')}</div>
              <div class="cmd-res-mvp-info">
                <strong>第${String(a.squadIndex + 1).padStart(2, '0')}部隊 ${escapeHtml(a.pilot.name)}</strong>
                <span>#${String(a.pilot.rank).padStart(3, '0')} ${escapeHtml(a.pilot.callsign)} / ${escapeHtml(a.roleNameJa)} / 残存 ${a.survivingMembers}/5機</span>
              </div>
              <div class="cmd-res-mvp-score">
                <strong>${a.kills}撃破</strong>
                <span>与ダメ ${a.damageDealt.toLocaleString()}</span>
              </div>
            </div>
          `
          )
          .join('')}
      </div>
    `;
    this.elResultOverlay.classList.remove('hidden');
  }
}

export function getCommanderMapName(id: CommanderMapId): string {
  return getCommanderMapConfig(id).nameJa;
}

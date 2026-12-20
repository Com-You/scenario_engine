import { MercenaryGame } from './game.js';
import { createDefaultSave, loadSave, persistSave, registerAutoSave } from './platform.js';
import {
  CATEGORY_LABELS,
  computeWalkerStats,
  countEquippedOccurrences,
  EquippedLoadout,
  getAllParts,
  getPartBlastRadius,
  getPartById,
  getPartSkillHint,
  getPartsForSlot,
  getShopParts,
  getWingmanPreset,
  LOCOMOTION_LABELS,
  PART_SLOTS,
  PartCategory,
  PartDefinition,
  PartSlot,
  WINGMAN_PRESETS,
} from './parts.js';
import {
  AudioMode,
  getMapScenario,
  MapId,
  MissionResult,
  PersistentSave,
  PREP_OPTIONS,
  PrepOptionConfig,
  PrepOutcome,
  ScreenMode,
} from './types.js';
import {
  CAMPAIGN_CHAPTERS,
  CHARACTER_PROFILES,
  getChapterByMapId,
  getChapterByNumber,
  getPartUnlockChapter,
} from './story.js';
import { getSpeakerMeta, renderPortraitHtml } from './portraits.js';
import { renderPartIconHtml } from './mech_visuals.js';
import { CutscenePlayer } from './cutscene.js';
import { EndingPhase, EndingPlayer } from './ending.js';
import { HangarCameraPreset, HangarPreview } from './hangar_preview.js';
import {
  awardMissionXp,
  buildWingmanPilotProfile,
  computePilotBonuses,
  getPilotRankTitle,
  getPilotTraitDef,
  getSpentSkillPoints,
  getXpForNextLevel,
  investPilotSkill,
  PILOT_MAX_LEVEL,
  PILOT_SKILLS,
  PILOT_TRAITS,
  refundPilotSkill,
  resetPilotSkills,
} from './pilot.js';
import {
  applyFrontlineBattleOutcome,
  buildFrontlineOperation,
  createDefaultFrontlineSave,
  enterWarPhase,
  FrontlineBattlePlugin,
  FrontlineOperation,
  FrontlineSave,
  getWarCaptureCounts,
  loadFrontlineSave,
  persistFrontlineSave,
} from './frontline.js';
import { FrontlineUiController } from './frontline_ui.js';
import {
  applySurvivalBattleOutcome,
  buildSurvivalStageConfig,
  createDefaultSurvivalRecord,
  createNewSurvivalRun,
  loadSurvivalRecord,
  persistSurvivalRecord,
  SurvivalBattlePlugin,
  SurvivalRecord,
  SurvivalRunState,
} from './survival.js';
import { SurvivalUiController } from './survival_ui.js';
import { registerArenaParts } from './arena_parts.js';
import { ArenaPilotSpec, ensureArenaPilotsRegistered, getArenaPilotByRank } from './arena_pilots.js';
import {
  applyArenaMatchOutcome,
  ArenaBattlePlugin,
  ArenaSave,
  createDefaultArenaSave,
  loadArenaSave,
  persistArenaSave,
} from './arena.js';
import { ArenaUiController } from './arena_ui.js';
import {
  applyTerraformShiftOutcome,
  createDefaultTerraformSave,
  getTerraformOverallProgress,
  getTerraformPhaseInfo,
  loadTerraformSave,
  persistTerraformSave,
  TerraformBattlePlugin,
  TerraformSave,
} from './terraform.js';
import { TerraformUiController } from './terraform_ui.js';
import {
  applyWarlordBattleOutcome,
  createDefaultWarlordSave,
  formatWarlordDate,
  getPlayerCastles,
  loadWarlordSave,
  persistWarlordSave,
  WarlordBattlePlugin,
  WarlordPendingBattle,
  WarlordSave,
} from './warlord.js';
import { WarlordUiController } from './warlord_ui.js';
import {
  CommanderSave,
  createDefaultCommanderSave,
  loadCommanderSave,
  persistCommanderSave,
} from './commander.js';
import { CommanderUiController } from './commander_ui.js';
import {
  applyEsportsMatchOutcome,
  createDefaultEsportsSave,
  ensureEsportsPortraitsRegistered,
  ESPORTS_CHAPTERS,
  EsportsBattlePlugin,
  EsportsChapterSpec,
  EsportsSave,
  getEsportsChapter,
  loadEsportsSave,
  persistEsportsSave,
} from './esports.js';
import { EsportsUiController } from './esports_ui.js';
import {
  applyEsportsWorldMatchOutcome,
  createDefaultEsportsWorldSave,
  ensureEsportsWorldPortraitsRegistered,
  ESPORTS_WORLD_CHAPTERS,
  EsportsWorldBattlePlugin,
  EsportsWorldChapterSpec,
  EsportsWorldSave,
  getEsportsWorldChapter,
  loadEsportsWorldSave,
  persistEsportsWorldSave,
} from './esports_world.js';
import { EsportsWorldUiController } from './esports_world_ui.js';
import {
  debugLog,
  getScreenLabelJa,
  initDebugPanel,
  isDebugMode,
  setDebugMode,
  setDebugPanelScreen,
} from './debug_logger.js';

registerArenaParts();
ensureArenaPilotsRegistered();
ensureEsportsPortraitsRegistered();
ensureEsportsWorldPortraitsRegistered();

let save: PersistentSave = createDefaultSave();
let frontlineSave: FrontlineSave = createDefaultFrontlineSave();
let activeFrontlineOp: FrontlineOperation | null = null;
let survivalRecord: SurvivalRecord = createDefaultSurvivalRecord();
let survivalRun: SurvivalRunState | null = null;
let arenaSave: ArenaSave = createDefaultArenaSave();
let activeArenaOpponentId: string | null = null;
let esportsSave: EsportsSave = createDefaultEsportsSave();
let activeEsportsChapterNum: number | null = null;
let esportsWorldSave: EsportsWorldSave = createDefaultEsportsWorldSave();
let activeEsportsWorldChapterNum: number | null = null;
let terraformSave: TerraformSave = createDefaultTerraformSave();
let warlordSave: WarlordSave = createDefaultWarlordSave();
let activeWarlordBattle: WarlordPendingBattle | null = null;
let commanderSave: CommanderSave = createDefaultCommanderSave();
const selectedPrepIds = new Set<PrepOptionConfig['id']>();

type BaseTab = 'briefing' | 'hangar' | 'pilot' | 'shop' | 'codex';
type ShopFilter = 'all' | PartCategory;

let activeBaseTab: BaseTab = 'briefing';
let activeHangarSlot: PartSlot = 'weaponR';
let activeShopFilter: ShopFilter = 'all';
let briefingLineIndex = 0;
let pendingNextMapId: MapId | null = null;

const elTitle = document.getElementById('title-screen')!;
const elPrep = document.getElementById('prep-screen')!;
const elFrontline = document.getElementById('frontline-screen')!;
const elSurvival = document.getElementById('survival-screen')!;
const elArena = document.getElementById('arena-screen')!;
const elEsports = document.getElementById('esports-screen')!;
const elEsportsWorld = document.getElementById('esports-world-screen')!;
const elTerraform = document.getElementById('terraform-screen')!;
const elWarlord = document.getElementById('warlord-screen')!;
const elCommander = document.getElementById('commander-screen')!;
const elCommanderBattle = document.getElementById('commander-battle-screen')!;
const elHud = document.getElementById('hud')!;
const elResult = document.getElementById('result-screen')!;
const elEnding = document.getElementById('ending-screen')!;

const elTitleRecord = document.getElementById('title-record')!;
const elTitleFrontlineRecord = document.getElementById('title-frontline-record');
const elTitleSurvivalRecord = document.getElementById('title-survival-record');
const elTitleArenaRecord = document.getElementById('title-arena-record');
const elTitleEsportsRecord = document.getElementById('title-esports-record');
const elTitleEsportsWorldRecord = document.getElementById('title-esports-world-record');
const elTitleTerraformRecord = document.getElementById('title-terraform-record');
const elTitleWarlordRecord = document.getElementById('title-warlord-record');
const elTitleCommanderRecord = document.getElementById('title-commander-record');
const elPrepCredits = document.getElementById('prep-credits')!;
const elPrepPilotLv = document.getElementById('prep-pilot-lv');
const elTabPilotSpBadge = document.getElementById('tab-pilot-sp-badge');
const elPrepChapter = document.getElementById('prep-chapter')!;
const elPrepMissions = document.getElementById('prep-missions')!;
const elPrepExtracts = document.getElementById('prep-extracts')!;
const elPrepGrid = document.getElementById('prep-options-grid')!;
const elPrepMapGrid = document.getElementById('prep-map-grid')!;
const elPrepMapSelected = document.getElementById('prep-map-selected')!;
const elPrepRouteBrief = document.getElementById('prep-route-brief')!;
const elPrepWingmanGrid = document.getElementById('prep-wingman-grid')!;
const elPrepWingmanSelected = document.getElementById('prep-wingman-selected')!;
const elPrepInvestTotal = document.getElementById('prep-invest-total')!;
const elPrepFooterNote = document.getElementById('prep-footer-note')!;
const elLoadoutStrip = document.getElementById('prep-loadout-strip')!;
const elStoryBriefBox = document.getElementById('story-brief-box')!;

const elPanelBriefing = document.getElementById('panel-briefing')!;
const elPanelHangar = document.getElementById('panel-hangar')!;
const elPanelPilot = document.getElementById('panel-pilot')!;
const elPanelShop = document.getElementById('panel-shop')!;
const elPanelCodex = document.getElementById('panel-codex')!;

const elPilotDossierHeader = document.getElementById('pilot-dossier-header')!;
const elPilotSkillSpent = document.getElementById('pilot-skill-spent')!;
const elPilotSkillList = document.getElementById('pilot-skill-list')!;
const elPilotTraitActive = document.getElementById('pilot-trait-active')!;
const elPilotTraitGrid = document.getElementById('pilot-trait-grid')!;
const elPilotSummaryGrid = document.getElementById('pilot-summary-grid')!;

const elHangarStats = document.getElementById('hangar-stats-bar')!;
const elHangarSkillBanner = document.getElementById('hangar-skill-banner')!;
const elHangarSlots = document.getElementById('hangar-slot-list')!;
const elHangarParts = document.getElementById('hangar-parts-grid')!;
const elHangarSlotTitle = document.getElementById('hangar-slot-title')!;

const elShopFilters = document.getElementById('shop-filters')!;
const elSalvageBanner = document.getElementById('shop-salvage-banner')!;
const elShopGrid = document.getElementById('shop-parts-grid')!;
const elShopInventorySummary = document.getElementById('shop-inventory-summary');
const elHangarPreviewBadge = document.getElementById('hangar-preview-badge');
const elHangarVpSpecTag = document.getElementById('hangar-vp-spec-tag');

const elCodexCharGrid = document.getElementById('codex-char-grid')!;
const elCodexLogList = document.getElementById('codex-log-list')!;
const elCodexProgress = document.getElementById('codex-progress-label')!;

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hangarCanvas = document.getElementById('hangar-3d-canvas') as HTMLCanvasElement;
const hangarPreview = new HangarPreview(hangarCanvas);
let currentScreen: ScreenMode = 'title';

document.querySelectorAll<HTMLButtonElement>('.vp-btn[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => {
    game.audio.unlock();
    game.audio.playUiClick();
    const preset = btn.dataset.cam as HangarCameraPreset | undefined;
    if (!preset) return;
    document.querySelectorAll<HTMLButtonElement>('.vp-btn[data-cam]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    hangarPreview.setCameraPreset(preset);
  });
});

const btnHangarAutoRot = document.getElementById('btn-hangar-autorot');
btnHangarAutoRot?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  const next = !hangarPreview.isAutoRotate();
  hangarPreview.setAutoRotate(next);
  btnHangarAutoRot.textContent = next ? '回転: ON' : '回転: OFF';
  btnHangarAutoRot.classList.toggle('active', next);
});

const game = new MercenaryGame(canvas, (res: MissionResult) => {
  handleMissionEnd(res);
});
const cutscene = new CutscenePlayer(game.audio, game.voice);
const endingPlayer = new EndingPlayer(game.audio);

function showOverlay(screen: ScreenMode): void {
  const prevScreen = currentScreen;
  currentScreen = screen;
  if (screen !== 'cutscene' && cutscene.isActive()) {
    cutscene.cancel();
  }
  if (screen !== 'ending' && endingPlayer.isActive()) {
    endingPlayer.stop();
  }
  elTitle.classList.toggle('hidden', screen !== 'title');
  elPrep.classList.toggle('hidden', screen !== 'prep');
  elFrontline.classList.toggle('hidden', screen !== 'frontline');
  elSurvival.classList.toggle('hidden', screen !== 'survival');
  elArena.classList.toggle('hidden', screen !== 'arena');
  elEsports.classList.toggle('hidden', screen !== 'esports');
  elEsportsWorld.classList.toggle('hidden', screen !== 'esports_world');
  elTerraform.classList.toggle('hidden', screen !== 'terraform');
  elWarlord.classList.toggle('hidden', screen !== 'warlord');
  elCommander.classList.toggle('hidden', screen !== 'commander');
  elCommanderBattle.classList.toggle('hidden', screen !== 'commander_battle');
  elHud.classList.toggle('hidden', screen !== 'playing');
  elResult.classList.toggle('hidden', screen !== 'gameover');
  elEnding.classList.toggle('hidden', screen !== 'ending');
  hangarPreview.setVisible(screen === 'prep' && activeBaseTab === 'hangar');
  arenaUi?.setVisible(screen === 'arena');
  esportsUi?.setVisible(screen === 'esports');
  esportsWorldUi?.setVisible(screen === 'esports_world');
  terraformUi?.setVisible(screen === 'terraform');
  warlordUi?.setVisible(screen === 'warlord');
  commanderUi?.setScreenVisible(screen === 'commander');
  if (screen !== 'commander_battle' && commanderUi?.isBattleActive()) {
    commanderUi.stopBattle();
  }
  setDebugPanelScreen(screen);
  if (prevScreen !== screen) {
    debugLog('UI', `画面遷移: ${getScreenLabelJa(prevScreen)} → ${getScreenLabelJa(screen)}`);
  }
  game.setScreen(screen);
}

function openEndingSequence(opts: { fromMissionClear: boolean; initialPhase?: EndingPhase }): void {
  showOverlay('ending');
  game.setCutsceneCameraShot(2);
  endingPlayer.start({
    save,
    fromMissionClear: opts.fromMissionClear,
    initialPhase: opts.initialPhase,
    onShowResult: () => {
      showOverlay('gameover');
    },
    onReturnHangar: () => {
      renderPrepScreen();
      showOverlay('prep');
    },
    onReturnTitle: () => {
      updateTitleRecord();
      showOverlay('title');
    },
  });
}

function updateTitleRecord(): void {
  const chText =
    save.clearedChapters.length >= 6
      ? '全6章制圧済'
      : `第${save.unlockedChapter}章`;
  elTitleRecord.textContent = `戦記モード: ${save.credits.toLocaleString()} CR / パイロット LV.${save.pilot.level} / 進行 ${chText} / 制圧 ${save.extractions}回`;
  if (elTitleFrontlineRecord) {
    const wc = getWarCaptureCounts(frontlineSave);
    elTitleFrontlineRecord.textContent = `前線作戦モード: 第${frontlineSave.turn}週 / 確保 ${wc.ownedSubSectors}/${wc.totalSubSectors}エリア（制圧拠点 ${wc.securedBases}/${wc.totalBases}） / 保有中隊 ${frontlineSave.roster.length}両 / 予備サブ機 ${frontlineSave.backupWalkers}機`;
  }
  if (elTitleSurvivalRecord) {
    elTitleSurvivalRecord.textContent = `連続突破サバイバル: 最高到達 ${survivalRecord.bestStage}戦区突破 / 最多撃破 ${survivalRecord.bestKills}機 / 総挑戦 ${survivalRecord.totalRuns}回`;
  }
  if (elTitleArenaRecord) {
    elTitleArenaRecord.textContent = `100人ネームド対戦アリーナ: 撃破 ${arenaSave.defeatedIds.length} / 100名 / 戦績 ${arenaSave.wins}勝${arenaSave.losses}敗 / 賞金 ${arenaSave.credits.toLocaleString()} CR`;
  }
  if (elTitleEsportsRecord) {
    const stageStr = esportsSave.championCleared
      ? '🏆 日本一達成'
      : `${getEsportsChapter(esportsSave.unlockedChapter).roundShort}（${esportsSave.clearedChapters.length}/${ESPORTS_CHAPTERS.length}勝）`;
    elTitleEsportsRecord.textContent = `Eスポーツ編（日本一への道）: ${stageStr} / 戦績 ${esportsSave.wins}勝${esportsSave.losses}敗 / 賞金 ${esportsSave.credits.toLocaleString()} CR`;
  }
  if (elTitleEsportsWorldRecord) {
    const worldStageStr = esportsWorldSave.championCleared
      ? '🏆 世界一達成'
      : `${getEsportsWorldChapter(esportsWorldSave.unlockedChapter).roundShort}（${esportsWorldSave.clearedChapters.length}/${ESPORTS_WORLD_CHAPTERS.length}勝）`;
    elTitleEsportsWorldRecord.textContent = `Eスポーツ世界大会編（世界一への道）: ${worldStageStr} / 戦績 ${esportsWorldSave.wins}勝${esportsWorldSave.losses}敗 / 賞金 ${esportsWorldSave.credits.toLocaleString()} CR`;
  }
  if (elTitleTerraformRecord) {
    const tfPct = getTerraformOverallProgress(terraformSave);
    const tfPhase = getTerraformPhaseInfo(tfPct);
    elTitleTerraformRecord.textContent = `惑星環境開拓（レド・アース）: 総合開拓度 ${tfPct}%（${tfPhase.title}） / 設備 ${terraformSave.placedFacilities.length}基 / 鉄${terraformSave.iron}・氷${terraformSave.ice}・結晶${terraformSave.crystal}`;
  }
  if (elTitleWarlordRecord) {
    const owned = getPlayerCastles(warlordSave).length;
    elTitleWarlordRecord.textContent = `領国覇道モード: ${formatWarlordDate(warlordSave)} / 支配 ${owned}/${warlordSave.castles.length}城 / 資金 ${warlordSave.funds.toLocaleString()} / 戦績 ${warlordSave.battlesWon}勝${warlordSave.battlesLost}敗`;
  }
  if (elTitleCommanderRecord) {
    elTitleCommanderRecord.textContent = `指揮官モード: 戦績 ${commanderSave.wins}勝${commanderSave.losses}敗 / 総撃破 ${commanderSave.totalKills}機（10部隊・50機編成）`;
  }
}

function getSelectedCost(): number {
  let total = 0;
  for (const opt of PREP_OPTIONS) {
    if (selectedPrepIds.has(opt.id)) total += opt.cost;
  }
  return total;
}

function getOwnedCount(partId: string): number {
  return save.inventory[partId] ?? 0;
}

function getSellableCount(partId: string): number {
  const owned = getOwnedCount(partId);
  const used = countEquippedOccurrences(save.equipped, partId);
  return Math.max(0, owned - used);
}

function buyPart(part: PartDefinition): boolean {
  if (part.buyPrice <= 0 || save.credits < part.buyPrice) {
    game.audio.playAlarm(320);
    return false;
  }
  save.credits -= part.buyPrice;
  save.inventory[part.id] = getOwnedCount(part.id) + 1;
  // Unselect prep options if credits drop below selected prep cost
  while (getSelectedCost() > save.credits && selectedPrepIds.size > 0) {
    const first = selectedPrepIds.values().next().value;
    if (first) selectedPrepIds.delete(first);
  }
  debugLog('UI', `パーツ購入: ${part.name} (-${part.buyPrice}CR / 残高:${save.credits}CR)`);
  game.setCredits(save.credits);
  game.audio.playPurchase();
  persistSave(save);
  return true;
}

function sellPart(part: PartDefinition): boolean {
  if (getSellableCount(part.id) <= 0) {
    game.audio.playAlarm(320);
    return false;
  }
  save.inventory[part.id] = getOwnedCount(part.id) - 1;
  if (save.inventory[part.id] <= 0) {
    delete save.inventory[part.id];
  }
  save.credits += part.sellPrice;
  debugLog('UI', `パーツ売却: ${part.name} (+${part.sellPrice}CR / 残高:${save.credits}CR)`);
  game.setCredits(save.credits);
  game.audio.playPurchase();
  persistSave(save);
  return true;
}

function sellAllSalvage(): number {
  let total = 0;
  for (const p of getAllParts()) {
    if (p.category !== 'salvage') continue;
    const cnt = getOwnedCount(p.id);
    if (cnt > 0) {
      total += p.sellPrice * cnt;
      delete save.inventory[p.id];
    }
  }
  if (total > 0) {
    save.credits += total;
    debugLog('UI', `廃材一括売却: +${total}CR (残高:${save.credits}CR)`);
    game.setCredits(save.credits);
    game.audio.playPurchase();
    persistSave(save);
  }
  return total;
}

function equipPart(slot: PartSlot, partId: string): boolean {
  const owned = getOwnedCount(partId);
  if (owned <= 0) return false;

  // Handle dual-hand swap cleanly when owning only 1 copy
  if ((slot === 'weaponR' || slot === 'weaponL') && owned === 1) {
    const otherSlot: PartSlot = slot === 'weaponR' ? 'weaponL' : 'weaponR';
    if (save.equipped[otherSlot] === partId) {
      save.equipped[otherSlot] = save.equipped[slot];
    }
  }

  save.equipped[slot] = partId;
  const partName = getPartById(partId)?.name ?? partId;
  const slotLabel = PART_SLOTS.find((s) => s.slot === slot)?.label ?? slot;
  debugLog('UI', `パーツ換装 [${slotLabel}]: ${partName}`);
  game.setLoadout(save.equipped);
  hangarPreview.setLoadout(save.equipped);
  game.audio.playUiClick();
  persistSave(save);
  return true;
}

const BASE_TAB_LABELS: Record<BaseTab, string> = {
  briefing: '作戦ブリーフィング',
  hangar: '格納庫・換装',
  pilot: 'パイロット強化',
  shop: 'ジャンク屋・売買',
  codex: '戦記アーカイブ',
};

function switchBaseTab(tab: BaseTab): void {
  if (activeBaseTab !== tab) {
    debugLog('UI', `拠点タブ切替: ${BASE_TAB_LABELS[activeBaseTab]} → ${BASE_TAB_LABELS[tab]}`);
  }
  activeBaseTab = tab;
  document.querySelectorAll<HTMLButtonElement>('.base-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  elPanelBriefing.classList.toggle('hidden', tab !== 'briefing');
  elPanelHangar.classList.toggle('hidden', tab !== 'hangar');
  elPanelPilot.classList.toggle('hidden', tab !== 'pilot');
  elPanelShop.classList.toggle('hidden', tab !== 'shop');
  elPanelCodex.classList.toggle('hidden', tab !== 'codex');
  hangarPreview.setVisible(currentScreen === 'prep' && tab === 'hangar');
  renderPrepScreen();
}

function renderPrepScreen(): void {
  elPrepCredits.textContent = `${save.credits.toLocaleString()} CR`;
  if (elPrepPilotLv) {
    elPrepPilotLv.textContent =
      save.pilot.sp > 0
        ? `LV.${save.pilot.level} (SP ${save.pilot.sp})`
        : `LV.${save.pilot.level}`;
  }
  if (elTabPilotSpBadge) {
    elTabPilotSpBadge.textContent = `SP ${save.pilot.sp}`;
    elTabPilotSpBadge.classList.toggle('hidden', save.pilot.sp <= 0);
  }
  elPrepChapter.textContent =
    save.clearedChapters.length >= 6 ? '全6章制圧 ★' : `第${save.unlockedChapter}章 / 6`;
  elPrepMissions.textContent = `${save.missions}`;
  elPrepExtracts.textContent = `${save.extractions}`;

  // Ensure selectedMap is an unlocked or already-cleared chapter
  const selCh = getChapterByMapId(save.selectedMap);
  const selSelectable =
    save.clearedChapters.includes(selCh.mapId) || selCh.chapterNum <= save.unlockedChapter;
  if (!selSelectable) {
    save.selectedMap = getChapterByNumber(save.unlockedChapter).mapId;
    game.setMap(save.selectedMap);
  }

  const currentCost = getSelectedCost();
  elPrepInvestTotal.textContent = `投資合計: ${currentCost.toLocaleString()} CR`;
  const st = computeWalkerStats(save.equipped, save.pilot);
  const activeCh = getChapterByMapId(save.selectedMap);
  const activeIsCleared = save.clearedChapters.includes(activeCh.mapId);
  const traitDef = getPilotTraitDef(save.pilot.trait);

  const replayPrefix = activeIsCleared ? '【再挑戦】' : '';
  elPrepFooterNote.textContent =
    selectedPrepIds.size > 0
      ? `${replayPrefix}${activeCh.chapterTitle} ／ 事前工作:${selectedPrepIds.size}件 ／ 特性:${traitDef.name}`
      : `${replayPrefix}${activeCh.chapterTitle} ／ パイロット:LV.${save.pilot.level}(${traitDef.name}) ／ 駆動:${LOCOMOTION_LABELS[st.locomotion]}`;

  const btnDeploy = document.getElementById('btn-deploy');
  if (btnDeploy) {
    btnDeploy.textContent = activeIsCleared
      ? `第${activeCh.chapterNum}章へ再出撃`
      : `第${activeCh.chapterNum}章へ出撃`;
  }
  const btnDeployFast = document.getElementById('btn-deploy-fast');
  if (btnDeployFast) {
    btnDeployFast.classList.toggle('hidden', !activeIsCleared);
  }

  // Compact loadout readout on briefing tab
  elLoadoutStrip.innerHTML = `
    <span>右手:<strong>${st.weaponR.name}</strong></span>
    <span>左手:<strong>${st.weaponL.name}</strong></span>
    <span>肩部:<strong>${st.shoulder.name}</strong></span>
    <span>背面:<strong>${st.pack.name}</strong></span>
    <span>特性:<strong>${traitDef.name} (LV.${save.pilot.level})</strong></span>
    <span>特殊スキル[X]:<strong style="color:${st.activeSkill.accentColor};">${st.activeSkill.icon} ${st.activeSkill.name} (CT ${st.effectiveSkillCooldown}秒)</strong></span>
  `;

  if (activeBaseTab === 'briefing') {
    renderStoryBriefing();
    renderMapOptions();
    renderWingmanOptions();
    renderBriefingOptions(currentCost);
  } else if (activeBaseTab === 'hangar') {
    renderHangar();
  } else if (activeBaseTab === 'pilot') {
    renderPilotPanel();
  } else if (activeBaseTab === 'shop') {
    renderShop();
  } else {
    renderCodex();
  }
}

function renderStoryBriefing(): void {
  const ch = getChapterByMapId(save.selectedMap);
  const lines = ch.preBriefing;
  if (briefingLineIndex >= lines.length) briefingLineIndex = 0;
  const line = lines[briefingLineIndex];
  const meta = getSpeakerMeta(line.speaker);

  elStoryBriefBox.innerHTML = `
    <div class="story-brief-top">
      <div class="story-brief-title">
        <span>${ch.chapterTitle}</span>
        <span class="mission-type-stamp">${ch.clearCondition.missionTypeLabel}</span>
        <span class="story-brief-subcode">${ch.subtitle}</span>
      </div>
      <div class="story-brief-date">${ch.dateCode}</div>
    </div>
    <div class="story-brief-obj"><strong>作戦目標:</strong> ${ch.missionObjective}</div>
    <div class="story-brief-clear"><strong>クリア条件:</strong> ${ch.clearCondition.summary}</div>
    <div class="story-dialogue-row">
      ${renderPortraitHtml(line.speaker, 'md')}
      <div class="story-dialogue-body">
        <div class="story-dialogue-speaker" style="color:${meta.accentColor};">
          <span>${meta.name}</span>
          <span style="font-family:var(--font-mono);font-size:10px;opacity:0.75;">[${meta.callsign}]</span>
        </div>
        <div class="story-dialogue-text">${line.text}</div>
        <div class="story-dialogue-nav">
          <span>作戦前通信 (${briefingLineIndex + 1} / ${lines.length})</span>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" id="btn-brief-cinema" class="btn-part">ブリーフィング再生</button>
            <button type="button" id="btn-brief-prev" class="btn-part" ${briefingLineIndex <= 0 ? 'disabled' : ''}>前へ</button>
            <button type="button" id="btn-brief-next" class="btn-part equip">${briefingLineIndex < lines.length - 1 ? '次へ' : '最初から'}</button>
          </div>
        </div>
      </div>
    </div>
  `;

  elStoryBriefBox.querySelector('#btn-brief-cinema')?.addEventListener('click', () => {
    game.audio.unlock();
    game.audio.playUiClick();
    game.prepareBriefingStage(ch.mapId);
    showOverlay('cutscene');
    cutscene.start({
      chapter: ch,
      mode: 'briefing',
      lines: ch.preBriefing,
      finishLabel: 'ブリーフィング終了',
      onCameraShot: (shot) => game.setCutsceneCameraShot(shot),
      onComplete: () => {
        showOverlay('prep');
      },
    });
  });
  elStoryBriefBox.querySelector('#btn-brief-prev')?.addEventListener('click', () => {
    game.audio.unlock();
    game.audio.playUiClick();
    briefingLineIndex = Math.max(0, briefingLineIndex - 1);
    renderStoryBriefing();
    const cur = ch.preBriefing[briefingLineIndex];
    if (cur) game.voice.speak(cur.speaker, cur.text, { voiceId: cur.voiceId, priority: 'radio' });
  });
  elStoryBriefBox.querySelector('#btn-brief-next')?.addEventListener('click', () => {
    game.audio.unlock();
    game.audio.playUiClick();
    briefingLineIndex = (briefingLineIndex + 1) % lines.length;
    renderStoryBriefing();
    const cur = ch.preBriefing[briefingLineIndex];
    if (cur) game.voice.speak(cur.speaker, cur.text, { voiceId: cur.voiceId, priority: 'radio' });
  });
}

function renderMapOptions(): void {
  const curSc = getMapScenario(save.selectedMap);
  const curCh = getChapterByMapId(save.selectedMap);
  const curCleared = save.clearedChapters.includes(curCh.mapId);
  elPrepMapSelected.textContent = `${curCh.chapterTitle} [${curCh.clearCondition.missionTypeLabel}]${curCleared ? ' ★再挑戦可' : ''}`;
  elPrepMapGrid.innerHTML = '';
  for (const ch of CAMPAIGN_CHAPTERS) {
    const sc = getMapScenario(ch.mapId);
    const isSel = save.selectedMap === ch.mapId;
    const isCleared = save.clearedChapters.includes(ch.mapId);
    const isSelectable = isCleared || ch.chapterNum <= save.unlockedChapter;
    const isLocked = !isSelectable;

    const statusBadge = isLocked
      ? `<span class="chapter-status-pill locked">LOCKED</span>`
      : isCleared
      ? `<span class="chapter-status-pill${isSel ? ' active' : ''}">${isSel ? '選択中・再出撃' : '制圧済・再挑戦可'}</span>`
      : `<span class="chapter-status-pill active">${isSel ? '選択中' : '進行中'}</span>`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `prep-card${isSel ? ' selected' : ''}${isLocked ? ' chapter-locked' : ''}${isCleared ? ' chapter-cleared' : ''}`;
    btn.innerHTML = `
      <div class="prep-card-top">
        <span class="prep-card-name">${ch.chapterTitle}</span>
        ${statusBadge}
      </div>
      <div class="prep-card-rate">[${ch.clearCondition.missionTypeLabel}] ${sc.name} (${sc.difficulty})</div>
      <div class="prep-card-desc">${ch.missionObjective}</div>
      <div class="prep-card-risk" style="color:${isLocked ? '#8e847e' : isCleared ? 'var(--crt-green)' : 'var(--crt-amber-hi)'};">${
        isLocked
          ? `第${ch.chapterNum - 1}章制圧で開放`
          : isCleared
          ? `${ch.threatIntel} ／ クリックで再挑戦可能`
          : ch.threatIntel
      }</div>
    `;
    btn.addEventListener('click', () => {
      game.audio.unlock();
      if (isLocked) {
        game.audio.playAlarm(320);
        return;
      }
      game.audio.playUiClick();
      save.selectedMap = ch.mapId;
      briefingLineIndex = 0;
      debugLog('UI', `作戦チャプター選択: ${ch.chapterTitle} (${ch.mapId})`);
      game.setMap(ch.mapId);
      persistSave(save);
      renderPrepScreen();
    });
    elPrepMapGrid.appendChild(btn);
  }

  elPrepRouteBrief.innerHTML = curSc.routeSummaries
    .map((line) => {
      const [head, body] = line.split(': ');
      return `<div><span class="route-pill">${head}</span><br>${body ?? ''}</div>`;
    })
    .join('');
}

function renderCodex(): void {
  elCodexProgress.textContent = `制圧済: ${save.clearedChapters.length} / ${CAMPAIGN_CHAPTERS.length} 章`;
  elCodexCharGrid.innerHTML = CHARACTER_PROFILES.map((c) => {
    const meta = getSpeakerMeta(c.id);
    return `
      <div class="codex-char-card">
        ${renderPortraitHtml(c.id, 'lg')}
        <div class="codex-char-info">
          <div class="codex-char-name">
            <span>${c.name}</span>
            <span style="font-family:var(--font-mono);font-size:10.5px;color:${meta.accentColor};">[${c.callsign}]</span>
          </div>
          <div class="codex-char-meta">${c.role} ／ ${c.age}<br>所属: ${c.faction} ／ 搭乗機: ${c.machine}</div>
          <div class="codex-char-bio">${c.bio}</div>
          <div class="codex-char-quote">${c.quote}</div>
        </div>
      </div>
    `;
  }).join('');

  const allCleared = save.clearedChapters.includes('scrapyard');
  const endingReplayBanner = allCleared
    ? `
      <div class="codex-log-item" style="border-left:3px solid var(--crt-amber);background:#231e14;margin-bottom:8px;">
        <div class="codex-log-head">
          <span style="color:var(--crt-amber-hi);">戦記完結 — エピローグ＆スタッフロール</span>
          <button type="button" id="btn-codex-ending" class="btn-part equip">エンディング再生</button>
        </div>
        <div class="codex-log-body">
          全6章・辺境戦記「灰燼の契約」を完遂しました。キャラクターたちの戦後記録とスタッフロールをいつでも再鑑賞できます。
        </div>
      </div>
    `
    : '';

  elCodexLogList.innerHTML =
    endingReplayBanner +
    CAMPAIGN_CHAPTERS.map((ch) => {
      const isCleared = save.clearedChapters.includes(ch.mapId);
      const isUnlocked = isCleared || ch.chapterNum <= save.unlockedChapter;
      const unlockedNames = ch.unlockedPartIds
        .map((pid) => getPartById(pid)?.name)
        .filter(Boolean)
        .join(' / ');
      return `
        <div class="codex-log-item${!isUnlocked ? ' locked' : ''}">
          <div class="codex-log-head">
            <span>${ch.chapterTitle} — ${ch.dateCode}</span>
            <div style="display:flex;align-items:center;gap:6px;">
              ${
                isCleared
                  ? `<button type="button" class="btn-part equip codex-replay-btn" data-replay-map="${ch.mapId}">この作戦に再挑戦</button>`
                  : ''
              }
              <span class="chapter-status-pill${!isUnlocked ? ' locked' : isCleared ? '' : ' active'}">${
                isCleared ? '制圧済' : isUnlocked ? '作戦進行中' : '未開放'
              }</span>
            </div>
          </div>
          <div class="codex-log-body">
            ${
              isCleared
                ? `${ch.chronicleSummary}${unlockedNames ? `<div style="margin-top:4px;font-family:var(--font-mono);font-size:10.5px;color:var(--crt-cyan);">解禁パーツ: ${unlockedNames}</div>` : ''}`
                : isUnlocked
                ? `【作戦目標】${ch.missionObjective}（${ch.threatIntel}）`
                : '［機密データ未取得 — 前章を制圧すると記録が開放されます］'
            }
          </div>
        </div>
      `;
    }).join('');

  elCodexLogList.querySelectorAll<HTMLButtonElement>('.codex-replay-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mapId = btn.dataset.replayMap as MapId | undefined;
      if (!mapId) return;
      game.audio.unlock();
      game.audio.playUiClick();
      save.selectedMap = mapId;
      briefingLineIndex = 0;
      game.setMap(mapId);
      persistSave(save);
      switchBaseTab('briefing');
    });
  });

  elCodexLogList.querySelector('#btn-codex-ending')?.addEventListener('click', () => {
    game.audio.unlock();
    game.audio.playUiClick();
    openEndingSequence({ fromMissionClear: false });
  });
}

function renderWingmanOptions(): void {
  const cur = getWingmanPreset(save.wingmanPreset);
  const curWmPilot = buildWingmanPilotProfile(save.pilot, cur.id);
  const curWmTrait = getPilotTraitDef(curWmPilot.trait);
  elPrepWingmanSelected.textContent = `${cur.name} (${cur.roleLabel} / Lv.${curWmPilot.level}・${curWmTrait.name})`;
  elPrepWingmanGrid.innerHTML = '';
  for (const preset of WINGMAN_PRESETS) {
    const isSel = save.wingmanPreset === preset.id;
    const wmPilot = buildWingmanPilotProfile(save.pilot, preset.id);
    const wmTrait = getPilotTraitDef(wmPilot.trait);
    const pst = computeWalkerStats(preset.loadout, wmPilot);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `prep-card${isSel ? ' selected' : ''}`;
    btn.innerHTML = `
      <div class="prep-card-top">
        <span class="prep-card-name">${preset.name.replace('2号機 ', '')}</span>
        <span class="prep-card-cost">${LOCOMOTION_LABELS[pst.locomotion]}</span>
      </div>
      <div class="prep-card-rate">${preset.roleLabel}・Lv.${wmPilot.level}【${wmTrait.name}】${isSel ? ' [配備中]' : ''}</div>
      <div class="prep-card-desc">${preset.description}</div>
    `;
    btn.addEventListener('click', () => {
      game.audio.unlock();
      game.audio.playUiClick();
      save.wingmanPreset = preset.id;
      debugLog('UI', `僚機プリセット変更: ${preset.name} (${preset.roleLabel})`);
      game.setWingmanPreset(preset.id);
      persistSave(save);
      renderPrepScreen();
    });
    elPrepWingmanGrid.appendChild(btn);
  }
}

function renderBriefingOptions(currentCost: number): void {
  const elRiskSummary = document.getElementById('prep-risk-summary');
  if (elRiskSummary) {
    const selected = PREP_OPTIONS.filter((o) => selectedPrepIds.has(o.id));
    if (selected.length === 0) {
      elRiskSummary.className = 'prep-risk-summary';
      elRiskSummary.innerHTML = `
        <div class="prep-summary-col">
          <span class="prep-summary-lbl">戦場リスク予測 // THREAT FORECAST</span>
          <span class="prep-summary-val">標準配備（事前工作なし・露見リスク0%）</span>
        </div>
        <div class="prep-summary-col">
          <span class="prep-summary-lbl">物資・報酬予測 // SUPPLY &amp; LOOT</span>
          <span class="prep-summary-val">通常クレート・標準ドロップ率</span>
        </div>
      `;
    } else {
      const hasHighRisk = selected.some((o) => o.riskLevel === 'high');
      const hasMidRisk = selected.some((o) => o.riskLevel === 'mid');
      const avgSuccess = Math.round(
        (selected.reduce((acc, o) => acc + o.successRate, 0) / selected.length) * 100
      );
      const anySupply = selected.some((o) => o.id === 'blackmarket' || o.id === 'depot_raid' || o.id === 'false_flag');
      const threatText = hasHighRisk
        ? `極高リスク（平均成功率${avgSuccess}%）— 露見時は精鋭迎撃小隊＆エース強化の恐れ`
        : hasMidRisk
        ? `中〜高リスク（平均成功率${avgSuccess}%）— 露見時は重装甲増援・追撃警戒強化`
        : `低リスク（平均成功率${avgSuccess}%）— 露見時は小規模伏兵・軽度警戒上昇`;
      const threatCls = hasHighRisk ? 'danger' : hasMidRisk ? 'warn' : 'good';
      const supplyText = selected.some((o) => o.id === 'depot_raid')
        ? '物資大幅拡充（クレート+35%・武器庫追加・敵ドロップ増）'
        : selected.some((o) => o.id === 'false_flag')
        ? '高額報奨狙い（撃破報奨+40%・エース弱体化）'
        : anySupply
        ? '前線補給拡充（補給ポッド＆追加武器庫配備）'
        : '戦闘有利化（敵哨戒削減・装甲弱体・索敵/妨害強化）';
      elRiskSummary.className = `prep-risk-summary${hasHighRisk ? ' high-alert' : ''}`;
      elRiskSummary.innerHTML = `
        <div class="prep-summary-col">
          <span class="prep-summary-lbl">選択工作 ${selected.length}件 // 露見・迎撃リスク</span>
          <span class="prep-summary-val ${threatCls}">${threatText}</span>
        </div>
        <div class="prep-summary-col">
          <span class="prep-summary-lbl">成功時リターン予測 // TACTICAL GAIN</span>
          <span class="prep-summary-val good">${supplyText}</span>
        </div>
      `;
    }
  }

  elPrepGrid.innerHTML = '';
  for (const opt of PREP_OPTIONS) {
    const isSel = selectedPrepIds.has(opt.id);
    const canAfford = isSel || currentCost + opt.cost <= save.credits;
    const ratePct = Math.round(opt.successRate * 100);
    const catLabel = opt.category === 'intel' ? 'INTEL // 情報収集' : 'SABOTAGE // 破壊工作';
    const riskLabel =
      opt.riskLevel === 'high' ? '高リスク' : opt.riskLevel === 'mid' ? '中リスク' : '低リスク';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `prep-card${isSel ? ' selected' : ''}${!canAfford ? ' disabled' : ''}`;
    btn.innerHTML = `
      <div class="prep-card-badges">
        <span class="prep-cat-badge${opt.category === 'sabotage' ? ' sabotage' : ''}">${catLabel}</span>
        <span class="prep-risk-badge${opt.riskLevel !== 'low' ? ` ${opt.riskLevel}` : ''}">${riskLabel}</span>
      </div>
      <div class="prep-card-top">
        <span class="prep-card-name">${opt.name}</span>
        <span class="prep-card-cost">${opt.cost} CR</span>
      </div>
      <div class="prep-card-rate">成功率: ${ratePct}% ${isSel ? '【選択中】' : ''}</div>
      <div class="prep-rate-bar"><div class="prep-rate-fill${opt.riskLevel !== 'low' ? ` ${opt.riskLevel}` : ''}" style="width:${ratePct}%;"></div></div>
      <div class="prep-card-desc">▲ ${opt.benefitText}</div>
      <div class="prep-card-risk">▼ ${opt.riskText}</div>
    `;
    btn.addEventListener('click', () => {
      game.audio.unlock();
      if (!canAfford) {
        game.audio.playAlarm(320);
        return;
      }
      game.audio.playUiClick();
      if (isSel) {
        selectedPrepIds.delete(opt.id);
        debugLog('UI', `事前工作解除: ${opt.name}`);
      } else {
        selectedPrepIds.add(opt.id);
        debugLog('UI', `事前工作選択: ${opt.name} (${opt.cost}CR / 成功率${ratePct}%)`);
      }
      renderPrepScreen();
    });
    elPrepGrid.appendChild(btn);
  }
}

function renderBlastBadge(part: PartDefinition): string {
  const r = getPartBlastRadius(part);
  if (r <= 0) return '';
  return `<div class="part-card-blast">爆風範囲: <strong>${r.toFixed(1)}m</strong> (直撃100%→外縁減衰)</div>`;
}

function renderSkillHintBadge(part: PartDefinition): string {
  const hint = getPartSkillHint(part);
  if (!hint) return '';
  return `<div class="part-card-skill" style="color:${hint.accentColor};">連動スキル[X]: <strong>${hint.name}</strong> (CT ${hint.cooldown}秒)</div>`;
}

const SLOT_CODES: Record<PartSlot, string> = {
  weaponR: '01 WPN-R',
  weaponL: '02 WPN-L',
  shoulder: '03 SHD-01',
  pack: '04 PACK',
  head: '05 HEAD',
  torso: '06 CORE',
  arms: '07 ARMS',
  legs: '08 LEGS',
};

function renderPartMiniBars(part: PartDefinition): string {
  const bars: Array<{ label: string; valueText: string; pct: number; cls?: string }> = [];
  if (part.weaponSpec) {
    const w = part.weaponSpec;
    const dmgPct = Math.min(100, Math.round((w.damage / 110) * 100));
    const rofPct = Math.min(100, Math.round(((1 / Math.max(0.08, w.fireInterval)) / 10) * 100));
    bars.push({ label: '威力', valueText: `${w.damage}${w.pellets > 1 ? `×${w.pellets}` : ''}`, pct: dmgPct, cls: 'amber' });
    bars.push({
      label: w.isMelee ? 'リーチ' : '連射',
      valueText: w.isMelee ? `${(w.meleeRange ?? 10).toFixed(0)}m` : `${(1 / Math.max(0.08, w.fireInterval)).toFixed(1)}/s`,
      pct: w.isMelee ? Math.min(100, Math.round(((w.meleeRange ?? 10) / 16) * 100)) : rofPct,
      cls: 'cyan',
    });
  } else if (part.shoulderSpec) {
    const s = part.shoulderSpec;
    bars.push({
      label: '威力',
      valueText: `${s.damage}${s.salvoCount > 1 ? `×${s.salvoCount}` : ''}`,
      pct: Math.min(100, Math.round(((s.damage * Math.min(3, s.salvoCount)) / 180) * 100)),
      cls: 'amber',
    });
    bars.push({ label: '携行弾数', valueText: `×${s.maxCharges}`, pct: Math.min(100, Math.round((s.maxCharges / 24) * 100)), cls: 'cyan' });
  } else if (part.backpackSpec) {
    const b = part.backpackSpec;
    const wt = part.modifiers?.weight ?? 4;
    bars.push({ label: '使用回数', valueText: `×${b.maxCharges}`, pct: Math.min(100, Math.round((b.maxCharges / 6) * 100)), cls: 'cyan' });
    bars.push({ label: '重量', valueText: `${wt}t`, pct: Math.min(100, Math.round((wt / 14) * 100)) });
  } else if (part.modifiers?.defense) {
    const d = part.modifiers.defense;
    const wt = part.modifiers.weight ?? 10;
    const avgDef = Math.round((d.ballistic + d.explosive + d.laser + d.piercing + d.blunt) / 5);
    bars.push({ label: '平均防御', valueText: `${avgDef}`, pct: Math.min(100, Math.round((avgDef / 160) * 100)) });
    bars.push({ label: '重量', valueText: `${wt}t`, pct: Math.min(100, Math.round((wt / 22) * 100)), cls: 'amber' });
  } else if (part.category === 'salvage') {
    bars.push({ label: '換金価値', valueText: `${part.sellPrice} CR`, pct: Math.min(100, Math.round((part.sellPrice / 800) * 100)), cls: 'amber' });
  }
  if (bars.length === 0) return '';
  return `<div class="part-mini-bars">${bars
    .map(
      (b) =>
        `<div class="part-mini-bar-row">` +
          `<div class="part-mini-bar-lbl"><span>${b.label}</span><strong>${b.valueText}</strong></div>` +
          `<div class="part-mini-bar-track"><div class="part-mini-bar-fill${b.cls ? ` ${b.cls}` : ''}" style="width:${Math.max(8, b.pct)}%"></div></div>` +
        `</div>`
    )
    .join('')}</div>`;
}

function formatDeltaBadge(diff: number, unit = '', lowerIsBetter = false): string {
  if (Math.abs(diff) < 0.05) return '';
  const isGood = lowerIsBetter ? diff < 0 : diff > 0;
  const sign = diff > 0 ? '+' : '';
  const txt = Number.isInteger(diff) ? `${sign}${diff}${unit}` : `${sign}${diff.toFixed(1)}${unit}`;
  return `<span class="${isGood ? 'stat-delta-up' : 'stat-delta-down'}">${txt}</span>`;
}

function renderHangarStatsBar(equipped: EquippedLoadout, preview: EquippedLoadout | null = null): void {
  const base = computeWalkerStats(equipped, save.pilot);
  const st = preview ? computeWalkerStats(preview, save.pilot) : base;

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
  const baseRadar = 68 + base.radarBonus;
  const stRadar = 68 + st.radarBonus;

  elHangarStats.innerHTML = `
    <div class="hangar-stat-item">
      <span>駆動・総重量<em>${LOCOMOTION_LABELS[st.locomotion]}</em></span>
      <strong>${st.weight}t ${preview ? formatDeltaBadge(st.weight - base.weight, 't', true) : ''}</strong>
      <div class="hangar-stat-meter"><div class="hangar-stat-meter-fill amber" style="width:${Math.min(100, Math.round((st.weight / 160) * 100))}%"></div></div>
    </div>
    <div class="hangar-stat-item">
      <span>機動・ダッシュ<em>推力 ${Math.round(st.flightThrust)} / 排熱${Math.round(st.coolingMult * 100)}%</em></span>
      <strong>${stSpeedPct}% ${preview ? formatDeltaBadge(stSpeedPct - baseSpeedPct, '%') : ''}</strong>
      <div class="hangar-stat-meter"><div class="hangar-stat-meter-fill cyan" style="width:${Math.min(100, Math.round((stSpeedPct / 150) * 100))}%"></div></div>
    </div>
    <div class="hangar-stat-item">
      <span>平均装甲防御<em>実${st.totalDef.ballistic}/爆${st.totalDef.explosive}/光${st.totalDef.laser}</em></span>
      <strong>${stDefAvg} ${preview ? formatDeltaBadge(stDefAvg - baseDefAvg) : ''}</strong>
      <div class="hangar-stat-meter"><div class="hangar-stat-meter-fill" style="width:${Math.min(100, Math.round((stDefAvg / 180) * 100))}%"></div></div>
    </div>
    <div class="hangar-stat-item">
      <span>射撃 / 近接火力<em>近接 ${stMeleePct}% ・ 装填 ${Math.round((1 / st.reloadMult) * 100)}%</em></span>
      <strong>${stRangedPct}% ${preview ? formatDeltaBadge(stRangedPct - baseRangedPct, '%') : ''}</strong>
      <div class="hangar-stat-meter"><div class="hangar-stat-meter-fill amber" style="width:${Math.min(100, Math.round((stRangedPct / 165) * 100))}%"></div></div>
    </div>
    <div class="hangar-stat-item">
      <span>レーダー索敵<em>パイロット補正適用済</em></span>
      <strong>${stRadar}m ${preview ? formatDeltaBadge(stRadar - baseRadar, 'm') : ''}</strong>
      <div class="hangar-stat-meter"><div class="hangar-stat-meter-fill" style="width:${Math.min(100, Math.round((stRadar / 180) * 100))}%"></div></div>
    </div>
  `;

  if (elHangarVpSpecTag) {
    elHangarVpSpecTag.textContent = `${LOCOMOTION_LABELS[st.locomotion]} / ${st.weight}t`;
  }
  if (elHangarPreviewBadge) {
    elHangarPreviewBadge.textContent = preview ? '換装プレビュー' : '装備反映中';
    elHangarPreviewBadge.classList.toggle('previewing', Boolean(preview));
  }
}

function renderHangar(): void {
  const st = computeWalkerStats(save.equipped, save.pilot);
  const traitDef = getPilotTraitDef(save.pilot.trait);
  renderHangarStatsBar(save.equipped, null);
  hangarPreview.setPreviewLoadout(null);
  hangarPreview.setLoadout(save.equipped);

  const sk = st.activeSkill;
  elHangarSkillBanner.style.setProperty('--skill-accent', sk.accentColor);
  elHangarSkillBanner.innerHTML = `
    <div class="hangar-skill-main">
      <span class="skill-keycap">X</span>
      <span class="skill-icon">${sk.icon}</span>
      <div style="min-width:0;">
        <div class="hangar-skill-title">連動特殊スキル: ${sk.name} <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-muted);">[${sk.code}]</span></div>
        <div class="hangar-skill-desc">${sk.description}</div>
      </div>
    </div>
    <div class="hangar-skill-meta">
      <div>CT <strong style="color:${sk.accentColor};">${st.effectiveSkillCooldown.toFixed(1)}秒</strong>${sk.duration > 0 ? ` ／ 効果 ${sk.duration.toFixed(0)}秒` : ''}</div>
      <div>連動: ${st.activeSkillSource} ／ 特性: ${traitDef.name}</div>
    </div>
  `;

  elHangarSlots.innerHTML = '';
  for (const sd of PART_SLOTS) {
    const equippedPart = getPartById(save.equipped[sd.slot]);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `slot-btn${activeHangarSlot === sd.slot ? ' active' : ''}`;
    btn.innerHTML = `
      <div class="slot-btn-head">
        <span class="slot-btn-label">${sd.label}</span>
        <span class="slot-btn-code">${SLOT_CODES[sd.slot]}</span>
      </div>
      <div class="slot-btn-val">${equippedPart?.name ?? '未装備'}</div>
    `;
    btn.addEventListener('click', () => {
      game.audio.unlock();
      game.audio.playUiClick();
      activeHangarSlot = sd.slot;
      if (sd.slot === 'legs') hangarPreview.setCameraPreset('legs');
      else if (sd.slot === 'pack') hangarPreview.setCameraPreset('back');
      else if (sd.slot === 'weaponR' || sd.slot === 'weaponL' || sd.slot === 'shoulder' || sd.slot === 'arms') {
        hangarPreview.setCameraPreset('weapons');
      } else {
        hangarPreview.setCameraPreset('full');
      }
      renderHangar();
    });
    elHangarSlots.appendChild(btn);
  }

  const slotMeta = PART_SLOTS.find((s) => s.slot === activeHangarSlot)!;
  elHangarSlotTitle.textContent = `${slotMeta.label} — 保有パーツ一覧`;

  elHangarParts.innerHTML = '';
  const candidates = getPartsForSlot(activeHangarSlot).filter((p) => getOwnedCount(p.id) > 0);
  for (const part of candidates) {
    const isEq = save.equipped[activeHangarSlot] === part.id;
    const owned = getOwnedCount(part.id);
    const sellable = getSellableCount(part.id);

    const card = document.createElement('div');
    card.className = `part-card${isEq ? ' equipped' : ''}`;
    card.innerHTML = `
      <div class="part-card-top-row">
        ${renderPartIconHtml(part)}
        <div class="part-card-head-text">
          <span class="part-card-name">${part.name}</span>
          <div class="part-card-meta-row">
            <span class="part-card-tag">${isEq ? 'EQUIPPED' : `保有 ${owned}`}</span>
          </div>
        </div>
      </div>
      ${renderPartMiniBars(part)}
      <div class="part-card-stats">${part.statsSummary}</div>
      ${renderBlastBadge(part)}
      ${renderSkillHintBadge(part)}
      <div class="part-card-desc">${part.description}</div>
      <div class="part-card-actions">
        <button type="button" class="btn-part equip" data-act="equip" ${isEq ? 'disabled' : ''}>
          ${isEq ? '装備中' : '装備する'}
        </button>
        <button type="button" class="btn-part sell" data-act="sell" ${sellable <= 0 ? 'disabled' : ''}>
          ${sellable > 0 ? `売却 (+${part.sellPrice} CR)` : '装備中'}
        </button>
      </div>
    `;

    // Live 3D preview & stat delta comparison on hover!
    if (!isEq) {
      card.addEventListener('mouseenter', () => {
        const previewLoadout: EquippedLoadout = { ...save.equipped, [activeHangarSlot]: part.id };
        hangarPreview.setPreviewLoadout(previewLoadout);
        renderHangarStatsBar(save.equipped, previewLoadout);
      });
      card.addEventListener('mouseleave', () => {
        hangarPreview.setPreviewLoadout(null);
        renderHangarStatsBar(save.equipped, null);
      });
    }

    card.querySelector('[data-act="equip"]')?.addEventListener('click', () => {
      game.audio.unlock();
      equipPart(activeHangarSlot, part.id);
      renderPrepScreen();
    });
    card.querySelector('[data-act="sell"]')?.addEventListener('click', () => {
      game.audio.unlock();
      sellPart(part);
      renderPrepScreen();
    });
    elHangarParts.appendChild(card);
  }
}

function renderPilotPanel(): void {
  const p = save.pilot;
  const rank = getPilotRankTitle(p.level);
  const isMaxLv = p.level >= PILOT_MAX_LEVEL;
  const nextXp = getXpForNextLevel(p.level);
  const xpPct = isMaxLv ? 100 : Math.min(100, Math.round((p.xp / Math.max(1, nextXp)) * 100));
  const spentSp = getSpentSkillPoints(p.skills);
  const traitDef = getPilotTraitDef(p.trait);
  const bonuses = computePilotBonuses(p);

  elPilotDossierHeader.innerHTML = `
    <div class="pilot-dossier-id">
      ${renderPortraitHtml('ren', 'lg')}
      <div class="pilot-id-meta">
        <div class="pilot-name-row">
          <span class="pilot-name">レン・カガミ</span>
          <span class="pilot-rank-pill">${rank.title} [${rank.code}]</span>
          <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-dim);">CALLSIGN: HOUND-01</span>
        </div>
        <div class="pilot-xp-wrap">
          <span class="pilot-lv-stamp">LV.${String(p.level).padStart(2, '0')}</span>
          <div class="pilot-xp-bar-box">
            <div class="pilot-xp-labels">
              <span>${isMaxLv ? 'MAX LEVEL' : `NEXT LEVEL: ${nextXp - p.xp} XP`}</span>
              <span>${isMaxLv ? `${p.totalXp.toLocaleString()} TOTAL XP` : `${p.xp} / ${nextXp} XP`}</span>
            </div>
            <div class="pilot-xp-track">
              <div class="pilot-xp-fill" style="width:${xpPct}%"></div>
            </div>
          </div>
        </div>
        <div class="pilot-record-line">
          通算撃破: ${p.totalKills}機（精鋭 ${p.eliteKills} ／ エース ${p.aceKills}） ／ 累計経験値: ${p.totalXp.toLocaleString()} XP
        </div>
      </div>
    </div>
    <div class="pilot-sp-box">
      <div class="pilot-sp-readout">
        <span>AVAILABLE SP</span>
        <strong class="${p.sp <= 0 ? 'zero' : ''}">${p.sp} SP</strong>
      </div>
      <button type="button" id="btn-pilot-reset-sp" class="btn-part sell" ${spentSp <= 0 ? 'disabled' : ''}>
        SP配分リセット
      </button>
    </div>
  `;

  elPilotDossierHeader.querySelector('#btn-pilot-reset-sp')?.addEventListener('click', () => {
    game.audio.unlock();
    if (resetPilotSkills(save.pilot)) {
      debugLog('UI', `パイロットSP配分リセット (残りSP:${save.pilot.sp})`);
      game.audio.playUiClick();
      game.setPilotProfile(save.pilot);
      persistSave(save);
      renderPrepScreen();
    }
  });

  elPilotSkillSpent.textContent = `配分済: ${spentSp} SP ／ 残り: ${p.sp} SP`;
  elPilotSkillList.innerHTML = '';

  for (const sk of PILOT_SKILLS) {
    const lv = p.skills[sk.id] ?? 0;
    const canInc = p.sp > 0 && lv < sk.maxLevel;
    const canDec = lv > 0;
    const pipsHtml = Array.from({ length: sk.maxLevel }, (_, i) =>
      `<span class="pilot-pip${i < lv ? ' filled' : ''}"></span>`
    ).join('');

    const card = document.createElement('div');
    card.className = 'pilot-skill-card';
    card.style.setProperty('--skill-accent', sk.accentColor);
    card.innerHTML = `
      <div class="pilot-skill-top">
        <div class="pilot-skill-title-wrap">
          <span class="pilot-skill-code">${sk.code}</span>
          <span class="pilot-skill-name">${sk.name}</span>
        </div>
        <div class="pilot-skill-controls">
          <div class="pilot-pips">${pipsHtml}</div>
          <span class="pilot-skill-lv">Lv.${lv}/${sk.maxLevel}</span>
          <button type="button" class="btn-sp-step minus" data-act="dec" ${!canDec ? 'disabled' : ''} title="SPを1戻す">-</button>
          <button type="button" class="btn-sp-step plus" data-act="inc" ${!canInc ? 'disabled' : ''} title="SPを1投資">+</button>
        </div>
      </div>
      <div class="pilot-skill-desc">${sk.shortDesc}</div>
      <div class="pilot-skill-bonus">${sk.formatBonus(lv)}</div>
    `;

    card.querySelector('[data-act="inc"]')?.addEventListener('click', () => {
      game.audio.unlock();
      if (investPilotSkill(save.pilot, sk.id)) {
        debugLog('UI', `パイロットスキル強化: ${sk.name} → Lv.${save.pilot.skills[sk.id] ?? 0} (残SP:${save.pilot.sp})`);
        game.audio.playPurchase();
        game.setPilotProfile(save.pilot);
        persistSave(save);
        renderPrepScreen();
      } else {
        game.audio.playAlarm(320);
      }
    });
    card.querySelector('[data-act="dec"]')?.addEventListener('click', () => {
      game.audio.unlock();
      if (refundPilotSkill(save.pilot, sk.id)) {
        debugLog('UI', `パイロットスキル返還: ${sk.name} → Lv.${save.pilot.skills[sk.id] ?? 0} (残SP:${save.pilot.sp})`);
        game.audio.playUiClick();
        game.setPilotProfile(save.pilot);
        persistSave(save);
        renderPrepScreen();
      }
    });
    elPilotSkillList.appendChild(card);
  }

  elPilotTraitActive.textContent = `適用中: ${traitDef.name} (${traitDef.roleTag})`;
  elPilotTraitGrid.innerHTML = '';

  for (const tr of PILOT_TRAITS) {
    const isSel = p.trait === tr.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pilot-trait-card${isSel ? ' selected' : ''}`;
    btn.style.setProperty('--trait-accent', tr.accentColor);
    btn.innerHTML = `
      <div class="pilot-trait-head">
        <span class="pilot-trait-name">${tr.name} <span style="font-size:11px;font-weight:400;color:var(--text-dim);">— ${tr.roleTag}</span></span>
        <span class="pilot-trait-tag">${isSel ? 'ACTIVE' : tr.code}</span>
      </div>
      <div class="pilot-skill-desc">${tr.description}</div>
      <div class="pilot-trait-pros">▲ ${tr.prosText}</div>
      <div class="pilot-trait-cons">▼ ${tr.consText}</div>
    `;
    btn.addEventListener('click', () => {
      game.audio.unlock();
      if (save.pilot.trait === tr.id) return;
      save.pilot.trait = tr.id;
      debugLog('UI', `パイロット特性変更: ${tr.name} (${tr.roleTag})`);
      game.audio.playUiClick();
      game.setPilotProfile(save.pilot);
      persistSave(save);
      renderPrepScreen();
    });
    elPilotTraitGrid.appendChild(btn);
  }

  const fmtPct = (mult: number, invertGood = false): { text: string; cls: string } => {
    const pct = Math.round((mult - 1) * 100);
    if (pct === 0) return { text: '±0%', cls: '' };
    const good = invertGood ? pct < 0 : pct > 0;
    return { text: `${pct > 0 ? '+' : ''}${pct}%`, cls: good ? 'pos' : 'neg' };
  };

  const rDmg = fmtPct(bonuses.rangedDamageMult);
  const rSpr = fmtPct(bonuses.rangedSpreadMult, true);
  const mDmg = fmtPct(bonuses.meleeDamageMult);
  const mSpd = fmtPct(bonuses.meleeCooldownMult, true);
  const dSpd = fmtPct(bonuses.dashSpeedMult);
  const dHeat = fmtPct(bonuses.dashHeatMult, true);
  const cool = fmtPct(bonuses.coolingMult);
  const dmgIn = fmtPct(bonuses.incomingDamageMult, true);
  const skCd = fmtPct(bonuses.skillCooldownMult, true);
  const ordCd = fmtPct(bonuses.ordnanceCooldownMult, true);

  elPilotSummaryGrid.innerHTML = `
    <div class="pilot-summary-cell"><span>射撃威力</span><strong class="${rDmg.cls}">${rDmg.text}</strong></div>
    <div class="pilot-summary-cell"><span>射撃拡散</span><strong class="${rSpr.cls}">${rSpr.text}</strong></div>
    <div class="pilot-summary-cell"><span>近接威力</span><strong class="${mDmg.cls}">${mDmg.text}</strong></div>
    <div class="pilot-summary-cell"><span>近接連撃間隔</span><strong class="${mSpd.cls}">${mSpd.text}</strong></div>
    <div class="pilot-summary-cell"><span>ダッシュ速度</span><strong class="${dSpd.cls}">${dSpd.text}</strong></div>
    <div class="pilot-summary-cell"><span>ダッシュ発熱</span><strong class="${dHeat.cls}">${dHeat.text}</strong></div>
    <div class="pilot-summary-cell"><span>排熱冷却速度</span><strong class="${cool.cls}">${cool.text}</strong></div>
    <div class="pilot-summary-cell"><span>被ダメージ</span><strong class="${dmgIn.cls}">${dmgIn.text}</strong></div>
    <div class="pilot-summary-cell"><span>特殊スキルCT</span><strong class="${skCd.cls}">${skCd.text}</strong></div>
    <div class="pilot-summary-cell"><span>肩・背面CT</span><strong class="${ordCd.cls}">${ordCd.text}</strong></div>
  `;
}

function renderShop(): void {
  const allShopParts = getShopParts();
  const totalOwnedCount = Object.values(save.inventory).reduce((sum, n) => sum + n, 0);
  if (elShopInventorySummary) {
    elShopInventorySummary.textContent = `倉庫保有: ${totalOwnedCount}点 ／ 取扱品目: ${allShopParts.length}種`;
  }

  const filters: Array<{ id: ShopFilter; label: string; count: number }> = [
    { id: 'all', label: 'すべて', count: allShopParts.length },
    { id: 'hand_weapon', label: '手持ち武装', count: allShopParts.filter((p) => p.category === 'hand_weapon').length },
    { id: 'shoulder', label: '肩部武装', count: allShopParts.filter((p) => p.category === 'shoulder').length },
    { id: 'pack', label: 'バックパック', count: allShopParts.filter((p) => p.category === 'pack').length },
    { id: 'head', label: '頭部', count: allShopParts.filter((p) => p.category === 'head').length },
    { id: 'torso', label: '胴体', count: allShopParts.filter((p) => p.category === 'torso').length },
    { id: 'arms', label: '両腕', count: allShopParts.filter((p) => p.category === 'arms').length },
    { id: 'legs', label: '脚部', count: allShopParts.filter((p) => p.category === 'legs').length },
    { id: 'salvage', label: '売却・保有品', count: getAllParts().filter((p) => getOwnedCount(p.id) > 0).length },
  ];

  elShopFilters.innerHTML = '';
  for (const f of filters) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `filter-pill${activeShopFilter === f.id ? ' active' : ''}`;
    b.textContent = `${f.label} (${f.count})`;
    b.addEventListener('click', () => {
      game.audio.unlock();
      game.audio.playUiClick();
      activeShopFilter = f.id;
      renderShop();
    });
    elShopFilters.appendChild(b);
  }

  // Salvage bulk-sell banner
  let salvageCount = 0;
  let salvageValue = 0;
  for (const p of getAllParts()) {
    if (p.category === 'salvage') {
      const c = getOwnedCount(p.id);
      salvageCount += c;
      salvageValue += c * p.sellPrice;
    }
  }
  if (salvageCount > 0) {
    elSalvageBanner.classList.remove('hidden');
    elSalvageBanner.innerHTML = `
      <span>回収済みジャンク廃材: <strong>${salvageCount}点</strong>（一括換金額: <strong style="color:var(--crt-amber-hi)">+${salvageValue.toLocaleString()} CR</strong>）</span>
      <button type="button" id="btn-sell-all-salvage" class="btn-part sell">廃材を一括売却 (+${salvageValue.toLocaleString()} CR)</button>
    `;
    elSalvageBanner.querySelector('#btn-sell-all-salvage')?.addEventListener('click', () => {
      game.audio.unlock();
      sellAllSalvage();
      renderPrepScreen();
    });
  } else {
    elSalvageBanner.classList.add('hidden');
  }

  elShopGrid.innerHTML = '';

  if (activeShopFilter === 'salvage') {
    const ownedList = getAllParts().filter((p) => getOwnedCount(p.id) > 0);
    if (ownedList.length === 0) {
      elShopGrid.innerHTML = '<div class="prep-sub">売却可能なパーツはありません。</div>';
      return;
    }
    for (const part of ownedList) {
      const owned = getOwnedCount(part.id);
      const sellable = getSellableCount(part.id);
      const card = document.createElement('div');
      card.className = 'part-card';
      card.innerHTML = `
        <div class="part-card-top-row">
          ${renderPartIconHtml(part)}
          <div class="part-card-head-text">
            <span class="part-card-name">${part.name}</span>
            <div class="part-card-meta-row">
              <span class="part-card-tag">${CATEGORY_LABELS[part.category]} ×${owned}</span>
            </div>
          </div>
        </div>
        ${renderPartMiniBars(part)}
        <div class="part-card-stats">${part.statsSummary}</div>
        ${renderBlastBadge(part)}
        ${renderSkillHintBadge(part)}
        <div class="part-card-desc">${part.description}</div>
        <div class="part-card-actions">
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--crt-amber-hi);">売値: ${part.sellPrice} CR</span>
          <button type="button" class="btn-part sell" data-act="sell" ${sellable <= 0 ? 'disabled' : ''}>
            ${sellable > 0 ? `1個売却 (+${part.sellPrice} CR)` : '装備中(売却不可)'}
          </button>
        </div>
      `;
      card.querySelector('[data-act="sell"]')?.addEventListener('click', () => {
        game.audio.unlock();
        sellPart(part);
        renderPrepScreen();
      });
      elShopGrid.appendChild(card);
    }
    return;
  }

  // Buy mode
  const shopList = allShopParts.filter((p) => activeShopFilter === 'all' || p.category === activeShopFilter);
  for (const part of shopList) {
    const owned = getOwnedCount(part.id);
    const unlockCh = getPartUnlockChapter(part.id);
    const unlockChMap = unlockCh > 0 ? getChapterByNumber(unlockCh).mapId : null;
    const isStoryLocked = unlockCh > 0 && Boolean(unlockChMap) && !save.clearedChapters.includes(unlockChMap!);
    const canBuy = !isStoryLocked && save.credits >= part.buyPrice;
    const isEquipped = countEquippedOccurrences(save.equipped, part.id) > 0;
    const sellable = getSellableCount(part.id);

    const card = document.createElement('div');
    card.className = `part-card${isEquipped ? ' equipped' : ''}${isStoryLocked ? ' locked' : ''}`;

    const equipButtonsHtml =
      owned > 0
        ? part.category === 'hand_weapon'
          ? `<button type="button" class="btn-part equip" data-act="equipR" ${save.equipped.weaponR === part.id ? 'disabled' : ''}>${save.equipped.weaponR === part.id ? '右手装備中' : '右手装備'}</button>
             <button type="button" class="btn-part equip" data-act="equipL" ${save.equipped.weaponL === part.id ? 'disabled' : ''}>${save.equipped.weaponL === part.id ? '左手装備中' : '左手装備'}</button>`
          : `<button type="button" class="btn-part equip" data-act="equipSlot" ${isEquipped ? 'disabled' : ''}>${isEquipped ? '装備中' : '装備'}</button>`
        : '';

    const buyActionHtml = isStoryLocked
      ? `<span class="part-lock-badge">LOCKED / 第${unlockCh}章クリアで入荷</span>`
      : `<button type="button" class="btn-part" data-act="buy" ${!canBuy ? 'disabled' : ''}>購入 (${part.buyPrice.toLocaleString()} CR)</button>`;

    card.innerHTML = `
      <div class="part-card-top-row">
        ${renderPartIconHtml(part)}
        <div class="part-card-head-text">
          <span class="part-card-name">${part.name}</span>
          <div class="part-card-meta-row">
            <span class="part-card-tag">${CATEGORY_LABELS[part.category]}${owned > 0 ? ` / 保有 ${owned}` : ''}${unlockCh > 0 && !isStoryLocked ? ` / 第${unlockCh}章解禁` : ''}</span>
          </div>
        </div>
      </div>
      ${renderPartMiniBars(part)}
      <div class="part-card-stats">${part.statsSummary}</div>
      ${renderBlastBadge(part)}
      ${renderSkillHintBadge(part)}
      <div class="part-card-desc">${part.description}</div>
      <div class="part-card-actions">
        ${buyActionHtml}
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          ${equipButtonsHtml}
          ${sellable > 0 ? `<button type="button" class="btn-part sell" data-act="sell">売却(+${part.sellPrice})</button>` : ''}
        </div>
      </div>
    `;

    card.querySelector('[data-act="buy"]')?.addEventListener('click', () => {
      game.audio.unlock();
      if (buyPart(part)) {
        renderPrepScreen();
      }
    });
    card.querySelector('[data-act="equipR"]')?.addEventListener('click', () => {
      game.audio.unlock();
      equipPart('weaponR', part.id);
      renderPrepScreen();
    });
    card.querySelector('[data-act="equipL"]')?.addEventListener('click', () => {
      game.audio.unlock();
      equipPart('weaponL', part.id);
      renderPrepScreen();
    });
    card.querySelector('[data-act="equipSlot"]')?.addEventListener('click', () => {
      game.audio.unlock();
      if (part.category !== 'hand_weapon' && part.category !== 'salvage') {
        equipPart(part.category as PartSlot, part.id);
        renderPrepScreen();
      }
    });
    card.querySelector('[data-act="sell"]')?.addEventListener('click', () => {
      game.audio.unlock();
      sellPart(part);
      renderPrepScreen();
    });
    elShopGrid.appendChild(card);
  }
}

function deployMission(withCutscene = true): void {
  game.audio.unlock();
  game.audio.playUiClick();

  const cost = getSelectedCost();
  save.credits = Math.max(0, save.credits - cost);
  save.missions += 1;

  const outcomes: PrepOutcome[] = [];
  for (const opt of PREP_OPTIONS) {
    if (selectedPrepIds.has(opt.id)) {
      const success = Math.random() < opt.successRate;
      outcomes.push({
        id: opt.id,
        name: opt.name,
        success,
        summary: success ? '成功' : '露見',
      });
    }
  }
  const prepSummary =
    outcomes.length > 0
      ? outcomes.map((o) => `${o.name}:${o.summary}`).join(', ')
      : '事前工作なし';
  debugLog(
    'MISSION',
    `出撃開始 [戦記モード]: ${save.selectedMap} (投資:${cost}CR / ${prepSummary}${withCutscene ? '' : ' / 即時出撃'})`
  );
  selectedPrepIds.clear();
  game.setCredits(save.credits);
  game.setPilotProfile(save.pilot);
  game.setLoadout(save.equipped);
  game.setMap(save.selectedMap);
  persistSave(save);

  const launchCombat = () => {
    game.setBattlePlugin(null);
    activeFrontlineOp = null;
    showOverlay('playing');
    game.startMission(outcomes);
    try {
      if (canvas.isConnected && canvas.requestPointerLock) {
        Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      }
    } catch {
      // Ignore if browser/headless blocks pointer lock
    }
  };

  if (!withCutscene) {
    launchCombat();
    return;
  }

  const chapter = getChapterByMapId(save.selectedMap);
  game.prepareBriefingStage(save.selectedMap);
  showOverlay('cutscene');
  cutscene.start({
    chapter,
    mode: 'briefing',
    lines: chapter.preBriefing,
    finishLabel: '作戦へ出撃',
    onCameraShot: (shot) => game.setCutsceneCameraShot(shot),
    onComplete: () => {
      launchCombat();
    },
  });
}

function deployFrontlineOperation(isBaseDefense: boolean): void {
  game.audio.unlock();
  if (frontlineSave.phase === 'prep') {
    enterWarPhase(frontlineSave);
  }
  const op = buildFrontlineOperation(frontlineSave, isBaseDefense);
  activeFrontlineOp = op;
  debugLog(
    'MISSION',
    `出撃開始 [前線作戦]: ${op.title} (${op.missionLabel} / ${isBaseDefense ? '基地防衛' : 'エリア制圧'} / 戦区:${op.sectorId})`
  );
  game.setPilotProfile(save.pilot);
  game.setLoadout(save.equipped);
  game.setWingmanPreset(save.wingmanPreset);
  game.setBattlePlugin(new FrontlineBattlePlugin(op));
  game.setMap(op.sectorId, 'frontline');
  persistFrontlineSave(frontlineSave);
  showOverlay('playing');
  game.startMission([]);
  try {
    if (canvas.isConnected && canvas.requestPointerLock) {
      Promise.resolve(canvas.requestPointerLock()).catch(() => {});
    }
  } catch {
    // Ignore
  }
}

const frontlineUi = new FrontlineUiController({
  getSave: () => frontlineSave,
  onSaveChanged: () => {
    persistFrontlineSave(frontlineSave);
    updateTitleRecord();
  },
  onDeployOperation: (isBaseDefense) => deployFrontlineOperation(isBaseDefense),
  onReturnTitle: () => {
    game.setBattlePlugin(null);
    game.setMap(save.selectedMap, 'story');
    updateTitleRecord();
    showOverlay('title');
  },
  onResetCampaign: () => {
    frontlineSave = createDefaultFrontlineSave();
    persistFrontlineSave(frontlineSave);
    updateTitleRecord();
  },
  playClick: () => {
    game.audio.unlock();
    game.audio.playUiClick();
  },
  playPurchase: () => {
    game.audio.unlock();
    game.audio.playPurchase();
  },
  playAlarm: () => {
    game.audio.unlock();
    game.audio.playAlarm(340);
  },
});

function deploySurvivalStage(): void {
  if (!survivalRun) return;
  game.audio.unlock();
  const cfg = buildSurvivalStageConfig(survivalRun, survivalRun.stage);
  debugLog(
    'MISSION',
    `出撃開始 [連続突破サバイバル]: 第${cfg.stage}戦区 ${cfg.mapName} (${cfg.mapId}) / 味方随伴:${survivalRun.allies.length}両 / 敵:${cfg.enemies.length}機`
  );
  game.setPilotProfile(survivalRun.pilot);
  game.setLoadout(survivalRun.equipped);
  game.setSurvivalSkillOverride(survivalRun.activeSkillOverride, survivalRun.specialSkillLevel);
  game.setWingmanPreset(survivalRun.wingmanPreset);
  game.setBattlePlugin(new SurvivalBattlePlugin(survivalRun, cfg));
  game.setMap(cfg.mapId, 'survival');
  showOverlay('playing');
  game.startMission([]);
  try {
    if (canvas.isConnected && canvas.requestPointerLock) {
      Promise.resolve(canvas.requestPointerLock()).catch(() => {});
    }
  } catch {
    // Ignore
  }
}

function startNewSurvivalRun(): void {
  game.audio.unlock();
  survivalRun = createNewSurvivalRun();
  survivalRecord.totalRuns += 1;
  persistSurvivalRecord(survivalRecord);
  updateTitleRecord();
  debugLog(
    'MISSION',
    `連続突破サバイバル新規挑戦開始 (第1戦区 / 初期機体 / 初期資金:${survivalRun.credits}CR / パイロットLV.1)`
  );
  deploySurvivalStage();
}

function restoreStoryPlayerState(): void {
  game.setBattlePlugin(null);
  game.setSurvivalSkillOverride(null, 0);
  game.setPilotProfile(save.pilot);
  game.setLoadout(save.equipped);
  game.setWingmanPreset(save.wingmanPreset);
  game.setMap(save.selectedMap, 'story');
}

const survivalUi = new SurvivalUiController({
  getRun: () => survivalRun,
  getRecord: () => survivalRecord,
  onDeployStage: () => deploySurvivalStage(),
  onRestartRun: () => startNewSurvivalRun(),
  onReturnTitle: () => {
    survivalRun = null;
    restoreStoryPlayerState();
    updateTitleRecord();
    showOverlay('title');
  },
  onSyncPlayerState: () => {
    if (!survivalRun) return;
    game.setPilotProfile(survivalRun.pilot);
    game.setLoadout(survivalRun.equipped);
    game.setSurvivalSkillOverride(survivalRun.activeSkillOverride, survivalRun.specialSkillLevel);
  },
  playClick: () => {
    game.audio.unlock();
    game.audio.playUiClick();
  },
  playPurchase: () => {
    game.audio.unlock();
    game.audio.playPurchase();
  },
  playAlarm: () => {
    game.audio.unlock();
    game.audio.playAlarm(340);
  },
});

function deployArenaMatch(opponent: ArenaPilotSpec, mapId: MapId): void {
  game.audio.unlock();
  game.audio.stopCustomBgm();
  activeArenaOpponentId = opponent.id;
  arenaSave.selectedRank = opponent.rank;
  arenaSave.lastReport = null;
  persistArenaSave(arenaSave);

  game.setSurvivalSkillOverride(null, 0);
  game.setCredits(arenaSave.credits);
  game.setPilotProfile(arenaSave.pilot);
  game.setLoadout(arenaSave.equipped);
  game.setMap(mapId, 'arena');
  const plugin = new ArenaBattlePlugin(opponent);
  game.setBattlePlugin(plugin);
  showOverlay('playing');
  game.startMission([]);
}

const arenaUi = new ArenaUiController({
  getSave: () => arenaSave,
  persist: () => {
    persistArenaSave(arenaSave);
    updateTitleRecord();
  },
  onStartDuel: (opponent, mapId) => deployArenaMatch(opponent, mapId),
  onReturnTitle: () => {
    game.audio.stopCustomBgm();
    restoreStoryPlayerState();
    updateTitleRecord();
    showOverlay('title');
  },
  onPreviewBgm: (opponent) => {
    game.audio.playCustomBgmUrl(opponent.bgmUrl, `♪ ${opponent.bgmTitle} (${opponent.name})`);
  },
  onStopPreviewBgm: () => {
    game.audio.stopCustomBgm();
  },
  onPreviewVoice: (opponent) => {
    game.audio.unlock();
    game.voice.speak(opponent.portraitId, opponent.introLine, {
      voiceId: opponent.introVoiceId,
      priority: 'radio',
    });
  },
  playClick: () => {
    game.audio.unlock();
    game.audio.playUiClick();
  },
  playPurchase: () => {
    game.audio.unlock();
    game.audio.playPurchase();
  },
  playAlarm: () => {
    game.audio.unlock();
    game.audio.playAlarm(340);
  },
});

function deployEsportsMatch(chapter: EsportsChapterSpec): void {
  game.audio.unlock();
  game.audio.stopCustomBgm();
  activeEsportsChapterNum = chapter.chapterNum;
  esportsSave.selectedChapter = chapter.chapterNum;
  esportsSave.lastReport = null;
  persistEsportsSave(esportsSave);

  game.setSurvivalSkillOverride(null, 0);
  game.setCredits(esportsSave.credits);
  game.setPilotProfile(esportsSave.pilot);
  game.setLoadout(esportsSave.equipped);
  game.setMap(chapter.mapId, 'esports');
  const plugin = new EsportsBattlePlugin(chapter);
  game.setBattlePlugin(plugin);
  if (isDebugMode()) {
    debugLog('MISSION', `[Eスポーツ編] 試合開始: ${chapter.roundTitle} vs ${chapter.opponent.name}`);
  }
  showOverlay('playing');
  game.startMission([]);
}

const esportsUi = new EsportsUiController({
  getSave: () => esportsSave,
  persist: () => {
    persistEsportsSave(esportsSave);
    updateTitleRecord();
  },
  onStartMatch: (chapter) => deployEsportsMatch(chapter),
  onReturnTitle: () => {
    game.audio.stopCustomBgm();
    restoreStoryPlayerState();
    updateTitleRecord();
    showOverlay('title');
  },
  playClick: () => {
    game.audio.unlock();
    game.audio.playUiClick();
  },
  playPurchase: () => {
    game.audio.unlock();
    game.audio.playPurchase();
  },
  playAlarm: () => {
    game.audio.unlock();
    game.audio.playAlarm(340);
  },
});

function deployEsportsWorldMatch(chapter: EsportsWorldChapterSpec): void {
  game.audio.unlock();
  game.audio.stopCustomBgm();
  activeEsportsWorldChapterNum = chapter.chapterNum;
  esportsWorldSave.selectedChapter = chapter.chapterNum;
  esportsWorldSave.lastReport = null;
  persistEsportsWorldSave(esportsWorldSave);

  game.setSurvivalSkillOverride(null, 0);
  game.setCredits(esportsWorldSave.credits);
  game.setPilotProfile(esportsWorldSave.pilot);
  game.setLoadout(esportsWorldSave.equipped);
  game.setMap(chapter.mapId, 'esports_world');
  const plugin = new EsportsWorldBattlePlugin(chapter);
  game.setBattlePlugin(plugin);
  if (isDebugMode()) {
    debugLog('MISSION', `[Eスポーツ世界大会編] 試合開始: ${chapter.roundTitle} vs ${chapter.opponent.name}`);
  }
  showOverlay('playing');
  game.startMission([]);
}

const esportsWorldUi = new EsportsWorldUiController({
  getSave: () => esportsWorldSave,
  persist: () => {
    persistEsportsWorldSave(esportsWorldSave);
    updateTitleRecord();
  },
  onStartMatch: (chapter) => deployEsportsWorldMatch(chapter),
  onReturnTitle: () => {
    game.audio.stopCustomBgm();
    restoreStoryPlayerState();
    updateTitleRecord();
    showOverlay('title');
  },
  playClick: () => {
    game.audio.unlock();
    game.audio.playUiClick();
  },
  playPurchase: () => {
    game.audio.unlock();
    game.audio.playPurchase();
  },
  playAlarm: () => {
    game.audio.unlock();
    game.audio.playAlarm(340);
  },
});

function enterTerraformFrontier(): void {
  game.audio.unlock();
  game.audio.stopCustomBgm();
  terraformSave.lastReport = null;
  persistTerraformSave(terraformSave);

  game.setSurvivalSkillOverride(null, 0);
  game.setCredits(terraformSave.credits);
  game.setPilotProfile(terraformSave.pilot);
  game.setLoadout(terraformSave.equipped);
  game.setMap('outpost', 'terraform');
  const plugin = new TerraformBattlePlugin(terraformSave, () => {
    persistTerraformSave(terraformSave);
    updateTitleRecord();
  });
  game.setBattlePlugin(plugin);
  if (isDebugMode()) {
    debugLog('MISSION', '[惑星開拓] 3D開拓フィールドへ出撃（建設・クラフト・サバイバル）');
  }
  showOverlay('playing');
  game.startMission([]);
}

const terraformUi = new TerraformUiController({
  getSave: () => terraformSave,
  persist: () => {
    persistTerraformSave(terraformSave);
    updateTitleRecord();
  },
  onEnterFrontier: () => enterTerraformFrontier(),
  onReturnTitle: () => {
    restoreStoryPlayerState();
    updateTitleRecord();
    showOverlay('title');
  },
  playClick: () => {
    game.audio.unlock();
    game.audio.playUiClick();
  },
  playPurchase: () => {
    game.audio.unlock();
    game.audio.playPurchase();
  },
  playAlarm: () => {
    game.audio.unlock();
    game.audio.playAlarm(340);
  },
});

function deployWarlordBattle(battle: WarlordPendingBattle): void {
  game.audio.unlock();
  activeWarlordBattle = battle;
  game.setSurvivalSkillOverride(null, 0);
  game.setPilotProfile(save.pilot);
  game.setLoadout(save.equipped);
  game.setWingmanPreset(save.wingmanPreset);
  game.setMap(battle.mapId, 'warlord');
  const plugin = new WarlordBattlePlugin(warlordSave, battle);
  game.setBattlePlugin(plugin);
  if (isDebugMode()) {
    debugLog('MISSION', `[領国覇道] 3Dリアルタイム合戦開戦: ${battle.castleName} (${battle.mapId})`);
  }
  showOverlay('playing');
  game.startMission([]);
}

const warlordUi = new WarlordUiController({
  getSave: () => warlordSave,
  setSave: (next) => {
    warlordSave = next;
  },
  persist: () => {
    persistWarlordSave(warlordSave);
    updateTitleRecord();
  },
  onDeploy3DBattle: (battle) => deployWarlordBattle(battle),
  onReturnTitle: () => {
    restoreStoryPlayerState();
    updateTitleRecord();
    showOverlay('title');
  },
  playClick: () => {
    game.audio.unlock();
    game.audio.playUiClick();
  },
  playPurchase: () => {
    game.audio.unlock();
    game.audio.playPurchase();
  },
  playAlarm: () => {
    game.audio.unlock();
    game.audio.playAlarm(340);
  },
});

const commanderUi = new CommanderUiController({
  getSave: () => commanderSave,
  persist: () => {
    persistCommanderSave(commanderSave);
    updateTitleRecord();
  },
  audio: game.audio,
  voice: game.voice,
  getPlayerLoadout: () => commanderSave.playerLoadout ?? save.equipped,
  getCommanderResources: () => game.getCommanderResources(),
  onEnterBattleScreen: () => {
    showOverlay('commander_battle');
  },
  onExitBattleToFormation: () => {
    commanderUi.openFormation();
    showOverlay('commander');
  },
  onReturnTitle: () => {
    updateTitleRecord();
    showOverlay('title');
  },
});

function handleMissionEnd(res: MissionResult): void {
  if (res.modeId === 'warlord' && activeWarlordBattle) {
    const bat = activeWarlordBattle;
    activeWarlordBattle = null;
    const ratio =
      typeof res.pluginPayload?.survivingAllyRatio === 'number'
        ? res.pluginPayload.survivingAllyRatio
        : res.extracted
        ? 0.72
        : 0.35;
    const msg = applyWarlordBattleOutcome(warlordSave, bat, res.extracted, ratio);
    game.setBattlePlugin(null);
    persistWarlordSave(warlordSave);
    updateTitleRecord();
    showOverlay('warlord');
    warlordUi.showToast(msg, res.extracted ? 'good' : 'warn');
    warlordUi.render();
    return;
  }

  if (res.modeId === 'terraform') {
    applyTerraformShiftOutcome(
      terraformSave,
      res.extracted,
      res.kills,
      res.leadTorsoPct ?? 0,
      res.pluginPayload
    );
    game.setBattlePlugin(null);
    persistTerraformSave(terraformSave);
    updateTitleRecord();
    showOverlay('terraform');
    terraformUi.render();
    return;
  }

  if (res.modeId === 'arena' && activeArenaOpponentId) {
    const oppId = activeArenaOpponentId;
    activeArenaOpponentId = null;
    game.audio.stopCustomBgm();
    applyArenaMatchOutcome(arenaSave, oppId, res.extracted, res.leadTorsoPct ?? 0);
    game.setBattlePlugin(null);
    persistArenaSave(arenaSave);
    updateTitleRecord();
    showOverlay('arena');
    arenaUi.render();
    return;
  }

  if (res.modeId === 'esports' && activeEsportsChapterNum !== null) {
    const chNum = activeEsportsChapterNum;
    activeEsportsChapterNum = null;
    game.audio.stopCustomBgm();
    applyEsportsMatchOutcome(esportsSave, chNum, res.extracted, res.leadTorsoPct ?? 0);
    game.setBattlePlugin(null);
    persistEsportsSave(esportsSave);
    updateTitleRecord();
    showOverlay('esports');
    esportsUi.render();
    esportsUi.openPostMatchDialogue();
    return;
  }

  if (res.modeId === 'esports_world' && activeEsportsWorldChapterNum !== null) {
    const chNum = activeEsportsWorldChapterNum;
    activeEsportsWorldChapterNum = null;
    game.audio.stopCustomBgm();
    applyEsportsWorldMatchOutcome(esportsWorldSave, chNum, res.extracted, res.leadTorsoPct ?? 0);
    game.setBattlePlugin(null);
    persistEsportsWorldSave(esportsWorldSave);
    updateTitleRecord();
    showOverlay('esports_world');
    esportsWorldUi.render();
    esportsWorldUi.openPostMatchDialogue();
    return;
  }

  if (res.modeId === 'survival' && survivalRun) {
    const defeatedBossId =
      typeof res.pluginPayload?.defeatedBossId === 'string' ? res.pluginPayload.defeatedBossId : null;
    applySurvivalBattleOutcome(survivalRun, survivalRecord, {
      cleared: res.extracted,
      kills: res.kills,
      eliteKills: res.eliteKills ?? 0,
      aceKills: res.aceKills ?? 0,
      leadTorsoPct: res.leadTorsoPct ?? 0,
      mapId: res.mapId ?? 'rustbelt',
      defeatedBossId,
    });
    game.setBattlePlugin(null);
    persistSurvivalRecord(survivalRecord);
    updateTitleRecord();
    showOverlay('survival');
    survivalUi.render();
    return;
  }

  if (res.modeId === 'frontline' && activeFrontlineOp) {
    const op = activeFrontlineOp;
    activeFrontlineOp = null;
    const summary = applyFrontlineBattleOutcome(
      frontlineSave,
      op,
      res.extracted,
      res.kills,
      res.pluginPayload,
      Boolean(res.autoResolved)
    );
    game.setBattlePlugin(null);
    persistFrontlineSave(frontlineSave);
    updateTitleRecord();
    showOverlay('frontline');
    frontlineUi.render();
    frontlineUi.showResultSummary(summary);
    return;
  }

  const chapter = getChapterByMapId(res.mapId ?? save.selectedMap);
  let storyBonus = 0;
  let newlyCleared = false;
  let unlockedNextChNum = 0;
  pendingNextMapId = null;

  if (res.extracted) {
    save.extractions += 1;
    // Add salvaged parts & looted equipment to persistent inventory!
    for (const partId of res.salvagedParts) {
      if (getPartById(partId)) {
        save.inventory[partId] = getOwnedCount(partId) + 1;
      }
    }
    if (!save.clearedChapters.includes(chapter.mapId)) {
      save.clearedChapters.push(chapter.mapId);
      newlyCleared = true;
      storyBonus = chapter.clearBonusCredits;
      if (chapter.chapterNum < 6 && save.unlockedChapter <= chapter.chapterNum) {
        save.unlockedChapter = chapter.chapterNum + 1;
        unlockedNextChNum = save.unlockedChapter;
      }
    } else {
      // Replay clear still grants a modest story mission bonus
      storyBonus = Math.round(chapter.clearBonusCredits * 0.35);
    }
    if (chapter.chapterNum < 6 && save.unlockedChapter >= chapter.chapterNum + 1) {
      pendingNextMapId = getChapterByNumber(chapter.chapterNum + 1).mapId;
    }
  }

  // Award Pilot XP & SP based on mission clear, kills (Elites/Aces), targets, and performance
  const xpRes = awardMissionXp(save.pilot, {
    cleared: res.extracted,
    chapterNum: chapter.chapterNum,
    kills: res.kills,
    eliteKills: res.eliteKills ?? 0,
    aceKills: res.aceKills ?? 0,
    intelCount: res.intelCount,
    targetsDestroyed: res.targetsDestroyed ?? 0,
    leadTorsoPct: res.leadTorsoPct ?? 0,
  });

  const totalNet = res.netProfit + storyBonus;
  save.credits = Math.max(0, save.credits + totalNet);
  if (save.credits < 200) {
    save.credits = 200;
  }
  if (totalNet > save.bestProfit) {
    save.bestProfit = totalNet;
  }
  game.setCredits(save.credits);
  game.setPilotProfile(save.pilot);
  persistSave(save);

  const elTitleRes = document.getElementById('result-title')!;
  const elSubRes = document.getElementById('result-sub')!;
  const elUnlockBanner = document.getElementById('result-unlock-banner')!;
  const elEpilogue = document.getElementById('result-epilogue')!;
  const btnNextChapter = document.getElementById('btn-next-chapter')!;

  const isGrandFinale = res.extracted && chapter.chapterNum === 6;
  elTitleRes.textContent = isGrandFinale
    ? '戦記完遂 // 最終決戦制覇'
    : res.extracted
    ? `${chapter.chapterTitle} — 作戦成功`
    : `${chapter.chapterTitle} — 作戦失敗`;
  elTitleRes.className = `result-title ${res.extracted ? 'success' : 'fail'}`;
  elSubRes.textContent = res.extracted
    ? `【${res.routeName}】作戦目標達成。撃破数: ${res.kills}機`
    : `${res.routeName}。救難艇により回収されたが獲得報奨・パーツは喪失。`;

  const unlockNotes: string[] = [];
  if (res.extracted && newlyCleared) {
    const unlockedPartNames = chapter.unlockedPartIds
      .map((pid) => getPartById(pid)?.name)
      .filter(Boolean)
      .join(' / ');
    if (isGrandFinale) {
      unlockNotes.push('★ 全6章・辺境戦記「灰燼の契約」を完全制覇しました！');
    } else if (unlockedNextChNum > 0) {
      const nextCh = getChapterByNumber(unlockedNextChNum);
      unlockNotes.push(`★ 新規チャプター開放: ${nextCh.chapterTitle}`);
    }
    if (unlockedPartNames) {
      unlockNotes.push(`★ ジャンク屋に新規ストーリーパーツ入荷: ${unlockedPartNames}`);
    }
  }
  if (xpRes.levelsGained > 0) {
    const rank = getPilotRankTitle(xpRes.newLevel);
    unlockNotes.push(
      `★ パイロット昇格: LV.${xpRes.prevLevel} → LV.${xpRes.newLevel}「${rank.title}」（スキルポイント +${xpRes.spGained} SP 獲得！）`
    );
  }
  if (unlockNotes.length > 0) {
    elUnlockBanner.innerHTML = unlockNotes.join('<br>');
    elUnlockBanner.classList.remove('hidden');
  } else {
    elUnlockBanner.classList.add('hidden');
  }

  // Render Post-Mission Epilogue Dialogue with CRT Character Portraits
  const epiLines = res.extracted ? chapter.epilogueSuccess : [chapter.epilogueFail];
  elEpilogue.innerHTML = `
    <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--crt-amber);margin-bottom:7px;letter-spacing:1px;">
      ${res.extracted ? 'POST-MISSION EPILOGUE // 帰還後通信ログ' : 'RECOVERY COMM // 救難回収通信'}
    </div>
    <div class="result-epilogue-list">
      ${epiLines
        .map((line) => {
          const meta = getSpeakerMeta(line.speaker);
          return `
            <div class="story-dialogue-row" style="padding:7px 9px;">
              ${renderPortraitHtml(line.speaker, 'sm')}
              <div class="story-dialogue-body">
                <div class="story-dialogue-speaker" style="color:${meta.accentColor};font-size:11.5px;margin-bottom:2px;">
                  <span>${meta.name}</span>
                  <span style="font-family:var(--font-mono);font-size:9.5px;opacity:0.8;">[${meta.callsign}]</span>
                </div>
                <div class="story-dialogue-text" style="font-size:12px;">${line.text}</div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;

  btnNextChapter.classList.toggle('hidden', !pendingNextMapId);
  if (pendingNextMapId) {
    const nextCh = getChapterByMapId(pendingNextMapId);
    btnNextChapter.textContent = `${nextCh.chapterTitle} へ進む`;
  }
  const btnReplayEnding = document.getElementById('btn-replay-ending')!;
  btnReplayEnding.classList.toggle('hidden', !isGrandFinale);

  document.getElementById('res-loot')!.textContent = `+${res.lootValue.toLocaleString()} CR`;
  document.getElementById('res-intel')!.textContent = `+${res.intelBonus.toLocaleString()} CR (${res.intelCount}件)`;
  document.getElementById('res-story-bonus')!.textContent =
    storyBonus > 0 ? `+${storyBonus.toLocaleString()} CR${newlyCleared ? ' (初回制圧)' : ''}` : '0 CR';

  const elSalvage = document.getElementById('res-salvage')!;
  if (res.salvagedParts.length > 0) {
    const names = res.salvagedParts.map((id) => getPartById(id)?.name ?? id);
    elSalvage.textContent = `${res.salvagedParts.length}点 (${names.slice(0, 2).join(' / ')}${names.length > 2 ? ' 他' : ''})`;
  } else {
    elSalvage.textContent = 'なし';
  }

  const adj = res.routeAdjustment === 0 ? 0 : res.routeAdjustment;
  document.getElementById('res-route')!.textContent =
    adj > 0 ? `+${adj.toLocaleString()} CR` : `${adj.toLocaleString()} CR`;
  document.getElementById('res-repair')!.textContent = `-${res.repairCost.toLocaleString()} CR`;
  const elPilotXp = document.getElementById('res-pilot-xp');
  if (elPilotXp) {
    elPilotXp.textContent =
      xpRes.levelsGained > 0
        ? `+${xpRes.totalXp.toLocaleString()} XP (LV.${xpRes.prevLevel}→${xpRes.newLevel} / SP +${xpRes.spGained})`
        : `+${xpRes.totalXp.toLocaleString()} XP (LV.${xpRes.newLevel})`;
  }
  document.getElementById('res-net')!.textContent =
    totalNet >= 0 ? `+${totalNet.toLocaleString()} CR` : `${totalNet.toLocaleString()} CR`;
  document.getElementById('res-total')!.textContent = `${save.credits.toLocaleString()} CR`;

  showOverlay('cutscene');
  cutscene.start({
    chapter,
    mode: res.extracted ? 'epilogue' : 'fail',
    lines: epiLines,
    finishLabel: isGrandFinale ? 'エンディングへ' : '戦果確認',
    onCameraShot: (shot) => game.setCutsceneCameraShot(shot),
    onComplete: () => {
      if (isGrandFinale) {
        openEndingSequence({ fromMissionClear: true });
      } else {
        showOverlay('gameover');
      }
    },
  });
}

// Wire Base Tabs
document.querySelectorAll<HTMLButtonElement>('.base-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    game.audio.unlock();
    game.audio.playUiClick();
    const t = btn.dataset.tab as BaseTab;
    if (t) switchBaseTab(t);
  });
});

// Wire Title Screen Execution Mode Toggle (通常モード / デバッグモード)
const btnModeNormal = document.getElementById('btn-mode-normal') as HTMLButtonElement | null;
const btnModeDebug = document.getElementById('btn-mode-debug') as HTMLButtonElement | null;
const elTitleModeNote = document.getElementById('title-mode-note');

function syncExecutionModeUi(debugEnabled: boolean): void {
  setDebugMode(debugEnabled);
  btnModeNormal?.classList.toggle('active', !debugEnabled);
  btnModeNormal?.setAttribute('aria-pressed', String(!debugEnabled));
  btnModeDebug?.classList.toggle('active', debugEnabled);
  btnModeDebug?.setAttribute('aria-pressed', String(debugEnabled));
  if (elTitleModeNote) {
    elTitleModeNote.classList.toggle('debug-active', debugEnabled);
    elTitleModeNote.textContent = debugEnabled
      ? '戦況・AI・ダメージログを画面上に記録（コピー・保存対応）'
      : '標準動作（ログパネル非表示）';
  }
}

btnModeNormal?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  syncExecutionModeUi(false);
});

btnModeDebug?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  syncExecutionModeUi(true);
});

initDebugPanel();
syncExecutionModeUi(false);

// Wire buttons
document.getElementById('btn-start')!.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  survivalRun = null;
  restoreStoryPlayerState();
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「戦記モード（本編）」を選択');
  }
  renderPrepScreen();
  showOverlay('prep');
});

document.getElementById('btn-start-frontline')?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  survivalRun = null;
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「前線作戦モード（軍務時代）」を選択');
  }
  frontlineUi.openDefaultTab();
  showOverlay('frontline');
});

document.getElementById('btn-start-survival')?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「連続突破サバイバル」を選択');
  }
  startNewSurvivalRun();
});

document.getElementById('btn-start-arena')?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  survivalRun = null;
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「100人ネームド対戦アリーナ」を選択');
  }
  showOverlay('arena');
  arenaUi.render();
});

document.getElementById('btn-start-esports')?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  survivalRun = null;
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「Eスポーツ編：日本一への道」を選択');
  }
  esportsUi.openDefaultTab();
  showOverlay('esports');
});

document.getElementById('btn-start-esports-world')?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  survivalRun = null;
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「Eスポーツ世界大会編：世界一への道」を選択');
  }
  esportsWorldUi.openDefaultTab();
  showOverlay('esports_world');
});

document.getElementById('btn-start-terraform')?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  survivalRun = null;
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「惑星環境開拓（テラフォーミング）」を選択');
  }
  terraformUi.openDefaultTab();
  showOverlay('terraform');
});

document.getElementById('btn-start-warlord')?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  survivalRun = null;
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「領国覇道モード（内政・外交・合戦）」を選択');
  }
  warlordUi.openDefault();
  showOverlay('warlord');
});

document.getElementById('btn-start-commander')?.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  survivalRun = null;
  if (isDebugMode()) {
    debugLog('MISSION', 'タイトル画面から「指揮官モード（10部隊×5機 リアルタイム指揮戦）」を選択');
  }
  commanderUi.openFormation();
  showOverlay('commander');
});

document.getElementById('btn-back-title')!.addEventListener('click', () => {
  game.audio.playUiClick();
  updateTitleRecord();
  showOverlay('title');
});

document.getElementById('btn-deploy')!.addEventListener('click', () => {
  deployMission(true);
});

document.getElementById('btn-deploy-fast')?.addEventListener('click', () => {
  deployMission(false);
});

document.getElementById('btn-next-chapter')!.addEventListener('click', () => {
  game.audio.playUiClick();
  if (pendingNextMapId) {
    save.selectedMap = pendingNextMapId;
    briefingLineIndex = 0;
    game.setMap(pendingNextMapId);
    persistSave(save);
  }
  switchBaseTab('briefing');
  showOverlay('prep');
});

document.getElementById('btn-replay-ending')!.addEventListener('click', () => {
  game.audio.unlock();
  game.audio.playUiClick();
  openEndingSequence({ fromMissionClear: true });
});

document.getElementById('btn-to-prep')!.addEventListener('click', () => {
  game.audio.playUiClick();
  renderPrepScreen();
  showOverlay('prep');
});

document.getElementById('btn-redeploy')!.addEventListener('click', () => {
  deployMission(false);
});

document.getElementById('btn-switch-unit')!.addEventListener('click', () => {
  game.switchControlUnit();
});

// Clickable wingman order buttons on HUD
document.querySelectorAll<HTMLButtonElement>('.order-pill[data-order]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const order = btn.dataset.order as 'cover' | 'follow' | 'decoy' | 'move' | 'hold' | undefined;
    if (order) {
      game.issueWingmanOrder(order);
    }
  });
});

// Controls & Sensitivity Help Modal ([H] hotkey or HUD button)
const elHelpModal = document.getElementById('help-modal')!;
const btnHelp = document.getElementById('btn-help')!;
const btnHelpClose = document.getElementById('btn-help-close')!;
const inputMouseSens = document.getElementById('input-mouse-sens') as HTMLInputElement;
const labelMouseSens = document.getElementById('label-mouse-sens')!;
const elHelpGamepadStatus = document.getElementById('help-gamepad-status');
let helpOpen = false;

function refreshHelpGamepadStatus(): void {
  if (!elHelpGamepadStatus) return;
  const connected = game.isGamepadConnected();
  elHelpGamepadStatus.classList.toggle('connected', connected);
  if (connected) {
    const rawName = game.getGamepadName();
    const shortName = rawName.length > 26 ? `${rawName.slice(0, 26)}…` : rawName;
    elHelpGamepadStatus.textContent = shortName ? `PAD 接続中: ${shortName}` : 'PAD 接続中';
  } else {
    elHelpGamepadStatus.textContent = 'コントローラー未接続（接続で自動有効）';
  }
}

function setHelpModalOpen(open: boolean): void {
  if (helpOpen !== open) {
    debugLog('UI', open ? '操作ヘルプ・一時停止モーダルを開く' : '操作ヘルプモーダルを閉じて再開');
  }
  helpOpen = open;
  elHelpModal.classList.toggle('hidden', !open);
  if (open) {
    refreshHelpGamepadStatus();
    game.pause();
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    }
  } else {
    game.resume();
  }
}

game.setHelpModalController({
  toggle: () => setHelpModalOpen(!helpOpen),
  close: () => setHelpModalOpen(false),
  isOpen: () => helpOpen,
});

window.addEventListener('gamepadconnected', () => refreshHelpGamepadStatus());
window.addEventListener('gamepaddisconnected', () => refreshHelpGamepadStatus());

btnHelp.addEventListener('click', (e) => {
  e.stopPropagation();
  game.audio.playUiClick();
  setHelpModalOpen(!helpOpen);
});

btnHelpClose.addEventListener('click', () => {
  game.audio.playUiClick();
  setHelpModalOpen(false);
});

elHelpModal.addEventListener('click', (e) => {
  if (e.target === elHelpModal) {
    setHelpModalOpen(false);
  }
});

inputMouseSens.addEventListener('input', () => {
  const val = Number.parseFloat(inputMouseSens.value) || 1.0;
  labelMouseSens.textContent = `${val.toFixed(1)}x`;
  game.setMouseSensitivity(val);
});

window.addEventListener('keydown', (e) => {
  if (game.getStateSnapshot().screen !== 'playing') return;
  if (e.code === 'KeyH') {
    e.preventDefault();
    game.audio.playUiClick();
    setHelpModalOpen(!helpOpen);
  } else if (e.code === 'Escape' && helpOpen) {
    e.preventDefault();
    setHelpModalOpen(false);
  }
});

const btnVoice = document.getElementById('btn-voice')!;
const syncHudVoiceBtn = (enabled: boolean) => {
  btnVoice.textContent = enabled ? 'ボイス: ON' : 'ボイス: OFF';
};
syncHudVoiceBtn(game.voice.isEnabled());
game.voice.onToggle(syncHudVoiceBtn);
btnVoice.addEventListener('click', (e) => {
  e.stopPropagation();
  game.audio.unlock();
  game.audio.playUiClick();
  game.voice.toggle();
});

const btnAudioMode = document.getElementById('btn-audio-mode');
const btnPrepAudioMode = document.getElementById('btn-prep-audio-mode');
const btnHelpAudioStandard = document.getElementById('btn-help-audio-standard');
const btnHelpAudioEnhanced = document.getElementById('btn-help-audio-enhanced');

const syncAudioModeUi = (mode: AudioMode) => {
  const isEnhanced = mode === 'enhanced';
  const isOff = mode === 'off';
  if (btnAudioMode) {
    btnAudioMode.textContent = isOff ? '音響: OFF' : isEnhanced ? '音響: 強化' : '音響: 標準';
    btnAudioMode.classList.toggle('audio-enhanced', isEnhanced);
  }
  if (btnPrepAudioMode) {
    btnPrepAudioMode.textContent = isOff
      ? '音響: OFF（無音）'
      : isEnhanced
      ? '音響: 強化（臨場感）'
      : '音響: 標準（従来音）';
  }
  if (btnHelpAudioStandard) {
    btnHelpAudioStandard.classList.toggle('active', mode === 'standard');
  }
  if (btnHelpAudioEnhanced) {
    btnHelpAudioEnhanced.classList.toggle('active', isEnhanced);
  }
};

let lastAudibleAudioMode: AudioMode = 'enhanced';

const nextAudioModeInCycle = (mode: AudioMode): AudioMode =>
  mode === 'standard' ? 'enhanced' : mode === 'enhanced' ? 'off' : 'standard';

const applyAudioModeSetting = (mode: AudioMode, persist = true) => {
  if (mode !== 'off') {
    lastAudibleAudioMode = mode;
  }
  game.audio.setAudioMode(mode);
  if (mode === 'off') {
    game.voice.stop();
  }
  save.audioMode = mode;
  syncAudioModeUi(mode);
  if (persist) {
    persistSave(save);
  }
};

syncAudioModeUi(game.audio.getAudioMode());
game.audio.onAudioModeChange(syncAudioModeUi);

btnAudioMode?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.audio.unlock();
  const next = nextAudioModeInCycle(game.audio.getAudioMode());
  applyAudioModeSetting(next);
  if (next !== 'off') game.audio.playUiClick();
});

btnPrepAudioMode?.addEventListener('click', () => {
  game.audio.unlock();
  const next = nextAudioModeInCycle(game.audio.getAudioMode());
  applyAudioModeSetting(next);
  if (next !== 'off') game.audio.playUiClick();
});

btnHelpAudioStandard?.addEventListener('click', () => {
  game.audio.unlock();
  applyAudioModeSetting('standard');
  game.audio.playUiClick();
});

btnHelpAudioEnhanced?.addEventListener('click', () => {
  game.audio.unlock();
  applyAudioModeSetting('enhanced');
  game.audio.playUiClick();
});

// [M] 音声ミュート（OFF ⇄ 直前のモード）。入力欄フォーカス中と指揮官戦闘中は既存操作を優先して無視する。
const toggleAudioOffShortcut = () => {
  const current = game.audio.getAudioMode();
  const next: AudioMode = current === 'off' ? lastAudibleAudioMode : 'off';
  applyAudioModeSetting(next);
  if (next !== 'off') {
    game.audio.playUiClick();
  }
};

window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const target = e.target instanceof HTMLElement ? e.target : null;
  const tag = target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
  if (commanderUi.isBattleActive()) return;
  e.preventDefault();
  toggleAudioOffShortcut();
});

const btnMute = document.getElementById('btn-mute')!;
btnMute.addEventListener('click', () => {
  game.audio.unlock();
  const muted = game.audio.toggleMute();
  if (muted) {
    game.voice.stop();
  }
  btnMute.textContent = muted ? '音声: OFF' : '音声: ON';
});

window.game = {
  get state() {
    const snap = game.getStateSnapshot();
    const tfPct = getTerraformOverallProgress(terraformSave);
    const cmdSnap = commanderUi.getBattleSnapshot();
    return {
      ...snap,
      survivalStage: survivalRun?.stage,
      survivalBestStage: survivalRecord.bestStage,
      survivalTotalKills: survivalRun?.totalKills,
      terraformProgress: tfPct,
      terraformPhase: getTerraformPhaseInfo(tfPct).phaseNum,
      warlordCastles: getPlayerCastles(warlordSave).length,
      warlordYear: warlordSave.year,
      commanderActive: commanderUi.isBattleActive(),
      commanderAllyAiControl: cmdSnap?.allyAiControl,
      commanderPlayerParticipates: cmdSnap?.playerParticipates,
      commanderViewMode: cmdSnap?.viewMode,
      commanderTacticalPause: cmdSnap?.tacticalPause,
      commanderAiOrder: cmdSnap?.aiOrder,
      commanderCameraMode: cmdSnap?.cameraMode,
      commanderPlayerWalkers: cmdSnap?.playerWalkersAlive,
      commanderEnemyWalkers: cmdSnap?.enemyWalkersAlive,
      commanderPlayerTowerHp: cmdSnap?.playerTowerHp,
      commanderEnemyTowerHp: cmdSnap?.enemyTowerHp,
      commanderFinished: cmdSnap?.finished,
      commanderVictory: cmdSnap?.victory,
      commanderManeuverTelemetry: cmdSnap?.maneuverTelemetry,
    };
  },
  sim(seconds: number) {
    if (currentScreen === 'commander_battle' && commanderUi.isBattleActive()) {
      commanderUi.simBattle(seconds);
      return;
    }
    game.sim(seconds);
  },
  pause() {
    game.pause();
  },
  resume() {
    game.resume();
  },
  setDebugMode(enabled: boolean) {
    syncExecutionModeUi(enabled);
  },
  debugTeleport(x: number, z: number) {
    game.debugTeleport(x, z);
  },
  debugEject() {
    game.triggerEmergencyEject();
  },
  debugSwitchUnit() {
    game.switchControlUnit();
  },
  debugStartMission() {
    deployMission(false);
  },
  debugKillNearestEnemy() {
    game.debugKillNearestEnemy();
  },
  debugCompleteObjective() {
    game.debugCompleteObjective();
  },
  debugSetMap(mapId: MapId) {
    save.selectedMap = mapId;
    game.setMap(mapId);
  },
  debugEquipWeapon(slot: PartSlot, partId: string) {
    save.equipped[slot] = partId;
    game.setLoadout(save.equipped);
  },
  debugUnlockAllChapters() {
    save.unlockedChapter = 6;
    save.clearedChapters = CAMPAIGN_CHAPTERS.map((c) => c.mapId);
    persistSave(save);
    renderPrepScreen();
  },
  debugOpenCutscene(chapterNum = 1, mode: 'briefing' | 'epilogue' = 'briefing') {
    const ch = getChapterByNumber(chapterNum);
    save.selectedMap = ch.mapId;
    game.prepareBriefingStage(ch.mapId);
    showOverlay('cutscene');
    cutscene.start({
      chapter: ch,
      mode,
      lines: mode === 'epilogue' ? ch.epilogueSuccess : ch.preBriefing,
      finishLabel: mode === 'epilogue' ? '戦果確認' : '作戦へ出撃',
      onCameraShot: (shot) => game.setCutsceneCameraShot(shot),
      onComplete: () => {
        if (mode === 'briefing') {
          deployMission(false);
        } else {
          showOverlay('prep');
        }
      },
    });
  },
  debugOpenEnding(phase: EndingPhase = 'aftermath') {
    openEndingSequence({ fromMissionClear: true, initialPhase: phase });
  },
  debugTriggerSkill() {
    return game.triggerActiveSkill();
  },
  debugGrantPilotXp(xp = 250) {
    awardMissionXp(save.pilot, {
      cleared: true,
      chapterNum: 1,
      kills: Math.max(0, Math.round(xp / 30)),
      eliteKills: 1,
      aceKills: 0,
      intelCount: 0,
      targetsDestroyed: 0,
      leadTorsoPct: 100,
    });
    game.setPilotProfile(save.pilot);
    persistSave(save);
    updateTitleRecord();
    if (currentScreen === 'prep') renderPrepScreen();
  },
  debugDamageWingman(amount = 30) {
    game.debugDamageWingman(amount);
  },
  debugSetPartHp(part, hp) {
    game.debugSetPartHp(part, hp);
  },
  debugTriggerRadioChatter(category: string, force = true) {
    return game.debugTriggerRadioChatter(category, force);
  },
  debugSetAudioMode(mode: AudioMode) {
    applyAudioModeSetting(mode, false);
  },
  debugOpenFrontline() {
    frontlineUi.openDefaultTab();
    showOverlay('frontline');
  },
  debugStartFrontlineBattle(isBaseDefense = false) {
    deployFrontlineOperation(isBaseDefense);
  },
  debugWithdrawFrontline() {
    game.triggerFrontlineWithdrawal();
  },
  debugStartSurvival() {
    startNewSurvivalRun();
  },
  debugPickSurvivalDraft(index = 0) {
    survivalUi.pickDraftByIndex(index);
  },
  debugOpenArena() {
    showOverlay('arena');
    arenaUi.render();
  },
  debugStartArenaMatch(rank = 100) {
    const opp = getArenaPilotByRank(rank) ?? getArenaPilotByRank(100)!;
    deployArenaMatch(opp, opp.preferredMap);
  },
  debugOpenTerraform() {
    terraformUi.openDefaultTab();
    showOverlay('terraform');
  },
  debugStartTerraformMission() {
    enterTerraformFrontier();
  },
  debugOpenWarlord() {
    warlordUi.openDefault();
    showOverlay('warlord');
  },
  debugStartWarlordBattle() {
    const sampleBattle: WarlordPendingBattle = {
      id: `dbg_bat_${Date.now()}`,
      kind: 'siege',
      castleId: 'c_tekkyou',
      castleName: '鉄橋要塞',
      mapId: 'outpost',
      attackerClanId: 'kurogane',
      defenderClanId: 'koujin',
      attackerArmyId: 'dbg_army',
      playerIsAttacker: true,
      playerOfficerIds: ['off_muneyoshi', 'off_takamaru'],
      enemyOfficerIds: ['off_sajin'],
      playerTroops: 1100,
      enemyTroops: 950,
      playerMorale: 88,
      enemyMorale: 80,
      isGrandBattle: true,
      allyReinforcementTroops: 0,
    };
    warlordSave.pendingBattle = sampleBattle;
    deployWarlordBattle(sampleBattle);
  },
  debugOpenCommander() {
    commanderUi.openFormation();
    showOverlay('commander');
  },
  debugStartCommanderBattle() {
    commanderUi.openFormation();
    commanderUi.launchBattle();
  },
  debugBeginCommanderCombat() {
    commanderUi.debugBeginCombat();
  },
  debugCommanderOrderAllAssault() {
    commanderUi.debugOrderAllAssault();
  },
  debugCommanderTriggerSkill(skillId: 'overdrive' | 'smoke' | 'resupply' | 'focus_fire') {
    return commanderUi.debugTriggerSkill(skillId);
  },
  debugCommanderAddWaypoints(pts: Array<{ x: number; z: number }>) {
    commanderUi.debugAddWaypoints(pts);
  },
  debugCommanderSetAllyAi(enabled: boolean) {
    commanderUi.debugSetAllyAiControl(enabled);
  },
  debugCommanderSetCameraMode(mode: 'free' | 'follow' | 'overview') {
    commanderUi.debugSetCameraMode(mode);
  },
  debugCommanderSetPlayerParticipates(enabled: boolean, squadIndex = 0) {
    commanderUi.debugSetPlayerParticipates(enabled, squadIndex);
  },
  debugCommanderOpenCustomize(slot?: PartSlot) {
    commanderUi.debugOpenCustomizeModal(slot);
  },
  debugCommanderCloseCustomize() {
    commanderUi.debugCloseCustomizeModal();
  },
  debugCommanderEquipPart(slot: PartSlot, partId: string) {
    return commanderUi.debugEquipPlayerPart(slot, partId);
  },
  debugCommanderGetLoadout() {
    return commanderUi.debugGetPlayerLoadout();
  },
  debugCommanderTriggerPlayerSkill() {
    return commanderUi.debugTriggerPlayerSkill();
  },
  debugCommanderToggleTacticalMap() {
    commanderUi.debugToggleTacticalMap();
  },
  debugCommanderForceAiDisobey() {
    commanderUi.debugForceAiDisobey();
  },
  debugOpenEsports() {
    esportsUi.openDefaultTab();
    showOverlay('esports');
  },
  debugStartEsportsMatch(chapterNum = 1) {
    deployEsportsMatch(getEsportsChapter(chapterNum));
  },
  debugOpenEsportsDialogue(chapterNum = 1) {
    esportsUi.openDefaultTab();
    showOverlay('esports');
    esportsUi.openPreMatchDialogue(chapterNum);
  },
  debugOpenEsportsEnding() {
    esportsUi.openDefaultTab();
    showOverlay('esports');
    esportsUi.openEndingCeremony();
  },
  debugOpenEsportsWorld() {
    esportsWorldUi.openDefaultTab();
    showOverlay('esports_world');
  },
  debugStartEsportsWorldMatch(chapterNum = 1) {
    deployEsportsWorldMatch(getEsportsWorldChapter(chapterNum));
  },
  debugOpenEsportsWorldDialogue(chapterNum = 1) {
    esportsWorldUi.openDefaultTab();
    showOverlay('esports_world');
    esportsWorldUi.openPreMatchDialogue(chapterNum);
  },
  debugOpenEsportsWorldEnding() {
    esportsWorldUi.openDefaultTab();
    showOverlay('esports_world');
    esportsWorldUi.openEndingCeremony();
  },
};

game.init().then(() => {
  game.setPilotProfile(save.pilot);
  game.setLoadout(save.equipped);
  game.setWingmanPreset(save.wingmanPreset);
  game.setMap(save.selectedMap);
  const previewRes = game.getPreviewResources();
  if (previewRes) {
    hangarPreview.initModel(previewRes.playerWalkerTemplate, previewRes.rustedMetalTex);
    hangarPreview.setLoadout(save.equipped);
    arenaUi.initPreviewModel(previewRes.playerWalkerTemplate, previewRes.rustedMetalTex);
    esportsUi.initPreviewModel(previewRes.playerWalkerTemplate, previewRes.rustedMetalTex);
    esportsWorldUi.initPreviewModel(previewRes.playerWalkerTemplate, previewRes.rustedMetalTex);
    terraformUi.initPreviewModel(previewRes.playerWalkerTemplate, previewRes.rustedMetalTex);
    commanderUi.initPreviewModel(previewRes.playerWalkerTemplate, previewRes.rustedMetalTex);
  }
  updateTitleRecord();
});

loadSave().then((loaded) => {
  save = loaded;
  applyAudioModeSetting(save.audioMode ?? 'enhanced', false);
  game.setCredits(save.credits);
  game.setPilotProfile(save.pilot);
  game.setLoadout(save.equipped);
  hangarPreview.setLoadout(save.equipped);
  game.setWingmanPreset(save.wingmanPreset);
  game.setMap(save.selectedMap);
  updateTitleRecord();
  if (currentScreen === 'prep') {
    renderPrepScreen();
  }
});

loadFrontlineSave().then((loadedFl) => {
  frontlineSave = loadedFl;
  updateTitleRecord();
  if (currentScreen === 'frontline') {
    frontlineUi.render();
  }
});

loadSurvivalRecord().then((loadedSurv) => {
  survivalRecord = loadedSurv;
  updateTitleRecord();
  if (currentScreen === 'survival') {
    survivalUi.render();
  }
});

loadArenaSave().then((loadedArena) => {
  arenaSave = loadedArena;
  updateTitleRecord();
  if (currentScreen === 'arena') {
    arenaUi.render();
  }
});

loadEsportsSave().then((loadedEsp) => {
  esportsSave = loadedEsp;
  updateTitleRecord();
  if (currentScreen === 'esports') {
    esportsUi.render();
  }
});

loadEsportsWorldSave().then((loadedEspW) => {
  esportsWorldSave = loadedEspW;
  updateTitleRecord();
  if (currentScreen === 'esports_world') {
    esportsWorldUi.render();
  }
});

loadTerraformSave().then((loadedTf) => {
  terraformSave = loadedTf;
  updateTitleRecord();
  if (currentScreen === 'terraform') {
    terraformUi.render();
  }
});

loadWarlordSave().then((loadedWl) => {
  warlordSave = loadedWl;
  updateTitleRecord();
  if (currentScreen === 'warlord') {
    warlordUi.render();
  }
});

loadCommanderSave().then((loadedCmd) => {
  commanderSave = loadedCmd;
  updateTitleRecord();
  if (currentScreen === 'commander') {
    commanderUi.renderFormation();
  }
});

registerAutoSave(() => save);

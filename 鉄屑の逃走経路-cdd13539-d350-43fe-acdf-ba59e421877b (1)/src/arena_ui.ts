import * as THREE from 'three';
import {
  ArenaSave,
  buyArenaPart,
  equipArenaPart,
  getArenaOwnedCount,
  getArenaSellableCount,
  sellArenaPart,
} from './arena.js';
import {
  ARENA_PILOT_ROSTER,
  ARENA_TIERS,
  ArenaPilotSpec,
  ArenaTierId,
  ensureArenaPilotsRegistered,
  getArenaPilotByRank,
  getTierInfo,
} from './arena_pilots.js';
import {
  ARENA_DURABILITY_SCALE,
  ARENA_PERSONA_PROFILES,
  ARENA_RANK_SKILL_TUNING,
} from './arena_ai.js';
import {
  ArenaBatchSummary,
  runArenaBatchSimulation,
  runArenaBenchmarkSuite,
} from './arena_sim.js';
import {
  LoadoutTier,
  TEST_PLAYER_PERSONA_LIST,
  TestPlayerPersonaId,
} from './arena_test_personas.js';
import {
  CATEGORY_LABELS,
  computeWalkerStats,
  getPartById,
  getPartsForSlot,
  getShopParts,
  LOCOMOTION_LABELS,
  PART_SLOTS,
  PartCategory,
  PartSlot,
} from './parts.js';
import {
  computePilotBonuses,
  getPilotRankTitle,
  getSpentSkillPoints,
  getXpForNextLevel,
  investPilotSkill,
  PILOT_MAX_LEVEL,
  PILOT_SKILLS,
  PILOT_TRAITS,
  refundPilotSkill,
  resetPilotSkills,
} from './pilot.js';
import { MAP_SCENARIOS, MapId } from './types.js';
import { renderPortraitHtml } from './portraits.js';
import { renderPartIconHtml } from './mech_visuals.js';
import { HangarCameraPreset, HangarPreview } from './hangar_preview.js';

export interface ArenaUiCallbacks {
  getSave: () => ArenaSave;
  persist: () => void;
  onStartDuel: (opponent: ArenaPilotSpec, mapId: MapId) => void;
  onReturnTitle: () => void;
  onPreviewBgm: (opponent: ArenaPilotSpec) => void;
  onStopPreviewBgm: () => void;
  onPreviewVoice: (opponent: ArenaPilotSpec) => void;
  playClick: () => void;
  playPurchase: () => void;
  playAlarm: () => void;
}

type ArenaTab = 'roster' | 'hangar' | 'shop' | 'pilot' | 'sim';
type TierFilter = 'all' | ArenaTierId;
type ShopFilter = 'all' | PartCategory;
type SimLoadoutChoice = 'auto' | LoadoutTier | 'equipped';

export class ArenaUiController {
  private cb: ArenaUiCallbacks;
  private activeTab: ArenaTab = 'roster';
  private tierFilter: TierFilter = 'all';
  private onlyUndefeated = false;
  private searchQuery = '';
  private activeHangarSlot: PartSlot = 'weaponR';
  private activeShopFilter: ShopFilter = 'all';
  private preview: HangarPreview | null = null;
  private previewVisible = false;
  private toastTimer: number | null = null;
  private previewingBgmId: string | null = null;
  private simPlayerPersonaId: TestPlayerPersonaId = 'balanced_mid';
  private simLoadoutChoice: SimLoadoutChoice = 'auto';
  private simOpponentRank = 50;
  private simMatches = 10;
  private simResults: ArenaBatchSummary[] = [];
  private simSelectedIdx = 0;

  constructor(callbacks: ArenaUiCallbacks) {
    this.cb = callbacks;
    ensureArenaPilotsRegistered();
    this.bindStaticControls();
  }

  public initPreviewModel(playerWalkerTemplate: THREE.Group, rustedMetalTex: THREE.Texture | null): void {
    const canvas = document.getElementById('arena-3d-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    if (!this.preview) {
      this.preview = new HangarPreview(canvas);
    }
    this.preview.initModel(playerWalkerTemplate, rustedMetalTex);
    this.syncPreviewVisual();
  }

  public setVisible(visible: boolean): void {
    this.previewVisible = visible;
    if (!visible) {
      this.previewingBgmId = null;
      this.cb.onStopPreviewBgm();
    }
    this.preview?.setVisible(visible && (this.activeTab === 'roster' || this.activeTab === 'hangar'));
    if (visible) {
      this.render();
    }
  }

  private bindStaticControls(): void {
    document.querySelectorAll<HTMLButtonElement>('.arena-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.arenaTab as ArenaTab | undefined;
        if (!tab) return;
        this.cb.playClick();
        this.activeTab = tab;
        if (tab !== 'roster' && this.previewingBgmId) {
          this.previewingBgmId = null;
          this.cb.onStopPreviewBgm();
        }
        this.render();
      });
    });

    document.getElementById('arena-btn-back-title')?.addEventListener('click', () => {
      this.cb.playClick();
      this.previewingBgmId = null;
      this.cb.onStopPreviewBgm();
      this.cb.onReturnTitle();
    });

    document.querySelectorAll<HTMLButtonElement>('.arena-vp-btn[data-arena-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.playClick();
        const preset = btn.dataset.arenaCam as HangarCameraPreset | undefined;
        if (!preset || !this.preview) return;
        document.querySelectorAll<HTMLButtonElement>('.arena-vp-btn[data-arena-cam]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.preview.setCameraPreset(preset);
      });
    });
  }

  public showToast(msg: string, isError = false): void {
    const el = document.getElementById('arena-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `surv-toast show${isError ? ' err' : ''}`;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.className = 'surv-toast';
    }, 3200);
  }

  private getSelectedOpponent(): ArenaPilotSpec {
    const save = this.cb.getSave();
    return getArenaPilotByRank(save.selectedRank) ?? ARENA_PILOT_ROSTER[ARENA_PILOT_ROSTER.length - 1];
  }

  private syncPreviewVisual(): void {
    if (!this.preview) return;
    const show3d = this.previewVisible && (this.activeTab === 'roster' || this.activeTab === 'hangar');
    this.preview.setVisible(show3d);
    const vpWrap = document.getElementById('arena-3d-wrap');
    if (vpWrap) {
      vpWrap.classList.toggle('hidden', !show3d);
    }
    if (!show3d) return;

    const save = this.cb.getSave();
    const badge = document.getElementById('arena-vp-badge');
    if (this.activeTab === 'roster') {
      const opp = this.getSelectedOpponent();
      this.preview.setCustomTint({
        armorTint: opp.armorTint,
        accentTint: opp.accentTint,
        visorColor: opp.visorColor,
      });
      this.preview.setLoadout(opp.loadout);
      if (badge) {
        badge.textContent = `RANK #${String(opp.rank).padStart(3, '0')} // ${opp.mechName}`;
      }
    } else {
      this.preview.setCustomTint(null);
      this.preview.setLoadout(save.equipped);
      if (badge) {
        badge.textContent = `自機プレビュー // CHALLENGER-01`;
      }
    }
  }

  public render(): void {
    const save = this.cb.getSave();
    const elCr = document.getElementById('arena-credits');
    const elDef = document.getElementById('arena-defeated-count');
    const elRec = document.getElementById('arena-record-wl');
    const elLv = document.getElementById('arena-pilot-lv');
    if (elCr) elCr.textContent = `${save.credits.toLocaleString()} CR`;
    if (elDef) elDef.textContent = `${save.defeatedIds.length} / 100名`;
    if (elRec) elRec.textContent = `${save.wins}勝 ${save.losses}敗`;
    if (elLv) elLv.textContent = save.pilot.sp > 0 ? `LV.${save.pilot.level} (SP ${save.pilot.sp})` : `LV.${save.pilot.level}`;

    // Report banner if returning from a match
    const elBanner = document.getElementById('arena-last-report');
    if (elBanner) {
      if (save.lastReport) {
        const r = save.lastReport;
        elBanner.className = `arena-report-banner ${r.won ? 'win' : 'lose'}`;
        elBanner.innerHTML = `
          <div>
            <strong>${r.won ? '★ 決闘勝利！' : '▼ 決闘敗北'}</strong>
            RANK #${String(r.opponentRank).padStart(3, '0')} ${r.opponentName}（${r.opponentMechName}）
            ${r.firstClear ? '<span class="arena-pill gold">初撃破ボーナス</span>' : ''}
            ／ 獲得賞金: <strong>+${r.prizeCredits.toLocaleString()} CR</strong>
            ／ 経験値: +${r.xpResult.totalXp} XP
            ${r.xpResult.levelsGained > 0 ? `<span class="arena-pill cyan">LV UP! SP +${r.xpResult.spGained}</span>` : ''}
          </div>
          <button type="button" id="arena-dismiss-report" class="btn-part">閉じる</button>
        `;
        elBanner.querySelector('#arena-dismiss-report')?.addEventListener('click', () => {
          this.cb.playClick();
          save.lastReport = null;
          this.cb.persist();
          this.render();
        });
      } else {
        elBanner.className = 'arena-report-banner hidden';
        elBanner.innerHTML = '';
      }
    }

    document.querySelectorAll<HTMLButtonElement>('.arena-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.arenaTab === this.activeTab);
    });

    const elBody = document.getElementById('arena-tab-body');
    if (!elBody) return;

    if (this.activeTab === 'roster') {
      this.renderRosterTab(elBody);
    } else if (this.activeTab === 'hangar') {
      this.renderHangarTab(elBody);
    } else if (this.activeTab === 'shop') {
      this.renderShopTab(elBody);
    } else if (this.activeTab === 'sim') {
      this.renderSimTab(elBody);
    } else {
      this.renderPilotTab(elBody);
    }

    this.syncPreviewVisual();
  }

  private renderRosterTab(container: HTMLElement): void {
    const save = this.cb.getSave();
    const opp = this.getSelectedOpponent();
    const tierInfo = getTierInfo(opp.tier);
    const isDefeated = save.defeatedIds.includes(opp.id);
    const winCount = save.winCounts[opp.id] ?? 0;
    const oppStats = computeWalkerStats(opp.loadout);

    const filtered = ARENA_PILOT_ROSTER.filter((p) => {
      if (this.tierFilter !== 'all' && p.tier !== this.tierFilter) return false;
      if (this.onlyUndefeated && save.defeatedIds.includes(p.id)) return false;
      if (this.searchQuery.trim()) {
        const q = this.searchQuery.trim().toLowerCase();
        const hay = `${p.rank} ${p.name} ${p.callsign} ${p.mechName} ${p.faction} ${p.bgmTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => b.rank - a.rank); // Rank 100 (easiest) at top, climbing toward Rank 1!

    const tierButtonsHtml = [
      `<button type="button" class="arena-tier-btn${this.tierFilter === 'all' ? ' active' : ''}" data-tier="all">全100名</button>`,
      ...ARENA_TIERS.slice()
        .reverse()
        .map(
          (t) =>
            `<button type="button" class="arena-tier-btn${this.tierFilter === t.id ? ' active' : ''}" data-tier="${t.id}" style="--tier-col:${t.accentColor};">${t.id}:${t.minRank}-${t.maxRank}</button>`
        ),
    ].join('');

    const listHtml = filtered
      .map((p) => {
        const sel = p.rank === opp.rank;
        const cleared = save.defeatedIds.includes(p.id);
        const tInfo = getTierInfo(p.tier);
        const pPersona = ARENA_PERSONA_PROFILES[p.personaId];
        return `
          <button type="button" class="arena-pilot-row${sel ? ' selected' : ''}${cleared ? ' cleared' : ''}" data-rank="${p.rank}">
            <span class="arena-rank-num" style="color:${tInfo.accentColor};">#${String(p.rank).padStart(3, '0')}</span>
            <div class="arena-row-main">
              <div class="arena-row-name">${p.name} <span class="arena-row-callsign">「${p.callsign}」</span></div>
              <div class="arena-row-sub">${p.mechName} ／ <span style="color:${pPersona.accentColor};">[${pPersona.shortTagJa}]</span> ／ ♪ ${p.bgmTitle}</div>
            </div>
            <div class="arena-row-right">
              <span class="arena-row-prize">${p.prizeCredits.toLocaleString()} CR</span>
              ${cleared ? '<span class="arena-pill green">撃破済</span>' : `<span class="arena-pill" style="border-color:${tInfo.accentColor};color:${tInfo.accentColor};">${p.tier}級</span>`}
            </div>
          </button>
        `;
      })
      .join('');

    const oppPersona = ARENA_PERSONA_PROFILES[opp.personaId];
    const mapSelectOpts = [
      `<option value="auto"${save.selectedMap === 'auto' ? ' selected' : ''}>自動（相手の得意戦区: ${MAP_SCENARIOS.find((m) => m.id === opp.preferredMap)?.name ?? opp.preferredMap}）</option>`,
      ...MAP_SCENARIOS.map(
        (m) => `<option value="${m.id}"${save.selectedMap === m.id ? ' selected' : ''}>${m.name}</option>`
      ),
    ].join('');

    const isBgmPlaying = this.previewingBgmId === opp.id;

    container.innerHTML = `
      <div class="arena-roster-layout">
        <div class="arena-list-col">
          <div class="arena-filter-bar">
            <div class="arena-tier-row">${tierButtonsHtml}</div>
            <div class="arena-search-row">
              <input type="text" id="arena-search-input" class="arena-search-input" placeholder="名前・機体・曲名で検索..." value="${this.searchQuery.replace(/"/g, '&quot;')}" />
              <label class="arena-check-lbl">
                <input type="checkbox" id="arena-undefeated-chk"${this.onlyUndefeated ? ' checked' : ''} />
                未撃破のみ (${100 - save.defeatedIds.length})
              </label>
            </div>
          </div>
          <div class="arena-pilot-list" id="arena-pilot-list">${listHtml || '<div class="arena-empty">該当するパイロットがいません。</div>'}</div>
        </div>

        <div class="arena-dossier-col">
          <div class="arena-dossier-scroll">
            <div class="arena-dossier-head">
              ${renderPortraitHtml(opp.portraitId, 'lg')}
              <div class="arena-dossier-id">
                <div class="arena-dossier-rank" style="color:${tierInfo.accentColor};">
                  RANK #${String(opp.rank).padStart(3, '0')} // ${tierInfo.label}
                  <span class="arena-pill" style="border-color:${oppPersona.accentColor};color:${oppPersona.accentColor};">AI戦術: ${oppPersona.nameJa}</span>
                  ${isDefeated ? `<span class="arena-pill green">撃破済 (${winCount}勝)</span>` : '<span class="arena-pill gold">初撃破賞金 100%</span>'}
                </div>
                <div class="arena-dossier-name">${opp.name} <span>【${opp.callsign}】</span></div>
                <div class="arena-dossier-meta">${opp.faction} ／ LV.${opp.pilotLevel} ／ 音声プロファイル: ${opp.voiceProfile.tts.voice} (ja-JP)</div>
                <div class="arena-dossier-bgm">
                  <span>♪ 専用BGM: <strong>「${opp.bgmTitle}」</strong> (${opp.bgmGenre})</span>
                  <div class="arena-preview-btns">
                    <button type="button" id="arena-btn-bgm" class="btn-part${isBgmPlaying ? ' equip' : ''}">${isBgmPlaying ? '■ BGM停止' : '▶ BGM試聴'}</button>
                    <button type="button" id="arena-btn-voice" class="btn-part">🎙 ボイス試聴</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="arena-dossier-bio">${opp.bio}<br /><span style="color:${oppPersona.accentColor};">■ 戦術傾向【${oppPersona.nameJa}】:</span> ${oppPersona.descriptionJa}</div>
            <div class="arena-dossier-quote">${opp.introLine}</div>

            <div class="arena-mech-card">
              <div class="arena-mech-title">搭乗機: <strong>${opp.mechName}</strong> (${opp.mechClass} / ${LOCOMOTION_LABELS[oppStats.locomotion]})</div>
              <div class="arena-mech-parts-grid">
                <span>右手: <strong>${oppStats.weaponR.name}</strong></span>
                <span>左手: <strong>${oppStats.weaponL.name}</strong></span>
                <span>肩部: <strong>${oppStats.shoulder.name}</strong></span>
                <span>背面: <strong>${oppStats.pack.name}</strong></span>
                <span>頭部: <strong>${oppStats.head.name}</strong></span>
                <span>胴体: <strong>${oppStats.torso.name}</strong></span>
                <span>両腕: <strong>${oppStats.arms.name}</strong></span>
                <span>脚部: <strong>${oppStats.legs.name}</strong></span>
              </div>
            </div>
          </div>

          <div class="arena-duel-bar">
            <div class="arena-duel-meta">
              <label for="arena-map-select">決闘場環境:</label>
              <select id="arena-map-select" class="arena-map-select">${mapSelectOpts}</select>
              <div class="arena-prize-readout">
                <span class="arena-pill cyan">1対1決闘（僚機なし）</span>
                勝利賞金: <strong>${(isDefeated ? Math.round(opp.prizeCredits * 0.55) : opp.prizeCredits).toLocaleString()} CR</strong>
                ${isDefeated ? '（再戦報酬）' : '（初撃破フル賞金）'}
              </div>
            </div>
            <button type="button" id="arena-btn-start-duel" class="btn-primary arena-start-duel-btn">
              決闘開始 ▶ RANK #${String(opp.rank).padStart(3, '0')} に挑む
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('.arena-tier-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.playClick();
        this.tierFilter = (btn.dataset.tier as TierFilter) ?? 'all';
        this.render();
      });
    });

    const searchInput = container.querySelector<HTMLInputElement>('#arena-search-input');
    searchInput?.addEventListener('input', () => {
      this.searchQuery = searchInput.value;
      this.render();
      const restored = document.getElementById('arena-search-input') as HTMLInputElement | null;
      if (restored) {
        restored.focus();
        restored.setSelectionRange(restored.value.length, restored.value.length);
      }
    });

    container.querySelector<HTMLInputElement>('#arena-undefeated-chk')?.addEventListener('change', (e) => {
      this.cb.playClick();
      this.onlyUndefeated = (e.target as HTMLInputElement).checked;
      this.render();
    });

    container.querySelectorAll<HTMLButtonElement>('.arena-pilot-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = Number(btn.dataset.rank);
        if (!Number.isFinite(r)) return;
        this.cb.playClick();
        save.selectedRank = r;
        this.cb.persist();
        if (this.previewingBgmId) {
          const nextOpp = this.getSelectedOpponent();
          this.previewingBgmId = nextOpp.id;
          this.cb.onPreviewBgm(nextOpp);
        }
        this.render();
      });
    });

    container.querySelector('#arena-btn-bgm')?.addEventListener('click', () => {
      this.cb.playClick();
      if (this.previewingBgmId === opp.id) {
        this.previewingBgmId = null;
        this.cb.onStopPreviewBgm();
      } else {
        this.previewingBgmId = opp.id;
        this.cb.onPreviewBgm(opp);
        this.showToast(`♪ 試聴中: 「${opp.bgmTitle}」 (${opp.name})`);
      }
      this.render();
    });

    container.querySelector('#arena-btn-voice')?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onPreviewVoice(opp);
      this.showToast(`🎙 ${opp.name}: ${opp.introLine}`);
    });

    container.querySelector<HTMLSelectElement>('#arena-map-select')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as MapId | 'auto';
      save.selectedMap = val;
      this.cb.persist();
    });

    container.querySelector('#arena-btn-start-duel')?.addEventListener('click', () => {
      this.cb.playClick();
      this.previewingBgmId = null;
      const mapId: MapId = save.selectedMap === 'auto' ? opp.preferredMap : save.selectedMap;
      this.cb.onStartDuel(opp, mapId);
    });
  }

  private renderHangarTab(container: HTMLElement): void {
    const save = this.cb.getSave();
    const st = computeWalkerStats(save.equipped, save.pilot);

    const slotBtns = PART_SLOTS.map((s) => {
      const cur = getPartById(save.equipped[s.slot]);
      const active = this.activeHangarSlot === s.slot;
      return `
        <button type="button" class="arena-slot-btn${active ? ' active' : ''}" data-slot="${s.slot}">
          <span class="arena-slot-lbl">${s.label}</span>
          <strong>${cur?.name ?? '—'}</strong>
        </button>
      `;
    }).join('');

    const slotParts = getPartsForSlot(this.activeHangarSlot).filter((p) => getArenaOwnedCount(save, p.id) > 0);
    const partsHtml = slotParts
      .map((p) => {
        const equippedHere = save.equipped[this.activeHangarSlot] === p.id;
        const owned = getArenaOwnedCount(save, p.id);
        return `
          <div class="arena-part-card${equippedHere ? ' equipped' : ''}">
            <div class="arena-part-top">
              ${renderPartIconHtml(p)}
              <div class="arena-part-info">
                <div class="arena-part-name">${p.name} <span class="arena-owned-tag">所持:${owned}</span></div>
                <div class="arena-part-stats">${p.statsSummary}</div>
              </div>
              <button type="button" class="btn-part${equippedHere ? '' : ' equip'} arena-equip-btn" data-part-id="${p.id}"${equippedHere ? ' disabled' : ''}>
                ${equippedHere ? '装備中' : '換装'}
              </button>
            </div>
            <div class="arena-part-desc">${p.description}</div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="arena-hangar-layout">
        <div class="arena-stats-strip">
          <span>駆動: <strong>${LOCOMOTION_LABELS[st.locomotion]}</strong></span>
          <span>総重量: <strong>${st.weight}t</strong></span>
          <span>機動速度: <strong>${Math.round(st.speedMult * 100)}%</strong></span>
          <span>総合防御: <strong>${st.totalDefense}</strong></span>
          <span>火力倍率: <strong>${Math.round(st.damageMult * 100)}%</strong></span>
          <span>特殊スキル[X]: <strong style="color:${st.activeSkill.accentColor};">${st.activeSkill.icon} ${st.activeSkill.name}</strong></span>
        </div>
        <div class="arena-hangar-cols">
          <div class="arena-slot-list">${slotBtns}</div>
          <div class="arena-part-list">${partsHtml || '<div class="arena-empty">保有パーツがありません。ショップで購入してください。</div>'}</div>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('.arena-slot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.playClick();
        this.activeHangarSlot = (btn.dataset.slot as PartSlot) ?? 'weaponR';
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('.arena-equip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.partId;
        if (!pid) return;
        if (equipArenaPart(save, this.activeHangarSlot, pid)) {
          this.cb.playClick();
          this.cb.persist();
          this.showToast(`換装完了: ${getPartById(pid)?.name ?? pid}`);
          this.render();
        }
      });
    });
  }

  private renderShopTab(container: HTMLElement): void {
    const save = this.cb.getSave();
    const cats: Array<{ id: ShopFilter; label: string }> = [
      { id: 'all', label: '全パーツ' },
      { id: 'hand_weapon', label: CATEGORY_LABELS.hand_weapon },
      { id: 'shoulder', label: CATEGORY_LABELS.shoulder },
      { id: 'pack', label: CATEGORY_LABELS.pack },
      { id: 'head', label: CATEGORY_LABELS.head },
      { id: 'torso', label: CATEGORY_LABELS.torso },
      { id: 'arms', label: CATEGORY_LABELS.arms },
      { id: 'legs', label: CATEGORY_LABELS.legs },
    ];

    const allShop = getShopParts().filter((p) => p.category !== 'salvage');
    const filtered = this.activeShopFilter === 'all' ? allShop : allShop.filter((p) => p.category === this.activeShopFilter);

    const filterHtml = cats
      .map(
        (c) =>
          `<button type="button" class="arena-tier-btn${this.activeShopFilter === c.id ? ' active' : ''}" data-shop-cat="${c.id}">${c.label}</button>`
      )
      .join('');

    const cardsHtml = filtered
      .map((p) => {
        const owned = getArenaOwnedCount(save, p.id);
        const sellable = getArenaSellableCount(save, p.id);
        const canBuy = save.credits >= p.buyPrice;
        return `
          <div class="arena-part-card">
            <div class="arena-part-top">
              ${renderPartIconHtml(p)}
              <div class="arena-part-info">
                <div class="arena-part-name">
                  ${p.name}
                  <span class="arena-cat-tag">${CATEGORY_LABELS[p.category]}</span>
                  ${owned > 0 ? `<span class="arena-owned-tag">所持:${owned}</span>` : ''}
                </div>
                <div class="arena-part-stats">${p.statsSummary}</div>
              </div>
              <div class="arena-shop-actions">
                <button type="button" class="btn-part equip arena-buy-btn" data-part-id="${p.id}"${canBuy ? '' : ' disabled'}>
                  購入 ${p.buyPrice.toLocaleString()} CR
                </button>
                ${
                  sellable > 0
                    ? `<button type="button" class="btn-part arena-sell-btn" data-part-id="${p.id}">売却 +${p.sellPrice.toLocaleString()}</button>`
                    : ''
                }
              </div>
            </div>
            <div class="arena-part-desc">${p.description}</div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="arena-shop-wrap">
        <div class="arena-shop-head">
          <div class="arena-tier-row">${filterHtml}</div>
          <div class="arena-shop-count">販売中: ${filtered.length}種 ／ 所持資金: <strong>${save.credits.toLocaleString()} CR</strong></div>
        </div>
        <div class="arena-shop-grid">${cardsHtml}</div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-shop-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.playClick();
        this.activeShopFilter = (btn.dataset.shopCat as ShopFilter) ?? 'all';
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('.arena-buy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = getPartById(btn.dataset.partId ?? '');
        if (!p) return;
        if (buyArenaPart(save, p)) {
          this.cb.playPurchase();
          this.cb.persist();
          this.showToast(`購入完了: ${p.name}（格納庫で換装できます）`);
          this.render();
        } else {
          this.cb.playAlarm();
          this.showToast('クレジットが不足しています', true);
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>('.arena-sell-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = getPartById(btn.dataset.partId ?? '');
        if (!p) return;
        if (sellArenaPart(save, p)) {
          this.cb.playPurchase();
          this.cb.persist();
          this.showToast(`売却完了: ${p.name} (+${p.sellPrice.toLocaleString()} CR)`);
          this.render();
        } else {
          this.cb.playAlarm();
        }
      });
    });
  }

  private renderPilotTab(container: HTMLElement): void {
    const save = this.cb.getSave();
    const p = save.pilot;
    const nextXp = getXpForNextLevel(p.level);
    const spent = getSpentSkillPoints(p.skills);
    const bonuses = computePilotBonuses(p);

    const skillsHtml = PILOT_SKILLS.map((sk) => {
      const rank = p.skills[sk.id] ?? 0;
      return `
        <div class="arena-skill-row">
          <div>
            <strong>${sk.name}</strong> <span class="arena-owned-tag">LV.${rank} / ${sk.maxLevel}</span>
            <div class="arena-part-desc">${sk.shortDesc} (${sk.formatBonus(rank)})</div>
          </div>
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn-part arena-sk-sub" data-sk="${sk.id}"${rank <= 0 ? ' disabled' : ''}>-1</button>
            <button type="button" class="btn-part equip arena-sk-add" data-sk="${sk.id}"${p.sp <= 0 || rank >= sk.maxLevel ? ' disabled' : ''}>+1</button>
          </div>
        </div>
      `;
    }).join('');

    const traitsHtml = PILOT_TRAITS.map((tr) => {
      const sel = p.trait === tr.id;
      return `
        <button type="button" class="arena-trait-card${sel ? ' selected' : ''}" data-trait="${tr.id}">
          <div class="arena-part-name">${tr.name} ${sel ? '<span class="arena-pill green">適用中</span>' : ''}</div>
          <div class="arena-part-desc">${tr.description}</div>
          <div class="arena-part-stats">${tr.prosText} ／ ${tr.consText}</div>
        </button>
      `;
    }).join('');

    container.innerHTML = `
      <div class="arena-pilot-wrap">
        <div class="arena-stats-strip">
          <span>階級: <strong>${getPilotRankTitle(p.level)}</strong></span>
          <span>LV: <strong>${p.level} / ${PILOT_MAX_LEVEL}</strong></span>
          <span>XP: <strong>${p.xp} / ${nextXp}</strong></span>
          <span>残SP: <strong style="color:var(--crt-amber-hi);">${p.sp}</strong> (使用済: ${spent})</span>
          <span>火力+${Math.round((bonuses.rangedDamageMult - 1) * 100)}% / 機動+${Math.round((bonuses.moveSpeedMult - 1) * 100)}%</span>
          <button type="button" id="arena-pilot-reset" class="btn-part"${spent <= 0 ? ' disabled' : ''}>SPリセット</button>
        </div>
        <div class="arena-pilot-cols">
          <div class="arena-skill-list">${skillsHtml}</div>
          <div class="arena-trait-grid">${traitsHtml}</div>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('.arena-sk-add').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sk as keyof typeof p.skills;
        if (investPilotSkill(p, id)) {
          this.cb.playClick();
          this.cb.persist();
          this.render();
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>('.arena-sk-sub').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sk as keyof typeof p.skills;
        if (refundPilotSkill(p, id)) {
          this.cb.playClick();
          this.cb.persist();
          this.render();
        }
      });
    });

    container.querySelector('#arena-pilot-reset')?.addEventListener('click', () => {
      this.cb.playClick();
      resetPilotSkills(p);
      this.cb.persist();
      this.render();
    });

    container.querySelectorAll<HTMLButtonElement>('.arena-trait-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.trait as typeof p.trait;
        if (!tid) return;
        this.cb.playClick();
        p.trait = tid;
        this.cb.persist();
        this.render();
      });
    });
  }

  private renderSimTab(container: HTMLElement): void {
    const save = this.cb.getSave();
    const personaOpts = TEST_PLAYER_PERSONA_LIST.map(
      (tp) =>
        `<option value="${tp.id}"${this.simPlayerPersonaId === tp.id ? ' selected' : ''}>${tp.nameJa}（${tp.descriptionJa.slice(0, 22)}…）</option>`
    ).join('');

    const tierOpts = [
      { id: 'auto', label: 'ランク相応（自動）' },
      { id: 'starter', label: '初期装備 (Starter)' },
      { id: 'mid', label: '中級装備 (Mid)' },
      { id: 'high', label: '上級装備 (High)' },
      { id: 'equipped', label: '現在の格納庫装備を使用' },
    ]
      .map((o) => `<option value="${o.id}"${this.simLoadoutChoice === o.id ? ' selected' : ''}>${o.label}</option>`)
      .join('');

    const oppOpts = ARENA_PILOT_ROSTER.slice()
      .sort((a, b) => b.rank - a.rank)
      .map((op) => {
        const pTag = ARENA_PERSONA_PROFILES[op.personaId].shortTagJa;
        return `<option value="${op.rank}"${this.simOpponentRank === op.rank ? ' selected' : ''}>#${String(op.rank).padStart(3, '0')} ${op.name} [${pTag}] (${op.mechName})</option>`;
      })
      .join('');

    const matchOpts = [5, 10, 20]
      .map((n) => `<option value="${n}"${this.simMatches === n ? ' selected' : ''}>${n}戦</option>`)
      .join('');

    const selectedSummary = this.simResults[this.simSelectedIdx] ?? null;

    const rowsHtml = this.simResults
      .map((r, idx) => {
        const winColor =
          r.winRatePct >= 65 ? '#9be885' : r.winRatePct >= 35 ? '#ffca4b' : '#ff6b72';
        const pCol = ARENA_PERSONA_PROFILES[r.opponentPersonaId].accentColor;
        return `
          <tr class="arena-sim-row${idx === this.simSelectedIdx ? ' selected' : ''}" data-sim-idx="${idx}">
            <td>#${String(r.opponentRank).padStart(3, '0')} ${r.opponentName}</td>
            <td style="color:${pCol};">${r.opponentPersonaName}</td>
            <td>${r.playerPersonaName} (${r.loadoutTier})</td>
            <td style="color:${winColor};font-weight:700;">${r.winRatePct.toFixed(1)}% (${r.playerWins}/${r.matches})</td>
            <td>${r.avgDurationSec.toFixed(1)}秒</td>
            <td>${Math.round(r.avgPlayerTorsoPct)}% / ${Math.round(r.avgOpponentTorsoPct)}%</td>
            <td>${r.playerOverheatAvg.toFixed(1)} / ${r.opponentOverheatAvg.toFixed(1)}</td>
            <td>自:${r.playerLimbBreakPct.head}/${r.playerLimbBreakPct.arms}/${r.playerLimbBreakPct.legs}% 敵:${r.opponentLimbBreakPct.head}/${r.opponentLimbBreakPct.arms}/${r.opponentLimbBreakPct.legs}%</td>
          </tr>
        `;
      })
      .join('');

    const logHtml = selectedSummary
      ? selectedSummary.sampleLog.map((line) => `<div>${line}</div>`).join('')
      : '<div class="arena-empty">「個別模擬戦」または「代表ランク一括検証」を実行すると、結果一覧と決闘ログが表示されます。</div>';

    const T = ARENA_RANK_SKILL_TUNING;
    container.innerHTML = `
      <div class="arena-sim-layout">
        <div class="arena-sim-controls">
          <label class="arena-sim-field">
            テストプレイヤー・ペルソナ
            <select id="arena-sim-persona">${personaOpts}</select>
          </label>
          <label class="arena-sim-field">
            試験機装備ティア
            <select id="arena-sim-tier">${tierOpts}</select>
          </label>
          <label class="arena-sim-field">
            対戦相手ランク
            <select id="arena-sim-opp">${oppOpts}</select>
          </label>
          <label class="arena-sim-field">
            試行回数
            <select id="arena-sim-matches">${matchOpts}</select>
          </label>
          <div class="arena-sim-actions">
            <button type="button" id="arena-sim-run-one" class="btn-primary">個別模擬戦を実行 ▶</button>
            <button type="button" id="arena-sim-run-suite" class="btn-secondary">代表ランク一括検証 (#95/#50/#20/#1 × 全4型)</button>
          </div>
        </div>

        <div class="arena-sim-params">
          <span>■ プレイヤー同等ルール適用中（パーツ基準HP・5属性防御・弾倉/リロード・熱量/OH・部位破壊ペナルティ）</span>
          <span>耐久倍率: <strong>${ARENA_DURABILITY_SCALE.toFixed(1)}x</strong></span>
          <span>反応速度(R100→R1): <strong>${T.reactionDelayLow}s → ${T.reactionDelayHigh}s</strong></span>
          <span>偏差精度: <strong>${Math.round(T.leadAccLow * 100)}% → ${Math.round(T.leadAccHigh * 100)}%</strong></span>
          <span>照準ブレ: <strong>${T.aimJitterLow} → ${T.aimJitterHigh} rad</strong></span>
          <span>ショットダッシュ回避率: <strong>${Math.round(T.shotDashLow * 100)}% → ${Math.round(T.shotDashHigh * 100)}%</strong></span>
        </div>

        <div class="arena-sim-split">
          <div class="arena-sim-table-wrap">
            ${
              this.simResults.length > 0
                ? `<table class="arena-sim-table">
                    <thead>
                      <tr>
                        <th>対戦相手</th>
                        <th>AI戦術ペルソナ</th>
                        <th>試験プレイヤー型</th>
                        <th>勝率 (勝/戦)</th>
                        <th>平均時間</th>
                        <th>残胴体(自/敵)</th>
                        <th>OH回数(自/敵)</th>
                        <th>部位破壊率(頭/腕/脚)</th>
                      </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                  </table>`
                : '<div class="arena-empty" style="padding:24px;">上のコントロールから模擬戦を実行してください。実戦と同一のパーツ計算・アリーナ地形・熱量/部位破壊ロジックで高速シミュレーションを行います。</div>'
            }
          </div>
          <div class="arena-sim-log-wrap">
            <div style="font-size:12px;color:#f0b252;margin-bottom:6px;font-weight:700;">
              詳細決闘ログ ${selectedSummary ? `(サンプル1戦目: #${String(selectedSummary.opponentRank).padStart(3, '0')} ${selectedSummary.opponentName} vs ${selectedSummary.playerPersonaName})` : ''}
            </div>
            <div class="arena-sim-log-list">${logHtml}</div>
          </div>
        </div>
      </div>
    `;

    container.querySelector<HTMLSelectElement>('#arena-sim-persona')?.addEventListener('change', (e) => {
      this.simPlayerPersonaId = (e.target as HTMLSelectElement).value as TestPlayerPersonaId;
    });
    container.querySelector<HTMLSelectElement>('#arena-sim-tier')?.addEventListener('change', (e) => {
      this.simLoadoutChoice = (e.target as HTMLSelectElement).value as SimLoadoutChoice;
    });
    container.querySelector<HTMLSelectElement>('#arena-sim-opp')?.addEventListener('change', (e) => {
      this.simOpponentRank = Number((e.target as HTMLSelectElement).value) || 50;
    });
    container.querySelector<HTMLSelectElement>('#arena-sim-matches')?.addEventListener('change', (e) => {
      this.simMatches = Number((e.target as HTMLSelectElement).value) || 10;
    });

    container.querySelector('#arena-sim-run-one')?.addEventListener('click', () => {
      this.cb.playClick();
      const summary = runArenaBatchSimulation({
        playerPersonaId: this.simPlayerPersonaId,
        opponentRank: this.simOpponentRank,
        matches: this.simMatches,
        loadoutTier:
          this.simLoadoutChoice === 'auto' || this.simLoadoutChoice === 'equipped'
            ? undefined
            : this.simLoadoutChoice,
        customPlayerLoadout: this.simLoadoutChoice === 'equipped' ? save.equipped : undefined,
      });
      this.simResults = [summary, ...this.simResults.slice(0, 19)];
      this.simSelectedIdx = 0;
      this.showToast(
        `模擬戦完了: 勝率 ${summary.winRatePct.toFixed(1)}% / 平均 ${summary.avgDurationSec.toFixed(1)}秒`
      );
      this.render();
    });

    container.querySelector('#arena-sim-run-suite')?.addEventListener('click', () => {
      this.cb.playClick();
      this.simResults = runArenaBenchmarkSuite([95, 50, 20, 1], this.simMatches);
      this.simSelectedIdx = 0;
      this.showToast(`代表ランク一括検証完了（全${this.simResults.length}組 × ${this.simMatches}戦）`);
      this.render();
    });

    container.querySelectorAll<HTMLTableRowElement>('.arena-sim-row').forEach((tr) => {
      tr.addEventListener('click', () => {
        const idx = Number(tr.dataset.simIdx);
        if (!Number.isFinite(idx)) return;
        this.cb.playClick();
        this.simSelectedIdx = idx;
        this.render();
      });
    });
  }
}

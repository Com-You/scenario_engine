import * as THREE from 'three';
import {
  BUILDABLE_FACILITIES,
  buyTerraformPart,
  canAffordCost,
  craftFrontierConsumable,
  craftFrontierUpgrade,
  equipTerraformPart,
  FRONTIER_CONSUMABLES,
  FRONTIER_UPGRADES,
  FrontierConsumableId,
  FrontierUpgradeId,
  getPowerBalance,
  getResourceStorageCap,
  getTerraformOverallProgress,
  getTerraformOwnedCount,
  getTerraformPhaseInfo,
  getTerraformSellableCount,
  getUpgradeCost,
  sellTerraformPart,
  TerraformSave,
} from './terraform.js';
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
import { renderPartIconHtml } from './mech_visuals.js';
import { HangarCameraPreset, HangarPreview } from './hangar_preview.js';
import { debugLog } from './debug_logger.js';

export interface TerraformUiCallbacks {
  getSave: () => TerraformSave;
  persist: () => void;
  onEnterFrontier: () => void;
  onReturnTitle: () => void;
  playClick: () => void;
  playPurchase: () => void;
  playAlarm: () => void;
}

type TerraformTab = 'overview' | 'craft' | 'hangar' | 'shop' | 'pilot';
type ShopFilter = 'all' | PartCategory;

export class TerraformUiController {
  private cb: TerraformUiCallbacks;
  private activeTab: TerraformTab = 'overview';
  private activeHangarSlot: PartSlot = 'weaponR';
  private activeShopFilter: ShopFilter = 'all';
  private preview: HangarPreview | null = null;
  private previewVisible = false;
  private toastTimer: number | null = null;

  constructor(callbacks: TerraformUiCallbacks) {
    this.cb = callbacks;
    this.bindStaticControls();
  }

  public initPreviewModel(playerWalkerTemplate: THREE.Group, rustedMetalTex: THREE.Texture | null): void {
    const canvas = document.getElementById('tf-3d-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    if (!this.preview) {
      this.preview = new HangarPreview(canvas);
    }
    this.preview.initModel(playerWalkerTemplate, rustedMetalTex);
    this.syncPreviewVisual();
  }

  public setVisible(visible: boolean): void {
    this.previewVisible = visible;
    this.preview?.setVisible(visible && this.activeTab === 'hangar');
    if (visible) {
      this.render();
      const save = this.cb.getSave();
      const overall = getTerraformOverallProgress(save);
      if (overall >= 100 && !save.completionCelebrated) {
        save.completionCelebrated = true;
        this.cb.persist();
        this.openCompletionModal();
      }
    } else {
      this.closeCompletionModal();
    }
  }

  public openDefaultTab(): void {
    this.activeTab = 'overview';
    this.render();
  }

  private bindStaticControls(): void {
    document.querySelectorAll<HTMLButtonElement>('.tf-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tfTab as TerraformTab | undefined;
        if (!tab) return;
        this.cb.playClick();
        if (this.activeTab !== tab) {
          debugLog('UI', `[惑星開拓] タブ切替: ${this.activeTab} → ${tab}`);
        }
        this.activeTab = tab;
        this.render();
      });
    });

    document.getElementById('tf-btn-back-title')?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onReturnTitle();
    });

    document.getElementById('tf-btn-deploy')?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onEnterFrontier();
    });

    document.getElementById('tf-complete-close')?.addEventListener('click', () => {
      this.cb.playClick();
      this.closeCompletionModal();
    });

    document.querySelectorAll<HTMLButtonElement>('.tf-vp-btn[data-tf-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.playClick();
        const preset = btn.dataset.tfCam as HangarCameraPreset | undefined;
        if (!preset || !this.preview) return;
        document.querySelectorAll<HTMLButtonElement>('.tf-vp-btn[data-tf-cam]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.preview.setCameraPreset(preset);
      });
    });
  }

  public showToast(msg: string, isError = false): void {
    const el = document.getElementById('tf-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `surv-toast show${isError ? ' err' : ''}`;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.className = 'surv-toast';
    }, 3200);
  }

  public openCompletionModal(): void {
    const modal = document.getElementById('tf-complete-modal');
    if (!modal) return;
    const save = this.cb.getSave();
    const statsEl = document.getElementById('tf-complete-stats');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-chip accent">総合開拓度<strong>100% 達成</strong></div>
        <div class="stat-chip">大気 / 水循環 / 植生<strong>${Math.round(save.atmosphere)}% / ${Math.round(save.hydrosphere)}% / ${Math.round(save.biosphere)}%</strong></div>
        <div class="stat-chip">現地建設設備<strong>${save.placedFacilities.length} 基稼働中</strong></div>
        <div class="stat-chip">採掘 / クラフト / 迎撃<strong>${save.totalNodesMined} / ${save.totalItemsCrafted} / ${save.totalRaidsRepelled}</strong></div>
      `;
    }
    modal.classList.remove('hidden');
    debugLog('MISSION', '[惑星開拓] 総合開拓度100%達成！記念リザルトを表示');
  }

  public closeCompletionModal(): void {
    document.getElementById('tf-complete-modal')?.classList.add('hidden');
  }

  private syncPreviewVisual(): void {
    if (!this.preview) return;
    const show3d = this.previewVisible && this.activeTab === 'hangar';
    this.preview.setVisible(show3d);
    const vpWrap = document.getElementById('tf-3d-wrap');
    if (vpWrap) vpWrap.classList.toggle('hidden', !show3d);
    if (!show3d) return;
    const save = this.cb.getSave();
    this.preview.setLoadout(save.equipped);
    const badge = document.getElementById('tf-vp-badge');
    if (badge) {
      badge.textContent = '開拓1号機 テラ・ウォーカー（3Dカスタム確認）';
    }
  }

  public render(): void {
    const save = this.cb.getSave();
    const overall = getTerraformOverallProgress(save);
    const phase = getTerraformPhaseInfo(overall);
    const cap = getResourceStorageCap(save);

    const elCr = document.getElementById('tf-credits');
    const elRes = document.getElementById('tf-resources');
    const elOverall = document.getElementById('tf-overall-chip');
    const elPhase = document.getElementById('tf-phase-chip');
    const elPilot = document.getElementById('tf-pilot-lv');
    if (elCr) elCr.textContent = `${save.credits.toLocaleString()} CR`;
    if (elRes) elRes.textContent = `鉄${save.iron} / 氷${save.ice} / 結${save.crystal} (上限${cap})`;
    if (elOverall) elOverall.textContent = `${overall}%`;
    if (elPhase) {
      elPhase.textContent = `Phase ${phase.phaseNum}`;
      elPhase.style.color = phase.accentColor;
    }
    if (elPilot) {
      elPilot.textContent = save.pilot.sp > 0 ? `LV.${save.pilot.level} (SP ${save.pilot.sp})` : `LV.${save.pilot.level}`;
    }

    document.querySelectorAll<HTMLButtonElement>('.tf-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tfTab === this.activeTab);
    });

    this.renderLastReportBanner(save);
    this.syncPreviewVisual();

    const body = document.getElementById('tf-tab-body');
    if (!body) return;

    if (this.activeTab === 'overview') {
      this.renderOverviewTab(body, save);
    } else if (this.activeTab === 'craft') {
      this.renderCraftTab(body, save);
    } else if (this.activeTab === 'hangar') {
      this.renderHangarTab(body, save);
    } else if (this.activeTab === 'shop') {
      this.renderShopTab(body, save);
    } else {
      this.renderPilotTab(body, save);
    }
  }

  private renderLastReportBanner(save: TerraformSave): void {
    const el = document.getElementById('tf-last-report');
    if (!el) return;
    const rep = save.lastReport;
    if (!rep) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.className = `arena-report-banner ${rep.returnedSafely ? 'win' : 'lose'}`;
    const phaseNote = rep.phaseAdvanced ? ' ★惑星フェーズ進行！' : '';
    el.innerHTML = `
      <span>
        <strong>${rep.returnedSafely ? 'フィールド開拓記録を保存' : '緊急撤収完了'}</strong>：
        作業 ${rep.durationSec}秒 ／ 現地建設 ${rep.facilitiesBuilt}基・採掘 ${rep.nodesMined}箇所・クラフト ${rep.itemsCrafted}回・襲撃撃退 ${rep.raidsRepelled}回 ／
        総合開拓度 ${rep.prevOverall}%→${rep.newOverall}%${phaseNote}
      </span>
      <button type="button" id="tf-report-close" class="btn-part">閉じる</button>
    `;
    el.querySelector('#tf-report-close')?.addEventListener('click', () => {
      save.lastReport = null;
      this.cb.persist();
      this.renderLastReportBanner(save);
    });
  }

  private renderPlanetSvg(save: TerraformSave): string {
    const overall = getTerraformOverallProgress(save);
    const phase = getTerraformPhaseInfo(overall);
    const baseGradA = phase.phaseNum === 1 ? '#c85a32' : phase.phaseNum === 2 ? '#b8764b' : phase.phaseNum === 3 ? '#7c7e62' : '#429058';
    const baseGradB = phase.phaseNum === 1 ? '#5e2313' : phase.phaseNum === 2 ? '#593b27' : phase.phaseNum === 3 ? '#2c4a5c' : '#1e5236';
    const haloColor = phase.phaseNum === 1 ? 'rgba(232,120,70,0.32)' : phase.phaseNum === 2 ? 'rgba(240,201,117,0.36)' : phase.phaseNum === 3 ? 'rgba(106,210,240,0.42)' : 'rgba(118,232,154,0.48)';
    const waterOpacity = Math.min(0.85, Math.max(0, (save.hydrosphere - 20) / 80));
    const bioOpacity = Math.min(0.9, Math.max(0, (save.biosphere - 15) / 85));
    const cloudOpacity = Math.min(0.55, Math.max(0.08, save.atmosphere / 140));

    return `
      <div class="tf-planet-visual" style="box-shadow: 0 0 28px ${haloColor};">
        <svg viewBox="0 0 120 120" width="112" height="112" aria-label="第4開拓惑星レド・アース状態">
          <defs>
            <radialGradient id="tfPlanetGrad" cx="35%" cy="32%" r="68%">
              <stop offset="0%" stop-color="${baseGradA}" />
              <stop offset="100%" stop-color="${baseGradB}" />
            </radialGradient>
            <clipPath id="tfPlanetClip">
              <circle cx="60" cy="60" r="52" />
            </clipPath>
          </defs>
          <circle cx="60" cy="60" r="54" fill="none" stroke="${phase.accentColor}" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.7" />
          <circle cx="60" cy="60" r="52" fill="url(#tfPlanetGrad)" />
          <g clip-path="url(#tfPlanetClip)">
            <ellipse cx="42" cy="70" rx="28" ry="15" fill="#2c92c9" opacity="${waterOpacity.toFixed(2)}" />
            <ellipse cx="80" cy="48" rx="22" ry="12" fill="#2580b5" opacity="${waterOpacity.toFixed(2)}" />
            <ellipse cx="36" cy="46" rx="24" ry="14" fill="#46b864" opacity="${bioOpacity.toFixed(2)}" />
            <ellipse cx="74" cy="76" rx="26" ry="15" fill="#3da358" opacity="${bioOpacity.toFixed(2)}" />
            <path d="M 10 38 Q 48 28 96 42" stroke="#eef7ff" stroke-width="5" fill="none" stroke-linecap="round" opacity="${cloudOpacity.toFixed(2)}" />
            <path d="M 20 82 Q 62 72 108 86" stroke="#eef7ff" stroke-width="4" fill="none" stroke-linecap="round" opacity="${(cloudOpacity * 0.85).toFixed(2)}" />
          </g>
        </svg>
        <div class="tf-planet-pct" style="color:${phase.accentColor};">${overall}%</div>
      </div>
    `;
  }

  private renderOverviewTab(container: HTMLElement, save: TerraformSave): void {
    const overall = getTerraformOverallProgress(save);
    const phase = getTerraformPhaseInfo(overall);
    const power = getPowerBalance(save);
    const cap = getResourceStorageCap(save);
    const st = computeWalkerStats(save.equipped, save.pilot);

    const phasesSteps = [
      { n: 1, label: '第1段階: 赤砂の荒野', pct: '0%' },
      { n: 2, label: '第2段階: 大気生成', pct: '25%' },
      { n: 3, label: '第3段階: 水脈形成', pct: '55%' },
      { n: 4, label: '第4段階: 緑化新天地', pct: '85%' },
    ];

    const facCounts = BUILDABLE_FACILITIES.map((spec) => ({
      spec,
      count: save.placedFacilities.filter((f) => f.type === spec.id).length,
    }));

    container.innerHTML = `
      <div class="tf-overview-grid">
        <div class="tf-planet-panel">
          ${this.renderPlanetSvg(save)}
          <div class="tf-planet-info">
            <div class="tf-phase-code" style="color:${phase.accentColor};">${phase.code}</div>
            <div class="tf-phase-title">${phase.title}</div>
            <div class="tf-phase-desc">${phase.description}</div>
            <div class="tf-phase-steps">
              ${phasesSteps
                .map(
                  (s) =>
                    `<span class="tf-step-pill${phase.phaseNum === s.n ? ' active' : phase.phaseNum > s.n ? ' done' : ''}">${s.label} (${s.pct}〜)</span>`
                )
                .join('')}
            </div>
            ${
              overall >= 100
                ? `<div class="tf-complete-inline">
                    <span>★ 惑星開拓100%達成！ 新天地『レド・アース』完成</span>
                    <button type="button" id="tf-btn-open-celebration" class="btn-part equip">記念を見る</button>
                  </div>`
                : ''
            }
          </div>
        </div>

        <div class="tf-params-panel">
          <div class="tf-param-row">
            <div class="tf-param-head"><span>大気濃度 // ATMOSPHERE</span><strong>${save.atmosphere.toFixed(1)}%</strong></div>
            <div class="tf-bar-track"><div class="tf-bar-fill atmo" style="width:${Math.min(100, save.atmosphere)}%;"></div></div>
          </div>
          <div class="tf-param-row">
            <div class="tf-param-head"><span>水循環・気温 // HYDROSPHERE</span><strong>${save.hydrosphere.toFixed(1)}%</strong></div>
            <div class="tf-bar-track"><div class="tf-bar-fill hydro" style="width:${Math.min(100, save.hydrosphere)}%;"></div></div>
          </div>
          <div class="tf-param-row">
            <div class="tf-param-head"><span>植生定着 // BIOSPHERE</span><strong>${save.biosphere.toFixed(1)}%</strong></div>
            <div class="tf-bar-track"><div class="tf-bar-fill bio" style="width:${Math.min(100, save.biosphere)}%;"></div></div>
          </div>
          <div class="tf-param-row overall">
            <div class="tf-param-head"><span>拠点電力網 // POWER GRID</span><strong style="color:${power.supply >= power.demand ? '#76e89a' : '#f87171'};">${power.supply} kW / 消費 ${power.demand} kW（稼働率${Math.round(power.efficiency * 100)}%）</strong></div>
          </div>
          <div class="tf-loadout-mini">
            保管上限: <strong>${cap}</strong> ／ 設置済設備: <strong>${save.placedFacilities.length}基</strong> ／ 機体: <strong>${st.weaponR.name}</strong>
          </div>
        </div>
      </div>

      <div class="tf-section-head">
        <span>開拓サバイバル運用ガイド // 人間モード × ロボットモード</span>
        <button type="button" id="tf-toggle-raids" class="btn-part${save.raidsEnabled ? ' equip' : ''}">
          拠点襲撃イベント: ${save.raidsEnabled ? 'ON（警報→ロボ迎撃あり）' : 'OFF（完全平和開拓）'}
        </button>
      </div>

      <div class="tf-mission-grid">
        <div class="tf-mission-card selected" style="cursor:default;">
          <div class="tf-mission-top">
            <span class="tf-mission-name">🚶 人間モード（[T]で降機・再搭乗）</span>
            <span class="tf-mission-diff">建設・クラフト・修理</span>
          </div>
          <div class="tf-mission-desc">
            普段の開拓作業に最適。<strong>[B]建設モード時の資材コストが -15% 割引</strong>され、傷んだ設備の修理量も2倍！ 拠点近くの表層スクラップ回収や作業台クラフトに活躍。
          </div>
          <div class="tf-mission-obj">弱点: 砂嵐・極寒波で酸素/体温が低下しやすく、襲撃にも脆い</div>
        </div>
        <div class="tf-mission-card selected" style="cursor:default;">
          <div class="tf-mission-top">
            <span class="tf-mission-name">🤖 開拓仕様ウォーカー（[V]で開拓ドリル⇔戦闘武装切替）</span>
            <span class="tf-mission-diff">地中掘削・地下探査・迎撃</span>
          </div>
          <div class="tf-mission-desc">
            開拓モード専用の<strong>回転掘削ドリル（[左クリック/F]長押し）</strong>で地面をごりごり掘り進み、<strong>[Q]地下スキャナー</strong>で探知した地下鉱脈ポケットを掘削＆自動磁力回収！ <strong>[右クリック]</strong>で緑化・整地スプレイヤー、襲撃時は<strong>[V]</strong>で戦闘武装へ即時換装可能！
          </div>
          <div class="tf-mission-obj">操作: [V]ドリル⇔戦闘 / [左]掘削 / [右]緑化整地 / [Q]地下スキャン / [B]建設 / [T]降機・搭乗 / [J]帰還保存</div>
        </div>
      </div>

      <div class="tf-section-head" style="margin-top:10px;">
        <span>現地3Dフィールド稼働設備（セーブ永続）</span>
        <span class="tf-section-sub">3Dフィールドで [B]建設モード からどこにでも直接建設できます</span>
      </div>
      <div class="tf-facility-mini-strip">
        ${facCounts
          .map(
            ({ spec, count }) =>
              `<div class="tf-fac-chip"><span>${spec.name}</span><strong>${count}基</strong></div>`
          )
          .join('')}
      </div>
    `;

    const deployBtn = document.getElementById('tf-btn-deploy');
    if (deployBtn) {
      deployBtn.textContent = '3D開拓フィールドへ出撃（建設・採掘・サバイバル） ▶';
    }

    container.querySelector('#tf-btn-open-celebration')?.addEventListener('click', () => {
      this.cb.playClick();
      this.openCompletionModal();
    });

    container.querySelector('#tf-toggle-raids')?.addEventListener('click', () => {
      this.cb.playClick();
      save.raidsEnabled = !save.raidsEnabled;
      this.cb.persist();
      this.showToast(
        save.raidsEnabled
          ? '拠点襲撃イベントを ON にしました（警報時にウォーカー迎撃が発生）'
          : '拠点襲撃イベントを OFF にしました（完全平和な建設・クラフト開拓）'
      );
      this.render();
    });
  }

  private renderCraftTab(container: HTMLElement, save: TerraformSave): void {
    container.innerHTML = `
      <div class="tf-section-head">
        <span>開拓ツール・機体サバイバル強化クラフト // FRONTIER CRAFTING</span>
        <span class="tf-section-sub">採掘した 鉄材(${save.iron}) / 氷・水(${save.ice}) / 希少結晶(${save.crystal}) を使って装備や消耗品をクラフト</span>
      </div>
      <div class="tf-facility-grid">
        ${FRONTIER_UPGRADES.map((u) => {
          const lv = save.upgrades[u.id] ?? 0;
          const maxed = lv >= u.maxLevel;
          const cost = getUpgradeCost(u, lv);
          const ok = !maxed && canAffordCost(save, cost);
          return `
            <div class="tf-facility-card${maxed ? ' maxed' : ''}">
              <div class="tf-facility-head">
                <div>
                  <div class="tf-facility-name">${u.name}</div>
                  <div class="tf-facility-code">${u.code}</div>
                </div>
                <div class="tf-facility-lv">LV.${lv} / ${u.maxLevel}</div>
              </div>
              <div class="tf-facility-bars">
                ${Array.from({ length: u.maxLevel }, (_, idx) => `<span class="tf-lv-pip${idx < lv ? ' filled' : ''}"></span>`).join('')}
              </div>
              <div class="tf-facility-desc">${u.effectText}</div>
              <div class="tf-facility-foot">
                <span class="tf-facility-cost">
                  ${maxed ? '最大強化完了' : `必要: 鉄${cost.iron} / 氷${cost.ice} / 結晶${cost.crystal}`}
                </span>
                <button type="button" class="btn-part${ok ? ' equip' : ''}" data-tf-craft-upg="${u.id}" ${!ok ? 'disabled' : ''}>
                  ${maxed ? 'MAX' : `LV.${lv + 1} クラフト`}
                </button>
              </div>
            </div>
          `;
        }).join('')}
        ${FRONTIER_CONSUMABLES.map((c) => {
          const cnt = save.consumables[c.id] ?? 0;
          const ok = cnt < 9 && canAffordCost(save, c.cost);
          return `
            <div class="tf-facility-card">
              <div class="tf-facility-head">
                <div>
                  <div class="tf-facility-name">[${c.hotkey}] ${c.name}</div>
                  <div class="tf-facility-code">FIELD CONSUMABLE</div>
                </div>
                <div class="tf-facility-lv">所持 ${cnt} / 9</div>
              </div>
              <div class="tf-facility-desc">${c.effectText}</div>
              <div class="tf-facility-foot">
                <span class="tf-facility-cost">必要: 鉄${c.cost.iron} / 氷${c.cost.ice} / 結晶${c.cost.crystal}</span>
                <button type="button" class="btn-part${ok ? ' equip' : ''}" data-tf-craft-con="${c.id}" ${!ok ? 'disabled' : ''}>
                  1個クラフト
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="tf-section-head" style="margin-top:12px;">
        <span>3Dフィールド直接建設 ブループリント一覧（出撃中に [B] で建設）</span>
        <span class="tf-section-sub">人間モード([F])で建設すると資材コストが 15% 割引されます</span>
      </div>
      <div class="tf-facility-grid">
        ${BUILDABLE_FACILITIES.map(
          (f) => `
          <div class="tf-facility-card">
            <div class="tf-facility-head">
              <div>
                <div class="tf-facility-name">[${f.hotkey}] ${f.name}</div>
                <div class="tf-facility-code">${f.code} // ${f.roleTag}</div>
              </div>
              <div class="tf-facility-lv">${save.placedFacilities.filter((p) => p.type === f.id).length}基設置済</div>
            </div>
            <div class="tf-facility-desc">${f.summary}</div>
            <div class="tf-facility-foot">
              <span class="tf-facility-cost">基本資材: 鉄${f.cost.iron} / 氷${f.cost.ice} / 結晶${f.cost.crystal}</span>
            </div>
          </div>
        `
        ).join('')}
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-tf-craft-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tfCraftUpg as FrontierUpgradeId | undefined;
        if (!id) return;
        const res = craftFrontierUpgrade(save, id);
        if (!res.ok) {
          this.cb.playAlarm();
          this.showToast(res.reason ?? 'クラフトできませんでした', true);
          return;
        }
        this.cb.playPurchase();
        this.cb.persist();
        const spec = FRONTIER_UPGRADES.find((x) => x.id === id);
        this.showToast(`${spec?.name ?? id} を LV.${res.newLevel} へクラフト強化しました！`);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-tf-craft-con]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tfCraftCon as FrontierConsumableId | undefined;
        if (!id) return;
        const res = craftFrontierConsumable(save, id);
        if (!res.ok) {
          this.cb.playAlarm();
          this.showToast(res.reason ?? '作成できませんでした', true);
          return;
        }
        this.cb.playPurchase();
        this.cb.persist();
        const spec = FRONTIER_CONSUMABLES.find((x) => x.id === id);
        this.showToast(`${spec?.name ?? id} を1個作成しました（所持: ${res.newCount}）`);
        this.render();
      });
    });
  }

  private renderHangarTab(container: HTMLElement, save: TerraformSave): void {
    const st = computeWalkerStats(save.equipped, save.pilot);
    const candidates = getPartsForSlot(this.activeHangarSlot).filter(
      (p) => getTerraformOwnedCount(save, p.id) > 0
    );

    const slotBtns = PART_SLOTS.map((s) => {
      const eq = getPartById(save.equipped[s.slot]);
      const active = s.slot === this.activeHangarSlot;
      return `
        <button type="button" class="arena-slot-btn${active ? ' active' : ''}" data-tf-slot="${s.slot}">
          <span class="arena-slot-label">${s.label}</span>
          <span class="arena-slot-val">${eq?.name ?? '---'}</span>
        </button>
      `;
    }).join('');

    const partsHtml = candidates
      .map((p) => {
        const isEquipped = save.equipped[this.activeHangarSlot] === p.id;
        const cnt = getTerraformOwnedCount(save, p.id);
        return `
          <div class="arena-part-card${isEquipped ? ' equipped' : ''}">
            <div class="arena-part-top">
              ${renderPartIconHtml(p)}
              <div class="arena-part-info">
                <div class="arena-part-name">${p.name} <span class="arena-owned-tag">所持:${cnt}</span></div>
                <div class="arena-part-stats">${p.statsSummary}</div>
              </div>
              <button type="button" class="btn-part${isEquipped ? '' : ' equip'}" data-tf-equip="${p.id}" ${isEquipped ? 'disabled' : ''}>
                ${isEquipped ? '装備中' : '換装'}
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

    container.querySelectorAll<HTMLButtonElement>('[data-tf-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.tfSlot as PartSlot | undefined;
        if (!slot) return;
        this.cb.playClick();
        this.activeHangarSlot = slot;
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-tf-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.tfEquip;
        if (!pid) return;
        if (equipTerraformPart(save, this.activeHangarSlot, pid)) {
          this.cb.playClick();
          this.cb.persist();
          this.showToast(`${getPartById(pid)?.name ?? pid} を装備しました`);
          this.render();
        }
      });
    });
  }

  private renderShopTab(container: HTMLElement, save: TerraformSave): void {
    const filters: Array<{ id: ShopFilter; label: string }> = [
      { id: 'all', label: 'すべて' },
      { id: 'hand_weapon', label: CATEGORY_LABELS.hand_weapon },
      { id: 'shoulder', label: CATEGORY_LABELS.shoulder },
      { id: 'pack', label: CATEGORY_LABELS.pack },
      { id: 'head', label: CATEGORY_LABELS.head },
      { id: 'torso', label: CATEGORY_LABELS.torso },
      { id: 'arms', label: CATEGORY_LABELS.arms },
      { id: 'legs', label: CATEGORY_LABELS.legs },
    ];
    const allShop = getShopParts().filter((p) => p.category !== 'salvage');
    const items = this.activeShopFilter === 'all' ? allShop : allShop.filter((p) => p.category === this.activeShopFilter);

    container.innerHTML = `
      <div class="arena-shop-wrap">
        <div class="arena-shop-head">
          <div class="arena-tier-row">
            ${filters
              .map(
                (f) =>
                  `<button type="button" class="arena-tier-btn${this.activeShopFilter === f.id ? ' active' : ''}" data-tf-sfilter="${f.id}">${f.label}</button>`
              )
              .join('')}
          </div>
          <div class="arena-shop-count">販売中: ${items.length}種 ／ 開拓資金: <strong>${save.credits.toLocaleString()} CR</strong></div>
        </div>
        <div class="arena-shop-grid">
          ${items
            .map((p) => {
              const owned = getTerraformOwnedCount(save, p.id);
              const sellable = getTerraformSellableCount(save, p.id);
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
                      <button type="button" class="btn-part equip" data-tf-buy="${p.id}" ${!canBuy ? 'disabled' : ''}>購入 ${p.buyPrice.toLocaleString()} CR</button>
                      ${
                        sellable > 0
                          ? `<button type="button" class="btn-part" data-tf-sell="${p.id}">売却 +${p.sellPrice.toLocaleString()}</button>`
                          : ''
                      }
                    </div>
                  </div>
                  <div class="arena-part-desc">${p.description}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-tf-sfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.tfSfilter as ShopFilter | undefined;
        if (!f) return;
        this.cb.playClick();
        this.activeShopFilter = f;
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-tf-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.tfBuy;
        const part = pid ? getPartById(pid) : undefined;
        if (!part) return;
        if (buyTerraformPart(save, part)) {
          this.cb.playPurchase();
          this.cb.persist();
          this.showToast(`${part.name} を購入しました！`);
          this.render();
        } else {
          this.cb.playAlarm();
          this.showToast('開拓資金が不足しています', true);
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-tf-sell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.tfSell;
        const part = pid ? getPartById(pid) : undefined;
        if (!part) return;
        if (sellTerraformPart(save, part)) {
          this.cb.playPurchase();
          this.cb.persist();
          this.showToast(`${part.name} を売却しました (+${part.sellPrice} CR)`);
          this.render();
        }
      });
    });
  }

  private renderPilotTab(container: HTMLElement, save: TerraformSave): void {
    const p = save.pilot;
    const rank = getPilotRankTitle(p.level);
    const nextXp = getXpForNextLevel(p.level);
    const bonuses = computePilotBonuses(p);
    const spent = getSpentSkillPoints(p.skills);

    const skillsHtml = PILOT_SKILLS.map((sk) => {
      const lv = p.skills[sk.id] ?? 0;
      return `
        <div class="arena-skill-row">
          <div>
            <strong>${sk.name}</strong> <span class="arena-owned-tag">LV.${lv} / ${sk.maxLevel}</span>
            <div class="arena-part-desc">${sk.shortDesc} (${sk.formatBonus(lv)})</div>
          </div>
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn-part" data-tf-sk-sub="${sk.id}" ${lv <= 0 ? 'disabled' : ''}>-1</button>
            <button type="button" class="btn-part equip" data-tf-sk-add="${sk.id}" ${p.sp <= 0 || lv >= sk.maxLevel ? 'disabled' : ''}>+1</button>
          </div>
        </div>
      `;
    }).join('');

    const traitsHtml = PILOT_TRAITS.map((tr) => {
      const isSel = p.trait === tr.id;
      return `
        <button type="button" class="arena-trait-card${isSel ? ' selected' : ''}" data-tf-trait="${tr.id}">
          <div class="arena-part-name">${tr.name} ${isSel ? '<span class="arena-pill green">適用中</span>' : ''}</div>
          <div class="arena-part-desc">${tr.description}</div>
          <div class="arena-part-stats">${tr.prosText} ／ ${tr.consText}</div>
        </button>
      `;
    }).join('');

    container.innerHTML = `
      <div class="arena-pilot-wrap">
        <div class="arena-stats-strip">
          <span>階級: <strong>${rank.title}</strong></span>
          <span>LV: <strong>${p.level} / ${PILOT_MAX_LEVEL}</strong></span>
          <span>XP: <strong>${p.level >= PILOT_MAX_LEVEL ? 'MAX' : `${p.xp} / ${nextXp}`}</strong></span>
          <span>残SP: <strong style="color:var(--crt-amber-hi);">${p.sp}</strong> (使用済: ${spent})</span>
          <span>射撃+${Math.round((bonuses.rangedDamageMult - 1) * 100)}% / 機動+${Math.round((bonuses.moveSpeedMult - 1) * 100)}%</span>
          <button type="button" id="tf-pilot-reset" class="btn-part" ${spent <= 0 ? 'disabled' : ''}>SPリセット</button>
        </div>
        <div class="arena-pilot-cols">
          <div class="arena-skill-list">${skillsHtml}</div>
          <div class="arena-trait-grid">${traitsHtml}</div>
        </div>
      </div>
    `;

    container.querySelector('#tf-pilot-reset')?.addEventListener('click', () => {
      this.cb.playClick();
      resetPilotSkills(p);
      this.cb.persist();
      this.render();
    });

    container.querySelectorAll<HTMLButtonElement>('[data-tf-sk-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tfSkAdd as Parameters<typeof investPilotSkill>[1];
        if (investPilotSkill(p, id)) {
          this.cb.playClick();
          this.cb.persist();
          this.render();
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-tf-sk-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tfSkSub as Parameters<typeof refundPilotSkill>[1];
        if (refundPilotSkill(p, id)) {
          this.cb.playClick();
          this.cb.persist();
          this.render();
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-tf-trait]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.tfTrait as TerraformSave['pilot']['trait'];
        if (!tid) return;
        this.cb.playClick();
        p.trait = tid;
        this.cb.persist();
        this.render();
      });
    });
  }
}

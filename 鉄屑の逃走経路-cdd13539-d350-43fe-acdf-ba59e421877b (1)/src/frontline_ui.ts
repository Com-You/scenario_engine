import {
  applyUnitCustomMod,
  assignNewPilotToUnit,
  buyBackupWalker,
  computeWeeklyIncome,
  enterWarPhase,
  FrontlineBattleSummary,
  FrontlineSave,
  FrontlineSector,
  getDefaultSubSectorForSector,
  getHqUpgradeCost,
  getPilotRankLabel,
  getSectorCaptureCounts,
  getSelectedSubSector,
  getSquadPilotXpNeeded,
  getUnitClassSpec,
  getUnitModSpec,
  getUnitRepairCost,
  getWarCaptureCounts,
  MAX_BACKUP_WALKERS,
  procureFrontlineSupplies,
  recruitFrontlinePersonnel,
  recruitStrategicUnit,
  repairAllStrategicUnits,
  repairStrategicUnit,
  skipWarPhaseAndEndTurn,
  trainFrontlinePilot,
  trainIndividualSquadPilot,
  UNIT_CATALOG,
  UNIT_MODS,
  UnitClassId,
  UnitModId,
  upgradeFrontlineHq,
} from './frontline.js';
import { debugLog } from './debug_logger.js';

export type FrontlineTab = 'map' | 'company' | 'log';
export type FrontlineMapView = 'overview' | 'base_detail';

export interface FrontlineUiCallbacks {
  getSave: () => FrontlineSave;
  onSaveChanged: () => void;
  onDeployOperation: (isBaseDefense: boolean) => void;
  onReturnTitle: () => void;
  onResetCampaign: () => void;
  playClick: () => void;
  playPurchase: () => void;
  playAlarm: () => void;
}

export class FrontlineUiController {
  private cb: FrontlineUiCallbacks;
  private activeTab: FrontlineTab = 'company';
  private mapView: FrontlineMapView = 'overview';
  private toastText = '';
  private toastIsWarn = false;

  private elScreen = document.getElementById('frontline-screen')!;
  private elResultModal = document.getElementById('frontline-result-screen')!;

  private elTurnPhase = document.getElementById('fl-turn-phase')!;
  private elFunds = document.getElementById('fl-funds')!;
  private elSupplies = document.getElementById('fl-supplies')!;
  private elPersonnel = document.getElementById('fl-personnel')!;
  private elBackups = document.getElementById('fl-backups')!;
  private elSlots = document.getElementById('fl-slots')!;
  private elControl = document.getElementById('fl-control')!;
  private elEnemyIntel = document.getElementById('fl-enemy-intel')!;
  private elDefenseAlert = document.getElementById('fl-defense-alert')!;
  private elToast = document.getElementById('fl-toast')!;

  private elPanelMap = document.getElementById('fl-panel-map')!;
  private elPanelCompany = document.getElementById('fl-panel-company')!;
  private elPanelLog = document.getElementById('fl-panel-log')!;

  private elFooterStatus = document.getElementById('fl-footer-status')!;
  private elBtnPrimary = document.getElementById('fl-btn-primary') as HTMLButtonElement;
  private elBtnSkipWar = document.getElementById('fl-btn-skip-war') as HTMLButtonElement;

  constructor(cb: FrontlineUiCallbacks) {
    this.cb = cb;
    this.bindStaticEvents();
  }

  private setToast(text: string, isWarn = false): void {
    this.toastText = text;
    this.toastIsWarn = isWarn;
    this.elToast.textContent = text;
    this.elToast.className = `fl-toast${text ? ' show' : ''}${isWarn ? ' warn' : ''}`;
  }

  private openBaseDetail(save: FrontlineSave, sectorId: FrontlineSave['selectedSectorId']): void {
    save.selectedSectorId = sectorId;
    const sec = save.sectors.find((s) => s.id === sectorId) ?? save.sectors[0];
    if (!sec.subSectors.some((sub) => sub.id === save.selectedSubSectorId)) {
      save.selectedSubSectorId = getDefaultSubSectorForSector(sec).id;
    }
    this.activeTab = 'map';
    this.mapView = 'base_detail';
    debugLog('UI', `前線拠点詳細を開く: ${sec.name} (対象:${save.selectedSubSectorId})`);
    this.setToast('');
    this.cb.onSaveChanged();
    this.render();
  }

  private bindStaticEvents(): void {
    const flTabLabels: Record<FrontlineTab, string> = {
      map: '戦域マップ',
      company: '中隊管理・整備',
      log: '作戦記録・戦没録',
    };
    document.querySelectorAll<HTMLButtonElement>('.fl-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.playClick();
        const t = btn.dataset.flTab as FrontlineTab | undefined;
        if (t) {
          if (t === 'map') {
            this.mapView = 'overview';
          }
          if (this.activeTab !== t) {
            debugLog('UI', `前線タブ切替: ${flTabLabels[this.activeTab]} → ${flTabLabels[t]}`);
          }
          this.activeTab = t;
          this.render();
        }
      });
    });

    document.getElementById('fl-btn-back-title')?.addEventListener('click', () => {
      this.cb.playClick();
      debugLog('UI', '前線作戦からタイトルへ帰還');
      this.cb.onReturnTitle();
    });

    document.getElementById('fl-btn-reset')?.addEventListener('click', () => {
      this.cb.playAlarm();
      debugLog('UI', '前線作戦キャンペーンを初期状態へリセット');
      this.cb.onResetCampaign();
      this.mapView = 'overview';
      this.setToast('前線作戦キャンペーンを初期状態へリセットしました。');
      this.render();
    });

    this.elBtnPrimary.addEventListener('click', () => {
      const save = this.cb.getSave();
      if (save.phase === 'prep') {
        this.cb.playClick();
        enterWarPhase(save);
        this.activeTab = 'map';
        this.mapView = 'overview';
        debugLog('MISSION', `前線作戦: 第${save.turn}週 戦争フェイズへ移行`);
        this.cb.onSaveChanged();
        this.setToast('戦争フェイズへ移行！ 戦域マップから拠点を選び、次の画面で制圧するエリアを選択してください。');
        this.render();
      } else if (this.activeTab !== 'map') {
        this.cb.playClick();
        this.activeTab = 'map';
        this.mapView = 'overview';
        debugLog('UI', '前線タブ切替: 戦域マップへ移動');
        this.render();
      } else if (this.mapView === 'overview') {
        this.cb.playClick();
        this.openBaseDetail(save, save.selectedSectorId);
      } else {
        this.cb.playClick();
        this.cb.onDeployOperation(false);
      }
    });

    this.elBtnSkipWar.addEventListener('click', () => {
      const save = this.cb.getSave();
      if (save.phase !== 'war') return;
      this.cb.playClick();
      const res = skipWarPhaseAndEndTurn(save);
      this.activeTab = 'company';
      this.mapView = 'overview';
      debugLog(
        'MISSION',
        `前線ターン終了（戦線維持）: 資金+${res.funds}CR / 物資+${res.supplies}SUP / 第${save.turn}週へ`
      );
      this.cb.onSaveChanged();
      this.setToast(
        `戦線維持（資金+${res.funds}CR / 物資+${res.supplies}SUP）— ${res.enemyReport}`,
        res.alertTriggered
      );
      this.render();
    });

    document.getElementById('fl-res-return')?.addEventListener('click', () => {
      this.cb.playClick();
      this.elResultModal.classList.add('hidden');
      this.activeTab = 'company';
      this.mapView = 'overview';
      debugLog('UI', '前線戦果モーダルを閉じて中隊管理へ復帰');
      this.setToast('');
      this.render();
    });
  }

  public openDefaultTab(): void {
    const save = this.cb.getSave();
    this.activeTab = save.phase === 'war' ? 'map' : 'company';
    this.mapView = 'overview';
    this.setToast('');
    this.render();
  }

  public showResultSummary(summary: FrontlineBattleSummary): void {
    const elTitle = document.getElementById('fl-res-title')!;
    const elSub = document.getElementById('fl-res-sub')!;
    const elStats = document.getElementById('fl-res-stats')!;
    const elUnits = document.getElementById('fl-res-units')!;
    const elEnemy = document.getElementById('fl-res-enemy-ai')!;

    elTitle.textContent = summary.cleared
      ? summary.autoResolved
        ? '作戦優勢勝利（自動決着）'
        : '作戦勝利 — エリア確保'
      : summary.autoResolved
      ? '戦線撤退（自動決着）'
      : '作戦失敗 — 部隊撤退';
    elTitle.className = `result-title ${summary.cleared ? 'success' : 'fail'}`;
    elSub.textContent = `${summary.title}（${summary.missionLabel}）— ${summary.resolutionNote}`;

    const captureStatLabel = summary.isBaseDefense ? '拠点防衛状況' : 'エリア制圧状況';
    const areaDelta = summary.sectorOwnedAfter - summary.sectorOwnedBefore;
    const captureStatValue = summary.isBaseDefense
      ? `${summary.cleared ? '防衛成功' : '防衛突破'}（${summary.sectorName.split('・')[0]} 確保 ${summary.sectorOwnedAfter}/${summary.sectorTotal}エリア）`
      : summary.subSectorCaptured
      ? `「${summary.subSectorName ?? '対象エリア'}」制圧！（${summary.sectorOwnedAfter} / ${summary.sectorTotal} エリア確保）`
      : `${areaDelta >= 0 ? `+${areaDelta}` : `${areaDelta}`}エリア（現在 ${summary.sectorOwnedAfter} / ${summary.sectorTotal} エリア確保）`;

    elStats.innerHTML = `
      <div class="fl-res-stat"><span>撃破数（内・戦車）</span><strong>${summary.kills}両（戦車 ${summary.tanksDestroyed}両）</strong></div>
      <div class="fl-res-stat"><span>軍部戦功報酬＋週次収入</span><strong style="color:var(--crt-amber-hi);">+${summary.fundsEarned.toLocaleString()} CR ／ +${summary.suppliesEarned} SUP</strong></div>
      <div class="fl-res-stat"><span>獲得パイロット経験値</span><strong style="color:var(--crt-green);">+${summary.pilotXpEarned} XP</strong></div>
      <div class="fl-res-stat"><span>予備サブ機体 消費/残</span><strong>-${summary.backupUsed}機（残 ${summary.backupRemaining}/${MAX_BACKUP_WALKERS}機）</strong></div>
      <div class="fl-res-stat"><span>${captureStatLabel}</span><strong style="color:${summary.subSectorCaptured ? 'var(--crt-green)' : 'var(--text-main)'};">${captureStatValue}</strong></div>
    `;

    if (summary.unitReports.length === 0) {
      elUnits.innerHTML = `<div class="fl-empty-note">随伴中隊ユニットの出撃なし（自機単独作戦）</div>`;
    } else {
      elUnits.innerHTML = summary.unitReports
        .map((r) => {
          const statusTag = r.pilotKia
            ? `<span class="fl-tag danger">† パイロット戦死・完全ロスト</span>`
            : r.pilotEvacuated
            ? `<span class="fl-tag cyan">★ 退避生還（機体要修理）</span>`
            : r.destroyed
            ? `<span class="fl-tag warn">機体大破・パイロット生還</span>`
            : `<span class="fl-tag good">生還 耐久${r.afterHp}%${r.pilotLevelsGained > 0 ? ` ▲LV.${r.pilotLevel}` : ''}</span>`;
          return `
            <div class="fl-res-unit-row${r.pilotKia ? ' kia' : ''}">
              <div><strong>${r.callsign}</strong> <span class="fl-dim">(${r.className})</span></div>
              <div>搭乗: ${r.pilotName} [LV.${r.pilotLevel}]</div>
              <div>${statusTag}</div>
            </div>
          `;
        })
        .join('');
    }

    elEnemy.innerHTML = `
      <div class="fl-res-ai-head">CRC敵軍ターン行動レポート（対称AI）</div>
      <div>${summary.enemyAiReport}</div>
      ${
        summary.baseFullySecured && !summary.warVictory
          ? `<div style="margin-top:6px;color:var(--crt-green);font-weight:700;">★ ${summary.sectorName} の全${summary.sectorTotal}エリアを完全制圧しました！</div>`
          : ''
      }
      ${
        summary.warVictory
          ? '<div style="margin-top:6px;color:var(--crt-amber-hi);font-weight:700;">★ 全戦区・全エリア完全制圧達成！ アッシュベルト戦線を完全に掌握しました！</div>'
          : ''
      }
    `;

    this.elResultModal.classList.remove('hidden');
  }

  public render(): void {
    const save = this.cb.getSave();
    const warCounts = getWarCaptureCounts(save);
    const isPrep = save.phase === 'prep';
    const deployedCount = save.roster.filter((u) => u.deployed && u.hpPct > 0 && u.pilot !== null).length;

    // Header Chips (discrete counts instead of %)
    this.elTurnPhase.innerHTML = `第${save.turn}週 <span class="fl-phase-pill ${isPrep ? 'prep' : 'war'}">${
      isPrep ? 'PHASE 1: 準備・整備' : 'PHASE 2: 戦争・作戦'
    }</span>`;
    this.elFunds.textContent = `${save.funds.toLocaleString()} CR`;
    this.elSupplies.textContent = `${save.supplies} SUP`;
    this.elPersonnel.textContent = `待機 ${save.personnel}名`;
    this.elBackups.textContent = `${save.backupWalkers} / ${MAX_BACKUP_WALKERS}機`;
    this.elSlots.textContent = `${save.roster.length} / ${save.maxUnitSlots}両`;
    this.elControl.textContent = `${warCounts.ownedSubSectors} / ${warCounts.totalSubSectors} エリア`;

    // Symmetric Enemy AI Intel Strip
    const ef = save.enemyFaction;
    this.elEnemyIntel.innerHTML = `
      <span class="fl-ei-tag">CRC敵軍動向 [対称AI]</span>
      <span class="fl-ei-stat">敵軍資金: <strong>${ef.funds.toLocaleString()}CR</strong></span>
      <span class="fl-ei-stat">敵予備戦力: <strong>歩行機${ef.reserveWalkers} / 戦車${ef.reserveTanks}</strong></span>
      <span class="fl-ei-msg">${ef.lastActionSummary}</span>
    `;

    // Base Defense Alert Banner
    if (save.baseDefenseAlert?.active) {
      const a = save.baseDefenseAlert;
      this.elDefenseAlert.classList.remove('hidden');
      this.elDefenseAlert.innerHTML = `
        <div class="fl-alert-left">
          <span class="fl-alert-badge">⚠ 緊急防衛警報</span>
          <strong>${a.title}</strong>
          <span>（敵戦力: 歩行機${a.enemyWalkers}・戦車${a.enemyTanks} ／ 報奨 +${a.rewardFunds}CR・+${a.rewardSupplies}SUP）</span>
        </div>
        <button type="button" id="fl-btn-launch-defense" class="btn-primary fl-btn-danger">基地防衛戦へ緊急出撃</button>
      `;
      this.elDefenseAlert.querySelector('#fl-btn-launch-defense')?.addEventListener('click', () => {
        this.cb.playClick();
        if (save.phase === 'prep') {
          enterWarPhase(save);
          this.cb.onSaveChanged();
        }
        this.cb.onDeployOperation(true);
      });
    } else {
      this.elDefenseAlert.classList.add('hidden');
      this.elDefenseAlert.innerHTML = '';
    }

    // Tabs
    document.querySelectorAll<HTMLButtonElement>('.fl-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.flTab === this.activeTab);
    });
    this.elPanelMap.classList.toggle('hidden', this.activeTab !== 'map');
    this.elPanelCompany.classList.toggle('hidden', this.activeTab !== 'company');
    this.elPanelLog.classList.toggle('hidden', this.activeTab !== 'log');

    if (this.activeTab === 'map') {
      if (this.mapView === 'base_detail') {
        this.renderBaseDetailView(save, deployedCount);
      } else {
        this.renderMapOverview(save, deployedCount);
      }
    } else if (this.activeTab === 'company') {
      this.renderCompanyTab(save);
    } else {
      this.renderLogTab(save);
    }

    // Footer CTA
    const selSec = save.sectors.find((s) => s.id === save.selectedSectorId) ?? save.sectors[0];
    const selSub = getSelectedSubSector(save);
    if (isPrep) {
      this.elFooterStatus.textContent = `【準備・整備フェイズ】整備・訓練・調達を終えたら「戦争フェイズ」へ移行してください（制圧済: ${warCounts.ownedSubSectors}/${warCounts.totalSubSectors}エリア ／ 随伴:${deployedCount}両）`;
      this.elBtnPrimary.textContent = '準備完了 → 戦争フェイズへ ▶';
      this.elBtnSkipWar.classList.add('hidden');
    } else if (this.activeTab !== 'map') {
      this.elFooterStatus.textContent = `【戦争フェイズ】戦域マップで拠点と制圧エリアを選択してください（味方確保: ${warCounts.ownedSubSectors}/${warCounts.totalSubSectors}エリア ／ 敵支配: ${warCounts.enemySubSectors}エリア）`;
      this.elBtnPrimary.textContent = '戦域マップへ（拠点・エリア選択） ▶';
      this.elBtnSkipWar.classList.remove('hidden');
    } else if (this.mapView === 'overview') {
      const c = getSectorCaptureCounts(selSec);
      this.elFooterStatus.textContent = `【戦争フェイズ】選択中: ${selSec.name}（味方 ${c.owned}/${c.total}エリア・残敵 ${c.enemy}） — 拠点をクリックして制圧エリア選択画面へ`;
      this.elBtnPrimary.textContent = `${selSec.name.split('・')[0]}のエリア選択へ ▶`;
      this.elBtnSkipWar.classList.remove('hidden');
    } else {
      const actionLabel = selSub.owner === 'ally' ? 'エリア防衛' : selSub.missionLabel;
      this.elFooterStatus.textContent = `【戦争フェイズ】出撃目標: ${selSec.name.split('・')[0]}「${selSub.name}」（${actionLabel}） ／ 随伴出撃: ${deployedCount}両`;
      this.elBtnPrimary.textContent = `「${selSub.name}」へ出撃 ▶`;
      this.elBtnSkipWar.classList.remove('hidden');
    }
  }

  private renderSubPipsHtml(sector: FrontlineSector): string {
    return `<div class="fl-node-pips">${sector.subSectors
      .map(
        (sub) =>
          `<span class="fl-pip ${sub.owner}" title="${sub.name}: ${sub.owner === 'ally' ? '味方確保' : '敵支配'}"></span>`
      )
      .join('')}</div>`;
  }

  private renderMapOverview(save: FrontlineSave, deployedCount: number): void {
    const selSec = save.sectors.find((s) => s.id === save.selectedSectorId) ?? save.sectors[0];
    const selCounts = getSectorCaptureCounts(selSec);
    const warCounts = getWarCaptureCounts(save);
    const inc = computeWeeklyIncome(save);
    const deployedUnits = save.roster.filter((u) => u.deployed && u.hpPct > 0 && u.pilot !== null);
    const walkerCount = deployedUnits.filter((u) => !getUnitClassSpec(u.classId).isTank).length;
    const tankCount = deployedUnits.filter((u) => getUnitClassSpec(u.classId).isTank).length;

    const nodesHtml = save.sectors
      .map((s) => {
        const c = getSectorCaptureCounts(s);
        const isSel = s.id === selSec.id;
        const secured = c.fullySecured;
        const underAttack = save.baseDefenseAlert?.active && save.baseDefenseAlert.mapId === s.id;
        const statusLabel = underAttack
          ? '⚠ 防衛警報'
          : secured
          ? '完全制圧'
          : c.owned > 0
          ? `残敵 ${c.enemy}`
          : `敵 ${c.enemy}/${c.total}`;
        return `
          <button type="button" class="fl-map-node${isSel ? ' selected' : ''}${secured ? ' secured' : ''}${underAttack ? ' alert' : ''}"
            data-sector-id="${s.id}" style="left:${s.mapX}%;top:${s.mapY}%;">
            <div class="fl-node-head">
              <span>${s.name.split('・')[0]}</span>
              <span class="fl-node-type">${statusLabel}</span>
            </div>
            <div class="fl-node-name">${s.name.split('・')[1] ?? s.name}</div>
            ${this.renderSubPipsHtml(s)}
            <div class="fl-node-meta">確保 ${c.owned}/${c.total} エリア ／ 脅威★${s.threat}</div>
          </button>
        `;
      })
      .join('');

    const subPreviewRows = selSec.subSectors
      .map(
        (sub) => `
          <div class="fl-overview-sub-row ${sub.owner}">
            <span class="fl-ov-code">${sub.code}</span>
            <span class="fl-ov-name">${sub.name}</span>
            <span class="fl-ov-owner ${sub.owner}">${sub.owner === 'ally' ? '味方確保' : '敵支配'}</span>
          </div>
        `
      )
      .join('');

    this.elPanelMap.innerHTML = `
      <div class="fl-map-grid">
        <div class="fl-map-canvas-box">
          <div class="fl-sec-bar">
            <span>アッシュベルト戦域マップ // 拠点を選ぶと次の画面で制圧エリアを選択できます</span>
            <span>味方確保: <strong>${warCounts.ownedSubSectors}/${warCounts.totalSubSectors}</strong> エリア（敵支配: <strong>${warCounts.enemySubSectors}</strong> ／ 完制圧: ${warCounts.securedBases}/${warCounts.totalBases}拠点）</span>
          </div>
          <div class="fl-tactical-map">
            <svg class="fl-map-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
              <line x1="22" y1="64" x2="46" y2="72" />
              <line x1="22" y1="64" x2="28" y2="26" />
              <line x1="28" y1="26" x2="56" y2="36" />
              <line x1="46" y1="72" x2="56" y2="36" />
              <line x1="46" y1="72" x2="74" y2="62" />
              <line x1="56" y1="36" x2="84" y2="28" />
              <line x1="74" y1="62" x2="84" y2="28" />
            </svg>
            ${nodesHtml}
          </div>
        </div>
        <div class="fl-sector-dossier">
          <div class="fl-dossier-kicker">${selSec.code} — 全${selCounts.total}エリア拠点</div>
          <h3 class="fl-dossier-title">${selSec.name}</h3>
          <p class="fl-dossier-desc">${selSec.briefing}</p>
          <div class="fl-dossier-stats">
            <div><span>味方確保エリア</span><strong style="color:var(--crt-green);">${selCounts.owned} / ${selCounts.total} エリア</strong></div>
            <div><span>敵支配エリア</span><strong style="color:#f59e8b;">残 ${selCounts.enemy} エリア</strong></div>
            <div><span>週次予測収入</span><strong style="color:var(--crt-amber-hi);">+${inc.funds} CR ／ +${inc.supplies} SUP</strong></div>
            <div><span>随伴出撃戦力</span><strong>計 ${deployedCount + 2}両（歩行機${walkerCount}/戦車${tankCount}）</strong></div>
          </div>
          <div class="fl-overview-sub-list">
            <div class="fl-sp-title">拠点内エリア一覧（次の画面で制圧先を選択）</div>
            ${subPreviewRows}
          </div>
          <button type="button" id="fl-btn-open-base-detail" class="btn-primary" style="width:100%;margin-top:4px;">
            ${selSec.name.split('・')[0]}の制圧エリア選択画面へ進む ▶
          </button>
        </div>
      </div>
    `;

    // Clicking any base node transitions directly to the Base Detail / Sub-Sector Selection screen!
    this.elPanelMap.querySelectorAll<HTMLButtonElement>('.fl-map-node').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.sectorId as FrontlineSave['selectedSectorId'] | undefined;
        if (!sid) return;
        this.cb.playClick();
        this.openBaseDetail(save, sid);
      });
    });

    this.elPanelMap.querySelector('#fl-btn-open-base-detail')?.addEventListener('click', () => {
      this.cb.playClick();
      this.openBaseDetail(save, selSec.id);
    });
  }

  private renderBaseDetailView(save: FrontlineSave, deployedCount: number): void {
    const selSec = save.sectors.find((s) => s.id === save.selectedSectorId) ?? save.sectors[0];
    const counts = getSectorCaptureCounts(selSec);
    const selSub = getSelectedSubSector(save);
    if (save.selectedSubSectorId !== selSub.id) {
      save.selectedSubSectorId = selSub.id;
    }

    const deployedUnits = save.roster.filter((u) => u.deployed && u.hpPct > 0 && u.pilot !== null);
    const walkerCount = deployedUnits.filter((u) => !getUnitClassSpec(u.classId).isTank).length;
    const tankCount = deployedUnits.filter((u) => getUnitClassSpec(u.classId).isTank).length;

    // SVG connecting lines between sequential sub-sectors inside this base
    const linesHtml = selSec.subSectors
      .slice(0, -1)
      .map((a, idx) => {
        const b = selSec.subSectors[idx + 1];
        return `<line x1="${a.posX}" y1="${a.posY}" x2="${b.posX}" y2="${b.posY}" />`;
      })
      .join('');

    const schematicNodesHtml = selSec.subSectors
      .map((sub) => {
        const isSel = sub.id === selSub.id;
        const isAlertTarget =
          save.baseDefenseAlert?.active &&
          save.baseDefenseAlert.mapId === selSec.id &&
          save.baseDefenseAlert.targetSubSectorId === sub.id;
        return `
          <button type="button"
            class="fl-sub-node ${sub.owner}${isSel ? ' selected' : ''}${isAlertTarget ? ' alert' : ''}"
            data-sub-id="${sub.id}"
            style="left:${sub.posX}%;top:${sub.posY}%;">
            <div class="fl-sub-node-top">
              <span>${sub.code}</span>
              <span class="fl-sub-badge ${sub.owner}">${isAlertTarget ? '⚠ 襲撃中' : sub.owner === 'ally' ? '味方確保' : '敵支配'}</span>
            </div>
            <div class="fl-sub-node-name">${sub.name}</div>
          </button>
        `;
      })
      .join('');

    const subCardsHtml = selSec.subSectors
      .map((sub) => {
        const isSel = sub.id === selSub.id;
        const actionTag = sub.owner === 'ally' ? 'エリア防衛' : sub.missionLabel;
        return `
          <button type="button" class="fl-sub-card ${sub.owner}${isSel ? ' selected' : ''}" data-sub-id="${sub.id}">
            <div class="fl-sub-card-head">
              <span class="fl-unit-code">${sub.code}</span>
              <span class="fl-sub-badge ${sub.owner}">${sub.owner === 'ally' ? '味方確保済' : '敵支配・制圧目標'}</span>
            </div>
            <div class="fl-sub-card-name">${sub.name}</div>
            <div class="fl-sub-card-meta">
              <span>${actionTag}</span>
              <span>脅威★${sub.threat} ／ 敵${sub.enemyWalkers + sub.enemyTanks}両</span>
            </div>
          </button>
        `;
      })
      .join('');

    const isEnemy = selSub.owner === 'enemy';
    const actionName = isEnemy ? selSub.missionLabel : 'エリア防衛';

    this.elPanelMap.innerHTML = `
      <div class="fl-base-detail">
        <div class="fl-detail-topbar">
          <div class="fl-detail-top-left">
            <button type="button" id="fl-btn-back-map" class="btn-secondary fl-btn-back-map">← 戦域マップへ戻る</button>
            <div>
              <div class="fl-dossier-kicker">${selSec.code} // 拠点内エリア制圧選択</div>
              <div class="fl-detail-base-title">${selSec.name}</div>
            </div>
          </div>
          <div class="fl-detail-counts">
            <div class="fl-count-pill ally">味方確保 <strong>${counts.owned} / ${counts.total} エリア</strong></div>
            <div class="fl-count-pill enemy">敵支配 <strong>残 ${counts.enemy} エリア</strong></div>
            <div class="fl-detail-pips">${selSec.subSectors
              .map(
                (sub) =>
                  `<span class="fl-pip ${sub.owner}${sub.id === selSub.id ? ' current' : ''}" title="${sub.name}"></span>`
              )
              .join('')}</div>
          </div>
        </div>

        <div class="fl-detail-grid">
          <div class="fl-detail-left">
            <div class="fl-map-canvas-box">
              <div class="fl-sec-bar">
                <span>拠点戦術配置図 // 制圧または防衛するエリアを選択してください</span>
                <span>選択中: ${selSub.code} ${selSub.name}</span>
              </div>
              <div class="fl-base-schematic">
                <svg class="fl-map-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
                  ${linesHtml}
                </svg>
                ${schematicNodesHtml}
              </div>
            </div>
            <div class="fl-sub-list">
              ${subCardsHtml}
            </div>
          </div>

          <div class="fl-sector-dossier">
            <div class="fl-dossier-kicker">${selSub.code} — ${isEnemy ? 'CRC占領エリア（制圧対象）' : 'NDC確保済みエリア（防衛可能）'}</div>
            <h3 class="fl-dossier-title">${selSub.name}</h3>
            <p class="fl-dossier-desc">${selSub.briefing}</p>
            <div class="fl-dossier-stats">
              <div><span>支配陣営</span><strong style="color:${isEnemy ? '#f59e8b' : 'var(--crt-green)'};">${isEnemy ? 'CRC敵軍 占領中' : 'NDC味方 確保済'}</strong></div>
              <div><span>作戦種別</span><strong style="color:var(--crt-amber-hi);">${actionName}（脅威★${selSub.threat}/5）</strong></div>
              <div><span>敵推定戦力</span><strong style="color:#f59e8b;">歩行機 ${selSub.enemyWalkers} ／ 戦車 ${selSub.enemyTanks}</strong></div>
              <div><span>勝利報奨</span><strong style="color:var(--crt-amber-hi);">+${selSub.rewardFunds} CR ／ +${selSub.rewardSupplies} SUP</strong></div>
            </div>
            <div class="fl-squad-preview">
              <div class="fl-sp-title">出撃予定・自軍戦力（計 ${deployedCount + 2}両 ＋ 予備サブ機 ${save.backupWalkers}機）</div>
              <div class="fl-sp-line">指揮官機: レン中尉 ＋ 副官機: クロガネ ／ 随伴歩行機: ${walkerCount}両 ／ 随伴戦車: ${tankCount}両</div>
              <div class="fl-sp-hint">${
                isEnemy
                  ? `※ このエリアを制圧すると ${selSec.name.split('・')[0]} の味方確保エリアが ${counts.owned} → ${Math.min(counts.total, counts.owned + 1)} / ${counts.total} に増加します。`
                  : `※ 確保済みエリアの防衛戦に出撃して報奨と経験値を獲得できます。`
              }</div>
            </div>
            ${
              save.phase === 'prep'
                ? `<button type="button" id="fl-btn-enter-war-here" class="btn-primary" style="width:100%;margin-top:6px;">戦争フェイズへ移行して出撃準備 ▶</button>`
                : `<button type="button" id="fl-btn-sub-deploy" class="btn-primary" style="width:100%;margin-top:6px;">「${selSub.name}」へ出撃（${actionName}） ▶</button>`
            }
          </div>
        </div>
      </div>
    `;

    this.elPanelMap.querySelector('#fl-btn-back-map')?.addEventListener('click', () => {
      this.cb.playClick();
      this.mapView = 'overview';
      debugLog('UI', '戦域マップ全体図へ戻る');
      this.render();
    });

    this.elPanelMap.querySelectorAll<HTMLButtonElement>('[data-sub-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const subId = btn.dataset.subId;
        if (!subId) return;
        this.cb.playClick();
        save.selectedSubSectorId = subId;
        debugLog('UI', `前線対象エリア選択: ${subId}`);
        this.cb.onSaveChanged();
        this.render();
      });
    });

    this.elPanelMap.querySelector('#fl-btn-enter-war-here')?.addEventListener('click', () => {
      this.cb.playClick();
      enterWarPhase(save);
      debugLog('MISSION', `前線作戦: 第${save.turn}週 戦争フェイズへ移行（拠点詳細から）`);
      this.cb.onSaveChanged();
      this.setToast(`戦争フェイズへ移行！「${selSub.name}」へ出撃できます。`);
      this.render();
    });

    this.elPanelMap.querySelector('#fl-btn-sub-deploy')?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onDeployOperation(false);
    });
  }

  private renderCompanyTab(save: FrontlineSave): void {
    const isPrep = save.phase === 'prep';
    const damagedCount = save.roster.filter((u) => u.hpPct < 100).length;
    const hqUpgrade = getHqUpgradeCost(save.hqLevel);
    const pt = save.pilotTraining;

    const rosterHtml = save.roster
      .map((u) => {
        const spec = getUnitClassSpec(u.classId);
        const mod = getUnitModSpec(u.modId);
        const rep = getUnitRepairCost(u);
        const hasPilot = u.pilot !== null;
        const p = u.pilot;
        const xpNeed = p ? getSquadPilotXpNeeded(p.level) : 100;
        const trainCost = p ? 180 + p.level * 55 : 0;

        const modButtons = UNIT_MODS.map(
          (m) => `<button type="button" class="fl-mini-btn${u.modId === m.id ? ' active' : ''}"
            data-act="mod" data-uid="${u.uid}" data-mod="${m.id}" ${!isPrep || u.modId === m.id ? 'disabled' : ''}
            title="${m.name}: ${m.description} (${m.costFunds}CR/${m.costSupplies}SUP)">${m.shortTag}</button>`
        ).join('');

        return `
          <div class="fl-unit-card${u.hpPct <= 0 ? ' wrecked' : ''}${!hasPilot ? ' no-pilot' : ''}">
            <div class="fl-unit-top">
              <div>
                <span class="fl-unit-code">${spec.code}</span>
                <strong>${u.callsign}</strong>
                <span class="fl-dim">${spec.roleLabel}</span>
              </div>
              <span class="fl-hp-pill ${u.hpPct > 60 ? 'good' : u.hpPct > 0 ? 'warn' : 'danger'}">
                ${u.hpPct > 0 ? `HP ${u.hpPct}%` : '機体大破'}
              </span>
            </div>
            <div class="fl-unit-pilot-row">
              ${
                p
                  ? `<span>搭乗: <strong>${p.name}</strong> (${getPilotRankLabel(p.level)} LV.${p.level} / XP ${p.xp}/${xpNeed})</span>`
                  : `<span style="color:var(--crt-red);font-weight:700;">⚠ パイロット戦死・空席（要新規配属）</span>`
              }
            </div>
            <div class="fl-unit-mod-row">
              <span class="fl-dim">換装[${mod.name}]:</span>
              <div class="fl-mod-btns">${modButtons}</div>
            </div>
            <div class="fl-unit-actions">
              <button type="button" class="fl-mini-btn${u.deployed ? ' active' : ''}" data-act="toggle" data-uid="${u.uid}" ${!hasPilot || u.hpPct <= 0 ? 'disabled' : ''}>
                ${u.deployed ? '出撃: ON' : '出撃: OFF'}
              </button>
              ${
                u.hpPct < 100
                  ? `<button type="button" class="fl-mini-btn warn" data-act="repair" data-uid="${u.uid}" ${!isPrep ? 'disabled' : ''}>修理 (${rep.funds}CR/${rep.supplies}SUP)</button>`
                  : ''
              }
              ${
                p
                  ? `<button type="button" class="fl-mini-btn" data-act="train-unit" data-uid="${u.uid}" ${!isPrep || p.level >= 10 ? 'disabled' : ''}>個別訓練 (${trainCost}CR)</button>`
                  : `<button type="button" class="fl-mini-btn cyan" data-act="assign-pilot" data-uid="${u.uid}" ${!isPrep ? 'disabled' : ''}>新パイロット配属 (待機1名)</button>`
              }
              <button type="button" class="fl-mini-btn danger" data-act="dismiss" data-uid="${u.uid}" ${!isPrep ? 'disabled' : ''}>除籍</button>
            </div>
          </div>
        `;
      })
      .join('');

    const catalogHtml = UNIT_CATALOG.map((c) => {
      const canRecruit =
        isPrep &&
        save.roster.length < save.maxUnitSlots &&
        save.personnel >= c.personnelReq &&
        save.funds >= c.recruitCost &&
        save.supplies >= c.supplyCost;
      return `
        <div class="fl-cat-card">
          <div class="fl-cat-top">
            <strong>${c.name}</strong>
            <span class="fl-unit-code">${c.roleLabel}</span>
          </div>
          <div class="fl-cat-desc">${c.description}</div>
          <div class="fl-cat-foot">
            <span class="fl-cat-cost">${c.recruitCost}CR / ${c.supplyCost}SUP / 待機${c.personnelReq}名</span>
            <button type="button" class="fl-mini-btn cyan" data-act="recruit" data-class="${c.id}" ${!canRecruit ? 'disabled' : ''}>配備</button>
          </div>
        </div>
      `;
    }).join('');

    this.elPanelCompany.innerHTML = `
      ${
        !isPrep
          ? `<div class="fl-phase-note">現在【戦争フェイズ】中です。整備・調達・新規配備は次週の【準備・整備フェイズ】で行えます。</div>`
          : ''
      }
      <div class="fl-prep-toolbar">
        <button type="button" class="fl-tool-btn" data-tool="repair-all" ${!isPrep || damagedCount === 0 ? 'disabled' : ''}>
          <strong>全部隊一括整備</strong><span>損傷機 ${damagedCount}両を修復</span>
        </button>
        <button type="button" class="fl-tool-btn" data-tool="procure" ${!isPrep || save.funds < 320 ? 'disabled' : ''}>
          <strong>補給物資調達</strong><span>320 CR → +35 SUP</span>
        </button>
        <button type="button" class="fl-tool-btn" data-tool="hire" ${!isPrep || save.funds < 260 || save.supplies < 10 ? 'disabled' : ''}>
          <strong>新規パイロット雇用</strong><span>260CR/10SUP → 待機+2名</span>
        </button>
        <button type="button" class="fl-tool-btn" data-tool="backup" ${!isPrep || save.backupWalkers >= MAX_BACKUP_WALKERS || save.funds < 420 || save.supplies < 18 ? 'disabled' : ''}>
          <strong>予備サブ機体 搬入 (${save.backupWalkers}/${MAX_BACKUP_WALKERS})</strong><span>420CR/18SUP → 後方乗換+1機</span>
        </button>
        <button type="button" class="fl-tool-btn" data-tool="hq" ${!isPrep || !hqUpgrade || save.funds < hqUpgrade.funds || save.supplies < hqUpgrade.supplies ? 'disabled' : ''}>
          <strong>司令部増築 Lv.${save.hqLevel}</strong><span>${hqUpgrade ? `${hqUpgrade.funds}CR/${hqUpgrade.supplies}SUP → 枠${hqUpgrade.nextSlots}` : '最大拡張済'}</span>
        </button>
      </div>

      <div class="fl-training-strip">
        <span class="fl-tr-title">中隊戦術訓練（指揮Lv.${pt.commandLevel}）</span>
        <button type="button" class="fl-mini-btn" data-train="gunnery" ${!isPrep || pt.gunneryLv >= 5 ? 'disabled' : ''}>
          射撃訓練 LV.${pt.gunneryLv}/5 (+${pt.gunneryLv * 6}%火力) [${340 + pt.gunneryLv * 180}CR]
        </button>
        <button type="button" class="fl-mini-btn" data-train="armor" ${!isPrep || pt.armorLv >= 5 ? 'disabled' : ''}>
          装甲防御 LV.${pt.armorLv}/5 (+${pt.armorLv * 7}%耐久) [${340 + pt.armorLv * 180}CR]
        </button>
        <button type="button" class="fl-mini-btn" data-train="tactics" ${!isPrep || pt.tacticsLv >= 5 ? 'disabled' : ''}>
          機甲戦術 LV.${pt.tacticsLv}/5 (+${pt.tacticsLv * 5}%機動) [${340 + pt.tacticsLv * 180}CR]
        </button>
      </div>

      <div class="fl-company-split">
        <div class="fl-company-col">
          <div class="fl-col-head">保有中隊ロスター（${save.roster.length} / ${save.maxUnitSlots}両）— 撃破時パイロットは完全ロスト（退避生還あり）</div>
          <div class="fl-roster-list">${rosterHtml}</div>
        </div>
        <div class="fl-company-col">
          <div class="fl-col-head">新規 歩行機・主力戦車 配備カタログ（待機パイロット: ${save.personnel}名）</div>
          <div class="fl-catalog-list">${catalogHtml}</div>
        </div>
      </div>
    `;

    // Bind toolbar buttons
    this.elPanelCompany.querySelector('[data-tool="repair-all"]')?.addEventListener('click', () => {
      const n = repairAllStrategicUnits(save);
      if (n > 0) {
        this.cb.playPurchase();
        debugLog('UI', `前線中隊一括整備: ${n}両修復 (残資金:${save.funds}CR)`);
        this.setToast(`損傷機 ${n}両を一括整備しました。`);
        this.cb.onSaveChanged();
        this.render();
      } else {
        this.cb.playAlarm();
        this.setToast('資金または物資が不足しています。', true);
      }
    });
    this.elPanelCompany.querySelector('[data-tool="procure"]')?.addEventListener('click', () => {
      const r = procureFrontlineSupplies(save);
      r.ok ? this.cb.playPurchase() : this.cb.playAlarm();
      this.setToast(r.msg, !r.ok);
      if (r.ok) {
        debugLog('UI', `前線物資調達: ${r.msg}`);
        this.cb.onSaveChanged();
        this.render();
      }
    });
    this.elPanelCompany.querySelector('[data-tool="hire"]')?.addEventListener('click', () => {
      const r = recruitFrontlinePersonnel(save);
      r.ok ? this.cb.playPurchase() : this.cb.playAlarm();
      this.setToast(r.msg, !r.ok);
      if (r.ok) {
        debugLog('UI', `前線パイロット雇用: ${r.msg}`);
        this.cb.onSaveChanged();
        this.render();
      }
    });
    this.elPanelCompany.querySelector('[data-tool="backup"]')?.addEventListener('click', () => {
      const r = buyBackupWalker(save);
      r.ok ? this.cb.playPurchase() : this.cb.playAlarm();
      this.setToast(r.msg, !r.ok);
      if (r.ok) {
        debugLog('UI', `予備サブ機体搬入: ${r.msg}`);
        this.cb.onSaveChanged();
        this.render();
      }
    });
    this.elPanelCompany.querySelector('[data-tool="hq"]')?.addEventListener('click', () => {
      const ok = upgradeFrontlineHq(save);
      ok ? this.cb.playPurchase() : this.cb.playAlarm();
      this.setToast(ok ? `司令部Lv.${save.hqLevel}へ増築完了！` : '資金または物資が不足しています。', !ok);
      if (ok) {
        debugLog('UI', `前線司令部増築: Lv.${save.hqLevel} (最大枠:${save.maxUnitSlots}両)`);
        this.cb.onSaveChanged();
        this.render();
      }
    });

    // Bind company training
    this.elPanelCompany.querySelectorAll<HTMLButtonElement>('[data-train]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = btn.dataset.train as 'gunnery' | 'armor' | 'tactics';
        const r = trainFrontlinePilot(save, st);
        r.ok ? this.cb.playPurchase() : this.cb.playAlarm();
        this.setToast(r.msg, !r.ok);
        if (r.ok) {
          debugLog('UI', `中隊訓練実施 (${st}): ${r.msg}`);
          this.cb.onSaveChanged();
          this.render();
        }
      });
    });

    // Bind roster actions
    this.elPanelCompany.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        const uid = btn.dataset.uid ?? '';
        if (act === 'toggle') {
          const u = save.roster.find((x) => x.uid === uid);
          if (u && u.pilot && u.hpPct > 0) {
            u.deployed = !u.deployed;
            debugLog('UI', `中隊出撃切替: ${u.callsign} → ${u.deployed ? '出撃ON' : '出撃OFF'}`);
            this.cb.playClick();
            this.cb.onSaveChanged();
            this.render();
          }
        } else if (act === 'repair') {
          const u = save.roster.find((x) => x.uid === uid);
          const ok = repairStrategicUnit(save, uid);
          ok ? this.cb.playPurchase() : this.cb.playAlarm();
          this.setToast(ok ? '機体修理完了！' : '資金または物資が不足しています。', !ok);
          if (ok) {
            debugLog('UI', `中隊機体修理: ${u?.callsign ?? uid}`);
            this.cb.onSaveChanged();
            this.render();
          }
        } else if (act === 'train-unit') {
          const r = trainIndividualSquadPilot(save, uid);
          r.ok ? this.cb.playPurchase() : this.cb.playAlarm();
          this.setToast(r.msg, !r.ok);
          if (r.ok) {
            debugLog('UI', `個別パイロット訓練: ${r.msg}`);
            this.cb.onSaveChanged();
            this.render();
          }
        } else if (act === 'assign-pilot') {
          const r = assignNewPilotToUnit(save, uid);
          r.ok ? this.cb.playPurchase() : this.cb.playAlarm();
          this.setToast(r.msg, !r.ok);
          if (r.ok) {
            debugLog('UI', `新パイロット配属: ${r.msg}`);
            this.cb.onSaveChanged();
            this.render();
          }
        } else if (act === 'mod') {
          const modId = btn.dataset.mod as UnitModId;
          const r = applyUnitCustomMod(save, uid, modId);
          r.ok ? this.cb.playPurchase() : this.cb.playAlarm();
          this.setToast(r.msg, !r.ok);
          if (r.ok) {
            debugLog('UI', `中隊機体換装: ${r.msg}`);
            this.cb.onSaveChanged();
            this.render();
          }
        } else if (act === 'dismiss') {
          const idx = save.roster.findIndex((x) => x.uid === uid);
          if (idx >= 0) {
            const removed = save.roster.splice(idx, 1)[0];
            if (removed.pilot) save.personnel += 1;
            debugLog('UI', `中隊機体除籍: ${removed.callsign}`);
            this.cb.playClick();
            this.setToast(`${removed.callsign} を除籍しました。`);
            this.cb.onSaveChanged();
            this.render();
          }
        } else if (act === 'recruit') {
          const cid = btn.dataset.class as UnitClassId;
          const r = recruitStrategicUnit(save, cid);
          r.ok ? this.cb.playPurchase() : this.cb.playAlarm();
          this.setToast(r.ok ? `${getUnitClassSpec(cid).name} を配備しました！` : (r.reason ?? '配備不可'), !r.ok);
          if (r.ok) {
            debugLog('UI', `新規機体配備: ${getUnitClassSpec(cid).name} (中隊計${save.roster.length}両)`);
            this.cb.onSaveChanged();
            this.render();
          }
        }
      });
    });
  }

  private renderLogTab(save: FrontlineSave): void {
    const kiaHtml =
      save.kiaMemorial.length === 0
        ? `<div class="fl-empty-note">現在まで戦没者なし — 全員生還を維持中</div>`
        : save.kiaMemorial
            .map(
              (k) => `
                <div class="fl-kia-row">
                  <strong>† ${k.name}</strong> (${getPilotRankLabel(k.level)} LV.${k.level} / ${k.unitCallsign})
                  <span class="fl-dim">第${k.turn}週 ${k.battleTitle}にて戦死</span>
                </div>
              `
            )
            .join('');

    const logHtml = save.battleLog
      .map((line) => `<div class="fl-log-item">${line}</div>`)
      .join('');

    this.elPanelLog.innerHTML = `
      <div class="fl-log-split">
        <div class="fl-log-col">
          <div class="fl-col-head">戦況日誌（自軍＆CRC敵軍AI記録）— 勝利:${save.battlesWon} / 敗退:${save.battlesLost} / 総撃破:${save.totalKills}両</div>
          <div class="fl-log-list">${logHtml}</div>
        </div>
        <div class="fl-log-col">
          <div class="fl-col-head">戦没者名簿 // KIA MEMORIAL（完全ロスト記録: ${save.kiaMemorial.length}名）</div>
          <div class="fl-kia-list">${kiaHtml}</div>
          <div class="fl-lore-box">
            <strong>2142年 アッシュベルト戦役 — NDC第4機甲偵察大隊記録</strong><br>
            本編（2148年）の6年前、レン・カガミ中尉と副官ヴァルター・クロガネが正規軍特務中隊「アイアン・ハウンド」を率い、
            無数の歩行機と主力戦車が入り乱れる泥沼の前線へ投入されていた時代の作戦記録。
          </div>
        </div>
      </div>
    `;
  }
}

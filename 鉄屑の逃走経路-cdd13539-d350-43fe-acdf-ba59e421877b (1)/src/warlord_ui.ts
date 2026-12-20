import {
  adoptProposal,
  applyWarlordBattleOutcome,
  assignOfficerRole,
  buildCastleFacility,
  computeCastleMonthlyIncome,
  computePlayerMonthlySummary,
  createDefaultWarlordSave,
  developDistrict,
  dismissProposal,
  formAlliance,
  formatWarlordDate,
  getCastleById,
  getCastleOfficers,
  getOfficerById,
  getPlayerCastles,
  getSeasonLabel,
  initTacticalCommandBattle,
  launchMarch,
  levyCastleTroops,
  negotiateTruce,
  requestReinforcements,
  stepTacticalCommandBattle,
  tickWarlordRealTime,
  toggleGoodwill,
  WARLORD_FACILITIES,
  WARLORD_TRAITS,
  WARLORD_UNIT_LABELS,
  WarlordClanId,
  WarlordDistrictKind,
  WarlordFacilityId,
  WarlordPendingBattle,
  WarlordSave,
  WarlordTacticId,
} from './warlord.js';

export type WarlordTabId = 'domain' | 'council' | 'diplomacy' | 'officers' | 'march';

export interface WarlordUiHooks {
  getSave: () => WarlordSave;
  setSave: (next: WarlordSave) => void;
  persist: () => void;
  onDeploy3DBattle: (battle: WarlordPendingBattle) => void;
  onReturnTitle: () => void;
  playClick: () => void;
  playPurchase: () => void;
  playAlarm: () => void;
}

export class WarlordUiController {
  private readonly hooks: WarlordUiHooks;
  private visible = false;
  private activeTab: WarlordTabId = 'domain';
  private selectedCastleId = 'c_kurogane';
  private marchFromCastleId = 'c_kurogane';
  private marchTargetCastleId = '';
  private marchOfficerIds = new Set<string>(['off_muneyoshi', 'off_takamaru']);
  private marchTroopRatio = 0.65;
  private speed: 0 | 1 | 2 = 1;
  private timerId: number | null = null;
  private lastTickMs = 0;
  private toastMsg = '';
  private toastKind: 'good' | 'warn' | 'info' = 'info';
  private toastUntil = 0;
  private mapOnlyDirty = false;
  private lastMonthKey = '';

  constructor(hooks: WarlordUiHooks) {
    this.hooks = hooks;
    this.wireStaticButtons();
  }

  private wireStaticButtons(): void {
    document.querySelectorAll<HTMLButtonElement>('.wl-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.playClick();
        const tab = btn.dataset.wlTab as WarlordTabId | undefined;
        if (tab) {
          this.activeTab = tab;
          this.render();
        }
      });
    });

    document.getElementById('wl-btn-pause')?.addEventListener('click', () => {
      this.hooks.playClick();
      this.setSpeed(0);
    });
    document.getElementById('wl-btn-1x')?.addEventListener('click', () => {
      this.hooks.playClick();
      this.setSpeed(1);
    });
    document.getElementById('wl-btn-2x')?.addEventListener('click', () => {
      this.hooks.playClick();
      this.setSpeed(2);
    });
    document.getElementById('wl-btn-back-title')?.addEventListener('click', () => {
      this.hooks.playClick();
      this.setVisible(false);
      this.hooks.onReturnTitle();
    });
    document.getElementById('wl-btn-reset')?.addEventListener('click', () => {
      this.hooks.playClick();
      const fresh = createDefaultWarlordSave();
      this.hooks.setSave(fresh);
      this.hooks.persist();
      this.selectedCastleId = 'c_kurogane';
      this.marchFromCastleId = 'c_kurogane';
      this.marchTargetCastleId = '';
      this.marchOfficerIds = new Set(['off_muneyoshi', 'off_takamaru']);
      this.showToast('新たな覇道キャンペーンを開始しました。', 'good');
      this.render();
    });
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) {
      this.startLoop();
      this.render();
    } else {
      this.stopLoop();
    }
  }

  public openDefault(): void {
    this.activeTab = 'domain';
    const save = this.hooks.getSave();
    if (!getCastleById(save, this.selectedCastleId)) {
      this.selectedCastleId = getPlayerCastles(save)[0]?.id ?? save.castles[0]?.id ?? 'c_kurogane';
    }
    this.setVisible(true);
  }

  public showToast(msg: string, kind: 'good' | 'warn' | 'info' = 'info'): void {
    this.toastMsg = msg;
    this.toastKind = kind;
    this.toastUntil = performance.now() + 4200;
    this.renderToast();
  }

  public setSpeed(speed: 0 | 1 | 2): void {
    this.speed = speed;
    document.getElementById('wl-btn-pause')?.classList.toggle('active', speed === 0);
    document.getElementById('wl-btn-1x')?.classList.toggle('active', speed === 1);
    document.getElementById('wl-btn-2x')?.classList.toggle('active', speed === 2);
  }

  private startLoop(): void {
    if (this.timerId !== null) return;
    this.lastTickMs = performance.now();
    this.timerId = window.setInterval(() => {
      this.onTick();
    }, 100);
  }

  private stopLoop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private onTick(): void {
    if (!this.visible) return;
    const now = performance.now();
    const dt = Math.min(0.25, (now - this.lastTickMs) / 1000);
    this.lastTickMs = now;

    if (this.toastMsg && now > this.toastUntil) {
      this.toastMsg = '';
      this.renderToast();
    }

    const save = this.hooks.getSave();
    if (this.speed === 0 || save.pendingBattle || save.unified) return;

    const scaledDt = dt * (this.speed === 2 ? 2.0 : 1.0);
    const res = tickWarlordRealTime(save, scaledDt);
    if (res.monthChanged) {
      this.hooks.persist();
      this.render();
    } else if (res.battleTriggered) {
      this.hooks.persist();
      this.render();
    } else {
      // Lightweight live update: progress bar & map army positions
      this.updateLiveClockAndMap();
    }
  }

  private updateLiveClockAndMap(): void {
    const save = this.hooks.getSave();
    const bar = document.getElementById('wl-month-fill') as HTMLElement | null;
    if (bar) {
      bar.style.width = `${Math.round(save.dayProgress * 100)}%`;
    }
    if (save.armies.length > 0 || this.mapOnlyDirty) {
      this.mapOnlyDirty = false;
      this.renderStrategicMap();
    }
  }

  private renderToast(): void {
    const el = document.getElementById('wl-toast');
    if (!el) return;
    if (!this.toastMsg) {
      el.classList.add('hidden');
      return;
    }
    el.className = `wl-toast ${this.toastKind}`;
    el.textContent = this.toastMsg;
  }

  public render(): void {
    const save = this.hooks.getSave();
    const summary = computePlayerMonthlySummary(save);
    const playerCastles = getPlayerCastles(save);
    const season = getSeasonLabel(save.month);

    // Header date & resources
    const elDate = document.getElementById('wl-date');
    if (elDate) {
      elDate.innerHTML = `鉄暦${save.year}年 ${save.month}月 <span style="color:${season.color};">【${season.name}】</span>`;
    }
    const bar = document.getElementById('wl-month-fill') as HTMLElement | null;
    if (bar) bar.style.width = `${Math.round(save.dayProgress * 100)}%`;

    const setTxt = (id: string, txt: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    setTxt(
      'wl-funds',
      `${save.funds.toLocaleString()} (${summary.netFunds >= 0 ? '+' : ''}${summary.netFunds}/月)`
    );
    setTxt(
      'wl-food',
      `${save.food.toLocaleString()} (${summary.netFood >= 0 ? '+' : ''}${summary.netFood}/月)`
    );
    setTxt('wl-labor', `${save.labor} / ${save.maxLabor}`);
    setTxt('wl-castles-count', `${playerCastles.length} / ${save.castles.length}城`);
    setTxt('wl-troops-total', `${summary.totalTroops.toLocaleString()}兵`);

    this.setSpeed(this.speed);

    // Tabs & proposal badge
    document.querySelectorAll<HTMLButtonElement>('.wl-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.wlTab === this.activeTab);
    });
    const badge = document.getElementById('wl-council-badge');
    if (badge) {
      badge.textContent = `${save.proposals.length}`;
      badge.classList.toggle('hidden', save.proposals.length === 0);
    }

    this.renderStrategicMap();
    this.renderLogs();
    this.renderRightPanel();
    this.renderBattleModal();
    this.renderToast();

    const elUnified = document.getElementById('wl-unified-banner');
    if (elUnified) {
      elUnified.classList.toggle('hidden', !save.unified);
    }
    this.lastMonthKey = `${save.year}-${save.month}`;
  }

  private renderStrategicMap(): void {
    const svg = document.getElementById('wl-map-svg');
    if (!svg) return;
    const save = this.hooks.getSave();
    const selCastle = getCastleById(save, this.selectedCastleId);

    // Build routes (deduplicated)
    const drawnPairs = new Set<string>();
    const routeLines: string[] = [];
    for (const c of save.castles) {
      for (const nid of c.neighbors) {
        const key = c.id < nid ? `${c.id}|${nid}` : `${nid}|${c.id}`;
        if (drawnPairs.has(key)) continue;
        drawnPairs.add(key);
        const nb = getCastleById(save, nid);
        if (!nb) continue;
        const isAdjSel = selCastle && (c.id === selCastle.id || nb.id === selCastle.id);
        routeLines.push(
          `<line x1="${c.x}" y1="${c.y}" x2="${nb.x}" y2="${nb.y}" class="wl-route${isAdjSel ? ' active' : ''}" />`
        );
      }
    }

    // Build castle nodes
    const castleNodes: string[] = [];
    for (const c of save.castles) {
      const clan = save.clans[c.clanId];
      const isSelected = c.id === this.selectedCastleId;
      const { lord } = getCastleOfficers(save, c.id);
      const isPlayer = c.clanId === 'kurogane';
      castleNodes.push(`
        <g class="wl-castle-node${isSelected ? ' selected' : ''}" data-castle-id="${c.id}" transform="translate(${c.x}, ${c.y})">
          ${isSelected ? `<circle r="5.3" class="wl-castle-ring" />` : ''}
          <circle r="3.4" fill="#121510" stroke="${clan.color}" stroke-width="${isPlayer ? 0.9 : 0.7}" />
          <rect x="-2.1" y="-2.1" width="4.2" height="4.2" fill="${clan.color}" opacity="0.28" transform="rotate(45)" />
          <text y="0.9" text-anchor="middle" class="wl-castle-mon" fill="${clan.color}">${clan.shortName.slice(0, 1)}</text>
          <rect x="-8.5" y="4.1" width="17" height="4.6" rx="0.8" fill="rgba(10,12,9,0.88)" stroke="${clan.color}" stroke-width="0.3" />
          <text y="6.3" text-anchor="middle" class="wl-castle-name">${c.name}</text>
          <text y="8.2" text-anchor="middle" class="wl-castle-troops">${c.troops}兵${lord ? ' ★' : ''}</text>
        </g>
      `);
    }

    // Build marching army tokens
    const armyTokens: string[] = [];
    for (const a of save.armies) {
      const from = getCastleById(save, a.fromCastleId);
      const to = getCastleById(save, a.toCastleId);
      if (!from || !to) continue;
      const ax = from.x + (to.x - from.x) * a.progress;
      const ay = from.y + (to.y - from.y) * a.progress;
      const clan = save.clans[a.clanId];
      armyTokens.push(`
        <g class="wl-army-token" transform="translate(${ax.toFixed(2)}, ${ay.toFixed(2)})">
          <circle r="2.2" fill="${clan.color}" stroke="#ffffff" stroke-width="0.45" />
          <rect x="-5.5" y="-5.6" width="11" height="2.8" rx="0.6" fill="rgba(10,12,9,0.92)" stroke="${clan.color}" stroke-width="0.3" />
          <text y="-3.7" text-anchor="middle" class="wl-army-label" fill="#fff">${clan.shortName} ${a.troops}</text>
        </g>
      `);
    }

    svg.innerHTML = `
      <defs>
        <pattern id="wlGrid" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(196,202,184,0.06)" stroke-width="0.25" />
        </pattern>
      </defs>
      <rect width="100" height="100" fill="url(#wlGrid)" />
      <!-- Subtle Island Silhouette -->
      <path d="M 8 54 Q 14 26 38 11 Q 66 8 89 19 Q 94 46 88 82 Q 62 91 25 83 Q 10 73 8 54 Z"
            fill="rgba(34, 40, 30, 0.42)" stroke="rgba(217, 150, 59, 0.22)" stroke-width="0.45" />
      <g class="wl-routes-layer">${routeLines.join('')}</g>
      <g class="wl-castles-layer">${castleNodes.join('')}</g>
      <g class="wl-armies-layer">${armyTokens.join('')}</g>
    `;

    svg.querySelectorAll<SVGGElement>('.wl-castle-node').forEach((node) => {
      node.addEventListener('click', () => {
        const cid = node.dataset.castleId;
        if (!cid) return;
        this.hooks.playClick();
        this.selectedCastleId = cid;
        const c = getCastleById(save, cid);
        if (c && c.clanId === 'kurogane') {
          this.marchFromCastleId = cid;
        } else if (c && c.clanId !== 'kurogane') {
          this.marchTargetCastleId = cid;
        }
        this.render();
      });
    });
  }

  private renderLogs(): void {
    const el = document.getElementById('wl-log-list');
    if (!el) return;
    const save = this.hooks.getSave();
    el.innerHTML = save.logs
      .slice(0, 12)
      .map(
        (l) =>
          `<div class="wl-log-item ${l.kind}"><span class="wl-log-date">${l.dateText}</span>${l.text}</div>`
      )
      .join('');
  }

  private renderRightPanel(): void {
    const body = document.getElementById('wl-drawer-body');
    if (!body) return;
    if (this.activeTab === 'domain') this.renderDomainPanel(body);
    else if (this.activeTab === 'council') this.renderCouncilPanel(body);
    else if (this.activeTab === 'diplomacy') this.renderDiplomacyPanel(body);
    else if (this.activeTab === 'officers') this.renderOfficersPanel(body);
    else this.renderMarchPanel(body);
  }

  private renderDomainPanel(body: HTMLElement): void {
    const save = this.hooks.getSave();
    const castle = getCastleById(save, this.selectedCastleId) ?? save.castles[0];
    const clan = save.clans[castle.clanId];
    const isPlayer = castle.clanId === 'kurogane';
    const { lord, magistrate } = getCastleOfficers(save, castle.id);
    const inc = computeCastleMonthlyIncome(save, castle);
    const playerOfficers = save.officers.filter((o) => o.clanId === 'kurogane');

    const devBtn = (kind: WarlordDistrictKind, label: string, lv: number, desc: string) => {
      const cost = 220 + lv * 110;
      const disabled = !isPlayer || lv >= 5 || save.funds < cost || save.labor < 1;
      return `
        <div class="wl-dev-card">
          <div class="wl-dev-head"><span>${label}</span><strong>Lv.${lv} / 5</strong></div>
          <div class="wl-dev-desc">${desc}</div>
          <button type="button" class="wl-btn-sm wl-dev-btn" data-dev="${kind}" ${disabled ? 'disabled' : ''}>
            ${lv >= 5 ? '開発完了' : `開発 (資金${cost} / 労力1)`}
          </button>
        </div>
      `;
    };

    body.innerHTML = `
      <div class="wl-card wl-castle-hero" style="border-left:3px solid ${clan.color};">
        <div class="wl-card-top">
          <div>
            <div class="wl-castle-title">${castle.name} <span class="wl-sub-tag">${castle.region}</span></div>
            <div class="wl-castle-owner" style="color:${clan.color};">支配勢力: ${clan.name}（当主: ${clan.lordName}）</div>
          </div>
          ${
            !isPlayer
              ? `<button type="button" id="wl-quick-march" class="wl-btn-accent">この城へ出陣編成</button>`
              : `<button type="button" id="wl-btn-levy" class="wl-btn-sm" ${save.funds < 240 || save.food < 200 || save.labor < 1 ? 'disabled' : ''}>緊急徴兵 (+420兵)</button>`
          }
        </div>
        <div class="wl-stat-grid">
          <div class="wl-stat-box"><span>駐留兵力</span><strong>${castle.troops} / ${castle.maxTroops}</strong></div>
          <div class="wl-stat-box"><span>城耐久</span><strong>${castle.defense} / ${castle.maxDefense}</strong></div>
          <div class="wl-stat-box"><span>月収資金</span><strong>+${inc.funds}</strong></div>
          <div class="wl-stat-box"><span>月収兵糧</span><strong>+${inc.food}</strong></div>
        </div>
      </div>

      ${
        isPlayer
          ? `
        <div class="wl-section-title">城主・領主の任命（内政・防衛に反映）</div>
        <div class="wl-assign-grid">
          <label class="wl-select-row">
            <span>城主（防衛・統率）</span>
            <select id="wl-sel-lord" class="wl-select">
              <option value="">-- 未任命 --</option>
              ${playerOfficers
                .map(
                  (o) =>
                    `<option value="${o.id}" ${lord?.id === o.id ? 'selected' : ''}>${o.name}（統${o.leadership}/内${o.politics}・${WARLORD_TRAITS[o.traitId].name}）</option>`
                )
                .join('')}
            </select>
          </label>
          <label class="wl-select-row">
            <span>領主（郡開発・収入）</span>
            <select id="wl-sel-magistrate" class="wl-select">
              <option value="">-- 未任命 --</option>
              ${playerOfficers
                .map(
                  (o) =>
                    `<option value="${o.id}" ${magistrate?.id === o.id ? 'selected' : ''}>${o.name}（内${o.politics}/知${o.intellect}・${WARLORD_TRAITS[o.traitId].name}）</option>`
                )
                .join('')}
            </select>
          </label>
        </div>

        <div class="wl-section-title">郡開発（農業・商業・軍備）</div>
        <div class="wl-dev-grid">
          ${devBtn('agri', '農業郡', castle.agriLv, '兵糧収入を拡大（秋は収穫+35%）')}
          ${devBtn('comm', '商業郡', castle.commLv, '毎月の資金収入を拡大')}
          ${devBtn('mil', '軍備郡', castle.milLv, '最大兵力+450・城耐久+180・即時+200兵')}
        </div>

        <div class="wl-section-title">城下施設建築（${castle.facilities.length} / 3枠）</div>
        <div class="wl-fac-list">
          ${(Object.keys(WARLORD_FACILITIES) as WarlordFacilityId[])
            .map((fid) => {
              const f = WARLORD_FACILITIES[fid];
              const built = castle.facilities.includes(fid);
              const canBuild = !built && castle.facilities.length < 3 && save.funds >= f.costFunds && save.labor >= f.costLabor;
              return `
                <div class="wl-fac-row${built ? ' built' : ''}">
                  <div>
                    <div class="wl-fac-name">${f.name} ${built ? '<span class="wl-pill-good">建設済</span>' : ''}</div>
                    <div class="wl-fac-desc">${f.summary}</div>
                  </div>
                  ${
                    built
                      ? ''
                      : `<button type="button" class="wl-btn-sm wl-build-fac" data-fac="${fid}" ${canBuild ? '' : 'disabled'}>建築 (${f.costFunds}金/${f.costLabor}労)</button>`
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      `
          : `
        <div class="wl-card">
          <div class="wl-section-title" style="margin-top:0;">敵城情報</div>
          <p class="wl-desc">城主: ${lord ? `${lord.name}（特性: ${WARLORD_TRAITS[lord.traitId].name}）` : '守備隊駐留中'}</p>
          <p class="wl-desc">隣接城: ${castle.neighbors.map((nid) => getCastleById(save, nid)?.name ?? nid).join(' / ')}</p>
          <p class="wl-desc" style="color:var(--crt-amber);">自領の隣接城から「出陣」タブで攻略部隊を編成できます。または「外交」タブで親善・同盟を結ぶことも可能です。</p>
        </div>
      `
      }
    `;

    body.querySelector('#wl-quick-march')?.addEventListener('click', () => {
      this.hooks.playClick();
      this.marchTargetCastleId = castle.id;
      const adjOwn = castle.neighbors.find((nid) => getCastleById(save, nid)?.clanId === 'kurogane');
      if (adjOwn) this.marchFromCastleId = adjOwn;
      this.activeTab = 'march';
      this.render();
    });

    body.querySelector('#wl-btn-levy')?.addEventListener('click', () => {
      const r = levyCastleTroops(save, castle.id);
      if (r.ok) {
        this.hooks.playPurchase();
        this.hooks.persist();
        this.showToast(r.message, 'good');
      } else {
        this.hooks.playAlarm();
        this.showToast(r.message, 'warn');
      }
      this.render();
    });

    const selLord = body.querySelector('#wl-sel-lord') as HTMLSelectElement | null;
    selLord?.addEventListener('change', () => {
      this.hooks.playClick();
      if (selLord.value) {
        assignOfficerRole(save, selLord.value, castle.id, 'lord');
      } else if (lord) {
        assignOfficerRole(save, lord.id, null, 'unassigned');
      }
      this.hooks.persist();
      this.render();
    });

    const selMag = body.querySelector('#wl-sel-magistrate') as HTMLSelectElement | null;
    selMag?.addEventListener('change', () => {
      this.hooks.playClick();
      if (selMag.value) {
        assignOfficerRole(save, selMag.value, castle.id, 'magistrate');
      } else if (magistrate) {
        assignOfficerRole(save, magistrate.id, null, 'unassigned');
      }
      this.hooks.persist();
      this.render();
    });

    body.querySelectorAll<HTMLButtonElement>('.wl-dev-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.dev as WarlordDistrictKind;
        const r = developDistrict(save, castle.id, kind);
        if (r.ok) {
          this.hooks.playPurchase();
          this.hooks.persist();
          this.showToast(r.message, 'good');
        } else {
          this.hooks.playAlarm();
          this.showToast(r.message, 'warn');
        }
        this.render();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('.wl-build-fac').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.fac as WarlordFacilityId;
        const r = buildCastleFacility(save, castle.id, fid);
        if (r.ok) {
          this.hooks.playPurchase();
          this.hooks.persist();
          this.showToast(r.message, 'good');
        } else {
          this.hooks.playAlarm();
          this.showToast(r.message, 'warn');
        }
        this.render();
      });
    });
  }

  private renderCouncilPanel(body: HTMLElement): void {
    const save = this.hooks.getSave();
    if (save.proposals.length === 0) {
      body.innerHTML = `
        <div class="wl-card">
          <div class="wl-section-title" style="margin-top:0;">家臣からの具申（評定）</div>
          <p class="wl-desc">現在、待機中の具申はありません。月が進むと家臣たちが領国の状況を分析し、新たな具申を提出します。</p>
        </div>
      `;
      return;
    }

    body.innerHTML = `
      <div class="wl-section-title" style="margin-top:0;">家臣のAI具申（${save.proposals.length}件）</div>
      <div class="wl-proposal-list">
        ${save.proposals
          .map((p) => {
            const off = getOfficerById(save, p.officerId);
            const trait = off ? WARLORD_TRAITS[off.traitId] : null;
            const canAdopt = save.funds >= p.costFunds && save.labor >= p.costLabor;
            return `
              <div class="wl-card wl-proposal-card">
                <div class="wl-card-top">
                  <div class="wl-prop-title">${p.title}</div>
                  <span class="wl-cost-pill">資金${p.costFunds} / 労力${p.costLabor}</span>
                </div>
                <div class="wl-prop-author">進言者: <strong>${p.officerName}</strong>${trait ? ` 【${trait.name}】` : ''}</div>
                <div class="wl-prop-reason">${p.reason}</div>
                <div class="wl-prop-actions">
                  <button type="button" class="wl-btn-accent wl-adopt-prop" data-prop-id="${p.id}" ${canAdopt ? '' : 'disabled'}>採用して実行</button>
                  <button type="button" class="wl-btn-sm wl-dismiss-prop" data-prop-id="${p.id}">却下</button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('.wl-adopt-prop').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.propId!;
        const r = adoptProposal(save, pid);
        if (r.ok) {
          this.hooks.playPurchase();
          this.hooks.persist();
          this.showToast(r.message, 'good');
        } else {
          this.hooks.playAlarm();
          this.showToast(r.message, 'warn');
        }
        this.render();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('.wl-dismiss-prop').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.playClick();
        dismissProposal(save, btn.dataset.propId!);
        this.hooks.persist();
        this.render();
      });
    });
  }

  private renderDiplomacyPanel(body: HTMLElement): void {
    const save = this.hooks.getSave();
    const rivals: WarlordClanId[] = ['soukai', 'shiramine', 'koujin', 'akaboshi'];

    body.innerHTML = `
      <div class="wl-section-title" style="margin-top:0;">外交交渉（親善・同盟・援軍・停戦）</div>
      ${
        save.reinforcementPool > 0
          ? `<div class="wl-banner-good">同盟援軍待機中: +${save.reinforcementPool}兵（次期攻城戦に自動参戦）</div>`
          : ''
      }
      <div class="wl-dip-list">
        ${rivals
          .map((cid) => {
            const clan = save.clans[cid];
            const dip = save.diplomacy[cid];
            const castles = save.castles.filter((c) => c.clanId === cid);
            const totalTroops = castles.reduce((a, c) => a + c.troops, 0);
            const eliminated = castles.length === 0;
            const relLabel =
              dip.allianceMonths > 0
                ? `同盟中 (残${dip.allianceMonths}ヶ月)`
                : dip.truceMonths > 0
                ? `停戦中 (残${dip.truceMonths}ヶ月)`
                : dip.relation === 'hostile'
                ? '敵対'
                : '中立';

            return `
              <div class="wl-card" style="border-left:3px solid ${clan.color};opacity:${eliminated ? 0.5 : 1};">
                <div class="wl-card-top">
                  <div>
                    <div class="wl-castle-title" style="color:${clan.color};">${clan.name} <span class="wl-sub-tag">当主: ${clan.lordName}</span></div>
                    <div class="wl-desc">${eliminated ? '滅亡済' : `支配 ${castles.length}城 ／ 総兵力 ${totalTroops.toLocaleString()}兵`}</div>
                  </div>
                  <span class="wl-rel-pill ${dip.allianceMonths > 0 ? 'ally' : dip.truceMonths > 0 ? 'truce' : dip.relation}">${relLabel}</span>
                </div>
                <div class="wl-trust-row">
                  <span>信用: <strong>${dip.trust} / 100</strong></span>
                  <div class="wl-bar"><div class="wl-bar-fill" style="width:${dip.trust}%;background:${clan.color};"></div></div>
                </div>
                ${
                  eliminated
                    ? ''
                    : `
                  <div class="wl-dip-actions">
                    <button type="button" class="wl-btn-sm wl-dip-goodwill" data-clan="${cid}">
                      ${dip.goodwillActive ? '親善中（解除）' : '親善派遣 (120金/月)'}
                    </button>
                    <button type="button" class="wl-btn-sm wl-dip-ally" data-clan="${cid}" ${dip.trust >= 60 && dip.allianceMonths <= 0 ? '' : 'disabled'}>
                      同盟締結 (信用60)
                    </button>
                    <button type="button" class="wl-btn-sm wl-dip-reinforce" data-clan="${cid}" ${dip.allianceMonths > 0 && dip.trust >= 30 ? '' : 'disabled'}>
                      援軍要請 (信用30)
                    </button>
                    <button type="button" class="wl-btn-sm wl-dip-truce" data-clan="${cid}" ${dip.allianceMonths <= 0 && dip.trust >= 40 ? '' : 'disabled'}>
                      停戦交渉 (信用40)
                    </button>
                  </div>
                `
                }
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    const bindDip = (sel: string, fn: (cid: WarlordClanId) => { ok: boolean; message: string }) => {
      body.querySelectorAll<HTMLButtonElement>(sel).forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.clan as WarlordClanId;
          const r = fn(cid);
          if (r.ok) {
            this.hooks.playPurchase();
            this.hooks.persist();
            this.showToast(r.message, 'good');
          } else {
            this.hooks.playAlarm();
            this.showToast(r.message, 'warn');
          }
          this.render();
        });
      });
    };

    bindDip('.wl-dip-goodwill', (cid) => toggleGoodwill(save, cid));
    bindDip('.wl-dip-ally', (cid) => formAlliance(save, cid));
    bindDip('.wl-dip-reinforce', (cid) => requestReinforcements(save, cid));
    bindDip('.wl-dip-truce', (cid) => negotiateTruce(save, cid));
  }

  private renderOfficersPanel(body: HTMLElement): void {
    const save = this.hooks.getSave();
    const myOfficers = save.officers.filter((o) => o.clanId === 'kurogane');
    const ronins = save.officers.filter((o) => o.clanId === null);

    body.innerHTML = `
      <div class="wl-section-title" style="margin-top:0;">家臣団一覧（${myOfficers.length}名） — 能力と特性・志</div>
      <div class="wl-officer-list">
        ${myOfficers
          .map((o) => {
            const trait = WARLORD_TRAITS[o.traitId];
            const unit = WARLORD_UNIT_LABELS[o.unitType];
            const cName = o.castleId ? getCastleById(save, o.castleId)?.name ?? '' : '本陣待機';
            const roleStr = o.role === 'lord' ? `${cName} 城主` : o.role === 'magistrate' ? `${cName} 領主` : '待機中';
            return `
              <div class="wl-card wl-officer-card">
                <div class="wl-card-top">
                  <div>
                    <div class="wl-off-name">${o.name} ${o.isDaimyo ? '<span class="wl-pill-amber">大名</span>' : ''} <span class="wl-sub-tag">${o.title}</span></div>
                    <div class="wl-desc">兵科: ${unit.name} ／ 配属: ${roleStr}</div>
                  </div>
                  <span class="wl-trait-pill">${trait.name}</span>
                </div>
                <div class="wl-off-stats">
                  <span>統率 <strong>${o.leadership}</strong></span>
                  <span>武勇 <strong>${o.valor}</strong></span>
                  <span>知略 <strong>${o.intellect}</strong></span>
                  <span>内政 <strong>${o.politics}</strong></span>
                </div>
                <div class="wl-trait-detail">
                  <span class="good">▲ 利点: ${trait.bonusText}</span>
                  <span class="bad">▼ 欠点: ${trait.drawbackText}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
      ${
        ronins.length > 0
          ? `<div class="wl-section-title">領内周辺の浪人（具申で登用可能: ${ronins.length}名）</div>
             <div class="wl-desc">${ronins.map((r) => `${r.name}（${WARLORD_TRAITS[r.traitId].name}）`).join(' ／ ')}</div>`
          : ''
      }
    `;
  }

  private renderMarchPanel(body: HTMLElement): void {
    const save = this.hooks.getSave();
    const myCastles = getPlayerCastles(save);
    if (myCastles.length === 0) return;

    if (!myCastles.some((c) => c.id === this.marchFromCastleId)) {
      this.marchFromCastleId = myCastles[0].id;
    }
    const fromCastle = getCastleById(save, this.marchFromCastleId) ?? myCastles[0];
    const validTargets = fromCastle.neighbors
      .map((nid) => getCastleById(save, nid))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    if (!validTargets.some((t) => t.id === this.marchTargetCastleId)) {
      const enemyFirst = validTargets.find((t) => t.clanId !== 'kurogane') ?? validTargets[0];
      this.marchTargetCastleId = enemyFirst?.id ?? '';
    }
    const targetCastle = getCastleById(save, this.marchTargetCastleId);
    const myOfficers = save.officers.filter((o) => o.clanId === 'kurogane');

    // Keep valid selected officers
    for (const id of [...this.marchOfficerIds]) {
      if (!myOfficers.some((o) => o.id === id)) this.marchOfficerIds.delete(id);
    }
    if (this.marchOfficerIds.size === 0 && myOfficers.length > 0) {
      this.marchOfficerIds.add(myOfficers[0].id);
    }

    const maxSend = Math.max(0, fromCastle.troops - 100);
    const sendTroops = Math.max(200, Math.min(maxSend, Math.round(maxSend * this.marchTroopRatio)));
    const foodNeed = Math.round(sendTroops * 0.25);
    const hasDaimyo = [...this.marchOfficerIds].some((id) => getOfficerById(save, id)?.isDaimyo);
    const isGrand = hasDaimyo && this.marchOfficerIds.size >= 2;
    const isFriendlyMove = targetCastle?.clanId === 'kurogane';
    const targetDip = targetCastle && !isFriendlyMove ? save.diplomacy[targetCastle.clanId] : null;
    const blockedByPact = Boolean(targetDip && (targetDip.allianceMonths > 0 || targetDip.truceMonths > 0));

    body.innerHTML = `
      <div class="wl-section-title" style="margin-top:0;">出陣編成・軍略命令</div>
      <div class="wl-card">
        <label class="wl-select-row">
          <span>出陣元の城</span>
          <select id="wl-march-from" class="wl-select">
            ${myCastles
              .map((c) => `<option value="${c.id}" ${c.id === fromCastle.id ? 'selected' : ''}>${c.name}（駐留 ${c.troops}兵）</option>`)
              .join('')}
          </select>
        </label>
        <label class="wl-select-row" style="margin-top:8px;">
          <span>進軍先の城（隣接城）</span>
          <select id="wl-march-target" class="wl-select">
            ${validTargets
              .map((t) => {
                const tc = save.clans[t.clanId];
                const tag = t.clanId === 'kurogane' ? '自領・増援' : `${tc.name}・敵城`;
                return `<option value="${t.id}" ${t.id === this.marchTargetCastleId ? 'selected' : ''}>${t.name} [${tag}]（${t.troops}兵）</option>`;
              })
              .join('')}
          </select>
        </label>

        <div class="wl-slider-row">
          <div class="wl-card-top">
            <span>出陣兵力</span>
            <strong>${maxSend >= 200 ? `${sendTroops.toLocaleString()}兵` : '兵力不足'}（消費兵糧 ${foodNeed}）</strong>
          </div>
          <input type="range" id="wl-march-troops" min="25" max="100" value="${Math.round(this.marchTroopRatio * 100)}" />
        </div>

        <div class="wl-section-title">出陣武将を選択（1〜4名）</div>
        <div class="wl-march-officers">
          ${myOfficers
            .map((o) => {
              const checked = this.marchOfficerIds.has(o.id);
              return `
                <label class="wl-off-check${checked ? ' checked' : ''}">
                  <input type="checkbox" class="wl-march-off-cb" value="${o.id}" ${checked ? 'checked' : ''} />
                  <span><strong>${o.name}</strong>${o.isDaimyo ? '★' : ''} (${WARLORD_UNIT_LABELS[o.unitType].name} / 統${o.leadership}武${o.valor})</span>
                </label>
              `;
            })
            .join('')}
        </div>

        ${
          isGrand
            ? `<div class="wl-banner-good">★ 大名出陣・複数部隊編成：大規模「合戦」ボーナス発動（士気+8・火力上昇）</div>`
            : ''
        }
        ${
          blockedByPact
            ? `<div class="wl-banner-warn">※ 同盟または停戦中の勢力には攻撃できません。</div>`
            : ''
        }

        <button type="button" id="wl-btn-launch-march" class="wl-btn-primary-full" ${
          !targetCastle || maxSend < 200 || blockedByPact || save.food < foodNeed ? 'disabled' : ''
        }>
          ${isFriendlyMove ? `${targetCastle?.name ?? ''}へ増援を派遣` : `${targetCastle?.name ?? ''}へ出陣命令！`}
        </button>
      </div>
    `;

    (body.querySelector('#wl-march-from') as HTMLSelectElement | null)?.addEventListener('change', (e) => {
      this.hooks.playClick();
      this.marchFromCastleId = (e.target as HTMLSelectElement).value;
      this.render();
    });
    (body.querySelector('#wl-march-target') as HTMLSelectElement | null)?.addEventListener('change', (e) => {
      this.hooks.playClick();
      this.marchTargetCastleId = (e.target as HTMLSelectElement).value;
      this.render();
    });
    (body.querySelector('#wl-march-troops') as HTMLInputElement | null)?.addEventListener('input', (e) => {
      this.marchTroopRatio = Number((e.target as HTMLInputElement).value) / 100;
      this.render();
    });

    body.querySelectorAll<HTMLInputElement>('.wl-march-off-cb').forEach((cb) => {
      cb.addEventListener('change', () => {
        this.hooks.playClick();
        if (cb.checked) {
          if (this.marchOfficerIds.size < 4) this.marchOfficerIds.add(cb.value);
          else cb.checked = false;
        } else if (this.marchOfficerIds.size > 1) {
          this.marchOfficerIds.delete(cb.value);
        } else {
          cb.checked = true;
        }
        this.render();
      });
    });

    body.querySelector('#wl-btn-launch-march')?.addEventListener('click', () => {
      if (!targetCastle) return;
      const r = launchMarch(
        save,
        fromCastle.id,
        targetCastle.id,
        [...this.marchOfficerIds],
        sendTroops
      );
      if (r.ok) {
        this.hooks.playPurchase();
        this.hooks.persist();
        this.showToast(r.message, 'good');
        if (this.speed === 0) this.setSpeed(1);
      } else {
        this.hooks.playAlarm();
        this.showToast(r.message, 'warn');
      }
      this.render();
    });
  }

  private renderBattleModal(): void {
    const modal = document.getElementById('wl-battle-modal');
    if (!modal) return;
    const save = this.hooks.getSave();
    const b = save.pendingBattle;
    if (!b) {
      modal.classList.add('hidden');
      return;
    }
    modal.classList.remove('hidden');

    const enemyClan = save.clans[b.playerIsAttacker ? b.defenderClanId : b.attackerClanId];
    const pOffs = b.playerOfficerIds.map((id) => getOfficerById(save, id)?.name ?? '').filter(Boolean);
    const eOffs = b.enemyOfficerIds.map((id) => getOfficerById(save, id)?.name ?? '').filter(Boolean);

    if (b.tactical) {
      const tac = b.tactical;
      modal.innerHTML = `
        <div class="wl-modal-box">
          <div class="wl-modal-kicker">TURN-BASED TACTICAL CLASH // 采配コマンド合戦</div>
          <h3 class="wl-modal-title">${b.castleName} 決戦 — 第${tac.turn} / ${tac.maxTurns}ターン</h3>
          <div class="wl-battle-versus">
            <div class="wl-side ally">
              <div class="wl-side-name">黒鉄家（味方）</div>
              <div class="wl-side-troops">${tac.allyTroops.toLocaleString()}兵</div>
              <div class="wl-side-morale">士気 ${tac.allyMorale}%</div>
              <div class="wl-bar"><div class="wl-bar-fill" style="width:${tac.allyMorale}%;background:var(--crt-amber);"></div></div>
            </div>
            <div class="wl-vs-badge">VS</div>
            <div class="wl-side enemy">
              <div class="wl-side-name" style="color:${enemyClan.color};">${enemyClan.name}</div>
              <div class="wl-side-troops">${tac.enemyTroops.toLocaleString()}兵</div>
              <div class="wl-side-morale">士気 ${tac.enemyMorale}%</div>
              <div class="wl-bar"><div class="wl-bar-fill" style="width:${tac.enemyMorale}%;background:${enemyClan.color};"></div></div>
            </div>
          </div>

          <div class="wl-tac-log">
            ${tac.logs.map((l) => `<div>${l}</div>`).join('')}
          </div>

          ${
            tac.finished
              ? `<button type="button" id="wl-tac-finish" class="wl-btn-primary-full">${
                  tac.victory ? '勝利確定 — 領国マップへ戻る' : '撤退 — 領国マップへ戻る'
                }</button>`
              : `
                <div class="wl-tac-cmds">
                  <button type="button" class="wl-btn-accent wl-tac-btn" data-tactic="charge">正面突破<br><small>高火力・砲撃に強い</small></button>
                  <button type="button" class="wl-btn-accent wl-tac-btn" data-tactic="flank">側面挟撃<br><small>敵士気を大きく削る</small></button>
                  <button type="button" class="wl-btn-accent wl-tac-btn" data-tactic="barrage">一斉砲撃<br><small>安定した遠距離打撃</small></button>
                  <button type="button" class="wl-btn-sm wl-tac-btn" data-tactic="fortify">鉄壁防御<br><small>損害軽減・士気回復</small></button>
                </div>
              `
          }
        </div>
      `;

      modal.querySelectorAll<HTMLButtonElement>('.wl-tac-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.hooks.playClick();
          const tactic = btn.dataset.tactic as WarlordTacticId;
          stepTacticalCommandBattle(save, b, tactic);
          this.renderBattleModal();
        });
      });

      modal.querySelector('#wl-tac-finish')?.addEventListener('click', () => {
        this.hooks.playPurchase();
        const ratio = b.playerTroops > 0 ? tac.allyTroops / b.playerTroops : 0.6;
        const msg = applyWarlordBattleOutcome(save, b, tac.victory, ratio);
        this.hooks.persist();
        this.showToast(msg, tac.victory ? 'good' : 'warn');
        this.render();
      });
      return;
    }

    modal.innerHTML = `
      <div class="wl-modal-box">
        <div class="wl-modal-kicker">${b.isGrandBattle ? 'GRAND BATTLE // 大規模合戦' : 'BATTLE ENGAGEMENT // 合戦発生'}</div>
        <h3 class="wl-modal-title">${b.castleName} ${b.kind === 'siege' ? '攻城戦' : '防衛戦'}</h3>
        <div class="wl-battle-versus">
          <div class="wl-side ally">
            <div class="wl-side-name">黒鉄家（味方）</div>
            <div class="wl-side-troops">${b.playerTroops.toLocaleString()}兵</div>
            <div class="wl-desc">武将: ${pOffs.join('・') || '守備隊'}</div>
            ${b.allyReinforcementTroops > 0 ? `<div class="wl-pill-good">同盟援軍 +${b.allyReinforcementTroops}兵</div>` : ''}
          </div>
          <div class="wl-vs-badge">VS</div>
          <div class="wl-side enemy">
            <div class="wl-side-name" style="color:${enemyClan.color};">${enemyClan.name}</div>
            <div class="wl-side-troops">${b.enemyTroops.toLocaleString()}兵</div>
            <div class="wl-desc">武将: ${eOffs.join('・') || '守備隊'}</div>
          </div>
        </div>

        <div class="wl-battle-choices">
          <button type="button" id="wl-bat-3d" class="wl-btn-primary-full">
            ⚔ 3Dリアルタイム合戦（歩行機を直接指揮して要所制圧）
          </button>
          <button type="button" id="wl-bat-tactical" class="wl-btn-accent" style="width:100%;padding:10px;">
            ♟ 采配コマンド合戦（ターン制決戦・挟撃で士気崩し）
          </button>
          <button type="button" id="wl-bat-auto" class="wl-btn-sm" style="width:100%;padding:9px;">
            ⚡ 自動決着（委任判定）
          </button>
        </div>
      </div>
    `;

    modal.querySelector('#wl-bat-3d')?.addEventListener('click', () => {
      this.hooks.playClick();
      this.setVisible(false);
      this.hooks.onDeploy3DBattle(b);
    });

    modal.querySelector('#wl-bat-tactical')?.addEventListener('click', () => {
      this.hooks.playClick();
      initTacticalCommandBattle(b);
      this.renderBattleModal();
    });

    modal.querySelector('#wl-bat-auto')?.addEventListener('click', () => {
      this.hooks.playPurchase();
      const playerPower = b.playerTroops * (b.isGrandBattle ? 1.18 : 1.0) * (0.92 + Math.random() * 0.2);
      const enemyPower = b.enemyTroops * (b.kind === 'siege' ? 1.08 : 0.96);
      const victory = playerPower >= enemyPower;
      const ratio = victory ? 0.72 : 0.35;
      const msg = applyWarlordBattleOutcome(save, b, victory, ratio);
      this.hooks.persist();
      this.showToast(msg, victory ? 'good' : 'warn');
      this.render();
    });
  }
}

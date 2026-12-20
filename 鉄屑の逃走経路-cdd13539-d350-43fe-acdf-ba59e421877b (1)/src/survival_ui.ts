import {
  applySurvivalDraftChoice,
  buildSurvivalStageConfig,
  equipSurvivalPart,
  getAllyUpgradeCost,
  getSurvivalOwnedPartsForSlot,
  recruitSurvivalAllyWithCredits,
  selectSurvivalSpecialSkill,
  SURVIVAL_MAX_ALLIES,
  SurvivalRecord,
  SurvivalRunState,
  upgradeSurvivalAlly,
} from './survival.js';
import {
  ACTIVE_SKILLS,
  ActiveSkillId,
  computeWalkerStats,
  getPartById,
  LOCOMOTION_LABELS,
  PART_SLOTS,
  PartSlot,
} from './parts.js';
import {
  getPilotRankTitle,
  getPilotTraitDef,
  getXpForNextLevel,
  investPilotSkill,
  PILOT_MAX_LEVEL,
  PILOT_SKILLS,
  PILOT_TRAITS,
  refundPilotSkill,
} from './pilot.js';
import { getUnitClassSpec, UNIT_CATALOG } from './frontline.js';
import { renderPartIconHtml } from './mech_visuals.js';
import { getPortraitSvg } from './portraits.js';
import {
  ensureSurvivalPilotPortraitsRegistered,
  getAllyPilotById,
  SURVIVAL_BOSS_ROSTER,
} from './survival_pilots.js';
import { debugLog } from './debug_logger.js';

export interface SurvivalUiCallbacks {
  getRun: () => SurvivalRunState | null;
  getRecord: () => SurvivalRecord;
  onDeployStage: () => void;
  onRestartRun: () => void;
  onReturnTitle: () => void;
  onSyncPlayerState: () => void;
  playClick: () => void;
  playPurchase: () => void;
  playAlarm: () => void;
}

type SurvivalIntermissionTab = 'squad' | 'loadout' | 'pilot' | 'codex';

export class SurvivalUiController {
  private cb: SurvivalUiCallbacks;
  private activeTab: SurvivalIntermissionTab = 'squad';
  private activeSlot: PartSlot = 'weaponR';
  private toastText = '';
  private toastTimer: number | null = null;

  private elRoot: HTMLElement | null;
  private elStageBadge: HTMLElement | null;
  private elRecordBadge: HTMLElement | null;
  private elCredits: HTMLElement | null;
  private elPilotLv: HTMLElement | null;
  private elAlliesCount: HTMLElement | null;
  private elKillsCount: HTMLElement | null;
  private elToast: HTMLElement | null;

  private elViewDraft: HTMLElement | null;
  private elViewIntermission: HTMLElement | null;
  private elViewGameover: HTMLElement | null;

  private elDraftSummary: HTMLElement | null;
  private elDraftCards: HTMLElement | null;

  private elIntermissionBanner: HTMLElement | null;
  private elIntermissionBody: HTMLElement | null;
  private elBtnDeployNext: HTMLButtonElement | null;
  private elBtnBackTitle: HTMLButtonElement | null;

  private elGameoverBox: HTMLElement | null;

  constructor(cb: SurvivalUiCallbacks) {
    this.cb = cb;
    this.elRoot = document.getElementById('survival-screen');
    this.elStageBadge = document.getElementById('surv-stage-badge');
    this.elRecordBadge = document.getElementById('surv-record-badge');
    this.elCredits = document.getElementById('surv-credits');
    this.elPilotLv = document.getElementById('surv-pilot-lv');
    this.elAlliesCount = document.getElementById('surv-allies-count');
    this.elKillsCount = document.getElementById('surv-kills-count');
    this.elToast = document.getElementById('surv-toast');

    this.elViewDraft = document.getElementById('surv-view-draft');
    this.elViewIntermission = document.getElementById('surv-view-intermission');
    this.elViewGameover = document.getElementById('surv-view-gameover');

    this.elDraftSummary = document.getElementById('surv-draft-summary');
    this.elDraftCards = document.getElementById('surv-draft-cards');

    this.elIntermissionBanner = document.getElementById('surv-intermission-banner');
    this.elIntermissionBody = document.getElementById('surv-intermission-body');
    this.elBtnDeployNext = document.getElementById('surv-btn-deploy') as HTMLButtonElement | null;
    this.elBtnBackTitle = document.getElementById('surv-btn-title') as HTMLButtonElement | null;

    this.elGameoverBox = document.getElementById('surv-gameover-box');

    this.wireStaticEvents();
  }

  private wireStaticEvents(): void {
    this.elRoot?.querySelectorAll<HTMLButtonElement>('[data-surv-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.survTab as SurvivalIntermissionTab | undefined;
        if (!t) return;
        this.cb.playClick();
        this.activeTab = t;
        this.render();
      });
    });

    this.elBtnDeployNext?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onDeployStage();
    });

    this.elBtnBackTitle?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onReturnTitle();
    });
  }

  public showToast(msg: string): void {
    this.toastText = msg;
    if (this.elToast) {
      this.elToast.textContent = msg;
      this.elToast.classList.add('visible');
    }
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastText = '';
      this.elToast?.classList.remove('visible');
      this.toastTimer = null;
    }, 3200);
  }

  public pickDraftByIndex(index: number): boolean {
    const run = this.cb.getRun();
    if (!run || run.phase !== 'draft') return false;
    const choice = run.draftChoices[index];
    if (!choice) return false;
    const res = applySurvivalDraftChoice(run, choice.id);
    if (res.ok) {
      this.cb.playPurchase();
      this.cb.onSyncPlayerState();
      this.showToast(`★ 強化獲得: ${res.summary}`);
      this.render();
      return true;
    }
    return false;
  }

  public render(): void {
    const run = this.cb.getRun();
    const record = this.cb.getRecord();
    if (!run || !this.elRoot) return;

    if (this.elStageBadge) {
      this.elStageBadge.textContent = `到達戦区: 第${run.stage}戦区 (突破 ${run.stagesCleared})`;
    }
    if (this.elRecordBadge) {
      this.elRecordBadge.textContent = `最高記録: 第${Math.max(record.bestStage, run.stagesCleared)}戦区突破`;
    }
    if (this.elCredits) {
      this.elCredits.textContent = `${run.credits.toLocaleString()} CR`;
    }
    if (this.elPilotLv) {
      this.elPilotLv.textContent =
        run.pilot.sp > 0 ? `LV.${run.pilot.level} (SP ${run.pilot.sp})` : `LV.${run.pilot.level}`;
    }
    if (this.elAlliesCount) {
      this.elAlliesCount.textContent = `${run.allies.length} / ${SURVIVAL_MAX_ALLIES}両`;
    }
    if (this.elKillsCount) {
      this.elKillsCount.textContent = `${run.totalKills}機`;
    }

    if (this.elToast && this.toastText) {
      this.elToast.textContent = this.toastText;
    }

    this.elViewDraft?.classList.toggle('hidden', run.phase !== 'draft');
    this.elViewIntermission?.classList.toggle('hidden', run.phase !== 'intermission');
    this.elViewGameover?.classList.toggle('hidden', run.phase !== 'gameover');
    this.elBtnDeployNext?.classList.toggle('hidden', run.phase !== 'intermission');

    if (run.phase === 'draft') {
      this.renderDraftView(run);
    } else if (run.phase === 'intermission') {
      this.renderIntermissionView(run);
    } else {
      this.renderGameoverView(run, record);
    }
  }

  private renderDraftView(run: SurvivalRunState): void {
    const rep = run.lastReport;
    if (this.elDraftSummary && rep) {
      const lvNote =
        rep.xpResult.levelsGained > 0
          ? ` <strong style="color:var(--crt-amber-hi);">★ LEVEL UP! LV.${rep.xpResult.prevLevel} → LV.${rep.xpResult.newLevel} (SP +${rep.xpResult.spGained})</strong>`
          : '';
      const bossNote = rep.defeatedBossName
        ? `<span>乱入ボス撃破: <strong style="color:#ff79c6;">${rep.defeatedBossName}</strong>${rep.newlyUnlockedBoss ? ' <strong style="color:#fbbf24;">★ 図鑑登録！</strong>' : ''}</span>`
        : '';
      this.elDraftSummary.innerHTML = `
        <div class="surv-victory-head">
          <div>
            <div class="surv-victory-kicker">STAGE ${rep.stage} CLEARED // 戦区突破成功</div>
            <div class="surv-victory-title">第${rep.stage}戦区「${rep.mapName}」制圧完了</div>
          </div>
          <div class="surv-heal-pill">✓ 全機体・全部位装甲・味方部隊 HP 100% 完全回復</div>
        </div>
        <div class="surv-reward-strip">
          <span>撃破数: <strong>${rep.kills}機</strong></span>
          <span>獲得資金: <strong style="color:var(--crt-amber-hi);">+${rep.creditsEarned.toLocaleString()} CR</strong></span>
          <span>パイロット経験値: <strong style="color:var(--crt-green);">+${rep.xpResult.totalXp.toLocaleString()} XP</strong>${lvNote}</span>
          ${bossNote}
          ${rep.isNewBestStage ? '<span class="surv-new-record">★ 自己ベスト更新！</span>' : ''}
        </div>
        <div class="surv-draft-prompt">勝利報酬 — 以下の3つの強化から <strong>1つ</strong> を選択せよ</div>
      `;
    }

    if (!this.elDraftCards) return;
    this.elDraftCards.innerHTML = '';

    run.draftChoices.forEach((choice, idx) => {
      const part = choice.partId ? getPartById(choice.partId) : undefined;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `surv-draft-card${choice.isRare ? ' rare' : ''}`;
      card.style.setProperty('--draft-accent', choice.accentColor);
      const emblem =
        choice.kind === 'ally_recruit'
          ? '⚔'
          : choice.kind === 'ally_boost'
          ? '▲'
          : choice.kind === 'special_skill'
          ? choice.specialSkillId
            ? ACTIVE_SKILLS[choice.specialSkillId].icon
            : '⚡'
          : '★';
      card.innerHTML = `
        <div class="surv-draft-card-head">
          <span class="surv-draft-num">OPTION 0${idx + 1}</span>
          <span class="surv-draft-badge">${choice.categoryBadge}</span>
        </div>
        <div class="surv-draft-icon-row">
          ${part ? renderPartIconHtml(part) : `<div class="surv-draft-emblem">${emblem}</div>`}
          <div style="min-width:0;">
            <div class="surv-draft-title">${choice.title}</div>
            <div class="surv-draft-sub">${choice.subtitle}</div>
          </div>
        </div>
        <div class="surv-draft-desc">${choice.description}</div>
        <div class="surv-draft-cta">この強化を選択する ▶</div>
      `;
      card.addEventListener('click', () => {
        this.pickDraftByIndex(idx);
      });
      this.elDraftCards!.appendChild(card);
    });
  }

  private renderIntermissionView(run: SurvivalRunState): void {
    const nextCfg = buildSurvivalStageConfig(run, run.stage);
    const record = this.cb.getRecord();
    const unlockedCount = record.defeatedBossIds?.length ?? 0;

    this.elRoot?.querySelectorAll<HTMLButtonElement>('[data-surv-tab]').forEach((btn) => {
      const t = btn.dataset.survTab as SurvivalIntermissionTab | undefined;
      btn.classList.toggle('active', t === this.activeTab);
      if (t === 'pilot') {
        btn.textContent = run.pilot.sp > 0 ? `03 パイロット強化 (SP ${run.pilot.sp})` : '03 パイロット強化';
      } else if (t === 'codex') {
        btn.textContent = `04 パイロット図鑑 (${unlockedCount}/${SURVIVAL_BOSS_ROSTER.length})`;
      }
    });

    if (this.elIntermissionBanner) {
      const bossTag = nextCfg.isBossStage
        ? `<span class="surv-boss-tag">⚠ BOSS: ${nextCfg.bossName}</span>`
        : nextCfg.bossName
        ? `<span class="surv-elite-tag">精鋭確認: ${nextCfg.bossName}</span>`
        : '';
      this.elIntermissionBanner.innerHTML = `
        <div class="surv-next-left">
          <div class="surv-next-kicker">NEXT STAGE // 第${nextCfg.stage}戦区 作戦予告</div>
          <div class="surv-next-title">${nextCfg.mapName} <span class="surv-threat-pill">${nextCfg.threatLabel}</span> ${bossTag}</div>
          <div class="surv-next-desc">${nextCfg.briefingText}（予想報酬: 約 ${nextCfg.expectedCredits.toLocaleString()} CR）</div>
        </div>
        <div class="surv-heal-pill">✓ 全機体・味方部隊 HP 100% 整備完了</div>
      `;
    }

    if (this.elBtnDeployNext) {
      this.elBtnDeployNext.textContent = `第${nextCfg.stage}戦区へ出撃 ▶`;
    }

    if (!this.elIntermissionBody) return;
    if (this.activeTab === 'squad') {
      this.renderSquadTab(run);
    } else if (this.activeTab === 'loadout') {
      this.renderLoadoutTab(run);
    } else if (this.activeTab === 'pilot') {
      this.renderPilotTab(run);
    } else {
      this.renderCodexTab(record);
    }
  }

  private renderSquadTab(run: SurvivalRunState): void {
    if (!this.elIntermissionBody) return;
    const bonusLine =
      run.allyHpBonusPct > 0 || run.allyDmgBonusPct > 0
        ? `（全体補正: 耐久+${run.allyHpBonusPct}% / 火力+${run.allyDmgBonusPct}%）`
        : '';

    const alliesHtml =
      run.allies.length === 0
        ? `<div class="surv-empty-box">現在、随伴する追加味方機はありません。<br>下の「味方機の追加配備」から資金で購入するか、勝利後の3択強化で味方部隊を増強できます。</div>`
        : `<div class="surv-ally-grid">${run.allies
            .map((a) => {
              const spec = getUnitClassSpec(a.classId);
              const pilot = getAllyPilotById(a.pilotId);
              const effHp = Math.round(spec.maxHp * a.hpMult * (1 + run.allyHpBonusPct / 100));
              const effDmgPct = Math.round(a.dmgMult * (1 + run.allyDmgBonusPct / 100) * 100);
              const upgCost = getAllyUpgradeCost(a);
              const isMax = a.upgradeLevel >= 5;
              const canAfford = !isMax && run.credits >= upgCost;
              return `
                <div class="surv-ally-card">
                  <div class="surv-ally-top">
                    <strong>${a.callsign}</strong>
                    <span class="surv-ally-role">${spec.roleLabel} / Lv.${a.upgradeLevel}</span>
                  </div>
                  <div class="surv-ally-pilot-tag">搭乗: ${pilot.name}【${pilot.title}】</div>
                  <div class="surv-ally-meta">HP ${effHp} (100%回復済) ／ 火力 ${effDmgPct}%</div>
                  <button type="button" class="btn-part equip surv-btn-upg" data-upg-uid="${a.uid}" ${!canAfford ? 'disabled' : ''}>
                    ${isMax ? '強化最大 (Lv.5)' : `機体強化 Lv.${a.upgradeLevel + 1} (${upgCost} CR)`}
                  </button>
                </div>
              `;
            })
            .join('')}</div>`;

    const isFull = run.allies.length >= SURVIVAL_MAX_ALLIES;
    const recruitHtml = UNIT_CATALOG.map((u) => {
      const canBuy = !isFull && run.credits >= u.recruitCost;
      return `
        <div class="surv-recruit-card">
          <div class="surv-ally-top">
            <strong>${u.roleLabel}</strong>
            <span class="surv-price-tag">${u.recruitCost.toLocaleString()} CR</span>
          </div>
          <div class="surv-recruit-name">${u.name}</div>
          <div class="surv-recruit-desc">基本HP ${u.maxHp} ／ ${u.description}</div>
          <button type="button" class="btn-part surv-btn-recruit" data-recruit-class="${u.id}" ${!canBuy ? 'disabled' : ''}>
            ${isFull ? '部隊上限 (6両)' : `配備する (${u.recruitCost} CR)`}
          </button>
        </div>
      `;
    }).join('');

    this.elIntermissionBody.innerHTML = `
      <div class="surv-section-head">
        <span>現在の随伴味方部隊 (${run.allies.length} / ${SURVIVAL_MAX_ALLIES}両) ${bonusLine}</span>
        <span>全機 HP 100% 待機中</span>
      </div>
      ${alliesHtml}
      <div class="surv-section-head" style="margin-top:14px;">
        <span>味方機の追加配備（資金購入）</span>
        <span>保有資金: ${run.credits.toLocaleString()} CR</span>
      </div>
      <div class="surv-recruit-grid">${recruitHtml}</div>
    `;

    this.elIntermissionBody.querySelectorAll<HTMLButtonElement>('.surv-btn-upg').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.upgUid;
        if (!uid) return;
        const res = upgradeSurvivalAlly(run, uid);
        if (res.ok && res.unit) {
          this.cb.playPurchase();
          debugLog('UI', `[サバイバル] 味方機強化: ${res.unit.callsign} → Lv.${res.unit.upgradeLevel} (-${res.cost}CR)`);
          this.showToast(`${res.unit.callsign} を Lv.${res.unit.upgradeLevel} へ強化しました！`);
          this.render();
        } else {
          this.cb.playAlarm();
        }
      });
    });

    this.elIntermissionBody.querySelectorAll<HTMLButtonElement>('.surv-btn-recruit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cls = btn.dataset.recruitClass as (typeof UNIT_CATALOG)[number]['id'] | undefined;
        if (!cls) return;
        const res = recruitSurvivalAllyWithCredits(run, cls);
        if (res.ok && res.unit) {
          this.cb.playPurchase();
          const spec = getUnitClassSpec(cls);
          debugLog('UI', `[サバイバル] 味方機追加購入: ${res.unit.callsign} (${spec.roleLabel} / -${res.cost}CR)`);
          this.showToast(`味方部隊に ${res.unit.callsign}（${spec.roleLabel}）を配備しました！`);
          this.render();
        } else {
          this.cb.playAlarm();
        }
      });
    });
  }

  private renderLoadoutTab(run: SurvivalRunState): void {
    if (!this.elIntermissionBody) return;
    const st = computeWalkerStats(run.equipped, run.pilot);
    const activeSkill = run.activeSkillOverride ? ACTIVE_SKILLS[run.activeSkillOverride] : st.activeSkill;
    const activeSlotDef = PART_SLOTS.find((s) => s.slot === this.activeSlot);
    const activeSlotLabel = activeSlotDef?.shortLabel ?? this.activeSlot;

    const slotButtonsHtml = PART_SLOTS.map((sd) => {
      const p = getPartById(run.equipped[sd.slot]);
      const isAct = this.activeSlot === sd.slot;
      return `
        <button type="button" class="surv-slot-btn${isAct ? ' active' : ''}" data-surv-slot="${sd.slot}">
          <span>${sd.shortLabel}</span>
          <strong>${p?.name ?? '未装備'}</strong>
        </button>
      `;
    }).join('');

    const ownedForSlot = getSurvivalOwnedPartsForSlot(run, this.activeSlot);
    const ownedCardsHtml =
      ownedForSlot.length === 0
        ? `<div class="surv-empty-box">このスロットに装備可能な保有パーツはありません。戦区突破後の3択報酬で新規装備を獲得してください。</div>`
        : ownedForSlot
            .map((p) => {
              const isEq = run.equipped[this.activeSlot] === p.id;
              return `
                <div class="surv-part-card${isEq ? ' equipped' : ''}">
                  <div class="surv-part-top">
                    ${renderPartIconHtml(p)}
                    <div style="min-width:0;">
                      <div class="surv-part-name">${p.name}</div>
                      <div class="surv-part-stats">${p.statsSummary}</div>
                    </div>
                  </div>
                  <button type="button" class="btn-part equip surv-btn-equip" data-part-id="${p.id}" ${isEq ? 'disabled' : ''}>
                    ${isEq ? '装備中' : '装備する'}
                  </button>
                </div>
              `;
            })
            .join('');

    const skillChipsHtml =
      run.unlockedSpecialSkills.length > 0
        ? `
          <div class="surv-section-head" style="margin-top:12px;">
            <span>解放済 特殊スキル[X] 切替</span>
            <span>出力改修 Lv.${run.specialSkillLevel} (CT -${run.specialSkillLevel * 14}% / 火力 +${run.specialSkillLevel * 8}%)</span>
          </div>
          <div class="surv-skill-chip-grid">
            <button type="button" class="surv-skill-chip${run.activeSkillOverride === null ? ' active' : ''}" data-surv-skill="">
              装備連動 (${st.activeSkill.icon} ${st.activeSkill.name})
            </button>
            ${run.unlockedSpecialSkills
              .map((sid) => {
                const sk = ACTIVE_SKILLS[sid];
                const isSel = run.activeSkillOverride === sid;
                return `<button type="button" class="surv-skill-chip${isSel ? ' active' : ''}" data-surv-skill="${sid}" style="border-left:3px solid ${sk.accentColor};">${sk.icon} ${sk.name}</button>`;
              })
              .join('')}
          </div>
        `
        : '';

    this.elIntermissionBody.innerHTML = `
      <div class="surv-mech-strip">
        <span>駆動: <strong>${LOCOMOTION_LABELS[st.locomotion]}</strong></span>
        <span>総重量: <strong>${st.weight}t</strong></span>
        <span>機動: <strong>${Math.round(st.speedMult * 100)}%</strong></span>
        <span>平均防御: <strong>${st.totalDefense}</strong></span>
        <span>特殊スキル[X]: <strong style="color:${activeSkill.accentColor};">${activeSkill.icon} ${activeSkill.name}${run.specialSkillLevel > 0 ? ` (Lv.${run.specialSkillLevel})` : ''}</strong></span>
      </div>
      <div class="surv-loadout-grid">
        <div>
          <div class="surv-section-head"><span>装備スロット切替</span><span>全${PART_SLOTS.length}部位</span></div>
          <div class="surv-slot-list">${slotButtonsHtml}</div>
          ${skillChipsHtml}
          <div class="surv-empty-box" style="margin-top:10px;text-align:left;">
            ※ 連続突破サバイバルでは武器・フレーム等のパーツ購入はできません。<br>
            新規装備・レアパーツ・特殊スキルは戦区突破後の<strong>3択報酬</strong>でのみ獲得でき、資金(CR)は<strong>味方部隊の配備・強化</strong>に使用します。
          </div>
        </div>
        <div>
          <div class="surv-section-head"><span>保有パーツ換装 [${activeSlotLabel}]</span><span>獲得済 ${ownedForSlot.length}種</span></div>
          <div class="surv-part-list">${ownedCardsHtml}</div>
        </div>
      </div>
    `;

    this.elIntermissionBody.querySelectorAll<HTMLButtonElement>('[data-surv-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.survSlot as PartSlot | undefined;
        if (!s) return;
        this.cb.playClick();
        this.activeSlot = s;
        this.render();
      });
    });

    this.elIntermissionBody.querySelectorAll<HTMLButtonElement>('[data-surv-skill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.survSkill ?? '';
        const sid: ActiveSkillId | null = raw ? (raw as ActiveSkillId) : null;
        if (selectSurvivalSpecialSkill(run, sid)) {
          this.cb.playClick();
          this.cb.onSyncPlayerState();
          const label = sid ? ACTIVE_SKILLS[sid].name : '装備連動スキル';
          this.showToast(`特殊スキル[X]を「${label}」に設定しました。`);
          this.render();
        }
      });
    });

    this.elIntermissionBody.querySelectorAll<HTMLButtonElement>('.surv-btn-equip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.partId;
        if (!pid) return;
        if (equipSurvivalPart(run, this.activeSlot, pid)) {
          this.cb.playClick();
          this.cb.onSyncPlayerState();
          const name = getPartById(pid)?.name ?? pid;
          debugLog('UI', `[サバイバル] パーツ換装 [${this.activeSlot}]: ${name}`);
          this.showToast(`${name} を装備しました。`);
          this.render();
        }
      });
    });
  }

  private renderCodexTab(record: SurvivalRecord): void {
    if (!this.elIntermissionBody) return;
    ensureSurvivalPilotPortraitsRegistered();
    const defeatedSet = new Set(record.defeatedBossIds ?? []);
    const unlockedCount = SURVIVAL_BOSS_ROSTER.filter((b) => defeatedSet.has(b.id)).length;

    const cardsHtml = SURVIVAL_BOSS_ROSTER.map((boss) => {
      const unlocked = defeatedSet.has(boss.id);
      if (!unlocked) {
        return `
          <div class="surv-codex-card locked">
            <div class="surv-codex-head">
              <div class="surv-codex-avatar"><span class="surv-codex-silhouette">???</span></div>
              <div style="min-width:0;">
                <div class="surv-codex-code">${boss.code} // 未確認</div>
                <div class="surv-codex-name">？？？【未撃破エース】</div>
                <div class="surv-codex-affil">所属・機体情報: 暗号化ロック中</div>
              </div>
            </div>
            <div class="surv-codex-specs">
              <strong>解放条件:</strong> 連続突破サバイバルの第3戦区以降、戦区終盤に乱入する強敵ボスを撃破するとプロフィールが登録されます。
            </div>
          </div>
        `;
      }

      const portraitSvg = getPortraitSvg(boss.portraitId);
      return `
        <div class="surv-codex-card" style="--codex-accent:${boss.accentColor};">
          <div class="surv-codex-head">
            <div class="surv-codex-avatar">${portraitSvg}</div>
            <div style="min-width:0;">
              <div class="surv-codex-code">${boss.code} // 撃破登録済</div>
              <div class="surv-codex-name">${boss.title}「${boss.callsign}」</div>
              <div class="surv-codex-affil">${boss.affiliation}</div>
            </div>
          </div>
          <div class="surv-codex-specs">
            <div><strong>搭乗機:</strong> ${boss.mechName}（${boss.mechClass}）</div>
            <div><strong>機体仕様:</strong> ${boss.mechSpecs}</div>
            <div><strong>得意戦術:</strong> ${boss.favoriteTactic}</div>
          </div>
          <div class="surv-codex-bio">${boss.bio}</div>
          <div class="surv-codex-quote">乱入名乗り: ${boss.entryLine}</div>
        </div>
      `;
    }).join('');

    this.elIntermissionBody.innerHTML = `
      <div class="surv-section-head">
        <span>エースパイロット図鑑・プロフィールアーカイブ</span>
        <span>撃破・登録済: ${unlockedCount} / ${SURVIVAL_BOSS_ROSTER.length}名</span>
      </div>
      <div class="surv-codex-grid">${cardsHtml}</div>
    `;
  }

  private renderPilotTab(run: SurvivalRunState): void {
    if (!this.elIntermissionBody) return;
    const p = run.pilot;
    const rank = getPilotRankTitle(p.level);
    const nextXp = getXpForNextLevel(p.level);
    const xpPct = p.level >= PILOT_MAX_LEVEL ? 100 : Math.min(100, Math.round((p.xp / Math.max(1, nextXp)) * 100));
    const curTrait = getPilotTraitDef(p.trait);

    const skillsHtml = PILOT_SKILLS.map((sk) => {
      const lv = p.skills[sk.id] ?? 0;
      const canInc = p.sp > 0 && lv < sk.maxLevel;
      const canDec = lv > 0;
      return `
        <div class="surv-skill-row">
          <div style="min-width:0;">
            <div class="surv-skill-name" style="color:${sk.accentColor};">${sk.name} <span style="color:var(--text-main);">Lv.${lv}/${sk.maxLevel}</span></div>
            <div class="surv-skill-desc">${sk.formatBonus(lv)}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button type="button" class="btn-sp-step minus surv-sp-dec" data-sk="${sk.id}" ${!canDec ? 'disabled' : ''}>-</button>
            <button type="button" class="btn-sp-step plus surv-sp-inc" data-sk="${sk.id}" ${!canInc ? 'disabled' : ''}>+</button>
          </div>
        </div>
      `;
    }).join('');

    const traitsHtml = PILOT_TRAITS.map((tr) => {
      const isSel = p.trait === tr.id;
      return `
        <button type="button" class="surv-trait-btn${isSel ? ' active' : ''}" data-trait="${tr.id}">
          <div class="surv-trait-head"><strong>${tr.name}</strong><span>${tr.roleTag}</span></div>
          <div class="surv-trait-pros">▲ ${tr.prosText}</div>
          <div class="surv-trait-cons">▼ ${tr.consText}</div>
        </button>
      `;
    }).join('');

    this.elIntermissionBody.innerHTML = `
      <div class="surv-pilot-head">
        <div>
          <div class="surv-pilot-title">レン・カガミ — LV.${p.level}「${rank.title}」 ／ 適用特性: ${curTrait.name}</div>
          <div class="surv-pilot-xp-line">経験値: ${p.level >= PILOT_MAX_LEVEL ? 'MAX' : `${p.xp} / ${nextXp} XP`}（累計 ${p.totalXp.toLocaleString()} XP）</div>
          <div class="pilot-xp-track" style="margin-top:5px;"><div class="pilot-xp-fill" style="width:${xpPct}%"></div></div>
        </div>
        <div class="surv-sp-pill">残スキルポイント: <strong>${p.sp} SP</strong></div>
      </div>
      <div class="surv-loadout-grid" style="margin-top:10px;">
        <div>
          <div class="surv-section-head"><span>操縦スキル強化（SP配分）</span><span>残り ${p.sp} SP</span></div>
          <div class="surv-skill-list">${skillsHtml}</div>
        </div>
        <div>
          <div class="surv-section-head"><span>戦術特性（いつでも切替可）</span><span>適用中: ${curTrait.name}</span></div>
          <div class="surv-trait-grid">${traitsHtml}</div>
        </div>
      </div>
    `;

    this.elIntermissionBody.querySelectorAll<HTMLButtonElement>('.surv-sp-inc').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sk as (typeof PILOT_SKILLS)[number]['id'] | undefined;
        if (!id) return;
        if (investPilotSkill(run.pilot, id)) {
          this.cb.playPurchase();
          this.cb.onSyncPlayerState();
          debugLog('UI', `[サバイバル] パイロットSP投資: ${id} → Lv.${run.pilot.skills[id]}`);
          this.render();
        } else {
          this.cb.playAlarm();
        }
      });
    });

    this.elIntermissionBody.querySelectorAll<HTMLButtonElement>('.surv-sp-dec').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sk as (typeof PILOT_SKILLS)[number]['id'] | undefined;
        if (!id) return;
        if (refundPilotSkill(run.pilot, id)) {
          this.cb.playClick();
          this.cb.onSyncPlayerState();
          this.render();
        }
      });
    });

    this.elIntermissionBody.querySelectorAll<HTMLButtonElement>('.surv-trait-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.trait as (typeof PILOT_TRAITS)[number]['id'] | undefined;
        if (!tid || run.pilot.trait === tid) return;
        run.pilot.trait = tid;
        this.cb.playClick();
        this.cb.onSyncPlayerState();
        debugLog('UI', `[サバイバル] 戦術特性切替: ${tid}`);
        this.render();
      });
    });
  }

  private renderGameoverView(run: SurvivalRunState, record: SurvivalRecord): void {
    if (!this.elGameoverBox) return;
    const rank = getPilotRankTitle(run.pilot.level);
    this.elGameoverBox.innerHTML = `
      <div class="surv-go-kicker">SURVIVAL RUN TERMINATED // 連続突破サバイバル終了</div>
      <div class="surv-go-title">第${run.stage}戦区にて戦線離脱</div>
      <div class="surv-go-sub">初期機体からの連続突破記録がアーカイブに保存されました。</div>
      <div class="surv-go-stats">
        <div class="surv-go-stat"><span>到達戦区</span><strong>第${run.stage}戦区</strong></div>
        <div class="surv-go-stat"><span>突破戦区数</span><strong>${run.stagesCleared} 戦区</strong></div>
        <div class="surv-go-stat"><span>累計撃破数</span><strong>${run.totalKills} 機</strong></div>
        <div class="surv-go-stat"><span>最終パイロット</span><strong>LV.${run.pilot.level} (${rank.title})</strong></div>
        <div class="surv-go-stat"><span>随伴味方部隊</span><strong>${run.allies.length} 両</strong></div>
        <div class="surv-go-stat accent"><span>自己ベスト記録</span><strong>${record.bestStage}戦区突破 / ${record.bestKills}撃破</strong></div>
      </div>
      <div class="surv-go-actions">
        <button type="button" id="surv-btn-retry" class="btn-primary">最初から再挑戦（第1戦区へ）</button>
        <button type="button" id="surv-btn-go-title" class="btn-secondary">タイトル画面へ戻る</button>
      </div>
    `;

    this.elGameoverBox.querySelector('#surv-btn-retry')?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onRestartRun();
    });
    this.elGameoverBox.querySelector('#surv-btn-go-title')?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onReturnTitle();
    });
  }
}

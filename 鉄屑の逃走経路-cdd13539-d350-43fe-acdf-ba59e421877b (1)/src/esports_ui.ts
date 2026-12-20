import * as THREE from 'three';
import {
  buyEsportsPart,
  ensureEsportsPortraitsRegistered,
  equipEsportsPart,
  ESPORTS_CHAPTERS,
  ESPORTS_ENDING_DIALOGUE,
  EsportsChapterSpec,
  EsportsDialogueLine,
  EsportsSave,
  getEsportsChapter,
  getEsportsOwnedCount,
  getEsportsSellableCount,
  sellEsportsPart,
} from './esports.js';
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
import { getSpeakerMeta, renderPortraitHtml } from './portraits.js';
import { applyFieldTalkEffects, pickFieldTalk, toDialogueLines } from './field_talk.js';
import { renderPartIconHtml } from './mech_visuals.js';
import { HangarCameraPreset, HangarPreview } from './hangar_preview.js';

export interface EsportsUiCallbacks {
  getSave: () => EsportsSave;
  persist: () => void;
  onStartMatch: (chapter: EsportsChapterSpec) => void;
  onReturnTitle: () => void;
  playClick: () => void;
  playPurchase: () => void;
  playAlarm: () => void;
}

type EsportsTab = 'tournament' | 'hangar' | 'shop' | 'pilot';
type ShopFilter = 'all' | PartCategory;

interface ActiveDialogueSession {
  mode: 'prematch' | 'postmatch_win' | 'postmatch_lose' | 'ending';
  title: string;
  subtitle: string;
  lines: EsportsDialogueLine[];
  index: number;
  finishLabel: string;
  onFinish: () => void;
  summaryBannerHtml?: string;
}

export class EsportsUiController {
  private cb: EsportsUiCallbacks;
  private activeTab: EsportsTab = 'tournament';
  private activeHangarSlot: PartSlot = 'weaponR';
  private activeShopFilter: ShopFilter = 'all';
  private preview: HangarPreview | null = null;
  private previewVisible = false;
  private toastTimer: number | null = null;
  private dialogueSession: ActiveDialogueSession | null = null;

  constructor(callbacks: EsportsUiCallbacks) {
    this.cb = callbacks;
    ensureEsportsPortraitsRegistered();
    this.bindStaticControls();
  }

  public initPreviewModel(playerWalkerTemplate: THREE.Group, rustedMetalTex: THREE.Texture | null): void {
    const canvas = document.getElementById('esports-3d-canvas') as HTMLCanvasElement | null;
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
      this.closeDialogue();
    }
    this.preview?.setVisible(visible && (this.activeTab === 'tournament' || this.activeTab === 'hangar'));
    if (visible) {
      this.render();
    }
  }

  public openDefaultTab(): void {
    this.activeTab = 'tournament';
    this.render();
  }

  public openPostMatchDialogue(): void {
    const save = this.cb.getSave();
    const rep = save.lastReport;
    if (!rep) return;
    const ch = getEsportsChapter(rep.chapterNum);
    const lines = rep.won ? ch.postMatchWinDialogue : ch.postMatchLoseDialogue;
    const summaryBannerHtml = `
      <div class="esp-dlg-result-strip ${rep.won ? 'win' : 'lose'}">
        <span><strong>${rep.won ? '★ 試合勝利！' : '▼ 試合敗北'}</strong> ${rep.roundTitle}（vs ${rep.opponentName}）</span>
        <span>獲得賞金: <strong>+${rep.prizeCredits.toLocaleString()} CR</strong>${rep.firstClear ? '（初回突破ボーナス込）' : ''} ／ 経験値: +${rep.xpResult.totalXp} XP</span>
      </div>
    `;

    this.startDialogue({
      mode: rep.won ? 'postmatch_win' : 'postmatch_lose',
      title: rep.won ? `${ch.roundTitle} — 勝利インタビュー` : `${ch.roundTitle} — 試合後ミーティング`,
      subtitle: `${ch.venueName} // J-MGP OFFICIAL BROADCAST`,
      lines,
      finishLabel: rep.becameChampion ? '日本一・優勝セレモニーへ進む 🏆' : 'トーナメント拠点へ戻る',
      summaryBannerHtml,
      onFinish: () => {
        if (rep.becameChampion) {
          this.openEndingCeremony();
        } else {
          this.render();
        }
      },
    });
  }

  public openEndingCeremony(): void {
    const save = this.cb.getSave();
    const summaryBannerHtml = `
      <div class="esp-dlg-result-strip champion">
        <span>🏆 <strong>J-MGP 全日本機甲バトル選手権・日本一達成！</strong></span>
        <span>通算戦績: ${save.wins}勝 ${save.losses}敗 ／ パイロット LV.${save.pilot.level} ／ チーム・アークライト</span>
      </div>
    `;
    this.startDialogue({
      mode: 'ending',
      title: '🏆 日本一決定戦 — 優勝セレモニー＆エピローグ',
      subtitle: '日本武道アリーナ // NEW JAPAN CHAMPION: 蒼井ハヤト',
      lines: ESPORTS_ENDING_DIALOGUE,
      finishLabel: '新王者として拠点へ凱旋する',
      summaryBannerHtml,
      onFinish: () => {
        this.render();
      },
    });
  }

  public openPreMatchDialogue(chapterNum?: number): void {
    const save = this.cb.getSave();
    const ch = getEsportsChapter(chapterNum ?? save.selectedChapter);
    const talkPlace = '部室';
    const talk = pickFieldTalk(save, talkPlace, '午後');
    const talkLines = talk ? toDialogueLines(talk, talkPlace) : [];
    this.startDialogue({
      mode: 'prematch',
      title: `${ch.roundTitle} — 試合前ストーリー`,
      subtitle: `${ch.venueName} // vs ${ch.opponent.name}（${ch.opponent.teamName}）`,
      lines: [...ch.preMatchDialogue, ...talkLines],
      finishLabel: 'アリーナへ入場・試合開始！',
      onFinish: () => {
        if (talk && !save.appliedTalkScenes.includes(talk.scene.id)) {
          applyFieldTalkEffects(save, talk);
          save.appliedTalkScenes.push(talk.scene.id);
          this.cb.persist();
        }
        this.cb.onStartMatch(ch);
      },
    });
  }

  private startDialogue(session: Omit<ActiveDialogueSession, 'index'>): void {
    this.dialogueSession = { ...session, index: 0 };
    this.renderDialogueOverlay();
  }

  private closeDialogue(): void {
    this.dialogueSession = null;
    const overlay = document.getElementById('esports-dialogue-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
    }
  }

  private bindStaticControls(): void {
    document.querySelectorAll<HTMLButtonElement>('.esports-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.esportsTab as EsportsTab | undefined;
        if (!tab) return;
        this.cb.playClick();
        this.activeTab = tab;
        this.render();
      });
    });

    document.getElementById('esports-btn-back-title')?.addEventListener('click', () => {
      this.cb.playClick();
      this.closeDialogue();
      this.cb.onReturnTitle();
    });

    document.querySelectorAll<HTMLButtonElement>('.esports-vp-btn[data-esports-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.playClick();
        const preset = btn.dataset.esportsCam as HangarCameraPreset | undefined;
        if (!preset || !this.preview) return;
        document.querySelectorAll<HTMLButtonElement>('.esports-vp-btn[data-esports-cam]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.preview.setCameraPreset(preset);
      });
    });

    window.addEventListener('keydown', (e) => {
      if (!this.previewVisible || !this.dialogueSession) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.advanceDialogue();
      }
    });
  }

  private advanceDialogue(): void {
    if (!this.dialogueSession) return;
    this.cb.playClick();
    if (this.dialogueSession.index < this.dialogueSession.lines.length - 1) {
      this.dialogueSession.index += 1;
      this.renderDialogueOverlay();
    } else {
      const done = this.dialogueSession.onFinish;
      this.closeDialogue();
      done();
    }
  }

  private renderDialogueOverlay(): void {
    const overlay = document.getElementById('esports-dialogue-overlay');
    if (!overlay) return;
    const sess = this.dialogueSession;
    if (!sess) {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
      return;
    }

    const line = sess.lines[sess.index] ?? sess.lines[0];
    const meta = getSpeakerMeta(line.speaker);
    const isLast = sess.index >= sess.lines.length - 1;
    const hype = Math.max(20, Math.min(100, line.hypePct ?? 70));
    const isFieldTalk = line.roleTag === 'FIELD';
    const rolePill = isFieldTalk
      ? `<span class="esp-dlg-role-pill" style="background:rgba(255,210,76,0.14);border-color:rgba(255,210,76,0.5);color:#ffe9a8;" title="フィールド会話（シナリオプールから自動生成）">◆ FIELD TALK</span>`
      : `<span class="esp-dlg-role-pill">${line.roleTag}</span>`;

    overlay.classList.remove('hidden');
    overlay.innerHTML = `
      <div class="esp-dlg-card ${sess.mode === 'ending' ? 'champion-mode' : ''}">
        <div class="esp-dlg-header">
          <div>
            <div class="esp-dlg-live-row">
              <span class="esp-live-dot">● LIVE</span>
              <span class="esp-dlg-sub">${sess.subtitle}</span>
            </div>
            <div class="esp-dlg-title">${sess.title}</div>
          </div>
          <div class="esp-hype-box">
            <div class="esp-hype-label">会場ボルテージ <strong>${hype}%</strong></div>
            <div class="esp-hype-bar"><div class="esp-hype-fill" style="width:${hype}%;"></div></div>
          </div>
        </div>

        ${sess.summaryBannerHtml ?? ''}

        <div class="esp-dlg-stage">
          <div class="esp-dlg-portrait-wrap">
            ${renderPortraitHtml(line.speaker, 'lg')}
          </div>
          <div class="esp-dlg-speech">
            <div class="esp-dlg-speaker-row">
              <span class="esp-dlg-speaker-name" style="color:${meta.accentColor};">${meta.name}</span>
              ${rolePill}
              <span class="esp-dlg-callsign">[${meta.callsign}]</span>
            </div>
            <div class="esp-dlg-text">${line.text}</div>
          </div>
        </div>

        <div class="esp-dlg-footer">
          <span class="esp-dlg-progress">SCENE ${sess.index + 1} / ${sess.lines.length}</span>
          <div class="esp-dlg-actions">
            <button type="button" id="esp-dlg-prev" class="btn-part" ${sess.index <= 0 ? 'disabled' : ''}>前へ</button>
            <button type="button" id="esp-dlg-skip" class="btn-part">スキップ</button>
            <button type="button" id="esp-dlg-next" class="btn-primary esp-dlg-next-btn">${isLast ? sess.finishLabel : '次へ ▶'}</button>
          </div>
        </div>
      </div>
    `;

    overlay.querySelector('#esp-dlg-prev')?.addEventListener('click', () => {
      if (!this.dialogueSession || this.dialogueSession.index <= 0) return;
      this.cb.playClick();
      this.dialogueSession.index -= 1;
      this.renderDialogueOverlay();
    });

    overlay.querySelector('#esp-dlg-skip')?.addEventListener('click', () => {
      if (!this.dialogueSession) return;
      this.cb.playClick();
      const done = this.dialogueSession.onFinish;
      this.closeDialogue();
      done();
    });

    overlay.querySelector('#esp-dlg-next')?.addEventListener('click', () => {
      this.advanceDialogue();
    });
  }

  public showToast(msg: string, isError = false): void {
    const el = document.getElementById('esports-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `surv-toast show${isError ? ' err' : ''}`;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.className = 'surv-toast';
    }, 3200);
  }

  private syncPreviewVisual(): void {
    if (!this.preview) return;
    const show3d = this.previewVisible && (this.activeTab === 'tournament' || this.activeTab === 'hangar');
    this.preview.setVisible(show3d);
    const vpWrap = document.getElementById('esports-3d-wrap');
    if (vpWrap) {
      vpWrap.classList.toggle('hidden', !show3d);
    }
    if (!show3d) return;

    const save = this.cb.getSave();
    const badge = document.getElementById('esports-vp-badge');
    if (this.activeTab === 'tournament') {
      const ch = getEsportsChapter(save.selectedChapter);
      this.preview.setCustomTint({
        armorTint: ch.opponent.armorTint,
        accentTint: ch.opponent.accentTint,
        visorColor: ch.opponent.visorColor,
      });
      this.preview.setLoadout(ch.opponent.loadout);
      if (badge) {
        badge.textContent = `対戦相手機体 // ${ch.opponent.mechName}`;
      }
    } else {
      this.preview.setCustomTint(null);
      this.preview.setLoadout(save.equipped);
      if (badge) {
        badge.textContent = `自機プレビュー // AL-07 ストラトス・ゼロ`;
      }
    }
  }

  public render(): void {
    const save = this.cb.getSave();
    const elCr = document.getElementById('esports-credits');
    const elStage = document.getElementById('esports-stage-chip');
    const elRec = document.getElementById('esports-record-wl');
    const elLv = document.getElementById('esports-pilot-lv');
    if (elCr) elCr.textContent = `${save.credits.toLocaleString()} CR`;
    if (elStage) {
      elStage.textContent = save.championCleared
        ? '🏆 日本一達成'
        : `${getEsportsChapter(save.unlockedChapter).roundShort} (第${save.unlockedChapter}章)`;
    }
    if (elRec) elRec.textContent = `${save.wins}勝 ${save.losses}敗`;
    if (elLv) elLv.textContent = save.pilot.sp > 0 ? `LV.${save.pilot.level} (SP ${save.pilot.sp})` : `LV.${save.pilot.level}`;

    const elBanner = document.getElementById('esports-last-report');
    if (elBanner) {
      if (save.lastReport) {
        const r = save.lastReport;
        elBanner.className = `arena-report-banner ${r.won ? 'win' : 'lose'}`;
        elBanner.innerHTML = `
          <div>
            <strong>${r.won ? '★ 試合勝利！' : '▼ 試合敗北'}</strong>
            ${r.roundTitle}（vs ${r.opponentName}）
            ${r.firstClear ? '<span class="arena-pill gold">初回突破ボーナス</span>' : ''}
            ／ 獲得賞金: <strong>+${r.prizeCredits.toLocaleString()} CR</strong>
            ／ 経験値: +${r.xpResult.totalXp} XP
            ${r.xpResult.levelsGained > 0 ? `<span class="arena-pill cyan">LV UP! SP +${r.xpResult.spGained}</span>` : ''}
          </div>
          <button type="button" id="esports-dismiss-report" class="btn-part">閉じる</button>
        `;
        elBanner.querySelector('#esports-dismiss-report')?.addEventListener('click', () => {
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

    document.querySelectorAll<HTMLButtonElement>('.esports-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.esportsTab === this.activeTab);
    });

    this.syncPreviewVisual();

    const body = document.getElementById('esports-tab-body');
    if (!body) return;

    if (this.activeTab === 'tournament') {
      this.renderTournamentTab(body);
    } else if (this.activeTab === 'hangar') {
      this.renderHangarTab(body);
    } else if (this.activeTab === 'shop') {
      this.renderShopTab(body);
    } else {
      this.renderPilotTab(body);
    }
  }

  private renderTournamentTab(body: HTMLElement): void {
    const save = this.cb.getSave();
    const selCh = getEsportsChapter(save.selectedChapter);
    const selCleared = save.clearedChapters.includes(selCh.chapterNum);
    const opp = selCh.opponent;
    const playerSt = computeWalkerStats(save.equipped, save.pilot);

    const bracketHtml = ESPORTS_CHAPTERS.map((ch) => {
      const isCleared = save.clearedChapters.includes(ch.chapterNum);
      const isUnlocked = ch.chapterNum <= save.unlockedChapter || isCleared;
      const isSelected = ch.chapterNum === selCh.chapterNum;
      return `
        <button type="button" class="esp-bracket-node${isSelected ? ' selected' : ''}${isCleared ? ' cleared' : ''}${!isUnlocked ? ' locked' : ''}" data-esp-ch="${ch.chapterNum}">
          <span class="esp-bracket-num">ROUND ${ch.chapterNum}</span>
          <strong class="esp-bracket-name">${ch.roundShort}</strong>
          <span class="esp-bracket-opp">${isUnlocked ? ch.opponent.name : '未開放'}</span>
          <span class="esp-bracket-status">${isCleared ? '✓ 勝利済' : isUnlocked ? '挑戦可能' : 'LOCKED'}</span>
        </button>
      `;
    }).join('');

    const championBanner = save.championCleared
      ? `
        <div class="esp-champion-banner">
          <div>
            <strong>🏆 全日本機甲バトル選手権・日本一達成！</strong>
            <span>チーム・アークライト（蒼井ハヤト）は全6回戦を制覇しました。各ラウンドへの再挑戦や機体カスタムを楽しめます。</span>
          </div>
          <button type="button" id="esp-btn-replay-ending" class="btn-part equip">優勝セレモニー再鑑賞</button>
        </div>
      `
      : '';

    body.innerHTML = `
      ${championBanner}
      <div class="esp-bracket-strip">${bracketHtml}</div>

      <div class="esp-match-card">
        <div class="esp-match-head">
          <div>
            <div class="esp-match-kicker">J-MGP OFFICIAL TOURNAMENT // ${selCh.venueName}</div>
            <div class="esp-match-title">${selCh.roundTitle}</div>
          </div>
          <div class="esp-match-badges">
            <span class="esp-badge diff">${selCh.difficultyLabel}</span>
            <span class="esp-badge prize">優勝賞金 ${selCh.prizeCredits.toLocaleString()} CR${!selCleared ? ` (+初回 ${selCh.firstClearBonus} CR)` : ''}</span>
          </div>
        </div>

        <div class="esp-rival-box">
          ${renderPortraitHtml(opp.portraitId, 'md')}
          <div class="esp-rival-info">
            <div class="esp-rival-name">
              <strong style="color:${opp.accentColor};">${opp.name}</strong>
              <span class="esp-rival-team">${opp.teamName} ／ ${opp.title}</span>
            </div>
            <div class="esp-rival-mech">搭乗機: <strong>${opp.mechName}</strong>（${opp.mechClass}）</div>
            <div class="esp-rival-desc">${opp.tacticsNote}</div>
            <div class="esp-rival-quote">「${opp.introLine}」</div>
          </div>
        </div>

        <div class="esp-coach-tip">
          ${renderPortraitHtml('esports_minato', 'sm')}
          <div>
            <div class="esp-coach-label">橘ミナト（監督）の戦術アドバイス</div>
            <div class="esp-coach-text">${selCh.coachTip}</div>
          </div>
        </div>

        <div class="esp-loadout-mini">
          <span>自機武装: <strong>${playerSt.weaponR.name}</strong> / <strong>${playerSt.weaponL.name}</strong> / <strong>${playerSt.shoulder.name}</strong></span>
          <span>総合防御: <strong>${playerSt.totalDefense}</strong> ／ 機動: <strong>${Math.round(playerSt.speedMult * 100)}%</strong> ／ 駆動: <strong>${LOCOMOTION_LABELS[playerSt.locomotion]}</strong></span>
        </div>

        <div class="esp-match-actions">
          <button type="button" id="esp-btn-story-match" class="btn-primary esp-start-btn">ストーリーを見て試合へ進む（第${selCh.chapterNum}章）</button>
          <button type="button" id="esp-btn-quick-match" class="btn-secondary">ストーリーをスキップして即試合</button>
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('.esp-bracket-node').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = Number(btn.dataset.espCh);
        if (!Number.isFinite(num)) return;
        const isUnlocked = num <= save.unlockedChapter || save.clearedChapters.includes(num);
        if (!isUnlocked) {
          this.cb.playAlarm();
          this.showToast(`第${num - 1}章に勝利すると開放されます`, true);
          return;
        }
        this.cb.playClick();
        save.selectedChapter = num;
        this.cb.persist();
        this.render();
      });
    });

    body.querySelector('#esp-btn-story-match')?.addEventListener('click', () => {
      this.cb.playClick();
      this.openPreMatchDialogue(selCh.chapterNum);
    });

    body.querySelector('#esp-btn-quick-match')?.addEventListener('click', () => {
      this.cb.playClick();
      this.cb.onStartMatch(selCh);
    });

    body.querySelector('#esp-btn-replay-ending')?.addEventListener('click', () => {
      this.cb.playClick();
      this.openEndingCeremony();
    });
  }

  private renderHangarTab(body: HTMLElement): void {
    const save = this.cb.getSave();
    const st = computeWalkerStats(save.equipped, save.pilot);

    const slotBtns = PART_SLOTS.map((s) => {
      const eq = getPartById(save.equipped[s.slot]);
      return `
        <button type="button" class="arena-slot-btn${this.activeHangarSlot === s.slot ? ' active' : ''}" data-esp-slot="${s.slot}">
          <span class="arena-slot-lbl">${s.label}</span>
          <strong>${eq?.name ?? save.equipped[s.slot]}</strong>
        </button>
      `;
    }).join('');

    const parts = getPartsForSlot(this.activeHangarSlot).filter((p) => getEsportsOwnedCount(save, p.id) > 0);
    const partsHtml = parts
      .map((p) => {
        const isEq = save.equipped[this.activeHangarSlot] === p.id;
        const owned = getEsportsOwnedCount(save, p.id);
        return `
          <div class="arena-part-card${isEq ? ' equipped' : ''}">
            <div class="arena-part-top">
              ${renderPartIconHtml(p)}
              <div class="arena-part-info">
                <div class="arena-part-name">${p.name} <span class="arena-owned-tag">所持:${owned}</span></div>
                <div class="arena-part-stats">${p.statsSummary}</div>
              </div>
              <button type="button" class="btn-part${isEq ? '' : ' equip'}" data-esp-equip="${p.id}" ${isEq ? 'disabled' : ''}>
                ${isEq ? '装備中' : '換装'}
              </button>
            </div>
            <div class="arena-part-desc">${p.description}</div>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `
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
          <div class="arena-part-list">${partsHtml || '<div class="arena-empty">この部位の所持パーツがありません。ショップで購入してください。</div>'}</div>
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-esp-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sl = btn.dataset.espSlot as PartSlot | undefined;
        if (!sl) return;
        this.cb.playClick();
        this.activeHangarSlot = sl;
        this.render();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-esp-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.espEquip;
        if (!pid) return;
        if (equipEsportsPart(save, this.activeHangarSlot, pid)) {
          this.cb.playClick();
          this.cb.persist();
          this.showToast(`「${getPartById(pid)?.name ?? pid}」を装備しました`);
          this.render();
        }
      });
    });
  }

  private renderShopTab(body: HTMLElement): void {
    const save = this.cb.getSave();
    const filters: Array<{ id: ShopFilter; label: string }> = [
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
    const list = this.activeShopFilter === 'all' ? allShop : allShop.filter((p) => p.category === this.activeShopFilter);

    const filterHtml = filters
      .map(
        (f) =>
          `<button type="button" class="arena-tier-btn${this.activeShopFilter === f.id ? ' active' : ''}" data-esp-shop-filter="${f.id}">${f.label}</button>`
      )
      .join('');

    const cardsHtml = list
      .map((p) => {
        const owned = getEsportsOwnedCount(save, p.id);
        const sellable = getEsportsSellableCount(save, p.id);
        const canBuy = p.buyPrice > 0 && save.credits >= p.buyPrice;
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
                <button type="button" class="btn-part equip" data-esp-buy="${p.id}" ${canBuy ? '' : 'disabled'}>購入 ${p.buyPrice.toLocaleString()} CR</button>
                ${sellable > 0 ? `<button type="button" class="btn-part" data-esp-sell="${p.id}">売却 +${p.sellPrice.toLocaleString()}</button>` : ''}
              </div>
            </div>
            <div class="arena-part-desc">${p.description}</div>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="arena-shop-wrap">
        <div class="arena-shop-head">
          <div class="arena-tier-row">${filterHtml}</div>
          <div class="arena-shop-count">販売中: ${list.length}種 ／ 保有賞金: <strong>${save.credits.toLocaleString()} CR</strong></div>
        </div>
        <div class="arena-shop-grid">${cardsHtml}</div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-esp-shop-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.espShopFilter as ShopFilter | undefined;
        if (!f) return;
        this.cb.playClick();
        this.activeShopFilter = f;
        this.render();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-esp-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.espBuy;
        const part = pid ? getPartById(pid) : undefined;
        if (!part) return;
        if (buyEsportsPart(save, part)) {
          this.cb.playPurchase();
          this.cb.persist();
          this.showToast(`「${part.name}」を購入しました（-${part.buyPrice.toLocaleString()} CR）`);
          this.render();
        } else {
          this.cb.playAlarm();
          this.showToast('賞金CRが不足しています', true);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-esp-sell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.espSell;
        const part = pid ? getPartById(pid) : undefined;
        if (!part) return;
        if (sellEsportsPart(save, part)) {
          this.cb.playPurchase();
          this.cb.persist();
          this.showToast(`「${part.name}」を売却しました（+${part.sellPrice.toLocaleString()} CR）`);
          this.render();
        }
      });
    });
  }

  private renderPilotTab(body: HTMLElement): void {
    const save = this.cb.getSave();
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
            <button type="button" class="btn-part" data-esp-sk-sub="${sk.id}" ${lv <= 0 ? 'disabled' : ''}>-1</button>
            <button type="button" class="btn-part equip" data-esp-sk-add="${sk.id}" ${p.sp <= 0 || lv >= sk.maxLevel ? 'disabled' : ''}>+1</button>
          </div>
        </div>
      `;
    }).join('');

    const traitsHtml = PILOT_TRAITS.map((tr) => {
      const isSel = p.trait === tr.id;
      return `
        <button type="button" class="arena-trait-card${isSel ? ' selected' : ''}" data-esp-trait="${tr.id}">
          <div class="arena-part-name">${tr.name} ${isSel ? '<span class="arena-pill green">適用中</span>' : ''}</div>
          <div class="arena-part-desc">${tr.description}</div>
          <div class="arena-part-stats">${tr.prosText} ／ ${tr.consText}</div>
        </button>
      `;
    }).join('');

    body.innerHTML = `
      <div class="arena-pilot-wrap">
        <div class="arena-stats-strip">
          <span>パイロット: <strong>蒼井 ハヤト</strong></span>
          <span>階級: <strong>${rank.title}</strong></span>
          <span>LV: <strong>${p.level} / ${PILOT_MAX_LEVEL}</strong></span>
          <span>XP: <strong>${p.xp} / ${nextXp}</strong></span>
          <span>残SP: <strong style="color:var(--crt-amber-hi);">${p.sp}</strong> (使用済: ${spent})</span>
          <span>火力+${Math.round((bonuses.rangedDamageMult - 1) * 100)}% / 機動+${Math.round((bonuses.moveSpeedMult - 1) * 100)}%</span>
          <button type="button" id="esp-pilot-reset" class="btn-part" ${spent <= 0 ? 'disabled' : ''}>SP振り直し</button>
        </div>
        <div class="arena-pilot-cols">
          <div class="arena-skill-list">${skillsHtml}</div>
          <div class="arena-trait-grid">${traitsHtml}</div>
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-esp-sk-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.espSkAdd as keyof typeof p.skills | undefined;
        if (!id) return;
        if (investPilotSkill(p, id)) {
          this.cb.playClick();
          this.cb.persist();
          this.render();
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-esp-sk-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.espSkSub as keyof typeof p.skills | undefined;
        if (!id) return;
        if (refundPilotSkill(p, id)) {
          this.cb.playClick();
          this.cb.persist();
          this.render();
        }
      });
    });

    body.querySelector('#esp-pilot-reset')?.addEventListener('click', () => {
      resetPilotSkills(p);
      this.cb.playClick();
      this.cb.persist();
      this.showToast('スキルポイントをリセットしました');
      this.render();
    });

    body.querySelectorAll<HTMLButtonElement>('[data-esp-trait]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.espTrait as typeof p.trait | undefined;
        if (!tid) return;
        p.trait = tid;
        this.cb.playClick();
        this.cb.persist();
        this.render();
      });
    });
  }
}

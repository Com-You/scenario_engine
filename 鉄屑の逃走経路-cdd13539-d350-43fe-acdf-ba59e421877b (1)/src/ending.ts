import { AudioEngine } from './audio.js';
import { computeWalkerStats, LOCOMOTION_LABELS } from './parts.js';
import { getSpeakerMeta, renderPortraitHtml } from './portraits.js';
import {
  CAMPAIGN_CHAPTERS,
  CHARACTER_PROFILES,
  ENDING_AFTERMATH_ENTRIES,
  ENDING_CHRONICLE_LEAD,
} from './story.js';
import { PersistentSave } from './types.js';

export type EndingPhase = 'aftermath' | 'credits' | 'finale';

export interface EndingLaunchConfig {
  save: PersistentSave;
  fromMissionClear: boolean;
  initialPhase?: EndingPhase;
  onShowResult?: () => void;
  onReturnHangar: () => void;
  onReturnTitle: () => void;
}

export class EndingPlayer {
  private audio: AudioEngine;

  private rootEl = document.getElementById('ending-screen')!;
  private phaseTagEl = document.getElementById('end-phase-tag')!;
  private stepLabelEl = document.getElementById('end-step-label')!;

  private viewAftermathEl = document.getElementById('end-view-aftermath')!;
  private leadTextEl = document.getElementById('end-lead-text')!;
  private aftermathGridEl = document.getElementById('end-aftermath-grid')!;

  private viewCreditsEl = document.getElementById('end-view-credits')!;
  private creditsTrackEl = document.getElementById('end-credits-track')!;
  private creditsViewportEl = document.getElementById('end-credits-viewport')!;

  private viewFinaleEl = document.getElementById('end-view-finale')!;
  private finaleStatsEl = document.getElementById('end-finale-stats')!;

  private btnNext = document.getElementById('end-btn-next') as HTMLButtonElement;
  private btnSkip = document.getElementById('end-btn-skip') as HTMLButtonElement;
  private btnResult = document.getElementById('end-btn-result') as HTMLButtonElement;
  private btnHangar = document.getElementById('end-btn-hangar') as HTMLButtonElement;
  private btnTitle = document.getElementById('end-btn-title') as HTMLButtonElement;

  private active = false;
  private phase: EndingPhase = 'aftermath';
  private config: EndingLaunchConfig | null = null;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private scrollY = 0;
  private scrollMax = 0;
  private creditsDoneTimer = 0;
  private userScrolling = false;

  constructor(audio: AudioEngine) {
    this.audio = audio;
    this.bindEvents();
  }

  public isActive(): boolean {
    return this.active;
  }

  private bindEvents(): void {
    this.btnNext.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playUiClick();
      this.advancePhase();
    });

    this.btnSkip.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playUiClick();
      this.setPhase('finale');
    });

    this.btnResult.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playUiClick();
      const cb = this.config?.onShowResult;
      this.stop();
      cb?.();
    });

    this.btnHangar.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playUiClick();
      const cb = this.config?.onReturnHangar;
      this.stop();
      cb?.();
    });

    this.btnTitle.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playUiClick();
      const cb = this.config?.onReturnTitle;
      this.stop();
      cb?.();
    });

    this.creditsViewportEl.addEventListener('wheel', () => {
      this.userScrolling = true;
    }, { passive: true });
    this.creditsViewportEl.addEventListener('touchstart', () => {
      this.userScrolling = true;
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        if (this.phase !== 'finale') {
          e.preventDefault();
          this.audio.unlock();
          this.audio.playUiClick();
          this.advancePhase();
        }
      } else if (e.code === 'Escape') {
        e.preventDefault();
        this.audio.playUiClick();
        if (this.phase !== 'finale') {
          this.setPhase('finale');
        } else {
          const cb = this.config?.onReturnHangar;
          this.stop();
          cb?.();
        }
      }
    });
  }

  public start(config: EndingLaunchConfig): void {
    this.stop();
    this.config = config;
    this.active = true;

    this.renderAftermath();
    this.renderCredits(config.save);
    this.renderFinale(config.save, config.fromMissionClear);

    this.rootEl.classList.remove('hidden');
    this.setPhase(config.initialPhase ?? 'aftermath');

    this.lastFrameMs = performance.now();
    this.startLoop();
  }

  public stop(): void {
    this.active = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.rootEl.classList.add('hidden');
    this.config = null;
  }

  private advancePhase(): void {
    if (this.phase === 'aftermath') {
      this.setPhase('credits');
    } else if (this.phase === 'credits') {
      this.setPhase('finale');
    }
  }

  private setPhase(next: EndingPhase): void {
    this.phase = next;
    this.viewAftermathEl.classList.toggle('hidden', next !== 'aftermath');
    this.viewCreditsEl.classList.toggle('hidden', next !== 'credits');
    this.viewFinaleEl.classList.toggle('hidden', next !== 'finale');

    if (next === 'aftermath') {
      this.phaseTagEl.textContent = 'EPILOGUE DOSSIER // 戦後記録（2148.11 — 2149.04）';
      this.stepLabelEl.textContent = 'STEP 01 / 03 — 戦後の記録';
      this.btnNext.textContent = 'スタッフロールへ ▶';
      this.btnNext.classList.remove('hidden');
      this.btnSkip.classList.remove('hidden');
      this.viewAftermathEl.scrollTop = 0;
    } else if (next === 'credits') {
      this.phaseTagEl.textContent = 'END CREDITS // 辺境戦記「灰燼の契約」スタッフロール';
      this.stepLabelEl.textContent = 'STEP 02 / 03 — クレジット＆戦績';
      this.btnNext.textContent = '戦記完結へ ▶';
      this.btnNext.classList.remove('hidden');
      this.btnSkip.classList.remove('hidden');
      this.userScrolling = false;
      this.scrollY = 0;
      this.creditsDoneTimer = 0;
      this.creditsViewportEl.scrollTop = 0;
      this.scrollMax = Math.max(0, this.creditsTrackEl.scrollHeight - this.creditsViewportEl.clientHeight);
    } else {
      this.phaseTagEl.textContent = 'WAR CHRONICLE COMPLETE // 全6章 辺境戦記 完結';
      this.stepLabelEl.textContent = 'STEP 03 / 03 — 戦記完結';
      this.btnNext.classList.add('hidden');
      this.btnSkip.classList.add('hidden');
    }
  }

  private renderAftermath(): void {
    this.leadTextEl.textContent = ENDING_CHRONICLE_LEAD;
    this.aftermathGridEl.innerHTML = ENDING_AFTERMATH_ENTRIES.map((entry) => {
      const meta = getSpeakerMeta(entry.speaker);
      return `
        <div class="end-char-card">
          ${renderPortraitHtml(entry.speaker, 'md')}
          <div class="end-char-body">
            <div class="end-char-head">
              <span class="end-char-name" style="color:${meta.accentColor};">${entry.name}</span>
              <span class="end-char-call">[${entry.callsign}]</span>
            </div>
            <div class="end-char-status">${entry.statusTag}</div>
            <div class="end-char-text">${entry.aftermath}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  private renderCredits(save: PersistentSave): void {
    const st = computeWalkerStats(save.equipped);
    const castRows = CHARACTER_PROFILES.map((c) => {
      const meta = getSpeakerMeta(c.id);
      return `<div class="end-credit-row"><span class="end-credit-role">${c.role.split(' / ')[0]}</span><strong style="color:${meta.accentColor};">${c.name} [${c.callsign}]</strong></div>`;
    }).join('');

    const chapterRows = CAMPAIGN_CHAPTERS.map(
      (ch) => `<div class="end-credit-row"><span class="end-credit-role">${ch.dateCode}</span><strong>${ch.chapterTitle}</strong></div>`
    ).join('');

    this.creditsTrackEl.innerHTML = `
      <div class="end-credits-block end-credits-hero">
        <div class="end-credits-kicker">FRONTIER MECHA ACTION WAR CHRONICLE</div>
        <div class="end-credits-title">鉄屑の戦記</div>
        <div class="end-credits-sub">辺境戦記「灰燼の契約」 — 完結</div>
      </div>

      <div class="end-credits-block">
        <div class="end-credits-sec">CAST // 登場人物</div>
        ${castRows}
      </div>

      <div class="end-credits-block">
        <div class="end-credits-sec">CHRONICLE // 制圧した全6戦区</div>
        ${chapterRows}
      </div>

      <div class="end-credits-block">
        <div class="end-credits-sec">FINAL MACHINE // 最終決戦アセンブリ</div>
        <div class="end-credit-row"><span class="end-credit-role">機体名</span><strong>1号機 ラスティハウンド</strong></div>
        <div class="end-credit-row"><span class="end-credit-role">右手武装</span><strong>${st.weaponR.name}</strong></div>
        <div class="end-credit-row"><span class="end-credit-role">左手武装</span><strong>${st.weaponL.name}</strong></div>
        <div class="end-credit-row"><span class="end-credit-role">肩部武装</span><strong>${st.shoulder.name}</strong></div>
        <div class="end-credit-row"><span class="end-credit-role">バックパック</span><strong>${st.pack.name}</strong></div>
        <div class="end-credit-row"><span class="end-credit-role">脚部 / 駆動</span><strong>${st.legs.name}（${LOCOMOTION_LABELS[st.locomotion]} / ${st.weight}t）</strong></div>
      </div>

      <div class="end-credits-block">
        <div class="end-credits-sec">PILOT RECORD // 傭兵戦績記録</div>
        <div class="end-credit-row"><span class="end-credit-role">総出撃回数</span><strong>${save.missions} 回</strong></div>
        <div class="end-credit-row"><span class="end-credit-role">作戦制圧回数</span><strong>${save.extractions} 回</strong></div>
        <div class="end-credit-row"><span class="end-credit-role">保有クレジット</span><strong>${save.credits.toLocaleString()} CR</strong></div>
        <div class="end-credit-row"><span class="end-credit-role">最高単作戦純利益</span><strong>+${save.bestProfit.toLocaleString()} CR</strong></div>
      </div>

      <div class="end-credits-block end-credits-signoff">
        <div class="end-credits-kicker">THANK YOU FOR PLAYING</div>
        <div class="end-credits-quote">「大義も勲章も燃料にはならない。だが、生き抜いた俺たちの航跡は――確かにこの空へ残った。」</div>
      </div>
    `;
  }

  private renderFinale(save: PersistentSave, fromMissionClear: boolean): void {
    const st = computeWalkerStats(save.equipped);
    this.finaleStatsEl.innerHTML = `
      <div class="end-stat-cell"><span>制圧チャプター</span><strong>${save.clearedChapters.length} / ${CAMPAIGN_CHAPTERS.length} 章</strong></div>
      <div class="end-stat-cell"><span>総出撃 / 制圧</span><strong>${save.missions}回 / ${save.extractions}回</strong></div>
      <div class="end-stat-cell"><span>保有クレジット</span><strong>${save.credits.toLocaleString()} CR</strong></div>
      <div class="end-stat-cell"><span>最終搭乗機</span><strong>${LOCOMOTION_LABELS[st.locomotion]}・${st.weight}t</strong></div>
    `;
    this.btnResult.classList.toggle('hidden', !fromMissionClear);
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (!this.active) return;
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;

      if (this.phase === 'credits' && !this.userScrolling) {
        const maxScroll = Math.max(0, this.creditsViewportEl.scrollHeight - this.creditsViewportEl.clientHeight);
        this.scrollMax = maxScroll;
        if (maxScroll > 0 && this.scrollY < maxScroll) {
          this.scrollY = Math.min(maxScroll, this.scrollY + dt * 42);
          this.creditsViewportEl.scrollTop = this.scrollY;
        } else {
          this.creditsDoneTimer += dt;
          if (this.creditsDoneTimer >= 2.8) {
            this.setPhase('finale');
          }
        }
      }

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }
}

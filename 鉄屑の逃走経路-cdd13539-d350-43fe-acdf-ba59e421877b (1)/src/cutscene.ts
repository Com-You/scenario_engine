import { CampaignChapter, DialogueLine } from './story.js';
import { getPortraitContentHtml, getSpeakerMeta, PortraitId } from './portraits.js';
import { AudioEngine } from './audio.js';
import { VoiceEngine } from './voice.js';

export type CutsceneMode = 'briefing' | 'epilogue' | 'fail';

export interface CutsceneLaunchConfig {
  chapter: CampaignChapter;
  mode: CutsceneMode;
  lines: DialogueLine[];
  finishLabel: string;
  onCameraShot?: (shotIndex: number) => void;
  onComplete: () => void;
}

const CAM_LABELS = [
  'CAM-01 // HERO ORBIT',
  'CAM-02 // SECTOR RECON',
  'CAM-03 // TACTICAL SWEEP',
  'CAM-04 // TARGET LOCK',
  'CAM-05 // LAUNCH DECK',
];

function getActorSide(speaker: PortraitId): 'left' | 'right' | 'center' {
  if (speaker === 'narrator' || speaker === 'system') return 'center';
  if (speaker === 'elena' || speaker === 'kurogane' || speaker === 'enemy_ace' || speaker === 'enemy_comms') {
    return 'right';
  }
  return 'left';
}

function isHostileSpeaker(speaker: PortraitId): boolean {
  return speaker === 'kurogane' || speaker === 'enemy_ace' || speaker === 'enemy_comms';
}

export class CutscenePlayer {
  private audio: AudioEngine;
  private voice: VoiceEngine;

  private rootEl = document.getElementById('cutscene-screen')!;
  private topChapterEl = document.getElementById('cs-top-chapter')!;
  private topSceneTagEl = document.getElementById('cs-top-scenetag')!;
  private topTimecodeEl = document.getElementById('cs-top-timecode')!;
  private camTagEl = document.getElementById('cs-cam-tag');

  private titleCardEl = document.getElementById('cs-title-card');
  private tcNumEl = document.getElementById('cs-tc-num');
  private tcTitleEl = document.getElementById('cs-tc-title');
  private tcSubEl = document.getElementById('cs-tc-sub');
  private interceptBannerEl = document.getElementById('cs-intercept-banner');
  private deployFlashEl = document.getElementById('cs-deploy-flash');

  private radarCanvas = document.getElementById('cs-tactical-canvas') as HTMLCanvasElement;
  private radarCtx: CanvasRenderingContext2D;
  private tacticalTitleEl = document.getElementById('cs-tactical-title');
  private tacticalSubEl = document.getElementById('cs-tactical-sub');

  private waveCanvas = document.getElementById('cs-wave-canvas') as HTMLCanvasElement;
  private waveCtx: CanvasRenderingContext2D;

  private actorsRowEl = document.getElementById('cs-actors-row');
  private actorLeftEl = document.getElementById('cs-actor-left');
  private actorLeftFrameEl = document.getElementById('cs-actor-left-frame');
  private actorLeftNameEl = document.getElementById('cs-actor-left-name');
  private actorLeftCallEl = document.getElementById('cs-actor-left-call');

  private actorRightEl = document.getElementById('cs-actor-right');
  private actorRightFrameEl = document.getElementById('cs-actor-right-frame');
  private actorRightNameEl = document.getElementById('cs-actor-right-name');
  private actorRightCallEl = document.getElementById('cs-actor-right-call');

  private stageEl = document.getElementById('cs-stage')!;
  private portraitFrameEl = document.getElementById('cs-portrait-frame')!;
  private speakerNameEl = document.getElementById('cs-speaker-name')!;
  private speakerCallsignEl = document.getElementById('cs-speaker-callsign')!;
  private speakingBadgeEl = document.getElementById('cs-speaking-badge')!;
  private dialogueTextEl = document.getElementById('cs-dialogue-text')!;
  private progressEl = document.getElementById('cs-progress')!;
  private objectiveStripEl = document.getElementById('cs-objective-strip')!;

  private btnPrev = document.getElementById('cs-btn-prev') as HTMLButtonElement | null;
  private btnAuto = document.getElementById('cs-btn-auto') as HTMLButtonElement;
  private btnVoice = document.getElementById('cs-btn-voice') as HTMLButtonElement;
  private btnReplay = document.getElementById('cs-btn-replay') as HTMLButtonElement;
  private btnNext = document.getElementById('cs-btn-next') as HTMLButtonElement;
  private btnSkip = document.getElementById('cs-btn-skip') as HTMLButtonElement;

  private active = false;
  private finishing = false;
  private config: CutsceneLaunchConfig | null = null;
  private lineIndex = 0;
  private fullText = '';
  private revealedChars = 0;
  private typingDone = false;
  private autoAdvance = true;
  private autoTimer: number | null = null;
  private finishTimer: number | null = null;
  private titleCardTimer: number | null = null;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private elapsedSec = 0;
  private lineElapsedSec = 0;
  private typeAcc = 0;

  private leftSpeaker: PortraitId | null = null;
  private rightSpeaker: PortraitId | null = null;

  constructor(audio: AudioEngine, voice: VoiceEngine) {
    this.audio = audio;
    this.voice = voice;
    this.radarCtx = this.radarCanvas.getContext('2d')!;
    this.waveCtx = this.waveCanvas.getContext('2d')!;

    this.bindEvents();
    this.syncVoiceButton();
    this.voice.onToggle(() => this.syncVoiceButton());
  }

  public isActive(): boolean {
    return this.active;
  }

  private bindEvents(): void {
    this.btnPrev?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.active || this.finishing) return;
      this.audio.unlock();
      this.audio.playUiClick();
      this.prevLine();
    });

    this.btnNext.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.active || this.finishing) return;
      this.audio.unlock();
      this.handleAdvanceClick();
    });

    this.btnSkip.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.active || this.finishing) return;
      this.audio.unlock();
      this.audio.playUiClick();
      this.finish(true);
    });

    this.btnAuto.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playUiClick();
      this.autoAdvance = !this.autoAdvance;
      this.btnAuto.textContent = this.autoAdvance ? '自動送り: ON' : '自動送り: OFF';
      this.btnAuto.classList.toggle('active', this.autoAdvance);
      if (!this.autoAdvance) {
        this.clearAutoTimer();
      } else if (this.typingDone && !this.voice.isSpeaking()) {
        this.scheduleAutoAdvance(900);
      }
    });

    this.btnVoice.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playUiClick();
      const enabled = this.voice.toggle();
      if (enabled && this.active && this.config) {
        this.speakCurrentLine();
      }
    });

    this.btnReplay.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playUiClick();
      this.clearAutoTimer();
      this.speakCurrentLine();
    });

    // Clicking the dialogue box advances or completes typing
    this.stageEl.addEventListener('click', () => {
      if (!this.active || this.finishing) return;
      this.audio.unlock();
      this.handleAdvanceClick();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active || this.finishing) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (e.repeat) return;
        this.audio.unlock();
        this.handleAdvanceClick();
      } else if (e.code === 'ArrowLeft' || e.code === 'Backspace') {
        e.preventDefault();
        this.audio.unlock();
        this.audio.playUiClick();
        this.prevLine();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        this.audio.playUiClick();
        this.finish(true);
      } else if (e.code === 'KeyA') {
        e.preventDefault();
        this.btnAuto.click();
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        this.btnVoice.click();
      }
    });
  }

  private syncVoiceButton(): void {
    const on = this.voice.isEnabled();
    this.btnVoice.textContent = on ? 'ボイス: ON' : 'ボイス: OFF';
    this.btnVoice.classList.toggle('active', on);
  }

  public start(config: CutsceneLaunchConfig): void {
    this.stopInternal();
    this.config = config;
    this.active = true;
    this.finishing = false;
    this.lineIndex = 0;
    this.elapsedSec = 0;
    this.lineElapsedSec = 0;
    this.leftSpeaker = null;
    this.rightSpeaker = null;

    const modeLabel =
      config.mode === 'briefing'
        ? '出撃前ブリーフィング'
        : config.mode === 'epilogue'
        ? '作戦終了デブリーフィング'
        : '緊急帰還通信';

    this.topChapterEl.textContent = `${config.chapter.chapterTitle} // ${modeLabel}`;
    this.objectiveStripEl.textContent =
      config.mode === 'briefing'
        ? `作戦目標: ${config.chapter.missionObjective}  ｜  クリア条件: ${config.chapter.clearCondition.summary}`
        : config.mode === 'epilogue'
        ? `戦区制圧報告: ${config.chapter.chapterTitle}  ｜  ${config.chapter.dateCode}`
        : `緊急帰還報告: ${config.chapter.chapterTitle}  ｜  態勢を立て直せ`;

    if (this.tacticalTitleEl) {
      this.tacticalTitleEl.textContent = `戦術ホログラム // ${config.chapter.clearCondition.missionTypeLabel}`;
    }
    if (this.tacticalSubEl) {
      this.tacticalSubEl.textContent = config.chapter.dateCode;
    }

    this.btnAuto.textContent = this.autoAdvance ? '自動送り: ON' : '自動送り: OFF';
    this.btnAuto.classList.toggle('active', this.autoAdvance);
    this.syncVoiceButton();

    // Reset actor cards
    this.actorLeftEl?.classList.remove('visible', 'active', 'speaking', 'enter');
    this.actorRightEl?.classList.remove('visible', 'active', 'speaking', 'enter', 'hostile');
    this.interceptBannerEl?.classList.add('hidden');
    this.deployFlashEl?.classList.add('hidden');
    this.rootEl.classList.remove('hostile-mode', 'deploying');

    // Show animated chapter title card intro for briefing / epilogue
    if (this.titleCardEl && config.mode !== 'fail') {
      if (this.tcNumEl) {
        this.tcNumEl.textContent =
          config.mode === 'briefing'
            ? `CHAPTER 0${config.chapter.chapterNum} // BRIEFING MOVIE`
            : `CHAPTER 0${config.chapter.chapterNum} // MISSION COMPLETE`;
      }
      if (this.tcTitleEl) this.tcTitleEl.textContent = config.chapter.chapterTitle;
      if (this.tcSubEl) this.tcSubEl.textContent = `${config.chapter.dateCode}  —  ${config.chapter.clearCondition.missionTypeLabel}`;
      this.titleCardEl.classList.remove('hidden', 'fade-out');
      this.titleCardTimer = window.setTimeout(() => {
        this.titleCardEl?.classList.add('fade-out');
      }, 2800);
    } else {
      this.titleCardEl?.classList.add('hidden');
    }

    // Preload initial AI voice clips for zero-latency playback
    this.voice.preload(config.lines.slice(0, 4).map((l) => l.voiceId));

    this.rootEl.classList.remove('hidden');
    this.renderCurrentLine();

    this.lastFrameMs = performance.now();
    this.startLoop();
  }

  public cancel(): void {
    if (!this.active) return;
    this.stopInternal();
  }

  private stopInternal(): void {
    this.active = false;
    this.finishing = false;
    this.clearAutoTimer();
    if (this.finishTimer !== null) {
      window.clearTimeout(this.finishTimer);
      this.finishTimer = null;
    }
    if (this.titleCardTimer !== null) {
      window.clearTimeout(this.titleCardTimer);
      this.titleCardTimer = null;
    }
    this.voice.stop();
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.rootEl.classList.add('hidden');
    this.rootEl.classList.remove('hostile-mode', 'deploying');
    this.deployFlashEl?.classList.add('hidden');
  }

  private finish(immediate = false): void {
    if (this.finishing) return;
    const cfg = this.config;
    const cb = cfg?.onComplete;

    // Brief animated launch shutter when transitioning from briefing into combat
    if (!immediate && cfg?.mode === 'briefing' && cfg.finishLabel.includes('出撃') && this.deployFlashEl) {
      this.finishing = true;
      this.clearAutoTimer();
      this.voice.stop();
      this.rootEl.classList.add('deploying');
      this.deployFlashEl.classList.remove('hidden');
      this.finishTimer = window.setTimeout(() => {
        this.stopInternal();
        this.config = null;
        cb?.();
      }, 520);
      return;
    }

    this.stopInternal();
    this.config = null;
    cb?.();
  }

  private clearAutoTimer(): void {
    if (this.autoTimer !== null) {
      window.clearTimeout(this.autoTimer);
      this.autoTimer = null;
    }
  }

  private scheduleAutoAdvance(delayMs: number): void {
    this.clearAutoTimer();
    if (!this.autoAdvance || !this.active || this.finishing) return;
    this.autoTimer = window.setTimeout(() => {
      if (!this.active || !this.autoAdvance || this.finishing) return;
      this.advanceLine();
    }, delayMs);
  }

  private handleAdvanceClick(): void {
    if (!this.active || !this.config || this.finishing) return;
    if (!this.typingDone) {
      this.revealedChars = this.fullText.length;
      this.typingDone = true;
      this.dialogueTextEl.textContent = this.fullText;
      return;
    }
    this.audio.playUiClick();
    this.advanceLine();
  }

  private prevLine(): void {
    if (!this.config || this.lineIndex <= 0) return;
    this.clearAutoTimer();
    this.voice.stop();
    this.lineIndex -= 1;
    this.renderCurrentLine();
  }

  private advanceLine(): void {
    if (!this.config) return;
    this.clearAutoTimer();
    this.voice.stop();
    if (this.lineIndex + 1 < this.config.lines.length) {
      this.lineIndex += 1;
      this.renderCurrentLine();
    } else {
      this.finish(false);
    }
  }

  private updateActorStage(speaker: PortraitId): void {
    const side = getActorSide(speaker);
    const meta = getSpeakerMeta(speaker);
    const hostile = isHostileSpeaker(speaker);

    this.rootEl.classList.toggle('hostile-mode', hostile);
    if (this.interceptBannerEl) {
      this.interceptBannerEl.classList.toggle('hidden', !hostile);
    }
    if (this.actorsRowEl) {
      this.actorsRowEl.classList.toggle('narrator-mode', side === 'center');
    }

    if (side === 'left' && this.actorLeftEl && this.actorLeftFrameEl) {
      const changed = this.leftSpeaker !== speaker;
      this.leftSpeaker = speaker;
      this.actorLeftEl.style.setProperty('--actor-accent', meta.accentColor);
      if (changed) {
        this.actorLeftFrameEl.className = `cs-actor-frame ${meta.frameClass}`;
        this.actorLeftFrameEl.innerHTML = getPortraitContentHtml(speaker);
        if (this.actorLeftNameEl) {
          this.actorLeftNameEl.textContent = meta.name;
          this.actorLeftNameEl.style.color = meta.accentColor;
        }
        if (this.actorLeftCallEl) this.actorLeftCallEl.textContent = meta.callsign;
        this.actorLeftEl.classList.remove('enter');
        void this.actorLeftEl.offsetWidth;
        this.actorLeftEl.classList.add('enter');
      }
      this.actorLeftEl.classList.add('visible', 'active');
      this.actorRightEl?.classList.remove('active', 'speaking');
    } else if (side === 'right' && this.actorRightEl && this.actorRightFrameEl) {
      const changed = this.rightSpeaker !== speaker;
      this.rightSpeaker = speaker;
      this.actorRightEl.style.setProperty('--actor-accent', meta.accentColor);
      this.actorRightEl.classList.toggle('hostile', hostile);
      if (changed) {
        this.actorRightFrameEl.className = `cs-actor-frame ${meta.frameClass}`;
        this.actorRightFrameEl.innerHTML = getPortraitContentHtml(speaker);
        if (this.actorRightNameEl) {
          this.actorRightNameEl.textContent = meta.name;
          this.actorRightNameEl.style.color = meta.accentColor;
        }
        if (this.actorRightCallEl) this.actorRightCallEl.textContent = meta.callsign;
        this.actorRightEl.classList.remove('enter');
        void this.actorRightEl.offsetWidth;
        this.actorRightEl.classList.add('enter');
      }
      this.actorRightEl.classList.add('visible', 'active');
      this.actorLeftEl?.classList.remove('active', 'speaking');
    } else {
      // Narrator / Chronicle: step both actors back softly
      this.actorLeftEl?.classList.remove('active', 'speaking');
      this.actorRightEl?.classList.remove('active', 'speaking');
    }
  }

  private renderCurrentLine(): void {
    if (!this.config) return;
    const lines = this.config.lines;
    const line = lines[this.lineIndex];
    if (!line) {
      this.finish(false);
      return;
    }

    this.lineElapsedSec = 0;
    const meta = getSpeakerMeta(line.speaker);
    const isNarrator = line.speaker === 'narrator';
    const isLast = this.lineIndex >= lines.length - 1;

    this.stageEl.classList.toggle('is-narrator', isNarrator);
    this.stageEl.style.setProperty('--cs-accent', meta.accentColor);
    this.stageEl.classList.remove('line-cut');
    void this.stageEl.offsetWidth;
    this.stageEl.classList.add('line-cut');

    this.topSceneTagEl.textContent =
      line.sceneTag ?? `${this.config.chapter.dateCode} // ${meta.callsign}`;

    this.portraitFrameEl.className = `cs-portrait-wrap ${meta.frameClass}`;
    this.portraitFrameEl.innerHTML = getPortraitContentHtml(line.speaker);

    this.speakerNameEl.textContent = meta.name;
    this.speakerNameEl.style.color = meta.accentColor;
    this.speakerCallsignEl.textContent = `[${meta.callsign}]`;

    this.updateActorStage(line.speaker);

    this.fullText = line.text;
    this.revealedChars = 0;
    this.typeAcc = 0;
    this.typingDone = false;
    this.dialogueTextEl.textContent = '';

    // Progress segments
    this.progressEl.innerHTML =
      lines
        .map(
          (_, idx) =>
            `<span class="cs-seg${idx < this.lineIndex ? ' done' : idx === this.lineIndex ? ' current' : ''}"></span>`
        )
        .join('') +
      `<span class="cs-seg-count">${String(this.lineIndex + 1).padStart(2, '0')} / ${String(lines.length).padStart(2, '0')}</span>`;

    if (this.btnPrev) {
      this.btnPrev.disabled = this.lineIndex <= 0;
    }
    this.btnNext.textContent = isLast ? `${this.config.finishLabel} ▶` : '次へ ▶';

    const shotIdx = line.cameraShot ?? this.lineIndex;
    if (this.camTagEl) {
      this.camTagEl.textContent = CAM_LABELS[shotIdx % CAM_LABELS.length];
    }
    this.config.onCameraShot?.(shotIdx);

    this.speakCurrentLine();
  }

  private speakCurrentLine(): void {
    if (!this.config) return;
    const line = this.config.lines[this.lineIndex];
    if (!line) return;
    const curIndex = this.lineIndex;

    this.voice.preload([
      this.config.lines[curIndex + 1]?.voiceId,
      this.config.lines[curIndex + 2]?.voiceId,
    ]);

    this.voice.speak(line.speaker, line.text, {
      voiceId: line.voiceId,
      priority: 'cutscene',
      radioSfx: line.speaker !== 'narrator',
      onEnd: () => {
        if (!this.active || this.lineIndex !== curIndex || this.finishing) return;
        if (!this.typingDone) {
          this.revealedChars = this.fullText.length;
          this.typingDone = true;
          this.dialogueTextEl.textContent = this.fullText;
        }
        if (this.autoAdvance) {
          this.scheduleAutoAdvance(950);
        }
      },
    });
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (!this.active) return;
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;
      this.elapsedSec += dt;
      this.lineElapsedSec += dt;

      // Typewriter reveal (~30 chars/sec synced nicely to Japanese speech cadence)
      if (!this.typingDone) {
        this.typeAcc += dt * 30;
        const add = Math.floor(this.typeAcc);
        if (add > 0) {
          this.typeAcc -= add;
          this.revealedChars = Math.min(this.fullText.length, this.revealedChars + add);
          this.dialogueTextEl.textContent = this.fullText.slice(0, this.revealedChars);
          if (this.revealedChars >= this.fullText.length) {
            this.typingDone = true;
          }
        }
      }

      // Live film timecode
      const mins = Math.floor(this.elapsedSec / 60);
      const secs = Math.floor(this.elapsedSec % 60);
      const frames = Math.floor((this.elapsedSec % 1) * 24);
      this.topTimecodeEl.textContent = `記録 ● ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;

      const speaking = this.voice.isSpeaking();
      const energy = this.voice.getWaveformEnergy(this.elapsedSec);
      const line = this.config?.lines[this.lineIndex];
      const side = line ? getActorSide(line.speaker) : 'center';

      this.portraitFrameEl.classList.toggle('speaking', speaking);
      this.speakingBadgeEl.classList.toggle('active', speaking);
      this.speakingBadgeEl.textContent = speaking ? '音声通信中' : '待機中';

      // Drive live voice-energy pulse on active movie actor portrait
      const energyNorm = speaking ? Math.min(1, Math.max(0.12, energy)) : 0;
      this.rootEl.style.setProperty('--cs-voice-energy', energyNorm.toFixed(3));
      this.actorLeftEl?.classList.toggle('speaking', speaking && side === 'left');
      this.actorRightEl?.classList.toggle('speaking', speaking && side === 'right');

      this.drawWaveform(this.elapsedSec, speaking, energy);
      this.drawTacticalOverlay(this.elapsedSec);

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private drawWaveform(t: number, speaking: boolean, energy: number): void {
    const ctx = this.waveCtx;
    const w = this.waveCanvas.width;
    const h = this.waveCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const line = this.config?.lines[this.lineIndex];
    const accent = line ? getSpeakerMeta(line.speaker).accentColor : '#9be885';

    ctx.strokeStyle = 'rgba(155, 232, 133, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const bars = 26;
    const gap = 3;
    const bw = Math.max(2, (w - gap * (bars - 1)) / bars);
    ctx.fillStyle = accent;

    for (let i = 0; i < bars; i++) {
      const norm = i / (bars - 1);
      const bell = Math.sin(norm * Math.PI);
      const osc =
        0.5 +
        0.3 * Math.sin(t * 12.0 + i * 0.65) +
        0.2 * Math.cos(t * 19.5 - i * 1.15);
      const amp = speaking ? Math.max(0.08, energy * bell * osc) : 0.06 + 0.04 * Math.sin(t * 3 + i);
      const bh = Math.max(2, amp * (h - 4));
      const x = i * (bw + gap);
      const y = (h - bh) / 2;
      ctx.globalAlpha = speaking ? 0.9 : 0.35;
      ctx.fillRect(x, y, bw, bh);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Renders an animated, chapter-specific tactical mission hologram
   * so each briefing visually illustrates the actual stage objective.
   */
  private drawTacticalOverlay(t: number): void {
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.44;
    ctx.clearRect(0, 0, w, h);

    const chNum = this.config?.chapter.chapterNum ?? 1;

    // Outer tactical rings
    ctx.strokeStyle = 'rgba(155, 232, 133, 0.24)';
    ctx.lineWidth = 1;
    for (const frac of [0.34, 0.68, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshair lines
    ctx.beginPath();
    ctx.moveTo(cx - r - 6, cy);
    ctx.lineTo(cx + r + 6, cy);
    ctx.moveTo(cx, cy - r - 6);
    ctx.lineTo(cx, cy + r + 6);
    ctx.stroke();

    // Sweeping radar beam
    const sweep = (t * 1.25) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sweep);
    const grad = ctx.createLinearGradient(0, 0, r, 0);
    grad.addColorStop(0, 'rgba(155, 232, 133, 0.28)');
    grad.addColorStop(1, 'rgba(155, 232, 133, 0.02)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, -0.45, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(155, 232, 133, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    ctx.restore();

    const pulse = 0.55 + 0.45 * Math.sin(t * 4.5);

    if (chNum === 1) {
      // Ch1: Refinery encirclement — CRC squad + Ace Scout orbiting center
      ctx.strokeStyle = 'rgba(240, 178, 82, 0.5)';
      ctx.strokeRect(cx - 14, cy - 14, 28, 28);
      for (let i = 0; i < 4; i++) {
        const a = t * 0.45 + (i * Math.PI) / 2;
        const bx = cx + Math.cos(a) * (r * 0.58);
        const by = cy + Math.sin(a) * (r * 0.58);
        ctx.fillStyle = i === 0 ? `rgba(255, 210, 74, ${pulse.toFixed(2)})` : 'rgba(255, 96, 77, 0.85)';
        ctx.beginPath();
        ctx.arc(bx, by, i === 0 ? 4.2 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (chNum === 2) {
      // Ch2: 3 Jamming Relays with expanding interference rings
      const relays = [
        [cx - r * 0.55, cy + r * 0.35],
        [cx, cy - r * 0.1],
        [cx + r * 0.55, cy - r * 0.45],
      ];
      for (let i = 0; i < relays.length; i++) {
        const [rx, ry] = relays[i];
        const ringR = ((t * 18 + i * 7) % 18) + 4;
        ctx.strokeStyle = `rgba(255, 96, 77, ${(1 - ringR / 22).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff604d';
        ctx.fillRect(rx - 3, ry - 3, 6, 6);
      }
    } else if (chNum === 3) {
      // Ch3: Red-Dust Radar Fortress + firing arcs
      ctx.strokeStyle = '#ff9233';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.35, 8 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23a';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.35, 3.8, 0, Math.PI * 2);
      ctx.fill();
      // Artillery trajectory arc
      ctx.strokeStyle = 'rgba(255, 96, 77, 0.7)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.35);
      ctx.quadraticCurveTo(cx + 18, cy, cx - 12, cy + r * 0.65);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (chNum === 4) {
      // Ch4: Gray Ark Defense — friendly ship at south, 3 incoming wave arrows from north
      ctx.fillStyle = '#72e0ee';
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.35);
      ctx.lineTo(cx - 7, cy + r * 0.58);
      ctx.lineTo(cx + 7, cy + r * 0.58);
      ctx.closePath();
      ctx.fill();
      for (let i = -1; i <= 1; i++) {
        const prog = (t * 0.55 + (i + 1) * 0.33) % 1;
        const ex = cx + i * r * 0.45 * (1 - prog * 0.55);
        const ey = cy - r * 0.72 + prog * r * 0.95;
        ctx.fillStyle = `rgba(255, 96, 77, ${(0.95 - prog * 0.4).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (chNum === 5) {
      // Ch5: Underground Reactor — 3 cooling nodes + pulsing thermal meltdown core
      const coreR = 7 + Math.sin(t * 6) * 2.5;
      ctx.fillStyle = `rgba(255, 70, 50, ${(0.4 + pulse * 0.45).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();
      const nodes = [
        [cx - r * 0.58, cy + r * 0.2],
        [cx + r * 0.58, cy + r * 0.2],
        [cx, cy - r * 0.58],
      ];
      for (const [nx, ny] of nodes) {
        ctx.strokeStyle = '#4af0c8';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(nx, ny);
        ctx.stroke();
        ctx.fillStyle = '#4af0c8';
        ctx.fillRect(nx - 3, ny - 3, 6, 6);
      }
    } else {
      // Ch6: Coastal Batteries + Satellite Uplink Beam + Final Boss
      for (const sx of [-1, 1]) {
        const bx = cx + sx * r * 0.58;
        const by = cy - r * 0.08;
        ctx.fillStyle = '#ff604d';
        ctx.fillRect(bx - 3.5, by - 3.5, 7, 7);
      }
      // Satellite uplink beam
      ctx.strokeStyle = `rgba(114, 224, 238, ${(0.45 + pulse * 0.5).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.65);
      ctx.lineTo(cx, cy - r * 0.78);
      ctx.stroke();
      // Final boss marker
      ctx.fillStyle = '#ffd23a';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.48, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Squad position marker at south
    ctx.strokeStyle = '#9be885';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 4, cy + r * 0.64 - 4, 8, 8);
  }
}

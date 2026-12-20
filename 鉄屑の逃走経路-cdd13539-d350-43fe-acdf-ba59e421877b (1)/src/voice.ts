import { PortraitId } from './portraits.js';
import { AudioEngine } from './audio.js';
import { debugLog, debugLogThrottled } from './debug_logger.js';
import {
  CHARACTER_VOICE_REGISTRY,
  CharacterVoiceProfile,
  ENABLE_ARENA_SPEECH_SYNTHESIS_FALLBACK,
  isArenaVoiceClipAvailable,
  RUNTIME_VOICE_PROFILES,
  VOICE_PIPELINE_DEFAULTS,
} from './voice_profiles.js';

export type {
  CharacterVoiceProfile,
  CharacterVoiceGenerationProfile,
  GeminiTtsVoicePreset,
  GenerateSpeechRequestPayload,
  RadioFilterPresetId,
  RadioFilterPresetSpec,
  TtsGenerationParams,
  VoiceCharacterGroup,
  VoiceClipManifestEntry,
} from './voice_profiles.js';
export {
  CHARACTER_VOICE_REGISTRY,
  ENABLE_ARENA_SPEECH_SYNTHESIS_FALLBACK,
  GENERATED_ARENA_VOICE_IDS,
  RUNTIME_VOICE_PROFILES,
  VOICE_PIPELINE_DEFAULTS,
  buildGenerateSpeechParams,
  getVoiceClipManifest,
  getVoiceGenerationProfile,
  getVoiceProfilesByGroup,
  isArenaVoiceClipAvailable,
} from './voice_profiles.js';

// Character radio profiles (squelch tone, volume, and waveform pacing)
// Canonical definitions live in src/voice_profiles.ts (and mirrored in assets/audio/voice_profiles.json).
const VOICE_PROFILES: Record<PortraitId, CharacterVoiceProfile> = RUNTIME_VOICE_PROFILES;

export interface SpeakOptions {
  voiceId?: string;
  priority?: 'cutscene' | 'radio';
  radioSfx?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}

function sanitizeForSpeech(raw: string): string {
  return raw
    .replace(/[「」『』]/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/([。！？!?])(?:――|……)+/g, '$1')
    .replace(/――/g, '、')
    .replace(/……/g, '、')
    .replace(/([。！？!?])、+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export class VoiceEngine {
  private audio: AudioEngine;
  private enabled = true;
  private speaking = false;
  private activeSpeaker: PortraitId | null = null;
  private activePriority: 'cutscene' | 'radio' = 'radio';
  private speakSeq = 0;
  private fallbackTimer: number | null = null;
  private blipInterval: number | null = null;
  private listeners = new Set<(enabled: boolean) => void>();

  // Pre-generated natural AI voice clips (assets/audio/vo/<voiceId>.mp3)
  private clipCache = new Map<string, AudioBuffer>();
  private clipLoads = new Map<string, Promise<AudioBuffer | null>>();
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private voiceAnalyser: AnalyserNode | null = null;
  private analyserBins: Uint8Array<ArrayBuffer> | null = null;

  // Web Speech API fallback state (used for Arena voices while AI MP3s are pending)
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private speechStartWatchdog: number | null = null;
  private cachedJaVoices: SpeechSynthesisVoice[] = [];
  private speechVoicesBound = false;

  constructor(audio: AudioEngine) {
    this.audio = audio;
    this.initSpeechSynthesisVoices();
  }

  private initSpeechSynthesisVoices(): void {
    if (this.speechVoicesBound || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    this.speechVoicesBound = true;
    const refresh = () => {
      try {
        const list = window.speechSynthesis.getVoices();
        this.cachedJaVoices = list.filter((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
      } catch {
        this.cachedJaVoices = [];
      }
    };
    refresh();
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    } catch {
      // Older browsers may not expose addEventListener on speechSynthesis
    }
    window.addEventListener('beforeunload', () => {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore teardown errors
      }
    });
  }

  private shouldUseArenaSpeechFallback(speaker: PortraitId, voiceId?: string): boolean {
    if (!ENABLE_ARENA_SPEECH_SYNTHESIS_FALLBACK) return false;
    return speaker.startsWith('arena_') || Boolean(voiceId && voiceId.startsWith('arena_'));
  }

  private pickJapaneseVoice(
    speaker: PortraitId,
    gender: CharacterVoiceProfile['gender']
  ): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (this.cachedJaVoices.length === 0) {
      try {
        this.cachedJaVoices = window.speechSynthesis
          .getVoices()
          .filter((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
      } catch {
        return null;
      }
    }
    if (this.cachedJaVoices.length === 0) return null;

    const femaleHints = ['nanami', 'haruka', 'kyoko', 'o-ren', 'ayumi', 'sayaka', 'mayu', 'shiori', 'female', '女'];
    const maleHints = ['keita', 'ichiro', 'otoya', 'hattori', 'kenji', 'naoki', 'daichi', 'male', '男'];

    let pool = this.cachedJaVoices;
    if (gender === 'female') {
      const matched = this.cachedJaVoices.filter((v) =>
        femaleHints.some((h) => v.name.toLowerCase().includes(h))
      );
      if (matched.length > 0) pool = matched;
    } else if (gender === 'male') {
      const matched = this.cachedJaVoices.filter((v) =>
        maleHints.some((h) => v.name.toLowerCase().includes(h))
      );
      if (matched.length > 0) pool = matched;
    }

    let hash = 0;
    for (let i = 0; i < speaker.length; i++) {
      hash = (hash * 31 + speaker.charCodeAt(i)) >>> 0;
    }
    return pool[hash % pool.length] ?? this.cachedJaVoices[0] ?? null;
  }

  public preload(voiceIds: (string | undefined)[]): void {
    for (const id of voiceIds) {
      if (!id || this.clipCache.has(id) || this.clipLoads.has(id)) continue;
      if (id.startsWith('arena_') && !isArenaVoiceClipAvailable(id)) continue;
      void this.loadClipBuffer(id);
    }
  }

  private getClipUrl(voiceId: string): string {
    return `assets/audio/vo/${voiceId}.mp3`;
  }

  private async loadClipBuffer(voiceId: string): Promise<AudioBuffer | null> {
    const cached = this.clipCache.get(voiceId);
    if (cached) return cached;

    const existing = this.clipLoads.get(voiceId);
    if (existing) return existing;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const ctx = this.audio.getContext();
        if (!ctx) return null;
        const resp = await fetch(this.getClipUrl(voiceId));
        if (!resp.ok) {
          debugLogThrottled(`vo_miss_${voiceId}`, 'WARN', `ボイス読込失敗 (${resp.status}): ${voiceId}`, 10000);
          return null;
        }
        const arr = await resp.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.clipCache.set(voiceId, decoded);
        return decoded;
      } catch (err) {
        debugLogThrottled(
          `vo_err_${voiceId}`,
          'WARN',
          `ボイスデコード失敗 (${voiceId}): ${err instanceof Error ? err.message : String(err)}`,
          10000
        );
        return null;
      } finally {
        this.clipLoads.delete(voiceId);
      }
    })();

    this.clipLoads.set(voiceId, promise);
    return promise;
  }

  private ensureAnalyser(ctx: AudioContext): AnalyserNode {
    if (this.voiceAnalyser && this.voiceAnalyser.context === ctx) {
      return this.voiceAnalyser;
    }
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    this.voiceAnalyser = analyser;
    this.analyserBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    return analyser;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled !== enabled) {
      debugLog('AUDIO', `ボイス設定切替: ${enabled ? 'ON' : 'OFF'}`);
    }
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
    }
    for (const cb of this.listeners) {
      cb(this.enabled);
    }
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public onToggle(cb: (enabled: boolean) => void): void {
    this.listeners.add(cb);
  }

  public isSpeaking(): boolean {
    return this.speaking;
  }

  public getActiveSpeaker(): PortraitId | null {
    return this.speaking ? this.activeSpeaker : null;
  }

  public getWaveformEnergy(timeSec: number): number {
    if (!this.speaking) return 0.04;

    // Live RMS energy from the real AI voice playback when routed through Web Audio
    if (this.activeBufferSource && this.voiceAnalyser && this.analyserBins) {
      this.voiceAnalyser.getByteTimeDomainData(this.analyserBins);
      let sumSq = 0;
      for (let i = 0; i < this.analyserBins.length; i++) {
        const norm = (this.analyserBins[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / this.analyserBins.length);
      return Math.max(0.08, Math.min(1.0, rms * 3.8 + 0.08));
    }

    const profile = this.activeSpeaker ? (VOICE_PROFILES[this.activeSpeaker] ?? VOICE_PROFILES.system) : VOICE_PROFILES.system;
    const f1 = 7.5 * profile.rate;
    const f2 = 13.2 * profile.rate;
    const f3 = 3.1;
    const wave =
      0.42 +
      0.28 * Math.sin(timeSec * f1) +
      0.18 * Math.sin(timeSec * f2 + 1.3) +
      0.12 * Math.cos(timeSec * f3);
    return Math.max(0.12, Math.min(1.0, wave));
  }

  public stop(): void {
    this.speakSeq += 1;
    this.clearTimers();
    this.stopActiveAudio();
    this.speaking = false;
    this.activeSpeaker = null;
    this.audio.setVoiceDucking(false);
  }

  private stopActiveAudio(): void {
    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {
        // Already stopped
      }
      this.activeBufferSource = null;
    }
    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.onended = null;
        this.activeHtmlAudio.onerror = null;
        this.activeHtmlAudio.pause();
        this.activeHtmlAudio.currentTime = 0;
      } catch {
        // Ignore cleanup errors
      }
      this.activeHtmlAudio = null;
    }
    if (this.activeUtterance) {
      try {
        this.activeUtterance.onstart = null;
        this.activeUtterance.onend = null;
        this.activeUtterance.onerror = null;
      } catch {
        // Ignore cleanup errors
      }
      this.activeUtterance = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cancel errors
        }
      }
    } else if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending)
    ) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  private clearTimers(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.blipInterval !== null) {
      window.clearInterval(this.blipInterval);
      this.blipInterval = null;
    }
    if (this.speechStartWatchdog !== null) {
      window.clearTimeout(this.speechStartWatchdog);
      this.speechStartWatchdog = null;
    }
  }

  public speak(speaker: PortraitId, rawText: string, options: SpeakOptions = {}): void {
    const priority = options.priority ?? 'radio';
    const playRadioSfx = options.radioSfx ?? speaker !== 'narrator';

    // Don't let ambient combat radio interrupt a cutscene voice
    if (priority === 'radio' && this.speaking && this.activePriority === 'cutscene') {
      return;
    }

    this.stop();
    const seq = this.speakSeq;
    const text = sanitizeForSpeech(rawText);
    const registryProfile = CHARACTER_VOICE_REGISTRY[speaker];
    const profile: CharacterVoiceProfile = registryProfile
      ? {
          pitch: registryProfile.runtime.pitch,
          rate: registryProfile.runtime.rate,
          volume: registryProfile.runtime.volume,
          gender: registryProfile.runtime.gender,
          blipFreq: registryProfile.runtime.blipFreq,
        }
      : VOICE_PROFILES[speaker] ?? VOICE_PROFILES.system;
    const estDurationMs = Math.max(1800, Math.min(12000, Math.round((text.length * 140) / profile.rate)));

    if (!this.enabled || this.audio.isMuted() || !text) {
      if (playRadioSfx && !this.audio.isMuted()) {
        this.audio.playRadioSquelch('blip', profile.blipFreq / 800);
      }
      if (options.onEnd) {
        this.fallbackTimer = window.setTimeout(() => {
          if (seq !== this.speakSeq) return;
          options.onEnd?.();
        }, estDurationMs);
      }
      return;
    }

    if (playRadioSfx) {
      this.audio.playRadioSquelch('open', profile.blipFreq / 800);
    }

    const preview = text.length > 26 ? `${text.slice(0, 26)}…` : text;
    const canPlayAiClip = Boolean(
      options.voiceId && (!options.voiceId.startsWith('arena_') || isArenaVoiceClipAvailable(options.voiceId))
    );
    const useArenaTtsFallback = !canPlayAiClip && this.shouldUseArenaSpeechFallback(speaker, options.voiceId);
    const modeTag = canPlayAiClip
      ? `AI:${options.voiceId}`
      : useArenaTtsFallback
      ? `TTS代替(p=${profile.pitch.toFixed(2)},r=${profile.rate.toFixed(2)},${profile.gender})`
      : 'SQUELCH';

    debugLog('AUDIO', `ボイス再生 [${priority === 'cutscene' ? '演出' : '無線'}] ${speaker} (${modeTag}): 「${preview}」`);

    // Primary path: play pre-generated studio-quality natural AI voice MP3.
    // Arena voice IDs are registered in voice_profiles.ts/json and will auto-play as soon as
    // their MP3s are present in GENERATED_ARENA_VOICE_IDS; avoid 404 network errors while quota-pending.
    if (canPlayAiClip && options.voiceId) {
      void this.playAiVoiceClip(options.voiceId, speaker, text, profile, priority, playRadioSfx, seq, estDurationMs, options);
      return;
    }

    // Arena mode synthetic full-voice fallback using browser Web Speech API (`speechSynthesis`)
    // driven by each pilot's registered voice parameters until AI MP3 files are replaced.
    if (useArenaTtsFallback) {
      this.playSpeechSynthesisFallback(speaker, text, profile, priority, playRadioSfx, seq, estDurationMs, options);
      return;
    }

    // Non-arena lines without an AI voice clip: subtle radio squelch timing only
    this.playRadioSquelchFallback(speaker, text, profile, priority, playRadioSfx, seq, estDurationMs, options);
  }

  private async playAiVoiceClip(
    voiceId: string,
    speaker: PortraitId,
    fallbackText: string,
    profile: CharacterVoiceProfile,
    priority: 'cutscene' | 'radio',
    playRadioSfx: boolean,
    seq: number,
    estDurationMs: number,
    options: SpeakOptions
  ): Promise<void> {
    this.speaking = true;
    this.activeSpeaker = speaker;
    this.activePriority = priority;
    this.audio.setVoiceDucking(true);

    let finished = false;
    const finishLine = () => {
      if (finished || seq !== this.speakSeq) return;
      finished = true;
      this.clearTimers();
      this.stopActiveAudio();
      this.speaking = false;
      this.activeSpeaker = null;
      this.audio.setVoiceDucking(false);
      if (playRadioSfx && !this.audio.isMuted()) {
        this.audio.playRadioSquelch('close', profile.blipFreq / 800);
      }
      options.onEnd?.();
    };

    const ctx = this.audio.getContext();
    const dest = this.audio.getVoiceDestination();

    if (ctx && dest) {
      const buf = await this.loadClipBuffer(voiceId);
      if (seq !== this.speakSeq) return;

      if (buf) {
        try {
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          if (seq !== this.speakSeq) return;

          const src = ctx.createBufferSource();
          src.buffer = buf;

          const cutscenePreset = VOICE_PIPELINE_DEFAULTS.radioFilterPresets.cutscene_clean;
          const radioPreset = VOICE_PIPELINE_DEFAULTS.radioFilterPresets.radio_clarity;

          const gain = ctx.createGain();
          gain.gain.value =
            (priority === 'cutscene' ? cutscenePreset.gainMultiplier : radioPreset.gainMultiplier) *
            profile.volume;

          const analyser = this.ensureAnalyser(ctx);

          // Keep cutscene voices 100% clean and natural; for in-combat radio, apply only a very gentle clarity polish
          if (priority === 'radio' && speaker !== 'narrator') {
            const hp = ctx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.value = radioPreset.highpassHz;

            const presence = ctx.createBiquadFilter();
            presence.type = 'peaking';
            presence.frequency.value = radioPreset.peakingHz;
            presence.Q.value = radioPreset.peakingQ;
            presence.gain.value = radioPreset.peakingGainDb;

            src.connect(hp);
            hp.connect(presence);
            presence.connect(gain);
          } else {
            src.connect(gain);
          }

          gain.connect(analyser);
          analyser.connect(dest);

          this.activeBufferSource = src;
          src.onended = () => finishLine();

          // Slight 70ms lead-in after radio squelch open click
          const startDelay = playRadioSfx ? 0.065 : 0.01;
          src.start(ctx.currentTime + startDelay);
          options.onStart?.();

          this.fallbackTimer = window.setTimeout(() => {
            finishLine();
          }, Math.round((buf.duration + startDelay) * 1000) + 1200);
          return;
        } catch {
          // Fall through to HTMLAudioElement fallback
        }
      }
    }

    // HTMLAudioElement fallback if AudioContext wasn't unlocked yet
    if (typeof Audio !== 'undefined') {
      try {
        const el = new Audio(this.getClipUrl(voiceId));
        el.volume = Math.min(1, profile.volume);
        this.activeHtmlAudio = el;

        const played = await new Promise<boolean>((resolve) => {
          el.onended = () => finishLine();
          el.onerror = () => resolve(false);
          const p = el.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              options.onStart?.();
              resolve(true);
            }).catch(() => resolve(false));
          } else {
            options.onStart?.();
            resolve(true);
          }
        });

        if (seq !== this.speakSeq) return;
        if (played) {
          this.fallbackTimer = window.setTimeout(() => {
            finishLine();
          }, estDurationMs + 14000);
          return;
        }
      } catch {
        // Fall through to silent radio squelch timing
      }
    }

    if (seq !== this.speakSeq) return;
    if (this.shouldUseArenaSpeechFallback(speaker, voiceId)) {
      debugLogThrottled(
        `vo_fallback_${voiceId}`,
        'AUDIO',
        `ボイス再生フォールバック (${voiceId}): MP3再生不可 → Web Speech API 日本語機械音声へ切替`,
        8000
      );
      this.playSpeechSynthesisFallback(speaker, fallbackText, profile, priority, playRadioSfx, seq, estDurationMs, options);
      return;
    }

    debugLogThrottled(
      `vo_fallback_${voiceId}`,
      'AUDIO',
      `ボイス再生フォールバック (${voiceId}): MP3再生不可 → 無線音待機のみ（機械音声無効）`,
      8000
    );
    this.playRadioSquelchFallback(speaker, fallbackText, profile, priority, playRadioSfx, seq, estDurationMs, options);
  }

  private playSpeechSynthesisFallback(
    speaker: PortraitId,
    text: string,
    profile: CharacterVoiceProfile,
    priority: 'cutscene' | 'radio',
    playRadioSfx: boolean,
    seq: number,
    estDurationMs: number,
    options: SpeakOptions
  ): void {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      debugLogThrottled(
        `vo_tts_unavail_${speaker}`,
        'WARN',
        `Web Speech API 非対応環境 (${speaker}): 無線音待機フォールバックへ切替`,
        10000
      );
      this.playRadioSquelchFallback(speaker, text, profile, priority, playRadioSfx, seq, estDurationMs, options);
      return;
    }

    const synth = window.speechSynthesis;
    this.speaking = true;
    this.activeSpeaker = speaker;
    this.activePriority = priority;
    this.audio.setVoiceDucking(true);

    let finished = false;
    let started = false;
    let onStartNotified = false;

    const notifyStart = () => {
      if (onStartNotified || seq !== this.speakSeq) return;
      onStartNotified = true;
      options.onStart?.();
    };

    const finishLine = () => {
      if (finished || seq !== this.speakSeq) return;
      finished = true;
      this.clearTimers();
      this.stopActiveAudio();
      this.speaking = false;
      this.activeSpeaker = null;
      this.audio.setVoiceDucking(false);
      if (playRadioSfx && !this.audio.isMuted()) {
        this.audio.playRadioSquelch('close', profile.blipFreq / 800);
      }
      options.onEnd?.();
    };

    try {
      // Cancel any residual utterance before speaking the new line
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ja-JP';
      utterance.pitch = Math.max(0.5, Math.min(1.8, profile.pitch));
      utterance.rate = Math.max(0.6, Math.min(1.6, profile.rate));
      utterance.volume = Math.max(0.0, Math.min(1.0, profile.volume));

      const jaVoice = this.pickJapaneseVoice(speaker, profile.gender);
      if (jaVoice) {
        utterance.voice = jaVoice;
      }

      utterance.onstart = () => {
        if (finished || seq !== this.speakSeq) return;
        started = true;
        if (this.speechStartWatchdog !== null) {
          window.clearTimeout(this.speechStartWatchdog);
          this.speechStartWatchdog = null;
        }
        notifyStart();
        // Refresh generous safety timeout once real speech has begun
        if (this.fallbackTimer !== null) {
          window.clearTimeout(this.fallbackTimer);
        }
        this.fallbackTimer = window.setTimeout(() => {
          finishLine();
        }, Math.max(estDurationMs + 5000, 16000));
      };

      utterance.onend = () => {
        finishLine();
      };

      utterance.onerror = (ev) => {
        if (finished || seq !== this.speakSeq) return;
        const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error ?? 'unknown';
        if (errCode === 'canceled' || errCode === 'interrupted') {
          return;
        }
        debugLogThrottled(
          `vo_tts_err_${speaker}`,
          'WARN',
          `Web Speech API 再生エラー (${speaker}: ${errCode}) → 待機タイマー継続`,
          8000
        );
        if (!started) {
          this.clearTimers();
          this.stopActiveAudio();
          this.playRadioSquelchFallback(speaker, text, profile, priority, playRadioSfx, seq, estDurationMs, options);
        } else {
          finishLine();
        }
      };

      this.activeUtterance = utterance;
      synth.speak(utterance);

      // Watchdog for environments where speechSynthesis is present but has no OS TTS backend
      // (e.g. headless Chromium), ensuring the pre-battle intro still completes cleanly.
      this.speechStartWatchdog = window.setTimeout(() => {
        if (finished || started || seq !== this.speakSeq) return;
        if (synth.speaking) {
          started = true;
          notifyStart();
          return;
        }
        notifyStart();
        if (this.fallbackTimer !== null) {
          window.clearTimeout(this.fallbackTimer);
        }
        this.fallbackTimer = window.setTimeout(() => {
          finishLine();
        }, Math.max(1200, estDurationMs - 1100));
      }, 1100);

      // Absolute safety timeout so an unresponsive speechSynthesis engine never softlocks combat start
      this.fallbackTimer = window.setTimeout(() => {
        finishLine();
      }, Math.max(estDurationMs + 6000, 15000));
    } catch (err) {
      debugLogThrottled(
        `vo_tts_throw_${speaker}`,
        'WARN',
        `Web Speech API 例外 (${speaker}): ${err instanceof Error ? err.message : String(err)}`,
        8000
      );
      this.clearTimers();
      this.stopActiveAudio();
      this.playRadioSquelchFallback(speaker, text, profile, priority, playRadioSfx, seq, estDurationMs, options);
    }
  }

  private playRadioSquelchFallback(
    speaker: PortraitId,
    text: string,
    profile: CharacterVoiceProfile,
    priority: 'cutscene' | 'radio',
    playRadioSfx: boolean,
    seq: number,
    estDurationMs: number,
    options: SpeakOptions
  ): void {
    // Graceful non-robotic fallback if MP3 playback is temporarily unavailable
    this.speaking = true;
    this.activeSpeaker = speaker;
    this.activePriority = priority;
    this.audio.setVoiceDucking(true);
    options.onStart?.();

    let blipCount = 0;
    const maxBlips = Math.min(3, Math.max(1, Math.floor(text.length / 22)));
    this.blipInterval = window.setInterval(() => {
      if (seq !== this.speakSeq) return;
      blipCount += 1;
      if (blipCount <= maxBlips && !this.audio.isMuted()) {
        this.audio.playRadioSquelch('blip', (profile.blipFreq / 800) * (0.96 + Math.random() * 0.08));
      }
    }, 450);

    this.fallbackTimer = window.setTimeout(() => {
      if (seq !== this.speakSeq) return;
      this.clearTimers();
      this.speaking = false;
      this.activeSpeaker = null;
      this.audio.setVoiceDucking(false);
      if (playRadioSfx && !this.audio.isMuted()) {
        this.audio.playRadioSquelch('close', profile.blipFreq / 800);
      }
      options.onEnd?.();
    }, estDurationMs);
  }
}

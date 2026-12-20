import { ArmorParts, AudioMode, MapId, PilotGender, ScreenMode } from './types.js';
import { EnemyVariantId } from './story.js';
import { debugLog, debugLogThrottled } from './debug_logger.js';

export interface PlayerHitAudioOpts {
  weaponKind?: string;
  part?: keyof ArmorParts;
  damage?: number;
}

export interface CombatAudioTelemetry {
  active: boolean;
  onFoot: boolean;
  alive: boolean;
  armor: ArmorParts | null;
  pilotHp: number;
  heat: number;
  overheatLimit: number;
  moving: boolean;
  closestMissileDist: number | null;
  lockedOnByEnemy?: boolean;
}

export type StageBgmState =
  | 'stage_rustbelt'
  | 'stage_highway'
  | 'stage_outpost'
  | 'stage_frostbase'
  | 'stage_reactor'
  | 'stage_scrapyard';

export type AceBgmState =
  | 'ace_scout'
  | 'ace_phantom'
  | 'ace_warden'
  | 'ace_wolf'
  | 'ace_kurogane'
  | 'ace_kurogane_final';

export type BgmState = 'hangar' | 'onfoot' | StageBgmState | AceBgmState;

export interface MusicContext {
  screen: ScreenMode;
  mapId?: MapId;
  onFoot: boolean;
  alertLevel: number; // 0..100
  pursuitActive: boolean;
  inCombat: boolean;
  damaged: boolean;
  aceEngaged?: boolean;
  aceVariantId?: EnemyVariantId | null;
}

export type EnemyRadioVoiceKind = 'death' | 'eject' | 'pilot_death' | 'panic' | 'taunt';

export interface EnemyRadioVoiceEntry {
  url: string;
  /** Exact Japanese radio subtitle text matching the audio clip 1:1. */
  text: string;
}

export const ENEMY_RADIO_VOICES_BY_GENDER: Record<
  PilotGender,
  Record<EnemyRadioVoiceKind, readonly EnemyRadioVoiceEntry[]>
> = {
  male: {
    death: [
      { url: 'assets/audio/vo_death_1.wav', text: '傍受通信「ぐあっ……装甲が、持たん……！」' },
      { url: 'assets/audio/vo_death_2.wav', text: '傍受通信「うわああっ！ 脱出装置が……くそっ！」' },
      { url: 'assets/audio/vo_death_3.wav', text: '傍受通信「がはっ……やられた……！」' },
      { url: 'assets/audio/vo_death_4.wav', text: '傍受通信「くそっ、炉心が臨界だ……！ もうダメだあっ！」' },
      { url: 'assets/audio/vo_death_5.wav', text: '傍受通信「ばかな……正面装甲ごと抜かれただと……！ ぐあっ！」' },
      { url: 'assets/audio/vo_death_6.wav', text: '傍受通信「コックピットに火がっ！ 誰か、誰か助けてくれええっ！」' },
      { url: 'assets/audio/vo_death_7.wav', text: '傍受通信「ぐほっ……機体が、動かん……これまで、か……」' },
      { url: 'assets/audio/vo_death_8.wav', text: '傍受通信「ちっ、ここまでか……！ ハッチが、開かないっ……！」' },
      { url: 'assets/audio/vo_death_9.wav', text: '傍受通信「なにっ、こいつ化け物か！？ うわああああっ！」' },
    ],
    eject: [
      { url: 'assets/audio/vo_eject_1.wav', text: '傍受通信「機体が限界だ！ 緊急脱出するっ！」' },
      { url: 'assets/audio/vo_eject_2.wav', text: '傍受通信「くそっ、こいつはもうダメだ！ ベイルアウトする！」' },
      { url: 'assets/audio/vo_eject_3.wav', text: '傍受通信「だめだ、爆発する！ 脱出ポッド射出！」' },
      { url: 'assets/audio/vo_eject_4.wav', text: '傍受通信「くっ、機体を放棄する！ 脱出っ！」' },
    ],
    pilot_death: [
      { url: 'assets/audio/vo_pilot_death_1.wav', text: '傍受通信「うぐっ……生身じゃ、無理だ……！」' },
      { url: 'assets/audio/vo_pilot_death_2.wav', text: '傍受通信「ぎゃあああっ……！」' },
      { url: 'assets/audio/vo_pilot_death_3.wav', text: '傍受通信「くそっ……脱出まで、したのに……！」' },
      { url: 'assets/audio/vo_pilot_death_4.wav', text: '傍受通信「がはっ……ここまで、か……！」' },
    ],
    panic: [
      { url: 'assets/audio/vo_panic_1.wav', text: '傍受通信「うわあっ！ 歩行機が突っ込んでくる！ 逃げろおっ！」' },
      { url: 'assets/audio/vo_panic_2.wav', text: '傍受通信「ひぃっ！ 来るなっ！ 踏み潰される！」' },
    ],
    taunt: [
      { url: 'assets/audio/vo_m_taunt_1.mp3', text: '傍受通信「なめるなよ傭兵！ 歩兵の意地を見せてやる！」' },
      { url: 'assets/audio/vo_m_taunt_2.mp3', text: '傍受通信「対ウォーカー地雷を食らいやがれ！」' },
    ],
  },
  female: {
    death: [
      { url: 'assets/audio/vo_f_death_1.mp3', text: '傍受通信「くっ……装甲が、もう持たない……！」' },
      { url: 'assets/audio/vo_f_death_2.mp3', text: '傍受通信「きゃああっ！ 脱出ハッチが……開かないっ！」' },
      { url: 'assets/audio/vo_f_death_3.mp3', text: '傍受通信「うぐっ……正面から抜かれた……！？ ばかな……」' },
      { url: 'assets/audio/vo_f_death_4.mp3', text: '傍受通信「炉心が臨界よ！ だめ、爆発するっ！ いやああっ！」' },
      { url: 'assets/audio/vo_f_death_5.mp3', text: '傍受通信「ちっ、ここまで……か……！ 機体が、動かないっ……」' },
      { url: 'assets/audio/vo_f_death_6.mp3', text: '傍受通信「コックピットに火がっ！ 誰か、援護してっ！ あああっ！」' },
      { url: 'assets/audio/vo_f_death_7.mp3', text: '傍受通信「なにこの動き……傭兵のくせにっ！ うわああっ！」' },
      { url: 'assets/audio/vo_f_death_8.mp3', text: '傍受通信「ぐっ……やられた……あとは、頼むわ……」' },
    ],
    eject: [
      { url: 'assets/audio/vo_f_eject_1.mp3', text: '傍受通信「機体が限界よ！ 緊急脱出するっ！」' },
      { url: 'assets/audio/vo_f_eject_2.mp3', text: '傍受通信「くっ、もう持たない！ ベイルアウトするわ！」' },
      { url: 'assets/audio/vo_f_eject_3.mp3', text: '傍受通信「だめ、爆発するっ！ 脱出ポッド射出！」' },
      { url: 'assets/audio/vo_f_eject_4.mp3', text: '傍受通信「ちっ、機体を放棄するわ！ 地上戦で仕留めてやる！」' },
    ],
    pilot_death: [
      { url: 'assets/audio/vo_f_pilot_death_1.mp3', text: '傍受通信「うぐっ……生身じゃ、やっぱり無理……！」' },
      { url: 'assets/audio/vo_f_pilot_death_2.mp3', text: '傍受通信「きゃああっ……！」' },
      { url: 'assets/audio/vo_f_pilot_death_3.mp3', text: '傍受通信「くっ……せっかく、脱出したのに……！」' },
      { url: 'assets/audio/vo_f_pilot_death_4.mp3', text: '傍受通信「あっ……ここまで、なの……！」' },
    ],
    panic: [
      { url: 'assets/audio/vo_f_panic_1.mp3', text: '傍受通信「うそっ、ウォーカーが突っ込んでくる！ 逃げなきゃっ！」' },
      { url: 'assets/audio/vo_f_panic_2.mp3', text: '傍受通信「ひぃっ！ 来ないでっ！ 踏み潰されるっ！」' },
      { url: 'assets/audio/vo_f_panic_3.mp3', text: '傍受通信「まずい、こっちに向かってくる！ 誰か止めてっ！」' },
    ],
    taunt: [
      { url: 'assets/audio/vo_f_taunt_1.mp3', text: '傍受通信「まだ終わってないわよ！ 脚を吹き飛ばしてやる！」' },
      { url: 'assets/audio/vo_f_taunt_2.mp3', text: '傍受通信「生身だと思って油断したわね！ 地雷を味わいなさい！」' },
    ],
  },
};

export const ENEMY_RADIO_VOICES = ENEMY_RADIO_VOICES_BY_GENDER.male;

const STAGE_BGM_BY_MAP: Record<MapId, StageBgmState> = {
  rustbelt: 'stage_rustbelt',
  highway: 'stage_highway',
  outpost: 'stage_outpost',
  frostbase: 'stage_frostbase',
  reactor: 'stage_reactor',
  scrapyard: 'stage_scrapyard',
};

const ACE_BGM_BY_VARIANT: Partial<Record<EnemyVariantId, AceBgmState>> = {
  ace_scout: 'ace_scout',
  ace_phantom: 'ace_phantom',
  ace_warden: 'ace_warden',
  ace_wolf: 'ace_wolf',
  ace_kurogane: 'ace_kurogane',
  ace_kurogane_final: 'ace_kurogane_final',
};

const DEFAULT_ACE_BGM_BY_MAP: Record<MapId, AceBgmState> = {
  rustbelt: 'ace_scout',
  highway: 'ace_phantom',
  outpost: 'ace_warden',
  frostbase: 'ace_wolf',
  reactor: 'ace_kurogane',
  scrapyard: 'ace_kurogane_final',
};

const ALL_BGM_STATES: BgmState[] = [
  'hangar',
  'onfoot',
  'stage_rustbelt',
  'stage_highway',
  'stage_outpost',
  'stage_frostbase',
  'stage_reactor',
  'stage_scrapyard',
  'ace_scout',
  'ace_phantom',
  'ace_warden',
  'ace_wolf',
  'ace_kurogane',
  'ace_kurogane_final',
];

const BGM_TRACK_URLS: Record<BgmState, string> = {
  hangar: 'assets/audio/bgm_hangar.mp3',
  onfoot: 'assets/audio/bgm_onfoot.mp3',
  stage_rustbelt: 'assets/audio/bgm_stage_rustbelt.mp3',
  stage_highway: 'assets/audio/bgm_stage_highway.mp3',
  stage_outpost: 'assets/audio/bgm_stage_outpost.mp3',
  stage_frostbase: 'assets/audio/bgm_stage_frostbase.mp3',
  stage_reactor: 'assets/audio/bgm_stage_reactor.mp3',
  stage_scrapyard: 'assets/audio/bgm_stage_scrapyard.mp3',
  ace_scout: 'assets/audio/bgm_ace_scout.mp3',
  ace_phantom: 'assets/audio/bgm_ace_phantom.mp3',
  ace_warden: 'assets/audio/bgm_ace_warden.mp3',
  ace_wolf: 'assets/audio/bgm_ace_wolf.mp3',
  ace_kurogane: 'assets/audio/bgm_ace.mp3',
  ace_kurogane_final: 'assets/audio/bgm_ace_kurogane_final.mp3',
};

const BGM_BASE_GAIN: Record<BgmState, number> = {
  hangar: 0.34,
  onfoot: 0.38,
  stage_rustbelt: 0.39,
  stage_highway: 0.40,
  stage_outpost: 0.39,
  stage_frostbase: 0.38,
  stage_reactor: 0.40,
  stage_scrapyard: 0.42,
  ace_scout: 0.43,
  ace_phantom: 0.43,
  ace_warden: 0.45,
  ace_wolf: 0.44,
  ace_kurogane: 0.44,
  ace_kurogane_final: 0.46,
};

function isStageBgm(st: BgmState): st is StageBgmState {
  return st.startsWith('stage_');
}

function isAceBgm(st: BgmState): st is AceBgmState {
  return st.startsWith('ace_');
}

// Dark industrial D-minor / Phrygian chord voicings (Hz) — used by hangar, onfoot, and Kurogane rival
const PROGRESSION_CHORDS: number[][] = [
  [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
  [116.54, 174.61, 220.0, 261.63, 293.66], // Bbmaj9
  [98.0, 146.83, 174.61, 233.08, 293.66],  // Gm9
  [110.0, 164.81, 196.0, 220.0, 277.18],   // A7sus4 / A7
];

interface AceSynthProfile {
  bpm: number;
  cutoff: number;
  chords: number[][];
  scale: number[];
}

const ACE_SYNTH_PROFILES: Record<AceBgmState, AceSynthProfile> = {
  // ★先遣隊長「ハウンド・スカウト」: 142 BPM A minor / Phrygian agile recon breakbeat chase
  ace_scout: {
    bpm: 142,
    cutoff: 16500,
    chords: [
      [110.0, 130.81, 164.81, 220.0],   // Am
      [116.54, 146.83, 174.61, 233.08], // Bb (Phrygian edge)
      [130.81, 164.81, 196.0, 261.63],  // C
      [98.0, 123.47, 164.81, 196.0],    // G/E drive
    ],
    scale: [440.0, 466.16, 523.25, 587.33, 659.25, 698.46, 783.99, 880.0],
  },
  // ★特務狙撃手「ファントム・アイ」: 128 BPM E minor / Harmonic minor cold aerial sniper tension
  ace_phantom: {
    bpm: 128,
    cutoff: 17000,
    chords: [
      [164.81, 196.0, 246.94, 311.13],  // Em(maj7) eerie sniper tension
      [130.81, 164.81, 196.0, 246.94],  // Cmaj7
      [110.0, 130.81, 164.81, 246.94],  // Am9
      [123.47, 155.56, 185.0, 246.94],  // B7 (harmonic minor resolve)
    ],
    scale: [329.63, 369.99, 392.0, 440.0, 493.88, 523.25, 622.25, 659.25],
  },
  // ★要塞司令官「レッド・ウォードン」: 118 BPM C Phrygian dominant colossal heavy artillery march
  ace_warden: {
    bpm: 118,
    cutoff: 15500,
    chords: [
      [130.81, 164.81, 196.0, 233.08],  // C7 (Phrygian dominant)
      [138.59, 174.61, 207.65, 261.63], // Db
      [116.54, 146.83, 174.61, 207.65], // Bbm7
      [98.0, 123.47, 146.83, 196.0],    // G5 heavy cadence
    ],
    scale: [261.63, 277.18, 329.63, 349.23, 392.0, 415.30, 466.16, 523.25],
  },
  // ★監査局副官「シルバー・ウルフ」: 148 BPM F# minor relentless melee predator rush
  ace_wolf: {
    bpm: 148,
    cutoff: 17800,
    chords: [
      [185.0, 220.0, 277.18, 369.99],   // F#m
      [164.81, 196.0, 246.94, 329.63],  // Em / E5 tension
      [146.83, 185.0, 220.0, 293.66],   // D
      [138.59, 174.61, 207.65, 277.18], // C#7 sharp drive
    ],
    scale: [369.99, 415.30, 440.0, 493.88, 554.37, 587.33, 659.25, 739.99],
  },
  // ★ヴァルター・クロガネ「黒鉄の猟犬」: 134 BPM D minor / Phrygian rival duel
  ace_kurogane: {
    bpm: 134,
    cutoff: 17500,
    chords: PROGRESSION_CHORDS,
    scale: [293.66, 311.13, 349.23, 392.0, 440.0, 466.16, 554.37, 587.33],
  },
  // ★クロガネ最終仕様「黒鉄の猟犬・改」: 150 BPM D minor epic climactic final showdown
  ace_kurogane_final: {
    bpm: 150,
    cutoff: 18500,
    chords: [
      [146.83, 174.61, 220.0, 293.66],  // Dm
      [116.54, 146.83, 174.61, 233.08], // Bb
      [130.81, 164.81, 196.0, 261.63],  // C
      [110.0, 138.59, 164.81, 220.0],   // A7 dramatic finale
    ],
    scale: [587.33, 659.25, 698.46, 783.99, 880.0, 932.33, 1108.73, 1174.66],
  },
};

interface StageSynthProfile {
  exploreBpm: number;
  combatBpm: number;
  exploreCutoff: number;
  combatCutoff: number;
  chords: number[][];
  scale: number[];
}

const STAGE_SYNTH_PROFILES: Record<StageBgmState, StageSynthProfile> = {
  // Ch1: 廃鉱精錬所 (Annihilation) — A minor / Phrygian heavy industrial metallic grit
  stage_rustbelt: {
    exploreBpm: 108,
    combatBpm: 118,
    exploreCutoff: 4200,
    combatCutoff: 11500,
    chords: [
      [110.0, 130.81, 164.81, 196.0],   // Am7
      [116.54, 146.83, 174.61, 220.0],  // Bbmaj7 (Phrygian grit)
      [98.0, 123.47, 146.83, 196.0],    // G5/G
      [82.41, 123.47, 146.83, 164.81],  // E7sus4
    ],
    scale: [220.0, 233.08, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0],
  },
  // Ch2: 崩落都市 (Base Destruction) — E minor urgent urban combat pulse
  stage_highway: {
    exploreBpm: 122,
    combatBpm: 132,
    exploreCutoff: 5200,
    combatCutoff: 14500,
    chords: [
      [164.81, 196.0, 246.94, 293.66],  // Em7
      [130.81, 164.81, 196.0, 246.94],  // Cmaj7
      [146.83, 174.61, 220.0, 261.63],  // Dm7
      [123.47, 164.81, 185.0, 246.94],  // Bsus4
    ],
    scale: [329.63, 369.99, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25],
  },
  // Ch3: 砂塵要塞 (Assault & Ace) — C Phrygian dominant arid desert fortress
  stage_outpost: {
    exploreBpm: 114,
    combatBpm: 124,
    exploreCutoff: 4800,
    combatCutoff: 13200,
    chords: [
      [130.81, 164.81, 196.0, 233.08],  // C7 (Phrygian dominant)
      [138.59, 174.61, 207.65, 261.63], // Dbmaj7
      [116.54, 146.83, 174.61, 207.65], // Bbm7
      [98.0, 130.81, 155.56, 196.0],    // Gsus4/m
    ],
    scale: [261.63, 277.18, 329.63, 349.23, 392.0, 415.30, 466.16, 523.25],
  },
  // Ch4: 凍土の補給基地 (Defense) — F# minor cold crystalline ambient + defensive urgency
  stage_frostbase: {
    exploreBpm: 108,
    combatBpm: 118,
    exploreCutoff: 6400,
    combatCutoff: 14000,
    chords: [
      [185.0, 220.0, 277.18, 329.63],   // F#m7
      [146.83, 185.0, 220.0, 277.18],   // Dmaj7
      [123.47, 146.83, 185.0, 220.0],   // Bm7
      [138.59, 164.81, 207.65, 246.94], // C#m7
    ],
    scale: [369.99, 415.30, 440.0, 493.88, 554.37, 587.33, 659.25, 739.99],
  },
  // Ch5: 地下反応炉跡 (Multi-Objective) — C# minor/Locrian deep ominous reactor pulse
  stage_reactor: {
    exploreBpm: 110,
    combatBpm: 120,
    exploreCutoff: 3600,
    combatCutoff: 11800,
    chords: [
      [138.59, 164.81, 207.65, 246.94], // C#m7
      [110.0, 138.59, 164.81, 207.65],  // Amaj7
      [123.47, 146.83, 185.0, 220.0],   // Bm7
      [103.83, 138.59, 155.56, 196.0],  // G#7b9 tension
    ],
    scale: [277.18, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 554.37],
  },
  // Ch6: 海岸の解体場 (Final All-Out Battle) — D minor dramatic climactic war chronicle
  stage_scrapyard: {
    exploreBpm: 126,
    combatBpm: 136,
    exploreCutoff: 6200,
    combatCutoff: 16500,
    chords: [
      [146.83, 174.61, 220.0, 293.66],  // Dm
      [116.54, 146.83, 174.61, 233.08], // Bb
      [130.81, 164.81, 196.0, 261.63],  // C
      [110.0, 138.59, 164.81, 220.0],   // A (dramatic cadence)
    ],
    scale: [293.66, 329.63, 349.23, 392.0, 440.0, 466.16, 554.37, 587.33],
  },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private bgmBus: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private synthBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private sfxCleanBus: GainNode | null = null;
  private sfxDrive: WaveShaperNode | null = null;
  private sfxReverbSend: GainNode | null = null;
  private alertBus: GainNode | null = null;
  private cockpitAmbBus: GainNode | null = null;

  // Custom per-character Arena BGM (seamless-looping OGG tracks)
  private customBgmBuffers = new Map<string, AudioBuffer>();
  private customBgmSource: AudioBufferSourceNode | null = null;
  private customBgmGain: GainNode | null = null;
  private customBgmUrl: string | null = null;
  private customBgmLabel: string | null = null;
  private customBgmSeq = 0;

  // Enhanced impact ambience & alert mode ('standard' preserves original audio 100%, 'enhanced' layers new audio)
  private audioMode: AudioMode = 'enhanced';
  private audioModeListeners = new Set<(mode: AudioMode) => void>();
  private voiceDuckingActive = false;
  private impactDuckTimer = 0;
  private impactDuckDepth = 0;
  private concussionTimer = 0;
  private concussionDuration = 1.0;
  private concussionStrength = 0;
  private lastPlayerHitMs = 0;
  private rapidHitCount = 0;
  private cooldowns = new Map<string, number>();

  // Continuous combat telemetry alert timers (used in enhanced mode)
  private coreCautionTimer = 0;
  private sensorGlitchTimer = 0;
  private legWarningTimer = 0;
  private heatCautionTimer = 0;
  private missileWarnTimer = 0;
  private pilotHeartbeatTimer = 0;
  private pilotBreathTimer = 0;

  private noiseBuf: AudioBuffer | null = null;
  private pinkNoiseBuf: AudioBuffer | null = null;
  private crackleBuf: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;

  // Continuous thruster propulsion loop (dash & flight)
  private thrusterActive = false;
  private thrusterNoise: AudioBufferSourceNode | null = null;
  private thrusterOsc: OscillatorNode | null = null;
  private thrusterFilter: BiquadFilterNode | null = null;
  private thrusterGain: GainNode | null = null;

  // Multi-track adaptive BGM decoded buffer cache & active playback nodes
  private decodedBuffers: Partial<Record<BgmState, AudioBuffer>> = {};
  private loadingTracks = new Set<BgmState>();
  private trackGains: Partial<Record<BgmState, GainNode>> = {};
  private trackSources: Partial<Record<BgmState, AudioBufferSourceNode>> = {};
  private stopTimers: Partial<Record<BgmState, number>> = {};

  // Gritty radio-filtered voice clips (enemy walker death, ejection, pilot death, panic, & taunt) by pilot gender
  private radioVoiceBufs: Record<PilotGender, Record<EnemyRadioVoiceKind, Array<AudioBuffer | null>>> = {
    male: { death: [], eject: [], pilot_death: [], panic: [], taunt: [] },
    female: { death: [], eject: [], pilot_death: [], panic: [], taunt: [] },
  };
  private radioVoiceBags: Record<PilotGender, Record<EnemyRadioVoiceKind, number[]>> = {
    male: { death: [], eject: [], pilot_death: [], panic: [], taunt: [] },
    female: { death: [], eject: [], pilot_death: [], panic: [], taunt: [] },
  };
  private lastRadioVoiceIdx: Record<PilotGender, Record<EnemyRadioVoiceKind, number>> = {
    male: { death: -1, eject: -1, pilot_death: -1, panic: -1, taunt: -1 },
    female: { death: -1, eject: -1, pilot_death: -1, panic: -1, taunt: -1 },
  };
  private voicesLoading = false;
  private lastVoiceMs = 0;
  private lastEnemyThrusterMs = 0;
  private lastEnemyLandMs = 0;
  private lastMetalImpactMs = 0;
  private lastExplosionMs = 0;

  // Adaptive music state
  private currentState: BgmState = 'hangar';
  private activeMapId: MapId = 'rustbelt';
  private alertLevel = 10;
  private pursuitActive = false;
  private inCombat = false;
  private damaged = false;
  private stepIndex = 0;
  private lastStepMs = 0;
  private schedulerId: number | null = null;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch((err) => {
          debugLog('WARN', `AudioContext再開失敗: ${err instanceof Error ? err.message : String(err)}`);
        });
      }
      return;
    }
    this.unlocked = true;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      debugLog('WARN', 'Web Audio API非対応環境のため音響機能を無効化しました');
      return;
    }

    this.ctx = new AudioCtx();
    debugLog('AUDIO', `AudioContext初期化完了 (state:${this.ctx.state}, ${this.ctx.sampleRate}Hz)`);
    this.ctx.addEventListener('statechange', () => {
      if (!this.ctx) return;
      debugLog('AUDIO', `AudioContext状態変化: ${this.ctx.state}`);
    });
    this.setupAudioGraph();
    this.buildNoiseBuffers();
    this.startCrtHum();
    this.preloadCoreTracks();
    this.loadVoiceClips();
    this.startAdaptiveScheduler();
  }

  public getCurrentTrack(): BgmState {
    return this.currentState;
  }

  public isMuted(): boolean {
    return this.muted || this.audioMode === 'off';
  }

  private applyOutputGate(): void {
    if (!this.ctx) return;
    const silenced = this.isMuted();
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(silenced ? 0 : 0.92, this.ctx.currentTime, 0.06);
    }
    if (this.humGain) {
      this.humGain.gain.setTargetAtTime(silenced ? 0 : 0.012, this.ctx.currentTime, 0.05);
    }
    if (silenced) {
      this.setThrusterActive(false);
    }
  }

  public getAudioMode(): AudioMode {
    return this.audioMode;
  }

  public setAudioMode(mode: AudioMode): void {
    if (this.audioMode === mode) return;
    this.audioMode = mode;
    if (mode === 'standard') {
      this.resetCombatAudioState();
    }
    this.applyOutputGate();
    const label = mode === 'enhanced' ? '強化（臨場感）' : mode === 'off' ? 'OFF（無音）' : '標準';
    debugLog('AUDIO', `音響モード切替: ${label}`);
    this.audioModeListeners.forEach((cb) => cb(mode));
  }

  public toggleAudioMode(): AudioMode {
    const next: AudioMode =
      this.audioMode === 'standard' ? 'enhanced' : this.audioMode === 'enhanced' ? 'off' : 'standard';
    this.setAudioMode(next);
    return next;
  }

  public onAudioModeChange(cb: (mode: AudioMode) => void): () => void {
    this.audioModeListeners.add(cb);
    return () => {
      this.audioModeListeners.delete(cb);
    };
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public getVoiceDestination(): AudioNode | null {
    if (!this.ctx) return null;
    return this.masterComp ?? this.masterGain ?? this.ctx.destination;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyOutputGate();
    debugLog('AUDIO', `音声ミュート切替: ${this.muted ? 'ミュートON' : 'ミュートOFF'}`);
    return this.muted;
  }

  public preloadStageTrack(mapId: MapId): void {
    this.activeMapId = mapId;
    if (!this.ctx) return;
    const stageKey = STAGE_BGM_BY_MAP[mapId] ?? 'stage_rustbelt';
    const aceKey = DEFAULT_ACE_BGM_BY_MAP[mapId] ?? 'ace_kurogane';
    void this.ensureTrackLoaded(stageKey);
    void this.ensureTrackLoaded(aceKey);
  }

  private resolveAceBgm(variantId?: EnemyVariantId | null): AceBgmState {
    if (variantId && ACE_BGM_BY_VARIANT[variantId]) {
      return ACE_BGM_BY_VARIANT[variantId]!;
    }
    return DEFAULT_ACE_BGM_BY_MAP[this.activeMapId] ?? 'ace_kurogane';
  }

  public setMusicContext(mc: MusicContext): void {
    if (mc.mapId) {
      this.activeMapId = mc.mapId;
    }

    let target: BgmState = 'hangar';
    if (mc.screen === 'playing') {
      if (mc.aceEngaged) {
        target = this.resolveAceBgm(mc.aceVariantId);
      } else if (mc.onFoot) {
        target = 'onfoot';
      } else {
        target = STAGE_BGM_BY_MAP[this.activeMapId] ?? 'stage_rustbelt';
      }
    } else {
      target = 'hangar';
    }

    const prevCombatHigh = this.isCombatHigh();
    this.alertLevel = mc.alertLevel;
    this.pursuitActive = mc.pursuitActive;
    this.inCombat = mc.inCombat;
    this.damaged = mc.damaged;
    const nextCombatHigh = this.isCombatHigh();

    if (this.ctx) {
      void this.ensureTrackLoaded(target);
      if (mc.screen === 'playing') {
        // Keep current stage & its Ace track warm so transitions are immediate
        void this.ensureTrackLoaded(STAGE_BGM_BY_MAP[this.activeMapId] ?? 'stage_rustbelt');
        void this.ensureTrackLoaded(this.resolveAceBgm(mc.aceVariantId));
      }
    }

    if (target !== this.currentState) {
      const prevState = this.currentState;
      const enteringAce = isAceBgm(target) && target !== this.currentState;
      const enteringStage = isStageBgm(target) && !isStageBgm(this.currentState);
      this.currentState = target;
      debugLog('AUDIO', `BGM切替: ${prevState} → ${target} (音源:${this.decodedBuffers[target] ? 'MP3' : 'シンセ待機'})`);
      if (enteringAce || enteringStage) {
        // Align musical phrasing cleanly on bar 0 when entering a stage or Ace encounter
        this.stepIndex = 0;
      }
      this.applyCrossfade();
    } else if (prevCombatHigh !== nextCombatHigh && isStageBgm(this.currentState)) {
      this.applyCrossfade();
    }
    this.updateDynamicFilter();
  }

  private isCombatHigh(): boolean {
    return this.pursuitActive || this.inCombat || this.alertLevel >= 48;
  }

  private setupAudioGraph(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    // Dynamics compressor on master to prevent any clipping across dense combat + BGM
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 18;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.006;
    comp.release.value = 0.18;

    const master = ctx.createGain();
    master.gain.value = this.isMuted() ? 0 : 0.92;
    comp.connect(master);
    master.connect(ctx.destination);

    // BGM bus with dynamic lowpass filter
    const bgmFilter = ctx.createBiquadFilter();
    bgmFilter.type = 'lowpass';
    bgmFilter.frequency.value = 2600;
    bgmFilter.Q.value = 0.85;

    const bgmBus = ctx.createGain();
    bgmBus.gain.value = 0.85;
    bgmBus.connect(bgmFilter);
    bgmFilter.connect(comp);

    // Procedural adaptive synth bus
    const synthBus = ctx.createGain();
    synthBus.gain.value = 0.65;
    synthBus.connect(bgmFilter);

    // Stereo industrial cavern ConvolverNode reverb
    const convolver = ctx.createConvolver();
    convolver.buffer = this.buildIndustrialReverbIR(ctx, 2.2, 2.8);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.34;
    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'bandpass';
    reverbFilter.frequency.value = 1200;
    reverbFilter.Q.value = 0.45;
    reverbSend.connect(convolver);
    convolver.connect(reverbFilter);
    reverbFilter.connect(comp);

    // Stereo Ping-Pong Feedback Delay network
    const delaySend = ctx.createGain();
    delaySend.gain.value = 0.28;
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.31;
    delayR.delayTime.value = 0.465;
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.34;
    fbR.gain.value = 0.34;
    const dFilt = ctx.createBiquadFilter();
    dFilt.type = 'lowpass';
    dFilt.frequency.value = 2200;
    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.72;
    panR.pan.value = 0.72;

    delaySend.connect(delayL);
    delayL.connect(dFilt);
    dFilt.connect(panL);
    panL.connect(comp);
    dFilt.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(panR);
    panR.connect(comp);
    delayR.connect(fbR);
    fbR.connect(delayL);

    // SFX mastering chain: soft-clipper saturation -> low-end weight shelf -> bus compressor -> master
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 1.0;

    const sfxDrive = ctx.createWaveShaper();
    sfxDrive.curve = this.buildSaturationCurve(2.35);
    sfxDrive.oversample = '2x';

    const sfxLowShelf = ctx.createBiquadFilter();
    sfxLowShelf.type = 'lowshelf';
    sfxLowShelf.frequency.value = 105;
    sfxLowShelf.gain.value = 3.8;

    const sfxComp = ctx.createDynamicsCompressor();
    sfxComp.threshold.value = -13;
    sfxComp.knee.value = 10;
    sfxComp.ratio.value = 5.0;
    sfxComp.attack.value = 0.0025;
    sfxComp.release.value = 0.11;

    sfxBus.connect(sfxDrive);
    sfxDrive.connect(sfxLowShelf);
    sfxLowShelf.connect(sfxComp);
    sfxComp.connect(comp);

    // Clean pre-saturation SFX bus (matches original pre-overdrive routing for smooth thrusters)
    const sfxCleanBus = ctx.createGain();
    sfxCleanBus.gain.value = 0.92;
    sfxCleanBus.connect(comp);

    // Tight industrial concrete/steel room reverb send for weapons, melee, and explosions
    const sfxConvolver = ctx.createConvolver();
    sfxConvolver.buffer = this.buildIndustrialReverbIR(ctx, 0.68, 3.6);
    const sfxReverbSend = ctx.createGain();
    sfxReverbSend.gain.value = 0.36;
    const sfxRevFilter = ctx.createBiquadFilter();
    sfxRevFilter.type = 'lowpass';
    sfxRevFilter.frequency.value = 3400;
    sfxReverbSend.connect(sfxConvolver);
    sfxConvolver.connect(sfxRevFilter);
    sfxRevFilter.connect(sfxComp);

    // Dedicated alert bus (ducked smoothly during radio voiceovers so alerts never clash with speech)
    const alertBus = ctx.createGain();
    alertBus.gain.value = 0.85;
    alertBus.connect(comp);

    // Dedicated cockpit/pilot ambience bus (groans, electrical sparks, heartbeat, breath)
    const cockpitAmbBus = ctx.createGain();
    cockpitAmbBus.gain.value = 0.92;
    cockpitAmbBus.connect(comp);

    this.masterComp = comp;
    this.masterGain = master;
    this.bgmBus = bgmBus;
    this.bgmFilter = bgmFilter;
    this.synthBus = synthBus;
    this.reverbSend = reverbSend;
    this.delaySend = delaySend;
    this.sfxBus = sfxBus;
    this.sfxCleanBus = sfxCleanBus;
    this.sfxDrive = sfxDrive;
    this.sfxReverbSend = sfxReverbSend;
    this.alertBus = alertBus;
    this.cockpitAmbBus = cockpitAmbBus;
  }

  private buildSaturationCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const norm = Math.tanh(drive);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      // Subtle asymmetrical warm saturation: clean at low amplitudes, thick punch on loud transients
      const shaped = Math.tanh(x * drive + 0.06 * x * x) / norm;
      curve[i] = Math.max(-1, Math.min(1, shaped));
    }
    return curve;
  }

  private buildIndustrialReverbIR(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const buf = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        // Subtle metallic early reflections
        const metallic = i < rate * 0.08 ? Math.sin(i * (ch === 0 ? 0.14 : 0.17)) * 0.35 : 0;
        data[i] = ((Math.random() * 2 - 1) * 0.7 + metallic) * env;
      }
    }
    return buf;
  }

  private preloadCoreTracks(): void {
    const core: BgmState[] = [
      'hangar',
      'onfoot',
      this.currentState,
      STAGE_BGM_BY_MAP[this.activeMapId] ?? 'stage_rustbelt',
      DEFAULT_ACE_BGM_BY_MAP[this.activeMapId] ?? 'ace_scout',
    ];
    const seen = new Set<BgmState>();
    for (const st of core) {
      if (seen.has(st)) continue;
      seen.add(st);
      void this.ensureTrackLoaded(st);
    }
    // Warm-preload remaining stage BGM tracks in the background so chapter switches play MP3 immediately
    const allStageTracks: StageBgmState[] = [
      'stage_rustbelt',
      'stage_highway',
      'stage_outpost',
      'stage_frostbase',
      'stage_reactor',
      'stage_scrapyard',
    ];
    let delayMs = 600;
    for (const st of allStageTracks) {
      if (seen.has(st)) continue;
      seen.add(st);
      window.setTimeout(() => {
        if (!this.ctx) return;
        void this.ensureTrackLoaded(st);
      }, delayMs);
      delayMs += 350;
    }
  }

  private async ensureTrackLoaded(st: BgmState): Promise<void> {
    if (!this.ctx || !this.bgmBus) return;
    if (this.decodedBuffers[st] || this.loadingTracks.has(st)) {
      if (this.decodedBuffers[st] && st === this.currentState && !this.trackSources[st]) {
        this.applyCrossfade();
      }
      return;
    }
    this.loadingTracks.add(st);
    try {
      const resp = await fetch(BGM_TRACK_URLS[st]);
      if (!resp.ok || !this.ctx) {
        if (!resp.ok) {
          debugLog('WARN', `BGM読込失敗 (${resp.status}): ${st} → シンセ音源で再生継続`);
        }
        return;
      }
      const arr = await resp.arrayBuffer();
      if (!this.ctx) return;
      const audioBuf = await this.ctx.decodeAudioData(arr);
      this.decodedBuffers[st] = audioBuf;
      if (st === this.currentState) {
        debugLog('AUDIO', `BGM読込完了: ${st} (音源:MP3へ切替)`);
        this.applyCrossfade();
      }
    } catch (err) {
      debugLog(
        'WARN',
        `BGMデコード失敗 (${st}): ${err instanceof Error ? err.message : String(err)} → シンセ音源フォールバック`
      );
    } finally {
      this.loadingTracks.delete(st);
    }
  }

  private ensureTrackPlaying(st: BgmState): GainNode | null {
    if (!this.ctx || !this.bgmBus) return null;
    const pendingStop = this.stopTimers[st];
    if (pendingStop !== undefined) {
      window.clearTimeout(pendingStop);
      delete this.stopTimers[st];
    }
    const existingGain = this.trackGains[st];
    if (existingGain && this.trackSources[st]) {
      return existingGain;
    }
    const buf = this.decodedBuffers[st];
    if (!buf) return null;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;
    gain.connect(this.bgmBus);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(gain);
    src.start(0);

    this.trackGains[st] = gain;
    this.trackSources[st] = src;
    return gain;
  }

  private stopTrackImmediately(st: BgmState): void {
    const pendingStop = this.stopTimers[st];
    if (pendingStop !== undefined) {
      window.clearTimeout(pendingStop);
      delete this.stopTimers[st];
    }
    const src = this.trackSources[st];
    if (src) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
      delete this.trackSources[st];
    }
    const gain = this.trackGains[st];
    if (gain) {
      try {
        gain.disconnect();
      } catch {
        // Already disconnected
      }
      delete this.trackGains[st];
    }
  }

  private getTargetGainFor(st: BgmState): number {
    const base = BGM_BASE_GAIN[st];
    if (isStageBgm(st)) {
      return this.isCombatHigh() ? base * 1.08 : base * 0.92;
    }
    return base;
  }

  public playCustomBgmUrl(url: string, label: string): void {
    this.unlock();
    if (this.customBgmUrl === url && this.customBgmSource) return;
    this.customBgmUrl = url;
    this.customBgmLabel = label;
    const seq = ++this.customBgmSeq;
    debugLog('AUDIO', `カスタムBGM再生要求: ${label} (${url})`);

    if (!this.ctx || !this.bgmBus) return;
    const now = this.ctx.currentTime;

    // Fade out all standard BGM tracks
    for (const st of ALL_BGM_STATES) {
      const g = this.trackGains[st];
      if (g) {
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.28);
      }
    }

    // Stop previous custom BGM if any
    this.disposeCustomBgmNodes();

    const startBuffer = (buf: AudioBuffer) => {
      if (!this.ctx || !this.bgmBus || seq !== this.customBgmSeq || this.customBgmUrl !== url) return;
      const t = this.ctx.currentTime;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.setTargetAtTime(0.46, t, 0.25);
      gain.connect(this.bgmBus);

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(gain);
      src.start(0);

      this.customBgmGain = gain;
      this.customBgmSource = src;
      this.updateDynamicFilter();
    };

    const cached = this.customBgmBuffers.get(url);
    if (cached) {
      startBuffer(cached);
      return;
    }

    void (async () => {
      try {
        const resp = await fetch(url);
        if (!resp.ok || !this.ctx || seq !== this.customBgmSeq) return;
        const arr = await resp.arrayBuffer();
        if (!this.ctx || seq !== this.customBgmSeq) return;
        const decoded = await this.ctx.decodeAudioData(arr);
        this.customBgmBuffers.set(url, decoded);
        startBuffer(decoded);
      } catch (err) {
        debugLog('WARN', `カスタムBGM読込失敗 (${url}): ${err instanceof Error ? err.message : String(err)}`);
      }
    })();
  }

  public stopCustomBgm(): void {
    if (!this.customBgmUrl && !this.customBgmSource) return;
    this.customBgmUrl = null;
    this.customBgmLabel = null;
    this.customBgmSeq += 1;
    this.disposeCustomBgmNodes();
    this.applyCrossfade();
    this.updateDynamicFilter();
  }

  public getActiveCustomBgmLabel(): string | null {
    return this.customBgmLabel;
  }

  private disposeCustomBgmNodes(): void {
    if (this.customBgmSource) {
      try {
        this.customBgmSource.stop();
        this.customBgmSource.disconnect();
      } catch {
        // Already stopped
      }
      this.customBgmSource = null;
    }
    if (this.customBgmGain) {
      try {
        this.customBgmGain.disconnect();
      } catch {
        // Already disconnected
      }
      this.customBgmGain = null;
    }
  }

  private applyCrossfade(): void {
    if (!this.ctx) return;
    if (this.customBgmUrl) return;
    const now = this.ctx.currentTime;

    // Ensure current target track is running if its buffer is decoded
    const activeGain = this.ensureTrackPlaying(this.currentState);
    if (activeGain) {
      const targetGain = this.getTargetGainFor(this.currentState);
      const tau = isAceBgm(this.currentState) ? 0.35 : 0.62;
      activeGain.gain.cancelScheduledValues(now);
      activeGain.gain.setTargetAtTime(targetGain, now, tau);
    }

    // Fade out all other running tracks and cleanly stop/disconnect them once silent
    for (const st of ALL_BGM_STATES) {
      if (st === this.currentState) continue;
      const g = this.trackGains[st];
      if (!g) continue;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0.0001, now, 0.48);

      if (this.stopTimers[st] === undefined) {
        this.stopTimers[st] = window.setTimeout(() => {
          delete this.stopTimers[st];
          if (this.currentState !== st) {
            this.stopTrackImmediately(st);
          }
        }, 2300);
      }
    }
  }

  private updateDynamicFilter(): void {
    if (!this.ctx || !this.bgmFilter) return;
    const now = this.ctx.currentTime;
    let cutoff = this.customBgmUrl ? 18000 : 2800;
    if (this.customBgmUrl) {
      // Keep custom character theme songs crystal-clear
    } else if (this.currentState === 'hangar') {
      cutoff = 2400;
    } else if (isAceBgm(this.currentState)) {
      cutoff = ACE_SYNTH_PROFILES[this.currentState].cutoff;
    } else if (this.currentState === 'onfoot') {
      cutoff = 5200 + this.alertLevel * 40;
    } else if (isStageBgm(this.currentState)) {
      const prof = STAGE_SYNTH_PROFILES[this.currentState];
      if (this.pursuitActive) {
        cutoff = Math.max(prof.combatCutoff, 16000);
      } else if (this.isCombatHigh()) {
        cutoff = prof.combatCutoff + this.alertLevel * 35;
      } else {
        cutoff = prof.exploreCutoff + this.alertLevel * 45;
      }
    }
    if (this.damaged) {
      cutoff = Math.min(cutoff, 1450);
    }
    if (this.audioMode === 'enhanced' && this.concussionTimer > 0 && this.concussionStrength > 0.01) {
      const frac = Math.min(1, this.concussionTimer / Math.max(0.15, this.concussionDuration));
      const dip = this.concussionStrength * frac;
      const concCutoff = 360 + (1 - dip) * 900;
      cutoff = Math.min(cutoff, concCutoff);
    }
    this.bgmFilter.frequency.setTargetAtTime(cutoff, now, this.concussionTimer > 0 ? 0.06 : 0.25);
  }

  private startAdaptiveScheduler(): void {
    if (this.schedulerId !== null) return;
    this.lastStepMs = performance.now();
    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || this.isMuted() || this.ctx.state !== 'running' || this.customBgmUrl) return;
      let bpm = 76;
      if (isAceBgm(this.currentState)) {
        bpm = ACE_SYNTH_PROFILES[this.currentState].bpm;
      } else if (this.currentState === 'onfoot') {
        bpm = 124;
      } else if (isStageBgm(this.currentState)) {
        const prof = STAGE_SYNTH_PROFILES[this.currentState];
        bpm = this.isCombatHigh() ? prof.combatBpm + (this.pursuitActive ? 6 : 0) : prof.exploreBpm;
      }
      const sixteenthMs = (60000 / bpm) / 4;
      const nowMs = performance.now();
      if (nowMs - this.lastStepMs >= sixteenthMs) {
        this.lastStepMs = nowMs;
        this.triggerAdaptiveStep(this.stepIndex);
        this.stepIndex = (this.stepIndex + 1) % 64;
      }
    }, 35);
  }

  private triggerAdaptiveStep(step: number): void {
    if (!this.ctx || !this.synthBus || !this.reverbSend || !this.delaySend) return;
    const now = this.ctx.currentTime;
    const bar = Math.floor(step / 16) % PROGRESSION_CHORDS.length;
    const beatInBar = step % 16;
    const chord = PROGRESSION_CHORDS[bar];

    // 1. Hangar: brooding chord swells on bar downbeat + subtle metallic radio clicks
    if (this.currentState === 'hangar') {
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 3.6, 0.045, 780);
      }
      if (beatInBar === 0 || beatInBar === 10) {
        this.playSubPulse(chord[0] * 0.5, now, 0.65, 0.09);
      }
      if ((beatInBar === 6 || beatInBar === 14) && Math.random() < 0.45) {
        this.playMetallicClick(now, 0.025, 2200 + Math.random() * 1600, (Math.random() - 0.5) * 0.8);
      }
      return;
    }

    // 2. Ace-Specific Boss Encounter Synth Layers (6 distinct Ace musical identities)
    if (isAceBgm(this.currentState)) {
      this.triggerAceAdaptiveStep(this.currentState, step, bar, beatInBar, now);
      return;
    }

    // 3. On-Foot / Ejected Pilot: fast lub-dub heartbeat sub-pulse + anxious staccato sonar pings
    if (this.currentState === 'onfoot') {
      if (beatInBar === 0 || beatInBar === 8) {
        this.playSubPulse(52, now, 0.14, 0.18);
      } else if (beatInBar === 2 || beatInBar === 10) {
        this.playSubPulse(44, now, 0.18, 0.13);
      }
      if (beatInBar === 0 && bar % 2 === 0) {
        this.playPadChord([587.33, 622.25, 880.0], now, 3.2, 0.024, 2400);
      }
      if (beatInBar === 5 || beatInBar === 13) {
        const tenseNote = beatInBar === 5 ? 622.25 : 587.33;
        this.playArpPluck(tenseNote, now, 0.18, 0.042, beatInBar === 5 ? -0.65 : 0.65);
      }
      return;
    }

    // 4. Stage-Specific Adaptive Synth Layers (6 distinct chapter identities)
    if (isStageBgm(this.currentState)) {
      this.triggerStageAdaptiveStep(this.currentState, step, bar, beatInBar, now);
    }
  }

  private triggerAceAdaptiveStep(
    ace: AceBgmState,
    step: number,
    bar: number,
    beatInBar: number,
    now: number
  ): void {
    const prof = ACE_SYNTH_PROFILES[ace];
    const chord = prof.chords[bar % prof.chords.length];
    const scale = prof.scale;

    if (ace === 'ace_scout') {
      // ★先遣隊長「ハウンド・スカウト」: Agile high-speed breakbeat chase (142 BPM, Am/Phrygian)
      if (beatInBar === 0 || beatInBar === 6 || beatInBar === 10) {
        this.playDiscoKick(now, 0.115);
      }
      if (beatInBar === 4 || beatInBar === 12 || (bar % 2 === 1 && beatInBar === 15)) {
        this.playDiscoSnare(now, 0.072);
      }
      if (beatInBar % 2 === 0) {
        this.playDiscoHiHat(now, beatInBar === 6 || beatInBar === 14, beatInBar % 4 === 2 ? 0.046 : 0.032);
      }
      // Kinetic bouncing bassline
      if (beatInBar % 2 === 0) {
        const root = chord[0] * 0.5;
        const bounce = beatInBar === 6 || beatInBar === 14 ? root * 1.189 : root;
        this.playSubPulse(bounce, now, 0.12, 0.105, true);
      }
      // Rapid tactical recon arpeggio bursts
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6 || beatInBar === 9 || beatInBar === 12) {
        const idx = (bar * 2 + Math.floor(beatInBar / 3)) % scale.length;
        this.playArpPluck(scale[idx], now, 0.14, 0.048, beatInBar % 2 === 0 ? -0.45 : 0.45);
      }
      // Crisp brass accent stabs on bar shifts
      if (beatInBar === 0 && (bar === 1 || bar === 3)) {
        this.playStaccatoOstinato(chord[2], now, 0.16, 0.075);
      }
      return;
    }

    if (ace === 'ace_phantom') {
      // ★特務狙撃手「ファントム・アイ」: Cold calculating aerial sniper duel (128 BPM, E Harmonic Minor)
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 2.8, 0.034, 2400);
        this.playSubPulse(chord[0] * 0.5, now, 0.36, 0.125, false);
      }
      if (beatInBar === 10) {
        this.playSubPulse(chord[0] * 0.5, now, 0.22, 0.095, false);
      }
      // Crisp metallic sniper-scope ticking hi-hats
      if (beatInBar % 2 === 0) {
        this.playDiscoHiHat(now, beatInBar === 14, beatInBar % 4 === 0 ? 0.036 : 0.024);
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playMetallicClick(now, 0.048, 2800 + bar * 240, beatInBar === 4 ? -0.55 : 0.55);
      }
      // Haunting high-register sniper harmonic plucks
      if (beatInBar === 2 || beatInBar === 7 || beatInBar === 11) {
        const note = scale[(bar * 2 + beatInBar) % scale.length] * 1.5;
        this.playArpPluck(note, now, 0.26, 0.044, beatInBar === 7 ? -0.72 : 0.72);
      }
      // Sudden lethal lock-on brass stab
      if ((bar === 0 && beatInBar === 12) || (bar === 2 && beatInBar === 8) || (bar === 3 && beatInBar === 14)) {
        this.playFlutterTrumpet(scale[6], now, 0.22, 0.064, bar % 2 === 0 ? -0.25 : 0.25);
      }
      return;
    }

    if (ace === 'ace_warden') {
      // ★要塞司令官「レッド・ウォードン」: Colossal heavy artillery march (118 BPM, C Phrygian Dominant)
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 2.9, 0.048, 1750);
      }
      // Thundering war-drum stomps & heavy anvil strikes
      if (beatInBar === 0 || beatInBar === 6 || beatInBar === 8 || beatInBar === 12) {
        this.playDiscoKick(now, beatInBar === 0 || beatInBar === 8 ? 0.145 : 0.105);
        this.playSubPulse(chord[0] * 0.5, now, 0.26, 0.13, true);
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playMetallicClick(now, 0.072, 760 + (beatInBar === 12 ? 220 : 0), beatInBar === 4 ? -0.4 : 0.4);
      }
      // Massive low-brass juggernaut ostinato
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6 || beatInBar === 10 || beatInBar === 14) {
        const root = chord[0] * 0.5;
        const freq = beatInBar === 6 ? root * 1.0595 : root;
        this.playStaccatoOstinato(freq, now, 0.16, 0.095);
      }
      // Dramatic desert Phrygian commander horn fanfare
      if (beatInBar === 0 && (bar === 0 || bar === 2)) {
        this.playFlutterTrumpet(scale[bar === 0 ? 4 : 5], now, 0.52, 0.074, 0);
      } else if (beatInBar === 10 && (bar === 1 || bar === 3)) {
        this.playFlutterTrumpet(scale[bar === 1 ? 1 : 2], now, 0.36, 0.068, 0.18);
      }
      return;
    }

    if (ace === 'ace_wolf') {
      // ★監査局副官「シルバー・ウルフ」: Ferocious high-speed melee predator (148 BPM, F# minor)
      // Relentless double-kick predator drums
      if (beatInBar === 0 || beatInBar === 2 || beatInBar === 8 || beatInBar === 10 || beatInBar === 14) {
        this.playDiscoKick(now, beatInBar % 8 === 0 ? 0.13 : 0.095);
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playDiscoSnare(now, 0.082);
      }
      if (beatInBar % 2 === 0) {
        this.playDiscoHiHat(now, beatInBar === 4 || beatInBar === 12, 0.044);
      }
      // Razor-sharp distorted 8th-note riff ostinato
      if (beatInBar % 2 === 0) {
        const root = chord[0] * 0.5;
        const riff = beatInBar === 4 || beatInBar === 12 ? root * 1.189 : beatInBar === 14 ? root * 1.335 : root;
        this.playStaccatoOstinato(riff, now, 0.095, 0.09);
      }
      // Icy crystalline chimes slicing through blizzard fury
      if (beatInBar === 0 || beatInBar === 6 || beatInBar === 10) {
        const chimeHz = scale[(bar * 3 + Math.floor(beatInBar / 2)) % scale.length] * 2;
        this.playArpPluck(chimeHz, now, 0.2, 0.042, beatInBar === 6 ? -0.68 : 0.68);
      }
      return;
    }

    if (ace === 'ace_kurogane_final') {
      // ★クロガネ最終仕様「黒鉄の猟犬・改」: Epic climactic final boss showdown (150 BPM, D minor)
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 2.2, 0.052, 3200);
      }
      // Relentless war-chronicle percussion
      if (beatInBar % 4 === 0 || beatInBar === 14) {
        this.playDiscoKick(now, beatInBar % 4 === 0 ? 0.135 : 0.095);
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playDiscoSnare(now, 0.082);
      }
      if (beatInBar % 2 === 0) {
        this.playDiscoHiHat(now, beatInBar % 4 === 2, beatInBar % 4 === 2 ? 0.058 : 0.038);
      }
      // Driving double-time low ostinato
      if (beatInBar % 2 === 0) {
        const root = chord[0] * 0.5;
        this.playStaccatoOstinato(root, now, 0.1, 0.092);
      }
      // Soaring tragic-heroic finale melody & brass fanfare
      const melodyPattern = [0, 2, 4, 3, 5, 4, 2, 7];
      if (beatInBar === 0 || beatInBar === 6 || beatInBar === 12) {
        const mIdx = (bar * 2 + (beatInBar === 6 ? 1 : beatInBar === 12 ? 2 : 0)) % melodyPattern.length;
        const noteHz = scale[melodyPattern[mIdx] % scale.length];
        this.playArpPluck(noteHz, now, 0.24, 0.056, beatInBar === 6 ? -0.42 : 0.42);
      }
      if ((bar === 0 && beatInBar === 0) || (bar === 2 && beatInBar === 0) || (bar === 3 && beatInBar === 8)) {
        const brassHz = bar === 0 ? 587.33 : bar === 2 ? 698.46 : 880.0; // D5 -> F5 -> A5 heroic climax
        this.playFlutterTrumpet(brassHz, now, 0.44, 0.078, bar === 2 ? 0.2 : -0.2);
      }
      return;
    }

    // Default / ★ヴァルター・クロガネ「黒鉄の猟犬」 (ace_kurogane):
    // Raw flutter-tongue brass, driving brass/string ostinato, and mid-phrase disco percussion
    const discoSection = step >= 32; // Mid-phrase disco percussion drop-in (bars 2 & 3)

    // Driving staccato low-brass & string ostinato chops on every 8th note
    if (beatInBar % 2 === 0) {
      const root = chord[0] * 0.5;
      const chopFreq = beatInBar === 6 || beatInBar === 14 ? root * 1.0595 : root; // menacing minor 2nd tension
      this.playStaccatoOstinato(chopFreq, now, 0.11, discoSection ? 0.085 : 0.095);
    }

    // Raw, aggressive flutter-tongue trumpet phrases on dramatic syncopated hits
    if (beatInBar === 0 && (bar === 0 || bar === 2)) {
      const leadHz = bar === 0 ? 587.33 : 622.25; // D5 -> Eb5 stark Phrygian bite
      this.playFlutterTrumpet(leadHz, now, 0.42, 0.075, -0.18);
    } else if (beatInBar === 6 && (bar === 0 || bar === 2)) {
      this.playFlutterTrumpet(bar === 0 ? 698.46 : 739.99, now, 0.24, 0.068, 0.22); // F5 / F#5 tritone stab
    } else if (beatInBar === 10 && (bar === 1 || bar === 3)) {
      this.playFlutterTrumpet(bar === 1 ? 880.0 : 830.61, now, 0.32, 0.072, 0.0); // A5 / Ab5 shrieking brass
    } else if (beatInBar === 14 && bar === 3) {
      this.playFlutterTrumpet(554.37, now, 0.22, 0.065, -0.1); // C#5 turnaround stab
    }

    // Mid-phrase disco percussion entry: 4-on-the-floor kick, tight snare, eerie steady hi-hat
    if (discoSection) {
      if (beatInBar % 4 === 0) {
        this.playDiscoKick(now, 0.125);
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playDiscoSnare(now, 0.075);
      }
      // Relentless, mechanically steady 16th/8th hi-hat pulse (closed ticks + menacing offbeat open sizzle)
      const isOffbeatOpen = beatInBar % 4 === 2;
      if (beatInBar % 2 === 0) {
        this.playDiscoHiHat(now, isOffbeatOpen, isOffbeatOpen ? 0.065 : 0.042);
      } else if (beatInBar % 4 === 3) {
        this.playDiscoHiHat(now, false, 0.028);
      }
    }
  }

  private triggerStageAdaptiveStep(
    stage: StageBgmState,
    step: number,
    bar: number,
    beatInBar: number,
    now: number
  ): void {
    const prof = STAGE_SYNTH_PROFILES[stage];
    const chord = prof.chords[bar % prof.chords.length];
    const scale = prof.scale;
    const combat = this.isCombatHigh();
    const intensity = combat
      ? Math.min(1, 0.55 + this.alertLevel / 140 + (this.pursuitActive ? 0.3 : 0))
      : 0.42 + this.alertLevel / 250;

    if (stage === 'stage_rustbelt') {
      // Chapter 1: Heavy industrial metallic percussion, low-end rumble, gritty foundry tension
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 2.6, 0.036 * intensity, combat ? 1600 : 950);
        this.playSubPulse(chord[0] * 0.5, now, 0.42, 0.12 * intensity, true);
      }
      if (combat && (beatInBar === 4 || beatInBar === 10 || beatInBar === 14)) {
        this.playSubPulse(chord[0] * 0.5, now, 0.2, 0.095 * intensity, true);
      }
      // Heavy metallic anvil strikes
      if (beatInBar === 4 || beatInBar === 12) {
        this.playMetallicClick(now, 0.06 * intensity, 920 + (beatInBar === 12 ? 320 : 0), beatInBar === 4 ? -0.35 : 0.35);
      }
      if (combat && (beatInBar === 7 || beatInBar === 15)) {
        this.playMetallicClick(now, 0.038 * intensity, 1850, beatInBar === 7 ? 0.5 : -0.5);
      }
      return;
    }

    if (stage === 'stage_highway') {
      // Chapter 2: Urgent urban combat pulse, driving bassline, tense synth/brass stabs
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 1.9, 0.032 * intensity, combat ? 2200 : 1200);
      }
      // Driving 8th-note urban bassline
      if (beatInBar % 2 === 0 && (combat || beatInBar % 4 === 0)) {
        const root = chord[0] * 0.5;
        const pitch = beatInBar === 6 || beatInBar === 14 ? root * 1.189 : root;
        this.playSubPulse(pitch, now, 0.13, 0.105 * intensity, true);
      }
      // Tense syncopated synth/brass stabs
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 10) {
        const note = chord[(beatInBar + bar) % chord.length];
        this.playStaccatoOstinato(note, now, 0.12, 0.055 * intensity);
      }
      if (combat && (beatInBar === 4 || beatInBar === 12)) {
        this.playDiscoSnare(now, 0.058 * intensity);
      }
      return;
    }

    if (stage === 'stage_outpost') {
      // Chapter 3: Arid, sweeping desert-fortress atmosphere with Phrygian rhythmic tension
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 3.0, 0.04 * intensity, combat ? 1900 : 1150);
      }
      // Desert war-drum rhythmic pulse (1, 4, 7, 12)
      if (beatInBar === 0 || beatInBar === 6 || beatInBar === 12) {
        this.playSubPulse(chord[0] * 0.5, now, 0.24, 0.11 * intensity, false);
      }
      // Sweeping Phrygian plucked motif
      if (beatInBar === 2 || beatInBar === 5 || beatInBar === 10 || (combat && beatInBar === 14)) {
        const idx = (bar * 2 + Math.floor(beatInBar / 2)) % scale.length;
        this.playArpPluck(scale[idx], now, 0.24, 0.045 * intensity, beatInBar % 4 === 2 ? -0.55 : 0.55);
      }
      if (combat && beatInBar === 8) {
        this.playMetallicClick(now, 0.042 * intensity, 1380, 0);
      }
      return;
    }

    if (stage === 'stage_frostbase') {
      // Chapter 4: Cold, crystalline ambient tension with steady defensive urgency
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 3.2, 0.036 * intensity, combat ? 2600 : 1850);
      }
      // Steady defensive pulse
      if (beatInBar % 4 === 0) {
        this.playDiscoKick(now, 0.085 * intensity);
      }
      if (combat && (beatInBar === 4 || beatInBar === 12)) {
        this.playDiscoSnare(now, 0.05 * intensity);
      }
      // Crystalline high-register icy chime plucks into stereo ping-pong delay
      if (beatInBar === 0 || beatInBar === 6 || beatInBar === 11) {
        const chimeHz = scale[(bar * 3 + beatInBar) % scale.length] * 2;
        this.playArpPluck(chimeHz, now, 0.34, 0.032 * intensity, beatInBar === 6 ? -0.7 : 0.7);
      }
      return;
    }

    if (stage === 'stage_reactor') {
      // Chapter 5: Deep, ominous subterranean synth drone with pulsing reactor rhythms
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 3.4, 0.042 * intensity, combat ? 1400 : 780);
      }
      // Pulsing subterranean reactor turbine sub-throb
      if (beatInBar % 4 === 0 || (combat && beatInBar % 2 === 0)) {
        const root = chord[0] * 0.5;
        const mod = step % 8 === 6 ? 1.0595 : 1.0; // ominous semitone tension
        this.playSubPulse(root * mod, now, 0.16, 0.115 * intensity, true);
      }
      // Eerie cavernous metallic reactor echoes
      if (beatInBar === 3 || beatInBar === 11) {
        this.playMetallicClick(now, 0.036 * intensity, 1480 + bar * 180, beatInBar === 3 ? -0.6 : 0.6);
      }
      if (combat && (beatInBar === 6 || beatInBar === 14)) {
        const eerie = scale[(bar + (beatInBar === 14 ? 1 : 0)) % scale.length];
        this.playArpPluck(eerie, now, 0.22, 0.038 * intensity, 0.25);
      }
      return;
    }

    if (stage === 'stage_scrapyard') {
      // Chapter 6: Dramatic, high-stakes climactic war-chronicle theme
      if (beatInBar === 0) {
        this.playPadChord(chord, now, 2.2, 0.044 * intensity, combat ? 2800 : 1700);
      }
      // Driving martial ostinato
      if (beatInBar % 2 === 0) {
        const root = chord[0] * 0.5;
        this.playStaccatoOstinato(root, now, 0.11, 0.068 * intensity);
      }
      // Heavy climactic percussion
      if (beatInBar % 4 === 0) {
        this.playDiscoKick(now, 0.105 * intensity);
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playDiscoSnare(now, 0.065 * intensity);
      }
      // Dramatic brass-like war-chronicle motif
      if (combat && (beatInBar === 0 || beatInBar === 6 || beatInBar === 12)) {
        const leadHz = scale[(bar * 2 + (beatInBar === 6 ? 2 : beatInBar === 12 ? 4 : 0)) % scale.length];
        this.playArpPluck(leadHz, now, 0.26, 0.052 * intensity, beatInBar === 6 ? -0.4 : 0.4);
      }
    }
  }

  private playFlutterTrumpet(freq: number, start: number, dur: number, vol: number, pan: number): void {
    if (!this.ctx || !this.synthBus || !this.reverbSend) return;
    const ctx = this.ctx;

    // Brass formant filter with aggressive attack bite
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(Math.min(3400, freq * 2.4), start);
    bp.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 1.5), start + dur);
    bp.Q.value = 1.8;

    // Rapid ~26 Hz flutter-tongue AM + pitch growl LFO
    const flutterLfo = ctx.createOscillator();
    flutterLfo.type = 'sine';
    flutterLfo.frequency.setValueAtTime(26.5, start);

    const ampMod = ctx.createGain();
    ampMod.gain.value = vol * 0.42;

    const pitchMod = ctx.createGain();
    pitchMod.gain.value = freq * 0.018;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol, start + 0.018);
    env.gain.setValueAtTime(vol * 0.88, start + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;

    flutterLfo.connect(ampMod);
    ampMod.connect(env.gain);
    flutterLfo.connect(pitchMod);

    bp.connect(env);
    env.connect(panner);
    panner.connect(this.synthBus);
    panner.connect(this.reverbSend);

    // Dual detuned sawtooth oscillators for raw brass section grit
    for (const detune of [-9, 10]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);
      osc.detune.setValueAtTime(detune, start);
      pitchMod.connect(osc.frequency);
      osc.connect(bp);
      osc.start(start);
      osc.stop(start + dur + 0.04);
    }

    flutterLfo.start(start);
    flutterLfo.stop(start + dur + 0.04);
  }

  private playStaccatoOstinato(freq: number, start: number, dur: number, vol: number): void {
    if (!this.ctx || !this.synthBus) return;
    const ctx = this.ctx;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, start);
    lp.frequency.exponentialRampToValueAtTime(420, start + dur);
    lp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    lp.connect(g);
    g.connect(this.synthBus);

    // Low brass + octave string chop
    for (const mult of [1, 2]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * mult, start);
      osc.connect(lp);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }
  }

  private playDiscoKick(start: number, vol: number): void {
    if (!this.ctx || !this.synthBus) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, start);
    osc.frequency.exponentialRampToValueAtTime(44, start + 0.085);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

    osc.connect(g);
    g.connect(this.synthBus);
    osc.start(start);
    osc.stop(start + 0.16);
  }

  private playDiscoSnare(start: number, vol: number): void {
    if (!this.ctx || !this.synthBus || !this.noiseBuf) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, start);
    bp.Q.value = 1.1;

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.synthBus);
    src.start(start);
    src.stop(start + 0.13);
  }

  private playDiscoHiHat(start: number, open: boolean, vol: number): void {
    if (!this.ctx || !this.synthBus || !this.noiseBuf) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(open ? 6800 : 8600, start);
    hp.Q.value = 1.4;

    const dur = open ? 0.14 : 0.042;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.synthBus);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  private playPadChord(freqs: number[], start: number, dur: number, vol: number, cutoff: number): void {
    if (!this.ctx || !this.synthBus || !this.reverbSend) return;
    const ctx = this.ctx;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoff * 0.6, start);
    filt.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff), start + dur * 0.45);
    filt.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.55), start + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + Math.min(0.6, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    filt.connect(g);
    g.connect(this.synthBus);
    g.connect(this.reverbSend);

    for (let i = 0; i < Math.min(3, freqs.length); i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freqs[i], start);
      osc.detune.setValueAtTime((i - 1) * 7, start);
      osc.connect(filt);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    }
  }

  private playSubPulse(freq: number, start: number, dur: number, vol: number, gritty = false): void {
    if (!this.ctx || !this.synthBus) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = gritty ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(freq * 1.15, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freq), start + Math.min(0.06, dur * 0.4));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = gritty ? 360 : 180;

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0005, start + dur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.synthBus);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  private playArpPluck(freq: number, start: number, dur: number, vol: number, pan: number): void {
    if (!this.ctx || !this.synthBus || !this.delaySend) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);

    const bp = ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(freq * 4.2, start);
    bp.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.1), start + dur);
    bp.Q.value = 2.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0005, start + dur);

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    osc.connect(bp);
    bp.connect(g);
    g.connect(panner);
    panner.connect(this.synthBus);
    panner.connect(this.delaySend);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  private playMetallicClick(start: number, vol: number, freq: number, pan: number): void {
    if (!this.ctx || !this.noiseBuf || !this.synthBus || !this.reverbSend) return;
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 5.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0005, start + 0.085);

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    n.connect(bp);
    bp.connect(g);
    g.connect(panner);
    panner.connect(this.synthBus);
    panner.connect(this.reverbSend);
    n.start(start);
    n.stop(start + 0.095);
  }

  public playPursuitStinger(): void {
    if (!this.ready() || !this.ctx || !this.synthBus || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    // Deep industrial brassy war-horn swell
    this.playPadChord([73.42, 110.0, 146.83], now, 1.85, 0.16, 1600);
    this.playSubPulse(36.71, now, 1.2, 0.22, true);
  }

  public playExtractStinger(success: boolean): void {
    if (!this.ready() || !this.ctx || !this.synthBus || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    if (success) {
      this.playPadChord([146.83, 220.0, 293.66], now, 2.2, 0.11, 2400);
      this.playArpPluck(440, now + 0.12, 0.5, 0.08, -0.35);
      this.playArpPluck(587.33, now + 0.26, 0.7, 0.09, 0.35);
    } else {
      this.playPadChord([98.0, 116.54, 146.83], now, 2.4, 0.11, 900);
    }
  }

  private buildNoiseBuffers(): void {
    if (!this.ctx) return;
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * 1.6);

    // 1. White noise for crisp muzzle cracks, electrical arcs, and high-frequency transients
    const white = this.ctx.createBuffer(1, len, rate);
    const wData = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = white;

    // 2. Pink/brown-weighted noise (Paul Kellet filter) for deep cannon thump, fireball rumble, propellant roar
    const pink = this.ctx.createBuffer(1, len, rate);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const wn = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + wn * 0.0555179;
      b1 = 0.99332 * b1 + wn * 0.0750759;
      b2 = 0.96900 * b2 + wn * 0.1538520;
      b3 = 0.86650 * b3 + wn * 0.3104856;
      b4 = 0.55000 * b4 + wn * 0.5329522;
      b5 = -0.7616 * b5 - wn * 0.0168980;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.14;
      b6 = wn * 0.115926;
      pData[i] = Math.max(-1, Math.min(1, sample));
    }
    this.pinkNoiseBuf = pink;

    // 3. Sparse high-energy impulse crackle for shrapnel, debris, combustion pops, and plasma arcs
    const crackle = this.ctx.createBuffer(1, len, rate);
    const cData = crackle.getChannelData(0);
    let decay = 0;
    for (let i = 0; i < len; i++) {
      if (Math.random() < 0.012) {
        decay = (Math.random() * 2 - 1) * (0.65 + Math.random() * 0.35);
      } else {
        decay *= 0.82;
      }
      cData[i] = Math.max(-1, Math.min(1, decay + (Math.random() * 2 - 1) * 0.08));
    }
    this.crackleBuf = crackle;
  }

  private jitter(amount = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  private sendToRoom(node: AudioNode, sendLevel: number): void {
    if (!this.ctx || !this.sfxReverbSend || sendLevel <= 0.001) return;
    const sg = this.ctx.createGain();
    sg.gain.value = sendLevel;
    node.connect(sg);
    sg.connect(this.sfxReverbSend);
  }

  private triggerSubPunch(
    start: number,
    startHz: number,
    endHz: number,
    pitchDur: number,
    ampDur: number,
    gain: number,
    wave: OscillatorType = 'sine',
    reverbSend = 0.12
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = this.getSfxOut();
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(24, startHz), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, endHz), start + Math.max(0.02, pitchDur));

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, start + Math.max(0.03, ampDur));

    osc.connect(g);
    g.connect(out);
    if (reverbSend > 0) this.sendToRoom(g, reverbSend);
    osc.start(start);
    osc.stop(start + ampDur + 0.03);
  }

  private triggerNoiseBurst(
    start: number,
    opts: {
      buf?: 'white' | 'pink' | 'crackle';
      filterType: BiquadFilterType;
      startHz: number;
      endHz?: number;
      q?: number;
      attack?: number;
      dur: number;
      gain: number;
      reverbSend?: number;
      randomOffset?: boolean;
    }
  ): void {
    if (!this.ctx) return;
    const buf =
      opts.buf === 'pink'
        ? this.pinkNoiseBuf ?? this.noiseBuf
        : opts.buf === 'crackle'
        ? this.crackleBuf ?? this.noiseBuf
        : this.noiseBuf;
    if (!buf) return;
    const ctx = this.ctx;
    const out = this.getSfxOut();

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const maxOff = Math.max(0, buf.duration - opts.dur - 0.05);
    const offset = opts.randomOffset !== false && maxOff > 0.02 ? Math.random() * maxOff : 0;

    const filt = ctx.createBiquadFilter();
    filt.type = opts.filterType;
    filt.frequency.setValueAtTime(Math.max(30, opts.startHz), start);
    if (opts.endHz !== undefined && opts.endHz !== opts.startHz) {
      filt.frequency.exponentialRampToValueAtTime(Math.max(30, opts.endHz), start + opts.dur);
    }
    if (opts.q !== undefined) {
      filt.Q.value = opts.q;
    }

    const g = ctx.createGain();
    const atk = opts.attack ?? 0.003;
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(opts.gain, start + atk);
    g.gain.exponentialRampToValueAtTime(0.001, start + opts.dur);

    src.connect(filt);
    filt.connect(g);
    g.connect(out);
    if (opts.reverbSend && opts.reverbSend > 0) {
      this.sendToRoom(g, opts.reverbSend);
    }
    src.start(start, offset, opts.dur + 0.03);
  }

  private triggerMetallicClang(
    start: number,
    baseHz: number,
    dur: number,
    gain: number,
    opts?: {
      ratios?: number[];
      filterHz?: number;
      q?: number;
      pitchDrop?: number;
      reverbSend?: number;
    }
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = this.getSfxOut();
    const ratios = opts?.ratios ?? [1.0, 1.47, 2.13, 3.09];
    const drop = opts?.pitchDrop ?? 0.86;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(opts?.filterHz ?? baseHz * 1.75, start);
    bp.Q.value = opts?.q ?? 2.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);

    bp.connect(g);
    g.connect(out);
    if (opts?.reverbSend) this.sendToRoom(g, opts.reverbSend);

    for (let i = 0; i < ratios.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'square' : 'triangle';
      const f0 = Math.min(9500, baseHz * ratios[i]);
      osc.frequency.setValueAtTime(f0, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, f0 * drop), start + dur);
      const pg = ctx.createGain();
      pg.gain.value = 1 / (1 + i * 0.65);
      osc.connect(pg);
      pg.connect(bp);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }
  }

  private triggerShellClink(start: number, delaySec: number, pitchScale = 1.0, gain = 0.045): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = this.getSfxOut();
    // Double bounce metallic brass casing ping
    [0, 0.042 + Math.random() * 0.025].forEach((bounce, idx) => {
      const t = start + delaySec + bounce;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const freq = (3900 + Math.random() * 1100) * pitchScale * (idx === 0 ? 1 : 1.07);
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + 0.04);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain * (idx === 0 ? 1 : 0.55), t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);
      osc.connect(hp);
      hp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.05);
    });
  }

  private triggerFilteredTone(
    start: number,
    opts: {
      wave: OscillatorType;
      startHz: number;
      midHz?: number;
      midTime?: number;
      endHz: number;
      dur: number;
      gain: number;
      attack?: number;
      filterType?: BiquadFilterType;
      filterStartHz?: number;
      filterEndHz?: number;
      q?: number;
      reverbSend?: number;
    }
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = this.getSfxOut();
    const osc = ctx.createOscillator();
    osc.type = opts.wave;
    osc.frequency.setValueAtTime(Math.max(20, opts.startHz), start);
    if (opts.midHz !== undefined && opts.midTime !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.midHz), start + opts.midTime);
    }
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endHz), start + opts.dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(opts.gain, start + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.001, start + opts.dur);

    if (opts.filterType && opts.filterStartHz !== undefined) {
      const filt = ctx.createBiquadFilter();
      filt.type = opts.filterType;
      filt.frequency.setValueAtTime(Math.max(30, opts.filterStartHz), start);
      if (opts.filterEndHz !== undefined) {
        filt.frequency.exponentialRampToValueAtTime(Math.max(30, opts.filterEndHz), start + opts.dur);
      }
      if (opts.q !== undefined) filt.Q.value = opts.q;
      osc.connect(filt);
      filt.connect(g);
    } else {
      osc.connect(g);
    }

    g.connect(out);
    if (opts.reverbSend) this.sendToRoom(g, opts.reverbSend);
    osc.start(start);
    osc.stop(start + opts.dur + 0.03);
  }

  private startCrtHum(): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 58;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 140;
    gain.gain.value = this.isMuted() ? 0 : 0.012;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain ?? this.ctx.destination);
    osc.start();
    this.humOsc = osc;
    this.humGain = gain;
  }

  private ready(): boolean {
    if (this.isMuted() || !this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  private getSfxOut(): AudioNode {
    return this.sfxBus ?? this.masterComp ?? this.ctx!.destination;
  }

  private getCleanSfxOut(): AudioNode {
    return this.sfxCleanBus ?? this.masterComp ?? this.ctx!.destination;
  }

  public playFootstep(heavy = true): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 76 : 130, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 28 : 55, now + (heavy ? 0.14 : 0.07));
    gain.gain.setValueAtTime(heavy ? 0.16 : 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.08));
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + (heavy ? 0.17 : 0.09));

    if (heavy && this.noiseBuf) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.045, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      n.start(now);
      n.stop(now + 0.1);
    }
  }

  public playAutocannon(isCarbine = false): void {
    this.playWeaponSound(isCarbine ? 'smg' : 'autocannon');
  }

  public playWeaponSound(
    kind:
      | 'autocannon'
      | 'smg'
      | 'shotgun'
      | 'sniper'
      | 'rocket'
      | 'gatling'
      | 'missile'
      | 'rail'
      | 'laser'
      | 'plasma'
      | 'flame'
      | 'grenade'
      | 'pulse'
      | 'beam'
      | 'melee_pierce'
      | 'melee_blunt'
      | 'laser_blade'
  ): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const j = this.jitter(0.055);

    switch (kind) {
      case 'autocannon': {
        // 30mm/35mm industrial autocannon: warm low-mid mechanical punch with controlled top-end (non-piercing on auto-fire)
        this.triggerSubPunch(now, 136 * j, 36, 0.08, 0.16, 0.34, 'sine', 0.14);
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 158 * j,
          endHz: 48,
          dur: 0.115,
          gain: 0.16,
          filterType: 'lowpass',
          filterStartHz: 680,
          filterEndHz: 165,
          reverbSend: 0.16,
        });
        // Warm pink-noise muzzle blast
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 980 * j,
          endHz: 185,
          dur: 0.165,
          gain: 0.25,
          reverbSend: 0.2,
        });
        // Controlled mid-range propellant snap (rebalanced to avoid piercing harshness)
        this.triggerNoiseBurst(now, {
          buf: 'white',
          filterType: 'bandpass',
          startHz: 1650 * j,
          endHz: 640,
          q: 0.9,
          dur: 0.05,
          gain: 0.12,
          reverbSend: 0.1,
        });
        // Subtle steel bolt cycle click
        this.triggerMetallicClang(now + 0.02, 460 * j, 0.065, 0.065, {
          ratios: [1.0, 1.48, 2.1],
          filterHz: 1020,
          q: 1.4,
          pitchDrop: 0.9,
        });
        if (Math.random() < 0.45) {
          this.triggerShellClink(now, 0.085 + Math.random() * 0.04, 0.78, 0.018);
        }
        break;
      }

      case 'smg': {
        // Mech carbine / machine-pistol: tight balanced mid-punch without ear-fatiguing high-freq spikes
        this.triggerSubPunch(now, 172 * j, 52, 0.042, 0.085, 0.22, 'triangle', 0.08);
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 1120 * j,
          endHz: 260,
          dur: 0.085,
          gain: 0.18,
          reverbSend: 0.11,
        });
        this.triggerNoiseBurst(now, {
          buf: 'white',
          filterType: 'bandpass',
          startHz: 1820 * j,
          endHz: 760,
          q: 0.95,
          dur: 0.042,
          gain: 0.1,
        });
        this.triggerMetallicClang(now + 0.014, 580 * j, 0.04, 0.042, {
          ratios: [1.0, 1.54, 2.15],
          filterHz: 1180,
          q: 1.45,
        });
        if (Math.random() < 0.3) {
          this.triggerShellClink(now, 0.065 + Math.random() * 0.03, 0.95, 0.014);
        }
        break;
      }

      case 'gatling': {
        // Heavy rotary vulcan: meaty low-mid drum & rotary hum with smooth, non-piercing rapid fire
        this.triggerSubPunch(now, 142 * j, 40, 0.05, 0.1, 0.28, 'sine', 0.12);
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 122 * j,
          endHz: 50,
          dur: 0.085,
          gain: 0.15,
          filterType: 'bandpass',
          filterStartHz: 390,
          filterEndHz: 175,
          q: 1.15,
        });
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 1180 * j,
          endHz: 230,
          dur: 0.105,
          gain: 0.22,
          reverbSend: 0.16,
        });
        this.triggerNoiseBurst(now, {
          buf: 'white',
          filterType: 'bandpass',
          startHz: 1580 * j,
          endHz: 680,
          q: 1.0,
          dur: 0.044,
          gain: 0.11,
        });
        // Softened rotary barrel mechanical clatter
        this.triggerMetallicClang(now + 0.012, 520 * j, 0.045, 0.055, {
          ratios: [1.0, 1.38, 2.04],
          filterHz: 1120,
          q: 1.4,
        });
        break;
      }

      case 'shotgun': {
        // Scrap-buster heavy tungsten flak cannon: colossal chest boom + wide blast + two-stage heavy breech rack
        this.triggerSubPunch(now, 138 * j, 22, 0.16, 0.34, 0.56, 'sine', 0.32);
        this.triggerSubPunch(now, 260 * j, 52, 0.075, 0.18, 0.32, 'triangle', 0.2);
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 1650 * j,
          endHz: 140,
          dur: 0.36,
          gain: 0.5,
          reverbSend: 0.42,
        });
        this.triggerNoiseBurst(now, {
          buf: 'white',
          filterType: 'bandpass',
          startHz: 3200 * j,
          endHz: 750,
          q: 0.9,
          dur: 0.11,
          gain: 0.34,
          reverbSend: 0.25,
        });
        // Debris / tungsten pellet sizzle
        this.triggerNoiseBurst(now + 0.01, {
          buf: 'crackle',
          filterType: 'highpass',
          startHz: 1400,
          dur: 0.24,
          gain: 0.2,
          reverbSend: 0.2,
        });
        // Heavy mechanical pump/breech rack clack-clunk
        this.triggerMetallicClang(now + 0.15, 420 * j, 0.07, 0.14, {
          ratios: [1.0, 1.48, 2.32],
          filterHz: 1150,
          q: 2.5,
        });
        this.triggerMetallicClang(now + 0.23, 520 * j, 0.085, 0.16, {
          ratios: [1.0, 1.56, 2.18],
          filterHz: 1420,
          q: 2.8,
        });
        break;
      }

      case 'sniper': {
        // Anti-materiel rifle: brutal supersonic whip-crack + heavy cannon recoil boom + ringing steel barrel + casing ping
        this.triggerSubPunch(now, 170 * j, 24, 0.16, 0.34, 0.52, 'sine', 0.34);
        this.triggerNoiseBurst(now, {
          buf: 'white',
          filterType: 'bandpass',
          startHz: 4600 * j,
          endHz: 950,
          q: 1.0,
          dur: 0.13,
          gain: 0.42,
          reverbSend: 0.45,
        });
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 1350 * j,
          endHz: 130,
          dur: 0.38,
          gain: 0.46,
          reverbSend: 0.48,
        });
        // Supersonic whip transient
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 1850 * j,
          endHz: 140,
          dur: 0.14,
          gain: 0.22,
          filterType: 'bandpass',
          filterStartHz: 2600,
          filterEndHz: 520,
          q: 1.6,
          reverbSend: 0.35,
        });
        // Steel chamber resonance + heavy bolt echo
        this.triggerMetallicClang(now + 0.015, 680 * j, 0.22, 0.16, {
          ratios: [1.0, 1.53, 2.41, 3.3],
          filterHz: 1850,
          q: 3.4,
          pitchDrop: 0.94,
          reverbSend: 0.32,
        });
        this.triggerShellClink(now, 0.17, 0.72, 0.05);
        break;
      }

      case 'grenade': {
        // Mortar / grenade launcher: iconic hollow heavy THOOMP + compressed gas burst + breech clunk
        this.triggerSubPunch(now, 128 * j, 26, 0.14, 0.28, 0.5, 'sine', 0.28);
        // Resonant hollow mortar tube thoomp
        this.triggerFilteredTone(now, {
          wave: 'triangle',
          startHz: 235 * j,
          endHz: 62,
          dur: 0.22,
          gain: 0.42,
          filterType: 'bandpass',
          filterStartHz: 340 * j,
          filterEndHz: 165,
          q: 4.2,
          reverbSend: 0.32,
        });
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 920 * j,
          endHz: 170,
          dur: 0.26,
          gain: 0.34,
          reverbSend: 0.28,
        });
        this.triggerMetallicClang(now + 0.085, 380 * j, 0.09, 0.14, {
          ratios: [1.0, 1.44, 2.08],
          filterHz: 920,
          q: 2.5,
        });
        break;
      }

      case 'rocket': {
        // Multi-rocket launcher: heavy tube ignition boom + swelling roaring propellant whoosh + crackle
        this.triggerSubPunch(now, 125 * j, 26, 0.18, 0.36, 0.46, 'sine', 0.3);
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'bandpass',
          startHz: 360 * j,
          endHz: 1350,
          q: 0.75,
          attack: 0.028,
          dur: 0.46,
          gain: 0.44,
          reverbSend: 0.38,
        });
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 620,
          endHz: 140,
          dur: 0.42,
          gain: 0.36,
          reverbSend: 0.25,
        });
        this.triggerNoiseBurst(now + 0.02, {
          buf: 'crackle',
          filterType: 'bandpass',
          startHz: 1850,
          endHz: 680,
          q: 1.0,
          dur: 0.38,
          gain: 0.24,
          reverbSend: 0.24,
        });
        this.triggerMetallicClang(now, 310 * j, 0.12, 0.12, {
          ratios: [1.0, 1.5, 2.2],
          filterHz: 780,
          q: 2.2,
        });
        break;
      }

      case 'missile': {
        // Shoulder/pack homing missile salvo: pod hatch snap + punchy ignition pop + high-velocity whoosh
        this.triggerMetallicClang(now, 690 * j, 0.06, 0.12, {
          ratios: [1.0, 1.68, 2.45],
          filterHz: 1650,
          q: 2.8,
        });
        this.triggerSubPunch(now + 0.01, 165 * j, 42, 0.1, 0.2, 0.34, 'triangle', 0.2);
        this.triggerNoiseBurst(now + 0.01, {
          buf: 'pink',
          filterType: 'bandpass',
          startHz: 640 * j,
          endHz: 2100,
          q: 1.15,
          attack: 0.022,
          dur: 0.34,
          gain: 0.34,
          reverbSend: 0.3,
        });
        this.triggerNoiseBurst(now + 0.02, {
          buf: 'crackle',
          filterType: 'highpass',
          startHz: 1500,
          dur: 0.28,
          gain: 0.16,
        });
        break;
      }

      case 'flame': {
        // Industrial gel flamethrower: pressurized pilot hiss + roaring low-end fuel whoosh + combustion crackle
        this.triggerSubPunch(now, 96 * j, 46, 0.1, 0.17, 0.22, 'triangle', 0.12);
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'bandpass',
          startHz: 290 * j,
          endHz: 780,
          q: 0.65,
          attack: 0.015,
          dur: 0.2,
          gain: 0.34,
          reverbSend: 0.18,
        });
        this.triggerNoiseBurst(now, {
          buf: 'crackle',
          filterType: 'bandpass',
          startHz: 1650 * j,
          endHz: 620,
          q: 0.9,
          dur: 0.18,
          gain: 0.22,
        });
        break;
      }

      case 'rail': {
        // Electromagnetic railgun / heavy tungsten slug cannon: capacitor snap + metallic rail whip + thunderous sonic boom
        this.triggerSubPunch(now, 165 * j, 22, 0.18, 0.42, 0.56, 'sine', 0.38);
        // Razor electromagnetic rail discharge
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 1920 * j,
          midHz: 460 * j,
          midTime: 0.075,
          endHz: 58,
          dur: 0.36,
          gain: 0.28,
          filterType: 'bandpass',
          filterStartHz: 3400,
          filterEndHz: 320,
          q: 2.2,
          reverbSend: 0.42,
        });
        // Detuned harmonic electromagnetic hum
        this.triggerFilteredTone(now, {
          wave: 'square',
          startHz: 940 * j,
          endHz: 110,
          dur: 0.26,
          gain: 0.16,
          filterType: 'lowpass',
          filterStartHz: 2800,
          filterEndHz: 280,
          reverbSend: 0.3,
        });
        // Supersonic shockwave crack + ionized arc crackle
        this.triggerNoiseBurst(now, {
          buf: 'white',
          filterType: 'bandpass',
          startHz: 4400 * j,
          endHz: 680,
          q: 1.1,
          dur: 0.16,
          gain: 0.34,
          reverbSend: 0.4,
        });
        this.triggerNoiseBurst(now + 0.01, {
          buf: 'crackle',
          filterType: 'highpass',
          startHz: 1600,
          dur: 0.32,
          gain: 0.24,
          reverbSend: 0.3,
        });
        // Rail clamp steel ring
        this.triggerMetallicClang(now, 880 * j, 0.24, 0.16, {
          ratios: [1.0, 1.49, 2.24, 3.18],
          filterHz: 2200,
          q: 3.8,
          pitchDrop: 0.92,
          reverbSend: 0.3,
        });
        break;
      }

      case 'laser': {
        // Industrial arc-cutter laser: capacitor thump + saturated twin-osc discharge + high-voltage sizzle
        this.triggerSubPunch(now, 185 * j, 46, 0.08, 0.17, 0.34, 'sine', 0.18);
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 1120 * j,
          endHz: 210,
          dur: 0.21,
          gain: 0.22,
          filterType: 'lowpass',
          filterStartHz: 3800,
          filterEndHz: 460,
          q: 2.4,
          reverbSend: 0.28,
        });
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 1120 * j * 1.018,
          endHz: 205,
          dur: 0.21,
          gain: 0.18,
          filterType: 'bandpass',
          filterStartHz: 2400,
          filterEndHz: 540,
          q: 2.8,
        });
        this.triggerNoiseBurst(now, {
          buf: 'crackle',
          filterType: 'bandpass',
          startHz: 3600 * j,
          endHz: 1100,
          q: 1.8,
          dur: 0.18,
          gain: 0.22,
          reverbSend: 0.22,
        });
        break;
      }

      case 'pulse': {
        // Rapid pulse laser: punchy electromagnetic snap + crisp capacitor kick + arc crackle
        this.triggerSubPunch(now, 210 * j, 62, 0.05, 0.1, 0.26, 'triangle', 0.12);
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 1480 * j,
          endHz: 320,
          dur: 0.11,
          gain: 0.19,
          filterType: 'bandpass',
          filterStartHz: 2600,
          filterEndHz: 680,
          q: 2.6,
          reverbSend: 0.18,
        });
        this.triggerNoiseBurst(now, {
          buf: 'crackle',
          filterType: 'highpass',
          startHz: 2200,
          dur: 0.085,
          gain: 0.18,
        });
        break;
      }

      case 'plasma': {
        // Charged plasma cannon: heavy magnetic cavity drop + boiling detuned plasma howl + ionized roar
        this.triggerSubPunch(now, 142 * j, 24, 0.2, 0.38, 0.48, 'sine', 0.34);
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 460 * j,
          endHz: 78,
          dur: 0.36,
          gain: 0.26,
          filterType: 'bandpass',
          filterStartHz: 1650,
          filterEndHz: 220,
          q: 3.0,
          reverbSend: 0.38,
        });
        this.triggerFilteredTone(now, {
          wave: 'square',
          startHz: 460 * j * 1.49,
          endHz: 116,
          dur: 0.32,
          gain: 0.16,
          filterType: 'lowpass',
          filterStartHz: 2400,
          filterEndHz: 310,
          q: 1.8,
        });
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'bandpass',
          startHz: 1200 * j,
          endHz: 240,
          q: 1.1,
          dur: 0.34,
          gain: 0.3,
          reverbSend: 0.32,
        });
        this.triggerNoiseBurst(now + 0.015, {
          buf: 'crackle',
          filterType: 'bandpass',
          startHz: 2900,
          endHz: 820,
          q: 1.4,
          dur: 0.32,
          gain: 0.24,
        });
        break;
      }

      case 'beam': {
        // Heavy sustained beam cannon: seismic sub-core + dual-osc electromagnetic roar + high-energy wash
        this.triggerSubPunch(now, 145 * j, 28, 0.28, 0.54, 0.52, 'sine', 0.4);
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 680 * j,
          endHz: 110,
          dur: 0.5,
          gain: 0.28,
          filterType: 'lowpass',
          filterStartHz: 4200,
          filterEndHz: 360,
          q: 1.8,
          reverbSend: 0.44,
        });
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 1020 * j,
          endHz: 165,
          dur: 0.48,
          gain: 0.2,
          filterType: 'bandpass',
          filterStartHz: 2800,
          filterEndHz: 480,
          q: 2.4,
        });
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'bandpass',
          startHz: 2100,
          endHz: 420,
          q: 0.9,
          dur: 0.48,
          gain: 0.34,
          reverbSend: 0.38,
        });
        this.triggerNoiseBurst(now, {
          buf: 'crackle',
          filterType: 'highpass',
          startHz: 1800,
          dur: 0.44,
          gain: 0.22,
        });
        break;
      }

      case 'melee_pierce': {
        // Electromagnetic Pile Bunker / High-Frequency Heat Blade: hydraulic piston slam + steel spike clang + air shear
        this.triggerSubPunch(now, 160 * j, 24, 0.14, 0.3, 0.54, 'sine', 0.34);
        // Heavy steel pile-driver clang
        this.triggerMetallicClang(now, 490 * j, 0.24, 0.26, {
          ratios: [1.0, 1.46, 2.18, 3.12],
          filterHz: 1480,
          q: 2.6,
          pitchDrop: 0.84,
          reverbSend: 0.36,
        });
        // Pneumatic / electromagnetic thrust hiss + blade shear
        this.triggerNoiseBurst(now, {
          buf: 'white',
          filterType: 'bandpass',
          startHz: 3400 * j,
          endHz: 620,
          q: 1.4,
          dur: 0.22,
          gain: 0.32,
          reverbSend: 0.28,
        });
        this.triggerNoiseBurst(now, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 1100,
          endHz: 180,
          dur: 0.24,
          gain: 0.34,
          reverbSend: 0.25,
        });
        break;
      }

      case 'melee_blunt': {
        // Hydraulic Impact Hammer / Power Knuckle: servo wind-up + earth-shaking impact shockwave + steel anvil crunch
        // Quick hydraulic servo surge
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 155 * j,
          endHz: 320 * j,
          dur: 0.055,
          gain: 0.18,
          filterType: 'bandpass',
          filterStartHz: 420,
          filterEndHz: 980,
          q: 2.0,
        });
        // Colossal impact boom
        this.triggerSubPunch(now + 0.02, 138 * j, 19, 0.22, 0.42, 0.62, 'sine', 0.42);
        this.triggerNoiseBurst(now + 0.02, {
          buf: 'pink',
          filterType: 'lowpass',
          startHz: 840 * j,
          endHz: 95,
          dur: 0.4,
          gain: 0.48,
          reverbSend: 0.42,
        });
        // Heavy industrial iron anvil clang + debris crunch
        this.triggerMetallicClang(now + 0.02, 310 * j, 0.28, 0.26, {
          ratios: [1.0, 1.38, 2.05, 2.88],
          filterHz: 860,
          q: 2.2,
          pitchDrop: 0.8,
          reverbSend: 0.36,
        });
        this.triggerNoiseBurst(now + 0.025, {
          buf: 'crackle',
          filterType: 'bandpass',
          startHz: 1200,
          endHz: 340,
          q: 0.9,
          dur: 0.28,
          gain: 0.24,
        });
        break;
      }

      case 'laser_blade': {
        // High-frequency Laser Blade: deep sub plasma hum + aggressive saturated Doppler slash + crackling energy edge
        this.triggerSubPunch(now, 105 * j, 44, 0.26, 0.38, 0.42, 'sine', 0.28);
        // Doppler energy slash sweep (low -> shriek -> low)
        this.triggerFilteredTone(now, {
          wave: 'sawtooth',
          startHz: 185 * j,
          midHz: 610 * j,
          midTime: 0.065,
          endHz: 108,
          dur: 0.36,
          gain: 0.28,
          filterType: 'bandpass',
          filterStartHz: 1100,
          filterEndHz: 320,
          q: 2.0,
          reverbSend: 0.38,
        });
        // Incandescent plasma shimmer harmonic
        this.triggerFilteredTone(now, {
          wave: 'triangle',
          startHz: 1260 * j,
          midHz: 2180 * j,
          midTime: 0.055,
          endHz: 410,
          dur: 0.33,
          gain: 0.16,
          attack: 0.02,
          reverbSend: 0.32,
        });
        // Searing ionized air slash + plasma crackle
        this.triggerNoiseBurst(now, {
          buf: 'white',
          filterType: 'bandpass',
          startHz: 3800 * j,
          endHz: 780,
          q: 1.9,
          dur: 0.32,
          gain: 0.26,
          reverbSend: 0.34,
        });
        this.triggerNoiseBurst(now + 0.015, {
          buf: 'crackle',
          filterType: 'bandpass',
          startHz: 2600,
          endHz: 900,
          q: 1.5,
          dur: 0.3,
          gain: 0.22,
        });
        break;
      }
    }
  }

  public playWeaponThrowWhoosh(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const j = this.jitter(0.07);
    // Hydraulic arm whip + metallic release clack + spinning air whoosh
    this.triggerFilteredTone(now, {
      wave: 'sawtooth',
      startHz: 190 * j,
      midHz: 420 * j,
      midTime: 0.055,
      endHz: 130,
      dur: 0.22,
      gain: 0.18,
      filterType: 'bandpass',
      filterStartHz: 540,
      filterEndHz: 1450,
      q: 2.2,
    });
    this.triggerMetallicClang(now + 0.015, 520 * j, 0.14, 0.16, {
      ratios: [1.0, 1.62, 2.34],
      filterHz: 1500,
      q: 2.0,
      pitchDrop: 0.9,
      reverbSend: 0.2,
    });
    this.triggerNoiseBurst(now + 0.02, {
      buf: 'white',
      filterType: 'bandpass',
      startHz: 1600 * j,
      endHz: 420,
      q: 1.4,
      dur: 0.26,
      gain: 0.24,
      reverbSend: 0.22,
    });
  }

  public playMeleeImpact(kind: 'punch' | 'throw' | 'heavy' = 'punch'): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const j = this.jitter(0.08);
    const isThrow = kind === 'throw';
    const isHeavy = kind === 'heavy';
    // Crisp sub-bass body thud
    this.triggerSubPunch(
      now,
      (isHeavy ? 152 : isThrow ? 168 : 148) * j,
      isHeavy ? 22 : 28,
      isHeavy ? 0.18 : 0.12,
      isHeavy ? 0.34 : 0.24,
      isHeavy ? 0.58 : isThrow ? 0.52 : 0.48,
      'sine',
      0.38
    );
    // Sharp steel armor crunch + spark crackle
    this.triggerMetallicClang(now, (isThrow ? 460 : isHeavy ? 290 : 380) * j, isHeavy ? 0.28 : 0.22, isThrow ? 0.32 : 0.26, {
      ratios: isThrow ? [1.0, 1.47, 2.18, 3.12] : [1.0, 1.35, 1.94, 2.75],
      filterHz: isThrow ? 1650 : 1280,
      q: 2.4,
      pitchDrop: 0.78,
      reverbSend: 0.34,
    });
    this.triggerNoiseBurst(now, {
      buf: 'crackle',
      filterType: 'bandpass',
      startHz: isThrow ? 2800 * j : 2200 * j,
      endHz: 480,
      q: 1.1,
      dur: isHeavy ? 0.24 : 0.18,
      gain: isThrow ? 0.34 : 0.28,
      reverbSend: 0.28,
    });
  }

  public playExplosion(scale = 1.0, damageType = 'explosive'): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const nowMs = performance.now();
    if (nowMs - this.lastExplosionMs < 45) return;
    this.lastExplosionMs = nowMs;

    const now = this.ctx.currentTime;
    const s = Math.max(0.65, Math.min(1.6, scale));
    const j = this.jitter(0.08);
    const durScale = 0.85 + s * 0.25;

    // 1. Massive chest-rattling shockwave sub-drop
    this.triggerSubPunch(now, 118 * j, 17, 0.28 * durScale, 0.62 * durScale, Math.min(0.68, 0.56 * s), 'sine', 0.45);
    // Secondary low-mid blast body
    this.triggerSubPunch(now + 0.012, 220 * j, 34, 0.14 * durScale, 0.32 * durScale, Math.min(0.42, 0.32 * s), 'triangle', 0.32);

    // 2. Crisp initial detonation crack (makes explosions feel explosive, not muffled!)
    this.triggerNoiseBurst(now, {
      buf: 'white',
      filterType: 'bandpass',
      startHz: 2600 * j,
      endHz: 380,
      q: 0.85,
      dur: 0.13 * durScale,
      gain: Math.min(0.45, 0.36 * s),
      reverbSend: 0.42,
    });

    // 3. Rolling industrial fireball rumble (pink noise sweeping down)
    this.triggerNoiseBurst(now + 0.01, {
      buf: 'pink',
      filterType: 'lowpass',
      startHz: 1100 * j,
      endHz: 75,
      attack: 0.012,
      dur: 0.72 * durScale,
      gain: Math.min(0.62, 0.52 * s),
      reverbSend: 0.52,
    });

    // 4. Shrapnel & burning debris crackle tail
    this.triggerNoiseBurst(now + 0.045, {
      buf: 'crackle',
      filterType: 'bandpass',
      startHz: 1950 * j,
      endHz: 420,
      q: 0.8,
      attack: 0.02,
      dur: 0.56 * durScale,
      gain: Math.min(0.36, 0.28 * s),
      reverbSend: 0.38,
    });

    // 5. Twisted armor / structural metal tear clang on big blasts
    if (damageType === 'laser') {
      // Plasma / energy detonation: ionized downward electromagnetic sweep
      this.triggerFilteredTone(now, {
        wave: 'sawtooth',
        startHz: 740 * j,
        endHz: 58,
        dur: 0.48 * durScale,
        gain: 0.26,
        filterType: 'bandpass',
        filterStartHz: 2400,
        filterEndHz: 220,
        q: 2.2,
        reverbSend: 0.42,
      });
    } else {
      this.triggerMetallicClang(now + 0.03, 280 * j, 0.26 * durScale, 0.16 * Math.min(1.2, s), {
        ratios: [1.0, 1.41, 2.09, 2.94],
        filterHz: 760,
        q: 1.9,
        pitchDrop: 0.78,
        reverbSend: 0.34,
      });
    }
  }

  public playDroneLaunch(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.24);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playPurchase(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    [440, 660, 880].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      g.gain.setValueAtTime(0.09, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.12);
    });
  }

  public playMetalImpact(heavy = false, damageType = 'ballistic'): void {
    if (!this.ready() || !this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastMetalImpactMs < 28) return;
    this.lastMetalImpactMs = nowMs;

    const now = this.ctx.currentTime;
    const j = this.jitter(0.08);

    // 1. Physical armor hull thud
    this.triggerSubPunch(
      now,
      (heavy ? 142 : 195) * j,
      heavy ? 28 : 54,
      heavy ? 0.11 : 0.065,
      heavy ? 0.22 : 0.12,
      heavy ? 0.36 : 0.22,
      heavy ? 'sine' : 'triangle',
      heavy ? 0.26 : 0.14
    );

    // 2. Inharmonic steel armor plate clang
    this.triggerMetallicClang(
      now,
      (damageType === 'piercing' ? 760 : damageType === 'blunt' ? 280 : heavy ? 370 : 560) * j,
      heavy ? 0.22 : 0.13,
      heavy ? 0.24 : 0.16,
      {
        ratios: damageType === 'blunt' ? [1.0, 1.36, 1.98, 2.74] : [1.0, 1.54, 2.38, 3.42],
        filterHz: damageType === 'laser' ? 2200 : heavy ? 980 : 1650,
        q: heavy ? 2.4 : 3.2,
        pitchDrop: 0.84,
        reverbSend: heavy ? 0.28 : 0.16,
      }
    );

    // 3. Damage-type textured impact tail (crunch / sizzle / ricochet)
    if (damageType === 'laser') {
      // High-voltage armor scorch / melt sizzle
      this.triggerNoiseBurst(now, {
        buf: 'crackle',
        filterType: 'bandpass',
        startHz: 3600 * j,
        endHz: 1100,
        q: 1.8,
        dur: heavy ? 0.2 : 0.14,
        gain: heavy ? 0.24 : 0.18,
        reverbSend: 0.18,
      });
    } else if (damageType === 'blunt' || damageType === 'explosive') {
      // Heavy crushing hull crunch + shrapnel rattle
      this.triggerNoiseBurst(now, {
        buf: 'pink',
        filterType: 'lowpass',
        startHz: 1100 * j,
        endHz: 180,
        dur: heavy ? 0.22 : 0.14,
        gain: heavy ? 0.3 : 0.2,
        reverbSend: 0.24,
      });
      this.triggerNoiseBurst(now + 0.01, {
        buf: 'crackle',
        filterType: 'bandpass',
        startHz: 1500 * j,
        endHz: 480,
        q: 1.0,
        dur: 0.16,
        gain: 0.18,
      });
    } else {
      // Ballistic / piercing armor strike + sharp metallic ricochet transient
      this.triggerNoiseBurst(now, {
        buf: 'white',
        filterType: 'bandpass',
        startHz: (damageType === 'piercing' ? 3200 : 2200) * j,
        endHz: 750,
        q: 1.5,
        dur: 0.075,
        gain: heavy ? 0.24 : 0.16,
      });
      if (damageType === 'piercing' || Math.random() < 0.38) {
        this.triggerFilteredTone(now + 0.008, {
          wave: 'triangle',
          startHz: (2100 + Math.random() * 900) * j,
          endHz: 980,
          dur: 0.1,
          gain: 0.09,
          filterType: 'highpass',
          filterStartHz: 1200,
          reverbSend: 0.2,
        });
      }
    }
  }

  public playBoost(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const out = this.getCleanSfxOut();
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(1200, now + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    n.connect(lp);
    lp.connect(g);
    g.connect(out);
    n.start(now);
    n.stop(now + 0.36);
  }

  public playOverboost(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const out = this.getCleanSfxOut();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.32);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.4);
    this.playBoost();
  }

  public playShotDash(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const out = this.getCleanSfxOut();

    // 1. Crisp high-pressure thruster ignition blast (bandpass noise sweep)
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    bp.Q.value = 1.1;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.28, now + 0.014);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    n.start(now);
    n.stop(now + 0.27);

    // 2. Punchy low-end impulse thump (pneumatic kick)
    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.24, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.21);

    // 3. Sharp turbine snap transient
    const snap = this.ctx.createOscillator();
    snap.type = 'sawtooth';
    snap.frequency.setValueAtTime(520, now);
    snap.frequency.exponentialRampToValueAtTime(190, now + 0.12);
    const snapFilter = this.ctx.createBiquadFilter();
    snapFilter.type = 'highpass';
    snapFilter.frequency.value = 340;
    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.11, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    snap.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(out);
    snap.start(now);
    snap.stop(now + 0.16);
  }

  public setThrusterActive(active: boolean, mode: 'dash' | 'flight' = 'dash'): void {
    if (!this.ctx || !this.noiseBuf) {
      this.thrusterActive = false;
      return;
    }
    const want = active && !this.isMuted();
    const now = this.ctx.currentTime;

    if (want && !this.thrusterGain) {
      const out = this.getCleanSfxOut();
      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = mode === 'flight' ? 920 : 680;
      filter.Q.value = 0.75;

      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuf;
      noise.loop = true;
      noise.connect(filter);
      filter.connect(gain);

      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = mode === 'flight' ? 115 : 88;
      const oscGain = this.ctx.createGain();
      oscGain.gain.value = 0.16;
      const oscLp = this.ctx.createBiquadFilter();
      oscLp.type = 'lowpass';
      oscLp.frequency.value = 260;
      osc.connect(oscLp);
      oscLp.connect(oscGain);
      oscGain.connect(gain);

      gain.connect(out);
      noise.start(now);
      osc.start(now);

      this.thrusterNoise = noise;
      this.thrusterOsc = osc;
      this.thrusterFilter = filter;
      this.thrusterGain = gain;
    }

    if (want) {
      if (!this.thrusterActive) {
        this.playBoost();
      }
      this.thrusterActive = true;
      if (this.thrusterFilter) {
        this.thrusterFilter.frequency.setTargetAtTime(mode === 'flight' ? 960 : 720, now, 0.05);
      }
      if (this.thrusterOsc) {
        this.thrusterOsc.frequency.setTargetAtTime(mode === 'flight' ? 118 : 88, now, 0.05);
      }
      if (this.thrusterGain) {
        this.thrusterGain.gain.cancelScheduledValues(now);
        this.thrusterGain.gain.setTargetAtTime(0.18, now, 0.035);
      }
    } else if (this.thrusterActive || this.thrusterGain) {
      this.thrusterActive = false;
      if (this.thrusterGain) {
        this.thrusterGain.gain.cancelScheduledValues(now);
        this.thrusterGain.gain.setTargetAtTime(0.0001, now, 0.025);
      }
    }
  }

  public playEnemyThrusterBurst(
    distance: number,
    mode: 'dash' | 'flight' = 'dash',
    heavy = false,
    isAce = false
  ): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const maxRange = isAce ? 115 : 88;
    if (distance > maxRange) return;
    const nowMs = performance.now();
    const minGap = isAce ? 95 : 135;
    if (nowMs - this.lastEnemyThrusterMs < minGap) return;
    this.lastEnemyThrusterMs = nowMs;

    const atten = Math.max(0.14, Math.pow(1 - Math.min(1, distance / maxRange), 1.32)) * (isAce ? 1.28 : 1.0);
    const now = this.ctx.currentTime;
    const out = this.getCleanSfxOut();
    const dur = mode === 'flight' ? (isAce ? 0.62 : 0.52) : heavy ? 0.44 : isAce ? 0.42 : 0.34;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 320 : isAce ? 620 : mode === 'flight' ? 560 : 440, now);
    bp.frequency.exponentialRampToValueAtTime(
      heavy ? 820 : isAce ? 1680 : mode === 'flight' ? 1360 : 1120,
      now + dur * 0.7
    );
    bp.Q.value = isAce ? 1.15 : 0.85;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(Math.min(0.24, 0.16 * atten), now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    n.connect(bp);
    bp.connect(g);
    g.connect(out);
    n.start(now);
    n.stop(now + dur + 0.03);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 64 : isAce ? 124 : mode === 'flight' ? 105 : 84, now);
    osc.frequency.exponentialRampToValueAtTime(
      heavy ? 102 : isAce ? 220 : mode === 'flight' ? 172 : 136,
      now + dur * 0.6
    );
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(Math.min(0.09, 0.05 * atten), now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(og);
    og.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  public playEnemyMeleeSlash(distance: number): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    if (distance > 75) return;
    const atten = Math.max(0.2, Math.pow(1 - Math.min(1, distance / 75), 1.15));
    const now = this.ctx.currentTime;
    const j = this.jitter(0.06);

    // Sub-bass plasma weight + Doppler heavy energy blade slash
    this.triggerSubPunch(now, 110 * j, 42, 0.2, 0.3, 0.28 * atten, 'sine', 0.22 * atten);
    this.triggerFilteredTone(now, {
      wave: 'sawtooth',
      startHz: 1120 * j,
      endHz: 190,
      dur: 0.28,
      gain: 0.22 * atten,
      filterType: 'bandpass',
      filterStartHz: 1900,
      filterEndHz: 380,
      q: 1.8,
      reverbSend: 0.28 * atten,
    });
    this.triggerNoiseBurst(now, {
      buf: 'white',
      filterType: 'bandpass',
      startHz: 3200 * j,
      endHz: 680,
      q: 1.5,
      dur: 0.24,
      gain: 0.2 * atten,
      reverbSend: 0.22 * atten,
    });
    this.triggerNoiseBurst(now + 0.015, {
      buf: 'crackle',
      filterType: 'bandpass',
      startHz: 2200,
      endHz: 700,
      q: 1.2,
      dur: 0.22,
      gain: 0.14 * atten,
    });
  }

  public playLandingThud(distance = 0, heavy = true): void {
    if (!this.ready() || !this.ctx) return;
    if (distance > 54) return;
    const nowMs = performance.now();
    if (distance > 2 && nowMs - this.lastEnemyLandMs < 130) return;
    if (distance > 2) this.lastEnemyLandMs = nowMs;

    const atten = distance <= 1 ? 1.0 : Math.max(0.14, Math.pow(1 - Math.min(1, distance / 54), 1.35));
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();

    // Sub-bass hydraulic impact thud
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 92 : 118, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 24 : 36, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime((heavy ? 0.24 : 0.16) * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.26);

    // Hydraulic hiss + metallic knee lock clank
    if (this.noiseBuf) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(heavy ? 680 : 960, now);
      bp.Q.value = 1.2;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.08 * atten, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      n.start(now);
      n.stop(now + 0.18);
    }
  }

  public playSmoke(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    n.connect(hp);
    hp.connect(g);
    g.connect(out);
    n.start(now);
    n.stop(now + 0.68);
  }

  public playAlarm(freq = 780): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playPickup(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    [520, 780].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      g.gain.setValueAtTime(0.11, now + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.12);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.13);
    });
  }

  public playEject(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    n.connect(lp);
    lp.connect(g);
    g.connect(out);
    n.start(now);
    n.stop(now + 0.6);
    this.playAlarm(920);
    this.playSubPulse(42, now + 0.05, 0.7, 0.22, true);
  }

  public playExtractionSiren(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.linearRampToValueAtTime(620, now + 0.45);
    osc.frequency.linearRampToValueAtTime(340, now + 0.9);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.96);
  }

  public playUiClick(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this.getSfxOut();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.04);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  private async loadVoiceClips(): Promise<void> {
    if (!this.ctx || this.voicesLoading) return;
    this.voicesLoading = true;
    const genders: PilotGender[] = ['male', 'female'];
    const kinds: EnemyRadioVoiceKind[] = ['death', 'eject', 'pilot_death', 'panic', 'taunt'];
    let failedCount = 0;
    let loadedCount = 0;
    const decodePool = async (gender: PilotGender, kind: EnemyRadioVoiceKind) => {
      const entries = ENEMY_RADIO_VOICES_BY_GENDER[gender][kind];
      const target: Array<AudioBuffer | null> = new Array(entries.length).fill(null);
      this.radioVoiceBufs[gender][kind] = target;
      await Promise.all(
        entries.map(async (entry, idx) => {
          if (!this.ctx) return;
          try {
            const resp = await fetch(entry.url);
            if (!resp.ok) {
              failedCount += 1;
              return;
            }
            const arr = await resp.arrayBuffer();
            const buf = await this.ctx.decodeAudioData(arr);
            target[idx] = buf;
            loadedCount += 1;
          } catch {
            failedCount += 1;
          }
        })
      );
    };
    await Promise.all(genders.flatMap((g) => kinds.map((k) => decodePool(g, k))));
    if (failedCount > 0) {
      debugLog('WARN', `敵無線ボイス読込: 成功${loadedCount}件 / 失敗${failedCount}件`);
    }
  }

  private pickNextRadioVoiceIndex(kind: EnemyRadioVoiceKind, gender: PilotGender): number {
    const entries = ENEMY_RADIO_VOICES_BY_GENDER[gender][kind];
    const count = entries.length;
    if (count <= 1) return 0;

    let bag = this.radioVoiceBags[gender][kind];
    if (bag.length === 0) {
      bag = Array.from({ length: count }, (_, i) => i);
      // Fisher-Yates shuffle
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      // Anti-repeat across bag boundary so the exact same voice never plays twice in a row
      const lastIdx = this.lastRadioVoiceIdx[gender][kind];
      if (lastIdx >= 0 && bag[0] === lastIdx) {
        const swapIdx = 1 + Math.floor(Math.random() * (bag.length - 1));
        const tmp = bag[0];
        bag[0] = bag[swapIdx];
        bag[swapIdx] = tmp;
      }
      this.radioVoiceBags[gender][kind] = bag;
    }

    const picked = bag.shift()!;
    this.lastRadioVoiceIdx[gender][kind] = picked;
    return picked;
  }

  public playRadioVoice(kind: EnemyRadioVoiceKind, gender: PilotGender = 'male'): EnemyRadioVoiceEntry {
    const entries = ENEMY_RADIO_VOICES_BY_GENDER[gender][kind];
    const idx = this.pickNextRadioVoiceIndex(kind, gender);
    const entry = entries[idx] ?? entries[0];

    if (!this.ready() || !this.ctx) return entry;
    // Never talk over active character radio/cutscene voices
    if (this.voiceDuckingActive) return entry;
    const nowMs = performance.now();
    // Prevent overlapping enemy intercepted chatter spam during hectic battles
    if (nowMs - this.lastVoiceMs < 3800) return entry;
    this.lastVoiceMs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getSfxOut();

    // Short radio static squelch burst on entry
    if (this.noiseBuf) {
      const sq = ctx.createBufferSource();
      sq.buffer = this.noiseBuf;
      const sqBp = ctx.createBiquadFilter();
      sqBp.type = 'bandpass';
      sqBp.frequency.value = gender === 'female' ? 2300 : 2100;
      sqBp.Q.value = 1.6;
      const sqGain = ctx.createGain();
      sqGain.gain.setValueAtTime(0.12, now);
      sqGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      sq.connect(sqBp);
      sqBp.connect(sqGain);
      sqGain.connect(out);
      sq.start(now);
      sq.stop(now + 0.13);
    }

    const bufs = this.radioVoiceBufs[gender][kind];
    const buf = bufs[idx] ?? bufs.find((b): b is AudioBuffer => b !== null);
    if (!buf) return entry;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    // Subtle pitch variation for distinct soldiers
    src.playbackRate.value = 0.97 + Math.random() * 0.06;

    // Gritty military radio bandpass + subtle overdrive (tuned slightly higher for female voice clarity)
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = gender === 'female' ? 380 : 420;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = gender === 'female' ? 1680 : 1480;
    bp.Q.value = gender === 'female' ? 1.05 : 1.15;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.68, now + 0.04);
    g.gain.setValueAtTime(0.68, now + Math.max(0.15, buf.duration - 0.18));
    g.gain.exponentialRampToValueAtTime(0.001, now + buf.duration + 0.04);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now + 0.04);
    return entry;
  }

  public playPlayerHitImpact(
    intensity: number,
    damageType: string,
    isPilot = false,
    opts?: PlayerHitAudioOpts
  ): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.32, Math.min(1.0, intensity));
    const j = this.jitter(0.07);

    if (isPilot) {
      // On-foot pilot hit: sharp visceral chest/vest thud + breathless shock transient + brief tension ring
      this.triggerSubPunch(now, 128 * j, 32, 0.09, 0.22, 0.48 * clamped, 'sine', 0.14);
      this.triggerNoiseBurst(now, {
        buf: 'pink',
        filterType: 'lowpass',
        startHz: 1180 * j,
        endHz: 190,
        dur: 0.18,
        gain: 0.34 * clamped,
        reverbSend: 0.14,
      });
      this.triggerNoiseBurst(now + 0.005, {
        buf: 'white',
        filterType: 'bandpass',
        startHz: 2100 * j,
        endHz: 680,
        q: 1.3,
        dur: 0.09,
        gain: 0.2 * clamped,
      });
      // Subtle brief shock ring (ear-ringing feel on near-lethal flesh/vest hit)
      const ring = this.ctx.createOscillator();
      const rg = this.ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(2480 * j, now + 0.02);
      ring.frequency.exponentialRampToValueAtTime(1920, now + 0.42);
      rg.gain.setValueAtTime(0.0001, now);
      rg.gain.linearRampToValueAtTime(0.042 * clamped, now + 0.04);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      ring.connect(rg);
      rg.connect(this.getCleanSfxOut());
      ring.start(now + 0.01);
      ring.stop(now + 0.48);

      if (this.audioMode === 'enhanced') {
        this.playEnhancedPlayerHitLayer(clamped, damageType, true, opts);
      }
      return;
    }

    // 1. Heavy cockpit hull thud (deep sub-bass reverberation inside steel chassis)
    this.triggerSubPunch(
      now,
      (damageType === 'explosive' ? 98 : 138) * j,
      19,
      0.18 * clamped + 0.07,
      0.35 * clamped + 0.12,
      0.56 * clamped,
      'sine',
      0.34 * clamped
    );

    // 2. Multi-partial armored hull clang / dent resonance
    this.triggerMetallicClang(
      now,
      (damageType === 'laser' ? 860 : damageType === 'blunt' ? 255 : 395) * j,
      0.26 * clamped + 0.09,
      0.3 * clamped,
      {
        ratios: [1.0, 1.43, 2.17, 3.05],
        filterHz: damageType === 'laser' ? 2050 : 1020,
        q: 2.5,
        pitchDrop: 0.76,
        reverbSend: 0.3 * clamped,
      }
    );

    // 3. Heavy armor crunch / blast wash + sparks crackle
    this.triggerNoiseBurst(now, {
      buf: 'pink',
      filterType: 'lowpass',
      startHz: (damageType === 'explosive' ? 920 : 1450) * j,
      endHz: 145,
      dur: 0.27 * clamped + 0.08,
      gain: 0.38 * clamped,
      reverbSend: 0.26 * clamped,
    });
    this.triggerNoiseBurst(now + 0.01, {
      buf: 'crackle',
      filterType: 'bandpass',
      startHz: damageType === 'laser' ? 3000 : 1800,
      endHz: 500,
      q: 1.1,
      dur: 0.24 * clamped + 0.06,
      gain: 0.26 * clamped,
    });

    if (this.audioMode === 'enhanced') {
      this.playEnhancedPlayerHitLayer(clamped, damageType, false, opts);
    }
  }

  public playPartCriticalAlarm(): void {
    if (!this.ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getSfxOut();
    // Urgent cockpit 3-pulse warning klaxon
    [0, 0.13, 0.26].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 2 ? 1040 : 860, now + offset);
      g.gain.setValueAtTime(0.11, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.095);
      osc.connect(g);
      g.connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.11);
    });
  }

  public playDefeatSequence(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getSfxOut();

    // Catastrophic boom
    this.playExplosion();
    this.playSubPulse(34, now, 1.15, 0.32, true);

    // Descending CRT / reactor power-down whine
    const whine = ctx.createOscillator();
    const wg = ctx.createGain();
    whine.type = 'sawtooth';
    whine.frequency.setValueAtTime(680, now + 0.12);
    whine.frequency.exponentialRampToValueAtTime(38, now + 1.15);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, now + 0.12);
    lp.frequency.exponentialRampToValueAtTime(160, now + 1.15);
    wg.gain.setValueAtTime(0.16, now + 0.12);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    whine.connect(lp);
    lp.connect(wg);
    wg.connect(out);
    whine.start(now + 0.12);
    whine.stop(now + 1.24);

    // Static snow wash
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600;
    bp.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now + 0.2);
    ng.gain.linearRampToValueAtTime(0.18, now + 0.55);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    n.start(now + 0.2);
    n.stop(now + 1.3);
  }

  public setVoiceDucking(active: boolean): void {
    this.voiceDuckingActive = active;
    this.applyBgmDucking(0.14);
  }

  public playRadioSquelch(kind: 'open' | 'close' | 'blip', pitchMult = 1.0): void {
    if (!this.ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getSfxOut();
    const pm = Math.max(0.65, Math.min(1.6, pitchMult));

    // Short filtered radio static burst
    if (this.noiseBuf) {
      const dur = kind === 'blip' ? 0.045 : kind === 'open' ? 0.085 : 0.07;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (kind === 'close' ? 1750 : 2350) * pm;
      bp.Q.value = 2.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(kind === 'blip' ? 0.045 : 0.09, now);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      n.start(now);
      n.stop(now + dur + 0.01);
    }

    // Crisp military comm chirp / roger tone
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = kind === 'blip' ? 'triangle' : 'sine';
    if (kind === 'open') {
      osc.frequency.setValueAtTime(1180 * pm, now);
      osc.frequency.exponentialRampToValueAtTime(1640 * pm, now + 0.045);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (kind === 'close') {
      osc.frequency.setValueAtTime(1320 * pm, now);
      osc.frequency.exponentialRampToValueAtTime(840 * pm, now + 0.055);
      g.gain.setValueAtTime(0.048, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.068);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.075);
    } else {
      osc.frequency.setValueAtTime(920 * pm, now);
      g.gain.setValueAtTime(0.032, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.048);
    }
  }

  public playSkillSalvo(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    // Mechanical pod unlock + rapid staggered heavy micro-missile launch whooshes
    this.triggerMetallicClang(now, 540, 0.12, 0.18, {
      ratios: [1.0, 1.5, 2.24],
      filterHz: 1450,
      q: 2.5,
      reverbSend: 0.24,
    });
    for (let i = 0; i < 6; i++) {
      const t = now + 0.02 + i * 0.048;
      this.triggerSubPunch(t, 165 + i * 12, 34, 0.09, 0.18, 0.34, 'sine', 0.22);
      this.triggerNoiseBurst(t, {
        buf: 'pink',
        filterType: 'bandpass',
        startHz: 520 + i * 110,
        endHz: 2150,
        q: 1.25,
        attack: 0.018,
        dur: 0.24,
        gain: 0.28,
        reverbSend: 0.28,
      });
      this.triggerNoiseBurst(t + 0.015, {
        buf: 'crackle',
        filterType: 'highpass',
        startHz: 1500,
        dur: 0.18,
        gain: 0.14,
      });
    }
  }

  public playSkillHyperBeam(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    // 1. Seismic plasma cannon core drop
    this.triggerSubPunch(now, 150, 20, 0.36, 0.82, 0.62, 'sine', 0.48);
    // 2. Massive detuned plasma roar
    this.triggerFilteredTone(now, {
      wave: 'sawtooth',
      startHz: 440,
      endHz: 62,
      dur: 0.78,
      gain: 0.32,
      filterType: 'lowpass',
      filterStartHz: 5200,
      filterEndHz: 320,
      q: 1.6,
      reverbSend: 0.48,
    });
    this.triggerFilteredTone(now, {
      wave: 'square',
      startHz: 880,
      endHz: 124,
      dur: 0.72,
      gain: 0.2,
      filterType: 'bandpass',
      filterStartHz: 2800,
      filterEndHz: 420,
      q: 2.2,
      reverbSend: 0.38,
    });
    // 3. Ionized blast roar + electric arc crackle
    this.triggerNoiseBurst(now, {
      buf: 'pink',
      filterType: 'bandpass',
      startHz: 1850,
      endHz: 280,
      q: 0.75,
      dur: 0.76,
      gain: 0.38,
      reverbSend: 0.44,
    });
    this.triggerNoiseBurst(now, {
      buf: 'crackle',
      filterType: 'highpass',
      startHz: 1400,
      dur: 0.68,
      gain: 0.28,
      reverbSend: 0.34,
    });
  }

  public playSkillBladeTempest(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    // Dual heavy screaming energy-blade vortex slashes with sub-bass surge
    [0, 0.1].forEach((offset, idx) => {
      const t = now + offset;
      this.triggerSubPunch(t, idx === 0 ? 128 : 148, 32, 0.18, 0.36, 0.44, 'sine', 0.34);
      this.triggerFilteredTone(t, {
        wave: 'sawtooth',
        startHz: idx === 0 ? 1240 : 1580,
        endHz: 140,
        dur: 0.38,
        gain: 0.28,
        filterType: 'bandpass',
        filterStartHz: 2100,
        filterEndHz: 340,
        q: 1.9,
        reverbSend: 0.42,
      });
      this.triggerMetallicClang(t, idx === 0 ? 520 : 660, 0.22, 0.2, {
        ratios: [1.0, 1.48, 2.26],
        filterHz: 1700,
        q: 2.8,
        reverbSend: 0.32,
      });
    });
    this.triggerNoiseBurst(now, {
      buf: 'white',
      filterType: 'bandpass',
      startHz: 3800,
      endHz: 680,
      q: 1.2,
      dur: 0.44,
      gain: 0.3,
      reverbSend: 0.38,
    });
    this.triggerNoiseBurst(now + 0.02, {
      buf: 'crackle',
      filterType: 'highpass',
      startHz: 1800,
      dur: 0.4,
      gain: 0.24,
    });
  }

  public playSkillEmp(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    // Massive electromagnetic bass drop + collapsing transformer hum + high-voltage arc discharge
    this.triggerSubPunch(now, 210, 20, 0.34, 0.78, 0.62, 'sine', 0.46);
    this.triggerFilteredTone(now, {
      wave: 'sawtooth',
      startHz: 1260,
      endHz: 85,
      dur: 0.56,
      gain: 0.24,
      filterType: 'bandpass',
      filterStartHz: 2400,
      filterEndHz: 260,
      q: 3.0,
      reverbSend: 0.44,
    });
    this.triggerNoiseBurst(now, {
      buf: 'crackle',
      filterType: 'bandpass',
      startHz: 3400,
      endHz: 650,
      q: 1.3,
      dur: 0.52,
      gain: 0.32,
      reverbSend: 0.4,
    });
    this.triggerNoiseBurst(now, {
      buf: 'pink',
      filterType: 'lowpass',
      startHz: 950,
      endHz: 90,
      dur: 0.64,
      gain: 0.36,
      reverbSend: 0.38,
    });
  }

  public playSkillOverdrive(): void {
    if (!this.ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getSfxOut();
    // Rising turbine spool-up + tactical harmonic lock
    const turbine = ctx.createOscillator();
    turbine.type = 'sawtooth';
    turbine.frequency.setValueAtTime(140, now);
    turbine.frequency.exponentialRampToValueAtTime(880, now + 0.45);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(600, now);
    lp.frequency.exponentialRampToValueAtTime(3200, now + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.02, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    turbine.connect(lp);
    lp.connect(g);
    g.connect(out);
    turbine.start(now);
    turbine.stop(now + 0.55);

    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const t = now + 0.1 + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.11, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(og);
      og.connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playSkillReady(): void {
    if (!this.ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getSfxOut();
    [740, 1108.73].forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  // =========================================================================
  // ENHANCED IMPACT AMBIENCE & SITUATIONAL ALERT SUITE
  // Preserves all standard BGM/SFX when audioMode === 'standard' and layers
  // rich cockpit/pilot impact acoustics & tactical warnings in 'enhanced' mode.
  // =========================================================================

  private getAlertOut(): AudioNode {
    return this.alertBus ?? this.sfxCleanBus ?? this.masterComp ?? this.ctx!.destination;
  }

  private getCockpitAmbOut(): AudioNode {
    return this.cockpitAmbBus ?? this.sfxCleanBus ?? this.masterComp ?? this.ctx!.destination;
  }

  private canPlayCooldown(key: string, minMs: number): boolean {
    const nowMs = performance.now();
    const last = this.cooldowns.get(key) ?? -1e9;
    if (nowMs - last < minMs) return false;
    this.cooldowns.set(key, nowMs);
    return true;
  }

  private applyBgmDucking(tau = 0.14): void {
    if (!this.ctx || !this.bgmBus || !this.synthBus) return;
    const now = this.ctx.currentTime;
    const impactFactor =
      this.audioMode === 'enhanced' && this.impactDuckTimer > 0
        ? Math.max(0.42, 1 - this.impactDuckDepth)
        : 1.0;
    const bgmBase = this.voiceDuckingActive ? 0.36 : 0.85;
    const synthBase = this.voiceDuckingActive ? 0.28 : 0.65;

    this.bgmBus.gain.cancelScheduledValues(now);
    this.synthBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setTargetAtTime(bgmBase * impactFactor, now, tau);
    this.synthBus.gain.setTargetAtTime(synthBase * impactFactor, now, tau);

    if (this.alertBus) {
      const alertGain = this.voiceDuckingActive ? 0.52 : 0.85;
      this.alertBus.gain.cancelScheduledValues(now);
      this.alertBus.gain.setTargetAtTime(alertGain, now, 0.12);
    }
  }

  private triggerConcussion(strength: number, durationSec: number): void {
    if (this.audioMode !== 'enhanced') return;
    const s = Math.max(0.15, Math.min(1.0, strength));
    this.concussionStrength = Math.max(this.concussionStrength, s);
    this.concussionDuration = Math.max(this.concussionDuration, durationSec);
    this.concussionTimer = Math.max(this.concussionTimer, durationSec);
    this.impactDuckDepth = Math.max(this.impactDuckDepth, 0.22 + s * 0.28);
    this.impactDuckTimer = Math.max(this.impactDuckTimer, durationSec * 0.85);
    this.applyBgmDucking(0.05);
    this.updateDynamicFilter();
  }

  public resetCombatAudioState(): void {
    this.impactDuckTimer = 0;
    this.impactDuckDepth = 0;
    this.concussionTimer = 0;
    this.concussionStrength = 0;
    this.rapidHitCount = 0;
    this.coreCautionTimer = 0;
    this.sensorGlitchTimer = 0;
    this.legWarningTimer = 0;
    this.heatCautionTimer = 0;
    this.missileWarnTimer = 0;
    this.pilotHeartbeatTimer = 0;
    this.pilotBreathTimer = 0;
    this.applyBgmDucking(0.18);
    this.updateDynamicFilter();
  }

  public updateCombatAudioState(t: CombatAudioTelemetry, dt: number): void {
    if (!this.ctx) return;

    // Smoothly decay impact ducking & blast concussion overpressure
    const hadConcussion = this.concussionTimer > 0 || this.impactDuckTimer > 0;
    if (this.concussionTimer > 0) {
      this.concussionTimer = Math.max(0, this.concussionTimer - dt);
      if (this.concussionTimer <= 0) {
        this.concussionStrength = 0;
      }
      this.updateDynamicFilter();
    }
    if (this.impactDuckTimer > 0) {
      this.impactDuckTimer = Math.max(0, this.impactDuckTimer - dt);
      if (this.impactDuckTimer <= 0) {
        this.impactDuckDepth = 0;
        this.applyBgmDucking(0.24);
      }
    } else if (hadConcussion && this.concussionTimer <= 0) {
      this.applyBgmDucking(0.24);
    }

    if (this.audioMode !== 'enhanced' || this.muted || !this.ready() || !t.active || !t.alive) {
      return;
    }

    // 1. On-foot injured pilot ambience (heartbeat & labored breathing)
    if (t.onFoot) {
      if (t.pilotHp <= 58) {
        const urgency = Math.max(0, Math.min(1, (58 - t.pilotHp) / 48));
        this.pilotHeartbeatTimer -= dt;
        if (this.pilotHeartbeatTimer <= 0) {
          this.pilotHeartbeatTimer = 1.25 - urgency * 0.42;
          this.triggerHeartbeatPulse(0.45 + urgency * 0.48);
        }
        this.pilotBreathTimer -= dt;
        if (this.pilotBreathTimer <= 0) {
          this.pilotBreathTimer = 3.6 - urgency * 1.15;
          this.triggerPilotBreath('labored', 0.42 + urgency * 0.42);
        }
      } else {
        this.pilotHeartbeatTimer = Math.min(this.pilotHeartbeatTimer, 0.25);
        this.pilotBreathTimer = Math.min(this.pilotBreathTimer, 0.4);
      }
    } else if (t.armor) {
      // 2. Core critical emergency master-caution double beep (torso < 28%)
      if (t.armor.torso > 0 && t.armor.torso < 28) {
        const severe = t.armor.torso < 14;
        this.coreCautionTimer -= dt;
        if (this.coreCautionTimer <= 0) {
          this.coreCautionTimer = severe ? 1.55 : 2.25;
          this.triggerCoreCautionBeep(severe);
        }
      } else {
        this.coreCautionTimer = 0.2;
      }

      // 3. Head sensor damage electronic interference & signal dropout noise
      if (t.armor.head < 52) {
        const sev = Math.max(0.2, Math.min(1.0, (52 - t.armor.head) / 52));
        this.sensorGlitchTimer -= dt;
        if (this.sensorGlitchTimer <= 0) {
          this.sensorGlitchTimer = (5.4 - sev * 2.4) * (0.8 + Math.random() * 0.45);
          this.triggerSensorGlitchNoise(sev);
        }
      } else {
        this.sensorGlitchTimer = 1.2;
      }

      // 4. Leg actuator damage hydraulic warning groan while moving
      if (t.armor.legs < 35 && t.moving) {
        const sev = Math.max(0.25, Math.min(1.0, (35 - t.armor.legs) / 35));
        this.legWarningTimer -= dt;
        if (this.legWarningTimer <= 0) {
          this.legWarningTimer = 3.4 - sev * 1.15;
          this.triggerLegHydraulicGroan(sev);
        }
      } else {
        this.legWarningTimer = Math.min(this.legWarningTimer, 0.6);
      }

      // 5. High heat caution tick before full overheat
      const heatRatio = t.overheatLimit > 0 ? t.heat / t.overheatLimit : 0;
      if (heatRatio >= 0.82 && heatRatio < 1.0) {
        this.heatCautionTimer -= dt;
        if (this.heatCautionTimer <= 0) {
          this.heatCautionTimer = 1.45 - Math.min(0.55, (heatRatio - 0.82) * 3.0);
          this.playOverheatWarning(false);
        }
      } else {
        this.heatCautionTimer = 0.35;
      }
    }

    // 6. Incoming enemy missile proximity RWR warning
    if (t.closestMissileDist !== null && t.closestMissileDist < 78) {
      const proximity = Math.max(0, Math.min(1, 1 - t.closestMissileDist / 78));
      this.missileWarnTimer -= dt;
      if (this.missileWarnTimer <= 0) {
        this.missileWarnTimer = Math.max(0.24, 0.72 - proximity * 0.46);
        this.playLockOnAlert('missile', proximity);
      }
    } else {
      this.missileWarnTimer = 0.08;
    }

    // 7. Enemy sniper / ace lock-on RWR warning
    if (t.lockedOnByEnemy) {
      this.playLockOnAlert('lock', 0.75);
    }
  }

  private playEnhancedPlayerHitLayer(
    clamped: number,
    damageType: string,
    isPilot: boolean,
    opts?: PlayerHitAudioOpts
  ): void {
    if (!this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPlayerHitMs < 360) {
      this.rapidHitCount = Math.min(6, this.rapidHitCount + 1);
    } else {
      this.rapidHitCount = 0;
    }
    this.lastPlayerHitMs = nowMs;

    // Gentle rapid-hit attenuation so sustained enemy fire stays punchy and never harsh
    const rapidScale = Math.max(0.45, 1 - this.rapidHitCount * 0.11);
    const scaled = clamped * rapidScale;

    if (isPilot) {
      // Tactical gear rattle + immediate gasp + heartbeat spike + brief shock pressure dip
      if (this.canPlayCooldown('pilot_hit_amb', 260)) {
        this.triggerPilotBreath('gasp', Math.min(1, 0.65 + scaled * 0.35));
        this.triggerHeartbeatPulse(Math.min(1, 0.7 + scaled * 0.3));
        this.triggerConcussion(0.48 * scaled, 0.6);
      }
      return;
    }

    const wKind = opts?.weaponKind ?? '';
    const isExplosive = damageType === 'explosive' || wKind === 'explosion' || wKind === 'missile' || wKind === 'rocket' || wKind === 'grenade' || wKind === 'mine';
    const isLaser = damageType === 'laser' || wKind === 'beam' || wKind === 'rail' || wKind === 'plasma';
    const isMelee = damageType === 'blunt' || wKind === 'melee';

    // 1. Cockpit interior metallic resonance tailored to damage attribute
    if (this.canPlayCooldown('cockpit_res', 170)) {
      this.triggerCockpitResonance(scaled, isExplosive ? 'explosive' : isLaser ? 'laser' : isMelee ? 'blunt' : damageType, wKind);
    }

    // 2. Heavy armor plate stress groan / structural creak
    if ((scaled >= 0.44 || isExplosive || isMelee) && this.canPlayCooldown('armor_creak', 560)) {
      this.triggerArmorCreak(Math.min(1, scaled * (isMelee || isExplosive ? 1.15 : 0.92)), damageType);
    }

    // 3. Electrical sparks / short-circuit crackle (バチバチ音)
    if ((isLaser || scaled >= 0.52 || opts?.part === 'head') && this.canPlayCooldown('elec_short', 430)) {
      this.triggerElectricalShort(Math.min(1, scaled * (isLaser ? 1.18 : 0.9)), damageType);
    }

    // 4. Blast overpressure, low-frequency pressure throb, & subtle post-blast tinnitus
    if ((isExplosive && clamped >= 0.45) || clamped >= 0.76) {
      if (this.canPlayCooldown('blast_pressure', 1850)) {
        this.triggerBlastOverpressure(Math.min(1, clamped * (isExplosive ? 1.05 : 0.85)));
      } else {
        // Still apply brief non-stacking BGM duck on subsequent heavy blasts
        this.triggerConcussion(0.35 * scaled, 0.45);
      }
    } else if (scaled >= 0.55) {
      // Subtle brief impact ducking to let cockpit resonance breathe
      this.impactDuckDepth = Math.max(this.impactDuckDepth, 0.16 * scaled);
      this.impactDuckTimer = Math.max(this.impactDuckTimer, 0.28);
      this.applyBgmDucking(0.04);
    }
  }

  private triggerCockpitResonance(intensity: number, damageType: string, weaponKind?: string): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getCockpitAmbOut();
    const j = this.jitter(0.06);

    // Enclosed steel cockpit cavity modes + attribute-specific signature
    const modes =
      damageType === 'laser'
        ? [1340, 2120, 3180]
        : damageType === 'explosive'
        ? [118, 224, 385]
        : damageType === 'blunt'
        ? [168, 305, 515]
        : [420, 890, 1620]; // ballistic / piercing spall ring

    const dur = damageType === 'explosive' ? 0.52 : damageType === 'blunt' ? 0.46 : 0.34;
    const baseGain = (damageType === 'explosive' ? 0.14 : 0.115) * intensity;

    modes.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      const f0 = hz * j;
      osc.frequency.setValueAtTime(f0, now + 0.008);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, f0 * (damageType === 'laser' ? 0.72 : 0.88)), now + dur);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f0;
      bp.Q.value = damageType === 'explosive' ? 3.2 : 5.5;

      const g = ctx.createGain();
      const peak = baseGain / (1 + idx * 0.65);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur * (1 - idx * 0.14));

      osc.connect(bp);
      bp.connect(g);
      g.connect(out);
      this.sendToRoom(g, 0.38 * intensity);
      osc.start(now + 0.006);
      osc.stop(now + dur + 0.04);
    });

    // Extra attribute texture: thermal sizzle for laser, hydraulic jolt for melee, spall ping for sniper/ballistic
    if (damageType === 'laser' && this.noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(4200 * j, now + 0.02);
      hp.frequency.exponentialRampToValueAtTime(1600, now + 0.36);
      hp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now + 0.015);
      ng.gain.linearRampToValueAtTime(0.11 * intensity, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(out);
      n.start(now + 0.015, Math.random() * 0.4, 0.4);
    } else if ((damageType === 'ballistic' || weaponKind === 'sniper') && this.crackleBuf) {
      // Crisp ricochet / interior spall ping
      const ping = ctx.createOscillator();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(2780 * j, now + 0.015);
      ping.frequency.exponentialRampToValueAtTime(1420 * j, now + 0.16);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.0001, now + 0.012);
      pg.gain.linearRampToValueAtTime(0.055 * intensity, now + 0.02);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      ping.connect(pg);
      pg.connect(out);
      this.sendToRoom(pg, 0.25);
      ping.start(now + 0.012);
      ping.stop(now + 0.19);
    }
  }

  private triggerArmorCreak(intensity: number, damageType: string): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.055; // Slight structural delay after initial impact
    const out = this.getCockpitAmbOut();
    const j = this.jitter(0.08);
    const dur = 0.46 + intensity * 0.32;

    // Two detuned sawtooth/triangle voices through a sweeping resonant filter = stressed steel groaning
    const baseHz = (damageType === 'blunt' ? 86 : 112) * j;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480 * j, now);
    bp.frequency.exponentialRampToValueAtTime(190, now + dur);
    bp.Q.value = 4.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11 * intensity, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    bp.connect(g);
    g.connect(out);
    this.sendToRoom(g, 0.28 * intensity);

    [1.0, 1.51].forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(baseHz * ratio, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(36, baseHz * ratio * 0.64), now + dur);
      const pg = ctx.createGain();
      pg.gain.value = idx === 0 ? 0.65 : 0.45;
      osc.connect(pg);
      pg.connect(bp);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    });
  }

  private triggerElectricalShort(intensity: number, damageType: string): void {
    if (!this.ctx || !this.crackleBuf) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getCockpitAmbOut();
    const pulses = damageType === 'laser' ? 4 : 3;

    // Staggered micro electrical arc bursts (バチバチ音)
    for (let i = 0; i < pulses; i++) {
      const t = now + 0.03 + i * (0.065 + Math.random() * 0.075);
      const dur = 0.045 + Math.random() * 0.05;
      const src = ctx.createBufferSource();
      src.buffer = this.crackleBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800 + Math.random() * 3200, t);
      bp.Q.value = 2.4;

      const g = ctx.createGain();
      const peak = (0.14 - i * 0.02) * intensity;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.02, peak), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t, Math.random() * Math.max(0.05, this.crackleBuf.duration - 0.15), dur + 0.02);

      // Tiny sharp spark snap harmonic
      if (i < 2) {
        const arc = ctx.createOscillator();
        arc.type = 'sawtooth';
        arc.frequency.setValueAtTime(1900 + Math.random() * 1400, t);
        arc.frequency.exponentialRampToValueAtTime(520, t + 0.028);
        const ag = ctx.createGain();
        ag.gain.setValueAtTime(0.035 * intensity, t);
        ag.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
        arc.connect(ag);
        ag.connect(out);
        arc.start(t);
        arc.stop(t + 0.038);
      }
    }
  }

  private triggerBlastOverpressure(intensity: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getCockpitAmbOut();

    // 1. Temporary concussive low-pass muffle & BGM ducking
    this.triggerConcussion(0.75 * intensity, 0.95 + intensity * 0.55);

    // 2. Low-frequency cabin overpressure throb (低音圧迫感)
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(48, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.72);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.045);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.82);

    // 3. Subtle, non-fatiguing post-blast ear-ringing (耳鳴り)
    const ring = ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(3420 * this.jitter(0.03), now + 0.04);
    ring.frequency.exponentialRampToValueAtTime(3180, now + 1.35);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, now + 0.03);
    rg.gain.linearRampToValueAtTime(0.024 * intensity, now + 0.14);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
    ring.connect(rg);
    rg.connect(out);
    ring.start(now + 0.03);
    ring.stop(now + 1.44);
  }

  private triggerHeartbeatPulse(intensity: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getCockpitAmbOut();

    // Lub-dub physiological heartbeat (58Hz -> 34Hz, then 50Hz -> 30Hz)
    [
      { offset: 0, startHz: 62, endHz: 32, gain: 0.22 * intensity },
      { offset: 0.19, startHz: 52, endHz: 29, gain: 0.16 * intensity },
    ].forEach((b) => {
      const t = now + b.offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(b.startHz, t);
      osc.frequency.exponentialRampToValueAtTime(b.endHz, t + 0.13);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 140;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(b.gain, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  private triggerPilotBreath(kind: 'gasp' | 'labored', intensity: number): void {
    if (!this.ctx || !this.pinkNoiseBuf) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getCockpitAmbOut();

    const makePhase = (delay: number, startHz: number, endHz: number, dur: number, peak: number) => {
      const t = now + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuf!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(startHz, t);
      bp.frequency.exponentialRampToValueAtTime(endHz, t + dur);
      bp.Q.value = 2.1;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + dur * 0.28);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t, Math.random() * Math.max(0.05, this.pinkNoiseBuf!.duration - dur - 0.1), dur + 0.03);
    };

    if (kind === 'gasp') {
      // Sharp involuntary inhale + ragged exhale
      makePhase(0.04, 520, 1120, 0.18, 0.13 * intensity);
      makePhase(0.28, 760, 340, 0.34, 0.1 * intensity);
    } else {
      // Heavy injured breathing inside helmet/vest
      makePhase(0.0, 480, 820, 0.42, 0.065 * intensity);
      makePhase(0.48, 680, 310, 0.56, 0.058 * intensity);
    }
  }

  public playPartDamageAlert(part: keyof ArmorParts, destroyed: boolean): void {
    if (this.audioMode !== 'enhanced' || !this.ready() || !this.ctx) return;
    if (!this.canPlayCooldown(`part_alert_${part}`, 900)) return;

    if (part === 'head') {
      this.triggerSensorGlitchNoise(destroyed ? 1.0 : 0.78);
    } else if (part === 'legs') {
      this.triggerLegHydraulicGroan(destroyed ? 1.0 : 0.8);
      this.triggerDriveWarningKlaxon(destroyed);
    } else if (part === 'arms') {
      this.triggerArmActuatorFault(destroyed);
    } else {
      this.triggerCoreCautionBeep(true);
    }
  }

  private triggerSensorGlitchNoise(severity: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getAlertOut();
    const s = Math.max(0.25, Math.min(1.0, severity));

    // Digital telemetry dropout chirp + short FM warble
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    carrier.type = 'square';
    mod.type = 'sawtooth';
    carrier.frequency.setValueAtTime(1680, now);
    carrier.frequency.setValueAtTime(1120, now + 0.045);
    carrier.frequency.setValueAtTime(2040, now + 0.09);
    mod.frequency.setValueAtTime(48 + s * 65, now);
    modGain.gain.setValueAtTime(220 * s, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 2.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055 * s, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(bp);
    bp.connect(g);
    g.connect(out);
    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 0.18);
    mod.stop(now + 0.18);

    // Subtle CRT static burst
    if (this.crackleBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.crackleBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 3100;
      hp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.075 * s, now + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(out);
      n.start(now, Math.random() * 0.4, 0.17);
    }
  }

  private triggerDriveWarningKlaxon(destroyed: boolean): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getAlertOut();
    // Low mechanical drivetrain warning: descending dual tone
    const steps = destroyed ? [460, 340, 260] : [440, 320];
    steps.forEach((hz, idx) => {
      const t = now + idx * 0.11;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, t);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  }

  private triggerLegHydraulicGroan(severity: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getCockpitAmbOut();
    const s = Math.max(0.25, Math.min(1.0, severity));

    // Damaged servo whine + hydraulic pressure hiss
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(215, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.28);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    bp.Q.value = 3.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.068 * s, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(bp);
    bp.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.33);

    if (this.noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2200;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now + 0.03);
      ng.gain.linearRampToValueAtTime(0.042 * s, now + 0.07);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(out);
      n.start(now + 0.03, Math.random() * 0.3, 0.26);
    }
  }

  private triggerArmActuatorFault(destroyed: boolean): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getAlertOut();
    const freqs = destroyed ? [760, 520, 390] : [720, 540];
    freqs.forEach((hz, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  private triggerCoreCautionBeep(urgent: boolean): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getAlertOut();
    // Classic cockpit master-caution double-beep (distinct pitch, gentle volume)
    const freqs = urgent ? [1040, 1380] : [940, 1180];
    freqs.forEach((hz, idx) => {
      const t = now + idx * 0.115;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(urgent ? 0.072 : 0.052, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.088);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  public playOverheatWarning(critical: boolean): void {
    if (this.audioMode !== 'enhanced' || !this.ready() || !this.ctx) return;
    if (!this.canPlayCooldown(critical ? 'overheat_crit' : 'overheat_caut', critical ? 1800 : 1000)) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getAlertOut();

    if (!critical) {
      // Soft high-heat caution tick
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.09);
      return;
    }

    // Full overheat: pressurized steam/coolant vent hiss + rising thermal alarm
    if (this.noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900, now);
      bp.frequency.exponentialRampToValueAtTime(1150, now + 0.55);
      bp.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.11, now + 0.035);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.getCockpitAmbOut());
      n.start(now, Math.random() * 0.25, 0.6);
    }

    [0, 0.16].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(660, t);
      osc.frequency.exponentialRampToValueAtTime(1060, t + 0.12);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.072, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.145);
    });
  }

  public playLockOnAlert(kind: 'lock' | 'missile', urgency = 0.5): void {
    if (this.audioMode !== 'enhanced' || !this.ready() || !this.ctx) return;
    const minMs = kind === 'lock' ? 2200 : 180;
    if (!this.canPlayCooldown(`rwr_${kind}`, minMs)) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.getAlertOut();
    const u = Math.max(0, Math.min(1, urgency));

    if (kind === 'lock') {
      // Crisp RWR radar lock-on triple-blip
      [0, 0.075, 0.15].forEach((offset) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1480, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.06, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.056);
      });
    } else {
      // Urgent incoming missile RWR dual-pip (pitch rises slightly with proximity)
      const hi = 1520 + u * 340;
      const lo = 1140 + u * 220;
      [hi, lo].forEach((hz, idx) => {
        const t = now + idx * 0.058;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(hz, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.05 + u * 0.032, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.046);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.054);
      });
    }
  }
}

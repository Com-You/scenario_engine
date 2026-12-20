import { PortraitId } from './portraits.js';

/**
 * Gemini TTS prebuilt voice presets supported by the project's `generate_speech` pipeline.
 */
export type GeminiTtsVoicePreset =
  | 'ZEPHYR'
  | 'PUCK'
  | 'CHARON'
  | 'KORE'
  | 'FENRIR'
  | 'LEDA'
  | 'ORUS'
  | 'AOEDE'
  | 'CALLIRRHOE'
  | 'AUTONOE'
  | 'ENCELADUS'
  | 'IAPETUS'
  | 'ALGIEBA'
  | 'UMBRIEL'
  | 'DESPINA'
  | 'ERINOME'
  | 'SULAFAT'
  | 'ALGENIB'
  | 'RASALGETHI'
  | 'LAOMEDEIA'
  | 'ACHERNAR'
  | 'ALNILAM'
  | 'SCHEDAR'
  | 'GACRUX'
  | 'PULCHERRIMA'
  | 'ACHIRD'
  | 'ZUBENELGENUBI'
  | 'VINDEMIATRIX'
  | 'SADACHBIA'
  | 'SADALTAGER';

export type VoiceCharacterGroup =
  | 'story_main'
  | 'story_system'
  | 'story_ace'
  | 'survival_ally'
  | 'survival_boss'
  | 'arena_named'
  | 'commander_ai'
  | 'enemy_generic';

export type VoiceGender = 'male' | 'female' | 'neutral';

export type RadioFilterPresetId =
  | 'cutscene_clean'
  | 'radio_clarity'
  | 'enemy_intercept_male'
  | 'enemy_intercept_female';

/**
 * Runtime radio/waveform playback parameters consumed by `VoiceEngine`.
 */
export interface CharacterVoiceProfile {
  pitch: number;
  rate: number;
  volume: number;
  gender: VoiceGender;
  blipFreq: number;
}

/**
 * WebAudio filter chain parameters applied at runtime in `src/voice.ts` and `src/audio.ts`.
 */
export interface RadioFilterPresetSpec {
  id: RadioFilterPresetId;
  labelJa: string;
  sourceModule: string;
  highpassHz?: number;
  bandpassHz?: number;
  bandpassQ?: number;
  peakingHz?: number;
  peakingQ?: number;
  peakingGainDb?: number;
  squelchBandpassHz?: number;
  squelchQ?: number;
  gainMultiplier: number;
  playbackRateRange?: readonly [number, number];
}

/**
 * Exact TTS generation parameters for creating consistent voice lines via `generate_speech`.
 */
export interface TtsGenerationParams {
  engine: 'gemini-tts';
  /** Primary Gemini TTS speaker preset. */
  voice: GeminiTtsVoicePreset;
  /** Optional alternate/variant speaker presets (e.g. female variant or generic soldier pool). */
  variantVoices?: readonly GeminiTtsVoicePreset[];
  /** BCP-47 locale code passed to `generate_speech.language_code`. */
  languageCode: 'ja-JP';
  /** Default vocal delivery / emotion / pace instruction passed to `generate_speech.style`. */
  style: string;
  /** Japanese acting direction and tone memo for scriptwriters and directors. */
  actingDirectionJa: string;
  /** Per-situation style prompts so future lines match the established emotional range. */
  situationStyles?: Readonly<Record<string, string>>;
  /** Target output audio encoding. */
  outputFormat: 'mp3' | 'wav';
  /** Output sample rate in Hz (Gemini TTS standard: 24000 Hz mono). */
  sampleRateHz: 24000;
  /** Channel count (1 = mono). */
  channels: 1;
  /** Base output directory relative to workspace root. */
  outputDir: 'assets/audio/vo' | 'assets/audio';
}

export interface VoiceManifestRefs {
  /** TypeScript source files defining dialogue lines for this character. */
  sourceFiles: readonly string[];
  /** Existing voice clip IDs (`assets/audio/vo/<voiceId>.mp3`) or relative asset paths. */
  voiceIds: readonly string[];
}

/**
 * Complete voice generation & runtime playback specification for a character or voice archetype.
 */
export interface CharacterVoiceGenerationProfile {
  /** Unique character/voice profile ID. */
  id: string;
  /** Linked `PortraitId` used by `VoiceEngine.speak()` and CRT portrait UI. */
  portraitId: PortraitId;
  /** Japanese display name. */
  displayName: string;
  /** Japanese callsign or title. */
  callsign: string;
  /** Logical roster group. */
  group: VoiceCharacterGroup;
  /** Character gender tag. */
  gender: VoiceGender;
  /** Role in Japanese. */
  role: string;
  /** Faction / affiliation in Japanese. */
  faction: string;
  /** TTS generation parameters for reproducing consistent voice lines. */
  tts: TtsGenerationParams;
  /** Runtime playback & radio squelch parameters. */
  runtime: CharacterVoiceProfile & {
    radioFilterPreset: RadioFilterPresetId;
    cutsceneFilterPreset?: RadioFilterPresetId;
  };
  /** References to existing voice lines and source manifests. */
  manifestRefs: VoiceManifestRefs;
}

/**
 * Ready-to-use payload structure matching the `generate_speech` tool schema.
 */
export interface GenerateSpeechRequestPayload {
  voice: GeminiTtsVoicePreset;
  language_code: 'ja-JP';
  style: string;
  text: string;
  output_path: string;
}

export const VOICE_PIPELINE_DEFAULTS = {
  schemaVersion: '1.0.0',
  engine: 'gemini-tts' as const,
  languageCode: 'ja-JP' as const,
  sampleRateHz: 24000 as const,
  channels: 1 as const,
  defaultOutputFormat: 'mp3' as const,
  characterVoDir: 'assets/audio/vo' as const,
  enemyRadioDir: 'assets/audio' as const,
  radioFilterPresets: {
    cutscene_clean: {
      id: 'cutscene_clean',
      labelJa: 'カットシーン用クリーン再生（無加工）',
      sourceModule: 'src/voice.ts',
      gainMultiplier: 1.05,
    },
    radio_clarity: {
      id: 'radio_clarity',
      labelJa: '戦闘無線用クリア補正（軽微ハイパス＋帯域強調）',
      sourceModule: 'src/voice.ts',
      highpassHz: 135,
      peakingHz: 2600,
      peakingQ: 0.8,
      peakingGainDb: 1.5,
      gainMultiplier: 0.98,
    },
    enemy_intercept_male: {
      id: 'enemy_intercept_male',
      labelJa: '敵軍傍受無線フィルタ（男性兵士用）',
      sourceModule: 'src/audio.ts',
      highpassHz: 420,
      bandpassHz: 1480,
      bandpassQ: 1.15,
      squelchBandpassHz: 2100,
      squelchQ: 1.6,
      gainMultiplier: 0.68,
      playbackRateRange: [0.97, 1.03] as const,
    },
    enemy_intercept_female: {
      id: 'enemy_intercept_female',
      labelJa: '敵軍傍受無線フィルタ（女性兵士用）',
      sourceModule: 'src/audio.ts',
      highpassHz: 380,
      bandpassHz: 1680,
      bandpassQ: 1.05,
      squelchBandpassHz: 2300,
      squelchQ: 1.6,
      gainMultiplier: 0.68,
      playbackRateRange: [0.97, 1.03] as const,
    },
  } satisfies Record<RadioFilterPresetId, RadioFilterPresetSpec>,
} as const;

/**
 * Master registry of all character voice generation parameters across Story mode,
 * Survival mode (ally pilots & intercept bosses), and generic enemy radio chatter.
 */
export const CHARACTER_VOICE_REGISTRY: Readonly<Record<string, CharacterVoiceGenerationProfile>> = {
  // =========================================================================
  // ストーリーモード 主要キャラクター (Story Mode Main Cast)
  // =========================================================================
  ren: {
    id: 'ren',
    portraitId: 'ren',
    displayName: 'レン・カガミ',
    callsign: 'ハウンド01',
    group: 'story_main',
    gender: 'male',
    role: '主人公 / 独立傭兵小隊「ハウンド・ゼロ」隊長',
    faction: '独立傭兵（元NDC第4機甲偵察大隊）',
    tts: {
      engine: 'gemini-tts',
      voice: 'ORUS',
      languageCode: 'ja-JP',
      style: 'calm, stoic veteran mercenary pilot, mid-low firm voice, restrained emotion, steady measured pace',
      actingDirectionJa: '32歳・寡黙で冷静なベテラン傭兵。低めで芯のある落ち着いた声質。感情を抑えつつ静かな決意を滲ませ、ピンチ時も取り乱さず低い唸りや短い息遣いで耐える。',
      situationStyles: {
        briefing: 'calm, stoic veteran pilot, composed and deliberate pace with quiet resolve',
        combat: 'focused, steady battlefield voice under fire, firm and clipped',
        pinch: 'strained, gritted teeth, urgent but controlled veteran composure',
        epilogue: 'quiet, weary relief with warm understated resolve, unhurried pace',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.95,
      rate: 0.97,
      volume: 1.0,
      gender: 'male',
      blipFreq: 680,
      radioFilterPreset: 'radio_clarity',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts', 'src/radio_chatter.ts'],
      voiceIds: [
        'ch1_pre_5', 'ch1_r_eject', 'ch1_epi_3',
        'ch2_pre_4', 'ch2_pre_5', 'ch2_r_eject', 'ch2_epi_3',
        'ch3_pre_4', 'ch3_r_eject', 'ch3_epi_1',
        'ch4_pre_4', 'ch4_r_eject', 'ch4_epi_3',
        'ch5_pre_2', 'ch5_r_eject', 'ch5_epi_3',
        'ch6_pre_5', 'ch6_r_eject', 'ch6_epi_4',
        'ace_warden_defeat',
        'cb_multikill_2', 'cb_outnum_2', 'cb_ace_engage_3', 'cb_heavyhit_2',
        'cb_lowhp_2', 'cb_overheat_2', 'cb_eject_2',
        'wing_ren_heavy', 'wing_ren_heavy_2', 'wing_ren_half',
        'wing_ren_crit', 'wing_ren_crit_2', 'wing_ren_down',
      ],
    },
  },

  sara: {
    id: 'sara',
    portraitId: 'sara',
    displayName: 'サラ・ヴェンツ',
    callsign: 'モグラ02',
    group: 'story_main',
    gender: 'female',
    role: '相棒・僚機パイロット / 電子戦・暗号解析担当',
    faction: '独立傭兵（元CRC通信監査部）',
    tts: {
      engine: 'gemini-tts',
      voice: 'ZEPHYR',
      languageCode: 'ja-JP',
      style: 'bright, clear intelligent young female co-pilot and hacker, crisp energetic pacing, expressive concern in danger',
      actingDirectionJa: '26歳・明晰で頼もしい相棒兼電子戦ナビゲーター。明るく通る中高音。普段はハキハキと的確な状況報告を行い、被弾やピンチ時はレンを気遣う切迫感と感情を出す。',
      situationStyles: {
        briefing: 'clear, articulate analyst tone, warm camaraderie, brisk natural pace',
        combat: 'alert, sharp tactical callouts, energetic and encouraging',
        pinch: 'urgent, breathless alarm and concern for partner, fast tense pace',
        epilogue: 'relieved, hopeful and heartfelt warmth, gentle natural cadence',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.05,
      rate: 1.02,
      volume: 1.0,
      gender: 'female',
      blipFreq: 1120,
      radioFilterPreset: 'radio_clarity',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts', 'src/radio_chatter.ts', 'src/game.ts'],
      voiceIds: [
        'ch1_pre_3', 'ch1_r_start', 'ch1_r_intel', 'ch1_r_extract', 'ch1_epi_0',
        'ch2_pre_2', 'ch2_r_start', 'ch2_r_low', 'ch2_epi_0', 'ch2_fail',
        'ch3_pre_3', 'ch3_r_start', 'ch3_r_intel', 'ch3_r_extract', 'ch3_epi_3',
        'ch4_pre_1', 'ch4_r_start', 'ch4_r_intel', 'ch4_r_low', 'ch4_epi_1',
        'ch5_pre_4', 'ch5_r_start', 'ch5_r_intel', 'ch5_r_low', 'ch5_epi_0',
        'ch6_pre_2', 'ch6_r_start', 'ch6_epi_2', 'ch6_fail',
        'ace_scout_defeat', 'ace_phantom_defeat', 'ace_wolf_defeat',
        'common_intel_bonus',
        'cb_multikill_0', 'cb_multikill_3', 'cb_outnum_0', 'cb_ace_engage_0',
        'cb_heavyhit_0', 'cb_heavyhit_3', 'cb_target_0', 'cb_def_warn_0',
        'cb_def_crit_0', 'cb_pursuit_0', 'cb_part_legs_0', 'cb_part_arms_0',
        'cb_part_head_0', 'cb_lowhp_0', 'cb_pilot_hurt_0', 'cb_overheat_0',
        'cb_eject_1',
        'wing_sara_heavy', 'wing_sara_heavy_2', 'wing_sara_half',
        'wing_sara_crit', 'wing_sara_crit_2', 'wing_sara_down',
      ],
    },
  },

  gordo: {
    id: 'gordo',
    portraitId: 'gordo',
    displayName: 'ゴルド・バルガス',
    callsign: 'アンカー親父',
    group: 'story_main',
    gender: 'male',
    role: '闇整備士・パーツブローカー / 拠点管理人',
    faction: '廃品集積基地「錆びた錨」店主',
    tts: {
      engine: 'gemini-tts',
      voice: 'ALGENIB',
      languageCode: 'ja-JP',
      style: 'gruff, gravelly older veteran mechanic in his 50s, rough-around-the-edges but warm paternal grit, hearty unhurried cadence',
      actingDirectionJa: '54歳・渋くしゃがれた豪快な老整備士。口調は荒っぽくべらんめえ寄りだが、レンとサラを実の子のように気遣う温かみと頼もしさがある低音。',
      situationStyles: {
        briefing: 'gruff, experienced mechanic giving blunt practical advice, hearty tone',
        combat: 'barking urgent tactical warnings over hangar radio, rough protective intensity',
        fail: 'exasperated scolding mixed with genuine relief that they survived',
        epilogue: 'warm, proud chuckle with gravelly satisfaction',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.92,
      rate: 0.95,
      volume: 1.0,
      gender: 'male',
      blipFreq: 560,
      radioFilterPreset: 'radio_clarity',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts', 'src/radio_chatter.ts'],
      voiceIds: [
        'ch1_pre_2', 'ch1_pre_4', 'ch1_r_low', 'ch1_epi_1', 'ch1_fail',
        'ch2_epi_2',
        'ch3_pre_2', 'ch3_r_low', 'ch3_epi_2', 'ch3_fail',
        'ch4_pre_3', 'ch4_r_extract', 'ch4_epi_2',
        'ch5_epi_2', 'ch5_fail',
        'ch6_pre_3', 'ch6_r_low', 'ch6_epi_3',
        'cb_multikill_1', 'cb_outnum_1', 'cb_ace_engage_1', 'cb_heavyhit_1',
        'cb_target_1', 'cb_def_warn_1', 'cb_prep_ok_1', 'cb_prep_fail_1',
        'cb_pursuit_1', 'cb_part_legs_1', 'cb_part_arms_1', 'cb_part_head_1',
        'cb_lowhp_1', 'cb_overheat_1', 'cb_eject_0',
      ],
    },
  },

  kurogane: {
    id: 'kurogane',
    portraitId: 'kurogane',
    displayName: 'ヴァルター・クロガネ',
    callsign: '黒鉄の猟犬（AUDIT-01）',
    group: 'story_main',
    gender: 'male',
    role: '黒鉄監査局・特務粛清隊長 / ライバル',
    faction: '機密粛清機関「黒鉄監査局」',
    tts: {
      engine: 'gemini-tts',
      voice: 'ALNILAM',
      languageCode: 'ja-JP',
      style: 'cold, authoritative rival commander, deep firm voice, ruthless precision with suppressed intensity, deliberate commanding pace',
      actingDirectionJa: '38歳・冷徹で重厚な威圧感を放つ元戦友兼ライバル。感情を排した断定的な低音で語り、決戦時は宿敵としての誇りと静かな闘志が滲む。最期は敗北を認める静かな敬意。',
      situationStyles: {
        briefing: 'icy, composed, intimidating military authority, slow deliberate delivery',
        combat: 'intense, commanding duel challenge, sharp forceful cadence',
        defeat: 'strained, breathless acknowledgment of defeat with quiet respect for former comrade',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.93,
      rate: 0.95,
      volume: 1.0,
      gender: 'male',
      blipFreq: 620,
      radioFilterPreset: 'radio_clarity',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts'],
      voiceIds: [
        'ch2_pre_3',
        'ch5_pre_1', 'ch5_pre_3', 'ch5_phase2',
        'ch6_pre_4', 'ch6_phase2',
        'ace_kurogane_spot', 'ace_kurogane_defeat',
        'ace_kurogane_final_spot', 'ace_kurogane_final_defeat',
      ],
    },
  },

  elena: {
    id: 'elena',
    portraitId: 'elena',
    displayName: 'エレナ・ロストワ',
    callsign: '灰色の鴉（GRAY-CROW）',
    group: 'story_main',
    gender: 'female',
    role: '独立情報屋・地下通信網「フリー・ウェーブ」連絡員',
    faction: '無所属（元戦時報道官）',
    tts: {
      engine: 'gemini-tts',
      voice: 'GACRUX',
      languageCode: 'ja-JP',
      style: 'mature, poised female intelligence broker, articulate and calm mid-register voice, understated conviction and clarity',
      actingDirectionJa: '29歳・知的で落ち着いた大人の女性情報屋。元戦時報道官らしい明晰で凛とした発声。緊迫した局面でも取り乱さず、確固たる信念を込めて事実を伝える。',
      situationStyles: {
        briefing: 'composed, journalistic clarity, calm authoritative intel briefing',
        combat: 'collected, crisp tactical guidance with subtle urgency',
        epilogue: 'quiet triumph and solemn resolve, warm dignified tone',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.03,
      rate: 0.99,
      volume: 1.0,
      gender: 'female',
      blipFreq: 980,
      radioFilterPreset: 'radio_clarity',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts', 'src/radio_chatter.ts'],
      voiceIds: [
        'ch1_epi_2',
        'ch2_pre_1', 'ch2_r_intel', 'ch2_r_extract', 'ch2_epi_1',
        'ch3_pre_1', 'ch3_epi_0',
        'ch4_pre_2', 'ch4_epi_0', 'ch4_fail',
        'ch5_r_extract', 'ch5_epi_1',
        'ch6_pre_1', 'ch6_r_intel', 'ch6_r_extract', 'ch6_epi_1',
        'cb_outnum_3', 'cb_target_2', 'cb_def_crit_1', 'cb_prep_ok_0', 'cb_prep_fail_0',
      ],
    },
  },

  // =========================================================================
  // ナレーション・システム (Story Narrator & Tactical System)
  // =========================================================================
  narrator: {
    id: 'narrator',
    portraitId: 'narrator',
    displayName: '戦況記録アーカイブ',
    callsign: 'CHRONICLE',
    group: 'story_system',
    gender: 'neutral',
    role: '戦記ナレーション・状況アーカイブ',
    faction: '記録衛星フィード（中立）',
    tts: {
      engine: 'gemini-tts',
      voice: 'CHARON',
      languageCode: 'ja-JP',
      style: 'solemn war documentary narrator, deep informative voice, steady deliberate pacing, clean uncolored cinematic narration',
      actingDirectionJa: '重厚で客観的な戦記ドキュメンタリー調ナレーション。低めの落ち着いた声で一定のテンポを保ち、情景の荒廃感と時代背景を明瞭に語る（無線エフェクトなし）。',
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.97,
      rate: 0.96,
      volume: 1.0,
      gender: 'neutral',
      blipFreq: 740,
      radioFilterPreset: 'cutscene_clean',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts'],
      voiceIds: [
        'ch1_pre_0', 'ch1_pre_1', 'ch2_pre_0', 'ch3_pre_0',
        'ch4_pre_0', 'ch5_pre_0', 'ch6_pre_0', 'ch6_epi_0',
      ],
    },
  },

  system: {
    id: 'system',
    portraitId: 'system',
    displayName: '戦術端末',
    callsign: 'SYS-LINK',
    group: 'story_system',
    gender: 'neutral',
    role: '戦術端末アナウンス / 無線既定プロファイル',
    faction: '機体搭載OS',
    tts: {
      engine: 'gemini-tts',
      voice: 'ERINOME',
      languageCode: 'ja-JP',
      style: 'crisp, neutral tactical computer voice, clean clinical pronunciation, brisk even pacing',
      actingDirectionJa: '無機質で明瞭な戦術端末アナウンス。感情を抑え、警告や座標・システム状態を聞き取りやすくフラットに伝達する。',
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.02,
      rate: 1.04,
      volume: 0.92,
      gender: 'neutral',
      blipFreq: 1180,
      radioFilterPreset: 'radio_clarity',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/voice.ts', 'src/portraits.ts'],
      voiceIds: [],
    },
  },

  ai_commander: {
    id: 'ai_commander',
    portraitId: 'ai_commander',
    displayName: 'ギデオン・ハルトマン',
    callsign: 'HQ-CMD',
    group: 'commander_ai',
    gender: 'male',
    role: '前線統括指揮官（指揮官モード・AI委任時司令官）',
    faction: '作戦司令部（AI戦術指揮リンク）',
    tts: {
      engine: 'gemini-tts',
      voice: 'ALNILAM',
      languageCode: 'ja-JP',
      style: 'authoritative veteran military commander over tactical radio, firm commanding voice, sharp tactical cadence',
      actingDirectionJa: '前線全体を統括する歴戦の現場指揮官。普段は力強く的確な指示と爽快な賞賛を飛ばすが、プレイヤーが無線指示を無視し続けると段階的に苛立ち、最終的には怒号を飛ばして激昂する。',
      situationStyles: {
        delegate: 'authoritative veteran military commander over tactical radio, firm confident delivery, brisk pace',
        advance: 'commanding military officer issuing an urgent advance order over radio, firm energetic pace',
        defend: 'urgent tense military commander ordering immediate base defense over radio, fast firm pace',
        attack: 'sharp tactical commander designating an enemy squad target, forceful confident pace',
        assault: 'excited triumphant military commander ordering an all-out assault on enemy headquarters, energetic booming tone',
        praise: 'pleased proud veteran commander praising a skilled subordinate over radio, warm hearty respect',
        warn1: 'mildly annoyed stern military commander reminding a subordinate who drifted off course, impatient firm tone',
        warn2: 'angry frustrated military commander scolding a disobedient pilot loudly over radio, harsh intense tone',
        fury: 'yelling angrily at full volume, roaring furious military commander exploding in rage over radio',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.94,
      rate: 1.0,
      volume: 1.0,
      gender: 'male',
      blipFreq: 700,
      radioFilterPreset: 'radio_clarity',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/commander_ai_radio.ts', 'src/commander.ts'],
      voiceIds: [
        'cmd_ai_delegate_01', 'cmd_ai_delegate_02',
        'cmd_ai_ord_adv_01', 'cmd_ai_ord_adv_02',
        'cmd_ai_ord_def_01', 'cmd_ai_ord_def_02',
        'cmd_ai_ord_atk_01', 'cmd_ai_ord_atk_02',
        'cmd_ai_ord_hq_01', 'cmd_ai_ord_hq_02',
        'cmd_ai_praise_01', 'cmd_ai_praise_02', 'cmd_ai_praise_03',
        'cmd_ai_warn1_01', 'cmd_ai_warn1_02', 'cmd_ai_warn1_03',
        'cmd_ai_warn2_01', 'cmd_ai_warn2_02', 'cmd_ai_warn2_03',
        'cmd_ai_fury_01', 'cmd_ai_fury_02', 'cmd_ai_fury_03',
      ],
    },
  },

  // =========================================================================
  // ストーリーモード 敵エース機・敵傍受通信 (Story Aces & Hostile Comms)
  // =========================================================================
  ace_scout: {
    id: 'ace_scout',
    portraitId: 'enemy_ace',
    displayName: '先遣隊長「ハウンド・スカウト」',
    callsign: 'ACE-SCOUT',
    group: 'story_ace',
    gender: 'male',
    role: '第1章ボス / CRC企業警備隊・先遣隊長',
    faction: 'カドミウム重工連合（CRC）企業警備隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'PUCK',
      languageCode: 'ja-JP',
      style: 'sharp, brisk corporate security squad leader, alert authoritative male voice, fast tactical command',
      actingDirectionJa: '第1章の高速偵察エース。企業警備隊の現場隊長らしく、侵入者に対して苛立ちと規律を交えたキレのある早口な命令口調。',
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.98,
      rate: 1.04,
      volume: 0.96,
      gender: 'male',
      blipFreq: 760,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts'],
      voiceIds: ['ace_scout_spot'],
    },
  },

  ace_phantom: {
    id: 'ace_phantom',
    portraitId: 'enemy_ace',
    displayName: '特務狙撃手「ファントム・アイ」',
    callsign: 'ACE-PHANTOM',
    group: 'story_ace',
    gender: 'female',
    role: '第2章ボス / 監査局特務狙撃班エース',
    faction: '機密粛清機関「黒鉄監査局」特務狙撃班',
    tts: {
      engine: 'gemini-tts',
      voice: 'DESPINA',
      languageCode: 'ja-JP',
      style: 'cool, smooth, lethally composed female sniper, detached silky menace, unhurried precision',
      actingDirectionJa: '第2章の女性狙撃エース。高所から獲物を見下ろすような冷たく滑らかな声色。淡々としつつも微かに愉悦が滲む危険なトーン。',
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.02,
      rate: 0.98,
      volume: 0.96,
      gender: 'female',
      blipFreq: 1020,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts'],
      voiceIds: ['ace_phantom_spot'],
    },
  },

  ace_warden: {
    id: 'ace_warden',
    portraitId: 'enemy_ace',
    displayName: '要塞司令官「レッド・ウォードン」',
    callsign: 'ACE-WARDEN',
    group: 'story_ace',
    gender: 'male',
    role: '第3章ボス / NDC第7砲兵大隊・要塞司令官',
    faction: '北方軍事評議会（NDC）第7砲兵大隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'SADACHBIA',
      languageCode: 'ja-JP',
      style: 'booming, aggressive heavy artillery fortress commander, deep resonant voice, proud furious authority',
      actingDirectionJa: '第3章の重装砲撃エース。要塞司令官としての威厳と怒気を帯びた太く力強い低音。圧倒的火力で敵を焼き払う豪快かつ苛烈な口調。',
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.9,
      rate: 0.96,
      volume: 0.98,
      gender: 'male',
      blipFreq: 580,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts'],
      voiceIds: ['ace_warden_spot'],
    },
  },

  ace_wolf: {
    id: 'ace_wolf',
    portraitId: 'enemy_ace',
    displayName: '監査局副官「シルバー・ウルフ」',
    callsign: 'ACE-WOLF',
    group: 'story_ace',
    gender: 'female',
    role: '第4章ボス / 黒鉄監査局副官・近接強襲エース',
    faction: '機密粛清機関「黒鉄監査局」',
    tts: {
      engine: 'gemini-tts',
      voice: 'KORE',
      languageCode: 'ja-JP',
      style: 'fierce, disciplined female elite officer, sharp firm voice, cold ruthless determination, brisk assertive delivery',
      actingDirectionJa: '第4章の女性近接エース。クロガネへの忠誠と粛清任務を遂行する鋭く凛冽な声質。氷のように厳格で容赦のない口調。',
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.04,
      rate: 1.03,
      volume: 0.96,
      gender: 'female',
      blipFreq: 1080,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/story.ts'],
      voiceIds: ['ace_wolf_spot'],
    },
  },

  enemy_ace: {
    id: 'enemy_ace',
    portraitId: 'enemy_ace',
    displayName: '敵特務機（汎用エース無線）',
    callsign: 'HOSTILE-ACE',
    group: 'story_ace',
    gender: 'male',
    role: '敵エース機・汎用交戦無線（男性／女性）',
    faction: '敵対勢力特務部隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'IAPETUS',
      variantVoices: ['KORE'],
      languageCode: 'ja-JP',
      style: 'confident, sharp hostile ace pilot sizing up a worthy mercenary opponent, crisp assertive military tone',
      actingDirectionJa: 'ストーリー戦闘中の敵エース交戦無線（男女両対応）。男性はIAPETUSで自信に満ちた精鋭トーン、女性はKOREで凛とした挑発トーン。',
      situationStyles: {
        male: 'confident, sharp male elite pilot recognizing a skilled mercenary, assertive tone',
        female: 'confident, poised female elite pilot challenging a skilled mercenary, sharp firm tone',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.97,
      rate: 1.03,
      volume: 0.96,
      gender: 'male',
      blipFreq: 760,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/radio_chatter.ts', 'src/voice.ts'],
      voiceIds: ['cb_ace_engage_2', 'cb_ace_engage_4'],
    },
  },

  enemy_comms: {
    id: 'enemy_comms',
    portraitId: 'enemy_comms',
    displayName: '敵軍傍受通信（追撃指令）',
    callsign: 'INTERCEPT',
    group: 'story_ace',
    gender: 'male',
    role: '敵軍司令部・追撃小隊展開通達（男性／女性）',
    faction: '敵対勢力通信網',
    tts: {
      engine: 'gemini-tts',
      voice: 'SCHEDAR',
      variantVoices: ['ERINOME'],
      languageCode: 'ja-JP',
      style: 'urgent military radio dispatcher issuing pursuit and encirclement orders, crisp stern cadence',
      actingDirectionJa: '警戒レベル最大時に傍受する敵軍の追撃指令無線（男女両対応）。男性はSCHEDARで厳格な軍司令官調、女性はERINOMEで鋭く明晰な管制官調。',
      situationStyles: {
        male: 'stern male military commander broadcasting urgent pursuit orders over tactical radio',
        female: 'sharp female tactical dispatcher issuing urgent encirclement orders over military radio',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.0,
      rate: 1.04,
      volume: 0.94,
      gender: 'male',
      blipFreq: 880,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/radio_chatter.ts', 'src/voice.ts'],
      voiceIds: ['cb_pursuit_2', 'cb_pursuit_3'],
    },
  },

  // =========================================================================
  // サバイバルモード 味方パイロット 8名 (Survival Mode Ally Pilots)
  // =========================================================================
  surv_ally_kazuma: {
    id: 'surv_ally_kazuma',
    portraitId: 'surv_ally_kazuma',
    displayName: 'カズマ・ドイル',
    callsign: '老練の重装兵',
    group: 'survival_ally',
    gender: 'male',
    role: 'サバイバル味方パイロット（veteran / 前衛タンク）',
    faction: 'サバイバル連戦小隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'ENCELADUS',
      languageCode: 'ja-JP',
      style: 'weathered, dependable veteran heavy-armor pilot, mid-low breathy steady voice, calm battlefield wisdom',
      actingDirectionJa: '百戦錬磨の老練重装兵。低めで渋く落ち着いた声質。焦らず前線を支える安心感があり、強敵出現時も歴戦の勘で冷静に指示を出す。',
      situationStyles: {
        sortie: 'calm, grounded veteran reassurance before battle, unhurried firm tone',
        kill: 'composed, efficient tactical confirmation with subtle praise',
        bosswarn: 'tense, seasoned caution alerting squad to a high-threat ace',
        victory: 'weary, satisfied exhale and quiet gratitude to the crew',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.92,
      rate: 0.96,
      volume: 1.0,
      gender: 'male',
      blipFreq: 610,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_ally_kazuma_sortie_0', 'surv_ally_kazuma_sortie_1',
        'surv_ally_kazuma_kill_0', 'surv_ally_kazuma_kill_1',
        'surv_ally_kazuma_bosswarn_0', 'surv_ally_kazuma_bosswarn_1',
        'surv_ally_kazuma_victory_0',
      ],
    },
  },

  surv_ally_hayato: {
    id: 'surv_ally_hayato',
    portraitId: 'surv_ally_hayato',
    displayName: 'ハヤト・ジン',
    callsign: '熱血突撃手',
    group: 'survival_ally',
    gender: 'male',
    role: 'サバイバル味方パイロット（hotblood / 突撃アタッカー）',
    faction: 'サバイバル連戦小隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'FENRIR',
      languageCode: 'ja-JP',
      style: 'fiery, energetic hot-blooded young male assault pilot, excited spirited voice, brisk passionate delivery',
      actingDirectionJa: '勢い抜群の熱血突撃手。張りがあって勢いのある中高音。先陣を切る高揚感と、ボス相手でも逆に燃え上がる真っ直ぐな闘志を表現。',
      situationStyles: {
        sortie: 'hyped, fiery battle cry charging ahead, fast energetic pace',
        kill: 'exuberant, pumped-up celebration looking for the next target',
        bosswarn: 'excited, fearless thrill at facing a strong ace opponent',
        victory: 'boisterous, cheerful triumph with confident grin',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.02,
      rate: 1.05,
      volume: 1.0,
      gender: 'male',
      blipFreq: 790,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_ally_hayato_sortie_0', 'surv_ally_hayato_sortie_1',
        'surv_ally_hayato_kill_0', 'surv_ally_hayato_kill_1',
        'surv_ally_hayato_bosswarn_0', 'surv_ally_hayato_bosswarn_1',
        'surv_ally_hayato_victory_0',
      ],
    },
  },

  surv_ally_mirei: {
    id: 'surv_ally_mirei',
    portraitId: 'surv_ally_mirei',
    displayName: 'ミレイ・シラサギ',
    callsign: '氷結の狙撃手',
    group: 'survival_ally',
    gender: 'female',
    role: 'サバイバル味方パイロット（cool_sniper / 精密狙撃）',
    faction: 'サバイバル連戦小隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'DESPINA',
      languageCode: 'ja-JP',
      style: 'cool, serene, polite female sniper, smooth controlled voice, quiet precision and unshakable calm',
      actingDirectionJa: '氷のように冷静な女性狙撃手。丁寧語かつ感情の波を抑えた滑らかで透き通る声。一切ぶれない正確さと静かな自信を込めて発声。',
      situationStyles: {
        sortie: 'calm, focused sniper lock-on confirmation, quiet steady tone',
        kill: 'detached, clinical confirmation of a clean hit',
        bosswarn: 'cool, composed tactical warning offering covering fire',
        victory: 'serene, concise mission-complete report',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.02,
      rate: 0.98,
      volume: 1.0,
      gender: 'female',
      blipFreq: 1060,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_ally_mirei_sortie_0', 'surv_ally_mirei_sortie_1',
        'surv_ally_mirei_kill_0', 'surv_ally_mirei_kill_1',
        'surv_ally_mirei_bosswarn_0', 'surv_ally_mirei_bosswarn_1',
        'surv_ally_mirei_victory_0',
      ],
    },
  },

  surv_ally_yukino: {
    id: 'surv_ally_yukino',
    portraitId: 'surv_ally_yukino',
    displayName: 'ユキノ・サクラギ',
    callsign: '戦術指揮官',
    group: 'survival_ally',
    gender: 'female',
    role: 'サバイバル味方パイロット（tactician / 戦術指揮）',
    faction: 'サバイバル連戦小隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'KORE',
      languageCode: 'ja-JP',
      style: 'composed, authoritative female tactical commander, clear firm mid-pitch voice, decisive strategic leadership',
      actingDirectionJa: '知略に長けた女性戦術指揮官。芯が通り明瞭な中音域。丁寧語ながらも戦場全体を統率する毅然としたリーダーシップと的確な判断力を表現。',
      situationStyles: {
        sortie: 'decisive, clear tactical briefing and formation orders',
        kill: 'confident strategic assessment capitalizing on the opening',
        bosswarn: 'sharp, urgent command to reform formation against a commander unit',
        victory: 'poised, appreciative commendation and next-sector directive',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.0,
      rate: 0.99,
      volume: 1.0,
      gender: 'female',
      blipFreq: 990,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_ally_yukino_sortie_0', 'surv_ally_yukino_sortie_1',
        'surv_ally_yukino_kill_0', 'surv_ally_yukino_kill_1',
        'surv_ally_yukino_bosswarn_0', 'surv_ally_yukino_bosswarn_1',
        'surv_ally_yukino_victory_0',
      ],
    },
  },

  surv_ally_tetsuo: {
    id: 'surv_ally_tetsuo',
    portraitId: 'surv_ally_tetsuo',
    displayName: 'テツオ・ガレージ',
    callsign: '整備狂の砲手',
    group: 'survival_ally',
    gender: 'male',
    role: 'サバイバル味方パイロット（mechanic / 改造砲手）',
    faction: 'サバイバル連戦小隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'ACHIRD',
      languageCode: 'ja-JP',
      style: 'friendly, enthusiastic gearhead mechanic-gunner, upbeat casual male voice, playful technical pride',
      actingDirectionJa: 'メカいじり大好きな気さくな整備狂砲手。親しみやすく軽快な中音。改造した愛機の調子や敵の特注パーツに目を輝かせる陽気なテンション。',
      situationStyles: {
        sortie: 'gleeful, casual pride showing off tuned weaponry',
        kill: 'amused, excited mechanic admiring the blast and eyeing salvage',
        bosswarn: 'surprised, impressed warning about a custom enemy generator/armor',
        victory: 'cheerful satisfaction that his machine came through without a scratch',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.98,
      rate: 1.03,
      volume: 1.0,
      gender: 'male',
      blipFreq: 730,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_ally_tetsuo_sortie_0', 'surv_ally_tetsuo_sortie_1',
        'surv_ally_tetsuo_kill_0', 'surv_ally_tetsuo_kill_1',
        'surv_ally_tetsuo_bosswarn_0', 'surv_ally_tetsuo_bosswarn_1',
        'surv_ally_tetsuo_victory_0',
      ],
    },
  },

  surv_ally_balk: {
    id: 'surv_ally_balk',
    portraitId: 'surv_ally_balk',
    displayName: 'バルク・クロサワ',
    callsign: '豪腕の破砕屋',
    group: 'survival_ally',
    gender: 'male',
    role: 'サバイバル味方パイロット（berserker / 重火力破砕）',
    faction: 'サバイバル連戦小隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'ALGENIB',
      languageCode: 'ja-JP',
      style: 'boisterous, booming heavyweight brawler, deep gravelly laugh, fearless powerhouse energy',
      actingDirectionJa: '豪快に笑い飛ばす重火力の破砕屋。ゴルドよりさらに荒々しく大声で豪放な重低音。敵がデカいほど喜び、正面から叩き潰す迫力満点の口調。',
      situationStyles: {
        sortie: 'boisterous laugh and thunderous bravado ready to smash through',
        kill: 'hearty roaring laughter mocking fragile enemy armor',
        bosswarn: 'delighted, booming challenge welcoming a tough heavyweight fight',
        victory: 'big hearty laugh reveling in an exhilarating battle',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.89,
      rate: 0.96,
      volume: 1.0,
      gender: 'male',
      blipFreq: 540,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_ally_balk_sortie_0', 'surv_ally_balk_sortie_1',
        'surv_ally_balk_kill_0', 'surv_ally_balk_kill_1',
        'surv_ally_balk_bosswarn_0', 'surv_ally_balk_bosswarn_1',
        'surv_ally_balk_victory_0',
      ],
    },
  },

  surv_ally_aoi: {
    id: 'surv_ally_aoi',
    portraitId: 'surv_ally_aoi',
    displayName: 'アオイ・カゼノ',
    callsign: '新米偵察手',
    group: 'survival_ally',
    gender: 'female',
    role: 'サバイバル味方パイロット（rookie / 偵察・支援）',
    faction: 'サバイバル連戦小隊',
    tts: {
      engine: 'gemini-tts',
      voice: 'LEDA',
      languageCode: 'ja-JP',
      style: 'youthful, earnest rookie female scout pilot, bright high-energy polite voice, genuine excitement and flustered urgency under pressure',
      actingDirectionJa: 'ひたむきで明るい新米女性偵察手。若々しく高めの可愛らしい声質。先輩を慕う丁寧な敬語で、ピンチ時は少し慌てつつも健気に援護する。',
      situationStyles: {
        sortie: 'eager, determined polite salute full of youthful energy',
        kill: 'delighted, upbeat cheer celebrating teamwork',
        bosswarn: 'startled, flustered urgent warning worried for her senior',
        victory: 'soft relieved sigh and bright heartfelt happiness',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.07,
      rate: 1.04,
      volume: 1.0,
      gender: 'female',
      blipFreq: 1160,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_ally_aoi_sortie_0', 'surv_ally_aoi_sortie_1',
        'surv_ally_aoi_kill_0', 'surv_ally_aoi_kill_1',
        'surv_ally_aoi_bosswarn_0', 'surv_ally_aoi_bosswarn_1',
        'surv_ally_aoi_victory_0',
      ],
    },
  },

  surv_ally_shion: {
    id: 'surv_ally_shion',
    portraitId: 'surv_ally_shion',
    displayName: 'シオン・カラス',
    callsign: '孤高の渡り鳥',
    group: 'survival_ally',
    gender: 'male',
    role: 'サバイバル味方パイロット（mercenary / 孤高の傭兵）',
    faction: 'サバイバル連戦小隊（契約傭兵）',
    tts: {
      engine: 'gemini-tts',
      voice: 'UMBRIEL',
      languageCode: 'ja-JP',
      style: 'cool, aloof lone-wolf mercenary, smooth mid-low understated voice, dry detached professionalism',
      actingDirectionJa: 'クールで達観した孤高の渡り鳥傭兵。滑らかで落ち着いた中低音。馴れ合いを避けるドライな口調だが、腕の立つ相手には短い一言で実力を認める。',
      situationStyles: {
        sortie: 'dry, detached professional tone, unhurried cool delivery',
        kill: 'understated, quiet acknowledgment of skill',
        bosswarn: 'cool, razor-sharp assessment of an incoming high-value target',
        victory: 'brief, aloof sign-off ready to collect payment and move on',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.95,
      rate: 0.97,
      volume: 1.0,
      gender: 'male',
      blipFreq: 660,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_ally_shion_sortie_0', 'surv_ally_shion_sortie_1',
        'surv_ally_shion_kill_0',
      ],
    },
  },

  // =========================================================================
  // サバイバルモード 迎撃ボス 6名 (Survival Mode Intercept Bosses)
  // =========================================================================
  surv_boss_ignis: {
    id: 'surv_boss_ignis',
    portraitId: 'surv_boss_ignis',
    displayName: 'イグニス・ヴァル',
    callsign: '紅蓮の砲手',
    group: 'survival_boss',
    gender: 'male',
    role: 'サバイバル迎撃ボス（CRIMSON-01 / 重装砲戦型「フレイム・バスティオン」）',
    faction: '辺境独立砲撃旅団・元第1中隊長',
    tts: {
      engine: 'gemini-tts',
      voice: 'ALGENIB',
      languageCode: 'ja-JP',
      style: 'thunderous, noble heavy-artillery warrior, deep resonant gravelly voice, commanding dramatic cadence with warrior honor',
      actingDirectionJa: '伝説の重砲手。重厚で響きのある低音に、強者との砲火戦を愉しむ武人らしい誇りと礼節を乗せる。撃破時は相手の実力を称える潔いトーン。',
      situationStyles: {
        entry: 'booming, dramatic battlefield entrance proclamation with fiery grandeur',
        mid: 'fierce, commanding artillery barrage taunts full of heat and power',
        defeat: 'deep, respectful strained admission of defeat honoring a worthy foe',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.88,
      rate: 0.94,
      volume: 1.0,
      gender: 'male',
      blipFreq: 520,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_boss_ignis_entry',
        'surv_boss_ignis_mid_0', 'surv_boss_ignis_mid_1',
        'surv_boss_ignis_defeat',
      ],
    },
  },

  surv_boss_nox: {
    id: 'surv_boss_nox',
    portraitId: 'surv_boss_nox',
    displayName: 'ヴァイオレット・ノクス',
    callsign: '蒼月の狙撃姫',
    group: 'survival_boss',
    gender: 'female',
    role: 'サバイバル迎撃ボス（LUNAR-02 / 精密狙撃型「ルナ・ファントム」）',
    faction: '旧軌道監視局・特務狙撃班',
    tts: {
      engine: 'gemini-tts',
      voice: 'SULAFAT',
      languageCode: 'ja-JP',
      style: 'elegant, icy aristocratic female sniper, velvety composed mid voice, languid lethal poise and quiet intrigue',
      actingDirectionJa: '戦場をチェス盤に見立てる冷徹な狙撃姫。艶やかで落ち着いた中音域、ゆったりと優雅な口調の奥に冷たい殺意を秘める。撃破時は計算外への静かな驚嘆。',
      situationStyles: {
        entry: 'velvety, poised checkmate declaration, calm and chillingly graceful',
        mid: 'serene, taunting precision with a hint of dark elegance',
        defeat: 'breathy, surprised awe at an opponent beyond her calculations',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.03,
      rate: 0.96,
      volume: 1.0,
      gender: 'female',
      blipFreq: 1040,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_boss_nox_entry',
        'surv_boss_nox_mid_0', 'surv_boss_nox_mid_1',
        'surv_boss_nox_defeat',
      ],
    },
  },

  surv_boss_garou: {
    id: 'surv_boss_garou',
    portraitId: 'surv_boss_garou',
    displayName: 'ガロウ・テツジン',
    callsign: '銀狼の斬鉄鬼',
    group: 'survival_boss',
    gender: 'male',
    role: 'サバイバル迎撃ボス（FANG-03 / 近接強襲型「フェンリル・ファング」）',
    faction: '無所属・闘技場出身ハンター',
    tts: {
      engine: 'gemini-tts',
      voice: 'FENRIR',
      languageCode: 'ja-JP',
      style: 'wild, feral arena battle-maniac, intense excitable voice, sharp aggressive laugh and predatory thrill',
      actingDirectionJa: '近接戦を愛する無敗の闘技場出身ハンター。野性的で荒々しく、好戦的な高揚感に満ちたキレのある声。負けても名勝負に満足げに笑う潔さ。',
      situationStyles: {
        entry: 'fierce, snarling high-energy challenge roaring into close combat',
        mid: 'ecstatic, wild battle-lust laughing in the heat of blade clashes',
        defeat: 'rough, satisfied chuckle accepting defeat after a thrilling fight',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.01,
      rate: 1.06,
      volume: 1.0,
      gender: 'male',
      blipFreq: 770,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_boss_garou_entry',
        'surv_boss_garou_mid_0', 'surv_boss_garou_mid_1',
        'surv_boss_garou_defeat',
      ],
    },
  },

  surv_boss_celestia: {
    id: 'surv_boss_celestia',
    portraitId: 'surv_boss_celestia',
    displayName: 'セレスティア・ヴェール',
    callsign: '疾風の蒼鷲',
    group: 'survival_boss',
    gender: 'female',
    role: 'サバイバル迎撃ボス（GALE-04 / 超高速遊撃型「ゼファー・クロウ」）',
    faction: '高高度強行偵察隊「ブルー・ゲイル」隊長',
    tts: {
      engine: 'gemini-tts',
      voice: 'LAOMEDEIA',
      languageCode: 'ja-JP',
      style: 'playful, teasing young genius speedster ace, bright brisk upbeat female voice, confident breezy swagger',
      actingDirectionJa: '圧倒的速度で敵を翻弄する若き天才隊長。明るく軽やかでテンポの速い中高音。軽口を叩きながら余裕たっぷりに挑発し、撃破時は本気で驚く。',
      situationStyles: {
        entry: 'bright, flashy dramatic entrance teasing the slow target, brisk pace',
        mid: 'playful, mocking banter darting around blind spots',
        defeat: 'shocked, incredulous gasp that someone matched her speed',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 1.08,
      rate: 1.06,
      volume: 1.0,
      gender: 'female',
      blipFreq: 1180,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_boss_celestia_entry',
        'surv_boss_celestia_mid_0', 'surv_boss_celestia_mid_1',
        'surv_boss_celestia_defeat',
      ],
    },
  },

  surv_boss_dread: {
    id: 'surv_boss_dread',
    portraitId: 'surv_boss_dread',
    displayName: 'ドレッド・バルト',
    callsign: '鉄壁の覇王',
    group: 'survival_boss',
    gender: 'male',
    role: 'サバイバル迎撃ボス（BASTION-05 / 超重決戦型「アイアン・モナーク」）',
    faction: '北方要塞防衛軍・総司令直属',
    tts: {
      engine: 'gemini-tts',
      voice: 'ALNILAM',
      languageCode: 'ja-JP',
      style: 'colossal, commanding fortress supreme commander, deep stern iron-willed voice, slow overwhelming imperial gravity',
      actingDirectionJa: '崩れぬ鋼の壁として立ち塞がる歴戦の司令官。重く揺るぎない威厳のある低音で、ゆったりと圧倒的質量と風格を感じさせる覇王口調。',
      situationStyles: {
        entry: 'grand, imposing declaration of absolute defensive dominance, slow firm cadence',
        mid: 'scornful, unshakable confidence shrugging off attacks',
        defeat: 'gravely impressed, heavy acknowledgment of the opponent who breached his wall',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.9,
      rate: 0.93,
      volume: 1.0,
      gender: 'male',
      blipFreq: 550,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_boss_dread_entry',
        'surv_boss_dread_mid_0', 'surv_boss_dread_mid_1',
        'surv_boss_dread_defeat',
      ],
    },
  },

  surv_boss_zeros: {
    id: 'surv_boss_zeros',
    portraitId: 'surv_boss_zeros',
    displayName: 'ゼロス・アーク',
    callsign: '黒翼の殲滅者',
    group: 'survival_boss',
    gender: 'male',
    role: 'サバイバル迎撃ボス（ECLIPSE-06 / 特務試作型「ノワール・エクリプス」）',
    faction: '極秘計画「エクリプス」試験専属パイロット',
    tts: {
      engine: 'gemini-tts',
      voice: 'IAPETUS',
      languageCode: 'ja-JP',
      style: 'cold, razor-sharp enigmatic prototype ace, clear mid-low commanding voice, ominous calm that ignites into fierce intensity',
      actingDirectionJa: '記録から抹消された謎の特務試作機エース。明晰で冷ややかな中低音から、極限戦闘の中で鋭い闘志を露わにする圧倒的な強敵感。',
      situationStyles: {
        entry: 'ominous, coolly dramatic welcome to a zero-survival battleground',
        mid: 'intense, razor-sharp challenge pushing the opponent past their limits',
        defeat: 'stunned, strained disbelief as his black wings are shot down',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: 0.94,
      rate: 0.98,
      volume: 1.0,
      gender: 'male',
      blipFreq: 640,
      radioFilterPreset: 'radio_clarity',
    },
    manifestRefs: {
      sourceFiles: ['src/survival_pilots.ts', 'src/voice.ts'],
      voiceIds: [
        'surv_boss_zeros_entry',
        'surv_boss_zeros_mid_0', 'surv_boss_zeros_mid_1',
        'surv_boss_zeros_defeat',
      ],
    },
  },

  // =========================================================================
  // 汎用敵パイロット（男性／女性）(Generic Enemy Pilots — AudioEngine)
  // =========================================================================
  enemy_generic_male: {
    id: 'enemy_generic_male',
    portraitId: 'enemy_comms',
    displayName: '汎用敵パイロット（男性）',
    callsign: 'HOSTILE-M',
    group: 'enemy_generic',
    gender: 'male',
    role: '汎用敵歩行機・歩兵パイロット（撃破・脱出・パニック・挑発）',
    faction: 'CRC / NDC / 黒鉄監査局 一般兵',
    tts: {
      engine: 'gemini-tts',
      voice: 'ZUBENELGENUBI',
      variantVoices: ['ALGIEBA', 'PULCHERRIMA', 'SCHEDAR'],
      languageCode: 'ja-JP',
      style: 'gritty frontline male soldier over combat radio, raw urgent battlefield reactions (pain, panic, bailout, defiance)',
      actingDirectionJa: '戦場の一般男性パイロット。複数話者プリセット（ZUBENELGENUBI / ALGIEBA / PULCHERRIMA / SCHEDAR）を使い分けて兵士ごとの個体差を出し、再生時はオーディオ側で無線バンドパスと±3%の再生速度揺らぎを付与。',
      situationStyles: {
        death: 'desperate, pained male soldier screaming or groaning as his mech explodes over radio',
        eject: 'urgent, frantic male pilot yelling emergency bailout over combat radio',
        pilot_death: 'short, visceral pained cry of a downed on-foot male pilot',
        panic: 'terrified, breathless male soldier panicking as a giant mech charges at him',
        taunt: 'defiant, gritty male infantry soldier shouting a fierce taunt while deploying mines',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio',
    },
    runtime: {
      pitch: 1.0,
      rate: 1.04,
      volume: 0.68,
      gender: 'male',
      blipFreq: 880,
      radioFilterPreset: 'enemy_intercept_male',
    },
    manifestRefs: {
      sourceFiles: ['src/audio.ts'],
      voiceIds: [
        'assets/audio/vo_death_1.wav', 'assets/audio/vo_death_2.wav', 'assets/audio/vo_death_3.wav',
        'assets/audio/vo_death_4.wav', 'assets/audio/vo_death_5.wav', 'assets/audio/vo_death_6.wav',
        'assets/audio/vo_death_7.wav', 'assets/audio/vo_death_8.wav', 'assets/audio/vo_death_9.wav',
        'assets/audio/vo_eject_1.wav', 'assets/audio/vo_eject_2.wav',
        'assets/audio/vo_eject_3.wav', 'assets/audio/vo_eject_4.wav',
        'assets/audio/vo_pilot_death_1.wav', 'assets/audio/vo_pilot_death_2.wav',
        'assets/audio/vo_pilot_death_3.wav', 'assets/audio/vo_pilot_death_4.wav',
        'assets/audio/vo_panic_1.wav', 'assets/audio/vo_panic_2.wav',
        'assets/audio/vo_m_taunt_1.mp3', 'assets/audio/vo_m_taunt_2.mp3',
      ],
    },
  },

  enemy_generic_female: {
    id: 'enemy_generic_female',
    portraitId: 'enemy_comms',
    displayName: '汎用敵パイロット（女性）',
    callsign: 'HOSTILE-F',
    group: 'enemy_generic',
    gender: 'female',
    role: '汎用敵歩行機・歩兵パイロット（撃破・脱出・パニック・挑発）',
    faction: 'CRC / NDC / 黒鉄監査局 一般兵',
    tts: {
      engine: 'gemini-tts',
      voice: 'AOEDE',
      variantVoices: ['AUTONOE', 'CALLIRRHOE', 'ACHERNAR'],
      languageCode: 'ja-JP',
      style: 'gritty frontline female soldier over combat radio, raw urgent battlefield reactions (pain, panic, bailout, defiance)',
      actingDirectionJa: '戦場の一般女性パイロット。複数話者プリセット（AOEDE / AUTONOE / CALLIRRHOE / ACHERNAR）で個体差を出し、再生時は女性声の明瞭度向けに高域寄り調整した無線フィルタと±3%の再生速度揺らぎを付与。',
      situationStyles: {
        death: 'desperate, pained female soldier crying out as her mech is destroyed over radio',
        eject: 'urgent, strained female pilot shouting emergency ejection over combat radio',
        pilot_death: 'short, visceral pained cry of a downed on-foot female pilot',
        panic: 'terrified, breathless female soldier panicking as a giant mech charges at her',
        taunt: 'defiant, fierce female infantry soldier shouting a sharp taunt while planting mines',
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio',
    },
    runtime: {
      pitch: 1.04,
      rate: 1.04,
      volume: 0.68,
      gender: 'female',
      blipFreq: 1020,
      radioFilterPreset: 'enemy_intercept_female',
    },
    manifestRefs: {
      sourceFiles: ['src/audio.ts'],
      voiceIds: [
        'assets/audio/vo_f_death_1.mp3', 'assets/audio/vo_f_death_2.mp3',
        'assets/audio/vo_f_death_3.mp3', 'assets/audio/vo_f_death_4.mp3',
        'assets/audio/vo_f_death_5.mp3', 'assets/audio/vo_f_death_6.mp3',
        'assets/audio/vo_f_death_7.mp3', 'assets/audio/vo_f_death_8.mp3',
        'assets/audio/vo_f_eject_1.mp3', 'assets/audio/vo_f_eject_2.mp3',
        'assets/audio/vo_f_eject_3.mp3', 'assets/audio/vo_f_eject_4.mp3',
        'assets/audio/vo_f_pilot_death_1.mp3', 'assets/audio/vo_f_pilot_death_2.mp3',
        'assets/audio/vo_f_pilot_death_3.mp3', 'assets/audio/vo_f_pilot_death_4.mp3',
        'assets/audio/vo_f_panic_1.mp3', 'assets/audio/vo_f_panic_2.mp3', 'assets/audio/vo_f_panic_3.mp3',
        'assets/audio/vo_f_taunt_1.mp3', 'assets/audio/vo_f_taunt_2.mp3',
      ],
    },
  },
};

/**
 * Look up the full voice generation profile by character/profile ID.
 */
export function getVoiceGenerationProfile(id: string): CharacterVoiceGenerationProfile | undefined {
  return CHARACTER_VOICE_REGISTRY[id];
}

/**
 * Return all registered character voice profiles belonging to a specific roster group.
 */
export function getVoiceProfilesByGroup(group: VoiceCharacterGroup): CharacterVoiceGenerationProfile[] {
  return Object.values(CHARACTER_VOICE_REGISTRY).filter((p) => p.group === group);
}

/**
 * Build a ready-to-use `generate_speech` request payload for a registered character.
 * Pass `situationKey` (e.g. 'briefing', 'combat', 'pinch', 'sortie', 'defeat') to select
 * a character's situation-specific delivery style, or `styleOverride` for custom direction.
 */
export function buildGenerateSpeechParams(
  characterId: string,
  text: string,
  outputPath: string,
  options?: {
    situationKey?: string;
    styleOverride?: string;
    voiceOverride?: GeminiTtsVoicePreset;
  }
): GenerateSpeechRequestPayload {
  const profile = CHARACTER_VOICE_REGISTRY[characterId];
  if (!profile) {
    throw new Error(`Unknown voice profile ID: ${characterId}`);
  }
  const style =
    options?.styleOverride ??
    (options?.situationKey ? profile.tts.situationStyles?.[options.situationKey] : undefined) ??
    profile.tts.style;

  return {
    voice: options?.voiceOverride ?? profile.tts.voice,
    language_code: profile.tts.languageCode,
    style,
    text,
    output_path: outputPath,
  };
}

/**
 * Runtime portrait-keyed lookup table derived from `CHARACTER_VOICE_REGISTRY`
 * for `VoiceEngine` (squelch tone, volume, and waveform pacing).
 */
export const RUNTIME_VOICE_PROFILES: Record<PortraitId, CharacterVoiceProfile> = (() => {
  const table: Record<string, CharacterVoiceProfile> = {};
  for (const profile of Object.values(CHARACTER_VOICE_REGISTRY)) {
    // Only overwrite when profile.id === profile.portraitId so shared fallback portraitIds
    // (like 'enemy_ace' and 'enemy_comms') keep their canonical runtime profile.
    if (profile.id === profile.portraitId || !table[profile.portraitId]) {
      table[profile.portraitId] = {
        pitch: profile.runtime.pitch,
        rate: profile.runtime.rate,
        volume: profile.runtime.volume,
        gender: profile.runtime.gender,
        blipFreq: profile.runtime.blipFreq,
      };
    }
  }
  return table as Record<PortraitId, CharacterVoiceProfile>;
})();

/**
 * Dynamically register additional character voice generation profiles (e.g., 100 Arena Named Pilots)
 * into both `CHARACTER_VOICE_REGISTRY` and `RUNTIME_VOICE_PROFILES`.
 */
export function registerVoiceProfiles(profiles: readonly CharacterVoiceGenerationProfile[]): void {
  const reg = CHARACTER_VOICE_REGISTRY as Record<string, CharacterVoiceGenerationProfile>;
  for (const profile of profiles) {
    reg[profile.id] = profile;
    if (profile.id === profile.portraitId || !RUNTIME_VOICE_PROFILES[profile.portraitId]) {
      RUNTIME_VOICE_PROFILES[profile.portraitId] = {
        pitch: profile.runtime.pitch,
        rate: profile.runtime.rate,
        volume: profile.runtime.volume,
        gender: profile.runtime.gender,
        blipFreq: profile.runtime.blipFreq,
      };
    }
  }
}

/**
 * 1-to-1 manifest entry binding a generated (or quota-pending) voice clip file
 * to its exact character profile, spoken text, and Gemini TTS generation payload.
 */
export interface VoiceClipManifestEntry {
  voiceId: string;
  characterId: string;
  situationKey: string;
  text: string;
  outputPath: string;
  filterPreset: RadioFilterPresetId;
  actingDirectionJa: string;
  generateSpeechPayload: GenerateSpeechRequestPayload;
  status: 'generated' | 'pending_quota';
}

/**
 * Whether Arena mode voices (`arena_*`) whose AI MP3 clips are not yet in
 * `GENERATED_ARENA_VOICE_IDS` should fall back to browser Japanese speech synthesis
 * (`window.speechSynthesis`). Set to `false` once all Arena AI voices have been replaced
 * (or to force radio-squelch-only fallback without synthetic speech).
 */
export const ENABLE_ARENA_SPEECH_SYNTHESIS_FALLBACK = false;

/**
 * Set of `arena_*` voice IDs whose pre-generated Gemini TTS MP3 files are present
 * under `assets/audio/vo/<voiceId>.mp3`. Keeping this list explicit avoids 404
 * network errors for clips still pending TTS quota while immediately enabling
 * studio AI voice playback as soon as MP3s are added.
 */
export const GENERATED_ARENA_VOICE_IDS: ReadonlySet<string> = new Set<string>(
  Array.from({ length: 100 }, (_, i) => {
    const pad = String(i + 1).padStart(3, '0');
    return [`arena_${pad}_intro`, `arena_${pad}_taunt`, `arena_${pad}_defeat`];
  }).flat()
);

export function isArenaVoiceClipAvailable(voiceId: string): boolean {
  return GENERATED_ARENA_VOICE_IDS.has(voiceId);
}

const VOICE_CLIP_MANIFEST_MAP = new Map<string, VoiceClipManifestEntry>();

export function registerVoiceClipManifest(entries: readonly VoiceClipManifestEntry[]): void {
  for (const entry of entries) {
    VOICE_CLIP_MANIFEST_MAP.set(entry.voiceId, entry);
  }
}

export function getVoiceClipManifest(voiceId?: string): VoiceClipManifestEntry[] {
  if (voiceId) {
    const found = VOICE_CLIP_MANIFEST_MAP.get(voiceId);
    return found ? [found] : [];
  }
  return Array.from(VOICE_CLIP_MANIFEST_MAP.values());
}



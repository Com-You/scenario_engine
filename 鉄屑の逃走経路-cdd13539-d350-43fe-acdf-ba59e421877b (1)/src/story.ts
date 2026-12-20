import {
  DefenseMissionConfig,
  EnemyArchetypeRole,
  ExtractionRouteId,
  MapId,
  MissionTargetConfig,
  MissionType,
  PilotGender,
} from './types.js';
import { PortraitId } from './portraits.js';

export interface CharacterProfile {
  id: PortraitId;
  name: string;
  callsign: string;
  role: string;
  faction: string;
  age: string;
  machine: string;
  bio: string;
  quote: string;
}

export interface DialogueLine {
  speaker: PortraitId;
  text: string;
  voiceId?: string;
  sceneTag?: string;
  cameraShot?: number;
}

export type EnemyVariantId =
  | 'corp_guard'
  | 'ace_scout'
  | 'audit_striker'
  | 'ace_phantom'
  | 'ndc_bastion'
  | 'ace_warden'
  | 'frost_sentinel'
  | 'ace_wolf'
  | 'aegis_core'
  | 'ace_kurogane'
  | 'purge_elite'
  | 'ace_kurogane_final';

export type EnemyTier = 'grunt' | 'specialist' | 'elite' | 'ace';

export type AceComboStyle =
  | 'none'
  | 'strafe_burst'
  | 'aerial_snipe'
  | 'barrage_salvo'
  | 'blade_rush'
  | 'kurogane_blade'
  | 'kurogane_final';

export interface EnemyVariantConfig {
  id: EnemyVariantId;
  displayName: string;
  baseRole: EnemyArchetypeRole;
  tier: EnemyTier;
  isAce: boolean;
  pilotGender?: PilotGender;
  armorTint: number;
  accentTint: number;
  visorColor: number;
  hpMult: number;
  speedMult: number;
  scaleMult: number;
  bountyBonus: number;
  baseSpeedOverride?: number;
  dashSpeedMult?: number;
  dashCdMult?: number;
  flightCdMult?: number;
  flightDurMult?: number;
  maxAltOverride?: number;
  fuelMult?: number;
  fireRateMult?: number;
  damageMult?: number;
  spreadMult?: number;
  leadFactor?: number;
  reactionDelay?: number;
  aggression?: number;
  comboStyle?: AceComboStyle;
  meleeBladeColor?: number;
  exhaustColor?: number;
  guaranteedDropPartId?: string;
  spotDialogue?: DialogueLine;
  defeatDialogue?: DialogueLine;
}

export interface ChapterEnemyOverride {
  spawnIndex: number; // index into MAP_SCENARIOS[map].enemySpawns
  variantId: EnemyVariantId;
}

export interface ChapterClearCondition {
  missionType: MissionType;
  missionTypeLabel: string;
  summary: string;
  eliminateAll?: boolean;
  requiredIntel?: number;
  requiredLootValue?: number;
  requiredKills?: number;
  requireAceDefeat?: boolean;
  aceVariantId?: EnemyVariantId;
  aceLabel?: string;
  destructibleTargets?: MissionTargetConfig[];
  defenseConfig?: DefenseMissionConfig;
  phase2Summary?: string;
  phase2Radio?: DialogueLine;
  phase2AceSpawn?: { x: number; z: number; variantId: EnemyVariantId };
  phase2Escorts?: Array<{ x: number; z: number; role: EnemyArchetypeRole; variantId?: EnemyVariantId }>;
  requiredRouteId?: ExtractionRouteId;
  requiredRouteName?: string;
}

export interface CampaignChapter {
  chapterNum: number; // 1..6
  mapId: MapId;
  chapterTitle: string;
  subtitle: string;
  dateCode: string;
  missionObjective: string;
  clearCondition: ChapterClearCondition;
  threatIntel: string;
  clearBonusCredits: number;
  unlockedPartIds: string[];
  preBriefing: DialogueLine[];
  radioStart: DialogueLine;
  radioIntel: DialogueLine;
  radioLowArmor: DialogueLine;
  radioEject: DialogueLine;
  radioExtractStart: DialogueLine;
  epilogueSuccess: DialogueLine[];
  epilogueFail: DialogueLine;
  chronicleSummary: string;
  enemyOverrides: ChapterEnemyOverride[];
}

export const CHARACTER_PROFILES: CharacterProfile[] = [
  {
    id: 'ren',
    name: 'レン・カガミ',
    callsign: 'ハウンド01',
    role: '主人公 / 独立傭兵小隊「ハウンド・ゼロ」隊長',
    faction: '独立傭兵（元NDC第4機甲偵察大隊）',
    age: '32歳',
    machine: 'MK-IV改「ラスティハウンド」',
    bio: '12年続く辺境紛争「アッシュベルト戦役」を生き延びた寡黙なベテラン操縦士。かつて所属した中隊が上層部の偽装作戦で壊滅して以来、どの勢力にも属さず廃戦区から資材を回収して糊口を凌いでいる。緊急脱出時の歩兵戦闘術にも長ける。',
    quote: '「大義も勲章も燃料にはならない。生きて帰った奴だけが、次の朝を迎えられる。」',
  },
  {
    id: 'sara',
    name: 'サラ・ヴェンツ',
    callsign: 'モグラ02',
    role: '相棒・僚機パイロット / 電子戦・暗号解析担当',
    faction: '独立傭兵（元CRC通信監査部）',
    age: '26歳',
    machine: '2号機「アイアンモグラ」（任務に応じ換装）',
    bio: 'カドミウム重工連合（CRC）の元暗号解析官。企業連合と北方防衛評議会が裏で戦況を操作している不正データに触れたことで追放され、レンに命を救われた。戦闘中は2号機で援護射撃と電子戦を担い、戦区の機密端末を解析する。',
    quote: '「通信傍受完了。――レン、これただのジャンクじゃない。戦争を終わらせないための設計図よ。」',
  },
  {
    id: 'gordo',
    name: 'ゴルド・バルガス',
    callsign: 'アンカー親父',
    role: '闇整備士・パーツブローカー / 拠点管理人',
    faction: '廃品集積基地「錆びた錨」店主',
    age: '54歳',
    machine: '整備クレーン＆裏ルート通信網',
    bio: '左目をかつての戦傷で失った老練の整備士。量産歩行機のフレーム構造を熟知しており、戦場から持ち帰った残骸を即座に換金・改造する腕を持つ。口の悪さとは裏腹に、レンとサラを実の子のように気遣っている。',
    quote: '「機体は鉄屑でも直せるが、パイロットの代わりは利かねぇ。死ぬ前にベイルアウトしろよ！」',
  },
  {
    id: 'kurogane',
    name: 'ヴァルター・クロガネ',
    callsign: '黒鉄の猟犬（AUDIT-01）',
    role: '黒鉄監査局・特務粛清隊長 / ライバル',
    faction: '機密粛清機関「黒鉄監査局」',
    age: '38歳',
    machine: '特務カスタム歩行機「ブラック・ハウンド」',
    bio: 'かつてレンと同じ中隊で背中を預け合った元戦友。現在は二大勢力の裏で戦争経済を維持する「黒鉄監査局」の特務粛清隊長として、機密に触れた者を容赦なく排除する。感情を排した冷徹な戦術と圧倒的な操縦技術でレンたちの前に立ち塞がる。',
    quote: '「久しぶりだな、カガミ。辺境の均衡を乱す雑音は――俺が直々に始末する。」',
  },
  {
    id: 'elena',
    name: 'エレナ・ロストワ',
    callsign: '灰色の鴉（GRAY-CROW）',
    role: '独立情報屋・地下通信網「フリー・ウェーブ」連絡員',
    faction: '無所属（元戦時報道官）',
    age: '29歳',
    machine: '移動中継バン・暗号通信衛星回線',
    bio: '検閲で揉み消された戦場の真実を外部世界へ届けるため暗躍する情報屋。レンたちが第09戦区で回収した暗号断片に気づき接触してくる。各戦区の機密端末座標を提供し、最終的な外海脱出と告発作戦を手引きする。',
    quote: '「この戦争は誰かの帳簿のために続いている。証拠を海の外へ運び出せば、世界は目を背けられない。」',
  },
];

export const ENEMY_VARIANTS: Record<EnemyVariantId, EnemyVariantConfig> = {
  corp_guard: {
    id: 'corp_guard',
    displayName: 'CRC企業警備機',
    baseRole: 'trooper',
    tier: 'grunt',
    isAce: false,
    armorTint: 0x424d54,
    accentTint: 0xc99c32,
    visorColor: 0xffd23a,
    hpMult: 1.08,
    speedMult: 1.02,
    scaleMult: 1.02,
    bountyBonus: 40,
    dashCdMult: 1.05,
    flightCdMult: 1.1,
    spreadMult: 1.25,
    leadFactor: 0.18,
    reactionDelay: 0.42,
    aggression: 0.72,
    comboStyle: 'none',
    exhaustColor: 0xff9d42,
  },
  ace_scout: {
    id: 'ace_scout',
    displayName: '★先遣隊長「ハウンド・スカウト」',
    baseRole: 'recon',
    tier: 'ace',
    isAce: true,
    pilotGender: 'male',
    armorTint: 0x2b363d,
    accentTint: 0xe6a82e,
    visorColor: 0xffe04a,
    hpMult: 3.55,
    speedMult: 1.24,
    scaleMult: 1.08,
    bountyBonus: 260,
    dashSpeedMult: 2.18,
    dashCdMult: 0.44,
    flightCdMult: 0.52,
    flightDurMult: 1.3,
    maxAltOverride: 24,
    fuelMult: 1.65,
    fireRateMult: 0.72,
    damageMult: 1.22,
    spreadMult: 0.62,
    leadFactor: 0.72,
    reactionDelay: 0.12,
    aggression: 1.25,
    comboStyle: 'strafe_burst',
    exhaustColor: 0xffe04a,
    guaranteedDropPartId: 'wpn_crc_carbine',
    spotDialogue: {
      speaker: 'enemy_ace',
      voiceId: 'ace_scout_spot',
      text: '「第09戦区の無許可スカベンジャーを確認！ 機密端末には指一本触れさせるな！」',
    },
    defeatDialogue: {
      speaker: 'sara',
      voiceId: 'ace_scout_defeat',
      text: '「CRC先遣隊長機を撃破！ 残骸から企業警備隊の制式カービンを回収できたわ！」',
    },
  },
  audit_striker: {
    id: 'audit_striker',
    displayName: '◆監査局・高機動強襲機',
    baseRole: 'bruiser',
    tier: 'elite',
    isAce: false,
    armorTint: 0x26282e,
    accentTint: 0xa82e28,
    visorColor: 0xff3b28,
    hpMult: 1.38,
    speedMult: 1.12,
    scaleMult: 1.05,
    bountyBonus: 80,
    dashSpeedMult: 2.08,
    dashCdMult: 0.74,
    flightCdMult: 0.82,
    fuelMult: 1.25,
    fireRateMult: 0.88,
    damageMult: 1.12,
    spreadMult: 0.82,
    leadFactor: 0.56,
    reactionDelay: 0.22,
    aggression: 1.08,
    comboStyle: 'none',
    exhaustColor: 0xff5238,
  },
  ace_phantom: {
    id: 'ace_phantom',
    displayName: '★特務狙撃手「ファントム・アイ」',
    baseRole: 'sniper',
    tier: 'ace',
    isAce: true,
    pilotGender: 'female',
    armorTint: 0x1e242b,
    accentTint: 0xd93829,
    visorColor: 0xff3355,
    hpMult: 3.9,
    speedMult: 1.22,
    scaleMult: 1.09,
    bountyBonus: 320,
    dashSpeedMult: 2.15,
    dashCdMult: 0.48,
    flightCdMult: 0.42,
    flightDurMult: 1.55,
    maxAltOverride: 32,
    fuelMult: 1.8,
    fireRateMult: 0.74,
    damageMult: 1.25,
    spreadMult: 0.42,
    leadFactor: 0.86,
    reactionDelay: 0.1,
    aggression: 1.18,
    comboStyle: 'aerial_snipe',
    exhaustColor: 0xff3366,
    guaranteedDropPartId: 'wpn_phantom_rail',
    spotDialogue: {
      speaker: 'enemy_ace',
      voiceId: 'ace_phantom_spot',
      text: '「監査局特務狙撃班、目標捕捉。高架の上から、その首を撃ち抜いてあげる。」',
    },
    defeatDialogue: {
      speaker: 'sara',
      voiceId: 'ace_phantom_defeat',
      text: '「狙撃エース『ファントム・アイ』撃破！ 高架の制空権を取り戻したわ、レン！」',
    },
  },
  ndc_bastion: {
    id: 'ndc_bastion',
    displayName: '◆NDC要塞砲撃機',
    baseRole: 'artillery',
    tier: 'elite',
    isAce: false,
    armorTint: 0x6b583e,
    accentTint: 0xb54e24,
    visorColor: 0xff9233,
    hpMult: 1.42,
    speedMult: 1.06,
    scaleMult: 1.06,
    bountyBonus: 85,
    dashCdMult: 0.82,
    flightCdMult: 0.78,
    maxAltOverride: 24,
    fuelMult: 1.2,
    fireRateMult: 0.86,
    damageMult: 1.12,
    spreadMult: 0.84,
    leadFactor: 0.52,
    reactionDelay: 0.25,
    aggression: 0.98,
    comboStyle: 'none',
    exhaustColor: 0xff9a38,
  },
  ace_warden: {
    id: 'ace_warden',
    displayName: '★要塞司令官「レッド・ウォードン」',
    baseRole: 'heavy',
    tier: 'ace',
    isAce: true,
    pilotGender: 'male',
    armorTint: 0x5c2b21,
    accentTint: 0xd49b35,
    visorColor: 0xffaa2b,
    hpMult: 2.25,
    speedMult: 1.25,
    scaleMult: 1.12,
    bountyBonus: 380,
    baseSpeedOverride: 15.8,
    dashSpeedMult: 2.05,
    dashCdMult: 0.52,
    flightCdMult: 0.62,
    flightDurMult: 1.25,
    maxAltOverride: 20,
    fuelMult: 1.75,
    fireRateMult: 0.76,
    damageMult: 1.22,
    spreadMult: 0.68,
    leadFactor: 0.72,
    reactionDelay: 0.14,
    aggression: 1.22,
    comboStyle: 'barrage_salvo',
    exhaustColor: 0xff8828,
    guaranteedDropPartId: 'shd_bastion_mortar',
    spotDialogue: {
      speaker: 'enemy_ace',
      voiceId: 'ace_warden_spot',
      text: '「赤砂要塞を荒らす鼠どもめ！ NDC第7砲兵大隊の火力で灰にしてくれる！」',
    },
    defeatDialogue: {
      speaker: 'ren',
      voiceId: 'ace_warden_defeat',
      text: '「要塞司令機、沈黙確認。これで偽装砲撃ログを持ち帰れる。」',
    },
  },
  frost_sentinel: {
    id: 'frost_sentinel',
    displayName: '◆極寒仕様・重装警備機',
    baseRole: 'heavy',
    tier: 'elite',
    isAce: false,
    armorTint: 0x627380,
    accentTint: 0x3b8ea8,
    visorColor: 0x67f0ff,
    hpMult: 1.32,
    speedMult: 1.08,
    scaleMult: 1.05,
    bountyBonus: 95,
    dashCdMult: 0.8,
    flightCdMult: 0.85,
    fuelMult: 1.22,
    fireRateMult: 0.88,
    damageMult: 1.1,
    spreadMult: 0.84,
    leadFactor: 0.54,
    reactionDelay: 0.24,
    aggression: 0.96,
    comboStyle: 'none',
    exhaustColor: 0x67f0ff,
  },
  ace_wolf: {
    id: 'ace_wolf',
    displayName: '★監査局副官「シルバー・ウルフ」',
    baseRole: 'bruiser',
    tier: 'ace',
    isAce: true,
    pilotGender: 'female',
    armorTint: 0x8d9aa6,
    accentTint: 0xc9342b,
    visorColor: 0x67f0ff,
    hpMult: 3.15,
    speedMult: 1.3,
    scaleMult: 1.1,
    bountyBonus: 420,
    baseSpeedOverride: 20.0,
    dashSpeedMult: 2.18,
    dashCdMult: 0.38,
    flightCdMult: 0.5,
    flightDurMult: 1.25,
    maxAltOverride: 24,
    fuelMult: 1.85,
    fireRateMult: 0.72,
    damageMult: 1.24,
    spreadMult: 0.65,
    leadFactor: 0.8,
    reactionDelay: 0.09,
    aggression: 1.38,
    comboStyle: 'blade_rush',
    meleeBladeColor: 0x48f2ff,
    exhaustColor: 0x67f0ff,
    guaranteedDropPartId: 'torso_frost_core',
    spotDialogue: {
      speaker: 'enemy_ace',
      voiceId: 'ace_wolf_spot',
      text: '「クロガネ隊長の命により、裏切り者をこの雪原に埋める。逃げ場はないわ！」',
    },
    defeatDialogue: {
      speaker: 'sara',
      voiceId: 'ace_wolf_defeat',
      text: '「監査局副官機を撃破！ 極寒仕様の高圧コアを回収したわ。急いで離脱しましょ！」',
    },
  },
  aegis_core: {
    id: 'aegis_core',
    displayName: '◆監査局・炉心防衛重機',
    baseRole: 'heavy',
    tier: 'elite',
    isAce: false,
    armorTint: 0x222933,
    accentTint: 0x36a3c7,
    visorColor: 0x4af0c8,
    hpMult: 1.45,
    speedMult: 1.08,
    scaleMult: 1.07,
    bountyBonus: 110,
    dashCdMult: 0.78,
    flightCdMult: 0.84,
    fuelMult: 1.28,
    fireRateMult: 0.86,
    damageMult: 1.14,
    spreadMult: 0.82,
    leadFactor: 0.56,
    reactionDelay: 0.22,
    aggression: 1.02,
    comboStyle: 'none',
    exhaustColor: 0x4af0c8,
  },
  ace_kurogane: {
    id: 'ace_kurogane',
    displayName: '★ヴァルター・クロガネ「黒鉄の猟犬」',
    baseRole: 'heavy',
    tier: 'ace',
    isAce: true,
    pilotGender: 'male',
    armorTint: 0x1a1a1f,
    accentTint: 0xd62828,
    visorColor: 0xff2820,
    hpMult: 2.68,
    speedMult: 1.25,
    scaleMult: 1.13,
    bountyBonus: 560,
    baseSpeedOverride: 20.5,
    dashSpeedMult: 2.2,
    dashCdMult: 0.34,
    flightCdMult: 0.44,
    flightDurMult: 1.45,
    maxAltOverride: 28,
    fuelMult: 2.1,
    fireRateMult: 0.68,
    damageMult: 1.28,
    spreadMult: 0.52,
    leadFactor: 0.88,
    reactionDelay: 0.07,
    aggression: 1.45,
    comboStyle: 'kurogane_blade',
    meleeBladeColor: 0xff2b38,
    exhaustColor: 0xff3b28,
    guaranteedDropPartId: 'wpn_kurogane_blade',
    spotDialogue: {
      speaker: 'kurogane',
      voiceId: 'ace_kurogane_spot',
      text: '「やはり来たな、カガミ。――オメガ・シンドロームの炉心は渡さん。ここで終わらせろ！」',
    },
    defeatDialogue: {
      speaker: 'kurogane',
      voiceId: 'ace_kurogane_defeat',
      text: '「くっ……装甲が……！ だが逃がしはせんぞ、カガミ……海岸ドックで決着をつけてやる！」',
    },
  },
  purge_elite: {
    id: 'purge_elite',
    displayName: '◆黒鉄監査局・粛清特務機',
    baseRole: 'recon',
    tier: 'elite',
    isAce: false,
    armorTint: 0x1d1b20,
    accentTint: 0xc92c2c,
    visorColor: 0xff4040,
    hpMult: 1.65,
    speedMult: 1.14,
    scaleMult: 1.06,
    bountyBonus: 130,
    dashSpeedMult: 2.12,
    dashCdMult: 0.68,
    flightCdMult: 0.72,
    maxAltOverride: 24,
    fuelMult: 1.35,
    fireRateMult: 0.82,
    damageMult: 1.15,
    spreadMult: 0.76,
    leadFactor: 0.64,
    reactionDelay: 0.16,
    aggression: 1.16,
    comboStyle: 'none',
    exhaustColor: 0xff4040,
  },
  ace_kurogane_final: {
    id: 'ace_kurogane_final',
    displayName: '★クロガネ最終仕様「黒鉄の猟犬・改」',
    baseRole: 'heavy',
    tier: 'ace',
    isAce: true,
    pilotGender: 'male',
    armorTint: 0x141317,
    accentTint: 0xff3b28,
    visorColor: 0xffd23a,
    hpMult: 3.35,
    speedMult: 1.28,
    scaleMult: 1.16,
    bountyBonus: 800,
    baseSpeedOverride: 22.5,
    dashSpeedMult: 2.25,
    dashCdMult: 0.28,
    flightCdMult: 0.36,
    flightDurMult: 1.6,
    maxAltOverride: 32,
    fuelMult: 2.4,
    fireRateMult: 0.62,
    damageMult: 1.34,
    spreadMult: 0.45,
    leadFactor: 0.94,
    reactionDelay: 0.05,
    aggression: 1.55,
    comboStyle: 'kurogane_final',
    meleeBladeColor: 0xff2b38,
    exhaustColor: 0xffd23a,
    guaranteedDropPartId: 'leg_kurogane_stride',
    spotDialogue: {
      speaker: 'kurogane',
      voiceId: 'ace_kurogane_final_spot',
      text: '「これが最後だ、カガミ！ お前たちの理想が、この戦場の鉄屑に勝てるか試させてもらう！」',
    },
    defeatDialogue: {
      speaker: 'kurogane',
      voiceId: 'ace_kurogane_final_defeat',
      text: '「……見事だ、レン。……お前なら、この終わらない戦記に終止符を打てるかもしれんな……」',
    },
  },
};

export const CAMPAIGN_CHAPTERS: CampaignChapter[] = [
  {
    chapterNum: 1,
    mapId: 'rustbelt',
    chapterTitle: '第1章「灰燼の殲滅戦」',
    subtitle: 'CHAPTER 01 // ASHES OF SECTOR-09',
    dateCode: '2148.10.04 — 辺境第09廃鉱戦区',
    missionObjective: '停戦区画の精錬所を違法占拠したCRC警備隊と先遣隊長機を殲滅し、戦区を制圧せよ。',
    clearCondition: {
      missionType: 'annihilation',
      missionTypeLabel: '殲滅戦',
      summary: '戦区内のCRC警備部隊（全機）＆ ★ハウンド・スカウトを殲滅',
      eliminateAll: true,
      requireAceDefeat: true,
      aceVariantId: 'ace_scout',
      aceLabel: '★ハウンド・スカウト',
    },
    threatIntel: '敵勢力: CRC企業警備隊 / 特異機: ★先遣隊長「ハウンド・スカウト」',
    clearBonusCredits: 450,
    unlockedPartIds: ['wpn_crc_carbine'],
    preBriefing: [
      {
        speaker: 'narrator',
        voiceId: 'ch1_pre_0',
        sceneTag: 'PROLOGUE // 2148年・辺境アッシュベルト',
        cameraShot: 0,
        text: '西暦2148年。軍需企業連合CRCと北方軍事評議会NDCが争う辺境紛争は、12年もの間終わりを見せていない。荒廃した工業戦区アッシュベルトでは、独立傭兵たちが鉄屑を拾い、今日を生き延びていた。',
      },
      {
        speaker: 'narrator',
        voiceId: 'ch1_pre_1',
        sceneTag: 'BASE ANCHOR // 独立傭兵小隊「ハウンド・ゼロ」',
        cameraShot: 1,
        text: '偽装作戦でかつての中隊を失った元NDC偵察兵レン・カガミ。企業連合の不正会計に触れ追放された元暗号官サラ・ヴェンツ。二人は老整備士ゴルドの廃品基地「錆びた錨」を拠点に、傭兵小隊ハウンド・ゼロを組んでいた。',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch1_pre_2',
        sceneTag: 'BRIEFING // 第09廃鉱精錬所 衛星解析',
        cameraShot: 2,
        text: '「レン、サラ、稼ぎ口が来たぞ。第09廃鉱精錬所にCRCの警備隊が居座ってやがる。もともと両軍の停戦緩衝エリアだが、自治領からの掃討依頼だ。連中を追い払えば、当面の燃料と弾薬代は丸ごと出るぜ。」',
      },
      {
        speaker: 'sara',
        voiceId: 'ch1_pre_3',
        sceneTag: 'SIGNAL INTERCEPT // 停戦区画の異常暗号',
        cameraShot: 3,
        text: '「でも奇妙なのよ、レン。あそこは資源が枯れた廃鉱なのに、さっきから軍の正規回線じゃない特殊な暗号波が飛び交ってるの。ただの警備任務にしては、CRCの布陣が厳重すぎるわ。」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch1_pre_4',
        sceneTag: 'TACTICAL NOTE // 先遣隊長機・緊急脱出',
        cameraShot: 4,
        text: '「敵の先遣隊長機ハウンド・スカウトも出てる。正面から撃ち合わず、スラスター機動で側面を取れ。もし装甲が限界なら、死ぬ前にベイルアウトして予備機へ乗り換えろよ！」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch1_pre_5',
        sceneTag: 'LAUNCH SEQUENCE // ラスティハウンド起動',
        cameraShot: 0,
        text: '「裏に何があろうと、報酬が出るなら仕事はやる。サラ、2号機のセンサーを最大にしろ。精錬所の敵部隊と隊長機を殲滅し、第09戦区を制圧する。」',
      },
    ],
    radioStart: {
      speaker: 'sara',
      voiceId: 'ch1_r_start',
      text: '「第09精錬所へ降下完了。CRC警備隊の展開を確認――全敵機と先遣隊長機を殲滅して、戦区を制圧するわよ！」',
    },
    radioIntel: {
      speaker: 'sara',
      voiceId: 'ch1_r_intel',
      text: '「暗号端末を回収！ ちょっと待って……この命令書の署名、『黒鉄監査局』？ CRCでもNDCでもない裏機関が、なぜ停戦区画に……！」',
    },
    radioLowArmor: {
      speaker: 'gordo',
      voiceId: 'ch1_r_low',
      text: '「おいレン、胴体装甲が限界だぞ！ 無理すんな、ヤバくなったらEキー長押しでベイルアウトしろ！」',
    },
    radioEject: {
      speaker: 'ren',
      voiceId: 'ch1_r_eject',
      text: '「緊急脱出完了……！ 機体は失ったが、まだ戦える。予備機か2号機へ合流する！」',
    },
    radioExtractStart: {
      speaker: 'sara',
      voiceId: 'ch1_r_extract',
      text: '「CRC警備隊の殲滅を確認！ 第09戦区の制圧完了よ、基地へ帰投しよう、レン！」',
    },
    epilogueSuccess: [
      {
        speaker: 'sara',
        voiceId: 'ch1_epi_0',
        sceneTag: 'DEBRIEFING // 敵残骸より暗号ログ復号',
        cameraShot: 1,
        text: '「無事に戻ったわね……！ 撃破した先遣隊長機の記録を復号したんだけど、とんでもないことが分かったの。CRCを動かしていたのは『黒鉄監査局』っていう謎の機関で、極秘計画『オメガ・シンドローム』の暗号座標が隠されていたわ！」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch1_epi_1',
        sceneTag: 'HANGAR // 整備ドック「錆びた錨」',
        cameraShot: 2,
        text: '「黒鉄監査局だと？ 戦場の噂じゃ聞いたことがあるぜ。CRCとNDCのどちらにも属さず、都合の悪い証拠も目撃者も丸ごと消し去る闇の粛清機関だ……。」',
      },
      {
        speaker: 'elena',
        voiceId: 'ch1_epi_2',
        sceneTag: 'INCOMING ENCRYPTED CALL // 灰色の鴉',
        cameraShot: 3,
        text: '「突然の暗号通信、失礼するわ、ハウンド01。私は独立情報屋『灰色の鴉』、エレナ・ロストワ。あなたたちが拾ったデータこそ、この戦争を12年間わざと長引かせてきた黒幕の尻尾よ。」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch1_epi_3',
        sceneTag: 'DECISION // 帰還後ブリーフィング',
        cameraShot: 0,
        text: '「……厄介な真実に触れたな。だが黒鉄監査局の記録を抜いた以上、黙っていても口封じに来る。情報屋、報酬を弾むなら手を組んでやる。次の目標座標を送れ。」',
      },
    ],
    epilogueFail: {
      speaker: 'gordo',
      voiceId: 'ch1_fail',
      sceneTag: 'RECOVERY // 緊急救難回収',
      cameraShot: 0,
      text: '「ったく、ボロボロじゃねぇか！ だが命があって何よりだ。機体を組み直して第09戦区へリベンジだぞ！」',
    },
    chronicleSummary: '第09廃鉱精錬所にてCRC企業警備隊と先遣隊長「ハウンド・スカウト」を殲滅。敵機の暗号ログから二大勢力の裏で戦争を操る「黒鉄監査局」と極秘計画「オメガ・シンドローム」の存在が発覚し、情報屋エレナとの共闘が始まった。',
    enemyOverrides: [
      { spawnIndex: 0, variantId: 'corp_guard' },
      { spawnIndex: 1, variantId: 'ace_scout' },
      { spawnIndex: 3, variantId: 'corp_guard' },
    ],
  },
  {
    chapterNum: 2,
    mapId: 'highway',
    chapterTitle: '第2章「高架通信網・破壊作戦」',
    subtitle: 'CHAPTER 02 // SKYWAY SABOTAGE',
    dateCode: '2148.10.09 — 旧首都・高架高速渓谷',
    missionObjective: '停戦交渉団の記録を封鎖している監査局の「妨害中継塔」3基を破壊し、通信網を解放せよ。',
    clearCondition: {
      missionType: 'destroy_targets',
      missionTypeLabel: '拠点破壊',
      summary: '監査局の「妨害中継塔」3基をすべて破壊',
      destructibleTargets: [
        { id: 'relay_w', label: '西側・妨害中継塔', kind: 'relay', x: -96, y: 0, z: 76, maxHp: 320, bounty: 220 },
        { id: 'relay_c', label: '中央・幹線中継塔', kind: 'relay', x: 0, y: 0, z: -24, maxHp: 360, bounty: 260 },
        { id: 'relay_e', label: '東北・高架中継塔', kind: 'relay', x: 100, y: 0, z: -88, maxHp: 320, bounty: 220 },
      ],
    },
    threatIntel: '敵勢力: 黒鉄監査局先遣隊 / 特異機: ★特務狙撃手「ファントム・アイ」',
    clearBonusCredits: 600,
    unlockedPartIds: ['wpn_phantom_rail'],
    preBriefing: [
      {
        speaker: 'narrator',
        voiceId: 'ch2_pre_0',
        sceneTag: 'CHRONICLE // 3年前の停戦交渉団・全滅事件',
        cameraShot: 0,
        text: '3年前、CRCとNDCは一度だけ停戦合意の寸前まで漕ぎ着けた。しかし和平交渉団を乗せた輸送機は、旧首都の高架渓谷上空で謎の爆発を起こし全滅。以来、和平の道は閉ざされたままである。',
      },
      {
        speaker: 'elena',
        voiceId: 'ch2_pre_1',
        sceneTag: 'INTEL LINK // 灰色の鴉 暗号回線',
        cameraShot: 1,
        text: '「第09戦区のデータで突き止めたわ。交渉団のブラックボックス記録が、今も高架渓谷の廃墟から微弱な救難信号を出しているの。けれど黒鉄監査局が3基の『妨害中継塔』で電波を封鎖している。中継塔を全部破壊すれば、私の衛星で記録を吸い上げられるわ！」',
      },
      {
        speaker: 'sara',
        voiceId: 'ch2_pre_2',
        sceneTag: 'TACTICAL SCAN // 高架構造データ＆通信割込',
        cameraShot: 2,
        text: '「高架の立体交差は死角が多くて、狙撃機が潜んでいるわ。スラスター飛行で高所を取りながら中継塔を叩くのが良さそう。……待って、強引な暗号回線の割り込み！ この識別コードは……！」',
      },
      {
        speaker: 'kurogane',
        voiceId: 'ch2_pre_3',
        sceneTag: 'HOSTILE INTERCEPT // AUDIT-01 ヴァルター・クロガネ',
        cameraShot: 3,
        text: '「久しぶりだな、カガミ。第09戦区の警備隊を片付けたのはお前だったか。黒鉄監査局の帳簿に手を伸ばせばどうなるか、元偵察兵のお前なら分かるはずだ。高架の瓦礫ごと黙らせてやる。」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch2_pre_4',
        sceneTag: 'COMMS // レン・カガミ 過去の因縁',
        cameraShot: 4,
        text: '「ヴァルター・クロガネ……！ かつて同じ第4偵察大隊で背中を預け合った男が、今は戦争を操る監査局の粛清隊長か。――あの日、中隊を見殺しにした連中の側に立った時点で、お前はもう戦友じゃない。」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch2_pre_5',
        sceneTag: 'LAUNCH SEQUENCE // 高架渓谷へ降下',
        cameraShot: 0,
        text: '「サラ、高架の上下に警戒しろ。クロガネの特務狙撃班が待ち構えている。妨害中継塔3基をすべて粉砕し、3年前の真実を暴くぞ。」',
      },
    ],
    radioStart: {
      speaker: 'sara',
      voiceId: 'ch2_r_start',
      text: '「高架渓谷へ突入！ 監査局の妨害中継塔3基をマーカー表示したわ――狙撃に気をつけながら全基破壊して！」',
    },
    radioIntel: {
      speaker: 'elena',
      voiceId: 'ch2_r_intel',
      text: '「妨害波が弱まってきたわ！ 交渉団の最後の発信を受信……事故じゃない、赤砂レーダー要塞からの長距離砲撃で撃墜されたのよ！」',
    },
    radioLowArmor: {
      speaker: 'sara',
      voiceId: 'ch2_r_low',
      text: '「レン、装甲が危険域よ！ 高架の柱を遮蔽に使って、無理なら緊急脱出を！」',
    },
    radioEject: {
      speaker: 'ren',
      voiceId: 'ch2_r_eject',
      text: '「機体放棄！ 瓦礫の陰を縫って予備機か僚機へ合流する……！」',
    },
    radioExtractStart: {
      speaker: 'elena',
      voiceId: 'ch2_r_extract',
      text: '「全中継塔の破壊を確認！ 封鎖網が崩壊したわ――交渉団の記録受信完了、作戦成功よ！」',
    },
    epilogueSuccess: [
      {
        speaker: 'sara',
        voiceId: 'ch2_epi_0',
        sceneTag: 'DEBRIEFING // 停戦交渉団ログ復号完了',
        cameraShot: 1,
        text: '「解読完了……！ やっぱり3年前の停戦交渉団は事故死なんかじゃないわ。NDCの『赤砂レーダー要塞』が、敵の奇襲に見せかけて交渉団の輸送機を撃墜していたの！」',
      },
      {
        speaker: 'elena',
        voiceId: 'ch2_epi_1',
        sceneTag: 'ANALYSIS // 偽装砲撃の弾道記録',
        cameraShot: 2,
        text: '「しかも砲撃命令を出したのはNDC正規軍ではなく、黒鉄監査局の特務コードだったわ。和平が成立してしまえば、両軍の軍需利権が吹き飛ぶから――戦争を終わらせないために交渉団を消したのよ。」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch2_epi_2',
        sceneTag: 'HANGAR // 新規パーツ解析',
        cameraShot: 3,
        text: '「くそっ、汚ねぇ真似をしやがる！ だが狙撃エースから上等なレールガンのパーツが取れたぞ。ショップに並べておいた、次は赤砂要塞だ、重火力を積んでいけ！」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch2_epi_3',
        sceneTag: 'NEXT TARGET // 第21戦区・赤砂要塞へ',
        cameraShot: 0,
        text: '「クロガネが要塞のログを消しに来る前に動く。次は赤砂レーダー要塞へ突入し、砲撃中枢と司令機を叩き潰す。」',
      },
    ],
    epilogueFail: {
      speaker: 'sara',
      voiceId: 'ch2_fail',
      sceneTag: 'RECOVERY // 緊急救難回収',
      cameraShot: 0,
      text: '「危なかった……！ 監査局の包囲網は手強いわね。ハンガーで装備を見直して、もう一度中継塔を破壊しに行こう。」',
    },
    chronicleSummary: '旧首都高架渓谷にて黒鉄監査局の妨害中継塔3基を粉砕し、狙撃エース「ファントム・アイ」の迎撃を突破。元戦友クロガネとの再会を経て、停戦交渉団抹殺の真相が赤砂レーダー要塞にあることを突き止めた。',
    enemyOverrides: [
      { spawnIndex: 1, variantId: 'audit_striker' },
      { spawnIndex: 2, variantId: 'audit_striker' },
      { spawnIndex: 3, variantId: 'ace_phantom' },
    ],
  },
  {
    chapterNum: 3,
    mapId: 'outpost',
    chapterTitle: '第3章「赤砂要塞・司令機強襲」',
    subtitle: 'CHAPTER 03 // RED-DUST ASSAULT',
    dateCode: '2148.10.16 — 赤砂前線レーダー要塞',
    missionObjective: '偽装砲撃の発信源「要塞レーダー中枢」を破壊し、司令官「レッド・ウォードン」を撃破せよ。',
    clearCondition: {
      missionType: 'ace_strike',
      missionTypeLabel: '強襲・エース戦',
      summary: '「要塞レーダー中枢」破壊 ＆ ★レッド・ウォードン撃破',
      requireAceDefeat: true,
      aceVariantId: 'ace_warden',
      aceLabel: '★レッド・ウォードン',
      destructibleTargets: [
        { id: 'radar_core', label: '要塞レーダー中枢', kind: 'radar', x: 0, y: 0, z: -88, maxHp: 560, bounty: 400 },
      ],
    },
    threatIntel: '敵勢力: NDC要塞砲兵大隊 / 特異機: ★要塞司令官「レッド・ウォードン」',
    clearBonusCredits: 750,
    unlockedPartIds: ['shd_bastion_mortar'],
    preBriefing: [
      {
        speaker: 'narrator',
        voiceId: 'ch3_pre_0',
        sceneTag: 'CHRONICLE // 赤砂盆地・第21戦区',
        cameraShot: 0,
        text: '赤褐色の砂塵が吹き荒れる前線盆地。そこに聳えるNDCの「赤砂レーダー要塞」は、表向きは国境監視基地だが、実態は停戦のたびに偽装砲撃で戦火を再燃させる発火装置だった。',
      },
      {
        speaker: 'elena',
        voiceId: 'ch3_pre_1',
        sceneTag: 'INTEL BRIEF // 偽装砲撃網の遮断',
        cameraShot: 1,
        text: '「交渉団の記録と照合した結果、この要塞が過去5回も停戦を潰してきた証拠が揃ったわ。中央の『要塞レーダー中枢』を破壊して砲撃指令網を止め、司令官の機体から砲撃ログを奪って！」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch3_pre_2',
        sceneTag: 'TACTICAL BRIEF // 砲兵大隊の攻略法',
        cameraShot: 2,
        text: '「相手はNDC第7砲兵大隊の重装機と砲撃機だ。正面から突っ込めば弾幕で蜂の巣になるぜ。砂塵の岩場を使って側面へ回り込み、レーダー中枢から先に崩すのが定石だ。」',
      },
      {
        speaker: 'sara',
        voiceId: 'ch3_pre_3',
        sceneTag: 'THREAT ALERT // 要塞司令官レッド・ウォードン',
        cameraShot: 3,
        text: '「要塞司令官『レッド・ウォードン』の重装機が出撃待機中よ。……レン、あいつはかつてあなたの中隊を偽装作戦の囮に仕立てた上層部と同じ派閥の人間だわ。」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch3_pre_4',
        sceneTag: 'LAUNCH SEQUENCE // 要塞強襲開始',
        cameraShot: 4,
        text: '「私怨で動くつもりはない。だが、偽りの砲撃でこれ以上兵士をすり潰させるわけにはいかない。サラ、援護を頼む。赤砂要塞の中枢と司令機をまとめて叩き落とすぞ。」',
      },
    ],
    radioStart: {
      speaker: 'sara',
      voiceId: 'ch3_r_start',
      text: '「赤砂要塞へ降下完了！ 砲撃機の弾幕に気をつけて。中央の要塞レーダー中枢と司令官レッド・ウォードンを撃破するわよ！」',
    },
    radioIntel: {
      speaker: 'sara',
      voiceId: 'ch3_r_intel',
      text: '「要塞の補給ログを傍受！ ――嘘でしょ、NDCが撃っている砲弾も燃料も、敵国CRCの工場から極北基地経由で横流しされていたわ！」',
    },
    radioLowArmor: {
      speaker: 'gordo',
      voiceId: 'ch3_r_low',
      text: '「要塞砲の直撃は洒落にならんぞ！ 装甲が薄いなら一度引いて体勢を立て直せ！」',
    },
    radioEject: {
      speaker: 'ren',
      voiceId: 'ch3_r_eject',
      text: '「くそっ、要塞の弾幕が厚い……！ 緊急脱出、予備機か2号機で戦線を立て直す！」',
    },
    radioExtractStart: {
      speaker: 'sara',
      voiceId: 'ch3_r_extract',
      text: '「要塞レーダー中枢の破壊と司令官機の撃破を確認！ 赤砂要塞、完全沈黙よ！」',
    },
    epilogueSuccess: [
      {
        speaker: 'elena',
        voiceId: 'ch3_epi_0',
        sceneTag: 'DEBRIEFING // 禁断の補給ルート発覚',
        cameraShot: 1,
        text: '「見事よ、二人とも！ 要塞から回収した砲弾の製造番号を照合したら、すべて敵国CRCの工場製だったわ。表向きは敵同士の両軍上層部が、極北の『凍土補給廠』で裏取引をしていたのよ！」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch3_epi_1',
        sceneTag: 'HANGAR // 錆びた錨',
        cameraShot: 2,
        text: '「表では殺し合いを演じ、裏では燃料と弾薬を融通し合って戦場の兵士だけを消耗させていたか……。俺の中隊も、奴らの帳尻合わせの駒に過ぎなかったわけだ。」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch3_epi_2',
        sceneTag: 'WORKSHOP // 寒冷地整備',
        cameraShot: 3,
        text: '「胸糞の悪い話だな。だが決定的証拠はもう目の前だ。極北の吹雪に耐えられるよう脚部と冷却系を仕上げてやる。新装備も組んでいけ！」',
      },
      {
        speaker: 'sara',
        voiceId: 'ch3_epi_3',
        sceneTag: 'URGENT SOS // 極北・第27戦区からの救難信号',
        cameraShot: 0,
        text: '「大変よ、レン！ エレナの輸送艇『グレイ・アーク』が凍土基地から密約台帳を奪取した直後、監査局の追撃を受けて不時着したわ！ 今すぐ救援に向かって、輸送艇を守り抜くのよ！」',
      },
    ],
    epilogueFail: {
      speaker: 'gordo',
      voiceId: 'ch3_fail',
      sceneTag: 'RECOVERY // 緊急救難回収',
      cameraShot: 0,
      text: '「要塞の火力は伊達じゃねぇな。肩部武装や装甲を強化して、もう一度赤砂に風穴を開けてやれ！」',
    },
    chronicleSummary: '赤砂レーダー要塞の重砲網を突破し、レーダー中枢を破壊するとともに司令官「レッド・ウォードン」を撃破。対立する二大勢力が極北の凍土補給廠で裏取引を行っていた事実が暴かれた。',
    enemyOverrides: [
      { spawnIndex: 1, variantId: 'ndc_bastion' },
      { spawnIndex: 2, variantId: 'ndc_bastion' },
      { spawnIndex: 4, variantId: 'ace_warden' },
    ],
  },
  {
    chapterNum: 4,
    mapId: 'frostbase',
    chapterTitle: '第4章「凍土基地・輸送艇防衛」',
    subtitle: 'CHAPTER 04 // FROSTED DEFENSE',
    dateCode: '2148.10.23 — 極北・凍土補給廠',
    missionObjective: '密約台帳を積んで不時着した味方輸送艇「グレイ・アーク」を、監査局の3波にわたる攻勢から90秒間死守せよ。',
    clearCondition: {
      missionType: 'defense',
      missionTypeLabel: '防衛戦',
      summary: '輸送艇「グレイ・アーク」を90秒間防衛（または全3波撃退）',
      defenseConfig: {
        label: '味方輸送艇「グレイ・アーク」',
        x: 0,
        z: 120,
        maxHp: 1200,
        durationSec: 90,
        waves: [
          {
            delaySec: 0,
            announceText: '第1波 敵先遣隊が輸送艇へ接近中！ 迎撃せよ！',
            spawns: [],
          },
          {
            delaySec: 28,
            announceText: '第2波 監査局の重装警備部隊と支援戦車隊が増援展開！ 輸送艇を守り抜け！',
            spawns: [
              { x: -64, z: 24, role: 'heavy', variantId: 'frost_sentinel' },
              { x: 64, z: 24, role: 'bruiser' },
              { x: 0, z: 8, role: 'recon' },
              { x: -32, z: 18, role: 'tank' },
            ],
          },
          {
            delaySec: 56,
            announceText: '最終第3波 ★監査局副官「シルバー・ウルフ」強襲部隊が出現！',
            spawns: [
              { x: 0, z: 4, role: 'bruiser', variantId: 'ace_wolf' },
              { x: -56, z: 32, role: 'heavy', variantId: 'frost_sentinel' },
              { x: 56, z: 32, role: 'trooper' },
              { x: 36, z: 22, role: 'tank' },
            ],
          },
        ],
      },
    },
    threatIntel: '敵勢力: 極寒警備部隊＆監査局追撃隊 / 第3波ボス: ★監査局副官「シルバー・ウルフ」',
    clearBonusCredits: 900,
    unlockedPartIds: ['torso_frost_core'],
    preBriefing: [
      {
        speaker: 'narrator',
        voiceId: 'ch4_pre_0',
        sceneTag: 'CHRONICLE // 極北凍土・第27戦区',
        cameraShot: 0,
        text: '白銀の吹雪に閉ざされた極北の凍土補給廠。こここそCRCとNDCが密約を結んでいた秘密の物資中継点だった。エレナの輸送艇グレイ・アークは密約台帳を奪取した直後、追撃を受けて雪原へ不時着した。',
      },
      {
        speaker: 'sara',
        voiceId: 'ch4_pre_1',
        sceneTag: 'SIGNAL ANALYSIS // グレイ・アーク離陸カウント',
        cameraShot: 1,
        text: '「輸送艇のエンジン再起動まであと90秒かかるわ！ 艇内には両軍首脳の電子署名が入った密約台帳が積まれているの。これが燃やされたら、今までの戦いが全部無駄になるわ！」',
      },
      {
        speaker: 'elena',
        voiceId: 'ch4_pre_2',
        sceneTag: 'URGENT WARNING // 監査局追撃部隊',
        cameraShot: 2,
        text: '「気をつけて、レン。奪取を察知したクロガネが、腹心の監査局副官『シルバー・ウルフ』と3波の波状攻撃部隊を送り込んできたわ。90秒だけ、この雪原で輸送艇を守り抜いて！」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch4_pre_3',
        sceneTag: 'TACTICAL NOTE // 防衛ライン維持',
        cameraShot: 3,
        text: '「敵は一直線に輸送艇を狙ってくるぞ！ 先制射撃でこっちへ引きつけながら、近づく機体から確実に叩き落とせ。燃料ポッドで補給しながら雪原を駆け回れ！」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch4_pre_4',
        sceneTag: 'LAUNCH SEQUENCE // 氷原防衛展開',
        cameraShot: 4,
        text: '「了解した。シルバー・ウルフだろうと重装機だろうと、輸送艇には指一本触れさせない。サラ、防衛ラインを張るぞ。」',
      },
    ],
    radioStart: {
      speaker: 'sara',
      voiceId: 'ch4_r_start',
      text: '「凍土補給廠へ着地！ 輸送艇グレイ・アークの離陸まで90秒――監査局の攻勢を食い止めて！」',
    },
    radioIntel: {
      speaker: 'sara',
      voiceId: 'ch4_r_intel',
      text: '「密約台帳の緊急データを受信！ ……まずいわ、レン！ 監査局は証拠ごと辺境一帯を焼き払う計画『オメガ・シンドローム』を、地下反応炉で起動する気よ！」',
    },
    radioLowArmor: {
      speaker: 'sara',
      voiceId: 'ch4_r_low',
      text: '「機体の駆動系が凍りついてる……レン、無理をしないで、脱出の準備を！」',
    },
    radioEject: {
      speaker: 'ren',
      voiceId: 'ch4_r_eject',
      text: '「ベイルアウト！ 吹雪の中だが、まだ戦える。予備機か2号機へ急ぐ！」',
    },
    radioExtractStart: {
      speaker: 'gordo',
      voiceId: 'ch4_r_extract',
      text: '「輸送艇のエンジン全開だ！ グレイ・アーク離陸成功――防衛作戦、完全勝利だぜ！」',
    },
    epilogueSuccess: [
      {
        speaker: 'elena',
        voiceId: 'ch4_epi_0',
        sceneTag: 'EMERGENCY DEBRIEF // オメガ・シンドロームの正体',
        cameraShot: 1,
        text: '「輸送艇を守り抜いてくれてありがとう……！ 台帳の解析が終わったわ、最悪の事態よ。計画『オメガ・シンドローム』の正体は、旧地下反応炉の意図的な暴走爆破。証拠が漏れた瞬間、戦区ごと目撃者を全員消し去る最終処分計画だったの！」',
      },
      {
        speaker: 'sara',
        voiceId: 'ch4_epi_1',
        sceneTag: 'ALERT // 炉心臨界カウント開始',
        cameraShot: 2,
        text: '「地下反応炉の熱源反応が急上昇してる！ このまま臨界に達すれば、辺境の民間居住区も、ゴルドの基地も全部灰になってしまうわ！」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch4_epi_2',
        sceneTag: 'HANGAR // 決戦整備',
        cameraShot: 3,
        text: '「俺たちの基地も住民も丸ごと吹き飛ばす気かよ……！ レン、回収した極寒コアのパーツは即座に組み込めるぜ。地下反応炉へ殴り込んで暴走を止めるしかねぇな！」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch4_epi_3',
        sceneTag: 'RESOLVE // 第33戦区・地下反応炉へ',
        cameraShot: 0,
        text: '「ああ。炉心の底にはクロガネ本人が待っているはずだ。――あいつとの因縁も、この狂った計画も、地下で終わらせる。」',
      },
    ],
    epilogueFail: {
      speaker: 'elena',
      voiceId: 'ch4_fail',
      sceneTag: 'RECOVERY // 緊急救難回収',
      cameraShot: 0,
      text: '「輸送艇が撃破されてしまったわ……。装備を整えて、もう一度凍土の防衛戦をやり直しましょ。」',
    },
    chronicleSummary: '吹雪の極寒燃料廠にて監査局の波状攻撃と副官「シルバー・ウルフ」を退け、密約台帳を積んだ輸送艇「グレイ・アーク」を防衛。しかし監査局が地下反応炉を暴走させ辺境ごと証拠を抹消する計画「オメガ・シンドローム」を発動したことが判明した。',
    enemyOverrides: [],
  },
  {
    chapterNum: 5,
    mapId: 'reactor',
    chapterTitle: '第5章「深部炉心・暴走阻止決戦」',
    subtitle: 'CHAPTER 05 // CORE OF ASHES',
    dateCode: '2148.10.29 — 地下反応炉・深部冷却区画',
    missionObjective: 'PHASE 1: 暴走炉心の「過負荷冷却制御装置」3基を破壊し、PHASE 2: 立ち塞がる宿敵クロガネを撃破せよ。',
    clearCondition: {
      missionType: 'multi_phase',
      missionTypeLabel: '複合制圧戦',
      summary: 'PHASE 1: 冷却制御装置3基破壊 → PHASE 2: ★クロガネ撃破',
      destructibleTargets: [
        { id: 'reactor_a', label: '西側・冷却制御装置', kind: 'reactor', x: -84, y: 0, z: 24, maxHp: 380, bounty: 250 },
        { id: 'reactor_b', label: '東側・冷却制御装置', kind: 'reactor', x: 84, y: 0, z: 24, maxHp: 380, bounty: 250 },
        { id: 'reactor_c', label: '深部・炉心制御装置', kind: 'reactor', x: 0, y: 0, z: -88, maxHp: 440, bounty: 300 },
      ],
      requireAceDefeat: true,
      aceVariantId: 'ace_kurogane',
      aceLabel: '★ヴァルター・クロガネ',
      phase2Summary: 'PHASE 2: 宿敵 ★ヴァルター・クロガネ「黒鉄の猟犬」を撃破せよ',
      phase2Radio: {
        speaker: 'kurogane',
        voiceId: 'ch5_phase2',
        text: '「冷却制御装置を破壊したか、カガミ！ ――ならばこの俺『黒鉄の猟犬』が直々に決着をつけてやる！」',
      },
      phase2AceSpawn: { x: 0, z: -48, variantId: 'ace_kurogane' },
      phase2Escorts: [
        { x: -46, z: -36, role: 'heavy', variantId: 'aegis_core' },
        { x: 46, z: -36, role: 'bruiser', variantId: 'audit_striker' },
      ],
    },
    threatIntel: '敵勢力: 監査局炉心防衛隊 / PHASE 2 ボス: ★ヴァルター・クロガネ「黒鉄の猟犬」',
    clearBonusCredits: 1100,
    unlockedPartIds: ['wpn_kurogane_blade', 'head_audit_visor', 'pack_omega_booster'],
    preBriefing: [
      {
        speaker: 'narrator',
        voiceId: 'ch5_pre_0',
        sceneTag: 'CHRONICLE // 地下反応炉・第33戦区',
        cameraShot: 0,
        text: '戦区の地下深く眠る旧発電所の巨大冷却区画。黒鉄監査局は全ての機密と住民を葬るため、炉心の安全装置を解除した。臨界爆発まで、残された時間は僅かである。',
      },
      {
        speaker: 'kurogane',
        voiceId: 'ch5_pre_1',
        sceneTag: 'DIRECT CHANNEL // ヴァルター・クロガネの信念',
        cameraShot: 1,
        text: '「ようこそ、深部冷却区画へ、カガミ。よく聞け、この辺境は戦争経済の軍需なしでは一日たりとも食っていけんのだ。お前が真実を暴けば、残るのは飢えと無秩序だけだ。だから俺は汚れ役を引き受けた。」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch5_pre_2',
        sceneTag: 'COMMS // レン・カガミの決意',
        cameraShot: 2,
        text: '「だからと言って、戦友も民間人も帳簿の数字みたいに焼き払うのがお前の正義か、ヴァルター。嘘の均衡で生かされるくらいなら、俺は鉄屑の中で自分の足で歩く。」',
      },
      {
        speaker: 'kurogane',
        voiceId: 'ch5_pre_3',
        sceneTag: 'DIRECT CHANNEL // AUDIT-01',
        cameraShot: 3,
        text: '「変わらんな、お前は。……ならば、その甘い理想が俺のブラック・ハウンドに通じるか試してみろ。炉心の底で待っているぞ。」',
      },
      {
        speaker: 'sara',
        voiceId: 'ch5_pre_4',
        sceneTag: 'TACTICAL BRIEF // 2段階制圧作戦',
        cameraShot: 4,
        text: '「作戦は2段階よ！ まずPHASE 1で3基の『過負荷冷却制御装置』を破壊して炉心暴走を強制停止させるわ。その直後、PHASE 2で必ずクロガネが仕掛けてくる――全力で迎え撃つわよ、レン！」',
      },
    ],
    radioStart: {
      speaker: 'sara',
      voiceId: 'ch5_r_start',
      text: '「地下反応炉へ突入！ PHASE 1――過負荷状態の冷却制御装置3基を破壊して、炉心暴走を止めるわよ！」',
    },
    radioIntel: {
      speaker: 'sara',
      voiceId: 'ch5_r_intel',
      text: '「炉心暴走シークエンスを遮断！ ……警戒してレン、強烈な高熱源反応――クロガネが来るわ！」',
    },
    radioLowArmor: {
      speaker: 'sara',
      voiceId: 'ch5_r_low',
      text: '「レン、クロガネの火力が凄まじいわ！ 冷却柱を盾にして、装甲が持たないなら緊急脱出を！」',
    },
    radioEject: {
      speaker: 'ren',
      voiceId: 'ch5_r_eject',
      text: '「機体が限界か……！ だがここで終わらせるわけにはいかない、予備機か2号機へ！」',
    },
    radioExtractStart: {
      speaker: 'elena',
      voiceId: 'ch5_r_extract',
      text: '「クロガネ機の退却と炉心安定を確認！ 地下反応炉の制圧完了よ！」',
    },
    epilogueSuccess: [
      {
        speaker: 'sara',
        voiceId: 'ch5_epi_0',
        sceneTag: 'DEBRIEFING // 炉心暴走阻止・全証拠確保',
        cameraShot: 1,
        text: '「やった……！ 炉心暴走を止めて、黒鉄監査局の全機密アーカイブを確保したわ！ CRCとNDCの密約も、停戦交渉団暗殺の証拠も、すべてここに揃ってる！」',
      },
      {
        speaker: 'elena',
        voiceId: 'ch5_epi_1',
        sceneTag: 'FINAL OPERATION // 海岸解体場・錆船ドック',
        cameraShot: 2,
        text: '「素晴らしいわ、二人とも。あとは外海へ衛星通信が届く海岸の『錆船ドック』を突破するだけよ。そこを封鎖している監査局の沿岸砲台と最終部隊を打ち破れば、真実を世界へ発信できる！」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch5_epi_2',
        sceneTag: 'HANGAR // 最終決戦装備解禁',
        cameraShot: 3,
        text: '「クロガネの機体から剥ぎ取った試作パーツと高周波ブレードを解析してショップに並べたぜ。最後の戦いだ――最強の機体を組んで生き残れ！」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch5_epi_3',
        sceneTag: 'FINAL CHAPTER // 錆船ドックへ',
        cameraShot: 0,
        text: '「クロガネはまだ諦めていない。海岸で決着をつけ、この終わらない戦争を終わらせる。」',
      },
    ],
    epilogueFail: {
      speaker: 'gordo',
      voiceId: 'ch5_fail',
      sceneTag: 'RECOVERY // 緊急救難回収',
      cameraShot: 0,
      text: '「クロガネの野郎、化け物みてぇな機体に乗ってやがるな……。だが奴も無傷じゃねぇ。機体を極限まで仕上げて再突入だ！」',
    },
    chronicleSummary: '地下反応炉の深部にて過負荷制御装置3基を破壊し暴走を阻止。続く決戦で元戦友ヴァルター・クロガネを退け、監査局の全機密データを奪取した。残るは海岸解体場での最終決戦のみ。',
    enemyOverrides: [
      { spawnIndex: 0, variantId: 'audit_striker' },
      { spawnIndex: 5, variantId: 'aegis_core' },
    ],
  },
  {
    chapterNum: 6,
    mapId: 'scrapyard',
    chapterTitle: '最終章「錆船ドックの最終決戦」',
    subtitle: 'FINAL CHAPTER // WAR CHRONICLE FINALE',
    dateCode: '2148.11.02 — 海岸解体場・錆船ドック跡',
    missionObjective: 'PHASE 1: 衛星送信を阻む沿岸封鎖砲台2基を破壊し、PHASE 2: 最終ボス「クロガネ・改」を撃破せよ！',
    clearCondition: {
      missionType: 'multi_phase',
      missionTypeLabel: '最終総力戦',
      summary: 'PHASE 1: 沿岸封鎖砲台2基破壊 → PHASE 2: ★クロガネ・改撃破',
      destructibleTargets: [
        { id: 'battery_w', label: '西側・沿岸封鎖砲台', kind: 'battery', x: -88, y: 0, z: -20, maxHp: 460, bounty: 320 },
        { id: 'battery_e', label: '東側・沿岸封鎖砲台', kind: 'battery', x: 88, y: 0, z: -20, maxHp: 460, bounty: 320 },
      ],
      requireAceDefeat: true,
      aceVariantId: 'ace_kurogane_final',
      aceLabel: '★クロガネ・改',
      phase2Summary: 'FINAL PHASE: ★クロガネ最終仕様「黒鉄の猟犬・改」を撃破せよ！',
      phase2Radio: {
        speaker: 'kurogane',
        voiceId: 'ch6_phase2',
        text: '「砲台を沈めたか……！ これが最後だ、カガミ！ お前たちの理想がこの戦場の鉄屑に勝てるか、最終仕様の猟犬で試させてもらう！」',
      },
      phase2AceSpawn: { x: 0, z: -84, variantId: 'ace_kurogane_final' },
      phase2Escorts: [
        { x: -48, z: -68, role: 'recon', variantId: 'purge_elite' },
        { x: 48, z: -68, role: 'heavy', variantId: 'aegis_core' },
      ],
    },
    threatIntel: '敵勢力: 黒鉄監査局最終粛清部隊 / 最終ボス: ★クロガネ「黒鉄の猟犬・改」',
    clearBonusCredits: 1600,
    unlockedPartIds: ['leg_kurogane_stride'],
    preBriefing: [
      {
        speaker: 'narrator',
        voiceId: 'ch6_pre_0',
        sceneTag: 'FINAL PROLOGUE // 海岸解体場・錆船ドック',
        cameraShot: 0,
        text: '2148年11月2日。座礁した巨大輸送船が墓標のように並ぶ海岸解体場、錆船ドック。12年間続いた偽りの辺境紛争は、ついにこの海辺で最終決戦の時を迎えた。',
      },
      {
        speaker: 'elena',
        voiceId: 'ch6_pre_1',
        sceneTag: 'FINAL BRIEF // 衛星告発作戦',
        cameraShot: 1,
        text: '「黒鉄監査局が最後の粛清部隊と沿岸封鎖砲台を総動員してきたわ。まずPHASE 1で沿岸砲台2基を破壊して妨害を解き、PHASE 2でクロガネの最終決戦部隊を撃破して！ そうすれば外海へ全証拠を発信できるわ！」',
      },
      {
        speaker: 'sara',
        voiceId: 'ch6_pre_2',
        sceneTag: 'COMMS // サラ・ヴェンツ',
        cameraShot: 2,
        text: '「2号機の最終調整完了。……レン、あの日あなたに拾われてから、ずっと戦場を渡り歩いてきたけど――今日で全部終わらせて、海の外へ出よう！」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch6_pre_3',
        sceneTag: 'BASE ANCHOR // 最後の通信',
        cameraShot: 3,
        text: '「ここまで来たらもう後戻りはねぇ。俺も『錆びた錨』の設備を畳んで支援艦で向かってる。――レン、サラ、お前らが勝って帰るまで俺の整備は終わらねぇぞ！」',
      },
      {
        speaker: 'kurogane',
        voiceId: 'ch6_pre_4',
        sceneTag: 'FINAL INTERCEPT // 黒鉄の猟犬・改',
        cameraShot: 4,
        text: '「この海を渡らせるわけにはいかん、カガミ。お前たちの理想がこの戦場の鉄屑に勝てるか――最終仕様の猟犬で、見届けさせてもらう！」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch6_pre_5',
        sceneTag: 'FINAL LAUNCH // ラスティハウンド出撃',
        cameraShot: 0,
        text: '「ああ、約束する、ゴルド。……さあ、終わらせに行こう。鉄屑の戦場に、俺たちの戦記の最終章を刻む！」',
      },
    ],
    radioStart: {
      speaker: 'sara',
      voiceId: 'ch6_r_start',
      text: '「海岸解体場へ展開完了！ まずはPHASE 1――海岸線を封鎖する沿岸砲台2基を破壊するわよ、レン！」',
    },
    radioIntel: {
      speaker: 'elena',
      voiceId: 'ch6_r_intel',
      text: '「沿岸砲台の沈黙を確認！ ……来るわ、レン！ クロガネ最終仕様『黒鉄の猟犬・改』が全速で接近中！」',
    },
    radioLowArmor: {
      speaker: 'gordo',
      voiceId: 'ch6_r_low',
      text: '「ここが踏ん張りどころだ、レン！ 最後まで諦めるな、奴を叩き伏せろ！」',
    },
    radioEject: {
      speaker: 'ren',
      voiceId: 'ch6_r_eject',
      text: '「ラスティハウンド、よく戦ってくれた……！ まだ終わらん、予備機か2号機で決着をつける！」',
    },
    radioExtractStart: {
      speaker: 'elena',
      voiceId: 'ch6_r_extract',
      text: '「クロガネ機撃破確認！ 全世界への告発データ送信完了――12年の偽りの戦争が、今終わったわ！」',
    },
    epilogueSuccess: [
      {
        speaker: 'narrator',
        voiceId: 'ch6_epi_0',
        sceneTag: 'EPILOGUE // 灰燼の彼方へ',
        cameraShot: 0,
        text: '錆船ドックの決戦を制した直後、全機密データが衛星回線へ放たれた。12年間隠蔽され続けた戦争経済の闇は、一瞬にして世界中の端末へ広がっていく。',
      },
      {
        speaker: 'elena',
        voiceId: 'ch6_epi_1',
        sceneTag: 'BROADCAST COMPLETE // 灰色の鴉',
        cameraShot: 1,
        text: '「――送信完了。黒鉄監査局の『オメガ・シンドローム』とCRC・NDCの密約は、今この瞬間、世界中の人々へ解き放たれたわ。もう誰も、この辺境を嘘の戦場にはできない。」',
      },
      {
        speaker: 'sara',
        voiceId: 'ch6_epi_2',
        sceneTag: 'OPEN SEA // 錆船ドック・夜明け',
        cameraShot: 2,
        text: '「やった……本当に終わったのね、レン。見て、灰色の雲の向こうから朝日が差してる。」',
      },
      {
        speaker: 'gordo',
        voiceId: 'ch6_epi_3',
        sceneTag: 'OPEN SEA // アンカー親父',
        cameraShot: 3,
        text: '「へっ、派手にやらかしてくれたじゃねぇか。……だがな、お前らが生きて勝ち抜いたこと以上の報酬はねぇよ。乾杯だ、ハウンド・ゼロ！」',
      },
      {
        speaker: 'ren',
        voiceId: 'ch6_epi_4',
        sceneTag: 'FINALE // 鉄屑の戦記',
        cameraShot: 4,
        text: '「……長い戦場だったな。さあ、次の仕事を探そうか――今度は、誰も騙されない空の下で。」',
      },
    ],
    epilogueFail: {
      speaker: 'sara',
      voiceId: 'ch6_fail',
      sceneTag: 'RECOVERY // 緊急救難回収',
      cameraShot: 0,
      text: '「あと一歩だったのに……！ 諦めないでレン、全装備を総動員して必ずクロガネを撃破しよう！」',
    },
    chronicleSummary: '海岸解体場・錆船ドックにて沿岸封鎖砲台を粉砕し、最終決戦でヴァルター・クロガネ「黒鉄の猟犬・改」を撃破。陰謀の全容を世界へ告発し、12年続いた偽りの辺境戦役に終止符を打った。',
    enemyOverrides: [
      { spawnIndex: 0, variantId: 'purge_elite' },
      { spawnIndex: 5, variantId: 'aegis_core' },
    ],
  },
];

export function getChapterByMapId(mapId: MapId): CampaignChapter {
  return CAMPAIGN_CHAPTERS.find((c) => c.mapId === mapId) ?? CAMPAIGN_CHAPTERS[0];
}

export function getChapterByNumber(num: number): CampaignChapter {
  return CAMPAIGN_CHAPTERS.find((c) => c.chapterNum === num) ?? CAMPAIGN_CHAPTERS[0];
}

export function getEnemyVariant(id: EnemyVariantId): EnemyVariantConfig {
  return ENEMY_VARIANTS[id];
}

export function getPartUnlockChapter(partId: string): number {
  for (const ch of CAMPAIGN_CHAPTERS) {
    if (ch.unlockedPartIds.includes(partId)) {
      return ch.chapterNum;
    }
  }
  return 0; // available from start
}

export interface EndingAftermathEntry {
  speaker: PortraitId;
  name: string;
  callsign: string;
  statusTag: string;
  aftermath: string;
}

export const ENDING_CHRONICLE_LEAD =
  '2148年11月――錆船ドックの決戦から数か月。衛星回線へ解き放たれた機密台帳と「オメガ・シンドローム」の証拠は、12年続いた偽りの国境紛争を根底から終わらせた。黒鉄監査局は解体され、CRCとNDCの首脳部は停戦法廷へ引き渡される。灰燼に覆われていたアッシュベルトの空にも、ようやく静かな朝が訪れ始めていた。';

export const ENDING_AFTERMATH_ENTRIES: EndingAftermathEntry[] = [
  {
    speaker: 'ren',
    name: 'レン・カガミ',
    callsign: 'ハウンド01',
    statusTag: '独立護衛パイロット // 辺境航路',
    aftermath:
      '錆びた戦場から抜け出した後も、彼は1号機「ラスティハウンド」の整備を続けている。もはや誰かの帳簿のために戦うことはない――復興物資を運ぶ民間輸送船団の護衛として、新しい空の下を歩み始めた。',
  },
  {
    speaker: 'sara',
    name: 'サラ・ヴェンツ',
    callsign: 'モグラ02',
    statusTag: '電子戦ナビゲーター // ハウンド・ゼロ',
    aftermath:
      '収集した暗号記録のすべてを独立報道網へ引き渡した後、彼女にも中央都市への帰還の道が開かれた。だがサラは笑って辞退し、今日も2号機の操縦席からレンの背中を守り続けている。',
  },
  {
    speaker: 'gordo',
    name: 'ゴルド・バルガス',
    callsign: 'アンカー親父',
    statusTag: '民間機甲工房「錆びた錨」代表',
    aftermath:
      '戦場ジャンクの闇整備屋だった「錆びた錨」は、今や辺境復興の重機・歩行機を直す腕利き工房として繁盛している。「鉄屑を直す仕事は平和になっても尽きねぇな」と、相変わらず油まみれで笑う日々だ。',
  },
  {
    speaker: 'elena',
    name: 'エレナ・ロストワ',
    callsign: '灰色の鴉（GRAY-CROW）',
    statusTag: '独立報道網「フリー・ウェーブ」主幹',
    aftermath:
      '黒鉄監査局の解体を報じた歴史的配信の後、辺境と外海を結ぶ独立通信網を正式に設立。二度と偽りの戦争が作られぬよう監視を続けながら、ハウンド・ゼロへ時折ささやかな依頼を届けている。',
  },
  {
    speaker: 'kurogane',
    name: 'ヴァルター・クロガネ',
    callsign: '黒鉄の猟犬（AUDIT-01）',
    statusTag: '行方不明 // 錆船ドック跡',
    aftermath:
      '最終決戦の潮風の中、大破した「ブラック・ハウンド」のコックピットは空のまま残されていた。回収された機体ログの末尾には、かつてレンと肩を並べた第4機甲偵察大隊の古い識別信号だけが静かに刻まれていた。',
  },
];


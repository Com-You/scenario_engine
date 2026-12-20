import { EnemyArchetypeRole, MapId } from './types.js';
import { EquippedLoadout } from './parts.js';
import { registerArenaParts } from './arena_parts.js';
import {
  ArenaPersonaId,
  assignArenaPersona,
  computeArenaRankSkill,
} from './arena_ai.js';
import { PortraitId, registerPortrait } from './portraits.js';
import {
  buildGenerateSpeechParams,
  CharacterVoiceGenerationProfile,
  GeminiTtsVoicePreset,
  isArenaVoiceClipAvailable,
  registerVoiceClipManifest,
  registerVoiceProfiles,
  VoiceClipManifestEntry,
} from './voice_profiles.js';

export type ArenaTierId = 'S' | 'A' | 'B' | 'C' | 'D' | 'E';

export interface ArenaTierInfo {
  id: ArenaTierId;
  label: string;
  code: string;
  minRank: number;
  maxRank: number;
  accentColor: string;
}

export const ARENA_TIERS: ArenaTierInfo[] = [
  { id: 'S', label: '伝説級 (LEGEND)', code: 'RANK 001–005', minRank: 1, maxRank: 5, accentColor: '#ffca4b' },
  { id: 'A', label: '覇王級 (APEX)', code: 'RANK 006–020', minRank: 6, maxRank: 20, accentColor: '#ff5c5c' },
  { id: 'B', label: '紅蓮級 (CRIMSON)', code: 'RANK 021–040', minRank: 21, maxRank: 40, accentColor: '#ff8a42' },
  { id: 'C', label: '蒼銀級 (SILVER)', code: 'RANK 041–060', minRank: 41, maxRank: 60, accentColor: '#67e8f9' },
  { id: 'D', label: '鋼鉄級 (IRON)', code: 'RANK 061–080', minRank: 61, maxRank: 80, accentColor: '#9be885' },
  { id: 'E', label: '錆鉄級 (RUST)', code: 'RANK 081–100', minRank: 81, maxRank: 100, accentColor: '#b5ab99' },
];

export interface ArenaPilotSpec {
  id: string;
  rank: number;
  tier: ArenaTierId;
  personaId: ArenaPersonaId;
  name: string;
  callsign: string;
  gender: 'male' | 'female';
  faction: string;
  role: EnemyArchetypeRole;
  mechName: string;
  mechClass: string;
  bio: string;
  loadout: EquippedLoadout;
  armorTint: number;
  accentTint: number;
  visorColor: number;
  accentColor: string;
  pilotLevel: number;
  hpMult: number;
  damageMult: number;
  fireRateMult: number;
  dashCdMult: number;
  flightCdMult: number;
  leadFactor: number;
  spreadMult: number;
  reactionDelay: number;
  aggression: number;
  speedMult: number;
  comboStyle:
    | 'none'
    | 'blade_rush'
    | 'barrage_salvo'
    | 'aerial_snipe'
    | 'strafe_burst'
    | 'kurogane_blade'
    | 'kurogane_final';
  prizeCredits: number;
  preferredMap: MapId;
  portraitId: PortraitId;
  introLine: string;
  tauntLine: string;
  defeatLine: string;
  introVoiceId: string;
  tauntVoiceId: string;
  defeatVoiceId: string;
  bgmId: string;
  bgmTitle: string;
  bgmGenre: string;
  bgmUrl: string;
  voiceProfile: CharacterVoiceGenerationProfile;
}

interface RawArenaPilotSeed {
  rank: number;
  name: string;
  callsign: string;
  gender: 'male' | 'female';
  faction: string;
  role: EnemyArchetypeRole;
  mechName: string;
  bio: string;
  intro: string;
  taunt: string;
  defeat: string;
  bgmTitle: string;
  bgmGenre: string;
  ttsVoice: GeminiTtsVoicePreset;
  ttsStyle: string;
  actingJa: string;
  armorTint: number;
  accentTint: number;
  visorColor: number;
  loadout: EquippedLoadout;
}

const ROLE_LABELS_JA: Record<EnemyArchetypeRole, string> = {
  trooper: '汎用決闘歩行機',
  recon: '高機動強襲歩行機',
  sniper: '長距離精密狙撃機',
  artillery: '重砲撃支援歩行機',
  bruiser: '近接格闘決闘機',
  heavy: '超重装甲決戦機',
  tank: '重砲戦車型歩行機',
};

const MAPS_CYCLE: MapId[] = ['rustbelt', 'highway', 'outpost', 'frostbase', 'reactor', 'scrapyard'];

export function getTierForRank(rank: number): ArenaTierId {
  if (rank <= 5) return 'S';
  if (rank <= 20) return 'A';
  if (rank <= 40) return 'B';
  if (rank <= 60) return 'C';
  if (rank <= 80) return 'D';
  return 'E';
}

export function getTierInfo(tier: ArenaTierId): ArenaTierInfo {
  return ARENA_TIERS.find((t) => t.id === tier) ?? ARENA_TIERS[ARENA_TIERS.length - 1];
}

// 100 completely original named Arena pilots (Rank 1..100)
// Every pilot has original name, callsign, mech build, paint scheme, theme song, dialogue, and Gemini TTS voice profile.
const RAW_ARENA_PILOTS: RawArenaPilotSeed[] = [
  // ======================== RANK 001 - 005 (TIER S: 伝説級 / LEGEND) ========================
  {
    rank: 1, name: 'ガレン・クロフォード', callsign: '鉄冠の覇王', gender: 'male', faction: '地下闘技場・無敗王者',
    role: 'heavy', mechName: '覇王重装機「アイアン・クラウン」',
    bio: '百戦無敗を誇る地下闘技場の頂点。あらゆる武装と地形を熟知し、挑戦者の技量を正面から受け止める伝説の決闘者。',
    intro: 'よくぞこの玉座まで登り詰めたな。鉄冠の覇王ガレン・クロフォード――全力を以て迎え撃とう！',
    taunt: 'ほう、その一撃……悪くない！ だが、王座を奪うにはまだ熱が足りぬぞ！',
    defeat: '見事だ……！ 俺の鉄冠を砕く者が現れるとはな……新たな王の誕生を祝福しよう。',
    bgmTitle: '鉄冠のレクイエム', bgmGenre: '重厚シンフォニック・インダストリアル',
    ttsVoice: 'ALNILAM', ttsStyle: 'commanding, regal veteran champion, deep resonant firm male voice, noble battlefield majesty',
    actingJa: '絶対王者の威厳と誇りを持つ重厚な低音。挑戦者を認め、堂々と正面から迎え撃つ風格。',
    armorTint: 0x262930, accentTint: 0xd9a838, visorColor: 0xffd24c,
    loadout: { weaponR: 'wpn_heavy_railgun', weaponL: 'wpn_kurogane_blade', shoulder: 'shd_emp_cannon', pack: 'pack_omega_booster', head: 'head_valkyrie_crest', torso: 'torso_juggernaut', arms: 'arm_shield_gauntlet', legs: 'leg_kurogane_stride' },
  },
  {
    rank: 2, name: 'セレスティア・ノヴァ', callsign: '白銀の戦乙女', gender: 'female', faction: '旧軌道防衛軍・元筆頭教官',
    role: 'recon', mechName: '空戦決闘機「ヴァルキリー・ゼロ」',
    bio: '三次元立体機動で戦場を舞う銀翼の女傑。滞空射撃と高速斬撃の連携で幾多のエースを沈めてきた。',
    intro: '空を制する者が決闘を制します。白銀の戦乙女セレスティア――あなたの翼、試させていただきます。',
    taunt: '遅いですね……私の軌道はもう、あなたの死角に入っていますよ。',
    defeat: '見事な読み……この空で私を撃ち落とすとは。あなたの勝ちです。',
    bgmTitle: '銀翼のワルキューレ', bgmGenre: '高速トランス・メタル',
    ttsVoice: 'KORE', ttsStyle: 'poised, radiant elite female ace pilot, crisp firm voice, graceful fierce intensity',
    actingJa: '凛とした気品と鋭い闘志を併せ持つ澄んだ中音。優雅でありながら容赦ないエースの佇まい。',
    armorTint: 0xc2cbd4, accentTint: 0x4ca8d8, visorColor: 0x52f7ff,
    loadout: { weaponR: 'wpn_twin_laser', weaponL: 'wpn_laser_blade', shoulder: 'shd_beam_lance', pack: 'pack_vtol_wing', head: 'head_valkyrie_crest', torso: 'torso_striker_lite', arms: 'arm_blade_duelist', legs: 'leg_strider_aero' },
  },
  {
    rank: 3, name: 'カイン・ヴォルコフ', callsign: '黒雷の死神', gender: 'male', faction: '独立特務傭兵',
    role: 'sniper', mechName: '電磁狙撃機「ブラック・サンダー」',
    bio: '一発の電磁弾で勝敗を決する冷徹な狙撃王。戦場では常に無音のまま敵の弱点を射抜く。',
    intro: '……無駄な会話は不要だ。俺の照準が定まった瞬間、貴様の敗北は決まる。',
    taunt: '動きが単調だ。次の回避先も、既に計算済みだ。',
    defeat: 'ちっ……俺の狙撃を正面から見切るか。……面白い傭兵だ。',
    bgmTitle: '零秒の閃光', bgmGenre: '冷徹エレクトロ・サイバーパンク',
    ttsVoice: 'ORUS', ttsStyle: 'icy, stoic lethal sniper ace, low-mid firm clipped voice, restrained deadly calm',
    actingJa: '感情を極限まで排した冷徹な低音。短く鋭い言葉で獲物を追い詰める凄み。',
    armorTint: 0x242a34, accentTint: 0x467a94, visorColor: 0x62f4ff,
    loadout: { weaponR: 'wpn_phantom_rail', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_emp_cannon', pack: 'pack_reactive_core', head: 'head_radar_crown', torso: 'torso_stealth', arms: 'arm_precision_rig', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 4, name: 'レイナ・カグラ', callsign: '紅蓮の剣鬼', gender: 'female', faction: '東方機甲剣術・宗家',
    role: 'bruiser', mechName: '近接斬撃機「ヒエン・クリムゾン」',
    bio: '歩行機で古流剣術を体現する近接戦の鬼才。紅いエネルギーブレードの斬閃は装甲ごと機体を両断する。',
    intro: '刀を抜け、挑戦者！ 紅蓮の剣鬼レイナ・カグラ――この一太刀、受け切ってみせよ！',
    taunt: '逃げるな！ 斬り合いこそが機甲決闘の華だろう！',
    defeat: 'くっ……見事な見切りだ！ 久々に胸のすく決闘だったぞ！',
    bgmTitle: '紅蓮一閃', bgmGenre: '疾走和風ロック・インダストリアル',
    ttsVoice: 'ZEPHYR', ttsStyle: 'fiery, proud female swordmaster pilot, bright sharp energetic delivery, thrilling battle passion',
    actingJa: '誇り高く気迫に満ちた鋭い声。正々堂々とした剣士の風格と激しい闘志。',
    armorTint: 0x7d2326, accentTint: 0xd9a844, visorColor: 0xff4858,
    loadout: { weaponR: 'wpn_kurogane_blade', weaponL: 'wpn_kinetic_lance', shoulder: 'shd_flare', pack: 'pack_omega_booster', head: 'head_crest_cmd', torso: 'torso_gladiator', arms: 'arm_servo_striker', legs: 'leg_strider_aero' },
  },
  {
    rank: 5, name: 'バルタザール・ドレイク', callsign: '終末の要塞', gender: 'male', faction: '旧重砲旅団・総司令',
    role: 'artillery', mechName: '超重砲戦機「アポカリプス・フォート」',
    bio: '戦場一帯を更地に変える超重砲撃の権化。分厚い反応装甲と携帯重榴弾砲で敵を圧殺する。',
    intro: 'ハハハ！ よく来たな小僧！ 俺の砲火の嵐を生き延びた者は一人も居らんぞ！',
    taunt: 'まだ立っておるか！ ならば特大の榴弾をもう一発くれてやろう！',
    defeat: 'ぐおぉっ……この要塞装甲を撃ち抜くとは……恐れ入ったわい！',
    bgmTitle: '鉄槌の交響曲', bgmGenre: '重厚ドゥーム・オーケストラ',
    ttsVoice: 'ALGENIB', ttsStyle: 'booming, gravelly elderly fortress general, deep thunderous hearty laugh and commanding roar',
    actingJa: '地鳴りのように響く豪快でしゃがれた重低音。老将らしい迫力と懐の深さ。',
    armorTint: 0x3b3834, accentTint: 0xc96228, visorColor: 0xff7a28,
    loadout: { weaponR: 'wpn_siege_howitzer', weaponL: 'wpn_rotary_autocannon', shoulder: 'shd_bastion_mortar', pack: 'pack_mortar_barrage', head: 'head_siege_dome', torso: 'torso_juggernaut', arms: 'arm_bastion', legs: 'leg_fortress_tread' },
  },

  // ======================== RANK 006 - 020 (TIER A: 覇王級 / APEX) ========================
  {
    rank: 6, name: 'イリス・ヴァレンティン', callsign: '蒼穹の魔女', gender: 'female', faction: '自由電子戦連盟',
    role: 'sniper', mechName: '自律ドローン機「アストラル・ウィッチ」',
    bio: '複数の自律攻撃ドローンと荷電プラズマ砲を同時制御する電子戦の天才。死角のない包囲網を敷く。',
    intro: 'ふふ、私とドローンたちの輪舞へようこそ。逃げる隙間なんて残してあげないわ。',
    taunt: 'あら、まだ避けられるの？ じゃあ出力をもう一段階上げるわね。',
    defeat: 'うそ……私の包囲網を突破するなんて……本当に驚いたわ。',
    bgmTitle: '星屑の包囲網', bgmGenre: '幻想シンセ・ブレイクビーツ',
    ttsVoice: 'DESPINA', ttsStyle: 'smooth, enchanting confident female tactician, playful yet dangerous silky tone',
    actingJa: '余裕と妖艶さを漂わせる滑らかな声。戦況を遊びのように楽しむ天才肌。',
    armorTint: 0x3b2c52, accentTint: 0x9b6dff, visorColor: 0xd966ff,
    loadout: { weaponR: 'wpn_plasma', weaponL: 'wpn_scatter_laser', shoulder: 'shd_twin_plasma', pack: 'pack_assault_drone', head: 'head_radar_crown', torso: 'torso_reactor', arms: 'arm_capacitor', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 7, name: 'ドミトリ・クラスノフ', callsign: '極寒の熊', gender: 'male', faction: '北方凍土防衛隊・元隊長',
    role: 'heavy', mechName: '寒冷重装機「フロスト・ベア」',
    bio: '氷点下の戦場で生き抜いた巨漢パイロット。分厚い耐寒装甲と重ガトリングで正面から敵を押し潰す。',
    intro: '凍土の厳しさを教えてやる。極寒の熊ドミトリ――貴様の装甲ごと砕いてやろう。',
    taunt: '蚊に刺された程度だな！ もっと本気で撃ってこい！',
    defeat: 'ぐぬっ……熱い魂を持った奴だ。凍土の氷も溶けそうだぜ……。',
    bgmTitle: '氷原の咆哮', bgmGenre: '重厚ミリタリー・ロック',
    ttsVoice: 'SADACHBIA', ttsStyle: 'deep, lively rugged northern bear-like veteran, bold booming confident voice',
    actingJa: '太く力強い頼もしさと獰猛さを秘めた低音。豪快な戦士の気質。',
    armorTint: 0x5c6e7a, accentTint: 0x8cc2d8, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_rotary_autocannon', weaponL: 'wpn_pile_cannon', shoulder: 'shd_gatling_pod', pack: 'pack_reactive_core', head: 'head_cyclops_heavy', torso: 'torso_frost_core', arms: 'arm_shield_gauntlet', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 8, name: 'ソフィア・エルム', callsign: '静寂の審判者', gender: 'female', faction: '元機密監査局・特務査察官',
    role: 'trooper', mechName: '監査決闘機「ジャッジメント・アイ」',
    bio: '規律と精密さを極めた元特務査察官。一切の無駄を削ぎ落とした射撃戦術で相手を追い詰める。',
    intro: '査察対象を確認。静寂の審判者ソフィア――これより適格試験を開始します。',
    taunt: '回避パターンに癖があります。修正しなければ即座に撃墜されますよ。',
    defeat: '……規格外の戦闘能力を確認。私の敗北を正式に記録します。',
    bgmTitle: '無音の評決', bgmGenre: 'ミニマル・テクニカル・テクノ',
    ttsVoice: 'ERINOME', ttsStyle: 'clear, poised strict female adjudicator, crisp analytical voice, calm unwavering composure',
    actingJa: '明晰で揺るぎない規律を感じさせるクールな声。淡々と的確に相手を評価する。',
    armorTint: 0x2e3540, accentTint: 0xc24040, visorColor: 0xff5252,
    loadout: { weaponR: 'wpn_crc_carbine', weaponL: 'wpn_laser', shoulder: 'shd_rail', pack: 'pack_shield_drone', head: 'head_audit_visor', torso: 'torso_gladiator', arms: 'arm_precision_rig', legs: 'leg_boost_biped' },
  },
  {
    rank: 9, name: 'マルクス・ブレイズ', callsign: '業火の鍛冶師', gender: 'male', faction: '溶鉱炉街・独立機工団',
    role: 'bruiser', mechName: '焼夷重撃機「バルカン・フォージ」',
    bio: '自ら鍛え上げた焼夷兵器とヒートブレードで戦場を溶鉱炉に変える熱血漢。',
    intro: 'さあ鉄を打つ時間だ！ 俺の業火で貴様の機体を真っ赤に焼き上げてやるぜ！',
    taunt: '熱いだろう！？ まだまだ炉心の温度は上がる一方だぜ！',
    defeat: 'ガハハ！ 俺より熱い火を持った奴がいたとはな……完敗だ！',
    bgmTitle: '溶鉱炉の狂詩曲', bgmGenre: 'ヘヴィ・インダストリアル・メタル',
    ttsVoice: 'FENRIR', ttsStyle: 'excitable, fiery passionate blacksmith warrior, energetic gritty high-energy male voice',
    actingJa: '熱気と勢いに満ちた豪快な声。戦いを鍛冶仕事のように楽しむ情熱家。',
    armorTint: 0x6b2f22, accentTint: 0xf08c28, visorColor: 0xff6b24,
    loadout: { weaponR: 'wpn_thermite_launcher', weaponL: 'wpn_heat_blade', shoulder: 'shd_swarm_hive', pack: 'pack_reactive_core', head: 'head_cyclops_heavy', torso: 'torso_reactive', arms: 'arm_servo_striker', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 10, name: 'ユナ・シノノメ', callsign: '暁の疾風', gender: 'female', faction: '高速配送ギルド・護衛隊長',
    role: 'recon', mechName: '超高速機「アカツキ・ストライダー」',
    bio: '音速に迫るスラスター機動で相手の視界から消えるスピードスター。連装マシンガンで蜂の巣にする。',
    intro: 'あたしのスピードについてこれるかな？ 暁の疾風ユナ――一瞬で決めてあげる！',
    taunt: 'ほらほら、そっちは残像だよっ！ 後ろがガラ空き！',
    defeat: 'きゃあっ、捉えられた！？ ……すごい反射神経だね、参っちゃった！',
    bgmTitle: '暁のスリップストリーム', bgmGenre: 'アップテンポ・フューチャーベース',
    ttsVoice: 'LAOMEDEIA', ttsStyle: 'upbeat, energetic fast-paced young female speedster, bright playful competitive spirit',
    actingJa: '明るくスピード感溢れる快活な中高音。軽快な挑発と素直な負けっぷり。',
    armorTint: 0xd46b38, accentTint: 0xf5d664, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_dual_smg_heavy', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_gatling_pod', pack: 'pack_vtol_wing', head: 'head_visor_wide', torso: 'torso_striker_lite', arms: 'arm_autoloader', legs: 'leg_strider_aero' },
  },
  {
    rank: 11, name: 'ヴィクトル・ザルツ', callsign: '鉄壁の老将', gender: 'male', faction: '旧国境守備隊・退役大佐',
    role: 'heavy', mechName: '要塞重二脚「バスティオン・レガシー」',
    bio: '三十年の戦歴を持つ歴戦の老将。堅牢な盾腕と的確なカウンター砲撃で若手を退ける。',
    intro: '若造よ、戦場とは生き残る者のための場所だ。老兵の意地、見せてやろう。',
    taunt: '焦るな、攻撃が雑になっておるぞ。それでは俺の盾は抜けん。',
    defeat: 'ふっ……良い目をしておる。次世代に託す時が来たか……。',
    bgmTitle: '老将の誇り', bgmGenre: '荘厳マーチ・ロック',
    ttsVoice: 'CHARON', ttsStyle: 'seasoned, dignified older military colonel, deep informative steady voice with calm gravitas',
    actingJa: '経験と品格を滲ませる落ち着いた老将の低音。厳しくも温かい指導者の響き。',
    armorTint: 0x454e42, accentTint: 0xb59c5c, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_pile_cannon', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_shield_drone', head: 'head_armored', torso: 'torso_juggernaut', arms: 'arm_shield_gauntlet', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 12, name: 'カミラ・ロッソ', callsign: '深紅の猟豹', gender: 'female', faction: '砂塵傭兵団・副長',
    role: 'bruiser', mechName: '突撃格闘機「スカーレット・チーター」',
    bio: '獲物を見定めたら一瞬で間合いを詰める獰猛な女戦士。電磁槍の一閃は盾ごと敵を貫く。',
    intro: 'いい獲物を見つけたわね。深紅の猟豹カミラ――逃がさないわよ！',
    taunt: '距離を取るつもり？ 無駄よ、あたしの脚力からは逃げられない！',
    defeat: 'くっ……やるじゃない。あんたみたいな強い奴、嫌いじゃないわよ。',
    bgmTitle: '真紅のチェイス', bgmGenre: 'アグレッシブ・ロックビート',
    ttsVoice: 'AUTONOE', ttsStyle: 'fierce, bold charismatic female hunter, bright confident predatory edge',
    actingJa: '勝ち気で躍動感ある姉御肌の中音。狩りを楽しむような力強い抑揚。',
    armorTint: 0x8f2430, accentTint: 0x2a2628, visorColor: 0xff4562,
    loadout: { weaponR: 'wpn_kinetic_lance', weaponL: 'wpn_shotgun', shoulder: 'shd_swarm_hive', pack: 'pack_thruster', head: 'head_valkyrie_crest', torso: 'torso_gladiator', arms: 'arm_servo_striker', legs: 'leg_reverse_joint' },
  },
  {
    rank: 13, name: 'リュウジ・クロダ', callsign: '鉄砕の拳', gender: 'male', faction: '地下格闘アリーナ出身',
    role: 'bruiser', mechName: '重格闘機「アイアン・ナックル」',
    bio: '銃火器に頼らず両腕のパイルバンカーとパワーナックルで敵機を粉砕する生粋のファイター。',
    intro: '小細工はなしだ！ 拳と拳で語り合おうぜ、挑戦者！',
    taunt: 'オラオラ、もっと近づけよ！ 俺の鉄拳が唸ってるぜ！',
    defeat: 'ぐはっ……最高の殴り合いだったぜ！ またいつでも相手になってやる！',
    bgmTitle: '鉄拳ブレイカー', bgmGenre: 'ハードコア・パンクビート',
    ttsVoice: 'PUCK', ttsStyle: 'bold, energetic street-brawler male fighter, punchy upbeat gritty delivery',
    actingJa: '威勢が良く真っ直ぐな格闘家の声。荒々しくも爽やかなスポーツマン気質。',
    armorTint: 0x544a3c, accentTint: 0xd98a2b, visorColor: 0xffa032,
    loadout: { weaponR: 'wpn_pilebunker', weaponL: 'wpn_power_knuckle', shoulder: 'shd_flare', pack: 'pack_thruster', head: 'head_cyclops_heavy', torso: 'torso_cage', arms: 'arm_servo_striker', legs: 'leg_boost_biped' },
  },
  {
    rank: 14, name: 'エレオノーラ・シュタイン', callsign: '雷帝の娘', gender: 'female', faction: 'シュタイン重工・特務試験官',
    role: 'artillery', mechName: '試作電磁機「テスラ・エンプレス」',
    bio: '巨大兵器企業の令嬢にして最強のテストパイロット。最新鋭のレーザー・電磁兵器を自在に操る。',
    intro: '最新兵器の実験台になっていただきますわ。光栄に思いなさい！',
    taunt: 'あら、まだ耐えられますの？ では主砲の最大出力をお見せしますわ！',
    defeat: 'まあ……試作機が旧式に敗れるなんて。データ、しっかり記録しておきなさい！',
    bgmTitle: '紫電の舞踏会', bgmGenre: 'ネオクラシカル・エレクトロ',
    ttsVoice: 'GACRUX', ttsStyle: 'aristocratic, haughty yet capable mature female noble test pilot, crisp commanding elegance',
    actingJa: '高貴で自信に満ちたお嬢様口調の凛とした声。プライドが高くも実力を認める潔さ。',
    armorTint: 0x2d3a5e, accentTint: 0xe6c85c, visorColor: 0x52f0ff,
    loadout: { weaponR: 'wpn_twin_laser', weaponL: 'wpn_scatter_laser', shoulder: 'shd_emp_cannon', pack: 'pack_reactive_core', head: 'head_radar_crown', torso: 'torso_reactor', arms: 'arm_capacitor', legs: 'leg_quad_thruster' },
  },
  {
    rank: 15, name: 'ハンス・グラウ', callsign: '灰色の亡霊', gender: 'male', faction: '廃墟都市・単独狙撃手',
    role: 'sniper', mechName: '迷彩狙撃機「グレイ・ゴースト」',
    bio: '廃ビルの瓦礫に溶け込み、標的が気づく前に撃ち抜くベテラン狙撃手。',
    intro: '俺の姿が見えたなら褒めてやる。だが、見えた時にはもう遅い。',
    taunt: '遮蔽物の使い方が甘いぞ。そこは射線が通っている。',
    defeat: '……見事だ。俺の潜伏を見破った奴は、お前が初めてだ。',
    bgmTitle: '灰燼のスコープ', bgmGenre: 'ダーク・アンビエント・ビート',
    ttsVoice: 'ENCELADUS', ttsStyle: 'quiet, breathy weathered veteran sniper, low-key calm ominous whisper-like steadiness',
    actingJa: '息遣いを抑えた渋く静かな低音。歴戦の狙撃手らしい落ち着いた佇まい。',
    armorTint: 0x5c605c, accentTint: 0x808a7a, visorColor: 0x8eff82,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_crc_carbine', shoulder: 'shd_rail', pack: 'pack_smoke', head: 'head_targeter', torso: 'torso_stealth', arms: 'arm_precision_rig', legs: 'leg_reverse_joint' },
  },
  {
    rank: 16, name: 'ナディア・ファルコン', callsign: '砂嵐の女王', gender: 'female', faction: '赤砂キャラバン・総護衛長',
    role: 'recon', mechName: '砂漠ホバー機「シロッコ・クイーン」',
    bio: '砂塵を巻き上げながらホバー滑走で敵を翻弄する砂漠の女傑。拡散レーザーとミサイルで包囲する。',
    intro: '砂嵐の中で私を捉えられるかしら？ 砂漠の流儀を教えてあげるわ。',
    taunt: 'ほら、視界が霞んできたでしょ？ 次は横から行くわよ！',
    defeat: 'ふぅ……嵐を突き抜けてくるなんてね。見事な腕前だわ。',
    bgmTitle: '熱砂のミラージュ', bgmGenre: 'エスニック・シンセロック',
    ttsVoice: 'SULAFAT', ttsStyle: 'warm, confident commanding desert queen, rich expressive female mid-register voice',
    actingJa: '包容力と芯の強さを併せ持つ艶やかな声。砂漠を統べる姉御の貫禄。',
    armorTint: 0xa67c4e, accentTint: 0x456b73, visorColor: 0xffc852,
    loadout: { weaponR: 'wpn_scatter_laser', weaponL: 'wpn_dual_smg_heavy', shoulder: 'shd_swarm_hive', pack: 'pack_smoke', head: 'head_visor_wide', torso: 'torso_turbine', arms: 'arm_stabilizer', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 17, name: 'オットー・ハンマー', callsign: '破城槌の鬼', gender: 'male', faction: '重機解体組合・組長',
    role: 'bruiser', mechName: '重破砕機「デモリッション・キング」',
    bio: 'ビル解体用の超重量インパクトハンマーを実戦投入した豪腕パイロット。一撃の破壊力は全出場者屈指。',
    intro: 'お前の機体、いい鉄屑になりそうだな！ 俺のハンマーでペシャンコにしてやるぜ！',
    taunt: '避けてばっかりじゃつまらねえぞ！ 正面から受け止めてみろ！',
    defeat: 'うおっ、俺のハンマーを弾きやがった！？ ……すげえ奴だぜ！',
    bgmTitle: '解体現場のブルース', bgmGenre: 'ヘヴィ・ブルース・インダストリアル',
    ttsVoice: 'ZUBENELGENUBI', ttsStyle: 'casual, boisterous heavy-machinery foreman, deep rough-and-tumble cheerful grit',
    actingJa: '豪快で気さくな現場親方の低音。荒っぽい言葉遣いの中に陽気さがある。',
    armorTint: 0xb88628, accentTint: 0x262626, visorColor: 0xff9832,
    loadout: { weaponR: 'wpn_impact_hammer', weaponL: 'wpn_shotgun', shoulder: 'shd_cannon', pack: 'pack_thruster', head: 'head_cyclops_heavy', torso: 'torso_heavy', arms: 'arm_hydraulic', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 18, name: 'シエラ・アークライト', callsign: '蒼炎の狙撃手', gender: 'female', faction: '自由傭兵連盟・A級',
    role: 'sniper', mechName: '光条狙撃機「ブルー・アーク」',
    bio: '青白い高出力レーザーで装甲の継ぎ目を正確に焼き切る精密戦の達人。',
    intro: '蒼炎の狙撃手シエラ。あなたの機体の弱点、もう見えていますよ。',
    taunt: 'いい動きですね。でも、レーザーの速度からは逃げられません。',
    defeat: 'やられましたね……素晴らしい間合い管理でした。',
    bgmTitle: '蒼炎の軌跡', bgmGenre: 'クリア・シンセウェーブ',
    ttsVoice: 'AOEDE', ttsStyle: 'breezy, calm sharp female laser sharpshooter, clear poised delivery',
    actingJa: '爽やかで知的な落ち着きのある声。冷静に戦局を楽しむスマートな口調。',
    armorTint: 0x2d587a, accentTint: 0x9cd8f5, visorColor: 0x4bffc4,
    loadout: { weaponR: 'wpn_laser', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_beam_lance', pack: 'pack_reactive_core', head: 'head_targeter', torso: 'torso_wedge', arms: 'arm_precision_rig', legs: 'leg_hover' },
  },
  {
    rank: 19, name: 'ザック・バレット', callsign: '弾幕の狂犬', gender: 'male', faction: '無法地帯ガンナーズ',
    role: 'trooper', mechName: '重連射機「ブレット・ストーム」',
    bio: '両手と肩の全てを実弾連射火器で固めた弾幕バカ。戦場を薬莢の山で埋め尽くす。',
    intro: 'ヒャッハー！ 弾はいくらでもあるぜ！ 蜂の巣になる準備はいいか！？',
    taunt: 'ほらほら踊れよ！ 鉛の雨はまだまだ止まねえぞ！',
    defeat: 'ちっ、弾幕を掻い潜られたか……！ いい度胸してやがる！',
    bgmTitle: '鉛のカーニバル', bgmGenre: 'ハイスピード・スラッシュロック',
    ttsVoice: 'PULCHERRIMA', ttsStyle: 'wild, forward hyper-energetic gunner, loud manic excitement and fast pace',
    actingJa: 'ハイテンションで荒ぶる狂犬ガンナー。早口で勢いのある挑発的な声。',
    armorTint: 0x614c38, accentTint: 0xd94832, visorColor: 0xffb84d,
    loadout: { weaponR: 'wpn_rotary_autocannon', weaponL: 'wpn_heavy_mg', shoulder: 'shd_gatling_pod', pack: 'pack_ammo_smoke', head: 'head_visor_wide', torso: 'torso_cage', arms: 'arm_autoloader', legs: 'leg_boost_biped' },
  },
  {
    rank: 20, name: 'アリア・クロノス', callsign: '時計仕掛けの姫', gender: 'female', faction: '精密機械ギルド・代表',
    role: 'artillery', mechName: '四脚砲戦機「クロノス・スパイダー」',
    bio: '秒単位の精密なタイムスケジュールで弾幕を降らせる四脚機の使い手。',
    intro: '開戦時刻ちょうどです。時計仕掛けの精密砲撃、ご堪能ください。',
    taunt: '予定より三秒遅れていますね。ここで一気に片付けます。',
    defeat: 'おや……私の計算が狂うなんて。実に興味深い結果ですわ。',
    bgmTitle: '歯車のワルツ', bgmGenre: 'バロック・エレクトロニカ',
    ttsVoice: 'VINDEMIATRIX', ttsStyle: 'gentle, precise polite female clockwork tactician, soft articulate composed cadence',
    actingJa: '穏やかで丁寧な口調の中に冷徹な計算高さが光る上品な声。',
    armorTint: 0x7a6852, accentTint: 0xd8b458, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_grenade', weaponL: 'wpn_plasma', shoulder: 'shd_cluster', pack: 'pack_assault_drone', head: 'head_radar_crown', torso: 'torso_reactor', arms: 'arm_longbarrel', legs: 'leg_quad_thruster' },
  },

  // ======================== RANK 021 - 040 (TIER B: 紅蓮級 / CRIMSON) ========================
  {
    rank: 21, name: 'レオン・ハルト', callsign: '獅子の盾', gender: 'male', faction: '自由都市防衛隊・元エース',
    role: 'heavy', mechName: '重騎士機「ライオン・ガード」',
    bio: '正々堂々とした騎士道精神を貫く重装決闘者。堅牢な盾腕と機関砲で王道の戦いを挑む。',
    intro: '誇り高き決闘を望む！ 獅子の盾レオン・ハルト――いざ参る！',
    taunt: '見事な攻めだ！ だが俺の盾はそう容易くは割れぬぞ！',
    defeat: 'くっ……見事な勝利だ。お前の実力、しかと胸に刻んだぞ。',
    bgmTitle: '獅子の誓い', bgmGenre: 'ヒロイック・シンセロック',
    ttsVoice: 'IAPETUS', ttsStyle: 'noble, clear heroic knight-like pilot, resonant firm earnest male voice',
    actingJa: '誠実で力強い騎士道精神を感じさせる明瞭な中低音。',
    armorTint: 0x3b4d6b, accentTint: 0xd9b24c, visorColor: 0x67f0ff,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_laser_blade', shoulder: 'shd_cannon', pack: 'pack_shield_drone', head: 'head_crest_cmd', torso: 'torso_gladiator', arms: 'arm_shield_gauntlet', legs: 'leg_heavy' },
  },
  {
    rank: 22, name: 'クロエ・ヴァイス', callsign: '白雪の毒針', gender: 'female', faction: '凍土独立猟兵',
    role: 'recon', mechName: '刺突機動機「スノウ・ニードル」',
    bio: '白銀の機体で滑るように接近し、電磁槍で急所を刺し貫く冷徹な暗殺型パイロット。',
    intro: '凍えるような一撃を届けてあげる。……動かない方が楽よ。',
    taunt: 'ほら、装甲の隙間が見えたわ。次で終わりね。',
    defeat: 'っ……痛いじゃない。予想以上に厄介な相手ね……。',
    bgmTitle: '白雪の刺客', bgmGenre: 'クール・ドラムンベース',
    ttsVoice: 'ACHERNAR', ttsStyle: 'soft, cool delicate yet deadly female assassin pilot, high gentle voice with icy undertone',
    actingJa: '柔らかく透き通った高音に冷たい刃を忍ばせた静かなトーン。',
    armorTint: 0xbac4cc, accentTint: 0x688fa6, visorColor: 0x52f7ff,
    loadout: { weaponR: 'wpn_kinetic_lance', weaponL: 'wpn_smg', shoulder: 'shd_rail', pack: 'pack_vtol_wing', head: 'head_recon', torso: 'torso_striker_lite', arms: 'arm_blade_duelist', legs: 'leg_strider_aero' },
  },
  {
    rank: 23, name: 'ダリウス・ケイン', callsign: '鉄路の暴君', gender: 'male', faction: '重装甲列車護衛団',
    role: 'tank', mechName: '超重戦車脚「アイアン・トレイン」',
    bio: 'キャタピラ脚と重榴弾砲で線路ごと敵を踏み潰す暴君。圧倒的な装甲耐久力を誇る。',
    intro: '線路を塞ぐ雑魚はどけ！ 俺のキャタピラで轢き潰してやる！',
    taunt: '弾が効かねえって顔をしてるな！ ハハハ、もっと暴れてやるぜ！',
    defeat: 'ぐわっ、駆動系が！？ ……ちくしょう、化け物め！',
    bgmTitle: '暴走機関車2148', bgmGenre: 'ヘヴィ・インダストリアル・ビート',
    ttsVoice: 'SCHEDAR', ttsStyle: 'stern, forceful rough armored train commander, steady gravelly low-mid male voice',
    actingJa: '重厚で圧の強い暴君的な中低音。力押しを信条とする豪快さ。',
    armorTint: 0x3d3836, accentTint: 0xb85228, visorColor: 0xff6228,
    loadout: { weaponR: 'wpn_siege_howitzer', weaponL: 'wpn_heavy_mg', shoulder: 'shd_bastion_mortar', pack: 'pack_missile', head: 'head_siege_dome', torso: 'torso_juggernaut', arms: 'arm_bastion', legs: 'leg_fortress_tread' },
  },
  {
    rank: 24, name: 'ミカ・タチバナ', callsign: '電光の整備娘', gender: 'female', faction: 'ジャンク街・天才メカニック',
    role: 'trooper', mechName: '魔改造機「スパーク・モンキー」',
    bio: '廃材から組み上げた自作カスタム機で上位ランカーを次々撃破した気鋭のメカニック少女。',
    intro: 'あたしの自作カスタム機、舐めないでよね！ フルチューンの力、見せてあげる！',
    taunt: 'うわっ、いいパーツ積んでるじゃん！ 勝ったらデータもらうからね！',
    defeat: 'あーっ、自慢のジェネレーターが！ ……くそー、次はもっと魔改造してやる！',
    bgmTitle: 'ジャンクヤード・グルーヴ', bgmGenre: 'ファンキー・エレクトロロック',
    ttsVoice: 'LEDA', ttsStyle: 'youthful, bright spirited female mechanic pilot, lively energetic playful cadence',
    actingJa: '元気で親しみやすい若々しい声。メカ好きらしいワクワク感が弾ける口調。',
    armorTint: 0xd99b38, accentTint: 0x3b6e8c, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_pulse_rifle', weaponL: 'wpn_flamer', shoulder: 'shd_swarm_hive', pack: 'pack_repair_drone', head: 'head_jammer', torso: 'torso_turbine', arms: 'arm_autoloader', legs: 'leg_boost_biped' },
  },
  {
    rank: 25, name: 'イヴァン・モロゾフ', callsign: '赤鉄の砲兵', gender: 'male', faction: '旧砲兵師団・残党',
    role: 'artillery', mechName: '重砲撃機「カチューシャ・カスタム」',
    bio: '曲射グレネードと多連装ロケットで面制圧を得意とする熟練砲兵。',
    intro: '砲撃座標、入力完了。赤鉄の砲火から逃げ切れるかな？',
    taunt: '遮蔽物に隠れても無駄だ。曲射弾は頭上から降ってくるぞ。',
    defeat: '見事な肉薄戦だ……砲兵の懐に飛び込むとはな。',
    bgmTitle: '紅の弾幕線', bgmGenre: 'ミリタリー・インダストリアル',
    ttsVoice: 'RASALGETHI', ttsStyle: 'measured, analytical veteran artillery officer, informative mid-register male voice',
    actingJa: '落ち着いた軍人らしい解説調の中音。冷静に砲撃座標を読み上げる。',
    armorTint: 0x6e3a2e, accentTint: 0x9e8854, visorColor: 0xff8c2b,
    loadout: { weaponR: 'wpn_rocket', weaponL: 'wpn_grenade', shoulder: 'shd_cluster', pack: 'pack_mortar_barrage', head: 'head_targeter', torso: 'torso_heavy', arms: 'arm_longbarrel', legs: 'leg_quad' },
  },
  {
    rank: 26, name: 'ヘレナ・ヴァンス', callsign: '紫煙の狙撃手', gender: 'female', faction: '煙幕戦術研究班',
    role: 'sniper', mechName: '煙幕狙撃機「スモーク・ヴァイパー」',
    bio: '煙幕とジャミングで相手の視界を奪い、一方的に狙撃する狡猾な戦術家。',
    intro: '煙の向こうから撃たれる気分はどうかしら？ じっくり味わってね。',
    taunt: 'センサーがノイズだらけでしょ？ 私がどこにいるか当ててみて。',
    defeat: 'あらま、煙を突き抜けて当ててくるなんて。勘が鋭いのね。',
    bgmTitle: '紫煙のラビリンス', bgmGenre: 'トリップホップ・ダークビート',
    ttsVoice: 'CALLIRRHOE', ttsStyle: 'easy-going, sly cool female tactician, relaxed teasing mid-register voice',
    actingJa: '余裕たっぷりで飄々とした大人の女性の声。相手を煙に巻くような軽妙さ。',
    armorTint: 0x4e4259, accentTint: 0x8f6ba8, visorColor: 0xd966ff,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_smg', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_jammer', torso: 'torso_stealth', arms: 'arm_precision_rig', legs: 'leg_hover' },
  },
  {
    rank: 27, name: 'ケンゴ・アラシ', callsign: '嵐の突撃槍', gender: 'male', faction: '辺境決闘騎士団',
    role: 'bruiser', mechName: '突撃決闘機「テンペスト・ランサー」',
    bio: '正面突破の突撃戦術一本で成り上がった熱血ランサー。',
    intro: '真っ向勝負だ！ 嵐の突撃槍ケンゴ――貴様の懐を一気に貫く！',
    taunt: 'いい気迫だ！ そのまま来い、俺の槍とぶつけ合おうぜ！',
    defeat: 'くそっ、競り負けたか！ ……清々しい敗北だぜ！',
    bgmTitle: '疾風怒濤ランス', bgmGenre: 'スピーディ・ハードロック',
    ttsVoice: 'ACHIRD', ttsStyle: 'friendly, spirited passionate young warrior, upbeat earnest male mid voice',
    actingJa: '真っ直ぐで熱く、爽やかな青年戦士の声。正々堂々とした勝負を好む。',
    armorTint: 0x2d545e, accentTint: 0xd8a838, visorColor: 0x52f7ff,
    loadout: { weaponR: 'wpn_kinetic_lance', weaponL: 'wpn_autocannon', shoulder: 'shd_missile', pack: 'pack_thruster', head: 'head_valkyrie_crest', torso: 'torso_gladiator', arms: 'arm_servo_striker', legs: 'leg_strider_aero' },
  },
  {
    rank: 28, name: 'ローザ・カスティージョ', callsign: '灼熱の薔薇', gender: 'female', faction: '南域独立連盟',
    role: 'bruiser', mechName: '火炎決闘機「クリムゾン・ローズ」',
    bio: '火炎放射器と焼夷砲で戦場を薔薇色の炎に染める情熱の闘士。',
    intro: 'アミーゴ、熱いダンスを踊りましょう！ 灼熱の薔薇ローザが相手よ！',
    taunt: 'ほら、もっと燃え上がって！ 炎の中でこそ命は輝くのよ！',
    defeat: 'ああっ、情熱が足りないのは私の方だったみたいね……ブラボー！',
    bgmTitle: '灼熱のフラメンコ・メタル', bgmGenre: 'スパニッシュ・インダストリアル',
    ttsVoice: 'SULAFAT', ttsStyle: 'passionate, fiery warm female duelist, dramatic expressive lively cadence',
    actingJa: '情熱的で華やかな大人の女性の声。戦いをダンスのように楽しむドラマチックな抑揚。',
    armorTint: 0x992b36, accentTint: 0xf29f38, visorColor: 0xff6b35,
    loadout: { weaponR: 'wpn_thermite_launcher', weaponL: 'wpn_flamer', shoulder: 'shd_swarm_hive', pack: 'pack_reactive_core', head: 'head_crest_cmd', torso: 'torso_reactive', arms: 'arm_blade_duelist', legs: 'leg_boost_biped' },
  },
  {
    rank: 29, name: 'ギデオン・ブラック', callsign: '黒鉄の処刑人', gender: 'male', faction: '賞金稼ぎギルド・筆頭',
    role: 'heavy', mechName: '重処刑機「エクスキューショナー」',
    bio: '高額賞金首ばかりを狩り続けてきた無口な賞金稼ぎ。重徹甲スラグ砲の一撃が必殺。',
    intro: '賞金首か、挑戦者か……どちらにせよ、仕事はきっちり片付ける。',
    taunt: '頑丈な装甲だな。だが、このタングステン杭は防げない。',
    defeat: '……俺の負けだ。賞金はお前が持っていけ。',
    bgmTitle: '処刑人の足音', bgmGenre: 'ダーク・インダストリアル・ストンプ',
    ttsVoice: 'UMBRIEL', ttsStyle: 'smooth, brooding low-mid bounty hunter, calm gravelly understated menace',
    actingJa: '低く滑らかで凄みのある賞金稼ぎの声。感情を抑えたプロの冷徹さ。',
    armorTint: 0x222428, accentTint: 0x8f2e2e, visorColor: 0xff3b28,
    loadout: { weaponR: 'wpn_pile_cannon', weaponL: 'wpn_pilebunker', shoulder: 'shd_rail', pack: 'pack_smoke', head: 'head_audit_visor', torso: 'torso_juggernaut', arms: 'arm_hydraulic', legs: 'leg_heavy' },
  },
  {
    rank: 30, name: 'ノア・リンデン', callsign: '蒼穹の観測者', gender: 'female', faction: '気象観測衛星局・護衛官',
    role: 'sniper', mechName: '高高度偵察機「スカイ・オブザーバー」',
    bio: '飛行スラスターで高所を取り、広域レーダーで敵の動きを完全に把握して狙撃する。',
    intro: '風向きよし、視界良好。蒼穹の観測者ノア、交戦に入ります。',
    taunt: '上空からの射線には気づいていないようですね。',
    defeat: '高度優位を覆されるとは……お見事でした。',
    bgmTitle: '成層圏の静寂', bgmGenre: 'アンビエント・エレクトロロック',
    ttsVoice: 'ZEPHYR', ttsStyle: 'clear, bright calm aerial observer, crisp composed polite female tone',
    actingJa: '澄み渡る空のように明瞭で落ち着いた声。丁寧で冷静な戦術家。',
    armorTint: 0x4b7496, accentTint: 0xd4e2ec, visorColor: 0x52f0ff,
    loadout: { weaponR: 'wpn_laser', weaponL: 'wpn_sniper', shoulder: 'shd_emp_cannon', pack: 'pack_vtol_wing', head: 'head_radar_crown', torso: 'torso_striker_lite', arms: 'arm_precision_rig', legs: 'leg_strider_aero' },
  },
  {
    rank: 31, name: 'ブルータス・ゴードン', callsign: '鉄塊の狂牛', gender: 'male', faction: '鉱山防衛組合',
    role: 'heavy', mechName: '重突撃機「アイアン・ブル」',
    bio: '巨大な肩部装甲と散弾砲を携え、猛牛のように突進するパワーファイター。',
    intro: 'ブォオオ！ 俺の突進を止められるもんなら止めてみろ！',
    taunt: '逃げるな逃げるな！ 散弾の雨をゼロ距離で食らわせてやる！',
    defeat: 'ぐおっ、足腰が砕けたか……すげえパンチ力だぜ！',
    bgmTitle: '猛牛スタンピード', bgmGenre: 'ヘヴィ・グルーヴ・メタル',
    ttsVoice: 'ALGENIB', ttsStyle: 'rough, gravelly aggressive powerhouse brawler, loud guttural charging energy',
    actingJa: '野太く荒々しいパワーファイターの声。突進力と迫力に満ちた叫び。',
    armorTint: 0x594232, accentTint: 0xc24828, visorColor: 0xff7828,
    loadout: { weaponR: 'wpn_shotgun', weaponL: 'wpn_impact_hammer', shoulder: 'shd_cannon', pack: 'pack_thruster', head: 'head_cyclops_heavy', torso: 'torso_heavy', arms: 'arm_bastion', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 32, name: 'フィーネ・ベルク', callsign: '銀糸の操手', gender: 'female', faction: '自律兵器研究所',
    role: 'trooper', mechName: 'ドローン母機「シルバースレッド」',
    bio: '攻撃ドローンとパルスレーザーを糸のように操り、優雅に敵を絡め取る。',
    intro: '私のドローンたちと遊んでくれますか？ 逃がしませんよ。',
    taunt: 'ほら、もう包囲は完成しています。降参してもいいんですよ？',
    defeat: 'あぁ、糸が切れてしまいました……とても強い方ですね。',
    bgmTitle: '銀糸のマリオネット', bgmGenre: 'ミステリアス・シンセポップ',
    ttsVoice: 'VINDEMIATRIX', ttsStyle: 'soft, slightly eerie polite female drone operator, gentle poised delivery',
    actingJa: '物静かで丁寧な口調の柔らかい声。冷静に相手を追い詰める知性派。',
    armorTint: 0x7b8291, accentTint: 0x58c4d8, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_pulse_rifle', weaponL: 'wpn_scatter_laser', shoulder: 'shd_plasma_cannon', pack: 'pack_assault_drone', head: 'head_radar_crown', torso: 'torso_wedge', arms: 'arm_capacitor', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 33, name: 'トマス・グリム', callsign: '墓守の重砲', gender: 'male', faction: '廃艦墓場・管理人',
    role: 'artillery', mechName: '解体砲戦機「グレイブ・キーパー」',
    bio: '廃船ドックのスクラップを守り続ける無骨な重砲手。重厚な一撃で侵入者を追い払う。',
    intro: 'ここは鉄屑の墓場だ。お前の機体も並べてやろうか。',
    taunt: 'まだまだ砲弾は余っている。じっくり沈めてやるよ。',
    defeat: 'ふん……墓穴を掘ったのは俺の方だったか。悪くない腕だ。',
    bgmTitle: '錆船の鎮魂歌', bgmGenre: 'スロー・ヘヴィ・インダストリアル',
    ttsVoice: 'ENCELADUS', ttsStyle: 'weary, gravelly dry-humored older scrapyard guardian, deep unhurried cadence',
    actingJa: '乾いた渋みと哀愁を帯びた老獪な低音。皮肉を交えつつも潔い。',
    armorTint: 0x4f544c, accentTint: 0x9c6838, visorColor: 0xffb242,
    loadout: { weaponR: 'wpn_siege_howitzer', weaponL: 'wpn_grenade', shoulder: 'shd_bastion_mortar', pack: 'pack_mortar_barrage', head: 'head_armored', torso: 'torso_heavy', arms: 'arm_longbarrel', legs: 'leg_tank' },
  },
  {
    rank: 34, name: 'サヤ・カザマ', callsign: '翠嵐の双銃', gender: 'female', faction: '自由傭兵団・疾風班',
    role: 'recon', mechName: '双銃機動機「エメラルド・ゲイル」',
    bio: '二丁の高速連射火器を操り、縦横無尽に跳ね回るアクロバティックな決闘者。',
    intro: '翠嵐の双銃サヤ、いくよっ！ 撃ち合いで負けはしないから！',
    taunt: 'ほらほら、左右どっちから来るか読めるかな？',
    defeat: 'うわーん、負けちゃった！ でもすっごく楽しかったよ！',
    bgmTitle: '翠嵐ツインビート', bgmGenre: '爽快アップテンポ・ロック',
    ttsVoice: 'LAOMEDEIA', ttsStyle: 'cheerful, energetic agile female twin-gunner, bright lively upbeat pacing',
    actingJa: '明るく弾むような快活な声。撃ち合いを全力で楽しむポジティブな性格。',
    armorTint: 0x35785c, accentTint: 0x9be885, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_dual_smg_heavy', weaponL: 'wpn_smg', shoulder: 'shd_gatling_pod', pack: 'pack_vtol_wing', head: 'head_visor_wide', torso: 'torso_striker_lite', arms: 'arm_autoloader', legs: 'leg_strider_aero' },
  },
  {
    rank: 35, name: 'ロドリゴ・メンドーサ', callsign: '荒野のガンマン', gender: 'male', faction: '赤砂バウンティハンター',
    role: 'trooper', mechName: '早撃ち決闘機「デスペラード」',
    bio: '西部劇のガンマンのように早撃ちと精密射撃に命を懸ける伊達男。',
    intro: '決闘の合図はいらないぜ。……早撃ち勝負、始めようか！',
    taunt: 'おっと、危ないな！ だが俺の引き金の方がコンマ一秒速いぜ！',
    defeat: 'ハハッ……見事に撃ち抜かれたぜ。あんたが一流のガンマンだ。',
    bgmTitle: '荒野の早撃ち決闘', bgmGenre: 'ウェスタン・インダストリアルロック',
    ttsVoice: 'ALGIEBA', ttsStyle: 'easy-going, stylish suave gunslinger, smooth mid-low confident cowboy swagger',
    actingJa: '粋で余裕のある伊達男の声。軽快なリズムとクールな決め台詞。',
    armorTint: 0x7d5c3b, accentTint: 0xc99642, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_pile_cannon', weaponL: 'wpn_crc_carbine', shoulder: 'shd_rail', pack: 'pack_thruster', head: 'head_targeter', torso: 'torso_gladiator', arms: 'arm_precision_rig', legs: 'leg_reverse_joint' },
  },
  {
    rank: 36, name: 'タチアナ・ベロワ', callsign: '白銀の防壁', gender: 'female', faction: '極北要塞守備隊',
    role: 'heavy', mechName: '盾装重機「イージス・ベル」',
    bio: '圧倒的な防御力で敵の攻撃を全て受け流し、確実に反撃を叩き込む堅守のエキスパート。',
    intro: '私の盾を破れるかしら？ 持久戦なら誰にも負けないわ。',
    taunt: 'その程度では塗装も剥げないわよ。次は私の番ね。',
    defeat: '見事な貫通力ね……この盾を真正面から破るなんて。',
    bgmTitle: '白銀の城壁', bgmGenre: '重厚エピック・シンセ',
    ttsVoice: 'KORE', ttsStyle: 'firm, stoic steadfast female defender, composed resonant mid-register authority',
    actingJa: '揺るぎない安心感と威厳のある芯の通った声。落ち着いた重装戦士の風格。',
    armorTint: 0x8a9aa6, accentTint: 0x456278, visorColor: 0x67f0ff,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_shotgun', shoulder: 'shd_cannon', pack: 'pack_shield_drone', head: 'head_cyclops_heavy', torso: 'torso_frost_core', arms: 'arm_shield_gauntlet', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 37, name: 'ジン・ハヤブサ', callsign: '蒼天の隼', gender: 'male', faction: '空中機動試験中隊',
    role: 'recon', mechName: '空戦歩行機「ファルコン・マークIX」',
    bio: '滞空戦闘に特化した空戦エース。頭上からの急降下攻撃で敵のセンサーを翻弄する。',
    intro: '地面に張り付いてる奴に勝ち目はないぜ！ 空から決着をつけてやる！',
    taunt: '上だ、上を見ろよ！ もうロックオンは終わってるぜ！',
    defeat: 'くっ、対空射撃が上手いな……翼を折られちまったぜ。',
    bgmTitle: '蒼天急降下', bgmGenre: 'エアリアル・ハイスピード・シンセ',
    ttsVoice: 'FENRIR', ttsStyle: 'cocky, excitable aerial ace pilot, brisk energetic confident male mid-high voice',
    actingJa: '自信家でキレのあるスピード派の青年声。空中戦の爽快さを楽しむ口調。',
    armorTint: 0x2f5f8f, accentTint: 0xe6e6e6, visorColor: 0x52f7ff,
    loadout: { weaponR: 'wpn_pulse_rifle', weaponL: 'wpn_laser_blade', shoulder: 'shd_missile', pack: 'pack_vtol_wing', head: 'head_valkyrie_crest', torso: 'torso_striker_lite', arms: 'arm_stabilizer', legs: 'leg_strider_aero' },
  },
  {
    rank: 38, name: 'マルガリータ・ノヴァク', callsign: '毒蛾の舞姫', gender: 'female', faction: '地下化学プラント警備',
    role: 'artillery', mechName: '焼夷煙幕機「ヴェノム・モス」',
    bio: '焼夷弾と煙幕を織り交ぜ、じわじわと相手を追い詰める持久戦の名手。',
    intro: '毒蛾の鱗粉みたいに、じわじわ焼き尽くしてあげるわ。',
    taunt: '熱くなってきたでしょう？ まだ始まったばかりよ。',
    defeat: 'あらら、羽を焼かれちゃったわね……手強いお人だこと。',
    bgmTitle: '夜蛾の舞踏', bgmGenre: 'ダーク・インダストリアル・エレクトロ',
    ttsVoice: 'DESPINA', ttsStyle: 'sultry, teasing dark-humored female pilot, smooth measured alluring tone',
    actingJa: '妖艶でミステリアスな落ち着いた声。じわじわ追い詰める余裕の口調。',
    armorTint: 0x4b5e36, accentTint: 0xc97b28, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_thermite_launcher', weaponL: 'wpn_grenade', shoulder: 'shd_flare', pack: 'pack_ammo_smoke', head: 'head_jammer', torso: 'torso_reactive', arms: 'arm_capacitor', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 39, name: 'クルト・ウェーバー', callsign: '精密機械の鬼', gender: 'male', faction: '旧軍火器管制技師',
    role: 'sniper', mechName: '火器管制機「バリスティカ」',
    bio: '一切の弾道誤差を許さない理論派スナイパー。冷却コアを積み、高レートで精密射撃を行う。',
    intro: '弾道計算、補正完了。貴機の装甲強度なら三射で十分だ。',
    taunt: '統計的に見て、その回避軌道は最も被弾率が高いぞ。',
    defeat: '計算誤差……いや、貴様の操縦が理論値を超えているのか。',
    bgmTitle: '精密弾道方程式', bgmGenre: 'テクニカル・シンセサイザー',
    ttsVoice: 'SADALTAGER', ttsStyle: 'knowledgeable, precise analytical engineer pilot, articulate even male mid voice',
    actingJa: '理知的で明晰な理論派の声。数値を扱うような落ち着いた口調。',
    armorTint: 0x3b4a42, accentTint: 0x67c8a8, visorColor: 0x4bffc4,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_laser', shoulder: 'shd_emp_cannon', pack: 'pack_reactive_core', head: 'head_radar_crown', torso: 'torso_wedge', arms: 'arm_precision_rig', legs: 'leg_quad' },
  },
  {
    rank: 40, name: 'リリア・クロウ', callsign: '漆黒の鴉', gender: 'female', faction: '夜戦専門傭兵隊',
    role: 'recon', mechName: '夜戦強襲機「ナイト・クロウ」',
    bio: '暗闇から音もなく忍び寄り、散弾とブレードで一瞬にして勝負を決める夜戦の達人。',
    intro: '闇夜の鴉に狙われたら最後よ。……さあ、お休みの時間。',
    taunt: '背中ががら空きよ？ もっと周りを見ないと。',
    defeat: 'っ……目がいいのね。闇に紛れても見抜かれるなんて。',
    bgmTitle: '漆黒の羽音', bgmGenre: 'ステルス・ブレイクビーツ',
    ttsVoice: 'ERINOME', ttsStyle: 'quiet, sharp nocturnal female ambush pilot, cool crisp stealthy delivery',
    actingJa: '静かで鋭い夜戦エースの声。無駄口を叩かず淡々と仕留めにかかる。',
    armorTint: 0x1f222a, accentTint: 0x624885, visorColor: 0xd966ff,
    loadout: { weaponR: 'wpn_shotgun', weaponL: 'wpn_heat_blade', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_audit_visor', torso: 'torso_stealth', arms: 'arm_blade_duelist', legs: 'leg_reverse_joint' },
  },

  // ======================== RANK 041 - 060 (TIER C: 蒼銀級 / SILVER) ========================
  {
    rank: 41, name: 'アダム・スティール', callsign: '鋼の傭兵', gender: 'male', faction: '独立傭兵組合',
    role: 'trooper', mechName: '汎用カスタム「スティール・ハウンド」',
    bio: '奇をてらわぬ堅実な戦闘技術で中堅上位に居座り続ける実力派傭兵。',
    intro: '基本に忠実な奴が一番強い。それを今から証明してやるよ。',
    taunt: '悪くない立ち回りだ。だが俺の経験値にはまだ及ばねえな。',
    defeat: 'ふぅ、一本取られたな。お前ならもっと上を狙えるぜ。',
    bgmTitle: '鋼鉄のスタンダード', bgmGenre: '王道ミリタリー・ロック',
    ttsVoice: 'ORUS', ttsStyle: 'steady, reliable veteran mercenary, grounded firm mid-low male voice',
    actingJa: '落ち着きと安心感のある堅実な傭兵声。誇張のないリアルな佇まい。',
    armorTint: 0x4f5c4a, accentTint: 0xb59c5c, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_crc_carbine', shoulder: 'shd_cannon', pack: 'pack_thruster', head: 'head_armored', torso: 'torso_gladiator', arms: 'arm_stabilizer', legs: 'leg_boost_biped' },
  },
  {
    rank: 42, name: 'メイ・リン', callsign: '双龍の舞手', gender: 'female', faction: '東方武術機甲館',
    role: 'bruiser', mechName: '格闘歩行機「ツイン・ドラゴン」',
    bio: '流麗なフットワークから繰り出す連続格闘コンボを得意とする武闘派パイロット。',
    intro: '機体も体の一部！ 双龍の拳、受けてみなさい！',
    taunt: 'ふっ、隙だらけだよ！ もう一発いくよ！',
    defeat: 'くぅっ、見事なカウンター……修行が足りないね！',
    bgmTitle: '双龍演武', bgmGenre: 'カンフー・エレクトロロック',
    ttsVoice: 'ZEPHYR', ttsStyle: 'bright, spirited martial-artist female pilot, crisp rhythmic energetic voice',
    actingJa: '気合とキレのある快活な武闘家少女の声。リズミカルで元気な掛け声。',
    armorTint: 0x2d6b5e, accentTint: 0xe6c24c, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_power_knuckle', weaponL: 'wpn_laser_blade', shoulder: 'shd_flare', pack: 'pack_vtol_wing', head: 'head_valkyrie_crest', torso: 'torso_striker_lite', arms: 'arm_servo_striker', legs: 'leg_strider_aero' },
  },
  {
    rank: 43, name: 'セバスチャン・グレイ', callsign: '紳士の砲火', gender: 'male', faction: '旧貴族私設警備隊',
    role: 'artillery', mechName: '礼装重砲機「ノーブル・キャノン」',
    bio: '慇懃な物腰とは裏腹に、容赦ないプラズマ砲撃を叩き込む老執事パイロット。',
    intro: 'お待たせいたしました。極上のプラズマ砲火でおもてなしいたしましょう。',
    taunt: 'おや、お熱いのではありませんか？ まだおかわりがございますよ。',
    defeat: 'これはこれは、お見事な手並み。感服いたしました。',
    bgmTitle: '執事のティータイム砲撃', bgmGenre: 'エレガント・シンセ・マーチ',
    ttsVoice: 'CHARON', ttsStyle: 'polite, refined elderly butler pilot, dignified smooth deep voice with dry wit',
    actingJa: '礼儀正しく品格のある老執事の低音。丁寧な言葉遣いと圧倒的火力のギャップ。',
    armorTint: 0x2c303a, accentTint: 0xc9b47a, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_plasma', weaponL: 'wpn_laser', shoulder: 'shd_twin_plasma', pack: 'pack_reactive_core', head: 'head_crest_cmd', torso: 'torso_reactor', arms: 'arm_capacitor', legs: 'leg_quad' },
  },
  {
    rank: 44, name: 'カルラ・ディアス', callsign: '雷鳴の砲手', gender: 'female', faction: '発電所防衛傭兵',
    role: 'heavy', mechName: '荷電重装機「サンダー・メイデン」',
    bio: '発電所の余剰電力を活かしたエネルギー兵器戦術を極めたタフな女砲手。',
    intro: '高圧電流、チャージ完了！ 痺れる一撃をくらわせてあげるわ！',
    taunt: 'ほら、装甲がバチバチ言ってるわよ！ 耐えられるかしら？',
    defeat: 'うわっ、ブレーカーが落ちた！？ ……あんた、相当タフね！',
    bgmTitle: '高圧サンダーボルト', bgmGenre: 'エレクトロ・ヘヴィロック',
    ttsVoice: 'AUTONOE', ttsStyle: 'strong, energetic bold female gunner, bright punchy confident voice',
    actingJa: 'パワフルでさっぱりした姉御肌の声。豪快に高出力兵器をぶっ放す爽快さ。',
    armorTint: 0x3b4d6e, accentTint: 0x52d8ff, visorColor: 0x52f7ff,
    loadout: { weaponR: 'wpn_scatter_laser', weaponL: 'wpn_plasma', shoulder: 'shd_emp_cannon', pack: 'pack_reactive_core', head: 'head_cyclops_heavy', torso: 'torso_reactor', arms: 'arm_capacitor', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 45, name: 'マルコ・ヴェネツィア', callsign: '仮面の決闘者', gender: 'male', faction: '移動サーカス闘技団',
    role: 'recon', mechName: '曲芸機動機「ハーレクイン」',
    bio: '華麗なホバー移動と予測不能なフェイントで観客を沸かせるエンターテイナー。',
    intro: 'さあショータイムだ！ 仮面の決闘者マルコが、最高の舞台を演出してやろう！',
    taunt: 'おっと残念、そっちはフェイントさ！ 観客席が沸いてるぜ！',
    defeat: 'ブラボー！ 主役の座はお前に譲ろう。見事なフィナーレだ！',
    bgmTitle: '仮面のカーニバル', bgmGenre: 'ドラマチック・シンセロック',
    ttsVoice: 'PUCK', ttsStyle: 'theatrical, flamboyant upbeat male showman, expressive lively stage-performer delivery',
    actingJa: '芝居がかった華やかで陽気な声。観客を意識したエンターテイナー気質。',
    armorTint: 0x6b2d6b, accentTint: 0xe6c84c, visorColor: 0xff52d9,
    loadout: { weaponR: 'wpn_dual_smg_heavy', weaponL: 'wpn_laser_blade', shoulder: 'shd_flare', pack: 'pack_vtol_wing', head: 'head_visor_wide', torso: 'torso_wedge', arms: 'arm_blade_duelist', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 46, name: 'アンナ・リンドグレーン', callsign: '氷河の狙撃手', gender: 'female', faction: '極北観測隊',
    role: 'sniper', mechName: '極地狙撃機「グレイシア・アイ」',
    bio: '吹雪の中でも一ミリもブレない照準技術を誇る寡黙な狙撃手。',
    intro: '……照準固定。極北の吹雪のように、静かに終わらせます。',
    taunt: '動きを止めましたね。そこを狙っていました。',
    defeat: '……お見事です。私の狙撃を見切るとは。',
    bgmTitle: '氷河の残響', bgmGenre: '冷涼アンビエント・ビート',
    ttsVoice: 'ACHERNAR', ttsStyle: 'calm, soft quiet northern sniper, delicate serene steady female voice',
    actingJa: '静謐で透明感のある穏やかな声。感情の起伏が少ないプロのスナイパー。',
    armorTint: 0x6e889c, accentTint: 0xd0e6f5, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_rail', pack: 'pack_reactive_core', head: 'head_targeter', torso: 'torso_frost_core', arms: 'arm_precision_rig', legs: 'leg_boost_biped' },
  },
  {
    rank: 47, name: 'ボリス・カバノフ', callsign: '重装甲の猪', gender: 'male', faction: '採掘現場・重機班',
    role: 'tank', mechName: '重戦車脚「アイアン・ボア」',
    bio: 'キャタピラ脚で正面から突撃し、ロケット砲を至近距離でぶっ放す豪快男。',
    intro: '細かい作戦なんざ知らねえ！ 正面から突っ込んで吹き飛ばすだけだ！',
    taunt: 'ガハハ！ 俺の装甲に傷ひとつつかねえぞ！',
    defeat: 'ぐわぁっ、やりやがったな！ 頭がクラクラするぜ！',
    bgmTitle: '猪突猛進キャタピラ', bgmGenre: 'パワフル・ハードロック',
    ttsVoice: 'SADACHBIA', ttsStyle: 'boisterous, hearty heavy-set male brawler, deep lively booming laugh',
    actingJa: '豪快で細かいことを気にしない太い低音。真っ直ぐなパワーバカ。',
    armorTint: 0x5c5042, accentTint: 0xb86428, visorColor: 0xff8a3d,
    loadout: { weaponR: 'wpn_rocket', weaponL: 'wpn_shotgun', shoulder: 'shd_cannon', pack: 'pack_missile', head: 'head_cyclops_heavy', torso: 'torso_heavy', arms: 'arm_bastion', legs: 'leg_tank' },
  },
  {
    rank: 48, name: 'ヒカリ・アオヤマ', callsign: '閃光の電子娘', gender: 'female', faction: '地下ネットワーク解析班',
    role: 'recon', mechName: '電子戦機「フラッシュ・バイト」',
    bio: '電子戦ジャマーと自律ドローンで相手のHUDを狂わせるハッカー系パイロット。',
    intro: 'ハッキング準備オッケー！ あなたの機体、丸裸にしてあげる！',
    taunt: 'あはは、レーダーがバグってるよ？ こっちこっち！',
    defeat: 'うそっ、アナログ感覚で当ててきたの！？ すごーい！',
    bgmTitle: 'サイバー・グリッチ', bgmGenre: 'チップチューン・ブレイクビーツ',
    ttsVoice: 'LAOMEDEIA', ttsStyle: 'playful, quirky tech-savvy young female hacker, bright fast cheerful cadence',
    actingJa: 'お調子者で明るいハッカー少女の声。軽快なテンポと無邪気な驚き。',
    armorTint: 0x2b4a5e, accentTint: 0x4bffc4, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_pulse_rifle', weaponL: 'wpn_smg', shoulder: 'shd_emp_cannon', pack: 'pack_assault_drone', head: 'head_jammer', torso: 'torso_striker_lite', arms: 'arm_capacitor', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 49, name: 'エドガー・ストーン', callsign: '岩盤の守護者', gender: 'male', faction: '渓谷関所・守備隊長',
    role: 'heavy', mechName: '重防壁機「グラナイト・ウォール」',
    bio: '渓谷の関所を十年守り続けた鉄壁の男。盾腕と重機関砲で一歩も退かない。',
    intro: 'ここを通るなら俺を倒していけ。岩盤の守護者エドガー、参る。',
    taunt: '焦って撃っても無駄だ。俺の守りは崩せんぞ。',
    defeat: '見事だ……岩盤を砕く一撃、確かに受け取った。',
    bgmTitle: '岩盤の守備線', bgmGenre: '堅実インダストリアル・マーチ',
    ttsVoice: 'ALNILAM', ttsStyle: 'firm, immovable steadfast male guardian, deep solid composed voice',
    actingJa: '岩のように動じない重厚で誠実な低音。堅牢な守り手の誇り。',
    armorTint: 0x52524c, accentTint: 0x8f8262, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_heavy_mg', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_shield_drone', head: 'head_armored', torso: 'torso_juggernaut', arms: 'arm_shield_gauntlet', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 50, name: 'クリスティーナ・ベル', callsign: '蒼銀の弾丸', gender: 'female', faction: 'アリーナ中堅筆頭',
    role: 'trooper', mechName: '高速決闘機「シルバー・バレット」',
    bio: 'アリーナ50位の門番として知られるバランス型の優等生。ここから先が真の修羅場と語る。',
    intro: 'ここから先が上位戦線よ。蒼銀の弾丸クリスティーナ――あなたの実力、測らせてもらうわ！',
    taunt: 'いいリズムね！ でも上位ランカーの速度はこんなものじゃないわよ！',
    defeat: '合格よ……！ その腕なら、きっとトップランカーとも渡り合えるわ。',
    bgmTitle: '蒼銀のゲートキーパー', bgmGenre: '疾走シンセ・ハードロック',
    ttsVoice: 'KORE', ttsStyle: 'confident, crisp gatekeeper ace female pilot, firm encouraging competitive tone',
    actingJa: '凛として頼もしい中堅筆頭の女エース。挑戦者の実力を認める爽やかな強さ。',
    armorTint: 0x8c9aa8, accentTint: 0x3b78b8, visorColor: 0x67f0ff,
    loadout: { weaponR: 'wpn_crc_carbine', weaponL: 'wpn_scatter_laser', shoulder: 'shd_missile', pack: 'pack_vtol_wing', head: 'head_valkyrie_crest', torso: 'torso_gladiator', arms: 'arm_precision_rig', legs: 'leg_boost_biped' },
  },
  {
    rank: 51, name: 'サムエル・ホーク', callsign: '砂漠の鷹', gender: 'male', faction: '長距離偵察組合',
    role: 'sniper', mechName: '偵察狙撃機「デザート・ホーク」',
    bio: '鋭い動体視力で遠距離から敵の脚部を狙い撃つベテラン偵察手。',
    intro: '鷹の目からは逃げられんぞ。まずは脚を止めさせてもらう。',
    taunt: 'ほら、動きが鈍ったな。次で仕留めるぜ。',
    defeat: 'ちっ、逆に懐へ入られたか。……いい勘をしてるぜ。',
    bgmTitle: '鷹の滑空', bgmGenre: 'ドライ・ロックビート',
    ttsVoice: 'IAPETUS', ttsStyle: 'sharp, experienced scout sniper, clear confident mid-low male tone',
    actingJa: '鋭く引き締まった偵察兵の中低音。冷静に獲物の動きを読む。',
    armorTint: 0x8c7652, accentTint: 0x4a5e48, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_autocannon', shoulder: 'shd_rail', pack: 'pack_smoke', head: 'head_recon', torso: 'torso_turbine', arms: 'arm_precision_rig', legs: 'leg_reverse_joint' },
  },
  {
    rank: 52, name: 'ユリア・コワルスキー', callsign: '爆炎のエンジニア', gender: 'female', faction: '爆破解体専門班',
    role: 'artillery', mechName: '爆破作業機「ダイナマイト・ガール」',
    bio: '建物解体のプロがそのままアリーナに参戦。爆風の範囲計算が異様に正確。',
    intro: '発破作業、開始するわよ！ 吹き飛ばされないように気をつけてね！',
    taunt: 'はいっ、着弾予測ドンピシャ！ 派手な花火でしょ？',
    defeat: 'あちゃー、自爆寸前！ あんたの回避力、計算外だわ！',
    bgmTitle: '発破カウントダウン', bgmGenre: 'パンキッシュ・インダストリアル',
    ttsVoice: 'CALLIRRHOE', ttsStyle: 'lively, fearless female demolition expert, upbeat breezy confident tone',
    actingJa: '気さくで度胸のある爆破技師の女性声。派手な爆発を楽しむ陽気さ。',
    armorTint: 0xa65c28, accentTint: 0x262626, visorColor: 0xff8a3d,
    loadout: { weaponR: 'wpn_grenade', weaponL: 'wpn_thermite_launcher', shoulder: 'shd_cluster', pack: 'pack_mortar_barrage', head: 'head_siege_dome', torso: 'torso_reactive', arms: 'arm_hydraulic', legs: 'leg_heavy' },
  },
  {
    rank: 53, name: 'デビッド・マーサー', callsign: '鉄屑の海賊', gender: 'male', faction: '沿岸サルベージ団',
    role: 'bruiser', mechName: '海賊仕様機「ラスティ・コルセア」',
    bio: '錆船ドックを縄張りにする荒くれ海賊。散弾砲とヒートブレードで強引に奪い取る。',
    intro: 'ヒャハッ、いいパーツを積んでるな！ 全部置いていきな！',
    taunt: 'ほらほら、もっと寄越せよ！ 鉄屑にして剥ぎ取ってやる！',
    defeat: 'げっ、返り討ちかよ！？ ……覚えてやがれ！',
    bgmTitle: '錆船の海賊旗', bgmGenre: 'ラフ・パンク・ロック',
    ttsVoice: 'ZUBENELGENUBI', ttsStyle: 'rowdy, cocky scrapyard pirate, casual rough mid-low male swagger',
    actingJa: '荒っぽく柄の悪い海賊風の声。どこか憎めない三枚目的な勢い。',
    armorTint: 0x5c3e32, accentTint: 0x3b7a7a, visorColor: 0xff6b35,
    loadout: { weaponR: 'wpn_shotgun', weaponL: 'wpn_heat_blade', shoulder: 'shd_gatling_pod', pack: 'pack_ammo_smoke', head: 'head_cyclops_heavy', torso: 'torso_cage', arms: 'arm_servo_striker', legs: 'leg_boost_biped' },
  },
  {
    rank: 54, name: 'サラサ・ミズノ', callsign: '流水の剣士', gender: 'female', faction: '水上都市警備隊',
    role: 'bruiser', mechName: 'ホバー剣闘機「リバー・ストリーム」',
    bio: '水面上を滑るようなホバー機動から、鋭いレーザーブレードを繰り出す優雅な剣士。',
    intro: '流れに逆らわず、静かに斬り伏せます。……いざ、尋常に。',
    taunt: '力みすぎです。その一撃、すべて受け流してみせます。',
    defeat: 'お見事……静かな水面に波紋を広げるような一撃でした。',
    bgmTitle: '流水の剣舞', bgmGenre: 'メロウ・ドラムンベース',
    ttsVoice: 'AOEDE', ttsStyle: 'flowing, serene graceful female blade duelist, breezy calm poise',
    actingJa: '流水のように滑らかで涼やかな声。落ち着いた武人の品格。',
    armorTint: 0x2e6478, accentTint: 0x8ad4e6, visorColor: 0x4bffc4,
    loadout: { weaponR: 'wpn_laser_blade', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_beam_lance', pack: 'pack_vtol_wing', head: 'head_valkyrie_crest', torso: 'torso_wedge', arms: 'arm_blade_duelist', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 55, name: 'フランツ・ケラー', callsign: '重火器の番人', gender: 'male', faction: '武器工廠テストパイロット',
    role: 'heavy', mechName: '兵器試験機「アーセナル・テスト」',
    bio: '武器工廠の試作重火器を実戦データ収集のためにアリーナへ持ち込む技術系パイロット。',
    intro: '新型火器の耐久テストに協力してもらうぞ。さあ、データを取らせてくれ！',
    taunt: 'ふむ、反動制御は良好だな。次は連射モードを試すぞ！',
    defeat: 'むう、冷却系に課題ありか……貴重なデータを感謝する！',
    bgmTitle: '兵器工廠の鼓動', bgmGenre: 'インダストリアル・テクノ',
    ttsVoice: 'RASALGETHI', ttsStyle: 'focused, methodical weapons test pilot, informative enthusiastic male mid tone',
    actingJa: '研究熱心で真面目な技術者の声。戦闘中もデータ収集を楽しむ知的好奇心。',
    armorTint: 0x4a525c, accentTint: 0xd9a838, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_rotary_autocannon', weaponL: 'wpn_plasma', shoulder: 'shd_gatling_pod', pack: 'pack_reactive_core', head: 'head_radar_crown', torso: 'torso_juggernaut', arms: 'arm_longbarrel', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 56, name: 'エマ・カーター', callsign: '黄昏の射手', gender: 'female', faction: '国境自警団',
    role: 'trooper', mechName: '自警団仕様「トワイライト・ガード」',
    bio: '故郷の村を守るために賞金を稼ぐ誠実な女傭兵。堅実な中距離射撃が持ち味。',
    intro: '村の修理費がかかってるの。悪いけど、ここで勝たせてもらうわ！',
    taunt: '負けるわけにはいかないの！ もう一押し！',
    defeat: 'くっ……強いのね。でも次は絶対に負けないから！',
    bgmTitle: '黄昏の約束', bgmGenre: 'エモーショナル・ロック',
    ttsVoice: 'SULAFAT', ttsStyle: 'earnest, warm determined female militia pilot, heartfelt steady tone',
    actingJa: '実直で温かみのある芯の強い声。守るべきもののために戦うひたむきさ。',
    armorTint: 0x7a523e, accentTint: 0xd99b52, visorColor: 0xffb84d,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_smg', shoulder: 'shd_missile', pack: 'pack_repair_drone', head: 'head_std', torso: 'torso_std', arms: 'arm_stabilizer', legs: 'leg_boost_biped' },
  },
  {
    rank: 57, name: 'ガブリエル・サントス', callsign: '疾風の跳躍者', gender: 'male', faction: '高架渓谷ランナー',
    role: 'recon', mechName: '跳躍機動機「スカイ・ホッパー」',
    bio: '逆関節脚の跳躍力を活かして高架や障害物を飛び回るパルクール系パイロット。',
    intro: '高所から見下ろす景色は最高だぜ！ さあ、追いかけっこの始まりだ！',
    taunt: 'そっちじゃねえよ！ 頭の上を通り抜けてやったぜ！',
    defeat: 'うおっ、空中で撃ち抜かれた！？ やるじゃねえか！',
    bgmTitle: 'スカイウェイ・ジャンプ', bgmGenre: '軽快ブレイクビーツ・ロック',
    ttsVoice: 'ACHIRD', ttsStyle: 'upbeat, agile friendly parkour pilot, breezy lively male voice',
    actingJa: '軽やかで人懐っこい青年声。跳躍とスピードを楽しむ陽気なスタイル。',
    armorTint: 0x3b6e6c, accentTint: 0xf0b252, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_dual_smg_heavy', weaponL: 'wpn_shotgun', shoulder: 'shd_swarm_hive', pack: 'pack_vtol_wing', head: 'head_recon', torso: 'torso_striker_lite', arms: 'arm_autoloader', legs: 'leg_strider_aero' },
  },
  {
    rank: 58, name: 'オルガ・ペトロワ', callsign: '鉄槌の女傑', gender: 'female', faction: '重工業労働組合',
    role: 'heavy', mechName: '重作業改装機「ハンマー・クィーン」',
    bio: '大型クレーン歩行機の操縦士から転身した豪傑。重装甲とハンマーで敵を薙ぎ払う。',
    intro: 'ひ弱な機体じゃ私のハンマーは受けられないわよ！ かかってきなさい！',
    taunt: 'ほらほら、逃げ回ってばかりじゃ様にならないわよ！',
    defeat: 'ハハッ、大した根性ね！ 気に入ったわ、またやりましょう！',
    bgmTitle: '重工ハンマー・ビート', bgmGenre: 'ヘヴィ・インダストリアル',
    ttsVoice: 'GACRUX', ttsStyle: 'robust, hearty commanding female industrial powerhouse, mature resonant laugh',
    actingJa: '肝っ玉の据わった豪快な姉御声。力強くもさっぱりとした気風。',
    armorTint: 0x5c4a38, accentTint: 0xd98a28, visorColor: 0xffa032,
    loadout: { weaponR: 'wpn_impact_hammer', weaponL: 'wpn_pile_cannon', shoulder: 'shd_cannon', pack: 'pack_shield_drone', head: 'head_armored', torso: 'torso_heavy', arms: 'arm_shield_gauntlet', legs: 'leg_colossus_heavy' },
  },
  {
    rank: 59, name: 'ニコライ・ヴォルフ', callsign: '灰狼の斥候', gender: 'male', faction: '国境偵察小隊・退役',
    role: 'recon', mechName: '偵察強襲機「グレイ・ウルフ」',
    bio: '群れを離れた孤高の斥候。低姿勢からの奇襲と素早い離脱を繰り返す。',
    intro: '狼の狩りを見せてやる。……噛みついたら離さないぞ。',
    taunt: '足音が重いぞ。もう背後を取らせてもらった。',
    defeat: 'ぐっ……手強い獲物だったな。俺の負けだ。',
    bgmTitle: '孤狼の夜駆け', bgmGenre: 'ダーク・ベースライン・ロック',
    ttsVoice: 'UMBRIEL', ttsStyle: 'low, smooth intense lone-wolf scout, cool controlled predatory male voice',
    actingJa: '低く落ち着いた一匹狼の声。静かな闘志と野性味を秘めた口調。',
    armorTint: 0x4c5258, accentTint: 0x9aa4ad, visorColor: 0xff5252,
    loadout: { weaponR: 'wpn_crc_carbine', weaponL: 'wpn_heat_blade', shoulder: 'shd_missile', pack: 'pack_smoke', head: 'head_recon', torso: 'torso_stealth', arms: 'arm_stabilizer', legs: 'leg_reverse_joint' },
  },
  {
    rank: 60, name: 'リナ・フォンテン', callsign: '虹色の分光師', gender: 'female', faction: '光学兵器工房',
    role: 'sniper', mechName: '光学試作機「プリズム・アーク」',
    bio: '光学レンズの設計士が自ら乗り込むレーザー特化機。美しい光条で敵を射抜く。',
    intro: '最新の光学レンズ、試させてもらいますね！ 眩しいですよ！',
    taunt: '焦点バッチリ！ この光条は避けられませんよ！',
    defeat: 'わわっ、レンズが割れちゃった！ 次はもっと強化ガラスにします！',
    bgmTitle: 'プリズム・スペクトル', bgmGenre: 'クリア・シンセポップ',
    ttsVoice: 'ZEPHYR', ttsStyle: 'bright, enthusiastic female optics engineer, clear sparkling upbeat delivery',
    actingJa: '明るく好奇心旺盛なエンジニア女性の声。光や技術を愛する爽やかな口調。',
    armorTint: 0x5c6e8f, accentTint: 0x52f7ff, visorColor: 0x52f7ff,
    loadout: { weaponR: 'wpn_scatter_laser', weaponL: 'wpn_laser', shoulder: 'shd_beam_lance', pack: 'pack_reactive_core', head: 'head_radar_crown', torso: 'torso_reactor', arms: 'arm_capacitor', legs: 'leg_hover' },
  },

  // ======================== RANK 061 - 080 (TIER D: 鋼鉄級 / IRON) ========================
  {
    rank: 61, name: 'ハリー・スミス', callsign: '鉄屑の砲手', gender: 'male', faction: 'スクラップ回収組合',
    role: 'artillery', mechName: '改装砲撃機「ボイラー・マークII」',
    bio: '廃品ロケット砲を修理して使い続ける粘り強い中堅パイロット。',
    intro: '古い装備だって整備すりゃ一級品だ！ ロケットの雨を食らいな！',
    taunt: 'ほら、直撃コースだぜ！ 避けきれるかな？',
    defeat: 'あーあ、また修理代がかさむぜ……お前の勝ちだ！',
    bgmTitle: 'ボイラー室のビート', bgmGenre: 'インダストリアル・ロック',
    ttsVoice: 'ALGIEBA', ttsStyle: 'easy-going, practical working-class mechanic pilot, warm mid-low male tone',
    actingJa: '気さくで生活感のある現場傭兵の声。実直で憎めないベテラン。',
    armorTint: 0x6b5c42, accentTint: 0xc26e28, visorColor: 0xff9832,
    loadout: { weaponR: 'wpn_rocket', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_missile', head: 'head_std', torso: 'torso_heavy', arms: 'arm_longbarrel', legs: 'leg_heavy' },
  },
  {
    rank: 62, name: 'ユミ・ハセガワ', callsign: '疾風の配達人', gender: 'female', faction: '辺境特急便',
    role: 'recon', mechName: '特急仕様機「エクスプレス・ゼロ」',
    bio: '危険地帯を駆け抜ける配達員。スピード違反上等の突撃戦法で相手を圧倒する。',
    intro: 'お届け物でーす！ 鉛玉の特急便、サインはいらないよっ！',
    taunt: '遅い遅い！ 納期に間に合わなくなっちゃうよ！',
    defeat: 'うわーん、時間オーバー！ 配達失敗だあ！',
    bgmTitle: '特急デリバリー・ラン', bgmGenre: 'ハイテンポ・ポップロック',
    ttsVoice: 'LEDA', ttsStyle: 'energetic, cheerful fast-talking female courier, bright youthful enthusiasm',
    actingJa: '元気いっぱいで早口な配達員少女の声。明るくコミカルなノリ。',
    armorTint: 0x3b78a6, accentTint: 0xf5d64c, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_smg', weaponL: 'wpn_dual_smg_heavy', shoulder: 'shd_flare', pack: 'pack_thruster', head: 'head_recon', torso: 'torso_turbine', arms: 'arm_autoloader', legs: 'leg_boost_biped' },
  },
  {
    rank: 63, name: 'パブロ・ルイス', callsign: '溶岩の盾', gender: 'male', faction: '火山帯鉱山警備',
    role: 'heavy', mechName: '耐熱重装機「マグマ・シェル」',
    bio: '高温の鉱山で鍛えた耐熱装甲と火炎放射器で敵を蒸し焼きにする。',
    intro: '俺の装甲は溶岩にも耐えるぜ。熱い勝負をしようじゃないか！',
    taunt: 'おっと、オーバーヒート寸前じゃないか？ もっと炙ってやるぜ！',
    defeat: 'アツッ……さすがの耐熱装甲も限界か！ 参ったぜ！',
    bgmTitle: 'マグマ・コア', bgmGenre: 'ヘヴィ・リズム・インダストリアル',
    ttsVoice: 'SCHEDAR', ttsStyle: 'steady, tough rugged miner guard, firm mid-low male cadence',
    actingJa: 'タフで落ち着いた鉱山警備員の中低音。熱戦を楽しむ逞しさ。',
    armorTint: 0x733224, accentTint: 0xe68428, visorColor: 0xff6228,
    loadout: { weaponR: 'wpn_flamer', weaponL: 'wpn_shotgun', shoulder: 'shd_cannon', pack: 'pack_reactive_core', head: 'head_cyclops_heavy', torso: 'torso_reactive', arms: 'arm_shield_gauntlet', legs: 'leg_heavy' },
  },
  {
    rank: 64, name: 'ソフィー・デュポン', callsign: '硝煙の画家', gender: 'female', faction: '戦場記録画家',
    role: 'sniper', mechName: '観測狙撃機「パレット・スコープ」',
    bio: '戦場の硝煙と閃光を芸術と捉える変わり者。美しい弾道を描いて敵を射抜く。',
    intro: '素敵なシルエットですね。私のキャンバスに、閃光の一筆を添えましょう。',
    taunt: 'あら、いい構図ですわ！ そのまま一瞬だけ止まっていてください！',
    defeat: 'まあ……見事な筆致ですね。今回の傑作はあなたの勝ちですわ。',
    bgmTitle: '硝煙のアトリエ', bgmGenre: 'アート・エレクトロニカ',
    ttsVoice: 'VINDEMIATRIX', ttsStyle: 'dreamy, artistic gentle female painter pilot, soft refined whimsical cadence',
    actingJa: 'おっとりしつつ独特の芸術観を持つ柔らかな声。マイペースな強さ。',
    armorTint: 0x6e5a7a, accentTint: 0xe6a85c, visorColor: 0xff82d9,
    loadout: { weaponR: 'wpn_laser', weaponL: 'wpn_sniper', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_targeter', torso: 'torso_wedge', arms: 'arm_precision_rig', legs: 'leg_hover' },
  },
  {
    rank: 65, name: 'カール・ハインツ', callsign: '鉄橋の守衛', gender: 'male', faction: '旧高速道路管理隊',
    role: 'tank', mechName: '橋梁防衛車「ブリッジ・ガード」',
    bio: '崩落高架の通行料を徴収していた頑固親父。キャタピラ脚でどっしり構えて撃ち合う。',
    intro: '通行料は払ってもらうぞ！ 払わんと言うなら砲弾で徴収だ！',
    taunt: '頑固なのが俺の取り柄だ。一歩も退かんぞ！',
    defeat: 'ぐぬう……今日のところはタダで通してやるわい！',
    bgmTitle: '高架橋の番人', bgmGenre: '重厚行進曲・インダストリアル',
    ttsVoice: 'ALGENIB', ttsStyle: 'grumpy, stubborn older bridge warden, gravelly gruff comic grit',
    actingJa: '頑固でぶっきらぼうな親父のしゃがれ声。実直でどこか愛嬌がある。',
    armorTint: 0x4a5248, accentTint: 0xb89642, visorColor: 0xffb84d,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_heavy_mg', shoulder: 'shd_cannon', pack: 'pack_ammo_smoke', head: 'head_armored', torso: 'torso_heavy', arms: 'arm_bastion', legs: 'leg_tank' },
  },
  {
    rank: 66, name: 'レイラ・ハッサン', callsign: '砂丘の閃光', gender: 'female', faction: 'オアシス防衛団',
    role: 'trooper', mechName: '砂漠汎用機「デューン・フラッシュ」',
    bio: '砂漠の照り返しを利用して戦う機敏な戦士。パルスレーザーの連射が鋭い。',
    intro: '砂丘の閃光、見切れるかしら？ 真っ向から勝負よ！',
    taunt: '動きがいいわね！ でも、私の連射速度の方が上よ！',
    defeat: 'くっ……やられたわ。いい勝負だったわね！',
    bgmTitle: 'オアシスの風', bgmGenre: 'グルーヴィー・エスニックビート',
    ttsVoice: 'CALLIRRHOE', ttsStyle: 'confident, nimble bright female desert fighter, smooth spirited pace',
    actingJa: 'ハキハキと勢いのある凛とした声。潔く爽やかな戦いぶり。',
    armorTint: 0xb89462, accentTint: 0x2d7878, visorColor: 0x4bffc4,
    loadout: { weaponR: 'wpn_pulse_rifle', weaponL: 'wpn_crc_carbine', shoulder: 'shd_missile', pack: 'pack_thruster', head: 'head_visor_wide', torso: 'torso_turbine', arms: 'arm_stabilizer', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 67, name: 'ジャック・スパーク', callsign: '過負荷の男', gender: 'male', faction: '違法チューン工房',
    role: 'bruiser', mechName: '過給機体「オーバークロック」',
    bio: '安全装置を全て外した過給コアで無茶な突撃を仕掛けるスリル中毒者。',
    intro: '安全装置？ そんなもん捨てちまったぜ！ フルスロットルで行くぞ！',
    taunt: '出力120パーセント！ 最高にハイになってきたぜ！',
    defeat: 'うおっ、冷却が追いつかねえ！ やりすぎたかー！',
    bgmTitle: 'レッドゾーン突破', bgmGenre: 'ハイエナジー・テクノロック',
    ttsVoice: 'PULCHERRIMA', ttsStyle: 'hyper, reckless adrenaline-junkie tuner, fast loud excited male voice',
    actingJa: '勢い任せでテンションの高い無鉄砲キャラ。早口でスリルを楽しむ。',
    armorTint: 0x993828, accentTint: 0xffe042, visorColor: 0xff5252,
    loadout: { weaponR: 'wpn_pilebunker', weaponL: 'wpn_flamer', shoulder: 'shd_plasma_cannon', pack: 'pack_reactive_core', head: 'head_visor_wide', torso: 'torso_reactor', arms: 'arm_servo_striker', legs: 'leg_boost_biped' },
  },
  {
    rank: 68, name: 'ニーナ・モレノ', callsign: '鉄線の踊り子', gender: 'female', faction: '廃工場ストリート団',
    role: 'recon', mechName: '軽装跳躍機「ワイヤー・ダンサー」',
    bio: '廃工場の鉄骨を飛び移るような軽快なステップで弾をかわすストリート出身ファイター。',
    intro: 'あたしのステップ、目で追える？ 楽しく踊ろうよ！',
    taunt: 'ほら外れた！ もっとよく狙わないと当たらないよ！',
    defeat: 'あいたっ、足元をすくわれた！ ……あんた、リズム感いいね！',
    bgmTitle: 'ストリート・ステップ', bgmGenre: 'ファンキー・ブレイクビーツ',
    ttsVoice: 'AOEDE', ttsStyle: 'breezy, rhythmic playful female street dancer pilot, light energetic cadence',
    actingJa: '軽快でリズム感あふれる明るい声。ストリート風の気さくな口調。',
    armorTint: 0x523b6b, accentTint: 0x4bffc4, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_smg', weaponL: 'wpn_laser_blade', shoulder: 'shd_flare', pack: 'pack_vtol_wing', head: 'head_recon', torso: 'torso_striker_lite', arms: 'arm_blade_duelist', legs: 'leg_reverse_joint' },
  },
  {
    rank: 69, name: 'ハインリヒ・バウアー', callsign: '重砲の教官', gender: 'male', faction: '士官学校・元射撃教官',
    role: 'artillery', mechName: '教導砲戦機「インストラクター」',
    bio: '規律正しい砲撃戦術を叩き込む元教官。基礎の重要性を身をもって教える。',
    intro: '姿勢が甘い！ 射撃の基本から叩き直してやろう！',
    taunt: 'よし、回避は合格点だ。だが反撃が遅いぞ！',
    defeat: 'うむ、見事な応用力だ。……満点を与えてやろう！',
    bgmTitle: '教官の演習場', bgmGenre: '規律マーチ・ロック',
    ttsVoice: 'IAPETUS', ttsStyle: 'strict, booming military instructor, clear crisp authoritative male voice',
    actingJa: '厳格だが面倒見の良い鬼教官の声。ハキハキとした号令調。',
    armorTint: 0x424d3b, accentTint: 0xc29e48, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_grenade', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_mortar_barrage', head: 'head_targeter', torso: 'torso_std', arms: 'arm_longbarrel', legs: 'leg_quad' },
  },
  {
    rank: 70, name: 'マヤ・クリスタル', callsign: '水晶の盾', gender: 'female', faction: '鉱物輸送護衛隊',
    role: 'heavy', mechName: '護衛重装機「クォーツ・ガード」',
    bio: 'リペアドローンと堅牢な装甲で長期戦に持ち込む粘り強い護衛官。',
    intro: '護衛任務の延長ね。私が倒れる前に、あなたの弾が尽きるわ。',
    taunt: 'リペア完了。さあ、第二ラウンドといきましょうか。',
    defeat: '回復が追いつかないなんて……すごい火力ね。',
    bgmTitle: 'クリスタル・シールド', bgmGenre: 'クリア・アンビエントロック',
    ttsVoice: 'ERINOME', ttsStyle: 'calm, steady composed female escort guard, clear dependable tone',
    actingJa: '落ち着いた信頼感のある護衛官の声。焦らず淡々と対応する。',
    armorTint: 0x627a82, accentTint: 0xb4e2eb, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_laser', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_repair_drone', head: 'head_armored', torso: 'torso_heavy', arms: 'arm_shield_gauntlet', legs: 'leg_heavy' },
  },
  {
    rank: 71, name: 'ディエゴ・バルガス', callsign: '錆錨の甥', gender: 'male', faction: '独立整備工房',
    role: 'trooper', mechName: '工房特製機「レンチ・ランナー」',
    bio: '整備士一家の出身で、頑丈さと整備性だけを追求した無骨な機体を駆る。',
    intro: '見た目は無骨だが中身は極上だぜ！ 整備屋の意地、見せてやる！',
    taunt: 'おっ、いい音で回るな！ まだまだ戦えるぜ！',
    defeat: 'ぐはっ、フレームが歪んだか……修理が大変そうだぜ！',
    bgmTitle: 'レンチとオイルの唄', bgmGenre: 'カントリー・インダストリアル',
    ttsVoice: 'ACHIRD', ttsStyle: 'friendly, down-to-earth young mechanic, warm cheerful male mid voice',
    actingJa: '人懐っこく気さくな整備士の青年声。機体への愛情が伝わる口調。',
    armorTint: 0x755e42, accentTint: 0xd99b43, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_shotgun', shoulder: 'shd_cannon', pack: 'pack_repair_drone', head: 'head_std', torso: 'torso_cage', arms: 'arm_hydraulic', legs: 'leg_std' },
  },
  {
    rank: 72, name: 'アイリス・チェン', callsign: '翡翠の狙撃手', gender: 'female', faction: '高層廃墟監視班',
    role: 'sniper', mechName: '狙撃歩行機「ジェイド・アイ」',
    bio: '緑の光学センサーがトレードマークの中堅スナイパー。一撃離脱を徹底する。',
    intro: '距離は十分。翡翠の照準に捉えられたら逃げられませんよ。',
    taunt: '焦って突っ込んできましたね。そこが狙い目です。',
    defeat: 'っ……距離を詰められましたね。私の負けです。',
    bgmTitle: '翡翠の照準', bgmGenre: '静謐エレクトロ・ロック',
    ttsVoice: 'KORE', ttsStyle: 'composed, sharp disciplined female marksman, crisp focused delivery',
    actingJa: '冷静で的確な狙撃手の声。落ち着きと鋭さを兼ね備える。',
    armorTint: 0x2e5e4a, accentTint: 0x7be0a8, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_smg', shoulder: 'shd_rail', pack: 'pack_smoke', head: 'head_targeter', torso: 'torso_stealth', arms: 'arm_precision_rig', legs: 'leg_boost_biped' },
  },
  {
    rank: 73, name: 'トニー・スパイク', callsign: '鉄杭の暴れん坊', gender: 'male', faction: '地下闘技場・中堅',
    role: 'bruiser', mechName: '突撃杭機「スパイク・バンカー」',
    bio: 'パイルバンカーの一撃必殺にロマンを懸けるお祭り男。当たれば勝ち、外せば負け。',
    intro: '一発当てりゃ俺の勝ちだ！ パイルバンカーのロマン、味わっていきな！',
    taunt: 'おいおい避けるなよ！ 漢なら正面から受け止めろって！',
    defeat: 'ああっ、外した隙を突かれた！ でも悔いはねえぜ！',
    bgmTitle: '鉄杭ロマンチカ', bgmGenre: 'アッパー・パンクロック',
    ttsVoice: 'FENRIR', ttsStyle: 'enthusiastic, loud romantic brawler, excitable cheerful male mid-high voice',
    actingJa: 'ロマン派でノリの良い熱血漢。勢い満点で気持ちのいい叫び声。',
    armorTint: 0x7a382e, accentTint: 0xd9a838, visorColor: 0xff8a3d,
    loadout: { weaponR: 'wpn_pilebunker', weaponL: 'wpn_shotgun', shoulder: 'shd_flare', pack: 'pack_thruster', head: 'head_cyclops_heavy', torso: 'torso_gladiator', arms: 'arm_servo_striker', legs: 'leg_boost_biped' },
  },
  {
    rank: 74, name: 'クララ・シュミット', callsign: '鋼の衛生兵', gender: 'female', faction: '野戦救護隊・護衛',
    role: 'trooper', mechName: '救護護衛機「メディック・ガード」',
    bio: '救護艇の護衛で鍛えた冷静な防衛戦術。リペアドローンで粘り強く戦う。',
    intro: '怪我をする前に降参してくださいね。……では、始めます！',
    taunt: '大丈夫、急所は外して撃っていますから！',
    defeat: 'あらら、私が手当てされる側になっちゃいましたね……。',
    bgmTitle: '白衣の防衛線', bgmGenre: '爽やかシンセ・ポップロック',
    ttsVoice: 'SULAFAT', ttsStyle: 'kind, steady caring female field medic, warm gentle yet firm voice',
    actingJa: '優しく包容力のある衛生兵の声。相手を気遣いつつも腕は確か。',
    armorTint: 0xb8c2ba, accentTint: 0xd94848, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_crc_carbine', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_flare', pack: 'pack_repair_drone', head: 'head_std', torso: 'torso_std', arms: 'arm_stabilizer', legs: 'leg_std' },
  },
  {
    rank: 75, name: 'ベンジャミン・コルト', callsign: '連射の保安官', gender: 'male', faction: '辺境開拓地・保安官',
    role: 'trooper', mechName: '保安官機「シェリフ・スター」',
    bio: '開拓地の治安を守る保安官。ガトリング砲でならず者を制圧する。',
    intro: '法と秩序の時間だ。大人しく武器を捨てる気はないようだな！',
    taunt: 'いい身のこなしだが、保安官からは逃げられんぞ！',
    defeat: 'ふっ……お前さん、悪い奴じゃなさそうだな。俺の負けだ。',
    bgmTitle: '辺境の星バッジ', bgmGenre: 'ウェスタン・ロック',
    ttsVoice: 'ORUS', ttsStyle: 'firm, righteous frontier sheriff, steady gravelly mid-low male authority',
    actingJa: '正義感と落ち着きのある保安官の声。渋く堂々とした語り口。',
    armorTint: 0x544a3a, accentTint: 0xe6c852, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_heavy_mg', weaponL: 'wpn_autocannon', shoulder: 'shd_gatling_pod', pack: 'pack_ammo_smoke', head: 'head_crest_cmd', torso: 'torso_gladiator', arms: 'arm_autoloader', legs: 'leg_boost_biped' },
  },
  {
    rank: 76, name: 'ハンナ・リンド', callsign: '霧の追跡者', gender: 'female', faction: '沿岸警備隊',
    role: 'recon', mechName: '濃霧偵察機「フォグ・チェイサー」',
    bio: '煙幕と高性能レーダーを駆使し、霧の中から一方的に攻撃を仕掛ける。',
    intro: '霧が濃くなってきたわね。私のレーダーからは逃げられないわよ。',
    taunt: 'ほら、目の前にいるのに気づかないの？',
    defeat: 'うそ、霧の中で捕捉された！？ お見事ね。',
    bgmTitle: '濃霧の港湾', bgmGenre: 'アンビエント・ブレイクビーツ',
    ttsVoice: 'DESPINA', ttsStyle: 'cool, smooth misty coastal scout, calm poised female voice',
    actingJa: 'しっとりと落ち着いた涼やかな女性の声。霧のように捉えどころのない雰囲気。',
    armorTint: 0x5c6b73, accentTint: 0x8cc2cc, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_smg', weaponL: 'wpn_scatter_laser', shoulder: 'shd_missile', pack: 'pack_smoke', head: 'head_radar_crown', torso: 'torso_stealth', arms: 'arm_stabilizer', legs: 'leg_hover' },
  },
  {
    rank: 77, name: 'ロッコ・フェラーリ', callsign: '赤錆の暴走族', gender: 'male', faction: 'ハイウェイ・ランナーズ',
    role: 'recon', mechName: '暴走ホバー機「レッド・ターボ」',
    bio: '改造ホバー脚で高速道路を暴走していたスピード狂。急旋回からの散弾撃ちが得意。',
    intro: 'バリバリ行くぜ！ 俺のターボサウンド、聴きながら吹き飛びな！',
    taunt: 'ハハッ、追い越してやったぜ！ バックミラーが似合うな！',
    defeat: 'うわっ、スピンしちまった！ ……あんた、飛ばすじゃねえか！',
    bgmTitle: 'ハイウェイ・ターボ', bgmGenre: 'スピード・シンセロック',
    ttsVoice: 'PUCK', ttsStyle: 'brash, loud street-racer pilot, upbeat energetic fast male voice',
    actingJa: 'ヤンチャで景気のいい走り屋の青年声。スピードとエンジン音に酔うノリ。',
    armorTint: 0xa63228, accentTint: 0xf2c842, visorColor: 0xffb84d,
    loadout: { weaponR: 'wpn_shotgun', weaponL: 'wpn_dual_smg_heavy', shoulder: 'shd_flare', pack: 'pack_thruster', head: 'head_visor_wide', torso: 'torso_turbine', arms: 'arm_autoloader', legs: 'leg_hover_skimmer' },
  },
  {
    rank: 78, name: 'ベラ・ノヴァ', callsign: '星屑の砲手', gender: 'female', faction: '天文台警備隊',
    role: 'artillery', mechName: '曲射砲戦機「スター・ダスト」',
    bio: '星を眺めるのが趣味の穏やかな砲手。だが空から降らせるミサイルの雨は容赦ない。',
    intro: '流星群のように降り注ぐミサイル……綺麗でしょう？ 避けてみてくださいね。',
    taunt: 'ほら、もう一降りいきますよ。空を見上げてください。',
    defeat: 'あらら、流れ星みたいに落ちちゃいました……お強いですね。',
    bgmTitle: '流星雨のセレナーデ', bgmGenre: 'ドリーミー・エレクトロ',
    ttsVoice: 'ACHERNAR', ttsStyle: 'gentle, dreamy soft-spoken female missile gunner, sweet calm cadence',
    actingJa: 'おっとり優しくロマンチストな高音。穏やかな口調と派手なミサイル弾幕の対比。',
    armorTint: 0x3b3d6b, accentTint: 0xe6d27a, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_rocket', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_swarm_hive', pack: 'pack_missile', head: 'head_radar_crown', torso: 'torso_wedge', arms: 'arm_longbarrel', legs: 'leg_quad' },
  },
  {
    rank: 79, name: 'ゴードン・マック', callsign: '鉄筋の親方', gender: 'male', faction: '建設重機組合',
    role: 'heavy', mechName: '建設重装機「アイアン・ガーダー」',
    bio: '高層ビル建設用の歩行機をそのまま武装化した力自慢。とにかく頑丈。',
    intro: '安全第一、ヘルメットよし！ さあ、現場仕込みのパワーを見せてやる！',
    taunt: 'まだまだビクともしねえぞ！ もっと骨のある一撃をくれ！',
    defeat: 'おっと、今日は定時上がりだな！ 見事な仕事っぷりだぜ！',
    bgmTitle: '建設現場のマーチ', bgmGenre: 'リズミカル・インダストリアル',
    ttsVoice: 'ZUBENELGENUBI', ttsStyle: 'jovial, hearty construction foreman, casual deep friendly male voice',
    actingJa: '陽気で頼もしい現場の親方声。安全第一を口癖にする愛嬌のある男。',
    armorTint: 0xc29228, accentTint: 0x2a2a28, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_power_knuckle', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_ammo_smoke', head: 'head_armored', torso: 'torso_heavy', arms: 'arm_hydraulic', legs: 'leg_heavy' },
  },
  {
    rank: 80, name: 'カレン・アッシュ', callsign: '灰色の狙撃娘', gender: 'female', faction: '辺境猟師組合',
    role: 'sniper', mechName: '狩猟狙撃機「アッシュ・ハンター」',
    bio: '野生の機械獣を狩って鍛えた狙撃技術でアリーナに挑む若手実力派。',
    intro: '獲物発見。……深呼吸して、確実に仕留めるわ。',
    taunt: '動きを読んだわ。次は逃さない！',
    defeat: 'くっ……狩られる側になっちゃった。もっと腕を磨かないと！',
    bgmTitle: '灰原の狩人', bgmGenre: 'シャープ・ロックビート',
    ttsVoice: 'AUTONOE', ttsStyle: 'focused, determined young female hunter, bright crisp earnest voice',
    actingJa: '真剣でまっすぐな若手狩人の声。集中力と向上心に溢れている。',
    armorTint: 0x5c5c58, accentTint: 0x8f9e6b, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_smg', shoulder: 'shd_rail', pack: 'pack_smoke', head: 'head_targeter', torso: 'torso_std', arms: 'arm_precision_rig', legs: 'leg_std' },
  },

  // ======================== RANK 081 - 100 (TIER E: 錆鉄級 / RUST) ========================
  {
    rank: 81, name: 'レオ・パーカー', callsign: '新星の突撃兵', gender: 'male', faction: 'アリーナ新人リーグ',
    role: 'trooper', mechName: '標準改修機「ルーキー・エース」',
    bio: '上位ランクを目指して毎日整備に励む若手パイロット。素直で真っ直ぐな戦い方。',
    intro: '俺だっていつかはトップランカーになるんだ！ 全力でぶつかります！',
    taunt: 'どうだ、今の射撃は悪くなかったはずだ！',
    defeat: 'くそーっ、やっぱり強いな！ でも絶対リベンジしますから！',
    bgmTitle: 'ルーキー・スパーク', bgmGenre: '爽やかギター・ロック',
    ttsVoice: 'ACHIRD', ttsStyle: 'earnest, energetic rookie male pilot, bright youthful hopeful voice',
    actingJa: '爽やかで熱意あふれる新人パイロットの青年声。ひたむきな向上心。',
    armorTint: 0x4b6b4a, accentTint: 0xc29e48, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_smg', shoulder: 'shd_cannon', pack: 'pack_thruster', head: 'head_std', torso: 'torso_std', arms: 'arm_std', legs: 'leg_std' },
  },
  {
    rank: 82, name: 'ミナ・サトウ', callsign: '元気な斥候', gender: 'female', faction: '偵察訓練校・卒業生',
    role: 'recon', mechName: '軽装偵察機「スプリント・ワン」',
    bio: '訓練校を出たばかりの元気印。軽いフットワークで駆け回る。',
    intro: 'はじめまして！ ミナ・サトウ、元気にいきまーす！',
    taunt: 'えいっ、当たれーっ！ なかなかすばしっこいですね！',
    defeat: 'あわわ、負けちゃった！ 先輩、すごい腕前ですね！',
    bgmTitle: 'スプリント・デビュー', bgmGenre: '明るいエレクトロポップ',
    ttsVoice: 'LEDA', ttsStyle: 'bright, bubbly cheerful rookie female scout, youthful upbeat delivery',
    actingJa: '元気いっぱいで愛嬌のある新米女子パイロットの声。',
    armorTint: 0x4b828f, accentTint: 0xf5c852, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_smg', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_recon', torso: 'torso_turbine', arms: 'arm_std', legs: 'leg_boost_biped' },
  },
  {
    rank: 83, name: 'ダグ・ミラー', callsign: '錆鉄の古兵', gender: 'male', faction: '退役兵クラブ',
    role: 'tank', mechName: '旧式戦車脚「オールド・クロウラー」',
    bio: '旧式キャタピラ脚を大切に乗る年配の退役兵。スピードは遅いが堅実。',
    intro: 'よっこらしょっと……若いもんにはまだ負けんぞ。',
    taunt: '慌てなさんな。じっくり狙って撃つのがコツだ。',
    defeat: 'ははは、やっぱり若い奴は速いなあ。見事だったよ。',
    bgmTitle: '古兵の行進', bgmGenre: 'レトロ・マーチ・シンセ',
    ttsVoice: 'CHARON', ttsStyle: 'warm, relaxed older retired soldier, gentle deep unhurried cadence',
    actingJa: '穏やかで味のある退役老兵の低音。気負わずマイペースな語り口。',
    armorTint: 0x5c5c4a, accentTint: 0x8f7a4a, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_shotgun', shoulder: 'shd_cannon', pack: 'pack_smoke', head: 'head_armored', torso: 'torso_std', arms: 'arm_std', legs: 'leg_tank' },
  },
  {
    rank: 84, name: 'リサ・ブラウン', callsign: '火花の見習い', gender: 'female', faction: '溶接工場・見習い',
    role: 'bruiser', mechName: '溶接改装機「トーチ・カスタム」',
    bio: '工場の工業用レーザーと火炎バーナーを積んで参戦した気合の入った見習い。',
    intro: '溶接トーチだって立派な武器なんだから！ いくよっ！',
    taunt: 'アツッ！ 近づいたら焼き切っちゃうからね！',
    defeat: 'うぅ、やっぱり本物の戦闘機には敵わないかあ……でも楽しかった！',
    bgmTitle: 'ファクトリー・スパーク', bgmGenre: 'インダストリアル・ポップ',
    ttsVoice: 'LAOMEDEIA', ttsStyle: 'plucky, spirited young female apprentice, bright determined voice',
    actingJa: '一生懸命で勝ち気な工場見習いの声。素直でエネルギッシュ。',
    armorTint: 0x8c5c32, accentTint: 0x52c8e6, visorColor: 0xff8a3d,
    loadout: { weaponR: 'wpn_flamer', weaponL: 'wpn_laser', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_std', torso: 'torso_cage', arms: 'arm_hydraulic', legs: 'leg_std' },
  },
  {
    rank: 85, name: 'ケビン・ウォーカー', callsign: '散弾の用心棒', gender: 'male', faction: '酒場の用心棒',
    role: 'bruiser', mechName: '用心棒機「バウンサー」',
    bio: '辺境酒場の用心棒。近距離の散弾ぶっ放しが得意技。',
    intro: '酒場で暴れる奴は許さねえ。……ここはアリーナだったか、まあいいや！',
    taunt: 'ほら、もう一歩近づいてみな！ 散弾が火を吹くぜ！',
    defeat: 'いてて……俺の方がつまみ出されちまったな！',
    bgmTitle: '酒場のロックンロール', bgmGenre: 'ラフ・ブルースロック',
    ttsVoice: 'ALGIEBA', ttsStyle: 'casual, easy-going tavern bouncer, relaxed gravelly friendly male voice',
    actingJa: '気さくでちょっと抜けたところのある用心棒の声。リラックスした低音。',
    armorTint: 0x4f443c, accentTint: 0xb85238, visorColor: 0xffa032,
    loadout: { weaponR: 'wpn_shotgun', weaponL: 'wpn_power_knuckle', shoulder: 'shd_cannon', pack: 'pack_ammo_smoke', head: 'head_std', torso: 'torso_heavy', arms: 'arm_hydraulic', legs: 'leg_std' },
  },
  {
    rank: 86, name: 'チヒロ・ナカムラ', callsign: '精密な優等生', gender: 'female', faction: '機甲専門学校・特待生',
    role: 'sniper', mechName: '実習狙撃機「アカデミー・ワン」',
    bio: '教科書通りの綺麗な射撃フォームで挑む真面目な学生パイロット。',
    intro: '実戦実習、開始します！ お手柔らかにお願いします！',
    taunt: 'マニュアル通りに照準補正……よし、いけます！',
    defeat: 'ううっ、実戦は教科書通りにはいきませんね……勉強になりました！',
    bgmTitle: '実戦実習タイム', bgmGenre: 'クリーン・シンセロック',
    ttsVoice: 'ZEPHYR', ttsStyle: 'polite, earnest studious female cadet, clear crisp well-mannered delivery',
    actingJa: '礼儀正しく真面目な優等生の声。ハキハキと一生懸命なトーン。',
    armorTint: 0x3b546b, accentTint: 0xd9d9d9, visorColor: 0x67f0ff,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_smoke', head: 'head_targeter', torso: 'torso_std', arms: 'arm_precision_rig', legs: 'leg_std' },
  },
  {
    rank: 87, name: 'ピート・グリフィン', callsign: '煙幕のいたずら者', gender: 'male', faction: '廃墟スカベンジャー',
    role: 'recon', mechName: '回収機動機「スモーク・ラット」',
    bio: '煙幕を焚いて逃げ回りながらチクチク撃つのが得意な小悪党系パイロット。',
    intro: 'へへっ、俺を捕まえられるかな？ 煙幕サービスしちゃうぜ！',
    taunt: 'あっちだぞーっ、嘘でしたーっ！ へへへ！',
    defeat: 'うわっ、煙の中で殴られた！？ 勘弁してくれよー！',
    bgmTitle: 'スモーク・トリック', bgmGenre: 'コミカル・ブレイクビーツ',
    ttsVoice: 'PUCK', ttsStyle: 'mischievous, cheeky fast-talking scavenger, playful upbeat male mid voice',
    actingJa: 'いたずら好きで調子のいい小悪党風の声。軽妙でコミカル。',
    armorTint: 0x5c5c54, accentTint: 0x9be885, visorColor: 0x6dff8c,
    loadout: { weaponR: 'wpn_smg', weaponL: 'wpn_smg', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_jammer', torso: 'torso_stealth', arms: 'arm_autoloader', legs: 'leg_reverse_joint' },
  },
  {
    rank: 88, name: 'アンジェラ・クルス', callsign: '陽気な砲手', gender: 'female', faction: '港湾荷役組合',
    role: 'artillery', mechName: '荷役改装機「カーゴ・ランチャー」',
    bio: '港の荷役用ロボットにグレネード砲をくくりつけて参加した豪快な姉さん。',
    intro: '荷物の代わりに榴弾を投げてあげるわよ！ キャッチしてね！',
    taunt: 'ほらほら、特大サイズが行くわよー！',
    defeat: 'あはは、見事に打ち返されちゃった！ 楽しかったわ！',
    bgmTitle: 'ハーバー・カーニバル', bgmGenre: 'アップビート・ファンクロック',
    ttsVoice: 'CALLIRRHOE', ttsStyle: 'cheerful, loud upbeat harbor worker, breezy hearty female mid voice',
    actingJa: '底抜けに明るく豪快な港町の姉さん声。笑顔が浮かぶような陽気さ。',
    armorTint: 0x3b6e8c, accentTint: 0xf0a838, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_grenade', weaponL: 'wpn_autocannon', shoulder: 'shd_missile', pack: 'pack_ammo_smoke', head: 'head_std', torso: 'torso_heavy', arms: 'arm_hydraulic', legs: 'leg_heavy' },
  },
  {
    rank: 89, name: 'マックス・ターナー', callsign: '鉄屑の挑戦者', gender: 'male', faction: '無所属フリーランス',
    role: 'trooper', mechName: '寄せ集め機「パッチワーク」',
    bio: '中古パーツを寄せ集めて作った愛機で一攫千金を夢見る若者。',
    intro: '寄せ集めだって馬鹿にするなよ！ 賞金は俺がいただくぜ！',
    taunt: 'おおっ、案外いい勝負になってるじゃないか！',
    defeat: 'ぐはっ、パーツがバラバラに……また拾い集めるかあ！',
    bgmTitle: 'パッチワーク・ブルース', bgmGenre: 'ガレージ・ロック',
    ttsVoice: 'FENRIR', ttsStyle: 'eager, scrappy ambitious young freelancer, lively determined male voice',
    actingJa: 'ハングリー精神旺盛なガレージ系の青年声。勢いと諦めの悪さが魅力。',
    armorTint: 0x6b604e, accentTint: 0x8f5238, visorColor: 0xffb84d,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_crc_carbine', shoulder: 'shd_cannon', pack: 'pack_smoke', head: 'head_std', torso: 'torso_cage', arms: 'arm_std', legs: 'leg_std' },
  },
  {
    rank: 90, name: 'エヴァ・ワグナー', callsign: '静かな整備員', gender: 'female', faction: '夜間整備班',
    role: 'trooper', mechName: '整備試験機「ナイト・シフト」',
    bio: '普段は裏方の整備員だが、試しに実戦データを取りたくて出場したマイペース派。',
    intro: 'あ、もう始まるんですか？ ええと、一応撃ちますね。',
    taunt: 'ふむふむ、この角度だと排熱がいいですね……。',
    defeat: 'あー、壊れちゃいました。まあ、いいデータが取れたからよしとします。',
    bgmTitle: 'ナイトシフト・ローファイ', bgmGenre: 'チル・インダストリアル',
    ttsVoice: 'VINDEMIATRIX', ttsStyle: 'relaxed, sleepy matter-of-fact female night mechanic, gentle unhurried calm voice',
    actingJa: 'マイペースで力の抜けた落ち着いた声。戦場でも淡々と整備目線。',
    armorTint: 0x454e59, accentTint: 0x72b8c4, visorColor: 0x72e0ee,
    loadout: { weaponR: 'wpn_pulse_rifle', weaponL: 'wpn_autocannon', shoulder: 'shd_flare', pack: 'pack_repair_drone', head: 'head_jammer', torso: 'torso_std', arms: 'arm_stabilizer', legs: 'leg_std' },
  },
  {
    rank: 91, name: 'スタン・リーマン', callsign: '慎重派の狙撃兵', gender: 'male', faction: '倉庫警備員',
    role: 'sniper', mechName: '警備狙撃機「ウォッチマン」',
    bio: '倉庫の夜間警備員。無理をせず遠くからチクチク狙うのがモットー。',
    intro: 'えーと、不審者発見。……遠くから撃たせてもらうよ。',
    taunt: 'あまり近づかないでくれよな、怖いからさ。',
    defeat: 'うわっ、やっぱり接近戦は無理だー！ 降参降参！',
    bgmTitle: '夜間警備巡回', bgmGenre: 'ミニマル・シンセ',
    ttsVoice: 'SADALTAGER', ttsStyle: 'cautious, nervous ordinary security guard, polite slightly hesitant male mid voice',
    actingJa: '慎重でちょっと臆病な一般警備員の声。親しみやすい等身大の反応。',
    armorTint: 0x4a5248, accentTint: 0x9e9e7a, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_sniper', weaponL: 'wpn_smg', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_targeter', torso: 'torso_std', arms: 'arm_stabilizer', legs: 'leg_std' },
  },
  {
    rank: 92, name: 'モモ・タカハシ', callsign: '桃色の突撃娘', gender: 'female', faction: 'アイドル志望パイロット',
    role: 'recon', mechName: '派手塗装機「ピーチ・スター」',
    bio: 'アリーナ中継で目立って人気者になるのが夢の派手好き少女。機体カラーも鮮やか。',
    intro: 'カメラ回ってるー？ 桃色の突撃娘モモ、可愛く決めちゃうよーっ！',
    taunt: 'きゃっ、今のシーン絶対に映してね！ もう一発いっくよー！',
    defeat: 'えーん、カメラの前で負けちゃった！ でも応援よろしくねー！',
    bgmTitle: 'ピーチ・スポットライト', bgmGenre: 'キュート・シンセポップ',
    ttsVoice: 'LEDA', ttsStyle: 'bubbly, idol-like energetic young female pilot, bright sparkling cheerful voice',
    actingJa: 'アイドル志望らしい明るくキュートな高音。カメラ目線の元気な口調。',
    armorTint: 0xb85c78, accentTint: 0xf5d664, visorColor: 0xff52d9,
    loadout: { weaponR: 'wpn_smg', weaponL: 'wpn_pulse_rifle', shoulder: 'shd_flare', pack: 'pack_thruster', head: 'head_visor_wide', torso: 'torso_striker_lite', arms: 'arm_autoloader', legs: 'leg_boost_biped' },
  },
  {
    rank: 93, name: 'ウォルター・クック', callsign: '厨房の重装兵', gender: 'male', faction: '野戦炊事班',
    role: 'heavy', mechName: '炊事改装機「アイアン・ポット」',
    bio: '野戦炊事車の運転手。鍋のように頑丈な装甲と火炎放射器で料理のように戦う。',
    intro: '今日のメニューは鉄板焼きだ！ 強火でこんがり焼いてやるぜ！',
    taunt: 'いい焼き色がついてきたな！ 塩コショウも足してやろうか！',
    defeat: 'おっと、焦げちまったか！ 今日の料理は失敗だな、ハハハ！',
    bgmTitle: '野戦キッチンのリズム', bgmGenre: '陽気なインダストリアル・ファンク',
    ttsVoice: 'ZUBENELGENUBI', ttsStyle: 'jolly, warm field-cook male pilot, hearty cheerful friendly low-mid voice',
    actingJa: '気さくで陽気なコック長の中低音。料理に例えた楽しい掛け声。',
    armorTint: 0x7a766e, accentTint: 0xd96832, visorColor: 0xff8a3d,
    loadout: { weaponR: 'wpn_flamer', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_ammo_smoke', head: 'head_siege_dome', torso: 'torso_heavy', arms: 'arm_std', legs: 'leg_heavy' },
  },
  {
    rank: 94, name: 'ゾーイ・アダムス', callsign: '見習いホバー手', gender: 'female', faction: 'ホバー競技会出身',
    role: 'recon', mechName: '競技ホバー機「スキム・ワン」',
    bio: 'ホバーレースの元選手。武器の扱いにはまだ不慣れだが、滑走スピードだけは一級品。',
    intro: 'レースの応用で戦ってみせるわ！ コーナーワークなら負けないから！',
    taunt: 'ふふっ、ドリフトでかわしたわよ！',
    defeat: 'あっ、壁に擦っちゃった！ 戦闘ってレースより難しいわね！',
    bgmTitle: 'ドリフト・サーキット', bgmGenre: 'スピード・エレクトロ',
    ttsVoice: 'AOEDE', ttsStyle: 'breezy, sporty young female hover racer, bright smooth competitive cadence',
    actingJa: 'スポーティで爽やかなレーサー女性の声。軽快なリズム感。',
    armorTint: 0x3b8278, accentTint: 0xe6e6e6, visorColor: 0x52f7ff,
    loadout: { weaponR: 'wpn_smg', weaponL: 'wpn_autocannon', shoulder: 'shd_flare', pack: 'pack_thruster', head: 'head_recon', torso: 'torso_turbine', arms: 'arm_std', legs: 'leg_hover' },
  },
  {
    rank: 95, name: 'フレッド・ボーンズ', callsign: '骨董コレクター', gender: 'male', faction: '骨董兵器愛好会',
    role: 'artillery', mechName: '骨董砲戦機「ヴィンテージ・キャノン」',
    bio: '数十年前の旧式パーツを愛でるコレクター。大事にしすぎて被弾するとすぐ慌てる。',
    intro: 'ああっ、塗装に傷をつけないでくれよ！ ……いくぞ、骨董砲の底力だ！',
    taunt: 'ほら見ろ、古いパーツでもちゃんと当たるんだぞ！',
    defeat: 'ぎゃああっ、限定パーツが割れたあ！ 修理代がーっ！',
    bgmTitle: 'ヴィンテージ・アンティーク', bgmGenre: 'レトロ・シンセロック',
    ttsVoice: 'RASALGETHI', ttsStyle: 'nervous, excitable vintage-collector male pilot, expressive comedic urgency',
    actingJa: 'マニアックで少し慌てん坊なコレクターの声。愛機を傷つけられるのを嫌がる。',
    armorTint: 0x6e5a44, accentTint: 0xc2a25c, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_rocket', weaponL: 'wpn_autocannon', shoulder: 'shd_cannon', pack: 'pack_smoke', head: 'head_std', torso: 'torso_std', arms: 'arm_longbarrel', legs: 'leg_std' },
  },
  {
    rank: 96, name: 'リリー・ホワイト', callsign: '白百合の新米', gender: 'female', faction: '民間防衛ボランティア',
    role: 'trooper', mechName: '民間標準機「ホワイト・リリー」',
    bio: '護身術の延長で歩行機操縦を学んだ穏やかな女性。丁寧な立ち回りが特徴。',
    intro: 'よろしくおねがいします。精一杯、頑張りますね！',
    taunt: 'あ、当たりましたか？ よかった……！',
    defeat: 'ふぅ、やっぱり強いですね……いい経験になりました！',
    bgmTitle: '白百合のステップ', bgmGenre: '優しいライト・エレクトロ',
    ttsVoice: 'ACHERNAR', ttsStyle: 'soft, polite gentle female beginner pilot, warm sweet encouraging voice',
    actingJa: '礼儀正しく優しい柔らかな高音。穏やかながら芯のある新人。',
    armorTint: 0xc4c8c2, accentTint: 0x82b88a, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_smg', shoulder: 'shd_flare', pack: 'pack_repair_drone', head: 'head_std', torso: 'torso_std', arms: 'arm_stabilizer', legs: 'leg_std' },
  },
  {
    rank: 97, name: 'ボブ・スレッジ', callsign: 'ハンマー見習い', gender: 'male', faction: '解体バイト',
    role: 'bruiser', mechName: '作業二脚「バイト・ハンマー」',
    bio: '賞金で学費を稼ぐためにバイト先の作業機で飛び込んだ無謀な若者。',
    intro: 'バイト代より賞金の方がデカいって聞いたんで来ました！ いくっす！',
    taunt: 'おおっ、ハンマー振り回すの気持ちいいっすね！',
    defeat: 'あいたたた……店長に怒られるーっ！',
    bgmTitle: 'バイト戦士の歌', bgmGenre: '軽快ガレージ・パンク',
    ttsVoice: 'PUCK', ttsStyle: 'casual, goofy energetic part-timer youth, upbeat comedic male mid voice',
    actingJa: '気楽で元気なバイト青年の声。勢いだけの可愛げがある。',
    armorTint: 0x7d6b38, accentTint: 0x383838, visorColor: 0xffb84d,
    loadout: { weaponR: 'wpn_impact_hammer', weaponL: 'wpn_smg', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_std', torso: 'torso_std', arms: 'arm_hydraulic', legs: 'leg_std' },
  },
  {
    rank: 98, name: 'ケイ・タナカ', callsign: '無名の新人', gender: 'female', faction: '独立登録ランカー',
    role: 'trooper', mechName: '量産改修機「ケイ・カスタム」',
    bio: '今日アリーナに登録したばかりの駆け出し傭兵。まずは1勝を目指して全力で挑む。',
    intro: '初戦だけど、絶対に負けない！ ここから駆け上がってみせる！',
    taunt: 'まだいける！ 私も戦えるんだから！',
    defeat: 'くやしい……でも、次は絶対に勝つから覚えてて！',
    bgmTitle: 'ファースト・ステップ', bgmGenre: '前向きロック・ビート',
    ttsVoice: 'AUTONOE', ttsStyle: 'determined, fresh rookie female challenger, bright earnest energetic voice',
    actingJa: '真っ直ぐで負けん気の強い新人女性の声。初戦の緊張と気迫。',
    armorTint: 0x526b5c, accentTint: 0xd9a84c, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_smg', shoulder: 'shd_cannon', pack: 'pack_smoke', head: 'head_std', torso: 'torso_std', arms: 'arm_std', legs: 'leg_std' },
  },
  {
    rank: 99, name: 'テリー・ボルト', callsign: 'ネジ巻き男', gender: 'male', faction: 'ジャンク市場の常連',
    role: 'trooper', mechName: '練習用歩行機「ボルト・ナイン」',
    bio: '中古の練習機をコツコツ修理して出場。勝敗よりも動くだけで嬉しい機械好き。',
    intro: 'よし、エンジン止まらずに動いたぞ！ 練習機だけど手加減なしだ！',
    taunt: 'おっ、まだボルトが飛んでないぞ！ 調子いいな！',
    defeat: 'あーっ、左脚のネジが外れた！ ……また締め直してくるぜ！',
    bgmTitle: 'ネジと歯車のマーチ', bgmGenre: 'コミカル・インダストリアル',
    ttsVoice: 'ACHIRD', ttsStyle: 'cheerful, tinkerer hobbyist male pilot, friendly upbeat enthusiastic tone',
    actingJa: '朗らかで機械いじりが大好きなアマチュア愛好家の声。',
    armorTint: 0x615a4c, accentTint: 0xa68a4c, visorColor: 0xffe066,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_smg', shoulder: 'shd_flare', pack: 'pack_smoke', head: 'head_std', torso: 'torso_std', arms: 'arm_std', legs: 'leg_std' },
  },
  {
    rank: 100, name: 'ジミー・スクラップ', callsign: '最下層の門番', gender: 'male', faction: '錆鉄級・最下位常連',
    role: 'trooper', mechName: 'ボロ機体「ラスト・バケット」',
    bio: 'アリーナ100位の定位置を守り続ける名物パイロット。すべての挑戦者が最初に拳を交える男。',
    intro: 'ようこそ100人アリーナへ！ まずはこの100位、ジミー・スクラップが相手してやるぜ！',
    taunt: 'へへっ、最下位だからって舐めてると痛い目見るぜ！',
    defeat: 'お見事だぜ新人！ さあ、この先の99人をぶっ飛ばしてきな！',
    bgmTitle: '錆鉄からの出発', bgmGenre: '軽快インダストリアル・ロック',
    ttsVoice: 'ZUBENELGENUBI', ttsStyle: 'friendly, upbeat welcoming bottom-rank veteran, warm rough encouraging male voice',
    actingJa: '気さくで面倒見の良い最下層の兄貴分。挑戦者の背中を押す明るい低音。',
    armorTint: 0x6b5848, accentTint: 0xc28a3e, visorColor: 0x9be885,
    loadout: { weaponR: 'wpn_autocannon', weaponL: 'wpn_smg', shoulder: 'shd_cannon', pack: 'pack_smoke', head: 'head_std', torso: 'torso_std', arms: 'arm_std', legs: 'leg_std' },
  },
];

function hexToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`;
}

function buildArenaPilotSvg(seed: RawArenaPilotSeed, accentCss: string): string {
  const r = seed.rank;
  const visorCss = hexToCss(seed.visorColor);
  const armorCss = hexToCss(seed.armorTint);
  const styleIdx = r % 5;
  const isFem = seed.gender === 'female';
  const helmetShape =
    styleIdx === 0
      ? `<polygon points="32,24 64,24 68,48 58,60 38,60 28,48" fill="${armorCss}" stroke="${accentCss}" stroke-width="1.5"/>`
      : styleIdx === 1
      ? `<path d="M30 48 C30 22 66 22 66 48 L60 60 H36 Z" fill="${armorCss}" stroke="${accentCss}" stroke-width="1.5"/>`
      : styleIdx === 2
      ? `<polygon points="48,16 66,30 64,54 48,62 32,54 30,30" fill="${armorCss}" stroke="${accentCss}" stroke-width="1.5"/>`
      : styleIdx === 3
      ? `<rect x="31" y="22" width="34" height="36" rx="8" fill="${armorCss}" stroke="${accentCss}" stroke-width="1.5"/>`
      : `<polygon points="34,20 62,20 68,36 62,58 34,58 28,36" fill="${armorCss}" stroke="${accentCss}" stroke-width="1.5"/>`;

  const visorShape =
    styleIdx % 2 === 0
      ? `<rect x="35" y="34" width="26" height="7" rx="2" fill="${visorCss}" opacity="0.92"/>`
      : `<polygon points="34,35 48,40 62,35 58,43 48,45 38,43" fill="${visorCss}" opacity="0.92"/>`;

  const crest =
    r <= 20
      ? `<polygon points="48,10 53,22 43,22" fill="${accentCss}"/>`
      : isFem
      ? `<path d="M26 30 L32 22 M70 30 L64 22" stroke="${accentCss}" stroke-width="2"/>`
      : `<line x1="63" y1="14" x2="63" y2="26" stroke="${accentCss}" stroke-width="2"/>`;

  return `
    <path d="M12 90 L22 64 L36 58 H60 L74 64 L84 90 Z" fill="${armorCss}" stroke="${accentCss}" stroke-width="1.3"/>
    <path d="M36 58 L48 72 L60 58" fill="rgba(0,0,0,0.45)" stroke="${accentCss}" stroke-width="1"/>
    ${helmetShape}
    ${visorShape}
    ${crest}
    <text x="10" y="16" font-family="monospace" font-size="9" font-weight="700" fill="${accentCss}">#${String(r).padStart(3, '0')}</text>
  `;
}

const PRESET_RUNTIME_VOICE_BASE: Record<
  GeminiTtsVoicePreset,
  { pitch: number; rate: number; blipFreq: number }
> = {
  ALGENIB: { pitch: 0.78, rate: 0.94, blipFreq: 540 },
  ALNILAM: { pitch: 0.84, rate: 0.94, blipFreq: 590 },
  CHARON: { pitch: 0.86, rate: 0.93, blipFreq: 610 },
  SADACHBIA: { pitch: 0.84, rate: 1.0, blipFreq: 580 },
  ENCELADUS: { pitch: 0.88, rate: 0.94, blipFreq: 630 },
  ORUS: { pitch: 0.9, rate: 0.96, blipFreq: 660 },
  UMBRIEL: { pitch: 0.91, rate: 0.96, blipFreq: 650 },
  ZUBENELGENUBI: { pitch: 0.91, rate: 0.99, blipFreq: 670 },
  SCHEDAR: { pitch: 0.92, rate: 0.98, blipFreq: 690 },
  IAPETUS: { pitch: 0.93, rate: 0.98, blipFreq: 680 },
  ALGIEBA: { pitch: 0.94, rate: 0.99, blipFreq: 700 },
  SADALTAGER: { pitch: 0.95, rate: 0.97, blipFreq: 710 },
  RASALGETHI: { pitch: 0.96, rate: 1.0, blipFreq: 720 },
  ACHIRD: { pitch: 0.99, rate: 1.02, blipFreq: 750 },
  PUCK: { pitch: 1.02, rate: 1.05, blipFreq: 780 },
  FENRIR: { pitch: 1.03, rate: 1.08, blipFreq: 800 },
  PULCHERRIMA: { pitch: 1.05, rate: 1.08, blipFreq: 820 },
  GACRUX: { pitch: 1.0, rate: 0.97, blipFreq: 960 },
  SULAFAT: { pitch: 1.03, rate: 0.96, blipFreq: 1000 },
  KORE: { pitch: 1.04, rate: 1.01, blipFreq: 1020 },
  ERINOME: { pitch: 1.05, rate: 1.0, blipFreq: 1040 },
  DESPINA: { pitch: 1.06, rate: 0.97, blipFreq: 1050 },
  CALLIRRHOE: { pitch: 1.07, rate: 1.0, blipFreq: 1060 },
  VINDEMIATRIX: { pitch: 1.08, rate: 0.96, blipFreq: 1070 },
  AOEDE: { pitch: 1.09, rate: 1.02, blipFreq: 1090 },
  AUTONOE: { pitch: 1.11, rate: 1.04, blipFreq: 1110 },
  ZEPHYR: { pitch: 1.13, rate: 1.05, blipFreq: 1140 },
  LAOMEDEIA: { pitch: 1.15, rate: 1.07, blipFreq: 1160 },
  LEDA: { pitch: 1.18, rate: 1.06, blipFreq: 1190 },
  ACHERNAR: { pitch: 1.22, rate: 0.98, blipFreq: 1210 },
};

function deriveArenaRuntimeVoiceParams(seed: RawArenaPilotSeed): {
  pitch: number;
  rate: number;
  blipFreq: number;
} {
  const base = PRESET_RUNTIME_VOICE_BASE[seed.ttsVoice] ?? {
    pitch: seed.gender === 'female' ? 1.06 : 0.94,
    rate: 1.0,
    blipFreq: seed.gender === 'female' ? 1040 : 720,
  };
  const style = seed.ttsStyle.toLowerCase();
  let pitch = base.pitch;
  let rate = base.rate;

  if (/(deep|elderly|booming|heavy|gravelly|thunderous|stern|regal)/.test(style)) {
    pitch -= 0.03;
  }
  if (/(youthful|bright|high|playful|energetic|cheerful)/.test(style)) {
    pitch += 0.03;
  }
  if (/(slow|deliberate|calm|stoic|unhurried|serene|quiet|composed)/.test(style)) {
    rate -= 0.04;
  }
  if (/(fast|brisk|energetic|excitable|hyper|wild|manic|fierce|punchy)/.test(style)) {
    rate += 0.05;
  }

  // Subtle deterministic per-rank micro-variation so pilots sharing a preset remain distinct
  pitch += (((seed.rank * 7) % 5) - 2) * 0.015;
  rate += (((seed.rank * 11) % 5) - 2) * 0.012;

  const clampedPitch = Number(Math.max(0.74, Math.min(1.32, pitch)).toFixed(2));
  const clampedRate = Number(Math.max(0.88, Math.min(1.18, rate)).toFixed(2));
  const blipFreq = Math.round(
    Math.max(480, Math.min(1260, base.blipFreq + (clampedPitch - base.pitch) * 320))
  );
  return { pitch: clampedPitch, rate: clampedRate, blipFreq };
}

function buildArenaPilotSpec(seed: RawArenaPilotSeed): ArenaPilotSpec {
  const pad = String(seed.rank).padStart(3, '0');
  const id = `arena_${pad}`;
  const tier = getTierForRank(seed.rank);
  const tierInfo = getTierInfo(tier);
  const accentColor = tierInfo.accentColor;

  // Player-parity progression: NO unfair HP/damage stat inflation.
  // Difficulty scales through loadout quality, pilot level (same skill system as player),
  // tactical persona assignment, and rank-scaled AI skill (reaction, lead-aim, heat/cover, shot-dash).
  const prog = (100 - seed.rank) / 99; // 0.0 at Rank 100 -> 1.0 at Rank 1
  const pilotLevel = Math.max(3, Math.min(20, Math.round(3 + prog * 17)));
  const personaId = assignArenaPersona(seed);
  const rankSkill = computeArenaRankSkill(seed.rank);
  const hpMult = 1.0;
  const damageMult = 1.0;
  const fireRateMult = 1.0;
  const dashCdMult = Number((1.12 - prog * 0.34).toFixed(2));
  const flightCdMult = Number((1.14 - prog * 0.36).toFixed(2));
  const leadFactor = rankSkill.leadAccuracy;
  const spreadMult = rankSkill.aimErrorMult;
  const reactionDelay = rankSkill.reactionDelay;
  const aggression = Number((0.92 + prog * 0.32).toFixed(2));
  const speedMult = 1.0;
  const comboStyle: ArenaPilotSpec['comboStyle'] =
    seed.role === 'tank'
      ? 'none'
      : personaId === 'infighter'
      ? seed.rank <= 20
        ? 'kurogane_blade'
        : 'blade_rush'
      : personaId === 'outrange_sniper'
      ? 'aerial_snipe'
      : personaId === 'heavy_suppressor'
      ? 'barrage_salvo'
      : 'strafe_burst';
  const basePrize =
    seed.rank === 1
      ? 6000
      : seed.rank <= 5
      ? 3800 + (5 - seed.rank) * 400
      : seed.rank <= 20
      ? 2100 + (20 - seed.rank) * 100
      : seed.rank <= 40
      ? 1400 + (40 - seed.rank) * 35
      : seed.rank <= 60
      ? 950 + (60 - seed.rank) * 22
      : seed.rank <= 80
      ? 650 + (80 - seed.rank) * 15
      : 450 + (100 - seed.rank) * 10;
  const prizeCredits = Math.round(basePrize / 10) * 10;

  const introVoiceId = `${id}_intro`;
  const tauntVoiceId = `${id}_taunt`;
  const defeatVoiceId = `${id}_defeat`;
  const portraitId: PortraitId = id;
  const preferredMap = MAPS_CYCLE[(seed.rank - 1) % MAPS_CYCLE.length];

  const runtimeParams = deriveArenaRuntimeVoiceParams(seed);

  const voiceProfile: CharacterVoiceGenerationProfile = {
    id,
    portraitId,
    displayName: seed.name,
    callsign: seed.callsign,
    group: 'arena_named',
    gender: seed.gender,
    role: `アリーナ Rank #${pad} (${tierInfo.label}) / ${ROLE_LABELS_JA[seed.role]}`,
    faction: seed.faction,
    tts: {
      engine: 'gemini-tts',
      voice: seed.ttsVoice,
      languageCode: 'ja-JP',
      style: seed.ttsStyle,
      actingDirectionJa: seed.actingJa,
      situationStyles: {
        intro: `${seed.ttsStyle}, confident duel entrance challenge`,
        taunt: `${seed.ttsStyle}, heated mid-battle combat taunt under fire`,
        defeat: `${seed.ttsStyle}, strained breathless defeat reaction acknowledging opponent`,
      },
      outputFormat: 'mp3',
      sampleRateHz: 24000,
      channels: 1,
      outputDir: 'assets/audio/vo',
    },
    runtime: {
      pitch: runtimeParams.pitch,
      rate: runtimeParams.rate,
      volume: 0.98,
      gender: seed.gender,
      blipFreq: runtimeParams.blipFreq,
      radioFilterPreset: 'radio_clarity',
      cutsceneFilterPreset: 'cutscene_clean',
    },
    manifestRefs: {
      sourceFiles: ['src/arena_pilots.ts'],
      voiceIds: [introVoiceId, tauntVoiceId, defeatVoiceId],
    },
  };

  return {
    id,
    rank: seed.rank,
    tier,
    personaId,
    name: seed.name,
    callsign: seed.callsign,
    gender: seed.gender,
    faction: seed.faction,
    role: seed.role,
    mechName: seed.mechName,
    mechClass: ROLE_LABELS_JA[seed.role],
    bio: seed.bio,
    loadout: seed.loadout,
    armorTint: seed.armorTint,
    accentTint: seed.accentTint,
    visorColor: seed.visorColor,
    accentColor,
    pilotLevel,
    hpMult,
    damageMult,
    fireRateMult,
    dashCdMult,
    flightCdMult,
    leadFactor,
    spreadMult,
    reactionDelay,
    aggression,
    speedMult,
    comboStyle,
    prizeCredits,
    preferredMap,
    portraitId,
    introLine: `「${seed.intro}」`,
    tauntLine: `「${seed.taunt}」`,
    defeatLine: `「${seed.defeat}」`,
    introVoiceId,
    tauntVoiceId,
    defeatVoiceId,
    bgmId: `arena_tier_${tier.toLowerCase()}`,
    bgmTitle: seed.bgmTitle,
    bgmGenre: seed.bgmGenre,
    bgmUrl: `assets/audio/bgm_arena_tier_${tier.toLowerCase()}.mp3`,
    voiceProfile,
  };
}

registerArenaParts();

export const ARENA_PILOT_ROSTER: ArenaPilotSpec[] = RAW_ARENA_PILOTS.map(buildArenaPilotSpec);

const ARENA_PILOT_BY_ID = new Map<string, ArenaPilotSpec>(ARENA_PILOT_ROSTER.map((p) => [p.id, p]));
const ARENA_PILOT_BY_RANK = new Map<number, ArenaPilotSpec>(ARENA_PILOT_ROSTER.map((p) => [p.rank, p]));

export function getArenaPilotById(id: string): ArenaPilotSpec | undefined {
  return ARENA_PILOT_BY_ID.get(id);
}

export function getArenaPilotByRank(rank: number): ArenaPilotSpec | undefined {
  return ARENA_PILOT_BY_RANK.get(rank);
}

function sanitizeArenaSpeechText(raw: string): string {
  return raw
    .replace(/(?:――|……)+([。！？!?])/g, '$1')
    .replace(/([。！？!?])(?:――|……)+/g, '$1')
    .replace(/――/g, '、')
    .replace(/……/g, '、')
    .replace(/^、+/, '')
    .replace(/、+([。！？!?])/g, '$1')
    .replace(/([。！？!?])、+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildArenaIntroSpeechManifest(): VoiceClipManifestEntry[] {
  return ARENA_PILOT_ROSTER.map((p, idx) => {
    const spokenText = sanitizeArenaSpeechText(RAW_ARENA_PILOTS[idx].intro);
    const outputPath = `assets/audio/vo/${p.introVoiceId}.mp3`;
    return {
      voiceId: p.introVoiceId,
      characterId: p.id,
      situationKey: 'intro',
      text: spokenText,
      outputPath,
      filterPreset: p.voiceProfile.runtime.cutsceneFilterPreset ?? 'cutscene_clean',
      actingDirectionJa: p.voiceProfile.tts.actingDirectionJa,
      generateSpeechPayload: buildGenerateSpeechParams(p.id, spokenText, outputPath, {
        situationKey: 'intro',
      }),
      status: isArenaVoiceClipAvailable(p.introVoiceId) ? 'generated' : 'pending_quota',
    };
  });
}

export function buildArenaAllSpeechManifest(): VoiceClipManifestEntry[] {
  const entries: VoiceClipManifestEntry[] = [];
  for (let idx = 0; idx < ARENA_PILOT_ROSTER.length; idx++) {
    const p = ARENA_PILOT_ROSTER[idx];
    const seed = RAW_ARENA_PILOTS[idx];
    const items: Array<{ voiceId: string; situationKey: 'intro' | 'taunt' | 'defeat'; raw: string; isCutscene: boolean }> = [
      { voiceId: p.introVoiceId, situationKey: 'intro', raw: seed.intro, isCutscene: true },
      { voiceId: p.tauntVoiceId, situationKey: 'taunt', raw: seed.taunt, isCutscene: false },
      { voiceId: p.defeatVoiceId, situationKey: 'defeat', raw: seed.defeat, isCutscene: false },
    ];
    for (const item of items) {
      const spokenText = sanitizeArenaSpeechText(item.raw);
      const outputPath = `assets/audio/vo/${item.voiceId}.mp3`;
      entries.push({
        voiceId: item.voiceId,
        characterId: p.id,
        situationKey: item.situationKey,
        text: spokenText,
        outputPath,
        filterPreset: item.isCutscene
          ? p.voiceProfile.runtime.cutsceneFilterPreset ?? 'cutscene_clean'
          : p.voiceProfile.runtime.radioFilterPreset,
        actingDirectionJa: p.voiceProfile.tts.actingDirectionJa,
        generateSpeechPayload: buildGenerateSpeechParams(p.id, spokenText, outputPath, {
          situationKey: item.situationKey,
        }),
        status: isArenaVoiceClipAvailable(item.voiceId) ? 'generated' : 'pending_quota',
      });
    }
  }
  return entries;
}

let arenaPilotsRegistered = false;

export function ensureArenaPilotsRegistered(): void {
  if (arenaPilotsRegistered) return;
  arenaPilotsRegistered = true;
  registerArenaParts();
  registerVoiceProfiles(ARENA_PILOT_ROSTER.map((p) => p.voiceProfile));
  registerVoiceClipManifest(buildArenaAllSpeechManifest());

  for (let i = 0; i < ARENA_PILOT_ROSTER.length; i++) {
    const p = ARENA_PILOT_ROSTER[i];
    const seed = RAW_ARENA_PILOTS[i];
    const frameClass =
      p.tier === 'S'
        ? 'portrait-amber'
        : p.tier === 'A'
        ? 'portrait-red'
        : p.tier === 'B'
        ? 'portrait-red'
        : p.tier === 'C'
        ? 'portrait-cyan'
        : 'portrait-green';
    registerPortrait({
      id: p.portraitId,
      name: p.name,
      callsign: `#${String(p.rank).padStart(3, '0')} ${p.callsign}`,
      accentColor: p.accentColor,
      frameClass,
      bgTop: '#181e1a',
      bgBot: '#090d0a',
      badgeText: `RANK-${String(p.rank).padStart(3, '0')}`,
      svgInner: buildArenaPilotSvg(seed, p.accentColor),
    });
  }
}

// Auto-register on import
ensureArenaPilotsRegistered();

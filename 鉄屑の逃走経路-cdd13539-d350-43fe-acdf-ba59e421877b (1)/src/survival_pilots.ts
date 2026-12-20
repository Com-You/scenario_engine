import { EnemyArchetypeRole } from './types.js';
import { EnemyVariantId } from './story.js';
import { PortraitId, registerPortrait } from './portraits.js';

export type AllyPilotArchetypeId =
  | 'veteran'
  | 'hotblood'
  | 'cool_sniper'
  | 'tactician'
  | 'mechanic'
  | 'berserker'
  | 'rookie'
  | 'mercenary';

export interface VoicedLine {
  text: string;
  voiceId: string;
}

export interface AllyPilotProfile {
  id: string;
  name: string;
  title: string;
  archetype: AllyPilotArchetypeId;
  portraitId: PortraitId;
  accentColor: string;
  gender: 'male' | 'female';
  sortieLines: VoicedLine[];
  killLines: VoicedLine[];
  bossWarnLines: VoicedLine[];
  victoryLines: VoicedLine[];
}

export interface SurvivalBossSpec {
  id: string;
  code: string;
  title: string;
  callsign: string;
  affiliation: string;
  mechName: string;
  mechClass: string;
  mechSpecs: string;
  favoriteTactic: string;
  bio: string;
  role: EnemyArchetypeRole;
  variantId: EnemyVariantId;
  accentColor: string;
  gender: 'male' | 'female';
  portraitId: PortraitId;
  entryLine: string;
  entryVoiceId: string;
  midBattleLines: VoicedLine[];
  defeatLine: string;
  defeatVoiceId: string;
}

export const ALLY_PILOT_ROSTER: AllyPilotProfile[] = [
  {
    id: 'ally_kazuma',
    name: 'カズマ・ドイル',
    title: '老練の重装兵',
    archetype: 'veteran',
    portraitId: 'surv_ally_kazuma',
    accentColor: '#d9963b',
    gender: 'male',
    sortieLines: [
      { text: '「焦るな、俺が正面で弾を受ける。背後を頼むぜ。」', voiceId: 'surv_ally_kazuma_sortie_0' },
      { text: '「古い傷が疼く戦場だな……だが、生き残る術は熟知している。」', voiceId: 'surv_ally_kazuma_sortie_1' },
    ],
    killLines: [
      { text: '「一機沈黙。無駄弾を撃つな、次へ照準を移せ。」', voiceId: 'surv_ally_kazuma_kill_0' },
      { text: '「よし、見事な連携だ。その調子で押し込むぞ。」', voiceId: 'surv_ally_kazuma_kill_1' },
    ],
    bossWarnLines: [
      { text: '「ちっ、大物のお出ましか……全員、散開して十字砲火を浴びせろ！」', voiceId: 'surv_ally_kazuma_bosswarn_0' },
      { text: '「この威圧感……只の雑兵じゃねえな。気を引き締めろ！」', voiceId: 'surv_ally_kazuma_bosswarn_1' },
    ],
    victoryLines: [
      { text: '「ふう……なんとか切り抜けたな。整備班に感謝せねば。」', voiceId: 'surv_ally_kazuma_victory_0' },
    ],
  },
  {
    id: 'ally_hayato',
    name: 'ハヤト・ジン',
    title: '熱血突撃手',
    archetype: 'hotblood',
    portraitId: 'surv_ally_hayato',
    accentColor: '#ff6b57',
    gender: 'male',
    sortieLines: [
      { text: '「よっしゃあ！ 先陣は俺が切る！ まとめて吹き飛ばしてやるぜ！」', voiceId: 'surv_ally_hayato_sortie_0' },
      { text: '「スラスター全開！ 敵の防衛線なんて正面からぶち抜いてやる！」', voiceId: 'surv_ally_hayato_sortie_1' },
    ],
    killLines: [
      { text: '「どうだ見たか！ まだまだいけるぜ、次の獲物はどこだ！」', voiceId: 'surv_ally_hayato_kill_0' },
      { text: '「最高に燃えてきた！ この勢いで戦区ごと突破しようぜ！」', voiceId: 'surv_ally_hayato_kill_1' },
    ],
    bossWarnLines: [
      { text: '「おおっ、エース機が飛び出してきたぞ！ 望むところだ、正面から叩き潰す！」', voiceId: 'surv_ally_hayato_bosswarn_0' },
      { text: '「ヤバいのが来たな……へっ、逆に燃える展開じゃねえか！」', voiceId: 'surv_ally_hayato_bosswarn_1' },
    ],
    victoryLines: [
      { text: '「やったぜ完全制圧！ 次も俺に任せとけって！」', voiceId: 'surv_ally_hayato_victory_0' },
    ],
  },
  {
    id: 'ally_mirei',
    name: 'ミレイ・シラサギ',
    title: '氷結の狙撃手',
    archetype: 'cool_sniper',
    portraitId: 'surv_ally_mirei',
    accentColor: '#67e8f9',
    gender: 'female',
    sortieLines: [
      { text: '「射線確保。風速・距離補正完了――外しません。」', voiceId: 'surv_ally_mirei_sortie_0' },
      { text: '「静かに片付けましょう。私のスコープから逃げられる機体はありません。」', voiceId: 'surv_ally_mirei_sortie_1' },
    ],
    killLines: [
      { text: '「目標撃破。……予想通り、装甲の継ぎ目が甘いですね。」', voiceId: 'surv_ally_mirei_kill_0' },
      { text: '「一撃必中。次の座標をロックしました。」', voiceId: 'surv_ally_mirei_kill_1' },
    ],
    bossWarnLines: [
      { text: '「高出力反応を捕捉……エース級です。私が牽制しますので、隙を突いてください。」', voiceId: 'surv_ally_mirei_bosswarn_0' },
      { text: '「厄介な敵が割り込んできましたね。冷静に対処しましょう。」', voiceId: 'surv_ally_mirei_bosswarn_1' },
    ],
    victoryLines: [
      { text: '「作戦完了を確認。残弾と冷却状態は良好です。」', voiceId: 'surv_ally_mirei_victory_0' },
    ],
  },
  {
    id: 'ally_yukino',
    name: 'ユキノ・サクラギ',
    title: '戦術指揮官',
    archetype: 'tactician',
    portraitId: 'surv_ally_yukino',
    accentColor: '#a78bfa',
    gender: 'female',
    sortieLines: [
      { text: '「敵の陣形を解析完了。各機、側面から連携攻撃を仕掛けます。」', voiceId: 'surv_ally_yukino_sortie_0' },
      { text: '「無駄な損耗は避けましょう。私の誘導に合わせて動いてください。」', voiceId: 'surv_ally_yukino_sortie_1' },
    ],
    killLines: [
      { text: '「敵前衛が崩れました。今が好機、一気に押し切ります！」', voiceId: 'surv_ally_yukino_kill_0' },
      { text: '「計算通りの戦果です。包囲網を維持してください。」', voiceId: 'surv_ally_yukino_kill_1' },
    ],
    bossWarnLines: [
      { text: '「警告！ 予測外の指揮官機が突入！ 陣形を再構築してください！」', voiceId: 'surv_ally_yukino_bosswarn_0' },
      { text: '「敵の切り札が出てきましたね……集中砲火で装甲を削り切りましょう！」', voiceId: 'surv_ally_yukino_bosswarn_1' },
    ],
    victoryLines: [
      { text: '「素晴らしい戦術遂行でした。次の戦区へ前進しましょう。」', voiceId: 'surv_ally_yukino_victory_0' },
    ],
  },
  {
    id: 'ally_tetsuo',
    name: 'テツオ・ガレージ',
    title: '整備狂の砲手',
    archetype: 'mechanic',
    portraitId: 'surv_ally_tetsuo',
    accentColor: '#facc15',
    gender: 'male',
    sortieLines: [
      { text: '「へへっ、俺のチューンした主砲の威力、とくと味わいな！」', voiceId: 'surv_ally_tetsuo_sortie_0' },
      { text: '「駆動系の調子はバッチリだ！ 鉄屑パーツをたっぷり回収しようぜ！」', voiceId: 'surv_ally_tetsuo_sortie_1' },
    ],
    killLines: [
      { text: '「おっ、いい音で吹っ飛んだな！ あの装甲、後で拾えねえかな！」', voiceId: 'surv_ally_tetsuo_kill_0' },
      { text: '「出力安定、命中精度も上々！ 改造した甲斐があったぜ！」', voiceId: 'surv_ally_tetsuo_kill_1' },
    ],
    bossWarnLines: [
      { text: '「うわっ、とんでもねえ特注機が飛び出してきたぞ！ 装甲が厚そうだ！」', voiceId: 'surv_ally_tetsuo_bosswarn_0' },
      { text: '「あいつ、規格外のジェネレーター積んでやがる！ 気をつけろ！」', voiceId: 'surv_ally_tetsuo_bosswarn_1' },
    ],
    victoryLines: [
      { text: '「よしっ、俺の愛機は傷ひとつなし！ 整備は完璧だな！」', voiceId: 'surv_ally_tetsuo_victory_0' },
    ],
  },
  {
    id: 'ally_balk',
    name: 'バルク・クロサワ',
    title: '豪腕の破砕屋',
    archetype: 'berserker',
    portraitId: 'surv_ally_balk',
    accentColor: '#fb923c',
    gender: 'male',
    sortieLines: [
      { text: '「ハハハ！ 鉄屑どもが何機来ようが、正面から叩き潰すまでよ！」', voiceId: 'surv_ally_balk_sortie_0' },
      { text: '「重い弾をぶち込む準備はできたぜ！ まとめて吹き飛べ！」', voiceId: 'surv_ally_balk_sortie_1' },
    ],
    killLines: [
      { text: '「ガハハ！ 脆い脆い、紙細工みてえな装甲だな！」', voiceId: 'surv_ally_balk_kill_0' },
      { text: '「一丁上がり！ 次のも派手に粉砕してやるぜ！」', voiceId: 'surv_ally_balk_kill_1' },
    ],
    bossWarnLines: [
      { text: '「おおっ、デカブツのお出ましか！ 殴り甲斐がありそうじゃねえか！」', voiceId: 'surv_ally_balk_bosswarn_0' },
      { text: '「ようやく骨のある奴が出てきたな！ 俺が真っ先にぶつかってやる！」', voiceId: 'surv_ally_balk_bosswarn_1' },
    ],
    victoryLines: [
      { text: '「ハハハ！ 実に爽快な一戦だったぜ！」', voiceId: 'surv_ally_balk_victory_0' },
    ],
  },
  {
    id: 'ally_aoi',
    name: 'アオイ・カゼノ',
    title: '新米偵察手',
    archetype: 'rookie',
    portraitId: 'surv_ally_aoi',
    accentColor: '#5eead4',
    gender: 'female',
    sortieLines: [
      { text: '「了解しました！ 先輩の背中、絶対に撃たせませんから！」', voiceId: 'surv_ally_aoi_sortie_0' },
      { text: '「レーダー監視はお任せください！ 敵の動き、全部報告します！」', voiceId: 'surv_ally_aoi_sortie_1' },
    ],
    killLines: [
      { text: '「やりました！ 敵機、撃破確認です！ すごい連携ですね！」', voiceId: 'surv_ally_aoi_kill_0' },
      { text: '「私も負けてられません！ 引き続き援護します！」', voiceId: 'surv_ally_aoi_kill_1' },
    ],
    bossWarnLines: [
      { text: '「きゃっ、センサーに超高出力の敵機！？ 先輩、ボス機が突っ込んできます！」', voiceId: 'surv_ally_aoi_bosswarn_0' },
      { text: '「まずいです、桁違いの敵が割り込んできました！ どうか無事でいてください！」', voiceId: 'surv_ally_aoi_bosswarn_1' },
    ],
    victoryLines: [
      { text: '「ふぅ……勝ちましたね！ みんな無事で本当に良かったです！」', voiceId: 'surv_ally_aoi_victory_0' },
    ],
  },
  {
    id: 'ally_shion',
    name: 'シオン・カラス',
    title: '孤高の渡り鳥',
    archetype: 'mercenary',
    portraitId: 'surv_ally_shion',
    accentColor: '#94a3b8',
    gender: 'male',
    sortieLines: [
      { text: '「報酬に見合う仕事はする。……せいぜい足を引っ張るなよ。」', voiceId: 'surv_ally_shion_sortie_0' },
      { text: '「また荒れた戦区だな。さっさと片付けて次に移るとするか。」', voiceId: 'surv_ally_shion_sortie_1' },
    ],
    killLines: [
      { text: '「……一機排除。悪くない動きだな、あんた。」', voiceId: 'surv_ally_shion_kill_0' },
    ],
    bossWarnLines: [],
    victoryLines: [],
  },
];

export const SURVIVAL_BOSS_ROSTER: SurvivalBossSpec[] = [
  {
    id: 'boss_ignis',
    code: 'INTERCEPT // CRIMSON-01',
    title: '紅蓮の砲手',
    callsign: 'イグニス・ヴァル',
    affiliation: '辺境独立砲撃旅団・元第1中隊長',
    mechName: '重装砲戦型「フレイム・バスティオン」',
    mechClass: '重装火砲歩行機',
    mechSpecs: '複合耐熱重装甲 ／ 連装焼夷キャノン ／ 背面大型排熱ラジエータ',
    favoriteTactic: '高火力砲撃による広域制圧と正面装甲での押し潰し',
    bio: 'かつて廃墟工業帯の防衛戦を一機で支え抜いた伝説の重砲手。組織崩壊後は強者との砲火戦だけを求めて戦区を放浪している。重厚な外見に反して礼節を重んじ、全力で挑む傭兵には敬意を示す。',
    role: 'heavy',
    variantId: 'ace_warden',
    accentColor: '#ff4d3d',
    gender: 'male',
    portraitId: 'surv_boss_ignis',
    entryLine: '「紅蓮の砲手イグニス・ヴァル、推参！ 雑兵を片付けた程度で勝利を謳うな――灰すら残さず焼き払ってやろう！」',
    entryVoiceId: 'surv_boss_ignis_entry',
    midBattleLines: [
      { text: '「その程度の装甲で、俺の業火を凌げると思ったか！」', voiceId: 'surv_boss_ignis_mid_0' },
      { text: '「逃げ場はないぞ、傭兵！ 砲火の嵐に沈め！」', voiceId: 'surv_boss_ignis_mid_1' },
    ],
    defeatLine: '「見事だ……この紅蓮の焔を消し止めるとはな……！」',
    defeatVoiceId: 'surv_boss_ignis_defeat',
  },
  {
    id: 'boss_nox',
    code: 'INTERCEPT // LUNAR-02',
    title: '蒼月の狙撃姫',
    callsign: 'ヴァイオレット・ノクス',
    affiliation: '旧軌道監視局・特務狙撃班',
    mechName: '精密狙撃型「ルナ・ファントム」',
    mechClass: '長距離精密狙撃機',
    mechSpecs: '光学迷彩被膜 ／ 長砲身電磁レールライフル ／ 予測弾道演算ユニット',
    favoriteTactic: '長距離からの精密弱点射撃と高機動離脱の反復',
    bio: '霧と廃煙の向こうから一撃で敵指揮官機のセンサーを撃ち抜く冷徹な狙撃手。戦場をチェス盤に見立て、相手の回避癖まで数秒で読み切る。感情を表に出さないが、計算外の動きを見せる強敵には静かな興味を抱く。',
    role: 'sniper',
    variantId: 'ace_phantom',
    accentColor: '#a78bfa',
    gender: 'female',
    portraitId: 'surv_boss_nox',
    entryLine: '「蒼月の狙撃姫ヴァイオレット・ノクスよ。チェックメイトね――あなたの鼓動は、もう私の照準の中。」',
    entryVoiceId: 'surv_boss_nox_entry',
    midBattleLines: [
      { text: '「逃げても無駄。弾道はすべて計算済みよ。」', voiceId: 'surv_boss_nox_mid_0' },
      { text: '「美しい軌跡でしょう？ ――次で心臓を射抜いてあげる。」', voiceId: 'surv_boss_nox_mid_1' },
    ],
    defeatLine: '「計算外ね……こんな規格外のパイロットがいるなんて……！」',
    defeatVoiceId: 'surv_boss_nox_defeat',
  },
  {
    id: 'boss_garou',
    code: 'INTERCEPT // FANG-03',
    title: '銀狼の斬鉄鬼',
    callsign: 'ガロウ・テツジン',
    affiliation: '無所属・闘技場出身ハンター',
    mechName: '近接強襲型「フェンリル・ファング」',
    mechClass: '高機動近接強襲機',
    mechSpecs: '高出力脚部アクチュエータ ／ 超振動プラズマブレード ／ 軽量強化フレーム',
    favoriteTactic: 'スラスター急接近からの連続近接斬撃と懐への飛び込み',
    bio: '地下歩行機闘技場で無敗のまま表の戦場へ飛び出した戦闘狂。銃撃戦よりも鉄と鉄がぶつかり合う近接戦を愛し、強い機体の匂いを嗅ぎつけては戦区終盤に乱入してくる。勝敗に関わらず名勝負を何より喜ぶ。',
    role: 'bruiser',
    variantId: 'ace_wolf',
    accentColor: '#38bdf8',
    gender: 'male',
    portraitId: 'surv_boss_garou',
    entryLine: '「銀狼のガロウ・テツジンだ！ 退屈な前座は終わりだ――俺の刃と火花を散らせ、鋼の獣よ！」',
    entryVoiceId: 'surv_boss_garou_entry',
    midBattleLines: [
      { text: '「もっとだ！ もっと本気で噛みついてこい！」', voiceId: 'surv_boss_garou_mid_0' },
      { text: '「ハハッ！ その殺気、最高に斬り甲斐があるぜ！」', voiceId: 'surv_boss_garou_mid_1' },
    ],
    defeatLine: '「ハハッ……久々に血が滾ったぜ。俺の負けだ……！」',
    defeatVoiceId: 'surv_boss_garou_defeat',
  },
  {
    id: 'boss_celestia',
    code: 'INTERCEPT // GALE-04',
    title: '疾風の蒼鷲',
    callsign: 'セレスティア・ヴェール',
    affiliation: '高高度強行偵察隊「ブルー・ゲイル」隊長',
    mechName: '超高速遊撃型「ゼファー・クロウ」',
    mechClass: '超高速遊撃偵察機',
    mechSpecs: '多連装高推力ブースター ／ 速射マシンキャノン ／ 軽量チタン合金骨格',
    favoriteTactic: '死角への高速回り込みと絶え間ない側面撹乱射撃',
    bio: '極限まで軽量化した機体に規格外の推力ユニットを積み込み、並のパイロットでは視認すらできない速度で戦場を舞う若き天才。軽口を叩きながら敵を翻弄するが、整備士たちからの信頼は厚い。',
    role: 'recon',
    variantId: 'ace_scout',
    accentColor: '#2dd4bf',
    gender: 'female',
    portraitId: 'surv_boss_celestia',
    entryLine: '「疾風の蒼鷲セレスティア・ヴェール、ただいま到着！ 遅いわよ、鈍重な鉄塊――音速の残像すら捉えられるかしら？」',
    entryVoiceId: 'surv_boss_celestia_entry',
    midBattleLines: [
      { text: '「ほらほら、どこを狙ってるの？ 私はもう背後よ！」', voiceId: 'surv_boss_celestia_mid_0' },
      { text: '「風を掴もうとするなんて、無謀ね！」', voiceId: 'surv_boss_celestia_mid_1' },
    ],
    defeatLine: '「うそ……私のスピードに、ついてきたっていうの……！？」',
    defeatVoiceId: 'surv_boss_celestia_defeat',
  },
  {
    id: 'boss_dread',
    code: 'INTERCEPT // BASTION-05',
    title: '鉄壁の覇王',
    callsign: 'ドレッド・バルト',
    affiliation: '北方要塞防衛軍・総司令直属',
    mechName: '超重決戦型「アイアン・モナーク」',
    mechClass: '超重装甲決戦歩行機',
    mechSpecs: '三層反応複合装甲 ／ 重口径連装ガトリング ／ 大型肩部ミサイルポッド',
    favoriteTactic: '圧倒的装甲と弾幕による前進制圧・消耗戦',
    bio: '百戦錬磨の歴戦司令官にして、自ら最前線に立つ鋼の巨人。戦術よりも「崩れぬ壁」としての存在感で敵の戦意を砕く。部下を失った過去の戦役以来、誰よりも厚い装甲を纏って戦場に立ち続けている。',
    role: 'heavy',
    variantId: 'ace_kurogane',
    accentColor: '#f59e0b',
    gender: 'male',
    portraitId: 'surv_boss_dread',
    entryLine: '「鉄壁の覇王ドレッド・バルトが相手をしよう！ 我が重装甲の前に跪け――貴様らの突破行は、この戦区で終幕だ！」',
    entryVoiceId: 'surv_boss_dread_entry',
    midBattleLines: [
      { text: '「蚊に刺されたほども効かん！ まとめて踏み潰してくれる！」', voiceId: 'surv_boss_dread_mid_0' },
      { text: '「圧倒的質量の前に、小細工など無力と知れ！」', voiceId: 'surv_boss_dread_mid_1' },
    ],
    defeatLine: '「この鉄壁を貫くとは……貴様、只者ではないな……！」',
    defeatVoiceId: 'surv_boss_dread_defeat',
  },
  {
    id: 'boss_zeros',
    code: 'INTERCEPT // ECLIPSE-06',
    title: '黒翼の殲滅者',
    callsign: 'ゼロス・アーク',
    affiliation: '極秘計画「エクリプス」試験専属パイロット',
    mechName: '特務試作型「ノワール・エクリプス」',
    mechClass: '特務殲滅型プロト機',
    mechSpecs: '実験型高出力コア ／ 全方位火器管制リンク ／ 試作型高機動装甲',
    favoriteTactic: '高機動と超火力を両立した全方位殲滅戦',
    bio: 'あらゆる戦区の最終防衛線に突如現れる謎の特務エース。素性も所属も公式記録から抹消されており、生還した目撃者すら数少ない。強者との極限戦闘を通じて自らの限界を測り続けている。',
    role: 'heavy',
    variantId: 'ace_kurogane_final',
    accentColor: '#f43f5e',
    gender: 'male',
    portraitId: 'surv_boss_zeros',
    entryLine: '「我が名はゼロス・アーク、黒翼の殲滅者。生還率ゼロの領域へようこそ――お前の伝説、ここで終わらせてやる！」',
    entryVoiceId: 'surv_boss_zeros_entry',
    midBattleLines: [
      { text: '「限界を超えろ！ でなければ、次の瞬間に鉄屑へ還るぞ！」', voiceId: 'surv_boss_zeros_mid_0' },
      { text: '「面白い……お前なら俺の本気を受け止められるか！？」', voiceId: 'surv_boss_zeros_mid_1' },
    ],
    defeatLine: '「信じられん……俺の黒翼を撃ち落とすとは……！」',
    defeatVoiceId: 'surv_boss_zeros_defeat',
  },
];

let portraitsRegistered = false;

export function ensureSurvivalPilotPortraitsRegistered(): void {
  if (portraitsRegistered) return;
  portraitsRegistered = true;

  for (const p of ALLY_PILOT_ROSTER) {
    registerPortrait({
      id: p.portraitId,
      name: p.name,
      callsign: p.title,
      accentColor: p.accentColor,
      frameClass: 'portrait-ally',
      badgeText: p.archetype.toUpperCase().slice(0, 8),
      bgTop: '#162420',
      bgBot: '#09110e',
    });
  }

  for (const b of SURVIVAL_BOSS_ROSTER) {
    registerPortrait({
      id: b.portraitId,
      name: b.callsign,
      callsign: b.title,
      accentColor: b.accentColor,
      frameClass: 'portrait-enemy',
      badgeText: 'ACE BOSS',
      bgTop: '#2a1216',
      bgBot: '#100709',
    });
  }
}

export function getAllyPilotById(id?: string): AllyPilotProfile {
  return ALLY_PILOT_ROSTER.find((p) => p.id === id) ?? ALLY_PILOT_ROSTER[0];
}

export function pickAllyPilotForUnit(usedIds: Set<string>): AllyPilotProfile {
  const unused = ALLY_PILOT_ROSTER.filter((p) => !usedIds.has(p.id));
  const pool = unused.length > 0 ? unused : ALLY_PILOT_ROSTER;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function pickRandomSurvivalBoss(lastBossId?: string | null): SurvivalBossSpec {
  const pool = SURVIVAL_BOSS_ROSTER.filter((b) => b.id !== lastBossId);
  const src = pool.length > 0 ? pool : SURVIVAL_BOSS_ROSTER;
  return src[Math.floor(Math.random() * src.length)];
}

export function pickRandomLine(lines: VoicedLine[]): VoicedLine {
  if (lines.length === 0) return { text: '', voiceId: '' };
  return lines[Math.floor(Math.random() * lines.length)];
}

export function getAllSurvivalVoiceIds(): string[] {
  const ids: string[] = [];
  for (const p of ALLY_PILOT_ROSTER) {
    for (const l of [...p.sortieLines, ...p.killLines, ...p.bossWarnLines, ...p.victoryLines]) {
      ids.push(l.voiceId);
    }
  }
  for (const b of SURVIVAL_BOSS_ROSTER) {
    ids.push(b.entryVoiceId, b.defeatVoiceId);
    for (const l of b.midBattleLines) {
      ids.push(l.voiceId);
    }
  }
  return ids;
}

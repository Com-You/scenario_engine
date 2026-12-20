import * as THREE from 'three';
import { PartDefinition, registerParts } from './parts.js';
import {
  BuiltPartVisual,
  createAmmoBox,
  createBeveledPlate,
  createCoolingVent,
  createHydraulicPiston,
  createLayeredArmorPlate,
  createSensorOptic,
  createThrusterBell,
  PartMaterialPalette,
  registerPartVisualBuilder,
} from './mech_visuals.js';

/**
 * 24 new modular walker parts (6 hand weapons, 3 shoulders, 3 backpacks, 3 heads, 3 torsos, 3 arms, 3 legs)
 * expanding the catalog to 100 equippable parts so all 100 Arena Named Pilots ride distinct original machines.
 * Every part includes a dedicated multi-layered beveled PBR 3D visual builder matching src/mech_visuals.ts quality.
 */
export const ARENA_EXPANSION_PARTS: PartDefinition[] = [
  // === HAND WEAPONS (6) ===
  {
    id: 'wpn_rotary_autocannon',
    name: '40mm 連装回転砲「バルカン・ハウンド」',
    category: 'hand_weapon',
    buyPrice: 1220,
    sellPrice: 670,
    description: '4砲身ロータリー機構と大型弾薬ドラムを備えた重機関砲。中距離での圧倒的な制圧弾幕を形成する。',
    statsSummary: '【実弾】威力25 / 超高連射 / 弾倉72 / 回転砲身',
    weaponSpec: {
      damage: 25,
      damageType: 'ballistic',
      fireInterval: 0.095,
      magSize: 72,
      reserveAmmo: 288,
      pellets: 1,
      spread: 0.022,
      projectileSpeed: 172,
      projectileLife: 1.6,
      projectileColor: 0xffc864,
      projectileScale: 1.08,
      heatPerShot: 0.88,
      reloadTime: 2.2,
      splashRadius: 0,
      recoil: 1.2,
      sound: 'gatling',
      visualKind: 'gatling',
      gravity: 4.8,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 13 },
  },
  {
    id: 'wpn_scatter_laser',
    name: '拡散レーザー砲「プリズム・スキャッター」',
    category: 'hand_weapon',
    buyPrice: 1180,
    sellPrice: 650,
    description: '三連分光プリズムから高出力レーザーを扇状に同時照射する近中距離エネルギー散弾砲。',
    statsSummary: '【レーザー】威力20×3 / 無落下拡散照射 / 弾倉16 / 高精度',
    weaponSpec: {
      damage: 20,
      damageType: 'laser',
      fireInterval: 0.36,
      magSize: 16,
      reserveAmmo: 80,
      pellets: 3,
      spread: 0.048,
      projectileSpeed: 265,
      projectileLife: 1.15,
      projectileColor: 0x52f7ff,
      projectileScale: 1.0,
      heatPerShot: 3.8,
      reloadTime: 1.75,
      splashRadius: 0,
      recoil: 0.55,
      sound: 'laser',
      visualKind: 'laser',
      gravity: 0,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 9 },
  },
  {
    id: 'wpn_thermite_launcher',
    name: '焼夷テルミット砲「ヘルフォージ」',
    category: 'hand_weapon',
    buyPrice: 1260,
    sellPrice: 690,
    description: '高熱テルミット焼夷弾を直撃させる重火器。着弾時の広域爆風で重装甲を内側から焼き切る。',
    statsSummary: '【爆発】威力88 / 焼夷爆風9.0m / 弾倉5 / 重装特効',
    weaponSpec: {
      damage: 88,
      damageType: 'explosive',
      fireInterval: 1.05,
      magSize: 5,
      reserveAmmo: 20,
      pellets: 1,
      spread: 0.026,
      projectileSpeed: 76,
      projectileLife: 2.2,
      projectileColor: 0xff5a24,
      projectileScale: 1.6,
      heatPerShot: 18.5,
      reloadTime: 2.2,
      splashRadius: 9.0,
      blastRadius: 9.0,
      recoil: 1.9,
      sound: 'rocket',
      visualKind: 'rocket',
      gravity: 7.5,
      drag: 0,
      accel: 34,
    },
    modifiers: { weight: 12 },
  },
  {
    id: 'wpn_kinetic_lance',
    name: '電磁突撃槍「ボルト・ランス」',
    category: 'hand_weapon',
    buyPrice: 1320,
    sellPrice: 725,
    description: '長大な電磁加速ランスで遠間から一気に踏み込む近接刺突兵器。重装甲正面を貫く高貫通突撃が可能。',
    statsSummary: '【刺突・近接】威力148 / 長射程11.2m・長距離突進 / 対重装甲',
    weaponSpec: {
      damage: 148,
      damageType: 'piercing',
      fireInterval: 0.68,
      magSize: 999,
      reserveAmmo: 999,
      pellets: 1,
      spread: 0,
      projectileSpeed: 0,
      projectileLife: 0,
      projectileColor: 0x62f4ff,
      projectileScale: 1.2,
      heatPerShot: 11.5,
      reloadTime: 0.5,
      splashRadius: 0,
      recoil: 1.25,
      sound: 'melee_pierce',
      visualKind: 'rail',
      gravity: 0,
      drag: 0,
      accel: 0,
      isMelee: true,
      meleeRange: 11.2,
      meleeArc: 0.68,
      meleeLunge: 28,
    },
    modifiers: { weight: 9 },
  },
  {
    id: 'wpn_dual_smg_heavy',
    name: '重連装マシンガン「バイパー・ツイン」',
    category: 'hand_weapon',
    buyPrice: 940,
    sellPrice: 515,
    description: '並列二連砲身から高密度の実弾をばら撒く突撃火器。軽量ながら近距離の瞬間火力が非常に高い。',
    statsSummary: '【実弾】威力14×2 / 並列2連射 / 弾倉56 / 近接機動戦',
    weaponSpec: {
      damage: 14,
      damageType: 'ballistic',
      fireInterval: 0.115,
      magSize: 56,
      reserveAmmo: 224,
      pellets: 2,
      spread: 0.028,
      projectileSpeed: 156,
      projectileLife: 1.25,
      projectileColor: 0xffe078,
      projectileScale: 0.86,
      heatPerShot: 0.75,
      reloadTime: 1.35,
      splashRadius: 0,
      recoil: 0.85,
      sound: 'smg',
      visualKind: 'smg',
      gravity: 3.4,
      drag: 0.1,
      accel: 0,
    },
    modifiers: { weight: 7 },
  },
  {
    id: 'wpn_siege_howitzer',
    name: '携帯重榴弾砲「アースシェイカー」',
    category: 'hand_weapon',
    buyPrice: 1380,
    sellPrice: 760,
    description: '大型マズルブレーキを備えた重攻城榴弾砲。強烈な反動と引き換えに戦車級の直撃火力と広域爆風を誇る。',
    statsSummary: '【爆発】威力118 / 超爆風11.0m / 弾倉4 / 決戦重砲',
    weaponSpec: {
      damage: 118,
      damageType: 'explosive',
      fireInterval: 1.32,
      magSize: 4,
      reserveAmmo: 16,
      pellets: 1,
      spread: 0.02,
      projectileSpeed: 84,
      projectileLife: 2.3,
      projectileColor: 0xff8a36,
      projectileScale: 1.85,
      heatPerShot: 22.0,
      reloadTime: 2.45,
      splashRadius: 11.0,
      blastRadius: 11.0,
      recoil: 2.2,
      sound: 'rocket',
      visualKind: 'heavy_cannon',
      gravity: 16.5,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 15 },
  },

  // === SHOULDER WEAPONS (3) ===
  {
    id: 'shd_gatling_pod',
    name: '肩部回転ガトリング「ストーム・ポッド」',
    category: 'shoulder',
    buyPrice: 1140,
    sellPrice: 625,
    description: '肩部マウントから6発バーストの高速徹甲実弾を連射する制圧ポッド。手持ち武装との同時射撃で弾幕を張る。',
    statsSummary: '【実弾】威力22×6連射 / 弾数12 / CT 3.2s / 制圧火力',
    shoulderSpec: {
      kind: 'cannon',
      damageType: 'ballistic',
      maxCharges: 12,
      cooldown: 3.2,
      damage: 22,
      salvoCount: 6,
      projectileSpeed: 165,
      projectileColor: 0xffcc62,
      projectileScale: 0.95,
      splashRadius: 0,
      homing: false,
      heat: 12,
      sound: 'gatling',
      visualKind: 'gatling',
      gravity: 3.0,
      accel: 0,
    },
    modifiers: { weight: 10 },
  },
  {
    id: 'shd_emp_cannon',
    name: '電磁狙撃砲「サンダーボルト」',
    category: 'shoulder',
    buyPrice: 1420,
    sellPrice: 780,
    description: '超高初速の荷電電磁弾を照射する肩部レールキャノン。弾道落下ゼロで敵エースの正面装甲を撃ち抜く。',
    statsSummary: '【レーザー】威力116 / 無落下超初速・爆風4.0m / 弾数6 / CT 5.0s',
    shoulderSpec: {
      kind: 'rail',
      damageType: 'laser',
      maxCharges: 6,
      cooldown: 5.0,
      damage: 116,
      salvoCount: 1,
      projectileSpeed: 295,
      projectileColor: 0x52f2ff,
      projectileScale: 1.55,
      splashRadius: 4.0,
      blastRadius: 4.0,
      homing: false,
      heat: 18,
      sound: 'rail',
      visualKind: 'beam',
      gravity: 0,
      accel: 0,
    },
    modifiers: { weight: 11 },
  },
  {
    id: 'shd_swarm_hive',
    name: '12連マイクロミサイル「ホーネット・ハイブ」',
    category: 'shoulder',
    buyPrice: 1360,
    sellPrice: 750,
    description: 'ハニカム式装甲ハッチから8発の追尾マイクロミサイルを一斉放出。高機動目標への命中率に優れる。',
    statsSummary: '【爆発】追尾18×8発 / 爆風5.2m / 弾数7 / CT 5.6s',
    shoulderSpec: {
      kind: 'missile',
      damageType: 'explosive',
      maxCharges: 7,
      cooldown: 5.6,
      damage: 18,
      salvoCount: 8,
      projectileSpeed: 54,
      projectileColor: 0xff9b42,
      projectileScale: 0.95,
      splashRadius: 5.2,
      blastRadius: 5.2,
      homing: true,
      heat: 16,
      sound: 'missile',
      visualKind: 'missile',
      gravity: 1.2,
      accel: 52,
    },
    modifiers: { weight: 11 },
  },

  // === BACKPACKS (3) ===
  {
    id: 'pack_vtol_wing',
    name: '可変推力ウイング「ケストレル翼」',
    category: 'pack',
    buyPrice: 1280,
    sellPrice: 700,
    description: '可変ベクタリング・スラスター翼を展開する空戦機動パック。燃料容量と飛行推力を大幅に向上させる。',
    statsSummary: 'オーバードライブ×4 / 飛行推力+30% / 速度+14% / 燃料+30',
    backpackSpec: {
      kind: 'overboost',
      actionLabel: 'ウイング過給',
      maxCharges: 4,
      cooldown: 11.5,
      overboostFuel: 45,
      overboostCool: 42,
    },
    modifiers: {
      weight: 8,
      speedMult: 1.14,
      flightThrustBonus: 0.30,
      jumpPowerBonus: 0.22,
      maxFuelBonus: 30,
      dashFuelMult: 0.84,
    },
  },
  {
    id: 'pack_reactive_core',
    name: '過給冷却コア「フロスト・コア」',
    category: 'pack',
    buyPrice: 1240,
    sellPrice: 680,
    description: '大型放熱フィンと液体冷却コアを備えた排熱特化バックパック。高発熱兵器を連続運用する決闘機向け。',
    statsSummary: '強制冷却×5 / 冷却効率+45% / 装填速度+12% / 燃料+20',
    backpackSpec: {
      kind: 'overboost',
      actionLabel: '緊急強制冷却',
      maxCharges: 5,
      cooldown: 9.0,
      overboostFuel: 32,
      overboostCool: 85,
    },
    modifiers: {
      weight: 10,
      coolingMult: 1.45,
      reloadMult: 0.88,
      maxFuelBonus: 20,
    },
  },
  {
    id: 'pack_assault_drone',
    name: '重武装追従ドローン「ヴァルキリー・ユニット」',
    category: 'pack',
    buyPrice: 1400,
    sellPrice: 770,
    description: '高出力レーザー機銃を搭載した自動追従攻撃ドローンを展開。死角からの十字砲火で相手を追い詰める。',
    statsSummary: '自律攻撃ドローン(18秒・高火力) / 弾数4 / CT 14s',
    backpackSpec: {
      kind: 'drone',
      actionLabel: '攻撃ドローン展開',
      maxCharges: 4,
      cooldown: 14.0,
      droneDuration: 18,
      droneFireInterval: 0.48,
      droneDamage: 24,
    },
    modifiers: {
      weight: 10,
      radarBonus: 18,
    },
  },

  // === HEADS (3) ===
  {
    id: 'head_valkyrie_crest',
    name: '指揮官頭「ヴァルキリー・クレスト」',
    category: 'head',
    buyPrice: 1120,
    sellPrice: 615,
    description: '後退角V字ブレードアンテナと複眼光学センサーを搭載したエース機用頭部。索敵と精密射撃を両立。',
    statsSummary: '索敵+42m / 集弾+16% / 頭部装甲+15% / 軽量',
    modifiers: {
      weight: 6,
      radarBonus: 42,
      spreadMult: 0.84,
      armorMult: 1.15,
      crtNoiseMult: 0.72,
      defense: { ballistic: 106, explosive: 102, laser: 114, piercing: 105, blunt: 100 },
    },
  },
  {
    id: 'head_cyclops_heavy',
    name: '重装単眼頭「サイクロプス・ガード」',
    category: 'head',
    buyPrice: 1160,
    sellPrice: 635,
    description: '厚いドーム装甲の内側に大口径モノアイ光学系を収めた重戦仕様頭部。被弾しても視界が乱れにくい。',
    statsSummary: '頭部装甲+38% / 実弾・打撃高耐性 / ノイズ低減-35%',
    modifiers: {
      weight: 10,
      armorMult: 1.38,
      radarBonus: 24,
      crtNoiseMult: 0.65,
      toxicResist: 0.35,
      defense: { ballistic: 134, explosive: 124, laser: 104, piercing: 122, blunt: 132 },
    },
  },
  {
    id: 'head_radar_crown',
    name: '電子戦索敵頭「オラクル・クラウン」',
    category: 'head',
    buyPrice: 1260,
    sellPrice: 690,
    description: 'フェーズドアレイ式レーダークラウンを備えた電子戦特化頭部。長距離狙撃と敵動向予測に抜群の精度を発揮。',
    statsSummary: '索敵+68m / 集弾+24% / ノイズ低減-50% / 対レーザー高耐性',
    modifiers: {
      weight: 7,
      radarBonus: 68,
      spreadMult: 0.76,
      crtNoiseMult: 0.50,
      armorMult: 1.05,
      defense: { ballistic: 96, explosive: 96, laser: 132, piercing: 98, blunt: 94 },
    },
  },

  // === TORSOS (3) ===
  {
    id: 'torso_gladiator',
    name: '決闘傾斜胴「グラディエーター」',
    category: 'torso',
    buyPrice: 1340,
    sellPrice: 735,
    description: '1対1の決闘戦向けに設計された楔型傾斜装甲コア。被弾を逸らしつつ高出力ジェネレーターで機動戦を支える。',
    statsSummary: '胴体装甲+24% / 燃料+35 / 冷却+18% / バランス決闘型',
    modifiers: {
      weight: 18,
      torsoArmorMult: 1.24,
      maxFuelBonus: 35,
      coolingMult: 1.18,
      speedMult: 1.05,
      visualTint: 0x6a443b,
      defense: { ballistic: 122, explosive: 116, laser: 118, piercing: 126, blunt: 118 },
    },
  },
  {
    id: 'torso_juggernaut',
    name: '超重要塞胴「ジャガーノート」',
    category: 'torso',
    buyPrice: 1480,
    sellPrice: 810,
    description: '多層複合反応装甲と大型排熱煙突を備えた超重量級コア。砲火の雨を正面から受け止める不沈の城壁。',
    statsSummary: '胴体装甲+52% / 全属性高防御 / 弾薬+25% / 重量級',
    modifiers: {
      weight: 28,
      torsoArmorMult: 1.52,
      ammoCapMult: 1.25,
      maxFuelBonus: 25,
      speedMult: 0.90,
      visualTint: 0x3b444c,
      defense: { ballistic: 152, explosive: 146, laser: 112, piercing: 142, blunt: 150 },
    },
  },
  {
    id: 'torso_striker_lite',
    name: '高機動軽量胴「ストライカー・ライト」',
    category: 'torso',
    buyPrice: 1220,
    sellPrice: 670,
    description: '空力スリムフレームと高回転ターボ吸気口を採用した軽量決闘コア。回避機動とダッシュ連発に最適化。',
    statsSummary: '速度+15% / 加速+18% / 燃料+45 / 軽量高速型',
    modifiers: {
      weight: 12,
      torsoArmorMult: 0.92,
      speedMult: 1.15,
      accelMult: 1.18,
      maxFuelBonus: 45,
      coolingMult: 1.22,
      visualTint: 0x455f66,
      defense: { ballistic: 94, explosive: 94, laser: 124, piercing: 96, blunt: 92 },
    },
  },

  // === ARMS (3) ===
  {
    id: 'arm_shield_gauntlet',
    name: '盾一体型重腕「イージス・ガントレット」',
    category: 'arms',
    buyPrice: 1240,
    sellPrice: 680,
    description: '前腕部に大型複合防弾シールドを一体化させた防御重視フレーム。撃ち合いでの継戦能力を飛躍的に高める。',
    statsSummary: '腕部装甲+42% / 全防御大幅増 / 集弾+10% / 安定射撃',
    modifiers: {
      weight: 14,
      armorMult: 1.42,
      spreadMult: 0.90,
      damageMult: 1.05,
      defense: { ballistic: 144, explosive: 136, laser: 126, piercing: 134, blunt: 142 },
    },
  },
  {
    id: 'arm_servo_striker',
    name: '高出力格闘腕「ストライカー・アーム」',
    category: 'arms',
    buyPrice: 1280,
    sellPrice: 700,
    description: '剥き出しのクローム油圧シリンダーと強化ナックルガードを備えた近接特化腕。攻撃威力と装填速度を底上げ。',
    statsSummary: '攻撃火力+20% / 装填速度+18% / 腕部装甲+16%',
    modifiers: {
      weight: 11,
      damageMult: 1.20,
      reloadMult: 0.82,
      armorMult: 1.16,
      defense: { ballistic: 114, explosive: 110, laser: 106, piercing: 116, blunt: 130 },
    },
  },
  {
    id: 'arm_precision_rig',
    name: '精密狙撃腕「デッドアイ・リグ」',
    category: 'arms',
    buyPrice: 1260,
    sellPrice: 690,
    description: 'レーザー測距ポッドと反動吸収ダンパーを内蔵した長距離火器管制腕。狙撃砲やレールガンの精度を極限まで高める。',
    statsSummary: '集弾精度+32% / 攻撃火力+12% / 装填速度+14%',
    modifiers: {
      weight: 9,
      spreadMult: 0.68,
      damageMult: 1.12,
      reloadMult: 0.86,
      armorMult: 1.04,
      defense: { ballistic: 102, explosive: 98, laser: 116, piercing: 104, blunt: 96 },
    },
  },

  // === LEGS (3) ===
  {
    id: 'leg_strider_aero',
    name: '高速逆関節脚「エアロ・ストライダー」',
    category: 'legs',
    buyPrice: 1320,
    sellPrice: 725,
    description: '補助スラスターを備えた軽量逆関節脚部。跳躍力とダッシュ速度に秀で、三次元的な高速戦を展開できる。',
    statsSummary: '【二脚】速度+20% / 跳躍+34% / ダッシュ+26% / 軽量',
    modifiers: {
      locomotion: 'biped',
      weight: 14,
      speedMult: 1.20,
      accelMult: 1.22,
      dashMult: 1.26,
      dashCooldown: 0.82,
      jumpPowerBonus: 0.34,
      flightThrustBonus: 0.16,
      armorMult: 0.94,
      defense: { ballistic: 94, explosive: 96, laser: 116, piercing: 96, blunt: 94 },
    },
  },
  {
    id: 'leg_colossus_heavy',
    name: '超重装甲二脚「コロッサス・フレーム」',
    category: 'legs',
    buyPrice: 1420,
    sellPrice: 780,
    description: '複列油圧ダンパーと重装甲脛当てを備えた重量級二脚。高い積載耐性と要塞級の脚部防御力を両立する。',
    statsSummary: '【二脚】脚部装甲+50% / 全属性高防御 / 高安定性',
    modifiers: {
      locomotion: 'biped',
      weight: 24,
      speedMult: 0.94,
      accelMult: 0.92,
      armorMult: 1.50,
      dashMult: 1.04,
      defense: { ballistic: 148, explosive: 144, laser: 114, piercing: 138, blunt: 152 },
    },
  },
  {
    id: 'leg_hover_skimmer',
    name: '高速滑走ホバー「ミラージュ・スキマー」',
    category: 'legs',
    buyPrice: 1360,
    sellPrice: 750,
    description: '双発タービンノズルで地表を高速滑走する決闘用ホバー脚。旋回と横移動が極めて滑らかで被弾を抑えやすい。',
    statsSummary: '【ホバー】速度+24% / ダッシュ燃費-22% / 対レーザー高耐性',
    modifiers: {
      locomotion: 'hover',
      weight: 16,
      speedMult: 1.24,
      accelMult: 1.18,
      dashMult: 1.22,
      dashFuelMult: 0.78,
      fuelBurnMult: 0.88,
      armorMult: 1.04,
      defense: { ballistic: 102, explosive: 108, laser: 132, piercing: 100, blunt: 102 },
    },
  },
];

let arenaPartsRegistered = false;

function registerArenaPartVisualBuilders(): void {
  // 1. Rotary Autocannon
  registerPartVisualBuilder('wpn_rotary_autocannon', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const rec = createBeveledPlate(0.38, 0.36, 0.95, mats.gun, 0.025);
    rec.position.set(0, -0.02, 0.42);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 10), mats.armorSecondary);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(side * 0.22, -0.18, 0.42);
    const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.10, 0.32), mats.hazard);
    hazard.position.set(0, 0.14, 0.56);
    const spin = new THREE.Group();
    spin.position.set(0, 0.02, 1.38);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 1.25, 6), mats.chrome);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(ang) * 0.10, Math.sin(ang) * 0.10, 0);
      spin.add(b);
    }
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 8), mats.dark);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.z = 0.32;
    spin.add(clamp);
    g.add(rec, drum, hazard, spin);
    return { group: g, barrelSpin: spin, recoilSlide: spin };
  });

  // 2. Scatter Laser
  registerPartVisualBuilder('wpn_scatter_laser', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const body = createBeveledPlate(0.42, 0.32, 0.98, mats.armor, 0.026);
    body.position.set(0, 0, 0.48);
    const slide = new THREE.Group();
    slide.position.set(0, 0, 1.05);
    for (const ox of [-0.14, 0, 0.14]) {
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.58, 6), mats.gun);
      emitter.rotation.x = Math.PI / 2;
      emitter.position.set(ox, 0, 0.18);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), mats.cyan);
      lens.position.set(ox, 0, 0.48);
      slide.add(emitter, lens);
    }
    const vent = createCoolingVent(0.32, 0.16, 0.18, mats.dark, mats.chrome, mats.cyan);
    vent.position.set(0, 0.18, 0.48);
    vent.rotation.x = -Math.PI / 2;
    g.add(body, vent, slide);
    return { group: g, recoilSlide: slide };
  });

  // 3. Thermite Launcher
  registerPartVisualBuilder('wpn_thermite_launcher', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const body = createBeveledPlate(0.42, 0.40, 1.08, mats.armorSecondary, 0.03);
    body.position.set(0, 0.02, 0.50);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 1.35, 10), mats.gun);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.04, 1.15);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 8), mats.orange);
    core.rotation.x = Math.PI / 2;
    core.position.set(side * 0.22, -0.08, 0.58);
    const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.34), mats.hazard);
    hazard.position.set(0, 0.22, 0.72);
    g.add(body, tube, core, hazard);
    return { group: g, recoilSlide: tube };
  });

  // 4. Kinetic Lance
  registerPartVisualBuilder('wpn_kinetic_lance', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const hilt = createLayeredArmorPlate(0.40, 0.42, 0.76, mats.armor, mats.accent, mats.hazard);
    hilt.position.set(0, 0, 0.38);
    const spike = new THREE.Group();
    spike.position.set(0, 0, 0.85);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 2.25, 6), mats.chrome);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 1.12;
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 6, 12), mats.cyan);
    coil1.position.z = 0.45;
    const coil2 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 6, 12), mats.cyan);
    coil2.position.z = 1.05;
    spike.add(cone, coil1, coil2);
    g.add(hilt, spike);
    return { group: g, meleeSpike: spike, laserBlade: spike };
  });

  // 5. Dual Heavy SMG
  registerPartVisualBuilder('wpn_dual_smg_heavy', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const rec = createBeveledPlate(0.36, 0.28, 0.78, mats.gun, 0.022);
    rec.position.set(0, 0, 0.40);
    const slide = new THREE.Group();
    for (const ox of [-0.085, 0.085]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.72, 6), mats.dark);
      b.rotation.x = Math.PI / 2;
      b.position.set(ox, 0.03, 0.98);
      slide.add(b);
    }
    const mag = createAmmoBox(0.16, 0.32, 0.24, mats.armorSecondary, mats.accent);
    mag.position.set(side * 0.16, -0.22, 0.46);
    g.add(rec, mag, slide);
    return { group: g, recoilSlide: slide };
  });

  // 6. Siege Howitzer
  registerPartVisualBuilder('wpn_siege_howitzer', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const breech = createLayeredArmorPlate(0.46, 0.46, 1.05, mats.armor, mats.gun, mats.hazard);
    breech.position.set(0, 0.04, 0.48);
    const slide = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 1.75, 10), mats.gun);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.06, 1.48);
    const brake = createBeveledPlate(0.36, 0.28, 0.34, mats.dark, 0.025);
    brake.position.set(0, 0.06, 2.32);
    const piston = createHydraulicPiston(0.75, 0.035, 0.062, mats.chrome, mats.dark, mats.accent);
    piston.rotation.x = Math.PI / 2;
    piston.position.set(0, -0.18, 1.15);
    slide.add(barrel, brake);
    g.add(breech, piston, slide);
    return { group: g, recoilSlide: slide };
  });

  // 7. Shoulder Gatling Pod
  registerPartVisualBuilder('shd_gatling_pod', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const mount = createBeveledPlate(0.50, 0.42, 0.62, mats.armor, 0.025);
    const aim = new THREE.Group();
    aim.position.set(0, 0.16, 0.14);
    const pod = createBeveledPlate(0.42, 0.36, 0.72, mats.gun, 0.022);
    const barrels = new THREE.Group();
    barrels.position.set(0, 0, 0.68);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.92, 6), mats.chrome);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(ang) * 0.085, Math.sin(ang) * 0.085, 0);
      barrels.add(b);
    }
    const ammo = createAmmoBox(0.26, 0.30, 0.38, mats.armorSecondary, mats.hazard);
    ammo.position.set(0.28, -0.06, -0.04);
    aim.add(pod, barrels, ammo);
    g.add(mount, aim);
    return { group: g, aimPivot: aim, recoilSlide: barrels, barrelSpin: barrels };
  });

  // 8. Shoulder EMP Cannon
  registerPartVisualBuilder('shd_emp_cannon', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const base = createBeveledPlate(0.46, 0.36, 0.68, mats.armorSecondary, 0.025);
    const aim = new THREE.Group();
    aim.position.set(0, 0.14, 0.18);
    const slide = new THREE.Group();
    for (const oy of [-0.09, 0.09]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.85), mats.gun);
      rail.position.set(0, oy, 0.68);
      slide.add(rail);
    }
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.65), mats.cyan);
    core.position.set(0, 0, 0.65);
    slide.add(core);
    aim.add(slide);
    g.add(base, aim);
    return { group: g, aimPivot: aim, recoilSlide: slide };
  });

  // 9. Shoulder Swarm Hive
  registerPartVisualBuilder('shd_swarm_hive', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const box = createLayeredArmorPlate(0.72, 0.56, 0.64, mats.armor, mats.dark, mats.hazard);
    const aim = new THREE.Group();
    aim.position.set(0, 0.12, 0.08);
    aim.add(box);
    for (let r = -1; r <= 1; r++) {
      for (let c = -1; c <= 1; c++) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.12, 6), mats.orange);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(c * 0.18, r * 0.14, 0.34);
        aim.add(cap);
      }
    }
    const hatchTop = createBeveledPlate(0.70, 0.06, 0.36, mats.accent, 0.015);
    hatchTop.position.set(0, 0.30, 0.24);
    aim.add(hatchTop);
    g.add(aim);
    return { group: g, aimPivot: aim, hatchTop };
  });

  // 10. Backpack VTOL Wing
  registerPartVisualBuilder('pack_vtol_wing', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const core = createBeveledPlate(0.92, 0.88, 0.46, mats.armor, 0.03);
    g.add(core);
    for (const s of [-1, 1]) {
      const wing = createBeveledPlate(1.25, 0.42, 0.14, mats.armorSecondary, 0.02);
      wing.position.set(s * 0.96, 0.22, -0.18);
      wing.rotation.z = s * 0.28;
      wing.rotation.y = s * -0.22;
      const bell = createThrusterBell(0.16, 0.26, 0.44, mats.gun, mats.accent, mats.cyan);
      bell.position.set(s * 0.52, -0.34, -0.14);
      bell.rotation.x = 0.28;
      g.add(wing, bell);
    }
    return { group: g };
  });

  // 11. Backpack Reactive Core
  registerPartVisualBuilder('pack_reactive_core', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const hub = createBeveledPlate(0.98, 0.96, 0.52, mats.armorSecondary, 0.03);
    g.add(hub);
    for (const s of [-1, 1]) {
      const tower = createCoolingVent(0.36, 1.12, 0.38, mats.dark, mats.chrome, mats.cyan);
      tower.position.set(s * 0.46, 0.24, -0.16);
      g.add(tower);
    }
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 8), mats.cyan);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0, 0.06, -0.26);
    g.add(gauge);
    return { group: g };
  });

  // 12. Backpack Assault Drone
  registerPartVisualBuilder('pack_assault_drone', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const rack = createBeveledPlate(1.04, 0.84, 0.42, mats.gun, 0.028);
    g.add(rack);
    for (const s of [-1, 1]) {
      const pod = createLayeredArmorPlate(0.42, 0.62, 0.32, mats.armor, mats.accent, mats.hazard);
      pod.position.set(s * 0.58, 0.24, -0.18);
      const lens = createSensorOptic(0.09, mats.gun, mats.opticDark, mats.amber);
      lens.position.set(s * 0.58, 0.34, -0.36);
      lens.rotation.y = Math.PI;
      g.add(pod, lens);
    }
    return { group: g };
  });

  // 13. Head Valkyrie Crest
  registerPartVisualBuilder('head_valkyrie_crest', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const helm = createBeveledPlate(0.68, 0.48, 0.72, mats.armor, 0.025);
    helm.position.set(0, 0.18, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.14), mats.cyan);
    visor.position.set(0, 0.20, 0.34);
    for (const s of [-1, 1]) {
      const blade = createBeveledPlate(0.08, 0.54, 0.16, mats.accent, 0.015);
      blade.position.set(s * 0.26, 0.56, 0.10);
      blade.rotation.z = s * -0.46;
      blade.rotation.x = -0.28;
      g.add(blade);
    }
    g.add(helm, visor);
    return { group: g };
  });

  // 14. Head Cyclops Heavy
  registerPartVisualBuilder('head_cyclops_heavy', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.54, 10), mats.armor);
    dome.position.set(0, 0.22, 0);
    const brow = createBeveledPlate(0.84, 0.18, 0.64, mats.armorSecondary, 0.024);
    brow.position.set(0, 0.44, 0.06);
    const eye = createSensorOptic(0.18, mats.dark, mats.opticDark, mats.amber);
    eye.position.set(0, 0.22, 0.40);
    g.add(dome, brow, eye);
    return { group: g };
  });

  // 15. Head Radar Crown
  registerPartVisualBuilder('head_radar_crown', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const core = createBeveledPlate(0.76, 0.42, 0.66, mats.armorSecondary, 0.024);
    core.position.set(0, 0.18, 0);
    const crown = createBeveledPlate(1.02, 0.22, 0.28, mats.gun, 0.02);
    crown.position.set(0, 0.48, -0.06);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.08), mats.green);
    strip.position.set(0, 0.48, 0.10);
    g.add(core, crown, strip);
    return { group: g };
  });

  // 16. Torso Gladiator
  registerPartVisualBuilder('torso_gladiator', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const breast = createLayeredArmorPlate(1.18, 0.78, 0.32, mats.armor, mats.accent, mats.hazard);
    breast.position.set(0, 0.92, 0.64);
    breast.rotation.x = -0.18;
    const collar = createBeveledPlate(0.92, 0.26, 0.64, mats.armorSecondary, 0.025);
    collar.position.set(0, 1.38, 0.24);
    g.add(breast, collar);
    return { group: g };
  });

  // 17. Torso Juggernaut
  registerPartVisualBuilder('torso_juggernaut', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const bulk = createLayeredArmorPlate(1.48, 1.04, 0.44, mats.armor, mats.armorSecondary, mats.hazard);
    bulk.position.set(0, 0.92, 0.72);
    for (const s of [-1, 1]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.74, 8), mats.gun);
      stack.position.set(s * 0.56, 1.56, -0.34);
      g.add(stack);
    }
    g.add(bulk);
    return { group: g };
  });

  // 18. Torso Striker Lite
  registerPartVisualBuilder('torso_striker_lite', (_p, _s, _side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const prow = createBeveledPlate(0.94, 0.68, 0.36, mats.armor, 0.028);
    prow.position.set(0, 0.92, 0.62);
    prow.rotation.x = -0.26;
    for (const s of [-1, 1]) {
      const intake = createCoolingVent(0.28, 0.34, 0.24, mats.dark, mats.chrome, mats.cyan);
      intake.position.set(s * 0.54, 1.18, 0.22);
      g.add(intake);
    }
    g.add(prow);
    return { group: g };
  });

  // 19. Arm Shield Gauntlet
  registerPartVisualBuilder('arm_shield_gauntlet', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const shield = createLayeredArmorPlate(0.18, 1.12, 0.68, mats.armor, mats.armorSecondary, mats.hazard);
    shield.position.set(side * 0.34, -0.68, 0.14);
    g.add(shield);
    return { group: g };
  });

  // 20. Arm Servo Striker
  registerPartVisualBuilder('arm_servo_striker', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const piston = createHydraulicPiston(0.76, 0.045, 0.082, mats.chrome, mats.dark, mats.accent);
    piston.position.set(side * 0.28, -0.56, -0.06);
    const guard = createBeveledPlate(0.38, 0.32, 0.44, mats.accent, 0.022);
    guard.position.set(side * 0.06, -1.04, 0.24);
    g.add(piston, guard);
    return { group: g };
  });

  // 21. Arm Precision Rig
  registerPartVisualBuilder('arm_precision_rig', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const strut = createBeveledPlate(0.22, 0.72, 0.26, mats.gun, 0.02);
    strut.position.set(side * 0.26, -0.62, 0.12);
    const optic = createSensorOptic(0.09, mats.dark, mats.opticDark, mats.green);
    optic.position.set(side * 0.28, -0.82, 0.28);
    g.add(strut, optic);
    return { group: g };
  });

  // 22. Leg Strider Aero
  registerPartVisualBuilder('leg_strider_aero', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const fin = createBeveledPlate(0.18, 0.82, 0.48, mats.armorSecondary, 0.022);
    fin.position.set(side * 0.24, -0.92, -0.18);
    fin.rotation.x = 0.22;
    const bell = createThrusterBell(0.12, 0.20, 0.36, mats.gun, mats.accent, mats.cyan);
    bell.position.set(side * 0.24, -1.16, -0.36);
    bell.rotation.x = 0.42;
    g.add(fin, bell);
    return { group: g };
  });

  // 23. Leg Colossus Heavy
  registerPartVisualBuilder('leg_colossus_heavy', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const greave = createLayeredArmorPlate(0.62, 1.12, 0.66, mats.armor, mats.armorSecondary, mats.hazard);
    greave.position.set(side * 0.04, -1.24, 0.16);
    const piston = createHydraulicPiston(0.84, 0.045, 0.078, mats.chrome, mats.dark, mats.accent);
    piston.position.set(side * 0.28, -1.04, -0.16);
    g.add(greave, piston);
    return { group: g };
  });

  // 24. Leg Hover Skimmer
  registerPartVisualBuilder('leg_hover_skimmer', (_p, _s, side, mats): BuiltPartVisual => {
    const g = new THREE.Group();
    const skirt = createBeveledPlate(0.68, 0.44, 1.12, mats.armor, 0.028);
    skirt.position.set(side * 0.06, -1.48, 0.06);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.88), mats.cyan);
    glow.position.set(side * 0.06, -1.72, 0.06);
    g.add(skirt, glow);
    return { group: g };
  });
}

export function registerArenaParts(): void {
  if (arenaPartsRegistered) return;
  arenaPartsRegistered = true;
  registerParts(ARENA_EXPANSION_PARTS);
  registerArenaPartVisualBuilders();
}

// Auto-register when module is imported
registerArenaParts();

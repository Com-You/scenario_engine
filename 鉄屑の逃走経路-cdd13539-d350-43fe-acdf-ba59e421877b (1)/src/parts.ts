import { WalkerArchetype, WingmanPresetId } from './types.js';
import { computePilotBonuses, PilotProfile } from './pilot.js';
import type { PartVisualSpec } from './mech_visuals.js';

export type PartSlot = 'weaponR' | 'weaponL' | 'shoulder' | 'pack' | 'head' | 'torso' | 'arms' | 'legs';
export type PartCategory = 'hand_weapon' | 'shoulder' | 'pack' | 'head' | 'torso' | 'arms' | 'legs' | 'salvage';
export type LocomotionType = 'biped' | 'tank' | 'hover';

export type WeaponSoundKind =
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
  | 'laser_blade';

export type DamageType = 'ballistic' | 'explosive' | 'laser' | 'piercing' | 'blunt';

export const DAMAGE_TYPE_LABELS: Record<DamageType, string> = {
  ballistic: '実弾',
  explosive: '爆発',
  laser: 'レーザー',
  piercing: '刺突',
  blunt: '打撃',
};

export interface DefenseProfile {
  ballistic: number; // 対実弾防御 (100 = 標準)
  explosive: number; // 対爆発防御 (100 = 標準)
  laser: number;     // 対レーザー防御 (100 = 標準)
  piercing: number;  // 対刺突防御 (100 = 標準)
  blunt: number;     // 対打撃防御 (100 = 標準)
}

export type ProjectileVisualKind =
  | 'autocannon'
  | 'smg'
  | 'shotgun'
  | 'sniper'
  | 'gatling'
  | 'rocket'
  | 'missile'
  | 'rail'
  | 'laser'
  | 'heavy_cannon'
  | 'plasma'
  | 'flame'
  | 'grenade'
  | 'pulse'
  | 'heavy_slug'
  | 'beam';

export interface WeaponSpec {
  damage: number;
  damageType: DamageType;
  fireInterval: number;
  magSize: number;
  reserveAmmo: number;
  pellets: number;
  spread: number;
  projectileSpeed: number;
  projectileLife: number;
  projectileColor: number;
  projectileScale: number;
  heatPerShot: number;
  reloadTime: number;
  splashRadius: number;
  blastRadius?: number;
  recoil: number;
  sound: WeaponSoundKind;
  visualKind: ProjectileVisualKind;
  gravity: number;
  drag: number;
  accel: number;
  homing?: boolean;
  isMelee?: boolean;
  meleeRange?: number;
  meleeArc?: number;
  meleeLunge?: number;
}

export type ShoulderActionKind = 'cannon' | 'missile' | 'flare' | 'rail';

export interface ShoulderSpec {
  kind: ShoulderActionKind;
  damageType: DamageType;
  maxCharges: number;
  cooldown: number;
  damage: number;
  salvoCount: number;
  projectileSpeed: number;
  projectileColor: number;
  projectileScale: number;
  splashRadius: number;
  blastRadius?: number;
  homing: boolean;
  heat: number;
  sound: WeaponSoundKind | 'smoke';
  visualKind: ProjectileVisualKind;
  gravity: number;
  accel: number;
}

export type BackpackActionKind = 'smoke' | 'missile' | 'drone' | 'overboost';

export interface BackpackSpec {
  kind: BackpackActionKind;
  actionLabel: string;
  maxCharges: number;
  cooldown: number;
  salvoCount?: number;
  damage?: number;
  splashRadius?: number;
  blastRadius?: number;
  droneDuration?: number;
  droneFireInterval?: number;
  droneDamage?: number;
  droneHealPerSec?: number;
  smokeRadius?: number;
  smokeDuration?: number;
  overboostFuel?: number;
  overboostCool?: number;
}

export interface PartModifiers {
  locomotion?: LocomotionType;
  weight?: number;
  speedMult?: number;
  accelMult?: number;
  fuelBurnMult?: number;
  dashFuelMult?: number;
  dashCooldown?: number;
  dashMult?: number;
  flightThrustBonus?: number;
  jumpPowerBonus?: number;
  armorMult?: number;
  torsoArmorMult?: number;
  defense?: DefenseProfile;
  damageMult?: number;
  reloadMult?: number;
  spreadMult?: number;
  radarBonus?: number;
  crtNoiseMult?: number;
  toxicResist?: number;
  maxFuelBonus?: number;
  ammoCapMult?: number;
  coolingMult?: number;
  visualTint?: number;
}

export interface PartDefinition {
  id: string;
  name: string;
  category: PartCategory;
  buyPrice: number; // 0 = salvage-only
  sellPrice: number;
  description: string;
  statsSummary: string;
  weaponSpec?: WeaponSpec;
  shoulderSpec?: ShoulderSpec;
  backpackSpec?: BackpackSpec;
  modifiers?: PartModifiers;
  /** Optional extensible 3D visual & icon pipeline specification (archetype, external GLB, or icon URL). */
  visual?: PartVisualSpec;
}

export interface EquippedLoadout {
  weaponR: string;
  weaponL: string;
  shoulder: string;
  pack: string;
  head: string;
  torso: string;
  arms: string;
  legs: string;
}

export type ActiveSkillId =
  | 'overload_salvo'
  | 'hyper_beam'
  | 'blade_tempest'
  | 'emp_shockwave'
  | 'tactical_overdrive';

export interface ActiveSkillSpec {
  id: ActiveSkillId;
  name: string;
  code: string;
  icon: string;
  accentColor: string;
  cooldown: number;
  duration: number;
  description: string;
}

export const ACTIVE_SKILLS: Record<ActiveSkillId, ActiveSkillSpec> = {
  overload_salvo: {
    id: 'overload_salvo',
    name: 'オーバーロード斉射',
    code: 'EX-SALVO',
    icon: '✦',
    accentColor: '#ff9442',
    cooldown: 15.0,
    duration: 0,
    description: '8発の自動追尾マイクロミサイルを扇状に一斉発射。広範囲爆風と装甲貫通で敵部隊を殲滅する。',
  },
  hyper_beam: {
    id: 'hyper_beam',
    name: '高出力プラズマ・ビーム',
    code: 'EX-BEAM',
    icon: '⚡',
    accentColor: '#52f0ff',
    cooldown: 16.0,
    duration: 0,
    description: '照準線上の敵と目標をすべて貫通する極太プラズマ光条を照射。重装甲すら一撃で焼き抜く。',
  },
  blade_tempest: {
    id: 'blade_tempest',
    name: '旋風エネルギー斬撃',
    code: 'EX-TEMPEST',
    icon: '⚔',
    accentColor: '#ff5272',
    cooldown: 12.0,
    duration: 0,
    description: '前方へ超高速突進しつつ全周囲18mを薙ぎ払う極大エネルギー斬撃を放ち、敵を大きく吹き飛ばす。',
  },
  emp_shockwave: {
    id: 'emp_shockwave',
    name: 'EMPショックウェーブ',
    code: 'EX-EMP',
    icon: '◎',
    accentColor: '#72e0ee',
    cooldown: 14.0,
    duration: 0,
    description: '半径32mへ高圧電磁パルスを放射。範囲内の敵機へダメージを与え、3.5秒間の射撃停止と減速を付与。',
  },
  tactical_overdrive: {
    id: 'tactical_overdrive',
    name: 'タクティカル・オーバードライブ',
    code: 'EX-DRIVE',
    icon: '▲',
    accentColor: '#9be885',
    cooldown: 18.0,
    duration: 7.0,
    description: '7秒間コアを過給。即時冷却・燃料補給に加え、機動速度+32%・連射+45%・発熱-60%・装填高速化。',
  },
};

export interface ComputedWalkerStats {
  weaponR: PartDefinition;
  weaponRSpec: WeaponSpec;
  weaponL: PartDefinition;
  weaponLSpec: WeaponSpec;
  shoulder: PartDefinition;
  shoulderSpec: ShoulderSpec;
  pack: PartDefinition;
  backpackSpec: BackpackSpec;
  head: PartDefinition;
  torso: PartDefinition;
  arms: PartDefinition;
  legs: PartDefinition;
  locomotion: LocomotionType;
  weight: number;
  speedMult: number;
  accelMult: number;
  fuelBurnMult: number;
  weightFuelMult: number;
  estimatedMinutes: number;
  dashCooldown: number;
  dashMult: number;
  dashCost: number;
  dashFuelBurn: number;
  jumpPower: number;
  flightThrust: number;
  flightFuelBurn: number;
  legArmorMult: number;
  armArmorMult: number;
  headArmorMult: number;
  torsoArmorMult: number;
  headDef: DefenseProfile;
  torsoDef: DefenseProfile;
  armDef: DefenseProfile;
  legDef: DefenseProfile;
  totalDef: DefenseProfile;
  headDefense: number;
  torsoDefense: number;
  armDefense: number;
  legDefense: number;
  totalDefense: number;
  damageMult: number;
  reloadMult: number;
  spreadMult: number;
  radarBonus: number;
  crtNoiseMult: number;
  toxicResist: number;
  maxFuel: number;
  ammoCapMult: number;
  coolingMult: number;
  rangedDamageMult: number;
  rangedRecoilMult: number;
  meleeDamageMult: number;
  meleeLungeMult: number;
  meleeCooldownMult: number;
  dashHeatMult: number;
  overheatLimit: number;
  overheatRecoveryMult: number;
  incomingDamageMult: number;
  skillCooldownMult: number;
  ordnanceCooldownMult: number;
  effectiveSkillCooldown: number;
  activeSkill: ActiveSkillSpec;
  activeSkillSource: string;
}

export interface SlotDescriptor {
  slot: PartSlot;
  label: string;
  shortLabel: string;
  category: PartCategory;
}

export const PART_SLOTS: SlotDescriptor[] = [
  { slot: 'weaponR', label: '右手武装 [LMB/F]', shortLabel: '右手', category: 'hand_weapon' },
  { slot: 'weaponL', label: '左手武装 [RMB/V]', shortLabel: '左手', category: 'hand_weapon' },
  { slot: 'shoulder', label: '肩部武装 [G]', shortLabel: '肩部', category: 'shoulder' },
  { slot: 'pack', label: 'バックパック [Q]', shortLabel: '背面', category: 'pack' },
  { slot: 'head', label: '頭部フレーム', shortLabel: '頭部', category: 'head' },
  { slot: 'torso', label: '胴体フレーム', shortLabel: '胴体', category: 'torso' },
  { slot: 'arms', label: '両腕フレーム', shortLabel: '両腕', category: 'arms' },
  { slot: 'legs', label: '脚部フレーム', shortLabel: '脚部', category: 'legs' },
];

export const SLOT_LABELS: Record<PartSlot, string> = Object.fromEntries(
  PART_SLOTS.map((s) => [s.slot, s.label])
) as Record<PartSlot, string>;

export const CATEGORY_LABELS: Record<PartCategory, string> = {
  hand_weapon: '手持ち武装',
  shoulder: '肩部武装',
  pack: 'バックパック',
  head: '頭部',
  torso: '胴体',
  arms: '両腕',
  legs: '脚部',
  salvage: '廃材・回収品',
};

export const LOCOMOTION_LABELS: Record<LocomotionType, string> = {
  biped: '二脚歩行',
  tank: 'キャタピラ走行',
  hover: 'ホバー滑走',
};

export function slotMatchesCategory(slot: PartSlot, cat: PartCategory): boolean {
  if (slot === 'weaponR' || slot === 'weaponL') return cat === 'hand_weapon';
  return slot === cat;
}

export const DEFAULT_EQUIPPED: EquippedLoadout = {
  weaponR: 'wpn_autocannon',
  weaponL: 'wpn_smg',
  shoulder: 'shd_cannon',
  pack: 'pack_smoke',
  head: 'head_std',
  torso: 'torso_std',
  arms: 'arm_std',
  legs: 'leg_std',
};

export const DEFAULT_INVENTORY: Record<string, number> = {
  wpn_autocannon: 1,
  wpn_smg: 1,
  shd_cannon: 1,
  pack_smoke: 1,
  head_std: 1,
  torso_std: 1,
  arm_std: 1,
  leg_std: 1,
  salvage_servo: 1,
};

// Extensible data-driven parts registry
const PART_REGISTRY = new Map<string, PartDefinition>();

export function registerPart(def: PartDefinition): void {
  PART_REGISTRY.set(def.id, def);
}

export function registerParts(defs: PartDefinition[]): void {
  for (const d of defs) registerPart(d);
}

export function getAllParts(): PartDefinition[] {
  return Array.from(PART_REGISTRY.values());
}

export function getPartById(id: string): PartDefinition | undefined {
  return PART_REGISTRY.get(id);
}

export function getShopParts(): PartDefinition[] {
  return getAllParts().filter((p) => p.buyPrice > 0);
}

export function getPartsByCategory(cat: PartCategory): PartDefinition[] {
  return getAllParts().filter((p) => p.category === cat);
}

export function getPartsForSlot(slot: PartSlot): PartDefinition[] {
  return getAllParts().filter((p) => slotMatchesCategory(slot, p.category));
}

// --- INITIAL DATA CATALOG ---
registerParts([
  // === HANDHELD WEAPONS (Right Hand OR Left Hand) ===
  {
    id: 'wpn_autocannon',
    name: '30mm 機関砲「ハウンド」',
    category: 'hand_weapon',
    buyPrice: 300,
    sellPrice: 150,
    description: '標準配備の汎用実弾機関砲。扱いやすい連射性能と安定した弾道を持つ。両手装備可。',
    statsSummary: '【実弾】威力26 / 連射:中 / 弾倉30 / バランス型',
    weaponSpec: {
      damage: 26,
      damageType: 'ballistic',
      fireInterval: 0.16,
      magSize: 30,
      reserveAmmo: 120,
      pellets: 1,
      spread: 0.014,
      projectileSpeed: 158,
      projectileLife: 1.6,
      projectileColor: 0xffd27a,
      projectileScale: 1.0,
      heatPerShot: 1.1,
      reloadTime: 1.6,
      splashRadius: 0,
      recoil: 1.0,
      sound: 'autocannon',
      visualKind: 'autocannon',
      gravity: 5.0,
      drag: 0,
      accel: 0,
    },
  },
  {
    id: 'wpn_smg',
    name: '連装マシンピストル「ラットラー」',
    category: 'hand_weapon',
    buyPrice: 420,
    sellPrice: 230,
    description: '近中距離向けの高速連射実弾サブ火器。低発熱・高速装填で左手の牽制にも最適。',
    statsSummary: '【実弾】威力15 / 連射:極速 / 弾倉48 / 高速装填',
    weaponSpec: {
      damage: 15,
      damageType: 'ballistic',
      fireInterval: 0.085,
      magSize: 48,
      reserveAmmo: 192,
      pellets: 1,
      spread: 0.026,
      projectileSpeed: 152,
      projectileLife: 1.2,
      projectileColor: 0xffe88c,
      projectileScale: 0.78,
      heatPerShot: 0.52,
      reloadTime: 1.15,
      splashRadius: 0,
      recoil: 0.65,
      sound: 'smg',
      visualKind: 'smg',
      gravity: 2.6,
      drag: 0.15,
      accel: 0,
    },
  },
  {
    id: 'wpn_shotgun',
    name: '散弾スラグ砲「スクラップバスター」',
    category: 'hand_weapon',
    buyPrice: 650,
    sellPrice: 360,
    description: '8発のタングステン散弾を扇状に同時発射。減速と落下を伴う近距離制圧兵器。',
    statsSummary: '【実弾】威力14×8 / 扇状散弾 / 弾倉8 / 近接制圧',
    weaponSpec: {
      damage: 14,
      damageType: 'ballistic',
      fireInterval: 0.62,
      magSize: 8,
      reserveAmmo: 40,
      pellets: 8,
      spread: 0.145,
      projectileSpeed: 115,
      projectileLife: 0.54,
      projectileColor: 0xffae52,
      projectileScale: 0.85,
      heatPerShot: 10.5,
      reloadTime: 1.8,
      splashRadius: 0,
      recoil: 1.75,
      sound: 'shotgun',
      visualKind: 'shotgun',
      gravity: 9.5,
      drag: 1.85,
      accel: 0,
    },
  },
  {
    id: 'wpn_sniper',
    name: '対戦車ライフル「ロングスパイク」',
    category: 'hand_weapon',
    buyPrice: 850,
    sellPrice: 470,
    description: '超高初速の徹甲実弾を放つ長距離狙撃砲。白煙の弾道痕を残し装甲を貫通する。',
    statsSummary: '【実弾】威力78 / 超高初速・直線 / 弾倉6 / 徹甲貫通',
    weaponSpec: {
      damage: 78,
      damageType: 'ballistic',
      fireInterval: 0.84,
      magSize: 6,
      reserveAmmo: 30,
      pellets: 1,
      spread: 0.004,
      projectileSpeed: 245,
      projectileLife: 1.8,
      projectileColor: 0xd8f6ff,
      projectileScale: 1.2,
      heatPerShot: 13.5,
      reloadTime: 2.0,
      splashRadius: 0,
      recoil: 1.9,
      sound: 'sniper',
      visualKind: 'sniper',
      gravity: 0.6,
      drag: 0,
      accel: 0,
    },
  },
  {
    id: 'wpn_laser',
    name: '工業用レーザー砲「アークカッター」',
    category: 'hand_weapon',
    buyPrice: 880,
    sellPrice: 490,
    description: '収束光線を照射するエネルギー火器。落下ゼロの直線弾道で重装甲ウォーカーを焼き切る。',
    statsSummary: '【レーザー】威力36 / 無落下ビーム / 弾倉18 / 重装甲特効',
    weaponSpec: {
      damage: 36,
      damageType: 'laser',
      fireInterval: 0.28,
      magSize: 18,
      reserveAmmo: 90,
      pellets: 1,
      spread: 0.006,
      projectileSpeed: 280,
      projectileLife: 1.4,
      projectileColor: 0x4bffc4,
      projectileScale: 1.15,
      heatPerShot: 2.8,
      reloadTime: 1.75,
      splashRadius: 0,
      recoil: 0.45,
      sound: 'laser',
      visualKind: 'laser',
      gravity: 0,
      drag: 0,
      accel: 0,
    },
  },
  {
    id: 'wpn_heavy_mg',
    name: '重ガトリング砲「アイアンストーム」',
    category: 'hand_weapon',
    buyPrice: 980,
    sellPrice: 540,
    description: '大容量ドラム弾倉を備えた回転式重実弾機関砲。曳光弾の豪雨で敵を制圧する。',
    statsSummary: '【実弾】威力22 / 連射:高速 / 弾倉60 / 重火力',
    weaponSpec: {
      damage: 22,
      damageType: 'ballistic',
      fireInterval: 0.105,
      magSize: 60,
      reserveAmmo: 240,
      pellets: 1,
      spread: 0.024,
      projectileSpeed: 168,
      projectileLife: 1.55,
      projectileColor: 0xffb84d,
      projectileScale: 1.05,
      heatPerShot: 0.95,
      reloadTime: 2.15,
      splashRadius: 0,
      recoil: 1.15,
      sound: 'gatling',
      visualKind: 'gatling',
      gravity: 5.5,
      drag: 0,
      accel: 0,
    },
  },
  {
    id: 'wpn_rocket',
    name: '多連装ロケット砲「ボイラー」',
    category: 'hand_weapon',
    buyPrice: 1100,
    sellPrice: 600,
    description: '噴射加速しながら飛翔し広範囲爆風を生む爆発系ロケット弾。密集した敵に絶大な威力。',
    statsSummary: '【爆発】威力84 / 噴射加速・爆風9.5m / 弾倉4 / 範囲攻撃',
    weaponSpec: {
      damage: 84,
      damageType: 'explosive',
      fireInterval: 1.12,
      magSize: 4,
      reserveAmmo: 16,
      pellets: 1,
      spread: 0.024,
      projectileSpeed: 62,
      projectileLife: 2.4,
      projectileColor: 0xff6633,
      projectileScale: 1.75,
      heatPerShot: 20.0,
      reloadTime: 2.3,
      splashRadius: 9.5,
      blastRadius: 9.5,
      recoil: 2.1,
      sound: 'rocket',
      visualKind: 'rocket',
      gravity: 4.0,
      drag: 0,
      accel: 58,
    },
  },
  {
    id: 'wpn_plasma',
    name: '荷電プラズマ砲「アークフレア」',
    category: 'hand_weapon',
    buyPrice: 1020,
    sellPrice: 560,
    description: '高熱プラズマ球を射出するエネルギー重砲。着弾時に電磁衝撃波と周囲プラズマ爆発を発生。',
    statsSummary: '【レーザー】威力56 / プラズマ爆風5.4m / 弾倉10 / 対重装甲',
    weaponSpec: {
      damage: 56,
      damageType: 'laser',
      fireInterval: 0.56,
      magSize: 10,
      reserveAmmo: 50,
      pellets: 1,
      spread: 0.018,
      projectileSpeed: 92,
      projectileLife: 2.0,
      projectileColor: 0xc05cff,
      projectileScale: 1.45,
      heatPerShot: 11.5,
      reloadTime: 1.95,
      splashRadius: 5.4,
      blastRadius: 5.4,
      recoil: 1.35,
      sound: 'plasma',
      visualKind: 'plasma',
      gravity: 0.9,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 11 },
  },
  {
    id: 'wpn_flamer',
    name: '工業用火炎放射器「スラグバーナー」',
    category: 'hand_weapon',
    buyPrice: 680,
    sellPrice: 375,
    description: '高圧ゲル燃料を連続噴射する近接制圧火器。燃え広がる炎弾が近距離の敵を焼き尽くす。',
    statsSummary: '【爆発】威力13×2 / 炎爆風3.2m・連続噴射 / 弾倉44 / 近接制圧',
    weaponSpec: {
      damage: 13,
      damageType: 'explosive',
      fireInterval: 0.08,
      magSize: 44,
      reserveAmmo: 176,
      pellets: 2,
      spread: 0.095,
      projectileSpeed: 64,
      projectileLife: 0.56,
      projectileColor: 0xff7b24,
      projectileScale: 1.3,
      heatPerShot: 0.65,
      reloadTime: 1.7,
      splashRadius: 3.2,
      blastRadius: 3.2,
      recoil: 0.35,
      sound: 'flame',
      visualKind: 'flame',
      gravity: -2.4,
      drag: 1.65,
      accel: 0,
    },
    modifiers: { weight: 9 },
  },
  {
    id: 'wpn_grenade',
    name: '曲射グレネード砲「モルタル」',
    category: 'hand_weapon',
    buyPrice: 920,
    sellPrice: 510,
    description: '高弾道の榴弾を放つ戦術擲弾砲。遮蔽物越しに広範囲の爆風と破片を浴びせる。',
    statsSummary: '【爆発】威力72 / 曲射放物線・爆風8.6m / 弾倉6 / 遮蔽越え',
    weaponSpec: {
      damage: 72,
      damageType: 'explosive',
      fireInterval: 0.92,
      magSize: 6,
      reserveAmmo: 24,
      pellets: 1,
      spread: 0.032,
      projectileSpeed: 68,
      projectileLife: 2.4,
      projectileColor: 0xff9436,
      projectileScale: 1.35,
      heatPerShot: 14.0,
      reloadTime: 2.05,
      splashRadius: 8.6,
      blastRadius: 8.6,
      recoil: 1.65,
      sound: 'grenade',
      visualKind: 'grenade',
      gravity: 26.0,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 11 },
  },
  {
    id: 'wpn_pulse_rifle',
    name: '連射パルスレーザー「スパークランス」',
    category: 'hand_weapon',
    buyPrice: 780,
    sellPrice: 430,
    description: '2発同時照射の軽量パルス火器。無落下弾道と軽快な連射で機動戦と中距離戦に最適。',
    statsSummary: '【レーザー】威力17×2 / 無落下高速連射 / 弾倉32 / 軽量',
    weaponSpec: {
      damage: 17,
      damageType: 'laser',
      fireInterval: 0.145,
      magSize: 32,
      reserveAmmo: 128,
      pellets: 2,
      spread: 0.014,
      projectileSpeed: 255,
      projectileLife: 1.25,
      projectileColor: 0x38ffde,
      projectileScale: 0.92,
      heatPerShot: 1.15,
      reloadTime: 1.4,
      splashRadius: 0,
      recoil: 0.4,
      sound: 'pulse',
      visualKind: 'pulse',
      gravity: 0,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 7 },
  },
  {
    id: 'wpn_pile_cannon',
    name: '重徹甲スラグ砲「パイルハンマー」',
    category: 'hand_weapon',
    buyPrice: 1080,
    sellPrice: 590,
    description: '赤熱したタングステン杭弾を超高圧射出する決戦用実弾砲。重装甲正面すら貫徹する。',
    statsSummary: '【実弾】威力105 / 正面装甲貫徹・爆風2.4m / 弾倉5 / 重撃',
    weaponSpec: {
      damage: 105,
      damageType: 'ballistic',
      fireInterval: 1.05,
      magSize: 5,
      reserveAmmo: 25,
      pellets: 1,
      spread: 0.012,
      projectileSpeed: 210,
      projectileLife: 1.4,
      projectileColor: 0xffb347,
      projectileScale: 1.45,
      heatPerShot: 17.5,
      reloadTime: 2.15,
      splashRadius: 2.4,
      blastRadius: 2.4,
      recoil: 2.0,
      sound: 'rail',
      visualKind: 'heavy_slug',
      gravity: 2.4,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 13 },
  },
  {
    id: 'wpn_pilebunker',
    name: '電磁パイルバンカー「貫鉄杭」',
    category: 'hand_weapon',
    buyPrice: 740,
    sellPrice: 405,
    description: '高圧電磁射出で鋼鉄杭を叩き込む近接刺突兵器。踏み込み突撃で重装甲を一撃貫通する。',
    statsSummary: '【刺突・近接】威力145 / 射程10.5m / 踏み込み突撃 / 弾薬無制限',
    weaponSpec: {
      damage: 145,
      damageType: 'piercing',
      fireInterval: 0.78,
      magSize: 99,
      reserveAmmo: 99,
      pellets: 1,
      spread: 0,
      projectileSpeed: 0,
      projectileLife: 0.25,
      projectileColor: 0xffe484,
      projectileScale: 1.4,
      heatPerShot: 12,
      reloadTime: 0.5,
      splashRadius: 0,
      recoil: 2.0,
      sound: 'melee_pierce',
      visualKind: 'heavy_slug',
      gravity: 0,
      drag: 0,
      accel: 0,
      isMelee: true,
      meleeRange: 11.0,
      meleeArc: 0.75,
      meleeLunge: 15,
    },
    modifiers: { weight: 11 },
  },
  {
    id: 'wpn_heat_blade',
    name: '高周波ヒートブレード「熔断刃」',
    category: 'hand_weapon',
    buyPrice: 680,
    sellPrice: 375,
    description: '赤熱した超振動ブレードで広範囲を薙ぎ払う近接刺突刀。軽快な連撃と広い斬撃範囲を持つ。',
    statsSummary: '【刺突・近接】威力96 / 広角斬撃11.5m / 連撃速 / 弾薬無制限',
    weaponSpec: {
      damage: 96,
      damageType: 'piercing',
      fireInterval: 0.48,
      magSize: 99,
      reserveAmmo: 99,
      pellets: 1,
      spread: 0,
      projectileSpeed: 0,
      projectileLife: 0.22,
      projectileColor: 0xff6b35,
      projectileScale: 1.3,
      heatPerShot: 8,
      reloadTime: 0.5,
      splashRadius: 0,
      recoil: 1.4,
      sound: 'melee_pierce',
      visualKind: 'laser',
      gravity: 0,
      drag: 0,
      accel: 0,
      isMelee: true,
      meleeRange: 11.5,
      meleeArc: 1.25,
      meleeLunge: 12,
    },
    modifiers: { weight: 8 },
  },
  {
    id: 'wpn_impact_hammer',
    name: '油圧破砕ハンマー「クラッシャー」',
    category: 'hand_weapon',
    buyPrice: 820,
    sellPrice: 450,
    description: '超質量の工業用破砕槌を叩きつけ周囲へ衝撃波を放つ近接打撃兵器。敵機を大きく弾き飛ばす。',
    statsSummary: '【打撃・近接】威力138 / 衝撃波7.5m / ノックバック大 / 弾薬無制限',
    weaponSpec: {
      damage: 138,
      damageType: 'blunt',
      fireInterval: 0.86,
      magSize: 99,
      reserveAmmo: 99,
      pellets: 1,
      spread: 0,
      projectileSpeed: 0,
      projectileLife: 0.28,
      projectileColor: 0xffb347,
      projectileScale: 1.6,
      heatPerShot: 14,
      reloadTime: 0.5,
      splashRadius: 7.5,
      blastRadius: 7.5,
      recoil: 2.0,
      sound: 'melee_blunt',
      visualKind: 'heavy_cannon',
      gravity: 0,
      drag: 0,
      accel: 0,
      isMelee: true,
      meleeRange: 10.5,
      meleeArc: 1.15,
      meleeLunge: 10,
    },
    modifiers: { weight: 14 },
  },
  {
    id: 'wpn_power_knuckle',
    name: '強化衝撃ナックル「アイアンフィスト」',
    category: 'hand_weapon',
    buyPrice: 540,
    sellPrice: 295,
    description: '油圧ピストン内蔵の軽量格闘ナックル。高速の連続打撃で敵の体勢を崩し続ける。',
    statsSummary: '【打撃・近接】威力82 / 高速連打・軽量7t / 衝撃波4.2m / 弾薬無制限',
    weaponSpec: {
      damage: 82,
      damageType: 'blunt',
      fireInterval: 0.36,
      magSize: 99,
      reserveAmmo: 99,
      pellets: 1,
      spread: 0,
      projectileSpeed: 0,
      projectileLife: 0.2,
      projectileColor: 0xd99b43,
      projectileScale: 1.2,
      heatPerShot: 6,
      reloadTime: 0.5,
      splashRadius: 4.2,
      blastRadius: 4.2,
      recoil: 1.3,
      sound: 'melee_blunt',
      visualKind: 'heavy_cannon',
      gravity: 0,
      drag: 0,
      accel: 0,
      isMelee: true,
      meleeRange: 9.5,
      meleeArc: 1.0,
      meleeLunge: 13,
    },
    modifiers: { weight: 7 },
  },
  {
    id: 'wpn_laser_blade',
    name: '高周波レーザーブレード「アークエッジ」',
    category: 'hand_weapon',
    buyPrice: 860,
    sellPrice: 470,
    description: '高密度収束プラズマ刃を形成する近接エネルギー刀。広い斬撃弧と極高出力のレーザー切断力で重装甲を一閃する。',
    statsSummary: '【レーザー・近接】威力128 / 広角斬撃12.5m・衝撃波3.8m / 弾薬無制限',
    weaponSpec: {
      damage: 128,
      damageType: 'laser',
      fireInterval: 0.44,
      magSize: 99,
      reserveAmmo: 99,
      pellets: 1,
      spread: 0,
      projectileSpeed: 0,
      projectileLife: 0.26,
      projectileColor: 0x38f6ff,
      projectileScale: 1.5,
      heatPerShot: 9.5,
      reloadTime: 0.5,
      splashRadius: 3.8,
      blastRadius: 3.8,
      recoil: 1.45,
      sound: 'laser_blade',
      visualKind: 'laser',
      gravity: 0,
      drag: 0,
      accel: 0,
      isMelee: true,
      meleeRange: 12.5,
      meleeArc: 1.45,
      meleeLunge: 14.5,
    },
    modifiers: { weight: 8 },
  },
  {
    id: 'wpn_twin_laser',
    name: '連装高出力レーザー砲「ツインアーク」',
    category: 'hand_weapon',
    buyPrice: 1040,
    sellPrice: 570,
    description: '上下二連の収束光線を同時照射する中距離レーザー火器。無落下弾道で敵重装甲機の正面を確実に焼き抜く。',
    statsSummary: '【レーザー】威力29×2 / 無落下二連ビーム / 弾倉20 / 対重装甲',
    weaponSpec: {
      damage: 29,
      damageType: 'laser',
      fireInterval: 0.34,
      magSize: 20,
      reserveAmmo: 100,
      pellets: 2,
      spread: 0.008,
      projectileSpeed: 285,
      projectileLife: 1.5,
      projectileColor: 0x52c8ff,
      projectileScale: 1.22,
      heatPerShot: 3.6,
      reloadTime: 1.85,
      splashRadius: 0,
      recoil: 0.6,
      sound: 'laser',
      visualKind: 'laser',
      gravity: 0,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 11 },
  },
  {
    id: 'wpn_heavy_railgun',
    name: '携帯電磁レールガン「ボルトスピア」',
    category: 'hand_weapon',
    buyPrice: 1180,
    sellPrice: 650,
    description: '手持ちサイズに凝縮した超電磁加速砲。衝撃輪を伴う超高速徹甲弾が遠距離から装甲を貫通する。',
    statsSummary: '【刺突】威力94 / 超高速電磁弾・爆風2.6m / 弾倉6 / 装甲貫通',
    weaponSpec: {
      damage: 94,
      damageType: 'piercing',
      fireInterval: 0.92,
      magSize: 6,
      reserveAmmo: 30,
      pellets: 1,
      spread: 0.005,
      projectileSpeed: 295,
      projectileLife: 1.6,
      projectileColor: 0x7ef7ff,
      projectileScale: 1.4,
      heatPerShot: 16.5,
      reloadTime: 2.1,
      splashRadius: 2.6,
      blastRadius: 2.6,
      recoil: 1.95,
      sound: 'rail',
      visualKind: 'rail',
      gravity: 0,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 13 },
  },

  // === EXPANDED HAND WEAPONS: SHOTGUNS, HAND MISSILES, SCATTER/BARRAGE ===
  {
    id: 'wpn_assault_shotgun',
    name: '連射式アサルトショットガン「ラピッド・スキャッター」',
    category: 'hand_weapon',
    buyPrice: 820,
    sellPrice: 450,
    description: '大型ドラム弾倉を備えたフルオート散弾銃。6発ペレットを高速連射し、近〜中距離の乱戦を制圧する。',
    statsSummary: '【実弾】威力11×6 / 連射式散弾 / 弾倉16 / 近〜中距離制圧',
    weaponSpec: {
      damage: 11,
      damageType: 'ballistic',
      fireInterval: 0.30,
      magSize: 16,
      reserveAmmo: 80,
      pellets: 6,
      spread: 0.13,
      projectileSpeed: 124,
      projectileLife: 0.62,
      projectileColor: 0xffbe5c,
      projectileScale: 0.84,
      heatPerShot: 5.8,
      reloadTime: 1.85,
      splashRadius: 0,
      recoil: 1.35,
      sound: 'shotgun',
      visualKind: 'shotgun',
      gravity: 7.5,
      drag: 1.45,
      accel: 0,
    },
    modifiers: { weight: 10 },
  },
  {
    id: 'wpn_heavy_scatter',
    name: '重散弾砲「サンダー・バックショット」',
    category: 'hand_weapon',
    buyPrice: 1060,
    sellPrice: 580,
    description: '大口径二連砲身から12発の重散弾を一斉噴射する近接決戦散弾砲。至近距離では重装甲すら粉砕する。',
    statsSummary: '【実弾】威力15×12 / 極厚散弾壁 / 弾倉6 / 近距離決戦',
    weaponSpec: {
      damage: 15,
      damageType: 'ballistic',
      fireInterval: 0.92,
      magSize: 6,
      reserveAmmo: 30,
      pellets: 12,
      spread: 0.175,
      projectileSpeed: 118,
      projectileLife: 0.58,
      projectileColor: 0xff9438,
      projectileScale: 0.94,
      heatPerShot: 14.5,
      reloadTime: 2.05,
      splashRadius: 0,
      recoil: 2.15,
      sound: 'shotgun',
      visualKind: 'shotgun',
      gravity: 10.0,
      drag: 1.9,
      accel: 0,
    },
    modifiers: { weight: 13 },
  },
  {
    id: 'wpn_laser_shotgun',
    name: '収束レーザーショットガン「プリズム・バースト」',
    category: 'hand_weapon',
    buyPrice: 1120,
    sellPrice: 615,
    description: '多面体分光プリズムから7条のレーザーを扇状に同時照射。無落下・高貫通の近〜中距離エネルギー散弾砲。',
    statsSummary: '【レーザー】威力16×7 / 扇状7連レーザー / 弾倉10 / 対重装甲',
    weaponSpec: {
      damage: 16,
      damageType: 'laser',
      fireInterval: 0.56,
      magSize: 10,
      reserveAmmo: 50,
      pellets: 7,
      spread: 0.125,
      projectileSpeed: 250,
      projectileLife: 0.42,
      projectileColor: 0x3ef2ff,
      projectileScale: 0.95,
      heatPerShot: 9.5,
      reloadTime: 1.8,
      splashRadius: 0,
      recoil: 0.85,
      sound: 'laser',
      visualKind: 'laser',
      gravity: 0,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 10 },
  },
  {
    id: 'wpn_hand_missile',
    name: '携帯誘導ハンドミサイル「シーカー・ポッド」',
    category: 'hand_weapon',
    buyPrice: 960,
    sellPrice: 530,
    description: '左右どちらの手にも装備可能な2連装誘導ミサイルランチャー。ロック追尾と広い爆風で中距離戦を支配する。',
    statsSummary: '【爆発】追尾威力42×2 / 爆風6.2m / 弾倉6 / 両手装備可',
    weaponSpec: {
      damage: 42,
      damageType: 'explosive',
      fireInterval: 0.95,
      magSize: 6,
      reserveAmmo: 24,
      pellets: 2,
      spread: 0.08,
      projectileSpeed: 58,
      projectileLife: 3.2,
      projectileColor: 0xff8438,
      projectileScale: 1.3,
      heatPerShot: 13.0,
      reloadTime: 2.15,
      splashRadius: 6.2,
      blastRadius: 6.2,
      recoil: 1.45,
      sound: 'missile',
      visualKind: 'missile',
      gravity: 1.8,
      drag: 0,
      accel: 44,
      homing: true,
    },
    modifiers: { weight: 11 },
  },
  {
    id: 'wpn_heavy_hand_missile',
    name: '重携帯ミサイルランチャー「ジャベリン・ハンマー」',
    category: 'hand_weapon',
    buyPrice: 1280,
    sellPrice: 705,
    description: '大型高威力弾頭を1発ずつ撃ち出す重ハンドミサイル。緩やかな誘導と圧倒的な超広域爆風で敵陣を吹き飛ばす。',
    statsSummary: '【爆発】追尾威力112 / 超広域爆風10.5m / 弾倉3 / 重弾頭',
    weaponSpec: {
      damage: 112,
      damageType: 'explosive',
      fireInterval: 1.35,
      magSize: 3,
      reserveAmmo: 15,
      pellets: 1,
      spread: 0.018,
      projectileSpeed: 54,
      projectileLife: 3.4,
      projectileColor: 0xff5a28,
      projectileScale: 1.85,
      heatPerShot: 21.0,
      reloadTime: 2.45,
      splashRadius: 10.5,
      blastRadius: 10.5,
      recoil: 2.1,
      sound: 'missile',
      visualKind: 'missile',
      gravity: 1.4,
      drag: 0,
      accel: 52,
      homing: true,
    },
    modifiers: { weight: 14 },
  },
  {
    id: 'wpn_micro_hand_missile',
    name: '携帯4連マイクロミサイル「ワスプ・ハンド」',
    category: 'hand_weapon',
    buyPrice: 1080,
    sellPrice: 595,
    description: '軽量ポッドから4発の追尾マイクロミサイルを一斉放出。左手装備や両手ミサイル弾幕にも最適な携帯式火器。',
    statsSummary: '【爆発】追尾威力24×4 / 爆風5.2m / 弾倉6 / 軽量9t',
    weaponSpec: {
      damage: 24,
      damageType: 'explosive',
      fireInterval: 1.05,
      magSize: 6,
      reserveAmmo: 24,
      pellets: 4,
      spread: 0.14,
      projectileSpeed: 52,
      projectileLife: 3.1,
      projectileColor: 0xffa642,
      projectileScale: 1.05,
      heatPerShot: 14.5,
      reloadTime: 2.1,
      splashRadius: 5.2,
      blastRadius: 5.2,
      recoil: 1.3,
      sound: 'missile',
      visualKind: 'missile',
      gravity: 1.5,
      drag: 0,
      accel: 48,
      homing: true,
    },
    modifiers: { weight: 9 },
  },
  {
    id: 'wpn_cluster_bomblet',
    name: 'クラスター子弾ばらまき砲「スキャッター・ボム」',
    category: 'hand_weapon',
    buyPrice: 1040,
    sellPrice: 570,
    description: '5発の小型曲射爆弾を広範囲へ一気にばら撒く面制圧ランチャー。着弾地点一帯を連続爆風で覆い尽くす。',
    statsSummary: '【爆発】威力30×5ばらまき / 爆風5.8m / 弾倉6 / 広域面制圧',
    weaponSpec: {
      damage: 30,
      damageType: 'explosive',
      fireInterval: 1.08,
      magSize: 6,
      reserveAmmo: 24,
      pellets: 5,
      spread: 0.22,
      projectileSpeed: 64,
      projectileLife: 2.5,
      projectileColor: 0xff9838,
      projectileScale: 1.15,
      heatPerShot: 15.5,
      reloadTime: 2.15,
      splashRadius: 5.8,
      blastRadius: 5.8,
      recoil: 1.6,
      sound: 'grenade',
      visualKind: 'grenade',
      gravity: 23.0,
      drag: 0,
      accel: 0,
    },
    modifiers: { weight: 11 },
  },
  {
    id: 'wpn_flechette_spreader',
    name: '広域フレシェットばらまき砲「ヘイル・ニードル」',
    category: 'hand_weapon',
    buyPrice: 980,
    sellPrice: 540,
    description: '5本の徹甲フレシェット針弾を高速連射でばら撒く制圧砲。広角の針弾幕で機動目標の回避を許さない。',
    statsSummary: '【刺突】威力13×5連射ばらまき / 弾倉24 / 広角高速弾幕',
    weaponSpec: {
      damage: 13,
      damageType: 'piercing',
      fireInterval: 0.22,
      magSize: 24,
      reserveAmmo: 120,
      pellets: 5,
      spread: 0.16,
      projectileSpeed: 168,
      projectileLife: 1.05,
      projectileColor: 0xd8f0ff,
      projectileScale: 0.88,
      heatPerShot: 2.6,
      reloadTime: 1.85,
      splashRadius: 0,
      recoil: 0.95,
      sound: 'gatling',
      visualKind: 'shotgun',
      gravity: 3.5,
      drag: 0.35,
      accel: 0,
    },
    modifiers: { weight: 10 },
  },

  // === SHOULDER WEAPONS [G] ===
  {
    id: 'shd_cannon',
    name: '肩部35mm速射キャノン',
    category: 'shoulder',
    buyPrice: 360,
    sellPrice: 180,
    description: '肩部ハードポイント搭載の実弾直撃砲。手持ち武器の装填中でも追撃可能。',
    statsSummary: '【実弾】[G] 威力44 / 爆風2.8m / 18発 / 冷却2.0秒',
    shoulderSpec: {
      kind: 'cannon',
      damageType: 'ballistic',
      maxCharges: 18,
      cooldown: 2.0,
      damage: 44,
      salvoCount: 1,
      projectileSpeed: 170,
      projectileColor: 0xffd27a,
      projectileScale: 1.35,
      splashRadius: 2.8,
      blastRadius: 2.8,
      homing: false,
      heat: 10,
      sound: 'autocannon',
      visualKind: 'autocannon',
      gravity: 4.5,
      accel: 0,
    },
  },
  {
    id: 'shd_missile',
    name: '肩部4連装マイクロミサイル',
    category: 'shoulder',
    buyPrice: 680,
    sellPrice: 370,
    description: '高弾道で弧を描き敵機を自動追尾する爆発系マイクロミサイルを4発一斉発射。',
    statsSummary: '【爆発】[G] 威力28×4誘導 / 8斉射 / 曲射爆風5.8m',
    shoulderSpec: {
      kind: 'missile',
      damageType: 'explosive',
      maxCharges: 8,
      cooldown: 4.2,
      damage: 28,
      salvoCount: 4,
      projectileSpeed: 64,
      projectileColor: 0xff7b42,
      projectileScale: 1.35,
      splashRadius: 5.8,
      blastRadius: 5.8,
      homing: true,
      heat: 16,
      sound: 'missile',
      visualKind: 'missile',
      gravity: 2.2,
      accel: 36,
    },
  },
  {
    id: 'shd_flare',
    name: '肩部チャフ・閃光弾ポッド',
    category: 'shoulder',
    buyPrice: 520,
    sellPrice: 280,
    description: '周囲にチャフ煙幕と閃光を放ち、敵の索敵と警戒を一時解除して離脱を助ける。',
    statsSummary: '[G] 煙幕＋敵撹乱 / 6発 / 冷却5.5秒',
    shoulderSpec: {
      kind: 'flare',
      damageType: 'explosive',
      maxCharges: 6,
      cooldown: 5.5,
      damage: 0,
      salvoCount: 1,
      projectileSpeed: 0,
      projectileColor: 0xd9e2cc,
      projectileScale: 1.0,
      splashRadius: 16,
      homing: false,
      heat: 6,
      sound: 'smoke',
      visualKind: 'autocannon',
      gravity: 0,
      accel: 0,
    },
  },
  {
    id: 'shd_rail',
    name: '肩部電磁レールキャノン「スレッジ」',
    category: 'shoulder',
    buyPrice: 960,
    sellPrice: 530,
    description: '超高速の荷電レーザー電磁弾を放つ肩部重砲。衝撃輪を伴う無落下光条で装甲を貫く。',
    statsSummary: '【レーザー】[G] 威力95 / 爆風3.4m / 10発 / 無落下電磁ビーム',
    shoulderSpec: {
      kind: 'rail',
      damageType: 'laser',
      maxCharges: 10,
      cooldown: 3.6,
      damage: 95,
      salvoCount: 1,
      projectileSpeed: 305,
      projectileColor: 0x67f0ff,
      projectileScale: 1.5,
      splashRadius: 3.4,
      blastRadius: 3.4,
      homing: false,
      heat: 22,
      sound: 'rail',
      visualKind: 'rail',
      gravity: 0,
      accel: 0,
    },
  },
  {
    id: 'shd_plasma_cannon',
    name: '肩部プラズマキャノン「ノヴァ」',
    category: 'shoulder',
    buyPrice: 1060,
    sellPrice: 580,
    description: '巨大な不安定プラズマ球を投射する肩部決戦砲。着弾地点一帯を高熱エネルギー波で焼却。',
    statsSummary: '【レーザー】[G] 威力84 / 8発 / プラズマ爆風8.2m',
    shoulderSpec: {
      kind: 'cannon',
      damageType: 'laser',
      maxCharges: 8,
      cooldown: 4.0,
      damage: 84,
      salvoCount: 1,
      projectileSpeed: 100,
      projectileColor: 0xd966ff,
      projectileScale: 2.0,
      splashRadius: 8.2,
      blastRadius: 8.2,
      homing: false,
      heat: 20,
      sound: 'plasma',
      visualKind: 'plasma',
      gravity: 0.65,
      accel: 0,
    },
    modifiers: { weight: 14 },
  },
  {
    id: 'shd_cluster',
    name: '肩部クラスター榴弾ポッド「ハイル」',
    category: 'shoulder',
    buyPrice: 820,
    sellPrice: 450,
    description: '5発の曲射クラスター榴弾を扇状にばら撒き、密集した敵歩兵や中量機を一掃する。',
    statsSummary: '【爆発】[G] 威力32×5拡散 / 9斉射 / 広域爆風5.8m',
    shoulderSpec: {
      kind: 'missile',
      damageType: 'explosive',
      maxCharges: 9,
      cooldown: 4.5,
      damage: 32,
      salvoCount: 5,
      projectileSpeed: 66,
      projectileColor: 0xff8c38,
      projectileScale: 1.25,
      splashRadius: 5.8,
      blastRadius: 5.8,
      homing: false,
      heat: 17,
      sound: 'grenade',
      visualKind: 'grenade',
      gravity: 22.0,
      accel: 0,
    },
    modifiers: { weight: 13 },
  },
  {
    id: 'shd_carpet_bomber',
    name: '肩部広域ばらまきポッド「カーペット・レイン」',
    category: 'shoulder',
    buyPrice: 1180,
    sellPrice: 650,
    description: '9発のクラスター子爆弾を絨毯爆撃のように広域ばら撒きする肩部飽和ポッド。敵編隊をまとめて吹き飛ばす。',
    statsSummary: '【爆発】[G] 威力30×9ばらまき / 8斉射 / 広域爆風6.4m',
    shoulderSpec: {
      kind: 'missile',
      damageType: 'explosive',
      maxCharges: 8,
      cooldown: 4.8,
      damage: 30,
      salvoCount: 9,
      projectileSpeed: 68,
      projectileColor: 0xff7e30,
      projectileScale: 1.2,
      splashRadius: 6.4,
      blastRadius: 6.4,
      homing: false,
      heat: 18,
      sound: 'grenade',
      visualKind: 'grenade',
      gravity: 21.0,
      accel: 0,
    },
    modifiers: { weight: 14 },
  },
  {
    id: 'shd_beam_lance',
    name: '肩部収束ビーム砲「サンダーボルト」',
    category: 'shoulder',
    buyPrice: 1220,
    sellPrice: 670,
    description: '極太の高出力エネルギー光条を一閃する最強クラスの肩部ビーム砲。重装甲を蒸発させる。',
    statsSummary: '【レーザー】[G] 威力118 / 爆風4.2m / 8発 / 極太収束ビーム貫通',
    shoulderSpec: {
      kind: 'rail',
      damageType: 'laser',
      maxCharges: 8,
      cooldown: 4.6,
      damage: 118,
      salvoCount: 1,
      projectileSpeed: 330,
      projectileColor: 0xffe066,
      projectileScale: 1.85,
      splashRadius: 4.2,
      blastRadius: 4.2,
      homing: false,
      heat: 26,
      sound: 'beam',
      visualKind: 'beam',
      gravity: 0,
      accel: 0,
    },
    modifiers: { weight: 15 },
  },
  {
    id: 'shd_twin_plasma',
    name: '肩部連装プラズマ砲「バイナリ・ノヴァ」',
    category: 'shoulder',
    buyPrice: 1160,
    sellPrice: 640,
    description: '二連装の収束プラズマ球を同時投射する重肩部火器。広範囲の電磁爆風で密集した敵部隊を一挙に焼却する。',
    statsSummary: '【レーザー】[G] 威力52×2 / 9斉射 / 連装プラズマ爆風6.4m',
    shoulderSpec: {
      kind: 'cannon',
      damageType: 'laser',
      maxCharges: 9,
      cooldown: 4.3,
      damage: 52,
      salvoCount: 2,
      projectileSpeed: 106,
      projectileColor: 0xff52d9,
      projectileScale: 1.75,
      splashRadius: 6.4,
      blastRadius: 6.4,
      homing: false,
      heat: 22,
      sound: 'plasma',
      visualKind: 'plasma',
      gravity: 0.55,
      accel: 0,
    },
    modifiers: { weight: 16 },
  },

  // === BACKPACKS [Q] (Smoke / Missile Barrage / Remote Gun Drone / Thruster Overboost) ===
  {
    id: 'pack_smoke',
    name: '補助煙幕展開バックパック MK-IV',
    category: 'pack',
    buyPrice: 260,
    sellPrice: 130,
    description: '標準のディーゼル増槽と戦術煙幕発射機。敵の視線とロックを即座に遮断する。',
    statsSummary: '[Q] 補助煙幕(4回) / 予備弾100%',
    backpackSpec: {
      kind: 'smoke',
      actionLabel: '補助煙幕',
      maxCharges: 4,
      cooldown: 2.0,
      smokeRadius: 19.0,
      smokeDuration: 8.5,
    },
    modifiers: { maxFuelBonus: 0, ammoCapMult: 1.0, coolingMult: 1.0 },
  },
  {
    id: 'pack_missile',
    name: '背面ミサイルポッド「ヘイルストーム」',
    category: 'pack',
    buyPrice: 780,
    sellPrice: 430,
    description: '背面コンテナから6発の誘導ミサイルを連続斉射する重支援バックパック。',
    statsSummary: '[Q] 6連誘導ミサイル(5回・爆風6.8m) / 燃料+10 / 予備弾+15%',
    backpackSpec: {
      kind: 'missile',
      actionLabel: 'ミサイル斉射',
      maxCharges: 5,
      cooldown: 5.5,
      salvoCount: 6,
      damage: 32,
      splashRadius: 6.8,
      blastRadius: 6.8,
    },
    modifiers: { maxFuelBonus: 10, ammoCapMult: 1.15, coolingMult: 1.05 },
  },
  {
    id: 'pack_drone',
    name: '遠隔攻撃ドローン・パック「ホーネット」',
    category: 'pack',
    buyPrice: 920,
    sellPrice: 510,
    description: '小型自律飛行ドローンを射出。14秒間周囲を旋回しながら敵機へ自動で機銃掃射する。',
    statsSummary: '[Q] 攻撃ドローン射出(3機) / 燃料+20 / 排熱+25%',
    backpackSpec: {
      kind: 'drone',
      actionLabel: '攻撃ドローン',
      maxCharges: 3,
      cooldown: 8.5,
      droneDuration: 14.0,
      droneFireInterval: 0.34,
      droneDamage: 16,
    },
    modifiers: { maxFuelBonus: 20, ammoCapMult: 1.2, coolingMult: 1.25 },
  },
  {
    id: 'pack_ammo_smoke',
    name: '増設弾薬＆広域煙幕ラック「ロードマスター」',
    category: 'pack',
    buyPrice: 600,
    sellPrice: 330,
    description: '予備弾薬を大幅増量し、広範囲の濃煙幕を展開できる長期戦仕様バックパック。',
    statsSummary: '[Q] 広域煙幕(5回) / 予備弾+50% / 燃料+25',
    backpackSpec: {
      kind: 'smoke',
      actionLabel: '広域煙幕',
      maxCharges: 5,
      cooldown: 2.0,
      smokeRadius: 24.0,
      smokeDuration: 10.0,
    },
    modifiers: { maxFuelBonus: 25, ammoCapMult: 1.5, coolingMult: 1.15 },
  },
  {
    id: 'pack_thruster',
    name: '高出力スラスターパック「ジェットストリーム」',
    category: 'pack',
    buyPrice: 880,
    sellPrice: 485,
    description: '連続ダッシュと飛行推力を大幅強化する大型推進ユニット。緊急冷却＋燃料圧送機構付き。',
    statsSummary: '[Q] 緊急冷却＆燃料補給(4回) / ダッシュ燃費-28% / 推力+7',
    backpackSpec: {
      kind: 'overboost',
      actionLabel: '緊急推進冷却',
      maxCharges: 4,
      cooldown: 6.0,
      overboostFuel: 180,
      overboostCool: 65,
    },
    modifiers: { weight: 12, maxFuelBonus: 45, dashMult: 1.16, dashFuelMult: 0.72, flightThrustBonus: 7.0, coolingMult: 1.2 },
  },
  {
    id: 'pack_repair_drone',
    name: '修復・迎撃ドローン「メンダー」',
    category: 'pack',
    buyPrice: 980,
    sellPrice: 540,
    description: '自機周囲を旋回しながら部位装甲を毎秒修復し、接近する敵へレーザー迎撃する支援機。',
    statsSummary: '[Q] 修復ドローン(3機/18秒) / 毎秒装甲修復＋レーザー迎撃',
    backpackSpec: {
      kind: 'drone',
      actionLabel: '修復ドローン',
      maxCharges: 3,
      cooldown: 10.0,
      droneDuration: 18.0,
      droneFireInterval: 0.45,
      droneDamage: 12,
      droneHealPerSec: 3.5,
    },
    modifiers: { weight: 14, maxFuelBonus: 15, coolingMult: 1.15 },
  },
  {
    id: 'pack_mortar_barrage',
    name: '背面10連ロケットコンテナ「スコール」',
    category: 'pack',
    buyPrice: 1120,
    sellPrice: 615,
    description: '10発の小型誘導ロケットを空へ一気にばら撒く飽和攻撃用バックパック。',
    statsSummary: '[Q] 10連飽和ミサイル(4回・爆風5.8m) / 予備弾+10% / 重支援',
    backpackSpec: {
      kind: 'missile',
      actionLabel: '10連飽和斉射',
      maxCharges: 4,
      cooldown: 7.0,
      salvoCount: 10,
      damage: 24,
      splashRadius: 5.8,
      blastRadius: 5.8,
    },
    modifiers: { weight: 19, maxFuelBonus: 10, ammoCapMult: 1.1, coolingMult: 1.0 },
  },
  {
    id: 'pack_scatter_pod',
    name: '背面広域ばらまきポッド「メテオ・シャワー」',
    category: 'pack',
    buyPrice: 1260,
    sellPrice: 695,
    description: '14発の広域追尾マイクロ弾頭を扇状に一気にばら撒く決戦用弾幕バックパック。広範囲の爆風で戦場を制圧する。',
    statsSummary: '[Q] 14連広域ばらまき(4回・爆風6.2m) / 燃料+12 / 予備弾+15%',
    backpackSpec: {
      kind: 'missile',
      actionLabel: '広域ばらまき斉射',
      maxCharges: 4,
      cooldown: 7.2,
      salvoCount: 14,
      damage: 24,
      splashRadius: 6.2,
      blastRadius: 6.2,
    },
    modifiers: { weight: 18, maxFuelBonus: 12, ammoCapMult: 1.15, coolingMult: 1.05 },
  },
  {
    id: 'pack_shield_drone',
    name: '電磁障壁ドローン「イージス・オーブ」',
    category: 'pack',
    buyPrice: 1140,
    sellPrice: 625,
    description: '高出力エネルギー障壁と迎撃レーザーを展開する自律防御ドローン。稼働中は各部位装甲を高速回復しつつ敵を自動迎撃。',
    statsSummary: '[Q] 障壁ドローン(3機/16秒) / 装甲高速修復＋迎撃 / 排熱+22%',
    backpackSpec: {
      kind: 'drone',
      actionLabel: '障壁ドローン',
      maxCharges: 3,
      cooldown: 9.5,
      droneDuration: 16.0,
      droneFireInterval: 0.36,
      droneDamage: 16,
      droneHealPerSec: 4.8,
    },
    modifiers: { weight: 15, maxFuelBonus: 20, coolingMult: 1.22, flightThrustBonus: 2.5 },
  },

  // === HEAD FRAMES ===
  {
    id: 'head_std',
    name: '単眼光学ターレット MK-IV',
    category: 'head',
    buyPrice: 240,
    sellPrice: 120,
    description: '標準的なCRT連動センサーユニット。基本索敵と光学照準を担当。',
    statsSummary: '実100/爆95/光100/刺100/打100 / レーダー標準',
    modifiers: { radarBonus: 0, crtNoiseMult: 1.0, armorMult: 1.0, toxicResist: 0, defense: { ballistic: 100, explosive: 95, laser: 100, piercing: 100, blunt: 100 } },
  },
  {
    id: 'head_recon',
    name: '広域索敵センサーポッド',
    category: 'head',
    buyPrice: 520,
    sellPrice: 290,
    description: '高感度ミリ波レーダーと光学反射被膜を搭載。索敵拡大と対レーザー耐性に優れる。',
    statsSummary: '実105/爆100/光125/刺95/打92 / レーダー+34m / ノイズ-65%',
    modifiers: { radarBonus: 34, crtNoiseMult: 0.35, armorMult: 1.1, toxicResist: 0.2, defense: { ballistic: 105, explosive: 100, laser: 125, piercing: 95, blunt: 92 } },
  },
  {
    id: 'head_armored',
    name: '重防塵バイザー頭部',
    category: 'head',
    buyPrice: 680,
    sellPrice: 370,
    description: '密閉フィルター付きの重装甲ターレット。実弾・爆発・近接打撃と毒ガスに強い。',
    statsSummary: '実145/爆135/光115/刺132/打142 / 毒耐性+65% / レーダー+16m',
    modifiers: { radarBonus: 16, crtNoiseMult: 0.55, armorMult: 1.45, toxicResist: 0.65, defense: { ballistic: 145, explosive: 135, laser: 115, piercing: 132, blunt: 142 } },
  },
  {
    id: 'head_targeter',
    name: '火器管制ヘッド「ホークアイ」',
    category: 'head',
    buyPrice: 760,
    sellPrice: 415,
    description: '光学測距と弾道演算FCSを搭載した精密射撃頭部。全兵装の集弾性と索敵を強化する。',
    statsSummary: '実112/爆105/光132/刺110/打102 / 集弾+18% / レーダー+26m',
    modifiers: { weight: 10, radarBonus: 26, crtNoiseMult: 0.45, armorMult: 1.15, spreadMult: 0.82, toxicResist: 0.15, defense: { ballistic: 112, explosive: 105, laser: 132, piercing: 110, blunt: 102 } },
  },
  {
    id: 'head_jammer',
    name: '電子戦レドーム頭部「ファントム」',
    category: 'head',
    buyPrice: 820,
    sellPrice: 450,
    description: '大型円盤レドームと耐妨害フィルターを装備。最高クラスの索敵距離とノイズ耐性を誇る。',
    statsSummary: '実100/爆105/光138/刺96/打94 / レーダー+46m / ノイズ-75%',
    modifiers: { weight: 11, radarBonus: 46, crtNoiseMult: 0.25, armorMult: 1.08, toxicResist: 0.4, defense: { ballistic: 100, explosive: 105, laser: 138, piercing: 96, blunt: 94 } },
  },
  {
    id: 'head_visor_wide',
    name: '広角複合バイザー頭部「スカウトアイ」',
    category: 'head',
    buyPrice: 640,
    sellPrice: 350,
    description: '横長パノラマ光学バイザーと二本アンテナを備えた軽量偵察頭部。広域索敵とレーザー耐性に優れる。',
    statsSummary: '実95/爆92/光130/刺98/打88 / レーダー+38m / 軽量8t / 集弾+12%',
    modifiers: { weight: 8, radarBonus: 38, crtNoiseMult: 0.4, armorMult: 0.96, spreadMult: 0.88, toxicResist: 0.2, defense: { ballistic: 95, explosive: 92, laser: 130, piercing: 98, blunt: 88 } },
  },
  {
    id: 'head_crest_cmd',
    name: '指揮官用ツインブレード頭部「コマンダー」',
    category: 'head',
    buyPrice: 920,
    sellPrice: 505,
    description: 'V字通信ブレードと装甲冠を備えた指揮官仕様。全属性への高い防御力と精密な射撃管制を両立する。',
    statsSummary: '実126/爆122/光128/刺124/打120 / レーダー+30m / 集弾+14% / ノイズ-70%',
    modifiers: { weight: 12, radarBonus: 30, crtNoiseMult: 0.3, armorMult: 1.28, spreadMult: 0.86, toxicResist: 0.35, defense: { ballistic: 126, explosive: 122, laser: 128, piercing: 124, blunt: 120 } },
  },
  {
    id: 'head_siege_dome',
    name: '重装甲ドーム型センサー「モノリス」',
    category: 'head',
    buyPrice: 880,
    sellPrice: 485,
    description: '厚肉ドーム装甲に三連スリット光学窓を収めた要塞頭部。爆風・実弾・近接打撃・有毒ガスを徹底防御。',
    statsSummary: '実158/爆152/光118/刺148/打155 / 毒耐性+80% / 重装甲15t',
    modifiers: { weight: 15, radarBonus: 14, crtNoiseMult: 0.5, armorMult: 1.56, toxicResist: 0.8, defense: { ballistic: 158, explosive: 152, laser: 118, piercing: 148, blunt: 155 } },
  },

  // === TORSO FRAMES ===
  {
    id: 'torso_std',
    name: '標準量産胴体 MK-IV',
    category: 'torso',
    buyPrice: 280,
    sellPrice: 140,
    description: '汎用ディーゼル機関と標準操縦席を備えた堅実な量産コアフレーム。',
    statsSummary: '実100/爆100/光100/刺100/打100 / 燃料100 / 排熱100%',
    modifiers: { torsoArmorMult: 1.0, maxFuelBonus: 0, coolingMult: 1.0, speedMult: 1.0, defense: { ballistic: 100, explosive: 100, laser: 100, piercing: 100, blunt: 100 } },
  },
  {
    id: 'torso_heavy',
    name: '重装甲炉心胴体「アイアンハル」',
    category: 'torso',
    buyPrice: 740,
    sellPrice: 410,
    description: '前面装甲板を二重化した要塞型コア。実弾・爆発・刺突・打撃への耐性が極めて高い。',
    statsSummary: '実155/爆150/光110/刺148/打156 / 燃料+35 / 移動-6%',
    modifiers: { torsoArmorMult: 1.5, maxFuelBonus: 35, coolingMult: 1.1, speedMult: 0.94, visualTint: 0x4e5245, defense: { ballistic: 155, explosive: 150, laser: 110, piercing: 148, blunt: 156 } },
  },
  {
    id: 'torso_turbine',
    name: '高出力タービン胴「ストライダー」',
    category: 'torso',
    buyPrice: 680,
    sellPrice: 375,
    description: '耐熱放熱ダクトと大型燃料槽を内蔵。レーザー熱線に強く高機動を発揮するコア。',
    statsSummary: '実90/爆95/光138/刺94/打88 / 燃料+55 / 排熱+38% / 移動+8%',
    modifiers: { torsoArmorMult: 0.92, maxFuelBonus: 55, coolingMult: 1.38, speedMult: 1.08, dashFuelMult: 0.85, visualTint: 0x5c6858, defense: { ballistic: 90, explosive: 95, laser: 138, piercing: 94, blunt: 88 } },
  },
  {
    id: 'torso_reactive',
    name: '爆発反応装甲コア「イージス」',
    category: 'torso',
    buyPrice: 900,
    sellPrice: 495,
    description: 'ERA爆発反応ブロックで覆われた対爆撃コア。爆発と近接刺突・打撃を大幅に軽減。',
    statsSummary: '実135/爆172/光115/刺142/打138 / 燃料+25 / 排熱+15%',
    modifiers: { weight: 34, torsoArmorMult: 1.38, maxFuelBonus: 25, coolingMult: 1.15, speedMult: 0.97, visualTint: 0x524c3e, defense: { ballistic: 135, explosive: 172, laser: 115, piercing: 142, blunt: 138 } },
  },
  {
    id: 'torso_stealth',
    name: '軽量複合カーボン胴「ゴースト」',
    category: 'torso',
    buyPrice: 860,
    sellPrice: 470,
    description: '超軽量セラミック複合材の強襲コア。軽量化により連続ダッシュ速度と跳躍力を底上げ。',
    statsSummary: '実92/爆92/光134/刺108/打86 / 超軽量19t / 移動+12%',
    modifiers: { weight: 19, torsoArmorMult: 0.9, maxFuelBonus: 30, coolingMult: 1.25, speedMult: 1.12, dashFuelMult: 0.88, flightThrustBonus: 4.0, jumpPowerBonus: 1.4, visualTint: 0x3b4448, defense: { ballistic: 92, explosive: 92, laser: 134, piercing: 108, blunt: 86 } },
  },
  {
    id: 'torso_reactor',
    name: '重核融合炉コア「タイタンコア」',
    category: 'torso',
    buyPrice: 1080,
    sellPrice: 595,
    description: '前面発光リアクター炉心と双発大型排熱筒を備えた超重胴体。莫大な燃料容量と重装甲で長期戦を支配する。',
    statsSummary: '実152/爆148/光135/刺142/打150 / 燃料+75 / 排熱+30% / 重40t',
    modifiers: { weight: 40, torsoArmorMult: 1.54, maxFuelBonus: 75, coolingMult: 1.3, speedMult: 0.91, visualTint: 0x454a52, defense: { ballistic: 152, explosive: 148, laser: 135, piercing: 142, blunt: 150 } },
  },
  {
    id: 'torso_wedge',
    name: '傾斜ステルス装甲胴「ファルコン」',
    category: 'torso',
    buyPrice: 960,
    sellPrice: 525,
    description: '鋭角ウェッジ形状の空力ステルス胴体。極限の軽量化と飛行推力強化で空中強襲とレーザーブレード戦に特化。',
    statsSummary: '実90/爆88/光140/刺115/打84 / 超軽量18t / 移動+14% / 推力+6',
    modifiers: { weight: 18, torsoArmorMult: 0.88, maxFuelBonus: 35, coolingMult: 1.28, speedMult: 1.14, dashFuelMult: 0.82, flightThrustBonus: 6.0, jumpPowerBonus: 1.8, visualTint: 0x2f3b44, defense: { ballistic: 90, explosive: 88, laser: 140, piercing: 115, blunt: 84 } },
  },
  {
    id: 'torso_cage',
    name: '高放熱ケージフレーム胴「ヒートシンク」',
    category: 'torso',
    buyPrice: 840,
    sellPrice: 460,
    description: '大型放熱フィン群と防護ロールケージを露出させた工業特化胴。レーザー火器やブレード連撃の熱を瞬時に逃がす。',
    statsSummary: '実110/爆108/光148/刺112/打106 / 排熱+55% / 燃料+40 / 24t',
    modifiers: { weight: 24, torsoArmorMult: 1.08, maxFuelBonus: 40, coolingMult: 1.55, speedMult: 1.04, dashFuelMult: 0.9, visualTint: 0x5c5342, defense: { ballistic: 110, explosive: 108, laser: 148, piercing: 112, blunt: 106 } },
  },

  // === ARM FRAMES ===
  {
    id: 'arm_std',
    name: '汎用マニピュレータ MK-IV',
    category: 'arms',
    buyPrice: 240,
    sellPrice: 120,
    description: '標準的な油圧式作業腕。両手火器の保持と装填を無難にこなす。',
    statsSummary: '実100/爆100/光100/刺100/打100 / 火力100% / 装填100%',
    modifiers: { damageMult: 1.0, reloadMult: 1.0, spreadMult: 1.0, armorMult: 1.0, defense: { ballistic: 100, explosive: 100, laser: 100, piercing: 100, blunt: 100 } },
  },
  {
    id: 'arm_stabilizer',
    name: '精密照準スタビライザー腕',
    category: 'arms',
    buyPrice: 580,
    sellPrice: 320,
    description: '反動吸収ジャイロと耐熱被膜を搭載。集弾性と装填速度、対レーザー耐性を向上。',
    statsSummary: '実100/爆95/光122/刺102/打96 / 火力+10% / 装填-22%',
    modifiers: { damageMult: 1.1, reloadMult: 0.78, spreadMult: 0.65, armorMult: 1.0, defense: { ballistic: 100, explosive: 95, laser: 122, piercing: 102, blunt: 96 } },
  },
  {
    id: 'arm_hydraulic',
    name: '強化油圧パワーアーム',
    category: 'arms',
    buyPrice: 760,
    sellPrice: 420,
    description: '重火器反動を力業で抑え込む重装甲腕部。両手武装・近接格闘の威力と打撃耐性を強化。',
    statsSummary: '実135/爆125/光100/刺128/打146 / 火力+22% / 装填-10%',
    modifiers: { damageMult: 1.22, reloadMult: 0.9, spreadMult: 0.88, armorMult: 1.3, defense: { ballistic: 135, explosive: 125, laser: 100, piercing: 128, blunt: 146 } },
  },
  {
    id: 'arm_autoloader',
    name: '高速自動装填腕「クイックハンド」',
    category: 'arms',
    buyPrice: 720,
    sellPrice: 395,
    description: 'サーボ補助弾倉交換機構を備えた軽快腕部。リロード時間を劇的に短縮し継戦火力を高める。',
    statsSummary: '実98/爆96/光110/刺98/打95 / 装填-35% / 火力+6% / 軽量13t',
    modifiers: { weight: 13, damageMult: 1.06, reloadMult: 0.65, spreadMult: 0.9, armorMult: 0.96, defense: { ballistic: 98, explosive: 96, laser: 110, piercing: 98, blunt: 95 } },
  },
  {
    id: 'arm_capacitor',
    name: '高出力コンデンサ腕「アークドライブ」',
    category: 'arms',
    buyPrice: 940,
    sellPrice: 515,
    description: 'エネルギー増幅コイルと強制排熱フィンを内蔵。全火器・近接兵装の攻撃力と放熱性能を引き上げる。',
    statsSummary: '実112/爆110/光145/刺118/打114 / 火力+28% / 排熱+15%',
    modifiers: { weight: 17, damageMult: 1.28, reloadMult: 0.88, spreadMult: 0.78, coolingMult: 1.15, armorMult: 1.12, defense: { ballistic: 112, explosive: 110, laser: 145, piercing: 118, blunt: 114 } },
  },
  {
    id: 'arm_blade_duelist',
    name: '高機動格闘腕「デュエリスト」',
    category: 'arms',
    buyPrice: 880,
    sellPrice: 485,
    description: 'エネルギー伝導管と鋭角肩甲を備えた軽量格闘腕。レーザーブレードや近接連撃の威力と振り抜きを極限強化。',
    statsSummary: '実104/爆100/光136/刺132/打116 / 火力+26% / 装填-18% / 軽量12t',
    modifiers: { weight: 12, damageMult: 1.26, reloadMult: 0.82, spreadMult: 0.86, coolingMult: 1.1, armorMult: 1.08, defense: { ballistic: 104, explosive: 100, laser: 136, piercing: 132, blunt: 116 } },
  },
  {
    id: 'arm_bastion',
    name: '重装盾付き装甲腕「バスティオン」',
    category: 'arms',
    buyPrice: 960,
    sellPrice: 525,
    description: '左右の肩と前腕に重装甲シールドを増設した要塞腕部。苛烈な砲火を受け止めながら安定射撃を維持できる。',
    statsSummary: '実155/爆148/光130/刺145/打158 / 火力+16% / 集弾+16% / 重23t',
    modifiers: { weight: 23, damageMult: 1.16, reloadMult: 0.94, spreadMult: 0.84, armorMult: 1.52, defense: { ballistic: 155, explosive: 148, laser: 130, piercing: 145, blunt: 158 } },
  },
  {
    id: 'arm_longbarrel',
    name: '長距離安定化フレーム腕「スナイプアーム」',
    category: 'arms',
    buyPrice: 900,
    sellPrice: 495,
    description: '延長式ジャイロ保持レールと双発ダンパーを搭載した精密射撃腕。長砲身レールガンや狙撃砲の集弾性を極限まで高める。',
    statsSummary: '実106/爆102/光124/刺110/打100 / 集弾+44% / 装填-24% / 火力+14%',
    modifiers: { weight: 15, damageMult: 1.14, reloadMult: 0.76, spreadMult: 0.56, armorMult: 1.05, defense: { ballistic: 106, explosive: 102, laser: 124, piercing: 110, blunt: 100 } },
  },

  // === LEG FRAMES (LOCOMOTION TYPES: Biped / Tank / Hover) ===
  {
    id: 'leg_std',
    name: '標準二脚フレーム MK-IV',
    category: 'legs',
    buyPrice: 240,
    sellPrice: 120,
    description: '量産型の工業用二脚駆動系。整備性が高く癖のない標準的な機動性能。',
    statsSummary: '【二脚】実100/爆100/光100/刺100/打100 / 速度100%',
    modifiers: {
      locomotion: 'biped',
      speedMult: 1.0,
      accelMult: 1.0,
      fuelBurnMult: 1.0,
      dashCooldown: 1.05,
      dashMult: 2.45,
      armorMult: 1.0,
      defense: { ballistic: 100, explosive: 100, laser: 100, piercing: 100, blunt: 100 },
    },
  },
  {
    id: 'leg_heavy',
    name: '重装甲多関節二脚「バルワーク」',
    category: 'legs',
    buyPrice: 620,
    sellPrice: 340,
    description: '厚鉄板で覆われた重防御二脚。実弾・地雷・近接衝撃への脚部耐性を底上げ。',
    statsSummary: '【二脚】実140/爆135/光105/刺136/打144 / 速度-7%',
    modifiers: {
      locomotion: 'biped',
      speedMult: 0.93,
      accelMult: 0.9,
      fuelBurnMult: 1.05,
      dashCooldown: 1.15,
      dashMult: 2.25,
      armorMult: 1.38,
      defense: { ballistic: 140, explosive: 135, laser: 105, piercing: 136, blunt: 144 },
    },
  },
  {
    id: 'leg_tank',
    name: '重装キャタピラ脚部「ブルドーザー」',
    category: 'legs',
    buyPrice: 780,
    sellPrice: 430,
    description: '装軌式戦車脚部。実弾・爆発・打撃に圧倒的耐性を誇り、射撃安定性と低燃費も抜群。',
    statsSummary: '【キャタピラ】実160/爆155/光100/刺145/打168 / 集弾+22%',
    modifiers: {
      locomotion: 'tank',
      speedMult: 0.84,
      accelMult: 0.68,
      fuelBurnMult: 0.72,
      dashCooldown: 1.35,
      dashMult: 1.85,
      armorMult: 1.55,
      spreadMult: 0.78,
      defense: { ballistic: 160, explosive: 155, laser: 100, piercing: 145, blunt: 168 },
    },
  },
  {
    id: 'leg_hover',
    name: '軽量逆関節ホバー脚「グライド」',
    category: 'legs',
    buyPrice: 690,
    sellPrice: 380,
    description: '反射軽合金と噴射ホバーの高速強襲脚。レーザー耐性と滑走機動に優れる。',
    statsSummary: '【ホバー】実85/爆85/光132/刺92/打82 / 速度+32% / 高速ブースト',
    modifiers: {
      locomotion: 'hover',
      speedMult: 1.32,
      accelMult: 0.58, // slick hover glide momentum
      fuelBurnMult: 1.35,
      dashCooldown: 0.68,
      dashMult: 2.75,
      armorMult: 0.85,
      defense: { ballistic: 85, explosive: 85, laser: 132, piercing: 92, blunt: 82 },
    },
  },
  {
    id: 'leg_boost_biped',
    name: '高機動スラスター二脚「スプリンター」',
    category: 'legs',
    buyPrice: 840,
    sellPrice: 460,
    description: '脹脛に大型スラスターノズルを内蔵した強襲二脚。連続ダッシュ速度と省燃費性能が抜群。',
    statsSummary: '【二脚】実96/爆94/光118/刺104/打94 / ダッシュ2.95x・燃費-18%',
    modifiers: {
      locomotion: 'biped',
      weight: 21,
      speedMult: 1.2,
      accelMult: 1.22,
      fuelBurnMult: 0.94,
      dashFuelMult: 0.82,
      dashCooldown: 0.65,
      dashMult: 2.95,
      jumpPowerBonus: 1.6,
      armorMult: 0.95,
      defense: { ballistic: 96, explosive: 94, laser: 118, piercing: 104, blunt: 94 },
    },
  },
  {
    id: 'leg_quad',
    name: '重装四脚ホバー「シージストライダー」',
    category: 'legs',
    buyPrice: 960,
    sellPrice: 525,
    description: '4基の接地脚と浮上ノズルを併せ持つ重支援脚部。高い射撃安定性と重装甲、空中ホバーを両立。',
    statsSummary: '【ホバー】実145/爆145/光122/刺138/打150 / 集弾+28%',
    modifiers: {
      locomotion: 'hover',
      weight: 34,
      speedMult: 1.02,
      accelMult: 0.92,
      fuelBurnMult: 1.05,
      dashCooldown: 0.95,
      dashMult: 2.35,
      flightThrustBonus: 5.0,
      armorMult: 1.45,
      spreadMult: 0.72,
      defense: { ballistic: 145, explosive: 145, laser: 122, piercing: 138, blunt: 150 },
    },
  },
  {
    id: 'leg_reverse_joint',
    name: '軽量逆関節脚部「マンティス」',
    category: 'legs',
    buyPrice: 920,
    sellPrice: 505,
    description: '高反発スプリング構造の鳥脚型逆関節フレーム。驚異的な跳躍力と連続ダッシュ機動で立体戦と斬撃戦を制する。',
    statsSummary: '【二脚】実88/爆86/光120/刺112/打84 / 跳躍+4.2 / 速度+24% / 軽量19t',
    modifiers: {
      locomotion: 'biped',
      weight: 19,
      speedMult: 1.24,
      accelMult: 1.3,
      fuelBurnMult: 0.92,
      dashFuelMult: 0.78,
      dashCooldown: 0.62,
      dashMult: 2.9,
      jumpPowerBonus: 4.2,
      flightThrustBonus: 2.5,
      armorMult: 0.9,
      defense: { ballistic: 88, explosive: 86, laser: 120, piercing: 112, blunt: 84 },
    },
  },
  {
    id: 'leg_quad_thruster',
    name: '四発推力ホバー脚「セラフ」',
    category: 'legs',
    buyPrice: 1080,
    sellPrice: 595,
    description: '翼型スタビライザーと4基の大型プラズマ噴射ポッドを備えた空中戦特化ホバー脚。長時間飛行と超高速滑走を実現。',
    statsSummary: '【ホバー】実94/爆94/光142/刺106/打90 / 推力+9 / 速度+28% / 燃費-24%',
    modifiers: {
      locomotion: 'hover',
      weight: 24,
      speedMult: 1.28,
      accelMult: 0.85,
      fuelBurnMult: 1.02,
      dashFuelMult: 0.76,
      dashCooldown: 0.66,
      dashMult: 2.85,
      flightThrustBonus: 9.0,
      jumpPowerBonus: 2.0,
      armorMult: 0.96,
      defense: { ballistic: 94, explosive: 94, laser: 142, piercing: 106, blunt: 90 },
    },
  },
  {
    id: 'leg_fortress_tread',
    name: '超重装複列キャタピラ「ベヒーモス」',
    category: 'legs',
    buyPrice: 1120,
    sellPrice: 615,
    description: '前面ドーザーブレードと複列重装履帯を備えた移動要塞脚部。全パーツ中最高峰の防御力と抜群の射撃安定性・超低燃費。',
    statsSummary: '【キャタピラ】実175/爆172/光125/刺162/打180 / 集弾+32% / 燃費-35%',
    modifiers: {
      locomotion: 'tank',
      weight: 48,
      speedMult: 0.78,
      accelMult: 0.64,
      fuelBurnMult: 0.65,
      dashCooldown: 1.45,
      dashMult: 1.75,
      armorMult: 1.75,
      spreadMult: 0.68,
      defense: { ballistic: 175, explosive: 172, laser: 125, piercing: 162, blunt: 180 },
    },
  },

  // === STORY / CAMPAIGN CHRONICLE PARTS ===
  {
    id: 'wpn_crc_carbine',
    name: 'CRC制式32mm連射カービン「コーポ・リッパー」',
    category: 'hand_weapon',
    buyPrice: 680,
    sellPrice: 370,
    description: '【第1章・CRC警備隊仕様】企業警備隊の主力カービン。軽量かつ低反動で、高速連射と素早い装填により中近距離を制圧する。',
    statsSummary: '【実弾】威力22 / 連射高 / 装弾36 / 軽量7t',
    modifiers: { weight: 7 },
    weaponSpec: {
      damage: 22,
      damageType: 'ballistic',
      fireInterval: 0.125,
      magSize: 36,
      reserveAmmo: 180,
      pellets: 1,
      spread: 0.011,
      projectileSpeed: 192,
      projectileLife: 1.4,
      projectileColor: 0xffe27a,
      projectileScale: 0.95,
      heatPerShot: 0.78,
      reloadTime: 1.45,
      splashRadius: 0,
      recoil: 0.016,
      sound: 'autocannon',
      visualKind: 'autocannon',
      gravity: 2.4,
      drag: 0.08,
      accel: 0,
    },
  },
  {
    id: 'wpn_phantom_rail',
    name: '特務電磁狙撃銃「ファントム・ランス」',
    category: 'hand_weapon',
    buyPrice: 1040,
    sellPrice: 570,
    description: '【第2章・ファントム・アイ仕様】黒鉄監査局の狙撃エースが愛用した長銃身電磁ライフル。超高速貫通弾で遠距離から重装甲を撃ち抜く。',
    statsSummary: '【刺突】威力96 / 超高速・超高精度 / 装弾8 / 重量11t',
    modifiers: { weight: 11 },
    weaponSpec: {
      damage: 96,
      damageType: 'piercing',
      fireInterval: 0.92,
      magSize: 8,
      reserveAmmo: 40,
      pellets: 1,
      spread: 0.002,
      projectileSpeed: 340,
      projectileLife: 1.6,
      projectileColor: 0xff4d6d,
      projectileScale: 1.25,
      heatPerShot: 14.5,
      reloadTime: 2.1,
      splashRadius: 0,
      recoil: 0.055,
      sound: 'rail',
      visualKind: 'rail',
      gravity: 0,
      drag: 0.02,
      accel: 24,
    },
  },
  {
    id: 'shd_bastion_mortar',
    name: 'NDC要塞連装迫撃砲「レッド・レイン」',
    category: 'shoulder',
    buyPrice: 1120,
    sellPrice: 615,
    description: '【第3章・赤砂要塞仕様】要塞司令官「レッド・ウォードン」の肩部砲を転用。3発の重榴弾を連続投射し、広範囲の敵部隊を焼き払う。',
    statsSummary: '【爆発】3連装重榴弾 / 威力54×3 / 爆風9.0m / 弾数12 / 重量14t',
    modifiers: { weight: 14 },
    shoulderSpec: {
      kind: 'cannon',
      damageType: 'explosive',
      maxCharges: 12,
      cooldown: 2.4,
      damage: 54,
      salvoCount: 3,
      projectileSpeed: 115,
      projectileColor: 0xff8c33,
      projectileScale: 1.35,
      splashRadius: 9.0,
      blastRadius: 9.0,
      homing: false,
      heat: 18,
      sound: 'rocket',
      visualKind: 'grenade',
      gravity: 24.0,
      accel: 0,
    },
  },
  {
    id: 'torso_frost_core',
    name: '極寒高圧燃料炉胴体「フロスト・ハート」',
    category: 'torso',
    buyPrice: 1180,
    sellPrice: 650,
    description: '【第4章・極寒燃料廠仕様】極北基地の密約貯蔵庫で開発された低温冷却型コア。燃料容量+600L＆冷却+32%で長期戦と連続飛行を支える。',
    statsSummary: '実128/爆124/光136/刺120/打126 / 燃料+600L / 冷却+32%',
    modifiers: {
      weight: 30,
      torsoArmorMult: 1.32,
      maxFuelBonus: 100,
      coolingMult: 1.32,
      flightThrustBonus: 4.5,
      dashFuelMult: 0.84,
      defense: { ballistic: 128, explosive: 124, laser: 136, piercing: 120, blunt: 126 },
    },
  },
  {
    id: 'wpn_kurogane_blade',
    name: '黒鉄高周波レーザーブレード「ハウンド・ファング」',
    category: 'hand_weapon',
    buyPrice: 1380,
    sellPrice: 760,
    description: '【第5章・クロガネ専用仕様】ヴァルター・クロガネの愛刀を解析・再現した深紅の高周波レーザー刃。長い斬撃リーチと圧倒的切断力を誇る。',
    statsSummary: '【レーザー近接】威力145 / 射程13.5m / 残弾∞ / 軽量6t',
    modifiers: { weight: 6 },
    weaponSpec: {
      damage: 145,
      damageType: 'laser',
      fireInterval: 0.44,
      magSize: 99,
      reserveAmmo: 999,
      pellets: 1,
      spread: 0,
      projectileSpeed: 0,
      projectileLife: 0,
      projectileColor: 0xff2b38,
      projectileScale: 1.25,
      heatPerShot: 7.5,
      reloadTime: 0.4,
      splashRadius: 0,
      recoil: 0.025,
      sound: 'laser_blade',
      visualKind: 'laser',
      gravity: 0,
      drag: 0,
      accel: 0,
      isMelee: true,
      meleeRange: 13.5,
      meleeArc: 1.48,
      meleeLunge: 15.5,
    },
  },
  {
    id: 'head_audit_visor',
    name: '監査局特務複合センサー「グレイ・アイ」',
    category: 'head',
    buyPrice: 1160,
    sellPrice: 640,
    description: '【第5章・黒鉄監査局仕様】特務粛清隊にのみ支給される最新鋭光学・電子戦頭部。広域索敵・ノイズ完全低減・高精度射撃補正を併せ持つ。',
    statsSummary: '索敵+65m / ノイズ-65% / 集弾+16% / 毒ガス耐性50%',
    modifiers: {
      weight: 10,
      armorMult: 1.24,
      radarBonus: 65,
      crtNoiseMult: 0.35,
      spreadMult: 0.84,
      toxicResist: 0.5,
      defense: { ballistic: 118, explosive: 112, laser: 140, piercing: 115, blunt: 110 },
    },
  },
  {
    id: 'pack_omega_booster',
    name: '試作反応炉ブースター「オメガ・ドライブ」',
    category: 'pack',
    buyPrice: 1320,
    sellPrice: 725,
    description: '【第5章・オメガ炉心仕様】地下反応炉の試作推進ユニット。飛行推力+10・燃費-30%に加え、[Q]で緊急冷却＋燃料回復オーバーブーストを発動。',
    statsSummary: '飛行推力+10 / 推進燃費-30% / [Q]過給冷却×4',
    modifiers: {
      weight: 13,
      flightThrustBonus: 10.0,
      dashFuelMult: 0.70,
      dashMult: 1.16,
      maxFuelBonus: 40,
      coolingMult: 1.18,
    },
    backpackSpec: {
      kind: 'overboost',
      actionLabel: 'オメガ過給冷却',
      maxCharges: 4,
      cooldown: 8.5,
      overboostFuel: 320,
      overboostCool: 68,
    },
  },
  {
    id: 'leg_kurogane_stride',
    name: '特務高機動逆関節脚「ブラック・ハウンド」',
    category: 'legs',
    buyPrice: 1480,
    sellPrice: 815,
    description: '【最終章・クロガネ最終仕様】黒鉄の猟犬・改の特務脚部フレーム。圧倒的な跳躍・連続ダッシュと重装甲並みの耐久を両立した最終決戦脚部。',
    statsSummary: '【二脚】実132/爆128/光136/刺130/打126 / 跳躍+4.8 / 速度+26%',
    modifiers: {
      locomotion: 'biped',
      weight: 22,
      speedMult: 1.26,
      accelMult: 1.34,
      fuelBurnMult: 0.86,
      dashFuelMult: 0.72,
      dashCooldown: 0.56,
      dashMult: 3.05,
      jumpPowerBonus: 4.8,
      flightThrustBonus: 4.5,
      armorMult: 1.32,
      defense: { ballistic: 132, explosive: 128, laser: 136, piercing: 130, blunt: 126 },
    },
  },

  // === SALVAGE / JUNK TRADE ITEMS ===
  {
    id: 'salvage_servo',
    name: '破損サーボ駆動機構',
    category: 'salvage',
    buyPrice: 0,
    sellPrice: 220,
    description: '戦区で回収した歩行機械の関節サーボ。ジャンク屋で換金可能。',
    statsSummary: '売却専用ジャンク部品',
  },
  {
    id: 'salvage_optic',
    name: '軍用光学レンズユニット',
    category: 'salvage',
    buyPrice: 0,
    sellPrice: 310,
    description: '破損ターレットから抜き取った高精度レンズ。需要が高く高値で売れる。',
    statsSummary: '売却専用ジャンク部品',
  },
  {
    id: 'salvage_alloy',
    name: '希少耐熱装甲インゴット',
    category: 'salvage',
    buyPrice: 0,
    sellPrice: 380,
    description: '軍用歩行機に使われる高密度合金プレート。ジャンク屋が好んで買い取る。',
    statsSummary: '売却専用ジャンク部品',
  },
  {
    id: 'salvage_core',
    name: '高圧動力コア残骸',
    category: 'salvage',
    buyPrice: 0,
    sellPrice: 480,
    description: '希少な小型タービン動力コア。整備拠点で高額換金できる逸品。',
    statsSummary: '売却専用・高価値ジャンク',
  },
]);

export function countEquippedOccurrences(equipped: EquippedLoadout, partId: string): number {
  let count = 0;
  for (const s of PART_SLOTS) {
    if (equipped[s.slot] === partId) count++;
  }
  return count;
}

function avgDef(d: DefenseProfile): number {
  return Math.round((d.ballistic + d.explosive + d.laser + d.piercing + d.blunt) / 5);
}

export function getPartSkillHint(part: PartDefinition): ActiveSkillSpec | null {
  const id = part.id;
  if (part.weaponSpec?.isMelee || id === 'arm_blade_duelist' || id === 'torso_wedge') {
    return ACTIVE_SKILLS.blade_tempest;
  }
  if (
    id === 'torso_reactor' ||
    id === 'arm_capacitor' ||
    id === 'arm_longbarrel' ||
    id === 'shd_beam_lance' ||
    id === 'shd_rail' ||
    id === 'shd_plasma_cannon' ||
    id === 'shd_twin_plasma' ||
    id === 'wpn_laser' ||
    id === 'wpn_twin_laser' ||
    id === 'wpn_laser_shotgun' ||
    id === 'wpn_plasma' ||
    id === 'wpn_heavy_railgun' ||
    id === 'wpn_phantom_rail'
  ) {
    return ACTIVE_SKILLS.hyper_beam;
  }
  if (
    id === 'torso_stealth' ||
    id === 'head_jammer' ||
    id === 'head_audit_visor' ||
    id === 'shd_flare' ||
    id === 'pack_drone' ||
    id === 'pack_repair_drone' ||
    id === 'pack_shield_drone'
  ) {
    return ACTIVE_SKILLS.emp_shockwave;
  }
  if (
    id === 'torso_turbine' ||
    id === 'torso_cage' ||
    id === 'torso_frost_core' ||
    id === 'pack_thruster' ||
    id === 'pack_omega_booster'
  ) {
    return ACTIVE_SKILLS.tactical_overdrive;
  }
  if (
    id === 'torso_std' ||
    id === 'torso_heavy' ||
    id === 'torso_reactive' ||
    id === 'pack_missile' ||
    id === 'pack_mortar_barrage' ||
    id === 'pack_scatter_pod' ||
    id === 'shd_missile' ||
    id === 'shd_cluster' ||
    id === 'shd_carpet_bomber' ||
    id === 'shd_bastion_mortar' ||
    id === 'wpn_rocket' ||
    id === 'wpn_grenade' ||
    id === 'wpn_hand_missile' ||
    id === 'wpn_heavy_hand_missile' ||
    id === 'wpn_micro_hand_missile' ||
    id === 'wpn_cluster_bomblet'
  ) {
    return ACTIVE_SKILLS.overload_salvo;
  }
  return null;
}

export function resolveActiveSkill(equipped: EquippedLoadout): { skill: ActiveSkillSpec; sourcePartName: string } {
  const weaponR = getPartById(equipped.weaponR) ?? getPartById(DEFAULT_EQUIPPED.weaponR)!;
  const weaponL = getPartById(equipped.weaponL) ?? getPartById(DEFAULT_EQUIPPED.weaponL)!;
  const shoulder = getPartById(equipped.shoulder) ?? getPartById(DEFAULT_EQUIPPED.shoulder)!;
  const pack = getPartById(equipped.pack) ?? getPartById(DEFAULT_EQUIPPED.pack)!;
  const head = getPartById(equipped.head) ?? getPartById(DEFAULT_EQUIPPED.head)!;
  const torso = getPartById(equipped.torso) ?? getPartById(DEFAULT_EQUIPPED.torso)!;
  const arms = getPartById(equipped.arms) ?? getPartById(DEFAULT_EQUIPPED.arms)!;

  // 1. Melee weapon or Duelist arms -> Blade Tempest
  if (weaponR.weaponSpec?.isMelee) {
    return { skill: ACTIVE_SKILLS.blade_tempest, sourcePartName: `右手: ${weaponR.name}` };
  }
  if (weaponL.weaponSpec?.isMelee) {
    return { skill: ACTIVE_SKILLS.blade_tempest, sourcePartName: `左手: ${weaponL.name}` };
  }
  if (arms.id === 'arm_blade_duelist') {
    return { skill: ACTIVE_SKILLS.blade_tempest, sourcePartName: `両腕: ${arms.name}` };
  }

  // 2. Specialized Torso Core overrides
  if (torso.id === 'torso_reactor') {
    return { skill: ACTIVE_SKILLS.hyper_beam, sourcePartName: `胴体: ${torso.name}` };
  }
  if (torso.id === 'torso_wedge') {
    return { skill: ACTIVE_SKILLS.blade_tempest, sourcePartName: `胴体: ${torso.name}` };
  }
  if (torso.id === 'torso_stealth') {
    return { skill: ACTIVE_SKILLS.emp_shockwave, sourcePartName: `胴体: ${torso.name}` };
  }
  if (torso.id === 'torso_turbine' || torso.id === 'torso_cage' || torso.id === 'torso_frost_core') {
    return { skill: ACTIVE_SKILLS.tactical_overdrive, sourcePartName: `胴体: ${torso.name}` };
  }

  // 3. Specialized Shoulder / Backpack / Arms / Head / Energy Hand Weapons
  const checkOrder: Array<{ label: string; part: PartDefinition }> = [
    { label: '肩部', part: shoulder },
    { label: '背面', part: pack },
    { label: '両腕', part: arms },
    { label: '右手', part: weaponR },
    { label: '左手', part: weaponL },
    { label: '頭部', part: head },
  ];
  for (const entry of checkOrder) {
    const hint = getPartSkillHint(entry.part);
    if (hint && hint.id !== 'overload_salvo') {
      return { skill: hint, sourcePartName: `${entry.label}: ${entry.part.name}` };
    }
  }
  for (const entry of checkOrder) {
    const hint = getPartSkillHint(entry.part);
    if (hint) {
      return { skill: hint, sourcePartName: `${entry.label}: ${entry.part.name}` };
    }
  }

  // 4. Default starting build & heavy ballistic/explosive fallback -> Overload Salvo
  return { skill: ACTIVE_SKILLS.overload_salvo, sourcePartName: `胴体: ${torso.name}` };
}

export function computeWalkerStats(
  equipped: EquippedLoadout,
  pilot?: PilotProfile | null
): ComputedWalkerStats {
  const pb = computePilotBonuses(pilot);
  const weaponR = getPartById(equipped.weaponR) ?? getPartById(DEFAULT_EQUIPPED.weaponR)!;
  const weaponL = getPartById(equipped.weaponL) ?? getPartById(DEFAULT_EQUIPPED.weaponL)!;
  const shoulder = getPartById(equipped.shoulder) ?? getPartById(DEFAULT_EQUIPPED.shoulder)!;
  const pack = getPartById(equipped.pack) ?? getPartById(DEFAULT_EQUIPPED.pack)!;
  const head = getPartById(equipped.head) ?? getPartById(DEFAULT_EQUIPPED.head)!;
  const torso = getPartById(equipped.torso) ?? getPartById(DEFAULT_EQUIPPED.torso)!;
  const arms = getPartById(equipped.arms) ?? getPartById(DEFAULT_EQUIPPED.arms)!;
  const legs = getPartById(equipped.legs) ?? getPartById(DEFAULT_EQUIPPED.legs)!;

  const hm = head.modifiers ?? {};
  const tm = torso.modifiers ?? {};
  const am = arms.modifiers ?? {};
  const lm = legs.modifiers ?? {};
  const pm = pack.modifiers ?? {};

  const legArmorMult = lm.armorMult ?? 1.0;
  const armArmorMult = am.armorMult ?? 1.0;
  const headArmorMult = hm.armorMult ?? 1.0;
  const torsoBase = tm.torsoArmorMult ?? 1.0;
  const torsoArmorMult = Math.max(0.8, torsoBase + (legArmorMult - 1.0) * 0.25);

  const defaultDef: DefenseProfile = { ballistic: 100, explosive: 100, laser: 100, piercing: 100, blunt: 100 };
  const defScale = 1 / pb.incomingDamageMult;
  const scaleDef = (d: DefenseProfile): DefenseProfile => ({
    ballistic: Math.round((d.ballistic + pb.defenseFlatBonus) * defScale),
    explosive: Math.round((d.explosive + pb.defenseFlatBonus) * defScale),
    laser: Math.round((d.laser + pb.defenseFlatBonus) * defScale),
    piercing: Math.round((d.piercing + pb.defenseFlatBonus) * defScale),
    blunt: Math.round((d.blunt + pb.defenseFlatBonus) * defScale),
  });
  const headDef = scaleDef(hm.defense ?? defaultDef);
  const torsoDef = scaleDef(tm.defense ?? defaultDef);
  const armDef = scaleDef(am.defense ?? defaultDef);
  const legDef = scaleDef(lm.defense ?? defaultDef);
  const totalDef: DefenseProfile = {
    ballistic: Math.round(headDef.ballistic * 0.15 + torsoDef.ballistic * 0.4 + armDef.ballistic * 0.2 + legDef.ballistic * 0.25),
    explosive: Math.round(headDef.explosive * 0.15 + torsoDef.explosive * 0.4 + armDef.explosive * 0.2 + legDef.explosive * 0.25),
    laser: Math.round(headDef.laser * 0.15 + torsoDef.laser * 0.4 + armDef.laser * 0.2 + legDef.laser * 0.25),
    piercing: Math.round(headDef.piercing * 0.15 + torsoDef.piercing * 0.4 + armDef.piercing * 0.2 + legDef.piercing * 0.25),
    blunt: Math.round(headDef.blunt * 0.15 + torsoDef.blunt * 0.4 + armDef.blunt * 0.2 + legDef.blunt * 0.25),
  };

  // Assembly weight affects walk speed, fuel consumption, thruster dash fuel burn, jump height, and flight thrust!
  const weaponWeight = (part: PartDefinition) =>
    part.modifiers?.weight ??
    (part.id === 'wpn_rocket' ? 14 : part.id === 'wpn_heavy_mg' ? 13 : part.id === 'wpn_sniper' ? 11 : part.id === 'wpn_laser' ? 10 : part.id === 'wpn_shotgun' ? 9 : part.id === 'wpn_smg' ? 5 : 8);
  const partWeight =
    weaponWeight(weaponR) +
    weaponWeight(weaponL) +
    (tm.weight ?? (torso.id === 'torso_heavy' ? 38 : torso.id === 'torso_turbine' ? 22 : 28)) +
    (lm.weight ?? (legs.id === 'leg_tank' ? 42 : legs.id === 'leg_heavy' ? 32 : legs.id === 'leg_hover' ? 18 : 24)) +
    (am.weight ?? (arms.id === 'arm_hydraulic' ? 20 : arms.id === 'arm_stabilizer' ? 14 : 15)) +
    (hm.weight ?? (head.id === 'head_armored' ? 13 : head.id === 'head_recon' ? 9 : 10)) +
    (pm.weight ?? (pack.id === 'pack_missile' ? 18 : pack.id === 'pack_ammo_smoke' ? 16 : pack.id === 'pack_drone' ? 13 : 11)) +
    (shoulder.modifiers?.weight ?? (shoulder.id === 'shd_rail' || shoulder.id === 'shd_missile' ? 14 : 9));

  // Standard build = 110t -> weightRatio = 1.00 -> ~20.0 min (1200s) operation!
  const STANDARD_WEIGHT = 110;
  const weightRatio = partWeight / STANDARD_WEIGHT;
  const weightSpeedFactor = Math.max(0.78, Math.min(1.16, 1.0 + (1.0 - weightRatio) * 0.34));
  const weightFuelMult = Math.max(0.58, Math.min(1.85, Math.pow(weightRatio, 1.35)));
  const effectiveFuelBurnMult = (lm.fuelBurnMult ?? 1.0) * weightFuelMult;

  const locomotion = lm.locomotion ?? 'biped';
  const baseJump = locomotion === 'hover' ? 21.5 : locomotion === 'tank' ? 14.8 : 18.6;
  const torsoJumpBonus = (tm.jumpPowerBonus ?? (torso.id === 'torso_turbine' ? 2.2 : torso.id === 'torso_heavy' ? -1.2 : 0)) + (lm.jumpPowerBonus ?? 0);
  const jumpPower = Math.max(11.5, Math.min(26.5, (baseJump + torsoJumpBonus) * weightSpeedFactor));

  const baseThrust = locomotion === 'hover' ? 52 : locomotion === 'tank' ? 41 : 46;
  const torsoThrustBonus = tm.flightThrustBonus ?? (torso.id === 'torso_turbine' ? 7.5 : torso.id === 'torso_heavy' ? -2.5 : 0);
  const packThrustBonus = pm.flightThrustBonus ?? (pack.id === 'pack_drone' ? 3.0 : pack.id === 'pack_missile' ? -1.5 : 0);
  const legThrustBonus = lm.flightThrustBonus ?? 0;
  const flightThrust = Math.max(36, Math.min(68, (baseThrust + torsoThrustBonus + packThrustBonus + legThrustBonus) * weightSpeedFactor));

  const maxFuel = Math.round(1200 + (tm.maxFuelBonus ?? 0) * 6 + (pm.maxFuelBonus ?? 0) * 6);
  const dashEfficiency = (tm.dashFuelMult ?? 1.0) * (lm.dashFuelMult ?? 1.0) * (pm.dashFuelMult ?? 1.0);
  const flightFuelBurn = Math.max(12, Math.round(24 * effectiveFuelBurnMult * (torso.id === 'torso_turbine' ? 0.82 : 1.0) * (pm.dashFuelMult ?? 1.0)));
  const dashCost = Math.max(10, Math.round(16 * effectiveFuelBurnMult));
  const dashFuelBurn = Math.max(7, Math.round(14 * effectiveFuelBurnMult * dashEfficiency));
  // Standard movement consumes 1.00 fuel/s -> 1200 / (1.0 * 1.0) = 1200s = 20.0 min
  const estimatedMinutes = Math.round((maxFuel / Math.max(0.3, effectiveFuelBurnMult)) / 6) / 10;
  const resolvedSkill = resolveActiveSkill(equipped);
  const effectiveSkillCooldown = Math.round(resolvedSkill.skill.cooldown * pb.skillCooldownMult * 10) / 10;

  return {
    weaponR,
    weaponRSpec: weaponR.weaponSpec ?? getPartById(DEFAULT_EQUIPPED.weaponR)!.weaponSpec!,
    weaponL,
    weaponLSpec: weaponL.weaponSpec ?? getPartById(DEFAULT_EQUIPPED.weaponL)!.weaponSpec!,
    shoulder,
    shoulderSpec: shoulder.shoulderSpec ?? getPartById(DEFAULT_EQUIPPED.shoulder)!.shoulderSpec!,
    pack,
    backpackSpec: pack.backpackSpec ?? getPartById(DEFAULT_EQUIPPED.pack)!.backpackSpec!,
    head,
    torso,
    arms,
    legs,
    locomotion,
    weight: partWeight,
    speedMult: (lm.speedMult ?? 1.0) * (tm.speedMult ?? 1.0) * weightSpeedFactor * pb.moveSpeedMult,
    accelMult: (lm.accelMult ?? 1.0) * weightSpeedFactor,
    fuelBurnMult: effectiveFuelBurnMult,
    weightFuelMult,
    estimatedMinutes,
    dashCooldown: (lm.dashCooldown ?? 1.05) * Math.max(0.82, Math.min(1.25, weightRatio)),
    // Rebalanced thruster dash multiplier around the faster normal movement baseline (~31.4 m/s standard)
    dashMult:
      (1.62 + Math.max(0, (lm.dashMult ?? 2.45) - 1.5) * 0.54) *
      (pm.dashMult ?? 1.0) *
      Math.max(0.9, Math.min(1.14, weightSpeedFactor)) *
      pb.dashSpeedMult,
    dashCost,
    dashFuelBurn,
    jumpPower,
    flightThrust,
    flightFuelBurn,
    legArmorMult,
    armArmorMult,
    headArmorMult,
    torsoArmorMult,
    headDef,
    torsoDef,
    armDef,
    legDef,
    totalDef,
    headDefense: avgDef(headDef),
    torsoDefense: avgDef(torsoDef),
    armDefense: avgDef(armDef),
    legDefense: avgDef(legDef),
    totalDefense: avgDef(totalDef),
    damageMult: am.damageMult ?? 1.0,
    reloadMult: am.reloadMult ?? 1.0,
    spreadMult: (am.spreadMult ?? 1.0) * (lm.spreadMult ?? 1.0) * (hm.spreadMult ?? 1.0) * pb.rangedSpreadMult,
    radarBonus: (hm.radarBonus ?? 0) + pb.radarBonus,
    crtNoiseMult: hm.crtNoiseMult ?? 1.0,
    toxicResist: hm.toxicResist ?? 0,
    maxFuel,
    ammoCapMult: pm.ammoCapMult ?? 1.0,
    coolingMult: (tm.coolingMult ?? 1.0) * (pm.coolingMult ?? 1.0) * (am.coolingMult ?? 1.0) * pb.coolingMult,
    rangedDamageMult: pb.rangedDamageMult,
    rangedRecoilMult: pb.rangedRecoilMult,
    meleeDamageMult: pb.meleeDamageMult,
    meleeLungeMult: pb.meleeLungeMult,
    meleeCooldownMult: pb.meleeCooldownMult,
    dashHeatMult: pb.dashHeatMult,
    overheatLimit: pb.overheatLimit,
    overheatRecoveryMult: pb.overheatRecoveryMult,
    incomingDamageMult: pb.incomingDamageMult,
    skillCooldownMult: pb.skillCooldownMult,
    ordnanceCooldownMult: pb.ordnanceCooldownMult,
    effectiveSkillCooldown,
    activeSkill: resolvedSkill.skill,
    activeSkillSource: resolvedSkill.sourcePartName,
  };
}

export interface WingmanPreset {
  id: WingmanPresetId;
  name: string;
  roleLabel: string;
  description: string;
  archetype: WalkerArchetype;
  armorTint: number;
  accentTint: number;
  visorColor: number;
  engageRange: number;
  aiFireInterval: number;
  loadout: EquippedLoadout;
}

export const WINGMAN_PRESETS: WingmanPreset[] = [
  {
    id: 'iron_mole',
    name: '2号機 アイアンモグラ',
    roleLabel: '汎用援護型',
    description: '30mm機関砲と補助煙幕を備えた堅実な中距離支援機。前線維持と援護射撃に優れる。',
    archetype: 'trooper',
    armorTint: 0x455961,
    accentTint: 0x8a7952,
    visorColor: 0x67f0ff,
    engageRange: 48,
    aiFireInterval: 0.44,
    loadout: {
      weaponR: 'wpn_autocannon',
      weaponL: 'wpn_smg',
      shoulder: 'shd_cannon',
      pack: 'pack_smoke',
      head: 'head_std',
      torso: 'torso_std',
      arms: 'arm_std',
      legs: 'leg_std',
    },
  },
  {
    id: 'swift_falcon',
    name: '2号機 スウィフトハヤブサ',
    roleLabel: '軽装斥候・ホバー型',
    description: '高機動ホバー脚と軽量タービンを搭載。高速遊撃と広域レーダー索敵、連射牽制が得意。',
    archetype: 'recon',
    armorTint: 0x526b78,
    accentTint: 0x3596a8,
    visorColor: 0x3bf5ff,
    engageRange: 44,
    aiFireInterval: 0.24,
    loadout: {
      weaponR: 'wpn_smg',
      weaponL: 'wpn_smg',
      shoulder: 'shd_flare',
      pack: 'pack_drone',
      head: 'head_recon',
      torso: 'torso_turbine',
      arms: 'arm_stabilizer',
      legs: 'leg_hover',
    },
  },
  {
    id: 'long_kestrel',
    name: '2号機 ケストレル・アイ',
    roleLabel: '長距離狙撃・レーザー型',
    description: '精密光学センサーと収束レーザー・電磁レールを装備。遠距離から重装甲敵を狙撃する。',
    archetype: 'sniper',
    armorTint: 0x435244,
    accentTint: 0xa68d42,
    visorColor: 0x7eff63,
    engageRange: 72,
    aiFireInterval: 0.92,
    loadout: {
      weaponR: 'wpn_laser',
      weaponL: 'wpn_sniper',
      shoulder: 'shd_rail',
      pack: 'pack_smoke',
      head: 'head_recon',
      torso: 'torso_turbine',
      arms: 'arm_stabilizer',
      legs: 'leg_std',
    },
  },
  {
    id: 'hailstorm_v',
    name: '2号機 ヘイルストーム',
    roleLabel: '砲撃・ミサイル支援型',
    description: '連装ロケット砲と肩部・背面ミサイルポッドで広範囲爆撃を行う重火力支援機。',
    archetype: 'artillery',
    armorTint: 0x6e5c3e,
    accentTint: 0xb3692c,
    visorColor: 0xffb83d,
    engageRange: 62,
    aiFireInterval: 1.25,
    loadout: {
      weaponR: 'wpn_rocket',
      weaponL: 'wpn_autocannon',
      shoulder: 'shd_missile',
      pack: 'pack_missile',
      head: 'head_armored',
      torso: 'torso_heavy',
      arms: 'arm_hydraulic',
      legs: 'leg_heavy',
    },
  },
  {
    id: 'breaker_bull',
    name: '2号機 ブレイカーブル',
    roleLabel: '重装近接強襲型',
    description: '重装甲キャタピラと散弾スラグ砲で敵陣へ突入する盾役。陽動指示で真価を発揮。',
    archetype: 'bruiser',
    armorTint: 0x6b3a34,
    accentTint: 0x423d3c,
    visorColor: 0xff5a3d,
    engageRange: 34,
    aiFireInterval: 0.72,
    loadout: {
      weaponR: 'wpn_shotgun',
      weaponL: 'wpn_heavy_mg',
      shoulder: 'shd_cannon',
      pack: 'pack_ammo_smoke',
      head: 'head_armored',
      torso: 'torso_heavy',
      arms: 'arm_hydraulic',
      legs: 'leg_tank',
    },
  },
];

export const MINE_BLAST_RADIUS = 7.8;

export function getPartBlastRadius(part: PartDefinition): number {
  if (part.weaponSpec) {
    return part.weaponSpec.blastRadius ?? part.weaponSpec.splashRadius ?? 0;
  }
  if (part.shoulderSpec) {
    if (part.shoulderSpec.kind === 'flare') return 0;
    return part.shoulderSpec.blastRadius ?? part.shoulderSpec.splashRadius ?? 0;
  }
  if (part.backpackSpec) {
    return part.backpackSpec.blastRadius ?? part.backpackSpec.splashRadius ?? 0;
  }
  return 0;
}

export function isValidWingmanPreset(id: string): id is WingmanPresetId {
  return WINGMAN_PRESETS.some((p) => p.id === id);
}

export function getWingmanPreset(id: WingmanPresetId): WingmanPreset {
  return WINGMAN_PRESETS.find((p) => p.id === id) ?? WINGMAN_PRESETS[0];
}

export function pickSalvageDropForCrate(crateId: string): string {
  switch (crateId) {
    case 'loot_1':
      return Math.random() < 0.4 ? (Math.random() < 0.5 ? 'wpn_laser_blade' : 'wpn_assault_shotgun') : 'salvage_servo';
    case 'loot_4':
      return Math.random() < 0.45 ? (Math.random() < 0.5 ? 'leg_reverse_joint' : 'leg_boost_biped') : 'salvage_alloy';
    case 'loot_7':
      return Math.random() < 0.4 ? (Math.random() < 0.5 ? 'torso_reactor' : 'torso_wedge') : 'salvage_core';
    case 'loot_8': {
      const pool = [
        'wpn_laser_blade',
        'wpn_twin_laser',
        'wpn_heavy_railgun',
        'wpn_heavy_scatter',
        'wpn_laser_shotgun',
        'wpn_hand_missile',
        'wpn_heavy_hand_missile',
        'wpn_cluster_bomblet',
        'shd_carpet_bomber',
        'pack_scatter_pod',
        'shd_twin_plasma',
        'pack_shield_drone',
        'torso_cage',
        'arm_blade_duelist',
        'leg_quad_thruster',
        'salvage_core',
      ];
      return pool[Math.floor(Math.random() * pool.length)];
    }
    case 'loot_11':
      return Math.random() < 0.45 ? (Math.random() < 0.5 ? 'head_visor_wide' : 'head_crest_cmd') : 'salvage_optic';
    default:
      return 'salvage_servo';
  }
}

export function pickSalvageDropForEnemyKill(): string {
  const r = Math.random();
  if (r < 0.44) return 'salvage_servo';
  if (r < 0.70) return 'salvage_optic';
  if (r < 0.86) return 'salvage_alloy';
  const bonusPool = [
    'wpn_laser_blade',
    'wpn_twin_laser',
    'wpn_heavy_railgun',
    'wpn_flamer',
    'wpn_pulse_rifle',
    'wpn_assault_shotgun',
    'wpn_heavy_scatter',
    'wpn_laser_shotgun',
    'wpn_hand_missile',
    'wpn_heavy_hand_missile',
    'wpn_micro_hand_missile',
    'wpn_cluster_bomblet',
    'wpn_flechette_spreader',
    'arm_blade_duelist',
    'arm_bastion',
    'arm_longbarrel',
    'shd_twin_plasma',
    'shd_cluster',
    'shd_carpet_bomber',
    'head_visor_wide',
    'head_crest_cmd',
    'head_siege_dome',
    'torso_reactor',
    'torso_wedge',
    'torso_cage',
    'leg_reverse_joint',
    'leg_quad_thruster',
    'leg_fortress_tread',
    'pack_shield_drone',
    'pack_scatter_pod',
    'salvage_core',
  ];
  return bonusPool[Math.floor(Math.random() * bonusPool.length)];
}

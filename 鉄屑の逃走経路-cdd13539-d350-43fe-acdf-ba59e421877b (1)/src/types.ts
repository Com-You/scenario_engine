import { EquippedLoadout } from './parts.js';
import { PilotProfile, PilotTraitId } from './pilot.js';

export type ScreenMode = 'title' | 'prep' | 'frontline' | 'survival' | 'arena' | 'esports' | 'esports_world' | 'terraform' | 'warlord' | 'commander' | 'commander_battle' | 'cutscene' | 'playing' | 'gameover' | 'ending';

export type AudioMode = 'standard' | 'enhanced' | 'off';

export type PilotGender = 'male' | 'female';

export type WingmanOrder = 'cover' | 'follow' | 'decoy' | 'move' | 'hold';

export type ExtractionRouteId = 'gate' | 'drain' | 'cargo';

export type LootKind = 'scrap' | 'intel' | 'supply' | 'armory' | 'fuel_pod' | 'enemy_drop';

export type WalkerArchetype = 'player' | 'trooper' | 'recon' | 'sniper' | 'artillery' | 'bruiser' | 'heavy' | 'tank';

export type WingmanPresetId = 'iron_mole' | 'swift_falcon' | 'long_kestrel' | 'hailstorm_v' | 'breaker_bull';

export type MapId = 'rustbelt' | 'highway' | 'outpost' | 'frostbase' | 'reactor' | 'scrapyard';

export type BattleModeId = 'story' | 'frontline' | 'survival' | 'arena' | 'esports' | 'esports_world' | 'terraform' | 'warlord';

export type EnemyArchetypeRole = 'trooper' | 'recon' | 'sniper' | 'artillery' | 'bruiser' | 'heavy' | 'tank';

export type MissionType = 'annihilation' | 'destroy_targets' | 'ace_strike' | 'defense' | 'multi_phase';

export const MISSION_TYPE_LABELS: Record<MissionType, string> = {
  annihilation: '殲滅戦',
  destroy_targets: '拠点破壊',
  ace_strike: '強襲・エース戦',
  defense: '防衛戦',
  multi_phase: '複合制圧戦',
};

export interface MissionTargetConfig {
  id: string;
  label: string;
  kind: 'relay' | 'radar' | 'reactor' | 'battery';
  x: number;
  y: number;
  z: number;
  maxHp: number;
  bounty: number;
}

export interface DefenseWaveConfig {
  delaySec: number;
  announceText: string;
  spawns: Array<{
    x: number;
    z: number;
    role: EnemyArchetypeRole;
    variantId?: string;
  }>;
}

export interface DefenseMissionConfig {
  label: string;
  x: number;
  z: number;
  maxHp: number;
  durationSec: number;
  waves: DefenseWaveConfig[];
}

export interface MapScenarioConfig {
  id: MapId;
  name: string;
  code: string;
  difficulty: string;
  situation: string;
  tacticalHint: string;
  radioIntro: string;
  routeSummaries: [string, string, string];
  skyColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  playerSpawn: [number, number];
  wingmanSpawn: [number, number];
  enemySpawns: Array<[number, number, number, number, EnemyArchetypeRole]>;
  ambushSpots: Array<[number, number]>;
}

export const MAP_SCENARIOS: MapScenarioConfig[] = [
  {
    id: 'rustbelt',
    name: '廃鉱精錬所・第09戦区',
    code: 'SECTOR-09 // RUSTBELT',
    difficulty: '標準 ★☆☆',
    situation: '重工業精錬所と多層高架が連なる第09戦区。停戦緩衝エリアを占拠したCRC企業警備隊と先遣隊長機を殲滅し、戦区を制圧せよ。',
    tacticalHint: '高速移動とスラスターダッシュで敵の包囲を崩しつつ、工場棟の遮蔽を使って各個撃破せよ。補給箱で弾薬・装甲を補充可能。',
    radioIntro: '第09精錬所へ降下完了。CRC企業警備隊の展開を確認――敵部隊と先遣隊長機を殲滅し、戦区を制圧せよ！',
    routeSummaries: [
      '■ 作戦種別【殲滅戦】: 戦区内のCRC警備部隊および先遣隊長機をすべて撃破せよ。',
      '■ 戦術ポイント: 敵残存数が減ると3Dマーカーとコンパスで位置を自動補足する。',
      '■ 戦場補給: 工場棟や高架上の補給箱・武器庫を回収すれば弾薬補充・簡易修理と報酬獲得が可能。',
    ],
    skyColor: 0x4b453a,
    fogDensity: 0.0022,
    sunColor: 0xffe6c2,
    sunIntensity: 3.2,
    hemiSky: 0xd8ceb8,
    hemiGround: 0x4a4236,
    playerSpawn: [-10.0, 220],
    wingmanSpawn: [10.0, 224],
    enemySpawns: [
      [-28, 128, 32, 128, 'trooper'],
      [-88, 72, -88, 140, 'recon'],
      [88, 64, 96, 136, 'bruiser'],
      [-52, -8, 48, -8, 'trooper'],
      [-120, -28, -120, 44, 'sniper'],
      [120, -32, 120, 40, 'artillery'],
      [0, -96, 36, -96, 'heavy'],
      [-42, 104, 24, 104, 'tank'],
      [64, 24, -18, 24, 'tank'],
    ],
    ambushSpots: [
      [48, 168],
      [-52, 160],
      [0, 140],
    ],
  },
  {
    id: 'highway',
    name: '崩落都市・高架高速渓谷',
    code: 'SECTOR-14 // SKYWAY CANYON',
    difficulty: '中難度 ★★☆',
    situation: '砲撃で分断された旧首都の二層環状高架と廃ビル街。黒鉄監査局が張り巡らせた3基の「妨害中継塔」を破壊し、封鎖網を粉砕せよ。',
    tacticalHint: '妨害中継塔は高架周辺に3基配置されている。爆発物や近接ブレードで素早く破壊し、狙撃エース「ファントム・アイ」の射線を回避せよ！',
    radioIntro: '崩落高架渓谷へ突入！ 監査局の妨害中継塔3基をレーダー捕捉――立体機動で全基破壊せよ！',
    routeSummaries: [
      '■ 作戦種別【拠点破壊】: 高架渓谷に展開された「妨害中継塔」3基をすべて破壊せよ。',
      '■ 戦術ポイント: 飛行スラスターで高架上へ跳び上がれば、中継塔と敵狙撃機を有利な高度から叩ける。',
      '■ 撃破ボーナス: 特務狙撃手「★ファントム・アイ」を撃破すると限定パーツと高額報奨を獲得。',
    ],
    skyColor: 0x363e48,
    fogDensity: 0.0020,
    sunColor: 0xdce8ff,
    sunIntensity: 2.9,
    hemiSky: 0x9eb4cc,
    hemiGround: 0x30353b,
    playerSpawn: [-10.0, 250],
    wingmanSpawn: [10.0, 250],
    enemySpawns: [
      [-44, 152, 44, 152, 'recon'],
      [-88, 60, -88, -28, 'bruiser'],
      [88, 64, 88, -24, 'bruiser'],
      [-156, -16, -156, 72, 'sniper'],
      [156, -24, 156, 68, 'sniper'],
      [0, -32, 44, -32, 'trooper'],
      [-28, -124, 44, -124, 'heavy'],
      [-124, -148, -64, -148, 'artillery'],
      [124, -152, 68, -152, 'recon'],
      [-36, 92, 36, 92, 'tank'],
      [0, -82, 56, -82, 'tank'],
    ],
    ambushSpots: [
      [-56, 190],
      [56, 186],
      [0, 124],
    ],
  },
  {
    id: 'outpost',
    name: '砂塵要塞・赤砂レーダー基地',
    code: 'SECTOR-21 // RED-DUST CITADEL',
    difficulty: '高難度 ★★★',
    situation: '赤砂の盆地に築かれたNDC前線レーダー要塞。厚い砲兵防衛線を突破し、要塞レーダー中枢と司令官「レッド・ウォードン」を討ち取れ！',
    tacticalHint: '高速スラスター機動で砲撃機の弾幕を掻い潜り、要塞中枢のレーダーコア破壊と司令官機とのエース決戦を制せよ！',
    radioIntro: '赤砂レーダー要塞へ降下完了！ 目標は中央の「要塞レーダー中枢」と司令官「レッド・ウォードン」――強襲を開始せよ！',
    routeSummaries: [
      '■ 作戦種別【強襲・エース戦】: 「要塞レーダー中枢」を破壊し、司令官「★レッド・ウォードン」を撃破せよ。',
      '■ 戦術ポイント: 僚機に「陽動」や「援護」を指示して砲兵機の射線を分散させると戦いやすい。',
      '■ ボス警戒: 司令官機は重装甲・高火力。側背面への回り込みや高周波ブレードが有効だ。',
    ],
    skyColor: 0x6b4b32,
    fogDensity: 0.0019,
    sunColor: 0xffd296,
    sunIntensity: 3.5,
    hemiSky: 0xe6be91,
    hemiGround: 0x5c3c24,
    playerSpawn: [-10.0, 250],
    wingmanSpawn: [10.0, 250],
    enemySpawns: [
      [-56, 148, 56, 148, 'recon'],
      [-132, 36, -132, -48, 'artillery'],
      [132, 36, 132, -48, 'artillery'],
      [-40, 44, 40, 44, 'trooper'],
      [0, -40, 32, -40, 'heavy'],
      [-108, -124, -44, -124, 'sniper'],
      [108, -124, 44, -124, 'bruiser'],
      [0, -172, 44, -172, 'heavy'],
      [-76, 88, 76, 88, 'tank'],
      [0, -112, 64, -112, 'tank'],
    ],
    ambushSpots: [
      [-64, 196],
      [64, 196],
      [0, 168],
    ],
  },
  {
    id: 'frostbase',
    name: '凍土の補給基地・極寒燃料廠',
    code: 'SECTOR-27 // FROSTBASE DEPOT',
    difficulty: '高難度 ★★☆',
    situation: '吹雪に閉ざされた極北の燃料廠。機密台帳を積んで不時着した味方輸送艇「グレイ・アーク」を、監査局の3波にわたる猛攻から死守せよ！',
    tacticalHint: '敵部隊は輸送艇を優先攻撃してくる。先制攻撃でヘイトを引きつけ、第3波で現れる副官「シルバー・ウルフ」を迎え撃て！',
    radioIntro: '凍土補給基地へ着地！ 味方輸送艇「グレイ・アーク」の離陸準備完了まで90秒――監査局の攻勢から死守せよ！',
    routeSummaries: [
      '■ 作戦種別【防衛戦】: 味方輸送艇「グレイ・アーク」を90秒間守り抜け（全3波の撃退でも即時制圧）。',
      '■ 戦術ポイント: 輸送艇に接近する敵機を優先撃破せよ。攻撃を当てれば敵の照準を自機へ引きつけられる。',
      '■ 評価ボーナス: 輸送艇の残存耐久度が高いほど作戦評価ボーナスが増加する。',
    ],
    skyColor: 0x9aaec2,
    fogDensity: 0.0025,
    sunColor: 0xe8f3ff,
    sunIntensity: 2.7,
    hemiSky: 0xd9ecff,
    hemiGround: 0x5c6d7d,
    playerSpawn: [-14.0, 136],
    wingmanSpawn: [14.0, 136],
    enemySpawns: [
      [-48, 36, -12, 108, 'recon'],
      [48, 36, 12, 108, 'trooper'],
      [0, 16, 0, 104, 'bruiser'],
      [-32, 20, 32, 20, 'tank'],
    ],
    ambushSpots: [
      [-68, 84],
      [68, 84],
      [0, 48],
    ],
  },
  {
    id: 'reactor',
    name: '地下反応炉跡・深部冷却区画',
    code: 'SECTOR-33 // SUBTERRANEAN REACTOR',
    difficulty: '極限 ★★★',
    situation: '監査局が暴走させた旧発電所の巨大地下反応炉。まず「過負荷冷却制御装置」3基を破壊して暴走を止め、続いて立ち塞がる宿敵クロガネを倒せ！',
    tacticalHint: 'PHASE 1では立体機動で上層・深部の制御装置3基を素早く破壊。PHASE 2で出現する「黒鉄の猟犬」との高速機動戦に備えよ！',
    radioIntro: '地下反応炉へ突入！ まず過負荷状態の冷却制御装置3基を破壊し、炉心暴走を止めろ！',
    routeSummaries: [
      '■ 作戦種別【複合制圧戦】: PHASE 1 制御装置3基破壊 → PHASE 2 宿敵「★ヴァルター・クロガネ」撃破。',
      '■ 戦術ポイント: 制御装置の一部は上層キャットウォークに配置。飛行スラスターを活用せよ。',
      '■ ボス警戒: PHASE 2突入と同時にクロガネ機が出現。冷却柱を盾にしながら決戦を制せ！',
    ],
    skyColor: 0x24313b,
    fogDensity: 0.0020,
    sunColor: 0xbce6f7,
    sunIntensity: 3.1,
    hemiSky: 0xa4c8dc,
    hemiGround: 0x4e606e,
    playerSpawn: [-10.0, 236],
    wingmanSpawn: [10.0, 236],
    enemySpawns: [
      [-32, 148, 32, 148, 'bruiser'],
      [-88, 60, -88, -48, 'trooper'],
      [88, 60, 88, -48, 'recon'],
      [-164, 28, -164, -56, 'sniper'],
      [164, 28, 164, -56, 'artillery'],
      [0, -88, 36, -88, 'heavy'],
      [-48, 88, 48, 88, 'tank'],
    ],
    ambushSpots: [
      [-48, 184],
      [48, 184],
      [0, 152],
    ],
  },
  {
    id: 'scrapyard',
    name: '海岸の解体場・錆船ドック跡',
    code: 'SECTOR-40 // COASTAL SCRAPYARD',
    difficulty: '最終決戦 ★★★',
    situation: '座礁した巨大輸送船が並ぶ海岸解体場。沿岸封鎖砲台2基を破壊して突破口を開き、最終仕様のクロガネ「黒鉄の猟犬・改」と決着をつけろ！',
    tacticalHint: 'PHASE 1で沿岸砲台2基を撃破すると、PHASE 2で最終ボス「クロガネ・改」と粛清精鋭隊が出撃。最強の機体で全戦記を締めくくれ！',
    radioIntro: '錆船ドックへ展開完了！ まず海岸線を封鎖する沿岸砲台2基を破壊せよ――これが最後の戦いだ！',
    routeSummaries: [
      '■ 作戦種別【最終総力戦】: PHASE 1 沿岸砲台2基破壊 → PHASE 2 最終ボス「★クロガネ・改」撃破。',
      '■ 戦術ポイント: 座礁船の甲板やコンテナを遮蔽に使い、包囲されないよう機動し続けよ。',
      '■ 最終決戦: クロガネ最終仕様を撃破すれば12年の辺境戦記が完全制覇となる！',
    ],
    skyColor: 0x6c7c85,
    fogDensity: 0.0020,
    sunColor: 0xf7e6cc,
    sunIntensity: 3.0,
    hemiSky: 0xb8ccd6,
    hemiGround: 0x4a4c44,
    playerSpawn: [-10.0, 240],
    wingmanSpawn: [10.0, 240],
    enemySpawns: [
      [-52, 144, 52, 144, 'recon'],
      [-124, 48, -124, -44, 'bruiser'],
      [28, 44, 28, -56, 'trooper'],
      [-172, -112, -116, -112, 'sniper'],
      [164, 36, 164, -48, 'sniper'],
      [12, -132, -44, -132, 'heavy'],
      [112, -144, 56, -144, 'artillery'],
      [-68, 96, 68, 96, 'tank'],
      [64, -84, -36, -84, 'tank'],
    ],
    ambushSpots: [
      [-60, 188],
      [60, 188],
      [0, 156],
    ],
  },
];

export function isValidMapId(id: string): id is MapId {
  return MAP_SCENARIOS.some((m) => m.id === id);
}

export function getMapScenario(id: MapId): MapScenarioConfig {
  return MAP_SCENARIOS.find((m) => m.id === id) ?? MAP_SCENARIOS[0];
}

export interface ArmorParts {
  head: number;   // 0..100 (sensor clarity, radar range)
  arms: number;   // 0..100 (fire rate & accuracy)
  torso: number;  // 0..100 (core integrity; <=0 triggers emergency eject)
  legs: number;   // 0..100 (movement speed & dash)
}

export type PrepOptionId =
  | 'bribe'
  | 'jamming'
  | 'blackmarket'
  | 'depot_raid'
  | 'armor_sabotage'
  | 'false_flag';

export interface PrepOptionConfig {
  id: PrepOptionId;
  category: 'intel' | 'sabotage';
  riskLevel: 'low' | 'mid' | 'high';
  name: string;
  cost: number;
  successRate: number; // 0..1
  benefitText: string;
  riskText: string;
}

export interface PrepOutcome {
  id: PrepOptionId;
  name: string;
  success: boolean;
  summary: string;
}

export interface PersistentSave {
  schemaVersion: number;
  credits: number;
  missions: number;
  extractions: number;
  bestProfit: number;
  equipped: EquippedLoadout;
  inventory: Record<string, number>;
  wingmanPreset: WingmanPresetId;
  selectedMap: MapId;
  unlockedChapter: number;
  clearedChapters: MapId[];
  pilot: PilotProfile;
  audioMode?: AudioMode;
}

export interface MissionResult {
  extracted: boolean;
  routeName: string;
  lootValue: number;
  intelCount: number;
  intelBonus: number;
  routeAdjustment: number;
  repairCost: number;
  netProfit: number;
  kills: number;
  eliteKills: number;
  aceKills: number;
  targetsDestroyed: number;
  leadTorsoPct: number;
  onFootEscape: boolean;
  salvagedParts: string[];
  mapId?: MapId;
  chapterNum?: number;
  modeId?: BattleModeId;
  autoResolved?: boolean;
  pluginPayload?: Record<string, unknown>;
}

export interface ObjectiveCheckItem {
  label: string;
  done: boolean;
  progressText: string;
}

export interface GameStateSnapshot {
  screen: ScreenMode;
  modeId?: BattleModeId;
  survivalStage?: number;
  survivalBestStage?: number;
  survivalTotalKills?: number;
  terraformProgress?: number;
  terraformPhase?: number;
  warlordCastles?: number;
  warlordYear?: number;
  allyUnitsAlive?: number;
  allyUnitsTotal?: number;
  backupWalkersLeft?: number;
  mapId: MapId;
  chapterNum: number;
  missionType?: MissionType;
  missionPhase?: number;
  targetsRemaining?: number;
  defenseHpPct?: number | null;
  defenseTimeLeft?: number | null;
  waveCurrent?: number;
  waveTotal?: number;
  missionClearTimer?: number;
  missionClearedAwaitingProceed?: boolean;
  missionClearHoldProgress?: number;
  score: number;
  lives: number;
  credits: number;
  lootValue: number;
  intelCount: number;
  kills: number;
  pilotLevel?: number;
  pilotSp?: number;
  pilotTrait?: PilotTraitId;
  onFoot: boolean;
  activeUnit: 'lead' | 'wingman' | 'pilot';
  wingmanOrder: WingmanOrder;
  wingmanPreset: WingmanPresetId;
  wingmanAlive?: boolean;
  wingmanTorsoHp?: number;
  dismountedWalkerId?: 'lead' | 'wingman' | null;
  spareWalkerAvailable?: boolean;
  rearBasePos?: { x: number; z: number } | null;
  bgmTrack: string;
  audioMode?: AudioMode;
  extractionProgress: number;
  extractionRoute: ExtractionRouteId | null;
  objectiveComplete?: boolean;
  clearConditionSummary?: string;
  equippedWeapon: string;
  salvageCount: number;
  enemyPilotsAlive: number;
  lootSpotsRemaining: number;
  rivalsExtracting: number;
  rivalsExtracted: number;
  mapLimit: number;
  gamepadConnected?: boolean;
  debugMode?: boolean;
  debugLogCount?: number;
  player: {
    x: number;
    y: number;
    z: number;
    torsoHp: number;
    headHp?: number;
    fuel: number;
    maxFuel: number;
    weight: number;
    ammo: number;
    dashing?: boolean;
    shotDashing?: boolean;
    shotDashCooldown?: number;
    normalDashMode?: boolean;
    skillId?: string;
    skillName?: string;
    skillCooldown?: number;
    skillMaxCooldown?: number;
    overdriveTimer?: number;
  };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  setDebugMode?(enabled: boolean): void;
  debugTeleport?(x: number, z: number): void;
  debugEject?(): void;
  debugSwitchUnit?(): void;
  debugStartMission?(): void;
  debugKillNearestEnemy?(): void;
  debugCompleteObjective?(): void;
  debugSetMap?(mapId: MapId): void;
  debugEquipWeapon?(slot: 'weaponR' | 'weaponL' | 'shoulder' | 'pack' | 'head' | 'torso' | 'arms' | 'legs', partId: string): void;
  debugUnlockAllChapters?(): void;
  debugOpenCutscene?(chapterNum?: number, mode?: 'briefing' | 'epilogue'): void;
  debugOpenEnding?(phase?: 'aftermath' | 'credits' | 'finale'): void;
  debugTriggerSkill?(): boolean;
  debugGrantPilotXp?(xp?: number): void;
  debugDamageWingman?(amount?: number): void;
  debugSetPartHp?(part: keyof ArmorParts, hp: number): void;
  debugTriggerRadioChatter?(category: string, force?: boolean): boolean;
  debugSetAudioMode?(mode: AudioMode): void;
  debugOpenFrontline?(): void;
  debugStartFrontlineBattle?(isBaseDefense?: boolean): void;
  debugWithdrawFrontline?(): void;
  debugStartSurvival?(): void;
  debugPickSurvivalDraft?(index?: number): void;
  debugOpenArena?(): void;
  debugStartArenaMatch?(rank?: number): void;
  debugOpenTerraform?(): void;
  debugStartTerraformMission?(missionIndex?: number): void;
  debugOpenWarlord?(): void;
  debugStartWarlordBattle?(): void;
  debugOpenCommander?(): void;
  debugStartCommanderBattle?(): void;
  debugBeginCommanderCombat?(): void;
  debugCommanderOrderAllAssault?(): void;
  debugCommanderTriggerSkill?(skillId: 'overdrive' | 'smoke' | 'resupply' | 'focus_fire'): boolean;
  debugCommanderAddWaypoints?(pts: Array<{ x: number; z: number }>): void;
  debugCommanderSetAllyAi?(enabled: boolean): void;
  debugCommanderSetCameraMode?(mode: 'free' | 'follow' | 'overview'): void;
  debugCommanderSetPlayerParticipates?(enabled: boolean, squadIndex?: number): void;
  debugCommanderOpenCustomize?(slot?: string): void;
  debugCommanderCloseCustomize?(): void;
  debugCommanderEquipPart?(slot: string, partId: string): boolean;
  debugCommanderGetLoadout?(): {
    weaponR: string;
    weaponL: string;
    shoulder: string;
    pack: string;
    head: string;
    torso: string;
    arms: string;
    legs: string;
  };
  debugCommanderTriggerPlayerSkill?(): boolean;
  debugCommanderToggleTacticalMap?(): void;
  debugCommanderForceAiDisobey?(): void;
  debugOpenEsports?(): void;
  debugStartEsportsMatch?(chapterNum?: number): void;
  debugOpenEsportsDialogue?(chapterNum?: number): void;
  debugOpenEsportsEnding?(): void;
  debugOpenEsportsWorld?(): void;
  debugStartEsportsWorldMatch?(chapterNum?: number): void;
  debugOpenEsportsWorldDialogue?(chapterNum?: number): void;
  debugOpenEsportsWorldEnding?(): void;
}

export const PREP_OPTIONS: PrepOptionConfig[] = [
  {
    id: 'bribe',
    category: 'intel',
    riskLevel: 'low',
    name: '哨戒ルート買収・先行偵察',
    cost: 350,
    successRate: 0.80,
    benefitText: '成功時: 敵哨戒機を2機削減、初期レーダー探知範囲 +40m。',
    riskText: '失敗時(20%): 買収が露見し、降下地点周辺に迎撃伏兵2機配備＋初期警戒度 +25%。',
  },
  {
    id: 'jamming',
    category: 'sabotage',
    riskLevel: 'mid',
    name: '広域通信ジャミング',
    cost: 450,
    successRate: 0.70,
    benefitText: '成功時: 敵の射撃精度 -35%・索敵力 -28%、追撃部隊の展開閾値を緩和(警戒度85%)。',
    riskText: '失敗時(30%): 逆探知され初期警戒度 +32%、敵索敵力 +30%、追撃展開が早まる(警戒度55%)。',
  },
  {
    id: 'blackmarket',
    category: 'intel',
    riskLevel: 'low',
    name: '前線補給ポッド投下',
    cost: 350,
    successRate: 0.80,
    benefitText: '成功時: 降下地点付近に大型補給ポッド(全補給+350CR)と追加武器庫クレート1基を配置。',
    riskText: '失敗時(20%): 投下信号を傍受され、付近に武装迎撃機1機が待ち伏せ＋警戒度 +20%。',
  },
  {
    id: 'depot_raid',
    category: 'intel',
    riskLevel: 'mid',
    name: '敵補給線傍受・物資強奪座標',
    cost: 500,
    successRate: 0.65,
    benefitText: '成功時: 全クレート価値 +35%、高級武器庫＆修理ポッド2基追加、敵撃破時の物資・部品ドロップ大幅増。',
    riskText: '失敗時(35%): 座標奪取が発覚し戦区の補給箱が一部撤収、重装甲護衛機＋斥候の2機が早期警戒で投入。',
  },
  {
    id: 'armor_sabotage',
    category: 'sabotage',
    riskLevel: 'mid',
    name: '敵整備廠への破壊工作',
    cost: 600,
    successRate: 0.60,
    benefitText: '成功時: 全敵機(重装甲・エース含む)の初期装甲 -22%、追撃増援の投入規模を縮小(3→2機)。',
    riskText: '失敗時(40%): 工作班が摘発され重装甲迎撃機1機が初期配備に追加、追撃増援が4機編成へ増強。',
  },
  {
    id: 'false_flag',
    category: 'sabotage',
    riskLevel: 'high',
    name: '偽装緊急命令・エース誘引工作',
    cost: 750,
    successRate: 0.50,
    benefitText: '成功時: 敵司令網を攪乱し哨戒機3機削減、全撃破報奨 +40%、エース機の初期耐久 -20%＆特務ドロップ増。',
    riskText: '失敗時(50%): 最高警戒態勢へ突入(警戒度+48%)、重装甲含む精鋭迎撃小隊3機が開幕強襲＆エース機強化！',
  },
];

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave?(
          callback: (reason: string) => Record<string, unknown> | unknown | void,
          options?: { intervalMs?: number; key?: string }
        ): () => void;
      };
      gamepad?: unknown;
      multiplayer?: unknown;
    };
  }
}

/**
 * 「鉄屑の逃走経路」の3D戦闘で、物語の3つの試合を戦う。
 *
 * 元のゲームには手を入れず、戦闘の本体（MercenaryGame）だけを使う。物語の画面から
 * postMessage で試合の内容を受け取り、終わったら結果を返す。機体は壊しきらず、どちらかが
 * あと一撃になったところで止める。最後の一手は物語の側で選ぶ。
 */
import * as THREE from 'three';
import { MercenaryGame } from '@game/game.js';
import type { BattleModePlugin, BattleObjectiveEvaluation, BattlePluginContext } from '@game/battle_plugin.js';
import type { ArenaPersonaId } from '@game/arena_ai.js';
import { registerArenaParts } from '@game/arena_parts.js';
import { DEFAULT_EQUIPPED, type EquippedLoadout } from '@game/parts.js';
import { createDefaultPilotProfile, type PilotProfile } from '@game/pilot.js';
import { registerPortraits } from '@game/portraits.js';
import type { MapId } from '@game/types.js';

declare global {
  interface Window {
    BATTLE_ASSETS: Record<string, string>;
    WEEK_BATTLE?: { game: MercenaryGame; state(): Record<string, unknown> };
  }
}

type MatchId = 'region_match' | 'semi_match' | 'final_match';

interface Line {
  who: string;
  text: string;
}

/** 物語の画面から受け取る、試合の内容。 */
interface MatchRequest {
  type: 'start';
  id: MatchId;
  /** 相手の腕前。100 が最も弱く、1 が最も強い */
  rank: number;
  /** 一週間で積み上げた力。元のゲームの操縦技能（0〜5）で表す */
  skills: Partial<PilotProfile['skills']>;
  /** 登場する役の名前と絵（SVG の中身） */
  people: Record<string, { name: string; accent: string; svg: string }>;
  /** 試合中に聞こえる声。相手の残りが at 以下になったら流れる */
  voices: Array<Line & { at?: number; after?: number }>;
  sound: number;
}

interface MatchSpec {
  foe: string;
  round: string;
  title: string;
  mech: string;
  mechClass: string;
  entry: string;
  map: MapId;
  bgm: string;
  persona: ArenaPersonaId;
  level: number;
  /** 相手の機体の耐久。1試合が1分前後になるように合わせる */
  toughness: number;
  loadout: EquippedLoadout;
  own: EquippedLoadout;
  colors: { armor: number; accent: number; visor: number };
}

const NEARLY = 0.1;
const TIME_LIMIT = 180;

const own = (over: Partial<EquippedLoadout>): EquippedLoadout => ({ ...DEFAULT_EQUIPPED, ...over });

const MATCHES: Record<MatchId, MatchSpec> = {
  region_match: {
    foe: 'rival', round: '地区予選', title: '去年の三位', mech: 'ギガバンカー', mechClass: '重装甲機',
    entry: '新人か。……悪いが、すぐに終わらせるぞ。',
    map: 'rustbelt', bgm: 'assets/audio/bgm_arena_tier_e.mp3', persona: 'heavy_suppressor', level: 1, toughness: 1.2,
    loadout: own({ weaponR: 'wpn_heavy_mg', weaponL: 'wpn_shotgun', legs: 'leg_heavy' }),
    own: own({ weaponR: 'wpn_shotgun', shoulder: 'shd_missile', legs: 'leg_boost_biped' }),
    colors: { armor: 0x8f6b2e, accent: 0xffd058, visor: 0xff8c24 },
  },
  semi_match: {
    foe: 'akagi', round: '準決勝', title: '同じ部のライバル', mech: 'ブレイズホーク', mechClass: '軽量突撃機',
    entry: '遅えぞ、ハヤト！　約束だ、手は抜くなよ！',
    map: 'outpost', bgm: 'assets/audio/bgm_arena_tier_a.mp3', persona: 'infighter', level: 3, toughness: 6,
    loadout: own({ shoulder: 'shd_missile', pack: 'pack_thruster', legs: 'leg_boost_biped' }),
    own: own({ torso: 'torso_heavy', pack: 'pack_thruster', legs: 'leg_boost_biped' }),
    colors: { armor: 0xb83a28, accent: 0xffa84c, visor: 0xffdd55 },
  },
  final_match: {
    foe: 'kurogane_jr', round: '日本一決定戦', title: '窓際の席の、いちばん強いやつ', mech: 'クロバネ', mechClass: '高機動格闘機',
    entry: '……始めるぞ、ハヤト。',
    map: 'scrapyard', bgm: 'assets/audio/bgm_arena_tier_s.mp3', persona: 'cunning_tactical', level: 6, toughness: 5,
    loadout: own({ weaponR: 'wpn_pulse_rifle', weaponL: 'wpn_kurogane_blade', shoulder: 'shd_missile', pack: 'pack_thruster', legs: 'leg_kurogane_stride' }),
    own: own({ weaponR: 'wpn_pulse_rifle', weaponL: 'wpn_heat_blade', pack: 'pack_thruster', arms: 'arm_stabilizer', legs: 'leg_boost_biped' }),
    colors: { armor: 0x2f2d45, accent: 0x7f82c9, visor: 0xb6b9ff },
  },
};

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const portraitOf = (who: string): string => `week_${who}`;

/** 埋め込んだ素材を、元のゲームが使うパスで読めるようにする。 */
function serveAssets(): void {
  const types: Record<string, string> = { glb: 'model/gltf-binary', webp: 'image/webp', png: 'image/png', mp3: 'audio/mpeg' };
  const urls = new Map<string, string>();
  const urlOf = (path: string): string | undefined => {
    const data = window.BATTLE_ASSETS[path];
    if (!data) return undefined;
    if (!urls.has(path)) {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      urls.set(path, URL.createObjectURL(new Blob([bytes], { type: types[path.split('.').pop()!] })));
    }
    return urls.get(path);
  };
  THREE.DefaultLoadingManager.setURLModifier((url) => urlOf(url) ?? url);
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input !== 'string' || !input.startsWith('assets/')) return original(input, init);
    const url = urlOf(input);
    return url ? original(url, init) : Promise.resolve(new Response(null, { status: 404 }));
  };
}

class WeekMatchPlugin implements BattleModePlugin {
  public readonly modeId = 'esports' as const;
  public readonly modeName: string;
  public readonly leadCallsign = 'ハヤト機';
  public readonly missionClearRadioText = '決着。';
  public readonly disableStoryPursuit = true;
  public readonly disableWingman = true;
  private readonly spoken = new Set<number>();
  private greeted = false;

  constructor(
    private readonly spec: MatchSpec,
    private readonly request: MatchRequest,
    private readonly ownHp: () => number,
    private readonly onDecided: (won: boolean, own: number, foe: number) => void
  ) {
    this.modeName = spec.round;
  }

  public onMissionStart(ctx: BattlePluginContext): void {
    const { spec, request } = this;
    const foe = request.people[spec.foe];
    ctx.setBackupWalkerCount(0);
    ctx.spawnEnemy(0, -52, 0, 52, 'bruiser', true, undefined, {
      pilotLevel: spec.level,
      pilotGender: 'male',
      customLabel: foe.name,
      suppressVariantDialogue: true,
      customLoadout: spec.loadout,
      armorTint: spec.colors.armor,
      accentTint: spec.colors.accent,
      visorColor: spec.colors.visor,
      isArenaBoss: true,
      arenaPersonaId: spec.persona,
      arenaRank: request.rank,
    });
    for (const enemy of ctx.getEnemies()) {
      enemy.maxHp *= spec.toughness;
      enemy.hp = enemy.maxHp;
    }
    ctx.playCustomBgm?.(spec.bgm, spec.round);
    ctx.startArenaIntro?.({
      code: spec.round,
      title: spec.title,
      callsign: foe.name,
      mechName: spec.mech,
      mechClass: spec.mechClass,
      entryLine: spec.entry,
      accentColor: foe.accent,
      portraitId: portraitOf(spec.foe),
      gender: 'male',
    });
  }

  public onStep(ctx: BattlePluginContext): void {
    if (!this.greeted) {
      this.greeted = true;
      ctx.emitRadioLine?.(portraitOf(this.spec.foe), `「${this.spec.entry}」`);
    }
    const foe = ctx.getEnemies()[0];
    const left = foe && foe.alive ? foe.hp / foe.maxHp : 0;
    const mine = this.ownHp();
    this.request.voices.forEach((line, i) => {
      if (this.spoken.has(i) || ctx.elapsedSec < (line.after ?? 0) || left > (line.at ?? 1)) return;
      this.spoken.add(i);
      ctx.emitRadioLine?.(portraitOf(line.who), `「${line.text}」`, line.text);
    });
    if (left <= NEARLY) this.onDecided(true, mine, left);
    else if (mine <= NEARLY) this.onDecided(false, mine, left);
    else if (ctx.elapsedSec >= TIME_LIMIT) this.onDecided(mine >= left, mine, left);
  }

  public evaluateObjectives(ctx: BattlePluginContext): BattleObjectiveEvaluation {
    const rest = Math.max(0, Math.ceil(TIME_LIMIT - ctx.elapsedSec));
    const name = this.request.people[this.spec.foe].name;
    return {
      allMet: false,
      summary: `${name}を追い込め`,
      missionTypeLabel: this.spec.round,
      items: [{ label: `${name}を追い込む`, done: false, progressText: `残り ${rest} 秒` }],
      metricLabel: '残り時間',
      metricValue: `${rest} 秒`,
    };
  }
}

function setUpHelp(game: MercenaryGame, canvas: HTMLCanvasElement): void {
  let open = false;
  const set = (next: boolean): void => {
    open = next;
    $('help-modal').classList.toggle('hidden', !open);
    if (open) {
      game.pause();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    } else game.resume();
  };
  game.setHelpModalController({ toggle: () => set(!open), close: () => set(false), isOpen: () => open });
  $('btn-help').addEventListener('click', () => set(!open));
  $('btn-help-close').addEventListener('click', () => set(false));
  const sense = $('input-mouse-sens') as HTMLInputElement;
  sense.addEventListener('input', () => {
    game.setMouseSensitivity(Number(sense.value));
    $('label-mouse-sens').textContent = `${Number(sense.value).toFixed(1)}x`;
  });
}

/**
 * 元のゲームの登場人物の声と無線は、この物語には出てこないので流さない。
 * 相手の紹介は声の終わりを待って閉じるため、声の代わりに読む時間を置く。
 */
function keepToStory(game: MercenaryGame): void {
  game.voice.speak = (_speaker, _text, options = {}) => {
    if (options.priority === 'cutscene') setTimeout(() => options.onEnd?.(), 3600);
  };
  const { hud } = game as unknown as { hud: { setRadioComm(who: string, text: string, speak?: unknown): void } };
  const show = hud.setRadioComm.bind(hud);
  hud.setRadioComm = (who, text) => { if (who.startsWith('week_')) show(who, text); };
}

async function start(request: MatchRequest): Promise<void> {
  const spec = MATCHES[request.id];
  registerArenaParts();
  registerPortraits(
    Object.entries(request.people).map(([who, p]) => ({
      id: portraitOf(who), name: p.name, callsign: '', accentColor: p.accent, frameClass: 'portrait-amber',
      bgTop: '#26304a', bgBot: '#10152a', badgeText: p.name,
      svgInner: p.svg ? `<g transform="scale(${96 / 220}) translate(-90 -60)">${p.svg}</g>` : undefined,
    }))
  );
  const canvas = $('game-canvas') as HTMLCanvasElement;
  let done = false;
  const finish = (won: boolean, ownLeft: number, foeLeft: number): void => {
    if (done) return;
    done = true;
    game.pause();
    if (document.pointerLockElement) document.exitPointerLock();
    document.body.classList.add('decided');
    $('decided-text').textContent = won ? 'あと一撃。' : 'ここまで、か。';
    setTimeout(() => {
      game.audio.stopCustomBgm();
      window.parent.postMessage({ type: 'result', won, own: ownLeft, foe: foeLeft }, '*');
    }, 1700);
  };
  // 機体を降りたときや、一撃で倒しきったときも、ここで決着にする
  const game = new MercenaryGame(canvas, (result) => finish(result.extracted, result.extracted ? 1 : 0, result.extracted ? 0 : 1));
  const ownHp = (): number => {
    const state = game.getStateSnapshot();
    return state.onFoot ? 0 : state.player.torsoHp / 100;
  };
  keepToStory(game);
  setUpHelp(game, canvas);
  await game.init();
  const profile = createDefaultPilotProfile();
  profile.level = 4;
  Object.assign(profile.skills, request.skills);
  game.setPilotProfile(profile);
  game.setLoadout(spec.own);
  game.setMap(spec.map, 'esports');
  game.setBattlePlugin(new WeekMatchPlugin(spec, request, ownHp, finish));
  $('hud').classList.remove('hidden');
  game.setScreen('playing');
  game.startMission([]);
  document.body.classList.add('started');
  if (request.sound <= 0) game.audio.setAudioMode('off');
  else game.audio.unlock();
  window.addEventListener('pointerdown', () => { if (request.sound > 0) game.audio.unlock(); });
  canvas.focus();
  window.WEEK_BATTLE = {
    game,
    state: () => ({ own: ownHp(), done, snapshot: game.getStateSnapshot() }),
  };
  window.parent.postMessage({ type: 'started' }, '*');
}

// 埋め込み先によってはゲームパッドを読めず、毎フレーム例外になるので、つながっていない扱いにする
const readGamepads = navigator.getGamepads?.bind(navigator);
navigator.getGamepads = () => {
  try { return readGamepads ? readGamepads() : []; } catch { return []; }
};
serveAssets();
window.addEventListener('message', (event: MessageEvent<MatchRequest>) => {
  if (event.source !== window.parent || event.data?.type !== 'start') return;
  start(event.data).catch((error: unknown) => {
    window.parent.postMessage({ type: 'failed', message: error instanceof Error ? error.message : String(error) }, '*');
  });
}, { once: false });
window.parent.postMessage({ type: 'ready' }, '*');

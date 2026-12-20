// 1部フィールド会話: Python 側で検証済みの候補プールを選び、既存の会話オーバーレイ用の行へ変換する。
import { FIELD_TALK_DATA } from './field_talk_data.ts';
import type { EsportsDialogueLine, EsportsSave } from './esports.js';
import type { PortraitId } from './portraits.js';

interface TalkLine {
  speaker: string;
  text: string;
}

interface TalkScene {
  id: string;
  label: string;
  minPrimary: number;
  maxPrimary: number;
  places: readonly string[];
  time: readonly string[];
  requiresAll: readonly string[];
  requiresAny: readonly string[];
  forbids: readonly string[];
  lines: readonly TalkLine[];
  linesVariants: readonly (readonly TalkLine[])[];
  effects: Readonly<Record<string, number>>;
  effectsByAxis: Readonly<Record<string, number>>;
}

export interface FieldTalkPick {
  scene: TalkScene;
  pair: readonly [string, string];
}

type CharacterId = keyof typeof FIELD_TALK_DATA.characters;

const DATA = FIELD_TALK_DATA;
const PAIRS = DATA.fieldTalk.pairs as readonly (readonly [string, string])[];
const SCENES = DATA.fieldTalk.scenes as readonly TalkScene[];
const PRIMARY_AXIS: string = DATA.axes[0]?.key ?? 'affinity';
const SECOND_AXIS: string | null = DATA.axes[1]?.key ?? null;
const FALLBACK_PORTRAIT = DATA.characters[Object.keys(DATA.characters)[0] as CharacterId].portraitId;

function character(id: string): (typeof DATA.characters)[CharacterId] {
  return DATA.characters[id as CharacterId];
}

function portraitOf(id: string): PortraitId {
  if (id === 'narrator') return 'narrator';
  return (character(id)?.portraitId ?? FALLBACK_PORTRAIT) as PortraitId;
}

/** 保存済みの関係値（未記録は初期値50）。 */
export function relationship(save: EsportsSave, from: string, to: string, axis: string): number {
  return save.relationships[`${from}|${to}|${axis}`] ?? 50;
}

/** 現在の関係値・場所・時間・フラグに合う field talk を1件選ぶ（無ければ null）。 */
export function pickFieldTalk(
  save: EsportsSave,
  place: string,
  timeLabel: string,
  rng: () => number = Math.random,
): FieldTalkPick | null {
  const candidates: FieldTalkPick[] = [];
  const flags = new Set(save.talkFlags);
  for (const pair of PAIRS) {
    const primary = Math.min(
      relationship(save, pair[0], pair[1], PRIMARY_AXIS),
      relationship(save, pair[1], pair[0], PRIMARY_AXIS),
    );
    for (const scene of SCENES) {
      if (primary < scene.minPrimary || primary > scene.maxPrimary) continue;
      if (scene.places.length > 0 && !scene.places.includes(place)) continue;
      if (scene.time.length > 0 && !scene.time.includes(timeLabel)) continue;
      if (!scene.requiresAll.every((flag) => flags.has(flag))) continue;
      if (scene.requiresAny.length > 0 && !scene.requiresAny.some((flag) => flags.has(flag))) continue;
      if (scene.forbids.some((flag) => flags.has(flag))) continue;
      candidates.push({ scene, pair });
    }
  }
  if (candidates.length === 0) return null;
  const index = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return candidates[index];
}

function expand(text: string, a: string, b: string, place: string): string {
  const ca = character(a);
  const cb = character(b);
  const values: Record<string, string> = {
    a: ca.name,
    b: cb.name,
    a_first: ca.firstPerson,
    b_first: cb.firstPerson,
    a_honorific: ca.honorific,
    b_honorific: cb.honorific,
    a_catch: ca.catchphrase || ca.name,
    b_catch: cb.catchphrase || cb.name,
    place,
    past_event: '',
  };
  let out = text;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(`{${key}}`).join(value);
  }
  return out;
}

/** 選んだ場面を既存オーバーレイ用の行へ変換する。 */
export function toDialogueLines(pick: FieldTalkPick, place: string): EsportsDialogueLine[] {
  const [a, b] = pick.pair;
  const choice =
    pick.scene.lines.length > 0 ? pick.scene.lines : (pick.scene.linesVariants[0] ?? []);
  return choice.map((line) => {
    const speaker = line.speaker === 'a' ? a : line.speaker === 'b' ? b : line.speaker;
    return {
      speaker: portraitOf(speaker),
      roleTag: 'FIELD',
      text: expand(line.text, a, b, place),
    };
  });
}

/** 選んだ場面の効果を保存データへ適用する（関係値は 0〜100 に丸める）。 */
export function applyFieldTalkEffects(save: EsportsSave, pick: FieldTalkPick): void {
  const [a, b] = pick.pair;
  const add = (from: string, to: string, axis: string, delta: number): void => {
    if (delta === 0) return;
    const key = `${from}|${to}|${axis}`;
    save.relationships[key] = Math.max(
      0,
      Math.min(100, relationship(save, from, to, axis) + delta),
    );
  };
  const primary = pick.scene.effects.primary ?? 0;
  const secondary = pick.scene.effects.secondary ?? 0;
  add(a, b, PRIMARY_AXIS, primary);
  add(b, a, PRIMARY_AXIS, secondary);
  if (SECOND_AXIS !== null) {
    add(a, b, SECOND_AXIS, secondary);
    add(b, a, SECOND_AXIS, Math.floor(primary / 2));
  }
  for (const [axis, delta] of Object.entries(pick.scene.effectsByAxis)) {
    add(a, b, axis, delta);
    add(b, a, axis, Math.floor(delta / 2));
  }
}

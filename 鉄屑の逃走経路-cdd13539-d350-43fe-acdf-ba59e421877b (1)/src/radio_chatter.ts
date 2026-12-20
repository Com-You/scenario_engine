import { PortraitId } from './portraits.js';

export type RadioChatterCategory =
  | 'multikill'
  | 'outnumbered'
  | 'ace_engage'
  | 'heavy_hit'
  | 'target_destroyed'
  | 'defense_warn'
  | 'defense_critical'
  | 'prep_success'
  | 'prep_fail'
  | 'pursuit'
  | 'part_legs'
  | 'part_arms'
  | 'part_head'
  | 'low_hp'
  | 'pilot_hurt'
  | 'overheat'
  | 'eject'
  | 'wing_sara_heavy'
  | 'wing_sara_half'
  | 'wing_sara_crit'
  | 'wing_sara_down'
  | 'wing_ren_heavy'
  | 'wing_ren_half'
  | 'wing_ren_crit'
  | 'wing_ren_down';

export type RadioPriority = 'low' | 'normal' | 'high' | 'critical';

export interface RadioChatterLine {
  id: string;
  speaker: PortraitId;
  /** Optional pilot gender tag for enemy chatter filtering. */
  gender?: 'male' | 'female';
  /** Exact Japanese dialogue text — matches the generated MP3 transcript 1:1. */
  text: string;
  voiceId: string;
  alertLevel?: 'warn' | 'critical';
}

const PRIORITY_RANK: Record<RadioPriority, number> = {
  low: 0,
  normal: 1,
  high: 2,
  critical: 3,
};

const CATEGORY_DEFAULT_PRIORITY: Record<RadioChatterCategory, RadioPriority> = {
  multikill: 'low',
  outnumbered: 'low',
  ace_engage: 'high',
  heavy_hit: 'low',
  target_destroyed: 'high',
  defense_warn: 'high',
  defense_critical: 'critical',
  prep_success: 'normal',
  prep_fail: 'high',
  pursuit: 'high',
  part_legs: 'high',
  part_arms: 'high',
  part_head: 'high',
  low_hp: 'critical',
  pilot_hurt: 'critical',
  overheat: 'low',
  eject: 'critical',
  wing_sara_heavy: 'low',
  wing_sara_half: 'normal',
  wing_sara_crit: 'critical',
  wing_sara_down: 'critical',
  wing_ren_heavy: 'low',
  wing_ren_half: 'normal',
  wing_ren_crit: 'critical',
  wing_ren_down: 'critical',
};

const CATEGORY_COOLDOWNS: Record<RadioChatterCategory, number> = {
  multikill: 28.0,
  outnumbered: 48.0,
  ace_engage: 26.0,
  heavy_hit: 26.0,
  target_destroyed: 6.0,
  defense_warn: 18.0,
  defense_critical: 16.0,
  prep_success: 35.0,
  prep_fail: 35.0,
  pursuit: 28.0,
  part_legs: 20.0,
  part_arms: 20.0,
  part_head: 20.0,
  low_hp: 24.0,
  pilot_hurt: 14.0,
  overheat: 28.0,
  eject: 6.0,
  wing_sara_heavy: 28.0,
  wing_sara_half: 20.0,
  wing_sara_crit: 18.0,
  wing_sara_down: 4.0,
  wing_ren_heavy: 28.0,
  wing_ren_half: 20.0,
  wing_ren_crit: 18.0,
  wing_ren_down: 4.0,
};

export const RADIO_CHATTER_BANK: Record<RadioChatterCategory, RadioChatterLine[]> = {
  multikill: [
    {
      id: 'cb_multikill_0',
      speaker: 'sara',
      text: '「連続撃破を確認！ すごい勢いね、レン、そのまま押し切るわよ！」',
      voiceId: 'cb_multikill_0',
    },
    {
      id: 'cb_multikill_1',
      speaker: 'gordo',
      text: '「ほう、立て続けに落としやがったか！ 機体の調子も上々だな！」',
      voiceId: 'cb_multikill_1',
    },
    {
      id: 'cb_multikill_2',
      speaker: 'ren',
      text: '「次から次へと……悪くないペースだ。このまま戦線をこじ開ける。」',
      voiceId: 'cb_multikill_2',
    },
    {
      id: 'cb_multikill_3',
      speaker: 'sara',
      text: '「敵部隊が完全に浮足立ってる！ 今のうちに畳みかけるわ！」',
      voiceId: 'cb_multikill_3',
    },
  ],
  outnumbered: [
    {
      id: 'cb_outnum_0',
      speaker: 'sara',
      text: '「まずい、敵機に囲まれてる！ 遮蔽物を使って射線を切って！」',
      voiceId: 'cb_outnum_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_outnum_1',
      speaker: 'gordo',
      text: '「レーダーが真っ赤だぞ！ 正面から受け止めるな、機動で包囲を抜けろ！」',
      voiceId: 'cb_outnum_1',
      alertLevel: 'warn',
    },
    {
      id: 'cb_outnum_2',
      speaker: 'ren',
      text: '「数が多すぎるな……一体ずつ確実に削るしかない。」',
      voiceId: 'cb_outnum_2',
      alertLevel: 'warn',
    },
    {
      id: 'cb_outnum_3',
      speaker: 'elena',
      text: '「複数部隊の包囲網を確認。長居は禁物よ、突破口を開いて。」',
      voiceId: 'cb_outnum_3',
      alertLevel: 'warn',
    },
  ],
  ace_engage: [
    {
      id: 'cb_ace_engage_0',
      speaker: 'sara',
      text: '「敵エース機の反応が鋭い！ 動きをよく見て、深追いしないで！」',
      voiceId: 'cb_ace_engage_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_ace_engage_1',
      speaker: 'gordo',
      text: '「相手は手練れの特務機だ！ 装甲の薄い側面か背後を突け！」',
      voiceId: 'cb_ace_engage_1',
      alertLevel: 'warn',
    },
    {
      id: 'cb_ace_engage_2',
      speaker: 'enemy_ace',
      gender: 'male',
      text: '「ほう、並の傭兵とは違うようだな……いいだろう、本気で相手をしてやる！」',
      voiceId: 'cb_ace_engage_2',
      alertLevel: 'warn',
    },
    {
      id: 'cb_ace_engage_4',
      speaker: 'enemy_ace',
      gender: 'female',
      text: '「ほう、なかなかやるじゃない……いいわ、私が直々に相手をしてあげる！」',
      voiceId: 'cb_ace_engage_4',
      alertLevel: 'warn',
    },
    {
      id: 'cb_ace_engage_3',
      speaker: 'ren',
      text: '「さすがエース機、手強いな……だが、ここで引くわけにはいかない。」',
      voiceId: 'cb_ace_engage_3',
    },
  ],
  heavy_hit: [
    {
      id: 'cb_heavyhit_0',
      speaker: 'sara',
      text: '「くっ、すごい衝撃！ 今の直撃はまずいわ、回避に専念して！」',
      voiceId: 'cb_heavyhit_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_heavyhit_1',
      speaker: 'gordo',
      text: '「おいおい、今の被弾はデカいぞ！ 装甲がもたねえ、遮蔽に隠れろ！」',
      voiceId: 'cb_heavyhit_1',
      alertLevel: 'warn',
    },
    {
      id: 'cb_heavyhit_2',
      speaker: 'ren',
      text: '「ぐっ……重い一撃だ。姿勢を立て直す！」',
      voiceId: 'cb_heavyhit_2',
      alertLevel: 'warn',
    },
    {
      id: 'cb_heavyhit_3',
      speaker: 'sara',
      text: '「敵の集中砲火を浴びてる！ スラスターで射線から離脱して！」',
      voiceId: 'cb_heavyhit_3',
      alertLevel: 'warn',
    },
  ],
  target_destroyed: [
    {
      id: 'cb_target_0',
      speaker: 'sara',
      text: '「目標施設の破壊を確認！ よし、残りの目標も一気に叩くわよ！」',
      voiceId: 'cb_target_0',
    },
    {
      id: 'cb_target_1',
      speaker: 'gordo',
      text: '「見事に吹っ飛んだな！ その調子で残りの施設も片付けちまえ！」',
      voiceId: 'cb_target_1',
    },
    {
      id: 'cb_target_2',
      speaker: 'elena',
      text: '「目標の沈黙を確認。敵の防衛網に綻びが出ているわ、次へ急いで。」',
      voiceId: 'cb_target_2',
    },
  ],
  defense_warn: [
    {
      id: 'cb_def_warn_0',
      speaker: 'sara',
      text: '「輸送艇が攻撃を受けてる！ 接近する敵機を最優先で排除して！」',
      voiceId: 'cb_def_warn_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_def_warn_1',
      speaker: 'gordo',
      text: '「おい、防衛対象に弾が当たってるぞ！ 敵の注意をこっちに引きつけろ！」',
      voiceId: 'cb_def_warn_1',
      alertLevel: 'warn',
    },
  ],
  defense_critical: [
    {
      id: 'cb_def_crit_0',
      speaker: 'sara',
      text: '「まずい、輸送艇の装甲が限界に近いわ！ なんとしても守り抜くのよ！」',
      voiceId: 'cb_def_crit_0',
      alertLevel: 'critical',
    },
    {
      id: 'cb_def_crit_1',
      speaker: 'elena',
      text: '「防衛対象の損壊が深刻よ！ これ以上被弾させたら作戦は失敗するわ！」',
      voiceId: 'cb_def_crit_1',
      alertLevel: 'critical',
    },
  ],
  prep_success: [
    {
      id: 'cb_prep_ok_0',
      speaker: 'elena',
      text: '「事前の工作が効いているわ。敵の警戒網に隙がある、今のうちに優位を取って。」',
      voiceId: 'cb_prep_ok_0',
    },
    {
      id: 'cb_prep_ok_1',
      speaker: 'gordo',
      text: '「へっ、仕込みは上々だな！ 敵の足並みが乱れてるぜ、叩き潰せ！」',
      voiceId: 'cb_prep_ok_1',
    },
  ],
  prep_fail: [
    {
      id: 'cb_prep_fail_0',
      speaker: 'elena',
      text: '「事前工作が露見した影響ね……敵の迎撃態勢が強化されているわ、警戒して。」',
      voiceId: 'cb_prep_fail_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_prep_fail_1',
      speaker: 'gordo',
      text: '「くそっ、工作がバレて待ち伏せを食らったか！ 気を引き締めろ！」',
      voiceId: 'cb_prep_fail_1',
      alertLevel: 'warn',
    },
  ],
  pursuit: [
    {
      id: 'cb_pursuit_0',
      speaker: 'sara',
      text: '「警戒レベルが最大に！ 敵の追撃部隊が展開してくるわ、気をつけて！」',
      voiceId: 'cb_pursuit_0',
      alertLevel: 'critical',
    },
    {
      id: 'cb_pursuit_1',
      speaker: 'gordo',
      text: '「増援の熱源を多数探知！ 囲まれる前に各個撃破しろ！」',
      voiceId: 'cb_pursuit_1',
      alertLevel: 'critical',
    },
    {
      id: 'cb_pursuit_2',
      speaker: 'enemy_comms',
      gender: 'male',
      text: '「総員へ通達！ 侵入機を捕捉、追撃小隊は直ちに包囲殲滅せよ！」',
      voiceId: 'cb_pursuit_2',
      alertLevel: 'critical',
    },
    {
      id: 'cb_pursuit_3',
      speaker: 'enemy_comms',
      gender: 'female',
      text: '「各小隊へ通達！ 侵入者を視認、追撃班は直ちに包囲網を閉じなさい！」',
      voiceId: 'cb_pursuit_3',
      alertLevel: 'critical',
    },
  ],
  part_legs: [
    {
      id: 'cb_part_legs_0',
      speaker: 'sara',
      text: '「脚部駆動系がやられた！ 歩行速度が落ちてる、スラスターで補って！」',
      voiceId: 'cb_part_legs_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_part_legs_1',
      speaker: 'gordo',
      text: '「脚のアクチュエータが限界だ！ 地上戦は不利だぞ、スラスターを吹かせ！」',
      voiceId: 'cb_part_legs_1',
      alertLevel: 'warn',
    },
  ],
  part_arms: [
    {
      id: 'cb_part_arms_0',
      speaker: 'sara',
      text: '「腕部の火器管制に障害発生！ 集弾性が落ちてるわ、近距離で確実に当てて！」',
      voiceId: 'cb_part_arms_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_part_arms_1',
      speaker: 'gordo',
      text: '「腕のスタビライザーがイカれたか！ 無駄撃ちはするな、しっかり狙え！」',
      voiceId: 'cb_part_arms_1',
      alertLevel: 'warn',
    },
  ],
  part_head: [
    {
      id: 'cb_part_head_0',
      speaker: 'sara',
      text: '「頭部センサーが損傷！ 映像にノイズが入ってる、目視とレーダーに気をつけて！」',
      voiceId: 'cb_part_head_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_part_head_1',
      speaker: 'gordo',
      text: '「メインカメラをやられたな！ モニターが荒れるが、落ち着いて対処しろ！」',
      voiceId: 'cb_part_head_1',
      alertLevel: 'warn',
    },
  ],
  low_hp: [
    {
      id: 'cb_lowhp_0',
      speaker: 'sara',
      text: '「胴体装甲が真っ赤よ！ もう一撃もらったら危険、脱出の準備をして！」',
      voiceId: 'cb_lowhp_0',
      alertLevel: 'critical',
    },
    {
      id: 'cb_lowhp_1',
      speaker: 'gordo',
      text: '「フレームが悲鳴を上げてるぞ！ 無理はするな、限界なら緊急脱出しろ！」',
      voiceId: 'cb_lowhp_1',
      alertLevel: 'critical',
    },
    {
      id: 'cb_lowhp_2',
      speaker: 'ren',
      text: '「くっ……装甲が限界か。まだだ、まだ戦える……！」',
      voiceId: 'cb_lowhp_2',
      alertLevel: 'critical',
    },
  ],
  pilot_hurt: [
    {
      id: 'cb_pilot_hurt_0',
      speaker: 'sara',
      text: '「レン、生身で被弾したの！？ 無茶しないで、今すぐ遮蔽に隠れて！」',
      voiceId: 'cb_pilot_hurt_0',
      alertLevel: 'critical',
    },
  ],
  overheat: [
    {
      id: 'cb_overheat_0',
      speaker: 'sara',
      text: '「排熱限界、オーバーヒートよ！ 一瞬動きが鈍る、冷却を待って！」',
      voiceId: 'cb_overheat_0',
      alertLevel: 'warn',
    },
    {
      id: 'cb_overheat_1',
      speaker: 'gordo',
      text: '「おい、ジェネレーターが焼き切れるぞ！ スラスターを止めて冷やせ！」',
      voiceId: 'cb_overheat_1',
      alertLevel: 'warn',
    },
    {
      id: 'cb_overheat_2',
      speaker: 'ren',
      text: '「ちっ、オーバーヒートか……冷却まで耐えるしかない。」',
      voiceId: 'cb_overheat_2',
      alertLevel: 'warn',
    },
  ],
  eject: [
    {
      id: 'cb_eject_0',
      speaker: 'gordo',
      text: '「脱出ポッド射出確認！ 歩兵状態は脆いぞ、後方拠点のサブ機か僚機へ急げ！」',
      voiceId: 'cb_eject_0',
      alertLevel: 'critical',
    },
    {
      id: 'cb_eject_1',
      speaker: 'sara',
      text: '「機体が大破した！ レン、生きてる！？ 遮蔽に隠れて体勢を立て直して！」',
      voiceId: 'cb_eject_1',
      alertLevel: 'critical',
    },
    {
      id: 'cb_eject_2',
      speaker: 'ren',
      text: '「くそっ、機体を捨てるしかないか……生身でも任務を続行する！」',
      voiceId: 'cb_eject_2',
      alertLevel: 'critical',
    },
  ],
  wing_sara_heavy: [
    {
      id: 'wing_sara_heavy',
      speaker: 'sara',
      text: '「くっ、直撃を受けた！ 敵の火力が厚いわ、レン！」',
      voiceId: 'wing_sara_heavy',
      alertLevel: 'warn',
    },
    {
      id: 'wing_sara_heavy_2',
      speaker: 'sara',
      text: '「きゃっ、今のは痛いわ！ 敵の狙いがこっちに集中してる！」',
      voiceId: 'wing_sara_heavy_2',
      alertLevel: 'warn',
    },
  ],
  wing_sara_half: [
    {
      id: 'wing_sara_half',
      speaker: 'sara',
      text: '「レン、こっちの装甲が半分を切ったわ！ 少し援護をお願い！」',
      voiceId: 'wing_sara_half',
      alertLevel: 'warn',
    },
  ],
  wing_sara_crit: [
    {
      id: 'wing_sara_crit',
      speaker: 'sara',
      text: '「まずい、胴体装甲が限界よ！ このままじゃ大破する――レン、助けて！」',
      voiceId: 'wing_sara_crit',
      alertLevel: 'critical',
    },
    {
      id: 'wing_sara_crit_2',
      speaker: 'sara',
      text: '「装甲がもうボロボロよ！ レン、お願い、敵を引きつけて！」',
      voiceId: 'wing_sara_crit_2',
      alertLevel: 'critical',
    },
  ],
  wing_sara_down: [
    {
      id: 'wing_sara_down',
      speaker: 'sara',
      text: '「だめ、2号機大破！ 緊急脱出する……あとは頼んだわ、レン！」',
      voiceId: 'wing_sara_down',
      alertLevel: 'critical',
    },
  ],
  wing_ren_heavy: [
    {
      id: 'wing_ren_heavy',
      speaker: 'ren',
      text: '「くそっ、重い一撃をもらった……敵の射線に気をつけろ、サラ！」',
      voiceId: 'wing_ren_heavy',
      alertLevel: 'warn',
    },
    {
      id: 'wing_ren_heavy_2',
      speaker: 'ren',
      text: '「ぐっ、直撃か……！ 1号機はまだ持つ、そのまま戦え！」',
      voiceId: 'wing_ren_heavy_2',
      alertLevel: 'warn',
    },
  ],
  wing_ren_half: [
    {
      id: 'wing_ren_half',
      speaker: 'ren',
      text: '「1号機、装甲が半分を割った。無理はするな、連携して凌ぐぞ。」',
      voiceId: 'wing_ren_half',
      alertLevel: 'warn',
    },
  ],
  wing_ren_crit: [
    {
      id: 'wing_ren_crit',
      speaker: 'ren',
      text: '「まずいな、胴体装甲が限界に近い！ サラ、援護を頼む！」',
      voiceId: 'wing_ren_crit',
      alertLevel: 'critical',
    },
    {
      id: 'wing_ren_crit_2',
      speaker: 'ren',
      text: '「1号機の装甲がもう持たん……！ サラ、援護射撃を頼む！」',
      voiceId: 'wing_ren_crit_2',
      alertLevel: 'critical',
    },
  ],
  wing_ren_down: [
    {
      id: 'wing_ren_down',
      speaker: 'ren',
      text: '「1号機、行動不能だ！ 緊急脱出する……後は任せたぞ、サラ！」',
      voiceId: 'wing_ren_down',
      alertLevel: 'critical',
    },
  ],
};

export const ALL_CHATTER_VOICE_IDS: string[] = Array.from(
  new Set(
    Object.values(RADIO_CHATTER_BANK).flatMap((lines) => lines.map((l) => l.voiceId))
  )
);

export interface PickChatterOptions {
  priority?: RadioPriority;
  /** Ignore global cooldown (still respects per-category cooldown unless force=true). */
  ignoreGlobalCooldown?: boolean;
  /** Ignore both global and category cooldowns. */
  force?: boolean;
  /** Optional speaker filter (e.g. omit a speaker if their unit is down). */
  excludeSpeakers?: PortraitId[];
  /** Optional gender filter so gender-tagged enemy lines match the active enemy pilot's gender. */
  preferredGender?: 'male' | 'female';
}

/**
 * Manages battlefield radio chatter selection with:
 * - Per-category shuffle bags (anti-repetition so the same line never plays back-to-back)
 * - Per-category & global cooldowns
 * - Priority gating so ambient chatter never cuts off critical alerts or story voices
 */
export class RadioChatterManager {
  private categoryCooldowns = new Map<RadioChatterCategory, number>();
  private shuffleBags = new Map<RadioChatterCategory, string[]>();
  private lastPlayedIdByCategory = new Map<RadioChatterCategory, string>();
  private globalCooldown = 0;
  private genericCooldown = 0;
  private activePriority: RadioPriority = 'low';
  private activePriorityTimer = 0;

  public reset(): void {
    this.categoryCooldowns.clear();
    this.shuffleBags.clear();
    this.lastPlayedIdByCategory.clear();
    this.globalCooldown = 0;
    this.genericCooldown = 0;
    this.activePriority = 'low';
    this.activePriorityTimer = 0;
  }

  public update(dt: number): void {
    if (this.globalCooldown > 0) {
      this.globalCooldown = Math.max(0, this.globalCooldown - dt);
    }
    if (this.genericCooldown > 0) {
      this.genericCooldown = Math.max(0, this.genericCooldown - dt);
    }
    if (this.activePriorityTimer > 0) {
      this.activePriorityTimer = Math.max(0, this.activePriorityTimer - dt);
      if (this.activePriorityTimer <= 0) {
        this.activePriority = 'low';
      }
    }
    for (const [cat, rem] of this.categoryCooldowns.entries()) {
      const next = rem - dt;
      if (next <= 0) {
        this.categoryCooldowns.delete(cat);
      } else {
        this.categoryCooldowns.set(cat, next);
      }
    }
  }

  /**
   * Call whenever a story/ace/scripted radio plays so ambient chatter won't interrupt it.
   */
  public notifyExternalRadio(priority: RadioPriority = 'high', lockSec = 5.5): void {
    if (PRIORITY_RANK[priority] >= PRIORITY_RANK[this.activePriority] || this.activePriorityTimer <= 0) {
      this.activePriority = priority;
      this.activePriorityTimer = Math.max(this.activePriorityTimer, lockSec);
    }
    this.globalCooldown = Math.max(this.globalCooldown, 6.5);
    this.genericCooldown = Math.max(this.genericCooldown, 12.0);
  }

  public canPlay(category: RadioChatterCategory, opts: PickChatterOptions = {}, isVoiceBusy = false): boolean {
    const priority = opts.priority ?? CATEGORY_DEFAULT_PRIORITY[category];
    const rank = PRIORITY_RANK[priority];
    const isGeneric = rank <= PRIORITY_RANK.normal;

    if (!opts.force) {
      if ((this.categoryCooldowns.get(category) ?? 0) > 0) {
        return false;
      }
      // Generic combat chatter (multikill, heavy_hit, outnumbered, overheat, etc.) respects a longer quiet window
      if (isGeneric && this.genericCooldown > 0) {
        return false;
      }
      const bypassGlobal = opts.ignoreGlobalCooldown || priority === 'critical';
      if (!bypassGlobal && this.globalCooldown > 0) {
        return false;
      }
    }

    // Strict priority gating while a voice is currently playing
    if (!opts.force && isVoiceBusy) {
      // Low/normal chatter NEVER cuts off an ongoing voice transmission
      if (isGeneric) return false;
      const activeRank = this.activePriorityTimer > 0 ? PRIORITY_RANK[this.activePriority] : PRIORITY_RANK.normal;
      if (rank < activeRank) return false;
      if (rank === activeRank && priority !== 'critical') return false;
      if (priority === 'critical' && activeRank === PRIORITY_RANK.critical && this.activePriorityTimer > 0) {
        return false;
      }
    }

    return true;
  }

  public pick(
    category: RadioChatterCategory,
    opts: PickChatterOptions = {},
    isVoiceBusy = false
  ): RadioChatterLine | null {
    if (!this.canPlay(category, opts, isVoiceBusy)) {
      return null;
    }

    const pool = RADIO_CHATTER_BANK[category];
    if (!pool || pool.length === 0) return null;

    const excluded = opts.excludeSpeakers ? new Set(opts.excludeSpeakers) : null;
    const validPool = pool.filter((l) => {
      if (excluded && excluded.has(l.speaker)) return false;
      if (opts.preferredGender && l.gender && l.gender !== opts.preferredGender) return false;
      return true;
    });
    const effectivePool = validPool.length > 0 ? validPool : pool;

    let bag = this.shuffleBags.get(category);
    if (!bag || bag.length === 0) {
      bag = effectivePool.map((l) => l.id);
      // Fisher-Yates shuffle
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      // Anti-repetition across bag boundaries: avoid repeating the very last line played
      const lastId = this.lastPlayedIdByCategory.get(category);
      if (lastId && bag.length > 1 && bag[0] === lastId) {
        const swapIdx = 1 + Math.floor(Math.random() * (bag.length - 1));
        const tmp = bag[0];
        bag[0] = bag[swapIdx];
        bag[swapIdx] = tmp;
      }
      this.shuffleBags.set(category, bag);
    }

    // Pop the first valid line from the bag
    let pickedLine: RadioChatterLine | undefined;
    while (bag.length > 0 && !pickedLine) {
      const nextId = bag.shift()!;
      const candidate = effectivePool.find((l) => l.id === nextId);
      if (candidate) pickedLine = candidate;
    }
    if (!pickedLine) {
      pickedLine = effectivePool[Math.floor(Math.random() * effectivePool.length)];
    }

    const priority = opts.priority ?? CATEGORY_DEFAULT_PRIORITY[category];
    this.lastPlayedIdByCategory.set(category, pickedLine.id);
    this.categoryCooldowns.set(category, CATEGORY_COOLDOWNS[category]);
    this.globalCooldown =
      priority === 'critical' ? 4.5 : priority === 'high' ? 7.5 : priority === 'normal' ? 9.5 : 11.0;
    this.genericCooldown = Math.max(this.genericCooldown, priority === 'low' ? 16.0 : 13.0);
    this.activePriority = priority;
    this.activePriorityTimer =
      priority === 'critical' ? 5.8 : priority === 'high' ? 5.2 : priority === 'normal' ? 4.2 : 3.6;

    return pickedLine;
  }
}

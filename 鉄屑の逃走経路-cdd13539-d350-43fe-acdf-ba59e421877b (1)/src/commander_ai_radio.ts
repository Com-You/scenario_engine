export type CommanderAiRadioCategory =
  | 'delegate'
  | 'advance'
  | 'defend'
  | 'attack'
  | 'assault'
  | 'praise'
  | 'warn1'
  | 'warn2'
  | 'fury';

export interface CommanderAiRadioLine {
  voiceId: string;
  category: CommanderAiRadioCategory;
  text: string;
  accentColor: string;
  angerLevel: 0 | 1 | 2 | 3;
}

export const COMMANDER_AI_RADIO_LINES: Readonly<Record<CommanderAiRadioCategory, readonly CommanderAiRadioLine[]>> = {
  delegate: [
    {
      voiceId: 'cmd_ai_delegate_01',
      category: 'delegate',
      text: '「こちら司令部。全軍の指揮権を掌握した。お前の部隊には随時無線で指示を飛ばす、しっかり連携しろよ！」',
      accentColor: '#52f0ff',
      angerLevel: 0,
    },
    {
      voiceId: 'cmd_ai_delegate_02',
      category: 'delegate',
      text: '「作戦指揮を引き継いだ。お前は現場で暴れてこい、ただし俺の無線指示は無視するなよ！」',
      accentColor: '#52f0ff',
      angerLevel: 0,
    },
  ],
  advance: [
    {
      voiceId: 'cmd_ai_ord_adv_01',
      category: 'advance',
      text: '「前線の突破口を開くぞ！ 指定ポイントへ前進し、敵の前衛を押し上げろ！」',
      accentColor: '#52f0ff',
      angerLevel: 0,
    },
    {
      voiceId: 'cmd_ai_ord_adv_02',
      category: 'advance',
      text: '「今が攻め時だ！ マーカーの地点まで一気に進軍しろ、僚機も後に続け！」',
      accentColor: '#52f0ff',
      angerLevel: 0,
    },
  ],
  defend: [
    {
      voiceId: 'cmd_ai_ord_def_01',
      category: 'defend',
      text: '「味方司令タワーに敵が迫っている！ 至急帰投して基地を防衛しろ！」',
      accentColor: '#ffd24c',
      angerLevel: 0,
    },
    {
      voiceId: 'cmd_ai_ord_def_02',
      category: 'defend',
      text: '「基地が危ない！ お前の部隊は直ちに防衛ラインへ戻り、敵を迎撃しろ！」',
      accentColor: '#ffd24c',
      angerLevel: 0,
    },
  ],
  attack: [
    {
      voiceId: 'cmd_ai_ord_atk_01',
      category: 'attack',
      text: '「目標の敵部隊を捕捉した！ マーカーの敵隊へ突撃し、各個撃破しろ！」',
      accentColor: '#ff9b3d',
      angerLevel: 0,
    },
    {
      voiceId: 'cmd_ai_ord_atk_02',
      category: 'attack',
      text: '「敵の主力部隊を叩くぞ！ 指定した敵部隊に火力を集中しろ！」',
      accentColor: '#ff9b3d',
      angerLevel: 0,
    },
  ],
  assault: [
    {
      voiceId: 'cmd_ai_ord_hq_01',
      category: 'assault',
      text: '「好機だ！ 敵の司令タワーがガラ空きだぞ、一気に強襲して叩き潰せ！」',
      accentColor: '#ff7a45',
      angerLevel: 0,
    },
    {
      voiceId: 'cmd_ai_ord_hq_02',
      category: 'assault',
      text: '「全軍総攻撃の合図だ！ お前の部隊も敵作戦基地へ突っ込み、司令タワーを破壊しろ！」',
      accentColor: '#ff7a45',
      angerLevel: 0,
    },
  ],
  praise: [
    {
      voiceId: 'cmd_ai_praise_01',
      category: 'praise',
      text: '「よし、見事な連携だ！ さすが前線の要だな、その調子で頼むぞ！」',
      accentColor: '#78f08a',
      angerLevel: 0,
    },
    {
      voiceId: 'cmd_ai_praise_02',
      category: 'praise',
      text: '「素晴らしい動きだ！ 指示通りの展開、戦況が一気に有利になったぞ！」',
      accentColor: '#78f08a',
      angerLevel: 0,
    },
    {
      voiceId: 'cmd_ai_praise_03',
      category: 'praise',
      text: '「完璧だ！ お前が動いてくれると作戦が綺麗に決まるな、感謝するぞ！」',
      accentColor: '#78f08a',
      angerLevel: 0,
    },
  ],
  warn1: [
    {
      voiceId: 'cmd_ai_warn1_01',
      category: 'warn1',
      text: '「おい、聞こえているか？ 指示したポイントと逆方向に動いているぞ。進路を修正しろ。」',
      accentColor: '#ffd24c',
      angerLevel: 1,
    },
    {
      voiceId: 'cmd_ai_warn1_02',
      category: 'warn1',
      text: '「ちょっと待て、無線が届いてないのか？ さっきの作戦目標へ向かってくれ！」',
      accentColor: '#ffd24c',
      angerLevel: 1,
    },
    {
      voiceId: 'cmd_ai_warn1_03',
      category: 'warn1',
      text: '「おいおい、勝手に別行動するな。全体戦術が崩れる、指定地点へ急げ！」',
      accentColor: '#ffd24c',
      angerLevel: 1,
    },
  ],
  warn2: [
    {
      voiceId: 'cmd_ai_warn2_01',
      category: 'warn2',
      text: '「おいコラ！ いい加減にしろ！ 俺の指示を何回無視するつもりだ！？ 今すぐ目標へ向かえ！」',
      accentColor: '#ff8a3d',
      angerLevel: 2,
    },
    {
      voiceId: 'cmd_ai_warn2_02',
      category: 'warn2',
      text: '「ふざけるなよ！ 誰が指揮官だと思ってるんだ！ 勝手な真似をして味方を危険に晒すな！」',
      accentColor: '#ff8a3d',
      angerLevel: 2,
    },
    {
      voiceId: 'cmd_ai_warn2_03',
      category: 'warn2',
      text: '「チッ、全く話を聞かねえ奴だな！ 無線機ぶっ壊れてんのか！？ 指示通りに動けって言ってるだろうが！」',
      accentColor: '#ff8a3d',
      angerLevel: 2,
    },
  ],
  fury: [
    {
      voiceId: 'cmd_ai_fury_01',
      category: 'fury',
      text: '「貴様ぁぁっ！！ 俺の命令が聞こえんのかっ！！ 軍法会議にかけられたいのか、今すぐ指定ポイントへ突っ込めぇっ！！」',
      accentColor: '#ff4238',
      angerLevel: 3,
    },
    {
      voiceId: 'cmd_ai_fury_02',
      category: 'fury',
      text: '「いい加減にしろこの馬鹿野郎っ！！ 何のために俺が全軍を指揮してると思ってんだっ！！ 勝手にするなら勝手にしろっ……くそっ、頭が痛いぜ！」',
      accentColor: '#ff4238',
      angerLevel: 3,
    },
    {
      voiceId: 'cmd_ai_fury_03',
      category: 'fury',
      text: '「おいっ！！ 聞いてんのかこの野郎っ！！ 命令違反も大概にしろっ！！ 戻ったら始末書百枚書かせてやるからなっ！！」',
      accentColor: '#ff4238',
      angerLevel: 3,
    },
  ],
};

export const ALL_COMMANDER_AI_VOICE_IDS: readonly string[] = Object.values(COMMANDER_AI_RADIO_LINES)
  .flat()
  .map((l) => l.voiceId);

/**
 * Shuffle-bag selector for AI Commander radio orders & escalating scolding lines
 * so the same clip never plays back-to-back.
 */
export class CommanderAiRadioBank {
  private bags = new Map<CommanderAiRadioCategory, CommanderAiRadioLine[]>();
  private lastVoiceId = new Map<CommanderAiRadioCategory, string>();

  public reset(): void {
    this.bags.clear();
    this.lastVoiceId.clear();
  }

  public pick(category: CommanderAiRadioCategory): CommanderAiRadioLine {
    const pool = COMMANDER_AI_RADIO_LINES[category];
    let bag = this.bags.get(category);
    if (!bag || bag.length === 0) {
      bag = [...pool];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      const prev = this.lastVoiceId.get(category);
      if (prev && bag.length > 1 && bag[0].voiceId === prev) {
        const swap = 1 + Math.floor(Math.random() * (bag.length - 1));
        const tmp = bag[0];
        bag[0] = bag[swap];
        bag[swap] = tmp;
      }
      this.bags.set(category, bag);
    }
    const chosen = bag.shift() ?? pool[0];
    this.lastVoiceId.set(category, chosen.voiceId);
    return chosen;
  }
}

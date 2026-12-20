(function (root) {
  "use strict";
  root.PART1_GAME_CONTENT = {
    chapters: {
      "1": {
        title: "拾われた新人",
        text: "大会まで、あと5日。まずは部室で顔を合わせて、練習の勘を取り戻そう。分からないことは、素直に仲間に聞けばいい。焦らなくていい、一歩ずつだ。短い5日間だけど、短いからこそ、一日が濃い。"
      },
      "2": {
        title: "壁と仲間",
        text: "地区予選を抜けた先には、もっと高い壁がある。準決勝の相手は、あの赤城だ。整備と交流で、持てる武器を増やしておこう。焦る気持ちは分かる。でも、準備は裏切らない。"
      },
      "3": {
        title: "日本一",
        text: "残された時間は、あと少し。決勝の相手は、同じ部で揉まれてきた黒羽レン。積み上げたものを、全部出し切れ。最後の時間帯まで、できることはある。悔いのないように。"
      }
    },
    practice: {
      suguri: {
        name: "素振り",
        desc: "基本の素振りを繰り返して、実力そのものを鍛える。同じ動きを何度も重ねるほど、迷いが消えていく。体力をしっかり使うので、残りが心もとないときは無理をしないこと。"
      },
      renkei: {
        name: "連携",
        desc: "同席している仲間と呼吸を合わせる。合図を交わすたび、互いの絆が深まっていく。隣に誰もいないときは、合わせようがない。まずは誰かと場所を同じくすること。"
      },
      chousei: {
        name: "調整",
        desc: "呼吸と姿勢を整えて、体力を回復する。落ち着いた動きは、実力の基礎も少しずつ固めてくれる。追い込んだ日こそ、ここで立て直す。"
      }
    },
    actions: {
      practice: "練習",
      work: "バイト",
      rest: "休む",
      gear: "整備",
      talk: "交流",
      final: "決勝"
    },
    places: {
      "部室": {
        name: "部室",
        desc: "ホワイトボードと古いソファ。みんなが集まる、この5日間の拠点。白板の文字は、毎日少しずつ増えていく。"
      },
      "アリーナ控室": {
        name: "アリーナ控室",
        desc: "試合前の静けさ。ロッカーとモニター、そしてお互いの呼吸。ここに立つと、逃げ場はない。"
      },
      "ゲーセン": {
        name: "ゲーセン",
        desc: "ネオンの光と筐体の音。腕を試すにも、息抜きにもいい。レンはいつも、隅の対戦台にいる。"
      },
      "屋上": {
        name: "屋上",
        desc: "フェンス越しに街とアリーナが見える。風に当たると、言葉が素直になる。誰にも言えない話は、ここでなら言える。"
      },
      "商店街": {
        name: "商店街",
        desc: "提灯の灯る通り。買い物のついでに、肩の力を抜ける場所。屋台の匂いに、腹の音が鳴ることもある。"
      }
    },
    slots: {
      "午前": "朝の空気は澄んでいる。今日の一歩を、どこから始める？ 眠い頭も、体を動かせば目が覚める。",
      "午後": "日差しが高い。集中して向き合うなら、この時間。ひと休みを挟むなら、この時間の終わりに。",
      "夕方": "オレンジの光が差し込む。少しだけ、疲れが顔を出す時刻。今日中に、もう一歩だけ進んでおきたい。",
      "夜": "街の灯りがともる。今日の出来事を、ひとつずつ振り返ろう。無理せず休むのも、明日のための準備だ。"
    },
    matches: {
      region: {
        title: "地区予選・初戦",
        intro: "会場は小さなアリーナ。観客席は半分ほどだが、緊張はそれ以上だ。ハヤトの初戦、まずは自分の動きを取り戻せ。公式戦の空気は、練習とは違う。それでも、やることは一つだ。",
        tips: [
          "タイミングゲージは、中央のゾーンで止めるとスコアが伸びる。力まず、呼吸を合わせて。",
          "作戦は3つ。攻めたいか、守りたいか、仲間を信じるか。迷ったら、その日の気分で選ぼう。",
          "関係値が55以上の仲間は、試合をサポートしてくれる。普段の交流が、そのまま力になる。",
          "体力が足りないと、試合の力は落ちる。休むのも、立派な作戦のうちだ。"
        ],
        strategy: {
          attack: "強気に攻める。タイミング勝負は荒くなるが、一撃が重い。",
          guard: "守って流れを落ち着かせる。相手の焦りを、味方に付けよう。",
          bond: "仲間との連携を押し出す。絆が深いほど、数字になって返ってくる。"
        },
        roundLines: [
          "実況「地区予選、初戦！ 新人・蒼井ハヤト、入場！ 第1ラウンド、行きます！」"
        ],
        resultWin: [
          "実況「決まりました！ 地区予選、突破！」",
          "ハヤト「よしっ……！ まずは一つだ。」",
          "ユキ「おつかれさま！ 手当ては、次に活かしてね。」",
          "ミナト「悪くないわ。でも、ここは通過点。次を見なさい。」"
        ],
        resultLose: [
          "実況「惜しくも届かず……！ しかし、地区予選の通過は決まりました！」",
          "ハヤト「……内容は負けてる。次はこんなもんじゃない。」",
          "ハヤト「もっと余裕を持って動けるようになる。」",
          "ミナト「拾ってもらった通過よ。次はこうはいかないわよ。」"
        ]
      },
      semi: {
        title: "準決勝・対 赤城リョウタ",
        intro: "予選を勝ち抜いた先、準決勝の相手は赤城。約束通り、同じ舞台で当たった。客席からも、熱気が伝わってくる。赤城とは、入部した頃から何度もやり合ってきた。今日は、その集大成だ。",
        tips: [
          "準決勝は2ラウンド。2回のタイミングの積み重ねで、強さが決まる。",
          "赤城の気迫は本物だ。だが、作戦を変えれば流れは変わる。",
          "試合前のひとことが、関係にも試合にも残る。",
          "決断は一度きり。選んだひとことは、あとで必ず効いてくる。"
        ],
        strategy: {
          attack: "正面から打ち合う。元気な赤城に、真っ向勝負を挑む。",
          guard: "相手の勢いを受け止める。熱くなるほど、隙は生まれる。",
          bond: "チームの絆を思い出す。一人で戦っているわけじゃない。"
        },
        roundLines: [
          "実況「準決勝、第1ラウンド！ ハヤト対赤城、注目の一戦！」 赤城「約束通り、来たな！」",
          "実況「第2ラウンド！ 両者、息も合わぬ攻防！」 ハヤト「ここだ――！ 決める！」"
        ],
        resultWin: [
          "実況「勝者、蒼井ハヤト！」",
          "赤城「……はっ。今のは、俺の負けだ。悔しいな、くそ。」",
          "ハヤト「いい勝負だった。決勝、見ててくれよ。」",
          "赤城「当然だ。……次は負けねえからな！」",
          "ユキ「二人とも、すごい試合だったよ。おつかれさま。」"
        ],
        resultLose: [
          "実況「僅差！ しかし最後の連携が押し切った！ ハヤト、準決勝突破！」",
          "赤城「あーっ！ 納得いかねえ！ ……でも、最後に決めたのはお前だ。認めるよ。」",
          "ハヤト「赤城……ありがとう。次、絶対に勝つ。」",
          "ミナト「辛勝ね。でも、勝ちは勝ち。内容は、次で返しなさい。」"
        ]
      },
      final: {
        title: "決勝・対 黒羽レン",
        intro: "日本一決定戦。大きなアリーナの照明が、二機だけを照らす。相手は、同じ部で揉まれてきた黒羽レン。言葉は少ない。だが、その目は全部を語っていた。ゲーセンの隅で見てもらった合図の稽古――あの助言が、まだ手の中にある。さっきまで同じ輪にいた仲間と、今は向かい合っている。ここまで来れば、言葉はいらない。それでも、誰かの声が欲しくなる。",
        tips: [
          "決勝は3ラウンド。長い勝負だからこそ、1ラウンドずつ落ち着いて。",
          "決断で選んだ言葉は、決勝では力になる。信じた言葉を持って行こう。",
          "ここまで積み上げたものは、全部お前の中にある。",
          "サポートは決勝でも発動する。頼りになる仲間を、思い出しておこう。"
        ],
        strategy: {
          attack: "最後まで攻め切る。日本一は、待っていても来ない。",
          guard: "耐えて、読んで、返す。レンの攻めは静かだが、重い。",
          bond: "5日間で育てた絆を、全部乗せる。一人じゃない。"
        },
        roundLines: [
          "実況「日本一決定戦、第1ラウンド！ 蒼井ハヤト、黒羽レン――両者入場！」",
          "実況「第2ラウンド！ 一進一退、機体が交錯する！」 レン「……まだ、終わらない。」",
          "実況「最終ラウンド！ ここで決まらなければ、終わらない！」 ハヤト「あの時交わした言葉が、背中を押す……！ 全部出す、俺たちの日本一だ！」"
        ],
        resultWin: [
          "実況「決まりました！ 日本一は――蒼井ハヤト！」",
          "レン「……強かった。認める。」",
          "ハヤト「レン……ありがとう。お前がいたから、ここまで来られた。」",
          "ユキ「日本一……！ 本当に、おめでとう！」",
          "ミナト「よくやったわ。……短く言うわね。おめでとう。」"
        ],
        resultLose: [
          "実況「惜しくも……届かなかった！ 日本一まで、あと一歩！」",
          "レン「……悪くなかった。次は、もっと来い。」",
          "ハヤト「……悔しい。でも、次は絶対に勝つ。」",
          "ミナト「顔を上げなさい。あなたの5日間は、負けで終わらないわ。」"
        ]
      }
    },
    decisions: {
      semi: {
        title: "準決勝前のひとこと",
        prompt: "赤城が正面に立っている。試合前、何と声をかける？",
        options: {
          cheer: {
            label: "激励する",
            lines: [
              "ハヤト「赤城！ お前とここで当たるの、待ってたんだ！」",
              "赤城「ああ！ 俺もだ。手加減なしで行くぞ！」",
              "ハヤト「行くぞ、赤城！ 最高の試合にしよう！」"
            ]
          },
          provoke: {
            label: "挑発する",
            lines: [
              "ハヤト「その余裕、いつまで続くかな？」",
              "赤城「言ったな？ 後悔させてやる！」",
              "赤城「はっ、言うじゃねえか。その顔、最後にどうなるかな！」"
            ]
          },
          silent: {
            label: "黙って構える",
            lines: [
              "（ハヤトは何も言わず、機体のハッチを閉めた。）",
              "赤城「……いい目だ。手を抜いたら承知しねえぞ。」",
              "（赤城も、それ以上は何も言わなかった。静かに、機体へ向かう。）"
            ]
          }
        }
      },
      yuki: {
        title: "屋上の夜風",
        prompt: "ユキが、何か言いたそうにしている。どうする？",
        options: {
          honest: {
            label: "本音を話す",
            lines: [
              "ハヤト「なあ、ユキ。……正直、決勝が怖いんだ。」",
              "ユキ「……怖いのに、行こうとしてるんだね。」",
              "ユキ「大丈夫、任せて。私がちゃんと、見てるから。」",
              "ハヤト「……うん。ありがとう、ユキ。」"
            ]
          },
          dodge: {
            label: "ごまかす",
            lines: [
              "ハヤト「ん、なんでもない。平気だ。」",
              "ユキ「……そっか。無理してないといいけど。」",
              "（屋上の風が、少しだけ冷たく感じた。）"
            ]
          }
        }
      },
      final: {
        title: "決勝前、最後の言葉",
        prompt: "アリーナへの入口。決勝の前に、誰の言葉を胸に刻む？",
        options: {
          minato: {
            label: "ミナトの言葉",
            lines: [
              "ミナト「行きなさい。あなたは、もう十分強い。」",
              "ミナト「短く言うわね。勝ってきなさい、ハヤト。」",
              "ハヤト「はい。行ってきます、ミナトさん。」"
            ]
          },
          yuki: {
            label: "ユキの言葉",
            lines: [
              "ユキ「大丈夫、任せて。……ハヤトさんなら、きっと。」",
              "ユキ「タオルは、ここで預かってるね。」",
              "ハヤト「ありがとう、ユキ。行ってくる。」"
            ]
          },
          akagi: {
            label: "赤城の言葉",
            lines: [
              "赤城「俺が負けた相手だ。胸を張って行け！」",
              "赤城「決勝で負けたら、俺が笑うからな。……行ってこい！」",
              "ハヤト「ああ。お前の分まで、勝ってくる。」"
            ]
          },
          kurogane: {
            label: "レンの言葉",
            lines: [
              "レン「……決勝で待ってる。それだけだ。」",
              "レン「手加減はしない。来い。」",
              "ハヤト「ああ。待ってろ、レン。」"
            ]
          }
        }
      }
    },
    epilogues: {
      epi_minato: {
        title: "監督のノート",
        text: "大会のあと、部室のホワイトボードには新しい練習メニューが書かれていた。ミナトは短い言葉の間に、たくさんのことを書き込む人だ。ノートをめくると、最後に一行だけ走り書きがあった。「ハヤトへ。期待している。」ページの端には、試合の日付と小さな丸印。ひとつひとつが、ハヤトの5日間だった。",
        hidden: "ミナト「……何度読んでも同じよ。でも、嬉しいわね。ふふ。」"
      },
      epi_sena: {
        title: "隣の席のタオル",
        text: "部室の棚には、ユキが置いていったタオルが今もある。試合のたびに、彼女は誰よりも早く走って、誰よりも後に座った。「大丈夫、任せて」という言葉に、どれだけ支えられたか。ハヤトは今さらながら、その背中に頭が下がる思いだった。「次の試合の日も、隣にいるからね」。彼女はそう言って、また笑った。",
        hidden: "ユキ「……またこの話、読んでるの？ えへへ、嬉しいな。」"
      },
      epi_sena_romance: {
        title: "帰り道の約束",
        text: "商店街の灯りがつく頃、二人は並んで帰った。ユキが笑うと、胸の奥が少しだけ温かくなる。隣を歩く人の輪郭は、もう前とは違って見えた。「次は、試合のない日にね」と、ユキが言った。並んだ歩幅が、少しずつ揃っていく。それが、今は妙に嬉しかった。",
        hidden: "ユキ「……ねえ。手、つないでいい？ ……えへへ、ありがとう。」"
      },
      epi_akagi: {
        title: "赤城からのメッセージ",
        text: "スマホが震える。赤城からだ。「次は俺が勝つ。お前も、逃げるなよ」。相変わらずだな、と笑いながら、ハヤトは返信に少し迷った。最後に送ったのは、短い一行。「待ってる。次は、お前の番だ」。悔しさと、少しの安心。返信を送ると、すぐに「おう！」と返ってきた。",
        hidden: "赤城「……おい、まだそのやり取り見返してんのか？ 次は負けねえからな！」"
      },
      epi_kurogane: {
        title: "レンの一言",
        text: "決勝のあと、レンは控室の隅で、静かにヘッドホンを外した。「……お前とやって、分かったことがある」。ハヤトには、その意味がなんとなく分かった。同じ部で、同じ時間を過ごして、最後に試合で向き合った。レンはそれだけ言うと、また黙って画面へ戻った。「今度、教えてくれよ」。返事の代わりに、小さく手が振られた。",
        hidden: "レン「……また、やるか？」（その視線は、もう次へ向いていた。）"
      },
      epi_none: {
        title: "名前のない関係",
        text: "大会のあとの部室は、いつもと同じだった。誰かと特別に近づいたわけでも、傷つけたわけでもない。それだけの5日間だった。だが、ホワイトボードの端に、新しい予選の用紙が貼られている。「次は、誰と話そうか」。ハヤトは、名前の並ぶ紙をしばらく眺めていた。誰かと近づくのは、まだ先かもしれない。だが、次は自分から動こう。そう思えた。",
        hidden: "今度こそ、誰かの名前を覚えてもらおう。そう思って、ハヤトは最初の一歩を踏み出した。"
      }
    },
    titles: {
      win: "日本一の新人",
      lose: "あと一歩",
      relation: {
        epi_minato: "信頼の監督",
        epi_sena: "隣で支えた人",
        epi_sena_romance: "恋も勝ち取った日本一",
        epi_akagi: "越えた赤城",
        epi_kurogane: "認め合ったレン",
        epi_none: "新しい予選の紙"
      }
    },
    topics: {
      witnessed: [
        "{name}が{place}で見せた連携、思わず声が出た",
        "{name}のあの一撃、{place}の誰もが息をのんでた",
        "{name}は{place}で最後まで諦めなかった",
        "{name}と{place}で話したこと、まだ覚えてる",
        "{name}が{place}で笑った顔、初めて見た気がする",
        "{name}の整備、{place}でひとりだけ手を止めなかった",
        "{name}が{place}で交わした約束、ちゃんと見てた",
        "{name}の試合、{place}の大画面で見たんだ"
      ],
      heard: [
        "{name}が{place}で特訓してたらしい",
        "{name}、{place}で勝ち続けてるらしい",
        "{name}が{place}で悩んでたらしい。顔を見れば分かるけど",
        "{name}と誰かが{place}で話してたらしい。何の話だろうな",
        "{name}の機体、{place}で密かに調整されてるらしい",
        "{name}が{place}に行ったらしい。用事までは知らないけど",
        "{name}、{place}で新作を試したらしい。手が早かったって",
        "{name}の噂、{place}ではもう知らない人がいないらしい"
      ],
      diary: [
        "今日は{place}に長居した。足は疲れたけど、悪くない疲れ方",
        "{place}でのことを、布団に入ってから何度も思い返した",
        "明日は{place}から始めよう。朝のほうが、頭が回る気がする",
        "{place}の空気が、少しだけ変わった気がする。気のせいかもしれない",
        "書きたいことが多すぎて、{place}のことを一行しか書けなかった",
        "今日の{place}は、笑い声が多かった。それが、なんだか嬉しい",
        "誰の役に立てたかは分からない。でも{place}で、ちゃんと向き合った",
        "{place}の帰り道、少しだけ遠回りした。悪くない選択だった"
      ],
      rumor: [
        "{name}が{place}で何かを見た、って話。本当かは分からない",
        "{name}、{place}で何か企んでるらしい。顔がそう言ってた",
        "{name}と{place}の一件、結局どうなったんだろうな",
        "{name}が{place}で言った一言、まだ尾を引いてるらしい",
        "{name}の調子、{place}では評判らしい。会ってみたいな",
        "{name}が{place}に毎日来てるらしい。何をしてるんだろう",
        "{name}の噂、{place}で一番話されてるらしい。本人は知らないんだろうけど"
      ]
    },
    matchDrama: {
      region: {
        pre: [
          "実況「地区予選、まもなく開始！ 会場の熱気は、もう本番です！」",
          "ハヤト「初戦か……。手が震えてるのが、自分でも分かる。」",
          "ユキ「ハヤト、タオルと水分。……深呼吸して、いつも通りでいいからね。」",
          "ミナト「準備はできてる。迷ったら、一番シンプルな手よ。」",
          "赤城「おう、ハヤト！ 俺は別ブロックだ。準決勝で待ってるからな！」",
          "ハヤト「約束だ。お互い、そこまで負けずに上がろう！」",
          "ユキ「はいはい、二人とも。試合前は落ち着いて。ね？」",
          "レン「……準備ができたら、行け。待たせるな。」"
        ],
        mid: [
          "実況「第1ラウンド、両者一歩も引かない攻防！」",
          "ハヤト「（焦るな。相手の動き、ちゃんと見えてる。）」",
          "レン「……足、止めてるな。動け。」",
          "実況「おおっと、ここで蒼井、踏み込んだ！」",
          "ユキ「ハヤト、落ち着いて！ いつもの動きでいいよ！」",
          "ハヤト「（声が聞こえる。……一人じゃない。）」",
          "実況「蒼井、攻め返す！ 会場が盛り上がってまいりました！」"
        ],
        post: [
          "実況「地区予選、終了！ 会場は大きな拍手に包まれています！」",
          "ハヤト「……終わった。まだ、心臓が痛いくらい鳴ってる。」",
          "赤城「おう、お疲れさん。……次は準決勝で、だな。」",
          "ミナト「よく通ったわね。反省は明日の朝。今日は休みなさい。」",
          "ユキ「おつかれさま！ 手、貸して。次の準備、一緒にやろう？」",
          "ハヤト「ありがとう。……次はもっと、いい試合にする。」",
          "ミナト「明日は準決勝。今日はもう帰りなさい。」"
        ]
      },
      semi: {
        pre: [
          "実況「準決勝！ 蒼井対赤城、同期の二人が同じ舞台に立ちます！」",
          "赤城「約束通りだな、ハヤト。俺は、この日のために仕上げてきた。」",
          "ハヤト「同じだ。赤城、手加減なしで行くぞ。」",
          "ユキ「二人とも、けがしないでね。……本当に、それだけは。」",
          "ミナト「試合前に一つだけ。焦ったら負けよ。あなたは、待てる選手。」",
          "ハヤト「はい。……行ってきます！」",
          "赤城「待たせたな、ハヤト。」",
          "ハヤト「ちょうどいいタイミングだ。」"
        ],
        mid: [
          "実況「第1ラウンド、機体がぶつかり合う！ 熱量では赤城が上か！」",
          "赤城「はっ、どうした！ その程度かよ！」",
          "ハヤト「（ここで焦れたら、お前の思うつぼだ。落ち着け、俺。）」",
          "レン「……赤城の踏み込み、半拍早い。合わせるな。待て。」",
          "ユキ「二人とも、すごい！ まだ終わってないよ！」",
          "赤城「うるせえ、分かってる！ ハヤト、まだ足りねえぞ！」",
          "実況「第2ラウンド、両者の機体が重なる！」"
        ],
        post: [
          "実況「試合終了ー！ 準決勝、勝敗が決まりました！」",
          "赤城「……はあ、はあ。負けた。……悔しいけど、悔いじゃない。」",
          "ハヤト「赤城……。ありがとう。決勝で、借りを返してくる。」",
          "赤城「返せよ。俺の分まで、勝ってこい！」",
          "ミナト「次よ。喜ぶのは、優勝してから。」",
          "ユキ「二人とも、おつかれさま。……本当に、いい試合だったよ。」",
          "ハヤト「（体は重い。でも、心は軽い。……次だ。）」",
          "赤城「決勝、見てるからな。」"
        ]
      },
      final: {
        pre: [
          "実況「日本一決定戦！ 蒼井ハヤト、入場！ 対する黒羽レン、静かに構えます！」",
          "レン「……待ってた。」",
          "ハヤト「俺もだ。レン、最高の試合にしよう。」",
          "ミナト「ここまで来たら、楽しみなさい。それが一番強い。」",
          "ユキ「ハヤトさん、いってらっしゃい！ みんな、ここにいるからね！」",
          "赤城「俺の分も、ぶつけてこい！ それで負けたら、許さねえぞ！」",
          "レン「……始めよう。」"
        ],
        mid: [
          "実況「最終ラウンド！ 両者、限界まで機体を酷使しています！」",
          "レン「……まだ。まだ、終わらせない。」",
          "ハヤト「（みんなの声が、聞こえる。……俺一人じゃ、ここにいない。）」",
          "ユキ「ハヤトさん！ 届いてるよ、みんなの声！」",
          "実況「一進一退！ これは、日本一にふさわしい戦いだ！」",
          "赤城「声、出していけ！ 控室まで聞こえてるぞ！」",
          "ミナト「……静かに。選手は、自分の試合に集中しなさい。」",
          "実況「残り10秒！」"
        ],
        post: [
          "実況「決着ーっ！ 日本一が、今、決まりました！」",
          "ハヤト「……終わった。全部、出し切った。」",
          "レン「……いい試合だった。次は、もっと来い。」",
          "ミナト「おつかれさま。……短く言うわね。よくやったわ。」",
          "ユキ「みんな、おつかれさま！ 写真、撮ろう？ 今の顔、絶対いいと思う！」",
          "赤城「やったな……！ 本当に、やったな！」",
          "ハヤト「（仲間の顔が、うまく見えない。……笑ってる、気がする。）」",
          "ミナト「号令は明日。今日は笑っていなさい。」"
        ]
      }
    },
    extraScenes: [
      {
        id: "gx_morning_run",
        label: "朝のランニング",
        min_primary: 5,
        max_primary: 60,
        places: ["部室", "屋上"],
        time: ["午前"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、朝の{place}、空気がいいぞ。少し走らないか？」" },
          { speaker: "b", text: "{b}「走るって、本気で言ってる？ まだ体が起きてないんだけど」" },
          { speaker: "a", text: "{a}「軽くでいい。{a_first}も昨日の反省を、体に馴染ませたいんだ」" },
          { speaker: "b", text: "{b}「……分かったよ。{b_first}も付き合う。ただし、少しだけな」" },
          { speaker: "narrator", text: "（二人の足音が、{place}の静けさに重なっていった。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「お、{a}。もう走ってたのか。顔がすっきりしてるな」" },
            { speaker: "a", text: "{a}「{a_first}は朝が一番調子いいんだ。{b}も一緒にどうだ？」" },
            { speaker: "b", text: "{b}「いいな、それ。じゃあ、並んで走ろう」" }
          ],
          [
            { speaker: "a", text: "{a}「ほら、ペース上げるぞ。ついてこられるか？」" },
            { speaker: "b", text: "{b}「上等。そっちこそ、遅れるなよ」" },
            { speaker: "narrator", text: "（朝の光の中で、二人の呼吸が少しずつ揃っていく。）" }
          ]
        ],
        effects: { primary: 2, secondary: 2 }
      },
      {
        id: "gx_lunch_street",
        label: "昼の買い出し",
        min_primary: 10,
        max_primary: 65,
        places: ["商店街"],
        time: ["午後"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、昼どうする？ {place}で何か買って戻ろうか」" },
          { speaker: "b", text: "{b}「賛成。{b_first}はコロッケの誘惑に負けそうだ」" },
          { speaker: "a", text: "{a}「負けておけよ。{a_first}は焼き鳥。……あ、屋台の匂い、ずるいな」" },
          { speaker: "b", text: "{b}「帰り道で食べたら、部室に着く前に無くなるぞ」" },
          { speaker: "narrator", text: "（二人は顔を見合わせて、同時に笑った。）" }
        ],
        lines_variants: [
          [
            { speaker: "a", text: "{a}「{place}の新しい店、行列できてるな。……覗くだけ覗くか？」" },
            { speaker: "b", text: "{b}「覗くだけ、ね。{b_first}、その言葉を信じるからな」" },
            { speaker: "a", text: "{a}「信じてくれ。……たぶん、買うけど」" }
          ],
          [
            { speaker: "b", text: "{b}「屋台、二軒も回るの？」" },
            { speaker: "a", text: "{a}「一軒目は下見。二軒目が本命」" },
            { speaker: "b", text: "{b}「下見で買うタイプでしょ」" },
            { speaker: "a", text: "{a}「うるさい。腹が減ってるんだ」" }
          ]
        ],
        effects: { primary: 2, secondary: 2 }
      },
      {
        id: "gx_evening_cleanup",
        label: "夕方の片付け",
        min_primary: 5,
        max_primary: 70,
        places: ["部室"],
        time: ["夕方"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、片付け手伝ってくれるか。明日の朝、散らかってると集中できない」" },
          { speaker: "b", text: "{b}「いいよ。{b_first}は棚のほうをやる。……このノート、懐かしいな」" },
          { speaker: "a", text: "{a}「それは入部した日のやつだ。{a_first}の字、ひどかったろ」" },
          { speaker: "b", text: "{b}「ひどいっていうか……勢いだけは伝わる字」" },
          { speaker: "a", text: "{a}「褒めてるのか、それ」" },
          { speaker: "narrator", text: "（雑巾を絞る音と、笑い声が{place}に響いた。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「{a}、こっち終わったよ。……腰、伸ばしたら？」" },
            { speaker: "a", text: "{a}「助かる。{b}とやると、掃除も早いな」" },
            { speaker: "b", text: "{b}「ふふ、また呼んでよ。ついでに{place}の掃除もしたくなるから」" }
          ]
        ],
        effects: { primary: 1, secondary: 2 }
      },
      {
        id: "gx_night_stars",
        label: "夜の屋上",
        min_primary: 30,
        max_primary: 85,
        places: ["屋上"],
        time: ["夜"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、まだ起きてたのか。……星、きれいだな」" },
          { speaker: "b", text: "{b}「うん。{place}にいると、落ち着かなくて。少し風に当たってた」" },
          { speaker: "a", text: "{a}「{a_first}もだ。明日のこと考えてたら、眠れなくなって」" },
          { speaker: "b", text: "{b}「同じだね。……ねえ、明日、大丈夫かな」" },
          { speaker: "a", text: "{a}「大丈夫だ。{b}がいるんだから。……なんてな」" },
          { speaker: "b", text: "{b}「なにそれ。……でも、少し安心した」" }
        ],
        lines_variants: [
          [
            { speaker: "a", text: "{a}「寒くないか？ 上着、持ってくるよ」" },
            { speaker: "b", text: "{b}「大丈夫。……{b_first}より、{a}のほうが寒そうだけど」" },
            { speaker: "a", text: "{a}「じゃあ、肩でも貸そうか」" },
            { speaker: "b", text: "{b}「……ばか。でも、少しだけ」" }
          ],
          [
            { speaker: "a", text: "{a}「眠れないなら、少し話そう。明日の作戦でも、なんでも」" },
            { speaker: "narrator", text: "（{b}は少しだけ迷って、それから静かに口を開いた。）" },
            { speaker: "a", text: "{a}「俺でよければ、いくらでも付き合う」" },
            { speaker: "narrator", text: "（夜風が、二人の間を優しく通り過ぎた。）" }
          ]
        ],
        effects: { primary: 2, secondary: 3 },
        effects_by_axis: { romance: 1 }
      },
      {
        id: "gx_arcade_closing",
        label: "閉店前のゲーセン",
        min_primary: 20,
        max_primary: 75,
        places: ["ゲーセン"],
        time: ["夜"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、まだいたのか。閉店まであと30分だぞ」" },
          { speaker: "b", text: "{b}「あと1戦。{b_first}のコンボ、まだ指に馴染んでなくてさ」" },
          { speaker: "a", text: "{a}「なら、{a_first}が見てやる。どこで崩れるか、一緒に確認しよう」" },
          { speaker: "b", text: "{b}「助かる。……見ててくれ、今度は落とさない」" },
          { speaker: "narrator", text: "（筐体の音が、{place}の夜に小さく跳ねた。）" }
        ],
        lines_variants: [
          [
            { speaker: "a", text: "{a}「お、さっきより動きが違う。何を変えた？」" },
            { speaker: "b", text: "{b}「迷うのをやめた。……それだけだ」" },
            { speaker: "a", text: "{a}「一番難しいことを、一番簡単に言うな」" }
          ],
          [
            { speaker: "a", text: "{a}「閉店までに、あと何回できる？」" },
            { speaker: "b", text: "{b}「三回。……付き合う？」" },
            { speaker: "a", text: "{a}「もちろん。最後まで見るよ」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_locker_forgotten",
        label: "控室の忘れ物",
        min_primary: 10,
        max_primary: 60,
        places: ["アリーナ控室"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、これ忘れてたぞ。……ハンドタオル、か？」" },
          { speaker: "b", text: "{b}「あ、それ。{b_first}じゃなくて、たぶん誰かの」" },
          { speaker: "a", text: "{a}「持ち主、探すか。……なんか、ちょっと緊張ほぐれるな、こういうの」" },
          { speaker: "b", text: "{b}「うん。試合前って、どうしても気持ちが張るから。……ありがと、気づいてくれて」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「{a}、深呼吸してみて。{place}は、思ってるほど息苦しくないよ」" },
            { speaker: "a", text: "{a}「……ほんとだ。少し、楽になった」" },
            { speaker: "b", text: "{b}「ふふ、よかった」" }
          ]
        ],
        effects: { primary: 2, secondary: 2 }
      },
      {
        id: "gx_pre_match_breath",
        label: "試合前の呼吸",
        min_primary: 30,
        max_primary: 90,
        places: ["アリーナ控室"],
        time: ["午前", "午後"],
        requires_all: ["レンの助言"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、少し付き合ってくれ。……呼吸が浅くなってる気がする」" },
          { speaker: "b", text: "{b}「いいよ。{place}で、昔やったな、こういうの。……吸って、止めて、吐く」" },
          { speaker: "a", text: "{a}「……ふっ。……お、落ち着く」" },
          { speaker: "b", text: "{b}「でしょ。{b_first}も本番前にやるんだ。……ほら、もう一回」" },
          { speaker: "a", text: "{a}「ありがとう。……よし、行ける」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「{a}、手、震えてる」" },
            { speaker: "a", text: "{a}「本気の証拠だ。……握ってくれるか？」" },
            { speaker: "b", text: "{b}「……いいよ。落ち着くまで、こうしてよう」" }
          ],
          [
            { speaker: "a", text: "{a}「なあ、緊張してるのは俺だけじゃないよな」" },
            { speaker: "b", text: "{b}「当たり前。でも、それが普通だと思う」" },
            { speaker: "a", text: "{a}「……そっか。なら、普通のまま行くか」" },
            { speaker: "narrator", text: "（控室のざわめきが、少しだけ遠くなった。）" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_after_semi_shoulder",
        label: "準決勝のあとの肩",
        min_primary: 30,
        max_primary: 95,
        places: ["アリーナ控室"],
        time: ["夕方"],
        requires_all: ["準決勝突破"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}……肩、大丈夫か？ 最後の連携、かなり無理してただろ」" },
          { speaker: "b", text: "{b}「うん。でも、勝ったんだよ。{b_first}、今はそれでいいの」" },
          { speaker: "a", text: "{a}「……そうだな。決勝までに、ちゃんと休ませる。{a_first}がついてる」" },
          { speaker: "b", text: "{b}「ありがとう。……ちょっと、座ってもいい？」" },
          { speaker: "a", text: "{a}「もちろん。ほら、タオル。……よくやった、本当に」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「{place}の空気、変わったね。決勝が近いせいかな」" },
            { speaker: "a", text: "{a}「せいかな、じゃない。お前のおかげだ。……あと少し、頼むぞ」" },
            { speaker: "b", text: "{b}「任せて。少し休んだら、また立つから」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_final_eve_window",
        label: "決勝前夜の窓",
        min_primary: 35,
        max_primary: 95,
        places: ["部室", "屋上"],
        time: ["夜"],
        requires_all: ["決勝前"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、まだ残ってたのか。……{place}の窓、明かりが落ち着かないな」" },
          { speaker: "b", text: "{b}「{b_first}は、落ち着いてる。……たぶん、緊張しすぎて分からなくなってるけど」" },
          { speaker: "a", text: "{a}「はは、それ分かる。{a_first}もだ。怖いのに、早く始まってほしい」" },
          { speaker: "b", text: "{b}「同じだね。……ねえ、明日が終わったら、何を話す？」" },
          { speaker: "a", text: "{a}「決まってる。今日のことだよ。この夜のこと」" },
          { speaker: "b", text: "{b}「……いいね。じゃあ、明日は勝って、ここに戻って話そう」" }
        ],
        lines_variants: [
          [
            { speaker: "a", text: "{a}「今日の{place}、いつもと違って見えるな」" },
            { speaker: "b", text: "{b}「うん。試合の前って、全部が少し特別に見える」" },
            { speaker: "a", text: "{a}「特別か。……なら、この時間も、ちゃんと覚えておこう」" }
          ],
          [
            { speaker: "b", text: "{b}「明日、勝ったら何する？」" },
            { speaker: "a", text: "{a}「まず、みんなにありがとうって言う」" },
            { speaker: "b", text: "{b}「じゃあ、{b_first}にも言ってね」" },
            { speaker: "a", text: "{a}「一番に言うよ」" }
          ]
        ],
        effects: { primary: 3, secondary: 3 },
        effects_by_axis: { romance: 1 }
      },
      {
        id: "gx_after_win_quiet",
        label: "勝利のあとの静けさ",
        min_primary: 40,
        max_primary: 100,
        places: ["アリーナ控室"],
        requires_all: ["勝利"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（歓声が遠のいた{place}で、{a}は壁にもたれていた。）" },
          { speaker: "a", text: "{a}「{b}……見たか。{a_first}、勝ったんだ。まだ実感がなくて」" },
          { speaker: "b", text: "{b}「見てたよ。全部。……本当に、おつかれさま」" },
          { speaker: "a", text: "{a}「お前がいてくれたからだ。……うん、今は、ありがとうって言わせてくれ」" },
          { speaker: "b", text: "{b}「ふふ。言われ慣れてないから、照れるな。……でも、嬉しい」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「手、出して。震えてるよ」" },
            { speaker: "a", text: "{a}「……ばれてたか。今のは、嬉しさのほうだ」" },
            { speaker: "b", text: "{b}「知ってる。だから、笑ってるんだよ、{b_first}も」" }
          ],
          [
            { speaker: "a", text: "{a}「今日のこと、忘れない」" },
            { speaker: "narrator", text: "（控室の時計が、優しく秒を刻んでいた。）" },
            { speaker: "b", text: "{b}「忘れないでね」" }
          ]
        ],
        effects: { primary: 3, secondary: 2 },
        effects_by_axis: { romance: 1 }
      },
      {
        id: "gx_after_loss_quiet",
        label: "敗北のあとの控室",
        min_primary: 30,
        max_primary: 95,
        places: ["アリーナ控室"],
        requires_all: ["敗北"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（{place}。モニターの光だけが、まだ点いていた。）" },
          { speaker: "a", text: "{a}「……ごめん。最後の一本、{a_first}が取りきれなかった」" },
          { speaker: "b", text: "{b}「謝らないで。{b_first}も、隣で見てた。全部、お前の試合だった」" },
          { speaker: "a", text: "{a}「……悔しい。すごく、悔しい」" },
          { speaker: "b", text: "{b}「うん。悔しいね。……でも、{place}まで来る強さは、ちゃんとあった」" },
          { speaker: "a", text: "{a}「次は、もっと強くなる。約束する」" },
          { speaker: "b", text: "{b}「約束、ね。じゃあ、{b_first}も隣で見てる。何回だって」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「顔、上げて。……{a}の負け方を、笑う人はいないよ」" },
            { speaker: "a", text: "{a}「……ありがとう。少しだけ、顔を上げる」" }
          ],
          [
            { speaker: "a", text: "{a}「悔しさを、忘れないようにしたい」" },
            { speaker: "b", text: "{b}「忘れなくても、抱えすぎないで」" },
            { speaker: "a", text: "{a}「……うん。次は、もっと笑って終わりたい」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_shared_umbrella",
        label: "相合傘の帰り道",
        min_primary: 45,
        max_primary: 85,
        places: ["商店街"],
        time: ["夕方", "夜"],
        requires_romance_allowed: true,
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（急に降り出した雨。{place}の軒先で、{a}と{b}は立ち尽くしていた。）" },
          { speaker: "a", text: "{a}「……傘、一本しかないな」" },
          { speaker: "b", text: "{b}「じゃあ、半分ずつ。肩、濡れてもいい？」" },
          { speaker: "a", text: "{a}「{a_first}が濡れる。{b}は風邪ひくな。ほら、こっち」" },
          { speaker: "b", text: "{b}「……ふふ。じゃあ、遠慮なく」" },
          { speaker: "narrator", text: "（段差のない路地を、二人はゆっくり歩いた。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「{a}、声、近いよ」" },
            { speaker: "a", text: "{a}「……ごめん。でも、離れたら濡れるだろ」" },
            { speaker: "b", text: "{b}「……そうだね。じゃあ、もう少しだけ」" }
          ],
          [
            { speaker: "a", text: "{a}「雨、やまないでくれ」" },
            { speaker: "b", text: "{b}「なんで？」" },
            { speaker: "a", text: "{a}「理由は……言わない」" },
            { speaker: "b", text: "{b}「ずるい」" }
          ]
        ],
        effects: { primary: 2, secondary: 2 },
        effects_by_axis: { romance: 3 }
      },
      {
        id: "gx_cold_hands",
        label: "冷えた手",
        min_primary: 50,
        max_primary: 90,
        places: ["屋上"],
        time: ["夜"],
        requires_romance_allowed: true,
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、手、赤くなってるぞ。{place}の夜は冷えるから」" },
          { speaker: "b", text: "{b}「平気。……って言いたいけど、正直、冷たい」" },
          { speaker: "a", text: "{a}「ほら。{a_first}の手、あったかいだろ」" },
          { speaker: "b", text: "{b}「……うん。びっくりするくらい」" },
          { speaker: "a", text: "{a}「なら、もう少しこうしてよう。……嫌じゃないなら」" },
          { speaker: "b", text: "{b}「……嫌じゃない。むしろ、もうちょっと」" }
        ],
        effects: { primary: 1, secondary: 3 },
        effects_by_axis: { romance: 3 }
      },
      {
        id: "gx_jealous_glance",
        label: "遠くの笑い声",
        min_primary: 40,
        max_primary: 80,
        places: ["部室", "商店街"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（{place}の向こうで、{b}が誰かと笑っていた。）" },
          { speaker: "a", text: "{a}「……あ。{b}だ。楽しそうだな」" },
          { speaker: "a", text: "{a}「（近づきたいけど、今の輪に入るのは、ちょっと違う気がする。）」" },
          { speaker: "a", text: "{a}「……よし。呼ばれたら行こう。{a_first}は、{a_first}のことをする」" },
          { speaker: "narrator", text: "（その背中は、少しだけ寂しく、少しだけ大人びていた。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「あ、{a}。今、そっち見てた？」" },
            { speaker: "a", text: "{a}「見てない。……たぶん」" },
            { speaker: "b", text: "{b}「なにそれ。ふふ、変なの」" }
          ]
        ],
        effects: { primary: 0, secondary: 1 }
      },
      {
        id: "gx_gear_argument",
        label: "整備方針の衝突",
        min_primary: 0,
        max_primary: 45,
        places: ["部室"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、この機体の整備、方針が違うと思う。{a_first}は基礎を固めたい」" },
          { speaker: "b", text: "{b}「でも、このままじゃ試合に間に合わない。{b_first}は、今の形を仕上げたい」" },
          { speaker: "a", text: "{a}「焦って仕上げると、本番で崩れる。それは練習で何度も見た」" },
          { speaker: "b", text: "{b}「……分かった。なら、根拠を数字で出してくれ。納得したら従う」" },
          { speaker: "a", text: "{a}「よし。そこまで言うなら、今夜まとめる。逃げるなよ」" },
          { speaker: "b", text: "{b}「は、逃げるわけないだろ」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「……さっきは言い過ぎた。悪い」" },
            { speaker: "a", text: "{a}「{a_first}も熱くなった。……二人とも、勝ちたいだけなのにな」" },
            { speaker: "b", text: "{b}「だな。じゃあ、もう一回、頭から整理しよう」" }
          ]
        ],
        effects: { primary: -3, secondary: 1 }
      },
      {
        id: "gx_silence_after",
        label: "沈黙のあとで",
        min_primary: 10,
        max_primary: 55,
        places: ["部室", "屋上"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（{place}。{a}と{b}の間に、言い出せない沈黙が残っていた。）" },
          { speaker: "a", text: "{a}「……なあ。さっきのこと、{a_first}が悪かった」" },
          { speaker: "b", text: "{b}「……{b_first}も、言い方がきつかった。ごめん」" },
          { speaker: "a", text: "{a}「謝るのは、二人ともだな。……飲み物、買ってくるよ」" },
          { speaker: "b", text: "{b}「じゃあ、{b_first}は場所を取っておく。戻ってきたら、また話そう」" },
          { speaker: "narrator", text: "（短いやりとりで、空気が少しだけ軽くなった。）" }
        ],
        lines_variants: [
          [
            { speaker: "a", text: "{a}「（言葉にしたら、簡単なことだったのに。）」" },
            { speaker: "b", text: "{b}「……なに、独り言？」" },
            { speaker: "a", text: "{a}「いや。……ありがとう、って言おうとした」" },
            { speaker: "b", text: "{b}「ふ、早すぎるだろ。まだ何もしてない」" }
          ],
          [
            { speaker: "a", text: "{a}「なあ、さっきの件だけど。俺が先に言いすぎた」" },
            { speaker: "b", text: "{b}「分かってる。……でも、言ってくれて助かった」" },
            { speaker: "a", text: "{a}「次は、ちゃんと聞く。約束する」" },
            { speaker: "narrator", text: "（{place}の空気が、ゆっくりと元に戻っていく。）" }
          ]
        ],
        effects: { primary: 2, secondary: 2 }
      },
      {
        id: "gx_overwork_worry",
        label: "やりすぎの心配",
        min_primary: 20,
        max_primary: 65,
        places: ["アリーナ控室", "部室"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、もう何時間も続けてるだろ。休めよ」" },
          { speaker: "b", text: "{b}「あと少しだけ。{b_first}、ここで止めたら取り戻せない気がして」" },
          { speaker: "a", text: "{a}「取り戻せなくてもいい。{a_first}が付き合うから、今は休む。な？」" },
          { speaker: "b", text: "{b}「……分かった。少しだけ、座る」" },
          { speaker: "a", text: "{a}「少しでいい。ほら、水分。……お前が倒れたら、本番どころじゃないんだぞ」" },
          { speaker: "b", text: "{b}「……うん。ありがとう、気づいてくれて」" }
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_three_meal",
        label: "三人の食卓",
        min_primary: 45,
        max_primary: 90,
        places: ["商店街"],
        time: ["夕方", "夜"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{b}、{c}、今から{place}で食べないか？ 三人だと、いろいろ頼める」" },
          { speaker: "b", text: "{b}「いいね。{b_first}は、ここの焼きそばが好き」" },
          { speaker: "c", text: "{c}「{c_first}は、何でもいい。……ただ、早く座りたい」" },
          { speaker: "a", text: "{a}「よし、決まり。一番高いのは、{a_first}が払うか」" },
          { speaker: "b", text: "{b}「今の、聞き逃さなかったよ？」" },
          { speaker: "c", text: "{c}「……記録しておく」" },
          { speaker: "narrator", text: "（三人分の椅子を引く音が、{place}に響いた。）" }
        ],
        lines_variants: [
          [
            { speaker: "c", text: "{c}「試合の話ばかりで、悪いな。……他の話でもしないか」" },
            { speaker: "b", text: "{b}「いいね。じゃあ、好きな食べ物から」" },
            { speaker: "a", text: "{a}「それ、試合より熱くなるやつだ」" }
          ],
          [
            { speaker: "b", text: "{b}「次はどこ行く？」" },
            { speaker: "c", text: "{c}「屋上がいい。静かだから」" },
            { speaker: "a", text: "{a}「よし、じゃあ明日は屋上で」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_team_whiteboard",
        label: "ホワイトボード作戦会議",
        min_primary: 40,
        max_primary: 85,
        places: ["部室"],
        c_role: "監督",
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「{c}、少し作戦を整理したいんですけど、いいですか。{b}も一緒に」" },
          { speaker: "c", text: "{c}「ええ。時間は10分。要点だけ書きなさい」" },
          { speaker: "b", text: "{b}「まず、序盤の入り。ここが曖昧だと、全部崩れると思う」" },
          { speaker: "c", text: "{c}「短く言うわね。その通り。では、順番を決めなさい」" },
          { speaker: "a", text: "{a}「はい。じゃあ、入りは{b}、詰めは{a_first}で」" },
          { speaker: "c", text: "{c}「決まったわ。実行するのはあなたたち。期待しているわよ」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「一つだけ。迷ったときの合図も決めておかないか」" },
            { speaker: "c", text: "{c}「いい指摘。短く、一つだけ決めなさい」" },
            { speaker: "a", text: "{a}「なら、呼吸を合わせる合図で。それで迷いを切ります」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_group_photo",
        label: "記念写真",
        min_primary: 55,
        max_primary: 95,
        places: ["部室", "アリーナ控室"],
        c_role: "監督",
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「ちょっと待って、写真撮らないか。この五日間、一枚くらい残したい」" },
          { speaker: "b", text: "{b}「いいね。じゃあ、並ぼう。……どこ立つの？」" },
          { speaker: "c", text: "{c}「そこは{c_first}が撮るわ。監督は写真に入らないものよ」" },
          { speaker: "a", text: "{a}「え、でも……」" },
          { speaker: "c", text: "{c}「早くなさい。また次の写真もあるでしょ」" },
          { speaker: "narrator", text: "（シャッター音。その後の笑い声まで、全部残っていく気がした。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「ねえ、目閉じてない？ もう一枚」" },
            { speaker: "a", text: "{a}「お前のせいで笑っただろ。……でも、いい一枚だ」" }
          ]
        ],
        effects: { primary: 2, secondary: 2 }
      },
      {
        id: "gx_night_bus",
        label: "夜の帰り道",
        min_primary: 25,
        max_primary: 75,
        places: ["商店街"],
        time: ["夜"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「終バス、ぎりぎりだったな。……乗ってよかった」" },
          { speaker: "b", text: "{b}「うん。走らなくて正解。……あ、見て、街の灯り」" },
          { speaker: "a", text: "{a}「きれいだな。試合の日って、景色まで違って見える」" },
          { speaker: "b", text: "{b}「分かる。……ねえ、明日も並んで帰れるといいね」" },
          { speaker: "a", text: "{a}「決勝まで行けばな。……行こうぜ。そうなったら、この席取っておく」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「眠い？」" },
            { speaker: "a", text: "{a}「少し。でも、この時間は惜しいんだよ。起きてたい」" },
            { speaker: "b", text: "{b}「変なの。じゃあ、話してよ」" }
          ],
          [
            { speaker: "a", text: "{a}「なあ、明日の朝、迎えに行くよ」" },
            { speaker: "b", text: "{b}「いいの？ 嬉しい」" },
            { speaker: "a", text: "{a}「その代わり、寝坊するなよ」" }
          ]
        ],
        effects: { primary: 2, secondary: 2 },
        effects_by_axis: { romance: 1 }
      },
      {
        id: "gx_yuki_bandage",
        label: "ユキの手当て",
        min_primary: 15,
        max_primary: 70,
        places: ["部室", "アリーナ控室"],
        b_role: "マネージャー",
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（気づくと、{a}の指に小さなかすり傷が増えていた。）" },
          { speaker: "b", text: "{b}「はい、手、出して。消毒して、絆創膏貼るから」" },
          { speaker: "a", text: "{a}「こんなの平気だよ。……でも、ありがとう」" },
          { speaker: "b", text: "{b}「平気じゃないの。毎日見てるんだから、分かるんだよ。大丈夫、任せて」" },
          { speaker: "a", text: "{a}「ユキは、いつもそうだな。……助かってます、本当に」" },
          { speaker: "b", text: "{b}「ふふ。それなら、いいの」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「次は自分で手当てできるように、教えるね。試合中に一人のこともあるんだから」" },
            { speaker: "a", text: "{a}「頼む。ユキ先生、厳しくなさそうで厳しいから」" },
            { speaker: "b", text: "{b}「当然でしょ？ 大事な仲間の体だもん」" }
          ],
          [
            { speaker: "b", text: "{b}「はい、もう終わり。……次は気をつけてね」" },
            { speaker: "a", text: "{a}「次も、ユキに頼っていい？」" },
            { speaker: "b", text: "{b}「もちろん。いつでもおいで」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_yuki_honest",
        label: "ユキの本音",
        min_primary: 45,
        max_primary: 85,
        places: ["屋上", "商店街"],
        time: ["夜"],
        b_role: "マネージャー",
        needs_shared_event: false,
        lines: [
          { speaker: "b", text: "{b}「ねえ、少し聞いてもらえる？ {b_first}、みんなの前では平気なふりしてるけど……」" },
          { speaker: "a", text: "{a}「うん。ここなら誰も来ない。話してくれ」" },
          { speaker: "b", text: "{b}「本当は、全部支えきれるか不安で。それなのに、大丈夫って言っちゃう自分が嫌で」" },
          { speaker: "a", text: "{a}「それ、嫌じゃないだろ。支えたいから言ってるんだ。……俺も同じだ。不安なのに、平気な顔して練習してる」" },
          { speaker: "b", text: "{b}「……そっか。同じ、なんだね」" },
          { speaker: "a", text: "{a}「同じだ。だから、無理なときは無理って言おう。約束だ」" },
          { speaker: "b", text: "{b}「うん。約束。……少し、軽くなった。ありがとう」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「ねえ、誰かに話すの、久しぶりかも」" },
            { speaker: "a", text: "{a}「なら、これから何度でも話してくれ。全部聞くから」" },
            { speaker: "b", text: "{b}「うん。じゃあ、また頼ってもいい？」" },
            { speaker: "a", text: "{a}「もちろん。頼られるの、嫌いじゃないんだ」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 },
        effects_by_axis: { romance: 2 }
      },
      {
        id: "gx_minato_notebook",
        label: "監督のノート",
        min_primary: 25,
        max_primary: 80,
        places: ["部室"],
        b_role: "監督",
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（ホワイトボードの横に、{b}のノートが開かれていた。）" },
          { speaker: "b", text: "{b}「見たの？ ……構わないわ。選手の記録よ」" },
          { speaker: "a", text: "{a}「すごい……全員の癖まで書いてある」" },
          { speaker: "b", text: "{b}「当たり前でしょ。強さは一人ずつ違う。同じ練習で全員が伸びるわけじゃない」" },
          { speaker: "a", text: "{a}「……これを毎日？」" },
          { speaker: "b", text: "{b}「短く言うわね。あなたたちが本気なら、こっちも本気。それだけ」" }
        ],
        lines_variants: [
          [
            { speaker: "a", text: "{a}「あの、俺のページ、赤で囲んであるんですけど」" },
            { speaker: "b", text: "{b}「期待の印よ。……深く考えないこと」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_minato_afterhours",
        label: "夕方の監督室",
        min_primary: 40,
        max_primary: 90,
        places: ["屋上", "部室"],
        time: ["夕方"],
        b_role: "監督",
        needs_shared_event: false,
        lines: [
          { speaker: "b", text: "{b}「ここにいたの。探したわ。少し、いいかしら」" },
          { speaker: "a", text: "{a}「はい。何かありましたか」" },
          { speaker: "b", text: "{b}「決勝の話。あなた、まだ何か抱えてるでしょ」" },
          { speaker: "a", text: "{a}「……分かりますか」" },
          { speaker: "b", text: "{b}「当たり前。顔に書いてある。話しなさい。長くなくていい」" },
          { speaker: "a", text: "{a}「……怖いんです。負けるのが。期待に応えられないのが」" },
          { speaker: "b", text: "{b}「短く言うわね。怖いなら、怖いまま行きなさい。私はそれでも、あなたを見てる」" }
        ],
        lines_variants: [
          [
            { speaker: "a", text: "{a}「ミナトさんは、怖くないんですか」" },
            { speaker: "b", text: "{b}「怖いわよ。でも、怖がってる場合じゃないの」" },
            { speaker: "a", text: "{a}「……強いですね」" },
            { speaker: "b", text: "{b}「強くない。ただ、諦めが悪いだけ」" }
          ]
        ],
        effects: { primary: 3, secondary: 3 }
      },
      {
        id: "gx_rival_bench",
        label: "控室のライバル",
        min_primary: 35,
        max_primary: 85,
        places: ["アリーナ控室"],
        b_role: "選手",
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「隣、空いてるか」" },
          { speaker: "b", text: "{b}「ああ。……緊張、してるのか」" },
          { speaker: "a", text: "{a}「してるさ。隠したって仕方ない」" },
          { speaker: "b", text: "{b}「……正直で、いいな。{b_first}も同じだ」" },
          { speaker: "a", text: "{a}「お前でも、緊張するんだな」" },
          { speaker: "b", text: "{b}「するに決まってる。……でも、隣に誰かいるのと、違うな」" },
          { speaker: "a", text: "{a}「奇遇だな。俺も今、そう思ってた」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「なあ。今日の試合、手加減するなよ」" },
            { speaker: "a", text: "{a}「しない。お前こそ、全部出せ」" },
            { speaker: "b", text: "{b}「は、言われるまでもない」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_gamecenter_lesson",
        label: "ゲーセンの無言稽古",
        min_primary: 25,
        max_primary: 80,
        places: ["ゲーセン"],
        b_role: "選手",
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「その操作、見てていいか。参考にしたい」" },
          { speaker: "b", text: "{b}「好きにしろ。……ただ、見るだけじゃ分からんぞ」" },
          { speaker: "a", text: "{a}「なら、対戦してくれ。負けても学ぶから」" },
          { speaker: "b", text: "{b}「……いい返事だ。来い」" },
          { speaker: "narrator", text: "（筐体の光が、二人の手元を照らした。言葉は少なく、ラウンドは長かった。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「今の、なぜ外したと思う」" },
            { speaker: "a", text: "{a}「……焦った。次は待てる」" },
            { speaker: "b", text: "{b}「それでいい。もう一回だ」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_past_event_retell",
        label: "あの日の話",
        min_primary: 40,
        max_primary: 85,
        places: ["部室", "屋上"],
        needs_shared_event: true,
        lines: [
          { speaker: "a", text: "{a}「{b}、前にあったこと、まだ覚えてるか。{past_event}」" },
          { speaker: "b", text: "{b}「覚えてる。あの時はびっくりしたけど……今なら少し、分かる気がする」" },
          { speaker: "a", text: "{a}「分かる、のか？」" },
          { speaker: "b", text: "{b}「うん。あの時、お前が何を見てたか。……今の{b_first}なら、同じことをする」" },
          { speaker: "a", text: "{a}「……そうか。なんか、嬉しいな」" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「あのこと、誰かに話した？」" },
            { speaker: "a", text: "{a}「話してない。{b}だけだ」" },
            { speaker: "b", text: "{b}「なら、{b_first}も誰にも言わない。……約束」" }
          ]
        ],
        effects: { primary: 2, secondary: 2 },
        effects_by_axis: { romance: 1 }
      },
      {
        id: "gx_topic_swap",
        label: "噂の交換",
        min_primary: 25,
        max_primary: 75,
        places: ["部室", "商店街", "屋上"],
        needs_shared_event: false,
        lines: [
          { speaker: "a", text: "{a}「なあ、{b}。そういえば、{topic}」" },
          { speaker: "b", text: "{b}「……知ってる。でも、その話、どこで聞いた？」" },
          { speaker: "a", text: "{a}「どこって……気づいたら知ってた。変だな」" },
          { speaker: "b", text: "{b}「ふふ。そういうものだよ。{place}にいると、自然に耳に入ってくる」" },
          { speaker: "a", text: "{a}「なら、{a_first}も誰かに話そう。噂は回したほうが楽しい」" },
          { speaker: "b", text: "{b}「ほどほどにね。でも、その気持ちは分かる」" }
        ],
        effects: { primary: 1, secondary: 2 }
      },
      {
        id: "gx_rainy_indoor",
        label: "雨の日の屋内練",
        min_primary: 10,
        max_primary: 70,
        places: ["部室"],
        time: ["午後"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（雨の音が{place}を包んでいた。窓の外は灰色なのに、中は妙に明るい。）" },
          { speaker: "a", text: "{a}「外は無理だな。狭いけど、できることをやろう」" },
          { speaker: "b", text: "{b}「なら、反射神経の練習はどう？ ボール当て、部室版」" },
          { speaker: "a", text: "{a}「それ、普通に痛くないか？」" },
          { speaker: "b", text: "{b}「手加減するよ。……たぶん」" },
          { speaker: "narrator", text: "（数分後、二人は真剣に、そして無駄に本気でボールを投げ合っていた。）" },
          { speaker: "a", text: "{a}「ちょ、待、顔はやめろ！」" },
          { speaker: "b", text: "{b}「試合では顔も狙われるかもよ？ ほら、避けて！」" },
          { speaker: "a", text: "{a}「本番は顔じゃなくて機体だろ！ 理論をすり替えるな！」" },
          { speaker: "b", text: "{b}「細かいことは気にしない。ほら、次行くよ」" },
          { speaker: "a", text: "{a}「くそ、やるならこっちも本気だ。覚悟しろよ！」" },
          { speaker: "narrator", text: "（笑い声で、雨の音が少しだけ遠くなった。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「雨、やみそうにないね」" },
            { speaker: "a", text: "{a}「なら、もう少し付き合ってくれ。今の、いい感覚だった」" },
            { speaker: "b", text: "{b}「しょうがないな。じゃあ、もう一回だけ」" },
            { speaker: "b", text: "{b}「……あと五回くらい、かな」" },
            { speaker: "a", text: "{a}「増えてる！」" }
          ],
          [
            { speaker: "a", text: "{a}「雨、もう少しだけ降ってくれないかな」" },
            { speaker: "b", text: "{b}「なんで？」" },
            { speaker: "a", text: "{a}「この時間が、ちょっと楽しいから」" },
            { speaker: "b", text: "{b}「変なの」" },
            { speaker: "narrator", text: "（雨音が、二人の笑いを隠してくれた。）" }
          ]
        ],
        effects: { primary: 2, secondary: 2 }
      },
      {
        id: "gx_final_morning_note",
        label: "朝のメモ",
        min_primary: 40,
        max_primary: 95,
        places: ["部室"],
        time: ["午前"],
        requires_all: ["決勝前"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（決勝の朝。{place}のホワイトボードに、見覚えのある字のメモが貼られていた。）" },
          { speaker: "a", text: "{a}「なんだこれ。……『準備は、もう十分。あとは楽しむこと。』」" },
          { speaker: "b", text: "{b}「ふふ、ミナトさんっぽい字だね。短くて、迷いがない」" },
          { speaker: "a", text: "{a}「ああ。……あの人が、こういう時にこういうことを書くんだな」" },
          { speaker: "b", text: "{b}「意外？」" },
          { speaker: "a", text: "{a}「意外っていうか、嬉しいな。あの人は口数が少ないから、余計に届く」" },
          { speaker: "b", text: "{b}「決勝の朝に、こういうのが残ってるのっていいね。ちょっと泣きそう」" },
          { speaker: "a", text: "{a}「泣くなよ。……まだ試合もしてないぞ」" },
          { speaker: "b", text: "{b}「ふふ、分かってるって。……よし、行こうか」" },
          { speaker: "a", text: "{a}「おう。行ってくる。最高の一日にしよう」" },
          { speaker: "narrator", text: "（ハヤトはメモを写真に収めて、ホワイトボードをそっと叩いた。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「ねえ、この字、本当にミナトさんのだと思う？」" },
            { speaker: "a", text: "{a}「証明はできないけど、多分そうだ。あの人は、そういう人だ」" },
            { speaker: "b", text: "{b}「だよね。じゃあ、このメモ、持って行く？」" },
            { speaker: "a", text: "{a}「いや、ここに置いておこう。戻ってきた時に、また読みたい」" },
            { speaker: "b", text: "{b}「うん。いいと思う」" }
          ]
        ],
        effects: { primary: 3, secondary: 2 }
      },
      {
        id: "gx_arcade_prize",
        label: "クレーンの景品",
        min_primary: 10,
        max_primary: 65,
        places: ["ゲーセン"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（{place}の隅で、{b}がクレーンゲームの前に立ち尽くしていた。）" },
          { speaker: "a", text: "{a}「なんだ、狙ってるのか？ そのぬいぐるみ」" },
          { speaker: "b", text: "{b}「……別に。ちょっと見てただけ」" },
          { speaker: "a", text: "{a}「目が本気だぞ。ほら、俺が一回やるから、コツを見てろ」" },
          { speaker: "b", text: "{b}「コツ、あるの？」" },
          { speaker: "a", text: "{a}「まず、アームを景品の真上に合わせる。欲張らず、端っこを狙う」" },
          { speaker: "b", text: "{b}「へえ、詳しいんだ」" },
          { speaker: "a", text: "{a}「昔、取れなかった景品があってさ。それ以来、少しだけ」" },
          { speaker: "b", text: "{b}「ふうん。……で、今のは取れたの？」" },
          { speaker: "a", text: "{a}「……見ての通りだ」" },
          { speaker: "narrator", text: "（アームは景品の横で、むなしく空を掴んだ。）" },
          { speaker: "b", text: "{b}「ふふ。少しだけ、って言ったもんね」" },
          { speaker: "a", text: "{a}「うるさい。次は取る。絶対に」" },
          { speaker: "b", text: "{b}「じゃあ、次は{b_first}がやる。お手本、見せてあげる」" },
          { speaker: "a", text: "{a}「言ったな？」" },
          { speaker: "narrator", text: "（その晩、二人が景品を取るまでに、追加の硬貨がいくつ消えたかは誰も知らない。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「ねえ、その取れなかった景品って、どんなの？」" },
            { speaker: "a", text: "{a}「ロボットのぬいぐるみ。もう売ってないんだ」" },
            { speaker: "b", text: "{b}「……そっか。じゃあ、今日は別のを取ろう。思い出の分も」" },
            { speaker: "a", text: "{a}「お前、そういうことさらっと言うなよ。……やる気出るだろ」" },
            { speaker: "b", text: "{b}「ふふ、よかった」" }
          ],
          [
            { speaker: "a", text: "{a}「もう一回だけ、挑戦していい？」" },
            { speaker: "b", text: "{b}「どうぞ。財布は知らないけど」" }
          ]
        ],
        effects: { primary: 2, secondary: 2 }
      },
      {
        id: "gx_rooftop_lunch",
        label: "屋上の昼食",
        min_primary: 40,
        max_primary: 85,
        places: ["屋上"],
        time: ["午後"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（{place}に、{a}、{b}、{c}の三人が集まった。風は強すぎず、ちょうどいい。）" },
          { speaker: "a", text: "{a}「屋上で食べると、弁当が一段うまく感じるな」" },
          { speaker: "b", text: "{b}「それ、分かる。風のせいかな」" },
          { speaker: "a", text: "{a}「風と、景色と……あと、一緒に食べる人がいるからだろ」" },
          { speaker: "c", text: "{c}「確かに、いつもより美味い気がする」" },
          { speaker: "b", text: "{b}「でしょ？ 屋上、もっと使ってもいいのに」" },
          { speaker: "a", text: "{a}「だな。天気のいい日は、ここにしよう」" },
          { speaker: "c", text: "{c}「たまにはいいな、こういうのも」" },
          { speaker: "narrator", text: "（誰からともなく、弁当の惣菜が回り始めた。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「ねえ、これ誰が作ったの？」" },
            { speaker: "a", text: "{a}「俺。……嘘。コンビニだけど」" },
            { speaker: "b", text: "{b}「ふふ、正直でよろしい」" }
          ],
          [
            { speaker: "c", text: "{c}「この時間、嫌いじゃない」" },
            { speaker: "a", text: "{a}「だろ？ また来よう」" },
            { speaker: "b", text: "{b}「うん。次はお菓子持ってくるね」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_sunset_promise",
        label: "夕日の約束",
        min_primary: 45,
        max_primary: 90,
        places: ["屋上"],
        time: ["夕方"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（{place}のフェンスが、夕日に長い影を落としていた。）" },
          { speaker: "a", text: "{a}「なあ、大会が終わったら、何する？」" },
          { speaker: "b", text: "{b}「まず、寝る。それから、また練習する」" },
          { speaker: "a", text: "{a}「休めよ！」" },
          { speaker: "b", text: "{b}「休むと、置いていかれる気がして」" },
          { speaker: "a", text: "{a}「誰も置いていかない。みんな、ここにいるだろ」" },
          { speaker: "b", text: "{b}「……そうだね。ちょっと、意地になってたかも」" },
          { speaker: "a", text: "{a}「意地でもいい。でも、一人で抱えるな」" },
          { speaker: "b", text: "{b}「うん。……次に疲れたら、ちゃんと言う」" },
          { speaker: "a", text: "{a}「それでいい。……約束な」" },
          { speaker: "b", text: "{b}「約束。じゃあ、指切り」" },
          { speaker: "a", text: "{a}「子供かよ。……はい、指切り」" },
          { speaker: "narrator", text: "（夕日が、二人の小指を短く照らした。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「ねえ、大会が終わっても、ここに来る？」" },
            { speaker: "a", text: "{a}「来るよ。……むしろ、来ない理由がどこにある」" },
            { speaker: "b", text: "{b}「ふふ、じゃあ決まりだね」" }
          ]
        ],
        effects: { primary: 3, secondary: 2 },
        effects_by_axis: { romance: 1 }
      },
      {
        id: "gx_night_goodbye",
        label: "門の前で",
        min_primary: 20,
        max_primary: 70,
        places: ["商店街"],
        time: ["夜"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（{place}の灯りが、少しずつ消えていく時間だった。）" },
          { speaker: "a", text: "{a}「ここまででいい。送ってくれてありがとう」" },
          { speaker: "b", text: "{b}「近いんだから、気にしない」" },
          { speaker: "a", text: "{a}「でも、明日も早いだろ。無理はするな」" },
          { speaker: "b", text: "{b}「それはこっちの台詞。ちゃんと寝てよ」" },
          { speaker: "a", text: "{a}「分かってる。……じゃあ、また明日」" },
          { speaker: "b", text: "{b}「うん。また明日」" },
          { speaker: "narrator", text: "（背中を向けて数歩。振り返ると、まだ手を振っていた。）" }
        ],
        lines_variants: [
          [
            { speaker: "a", text: "{a}「なあ、一つだけ。今日はありがとな」" },
            { speaker: "b", text: "{b}「何度目だよ。……でも、何度言われても悪くない」" },
            { speaker: "narrator", text: "（夜風が、二人の声を少しだけ遠くへ運んだ。）" }
          ]
        ],
        effects: { primary: 2, secondary: 2 },
        effects_by_axis: { romance: 1 }
      },
      {
        id: "gx_bench_ice",
        label: "氷嚢の交換",
        min_primary: 15,
        max_primary: 70,
        places: ["アリーナ控室"],
        time: ["夕方"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（練習のあと、{b}がベンチで腕をさすっていた。）" },
          { speaker: "a", text: "{a}「冷やすか？ 氷、まだ残ってる」" },
          { speaker: "b", text: "{b}「いいの？ じゃあ、お願い」" },
          { speaker: "a", text: "{a}「動かすなよ。……俺も、昔ここを痛めてさ」" },
          { speaker: "b", text: "{b}「知ってる。その時、無理してたでしょ」" },
          { speaker: "a", text: "{a}「ばれてたか」" },
          { speaker: "b", text: "{b}「見てたからね。だから、今はちゃんと休む」" },
          { speaker: "a", text: "{a}「お、言うじゃないか」" },
          { speaker: "b", text: "{b}「ふふ。交換、終わったら呼んで」" },
          { speaker: "a", text: "{a}「任せろ。しばらく付き合うよ」" },
          { speaker: "narrator", text: "（冷たい氷の音が、静かな控室に響いた。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「ねえ、手、冷たくない？」" },
            { speaker: "a", text: "{a}「平気。……お前のほうが、もっと冷えてるだろ」" },
            { speaker: "b", text: "{b}「ふふ、じゃあ、交換こ。あったかい手、貸して」" }
          ]
        ],
        effects: { primary: 2, secondary: 3 }
      },
      {
        id: "gx_gear_shop",
        label: "整備屋の帰り",
        min_primary: 15,
        max_primary: 65,
        places: ["商店街"],
        time: ["午後"],
        needs_shared_event: false,
        lines: [
          { speaker: "narrator", text: "（{place}の裏通り。整備屋の袋を提げて、二人はゆっくり歩いていた。）" },
          { speaker: "a", text: "{a}「部品だけで、思ったより高かったな」" },
          { speaker: "b", text: "{b}「でも、必要だったでしょ」" },
          { speaker: "a", text: "{a}「それはそう。……来月のバイト、増やすか」" },
          { speaker: "b", text: "{b}「無理しすぎないでよ。体を壊したら、元も子もない」" },
          { speaker: "a", text: "{a}「分かってる。でも、少しだけ頑張りたいんだ」" },
          { speaker: "b", text: "{b}「なら、{b_first}も手伝う」" },
          { speaker: "a", text: "{a}「ありがとう。助かる」" },
          { speaker: "narrator", text: "（袋の中の部品が、軽く音を立てた。）" }
        ],
        lines_variants: [
          [
            { speaker: "b", text: "{b}「ねえ、寄り道していい？」" },
            { speaker: "a", text: "{a}「いいよ。今日は時間がある」" },
            { speaker: "b", text: "{b}「じゃあ、あの店。前から気になってたの」" }
          ]
        ],
        effects: { primary: 2, secondary: 2 }
      }
    ],
    endingParts: {
      outcome: {
        champion: [
          "日本一の賞状が、まだ壁に馴染んでいない。それでも、ここに立ったことは確かだ。",
          "最後の一撃が決まった瞬間の歓声は、しばらく耳から離れなかった。",
          "勝った、と何度も口に出してみる。そのたびに、少しだけ実感が近づいてくる。"
        ],
        finalist: [
          "あと一歩、という言葉が、こんなに重いとは思わなかった。",
          "準優勝の盾は、悔しさと同じくらい確かなものだった。",
          "決勝の舞台で出し切った。その事実だけは、負けても消えない。"
        ],
        bad_burnout: [
          "気づけば、体は限界を超えていた。それでも、誰も止めなかった。",
          "燃え尽きた、というより、燃やし続けた結果だ。静かな部室に、時計の音だけが残る。",
          "うまく言葉にできない疲れだけが、確かに残っている。"
        ],
        bad_broken: [
          "壊れたのは機体だけではない。それは、誰も口に出さなかった。",
          "崩れる音は、思ったより静かだった。",
          "修復には時間がかかる。その時間も、きっと練習になる。"
        ],
        hidden: [
          "誰も知らない扉が、まだ開いていた。",
          "表の記録には残らない何かが、確かにここにあった。",
          "もう一つの結末を、あなたは知ってしまった。"
        ],
        true: [
          "すべての伏線が、静かに手を繋いだ。",
          "ここが始まりだったのだと、今なら分かる。",
          "何度目かの周回で、ようやく本当の顔を見た気がした。"
        ]
      },
      relationship: {
        epi_minato: [
          "ミナトのノートには、最後のページにだけ、選手の名前が並んでいた。",
          "短い言葉の奥に、いつも長い想いがあった。今なら、それが分かる。",
          "「期待している」の一言を、これから何度も思い出すのだろう。"
        ],
        epi_sena: [
          "ユキが置いていったタオルは、まだ部室の棚にある。",
          "「大丈夫、任せて」と言い続けた彼女の背中に、どれだけ支えられたか。",
          "隣にいるのが当たり前になって、感謝を言うのを忘れていた。"
        ],
        epi_sena_romance: [
          "帰り道の歩幅が、いつの間にか揃っていた。",
          "手を繋ぐ理由を探すより、繋いでしまえばいい。ユキは笑って、そう言った。",
          "次の試合のない日に、何を話そうか。それだけで、明日が楽しみだ。"
        ],
        epi_akagi: [
          "赤城からのメッセージは、相変わらず短くて喧嘩腰だ。",
          "「次は負けねえ」の一言に、どれだけ救われたか。",
          "悔しさを分かち合える相手がいるのは、贅沢なことだと思う。"
        ],
        epi_kurogane: [
          "レンは決勝のあと、静かにヘッドホンを外した。それだけで、多くを語った。",
          "言葉の少ない相手の「悪くなかった」は、一等賞より重い。",
          "次に会ったら、今度はこちらから話しかけよう。そう思えるようになった。"
        ],
        epi_none: [
          "特別に近づいた人も、傷つけた人もいない。それだけの五日間だった。",
          "名前のない関係のまま、季節だけが進んでいく。",
          "次は自分から動こう。予選の用紙を見ながら、そう決めた。"
        ]
      },
      romance: [
        "誰かと手が触れて、それだけで一日が変わった気がした。",
        "好き、という言葉の手前で、何度も立ち止まった。",
        "心臓の音を、相手に聞かれたらどうしよう。そう思うくらいには、近かった。"
      ],
      decision: {
        final: {
          minato: [
            "ミナトは「行きなさい」とだけ言って、背中を向けた。それで十分だった。",
            "試合のあと、ミナトは「よくやった」と短く言った。それ以上は、いらなかった。"
          ],
          yuki: [
            "ユキはタオルを握ったまま、「おかえりなさい」と笑った。",
            "「大丈夫、任せて」の言葉が、最後まで隣にあった。"
          ],
          akagi: [
            "赤城は肩を叩いて、「次は負けねえ」と笑った。",
            "「俺の分も」と言ったのは赤城だ。その言葉は、試合のあとも残った。"
          ],
          kurogane: [
            "レンは「……悪くなかった」と、それだけ言った。",
            "「待ってる」と言ったレンが、最後に小さく手を振った。"
          ]
        },
        yuki: {
          honest: [
            "ユキは「話してくれて、ありがとう」と、少し泣きそうな顔で笑った。",
            "本音を聞いたユキは、何も大袈裟に言わず、ただ隣にいてくれた。"
          ],
          dodge: [
            "ユキは何も聞かなかった。その優しさが、少しだけ痛かった。",
            "ごまかした夜、屋上の風だけが正直だった。"
          ]
        },
        semi: {
          cheer: [
            "赤城は「おう！」と大きな声で返して、機体へ向かった。",
            "激励に、赤城は拳を上げた。それだけで、戦う理由が増えた。"
          ],
          provoke: [
            "赤城は「言ったな？」と笑った。本気の顔だった。",
            "挑発に乗ったのは、赤城らしかった。おかげで、こちらも本気になれた。"
          ],
          silent: [
            "赤城は何も言わず、静かにハッチを閉めた。その背中が、答えだった。",
            "黙って構えたら、赤城は「いい目だ」とだけ言った。"
          ]
        }
      },
      arc: {
        minato: [
          "ミナトのノートの赤線が、昨日より一行増えていた。あの人は、ずっとそうやって全員を見ている。",
          "厳しい人ほど、自分のことには不器用だ。そう気づけたのは、最後の最後だった。"
        ],
        sena: [
          "ユキはもう「平気」とだけは言わない。それが、少し嬉しい。",
          "誰かを支える人の支え方を、ようやく少し分かった気がする。"
        ],
        akagi: [
          "赤城は負けを認めるたびに、強くなっている。悔しさを隠さないからだろう。",
          "ライバルという言葉が、前より優しく聞こえる。次に会うのが、少し楽しみだ。"
        ],
        kurogane_jr: [
          "レンが、自分の言葉で話すようになった。それは、小さくない変化だ。",
          "無口な相手が一度だけ言った「ありがとう」を、俺は忘れない。"
        ]
      },
      witness: [
        "自分がいない場所でも、みんなは生きていた。それが少し寂しくて、少し嬉しい。",
        "世界は俺のためには止まらない。でも、誰かが俺の分まで走ってくれていた。",
        "見ていた出来事は、どれも小さなものだった。小さなものが、チームを作る。"
      ],
      hidden: [
        "これは二度目の物語だ。一度目に見えなかったものが、今は見える。",
        "周回するたびに、誰かの顔が少し違って見える。",
        "もう知っている。それでも、また同じ選択をしたくなる。"
      ]
    },
    ui: {
      stats: {
        skill: "技術",
        stamina: "体力",
        funds: "資金",
        gearLv: "整備Lv"
      },
      axes: {
        affinity: "好感度",
        trust: "信頼",
        romance: "恋愛好感"
      },
      logTypes: {
        story: "物語",
        fieldTalk: "交流",
        action: "行動",
        match: "試合",
        chapter: "章",
        decision: "決断",
        ending: "終幕"
      },
      endingOutcome: {
        champion: "日本一",
        finalist: "準優勝",
        bad_burnout: "燃え尽き",
        bad_broken: "崩壊",
        hidden: "隠しエンディング",
        true: "真エンディング"
      }
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = root.PART1_GAME_CONTENT;
})(typeof globalThis !== "undefined" ? globalThis : this);





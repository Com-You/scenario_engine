// 自動生成: scenario_engine.game_export.to_ts_module
// 手で編集しない（生成元のデータと Python 側テストが正本）。
export const FIELD_TALK_DATA = {
  "schemaVersion": 1,
  "axes": [
    {
      "key": "affinity",
      "label": "好感度"
    },
    {
      "key": "trust",
      "label": "信頼"
    },
    {
      "key": "romance",
      "label": "恋愛好感"
    }
  ],
  "characters": {
    "player": {
      "name": "蒼井ハヤト",
      "portraitId": "esports_hayato",
      "firstPerson": "俺",
      "honorific": "さん",
      "catchphrase": "よし、やるぞ",
      "speech": "まっすぐで熱い。感情が言葉に乗りやすい。",
      "forbidden": "相手を見下す発言はしない"
    },
    "minato": {
      "name": "橘ミナト",
      "portraitId": "esports_minato",
      "firstPerson": "私",
      "honorific": "君",
      "catchphrase": "短く言うわね",
      "speech": "丁寧だが歯切れが良い。褒め言葉は少ない代わりに重い。",
      "forbidden": "選手同士を露骨に比較しない"
    },
    "akagi": {
      "name": "赤城リョウタ",
      "portraitId": "esports_akagi",
      "firstPerson": "俺",
      "honorific": "お前",
      "catchphrase": "負けねえからな",
      "speech": "大きく啖呵を切るが、負けると素直に認める。",
      "forbidden": "言い訳をしない"
    }
  },
  "fieldTalk": {
    "pairs": [
      [
        "akagi",
        "minato"
      ],
      [
        "akagi",
        "player"
      ],
      [
        "minato",
        "player"
      ]
    ],
    "bands": [
      {
        "name": "疎遠",
        "min": 0,
        "max": 19
      },
      {
        "name": "顔見知り",
        "min": 20,
        "max": 39
      },
      {
        "name": "仲間",
        "min": 40,
        "max": 59
      },
      {
        "name": "信頼",
        "min": 60,
        "max": 79
      },
      {
        "name": "絆",
        "min": 80,
        "max": 100
      }
    ],
    "places": [
      "部室",
      "アリーナ控室",
      "ゲーセン",
      "屋上",
      "商店街"
    ],
    "slots": [
      "午前",
      "午後",
      "夕方",
      "夜"
    ],
    "scenes": [
      {
        "id": "greeting_first",
        "label": "初対面の挨拶",
        "minPrimary": 20,
        "maxPrimary": 34,
        "places": [],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「……{b}、だよな。今日から同じチームだ。よろしく頼む」"
          },
          {
            "speaker": "b",
            "text": "{b}「こちらこそ。……緊張してる顔だな。肩の力、抜けよ」"
          },
          {
            "speaker": "a",
            "text": "{a}「あ、ありがとう。{place}に来るの、初めてでさ」"
          },
          {
            "speaker": "b",
            "text": "{b}「{b_first}も最初は同じだったよ。まあ、よろしくな」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「はじめまして、{b}。今日から同じ場所で練習するんだな」"
            },
            {
              "speaker": "b",
              "text": "{b}「こちらこそよろしく。{place}に来たばかりで、まだ落ち着かないけど」"
            },
            {
              "speaker": "a",
              "text": "{a}「{a_first}も最初はそうだった。一緒に頑張ろう」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、だよな？ 自己紹介、遅くなってごめん」"
            },
            {
              "speaker": "b",
              "text": "{b}「いいよいいよ。こちらこそ、よろしく頼むね」"
            }
          ]
        ],
        "effects": {
          "primary": 4,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "greeting_mid",
        "label": "顔なじみの挨拶",
        "minPrimary": 35,
        "maxPrimary": 49,
        "places": [],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、ちょうどよかった。少し話せるか」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ、{place}で会うのは久しぶりだな。どうした？」"
          },
          {
            "speaker": "a",
            "text": "{a}「この前の練習、{a_first}なりに振り返ってみたんだ」"
          },
          {
            "speaker": "b",
            "text": "{b}「なら、一緒に詰めよう。遠慮はなしでいい」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、今ちょっといいか。相談したいことがあって」"
            },
            {
              "speaker": "b",
              "text": "{b}「いいよ。{place}にいると話しやすいしな」"
            },
            {
              "speaker": "a",
              "text": "{a}「助かる。……少しだけ、付き合ってくれ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「お、{b}。今日は顔を合わせるの二度目だな」"
            },
            {
              "speaker": "b",
              "text": "{b}「そうだな。せっかくだし、少し立ち話でも」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "greeting_warm",
        "label": "親密な挨拶",
        "minPrimary": 50,
        "maxPrimary": 88,
        "places": [],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、来たんだな。今日も{place}で待ってたよ」"
          },
          {
            "speaker": "b",
            "text": "{b}「待たせてごめん。……{a}、また先に練習してたでしょ」"
          },
          {
            "speaker": "a",
            "text": "{a}「少しだけ。{b}のいない{place}、静かすぎるんだよ」"
          },
          {
            "speaker": "b",
            "text": "{b}「ふふ、じゃあ今日も一緒にやろう」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、今日もここで顔を合わせたな」"
            },
            {
              "speaker": "b",
              "text": "{b}「うん。いつもの場所だと、なんだか落ち着くよ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「あ、{b}。今日は少し早いじゃないか」"
            },
            {
              "speaker": "b",
              "text": "{b}「{a}と話すと一日が始めやすいんだよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「じゃあ今日もよろしくな、{b}」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 3
        },
        "effectsByAxis": {
          "romance": 1
        }
      },
      {
        "id": "practice_together",
        "label": "一緒に練習",
        "minPrimary": 10,
        "maxPrimary": 80,
        "places": [
          "部室",
          "アリーナ控室"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{place}空いたぞ。20分だけコンビ練習付き合えよ」"
          },
          {
            "speaker": "b",
            "text": "{b}「いいぞ。今日はどこから行く？ 連携のズレ、直したいところあるんだ」"
          },
          {
            "speaker": "a",
            "text": "{a}「じゃあ初動からもう一回。{a_first}が合図するから合わせろ」"
          },
          {
            "speaker": "b",
            "text": "{b}「了解。……今の、だいぶ揃ってきたな」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{place}で20分だけやらないか。昨日のズレを直したい」"
            },
            {
              "speaker": "b",
              "text": "{b}「いいぞ。どこから合わせる？」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「今日は最初から通しでやってみよう」"
            },
            {
              "speaker": "b",
              "text": "{b}「了解。{a}の合図に合わせて入るよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「……今のはだいぶ揃ったな」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 3
        },
        "effectsByAxis": {
          "romance": 1
        }
      },
      {
        "id": "compliment",
        "label": "称賛",
        "minPrimary": 25,
        "maxPrimary": 75,
        "places": [
          "部室",
          "アリーナ控室"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「さっきのラスト、{b}の判断には助けられたよ」"
          },
          {
            "speaker": "b",
            "text": "{b}「え？ あれ、そんな大したことじゃ……」"
          },
          {
            "speaker": "a",
            "text": "{a}「いや、冷静すぎだろ。あの場面、みんな焦ってたのに」"
          },
          {
            "speaker": "b",
            "text": "{b}「……ありがとう。そう言ってもらえると嬉しいよ」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「さっきの{b}の動き、抜けてたな。すごかったよ」"
            },
            {
              "speaker": "b",
              "text": "{b}「え、そう？ ありがとう」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「あの判断、{a_first}にはできなかったと思う」"
            },
            {
              "speaker": "b",
              "text": "{b}「……そう言ってもらえると、素直に嬉しいよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「また見せてくれよ。頼りにしてる」"
            }
          ]
        ],
        "effects": {
          "primary": 4,
          "secondary": 1
        },
        "effectsByAxis": {},
        "aRole": "監督"
      },
      {
        "id": "encouragement",
        "label": "励まし",
        "minPrimary": 5,
        "maxPrimary": 65,
        "places": [
          "部室",
          "アリーナ控室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「顔が強ばってるぞ、{b}。大丈夫か」"
          },
          {
            "speaker": "b",
            "text": "{b}「……ちょっと失敗が頭から離れなくて」"
          },
          {
            "speaker": "a",
            "text": "{a}「誰でもあるって。次の試合で返せばいいだけだ」"
          },
          {
            "speaker": "b",
            "text": "{b}「そっか。……ありがとう、少し落ち着いた」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、ちょっと疲れてないか？ 無理するなよ」"
            },
            {
              "speaker": "b",
              "text": "{b}「少しだけ。……でも、もう大丈夫」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「失敗しても終わりじゃない。{place}で一緒に立て直そう」"
            },
            {
              "speaker": "b",
              "text": "{b}「ありがとう。……少し気持ちが楽になった」"
            },
            {
              "speaker": "a",
              "text": "{a}「一人で抱え込むなよ」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "conflict_disagree",
        "label": "意見の食い違い",
        "minPrimary": 0,
        "maxPrimary": 35,
        "places": [
          "部室",
          "アリーナ控室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「その戦術……{a_first}はアリーナではリスク高すぎると思う」"
          },
          {
            "speaker": "b",
            "text": "{b}「でも攻めないと、このまま押し切られるぞ」"
          },
          {
            "speaker": "a",
            "text": "{a}「それでも、準備なしで突っ込むのは違うだろ」"
          },
          {
            "speaker": "b",
            "text": "{b}「……分かった、一旦落ち着いて考え直そう」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「そのやり方、{a_first}はまだ納得できてない」"
            },
            {
              "speaker": "b",
              "text": "{b}「理由は分かるけど、このまま待っても先に進まないぞ」"
            },
            {
              "speaker": "a",
              "text": "{a}「なら、リスクを減らす案をもう一つ出そう」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、ちょっと考え方が違うみたいだな」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ。でも、話し合うのは嫌いじゃない」"
            },
            {
              "speaker": "a",
              "text": "{a}「じゃあ一旦止めて、整理しよう」"
            }
          ]
        ],
        "effects": {
          "primary": -3,
          "secondary": 1
        },
        "effectsByAxis": {}
      },
      {
        "id": "conflict_escalation",
        "label": "口論のエスカレート",
        "minPrimary": 0,
        "maxPrimary": 25,
        "places": [
          "部室",
          "アリーナ控室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「……今の言い方、聞き流せないな。{a_first}は本気で言ってる」"
          },
          {
            "speaker": "b",
            "text": "{b}「なら言い直す。悪いけど、{b_first}も引くつもりはない」"
          },
          {
            "speaker": "a",
            "text": "{a}「分かった。これ以上話しても噛み合わない。{place}で続ける意味もないだろ」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ、そうだな。……勝手にしろ」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「さっきから何だよ。{b}、{a_first}の話、ちゃんと聞いてるか？」"
            },
            {
              "speaker": "b",
              "text": "{b}「聞いてる。でも、納得はできない」"
            },
            {
              "speaker": "a",
              "text": "{a}「納得できないなら、なんでその場で言わなかったんだよ」"
            },
            {
              "speaker": "b",
              "text": "{b}「……言えば角が立つと思ったからだ。けど、もう遅いか」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「いい加減にしろよ。同じことを何度も言わせるな」"
            },
            {
              "speaker": "b",
              "text": "{b}「何度も言ってるのはこっちだ。聞く気がないのはどっちだよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「……もういい。今日は顔も合わせたくない」"
            }
          ]
        ],
        "effects": {
          "primary": -4,
          "secondary": -2
        },
        "effectsByAxis": {}
      },
      {
        "id": "conflict_apology",
        "label": "謝罪と和解",
        "minPrimary": 15,
        "maxPrimary": 44,
        "places": [
          "部室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「さっきは言いすぎた。ごめん、{b}」"
          },
          {
            "speaker": "b",
            "text": "{b}「……{b_first}もカッとなってた。謝るのはこっちも同じだよ」"
          },
          {
            "speaker": "a",
            "text": "{a}「チームなのに、足引っ張り合うのは終わりにしよう」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ。次はちゃんと話して決めよう」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「さっきの言い方、悪かった。ごめん」"
            },
            {
              "speaker": "b",
              "text": "{b}「……{b_first}も意地を張ってた。謝るよ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「{place}で喧嘩するのも、もう終わりにしよう」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ。次は言い方を気をつけるよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「ありがとう。{b}も無理しないでくれ」"
            }
          ]
        ],
        "effects": {
          "primary": 5,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "apology_refused",
        "label": "謝罪を断られる",
        "minPrimary": 0,
        "maxPrimary": 30,
        "places": [
          "部室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「……さっきは悪かった。{a_first}が言い過ぎた。謝る」"
          },
          {
            "speaker": "b",
            "text": "{b}「今さら？ 口だけの謝罪なら要らない」"
          },
          {
            "speaker": "a",
            "text": "{a}「口だけじゃない。だから、{b}に直接言いに来たんだ」"
          },
          {
            "speaker": "b",
            "text": "{b}「……悪いけど、今は飲み込めない。時間をくれ」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「ごめん。{b}の気持ち、考えずに言ってた」"
            },
            {
              "speaker": "b",
              "text": "{b}「分かってくれたなら、それでいいってわけじゃないんだよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「……そうだよな。無理に許してくれとは言わない」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「謝る。{a_first}が間違ってた」"
            },
            {
              "speaker": "b",
              "text": "{b}「謝れば済むと思ってるなら、{b_first}はまだ怒ってる。今はそっとしておいてくれ」"
            }
          ]
        ],
        "effects": {
          "primary": -3,
          "secondary": -1
        },
        "effectsByAxis": {}
      },
      {
        "id": "awkward_after_fight",
        "label": "喧嘩の後の気まずさ",
        "minPrimary": 20,
        "maxPrimary": 45,
        "places": [
          "部室",
          "屋上",
          "商店街"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "narrator",
            "text": "（{place}。{a}と{b}の間に、言い出せない沈黙が落ちる。）"
          },
          {
            "speaker": "a",
            "text": "{a}「……あのさ。昨日のこと、{a_first}なりに考えたんだけど」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ、うん。……{b_first}も、少し考えてた」"
          },
          {
            "speaker": "a",
            "text": "{a}「……まあ、今はこれで。また、話せたら」"
          },
          {
            "speaker": "b",
            "text": "{b}「……うん。また」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「……{b}、その……今日は、一緒に練習しにくいな」"
            },
            {
              "speaker": "b",
              "text": "{b}「……うん。なんか、ごめん」"
            },
            {
              "speaker": "a",
              "text": "{a}「いや、謝るのはこっちで……。とにかく、また今度」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「{place}で会うの、あれ以来だな。……元気だったか」"
            },
            {
              "speaker": "b",
              "text": "{b}「……まあ、それなりに。{b_honorific}こそ」"
            },
            {
              "speaker": "a",
              "text": "{a}「{a_first}は普通にやってる。……多分」"
            }
          ]
        ],
        "effects": {
          "primary": -2,
          "secondary": 0
        },
        "effectsByAxis": {}
      },
      {
        "id": "share_secret_witnessed",
        "label": "目撃した出来事を話す",
        "minPrimary": 35,
        "maxPrimary": 85,
        "places": [
          "部室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、あのこと……{past_event}、見てたんだよな」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ、あの時のことか。……正直、驚いたよ」"
          },
          {
            "speaker": "a",
            "text": "{a}「誰にも言ってない。本当は、どうしていいか分からなくて」"
          },
          {
            "speaker": "b",
            "text": "{b}「話してくれてありがとう。ここだけの話にしておくよ」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、{past_event}のことを覚えてるか」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ、あの時見たやつだな」"
            },
            {
              "speaker": "a",
              "text": "{a}「あのことは、ここだけの話にしてくれ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「誰にも言えなくて……{past_event}、見てたのは{b}だけなんだ」"
            },
            {
              "speaker": "b",
              "text": "{b}「分かった。{b_first}の口からは出さないよ」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 5
        },
        "effectsByAxis": {
          "romance": 1
        }
      },
      {
        "id": "tease",
        "label": "軽いからかい",
        "minPrimary": 15,
        "maxPrimary": 60,
        "places": [
          "ゲーセン",
          "部室"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、ゲーセンで負けてから悔しそうだな」"
          },
          {
            "speaker": "b",
            "text": "{b}「うるせぇ、あれは偶然だ。次は勝つからな」"
          },
          {
            "speaker": "a",
            "text": "{a}「はいはい。じゃあ次、奢りで勝負な」"
          },
          {
            "speaker": "b",
            "text": "{b}「望むところだ。負けたらドリンク奢れよ」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、今日も負け惜しみ言う気か？」"
            },
            {
              "speaker": "b",
              "text": "{b}「うるさいな、次は本気で勝つからな」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「その顔、また悔しそうだな」"
            },
            {
              "speaker": "b",
              "text": "{b}「悔しくないわけないだろ。次こそ見てろよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「楽しみにしてるよ」"
            }
          ]
        ],
        "effects": {
          "primary": 1,
          "secondary": 3
        },
        "effectsByAxis": {}
      },
      {
        "id": "serious_talk",
        "label": "本音の相談",
        "minPrimary": 40,
        "maxPrimary": 88,
        "places": [
          "部室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、ちょっと本音の相談……いいか」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ。練習の話じゃないなら、ちゃんと聞くよ」"
          },
          {
            "speaker": "a",
            "text": "{a}「日本一なんて言ってるけど、最近ほんとに自信なくてさ」"
          },
          {
            "speaker": "b",
            "text": "{b}「……一人で抱えてたのか。{b_first}も同じだよ。だから一緒に強くなろう」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、正直に言っていいか。最近、自信が揺らいでて」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ、聞くよ。ここだけの話だ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「強くなりたいけど、何が足りないのか分からなくて」"
            },
            {
              "speaker": "b",
              "text": "{b}「一人で抱えるな。{place}で一緒に考えよう」"
            },
            {
              "speaker": "a",
              "text": "{a}「ありがとう、{b}。少し楽になったよ」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 4
        },
        "effectsByAxis": {
          "romance": 2
        }
      },
      {
        "id": "celebrate_win",
        "label": "勝利の喜び",
        "minPrimary": 55,
        "maxPrimary": 95,
        "places": [
          "部室",
          "アリーナ控室"
        ],
        "time": [],
        "requiresAll": [
          "互いを認めた"
        ],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「やった！ {b}、今の連携マジで決まったな！」"
          },
          {
            "speaker": "b",
            "text": "{b}「アリーナで勝ったぞ……！ 練習の成果だな」"
          },
          {
            "speaker": "a",
            "text": "{a}「この調子なら、次もいける。今日は祝うぞ」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ！ まずは部室でみんなで騒ごう」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「勝った！ {b}、最後の連携すごかったな！」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ！ 練習しててよかった」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「やったな、{b}！ 今日は素直に喜ぼうぜ」"
            },
            {
              "speaker": "b",
              "text": "{b}「このまま次も勢いに乗っていこう」"
            },
            {
              "speaker": "a",
              "text": "{a}「ああ、今日は祝うぞ」"
            }
          ]
        ],
        "effects": {
          "primary": 4,
          "secondary": 3
        },
        "effectsByAxis": {
          "romance": 1
        }
      },
      {
        "id": "after_loss",
        "label": "敗北後の会話",
        "minPrimary": 20,
        "maxPrimary": 70,
        "places": [
          "部室",
          "アリーナ控室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「……負けたな。{b}、悔しいよな」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ。最後の場面、俺の判断が悪かった」"
          },
          {
            "speaker": "a",
            "text": "{a}「一人で背負うなって。チームで負けたんだ、一緒に考えよう」"
          },
          {
            "speaker": "b",
            "text": "{b}「……ありがとう。次に活かすために、リプレイ見直そう」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「負けたのは悔しいけど、{b}のせいじゃないよ」"
            },
            {
              "speaker": "b",
              "text": "{b}「……ありがとう。次はもっとできるはずだ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「落ち込んでも仕方ない。{place}で切り替えよう」"
            },
            {
              "speaker": "b",
              "text": "{b}「そうだな。リプレイを見て、次に活かそう」"
            },
            {
              "speaker": "a",
              "text": "{a}「一緒に見直そう。{b}も無理するなよ」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "shopping_together",
        "label": "買い物・移動中の雑談",
        "minPrimary": 10,
        "maxPrimary": 55,
        "places": [
          "商店街",
          "ゲーセン"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「ついでに買い物していかないか、{place}の帰りに」"
          },
          {
            "speaker": "b",
            "text": "{b}「いいよ。何か買う予定あるの？」"
          },
          {
            "speaker": "a",
            "text": "{a}「補充くらい。歩きながら話すのも悪くないだろ」"
          },
          {
            "speaker": "b",
            "text": "{b}「そうだな。じゃあ一緒に寄ろう」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「移動ついでに店寄っていいか？ 少し見たいものがあって」"
            },
            {
              "speaker": "b",
              "text": "{b}「いいよ、一緒に見よう。何買う予定？」"
            },
            {
              "speaker": "a",
              "text": "{a}「まだ決めてない。眺めてるだけでも楽しいだろ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「{place}の近くのお店、気になってたんだ」"
            },
            {
              "speaker": "b",
              "text": "{b}「行こう行こう。ついでに何か買って帰ろう」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 2
        },
        "effectsByAxis": {
          "romance": 1
        }
      },
      {
        "id": "study_help",
        "label": "勉強・課題の手伝い",
        "minPrimary": 0,
        "maxPrimary": 45,
        "places": [
          "部室"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、課題で分からないところあるんだけど、少し見てくれないか」"
          },
          {
            "speaker": "b",
            "text": "{b}「いいよ。どこで止まってる？」"
          },
          {
            "speaker": "a",
            "text": "{a}「ここ。考え方は合ってる気がするのに答えが合わなくて」"
          },
          {
            "speaker": "b",
            "text": "{b}「なるほど、ここは順番を変えると見えやすいよ」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「勉強付き合ってくれないか、{place}でやろう」"
            },
            {
              "speaker": "b",
              "text": "{b}「いいよ。今日はどこからやる？」"
            },
            {
              "speaker": "a",
              "text": "{a}「苦手なところから。{b}、教えるの上手いだろ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「この問題、{b}なら解けそうに見えて」"
            },
            {
              "speaker": "b",
              "text": "{b}「見せて。……ああ、ここコツがあるんだよ」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "respect_rival",
        "label": "ライバルへの敬意",
        "minPrimary": 30,
        "maxPrimary": 80,
        "places": [
          "アリーナ控室",
          "ゲーセン"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「今日の{b}、正直すごかった。認めるよ」"
          },
          {
            "speaker": "b",
            "text": "{b}「……ありがとう。お前も負けてなかったよ」"
          },
          {
            "speaker": "a",
            "text": "{a}「ライバルだけど、見習いたいところは見習うよ」"
          },
          {
            "speaker": "b",
            "text": "{b}「俺もだ。次はもっと強くなって返してやる」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}には負けたけど、いい勝負だったな」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ。次こそ勝つから、覚悟しとけよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「その言葉、待ってたよ」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「あの場面、{b}の判断は見事だった」"
            },
            {
              "speaker": "b",
              "text": "{b}「{b_honorific}がいたから、{b_first}も本気出せたよ」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "keep_secret",
        "label": "秘密を守る約束",
        "minPrimary": 45,
        "maxPrimary": 90,
        "places": [
          "部室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [
          "本音を共有"
        ],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、この話は二人だけだ。誰にも言わないでくれ」"
          },
          {
            "speaker": "b",
            "text": "{b}「分かった。約束するよ」"
          },
          {
            "speaker": "a",
            "text": "{a}「ありがとう。話す相手が{b}でよかった」"
          },
          {
            "speaker": "b",
            "text": "{b}「任せて。ここだけの話にしておくよ」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、一つだけ秘密を聞いてくれないか」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ、約束する。誰にも言わないよ」"
            },
            {
              "speaker": "a",
              "text": "{a}「ありがとう。……少し安心した」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「誰にも言えなかったことがあってさ」"
            },
            {
              "speaker": "b",
              "text": "{b}「ここでは大丈夫だよ。聞かせて」"
            },
            {
              "speaker": "a",
              "text": "{a}「……ありがとう、{b}」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 4
        },
        "effectsByAxis": {
          "romance": 1
        }
      },
      {
        "id": "distant_smalltalk",
        "label": "よそよそしいすれ違い",
        "minPrimary": 0,
        "maxPrimary": 19,
        "places": [],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "narrator",
            "text": "（{place}。{a}と{b}は会釈だけ交わして、すぐに別々の方向へ歩き出した。）"
          },
          {
            "speaker": "a",
            "text": "{a}「お疲れさま。……じゃあ」"
          },
          {
            "speaker": "b",
            "text": "{b}「うん、また」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、疲れてるだろ。無理するなよ」"
            },
            {
              "speaker": "b",
              "text": "{b}「{b_catch}」"
            },
            {
              "speaker": "narrator",
              "text": "（{a}の言葉に、{b}は短くうなずいて、そのまま立ち去った。）"
            }
          ]
        ],
        "effects": {
          "primary": -1,
          "secondary": 0
        },
        "effectsByAxis": {}
      },
      {
        "id": "director_advice",
        "label": "監督の助言",
        "minPrimary": 0,
        "maxPrimary": 50,
        "places": [
          "部室",
          "アリーナ控室"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "narrator",
            "text": "（{place}で、{a}は{b}の前に立ち、まっすぐ声をかけた。）"
          },
          {
            "speaker": "a",
            "text": "{a}「{b}、焦らなくていい。調子は悪くない。だが、基礎をおろそかにはしないでください」"
          },
          {
            "speaker": "b",
            "text": "{b}「……はい。肝に銘じます」"
          },
          {
            "speaker": "a",
            "text": "{a}「よし。今日の練習で見せてください。期待しています」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、少し話しましょう。近頃の調子は悪くないですよ」"
            },
            {
              "speaker": "b",
              "text": "{b}「ありがとうございます。まだ課題も多いので、見てもらえますか」"
            },
            {
              "speaker": "a",
              "text": "{a}「課題は伸びしろです。この気持ちを忘れないでください」"
            }
          ],
          [
            {
              "speaker": "narrator",
              "text": "（{a}は{b}の話を最後まで聞き、短くうなずいた。）"
            },
            {
              "speaker": "a",
              "text": "{a}「伸び悩む時期もある。続けることが一番の近道だ」"
            },
            {
              "speaker": "b",
              "text": "{b}「はい、ありがとうございます。この助言を胸に練習します」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 3
        },
        "effectsByAxis": {},
        "aRole": "監督"
      },
      {
        "id": "manager_care",
        "label": "マネージャーの世話",
        "minPrimary": 0,
        "maxPrimary": 55,
        "places": [
          "部室",
          "アリーナ控室"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "narrator",
            "text": "（{place}。{a}は{b}の様子を見て、水分とタオルを差し出した。）"
          },
          {
            "speaker": "a",
            "text": "{a}「{b}、無理してないか？ 水分をこまめに取るんだよ」"
          },
          {
            "speaker": "b",
            "text": "{b}「ありがとう、{a}。少し休めば大丈夫だよ」"
          },
          {
            "speaker": "a",
            "text": "{a}「準備のことは任せて。{b}は体調を整えることに集中してね」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{b}、顔色が悪いぞ。今日は無理しないで休め」"
            },
            {
              "speaker": "b",
              "text": "{b}「うん、ありがとう。『{b_catch}』、今日は少し控えめにするよ」"
            }
          ],
          [
            {
              "speaker": "narrator",
              "text": "（{a}は持ち物を確認し、{b}に声をかけた。）"
            },
            {
              "speaker": "a",
              "text": "{a}「持ち物は揃っているか？ {place}に行く前に確認しよう」"
            },
            {
              "speaker": "b",
              "text": "{b}「うん、ありがとう。とても助かっているよ」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 2
        },
        "effectsByAxis": {},
        "aRole": "マネージャー"
      },
      {
        "id": "pre_match_vow",
        "label": "試合前の誓い",
        "minPrimary": 50,
        "maxPrimary": 92,
        "places": [
          "アリーナ控室"
        ],
        "time": [],
        "requiresAll": [
          "助言済み"
        ],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "narrator",
            "text": "（試合直前、{place}は静かな緊張に包まれていた。）"
          },
          {
            "speaker": "a",
            "text": "{a}「{b}、今日こそ結果を出そう。言われた基礎を、最後まで大事にする」"
          },
          {
            "speaker": "b",
            "text": "{b}「{b_catch}」"
          },
          {
            "speaker": "a",
            "text": "{a}「一人じゃない。チームで勝ちに行こう。二人で誓うぞ、最後まで諦めない」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「試合前だ。緊張はしても、手を止めるなよ」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ、誓うよ。最後まで諦めない」"
            }
          ],
          [
            {
              "speaker": "narrator",
              "text": "（{a}は深く息を吸い、{b}に向き直った。）"
            },
            {
              "speaker": "a",
              "text": "{a}「{b}、今日は絶対に勝とう。{a_first}たちならできる」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ、任せてくれ。見ていてくれよ」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "post_match_promise",
        "label": "試合後の約束",
        "minPrimary": 60,
        "maxPrimary": 100,
        "places": [
          "アリーナ控室"
        ],
        "time": [
          "夕方"
        ],
        "requiresAll": [
          "誓い"
        ],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "narrator",
            "text": "（試合が終わり、{place}に夕方の光が差していた。）"
          },
          {
            "speaker": "a",
            "text": "{a}「約束した通り、最後まで戦えたな。ありがとう、{b}」"
          },
          {
            "speaker": "b",
            "text": "{b}「ああ。次も一緒に勝とう。約束だ」"
          },
          {
            "speaker": "a",
            "text": "{a}「ああ、約束しよう。次はもっと強い姿を見せるよ」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「誓い、果たせたな。次も一緒に戦おう」"
            },
            {
              "speaker": "b",
              "text": "{b}「ああ、約束だ。『{b_catch}』、次も見ていてくれ」"
            }
          ],
          [
            {
              "speaker": "narrator",
              "text": "（{a}と{b}は握手を交わし、{place}を後にした。）"
            },
            {
              "speaker": "b",
              "text": "{b}「今日はありがとう。次は一緒に勝ちに行こう」"
            },
            {
              "speaker": "a",
              "text": "{a}「ああ、約束しよう。次こそ勝つ」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 2
        },
        "effectsByAxis": {
          "romance": 1
        }
      },
      {
        "id": "romance_awakening",
        "label": "芽生え",
        "minPrimary": 46,
        "maxPrimary": 70,
        "places": [
          "部室",
          "屋上",
          "商店街"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、今の……なんか、いつもと雰囲気違うな。{a_first}、見とれてた」"
          },
          {
            "speaker": "b",
            "text": "{b}「え……そう、かな。{b_first}は何も意識してないけど」"
          },
          {
            "speaker": "a",
            "text": "{a}「……だよな。ごめん、変なこと言った。忘れてくれ」"
          },
          {
            "speaker": "b",
            "text": "{b}「……ううん。忘れないよ。そう言われて、ちょっと嬉しかったから」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「最近、{b}と話す時間が一番落ち着くんだよ。……なんでだろ」"
            },
            {
              "speaker": "b",
              "text": "{b}「{b_first}も、{a}とだと調子が出る気がする。便利なやつだよな、{a}は」"
            },
            {
              "speaker": "a",
              "text": "{a}「……便利、か。まあ、いいか」"
            }
          ],
          [
            {
              "speaker": "narrator",
              "text": "（{place}で{b}が笑った瞬間、{a}は一瞬だけ言葉をなくした。）"
            },
            {
              "speaker": "a",
              "text": "{a}「……いや、なんでもない。今の、なしで」"
            },
            {
              "speaker": "b",
              "text": "{b}「何それ。気になるじゃないか」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 1
        },
        "effectsByAxis": {
          "romance": 2
        },
        "requiresRomanceAllowed": true
      },
      {
        "id": "date_invite",
        "label": "誘い",
        "minPrimary": 60,
        "maxPrimary": 85,
        "places": [
          "商店街",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、次の休み……{place}のあたり、一緒に行かないか？」"
          },
          {
            "speaker": "b",
            "text": "{b}「え、{b_first}と？ ……別にいいけど。何か用事？」"
          },
          {
            "speaker": "a",
            "text": "{a}「用事っていうか……正直に言うと、{b}と一緒に歩きたかっただけ」"
          },
          {
            "speaker": "b",
            "text": "{b}「……なんだそれ。まあ、いいよ。じゃあ、待ち合わせな」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「{place}に新しい店ができたらしい。{b}さえよければ、一緒に寄ってみないか」"
            },
            {
              "speaker": "b",
              "text": "{b}「いいね。じゃあ、練習終わりに。……{b_first}、ちょっと楽しみになってきた」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「なあ。今度、二人で出かけないか。……誘ってるつもり、なんだけど」"
            },
            {
              "speaker": "b",
              "text": "{b}「誘ってるつもり、なんだ。……気づいてたよ。いいよ、行く」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 1
        },
        "effectsByAxis": {
          "romance": 3
        },
        "requiresRomanceAllowed": true
      },
      {
        "id": "confession",
        "label": "告白",
        "minPrimary": 80,
        "maxPrimary": 100,
        "places": [
          "屋上",
          "部室"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}。……{a_first}、言いたいことがあるんだ。今しかない気がして」"
          },
          {
            "speaker": "b",
            "text": "{b}「なんだよ、改まって。……なんか、緊張するな」"
          },
          {
            "speaker": "a",
            "text": "{a}「{a_first}は、{b}のことが好きだ。……返事は、今じゃなくていい」"
          },
          {
            "speaker": "b",
            "text": "{b}「……そっか。……ちょっと待って。{b_first}、今の、ちゃんと受け取ったから」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "narrator",
              "text": "（{place}の風が、やけにうるさく聞こえる。{a}は一度だけ息を吸って、{b}を見た。）"
            },
            {
              "speaker": "a",
              "text": "{a}「今までずっと、言えなかった。……{a_first}、{b}が好きなんだ」"
            },
            {
              "speaker": "b",
              "text": "{b}「……ずるいな。そういう顔、されたことない」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「一つだけ、聞いてくれ。{b}は、{a_first}のこと……どう思ってる？」"
            },
            {
              "speaker": "b",
              "text": "{b}「……急だな。でも、答えは決まってるよ。悪くは、思ってない」"
            },
            {
              "speaker": "a",
              "text": "{a}「それ、期待していいやつか？」"
            },
            {
              "speaker": "b",
              "text": "{b}「自分で考えろ。……ばか」"
            }
          ]
        ],
        "effects": {
          "primary": 3,
          "secondary": 2
        },
        "effectsByAxis": {
          "romance": 5
        },
        "requiresRomanceAllowed": true
      },
      {
        "id": "rejected",
        "label": "振られる",
        "minPrimary": 0,
        "maxPrimary": 20,
        "places": [
          "屋上",
          "商店街"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}。……{a_first}、ずっと言いたかったことがあって」"
          },
          {
            "speaker": "b",
            "text": "{b}「……ごめん。何を言いたいか、分かってる。でも、答えられない」"
          },
          {
            "speaker": "a",
            "text": "{a}「……そっか。いきなりで、悪かったな」"
          },
          {
            "speaker": "b",
            "text": "{b}「謝らないで。{b_first}も、ちゃんと考えた答えだから」"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "a",
              "text": "{a}「一緒にいて楽しいのは、{a_first}だけじゃなくて……そういうこと、なんだ」"
            },
            {
              "speaker": "b",
              "text": "{b}「うん。でも、{b_first}が返せる答えは、そういうのじゃない」"
            },
            {
              "speaker": "a",
              "text": "{a}「分かった。……せめて、今のなしにしてくれ。また普通に話したいから」"
            }
          ],
          [
            {
              "speaker": "a",
              "text": "{a}「好きだ。……これ、練習のうちに入るか？」"
            },
            {
              "speaker": "b",
              "text": "{b}「入らないよ。……ごめん。{b_first}には、応えられない」"
            }
          ]
        ],
        "effects": {
          "primary": -4,
          "secondary": -2
        },
        "effectsByAxis": {
          "romance": -6
        }
      },
      {
        "id": "onesided_glance",
        "label": "片思い（気づかれない）",
        "minPrimary": 72,
        "maxPrimary": 79,
        "places": [
          "部室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}ってさ、好きな人とか……いるの？」"
          },
          {
            "speaker": "b",
            "text": "{b}「え？ うーん、どうだろ。そういうのは、まだよく分かんないかな」"
          },
          {
            "speaker": "a",
            "text": "{a}「……そっか。なんでもない、忘れてくれ」"
          },
          {
            "speaker": "narrator",
            "text": "（{a}の一歩は、{b}の笑顔の手前で止まった。）"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "b",
              "text": "{b}「{a}はどうなの？ ……って、急にごめんね」"
            },
            {
              "speaker": "a",
              "text": "{a}「{a_first}は、……秘密。今は」"
            }
          ]
        ],
        "effects": {
          "primary": 1,
          "secondary": 1
        },
        "effectsByAxis": {},
        "relationships": [
          {
            "from": "a",
            "to": "b",
            "axis": "romance",
            "min": 45
          },
          {
            "from": "b",
            "to": "a",
            "axis": "romance",
            "max": 40
          }
        ]
      },
      {
        "id": "onesided_oblivious",
        "label": "片思い（気づかれている側）",
        "minPrimary": 72,
        "maxPrimary": 79,
        "places": [
          "部室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、最近よく一緒にいるよな。なんかあった？」"
          },
          {
            "speaker": "b",
            "text": "{b}「……別に。{b_first}は、ただ一緒にいると落ち着くだけで」"
          },
          {
            "speaker": "a",
            "text": "{a}「なんだ、それ。まあ、{a_first}も楽しいけどな」"
          },
          {
            "speaker": "narrator",
            "text": "（言いかけて、{b}は飲み込んだ。今のままでいいと、そう決めた。）"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "b",
              "text": "{b}「{a}は、誰か好きな人、いるの？」"
            },
            {
              "speaker": "a",
              "text": "{a}「え？ {a_first}か？ ……そういうの、考えたことなかったな」"
            },
            {
              "speaker": "b",
              "text": "{b}「……そっか。うん、よかった」"
            }
          ]
        ],
        "effects": {
          "primary": 1,
          "secondary": 1
        },
        "effectsByAxis": {},
        "relationships": [
          {
            "from": "a",
            "to": "b",
            "axis": "romance",
            "max": 40
          },
          {
            "from": "b",
            "to": "a",
            "axis": "romance",
            "min": 45
          }
        ]
      },
      {
        "id": "ensemble_debrief",
        "label": "三人での振り返り",
        "minPrimary": 76,
        "maxPrimary": 79,
        "places": [
          "部室",
          "アリーナ控室"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{b}、{c}もいるし、さっきの連携を三人で振り返らないか？」"
          },
          {
            "speaker": "b",
            "text": "{b}「いいね。{b_first}は、合図が少し遅れた気がしてる」"
          },
          {
            "speaker": "c",
            "text": "{c}「{c_first}から見ても、同じところが気になった。次はもっと早く動ける」"
          },
          {
            "speaker": "narrator",
            "text": "（{place}に、三人の声が重なった。）"
          }
        ],
        "linesVariants": [
          [
            {
              "speaker": "c",
              "text": "{c}「二人だけだと見えないこと、あるよね。{c_first}でよければ何度でも付き合う」"
            },
            {
              "speaker": "b",
              "text": "{b}「助かる。じゃあ次は、三人で合わせてみよう」"
            }
          ]
        ],
        "effects": {
          "primary": 2,
          "secondary": 2
        },
        "effectsByAxis": {}
      },
      {
        "id": "ensemble_coach_note",
        "label": "監督を交えて",
        "minPrimary": 76,
        "maxPrimary": 79,
        "places": [
          "部室",
          "屋上"
        ],
        "time": [],
        "requiresAll": [],
        "requiresAny": [],
        "forbids": [],
        "lines": [
          {
            "speaker": "a",
            "text": "{a}「{c}、少し相談してもいいですか。{b}と一緒に、迷っていることがあって」"
          },
          {
            "speaker": "c",
            "text": "{c}「{c_first}に話しなさい。聞くだけなら、タダよ」"
          },
          {
            "speaker": "b",
            "text": "{b}「実は、最後の一手でいつも考えすぎてしまうんです」"
          },
          {
            "speaker": "c",
            "text": "{c}「短く言うわね。迷ったら、一番シンプルな手。{b}はもう答えを持ってるでしょ」"
          },
          {
            "speaker": "a",
            "text": "{a}「……はい。なんだか、肩の力が抜けました」"
          }
        ],
        "linesVariants": [],
        "effects": {
          "primary": 1,
          "secondary": 2
        },
        "effectsByAxis": {},
        "cRole": "監督"
      }
    ]
  },
  "story": null
} as const;

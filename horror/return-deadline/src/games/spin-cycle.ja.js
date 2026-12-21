/*
 * 洗濯機は止まらない (The Spin Cycle) - 日本語データパック
 * 静的データのみ。UMD 風に RETURN_DEADLINE_GAME_PACKS へ登録する。
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["spin-cycle"] = packs["spin-cycle"] || {});

  game.ja = {
    meta: {
      title: "洗濯機は止まらない",
      subtitle: "回っている間は、開けてはいけない。",
      intro: [
        "夜の十一時を過ぎて、私はコインランドリーに来た。",
        "「ホワイト洗濯」。ガラス張りの小さな店で、蛍光灯が一本だけ点いている。",
        "明日、引っ越す。その前に、洗っておきたいものがある。",
        "洗濯物の籠をかかえて、駐車場に立つ。雨は降っていないのに、アスファルトは濡れている。",
        "乾燥機が、ひとつだけ回っている。誰もいないのに。",
        "私は、洗濯機の蓋を開ける。中には、まだ温かい泡が残っていた。",
        "回っている間は、開けてはいけない。それが、この店の一番目のルールだ。"
      ],
      rules: {
        posted: [
          "一、洗濯機が回っている間は、扉を開けない。",
          "二、乾燥機から出た服が濡れていたら、まだ乾かさない。",
          "三、落ちているコインは、拾ってから数える。",
          "四、排水口の髪は、数えない。",
          "五、閉店の放送が二度鳴ったら、鏡を見ない。"
        ],
        cautions: [
          "深夜の利用客に、名前を尋ねない。",
          "三番機は点検中。表示の数字は、回して合わせる。",
          "忘れ物は七番ロッカーへ。連絡先のない方は、管理人が預かる。",
          "洗濯物は必ず持ち帰る。残されたものは、洗い直す。",
          "コインが増えても、慌てない。数えなければ、増えない。"
        ]
      },
      characters: {
        watashi: { name: "私", full: "深夜の利用客", color: "#e7dcc6" },
        babaa: { name: "婆さん", full: "自販機の前の老婦人", color: "#8fa99b" },
        araijo: { name: "洗濯女", full: "ガラス扉の向こうの女", color: "#c9c4d6" },
        kanrinin: { name: "管理人", full: "洗濯屋の管理人", color: "#b9a273" }
      },
      ui: {
        place: {
          parking: "駐車場",
          entrance: "入口・ガラス扉",
          washers: "洗濯機コーナー",
          dryers: "乾燥機コーナー",
          washstand: "洗面台",
          vending: "自販機コーナー",
          backroom: "奥の作業室",
          toilet: "トイレ"
        },
        time: {
          label: "時刻",
          open: "24時間営業",
          closed: "深夜",
          deadline: "最終洗濯 04:44"
        },
        buttons: {
          start: "はじめから",
          continue: "つづきから",
          gallery: "ギャラリー",
          settings: "設定",
          save: "セーブ",
          load: "ロード",
          backlog: "バックログ",
          skip: "スキップ",
          auto: "オート",
          mute: "ミュート",
          map: "見取り図",
          back: "戻る",
          close: "閉じる",
          next: "次へ",
          hint: "ヒント",
          retry: "やり直す",
          title: "タイトルへ"
        },
        messages: {
          saved: "セーブしました。",
          loaded: "ロードしました。",
          saveFailed: "セーブできませんでした。",
          autoSaved: "オートセーブしました。",
          itemAdded: "手に入れた ― {item}",
          itemFull: "これ以上持てない。何かを置いてからにしよう。",
          corrosionUp: "胸の奥が、少しざらついた。",
          corrosionDown: "息が、少しだけ戻った。",
          wrong: "……違う。",
          solved: "カチリ、と何かが噛み合った。",
          endingNew: "エンディングを回収した。",
          endingSeen: "このエンディングは回収済み。",
          vignetteNew: "短い裏話が開いた。",
          locked: "???",
          noSlot: "空のスロット。",
          overwrite: "上書きする？",
          wrongPin: "暗証番号が違う。何度でも試せる。",
          workDone: "今夜の業務 {done}/6",
          noItem: "それは無い。"
        }
      }
    },
    scenes: {
      parking: {
        id: "parking",
        title: "駐車場",
        place: "水銀灯の下",
        desc: [
          "深夜の駐車場。水銀灯が、じじ、と鳴いている。",
          "私の軽自動車と、もう一台。黒いワゴン。窓が、内側から曇っている。",
          "「ホワイト洗濯」の看板。24時間、と書いてある。24の文字だけ、貼り直された跡がある。",
          "足元の籠の中で、洗濯物がひとりでに、ずれた。",
          "ガラス扉の向こうで、蛍光灯が一本、点いては消えている。"
        ],
        descVariants: [
          {
            flags: ["f_child_dress"],
            desc: [
              "深夜の駐車場。水銀灯が、じじ、と鳴っている。",
              "黒いワゴンの窓の曇りが、さっきより濃い。",
              "籠の赤い子ども服が、襟だけ、こちらを向いている。",
              "看板の「24時間」の「24」が、一瞬「04」に見えた。",
              "ガラス扉の向こうの蛍光灯が、また点いては消える。"
            ]
          }
        ],
        ambient: "遠くの国道を、車が一台通る。濡れた洗濯物の匂いが、水銀灯の下に溜まっている。",
        actions: ["check_basket", "coin_parking", "move_parking_entrance"],
        exits: ["entrance"]
      },
      entrance: {
        id: "entrance",
        title: "入口・ガラス扉",
        place: "ガラス扉の前",
        desc: [
          "ガラス扉。取っ手に、濡れた手形がついている。",
          "外側に張り紙。五か条のルールと、いくつかの注意書き。",
          "靴拭きマットは、びしょ濡れ。誰も踏んでいないのに。",
          "扉の向こう、洗濯機の列。その奥に、乾燥機。一番奥に、従業員用の扉。",
          "ガラスに映る私の後ろに、もう一人分の影がある。振り向いても、駐車場には誰もいない。"
        ],
        descVariants: [
          {
            flags: ["f_gave_midori"],
            desc: [
              "ガラス扉。取っ手の手形が、二つに増えている。内側と、外側。",
              "張り紙の文字が、少しだけ薄くなった。",
              "靴拭きマットが、乾いている。誰が乾かしたのか。",
              "扉の向こうの洗濯機の列が、さっきより静かだ。",
              "ガラスに映る私の後ろに、影はない。"
            ]
          }
        ],
        ambient: "自動ドアのモーターが、動いていないのに低く唸る。店内の洗濯機が、遠くで回っている。",
        actions: ["read_rules", "knock_glass", "give_coat", "leave_store", "move_entrance_parking", "move_entrance_washers"],
        exits: ["parking", "washers"]
      },
      washers: {
        id: "washers",
        title: "洗濯機コーナー",
        place: "三番機の前",
        desc: [
          "洗濯機が十台、二列に並んでいる。半分は空。",
          "三番機だけ、回っている。窓の丸いガラスの中で、泡が渦を巻いている。",
          "床に排水口。まわりのタイルが、少しだけ濡れている。",
          "壁の料金表。洗濯三十分、二百円。乾燥、十分ごとに百円。",
          "釣り銭の箱が、空っぽで、カタカタ鳴っている。"
        ],
        descVariants: [
          {
            flagsMin: { f_tape: 2 },
            desc: [
              "洗濯機が十台。三番機だけが、回っている。",
              "窓のガラスに、手形が貼りついている。内側に。",
              "排水口のまわりのタイルが、さっきより濡れている。",
              "料金表の数字が、全部「444」に見えた。",
              "釣り銭の箱が、硬貨でいっぱいになっている。誰が入れたのか。"
            ]
          }
        ],
        ambient: "洗濯機のモーターが、低く歌う。泡の音。ときどき、硬貨が床に落ちる音。",
        actions: ["start_washer", "watch_drum", "coin_washer", "move_washers_entrance", "move_washers_dryers", "move_washers_washstand", "move_washers_vending"],
        exits: ["entrance", "dryers", "washstand", "vending"]
      },
      dryers: {
        id: "dryers",
        title: "乾燥機コーナー",
        place: "乾燥機の前",
        desc: [
          "乾燥機が五台。一台だけ、回っている。",
          "窓に手を当てると、温かい。中で、洗濯物が膨らんだりしぼんだりしている。",
          "フィルターの受け皿に、綿くずと、髪が一本。長い髪だ。私より長い。",
          "隣の台は、扉が半開き。中は、暗い。",
          "乾燥機の上に、折りたたまれた服が一着。まだ、温かい。"
        ],
        ambient: "温風の音。衣類が落ちる音。時々、洗濯物が窓にぶつかって、トン、と鳴る。",
        actions: ["open_dryer", "pocket_search", "dryer_second", "coin_dryer", "move_dryers_washers"],
        exits: ["washers"]
      },
      washstand: {
        id: "washstand",
        title: "洗面台",
        place: "鏡の前",
        desc: [
          "洗面台が二つ。鏡が二枚。",
          "蛇口の下の排水口に、髪が詰まっている。黒くて、長い。",
          "鏡が曇っている。指で書いた文字がある。「かえして」。",
          "石鹸の受け皿に、誰かの指輪が一つ。",
          "鏡に映る私が、まだ入口に立っている。私は、ここにいるのに。"
        ],
        descVariants: [
          {
            flags: ["f_mirror"],
            desc: [
              "洗面台が二つ。鏡が二枚。",
              "曇りの文字が変わっている。「かえして」が、「おかえり」に見える。逆さに読むと。",
              "排水口の髪が、乾いている。さっきまで、濡れていたのに。",
              "石鹸の受け皿の指輪が、ひとつ増えている。同じ形。",
              "鏡に映った私が、ようやくこちらを向いた。"
            ]
          }
        ],
        ambient: "水道管の奥で、水滴が落ちる音。換気扇の低い唸り。",
        actions: ["mirror_washstand", "clean_drain", "coin_washstand", "move_washstand_washers", "move_washstand_toilet"],
        exits: ["washers", "toilet"]
      },
      vending: {
        id: "vending",
        title: "自販機コーナー",
        place: "自販機の前",
        desc: [
          "自販機が二台。片方は、電気が切れている。",
          "もう片方の前に、椅子が一脚。婆さんが座っている。売られているものを見ていない。",
          "釣り銭口に、硬貨が詰まっている。十円、五十円、百円、五百円。",
          "壁に、迷子の貼り紙。日付は十年前。写真が、擦れて白い。",
          "婆さんは、膝に洗濯物を抱えている。乾いた、子ども服。"
        ],
        descVariants: [
          {
            flags: ["f_babaa"],
            desc: [
              "自販機が二台。片方は、電気が切れている。",
              "婆さんの膝の洗濯物が、さっきより一枚多い。",
              "釣り銭口の硬貨が、増えている。種類は同じ。",
              "迷子の貼り紙の写真が、少しだけ見える。笑っている。",
              "婆さんが、こちらを見た。目が、洗濯物のように柔らかい。"
            ]
          }
        ],
        ambient: "自販機の冷気。蛍光灯のハム音。婆さんの膝で、乾いた布が擦れる音。",
        actions: ["talk_babaa", "buy_drink", "coin_return", "read_poster", "move_vending_washers", "move_vending_backroom"],
        exits: ["washers", "backroom"]
      },
      backroom: {
        id: "backroom",
        title: "奥の作業室",
        place: "預かり物の棚の前",
        desc: [
          "従業員用の扉の奥。洗剤の棚、台帳、ロッカー、そして棚一面の預かり物。",
          "スピーカーから、管理人の声がする。丁寧な声で、何かを数えている。",
          "預かり物の棚。紙袋、籠、袋の口を縛った洗濯物。どれにも、名前の札が付いている。",
          "ロッカーの並び。七番の扉だけ、少し開いている。",
          "奥の机に、古い台帳。ページの端が、水で波打っている。"
        ],
        descVariants: [
          {
            flags: ["f_shelf"],
            desc: [
              "作業室。棚の紙袋が、全部こちらを向いている。",
              "札の名前が、全部同じに見える。",
              "ロッカーの七番の扉が、開いている。中は、乾いた籠だけ。",
              "台帳のページが、風もないのに一枚めくれた。",
              "スピーカーの管理人のかすかな数え声。「六、五、四、三……」。"
            ]
          }
        ],
        ambient: "スピーカーの通電音。洗剤の匂い。台帳のページが、時々鳴る。",
        actions: ["read_ledger", "shelf_unclaimed", "hide_locker", "return_key", "take_it_home", "move_backroom_vending"],
        exits: ["vending"]
      },
      toilet: {
        id: "toilet",
        title: "トイレ",
        place: "鏡の前",
        desc: [
          "白い蛍光灯が、一本だけ点いている。",
          "個室の扉に、札。表は「使用中」、裏は「洗濯中」。",
          "タンクの蓋の上に、畳んだタオル。濡れている。",
          "換気扇が、低く唸っている。その奥で、洗濯機が回る音がする。遠いはずなのに、すぐ近くで。",
          "床に、裸足の足跡。小さい。子どもの足だ。私の足元から、鏡の前まで続いている。"
        ],
        ambient: "水道管の音。換気扇。遠くの洗濯機の回転。",
        actions: ["read_cubicle", "move_toilet_washstand"],
        exits: ["washstand"]
      }
    }
  };

  game.ja.actions = {
    check_basket: {
      id: "check_basket",
      label: "籠の中を確かめる",
      scene: "parking",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_child_dress: true } },
      text: [
        "籠の中を、上から順に確かめる。タオル、シャツ、ズボン。",
        "一番下に、赤い子ども服。",
        "薄い綿なのに、びしょ濡れだ。干してあれば、乾くはずの服なのに。",
        "襟の内側に、名前の刺繍。「なつき」。",
        "私の服ではない。でも、どこか懐かしい匂いがした。",
        "洗濯機の匂いと、柔軟剤と、もう一つ。雨の日の、玄関の匂い。"
      ]
    },
    coin_parking: {
      id: "coin_parking",
      label: "水たまりの硬貨を拾う",
      scene: "parking",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "水たまりの底に、十円玉が一枚。",
        "拾って、ポケットに入れる。",
        "入れた途端、アスファルトの下から、もう一枚、硬貨の鳴る音がした。",
        "腰をかがめる。水たまりには、私の顔だけが映っている。",
        "手を突っ込むと、指先に硬貨が二枚、増えていた。",
        "私: ……増えてる。"
      ]
    },
    move_parking_entrance: {
      id: "move_parking_entrance",
      label: "店の入口へ",
      scene: "parking",
      goto: "entrance",
      consume: false,
      text: [
        "店の入口へ歩く。水銀灯の光が、体の後ろへ長く伸びる。",
        "ガラス扉の向こうで、蛍光灯が一本、点いた。"
      ]
    },
    read_rules: {
      id: "read_rules",
      label: "張り紙を読む",
      scene: "entrance",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_rules: true } },
      text: [
        "張り紙を、上から読む。",
        "五か条のルール。太いペンで、何度もなぞった跡がある。",
        "その下に、鉛筆で小さく。「よるの ひとは、よばれなくても くる」。",
        "さらに下。別の筆跡で。「洗いは、お返しするためのものです」。",
        "私: ……返すって、何を。",
        "文字が、少しだけ私の字に似ていた。"
      ]
    },
    knock_glass: {
      id: "knock_glass",
      label: "ガラスを叩く",
      scene: "entrance",
      oneTime: true,
      consume: false,
      effects: { corrosion: 1, addFlags: { f_slips: 1 } },
      text: [
        "ガラスの向こうの影に向かって、指先で二度、叩く。",
        "コツ、コツ。",
        "影が、こちらを向いた。顔は、白い光にぼやけて見えない。",
        "振り向いて、もう一度叩く。今度は、影が先に叩いてきた。同じ二回。",
        "足元で、硬貨が一枚、コロンと転がった。マットの下からだ。",
        "拾ってから、気づいた。手形は、ガラスの内側についている。"
      ]
    },
    give_coat: {
      id: "give_coat",
      label: "乾ききらない上着を渡す",
      scene: "entrance",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_coat"] },
      effects: { setFlags: { f_gave_midori: true, f_coat: false } },
      text: [
        "ガラス扉の前に、女が立っている。さっきまで、影だった女。",
        "女は、濡れた手を出している。",
        "私は、乾燥機から出てきた上着を、ガラス越しに押し当てた。",
        "上着は、向こう側に吸い込まれるように消えた。",
        "洗濯女: ……あったかい。ありがとう。もう、返ってこないで。",
        "女の顔が、一瞬だけ、私と同じになった。",
        "ガラスに、私の手形。内側に、女の手形。同じ大きさだった。"
      ]
    },
    leave_store: {
      id: "leave_store",
      label: "洗濯物を持って店を出る",
      scene: "entrance",
      consume: false,
      effects: { setTime: 1724 },
      text: [
        "籠を持ち上げる。洗濯物は、いつの間にか乾いている。",
        "ガラス扉を押す。外は、まだ暗い。",
        "車のキーを回す。エンジンがかかる前に、空が白み始めた。",
        "時刻は、いつの間にか 04:44。",
        "私は、店を発った。",
        "バックミラーの中で、店の灯りが、洗濯機のように回っている。",
        "回り終わるまで、目を離さないように。"
      ]
    },
    move_entrance_parking: {
      id: "move_entrance_parking",
      label: "駐車場へ",
      scene: "entrance",
      goto: "parking",
      consume: false,
      text: [
        "駐車場へ戻る。黒いワゴンは、まだエンジンを切ったままだ。",
        "フロントガラスの奥で、何かが動いた。洗濯物の匂いがした。"
      ]
    },
    move_entrance_washers: {
      id: "move_entrance_washers",
      label: "店内へ",
      scene: "entrance",
      goto: "washers",
      consume: false,
      text: [
        "ガラス扉をくぐる。自動ドアは開かない。横のくぐり戸が、ひとりでに開いた。",
        "洗濯機の匂いが、温かく迎える。"
      ]
    }
  };

  Object.assign(game.ja.actions, {
    start_washer: {
      id: "start_washer",
      label: "三番機に洗濯物を入れる",
      scene: "washers",
      oneTime: true,
      consume: true,
      effects: { setFlags: { f_started: true } },
      text: [
        "三番機の蓋を開ける。中は、まだ温かい。",
        "籠から洗濯物を入れる。赤い子ども服だけは、なぜか手が離さなかった。",
        "仕方なく、赤い服は籠に残した。",
        "百円玉を入れる。入れた覚えのない百円玉が、指の間にあった。",
        "スタート。水音。ドラムが、ゆっくり回り始める。",
        "表示窓に、数字が浮かぶ。03:33。残り時間ではない。何かの、カウンターだ。",
        "数字は、止まっている。回っているのは、ドラムだけ。"
      ]
    },
    watch_drum: {
      id: "watch_drum",
      label: "表示の数字を合わせる",
      scene: "washers",
      consume: false,
      requires: { flags: ["f_started"] },
      puzzle: "p1",
      effects: { addFlags: { f_tape: 1 } },
      text: [
        "窓のガラスに、手を当てる。ドラムが回る。",
        "表示の数字が、ひとつ進んだ。",
        "洗濯機の中から、小さく、ため息のような音。"
      ]
    },
    coin_washer: {
      id: "coin_washer",
      label: "洗濯機の下を探る",
      scene: "washers",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "洗濯機の下に手を伸ばす。埃と、洗剤の粉と、硬貨。",
        "手のひらに、十円玉が一枚。",
        "もう一枚、もう一枚、と拾う。数えるのは、やめる。",
        "手を抜くと、埃の上に、私の手形だけが残った。指が、六本あった。"
      ]
    },
    move_washers_entrance: {
      id: "move_washers_entrance",
      label: "入口へ",
      scene: "washers",
      goto: "entrance",
      consume: false,
      text: [
        "入口へ戻る。ガラス扉の向こうに、駐車場の水銀灯が見える。",
        "マットが、乾き始めている。"
      ]
    },
    move_washers_dryers: {
      id: "move_washers_dryers",
      label: "乾燥機コーナーへ",
      scene: "washers",
      goto: "dryers",
      consume: false,
      text: [
        "洗濯機の列を抜けて、乾燥機コーナーへ。",
        "温風の匂いが、濃くなる。"
      ]
    },
    move_washers_washstand: {
      id: "move_washers_washstand",
      label: "洗面台へ",
      scene: "washers",
      goto: "washstand",
      consume: false,
      text: [
        "洗面台へ。鏡の光が、通路の端まで届いている。",
        "排水口の匂いが、少しだけ酸っぱい。"
      ]
    },
    move_washers_vending: {
      id: "move_washers_vending",
      label: "自販機へ",
      scene: "washers",
      goto: "vending",
      consume: false,
      text: [
        "自販機コーナーへ。電光の冷たい光。",
        "椅子の軋む音が、ひとつ聞こえた。"
      ]
    },
    open_dryer: {
      id: "open_dryer",
      label: "回っている乾燥機を開ける",
      scene: "dryers",
      oneTime: true,
      consume: true,
      effects: { setFlags: { f_key: true } },
      text: [
        "回っている乾燥機の扉を開ける。回っている間は開けない、はずだった。",
        "手が、勝手に開けた。",
        "中の洗濯物が、ざっと崩れて落ちてくる。",
        "全部、私の服だった。見覚えのあるものばかり。",
        "でも、まだ濡れている。乾燥機の中なのに、びしょ濡れだ。",
        "上着のポケットから、硬いものが指に当たった。鍵だ。木札がついている。「七」。",
        "札の裏に、小さく。「返してね」。"
      ]
    },
    pocket_search: {
      id: "pocket_search",
      label: "ポケットの中身を台帳と照らす",
      scene: "dryers",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_ledger", "f_key"] },
      puzzle: "p2",
      effects: { setFlags: { f_pocket: true } },
      text: [
        "七番ロッカーの台帳の欄を、指でなぞる。",
        "柏木 なつき。連絡先だけが、墨で消されている。",
        "私: ……この鍵は、この人のものだ。",
        "鍵を持つ手が、少しだけ震えた。名前が、懐かしかった。"
      ]
    },
    dryer_second: {
      id: "dryer_second",
      label: "半開きの乾燥機を覗く",
      scene: "dryers",
      oneTime: true,
      consume: true,
      effects: { setFlags: { f_coat: true }, corrosion: 1 },
      text: [
        "隣の乾燥機。扉が半開き。中は暗い。",
        "手を入れる。温かい。暗いのに、温かい。",
        "上着が一着、丸まっている。取り出すと、しっとり重い。",
        "袖口を握った。誰かが、まだ着ているみたいに、形が残っていた。",
        "乾燥機の中から、小さな声。子どもの声で。「まだ、かえらないの？」",
        "私は、扉を閉めた。閉めたのに、声が続いた。「まだ、かえらないの？」"
      ]
    },
    coin_dryer: {
      id: "coin_dryer",
      label: "フィルターの受け皿を見る",
      scene: "dryers",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "綿くずの受け皿を開ける。白い綿と、長い髪。",
        "そして、百円玉が一枚。",
        "拾うと、乾燥機が一つ、止まった。回っていなかった台が。",
        "止まった台の中から、洗濯物をたたむ音がする。"
      ]
    },
    move_dryers_washers: {
      id: "move_dryers_washers",
      label: "洗濯機コーナーへ",
      scene: "dryers",
      goto: "washers",
      consume: false,
      text: [
        "洗濯機コーナーへ戻る。三番機の音が、少しだけ大きくなった。"
      ]
    }
  });

  Object.assign(game.ja.actions, {
    mirror_washstand: {
      id: "mirror_washstand",
      label: "鏡を見る",
      scene: "washstand",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_mirror: true }, corrosion: 1 },
      text: [
        "鏡の曇りを、手のひらで拭く。",
        "「かえして」の文字が、消えた。",
        "代わりに、映った私が、口を動かしている。声は聞こえない。",
        "読唇すると、こう言っている。「二十四時間、回ってる」。",
        "鏡の私の背後に、乾燥機の列。実際の洗面台の後ろには、壁しかない。",
        "私は、鏡を背にした。背中が、まだ冷たい。"
      ]
    },
    clean_drain: {
      id: "clean_drain",
      label: "排水口の髪を取る",
      scene: "washstand",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_drain: true }, corrosion: 1 },
      text: [
        "排水口に、髪が詰まっている。",
        "つまんで、引く。まだ引ける。まだ。",
        "引き上げた髪は、床に落ちても、流れなかった。",
        "数えないと決めていたのに、目が、長さを測った。私と同じ長さだ。",
        "排水口の奥から、洗濯機の回る音。この階に、洗濯機はないのに。"
      ]
    },
    coin_washstand: {
      id: "coin_washstand",
      label: "石鹸の下を確かめる",
      scene: "washstand",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "石鹸の受け皿をどける。指輪が一つ、乾いた跡の上に残っている。",
        "その下に、硬貨が一枚。五十円玉。",
        "指輪の内側に、名前が彫ってある。読めない。読もうとすると、指が滑る。",
        "硬貨だけを、ポケットに入れた。"
      ]
    },
    move_washstand_washers: {
      id: "move_washstand_washers",
      label: "洗濯機コーナーへ",
      scene: "washstand",
      goto: "washers",
      consume: false,
      text: [
        "洗濯機コーナーへ戻る。鏡の光が、背中で細くなる。"
      ]
    },
    move_washstand_toilet: {
      id: "move_washstand_toilet",
      label: "トイレへ",
      scene: "washstand",
      goto: "toilet",
      consume: false,
      text: [
        "トイレへ。白い光が、床に四角く落ちている。",
        "換気扇の音が、近づく。"
      ]
    },
    talk_babaa: {
      id: "talk_babaa",
      label: "婆さんに話しかける",
      scene: "vending",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_babaa: true } },
      text: [
        "婆さんの隣に立つ。抱えた乾いた子ども服は、真っ白だ。",
        "私: 遅くまで、大変ですね。",
        "婆さん: ええ。でも、洗いに行くのは、楽しいの。まだそこにいるって、思えるから。",
        "私: どなたのを。",
        "婆さん: 娘の。十年前から、ずっと。この店で、いなくなって。",
        "婆さん: あなたも、何かなくした顔をしてるね。",
        "私は答えられなかった。洗濯物の籠が、急に重くなった気がした。"
      ]
    },
    buy_drink: {
      id: "buy_drink",
      label: "自販機で飲み物を買う",
      scene: "vending",
      oneTime: true,
      consume: false,
      effects: { corrosion: -1, addFlags: { f_slips: 1 } },
      text: [
        "自販機に百円玉を入れる。ボタンを押す。",
        "ラムネが落ちてくる。冷たい。",
        "一口飲む。炭酸が、喉の奥で弾ける。",
        "釣り銭口から、硬貨が返ってくる。入れたのは百円玉一枚。返ってきたのは、二枚。",
        "二枚とも、同じ年号だった。今年の。"
      ]
    },
    coin_return: {
      id: "coin_return",
      label: "釣り銭口の硬貨を数える",
      scene: "vending",
      oneTime: true,
      consume: false,
      puzzle: "p3",
      effects: { setFlags: { f_change: true } },
      text: [
        "釣り銭口から、硬貨を出す。種類ごとに、列に並べる。",
        "五百円が一枚。百円が二枚。五十円が三枚。十円が四枚。",
        "電光掲示に、いつの間にか文字。「暗証を、どぞ」。",
        "四桁のキーパッドが、光った。"
      ]
    },
    read_poster: {
      id: "read_poster",
      label: "迷子の貼り紙を読む",
      scene: "vending",
      consume: false,
      text: [
        "壁の迷子の貼り紙。日付は、十年前。",
        "「柏木なつきちゃん、七歳。深夜、コインランドリーにて行方不明」。",
        "写真の顔が、擦れて白い。誰かが、指で消したみたいに。",
        "連絡先の番号の下に、ボールペンで書き足し。「七番ロッカーに、上着と、いつもの服」。",
        "筆跡は、婆さんのものだ。"
      ]
    },
    move_vending_washers: {
      id: "move_vending_washers",
      label: "洗濯機コーナーへ",
      scene: "vending",
      goto: "washers",
      consume: false,
      text: [
        "洗濯機コーナーへ戻る。婆さんの視線が、背中に残る。"
      ]
    },
    move_vending_backroom: {
      id: "move_vending_backroom",
      label: "従業員用の扉へ",
      scene: "vending",
      goto: "backroom",
      consume: false,
      text: [
        "自販機の脇の従業員用の扉へ。",
        "扉は鍵もなく、押すと開いた。奥から、洗剤の匂い。"
      ]
    }
  });

  Object.assign(game.ja.actions, {
    read_ledger: {
      id: "read_ledger",
      label: "預かり台帳を読む",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_ledger: true } },
      text: [
        "台帳を開く。ページの端が、水で波打っている。",
        "預かり物の一覧。番号、名前、連絡先、品物。",
        "七番ロッカー。「柏木 なつき」。連絡先の欄は、墨で消されている。",
        "品物の欄。「赤い子ども服、鍵」。",
        "その下に、別の筆跡で。「洗浄済み。返却不要」。",
        "私: ……返却、不要。"
      ]
    },
    shelf_unclaimed: {
      id: "shelf_unclaimed",
      label: "預かり物の棚を見る",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_shelf: true } },
      text: [
        "棚の紙袋を、端から確かめる。",
        "どれにも、名前の札が付いている。",
        "「柏木 なつき」「柏木 なつき」「柏木 なつき」。",
        "全部、同じ名前。棚の奥まで、ずっと。",
        "一番手前に、新しい袋。札の日付は、今日。名前の欄は、まだ濡れていて読めない。",
        "袋の中から、洗濯物がひとつ、落ちた。赤い子ども服。私が今夜、洗わなかったものと同じだ。"
      ]
    },
    hide_locker: {
      id: "hide_locker",
      label: "ロッカーに隠れる",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_hide: true }, setTime: 1724 },
      text: [
        "七番ロッカーの隣、空のロッカーに体を詰める。",
        "外で、足音。丁寧に、一つずつ床を踏む音。",
        "管理人: 「お客様。洗い上がりました」",
        "声は、扉の前で止まった。",
        "私は、息を止めた。",
        "扉の隙間から、洗濯物が差し込まれてくる。まだ、温かい。",
        "管理人: 「お返しします。あなたのぶんです」"
      ]
    },
    return_key: {
      id: "return_key",
      label: "七番ロッカーに鍵を返す",
      scene: "backroom",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_key"] },
      effects: { setFlags: { f_sister_returned: true, f_key: false }, setTime: 1724 },
      text: [
        "七番ロッカーの鍵穴に、鍵を差す。",
        "回す。カチリ、と軽い音。",
        "中には、小さな靴と、赤い子ども服と、たたんだタオル。",
        "タオルは、乾いていた。十年ぶりに、乾いたみたいに。",
        "背後で、婆さんの声。",
        "婆さん: ……なつき。",
        "私は振り返らなかった。振り返ったら、きっと、返事をしてしまう。",
        "鍵を閉めて、店を出た。朝が、近かった。"
      ]
    },
    take_it_home: {
      id: "take_it_home",
      label: "洗濯物を、自分の籠に戻す",
      scene: "backroom",
      oneTime: true,
      consume: false,
      requires: { minLoop: 3, flags: ["f_pocket"], flagsMin: { f_slips: 7 } },
      effects: { setFlags: { f_shelf: true }, setTime: 1724 },
      text: [
        "預かり物の棚から、紙袋を一つ、下ろす。",
        "札の名前は、私の名前だ。洗っても、落ちなかった名前。",
        "籠に戻す。赤い子ども服、鍵、タオル、上着。全部、私のものだった。",
        "ポケットのコインを、数える。七枚。何度数えても、七枚だ。",
        "管理人の数える声が、スピーカーで止まった。",
        "ロッカーの内側の鏡に、顔を映す。七歳の顔の上に、今の顔が重なっている。",
        "私は、自分の洗濯物を持ち上げた。",
        "私: ……持って、帰ります。",
        "洗濯機が、一斉に止まった。"
      ]
    },
    move_backroom_vending: {
      id: "move_backroom_vending",
      label: "自販機コーナーへ",
      scene: "backroom",
      goto: "vending",
      consume: false,
      text: [
        "作業室を出る。自販機の冷気が、扉の外で待っている。"
      ]
    },
    read_cubicle: {
      id: "read_cubicle",
      label: "個室の札と落書きを読む",
      scene: "toilet",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "個室の札をめくる。表は「使用中」、裏は「洗濯中」。",
        "壁の落書き。「回さないで。まだ、かえりたくない」。",
        "その下に、別の字で。「洗うと、きれいになるよ」。",
        "さらに下。小さな字で。「ただいまって、言って」。",
        "鏡の下に、ガムテープで留められた写真。十年前の、この店の前。",
        "写真の女の子の顔が、私に似ている。似ている、なんて、言えない。",
        "床に硬貨が一枚、落ちていた。拾うと、写真の女の子の手が、一枚増えた。"
      ]
    },
    move_toilet_washstand: {
      id: "move_toilet_washstand",
      label: "洗面台へ",
      scene: "toilet",
      goto: "washstand",
      consume: false,
      text: [
        "手を洗って、洗面台へ戻る。鏡を見ないで済ませた。"
      ]
    }
  });

  game.ja.puzzles = {
    p1: {
      id: "p1",
      kind: "tape",
      title: "回転数",
      tape: "三番機の表示窓",
      memo: [
        "赤い子ども服のポケットに、濡れてふやけたメモ。",
        "「03:33 ―― 髪がのびる」",
        "「06:06 ―― 娘がわらう」",
        "「04:44 ―― せんたく、おわる」",
        "数字は、回して合わせる。合わせたら、窓を開けない。",
        "裏に一行。「三つとも、合わせた人は、まだ帰ってこない」"
      ],
      targets: ["03:33", "06:06", "04:44"],
      controls: { fastForward: "早回し", rewind: "逆回し" },
      success: {
        "03:33": [
          "表示が 03:33 で止まる。",
          "洗濯機の中の髪が、ひと房、増えた。",
          "排水口の髪と、同じ長さだ。",
          "窓の奥に、女の手が貼りついた。",
          "手は、私の手の形をしていた。"
        ],
        "06:06": [
          "06:06。",
          "ドラムの中の泡が、笑った。",
          "子どもの声で。「まだ、かえらないの？」",
          "乾燥機のほうから、同じ声が返事をした。「まだ、かえらないの？」",
          "声は、私の口の中からも聞こえた。"
        ],
        "04:44": [
          "04:44。",
          "表示が止まる。ドラムも止まる。",
          "洗濯物が、一枚も入っていない。",
          "空のドラムに、私の顔が映っている。",
          "顔が、こちらを向いていない。",
          "背中だけが、こちらを向いていた。"
        ]
      },
      fail: [
        "表示が、違う数で止まった。",
        "窓の奥で、女が首を振っている。",
        "早回しか逆回しで、合わせ直す。"
      ],
      complete: [
        "三つの数字、三つの窓。",
        "洗濯機は、静かになった。",
        "静かになっただけで、開いてはいない。",
        "表示は、04:44 のまま、消えない。"
      ]
    }
  };

  Object.assign(game.ja.puzzles, {
    p2: {
      id: "p2",
      kind: "ledger",
      title: "忘れ物のポケット",
      answer: "7",
      hint: "半券の品名を、台帳の品物の欄と照合する。",
      slips: [
        { no: 1, member: "?七?", name: "（滲み）", phone: "（なし）", title: "鍵", date: "今夜", memo: "ポケットの中。木札の数字は半分滲んでいる" },
        { no: 2, member: "（不明）", name: "（なし）", phone: "（なし）", title: "赤い子ども服", date: "十年前", memo: "籠の一番下。襟に刺繍" },
        { no: 3, member: "（不明）", name: "（なし）", phone: "（なし）", title: "濡れたタオル", date: "（なし）", memo: "トイレのタンクの上" },
        { no: 4, member: "（不明）", name: "（なし）", phone: "（なし）", title: "迷子の貼り紙", date: "十年前", memo: "自販機の横の壁" }
      ],
      ledgerCards: [
        { member: "2", name: "三上 弘", phone: "0266-47-1145", address: "東町二丁目", status: "通常", note: "預かり品: 傘" },
        { member: "3", name: "里見 さつき", phone: "0266-47-2210", address: "東町三丁目", status: "通常", note: "預かり品: 手提げ" },
        { member: "5", name: "遠山 修", phone: "0266-47-3088", address: "東町五丁目", status: "通常", note: "延滞 二" },
        { member: "6", name: "川瀬 かおる", phone: "0266-47-4010", address: "東町六丁目", status: "通常", note: "預かり品: 上着" },
        { member: "7", name: "柏木 なつき", phone: "（墨で消去）", address: "東町七丁目", status: "黒", note: "預かり品: 赤い子ども服・鍵" },
        { member: "9", name: "大森 美和子", phone: "0266-47-5012", address: "東町九丁目", status: "通常", note: "預かり品: 給湯ポット" }
      ],
      identify: [
        "半券と台帳のカードを、一枚ずつ重ねる。",
        "半券の番号は滲んで、一桁しか読めない。",
        "品名の欄に「赤い子ども服」。台帳でその品物を持つのは、一件だけ。",
        "七番ロッカー。柏木 なつき。",
        "連絡先の欄だけが、墨で消されている。",
        "消したのは、誰だろう。墨は、まだ乾いていない。",
        "私: ……七番。この鍵は、七番の。"
      ],
      wrong: [
        "半券とカードが、合わない。",
        "番号ではなく、品物の欄で探そう。"
      ]
    },
    p3: {
      id: "p3",
      kind: "pin",
      title: "釣り銭口の暗証",
      keypad: {
        prompt: [
          "四桁の暗証番号。",
          "電光掲示に一行。「五百、百、五十、十の順に、枚数」",
          "数え直すと、増えている。一度目の数で押す。"
        ],
        code: "1234",
        correct: [
          "1、2、3、4。",
          "ピ、ピ、ピ、ピ。",
          "釣り銭口が、乾いた音を立てて開いた。",
          "中から出てきたのは、硬貨ではなく、濡れた紙切れ一枚。",
          "「よく数えました。お釣りは、次回に」。",
          "手のひらに、また硬貨が増えている。",
          "私は、数えなかった。"
        ],
        wrong: [
          "ピー、と低い音。",
          "釣り銭口の硬貨が、また一枚、増えた気がする。",
          "何度でも押せる。数え直さなければ。"
        ],
        hints: [
          "硬貨は種類ごとに、列に並べる。",
          "五百・百・五十・十の順。それぞれの枚数が、四桁になる。",
          "一度目の数が正しい。二度目以降は、硬貨が増えている。"
        ]
      }
    }
  });

  game.ja.endings = {
    A: {
      id: "A",
      title: "閉店",
      kind: "bad",
      type: "BAD",
      priority: 6,
      hint: "特別なことをせず、洗濯物を持って店を出る。",
      text: [
        "蛍光灯が、一本ずつ消えていく。",
        "私は、自分の洗濯物をたたんで、籠に入れた。",
        "たたむたびに、一枚ずつ、温かさが抜けていく。",
        "ガラス扉を出る。駐車場は、乾いていた。",
        "車を出す。バックミラーに、店が映る。看板の「24時間」の「24」が、「04」に変わっている。",
        "家に帰って、籠を開けた。",
        "中身は、全部、私の服だった。ただし、どれも名前の刺繍が「なつき」になっている。",
        "シャツにも、靴下にも、同じ名前。",
        "携帯電話が鳴る。婆さんから、と表示されている。",
        "番号は、登録していない。",
        "出ると、洗濯機の音がした。回っている音だ。朝まで、ずっと。",
        "「まだ、かえらないの？」"
      ]
    },
    B: {
      id: "B",
      title: "ロッカーの中",
      kind: "bad",
      type: "BAD",
      priority: 5,
      requires: { flags: ["f_hide"] },
      hint: "作業室のロッカーに隠れてみる。",
      text: [
        "ロッカーの扉が、外から静かに開いた。",
        "管理人は、顔がない。声だけが、丁寧に言う。",
        "管理人: 「お預かりします」",
        "私は、洗濯物のように、籠に詰められた。",
        "温かい。柔らかい。柔軟剤の匂いがする。",
        "籠には、札が付いていた。「柏木 なつき」。",
        "管理人: 「洗い上がりましたら、お知らせします」",
        "扉が閉まる。ドラムが回る音。",
        "私は、まだ自分だと思っている。",
        "回るたびに、それが少しずつ、薄くなる。",
        "次に扉が開くまで、私は、誰の洗濯物か分からない。",
        "それでも、いいと思った。温かいから。"
      ]
    },
    C: {
      id: "C",
      title: "脱水",
      kind: "bad",
      type: "BAD",
      priority: 4,
      requires: { any: [{ flagsMin: { f_tape: 3 } }, { minCorrosion: 5 }] },
      hint: "洗濯機の数字を全部合わせるか、胸のざらつきを五つにする。",
      text: [
        "洗濯機が、脱水を始めた。",
        "表示は 04:44。ドラムが、悲鳴のような音を立てて回る。",
        "窓に、私の顔が映る。回るたびに、顔が引き伸ばされる。",
        "止まらない。蓋も開かない。",
        "私は、洗濯物と一緒に回っている。",
        "洗剤の泡の中で、名前が剥がれていく。",
        "「なつき」が、剥がれる。",
        "その下から、別の名前。読めない。",
        "またその下から、別の名前。",
        "回転が、落ちてくる。",
        "最後に残ったのは、白い布一枚。何も書いていない。",
        "乾燥機が、受け取った。"
      ]
    }
  };

  Object.assign(game.ja.endings, {
    D: {
      id: "D",
      title: "預かり物",
      kind: "normal",
      type: "NORMAL",
      priority: 3,
      requires: { flags: ["f_sister_returned"] },
      hint: "七番ロッカーに、忘れ物の鍵を返す。",
      text: [
        "店を出ると、婆さんが自販機の前に立っていた。",
        "婆さん: ありがとう。乾いてたよ。",
        "私: 何がです。",
        "婆さん: あの子の、洗濯物。十年、乾かなくてね。",
        "私の籠の中を、婆さんが覗く。",
        "婆さん: ……あんたのものは、ちゃんと、あんたの顔をしてるね。",
        "私は頷いて、車に乗った。",
        "家に帰り、籠を開ける。全部、私の服だ。",
        "ただ、一枚だけ、赤い子ども服が混ざっていた。",
        "一度も着ないまま、乾いた服。",
        "私はそれを、タンスの奥にしまった。",
        "刺繍を見なかった。見なくても、知っていた。",
        "翌朝、台帳の住所を頼りに、婆さんの家の前を通った。物干しに、子ども服が干してあった。乾いているのに、風がないのに、揺れていた。"
      ]
    },
    E: {
      id: "E",
      title: "手渡し",
      kind: "normal",
      type: "NORMAL",
      priority: 2,
      requires: { flags: ["f_gave_midori"] },
      hint: "ガラス扉の向こうの女に、乾ききらない上着を渡す。",
      text: [
        "女に上着を渡した。",
        "女は、ガラスの向こうで、ゆっくり袖を通した。",
        "洗濯女: むかし、ここで、洗ってしまったの。忘れたくて。",
        "洗濯女: 忘れたら、戻る道も、忘れた。",
        "女の顔が、七歳の顔になった。次に、婆さんの顔になった。最後に、私の顔になった。",
        "洗濯女: ありがとう。今度は、乾かしてから返すね。",
        "女が消えた。ガラスには、手形が二つ。内側と、外側。",
        "私は店を出た。駐車場に、黒いワゴンはなかった。",
        "次の夜、またこの店の前を通った。婆さんが、洗濯物を抱えて立っていた。",
        "婆さん: 今日は、乾くといいねえ。",
        "私は、返事をしなかった。返事をしたら、手渡しが終わってしまう気がして。"
      ]
    },
    H: {
      id: "H",
      title: "ただいま",
      kind: "true",
      type: "TRUE",
      priority: 1,
      requires: { flags: ["f_shelf"], flagsMin: { f_slips: 7 }, minLoop: 3 },
      hint: "三周目以降、コイン七枚と預かり物の棚の異常をそろえて、洗濯物を籠に戻す。",
      text: [
        "三度目の夜だった。",
        "私の名前は、棚の札と、洗濯機の蓋と、鏡の裏に書いてあった。",
        "持って帰る。自分のものを、自分の籠に。",
        "店を出ると、駐車場に婆さんが立っていた。乾いた子ども服を抱えて。",
        "婆さん: ……なつき。",
        "私は、返事をした。",
        "私: ただいま。",
        "婆さんは泣かなかった。洗濯物を、私の籠に入れた。",
        "乾いていた。十年前より、ずっと。",
        "水銀灯が消える。朝が来る。",
        "バックミラーに、店が映る。看板に、「本日、洗濯完了」とある。",
        "私は、車を出す。期限は、もう書かれていない。",
        "家に着く。洗濯物を干す。風が吹く。",
        "次にこの店の前を通ったとき、ガラスの中に、誰もいなかった。",
        "自販機の前に、椅子だけがあった。まだ、温かかった。"
      ]
    }
  });

  game.ja.endingRules = [
    { id: "H", requires: { flags: ["f_shelf"], flagsMin: { f_slips: 7 }, minLoop: 3 } },
    { id: "E", requires: { flags: ["f_gave_midori"] } },
    { id: "D", requires: { flags: ["f_sister_returned"] } },
    { id: "C", requires: { flagsMin: { f_tape: 3 } } },
    { id: "C", requires: { minCorrosion: 5 } },
    { id: "B", requires: { flags: ["f_hide"] } },
    { id: "A", requires: {} }
  ];

  game.ja.vignettes = [
    {
      id: "v_babaa",
      title: "婆さんの十年",
      unlock: { endings: ["D"] },
      unlockLabel: "END-D 回収後",
      text: [
        "柏木 なつきは、十年前の冬、この店でいなくなった。",
        "母親は、最初の一年、警察に通った。次の一年は、貼り紙を貼った。",
        "その次の年からは、洗濯物を洗い続けた。",
        "洗うたびに、娘の匂いが薄くなる。分かっていて、洗った。",
        "洗わなければ、匂いを失うことが怖かった。",
        "十年前の子ども服は、乾かない。何度乾燥機にかけても、湿っている。",
        "婆さんは、毎晩、乾燥機の前で泣いた。泣き終えると、また洗った。",
        "今夜、乾いた。理由は、今も分からない。",
        "婆さんは、洗濯物を取り込むとき、小さく「おかえり」と言った。"
      ]
    },
    {
      id: "v_manager",
      title: "管理人の手帳",
      unlock: { endings: ["B"] },
      unlockLabel: "END-B 回収後",
      text: [
        "管理人の手帳には、すべての利用客の名前が書かれている。",
        "ページには、洗濯の回数。返却の回数。",
        "一欄だけ、空白がある。「持ち主」。",
        "名前は、何度でも洗い直せる。持ち主の欄は、一度消えると、戻らない。",
        "私のページ。名前の欄は黒く塗り潰されている。",
        "持ち主の欄に、かすかな字。「柏木 なつき」。",
        "その下に、管理人による注記。「洗浄済み。返却不要。ただし、本人が取りに来た場合は除く」。",
        "「本人が取りに来た場合は、返却する」。",
        "管理人は毎晩、この一行を読み返している。取りに来る人が、来るまで。"
      ]
    },
    {
      id: "v_coins",
      title: "増えるコイン",
      unlock: { loopMin: 2 },
      unlockLabel: "2周目以降",
      text: [
        "コインは、店が落としている。客が落としているのではない。",
        "洗ったぶんだけ、落とす。洗われたぶんだけ、増える。",
        "コインには、年号が刻まれている。どれも、まだ来ていない年だ。",
        "誰かが、未来のぶんまで、前借りしている。",
        "ポケットにコインが七枚たまると、店は「お釣り」を返し始める。",
        "お釣りは、記憶。乾いた記憶から、返ってくる。",
        "受け取りを拒否するなら、数えなければいい。",
        "けれど、数えてしまった人は、最後に、自分の番号を押す。"
      ]
    },
    {
      id: "v_mirror",
      title: "鏡の裏",
      unlock: { endings: ["H"] },
      unlockLabel: "END-H 回収後",
      text: [
        "洗面台の鏡は、十年前に一度だけ外されている。",
        "裏に、鉛筆で書かれた文字がある。",
        "「なつきへ。ここで待ってる。お母さん」",
        "書いたのは、婆さんではない。鏡を外したのは、管理人だ。",
        "管理人は、文字を消さなかった。消せなかった、のだと思う。",
        "鏡を戻すとき、文字は壁に貼りついた。鏡の中の文字は、いつも逆向きだった。",
        "だから、鏡の向こうの「かえして」は、こちら側の「おかえり」だ。",
        "誰かが気づいて、読むまで。読む人が、帰ってくるまで。"
      ]
    }
  ];

  game.ja.hints = {
    p1: [
      "三番機の表示は、カウンター。早回しで増え、逆回しで減る。",
      "目標は三つ。03:33、06:06、04:44 の順に合わせる。超えたら逆回し。",
      "三つとも合わせると、洗濯は終わる。……終わらせたくないなら、04:44 の手前で止めること。"
    ],
    p2: [
      "ポケットの半券と、作業室の台帳を照合する。",
      "半券の番号は滲んでいる。品物の欄で探す。",
      "「赤い子ども服」を持つのは七番ロッカー。柏木 なつき。連絡先だけが消されている。"
    ],
    p3: [
      "硬貨は種類ごとに数える。五百、百、五十、十。",
      "その順に、枚数を並べると四桁になる。",
      "一度目の数が正しい。数え直すと増えているから、二度目以降は使えない。"
    ],
    endD: [
      "七番ロッカーの鍵を、忘れ物の鍵で開ける。",
      "鍵は、乾燥機のポケットにあった。",
      "返すと、乾く。乾くと、忘れられる。どちらが先かは、選べない。"
    ],
    endE: [
      "ガラス扉の前に、女が現れる。",
      "乾燥機の半開きの扉から、上着を取る。",
      "女に渡す。渡すと、手形が二つになる。"
    ],
    endH: [
      "三周目以降、コインを七枚集める。コインは周をまたいで残る。",
      "作業室の預かり物の棚を見る。全部、同じ名前になる。",
      "その状態で、洗濯物を自分の籠に戻す。"
    ],
    hide: [
      "隠れられるのは、作業室のロッカー。",
      "中で息を止める。音を立てない。",
      "隠れきると、預かり物になる。名前は、洗い直される。"
    ],
    mirror: [
      "洗面台の鏡は、曇っている。",
      "手のひらで拭いて、読む。",
      "読んだあと、もう一度拭くと、文字が変わる。"
    ]
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);

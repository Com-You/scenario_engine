/*
 * 返却期限 - games/return-deadline.ja.js
 * ゲームコンテンツ定義。静的データのみを持ち、ロジックは持たない。
 *
 * 契約:
 * - UMD 風。ブラウザでは globalThis.RETURN_DEADLINE_GAME_PACKS["return-deadline"].ja、Node では module.exports。
 * - 配列の各要素は 1 段落。UI は要素ごとに改行して表示する。
 * - 台詞は「話者名: 本文」の形式（話者名は bible の表記に従う）。
 * - scenes / actions / endings は id をキーにしたオブジェクト。各値にも id を持つ。
 * - action.requires は次の AND:
 *   { flags: [真であること], notFlags: [偽であること], flagsMin: {flag: 最小値},
 *     items: [所持していること], workDone: [完了済みの業務], workDoneMin: 数,
 *     minCorrosion: 数, maxCorrosion: 数, clockFrom: 分, minLoop: 周回数 }
 * - action.effects:
 *   { setFlags: {}, addFlags: {}, addItems: [], removeItems: [], corrosion: 増減, work: "returns" 等 }
 * - action.puzzle がある行動は puzzles[id] を開始する。effects はパズル成功時にのみ適用される。
 * - consume: true の行動だけが時間（10分）を消費する。
 * - descVariants は [{ minCorrosion?, clockFrom?, flags?, flagsMin?, desc }] で、条件を満たす最後の要素を使う。
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["return-deadline"] = packs["return-deadline"] || {});

  var content = {};

  content.meta = {
    title: "返却期限",
    subtitle: "返さなければ、終わらない。",
    intro: [
      "2004年、冬。山あいの町の郊外に、その店はある。",
      "レンタルビデオ「返却期限」。姉が七年前まで働いていた店だ。",
      "私は今夜、初めての夜勤に入る。金欠のせいだ。それ以上の理由は、自分でもよく分かっていない。",
      "23:00。閉店の札が裏返り、駐車場の水銀灯だけが白く残る。",
      "返却ポストの投入口が、暗がりで口を開けている。",
      "「返却期限」――店の名前は、客への催促であり、従業員への警告でもある。",
      "中には、もう何かが返っている。"
    ],
    rules: {
      posted: [
        "一、テープは必ず巻き戻してから棚へ。巻き戻し中に映るものは客のものではない。",
        "二、予約電話は三コールで取る。四コール目は取らない。",
        "三、閉店後、四番カメラを見ない。トイレの鏡は掃除後、タオルを掛ける。",
        "四、延滞名簿の赤字は読まない。読んでも消さない。",
        "五、ポストに「手渡し」の客が来たら、目を合わせず奥から出す。"
      ],
      cautions: [
        "閉店後、正面のガラス扉は開けない。",
        "店内の電話は外へ繋がらない（下に鉛筆で「187だけ」と書き足されている）。",
        "深夜の来客に、名前を尋ねない。",
        "視聴ブースに長く居すぎない。",
        "気分が悪くなったら、ラジオか缶コーヒーで休む。"
      ]
    },
    characters: {
      chinatsu: { name: "千夏", full: "倉森 千夏", color: "#e7dcc6" },
      manager: { name: "店長", full: "大森 誠", color: "#b9a273" },
      midori: { name: "みどり", full: "近藤 みどり", color: "#8fa99b" },
      collector: { name: "回収人", full: "回収人", color: "#c9c4d6" },
      akari: { name: "灯", full: "倉森 灯", color: "#e0b39c" }
    },
    ui: {
      place: {
        parking: "駐車場",
        entrance: "玄関・返却ポスト",
        sales: "売り場",
        register: "レジ",
        booth: "視聴ブース",
        backroom: "バックヤード",
        toilet: "トイレ",
        basement: "地下保管庫",
        managerRoom: "店長室",
        incinerator: "焼却炉"
      },
      time: {
        label: "時刻",
        open: "23:00 閉店",
        closed: "閉店後",
        deadline: "返却期限 04:44"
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
  };

  content.scenes = {
    parking: {
      id: "parking",
      title: "駐車場",
      place: "水銀灯の下",
      desc: [
        "水銀灯の下に、白線の薄れた駐車場。",
        "車は二台。私の古い軽と、ナンバーの見えない黒いワゴン。",
        "店の看板は半分切れている。「返却期」までしか読めない。",
        "風が吹くたび、フェンスに絡んだビニール袋が鳴る。",
        "ゴミ置き場の奥に、焼却炉の煙突が突っ立っている。"
      ],
      descVariants: [
        {
          minCorrosion: 3,
          desc: [
            "水銀灯の下に、白線の薄れた駐車場。",
            "黒いワゴンの窓が、さっきより暗い。",
            "ガラスに、人影がひとつ映っている。私ではない。",
            "振り向いても、誰もいない。",
            "焼却炉の煙突だけが、空を指している。"
          ]
        }
      ],
      ambient: "遠くの国道を、トラックが一台通る。水銀灯が、じっ、と鳴る。",
      actions: ["clock_in", "inspect_wagon", "work_trash", "move_parking_entrance", "move_parking_incinerator"],
      exits: ["entrance", "incinerator"]
    },
    entrance: {
      id: "entrance",
      title: "玄関・返却ポスト",
      place: "自動ドアの前",
      desc: [
        "自動ドアの継ぎ目に、黄色いテープが一本。「開店まで、正面は閉めてあります」。",
        "その脇に返却ポスト。黒い投入口が、口を開けている。",
        "靴拭きマットは湿っている。誰も拭いていないのに。",
        "ガラスの外側に、ピンクのチラシが一枚。日付は七年前で、電話番号は全部同じ数字だ。",
        "ドアの横に非常口。押し棒の埃だけが、きれいに拭われている。"
      ],
      descVariants: [
        {
          clockFrom: 1440,
          desc: [
            "自動ドアの外は、暗い。黄色いテープが、風で少しめくれている。",
            "返却ポストの投入口から、かすかに光が漏れている。",
            "ピンクのチラシの電話番号が、さっきより一桁多い。",
            "非常口の押し棒に、手の跡がついている。",
            "私の手の大きさだ。"
          ]
        },
        {
          flags: ["f_exit"],
          desc: [
            "非常口の扉が、半分開いている。",
            "隙間から蛍光灯が漏れている。",
            "棚の並びが、見える。奥まで、ずっと。",
            "誰かが、ここから入ってきたのだろう。私のように。"
          ]
        }
      ],
      ambient: "自動ドアのモーターが、動いていないのに低く唸る。",
      actions: ["work_returns", "read_notice", "read_blank_paper", "handover_knock", "exit_emergency", "clock_out", "move_entrance_parking", "move_entrance_sales"],
      exits: ["parking", "sales"]
    },
    sales: {
      id: "sales",
      title: "売り場",
      place: "VHSの棚の間",
      desc: [
        "通路の両側に、VHSの背表紙。色褪せたタイトルは、蛍光灯の下ではどれも同じ色に見える。",
        "手書きのPOP。「新作入荷、未定です」。「恐怖コーナー、いちばん奥」。字は店長のものだ。",
        "天井のスピーカーから、演歌。歌詞だけが妙にはっきり聞こえる。",
        "突き当たりに視聴ブースが三つ。カーテンは、三つとも閉まっている。",
        "レジカウンターの向こうで、四分割モニターの明かりがちらついている。"
      ],
      descVariants: [
        {
          clockFrom: 1440,
          desc: [
            "閉店した売り場。蛍光灯は半分だけ点いている。",
            "演歌が、さっきと同じ歌詞を繰り返している。",
            "棚の前を、誰かが歩いた気がする。",
            "ブースのカーテンが三つ、三つとも閉まっている。",
            "モニターの明かりだけが、こちらを見ている。"
          ]
        },
        {
          minCorrosion: 3,
          desc: [
            "通路の両側に、VHSの背表紙。どれも同じ色で、同じタイトルに見える。",
            "手書きのPOPの文字が、少し違って見える。「恐怖コーナー、いちばん奥」の「奥」だけ、滲んでいる。",
            "演歌の歌詞が、私の名前を歌っている気がする。",
            "ブースのカーテンが、三つとも閉まっている。",
            "レジカウンターの向こうで、モニターが私を映している。"
          ]
        },
        {
          flags: ["f_shelf"],
          desc: [
            "棚の背ラベルが、全部私の名前だ。",
            "見渡す限り。",
            "手に取ったテープも、私の名前。",
            "棚の奥に、空いた隙間。ちょうど一本分。",
            "私は、そっと棚を離れた。"
          ]
        }
      ],
      ambient: "蛍光灯のハム音。スピーカーの演歌。時々、テープが空回りする音。",
      actions: ["work_rewind", "work_shelve", "read_pop", "listen_wired", "slip_sales_a", "slip_sales_b", "slip_sales_c", "shelf_search", "lights_out", "talk_midori", "give_tape_midori", "move_sales_entrance", "move_sales_register", "move_sales_booth", "move_sales_toilet"],
      exits: ["entrance", "register", "booth", "toilet"]
    },
    register: {
      id: "register",
      title: "レジ",
      place: "カウンターの内側",
      desc: [
        "バーコードリーダーの赤い線が、カウンターの上を滑っている。誰も持っていないのに。",
        "レジの横に、古い黒電話。ダイヤルの数字は「1」から「4」まで。",
        "台帳は分厚く、角が丸い。しおりの紐は赤い。",
        "ラジオは電源が入っていない。でも、時々ノイズが鳴る。",
        "レジの下に金庫。ダイヤルの目盛りだけ、錆びていない。"
      ],
      descVariants: [
        {
          flags: ["f_member"],
          desc: [
            "バーコードリーダーの赤い線が、カウンターの上を滑っている。",
            "黒電話の受話器が、ほんの少し浮いている。",
            "台帳は、187番のカードを挟んだまま開いている。",
            "ラジオから、ノイズが一瞬鳴った。私の声で「もしもし」と言った。",
            "金庫のダイヤルが、ひとつ回った。"
          ]
        },
        {
          minCorrosion: 4,
          desc: [
            "バーコードの赤い線が、床に落ちている。",
            "黒電話のダイヤルが、全部「4」に見える。",
            "台帳のページが、勝手にめくれる。",
            "金庫のダイヤルが、回っている。",
            "私は、この店から出られるのだろうか。"
          ]
        }
      ],
      ambient: "バーコードのピッという音が、誰も持たないスキャナから時々響く。",
      actions: ["work_register", "work_phone", "read_ledger", "identify_187", "radio", "open_safe", "call_187", "check_change", "slip_register", "move_register_sales", "move_register_backroom"],
      exits: ["sales", "backroom"]
    },
    booth: {
      id: "booth",
      title: "視聴ブース",
      place: "カーテンの内側",
      desc: [
        "三つのブース。小さなブラウン管と、赤いスポンジのヘッドホン。",
        "一番奥のブースだけ、椅子が引き出されている。",
        "床の埃の中に、カウンター表示器。0000 で止まっている。",
        "カーテンの隙間から、売り場の白い光が細く漏れている。",
        "ヘッドホンの片方から、小さい歌が聞こえる。有線の演歌と同じ歌だ。"
      ],
      descVariants: [
        {
          flagsMin: { f_tape: 2 },
          desc: [
            "三つのブース。奥のブラウン管だけ、青い光を残している。",
            "カウンター表示器は、さっきの数字を覚えている。",
            "ヘッドホンの歌が、少し近い。",
            "カーテンの外に、誰か立っている気配。開けると、誰もいない。",
            "演歌の歌詞が、二番に変わっている。"
          ]
        }
      ],
      ambient: "ブラウン管の走査音。カーテンの金具が、時々鳴る。",
      actions: ["play_tape", "check_curtains", "linger_booth", "mirror_booth_plain", "mirror_booth_deep", "move_booth_sales"],
      exits: ["sales"]
    },
    backroom: {
      id: "backroom",
      title: "バックヤード",
      place: "テープの山の前",
      desc: [
        "返却されたテープの山。紐で束ねたものと、束ねきれないもの。",
        "壁時計は電池が切れかけている。秒針が十二のところで止まりかけては動く。",
        "四分割モニターの台。カメラ1から4まで。隅に日付と時刻。",
        "折りたたみ机に、缶コーヒーが三本。一本は、まだ温かい。",
        "奥に二つの扉。店長室と、地下へ降りる扉。地下の扉には、小さいキーパッド。"
      ],
      descVariants: [
        {
          flagsMin: { f_cam: 1 },
          desc: [
            "テープの山が、さっきより少しだけ崩れている。",
            "モニターの四分割のうち、一番右下が砂を映している。",
            "壁時計の秒針が、止まった。しばらくして、また動いた。",
            "缶コーヒーが二本に減っている。飲んだ覚えはない。",
            "地下の扉のキーパッドが、かすかに光っている。"
          ]
        }
      ],
      ambient: "モニターの走査音。テープの紐が、時々きしむ。",
      actions: ["read_diary", "watch_camera", "rest_coffee", "slip_backroom_a", "slip_backroom_b", "hide_closet", "use_keypad", "move_backroom_register", "move_backroom_basement", "move_backroom_manager"],
      exits: ["register", "basement", "managerRoom"]
    },
    toilet: {
      id: "toilet",
      title: "トイレ",
      place: "鏡の前",
      desc: [
        "白い蛍光灯が一本だけ点いている。もう片方は切れている。",
        "洗面台の鏡は、拭き跡が渦を巻いている。",
        "タオル掛けは空。掲示の「掃除後、タオルを掛ける」は、誰も守っていない。",
        "奥の個室の扉に、手書きの札。表は「使用中」、裏は「空き」。",
        "鏡の下に、古いガラケー。充電器に挿さったまま、画面が明るい。"
      ],
      descVariants: [
        {
          flags: ["f_shelf"],
          desc: [
            "白い蛍光灯が一本だけ点いている。",
            "鏡の中の私が、まだ入り口に立っている。私はここにいるのに。",
            "タオル掛けに、濡れたタオルが掛けてある。誰が掛けたのか。",
            "個室の札が、両方とも「使用中」になっている。",
            "ガラケーの画面に、私の背中が映っている。"
          ]
        }
      ],
      ambient: "水道管の奥で、水滴が落ちる音。換気扇の低い唸り。",
      actions: ["mirror_toilet", "read_cubicle_sign", "save_point", "move_toilet_sales"],
      exits: ["sales"]
    },
    basement: {
      id: "basement",
      title: "地下保管庫",
      place: "零番棚の前",
      desc: [
        "階段を下りるたび、冷たい空気が一段ずつ濃くなる。",
        "棚はほとんど空。埃の跡だけが、ぎっしり残っている。",
        "奥に、返却されないテープの山。紐は一本ずつ、丁寧に結ばれている。",
        "一番奥に、番号のない棚がひとつ。",
        "裸電球が揺れている。風が来るはずのない地下で。"
      ],
      descVariants: [
        {
          flags: ["f_box"],
          desc: [
            "段ボール箱が開いている。制服が畳まれたまま、少しだけずれている。",
            "零番棚の前の埃に、足跡がついている。私のものより、少し小さい。",
            "テープの山の紐が、一本だけほどけている。",
            "裸電球が揺れている。今度は、はっきりと止まった。",
            "階段の上に、誰かが立っている気配。"
          ]
        }
      ],
      ambient: "換気の止まった地下。裸電球のジジ、という音。",
      actions: ["examine_mound", "shelf_zero", "listen_stairs", "open_box", "find_sister_tape", "return_sister_tape", "take_sister_tape", "meet_collector", "give_manager", "move_basement_backroom"],
      exits: ["backroom"]
    },
    managerRoom: {
      id: "managerRoom",
      title: "店長室",
      place: "事務机の前",
      desc: [
        "事務机、灰皿、書類の山。窓はない。",
        "壁に延滞名簿。ページが増えるたび、上から重ねられたらしい。",
        "机の上の写真立て。店の前で、若い店長と制服の女性。顔が日焼けで白く飛んでいる。",
        "電話の子機。留守番電話のランプが、点いたり消えたりしている。",
        "灰皿の吸い殻は、どれも同じ長さで折れている。"
      ],
      descVariants: [
        {
          flags: ["f_receipt"],
          desc: [
            "事務机、灰皿、書類の山。窓はない。",
            "名簿の一番上のページが、めくれている。私の名前が見える。",
            "写真立てのガラスに、指の跡。私の指だ。",
            "留守番電話のランプが、点きっぱなしになっている。",
            "灰皿の吸い殻が、一本増えている。"
          ]
        }
      ],
      ambient: "換気扇の音。電話の子機が、時々カチリと鳴る。",
      actions: ["read_roster", "read_receipt", "talk_manager", "look_photo", "read_payroll", "slip_manager", "move_manager_backroom"],
      exits: ["backroom"]
    },
    incinerator: {
      id: "incinerator",
      title: "焼却炉",
      place: "コンクリートの小屋",
      desc: [
        "駐車場の隅、コンクリートの小屋。煙突だけが空へ向かっている。",
        "焚き口に南京錠。鎖は錆びて、赤い。",
        "足元に灰。灰の中に、溶けかけたテープのリール。",
        "扉の内側に、チョークの数字。数えると、七つ。",
        "煙の匂いがしない。炉は、とっくに冷えている。"
      ],
      descVariants: [
        {
          flags: ["f_burn"],
          desc: [
            "焚き口が半分開いている。",
            "灰が、さっきより白い。",
            "テープのリールが、ひとつ増えている。",
            "チョークの数字が、八つになっている。",
            "炉の中から、かすかに巻き戻しの音。"
          ]
        }
      ],
      ambient: "風が煙突を抜ける音。灰が、乾いた音で動く。",
      actions: ["burn_tape", "count_chalk", "move_incinerator_parking"],
      exits: ["parking"]
    }
  };

  content.actions = {
    clock_in: {
      id: "clock_in",
      label: "出勤する",
      scene: "parking",
      goto: "entrance",
      oneTime: true,
      consume: false,
      text: [
        "店の正面まで歩く。足元に、返却されたばかりのテープが一本落ちている。",
        "拾うと、ケースは温かかった。",
        "千夏: ……落とし物？",
        "ポストの横に置いて、私は店内へ回る。",
        "自動ドアは開かない。横のくぐり戸が、ひとりでに開いた。"
      ]
    },
    work_returns: {
      id: "work_returns",
      label: "返却処理",
      scene: "entrance",
      oneTime: true,
      consume: true,
      effects: { work: "returns", addItems: ["テープ#0"] },
      text: [
        "ポストの投入口に手を入れると、プラケースが立てに詰まっていた。",
        "一本、一本、バーコードを読む。ピッ、ピッ、ピッ。",
        "最後の一本は、バーコードがなかった。背ラベルもない。ケースの透明な窓に、指の脂の跡だけ。",
        "返却日を記録する欄に、今日の日付と、なぜか七年前の日付が重なって見えた。",
        "千夏: ……これ、誰の？",
        "投入口の奥は、暗いままだった。"
      ]
    },
    work_rewind: {
      id: "work_rewind",
      label: "テープを巻き戻す",
      scene: "sales",
      oneTime: true,
      consume: true,
      effects: { work: "rewind" },
      text: [
        "カウンターの巻き戻し機に、返却テープを差し込む。",
        "キリキリ、とモーターが回る。",
        "早送りの窓に、青い画面が流れる。途中で、女が立っていた。",
        "私が停止ボタンに触れる前に、女は画面の奥へ歩いて消えた。",
        "千夏: ……客のものは、見ない。",
        "掲示のルールを声に出して読んだ。声が、少し震えた。"
      ]
    },
    work_shelve: {
      id: "work_shelve",
      label: "テープを棚に戻す",
      scene: "sales",
      oneTime: true,
      consume: true,
      effects: { work: "shelve" },
      text: [
        "テープを棚に戻す。背表紙の順番は、数字ではなく記号で決まっている。",
        "一冊、また一冊。同じタイトルのケースが、なぜか三本。",
        "棚の突き当たりに、空いた隙間。ちょうど一本分。",
        "千夏: ……ここに、何が入っていたんだろう。",
        "手書きのPOPがある。「もどしたテープは、もう一度だけ確認してください」。",
        "確認した。背ラベルが、全部こちらを向いていた。"
      ]
    },
    work_register: {
      id: "work_register",
      label: "レジを締める",
      scene: "register",
      oneTime: true,
      consume: true,
      effects: { work: "register" },
      text: [
        "レジを締める。売上は、思ったより多い。深夜まで開けていたはずはないのに。",
        "一万円札の束をゴムで留める。札の香りが、古い図書館みたいだ。",
        "釣り銭入れの底に、見覚えのない硬貨。年号が、まだ来ていない。",
        "店長: お、助かるねえ。金庫は、開けていいですからね。",
        "千夏: 金庫の暗証は？",
        "店長: 締めが終わったら、分かりますよ。"
      ]
    },
    work_trash: {
      id: "work_trash",
      label: "ゴミを出す",
      scene: "parking",
      oneTime: true,
      consume: true,
      effects: { work: "trash" },
      text: [
        "ゴミ袋を二つ、持ち上げる。中身は軽い。軽すぎる。",
        "袋の口から、テープのリールが半分覗いている。",
        "焼却炉の前を通る。炉は冷えている。灰だけが、風に少し動いた。",
        "袋を置いて戻ると、黒いワゴンの窓が、少しだけ開いていた。"
      ]
    },
    work_phone: {
      id: "work_phone",
      label: "予約電話を取る",
      scene: "register",
      oneTime: true,
      consume: true,
      effects: { work: "phone" },
      text: [
        "電話が鳴る。一コール、二コール。",
        "黒電話に手を伸ばす。三コール目で受話器を取る。",
        "千夏: はい、返却期限です。",
        "受話器の向こうは、無音。砂のような、遠い音。",
        "千夏: ……お客様？",
        "四コール目が鳴った。取らなかったのに、受話器の中から私の声がした。「もしもし」"
      ]
    }
  };

  Object.assign(content.actions, {
    move_parking_entrance: {
      id: "move_parking_entrance",
      label: "店の正面へ",
      scene: "parking",
      goto: "entrance",
      consume: false,
      text: ["店の正面へ回る。水銀灯が、背中でじっと鳴った。", "黒いワゴンの窓が、こちらの動きに合わせて揺れた気がした。"]
    },
    move_parking_incinerator: {
      id: "move_parking_incinerator",
      label: "焼却炉へ",
      scene: "parking",
      goto: "incinerator",
      consume: false,
      text: ["焼却炉へ向かう。煙突には、煙が無い。"]
    },
    move_entrance_parking: {
      id: "move_entrance_parking",
      label: "駐車場へ",
      scene: "entrance",
      goto: "parking",
      consume: false,
      text: ["駐車場へ戻る。黒いワゴンは、まだエンジンを切ったままだ。"]
    },
    move_entrance_sales: {
      id: "move_entrance_sales",
      label: "店内へ",
      scene: "entrance",
      goto: "sales",
      consume: false,
      text: ["くぐり戸を抜けて、店内へ。", "蛍光灯が一つ、遅れて点いた。"]
    },
    move_sales_entrance: {
      id: "move_sales_entrance",
      label: "玄関へ",
      scene: "sales",
      goto: "entrance",
      consume: false,
      text: ["玄関へ戻る。ポストの投入口が、さっきより少しだけ開いて見える。"]
    },
    move_sales_register: {
      id: "move_sales_register",
      label: "レジへ",
      scene: "sales",
      goto: "register",
      consume: false,
      text: ["レジカウンターへ。バーコードの赤い線が、私の指を横切った。"]
    },
    move_sales_booth: {
      id: "move_sales_booth",
      label: "視聴ブースへ",
      scene: "sales",
      goto: "booth",
      consume: false,
      text: ["ブースへ。三つのカーテンが、三つとも閉まっている。", "奥のブースから、カーテンの金具が鳴る。"]
    },
    move_sales_toilet: {
      id: "move_sales_toilet",
      label: "トイレへ",
      scene: "sales",
      goto: "toilet",
      consume: false,
      text: ["トイレへ。白い光が、床に四角く落ちている。", "鏡の光が、通路の端まで届いている。"]
    },
    move_register_sales: {
      id: "move_register_sales",
      label: "売り場へ",
      scene: "register",
      goto: "sales",
      consume: false,
      text: ["売り場へ出る。演歌が、さっきと違う歌詞を歌っている。"]
    },
    move_register_backroom: {
      id: "move_register_backroom",
      label: "バックヤードへ",
      scene: "register",
      goto: "backroom",
      consume: false,
      text: ["レジ裏のカーテンをくぐる。バックヤードは、少しだけ暖かい。", "壁時計の秒針が、私を見て止まった。"]
    },
    move_booth_sales: {
      id: "move_booth_sales",
      label: "売り場へ戻る",
      scene: "booth",
      goto: "sales",
      consume: false,
      text: ["ブースを出る。カーテンが、私の背中で閉まった。"]
    },
    move_backroom_register: {
      id: "move_backroom_register",
      label: "レジへ",
      scene: "backroom",
      goto: "register",
      consume: false,
      text: ["レジへ戻る。黒電話の受話器が、ほんの少し浮いていた。"]
    },
    move_backroom_basement: {
      id: "move_backroom_basement",
      label: "地下へ",
      scene: "backroom",
      goto: "basement",
      consume: false,
      requires: { flags: ["f_pin"] },
      text: ["地下の扉を開け、階段を下りる。", "一段ごとに、冷たい空気が濃くなる。"]
    },
    move_backroom_manager: {
      id: "move_backroom_manager",
      label: "店長室へ",
      scene: "backroom",
      goto: "managerRoom",
      consume: false,
      requires: { items: ["店長室鍵"] },
      text: ["店長室の扉を、鍵で開ける。", "中から、缶コーヒーと古い煙草の匂い。", "名簿のページが、扉の隙間から見えた。"]
    },
    move_basement_backroom: {
      id: "move_basement_backroom",
      label: "地上へ戻る",
      scene: "basement",
      goto: "backroom",
      consume: false,
      text: ["階段を上る。背中に見られている感じが、ついてくる。", "足音を一つ増やさないように、そっと上る。"]
    },
    move_manager_backroom: {
      id: "move_manager_backroom",
      label: "バックヤードへ",
      scene: "managerRoom",
      goto: "backroom",
      consume: false,
      text: ["店長室を出る。扉の鍵を、二度回した。"]
    },
    move_toilet_sales: {
      id: "move_toilet_sales",
      label: "売り場へ",
      scene: "toilet",
      goto: "sales",
      consume: false,
      text: ["手を洗って、売り場へ戻る。鏡を見ないで済ませた。"]
    },
    move_incinerator_parking: {
      id: "move_incinerator_parking",
      label: "駐車場へ",
      scene: "incinerator",
      goto: "parking",
      consume: false,
      text: ["駐車場へ戻る。水銀灯が、少しだけ暗くなった気がする。"]
    }
  });

  Object.assign(content.actions, {
    read_notice: {
      id: "read_notice",
      label: "貼り紙を読む",
      scene: "entrance",
      consume: false,
      text: [
        "貼り紙を読む。古いものから順に、黄色くなっている。",
        "一番上に、店のルール。五か条。",
        "その下に、鉛筆で小さく。「よるの ひとは、よばれなくても くる」。",
        "千夏: ……誰が書いたんだろう。",
        "字は、少しだけ私の字に似ていた。"
      ]
    },
    read_blank_paper: {
      id: "read_blank_paper",
      label: "白い貼り紙を見る",
      scene: "entrance",
      consume: false,
      text: [
        "三枚目の貼り紙は、真っ白だった。",
        "近づくと、光の加減で文字が浮かぶ。消された跡だ。",
        "読めたのは、最後の一行だけ。「それでも、返してください」。",
        "千夏: ……返すって、何を。"
      ]
    },
    exit_emergency: {
      id: "exit_emergency",
      label: "非常口を開ける",
      scene: "entrance",
      consume: false,
      oneTime: true,
      effects: { setFlags: { f_exit: true } },
      text: [
        "非常口の押し棒を押す。グン、と重い音。",
        "扉は半分まで開いて、止まった。",
        "外は、暗い駐車場のはずだった。",
        "隙間から見えたのは、延々と続く棚。テープの背表紙が、どこまでも続いている。",
        "千夏: ……ここ、外じゃない。",
        "扉を閉めた。閉めたのに、鍵の音が聞こえた。"
      ]
    },
    clock_out: {
      id: "clock_out",
      label: "退勤する",
      scene: "entrance",
      consume: false,
      requires: { workDoneMin: 6 },
      effects: { setFlags: { f_clockout: true } },
      text: [
        "六つの業務を、全部終えた。時刻は、まだしれている。",
        "千夏: お疲れさまでした。上がります。",
        "誰もいない店内に、私の声だけ。",
        "タイムカードを押す。機械の出勤印は、なぜか「返却」だった。",
        "自動ドアが、開く。",
        "外は、駐車場ではなく棚だった。"
      ]
    },
    slip_sales_a: {
      id: "slip_sales_a",
      label: "予約票を探す（新作棚の裏）",
      scene: "sales",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "新作棚の裏に、ピンクの紙が一枚。",
        "予約票だ。インクが青くかすれている。",
        "会員番号は 0112。名前は小宮千鶴。電話番号が手書きで書き足されている。",
        "千夏: ……こんなところに、どうして。",
        "裏面に、店長の字で「保管」とだけ書いてある。"
      ]
    },
    slip_sales_b: {
      id: "slip_sales_b",
      label: "予約票を探す（恐怖コーナー）",
      scene: "sales",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "恐怖コーナーのPOPの裏に、二枚目。",
        "会員番号は 01??。滲んで、最後の二桁が読めない。",
        "名前は「近藤」。作品名は「無題」。予約日は、今日。",
        "電話番号だけが、はっきり書いてある。 0266-47-1870。",
        "千夏: 187……？"
      ]
    },
    slip_sales_c: {
      id: "slip_sales_c",
      label: "予約票を探す（延滞箱）",
      scene: "sales",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "レジ脇の「延滞」箱の底。",
        "三枚目は、ラミネートされて戻ってきた予約票だった。",
        "会員番号 0163。田所一平。",
        "予約作品は「沼」。返却期限の欄に、七年前の日付。",
        "千夏: ……これ、ずっと延滞してる？"
      ]
    }
  });

  Object.assign(content.actions, {
    shelf_search: {
      id: "shelf_search",
      label: "棚を端から確認する",
      scene: "sales",
      oneTime: true,
      consume: false,
      requires: { clockFrom: 1440 },
      effects: { setFlags: { f_shelf: true } },
      text: [
        "棚を端から確認する。背表紙の順番が、だんだん変わっていく。",
        "一冊、手に取る。背ラベルは自分の名前だった。",
        "「倉森千夏」。",
        "隣も、隣も、同じ。棚のテープが、全部私の名前になっている。",
        "千夏: ……違う。私は、ここに置かれた覚えはない。",
        "でも、ラベルは丁寧に貼られていた。指で貼ったような、ねじれもなく。"
      ]
    },
    lights_out: {
      id: "lights_out",
      label: "消灯の気配を確かめる",
      scene: "sales",
      oneTime: true,
      consume: false,
      requires: { clockFrom: 1440 },
      effects: { corrosion: 1 },
      text: [
        "蛍光灯が、一本ずつ落ちる。",
        "パン、パン、パン。",
        "売り場の奥から順に、暗くなる。",
        "最後に残ったのは、私の真上の一本。",
        "それも、消えた。",
        "暗闇の中で、テープが棚から抜かれる音がした。私の手は、まだ何も触っていない。"
      ]
    },
    talk_midori: {
      id: "talk_midori",
      label: "早送りの女に話しかける",
      scene: "sales",
      oneTime: true,
      consume: false,
      text: [
        "早送りの女――みどりさんは、恐怖コーナーの前に立っていた。手に一本のテープ。早送りしたのか、巻き戻っていない。",
        "みどり: ……あなた、灯さんの妹さん？",
        "千夏: 姉を知ってるんですか。",
        "みどり: 知ってるも何も。私の息子を、返してもらってないだけ。",
        "みどり: 返して、って顔ね。あの子、会員の名簿に載ってる。黒い字で。",
        "みどりさんは、私の返事を待たずに売り場の奥へ歩いていった。早送りみたいに、少しも揺れずに。"
      ]
    },
    give_tape_midori: {
      id: "give_tape_midori",
      label: "無題のテープを渡す",
      scene: "sales",
      oneTime: true,
      consume: false,
      requires: { items: ["テープ#0"] },
      effects: { setFlags: { f_gave_midori: true }, removeItems: ["テープ#0"] },
      text: [
        "みどりさんに、無題のテープを差し出す。千夏: これ、返さないといけないのかもしれません。私には、分かりません。",
        "みどり: ……いいの？",
        "千夏: 私より、あなたのほうが、返すものを知ってる。",
        "みどりさんは、しばらくテープを見ていた。それから、両手で受け取った。",
        "みどり: ありがとう。……これで、あの子に会える。",
        "彼女は返却ポストへ歩いていった。戻ってこなかった。"
      ]
    },
    read_ledger: {
      id: "read_ledger",
      label: "会員台帳を読む",
      scene: "register",
      consume: false,
      text: [
        "台帳を開く。会員カードが、リングに通されている。",
        "一枚ずつめくる。名前、住所、電話番号、延滞の欄。",
        "カードは、どれも同じ手で書かれている。店長の字だ。",
        "一枚だけ、赤いしみの付いたカード。会員番号 187。",
        "電話番号の欄が、墨で塗り潰されている。",
        "千夏: ……消してある、のか。"
      ]
    },
    identify_187: {
      id: "identify_187",
      label: "予約票と台帳を照合する",
      scene: "register",
      oneTime: true,
      consume: false,
      requires: { flagsMin: { f_slips: 7 } },
      puzzle: "p2",
      effects: { setFlags: { f_member: true } },
      text: [
        "七枚の予約票をカウンターに並べる。台帳のカードを、一枚ずつ重ねる。",
        "六枚は、番号も電話番号も一致した。",
        "残った一枚。番号は滲んで、最後の二桁しか読めない。",
        "台帳で「近藤」は一人だけ。会員187。電話番号の欄は、墨で消されている。",
        "予約票の手書きの番号が、その消された欄を埋める唯一の数字だ。",
        "千夏: 187番……近藤翔太。みどりさんの、息子さん。"
      ]
    },
    radio: {
      id: "radio",
      label: "ラジオをつける",
      scene: "register",
      oneTime: true,
      consume: false,
      effects: { corrosion: -1 },
      text: [
        "ラジオのツマミを回す。",
        "ザー、とノイズ。それから、有線と同じ演歌。",
        "少しだけ、胸のざらつきが引いた気がする。"
      ]
    },
    open_safe: {
      id: "open_safe",
      label: "金庫を開ける",
      scene: "register",
      oneTime: true,
      consume: false,
      requires: { workDone: ["register"] },
      effects: { addItems: ["店長室鍵"] },
      text: [
        "金庫のダイヤル。締めの数字は、レジの釣り銭から逆算した。",
        "カチリ。扉が開く。",
        "中には、細長い鍵。木の札が付いている。「店長室」。",
        "鍵の下に、古い名簿の切れ端。私の名前の行だけ、切り取られている。",
        "千夏: ……どうして、私の行だけ。"
      ]
    },
    call_187: {
      id: "call_187",
      label: "187番へ電話する",
      scene: "register",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_member"] },
      effects: { setFlags: { f_phone: true } },
      text: [
        "黒電話のダイヤルを回す。0-2-6-6……数字は、指が覚えていた。呼び出し音が、一度鳴る。二度。",
        "三コール目で、留守番電話が繋がった。",
        "機械の声が言った。「メッセージが入っています」",
        "再生された声は、私だった。",
        "スピーカーから、私の声。「もしもし。……暗証は、いつもの日付でいい」",
        "ピー、とテープが終わる。"
      ]
    },
    slip_register: {
      id: "slip_register",
      label: "予約票を探す（台帳のしおり）",
      scene: "register",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "台帳のしおりの奥に、四枚目。",
        "会員番号 0031。三上弘。",
        "電話番号が、台帳のカードと同じ。",
        "千夏: ……まずは、この人が本物だ。"
      ]
    }
  });

  Object.assign(content.actions, {
    play_tape: {
      id: "play_tape",
      label: "無題のテープを再生する",
      scene: "booth",
      consume: true,
      requires: { items: ["テープ#0"] },
      puzzle: "p1",
      effects: { addFlags: { f_tape: 1 } },
      text: [
        "無題のテープを、カウンター付きのデッキに入れる。",
        "ヘッドホンを半分だけかける。",
        "再生。青い画面。ノイズ。",
        "カウンターが、0000 から進み始める。",
        "早送りと巻き戻しで、値を合わせろ。……誰に言われたわけでもないのに、そうするべきだと分かっていた。"
      ]
    },
    linger_booth: {
      id: "linger_booth",
      label: "しばらく座っている",
      scene: "booth",
      consume: false,
      effects: { corrosion: 1 },
      text: [
        "椅子に深く座る。",
        "ヘッドホンの中の演歌が、だんだん近くなる。",
        "歌っているのは、女みたいな声だった。",
        "気づくと、私は画面を見ていた。自分の背中が映っている。",
        "振り向く。誰もいない。",
        "画面の中の背中は、まだ座っている。"
      ]
    },
    mirror_booth_plain: {
      id: "mirror_booth_plain",
      label: "鏡を見る",
      scene: "booth",
      consume: false,
      requires: { notFlags: ["f_shelf"] },
      effects: { corrosion: 1 },
      text: [
        "ブースの奥に小さな鏡。化粧直し用の、曇った鏡。",
        "映った私は、少しだけ遅れて瞬きした。",
        "鏡の私が、先に目を逸らした。",
        "千夏: ……疲れてるんだ。"
      ]
    },
    mirror_booth_deep: {
      id: "mirror_booth_deep",
      label: "鏡を見る（背ラベルが全部自分の名前）",
      scene: "booth",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_shelf"], flagsMin: { f_tape: 2 } },
      effects: { setFlags: { f_mirror_name: true } },
      text: [
        "鏡を見る。",
        "棚の背ラベルが、全部私の名前だ。鏡の中の棚も、同じ。",
        "映っている私は、制服を着ていない。七年前の、私の服。",
        "鏡の向こうで、誰かがカウンターの数を数えている。「三、二、一」",
        "数え終わる前に、私は目を閉じた。",
        "まぶたの裏で、テープが巻き戻る音がした。"
      ]
    },
    mirror_toilet: {
      id: "mirror_toilet",
      label: "鏡を見る",
      scene: "toilet",
      consume: false,
      text: [
        "鏡を見る。",
        "曇った鏡に、指で円を書く。",
        "映った私は、口を動かしている。歌の真似をしているのか、数えているのか。",
        "蛇口をひねる。赤い水が出て、すぐ透明になった。",
        "タオルはない。掲示は無視されている。",
        "私は、鏡にタオルを掛けた。掛けてから、なぜそうしたのか思い出した。掲示にそう書いてあったからだ。"
      ]
    },
    save_point: {
      id: "save_point",
      label: "ガラケーを開く",
      scene: "toilet",
      consume: false,
      text: [
        "洗面台に置かれたガラケー。充電器に挿さったまま、画面が明るい。",
        "画面に「セーブ」とある。触れると、ボタンがひとつ。",
        "千夏: ……こんなところで。",
        "保存されるのは、私の何だろう。時間か、記憶か。",
        "ボタンを押すと、小さく「ピ」と鳴った。"
      ]
    }
  });

  Object.assign(content.actions, {
    read_diary: {
      id: "read_diary",
      label: "業務日誌を読む",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_diary: true } },
      text: [
        "デスクの引き出しに、業務日誌。めくる。返却数、客数、天気。店長の字。",
        "七年前のページで、手が止まる。",
        "「三月三日。灯さん、退勤。返却ポストに、手渡しの客。奥から出す。名前は見ない」",
        "その下に、別の筆跡で一行。「三月三日。0333。忘れないで」",
        "千夏: ……三月三日。",
        "日誌は、それから何枚か白紙だった。"
      ]
    },
    watch_camera: {
      id: "watch_camera",
      label: "四分割モニターを見る",
      scene: "backroom",
      consume: true,
      requires: { clockFrom: 1440 },
      puzzle: "p3",
      effects: { addFlags: { f_cam: 1 } },
      text: [
        "四分割モニターの前に立つ。",
        "カメラ1は駐車場。2はレジ。3は売り場。4は……通路。",
        "画面の隅の日付は、2004/12/20。今日は21日だ。",
        "操作ボタンは、古いVHS式。早送りのボタンを押す。"
      ]
    },
    rest_coffee: {
      id: "rest_coffee",
      label: "缶コーヒーを飲む",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { corrosion: -1 },
      text: [
        "缶コーヒーを一本、開ける。",
        "温かい。さっき触ったときより、ずっと。",
        "一口飲む。甘い。コンビニの味だ。",
        "机の上に、空き缶が一本増えた。私は、まだ飲みきっていない。"
      ]
    },
    slip_backroom_a: {
      id: "slip_backroom_a",
      label: "予約票を探す（テープの束）",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "返却テープの束の紐をほどくと、五枚目。",
        "会員番号 0058。里見さつき。",
        "作品は「呪いのビデオ」。予約した日が、私の誕生日と同じ。",
        "千夏: ……偶然だ。"
      ]
    },
    slip_backroom_b: {
      id: "slip_backroom_b",
      label: "予約票を探す（モニター台の裏）",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "モニター台の裏、埃の溜まった隙間。",
        "六枚目。会員番号 0077。遠山修。",
        "ボールペンの力が強くて、紙が破れている。",
        "裏に走り書き。「早く返さないと」。"
      ]
    },
    hide_closet: {
      id: "hide_closet",
      label: "ロッカーに隠れる",
      scene: "backroom",
      oneTime: true,
      consume: false,
      requires: { clockFrom: 1440 },
      effects: { setFlags: { f_hide: true } },
      text: [
        "掃除道具の入ったロッカーに、体を詰める。",
        "バケツを倒さないように、膝を抱える。",
        "外で、足音。丁寧に、床を踏む音。",
        "回収人: 「お客様。返却のお時間です」",
        "声は、扉のすぐ前で止まった。",
        "私は、息を止めた。"
      ]
    },
    use_keypad: {
      id: "use_keypad",
      label: "地下扉のキーパッドを操作する",
      scene: "backroom",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_phone"] },
      puzzle: "p4",
      effects: { setFlags: { f_pin: true } },
      text: [
        "地下の扉のキーパッド。四桁。",
        "濡れた指で、番号を押す。",
        "ピ。ピ。ピ。ピ。"
      ]
    }
  });

  Object.assign(content.actions, {
    examine_mound: {
      id: "examine_mound",
      label: "テープの山を見る",
      scene: "basement",
      consume: false,
      text: [
        "返却されないテープの山。",
        "紐は解かない。掲示に、読まない、消さない、と書いてあったのを思い出す。",
        "でも、背ラベルは見えた。",
        "どれも同じ名前だった。",
        "「倉森 灯」",
        "千夏: ……姉さんの名前が、どうして。"
      ]
    },
    shelf_zero: {
      id: "shelf_zero",
      label: "零番棚を見る",
      scene: "basement",
      consume: false,
      text: [
        "番号のない棚。",
        "棚板に、うっすらと丸い跡。何かが長く置かれていた跡だ。",
        "一冊だけ残っている。背ラベルに「零」。",
        "手に取ると、ケースは空だった。テープだけが、抜かれている。",
        "千夏: ……返ってきたのに、中身がない。",
        "ケースの窓に、指の脂の跡。私の指紋と同じ形だった。"
      ]
    },
    open_box: {
      id: "open_box",
      label: "段ボール箱を開ける",
      scene: "basement",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_box: true } },
      text: [
        "棚の下に、段ボール箱。潰れて、テープで補修されている。",
        "側面に、油性ペンで「延滞品 倉森灯」。",
        "開ける。制服が畳んである。灰皿の匂い。半分巻かれたテープ一本。",
        "制服のポケットに、店の鍵と、写真。",
        "写真には、七年前の私と姉さん。二人とも笑っていない。",
        "千夏: ……私、この写真、覚えてない。"
      ]
    },
    find_sister_tape: {
      id: "find_sister_tape",
      label: "箱の底のテープを取る",
      scene: "basement",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_box"] },
      effects: { addItems: ["姉のテープ"] },
      text: [
        "箱の底に、テープが一本。",
        "背ラベルはない。ケースの窓に、姉さんの字で小さく「返さないで」。",
        "裏に、カウンターの数値が書かれている。 04:44。",
        "千夏: ……見たんだ。姉さんも、これを見たんだ。",
        "私はテープをケースに入れた。手が、少し震えていた。"
      ]
    },
    return_sister_tape: {
      id: "return_sister_tape",
      label: "姉のテープを棚に返す",
      scene: "basement",
      oneTime: true,
      consume: false,
      requires: { items: ["姉のテープ"] },
      effects: { setFlags: { f_sister_returned: true }, removeItems: ["姉のテープ"] },
      text: [
        "零番の棚に、姉さんのテープを戻す。",
        "背ラベルを、表向きに。",
        "「返却」の印を押す。ピ、と音がした。",
        "棚の奥で、誰かが息を吐いた。",
        "千夏: ……おやすみ、姉さん。"
      ]
    },
    take_sister_tape: {
      id: "take_sister_tape",
      label: "姉のテープを持ち出す",
      scene: "basement",
      oneTime: true,
      consume: false,
      requires: { items: ["姉のテープ"], minLoop: 3 },
      text: [
        "テープを持って、階段へ向かう。",
        "名簿の私の行は、消さない。赤字のまま残す。",
        "千夏: 返さない。借りるんだ。",
        "背中で、棚がきしんだ。",
        "でも、何も追ってこなかった。"
      ]
    },
    meet_collector: {
      id: "meet_collector",
      label: "気配のほうを振り返る",
      scene: "basement",
      oneTime: true,
      consume: false,
      text: [
        "裸電球が、揺れを止める。階段の上に、誰か立っていた。",
        "回収人: 「お客様。返却期限のお知らせです」 丁寧な営業口調。顔は、暗がりで見えない。",
        "回収人: 「本日23:59。延長は一度だけ、無料で承っております」",
        "千夏: ……あなたは、誰。",
        "回収人: 「回収を担当しております」",
        "彼はモニターには映らない。ここにカメラはないけれど、そうだと分かった。"
      ]
    },
    give_manager: {
      id: "give_manager",
      label: "店長を回収人に引き渡す",
      scene: "basement",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_manager_given: true } },
      text: [
        "店長が、階段を下りてくる。缶コーヒーを持ったまま。店長: もう、こんなところまで。困りますねえ。",
        "千夏: 名簿に、私の名前があった。",
        "店長: ……そうでしょうね。灯さんのときも、そうでした。",
        "千夏: 姉さんを、返したんですか。",
        "店長: 返したんです。だから、店は続いている。",
        "回収人: 「代わりの方を、お預かりします」 私は一歩下がった。店長は前に出た。店長: ああ、もう。仕方ないですねえ。"
      ]
    }
  });

  Object.assign(content.actions, {
    read_roster: {
      id: "read_roster",
      label: "延滞名簿を読む",
      scene: "managerRoom",
      consume: false,
      text: [
        "延滞名簿。ページが重なって、壁が分厚くなっている。一番上のページ。赤字が並んでいる。",
        "「近藤翔太 本日23:59」",
        "その下に、もう一行。「倉森千夏 本日23:59」",
        "千夏: ……私の名前。",
        "名簿は、まだ下へ続いている。見ないほうがいい。でも、最後の行だけ、見えてしまった。",
        "「大森誠 期限なし」"
      ]
    },
    read_receipt: {
      id: "read_receipt",
      label: "机の上のレシートを見る",
      scene: "managerRoom",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_receipt: true } },
      text: [
        "机の上のレシート。日付は、七年前。",
        "品名欄に、「返却 一名」とある。",
        "金額は、0円。",
        "裏に、店長の字。「受け取りました」",
        "千夏: ……これは、姉さんのだ。"
      ]
    },
    talk_manager: {
      id: "talk_manager",
      label: "店長に話しかける",
      scene: "managerRoom",
      oneTime: true,
      consume: false,
      text: [
        "店長は、椅子に座ったまま、こちらを見ない。店長: 灯さんは、いい子でしたよ。真面目で、丁寧で。",
        "千夏: 姉さんを、返したんですか。……私の名前が、延滞名簿にあった。",
        "店長: 返却期限は、誰にでもあるんです。私にも、あなたにも。ええ、七年前から、ずっと。",
        "千夏: 七年前……私は、何を返したんですか。",
        "店長: それは、私が言うことじゃない。店が、覚えています。",
        "店長は、缶コーヒーを置いた。プルタブが、もう開いていた。"
      ]
    },
    look_photo: {
      id: "look_photo",
      label: "写真立てを見る",
      scene: "managerRoom",
      consume: false,
      text: [
        "写真立て。店の前で、若い店長と、制服の女性。",
        "女性は、姉さんだ。",
        "二人の後ろに、もう一人映っている。小さな女の子。私だ。",
        "私の顔だけが、白く飛んでいる。",
        "日焼けのせいじゃない。その部分だけ、丁寧に擦ってある。"
      ]
    },
    slip_manager: {
      id: "slip_manager",
      label: "予約票を探す（書類の山）",
      scene: "managerRoom",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "店長室の書類の山から、七枚目。",
        "会員番号 0149。大森美和子。",
        "……店長と同じ苗字だ。",
        "備考欄に、店長の字で「家族。優先」とある。",
        "千夏: 店長の……奥さん？"
      ]
    },
    burn_tape: {
      id: "burn_tape",
      label: "焼却炉の錠を開ける",
      scene: "incinerator",
      oneTime: true,
      consume: true,
      requires: { flagsMin: { f_slips: 7 } },
      effects: { setFlags: { f_burn: true } },
      text: [
        "南京錠に、予約票を一枚ずつ挟む。七枚で、鍵が開いた。",
        "焚き口を開ける。灰の匂いが、ぶわりと来る。",
        "無題のテープを放り込む。火は、出なかった。",
        "代わりに、テープが自分で巻き戻り始めた。キリキリ、キリキリ。",
        "灰の中から、誰かの声。「返さないで」",
        "私は焚き口を閉めた。"
      ]
    }
  });

  Object.assign(content.actions, {
    inspect_wagon: {
      id: "inspect_wagon",
      label: "黒いワゴンを見る",
      scene: "parking",
      consume: false,
      text: [
        "黒いワゴンに近づく。ナンバープレートは、泥で塗られている。",
        "ガラスに手をかざす。冷たい。エンジンは切ってあるのに、温かい場所がある。",
        "運転席のシートに、くぼみ。誰かが長く座っていた形だ。",
        "ダッシュボードに、返却ポストと同じ黒い投入口。",
        "千夏: ……この車、店の一部みたいだ。",
        "離れると、ヘッドライトが一瞬だけ点いた。点いていないように、すぐ消えた。"
      ]
    },
    read_pop: {
      id: "read_pop",
      label: "手書きPOPを読む",
      scene: "sales",
      consume: false,
      text: [
        "手書きPOPを読む。",
        "「新作入荷、未定です」",
        "「恐怖コーナー、いちばん奥」",
        "「返却は、カウンターまで。手渡しの方は、奥から」",
        "最後の一枚は、文字が震えている。「よるは、ひとりにしないで」",
        "店長の字だと思っていた。よく見ると、私の字に似ている。"
      ]
    },
    listen_wired: {
      id: "listen_wired",
      label: "有線放送に耳を澄ます",
      scene: "sales",
      consume: false,
      text: [
        "有線放送に耳を澄ます。",
        "演歌。知らない歌だ。",
        "歌詞は、返却を促している。「返さないと、帰れないよ」",
        "そんな歌、聞いたことがない。",
        "スピーカーの下に、テープのリールが落ちている。有線は、テープで流れているらしい。"
      ]
    },
    check_curtains: {
      id: "check_curtains",
      label: "カーテンを確かめる",
      scene: "booth",
      consume: false,
      text: [
        "三つのカーテンを、順に確かめる。",
        "一つ目。閉まっている。二つ目。閉まっている。三つ目。閉まっている。",
        "でも、開けてみると、奥のブラウン管はついていた。",
        "閉まっているのに、見えていたのか。"
      ]
    },
    read_cubicle_sign: {
      id: "read_cubicle_sign",
      label: "個室の札を読む",
      scene: "toilet",
      consume: false,
      text: [
        "個室の札をめくる。表は「使用中」、裏は「空き」。",
        "めくると、裏が表になった。「空き」の字が、じわりと滲む。",
        "中から、紙が一枚出てくる。",
        "「延滞品のお客様へ。トイレの鏡は、掃除後、タオルを掛けてください」",
        "下に、小さく。「掛けても、映ります」"
      ]
    },
    listen_stairs: {
      id: "listen_stairs",
      label: "階段の気配を聞く",
      scene: "basement",
      consume: false,
      text: [
        "階段の上の気配に、耳を澄ます。",
        "足音はない。でも、手すりが、きしむ。",
        "一段分、誰かが踏んだ。",
        "千夏: ……店長？",
        "返事はない。代わりに、キーパッドのピ、という音。",
        "扉は、閉まっている。誰も、押していない。"
      ]
    }
  });

  Object.assign(content.actions, {
    handover_knock: {
      id: "handover_knock",
      label: "手渡しの物音を確かめる",
      scene: "entrance",
      consume: false,
      text: [
        "自動ドアの外に、影が立った。",
        "ノックは、三回。丁寧に、間を置いて。",
        "千夏: ……閉店してます。",
        "返事はない。影は、動かない。",
        "掲示の五か条を思い出す。手渡しの客は、目を合わせず、奥から出す。",
        "だが、ポストの投入口から、手が入ってきた。手首に、返却の札がついている。私は、目を逸らした。"
      ]
    },
    check_change: {
      id: "check_change",
      label: "釣り銭を数える",
      scene: "register",
      consume: false,
      text: [
        "釣り銭を数える。十円玉、五十円玉、百円玉。",
        "数え終わると、また数える。",
        "合計が、毎回ひとつずつ増える。",
        "千夏: ……見間違いだ。",
        "硬貨の年号が、全部「2004」。今年だ。"
      ]
    },
    read_payroll: {
      id: "read_payroll",
      label: "給与明細を見る",
      scene: "managerRoom",
      consume: false,
      text: [
        "机の隅に、給与明細の束。",
        "名前は、全部同じ。「大森誠」。",
        "金額は、どれも0円。備考に「店内にて精算済み」。",
        "一番古い明細だけ、金額が入っている。七年前の、三月三日付。",
        "千夏: ……この日だ。日誌と同じ。"
      ]
    },
    count_chalk: {
      id: "count_chalk",
      label: "チョークの数字を数える",
      scene: "incinerator",
      consume: false,
      text: [
        "扉の内側のチョークの数字を数える。",
        "一、二、三、四、五、六、七。",
        "七つ目だけ、書き直された跡がある。",
        "下に、小さく名前。読まずに済ませたかったが、読んでしまった。",
        "「倉森 灯」"
      ]
    }
  });

  content.puzzles = {};

  content.puzzles.p1 = {
    id: "p1",
    title: "VHSカウンタ",
    tape: "無題（背ラベルなし）",
    memo: [
      "ケースに挟まっていたメモ。",
      "「17:43 ―― 女が振り返る」",
      "「23:45 ―― 灯が消える」",
      "「04:44 ―― 全部終わる」",
      "数字の下に、小さく「巻き戻しても、戻れない」",
      "メモの裏に、もう一行。「0000 は始まり。04:44 は終わり。間は、数えるな」"
    ],
    targets: ["17:43", "23:45", "04:44"],
    controls: { fastForward: "早送り", rewind: "巻き戻し" },
    success: {
      "17:43": [
        "カウンターが 17:43 を指す。",
        "画面の女が、振り返った。",
        "顔がなかった。",
        "女は、私と同じ制服を着ている。",
        "画面が、また流れ始めた。"
      ],
      "23:45": [
        "23:45。",
        "売り場の灯が、一本ずつ消える。",
        "テープの中の店は、今の店と同じ配置だ。",
        "カウンターの前に、誰かが立っている。背中が、私に似ている。",
        "背中は、こちらを向かないまま言った。「まだ、返さなくていい」"
      ],
      "04:44": [
        "04:44。",
        "カウンターが止まる。",
        "画面の中の時計も、止まっている。",
        "全部終わった、と声がした。",
        "テープが、自動的に巻き戻り始めた。",
        "ヘッドホンを外した。外したのに、まだ歌が聞こえる。"
      ]
    },
    fail: [
      "カウンターが、違う位置で止まった。",
      "画面の女が、こちらを見ている気がする。",
      "早送りか巻き戻しで、合わせ直す。"
    ],
    complete: [
      "三つの数字、三つの場面。",
      "テープは最後まで回りきった。",
      "カウンターは、04:44 で止まったまま、動かない。"
    ]
  };

  content.puzzles.p2 = {
    id: "p2",
    title: "予約票と会員台帳",
    slips: [
      { no: 1, member: "0112", name: "小宮 千鶴", phone: "0266-47-4551", title: "学校の怪談", date: "12/20", memo: "新作棚の裏" },
      { no: 2, member: "01??", name: "近藤", phone: "0266-47-1870", title: "無題", date: "12/21", memo: "恐怖コーナー。番号は滲みで判読不能" },
      { no: 3, member: "0163", name: "田所 一平", phone: "0266-47-6620", title: "沼", date: "12/09", memo: "延滞箱の底。ラミネート済み。七年前の日付" },
      { no: 4, member: "0031", name: "三上 弘", phone: "0266-47-1145", title: "真夜中の来訪者", date: "12/19", memo: "台帳のしおり" },
      { no: 5, member: "0058", name: "里見 さつき", phone: "0266-47-2210", title: "呪いのビデオ", date: "12/19", memo: "返却テープの束" },
      { no: 6, member: "0077", name: "遠山 修", phone: "0266-47-3088", title: "緋色の部屋", date: "12/19", memo: "モニター台の裏。裏に「早く返さないと」" },
      { no: 7, member: "0149", name: "大森 美和子", phone: "0266-47-5012", title: "家族", date: "12/20", memo: "店長室。備考に「家族。優先」" }
    ],
    ledgerCards: [
      { member: "0031", name: "三上 弘", phone: "0266-47-1145", address: "町田区二丁目", status: "通常", note: "" },
      { member: "0058", name: "里見 さつき", phone: "0266-47-2210", address: "町田区三丁目", status: "通常", note: "" },
      { member: "0077", name: "遠山 修", phone: "0266-47-3088", address: "町田区三丁目", status: "通常", note: "延滞 2" },
      { member: "0104", name: "川瀬 かおる", phone: "0266-47-4010", address: "町田区四丁目", status: "通常", note: "" },
      { member: "0112", name: "小宮 千鶴", phone: "0266-47-4551", address: "町田区四丁目", status: "通常", note: "" },
      { member: "0149", name: "大森 美和子", phone: "0266-47-5012", address: "町田区一丁目", status: "通常", note: "店長の家族" },
      { member: "0163", name: "田所 一平", phone: "0266-47-6620", address: "町田区五丁目", status: "通常", note: "延滞 7" },
      { member: "0187", name: "近藤 翔太", phone: "", address: "町田区五丁目", status: "黒", note: "電話番号の欄は墨で消されている" },
      { member: "0201", name: "河合 信", phone: "0266-47-7003", address: "町田区一丁目", status: "通常", note: "" }
    ],
    identify: [
      "七枚を並べる。台帳のカードと、番号・名前・電話番号を照合した。",
      "六枚は、完全に一致した。",
      "残った一枚。会員番号は滲んで、下二桁しか読めない。名前は「近藤」。",
      "台帳で「近藤」は一人だけ。会員187、近藤翔太。",
      "電話番号の欄は、墨で消されている。",
      "でも、予約票に手書きの番号がある。 0266-47-1870。",
      "千夏: ……これが、消された番号なんだ。",
      "延滞の欄に、赤字で「本日23:59」とある。",
      "みどりさんの、息子さん。",
      "住所も一致する。町田区五丁目。みどりさんの家と同じ町内だ。",
      "台帳の黒いしみは、消した跡ではなく、染み込ませた跡だった。"
    ],
    wrong: [
      "六枚は合った。でも、最後の一枚が合わない。",
      "……もう一度、台帳をめくろう。"
    ]
  };

  content.puzzles.p3 = {
    id: "p3",
    title: "四分割モニター",
    dateNote: [
      "モニターの隅の日付は 2004/12/20。今日は 12/21。",
      "一日、遅れている。"
    ],
    footage: {
      "2:22": [
        "早送り。時刻表示が 2:22 で止まった。",
        "カメラ3、売り場の通路。",
        "誰かが立っている。",
        "制服。背中。私と同じ髪の長さ。",
        "顔は、こちらを向かない。",
        "一瞬、ノイズ。",
        "次に映ったとき、その人は一つ隣の通路にいた。",
        "カメラは動いていない。私も、モニターから目を離していない。",
        "でも、一つ進んでいた。",
        "目を逸らした瞬間に進むのだと、昔誰かに聞いた気がする。"
      ],
      "3:33": [
        "さらに早送り。3:33。",
        "カメラ4、地下へ続く通路。",
        "地下の扉が、開いていく。",
        "誰も押していない。",
        "扉の向こうから、階段を下りる足音が聞こえる。モニターの音声は切ってあるのに。",
        "最後に、扉が閉まる直前、こちらを一度だけ見た人がいた。",
        "顔は、なかった。",
        "代わりに、手があった。私と同じ、爪の形の。"
      ]
    },
    success: {
      "2:22": [
        "四番カメラを見た。",
        "掲示には、見ないようにと書いてあった。",
        "背中の人影は、消えた。"
      ],
      "3:33": [
        "地下の扉の映像が、砂に崩れる。",
        "モニターの隅の日付が、今日に戻った。",
        "……戻っただけで、何も変わっていない。"
      ]
    },
    static: [
      "画面が砂になる。",
      "砂の中に、私の顔が一瞬映った。",
      "顔は、こちらを向いていなかった。"
    ],
    afterword: [
      "翌朝、モニターの記録は消えていた。消した覚えは、私にはない。",
      "四番カメラのレンズには、埃が積もっている。ついさっきまで、映っていたのに。"
    ]
  };

  content.puzzles.p4 = {
    id: "p4",
    title: "留守電と暗証番号",
    answeringMachine: [
      "機械の声が言った。「留守番電話サービスです。メッセージが入っています」",
      "ピー。",
      "スピーカーから、私の声。「もしもし。暗証、いつもの日付でいいから」",
      "私の声。「……わかるでしょ。誕生日じゃないよ」",
      "私の声。「返す日、だよ」",
      "ピー、とテープが切り替わる。",
      "機械の声。「メッセージは、以上です」"
    ],
    diary: [
      "日誌の三月三日の欄。",
      "「三月三日。灯さん、退勤。返却ポストに、手渡しの客。奥から出す。名前は見ない」",
      "その下に、別の筆跡で一行。「三月三日。0333。忘れないで」",
      "キーパッドは四桁。指は、もう番号を押していた。"
    ],
    keypad: {
      prompt: [
        "四桁の暗証番号。",
        "日付、と声は言った。"
      ],
      code: "0333",
      correct: [
        "0、3、3、3。",
        "ピ、ピ、ピ、ピ。",
        "少し間があって、カチリ、と重い音。",
        "地下の扉が、自分で開いた。",
        "冷たい空気が、階段から上がってくる。",
        "千夏: ……開いた。"
      ],
      wrong: [
        "ピー、と低い音。赤いランプが一度だけ点いた。",
        "……違う。でも、時間はかからない。もう一度だ。"
      ],
      after: [
        "扉の内側に、もう一枚シール。「暗証は週ごとに変えること。変えた記録は、日誌へ」",
        "日誌には、三月三日の一行だけが残っている。"
      ]
    }
  };

  content.endings = {};

  content.endings.A = {
    id: "A",
    title: "定時退勤",
    kind: "bad",
    hint: "すべての業務を期限内に終えると、自然に迎える結末。",
    text: [
      "六つの業務を、期限どおりに終えた。",
      "タイムカードに「返却」と押して、私は店を出た。",
      "自動ドアの先は、駐車場ではなかった。",
      "棚だった。",
      "テープが、ぎっしりと並んでいる。背ラベルの文字は、全部同じに読めた。「倉森千夏」。",
      "誰かが私の肩に手を置く。振り向くと、店員の制服を着た私がいた。",
      "私は、空いた隙間に差し込まれた。ちょうど一本分の隙間だった。",
      "棚の奥で、誰かが「いらっしゃいませ」と言った。",
      "私の声だった。",
      "返却されたのは、私のほうだった。"
    ]
  };

  content.endings.B = {
    id: "B",
    title: "延滞",
    kind: "bad",
    hint: "閉店後、ロッカーに隠れて朝までやり過ごしてみる。",
    text: [
      "閉店の放送が終わっても、私はロッカーから出なかった。",
      "足音が、売り場を一周する。丁寧に、一つずつ棚を確認する音。",
      "回収人: 「お客様。延滞のご連絡です」",
      "ロッカーの扉が、外から静かに開いた。",
      "顔は、なかった。あっても、覚えられないと思った。",
      "回収人: 「期限を、一度だけ延長いたします。無料です」",
      "赤い字が、名簿の私の行に引かれた。",
      "期限は延びた。明日の23:59に。",
      "明日も、明後日も、同じ手続きが待っている。",
      "私は、いつまでも延滞したまま、店で働き続けた。"
    ]
  };

  content.endings.C = {
    id: "C",
    title: "早送り",
    kind: "bad",
    hint: "無題のテープを、最後の値 04:44 まで再生する。",
    text: [
      "テープを、最後まで再生した。",
      "04:44。カウンターが止まった。",
      "画面の中の店は、今の店と、もう同じだった。",
      "同じ棚、同じ蛍光灯、同じ延滞名簿。",
      "ブースのカーテンが、画面の中でだけ揺れる。",
      "映っているのは、私の背中。",
      "私は画面のほうを向いているのに、背中はこちらを向いていた。",
      "背中が言った。「早送りは、終わりました」",
      "ヘッドホンの中で、私が笑っている。",
      "テープが巻き戻り始めた。私はまだ、早送りされたままだった。"
    ]
  };

  content.endings.D = {
    id: "D",
    title: "返却済み",
    kind: "normal",
    hint: "姉のテープを見つけて、棚に返してみる。",
    text: [
      "姉さんのテープを、零番の棚に戻した。",
      "「返却」の印を押す。ピ、と音。",
      "店を出ると、駐車場には私の軽だけがあった。",
      "朝が近い。空が、うっすら灰色。",
      "日常は続いた。",
      "翌週、私は夜勤のシフトを断った。姉のことを、あまり考えなくなっていた。",
      "数か月後、部屋の掃除をしていて、古いレンタルレシートを見つけた。",
      "品名は「返却 一名」。日付は七年前。",
      "私はそれを、ゴミ箱に入れた。",
      "店は、そこにあった。いつでも、返しに行けるように。"
    ]
  };

  content.endings.E = {
    id: "E",
    title: "手渡し",
    kind: "normal",
    hint: "みどりと話し、手元の無題テープを渡してみる。",
    text: [
      "みどりさんに、無題のテープを渡した。",
      "彼女は、両手で受け取った。",
      "みどり: ありがとう。……これで、あの子に会える。",
      "みどりさんは、返却ポストへ歩いていった。",
      "投入口に、テープを入れる。ガコン、と音がした。",
      "彼女の背中が、少しずつ早送りになっていく。",
      "次の瞬間、売り場には私と、棚だけ。",
      "店は、明日も開く。",
      "駐車場で、男の子が一人、店のほうを見ていた。",
      "名前を呼ばれていないのに、私は彼の母親を知っている気がした。"
    ]
  };

  content.endings.F = {
    id: "F",
    title: "閉店",
    kind: "bad",
    hint: "地下で、店長を回収人に引き渡してみる。",
    text: [
      "回収人に、店長を引き渡した。",
      "店長: ああ、もう。仕方ないですねえ。",
      "彼は、名簿を私に押し付けて、階段を上っていった。",
      "回収人: 「では、後任の方に。こちらが鍵と、台帳です」",
      "私は、鍵を受け取った。手が、勝手に動いた。",
      "店は残った。",
      "蛍光灯が消えて、また点いた。",
      "翌晩、新しい夜勤の子が来た。",
      "私は言った。「テープは、巻き戻してから棚へ。四コール目は、取らないで」",
      "声は、店長と同じだった。"
    ]
  };

  content.endings.G = {
    id: "G",
    title: "巻き戻し",
    kind: "hidden",
    hint: "棚の背ラベルが全部自分の名前になった状態で、ブースの鏡を見る。",
    text: [
      "鏡を見た。",
      "背ラベルが、全部私の名前。",
      "カウンターの数字が、逆回転し始めた。04:44、23:45、17:43、0000。",
      "蛍光灯が、一本ずつ点く。点いた順に、時間が戻る。",
      "気づくと私は、制服のまま、店の前に立っていた。",
      "駐車場には、私の軽。水銀灯。23:00。",
      "自動ドアが開く。",
      "中から、誰かが出てきた。",
      "灯: 千夏？ 遅かったね。今日から夜勤だっけ。",
      "私は頷いた。今度は、私が迎える側だった。"
    ]
  };

  content.endings.H = {
    id: "H",
    title: "貸出中",
    kind: "true",
    hint: "三周目以降、七枚の予約票と棚の異常をそろえて、姉さんのテープを持ち出す。",
    text: [
      "名簿の私の行は、消さない。",
      "赤字のまま、本日23:59。",
      "姉さんのテープを持って、地下を出る。",
      "自動ドアの外は、ちゃんと駐車場だった。",
      "水銀灯の下で、黒いワゴンが、エンジンをかけた。",
      "窓が開く。中から、私の声で「また、来週」と言った。",
      "私は返事をしなかった。",
      "ポケットのテープを確かめる。ケースの中で、テープが少しだけ回っている。",
      "貸出中。期限は、書いていない。",
      "店の灯りが、後ろで落ちた。町の期限が、一日延びた。延びただけだ。"
    ]
  };

  content.endingRules = [
    { id: "H", requires: { flags: ["f_shelf"], flagsMin: { f_slips: 7 }, minLoop: 3 } },
    { id: "G", requires: { flags: ["f_mirror_name"], flagsMin: { f_tape: 2 } } },
    { id: "E", requires: { flags: ["f_gave_midori"] } },
    { id: "D", requires: { flags: ["f_sister_returned"] } },
    { id: "F", requires: { flags: ["f_manager_given"] } },
    { id: "C", requires: { flagsMin: { f_tape: 3 } } },
    { id: "C", requires: { minCorrosion: 5 } },
    { id: "B", requires: { flags: ["f_hide"] } },
    { id: "A", requires: {} }
  ];

  content.vignettes = [
    {
      id: "v_lamp",
      title: "灯の最後の夜勤",
      unlock: { loopMin: 2 },
      unlockLabel: "2周目以降",
      text: [
        "灯は、最後の夜勤の日、日誌に名前を書かなかった。",
        "代わりに、返却ポストの裏に小さく「ごめん」と書いた。",
        "その字は、まだ残っている。ペンキの下に、うっすらと。",
        "千夏は気づいていない。今夜も、ポストに手を入れたとき、指先が触れただけだった。",
        "灯のロッカーは、まだ空のままだ。中に、制服が一着。洗濯されたままの。",
        "ポストの裏の「ごめん」の下に、もう一行。「ちゃんと、返してね」"
      ]
    },
    {
      id: "v_midori",
      title: "みどりの息子",
      unlock: { endings: ["E"] },
      unlockLabel: "END-E 回収後",
      text: [
        "近藤翔太は、去年の夏、店にテープを返しに来た。",
        "返したのは、自分の名前が録画されたテープ。",
        "「消してください」と言った。店長は受け取って、名簿に載せた。",
        "消すのではなく、延滞として。",
        "みどりは、その日から毎晩来ている。息子の名前が、赤字にならないように。",
        "みどりは、息子の名前を呼ばない。呼ぶと、返事をしてしまうから。",
        "翔太のテープは、今もカウンターの下にある。背ラベルには、みどりの名前が書かれている。"
      ]
    },
    {
      id: "v_manager",
      title: "店長の最初の夜",
      unlock: { endings: ["F"] },
      unlockLabel: "END-F 回収後",
      text: [
        "大森誠が店長になったのは、二十五年前。",
        "前任者は、名簿を渡しながら言った。「期限は守らなくていい。守らせる側になりなさい」",
        "その夜、彼は名簿に自分の名前を書いた。",
        "「大森誠 期限なし」",
        "書いた瞬間、行が黒く塗り潰された。",
        "それ以来、彼は年老いない。正確には、老いているように見えるだけ。",
        "店長は毎晩、名簿を一枚足す。足すのは、たいてい他人の行だ。",
        "名簿の最後の行は、今も「期限なし」だ。消し方を、誰も知らない。"
      ]
    },
    {
      id: "v_collector",
      title: "回収人の手帳",
      unlock: { endings: ["B"] },
      unlockLabel: "END-B 回収後",
      text: [
        "回収人は、手帳を持っている。",
        "ページには、町の全員の名前と期限。",
        "彼は毎晩、一件ずつ回る。丁寧に、営業口調で。",
        "急いだことはない。期限は、必ず来るから。",
        "ただ、一件だけ、期限の欄が空白の行がある。",
        "「倉森千夏」。備考は、「貸出中」。",
        "その行だけ、インクが新しい。",
        "彼の手帳には、店長の名前もある。期限の欄は、空白のままだ。"
      ]
    },
    {
      id: "v_camera4",
      title: "四番カメラ",
      unlock: { endings: ["C"] },
      unlockLabel: "END-C 回収後",
      text: [
        "四番カメラは、もともと存在しなかった。",
        "七年前の夜、灯が地下室に降りたのを、誰かが見ている必要があった。",
        "店長がカメラを増設した。三台から、四台に。",
        "四番には、映ってはいけないものが映る。",
        "回収人も、その一人。",
        "だから、掲示のルールが一つ増えた。「四番カメラを見ない」",
        "増設したのは誰か。店長は覚えていないと言う。四番は、最初からあったと言う。",
        "四番の映像は、消しても消しても、朝には戻っている。",
        "四番を見た者は、名前を一つ預ける。だから、みんな名前を忘れている。"
      ]
    },
    {
      id: "v_store",
      title: "返却期限のいわれ",
      unlock: { loopMin: 3 },
      unlockLabel: "3周目以降",
      text: [
        "この店の前身は、峠の戻り場だった。",
        "麓の集落から、返しきれないものを預かる小屋。",
        "預かったものは、期限が来るまで置かれた。",
        "期限が来ないものは、ずっと置かれた。",
        "店が建ってからも、それは続いている。",
        "レンタルビデオ店は、便利な言い訳だった。返す場所が、日常の中にあるために。",
        "返す場所がなくなった町は、最後に店ごと返しに来る。",
        "だから店は、国道沿いにある。誰でも、いつでも、返しに来られるように。",
        "店の裏手に、小さな祠がある。誰も掃除しないのに、花は新しい。"
      ]
    }
  ];

  content.hints = {
    p1: [
      "メモの三つの数字は、カウンターの目標値。早送りで増え、巻き戻しで減る。",
      "17:43 から始めて、23:45、04:44 の順に合わせる。超えたら巻き戻す。",
      "最後の 04:44 まで合わせると、テープは終わる。……終わらせたくないなら、手前で止めること。"
    ],
    p2: [
      "予約票は七枚。売り場・レジ・バックヤード・店長室に散っている。",
      "台帳のカードと、番号・名前・電話番号を照合する。六枚は一致する。",
      "残った一枚は近藤。会員187。台帳の電話番号は墨で消えている。予約票に手書きの番号がある。"
    ],
    p3: [
      "バックヤードのモニターは、閉店後だけ操作できる。日付が一日ずれている。",
      "早送りで 2:22 と 3:33 を探す。四番カメラは、見るなと書かれている。見るなら覚悟して。",
      "2:22 で通路の人影、3:33 で地下扉。それぞれで f_cam が増える。"
    ],
    p4: [
      "会員187を特定したら、黒電話で発信する。三コールで取る。",
      "留守電の声は、自分の声。言う通り、暗証は「いつもの日付」。日誌を見る。",
      "日誌の三月三日の欄に、0333 と書いてある。キーパッドは四桁。何度でも試せる。"
    ],
    endG: [
      "鏡はブースにある。普通の鏡では、何も起きない。",
      "先に棚の異常を見つける。背ラベルが全部あなたの名前になる。",
      "テープを二つ以上進めてから、その状態でブースの鏡を見る。"
    ],
    endH: [
      "条件は三つ。棚の異常、予約票七枚、そして三周目以降。",
      "三周目は、エンディングを二つ回収してから、また夜勤に入る。",
      "姉さんのテープを持って店を出る。名簿の自分の行は、消さないこと。"
    ],
    midori: [
      "売り場の恐怖コーナーに、毎晩同じ女がいる。",
      "話しかけると、息子のことを話す。",
      "無題テープを持っているなら、渡せる。渡すと戻れない。"
    ],
    manager: [
      "レジ締めのあと、金庫が開く。店長室の鍵が入っている。",
      "店長室の名簿と、机の写真を見る。",
      "地下まで来ると、店長を回収人に引き渡せる。店は残る。"
    ],
    hide: [
      "閉店後、隠れられる場所はバックヤードのロッカー。",
      "中で息を止める。音を立てない。",
      "隠れきると、延滞が確定する。朝まで隠れても、店は閉まらない。"
    ]
  };

  game.ja = content;
  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);

(function (root) {
  "use strict";
  root.PART1_GAME_CAST = {
    minato: {
      goal: "チームを全国の舞台へ連れて行くこと。選手の伸びしろを、一日も無駄にしないこと。",
      worry: "自分の言葉が選手を急がせていないか。監督としての線引きを、まだ迷っている。",
      secret: "かつて自分も選手で、全国の舞台で膝を痛めたこと。コートを降りた本当の理由を、まだ誰にも話していない。",
      bio: "冷静沈着な監督。感情を声に乗せず、短い言葉で核心を突く。選手の動きを誰よりも長く見つめているのに、自分のことはほとんど語らない。その静けさの奥に、言えない何かを抱えている。",
      speech: "丁寧だが歯切れが良い。一人称は「私」、選手には「君」。褒めるときほど言葉は短く、指摘は具体的。話をまとめるときは「短く言うわね」で始める。",
      traits: { social: 45, caring: 70, rivalry: 35, reserve: 60, diligent: 85 },
      intentLabels: {
        seek: "会いに行く",
        support: "支えたい",
        rival: "挑みたい",
        avoid: "距離を置きたい",
        practice: "練習を見たい",
        rest: "休みたい"
      },
      intentFlavors: {
        seek: "顔を見て、少し話したいことがある。",
        support: "今日くらいは、選手の荷を軽くしてやりたい。",
        rival: "渡り合ってみたい相手がいる。",
        avoid: "今は近づかない方がいい気がする。",
        practice: "コートの音を、しばらく聞いていたい。",
        rest: "監督の顔を、少しだけ横に置きたい。"
      },
      schedule: ["部室", "アリーナ控室", "屋上", "部室", "商店街", "アリーナ控室"],
      arc: [
        {
          flag: "minato_wall",
          requires: { minRelationship: { axis: "trust", min: 55 }, tickMin: 4 },
          title: "一歩ぶんの距離",
          line: "「君は、私の言葉をよく聞く。……だから、ひとつだけ言っておくわね。私は君たちを急がせたくない。焦っているのは、私のほうかもしれない。」「選手と監督の距離は、近すぎても遠すぎても駄目。ねえ、君はどっちが楽？」"
        },
        {
          flag: "minato_notebook",
          requires: { minRelationship: { axis: "trust", min: 68 }, flagsAll: ["minato_wall"], tickMin: 10 },
          title: "手帳の余白",
          line: "（開かれた手帳の端に、細かい字で『ハヤト、迷い一秒』とあった。日付ごとに、全員の名前が並んでいる。）「見てしまったのね。……忘れたくないのよ。選手のことを、一日も。忘れられたくない、という意味もあるけれど。」「手帳を覗かれたのは初めてよ。……なぜか、嫌じゃなかったけど。」"
        },
        {
          flag: "minato_past",
          requires: { minRelationship: { axis: "trust", min: 82 }, flagsAll: ["minato_notebook"], tickMin: 18 },
          title: "もう一度、コートに",
          line: "「私はかつて、君と同じ側にいた。全国まで行って、そこで終わった。膝が、もう一度は許してくれなくてね。……だから、君たちの一歩が眩しいの。勝ちなさいとは言わない。けれど、行けるところまで行く姿は、見ていたいわ。」「今日だけは、監督じゃなくてもいい。ただのミナトとして、君の話を聞くわ。」「監督のドアは、いつも開いているわよ。ノックすら要らない。」"
        }
      ],
      worldEvents: [
        {
          id: "we_minato_rain",
          summaryKey: "w_minato_rain",
          summary: "雨宿りに入った商店街の軒先で、濡れた髪を拭き合い、他愛ない話で雨が止むのを待った。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_minato_tea",
          summaryKey: "w_minato_tea",
          summary: "淹れたてのお茶を差し出しながら、互いの睡眠時間の話で笑い合った。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 1 }
          ]
        },
        {
          id: "we_minato_tactics",
          summaryKey: "w_minato_tactics",
          summary: "ホワイトボードの前で、作戦の穴をひとつずつ潰していった。",
          kinds: ["daily", "bond"],
          minBond: 45,
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 3 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_minato_sparring",
          summaryKey: "w_minato_sparring",
          summary: "練習試合で本気の読み合いをして、負けた側が素直に笑った。",
          kinds: ["rivalry"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 1 },
            { from: "b", to: "a", axis: "trust", delta: 3 }
          ]
        },
        {
          id: "we_minato_strict",
          summaryKey: "w_minato_strict",
          summary: "指導の厳しさをめぐって言葉がぶつかり、その夜は気まずいまま別れた。",
          kinds: ["conflict"],
          maxBond: 60,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: -3 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_minato_rooftop",
          summaryKey: "w_minato_rooftop",
          summary: "屋上の風の中で、誰にも言っていない過去の断片を、ぽつりと漏らした。",
          kinds: ["secret"],
          minBond: 60,
          requiresFlags: ["minato_wall"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 4 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_minato_mecha",
          summaryKey: "w_minato_mecha",
          summary: "二人で最後の一機を整備し終えて、言葉少なに拳を付き合わせた。",
          kinds: ["bond"],
          minBond: 55,
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 3 },
            { from: "b", to: "a", axis: "trust", delta: 3 }
          ]
        },
        {
          id: "we_minato_video",
          summaryKey: "w_minato_video",
          summary: "遅い時間の部室で、古い大会映像を見ながら、互いの指の止め方を教え合った。",
          kinds: ["daily"],
          effects: [{ from: "a", to: "b", axis: "affinity", delta: 2 }]
        },
        {
          id: "we_minato_silence",
          summaryKey: "w_minato_silence",
          summary: "何も話さずに、アリーナの観客席で並んで試合を見つめた。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 2 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_minato_mistake",
          summaryKey: "w_minato_mistake",
          summary: "大事な場面で指示を誤り、二人で頭を抱えてから、笑ってしまった。",
          kinds: ["daily", "bond"],
          maxBond: 65,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 1 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_minato_future",
          summaryKey: "w_minato_future",
          summary: "進路の話になったとき、ミナトは自分の過去を少しだけ混ぜて答えた。",
          kinds: ["secret"],
          minBond: 65,
          requiresFlags: ["minato_notebook"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 4 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        }
      ],
      spotlights: [
        {
          id: "sp_minato_board",
          requires: { minRelationship: { axis: "trust", min: 50 } },
          lines: [
            { speaker: "narrator", text: "（部室。ミナトはホワイトボードを消しては書き、また消している。チョークの粉が、袖口に薄く積もっていた。）" },
            { speaker: "minato", text: "「入りなさい。……ちょうど、君のデータを見ていたところよ。」" },
            { speaker: "player", text: "「俺の、ですか。」" },
            { speaker: "minato", text: "「ええ。見ているわよ、毎日。派手なことは書いていない。けれど、昨日より迷いが一秒短い。」" },
            { speaker: "player", text: "「……そんなの、分かるんですか。」" },
            { speaker: "minato", text: "「分かるの。短く言うわね。数字は嘘をつかない。君の努力も、ね。」" },
            { speaker: "minato", text: "「ひとつだけ注文。迷ったら、迷った顔をしなさい。隠すより、ずっといい。」" },
            { speaker: "player", text: "「……はい。隠さないようにします。」" },
            { speaker: "minato", text: "「よろしい。……もう行っていいわ。休むのも練習のうち。」" },
            { speaker: "player", text: "「はい。……あの、監督。」" },
            { speaker: "player", text: "「俺、監督に怒られるの、嫌いじゃないです。」" },
            { speaker: "minato", text: "「……変なことを言うのね。早く行きなさい。次は長引くわよ。」" },
            { speaker: "player", text: "「次、楽しみにしてます。」" },
            { speaker: "minato", text: "「……ふふ。変な子。」" },
            { speaker: "narrator", text: "（ホワイトボードには、いつの間にか明日の連携の図が描かれていた。線は、迷いなくまっすぐだった。）" }
          ]
        },
        {
          id: "sp_minato_rooftop",
          requires: { flagsAny: ["minato_wall"] },
          lines: [
            { speaker: "narrator", text: "（屋上。風が強く、ミナトはジャケットの襟を立てている。）" },
            { speaker: "minato", text: "「屋上は苦手なの。風で、声が飛ぶから。」" },
            { speaker: "player", text: "「監督でも、苦手な場所あるんですね。」" },
            { speaker: "minato", text: "「あるわよ。コートの上以外は、だいたい苦手。」" },
            { speaker: "minato", text: "「……君は、私を怖がらないのね。」" },
            { speaker: "player", text: "「怖いですよ。でも、話してくれるなら聞きたいから。」" },
            { speaker: "minato", text: "「ふふ。そう。……それなら、少しだけ、長く話してもいいわね。」" },
            { speaker: "minato", text: "「私は、完璧に話さないといけないと思ってきたの。監督だから。でも、風の前だと、声が飛ぶみたいに言葉も飛ぶ。……楽ね。」" },
            { speaker: "player", text: "「じゃあ、屋上、好きになれますよ。」" },
            { speaker: "minato", text: "「かもしれないわね。」" },
            { speaker: "player", text: "「じゃあ、今度は屋上で作戦会議、しましょうよ。」" },
            { speaker: "minato", text: "「風で資料が飛ぶわよ。……でも、悪くないわね。たまには。」" },
            { speaker: "player", text: "「じゃあ、次は資料を二部持っていきます。」" },
            { speaker: "minato", text: "「賢いのね。……そういうところ、評価しているわ。」" },
            { speaker: "player", text: "「え、今の一言で、だいぶ嬉しいんですけど。」" },
            { speaker: "minato", text: "「そう。なら、たまにしか言わないことにしようかしら。」" }
          ]
        },
        {
          id: "sp_minato_photo",
          requires: { minRelationship: { axis: "trust", min: 75 } },
          lines: [
            { speaker: "narrator", text: "（アリーナ控室。ミナトは壁の写真を、指でなぞっていた。若い日の彼女が、機体を抱えて笑っている。）" },
            { speaker: "player", text: "「これ、監督ですか。」" },
            { speaker: "minato", text: "「……見てしまったのね。昔の私よ。」" },
            { speaker: "player", text: "「全国、行ったんですか。」" },
            { speaker: "minato", text: "「行ったわ。そこで、一区切りついた。詳しい話は……いつか、ね。」" },
            { speaker: "minato", text: "「今は、君たちの番。写真の中の私より、ずっと長く、この舞台に立っていなさい。」" },
            { speaker: "player", text: "「写真、飾っておいてください。監督の分も、俺たちが行くんで。」" },
            { speaker: "minato", text: "「……大それたことを言うのね。嫌いじゃないわ。」" },
            { speaker: "player", text: "「嫌いじゃないなら、いいです。」" },
            { speaker: "minato", text: "「ええ。……写真は、そのままにしておくわ。君たちと並べる日まで。」" },
            { speaker: "player", text: "「並べましょう。絶対。」" },
            { speaker: "minato", text: "「ええ。……その言葉、忘れないでおくわ。」" },
            { speaker: "narrator", text: "（写真の縁は、少しだけ磨かれていた。誰かが、何度も触った痕だった。）" }
          ]
        },
        {
          id: "sp_minato_night",
          requires: { tickMin: 12 },
          lines: [
            { speaker: "narrator", text: "（夜。部室の明かりを落としたあと、ミナトは校門までの道を、歩幅を合わせてくれた。）" },
            { speaker: "minato", text: "「夜道は、嫌いじゃないの。考えが、まとまるから。」" },
            { speaker: "player", text: "「監督って、いつ帰ってるんですか。」" },
            { speaker: "minato", text: "「君たちが帰ってからよ。……ふふ、そんな顔しないで。好きでやっていることの半分は、好きだからやっているの。」" },
            { speaker: "minato", text: "「残りの半分は？ と聞かれたら、こう答えるわ。君たちが来るから、と。」" },
            { speaker: "player", text: "「……じゃあ、明日も来ます。」" },
            { speaker: "minato", text: "「ええ。待っているわ。短く言うわね。待つのは、得意なのよ。」" },
            { speaker: "minato", text: "「帰る場所があると、強くなれる。それを教えてくれたのは、君たちよ。」" },
            { speaker: "player", text: "「監督も、帰る場所ですよ。部室とか。」" },
            { speaker: "minato", text: "「ふふ。そうね。ありがとう。」" },
            { speaker: "player", text: "「おやすみなさい、監督。」" },
            { speaker: "minato", text: "「おやすみ。……明日、遅刻したら、それなりの理由を聞くわよ。それなりの理由なら、許すけれど。」" },
            { speaker: "player", text: "「厳しいなあ。」" },
            { speaker: "minato", text: "「優しいわよ。本当は、ね。」" },
            { speaker: "player", text: "「知ってます。」" },
            { speaker: "minato", text: "「……知っていて、平気な顔をしているのね。感心するわ。」" },
            { speaker: "narrator", text: "（別れ際、ミナトは少しだけ立ち止まって、こちらを振り返った。手を振るのは、いつもの見送り方だった。）" }
          ]
        }
      ],
      hiddenLines: [
        { id: "hl_minato_1", text: "「二周目、ね。……同じ顔をして来るのね。いいわ。今度は、もっと長く話しましょう。」" },
        { id: "hl_minato_2", text: "「前の周の君のことも、覚えていることにしているわ。監督だから、ね。」" }
      ],
      voice: { accentColor: "#4f6fa8", emoji: "🌙" }
    },
    sena: {
      goal: "全員が最高の状態で試合に臨めるようにすること。笑顔で、チームの土台になること。",
      worry: "自分のことは後回しにしてしまう。休み方を、まだ覚えられていない。",
      secret: "家の事情で進路が揺れていること。心配をかけたくなくて、誰にも言えずにいる。",
      bio: "明るく世話好きな同級生マネージャー。部室の空気を和ませ、困っている人を見ると放っておけない。誰かを支え続けるうちに、自分の疲れを隠すのが上手くなってしまった。本人は「平気」で通すけれど、手当ての丁寧さが、見ている人を逆に心配させる。",
      speech: "柔らかく、よく笑う。語尾は「〜だよ」「〜ね」。お茶やタオル、差し入れの話が自然に出る。本気で心配するときだけ、声が少し低くなる。",
      traits: { social: 60, caring: 85, rivalry: 25, reserve: 40, diligent: 55 },
      intentLabels: {
        seek: "会いに行きたい",
        support: "力になりたい",
        rival: "負けたくない",
        avoid: "そっとしておきたい",
        practice: "練習を手伝いたい",
        rest: "休みたい"
      },
      intentFlavors: {
        seek: "顔を見るだけで、ちょっと安心できる気がする。",
        support: "困っているなら、放っておけない。",
        rival: "このままじゃ終わりたくない。",
        avoid: "今は声をかけない方がいい。",
        practice: "手伝えることがあるはず。",
        rest: "……少しだけ、座っていい？"
      },
      schedule: ["部室", "商店街", "部室", "アリーナ控室", "屋上", "商店街"],
      arc: [
        {
          flag: "sena_smile",
          requires: { minRelationship: { axis: "affinity", min: 55 }, tickMin: 4 },
          title: "いつもの笑顔",
          line: "「ハヤト、今日はちゃんと食べた？ ……あ、ごめんね、そんな顔しないで。心配性なだけだよ。私、元気だから。」「でもね、ひとつだけお願い。私が『平気』って言ったら、一度だけ疑ってみて。それだけで、楽になるから。」"
        },
        {
          flag: "sena_tired",
          requires: { minRelationship: { axis: "affinity", min: 68 }, flagsAll: ["sena_smile"], tickMin: 10 },
          title: "こぼれた本音",
          line: "（差し入れの袋を抱えたまま、ユキは少しだけ目を閉じた。）「……ちょっとだけ、座ってもいい？ 大丈夫、平気。ただ、『平気じゃなくていい』って言われた気がして、力が抜けただけ。」「こんなに長く喋ったの、久しぶり。……ありがとう、聞いてくれて。」"
        },
        {
          flag: "sena_rest",
          requires: { minRelationship: { axis: "trust", min: 75 }, flagsAll: ["sena_tired"], tickMin: 16 },
          title: "休む練習",
          line: "「明日の朝、少し遅れていくね。……初めて、そう言えた。休むのも練習なんだって、やっと分かったよ。ありがとう、ハヤト。」「遅れるって言って、誰かに笑ってもらうの、初めてで……なんだか、くすぐったいね。」「明日は、少しだけ自分を優先する。……そう決めたの。応援してくれる？」"
        }
      ],
      worldEvents: [
        {
          id: "we_sena_umbrella",
          summaryKey: "w_sena_umbrella",
          summary: "傘をひとつしか持っていなかったので、二人で半分ずつ濡れながら帰り、最後に笑い合った。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "trust", delta: 1 }
          ]
        },
        {
          id: "we_sena_shopping",
          summaryKey: "w_sena_shopping",
          summary: "買い出しの荷物を半分持ってもらって、商店街を並んで歩いた。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_sena_health",
          summaryKey: "w_sena_health",
          summary: "疲れた顔を見逃さず、温かい飲み物を押し付けて休ませた。",
          kinds: ["bond"],
          minBond: 40,
          effects: [{ from: "a", to: "b", axis: "trust", delta: 3 }]
        },
        {
          id: "we_sena_worry",
          summaryKey: "w_sena_worry",
          summary: "心配のしすぎを指摘されて、言葉に詰まり、少しだけ黙った。",
          kinds: ["conflict"],
          maxBond: 55,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: -2 },
            { from: "b", to: "a", axis: "trust", delta: 1 }
          ]
        },
        {
          id: "we_sena_arcade",
          summaryKey: "w_sena_arcade",
          summary: "ゲーセンの対戦台で、意外なほど本気の勝負をした。",
          kinds: ["rivalry"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 1 }
          ]
        },
        {
          id: "we_sena_path",
          summaryKey: "w_sena_path",
          summary: "屋上で進路の話をこぼして、言ってしまったことを少し後悔した。",
          kinds: ["secret"],
          minBond: 55,
          requiresFlags: ["sena_smile"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 4 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_sena_cleanup",
          summaryKey: "w_sena_cleanup",
          summary: "二人で部室を片付けて、最後に余ったクッキーを半分こした。",
          kinds: ["bond", "daily"],
          minBond: 45,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 3 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_sena_laundry",
          summaryKey: "w_sena_laundry",
          summary: "洗ったタオルを干しながら、他愛ない話で長居をした。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 1 },
            { from: "b", to: "a", axis: "trust", delta: 1 }
          ]
        },
        {
          id: "we_sena_recipe",
          summaryKey: "w_sena_recipe",
          summary: "差し入れのレシピを教えてもらって、二人で味見を繰り返した。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_sena_cry",
          summaryKey: "w_sena_cry",
          summary: "映画の話から、いつの間にか泣ける話になって、照れ笑いで終わった。",
          kinds: ["bond"],
          minBond: 50,
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 2 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_sena_quiet",
          summaryKey: "w_sena_quiet",
          summary: "忙しい合間に、少しだけ黙って並んで座った。",
          kinds: ["daily"],
          maxBond: 45,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 1 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        }
      ],
      spotlights: [
        {
          id: "sp_sena_tape",
          requires: { minRelationship: { axis: "affinity", min: 45 } },
          lines: [
            { speaker: "narrator", text: "（部室。ユキの淹れたお茶が、湯気を立てている。）" },
            { speaker: "sena", text: "「ハヤト、ちょっと手、見せて。……うん、ここ、赤くなってる。テーピングし直すね。」" },
            { speaker: "player", text: "「自分でできる。悪い。」" },
            { speaker: "sena", text: "「悪くないよ。任せて、って言ってるでしょ。……はい、できた。動かしてみて。」" },
            { speaker: "player", text: "「……お、痛くない。」" },
            { speaker: "sena", text: "「でしょ？ 私、こういうのは得意なの。地味だけど、大事な仕事だからね。」" },
            { speaker: "sena", text: "「ハヤトって、痛いの我慢するでしょ。そういうところ、ちゃんと見てるからね。」" },
            { speaker: "player", text: "「……見られてるな、俺。」" },
            { speaker: "sena", text: "「見てるよ。マネージャーだからね。」" },
            { speaker: "player", text: "「じゃあ、遠慮なく甘える。」" },
            { speaker: "sena", text: "「どうぞどうぞ。その代わり、無理したらすぐ言うこと。約束だよ？」" },
            { speaker: "player", text: "「約束する。」" },
            { speaker: "sena", text: "「うん。じゃあ、テーピングの上から、もう一回動かしてみて。」" },
            { speaker: "player", text: "「……全然違う。ありがとう、ユキ。」" },
            { speaker: "sena", text: "「どういたしまして。……その顔、ちゃんと覚えておくね。」" }
          ]
        },
        {
          id: "sp_sena_rooftop",
          requires: { flagsAny: ["sena_smile"] },
          lines: [
            { speaker: "narrator", text: "（屋上。白いタオルが風にはためいている。ユキはその端を、ただ静かに押さえていた。）" },
            { speaker: "sena", text: "「……あ、ハヤト。見てた？ 洗ったタオル、干しに来ただけだよ。ほら、いい天気。」" },
            { speaker: "player", text: "「顔、疲れてる。」" },
            { speaker: "sena", text: "「え。……そんなことないよ。笑ってるでしょ？ ほら。」" },
            { speaker: "player", text: "「笑ってるけど、疲れてる。」" },
            { speaker: "sena", text: "「……そういうふうに見るの、ズルいよ。お茶、こぼれちゃうじゃん。」" },
            { speaker: "sena", text: "「ねえ、洗濯物って、なんでこんなに平和なんだろうね。風に揺れてるだけで、ちょっと笑える。」" },
            { speaker: "player", text: "「ユキらしいな。」" },
            { speaker: "sena", text: "「らしい？ それ、褒めてる？」" },
            { speaker: "player", text: "「褒めてる。」" },
            { speaker: "sena", text: "「……ふふ。なら、いいや。」" },
            { speaker: "player", text: "「たまには、ここでゆっくりすればいい。」" },
            { speaker: "sena", text: "「たまにはね。……毎日は、忙しくなっちゃうから。」" },
            { speaker: "player", text: "「毎日でも、来ていいのに。」" },
            { speaker: "sena", text: "「……そう言われると、来ちゃいそうで困るなあ。」" },
            { speaker: "player", text: "「困らなくていい。」" },
            { speaker: "sena", text: "「……じゃあ、明日も来る。お茶、多めに淹れておくね。」" },
            { speaker: "narrator", text: "（風が止んだ一瞬、タオルの影が二人分、並んで落ちた。）" }
          ]
        },
        {
          id: "sp_sena_shopping",
          requires: { minRelationship: { axis: "trust", min: 70 } },
          lines: [
            { speaker: "narrator", text: "（商店街。ユキは差し入れの袋を抱えて、少し先を歩いている。）" },
            { speaker: "sena", text: "「ねえ、ハヤト。進路のこと、聞かれない？」" },
            { speaker: "player", text: "「まあ、聞かれる。」" },
            { speaker: "sena", text: "「私は、聞かれるたびに笑ってごまかしてる。マネージャーは続けるつもりだよ、って。」" },
            { speaker: "sena", text: "「本当は……続けたいけど、続けられるか分かんないの。家のこととか、お金とか、いろいろあって。」" },
            { speaker: "player", text: "「言ってくれればよかったのに。」" },
            { speaker: "sena", text: "「言ったら、止まるでしょ？ ハヤトも、みんなも。それがいやで、ずっと言えなかった。」" },
            { speaker: "sena", text: "「……言えてよかった。重いね。でも、少し軽い。」" },
            { speaker: "sena", text: "「ごめんね、重い話しちゃって。でも、聞いてくれて助かった。」" },
            { speaker: "player", text: "「いつでも聞く。」" },
            { speaker: "sena", text: "「うん。……じゃ、たい焼き買って帰ろっか。奢るよ、今日は。」" },
            { speaker: "player", text: "「じゃあ、お茶も奢ってくれ。」" },
            { speaker: "sena", text: "「欲張りさん。……いいよ、今日は特別。」" },
            { speaker: "player", text: "「特別、嬉しいな。」" },
            { speaker: "sena", text: "「もう。そういうこと、さらっと言うんだから。」" },
            { speaker: "narrator", text: "（たい焼きの袋を分け合って、商店街の灯りを抜けた。行きより、少しだけ歩幅が合っていた。）" }
          ]
        },
        {
          id: "sp_sena_night",
          requires: { tickMin: 10 },
          lines: [
            { speaker: "narrator", text: "（夜の部室。ユキはランプの下で、明日の項目表を一人で書き込んでいた。）" },
            { speaker: "sena", text: "「あ、ハヤト。どうしたの、忘れ物？」" },
            { speaker: "player", text: "「いや、ユキがまだ残ってるのが見えたから。」" },
            { speaker: "sena", text: "「そっか。あと少しで終わるよ。……ねえ、ちょっと聞いていい？」" },
            { speaker: "sena", text: "「私が倒れたら、チームって、どうなると思う？」" },
            { speaker: "player", text: "「……縁起でもないこと言うなよ。」" },
            { speaker: "sena", text: "「ごめんね。でも、考えちゃうの。支える側が、支えられないと、いけないんだよね、きっと。」" },
            { speaker: "sena", text: "「……ううん。今のは忘れて。はい、これで終わり。一緒に帰ろう？」" },
            { speaker: "sena", text: "「ねえ、次は、私の番だね。ハヤトが疲れてるとき、私が聞く番。」" },
            { speaker: "player", text: "「楽しみにしてる。」" },
            { speaker: "sena", text: "「うん。約束ね。」" },
            { speaker: "player", text: "「ああ。……帰り道、気をつけてな。」" },
            { speaker: "sena", text: "「ハヤトこそ。明日、遅刻しないでね。遅れたら、ここで待ってるから。」" },
            { speaker: "player", text: "「分かった。気をつけて帰れよ。」" },
            { speaker: "sena", text: "「うん。……おやすみ、ハヤト。」" },
            { speaker: "narrator", text: "（部室の明かりが消えて、ランプの下の項目表だけが、少しだけ残って光っていた。）" }
          ]
        }
      ],
      hiddenLines: [
        { id: "hl_sena_1", text: "「二周目だって聞いたよ。……私、覚えてる。お茶の淹れ方、前より上手くなってるでしょ？」" },
        { id: "hl_sena_2", text: "「今度は、私が休むところまで、見届けてね。」" }
      ],
      voice: { accentColor: "#e07a93", emoji: "🍵" }
    },
    akagi: {
      goal: "ハヤトに勝って、地区のエースの座を自分のものにすること。言ったことは、全部有言実行する。",
      worry: "負けたとき、自分の熱が空回りしないか。認めるのが、怖い。",
      secret: "ハヤトへの気持ちが、ライバル心だけではなくなっていること。まだ、誰にも言えない。",
      bio: "自信家に見えて、実は誰よりも負けず嫌いな熱血ライバル。大きな声で啖呵を切るが、負けたときは素直に認める。強がりの裏で、自分の弱さと正面から向き合い続けている。コートの外ではすぐ照れるくせに、試合になると誰よりも正直になる。",
      speech: "声が大きく、勢いがある。一人称は「俺」、相手は「お前」。照れると急に声が小さくなり、言葉が途切れる。",
      traits: { social: 70, caring: 45, rivalry: 80, reserve: 20, diligent: 65 },
      intentLabels: {
        seek: "話がしたい",
        support: "背中を押したい",
        rival: "勝負したい",
        avoid: "今は距離を置く",
        practice: "練習あるのみ",
        rest: "休みたい"
      },
      intentFlavors: {
        seek: "言いたいことがある。今のうちに言っておきたい。",
        support: "あいつ、無理してる顔してるだろ。",
        rival: "手合わせしてみたい相手がいる。",
        avoid: "今は近づかねえ方がいい。お互いに。",
        practice: "体を動かしてえ。",
        rest: "……たまには、な。"
      },
      schedule: ["アリーナ控室", "ゲーセン", "部室", "ゲーセン", "屋上", "アリーナ控室"],
      arc: [
        {
          flag: "akagi_pride",
          requires: { minRelationship: { axis: "affinity", min: 50 }, tickMin: 3 },
          title: "強がりの理由",
          line: "「負けるのが怖いんじゃねえ。……いや、嘘だ。怖い。強く見られなくなるのが、怖いんだよ。お前には、言っとく。」「お前になら、言ってもいいかなって。……変なやつだな、俺。」"
        },
        {
          flag: "akagi_confession",
          requires: { minRelationship: { axis: "affinity", min: 65 }, flagsAll: ["akagi_pride"], tickMin: 10 },
          title: "言えない一行",
          line: "「なあ、ハヤト。ライバルって、どこまでがライバルなんだろうな。」「……なんでもねえ。忘れろ。試合前につまらないこと言った。」「ライバルって言葉、便利すぎるんだよ。なんでも入っちゃうから、何が言いたいのか分からなくなる。」"
        },
        {
          flag: "akagi_rival",
          requires: { minRelationship: { axis: "trust", min: 75 }, flagsAll: ["akagi_confession"], tickMin: 16 },
          title: "最高のライバル",
          line: "「いつか、全力でぶつかって、それでも笑って終われる相手でいたい。……お前とだ。他の誰でもねえ、お前とだよ。」「だから、お前、逃げんなよ。俺が負けたら、ちゃんと笑えよ。次に走れるように。」「俺も、お前が負けたら笑う。……そのあと、奢ってやるけどな。」"
        }
      ],
      worldEvents: [
        {
          id: "we_akagi_rain",
          summaryKey: "w_akagi_rain",
          summary: "雨のアリーナ前で、赤城は自分の上着を貸して、平気な顔で濡れていた。",
          kinds: ["daily", "bond"],
          minBond: 30,
          effects: [{ from: "a", to: "b", axis: "affinity", delta: 3 }]
        },
        {
          id: "we_akagi_sparring",
          summaryKey: "w_akagi_sparring",
          summary: "練習台を挟んで、一時間も譲らずに打ち合った。",
          kinds: ["rivalry"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 1 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_akagi_bento",
          summaryKey: "w_akagi_bento",
          summary: "屋上で弁当を半分分け合いながら、しょうもない話をした。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_akagi_harsh",
          summaryKey: "w_akagi_harsh",
          summary: "言葉が強すぎて相手の表情が曇り、素直に謝れずにその場を離れた。",
          kinds: ["conflict"],
          maxBond: 60,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: -3 },
            { from: "b", to: "a", axis: "trust", delta: -1 }
          ]
        },
        {
          id: "we_akagi_loss",
          summaryKey: "w_akagi_loss",
          summary: "勝負のあと、悔しさを隠さずに話したら、なぜか気が楽になった。",
          kinds: ["bond"],
          minBond: 50,
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 3 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_akagi_words",
          summaryKey: "w_akagi_words",
          summary: "ゲーセン帰り、誰もいない道で、言いかけた言葉を飲み込んだ。",
          kinds: ["secret"],
          minBond: 60,
          requiresFlags: ["akagi_pride"],
          effects: [
            { from: "a", to: "b", axis: "romance", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 1 }
          ]
        },
        {
          id: "we_akagi_watch",
          summaryKey: "w_akagi_watch",
          summary: "二人で最後の一戦を観戦して、同じタイミングで叫んだ。",
          kinds: ["daily", "bond"],
          minBond: 40,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_akagi_stubborn",
          summaryKey: "w_akagi_stubborn",
          summary: "次の相手がどっちになるかで、わざと意地を張り合った。",
          kinds: ["rivalry"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 1 }
          ]
        },
        {
          id: "we_akagi_early",
          summaryKey: "w_akagi_early",
          summary: "朝イチの練習場で、誰もいないコートを二人で走った。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 2 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_akagi_apology",
          summaryKey: "w_akagi_apology",
          summary: "口論のあと、赤城は不器用に缶ジュースを差し出して黙った。",
          kinds: ["bond", "conflict"],
          maxBond: 60,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 1 }
          ]
        },
        {
          id: "we_akagi_confession_hint",
          summaryKey: "w_akagi_confession_hint",
          summary: "帰り道、赤城は何度も立ち止まって、結局なんでもない話をした。",
          kinds: ["secret"],
          minBond: 65,
          requiresFlags: ["akagi_confession"],
          effects: [
            { from: "a", to: "b", axis: "romance", delta: 3 },
            { from: "b", to: "a", axis: "affinity", delta: 1 }
          ]
        }
      ],
      spotlights: [
        {
          id: "sp_akagi_shadow",
          requires: { minRelationship: { axis: "affinity", min: 45 } },
          lines: [
            { speaker: "narrator", text: "（アリーナ控室。鏡の前に、小さな影が揺れている。赤城は無言で、シャドーを打っていた。）" },
            { speaker: "akagi", text: "「よう。見てたのかよ。」" },
            { speaker: "player", text: "「ああ。軽いな、動き。」" },
            { speaker: "akagi", text: "「当たり前だろ。俺は天才だからな。……なんてな。昨日、三時間ここにいた。」" },
            { speaker: "akagi", text: "「お前は？ 何しに来たんだ、こんな時間に。」" },
            { speaker: "player", text: "「赤城の動き、見たくて。」" },
            { speaker: "akagi", text: "「……ふん。変なやつ。……まあ、見てけよ。せっかくだからよ。」" },
            { speaker: "akagi", text: "「なあ、お前。俺、強そうに見える？」" },
            { speaker: "player", text: "「見える。……でも、今はちょっと疲れて見える。」" },
            { speaker: "akagi", text: "「はっ。正直でよろしい。……そういうとこ、嫌いじゃねえよ。」" },
            { speaker: "player", text: "「じゃあ、もう一回見せてくれ。」" },
            { speaker: "akagi", text: "「いいぜ。俺のシャドー、有料級だからな。目に焼き付けとけ。」" },
            { speaker: "player", text: "「……思ったより、真面目にやってるんだな。」" },
            { speaker: "akagi", text: "「当たり前だろ。ふざけるのは、試合のあとだけだ。」" },
            { speaker: "player", text: "「じゃあ、試合のあと、楽しみにしてる。」" },
            { speaker: "akagi", text: "「おう。最高の顔で待ってるぜ。」" },
            { speaker: "narrator", text: "（鏡の中の赤城は、少しだけ笑ってから、また真剣な顔に戻った。）" }
          ]
        },
        {
          id: "sp_akagi_rooftop",
          requires: { flagsAny: ["akagi_pride"] },
          lines: [
            { speaker: "narrator", text: "（屋上。赤城はフェンスにもたれて、遠くのアリーナを見ていた。）" },
            { speaker: "akagi", text: "「なあ、ハヤト。俺、負けるの怖いんだよ。」" },
            { speaker: "player", text: "「赤城、それ今言うか？」" },
            { speaker: "akagi", text: "「今しか言わねえよ。……強く見られたいとか、そういうんじゃねえ。負けて、それでも平気でいる自分が、まだ想像できねえんだ。」" },
            { speaker: "akagi", text: "「だから、お前とは負けるまでやり合いたい。……変なこと言ったな。忘れろ。」" },
            { speaker: "player", text: "「忘れない。約束、待ってる。」" },
            { speaker: "akagi", text: "「……ばか。そういうこと、まっすぐ言うなよ。」" },
            { speaker: "akagi", text: "「……ありがとな。こんなこと、誰にも言ったことねえのに。」" },
            { speaker: "player", text: "「言ってよかったな。」" },
            { speaker: "akagi", text: "「お前だから言ったんだよ。……ったく、伝わらねえかな。」" },
            { speaker: "player", text: "「伝わってる。」" },
            { speaker: "akagi", text: "「……なら、いい。」" },
            { speaker: "akagi", text: "「……お前さ、そういうとこ、ずるいよな。」" },
            { speaker: "player", text: "「どの辺が？」" },
            { speaker: "akagi", text: "「全部だよ。……忘れろ。」" },
            { speaker: "narrator", text: "（夕日が落ちるまで、赤城はフェンスから離れなかった。）" }
          ]
        },
        {
          id: "sp_akagi_arcade",
          requires: { minRelationship: { axis: "trust", min: 70 } },
          lines: [
            { speaker: "narrator", text: "（ゲーセン。対戦台の前に、赤城が先に座っていた。隣の席が空いている。）" },
            { speaker: "akagi", text: "「座れよ。お前の番だ。」" },
            { speaker: "player", text: "「勝負？」" },
            { speaker: "akagi", text: "「ああ。手加減なしで。……俺、お前にだけは、本気で負けたいんだ。」" },
            { speaker: "player", text: "「負けたい、って。」" },
            { speaker: "akagi", text: "「そうだよ。本気でやって、負けて、悔しくて、それでも次を楽しみにできる相手が、お前しかいないからだ。」" },
            { speaker: "akagi", text: "「だから来い。俺の全部で、お前の全部をぶっ飛ばしてやる。」" },
            { speaker: "akagi", text: "「負けたら、奢りな。勝ったら、俺が奢る。」" },
            { speaker: "player", text: "「どっちでも奢るんだな。」" },
            { speaker: "akagi", text: "「当たり前だろ。一緒に食うんだからよ。」" },
            { speaker: "player", text: "「じゃあ、遠慮なく勝つ。」" },
            { speaker: "akagi", text: "「上等だ。……その顔、いいな。負けねえからな。」" },
            { speaker: "player", text: "「その顔、覚えておけよ。」" },
            { speaker: "akagi", text: "「ああ。次に会うときも、同じ顔してろ。」" },
            { speaker: "narrator", text: "（対戦台の画面に、二人分の名前が並んだ。赤城はそれを見て、小さく息を吐いた。）" }
          ]
        },
        {
          id: "sp_akagi_run",
          requires: { minRelationship: { axis: "affinity", min: 60 } },
          lines: [
            { speaker: "narrator", text: "（商店街。提灯の下を、赤城がランニングしてくる。俺を見つけて、速度を上げた。）" },
            { speaker: "akagi", text: "「おせえぞ、ハヤト！ 一緒に走るなら、ついて来い！」" },
            { speaker: "player", text: "「いきなりかよ！」" },
            { speaker: "akagi", text: "「いきなりでいいんだよ。考えてる時間があったら、体を動かせ。……ほら、歯を食いしばれ！」" },
            { speaker: "narrator", text: "（二つ、曲がり角を過ぎたところで、赤城が先に止まった。）" },
            { speaker: "akagi", text: "「……はあ。お前、思ったより走るな。」" },
            { speaker: "player", text: "「お前こそ、ほんとに全力で走るんだな。」" },
            { speaker: "akagi", text: "「当たり前だろ。手を抜く相手だと思われたか？」" },
            { speaker: "akagi", text: "「……違うな。手を抜きたくない相手だと思ってるから、走るんだ。」" },
            { speaker: "akagi", text: "「明日も走る。お前も来るなら、商店街の角で待ってろ。」" },
            { speaker: "player", text: "「行くよ。」" },
            { speaker: "akagi", text: "「……言ったな。遅れたら、腹筋百回だからな。」" },
            { speaker: "player", text: "「じゃあ、明日は早めに来る。」" },
            { speaker: "akagi", text: "「……ふっ。それでいい。お前は、そういうやつだよな。」" },
            { speaker: "akagi", text: "「俺のほうが、待ちきれなくなるかもしれねえけどな。」" },
            { speaker: "player", text: "「待ってるよ。」" },
            { speaker: "akagi", text: "「……おう。じゃあ、明日な。」" },
            { speaker: "narrator", text: "（提灯の下で手を振る赤城は、走り出したあとも、しばらく振り返っていた。）" }
          ]
        }
      ],
      hiddenLines: [
        { id: "hl_akagi_1", text: "「二周目か？ ふん、いいぜ。今度こそ、俺が先にお前を超えてみせる。」" },
        { id: "hl_akagi_2", text: "「前にも一度、こんな顔を見た気がする。……気のせいだよな？ なあ。」" }
      ],
      voice: { accentColor: "#d95c4a", emoji: "🔥" }
    },
    kurogane_jr: {
      goal: "チームに必要とされること。静かに、実力で示すこと。",
      worry: "また一人になっても、平気なふりをしてしまいそうで。",
      secret: "黒羽の名から逃げて、しばらく家を離れていたこと。その間に、誰にも言えなかったことがある。",
      bio: "無口な実力者。感情は表に出さず、言葉も短い。だが、仲間を見捨てない。長い間ひとりで練習してきたせいで、頼り方と甘え方を、まだ知らない。言葉の少なさは、興味がないからではない。たぶん、言い方を知らないだけだ。",
      speech: "短文が多い。感情は言葉の隙間に滲む。口癖は「……それで？」。本当に大事なことは、さらに短くなる。",
      traits: { social: 30, caring: 50, rivalry: 55, reserve: 75, diligent: 80 },
      intentLabels: {
        seek: "会いに行く",
        support: "支える",
        rival: "挑む",
        avoid: "避ける",
        practice: "練習する",
        rest: "休む"
      },
      intentFlavors: {
        seek: "話したいことが、ある。",
        support: "……放っておけない。",
        rival: "強そうな相手がいる。",
        avoid: "今は、近づかない。",
        practice: "……体を動かす。",
        rest: "……少し、休む。"
      },
      schedule: ["ゲーセン", "部室", "屋上", "ゲーセン", "アリーナ控室", "商店街"],
      arc: [
        {
          flag: "ren_silence",
          requires: { minRelationship: { axis: "trust", min: 45 }, tickMin: 4 },
          title: "無言の距離",
          line: "（レンは少しだけ顔を上げた。）「……お前は、俺が無視しても、来るんだな。」「それで、何の用だ。……いや。用がなくても、いい。」「……昔は、来る人来る人、追い払ってた。今は、追い払い方が分からない。」"
        },
        {
          flag: "ren_past",
          requires: { minRelationship: { axis: "trust", min: 62 }, flagsAll: ["ren_silence"], tickMin: 11 },
          title: "古い傷",
          line: "「黒羽って名前に、昔は縛られてた。……逃げたんだ。家からも、チームからも。」「戻ってきたのは、強くなったと思いたかったからだ。……思いたかっただけ、かもしれない。」「お前、聞き返してこないな。……それが、楽だ。いや、少し寂しい。」"
        },
        {
          flag: "ren_place",
          requires: { minRelationship: { axis: "trust", min: 78 }, flagsAll: ["ren_past"], tickMin: 18 },
          title: "居場所",
          line: "「お前たちの隣にいると、息がしやすい。」「……変なことを言った。忘れていい。」（でも、耳が少し赤い。）「……明日も、ここにいるか。」「なら、いい。」「……お前が来るなら、鍵は開けておく。」"
        }
      ],
      worldEvents: [
        {
          id: "we_ren_rain",
          summaryKey: "w_ren_rain",
          summary: "雨の屋上で、レンは何も言わずに傘を半分寄せてくれ、濡れた肩のほうを隠した。",
          kinds: ["daily", "bond"],
          maxBond: 70,
          effects: [
            { from: "b", to: "a", axis: "affinity", delta: 3 },
            { from: "a", to: "b", axis: "trust", delta: 1 }
          ]
        },
        {
          id: "we_ren_tenmatch",
          summaryKey: "w_ren_tenmatch",
          summary: "ゲーセンの対戦台で無言のまま十連戦し、最後に小さく頷き合った。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 2 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_ren_sunset",
          summaryKey: "w_ren_sunset",
          summary: "屋上で並んで座り、言葉の代わりに夕日を長いこと見ていた。",
          kinds: ["bond"],
          minBond: 45,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 3 },
            { from: "b", to: "a", axis: "affinity", delta: 3 }
          ]
        },
        {
          id: "we_ren_replay",
          summaryKey: "w_ren_replay",
          summary: "同じ操作を何度も見直され、悔しさで熱くなった。",
          kinds: ["rivalry"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 2 },
            { from: "b", to: "a", axis: "affinity", delta: 1 }
          ]
        },
        {
          id: "we_ren_silent",
          summaryKey: "w_ren_silent",
          summary: "何も言わずに去られて、理由が分からず不安になった。",
          kinds: ["conflict"],
          maxBond: 55,
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: -1 },
            { from: "b", to: "a", axis: "affinity", delta: -3 }
          ]
        },
        {
          id: "we_ren_home",
          summaryKey: "w_ren_home",
          summary: "商店街の帰り道、家の話をひとつだけした。",
          kinds: ["secret"],
          minBond: 55,
          requiresFlags: ["ren_silence"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 4 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_ren_lockup",
          summaryKey: "w_ren_lockup",
          summary: "部室の鍵を二人で閉めに行って、暗い廊下で先に歩いてもらった。",
          kinds: ["bond"],
          minBond: 40,
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 3 },
            { from: "b", to: "a", axis: "trust", delta: 3 }
          ]
        },
        {
          id: "we_ren_snack",
          summaryKey: "w_ren_snack",
          summary: "差し入れを無言で受け取って、半分だけ残して返した。",
          kinds: ["daily"],
          effects: [
            { from: "a", to: "b", axis: "affinity", delta: 1 },
            { from: "b", to: "a", axis: "affinity", delta: 2 }
          ]
        },
        {
          id: "we_ren_machine",
          summaryKey: "w_ren_machine",
          summary: "整備中の機体を無言で見せて、小さな傷の意味だけ説明した。",
          kinds: ["bond"],
          minBond: 35,
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 2 },
            { from: "b", to: "a", axis: "trust", delta: 2 }
          ]
        },
        {
          id: "we_ren_wait",
          summaryKey: "w_ren_wait",
          summary: "集合時間より早く来て、誰かを待っているレンを見かけた。",
          kinds: ["daily"],
          maxBond: 50,
          effects: [{ from: "b", to: "a", axis: "affinity", delta: 2 }]
        },
        {
          id: "we_ren_help",
          summaryKey: "w_ren_help",
          summary: "転んで擦った膝を、レンは何も言わずに手当てしてくれた。",
          kinds: ["bond"],
          effects: [
            { from: "a", to: "b", axis: "trust", delta: 3 },
            { from: "b", to: "a", axis: "affinity", delta: 1 }
          ]
        }
      ],
      spotlights: [
        {
          id: "sp_ren_combo",
          requires: { minRelationship: { axis: "trust", min: 40 } },
          lines: [
            { speaker: "narrator", text: "（ゲーセンの隅。レンは画面から目を離さないまま、手だけを横にずらした。）" },
            { speaker: "kurogane_jr", text: "「……見てるなら、聞け。」" },
            { speaker: "player", text: "「え？」" },
            { speaker: "kurogane_jr", text: "「ここ。入力を、待つな。先に置く。……ほら。」" },
            { speaker: "player", text: "「おお、決まった。」" },
            { speaker: "kurogane_jr", text: "「……お前、飲み込みは悪くない。」" },
            { speaker: "player", text: "「褒めてくれたのか？」" },
            { speaker: "kurogane_jr", text: "「褒めてない。……事実を言っただけ。」" },
            { speaker: "kurogane_jr", text: "「……もう一回。今度は、目を閉じて。」" },
            { speaker: "player", text: "「閉じて大丈夫か？」" },
            { speaker: "kurogane_jr", text: "「俺が言う。大丈夫だ。」" },
            { speaker: "player", text: "「……分かった。信じる。」" },
            { speaker: "kurogane_jr", text: "「……ああ。」" },
            { speaker: "narrator", text: "（目を閉じた俺の手に、レンの指が触れて、ボタンの場所を教えた。）" },
            { speaker: "kurogane_jr", text: "「ここだ。……できたな。」" },
            { speaker: "player", text: "「レンの言う通りにしたら、できた。」" },
            { speaker: "kurogane_jr", text: "「……お前が、聞いたからだ。」" },
            { speaker: "narrator", text: "（レンは画面を指したまま、しばらく動かなかった。その指先は、少しだけ温かかった。）" },
            { speaker: "kurogane_jr", text: "「……次は、自分でやってみろ。」" },
            { speaker: "player", text: "「見ててくれる？」" },
            { speaker: "kurogane_jr", text: "「……ああ。見てる。」" }
          ]
        },
        {
          id: "sp_ren_rooftop",
          requires: { flagsAny: ["ren_silence"] },
          lines: [
            { speaker: "narrator", text: "（屋上。レンは写真をじっと見ていた。家族写真らしかったが、一人分、顔が切れていた。）" },
            { speaker: "player", text: "「レン。」" },
            { speaker: "kurogane_jr", text: "「……座れば。」" },
            { speaker: "player", text: "「それ、家族？」" },
            { speaker: "kurogane_jr", text: "「……昔の、な。」" },
            { speaker: "kurogane_jr", text: "「一人でいるのは、慣れてる。慣れてるから、今更誰かに頼るのが、怖い。」" },
            { speaker: "player", text: "「慣れてるのに怖いのか？」" },
            { speaker: "kurogane_jr", text: "「……ああ。慣れてるだけなら、怖くない。」" },
            { speaker: "player", text: "「慣れてるのが怖いって、どういうこと？」" },
            { speaker: "kurogane_jr", text: "「慣れてるから、また一人になっても、平気な顔ができる。」「それが、一番怖い。」" },
            { speaker: "player", text: "「一人にしねえよ。」" },
            { speaker: "kurogane_jr", text: "「……保証はない。」" },
            { speaker: "player", text: "「保証はないけど、約束ならできる。」" },
            { speaker: "kurogane_jr", text: "「……約束、か。」「それなら、少しだけ、信じる。」" },
            { speaker: "player", text: "「少しずつでいい。」" },
            { speaker: "kurogane_jr", text: "「……ああ。少しずつ、増やす。」" },
            { speaker: "narrator", text: "（写真は、いつの間にか裏返されていた。レンはそれを、ポケットにしまった。）" },
            { speaker: "player", text: "「その写真、また見せてくれよ。」" },
            { speaker: "kurogane_jr", text: "「……気が向いたら、な。」" },
            { speaker: "player", text: "「待ってる。」" },
            { speaker: "kurogane_jr", text: "「……お前は、よく待つな。」" }
          ]
        },
        {
          id: "sp_ren_clubroom",
          requires: { minRelationship: { axis: "trust", min: 70 } },
          lines: [
            { speaker: "narrator", text: "（部室。片付けのあと、レンはドアの前で立ち止まっていた。）" },
            { speaker: "kurogane_jr", text: "「……お前、いつも最後まで残るな。」" },
            { speaker: "player", text: "「レンもだろ。」" },
            { speaker: "kurogane_jr", text: "「俺は、帰る場所が、ここだからだ。」" },
            { speaker: "player", text: "「……」" },
            { speaker: "kurogane_jr", text: "「変な意味じゃない。家が遠いとか、そういうのでもない。ただ……ここにいると、落ち着く。」" },
            { speaker: "kurogane_jr", text: "「お前がいると、もっと。」" },
            { speaker: "player", text: "「じゃ、もっといる。」" },
            { speaker: "kurogane_jr", text: "「……そうか。なら、いい。」" },
            { speaker: "kurogane_jr", text: "「……お前が、ここにいてくれると、鍵を閉めるのが、少しだけ寂しくない。」" },
            { speaker: "player", text: "「じゃあ、毎日残る。」" },
            { speaker: "kurogane_jr", text: "「……無理はするな。でも、来るなら、待ってる。」" },
            { speaker: "player", text: "「待たせないようにする。」" },
            { speaker: "kurogane_jr", text: "「……遅れても、待つ。それだけだ。」" },
            { speaker: "player", text: "「ありがとう、レン。」" },
            { speaker: "kurogane_jr", text: "「……礼は、いらない。」" },
            { speaker: "narrator", text: "（鍵を閉める音が、廊下にひとつだけ響いた。いつもより、ゆっくりだった。）" },
            { speaker: "kurogane_jr", text: "「……明日は、早めに来い。」" },
            { speaker: "player", text: "「どうして？」" },
            { speaker: "kurogane_jr", text: "「静かな部室が、嫌いじゃない。……お前と二人なら、もっと。」" },
            { speaker: "player", text: "「じゃあ、早めに行く。」" }
          ]
        },
        {
          id: "sp_ren_kid",
          requires: { minRelationship: { axis: "trust", min: 60 } },
          lines: [
            { speaker: "narrator", text: "（ゲーセンの端。レンは小さな男の子の横にしゃがんで、対戦台のボタンを指していた。）" },
            { speaker: "kurogane_jr", text: "「……そこじゃない。ここ。押す前に、一回だけ息を吸う。」" },
            { speaker: "narrator", text: "（男の子の機体が、きれいに決まった。）" },
            { speaker: "player", text: "「レン、教えるの上手いんだな。」" },
            { speaker: "kurogane_jr", text: "「……上手くない。ただ、昔の自分と、同じところで詰まっていたから。」" },
            { speaker: "player", text: "「昔の自分って、どんなだったんだ？」" },
            { speaker: "kurogane_jr", text: "「……教えたら、お前、どうする。」" },
            { speaker: "player", text: "「聞いて、それでも隣にいる。」" },
            { speaker: "kurogane_jr", text: "「……そうか。」" },
            { speaker: "narrator", text: "（レンは少しだけ、目を細めた。）" },
            { speaker: "kurogane_jr", text: "「……今度、ここの続きを教える。」" },
            { speaker: "player", text: "「楽しみにしてる。」" },
            { speaker: "kurogane_jr", text: "「……ああ。来いよ。」" },
            { speaker: "player", text: "「うん。また来る。」" },
            { speaker: "narrator", text: "（レンは小さく手を上げて、画面へ戻った。その背中は、いつもより少しだけ丸くなっていた。）" },
            { speaker: "kurogane_jr", text: "「……お前、子供の相手、うまいな。」" },
            { speaker: "player", text: "「レンほどじゃない。」" },
            { speaker: "kurogane_jr", text: "「……そうか。」" },
            { speaker: "narrator", text: "（レンは、照れ隠しに画面を消した。）" }
          ]
        }
      ],
      hiddenLines: [
        { id: "hl_ren_1", text: "「二周目。……覚えている。前も、ここに立っていた。」" },
        { id: "hl_ren_2", text: "「今度は、先に話しかけてもいいか。」" }
      ],
      voice: { accentColor: "#5b5f78", emoji: "🌑" }
    },
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = root.PART1_GAME_CAST;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

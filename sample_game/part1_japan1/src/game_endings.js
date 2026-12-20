(function (root) {
  "use strict";
  root.PART1_GAME_ENDINGS = {
    registry: {
      "END-true-five": {
        id: "END-true-five",
        order: 1,
        title: "五人目の日本一",
        cardId: "epi_true",
        outcome: "true",
        requires: { outcome: "champion", clearsMin: 1 },
        tagline: "二度目の日本一は、五人の椅子で迎えた。",
        hint: "一度きりの景色を、もう一度見に行く。"
      },
      "END-hidden-observer": {
        id: "END-hidden-observer",
        order: 10,
        title: "観測者の記録",
        cardId: "epi_hidden_observer",
        outcome: "hidden",
        requires: {
          outcome: "champion",
          flags: ["屋上の約束"],
          minRelationship: { charId: "minato", axis: "trust", min: 55 }
        },
        tagline: "誰も言わない小さな変化を、あなただけが数えていた。",
        hint: "屋上の風は、見ていた人にしか分からない。"
      },
      "END-hidden-notebook": {
        id: "END-hidden-notebook",
        order: 11,
        title: "ノートの余白",
        cardId: "epi_hidden_notebook",
        outcome: "hidden",
        requires: {
          flags: ["ユキに本音"],
          minRelationship: { charId: "sena", axis: "romance", min: 45 }
        },
        tagline: "閉じたノートの余白に、名前がひとつ増えていた。",
        hint: "監督のノートは、読む人を選ぶ。"
      },
      "END-bad-burnout": {
        id: "END-bad-burnout",
        order: 20,
        title: "空になったバッテリー",
        cardId: "epi_bad_burnout",
        outcome: "bad_burnout",
        requires: { flags: ["燃え尽き"] },
        tagline: "限界まで回した先で、音が止まった。",
        hint: "休むのが下手な人ほど、最後に大きく止まる。"
      },
      "END-bad-broken": {
        id: "END-bad-broken",
        order: 21,
        title: "割れたホワイトボード",
        cardId: "epi_bad_broken",
        outcome: "bad_broken",
        requires: { flags: ["部の亀裂"] },
        tagline: "同じ部屋にいても、もう同じ絵は見えなかった。",
        hint: "消し忘れた文字が、いつまでも残っている。"
      },
      "END-bad-alone": {
        id: "END-bad-alone",
        order: 22,
        title: "独りのロッカー",
        cardId: "epi_bad_alone",
        outcome: "bad_broken",
        requires: { flags: ["孤立"] },
        tagline: "誰もいない部室で、自分の足音だけが響く。",
        hint: "気づかれないまま、置いていかれた場所。"
      },
      "END-champion-minato-rooftop": {
        id: "END-champion-minato-rooftop",
        order: 30,
        title: "屋上で交わした約束",
        cardId: "epi_minato_rooftop",
        outcome: "champion",
        requires: {
          outcome: "champion",
          minRelationship: { charId: "minato", axis: "trust", min: 75 }
        },
        tagline: "風の強い日ほど、監督の言葉は短かった。",
        hint: "屋上の手すりの前で、監督は少しだけ長く話した。"
      },
      "END-champion-sena-romance": {
        id: "END-champion-sena-romance",
        order: 31,
        title: "恋も勝ち取った日本一",
        cardId: "epi_sena_romance",
        outcome: "champion",
        requires: {
          outcome: "champion",
          minRelationship: { charId: "sena", axis: "romance", min: 60 }
        },
        tagline: "帰り道の歩幅が、少しずつ揃っていく。",
        hint: "商店街の灯りがつく頃、隣に誰かがいる。"
      },
      "END-champion-akagi-rematch": {
        id: "END-champion-akagi-rematch",
        order: 32,
        title: "次の約束",
        cardId: "epi_akagi_rematch",
        outcome: "champion",
        requires: {
          outcome: "champion",
          minRelationship: { charId: "akagi", axis: "affinity", min: 75 }
        },
        tagline: "負けても笑える相手だと、やっと分かった。",
        hint: "ゲーセンの隅で、赤城が指を鳴らしている。"
      },
      "END-champion-minato-bond": {
        id: "END-champion-minato-bond",
        order: 33,
        title: "信頼の監督",
        cardId: "epi_minato",
        outcome: "champion",
        requires: {
          outcome: "champion",
          minRelationship: { charId: "minato", axis: "trust", min: 60 }
        },
        tagline: "短い言葉の裏側で、いつも見ていてくれた。",
        hint: "ノートの最後のページは、いつも白い。"
      },
      "END-champion-sena-warm": {
        id: "END-champion-sena-warm",
        order: 34,
        title: "隣で支えた人",
        cardId: "epi_sena",
        outcome: "champion",
        requires: {
          outcome: "champion",
          minRelationship: { charId: "sena", axis: "affinity", min: 60 }
        },
        tagline: "「大丈夫、任せて」に、何度も救われた。",
        hint: "部室の棚のタオルは、まだ誰のものとも書いていない。"
      },
      "END-champion-akagi-rival": {
        id: "END-champion-akagi-rival",
        order: 35,
        title: "越えた赤城",
        cardId: "epi_akagi",
        outcome: "champion",
        requires: {
          outcome: "champion",
          minRelationship: { charId: "akagi", axis: "affinity", min: 60 }
        },
        tagline: "追いかけてきた背中が、ようやく同じ高さに見えた。",
        hint: "スマホの震えは、たぶんあいつだ。"
      },
      "END-champion-kurogane-trust": {
        id: "END-champion-kurogane-trust",
        order: 36,
        title: "認め合ったレン",
        cardId: "epi_kurogane",
        outcome: "champion",
        requires: {
          outcome: "champion",
          minRelationship: { charId: "kurogane_jr", axis: "trust", min: 60 }
        },
        tagline: "無口な一言が、いちばん長く残る。",
        hint: "対戦台の画面が、夜更けまで光っていた。"
      },
      "END-finalist-sena-romance-deep": {
        id: "END-finalist-sena-romance-deep",
        order: 37,
        title: "届かなかった帰り道",
        cardId: "epi_sena_letter",
        outcome: "finalist",
        requires: {
          outcome: "finalist",
          minRelationship: { charId: "sena", axis: "romance", min: 70 }
        },
        tagline: "言えなかった言葉ほど、あとから胸に残る。",
        hint: "タオルの端に、折り目だけの紙が挟まっていた。"
      },
      "END-finalist-kurogane-word": {
        id: "END-finalist-kurogane-word",
        order: 38,
        title: "レンの沈黙の意味",
        cardId: "epi_kurogane_past",
        outcome: "finalist",
        requires: {
          outcome: "finalist",
          minRelationship: { charId: "kurogane_jr", axis: "trust", min: 70 }
        },
        tagline: "語らない理由を、語らずに分かった。",
        hint: "古いチーム名の入ったタオルが、ロッカーの奥にあった。"
      },
      "END-finalist-minato-bond": {
        id: "END-finalist-minato-bond",
        order: 39,
        title: "背中で教えた監督",
        cardId: "epi_minato",
        outcome: "finalist",
        requires: {
          outcome: "finalist",
          minRelationship: { charId: "minato", axis: "trust", min: 60 }
        },
        tagline: "負けた日にも、ノートは次のページを開いていた。",
        hint: "短い言葉は、勝った日より長く残る。"
      },
      "END-finalist-sena-romance": {
        id: "END-finalist-sena-romance",
        order: 40,
        title: "恋も泣いた準優勝",
        cardId: "epi_sena_romance",
        outcome: "finalist",
        requires: {
          outcome: "finalist",
          minRelationship: { charId: "sena", axis: "romance", min: 60 }
        },
        tagline: "帰り道は、言葉が少なくても暖かかった。",
        hint: "並んで歩く影が、いつもより近い。"
      },
      "END-finalist-sena-warm": {
        id: "END-finalist-sena-warm",
        order: 41,
        title: "泣き虫マネージャーの横顔",
        cardId: "epi_sena",
        outcome: "finalist",
        requires: {
          outcome: "finalist",
          minRelationship: { charId: "sena", axis: "affinity", min: 60 }
        },
        tagline: "誰より先に走って、誰より後に泣いた。",
        hint: "棚のタオルは、今日も一番上に揃えてある。"
      },
      "END-finalist-akagi-rival": {
        id: "END-finalist-akagi-rival",
        order: 42,
        title: "赤城の背中が遠い",
        cardId: "epi_akagi",
        outcome: "finalist",
        requires: {
          outcome: "finalist",
          minRelationship: { charId: "akagi", axis: "affinity", min: 60 }
        },
        tagline: "悔しさを笑いに変えてくれるのは、あいつだけだ。",
        hint: "「次は俺が勝つ」の一言が、まだ画面に残っている。"
      },
      "END-finalist-kurogane-trust": {
        id: "END-finalist-kurogane-trust",
        order: 43,
        title: "言えなかったレン",
        cardId: "epi_kurogane",
        outcome: "finalist",
        requires: {
          outcome: "finalist",
          minRelationship: { charId: "kurogane_jr", axis: "trust", min: 60 }
        },
        tagline: "ヘッドホンを外さない横顔に、全部が詰まっていた。",
        hint: "「……また、やるか」の返事を、まだ考えている。"
      },
      "END-champion-none": {
        id: "END-champion-none",
        order: 46,
        title: "新しい予選の紙",
        cardId: "epi_none",
        outcome: "champion",
        requires: { outcome: "champion" },
        tagline: "特別な誰かはいない。それでも、5日間は濃かった。",
        hint: "名前の並ぶ紙を、しばらく眺めていた。"
      },
      "END-finalist-none": {
        id: "END-finalist-none",
        order: 47,
        title: "名前のない準優勝",
        cardId: "epi_none",
        outcome: "finalist",
        requires: { outcome: "finalist" },
        tagline: "名前のない関係のまま、次の紙を受け取った。",
        hint: "予選の用紙の端に、見慣れないチーム名が並んでいる。"
      }
    },
    cards: {
      epi_minato: {
        title: "監督のノート",
        text: "大会が終わって数日、部室のホワイトボードには新しい練習メニューが並んでいた。ミナトのノートは、表から見ると無機質な数字ばかりだ。けれどページをめくると、試合の日付の横に小さな丸印がひとつずつ。最後のページには、消しかけの一行があった。「ハヤトへ。期待している。」わざわざ言わないのは、きっと書いた方が重いからだ。ハヤトはノートを元の位置に戻して、少しだけ背筋を伸ばした。次に大会がある日も、あのノートは何かを待っている気がした。期待されるのは、少しだけ怖くて、少しだけ嬉しい。",
        hidden: "ミナト「……何度読んでも同じよ。でも、嬉しいわね。ふふ。」"
      },
      epi_sena: {
        title: "隣の席のタオル",
        text: "部室の棚の一番上に、ユキのタオルが畳んで置いてある。試合の日、彼女は誰よりも早く来て、誰よりも最後まで残った。「大丈夫、任せて」と言うとき、その手は少し震えていたことを、ハヤトは知っている。それでも彼女は笑う。次に試合がある日も、きっと隣にいる。そう思うと、背中を預けるのが怖くなくなった。タオルには、彼女の文字で小さく「またね」と書いてあった。その三文字だけで、次の一週間は頑張れる。タオルを棚に戻すとき、指先に小さな縫い目を見つけた。名前は書いていない。でも、誰のものかはすぐ分かった。",
        hidden: "ユキ「……またこの話、読んでるの？ えへへ、嬉しいな。」"
      },
      epi_sena_romance: {
        title: "帰り道の約束",
        text: "商店街の灯りがつく頃、二人は並んで帰った。ユキが笑うと、胸の奥が少しだけ温かくなる。隣を歩く人の輪郭は、もう前とは違って見えた。「次の休み、試合のない日にね」と、ユキが言った。並んだ歩幅が、少しずつ揃っていく。それが今は、妙に嬉しかった。約束はひとつだけ。明日も、同じ道を帰ること。灯りがひとつ消えるたびに、二人の影が近づいた。言葉にしなくても、伝わっている気がした。",
        hidden: "ユキ「……ねえ。手、つないでいい？ ……えへへ、ありがとう。」（灯りが消えた後も、歩幅は揃ったままだ。）"
      },
      epi_akagi: {
        title: "赤城からのメッセージ",
        text: "スマホが震える。赤城からだ。「次は俺が勝つ。お前も、逃げるなよ」。相変わらずだな、と笑いながら、ハヤトは返信に少し迷った。最後に送ったのは短い一行。「待ってる。次は、お前の番だ」。悔しさと、少しの安心。返信を送ると、すぐに「おう！」と返ってきた。ライバルというより、もう戦友に近い。画面を閉じても、しばらく頬が緩んでいた。返事の速さだけは、昔から変わらない。画面の向こうで、きっとまた笑っている。",
        hidden: "赤城「……おい、まだそのやり取り見返してんのか？ 次は負けねえからな！」"
      },
      epi_kurogane: {
        title: "レンの一言",
        text: "決勝のあと、レンは控室の隅で静かにヘッドホンを外した。「……お前とやって、分かったことがある」。ハヤトには、その意味がなんとなく分かった。同じ部で、同じ時間を過ごして、最後に試合で向き合った。レンはそれだけ言うと、また黙って画面へ戻る。「今度、教えてくれよ」。返事の代わりに、小さく手が振られた。無口な奴の一言は、なぜこんなに残るのだろう。次にゲーセンで会ったら、今度はこちらから声をかけよう。返事は短くても、きっと来てくれる。",
        hidden: "レン「……また、やるか？」（その視線は、もう次へ向いていた。振り返った口元が、少しだけ緩んでいた。）"
      },
      epi_none: {
        title: "名前のない関係",
        text: "大会のあとの部室は、いつもと同じだった。誰かと特別に近づいたわけでも、傷つけたわけでもない。それだけの5日間だった。だが、ホワイトボードの端には新しい予選の用紙が貼られている。「次は、誰と話そうか」。ハヤトは名前の並ぶ紙をしばらく眺めていた。誰かと近づくのは、まだ先かもしれない。だが、次は自分から動こう。そう思えた。紙の端に、鉛筆で小さく丸がついていた。誰の丸かは、まだ分からない。それでも、行く理由にはなった。",
        hidden: "今度こそ、誰かの名前を覚えてもらおう。そう思って、ハヤトは最初の一歩を踏み出した。……いや、まずは名前を呼ぶところからだ。"
      },
      epi_true: {
        title: "五人目の椅子",
        text: "部室には、いつからか椅子が五脚並んでいた。ひとつは監督用の硬い椅子、ひとつはユキがいつも拭いている丸椅子。残りの三脚は、座る人が入れ替わる。その日、ハヤトは初めて、自分の椅子を決めた。窓際の、少し軋むやつだ。全員が揃うと、部屋は狭くて、うるさくて、どうしようもなく落ち着く。「五人で、また行こう」。誰が言ったかは分からない。けれど全員が、同じ方向を見ていた。窓際の椅子は、翌日から誰かの定位置になった。それを見て、ハヤトは少しだけ笑った。その夜、部室の電気を消したのはハヤトだった。椅子をひとつずつ戻しながら、名前を心の中で呼んだ。ミナト、ユキ、赤城、レン。そして、俺。五つ数え終わると、部屋が少しだけ広くなった気がした。",
        hidden: "ミナト「……椅子の場所、覚えたわね。次は名前を書いておきなさい。そうすれば、誰も迷わない。」"
      },
      epi_hidden_observer: {
        title: "観測者のメモ",
        text: "ハヤトのメモ帳には、誰にも見せていない走り書きがある。ユキが包帯を替えた回数、赤城が帰り道に走った周回数、レンが画面を消した時刻。書き出すつもりはなかった。ただ、気づいてしまったのだ。誰も言わない小さな変化は、誰かが見ていないと消えてしまう。ページの最後にハヤトは書いた。「みんな、思ったより頑張っている」。その一行だけは、消さずにおいた。見ているだけでは足りない。次は、声をかけよう。メモの下にそう書き足した。",
        hidden: "メモの裏に、別の字で「見てくれてありがとう」とあった。誰の字かは分からない。"
      },
      epi_hidden_notebook: {
        title: "ノートの余白",
        text: "ミナトのノートの余白には、数字の列に混じって、ぽつりぽつりと短い言葉が書かれている。「ユキ、笑いすぎ」。「赤城、無理しすぎ」。「レン、もう少し休め」。そして最後の行。「ハヤト、迷いが減った」。監督は選手を比べない。だが、全員の名前を、ちゃんと同じだけ書いている。ハヤトはページを閉じて、そっと棚に戻した。これは、読んだこと自体を言わない方がいい。ミナトは何も言わず、新しいページを開いた。余白はまだ、たくさんある。",
        hidden: "ミナト「……返すのは早いのね。で、何か分かった？」"
      },
      epi_bad_burnout: {
        title: "空になったバッテリー",
        text: "目が覚めても、体が起きなかった。天井のシミを数えて、ようやく時刻を思い出す。コントローラーは床に落ちたままで、画面は暗い。誰かからの通知が溜まっているのに、指が伸びなかった。無理をしている自覚はあった。それでも止まらなかったのは、止まったら何かが終わる気がしたからだ。窓の外で、部室の灯りが消えるのが見えた。今日は、休もう。そう思えるまでに、少し時間がかかった。カーテンの隙間から、朝の光が差し込んでいた。何もしない日を作るのが、一番難しい。枕元のメモを握りしめて、しばらく天井を見ていた。休むのも練習。なら、今日はしっかり練習しよう。そう決めたら、少しだけ体が軽くなった。",
        hidden: "翌朝、枕元にスポーツドリンクと短いメモ。「休むのも練習。ミナト」"
      },
      epi_bad_broken: {
        title: "割れたホワイトボード",
        text: "ホワイトボードの端が欠けていた。誰かがぶつかったとき、誰も何も言わなかった。消し忘れた文字が、いつまでも残っている。ユキは笑っていない。赤城は来ない。レンはヘッドホンをつけたままだ。同じ部屋にいても、もう同じ絵は見えなかった。ハヤトはマーカーを握って、何か書こうとして、やめた。言葉にすれば、戻れなくなる気がした。埃が、静かに積もっていく。欠けた角を、ハヤトはしばらく指でなぞっていた。誰から話しかければ、戻るのだろう。",
        hidden: "数日後、欠けた角だけが綺麗に補修されていた。誰がやったのかは、今も分からない。"
      },
      epi_bad_alone: {
        title: "独りのロッカー",
        text: "ロッカールームに、靴は一足だけだった。自分の足音が、やけに大きく響く。自販機の唸りが止むと、本当に静かだった。誰かを傷つけたわけではない。ただ、声をかけなかった。忙しいふりをして、目を合わせなかった。それだけの積み重ねで、人はこんなに遠くなる。ロッカーの中で、新品のタオルが畳んであるのを見つけた。誰が入れたのかは、書いていなかった。ロッカーの扉を閉めると、また静かになった。声を出す準備だけが、ずっと残っている。",
        hidden: "タオルの端に、糸で小さく「ハヤト」と縫ってあった。"
      },
      epi_minato_rooftop: {
        title: "屋上の約束",
        text: "屋上の手すりに凭れて、ミナトは夕暮れの街を見ていた。「ここから見ると、アリーナが小さく見えるわね」。ハヤトは隣に立った。風が強くて、言葉は半分飛ばされた。それでも、聞き逃せない一言があった。「たまには、立ち止まって見るのも悪くないわ」。「次も、ここから見ますか」。監督は答えず、少しだけ口元を緩めた。短い人だ。けれど、その短さを覚えていられるのは、たぶん一生だ。風が止んだ一瞬、監督は何か言いかけて、やめた。その続きを、いつか聞きたい。風がまた強くなった。監督は黙って、ハヤトの方を向いた。何も言わないのが、この人の一番長い言葉なのだと、今なら分かる。",
        hidden: "ミナト「また来なさい。次は、あなたが下から見せる番よ。」"
      },
      epi_sena_letter: {
        title: "ユキの手紙",
        text: "タオルの端に、折り目だけの紙が挟まっていた。開くと、ユキの丸い字が並んでいる。「水分、忘れずに。追い込むのはいいけど、倒れたら叱ります」。最後に、小さく付け足しがあった。「試合の日って、なんか、泣きたくなるんだよね。私だけかな」。ハヤトは紙を折り直して、ポケットに入れた。返事は、次に顔を合わせたとき、言葉で返そう。字にすると、きっと全部見られてしまうから。ポケットの紙は、家に帰っても捨てられなかった。返事を考えるたび、少し笑ってしまう。",
        hidden: "ユキ「……あ、あの手紙！ 返事、まだいいよ！ 忘れて！ ……忘れないでね。」"
      },
      epi_akagi_rematch: {
        title: "次の約束",
        text: "ゲーセンの隅で、赤城が指を鳴らした。「次は負けねえからな。準備しとけよ」。画面には対戦成績が並んでいる。ハヤトの勝ち数が、ひとつだけ上だ。赤城はそれを指差して、悔しそうに笑った。「このひとつ、次で潰すからな」。帰り際、奢る番だと言われてドリンクを渡された。冷たい缶の感触に、なぜか少しだけ、胸が熱くなった。この悔しさを、ずっと覚えていてほしい。そう思った。缶を握りしめて、ハヤトは小さく「次はな」とつぶやいた。声は、届いていたはずだ。",
        hidden: "赤城「奢りって言ったけど、次負けたらお前の番だからな！ 覚えとけ！」"
      },
      epi_kurogane_past: {
        title: "レンの過去",
        text: "ロッカーの奥から、古いタオルが出てきた。見覚えのないチーム名が刺繍されている。レンは少し黙って、それから短く言った。「前のチーム。……もうないけど」。それ以上は聞けなかった。聞かなくても、分かった。無口なのは、語る言葉を選んでいるからではなく、語ったところで変わらないと知っているからだ。「今のチームは、あるだろ」。ハヤトが言うと、レンは顔を上げて、小さくうなずいた。タオルは洗って返した。次に会ったとき、レンは少しだけ長く話した。ロッカーの扉を閉めると、古いチーム名はもう見えなかった。今のチーム名は、ちゃんとここにある。レンがそう思ってくれているなら、いい。",
        hidden: "レン「……そのタオル、洗っておけよ。まだ使うから。」"
      }
    },
    galleryHints: {
      "END-true-five": "もう一度、あの景色へ。今度は五人の椅子で。",
      "END-hidden-observer": "誰も気づかない変化を、あなただけが数えていた。",
      "END-hidden-notebook": "ノートの余白にだけ残された、短い名前。",
      "END-bad-burnout": "限界の先で、音が止まる。",
      "END-bad-broken": "同じ部屋なのに、同じ絵が見えない。",
      "END-bad-alone": "靴が一足だけのロッカールーム。",
      "END-champion-minato-rooftop": "屋上の風と、短い約束。",
      "END-champion-sena-romance": "帰り道の歩幅が、揃っていく。",
      "END-champion-akagi-rematch": "「次は負けない」の一言。",
      "END-champion-minato-bond": "短い言葉の、長い意味。",
      "END-champion-sena-warm": "一番上の棚の、畳まれたタオル。",
      "END-champion-akagi-rival": "追いかけた背中が、同じ高さに。",
      "END-champion-kurogane-trust": "無口な一言の重さ。",
      "END-finalist-sena-romance-deep": "タオルの端に挟まった、折り目の紙。",
      "END-finalist-kurogane-word": "ロッカーの奥の、古いチーム名。",
      "END-finalist-minato-bond": "負けた日にも開かれた、次のページ。",
      "END-finalist-sena-romance": "言葉の少ない帰り道。",
      "END-finalist-sena-warm": "誰より先に走って、誰より後に泣いた。",
      "END-finalist-akagi-rival": "画面に残った、次への宣戦布告。",
      "END-finalist-kurogane-trust": "外されないヘッドホン。",
      "END-champion-none": "名前の並ぶ紙と、まだ知らない関係。",
      "END-finalist-none": "次は、自分から動こう。そう思えた。"
    },
    vignettes: [
      {
        id: "vig_minato_notebook",
        title: "ノートの横顔",
        requires: { tickMin: 2 },
        lines: [
          { speaker: "narrator", text: "（夜の部室。ホワイトボードの灯りだけがついている。ミナトは机でノートを開いたまま、万年筆を止めていた。）" },
          { speaker: "minato", text: "「……起きていたの。静かにしてほしいのだけれど」" },
          { speaker: "player", text: "「すみません。灯りがついていたので」" },
          { speaker: "minato", text: "「いいわ。ちょうど、書き足すのをやめたところ」" },
          { speaker: "narrator", text: "（ノートを閉じる音が、やけに小さく聞こえた。残された一行は、ハヤトの名前の途中で止まっているように見えた。）" }
        ]
      },
      {
        id: "vig_sena_bandage",
        title: "絆創膏の理由",
        requires: { tickMin: 4, tickMax: 14 },
        lines: [
          { speaker: "narrator", text: "（用具室の前。ユキが手早く指先を隠した。）" },
          { speaker: "player", text: "「その手、どうしたんだ」" },
          { speaker: "sena", text: "「え？ ああ、これ。機材の整備で、ちょっと。大丈夫、任せて」" },
          { speaker: "player", text: "「任せる以前に、心配くらいさせてくれ」" },
          { speaker: "sena", text: "「……ふふ。じゃあ、一つだけ。絆創膏、貼るの下手なんだ。手伝ってくれる？」" },
          { speaker: "narrator", text: "（差し出された指は、思ったより小さくて、少しだけ冷たかった。）" }
        ]
      },
      {
        id: "vig_akagi_night_run",
        title: "赤城の夜走",
        requires: { tickMin: 3, flagsAny: ["ライバル遭遇"] },
        lines: [
          { speaker: "narrator", text: "（アリーナの外周。照明は落ちているのに、走る足音がする。）" },
          { speaker: "akagi", text: "「……はっ。……はっ。くそ、まだ全然だ」" },
          { speaker: "player", text: "「赤城。こんな時間まで」" },
          { speaker: "akagi", text: "「お前か。……負けたまま寝るのが、性に合わなくてな」" },
          { speaker: "akagi", text: "「先に行ってろ。俺は、もう少しだけ走る」" },
          { speaker: "narrator", text: "（背中越しの悔しさは、ハヤトの胸にも、少しだけ刺さった。）" }
        ]
      },
      {
        id: "vig_ren_arcade",
        title: "レンの対戦台",
        requires: { tickMin: 3 },
        lines: [
          { speaker: "narrator", text: "（ゲーセンの隅。レンの前の台に、コインが二枚置かれている。）" },
          { speaker: "kurogane_jr", text: "「……来ると思った」" },
          { speaker: "player", text: "「待ってたのか？」" },
          { speaker: "kurogane_jr", text: "「待ってない。……暇だっただけだ」" },
          { speaker: "narrator", text: "（レンはコインを一枚、自分の台に滑らせた。もう一枚は、ハヤトの方へ押してきた。）" }
        ]
      },
      {
        id: "vig_rooftop_wind",
        title: "屋上の風",
        requires: { tickMin: 8, flagsAny: ["準決勝突破"] },
        lines: [
          { speaker: "narrator", text: "（屋上。手すりの向こうに、アリーナの明かりが見える。）" },
          { speaker: "minato", text: "「ここにいたの。探したわよ」" },
          { speaker: "player", text: "「すみません、風に当たりたくて」" },
          { speaker: "minato", text: "「いいことよ。……あそこまで、あと少しだからね」" },
          { speaker: "narrator", text: "（監督は指を差しただけで、それ以上は何も言わなかった。夕暮れが、二人の影を長く伸ばしていた。）" }
        ]
      },
      {
        id: "vig_sena_locker",
        title: "ロッカーのメモ",
        requires: { tickMin: 6 },
        lines: [
          { speaker: "narrator", text: "（ロッカーを開けると、見覚えのない付箋が貼ってあった。）" },
          { speaker: "narrator", text: "（「水分、忘れずに。勝手に補充済みです。ユキ」）" },
          { speaker: "player", text: "「……ほんと、そういうのだけは早いんだよな」" },
          { speaker: "narrator", text: "（付箋の下には、新品のタオルと、なぜか飴がひとつ。全部を片付ける気には、なれなかった。）" }
        ]
      },
      {
        id: "vig_akagi_injury",
        title: "隠した手当て",
        requires: { tickMin: 10, tickMax: 20 },
        lines: [
          { speaker: "narrator", text: "（控室の裏。赤城が袖をまくって、手首に包帯を巻いていた。）" },
          { speaker: "player", text: "「それ、いつから」" },
          { speaker: "akagi", text: "「……見るなよ。大したことじゃない」" },
          { speaker: "player", text: "「大したことだろ。手当てくらい、手伝う」" },
          { speaker: "akagi", text: "「……頼む。誰にも言うなよ。特に、あの監督には」" },
          { speaker: "narrator", text: "（強がりの手首は、思ったより細くて、熱を持っていた。）" }
        ]
      },
      {
        id: "vig_five_chairs",
        title: "五つの椅子",
        requires: { tickMin: 12 },
        lines: [
          { speaker: "narrator", text: "（部室に、椅子が五脚並んでいる。ひとつだけ、少し軋む。）" },
          { speaker: "minato", text: "「椅子の数、増やしたの。誰かさんが立ったまま話すから」" },
          { speaker: "sena", text: "「座って話そ？ 長くなるかもだし」" },
          { speaker: "akagi", text: "「俺の椅子、どれだ？ 勝手に座るぞ」" },
          { speaker: "kurogane_jr", text: "「……窓際が、落ち着く」" },
          { speaker: "narrator", text: "（それぞれの場所が、いつの間にか決まっていた。誰も宣言していないのに。）" }
        ]
      }
    ]
  };
  if (typeof module !== "undefined" && module.exports) module.exports = root.PART1_GAME_ENDINGS;
})(typeof globalThis !== "undefined" ? globalThis : this);

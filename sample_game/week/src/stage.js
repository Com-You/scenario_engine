/**
 * 物語の演出表。どの行動でどの表情をするか、どこで場所が変わるかだけを持つ。
 * 物語の文章と分岐は data/stories/part1_week.json にある。
 */
(function (root) {
  "use strict";

  // 場面 → 行動=行動する役の表情/好意的な反応の表情/冷たい反応の表情
  const MOODS = {
    mon_bracket: "promise=serious/grin/angry fear=sad/serious/angry five=grin/grin/serious",
    mon_arcade: "tell=sad/gentle/gentle dodge=serious/gentle/sad notice=serious/shy/tired",
    mon_walk: "spill=sad/gentle/surprise smile=smile/gentle/smile turn=grin/smile/serious",
    tue_room: "push=serious/serious/sad ease=gentle/gentle/sad past=sad/serious/surprise",
    tue_wrist: "beg=sad/closed/serious bluff=angry/serious/angry accept=shy/gentle/serious",
    tue_evening: "yuki=smile/smile/tired akagi=grin/shy/serious ren=serious/gentle/normal alone=serious/gentle/angry",
    wed_menu: "propose=serious/gentle/serious obey=tired/gentle/sad shout=angry/sad/serious",
    wed_signal: "teach=gentle/serious/sad distance=serious/grin/sad leave=sad/sad/shout",
    wed_tape: "coach=serious/serious/sad secret=gentle/shy/sad hayato=serious/serious/angry",
    thu_morning: "stop=serious/shy/angry share=smile/shy/tired ignore=sad/tired/sad",
    thu_roof: "confess_injury=serious/serious/shout hide=grin/grin/serious feeling=shy/gentle/surprise",
    thu_coach: "past=sad/sad/serious choose=gentle/serious/sad shield=serious/gentle/angry",
    fri_before: "full=serious/grin/serious worry=sad/gentle/angry fist=serious/smile/serious",
    fri_after: "entrust=smile/serious/sad alone=closed/sad/shout love=shy/smile/sad",
    fri_night: "afraid=sad/gentle/smile cold=serious/sad/angry beside=shy/shy/sad",
    sat_circle: "truth=sad/gentle/surprise plan=serious/serious/angry resign=closed/serious/shout",
    sat_evening: "yuki=smile/cry/sad akagi=smile/shy/sad ren=grin/gentle/serious alone=serious/gentle/serious",
    sat_yuki: "love=shy/shy/sad future=smile/smile/normal cheer=smile/smile/smile",
    sat_akagi: "love=shy/shy/sad tactics=grin/grin/serious ren=gentle/smile/sad",
    sat_ren: "love=shy/shy/sad vow=serious/grin/sad name=sad/gentle/sad",
    sun_room: "serious=serious/grin/angry stay=gentle/smile/serious key=sad/sad/shout",
    sun_final: "attack=shout wait=serious voice=shout",
  };

  // 場面が始まったときの表情。書かれていない役は normal
  const OPENING = {
    mon_arcade: { kurogane_jr: "closed" }, mon_walk: { sena: "tired" }, tue_room: { player: "sad" },
    tue_wrist: { akagi: "sad" }, wed_menu: { sena: "tired", minato: "serious" }, wed_tape: { akagi: "tired" },
    thu_morning: { sena: "closed" }, thu_coach: { kurogane_jr: "sad" }, fri_before: { akagi: "serious", player: "serious" },
    fri_after: { akagi: "sad" }, sat_circle: { minato: "serious" }, sun_room: { kurogane_jr: "serious", player: "serious" },
  };

  // 行き先を選ぶ場面では、選んだ行動で場所が変わる
  const MOVES = {
    "tue_evening/yuki": ["部室", "夕方"], "tue_evening/akagi": ["アリーナ外周", "夕方"],
    "tue_evening/ren": ["ゲーセン", "夜"], "tue_evening/alone": ["練習場", "夜"],
    "sat_evening/yuki": ["屋上", "夕方"], "sat_evening/akagi": ["アリーナ外周", "夕方"],
    "sat_evening/ren": ["ゲーセン", "夜"], "sat_evening/alone": ["練習場", "夕方"],
  };

  // 結末と後日談の舞台。後ろの項目は、その言葉が出たところで場所を変える
  const ENDINGS = {
    collapse: { at: ["アリーナ控室", "夕方"], turn: [/病院[へで]/, "病院", "夜"], moods: { sena: "tired", player: "sad", akagi: "shout", minato: "serious" } },
    broken: { at: ["部室", "夜"], moods: { sena: "sad", player: "sad", akagi: "sad", kurogane_jr: "closed", minato: "closed" } },
    player_sena: { at: ["帰り道", "夜"], moods: { sena: "smile", player: "shy" }, lose: { sena: "cry", player: "cry" } },
    player_akagi: { at: ["アリーナ外周", "夜"], moods: { akagi: "grin", player: "smile" }, lose: { akagi: "cry", player: "sad" }, loseAt: ["商店街", "夜"] },
    player_ren: { at: ["アリーナ控室", "夕方"], moods: { kurogane_jr: "gentle", player: "smile" }, lose: { kurogane_jr: "gentle", player: "cry" } },
    ren_sena: { at: ["商店街", "夜"], moods: { sena: "smile", kurogane_jr: "gentle", player: "gentle" }, loseAt: ["帰り道", "夜"] },
    five: { at: ["部室", "夜"], moods: { sena: "smile", player: "smile", akagi: "grin", kurogane_jr: "gentle", minato: "gentle" } },
    ren_gone: { at: ["部室", "朝"], moods: { sena: "sad", player: "sad", akagi: "sad" } },
    plain: { at: ["練習場", "朝"], moods: { player: "smile", minato: "gentle", akagi: "gentle" }, lose: { player: "serious", akagi: "gentle" }, loseAt: ["部室", "朝"] },
  };
  const EPILOGUE = {
    "sena/open": { at: ["部室", "放課後"], moods: { sena: "smile" } }, "sena/silent": { at: ["部室", "朝"], moods: { sena: "tired" } },
    "akagi/healed": { at: ["病院", "昼"], moods: { akagi: "grin" } }, "akagi/worse": { at: ["病院", "昼"], moods: { akagi: "sad" } },
    "ren/stay": { at: ["居間", "夜"], moods: { kurogane_jr: "serious" } }, "ren/leave": { at: ["帰り道", "夜"], moods: { player: "sad", kurogane_jr: "sad" } },
    "ren/unsure": { at: ["アリーナの裏", "夕方"], moods: { player: "normal", kurogane_jr: "closed" } },
    "coach/gone": { at: ["部室", "夕方"], moods: { player: "sad", sena: "sad", akagi: "sad" } }, "coach/told": { at: ["練習場", "放課後"], moods: { minato: "shy", player: "grin" } },
    "coach/silent": { at: ["部室", "夕方"], moods: { minato: "closed", player: "normal" } },
  };
  const EPILOGUE_TITLES = { sena: "ユキのその後", akagi: "赤城のその後", ren: "レンのその後", coach: "ミナトのその後" };
  const RESULT_MOODS = {
    win: { player: "smile", kurogane_jr: "gentle", minato: "gentle", akagi: "shout", sena: "cry" },
    lose: { player: "cry", kurogane_jr: "gentle", minato: "gentle", akagi: "sad", sena: "cry" },
  };

  /**
   * 試合。相手の動き（tell）を読み、合う手を選ぶ。hint は、物語で知ったことがあるときだけ見える。
   * 手の組み合わせ: 大振り=よける、速い突き=受ける、構え直し=踏み込む
   */
  const DUELS = {
    region_match: {
      foe: "rival", foeName: "去年の三位", title: "地区予選",
      lead: "相手の動きをよく見て、手を選ぶ。",
      rounds: [
        { move: "dodge", tell: "相手の右腕が、頭より高く上がった。大きく振り下ろすつもりだ。" },
        { move: "strike", tell: "空振りした相手が、よろけて足を引いた。構えが戻っていない。" },
        { move: "guard", tell: "相手の肘が、ぴたりと脇についた。短い突きが来る。" },
      ],
    },
    semi_match: {
      foe: "akagi", foeName: "赤城リョウタ", title: "準決勝",
      lead: "赤城は速い。迷えば、先に打たれる。",
      rounds: [
        { move: "guard", tell: "赤城機が、床すれすれまで沈んだ。拳は胸の前から動かない。", hint: { flag: "tue_akagi", text: "一緒に走った夜を思い出す。赤城は沈んだ直後、いちばん速い一発を出す。" } },
        { move: "strike", tell: "打ち終えた右腕が、なかなか戻らない。", hint: { flag: "injury_player", text: "右手首をかばっている。戻りが遅いのは、誘いじゃない。" } },
        { move: "dodge", tell: "「これで決める！」赤城機が、体ごと右腕を後ろに引いた。" },
      ],
    },
    final_match: {
      foe: "kurogane_jr", foeName: "黒羽レン", title: "決勝",
      lead: "レンは静かだ。動きの前ぶれが、ほとんどない。",
      rounds: [
        { move: "guard", tell: "レン機は動かない。ただ、右肩だけが、ほんの少し前に出た。", hint: { flag: "ren_taught", text: "水曜にレンが教えてくれた。合図の前に肩が出るのは、速い突きの癖だ。" } },
        { move: "dodge", tell: "レン機の左足が、後ろへ大きく滑った。腰が、深くねじれていく。", hint: { flag: "tue_ren", text: "ゲーセンで見た形だ。溜めた分だけ、大きいのが来る。" } },
        { move: "strike", tell: "レン機が半歩下がり、両腕をゆっくり下ろした。静かすぎる。", hint: { flag: "akagi_tactics", text: "赤城が小石を並べて見せてくれた。下がった直後だけ、胸が空く。" } },
      ],
    },
  };

  const DAY_NAMES = ["", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日", "日曜日"];

  function moodsOf(scene, option) {
    const found = new RegExp(`(?:^| )${option}=([a-z/]+)`).exec(MOODS[scene] || "");
    const [act = "normal", warm = "gentle", cool = "sad"] = found ? found[1].split("/") : [];
    return { act, warm, cool };
  }

  root.WEEK_STAGE = {
    moodsOf, MOODS, OPENING, MOVES, ENDINGS, EPILOGUE, EPILOGUE_TITLES, RESULT_MOODS, DUELS, DAY_NAMES,
  };
})(typeof window === "undefined" ? globalThis : window);

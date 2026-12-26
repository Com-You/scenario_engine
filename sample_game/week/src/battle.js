/**
 * 3D戦闘（battle/dist/battle.html）を画面に埋め込み、試合の内容を渡して結果を受け取る。
 *
 * 一週間で積み上げた信頼と調子は、相手の腕前と自分の機体の力になる。
 */
(function (root) {
  "use strict";

  const TRUST = [
    { from: "sena", skill: "armorHandling", label: "ユキの整備", effect: "装甲が長くもつ" },
    { from: "akagi", skill: "mobilityControl", label: "赤城との外周", effect: "機体が速く動く" },
    { from: "kurogane_jr", skill: "meleeMastery", label: "レンとの稽古", effect: "刃と格闘が強くなる" },
    { from: "minato", skill: "fireControl", label: "ミナトの指示", effect: "狙いが定まる" },
  ];
  // 相手の腕前。100 が最も弱い
  const RANK = { region_match: 97, semi_match: 85, final_match: 62 };
  const ACCENT = { player: "#5aa9ff", sena: "#ffb3c7", akagi: "#ff7b47", kurogane_jr: "#a9a4ff", minato: "#7fd6c2", rival: "#ffd058" };

  // flag があるものは、物語で知ったときだけ聞こえる
  const VOICES = {
    region_match: [
      { who: "minato", text: "足を止めないで。横に動きながら撃ちなさい。", after: 3 },
      { who: "sena", text: "ハヤト、効いてるよ！", at: 0.6 },
      { who: "player", text: "懐が空いた……次で決める！", at: 0.3 },
    ],
    semi_match: [
      { who: "akagi", text: "まだまだ！　こっちから行くぞ！", after: 3 },
      { who: "player", text: "一緒に走った夜と同じだ。沈んだあとに、突っ込んでくる。", after: 9, flag: "tue_akagi" },
      { who: "player", text: "右手首をかばってる……。それでも、手は抜かない。", at: 0.7, flag: "injury_player" },
      { who: "akagi", text: "はっ、やるじゃねえか！", at: 0.4 },
    ],
    final_match: [
      { who: "player", text: "撃つ前に、右肩が出る。レンが教えてくれた癖だ。", after: 5, flag: "ren_taught" },
      { who: "player", text: "ゲーセンで見た動きだ。溜めたら、大きいのが来る。", after: 13, flag: "tue_ren" },
      { who: "player", text: "赤城の小石の通りだ。下がった直後が空く！", at: 0.75, flag: "akagi_tactics" },
      { who: "kurogane_jr", text: "……強くなったな。", at: 0.5 },
      { who: "player", text: "お前に勝つために、来たんだ！", at: 0.3 },
    ],
  };

  let page = "";
  function pageUrl() {
    if (!page) {
      const html = JSON.parse(document.getElementById("battle-page").textContent);
      page = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    }
    return page;
  }

  const levelOf = (value) => (value >= 70 ? 3 : value >= 62 ? 2 : value >= 56 ? 1 : 0);

  /** 物語のいまの状態から、試合の内容と、見せるための「積み上げた力」を作る。 */
  function prepare(id, run, { cast, art }) {
    const { feelings, stats, flags } = run.state;
    const boosts = TRUST.map((t) => ({ ...t, level: levelOf(feelings[`${t.from}>player`]) }));
    const form = Math.max(-15, Math.min(15, Math.round((stats.form - 50) * 0.6)));
    const skills = Object.fromEntries(boosts.map((b) => [b.skill, b.level]));
    skills.thermalManagement = Math.max(0, Math.min(3, Math.floor((stats.form - 40) / 10)));
    const inner = (who) => art.portrait(who, "serious").replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");
    const people = Object.fromEntries(cast.map((c) => [c.id, { name: c.name, accent: ACCENT[c.id], svg: inner(c.id) }]));
    people.rival = { name: "去年の三位", accent: ACCENT.rival, svg: "" };
    const voices = VOICES[id].filter((v) => !v.flag || flags.has(v.flag)).map(({ flag, ...voice }) => voice);
    return { boosts, form, request: { type: "start", id, rank: Math.min(100, RANK[id] + form), skills, people, voices } };
  }

  /**
   * 試合をして結果を待つ。{won, own, foe} か、途中でやめたときは {quit: true} を返す。
   * 3D を動かせない環境では例外になる。
   */
  function play({ host, request, volume, alive }) {
    return new Promise((done, fail) => {
      const frame = document.createElement("iframe");
      frame.title = "試合";
      frame.allow = "autoplay *; fullscreen *; gamepad *";
      const quit = document.createElement("button");
      quit.type = "button";
      quit.className = "battle-quit";
      quit.textContent = "中断";
      const close = (settle, value) => {
        removeEventListener("message", listen);
        clearInterval(watch);
        clearTimeout(limit);
        host.replaceChildren();
        host.hidden = true;
        host.classList.remove("is-battle");
        settle(value);
      };
      const listen = ({ source, data }) => {
        if (source !== frame.contentWindow || !data) return;
        if (data.type === "ready") frame.contentWindow.postMessage({ ...request, sound: volume }, "*");
        else if (data.type === "started") { clearTimeout(limit); frame.focus(); }
        else if (data.type === "result") close(done, { won: data.won, own: data.own, foe: data.foe });
        else if (data.type === "failed") close(fail, new Error(data.message));
      };
      // タイトルへ戻ったときは、試合も片付ける
      const watch = setInterval(() => { if (!alive()) close(done, { quit: true }); }, 500);
      const limit = setTimeout(() => close(fail, new Error("準備が終わりませんでした")), 90000);
      addEventListener("message", listen);
      quit.addEventListener("click", () => close(done, { quit: true }));
      host.classList.add("is-battle");
      host.replaceChildren(frame, quit);
      host.hidden = false;
      frame.src = pageUrl();
    });
  }

  root.WeekBattle = { prepare, play };
})(typeof window === "undefined" ? globalThis : window);

/**
 * 試合。相手の動きを読んで手を選び、動く印を真ん中で止める。
 *
 * 3回の打ち合いの点（-3〜6）を返す。物語の勝ち負けは変えず、ハヤトの調子だけに効く。
 */
(function (root) {
  "use strict";

  const MOVES = [
    { id: "strike", label: "踏み込む", note: "構えが崩れた相手に" },
    { id: "dodge", label: "よける", note: "大振りに" },
    { id: "guard", label: "受ける", note: "速い突きに" },
  ];
  const GOOD = {
    strike: { hit: "ハヤト機の拳が、判定板のすぐ横をとらえた。", graze: "踏み込んだ。拳は肩の装甲をかすめた。" },
    dodge: { hit: "紙一重でかわし、空いた脇に一発を返した。", graze: "かわした。だが、体勢を立て直すのがやっとだった。" },
    guard: { hit: "腕で受け止め、そのまま押し返した。", graze: "受けた。衝撃で半歩、下がった。" },
  };
  const BAD = {
    strike: "踏み込んだところへ、相手の拳がまともに入った。",
    dodge: "よけた先に、相手はもう回り込んでいた。",
    guard: "固めた腕の上から、押し切られた。",
  };

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  /** 調子への効果に直す。外してばかりなら下がり、読み切れば上がる。 */
  const duelEffect = (points) => ({ stats: { form: Math.max(-3, Math.min(5, points - 1)) } });

  async function playDuel({ host, duel, flags, art, sound, calm, alive, playerName }) {
    host.hidden = false;
    host.innerHTML = `
      <header><p class="duel-title"></p><p class="duel-lead"></p></header>
      <div class="duel-field" aria-hidden="true">
        <div class="duel-mecha is-me">${art.mecha("player")}</div>
        <div class="duel-spark"></div>
        <div class="duel-mecha is-foe">${art.mecha(duel.foe)}</div>
      </div>
      <div class="duel-names"><span class="duel-me"></span><span class="duel-score" aria-label="打ち合いの結果"></span><span class="duel-foe"></span></div>
      <div class="duel-panel">
        <p class="duel-text" aria-live="polite"></p><p class="duel-hint" hidden></p>
        <div class="duel-gauge" hidden><span class="duel-zone"></span><span class="duel-best"></span><span class="duel-mark"></span></div>
        <div class="duel-moves"></div>
      </div>`;
    const $ = (name) => host.querySelector(`.duel-${name}`);
    $("title").textContent = duel.title;
    $("lead").textContent = duel.lead;
    $("me").textContent = playerName;
    $("foe").textContent = duel.foeName;
    const field = $("field");
    const text = $("text");
    const marks = duel.rounds.map(() => "・");
    const showScore = () => { $("score").textContent = marks.join(" "); };
    showScore();

    const buttons = (items) => new Promise((done) => {
      const box = $("moves");
      box.replaceChildren(...items.map((item, i) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = item.id === "skip" ? "quiet" : "move";
        button.dataset.key = String(i + 1);
        const strong = document.createElement("strong");
        strong.textContent = item.label;
        button.append(strong);
        if (item.note) { const small = document.createElement("small"); small.textContent = item.note; button.append(small); }
        button.addEventListener("click", () => { box.replaceChildren(); done(item.id); }, { once: true });
        return button;
      }));
    });

    /** 往復する印を止める。真ん中に近いほどよい。0〜1 を返す。 */
    const gauge = async () => {
      const bar = $("gauge");
      const mark = $("mark");
      bar.hidden = false;
      const period = calm ? 3200 : 1700;
      const from = performance.now();
      let at = 0;
      let running = true;
      const tick = (now) => {
        if (!running || !alive()) return;
        const phase = ((now - from) % period) / period;
        at = phase < 0.5 ? phase * 2 : 2 - phase * 2;
        mark.style.left = `${at * 100}%`;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      text.textContent = "いまだ。真ん中で止めろ！";
      await buttons([{ id: "stop", label: "打つ！" }]);
      running = false;
      await wait(250);
      bar.hidden = true;
      return 1 - Math.abs(at - 0.5) * 2;
    };

    const act = async (name) => {
      field.dataset.act = name;
      await wait(calm ? 250 : 520);
      delete field.dataset.act;
    };

    let points = 0;
    text.textContent = "相手の動きを読んで、合う手を選ぶ。読めたら、印を真ん中で止める。";
    const how = await buttons([{ id: "go", label: "試合を始める" }, { id: "skip", label: "読むだけで進む" }]);
    if (how === "skip" || !alive()) { host.hidden = true; return null; }

    for (const [i, round] of duel.rounds.entries()) {
      text.textContent = round.tell;
      field.dataset.pose = round.move;
      const known = round.hint && flags.has(round.hint.flag);
      $("hint").hidden = !known;
      if (known) $("hint").textContent = round.hint.text;
      const chosen = await buttons(MOVES);
      if (!alive()) return null;
      $("hint").hidden = true;
      if (chosen === round.move) {
        const aim = await gauge();
        if (!alive()) return null;
        const hit = aim >= 0.72;
        points += hit ? 2 : 1;
        marks[i] = hit ? "◎" : "○";
        text.textContent = GOOD[chosen][hit ? "hit" : "graze"];
        sound.fx(hit ? "hit" : "block");
        await act(hit ? "me-hit" : "me-graze");
      } else {
        points -= 1;
        marks[i] = "×";
        text.textContent = BAD[chosen];
        sound.fx("miss");
        await act("foe-hit");
      }
      delete field.dataset.pose;
      showScore();
      if (!alive()) return null;
      await buttons([{ id: "next", label: i < duel.rounds.length - 1 ? "次の打ち合いへ" : "続きを読む" }]);
      if (!alive()) return null;
    }
    host.hidden = true;
    return points;
  }

  root.WeekDuel = { playDuel, duelEffect, MOVES };
})(typeof window === "undefined" ? globalThis : window);

/**
 * 「鉄屑の戦記　日本一までの七日間」の画面。
 *
 * 物語の進行は StoryRuntime が持つ。ここは、文章を順に見せ、ハヤトの行動を人に選ばせ、
 * ほかの役の行動を選択器（SLM か、SLM で回した周の傾向）に選ばせる。
 */
(function () {
  "use strict";

  const { story, plays: samples } = window.WEEK_DATA;
  const { HttpSelector, createRng } = window.ScenarioRuntime;
  const { StoryRun, TendencySelector, countChoices, feelingWord, replay, turningPoints } = window.StoryRuntime;
  const art = window.WEEK_ART;
  const stage = window.WEEK_STAGE;
  const { playDuel, duelEffect } = window.WeekDuel;
  const battle = window.WeekBattle;
  const sound = new window.WeekSound();

  const HERO = "player";
  const KEY = "scrap-chronicle-week-v1";
  const PLAYS_KEPT = 12;
  const SPEEDS = { slow: 55, normal: 28, fast: 12, instant: 0 };
  const PAGE_LENGTH = 62;
  const EVENING = ["放課後", "夕方"];

  const $ = (id) => document.getElementById(id);
  const person = (id) => story.cast.find((c) => c.id === id);
  const sceneOf = (id) => story.scenes.find((s) => s.id === id);

  /** 要素を作る。文字は必ず textContent で入れる。 */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    const { data = {}, ...rest } = props;
    Object.assign(node, rest);
    Object.assign(node.dataset, data);
    node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  }

  /** 絵（自分で書いた SVG の文字列）を入れる。 */
  function drawn(className, markup) {
    const node = el("div", { className });
    node.innerHTML = markup;
    node.setAttribute("aria-hidden", "true");
    return node;
  }

  /* ---------- 保存 ---------- */

  const defaults = () => ({
    save: null, endings: {}, seen: [], plays: [],
    settings: { speed: "normal", size: "m", music: 50, effect: 60, calm: false, slm: false, url: "http://127.0.0.1:1234/v1", model: "" },
  });

  function load() {
    const base = defaults();
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && typeof raw === "object") {
        return { ...base, ...raw, settings: { ...base.settings, ...raw.settings } };
      }
    } catch { /* 壊れた保存や、保存できない環境では、初めの状態から始める */ }
    return base;
  }

  const meta = load();
  const seen = new Set(meta.seen);

  function store() {
    meta.seen = [...seen];
    try {
      localStorage.setItem(KEY, JSON.stringify(meta));
    } catch {
      toast("この環境では保存できません。閉じると、続きから遊べなくなります。");
    }
  }

  let toastTimer = 0;
  function toast(message) {
    $("toast").textContent = message;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $("toast").hidden = true; }, 4200);
  }

  /* ---------- 選択器 ---------- */

  const tendency = new TendencySelector(countChoices(samples), createRng(Date.now() % 2147483647));

  /** ほかの役の行動を選ぶ。SLM が使えないときは、SLM で回した周の傾向で選ぶ。 */
  const selector = {
    warned: false,
    async pick(request) {
      const { slm, url, model } = meta.settings;
      if (slm && model) {
        try {
          const target = { base_url: url.replace(/\/$/, ""), model, timeout_ms: 20000 };
          return await new HttpSelector({ mode: "device", device: target }).pick(request);
        } catch {
          if (!this.warned) toast("SLM につながりません。前に SLM が選んだ傾向で進めます。");
          this.warned = true;
        }
      }
      return tendency.pick(request);
    },
  };

  /* ---------- 画面の部品 ---------- */

  const calm = () => meta.settings.calm || matchMedia("(prefers-reduced-motion: reduce)").matches;

  function applySettings() {
    const { size, music, effect } = meta.settings;
    document.documentElement.dataset.size = size;
    document.documentElement.classList.toggle("calm", calm());
    sound.setVolume({ music: music / 100, effect: effect / 100 });
  }

  function show(name) {
    for (const id of ["title", "play"]) $(id).hidden = id !== name;
  }

  let shownPlace = "";
  function setPlace(place, time, theme) {
    const key = `${place}/${time}`;
    if (key !== shownPlace) {
      shownPlace = key;
      const next = drawn("backdrop", art.scenery(place, time));
      $("scenery").append(next);
      const old = [...$("scenery").children].slice(0, -1);
      setTimeout(() => old.forEach((node) => node.remove()), calm() ? 0 : 700);
    }
    sound.play(theme || (time === "夜" ? "night" : EVENING.includes(time) ? "evening" : "day"));
  }

  /** 立っている人物を並べ替える。ハヤトは左、ほかの役は右に置く。 */
  function setFigures(ids, moods, speaker) {
    const box = $("figures");
    const order = [...ids].sort((a, b) => (a === HERO ? -1 : b === HERO ? 1 : 0));
    box.dataset.count = String(order.length);
    for (const node of [...box.children]) if (!order.includes(node.dataset.id)) node.remove();
    order.forEach((id, i) => {
      const mood = moods[id] || "normal";
      let node = [...box.children].find((n) => n.dataset.id === id);
      if (!node) {
        node = drawn("person", "");
        node.dataset.id = id;
        box.append(node);
      }
      if (node.dataset.mood !== mood) {
        node.dataset.mood = mood;
        node.innerHTML = art.figure(id, mood);
      }
      node.style.setProperty("--slot", String((i + 1) / (order.length + 1)));
      node.classList.toggle("is-quiet", Boolean(speaker) && speaker !== id);
      node.classList.toggle("is-speaking", speaker === id);
    });
  }

  function setHeading(day, time, place, title, absent) {
    $("when").textContent = `${stage.DAY_NAMES[day] || ""}　${time}　${place}`;
    $("scene-title").textContent = title || "";
    $("absent").hidden = !absent;
    $("week").replaceChildren(...story.days.map((d) => {
      const item = el("li", { textContent: stage.DAY_NAMES[d.day][0] });
      item.className = d.day < day ? "past" : d.day === day ? "now" : "";
      if (d.day === day) item.setAttribute("aria-current", "step");
      return item;
    }));
  }

  /** 地の文を、一度に読める長さに分ける。 */
  function paragraphs(text) {
    const pages = [];
    for (const sentence of text.match(/[^。！？]+[。！？]+[」』）]?|[^。！？]+$/g) || [text]) {
      const last = pages.at(-1);
      if (last && last.length + sentence.length <= PAGE_LENGTH) pages[pages.length - 1] = last + sentence;
      else pages.push(sentence);
    }
    return pages;
  }

  /* ---------- 1回のプレイ ---------- */

  // 途中でタイトルへ戻ったとき、前のプレイの待ちを捨てるための番号
  let session = 0;
  let play = null;
  let advance = null;
  let auto = false;
  let skipping = false;

  /** 1ページ見せて、送られるまで待つ。 */
  function say({ who, text, fresh }) {
    const mine = session;
    const name = $("name");
    name.hidden = !who;
    $("box").classList.toggle("is-voice", Boolean(who));
    if (who) {
      name.firstElementChild.textContent = person(who).name;
      name.lastElementChild.textContent = person(who).role;
      name.dataset.who = who;
    }
    $("box").hidden = false;
    $("next").hidden = true;
    const body = $("text");
    const speed = SPEEDS[meta.settings.speed];
    const quick = skipping && !fresh;
    if (skipping && fresh) setSkip(false);
    const rest = el("span", { className: "rest", textContent: text });
    const shown = document.createTextNode("");
    body.replaceChildren(shown, rest);
    return new Promise((done) => {
      let timer = 0;
      let at = 0;
      const finish = () => {
        clearTimeout(timer);
        at = text.length;
        shown.data = text;
        rest.textContent = "";
        $("next").hidden = false;
        if (quick) timer = setTimeout(go, 45);
        else if (auto) timer = setTimeout(go, 900 + text.length * 75);
      };
      const go = () => {
        if (mine !== session) return;
        clearTimeout(timer);
        advance = null;
        done();
      };
      const type = () => {
        if (mine !== session) return;
        at += 1;
        shown.data = text.slice(0, at);
        rest.textContent = text.slice(at);
        if (at >= text.length) finish();
        else timer = setTimeout(type, "。、！？…".includes(text[at - 1]) ? speed * 5 : speed);
      };
      advance = {
        push() { if (at < text.length) finish(); else { sound.fx("page"); go(); } },
        // 読み返しなどを開いているあいだは、自動で進めない
        hold() { clearTimeout(timer); if (at < text.length) finish(); clearTimeout(timer); },
        resume() { if (at >= text.length && (auto || skipping)) timer = setTimeout(go, 600); },
      };
      if (!speed || quick || calm()) finish();
      else type();
    });
  }

  /** 選択肢を出し、人が選んだものを返す。 */
  function ask(question, items, key) {
    const mine = session;
    setSkip(false);
    $("question").textContent = question;
    return new Promise((done) => {
      $("options").replaceChildren(...items.map((item, i) => {
        const known = seen.has(`${key}/${item.id}`);
        const button = el("button", { type: "button", data: { key: i + 1 } },
          el("i", { textContent: String(i + 1) }), el("span", { textContent: item.label }),
          known && el("em", { textContent: "前に選んだ" }));
        button.addEventListener("click", () => {
          if (mine !== session) return;
          $("choices").hidden = true;
          sound.fx("choose");
          done(item);
        }, { once: true });
        return button;
      }));
      $("choices").hidden = false;
      $("choices").scrollTop = 0;
    });
  }

  /** 画面いっぱいの見出しを出し、ボタンが押されるまで待つ。 */
  function card(className, nodes, buttons) {
    const mine = session;
    const box = $("card");
    box.className = className;
    return new Promise((done) => {
      box.replaceChildren(el("div", { className: "card-body" }, ...nodes,
        el("div", { className: "card-buttons" }, ...buttons.map(({ id, label, primary, action }, i) => {
          const button = el("button", { type: "button", textContent: label, className: primary ? "primary" : "", data: { key: i + 1 } });
          button.addEventListener("click", () => {
            if (mine !== session) return;
            if (action) { action(); return; }
            box.hidden = true;
            done(id);
          });
          return button;
        }))));
      box.hidden = false;
      box.scrollTop = 0;
    });
  }

  async function readLines(lines, { moods, cast, fresh, onLine, keep = 2 }) {
    // 話した人から順に立たせる。大勢の場面では、直近の話し手だけを残す
    let standing = [...cast];
    for (const line of lines) {
      if (onLine) onLine(line);
      if (line.speaker && !standing.includes(line.speaker)) standing = [...standing, line.speaker].slice(-keep);
      setFigures(standing, moods, line.speaker);
      for (const text of line.speaker ? [line.text] : paragraphs(line.text)) await say({ who: line.speaker, text, fresh });
      if (line.duel) await line.duel();
    }
    return standing;
  }

  async function prologue() {
    const [world, club] = story.prologue;
    setHeading(1, "", "", "", false);
    $("when").textContent = "";
    setPlace(world.place, world.time, "night");
    setFigures([], {});
    const fresh = !seen.has("prologue");
    await readLines(world.lines, { moods: {}, cast: [], fresh });
    await dayCard(1);
    setHeading(1, club.time, club.place, "五人の部室", false);
    setPlace(club.place, club.time);
    await readLines(club.lines, { moods: { sena: "smile", akagi: "grin", minato: "serious" }, cast: [], fresh });
    seen.add("prologue");
  }

  async function dayCard(day) {
    const info = story.days.find((d) => d.day === day);
    play.day = day;
    sound.fx("day");
    const before = play.run.memories.filter((m) => m.day === day - 1).map((m) => m.text);
    await card("day-card", [
      el("p", { className: "day-count", textContent: day < 7 ? `決勝まで、あと${7 - day}日` : "決勝の日" }),
      el("h2", { textContent: stage.DAY_NAMES[day] }),
      el("p", { className: "day-title", textContent: info.title }),
      el("p", { className: "day-lead", textContent: info.lead }),
      before.length > 0 && el("section", { className: "recap" }, el("h3", { textContent: "昨日のこと" }),
        el("ul", {}, ...before.map((text) => el("li", { textContent: text })))),
    ], [{ id: "go", label: "一日を始める", primary: true }]);
  }

  /** 気持ちと調子の変化を、場面の終わりに小さく出す。 */
  function showChanges(scene, before) {
    const { feelings, stats } = play.run.state;
    const chips = [];
    for (const [key, value] of Object.entries(feelings)) {
      const delta = value - before.feelings[key];
      const [from, to] = key.split(">");
      if (Math.abs(delta) < 2 || (from === HERO && scene.chooser === HERO)) continue;
      chips.push([Math.abs(delta), `${person(from).name}の気持ち　${person(to).name}へ ${delta > 0 ? "↑" : "↓"}`, delta > 0]);
    }
    chips.sort((a, b) => b[0] - a[0]);
    const form = stats.form - before.form;
    if (form) chips.unshift([0, `ハヤトの調子 ${form > 0 ? "+" : ""}${form}`, form > 0]);
    if (!chips.length) return;
    sound.fx(chips[0][2] ? "up" : "down");
    $("changes").replaceChildren(...chips.slice(0, 3).map(([, text, up]) =>
      el("span", { textContent: text, className: up ? "up" : "down" })));
  }

  /**
   * 試合をして、物語への効果を返す。決勝は、3Dの試合の勝ち負けがそのまま物語の結果になる。
   * 読むだけのときは null で、決勝の勝ち負けは一週間の積み上げで決まる。
   */
  async function fight(id, mine) {
    const duel = stage.DUELS[id];
    const last = id === "final_match";
    const { boosts, form, request } = battle.prepare(id, play.run, { cast: story.cast, art });
    const touch = !matchMedia("(any-pointer: fine)").matches;
    let note = touch ? "3Dの試合には、キーボードとマウスが要ります。この端末では「読み合いの試合」がおすすめです。" : "";
    for (;;) {
      const powers = boosts.filter((b) => b.level).map((b) => el("li", {},
        el("b", { textContent: `${b.label}　${"★".repeat(b.level)}` }), el("span", { textContent: b.effect })));
      if (form) {
        powers.push(el("li", {}, el("b", { textContent: `ハヤトの調子　${form > 0 ? "上向き" : "不調"}` }),
          el("span", { textContent: form > 0 ? "相手の動きが読みやすい" : "相手がいつもより手ごわい" })));
      }
      const how = await card("match-card", [
        el("p", { className: "day-count", textContent: duel.title }),
        el("div", { className: "versus" }, drawn("versus-mecha", art.mecha(HERO)), el("b", { textContent: "VS" }), drawn("versus-mecha is-foe", art.mecha(duel.foe))),
        el("h2", { textContent: `${person(HERO).full_name}　対　${duel.foeName}` }),
        el("section", {}, el("h3", { textContent: "この一週間が、力になる" }),
          powers.length ? el("ul", { className: "powers" }, ...powers) : el("p", { textContent: "まだ、仲間の助けはない。自分の腕で戦う。" })),
        !touch && el("section", { className: "match-keys" }, el("h3", { textContent: "3Dの試合の操作" }),
          el("p", { textContent: "W A S D：移動　マウス：狙う　左クリック：右手の武器　右クリック：左手の武器　G：肩の武器　Shift：加速　Space：跳ぶ　R：装填　Q：冷却　H：説明" })),
        el("p", { className: "match-note", textContent: note || (last ? "3Dの試合で勝てば優勝、負ければ準優勝の物語に進みます。" : "負けても、もう一度戦えます。") }),
      ], [
        { id: "battle", label: "3Dで戦う", primary: !touch },
        { id: "read", label: "読み合いの試合で戦う", primary: touch },
        { id: "skip", label: "読むだけで進む" },
      ]);
      if (how === "skip") return null;
      if (how === "read") {
        const points = await playDuel({
          host: $("duel"), duel, flags: play.run.state.flags, art, sound,
          calm: calm(), alive: () => mine === session, playerName: person(HERO).full_name,
        });
        return points === null ? null : duelEffect(points);
      }
      sound.play(null);
      let result;
      try {
        result = await battle.play({ host: $("duel"), request, volume: meta.settings.effect / 100, alive: () => mine === session });
      } catch {
        note = "この環境では3Dの試合を動かせませんでした。「読み合いの試合」か「読むだけ」で進めてください。";
        continue;
      }
      if (mine !== session) return null;
      if (result.quit) { note = "試合を中断しました。"; continue; }
      if (result.won) return last ? { result: "win" } : { stats: { form: 1 + Math.round(result.own * 4) } };
      const next = await card("match-card is-lost", [
        el("p", { className: "day-count", textContent: duel.title }),
        el("h2", { textContent: "あと一歩、届かなかった" }),
        el("p", { textContent: `相手の残り　${Math.round(result.foe * 100)}%` }),
        el("p", { className: "match-note", textContent: "障害物に隠れて熱を冷まし、横に動きながら撃つと、当たりにくくなります。" }),
      ], [
        { id: "again", label: "もう一度戦う", primary: true },
        { id: "go", label: last ? "この結果で進む（準優勝の物語になる）" : "辛くも勝ったことにして進む（調子 −3）" },
      ]);
      if (next === "go") return last ? { result: "lose" } : { stats: { form: -3 } };
      note = "";
    }
  }

  async function playBridge(bridge, sceneId) {
    setHeading(bridge.day, bridge.time, bridge.place, bridge.title, false);
    setPlace(bridge.place, bridge.time, "match");
    const key = `bridge/${bridge.id}`;
    const fresh = !seen.has(key);
    const mine = session;
    const lines = bridge.lines.map((line) => (!line.duel ? line : {
      ...line,
      duel: async () => {
        $("box").hidden = true;
        const effect = await fight(bridge.id, mine);
        if (mine !== session) await new Promise(() => {});
        if (effect) {
          play.extras[sceneId] = effect;
          play.run.apply(effect);
        }
        sound.play("match");
      },
    }));
    await readLines(lines, { moods: { akagi: "grin", player: "serious", kurogane_jr: "serious", sena: "smile" }, cast: [], fresh });
    seen.add(key);
  }

  async function playScene(turn) {
    const { run } = play;
    const { scene } = turn;
    const mine = session;
    // 待つあいだに表紙へ戻っていたら、この場面はここで止める
    const live = async (promise) => {
      const value = await promise;
      if (mine !== session) await new Promise(() => {});
      return value;
    };
    const key = scene.id;
    const before = { feelings: { ...run.state.feelings }, form: run.state.stats.form };
    const absent = !scene.present.includes(HERO);
    const crowd = scene.present.length > 2;
    setHeading(scene.day, scene.time, scene.place, scene.title, absent);
    setPlace(scene.place, scene.time, scene.id === "sun_final" ? "match" : undefined);
    // 読んでいるあいだに、ほかの役の行動を決めておく
    const picking = scene.chooser === HERO ? null : run.pickOption(turn);
    const opening = stage.OPENING[key] || {};
    const cast = crowd ? scene.present.filter((id) => id !== HERO && id !== "minato").slice(0, 3) : scene.present;
    setFigures(cast, opening);
    const setupKey = `${key}#${turn.setup.slice(0, 24)}`;
    const setupFresh = !seen.has(setupKey);
    for (const text of paragraphs(turn.setup)) await say({ text, fresh: setupFresh });
    seen.add(setupKey);

    let option;
    if (picking) option = await live(picking);
    else {
      option = await ask(turn.scene.question, turn.options, key);
    }
    const moods = stage.moodsOf(key, option.id);
    const faces = { ...opening, [scene.chooser]: moods.act };
    const move = stage.MOVES[`${key}/${option.id}`];
    if (move) {
      setPlace(...move);
      setHeading(scene.day, move[1], move[0], scene.title, absent);
    }
    const optionKey = `${key}/${option.id}`;
    const pair = [scene.chooser, option.responder].filter(Boolean);
    const readOption = async () => {
      await readLines(option.lines, { moods: faces, cast: pair, fresh: !seen.has(optionKey) });
      seen.add(optionKey);
    };

    let entry;
    if (option.responder === HERO) {
      entry = await live(run.act(turn, option, async (responses) => {
        await readOption();
        return ask("ハヤトは、どう受け止める？", responses, optionKey);
      }));
    } else {
      const acting = run.act(turn, option);
      await readOption();
      entry = await live(acting);
    }
    if (entry.response) {
      const response = option.responses.find((r) => r.id === entry.response);
      const responseKey = `${optionKey}/${entry.response}`;
      await readLines(response.lines, {
        moods: { ...faces, [option.responder]: moods[entry.response] || "normal" }, cast: pair, fresh: !seen.has(responseKey),
      });
      seen.add(responseKey);
    }
    play.path.push([key, option.id, entry.response].filter(Boolean));
    showChanges(scene, before);
  }

  function save() {
    meta.save = { seed: play.run.seed, path: play.path, extras: play.extras, day: play.day || 1 };
    store();
  }

  async function ending() {
    const { run } = play;
    run.finish();
    const result = run.state.result;
    const index = run.log.findIndex((e) => e.kind === "result");
    const [verdict, last, ...after] = run.log.slice(index);
    setHeading(7, "昼", "日本一決定戦", "決着", false);
    sound.play("ending");
    await readLines(verdict.lines, { moods: stage.RESULT_MOODS[result], cast: [], fresh: !seen.has(`result/${result}`) });
    seen.add(`result/${result}`);

    const view = stage.ENDINGS[last.id];
    const lost = result === "lose";
    const at = (lost && view.loseAt) || view.at;
    const showScene = async (scene, lines, moods, title, key) => {
      setHeading(7, scene.at[1], scene.at[0], title, false);
      $("when").textContent = scene.at[0];
      setPlace(...scene.at, "ending");
      setFigures([], {});
      await readLines(lines, {
        moods, cast: [], fresh: !seen.has(key),
        onLine: ({ text }) => { if (scene.turn && scene.turn[0].test(text)) setPlace(scene.turn[1], scene.turn[2], "ending"); },
      });
      seen.add(key);
    };
    await showScene({ ...view, at }, last.lines, (lost && view.lose) || view.moods, last.title, `ending/${last.id}/${result}`);
    for (const part of after) {
      const scene = stage.EPILOGUE[`${part.id}/${part.variant}`];
      await showScene(scene, part.lines, scene.moods, stage.EPILOGUE_TITLES[part.id], `epilogue/${part.id}/${part.variant}`);
    }

    const id = `${last.id}/${result}`;
    const first = !meta.endings[id];
    meta.endings[id] = (meta.endings[id] || 0) + 1;
    meta.plays.unshift({ seed: run.seed, path: play.path, extras: play.extras, ending: last.id, result, at: new Date().toISOString() });
    meta.plays.length = Math.min(meta.plays.length, PLAYS_KEPT);
    meta.save = null;
    play.finished = true;
    store();
    sound.fx("end");
    await endingCard(last, result, first);
  }

  const WHY = {
    made: "ここが、この結末につながった。",
    added: "ここでの無理やすれ違いが、最後まで残った。",
    moved: "ここで、二人の気持ちが大きく動いた。",
    missed: "ここで違う行動や返事があれば、別の結末に近づいた。",
  };

  function choiceLine(entry) {
    const { chooser, label, responder, responseLabel } = entry;
    return `${person(chooser).name}：${label}${responder ? `　→　${person(responder).name}：${responseLabel}` : ""}`;
  }

  async function endingCard(last, result, first) {
    const { run } = play;
    const duels = Object.values(play.extras).reduce((sum, e) => sum + (e.stats ? e.stats.form : 0), 0);
    const base = story.stats.form;
    const parts = [["始まり", base], ["一週間の選択", run.state.stats.form - base - duels], ["試合の出来", duels], ["仲間の信頼", run.bonus]];
    const found = Object.keys(meta.endings).length;
    const choice = await card("ending-card", [
      el("p", { className: "ending-result", textContent: `${result === "win" ? "優勝" : "準優勝"}${first ? "　はじめて見た結末" : ""}` }),
      el("h2", { textContent: last.title }),
      el("p", { className: "ending-count", textContent: `見つけた結末 ${found} / ${story.endings.length * 2}` }),
      el("section", {}, el("h3", { textContent: "この結末になるまでの分かれ目" }),
        el("ol", { className: "turning" }, ...turningPoints(run).map(({ entry, why }) => el("li", {},
          el("b", { textContent: `${stage.DAY_NAMES[entry.day]}「${entry.title}」` }),
          el("span", { textContent: choiceLine(entry) }), el("small", { textContent: WHY[why] }))))),
      el("section", {}, el("h3", { textContent: "決勝の勝ち負け" }),
        ...(run.decided
          ? [el("p", { className: "score", textContent: run.decided === "win" ? "決勝の3Dの試合で、自分の手で勝った。" : "決勝の3Dの試合で、あと一歩届かなかった。" })]
          : [el("p", { className: "score" }, `ハヤトの調子 ${run.score}（${story.result.min} 以上で優勝）`),
            el("dl", { className: "score-parts" }, ...parts.map(([name, value], i) =>
              el("div", {}, el("dt", { textContent: name }), el("dd", { textContent: i && value >= 0 ? `+${value}` : String(value) }))))])),
    ], [
      { id: "flow", label: "分かれ目からやり直す", primary: true, action: openFlow },
      { id: "read", label: "この物語を読み返す", action: () => openReader("今回の物語", run.log) },
      { id: "new", label: "新しい一週間を始める" },
      { id: "title", label: "タイトルへ" },
    ]);
    if (choice === "new") begin();
    else toTitle();
  }

  async function begin(saved) {
    session += 1;
    const mine = session;
    advance = null;
    setAuto(false);
    setSkip(false);
    if ($("sheet").open) $("sheet").close();
    for (const id of ["choices", "card", "duel", "box"]) $(id).hidden = true;
    $("changes").replaceChildren();
    setFigures([], {});
    show("play");
    const seed = saved ? saved.seed : 1 + Math.floor(Math.random() * 1e9);
    const path = saved ? saved.path.map((step) => [...step]) : [];
    const extras = saved ? { ...saved.extras } : {};
    let run;
    try {
      run = await replay({ story, selector, seed, path, extras });
    } catch {
      meta.save = null;
      store();
      toast("保存データを読めませんでした。はじめから遊んでください。");
      toTitle();
      return;
    }
    if (mine !== session) return;
    play = { run, path, extras, day: 0, finished: false };
    if (!saved) await prologue();
    for (;;) {
      const turn = run.nextScene();
      if (!turn) break;
      if (turn.scene.day !== play.day) await dayCard(turn.scene.day);
      save();
      if (turn.bridge) await playBridge(turn.bridge, turn.scene.id);
      await playScene(turn);
    }
    await ending();
  }

  function toTitle() {
    session += 1;
    advance = null;
    play = null;
    setAuto(false);
    setSkip(false);
    if ($("sheet").open) $("sheet").close();
    show("title");
    sound.play("evening");
    const found = Object.keys(meta.endings).length;
    $("ending-count").textContent = `${found} / ${story.endings.length * 2}`;
    $("continue").hidden = !meta.save;
    if (meta.save) $("continue").textContent = `つづきから（${stage.DAY_NAMES[meta.save.day]}）`;
    $("continue").classList.toggle("primary", Boolean(meta.save));
    $("new").classList.toggle("primary", !meta.save);
  }

  function setAuto(on) {
    auto = on;
    $("auto").setAttribute("aria-pressed", String(on));
    if (on && advance) advance.resume();
  }

  function setSkip(on) {
    skipping = on;
    $("skip").setAttribute("aria-pressed", String(on));
    if (on && advance) advance.push();
  }

  /* ---------- 開いて見る画面 ---------- */

  function openSheet(title, className, ...nodes) {
    if (advance) advance.hold();
    $("sheet-title").textContent = title;
    $("sheet").className = className;
    $("sheet-body").replaceChildren(...nodes.filter(Boolean));
    if (!$("sheet").open) $("sheet").showModal();
    $("sheet-body").scrollTop = 0;
  }

  function proseLines(lines) {
    return lines.map((line) => (line.speaker
      ? el("p", { className: "voice", data: { who: line.speaker } }, el("b", { textContent: person(line.speaker).name }), `「${line.text}」`)
      : el("p", { textContent: line.text })));
  }

  /** 起きたことの列を、小説のように続けて読める形にする。 */
  function prose(log) {
    const nodes = [];
    let day = 0;
    const heading = (title, where) => nodes.push(el("h4", {}, title, where && el("small", { textContent: where })));
    const openDay = (next) => {
      day = next;
      const info = story.days.find((d) => d.day === day);
      nodes.push(el("h3", { id: `read-day-${day}`, textContent: `${stage.DAY_NAMES[day]}　${info.title}` }));
    };
    nodes.push(el("h3", { textContent: "はじまり" }), ...proseLines(story.prologue[0].lines));
    openDay(1);
    nodes.push(...proseLines(story.prologue[1].lines));
    for (const entry of log) {
      if (entry.day && entry.day !== day) openDay(entry.day);
      if (entry.kind === "scene") {
        const move = stage.MOVES[`${entry.id}/${entry.option}`];
        heading(entry.title, `${entry.time}　${entry.place}${move && move[0] !== entry.place ? ` → ${move[0]}` : ""}`);
        nodes.push(el("p", { textContent: entry.setup }), ...proseLines(entry.lines));
      } else if (entry.kind === "bridge") {
        heading(entry.title, `${entry.time}　${entry.place}`);
        nodes.push(...proseLines(entry.lines));
      } else if (entry.kind === "result") {
        heading("決着");
        nodes.push(...proseLines(entry.lines));
      } else if (entry.kind === "ending") {
        nodes.push(el("h3", { id: "read-ending", textContent: `結末　${entry.title}` }), ...proseLines(entry.lines));
      } else {
        heading(stage.EPILOGUE_TITLES[entry.id]);
        nodes.push(...proseLines(entry.lines));
      }
    }
    return nodes;
  }

  function openReader(title, log, { end = false } = {}) {
    const article = el("article", { className: "prose" }, ...prose(log));
    const jumps = el("nav", { className: "jumps" }, ...[...article.querySelectorAll("h3[id]")].map((h) => {
      const label = h.id === "read-ending" ? "結末" : h.textContent.slice(0, 1);
      const button = el("button", { type: "button", textContent: label });
      button.setAttribute("aria-label", `${h.textContent}へ`);
      button.addEventListener("click", () => h.scrollIntoView({ block: "start" }));
      return button;
    }));
    openSheet(title, "reader", jumps, article);
    if (end) $("sheet-body").scrollTop = $("sheet-body").scrollHeight;
  }

  async function openPlay(record, title) {
    const run = await replay({ story, selector, seed: record.seed, path: record.path, extras: record.extras });
    openReader(title, run.log);
  }

  const endingName = (id, result) => `${story.endings.find((e) => e.id === id).title}（${result === "win" ? "優勝" : "準優勝"}）`;

  function openLibrary() {
    const row = (record, note) => {
      const name = endingName(record.ending, record.result);
      const button = el("button", { type: "button", className: "play-row" }, el("b", { textContent: name }), el("span", { textContent: note }));
      button.addEventListener("click", () => openPlay(record, name));
      return button;
    };
    const variety = samples.filter((s, i) => samples.findIndex((o) => o.ending === s.ending) === i);
    openSheet("物語を読む", "library",
      el("h3", { textContent: "自分が過ごした一週間" }),
      meta.plays.length
        ? el("div", { className: "play-list" }, ...meta.plays.map((p) => row(p, `${new Date(p.at).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })} に読み終えた`)))
        : el("p", { textContent: "最後まで遊ぶと、その周の物語がここに並びます。" }),
      el("h3", { textContent: "SLMが五人全員を演じた一週間" }),
      el("p", { textContent: "ハヤトの行動もSLMが選んだ周です。結末まで書かれているので、先に自分で遊ぶのがおすすめです。" }),
      el("div", { className: "play-list" }, ...variety.map((p) => row(p, "始まりから結末まで"))));
  }

  function openEndings() {
    const item = (ending, result) => {
      const known = meta.endings[`${ending.id}/${result}`];
      return el("li", { className: known ? "known" : "" },
        el("small", { textContent: result === "win" ? "優勝" : "準優勝" }),
        el("b", { textContent: known ? ending.title : "まだ見ていない結末" }),
        el("span", { textContent: ending.clue }));
    };
    openSheet("結末の一覧", "endings",
      el("p", { textContent: "同じ一週間でも、選んだことと、ほかの四人の選んだことで、結末が変わります。" }),
      el("ul", {}, ...story.endings.flatMap((e) => [item(e, "win"), item(e, "lose")])));
  }

  /** 人物の紹介と、いまの関係、わかったこと。ハヤトがまだ知らないことには印を付ける。 */
  function openPeople() {
    const { run } = play;
    const scenes = run.log.filter((e) => e.kind === "scene");
    const cards = story.cast.map((c) => {
      const about = scenes.filter((e) => [e.chooser, e.responder].includes(c.id)).slice(-4).reverse();
      const relations = story.cast.filter((o) => o.id !== c.id).map((o) => {
        const value = run.state.feelings[`${c.id}>${o.id}`];
        return el("li", { data: { level: value < 40 ? "low" : value < 60 ? "mid" : "high" } }, `${o.name}を${feelingWord(value)}`);
      });
      return el("section", { className: "who" },
        drawn("face", art.portrait(c.id)),
        el("div", {}, el("h3", {}, c.full_name, el("small", { textContent: c.role })), el("p", { textContent: c.personality }),
          el("ul", { className: "relations" }, ...relations),
          about.length > 0 && el("ul", { className: "facts" }, ...about.map((e) => {
            const scene = sceneOf(e.id);
            const known = scene.present.includes(HERO);
            const text = scene.options.find((o) => o.id === e.option).memory;
            return el("li", {}, `${stage.DAY_NAMES[e.day][0]}　${text}`, !known && el("em", { textContent: "ハヤトは知らない" }));
          }))));
    });
    openSheet("人物", "people", ...cards);
  }

  /** 物語の流れ。見たことのある行動だけ中身を出し、いまの周の場面からはやり直せる。 */
  function openFlow() {
    const { run, path } = play;
    const chosen = new Map(path.map(([scene, ...step]) => [scene, step]));
    const card_ = (scene) => {
      const step = chosen.get(scene.id);
      const reached = step || scene.options.some((o) => seen.has(`${scene.id}/${o.id}`));
      const options = scene.options.map((o) => {
        const now = step && step[0] === o.id;
        const known = now || seen.has(`${scene.id}/${o.id}`);
        const reply = now && step[1] && o.responses.find((r) => r.id === step[1]);
        return el("li", { className: now ? "now" : known ? "known" : "" }, known ? o.label : "まだ見ていない行動",
          reply && el("small", { textContent: `${person(o.responder).name}：${reply.label}` }));
      });
      const back = step && el("button", { type: "button", textContent: "ここからやり直す" });
      if (back) {
        back.addEventListener("click", () => {
          if (!back.dataset.sure) { back.dataset.sure = "1"; back.textContent = "この先は選び直しになります。戻る"; return; }
          const cut = path.findIndex(([id]) => id === scene.id);
          const kept = path.slice(0, cut);
          const extras = Object.fromEntries(Object.entries(play.extras).filter(([id]) => kept.some(([k]) => k === id)));
          begin({ seed: run.seed, path: kept, extras });
        });
      }
      return el("section", { className: `flow-scene${step ? " played" : ""}` },
        el("h4", {}, reached ? scene.title : "？？？", el("small", { textContent: `${scene.time}　${person(scene.chooser).name}が選ぶ` })),
        el("ul", {}, ...options), back);
    };
    openSheet("物語の流れ", "flow",
      el("p", { textContent: "明るい行動が、この一週間で起きたことです。場面を選ぶと、そこからやり直せます。" }),
      el("div", { className: "flow-days" }, ...story.days.map((d) => el("div", { className: "flow-day" },
        el("h3", { textContent: `${stage.DAY_NAMES[d.day]}　${d.title}` }),
        ...story.scenes.filter((s) => s.day === d.day).map(card_)))));
  }

  function openSettings() {
    const s = meta.settings;
    const change = (key, value) => { s[key] = value; applySettings(); store(); };
    const choice = (label, key, items) => {
      const select = el("select", {}, ...items.map(([value, text]) => el("option", { value, textContent: text })));
      select.value = s[key];
      select.addEventListener("change", () => change(key, select.value));
      return el("label", {}, el("span", { textContent: label }), select);
    };
    const range = (label, key) => {
      const input = el("input", { type: "range", min: 0, max: 100, step: 5, value: s[key] });
      input.addEventListener("input", () => change(key, Number(input.value)));
      return el("label", {}, el("span", { textContent: label }), input);
    };
    const check = (label, key) => {
      const input = el("input", { type: "checkbox", checked: s[key] });
      input.addEventListener("change", () => change(key, input.checked));
      return el("label", { className: "check" }, input, el("span", { textContent: label }));
    };
    const field = (label, key, placeholder) => {
      const input = el("input", { type: "text", value: s[key], placeholder, spellcheck: false });
      input.addEventListener("change", () => { change(key, input.value.trim()); selector.warned = false; });
      return el("label", {}, el("span", { textContent: label }), input);
    };
    const status = el("p", { className: "slm-status" });
    status.setAttribute("role", "status");
    const test = el("button", { type: "button", textContent: "つながるか試す" });
    test.addEventListener("click", async () => {
      status.textContent = "試しています…";
      const from = performance.now();
      try {
        if (!s.model) throw new Error("モデル名が空です");
        await new HttpSelector({ mode: "device", device: { base_url: s.url.replace(/\/$/, ""), model: s.model, timeout_ms: 20000 } }).pick({
          instruction: "いちばん自然な行動の番号を選ぶ。", options: ["あいさつを返す", "黙って立ち去る"], available: [0, 1],
          question: "朝、友だちに「おはよう」と声をかけられた。", allowNone: false, temperature: 1, rng: Math.random,
        });
        status.textContent = `つながりました。1回の選択に ${((performance.now() - from) / 1000).toFixed(1)} 秒かかりました。`;
      } catch (error) {
        status.textContent = `つながりませんでした（${error.message}）。接続先とモデル名、サーバーの CORS の許可を確かめてください。`;
      }
    });
    openSheet("設定", "settings",
      choice("文字の速さ", "speed", [["slow", "ゆっくり"], ["normal", "ふつう"], ["fast", "速い"], ["instant", "一度に出す"]]),
      choice("文字の大きさ", "size", [["s", "小さめ"], ["m", "ふつう"], ["l", "大きめ"]]),
      range("音楽", "music"), range("効果音", "effect"), check("動きを減らす", "calm"),
      el("h3", { textContent: "ほかの四人の行動の決め方" }),
      el("p", { textContent: "オフのときは、前にSLMで20周回したときの傾向で決めます。オンにすると、この端末で動くSLMが、性格とこれまでの経緯を見て毎回選びます。" }),
      check("端末のSLMに選ばせる", "slm"), field("接続先", "url", "http://127.0.0.1:1234/v1"), field("モデル名", "model", "例: qwen3-1.7b"),
      el("div", {}, test), status);
  }

  function openMenu() {
    const item = (label, action) => { const b = el("button", { type: "button", textContent: label }); b.addEventListener("click", action); return b; };
    openSheet("メニュー", "menu",
      item("続ける", () => $("sheet").close()), item("設定", openSettings), item("タイトルへ戻る", toTitle),
      el("p", { textContent: "いまの場面の始まりまで保存されています。" }),
      el("p", { className: "keys", textContent: "キー操作　Enter・スペース：進む　数字：選ぶ　A：オート　S：既読を飛ばす　B：読み返す　Esc：メニュー" }));
  }

  /* ---------- 操作 ---------- */

  function bind() {
    const on = (id, action) => $(id).addEventListener("click", action);
    addEventListener("pointerdown", () => sound.start(), { once: true });
    addEventListener("keydown", () => sound.start(), { once: true });
    on("new", () => begin());
    on("continue", () => begin(meta.save));
    on("library", openLibrary);
    on("endings", openEndings);
    on("title-settings", openSettings);
    on("auto", () => setAuto(!auto));
    on("skip", () => setSkip(!skipping));
    on("log", () => openReader("ここまでの物語", play.run.log, { end: true }));
    on("people", openPeople);
    on("flow", openFlow);
    on("menu", openMenu);
    on("sheet-close", () => $("sheet").close());
    $("sheet").addEventListener("close", () => { if (advance) advance.resume(); });
    const push = () => { if (advance) { if (auto) setAuto(false); advance.push(); } };
    on("box", push);
    on("stage", push);
    addEventListener("keydown", (event) => {
      if (event.repeat || $("sheet").open || $("play").hidden || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      const open = ["card", "duel", "choices"].map($).find((node) => !node.hidden);
      if (/^[1-9]$/.test(key)) {
        const button = open && open.querySelector(`[data-key="${key}"]`);
        if (button) button.click();
      } else if (key === "enter" || key === " ") {
        if (event.target.closest("button")) return;
        event.preventDefault();
        // 送りの連打で選択肢を選ばないように、ボタンが1つだけのときに限って押す
        const buttons = open ? open.querySelectorAll("[data-key]") : [];
        if (buttons.length === 1) buttons[0].click();
        else if (!open) push();
      } else if (key === "a") setAuto(!auto);
      else if (key === "s") setSkip(!skipping);
      else if (key === "b" && play) openReader("ここまでの物語", play.run.log, { end: true });
      else if (key === "escape") { event.preventDefault(); openMenu(); }
    });
  }

  document.querySelector(".title-bg").innerHTML = art.scenery("屋上", "夕方");
  document.querySelector(".title-cast").innerHTML = ["kurogane_jr", "sena", "player", "akagi", "minato"]
    .map((id, i) => `<div>${art.figure(id, ["normal", "smile", "grin", "grin", "gentle"][i])}</div>`).join("");
  bind();
  applySettings();
  toTitle();
  // 自動テストから、いまの状態を確かめるための入口
  window.WEEK_GAME = { meta, current: () => play };
})();

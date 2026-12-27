/** 画面と進行。物語の文章と規則は持たず、HouseRuntime.Night が返したものだけを見せる。 */
(function () {
  "use strict";

  const { story, tendency } = window.KNOCK_DATA;
  const { HttpSelector, createRng } = window.ScenarioRuntime;
  const { TendencySelector } = window.StoryRuntime;
  const { Night, checkHouse, matches } = window.HouseRuntime;
  const art = window.KNOCK_ART;
  const sound = new window.KnockSound();
  const $ = (id) => document.getElementById(id);
  const KEY = "zero-knock-v1";
  const HOURS = { 17: "十七時", 18: "十八時", 19: "十九時", 20: "二十時", 21: "二十一時", 22: "二十二時", 23: "二十三時", 0: "零時", 24: "零時" };
  const PEOPLE = Object.fromEntries(story.cast.map((c) => [c.id, c]));
  const PLACES = Object.fromEntries(story.places.map((p) => [p.id, p]));
  const HELP_FROM = 5; // この夜から、手帳の手がかりをはっきり書く
  // その事実が、誰のことか
  const ABOUT = { sumie: ["knock", "debt"], riku: ["riku"], akari: ["akari"], kurobe: ["kurobe"] };

  checkHouse(story);

  /* ---------- 小さな道具 ---------- */

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter((c) => c !== null));
    return node;
  }
  /** art.js が作った SVG を入れる。文字列はすべて自前のもの。 */
  const drawn = (className, svg) => { const node = el("div", { className }); node.innerHTML = svg; return node; };

  function kanji(n) {
    const digits = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
    if (n > 99) return String(n);
    const ten = Math.floor(n / 10);
    return `${ten > 1 ? digits[ten] : ""}${ten ? "十" : ""}${digits[n % 10]}`;
  }

  // 表紙に戻ると番号が進み、前の流れの続きは二度と動かない
  let epoch = 0;
  function live(promise) {
    const mine = epoch;
    return promise.then((value) => (mine === epoch ? value : new Promise(() => {})));
  }
  const delay = (ms) => live(new Promise((resolve) => { setTimeout(resolve, ms); }));

  /* ---------- 保存 ---------- */

  const meta = {
    settings: { speed: "normal", size: "m", music: 50, effect: 70, calm: false, slm: false, url: "http://127.0.0.1:1234/v1", model: "" },
    read: [], endings: [], run: null, door: null,
  };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw) Object.assign(meta, raw, { settings: { ...meta.settings, ...raw.settings } });
  } catch { /* 保存を使えない環境では、毎回はじめから */ }
  const read = new Set(meta.read);

  let warnedStore = false;
  function store() {
    meta.read = [...read];
    try {
      localStorage.setItem(KEY, JSON.stringify(meta));
    } catch {
      if (!warnedStore) toast("この環境では保存できません。閉じると、続きから遊べなくなります。");
      warnedStore = true;
    }
  }

  let toastTimer = 0;
  function toast(message) {
    $("toast").textContent = message;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $("toast").hidden = true; }, 4200);
  }

  /* ---------- 宿の人の行動の決め方 ---------- */

  let byTendency = new TendencySelector(tendency, createRng(Date.now() % 2147483647));
  const selector = {
    warned: false,
    async pick(request) {
      const { slm, url, model } = meta.settings;
      if (slm && model) {
        try {
          const device = { base_url: url.replace(/\/$/, ""), model, timeout_ms: 20000 };
          return await new HttpSelector({ mode: "device", device }).pick(request);
        } catch {
          if (!this.warned) toast("SLM につながりません。前に SLM が選んだ傾向で進めます。");
          this.warned = true;
        }
      }
      return byTendency.pick(request);
    },
  };

  /* ---------- 部屋と人 ---------- */

  const calm = () => meta.settings.calm || matchMedia("(prefers-reduced-motion: reduce)").matches;

  function applySettings() {
    const { size, music, effect } = meta.settings;
    document.documentElement.dataset.size = size;
    document.documentElement.classList.toggle("calm", calm());
    sound.setVolume({ music: music / 100, effect: effect / 100 });
  }

  let shown = "";
  function setRoom(place) {
    $("view").classList.remove("dark");
    sound.setPlace(place);
    if (place === shown) return;
    shown = place;
    for (const old of $("rooms").children) {
      old.classList.add("leave");
      setTimeout(() => old.remove(), 850);
    }
    $("rooms").append(drawn("", art.room(place)));
    setHands();
  }

  let time = 0;
  /** 玄関の柱時計の針を、いまの時刻に合わせる。 */
  function setHands() {
    for (const hand of document.querySelectorAll(".hour-hand")) hand.setAttribute("transform", `rotate(${(time % 12) * 30} 0 -6)`);
  }

  let gathered = false;
  /** 目の前にいる人。話している人だけを明るくする。 */
  function setPeople(ids, speaker = null, mood = "normal") {
    const box = $("people");
    // 全員が集まる場面では、広い画面なら5人を並べる
    const crowd = gathered && innerWidth > 900;
    const list = crowd ? story.cast.map((c) => c.id) : ids.slice(innerWidth > 900 ? -3 : -2);
    box.className = crowd ? "crowd" : "";
    for (const node of [...box.children]) if (!list.includes(node.dataset.id)) node.remove();
    for (const id of list) {
      let node = [...box.children].find((n) => n.dataset.id === id);
      const face = id === speaker ? mood : (node && node.dataset.mood) || "normal";
      if (!node) { node = el("div"); node.dataset.id = id; box.append(node); }
      if (node.dataset.mood !== face) { node.innerHTML = art.figure(id, face); node.dataset.mood = face; }
      node.classList.toggle("quiet", Boolean(speaker) && id !== speaker);
    }
  }

  const flakes = Array.from({ length: 130 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3, v: 0.05 + Math.random() * 0.12 }));
  let last = 0;
  function snow(now) {
    requestAnimationFrame(snow);
    const canvas = $("snow");
    const on = shown === "outside";
    if (canvas.hidden !== !on) canvas.hidden = !on;
    if (!on || calm() || now - last < 33) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const { clientWidth: w, clientHeight: h } = canvas;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, w, h);
    c.fillStyle = "#f4f7fd";
    for (const f of flakes) {
      f.y += f.v * dt * 1.6;
      f.x -= f.v * dt * (0.7 + 0.4 * Math.sin(now / 1900 + f.r));
      if (f.y > 1) { f.y = 0; f.x = Math.random() * 1.3; }
      if (f.x < 0) f.x += 1;
      c.globalAlpha = 0.35 + f.r / 7;
      c.beginPath();
      c.arc(f.x * w, f.y * h, f.r, 0, 7);
      c.fill();
    }
  }

  /* ---------- 文章を読む ---------- */

  const SPEED = { slow: 60, normal: 32, fast: 14, instant: 0 };
  let run = null;
  let night = null;
  let history = [];
  let press = null;
  let skipping = false;

  function hash(text) {
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  function setSkip(on) {
    skipping = on;
    $("skip").setAttribute("aria-pressed", String(on));
    if (on && press) press();
  }

  /** 押されるまで待つ。読んだ所の早送り中は、すぐ進む。 */
  function pressed(auto) {
    return live(new Promise((resolve) => {
      const done = () => { press = null; resolve(); };
      press = done;
      if (auto) setTimeout(() => { if (press === done && skipping) done(); }, 45);
    }));
  }

  function nameOf(id) { return id === "you" ? "あなた" : PEOPLE[id].name; }

  let onstage = [];
  async function say(lines, { fill = {}, keep = false } = {}) {
    if (!keep) onstage = [];
    for (const line of lines) {
      const text = line.text.replace(/\{(\w+)\}/g, (_, key) => fill[key]);
      const person = line.who && line.who !== "you" ? line.who : null;
      if (person) onstage = [...onstage.filter((id) => id !== person), person].slice(-2);
      // 並びが入れ替わらないよう、立ち位置は先に来た順のまま
      const places = [...$("people").children].map((n) => n.dataset.id).filter((id) => onstage.includes(id));
      setPeople([...places, ...onstage.filter((id) => !places.includes(id))], person, line.mood);
      $("name").hidden = !line.who;
      if (line.who) {
        $("name").children[0].textContent = nameOf(line.who);
        const first = person && !run.met.includes(person);
        $("name").children[1].textContent = first ? PEOPLE[person].full.split("　")[0] : "";
        if (first) run.met.push(person);
      }
      history.push({ who: line.who, text });
      if (history.length > 300) history.shift();
      $("box").hidden = false;
      $("box").classList.toggle("told", !line.who);
      if (!line.who && text.includes("とん、とん、とん")) sound.fx("knock");
      const key = hash(text);
      const seen = read.has(key);
      if (skipping && !seen) setSkip(false);
      await type(text, seen);
      read.add(key);
    }
  }

  async function type(text, seen) {
    const wait = SPEED[meta.settings.speed];
    const front = el("span");
    const rest = el("span", { className: "rest" });
    $("text").replaceChildren(front, rest);
    const put = (n) => { front.textContent = text.slice(0, n); rest.textContent = text.slice(n); };
    if (wait && !(skipping && seen)) {
      $("box").classList.add("typing");
      let hurry = false;
      press = () => { hurry = true; };
      for (let i = 1; i <= text.length && !hurry; i++) {
        put(i);
        await delay("。？！…".includes(text[i - 1]) && i < text.length ? wait * 6 : wait);
      }
      $("box").classList.remove("typing");
    }
    put(text.length);
    await pressed(seen);
  }

  function hideAll() {
    for (const id of ["box", "ask", "where", "card"]) $(id).hidden = true;
    $("play").classList.remove("asking");
  }

  /** 画面を覆う札。ボタンが無ければ、どこを押しても進む。 */
  async function card(nodes, { solid = false, buttons = null, auto = true } = {}) {
    hideAll();
    const box = $("card");
    box.className = solid ? "solid" : "";
    box.replaceChildren(...nodes);
    box.hidden = false;
    let answer = null;
    if (buttons) {
      setSkip(false);
      answer = await live(new Promise((resolve) => {
        box.append(...buttons.map(([label, value, lead]) => {
          const b = el("button", { type: "button", className: lead ? "lead" : "plain", textContent: label });
          b.addEventListener("click", () => resolve(value));
          return b;
        }));
      }));
    } else await pressed(auto);
    box.hidden = true;
    return answer;
  }

  /** 言うこと、することを選ぶ。 */
  function choose(title, options) {
    $("box").hidden = true;
    setSkip(false);
    $("ask-title").textContent = title;
    $("ask").hidden = false;
    $("play").classList.add("asking");
    return live(new Promise((resolve) => {
      $("options").replaceChildren(...options.map(({ label, who, away, value }) => {
        const b = el("button", { type: "button", className: away ? "away" : "" }, who ? el("small", { textContent: `${PEOPLE[who].name}に` }) : null, label);
        b.addEventListener("click", () => { $("ask").hidden = true; $("play").classList.remove("asking"); resolve(value); });
        return b;
      }));
    }));
  }

  /* ---------- 時計と目的 ---------- */

  function setHeader(hour) {
    time = hour;
    setHands();
    $("clock").children[0].textContent = HOURS[hour];
    $("clock").children[1].textContent = run.phase === "prologue" ? "" : `第${kanji(run.n)}夜　${PLACES[run.place].name}`;
    const [goal, sub] = goals();
    $("goal").children[0].textContent = goal;
    $("goal").children[1].textContent = sub;
    $("book").hidden = run.phase === "prologue";
  }

  function known() { return story.facts.filter((f) => run.facts.includes(f.id)).length; }

  function goals() {
    if (run.phase === "prologue") return run.scene < 4 ? ["手紙を、宿へ届ける", ""] : ["", ""];
    if (known() === story.facts.length) return ["二十二時を過ぎたら、みんなを囲炉裏に集める", "手帳は、すべてうまった"];
    return ["零時までに、誰も死なせない", `十年前の今夜を調べる　手帳\u00a0${known()}\u00a0/\u00a0${story.facts.length}`];
  }

  /* ---------- 進行 ---------- */

  function save() {
    if (night) { run.night = night.save(); run.facts = [...night.state.facts]; }
    // 続きは、この時間のはじめから。このあとの書きこみを混ぜないように、写しを残す
    meta.run = structuredClone(run);
    store();
  }

  function note(kind, text) { run.notes.push([night.state.hour, kind, text]); }

  /** 手帳の文。聞いたことだけを、聞いた順につなぐ。古い保存には無いので、そのときは用意した文を使う。 */
  function written(id) { return (run.texts[id] || [story.facts.find((f) => f.id === id).text]).join("\n"); }

  /** 新しくわかったことを、手帳に書く。 */
  async function write(ids) {
    for (const id of ids) {
      const fact = story.facts.find((f) => f.id === id);
      if (!fact) continue;
      run.facts.push(id);
      setHeader(night.state.hour);
      sound.fx("write");
      $("book").classList.add("fresh");
      await card([el("div", { className: "page" },
        el("small", { textContent: `手帳に書いた　${known()} / ${story.facts.length}` }),
        el("h3", { textContent: fact.ask }), el("p", { className: "answer", textContent: written(id) }))], { auto: false });
    }
    const next = ids.map((id) => night.next(id)).filter(Boolean).at(-1);
    if (next && night.state.hour <= story.end) await say([{ text: next }], { keep: true });
  }

  async function guide(id) {
    if (run.guided.includes(id)) return;
    run.guided.push(id);
    await say(story.guide[id]);
  }

  async function prologue() {
    for (; run.scene < story.prologue.length; run.scene++) {
      save();
      const scene = story.prologue[run.scene];
      hideAll();
      setPeople([]);
      setHeader(scene.hour);
      sound.play(scene.hour === 0 || scene.hour === 23 ? null : "title");
      if (run.scene === 0) await card([el("p", { textContent: "十二月二十四日" }), el("h2", { textContent: scene.title })], { solid: true });
      setRoom(scene.place);
      if (scene.hour === 0) sound.fx("midnight");
      if (scene.ask) {
        await say(scene.lines.slice(0, scene.ask.at));
        await choose("鞄の手紙を", [{ label: scene.ask.label, value: 0 }]);
        await say(scene.lines.slice(scene.ask.at), { keep: true });
      } else await say(scene.lines);
      if (scene.hour === 0) { $("view").classList.add("dark"); sound.setPlace(null); await delay(calm() ? 100 : 1600); }
    }
    Object.assign(run, { phase: "night", n: 2, wake: null });
    startNight();
    await playNight();
  }

  function startNight(saved) {
    const facts = new Set(run.facts);
    if (!saved) Object.assign(run, { notes: [], place: "irori", seed: Math.floor(Math.random() * 2 ** 31) });
    night = new Night({ story, selector, seed: run.seed, facts, shown: run.shown, texts: run.texts, saved });
  }

  async function playNight() {
    hideAll();
    if (night.state.hour === story.start && !run.awake) {
      setHeader(story.start);
      setPeople([]);
      sound.play(null);
      await card([el("h2", { textContent: `第${kanji(run.n)}夜` })], { solid: true });
      setRoom("irori");
      sound.fx("bell");
      if (run.wake) {
        const list = story.wakes[run.wake.kind];
        await say(list[run.n % list.length], { fill: { victim: run.wake.victim ? PEOPLE[run.wake.victim].name : "" } });
      }
      if (run.wake && run.wake.fate && !run.guided.includes(run.wake.fate)) {
        run.guided.push(run.wake.fate);
        await say([{ text: story.flow.after[run.wake.fate] }]);
      }
      await guide("start");
      const thought = night.thought();
      if (thought) await say([{ text: thought }]);
      run.awake = true;
    }
    if (known() === story.facts.length) await guide("full");
    while (night.state.hour <= story.end) {
      save();
      const end = await playHour();
      if (end === "finale") return finale();
      if (end === "lost") return nextNight();
      night.advance();
      setPeople([]);
      sound.fx("bell");
      if (night.state.hour <= story.end) await bell();
    }
    save();
    return midnight();
  }

  /** 時計が進む。 */
  async function bell() {
    const { hour } = night.state;
    hideAll();
    setHeader(hour);
    const list = story.flow.bells[hour];
    await say([{ text: list[run.n % list.length] }]);
  }

  /** 1時間。みんなが集まれば "finale"、集める途中で人が死ねば "lost"。 */
  async function playHour() {
    const { hour } = night.state;
    setHeader(hour);
    setRoom(run.place);
    setPeople([]);
    // 読み込み直しても、この時間に起きることは変わらない
    night.rng = createRng(run.seed + hour);
    byTendency = new TendencySelector(tendency, createRng(run.seed + hour + 100));
    await live(night.plan());
    const heard = [...new Set(night.sounds(run.place))];
    for (const text of heard) note("音", text);
    const full = known() === story.facts.length;
    const to = await pickPlace(`${HOURS[hour]}。どこへ行く？`, heard, full && (night.canGather() ? "みんなを、囲炉裏に集める" : "火のそばで、二十二時まで待つ"));
    if (to === "gather") {
      if (night.canGather()) return gather();
      // 待っているあいだも、ほかの部屋では時間が進む
      run.place = "irori";
      while (!night.canGather()) { night.enter(null); night.advance(); await live(night.plan()); }
      save();
      return gather();
    }
    await arrive(to);
    const visit = night.enter(to);
    for (const text of visit.traces) note("跡", text);
    await say(visit.traces.map((text) => ({ text })));
    for (const scene of visit.scenes) await say(scene.lines);
    if (visit.scenes.length) {
      const who = [...new Set(visit.scenes.flatMap((s) => s.lines.map((l) => l.who)).filter((id) => id && id !== "you"))];
      if (who.length) note("会", `${who.map(nameOf).join("、")}と会った。`);
    }
    await write(visit.facts);
    if (visit.present.length) await talk(visit.present);
    else {
      const found = night.search(to);
      if (found.found || !(visit.scenes.length || visit.traces.length)) await say(found.lines);
      if (found.found) note("跡", found.lines[0].text);
      await write(found.facts);
    }
    return null;
  }

  /** みんなを呼ぶ。思いつめている人は来ないので、先に迎えに行く。止められなければ false。 */
  async function gather() {
    run.place = "irori";
    hideAll();
    setRoom("irori");
    for (;;) {
      const fate = night.coming()[0];
      if (!fate) return "finale";
      setPeople([]);
      await say([{ text: fate.missing }]);
      run.place = fate.place;
      hideAll();
      sound.fx(fate.place === "outside" ? "snow" : "step");
      setRoom(fate.place);
      setHeader(night.state.hour);
      const event = await confront(fate);
      if (event.victim) {
        await lose(event);
        return "lost";
      }
      setPeople([]);
      run.place = "irori";
      hideAll();
      setRoom("irori");
      await say([{ text: story.flow.back }]);
    }
  }

  /** 目の前で起きかけていることに、言葉をかける。 */
  async function confront(fate) {
    let plea = null;
    if (fate.pleas) {
      await say(night.fit(fate.scene));
      plea = await choose("何と言って、止める？", night.pleas(fate).map((p) => ({ label: p.say, value: p })));
      await say([{ who: "you", text: plea.say.slice(1, -1) }], { keep: true });
    }
    const event = night.confront(fate, plea);
    if (!run.known.includes(fate.id)) run.known.push(fate.id);
    await say(event.lines, { keep: true });
    await write(event.facts);
    return event;
  }

  async function arrive(to) {
    const stay = to === run.place;
    run.place = to;
    hideAll();
    if (!stay) sound.fx(to === "outside" ? "snow" : "step");
    setRoom(to);
    setHeader(night.state.hour);
    // 道の様子は、慣れるまでの2回だけ書く
    const visits = run.visits[to] = (run.visits[to] || 0) + 1;
    const { walk, air } = PLACES[to];
    if (visits <= air.length) await say([{ text: `${stay ? "しばらく、ここにいることにした。" : walk}${air[visits - 1]}` }]);
  }

  async function talk(present) {
    for (const who of present) {
      const news = night.news(who);
      if (!news) continue;
      note("話", `${nameOf(who)}「${news.lines.find((l) => l.who === who).text}」`);
      onstage = [who];
      await say([{ text: news.lead }, ...news.lines], { keep: true });
      break;
    }
    // 断られたときと、大事な話を聞いたあとは、軽い一言で終わらせない
    let last = null;
    let hushed = false;
    let closed = false;
    for (let left = story.talksPerHour; left > 0; left--) {
      const people = present.filter((who) => night.talks(who).length);
      const shy = present.find((who) => night.hushed(who));
      if (shy && !hushed) {
        hushed = true;
        const others = present.filter((id) => id !== shy).map(nameOf).join("と");
        await say([{ text: `${nameOf(shy)}に、話したいことがある。けれど、${others}がいる前では、切り出せない。` }], { keep: true });
      }
      if (!people.length) break;
      setPeople(present);
      const picked = await chooseTalk(people, `この時間に話せるのは、あと${left === 1 ? "一" : "二"}回`);
      if (!picked) break;
      const said = picked.say.match(/^「(.*)」$/);
      const answer = night.say(picked);
      onstage = [picked.to];
      if (said) await say([{ who: "you", text: said[1] }], { keep: true });
      if (picked.every && answer.news) {
        const line = answer.lines.find((l) => l.who === picked.to);
        note("話", `${nameOf(picked.to)}「${line.text}」`);
      }
      await say(answer.lines, { keep: true });
      await write(answer.facts);
      closed = closed || answer.cold || answer.heavy || Boolean((picked.facts || []).length);
      last = closed ? null : picked.to;
    }
    if (last) {
      onstage = [last];
      await say(night.part(last), { keep: true });
    }
  }

  /** 何人もいるときは、先に相手を選ぶ。 */
  async function chooseTalk(people, note) {
    for (;;) {
      const leave = { label: "何も言わずに、離れる", away: true, value: null };
      let who = people[0];
      if (people.length > 1) {
        who = await choose(`誰に声をかける？　${note}`, [...people.map((id) => ({ label: nameOf(id), value: id })), leave]);
        if (!who) return null;
        setPeople([who]);
      }
      const talks = night.talks(who).map((t) => ({ label: t.say, who, value: t }));
      const back = people.length > 1 ? { label: "ほかの人にする", away: true, value: "back" } : leave;
      const picked = await choose(`何と声をかける？　${note}`, [...talks, back]);
      if (picked !== "back") return picked;
      setPeople(people);
    }
  }

  function pickPlace(title, sounds, gather) {
    $("box").hidden = true;
    setSkip(false);
    $("where-title").textContent = title;
    if (!$("plan-art").firstChild) $("plan-art").innerHTML = art.plan();
    $("ears").replaceChildren(...(sounds.length ? sounds : ["風の音のほかには、何も聞こえない。"]).map((text) => el("p", { textContent: text })));
    $("gather").hidden = !gather;
    $("gather").textContent = gather || "";
    $("where").hidden = false;
    $("where").scrollTop = 0;
    return live(new Promise((resolve) => {
      const go = (value) => { $("where").hidden = true; resolve(value); };
      $("spots").replaceChildren(...story.places.map((p) => {
        const [x, y, w, h] = art.PLAN[p.id];
        const here = p.id === run.place;
        const b = el("button", { type: "button", className: here ? "here" : "" }, p.name.replace(/「(.*)」/, " $1"), here ? el("small", { textContent: "いま、ここ" }) : null);
        Object.assign(b.style, { left: `${((x + 40) / 1080) * 100}%`, top: `${((y + 10) / 440) * 100}%`, width: `${(w / 1080) * 100}%`, height: `${(h / 440) * 100}%` });
        b.addEventListener("click", () => go(p.id));
        return b;
      }));
      $("gather").onclick = () => go("gather");
    }));
  }

  /* ---------- 零時 ---------- */

  async function midnight() {
    setHeader(24);
    setRoom(run.place);
    const omens = night.omens();
    await bell();
    await guide(omens.length ? "midnight" : "calm");
    const to = await pickPlace("もうすぐ零時。どこにいる？", omens, false);
    await arrive(to);
    for (let first = true; ; first = false) {
      const next = night.strike(to);
      if (!first) await say([{ text: story.flow.between[next.kind] || story.flow.between.saved }], { keep: true });
      if (next.kind === "here") {
        const event = await confront(next.fate);
        if (!event.victim) continue;
        await lose(event);
        break;
      }
      if (next.kind === "away") {
        const fate = story.fates.find((f) => f.id === next.id);
        const swapped = fate.swap && next.victim !== fate.victim;
        hideAll();
        setPeople([]);
        setRoom((swapped ? fate.swap.awayPlace : fate.awayPlace) || fate.place);
        await say(next.lines);
        await lose({ ...next, why: `${PLACES[fate.place].name}にいれば、止められたかもしれない。` });
        break;
      }
      setPeople([]);
      setRoom("genkan");
      sound.fx("midnight");
      await say(next.lines);
      await write(next.facts);
      setPeople([]);
      const causes = worked();
      run.past.push([run.n, "誰も死ななかった夜", to === "genkan" ? "零時に、玄関で戸の音を聞いた。" : "零時に、玄関のほうで戸が鳴った。",
        causes.length ? causes : ["止めた覚えはない。今夜は、たまたま何も起きなかったのかもしれない。"]]);
      run.wake = { kind: "quiet" };
      break;
    }
    return nextNight();
  }

  /** この夜、自分のしたことで起きなくなった出来事。手帳に残す。 */
  function worked() {
    const did = ({ to, say: said, met, hint, did: other }) => {
      if (to) return `${nameOf(to)}に${said.startsWith("「") ? `${said}と言った` : `、${said}`}。`;
      return met ? `${nameOf(met)}が「${hint}」ところに、居合わせた。` : other;
    };
    return [
      ...[...night.settled].map((id) => `目の前で、止められた。${story.fates.find((f) => f.id === id).calm}`),
      // まだ一度も見ていない出来事なら、何を防いだのかは書かない
      ...night.causes().map((c) => `${c.by.map(did).join("")}${run.known.includes(c.id) ? `だから、${c.calm}` : "それで、今夜は、何かが起きずに済んだ気がする。"}`),
    ];
  }

  /** 人が死んだ夜の終わり。 */
  async function lose({ id, title, victim, why }) {
    setPeople([]);
    sound.fx("death");
    if (!run.known.includes(id)) run.known.push(id);
    run.past.push([run.n, title, `${night.state.hour > story.end ? "零時に" : "零時を待たずに"}、${nameOf(victim)}が死んだ。`, [why, ...worked()]]);
    await card([el("p", { textContent: `第${kanji(run.n)}夜` }), el("h2", { textContent: title }), el("p", { textContent: `${nameOf(victim)}が、死んだ。` })], { solid: true });
    run.wake = { kind: "death", victim, fate: id };
  }

  function nextNight() {
    run.facts = [...night.state.facts];
    run.n += 1;
    run.awake = false;
    startNight();
    save();
    return playNight();
  }

  /* ---------- 最後の夜 ---------- */

  async function finale() {
    const { call, steps, miss, fail, letter } = story.finale;
    run.place = "irori";
    hideAll();
    setRoom("irori");
    setHeader(night.state.hour);
    sound.play("truth");
    gathered = true;
    setPeople([]);
    await say(call);
    let missed = false;
    for (const step of steps) {
      await say(night.fit(step.lead));
      const pages = night.evidence(step).map((id) => ({ label: story.facts.find((f) => f.id === id).short, value: id }));
      for (;;) {
        const id = await choose(step.q, pages);
        if (id === step.answer) break;
        if (missed) {
          await say(fail);
          sound.fx("death");
          run.past.push([run.n, "言葉を間違えた夜", "囲炉裏に集まった人たちは、話を最後まで聞かなかった。"]);
          run.wake = { kind: "broken" };
          gathered = false;
          return nextNight();
        }
        missed = true;
        await say(miss);
      }
      await say(night.answer(step));
    }
    await say(letter);
    run.place = "genkan";
    meta.door = { n: run.n, met: run.met, facts: [...night.state.facts], shown: run.shown, texts: run.texts, night: night.save() };
    store();
    return atDoor();
  }

  /** 戸を開けて、結末を見る。replay は、前に着いた戸の前からのやり直し。進行中の続きは消さない。 */
  async function atDoor(replay = false) {
    const { door, doorQ, doorChoices, doorNo } = story.finale;
    hideAll();
    gathered = false;
    setPeople([]);
    setHeader(24);
    $("goal").children[0].textContent = "戸を、開ける";
    $("goal").children[1].textContent = "";
    setRoom("genkan");
    sound.play(null);
    sound.fx("midnight");
    await say(door);
    let who;
    for (let options = doorChoices; ; options = options.filter((c) => c !== who)) {
      who = await choose(doorQ, options.map((c) => ({ label: nameOf(c), value: c })));
      if (!doorNo[who]) break;
      await say(doorNo[who]);
    }
    const ending = story.endings[who];
    night.state.flags.add(`opened_${who}`);
    sound.fx("door");
    $("view").classList.add("dawn");
    sound.play("dawn");
    await say(ending.lines);
    if (!meta.endings.includes(who)) meta.endings.push(who);
    if (!replay) meta.run = null;
    store();
    await card([el("p", { textContent: "結末" }), el("h2", { textContent: ending.title })], { solid: true, auto: false });
    const ROOM_AFTER = { riku: "kitchen", akari: "outside", kurobe: "irori", you: "genkan" };
    for (const part of night.epilogue()) {
      hideAll();
      setPeople([]);
      setRoom(ROOM_AFTER[part.id]);
      await say(part.lines);
    }
    const count = Object.keys(story.endings).length;
    await card([el("h2", { textContent: "零時のノック" }), el("p", { textContent: `くり返した夜　${kanji(run.n)}` }), el("p", { textContent: `見た結末　${meta.endings.length} / ${count}` }),
      el("p", { textContent: meta.endings.length < count ? "戸を開ける人が変われば、結末も変わります。" : "すべての結末を、見届けました。" })],
    { solid: true, buttons: [...(meta.endings.length < count ? [["最後の戸の前へ", "door", true]] : []), ["表紙へ", "title", false]] }).then((to) => (to === "door" ? enterDoor() : toTitle()));
  }

  /* ---------- 手帳 ---------- */

  const PAGES = { ten: "十年前の今夜", people: "宿の人たち", tonight: "今夜のこと", past: "これまでの夜" };
  const line = (who, text) => el("li", {}, who ? el("b", { textContent: who }) : null, text);

  function page(id) {
    if (id === "ten") {
      return [el("p", { textContent: "わかったことが、起きた順に並ぶ。夜が戻っても消えない。" }), el("ol", { className: "facts" }, ...story.facts.map((f) => {
        const done = run.facts.includes(f.id);
        // 前のことがわかるまで、問いそのものを見せない
        const open = done || matches(f.when, { facts: new Set(run.facts) });
        // 何夜も過ぎたら、手がかりをはっきり書く
        const hint = run.n >= HELP_FROM ? f.help || f.clue : f.clue;
        const clue = f.more && run.facts.includes(f.more.fact) ? f.more.text : hint;
        return el("li", { className: done ? "" : "open" }, el("b", { textContent: open ? f.ask : "まだ、何を調べればいいのか、わからない" }), open ? el("span", { textContent: done ? written(f.id) : clue }) : null);
      }))];
    }
    if (id === "people") {
      return story.cast.map((c) => el("div", { className: "person" }, drawn("", art.figure(c.id, "normal").replace('viewBox="10 30 380 610"', c.id === "hina" ? 'viewBox="100 180 200 230"' : 'viewBox="90 40 220 255"')).firstChild,
        el("div", {}, el("b", { textContent: c.full }), el("p", { textContent: c.look }),
          ...(ABOUT[c.id] || []).filter((f) => run.facts.includes(f)).map((f) => el("p", { textContent: written(f) })))));
    }
    if (id === "tonight") {
      if (!run.notes.length) return [el("p", { textContent: "まだ、何も書いていない。" })];
      const LABEL = { 音: "聞こえた", 跡: "残っていた", 会: "会った", 話: "聞いた" };
      let hour = null;
      return [el("ul", { className: "lines" }, ...run.notes.flatMap(([h, kind, text]) => {
        const head = h === hour ? [] : [el("li", { className: "time", textContent: HOURS[h] })];
        hour = h;
        return [...head, line(LABEL[kind], text)];
      }))];
    }
    return [el("ul", { className: "lines" }, line("第一夜", "手紙を渡した。零時に、澄江が死んだ。"), ...run.past.flatMap(([n, title, text, why = []]) => [line(`第${kanji(n)}夜`, `${title}。${text}`), ...why.map((w) => el("li", { className: "why", textContent: w }))]))];
  }

  function openSheet(title, className, nodes) {
    $("sheet-title").textContent = title;
    $("tabs").hidden = true;
    $("sheet-body").className = className;
    $("sheet-body").replaceChildren(...nodes);
    if (!$("sheet").open) $("sheet").showModal();
    $("sheet-body").scrollTop = 0;
    $("sheet-body").focus();
  }

  function openBook(id = "ten") {
    $("book").classList.remove("fresh");
    openSheet("手帳", "", page(id));
    $("tabs").hidden = false;
    $("tabs").replaceChildren(...Object.entries(PAGES).map(([key, name]) => {
      const b = el("button", { type: "button", textContent: name });
      b.setAttribute("aria-pressed", String(key === id));
      b.addEventListener("click", () => openBook(key));
      return b;
    }));
  }

  function openLog() {
    openSheet("読み返す", "", [el("ul", { className: "lines" }, ...history.map((h) => line(h.who ? nameOf(h.who) : null, h.text)))]);
    $("sheet-body").scrollTop = $("sheet-body").scrollHeight;
  }

  function openMenu() {
    const button = (label, action) => {
      const b = el("button", { type: "button", className: "plain", textContent: label });
      b.addEventListener("click", action);
      return b;
    };
    openSheet("メニュー", "settings", [
      el("p", { textContent: "一時間ごとに、自動で保存しています。表紙に戻っても、この時間のはじめから続けられます。" }),
      button("表紙へ戻る", () => { $("sheet").close(); toTitle(); }), ...settings(),
    ]);
  }

  function settings() {
    const s = meta.settings;
    const change = (key, value) => { s[key] = value; applySettings(); store(); };
    const row = (label, input, className = "") => el("label", { className }, ...(className ? [input, el("span", { textContent: label })] : [el("span", { textContent: label }), input]));
    const choice = (label, key, items) => {
      const select = el("select", {}, ...items.map(([value, text]) => el("option", { value, textContent: text })));
      select.value = s[key];
      select.addEventListener("change", () => change(key, select.value));
      return row(label, select);
    };
    const range = (label, key) => {
      const input = el("input", { type: "range", min: 0, max: 100, step: 5, value: s[key] });
      input.addEventListener("input", () => change(key, Number(input.value)));
      return row(label, input);
    };
    const check = (label, key) => {
      const input = el("input", { type: "checkbox", checked: s[key] });
      input.addEventListener("change", () => change(key, input.checked));
      return row(label, input, "check");
    };
    const field = (label, key, placeholder) => {
      const input = el("input", { type: "text", value: s[key], placeholder, spellcheck: false });
      input.addEventListener("change", () => { change(key, input.value.trim()); selector.warned = false; });
      return row(label, input);
    };
    const status = el("p");
    status.setAttribute("role", "status");
    const test = el("button", { type: "button", className: "plain", textContent: "つながるか試す" });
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
    return [
      el("h3", { textContent: "読みやすさと音" }),
      choice("文字の速さ", "speed", [["slow", "ゆっくり"], ["normal", "ふつう"], ["fast", "速い"], ["instant", "一度に出す"]]),
      choice("文字の大きさ", "size", [["s", "小さめ"], ["m", "ふつう"], ["l", "大きめ"]]),
      range("曲", "music"), range("物音", "effect"), check("画面の動きを減らす", "calm"),
      el("h3", { textContent: "宿の人たちの行動の決め方" }),
      el("p", { textContent: "オフのときは、前にSLMが選んだ傾向で動きます。オンにすると、この端末で動くSLMが、性格とその夜の経緯を見て毎回選びます。" }),
      check("端末のSLMに選ばせる", "slm"), field("接続先", "url", "http://127.0.0.1:1234/v1"), field("モデル名", "model", "例: qwen3-1.7b"), test, status,
    ];
  }

  /* ---------- 表紙 ---------- */

  function show(id) { for (const name of ["title", "play"]) $(name).hidden = name !== id; }

  function toTitle() {
    epoch += 1;
    press = null;
    setSkip(false);
    hideAll();
    gathered = false;
    setPeople([]);
    $("view").classList.remove("dawn");
    setRoom("outside");
    sound.play("title");
    const count = Object.keys(story.endings).length;
    $("continue").hidden = !meta.run;
    $("continue").textContent = meta.run && meta.run.phase === "night" ? `つづきから（第${kanji(meta.run.n)}夜）` : "つづきから";
    $("new").className = meta.run ? "" : "lead";
    $("door").hidden = !(meta.door && meta.endings.length);
    $("endings").hidden = !meta.endings.length;
    $("endings").replaceChildren(el("li", { textContent: `見た結末　${meta.endings.length} / ${count}` }), ...meta.endings.map((id) => el("li", { textContent: story.endings[id].title })));
    show("title");
  }

  function enter(state) {
    epoch += 1;
    sound.start();
    run = { ...FRESH(), ...structuredClone(state) };
    night = null;
    history = [];
    $("view").classList.remove("dawn");
    $("book").classList.remove("fresh");
    show("play");
  }

  const FRESH = () => ({ phase: "prologue", scene: 0, n: 1, facts: ["letter"], met: [], visits: {}, shown: {}, texts: {}, seed: Math.floor(Math.random() * 2 ** 31), notes: [], past: [], known: [], guided: [], place: "irori", wake: null, awake: false, night: null });

  function resume() {
    enter(meta.run);
    if (run.phase === "prologue") return prologue();
    startNight(run.night);
    return playNight();
  }

  function enterDoor() {
    const { n, met, facts, shown, texts = {}, night: saved } = meta.door;
    enter({ ...FRESH(), phase: "night", n, met, facts, shown, texts, place: "genkan" });
    startNight(saved);
    return atDoor(true);
  }

  const fresh = () => { enter(FRESH()); return prologue(); };
  $("continue").addEventListener("click", resume);
  $("door").addEventListener("click", enterDoor);
  $("title-settings").addEventListener("click", () => openSheet("設定", "settings", settings()));
  $("new").addEventListener("click", () => {
    if (!meta.run) return fresh();
    const yes = el("button", { type: "button", className: "plain", textContent: "はじめからにする" });
    yes.addEventListener("click", () => { $("sheet").close(); fresh(); });
    return openSheet("はじめから遊びますか", "", [el("p", { textContent: "いまの続きと手帳は消えます。見た結末は残ります。" }), yes]);
  });
  $("sheet-close").addEventListener("click", () => $("sheet").close());
  $("book").addEventListener("click", () => openBook());
  $("log").addEventListener("click", openLog);
  $("skip").addEventListener("click", () => setSkip(!skipping));
  $("menu").addEventListener("click", openMenu);
  $("play").addEventListener("click", (event) => {
    if (press && !event.target.closest("button")) press();
  });
  addEventListener("keydown", (event) => {
    if (!["Enter", " "].includes(event.key) || $("sheet").open || !press || event.target.closest("button, input, select")) return;
    event.preventDefault();
    if (!event.repeat) press();
  });
  addEventListener("pointermove", (event) => {
    if (calm() || event.pointerType === "touch") return;
    const x = event.clientX / innerWidth - 0.5;
    const y = event.clientY / innerHeight - 0.5;
    $("view").style.transform = `translate(${-x * 1.6}%, ${-y * 1.2}%)`;
  });
  addEventListener("pointerdown", () => sound.start(), { once: true });

  applySettings();
  toTitle();
  requestAnimationFrame(snow);
})();

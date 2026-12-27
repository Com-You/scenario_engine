(function () {
  "use strict";
  const { HttpSelector, RandomSelector, Session, createRng } = window.ScenarioRuntime;
  const library = JSON.parse(document.getElementById("library").textContent);
  const $ = (id) => document.getElementById(id);
  const STORE = "classroom_slm_v1";
  const DEFAULTS = {
    mode: "random",
    device: { base_url: "http://127.0.0.1:1234/v1", model: "" },
    server: { base_url: "", model: "" },
  };
  let settings = loadSettings();
  let session = null;

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE));
      if (saved && saved.device && saved.server && saved.mode) return saved;
    } catch { /* 保存が壊れていれば既定値で始める */ }
    return structuredClone(DEFAULTS);
  }

  function name(id) {
    return library.pack.cast.find((c) => c.id === id).name;
  }

  function show(event) {
    const entry = document.createElement("p");
    entry.className = `entry ${event.kind}`;
    if (event.offscreen) entry.classList.add("offscreen");
    if (event.to && event.kind !== "event") {
      const who = document.createElement("span");
      who.className = "who";
      who.textContent = `${name(event.speaker)} → ${name(event.to)}`;
      entry.append(who);
    }
    if (event.kind === "input") entry.classList.add("mine");
    if (event.stage === "furious") entry.classList.add("furious");
    if (event.kind === "ending") {
      const label = document.createElement("strong");
      label.textContent = event.label;
      entry.append(label);
    }
    entry.append(event.kind === "period" ? `${event.text}、あなたがいない間に` : event.text);
    $("log").append(entry);
    $("log").scrollTop = $("log").scrollHeight;
  }

  function controls() {
    return [$("text"), $("send"), ...$("away").querySelectorAll("button")];
  }

  function refresh() {
    const { state, pack } = session;
    const labels = Object.fromEntries(pack.relations.bands.map((b) => [b.id, b.label]));
    $("round").textContent = `${session.round} / ${pack.flow.rounds}`;
    // プレイヤーの気持ちは遊ぶ人が決めるものなので、数値から決めつけて見せない
    const shown = Object.keys(state.feelings).filter((key) => !key.startsWith(`${session.player.id}>`));
    $("relations").replaceChildren(...shown.map((key) => {
      const [from, to] = key.split(">");
      const row = document.createElement("div");
      row.className = "pair";
      const pair = document.createElement("span");
      pair.textContent = `${name(from)} → ${name(to)}`;
      const bond = state.kinds.find((kind) => kind.id === state.bond(from, to));
      const value = document.createElement("b");
      value.textContent = bond ? bond.label : labels[state.band(from, to)];
      row.append(pair, value);
      return row;
    }));
    if (session.waitingFor) {
      document.querySelector(`input[name=to][value="${session.waitingFor}"]`).checked = true;
    }
    for (const control of controls()) control.disabled = session.finished;
    $("status").textContent = session.finished ? "物語はここまでです。"
      : session.waitingFor ? `${name(session.waitingFor)}があなたの返事を待っています。`
      : "";
  }

  function begin() {
    let selector;
    const seed = Math.floor(Math.random() * 2 ** 31);
    let problem = "";
    try {
      selector = settings.mode === "random"
        ? new RandomSelector(createRng(seed + 1))
        : new HttpSelector(settings);
    } catch (error) {
      problem = `${error.message}。乱数で選びます。`;
      selector = new RandomSelector(createRng(seed + 1));
    }
    session = new Session({ library, selector, seed });
    $("log").replaceChildren();
    session.start().forEach(show);
    refresh();
    session.warm();
    if (problem) $("status").textContent = problem;
  }

  async function send(event) {
    event.preventDefault();
    const text = $("text").value.trim();
    if (!text || session.finished || $("send").disabled) return;
    const to = document.querySelector("input[name=to]:checked").value;
    let shown = 0;
    await play(async (current) => {
      const events = await current.say(text, to, (reply) => {
        $("text").value = "";
        reply.forEach(show);
        shown = reply.length;
      });
      return events.slice(shown);
    });
  }

  /** 1手進める。終わるまで操作を止め、起きたことを画面に足す。 */
  async function play(step) {
    const current = session;
    const failures = current.stats.fallback;
    for (const control of controls()) control.disabled = true;
    $("restart").disabled = true;
    $("apply").disabled = true;
    $("status").textContent = "考えています…";
    try {
      (await step(current)).forEach(show);
    } finally {
      $("restart").disabled = false;
      $("apply").disabled = false;
      refresh();
    }
    if (current.stats.fallback > failures) {
      $("status").textContent = "SLMが答えなかったため、一部を乱数で選びました。";
    }
    current.warm();
    if (!current.finished) $("text").focus();
  }

  function fillSettings() {
    const target = settings[$("mode").value];
    $("base").value = target ? target.base_url : "";
    $("model").value = target ? target.model : "";
    $("base").disabled = $("model").disabled = !target;
  }

  $("title").textContent = library.pack.title;
  library.pack.cast.filter((c) => !c.is_player).forEach((c, i) => {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    Object.assign(radio, { type: "radio", name: "to", value: c.id, checked: i === 0 });
    label.append(radio, ` ${c.name}`);
    $("targets").append(label);
  });
  for (const period of library.pack.offscreen.periods) {
    const button = document.createElement("button");
    Object.assign(button, { type: "button", className: "plain", textContent: period.label });
    button.addEventListener("click", () => play((current) => current.passTime(period.id)));
    $("away").append(button);
  }
  $("mode").value = settings.mode;
  fillSettings();
  $("mode").addEventListener("change", fillSettings);
  $("apply").addEventListener("click", () => {
    settings.mode = $("mode").value;
    if (settings[settings.mode]) {
      settings[settings.mode] = { ...settings[settings.mode], base_url: $("base").value.trim(), model: $("model").value.trim() };
    }
    localStorage.setItem(STORE, JSON.stringify(settings));
    begin();
  });
  $("form").addEventListener("submit", send);
  $("restart").addEventListener("click", begin);
  begin();
})();

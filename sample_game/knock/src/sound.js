/** 風、火、時計、戸を叩く音と、少ない音の曲。WebAudio で鳴らし、音源のファイルは使わない。 */
(function (root) {
  "use strict";

  const note = (n) => 440 * 2 ** ((n - 69) / 12);
  // 部屋ごとの、風・火・時計の大きさ
  const ROOMS = {
    outside: [0.5, 0, 0], genkan: [0.2, 0, 0.5], irori: [0.07, 0.6, 0.25], kitchen: [0.08, 0.12, 0.05],
    ume: [0.13, 0, 0.04], matsu: [0.11, 0.2, 0.04], storage: [0.24, 0, 0],
  };
  // 曲は、短い旋律をくり返す。null は休み
  const TUNES = {
    title: { beat: 0.62, notes: [69, 72, 76, null, 74, 72, 69, null, 67, 69, 72, null, 69, null, null, null], low: [45, 41, 43, 45] },
    truth: { beat: 0.74, notes: [64, null, 69, null, 67, null, 65, 64, 62, null, 64, null, 60, null, null, null], low: [45, 38, 41, 40] },
    dawn: { beat: 0.56, notes: [72, 76, 79, null, 77, 76, 72, null, 74, 77, 81, 79, 76, null, null, null], low: [48, 53, 50, 43] },
  };

  class Sound {
    constructor() {
      this.volume = { music: 0.5, effect: 0.7 };
      this.place = null;
      this.tune = null;
      this.step = 0;
    }

    /** ブラウザの決まりで、最初の操作のあとでないと鳴らせない。 */
    start() {
      if (this.context) return;
      const Context = root.AudioContext || root.webkitAudioContext;
      if (!Context) return;
      const c = this.context = new Context();
      this.music = c.createGain();
      this.effect = c.createGain();
      this.music.connect(c.destination);
      this.effect.connect(c.destination);
      const size = c.sampleRate * 3;
      this.noise = c.createBuffer(1, size, c.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
      // 風: 雑音を、ゆっくり動くふるいに通す
      const wind = c.createBufferSource();
      wind.buffer = this.noise;
      wind.loop = true;
      const sieve = c.createBiquadFilter();
      sieve.type = "bandpass";
      sieve.frequency.value = 420;
      sieve.Q.value = 1.4;
      const sway = c.createOscillator();
      const depth = c.createGain();
      sway.frequency.value = 0.09;
      depth.gain.value = 230;
      sway.connect(depth).connect(sieve.frequency);
      this.wind = c.createGain();
      this.wind.gain.value = 0;
      wind.connect(sieve).connect(this.wind).connect(this.effect);
      wind.start();
      sway.start();
      this.setVolume(this.volume);
      this.setPlace(this.place);
      this.next = c.currentTime + 0.2;
      this.tick = c.currentTime + 0.5;
      setInterval(() => this.schedule(), 150);
    }

    setVolume(volume) {
      this.volume = volume;
      if (!this.context) return;
      this.music.gain.setTargetAtTime(volume.music * 0.7, this.context.currentTime, 0.2);
      this.effect.gain.setTargetAtTime(volume.effect, this.context.currentTime, 0.1);
    }

    setPlace(place) {
      this.place = place;
      if (this.context) this.wind.gain.setTargetAtTime(place ? ROOMS[place][0] : 0.12, this.context.currentTime, 0.5);
    }

    play(tune) {
      if (tune === this.tune) return;
      this.tune = tune;
      this.step = 0;
    }

    tone(out, freq, at, length, gain, type = "sine") {
      const osc = this.context.createOscillator();
      const env = this.context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(gain, at + Math.min(0.012, length / 4));
      env.gain.exponentialRampToValueAtTime(0.0001, at + length);
      osc.connect(env).connect(out);
      osc.start(at);
      osc.stop(at + length + 0.05);
    }

    hiss(at, length, gain, freq, type = "bandpass") {
      const c = this.context;
      const source = c.createBufferSource();
      source.buffer = this.noise;
      const sieve = c.createBiquadFilter();
      sieve.type = type;
      sieve.frequency.value = freq;
      const env = c.createGain();
      env.gain.setValueAtTime(gain, at);
      env.gain.exponentialRampToValueAtTime(0.0001, at + length);
      source.connect(sieve).connect(env).connect(this.effect);
      source.start(at, Math.random() * 2, length + 0.05);
    }

    schedule() {
      const c = this.context;
      if (c.state !== "running" || document.hidden) {
        this.next = Math.max(this.next, c.currentTime + 0.2);
        this.tick = Math.max(this.tick, c.currentTime + 0.2);
        return;
      }
      const [, fire, clock] = ROOMS[this.place] || [0, 0, 0];
      while (this.tick < c.currentTime + 0.4) {
        if (clock) this.hiss(this.tick, 0.03, clock * 0.35, 2600);
        this.tick += 1;
      }
      if (fire && Math.random() < 0.35) this.hiss(c.currentTime + Math.random() * 0.15, 0.02 + Math.random() * 0.04, fire * 0.3, 1200 + Math.random() * 2400);
      const t = TUNES[this.tune];
      while (this.next < c.currentTime + 0.5) {
        if (!t || !this.volume.music) { this.next += 0.2; continue; }
        const n = t.notes[this.step % t.notes.length];
        if (n) {
          this.tone(this.music, note(n), this.next, t.beat * 4, 0.075);
          this.tone(this.music, note(n + 12), this.next, t.beat * 2, 0.018);
        }
        if (this.step % 4 === 0) this.tone(this.music, note(t.low[(this.step / 4) % 4]), this.next, t.beat * 6, 0.1, "triangle");
        this.step += 1;
        this.next += t.beat;
      }
    }

    knock(at) {
      for (let i = 0; i < 3; i++) {
        const t = at + i * 0.52;
        this.tone(this.effect, 92, t, 0.2, 0.7);
        this.tone(this.effect, 168, t, 0.09, 0.35, "triangle");
        this.hiss(t, 0.05, 0.4, 700, "lowpass");
      }
    }

    fx(name) {
      if (!this.context || !this.volume.effect) return;
      const at = this.context.currentTime + 0.01;
      const bell = (t, gain) => { this.tone(this.effect, 392, t, 2.6, gain); this.tone(this.effect, 1046, t, 1.1, gain * 0.35); this.tone(this.effect, 196, t, 3, gain * 0.7); };
      if (name === "step") for (let i = 0; i < 4; i++) this.hiss(at + i * 0.27, 0.09, 0.22, 260, "lowpass");
      if (name === "snow") for (let i = 0; i < 4; i++) this.hiss(at + i * 0.3, 0.16, 0.12, 2300);
      if (name === "bell") bell(at, 0.14);
      if (name === "midnight") for (let i = 0; i < 4; i++) bell(at + i * 1.1, 0.17);
      if (name === "knock") this.knock(at);
      if (name === "write") for (let i = 0; i < 5; i++) this.hiss(at + i * 0.11, 0.09, 0.09, 3800);
      if (name === "death") { this.tone(this.effect, 55, at, 3.6, 0.5); this.tone(this.effect, 58.3, at, 3.4, 0.35); }
      if (name === "door") { this.hiss(at, 0.8, 0.25, 500); this.tone(this.effect, 70, at + 0.7, 0.3, 0.5); }
    }
  }

  root.KnockSound = Sound;
})(typeof window === "undefined" ? globalThis : window);

/** 音楽と効果音。WebAudio で鳴らし、音源のファイルは使わない。 */
(function (root) {
  "use strict";

  const note = (n) => 440 * 2 ** ((n - 69) / 12);

  // 1小節ごとの和音（MIDI の番号）と、旋律の置き方
  const THEMES = {
    day: { beat: 0.42, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], bright: 1 },
    evening: { beat: 0.52, chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]], bright: 0.7 },
    night: { beat: 0.62, chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [55, 57, 60, 62]], bright: 0.5 },
    match: { beat: 0.24, chords: [[52, 55, 59, 64], [48, 55, 60, 64], [50, 57, 62, 66], [47, 54, 59, 62]], bright: 1.2, drive: true },
    ending: { beat: 0.56, chords: [[60, 64, 67, 72], [59, 62, 67, 71], [57, 60, 64, 69], [53, 57, 60, 65]], bright: 0.9 },
  };
  const ARP = [0, 2, 1, 3, 2, 1, 3, 2];

  class Sound {
    constructor() {
      this.volume = { music: 0.5, effect: 0.6 };
      this.theme = null;
      this.step = 0;
    }

    /** ブラウザの決まりで、最初の操作のあとでないと鳴らせない。 */
    start() {
      if (this.context) return;
      const Context = root.AudioContext || root.webkitAudioContext;
      if (!Context) return;
      this.context = new Context();
      this.music = this.context.createGain();
      this.effect = this.context.createGain();
      this.music.connect(this.context.destination);
      this.effect.connect(this.context.destination);
      this.setVolume(this.volume);
      this.next = this.context.currentTime + 0.1;
      setInterval(() => this.schedule(), 120);
    }

    setVolume(volume) {
      this.volume = volume;
      if (!this.context) return;
      this.music.gain.setTargetAtTime(volume.music * 0.5, this.context.currentTime, 0.2);
      this.effect.gain.value = volume.effect;
    }

    play(theme) {
      if (theme === this.theme) return;
      this.theme = theme;
      this.step = 0;
    }

    tone(out, freq, at, length, gain, type = "sine") {
      const osc = this.context.createOscillator();
      const env = this.context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(gain, at + Math.min(0.03, length / 4));
      env.gain.exponentialRampToValueAtTime(0.0001, at + length);
      osc.connect(env).connect(out);
      osc.start(at);
      osc.stop(at + length + 0.05);
    }

    schedule() {
      if (this.context.state !== "running" || document.hidden) {
        this.next = Math.max(this.next, this.context.currentTime + 0.1);
        return;
      }
      const t = THEMES[this.theme];
      while (this.next < this.context.currentTime + 0.4) {
        if (!t || !this.volume.music) { this.next += 0.2; continue; }
        const chord = t.chords[Math.floor(this.step / 8) % t.chords.length];
        const i = this.step % 8;
        if (i === 0) {
          for (const n of chord) this.tone(this.music, note(n - 12), this.next, t.beat * 8.5, 0.045);
          this.tone(this.music, note(chord[0] - 24), this.next, t.beat * 5, 0.13, "triangle");
        }
        if (t.drive) this.tone(this.music, note(chord[0] - 24), this.next, t.beat * 0.8, i % 2 ? 0.05 : 0.1, "sawtooth");
        // 同じ並びをくり返しすぎないように、小節ごとに休みの位置を変える
        if ((this.step * 7 + Math.floor(this.step / 16) * 3) % 5 !== 0) {
          this.tone(this.music, note(chord[ARP[i]] + 12), this.next, t.beat * 2.4, 0.05 * t.bright, "triangle");
        }
        this.step += 1;
        this.next += t.beat;
      }
    }

    fx(name) {
      if (!this.context || !this.volume.effect) return;
      const at = this.context.currentTime + 0.005;
      const seq = (list, type, gain) => list.forEach(([n, d, l]) => this.tone(this.effect, note(n), at + d, l, gain, type));
      if (name === "page") seq([[84, 0, 0.05]], "sine", 0.03);
      if (name === "choose") seq([[72, 0, 0.09], [79, 0.06, 0.16]], "triangle", 0.1);
      if (name === "day") seq([[60, 0, 0.6], [67, 0.12, 0.6], [72, 0.24, 0.9]], "triangle", 0.1);
      if (name === "up") seq([[76, 0, 0.14], [81, 0.08, 0.22]], "sine", 0.07);
      if (name === "down") seq([[64, 0, 0.16], [57, 0.1, 0.28]], "sine", 0.08);
      if (name === "hit") seq([[40, 0, 0.18], [28, 0.02, 0.35], [88, 0, 0.05]], "square", 0.12);
      if (name === "block") seq([[52, 0, 0.1], [47, 0.03, 0.14]], "square", 0.09);
      if (name === "miss") seq([[45, 0, 0.2], [38, 0.08, 0.3]], "sawtooth", 0.07);
      if (name === "end") seq([[60, 0, 0.8], [64, 0.18, 0.8], [67, 0.36, 0.8], [72, 0.54, 1.4]], "triangle", 0.1);
    }
  }

  root.WeekSound = Sound;
})(typeof window === "undefined" ? globalThis : window);

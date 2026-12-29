/** Sons e música originais, sintetizados na hora com a Web Audio API. */
const SFX = {
  click: [['square', 520, 0, 0.04, 0.12]],
  ok: [['square', 523, 0, 0.07, 0.16], ['square', 784, 0.07, 0.1, 0.16]],
  money: [['square', 988, 0, 0.06, 0.16], ['square', 1319, 0.06, 0.16, 0.16]],
  bad: [['sawtooth', 220, 0, 0.12, 0.14], ['sawtooth', 156, 0.12, 0.2, 0.14]],
  event: [['triangle', 659, 0, 0.09, 0.3], ['triangle', 880, 0.1, 0.09, 0.3], ['triangle', 659, 0.2, 0.12, 0.3]],
  phone: [['square', 1175, 0, 0.05, 0.12], ['square', 1175, 0.1, 0.05, 0.12]],
  day: [['triangle', 392, 0, 0.14, 0.3], ['triangle', 523, 0.14, 0.14, 0.3], ['triangle', 659, 0.28, 0.24, 0.3]],
  achievement: [['square', 659, 0, 0.09, 0.16], ['square', 784, 0.09, 0.09, 0.16], ['square', 988, 0.18, 0.09, 0.16], ['square', 1319, 0.27, 0.28, 0.16]],
  step: [['triangle', 130, 0, 0.03, 0.18]],
};
// Melodia em graus da escala; null é pausa. Baixo no contratempo, com balanço de bossa.
const MELODY = [7, null, 9, 11, null, 9, 7, null, 4, null, 6, 7, null, null, 2, null, 5, null, 7, 9, null, 7, 5, null, 4, null, 2, 0, null, null, null, null];
const BASS = [0, null, null, 0, null, null, 4, null, 5, null, null, 5, null, null, 2, null, 3, null, null, 3, null, null, 0, null, 4, null, null, 4, null, null, 4, null];
const SCALE = [0, 2, 4, 5, 7, 9, 11];
const freq = (degree, base) => base * 2 ** ((SCALE[degree % 7] + 12 * Math.floor(degree / 7)) / 12);

export class Sound {
  constructor(settings) { this.settings = settings; this.ctx = null; this.step = 0; }

  /** Navegadores só liberam áudio depois de um toque: chamado no primeiro clique. */
  unlock() {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext ?? window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        this.sfx = this.ctx.createGain();
        this.music = this.ctx.createGain();
        this.sfx.connect(this.ctx.destination);
        this.music.connect(this.ctx.destination);
        this.apply();
        this.next = this.ctx.currentTime + 0.1;
        this.timer = setInterval(() => this.#schedule(), 120);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch { this.ctx = null; }
  }
  apply() {
    if (!this.ctx) return;
    this.sfx.gain.value = this.settings.sfx / 100;
    this.music.gain.value = (this.settings.music / 100) * 0.35;
  }
  #tone(out, [type, hz, at, dur, vol], start) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(vol, start + at);
    gain.gain.exponentialRampToValueAtTime(0.001, start + at + dur);
    osc.connect(gain).connect(out);
    osc.start(start + at);
    osc.stop(start + at + dur + 0.02);
  }
  play(name) {
    if (!this.ctx || !this.settings.sfx) return;
    for (const note of SFX[name] ?? SFX.click) this.#tone(this.sfx, note, this.ctx.currentTime);
  }
  #schedule() {
    if (!this.ctx || document.hidden || !this.settings.music) { if (this.ctx) this.next = this.ctx.currentTime + 0.1; return; }
    while (this.next < this.ctx.currentTime + 0.35) {
      const i = this.step % MELODY.length;
      const verse = Math.floor(this.step / MELODY.length) % 4;
      if (MELODY[i] !== null && verse !== 3) this.#tone(this.music, ['square', freq(MELODY[i] + (verse === 2 ? 2 : 0), 261.6), 0, 0.2, 0.14], this.next);
      if (BASS[i] !== null) this.#tone(this.music, ['triangle', freq(BASS[i], 130.8), 0, 0.28, 0.5], this.next);
      if (i % 4 === 2) this.#tone(this.music, ['square', 3200, 0, 0.02, 0.05], this.next);
      this.next += 0.17;
      this.step += 1;
    }
  }
}

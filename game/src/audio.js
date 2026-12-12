// Every sound is synthesised with WebAudio: soft footsteps, a brass key
// chime, hedge snips, thorn pricks, and a little fountain fanfare.
export class SoundKit {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  ensureContext() {
    if (!this.context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) this.context = new AudioCtor();
    }
    if (this.context && this.context.state === 'suspended') {
      this.context.resume();
    }
    return this.context;
  }

  tone(frequency, seconds, type = 'sine', volume = 0.12, delay = 0, slideTo = null) {
    if (!this.enabled) return;
    const context = this.ensureContext();
    if (!context) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  step() { this.tone(190, 0.07, 'triangle', 0.045, 0, 150); }
  bump() { this.tone(95, 0.12, 'sine', 0.11, 0, 70); }
  seed() { this.tone(880, 0.16, 'sine', 0.12); this.tone(1318, 0.22, 'sine', 0.1, 0.07); }
  key() {
    this.tone(659, 0.14, 'triangle', 0.14);
    this.tone(988, 0.2, 'triangle', 0.14, 0.09);
    this.tone(1318, 0.3, 'sine', 0.12, 0.18);
  }
  thorn() { this.tone(320, 0.16, 'sawtooth', 0.07, 0, 140); }
  snip() { this.tone(1400, 0.06, 'square', 0.05); this.tone(900, 0.09, 'square', 0.05, 0.06); }
  compass() { this.tone(523, 0.18, 'sine', 0.1, 0, 784); }
  locked() { this.tone(220, 0.14, 'square', 0.06); this.tone(185, 0.18, 'square', 0.06, 0.1); }
  unlock() {
    this.tone(392, 0.16, 'triangle', 0.13);
    this.tone(587, 0.16, 'triangle', 0.13, 0.1);
    this.tone(784, 0.3, 'triangle', 0.13, 0.2);
  }
  fanfare() {
    [523, 659, 784, 1046].forEach((note, index) => {
      this.tone(note, 0.34, 'triangle', 0.14, index * 0.13);
    });
    this.tone(1318, 0.55, 'sine', 0.12, 0.55);
  }
}

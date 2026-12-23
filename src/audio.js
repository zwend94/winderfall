export class AudioSystem {
  constructor(muted = false) {
    this.muted = muted;
    this.context = null;
    this.master = null;
  }

  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.65;
    this.master.connect(this.context.destination);
    this.startAmbience();
  }

  startAmbience() {
    const context = this.context;
    const length = context.sampleRate * 3;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      last = last * 0.985 + (Math.random() * 2 - 1) * 0.015;
      data[i] = last;
    }
    const wind = context.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    const gain = context.createGain();
    gain.gain.value = 0.16;
    wind.connect(filter).connect(gain).connect(this.master);
    wind.start();

    for (const [frequency, volume] of [[110, 0.018], [164.81, 0.012], [220, 0.008]]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const pad = context.createGain();
      pad.gain.value = volume;
      oscillator.connect(pad).connect(this.master);
      oscillator.start();
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.65, this.context.currentTime, 0.04);
    }
  }

  tone(frequency, duration, { type = 'sine', volume = 0.12, endFrequency = frequency, delay = 0 } = {}) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.03);
  }

  noise(duration = 0.12, volume = 0.1, frequency = 1000) {
    if (!this.context || this.muted) return;
    const length = Math.ceil(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
  }

  play(name) {
    if (!this.context || this.muted) return;
    switch (name) {
      case 'attack':
        this.noise(0.13, 0.08, 1500);
        this.tone(240, 0.12, { type: 'triangle', volume: 0.05, endFrequency: 90 });
        break;
      case 'hit':
        this.noise(0.1, 0.13, 500);
        this.tone(95, 0.13, { type: 'square', volume: 0.06, endFrequency: 55 });
        break;
      case 'hurt':
        this.tone(150, 0.25, { type: 'sawtooth', volume: 0.08, endFrequency: 65 });
        break;
      case 'pickup':
        this.tone(520, 0.12, { volume: 0.08, endFrequency: 760 });
        this.tone(780, 0.16, { volume: 0.05, delay: 0.08 });
        break;
      case 'potion':
        this.tone(330, 0.35, { volume: 0.07, endFrequency: 660 });
        break;
      case 'quest':
        [392, 523.25, 659.25].forEach((note, index) => this.tone(note, 0.4, { volume: 0.065, delay: index * 0.12 }));
        break;
      case 'waystone':
        [220, 330, 440, 660].forEach((note, index) => this.tone(note, 0.8, { volume: 0.07, delay: index * 0.14 }));
        break;
      case 'level':
        [440, 554.37, 659.25, 880].forEach((note, index) => this.tone(note, 0.45, { volume: 0.07, delay: index * 0.09 }));
        break;
      case 'death':
        this.tone(180, 1.2, { type: 'triangle', volume: 0.1, endFrequency: 45 });
        break;
      case 'jump':
        this.tone(180, 0.12, { type: 'triangle', volume: 0.035, endFrequency: 260 });
        break;
      case 'wolfAggro':
        this.tone(115, 0.35, { type: 'sawtooth', volume: 0.045, endFrequency: 75 });
        break;
      case 'wolfAttack':
        this.noise(0.12, 0.07, 700);
        break;
      case 'wolfDeath':
        this.tone(130, 0.4, { type: 'triangle', volume: 0.05, endFrequency: 55 });
        break;
      case 'bossAwaken':
      case 'bossAggro':
        this.tone(65, 1.1, { type: 'sawtooth', volume: 0.09, endFrequency: 42 });
        break;
      case 'bossAttack':
      case 'bossHeavyAttack':
        this.noise(0.25, 0.12, 240);
        this.tone(70, 0.35, { type: 'square', volume: 0.07, endFrequency: 35 });
        break;
      case 'bossDeath':
        [110, 82.4, 55].forEach((note, index) => this.tone(note, 0.9, { type: 'sawtooth', volume: 0.07, delay: index * 0.18, endFrequency: 35 }));
        break;
      case 'ui':
        this.tone(420, 0.07, { volume: 0.035, endFrequency: 480 });
        break;
      default:
        break;
    }
  }
}

import { storage } from './storage.js';

class SoundManager {
  constructor() {
    this.ctx = null;
    this.enabled = storage.get('soundEnabled', true);
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    storage.set('soundEnabled', this.enabled);
    if (this.enabled) {
      this.playTap();
    }
    return this.enabled;
  }

  playTone(freq, duration = 0.08, type = 'sine', volume = 0.14, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTap() {
    this.playTone(520, 0.055, 'triangle', 0.1);
  }

  playSwap() {
    this.playTone(420, 0.06, 'sine', 0.1);
    this.playTone(560, 0.06, 'sine', 0.08, 0.04);
  }

  playInvalid() {
    this.playTone(230, 0.09, 'sawtooth', 0.07);
    this.playTone(185, 0.1, 'sawtooth', 0.07, 0.07);
  }

  playMatch(combo = 1) {
    // コンボが上がるほど音階が上がるポップな和音
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const base = scale[Math.min(combo - 1, scale.length - 1)];
    this.playTone(base, 0.11, 'triangle', 0.14, 0);
    this.playTone(base * 1.25, 0.13, 'sine', 0.12, 0.055);
  }

  playFinish() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.16, 'triangle', 0.13, idx * 0.08);
    });
  }

  playChirp(baseFreq = 1280) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.98, now + 0.13);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playReward() {
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.15, 'triangle', 0.14, idx * 0.075);
    });
  }
}

export const sound = new SoundManager();

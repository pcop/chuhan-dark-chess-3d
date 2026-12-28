import { TerrainTheme } from '../game/types';

interface AudioSettings {
  bgmVolume: number;
  sfxVolume: number;
  muted: boolean;
}

const STORAGE_KEY = 'chuhan-dark-chess-audio-v1';

// Frequencies for pentatonic scales
const VALLEY_MELODY = [
  523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 0,
  659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25, 0,
  783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 523.25, 0,
  587.33, 659.25, 783.99, 587.33, 523.25, 392.0, 523.25, 0,
];
const VALLEY_BASS = [
  261.63, 0, 392.0, 0, 261.63, 0, 329.63, 0,
  293.66, 0, 440.0, 0, 329.63, 0, 392.0, 0,
];

const CHIBI_MELODY = [
  293.66, 349.23, 392.0, 440.0, 523.25, 440.0, 392.0, 349.23,
  293.66, 293.66, 440.0, 392.0, 349.23, 329.63, 293.66, 0,
  523.25, 587.33, 698.46, 587.33, 523.25, 440.0, 392.0, 440.0,
  523.25, 440.0, 392.0, 349.23, 440.0, 392.0, 293.66, 0,
];

const SNOW_MELODY = [
  440.0, 0, 523.25, 0, 659.25, 0, 587.33, 0,
  783.99, 0, 659.25, 0, 523.25, 0, 440.0, 0,
  392.0, 0, 523.25, 0, 587.33, 0, 659.25, 0,
  783.99, 0, 880.0, 0, 659.25, 0, 440.0, 0,
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private masterGain: GainNode | null = null;

  private bgmVolume = 0.42;
  private sfxVolume = 0.78;
  private muted = false;

  private currentTheme: TerrainTheme = 'valley';
  private schedulerId: number | null = null;
  private isBgmPlaying = false;
  private stepIndex = 0;
  private nextNoteTime = 0;

  constructor() {
    this.loadSettings();
  }

  private loadSettings(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      if (typeof parsed.bgmVolume === 'number') this.bgmVolume = Math.min(1, Math.max(0, parsed.bgmVolume));
      if (typeof parsed.sfxVolume === 'number') this.sfxVolume = Math.min(1, Math.max(0, parsed.sfxVolume));
      if (typeof parsed.muted === 'boolean') this.muted = parsed.muted;
    } catch {
      // Ignore storage errors
    }
  }

  private saveSettings(): void {
    try {
      const data: AudioSettings = {
        bgmVolume: this.bgmVolume,
        sfxVolume: this.sfxVolume,
        muted: this.muted,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage errors
    }
  }

  public getSettings(): AudioSettings {
    return {
      bgmVolume: this.bgmVolume,
      sfxVolume: this.sfxVolume,
      muted: this.muted,
    };
  }

  public setBgmVolume(val: number): void {
    this.bgmVolume = Math.min(1, Math.max(0, val));
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(this.bgmVolume * 0.45, this.ctx.currentTime, 0.04);
    }
    this.saveSettings();
  }

  public setSfxVolume(val: number): void {
    this.sfxVolume = Math.min(1, Math.max(0, val));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.75, this.ctx.currentTime, 0.04);
    }
    this.saveSettings();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.03);
    }
    this.saveSettings();
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmVolume * 0.45;
      this.bgmGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume * 0.75;
      this.sfxGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.isBgmPlaying && this.schedulerId === null) {
      this.startScheduler();
    }
  }

  public startBgm(theme: TerrainTheme): void {
    const themeChanged = this.currentTheme !== theme;
    this.currentTheme = theme;
    this.isBgmPlaying = true;
    if (themeChanged) {
      this.stepIndex = 0;
      if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.06;
    }
    if (this.ctx && this.ctx.state === 'running' && this.schedulerId === null) {
      this.startScheduler();
    }
  }

  public stopBgm(): void {
    this.isBgmPlaying = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private startScheduler(): void {
    if (!this.ctx) return;
    if (this.schedulerId !== null) window.clearInterval(this.schedulerId);
    this.nextNoteTime = this.ctx.currentTime + 0.06;

    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || !this.isBgmPlaying || this.ctx.state !== 'running') return;
      const lookahead = 0.22;
      while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
        this.scheduleBgmStep(this.stepIndex, this.nextNoteTime);
        const stepDur = this.getStepDuration();
        this.nextNoteTime += stepDur;
        this.stepIndex = (this.stepIndex + 1) % 32;
      }
    }, 60);
  }

  private getStepDuration(): number {
    if (this.currentTheme === 'chibi') return 0.19;
    if (this.currentTheme === 'snow') return 0.34;
    return 0.24; // valley
  }

  private scheduleBgmStep(step: number, time: number): void {
    if (!this.ctx || !this.bgmGain) return;

    if (this.currentTheme === 'valley') {
      const freq = VALLEY_MELODY[step % VALLEY_MELODY.length];
      if (freq > 0) {
        // Guzheng pluck
        this.tone(freq, time, 0.38, 'triangle', 0.2, this.bgmGain);
        // Subtle bamboo flute harmony on strong beats
        if (step % 4 === 0) {
          this.tone(freq * 0.5, time, 0.55, 'sine', 0.11, this.bgmGain);
        }
      }
      if (step % 2 === 0) {
        const bass = VALLEY_BASS[(step >> 1) % VALLEY_BASS.length];
        if (bass > 0) {
          this.tone(bass, time, 0.42, 'sine', 0.16, this.bgmGain);
        }
      }
      if (step % 4 === 2) {
        this.woodblock(time, 680, 0.07, this.bgmGain);
      }
    } else if (this.currentTheme === 'chibi') {
      // War drum pattern
      if (step % 4 === 0 || step % 8 === 6) {
        this.taiko(time, 0.34, this.bgmGain);
      }
      if (step % 2 === 1) {
        this.woodblock(time, 920, 0.06, this.bgmGain);
      }
      const freq = CHIBI_MELODY[step % CHIBI_MELODY.length];
      if (freq > 0) {
        // Sharp pipa-like pluck
        this.tone(freq, time, 0.19, 'sawtooth', 0.075, this.bgmGain, 1500);
        this.tone(freq, time, 0.22, 'triangle', 0.13, this.bgmGain);
      }
      if (step % 8 === 0) {
        this.tone(146.83, time, 1.3, 'triangle', 0.14, this.bgmGain);
      }
    } else {
      // Snow ethereal guqin & wind chimes
      const freq = SNOW_MELODY[step % SNOW_MELODY.length];
      if (freq > 0) {
        this.tone(freq, time, 0.95, 'sine', 0.16, this.bgmGain);
        this.tone(freq * 2, time + 0.02, 0.45, 'sine', 0.05, this.bgmGain);
      }
      if (step % 8 === 0) {
        this.tone(220, time, 2.2, 'triangle', 0.08, this.bgmGain);
      }
      if (step % 6 === 3) {
        this.tone(1760, time, 0.7, 'sine', 0.03, this.bgmGain);
      }
    }
  }

  private tone(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    dest: AudioNode,
    lowpassFreq?: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (lowpassFreq) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpassFreq;
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private woodblock(time: number, freq: number, vol: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, time + 0.05);
    env.gain.setValueAtTime(vol, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.07);
  }

  private taiko(time: number, vol: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.22);
    env.gain.setValueAtTime(vol, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  private noiseBurst(time: number, duration: number, vol: number, filterFreq: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, time);
    filter.Q.value = 0.9;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(vol, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    src.start(time);
    src.stop(time + duration + 0.02);
  }

  // ===== SFX Methods =====

  public playUiClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.tone(740, t, 0.06, 'triangle', 0.16, this.sfxGain);
  }

  public playSelect(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.tone(587.33, t, 0.08, 'sine', 0.18, this.sfxGain);
    this.tone(880, t + 0.04, 0.09, 'sine', 0.14, this.sfxGain);
  }

  public playFlip(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.woodblock(t, 540, 0.25, this.sfxGain);
    this.tone(420, t + 0.05, 0.14, 'triangle', 0.18, this.sfxGain);
    this.tone(840, t + 0.1, 0.16, 'sine', 0.2, this.sfxGain);
  }

  public playClockIn(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Cheerful office punch-clock ding-dong!
    this.tone(987.77, t, 0.2, 'sine', 0.24, this.sfxGain);
    this.tone(1318.51, t + 0.11, 0.35, 'sine', 0.26, this.sfxGain);
  }

  public playMove(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.woodblock(t, 360, 0.22, this.sfxGain);
    this.woodblock(t + 0.14, 480, 0.16, this.sfxGain);
  }

  public playCharge(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.18);
    env.gain.setValueAtTime(0.08, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  public playHit(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.taiko(t, 0.38, this.sfxGain);
    this.noiseBurst(t, 0.14, 0.32, 900);
  }

  public playCannonFire(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.taiko(t, 0.32, this.sfxGain);
    this.noiseBurst(t, 0.18, 0.38, 600);
    // Comic whistling shell
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, t + 0.04);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.38);
    env.gain.setValueAtTime(0.11, t + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(t + 0.04);
    osc.stop(t + 0.42);
  }

  public playExplosion(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.taiko(t, 0.5, this.sfxGain);
    this.noiseBurst(t, 0.42, 0.46, 380);
    this.tone(90, t, 0.36, 'sawtooth', 0.15, this.sfxGain, 260);
  }

  public playKnockback(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Comic slide-whistle flying off to the break area!
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(580, t);
    osc.frequency.exponentialRampToValueAtTime(1500, t + 0.18);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.48);
    env.gain.setValueAtTime(0.18, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.55);
  }

  public playFriendlyFire(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Comedic dissonant wah-wah honk
    this.tone(311, t, 0.18, 'sawtooth', 0.18, this.sfxGain, 900);
    this.tone(293, t + 0.2, 0.18, 'sawtooth', 0.18, this.sfxGain, 800);
    this.tone(277, t + 0.4, 0.36, 'sawtooth', 0.18, this.sfxGain, 650);
  }

  public playSoldierKillsGeneral(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Dramatic gong + triumph sting
    this.noiseBurst(t, 0.7, 0.3, 450);
    this.tone(196, t, 0.9, 'sawtooth', 0.16, this.sfxGain, 520);
    this.tone(523.25, t + 0.12, 0.25, 'triangle', 0.22, this.sfxGain);
    this.tone(659.25, t + 0.24, 0.25, 'triangle', 0.22, this.sfxGain);
    this.tone(783.99, t + 0.36, 0.25, 'triangle', 0.24, this.sfxGain);
    this.tone(1046.5, t + 0.48, 0.55, 'triangle', 0.28, this.sfxGain);
  }

  public playCheckAlert(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Crisp, tense ancient bronze gong + double alarm chime
    this.noiseBurst(t, 0.09, 0.24, 1800);
    this.tone(880, t, 0.3, 'triangle', 0.24, this.sfxGain);
    this.tone(1318.51, t, 0.24, 'sine', 0.16, this.sfxGain);
    this.tone(246.94, t, 0.5, 'sawtooth', 0.13, this.sfxGain, 680);

    const t2 = t + 0.14;
    this.noiseBurst(t2, 0.08, 0.2, 2200);
    this.tone(1046.5, t2, 0.42, 'triangle', 0.28, this.sfxGain);
    this.tone(1567.98, t2, 0.34, 'sine', 0.18, this.sfxGain);
    this.tone(293.66, t2, 0.56, 'sawtooth', 0.12, this.sfxGain, 760);
  }

  public playUndo(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.tone(740, t, 0.08, 'sine', 0.16, this.sfxGain);
    this.tone(523.25, t + 0.06, 0.12, 'sine', 0.16, this.sfxGain);
  }

  public playVictoryFanfare(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.tone(f, t + idx * 0.13, idx === 3 ? 0.85 : 0.25, 'triangle', 0.24, this.sfxGain!);
    });
    this.tone(1318.5, t + 0.52, 0.75, 'sine', 0.16, this.sfxGain);
  }

  public playDefeatFanfare(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [392, 349.23, 329.63, 261.63];
    notes.forEach((f, idx) => {
      this.tone(f, t + idx * 0.18, idx === 3 ? 0.75 : 0.25, 'sawtooth', 0.12, this.sfxGain!, 700);
    });
  }
}

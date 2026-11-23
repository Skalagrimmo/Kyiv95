/**
 * Procedural Web Audio synthesizer for KYIV-95 weapon fire, elevator hydraulics, and Health Station feedback.
 */

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(m: boolean): void {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playWeaponFire(weapon: 'shotgun' | 'm16' | 'rg95'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (weapon === 'shotgun') {
      this.noiseBurst(ctx, now, 0.22, 950, 0.28);
      this.tone(ctx, now, 'sawtooth', 120, 42, 0.18, 0.25);
    } else if (weapon === 'm16') {
      this.noiseBurst(ctx, now, 0.08, 1800, 0.2);
      this.tone(ctx, now, 'square', 220, 80, 0.07, 0.16);
    } else {
      // RG-95 High-Voltage Railgun discharge
      this.tone(ctx, now, 'sawtooth', 880, 140, 0.26, 0.22);
      this.tone(ctx, now + 0.02, 'sine', 1420, 260, 0.22, 0.18);
    }
  }

  playElevatorTransition(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, now, 'triangle', 72, 96, 0.32, 0.16);
    this.tone(ctx, now + 0.18, 'sine', 520, 660, 0.14, 0.12);
  }

  playHealthStation(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, now, 'sine', 440, 554, 0.12, 0.15);
    this.tone(ctx, now + 0.1, 'sine', 659, 880, 0.18, 0.15);
  }

  playSectorGenerated(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, now, 'square', 240, 480, 0.09, 0.09);
  }

  private tone(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    cutoffHz: number,
    gainPeak: number,
  ): void {
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration);
  }
}

export const retroAudio = new RetroAudioEngine();

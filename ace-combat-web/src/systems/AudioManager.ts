/**
 * All sound is synthesized with the Web Audio API at runtime (oscillators + filtered
 * noise) instead of shipping audio files, so the game stays a single dependency-free
 * bundle and there is no licensing question around sourced sound effects.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private lockLoopTimer: number | null = null;
  private unlocked = false;

  /** AudioContext must start after a user gesture; call this from the "Start Mission" click. */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    const ctx = new AudioContext();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    this.masterGain = master;
    this.startEngineLoop();
  }

  private startEngineLoop(): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 70;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start();
    this.engineOsc = osc;
    this.engineGain = gain;
  }

  /** speedRatio 0..1 (stall..boost) drives engine pitch/volume for a sense of speed. */
  updateEngine(speedRatio: number): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    const now = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(60 + speedRatio * 160, now, 0.15);
    this.engineGain.gain.setTargetAtTime(0.035 + speedRatio * 0.06, now, 0.15);
  }

  private noiseBurst(duration: number, filterFreq: number, gainValue: number): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  gunShot(): void {
    this.noiseBurst(0.09, 1400, 0.35);
  }

  missileLaunch(): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.6);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.65);
    this.noiseBurst(0.4, 900, 0.15);
  }

  explosion(big = false): void {
    this.noiseBurst(big ? 0.9 : 0.45, big ? 220 : 500, big ? 0.6 : 0.4);
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(big ? 90 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + (big ? 0.8 : 0.4));
    gain.gain.setValueAtTime(big ? 0.5 : 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (big ? 0.8 : 0.4));
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + (big ? 0.85 : 0.45));
  }

  lockBeep(locked: boolean): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(locked ? 1400 : 900, now);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  startMissileWarning(): void {
    if (this.lockLoopTimer !== null) return;
    const beep = (): void => {
      const ctx = this.ctx;
      const master = this.masterGain;
      if (!ctx || !master) return;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      osc.frequency.setValueAtTime(700, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 0.16);
    };
    beep();
    this.lockLoopTimer = window.setInterval(beep, 350);
  }

  stopMissileWarning(): void {
    if (this.lockLoopTimer !== null) {
      window.clearInterval(this.lockLoopTimer);
      this.lockLoopTimer = null;
    }
  }

  setMuted(muted: boolean): void {
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 0.55;
  }
}

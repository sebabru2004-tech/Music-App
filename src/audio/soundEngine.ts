import type { DrumPadId } from '../types/music';

class StudioSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activePianoVoices: Map<number, { stop: () => void }> = new Map();
  private noiseBuffer: AudioBuffer | null = null;

  public muteInstrumentSynth = false; // Useful when Roland F107 or Yamaha DTX outputs own hardware sound

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createWhiteNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playPianoNote(midi: number, velocity = 0.78, autoReleaseSec?: number, forcePlay = false): void {
    if (this.muteInstrumentSynth && !forcePlay) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    // Stop previous voice on same key cleanly
    this.stopPianoNote(midi);

    const now = ctx.currentTime;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    const voiceGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(9000, freq * (4 + velocity * 5)), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.8), now + 1.4);

    // Warm acoustic-electric piano blend (triangle fundamental + sine 2nd harmonic + gentle 3rd)
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.24;

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, now);
    const osc3Gain = ctx.createGain();
    osc3Gain.gain.value = 0.07;

    const peak = Math.max(0.08, Math.min(0.42, velocity * 0.36));
    voiceGain.gain.setValueAtTime(0.001, now);
    voiceGain.gain.linearRampToValueAtTime(peak, now + 0.008);
    voiceGain.gain.exponentialRampToValueAtTime(peak * 0.45, now + 0.35);
    voiceGain.gain.exponentialRampToValueAtTime(0.001, now + 2.6);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    osc3.connect(osc3Gain);
    osc3Gain.connect(filter);

    filter.connect(voiceGain);
    voiceGain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      voiceGain.gain.cancelScheduledValues(t);
      voiceGain.gain.setValueAtTime(Math.max(0.001, voiceGain.gain.value), t);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
      osc1.stop(t + 0.16);
      osc2.stop(t + 0.16);
      osc3.stop(t + 0.16);
      this.activePianoVoices.delete(midi);
    };

    this.activePianoVoices.set(midi, { stop });

    if (autoReleaseSec) {
      window.setTimeout(stop, Math.max(90, autoReleaseSec * 1000));
    } else {
      window.setTimeout(stop, 2600);
    }
  }

  public stopPianoNote(midi: number): void {
    const existing = this.activePianoVoices.get(midi);
    if (existing) {
      existing.stop();
    }
  }

  public playBackingNote(midi: number, durationSec: number, voice: 'bass' | 'chord'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    const osc = ctx.createOscillator();
    osc.type = voice === 'bass' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(voice === 'bass' ? 420 : 1200, now);

    const gain = ctx.createGain();
    const level = voice === 'bass' ? 0.22 : 0.12;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + Math.max(0.15, durationSec));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + Math.max(0.18, durationSec + 0.03));
  }

  public playDrumPad(pad: DrumPadId, velocity = 0.85, forcePlay = false): void {
    if (this.muteInstrumentSynth && !forcePlay) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const v = Math.max(0.18, Math.min(1, velocity));

    if (pad === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      gain.gain.setValueAtTime(0.65 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
      return;
    }

    if (pad === 'snare') {
      // Body tone
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.08);
      oscGain.gain.setValueAtTime(0.32 * v, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.14);

      // Snare wires noise
      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1250;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.38 * v, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.masterGain);
        noise.start(now);
        noise.stop(now + 0.21);
      }
      return;
    }

    if (pad === 'tom_high' || pad === 'tom_mid' || pad === 'tom_floor') {
      const startFreq = pad === 'tom_high' ? 215 : pad === 'tom_mid' ? 158 : 112;
      const endFreq = startFreq * 0.54;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.18);
      gain.gain.setValueAtTime(0.46 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.28);
      return;
    }

    // Cymbals: Hi-Hat Closed/Open, Crash, Ride
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = pad === 'ride' ? 'bandpass' : 'highpass';
      filter.frequency.value = pad === 'crash' ? 4200 : pad === 'ride' ? 5600 : 6800;
      const decay =
        pad === 'hihat_closed' ? 0.065 : pad === 'hihat_open' ? 0.34 : pad === 'ride' ? 0.45 : 0.78;
      const level = pad === 'crash' ? 0.34 : 0.25;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(level * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + decay + 0.03);
    }
  }

  public playMetronomeClick(isAccent: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isAccent ? 1180 : 820, now);
    gain.gain.setValueAtTime(isAccent ? 0.22 : 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}

export const soundEngine = new StudioSoundEngine();

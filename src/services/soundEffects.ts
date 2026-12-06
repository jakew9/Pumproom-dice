/**
 * Lightweight Web Audio API sound synthesizer for Jackbox-style TV stage audio.
 * Zero external audio assets required; degrades silently if autoplay is blocked.
 */

class SoundEffectsEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Warm upbeat pop when a player joins the TV lobby */
  playPlayerJoin(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 523.25, "triangle", now, 0.09, 0.14);
    this.tone(ctx, 659.25, "triangle", now + 0.08, 0.14, 0.16);
  }

  /** Tactile wooden dice rattle when cups shake */
  playDiceShake(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clicks = [0, 0.06, 0.13, 0.19, 0.27, 0.34];
    for (let i = 0; i < clicks.length; i++) {
      const t = now + clicks[i];
      const freq = 240 + ((i * 97) % 280);
      this.tone(ctx, freq, "square", t, 0.025, 0.06);
      this.noiseBurst(ctx, t, 0.03, 900 + i * 180, 0.05);
    }
  }

  /** Crisp lock-in chime when a player places a higher bid */
  playBidLock(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 440, "sine", now, 0.07, 0.14);
    this.tone(ctx, 659.25, "triangle", now + 0.055, 0.16, 0.16);
  }

  /** Dramatic tension chime + snare-like drumroll when LIAR! or SPOT ON! is called */
  playLiarCall(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Dramatic low brass stab
    this.tone(ctx, 146.83, "sawtooth", now, 0.45, 0.12);
    this.tone(ctx, 220, "sawtooth", now, 0.45, 0.09);
    // Accelerating tension roll ticks
    for (let i = 0; i < 8; i++) {
      const t = now + 0.15 + i * 0.065;
      this.noiseBurst(ctx, t, 0.035, 1400 + i * 120, 0.06 + i * 0.008);
    }
  }

  /** Percussive cup lift SFX during one-by-one TV reveal */
  playCupFlip(hasMatches: boolean): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 0.04, 1200, 0.07);
    if (hasMatches) {
      this.tone(ctx, 587.33, "triangle", now + 0.03, 0.12, 0.16);
      this.tone(ctx, 880, "sine", now + 0.1, 0.18, 0.14);
    } else {
      this.tone(ctx, 240, "sine", now + 0.03, 0.1, 0.1);
    }
  }

  /** Low descending bust buzz when a player loses a die */
  playBustBuzz(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.42);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    } catch {
      // Ignore
    }
  }

  /** Celebratory arpeggio for Spot On wins & match champion */
  playVictoryFanfare(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this.tone(ctx, freq, "triangle", now + idx * 0.09, 0.28, 0.16);
    });
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    volume: number,
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    } catch {
      // Ignore Web Audio scheduling errors
    }
  }

  private noiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterFreq: number,
    volume: number,
  ): void {
    try {
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(filterFreq, startTime);
      filter.Q.setValueAtTime(1.5, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(startTime);
    } catch {
      // Ignore
    }
  }
}

export const soundFx = new SoundEffectsEngine();

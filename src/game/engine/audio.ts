/**
 * 《潮蝕協議》零依賴程序化 Web Audio 音效合成器
 */
export class SoundSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(m: boolean) {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16; // ±8% 音高隨機防疲勞

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart * jitter), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd * jitter), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playAttack(heavy = false) {
    this.playTone(heavy ? 190 : 420, heavy ? 70 : 160, heavy ? 0.12 : 0.07, heavy ? 'sawtooth' : 'triangle', 0.055);
  }

  public playHit(isCrit = false) {
    if (isCrit) {
      this.playTone(680, 1180, 0.09, 'square', 0.06);
    } else {
      this.playTone(260, 130, 0.05, 'triangle', 0.04);
    }
  }

  public playKill() {
    this.playTone(180, 62, 0.14, 'sawtooth', 0.075);
  }

  public playHurt() {
    this.playTone(150, 52, 0.22, 'sawtooth', 0.12);
  }

  public playJump() {
    this.playTone(220, 440, 0.1, 'sine', 0.06);
  }

  public playPickup() {
    this.playTone(540, 880, 0.08, 'sine', 0.05);
  }

  public playLevelUp() {
    this.playTone(440, 660, 0.18, 'triangle', 0.09);
    window.setTimeout(() => this.playTone(660, 880, 0.24, 'triangle', 0.09), 110);
  }

  public playBossHorn() {
    this.playTone(115, 78, 0.55, 'sawtooth', 0.11);
  }

  public playDash() {
    this.playTone(340, 120, 0.14, 'triangle', 0.07);
  }
}

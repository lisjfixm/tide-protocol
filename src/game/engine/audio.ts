/**
 * 《潮蝕協議》零依賴程序化 Web Audio 音效合成器（v0.2.0 強化版）
 * 支援按類型節流防爆音、元素差異化射擊音色、首領狂暴號角、勝利／撤離和弦與開箱解碼音效
 */
import type { ElementType, Rarity } from '../data/types';

export class SoundSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private disposed = false;
  /** GDD 11.10.2 主音量 0.0–1.0 */
  private masterVolume = 1;
  private masterGain: GainNode | null = null;
  private lastPlayedMs: Record<string, number> = {};

  private ensureContext(): AudioContext | null {
    if (this.disposed || this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && !this.masterGain) {
      // 主音量匯流節點：所有音效統一經過此增益
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMasterVolume(v: number) {
    this.masterVolume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
    if (this.masterGain) {
      this.masterGain.gain.value = this.masterVolume;
    }
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  private throttle(tag: string, minGapMs: number): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastPlayedMs[tag] ?? 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayedMs[tag] = now;
    return true;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) {
      if (m) {
        this.ctx.suspend().catch(() => {});
      } else {
        this.ctx.resume().catch(() => {});
      }
    }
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
    delaySec = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const jitter = 0.93 + Math.random() * 0.14; // ±7% 音高微調防疲勞

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart * jitter), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd * jitter), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain ?? ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playAttack(heavy = false, element?: ElementType) {
    if (!this.throttle('attack', heavy ? 90 : 55)) return;
    if (element === 'arc') {
      this.playTone(760, 290, 0.09, 'sawtooth', 0.048);
      return;
    }
    if (element === 'heat') {
      this.playTone(230, 75, 0.13, 'sawtooth', 0.058);
      return;
    }
    if (element === 'cryo' || element === 'aqua') {
      this.playTone(620, 340, 0.08, 'sine', 0.048);
      return;
    }
    if (element === 'toxin' || element === 'null') {
      this.playTone(310, 140, 0.11, 'triangle', 0.05);
      return;
    }
    this.playTone(
      heavy ? 190 : 420,
      heavy ? 70 : 160,
      heavy ? 0.12 : 0.07,
      heavy ? 'sawtooth' : 'triangle',
      0.052,
    );
  }

  public playHit(isCrit = false) {
    if (!this.throttle(isCrit ? 'crit' : 'hit', isCrit ? 45 : 38)) return;
    if (isCrit) {
      this.playTone(680, 1180, 0.085, 'square', 0.052);
    } else {
      this.playTone(260, 130, 0.048, 'triangle', 0.036);
    }
  }

  public playKill() {
    if (!this.throttle('kill', 55)) return;
    this.playTone(185, 62, 0.13, 'sawtooth', 0.068);
  }

  public playHurt() {
    if (!this.throttle('hurt', 110)) return;
    this.playTone(150, 52, 0.22, 'sawtooth', 0.11);
  }

  public playJump() {
    if (!this.throttle('jump', 120)) return;
    this.playTone(220, 440, 0.1, 'sine', 0.06);
  }

  public playPickup() {
    if (!this.throttle('pickup', 45)) return;
    this.playTone(540, 880, 0.075, 'sine', 0.048);
  }

  public playLevelUp() {
    this.playTone(440, 660, 0.18, 'triangle', 0.085, 0);
    this.playTone(660, 880, 0.24, 'triangle', 0.085, 0.11);
  }

  public playBossHorn() {
    this.playTone(115, 76, 0.55, 'sawtooth', 0.11);
  }

  public playBossEnrage() {
    this.playTone(138, 92, 0.28, 'sawtooth', 0.11, 0);
    this.playTone(175, 110, 0.42, 'sawtooth', 0.11, 0.18);
  }

  public playDash() {
    if (!this.throttle('dash', 120)) return;
    this.playTone(340, 120, 0.14, 'triangle', 0.07);
  }

  public playReroll() {
    this.playTone(360, 520, 0.09, 'triangle', 0.06, 0);
    this.playTone(520, 740, 0.11, 'sine', 0.06, 0.07);
  }

  public playRevive() {
    this.playTone(330, 660, 0.2, 'triangle', 0.09, 0);
    this.playTone(554, 1108, 0.32, 'sine', 0.09, 0.12);
  }

  public playVictory() {
    this.playTone(440, 554, 0.18, 'triangle', 0.08, 0);
    this.playTone(554, 659, 0.2, 'triangle', 0.08, 0.14);
    this.playTone(659, 880, 0.36, 'triangle', 0.09, 0.28);
  }

  public playDefeat() {
    this.playTone(220, 150, 0.24, 'sawtooth', 0.08, 0);
    this.playTone(150, 78, 0.45, 'sawtooth', 0.08, 0.2);
  }

  public playChestOpen() {
    this.playTone(392, 587, 0.12, 'triangle', 0.07, 0);
    this.playTone(587, 784, 0.18, 'sine', 0.07, 0.1);
  }

  /** v2.0.0：依戰利品稀有度演奏漸進式解碼和弦 */
  public playRarityReveal(rarity: Rarity) {
    if (rarity === 'mythic') {
      this.playTone(523, 659, 0.16, 'triangle', 0.08, 0);
      this.playTone(659, 784, 0.18, 'triangle', 0.08, 0.09);
      this.playTone(784, 1046, 0.24, 'sine', 0.085, 0.18);
      this.playTone(1046, 1318, 0.34, 'sine', 0.08, 0.28);
      return;
    }
    if (rarity === 'elite') {
      this.playTone(440, 554, 0.14, 'triangle', 0.075, 0);
      this.playTone(554, 659, 0.16, 'triangle', 0.075, 0.09);
      this.playTone(659, 880, 0.26, 'sine', 0.08, 0.18);
      return;
    }
    if (rarity === 'advanced') {
      this.playTone(392, 523, 0.13, 'triangle', 0.07, 0);
      this.playTone(523, 659, 0.2, 'sine', 0.07, 0.09);
      return;
    }
    this.playChestOpen();
  }

  public playSupplyDrop() {
    this.playTone(520, 320, 0.16, 'sine', 0.065, 0);
    this.playTone(640, 960, 0.22, 'triangle', 0.07, 0.12);
  }

  public playStreakMilestone() {
    this.playTone(523, 659, 0.1, 'triangle', 0.065, 0);
    this.playTone(659, 784, 0.14, 'sine', 0.065, 0.08);
  }

  public playLowHpWarn() {
    if (!this.throttle('lowhp', 2400)) return;
    this.playTone(130, 95, 0.14, 'sine', 0.05, 0);
    this.playTone(130, 95, 0.14, 'sine', 0.04, 0.18);
  }

  public dispose() {
    this.disposed = true;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.lastPlayedMs = {};
  }
}

/**
 * Utility to play alarm / alert beep sounds using Web Audio API.
 * Works without external audio files and across all modern browsers.
 */
class SoundNotifier {
  private audioCtx: AudioContext | null = null

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass()
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {})
    }
    return this.audioCtx
  }

  /**
   * Play urgent alert sound sequence (high pitch double beep / alarm pulse)
   */
  public playUrgentAlert(): void {
    try {
      const ctx = this.getContext()
      if (!ctx) return

      const now = ctx.currentTime

      // First beep
      const osc1 = ctx.createOscillator()
      const gain1 = ctx.createGain()
      osc1.type = 'sine'
      osc1.frequency.setValueAtTime(880, now) // A5
      osc1.frequency.exponentialRampToValueAtTime(1200, now + 0.15)
      gain1.gain.setValueAtTime(0.3, now)
      gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.18)

      osc1.connect(gain1)
      gain1.connect(ctx.destination)
      osc1.start(now)
      osc1.stop(now + 0.18)

      // Second beep (higher and louder)
      const osc2 = ctx.createOscillator()
      const gain2 = ctx.createGain()
      osc2.type = 'triangle'
      osc2.frequency.setValueAtTime(1046.5, now + 0.22) // C6
      osc2.frequency.exponentialRampToValueAtTime(1500, now + 0.42)
      gain2.gain.setValueAtTime(0.35, now + 0.22)
      gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.45)

      osc2.connect(gain2)
      gain2.connect(ctx.destination)
      osc2.start(now + 0.22)
      osc2.stop(now + 0.45)

      // Third beep for strong emphasis
      const osc3 = ctx.createOscillator()
      const gain3 = ctx.createGain()
      osc3.type = 'sawtooth'
      osc3.frequency.setValueAtTime(1318.5, now + 0.5) // E6
      gain3.gain.setValueAtTime(0.25, now + 0.5)
      gain3.gain.exponentialRampToValueAtTime(0.01, now + 0.75)

      osc3.connect(gain3)
      gain3.connect(ctx.destination)
      osc3.start(now + 0.5)
      osc3.stop(now + 0.75)
    } catch (e) {
      console.warn('Unable to play alert sound:', e)
    }
  }

  /**
   * Play standard subtle confirmation chime
   */
  public playChime(): void {
    try {
      const ctx = this.getContext()
      if (!ctx) return

      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(523.25, now) // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.15) // E5
      gain.gain.setValueAtTime(0.2, now)
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.25)
    } catch (e) {
      // ignore
    }
  }
}

export const soundNotifier = new SoundNotifier()

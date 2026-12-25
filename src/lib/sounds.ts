/**
 * Lightweight party SFX via Web Audio (no asset files).
 * Browsers may require a user gesture before the first note — game taps count.
 */

export type SoundName =
  | 'correct'
  | 'half'
  | 'wrong'
  | 'nobody'
  | 'cancel'
  | 'reveal'
  | 'buzzer'
  | 'winner'
  | 'dailyDouble'
  | 'tick'

let sharedCtx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!sharedCtx) sharedCtx = new AC()
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {})
  }
  return sharedCtx
}

function beep(
  ctx: AudioContext,
  opts: {
    freq: number
    duration: number
    type?: OscillatorType
    gain?: number
    when?: number
    slideTo?: number
  },
) {
  const when = opts.when ?? ctx.currentTime
  const gainLevel = opts.gain ?? 0.12
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = opts.type ?? 'sine'
  osc.frequency.setValueAtTime(opts.freq, when)
  if (opts.slideTo != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), when + opts.duration)
  }
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(gainLevel, when + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + opts.duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(when)
  osc.stop(when + opts.duration + 0.02)
}

/** Play a named cue. Safe to call often; failures are swallowed. */
export function playSound(name: SoundName): void {
  try {
    const ctx = getCtx()
    if (!ctx) return
    const t = ctx.currentTime

    switch (name) {
      case 'correct':
        beep(ctx, { freq: 523.25, duration: 0.12, gain: 0.14, when: t })
        beep(ctx, { freq: 659.25, duration: 0.12, gain: 0.14, when: t + 0.1 })
        beep(ctx, { freq: 783.99, duration: 0.22, gain: 0.16, when: t + 0.2 })
        break
      case 'half':
        beep(ctx, { freq: 440, duration: 0.1, gain: 0.1, when: t })
        beep(ctx, { freq: 554.37, duration: 0.16, gain: 0.12, when: t + 0.1 })
        break
      case 'wrong':
        beep(ctx, {
          freq: 220,
          duration: 0.35,
          type: 'square',
          gain: 0.08,
          when: t,
          slideTo: 110,
        })
        break
      case 'nobody':
        beep(ctx, { freq: 300, duration: 0.08, type: 'triangle', gain: 0.06, when: t })
        beep(ctx, { freq: 240, duration: 0.12, type: 'triangle', gain: 0.05, when: t + 0.1 })
        break
      case 'cancel':
        // Soft descending “whoosh” — distinct from scoring
        beep(ctx, {
          freq: 480,
          duration: 0.18,
          type: 'triangle',
          gain: 0.07,
          when: t,
          slideTo: 180,
        })
        beep(ctx, {
          freq: 320,
          duration: 0.22,
          type: 'sine',
          gain: 0.05,
          when: t + 0.06,
          slideTo: 120,
        })
        break
      case 'reveal':
        beep(ctx, { freq: 392, duration: 0.1, type: 'triangle', gain: 0.1, when: t })
        beep(ctx, { freq: 523.25, duration: 0.14, type: 'triangle', gain: 0.12, when: t + 0.09 })
        beep(ctx, { freq: 659.25, duration: 0.2, type: 'sine', gain: 0.11, when: t + 0.18 })
        break
      case 'buzzer':
        beep(ctx, { freq: 140, duration: 0.45, type: 'sawtooth', gain: 0.1, when: t })
        beep(ctx, { freq: 110, duration: 0.45, type: 'square', gain: 0.06, when: t + 0.05 })
        beep(ctx, { freq: 90, duration: 0.5, type: 'sawtooth', gain: 0.08, when: t + 0.35 })
        break
      case 'winner':
        ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          beep(ctx, { freq, duration: 0.22, type: 'triangle', gain: 0.12, when: t + i * 0.14 })
        })
        beep(ctx, { freq: 1318.5, duration: 0.45, type: 'sine', gain: 0.1, when: t + 0.55 })
        break
      case 'dailyDouble':
        beep(ctx, { freq: 196, duration: 0.15, type: 'square', gain: 0.09, when: t })
        beep(ctx, { freq: 392, duration: 0.15, type: 'square', gain: 0.1, when: t + 0.14 })
        beep(ctx, { freq: 587.33, duration: 0.28, type: 'triangle', gain: 0.14, when: t + 0.28 })
        break
      case 'tick':
        beep(ctx, { freq: 880, duration: 0.04, type: 'square', gain: 0.04, when: t })
        break
      default:
        break
    }
  } catch {
    // Autoplay / unsupported — ignore
  }
}

/** Unlock audio on first user gesture (call from a click handler once). */
export function unlockAudio(): void {
  getCtx()
}

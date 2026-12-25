import { useEffect, useRef, useState } from 'react'
import { halfPoints, nextPicker, wrongPenalty, type ClueAwards } from '../game/engine'
import { CATEGORY_MAP } from '../data/categories'
import { playSound, unlockAudio } from '../lib/sounds'
import type { GameState, TeamId } from '../types'

const TIMER_SECONDS = 30

type Props = {
  state: GameState
  onReveal: () => void
  /** Optional host hint when both teams are stuck. */
  onHint: () => void
  /** One tap: apply score and return to the board. */
  onScore: (awards: ClueAwards) => void
  /** Wrong tap: close clue before reveal without opening the cell. */
  onCancel: () => void
}

export function ClueModal({ state, onReveal, onHint, onScore, onCancel }: Props) {
  const cell = state.active
  const [secondsLeft, setSecondsLeft] = useState(TIMER_SECONDS)
  const buzzedRef = useRef(false)
  const ddPlayedRef = useRef(false)
  const clueId = cell?.clue.id

  // Reset timer + DD sting whenever a new clue opens.
  useEffect(() => {
    if (!clueId) return
    setSecondsLeft(TIMER_SECONDS)
    buzzedRef.current = false
    ddPlayedRef.current = false
  }, [clueId])

  // Daily Double fanfare once per open.
  useEffect(() => {
    if (!cell?.dailyDouble || ddPlayedRef.current) return
    ddPlayedRef.current = true
    unlockAudio()
    playSound('dailyDouble')
  }, [cell])

  // 30s countdown while answer is hidden.
  useEffect(() => {
    if (!cell || state.answerRevealed || state.awaitingContinue) return

    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          window.clearInterval(id)
          return 0
        }
        const next = s - 1
        // Soft ticks in the last 5 seconds.
        if (next <= 5 && next > 0) playSound('tick')
        return next
      })
    }, 1000)

    return () => window.clearInterval(id)
  }, [cell, clueId, state.answerRevealed, state.awaitingContinue])

  // Buzzer at zero (once).
  useEffect(() => {
    if (secondsLeft !== 0 || state.answerRevealed || buzzedRef.current) return
    buzzedRef.current = true
    playSound('buzzer')
  }, [secondsLeft, state.answerRevealed])

  // Hooks must run unconditionally (before any early return).
  useEffect(() => {
    if (!cell) return

    const onKey = (e: KeyboardEvent) => {
      // Let browser shortcuts work (Cmd/Ctrl+R refresh, Alt combos, held keys).
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }
      if (e.key.toLowerCase() === 'r' && !state.answerRevealed) {
        e.preventDefault()
        unlockAudio()
        playSound('reveal')
        onReveal()
        return
      }
      // H: optional host hint before answer reveal.
      if (
        e.key.toLowerCase() === 'h' &&
        !state.answerRevealed &&
        !state.hintRevealed &&
        Boolean(cell.clue.hint?.trim())
      ) {
        e.preventDefault()
        unlockAudio()
        playSound('tick')
        onHint()
        return
      }
      // Escape / Backspace: leave before reveal without scoring.
      if (
        (e.key === 'Escape' || e.key === 'Backspace') &&
        !state.answerRevealed &&
        !state.awaitingContinue
      ) {
        e.preventDefault()
        unlockAudio()
        playSound('cancel')
        onCancel()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    cell,
    state.answerRevealed,
    state.hintRevealed,
    state.awaitingContinue,
    onReveal,
    onHint,
    onCancel,
  ])

  if (!cell) return null

  const isDailyDouble = Boolean(cell.dailyDouble)
  const face = cell.value
  const full = isDailyDouble ? face * 2 : face
  const half = halfPoints(full)
  const wrong = wrongPenalty(full)
  const categoryName = CATEGORY_MAP[cell.categoryId]?.name ?? cell.categoryId
  const pickerName = state.control === 'A' ? state.teamA.name : state.teamB.name
  const pickerColor = state.control === 'A' ? 'var(--team-a)' : 'var(--team-b)'
  const nextName =
    nextPicker(state.control) === 'A' ? state.teamA.name : state.teamB.name
  const canScore = state.answerRevealed
  const canCancel = !state.answerRevealed && !state.awaitingContinue
  const hintText = cell.clue.hint?.trim() || ''
  const canShowHint = Boolean(hintText) && !state.answerRevealed && !state.hintRevealed
  const timerActive = !state.answerRevealed
  const timerUrgent = timerActive && secondsLeft <= 5
  const timerPct = Math.max(0, Math.min(100, (secondsLeft / TIMER_SECONDS) * 100))

  const handleReveal = () => {
    unlockAudio()
    playSound('reveal')
    onReveal()
  }

  const handleHint = () => {
    if (!canShowHint) return
    unlockAudio()
    playSound('tick')
    onHint()
  }

  const handleCancel = () => {
    unlockAudio()
    playSound('cancel')
    onCancel()
  }

  const scoreTeam = (team: TeamId, delta: number, kind: 'correct' | 'half' | 'wrong') => {
    if (!canScore) return
    unlockAudio()
    playSound(kind)
    const points = Number(delta)
    onScore({ team, delta: Number.isFinite(points) ? points : 0 })
  }

  const scoreNobody = () => {
    if (!canScore) return
    unlockAudio()
    playSound('nobody')
    onScore({ team: null, delta: 0 })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/85 p-2 backdrop-blur-sm sm:p-3 md:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="animate-pop flex h-full max-h-[100dvh] w-full max-w-6xl flex-col overflow-y-auto rounded-2xl border border-white/15 bg-gradient-to-b from-[#1a0f2e] to-[#0c0714] p-4 shadow-2xl sm:rounded-3xl sm:p-7 md:p-10"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-widest text-[var(--muted)] uppercase sm:text-sm">
              {categoryName}
            </p>
            <p className="text-lg font-bold tracking-wide text-[var(--gold)] sm:text-xl md:text-2xl">
              {isDailyDouble ? (
                <>
                  <span className="text-[var(--magenta)]">Daily Double</span>
                  <span className="mx-2 text-white/30">·</span>
                  {full} pts <span className="text-sm font-semibold opacity-70">(2×{face})</span>
                </>
              ) : (
                <>{full} pts</>
              )}
            </p>
            <p className="mt-1 text-sm font-semibold sm:text-base" style={{ color: pickerColor }}>
              {pickerName} picked this cell
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold tracking-widest text-[var(--muted)] uppercase sm:text-sm">
              Live scores
            </p>
            <p className="mt-1 text-sm tabular-nums text-white/85 sm:text-base md:text-lg">
              <span style={{ color: 'var(--team-a)' }}>{state.teamA.name}</span>{' '}
              {Number.isFinite(state.teamA.score) ? Math.floor(state.teamA.score) : 0}
              <span className="mx-2 text-white/30">·</span>
              <span style={{ color: 'var(--team-b)' }}>{state.teamB.name}</span>{' '}
              {Number.isFinite(state.teamB.score) ? Math.floor(state.teamB.score) : 0}
            </p>
          </div>
        </div>

        {/* 30-second answer timer */}
        {timerActive && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="font-semibold tracking-wide text-[var(--muted)] uppercase">
                Time to buzz
              </span>
              <span
                className={`font-display tabular-nums text-lg sm:text-xl ${
                  timerUrgent ? 'text-rose-300' : 'text-[var(--gold-2)]'
                }`}
                aria-live="polite"
              >
                {secondsLeft}s
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${
                  timerUrgent
                    ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                    : 'bg-gradient-to-r from-cyan-400 to-[var(--gold)]'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
            {secondsLeft === 0 && (
              <p className="mt-2 text-center text-sm font-bold tracking-wide text-rose-300 uppercase">
                Time’s up — host can still reveal & score
              </p>
            )}
          </div>
        )}

        {isDailyDouble && (
          <div className="mt-4 rounded-2xl border border-[var(--magenta)]/40 bg-[var(--magenta)]/15 px-4 py-3 text-center">
            <p className="text-xs font-bold tracking-[0.25em] text-[var(--magenta)] uppercase sm:text-sm">
              Daily Double
            </p>
            <p className="mt-1 text-sm text-white/80 sm:text-base">
              This cell is worth <strong className="text-[var(--gold-2)]">double</strong> — Correct
              +{full}, Half +{half}, Wrong {wrong}
            </p>
          </div>
        )}

        {/* TV-friendly clue: nearly full-screen, large type */}
        <div className="flex flex-1 flex-col justify-center py-6 sm:py-8 md:py-10">
          <p className="mb-3 text-center text-xs font-bold tracking-[0.28em] text-[var(--muted)] uppercase sm:text-sm">
            Clue
          </p>
          <h2 className="font-display text-center text-3xl leading-snug text-white sm:text-4xl md:text-5xl lg:text-6xl lg:leading-tight">
            {cell.clue.clue}
          </h2>

          {state.answerRevealed ? (
            <div className="mx-auto mt-8 w-full max-w-4xl rounded-2xl border border-[var(--gold)]/30 bg-[var(--gold)]/10 p-5 sm:p-7">
              <p className="text-center text-xs font-bold tracking-widest text-[var(--gold)] uppercase sm:text-sm">
                Answer
              </p>
              <p className="mt-2 text-center text-2xl font-semibold text-[var(--gold-2)] sm:text-3xl md:text-4xl">
                {cell.clue.answer}
              </p>
              {cell.clue.accept && cell.clue.accept.length > 0 && (
                <p className="mt-3 text-center text-sm text-[var(--muted)] sm:text-base">
                  Also accept: {cell.clue.accept.join(' · ')}
                </p>
              )}
            </div>
          ) : (
            <div className="mx-auto mt-8 flex w-full max-w-2xl flex-col gap-3">
              {state.hintRevealed && hintText ? (
                <div className="rounded-2xl border border-cyan-400/30 bg-cyan-400/10 p-4 sm:p-5">
                  <p className="text-center text-xs font-bold tracking-widest text-cyan-300 uppercase sm:text-sm">
                    Host hint
                  </p>
                  <p className="mt-2 text-center text-base font-semibold text-white/90 sm:text-lg md:text-xl">
                    {hintText}
                  </p>
                </div>
              ) : (
                <p className="text-center text-xs text-[var(--muted)] sm:text-sm">
                  Teams stuck? Use <strong className="text-cyan-200">Hint</strong> first, then{' '}
                  <strong className="text-[var(--gold-2)]">Reveal answer</strong> when you need to
                  score.
                </p>
              )}

              {/* Hint + Reveal always side-by-side so hosts never miss Hint */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleHint}
                  disabled={!canShowHint}
                  title={
                    !hintText
                      ? 'No host hint for this clue'
                      : state.hintRevealed
                        ? 'Hint already shown'
                        : 'Show a nudge without naming the answer'
                  }
                  className={`rounded-2xl border px-5 py-4 text-base font-bold transition sm:text-lg ${
                    canShowHint
                      ? 'border-cyan-400/45 bg-cyan-400/15 text-cyan-100 hover:bg-cyan-400/25'
                      : state.hintRevealed && hintText
                        ? 'cursor-default border-cyan-400/20 bg-cyan-400/5 text-cyan-200/70'
                        : 'cursor-not-allowed border-white/10 bg-white/5 text-white/35'
                  }`}
                >
                  {state.hintRevealed && hintText
                    ? 'Hint shown'
                    : hintText
                      ? (
                          <>
                            Show hint <span className="opacity-70">(H)</span>
                          </>
                        )
                      : 'No hint'}
                </button>
                <button
                  type="button"
                  onClick={handleReveal}
                  className="rounded-2xl border border-[var(--gold)]/45 bg-[var(--gold)]/20 px-5 py-4 text-base font-bold text-[var(--gold-2)] hover:bg-[var(--gold)]/30 sm:text-lg"
                >
                  Reveal answer <span className="opacity-70">(R)</span>
                </button>
              </div>

              {canCancel && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="w-full rounded-2xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-[var(--muted)] hover:bg-white/10 sm:text-base"
                >
                  Back to board <span className="opacity-70">(Esc)</span>
                </button>
              )}
              <p className="text-center text-[11px] tracking-wide text-white/40 sm:text-xs">
                Host keys · <span className="text-cyan-200/80">H</span> hint ·{' '}
                <span className="text-[var(--gold-2)]/80">R</span> reveal · Esc back
              </p>
            </div>
          )}
        </div>

        {/* One-tap scoring — applies and closes (only after reveal) */}
        <div className="mt-auto space-y-3 border-t border-white/10 pt-5">
          <p className="text-center text-sm text-[var(--muted)] sm:text-base">
            {canScore ? (
              <>
                Tap once to score and go back. Next pick:{' '}
                <strong className="text-white">{nextName}</strong>
              </>
            ) : (
              <>
                Reveal the answer first, then score. Next pick:{' '}
                <strong className="text-white">{nextName}</strong>
              </>
            )}
          </p>
          <p className="text-center text-xs text-[var(--muted)] sm:text-sm">
            <strong className="text-emerald-300">Half</strong> = +{half} · Wrong ={' '}
            <strong className="text-rose-300">{wrong}</strong> (half the cell, can go negative) ·
            Nobody leaves scores unchanged
          </p>

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {(
              [
                {
                  id: 'A' as const,
                  name: state.teamA.name,
                  color: 'var(--team-a)',
                  score: state.teamA.score,
                },
                {
                  id: 'B' as const,
                  name: state.teamB.name,
                  color: 'var(--team-b)',
                  score: state.teamB.score,
                },
              ] as const
            ).map((team) => {
              return (
                <div
                  key={team.id}
                  className={`rounded-2xl border p-3 transition sm:p-4 ${
                    canScore ? '' : 'opacity-45'
                  }`}
                  style={{
                    borderColor: `color-mix(in srgb, ${team.color} 40%, transparent)`,
                    background: `color-mix(in srgb, ${team.color} 10%, transparent)`,
                  }}
                >
                  <p
                    className="mb-2 truncate text-center text-sm font-bold tracking-wide sm:text-base"
                    style={{ color: team.color }}
                    title={team.name}
                  >
                    {team.name}
                  </p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={!canScore}
                      onClick={() => scoreTeam(team.id, full, 'correct')}
                      className="rounded-xl bg-emerald-500/90 px-3 py-3 text-sm font-bold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:hover:brightness-100 sm:py-3.5 sm:text-base"
                    >
                      Correct +{full}
                    </button>
                    <button
                      type="button"
                      disabled={!canScore}
                      onClick={() => scoreTeam(team.id, half, 'half')}
                      className="rounded-xl bg-emerald-500/40 px-3 py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:hover:brightness-100 sm:text-base"
                    >
                      Half +{half}
                    </button>
                    <button
                      type="button"
                      disabled={!canScore}
                      onClick={() => scoreTeam(team.id, wrong, 'wrong')}
                      className="rounded-xl bg-rose-500/90 px-3 py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:hover:brightness-100 sm:text-base"
                    >
                      Wrong {wrong}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          <button
            type="button"
            disabled={!canScore}
            onClick={scoreNobody}
            className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold text-[var(--muted)] hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-white/5 sm:text-base"
          >
            Nobody — scores stay the same (0 change)
          </button>
        </div>
      </div>
    </div>
  )
}

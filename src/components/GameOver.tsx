import { useEffect, useRef } from 'react'
import { winnerOf } from '../game/engine'
import { playSound, unlockAudio } from '../lib/sounds'
import type { GameState } from '../types'

type Props = {
  state: GameState
  onNewGame: () => void
  onSetup: () => void
  canUndo?: boolean
  onUndo?: () => void
}

function Confetti() {
  const bits = Array.from({ length: 24 }, (_, i) => i)
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {bits.map((i) => (
        <span
          key={i}
          className="absolute top-0 block h-2 w-2 rounded-sm"
          style={{
            left: `${(i * 17) % 100}%`,
            background: i % 3 === 0 ? 'var(--gold)' : i % 3 === 1 ? 'var(--magenta)' : 'var(--cyan)',
            animation: `confetti-fall ${2.5 + (i % 5) * 0.3}s linear ${i * 0.08}s infinite`,
          }}
        />
      ))}
    </div>
  )
}

export function GameOver({ state, onNewGame, onSetup, canUndo = false, onUndo }: Props) {
  const result = winnerOf(state)
  const playedRef = useRef(false)
  const title =
    result === 'tie'
      ? 'It’s a tie!'
      : result === 'A'
        ? `${state.teamA.name} wins!`
        : `${state.teamB.name} wins!`

  useEffect(() => {
    if (playedRef.current) return
    playedRef.current = true
    unlockAudio()
    playSound('winner')
  }, [])

  const requestNewGame = () => {
    if (
      window.confirm(
        'Start a new game with fresh questions?\n\nScores reset to 0. Same team names stay.',
      )
    ) {
      onNewGame()
    }
  }

  const requestSetup = () => {
    if (
      window.confirm(
        'Change teams / mode?\n\nThe finished board will be cleared (names are kept for setup).',
      )
    ) {
      onSetup()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <Confetti />
      <div className="animate-pop relative w-full max-w-lg rounded-3xl border border-[var(--gold)]/40 bg-[#140a22] p-8 text-center shadow-2xl">
        <p className="text-xs font-bold tracking-[0.3em] text-[var(--gold)] uppercase">
          Game over
        </p>
        <h2 className="font-display mt-3 text-4xl text-[var(--gold-2)]">{title}</h2>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[var(--team-a)]/40 bg-[var(--team-a)]/10 p-4">
            <p className="text-xs text-[var(--team-a)]">{state.teamA.name}</p>
            <p className="font-display text-3xl">{state.teamA.score}</p>
          </div>
          <div className="rounded-2xl border border-[var(--team-b)]/40 bg-[var(--team-b)]/10 p-4">
            <p className="text-xs text-[var(--team-b)]">{state.teamB.name}</p>
            <p className="font-display text-3xl">{state.teamB.score}</p>
          </div>
        </div>
        {canUndo && onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="mt-6 w-full rounded-xl border border-cyan-300/40 bg-cyan-400/10 px-4 py-3 text-sm font-semibold text-cyan-200 hover:bg-cyan-400/20"
          >
            Undo last score
          </button>
        )}
        <button
          type="button"
          onClick={requestNewGame}
          className="mt-4 w-full rounded-2xl bg-gradient-to-r from-[var(--magenta)] to-[var(--gold)] px-6 py-4 text-base font-bold text-black"
        >
          New game — new questions
        </button>
        <button
          type="button"
          onClick={requestSetup}
          className="mt-3 w-full rounded-xl border border-white/15 py-3 text-sm text-[var(--muted)]"
        >
          Change teams / mode
        </button>
      </div>
    </div>
  )
}

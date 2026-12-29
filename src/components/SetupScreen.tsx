import { useEffect, useMemo, useState } from 'react'
import { canPlayDifficulty, type AuthSession } from '../auth/session'
import { bankStats } from '../data'
import { difficultyLabel } from '../game/engine'
import type { Difficulty, GameConfig } from '../types'

type Props = {
  session: AuthSession
  /** Last teams / mode when returning from a match. */
  initialConfig?: Partial<GameConfig>
  onStart: (config: GameConfig) => void
  onSignOut: () => void
}

const modes: Difficulty[] = ['easy', 'medium', 'hard']

export function SetupScreen({ session, initialConfig, onStart, onSignOut }: Props) {
  const [teamAName, setTeamAName] = useState(initialConfig?.teamAName?.trim() || 'Team A')
  const [teamBName, setTeamBName] = useState(initialConfig?.teamBName?.trim() || 'Team B')
  const [difficulty, setDifficulty] = useState<Difficulty>(
    initialConfig?.difficulty && canPlayDifficulty(session.role, initialConfig.difficulty)
      ? initialConfig.difficulty
      : 'easy',
  )

  const isHost = session.role === 'host'
  const stats = useMemo(() => bankStats(difficulty), [difficulty])

  // Keep custom names when returning from a match / resume path.
  useEffect(() => {
    if (initialConfig?.teamAName?.trim()) {
      setTeamAName(initialConfig.teamAName.trim())
    }
    if (initialConfig?.teamBName?.trim()) {
      setTeamBName(initialConfig.teamBName.trim())
    }
    if (
      initialConfig?.difficulty &&
      canPlayDifficulty(session.role, initialConfig.difficulty)
    ) {
      setDifficulty(initialConfig.difficulty)
    }
  }, [initialConfig?.teamAName, initialConfig?.teamBName, initialConfig?.difficulty, session.role])

  useEffect(() => {
    if (!canPlayDifficulty(session.role, difficulty)) {
      setDifficulty('easy')
    }
  }, [session.role, difficulty])

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-4 py-10">
      <div className="animate-pop rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur-md sm:p-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold tracking-[0.25em] text-[var(--gold)] uppercase">
            Party quiz night
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                isHost
                  ? 'border-[var(--gold)]/40 bg-[var(--gold)]/15 text-[var(--gold-2)]'
                  : 'border-white/15 bg-white/5 text-[var(--muted)]'
              }`}
            >
              {isHost ? 'Host' : 'Guest'} · {session.displayName}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-full border border-white/15 bg-black/20 px-3 py-1 text-xs font-semibold text-[var(--muted)] hover:bg-white/10"
            >
              Sign out
            </button>
          </div>
        </div>

        <h1 className="font-display text-4xl leading-tight text-[var(--gold-2)] sm:text-5xl">
          Bollywood Jeopardy
        </h1>
        <p className="mt-3 max-w-xl text-sm text-[var(--muted)] sm:text-base">
          Custom team names, one room, host-scored. Each clue awards points to{' '}
          <strong className="text-white">exactly one</strong> team (or nobody). Scores stay saved
          in this browser tab until you sign out or start over.
        </p>

        {!isHost && (
          <p className="mt-4 rounded-xl border border-[var(--cyan)]/25 bg-[var(--cyan)]/10 px-3 py-2 text-xs text-[var(--cyan)]">
            Guest access: <strong>Easy only</strong>. Sign out and use the host access code for
            Medium / Hard.
          </p>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--team-a)] uppercase">
              Team A name
            </span>
            <input
              value={teamAName}
              onChange={(e) => setTeamAName(e.target.value)}
              placeholder="e.g. Sholay Squad"
              className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 outline-none ring-[var(--team-a)] focus:ring-2"
              maxLength={24}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--team-b)] uppercase">
              Team B name
            </span>
            <input
              value={teamBName}
              onChange={(e) => setTeamBName(e.target.value)}
              placeholder="e.g. DDLJ Crew"
              className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 outline-none ring-[var(--team-b)] focus:ring-2"
              maxLength={24}
            />
          </label>
        </div>

        <p className="mt-6 mb-2 text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
          Difficulty
        </p>
        <div className="grid grid-cols-3 gap-2">
          {modes.map((mode) => {
            const allowed = canPlayDifficulty(session.role, mode)
            const active = difficulty === mode
            return (
              <button
                key={mode}
                type="button"
                disabled={!allowed}
                title={allowed ? undefined : 'Host unlock required'}
                onClick={() => allowed && setDifficulty(mode)}
                className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${
                  !allowed
                    ? 'cursor-not-allowed border-white/5 bg-black/10 text-white/25'
                    : active
                      ? 'border-[var(--gold)] bg-[var(--gold)]/15 text-[var(--gold-2)] animate-glow'
                      : 'border-white/10 bg-black/20 text-[var(--muted)] hover:border-white/25'
                }`}
              >
                {difficultyLabel(mode)}
                {!allowed ? ' 🔒' : ''}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">
          {difficultyLabel(difficulty)} bank: {stats.clues} clues · {stats.categories} categories ·
          board uses 30 per game
        </p>

        <button
          type="button"
          onClick={() =>
            onStart({
              teamAName: teamAName.trim() || 'Team A',
              teamBName: teamBName.trim() || 'Team B',
              difficulty,
            })
          }
          className="mt-8 w-full rounded-2xl bg-gradient-to-r from-[var(--magenta)] via-[#ff7a45] to-[var(--gold)] px-6 py-4 text-base font-bold text-black shadow-lg transition hover:brightness-110"
        >
          Start game — new board
        </button>

        <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4 text-xs text-[var(--muted)]">
          <p className="mb-2 font-semibold tracking-wide text-white uppercase">How it plays</p>
          <ul className="space-y-1">
            <li>
              • Play <strong className="text-white">100 first</strong>, finish the row, then unlock
              200 → 300 → 400 → 500
            </li>
            <li>
              • <strong className="text-white">Picks next</strong> chooses an open cell in the
              current row
            </li>
            <li>
              • Big text on the cell is the <strong className="text-white">Clue</strong> (question)
            </li>
            <li>
              • Teams answer out loud → host taps <strong className="text-white">Reveal answer</strong>
            </li>
            <li>
              • Then one tap: <strong className="text-white">Correct</strong> /{' '}
              <strong className="text-white">Half</strong> /{' '}
              <strong className="text-white">Wrong</strong> (−half) for one team, or Nobody
            </li>
            <li>• Wrong costs half the cell and can go negative · Undo fixes a mis-tap</li>
            <li>• Turns alternate · scores resume if you refresh this tab</li>
            <li>
              • Keys: <strong className="text-white">R</strong> reveal · Esc back (Cmd/Ctrl+R still
              refreshes)
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}

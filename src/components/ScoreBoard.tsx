import type { GameState, TeamId } from '../types'
import { difficultyLabel } from '../game/engine'

type Props = {
  state: GameState
}

function TeamCard({
  name,
  score,
  id,
  control,
}: {
  name: string
  score: number
  id: TeamId
  control: TeamId
}) {
  const active = control === id
  const color = id === 'A' ? 'var(--team-a)' : 'var(--team-b)'
  return (
    <div
      className={`rounded-2xl border px-4 py-3 transition ${active ? 'animate-glow' : ''}`}
      style={{
        borderColor: active ? color : 'rgba(255,255,255,0.12)',
        background: active ? `color-mix(in srgb, ${color} 16%, transparent)` : 'rgba(0,0,0,0.25)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color }}>
            {active ? 'Picks next' : id === 'A' ? 'Side A' : 'Side B'}
          </p>
          <p className="text-lg font-semibold text-white">{name}</p>
        </div>
        <p className="font-display text-3xl tabular-nums text-[var(--gold-2)]">
          {Number.isFinite(score) ? Math.floor(score) : 0}
          <span className="ml-1 text-xs font-sans font-semibold tracking-wide text-white/40">
            pts
          </span>
        </p>
      </div>
    </div>
  )
}

export function ScoreBoard({ state }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl text-[var(--gold-2)] sm:text-3xl">
            Bollywood Jeopardy
          </h1>
          <p className="text-xs text-[var(--muted)]">
            {difficultyLabel(state.config.difficulty)} · {state.openedCount}/
            {state.totalCells} opened · one team scores per clue
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <TeamCard
          id="A"
          name={state.teamA.name}
          score={state.teamA.score}
          control={state.control}
        />
        <TeamCard
          id="B"
          name={state.teamB.name}
          score={state.teamB.score}
          control={state.control}
        />
      </div>
    </div>
  )
}

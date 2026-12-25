import { CATEGORY_MAP } from '../data/categories'
import type { BoardCell, GameState } from '../types'
import { ScoreBoard } from './ScoreBoard'

type Props = {
  state: GameState
  onSelect: (cell: BoardCell) => void
  onNewGame: () => void
  onExit: () => void
  canUndo?: boolean
  onUndo?: () => void
}

export function GameBoard({
  state,
  onSelect,
  onNewGame,
  onExit,
  canUndo = false,
  onUndo,
}: Props) {
  const requestNewBoard = () => {
    if (
      window.confirm(
        'Start a new board with the same teams?\n\nScores reset to 0 and a fresh set of questions is dealt.',
      )
    ) {
      onNewGame()
    }
  }

  const requestExit = () => {
    if (
      window.confirm(
        'Back to setup?\n\nThe current board and scores will be cleared (team names are kept).',
      )
    ) {
      onExit()
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
      <ScoreBoard state={state} />

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={requestNewBoard}
          className="rounded-xl border border-[var(--gold)]/40 bg-[var(--gold)]/10 px-3 py-2 text-xs font-semibold text-[var(--gold-2)] hover:bg-[var(--gold)]/20"
        >
          New board (same teams)
        </button>
        <button
          type="button"
          onClick={requestExit}
          className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-[var(--muted)] hover:bg-white/10"
        >
          Back to setup
        </button>
        {canUndo && onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="rounded-xl border border-cyan-300/40 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20"
          >
            Undo last score
          </button>
        )}
      </div>

      <div className="mt-5 overflow-x-auto pb-4">
        <div
          className="grid min-w-[720px] gap-2"
          style={{ gridTemplateColumns: `repeat(${state.board.length}, minmax(0, 1fr))` }}
        >
          {state.board.map((cat) => {
            const blurb = cat.blurb ?? CATEGORY_MAP[cat.id]?.blurb ?? ''
            return (
              <div key={cat.id} className="flex flex-col gap-2">
                <div className="flex min-h-[5.25rem] flex-col items-center justify-center rounded-xl border border-[var(--gold)]/30 bg-gradient-to-b from-[var(--gold)]/20 to-black/40 px-2 py-2.5 text-center">
                  <p className="font-display text-[11px] leading-snug text-[var(--gold-2)] sm:text-xs">
                    {cat.name}
                  </p>
                  {blurb ? (
                    <p className="mt-1 text-[9px] leading-tight text-white/55 sm:text-[10px]">
                      {blurb}
                    </p>
                  ) : null}
                </div>
                {cat.cells.map((cell) => {
                  const opened = cell.opened
                  return (
                    <button
                      key={`${cat.id}-${cell.value}-${cell.clue.id}`}
                      type="button"
                      disabled={opened || state.phase === 'clue'}
                      onClick={() => onSelect(cell)}
                      className={`cell-btn flex h-16 items-center justify-center rounded-xl border text-xl font-bold sm:h-20 sm:text-2xl ${
                        opened
                          ? 'cursor-default border-white/5 bg-black/40 text-white/20'
                          : 'border-cyan-300/20 bg-gradient-to-b from-[#1c3a66] to-[#0b1b33] text-[var(--gold-2)] hover:border-[var(--gold)]/50'
                      }`}
                    >
                      {opened ? '—' : cell.value}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-[var(--muted)]">
        “Picks next” chooses a cell · 30s timer · one hidden Daily Double · host reveals · then
        Correct / Half / Wrong
      </p>
    </div>
  )
}

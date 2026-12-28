import { CATEGORY_MAP } from '../data/categories'
import type { BoardCell, ClueValue, GameState } from '../types'
import { ScoreBoard } from './ScoreBoard'

const VALUE_ORDER: ClueValue[] = [100, 200, 300, 400, 500]

type Props = {
  state: GameState
  onSelect: (cell: BoardCell) => void
  onNewGame: () => void
  onExit: () => void
  canUndo?: boolean
  onUndo?: () => void
}

/**
 * Party flow: play one value tier at a time (100 → 200 → 300 → …).
 * Returns the lowest value that still has an open cell.
 */
function currentValueRow(board: GameState['board']): ClueValue | null {
  for (const value of VALUE_ORDER) {
    if (board.some((cat) => cat.cells.some((cell) => cell.value === value && !cell.opened))) {
      return value
    }
  }
  return null
}

function openLeftInRow(board: GameState['board'], value: ClueValue): number {
  let left = 0
  for (const cat of board) {
    for (const cell of cat.cells) {
      if (cell.value === value && !cell.opened) left += 1
    }
  }
  return left
}

export function GameBoard({
  state,
  onSelect,
  onNewGame,
  onExit,
  canUndo = false,
  onUndo,
}: Props) {
  const activeValue = currentValueRow(state.board)
  const openLeft = activeValue == null ? 0 : openLeftInRow(state.board, activeValue)
  const rowTotal = state.board.length
  const nextValue =
    activeValue == null
      ? null
      : VALUE_ORDER[VALUE_ORDER.indexOf(activeValue) + 1] ?? null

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

      {activeValue != null && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-[var(--gold)]/25 bg-[var(--gold)]/10 px-4 py-2.5 text-center">
          <p className="text-sm font-bold tracking-wide text-[var(--gold-2)] sm:text-base">
            Now playing · {activeValue} pts
          </p>
          <span className="hidden text-white/25 sm:inline">·</span>
          <p className="text-xs text-white/70 sm:text-sm">
            {openLeft} of {rowTotal} left
            {nextValue != null ? ` · next unlocks ${nextValue}` : ' · final row'}
          </p>
        </div>
      )}

      <div className="mt-5 overflow-x-auto pb-4">
        <div
          className="grid min-w-[720px] gap-2"
          style={{ gridTemplateColumns: `repeat(${state.board.length}, minmax(0, 1fr))` }}
        >
          {state.board.map((cat) => {
            const blurb = cat.blurb ?? CATEGORY_MAP[cat.id]?.blurb ?? ''
            const cell =
              activeValue == null
                ? undefined
                : cat.cells.find((c) => c.value === activeValue)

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
                {cell ? (
                  <button
                    type="button"
                    disabled={cell.opened || state.phase === 'clue'}
                    onClick={() => onSelect(cell)}
                    className={`cell-btn flex h-20 items-center justify-center rounded-xl border text-2xl font-bold sm:h-24 sm:text-3xl ${
                      cell.opened
                        ? 'cursor-default border-white/5 bg-black/40 text-white/20'
                        : 'border-cyan-300/20 bg-gradient-to-b from-[#1c3a66] to-[#0b1b33] text-[var(--gold-2)] hover:border-[var(--gold)]/50'
                    }`}
                  >
                    {cell.opened ? '—' : cell.value}
                  </button>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-[var(--muted)]">
        Play 100 first · finish the row to unlock 200 · then 300 · host reveals · Correct / Half /
        Wrong
      </p>
    </div>
  )
}

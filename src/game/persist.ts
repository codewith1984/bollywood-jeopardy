import type {
  BoardCategory,
  BoardCell,
  Difficulty,
  GameConfig,
  GameState,
  Phase,
  TeamId,
  TeamState,
} from '../types'

export const GAME_STORAGE_KEY = 'bollywood-jeopardy-game-v1'
/** One-step undo snapshot (pre-score state). Survives tab refresh. */
export const UNDO_STORAGE_KEY = 'bollywood-jeopardy-undo-v1'

const PHASES: readonly Phase[] = ['setup', 'playing', 'clue', 'finished']
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTeamId(value: unknown): value is TeamId {
  return value === 'A' || value === 'B'
}

function isPhase(value: unknown): value is Phase {
  return typeof value === 'string' && (PHASES as readonly string[]).includes(value)
}

function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && (DIFFICULTIES as readonly string[]).includes(value)
}

function parseTeam(value: unknown, fallbackName: string): TeamState | null {
  if (!isRecord(value)) return null
  if (typeof value.score !== 'number' || !Number.isFinite(value.score)) return null
  const rawName = typeof value.name === 'string' ? value.name : fallbackName
  return {
    name: rawName.trim().slice(0, 24) || fallbackName,
    score: Math.floor(value.score),
  }
}

function parseConfig(value: unknown): GameConfig | null {
  if (!isRecord(value)) return null
  if (typeof value.teamAName !== 'string' || typeof value.teamBName !== 'string') return null
  if (!isDifficulty(value.difficulty)) return null
  return {
    teamAName: value.teamAName.trim().slice(0, 24) || 'Team A',
    teamBName: value.teamBName.trim().slice(0, 24) || 'Team B',
    difficulty: value.difficulty,
  }
}

function parseCell(value: unknown): BoardCell | null {
  if (!isRecord(value)) return null
  if (typeof value.categoryId !== 'string') return null
  if (typeof value.value !== 'number') return null
  if (typeof value.opened !== 'boolean') return null
  if (!isRecord(value.clue)) return null
  const clue = value.clue
  if (typeof clue.id !== 'string' || typeof clue.clue !== 'string' || typeof clue.answer !== 'string') {
    return null
  }
  if (typeof clue.categoryId !== 'string' || typeof clue.difficulty !== 'string') return null
  if (typeof clue.value !== 'number') return null
  const cell = value as BoardCell
  // Normalize optional Daily Double flag from older snapshots.
  if (value.dailyDouble === true) cell.dailyDouble = true
  else if ('dailyDouble' in cell) delete cell.dailyDouble
  return cell
}

function parseBoard(value: unknown): BoardCategory[] | null {
  if (!Array.isArray(value) || value.length === 0) return null
  const board: BoardCategory[] = []
  for (const cat of value) {
    if (!isRecord(cat)) return null
    if (typeof cat.id !== 'string' || typeof cat.name !== 'string') return null
    if (!Array.isArray(cat.cells) || cat.cells.length === 0) return null
    const cells: BoardCell[] = []
    for (const cell of cat.cells) {
      const parsed = parseCell(cell)
      if (!parsed) return null
      cells.push(parsed)
    }
    const blurb = typeof cat.blurb === 'string' ? cat.blurb : undefined
    board.push({
      id: cat.id as BoardCategory['id'],
      name: cat.name,
      ...(blurb ? { blurb } : {}),
      cells,
    })
  }
  return board
}

function parseActive(value: unknown): BoardCell | null {
  if (value === null) return null
  return parseCell(value)
}

/** Validate and normalize a persisted game blob. */
export function parsePersistedGame(raw: unknown): GameState | null {
  if (!isRecord(raw)) return null
  if (!isPhase(raw.phase)) return null
  const config = parseConfig(raw.config)
  if (!config) return null

  const teamA = parseTeam(raw.teamA, config.teamAName)
  const teamB = parseTeam(raw.teamB, config.teamBName)
  if (!teamA || !teamB) return null

  // Prefer live custom names over stale config strings.
  const syncedConfig: GameConfig = {
    ...config,
    teamAName: teamA.name,
    teamBName: teamB.name,
  }

  if (raw.phase === 'setup') {
    return {
      phase: 'setup',
      config: syncedConfig,
      board: [],
      teamA: { name: syncedConfig.teamAName, score: 0 },
      teamB: { name: syncedConfig.teamBName, score: 0 },
      control: 'A',
      active: null,
      answerRevealed: false,
      hintRevealed: false,
      awaitingContinue: false,
      boardSeed: '',
      openedCount: 0,
      totalCells: 0,
    }
  }

  let board = parseBoard(raw.board)
  if (!board) return null
  if (!isTeamId(raw.control)) return null

  let active = parseActive(raw.active ?? null)
  if (raw.active != null && !active) return null

  const totalCells = board.reduce((n, cat) => n + cat.cells.length, 0)
  if (totalCells <= 0) return null

  // Always trust the board for opened count (storage can drift).
  let openedCount = board.reduce(
    (n, cat) => n + cat.cells.filter((c) => c.opened).length,
    0,
  )

  // Mid-clue only makes sense while a cell is active and still unopened.
  let phase: Phase =
    raw.phase === 'clue' && !active ? 'playing' : (raw.phase as Phase)

  if (active && phase === 'clue') {
    const stillOpen = board.some(
      (cat) =>
        cat.id === active!.categoryId &&
        cat.cells.some((c) => c.clue.id === active!.clue.id && !c.opened),
    )
    if (!stillOpen) {
      active = null
      phase = openedCount >= totalCells ? 'finished' : 'playing'
    }
  }

  let awaitingContinue = Boolean(raw.awaitingContinue) && phase === 'clue' && Boolean(active)

  // Scores already applied; UI is one-tap (no Continue) — close the cell on restore.
  if (phase === 'clue' && awaitingContinue && active) {
    const cell = active
    board = board.map((cat) => {
      if (cat.id !== cell.categoryId) return cat
      return {
        ...cat,
        cells: cat.cells.map((c) =>
          c.clue.id === cell.clue.id ? { ...c, opened: true } : c,
        ),
      }
    })
    openedCount = board.reduce(
      (n, cat) => n + cat.cells.filter((c) => c.opened).length,
      0,
    )
    phase = openedCount >= totalCells ? 'finished' : 'playing'
    active = null
    awaitingContinue = false
  }

  if (phase === 'finished' || phase === 'playing') {
    active = null
    awaitingContinue = false
  }

  return {
    phase,
    config: syncedConfig,
    board,
    teamA,
    teamB,
    control: raw.control,
    active: phase === 'clue' ? active : null,
    answerRevealed: Boolean(raw.answerRevealed) && phase === 'clue',
    hintRevealed: Boolean(raw.hintRevealed) && phase === 'clue' && !Boolean(raw.answerRevealed),
    awaitingContinue: awaitingContinue && phase === 'clue',
    boardSeed: typeof raw.boardSeed === 'string' ? raw.boardSeed : '',
    openedCount,
    totalCells,
  }
}

export function readPersistedGame(): GameState | null {
  try {
    const raw = sessionStorage.getItem(GAME_STORAGE_KEY)
    if (!raw) return null
    return parsePersistedGame(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

/** Save in-progress / finished match with scores + custom names. Setup is not stored. */
export function writePersistedGame(state: GameState): void {
  try {
    if (state.phase === 'setup') {
      clearPersistedGame()
      return
    }
    // Always persist live names + integer scores (negatives allowed) so resume stays correct.
    const payload: GameState = {
      ...state,
      teamA: {
        name: state.teamA.name.trim().slice(0, 24) || state.config.teamAName || 'Team A',
        score: Number.isFinite(state.teamA.score) ? Math.floor(state.teamA.score) : 0,
      },
      teamB: {
        name: state.teamB.name.trim().slice(0, 24) || state.config.teamBName || 'Team B',
        score: Number.isFinite(state.teamB.score) ? Math.floor(state.teamB.score) : 0,
      },
      config: {
        ...state.config,
        teamAName: state.teamA.name.trim().slice(0, 24) || state.config.teamAName || 'Team A',
        teamBName: state.teamB.name.trim().slice(0, 24) || state.config.teamBName || 'Team B',
      },
    }
    sessionStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // private mode / quota
  }
}

export function clearPersistedGame(): void {
  try {
    sessionStorage.removeItem(GAME_STORAGE_KEY)
  } catch {
    // private mode
  }
  clearPersistedUndo()
}

/** Save the pre-score snapshot so Undo survives refresh. */
export function writePersistedUndo(state: GameState): void {
  try {
    if (state.phase === 'setup') {
      clearPersistedUndo()
      return
    }
    sessionStorage.setItem(UNDO_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // private mode / quota
  }
}

export function readPersistedUndo(): GameState | null {
  try {
    const raw = sessionStorage.getItem(UNDO_STORAGE_KEY)
    if (!raw) return null
    return parsePersistedGame(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export function clearPersistedUndo(): void {
  try {
    sessionStorage.removeItem(UNDO_STORAGE_KEY)
  } catch {
    // private mode
  }
}

/** True when this snapshot is a live match worth restoring. */
export function isResumableGame(
  state: GameState | null,
): state is GameState & { phase: 'playing' | 'clue' | 'finished' } {
  if (!state) return false
  return state.phase === 'playing' || state.phase === 'clue' || state.phase === 'finished'
}

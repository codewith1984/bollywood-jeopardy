import type {
  BoardCell,
  Difficulty,
  GameConfig,
  GameState,
  TeamId,
} from '../types'
import { buildBoard } from './buildBoard'

/**
 * Host award for one clue — exactly one team gets the delta (or nobody).
 * Scores are mutually exclusive: Team A or Team B, never both on the same clue.
 * Pick control always alternates after the clue (A → B → A → …).
 */
export type ClueAwards = {
  /** Team that receives points; `null` = nobody scores this clue. */
  team: TeamId | null
  /** Points added (or subtracted) for that team only. Ignored when team is null. */
  delta: number
}

const defaultConfig = (): GameConfig => ({
  teamAName: 'Team A',
  teamBName: 'Team B',
  difficulty: 'easy',
})

function normalizeTeamName(name: string, fallback: string): string {
  const trimmed = name.trim().slice(0, 24)
  return trimmed || fallback
}

/** Half the cell value (100 → 50, 300 → 150). */
export function halfPoints(value: number): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.floor(n / 2)
}

/** Wrong-answer penalty: −50% of the cell value (100 → −50). Scores may go negative. */
export function wrongPenalty(value: number): number {
  return -halfPoints(value)
}

export function createSetupState(partial?: Partial<GameConfig>): GameState {
  const config = { ...defaultConfig(), ...partial }
  const teamAName = normalizeTeamName(config.teamAName, 'Team A')
  const teamBName = normalizeTeamName(config.teamBName, 'Team B')
  return {
    phase: 'setup',
    config: { ...config, teamAName, teamBName },
    board: [],
    teamA: { name: teamAName, score: 0 },
    teamB: { name: teamBName, score: 0 },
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

export function startGame(config: GameConfig): GameState {
  const teamAName = normalizeTeamName(config.teamAName, 'Team A')
  const teamBName = normalizeTeamName(config.teamBName, 'Team B')
  const { board, boardSeed } = buildBoard(config.difficulty)
  const totalCells = board.reduce((n, cat) => n + cat.cells.length, 0)
  return {
    phase: 'playing',
    config: {
      ...config,
      teamAName,
      teamBName,
    },
    board,
    teamA: { name: teamAName, score: 0 },
    teamB: { name: teamBName, score: 0 },
    // Team A always opens the match; pick control then alternates each clue.
    control: 'A',
    active: null,
    answerRevealed: false,
    hintRevealed: false,
    awaitingContinue: false,
    boardSeed,
    openedCount: 0,
    totalCells,
  }
}

export function newGame(state: GameState): GameState {
  // Keep custom names from the live teams (source of truth during a match).
  return startGame({
    ...state.config,
    teamAName: state.teamA.name || state.config.teamAName,
    teamBName: state.teamB.name || state.config.teamBName,
  })
}

function markOpened(board: GameState['board'], cell: BoardCell): GameState['board'] {
  return board.map((cat) => {
    if (cat.id !== cell.categoryId) return cat
    return {
      ...cat,
      cells: cat.cells.map((c) =>
        c.clue.id === cell.clue.id ? { ...c, opened: true } : c,
      ),
    }
  })
}

function closeCell(state: GameState, cell: BoardCell): GameState {
  const board = markOpened(state.board, cell)
  const openedCount = state.openedCount + 1
  const finished = openedCount >= state.totalCells
  return {
    ...state,
    board,
    openedCount,
    active: null,
    answerRevealed: false,
    hintRevealed: false,
    awaitingContinue: false,
    phase: finished ? 'finished' : 'playing',
  }
}

export function selectCell(state: GameState, cell: BoardCell): GameState {
  if (state.phase !== 'playing' || cell.opened || state.active) return state
  return {
    ...state,
    phase: 'clue',
    active: cell,
    answerRevealed: false,
    hintRevealed: false,
    awaitingContinue: false,
  }
}

/**
 * Host may reveal anytime during a clue (so they can judge without knowing every answer).
 */
export function revealAnswer(state: GameState): GameState {
  if (state.phase !== 'clue' || !state.active) return state
  return { ...state, answerRevealed: true }
}

/**
 * Host shows an optional hint when both teams are stuck (before answer reveal).
 * Only works when the active clue has a `hint` string.
 */
export function revealHint(state: GameState): GameState {
  if (state.phase !== 'clue' || !state.active || state.answerRevealed) return state
  const hint = state.active.clue.hint?.trim()
  if (!hint) return state
  return { ...state, hintRevealed: true }
}

/**
 * Back out of a wrong cell tap before reveal. Cell stays closed; no score change.
 * After reveal, host must score (or Nobody) — cancel is blocked.
 */
export function cancelClue(s: GameState): GameState {
  return s.phase === 'clue' && !s.answerRevealed
    ? { ...s, phase: 'playing', active: null, hintRevealed: false }
    : s
}

/** Fixed sequence: the other team always picks the next clue. */
export function nextPicker(current: TeamId): TeamId {
  return current === 'A' ? 'B' : 'A'
}

/**
 * @deprecated Prefer `nextPicker` — control always alternates, independent of score.
 */
export function suggestNextControl(
  current: TeamId,
  _team?: TeamId | null,
  _delta?: number,
): TeamId {
  return nextPicker(current)
}

function safeScore(score: number): number {
  const n = Number(score)
  if (!Number.isFinite(n)) return 0
  // Allow negatives — wrong answers from 0 go below zero.
  return Math.floor(n)
}

function applyDelta(score: number, delta: number): number {
  const d = Number(delta)
  const add = Number.isFinite(d) ? d : 0
  return safeScore(safeScore(score) + add)
}

/**
 * Host scores the clue for exactly one team (or nobody), flips pick control
 * to the other team, shows answer, waits for Continue.
 * Custom names are preserved on both teams.
 * Scoring is blocked until the answer is revealed.
 */
export function applyClueAwards(state: GameState, awards: ClueAwards): GameState {
  if (state.phase !== 'clue' || !state.active || state.awaitingContinue) return state
  if (!state.answerRevealed) return state

  const team = awards.team === 'A' || awards.team === 'B' ? awards.team : null
  const delta = team === null ? 0 : Number(awards.delta)
  const points = Number.isFinite(delta) ? delta : 0

  const teamAScore =
    team === 'A' ? applyDelta(state.teamA.score, points) : safeScore(state.teamA.score)
  const teamBScore =
    team === 'B' ? applyDelta(state.teamB.score, points) : safeScore(state.teamB.score)

  return {
    ...state,
    teamA: {
      name: state.teamA.name,
      score: teamAScore,
    },
    teamB: {
      name: state.teamB.name,
      score: teamBScore,
    },
    // Keep config names aligned with live custom names for setup / new game.
    config: {
      ...state.config,
      teamAName: state.teamA.name,
      teamBName: state.teamB.name,
    },
    // Always alternate: A → B → A → B … (independent of who scored).
    control: nextPicker(state.control),
    answerRevealed: true,
    awaitingContinue: true,
  }
}

/** After scores are applied, host continues to the board. */
export function continueAfterClue(state: GameState): GameState {
  if (!state.awaitingContinue || !state.active) return state
  return closeCell(state, state.active)
}

/**
 * One-shot: apply awards and close the cell (back to board or finished).
 * Handy for tests and a single host button.
 */
export function finishClueWithAwards(state: GameState, awards: ClueAwards): GameState {
  // Recover stuck "awaiting continue" snapshots (UI is one-tap; no Continue button).
  // Scores were already applied — just close the cell.
  if (state.phase === 'clue' && state.awaitingContinue && state.active) {
    return continueAfterClue(state)
  }

  // Host must reveal before scoring (prevents accidental close).
  if (!state.answerRevealed) return state

  const team = awards.team === 'A' || awards.team === 'B' ? awards.team : null
  const delta = team === null ? 0 : Number(awards.delta)
  const normalized: ClueAwards = {
    team,
    delta: Number.isFinite(delta) ? delta : 0,
  }
  const next = applyClueAwards(state, normalized)
  if (!next.awaitingContinue) return state
  // closeCell spreads state — scores from applyClueAwards must stay intact.
  const closed = continueAfterClue(next)
  return {
    ...closed,
    teamA: { name: next.teamA.name, score: next.teamA.score },
    teamB: { name: next.teamB.name, score: next.teamB.score },
  }
}

export function winnerOf(state: GameState): TeamId | 'tie' {
  if (state.teamA.score === state.teamB.score) return 'tie'
  return state.teamA.score > state.teamB.score ? 'A' : 'B'
}

export function difficultyLabel(d: Difficulty): string {
  if (d === 'easy') return 'Easy'
  if (d === 'medium') return 'Medium'
  return 'Hard'
}

export function teamName(state: GameState, id: TeamId): string {
  return id === 'A' ? state.teamA.name : state.teamB.name
}

export function formatDelta(delta: number): string {
  if (delta > 0) return `+${delta}`
  if (delta < 0) return `${delta}`
  return '0'
}

export type Difficulty = 'easy' | 'medium' | 'hard'
export type TeamId = 'A' | 'B'
export type Phase = 'setup' | 'playing' | 'clue' | 'finished'
export type ClueValue = 100 | 200 | 300 | 400 | 500

export type CategoryId =
  | 'films'
  | 'songs'
  | 'dialogues'
  | 'stars'
  | 'craft'
  | 'decades'
  | 'dance'
  | 'awards'
  | 'pairings'
  | 'places'
  | 'comedy'
  | 'sports-films'
  | 'music-directors'

export type Clue = {
  id: string
  categoryId: CategoryId
  difficulty: Difficulty
  value: ClueValue
  clue: string
  answer: string
  /** Optional host hint when both teams are stuck (does not name the answer). */
  hint?: string
  accept?: string[]
  tags?: string[]
}

export type CategoryMeta = {
  id: CategoryId
  name: string
  blurb: string
}

export type BoardCell = {
  categoryId: CategoryId
  value: ClueValue
  clue: Clue
  opened: boolean
  /** One hidden Daily Double per board — face value still shows on the grid. */
  dailyDouble?: boolean
}

export type BoardCategory = {
  id: CategoryId
  name: string
  /** Short category description (from CATEGORIES blurb). */
  blurb?: string
  cells: BoardCell[]
}

export type TeamState = {
  name: string
  score: number
}

export type GameConfig = {
  teamAName: string
  teamBName: string
  difficulty: Difficulty
}

export type GameState = {
  phase: Phase
  config: GameConfig
  board: BoardCategory[]
  teamA: TeamState
  teamB: TeamState
  control: TeamId
  active: BoardCell | null
  answerRevealed: boolean
  /** Host showed the optional hint for the active clue. */
  hintRevealed: boolean
  /** Clue finished — answer shown, waiting for host to continue. */
  awaitingContinue: boolean
  boardSeed: string
  openedCount: number
  totalCells: number
}

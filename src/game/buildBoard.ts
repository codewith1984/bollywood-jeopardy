import { CATEGORY_MAP } from '../data/categories'
import { getCluesForDifficulty } from '../data'
import { readRecentClueIds, rememberClueIds } from '../lib/recentClues'
import { boardSeedFromIds, shuffle } from '../lib/shuffle'
import type {
  BoardCategory,
  BoardCell,
  CategoryId,
  Clue,
  ClueValue,
  Difficulty,
} from '../types'

const VALUES: ClueValue[] = [100, 200, 300, 400, 500]
const BOARD_CATEGORY_COUNT = 6

/**
 * Build a fresh 6×5 board.
 * - 6 random categories that cover every point value (100→500)
 * - Exact value buckets only (so higher points stay harder)
 * - Prefer clues not seen recently in this browser session
 * - Light tag spread so one franchise does not dominate
 * - Every category always has all 5 cells (incomplete columns are skipped)
 */
export function buildBoard(difficulty: Difficulty): {
  board: BoardCategory[]
  boardSeed: string
} {
  const pool = getCluesForDifficulty(difficulty)
  const recent = new Set(readRecentClueIds())
  const byCategory = new Map<CategoryId, Clue[]>()

  for (const clue of pool) {
    const list = byCategory.get(clue.categoryId) ?? []
    list.push(clue)
    byCategory.set(clue.categoryId, list)
  }

  // Must have at least one clue per value so 100 stays easy and 500 stays tough.
  const eligible = shuffle(
    [...byCategory.entries()].filter(([, clues]) => {
      const values = new Set(clues.map((c) => c.value))
      return clues.length >= 5 && VALUES.every((v) => values.has(v))
    }),
  )

  // Prefer categories with a higher share of unused (non-recent) clues.
  // Share (not raw count) stops bigger banks from always winning the sort.
  const freshShare = (c: Clue[]) =>
    c.length === 0 ? 0 : c.filter((x) => !recent.has(x.id)).length / c.length

  eligible.sort((a, b) => freshShare(b[1]) - freshShare(a[1]))

  const usedIds = new Set<string>()
  const usedAnswers = new Set<string>()
  const tagCounts = new Map<string, number>()
  const board: BoardCategory[] = []
  const seedIds: string[] = []

  // Walk every eligible category until we have 6 complete columns.
  // Skip any category that cannot fill all five values under current answer locks.
  for (const [categoryId, catClues] of eligible) {
    if (board.length >= BOARD_CATEGORY_COUNT) break

    const filled = tryFillCategory({
      categoryId,
      catClues,
      usedIds,
      usedAnswers,
      recent,
      tagCounts,
    })
    if (!filled) continue

    const meta = CATEGORY_MAP[categoryId]
    for (const cell of filled.cells) {
      usedIds.add(cell.clue.id)
      markPrimaryAnswerUsed(cell.clue, usedAnswers)
      seedIds.push(cell.clue.id)
      for (const t of cell.clue.tags ?? []) {
        tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)
      }
    }

    board.push({
      id: categoryId,
      name: meta.name,
      blurb: meta.blurb,
      cells: filled.cells,
    })
  }

  // Last-resort pass: if still short, rebuild remaining categories ignoring "recent"
  // (still unique ids + primary answers) so the board is always complete.
  if (board.length < BOARD_CATEGORY_COUNT) {
    for (const [categoryId, catClues] of eligible) {
      if (board.length >= BOARD_CATEGORY_COUNT) break
      if (board.some((c) => c.id === categoryId)) continue

      const filled = tryFillCategory({
        categoryId,
        catClues,
        usedIds,
        usedAnswers,
        recent: new Set(), // ignore recency to finish the board
        tagCounts,
      })
      if (!filled) continue

      const meta = CATEGORY_MAP[categoryId]
      for (const cell of filled.cells) {
        usedIds.add(cell.clue.id)
        markPrimaryAnswerUsed(cell.clue, usedAnswers)
        seedIds.push(cell.clue.id)
        for (const t of cell.clue.tags ?? []) {
          tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)
        }
      }

      board.push({
        id: categoryId,
        name: meta.name,
        blurb: meta.blurb,
        cells: filled.cells,
      })
    }
  }

  // Absolute fallback: fill any missing value slots from the global pool
  // (same category preferred, then any category) so totalCells stays 30.
  if (board.length < BOARD_CATEGORY_COUNT || board.some((c) => c.cells.length < 5)) {
    repairBoard(board, pool, usedIds, usedAnswers, seedIds)
  }

  const shuffled = shuffle(board)
  placeDailyDouble(shuffled)

  const boardSeed = boardSeedFromIds(seedIds)
  rememberClueIds(seedIds)

  return { board: shuffled, boardSeed }
}

/** Exactly one hidden Daily Double on a random cell (prefer mid/high values). */
function placeDailyDouble(board: BoardCategory[]): void {
  const candidates: BoardCell[] = []
  for (const cat of board) {
    for (const cell of cat.cells) {
      cell.dailyDouble = false
      if (cell.value >= 200) candidates.push(cell)
    }
  }
  const pool = candidates.length > 0 ? candidates : board.flatMap((c) => c.cells)
  if (pool.length === 0) return
  const pick = pool[Math.floor(Math.random() * pool.length)]
  if (pick) pick.dailyDouble = true
}

function normalizeAnswer(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Board uniqueness uses the primary answer only (accept[] is for judging). */
function primaryAnswerKey(clue: Clue): string {
  return normalizeAnswer(clue.answer)
}

function markPrimaryAnswerUsed(clue: Clue, usedAnswers: Set<string>): void {
  const key = primaryAnswerKey(clue)
  if (key) usedAnswers.add(key)
}

function primaryAnswerUsed(clue: Clue, usedAnswers: Set<string>): boolean {
  const key = primaryAnswerKey(clue)
  return Boolean(key) && usedAnswers.has(key)
}

function tryFillCategory(args: {
  categoryId: CategoryId
  catClues: Clue[]
  usedIds: Set<string>
  usedAnswers: Set<string>
  recent: Set<string>
  tagCounts: Map<string, number>
}): { cells: BoardCell[] } | null {
  const { categoryId, catClues, usedIds, usedAnswers, recent, tagCounts } = args

  // Local trial sets — only commit if all 5 values succeed.
  const trialIds = new Set(usedIds)
  const trialAnswers = new Set(usedAnswers)
  const trialTags = new Map(tagCounts)
  const cells: BoardCell[] = []

  for (const value of VALUES) {
    const pick = pickClue({
      catClues,
      value,
      usedIds: trialIds,
      usedAnswers: trialAnswers,
      recent,
      tagCounts: trialTags,
    })
    if (!pick) return null

    trialIds.add(pick.id)
    markPrimaryAnswerUsed(pick, trialAnswers)
    for (const t of pick.tags ?? []) {
      trialTags.set(t, (trialTags.get(t) ?? 0) + 1)
    }

    cells.push({
      categoryId,
      value,
      clue: { ...pick, value },
      opened: false,
    })
  }

  cells.sort((a, b) => a.value - b.value)
  return { cells }
}

function pickClue(args: {
  catClues: Clue[]
  value: ClueValue
  usedIds: Set<string>
  usedAnswers: Set<string>
  recent: Set<string>
  tagCounts: Map<string, number>
}): Clue | undefined {
  const { catClues, value, usedIds, usedAnswers, recent, tagCounts } = args

  // Exact value only — never promote an easy 100 clue into a 500 cell.
  const available = catClues.filter(
    (c) =>
      c.value === value &&
      !usedIds.has(c.id) &&
      !primaryAnswerUsed(c, usedAnswers),
  )
  if (available.length === 0) return undefined

  const fresh = available.filter((c) => !recent.has(c.id))
  const ranked = shuffle(fresh.length > 0 ? fresh : available).sort((a, b) => {
    return tagScore(a, tagCounts) - tagScore(b, tagCounts)
  })
  return ranked[0]
}

function tagScore(clue: Clue, tagCounts: Map<string, number>): number {
  return (clue.tags ?? []).reduce((sum, t) => sum + (tagCounts.get(t) ?? 0), 0)
}

/**
 * Ensure the board has exactly 6 categories × 5 values.
 * Only used if normal selection could not fill (rare with current banks).
 */
function repairBoard(
  board: BoardCategory[],
  pool: readonly Clue[],
  usedIds: Set<string>,
  usedAnswers: Set<string>,
  seedIds: string[],
): void {
  // Drop incomplete categories so we can rebuild cleanly.
  for (let i = board.length - 1; i >= 0; i--) {
    const cat = board[i]!
    if (cat.cells.length === 5) continue
    for (const cell of cat.cells) {
      usedIds.delete(cell.clue.id)
      usedAnswers.delete(primaryAnswerKey(cell.clue))
      const idx = seedIds.indexOf(cell.clue.id)
      if (idx >= 0) seedIds.splice(idx, 1)
    }
    board.splice(i, 1)
  }

  const byCategory = new Map<CategoryId, Clue[]>()
  for (const clue of pool) {
    const list = byCategory.get(clue.categoryId) ?? []
    list.push(clue)
    byCategory.set(clue.categoryId, list)
  }

  const present = new Set(board.map((c) => c.id))
  const candidates = shuffle(
    [...byCategory.entries()].filter(([id, clues]) => {
      if (present.has(id)) return false
      const values = new Set(clues.map((c) => c.value))
      return VALUES.every((v) => values.has(v))
    }),
  )

  for (const [categoryId, catClues] of candidates) {
    if (board.length >= BOARD_CATEGORY_COUNT) break
    const filled = tryFillCategory({
      categoryId,
      catClues,
      usedIds,
      usedAnswers,
      recent: new Set(),
      tagCounts: new Map(),
    })
    if (!filled) continue

    const meta = CATEGORY_MAP[categoryId]
    for (const cell of filled.cells) {
      usedIds.add(cell.clue.id)
      markPrimaryAnswerUsed(cell.clue, usedAnswers)
      seedIds.push(cell.clue.id)
    }
    board.push({
      id: categoryId,
      name: meta.name,
      blurb: meta.blurb,
      cells: filled.cells,
    })
    present.add(categoryId)
  }
}

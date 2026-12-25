import { EASY_CLUES } from '../src/data/easy'
import { MEDIUM_CLUES } from '../src/data/medium'
import { HARD_CLUES } from '../src/data/hard'
import { NEW_EASY, NEW_HARD, NEW_MEDIUM } from '../src/data/newClues'
import { CATEGORIES, CATEGORY_MAP } from '../src/data/categories'

/** Full live banks (base + newClues), matching getCluesForDifficulty. */
const EASY_BANK = [...EASY_CLUES, ...NEW_EASY] as const
const MEDIUM_BANK = [...MEDIUM_CLUES, ...NEW_MEDIUM] as const
const HARD_BANK = [...HARD_CLUES, ...NEW_HARD] as const
import { buildBoard } from '../src/game/buildBoard'
import {
  applyClueAwards,
  cancelClue,
  continueAfterClue,
  createSetupState,
  finishClueWithAwards,
  halfPoints,
  newGame,
  nextPicker,
  revealAnswer,
  selectCell,
  startGame,
  winnerOf,
  wrongPenalty,
} from '../src/game/engine'
import {
  clearPersistedGame,
  isResumableGame,
  parsePersistedGame,
  readPersistedGame,
  writePersistedGame,
} from '../src/game/persist'
import type { Clue, ClueValue, Difficulty } from '../src/types'

const VALUES: ClueValue[] = [100, 200, 300, 400, 500]

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

/** True if answer leaks as a whole word/phrase inside the clue (not tiny words). */
function answerLeaksInClue(clue: string, answer: string): boolean {
  const ans = answer.trim().toLowerCase()
  if (ans.length < 4) return false
  const text = clue.toLowerCase()
  // escape regex specials
  const esc = ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?:^|[^a-z0-9])${esc}(?:[^a-z0-9]|$)`, 'i')
  return re.test(text)
}

function analyzeBank(name: Difficulty, clues: readonly Clue[]) {
  const ids = new Set<string>()
  const dups: string[] = []
  const byCat: Record<string, number> = {}
  const byVal: Record<number, number> = {}
  const catVals: Record<string, Set<number>> = {}
  const issues: string[] = []

  for (const c of clues) {
    if (ids.has(c.id)) dups.push(c.id)
    ids.add(c.id)
    byCat[c.categoryId] = (byCat[c.categoryId] ?? 0) + 1
    byVal[c.value] = (byVal[c.value] ?? 0) + 1
    ;(catVals[c.categoryId] ??= new Set()).add(c.value)

    if (c.difficulty !== name) issues.push(`${c.id}: difficulty field is ${c.difficulty}`)
    if (!(c.categoryId in CATEGORY_MAP)) issues.push(`${c.id}: unknown category ${c.categoryId}`)
    if (!VALUES.includes(c.value)) issues.push(`${c.id}: bad value ${c.value}`)
    if (!c.clue?.trim()) issues.push(`${c.id}: empty clue`)
    if (!c.answer?.trim()) issues.push(`${c.id}: empty answer`)
    if (answerLeaksInClue(c.clue, c.answer)) {
      issues.push(`${c.id}: answer appears inside clue text ("${c.answer}")`)
    }
  }

  console.log(`\n== ${name} == total=${clues.length} unique=${ids.size} dups=${dups.length}`)
  console.log('byVal', byVal)
  console.log('byCat', byCat)

  for (const [cat, vals] of Object.entries(catVals)) {
    const missing = VALUES.filter((v) => !vals.has(v))
    const count = byCat[cat] ?? 0
    if (missing.length) {
      issues.push(`${name}/${cat}: missing values ${missing.join(',')} (n=${count})`)
    }
    if (count < 5 || vals.size < 5) {
      issues.push(`${name}/${cat}: not full-board-eligible (n=${count}, values=${vals.size})`)
    }
  }

  if (dups.length) issues.push(`${name} duplicate ids: ${dups.join(', ')}`)
  return issues
}

function testScoring() {
  const issues: string[] = []
  for (const v of VALUES) {
    if (halfPoints(v) !== v / 2) issues.push(`halfPoints(${v})`)
  }

  // Control always alternates after each clue (independent of who scored).
  assert(nextPicker('A') === 'B', 'nextPicker A→B')
  assert(nextPicker('B') === 'A', 'nextPicker B→A')

  let s = startGame({
    teamAName: 'Boys',
    teamBName: 'Girls',
    difficulty: 'easy',
  })
  assert(s.phase === 'playing', 'start playing')
  assert(s.board.length === 6, `expected 6 categories, got ${s.board.length}`)
  assert(s.totalCells === 30, `expected 30 cells, got ${s.totalCells}`)
  assert(s.teamA.score === 0 && s.teamB.score === 0, 'scores start 0')
  assert(s.teamA.name === 'Boys' && s.teamB.name === 'Girls', 'custom names on start')
  assert(s.config.teamAName === 'Boys' && s.config.teamBName === 'Girls', 'config names match')

  // every cell value matches bank value bucket
  for (const cat of s.board) {
    const vals = cat.cells.map((c) => c.value).sort((a, b) => a - b)
    assert(vals.join(',') === '100,200,300,400,500', `values ${cat.id}: ${vals}`)
    for (const cell of cat.cells) {
      assert(cell.clue.value === cell.value, `${cell.clue.id} value mismatch`)
      assert(cell.clue.difficulty === 'easy', `${cell.clue.id} wrong difficulty`)
    }
  }

  const cell = s.board[0]!.cells[0]!
  s = selectCell(s, cell)
  assert(s.phase === 'clue' && s.active?.clue.id === cell.clue.id, 'select cell')

  // Cancel before reveal: back to board, cell still closed
  {
    const cancelled = cancelClue(s)
    assert(cancelled.phase === 'playing', 'cancel returns to playing')
    assert(cancelled.active === null, 'cancel clears active')
    assert(cancelled.openedCount === 0, 'cancel does not open cell')
    const stillClosed = cancelled.board
      .flatMap((c) => c.cells)
      .find((c) => c.clue.id === cell.clue.id)
    assert(stillClosed && !stillClosed.opened, 'cancelled cell stays unopened')
  }

  // Scoring before reveal is a no-op
  const blocked = finishClueWithAwards(s, { team: 'A', delta: cell.value })
  assert(blocked === s, 'score blocked until reveal')
  assert(blocked.teamA.score === 0, 'no points before reveal')

  // Host can reveal anytime before scoring
  s = revealAnswer(s)
  assert(s.answerRevealed, 'early reveal allowed')
  assert(!s.awaitingContinue, 'reveal alone does not finish clue')

  // Cancel after reveal is blocked
  {
    const noCancel = cancelClue(s)
    assert(noCancel === s, 'cancel blocked after reveal')
    assert(noCancel.phase === 'clue' && noCancel.active, 'still on clue after blocked cancel')
  }

  // Award full points to Team A — scores must update (Boys/Girls case)
  const control = s.control
  const full = cell.value
  const expectedNext = nextPicker(control)
  s = applyClueAwards(s, {
    team: 'A',
    delta: full,
  })
  assert(s.awaitingContinue, 'await continue after awards')
  assert(s.answerRevealed, 'answer stays revealed after awards')
  assert(s.teamA.score === full, `Boys/A full +${full}, got ${s.teamA.score}`)
  assert(s.teamB.score === 0, 'Girls/B unchanged on A award')
  assert(s.control === expectedNext, 'control always alternates after score')
  assert(s.teamA.name === 'Boys' && s.teamB.name === 'Girls', 'names survive scoring')
  s = continueAfterClue(s)
  assert(s.phase === 'playing', 'back to board')
  assert(s.openedCount === 1, 'opened 1')
  assert(s.teamA.score === full, 'score survives continueAfterClue')

  // One-shot finish must keep the awarded score on the board
  const cell2 = s.board.flatMap((c) => c.cells).find((c) => !c.opened)!
  s = selectCell(s, cell2)
  s = revealAnswer(s)
  const beforeA = s.teamA.score
  const beforeB = s.teamB.score
  s = finishClueWithAwards(s, {
    team: 'B',
    delta: cell2.value,
  })
  assert(s.teamB.score === beforeB + cell2.value, `Girls score +${cell2.value}`)
  assert(s.teamA.score === beforeA, 'Boys unchanged when Girls score')
  assert(s.phase === 'playing' || s.phase === 'finished', 'one-shot closes cell')
  assert(s.active === null, 'no active after one-shot')

  // Wrong answer: only the answering team is penalized (−half); other stays put
  const cell3 = s.board.flatMap((c) => c.cells).find((c) => !c.opened)!
  s = selectCell(s, cell3)
  s = revealAnswer(s)
  const c3 = s.control
  const half = halfPoints(cell3.value)
  const a0 = s.teamA.score
  const b0 = s.teamB.score
  s = applyClueAwards(s, {
    team: c3,
    delta: -half,
  })
  assert(s.control === nextPicker(c3), 'control alternates after penalty')
  if (c3 === 'A') {
    assert(s.teamA.score === a0 - half, 'A −half')
    assert(s.teamB.score === b0, 'B unchanged')
  } else {
    assert(s.teamB.score === b0 - half, 'B −half')
    assert(s.teamA.score === a0, 'A unchanged')
  }
  s = continueAfterClue(s)

  // Nobody scores — still alternates picker
  const cell4 = s.board.flatMap((c) => c.cells).find((c) => !c.opened)!
  s = selectCell(s, cell4)
  s = revealAnswer(s)
  const aBefore = s.teamA.score
  const bBefore = s.teamB.score
  const prevControl = s.control
  s = applyClueAwards(s, { team: null, delta: 0 })
  assert(s.teamA.score === aBefore && s.teamB.score === bBefore, 'nobody awards no score change')
  assert(s.control === nextPicker(prevControl), 'control still alternates on nobody')
  s = continueAfterClue(s)

  // Scores can go negative (wrong from low/zero score)
  const cell5 = s.board.flatMap((c) => c.cells).find((c) => !c.opened)!
  s = selectCell(s, cell5)
  s = revealAnswer(s)
  const scoreBeforeNeg = s.teamA.score
  s = applyClueAwards(s, {
    team: 'A',
    delta: -9999,
  })
  assert(s.teamA.score === scoreBeforeNeg - 9999, 'score can go negative')
  s = continueAfterClue(s)

  // finishClueWithAwards one-shot again
  const cell6 = s.board.flatMap((c) => c.cells).find((c) => !c.opened)!
  s = selectCell(s, cell6)
  s = revealAnswer(s)
  const openedBefore = s.openedCount
  const scoreBefore = s.teamA.score
  s = finishClueWithAwards(s, {
    team: 'A',
    delta: cell6.value,
  })
  assert(s.phase === 'playing' || s.phase === 'finished', 'one-shot closes cell')
  assert(s.openedCount === openedBefore + 1, 'one-shot opens cell')
  assert(s.active === null, 'no active after one-shot')
  assert(s.teamA.score === scoreBefore + cell6.value, 'one-shot adds points')

  // new game fresh board keeps custom names, resets scores
  const ids1 = new Set(s.board.flatMap((c) => c.cells.map((x) => x.clue.id)))
  const s2 = newGame(s)
  assert(s2.phase === 'playing', 'new game playing')
  assert(s2.openedCount === 0 && s2.teamA.score === 0, 'new game resets scores')
  assert(s2.teamA.name === 'Boys' && s2.teamB.name === 'Girls', 'new game keeps custom names')
  const ids2 = new Set(s2.board.flatMap((c) => c.cells.map((x) => x.clue.id)))
  let overlap = 0
  for (const id of ids1) if (ids2.has(id)) overlap++
  console.log(`board overlap after newGame: ${overlap}/30`)
  if (overlap === 30) issues.push('newGame produced identical clue set')

  // finish remaining cells via host awards
  s = s2
  while (s.phase === 'playing') {
    const next = s.board.flatMap((c) => c.cells).find((c) => !c.opened)
    if (!next) break
    s = selectCell(s, next)
    s = revealAnswer(s)
    s = finishClueWithAwards(s, {
      team: 'A',
      delta: next.value,
    })
  }
  assert(s.phase === 'finished', 'game finishes after all cells')
  assert(winnerOf(s) === 'A' || winnerOf(s) === 'B' || winnerOf(s) === 'tie', 'winner defined')
  assert(s.teamA.name === 'Boys', 'finished keeps custom name')

  // Persist scores + names round-trip
  clearPersistedGame()
  writePersistedGame(s)
  const loaded = readPersistedGame()
  assert(loaded !== null, 'persisted game loads')
  assert(isResumableGame(loaded), 'persisted game resumable')
  assert(loaded!.teamA.score === s.teamA.score, 'persisted score A')
  assert(loaded!.teamB.score === s.teamB.score, 'persisted score B')
  assert(loaded!.teamA.name === 'Boys' && loaded!.teamB.name === 'Girls', 'persisted custom names')
  assert(loaded!.config.teamAName === 'Boys', 'persisted config name A')

  const parsed = parsePersistedGame(JSON.parse(JSON.stringify(s)))
  assert(parsed?.teamA.name === 'Boys', 'parse keeps name')
  assert(parsed?.teamA.score === s.teamA.score, 'parse keeps score')

  // Wrong from zero uses −50% of cell (not 0 change)
  {
    let w = startGame({
      teamAName: 'Aces',
      teamBName: 'Bees',
      difficulty: 'easy',
    })
    const c = w.board[0]!.cells[0]!
    const penalty = wrongPenalty(c.value)
    w = selectCell(w, c)
    w = revealAnswer(w)
    w = finishClueWithAwards(w, { team: 'A', delta: penalty })
    assert(w.teamA.score === penalty, `wrong from 0 → ${penalty}, got ${w.teamA.score}`)
    assert(penalty === -halfPoints(c.value) && penalty < 0, 'penalty is −50% of cell')
  }

  // Stuck awaitingContinue: finishClueWithAwards must close without double-scoring
  {
    let stuck = startGame({
      teamAName: 'StuckA',
      teamBName: 'StuckB',
      difficulty: 'easy',
    })
    const c = stuck.board[0]!.cells[0]!
    stuck = selectCell(stuck, c)
    stuck = revealAnswer(stuck)
    stuck = applyClueAwards(stuck, { team: 'A', delta: c.value })
    assert(stuck.awaitingContinue, 'precondition: awaiting continue')
    const scoreSnap = stuck.teamA.score
    stuck = finishClueWithAwards(stuck, { team: 'B', delta: 999 })
    assert(!stuck.awaitingContinue, 'stuck state closed')
    assert(stuck.active === null, 'stuck state cleared active')
    assert(stuck.teamA.score === scoreSnap, 'stuck recovery does not re-score')
    assert(stuck.teamB.score === 0, 'stuck recovery ignores new award')
    assert(stuck.phase === 'playing', 'stuck recovery back to board')
  }

  // Persist: awaitingContinue snapshot auto-closes on parse (scores kept)
  {
    let mid = startGame({
      teamAName: 'PersistA',
      teamBName: 'PersistB',
      difficulty: 'easy',
    })
    const c = mid.board[0]!.cells[0]!
    mid = selectCell(mid, c)
    mid = revealAnswer(mid)
    mid = applyClueAwards(mid, { team: 'B', delta: c.value })
    assert(mid.awaitingContinue && mid.phase === 'clue', 'mid-clue snapshot')
    const restored = parsePersistedGame(JSON.parse(JSON.stringify(mid)))
    assert(restored !== null, 'mid-clue parse ok')
    assert(restored!.phase === 'playing', 'awaitingContinue auto-closed on parse')
    assert(restored!.active === null, 'no active after auto-close')
    assert(restored!.awaitingContinue === false, 'awaitingContinue cleared')
    assert(restored!.teamB.score === c.value, 'score kept after auto-close')
    assert(restored!.openedCount === 1, 'openedCount recomputed from board')
    const openedCell = restored!.board
      .flatMap((cat) => cat.cells)
      .find((cell) => cell.clue.id === c.clue.id)
    assert(openedCell?.opened === true, 'cell marked opened on restore')
  }

  // openedCount drifts: trust board, not stored counter
  {
    let live = startGame({
      teamAName: 'CountA',
      teamBName: 'CountB',
      difficulty: 'easy',
    })
    const c = live.board[0]!.cells[0]!
    live = selectCell(live, c)
    live = revealAnswer(live)
    live = finishClueWithAwards(live, { team: 'A', delta: c.value })
    const blob = JSON.parse(JSON.stringify(live)) as Record<string, unknown>
    blob.openedCount = 99 // lie
    const fixed = parsePersistedGame(blob)
    assert(fixed?.openedCount === 1, `openedCount from board, got ${fixed?.openedCount}`)
    assert(fixed?.phase === 'playing', 'drifted count does not force finished')
  }

  clearPersistedGame()

  const setup = createSetupState({ teamAName: 'Aces', teamBName: 'Bees' })
  assert(setup.phase === 'setup', 'setup')
  assert(setup.teamA.name === 'Aces', 'setup keeps custom name')

  if (issues.length) throw new Error(issues.join('\n'))
  console.log('\nScoring/engine tests: PASS')
}

function testBoardDifficultyAlignment() {
  for (const d of ['easy', 'medium', 'hard'] as Difficulty[]) {
    for (let i = 0; i < 8; i++) {
      const { board } = buildBoard(d)
      assert(board.length === 6, `${d} board cats got ${board.length}`)
      const seenAnswers = new Set<string>()
      for (const cat of board) {
        assert(cat.cells.length === 5, `${d}/${cat.id} cells ${cat.cells.length}`)
        const vals = cat.cells.map((c) => c.value).sort((a, b) => a - b)
        assert(vals.join(',') === '100,200,300,400,500', `${d}/${cat.id} values ${vals}`)
        for (const cell of cat.cells) {
          assert(cell.clue.difficulty === d, `${cell.clue.id} difficulty`)
          assert(cell.clue.value === cell.value, `${cell.clue.id} bank value must match cell`)
          const key = cell.clue.answer.trim().toLowerCase()
          assert(!seenAnswers.has(key), `duplicate answer on board: ${cell.clue.answer}`)
          seenAnswers.add(key)
        }
      }
    }
  }
  console.log('Board build x8 per difficulty: PASS')
}

function testValuePoolDepth() {
  for (const [name, clues] of [
    ['easy', EASY_CLUES],
    ['medium', MEDIUM_CLUES],
    ['hard', HARD_CLUES],
  ] as const) {
    for (const v of VALUES) {
      const n = clues.filter((c) => c.value === v).length
      assert(n >= 20, `${name} value ${v} only has ${n} clues (want >=20)`)
    }
  }
  console.log('Value pool depth: PASS')
}

function testFreshnessAcrossGames() {
  // 3 sequential boards should not be identical; recent list reduces repeats
  const boards: string[][] = []
  for (let i = 0; i < 3; i++) {
    const { board } = buildBoard('easy')
    boards.push(board.flatMap((c) => c.cells.map((x) => x.clue.id)).sort())
  }
  const same01 = boards[0]!.join() === boards[1]!.join()
  const same12 = boards[1]!.join() === boards[2]!.join()
  assert(!(same01 && same12), 'three boards in a row were identical')
  console.log('Freshness across games: PASS')
}

export function run() {
  console.log('Categories:', CATEGORIES.map((c) => c.id).join(', '))
  const issues = [
    ...analyzeBank('easy', EASY_CLUES),
    ...analyzeBank('medium', MEDIUM_CLUES),
    ...analyzeBank('hard', HARD_CLUES),
  ]
  if (issues.length) {
    console.error('\nBANK ISSUES:')
    for (const i of issues) console.error(' -', i)
    throw new Error(`${issues.length} bank issues`)
  }
  testValuePoolDepth()
  testBoardDifficultyAlignment()
  testFreshnessAcrossGames()
  testScoring()
  console.log('\nALL VERIFY CHECKS PASSED')
}

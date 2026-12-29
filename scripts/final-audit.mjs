/**
 * Final pre-commit audit: data quality, board stress, full-game sim, persist.
 * Run: node scripts/final-audit.mjs
 */
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import esbuild from 'esbuild'
import fs from 'node:fs'
import os from 'node:os'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const entry = path.join(root, 'scripts/final-audit-entry.ts')
const outfile = path.join(os.tmpdir(), `bj-final-audit-${Date.now()}.mjs`)

await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  packages: 'external',
})

const mod = await import(pathToFileURL(outfile).href)
const {
  getCluesForDifficulty,
  CATEGORY_MAP,
  buildBoard,
  startGame,
  selectCell,
  revealAnswer,
  finishClueWithAwards,
  cancelClue,
  halfPoints,
  wrongPenalty,
  nextPicker,
  winnerOf,
  newGame,
  parsePersistedGame,
} = mod

const VALUES = [100, 200, 300, 400, 500]
const DIFFS = ['easy', 'medium', 'hard']
const banks = Object.fromEntries(DIFFS.map((d) => [d, getCluesForDifficulty(d)]))
const issues = []

function push(msg) {
  issues.push(msg)
}

function answerLeaks(clue, answer) {
  const ans = answer.trim().toLowerCase()
  if (ans.length < 4) return false
  const esc = ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?:^|[^a-z0-9])${esc}(?:[^a-z0-9]|$)`, 'i').test(clue)
}

console.log('--- Data quality ---')
for (const [diff, clues] of Object.entries(banks)) {
  const ids = new Set()
  const primary = new Map()
  for (const c of clues) {
    if (ids.has(c.id)) push(`${diff} dup id ${c.id}`)
    ids.add(c.id)
    if (!c.clue?.trim()) push(`${c.id} empty clue`)
    if (!c.answer?.trim()) push(`${c.id} empty answer`)
    if (c.difficulty !== diff) push(`${c.id} difficulty field ${c.difficulty}`)
    if (!(c.categoryId in CATEGORY_MAP)) push(`${c.id} unknown cat`)
    if (!VALUES.includes(c.value)) push(`${c.id} bad value ${c.value}`)
    if (c.clue.trim() === c.answer.trim()) push(`${c.id} clue===answer`)
    if (c.clue.trim().length < 12) push(`${c.id} short clue (${c.clue.trim().length})`)
    if (c.answer.trim().length < 2) push(`${c.id} short answer`)
    if (answerLeaks(c.clue, c.answer)) push(`${c.id} answer leaks in clue`)
    const key = c.answer.trim().toLowerCase().replace(/\s+/g, ' ')
    if (!primary.has(key)) primary.set(key, [])
    primary.get(key).push(c.id)
  }
  const multi = [...primary.entries()].filter(([, list]) => list.length > 1)
  console.log(
    `${diff}: ${clues.length} clues, ${ids.size} unique ids, ${multi.length} shared primary answers`,
  )
  for (const [a, list] of multi.slice(0, 6)) {
    console.log(`  shared "${a}" → ${list.join(', ')}`)
  }
}

console.log('\n--- Board stress (30 builds × 3) ---')
for (const d of DIFFS) {
  for (let i = 0; i < 30; i++) {
    const { board, boardSeed } = buildBoard(d)
    if (board.length !== 6) push(`${d}#${i} cats=${board.length}`)
    const ids = new Set()
    const answers = new Set()
    const vals = new Set()
    let cells = 0
    for (const cat of board) {
      if (!cat.name?.trim()) push(`${d} empty cat name ${cat.id}`)
      if (cat.cells.length !== 5) push(`${d} incomplete ${cat.id}`)
      const sorted = [...cat.cells].sort((a, b) => a.value - b.value)
      for (let j = 0; j < sorted.length; j++) {
        if (sorted[j].value !== VALUES[j]) push(`${d} value order ${cat.id}`)
      }
      for (const cell of cat.cells) {
        cells++
        vals.add(cell.value)
        if (ids.has(cell.clue.id)) push(`${d} dup cell id ${cell.clue.id}`)
        ids.add(cell.clue.id)
        const a = cell.clue.answer.trim().toLowerCase().replace(/\s+/g, ' ')
        if (answers.has(a)) push(`${d} dup primary answer on board: ${a}`)
        answers.add(a)
        if (cell.value !== cell.clue.value) push(`${d} value mismatch ${cell.clue.id}`)
        if (cell.opened) push(`${d} opened at start`)
        if (cell.categoryId !== cat.id) push(`${d} cat id mismatch`)
      }
    }
    if (cells !== 30) push(`${d}#${i} cells=${cells}`)
    if (vals.size !== 5) push(`${d}#${i} values=${[...vals]}`)
    if (!boardSeed) push(`${d} empty seed`)
  }
}
console.log('board stress done')

console.log('\n--- Full match simulation ---')
function playFull(diff) {
  let s = startGame({ teamAName: 'Alpha', teamBName: 'Beta', difficulty: diff })
  if (s.control !== 'A') push(`${diff} start control`)
  if (s.totalCells !== 30) push(`${diff} totalCells ${s.totalCells}`)
  if (s.teamA.name !== 'Alpha' || s.teamB.name !== 'Beta') push(`${diff} names`)
  let expectControl = 'A'
  for (let n = 0; n < 30; n++) {
    let pick = null
    for (const v of VALUES) {
      for (const cat of s.board) {
        const cell = cat.cells.find((c) => c.value === v && !c.opened)
        if (cell) {
          pick = cell
          break
        }
      }
      if (pick) break
    }
    if (!pick) {
      push(`${diff} no cell at step ${n}`)
      break
    }
    s = selectCell(s, pick)
    if (s.phase !== 'clue' || !s.active) push(`${diff} select fail ${n}`)

    if (n % 7 === 0) {
      s = cancelClue(s)
      if (s.phase !== 'playing' || s.active) push(`${diff} cancel fail ${n}`)
      s = selectCell(s, pick)
    }

    const blocked = finishClueWithAwards(s, { team: 'A', delta: pick.value })
    if (blocked !== s) push(`${diff} scored before reveal ${n}`)

    s = revealAnswer(s)
    if (!s.answerRevealed) push(`${diff} reveal fail ${n}`)
    if (cancelClue(s) !== s) push(`${diff} cancel after reveal ${n}`)

    const mode = n % 4
    let awards
    if (mode === 0) awards = { team: 'A', delta: pick.value }
    else if (mode === 1) awards = { team: 'B', delta: halfPoints(pick.value) }
    else if (mode === 2) awards = { team: 'A', delta: wrongPenalty(pick.value) }
    else awards = { team: null, delta: 0 }

    const beforeA = s.teamA.score
    const beforeB = s.teamB.score
    s = finishClueWithAwards(s, awards)
    if (s.phase === 'clue') push(`${diff} still clue after finish ${n}`)
    if (awards.team === 'A' && s.teamA.score !== beforeA + awards.delta) {
      push(`${diff} A score ${n}: ${s.teamA.score} vs ${beforeA + awards.delta}`)
    }
    if (awards.team === 'B' && s.teamB.score !== beforeB + awards.delta) {
      push(`${diff} B score ${n}`)
    }
    if (
      awards.team === null &&
      (s.teamA.score !== beforeA || s.teamB.score !== beforeB)
    ) {
      push(`${diff} nobody changed ${n}`)
    }
    if (awards.team === 'A' && s.teamB.score !== beforeB) push(`${diff} B changed on A award`)
    if (awards.team === 'B' && s.teamA.score !== beforeA) push(`${diff} A changed on B award`)

    expectControl = nextPicker(expectControl)
    if (s.control !== expectControl) {
      push(`${diff} control at ${n}: got ${s.control} want ${expectControl}`)
    }
  }
  if (s.phase !== 'finished') push(`${diff} not finished (${s.phase})`)
  if (s.openedCount !== 30) push(`${diff} openedCount ${s.openedCount}`)
  const w = winnerOf(s)
  if (!['A', 'B', 'tie'].includes(w)) push(`${diff} bad winner`)

  const ng = newGame(s)
  if (ng.teamA.name !== 'Alpha' || ng.teamB.name !== 'Beta') push(`${diff} newGame names`)
  if (ng.teamA.score !== 0 || ng.teamB.score !== 0) push(`${diff} newGame scores`)
  if (ng.phase !== 'playing' || ng.control !== 'A') push(`${diff} newGame phase/control`)

  const parsed = parsePersistedGame(JSON.parse(JSON.stringify(s)))
  if (!parsed || parsed.phase !== 'finished') push(`${diff} persist finished`)
  if (parsed && parsed.teamA.score !== s.teamA.score) push(`${diff} persist score`)

  let m = startGame({ teamAName: 'A', teamBName: 'B', difficulty: diff })
  const cell = m.board[0].cells[0]
  m = revealAnswer(selectCell(m, cell))
  const mp = parsePersistedGame(JSON.parse(JSON.stringify(m)))
  if (!mp || mp.phase !== 'clue' || !mp.answerRevealed || !mp.active) {
    push(`${diff} persist mid-clue`)
  }

  const stuck = {
    ...m,
    awaitingContinue: true,
    teamA: { name: 'A', score: 100 },
  }
  const recovered = parsePersistedGame(JSON.parse(JSON.stringify(stuck)))
  if (!recovered || recovered.phase === 'clue' || recovered.awaitingContinue) {
    push(`${diff} awaitingContinue recovery failed`)
  }
  if (recovered && recovered.teamA.score !== 100) push(`${diff} recovery lost score`)
}

for (const d of DIFFS) playFull(d)

let s = startGame({ teamAName: 'A', teamBName: 'B', difficulty: 'easy' })
const cell = s.board.flatMap((c) => c.cells).find((c) => c.value === 100)
s = finishClueWithAwards(revealAnswer(selectCell(s, cell)), {
  team: 'A',
  delta: wrongPenalty(100),
})
if (s.teamA.score !== -50) push(`neg score got ${s.teamA.score}`)

for (const v of VALUES) {
  if (halfPoints(v) !== v / 2) push(`halfPoints ${v}`)
  if (wrongPenalty(v) !== -(v / 2)) push(`wrongPenalty ${v}`)
}

s = startGame({ teamAName: 'A', teamBName: 'B', difficulty: 'easy' })
const c2 = s.board[0].cells[0]
s = revealAnswer(selectCell(s, c2))
const once = finishClueWithAwards(s, { team: 'B', delta: c2.value })
const twice = finishClueWithAwards(once, { team: 'A', delta: 999 })
if (twice.teamA.score !== once.teamA.score || twice.teamB.score !== once.teamB.score) {
  push('double finish changed scores')
}

console.log('\n--- Result ---')
if (issues.length) {
  console.error('FAILED', issues.length, 'issues:')
  for (const i of issues) console.error(' -', i)
  process.exitCode = 1
} else {
  console.log('ALL FINAL AUDIT CHECKS PASSED')
}

try {
  fs.unlinkSync(outfile)
} catch {
  /* ignore */
}

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  clampDifficultyForRole,
  clearSession,
  readSession,
  writeSession,
  type AuthSession,
} from './auth/session'
import { ClueModal } from './components/ClueModal'
import { GameBoard } from './components/GameBoard'
import { GameOver } from './components/GameOver'
import { LoginScreen } from './components/LoginScreen'
import { SetupScreen } from './components/SetupScreen'
import {
  cancelClue,
  createSetupState,
  finishClueWithAwards,
  newGame,
  revealAnswer,
  revealHint,
  selectCell,
  startGame,
  type ClueAwards,
} from './game/engine'
import {
  clearPersistedGame,
  clearPersistedUndo,
  isResumableGame,
  readPersistedGame,
  readPersistedUndo,
  writePersistedGame,
  writePersistedUndo,
} from './game/persist'
import { unlockAudio } from './lib/sounds'
import type { BoardCell, GameConfig, GameState } from './types'

/** Restore one-step undo after refresh (same tab). */
function loadUndoSnapshot(): GameState | null {
  const snap = readPersistedUndo()
  if (!snap || snap.phase === 'setup') {
    clearPersistedUndo()
    return null
  }
  return snap
}

function restoreResumableGame(saved: GameState, difficulty: GameConfig['difficulty']): GameState {
  // Live team names + scores are the source of truth; keep config in sync.
  const teamAName = saved.teamA.name.trim() || saved.config.teamAName || 'Team A'
  const teamBName = saved.teamB.name.trim() || saved.config.teamBName || 'Team B'
  return {
    ...saved,
    teamA: {
      name: teamAName,
      score: Number.isFinite(saved.teamA.score) ? Math.floor(saved.teamA.score) : 0,
    },
    teamB: {
      name: teamBName,
      score: Number.isFinite(saved.teamB.score) ? Math.floor(saved.teamB.score) : 0,
    },
    config: {
      ...saved.config,
      teamAName,
      teamBName,
      difficulty,
    },
  }
}

function initialGameState(session: AuthSession | null): GameState {
  if (!session) return createSetupState()

  const saved = readPersistedGame()
  // Keep any remembered setup names/difficulty when the snapshot is not a live match.
  if (!saved || !isResumableGame(saved)) {
    return createSetupState(saved ? saved.config : undefined)
  }

  const difficulty = clampDifficultyForRole(session.role, saved.config.difficulty)
  if (difficulty !== saved.config.difficulty) {
    // Role can no longer play this mode — drop back to setup, keep custom names.
    clearPersistedGame()
    return createSetupState({
      ...saved.config,
      teamAName: saved.teamA.name || saved.config.teamAName,
      teamBName: saved.teamB.name || saved.config.teamBName,
      difficulty,
    })
  }

  return restoreResumableGame(saved, difficulty)
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => readSession())
  const [state, setState] = useState<GameState>(() => initialGameState(readSession()))
  const undoSnapshotRef = useRef<GameState | null>(null)
  const [canUndo, setCanUndo] = useState(() => {
    const snap = loadUndoSnapshot()
    undoSnapshotRef.current = snap
    return Boolean(snap)
  })

  const clearUndo = useCallback(() => {
    undoSnapshotRef.current = null
    setCanUndo(false)
    clearPersistedUndo()
  }, [])

  // Persist match (scores, names, board, control) while playing / finished.
  // Clear only on setup or sign-out.
  useEffect(() => {
    if (!session) {
      clearPersistedGame()
      return
    }
    if (state.phase === 'setup') {
      clearPersistedGame()
      return
    }
    writePersistedGame(state)
  }, [session, state])

  const handleAuthenticated = useCallback(
    (next: AuthSession) => {
      clearUndo()
      writeSession(next)
      setSession(next)
      setState(initialGameState(next))
    },
    [clearUndo],
  )

  const handleSignOut = useCallback(() => {
    clearUndo()
    clearPersistedGame()
    clearSession()
    setSession(null)
    setState(createSetupState())
  }, [clearUndo])

  const handleStart = useCallback(
    (config: GameConfig) => {
      if (!session) return
      clearUndo()
      const difficulty = clampDifficultyForRole(session.role, config.difficulty)
      // Fresh match — wipe any previous snapshot first, then start clean.
      clearPersistedGame()
      const next = startGame({ ...config, difficulty })
      writePersistedGame(next)
      setState(next)
    },
    [session, clearUndo],
  )

  const handleSelect = useCallback(
    (cell: BoardCell) => {
      // Opening a new cell ends the one-step undo window.
      unlockAudio()
      clearUndo()
      setState((s) => selectCell(s, cell))
    },
    [clearUndo],
  )

  const handleReveal = useCallback(() => {
    setState((s) => revealAnswer(s))
  }, [])

  /** Optional host hint when both teams are stuck (before answer reveal). */
  const handleHint = useCallback(() => {
    setState((s) => revealHint(s))
  }, [])

  /** Wrong cell tap: back to board before reveal (cell stays closed). */
  const handleCancelClue = useCallback(() => {
    setState((s) => cancelClue(s))
  }, [])

  /** One tap from the clue modal: score + close cell. */
  const handleScore = useCallback((awards: ClueAwards) => {
    setState((s) => {
      if (s.phase !== 'clue' || !s.active || !s.answerRevealed) return s
      const team = awards.team === 'A' || awards.team === 'B' ? awards.team : null
      const rawDelta = team === null ? 0 : Number(awards.delta)
      const next = finishClueWithAwards(s, {
        team,
        delta: Number.isFinite(rawDelta) ? rawDelta : 0,
      })
      // Only offer undo when scoring actually changed state.
      if (next !== s) {
        // Pre-score snapshot: scores, cell opened flag, and pick control all revert.
        undoSnapshotRef.current = s
        writePersistedUndo(s)
        queueMicrotask(() => setCanUndo(true))
      }
      return next
    })
  }, [])

  const handleUndo = useCallback(() => {
    const prev = undoSnapshotRef.current ?? loadUndoSnapshot()
    if (!prev) return
    clearUndo()
    writePersistedGame(prev)
    setState(prev)
  }, [clearUndo])

  /**
   * New board + scores/control reset; keep team names & difficulty.
   * Build outside setState so React Strict Mode does not double-run buildBoard
   * and mark 30 extra clues as used.
   */
  const handleNewGame = useCallback(() => {
    if (!session) return
    clearUndo()
    const difficulty = clampDifficultyForRole(session.role, state.config.difficulty)
    const next = newGame({
      ...state,
      config: {
        ...state.config,
        difficulty,
        teamAName: state.teamA.name,
        teamBName: state.teamB.name,
      },
      teamA: { ...state.teamA, name: state.teamA.name },
      teamB: { ...state.teamB, name: state.teamB.name },
    })
    writePersistedGame(next)
    setState(next)
  }, [session, clearUndo, state])

  const handleSetup = useCallback(() => {
    clearUndo()
    setState((s) => {
      // Preserve custom names when returning to setup.
      const config = {
        ...s.config,
        teamAName: s.teamA.name || s.config.teamAName,
        teamBName: s.teamB.name || s.config.teamBName,
      }
      clearPersistedGame()
      return createSetupState(config)
    })
  }, [clearUndo])

  if (!session) {
    return <LoginScreen onAuthenticated={handleAuthenticated} />
  }

  if (state.phase === 'setup') {
    return (
      <SetupScreen
        session={session}
        initialConfig={state.config}
        onStart={handleStart}
        onSignOut={handleSignOut}
      />
    )
  }

  return (
    <>
      <GameBoard
        state={state}
        onSelect={handleSelect}
        onNewGame={handleNewGame}
        onExit={handleSetup}
        canUndo={canUndo}
        onUndo={handleUndo}
      />
      {state.phase === 'clue' && (
        <ClueModal
          state={state}
          onReveal={handleReveal}
          onHint={handleHint}
          onScore={handleScore}
          onCancel={handleCancelClue}
        />
      )}
      {state.phase === 'finished' && (
        <GameOver
          state={state}
          onNewGame={handleNewGame}
          onSetup={handleSetup}
          canUndo={canUndo}
          onUndo={handleUndo}
        />
      )}
    </>
  )
}

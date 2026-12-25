import { useState, type FormEvent } from 'react'
import {
  createGuestSession,
  createHostSession,
  verifyHostCode,
  type AuthSession,
} from '../auth/session'

type Props = {
  onAuthenticated: (session: AuthSession) => void
}

export function LoginScreen({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<'pick' | 'host'>('pick')
  const [displayName, setDisplayName] = useState('')
  const [accessCode, setAccessCode] = useState('')
  const [error, setError] = useState('')

  const continueAsGuest = () => {
    onAuthenticated(createGuestSession(displayName || 'Guest'))
  }

  const unlockHost = (event: FormEvent) => {
    event.preventDefault()
    if (!verifyHostCode(accessCode)) {
      setError('Wrong access code. Try again, or continue as Guest (Easy only).')
      return
    }
    setError('')
    onAuthenticated(createHostSession(displayName || 'Host'))
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-10">
      <div className="animate-pop rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur-md sm:p-8">
        <p className="mb-2 text-xs font-semibold tracking-[0.25em] text-[var(--gold)] uppercase">
          Access gate
        </p>
        <h1 className="font-display text-3xl leading-tight text-[var(--gold-2)] sm:text-4xl">
          Who’s hosting tonight?
        </h1>
        <p className="mt-3 text-sm text-[var(--muted)]">
          <strong className="text-white">Guests</strong> can play{' '}
          <strong className="text-white">Easy</strong> only.{' '}
          <strong className="text-white">Hosts</strong> unlock Medium + Hard with an access code.
        </p>

        <label className="mt-6 block">
          <span className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
            Your name (optional)
          </span>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Jay"
            maxLength={32}
            className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 outline-none ring-[var(--gold)] focus:ring-2"
          />
        </label>

        {mode === 'pick' ? (
          <div className="mt-6 grid gap-3">
            <button
              type="button"
              onClick={continueAsGuest}
              className="w-full rounded-2xl border border-white/15 bg-white/5 px-6 py-4 text-left transition hover:bg-white/10"
            >
              <span className="block text-base font-bold text-white">Continue as Guest</span>
              <span className="mt-1 block text-xs text-[var(--muted)]">
                Easy mode only · no code needed
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('host')
                setError('')
              }}
              className="w-full rounded-2xl bg-gradient-to-r from-[var(--magenta)] via-[#ff7a45] to-[var(--gold)] px-6 py-4 text-left text-black shadow-lg transition hover:brightness-110"
            >
              <span className="block text-base font-bold">Host unlock</span>
              <span className="mt-1 block text-xs text-black/70">
                Enter access code · Easy + Medium + Hard
              </span>
            </button>
          </div>
        ) : (
          <form onSubmit={unlockHost} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
                Host access code
              </span>
              <input
                type="password"
                value={accessCode}
                onChange={(e) => {
                  setAccessCode(e.target.value)
                  if (error) setError('')
                }}
                placeholder="Enter code"
                autoComplete="current-password"
                className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 outline-none ring-[var(--gold)] focus:ring-2"
              />
            </label>

            {error ? (
              <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {error}
              </p>
            ) : (
              <p className="text-xs text-[var(--muted)]">
                Ask the organizer for the code.
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-2xl bg-gradient-to-r from-[var(--magenta)] via-[#ff7a45] to-[var(--gold)] px-6 py-4 text-base font-bold text-black shadow-lg transition hover:brightness-110"
            >
              Unlock full board
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('pick')
                setAccessCode('')
                setError('')
              }}
              className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm font-semibold text-[var(--muted)] hover:bg-white/5"
            >
              Back
            </button>
          </form>
        )}

        <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4 text-xs text-[var(--muted)]">
          <p className="mb-1 font-semibold tracking-wide text-white uppercase">Quick guide</p>
          <ul className="space-y-1">
            <li>• Guest → Easy party board</li>
            <li>• Host → Easy + Medium + Hard</li>
            <li>• Session stays for this browser tab until you sign out</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

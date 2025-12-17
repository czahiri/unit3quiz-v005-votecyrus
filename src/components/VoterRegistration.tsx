import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import type { User } from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'
import { getExistingVote, submitVote } from '../lib/votes'

type Stance = 'support' | 'against' | null

function getSavedStance(): Stance {
  const v = localStorage.getItem('voteStance')
  return v === 'support' || v === 'against' ? v : null
}

type VoteStatus = 'idle' | 'submitting' | 'submitted' | 'error'

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

function voteCacheKey(uid: string) {
  return `voteCache:${uid}`
}

function readVoteCache(uid: string): { stance: 'support' | 'against'; candidate?: string; ts?: number } | null {
  try {
    const raw = localStorage.getItem(voteCacheKey(uid))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { stance?: unknown; candidate?: unknown; ts?: unknown }
    if (parsed.stance !== 'support' && parsed.stance !== 'against') return null
    return {
      stance: parsed.stance,
      candidate: typeof parsed.candidate === 'string' ? parsed.candidate : undefined,
      ts: typeof parsed.ts === 'number' ? parsed.ts : undefined,
    }
  } catch {
    return null
  }
}

function writeVoteCache(uid: string, data: { stance: 'support' | 'against'; candidate: string }) {
  try {
    localStorage.setItem(voteCacheKey(uid), JSON.stringify({ ...data, ts: Date.now() }))
  } catch {
    // ignore (storage disabled)
  }
}

export function VoterRegistration({
  statement,
  candidate = 'Cyrus',
  autoPopup = true,
}: {
  statement: string
  candidate?: string
  autoPopup?: boolean
}) {
  const [stance, setStance] = useState<Stance>(() => getSavedStance())
  const [user, setUser] = useState<User | null>(null)
  const [mode, setMode] = useState<'register' | 'login'>('register')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [voteStatus, setVoteStatus] = useState<VoteStatus>('idle')
  const [voteError, setVoteError] = useState<string | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const initialPopupDoneRef = useRef(false)
  const configured = useMemo(() => isFirebaseConfigured(), [])

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (u) => setUser(u))
  }, [])

  // If the user is signed in (even in an incognito window), fetch their existing vote from Firestore.
  useEffect(() => {
    let cancelled = false
    async function run() {
      if (!configured || !user) return

      // Instant UX on reload: if we have a local cache for this user, show Submitted right away.
      const cached = readVoteCache(user.uid)
      if (cached && !cancelled) {
        setVoteStatus('submitted')
        setVoteError(null)
        setStance(cached.stance)
        localStorage.setItem('hasSubmittedVote', '1')
      }

      try {
        const existing = await getExistingVote(user)
        if (cancelled || !existing) return
        setVoteStatus('submitted')
        setVoteError(null)
        setStance(existing.stance)
        localStorage.setItem('hasSubmittedVote', '1')
        writeVoteCache(user.uid, { stance: existing.stance, candidate: existing.candidate ?? candidate })
      } catch {
        // non-fatal (rules / offline / etc.)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [candidate, configured, user])

  // Auto-open voting modal for first-time visitors (until they submit a vote or dismiss it).
  useEffect(() => {
    if (!autoPopup) return
    if (initialPopupDoneRef.current) return
    initialPopupDoneRef.current = true

    const seen = localStorage.getItem('hasSeenVoteModal') === '1'
    const submitted = localStorage.getItem('hasSubmittedVote') === '1'
    if (!seen && !submitted) setIsModalOpen(true)
  }, [autoPopup])

  // Allow global "Sign in / Vote" button to open the modal.
  useEffect(() => {
    function onOpen() {
      setIsModalOpen(true)
    }
    window.addEventListener('openVoteModal', onOpen)
    return () => window.removeEventListener('openVoteModal', onOpen)
  }, [])

  function saveStance(next: Stance) {
    setStance(next)
    if (next) localStorage.setItem('voteStance', next)
    else localStorage.removeItem('voteStance')
  }

  async function submit() {
    if (!auth) return
    setError(null)
    setBusy(true)
    try {
      if (mode === 'register') {
        await createUserWithEmailAndPassword(auth, email, password)
      } else {
        await signInWithEmailAndPassword(auth, email, password)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Authentication error')
    } finally {
      setBusy(false)
    }
  }

  async function googleSignIn() {
    if (!auth) return
    setError(null)
    setBusy(true)
    try {
      const provider = new GoogleAuthProvider()
      await signInWithPopup(auth, provider)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Google sign-in error')
    } finally {
      setBusy(false)
    }
  }

  async function castVote(source: 'modal' | 'page') {
    setVoteError(null)
    setVoteStatus('idle')

    if (!configured) {
      setVoteStatus('error')
      setVoteError('Firebase is not configured.')
      return
    }

    if (!stance) {
      setVoteStatus('error')
      setVoteError('Choose Support or Against to cast your vote.')
      return
    }

    if (!user) {
      setVoteStatus('error')
      setVoteError('Please register or sign in to submit your vote.')
      return
    }

    // UX requirement: immediately show "Submitted" on click (even while we process in the background).
    setVoteStatus('submitting')
    try {
      const startedAt = Date.now()
      await submitVote({ user, stance, candidate, source })
      const elapsed = Date.now() - startedAt
      if (elapsed < 3000) await sleep(3000 - elapsed)
      setVoteStatus('submitted')
      localStorage.setItem('hasSubmittedVote', '1')
      writeVoteCache(user.uid, { stance, candidate })
      window.dispatchEvent(new CustomEvent('voteSubmitted', { detail: { candidate, stance } }))
    } catch (e) {
      setVoteStatus('error')
      setVoteError(e instanceof Error ? e.message : 'Failed to submit vote.')
    }
  }

  async function doSignOut() {
    if (!auth) return
    await signOut(auth)
  }

  function dismissModal() {
    localStorage.setItem('hasSeenVoteModal', '1')
    setIsModalOpen(false)
  }

  const ctaLabel = stance === 'support' ? `Submit vote for ${candidate}` : stance === 'against' ? `Submit vote (against)` : 'Submit vote'
  const submittedLabel = stance === 'support' ? `Submitted (for ${candidate})` : 'Submitted'

  const content = (
    <>
      <div className="sectionHeader">
        <h2 className="h2">Vote for {candidate}</h2>
        <div className="muted">
          If you support {candidate}’s plan below, register (or sign in) to vote. If you’re against it, you can still explore the data.
        </div>
      </div>

      <div className="stanceRow" role="group" aria-label="Choose your stance">
        <button
          className={`btn ${stance === 'support' ? 'btnPrimary' : 'btnSoft'}`}
          onClick={() => saveStance('support')}
          type="button"
        >
          Support {candidate}
        </button>
        <button
          className={`btn ${stance === 'against' ? 'btnDanger' : 'btnSoft'}`}
          onClick={() => saveStance('against')}
          type="button"
        >
          Against {candidate}
        </button>
        <button className="btn btnGhost" onClick={() => saveStance(null)} type="button">
          Reset
        </button>
      </div>

      {!configured ? (
        <div className="notice">
          <div className="noticeTitle">Firebase isn’t configured yet</div>
          <div className="muted">
            Add your Firebase web app config to a <code>.env</code> file (see <code>env.example</code>). Then restart{' '}
            <code>npm run dev</code>.
          </div>
        </div>
      ) : null}

      {stance === 'against' ? (
        <div className="notice">
          <div className="noticeTitle">Thanks for being honest.</div>
          <div className="muted">
            If you still want to submit an official vote, you can register/sign in and press <b>Submit vote</b>.
          </div>
        </div>
      ) : null}

      {/* Auth */}
      {user ? (
        <div className="success">
          <div className="successTitle">Thank you for your support.</div>
          <div className="muted">You’re registered and signed in as {user.email ?? 'registered voter'}.</div>
          <div className="row">
            <button className="btn btnSoft" onClick={doSignOut} type="button">
              Sign out
            </button>
            <button
              className="btn btnPrimary"
              onClick={() => castVote(isModalOpen ? 'modal' : 'page')}
              disabled={!configured || voteStatus === 'submitting' || voteStatus === 'submitted'}
              type="button"
            >
              {voteStatus === 'submitting' || voteStatus === 'submitted' ? submittedLabel : ctaLabel}
            </button>
          </div>
          {stance === 'against' ? (
            <div className="muted small">
              You’re signed in. If you want to vote <b>for</b> Cyrus, switch your stance to <b>Support</b> and submit.
            </div>
          ) : null}
          {voteStatus === 'submitted' ? (
            <div className="muted small">Vote recorded. You can close the pop‑up or keep exploring the data.</div>
          ) : null}
          {voteStatus === 'error' && voteError ? <div className="error">{voteError}</div> : null}
        </div>
      ) : (
        <div className="authBox">
          <div className="authTabs" role="tablist" aria-label="Auth mode">
            <button
              className={`tab ${mode === 'register' ? 'tabActive' : ''}`}
              onClick={() => setMode('register')}
              type="button"
            >
              Register to vote for {candidate}
            </button>
            <button
              className={`tab ${mode === 'login' ? 'tabActive' : ''}`}
              onClick={() => setMode('login')}
              type="button"
            >
              I’m already registered
            </button>
          </div>

          <div className="row">
            <button className="btn btnSoft" onClick={googleSignIn} disabled={!configured || busy} type="button">
              <span className="googleBtn">
                <span className="googleIcon" aria-hidden="true">
                  <svg viewBox="0 0 48 48" width="18" height="18">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.15 1.53 7.56 2.82l5.54-5.54C33.9 3.94 29.4 2 24 2 14.62 2 6.52 7.38 2.92 15.2l6.45 5c1.54-4.65 5.9-10.7 14.63-10.7z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.5 24.5c0-1.57-.14-2.88-.44-4.24H24v8.04h12.71c-.26 2.07-1.66 5.2-4.76 7.3l7.32 5.67c4.38-4.05 7.23-10.01 7.23-16.77z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M9.37 28.2c-.41-1.23-.64-2.55-.64-3.9s.23-2.67.63-3.9l-6.45-5C1.65 18.07 1 21 1 24.3s.65 6.23 1.9 8.9l6.47-5z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 46c5.4 0 9.9-1.78 13.2-4.83l-7.32-5.67c-1.96 1.36-4.6 2.3-5.88 2.3-8.67 0-13.04-6.05-14.57-10.7l-6.46 5C6.54 40.62 14.62 46 24 46z"
                    />
                    <path fill="none" d="M1 1h46v46H1z" />
                  </svg>
                </span>
                Continue with Google
              </span>
            </button>
            <div className="muted small">Fastest way to register your vote.</div>
          </div>

          <div className="grid2">
            <label className="field">
              <span className="label">Email</span>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>
            <label className="field">
              <span className="label">Password</span>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              />
            </label>
          </div>

          {error ? <div className="error">{error}</div> : null}
          {voteStatus === 'error' && voteError ? <div className="error">{voteError}</div> : null}

          <div className="row">
            <button className="btn btnPrimary" onClick={submit} disabled={!configured || busy || !email || !password}>
              {busy ? 'Working…' : mode === 'register' ? 'Register' : 'Sign in'}
            </button>
            <button
              className="btn btnSoft"
              onClick={() => castVote(isModalOpen ? 'modal' : 'page')}
              disabled={!configured || voteStatus === 'submitting' || voteStatus === 'submitted' || !stance}
              type="button"
              title={!stance ? 'Choose Support or Against first' : undefined}
            >
              {voteStatus === 'submitting' || voteStatus === 'submitted' ? submittedLabel : ctaLabel}
            </button>
            <div className="muted small">Your vote is recorded after you’re signed in.</div>
          </div>
        </div>
      )}
    </>
  )

  return (
    <>
      {isModalOpen ? (
        <div className="modalOverlay" role="dialog" aria-modal="true" aria-label={`Vote for ${candidate}`}>
          <div className="modalCard">
            <div className="modalTop">
              <div className="modalTitle">Vote for {candidate}</div>
              <button className="btn btnGhost" type="button" onClick={dismissModal}>
                Close
              </button>
            </div>
            <div className="modalBody">{content}</div>
            <div className="modalFoot muted small">
              First-time prompt: this opens automatically once. You can reopen voting anytime on the page below.
            </div>
          </div>
        </div>
      ) : null}

      <section className="card">
        {content}

        <div className="statementBox">
          <div className="eyebrow">Statement of Intent</div>
          <p className="statement">{statement}</p>
        </div>

        <div className="row">
          <button className="btn btnSoft" type="button" onClick={() => setIsModalOpen(true)}>
            Open voting pop‑up
          </button>
        </div>
      </section>
    </>
  )
}



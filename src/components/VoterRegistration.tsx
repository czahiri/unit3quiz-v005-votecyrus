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
import { submitVote } from '../lib/votes'

type Stance = 'support' | 'against' | null

function getSavedStance(): Stance {
  const v = localStorage.getItem('voteStance')
  return v === 'support' || v === 'against' ? v : null
}

type VoteStatus = 'idle' | 'submitting' | 'submitted' | 'error'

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

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (u) => setUser(u))
  }, [])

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

  const configured = useMemo(() => isFirebaseConfigured(), [])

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

    setVoteStatus('submitting')
    try {
      await submitVote({ user, stance, candidate, source })
      setVoteStatus('submitted')
      localStorage.setItem('hasSubmittedVote', '1')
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
          <div className="successTitle">Signed in.</div>
          <div className="muted">Logged in as {user.email ?? 'registered voter'}.</div>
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
              {voteStatus === 'submitting' ? 'Submitting…' : voteStatus === 'submitted' ? submittedLabel : ctaLabel}
            </button>
          </div>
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
              Continue with Google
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
              {voteStatus === 'submitting' ? 'Submitting…' : voteStatus === 'submitted' ? submittedLabel : ctaLabel}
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



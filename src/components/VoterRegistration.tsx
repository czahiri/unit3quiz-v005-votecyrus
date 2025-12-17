import { useEffect, useMemo, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import type { User } from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'

type Stance = 'support' | 'against' | null

function getSavedStance(): Stance {
  const v = localStorage.getItem('voteStance')
  return v === 'support' || v === 'against' ? v : null
}

export function VoterRegistration({ statement }: { statement: string }) {
  const [stance, setStance] = useState<Stance>(() => getSavedStance())
  const [user, setUser] = useState<User | null>(null)
  const [mode, setMode] = useState<'register' | 'login'>('register')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (u) => setUser(u))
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

  async function doSignOut() {
    if (!auth) return
    await signOut(auth)
  }

  return (
    <section className="card">
      <div className="sectionHeader">
        <h2 className="h2">Vote for Cyrus</h2>
        <div className="muted">
          If you support Cyrus’s plan below, register (or sign in) to vote. If you’re against it, you can still explore the data.
        </div>
      </div>

      <div className="stanceRow" role="group" aria-label="Choose your stance">
        <button
          className={`btn ${stance === 'support' ? 'btnPrimary' : 'btnSoft'}`}
          onClick={() => saveStance('support')}
          type="button"
        >
          Support Cyrus
        </button>
        <button
          className={`btn ${stance === 'against' ? 'btnDanger' : 'btnSoft'}`}
          onClick={() => saveStance('against')}
          type="button"
        >
          Against Cyrus
        </button>
        <button className="btn btnGhost" onClick={() => saveStance(null)} type="button">
          Reset
        </button>
      </div>

      <div className="statementBox">
        <div className="eyebrow">Statement of Intent</div>
        <p className="statement">{statement}</p>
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
            You can still explore the data above. If you change your mind, switch to <b>Support</b> to register.
          </div>
        </div>
      ) : null}

      {stance === 'support' ? (
        user ? (
          <div className="success">
            <div className="successTitle">Thank you for voting for Cyrus.</div>
            <div className="muted">Logged in as {user.email ?? 'registered voter'}.</div>
            <div className="row">
              <button className="btn btnSoft" onClick={doSignOut} type="button">
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="authBox">
            <div className="authTabs" role="tablist" aria-label="Auth mode">
              <button
                className={`tab ${mode === 'register' ? 'tabActive' : ''}`}
                onClick={() => setMode('register')}
                type="button"
              >
                Register to vote for Cyrus
              </button>
              <button
                className={`tab ${mode === 'login' ? 'tabActive' : ''}`}
                onClick={() => setMode('login')}
                type="button"
              >
                I’m already registered
              </button>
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

            <div className="row">
              <button className="btn btnPrimary" onClick={submit} disabled={!configured || busy || !email || !password}>
                {busy ? 'Working…' : mode === 'register' ? 'Register' : 'Sign in'}
              </button>
              <div className="muted small">
                Demo note: this uses Firebase email/password auth. Choose a strong password.
              </div>
            </div>
          </div>
        )
      ) : null}
    </section>
  )
}



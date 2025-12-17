import { useEffect, useMemo, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { auth } from '../lib/firebase'

type AuthState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'signed_out' }
  | { status: 'signed_in'; user: User }

export function useAuthUser(): AuthState {
  const [state, setState] = useState<AuthState>(() => (auth ? { status: 'loading' } : { status: 'unavailable' }))

  useEffect(() => {
    if (!auth) return
    setState({ status: 'loading' })
    return onAuthStateChanged(auth, (u) => {
      if (!u) setState({ status: 'signed_out' })
      else setState({ status: 'signed_in', user: u })
    })
  }, [])

  return useMemo(() => state, [state])
}



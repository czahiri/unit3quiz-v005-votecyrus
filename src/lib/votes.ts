import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from './firebase'

export type VoteStance = 'support' | 'against'

export async function getExistingVote(user: User): Promise<{
  stance: VoteStance
  candidate: string | null
} | null> {
  if (!db) return null
  const ref = doc(db, 'votes', user.uid)
  const snap = await getDoc(ref)
  if (!snap.exists()) return null
  const data = snap.data() as {
    stance?: VoteStance
    candidate?: string
  }
  if (data.stance !== 'support' && data.stance !== 'against') return null
  return { stance: data.stance, candidate: typeof data.candidate === 'string' ? data.candidate : null }
}

export async function submitVote(params: {
  user: User
  stance: VoteStance
  candidate: string
  source: 'modal' | 'page'
}) {
  if (!db) throw new Error('Firestore is not available (check Firebase config).')

  const { user, stance, candidate, source } = params
  const ref = doc(db, 'votes', user.uid)

  await setDoc(
    ref,
    {
      uid: user.uid,
      email: user.email ?? null,
      candidate,
      stance,
      source,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
}



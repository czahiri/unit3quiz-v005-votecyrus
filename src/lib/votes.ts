import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from './firebase'

export type VoteStance = 'support' | 'against'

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



import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

function mustEnv(name: string): string {
  const v = import.meta.env[name]
  return typeof v === 'string' ? v : ''
}

export const firebaseConfig = {
  apiKey: mustEnv('VITE_FIREBASE_API_KEY'),
  authDomain: mustEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: mustEnv('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: mustEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: mustEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: mustEnv('VITE_FIREBASE_APP_ID'),
}

export function isFirebaseConfigured() {
  return (
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
  )
}

export const firebaseApp = isFirebaseConfigured() ? initializeApp(firebaseConfig) : null
export const auth = firebaseApp ? getAuth(firebaseApp) : null
export const db = firebaseApp ? getFirestore(firebaseApp) : null



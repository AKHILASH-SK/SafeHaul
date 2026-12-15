import type { FirebaseApp } from 'firebase/app'

/**
 * Firebase web config. These values identify the project and are safe to ship in the
 * browser; what protects the data is Firebase's sign-in and the Firestore rules.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
}

/** False until the four VITE_FIREBASE_* values are set; the app then simply hides sign-in. */
export const authConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId)

let appPromise: Promise<FirebaseApp> | null = null

/** Firebase is loaded on demand so the home page does not pay for it. */
function loadApp(): Promise<FirebaseApp> {
  appPromise ??= import('firebase/app').then(({ getApp, getApps, initializeApp }) =>
    getApps().length ? getApp() : initializeApp(config),
  )
  return appPromise
}

export async function loadAuth() {
  const [app, mod] = await Promise.all([loadApp(), import('firebase/auth')])
  return { auth: mod.getAuth(app), mod }
}

export async function loadFirestore() {
  const [app, mod] = await Promise.all([loadApp(), import('firebase/firestore')])
  return { db: mod.getFirestore(app), mod }
}

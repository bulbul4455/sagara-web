import { initializeApp, getApps, cert, App } from 'firebase-admin/app'
import { getAuth, Auth } from 'firebase-admin/auth'

let adminApp: App | null = null
let adminAuth: Auth | null = null

try {
  const apps = getApps()
  
  if (apps.length === 0 && process.env.FIREBASE_ADMIN_PRIVATE_KEY && 
      process.env.FIREBASE_ADMIN_PRIVATE_KEY !== 'DUMMY_KEY_FOR_PREVIEW_ONLY') {
    adminApp = initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
        clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    })
    adminAuth = getAuth(adminApp)
  } else if (apps.length > 0) {
    adminApp = apps[0]
    adminAuth = getAuth(adminApp)
  }
} catch (err) {
  console.warn('Firebase Admin init skipped (preview mode)', err)
}

export { adminApp, adminAuth }

import { NextRequest, NextResponse } from 'next/server'
import { adminAuth } from '@/lib/firebase-admin'
import type { UserRole } from '@/types/telemetry'

export async function verifyAuth(req: NextRequest): Promise<{ uid: string; role: UserRole } | null> {
  if (!adminAuth) {
    console.warn('Firebase Admin not initialized - preview mode')
    return null
  }

  const authHeader = req.headers.get('authorization')
  if (!authHeader?.startsWith('Bearer ')) return null

  const token = authHeader.substring(7)

  try {
    const decodedToken = await adminAuth.verifyIdToken(token)
    const role = (decodedToken.role as UserRole) || null
    return { uid: decodedToken.uid, role }
  } catch {
    return null
  }
}

export function requireAuth(allowedRoles: UserRole[]) {
  return async (req: NextRequest) => {
    const auth = await verifyAuth(req)
    
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!allowedRoles.includes(auth.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    return null
  }
}

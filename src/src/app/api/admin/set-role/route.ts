import { NextRequest, NextResponse } from 'next/server'
import { verifyAuth } from '@/lib/auth-middleware'
import { adminAuth } from '@/lib/firebase-admin'

export async function POST(req: NextRequest) {
  if (!adminAuth) {
    return NextResponse.json({ error: 'Firebase Admin not configured' }, { status: 503 })
  }

  const auth = await verifyAuth(req)
  
  if (!auth || auth.role !== 'admin') {
    return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  }

  const { uid, role } = await req.json()

  if (!uid || !['admin', 'operator'].includes(role)) {
    return NextResponse.json({ error: 'Invalid params' }, { status: 400 })
  }

  try {
    await adminAuth.setCustomUserClaims(uid, { role })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: 'Failed to set role' }, { status: 500 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { verifyAuth } from '@/lib/auth-middleware'
import { getDb } from '@/lib/db'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const user = await verifyAuth(req)
  if (!user) return NextResponse.json({}, { status: 401 })
  const payload = await req.json().catch(() => null)
  const token = payload?.token
  if (typeof token !== 'string' || !/^[\w:-]{20,4096}$/.test(token)) {
    return NextResponse.json({}, { status: 400 })
  }
  const db = getDb()
  if (payload.remove === true) {
    db.prepare('DELETE FROM mobile_tokens WHERE uid=? AND token=?').run(user.uid, token)
  } else {
    if (!['admin', 'operator'].includes(user.role || '')) return NextResponse.json({}, { status: 403 })
    db.prepare(`INSERT INTO mobile_tokens(token, uid) VALUES (?, ?)
      ON CONFLICT(token) DO UPDATE SET uid=excluded.uid`).run(token, user.uid)
  }
  return NextResponse.json({ ok: true })
}

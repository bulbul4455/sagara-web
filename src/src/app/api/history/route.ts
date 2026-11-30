import { NextRequest, NextResponse } from 'next/server'
import { verifyAuth } from '@/lib/auth-middleware'
import { listSessions, parseHistoryFilters } from '@/lib/history-query'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const auth = await verifyAuth(req)
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (auth.role !== 'admin' && auth.role !== 'operator') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const filters = parseHistoryFilters(req)
    const { rows, total } = listSessions(filters)

    return NextResponse.json({
      data: rows,
      total,
      limit: filters.limit,
      offset: filters.offset,
    })
  } catch (err) {
    console.error('[history] failed to read sessions:', err)
    return NextResponse.json({ error: 'Failed to read history' }, { status: 500 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { verifyAuth } from '@/lib/auth-middleware'
import { getDb } from '@/lib/db'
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
    const jobId = req.nextUrl.searchParams.get('jobId')
    if (jobId) {
      const row = getDb().prepare('SELECT * FROM drying_sessions WHERE job_id = ?').get(jobId)
      return NextResponse.json({ data: row ? [row] : [], total: row ? 1 : 0, limit: 1, offset: 0 })
    }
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

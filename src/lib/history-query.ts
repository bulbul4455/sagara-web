import type { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import type { DryingSession } from '@/types/history'

export interface HistoryFilters {
  status: string | null
  from: number | null
  to: number | null
  limit: number
  offset: number
}

const MAX_LIMIT = 200
export const MAX_EXPORT_FIELD_BYTES = 16 * 1024

function toEpoch(value: string | null): number | null {
  if (!value) return null
  const n = Number(value)
  if (Number.isFinite(n) && n > 0) return Math.trunc(n)
  return null
}

/**
 * Parse the shared list/export query string.
 * `from` and `to` are Unix epoch seconds (UTC). The UI converts its local
 * date inputs to epoch seconds before calling the API.
 */
export function parseHistoryFilters(req: NextRequest): HistoryFilters {
  const params = req.nextUrl.searchParams
  const rawLimit = Number(params.get('limit') || 50)
  const rawOffset = Number(params.get('offset') || 0)

  return {
    status: params.get('status') || null,
    from: toEpoch(params.get('from')),
    to: toEpoch(params.get('to')),
    limit: Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
      : 50,
    offset: Number.isFinite(rawOffset)
      ? Math.max(Math.trunc(rawOffset), 0)
      : 0,
  }
}

function buildWhere(filters: Pick<HistoryFilters, 'status' | 'from' | 'to'>) {
  const clauses: string[] = []
  const params: Record<string, string | number> = {}

  if (filters.status) {
    clauses.push('status = @status')
    params.status = filters.status
  }
  if (filters.from !== null) {
    clauses.push('COALESCE(finished_at, created_at) >= @from')
    params.from = filters.from
  }
  if (filters.to !== null) {
    clauses.push('COALESCE(finished_at, created_at) <= @to')
    params.to = filters.to
  }

  return {
    sql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  }
}

export function listSessions(filters: HistoryFilters) {
  const db = getDb()
  const where = buildWhere(filters)

  const rows = db
    .prepare(
      `SELECT *
       FROM drying_sessions
       ${where.sql}
       ORDER BY COALESCE(finished_at, created_at) DESC
       LIMIT @limit OFFSET @offset`
    )
    .all({ ...where.params, limit: filters.limit, offset: filters.offset }) as DryingSession[]

  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM drying_sessions ${where.sql}`)
    .get(where.params) as { total: number }

  return { rows, total: total.total }
}

export function exportSessions(filters: HistoryFilters, maxRows: number) {
  const db = getDb()
  const where = buildWhere(filters)

  // Read one extra byte/row so export can reject oversized results without loading them whole.
  return db
    .prepare(
      `SELECT started_at, finished_at, target_temp, temp_min, temp_max, temp_avg,
              timer_duration_sec, total_duration_sec,
              CAST(substr(CAST(status AS BLOB), 1, @fieldBytes) AS TEXT) AS status,
              CAST(substr(CAST(completion_reason AS BLOB), 1, @fieldBytes) AS TEXT) AS completion_reason,
              CAST(substr(CAST(operator_email AS BLOB), 1, @fieldBytes) AS TEXT) AS operator_email,
              CAST(substr(CAST(device_id AS BLOB), 1, @fieldBytes) AS TEXT) AS device_id,
              CAST(substr(CAST(job_id AS BLOB), 1, @fieldBytes) AS TEXT) AS job_id
       FROM drying_sessions
       ${where.sql}
       ORDER BY COALESCE(finished_at, created_at) DESC
       LIMIT @limit`
    )
    .iterate({
      ...where.params,
      limit: maxRows + 1,
      fieldBytes: MAX_EXPORT_FIELD_BYTES + 1,
    }) as IterableIterator<HistoryExportRow>
}

export type HistoryExportRow = Pick<DryingSession,
  | 'started_at' | 'finished_at' | 'target_temp' | 'temp_min' | 'temp_max' | 'temp_avg'
  | 'timer_duration_sec' | 'total_duration_sec' | 'status' | 'completion_reason'
  | 'operator_email' | 'device_id' | 'job_id'
>

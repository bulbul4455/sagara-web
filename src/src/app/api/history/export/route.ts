import { NextRequest, NextResponse } from 'next/server'
import { verifyAuth } from '@/lib/auth-middleware'
import { exportSessions, parseHistoryFilters } from '@/lib/history-query'
import type { DryingSession } from '@/types/history'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Column = {
  label: string
  read: (row: DryingSession) => unknown
  kind?: 'epoch' | 'minutes' | 'number'
}

const CSV_COLUMNS: Column[] = [
  { label: 'tanggal_mulai', read: (row) => row.started_at, kind: 'epoch' },
  { label: 'tanggal_selesai', read: (row) => row.finished_at, kind: 'epoch' },
  { label: 'target_temp', read: (row) => row.target_temp, kind: 'number' },
  { label: 'temp_min', read: (row) => row.temp_min, kind: 'number' },
  { label: 'temp_max', read: (row) => row.temp_max, kind: 'number' },
  { label: 'temp_avg', read: (row) => row.temp_avg, kind: 'number' },
  { label: 'timer_menit', read: (row) => row.timer_duration_sec, kind: 'minutes' },
  { label: 'durasi_aktual_menit', read: (row) => row.total_duration_sec, kind: 'minutes' },
  { label: 'status', read: (row) => row.status },
  { label: 'alasan', read: (row) => row.completion_reason },
  { label: 'operator', read: (row) => row.operator_email },
  { label: 'device_id', read: (row) => row.device_id },
  { label: 'job_id', read: (row) => row.job_id },
]

// WIB timestamp for operators opening the file in Excel/LibreOffice.
const csvDateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatEpoch(epoch: unknown): string {
  const value = Number(epoch)
  if (!Number.isFinite(value) || value <= 0) return ''
  return csvDateFormatter.format(new Date(value * 1000))
}

function formatValue(column: Column, row: DryingSession): string {
  const value = column.read(row)
  if (value === null || value === undefined) return ''

  if (column.kind === 'epoch') return formatEpoch(value)
  if (column.kind === 'minutes') {
    const seconds = Number(value)
    if (!Number.isFinite(seconds) || seconds <= 0) return '0'
    return String(Math.round((seconds / 60) * 10) / 10)
  }
  if (column.kind === 'number') {
    const n = Number(value)
    return Number.isFinite(n) ? String(Math.round(n * 10) / 10) : ''
  }
  return String(value)
}

function csvValue(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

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
    const rows = exportSessions(filters)

    const header = CSV_COLUMNS.map((column) => column.label).join(',')
    const lines = rows.map((row) =>
      CSV_COLUMNS.map((column) => csvValue(formatValue(column, row))).join(',')
    )

    // UTF-8 BOM so Excel opens Indonesian characters correctly.
    const csv = `\uFEFF${[header, ...lines].join('\r\n')}\r\n`
    const date = new Date().toISOString().slice(0, 10)

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="riwayat-pengeringan-${date}.csv"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    console.error('[history] failed to export sessions:', err)
    return NextResponse.json({ error: 'Failed to export history' }, { status: 500 })
  }
}

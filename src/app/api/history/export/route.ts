import { NextRequest, NextResponse } from 'next/server'
import { verifyAuth } from '@/lib/auth-middleware'
import { exportSessions, MAX_EXPORT_FIELD_BYTES, parseHistoryFilters } from '@/lib/history-query'
import type { HistoryExportRow } from '@/lib/history-query'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_EXPORT_ROWS = 5_000
const MAX_EXPORT_BYTES = 5 * 1024 * 1024
const EXPORTS_PER_WINDOW = 5
const EXPORT_WINDOW_MS = 60_000
const exportCounts = new Map<string, number>()
let exportWindowEndsAt = 0

type Column = {
  label: string
  read: (row: HistoryExportRow) => unknown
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
  const date = new Date(value * 1000)
  return Number.isNaN(date.getTime()) ? '' : csvDateFormatter.format(date)
}

function formatValue(column: Column, row: HistoryExportRow): string {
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
  const text = String(value)
  // CSV quoting alone does not stop a spreadsheet from evaluating a formula.
  return /^[\s\p{Cf}\x00-\x1f]*[=+\-@＝＋－＠\t\r\n]/u.test(text) ? `'${text}` : text
}

function csvValue(value: string): string {
  if (/[",;\r\n]/.test(value)) {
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

  const now = Date.now()
  if (now >= exportWindowEndsAt) {
    exportCounts.clear()
    exportWindowEndsAt = now + EXPORT_WINDOW_MS
  }
  const exportCount = exportCounts.get(auth.uid) ?? 0
  if (exportCount >= EXPORTS_PER_WINDOW) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan ekspor. Coba lagi sebentar.' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil((exportWindowEndsAt - now) / 1000)) },
      }
    )
  }
  exportCounts.set(auth.uid, exportCount + 1)

  try {
    const filters = parseHistoryFilters(req)
    const header = CSV_COLUMNS.map((column) => column.label).join(',')
    // UTF-8 BOM so Excel opens Indonesian characters correctly.
    const lines = [`\uFEFF${header}\r\n`]
    let csvBytes = Buffer.byteLength(lines[0])

    for (const row of exportSessions(filters, MAX_EXPORT_ROWS)) {
      if (lines.length > MAX_EXPORT_ROWS) {
        return NextResponse.json(
          { error: 'Ekspor dibatasi hingga 5.000 sesi. Persempit rentang tanggal.' },
          { status: 422 }
        )
      }
      const hasOversizedField = CSV_COLUMNS.some((column) => {
        const value = column.read(row)
        return !column.kind && typeof value === 'string' && Buffer.byteLength(value) > MAX_EXPORT_FIELD_BYTES
      })
      if (hasOversizedField) {
        return NextResponse.json(
          { error: 'Ada kolom teks riwayat yang melebihi batas ukuran ekspor.' },
          { status: 422 }
        )
      }

      const line = `${CSV_COLUMNS.map((column) => csvValue(formatValue(column, row))).join(',')}\r\n`
      csvBytes += Buffer.byteLength(line)
      if (csvBytes > MAX_EXPORT_BYTES) {
        return NextResponse.json(
          { error: 'Ukuran CSV melebihi 5 MiB. Persempit rentang tanggal.' },
          { status: 422 }
        )
      }
      lines.push(line)
    }

    const date = new Date().toISOString().slice(0, 10)

    return new NextResponse(lines.join(''), {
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

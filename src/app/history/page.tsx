'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  Download,
  FileClock,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import Logo from '@/components/Logo'
import type { DryingSession, HistoryResponse } from '@/types/history'

const PAGE_SIZE = 25

const STATUS_LABEL: Record<string, string> = {
  success: 'Sukses',
  stopped: 'Dihentikan',
  error: 'Error',
  timeout: 'Timeout',
  interrupted: 'Terputus',
}

const STATUS_CLASS: Record<string, string> = {
  success: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  stopped: 'bg-amber-50 border-amber-200 text-amber-700',
  error: 'bg-red-50 border-red-200 text-red-600',
  timeout: 'bg-orange-50 border-orange-200 text-orange-700',
  interrupted: 'bg-neutral-100 border-neutral-200 text-neutral-600',
}

const REASON_LABEL: Record<string, string> = {
  timerComplete: 'Timer selesai',
  manualStop: 'Stop manual',
  overTemp: 'Suhu berlebih',
  sensorError: 'Sensor error',
  processTimeout: 'Batas waktu proses',
  powerLoss: 'Listrik padam',
  jobReplaced: 'Diganti job baru',
  connectionLost: 'Koneksi hilang',
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  dateStyle: 'medium',
  timeStyle: 'short',
})

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 1,
})

function formatDate(epoch: number | null): string {
  if (!epoch) return '—'
  return dateFormatter.format(new Date(epoch * 1000))
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds < 0 || !Number.isFinite(seconds)) return '—'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const rest = seconds % 60
  return [hours && `${hours} jam`, minutes && `${minutes} menit`, rest && `${rest} detik`]
    .filter(Boolean).join(' ') || '0 detik'
}

function formatTemp(value: number | null): string {
  if (value === null || value === undefined) return '—'
  return `${numberFormatter.format(value)}°C`
}

function toEpoch(date: string, endOfDay: boolean): number | null {
  if (!date) return null
  const time = endOfDay ? 'T23:59:59' : 'T00:00:00'
  const ms = new Date(`${date}${time}+07:00`).getTime()
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null
}

function buildQuery(params: {
  status: string
  from: string
  to: string
  limit: number
  offset: number
}) {
  const search = new URLSearchParams()
  search.set('limit', String(params.limit))
  search.set('offset', String(params.offset))
  if (params.status) search.set('status', params.status)

  const from = toEpoch(params.from, false)
  const to = toEpoch(params.to, true)
  if (from) search.set('from', String(from))
  if (to) search.set('to', String(to))

  return search.toString()
}

export default function HistoryPage() {
  const { user, role, loading: authLoading, signOut } = useAuth()
  const router = useRouter()

  const [rows, setRows] = useState<DryingSession[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [offset, setOffset] = useState(0)

  const [draftStatus, setDraftStatus] = useState('')
  const [draftFrom, setDraftFrom] = useState('')
  const [draftTo, setDraftTo] = useState('')

  const [applied, setApplied] = useState({
    status: '',
    from: '',
    to: '',
    offset: 0,
  })

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      router.replace('/login')
    } else if (!role || (role !== 'admin' && role !== 'operator')) {
      router.replace('/login?denied=1')
    }
  }, [user, role, authLoading, router])

  const query = useMemo(
    () =>
      buildQuery({
        status: applied.status,
        from: applied.from,
        to: applied.to,
        limit: PAGE_SIZE,
        offset: applied.offset,
      }),
    [applied]
  )

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)

    try {
      const token = await user.getIdToken()
      const res = await fetch(`/api/history?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })

      if (!res.ok) {
        throw new Error(res.status === 401 ? 'Sesi login kedaluwarsa.' : 'Gagal memuat riwayat.')
      }

      const data = (await res.json()) as HistoryResponse
      setRows(data.data)
      setTotal(data.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat.')
    } finally {
      setLoading(false)
    }
  }, [query, user])

  useEffect(() => {
    if (authLoading || !user || !role) return
    load()
  }, [authLoading, user, role, load])

  const applyFilters = () => {
    setApplied({
      status: draftStatus,
      from: draftFrom,
      to: draftTo,
      offset: 0,
    })
    setOffset(0)
  }

  const resetFilters = () => {
    setDraftStatus('')
    setDraftFrom('')
    setDraftTo('')
    setApplied({ status: '', from: '', to: '', offset: 0 })
    setOffset(0)
  }

  const goToPage = (nextOffset: number) => {
    setOffset(nextOffset)
    setApplied((prev) => ({ ...prev, offset: nextOffset }))
  }

  const exportCsv = async () => {
    if (!user || exporting) return
    setExporting(true)
    setError(null)

    try {
      const token = await user.getIdToken()
      const queryString = buildQuery({
        status: applied.status,
        from: applied.from,
        to: applied.to,
        limit: PAGE_SIZE,
        offset: applied.offset,
      })
      const res = await fetch(`/api/history/export?${queryString}`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!res.ok) {
        if (res.status === 422 || res.status === 429) {
          const { error } = await res.json()
          throw new Error(error)
        }
        throw new Error('Gagal membuat file CSV.')
      }

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `riwayat-pengeringan-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat file CSV.')
    } finally {
      setExporting(false)
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
      </div>
    )
  }

  if (!user || !role) return null

  const page = Math.floor(offset / PAGE_SIZE) + 1
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <header className="bg-white border-b border-black/5 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo size={40} showText={false} priority />
            <div>
              <h1 className="font-bold text-xl">Riwayat Pengeringan</h1>
              <p className="text-xs text-black/60">SAGARA Furnace</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-xl border border-black/10 hover:bg-black/5"
            >
              <ArrowLeft className="w-4 h-4" />
              Dashboard
            </Link>
            <div className="hidden sm:block text-right">
              <div className="text-sm font-medium">{user.email}</div>
              <div className="text-xs text-black/60 uppercase">{role}</div>
            </div>
            <button
              onClick={signOut}
              className="px-3 py-2 text-sm rounded-xl border border-black/10 hover:bg-black/5"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl md:text-4xl font-normal font-serif tracking-normal text-neutral-900 leading-[1.15]">
              Arsip Sesi
            </h2>
            <p className="mt-2 text-sm text-black/60">
              Ringkasan setiap sesi pengeringan yang tersimpan di SQLite lokal.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-xl border border-black/10 hover:bg-black/5 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Muat ulang
            </button>
            <button
              onClick={exportCsv}
              disabled={exporting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {exporting ? 'Membuat CSV...' : 'Export CSV'}
            </button>
          </div>
        </div>

        <section className="bg-white border border-black/5 rounded-3xl p-5 mb-6">
          <div className="grid md:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-black/60 mb-1.5">Status</label>
              <select
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-black/10 rounded-lg focus:outline-none focus:border-brand-600 bg-white"
              >
                <option value="">Semua status</option>
                <option value="success">Sukses</option>
                <option value="stopped">Dihentikan</option>
                <option value="error">Error</option>
                <option value="timeout">Timeout</option>
                <option value="interrupted">Terputus</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-black/60 mb-1.5">Dari tanggal</label>
              <input
                type="date"
                value={draftFrom}
                onChange={(e) => setDraftFrom(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-black/10 rounded-lg focus:outline-none focus:border-brand-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-black/60 mb-1.5">Sampai tanggal</label>
              <input
                type="date"
                value={draftTo}
                onChange={(e) => setDraftTo(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-black/10 rounded-lg focus:outline-none focus:border-brand-600"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={applyFilters}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg bg-black text-white hover:bg-black/80"
              >
                <Search className="w-4 h-4" />
                Terapkan
              </button>
              <button
                onClick={resetFilters}
                className="px-3 py-2 text-sm rounded-lg border border-black/10 hover:bg-black/5"
              >
                Reset
              </button>
            </div>
          </div>
        </section>

        {error && (
          <div className="mb-6 p-4 rounded-2xl border border-red-200 bg-red-50 text-sm text-red-600 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            {error}
          </div>
        )}

        <section className="bg-white border border-black/5 rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-black/5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileClock className="w-4 h-4 text-brand-600" />
              {total} sesi ditemukan
            </div>
            <div className="text-xs text-black/50">
              Halaman {page} dari {pageCount}
            </div>
          </div>

          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-brand-600" />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center text-sm text-black/60">
              Belum ada sesi yang cocok dengan filter ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-black/[0.02] text-left text-xs uppercase tracking-wide text-black/50">
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Tanggal</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Target</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Suhu aktual</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Timer</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Durasi</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Operator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-black/[0.015]">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-medium text-black/80">
                          {formatDate(row.finished_at || row.created_at)}
                        </div>
                        <div className="text-xs text-black/45">
                          Mulai {formatDate(row.started_at)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums font-medium">
                        {formatTemp(row.target_temp)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        <div>{formatTemp(row.temp_avg)}</div>
                        <div className="text-xs text-black/45">
                          {formatTemp(row.temp_min)} – {formatTemp(row.temp_max)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        {row.timer_duration_sec ? formatDuration(row.timer_duration_sec) : '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        {formatDuration(row.total_duration_sec)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full border text-xs font-medium ${
                            STATUS_CLASS[row.status] || STATUS_CLASS.interrupted
                          }`}
                        >
                          {STATUS_LABEL[row.status] || row.status}
                        </span>
                        <div className="text-xs text-black/45 mt-1">
                          {REASON_LABEL[row.completion_reason] || row.completion_reason}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-black/80">{row.operator_email || '—'}</div>
                        <div className="text-xs text-black/45">{row.device_id}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="px-5 py-4 border-t border-black/5 flex items-center justify-between gap-3">
            <button
              onClick={() => goToPage(Math.max(0, offset - PAGE_SIZE))}
              disabled={offset === 0 || loading}
              className="px-3 py-2 text-sm rounded-lg border border-black/10 hover:bg-black/5 disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <div className="text-xs text-black/50 inline-flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4" />
              Waktu ditampilkan dalam WIB (Asia/Jakarta)
            </div>
            <button
              onClick={() => goToPage(offset + PAGE_SIZE)}
              disabled={offset + PAGE_SIZE >= total || loading}
              className="px-3 py-2 text-sm rounded-lg border border-black/10 hover:bg-black/5 disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </section>
      </main>
    </div>
  )
}

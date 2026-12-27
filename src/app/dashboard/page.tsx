'use client'

import { useAuth } from '@/hooks/useAuth'
import { useFurnaceMqtt } from '@/hooks/useFurnaceMqtt'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { 
  Power, PowerOff, Gauge, Play,
  CheckCircle, XCircle, Loader2, History,
  LogOut
} from 'lucide-react'
import Logo from '@/components/Logo'

export default function DashboardPage() {
  const { user, role, loading: authLoading, signOut } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (authLoading) return

    if (!user) {
      router.replace('/login')
    } else if (!role || (role !== 'admin' && role !== 'operator')) {
      router.replace('/login?denied=1')
    }
  }, [user, role, authLoading, router])

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
      </div>
    )
  }

  if (!user || !role) return null

  return <DashboardContent role={role} user={user} onSignOut={signOut} />
}

function DashboardContent({ role, user, onSignOut }: any) {
  // One persistent MQTT/WebSocket connection. No polling, no REST backend.
  const {
    brokerState,
    brokerConnected,
    connectionError,
    esp32Online,
    telemetry,
    alarms,
    pendingCommand,
    awaitingStartTelemetry,
    feedback,
    sendCommand,
    clearFeedback,
    canControl,
  } = useFurnaceMqtt()

  const [targetInput, setTargetInput] = useState('')
  const [timerInput, setTimerInput] = useState('')
  const [toast, setToast] = useState<{message: string, type: 'success'|'info'|'error'} | null>(null)
  
  // Timer lokal interpolasi (real-time countdown per 1s)
  const [localTimerRemaining, setLocalTimerRemaining] = useState<number | null>(null)

  // Jangan timpa input timer yang sedang diedit user.
  const timerInputTouched = useRef(false)

  const webMode = telemetry?.mode === 'web'
  const pendingAction = pendingCommand?.action
  const canRunCommand = canControl && webMode
  const jobActive = telemetry?.jobActive ?? (telemetry?.processState === 'running' || telemetry?.processState === 'paused')
  const heatingLocked = pendingAction === 'start' || awaitingStartTelemetry || jobActive
  const canChangeMode = canControl && !!telemetry && !heatingLocked

  useEffect(() => {
    if (telemetry?.targetTemp) {
      setTargetInput(telemetry.targetTemp.toString())
    }
  }, [telemetry?.targetTemp])

  // Isi otomatis input timer dengan durasi terakhir yang tersimpan di ESP32.
  // Hanya dilakukan saat field masih kosong dan belum diubah user, sehingga
  // pemanasan berikutnya tidak perlu set ulang durasi timer.
  useEffect(() => {
    if (timerInputTouched.current) return
    if (timerInput !== '') return
    const duration = telemetry?.timerDuration ?? 0
    if (duration > 0) setTimerInput(String(Math.round((duration / 60) * 100) / 100))
  }, [telemetry?.timerDuration, timerInput])
  
  // Sync timer dari telemetri ESP32
  useEffect(() => {
    if (!telemetry) {
      setLocalTimerRemaining(null)
      return
    }
    
    // Jika timer aktif atau menunggu setpoint, tampilkan countdown
    if (telemetry.timerRemaining >= 0) {
      setLocalTimerRemaining(telemetry.timerRemaining)
    } else {
      setLocalTimerRemaining(null)
    }
  }, [telemetry?.timerRemaining, telemetry?.timerWaitingForSetpoint, telemetry?.processState])
  
  // Interpolasi lokal timer per 1 detik (smooth countdown)
  // Hanya interpolasi jika timer aktif (tidak sedang menunggu setpoint)
  useEffect(() => {
    if (localTimerRemaining === null || localTimerRemaining <= 0) return
    if (telemetry?.timerWaitingForSetpoint) return // jangan countdown saat menunggu
    if (telemetry?.processState !== 'running') return
    
    const interval = setInterval(() => {
      setLocalTimerRemaining(prev => {
        if (prev === null || prev <= 0) return null
        return prev - 1
      })
    }, 1000)
    
    return () => clearInterval(interval)
  }, [localTimerRemaining, telemetry?.timerWaitingForSetpoint, telemetry?.processState])
  
  // Toast auto-hide
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000)
      return () => clearTimeout(timer)
    }
  }, [toast])

  // Auto-hide command success/error feedback (pending stays until ACK/timeout)
  useEffect(() => {
    if (feedback && feedback.type !== 'pending') {
      const timer = setTimeout(clearFeedback, 6000)
      return () => clearTimeout(timer)
    }
  }, [feedback, clearFeedback])
  
  // Listen for alarms pushed by the ESP32
  useEffect(() => {
    if (alarms.length === 0) return
    const latest = alarms[0]
    
    // Suhu target tercapai pertama kali
    if (telemetry?.temp && telemetry?.targetTemp && 
        telemetry.temp >= telemetry.targetTemp && 
        telemetry.processState === 'running' && 
        !toast) {
      // Ini bukan dari alarm topic, tapi dari telemetri
      // Sudah dihandle di controlProcess di ESP32 dengan beep
    }
    
    if (latest.type === 'processComplete' || latest.type === 'timerComplete') {
      setToast({ message: latest.message, type: 'success' })
      playBeep()
    } else if (latest.type === 'overTemp' || latest.type === 'sensorFail' || latest.type === 'connectionLost') {
      setToast({ message: latest.message, type: 'error' })
      playBeep()
    }
  }, [alarms])

  const showToast = (message: string, type: 'success'|'info'|'error' = 'info') => {
    setToast({ message, type })
  }

  const playBeep = () => {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 800
    gain.gain.setValueAtTime(0.3, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.3)
  }

  const handleModeChange = (mode: 'manual' | 'web') => {
    if (!canChangeMode || telemetry?.mode === mode) return
    sendCommand('setMode', { mode })
  }

  const handleStart = () => {
    const target = parseFloat(targetInput)
    if (!(target >= 1 && target <= 60)) {
      showToast('Target suhu harus antara 1 - 60 °C', 'error')
      return
    }
    if (!canRunCommand) return
    
    // Gabungkan start + timer dalam 1 perintah
    const minutes = parseFloat(timerInput)
    const seconds = minutes > 0 ? Math.floor(minutes * 60) : 0
    
    if (!telemetry?.sensorOk || !sendCommand('start', {
      targetTemp: target,
      seconds: seconds,
      operatorUid: user?.uid,
      operatorEmail: user?.email,
    })) return
    
    showToast(`Memulai pemanasan ke ${target}°C${seconds > 0 ? ` dengan timer ${minutes} menit` : ' (kontinu)'}`, 'info')
  }

  const handleResume = () => {
    if (!canRunCommand) return
    if (!telemetry?.sensorOk || !sendCommand('resume')) return
    showToast('Melanjutkan proses yang dijeda', 'info')
  }

  const handleStop = () => {
    if (!canRunCommand) return
    sendCommand('stop')
  }

  const handleSetTarget = () => {
    const target = parseFloat(targetInput)
    if (!(target >= 1 && target <= 60)) {
      showToast('Target suhu harus antara 1 - 60 °C', 'error')
      return
    }
    if (!canRunCommand) return
    sendCommand('setTarget', { targetTemp: target })
  }



  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      {/* Header */}
      <header className="bg-white border-b border-black/5 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap gap-y-2 items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo size={40} showText={false} priority />
            <div>
              <h1 className="font-bold text-xl">SAGARA Dashboard</h1>
              <p className="text-xs text-black/60">Electric Furnace Control</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/history"
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-xl border border-black/10 hover:bg-black/5"
            >
              <History className="w-4 h-4" />
              Riwayat
            </Link>
            <div className="text-right hidden sm:block">
              <div className="text-sm font-medium">{user.email}</div>
              <div className="text-xs text-black/60 uppercase">{role}</div>
            </div>
            <button
              onClick={onSignOut}
              className="p-2 hover:bg-black/5 rounded-lg transition-colors"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* Page Title */}
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl lg:text-5xl font-normal font-serif tracking-normal text-neutral-900 leading-[1.15]">
              Kontrol Furnace
            </h1>
            <p className="mt-2 text-sm text-black/60 font-sans">
              Monitoring dan kendali tungku listrik pengering genteng secara real-time.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ConnectionBadge label={`ESP32 · ${esp32Online ? 'Online' : 'Tanpa data'}`} tone={esp32Online ? 'green' : 'amber'} />
            <ConnectionBadge label={`Sensor Suhu · ${!telemetry ? 'Belum diketahui' : telemetry.sensorOk ? 'OK' : 'Error'}`} tone={!telemetry ? 'amber' : telemetry.sensorOk ? 'green' : 'red'} />
            <ConnectionBadge
              label={`MQTT ${brokerConnected ? 'Connected' : brokerState === 'connecting' ? 'Connecting…' : 'Disconnected'}`}
              tone={brokerConnected ? 'green' : brokerState === 'connecting' ? 'amber' : 'red'}
              title={connectionError || undefined}
            />
          </div>
        </div>

        {!telemetry && (
          <div role="status" className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <strong>Status pemanas belum diketahui.</strong> Pemanas mungkin masih aktif.
            {' '}{brokerConnected ? 'Belum ada data terbaru dari ESP32. Periksa WiFi alat.' : 'Menunggu koneksi MQTT.'}
          </div>
        )}
        {feedback && (
          <div
            role="status"
            className={`mb-4 p-4 rounded-2xl text-sm flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-green-50 border border-green-200 text-green-700'
                : feedback.type === 'error'
                  ? 'bg-red-50 border border-red-200 text-red-600'
                  : 'bg-brand-50 border border-brand-200 text-brand-700'
            }`}
          >
            {feedback.type === 'pending' ? (
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            ) : feedback.type === 'success' ? (
              <CheckCircle className="w-5 h-5 shrink-0" />
            ) : (
              <XCircle className="w-5 h-5 shrink-0" />
            )}
            <span>{feedback.message}</span>
            {pendingCommand && (
              <span className="ml-auto text-xs opacity-70 tabular-nums">
                #{pendingCommand.id}
              </span>
            )}
          </div>
        )}

        {toast && (
          <div className={`mb-4 p-4 rounded-2xl text-sm flex items-center gap-2 ${
            toast.type === 'success' ? 'bg-green-50 border border-green-200 text-green-700' :
            toast.type === 'error' ? 'bg-red-50 border border-red-200 text-red-600' :
            'bg-brand-50 border border-brand-200 text-brand-700'
          }`}>
            {toast.type === 'error' ? <XCircle className="w-5 h-5 shrink-0" /> : <CheckCircle className="w-5 h-5 shrink-0" />}
            <span>{toast.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:grid-rows-[auto_2rem_auto]">
          <div className="flex flex-col bg-white border border-black/5 rounded-3xl p-6 sm:p-8 lg:row-span-2">
            <h2 className="text-lg font-medium">Timer Pengeringan</h2>
            <div className="flex flex-1 flex-wrap items-center justify-between gap-3 pt-5">
                <div className="text-4xl sm:text-5xl xl:text-6xl font-bold font-sans tabular-nums text-brand-600">
                  {telemetry && localTimerRemaining !== null && localTimerRemaining >= 0
                    ? formatTimerDisplay(localTimerRemaining)
                    : telemetry?.processState === 'running' && telemetry?.timerRemaining === -1
                      ? 'KONTINU'
                      : '--:--'
                  }
                </div>
              <div>
                {!telemetry ? <span>Tanpa data</span> : telemetry.processState === 'paused' ? (
                  <div className="px-4 py-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl text-sm font-medium">
                    {telemetry?.pauseReason === 'sensor'
                      ? 'Jeda — Sensor Error'
                      : 'Jeda — Menunggu Resume'}
                  </div>
                ) : telemetry?.timerWaitingForSetpoint ? (
                  <div className="px-4 py-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl text-sm font-medium">
                    Menunggu Suhu Target
                  </div>
                ) : localTimerRemaining !== null && localTimerRemaining >= 0 ? (
                  <div className="px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-sm font-medium">
                    Running
                  </div>
                ) : telemetry?.processState === 'running' && telemetry?.timerRemaining === -1 ? (
                  <div className="px-4 py-2 bg-blue-50 border border-blue-200 text-blue-700 rounded-xl text-sm font-medium">
                    Aktif Tanpa Batas Waktu
                  </div>
                ) : (
                  <div className="px-4 py-2 bg-black/5 text-black/60 rounded-xl text-sm font-medium">
                    {telemetry?.processState === 'complete' ? 'Finished' : 'Standby'}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-3 min-[480px]:grid-cols-[1.4fr_1fr] lg:col-start-2 lg:row-start-1">
            <div className="flex items-center gap-4 rounded-3xl border border-black/5 bg-white p-5">
              <div className="shrink-0 rounded-xl bg-green-50 p-3 text-green-600">
                <Gauge className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-base text-black/60">Duty Cycle SSR</h2>
                <div className="my-1 text-3xl xl:text-4xl font-bold tabular-nums">{telemetry ? `${telemetry.duty.toFixed(1)}%` : '--'}</div>
                <div className="text-xs text-black/60">{!telemetry ? 'Tanpa data' : telemetry.heaterOn ? 'Heater ON' : 'Heater OFF'}</div>
              </div>
            </div>
            <div className="grid gap-3">
              <StatusCard icon={<Gauge className="w-5 h-5" />} label="Status Proses" value={telemetry?.processState ?? '--'} status={getProcessStateStatus(telemetry?.processState)} />
              <StatusCard icon={<Power className="w-5 h-5" />} label="Heater" value={!telemetry ? '--' : telemetry.heaterOn ? 'ON' : 'OFF'} status={telemetry?.heaterOn ? 'info' : 'default'} />
            </div>
          </div>

          {/* Control Panel */}
          <div className="bg-white border border-black/5 rounded-3xl p-5 sm:p-6 lg:col-start-1 lg:row-start-3">
            <h2 className="text-3xl xl:text-4xl font-normal font-serif tracking-normal mb-4">Panel Kontrol</h2>

            <div className="space-y-4">
              {/* Mode Toggle - Segmented Control */}
              <div>
                <label className="block text-sm font-medium mb-2">Mode Operasi</label>
                <div className="flex bg-black/5 rounded-xl p-1">
                  <button
                    onClick={() => handleModeChange('manual')}
                    disabled={!canChangeMode || telemetry?.mode === 'manual'}
                    className={`flex-1 py-2.5 rounded-lg font-semibold transition-all disabled:cursor-not-allowed ${
                      telemetry?.mode === 'manual'
                        ? 'bg-white text-black shadow-sm'
                        : 'text-black/50 hover:text-black/70'
                    }`}
                  >
                    Manual
                  </button>
                  <button
                    onClick={() => handleModeChange('web')}
                    disabled={!canChangeMode || telemetry?.mode === 'web'}
                    className={`flex-1 py-2.5 rounded-lg font-semibold transition-all disabled:cursor-not-allowed ${
                      telemetry?.mode === 'web'
                        ? 'bg-white text-black shadow-sm'
                        : 'text-black/50 hover:text-black/70'
                    }`}
                  >
                    Web Control
                  </button>
                </div>
                {heatingLocked && (
                  <p className="mt-1 text-xs text-black/60">
                    Mode terkunci sampai pemanasan selesai atau dihentikan.
                  </p>
                )}
              </div>

              {/* Resume banner: shown after reboot or an automatic pause. */}
              {telemetry?.processState === 'paused' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
                  <div className="font-medium">
                    {telemetry?.pauseReason === 'sensor'
                      ? 'Proses dijeda karena sensor error.'
                      : 'Proses dipulihkan setelah reboot dan dijeda.'}
                  </div>
                  <div className="text-xs mt-1 text-amber-700">
                    {telemetry?.pauseReason === 'sensor'
                      ? 'Heater mati. Proses akan lanjut otomatis setelah sensor pulih, atau tekan Resume.'
                      : 'Heater mati. Tekan Resume untuk melanjutkan sisa timer.'}
                  </div>
                </div>
              )}

              {/* Secondary Controls */}
              <div className="pt-2 space-y-3 border-t border-black/5">
                {/* Target Temperature */}
                <div>
                  <label className="block text-xs font-medium text-black/60 mb-1.5">Target Suhu (°C)</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={targetInput}
                      onChange={(e) => setTargetInput(e.target.value)}
                      className="min-w-0 flex-1 px-3 py-2 text-sm border border-black/10 rounded-lg focus:outline-none focus:border-brand-600"
                      placeholder="55"
                    />
                    <button
                      onClick={handleSetTarget}
                      disabled={!canRunCommand}
                      className="px-4 py-2 text-sm bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-50"
                    >
                      Set
                    </button>
                  </div>
                </div>

                {/* Timer Opsional */}
                <div>
                  <label className="block text-xs font-medium text-black/60 mb-1.5">
                    Durasi Timer (Menit) — Opsional
                  </label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={timerInput}
                    onChange={(e) => {
                      timerInputTouched.current = true
                      setTimerInput(e.target.value)
                    }}
                    className="w-full px-3 py-2 text-sm border border-black/10 rounded-lg focus:outline-none focus:border-brand-600"
                    placeholder="Kosongkan untuk nyala terus"
                  />
                  <div className="text-xs text-black/50 mt-1">
                    Jika diisi, timer dimulai otomatis setelah suhu target tercapai. Nilai terakhir dipakai otomatis. Kosongkan untuk mode kontinu.
                  </div>
                </div>
              </div>

              {/* Primary Action Buttons */}
              <div className="grid min-[420px]:grid-cols-2 gap-3 pt-2">
                {telemetry?.processState === 'paused' ? (
                  <button
                    onClick={handleResume}
                    disabled={!canRunCommand || !telemetry?.sensorOk}
                    className="py-3 bg-emerald-600 text-white font-semibold rounded-xl shadow-md hover:bg-emerald-700 disabled:opacity-50 transition-all active:scale-95 flex items-center justify-center gap-2"
                  >
                    {pendingAction === 'resume' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
                    Resume
                  </button>
                ) : (
                  <button
                    onClick={handleStart}
                    disabled={!canRunCommand || !telemetry?.sensorOk || heatingLocked}
                    className="py-3 bg-emerald-600 text-white font-semibold rounded-xl shadow-md hover:bg-emerald-700 disabled:opacity-50 transition-all active:scale-95 flex items-center justify-center gap-2"
                  >
                    {pendingAction === 'start' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Power className="w-5 h-5" />}
                    Mulai Pemanasan
                  </button>
                )}
                <button
                  onClick={handleStop}
                  disabled={!canRunCommand}
                  className="py-3 bg-rose-600 text-white font-semibold rounded-xl shadow-md hover:bg-rose-700 disabled:opacity-50 transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  {pendingAction === 'stop' ? <Loader2 className="w-5 h-5 animate-spin" /> : <PowerOff className="w-5 h-5" />}
                  Stop / Emergency
                </button>
              </div>
            </div>
          </div>

          {/* Real-Time Temperature Chart */}
          <div className="flex flex-col min-w-0 bg-white border border-black/5 rounded-3xl p-5 sm:p-6 lg:col-start-2 lg:row-start-2 lg:row-span-2">
            <h2 className="text-3xl xl:text-4xl font-normal font-serif tracking-normal mb-5">Grafik Suhu Real-Time</h2>
            
            <div className="flex flex-1 flex-col gap-6">
              {/* Current Values */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-black/60 mb-1">Suhu Aktual</div>
                  <div className="text-3xl sm:text-5xl font-bold font-sans tabular-nums text-[#FF4D00]">
                    {telemetry?.sensorOk ? `${telemetry.temp.toFixed(1)}°C` : '--'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-black/60 mb-1">Target Suhu</div>
                  <div className="text-3xl sm:text-5xl font-bold font-sans tabular-nums text-brand-600">
                    {telemetry ? `${telemetry.targetTemp.toFixed(1)}°C` : '--'}
                  </div>
                </div>
              </div>

              {/* Chart */}
              <TempChart 
                userId={user.uid}
                currentTemp={telemetry?.sensorOk ? telemetry.temp : null}
                sampleTime={telemetry?.timestamp}
                targetTemp={telemetry?.targetTemp || 0}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ConnectionBadge({ label, tone, title }: { label: string; tone: 'green' | 'red' | 'amber'; title?: string }) {
  const colors = {
    green: 'border-green-200 bg-green-50 text-green-700',
    red: 'border-red-200 bg-red-50 text-red-700',
    amber: 'border-amber-200 bg-amber-50 text-amber-700',
  }
  return (
    <span title={title} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${colors[tone]}`}>
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
      {label}
    </span>
  )
}

function StatusCard({ icon, label, value, status }: any) {
  const colors: Record<string, string> = {
    success: 'border-green-200 bg-green-50 text-green-700',
    error: 'border-red-200 bg-red-50 text-red-700',
    info: 'border-brand-200 bg-brand-50 text-brand-700',
    default: 'border-black/5 bg-white text-black/60'
  }

  return (
    <div className={`border rounded-2xl p-4 ${colors[status] || colors.default}`}>
      <div className="flex items-center gap-3">
        {icon}
        <div>
          <div className="text-xs opacity-80">{label}</div>
          <div className="font-bold capitalize">{value}</div>
        </div>
      </div>
    </div>
  )
}

function MetricCard({ icon, label, value, color }: any) {
  const colors: Record<string, string> = {
    thermal: 'text-brand-600 bg-brand-50',
    blue: 'text-brand-700 bg-brand-100',
    green: 'text-green-600 bg-green-50'
  }

  return (
    <div className="bg-white border border-black/5 rounded-3xl p-6">
      <div className={`inline-flex p-3 rounded-xl mb-4 ${colors[color] || colors.thermal}`}>
        {icon}
      </div>
      <div className="text-sm text-black/60 mb-1">{label}</div>
      <div className="text-3xl font-bold font-sans tabular-nums">{value}</div>
    </div>
  )
}

function getProcessStateStatus(state?: string) {
  if (state === 'running') return 'info'
  if (state === 'paused') return 'info'
  if (state === 'error') return 'error'
  if (state === 'complete') return 'success'
  return 'default'
}

const windowMs = 30 * 60_000
type ChartPoint = { time: number; temp: number }

function TempChart({ userId, currentTemp, targetTemp, sampleTime }: { userId: string; currentTemp: number | null; targetTemp: number; sampleTime?: number }) {
  const [history, setHistory] = useState<ChartPoint[]>([])
  const [now, setNow] = useState(Date.now)
  const storageKey = `sagara:chart:${userId}`
  const samples = useRef<ChartPoint[]>([])

  useEffect(() => {
    const time = Date.now()
    samples.current = []
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || '[]')
      if (Array.isArray(saved)) samples.current = saved.filter(p =>
        Number.isFinite(p?.temp) && Number.isFinite(p.time) && p.time >= time - windowMs && p.time <= time)
    } catch { /* Grafik tetap berjalan jika penyimpanan tab tidak tersedia. */ }
    setHistory(samples.current)
  }, [storageKey])

  useEffect(() => {
    if (currentTemp === null) return
    const time = Date.now()
    setNow(time)
    samples.current = [...samples.current.filter(p => p.time >= time - windowMs), { time, temp: currentTemp }]
    setHistory(samples.current)
    try { sessionStorage.setItem(storageKey, JSON.stringify(samples.current)) }
    catch { /* Gunakan data dalam memori saja. */ }
  }, [currentTemp, sampleTime, storageKey])

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  const visible = history.filter(point => point.time >= now - windowMs)
  const temperatures = visible.map(point => point.temp)
  const width = 400
  const height = 245
  const padding = { top: 20, right: 20, bottom: 30, left: 40 }
  const chartWidth = width - padding.left - padding.right
  const chartHeight = height - padding.top - padding.bottom

  const minTemp = Math.min(20, ...temperatures, targetTemp > 0 ? targetTemp : 20)
  const maxTemp = Math.max(...temperatures, targetTemp, 85) + 5

  const xScale = (time: number) => padding.left + ((time - now + windowMs) / windowMs) * chartWidth
  const yScale = (temp: number) => {
    const normalized = (temp - minTemp) / (maxTemp - minTemp)
    return padding.top + chartHeight - normalized * chartHeight
  }

  // Jangan tarik garis melintasi periode tanpa telemetri.
  const segments: ChartPoint[][] = []
  visible.forEach((point, i) => {
    if (!i || point.time - visible[i - 1].time > 12_000) segments.push([])
    segments[segments.length - 1].push(point)
  })
  const latest = visible[visible.length - 1]

  const targetY = yScale(targetTemp)

  return (
    <div className="flex flex-1 items-center w-full overflow-hidden">
      <svg role="img" aria-label="Grafik suhu dalam 30 menit terakhir" viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        <defs>
          <linearGradient id="tempGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FF4D00" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#FF4D00" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        {/* Grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((fraction, i) => {
          const y = padding.top + chartHeight * fraction
          return (
            <line
              key={i}
              x1={padding.left}
              y1={y}
              x2={padding.left + chartWidth}
              y2={y}
              stroke="#e5e5e5"
              strokeWidth="1"
            />
          )
        })}

        {/* Target line */}
        {targetTemp > 0 && <line
          x1={padding.left}
          y1={targetY}
          x2={padding.left + chartWidth}
          y2={targetY}
          stroke="#17466F"
          strokeWidth="2"
          strokeDasharray="4 4"
          opacity="0.6"
        />}

        {segments.map(points => {
          const line = 'M' + points.map(p => `${xScale(p.time)},${yScale(p.temp)}`).join(' L')
          const bottom = padding.top + chartHeight
          const area = `${line} L${xScale(points[points.length - 1].time)},${bottom} L${xScale(points[0].time)},${bottom} Z`
          return <g key={points[0].time}>
            <path d={area} fill="url(#tempGradient)" />
            <path d={line} fill="none" stroke="#FF4D00" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        })}

        {/* Current point */}
        {latest && (
          <circle
            cx={xScale(latest.time)}
            cy={yScale(latest.temp)}
            r="4"
            fill="#FF4D00"
            stroke="white"
            strokeWidth="2"
          />
        )}

        {/* Y-axis labels */}
        <text x={padding.left - 8} y={padding.top} textAnchor="end" fontSize="10" fill="#666">
          {maxTemp.toFixed(0)}°
        </text>
        <text x={padding.left - 8} y={padding.top + chartHeight} textAnchor="end" fontSize="10" fill="#666">
          {minTemp.toFixed(0)}°
        </text>

        {[30, 20, 10, 0].map(minutes => (
          <text key={minutes} x={xScale(now - minutes * 60_000)} y={height - 7}
            textAnchor={minutes === 0 ? 'end' : 'middle'} fontSize="12" fill="#555">
            {minutes ? `−${minutes} mnt` : 'Sekarang'}
          </text>
        ))}
      </svg>
    </div>
  )
}

function formatTimer(seconds: number) {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}m ${secs}s`
}

function formatTimerDisplay(seconds: number) {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hrs > 0) {
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

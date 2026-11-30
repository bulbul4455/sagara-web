'use client'

import { useAuth } from '@/hooks/useAuth'
import { useFurnaceMqtt } from '@/hooks/useFurnaceMqtt'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { 
  Power, PowerOff, Gauge, Play,
  CheckCircle, XCircle, Loader2, History,
  LogOut, Wifi, WifiOff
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
  const [lastTimerSync, setLastTimerSync] = useState<number>(0)

  // Jangan timpa input timer yang sedang diedit user.
  const timerInputTouched = useRef(false)

  const webMode = telemetry?.mode === 'web'
  const pendingAction = pendingCommand?.action
  const canRunCommand = canControl && webMode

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
    if (!telemetry) return
    
    // Jika timer aktif atau menunggu setpoint, tampilkan countdown
    if (telemetry.timerRemaining > 0) {
      setLocalTimerRemaining(telemetry.timerRemaining)
      setLastTimerSync(Date.now())
    } else {
      setLocalTimerRemaining(null)
    }
  }, [telemetry?.timerRemaining, telemetry?.timerWaitingForSetpoint])
  
  // Interpolasi lokal timer per 1 detik (smooth countdown)
  // Hanya interpolasi jika timer aktif (tidak sedang menunggu setpoint)
  useEffect(() => {
    if (localTimerRemaining === null || localTimerRemaining <= 0) return
    if (telemetry?.timerWaitingForSetpoint) return // jangan countdown saat menunggu
    if (telemetry?.processState === 'paused') return // timer dibekukan saat jeda
    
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
    if (!canControl || telemetry?.mode === mode) return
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
    
    sendCommand('start', { 
      targetTemp: target,
      seconds: seconds,
      operatorUid: user?.uid,
      operatorEmail: user?.email,
    })
    
    // Optimistic UI update untuk feedback instan
    setLocalTimerRemaining(seconds > 0 ? seconds : null)
    showToast(`Memulai pemanasan ke ${target}°C${seconds > 0 ? ` dengan timer ${minutes} menit` : ' (kontinu)'}`, 'info')
  }

  const handleResume = () => {
    if (!canRunCommand) return
    sendCommand('resume')
    showToast('Melanjutkan proses yang dijeda', 'info')
  }

  const handleStop = () => {
    if (!canRunCommand) return
    sendCommand('stop')
    
    // Optimistic UI update
    setLocalTimerRemaining(null)
    showToast('Proses dihentikan', 'info')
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
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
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

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Page Title */}
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-normal font-serif tracking-normal text-neutral-900 leading-[1.15]">
              Kontrol Furnace
            </h1>
            <p className="mt-2 text-sm text-black/60 font-sans">
              Monitoring dan kendali tungku listrik pengering genteng secara real-time.
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium ${
              brokerConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : brokerState === 'connecting'
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'bg-red-50 border-red-200 text-red-600'
            }`}
            title={connectionError || undefined}
          >
            <span className={`w-2 h-2 rounded-full ${
              brokerConnected ? 'bg-emerald-500' : brokerState === 'connecting' ? 'bg-amber-500' : 'bg-red-500'
            }`} />
            MQTT {brokerConnected ? 'Connected' : brokerState === 'connecting' ? 'Connecting…' : 'Disconnected'}
          </div>
        </div>

        {/* Status Bar */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <StatusCard
            icon={esp32Online ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            label="Koneksi ESP32"
            value={esp32Online ? 'Online' : 'Offline'}
            status={esp32Online ? 'success' : 'error'}
          />
          <StatusCard
            icon={<CheckCircle className="w-5 h-5" />}
            label="Sensor Suhu"
            value={telemetry?.sensorOk ? 'OK' : 'Error'}
            status={telemetry?.sensorOk ? 'success' : 'error'}
          />
          <StatusCard
            icon={<Power className="w-5 h-5" />}
            label="Heater"
            value={telemetry?.heaterOn ? 'ON' : 'OFF'}
            status={telemetry?.heaterOn ? 'info' : 'default'}
          />
          <StatusCard
            icon={<Power className="w-5 h-5" />}
            label="Mode"
            value={telemetry?.mode === 'web' ? 'Web' : 'Manual'}
            status={telemetry?.mode === 'web' ? 'info' : 'default'}
          />
          <StatusCard
            icon={<Gauge className="w-5 h-5" />}
            label="Status Proses"
            value={telemetry?.processState || 'idle'}
            status={getProcessStateStatus(telemetry?.processState)}
          />
        </div>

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

        {/* Main Metrics Grid: Timer (dominant) + Duty Cycle */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Timer - Lebih lebar & dominan */}
          <div className="lg:col-span-2 bg-white border border-black/5 rounded-3xl p-8">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <div className="text-sm text-black/60 mb-2">Timer Pengeringan</div>
                <div className="text-5xl md:text-6xl font-bold font-sans tabular-nums text-brand-600">
                  {localTimerRemaining !== null && localTimerRemaining >= 0
                    ? formatTimerDisplay(localTimerRemaining)
                    : telemetry?.processState === 'running' && telemetry?.timerRemaining === -1
                      ? 'KONTINU'
                      : '--:--'
                  }
                </div>
              </div>
              <div>
                {telemetry?.processState === 'paused' ? (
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
                    Menghitung Mundur
                  </div>
                ) : telemetry?.processState === 'running' && telemetry?.timerRemaining === -1 ? (
                  <div className="px-4 py-2 bg-blue-50 border border-blue-200 text-blue-700 rounded-xl text-sm font-medium">
                    Aktif Tanpa Batas Waktu
                  </div>
                ) : (
                  <div className="px-4 py-2 bg-black/5 text-black/60 rounded-xl text-sm font-medium">
                    Standby
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Duty Cycle - Lebih ramping */}
          <div className="lg:col-span-1 bg-white border border-black/5 rounded-3xl p-6">
            <div className="inline-flex p-3 rounded-xl mb-4 text-green-600 bg-green-50">
              <Gauge className="w-8 h-8" />
            </div>
            <div className="text-sm text-black/60 mb-1">Duty Cycle SSR</div>
            <div className="text-3xl font-bold font-sans tabular-nums">{telemetry?.duty?.toFixed(1) || '0.0'}%</div>
            <div className="text-xs text-black/60 mt-2">
              {telemetry?.heaterOn ? 'Heater ON' : 'Heater OFF'}
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Control Panel */}
          <div className="bg-white border border-black/5 rounded-3xl p-6">
            <h2 className="text-2xl font-normal font-serif tracking-normal mb-6">Panel Kontrol</h2>

            <div className="space-y-4">
              {/* Mode Toggle - Segmented Control */}
              <div>
                <label className="block text-sm font-medium mb-2">Mode Operasi</label>
                <div className="flex bg-black/5 rounded-xl p-1">
                  <button
                    onClick={() => handleModeChange('manual')}
                    disabled={!canControl || telemetry?.mode === 'manual'}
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
                    disabled={!canControl || telemetry?.mode === 'web'}
                    className={`flex-1 py-2.5 rounded-lg font-semibold transition-all disabled:cursor-not-allowed ${
                      telemetry?.mode === 'web'
                        ? 'bg-white text-black shadow-sm'
                        : 'text-black/50 hover:text-black/70'
                    }`}
                  >
                    Web Control
                  </button>
                </div>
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

              {/* Primary Action Buttons */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                {telemetry?.processState === 'paused' ? (
                  <button
                    onClick={handleResume}
                    disabled={!canRunCommand}
                    className="py-3 bg-emerald-600 text-white font-semibold rounded-xl shadow-md hover:bg-emerald-700 disabled:opacity-50 transition-all active:scale-95 flex items-center justify-center gap-2"
                  >
                    {pendingAction === 'resume' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
                    Resume
                  </button>
                ) : (
                  <button
                    onClick={handleStart}
                    disabled={!canRunCommand || telemetry?.processState === 'running'}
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
                      className="flex-1 px-3 py-2 text-sm border border-black/10 rounded-lg focus:outline-none focus:border-brand-600"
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
            </div>
          </div>

          {/* Real-Time Temperature Chart */}
          <div className="bg-white border border-black/5 rounded-3xl p-6">
            <h2 className="text-2xl font-normal font-serif tracking-normal mb-6">Grafik Suhu Real-Time</h2>
            
            <div className="space-y-4">
              {/* Current Values */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-black/60 mb-1">Suhu Aktual</div>
                  <div className="text-3xl font-bold font-sans tabular-nums text-[#FF4D00]">
                    {telemetry?.sensorOk ? `${telemetry.temp.toFixed(1)}°C` : '--'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-black/60 mb-1">Target Suhu</div>
                  <div className="text-3xl font-bold font-sans tabular-nums text-brand-600">
                    {telemetry?.targetTemp?.toFixed(1) || '0.0'}°C
                  </div>
                </div>
              </div>

              {/* Chart */}
              <TempChart 
                currentTemp={telemetry?.sensorOk ? (telemetry?.temp ?? 0) : 0}
                targetTemp={telemetry?.targetTemp || 0}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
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

function TempChart({ currentTemp, targetTemp }: { currentTemp: number; targetTemp: number }) {
  const [history, setHistory] = useState<number[]>([])
  const maxPoints = 60

  useEffect(() => {
    setHistory(prev => {
      const newHistory = [...prev, currentTemp]
      return newHistory.slice(-maxPoints)
    })
  }, [currentTemp])

  if (history.length === 0) return null

  const width = 400
  const height = 200
  const padding = { top: 20, right: 20, bottom: 30, left: 40 }
  const chartWidth = width - padding.left - padding.right
  const chartHeight = height - padding.top - padding.bottom

  const minTemp = Math.max(20, Math.min(...history, targetTemp) - 5)
  const maxTemp = Math.max(...history, targetTemp, 85) + 5

  const xScale = (i: number) => padding.left + (i / (maxPoints - 1)) * chartWidth
  const yScale = (temp: number) => {
    const normalized = (temp - minTemp) / (maxTemp - minTemp)
    return padding.top + chartHeight - normalized * chartHeight
  }

  const pathData = history
    .map((temp, i) => {
      const x = xScale(i)
      const y = yScale(temp)
      return i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`
    })
    .join(' ')

  const areaData = history.length > 0 
    ? `${pathData} L ${xScale(history.length - 1)} ${padding.top + chartHeight} L ${padding.left} ${padding.top + chartHeight} Z`
    : ''

  const targetY = yScale(targetTemp)

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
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
        <line
          x1={padding.left}
          y1={targetY}
          x2={padding.left + chartWidth}
          y2={targetY}
          stroke="#17466F"
          strokeWidth="2"
          strokeDasharray="4 4"
          opacity="0.6"
        />

        {/* Area fill */}
        {areaData && (
          <path
            d={areaData}
            fill="url(#tempGradient)"
          />
        )}

        {/* Line */}
        <path
          d={pathData}
          fill="none"
          stroke="#FF4D00"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Current point */}
        {history.length > 0 && (
          <circle
            cx={xScale(history.length - 1)}
            cy={yScale(history[history.length - 1])}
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

        {/* X-axis label */}
        <text x={width / 2} y={height - 5} textAnchor="middle" fontSize="10" fill="#666">
          Waktu (60 detik terakhir)
        </text>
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

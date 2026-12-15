'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Alarm, CommandAck, Telemetry } from '@/types/telemetry'
import { isLiveSample, TELEMETRY_TIMEOUT_MS } from '@/types/telemetry'

// ---------------------------------------------------------------------------
// Topic convention (shared with furnace_esp32.ino)
// ---------------------------------------------------------------------------
export const TOPICS = {
  command: 'furnace/command',
  ack: 'furnace/command/ack',
  telemetry: 'furnace/telemetry',
  status: 'furnace/status',
  alarm: 'furnace/alarm',
  heartbeat: 'furnace/heartbeat',
} as const

export type CommandAction =
  | 'setMode'
  | 'start'
  | 'resume'
  | 'stop'
  | 'setTarget'
  | 'startTimer'
  | 'stopTimer'

export interface PendingCommand {
  id: number
  action: CommandAction
}

interface QueuedCommand extends PendingCommand {
  payload: string
}

export interface CommandFeedback {
  type: 'pending' | 'success' | 'error'
  message: string
}

export type BrokerState = 'connecting' | 'connected' | 'disconnected'

const MQTT_CDN = 'https://unpkg.com/mqtt/dist/mqtt.min.js'

// Mosquitto lokal (lihat docs/MQTT_LOCAL_SETUP.md): listener WebSocket di 9001.
//
// MIXED CONTENT: `ws://` hanya bisa dipakai kalau dashboard di-serve lewat
// `http://` (mis. dev http://localhost:3000). Kalau nanti di-deploy via HTTPS,
// browser akan memblokir `ws://` sehingga harus memakai `wss://` (butuh TLS
// atau reverse proxy di depan Mosquitto).
const MQTT_URL =
  process.env.NEXT_PUBLIC_MQTT_WS_URL || 'ws://192.168.100.102:9001'
const COMMAND_TIMEOUT_MS = 10_000

// Minimal shape of the mqtt.js browser client that we actually use.
interface MqttClientLike {
  connected: boolean
  on(event: string, cb: (...args: any[]) => void): void
  subscribe(
    topic: string | string[],
    opts?: { qos?: number },
    cb?: (err?: Error) => void
  ): void
  publish(
    topic: string,
    message: string,
    opts?: { qos?: number },
    cb?: (err?: Error) => void
  ): void
  end(force?: boolean): void
}

declare global {
  interface Window {
    mqtt?: {
      connect: (url: string, opts?: Record<string, unknown>) => MqttClientLike
    }
  }
}

// Load mqtt.js from the CDN exactly once, no matter how many components mount.
let mqttScriptPromise: Promise<void> | null = null

function loadMqttScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('MQTT is only available in the browser'))
  }
  if (window.mqtt) return Promise.resolve()
  if (mqttScriptPromise) return mqttScriptPromise

  mqttScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-mqtt-js]'
    )
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load mqtt.js from CDN')),
        { once: true }
      )
      return
    }

    const script = document.createElement('script')
    script.src = MQTT_CDN
    script.async = true
    script.dataset.mqttJs = 'true'
    script.onload = () => resolve()
    script.onerror = () => {
      mqttScriptPromise = null
      reject(new Error('Failed to load mqtt.js from CDN'))
    }
    document.head.appendChild(script)
  })

  return mqttScriptPromise
}

function actionLabel(action: CommandAction): string {
  switch (action) {
    case 'setMode':
      return 'Ganti mode'
    case 'start':
      return 'Mulai pemanasan'
    case 'resume':
      return 'Lanjutkan proses'
    case 'stop':
      return 'Stop heater'
    case 'setTarget':
      return 'Set target suhu'
    case 'startTimer':
      return 'Mulai timer'
    case 'stopTimer':
      return 'Batalkan timer'
    default:
      return action
  }
}

/**
 * Direct browser <-> MQTT broker connection.
 *
 * The browser is both publisher and subscriber: there is no REST/backend in
 * the control path. One persistent WebSocket connection is kept open for the
 * lifetime of the page, and every incoming message updates React state
 * immediately (event-driven, no polling).
 */
export function useFurnaceMqtt() {
  const [brokerState, setBrokerState] = useState<BrokerState>('connecting')
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null)
  const esp32Online = telemetry !== null && brokerState === 'connected'
  const liveUntil = useRef(0)
  const [alarms, setAlarms] = useState<Alarm[]>([])
  const [pendingCommand, setPendingCommandState] = useState<PendingCommand | null>(null)
  const [feedback, setFeedback] = useState<CommandFeedback | null>(null)
  const [lastAck, setLastAck] = useState<CommandAck | null>(null)
  const [awaitingStartTelemetry, setAwaitingStartTelemetry] = useState(false)
  const [connectionError, setConnectionError] = useState<string | null>(null)

  const clientRef = useRef<MqttClientLike | null>(null)
  const pendingRef = useRef<PendingCommand | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const heartbeatIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const commandCounterRef = useRef(0)

  // Commands waiting to be published. Only one command is in flight at a time;
  // the next one is sent after the previous command's ACK or timeout. This is
  // what makes `start` followed by `startTimer` (100 ms later) both arrive.
  const queueRef = useRef<QueuedCommand[]>([])
  const pumpRef = useRef<() => void>(() => {})

  const setPendingCommand = useCallback((pending: PendingCommand | null) => {
    pendingRef.current = pending
    setPendingCommandState(pending)
  }, [])

  // Publish the next queued command if nothing is currently in flight.
  const pumpQueue = useCallback(() => {
    if (pendingRef.current) return

    const client = clientRef.current
    if (!client?.connected) return
    if (Date.now() >= liveUntil.current) {
      queueRef.current = []
      return
    }

    const next = queueRef.current.shift()
    if (!next) return

    setPendingCommand({ id: next.id, action: next.action })
    setFeedback({
      type: 'pending',
      message: `Mengirim "${actionLabel(next.action)}"...`,
    })

    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null
      if (pendingRef.current?.id !== next.id) return
      setPendingCommand(null)
      setFeedback({
        type: 'error',
        message: `Command timeout - no response from ESP32 (${actionLabel(next.action)})`,
      })
      // A timeout must not block the rest of the queue.
      pumpQueue()
    }, COMMAND_TIMEOUT_MS)

    client.publish(
      TOPICS.command,
      next.payload,
      { qos: 1 },
      (err?: Error) => {
        if (!err || pendingRef.current?.id !== next.id) return
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current)
          timeoutRef.current = null
        }
        setPendingCommand(null)
        setFeedback({
          type: 'error',
          message: `Gagal mengirim perintah: ${err.message}`,
        })
        pumpQueue()
      }
    )
  }, [setPendingCommand])

  // Keep the ref pointing at the latest pump function so the MQTT message
  // handler (created once) can trigger the queue without stale closures.
  useEffect(() => {
    pumpRef.current = pumpQueue
  }, [pumpQueue])

  // -------------------------------------------------------------------------
  // Persistent connection: connect once, keep it alive forever.
  // -------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false
    let expiry: ReturnType<typeof setTimeout>
    function clearSample() {
      clearTimeout(expiry)
      liveUntil.current = 0
      queueRef.current = []
      setTelemetry(null)
      setAwaitingStartTelemetry(false)
    }
    function checkOnWake() {
      if (Date.now() >= liveUntil.current) clearSample()
    }
    document.addEventListener('visibilitychange', checkOnWake)

    const connect = async () => {
      try {
        await loadMqttScript()
      } catch (err) {
        if (cancelled) return
        setBrokerState('disconnected')
        setConnectionError(
          err instanceof Error ? err.message : 'Gagal memuat mqtt.js'
        )
        return
      }

      if (cancelled || !window.mqtt || clientRef.current) return

      const client = window.mqtt.connect(MQTT_URL, {
        clientId: `sagara-web-${Math.random().toString(16).slice(2, 10)}`,
        username: process.env.NEXT_PUBLIC_MQTT_USERNAME || undefined,
        password: process.env.NEXT_PUBLIC_MQTT_PASSWORD || undefined,
        clean: true,
        keepalive: 30,
        reconnectPeriod: 2000,
        connectTimeout: 10_000,
        protocolVersion: 4,
      })

      clientRef.current = client

      client.on('connect', () => {
        if (cancelled) return
        setBrokerState('connected')
        setConnectionError(null)
        client.subscribe(
          [
            TOPICS.telemetry,
            TOPICS.status,
            TOPICS.ack,
            TOPICS.alarm,
          ],
          { qos: 1 }
        )
      })

      // Heartbeat publishing: every 10 seconds when connected and ESP32 is online
      heartbeatIntervalRef.current = setInterval(() => {
        const client = clientRef.current
        if (client?.connected && Date.now() < liveUntil.current) {
          client.publish(
            TOPICS.heartbeat,
            JSON.stringify({ timestamp: Date.now(), source: 'dashboard' }),
            { qos: 0 }  // Fire-and-forget, low overhead
          )
        }
      }, 10000)  // Every 10 seconds

      client.on('reconnect', () => {
        if (!cancelled) setBrokerState('connecting')
      })

      client.on('close', () => {
        if (cancelled) return
        clearSample()
        setBrokerState('disconnected')
      })

      client.on('offline', () => {
        if (cancelled) return
        clearSample()
        setBrokerState('disconnected')
      })

      client.on('error', (err: Error) => {
        if (cancelled) return
        setConnectionError(err?.message || 'MQTT connection error')
      })

      client.on('message', (topic: string, payload: Uint8Array, packet?: { retain?: boolean }) => {
        if (cancelled) return

        let data: any
        try {
          data = JSON.parse(payload.toString())
        } catch {
          console.warn('Ignoring non-JSON MQTT payload on', topic)
          return
        }

        if (topic === TOPICS.telemetry) {
          if (packet?.retain || !client.connected || !isLiveSample(data)) return
          clearTimeout(expiry)
          liveUntil.current = Date.now() + TELEMETRY_TIMEOUT_MS
          expiry = setTimeout(clearSample, TELEMETRY_TIMEOUT_MS)
          setTelemetry(data)
          setAwaitingStartTelemetry(false)
          return
        }

        if (topic === TOPICS.status) {
          // A retained online flag can outlive a power or WiFi outage.
          if (data?.online === false) clearSample()
          return
        }

        if (topic === TOPICS.alarm) {
          setAlarms((prev) => [data as Alarm, ...prev].slice(0, 20))
          return
        }

        if (topic === TOPICS.ack) {
          const ack = data as CommandAck
          const pending = pendingRef.current

          // Only the ACK for the command we are currently waiting for counts.
          if (!pending || Number(ack.commandId) !== pending.id) return

          if (timeoutRef.current) {
            clearTimeout(timeoutRef.current)
            timeoutRef.current = null
          }

          setPendingCommand(null)
          setLastAck(ack)

          if (ack.success) {
            // The ESP32 acknowledges Start before publishing its new job state.
            if (pending.action === 'start') setAwaitingStartTelemetry(true)
            setFeedback({
              type: 'success',
              message: `Perintah "${actionLabel(pending.action)}" berhasil dikonfirmasi ESP32.`,
            })
          } else {
            setFeedback({
              type: 'error',
              message: ack.error || 'Perintah ditolak oleh ESP32.',
            })
          }

          // Send the next queued command (e.g. `startTimer` after `start`).
          pumpRef.current()
        }
      })
    }

    connect()

    return () => {
      cancelled = true
      clearTimeout(expiry)
      document.removeEventListener('visibilitychange', checkOnWake)
      liveUntil.current = 0
      queueRef.current = []
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current)
        heartbeatIntervalRef.current = null
      }
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
      clientRef.current?.end(true)
      clientRef.current = null
    }
  }, [setPendingCommand])

  // -------------------------------------------------------------------------
  // Command / ACK flow
  // -------------------------------------------------------------------------
  const sendCommand = useCallback(
    (action: CommandAction, params: Record<string, unknown> = {}): boolean => {
      const client = clientRef.current

      if (!client?.connected) {
        setFeedback({
          type: 'error',
          message: 'MQTT belum terhubung ke broker. Perintah tidak dikirim.',
        })
        return false
      }

      if (Date.now() >= liveUntil.current) {
        setFeedback({ type: 'error', message: 'Data ESP32 belum tersedia. Perintah tidak dikirim.' })
        return false
      }

      // Ignore exact duplicate actions that are already in flight/queued
      // (e.g. a double click), but still let a *different* action queue behind
      // the current one (start -> startTimer).
      if (
        pendingRef.current?.action === action ||
        queueRef.current.some((queued) => queued.action === action)
      ) {
        return false
      }

      const commandId = ++commandCounterRef.current
      const payload = {
        commandId,
        action,
        timestamp: Date.now(),
        ...params,
      }

      // Enqueue instead of rejecting while another command is in flight.
      // `pumpQueue` publishes immediately when the link is idle, otherwise the
      // command waits for the current ACK/timeout.
      queueRef.current.push({
        id: commandId,
        action,
        payload: JSON.stringify(payload),
      })
      pumpRef.current()

      return true
    },
    []
  )

  const clearFeedback = useCallback(() => setFeedback(null), [])

  return {
    // connection
    brokerState,
    brokerConnected: brokerState === 'connected',
    connectionError,
    // device state (pushed by the ESP32)
    esp32Online,
    telemetry,
    alarms,
    // command state
    pendingCommand,
    feedback,
    lastAck,
    awaitingStartTelemetry,
    sendCommand,
    clearFeedback,
    // derived guard
    canControl:
      esp32Online && brokerState === 'connected' && pendingCommand === null,
  }
}

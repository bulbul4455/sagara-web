import { NextResponse } from 'next/server'
import { isLiveSample, TELEMETRY_TIMEOUT_MS } from '@/types/telemetry'

// Public read-only endpoint: exposes live telemetry without authentication.
// Uses server-side MQTT connection to avoid leaking broker credentials.
// ponytail: SSE for streaming updates, add when >10 concurrent users

export const dynamic = 'force-dynamic'
const MQTT_URL = `mqtt://${process.env.MQTT_BROKER || '127.0.0.1'}:${process.env.MQTT_PORT || 1883}`

let cachedTelemetry: any = null
let lastUpdate = 0

// Singleton MQTT client (server-side, no credentials exposed)
let mqttClient: any = null
let mqttLib: any = null

async function ensureMqttClient() {
  if (mqttClient) return mqttClient

  if (!mqttLib) {
    mqttLib = await import('mqtt')
  }

  if (mqttClient) return mqttClient

  mqttClient = mqttLib.connect(MQTT_URL, {
    clientId: `sagara-public-${Math.random().toString(16).slice(2, 10)}`,
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD,
    clean: true,
    keepalive: 30,
    reconnectPeriod: 5000,
  })

  mqttClient.on('connect', () => {
    mqttClient.subscribe('furnace/telemetry', { qos: 1 })
    mqttClient.subscribe('furnace/status', { qos: 1 })
  })

  const clearSample = () => { cachedTelemetry = null }
  mqttClient.on('close', clearSample)
  mqttClient.on('error', clearSample)
  mqttClient.on('message', (topic: string, payload: Buffer, packet: { retain: boolean }) => {
    try {
      const data = JSON.parse(payload.toString())
      if (topic === 'furnace/status' && data?.online === false) clearSample()
      if (topic === 'furnace/telemetry' && !packet.retain && isLiveSample(data)) {
        cachedTelemetry = data
        lastUpdate = Date.now()
      }
    } catch {}
  })

  return mqttClient
}

export async function GET() {
  try {
    await ensureMqttClient()

    // Return cached telemetry (updated via MQTT subscription)
    if (!mqttClient.connected || !cachedTelemetry || Date.now() - lastUpdate >= TELEMETRY_TIMEOUT_MS) {
      return NextResponse.json(
        { error: 'No recent telemetry data available' },
        { status: 503 }
      )
    }

    return NextResponse.json({
      temp: cachedTelemetry.temp,
      targetTemp: cachedTelemetry.targetTemp,
      heaterOn: cachedTelemetry.heaterOn,
      sensorOk: cachedTelemetry.sensorOk,
      mode: cachedTelemetry.mode,
      processState: cachedTelemetry.processState,
      duty: cachedTelemetry.duty,
      timestamp: cachedTelemetry.timestamp,
    })
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch telemetry' },
      { status: 500 }
    )
  }
}

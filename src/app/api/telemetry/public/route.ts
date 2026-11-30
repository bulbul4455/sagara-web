import { NextResponse } from 'next/server'

// Public read-only endpoint: exposes live telemetry without authentication.
// Uses server-side MQTT connection to avoid leaking broker credentials.
// ponytail: SSE for streaming updates, add when >10 concurrent users

const MQTT_URL = process.env.NEXT_PUBLIC_MQTT_WS_URL || 'ws://192.168.100.102:9001'

let cachedTelemetry: any = null
let lastUpdate = 0

// Singleton MQTT client (server-side, no credentials exposed)
let mqttClient: any = null
let mqttLib: any = null

async function ensureMqttClient() {
  if (mqttClient?.connected) return mqttClient

  if (!mqttLib) {
    mqttLib = await import('mqtt')
  }

  if (mqttClient) {
    mqttClient.end(true)
  }

  mqttClient = mqttLib.connect(MQTT_URL, {
    clientId: `sagara-public-${Math.random().toString(16).slice(2, 10)}`,
    clean: true,
    keepalive: 30,
    reconnectPeriod: 5000,
  })

  mqttClient.on('connect', () => {
    mqttClient.subscribe('furnace/telemetry', { qos: 1 })
    mqttClient.subscribe('furnace/status', { qos: 1 })
  })

  mqttClient.on('message', (topic: string, payload: Buffer) => {
    try {
      const data = JSON.parse(payload.toString())
      if (topic === 'furnace/telemetry') {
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
    if (!cachedTelemetry || Date.now() - lastUpdate > 10_000) {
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

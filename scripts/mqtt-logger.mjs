#!/usr/bin/env node
/**
 * SAGARA MQTT -> SQLite history logger.
 *
 * Subscribes to `furnace/job/complete`, stores one summary row per drying
 * session, then publishes `furnace/job/ack` so the ESP32 can clear its
 * pending NVS log entry.
 *
 * Run on the Armbian box:
 *   node --env-file=.env scripts/mqtt-logger.mjs
 *
 * The script is intentionally stateless: if SQLite or the network is down,
 * the ESP32 keeps the event in NVS and republishes it later. Duplicate
 * events are ignored by the UNIQUE(job_id) constraint.
 */
import fs from 'node:fs'
import path from 'node:path'
import mqtt from 'mqtt'
import Database from 'better-sqlite3'
import { completionPush } from './completion-push.mjs'

const TOPIC_JOB_COMPLETE = 'furnace/job/complete'
const TOPIC_JOB_ACK = 'furnace/job/ack'
const MAX_EVENT_BYTES = 64 * 1024
const MAX_EVENT_TEXT_BYTES = 1024

const dbPath = process.env.SQLITE_PATH || path.join(process.cwd(), 'data', 'furnace.db')
const schemaPath = path.join(process.cwd(), 'data', 'schema.sql')

fs.mkdirSync(path.dirname(dbPath), { recursive: true })

const db = new Database(dbPath)
db.exec(fs.readFileSync(schemaPath, 'utf8'))

const insertSession = db.prepare(`
  INSERT INTO drying_sessions (
    job_id,
    device_id,
    started_at,
    finished_at,
    target_temp,
    temp_min,
    temp_max,
    temp_avg,
    timer_duration_sec,
    drying_duration_sec,
    total_duration_sec,
    completion_reason,
    status,
    operator_uid,
    operator_email,
    firmware_version,
    created_at
  ) VALUES (
    @job_id,
    @device_id,
    @started_at,
    @finished_at,
    @target_temp,
    @temp_min,
    @temp_max,
    @temp_avg,
    @timer_duration_sec,
    @drying_duration_sec,
    @total_duration_sec,
    @completion_reason,
    @status,
    @operator_uid,
    @operator_email,
    @firmware_version,
    @created_at
  )
  ON CONFLICT(job_id) DO NOTHING
`)

const push = completionPush(db)
const storeSession = db.transaction((row, event) => {
  const result = insertSession.run(row)
  if (result.changes) push.enqueue(row, event)
  return result
})

function toInt(value, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.trunc(n) : fallback
}

function toNumberOrNull(value) {
  if (value === undefined || value === null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function toStringOrNull(value, field) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || Buffer.byteLength(value) > MAX_EVENT_TEXT_BYTES || value.includes('\0')) {
    throw new Error(`invalid ${field}`)
  }
  const s = value.trim()
  return s.length > 0 ? s : null
}

function normalizeEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    throw new Error('invalid job event')
  }
  const jobId = toStringOrNull(event.jobId, 'jobId')
  if (!jobId) throw new Error('missing jobId')

  const targetTemp = toNumberOrNull(event.targetTemp)
  if (targetTemp === null) throw new Error('missing targetTemp')

  const completionReason = toStringOrNull(event.completionReason, 'completionReason') || 'timerComplete'
  const status = toStringOrNull(event.status, 'status') || 'success'

  const now = Math.floor(Date.now() / 1000)
  const finishedAt = toInt(event.finishedAt, 0) || now
  const totalDurationSec = Math.max(0, toInt(event.totalDurationSec, 0))
  const startedAt = toInt(event.startedAt, 0) || Math.max(0, finishedAt - totalDurationSec)

  return {
    job_id: jobId,
    device_id: toStringOrNull(event.deviceId, 'deviceId') || 'unknown',
    started_at: startedAt,
    finished_at: finishedAt,
    target_temp: targetTemp,
    temp_min: toNumberOrNull(event.tempMin),
    temp_max: toNumberOrNull(event.tempMax),
    temp_avg: toNumberOrNull(event.tempAvg),
    timer_duration_sec: Math.max(0, toInt(event.timerDurationSec, 0)),
    drying_duration_sec: Math.max(0, toInt(event.dryingDurationSec, 0)),
    total_duration_sec: totalDurationSec,
    completion_reason: completionReason,
    status,
    operator_uid: toStringOrNull(event.operatorUid, 'operatorUid'),
    operator_email: toStringOrNull(event.operatorEmail, 'operatorEmail'),
    firmware_version: toStringOrNull(event.firmware, 'firmware'),
    created_at: now,
  }
}

const brokerUrl = process.env.MQTT_BROKER || '127.0.0.1'
const brokerPort = Number(process.env.MQTT_PORT || 1883)
const baseClientId = process.env.MQTT_CLIENT_ID || 'sagara-server-bridge'
const clientId = `${baseClientId}-logger`

const options = {
  clientId,
  clean: true,
  keepalive: 30,
  reconnectPeriod: 5000,
  connectTimeout: 10000,
  protocolVersion: 4,
}

if (process.env.MQTT_USERNAME) options.username = process.env.MQTT_USERNAME
if (process.env.MQTT_PASSWORD) options.password = process.env.MQTT_PASSWORD

const client = mqtt.connect(`mqtt://${brokerUrl}:${brokerPort}`, options)

client.on('connect', () => {
  console.log(`[logger] connected to mqtt://${brokerUrl}:${brokerPort} as ${clientId}`)
  client.subscribe(TOPIC_JOB_COMPLETE, { qos: 1 }, (err) => {
    if (err) {
      console.error('[logger] subscribe failed:', err.message)
      return
    }
    console.log(`[logger] subscribed to ${TOPIC_JOB_COMPLETE}`)
  })
})

client.on('reconnect', () => console.log('[logger] reconnecting...'))
client.on('offline', () => console.warn('[logger] mqtt offline'))
client.on('error', (err) => console.error('[logger] mqtt error:', err.message))

client.on('message', (topic, payload) => {
  if (topic !== TOPIC_JOB_COMPLETE) return
  if (payload.length > MAX_EVENT_BYTES) {
    console.error('[logger] ignoring oversized job event')
    return
  }

  let event
  try {
    event = JSON.parse(payload.toString())
  } catch (err) {
    console.error('[logger] ignoring non-JSON payload:', err.message)
    return
  }

  try {
    const row = normalizeEvent(event)
    const result = storeSession(row, event)

    if (result.changes > 0) {
      console.log(
        `[logger] stored ${row.job_id} status=${row.status} reason=${row.completion_reason}`
      )
    } else {
      console.log(`[logger] duplicate ignored ${row.job_id}`)
    }

    // ACK only after the row is safely stored. The ESP32 clears its NVS
    // pending entry when it receives this ACK.
    client.publish(
      TOPIC_JOB_ACK,
      JSON.stringify({ jobId: row.job_id, ok: true }),
      { qos: 1 },
      (err) => {
        if (err) console.error('[logger] ack publish failed:', err.message)
      }
    )
  } catch (err) {
    // Do not ACK: the ESP32 will retry. This covers DB lock/disk errors too.
    console.error('[logger] failed to store event:', err.message)
  }
})

function shutdown(signal) {
  push.close()
  console.log(`[logger] ${signal} received, closing...`)
  client.end(false, {}, () => {
    db.close()
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))

export type ProcessState =
  | 'idle'
  | 'running'
  | 'paused'
  | 'complete'
  | 'stopped'
  | 'error'

export type PauseReason = 'none' | 'sensor' | 'reboot'

export interface Telemetry {
  temp: number
  targetTemp: number
  heaterOn: boolean
  sensorOk: boolean
  mode: 'manual' | 'web'
  processState: ProcessState
  duty: number
  timerRemaining: number // -1 if inactive
  timerWaitingForSetpoint: boolean // true when timer set but waiting for temp to reach target
  timerDuration: number // last timer duration in seconds, 0 if none
  jobId: string // stable id for the current/last job
  jobActive: boolean // true between start and completion
  pauseReason: PauseReason
  timestamp: number
}

// Firmware sends a sample every 3 s. Its timestamp is uptime, not wall time.
export const TELEMETRY_TIMEOUT_MS = 12_000

export function isLiveSample(data: any): data is Telemetry {
  return typeof data?.sensorOk === 'boolean' &&
    (!data.sensorOk || (Number.isFinite(data.temp) && data.temp !== -999)) &&
    Number.isFinite(data.targetTemp) && Number.isFinite(data.duty) &&
    typeof data.heaterOn === 'boolean' && Number.isFinite(data.timestamp) &&
    (data.mode === 'manual' || data.mode === 'web') &&
    ['idle', 'running', 'paused', 'complete', 'stopped', 'error'].includes(data.processState)
}

export interface DeviceStatus {
  online: boolean
}

export interface Alarm {
  type: 'overTemp' | 'sensorFail' | 'connectionLost' | 'processComplete' | 'timerComplete'
  message: string
  timestamp: number
}

export interface CommandAck {
  commandId: number
  success: boolean
  error?: string
  timestamp: number
}

export type UserRole = 'admin' | 'operator' | null

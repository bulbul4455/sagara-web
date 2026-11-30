export type DryingStatus =
  | 'success'
  | 'stopped'
  | 'error'
  | 'timeout'
  | 'interrupted'

export type CompletionReason =
  | 'timerComplete'
  | 'manualStop'
  | 'overTemp'
  | 'sensorError'
  | 'processTimeout'
  | 'powerLoss'
  | 'jobReplaced'
  | 'connectionLost'

export interface DryingSession {
  id: number
  job_id: string
  device_id: string
  started_at: number | null
  finished_at: number | null
  target_temp: number
  temp_min: number | null
  temp_max: number | null
  temp_avg: number | null
  timer_duration_sec: number
  drying_duration_sec: number
  total_duration_sec: number
  completion_reason: CompletionReason | string
  status: DryingStatus | string
  operator_uid: string | null
  operator_email: string | null
  firmware_version: string | null
  created_at: number
}

export interface HistoryResponse {
  data: DryingSession[]
  total: number
  limit: number
  offset: number
}

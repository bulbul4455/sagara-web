import { cert, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'

export function completionPush(db) {
  const enqueue = db.prepare(`INSERT OR IGNORE INTO completion_push(job_id, token, uid)
    SELECT ?, token, uid FROM mobile_tokens WHERE uid=?`)
  const remove = db.prepare('DELETE FROM completion_push WHERE job_id=? AND token=?')
  const next = db.prepare(`SELECT p.*, s.device_id FROM completion_push p
    JOIN drying_sessions s ON s.job_id=p.job_id WHERE retry_at <= unixepoch() ORDER BY retry_at LIMIT 1`)
  let messaging
  let busy = false
  async function drain() {
    if (busy) return
    busy = true
    try {
      for (let n = 0; n < 30; n++) {
        const row = next.get()
        if (!row) break
        const { job_id, device_id, uid, token } = row
        if (!db.prepare('SELECT 1 FROM mobile_tokens WHERE token=? AND uid=?').get(token, uid)) {
          remove.run(job_id, token)
          continue
        }
        try {
          messaging ??= getMessaging(initializeApp({ credential: cert({
            projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
            clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n'),
          }) }))
          await messaging.send({ token,
            notification: { title: 'Pemanggangan selesai', body: `Sesi ${device_id} sudah selesai. Ketuk untuk melihat riwayat.` },
            data: { jobId: job_id, uid }, android: { priority: 'high', notification: { tag: job_id } },
          })
          remove.run(job_id, token)
        } catch (error) {
          if (error.code === 'messaging/registration-token-not-registered' || error.code === 'messaging/invalid-registration-token') {
            db.prepare('DELETE FROM mobile_tokens WHERE uid=? AND token=?').run(uid, token)
            remove.run(job_id, token)
          } else {
            db.prepare('UPDATE completion_push SET retry_at=unixepoch()+60 WHERE job_id=? AND token=?').run(job_id, token)
            console.error('[push] Pengiriman tertunda:', error.code || error.name)
          }
        }
      }
    } finally { busy = false }
  }
  const worker = setInterval(() => drain().catch(error => console.error('[push]', error.message)), 5000)
  return { enqueue: (row, event) => {
    if (row.operator_uid && event.status === 'success' && event.completionReason === 'timerComplete') {
      enqueue.run(row.job_id, row.operator_uid)
    }
  }, close: () => clearInterval(worker) }
}

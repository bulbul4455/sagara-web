# 📋 Changelog Audit & Penyelarasan Web-ESP32 (2026)

Tanggal: 23 November 2026

## 🎯 Tujuan Audit

Menyelaraskan aplikasi web Next.js dengan firmware ESP32 `furnace_esp32.ino` terbaru, memastikan kontrak MQTT konsisten, dan meningkatkan UX dashboard dengan feedback instan.

---

## ✅ Perubahan Firmware ESP32 (`furnace_esp32.ino`)

### 1. **Unified Timer dalam Perintah `start`**

**Lokasi:** `handleCommand()` → `strcmp(action, "start") == 0`

**Perubahan:**
```cpp
long sec = doc["seconds"] | 0;

// Gabungkan timer opsional dalam perintah start
if (sec > 0) {
  mulaiTimer((unsigned long)sec * 1000UL);
}
```

**Alasan:**
- Dashboard sekarang mengirim **1 perintah** `start` dengan parameter `seconds` opsional
- Menghilangkan delay 100ms antara `start` dan `startTimer`
- Lebih atomic dan reliable

---

### 2. **Kirim Durasi Timer Saat Menunggu Setpoint**

**Lokasi:** `publishTelemetry()` → field `timerRemaining`

**Sebelum:**
```cpp
if (timerAktif) {
  doc["timerRemaining"] = sisa_detik;
} else {
  doc["timerRemaining"] = -1;
}
```

**Sesudah:**
```cpp
if (timerAktif) {
  doc["timerRemaining"] = sisa_detik;
} else if (timerMenungguSetpoint) {
  // Kirim durasi penuh (bukan -1) agar web bisa menampilkan angka
  doc["timerRemaining"] = timerDurasi / 1000UL;
} else {
  doc["timerRemaining"] = -1;
}
```

**Alasan:**
- Dashboard perlu menampilkan durasi timer meskipun masih menunggu suhu target
- Sebelumnya menampilkan `--:--` yang misleading
- Sekarang menampilkan durasi lengkap dengan badge **"Menunggu Suhu Target"**

---

### 3. **Instant Telemetry Feedback**

**Lokasi:** `handleCommand()` → akhir fungsi

**Perubahan:**
```cpp
if (mqtt.connected()) mqtt.publish(TOPIC_COMMAND_ACK, out.c_str());

// Instant feedback: kirim telemetri segera setelah command diproses
publishTelemetry();
```

**Alasan:**
- Perpindahan mode/status langsung terlihat di dashboard
- Tidak perlu menunggu siklus telemetri 3 detik
- UX lebih responsif dan real-time

---

## ✅ Perubahan Type Definitions (`src/types/telemetry.ts`)

**Tambahan Field:**
```typescript
export interface Telemetry {
  // ... field lain
  timerWaitingForSetpoint: boolean // true when timer set but waiting for temp
}
```

**Alasan:**
- Dashboard perlu menampilkan badge berbeda untuk status "menunggu setpoint"
- Memisahkan state timer aktif (`timerAktif`) vs menunggu (`timerMenungguSetpoint`)

---

## ✅ Perubahan Dashboard (`src/app/dashboard/page.tsx`)

### 1. **Unified Timer Input**

**Sebelum:**
- Input timer terpisah dari tombol "Mulai Pemanasan"
- Mengirim 2 command (`start` + `startTimer`) dengan delay 100ms
- Rentan race condition

**Sesudah:**
```typescript
const handleStart = () => {
  const target = parseFloat(targetInput)
  const minutes = parseFloat(timerInput)
  const seconds = minutes > 0 ? Math.floor(minutes * 60) : 0
  
  sendCommand('start', { 
    targetTemp: target,
    seconds: seconds 
  })
  
  // Optimistic UI update
  setLocalTimerRemaining(seconds > 0 ? seconds : null)
  showToast(`Memulai pemanasan ke ${target}°C${seconds > 0 ? ` dengan timer ${minutes} menit` : ' (kontinu)'}`, 'info')
}
```

**Benefit:**
- Atomic command (1 perintah)
- Optimistic UI update untuk feedback instan
- Jika timer dikosongkan → mode kontinu (nyala terus hingga Stop)

---

### 2. **Desain Asimetris Timer (Dominant) & Duty Cycle**

**Grid Layout:**
```tsx
<div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
  {/* Timer - lg:col-span-2 (Lebar & Dominan) */}
  <div className="lg:col-span-2">
    <div className="text-5xl md:text-6xl font-bold">
      {formatTimerDisplay(localTimerRemaining)}
    </div>
    {/* Badge Status Dinamis */}
  </div>
  
  {/* Duty Cycle - lg:col-span-1 (Ramping) */}
  <div className="lg:col-span-1">
    <div className="text-3xl font-bold">{duty}%</div>
  </div>
</div>
```

**Badge Status Dinamis:**
- 🟡 **"Menunggu Suhu Target"** → `timerWaitingForSetpoint === true`
- 🟢 **"Menghitung Mundur"** → `timerRemaining > 0 && !timerWaitingForSetpoint`
- 🔵 **"Aktif Tanpa Batas Waktu"** → `processState === 'running' && timerRemaining === -1`
- ⚪ **"Standby"** → idle/stopped/complete

**Tampilan Timer:**
- Saat menunggu setpoint: durasi penuh ditampilkan (tidak countdown)
- Saat counting down: interpolasi lokal per 1 detik (smooth)
- Mode kontinu: tampilkan **"KONTINU"** besar

---

### 3. **Validasi Suhu Maksimal 60°C**

**Sebelum:**
```typescript
if (!(target >= 1 && target <= 70)) {
  showToast('Target suhu harus antara 1 - 70 °C', 'error')
}
```

**Sesudah:**
```typescript
if (!(target >= 1 && target <= 60)) {
  showToast('Target suhu harus antara 1 - 60 °C', 'error')
}
```

**Alasan:**
- Selaras dengan firmware `MAX_SETPOINT_TEMP = 60.0`
- Warning di 65°C, cutoff di 70°C (tidak boleh user set di atas 60°C)

---

### 4. **Interpolasi Timer Lokal dengan Guard**

**Sebelum:**
```typescript
useEffect(() => {
  if (localTimerRemaining === null || localTimerRemaining <= 0) return
  
  const interval = setInterval(() => {
    setLocalTimerRemaining(prev => prev ? prev - 1 : null)
  }, 1000)
  
  return () => clearInterval(interval)
}, [localTimerRemaining])
```

**Sesudah:**
```typescript
useEffect(() => {
  if (localTimerRemaining === null || localTimerRemaining <= 0) return
  if (telemetry?.timerWaitingForSetpoint) return // ⚠️ JANGAN countdown saat menunggu
  
  const interval = setInterval(() => {
    setLocalTimerRemaining(prev => prev ? prev - 1 : null)
  }, 1000)
  
  return () => clearInterval(interval)
}, [localTimerRemaining, telemetry?.timerWaitingForSetpoint])
```

**Alasan:**
- Timer tidak berkurang saat masih menunggu suhu target
- Angka tetap ditampilkan (durasi penuh) hingga setpoint tercapai

---

## ✅ Perubahan Landing Page (`src/app/page.tsx`)

**Minor Update:**
```typescript
const processText = 
  !telemetry ? 'MEMUAT...' :
  telemetry.processState === 'running' ? 'BERJALAN' :
  telemetry.processState === 'idle' ? 'STANDBY' : 
  telemetry.processState === 'complete' ? 'SELESAI' :
  telemetry.processState === 'stopped' ? 'DIHENTIKAN' :
  telemetry.processState === 'error' ? 'ERROR' :
  telemetry.processState.toUpperCase()
```

**Alasan:**
- Menambahkan status tambahan untuk `complete`, `stopped`, `error`
- Lebih informatif dari sebelumnya

---

## 📊 Ringkasan Kontrak MQTT (Firmware ↔ Web)

### Topik MQTT:
- ✅ `furnace/telemetry` (ESP32 → Web, QoS 1, 3 detik)
- ✅ `furnace/command` (Web → ESP32, QoS 1)
- ✅ `furnace/command/ack` (ESP32 → Web, QoS 1)
- ✅ `furnace/status` (ESP32 → Web, retained, QoS 1)
- ✅ `furnace/alarm` (ESP32 → Web, QoS 1)
- ✅ `furnace/heartbeat` (Web → ESP32, QoS 0, 10 detik)

### Payload `start` Command:
```json
{
  "commandId": 123,
  "action": "start",
  "targetTemp": 55.0,
  "seconds": 3600,  // ← BARU: 0 untuk kontinu, >0 untuk timer otomatis
  "timestamp": 1732377600000
}
```

### Payload Telemetry:
```json
{
  "temp": 32.5,
  "targetTemp": 55.0,
  "heaterOn": true,
  "sensorOk": true,
  "mode": "web",
  "processState": "running",
  "duty": 85.3,
  "timerWaitingForSetpoint": true,  // ← BARU
  "timerRemaining": 3600,           // ← Sekarang kirim durasi penuh saat waiting
  "timestamp": 1732377600000
}
```

---

## 🔐 Safety & Limits (Firmware)

| Parameter | Nilai |
|-----------|-------|
| `MAX_SETPOINT_TEMP` | 60.0°C |
| `TEMP_WARNING` | 65.0°C (beep 3s) |
| `SUHU_CUTOFF` | 70.0°C (emergency) |
| `WEB_HEARTBEAT_TIMEOUT` | 30 detik |
| `MQTT_LOST_GRACE_MS` | 15 detik |
| `PROCESS_MAX_TIME` | 2 jam (auto-complete) |

---

## 🧪 Testing Checklist

- [ ] Upload firmware `furnace_esp32.ino` ke ESP32
- [ ] Verifikasi ESP32 connect ke broker `192.168.100.102:1883`
- [ ] Test dashboard: set suhu 55°C + timer 60 menit → tekan "Mulai Pemanasan"
- [ ] Badge harus tampil **"Menunggu Suhu Target"** dengan angka 60:00 (tidak countdown)
- [ ] Simulasi suhu mencapai 55°C → badge berubah **"Menghitung Mundur"**, countdown mulai
- [ ] Test mode kontinu: kosongkan timer → tekan "Mulai Pemanasan"
- [ ] Dashboard harus tampil **"KONTINU"** dengan badge **"Aktif Tanpa Batas Waktu"**
- [ ] Test validasi: coba input 70°C → error **"Target suhu harus antara 1 - 60 °C"**
- [ ] Test alarm: lepas sensor DS18B20 → alarm `sensorFail` muncul di dashboard
- [ ] Test heartbeat: tutup browser → tunggu 30 detik → ESP32 masuk `ERROR_STATE`
- [ ] Landing page `/` harus tampilkan status real-time dari `/api/telemetry/public`

---

## 📝 Catatan Implementasi

### Kenapa 1 Command `start` dengan `seconds` Opsional?

**Sebelumnya:**
```typescript
sendCommand('start', { targetTemp: 55 })
setTimeout(() => {
  sendCommand('startTimer', { seconds: 3600 })
}, 100)
```

**Masalah:**
- Race condition: `startTimer` bisa datang sebelum ESP32 proses `start`
- 2 ACK yang perlu dihandle
- Delay 100ms tidak deterministik

**Solusi Sekarang:**
```typescript
sendCommand('start', { targetTemp: 55, seconds: 3600 })
```

**Benefit:**
- Atomic (1 perintah)
- 1 ACK
- Lebih reliable dan maintainable

---

### Kenapa Interpolasi Timer di Browser?

ESP32 mengirim telemetri tiap **3 detik**. Jika countdown hanya update tiap 3 detik, UX akan loncat-loncat (poor).

**Solusi:**
1. ESP32 kirim `timerRemaining` tiap 3 detik
2. Browser **sinkronisasi** saat menerima update baru
3. Browser **interpolasi lokal** per 1 detik untuk smooth countdown
4. Jika ESP32 delay/disconnect, browser tetap countdown (dengan risk drift kecil)
5. Saat telemetri baru datang, re-sync otomatis

**Guard `timerWaitingForSetpoint`:**
- Saat menunggu setpoint, angka timer **tidak berkurang**
- Badge amber **"Menunggu Suhu Target"**
- Setelah setpoint tercapai, ESP32 set `timerWaitingForSetpoint = false`
- Dashboard mulai countdown lokal

---

## 🚀 Next Steps (Opsional)

1. **SSE untuk Landing Page:**
   - Upgrade `/api/telemetry/public` dari polling 3s ke Server-Sent Events
   - Benefit: real-time tanpa overhead polling

2. **Persistent Logs:**
   - Simpan alarm history ke Firebase Firestore
   - Dashboard history chart 24 jam terakhir

3. **Mobile App:**
   - React Native wrapper dengan push notifications
   - Alert langsung di HP saat `overTemp` atau `timerComplete`

4. **Multi-Furnace Support:**
   - Topic pattern: `furnace/<furnace_id>/telemetry`
   - Dashboard dropdown untuk switch antar furnace

---

**🎉 Audit Selesai**

Semua perubahan sudah diterapkan. Firmware dan web sekarang fully synchronized dengan kontrak MQTT yang konsisten, UX lebih responsif, dan safety limits sesuai spesifikasi.

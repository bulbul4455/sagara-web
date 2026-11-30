# 🧪 Panduan Testing Setelah Audit 2026

## 🎯 Pre-requisites

1. ✅ Upload firmware `furnace_esp32.ino` terbaru ke ESP32
2. ✅ Mosquitto broker running di `192.168.100.102:1883`
3. ✅ Dashboard Next.js running (`npm run dev`)
4. ✅ ESP32 terhubung ke WiFi "SAGARA"

---

## 📋 Test Scenarios

### Test 1: Mode Kontinu (Tanpa Timer)

**Steps:**
1. Buka dashboard `http://localhost:3000/dashboard`
2. Pastikan mode **Web Control** aktif
3. Set **Target Suhu**: `55`
4. **Kosongkan** field **Durasi Timer**
5. Klik **"Mulai Pemanasan"**

**Expected Result:**
- ✅ Kartu timer menampilkan: **"KONTINU"** (besar)
- ✅ Badge: **"Aktif Tanpa Batas Waktu"** (biru)
- ✅ Heater ON, duty cycle mulai naik
- ✅ Proses berjalan hingga tombol **Stop** ditekan

---

### Test 2: Timer dengan Waiting Setpoint

**Steps:**
1. Set **Target Suhu**: `55`
2. Set **Durasi Timer**: `10` (menit)
3. **Pastikan suhu aktual < 55°C** (mis. 30°C)
4. Klik **"Mulai Pemanasan"**

**Expected Result:**
- ✅ Kartu timer menampilkan: **"10:00"** (tidak berkurang)
- ✅ Badge: **"Menunggu Suhu Target"** (amber/kuning)
- ✅ Heater ON, duty cycle tinggi (pemanasan)
- ✅ Saat suhu mencapai 55°C:
  - Badge berubah → **"Menghitung Mundur"** (hijau)
  - Timer mulai countdown: `09:59`, `09:58`, ...
  - Beep 5 detik (notification setpoint tercapai)

---

### Test 3: Timer Complete

**Steps:**
1. Lanjutkan dari Test 2 (timer counting down)
2. Tunggu hingga timer mencapai `00:00`

**Expected Result:**
- ✅ Beep 5 detik (notification timer selesai)
- ✅ Toast: **"Drying timer finished"** (hijau/success)
- ✅ Heater OFF, mode otomatis switch ke **Manual**
- ✅ processState: **"complete"**

---

### Test 4: Validasi Batas Suhu

**Steps:**
1. Set **Target Suhu**: `70` (di atas maksimum)
2. Klik **"Mulai Pemanasan"**

**Expected Result:**
- ❌ Error toast: **"Target suhu harus antara 1 - 60 °C"**
- ❌ Perintah tidak dikirim ke ESP32

---

### Test 5: Alarm Overtemp

**Simulasi:**
```arduino
// Tambahkan di Serial Monitor ESP32:
// Set suhu tinggi secara manual untuk testing
65.5
```

**Expected Result:**
- ✅ Beep 3 detik (warning)
- ✅ Toast alarm: **"Temperature >= 65C"** (merah/error)
- ✅ Heater tetap ON (belum cutoff)

**Lanjutkan ke 70°C:**
```arduino
70.5
```

**Expected Result:**
- ✅ **EMERGENCY CUT-OFF**
- ✅ Heater OFF paksa
- ✅ processState: **"error"**
- ✅ Toast: **"EMERGENCY: Temperature >= 70C"**

---

### Test 6: Heartbeat Timeout

**Steps:**
1. Mulai pemanasan (mode Web Control, running)
2. **Tutup browser** atau **disconnect WiFi dari PC**
3. Tunggu **35 detik** (lebih dari 30s timeout)

**Expected Result (di Serial Monitor ESP32):**
```
>> MQTT lost -> heater OFF (grace period, state tetap RUNNING)
>> MQTT lost > grace -> ERROR_STATE
```

**Reconnect:**
4. Buka browser kembali / reconnect WiFi

**Expected Result:**
- ✅ ESP32 auto-reconnect MQTT
- ✅ Alarm: **"MQTT connection lost (grace exceeded)"** muncul di dashboard
- ✅ Heater tetap OFF (manual restart diperlukan)

---

### Test 7: Stop Emergency

**Steps:**
1. Mulai pemanasan (dengan/tanpa timer)
2. Klik **"Stop / Emergency"**

**Expected Result:**
- ✅ Toast: **"Proses dihentikan"**
- ✅ Heater OFF
- ✅ Timer direset (jika ada)
- ✅ processState: **"stopped"**
- ✅ Kartu timer: `--:--` dengan badge **"Standby"**

---

### Test 8: Landing Page Real-Time

**Steps:**
1. Buka landing page: `http://localhost:3000`
2. Mulai pemanasan dari dashboard (tab lain)

**Expected Result (di Hero Section Landing Page):**
- ✅ **Suhu Aktual**: update tiap 3 detik
- ✅ **Status SSR**: berubah `NONAKTIF` → `AKTIF`
- ✅ **Proses**: berubah `STANDBY` → `BERJALAN`
- ✅ **Duty Cycle**: tampil persentase real-time

---

### Test 9: Mode Switch (Manual ↔ Web)

**Steps:**
1. Mode **Manual** (default cold boot)
2. Klik **Web Control** di segmented control

**Expected Result:**
- ✅ Relay ESP32 switch: `HIGH` → `LOW` (relay ON)
- ✅ processState: **"running"**
- ✅ Dashboard enable semua kontrol

**Switch kembali ke Manual:**
3. Klik **Manual**

**Expected Result:**
- ✅ Relay: `LOW` → `HIGH` (relay OFF)
- ✅ Heater OFF
- ✅ processState: **"idle"**
- ✅ Dashboard disable semua kontrol (kecuali mode toggle)

---

### Test 10: Instant Telemetry Feedback

**Setup:**
1. Buka Serial Monitor ESP32
2. Dashboard di mode Web Control

**Steps:**
1. Ubah target suhu di dashboard: `50` → klik **Set**
2. **JANGAN TUNGGU** 3 detik

**Expected Result:**
- ✅ Dashboard update target **langsung** (< 500ms)
- ✅ Serial Monitor ESP32:
  ```
  >> Set suhu diubah: 50.0 C
  Mode: WEB | Relay: ON | Temp: 32.5C | Set: 50.0C | Duty: 87.5%
  ```
  (output `publishTelemetry()` langsung muncul setelah ACK)

---

## 🔍 Debugging Tips

### ESP32 tidak connect ke MQTT

**Cek:**
```bash
# Windows PowerShell
Test-NetConnection -ComputerName 192.168.100.102 -Port 1883
```

**Expected:**
```
TcpTestSucceeded : True
```

**Jika gagal:**
- Pastikan Mosquitto running: `mosquitto -c mosquitto.conf -v`
- Cek firewall Windows (allow port 1883)

---

### Dashboard tidak update timer

**Cek:**
1. Browser console: `F12` → tab **Console**
2. Lihat MQTT messages:
   ```javascript
   // Paste di console:
   localStorage.debug = 'mqtt*'
   location.reload()
   ```

**Expected:**
- Messages `furnace/telemetry` tampil tiap 3 detik
- Field `timerRemaining` dan `timerWaitingForSetpoint` ada

---

### Timer loncat/tidak smooth

**Root Cause:**
- Interpolasi lokal di browser tidak jalan

**Fix:**
1. Periksa `useEffect` di `dashboard/page.tsx`:
   ```typescript
   useEffect(() => {
     if (telemetry?.timerWaitingForSetpoint) return // ← PENTING
     // ... setInterval countdown
   }, [localTimerRemaining, telemetry?.timerWaitingForSetpoint])
   ```

2. Pastikan dependency `telemetry?.timerWaitingForSetpoint` ada

---

### Heater tidak mati saat browser ditutup

**Root Cause:**
- Heartbeat tidak terkirim atau timeout belum tercapai

**Cek:**
1. Serial Monitor ESP32: cari output `>> MQTT lost`
2. Pastikan `WEB_HEARTBEAT_TIMEOUT = 30000` (30s)
3. Dashboard kirim heartbeat tiap 10s ke `furnace/heartbeat`

**Debug:**
```cpp
// Tambahkan di loop() ESP32 (temporary):
if (currentMode == MODE_WEB && processState == RUNNING) {
  Serial.print("Last MQTT: ");
  Serial.print((millis() - lastMqttTime) / 1000);
  Serial.println("s ago");
}
```

---

## ✅ Success Criteria

| Test | Status |
|------|--------|
| Mode kontinu (tanpa timer) | ☐ |
| Timer waiting setpoint | ☐ |
| Timer complete beep | ☐ |
| Validasi batas 60°C | ☐ |
| Alarm overtemp 65°C | ☐ |
| Emergency cutoff 70°C | ☐ |
| Heartbeat timeout 30s | ☐ |
| Stop emergency | ☐ |
| Landing page real-time | ☐ |
| Mode switch Manual/Web | ☐ |
| Instant telemetry feedback | ☐ |

**Target:** 11/11 ✅

---

## 📸 Screenshots

### Timer - Menunggu Suhu Target
![Menunggu Setpoint](docs/screenshots/timer-waiting.png)

### Timer - Menghitung Mundur
![Countdown](docs/screenshots/timer-countdown.png)

### Mode Kontinu
![Kontinu](docs/screenshots/mode-kontinu.png)

---

**Happy Testing! 🚀**

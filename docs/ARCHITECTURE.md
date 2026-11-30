# 🏗️ Arsitektur Sistem - Furnace IoT

## 📡 Diagram Komunikasi MQTT

```
┌─────────────────────────────────────────────────────────────────┐
│                     Mosquitto Broker                            │
│                  192.168.100.102:1883                           │
│                                                                 │
│  Topics (QoS):                                                  │
│  • furnace/telemetry (1)        ← ESP32 publishes tiap 3s      │
│  • furnace/command (1)          ← Dashboard publishes           │
│  • furnace/command/ack (1)      ← ESP32 ACK response           │
│  • furnace/status (1, retained) ← ESP32 online/offline         │
│  • furnace/alarm (1)            ← ESP32 publishes emergency    │
│  • furnace/heartbeat (0)        ← Dashboard publishes tiap 10s │
└─────────────────────────────────────────────────────────────────┘
            ▲                                      ▲
            │                                      │
            │ WebSocket (ws://:9001)               │ TCP (1883)
            │                                      │
  ┌─────────┴──────────┐              ┌───────────┴──────────┐
  │   Dashboard        │              │   ESP32 Firmware     │
  │   Next.js 14       │              │   furnace_esp32.ino  │
  │                    │              │                      │
  │ • useFurnaceMqtt() │              │ • DS18B20 sensor     │
  │ • Persistent conn  │              │ • SSR PWM control    │
  │ • Heartbeat 10s    │              │ • Safety logic       │
  │ • ACK tracking     │              │ • Timer mgmt         │
  │ • Local countdown  │              │ • Buzzer LEDC        │
  └────────────────────┘              └──────────────────────┘
            │                                      │
            │                                      │
            ▼                                      ▼
  ┌────────────────────┐              ┌──────────────────────┐
  │  Landing Page      │              │  Physical Hardware   │
  │  (Public API)      │              │                      │
  │                    │              │ • Relay (Mode)       │
  │ /api/telemetry/    │              │ • SSR-40DA (Heater)  │
  │   public (polling) │              │ • DS18B20 (Temp)     │
  │                    │              │ • Buzzer (Alert)     │
  └────────────────────┘              └──────────────────────┘
```

---

## 🔄 Alur Timer - State Machine

```
┌─────────────────────────────────────────────────────────────────┐
│                       START COMMAND                             │
│          { targetTemp: 55, seconds: 600 }                       │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       ▼
         ┌─────────────────────────┐
         │ timerMenungguSetpoint   │  ◄─── Suhu belum mencapai target
         │ = true                  │       Timer belum mulai countdown
         │                         │       Dashboard: Badge AMBER
         │ timerRemaining = 600s   │       "Menunggu Suhu Target"
         └────────┬────────────────┘
                  │
                  │ ◄── currentTemp >= targetTemp (setpoint tercapai)
                  │     🔔 Beep 5 detik
                  │
                  ▼
         ┌─────────────────────────┐
         │ timerAktif = true       │  ◄─── Countdown dimulai
         │ timerMenungguSetpoint   │       Dashboard: Badge HIJAU
         │ = false                 │       "Menghitung Mundur"
         │                         │
         │ timerMulai = millis()   │       Browser interpolasi lokal
         │ timerRemaining = 599..0 │       per 1 detik (smooth)
         └────────┬────────────────┘
                  │
                  │ ◄── timerRemaining == 0 (selesai)
                  │     🔔 Beep 5 detik
                  │     Alarm: "Drying timer finished"
                  │
                  ▼
         ┌─────────────────────────┐
         │ timerAktif = false      │  ◄─── Mode switch ke MANUAL
         │ processState = COMPLETE │       Heater OFF
         │ switchMode(MANUAL)      │       Dashboard: Badge PUTIH
         │                         │       "Standby"
         └─────────────────────────┘
```

---

## 🎛️ Alur Kontrol Dashboard → ESP32

### Scenario 1: Mode Kontinu (Tanpa Timer)

```
Dashboard                           ESP32
─────────                          ─────────

1. User input:
   targetTemp: 55
   timerInput: (kosong)
      │
      │  MQTT: furnace/command
      ├───────────────────────►  handleCommand()
      │  { action: "start",        • targetTemp = 55
      │    targetTemp: 55,          • seconds = 0 (tidak set timer)
      │    seconds: 0 }             • processState = RUNNING
      │                             • publishTelemetry() instant
      │
      │  ◄───────────────────── MQTT: furnace/command/ack
      │  { success: true }          { success: true }
      │
      │  ◄───────────────────── MQTT: furnace/telemetry (instant)
         { timerRemaining: -1,      { temp: 32.5, duty: 85.3,
           processState: "running" }  timerRemaining: -1 }

2. Dashboard UI update:
   • Kartu Timer: "KONTINU"
   • Badge: "Aktif Tanpa Batas Waktu" (BIRU)
   • Heater status: ON

3. Proses berjalan hingga:
   • User klik Stop
   • Alarm safety (overtemp/sensor fail)
   • Process timeout (2 jam)
```

---

### Scenario 2: Timer dengan Waiting Setpoint

```
Dashboard                           ESP32
─────────                          ─────────

1. User input:
   targetTemp: 55
   timerInput: 10 (menit)
   currentTemp: 30 (< target)
      │
      │  MQTT: furnace/command
      ├───────────────────────►  handleCommand()
      │  { action: "start",        • targetTemp = 55
      │    targetTemp: 55,          • seconds = 600
      │    seconds: 600 }           • processState = RUNNING
      │                             • mulaiTimer(600000)
      │                               → timerMenungguSetpoint = true
      │                             • publishTelemetry() instant
      │
      │  ◄───────────────────── MQTT: furnace/telemetry
         { timerRemaining: 600,     { temp: 30.5, duty: 95.0,
           timerWaitingForSetpoint:   timerRemaining: 600,
           true }                    timerWaitingForSetpoint: true }

2. Dashboard UI update:
   • Kartu Timer: "10:00" (tidak countdown)
   • Badge: "Menunggu Suhu Target" (AMBER)
   • Heater status: ON (pemanasan)

3. Loop pemanasan...
   • Suhu naik: 35°C, 40°C, 45°C, 50°C...

4. Suhu mencapai target:
   currentTemp >= targetTemp (55°C)
      │
      │  ◄───────────────────── ESP32: controlProcess()
      │                             • timerMenungguSetpoint = false
      │                             • timerAktif = true
      │                             • timerMulai = millis()
      │                             • beepBuzzer(5000)
      │                             • publishTelemetry()
      │
      │  ◄───────────────────── MQTT: furnace/telemetry
         { timerRemaining: 599,     { temp: 55.2, duty: 15.0,
           timerWaitingForSetpoint:   timerRemaining: 599,
           false }                   timerWaitingForSetpoint: false }

5. Dashboard UI update:
   • Badge: "Menghitung Mundur" (HIJAU)
   • Timer: 09:59, 09:58, 09:57... (interpolasi lokal per 1s)
   • Toast: "🔔 Suhu target tercapai"
   • Browser audio beep

6. Countdown hingga 0:
      │
      │  ◄───────────────────── ESP32: cekTimer()
      │                             • timerAktif = false
      │                             • beepBuzzer(5000)
      │                             • publishAlarm("timerComplete")
      │                             • switchMode(MANUAL)
      │                             • processState = COMPLETE
      │
      │  ◄───────────────────── MQTT: furnace/alarm
         { type: "timerComplete",   { message: "Drying timer finished" }
           message: "..." }

7. Dashboard UI update:
   • Toast: "🔔 Drying timer finished" (HIJAU)
   • Kartu Timer: "--:--"
   • Badge: "Standby" (PUTIH)
   • Heater status: OFF
   • Mode: MANUAL
```

---

## 🛡️ Safety Chain (Prioritas Tertinggi → Terendah)

```
┌────────────────────────────────────────────────────────────┐
│ 1. SENSOR FAIL (prioritas tertinggi)                      │
│    • sensorOk == false                                     │
│    • Heater OFF PAKSA                                      │
│    • processState → ERROR_STATE                            │
│    • Alarm: "Temperature sensor error"                     │
└────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────┐
│ 2. EMERGENCY CUTOFF (currentTemp >= 70°C)                 │
│    • Heater OFF PAKSA                                      │
│    • processState → ERROR_STATE                            │
│    • Alarm: "EMERGENCY: Temperature >= 70C"                │
│    • Latch sampai manual restart                           │
└────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────┐
│ 3. OVERTEMP WARNING (currentTemp >= 65°C)                 │
│    • Heater tetap ON (belum cutoff)                        │
│    • Beep 3 detik warning                                  │
│    • Alarm: "Temperature >= 65C"                           │
│    • Duty cycle tetap jalan (PID)                          │
└────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────┐
│ 4. MQTT HEARTBEAT TIMEOUT (30s tanpa message)             │
│    • Grace period: 15s                                     │
│    • Heater OFF saat grace aktif                           │
│    • processState tetap RUNNING (auto-resume)              │
│    • Setelah grace habis → ERROR_STATE                     │
│    • Alarm: "MQTT connection lost (grace exceeded)"        │
└────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────┐
│ 5. PROCESS TIMEOUT (2 jam)                                │
│    • Auto-complete setelah 2 jam running                   │
│    • Heater OFF                                            │
│    • processState → COMPLETE                               │
│    • Alarm: "Process completed (timeout)"                  │
└────────────────────────────────────────────────────────────┘
```

---

## 🔌 Hardware Pin Mapping (ESP32)

```
┌────────────────────────────────────────────────────────────┐
│                        ESP32 DevKit                        │
│                                                            │
│  GPIO 4  ──────► DS18B20 Data (3.3V pull-up 4.7kΩ)       │
│  GPIO 17 ──────► Mode Relay (ACTIVE-LOW)                  │
│               │   HIGH = Manual/Relay OFF                  │
│               │   LOW  = Web/Relay ON                      │
│                                                            │
│  GPIO 25 ──────► Heater SSR (PWM lambat 3s, zero-cross)   │
│               │   SSR-40DA input                           │
│                                                            │
│  GPIO 27 ──────► Buzzer Passive (LEDC 2700Hz, 50% duty)   │
│               │   Resonansi buzzer optimal                 │
│                                                            │
│  GPIO 32 ──────► REX Simulator Input (unused/reserved)    │
└────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────┐
│                   External Connections                     │
│                                                            │
│  DS18B20 ───► VCC (3.3V), GND, Data → GPIO 4             │
│               • OneWire protocol                           │
│               • 10-bit resolution (~187ms conversion)      │
│                                                            │
│  Relay ─────► IN → GPIO 17, VCC (5V), GND                │
│               • Controls AC 220V circuit                   │
│               • ACTIVE-LOW (safe default: HIGH = OFF)      │
│                                                            │
│  SSR-40DA ──► Input 3-32VDC → GPIO 25                     │
│               • Zero-cross detection (internal)            │
│               • PWM slow (3s period, min ON/OFF 100ms)     │
│               • Output: 480VAC 40A max                     │
│                                                            │
│  Buzzer ────► (+) → GPIO 27, (-) → GND                    │
│               • Passive buzzer (requires PWM frequency)    │
│               • LEDC channel 0, 2700Hz                     │
└────────────────────────────────────────────────────────────┘
```

---

## 📊 Data Flow: Instant Telemetry Feedback

**Before (3s delay):**
```
User clicks "Start"
      │
      ▼
Dashboard: sendCommand('start')
      │
      ▼
ESP32: handleCommand() → publish ACK
      │
      ▼
Dashboard: feedback "Success"
      │
      │ ⏱️ Wait 3 seconds... (siklus telemetri berikutnya)
      │
      ▼
ESP32: publishTelemetry()
      │
      ▼
Dashboard: UI update (delay 3s = poor UX)
```

**After (instant):**
```
User clicks "Start"
      │
      ▼
Dashboard: sendCommand('start') + optimistic UI
      │
      ▼
ESP32: handleCommand() 
      │
      ├─► publish ACK
      │
      └─► publishTelemetry() ◄── INSTANT (< 100ms)
      │
      ▼
Dashboard: UI update (instant feedback, good UX)
```

---

## 🎨 Dashboard UI State Mapping

| ESP32 State | Timer Display | Badge | Color |
|-------------|---------------|-------|-------|
| `timerWaitingForSetpoint: true` | `10:00` (tidak berkurang) | "Menunggu Suhu Target" | 🟡 Amber |
| `timerAktif: true` | `09:59` → `00:00` (countdown) | "Menghitung Mundur" | 🟢 Hijau |
| `processState: running` & `timerRemaining: -1` | **"KONTINU"** | "Aktif Tanpa Batas Waktu" | 🔵 Biru |
| `processState: idle/stopped/complete` | `--:--` | "Standby" | ⚪ Abu |
| `processState: error` | `--:--` | "Error" | 🔴 Merah |

---

**🎉 End of Architecture Diagram**

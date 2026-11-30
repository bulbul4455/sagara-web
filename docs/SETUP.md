# Setup Guide - SAGARA IoT System

Panduan lengkap setup Firebase, MQTT, dan Database untuk SAGARA Electric Furnace IoT Control System.

## Table of Contents

1. [Firebase Setup](#firebase-setup)
2. [MQTT Broker Setup](#mqtt-broker-setup)
3. [Database Setup](#database-setup)

---

## Firebase Setup

### Overview

```
Browser (Firebase Client SDK)
   │  login email/password atau Google
   ▼
Firebase Authentication  ──►  ID Token (JWT) berisi custom claim `role`
   │
   ▼
API Routes Next.js (/api/*)
   │  verifikasi token pakai Firebase Admin SDK
   ▼
MQTT Broker ──► ESP32
```

- **Client SDK** dipakai di browser: `src/lib/firebase.ts`
- **Admin SDK** dipakai di server: `src/lib/firebase-admin.ts`
- **Role** disimpan sebagai *custom claim* di token, bukan di database
- Project ini **tidak memakai Firestore**
- Tidak ada registrasi publik - akun dibuat manual oleh admin

### 1. Buat Project Firebase

1. Buka https://console.firebase.google.com
2. Klik **Add project**
3. Isi nama, misal `sagara-furnace`
4. Google Analytics boleh dimatikan
5. Tunggu project selesai dibuat

### 2. Daftarkan Web App

1. Di halaman project, klik ikon **`</>`** (Web)
2. Nickname: `SAGARA Web`
3. Jangan centang Firebase Hosting
4. Klik **Register app**
5. Salin `firebaseConfig` ke `.env`:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=AIza...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=sagara-furnace.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=sagara-furnace
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=sagara-furnace.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789:web:abcdef
```

### 3. Aktifkan Metode Login

1. Menu kiri: **Build → Authentication**
2. Klik **Get started**
3. Tab **Sign-in method**
4. Aktifkan **Email/Password** → Save
5. Aktifkan **Google** → Pilih support email → Save

**Matikan Pendaftaran Publik:**
1. Tab **Settings**
2. Bagian **User actions**
3. Matikan **Enable create (sign-up)**
4. Save

### 4. Buat Akun Operator/Admin

1. Authentication → tab **Users**
2. Klik **Add user**
3. Isi email + password (minimal 6 karakter)
4. Ulangi untuk setiap operator

### 5. Setup Service Account (Admin SDK)

1. Klik ikon gerigi → **Project settings**
2. Tab **Service accounts**
3. Klik **Generate new private key** → **Generate key**
4. File JSON akan terunduh
5. Salin ke `.env`:

```env
FIREBASE_ADMIN_PROJECT_ID=sagara-furnace
FIREBASE_ADMIN_CLIENT_EMAIL=firebase-adminsdk-xxxxx@sagara-furnace.iam.gserviceaccount.com
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
```

**Important:**
- Bungkus private key dengan tanda kutip ganda
- Baris baru ditulis sebagai `\n` (dua karakter)
- Jangan commit file JSON atau `.env` ke Git

### 6. Beri Role Admin/Operator

```bash
# Admin pertama (bootstrap)
npm run set-role -- admin@sagara.com admin

# Operator
npm run set-role -- operator1@sagara.com operator

# Cabut akses
npm run set-role -- operator1@sagara.com none
```

Setelah itu **user harus logout lalu login ulang**.

### 7. Authorized Domains

1. Authentication → **Settings** → **Authorized domains**
2. `localhost` biasanya sudah ada
3. Tambahkan domain produksi (e.g., `sagara.vercel.app`)

### 8. Test End-to-End

1. Restart dev server: `npm run dev`
2. Buka `http://localhost:3000/login`
3. Login dengan akun yang sudah diberi role
4. Pastikan masuk ke `/dashboard`
5. Coba akun tanpa role → harus muncul "Akses ditolak"

---

## MQTT Broker Setup

### Overview

```
Browser (WebSocket ws://192.168.100.102:9001)
   ⇄
Mosquitto lokal (port 1883 + 9001)
   ⇄
ESP32 (192.168.100.102:1883)
   │
   └── sagara-logger → SQLite
```

See `../../sagara-infrastructure/docs/MQTT_SETUP.md` for detailed Mosquitto configuration.

### Quick Setup (Windows)

1. Install Mosquitto from https://mosquitto.org/download/
2. Copy config from `../../sagara-infrastructure/mosquitto/mosquitto.conf`
3. Run: `mosquitto -c mosquitto.conf -v`

### Quick Setup (Linux/Armbian)

```bash
sudo apt update
sudo apt install -y mosquitto mosquitto-clients
sudo cp ../../sagara-infrastructure/mosquitto/mosquitto.conf /etc/mosquitto/conf.d/sagara.conf
sudo systemctl restart mosquitto
sudo systemctl enable mosquitto
```

### Verify Connection

```bash
# Subscribe to test topic
mosquitto_sub -h 192.168.100.102 -t furnace/# -v

# Publish test message
mosquitto_pub -h 192.168.100.102 -t furnace/test -m "Hello"
```

### Environment Variables

Add to `.env`:

```env
NEXT_PUBLIC_MQTT_WS_URL=ws://192.168.100.102:9001
NEXT_PUBLIC_MQTT_BROKER=192.168.100.102
NEXT_PUBLIC_MQTT_PORT=1883
```

---

## Database Setup

### Overview

Fitur ini menyimpan **ringkasan setiap sesi pengeringan** ke SQLite. ESP32 tetap menjadi sumber kebenaran untuk job yang sedang berjalan (NVS).

### Architecture

```text
ESP32
  │  furnace/job/complete  (ringkasan sesi)
  ▼
Mosquitto lokal ──────────────► Dashboard (WebSocket 9001)
  │
  └── sagara-logger.service (Node)
          │ INSERT + dedupe job_id
          ▼
      data/furnace.db
          ▲
          │ read only
      Next.js API /api/history
          │
          ▼
      /history  (admin & operator, export CSV)
```

### Local Development

1. Initialize database:
```bash
npm run init-db
```

This creates `data/furnace.db` with the schema from `data/schema.sql`.

2. Start MQTT logger (optional for development):
```bash
npm run logger
```

The logger subscribes to `furnace/job/complete` and writes to SQLite.

### Production Setup (Armbian/Linux)

```bash
sudo apt update
sudo apt install -y nodejs npm sqlite3 build-essential mosquitto
sudo timedatectl set-timezone Asia/Jakarta

sudo useradd -r -m -d /opt/sagara sagara || true
sudo mkdir -p /opt/sagara/data /opt/sagara/backups
sudo chown -R sagara:sagara /opt/sagara
```

Copy project to `/opt/sagara`:

```bash
cd /opt/sagara
npm ci
SQLITE_PATH=/opt/sagara/data/furnace.db npm run init-db
chmod 640 /opt/sagara/data/furnace.db
```

Configure `.env`:

```env
MQTT_BROKER=127.0.0.1
MQTT_PORT=1883
MQTT_CLIENT_ID=sagara-server-bridge
SQLITE_PATH=/opt/sagara/data/furnace.db
```

Install systemd service (see `../../sagara-infrastructure/` for service files):

```bash
sudo systemctl enable --now sagara-logger
sudo systemctl enable --now sagara-backup.timer
```

### MQTT Topics

| Topic | Direction | Description |
|-------|-----------|-------------|
| `furnace/job/complete` | ESP32 → logger | JSON summary of completed session |
| `furnace/job/ack` | logger → ESP32 | `{ "jobId": "...", "ok": true }` |

### API Endpoints

- `GET /api/history?limit=50&offset=0&status=success&from=<epoch>&to=<epoch>`
- `GET /api/history/export?...` → CSV (UTF-8 BOM)
- Page: `/history`

Both endpoints verify Firebase ID token and only allow `admin` or `operator` roles.

### Testing

```bash
# Send test event
mosquitto_pub -h 127.0.0.1 -t furnace/job/complete -m '{
  "event":"jobComplete","jobId":"TEST-1","deviceId":"TEST",
  "targetTemp":50,"completionReason":"timerComplete","status":"success",
  "timerDurationSec":600,"totalDurationSec":700
}'

# Check database
sqlite3 data/furnace.db \
  "SELECT job_id,status,completion_reason,finished_at FROM drying_sessions;"
```

---

## Troubleshooting

### Firebase

| Issue | Cause | Solution |
|-------|-------|----------|
| `auth/invalid-api-key` | Wrong API key or `.env` not loaded | Fix `.env`, restart server |
| `auth/unauthorized-domain` | Domain not registered | Add to Authorized domains |
| `Firebase Admin not initialized` | Missing `FIREBASE_ADMIN_*` vars | Fill `.env`, restart |
| Login success but denied | No custom claim | Run `npm run set-role` |

### MQTT

| Issue | Cause | Solution |
|-------|-------|----------|
| Connection timeout | Broker not running | Start Mosquitto |
| Connection refused | Wrong host/port | Check `.env` variables |
| Messages not received | Wrong topic subscription | Verify topic names match ESP32 |

### Database

| Issue | Cause | Solution |
|-------|-------|----------|
| Database locked | Multiple processes accessing | Stop all instances, delete `.db-shm` and `.db-wal` |
| Schema not found | Database not initialized | Run `npm run init-db` |
| Permission denied | Wrong file permissions | `chmod 640 data/furnace.db` |

---

## Security Notes

- **Never** put service account / private key in `NEXT_PUBLIC_*`
- **Never** send MQTT credentials to browser
- Rotate service account key regularly
- Limit number of admin accounts
- For production, use secure MQTT broker with TLS and authentication
- ESP32 is the final safety layer: alarm at 80°C, cut-off at 85°C

---

## Related Documentation

- **MQTT Broker Configuration**: `../../sagara-infrastructure/docs/MQTT_SETUP.md`
- **Architecture Diagrams**: `ARCHITECTURE.md`
- **Deployment Guide**: `DEPLOYMENT.md`
- **Testing Procedures**: `TESTING.md`

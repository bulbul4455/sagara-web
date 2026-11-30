# SAGARA - Smart Electric Furnace IoT Control System

> **Optimized Project Structure** - This is the clean, optimized version. Original backup available at `../web v3 (iki semi fix)/`

Sistem monitoring dan kendali electric furnace pengering genteng berbasis IoT menggunakan Next.js, Firebase, dan MQTT.

## 📁 Project Structure

This project is part of SAGARA IoT system:
- **sagara-web/** (this folder) - Next.js web application
- **sagara-firmware/** - ESP32 firmware
- **sagara-infrastructure/** - Deployment configs & scripts

See `../MIGRATION_GUIDE.md` for details about restructuring.

## Arsitektur Komunikasi

```
Browser (mqtt.js / WebSocket ws://192.168.100.102:9001) ⇄ Mosquitto lokal ⇄ ESP32 (192.168.100.102:1883)
                                                         │
                                                         └── sagara-logger → SQLite → /api/history
```

Browser adalah **publisher sekaligus subscriber**. Tidak ada REST API/backend perantara di jalur kendali:

- Satu koneksi WebSocket/MQTT persisten dibuat saat dashboard dibuka dan dipertahankan selama halaman hidup (auto-reconnect, tanpa buka-tutup per aksi).
- Perintah dikirim langsung ke `furnace/command` (QoS 1) dengan `commandId`.
- ESP32 membalas `furnace/command/ack`; UI menunggu ACK dan menampilkan timeout 10 detik bila perangkat tidak merespons.
- Telemetry (3 detik), status online/offline (retained + LWT), dan alarm di-push oleh ESP32 dan langsung me-render UI — **tanpa polling**.

Firebase Auth tetap dipakai untuk membatasi siapa yang boleh membuka dashboard (role admin/operator), tetapi tidak lagi menjadi perantara perintah.

## Quick Start

### Prerequisites
- Node.js 20+ installed
- Firebase project configured
- Mosquitto MQTT broker running

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your credentials

# 3. Initialize database
npm run init-db

# 4. Start development server
npm run dev
```

Open http://localhost:3000

## Instalasi Lengkap

1. Install dependencies:
```bash
npm install
```

2. Setup environment variables:
```bash
cp .env.example .env
```

Edit `.env` dengan kredensial Firebase dan MQTT Anda.

3. Inisialisasi database riwayat:
```bash
npm run init-db
npm run logger   # service logger MQTT → SQLite
```

4. Setup Firebase:
   - Buat project di Firebase Console
   - Enable Authentication (Email/Password dan Google)
   - Generate Admin SDK private key
   - Setup Custom Claims untuk role admin/operator
   - See `docs/SETUP.md` for detailed instructions

5. Jalankan development server:
```bash
npm run dev
```

6. Build untuk production:
```bash
npm run build
npm start
```

## Struktur Folder

```
sagara-web/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── admin/set-role/    # Admin: set custom claims
│   │   │   └── history/           # Riwayat SQLite + export CSV
│   │   ├── dashboard/             # Dashboard kontrol (protected)
│   │   ├── history/               # Halaman riwayat pengeringan
│   │   ├── login/                 # Halaman login
│   │   ├── page.tsx               # Landing page public
│   │   ├── layout.tsx             # Root layout
│   │   └── globals.css            # Global styles
│   ├── lib/
│   │   ├── firebase.ts            # Firebase client SDK
│   │   ├── firebase-admin.ts      # Firebase admin SDK (server)
│   │   ├── auth-middleware.ts     # Token verification
│   │   ├── db.ts                  # SQLite singleton
│   │   └── history-query.ts       # Query/filter riwayat
│   ├── hooks/
│   │   ├── useAuth.ts             # Auth state hook
│   │   └── useFurnaceMqtt.ts      # MQTT connection + commands
│   └── types/
│       ├── telemetry.ts           # TypeScript types
│       └── history.ts             # Tipe riwayat
├── public/                        # Static assets
├── data/                          # SQLite database
├── scripts/                       # Utility scripts
├── docs/                          # Documentation
└── backups/                       # Database backups
```

## Role-Based Access Control

- **Admin**: Full control + user management
- **Operator**: Dashboard access + control commands
- **Guest**: Public landing page only

Set custom claims via Firebase Admin SDK atau endpoint `/api/admin/set-role`.

## MQTT Topic Mapping

| Topic | Direction | Purpose |
|-------|-----------|---------|
| `furnace/command` | Browser → ESP32 | Perintah kontrol (QoS 1) |
| `furnace/command/ack` | ESP32 → Browser | Konfirmasi eksekusi (match `commandId`) |
| `furnace/telemetry` | ESP32 → Browser | Data real-time tiap 3 detik |
| `furnace/status` | ESP32 → Browser | `{"online":true/false}` retained + LWT |
| `furnace/alarm` | ESP32 → Browser | Notifikasi alarm |
| `furnace/job/complete` | ESP32 → logger | Ringkasan sesi selesai |
| `furnace/job/ack` | logger → ESP32 | Konfirmasi event masuk SQLite |

## Common Tasks

### Development
- Start dev server: `npm run dev`
- Build for production: `npm run build`
- Run production: `npm start`
- Lint code: `npm run lint`

### Database
- Initialize: `npm run init-db`
- View logs: Check `data/furnace.db` with SQLite viewer

### MQTT
- Start logger: `npm run logger`
- Set user role: `npm run set-role`

## Documentation

- **Setup Guide**: `docs/SETUP.md` - Firebase, MQTT, database setup
- **Architecture**: `docs/ARCHITECTURE.md` - System architecture diagrams
- **Deployment**: `docs/DEPLOYMENT.md` - Production deployment guide
- **Testing**: `docs/TESTING.md` - Testing procedures
- **Optimization**: `docs/OPTIMIZATION.md` - Project restructuring details

## Keamanan

1. **Kendali langsung**: Browser publish ke broker; tidak ada backend perantara.
2. **Akses dashboard**: Firebase Auth + custom claims (admin/operator).
3. **Broker publik**: gunakan broker dengan autentikasi/TLS untuk produksi.
4. **Input validation**: Setpoint 1-60°C; timeout proses minimal 2 jam.
5. **ESP32 safety**: Warning 65°C, cut-off 70°C, slow-PWM 3 detik, LWT offline.
6. **Riwayat**: Hanya role admin/operator; endpoint memverifikasi Firebase ID token.
7. **Kehilangan jaringan**: furnace tetap berjalan otonom dengan target terakhir.

## Troubleshooting

### Port already in use
```bash
PORT=3001 npm run dev
```

### Database locked
- Stop all running instances
- Delete `.db-shm` and `.db-wal` files

### MQTT connection failed
- Check broker running: `mosquitto -c ../sagara-infrastructure/mosquitto/mosquitto.conf -v`
- Verify `.env` has correct `NEXT_PUBLIC_MQTT_WS_URL`

## Admin Setup

Untuk menambahkan admin pertama, gunakan Firebase CLI:

```bash
firebase functions:shell
```

Atau via Firebase Admin SDK:

```javascript
admin.auth().setCustomUserClaims(uid, { role: 'admin' })
```

## Contact

- Email: sagara.karanggeneng@gmail.com
- WhatsApp: +62 896-4431-8919
- Instagram: [@sagara.tech](https://www.instagram.com/sagara.tech?obrf=ZDNlZDc0MzIxNw==)

## License

© 2026 SAGARA. All rights reserved.

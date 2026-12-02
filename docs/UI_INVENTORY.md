# SAGARA — Inventaris Layar & Komponen UI/UX

> Dokumen ini memetakan seluruh UI/UX aplikasi web SAGARA yang aktif, sebagai acuan redesign di Figma.
>
> - **Terakhir diperbarui:** 1 Desember 2026
> - **Basis kode:** `sagara-web/` (Next.js App Router + Tailwind CSS + lucide-react)
> - **Status:** UI dibuat langsung di kode. Tidak ada file Figma / `.fig` di repository.

---

## 1. Ringkasan

| Item | Jumlah |
|---|---|
| Layar / route | 4 (`/`, `/login`, `/dashboard`, `/history`) |
| File UI utama | 7 (`page.tsx` × 4, `layout.tsx`, `globals.css`, `Logo.tsx`) |
| File design token | 1 (`tailwind.config.ts`) |
| Komponen global reusable | 1 (`Logo`) |
| Komponen lokal per halaman | 5 (`StatusCard`, `MetricCard`, `TempChart`, `PhaseItem`, `StepCard`) |
| Library ikon | `lucide-react` |
| Dark mode | Tidak ada |

Catatan penting: aplikasi **belum memiliki component library bersama**. Sebagian besar tombol, kartu, input, dan badge ditulis ulang inline di masing-masing halaman.

---

## 2. Peta Route

| # | Route | Layar | File | Akses | Sumber data |
|---|---|---|---|---|---|
| 1 | `/` | Landing page | `src/app/page.tsx` | Publik | `GET /api/telemetry/public` (polling 3 detik) |
| 2 | `/login` | Login operator/admin | `src/app/login/page.tsx` | Publik | Firebase Authentication |
| 3 | `/dashboard` | Dashboard kontrol furnace | `src/app/dashboard/page.tsx` | Admin / Operator | MQTT over WebSocket (`useFurnaceMqtt`) |
| 4 | `/history` | Riwayat sesi pengeringan | `src/app/history/page.tsx` | Admin / Operator | `GET /api/history` + `GET /api/history/export` |

File global:

| File | Fungsi UI |
|---|---|
| `src/app/layout.tsx` | Root layout, font, metadata, favicon |
| `src/app/globals.css` | Background, warna teks, utility glow/gradient |
| `tailwind.config.ts` | Token warna brand/accent, font family |
| `src/components/Logo.tsx` | Logo + wordmark SAGARA |
| `public/Logo-Sagara-png.png` | Asset logo |

---

## 3. Design Token

### 3.1 Warna

**Brand — biru (`brand`)**

| Token | Hex | Pemakaian utama |
|---|---|---|
| `brand-50` | `#EEF3F8` | Background alert info |
| `brand-100` | `#D9E4EE` | Background sekunder |
| `brand-200` | `#B5C9DC` | Border alert info |
| `brand-300` | `#8BAAC5` | Aksen lembut |
| `brand-400` | `#5A83A6` | Aksen lembut |
| `brand-500` | `#35608A` | Aksen |
| `brand-600` | `#17466F` | **Aksen utama**, tombol primer, link aktif |
| `brand-700` | `#123A5C` | Hover tombol primer |
| `brand-800` | `#0E2E49` | Gradient gelap |
| `brand-900` | `#0A2236` | Gradient gelap |

**Accent — kuning (`accent`)**

| Token | Hex | Pemakaian utama |
|---|---|---|
| `accent-50` | `#FDFCEB` | Background lembut |
| `accent-100` | `#FBF8C8` | Background lembut |
| `accent-200` | `#F6F08E` | Aksen lembut |
| `accent-300` | `#EFE452` | Teks aksen di panel gelap |
| `accent-400` | `#DDD12B` | **Aksen sekunder**, tombol CTA |
| `accent-500` | `#C9BC1E` | Hover/border aksen |
| `accent-600` | `#A99E19` | Aksen gelap |
| `accent-700` | `#857C13` | Aksen gelap |
| `accent-800` | `#615A0E` | Aksen gelap |
| `accent-900` | `#443F0A` | Aksen gelap |

**Warna netral & semantik**

| Peran | Nilai | Catatan |
|---|---|---|
| Background aplikasi | `#FAFAFA` | `body` dan wrapper halaman |
| Surface / kartu | `#FFFFFF` | Kartu, header, tabel |
| Teks utama | `#121212` | `body` |
| Teks sekunder | `black/60` (± `#737373`) | Subtitle, label |
| Teks tersier | `black/45`–`black/50` | Metadata tabel |
| Border | `black/5`, `black/10` | Border kartu dan input |
| Suhu aktual / thermal | `#FF4D00` | Angka suhu & grafik |
| Success | `green-50/200/700`, `emerald-50/200/700` | Status online, sukses, timer aktif |
| Warning | `amber-50/200/700/800` | Jeda, menunggu setpoint |
| Danger | `red-50/200/600`, `rose-600/700` | Error, stop/emergency |
| Info | `brand-50/200/700`, `blue-50/200/700` | Mode web, info |

### 3.2 Tipografi

| Peran | Font | Detail |
|---|---|---|
| Heading / display | **Newsreader** | Weight 400 & 500, normal + italic, variable `--font-serif-display` |
| Body / UI | **Plus Jakarta Sans** | Variable `--font-body` |
| Angka metrik | Plus Jakarta Sans + `tabular-nums` | Timer, suhu, duty cycle |

Hierarki yang dipakai saat ini:

| Elemen | Class |
|---|---|
| H1 landing | `text-5xl md:text-7xl font-normal font-serif leading-[1.15]` |
| H1 dashboard/history | `text-3xl md:text-4xl font-normal font-serif` |
| H2 section | `text-4xl md:text-5xl font-normal font-serif` |
| H2 kartu | `text-2xl font-normal font-serif` |
| Body | `text-sm` / `text-lg` |
| Label kecil | `text-xs text-black/60` |

### 3.3 Radius, border, shadow, efek

| Token | Nilai | Pemakaian |
|---|---|---|
| `rounded-lg` | 8 px | Input kecil, tombol sekunder |
| `rounded-xl` | 12 px | Tombol, input, segmen |
| `rounded-2xl` | 16 px | Kartu status, alert, step card |
| `rounded-3xl` | 24 px | Kartu utama, panel hero |
| `rounded-full` | 9999 px | Badge/pill |
| Border kartu | `border border-black/5` | Standar seluruh kartu |
| `brand-glow` | `0 0 80px rgba(23,70,111,.25)` | Panel hero & CTA |
| `accent-glow` | `0 0 60px rgba(221,209,43,.25)` | Belum dipakai di halaman |
| `brand-gradient` | radial biru → kuning → transparan | Overlay panel gelap |

### 3.4 Breakpoint (default Tailwind)

| Nama | Lebar |
|---|---|
| `sm` | 640 px |
| `md` | 768 px |
| `lg` | 1024 px |
| `xl` | 1280 px |
| `2xl` | 1536 px |

---

## 4. Inventaris per Layar

### 4.1 Landing Page — `/`

**Tujuan:** memperkenalkan produk, menampilkan telemetri publik secara live, dan mengarahkan operator ke login/dashboard.

**Struktur halaman**

| # | Section | Komponen | Detail visual | Sumber |
|---|---|---|---|---|
| 1 | Navbar | Sticky nav | `backdrop-blur-xl`, `bg-white/80`, border bawah tipis. Logo 40 px + menu **Beranda / Tentang Alat / Kontak** + tombol outline **Login Operator**. Menu disembunyikan di mobile. | `page.tsx` baris 51–76 |
| 2 | Hero | Heading + CTA | H1 serif besar dengan kata *italic*; subtitle abu; tombol **Buka Dashboard** (biru) dan **Pelajari Sistem** (outline). | 78–105 |
| 3 | Panel telemetri live | 3 kartu di panel gelap | Panel `rounded-3xl` gradient hitam–biru, glow. Kartu kaca (`bg-white/5`, `border-white/10`): **Suhu Aktual**, **Status**, **Proses**. | 107–137 |
| 4 | Metrics | — | Section masih ada, tetapi **grid MetricCard sudah dihapus**. Kandidat untuk diisi ulang saat redesign. | 140–143 |
| 5 | Fitur & Sistem Kontrol | 2 kartu + 1 kartu lebar | **Profil Pemanasan Adaptif** (3 fase: Pre-heating, Constant Drying, Cooling Phase), **Multi-Zona Sensor**, **Automasi & Notifikasi**. | 145–174 |
| 6 | Alur Pengeringan | 4 step card | Pemuatan → Ramping → Holding → Cooling. Nomor di kotak biru. | 176–185 |
| 7 | CTA banner | Panel gelap | Headline serif putih, tombol kuning **Mulai Sekarang**. | 187–206 |
| 8 | Footer | 4 kolom | Profil + logo, Navigasi, Kontak (email, WhatsApp), Media Sosial (Instagram), copyright. | 208–261 |

**Kartu telemetri live**

| Kartu | Data | Format |
|---|---|---|
| Suhu Aktual | `temp`, `targetTemp`, `sensorOk` | `xx.x°C`, target `xx.x°C`; `--` jika sensor error |
| Status | `heaterOn`, `duty` | `AKTIF` / `NONAKTIF`; `Duty Cycle: xx.x%` |
| Proses | `processState`, `mode` | `MEMUAT...`, `BERJALAN`, `DIJEDA`, `STANDBY`, `SELESAI`, `DIHENTIKAN`, `ERROR`; mode `Web Control` / `Manual` |

**State yang perlu didesain**

| State | Kondisi |
|---|---|
| Loading | Data telemetri belum masuk (`MEMUAT...`, `--`) |
| Normal | Data telemetri tersedia |
| Heater ON/OFF | Warna hijau vs abu |
| Sensor error | Suhu `--` |
| Offline | Tidak ada indikator khusus di landing; data terakhir tetap tampil |

**Catatan redesign**

- Navigation di mobile hanya menampilkan logo + tombol login; belum ada hamburger menu.
- Section Metrics kosong — peluang menambahkan bento metrics.
- Semua angka contoh di brief desain lama memakai `180°C`, sedangkan batas aplikasi sebenarnya **1–60°C**.

---

### 4.2 Login — `/login`

**Tujuan:** autentikasi operator/admin melalui email-password atau Google. Registrasi tidak tersedia; akun dibuat manual oleh admin.

**Struktur halaman**

| # | Bagian | Komponen | Detail visual | Sumber |
|---|---|---|---|---|
| 1 | Header | Logo + judul | Logo 56 px + wordmark, H1 serif **Login Operator**, subtitle. | `login/page.tsx` 58–62 |
| 2 | Card login | Panel putih `rounded-3xl` | `max-w-md`, border tipis. | 64 |
| 3 | Alert akses ditolak | Banner amber | Ikon `ShieldAlert`, judul **Akses ditolak**, penjelasan, link **Keluar dari akun ini**. Muncul jika query `?denied=1`. | 65–84 |
| 4 | Alert error | Banner merah | Pesan login gagal. | 86–90 |
| 5 | Info note | Banner biru muda | Info bahwa akun harus didaftarkan admin. | 92–94 |
| 6 | Form email | Input + ikon | Label **Email**, ikon `Mail`, placeholder `operator@sagara.com`. | 97–110 |
| 7 | Form password | Input + ikon | Label **Password**, ikon `Lock`. | 112–125 |
| 8 | Submit | Tombol primer | **Login dengan Email**; spinner + teks **Memproses...** saat loading. | 127–135 |
| 9 | Divider | Garis + teks | Teks **Atau**. | 137–144 |
| 10 | Google login | Tombol outline | **Login dengan Google**; spinner saat loading. | 146–153 |
| 11 | Back link | Link teks | **← Kembali ke beranda**. | 156–160 |

**State yang perlu didesain**

| State | Tampilan |
|---|---|
| Default | Form kosong |
| Loading | Spinner di tombol, tombol disabled |
| Error kredensial | Banner merah |
| Akses ditolak | Banner amber + aksi keluar |
| Sukses | Redirect ke `/dashboard` (tidak ada layar sukses) |

---

### 4.3 Dashboard — `/dashboard`

**Tujuan:** monitoring real-time dan kendali furnace (mode, target suhu, timer, start/resume/stop).

**Struktur halaman**

| # | Bagian | Komponen | Detail visual | Sumber |
|---|---|---|---|---|
| 1 | Header | Sticky header putih | Logo 40 px tanpa wordmark, judul **SAGARA Dashboard** + subtitle, tombol **Riwayat**, email + role, tombol logout ikon. | `dashboard/page.tsx` 233–264 |
| 2 | Page title | Judul + badge | H1 serif **Kontrol Furnace**, subtitle, pill status **MQTT Connected / Connecting… / Disconnected** (emerald/amber/red). | 267–292 |
| 3 | Status bar | 5 status card | **Koneksi ESP32** (Online/Offline), **Sensor Suhu** (OK/Error), **Heater** (ON/OFF), **Mode** (Web/Manual), **Status Proses** (idle/running/paused/complete/error). | 294–326 |
| 4 | Feedback banner | Alert dinamis | Status perintah: pending (spinner), success (centang), error (silang); menampilkan `#commandId`. | 328–353 |
| 5 | Toast | Alert dinamis | Notifikasi sukses/error/info, auto-hide 4 detik. | 355–364 |
| 6 | Timer + Duty Cycle | Grid 3 kolom | **Timer Pengeringan** dominan (`lg:col-span-2`) dengan angka besar; chip status (Menghitung Mundur / Menunggu Suhu Target / Jeda / Aktif Tanpa Batas / Standby). Kartu **Duty Cycle SSR** dengan ikon gauge, persen, status heater. | 366–421 |
| 7 | Panel Kontrol | Kartu | Segmented control **Manual / Web Control**; banner pause; tombol **Mulai Pemanasan** atau **Resume** (emerald) + **Stop / Emergency** (rose); input **Target Suhu** + tombol **Set**; input **Durasi Timer (Menit)** opsional. | 423–553 |
| 8 | Grafik Suhu | Kartu | Angka **Suhu Aktual** (oranye `#FF4D00`) dan **Target Suhu** (biru), grafik SVG 60 titik, garis target putus-putus, area gradient, label **Waktu (60 detik terakhir)**. | 555–583, 636–761 |

**Detail kontrol**

| Kontrol | Aturan / Perilaku |
|---|---|
| Mode | Segmented control; hanya bisa diubah jika `canControl` |
| Target suhu | Validasi 1–60°C; input number |
| Timer | Menit, minimal 0.1, opsional; kosong = kontinu; timer mulai setelah target tercapai |
| Start | Menggabungkan start + timer dalam satu perintah |
| Resume | Muncul jika proses `paused` |
| Stop | Selalu tersedia; berfungsi sebagai emergency stop |
| Konfirmasi | Tidak ada dialog konfirmasi untuk Stop/Emergency |

**State yang perlu didesain**

| State | Tampilan |
|---|---|
| Auth loading | Spinner halaman penuh |
| MQTT connecting | Pill amber |
| MQTT disconnected | Pill merah |
| ESP32 offline | Status card merah |
| Idle | Timer `--:--`, chip Standby |
| Running | Timer countdown, chip Menghitung Mundur |
| Running kontinu | Teks **KONTINU**, chip Aktif Tanpa Batas Waktu |
| Menunggu setpoint | Chip **Menunggu Suhu Target** |
| Paused | Banner amber + tombol Resume |
| Command pending | Spinner di tombol + banner pending |
| Command sukses/gagal | Banner hijau/merah, auto-hide |
| Alarm | Toast + beep (tidak ada alarm banner terpisah) |

**Komponen lokal**

| Komponen | Fungsi | Status |
|---|---|---|
| `StatusCard` | Kartu status kecil dengan ikon + warna semantik | Dipakai |
| `MetricCard` | Kartu metrik dengan ikon | **Tidak dipakai** |
| `TempChart` | Grafik SVG real-time | Dipakai |
| `formatTimer` | Format `Xm Ys` | **Tidak dipakai** |
| `formatTimerDisplay` | Format `HH:MM:SS` / `MM:SS` | Dipakai |

---

### 4.4 Riwayat — `/history`

**Tujuan:** melihat arsip sesi pengeringan dari SQLite, memfilter, dan mengekspor CSV.

**Struktur halaman**

| # | Bagian | Komponen | Detail visual | Sumber |
|---|---|---|---|---|
| 1 | Header | Sticky header putih | Logo 40 px tanpa wordmark, judul **Riwayat Pengeringan** + subtitle, tombol **Dashboard**, email + role, tombol **Logout**. | `history/page.tsx` 246–276 |
| 2 | Page title | Judul + aksi | H2 serif **Arsip Sesi**, subtitle, tombol **Muat ulang** (outline) dan **Export CSV** (biru). | 279–305 |
| 3 | Filter | Kartu 4 kolom | Select **Status** (Semua, Sukses, Dihentikan, Error, Timeout, Terputus), input **Dari tanggal**, **Sampai tanggal**, tombol **Terapkan** (hitam) + **Reset** (outline). | 307–358 |
| 4 | Error banner | Alert merah | Pesan gagal memuat/export. | 360–365 |
| 5 | Tabel | Kartu + tabel | Header: jumlah sesi + halaman. Kolom: **Tanggal, Target, Suhu aktual, Timer, Durasi, Status, Operator**. | 367–447 |
| 6 | Status badge | Pill berwarna | Sukses (emerald), Dihentikan (amber), Error (merah), Timeout (oranye), Terputus (netral). Alasan selesai ditampilkan di bawah badge. | 22–47, 426–437 |
| 7 | Pagination | Footer tabel | Tombol **Sebelumnya / Berikutnya**, info halaman, catatan **WIB (Asia/Jakarta)**. 25 baris per halaman. | 449–469 |

**State yang perlu didesain**

| State | Tampilan |
|---|---|
| Loading | Spinner di tengah tabel |
| Empty | Teks **Belum ada sesi yang cocok dengan filter ini.** |
| Error | Banner merah |
| Ada data | Tabel + pagination |
| Auth loading | Spinner halaman penuh |
| Filter aktif | Nilai filter tetap tampil di form |

---

## 5. Inventaris Komponen Global

| Komponen | File | Varian / Props | Dipakai di |
|---|---|---|---|
| Root layout | `src/app/layout.tsx` | Font, metadata, favicon | Semua halaman |
| `Logo` | `src/components/Logo.tsx` | `size`, `showText`, `textClassName`, `className`, `href`, `priority` | Landing, Login, Dashboard, History |
| Tombol primer | Inline Tailwind | Biru `brand-600` → hover `brand-700` | Landing, Login, Dashboard, History |
| Tombol sekunder | Inline Tailwind | Outline `border-black/10` | Landing, Dashboard, History |
| Tombol bahaya | Inline Tailwind | Rose `rose-600` | Dashboard |
| Tombol sukses | Inline Tailwind | Emerald `emerald-600` | Dashboard |
| Input teks | Inline Tailwind | `rounded-lg/xl`, focus `border-brand-600` | Login, Dashboard, History |
| Select | Inline Tailwind | `rounded-lg`, border tipis | History |
| Card | Inline Tailwind | `bg-white border border-black/5 rounded-2xl/3xl` | Semua halaman |
| Status badge / pill | Inline Tailwind | Semantik (success/warning/error/info/neutral) | Dashboard, History, Landing |
| Alert / banner | Inline Tailwind | Info, success, warning, error | Login, Dashboard, History |
| Segmented control | Inline Tailwind | 2 opsi aktif/nonaktif | Dashboard |
| Tabel | Inline Tailwind | Header uppercase, hover row | History |
| Pagination | Inline Tailwind | Prev/next disabled | History |
| Grafik suhu | `TempChart` (lokal) | Data 60 titik, target line | Dashboard |
| Ikon | `lucide-react` | Activity, Gauge, TrendingUp, Mail, Phone, Instagram, Power, PowerOff, Play, CheckCircle, XCircle, Loader2, History, LogOut, Wifi, WifiOff, ArrowLeft, CalendarDays, Download, FileClock, RefreshCw, Search, ShieldAlert, Lock | Semua halaman |

---

## 6. Matriks State per Layar

| Layar | Default | Loading | Empty | Error | Offline | Sukses |
|---|---|---|---|---|---|---|
| Landing | ✓ | ✓ (telemetri) | — | — | — | — |
| Login | ✓ | ✓ | — | ✓ | — | redirect |
| Dashboard | ✓ (idle) | ✓ (auth) | — | ✓ (command) | ✓ (MQTT/ESP32) | ✓ (command) |
| History | ✓ | ✓ | ✓ | ✓ | — | — |

State tambahan dashboard: `running`, `paused`, `complete`, `stopped`, `timerWaitingForSetpoint`, `pendingCommand`, `alarm`.

---

## 7. Komponen yang Disarankan Menjadi Component Set di Figma

| Komponen | Varian yang disarankan |
|---|---|
| Navbar | Public (landing), App (dashboard/history), Mobile |
| Button | Primary, Secondary, Danger, Success, Ghost; Default / Hover / Focus / Disabled / Loading |
| Input | Text, Email, Password, Number, Date; Default / Focus / Error / Disabled |
| Select | Default / Focus / Open / Disabled |
| Card | Default, Elevated, Dark, Interactive |
| StatusCard | Success, Error, Info, Neutral |
| MetricCard | Thermal, Blue, Green |
| TimerCard | Standby, Counting, Waiting, Paused, Continuous, Complete |
| SegmentedControl | 2 opsi; Manual / Web |
| Alert | Info, Success, Warning, Error, Pending |
| StatusBadge | Success, Stopped, Error, Timeout, Interrupted |
| Table | Header, Row, Empty, Loading |
| Pagination | Default, Disabled |
| Chart | Empty, Live, Target line, Offline |
| Footer | Desktop, Mobile |
| Logo | Full (icon + wordmark), Icon only |
| Modal / ConfirmDialog | Belum ada di kode, disarankan untuk Stop/Emergency |

**Layar Figma yang perlu dibuat**

1. Landing — desktop 1440 px + mobile 390 px
2. Login — desktop + mobile
3. Dashboard — desktop + mobile, dengan state idle/running/paused/offline
4. History — desktop + mobile, dengan state data/empty/loading/error

---

## 8. Catatan untuk Redesign

1. **Batasan produk:** target suhu **1–60°C**, timer minimal 0.1 menit, timer mulai setelah target tercapai, stop berfungsi sebagai emergency stop.
2. **Data live:** landing melakukan polling 3 detik; dashboard memakai MQTT real-time. Desain harus punya state loading, stale, dan offline.
3. **Mobile:** landing belum punya hamburger menu; dashboard perlu susunan vertikal yang jelas untuk 5 status card + panel kontrol + grafik.
4. **Aksesibilitas:** saat ini focus state hanya terlihat di input (`focus:border-brand-600`); tombol belum punya `focus-visible` yang konsisten. Redesign sebaiknya menambahkan focus ring, kontras teks, dan target sentuh minimal 44 px.
5. **Konsistensi:** belum ada component library; banyak style duplikat. Ini kesempatan baik untuk membuat design system di Figma sekaligus.
6. **Fitur yang belum ada UI-nya:** manajemen user/admin, halaman pengaturan, registrasi, konfirmasi stop, alarm banner terpisah, dark mode.
7. **Kode mati:** `MetricCard` dan `formatTimer` di dashboard tidak dipakai; section Metrics di landing kosong.

---

## 9. Referensi Desain yang Ada

| File | Isi | Status |
|---|---|---|
| `docs/archive/design-guide.md` | Brief desain landing page (gaya editorial SaaS, palet, struktur) | Arsip |
| `../web v3 (iki semi fix)/Panduan Desain.md` | Versi asli brief desain landing | Referensi eksternal |
| `../FILE MD WEB/DESIGN_SYSTEM.md` | Design system: token, tipografi, komponen, status color, accessibility, responsive | Referensi eksternal |
| `../web v4/DESIGN_SYSTEM.md` | Duplikat design system | Referensi eksternal |
| `../UI web/ss web 1.png` | Screenshot template **Orbit** (inspirasi landing, bukan UI SAGARA) | Inspirasi |
| `../UI web/ss web 2.png` | Screenshot template **Onward** (inspirasi halaman event, bukan UI SAGARA) | Inspirasi |
| `../UI web/animasi countdown.tsx` | Contoh komponen animasi countdown | Referensi kode |
| `design-tokens/tokens.json` | Design token DTCG (warna, tipografi, spacing, radius, shadow) | Sumber token aktif |
| `design-tokens/README.md` | Cara import/export token ke Figma dan menerapkannya kembali ke kode | Panduan |

---

## 10. Impor Kode ke Figma

Figma **tidak bisa** mengimpor file `.tsx` / React / Tailwind secara langsung sebagai layer desain yang bisa diedit. Yang bisa dilakukan:

| Cara | Input | Hasil | Cocok untuk |
|---|---|---|---|
| **html.to.design** (plugin) | URL atau HTML | Layer Figma editable, text & style lokal | Landing, Login, History, Dashboard |
| **HTMLtoFigma / tomake.design / Anima / Builder.io** | URL, HTML, CSS, Tailwind | Layer editable | Alternatif plugin |
| **Browser capture / Chrome extension** | Halaman yang sedang terbuka, termasuk localhost & halaman login | Frame + text + shape editable | Dashboard yang butuh auth |
| **Figma Make** | Prompt / kode sebagai konteks | Prototype React, bukan layer desain | Eksperimen cepat, bukan redesign visual |
| **Manual rebuild** | Screenshot + token di dokumen ini | Komponen Figma paling rapi | Hasil akhir jangka panjang |

**Rekomendasi alur:**

1. Jalankan `npm run dev` di `sagara-web/`.
2. Capture halaman `/`, `/login`, `/dashboard`, `/history` memakai plugin HTML-to-Figma (untuk halaman login/dashboard gunakan browser extension agar bisa menembus auth).
3. Rapikan auto-layout, rename layer, dan buat component set memakai daftar di bagian 7.
4. Buat color styles & text styles dari token di bagian 3.
5. Simpan screenshot hasil capture sebagai frame **"Before"**, lalu desain ulang di frame **"After"**.

Catatan: konversi HTML → Figma hanya mengambil tampilan yang sedang dirender. State React (loading, error, paused, offline, alarm) **tidak ikut terimpor** dan harus dibuat manual sebagai varian.

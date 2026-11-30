Buat halaman landing page modern dan responsif untuk platform IoT "Smart Electric Furnace Pengering Genteng" menggunakan React, Tailwind CSS, dan Lucide Icons.

### 1. Gaya Desain & Visual (Design System)
- Aesthetic: Modern, minimalist, editorial SaaS tech style (mirip Vercel/Linear).
- Tipografi: Kombinasi font editorial serif yang elegan untuk headline utama (seperti 'Instrument Serif' atau 'Playfair Display') dan font clean sans-serif untuk teks body/UI ('Inter' atau 'Plus Jakarta Sans').
- Palet Warna:
  * Background utama: Off-white bersih / warm light gray (#F8F9FA atau #FAFAFA).
  * Teks utama: Charcoal pekat / soft black (#121212).
  * Aksen Utama: Blue | #17466f | Aksen utama |
| yellow | #ddd12b | Aksen sekunder |
  * Kartu (Cards): Rounded-2xl hingga rounded-3xl, border halus tipis (border-black/5), background putih solid dengan soft drop shadow.

### 2. Struktur Komponen & Tata Letak

#### Header / Navbar (Sticky, Backdrop Blur)
- Logo brand: "FurnaceIoT" dengan ikon api/gelombang panas minimalis.
- Navigasi: Menu links (Overview, Fitur Kontrol, Metrik Pengeringan, Panduan, Kontak).
- Bagian Kanan (Auth Action):
  * Tombol "Masuk" / "Login" (style/ text/ghost button atau subtle outline).
  * Tombol "Daftar" / "Register" (pill button hitam kontras dengan teks putih).

#### Hero Section
- Header serif besar: "Presisi Suhu Optimal. Hasil Pengeringan Genteng Maksimal."
- Subtitle: "Sistem monitoring dan kendali electric furnace otomatis berbasis IoT. Jaga kurva pemanasan stabil, hemat konsumsi daya, dan pantau kualitas genteng secara real-time dari mana saja."
- Dua CTA Button: "Buka Dashboard" (hitam pekat) dan "Pelajari Sistem" (outline halus).
- Main Visual Hero Container:
  * Frame besar rounded-3xl dengan background gelap dan efek ambient radiant heat (mesh gradient oranye/amber menyala halus di tengah).
  * Di dalam frame, tampilkan representasi UI widget interaktif: indikator suhu aktif (contoh: 180°C), status SSR (Active), grafik respons panas kurva PID, dan status kelembapan ruang genteng.

#### Metrik / Stats Row (Bento Grid 4 Kolom)
- Grid kartu statistik penting:
  1. "±1.5°C" — Deviasi stabilitas suhu target.
  2. "35%" — Penghematan konsumsi energi listrik.
  3. "2.500 pcs" — Kapasitas batch pengeringan per siklus.
  4. "99.9%" — Uptime telemetri kontrol perangkat.

#### Fitur & Sistem Kontrol (Bento Grid Layout)
- Kartu Fitur 1 (Kiri): Menu tab interaktif berisi opsi kurva pemanasan: Pre-heating, Constant Drying, Cooling Phase, serta status limit pengaman.
- Kartu Fitur 2 (Kanan): Banner kartu dengan visual gradien hangat menampilkan status multi-zona sensor suhu dan tombol setpoint cepat.
- Kartu Fitur 3: Integrasi sensor, notifikasi alert bila terjadi overheat, dan automasi pemutus darurat.

#### Alur Pengeringan Genteng (Process Steps)
- Tampilan 4 langkah linear bertahap dari pemuatan batch, pemanasan bertahap (ramping), penahanan suhu optimal (holding phase), hingga pendinginan aman agar genteng tidak retak.

#### Bottom Banner CTA
- Kotak memanjang rounded-3xl bernuansa gelap dengan efek amber thermal wave.
- Headline: "Tingkatkan Efisiensi Produksi Genteng Anda Hari Ini."
- Tombol: "Mulai Registrasi Perangkat" (warna putih dengan teks hitam).

#### Footer Lengkap
- Kolom 1: Profil ringkas platform IoT Electric Furnace dan hak cipta © 2026.
- Kolom 2: Navigasi cepat (Dokumentasi sistem, API sensor, status server).
- Kolom 3: Kontak & Dukungan
  * Email: sagara.karanggeneng@gmail.com (dilengkapi ikon Mail).
  * Contact Person / WhatsApp: +62 896-4431-8919 (dilengkapi ikon Phone/Message).
- Kolom 4: Media Sosial
  * Link Instagram (https://www.instagram.com/sagara.tech?obrf=ZDNlZDc0MzIxNw==)(ikon Instagram) menuju profil resmi.
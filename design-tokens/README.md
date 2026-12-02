# Design Tokens — SAGARA

Folder ini berisi **design token** aplikasi SAGARA untuk dipakai di Figma dan disinkronkan kembali ke kode.

> **Penting:** token JSON **bukan** file desain lengkap. Yang masuk token hanya fondasi visual. Layout, komponen, state, dan interaksi tetap harus diimpor/dibuat terpisah.

---

## 1. Apa yang Masuk Token vs Tidak

| ✅ Masuk token JSON | ❌ Tidak masuk token JSON |
|---|---|
| Warna (brand, accent, neutral, semantic) | Layout halaman / posisi section |
| Font family, size, weight, line height | Komponen (navbar, card, tabel, chart) |
| Spacing | State (loading, error, paused, offline) |
| Border radius | Interaksi & animasi |
| Shadow / glow | Konten teks, gambar, ikon |
| Border width, opacity (bisa ditambah) | Grafik SVG dan data live |
| | Aturan responsive per section |

Jadi alurnya:

```
tokens.json  → fondasi visual (warna, font, spacing, radius, shadow)
Figma        → layout + komponen + state
Kode         → implementasi ulang layout/komponen memakai token
```

---

## 2. Struktur Folder

```
design-tokens/
├── tokens.json                  # sumber token (format DTCG / W3C)
├── build.mjs                    # generator Tailwind theme + CSS variables
├── README.md
└── generated/
    ├── tailwind-theme.ts        # otomatis, jangan edit manual
    └── tokens.css               # otomatis, jangan edit manual
```

Generate ulang:

```bash
npm run tokens
```

atau:

```bash
node design-tokens/build.mjs
```

---

## 3. Import Token ke Figma

### Opsi A — Tokens Studio (disarankan)

1. Install plugin **Tokens Studio for Figma**.
2. Buka plugin → **Import** → pilih `design-tokens/tokens.json`.
3. Format yang dipakai adalah **DTCG / W3C Design Tokens** (`$value` + `$type`).
4. Setelah masuk, token bisa dipakai untuk membuat:
   - Color styles / Figma Variables
   - Text styles
   - Spacing & radius
   - Shadow styles
5. Setelah redesign selesai, lakukan **Export** dari Tokens Studio dan timpa `design-tokens/tokens.json`.

### Opsi B — Figma Variables native

Figma Variables punya format JSON sendiri. File `tokens.json` di folder ini **tidak** langsung cocok untuk menu import Variables native. Gunakan Tokens Studio sebagai jembatan, atau konversi lewat plugin token.

### Yang perlu dibuat manual di Figma

- Frame desktop 1440 px dan mobile 390 px
- Component set (Button, Input, Card, StatusBadge, TimerCard, dll.)
- Varian state (loading, error, paused, offline, alarm)
- Layout dan auto-layout per halaman

Daftar layar dan komponen ada di [`../docs/UI_INVENTORY.md`](../docs/UI_INVENTORY.md).

---

## 4. Setelah Redesign Selesai — Cara Menerapkan ke Web

### Langkah 1 — Export token dari Figma

Di Tokens Studio:

```
Export → pilih tokens.json → timpa file design-tokens/tokens.json
```

Atau edit `design-tokens/tokens.json` manual jika hanya mengubah beberapa nilai.

### Langkah 2 — Generate ulang file turunan

```bash
npm run tokens
```

Ini memperbarui:

- `design-tokens/generated/tailwind-theme.ts`
- `design-tokens/generated/tokens.css`

### Langkah 3 — Hubungkan ke Tailwind (sekali saja)

Edit `tailwind.config.ts`:

```ts
import type { Config } from 'tailwindcss'
import { theme as sagaraTheme } from './design-tokens/generated/tailwind-theme'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      ...sagaraTheme,
    },
  },
  plugins: [],
}

export default config
```

Setelah ini, class seperti `bg-brand-600`, `text-foreground`, `bg-background`, `border-border`, `shadow-brand-glow` otomatis mengikuti token.

### Langkah 4 — Pakai CSS variables (opsional)

Jika ingin token juga tersedia sebagai CSS variable, import file hasil generate di `src/app/globals.css`:

```css
@import "../../design-tokens/generated/tokens.css";

@tailwind base;
@tailwind components;
@tailwind utilities;
```

Contoh pemakaian:

```css
body {
  background: var(--color-background);
  color: var(--color-foreground);
}
```

### Langkah 5 — Terapkan desain baru ke komponen

Token hanya mengubah **fondasi**. Layout dan komponen harus diimplementasikan ulang di:

| File | Yang diperbarui |
|---|---|
| `src/app/layout.tsx` | Font, metadata |
| `src/app/globals.css` | Base style, background, teks |
| `src/app/page.tsx` | Navbar, hero, panel telemetri, fitur, alur, CTA, footer |
| `src/app/login/page.tsx` | Card login, input, alert, tombol |
| `src/app/dashboard/page.tsx` | Header, status card, timer, panel kontrol, chart |
| `src/app/history/page.tsx` | Header, filter, tabel, pagination |
| `src/components/Logo.tsx` | Logo & wordmark |

Gunakan Figma **Dev Mode** untuk melihat ukuran, spacing, dan warna. Jangan salin kode hasil generate plugin secara mentah — sambungkan kembali ke logic yang sudah ada (MQTT, Firebase, API history).

### Langkah 6 — Verifikasi

```bash
npm run dev
```

Cek:

- [ ] Warna, font, radius, shadow sudah sama dengan Figma
- [ ] Layout desktop 1440 px
- [ ] Tablet 768 px
- [ ] Mobile 390 px
- [ ] State loading, error, empty, offline, paused
- [ ] Login Firebase
- [ ] Koneksi MQTT & kontrol furnace
- [ ] Riwayat & export CSV
- [ ] `npm run build` sukses

---

## 5. Mapping Token → Tailwind

| Token | Class Tailwind | Contoh |
|---|---|---|
| `color.brand.600` | `bg-brand-600`, `text-brand-600`, `border-brand-600` | Tombol primer |
| `color.accent.400` | `bg-accent-400`, `text-accent-400` | Tombol CTA |
| `color.semantic.background` | `bg-background` | Latar halaman |
| `color.semantic.surface` | `bg-surface` | Kartu |
| `color.semantic.text-primary` | `text-foreground` | Teks utama |
| `color.semantic.text-secondary` | `text-muted` | Subtitle |
| `color.semantic.border` | `border-border` | Border kartu |
| `color.semantic.thermal` | `text-thermal`, `bg-thermal` | Suhu aktual |
| `color.semantic.success` | `text-success`, `bg-success` | Status sukses |
| `color.semantic.warning` | `text-warning` | Jeda/peringatan |
| `color.semantic.danger` | `text-danger` | Error/stop |
| `fontFamily.display` | `font-display`, `font-serif` | Heading |
| `fontFamily.body` | `font-sans` | Body/UI |
| `radius.3xl` | `rounded-3xl` | Kartu utama |
| `shadow.brand-glow` | `shadow-brand-glow` | Panel hero |

---

## 6. Catatan

1. **Token tidak menggantikan redesign.** Figma tetap tempat mendesain layout dan komponen.
2. **Jangan edit `generated/` manual.** Edit `tokens.json`, lalu jalankan `npm run tokens`.
3. **Jangan ubah batasan produk.** Target suhu tetap **1–60°C**, timer minimal 0.1 menit, stop = emergency stop.
4. **State React tidak ikut dari Figma.** Semua state harus diimplementasikan manual di TSX.
5. **Simpan file ini di Git** agar riwayat perubahan token terlacak.

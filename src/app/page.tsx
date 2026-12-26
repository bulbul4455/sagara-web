'use client'

import Link from 'next/link'
import { Activity, Gauge, TrendingUp, Mail, Phone, Instagram } from 'lucide-react'
import Logo from '@/components/Logo'
import { useEffect, useState } from 'react'

interface PublicTelemetry {
  temp: number
  targetTemp: number
  heaterOn: boolean
  sensorOk: boolean
  mode: 'manual' | 'web'
  processState: 'idle' | 'running' | 'paused' | 'complete' | 'stopped' | 'error'
  duty: number
  timestamp: number
}

export default function LandingPage() {
  const [telemetry, setTelemetry] = useState<PublicTelemetry | null>(null)

  useEffect(() => {
    const fetchTelemetry = async () => {
      try {
        const res = await fetch('/api/telemetry/public', { cache: 'no-store', signal: AbortSignal.timeout(2800) })
        setTelemetry(res.ok ? await res.json() : null)
      } catch {
        setTelemetry(null)
      }
    }

    fetchTelemetry()
    const interval = setInterval(fetchTelemetry, 3000)
    return () => clearInterval(interval)
  }, [])

  const statusText = !telemetry ? '--' : telemetry.heaterOn ? 'AKTIF' : 'NONAKTIF'
  const processText = 
    !telemetry ? 'TANPA DATA' :
    telemetry.processState === 'running' ? 'BERJALAN' :
    telemetry.processState === 'paused' ? 'DIJEDA' :
    telemetry.processState === 'idle' ? 'STANDBY' : 
    telemetry.processState === 'complete' ? 'SELESAI' :
    telemetry.processState === 'stopped' ? 'DIHENTIKAN' :
    telemetry.processState === 'error' ? 'ERROR' :
    String(telemetry.processState).toUpperCase()
  const modeText = !telemetry ? '--' : telemetry.mode === 'web' ? 'Web Control' : 'Manual'

  return (
    <div className="min-h-screen">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 backdrop-blur-xl bg-white/80 border-b border-black/5">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Logo href="/" size={40} priority />
          <div className="hidden md:flex items-center gap-8">
            <a href="#beranda" className="text-sm hover:text-brand-600 relative group transition-colors">
              Beranda
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-brand-600 transition-all duration-300 group-hover:w-full" />
            </a>
            <a href="#tentang" className="text-sm hover:text-brand-600 relative group transition-colors">
              Tentang Alat
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-brand-600 transition-all duration-300 group-hover:w-full" />
            </a>
            <a href="#kontak" className="text-sm hover:text-brand-600 relative group transition-colors">
              Kontak
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-brand-600 transition-all duration-300 group-hover:w-full" />
            </a>
          </div>
          <Link 
            href="/login"
            className="px-4 py-2 rounded-lg border border-black/10 hover:border-brand-600 hover:text-brand-600 text-sm transition-colors"
          >
            Login Operator
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section id="beranda" className="max-w-7xl mx-auto px-6 py-12">
        <div className="text-center mb-12">
          <h1 className="text-5xl md:text-7xl font-normal font-serif tracking-normal text-neutral-900 leading-[1.15] mb-6">
            Presisi Suhu Optimal.<br />
            <span className="italic">Hasil Pengeringan</span><br />
            Genteng Maksimal.
          </h1>
          <p className="text-lg md:text-xl text-black/60 max-w-3xl mx-auto mb-8">
            Sistem monitoring dan kendali electric furnace otomatis berbasis IoT. 
            Jaga kurva pemanasan stabil, hemat konsumsi daya, dan pantau kualitas 
            genteng secara real-time dari mana saja.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link 
              href="/dashboard"
              className="px-6 py-3 bg-brand-600 text-white rounded-xl hover:bg-brand-700 transition-colors"
            >
              Buka Dashboard
            </Link>
            <a 
              href="#tentang"
              className="px-6 py-3 border border-black/10 rounded-xl hover:border-accent-500 transition-colors"
            >
              Pelajari Sistem
            </a>
          </div>
        </div>

        {/* Visual Hero */}
        <div className="relative rounded-3xl bg-gradient-to-br from-black via-brand-900 to-black p-12 brand-glow overflow-hidden">
          <div className="brand-gradient absolute inset-0" />
          <div className="relative z-10 grid md:grid-cols-3 gap-6">
            <div className="bg-white/5 backdrop-blur border border-white/10 rounded-2xl p-6">
              <div className="text-accent-300 mb-2">Suhu Aktual</div>
              <div className="text-5xl font-bold text-white font-sans tabular-nums">
                {telemetry?.sensorOk ? `${telemetry.temp.toFixed(1)}°C` : '--'}
              </div>
              <div className="text-white/60 text-sm mt-2">
                Target: {telemetry?.targetTemp?.toFixed(1) || '--'}°C
              </div>
            </div>
            <div className="bg-white/5 backdrop-blur border border-white/10 rounded-2xl p-6">
              <div className="text-accent-300 mb-2">Status</div>
              <div className={`text-2xl font-bold ${telemetry?.heaterOn ? 'text-green-400' : 'text-white/60'}`}>
                {statusText}
              </div>
              <div className="text-white/60 text-sm mt-2">
                Duty Cycle: {telemetry ? `${telemetry.duty.toFixed(1)}%` : '--'}
              </div>
            </div>
            <div className="bg-white/5 backdrop-blur border border-white/10 rounded-2xl p-6">
              <div className="text-accent-300 mb-2">Proses</div>
              <div className={`text-2xl font-bold ${telemetry ? 'text-white' : 'text-white/40'}`}>
                {processText}
              </div>
              <div className="text-white/60 text-sm mt-2">Mode: {modeText}</div>
            </div>
          </div>
        </div>
      </section>

      <section id="tentang" aria-labelledby="panduan" className="max-w-7xl mx-auto px-6 py-12 scroll-mt-16">
        <h2 id="panduan" className="text-4xl md:text-5xl font-normal font-serif text-neutral-900 text-center mb-8">Prosedur Penggunaan Alat</h2>
        <div className="bg-white border border-black/5 rounded-3xl p-5 md:p-8">
          <div className="grid md:grid-cols-2 gap-7 md:gap-12 text-sm md:text-base leading-relaxed text-neutral-700">
            <div>
              <h3 className="text-2xl font-serif text-brand-600 mb-4">Persiapan alat</h3>
              <ol className="list-decimal pl-6 space-y-3 marker:text-brand-600 marker:font-bold">
                <li>Pastikan sakelar alat dalam posisi mati dan alat terhubung ke sumber listrik.</li>
                <li>Buka pintu panel listrik dan naikkan tuas MCB ke posisi <strong>ON</strong>. Jangan sentuh kabel atau terminal listrik.</li>
                <li>Tutup pintu panel, lalu nyalakan sakelar alat.</li>
              </ol>
            </div>
            <div>
              <h3 className="text-2xl font-serif text-brand-600 mb-4">Pengaturan pemanasan</h3>
              <ol start={4} className="list-decimal pl-6 space-y-3 marker:text-brand-600 marker:font-bold">
                <li>Buka situs web atau aplikasi SAGARA.</li>
                <li>Masuk dengan akun yang telah diberi akses oleh admin.</li>
                <li>Pilih <strong>Web Control</strong>. Masukkan suhu target, tekan <strong>Set</strong>, lalu isi durasi pengeringan dalam menit.</li>
                <li>Periksa kembali suhu dan durasi, lalu tekan <strong>Mulai Pemanasan</strong>.</li>
              </ol>
            </div>
          </div>
          <aside className="mt-6 rounded-2xl bg-red-50 text-red-900 p-4 text-sm leading-relaxed">
            <strong>Jika alat bermasalah:</strong> segera tekan tombol <strong>Emergency</strong> pada alat, lalu putuskan aliran listrik dari sumber utama jika aman dilakukan.
          </aside>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-7xl mx-auto px-6 py-12">
        <h2 className="text-4xl md:text-5xl font-normal font-serif tracking-normal text-neutral-900 text-center mb-8">Fitur & Sistem Kontrol</h2>
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          <div className="bg-white border border-black/5 rounded-3xl p-8">
            <Activity className="w-10 h-10 text-brand-600 mb-4" />
            <h3 className="text-2xl font-normal font-serif mb-4">Profil Pemanasan Adaptif</h3>
            <div className="space-y-3">
              <PhaseItem phase="Pre-heating" desc="Pemanasan bertahap aman" />
              <PhaseItem phase="Constant Drying" desc="Suhu stabil optimal" />
            </div>
          </div>
          <div className="bg-white border border-black/5 rounded-3xl p-8">
            <Gauge className="w-10 h-10 mb-4 text-orange-600" />
            <h3 className="text-2xl font-normal font-serif text-neutral-900 mb-4">Multi-Zona Sensor</h3>
            <p className="text-neutral-600 mb-4 text-sm leading-relaxed">
              Sensor DS18B20 presisi tinggi dengan monitoring real-time. 
            </p>
          </div>
        </div>
        <div className="bg-white border border-black/5 rounded-3xl p-8">
          <TrendingUp className="w-10 h-10 text-brand-600 mb-4" />
          <h3 className="text-2xl font-normal font-serif mb-4">Peringatan & Notifikasi</h3>
          <p className="text-black/60">
            Saat terhubung ke alat, dasbor web menampilkan peringatan jika suhu terlalu tinggi atau sensor bermasalah.
            Operator yang memulai pemanasan dapat mengaktifkan notifikasi di aplikasi Android untuk mengetahui saat timer selesai.
          </p>
        </div>
      </section>

      {/* Process Steps */}
      <section className="max-w-7xl mx-auto px-6 py-12">
        <h2 className="text-4xl md:text-5xl font-normal font-serif tracking-normal text-neutral-900 text-center mb-8">Alur Pengeringan Genteng</h2>
        <div className="grid md:grid-cols-3 gap-6">
          <StepCard num="1" title="Pemuatan" desc="Masukkan genteng ke ruang pengering." />
          <StepCard num="2" title="Pemanasan" desc="Alat menaikkan suhu hingga mencapai target." />
          <StepCard num="3" title="Pengeringan" desc="Timer mulai menghitung mundur saat suhu target tercapai." />
        </div>
      </section>

      {/* CTA Banner */}
      <section className="max-w-7xl mx-auto px-6 py-12">
        <div className="bg-gradient-to-br from-black via-brand-900 to-black rounded-3xl p-12 text-center brand-glow relative overflow-hidden">
          <div className="brand-gradient absolute inset-0" />
          <div className="relative z-10">
            <h2 className="text-4xl md:text-5xl font-normal font-serif tracking-normal text-white mb-4">
              Tingkatkan Efisiensi Produksi Genteng Anda Hari Ini
            </h2>
            <p className="text-white/80 mb-6 max-w-2xl mx-auto">
              Sistem IoT terintegrasi untuk kontrol furnace yang presisi dan monitoring real-time
            </p>
            <Link 
              href="/login"
              className="inline-block px-8 py-3 bg-accent-400 text-black rounded-xl font-medium hover:bg-accent-300 transition-colors"
            >
              Mulai Sekarang
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="kontak" className="border-t border-black/5 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-12">
          <div className="grid md:grid-cols-4 gap-8">
            <div>
              <Logo size={40} className="mb-4" />
              <p className="text-sm text-black/60">
                Platform IoT Electric Furnace untuk kontrol dan monitoring pengeringan genteng presisi tinggi.
              </p>
            </div>
            <div>
              <h4 className="font-bold mb-4">Navigasi</h4>
              <div className="space-y-2 text-sm text-black/60">
                <div><a href="#beranda" className="hover:text-brand-600">Beranda</a></div>
                <div><a href="#tentang" className="hover:text-brand-600">Tentang Alat</a></div>
                <div><a href="/dashboard" className="hover:text-brand-600">Dashboard</a></div>
              </div>
            </div>
            <div>
              <h4 className="font-bold mb-4">Kontak & Dukungan</h4>
              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-2 text-black/60">
                  <Mail className="w-4 h-4" />
                  <a href="mailto:sagara.karanggeneng@gmail.com" className="hover:text-brand-600">
                    sagara.karanggeneng@gmail.com
                  </a>
                </div>
                <div className="flex items-center gap-2 text-black/60">
                  <Phone className="w-4 h-4" />
                  <a href="https://wa.me/6289644318919" className="hover:text-brand-600">
                    +62 896-4431-8919
                  </a>
                </div>
              </div>
            </div>
            <div>
              <h4 className="font-bold mb-4">Media Sosial</h4>
              <div className="flex items-center gap-2">
                <a 
                  href="https://www.instagram.com/sagara.tech?obrf=ZDNlZDc0MzIxNw=="
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 border border-black/10 rounded-lg hover:border-brand-600 hover:text-brand-600 transition-colors"
                >
                  <Instagram className="w-5 h-5" />
                </a>
              </div>
            </div>
          </div>
          <div className="mt-12 pt-8 border-t border-black/5 text-center text-sm text-black/60">
            © 2026 SAGARA. Hak cipta dilindungi.
          </div>
        </div>
      </footer>
    </div>
  )
}

function PhaseItem({ phase, desc }: { phase: string; desc: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-2 h-2 bg-accent-400 rounded-full mt-2" />
      <div>
        <div className="font-medium">{phase}</div>
        <div className="text-sm text-black/60">{desc}</div>
      </div>
    </div>
  )
}

function StepCard({ num, title, desc }: { num: string; title: string; desc: string }) {
  return (
    <div className="bg-white border border-black/5 rounded-2xl p-6">
      <div className="w-12 h-12 bg-brand-600 text-white rounded-xl flex items-center justify-center font-bold text-xl mb-4">
        {num}
      </div>
      <h3 className="font-normal font-serif text-xl mb-2">{title}</h3>
      <p className="text-sm text-black/60">{desc}</p>
    </div>
  )
}

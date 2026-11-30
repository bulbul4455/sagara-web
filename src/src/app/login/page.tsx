'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { Mail, Lock, Loader2, ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import Logo from '@/components/Logo'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [denied, setDenied] = useState(false)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('denied')) {
      setDenied(true)
    }
  }, [])

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      await signInWithEmailAndPassword(auth, email, password)
      router.push('/dashboard')
    } catch (err: any) {
      setError('Login gagal. Periksa email dan password Anda.')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleLogin = async () => {
    setLoading(true)
    setError('')

    try {
      const provider = new GoogleAuthProvider()
      await signInWithPopup(auth, provider)
      router.push('/dashboard')
    } catch (err: any) {
      setError('Login Google gagal.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Logo href="/" size={56} textClassName="font-bold text-2xl" className="justify-center mb-6" priority />
          <h1 className="text-3xl md:text-4xl font-normal font-serif tracking-normal text-neutral-900 mb-2">Login Operator</h1>
          <p className="text-black/60">Masuk untuk mengakses dashboard kontrol</p>
        </div>

        <div className="bg-white border border-black/5 rounded-3xl p-8">
          {denied && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0" />
                <div>
                  <div className="font-medium">Akses ditolak</div>
                  <p className="mt-1 text-amber-700">
                    Akun ini belum diotorisasi sebagai Admin atau Operator.
                    Hubungi administrator untuk pendaftaran role.
                  </p>
                  <button
                    onClick={() => signOut(auth)}
                    className="mt-2 underline underline-offset-2 hover:text-amber-900"
                  >
                    Keluar dari akun ini
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
              {error}
            </div>
          )}

          <div className="mb-6 p-4 bg-brand-50 border border-brand-200 rounded-xl text-sm text-black/70">
            Akun operator dan admin harus didaftarkan manual oleh administrator sistem.
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-2">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-black/40" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 border border-black/10 rounded-xl focus:outline-none focus:border-brand-600"
                  placeholder="operator@sagara.com"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-black/40" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 border border-black/10 rounded-xl focus:outline-none focus:border-brand-600"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-brand-600 text-white rounded-xl hover:bg-brand-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-5 h-5 animate-spin" />}
              {loading ? 'Memproses...' : 'Login dengan Email'}
            </button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-black/10" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-white text-black/60">Atau</span>
            </div>
          </div>

          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-3 border border-black/10 rounded-xl hover:border-brand-600 hover:text-brand-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-5 h-5 animate-spin" />}
            Login dengan Google
          </button>
        </div>

        <div className="text-center mt-6">
          <Link href="/" className="text-sm text-black/60 hover:text-brand-600">
            ← Kembali ke beranda
          </Link>
        </div>
      </div>
    </div>
  )
}

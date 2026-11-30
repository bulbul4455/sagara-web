#!/usr/bin/env node
/**
 * SAGARA - Set Firebase custom claims (role) untuk user.
 *
 * Pemakaian:
 *   node scripts/set-role.mjs operator@sagara.com operator
 *   node scripts/set-role.mjs admin@sagara.com admin
 *   node scripts/set-role.mjs operator@sagara.com none    # cabut akses
 *
 * Script ini memakai kredensial FIREBASE_ADMIN_* dari file .env.
 * Jalankan dari root project.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

function loadEnv() {
  const envPath = path.join(root, '.env')
  if (!fs.existsSync(envPath)) {
    console.error('ERROR: file .env tidak ditemukan di', envPath)
    process.exit(1)
  }

  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const idx = trimmed.indexOf('=')
    if (idx === -1) continue

    const key = trimmed.slice(0, idx).trim()
    let value = trimmed.slice(idx + 1).trim()

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }

    if (process.env[key] === undefined) process.env[key] = value
  }
}

const VALID_ROLES = ['admin', 'operator', 'none']

async function main() {
  const [email, role] = process.argv.slice(2)

  if (!email || !role) {
    console.log('Pemakaian: node scripts/set-role.mjs <email> <admin|operator|none>')
    process.exit(1)
  }

  if (!VALID_ROLES.includes(role)) {
    console.error(`Role tidak valid: "${role}". Pilih: ${VALID_ROLES.join(', ')}`)
    process.exit(1)
  }

  loadEnv()

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n')

  if (!projectId || !clientEmail || !privateKey) {
    console.error('ERROR: FIREBASE_ADMIN_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY belum diisi di .env')
    process.exit(1)
  }

  if (!privateKey.includes('BEGIN PRIVATE KEY')) {
    console.error('ERROR: FIREBASE_ADMIN_PRIVATE_KEY tidak valid (bukan PEM private key).')
    process.exit(1)
  }

  const app = initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) })
  const auth = getAuth(app)

  try {
    const user = await auth.getUserByEmail(email)
    const claims = role === 'none' ? {} : { role }

    await auth.setCustomUserClaims(user.uid, claims)

    // Paksa token lama tidak dipakai lagi (custom claims baru ikut di token berikutnya).
    await auth.revokeRefreshTokens(user.uid)

    console.log('--------------------------------------------------')
    console.log('BERHASIL')
    console.log('  Email :', user.email)
    console.log('  UID   :', user.uid)
    console.log('  Role  :', role === 'none' ? '(dicabut)' : role)
    console.log('--------------------------------------------------')
    console.log('User harus logout lalu login ulang agar role aktif.')
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      console.error(`ERROR: user dengan email "${email}" belum ada.`)
      console.error('Buat dulu di Firebase Console > Authentication > Users > Add user.')
    } else {
      console.error('ERROR:', err.message)
    }
    process.exit(1)
  }
}

main()

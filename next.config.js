/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb'
    },
    // better-sqlite3 is a native module. Keep it outside the Next.js bundle
    // so `require('better-sqlite3')` resolves the compiled binary normally.
    serverComponentsExternalPackages: ['better-sqlite3']
  }
}

module.exports = nextConfig

import type { NextConfig } from 'next'

const config: NextConfig = {
  output: 'standalone',
  // the bookings must never end up in a build
  outputFileTracingExcludes: { '/*': ['./data/**', './.env*', './tests/**', './docs/**'] },
  // sharp loads its image library at run time: the tracer does not see all of it
  outputFileTracingIncludes: { '/*': ['./node_modules/@img/**/*'] },
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  // pictures are made small when they are uploaded: the resizer would only be one more thing open to strangers
  images: { unoptimized: true },
  reactStrictMode: true,
  // the page's own headers (CSP and the rest) are set in proxy.ts: they depend on the settings
  headers: async () => [
    { source: '/:path*', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }] },
    { source: '/embed.js', headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }, { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' }] },
  ],
}
export default config

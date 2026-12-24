import { readFile } from '@/lib/files'

/** An uploaded picture. Names never repeat, so it may be cached for good; an svg opened by itself can run nothing. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const f = await readFile((await params).name)
  if (!f) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(f.data), {
    headers: {
      'Content-Type': f.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox", 'Cross-Origin-Resource-Policy': 'cross-origin',
    },
  })
}

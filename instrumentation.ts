/**
 * The service's own clock: every half a minute the server asks itself to send reminders and letters. Through a
 * route, so the work runs in the app's normal server code. Turn it off with WORKER=0 (a second copy for tests).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build' || process.env.WORKER === '0') return
  const port = process.env.PORT || '3000'
  const beat = async () => {
    try {
      const { tickToken } = await import('./lib/tick-token')
      await fetch(`http://127.0.0.1:${port}/api/tick`, { method: 'POST', headers: { authorization: `Bearer ${tickToken()}` }, signal: AbortSignal.timeout(60_000) })
    } catch { /* the server is still starting, or stopping */ }
  }
  setTimeout(beat, 5_000).unref()
  setInterval(beat, 30_000).unref()
}

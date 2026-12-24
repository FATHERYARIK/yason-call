import { randomBytes } from 'node:crypto'

/** Known only to this process: made at its start, shared through globalThis by the timer and the route. */
const g = globalThis as unknown as { __tick?: string }
export const tickToken = () => (g.__tick ??= randomBytes(32).toString('hex'))

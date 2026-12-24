import 'server-only'
import { AccessToken, RoomServiceClient, TrackSource, WebhookReceiver } from 'livekit-server-sdk'
import { LIVEKIT, livekitReady } from './env'

/**
 * LiveKit carries the video. Rooms are made only here (the server's config has auto_create off), so a pass alone
 * opens nothing; a pass is for one room and one person and is good for ten minutes to come in with.
 */
const g = globalThis as unknown as { __rooms?: RoomServiceClient; __hooks?: WebhookReceiver }
export const rooms = () => (g.__rooms ??= new RoomServiceClient(LIVEKIT.url, LIVEKIT.key, LIVEKIT.secret, { requestTimeout: 8 }))
export const hooks = () => (g.__hooks ??= new WebhookReceiver(LIVEKIT.key, LIVEKIT.secret))
export { livekitReady }

export const openRoom = (code: string, maxPeople: number) => rooms().createRoom({ name: code, emptyTimeout: 600, departureTimeout: 60, maxParticipants: maxPeople })
export const inRoom = (code: string) => rooms().listParticipants(code).catch(() => [])

export function joinToken(o: { code: string; identity: string; name: string; host: boolean }) {
  const t = new AccessToken(LIVEKIT.key, LIVEKIT.secret, { identity: o.identity, name: o.name, ttl: '10m', attributes: o.host ? { host: '1' } : {} })
  t.addGrant({
    room: o.code, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true, canUpdateOwnMetadata: false,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO],
  })
  return t.toJwt()
}

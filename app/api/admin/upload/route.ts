import { currentUser } from '@/lib/auth'
import { APP_URL } from '@/lib/env'
import { FILE_KINDS, MAX_FILE, saveFile, type FileKind } from '@/lib/files'
import { done, fail, readBody } from '@/lib/http'

/** A picture as it is in the body of the request; the answer is the name it got. */
export async function POST(req: Request) {
  if (req.headers.get('origin') !== new URL(APP_URL).origin && process.env.NODE_ENV === 'production') return fail('invalid')
  if (!(await currentUser())) return fail('auth')
  const kind = new URL(req.url).searchParams.get('kind') as FileKind
  if (!FILE_KINDS.includes(kind) || req.headers.get('content-type') !== 'application/octet-stream') return fail('file')
  const data = await readBody(req, MAX_FILE), name = data && (await saveFile(kind, data))
  return name ? done({ name }) : fail('file')
}

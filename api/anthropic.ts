// Optional Vercel Edge Function: forwards Claude API calls from the app and
// adds your API key on the server, so the key never ships to phones.
//
// Set these environment variables in Vercel:
//   ANTHROPIC_API_KEY  your Claude API key (required)
//   APP_PASSCODE       any phrase; the app must send it (recommended, so
//                      strangers can't spend your credits)
//
// vercel.json rewrites /api/anthropic/<path> to /api/anthropic?path=<path>.

export const config = { runtime: 'edge' }

const ALLOWED_PATHS = new Set(['v1/messages'])

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  const key = process.env.ANTHROPIC_API_KEY
  if (!key) return json(500, 'ANTHROPIC_API_KEY is not set on the server.')

  const passcode = process.env.APP_PASSCODE
  if (passcode && req.headers.get('x-app-passcode') !== passcode) {
    return json(401, 'Wrong server passcode. Check it in the app settings.')
  }

  const path = new URL(req.url).searchParams.get('path') ?? ''
  if (!ALLOWED_PATHS.has(path)) return json(404, 'Unknown endpoint.')

  const headers = new Headers()
  headers.set('content-type', 'application/json')
  headers.set('x-api-key', key)
  headers.set('anthropic-version', req.headers.get('anthropic-version') ?? '2023-06-01')
  const beta = req.headers.get('anthropic-beta')
  if (beta) headers.set('anthropic-beta', beta)

  // duplex is required by fetch when streaming a request body.
  const init = { method: 'POST', headers, body: req.body, duplex: 'half' } as RequestInit
  const upstream = await fetch(`https://api.anthropic.com/${path}`, init)

  const out = new Headers()
  for (const h of ['content-type', 'request-id', 'retry-after', 'x-should-retry']) {
    const v = upstream.headers.get(h)
    if (v) out.set(h, v)
  }
  return new Response(upstream.body, { status: upstream.status, headers: out })
}

function json(status: number, message: string) {
  return new Response(JSON.stringify({ type: 'error', error: { type: 'proxy_error', message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

// Vercel Edge Function: reads sheet music with Claude using the app owner's
// API key, so people using Cue never have to enter one.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   ANTHROPIC_API_KEY  your Claude API key (required)
//   ANTHROPIC_MODEL    optional, defaults to claude-opus-5-5
//   ALLOWED_ORIGINS    optional, comma-separated extra origins (e.g. a custom domain)
//
// Because the key is shared, this endpoint only accepts what Cue sends: one
// sheet-music page image per request, from Cue's own web address, with a capped
// output size. It can't be used as a general Claude endpoint.
//
// vercel.json rewrites /api/anthropic/<path> to /api/anthropic?path=<path>.

export const config = { runtime: 'edge' }

const MAX_BODY_BYTES = 6 * 1024 * 1024
const MAX_OUTPUT_TOKENS = 64000

interface Block {
  type?: string
}
interface Body {
  messages?: { role?: string; content?: Block[] | string }[]
  tools?: unknown
  mcp_servers?: unknown
  [k: string]: unknown
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json(405, 'Method not allowed.')

  const path = new URL(req.url).searchParams.get('path') ?? ''
  if (path !== 'v1/messages') return json(404, 'Unknown endpoint.')

  if (!originAllowed(req)) return json(403, 'Requests are only accepted from the Cue app.')

  const key = process.env.ANTHROPIC_API_KEY
  if (!key) return json(503, 'ANTHROPIC_API_KEY is not set on the server.')

  const raw = await req.text()
  if (raw.length > MAX_BODY_BYTES) return json(413, 'That page image is too large.')

  let body: Body
  try {
    body = JSON.parse(raw) as Body
  } catch {
    return json(400, 'Invalid request.')
  }

  // Only a single-turn request that carries a page image.
  const msgs = body.messages
  const content = msgs?.length === 1 && Array.isArray(msgs[0].content) ? msgs[0].content : null
  const images = content?.filter((b) => b?.type === 'image').length ?? 0
  if (!content || images !== 1 || content.some((b) => b?.type !== 'image' && b?.type !== 'text')) {
    return json(400, 'Only sheet-music page requests are accepted.')
  }
  if (body.tools || body.mcp_servers) return json(400, 'Only sheet-music page requests are accepted.')

  body.model = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5'
  const requested = typeof body.max_tokens === 'number' ? body.max_tokens : MAX_OUTPUT_TOKENS
  body.max_tokens = Math.min(requested, MAX_OUTPUT_TOKENS)

  const headers = new Headers({
    'content-type': 'application/json',
    'x-api-key': key,
    'anthropic-version': req.headers.get('anthropic-version') ?? '2023-06-01',
  })
  const beta = req.headers.get('anthropic-beta')
  if (beta) headers.set('anthropic-beta', beta)

  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })

  const out = new Headers()
  for (const h of ['content-type', 'request-id', 'retry-after', 'x-should-retry']) {
    const v = upstream.headers.get(h)
    if (v) out.set(h, v)
  }
  return new Response(upstream.body, { status: upstream.status, headers: out })
}

/** Accept browser requests from this deployment's own host (any of its aliases) or listed origins. */
function originAllowed(req: Request): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return false
  let originHost: string
  try {
    originHost = new URL(origin).host
  } catch {
    return false
  }
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host
  if (originHost === host) return true
  const extra = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return extra.includes(origin)
}

function json(status: number, message: string) {
  return new Response(JSON.stringify({ type: 'error', error: { type: 'proxy_error', message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

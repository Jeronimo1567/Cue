import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { PageImage } from './images'
import { mergePages, PageZ, toMusicXML, type PageJson, type PartJson } from './scoreJson'
import type { Settings } from './settings'

// Reads photos / PDF pages of sheet music with Claude and returns MusicXML.

const SYSTEM = `You transcribe printed sheet music into structured data for exact playback.

Rules:
- Transcribe every measure on the page, in order, for every part (staff group) shown. Do not skip, summarize or invent measures.
- Within each measure, give one voice entry per voice per staff. Choir parts written two voices to a staff (e.g. Soprano and Alto sharing a treble staff, stems up/down) must be split into voice 1 (upper, stems up) and voice 2 (lower, stems down) of that part.
- Each voice's durations must add up to the full measure (use rests where a voice is silent). Pickup measures are the exception: give only what is written.
- Pitches are SOUNDING pitches with the key signature and accidentals applied (an accidental lasts until the barline). For a tenor part in a treble clef with an 8 below it, write the pitch an octave below where it is drawn and use clef "treble_8vb".
- Use "chord": true for extra notes stacked on the same stem as the previous note in the same voice.
- Mark ties, repeat signs and 1st/2nd endings exactly as printed. Include lyric syllables for vocal parts when legible.
- Part ids must stay the same across pages. Reuse the ids you are given for parts that continue from earlier pages.
- If something is unreadable, make your best musical guess from context rather than leaving it out.`

export class TranscribeError extends Error {}

export function makeClient(s: Settings): Anthropic {
  if (s.keySource === 'device') {
    if (!s.apiKey.trim()) throw new TranscribeError('Add your Claude API key in Settings first.')
    return new Anthropic({ apiKey: s.apiKey.trim(), dangerouslyAllowBrowser: true, maxRetries: 3 })
  }
  // Server mode: requests go to this app's /api/anthropic proxy, which adds the key.
  return new Anthropic({
    apiKey: 'server-side',
    baseURL: `${window.location.origin}/api/anthropic`,
    dangerouslyAllowBrowser: true,
    maxRetries: 3,
    defaultHeaders: s.serverPasscode ? { 'x-app-passcode': s.serverPasscode } : undefined,
  })
}

function friendlyError(e: unknown): Error {
  if (e instanceof TranscribeError) return e
  if (e instanceof Anthropic.AuthenticationError) return new TranscribeError('Your Claude API key was rejected. Check that it was copied in full, in Settings.')
  if (e instanceof Anthropic.PermissionDeniedError) return new TranscribeError('This API key is not allowed to use that model.')
  if (e instanceof Anthropic.RateLimitError) return new TranscribeError('Claude is rate-limiting this key. Wait a minute and try again.')
  if (e instanceof Anthropic.BadRequestError) return new TranscribeError(`Claude couldn't process this page: ${e.message}`)
  if (e instanceof Anthropic.APIConnectionError) return new TranscribeError('Could not reach Claude. Check your internet connection.')
  if (e instanceof Anthropic.APIError) return new TranscribeError(`Claude API error ${e.status ?? ''}: ${e.message}`)
  return e instanceof Error ? e : new Error(String(e))
}

async function transcribePage(
  client: Anthropic,
  model: Settings['model'],
  page: PageImage,
  index: number,
  total: number,
  knownParts: PartJson[],
  signal?: AbortSignal,
): Promise<PageJson> {
  const context = knownParts.length
    ? `Parts found on earlier pages (reuse these ids): ${JSON.stringify(knownParts.map(({ id, name, kind, clefs }) => ({ id, name, kind, clefs })))}`
    : 'This is the first page. Read the title and composer if printed.'

  const stream = client.beta.messages.stream(
    {
      model,
      max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: zodOutputFormat(PageZ) },
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: page.base64 } },
            { type: 'text', text: `Page ${index + 1} of ${total}. ${context}\nTranscribe every measure on this page.` },
          ],
        },
      ],
    },
    { signal },
  )
  const msg = await stream.finalMessage()

  if (msg.stop_reason === 'refusal') throw new TranscribeError(`Claude declined to transcribe page ${index + 1}.`)
  if (msg.stop_reason === 'max_tokens') throw new TranscribeError(`Page ${index + 1} has too much music for one request. Try splitting it into smaller photos.`)
  const textBlock = msg.content.find((b) => b.type === 'text')
  if (!textBlock || textBlock.type !== 'text') throw new TranscribeError(`No transcription came back for page ${index + 1}.`)
  let data: unknown
  try {
    data = JSON.parse(textBlock.text)
  } catch {
    throw new TranscribeError(`The transcription for page ${index + 1} was incomplete. Try again.`)
  }
  const parsed = PageZ.safeParse(data)
  if (!parsed.success) throw new TranscribeError(`The transcription for page ${index + 1} didn't match the expected format. Try again.`)
  return parsed.data
}

export interface TranscribeResult {
  xml: string
  title: string
  composer: string
}

export async function transcribe(
  settings: Settings,
  pages: PageImage[],
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<TranscribeResult> {
  if (!pages.length) throw new TranscribeError('Add at least one page.')
  try {
    const client = makeClient(settings)
    const results: PageJson[] = []
    for (let i = 0; i < pages.length; i++) {
      onProgress(i, pages.length)
      const known = mergePages(results).parts
      results.push(await transcribePage(client, settings.model, pages[i], i, pages.length, known, signal))
    }
    onProgress(pages.length, pages.length)
    const merged = mergePages(results)
    if (!merged.measures.length) throw new TranscribeError('No music was found on these pages.')
    return {
      xml: toMusicXML(merged),
      title: merged.title ?? 'Untitled score',
      composer: merged.composer ?? '',
    }
  } catch (e) {
    throw friendlyError(e)
  }
}

/** A tiny request to confirm the key or server proxy works. */
export async function testConnection(settings: Settings): Promise<void> {
  try {
    const client = makeClient(settings)
    await client.messages.create({
      model: settings.model,
      max_tokens: 64,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: 'Reply with OK.' }],
    })
  } catch (e) {
    throw friendlyError(e)
  }
}

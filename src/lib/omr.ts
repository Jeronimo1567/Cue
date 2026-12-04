import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { PageImage } from './images'
import { mergePages, PageZ, toMusicXML, type PageJson, type PartJson } from './scoreJson'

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

const MODEL = 'claude-opus-5-5' // the server enforces its own model choice too

/** Requests go to this app's /api/anthropic proxy, which adds the API key on the server. */
function makeClient(): Anthropic {
  return new Anthropic({
    apiKey: 'server-side',
    baseURL: `${window.location.origin}/api/anthropic`,
    dangerouslyAllowBrowser: true,
    maxRetries: 3,
  })
}

function friendlyError(e: unknown): Error {
  if (e instanceof TranscribeError) return e
  if (e instanceof Anthropic.APIError && e.status === 503) return new TranscribeError('Reading photos and PDFs isn\'t set up on the server yet.')
  if (e instanceof Anthropic.AuthenticationError) return new TranscribeError('Cue AI isn\'t available right now. The app\'s API key needs updating.')
  if (e instanceof Anthropic.PermissionDeniedError) return new TranscribeError('This request isn\'t allowed from here. Open Cue from its own web address.')
  if (e instanceof Anthropic.RateLimitError) return new TranscribeError('Cue AI is busy right now. Wait a minute and try again.')
  if (e instanceof Anthropic.BadRequestError) return new TranscribeError(`Cue AI couldn't read this page: ${e.message}`)
  if (e instanceof Anthropic.APIConnectionError) return new TranscribeError('Could not reach Cue AI. Check your internet connection.')
  if (e instanceof Anthropic.APIError) return new TranscribeError(`Cue AI error ${e.status ?? ''}: ${e.message}`)
  return e instanceof Error ? e : new Error(String(e))
}

/** What the AI is doing right now, read from the response as it streams in. */
export type Stage = 'looking' | 'parts' | 'measures' | 'building'

export interface Progress {
  page: number // 0-based
  pages: number
  stage: Stage
  /** Part names found so far on this page. */
  parts: string[]
  /** Measures read so far on this page. */
  measures: number
}

const PART_NAME = /"name"\s*:\s*"((?:[^"\\]|\\.)*)"/g

/** Reads the partial JSON as it arrives to tell which step the AI is on. */
export function readSnapshot(snapshot: string): Pick<Progress, 'stage' | 'parts' | 'measures'> {
  const split = snapshot.indexOf('"measures"')
  const head = split === -1 ? snapshot : snapshot.slice(0, split)
  const parts = [...head.matchAll(PART_NAME)].map((m) => m[1])
  if (split === -1) return { stage: parts.length || snapshot.includes('"parts"') ? 'parts' : 'looking', parts, measures: 0 }
  const measures = snapshot.slice(split).split('"timeSignature"').length - 1
  return { stage: 'measures', parts, measures }
}

async function transcribePage(
  client: Anthropic,
  page: PageImage,
  index: number,
  total: number,
  knownParts: PartJson[],
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
): Promise<PageJson> {
  onProgress({ page: index, pages: total, stage: 'looking', parts: [], measures: 0 })
  const context = knownParts.length
    ? `Parts found on earlier pages (reuse these ids): ${JSON.stringify(knownParts.map(({ id, name, kind, clefs }) => ({ id, name, kind, clefs })))}`
    : 'This is the first page. Read the title and composer if printed.'

  const stream = client.beta.messages.stream(
    {
      model: MODEL,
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
  let last = ''
  stream.on('text', (_delta, snapshot) => {
    const info = readSnapshot(snapshot)
    const key = `${info.stage}|${info.parts.length}|${info.measures}`
    if (key === last) return
    last = key
    onProgress({ page: index, pages: total, ...info })
  })
  const msg = await stream.finalMessage()

  if (msg.stop_reason === 'refusal') throw new TranscribeError(`Cue AI couldn't read page ${index + 1}.`)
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
  pages: PageImage[],
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
): Promise<TranscribeResult> {
  if (!pages.length) throw new TranscribeError('Add at least one page.')
  try {
    const client = makeClient()
    const results: PageJson[] = []
    for (let i = 0; i < pages.length; i++) {
      const known = mergePages(results).parts
      results.push(await transcribePage(client, pages[i], i, pages.length, known, onProgress, signal))
    }
    onProgress({ page: pages.length - 1, pages: pages.length, stage: 'building', parts: [], measures: 0 })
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

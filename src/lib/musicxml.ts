import { guessProgram, isPianoProgram } from './gm'

/** Time is measured in quarter notes ("q") from the start of playback. */
export interface NoteEvent {
  track: number
  midi: number
  start: number
  dur: number
}

export type Role = 'vocal' | 'accomp'

export interface Track {
  id: string
  name: string
  short: string
  role: Role
  program: number
  isPiano: boolean
  partId: string
  /** Average MIDI pitch, used to order voices and size the keyboard. */
  avgPitch: number
}

export interface PlayMeasure {
  /** Start of this measure in playback order, in quarters. */
  start: number
  length: number
  /** Index of the measure in the written score (repeats make these repeat). */
  sourceIndex: number
  number: string
}

export interface TempoPoint {
  q: number
  bpm: number
}

export interface ParsedScore {
  title: string
  composer: string
  tracks: Track[]
  notes: NoteEvent[]
  measures: PlayMeasure[]
  tempos: TempoPoint[]
  totalQ: number
  sourceMeasureCount: number
}

interface RawNote {
  midi: number
  offset: number
  dur: number
  voice: string
  tieStart: boolean
  tieStop: boolean
}

interface RawMeasure {
  number: string
  notes: RawNote[]
  length: number
  tempos: { offset: number; bpm: number }[]
  repeatForward: boolean
  repeatBackward: boolean
  repeatTimes: number
  endingStart: number[] | null
  endingStop: boolean
}

interface RawPart {
  id: string
  name: string
  program: number | null
  hasLyrics: boolean
  measures: RawMeasure[]
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

const child = (el: Element, tag: string) => {
  for (const c of Array.from(el.children)) if (c.tagName === tag) return c
  return null
}
const text = (el: Element | null, tag: string) => {
  if (!el) return null
  const c = child(el, tag)
  return c ? (c.textContent ?? '').trim() : null
}
const num = (v: string | null, fallback: number) => {
  const n = v == null ? NaN : parseFloat(v)
  return Number.isFinite(n) ? n : fallback
}

function metronomeBpm(dir: Element): number | null {
  const met = dir.querySelector('metronome')
  if (!met) return null
  const unit = text(met, 'beat-unit')
  const per = num(text(met, 'per-minute'), NaN)
  if (!unit || !Number.isFinite(per)) return null
  const unitQ: Record<string, number> = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 }
  let q = unitQ[unit] ?? 1
  if (child(met, 'beat-unit-dot')) q *= 1.5
  return per * q
}

function parsePart(partEl: Element, name: string, program: number | null): RawPart {
  let divisions = 1
  let beats = 4
  let beatType = 4
  let hasLyrics = false
  const measures: RawMeasure[] = []

  for (const mEl of Array.from(partEl.children)) {
    if (mEl.tagName !== 'measure') continue
    const m: RawMeasure = {
      number: mEl.getAttribute('number') ?? String(measures.length + 1),
      notes: [],
      length: 0,
      tempos: [],
      repeatForward: false,
      repeatBackward: false,
      repeatTimes: 2,
      endingStart: null,
      endingStop: false,
    }
    let pos = 0
    let maxPos = 0
    let lastStart = 0

    for (const el of Array.from(mEl.children)) {
      switch (el.tagName) {
        case 'attributes': {
          divisions = num(text(el, 'divisions'), divisions)
          const time = child(el, 'time')
          if (time) {
            beats = num(text(time, 'beats'), beats)
            beatType = num(text(time, 'beat-type'), beatType)
          }
          break
        }
        case 'backup':
          pos -= num(text(el, 'duration'), 0) / divisions
          break
        case 'forward':
          pos += num(text(el, 'duration'), 0) / divisions
          maxPos = Math.max(maxPos, pos)
          break
        case 'direction': {
          const sound = child(el, 'sound')
          const offset = num(text(el, 'offset'), 0) / divisions
          let bpm = sound?.getAttribute('tempo') ? num(sound.getAttribute('tempo'), NaN) : NaN
          if (!Number.isFinite(bpm)) bpm = metronomeBpm(el) ?? NaN
          if (Number.isFinite(bpm) && bpm > 0) m.tempos.push({ offset: pos + offset, bpm })
          break
        }
        case 'sound': {
          const bpm = num(el.getAttribute('tempo'), NaN)
          if (Number.isFinite(bpm) && bpm > 0) m.tempos.push({ offset: pos, bpm })
          break
        }
        case 'barline': {
          const rep = child(el, 'repeat')
          if (rep?.getAttribute('direction') === 'forward') m.repeatForward = true
          if (rep?.getAttribute('direction') === 'backward') {
            m.repeatBackward = true
            m.repeatTimes = num(rep.getAttribute('times'), 2)
          }
          const ending = child(el, 'ending')
          if (ending) {
            const type = ending.getAttribute('type')
            const nums = (ending.getAttribute('number') ?? '1')
              .split(/[,\s]+/)
              .map((s) => parseInt(s, 10))
              .filter((n) => Number.isFinite(n))
            if (type === 'start') m.endingStart = nums
            if (type === 'stop' || type === 'discontinue') m.endingStop = true
          }
          break
        }
        case 'note': {
          if (child(el, 'grace') || child(el, 'cue')) break
          const dur = num(text(el, 'duration'), 0) / divisions
          const isChord = !!child(el, 'chord')
          const start = isChord ? lastStart : pos
          if (child(el, 'lyric')) hasLyrics = true
          const pitch = child(el, 'pitch')
          if (pitch && dur > 0) {
            const step = STEPS[text(pitch, 'step') ?? 'C'] ?? 0
            const alter = num(text(pitch, 'alter'), 0)
            const octave = num(text(pitch, 'octave'), 4)
            const ties = Array.from(el.children).filter((c) => c.tagName === 'tie')
            m.notes.push({
              midi: Math.round((octave + 1) * 12 + step + alter),
              offset: start,
              dur,
              voice: text(el, 'voice') ?? '1',
              tieStart: ties.some((t) => t.getAttribute('type') === 'start'),
              tieStop: ties.some((t) => t.getAttribute('type') === 'stop'),
            })
          }
          if (!isChord) {
            lastStart = pos
            pos += dur
            maxPos = Math.max(maxPos, pos)
          }
          break
        }
      }
    }
    m.length = maxPos > 0 ? maxPos : (beats * 4) / beatType
    measures.push(m)
  }
  return { id: partEl.getAttribute('id') ?? '', name, program, hasLyrics, measures }
}

/** Playback order of written measures, unrolling repeats and 1st/2nd endings. */
function playbackOrder(measures: RawMeasure[]): number[] {
  const endings: (number[] | null)[] = []
  let active: number[] | null = null
  for (const m of measures) {
    if (m.endingStart) active = m.endingStart
    endings.push(active)
    if (m.endingStop) active = null
  }

  const order: number[] = []
  const timesPlayed = new Map<number, number>()
  let repeatStart = 0
  let pass = 1
  let i = 0
  let jumped = false
  while (i < measures.length && order.length < 20000) {
    const m = measures[i]
    if (m.repeatForward && !jumped) {
      repeatStart = i
      pass = 1
    }
    jumped = false
    const ending = endings[i]
    if (ending && !ending.includes(pass)) {
      i++
      continue
    }
    if (!ending && pass > 1 && i > 0 && endings[i - 1]) pass = 1
    order.push(i)
    if (m.repeatBackward) {
      const played = timesPlayed.get(i) ?? 1
      if (played < m.repeatTimes) {
        timesPlayed.set(i, played + 1)
        pass++
        i = repeatStart
        jumped = true
        continue
      }
      timesPlayed.delete(i)
      repeatStart = i + 1
    }
    i++
  }
  return order
}

const VOCAL_NAME = /soprano|sopran|alto|contralto|tenor|baritone|bariton|\bbass\b|\bbass\b|bajo|mezzo|voice|vocal|choir|chorus|coro|women|men\b|treble|cantus|\b[satb]\.?\s*$|^[satb]\.?\s*[satb]?\.?$/i
const INSTRUMENT_NAME = /guitar|double|contra|electric|string|viol|cello|clarinet|trombone|tuba|drum|sax|flute|horn|trumpet|piano|organ|bassoon|oboe|harp/i

function detectRole(p: RawPart): Role {
  const instrumentProgram = p.program != null && !(p.program >= 52 && p.program <= 54)
  if (p.program != null && p.program >= 52 && p.program <= 54) return 'vocal'
  if (VOCAL_NAME.test(p.name) && !INSTRUMENT_NAME.test(p.name) && !(instrumentProgram && p.program !== 0)) {
    return 'vocal'
  }
  if (p.hasLyrics && !INSTRUMENT_NAME.test(p.name)) return 'vocal'
  return 'accomp'
}

const VOICE_WORDS: [RegExp, string][] = [
  [/soprano|sopran|\bs\b/i, 'Soprano'],
  [/mezzo/i, 'Mezzo'],
  [/alto|contralto|\ba\b/i, 'Alto'],
  [/tenor|\bt\b/i, 'Tenor'],
  [/baritone|bariton/i, 'Baritone'],
  [/\bbass\b|bajo|\bb\b/i, 'Bass'],
]

function voiceNamesFor(partName: string, count: number): string[] | null {
  const cleaned = partName.replace(/[./&+,-]/g, ' ')
  const found = VOICE_WORDS.filter(([re]) => re.test(cleaned)).map(([, n]) => n)
  if (found.length === count) return found
  if (/women|ladies|treble|upper/i.test(partName) && count === 2) return ['Soprano', 'Alto']
  if (/\bmen\b|gentlemen|lower/i.test(partName) && count === 2) return ['Tenor', 'Bass']
  if (count === 4 && /choir|chorus|satb/i.test(partName)) return ['Soprano', 'Alto', 'Tenor', 'Bass']
  return null
}

export function shortName(name: string): string {
  const map: Record<string, string> = {
    Soprano: 'S', Alto: 'A', Tenor: 'T', Bass: 'B', Baritone: 'Bar', Mezzo: 'Mz',
  }
  const base = name.replace(/\s*\d+$/, '')
  if (map[base]) return map[base] + (name.match(/\d+$/)?.[0] ?? '')
  const words = name.replace(/[^\p{L}\d ]/gu, '').split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return (words[0] ?? '?').slice(0, 3).replace(/^./, (c) => c.toUpperCase())
}

export function parseMusicXML(xml: string): ParsedScore {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('This file is not valid MusicXML.')
  const root = doc.documentElement
  if (root.tagName === 'score-timewise') {
    throw new Error('Timewise MusicXML is not supported. Export as standard (partwise) MusicXML.')
  }

  const title =
    text(root.querySelector('work'), 'work-title') ||
    root.querySelector('movement-title')?.textContent?.trim() ||
    'Untitled'
  const composer = root.querySelector('identification creator[type="composer"]')?.textContent?.trim() ?? ''

  const partInfo = new Map<string, { name: string; program: number | null }>()
  for (const sp of Array.from(root.querySelectorAll('part-list > score-part'))) {
    const id = sp.getAttribute('id') ?? ''
    const name = text(sp, 'part-name') || text(sp, 'part-abbreviation') || id
    const prog = sp.querySelector('midi-instrument midi-program')?.textContent
    partInfo.set(id, { name, program: prog ? parseInt(prog, 10) - 1 : null })
  }

  const parts: RawPart[] = []
  for (const partEl of Array.from(root.children)) {
    if (partEl.tagName !== 'part') continue
    const info = partInfo.get(partEl.getAttribute('id') ?? '') ?? { name: 'Part', program: null }
    parts.push(parsePart(partEl, info.name, info.program))
  }
  if (!parts.length) throw new Error('No parts found in this score.')

  const measureCount = Math.max(...parts.map((p) => p.measures.length))
  const lengths: number[] = []
  for (let i = 0; i < measureCount; i++) {
    lengths.push(Math.max(0.25, ...parts.map((p) => p.measures[i]?.length ?? 0)))
  }

  // Build tracks: vocal parts with several voices on one staff are split per voice.
  const tracks: Track[] = []
  const trackFor = new Map<string, number>() // key: partId|voice  or partId|*
  for (const p of parts) {
    const role = detectRole(p)
    const program = p.program ?? guessProgram(p.name)
    const voices = new Map<string, number[]>()
    for (const m of p.measures) for (const n of m.notes) {
      if (!voices.has(n.voice)) voices.set(n.voice, [])
      voices.get(n.voice)!.push(n.midi)
    }
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 60)
    if (role === 'vocal' && voices.size > 1) {
      const ordered = [...voices.entries()].sort((a, b) => avg(b[1]) - avg(a[1]))
      const names = voiceNamesFor(p.name, ordered.length)
      ordered.forEach(([voice, pitches], k) => {
        const name = names?.[k] ?? `${p.name} ${k + 1}`
        trackFor.set(`${p.id}|${voice}`, tracks.length)
        tracks.push({
          id: `${p.id}-v${voice}`, name, short: shortName(name), role, program,
          isPiano: false, partId: p.id, avgPitch: avg(pitches),
        })
      })
    } else {
      const all = [...voices.values()].flat()
      trackFor.set(`${p.id}|*`, tracks.length)
      tracks.push({
        id: p.id, name: p.name, short: shortName(p.name), role, program,
        isPiano: role === 'accomp' && isPianoProgram(program), partId: p.id, avgPitch: avg(all),
      })
    }
  }

  // Duplicate vocal names (e.g. two "Soprano" parts) get numbered.
  const seen = new Map<string, number>()
  for (const t of tracks) seen.set(t.name, (seen.get(t.name) ?? 0) + 1)
  const counter = new Map<string, number>()
  for (const t of tracks) {
    if ((seen.get(t.name) ?? 0) > 1) {
      const k = (counter.get(t.name) ?? 0) + 1
      counter.set(t.name, k)
      t.name = `${t.name} ${k}`
      t.short = shortName(t.name)
    }
  }

  // Lay out in playback order.
  const order = playbackOrder(parts[0].measures)
  const measures: PlayMeasure[] = []
  const tempos: TempoPoint[] = []
  const pending: (NoteEvent & { tieStart: boolean; tieStop: boolean })[] = []
  let cursor = 0
  for (const idx of order) {
    measures.push({ start: cursor, length: lengths[idx], sourceIndex: idx, number: parts[0].measures[idx]?.number ?? String(idx + 1) })
    for (const p of parts) {
      const m = p.measures[idx]
      if (!m) continue
      for (const t of m.tempos) tempos.push({ q: cursor + t.offset, bpm: t.bpm })
      for (const n of m.notes) {
        const track = trackFor.get(`${p.id}|${n.voice}`) ?? trackFor.get(`${p.id}|*`)
        if (track == null) continue
        pending.push({ track, midi: n.midi, start: cursor + n.offset, dur: n.dur, tieStart: n.tieStart, tieStop: n.tieStop })
      }
    }
    cursor += lengths[idx]
  }

  // Merge tied notes into single long notes.
  pending.sort((a, b) => a.start - b.start || a.track - b.track)
  const notes: NoteEvent[] = []
  const open = new Map<string, NoteEvent>()
  for (const n of pending) {
    const key = `${n.track}:${n.midi}`
    const prev = open.get(key)
    if (n.tieStop && prev && Math.abs(prev.start + prev.dur - n.start) < 0.02) {
      prev.dur += n.dur
      if (!n.tieStart) open.delete(key)
      continue
    }
    const ev: NoteEvent = { track: n.track, midi: n.midi, start: n.start, dur: n.dur }
    notes.push(ev)
    if (n.tieStart) open.set(key, ev)
    else open.delete(key)
  }
  notes.sort((a, b) => a.start - b.start)

  tempos.sort((a, b) => a.q - b.q)
  const dedup: TempoPoint[] = []
  for (const t of tempos) {
    const last = dedup[dedup.length - 1]
    if (last && Math.abs(last.q - t.q) < 1e-6) last.bpm = t.bpm
    else if (!last || last.bpm !== t.bpm) dedup.push({ ...t })
  }
  if (!dedup.length || dedup[0].q > 0) dedup.unshift({ q: 0, bpm: dedup[0]?.bpm ?? 90 })

  return {
    title, composer, tracks, notes, measures, tempos: dedup, totalQ: cursor,
    sourceMeasureCount: measureCount,
  }
}

import { z } from 'zod'

// A compact description of a score page. Claude fills this in from a photo,
// and toMusicXML() turns it into standard MusicXML for display and playback.

export const NoteZ = z.object({
  pitch: z
    .string()
    .nullable()
    .describe('Sounding pitch in scientific notation, e.g. "C4", "F#3", "Bb4", "Ebb5". null for a rest.'),
  duration: z.enum(['whole', 'half', 'quarter', 'eighth', '16th', '32nd']),
  dots: z.number().int().describe('Number of augmentation dots, usually 0'),
  triplet: z.boolean().describe('true if the note is part of a triplet (3 in the time of 2)'),
  chord: z.boolean().describe('true if this note sounds at the same time as the previous note in this voice'),
  tieToNext: z.boolean().describe('true if tied to the next note of the same pitch'),
  lyric: z.string().nullable().describe('Lyric syllable under this note, or null'),
})

export const VoiceZ = z.object({
  partId: z.string().describe('id of the part this voice belongs to'),
  staff: z.number().int().describe('1 for the top staff of the part, 2 for the second (e.g. piano left hand)'),
  voice: z.number().int().describe('Voice number within the part, starting at 1'),
  notes: z.array(NoteZ),
})

export const MeasureZ = z.object({
  timeSignature: z.string().nullable().describe('e.g. "3/4", only when it is set or changes in this measure'),
  keyFifths: z.number().int().nullable().describe('Key signature as number of sharps (positive) or flats (negative), only when set or changed'),
  tempoBpm: z.number().nullable().describe('Quarter-note tempo when a tempo marking appears here, else null'),
  repeatStart: z.boolean(),
  repeatEnd: z.boolean(),
  ending: z.number().int().nullable().describe('1 or 2 when this measure is inside a 1st/2nd ending bracket'),
  voices: z.array(VoiceZ),
})

export const PartZ = z.object({
  id: z.string().describe('Short stable id like "P1"'),
  name: z.string().describe('Name as printed, e.g. "Soprano", "Alto", "Soprano Alto", "Piano", "Violin I"'),
  kind: z.enum([
    'voice', 'piano', 'organ', 'strings', 'violin', 'viola', 'cello', 'double_bass', 'flute', 'oboe',
    'clarinet', 'bassoon', 'trumpet', 'horn', 'trombone', 'tuba', 'guitar', 'harp', 'percussion', 'other',
  ]),
  clefs: z.array(z.enum(['treble', 'bass', 'treble_8vb', 'alto', 'tenor'])).describe('One clef per staff, top to bottom'),
})

export const PageZ = z.object({
  title: z.string().nullable(),
  composer: z.string().nullable(),
  parts: z.array(PartZ),
  measures: z.array(MeasureZ),
})

export type PageJson = z.infer<typeof PageZ>
export type PartJson = z.infer<typeof PartZ>
export type MeasureJson = z.infer<typeof MeasureZ>

const KIND_PROGRAM: Record<PartJson['kind'], number> = {
  voice: 53, piano: 1, organ: 20, strings: 49, violin: 41, viola: 42, cello: 43, double_bass: 44,
  flute: 74, oboe: 69, clarinet: 72, bassoon: 71, trumpet: 57, horn: 61, trombone: 58, tuba: 59,
  guitar: 25, harp: 47, percussion: 1, other: 1,
}

const DIV = 48
const BASE: Record<string, number> = { whole: 192, half: 96, quarter: 48, eighth: 24, '16th': 12, '32nd': 6 }

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function noteDuration(n: z.infer<typeof NoteZ>): number {
  let d = BASE[n.duration] ?? 48
  let add = d
  for (let i = 0; i < Math.min(n.dots, 3); i++) {
    add /= 2
    d += add
  }
  if (n.triplet) d = (d * 2) / 3
  return Math.round(d)
}

function pitchXml(p: string): string | null {
  const m = /^([A-Ga-g])([#b♯♭x]*)(-?\d)$/.exec(p.trim())
  if (!m) return null
  const step = m[1].toUpperCase()
  const acc = m[2]
  let alter = 0
  for (const c of acc) alter += c === '#' || c === '♯' ? 1 : c === 'x' ? 2 : -1
  return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${m[3]}</octave></pitch>`
}

function clefXml(clef: string, staffNo: number): string {
  const n = ` number="${staffNo}"`
  switch (clef) {
    case 'bass': return `<clef${n}><sign>F</sign><line>4</line></clef>`
    case 'alto': return `<clef${n}><sign>C</sign><line>3</line></clef>`
    case 'tenor': return `<clef${n}><sign>C</sign><line>4</line></clef>`
    case 'treble_8vb': return `<clef${n}><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>`
    default: return `<clef${n}><sign>G</sign><line>2</line></clef>`
  }
}

/** Combine several transcribed pages into one score description. */
export function mergePages(pages: PageJson[]): PageJson {
  const parts: PartJson[] = []
  for (const pg of pages) for (const p of pg.parts) if (!parts.some((x) => x.id === p.id)) parts.push(p)
  return {
    title: pages.find((p) => p.title)?.title ?? null,
    composer: pages.find((p) => p.composer)?.composer ?? null,
    parts,
    measures: pages.flatMap((p) => p.measures),
  }
}

export function toMusicXML(score: PageJson): string {
  const out: string[] = []
  out.push('<?xml version="1.0" encoding="UTF-8"?>')
  out.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">')
  out.push('<score-partwise version="4.0">')
  if (score.title) out.push(`<work><work-title>${esc(score.title)}</work-title></work>`)
  if (score.composer) out.push(`<identification><creator type="composer">${esc(score.composer)}</creator></identification>`)
  out.push('<part-list>')
  score.parts.forEach((p, i) => {
    out.push(
      `<score-part id="${esc(p.id)}"><part-name>${esc(p.name)}</part-name>` +
        `<score-instrument id="${esc(p.id)}-I1"><instrument-name>${esc(p.name)}</instrument-name></score-instrument>` +
        `<midi-instrument id="${esc(p.id)}-I1"><midi-channel>${(i % 15) + 1}</midi-channel>` +
        `<midi-program>${KIND_PROGRAM[p.kind] ?? 1}</midi-program></midi-instrument></score-part>`,
    )
  })
  out.push('</part-list>')

  // Measure length per index: the longest voice across all parts, else the time signature.
  let beats = 4
  let beatType = 4
  const lengths = score.measures.map((m) => {
    if (m.timeSignature) {
      const [b, t] = m.timeSignature.split('/').map((x) => parseInt(x, 10))
      if (b > 0 && t > 0) [beats, beatType] = [b, t]
    }
    const sig = Math.round((beats * 4 * DIV) / beatType)
    let longest = 0
    for (const v of m.voices) {
      let d = 0
      for (const n of v.notes) if (!n.chord) d += noteDuration(n)
      longest = Math.max(longest, d)
    }
    return longest > 0 ? longest : sig
  })

  for (const part of score.parts) {
    out.push(`<part id="${esc(part.id)}">`)
    const staves = Math.max(1, part.clefs.length)
    score.measures.forEach((m, mi) => {
      out.push(`<measure number="${mi + 1}">`)
      const left: string[] = []
      if (m.repeatStart) left.push('<repeat direction="forward"/>')
      const prevEnding = mi > 0 ? score.measures[mi - 1].ending : null
      if (m.ending && m.ending !== prevEnding) left.push(`<ending number="${m.ending}" type="start"/>`)
      if (left.length) out.push(`<barline location="left">${left.join('')}</barline>`)

      const attrs: string[] = []
      if (mi === 0) attrs.push(`<divisions>${DIV}</divisions>`)
      const fifths = mi === 0 ? (m.keyFifths ?? 0) : m.keyFifths
      if (fifths != null) attrs.push(`<key><fifths>${fifths}</fifths></key>`)
      const ts = mi === 0 ? (m.timeSignature ?? '4/4') : m.timeSignature
      if (ts) {
        const [b, t] = ts.split('/')
        attrs.push(`<time><beats>${parseInt(b, 10) || 4}</beats><beat-type>${parseInt(t, 10) || 4}</beat-type></time>`)
      }
      if (mi === 0) {
        if (staves > 1) attrs.push(`<staves>${staves}</staves>`)
        const clefs = part.clefs.length ? part.clefs : ['treble' as const]
        clefs.forEach((c, k) => attrs.push(clefXml(c, k + 1)))
      }
      if (attrs.length) out.push(`<attributes>${attrs.join('')}</attributes>`)

      if (m.tempoBpm && score.parts[0] === part) {
        out.push(
          `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit>` +
            `<per-minute>${Math.round(m.tempoBpm)}</per-minute></metronome></direction-type>` +
            `<sound tempo="${Math.round(m.tempoBpm)}"/></direction>`,
        )
      }

      const voices = m.voices.filter((v) => v.partId === part.id)
      if (!voices.length) {
        out.push(`<note><rest measure="yes"/><duration>${lengths[mi]}</duration><voice>1</voice></note>`)
      }
      voices.forEach((v, vi) => {
        let used = 0
        const voiceNo = Math.max(1, v.voice) + (Math.max(1, v.staff) - 1) * 4
        for (const n of v.notes) {
          const d = noteDuration(n)
          const pitch = n.pitch ? pitchXml(n.pitch) : null
          const parts: string[] = ['<note>']
          if (n.chord && pitch) parts.push('<chord/>')
          parts.push(pitch ?? '<rest/>')
          parts.push(`<duration>${d}</duration>`)
          if (n.tieToNext && pitch) parts.push('<tie type="start"/>')
          parts.push(`<voice>${voiceNo}</voice><type>${n.duration}</type>`)
          for (let k = 0; k < Math.min(n.dots, 3); k++) parts.push('<dot/>')
          if (n.triplet) parts.push('<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>')
          if (staves > 1) parts.push(`<staff>${Math.min(staves, Math.max(1, v.staff))}</staff>`)
          if (n.tieToNext && pitch) parts.push('<notations><tied type="start"/></notations>')
          if (n.lyric) parts.push(`<lyric number="1"><syllabic>single</syllabic><text>${esc(n.lyric)}</text></lyric>`)
          parts.push('</note>')
          out.push(parts.join(''))
          if (!(n.chord && pitch)) used += d
        }
        if (vi < voices.length - 1 && used > 0) out.push(`<backup><duration>${used}</duration></backup>`)
      })

      const right: string[] = []
      const nextEnding = mi < score.measures.length - 1 ? score.measures[mi + 1].ending : null
      if (m.ending && m.ending !== nextEnding) right.push(`<ending number="${m.ending}" type="${m.repeatEnd ? 'stop' : 'discontinue'}"/>`)
      if (m.repeatEnd) right.push('<repeat direction="backward"/>')
      if (right.length) out.push(`<barline location="right">${m.repeatEnd ? '<bar-style>light-heavy</bar-style>' : ''}${right.join('')}</barline>`)
      out.push('</measure>')
    })
    out.push('</part>')
  }
  out.push('</score-partwise>')
  return out.join('\n')
}

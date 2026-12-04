import type { MeasureJson, PageJson } from './scoreJson'

// A short original chorale (SATB in closed score + piano + strings) so the
// app has something to play before you add your own music. Measures 1–4 repeat.

type Chord = [string, string, string, string] // S, A, T, B
const BARS: { chords: Chord[]; whole?: boolean }[] = [
  { chords: [['B4', 'G4', 'D4', 'G3'], ['A4', 'F#4', 'D4', 'D3']] },
  { chords: [['G4', 'E4', 'B3', 'E3'], ['C5', 'E4', 'G3', 'C3']] },
  { chords: [['B4', 'G4', 'D4', 'D3'], ['A4', 'F#4', 'D4', 'D3']] },
  { chords: [['G4', 'D4', 'B3', 'G2']], whole: true },
  { chords: [['E5', 'G4', 'C4', 'C3'], ['D5', 'G4', 'B3', 'G3']] },
  { chords: [['C5', 'E4', 'A3', 'A2'], ['A4', 'F#4', 'D4', 'D3']] },
  { chords: [['B4', 'G4', 'B3', 'E3'], ['C5', 'E4', 'A3', 'A2']] },
  { chords: [['A4', 'F#4', 'D4', 'D3'], ['G4', 'D4', 'B3', 'G2']] },
]

const LYRICS = [
  ['Light', 'of'], ['the', 'ear-'], ['ly', 'mor-'], ['ning,'],
  ['shine', 'on'], ['all', 'who'], ['wake', 'and'], ['sing.', ''],
]

const note = (pitch: string, whole: boolean, opts: { chord?: boolean; lyric?: string | null } = {}) => ({
  pitch,
  duration: whole ? ('whole' as const) : ('half' as const),
  dots: 0,
  triplet: false,
  chord: opts.chord ?? false,
  tieToNext: false,
  lyric: opts.lyric ?? null,
})

const measures: MeasureJson[] = BARS.map((bar, i) => {
  const w = !!bar.whole
  const pick = (k: number) => bar.chords.map((c, j) => note(c[k], w, k === 0 ? { lyric: LYRICS[i][j] || null } : {}))
  return {
    timeSignature: i === 0 ? '4/4' : null,
    keyFifths: i === 0 ? 1 : null,
    tempoBpm: i === 0 ? 76 : null,
    repeatStart: i === 0,
    repeatEnd: i === 3,
    ending: null,
    voices: [
      { partId: 'P1', staff: 1, voice: 1, notes: pick(0) },
      { partId: 'P1', staff: 1, voice: 2, notes: pick(1) },
      { partId: 'P2', staff: 1, voice: 1, notes: pick(2) },
      { partId: 'P2', staff: 1, voice: 2, notes: pick(3) },
      {
        partId: 'P3', staff: 1, voice: 1,
        notes: bar.chords.flatMap((c) => [note(c[0], w), note(c[1], w, { chord: true }), note(c[2], w, { chord: true })]),
      },
      {
        partId: 'P3', staff: 2, voice: 1,
        notes: bar.chords.flatMap((c) => {
          const low = c[3].replace(/\d$/, (o) => String(Number(o) - 1))
          return [note(low, w), note(c[3], w, { chord: true })]
        }),
      },
      {
        partId: 'P4', staff: 1, voice: 1,
        notes: bar.chords.flatMap((c) => [note(c[2], w), note(c[3], w, { chord: true })]),
      },
    ],
  }
})

export const DEMO_SCORE: PageJson = {
  title: 'Morning Chorale (demo)',
  composer: 'Sample piece',
  parts: [
    { id: 'P1', name: 'Soprano Alto', kind: 'voice', clefs: ['treble'] },
    { id: 'P2', name: 'Tenor Bass', kind: 'voice', clefs: ['bass'] },
    { id: 'P3', name: 'Piano', kind: 'piano', clefs: ['treble', 'bass'] },
    { id: 'P4', name: 'Strings', kind: 'strings', clefs: ['bass'] },
  ],
  measures,
}

// General MIDI program numbers (0-based) to the instrument names used by
// the midi-js soundfonts that smplr loads.
export const GM_NAMES = [
  'acoustic_grand_piano', 'bright_acoustic_piano', 'electric_grand_piano', 'honkytonk_piano',
  'electric_piano_1', 'electric_piano_2', 'harpsichord', 'clavinet', 'celesta', 'glockenspiel',
  'music_box', 'vibraphone', 'marimba', 'xylophone', 'tubular_bells', 'dulcimer', 'drawbar_organ',
  'percussive_organ', 'rock_organ', 'church_organ', 'reed_organ', 'accordion', 'harmonica',
  'tango_accordion', 'acoustic_guitar_nylon', 'acoustic_guitar_steel', 'electric_guitar_jazz',
  'electric_guitar_clean', 'electric_guitar_muted', 'overdriven_guitar', 'distortion_guitar',
  'guitar_harmonics', 'acoustic_bass', 'electric_bass_finger', 'electric_bass_pick', 'fretless_bass',
  'slap_bass_1', 'slap_bass_2', 'synth_bass_1', 'synth_bass_2', 'violin', 'viola', 'cello',
  'contrabass', 'tremolo_strings', 'pizzicato_strings', 'orchestral_harp', 'timpani',
  'string_ensemble_1', 'string_ensemble_2', 'synth_strings_1', 'synth_strings_2', 'choir_aahs',
  'voice_oohs', 'synth_choir', 'orchestra_hit', 'trumpet', 'trombone', 'tuba', 'muted_trumpet',
  'french_horn', 'brass_section', 'synth_brass_1', 'synth_brass_2', 'soprano_sax', 'alto_sax',
  'tenor_sax', 'baritone_sax', 'oboe', 'english_horn', 'bassoon', 'clarinet', 'piccolo', 'flute',
  'recorder', 'pan_flute', 'blown_bottle', 'shakuhachi', 'whistle', 'ocarina', 'lead_1_square',
  'lead_2_sawtooth', 'lead_3_calliope', 'lead_4_chiff', 'lead_5_charang', 'lead_6_voice',
  'lead_7_fifths', 'lead_8_bass__lead', 'pad_1_new_age', 'pad_2_warm', 'pad_3_polysynth',
  'pad_4_choir', 'pad_5_bowed', 'pad_6_metallic', 'pad_7_halo', 'pad_8_sweep', 'fx_1_rain',
  'fx_2_soundtrack', 'fx_3_crystal', 'fx_4_atmosphere', 'fx_5_brightness', 'fx_6_goblins',
  'fx_7_echoes', 'fx_8_scifi', 'sitar', 'banjo', 'shamisen', 'koto', 'kalimba', 'bagpipe', 'fiddle',
  'shanai', 'tinkle_bell', 'agogo', 'steel_drums', 'woodblock', 'taiko_drum', 'melodic_tom',
  'synth_drum', 'reverse_cymbal', 'guitar_fret_noise', 'breath_noise', 'seashore', 'bird_tweet',
  'telephone_ring', 'helicopter', 'applause', 'gunshot',
] as const

/** Guess a GM program from an instrument name when the file doesn't say. */
export function guessProgram(name: string): number {
  const n = name.toLowerCase()
  const table: [RegExp, number][] = [
    [/organ/, 19], [/harpsichord/, 6], [/celest/, 8], [/harp\b|harp /, 46],
    [/violin|vln|fiddle/, 40], [/viola|vla/, 41], [/cello|vc\b|violoncello/, 42],
    [/contrabass|double bass|kontrabass|d\.?b\./, 43], [/pizz/, 45], [/string|str\./, 48],
    [/piccolo/, 72], [/flute|fl\./, 73], [/recorder/, 74], [/english horn|cor anglais/, 69], [/oboe/, 68],
    [/bassoon|fagott/, 70], [/clarinet|cl\./, 71], [/soprano sax/, 64], [/alto sax/, 65],
    [/tenor sax/, 66], [/baritone sax|bari sax/, 67], [/sax/, 65], [/trumpet|tpt|cornet/, 56],
    [/trombone|tbn/, 57], [/tuba/, 58], [/horn/, 60], [/brass/, 61], [/timpani|timp/, 47],
    [/marimba/, 12], [/xylophone/, 13], [/vibraphone/, 11], [/glockenspiel|glock/, 9],
    [/bells|chimes/, 14], [/acoustic guitar|guitar/, 24], [/electric bass|bass guitar/, 33],
    [/accordion/, 21], [/choir|chorus|voice|vocal|soprano|alto|tenor|baritone|bass/, 52],
    [/piano|pno|keyboard|klavier/, 0],
  ]
  for (const [re, p] of table) if (re.test(n)) return p
  return 0
}

export function isPianoProgram(p: number) {
  return p >= 0 && p <= 7
}

import { DOMParser } from 'linkedom'
;(globalThis as any).DOMParser = DOMParser
const { DEMO_SCORE } = await import('../src/lib/demo.ts')
const { toMusicXML } = await import('../src/lib/scoreJson.ts')
const { parseMusicXML } = await import('../src/lib/musicxml.ts')
const s2 = structuredClone(DEMO_SCORE)
s2.measures[3].ending = 1
s2.measures[4].ending = 2
s2.measures[6].repeatStart = true; s2.measures[7].repeatEnd = true
const p = parseMusicXML(toMusicXML(s2))
console.log(p.measures.map(m => m.number).join(','))

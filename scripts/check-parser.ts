import { DOMParser } from 'linkedom'
;(globalThis as any).DOMParser = DOMParser
const { DEMO_SCORE } = await import('../src/lib/demo.ts')
const { toMusicXML } = await import('../src/lib/scoreJson.ts')
const { parseMusicXML } = await import('../src/lib/musicxml.ts')
const xml = toMusicXML(DEMO_SCORE)
const s = parseMusicXML(xml)
console.log(s.title, '|', s.composer)
console.log(s.tracks.map(t => `${t.name}(${t.short},${t.role},prog ${t.program},piano ${t.isPiano})`).join('\n'))
console.log('measures', s.measures.length, s.measures.map(m => m.number).join(','))
console.log('notes', s.notes.length, 'totalQ', s.totalQ, 'tempos', JSON.stringify(s.tempos))
console.log(s.notes.slice(0,8))

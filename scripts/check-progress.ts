const { readSnapshot } = await import('../src/lib/omr.ts')
const full = JSON.stringify({ title: 'Ave', composer: null, parts: [{ id: 'P1', name: 'Soprano Alto', kind: 'voice', clefs: ['treble'] }, { id: 'P2', name: 'Piano', kind: 'piano', clefs: ['treble', 'bass'] }], measures: [1, 2, 3].map(() => ({ timeSignature: null, keyFifths: null, tempoBpm: null, repeatStart: false, repeatEnd: false, ending: null, voices: [] })) })
for (const n of [5, 30, 70, 120, full.indexOf('"measures"') + 20, full.length - 200, full.length]) console.log(n, JSON.stringify(readSnapshot(full.slice(0, n))))

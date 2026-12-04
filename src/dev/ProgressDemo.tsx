// Development-only page: plays through fake Cue AI progress so the loading
// screen can be checked without spending API credits. Open /#ai-progress-demo.
import { useEffect, useState } from 'react'
import { AiProgress, type Preparing } from '../components/AiProgress'
import type { Progress } from '../lib/omr'

const STEPS: (Progress | Preparing)[] = [
  { stage: 'preparing', label: 'Sending your pages' },
  { page: 0, pages: 2, stage: 'looking', parts: [], measures: 0 },
  { page: 0, pages: 2, stage: 'parts', parts: ['Soprano', 'Alto'], measures: 0 },
  { page: 0, pages: 2, stage: 'parts', parts: ['Soprano', 'Alto', 'Piano'], measures: 0 },
  ...Array.from({ length: 12 }, (_, i): Progress => ({ page: 0, pages: 2, stage: 'measures', parts: ['Soprano', 'Alto', 'Piano'], measures: i + 1 })),
  { page: 1, pages: 2, stage: 'looking', parts: [], measures: 0 },
  ...Array.from({ length: 10 }, (_, i): Progress => ({ page: 1, pages: 2, stage: 'measures', parts: ['Soprano', 'Alto', 'Piano'], measures: i + 1 })),
  { page: 1, pages: 2, stage: 'building', parts: [], measures: 0 },
]
const DELAYS = [1200, 9000, 1500, 1500]

export function ProgressDemo() {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (i >= STEPS.length - 1) return
    const id = window.setTimeout(() => setI(i + 1), DELAYS[i] ?? (STEPS[i].stage === 'looking' ? 6000 : 500))
    return () => window.clearTimeout(id)
  }, [i])
  return (
    <div className="sheet-body" style={{ maxWidth: 560, margin: '40px auto', background: 'var(--surface)', borderRadius: 20 }}>
      <header className="sheet-head"><h2>Reading your music</h2></header>
      <div className="ai-working">
        <div className="scan" aria-hidden="true">
          <img src="/icon.svg" alt="" />
          <span className="scan-line" />
        </div>
        <AiProgress progress={STEPS[i]} />
        <p className="muted small center">This can take a minute or two per page. Keep Cue open while it works.</p>
        <div className="row-center"><button className="btn ghost">Cancel</button></div>
      </div>
    </div>
  )
}

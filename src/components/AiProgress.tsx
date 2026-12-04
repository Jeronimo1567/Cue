import { useEffect, useRef, useState } from 'react'
import type { Progress } from '../lib/omr'

/** Progress shown while pages are prepared on the device, before the AI starts. */
export interface Preparing {
  stage: 'preparing'
  label: string
}

const LOOKING = [
  'Looking at your page',
  'Finding the staves',
  'Reading the clefs and key',
  'Working out the time signature',
  'Spotting the notes',
]

const R = 52
const CIRC = 2 * Math.PI * R

/** How far through one page the AI is, 0–1, from what it has reported. */
function pageFraction(p: Progress, lookingFor: number): number {
  switch (p.stage) {
    case 'looking':
      // The AI studies the page before writing anything; creep forward so it never looks stuck.
      return 0.04 + 0.2 * (1 - Math.exp(-lookingFor / 25))
    case 'parts':
      return 0.26 + Math.min(0.06, p.parts.length * 0.015)
    case 'measures':
      return 0.32 + 0.63 * (1 - Math.exp(-p.measures / 14))
    case 'building':
      return 1
  }
}

function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export function AiProgress({ progress }: { progress: Progress | Preparing }) {
  const [shown, setShown] = useState(0) // percent drawn on the ring, eased toward the target
  const [now, setNow] = useState(() => Date.now())
  const lookingSince = useRef<{ page: number; at: number } | null>(null)
  const reduceMotion = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  // Tick for the time-based parts (rotating messages, creeping progress).
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])

  let target = 2
  let headline = 'Preparing your pages'
  let detail = ''
  let pageLine = ''

  if (progress.stage === 'preparing') {
    target = 3
    detail = progress.label
  } else {
    const p = progress
    if (p.stage === 'looking') {
      if (!lookingSince.current || lookingSince.current.page !== p.page) lookingSince.current = { page: p.page, at: now }
    } else {
      lookingSince.current = null
    }
    const lookingFor = lookingSince.current ? (now - lookingSince.current.at) / 1000 : 0
    target = Math.round(((p.page + pageFraction(p, lookingFor)) / p.pages) * 100)
    pageLine = p.pages > 1 ? `Page ${p.page + 1} of ${p.pages}` : ''
    switch (p.stage) {
      case 'looking':
        headline = LOOKING[Math.floor(lookingFor / 3.5) % LOOKING.length]
        break
      case 'parts':
        headline = 'Finding the parts'
        detail = p.parts.length ? `Found ${joinNames(p.parts)}` : ''
        break
      case 'measures':
        headline = 'Reading your music'
        detail = `Measure ${p.measures}${p.parts.length ? ` · ${joinNames(p.parts)}` : ''}`
        break
      case 'building':
        headline = 'Building your score'
        detail = 'Almost ready'
        break
    }
  }

  // Ease the ring toward the target; never move backwards.
  useEffect(() => {
    if (reduceMotion.current) {
      setShown((s) => Math.max(s, target))
      return
    }
    let raf = 0
    const step = () => {
      setShown((s) => {
        const next = s + Math.max(0.15, (target - s) * 0.08)
        if (next >= target) return Math.max(s, target)
        raf = requestAnimationFrame(step)
        return next
      })
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target])

  const pct = Math.min(100, Math.round(shown))

  return (
    <div className="ai-progress">
      <div
        className="ring"
        role="progressbar"
        aria-label="Cue AI progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle className="ring-track" cx="60" cy="60" r={R} />
          <circle
            className="ring-fill"
            cx="60"
            cy="60"
            r={R}
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - pct / 100)}
          />
        </svg>
        <span className="ring-pct">{pct}%</span>
      </div>
      <div className="ai-text">
        <p className="ai-brand">Cue AI</p>
        <p key={headline} className="ai-headline" aria-live="polite">
          {headline}
        </p>
        {detail && <p className="ai-detail">{detail}</p>}
        {pageLine && <p className="ai-page">{pageLine}</p>}
      </div>
    </div>
  )
}

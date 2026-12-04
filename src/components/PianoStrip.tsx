import { memo } from 'react'

const BLACK = new Set([1, 3, 6, 8, 10])
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']

/** A keyboard that lights up the notes sounding right now. */
export const PianoStrip = memo(function PianoStrip({
  low,
  high,
  active,
}: {
  low: number
  high: number
  active: Set<number>
}) {
  const whites: number[] = []
  for (let m = low; m <= high; m++) if (!BLACK.has(m % 12)) whites.push(m)
  const w = 100 / whites.length
  const sounding = [...active].filter((m) => m >= low && m <= high).sort((a, b) => a - b)
  const label = sounding.length
    ? `Now sounding: ${sounding.map((m) => NAMES[m % 12] + (Math.floor(m / 12) - 1)).join(', ')}`
    : 'Keyboard, no notes sounding'

  return (
    <div className="piano" role="img" aria-label={label}>
      {whites.map((m) => (
        <div key={m} className={`key white${active.has(m) ? ' on' : ''}`}>
          {m % 12 === 0 && <span className="key-label">C{Math.floor(m / 12) - 1}</span>}
        </div>
      ))}
      {whites.map((m, i) =>
        m + 1 <= high && BLACK.has((m + 1) % 12) ? (
          <div
            key={`b${m}`}
            className={`key black${active.has(m + 1) ? ' on' : ''}`}
            style={{ left: `calc(${(i + 1) * w}% - ${w * 0.3}%)`, width: `${w * 0.6}%` }}
          />
        ) : null,
      )}
    </div>
  )
})

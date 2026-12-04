import { useState } from 'react'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

interface Props {
  playing: boolean
  loading: boolean
  ordinal: number
  measureCount: number
  measureLabel: (ordinal: number) => string
  baseBpm: number
  tempoFactor: number
  loop: { from: number; to: number } | null
  compact: boolean
  onToggle: () => void
  onStep: (delta: number) => void
  onSeek: (ordinal: number) => void
  onTempo: (factor: number) => void
  onLoop: (loop: { from: number; to: number } | null) => void
}

export function Transport(p: Props) {
  const [tempoOpen, setTempoOpen] = useState(false)
  const [loopOpen, setLoopOpen] = useState(false)
  const [from, setFrom] = useState(0)
  const [to, setTo] = useState(3)
  const bpm = Math.round(p.baseBpm * p.tempoFactor)
  const last = Math.max(0, p.measureCount - 1)

  const openLoop = () => {
    setFrom(p.loop?.from ?? p.ordinal)
    setTo(p.loop?.to ?? Math.min(last, p.ordinal + 3))
    setLoopOpen(true)
  }

  const progress = (
    <input
      className="progress"
      type="range"
      min={0}
      max={last}
      step={1}
      value={p.ordinal}
      aria-label="Measure"
      aria-valuetext={`Measure ${p.measureLabel(p.ordinal)} of ${p.measureCount}`}
      style={{ ['--fill' as string]: `${last ? (p.ordinal / last) * 100 : 0}%` }}
      onChange={(e) => p.onSeek(Number(e.target.value))}
    />
  )

  return (
    <>
      {!p.compact && <div className="progress-row">{progress}</div>}
      <div className="transport">
        <button
          className={`icon-btn round${p.loop ? ' is-accent' : ''}`}
          aria-label={p.loop ? `Looping measures ${p.measureLabel(p.loop.from)} to ${p.measureLabel(p.loop.to)}. Change loop` : 'Loop a section'}
          aria-pressed={!!p.loop}
          onClick={openLoop}
        >
          <Icon name="loop" size={22} />
          {!p.compact && <span className="btn-label">{p.loop ? `m. ${p.measureLabel(p.loop.from)}–${p.measureLabel(p.loop.to)}` : 'Loop'}</span>}
        </button>
        <button className="icon-btn" aria-label="Back one measure" onClick={() => p.onStep(-1)}>
          <Icon name="prev" size={24} />
        </button>
        <button
          className="play-btn"
          aria-label={p.loading ? 'Loading sounds' : p.playing ? 'Pause' : 'Play'}
          onClick={p.onToggle}
          disabled={p.loading}
        >
          {p.loading ? <span className="spinner" aria-hidden="true" /> : <Icon name={p.playing ? 'pause' : 'play'} size={26} />}
        </button>
        <button className="icon-btn" aria-label="Forward one measure" onClick={() => p.onStep(1)}>
          <Icon name="next" size={24} />
        </button>
        <button className="tempo-btn" aria-label={`Tempo ${bpm} beats per minute. Change tempo`} onClick={() => setTempoOpen(true)}>
          {bpm}
          {!p.compact && <span className="btn-label"> BPM</span>}
        </button>
      </div>
      {p.compact && <div className="progress-row compact">{progress}</div>}

      <Sheet open={tempoOpen} title="Tempo" onClose={() => setTempoOpen(false)}>
        <div className="stack">
          <p className="big-number" aria-live="polite">
            {bpm} <small>BPM</small>
          </p>
          <input
            type="range"
            min={0.4}
            max={1.6}
            step={0.05}
            value={p.tempoFactor}
            aria-label="Tempo"
            aria-valuetext={`${bpm} BPM, ${Math.round(p.tempoFactor * 100)} percent`}
            style={{ ['--fill' as string]: `${((p.tempoFactor - 0.4) / 1.2) * 100}%` }}
            onChange={(e) => p.onTempo(Number(e.target.value))}
          />
          <div className="row-between">
            <span className="muted">{Math.round(p.tempoFactor * 100)}% of written tempo ({Math.round(p.baseBpm)})</span>
            <button className="btn ghost" onClick={() => p.onTempo(1)}>
              Reset
            </button>
          </div>
        </div>
      </Sheet>

      <Sheet open={loopOpen} title="Loop a section" onClose={() => setLoopOpen(false)}>
        <div className="stack">
          <div className="two-col">
            <label className="field">
              <span>From measure</span>
              <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>
                {Array.from({ length: p.measureCount }, (_, i) => (
                  <option key={i} value={i}>
                    {p.measureLabel(i)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>To measure</span>
              <select value={to} onChange={(e) => setTo(Number(e.target.value))}>
                {Array.from({ length: p.measureCount }, (_, i) => (
                  <option key={i} value={i}>
                    {p.measureLabel(i)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="muted small">With repeats, a measure number can appear twice. They are listed in playing order.</p>
          <div className="row-end">
            {p.loop && (
              <button
                className="btn ghost"
                onClick={() => {
                  p.onLoop(null)
                  setLoopOpen(false)
                }}
              >
                Stop looping
              </button>
            )}
            <button
              className="btn primary"
              onClick={() => {
                p.onLoop({ from: Math.min(from, to), to: Math.max(from, to) })
                setLoopOpen(false)
              }}
            >
              Loop these measures
            </button>
          </div>
        </div>
      </Sheet>
    </>
  )
}

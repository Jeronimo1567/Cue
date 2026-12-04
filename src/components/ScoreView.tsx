import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { useEffect, useRef, useState } from 'react'
import type { PlayMeasure } from '../lib/musicxml'

interface Props {
  xml: string
  measures: PlayMeasure[]
  /** Index into `measures` (playback order) to highlight. */
  ordinal: number
  /** Part ids to show; null shows all parts. */
  visibleParts: string[] | null
  compact: boolean
}

/** Renders the score with OpenSheetMusicDisplay and highlights the measure being played. */
export function ScoreView({ xml, measures, ordinal, visibleParts, compact }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null)
  const cursorAt = useRef(0)
  const [ready, setReady] = useState(0) // bumps after each render so the cursor re-syncs
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let cancelled = false
    el.innerHTML = ''
    setError(null)
    const osmd = new OpenSheetMusicDisplay(el, {
      autoResize: true,
      backend: 'svg',
      drawTitle: false,
      drawSubtitle: false,
      drawComposer: false,
      drawLyricist: false,
      drawCredits: false,
      drawPartNames: true,
      followCursor: true,
      cursorsOptions: [{ type: 3, color: '#A78BFA', alpha: 0.35, follow: true }],
    })
    osmdRef.current = osmd
    osmd
      .load(xml)
      .then(() => {
        if (cancelled) return
        osmd.zoom = compact ? 0.55 : 0.75
        osmd.render()
        osmd.cursor.show()
        cursorAt.current = 0
        setReady((n) => n + 1)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not draw this score.')
      })
    return () => {
      cancelled = true
      osmdRef.current = null
      osmd.clear()
    }
  }, [xml, compact])

  // Show only some parts.
  useEffect(() => {
    const osmd = osmdRef.current
    if (!osmd?.Sheet || !ready) return
    const key = visibleParts?.join('|') ?? '*'
    let changed = false
    for (const inst of osmd.Sheet.Instruments) {
      const visible = !visibleParts || visibleParts.includes(inst.IdString)
      if (inst.Visible !== visible) {
        inst.Visible = visible
        changed = true
      }
    }
    if (changed) {
      osmd.render()
      osmd.cursor.reset()
      osmd.cursor.show()
      cursorAt.current = 0
      setReady((n) => n + 1)
    }
    void key
  }, [visibleParts, ready])

  // Move the measure cursor to follow playback.
  useEffect(() => {
    const osmd = osmdRef.current
    if (!osmd?.Sheet || !ready || !measures.length) return
    const cursor = osmd.cursor
    const target = Math.max(0, Math.min(ordinal, measures.length - 1))
    if (target < cursorAt.current) {
      cursor.reset()
      cursorAt.current = 0
    }
    while (cursorAt.current < target && !cursor.Iterator.EndReached) {
      cursor.nextMeasure()
      cursorAt.current++
    }
    // If the renderer unrolled repeats differently, fall back to the written measure.
    const want = measures[target].sourceIndex
    if (cursor.Iterator.CurrentMeasureIndex !== want) {
      cursor.reset()
      let guard = 0
      while (cursor.Iterator.CurrentMeasureIndex < want && !cursor.Iterator.EndReached && guard++ < 5000) {
        cursor.nextMeasure()
      }
      cursorAt.current = target
    }
  }, [ordinal, ready, measures])

  return (
    <div className="score-scroll">
      {error && <p className="score-error">{error}</p>}
      <div ref={host} className="score-host" />
    </div>
  )
}

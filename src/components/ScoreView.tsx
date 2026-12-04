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
  // Set only once a score has finished drawing, and cleared before it's torn down,
  // so the cursor code never touches a half-loaded renderer.
  const live = useRef<OpenSheetMusicDisplay | null>(null)
  const cursorAt = useRef(0)
  const [ready, setReady] = useState(0) // bumps after each render so the cursor re-syncs
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let cancelled = false
    live.current = null
    el.innerHTML = ''
    setError(null)
    let osmd: OpenSheetMusicDisplay
    try {
      osmd = new OpenSheetMusicDisplay(el, {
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
    } catch {
      setError('Could not draw this score.')
      return
    }
    osmd
      .load(xml)
      .then(() => {
        if (cancelled) return
        osmd.zoom = compact ? 0.55 : 0.75
        osmd.render()
        osmd.cursor?.show()
        cursorAt.current = 0
        live.current = osmd
        setReady((n) => n + 1)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? `Could not draw this score: ${e.message}` : 'Could not draw this score.')
      })
    return () => {
      cancelled = true
      live.current = null
      try {
        osmd.clear()
      } catch {
        /* already gone */
      }
    }
  }, [xml, compact])

  // Show only some parts.
  useEffect(() => {
    const osmd = live.current
    if (!osmd?.Sheet || !ready) return
    try {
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
        osmd.cursor?.reset()
        osmd.cursor?.show()
        cursorAt.current = 0
        setReady((n) => n + 1)
      }
    } catch (e) {
      console.warn('Could not change visible parts', e)
    }
  }, [visibleParts, ready])

  // Move the measure cursor to follow playback.
  useEffect(() => {
    const osmd = live.current
    const cursor = osmd?.cursor
    if (!osmd || !cursor?.Iterator || !ready || !measures.length) return
    try {
      const target = Math.max(0, Math.min(ordinal, measures.length - 1))
      if (target < cursorAt.current) {
        cursor.reset()
        cursorAt.current = 0
      }
      while (cursorAt.current < target && cursor.Iterator && !cursor.Iterator.EndReached) {
        cursor.nextMeasure()
        cursorAt.current++
      }
      // If the renderer unrolled repeats differently, fall back to the written measure.
      const want = measures[target].sourceIndex
      if (cursor.Iterator && cursor.Iterator.CurrentMeasureIndex !== want) {
        cursor.reset()
        let guard = 0
        while (
          cursor.Iterator &&
          cursor.Iterator.CurrentMeasureIndex < want &&
          !cursor.Iterator.EndReached &&
          guard++ < 5000
        ) {
          cursor.nextMeasure()
        }
        cursorAt.current = target
      }
    } catch (e) {
      // The highlight is a nicety; never let it take down playback.
      console.warn('Could not move the measure highlight', e)
    }
  }, [ordinal, ready, measures])

  return (
    <div className="score-scroll">
      {error && <p className="score-error">{error}</p>}
      <div ref={host} className="score-host" />
    </div>
  )
}

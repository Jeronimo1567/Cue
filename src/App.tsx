import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Icon } from './components/Icon'
import { ImportSheet, type Imported } from './components/ImportSheet'
import { Library } from './components/Library'
import { ModePicker, PartChips, PartList } from './components/Mixer'
import { PianoStrip } from './components/PianoStrip'
import { ScoreView } from './components/ScoreView'
import { SettingsSheet } from './components/SettingsSheet'
import { Sheet } from './components/Sheet'
import { Transport } from './components/Transport'
import { DEMO_SCORE } from './lib/demo'
import { isPianoProgram } from './lib/gm'
import {
  deletePiece, listPieces, loadPrefs, loadXml, newId, renamePiece, savePiece, savePrefs,
  type PieceMeta, type PiecePrefs,
} from './lib/library'
import { parseMusicXML, type ParsedScore, type Track } from './lib/musicxml'
import { Player, unlockIOSAudio } from './lib/player'
import { toMusicXML } from './lib/scoreJson'
import { loadSettings, saveSettings, type Settings } from './lib/settings'

interface Current {
  meta: PieceMeta
  xml: string
  score: ParsedScore
}

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const on = () => setMatch(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return match
}

function defaultPrefs(score: ParsedScore): PiecePrefs {
  const hasAccomp = score.tracks.some((t) => t.role === 'accomp')
  return {
    selected: score.tracks.filter((t) => t.role === 'vocal').map((t) => t.id),
    mode: hasAccomp ? 'partsAccomp' : 'parts',
    volumes: {},
    muted: {},
    roles: {},
    tempoFactor: 1,
  }
}

function gainFor(t: Track, p: PiecePrefs): number {
  if (p.muted[t.id]) return 0
  const vol = p.volumes[t.id] ?? 1
  if (t.role === 'vocal') {
    if (!p.selected.includes(t.id)) return 0
    return vol * { parts: 1, partsAccomp: 1, accomp: 0, accompSoft: 0.32 }[p.mode]
  }
  return p.mode === 'parts' ? 0 : vol
}

function subtitleFor(score: ParsedScore) {
  const vocalTracks = score.tracks.filter((t) => t.role === 'vocal')
  const others = score.tracks.filter((t) => t.role === 'accomp').map((t) => t.name)
  const v = vocalTracks.every((t) => t.short.length === 1)
    ? vocalTracks.map((t) => t.short).join('')
    : vocalTracks.map((t) => t.name).join(', ')
  return [score.composer, [v, ...others.slice(0, 2)].filter(Boolean).join(' + ')].filter(Boolean).join(' · ')
}

function measureAt(score: ParsedScore, q: number) {
  const ms = score.measures
  let lo = 0
  let hi = ms.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (ms[mid].start <= q + 1e-6) lo = mid
    else hi = mid - 1
  }
  return lo
}

export default function App() {
  const wide = useMedia('(min-width: 1100px)')
  const tablet = useMedia('(min-width: 700px)')

  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [pieces, setPieces] = useState<PieceMeta[]>([])
  const [current, setCurrent] = useState<Current | null>(null)
  const [prefs, setPrefs] = useState<PiecePrefs | null>(null)
  const [phoneView, setPhoneView] = useState<'library' | 'player'>('player')
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mixOpen, setMixOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [showMine, setShowMine] = useState(false)
  const [aiNoticeHidden, setAiNoticeHidden] = useState<Record<string, boolean>>({})

  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState<string | null>(null)
  const [ordinal, setOrdinal] = useState(0)
  const [active, setActive] = useState<Set<number>>(new Set())
  const [loop, setLoop] = useState<{ from: number; to: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const playerRef = useRef<Player | null>(null)
  const prefsRef = useRef<PiecePrefs | null>(null)
  prefsRef.current = prefs

  const player = useCallback(() => {
    if (!playerRef.current) {
      const p = new Player()
      p.getGain = (t) => (prefsRef.current ? gainFor(t, prefsRef.current) : 0)
      p.onEnd = () => setPlaying(false)
      playerRef.current = p
    }
    return playerRef.current
  }, [])

  // Tracks with the user's voice/accompaniment overrides applied.
  const tracks = useMemo<Track[]>(() => {
    if (!current) return []
    return current.score.tracks.map((t) => {
      const role = prefs?.roles[t.id] ?? t.role
      return { ...t, role, isPiano: role === 'accomp' && isPianoProgram(t.program) }
    })
  }, [current, prefs?.roles])

  const loadSounds = useCallback(async () => {
    const p = player()
    try {
      setLoading('Loading sounds…')
      await p.loadSounds((done, total) => setLoading(`Loading sounds ${done}/${total}…`))
      setLoading(null)
    } catch {
      setLoading(null)
      setError('Some instrument sounds could not be loaded. Check your connection and try again.')
    }
  }, [player])

  const openPiece = useCallback(
    async (meta: PieceMeta) => {
      setError(null)
      const xml = await loadXml(meta.id)
      if (!xml) {
        setError('This piece could not be found on this device.')
        return
      }
      let score: ParsedScore
      try {
        score = parseMusicXML(xml)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not read this score.')
        return
      }
      const p = player()
      p.setScore(score)
      setPlaying(false)
      setOrdinal(0)
      setActive(new Set())
      setLoop(null)
      p.loop = null
      const saved = await loadPrefs(meta.id)
      const pr = saved ? { ...defaultPrefs(score), ...saved } : defaultPrefs(score)
      prefsRef.current = pr
      p.tempoFactor = pr.tempoFactor
      p.voiceSound = loadSettings().voiceSound
      p.setTracks(
        score.tracks.map((t) => {
          const role = pr.roles[t.id] ?? t.role
          return { ...t, role, isPiano: role === 'accomp' && isPianoProgram(t.program) }
        }),
      )
      setPrefs(pr)
      setCurrent({ meta, xml, score })
      setPhoneView('player')
      setLibraryOpen(false)
      void loadSounds()
    },
    [player, loadSounds],
  )

  // First launch: load the library, adding the demo piece if it's empty.
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      let list = await listPieces()
      if (!list.length) {
        const xml = toMusicXML(DEMO_SCORE)
        const score = parseMusicXML(xml)
        const meta: PieceMeta = {
          id: newId(), title: score.title, composer: score.composer, subtitle: subtitleFor(score),
          createdAt: Date.now(), source: 'demo',
        }
        await savePiece(meta, xml)
        list = await listPieces()
      }
      setPieces(list)
      if (list[0]) void openPiece(list[0])
    })()
  }, [openPiece])

  // Keep the player in sync with role changes.
  useEffect(() => {
    const p = playerRef.current
    if (!p || !current) return
    p.setTracks(tracks)
    void p.loadSounds().then(() => p.restart())
  }, [tracks, current])

  // Follow playback position.
  useEffect(() => {
    if (!playing || !current) return
    let raf = 0
    let lastKey = ''
    let lastOrd = -1
    const frame = () => {
      const p = playerRef.current!
      const q = p.position()
      const ord = measureAt(current.score, q)
      if (ord !== lastOrd) {
        lastOrd = ord
        setOrdinal(ord)
      }
      const notes = p.activeNotes(q)
      const key = [...notes].sort().join(',')
      if (key !== lastKey) {
        lastKey = key
        setActive(notes)
      }
      if (!p.playing) {
        setPlaying(false)
        setActive(new Set())
        return
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [playing, current])

  const updatePrefs = (next: PiecePrefs) => {
    setPrefs(next)
    prefsRef.current = next
    if (current) void savePrefs(current.meta.id, next)
  }

  const togglePlay = async () => {
    const p = player()
    unlockIOSAudio(p.ctx)
    if (p.playing) {
      p.pause()
      setPlaying(false)
      setActive(new Set())
      return
    }
    try {
      if (!current) return
      setLoading('Loading sounds…')
      await p.play(current.score.measures[ordinal]?.start ?? 0)
      setLoading(null)
      setPlaying(true)
    } catch {
      setLoading(null)
      setError('Playback could not start. Check your connection and try again.')
    }
  }

  const seekOrdinal = (ord: number) => {
    if (!current) return
    const ms = current.score.measures
    const t = Math.max(0, Math.min(ms.length - 1, ord))
    setOrdinal(t)
    player().seek(ms[t].start)
  }

  const applyLoop = (l: { from: number; to: number } | null) => {
    if (!current) return
    const ms = current.score.measures
    setLoop(l)
    const p = player()
    p.loop = l ? { start: ms[l.from].start, end: ms[l.to].start + ms[l.to].length } : null
    if (l) seekOrdinal(l.from)
  }

  const setTempo = (f: number) => {
    player().setTempoFactor(f)
    if (prefs) updatePrefs({ ...prefs, tempoFactor: f })
  }

  const onImported = async (r: Imported) => {
    const score = parseMusicXML(r.xml) // throws a readable error for bad files
    const title = r.title && r.title !== 'Untitled score' ? r.title : score.title
    const meta: PieceMeta = {
      id: newId(),
      title: title === 'Untitled' ? 'Untitled score' : title,
      composer: r.composer || score.composer,
      subtitle: subtitleFor(score),
      createdAt: Date.now(),
      source: r.source,
    }
    await savePiece(meta, r.xml)
    setPieces(await listPieces())
    await openPiece(meta)
  }

  const saveAppSettings = (s: Settings) => {
    setSettings(s)
    saveSettings(s)
    const p = playerRef.current
    if (p && p.voiceSound !== s.voiceSound) {
      p.voiceSound = s.voiceSound
      void loadSounds().then(() => p.restart())
    }
  }

  const download = () => {
    if (!current) return
    const blob = new Blob([current.xml], { type: 'application/vnd.recordare.musicxml+xml' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${current.meta.title.replace(/[^\p{L}\d -]/gu, '').trim() || 'score'}.musicxml`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }

  const library = (
    <Library
      pieces={pieces}
      currentId={current?.meta.id ?? null}
      onOpen={(p) => void openPiece(p)}
      onAdd={() => setImportOpen(true)}
      onSettings={() => setSettingsOpen(true)}
      onRename={async (p, title) => {
        await renamePiece(p.id, title)
        setPieces(await listPieces())
        if (current?.meta.id === p.id) setCurrent({ ...current, meta: { ...current.meta, title } })
      }}
      onDelete={async (p) => {
        await deletePiece(p.id)
        const list = await listPieces()
        setPieces(list)
        if (current?.meta.id === p.id) {
          player().stop()
          setPlaying(false)
          setCurrent(null)
          if (list[0]) void openPiece(list[0])
        }
      }}
    />
  )

  const score = current?.score
  const measureLabel = (ord: number) => score?.measures[ord]?.number ?? String(ord + 1)
  const range = useMemo(() => {
    if (!score) return { low: 48, high: 83 }
    const pitches = score.notes.map((n) => n.midi)
    const min = Math.min(...pitches, 60)
    const max = Math.max(...pitches, 72)
    const octaves = wide ? 5 : tablet ? 4 : 3
    let low = Math.floor(min / 12) * 12
    let high = Math.ceil((max + 1) / 12) * 12 - 1
    if ((high - low + 1) / 12 > octaves) {
      // Too wide for the screen: center on the vocal parts.
      const vocal = score.notes.filter((n) => tracks[n.track]?.role === 'vocal').map((n) => n.midi)
      const mid = vocal.length ? vocal.reduce((a, b) => a + b, 0) / vocal.length : 64
      low = Math.round(mid / 12 - octaves / 2) * 12
      high = low + octaves * 12 - 1
    }
    return { low: Math.max(21, low), high: Math.min(108, high) }
  }, [score, tracks, wide, tablet])

  const visibleParts = useMemo(() => {
    if (!showMine || !prefs) return null
    const ids = tracks.filter((t) => t.role === 'vocal' && prefs.selected.includes(t.id)).map((t) => t.partId)
    return ids.length ? [...new Set(ids)] : null
  }, [showMine, prefs, tracks])

  const mixer = prefs && current && (
    <>
      <section>
        <h2 className="section-label">Mix</h2>
        <ModePicker tracks={tracks} prefs={prefs} onChange={updatePrefs} layout="list" />
      </section>
      <section>
        <h2 className="section-label">Parts</h2>
        <PartList tracks={tracks} prefs={prefs} onChange={updatePrefs} />
      </section>
    </>
  )

  const playerView = (
    <main className="player" aria-label="Player">
      <header className="player-head">
        {!tablet && (
          <button className="icon-btn boxed" aria-label="Library" onClick={() => setPhoneView('library')}>
            <Icon name="back" />
          </button>
        )}
        {tablet && !wide && (
          <button className="icon-btn boxed" aria-label="Open library" onClick={() => setLibraryOpen(true)}>
            <Icon name="library" />
          </button>
        )}
        <div className="title-block">
          <h1 className="piece-heading">{current?.meta.title ?? 'No score open'}</h1>
          <p className="muted small">
            {current ? (
              <>
                m. {measureLabel(ordinal)} of {score?.sourceMeasureCount}
                {current.meta.subtitle && <> · {current.meta.subtitle}</>}
              </>
            ) : (
              'Add sheet music to get started'
            )}
          </p>
        </div>
        <button className="icon-btn boxed" aria-label="More options" onClick={() => setMenuOpen(true)}>
          <Icon name="more" />
        </button>
      </header>

      {current?.meta.source === 'ai' && !aiNoticeHidden[current.meta.id] && (
        <div className="notice inline" role="note">
          <Icon name="sparkle" size={18} />
          <p>Read by Claude from your pages. Listen through and compare with your copy. To fix notes, download the MusicXML, edit it in MuseScore and add it again.</p>
          <button className="icon-btn small" aria-label="Dismiss" onClick={() => setAiNoticeHidden((h) => ({ ...h, [current.meta.id]: true }))}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      {error && (
        <div className="notice inline error-notice" role="alert">
          <p>{error}</p>
          <button className="icon-btn small" aria-label="Dismiss" onClick={() => setError(null)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      <section className="score-card" aria-label="Score">
        {current ? (
          <ErrorBoundary
            key={current.meta.id}
            fallback={(retry) => (
              <div className="empty">
                <p>This score couldn't be drawn, but it can still play.</p>
                <button className="btn" onClick={retry}>Try again</button>
              </div>
            )}
          >
            <ScoreView
              xml={current.xml}
              measures={current.score.measures}
              ordinal={ordinal}
              visibleParts={visibleParts}
              compact={!tablet}
            />
          </ErrorBoundary>
        ) : (
          <div className="empty">
            <p>Your library is empty.</p>
            <button className="btn primary" onClick={() => setImportOpen(true)}>
              <Icon name="plus" size={18} /> Add sheet music
            </button>
          </div>
        )}
      </section>

      <PianoStrip low={range.low} high={range.high} active={active} />

      {!tablet && prefs && (
        <section className="phone-controls">
          <div className="row-chips">
            <PartChips tracks={tracks} prefs={prefs} onChange={updatePrefs} />
            <button className="icon-btn boxed" aria-label="Open mixer" onClick={() => setMixOpen(true)}>
              <Icon name="sliders" />
            </button>
          </div>
          <ModePicker tracks={tracks} prefs={prefs} onChange={updatePrefs} layout="grid" />
        </section>
      )}

      {current && score && (
        <Transport
          playing={playing}
          loading={!!loading && !playing}
          ordinal={ordinal}
          measureCount={score.measures.length}
          measureLabel={measureLabel}
          baseBpm={playerRef.current?.bpmAt(score.measures[ordinal]?.start ?? 0) ?? 90}
          tempoFactor={prefs?.tempoFactor ?? 1}
          loop={loop}
          compact={!tablet}
          onToggle={() => void togglePlay()}
          onStep={(d) => seekOrdinal(ordinal + d)}
          onSeek={seekOrdinal}
          onTempo={setTempo}
          onLoop={applyLoop}
        />
      )}
      <p className="visually-hidden" aria-live="polite">{loading ?? ''}</p>
    </main>
  )

  return (
    <div className={`app ${wide ? 'is-wide' : tablet ? 'is-tablet' : 'is-phone'}`}>
      {wide && <aside className="col-library">{library}</aside>}
      {!tablet && phoneView === 'library' ? <div className="phone-library">{library}</div> : playerView}
      {tablet && mixer && <aside className="col-mixer" aria-label="Mixer">{mixer}</aside>}

      {tablet && !wide && (
        <Sheet open={libraryOpen} title="Library" onClose={() => setLibraryOpen(false)}>
          {library}
        </Sheet>
      )}
      <Sheet open={mixOpen} title="Mixer" onClose={() => setMixOpen(false)}>
        <div className="stack">{mixer}</div>
      </Sheet>
      <Sheet open={menuOpen} title="Options" onClose={() => setMenuOpen(false)}>
        <div className="menu">
          <button className="menu-item" onClick={() => { setShowMine((v) => !v); setMenuOpen(false) }}>
            <Icon name="eye" /> {showMine ? 'Show all parts in the score' : 'Show only my parts in the score'}
          </button>
          <button className="menu-item" disabled={!current} onClick={() => { download(); setMenuOpen(false) }}>
            <Icon name="download" /> Download MusicXML
          </button>
          <button className="menu-item" onClick={() => { setMenuOpen(false); setImportOpen(true) }}>
            <Icon name="plus" /> Add sheet music
          </button>
          <button className="menu-item" onClick={() => { setMenuOpen(false); setSettingsOpen(true) }}>
            <Icon name="settings" /> Settings
          </button>
        </div>
      </Sheet>
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} onImported={onImported} />
      <SettingsSheet open={settingsOpen} settings={settings} onClose={() => setSettingsOpen(false)} onSave={saveAppSettings} />
    </div>
  )
}

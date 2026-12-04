import { useRef, useState } from 'react'
import { imageFileToPage, pdfFileToPages, type PageImage } from '../lib/images'
import { readMxl } from '../lib/mxl'
import { transcribe, type Progress } from '../lib/omr'
import { AiProgress, type Preparing } from './AiProgress'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

export interface Imported {
  xml: string
  source: 'musicxml' | 'ai'
  title?: string
  composer?: string
}

interface Props {
  open: boolean
  onClose: () => void
  onImported: (r: Imported) => Promise<void>
}

export function ImportSheet({ open, onClose, onImported }: Props) {
  const [pages, setPages] = useState<PageImage[]>([])
  const [busy, setBusy] = useState<string | null>(null) // opening a file / preparing photos
  const [progress, setProgress] = useState<Progress | Preparing | null>(null) // Cue AI at work
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)

  const reset = () => {
    setPages([])
    setBusy(null)
    setProgress(null)
    setError(null)
  }

  const close = () => {
    abort.current?.abort()
    reset()
    onClose()
  }

  const addXml = async (file: File) => {
    setError(null)
    try {
      setBusy('Opening…')
      const xml = /\.mxl$/i.test(file.name) ? readMxl(await file.arrayBuffer()) : await file.text()
      await onImported({ xml, source: 'musicxml' })
      reset()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open this file.')
      setBusy(null)
    }
  }

  const addImages = async (files: FileList | null) => {
    if (!files?.length) return
    setError(null)
    try {
      const added: PageImage[] = []
      for (const f of Array.from(files)) {
        if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
          added.push(...(await pdfFileToPages(f, (n, t) => setBusy(`Preparing PDF page ${n} of ${t}…`))))
        } else if (/\.(mxl|musicxml|xml)$/i.test(f.name)) {
          await addXml(f)
          return
        } else {
          setBusy('Preparing your photo…')
          added.push(await imageFileToPage(f))
        }
      }
      setPages((p) => [...p, ...added])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read these files.')
    } finally {
      setBusy(null)
    }
  }

  const run = async () => {
    setError(null)
    setProgress({ stage: 'preparing', label: 'Sending your pages' })
    abort.current = new AbortController()
    try {
      const r = await transcribe(pages, setProgress, abort.current.signal)
      await onImported({ xml: r.xml, source: 'ai', title: r.title, composer: r.composer })
      reset()
      onClose()
    } catch (e) {
      if (abort.current?.signal.aborted) return
      setError(e instanceof Error ? e.message : 'Cue AI could not read these pages.')
      setProgress(null)
    }
  }

  const cancel = () => {
    abort.current?.abort()
    setProgress(null)
  }

  const working = progress !== null
  const currentPage = progress && progress.stage !== 'preparing' ? progress.page : 0

  return (
    <Sheet open={open} title={working ? 'Reading your music' : 'Add sheet music'} onClose={close} wide>
      {working ? (
        <div className="ai-working">
          <div className="scan" aria-hidden="true">
            {pages[currentPage] && <img src={pages[currentPage].previewUrl} alt="" />}
            <span className="scan-line" />
          </div>
          <AiProgress progress={progress} />
          <p className="muted small center">This can take a minute or two per page. Keep Cue open while it works.</p>
          <div className="row-center">
            <button className="btn ghost" onClick={cancel}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="stack">
          <section className="import-card">
            <div className="import-icon"><Icon name="music" /></div>
            <div className="import-text">
              <h3>MusicXML file</h3>
              <p className="muted small">Plays exactly as written. Export it from MuseScore, Finale, Sibelius or Dorico (.musicxml, .xml or .mxl).</p>
            </div>
            <label className="btn">
              Choose file
              <input
                type="file"
                accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml"
                className="visually-hidden"
                disabled={!!busy}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void addXml(f)
                }}
              />
            </label>
          </section>

          <section className="import-card column">
            <div className="row-start">
              <div className="import-icon"><Icon name="sparkle" /></div>
              <div className="import-text">
                <h3>Photo or PDF</h3>
                <p className="muted small">Cue AI reads the notes and finds every part for you. Clear, flat, well-lit pages work best.</p>
              </div>
            </div>

            <div className="row-start wrap">
              <label className="btn">
                <Icon name="camera" size={18} /> Take photo
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="visually-hidden"
                  disabled={!!busy}
                  onChange={(e) => {
                    void addImages(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
              <label className="btn">
                <Icon name="file" size={18} /> Choose photos or PDF
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  className="visually-hidden"
                  disabled={!!busy}
                  onChange={(e) => {
                    void addImages(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
            </div>

            {pages.length > 0 && (
              <ol className="thumbs" aria-label="Pages to read">
                {pages.map((pg, i) => (
                  <li key={i} className="thumb">
                    <img src={pg.previewUrl} alt={`Page ${i + 1}`} />
                    <span className="thumb-n">{i + 1}</span>
                    <button
                      className="thumb-x"
                      aria-label={`Remove page ${i + 1}`}
                      disabled={!!busy}
                      onClick={() => setPages((p) => p.filter((_, k) => k !== i))}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </li>
                ))}
              </ol>
            )}

            {pages.length > 0 && (
              <div className="row-end">
                <button className="btn primary" disabled={!!busy} onClick={() => void run()}>
                  <Icon name="sparkle" size={18} /> Read {pages.length} {pages.length === 1 ? 'page' : 'pages'} with Cue AI
                </button>
              </div>
            )}
          </section>

          <div aria-live="polite" className="status-line">
            {busy && (
              <p className="row-start">
                <span className="spinner small" aria-hidden="true" /> {busy}
              </p>
            )}
            {error && <p className="error" role="alert">{error}</p>}
          </div>
        </div>
      )}
    </Sheet>
  )
}

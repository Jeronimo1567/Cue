import { useEffect, useState } from 'react'
import { testConnection } from '../lib/omr'
import type { Settings } from '../lib/settings'
import { Sheet } from './Sheet'

interface Props {
  open: boolean
  settings: Settings
  onClose: () => void
  onSave: (s: Settings) => void
}

export function SettingsSheet({ open, settings, onClose, onSave }: Props) {
  const [draft, setDraft] = useState(settings)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    if (open) {
      setDraft(settings)
      setStatus(null)
    }
  }, [open, settings])

  const update = (patch: Partial<Settings>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setStatus(null)
  }

  const test = async () => {
    setTesting(true)
    setStatus(null)
    try {
      await testConnection(draft)
      setStatus({ ok: true, text: 'Connected. Claude is ready to read your sheet music.' })
    } catch (e) {
      setStatus({ ok: false, text: e instanceof Error ? e.message : 'Connection failed.' })
    } finally {
      setTesting(false)
    }
  }

  return (
    <Sheet open={open} title="Settings" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          onSave(draft)
          onClose()
        }}
      >
        <fieldset className="fieldset">
          <legend>Claude API (for photos and PDFs)</legend>
          <div className="segmented" role="radiogroup" aria-label="Where your key is stored">
            <button
              type="button"
              role="radio"
              aria-checked={draft.keySource === 'device'}
              className={draft.keySource === 'device' ? 'is-on' : ''}
              onClick={() => update({ keySource: 'device' })}
            >
              Key on this device
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={draft.keySource === 'server'}
              className={draft.keySource === 'server' ? 'is-on' : ''}
              onClick={() => update({ keySource: 'server' })}
            >
              Key on my server
            </button>
          </div>

          {draft.keySource === 'device' ? (
            <>
              <label className="field">
                <span>API key</span>
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="sk-ant-…"
                  value={draft.apiKey}
                  onChange={(e) => update({ apiKey: e.target.value })}
                />
              </label>
              <p className="muted small">
                Saved only on this device and sent only to api.anthropic.com. Create a key at console.anthropic.com.
              </p>
            </>
          ) : (
            <>
              <label className="field">
                <span>Server passcode</span>
                <input
                  type="password"
                  autoComplete="off"
                  value={draft.serverPasscode}
                  onChange={(e) => update({ serverPasscode: e.target.value })}
                />
              </label>
              <p className="muted small">
                For when the app is hosted on Vercel with ANTHROPIC_API_KEY set. Enter the APP_PASSCODE you chose there.
              </p>
            </>
          )}

          <label className="field">
            <span>Model</span>
            <select value={draft.model} onChange={(e) => update({ model: e.target.value as Settings['model'] })}>
              <option value="claude-opus-5-5">Claude Opus 5.5 (most accurate)</option>
              <option value="claude-sonnet-5-5">Claude Sonnet 5.5 (about half the cost)</option>
            </select>
          </label>

          <div className="row-start wrap">
            <button type="button" className="btn" onClick={() => void test()} disabled={testing}>
              {testing ? 'Testing…' : 'Test connection'}
            </button>
            <span aria-live="polite" className={status ? (status.ok ? 'ok small' : 'error small') : ''}>
              {status?.text}
            </span>
          </div>
        </fieldset>

        <fieldset className="fieldset">
          <legend>Sound</legend>
          <label className="field">
            <span>Voice parts play as</span>
            <select value={draft.voiceSound} onChange={(e) => update({ voiceSound: e.target.value as Settings['voiceSound'] })}>
              <option value="piano">Piano</option>
              <option value="choir_aahs">Choir “aah”</option>
              <option value="voice_oohs">Voice “ooh”</option>
            </select>
          </label>
        </fieldset>

        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary">Save</button>
        </div>
      </form>
    </Sheet>
  )
}

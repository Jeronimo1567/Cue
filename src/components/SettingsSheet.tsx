import { useEffect, useState } from 'react'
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

  useEffect(() => {
    if (open) setDraft(settings)
  }, [open, settings])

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
          <legend>Sound</legend>
          <label className="field">
            <span>Voice parts play as</span>
            <select
              value={draft.voiceSound}
              onChange={(e) => setDraft({ ...draft, voiceSound: e.target.value as Settings['voiceSound'] })}
            >
              <option value="piano">Piano</option>
              <option value="choir_aahs">Choir “aah”</option>
              <option value="voice_oohs">Voice “ooh”</option>
            </select>
          </label>
        </fieldset>
        <p className="muted small">Your library is saved on this device.</p>
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary">Save</button>
        </div>
      </form>
    </Sheet>
  )
}

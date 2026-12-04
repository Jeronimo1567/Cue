import type { Mode, PiecePrefs } from '../lib/library'
import type { Role, Track } from '../lib/musicxml'

export const MODES: { id: Mode; label: string; short: string; hint: string; needsAccomp: boolean }[] = [
  { id: 'parts', label: 'Parts only (piano)', short: 'Parts only', hint: 'Your parts on piano', needsAccomp: false },
  { id: 'partsAccomp', label: 'Parts + accompaniment', short: 'Parts + accomp.', hint: 'Your parts with all instruments', needsAccomp: true },
  { id: 'accomp', label: 'Accompaniment only', short: 'Accomp. only', hint: 'Instruments, no voices', needsAccomp: true },
  { id: 'accompSoft', label: 'Accompaniment + soft parts', short: 'Accomp. + soft parts', hint: 'Your parts quietly behind', needsAccomp: true },
]

interface MixProps {
  tracks: Track[]
  prefs: PiecePrefs
  onChange: (p: PiecePrefs) => void
}

export function ModePicker({ tracks, prefs, onChange, layout }: MixProps & { layout: 'grid' | 'list' }) {
  const hasAccomp = tracks.some((t) => t.role === 'accomp')
  return (
    <div role="radiogroup" aria-label="Playback mix" className={layout === 'grid' ? 'mode-grid' : 'mode-list'}>
      {MODES.map((m) => {
        const disabled = m.needsAccomp && !hasAccomp
        const checked = prefs.mode === m.id
        return (
          <button
            key={m.id}
            role="radio"
            aria-checked={checked}
            disabled={disabled}
            title={disabled ? 'This score has no accompaniment parts' : m.hint}
            className={`mode${checked ? ' is-on' : ''}`}
            onClick={() => onChange({ ...prefs, mode: m.id })}
          >
            {layout === 'grid' ? m.short : m.label}
          </button>
        )
      })}
    </div>
  )
}

/** Big S / A / T / B toggles for the vocal parts. */
export function PartChips({ tracks, prefs, onChange }: MixProps) {
  const vocals = tracks.filter((t) => t.role === 'vocal')
  if (!vocals.length) {
    return <p className="hint">No voice parts found. Open Mix to mark which parts are voices.</p>
  }
  return (
    <div className="chips" role="group" aria-label="Vocal parts to play">
      {vocals.map((t) => {
        const on = prefs.selected.includes(t.id)
        return (
          <button
            key={t.id}
            aria-pressed={on}
            aria-label={t.name}
            title={t.name}
            className={`chip${on ? ' is-on' : ''}`}
            onClick={() =>
              onChange({
                ...prefs,
                selected: on ? prefs.selected.filter((x) => x !== t.id) : [...prefs.selected, t.id],
              })
            }
          >
            {t.short}
          </button>
        )
      })}
    </div>
  )
}

/** Every part with on/off, volume and voice/accompaniment role. */
export function PartList({ tracks, prefs, onChange }: MixProps) {
  const setRole = (t: Track, role: Role) => {
    const selected = role === 'vocal' ? [...new Set([...prefs.selected, t.id])] : prefs.selected.filter((x) => x !== t.id)
    onChange({ ...prefs, roles: { ...prefs.roles, [t.id]: role }, selected })
  }
  return (
    <ul className="part-list">
      {tracks.map((t) => {
        const vocal = t.role === 'vocal'
        const on = vocal ? prefs.selected.includes(t.id) : !prefs.muted[t.id]
        const vol = prefs.volumes[t.id] ?? 1
        return (
          <li key={t.id} className="part-row">
            <button
              className={`part-toggle${on ? ' is-on' : ''}`}
              aria-pressed={on}
              aria-label={`${on ? 'Turn off' : 'Turn on'} ${t.name}`}
              onClick={() =>
                vocal
                  ? onChange({
                      ...prefs,
                      selected: on ? prefs.selected.filter((x) => x !== t.id) : [...prefs.selected, t.id],
                    })
                  : onChange({ ...prefs, muted: { ...prefs.muted, [t.id]: on } })
              }
            >
              {t.short}
            </button>
            <div className="part-main">
              <div className="part-name">
                <span>{t.name}</span>
                <select
                  aria-label={`${t.name} is a`}
                  value={t.role}
                  onChange={(e) => setRole(t, e.target.value as Role)}
                >
                  <option value="vocal">Voice part</option>
                  <option value="accomp">Accompaniment</option>
                </select>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={vol}
                aria-label={`${t.name} volume`}
                style={{ ['--fill' as string]: `${vol * 100}%` }}
                onChange={(e) => onChange({ ...prefs, volumes: { ...prefs.volumes, [t.id]: Number(e.target.value) } })}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

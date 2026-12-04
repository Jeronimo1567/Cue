import { useState } from 'react'
import type { PieceMeta } from '../lib/library'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

interface Props {
  pieces: PieceMeta[]
  currentId: string | null
  onOpen: (p: PieceMeta) => void
  onAdd: () => void
  onSettings: () => void
  onRename: (p: PieceMeta, title: string) => void
  onDelete: (p: PieceMeta) => void
}

export function Library({ pieces, currentId, onOpen, onAdd, onSettings, onRename, onDelete }: Props) {
  const [editing, setEditing] = useState<PieceMeta | null>(null)
  const [title, setTitle] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <nav className="library" aria-label="Library">
      <div className="library-head">
        <h1 className="brand">Scorebird</h1>
        <button className="icon-btn" aria-label="Settings" onClick={onSettings}>
          <Icon name="settings" />
        </button>
      </div>
      <button className="btn primary block" onClick={onAdd}>
        <Icon name="plus" size={18} /> Add sheet music
      </button>
      <p className="muted small library-note">MusicXML, PDF or a photo</p>
      <ul className="piece-list">
        {pieces.map((p) => (
          <li key={p.id} className={`piece${p.id === currentId ? ' is-current' : ''}`}>
            <button className="piece-open" aria-current={p.id === currentId ? 'true' : undefined} onClick={() => onOpen(p)}>
              <span className="piece-title">{p.title}</span>
              <span className="piece-sub">
                {p.source === 'ai' && <span className="tag">Read by Claude</span>}
                {p.subtitle}
              </span>
            </button>
            <button
              className="icon-btn small"
              aria-label={`Edit ${p.title}`}
              onClick={() => {
                setEditing(p)
                setTitle(p.title)
                setConfirmDelete(false)
              }}
            >
              <Icon name="more" size={18} />
            </button>
          </li>
        ))}
      </ul>

      <Sheet open={!!editing} title="Edit piece" onClose={() => setEditing(null)}>
        {editing && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              if (title.trim()) onRename(editing, title.trim())
              setEditing(null)
            }}
          >
            <label className="field">
              <span>Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="row-between">
              {confirmDelete ? (
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    onDelete(editing)
                    setEditing(null)
                  }}
                >
                  <Icon name="trash" size={18} /> Yes, delete it
                </button>
              ) : (
                <button type="button" className="btn ghost" onClick={() => setConfirmDelete(true)}>
                  <Icon name="trash" size={18} /> Delete
                </button>
              )}
              <button type="submit" className="btn primary">
                Save
              </button>
            </div>
            {confirmDelete && <p className="muted small">This removes the piece from this device. It can't be undone.</p>}
          </form>
        )}
      </Sheet>
    </nav>
  )
}

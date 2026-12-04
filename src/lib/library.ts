import { del, get, set } from 'idb-keyval'
import type { Role } from './musicxml'

export type Mode = 'parts' | 'partsAccomp' | 'accomp' | 'accompSoft'

export interface PieceMeta {
  id: string
  title: string
  composer: string
  subtitle: string
  createdAt: number
  source: 'musicxml' | 'ai' | 'demo'
}

export interface PiecePrefs {
  selected: string[] // vocal track ids
  mode: Mode
  volumes: Record<string, number>
  muted: Record<string, boolean>
  roles: Record<string, Role>
  tempoFactor: number
}

const LIST_KEY = 'pieces'

export async function listPieces(): Promise<PieceMeta[]> {
  return ((await get<PieceMeta[]>(LIST_KEY)) ?? []).sort((a, b) => b.createdAt - a.createdAt)
}

export async function savePiece(meta: PieceMeta, xml: string) {
  await set(`xml:${meta.id}`, xml)
  const list = (await get<PieceMeta[]>(LIST_KEY)) ?? []
  await set(LIST_KEY, [meta, ...list.filter((p) => p.id !== meta.id)])
}

export async function loadXml(id: string): Promise<string | undefined> {
  return get<string>(`xml:${id}`)
}

export async function deletePiece(id: string) {
  await del(`xml:${id}`)
  await del(`prefs:${id}`)
  const list = (await get<PieceMeta[]>(LIST_KEY)) ?? []
  await set(LIST_KEY, list.filter((p) => p.id !== id))
}

export async function renamePiece(id: string, title: string) {
  const list = (await get<PieceMeta[]>(LIST_KEY)) ?? []
  await set(LIST_KEY, list.map((p) => (p.id === id ? { ...p, title } : p)))
}

export async function loadPrefs(id: string): Promise<PiecePrefs | undefined> {
  return get<PiecePrefs>(`prefs:${id}`)
}

export async function savePrefs(id: string, prefs: PiecePrefs) {
  await set(`prefs:${id}`, prefs)
}

export function newId() {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

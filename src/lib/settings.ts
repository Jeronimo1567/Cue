import type { VoiceSound } from './player'

export type KeySource = 'device' | 'server'
export type ModelChoice = 'claude-opus-5-5' | 'claude-sonnet-5-5'

export interface Settings {
  keySource: KeySource
  apiKey: string
  serverPasscode: string
  model: ModelChoice
  voiceSound: VoiceSound
}

const KEY = 'cue.settings'
const OLD_KEY = 'scorebird.settings' // name before the app was renamed

export const DEFAULT_SETTINGS: Settings = {
  keySource: 'device',
  apiKey: '',
  serverPasscode: '',
  model: 'claude-opus-5-5',
  voiceSound: 'piano',
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULT_SETTINGS }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable */
  }
}

export function canTranscribe(s: Settings) {
  return s.keySource === 'server' || s.apiKey.trim().length > 0
}

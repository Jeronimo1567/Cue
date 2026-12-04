import type { VoiceSound } from './player'

// The Claude API key lives on the server (Vercel env var), so the only
// per-device setting is how voice parts sound.
export interface Settings {
  voiceSound: VoiceSound
}

const KEY = 'cue.settings'
const OLD_KEY = 'scorebird.settings' // name before the app was renamed

export const DEFAULT_SETTINGS: Settings = { voiceSound: 'piano' }

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Settings>
      return { voiceSound: saved.voiceSound ?? DEFAULT_SETTINGS.voiceSound }
    }
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULT_SETTINGS }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ voiceSound: s.voiceSound }))
    // Earlier versions could store an API key on the device; remove it.
    localStorage.removeItem(OLD_KEY)
  } catch {
    /* storage unavailable */
  }
}

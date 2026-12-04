import { Soundfont, SplendidGrandPiano, type Smplr } from 'smplr'
import { GM_NAMES } from './gm'
import type { ParsedScore, Track } from './musicxml'

export type VoiceSound = 'piano' | 'choir_aahs' | 'voice_oohs'

/** Which sample set a track plays with. "piano" means the grand piano. */
export function soundFor(track: Track, voiceSound: VoiceSound): string {
  if (track.role === 'vocal') return voiceSound
  if (track.isPiano) return 'piano'
  return GM_NAMES[track.program] ?? 'piano'
}

interface Segment {
  ctxStart: number
  q0: number
}

const LOOKAHEAD = 0.3
const TICK_MS = 40

/**
 * Schedules a parsed score on the Web Audio clock.
 * Volumes are read through getGain() every time a note is scheduled, so
 * changing parts or mix while playing takes effect within ~0.3 s.
 */
export class Player {
  readonly ctx: AudioContext
  private sounds = new Map<string, Smplr>()
  private loading = new Map<string, Promise<Smplr>>()
  private score: ParsedScore | null = null
  private secAt: number[] = [] // seconds (at tempo factor 1) at each tempo point
  private segments: Segment[] = []
  private nextIdx = 0
  private timer: number | null = null

  playing = false
  tempoFactor = 1
  loop: { start: number; end: number } | null = null
  getGain: (track: Track) => number = () => 1
  voiceSound: VoiceSound = 'piano'
  onEnd: () => void = () => {}
  private pausedAt = 0

  constructor() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new Ctx({ latencyHint: 'playback' })
  }

  setScore(score: ParsedScore) {
    this.stop()
    this.score = score
    this.secAt = []
    let sec = 0
    score.tempos.forEach((t, i) => {
      if (i > 0) {
        const prev = score.tempos[i - 1]
        sec += ((t.q - prev.q) * 60) / prev.bpm
      }
      this.secAt.push(sec)
    })
    this.pausedAt = 0
  }

  /** Replace track info (e.g. a part switched between voice and accompaniment) without stopping. */
  setTracks(tracks: Track[]) {
    if (this.score) this.score = { ...this.score, tracks }
  }

  /** Seconds from the start (tempo factor 1) at quarter position q. */
  qToSec(q: number): number {
    const tempos = this.score?.tempos ?? [{ q: 0, bpm: 90 }]
    let i = tempos.length - 1
    while (i > 0 && tempos[i].q > q) i--
    return (this.secAt[i] ?? 0) + ((q - tempos[i].q) * 60) / tempos[i].bpm
  }

  secToQ(sec: number): number {
    const tempos = this.score?.tempos ?? [{ q: 0, bpm: 90 }]
    let i = tempos.length - 1
    while (i > 0 && (this.secAt[i] ?? 0) > sec) i--
    return tempos[i].q + ((sec - (this.secAt[i] ?? 0)) * tempos[i].bpm) / 60
  }

  bpmAt(q: number): number {
    const tempos = this.score?.tempos ?? [{ q: 0, bpm: 90 }]
    let i = tempos.length - 1
    while (i > 0 && tempos[i].q > q) i--
    return tempos[i].bpm
  }

  /** Load every sample set the current score needs. */
  async loadSounds(onProgress?: (done: number, total: number) => void) {
    if (!this.score) return
    const names = [...new Set(this.score.tracks.map((t) => soundFor(t, this.voiceSound)))]
    let done = 0
    onProgress?.(0, names.length)
    await Promise.all(
      names.map((n) =>
        this.sound(n).then(() => {
          done++
          onProgress?.(done, names.length)
        }),
      ),
    )
  }

  private sound(name: string): Promise<Smplr> {
    const ready = this.sounds.get(name)
    if (ready) return Promise.resolve(ready)
    let p = this.loading.get(name)
    if (!p) {
      const inst: Smplr =
        name === 'piano'
          ? SplendidGrandPiano(this.ctx, { volume: 100 })
          : Soundfont(this.ctx, { instrument: name, kit: 'MusyngKite', volume: 95 })
      p = inst.ready.then(() => {
        this.sounds.set(name, inst)
        return inst
      })
      p.catch(() => this.loading.delete(name))
      this.loading.set(name, p)
    }
    return p
  }

  /** Current position in quarters. */
  position(): number {
    if (!this.playing) return this.pausedAt
    const now = this.ctx.currentTime
    let seg = this.segments[0]
    for (const s of this.segments) if (s.ctxStart <= now) seg = s
    if (!seg) return this.pausedAt
    const sec = this.qToSec(seg.q0) + Math.max(0, now - seg.ctxStart) * this.tempoFactor
    return Math.min(this.secToQ(sec), this.score?.totalQ ?? 0)
  }

  /** MIDI notes sounding right now (for the keyboard display). */
  activeNotes(q: number): Set<number> {
    const out = new Set<number>()
    const s = this.score
    if (!s) return out
    let lo = 0
    let hi = s.notes.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (s.notes[mid].start <= q) lo = mid + 1
      else hi = mid
    }
    for (let i = lo - 1; i >= 0 && i > lo - 400; i--) {
      const n = s.notes[i]
      if (n.start <= q && n.start + n.dur > q && this.getGain(s.tracks[n.track]) > 0) out.add(n.midi)
    }
    return out
  }

  async play(fromQ?: number) {
    if (!this.score) return
    if (this.ctx.state !== 'running') await this.ctx.resume()
    await this.loadSounds()
    let q = fromQ ?? this.pausedAt
    if (q >= this.score.totalQ - 0.01) q = 0
    if (this.loop && (q < this.loop.start || q >= this.loop.end)) q = this.loop.start
    this.stopVoices()
    this.playing = true
    this.startSegment(q, this.ctx.currentTime + 0.08)
    this.tick()
    if (this.timer == null) this.timer = window.setInterval(() => this.tick(), TICK_MS)
  }

  pause() {
    if (!this.playing) return
    this.pausedAt = this.position()
    this.playing = false
    this.clearTimer()
    this.stopVoices()
  }

  stop() {
    this.playing = false
    this.clearTimer()
    this.stopVoices()
    this.pausedAt = 0
  }

  seek(q: number) {
    const target = Math.max(0, Math.min(q, this.score?.totalQ ?? 0))
    if (this.playing) void this.play(target)
    else this.pausedAt = target
  }

  setTempoFactor(f: number) {
    const was = this.playing
    const q = this.position()
    this.tempoFactor = f
    if (was) void this.play(q)
  }

  /** Re-schedule from the current position, e.g. after the voice sound changes. */
  restart() {
    if (this.playing) void this.play(this.position())
  }

  private clearTimer() {
    if (this.timer != null) window.clearInterval(this.timer)
    this.timer = null
  }

  private stopVoices() {
    for (const s of this.sounds.values()) s.stop()
  }

  private startSegment(q: number, ctxStart: number) {
    const notes = this.score!.notes
    this.segments.push({ ctxStart, q0: q })
    if (this.segments.length > 4) this.segments.shift()
    let i = 0
    while (i < notes.length && notes[i].start < q - 1e-6) i++
    this.nextIdx = i
  }

  private tick() {
    const s = this.score
    if (!s || !this.playing) return
    const horizon = this.ctx.currentTime + LOOKAHEAD
    // Guard against an endless loop on a zero-length loop region.
    for (let guard = 0; guard < 4; guard++) {
      const seg = this.segments[this.segments.length - 1]
      const segSec0 = this.qToSec(seg.q0)
      const horizonQ = this.secToQ(segSec0 + (horizon - seg.ctxStart) * this.tempoFactor)
      const endQ = this.loop ? this.loop.end : s.totalQ
      const until = Math.min(horizonQ, endQ)
      const toCtx = (q: number) => seg.ctxStart + (this.qToSec(q) - segSec0) / this.tempoFactor

      while (this.nextIdx < s.notes.length && s.notes[this.nextIdx].start < until) {
        const n = s.notes[this.nextIdx++]
        if (n.start >= endQ) break
        const track = s.tracks[n.track]
        const gain = this.getGain(track)
        if (gain <= 0) continue
        const inst = this.sounds.get(soundFor(track, this.voiceSound))
        if (!inst) continue
        const t0 = toCtx(n.start)
        const end = Math.min(n.start + n.dur, endQ)
        inst.start({
          note: n.midi,
          time: Math.max(t0, this.ctx.currentTime),
          duration: Math.max(0.05, toCtx(end) - t0),
          velocity: Math.round(18 + 87 * Math.min(1, gain)),
        })
      }

      if (horizonQ < endQ) return
      if (this.loop && this.loop.end - this.loop.start > 0.1) {
        this.startSegment(this.loop.start, toCtx(this.loop.end))
        continue
      }
      // Reached the end of the piece: stop once the last notes ring out.
      const endAt = toCtx(s.totalQ)
      if (this.ctx.currentTime >= endAt) {
        this.playing = false
        this.pausedAt = 0
        this.clearTimer()
        this.onEnd()
      }
      return
    }
  }
}

/**
 * iOS plays Web Audio through the ringer channel (muted by the silent switch)
 * unless the page has started media playback. Call this inside a tap handler.
 */
let unlocked = false
export function unlockIOSAudio(ctx: AudioContext) {
  if (unlocked) return
  unlocked = true
  const nav = navigator as Navigator & { audioSession?: { type: string } }
  if (nav.audioSession) {
    try {
      nav.audioSession.type = 'playback'
    } catch {
      /* not supported */
    }
  }
  const audio = new Audio(
    'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
  )
  audio.setAttribute('playsinline', '')
  audio.play().catch(() => {})
  void ctx.resume()
}

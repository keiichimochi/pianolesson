import * as Tone from 'tone'
import { getBeatsPerBar, getClipLengthBeats } from './pitchSpelling'
import type { HandPart, MusicalClip } from './types'

const SALAMANDER_BASE_URL = 'https://tonejs.github.io/audio/salamander/'

const PIANO_SAMPLES: Record<string, string> = {
  A1: 'A1.mp3',
  C2: 'C2.mp3',
  'D#2': 'Ds2.mp3',
  'F#2': 'Fs2.mp3',
  A2: 'A2.mp3',
  C3: 'C3.mp3',
  'D#3': 'Ds3.mp3',
  'F#3': 'Fs3.mp3',
  A3: 'A3.mp3',
  C4: 'C4.mp3',
  'D#4': 'Ds4.mp3',
  'F#4': 'Fs4.mp3',
  A4: 'A4.mp3',
  C5: 'C5.mp3',
  'D#5': 'Ds5.mp3',
  'F#5': 'Fs5.mp3',
  A5: 'A5.mp3',
  C6: 'C6.mp3',
}

export type MusicEnginePlayOptions = {
  loop?: boolean
  startBeat?: number
  tempoScale?: number
  metronome?: boolean
  handFilter?: HandPart
  onProgress?: (beat: number) => void
  onEnded?: () => void
}

export type PianoInstrumentStatus = 'idle' | 'fallback' | 'loading-sampler' | 'salamander'

class PianoMusicEngine {
  private sampler: Tone.Sampler | null = null
  private fallbackSynth: Tone.PolySynth | null = null
  private reverb: Tone.Reverb | null = null
  private limiter: Tone.Limiter | null = null
  private samplerLoaded = false
  private samplerLoadingPromise: Promise<void> | null = null
  private rafId: number | null = null
  private currentClip: MusicalClip | null = null
  private currentOptions: MusicEnginePlayOptions | null = null
  private currentTempoScale = 1.0
  private statusListeners = new Set<(status: PianoInstrumentStatus) => void>()
  private status: PianoInstrumentStatus = 'idle'

  getStatus(): PianoInstrumentStatus {
    return this.status
  }

  subscribeStatus(listener: (status: PianoInstrumentStatus) => void): () => void {
    this.statusListeners.add(listener)
    listener(this.status)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  private setStatus(next: PianoInstrumentStatus) {
    this.status = next
    this.statusListeners.forEach((fn) => fn(next))
  }

  private ensureAudioGraph() {
    if (!this.limiter) {
      this.limiter = new Tone.Limiter(-2).toDestination()
    }
    if (!this.reverb) {
      this.reverb = new Tone.Reverb({ decay: 2.2, wet: 0.16 }).connect(this.limiter)
    }
    if (!this.fallbackSynth) {
      this.fallbackSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle8' },
        envelope: { attack: 0.008, decay: 0.45, sustain: 0.22, release: 1.1 },
        volume: -6,
      }).connect(this.reverb)
      if (this.status === 'idle') this.setStatus('fallback')
    }
  }

  async ensureStarted(): Promise<void> {
    await Tone.start()
    this.ensureAudioGraph()
    if (!this.samplerLoaded && !this.samplerLoadingPromise) {
      this.loadSalamanderInBackground()
    }
  }

  private loadSalamanderInBackground() {
    this.setStatus('loading-sampler')
    this.samplerLoadingPromise = new Promise<void>((resolve) => {
      try {
        const target = this.reverb ?? Tone.getDestination()
        const sampler = new Tone.Sampler({
          urls: PIANO_SAMPLES,
          baseUrl: SALAMANDER_BASE_URL,
          release: 1.3,
          volume: -2,
          onload: () => {
            this.sampler = sampler
            this.samplerLoaded = true
            this.setStatus('salamander')
            resolve()
          },
          onerror: () => {
            this.setStatus('fallback')
            resolve()
          },
        }).connect(target)
      } catch {
        this.setStatus('fallback')
        resolve()
      }
    })
  }

  private getActiveInstrument(): Tone.Sampler | Tone.PolySynth | null {
    if (this.samplerLoaded && this.sampler) return this.sampler
    this.ensureAudioGraph()
    return this.fallbackSynth
  }

  attackNote(pitch: number, velocity = 96): void {
    void this.ensureStarted()
    const inst = this.getActiveInstrument()
    if (!inst) return
    const noteName = Tone.Frequency(pitch, 'midi').toNote()
    const vel = Math.min(1, Math.max(0.08, velocity / 127))
    inst.triggerAttack(noteName, Tone.now(), vel)
  }

  releaseNote(pitch: number): void {
    const noteName = Tone.Frequency(pitch, 'midi').toNote()
    if (this.samplerLoaded && this.sampler) {
      this.sampler.triggerRelease(noteName, Tone.now())
    }
    if (this.fallbackSynth) {
      this.fallbackSynth.triggerRelease(noteName, Tone.now())
    }
  }

  playNote(pitch: number, durationSeconds = 0.55, velocity = 92): void {
    void this.ensureStarted()
    const inst = this.getActiveInstrument()
    if (!inst) return
    const noteName = Tone.Frequency(pitch, 'midi').toNote()
    const vel = Math.min(1, Math.max(0.08, velocity / 127))
    inst.triggerAttackRelease(noteName, durationSeconds, Tone.now(), vel)
  }

  playMetronomeClick(isDownbeat: boolean, time?: number): void {
    const rawCtx = Tone.getContext().rawContext as AudioContext
    if (!rawCtx) return
    const startAt = time ?? rawCtx.currentTime
    const osc = rawCtx.createOscillator()
    const gain = rawCtx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(isDownbeat ? 1180 : 820, startAt)
    gain.gain.setValueAtTime(isDownbeat ? 0.24 : 0.14, startAt)
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.065)
    osc.connect(gain)
    gain.connect(rawCtx.destination)
    osc.start(startAt)
    osc.stop(startAt + 0.07)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
    }
  }

  private releaseAllNotes() {
    if (this.samplerLoaded && this.sampler) {
      this.sampler.releaseAll()
    }
    if (this.fallbackSynth) {
      this.fallbackSynth.releaseAll()
    }
  }

  private stopRaf() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  async play(clip: MusicalClip, options?: MusicEnginePlayOptions): Promise<void> {
    await this.ensureStarted()
    this.stop()

    this.currentClip = clip
    this.currentOptions = options ?? {}
    this.currentTempoScale = options?.tempoScale ?? 1.0

    const effectiveBpm = Math.max(24, Math.min(280, clip.bpm * this.currentTempoScale))
    const beatsPerBar = getBeatsPerBar(clip.timeSignature)
    const rawLengthBeats = getClipLengthBeats(clip)
    const alignedLoopBeats = Math.max(
      beatsPerBar,
      Math.ceil((rawLengthBeats - 1e-4) / beatsPerBar) * beatsPerBar,
    )

    const transport = Tone.getTransport()
    transport.stop()
    transport.cancel(0)
    transport.bpm.value = effectiveBpm
    transport.timeSignature = clip.timeSignature
    transport.loop = Boolean(options?.loop)
    transport.loopStart = 0
    transport.loopEnd = `${alignedLoopBeats * transport.PPQ}i`

    const handFilter = options?.handFilter ?? 'both'

    for (const note of clip.notes) {
      if (handFilter === 'right' && note.channel === 1) continue
      if (handFilter === 'left' && note.channel === 0) continue

      const startTicks = Math.round(note.startBeat * transport.PPQ)
      const durBeats = Math.max(0.08, note.durationBeats)
      const noteName = Tone.Frequency(note.pitch, 'midi').toNote()
      const vel = Math.min(1, Math.max(0.08, note.velocity / 127))

      transport.schedule((time) => {
        const inst = this.getActiveInstrument()
        if (!inst) return
        const secPerBeat = 60 / transport.bpm.value
        inst.triggerAttackRelease(noteName, Math.max(0.06, durBeats * secPerBeat), time, vel)
      }, `${startTicks}i`)
    }

    if (options?.metronome) {
      for (let b = 0; b < alignedLoopBeats; b++) {
        const isDownbeat = b % beatsPerBar === 0
        const tick = Math.round(b * transport.PPQ)
        transport.schedule((time) => {
          this.playMetronomeClick(isDownbeat, time)
        }, `${tick}i`)
      }
    }

    if (!options?.loop) {
      const endTick = Math.round(alignedLoopBeats * transport.PPQ)
      transport.schedule(() => {
        Tone.getDraw().schedule(() => {
          this.stop()
          options?.onEnded?.()
        }, Tone.now())
      }, `${endTick}i`)
    }

    const startBeat = Math.max(0, options?.startBeat ?? 0)
    transport.ticks = Math.round(startBeat * transport.PPQ)
    transport.start('+0.04')

    const tickLoop = () => {
      if (transport.state !== 'started') return
      const beat = transport.ticks / transport.PPQ
      this.currentOptions?.onProgress?.(beat)
      this.rafId = requestAnimationFrame(tickLoop)
    }
    this.rafId = requestAnimationFrame(tickLoop)
  }

  setTempoScale(scale: number): void {
    this.currentTempoScale = scale
    if (this.currentClip) {
      const transport = Tone.getTransport()
      transport.bpm.value = Math.max(24, Math.min(280, this.currentClip.bpm * scale))
    }
  }

  setLoop(enabled: boolean): void {
    const transport = Tone.getTransport()
    transport.loop = enabled
  }

  seek(beat: number): void {
    const transport = Tone.getTransport()
    transport.ticks = Math.max(0, Math.round(beat * transport.PPQ))
    this.currentOptions?.onProgress?.(Math.max(0, beat))
  }

  pause(): void {
    const transport = Tone.getTransport()
    transport.pause()
    this.releaseAllNotes()
    this.stopRaf()
  }

  async resume(): Promise<void> {
    await this.ensureStarted()
    const transport = Tone.getTransport()
    transport.start()
    const tickLoop = () => {
      if (transport.state !== 'started') return
      const beat = transport.ticks / transport.PPQ
      this.currentOptions?.onProgress?.(beat)
      this.rafId = requestAnimationFrame(tickLoop)
    }
    this.rafId = requestAnimationFrame(tickLoop)
  }

  stop(): void {
    const transport = Tone.getTransport()
    transport.stop()
    transport.cancel(0)
    transport.ticks = 0
    this.releaseAllNotes()
    this.stopRaf()
  }

  dispose(): void {
    this.stop()
    this.sampler?.dispose()
    this.fallbackSynth?.dispose()
    this.reverb?.dispose()
    this.limiter?.dispose()
    this.sampler = null
    this.fallbackSynth = null
    this.reverb = null
    this.limiter = null
    this.samplerLoaded = false
    this.samplerLoadingPromise = null
  }
}

export const musicEngine = new PianoMusicEngine()

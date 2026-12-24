import type { TeacherPersona } from './personas'

export type TtsEngineState = 'idle' | 'loading' | 'ready' | 'fallback' | 'error'

export type TtsStatusSnapshot = {
  state: TtsEngineState
  detail: string
  progress: number
  isSpeaking: boolean
  lastSynthMs: number | null
}

type StatusListener = (snapshot: TtsStatusSnapshot) => void

class ChibiTtsClient {
  private worker: Worker | null = null
  private audioCtx: AudioContext | null = null
  private currentSource: AudioBufferSourceNode | null = null
  private requestId = 0
  private activeSpeakId = 0
  private muted = false
  private snapshot: TtsStatusSnapshot = {
    state: 'idle',
    detail: 'タップしてChibi-TTSを起動 (約10MB・初回のみ)',
    progress: 0,
    isSpeaking: false,
    lastSynthMs: null,
  }
  private listeners = new Set<StatusListener>()

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener)
    listener(this.snapshot)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(patch: Partial<TtsStatusSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((fn) => fn(this.snapshot))
  }

  setMuted(muted: boolean) {
    this.muted = muted
    if (muted) this.stopSpeaking()
  }

  isMuted(): boolean {
    return this.muted
  }

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.audioCtx = new Ctx()
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume()
    }
    return this.audioCtx
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker
    if (typeof Worker === 'undefined') {
      this.emit({ state: 'fallback', detail: 'Web Speech モード' })
      return null
    }
    try {
      const worker = new Worker(new URL('./chibiTts.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data
        if (msg.type === 'status') {
          this.emit({
            state: msg.state === 'error' ? 'fallback' : msg.state,
            detail:
              msg.state === 'error'
                ? 'オフライン/制限環境のためWeb Speechで再生中'
                : (msg.detail ?? ''),
            progress: msg.progress ?? this.snapshot.progress,
          })
        } else if (msg.type === 'audio') {
          if (msg.id !== this.activeSpeakId || this.muted) return
          this.playPcmBuffer(msg.audio, msg.sampleRate, msg.synthMs)
        } else if (msg.type === 'speak-error') {
          if (msg.id !== this.activeSpeakId) return
          this.emit({ isSpeaking: false })
        }
      }
      worker.onerror = () => {
        this.emit({
          state: 'fallback',
          detail: 'Web Speech フォールバック',
          isSpeaking: false,
        })
      }
      this.worker = worker
      return worker
    } catch {
      this.emit({ state: 'fallback', detail: 'Web Speech フォールバック' })
      return null
    }
  }

  preload(): void {
    const worker = this.ensureWorker()
    if (!worker) return
    if (this.snapshot.state === 'idle') {
      worker.postMessage({ type: 'init' })
    }
  }

  stopSpeaking(): void {
    this.activeSpeakId++
    if (this.currentSource) {
      try {
        this.currentSource.stop()
        this.currentSource.disconnect()
      } catch {
        // Already stopped
      }
      this.currentSource = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    this.emit({ isSpeaking: false })
  }

  private playPcmBuffer(samples: Float32Array, sampleRate: number, synthMs: number) {
    try {
      const ctx = this.ensureAudioContext()
      if (this.currentSource) {
        try {
          this.currentSource.stop()
          this.currentSource.disconnect()
        } catch {
          // ignore
        }
      }
      const buffer = ctx.createBuffer(1, samples.length, sampleRate)
      buffer.getChannelData(0).set(samples)
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(ctx.destination)
      this.currentSource = source
      this.emit({ isSpeaking: true, lastSynthMs: synthMs })
      source.onended = () => {
        if (this.currentSource === source) {
          this.currentSource = null
          this.emit({ isSpeaking: false })
        }
      }
      source.start()
    } catch {
      this.emit({ isSpeaking: false })
    }
  }

  private speakFallback(text: string, persona: TeacherPersona) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'ja-JP'
    utter.rate = persona.speechRateFallback
    utter.pitch = persona.speechPitchFallback
    const voices = window.speechSynthesis.getVoices()
    const jaVoice = voices.find((v) => v.lang.startsWith('ja'))
    if (jaVoice) utter.voice = jaVoice
    utter.onstart = () => this.emit({ isSpeaking: true })
    utter.onend = () => this.emit({ isSpeaking: false })
    utter.onerror = () => this.emit({ isSpeaking: false })
    window.speechSynthesis.speak(utter)
  }

  speak(text: string, persona: TeacherPersona): void {
    if (this.muted || !text.trim()) return
    this.stopSpeaking()

    // Unlock AudioContext inside user gesture if possible
    try {
      this.ensureAudioContext()
    } catch {
      // ignore
    }

    const worker = this.ensureWorker()
    if (!worker || this.snapshot.state === 'fallback' || this.snapshot.state === 'error') {
      this.speakFallback(text, persona)
      return
    }

    const id = ++this.requestId
    this.activeSpeakId = id

    // If model is still downloading, give immediate feedback via Web Speech while Chibi-TTS finishes loading
    if (this.snapshot.state === 'loading') {
      this.speakFallback(text, persona)
      return
    }

    worker.postMessage({
      type: 'speak',
      id,
      text,
      voice: persona.voice,
      speed: persona.speed,
    })
  }

  dispose(): void {
    this.stopSpeaking()
    this.worker?.terminate()
    this.worker = null
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close()
    }
    this.audioCtx = null
  }
}

export const ttsClient = new ChibiTtsClient()

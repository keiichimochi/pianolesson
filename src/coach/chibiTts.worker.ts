import { limitPeak, load } from 'chibi-runtime/tts'
import type { Speaker } from 'chibi-runtime/tts'

type WorkerInMessage =
  | { type: 'init' }
  | {
      type: 'speak'
      id: number
      text: string
      voice: 'mio' | 'yamato'
      speed: number
    }

type WorkerOutMessage =
  | { type: 'status'; state: 'loading' | 'ready' | 'error'; detail?: string; progress?: number }
  | { type: 'audio'; id: number; audio: Float32Array; sampleRate: number; synthMs: number }
  | { type: 'speak-error'; id: number; message: string }

const CUSTOM_MUSIC_WORDS: Array<[string, string]> = [
  ['ジムノペディ', "ジムノペ'ディ"],
  ['ポール・モーリア', "ポールモ'ーリア"],
  ['ポールモーリア', "ポールモ'ーリア"],
  ['ノクターン', "ノクタ'ーン"],
  ['エリーゼ', "エリ'ーゼ"],
  ['パッヘルベル', "パッヘルベ'ル"],
  ['アルペジオ', "アルペ'ジオ"],
  ['レガート', "レガ'ート"],
  ['メトロノーム', "メトロノ'ーム"],
  ['サティ', "サ'ティ"],
  ['ショパン', "ショ'パン"],
  ['ベートーヴェン', "ベートー'ヴェン"],
  ['ミオ先生MAX', "ミオセンセイマ'ックス"],
]

let speaker: Speaker | null = null
let loadingPromise: Promise<Speaker> | null = null

async function ensureSpeaker(): Promise<Speaker> {
  if (speaker) return speaker
  if (loadingPromise) return loadingPromise

  const post = (msg: WorkerOutMessage) => self.postMessage(msg)
  post({ type: 'status', state: 'loading', detail: 'Chibi-TTS & Chibi-Yomi モデルを読み込み中…', progress: 0.1 })

  loadingPromise = load('chibi-tts', {
    progress: (fraction) => {
      const clamped = Math.min(1, Math.max(0, fraction))
      post({
        type: 'status',
        state: 'loading',
        detail: `音声モデルをダウンロード中 (${Math.round(clamped * 100)}%)`,
        progress: clamped,
      })
    },
  })
    .then((loaded) => {
      for (const [word, reading] of CUSTOM_MUSIC_WORDS) {
        try {
          if (!loaded.reader.word_error(word, reading)) {
            loaded.reader.add_word(word, reading)
          }
        } catch {
          // Ignore individual dictionary errors
        }
      }
      speaker = loaded
      post({ type: 'status', state: 'ready', detail: 'Chibi-TTS 準備完了 (ローカルWASM)', progress: 1 })
      return loaded
    })
    .catch((err: unknown) => {
      loadingPromise = null
      const msg = err instanceof Error ? err.message : String(err)
      post({ type: 'status', state: 'error', detail: msg })
      throw err
    })

  return loadingPromise
}

self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data
  if (msg.type === 'init') {
    try {
      await ensureSpeaker()
    } catch {
      // Status already posted
    }
    return
  }

  if (msg.type === 'speak') {
    try {
      const spk = await ensureSpeaker()
      const t0 = performance.now()
      const { audio, sampleRate } = spk.speak(msg.text, {
        voice: msg.voice,
        speed: msg.speed,
      })
      limitPeak(audio)
      const synthMs = Math.round(performance.now() - t0)
      const copy = new Float32Array(audio)
      const response: WorkerOutMessage = {
        type: 'audio',
        id: msg.id,
        audio: copy,
        sampleRate,
        synthMs,
      }
      self.postMessage(response, { transfer: [copy.buffer] })
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err)
      const response: WorkerOutMessage = {
        type: 'speak-error',
        id: msg.id,
        message: errorMsg,
      }
      self.postMessage(response)
    }
  }
}

import { useEffect, useRef } from 'react'
import { Check, Music2, Sparkles, Volume2, X } from 'lucide-react'
import { TEACHER_PERSONAS, type TeacherPersona, type TeacherPersonaId } from '../coach/personas'
import { SONG_PRESETS } from '../music/presets'
import type { SongPreset } from '../music/types'

function useLightDismissFallback(ref: React.RefObject<HTMLDialogElement | null>, onClose: () => void) {
  useEffect(() => {
    const dialog = ref.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }

    let pressedOutside = false
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e)
    }
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) {
        dialog.close()
        onClose()
      }
    }

    dialog.addEventListener('pointerdown', onDown)
    dialog.addEventListener('pointerup', onUp)
    return () => {
      dialog.removeEventListener('pointerdown', onDown)
      dialog.removeEventListener('pointerup', onUp)
    }
  }, [ref, onClose])
}

type SongModalProps = {
  open: boolean
  selectedSongId: string
  onSelect: (song: SongPreset) => void
  onClose: () => void
}

export function SongLibraryModal({ open, selectedSongId, onSelect, onClose }: SongModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  useLightDismissFallback(dialogRef, onClose)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby="song-modal-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="dialog-header">
        <div>
          <h1 id="song-modal-title" className="dialog-title">
            <Music2 size={20} aria-hidden="true" />
            レパートリーを選ぶ
          </h1>
          <p className="dialog-subtitle">定番クラシック＆イージーリスニングの両手アレンジ</p>
        </div>
        <button type="button" className="icon-close-btn" aria-label="閉じる" onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="song-grid">
        {SONG_PRESETS.map((song) => {
          const active = song.id === selectedSongId
          return (
            <button
              key={song.id}
              type="button"
              className={`song-card ${active ? 'is-selected' : ''}`}
              onClick={() => {
                onSelect(song)
                onClose()
              }}
            >
              <div className="song-card-top">
                <span className="song-mood">{song.moodTag}</span>
                <span className="song-difficulty">
                  {song.difficulty} {'★'.repeat(song.difficultyStars)}
                </span>
              </div>
              <div className="song-card-title">{song.title}</div>
              <div className="song-card-composer">
                {song.composer} · {song.subtitle}
              </div>
              <p className="song-card-desc">{song.description}</p>
              <div className="song-card-meta">
                <span>{song.clip.timeSignature.join('/')}拍子</span>
                <span>{song.clip.key}</span>
                <span>♩={song.clip.bpm}</span>
                {active && (
                  <span className="selected-pill">
                    <Check size={14} aria-hidden="true" /> 選択中
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </dialog>
  )
}

type TeacherModalProps = {
  open: boolean
  selectedPersonaId: TeacherPersonaId
  onSelect: (persona: TeacherPersona) => void
  onPreviewVoice: (persona: TeacherPersona) => void
  onClose: () => void
}

export function TeacherPersonaModal({
  open,
  selectedPersonaId,
  onSelect,
  onPreviewVoice,
  onClose,
}: TeacherModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  useLightDismissFallback(dialogRef, onClose)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby="teacher-modal-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="dialog-header">
        <div>
          <h1 id="teacher-modal-title" className="dialog-title">
            <Sparkles size={20} aria-hidden="true" />
            指導してくれる先生を選ぶ
          </h1>
          <p className="dialog-subtitle">
            ブラウザ内ローカル動作の Chibi-TTS &amp; Chibi-Yomi（約10MB・完全オフライン合成）で音声コーチング
          </p>
        </div>
        <button type="button" className="icon-close-btn" aria-label="閉じる" onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="persona-grid">
        {TEACHER_PERSONAS.map((persona) => {
          const active = persona.id === selectedPersonaId
          return (
            <div
              key={persona.id}
              className={`persona-card ${active ? 'is-selected' : ''}`}
            >
              <div className="persona-card-header">
                <div
                  className="persona-avatar"
                  style={{ backgroundColor: persona.accentColor }}
                  aria-hidden="true"
                >
                  {persona.avatarChar}
                </div>
                <div className="persona-info">
                  <div className="persona-role">{persona.role}</div>
                  <div className="persona-name">{persona.name}</div>
                </div>
                <span className="persona-voice-tag">
                  voice: {persona.voice} · {persona.speed.toFixed(2)}x
                </span>
              </div>
              <p className="persona-tagline">{persona.tagline}</p>
              <p className="persona-sample-quote">「{persona.greeting}」</p>
              <div className="persona-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onPreviewVoice(persona)}
                >
                  <Volume2 size={16} aria-hidden="true" />
                  声を試聴
                </button>
                <button
                  type="button"
                  className={`btn-primary ${active ? 'is-active-choice' : ''}`}
                  onClick={() => {
                    onSelect(persona)
                    onClose()
                  }}
                >
                  {active ? '現在の先生' : 'この先生にする'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </dialog>
  )
}

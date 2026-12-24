import { useEffect, useMemo, useRef } from 'react'
import {
  buildKeyboardShortcuts,
  computeKeyboardGeometry,
  computeKeyRange,
  isTypingInInput,
  type OctaveSpan,
} from '../music/keyboardGeometry'
import { japaneseSolfege, pitchLabel } from '../music/pitchSpelling'
import type { NoteLabelMode } from '../music/types'

type PianoKeyboardProps = {
  octaveShift: number
  octaveSpan: OctaveSpan
  keySignature?: string
  labelMode: NoteLabelMode
  userActivePitches: Set<number>
  playbackActivePitches: Set<number>
  targetPitches: Set<number>
  targetFingers?: Map<number, number>
  onNoteOn: (pitch: number, velocity?: number) => void
  onNoteOff: (pitch: number) => void
}

export function PianoKeyboard({
  octaveShift,
  octaveSpan,
  keySignature,
  labelMode,
  userActivePitches,
  playbackActivePitches,
  targetPitches,
  targetFingers,
  onNoteOn,
  onNoteOff,
}: PianoKeyboardProps) {
  // Track multi-touch pointers independently (pointerId -> pitch) for iPad chords & glissando
  const activePointersRef = useRef<Map<number, number>>(new Map())
  const pressedQwertyRef = useRef<Map<string, number>>(new Map())

  const { minPitch, maxPitch } = useMemo(
    () => computeKeyRange(octaveShift, octaveSpan),
    [octaveShift, octaveSpan],
  )
  const geometry = useMemo(
    () => computeKeyboardGeometry(minPitch, maxPitch),
    [minPitch, maxPitch],
  )
  const { keyboardMap, shortcutHints } = useMemo(
    () => buildKeyboardShortcuts(minPitch),
    [minPitch],
  )

  // QWERTY keyboard listener with text-input guard & repeat suppression
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingInInput(e.target)) return
      const key = e.key.toLowerCase()
      const pitch = keyboardMap[key]
      if (pitch === undefined) return
      e.preventDefault()
      pressedQwertyRef.current.set(key, pitch)
      onNoteOn(pitch, 96)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      const pitch = pressedQwertyRef.current.get(key)
      if (pitch === undefined) return
      pressedQwertyRef.current.delete(key)
      onNoteOff(pitch)
    }

    const onBlur = () => {
      pressedQwertyRef.current.forEach((pitch) => onNoteOff(pitch))
      pressedQwertyRef.current.clear()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [keyboardMap, onNoteOn, onNoteOff])

  const releasePointer = (pointerId: number) => {
    const prevPitch = activePointersRef.current.get(pointerId)
    if (prevPitch !== undefined) {
      activePointersRef.current.delete(pointerId)
      // Only release if no other finger is holding this same pitch
      const stillHeld = [...activePointersRef.current.values()].includes(prevPitch)
      if (!stillHeld) onNoteOff(prevPitch)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, pitch: number) => {
    e.preventDefault()
    activePointersRef.current.set(e.pointerId, pitch)
    onNoteOn(pitch, 96)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return
    const hit = document.elementFromPoint(e.clientX, e.clientY)
    const keyBtn = hit?.closest('[data-midi-pitch]') as HTMLElement | null
    if (!keyBtn) return
    const nextPitch = Number(keyBtn.dataset.midiPitch)
    const prevPitch = activePointersRef.current.get(e.pointerId)
    if (!Number.isNaN(nextPitch) && nextPitch !== prevPitch) {
      if (prevPitch !== undefined) {
        activePointersRef.current.delete(e.pointerId)
        if (![...activePointersRef.current.values()].includes(prevPitch)) {
          onNoteOff(prevPitch)
        }
      }
      activePointersRef.current.set(e.pointerId, nextPitch)
      onNoteOn(nextPitch, 92)
    }
  }

  const formatKeyText = (pitch: number, isC: boolean) => {
    if (labelMode === 'off') return isC ? pitchLabel(pitch) : ''
    if (labelMode === 'solfege') return japaneseSolfege(pitch, keySignature)
    return pitchLabel(pitch)
  }

  return (
    <div
      className="piano-keyboard-surface"
      role="group"
      aria-label="ピアノ鍵盤"
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => releasePointer(e.pointerId)}
      onPointerCancel={(e) => releasePointer(e.pointerId)}
    >
      {/* White keys */}
      <div className="piano-white-keys">
        {geometry.whiteKeys.map(({ pitch, isC }) => {
          const isUser = userActivePitches.has(pitch)
          const isPlayback = playbackActivePitches.has(pitch)
          const isTarget = targetPitches.has(pitch)
          const finger = targetFingers?.get(pitch)
          const label = formatKeyText(pitch, isC)
          const shortcut = shortcutHints[pitch]

          return (
            <button
              key={pitch}
              type="button"
              data-midi-pitch={pitch}
              className={`piano-key white-key ${isUser ? 'is-user' : ''} ${isPlayback ? 'is-playback' : ''} ${isTarget ? 'is-target' : ''}`}
              style={{ width: `${100 / geometry.numWhiteKeys}%` }}
              aria-label={pitchLabel(pitch)}
              onPointerDown={(e) => handlePointerDown(e, pitch)}
            >
              {isTarget && (
                <span className="key-target-dot" aria-hidden="true">
                  {finger ?? '●'}
                </span>
              )}
              <span className={`key-label ${isC ? 'is-c-label' : ''}`}>{label}</span>
              {shortcut && <span className="key-shortcut" aria-hidden="true">{shortcut}</span>}
            </button>
          )
        })}
      </div>

      {/* Black keys overlaid using percentage offsets */}
      <div className="piano-black-keys">
        {geometry.blackKeys.map(({ pitch, leftWhiteIndex }) => {
          const isUser = userActivePitches.has(pitch)
          const isPlayback = playbackActivePitches.has(pitch)
          const isTarget = targetPitches.has(pitch)
          const finger = targetFingers?.get(pitch)
          const leftPercent = ((leftWhiteIndex + 1) / geometry.numWhiteKeys) * 100
          const widthPercent = (0.64 / geometry.numWhiteKeys) * 100

          return (
            <button
              key={pitch}
              type="button"
              data-midi-pitch={pitch}
              className={`piano-key black-key ${isUser ? 'is-user' : ''} ${isPlayback ? 'is-playback' : ''} ${isTarget ? 'is-target' : ''}`}
              style={{
                left: `${leftPercent}%`,
                width: `${widthPercent}%`,
              }}
              aria-label={pitchLabel(pitch, keySignature)}
              onPointerDown={(e) => handlePointerDown(e, pitch)}
            >
              {isTarget && (
                <span className="key-target-dot is-black-dot" aria-hidden="true">
                  {finger ?? '●'}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

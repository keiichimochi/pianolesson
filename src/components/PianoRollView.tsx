import { useMemo, useRef } from 'react'
import { getBeatsPerBar, getClipLengthBars, pitchLabel } from '../music/pitchSpelling'
import { isBlackKey } from '../music/keyboardGeometry'
import type { HandPart, MusicalClip } from '../music/types'

type PianoRollViewProps = {
  clip: MusicalClip
  currentBeat: number
  targetBeat: number | null
  handFilter: HandPart
  onAuditionPitch: (pitch: number) => void
  onScrub: (beat: number) => void
}

export function PianoRollView({
  clip,
  currentBeat,
  targetBeat,
  handFilter,
  onAuditionPitch,
  onScrub,
}: PianoRollViewProps) {
  const gridRef = useRef<HTMLDivElement | null>(null)
  const isScrubbingRef = useRef(false)

  const layout = useMemo(() => {
    const notes = clip.notes
    const beatsPerBar = getBeatsPerBar(clip.timeSignature)
    const totalBars = getClipLengthBars(clip)
    const totalBeats = totalBars * beatsPerBar

    let minPitch = notes.length ? Math.min(...notes.map((n) => n.pitch)) - 2 : 60
    let maxPitch = notes.length ? Math.max(...notes.map((n) => n.pitch)) + 2 : 72
    if (maxPitch - minPitch < 14) {
      const mid = Math.round((minPitch + maxPitch) / 2)
      minPitch = Math.max(24, mid - 7)
      maxPitch = Math.min(108, minPitch + 14)
    }
    const rows = maxPitch - minPitch + 1

    const boxes = notes.map((note) => ({
      ...note,
      leftPercent: (note.startBeat / totalBeats) * 100,
      widthPercent: Math.max(0.7, (note.durationBeats / totalBeats) * 100),
      topPercent: ((maxPitch - note.pitch) / rows) * 100,
      heightPercent: 100 / rows,
    }))

    return { minPitch, maxPitch, rows, beatsPerBar, totalBars, totalBeats, boxes }
  }, [clip])

  const playheadPercent = Math.min(100, Math.max(0, (currentBeat / layout.totalBeats) * 100))

  const scrubFromClientX = (clientX: number) => {
    const el = gridRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    const target = Math.round(ratio * layout.totalBeats * 4) / 4
    onScrub(target)
  }

  return (
    <div className="piano-roll-wrapper" role="region" aria-label="ピアノロール" tabIndex={0}>
      {/* Bar Ruler (1-based display labels) */}
      <div className="piano-roll-ruler">
        {Array.from({ length: layout.totalBars }, (_, barIdx) => (
          <div
            key={barIdx}
            className="piano-roll-bar-label"
            style={{ width: `${100 / layout.totalBars}%` }}
          >
            {barIdx + 1}小節
          </div>
        ))}
      </div>

      {/* Scrubbable 2D Time-Pitch Grid */}
      <div
        ref={gridRef}
        className="piano-roll-grid"
        onPointerDown={(e) => {
          isScrubbingRef.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          scrubFromClientX(e.clientX)
        }}
        onPointerMove={(e) => {
          if (!isScrubbingRef.current) return
          scrubFromClientX(e.clientX)
        }}
        onPointerUp={(e) => {
          isScrubbingRef.current = false
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
      >
        {/* Background pitch rows */}
        <div className="piano-roll-rows" aria-hidden="true">
          {Array.from({ length: layout.rows }, (_, i) => {
            const pitch = layout.maxPitch - i
            const black = isBlackKey(pitch)
            const isC = pitch % 12 === 0
            return (
              <div
                key={pitch}
                className={`piano-roll-row ${black ? 'is-black' : ''} ${isC ? 'is-c-row' : ''}`}
                style={{ height: `${100 / layout.rows}%` }}
              >
                {isC && <span className="piano-roll-c-tag">{pitchLabel(pitch, clip.key)}</span>}
              </div>
            )
          })}
        </div>

        {/* Vertical bar lines */}
        <div className="piano-roll-barlines" aria-hidden="true">
          {Array.from({ length: layout.totalBars }, (_, barIdx) => (
            <div
              key={barIdx}
              className="piano-roll-barline"
              style={{ left: `${(barIdx / layout.totalBars) * 100}%` }}
            />
          ))}
        </div>

        {/* Note blocks */}
        {layout.boxes.map((box) => {
          const isActive =
            currentBeat >= box.startBeat - 0.04 && currentBeat < box.startBeat + box.durationBeats
          const isTarget = targetBeat !== null && Math.abs(box.startBeat - targetBeat) < 0.08
          const isLeft = box.channel === 1
          const dimmed =
            (handFilter === 'right' && isLeft) || (handFilter === 'left' && !isLeft)

          return (
            <button
              key={box.id}
              type="button"
              className={`pr-note ${isLeft ? 'is-left' : 'is-right'} ${isActive ? 'is-active' : ''} ${isTarget ? 'is-target' : ''} ${dimmed ? 'is-dimmed' : ''}`}
              style={{
                left: `${box.leftPercent}%`,
                width: `${box.widthPercent}%`,
                top: `${box.topPercent}%`,
                height: `${Math.max(4, box.heightPercent)}%`,
              }}
              aria-label={`${pitchLabel(box.pitch, clip.key)}`}
              onPointerDown={(e) => {
                e.stopPropagation()
                onAuditionPitch(box.pitch)
              }}
            />
          )
        })}

        {/* Decoupled 60fps playhead */}
        <div
          className="piano-roll-playhead"
          style={{ left: `${playheadPercent}%` }}
          aria-hidden="true"
        />
      </div>
    </div>
  )
}

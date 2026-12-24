import { useEffect, useMemo, useRef } from 'react'
import {
  Accidental,
  Beam,
  Dot,
  Formatter,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  Voice,
} from 'vexflow'
import {
  diatonicAccidentalsForKey,
  getBeatsPerBar,
  getClipLengthBars,
  keySignatureToVexFlow,
  midiToVexFlowKey,
} from '../music/pitchSpelling'
import { decomposeMetricSpan, splitPianoHands } from '../music/rhythmicDecomposition'
import type { HandPart, MusicalClip, MusicalNote } from '../music/types'

type SheetMusicViewProps = {
  clip: MusicalClip
  currentBeat: number
  targetBeat: number | null
  handFilter: HandPart
  onAuditionPitches: (pitches: number[]) => void
  onSeekBeat?: (beat: number) => void
}

type BarCluster = {
  startInBar: number
  durationBeats: number
  pitches: number[]
  globalStartBeat: number
  globalEndBeat: number
}

function buildBarClusters(
  notes: MusicalNote[],
  barIndex: number,
  beatsPerBar: number,
): BarCluster[] {
  const barStart = barIndex * beatsPerBar
  const barEnd = barStart + beatsPerBar
  const byOnset = new Map<number, { pitches: number[]; duration: number }>()

  for (const n of notes) {
    const segStart = Math.max(n.startBeat, barStart)
    const segEnd = Math.min(n.startBeat + n.durationBeats, barEnd)
    if (segEnd - segStart <= 0.04) continue
    // Quantize to 16th-note grid (0.25 beats)
    const localStart = Math.round((segStart - barStart) * 4) / 4
    const localEnd = Math.round((segEnd - barStart) * 4) / 4
    const dur = Math.max(0.25, Math.min(beatsPerBar - localStart, localEnd - localStart))
    if (localStart >= beatsPerBar - 0.01) continue

    const existing = byOnset.get(localStart)
    if (existing) {
      if (!existing.pitches.includes(n.pitch)) existing.pitches.push(n.pitch)
      existing.duration = Math.min(existing.duration, dur)
    } else {
      byOnset.set(localStart, { pitches: [n.pitch], duration: dur })
    }
  }

  const sortedOnsets = [...byOnset.entries()].sort((a, b) => a[0] - b[0])
  const clusters: BarCluster[] = []

  for (let i = 0; i < sortedOnsets.length; i++) {
    const [startInBar, data] = sortedOnsets[i]
    const nextStart = i + 1 < sortedOnsets.length ? sortedOnsets[i + 1][0] : beatsPerBar
    const clampedDur = Math.max(0.25, Math.min(data.duration, nextStart - startInBar))
    clusters.push({
      startInBar,
      durationBeats: clampedDur,
      pitches: [...data.pitches].sort((a, b) => a - b),
      globalStartBeat: barStart + startInBar,
      globalEndBeat: barStart + startInBar + clampedDur,
    })
  }
  return clusters
}

function createVexNotesForBar(
  clusters: BarCluster[],
  clef: 'treble' | 'bass',
  beatsPerBar: number,
  timeSignature: [number, number],
  keySig: string,
  hand: 'right' | 'left',
): {
  staveNotes: StaveNote[]
  beams: Beam[]
  meta: Array<{ startBeat: number; endBeat: number; pitches: number[]; hand: 'right' | 'left' }>
} {
  const staveNotes: StaveNote[] = []
  const meta: Array<{ startBeat: number; endBeat: number; pitches: number[]; hand: 'right' | 'left' }> = []
  const keyDiatonic = diatonicAccidentalsForKey(keySig)
  const measureAccidentalState = new Map<string, string>()

  const restKey = clef === 'treble' ? 'b/4' : 'd/3'

  const pushRestSpan = (startInBar: number, dur: number) => {
    const pieces = decomposeMetricSpan(startInBar, dur, beatsPerBar, timeSignature, true)
    for (const p of pieces) {
      const sn = new StaveNote({
        clef,
        keys: [restKey],
        duration: `${p.duration}r`,
      })
      if (p.isDotted) Dot.buildAndAttach([sn], { all: true })
      staveNotes.push(sn)
      meta.push({ startBeat: -1, endBeat: -1, pitches: [], hand })
    }
  }

  let cursor = 0
  if (clusters.length === 0) {
    pushRestSpan(0, beatsPerBar)
  } else {
    for (const cluster of clusters) {
      if (cluster.startInBar > cursor + 0.02) {
        pushRestSpan(cursor, cluster.startInBar - cursor)
        cursor = cluster.startInBar
      }

      const pieces = decomposeMetricSpan(
        cluster.startInBar,
        cluster.durationBeats,
        beatsPerBar,
        timeSignature,
        false,
      )
      let pieceOffset = 0
      for (const p of pieces) {
        const spelled = cluster.pitches.map((pitch) => midiToVexFlowKey(pitch, keySig))
        const sn = new StaveNote({
          clef,
          keys: spelled.map((s) => s.key),
          duration: p.duration,
          autoStem: true,
        })
        if (p.isDotted) Dot.buildAndAttach([sn], { all: true })

        spelled.forEach((s, idx) => {
          const letter = s.letterOctave.split('/')[0]
          const expectedAcc = measureAccidentalState.has(s.letterOctave)
            ? measureAccidentalState.get(s.letterOctave)!
            : (keyDiatonic.get(letter) ?? '')
          const actualAcc = s.accidental ?? ''
          if (actualAcc !== expectedAcc) {
            sn.addModifier(new Accidental(actualAcc === '' ? 'n' : actualAcc), idx)
            measureAccidentalState.set(s.letterOctave, actualAcc)
          }
        })

        staveNotes.push(sn)
        meta.push({
          startBeat: cluster.globalStartBeat + pieceOffset,
          endBeat: cluster.globalStartBeat + pieceOffset + p.durationBeats,
          pitches: cluster.pitches,
          hand,
        })
        pieceOffset += p.durationBeats
      }
      cursor = cluster.startInBar + cluster.durationBeats
    }
    if (cursor < beatsPerBar - 0.02) {
      pushRestSpan(cursor, beatsPerBar - cursor)
    }
  }

  let beams: Beam[] = []
  try {
    beams = Beam.generateBeams(staveNotes)
  } catch {
    beams = []
  }

  return { staveNotes, beams, meta }
}

export function SheetMusicView({
  clip,
  currentBeat,
  targetBeat,
  handFilter,
  onAuditionPitches,
  onSeekBeat,
}: SheetMusicViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const svgHostRef = useRef<HTMLDivElement | null>(null)
  const noteElementsRef = useRef<
    Array<{
      el: Element
      startBeat: number
      endBeat: number
      pitches: number[]
      hand: 'right' | 'left'
    }>
  >([])

  const keySig = useMemo(() => keySignatureToVexFlow(clip.key), [clip.key])
  const beatsPerBar = useMemo(() => getBeatsPerBar(clip.timeSignature), [clip.timeSignature])
  const totalBars = useMemo(() => getClipLengthBars(clip), [clip])

  // Stage 1-5: Memoized VexFlow engraving (never re-runs on currentBeat)
  useEffect(() => {
    const host = svgHostRef.current
    if (!host) return
    host.innerHTML = ''
    noteElementsRef.current = []

    const { trebleNotes, bassNotes } = splitPianoHands(clip.notes)
    const firstBarWidth = 270
    const regularBarWidth = 220
    const leftMargin = 20
    const totalWidth = leftMargin + firstBarWidth + Math.max(0, totalBars - 1) * regularBarWidth + 24
    const totalHeight = 250

    const renderer = new Renderer(host, Renderer.Backends.SVG)
    renderer.resize(totalWidth, totalHeight)
    const svgEl = host.querySelector('svg')
    if (svgEl) {
      svgEl.setAttribute('viewBox', `0 0 ${totalWidth} ${totalHeight}`)
    }
    const context = renderer.getContext()
    context.setFillStyle('#1E1B18')
    context.setStrokeStyle('#1E1B18')

    let x = leftMargin
    const trebleY = 22
    const bassY = 126

    for (let bar = 0; bar < totalBars; bar++) {
      const width = bar === 0 ? firstBarWidth : regularBarWidth
      const trebleStave = new Stave(x, trebleY, width)
      const bassStave = new Stave(x, bassY, width)

      if (bar === 0) {
        trebleStave.addClef('treble').addTimeSignature(clip.timeSignature.join('/'))
        bassStave.addClef('bass').addTimeSignature(clip.timeSignature.join('/'))
        if (keySig && keySig !== 'C' && keySig !== 'Am') {
          try {
            trebleStave.addKeySignature(keySig)
            bassStave.addKeySignature(keySig)
          } catch {
            // Fallback silently if VexFlow rejects a rare key alias
          }
        }
      }

      trebleStave.setContext(context).draw()
      bassStave.setContext(context).draw()

      if (bar === 0) {
        new StaveConnector(trebleStave, bassStave)
          .setType('brace')
          .setContext(context)
          .draw()
        new StaveConnector(trebleStave, bassStave)
          .setType('singleLeft')
          .setContext(context)
          .draw()
      }

      new StaveConnector(trebleStave, bassStave)
        .setType(bar === totalBars - 1 ? 'boldDoubleRight' : 'singleRight')
        .setContext(context)
        .draw()

      // Draw measure number above treble stave
      context.save()
      context.setFont('JetBrains Mono', 10, '500')
      context.setFillStyle('#7A7065')
      context.fillText(`${bar + 1}`, x + 6, trebleY + 12)
      context.restore()

      const tClusters = buildBarClusters(trebleNotes, bar, beatsPerBar)
      const bClusters = buildBarClusters(bassNotes, bar, beatsPerBar)

      const tBuilt = createVexNotesForBar(
        tClusters,
        'treble',
        beatsPerBar,
        clip.timeSignature,
        keySig,
        'right',
      )
      const bBuilt = createVexNotesForBar(
        bClusters,
        'bass',
        beatsPerBar,
        clip.timeSignature,
        keySig,
        'left',
      )

      const [numBeats, beatValue] = clip.timeSignature
      const tVoice = new Voice({ numBeats, beatValue }).setStrict(false)
      const bVoice = new Voice({ numBeats, beatValue }).setStrict(false)
      tVoice.addTickables(tBuilt.staveNotes)
      bVoice.addTickables(bBuilt.staveNotes)

      const formatWidth = Math.max(90, trebleStave.getNoteEndX() - trebleStave.getNoteStartX() - 16)
      new Formatter().joinVoices([tVoice]).joinVoices([bVoice]).format([tVoice, bVoice], formatWidth)

      tVoice.draw(context, trebleStave)
      bVoice.draw(context, bassStave)
      tBuilt.beams.forEach((beam) => beam.setContext(context).draw())
      bBuilt.beams.forEach((beam) => beam.setContext(context).draw())

      // Bind data attributes & click-to-audition listeners to rendered SVG note groups
      const bindNotes = (
        notesList: StaveNote[],
        metaList: Array<{ startBeat: number; endBeat: number; pitches: number[]; hand: 'right' | 'left' }>,
      ) => {
        notesList.forEach((sn, i) => {
          const m = metaList[i]
          const el = sn.getSVGElement()
          if (!el || m.pitches.length === 0) return
          el.classList.add('score-note-interactive')
          if (
            (handFilter === 'right' && m.hand === 'left') ||
            (handFilter === 'left' && m.hand === 'right')
          ) {
            el.classList.add('score-note-dimmed')
          }
          el.setAttribute('data-start-beat', String(m.startBeat))
          el.setAttribute('data-end-beat', String(m.endBeat))
          el.addEventListener('click', (e) => {
            e.stopPropagation()
            onAuditionPitches(m.pitches)
            onSeekBeat?.(m.startBeat)
          })
          noteElementsRef.current.push({
            el,
            startBeat: m.startBeat,
            endBeat: m.endBeat,
            pitches: m.pitches,
            hand: m.hand,
          })
        })
      }

      bindNotes(tBuilt.staveNotes, tBuilt.meta)
      bindNotes(bBuilt.staveNotes, bBuilt.meta)

      x += width
    }
  }, [clip, keySig, beatsPerBar, totalBars, handFilter, onAuditionPitches, onSeekBeat])

  // Zero-re-render SVG playhead & target note highlighting
  useEffect(() => {
    let firstHighlightedEl: Element | null = null
    for (const item of noteElementsRef.current) {
      const isPlaying = currentBeat >= item.startBeat - 0.04 && currentBeat < item.endBeat
      const isTarget =
        targetBeat !== null && Math.abs(item.startBeat - targetBeat) < 0.08
      item.el.classList.toggle('score-note-active', isPlaying)
      item.el.classList.toggle('score-note-target', isTarget)
      if ((isPlaying || isTarget) && !firstHighlightedEl) {
        firstHighlightedEl = item.el
      }
    }

    if (firstHighlightedEl && scrollContainerRef.current) {
      const container = scrollContainerRef.current
      const rect = firstHighlightedEl.getBoundingClientRect()
      const cRect = container.getBoundingClientRect()
      if (rect.left < cRect.left + 48 || rect.right > cRect.right - 64) {
        const targetScroll =
          container.scrollLeft + (rect.left - cRect.left) - cRect.width * 0.28
        container.scrollTo({ left: Math.max(0, targetScroll), behavior: 'smooth' })
      }
    }
  }, [currentBeat, targetBeat])

  return (
    <div
      ref={scrollContainerRef}
      className="sheet-music-scroll"
      role="region"
      aria-label="グランドスタッフ楽譜"
      tabIndex={0}
    >
      <div ref={svgHostRef} className="sheet-music-svg-host" />
    </div>
  )
}

import type { MusicalNote } from './types'

export type DecomposedDuration = {
  duration: 'w' | 'h' | 'q' | '8' | '16' | '32'
  isDotted: boolean
  durationBeats: number
}

const STANDARD_DURATIONS: DecomposedDuration[] = [
  { durationBeats: 4.0, duration: 'w', isDotted: false },
  { durationBeats: 3.0, duration: 'h', isDotted: true },
  { durationBeats: 2.0, duration: 'h', isDotted: false },
  { durationBeats: 1.5, duration: 'q', isDotted: true },
  { durationBeats: 1.0, duration: 'q', isDotted: false },
  { durationBeats: 0.75, duration: '8', isDotted: true },
  { durationBeats: 0.5, duration: '8', isDotted: false },
  { durationBeats: 0.375, duration: '16', isDotted: true },
  { durationBeats: 0.25, duration: '16', isDotted: false },
  { durationBeats: 0.125, duration: '32', isDotted: false },
]

export function beatsToVexDurations(beats: number): DecomposedDuration[] {
  const result: DecomposedDuration[] = []
  let remaining = Math.max(0.125, Number(beats.toFixed(3)))
  while (remaining >= 0.12) {
    const match = STANDARD_DURATIONS.find((d) => remaining >= d.durationBeats - 0.01)
    if (!match) {
      result.push({ duration: '32', isDotted: false, durationBeats: 0.125 })
      break
    }
    result.push({ ...match })
    remaining = Number((remaining - match.durationBeats).toFixed(3))
  }
  return result
}

/**
 * Elaine Gould "Behind Bars" metric rhythmic decomposition:
 * respects whole-measure rests, 4/4 half-bar rule (beat 2.0 split), and beat-aligned rests.
 */
export function decomposeMetricSpan(
  startInBar: number,
  durationBeats: number,
  beatsPerBar: number,
  timeSignature: [number, number] = [4, 4],
  isRest = false,
): DecomposedDuration[] {
  const start = Number(startInBar.toFixed(3))
  const dur = Number(durationBeats.toFixed(3))
  const endInBar = Number((start + dur).toFixed(3))
  if (dur <= 0.01) return []

  // Rule 1: Whole-measure rest is always 'w'
  if (isRest && Math.abs(start) < 0.01 && Math.abs(dur - beatsPerBar) < 0.01) {
    return [{ duration: 'w', isDotted: false, durationBeats: dur }]
  }

  // Rule 2: Whole note and beat-1 dotted-half note in 4/4 do not split at beat 2.0
  if (!isRest && timeSignature[0] === 4 && timeSignature[1] === 4 && Math.abs(start) < 0.01) {
    if (Math.abs(dur - 4.0) < 0.01) return [{ duration: 'w', isDotted: false, durationBeats: 4.0 }]
    if (Math.abs(dur - 3.0) < 0.01) return [{ duration: 'h', isDotted: true, durationBeats: 3.0 }]
  }

  // Rule 3: Half-Bar Rule in 4/4 (split across beat 2.0 and tie)
  if (timeSignature[0] === 4 && timeSignature[1] === 4 && start < 1.99 && endInBar > 2.01) {
    const part1 = decomposeMetricSpan(start, 2.0 - start, beatsPerBar, timeSignature, isRest)
    const part2 = decomposeMetricSpan(2.0, endInBar - 2.0, beatsPerBar, timeSignature, isRest)
    return [...part1, ...part2]
  }

  // Rule 4: Rests split cleanly on beat boundaries unless it is a valid half rest on beat 1 or 3
  if (isRest) {
    if (
      timeSignature[0] === 4 &&
      timeSignature[1] === 4 &&
      (Math.abs(start) < 0.01 || Math.abs(start - 2.0) < 0.01) &&
      Math.abs(dur - 2.0) < 0.01
    ) {
      return [{ duration: 'h', isDotted: false, durationBeats: 2.0 }]
    }
    const nextBeat = Math.floor(start + 0.01) + 1
    if (endInBar > nextBeat + 0.01) {
      return [
        ...decomposeMetricSpan(start, nextBeat - start, beatsPerBar, timeSignature, true),
        ...decomposeMetricSpan(nextBeat, endInBar - nextBeat, beatsPerBar, timeSignature, true),
      ]
    }
  }

  return beatsToVexDurations(dur)
}

/**
 * Splits notes into Right Hand (treble) and Left Hand (bass).
 * Honors explicit channel (0 = RH, 1 = LH) when present; otherwise uses adaptive pitch gap detection.
 */
export function splitPianoHands(notes: MusicalNote[]): {
  trebleNotes: MusicalNote[]
  bassNotes: MusicalNote[]
} {
  const trebleNotes: MusicalNote[] = []
  const bassNotes: MusicalNote[] = []

  // Check if notes carry explicit hand channels
  const hasExplicitChannels = notes.some((n) => n.channel === 0 || n.channel === 1)
  if (hasExplicitChannels) {
    for (const note of notes) {
      if (note.channel === 1) bassNotes.push(note)
      else trebleNotes.push(note)
    }
    return { trebleNotes, bassNotes }
  }

  // Adaptive bimodal gap detection between F#2 (42) and D#5 (75)
  const midPitches = [...new Set(notes.map((n) => n.pitch).filter((p) => p >= 42 && p <= 75))].sort(
    (a, b) => a - b,
  )
  let adaptiveSplit = 60
  let maxGap = 5
  for (let i = 1; i < midPitches.length; i++) {
    const gap = midPitches[i] - midPitches[i - 1]
    if (gap > maxGap) {
      maxGap = gap
      adaptiveSplit = (midPitches[i] + midPitches[i - 1]) / 2
    }
  }

  for (const note of notes) {
    if (note.pitch >= adaptiveSplit) trebleNotes.push(note)
    else bassNotes.push(note)
  }
  return { trebleNotes, bassNotes }
}

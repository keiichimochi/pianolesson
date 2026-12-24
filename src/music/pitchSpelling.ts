import type { MusicalClip, MusicalNote } from './types'

const VALID_MAJOR_KEYS = [
  'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#',
  'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb',
]
const VALID_MINOR_KEYS = [
  'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m',
  'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm',
]
const MAJOR_ALIASES: Record<string, string> = {
  'G#': 'Ab', 'D#': 'Eb', 'A#': 'Bb', 'E#': 'F', 'B#': 'C',
}
const MINOR_ALIASES: Record<string, string> = {
  Fbm: 'Em', Cbm: 'Bm', Gbm: 'F#m', Dbm: 'C#m',
}

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const NATURAL_PITCHES = [0, 2, 4, 5, 7, 9, 11]
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const FLAT_KEYS = new Set([
  'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb',
  'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm',
])

const SOLFEGE_SHARP = ['ド', 'ド#', 'レ', 'レ#', 'ミ', 'ファ', 'ファ#', 'ソ', 'ソ#', 'ラ', 'ラ#', 'シ']
const SOLFEGE_FLAT = ['ド', 'レ♭', 'レ', 'ミ♭', 'ミ', 'ファ', 'ソ♭', 'ソ', 'ラ♭', 'ラ', 'シ♭', 'シ']

export const pitchClass = (pitch: number): number => ((pitch % 12) + 12) % 12

export function parseKeySignature(keyStr?: string): string {
  if (!keyStr || typeof keyStr !== 'string') return 'C'
  const cleaned = keyStr
    .trim()
    .toLowerCase()
    .replace(/-?\s*flat|♭/g, 'b')
    .replace(/-?\s*sharp|♯/g, '#')
    .replace(/\s/g, '')
  const match = cleaned.match(/^([a-g])([#b]?)/)
  if (!match) return 'C'
  const root = match[1].toUpperCase() + match[2]
  const minor = cleaned.includes('min') || cleaned.endsWith('m')
  if (minor) {
    const key = root + 'm'
    return VALID_MINOR_KEYS.includes(key) ? key : (MINOR_ALIASES[key] ?? 'Am')
  }
  return VALID_MAJOR_KEYS.includes(root) ? root : (MAJOR_ALIASES[root] ?? 'C')
}

function alterationFor(letterIndex: number, target: number): number {
  return ((target - NATURAL_PITCHES[letterIndex] + 18) % 12) - 6
}

function accidentalName(letterIndex: number, target: number): string {
  const alteration = alterationFor(letterIndex, target)
  return LETTERS[letterIndex] + (alteration < 0 ? 'b'.repeat(-alteration) : '#'.repeat(alteration))
}

const spellingCache = new Map<string, readonly string[]>()

export function namesForKey(key: string): readonly string[] {
  const cached = spellingCache.get(key)
  if (cached) return cached

  const minor = key.endsWith('m')
  const root = minor ? key.slice(0, -1) : key
  const firstLetter = LETTERS.indexOf(root[0])
  const tonic = NATURAL_PITCHES[firstLetter] + (root[1] === '#' ? 1 : root[1] === 'b' ? -1 : 0)
  const isFlat = FLAT_KEYS.has(key)
  const names = [...(isFlat ? FLATS : SHARPS)]
  const intervals = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]

  // 1. Spell the 7 diatonic scale degrees using all 7 consecutive letters A..G
  intervals.forEach((interval, degree) => {
    const target = pitchClass(tonic + interval)
    names[target] = accidentalName((firstLetter + degree) % 7, target)
  })

  // 2. Spell chromatic scale degrees by tonal function relative to the tonic
  const chromaticDegrees: ReadonlyArray<readonly [number, number]> = minor
    ? [
        [1, 1],
        [4, 2],
        [6, 3],
        [9, 5],
      ]
    : [
        [1, isFlat ? 1 : 0],
        [3, isFlat ? 2 : 1],
        [6, 3],
        [8, isFlat ? 5 : 4],
        [10, 6],
      ]

  for (const [interval, degree] of chromaticDegrees) {
    const target = pitchClass(tonic + interval)
    const letterIndex = (firstLetter + degree) % 7
    if (Math.abs(alterationFor(letterIndex, target)) <= 1) {
      names[target] = accidentalName(letterIndex, target)
    }
  }

  // 3. Raised 7th leading tone in minor always keeps its degree-7 letter
  if (minor) {
    names[pitchClass(tonic + 11)] = accidentalName((firstLetter + 6) % 7, pitchClass(tonic + 11))
  }

  spellingCache.set(key, names)
  return names
}

/**
 * Key-aware enharmonic spelling where the written octave belongs to the letter:
 * MIDI 60 is B#3 in C# major, MIDI 59 is Cb4 in Cb major.
 */
export function spellPitch(pitch: number, keySignature?: string): { name: string; octave: number } {
  const name = keySignature
    ? namesForKey(parseKeySignature(keySignature))[pitchClass(pitch)]
    : SHARPS[pitchClass(pitch)]
  const letter = LETTERS.indexOf(name[0])
  const alteration = [...name.slice(1)].reduce(
    (sum, accidental) => sum + (accidental === '#' ? 1 : -1),
    0,
  )
  return { name, octave: (pitch - NATURAL_PITCHES[letter] - alteration) / 12 - 1 }
}

export function midiToVexFlowKey(
  pitch: number,
  keySignature = 'C',
): { key: string; accidental?: string; letterOctave: string } {
  const { name, octave } = spellPitch(pitch, keySignature)
  const accidental = name.slice(1) || undefined
  return {
    key: `${name.toLowerCase()}/${octave}`,
    accidental,
    letterOctave: `${name[0].toLowerCase()}/${octave}`,
  }
}

export const pitchLabel = (pitch: number, keySignature?: string): string => {
  const { name, octave } = spellPitch(pitch, keySignature)
  return `${name}${octave}`
}

export const japaneseSolfege = (pitch: number, keySignature?: string): string => {
  const parsed = parseKeySignature(keySignature)
  const pc = pitchClass(pitch)
  return FLAT_KEYS.has(parsed) ? SOLFEGE_FLAT[pc] : SOLFEGE_SHARP[pc]
}

const NATURAL_OFFSET: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export const noteNameToMidi = (label: string): number | null => {
  const match = label.trim().match(/^([A-Ga-g])([#b♯♭]*)(-?\d+)$/)
  if (!match) return null
  const letter = match[1].toUpperCase()
  const accidentals = match[2].replace(/♯/g, '#').replace(/♭/g, 'b')
  const octave = Number.parseInt(match[3], 10)
  const alteration = [...accidentals].reduce((s, c) => s + (c === '#' ? 1 : -1), 0)
  return (octave + 1) * 12 + NATURAL_OFFSET[letter] + alteration
}

export const getBeatsPerBar = (timeSignature: [number, number]): number => {
  const [numerator = 4, denominator = 4] = timeSignature
  return (numerator * 4) / denominator
}

export const getClipLengthBeats = (clip: MusicalClip): number =>
  clip.notes.reduce((max, n) => Math.max(max, n.startBeat + n.durationBeats), 0)

export const getClipLengthBars = (clip: MusicalClip): number => {
  const beatsPerBar = getBeatsPerBar(clip.timeSignature)
  const lengthBeats = getClipLengthBeats(clip)
  return lengthBeats <= 0 ? 1 : Math.max(1, Math.ceil((lengthBeats - 1e-4) / beatsPerBar))
}

export const sortNotesByStart = (notes: MusicalNote[]): MusicalNote[] =>
  [...notes].sort((a, b) => a.startBeat - b.startBeat || a.pitch - b.pitch)

export const activePitchesAtBeat = (sortedNotes: MusicalNote[], beat: number): Set<number> => {
  const active = new Set<number>()
  for (const note of sortedNotes) {
    if (note.startBeat > beat) break
    if (beat < note.startBeat + note.durationBeats) active.add(note.pitch)
  }
  return active
}

export function keySignatureToVexFlow(keyStr?: string): string {
  return parseKeySignature(keyStr)
}

export function diatonicAccidentalsForKey(keyStr?: string): Map<string, string> {
  const parsed = parseKeySignature(keyStr)
  const names = namesForKey(parsed)
  const minor = parsed.endsWith('m')
  const root = minor ? parsed.slice(0, -1) : parsed
  const firstLetter = LETTERS.indexOf(root[0])
  const tonic = NATURAL_PITCHES[firstLetter] + (root[1] === '#' ? 1 : root[1] === 'b' ? -1 : 0)
  const intervals = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]
  const map = new Map<string, string>()
  for (const interval of intervals) {
    const spelled = names[pitchClass(tonic + interval)]
    map.set(spelled[0].toLowerCase(), spelled.slice(1))
  }
  return map
}

// Krumhansl-Schmuckler Key Detection
const MAJOR_TONIC_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_TONIC_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

const pearson = (a: number[], b: number[]): number => {
  const n = a.length
  const meanA = a.reduce((s, x) => s + x, 0) / n
  const meanB = b.reduce((s, x) => s + x, 0) / n
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < n; i++) {
    const x = a[i] - meanA
    const y = b[i] - meanB
    num += x * y
    da += x * x
    db += y * y
  }
  const den = Math.sqrt(da * db)
  return den === 0 ? 0 : num / den
}

export const detectKey = (
  notes: Array<{ pitch: number; durationBeats: number }>,
): string | null => {
  if (notes.length < 3) return null
  const histogram = new Array<number>(12).fill(0)
  for (const note of notes) {
    histogram[pitchClass(note.pitch)] += Math.max(0.1, note.durationBeats)
  }
  let best: { tonic: number; mode: 'major' | 'minor' } | null = null
  let bestScore = -Infinity
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const [mode, profile] of [
      ['major', MAJOR_PROFILE],
      ['minor', MINOR_PROFILE],
    ] as const) {
      const rotated = Array.from({ length: 12 }, (_, i) => profile[(i - tonic + 12) % 12])
      const score = pearson(histogram, rotated)
      if (score > bestScore) {
        bestScore = score
        best = { tonic, mode }
      }
    }
  }
  if (!best) return null
  const tonicName =
    best.mode === 'minor' ? MINOR_TONIC_NAMES[best.tonic] : MAJOR_TONIC_NAMES[best.tonic]
  return `${tonicName} ${best.mode}`
}

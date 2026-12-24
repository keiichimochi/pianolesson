export type HandPart = 'both' | 'right' | 'left'

export type PracticeMode = 'listen' | 'step' | 'rhythm' | 'free'

export type NotationViewMode = 'score' | 'pianoroll' | 'split'

export type NoteLabelMode = 'solfege' | 'spn' | 'off'

export type MusicalNote = {
  id: string
  pitch: number          // Integer 0..127 (60 = C4)
  velocity: number       // Integer 1..127
  startBeat: number      // Finite number >= 0 (0-based quarter-note beat offset)
  durationBeats: number  // Finite number > 0
  channel?: number       // 0 = Right Hand (Treble), 1 = Left Hand (Bass)
  finger?: number        // Optional 1..5 fingering hint
}

export type MusicalClip = {
  id: string
  name: string
  bpm: number                      // Integer 20..300
  timeSignature: [number, number]  // e.g. [4, 4], [3, 4]
  key?: string                     // e.g. "D major", "A minor", "Eb major"
  notes: MusicalNote[]
}

export type SongPreset = {
  id: string
  title: string
  subtitle: string
  composer: string
  difficulty: '初級' | '中級' | '上級'
  difficultyStars: 1 | 2 | 3
  moodTag: string
  description: string
  practiceTip: string
  recommendedOctaveShift: number
  recommendedOctaveSpan: 2 | 3 | 4
  clip: MusicalClip
}

export type NoteHitGrade = 'perfect' | 'off' | 'free' | 'miss'

export type PracticeStats = {
  totalTargets: number
  hits: number
  perfects: number
  misses: number
  streak: number
  bestStreak: number
}

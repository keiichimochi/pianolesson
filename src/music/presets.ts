import { noteNameToMidi } from './pitchSpelling'
import type { MusicalNote, SongPreset } from './types'

type RawNoteTuple = [
  label: string,
  startBeat: number,
  durationBeats: number,
  channel: 0 | 1, // 0 = Right Hand, 1 = Left Hand
  velocity?: number,
  finger?: number,
]

function buildNotes(prefix: string, tuples: RawNoteTuple[]): MusicalNote[] {
  const out: MusicalNote[] = []
  tuples.forEach(([label, startBeat, durationBeats, channel, velocity = 82, finger], idx) => {
    const pitch = noteNameToMidi(label)
    if (pitch === null) return
    out.push({
      id: `${prefix}-${idx + 1}`,
      pitch,
      velocity,
      startBeat,
      durationBeats,
      channel,
      finger,
    })
  })
  return out
}

// 1. Gymnopédie No. 1 — Erik Satie (3/4, D major, 72 BPM)
// Iconic 4-bar hypnotic waltz intro + 12-bar signature floating melody
function buildGymnopedieNotes(): MusicalNote[] {
  const raw: RawNoteTuple[] = []

  // Helper for classic Satie left-hand waltz pattern (bass on beat 0, lush chord on beat 1)
  const addLhBar = (bar: number, bass: string, chord: string[], vel = 62) => {
    const b = bar * 3
    raw.push([bass, b, 3, 1, vel])
    chord.forEach((n) => raw.push([n, b + 1, 2, 1, Math.max(46, vel - 8)]))
  }

  // 16 bars alternating Gmaj7 and Dmaj7 (bars 0..15)
  for (let bar = 0; bar < 16; bar++) {
    if (bar % 2 === 0) {
      addLhBar(bar, 'G2', ['B3', 'D4', 'F#4'], 60)
    } else {
      addLhBar(bar, 'D2', ['A3', 'C#4', 'F#4'], 58)
    }
  }

  // Right-hand melody enters at Bar 4 (beat 12)
  const melody: RawNoteTuple[] = [
    // Bar 4 (beats 12..15): rest beat 1, F#5, A5
    ['F#5', 13, 1, 0, 84, 3],
    ['A5', 14, 1, 0, 88, 5],
    // Bar 5 (beats 15..18): G5, F#5, C#5
    ['G5', 15, 1, 0, 86, 4],
    ['F#5', 16, 1, 0, 82, 3],
    ['C#5', 17, 1, 0, 78, 2],
    // Bar 6 (beats 18..21): B4, C#5, D5
    ['B4', 18, 1, 0, 76, 1],
    ['C#5', 19, 1, 0, 80, 2],
    ['D5', 20, 1, 0, 84, 3],
    // Bar 7 (beats 21..24): A4 (dotted half)
    ['A4', 21, 3, 0, 78, 1],
    // Bar 8-9 (beats 24..30): F#4 (sustained lyrical breath)
    ['F#4', 24, 3, 0, 74, 2],
    ['F#4', 27, 3, 0, 68, 2],
    // Bar 10-11 (beats 30..36): gentle echoing phrase
    ['F#5', 31, 1, 0, 84, 3],
    ['A5', 32, 1, 0, 88, 5],
    ['G5', 33, 1, 0, 85, 4],
    ['F#5', 34, 1, 0, 82, 3],
    ['C#5', 35, 1, 0, 78, 2],
    // Bar 12 (beats 36..39): B4, C#5, D5
    ['B4', 36, 1, 0, 76, 1],
    ['C#5', 37, 1, 0, 80, 2],
    ['D5', 38, 1, 0, 84, 3],
    // Bar 13 (beats 39..42): A4
    ['A4', 39, 3, 0, 78, 1],
    // Bar 14-15 (beats 42..48): C#5 -> F#5 gentle cadence
    ['C#5', 42, 3, 0, 80, 3],
    ['F#5', 45, 3, 0, 82, 5],
  ]

  return buildNotes('gym', [...raw, ...melody])
}

// 2. L'amour est bleu (恋はみずいろ) — Paul Mauriat style (4/4, A minor, 108 BPM)
function buildLoveIsBlueNotes(): MusicalNote[] {
  const raw: RawNoteTuple[] = []

  // Baroque-pop harpsichord-inspired arpeggio left hand
  const addArp = (bar: number, notes: [string, string, string, string]) => {
    const b = bar * 4
    raw.push([notes[0], b, 1, 1, 66])
    raw.push([notes[1], b + 1, 1, 1, 60])
    raw.push([notes[2], b + 2, 1, 1, 62])
    raw.push([notes[3], b + 3, 1, 1, 58])
  }

  // 8-bar iconic A-section & chorus
  addArp(0, ['A2', 'E3', 'A3', 'C4'])
  addArp(1, ['D3', 'A3', 'D4', 'A3'])
  addArp(2, ['G2', 'D3', 'G3', 'B3'])
  addArp(3, ['C3', 'G3', 'C4', 'G3'])
  addArp(4, ['F2', 'C3', 'F3', 'A3'])
  addArp(5, ['B2', 'F3', 'B3', 'D4'])
  addArp(6, ['E2', 'B2', 'E3', 'G#3'])
  addArp(7, ['A2', 'E3', 'A3', 'E3'])

  const melody: RawNoteTuple[] = [
    // Bar 0 (Am): E5 - E5 F5 G5 E5
    ['E5', 0, 2, 0, 88, 5],
    ['E5', 2, 0.5, 0, 82, 4],
    ['F5', 2.5, 0.5, 0, 84, 5],
    ['G5', 3, 0.5, 0, 88, 5],
    ['E5', 3.5, 0.5, 0, 82, 3],
    // Bar 1 (Dm): D5 - D5 E5 F5 D5
    ['D5', 4, 2, 0, 86, 4],
    ['D5', 6, 0.5, 0, 80, 3],
    ['E5', 6.5, 0.5, 0, 82, 4],
    ['F5', 7, 0.5, 0, 86, 5],
    ['D5', 7.5, 0.5, 0, 80, 3],
    // Bar 2 (G): C5 (1.5) B4 (0.5) A4 (1) B4 (1)
    ['C5', 8, 1.5, 0, 84, 3],
    ['B4', 9.5, 0.5, 0, 80, 2],
    ['A4', 10, 1, 0, 78, 1],
    ['B4', 11, 1, 0, 82, 2],
    // Bar 3 (C): C5 (3) - E5 (1)
    ['C5', 12, 3, 0, 86, 3],
    ['E5', 15, 1, 0, 88, 5],
    // Bar 4 (F): A4 - A4 B4 C5 A4
    ['A4', 16, 2, 0, 82, 1],
    ['A4', 18, 0.5, 0, 78, 1],
    ['B4', 18.5, 0.5, 0, 80, 2],
    ['C5', 19, 0.5, 0, 84, 3],
    ['A4', 19.5, 0.5, 0, 78, 1],
    // Bar 5 (Bdim / Dm6): D5 (1.5) C5 (0.5) B4 (1) A4 (1)
    ['D5', 20, 1.5, 0, 86, 4],
    ['C5', 21.5, 0.5, 0, 82, 3],
    ['B4', 22, 1, 0, 80, 2],
    ['A4', 23, 1, 0, 78, 1],
    // Bar 6 (E7): B4 (2) G#4 (1) B4 (1)
    ['B4', 24, 2, 0, 84, 3],
    ['G#4', 26, 1, 0, 80, 2],
    ['B4', 27, 1, 0, 82, 3],
    // Bar 7 (Am): A4 (4)
    ['A4', 28, 4, 0, 88, 1],
  ]

  return buildNotes('blue', [...raw, ...melody])
}

// 3. Für Elise (エリーゼのために) — Beethoven (3/4, A minor, 112 BPM)
function buildFurEliseNotes(): MusicalNote[] {
  const raw: RawNoteTuple[] = [
    // Pickup bar (beats 0..3): rest 2 beats, E5 (0.5), D#5 (0.5)
    ['E5', 2, 0.5, 0, 84, 5],
    ['D#5', 2.5, 0.5, 0, 80, 4],
    // Bar 1 (beats 3..6): E5, D#5, E5, B4, D5, C5
    ['E5', 3, 0.5, 0, 84, 5],
    ['D#5', 3.5, 0.5, 0, 80, 4],
    ['E5', 4, 0.5, 0, 84, 5],
    ['B4', 4.5, 0.5, 0, 78, 2],
    ['D5', 5, 0.5, 0, 82, 4],
    ['C5', 5.5, 0.5, 0, 80, 3],
    // Bar 2 (beats 6..9): A4 (1), rest 0.5, C4, E4, A4 | LH: A2, E3, A3
    ['A4', 6, 1, 0, 84, 1],
    ['A2', 6, 0.5, 1, 66],
    ['E3', 6.5, 0.5, 1, 62],
    ['A3', 7, 0.5, 1, 64],
    ['C4', 7.5, 0.5, 0, 74, 1],
    ['E4', 8, 0.5, 0, 78, 2],
    ['A4', 8.5, 0.5, 0, 82, 4],
    // Bar 3 (beats 9..12): B4 (1), rest 0.5, E4, G#4, B4 | LH: E2, E3, G#3
    ['B4', 9, 1, 0, 84, 5],
    ['E2', 9, 0.5, 1, 66],
    ['E3', 9.5, 0.5, 1, 62],
    ['G#3', 10, 0.5, 1, 64],
    ['E4', 10.5, 0.5, 0, 76, 1],
    ['G#4', 11, 0.5, 0, 80, 3],
    ['B4', 11.5, 0.5, 0, 84, 5],
    // Bar 4 (beats 12..15): C5 (1), rest 0.5, E4, E5, D#5 | LH: A2, E3, A3
    ['C5', 12, 1, 0, 86, 5],
    ['A2', 12, 0.5, 1, 66],
    ['E3', 12.5, 0.5, 1, 62],
    ['A3', 13, 0.5, 1, 64],
    ['E4', 13.5, 0.5, 0, 76, 1],
    ['E5', 14, 0.5, 0, 84, 5],
    ['D#5', 14.5, 0.5, 0, 80, 4],
    // Bar 5 (beats 15..18): E5, D#5, E5, B4, D5, C5
    ['E5', 15, 0.5, 0, 84, 5],
    ['D#5', 15.5, 0.5, 0, 80, 4],
    ['E5', 16, 0.5, 0, 84, 5],
    ['B4', 16.5, 0.5, 0, 78, 2],
    ['D5', 17, 0.5, 0, 82, 4],
    ['C5', 17.5, 0.5, 0, 80, 3],
    // Bar 6 (beats 18..21): A4 (1), C4, E4, A4 | LH: A2, E3, A3
    ['A4', 18, 1, 0, 84, 1],
    ['A2', 18, 0.5, 1, 66],
    ['E3', 18.5, 0.5, 1, 62],
    ['A3', 19, 0.5, 1, 64],
    ['C4', 19.5, 0.5, 0, 74, 1],
    ['E4', 20, 0.5, 0, 78, 2],
    ['A4', 20.5, 0.5, 0, 82, 4],
    // Bar 7 (beats 21..24): B4 (1), E4, C5, B4 | LH: E2, E3, G#3
    ['B4', 21, 1, 0, 84, 5],
    ['E2', 21, 0.5, 1, 66],
    ['E3', 21.5, 0.5, 1, 62],
    ['G#3', 22, 0.5, 1, 64],
    ['E4', 22.5, 0.5, 0, 76, 1],
    ['C5', 23, 0.5, 0, 84, 4],
    ['B4', 23.5, 0.5, 0, 80, 3],
    // Bar 8 (beats 24..27): A4 (3) | LH: A2, E3, A3
    ['A4', 24, 3, 0, 86, 2],
    ['A2', 24, 3, 1, 68],
    ['E3', 24.5, 2.5, 1, 60],
    ['A3', 25, 2, 1, 62],
  ]
  return buildNotes('elise', raw)
}

// 4. Nocturne Op. 9 No. 2 (ノクターン 第2番) — Chopin (3/4, Eb major, 68 BPM)
function buildNocturneNotes(): MusicalNote[] {
  const raw: RawNoteTuple[] = []

  const addWaltz = (bar: number, bass: string, chord1: string[], chord2: string[]) => {
    const b = bar * 3
    raw.push([bass, b, 1, 1, 62])
    chord1.forEach((n) => raw.push([n, b + 1, 1, 1, 54]))
    chord2.forEach((n) => raw.push([n, b + 2, 1, 1, 52]))
  }

  // Bar 0 pickup: Bb4 on beat 2
  raw.push(['Bb4', 2, 1, 0, 78, 1])

  // Bar 1 (Eb major): G5(1.5), F5(0.5), G5(0.5), F5(0.5)
  addWaltz(1, 'Eb2', ['G3', 'Bb3'], ['G3', 'Bb3'])
  raw.push(['G5', 3, 1.5, 0, 88, 5])
  raw.push(['F5', 4.5, 0.5, 0, 82, 4])
  raw.push(['G5', 5, 0.5, 0, 85, 5])
  raw.push(['F5', 5.5, 0.5, 0, 80, 4])

  // Bar 2 (G7 -> Cm): Eb5(2), Bb4(1)
  addWaltz(2, 'G2', ['F3', 'B3'], ['G3', 'D4'])
  raw.push(['Eb5', 6, 2, 0, 84, 3])
  raw.push(['Bb4', 8, 1, 0, 76, 1])

  // Bar 3 (Cm -> Fm): G5(1), C5(1), C6(1)
  addWaltz(3, 'C3', ['G3', 'Eb4'], ['Ab3', 'C4'])
  raw.push(['G5', 9, 1, 0, 86, 4])
  raw.push(['C5', 10, 1, 0, 80, 1])
  raw.push(['C6', 11, 1, 0, 90, 5])

  // Bar 4 (Bb7): Bb5(1.5), G5(0.5), F5(1)
  addWaltz(4, 'Bb2', ['Ab3', 'D4'], ['Ab3', 'D4'])
  raw.push(['Bb5', 12, 1.5, 0, 88, 5])
  raw.push(['G5', 13.5, 0.5, 0, 82, 4])
  raw.push(['F5', 14, 1, 0, 80, 3])

  // Bar 5 (Eb): G5(1.5), F5(0.5), Eb5(1)
  addWaltz(5, 'Eb2', ['G3', 'Bb3'], ['G3', 'Bb3'])
  raw.push(['G5', 15, 1.5, 0, 86, 4])
  raw.push(['F5', 16.5, 0.5, 0, 80, 3])
  raw.push(['Eb5', 17, 1, 0, 84, 2])

  // Bar 6 (Ab -> Bb7): F5(1), G5(1), Ab5(1)
  addWaltz(6, 'Ab2', ['Eb3', 'C4'], ['F3', 'Bb3'])
  raw.push(['F5', 18, 1, 0, 82, 2])
  raw.push(['G5', 19, 1, 0, 85, 3])
  raw.push(['Ab5', 20, 1, 0, 88, 4])

  // Bar 7 (Eb cadence): G5(1), F5(1), Eb5(1)
  addWaltz(7, 'Bb2', ['F3', 'Ab3'], ['Eb3', 'G3'])
  raw.push(['G5', 21, 1, 0, 84, 3])
  raw.push(['F5', 22, 1, 0, 80, 2])
  raw.push(['Eb5', 23, 1, 0, 82, 1])

  // Bar 8 (Eb resolve): Eb5(3)
  addWaltz(8, 'Eb2', ['G3', 'Bb3'], ['Eb3', 'G3'])
  raw.push(['Eb5', 24, 3, 0, 86, 2])

  return buildNotes('noc', raw)
}

// 5. Canon in D (カノン) — Johann Pachelbel (4/4, D major, 76 BPM)
function buildCanonNotes(): MusicalNote[] {
  const raw: RawNoteTuple[] = [
    // Ground bass 2-beat progression repeated across 8 bars
    // Bars 0..3: D - A - Bm - F#m - G - D - G - A
    ['D3', 0, 2, 1, 68], ['A3', 0, 2, 1, 56],
    ['A2', 2, 2, 1, 66], ['E3', 2, 2, 1, 56],
    ['B2', 4, 2, 1, 66], ['F#3', 4, 2, 1, 56],
    ['F#2', 6, 2, 1, 64], ['C#3', 6, 2, 1, 56],
    ['G2', 8, 2, 1, 66], ['D3', 8, 2, 1, 56],
    ['D2', 10, 2, 1, 66], ['A2', 10, 2, 1, 56],
    ['G2', 12, 2, 1, 66], ['D3', 12, 2, 1, 56],
    ['A2', 14, 2, 1, 68], ['E3', 14, 2, 1, 58],

    // Melody Part 1 (classic half notes)
    ['F#5', 0, 2, 0, 84, 5],
    ['E5', 2, 2, 0, 82, 4],
    ['D5', 4, 2, 0, 80, 3],
    ['C#5', 6, 2, 0, 78, 2],
    ['B4', 8, 2, 0, 78, 1],
    ['A4', 10, 2, 0, 76, 2],
    ['B4', 12, 2, 0, 80, 3],
    ['C#5', 14, 2, 0, 82, 4],

    // Bars 4..7: Flowing quarter-note lyrical variation
    ['D3', 16, 2, 1, 68], ['F#3', 16, 2, 1, 58],
    ['A2', 18, 2, 1, 66], ['E3', 18, 2, 1, 58],
    ['B2', 20, 2, 1, 66], ['D3', 20, 2, 1, 58],
    ['F#2', 22, 2, 1, 64], ['C#3', 22, 2, 1, 58],
    ['G2', 24, 2, 1, 66], ['B2', 24, 2, 1, 58],
    ['D2', 26, 2, 1, 66], ['A2', 26, 2, 1, 58],
    ['G2', 28, 2, 1, 66], ['B2', 28, 2, 1, 58],
    ['A2', 30, 2, 1, 68], ['E3', 30, 2, 1, 58],

    ['D5', 16, 1, 0, 82, 2], ['F#5', 17, 1, 0, 86, 4],
    ['A5', 18, 1, 0, 88, 5], ['G5', 19, 1, 0, 84, 4],
    ['F#5', 20, 1, 0, 84, 3], ['D5', 21, 1, 0, 80, 1],
    ['F#5', 22, 1, 0, 82, 3], ['E5', 23, 1, 0, 80, 2],
    ['D5', 24, 1, 0, 80, 1], ['B4', 25, 1, 0, 78, 1],
    ['D5', 26, 1, 0, 82, 3], ['A4', 27, 1, 0, 78, 1],
    ['B4', 28, 1, 0, 80, 2], ['D5', 29, 1, 0, 84, 3],
    ['C#5', 30, 1, 0, 82, 2], ['D5', 31, 1, 0, 88, 3],
  ]
  return buildNotes('canon', raw)
}

export const SONG_PRESETS: SongPreset[] = [
  {
    id: 'gymnopedie-1',
    title: 'ジムノペディ 第1番',
    subtitle: 'Gymnopédie No. 1',
    composer: 'エリック・サティ',
    difficulty: '初級',
    difficultyStars: 1,
    moodTag: '静謐・ワルツ',
    description: 'ゆったりとした3拍子の伴奏に、透き通るような旋律が浮かぶフランス近代ピアノの代表曲。',
    practiceTip: '左手の1拍目の低音をそっと響かせ、2拍目の和音をふんわり乗せるのがコツです。',
    recommendedOctaveShift: -1,
    recommendedOctaveSpan: 4,
    clip: {
      id: 'clip-gymnopedie-1',
      name: 'ジムノペディ 第1番',
      bpm: 72,
      timeSignature: [3, 4],
      key: 'D major',
      notes: buildGymnopedieNotes(),
    },
  },
  {
    id: 'love-is-blue',
    title: '恋はみずいろ',
    subtitle: "L'amour est bleu (Paul Mauriat Style)",
    composer: 'アンドレ・ポップ / ポール・モーリア編',
    difficulty: '中級',
    difficultyStars: 2,
    moodTag: 'イージーリスニング・優雅',
    description: 'ポール・モーリア楽団の世界的名演で親しまれる、チェンバロ風の分散和音と哀愁あふれる名旋律。',
    practiceTip: '右手の8分音符の跳躍を軽やかに保ちつつ、左手のアルペジオを一定の粒で刻みましょう。',
    recommendedOctaveShift: -1,
    recommendedOctaveSpan: 4,
    clip: {
      id: 'clip-love-is-blue',
      name: '恋はみずいろ',
      bpm: 108,
      timeSignature: [4, 4],
      key: 'A minor',
      notes: buildLoveIsBlueNotes(),
    },
  },
  {
    id: 'fur-elise',
    title: 'エリーゼのために',
    subtitle: 'Für Elise, WoO 59',
    composer: 'L.v.ベートーヴェン',
    difficulty: '初級',
    difficultyStars: 1,
    moodTag: 'クラシック定番・優美',
    description: '誰もが一度は弾いてみたいピアノ学習者の憧れ。ミとレのシャープの掛け合いが魅力です。',
    practiceTip: '冒頭のミ・レシャープの反復は指先を軽く保ち、左手の分散和音へ滑らかにつなげましょう。',
    recommendedOctaveShift: -1,
    recommendedOctaveSpan: 4,
    clip: {
      id: 'clip-fur-elise',
      name: 'エリーゼのために',
      bpm: 112,
      timeSignature: [3, 4],
      key: 'A minor',
      notes: buildFurEliseNotes(),
    },
  },
  {
    id: 'nocturne-op9-2',
    title: 'ノクターン 第2番',
    subtitle: 'Nocturne Op. 9, No. 2',
    composer: 'フレデリック・ショパン',
    difficulty: '上級',
    difficultyStars: 3,
    moodTag: 'ロマン派・夜想曲',
    description: '変ホ長調の甘美な歌謡性と気品あふれる装飾が織りなす、夜のサロンにふさわしい名曲。',
    practiceTip: 'シ・ミ・ラのフラットを意識して、右手の歌うようなレガートを際立たせましょう。',
    recommendedOctaveShift: -1,
    recommendedOctaveSpan: 4,
    clip: {
      id: 'clip-nocturne-op9-2',
      name: 'ノクターン 第2番',
      bpm: 68,
      timeSignature: [3, 4],
      key: 'Eb major',
      notes: buildNocturneNotes(),
    },
  },
  {
    id: 'canon-in-d',
    title: 'カノン（ニ長調）',
    subtitle: "Pachelbel's Canon in D",
    composer: 'ヨハン・パッヘルベル',
    difficulty: '初級',
    difficultyStars: 1,
    moodTag: 'バロック・癒やし',
    description: '美しい循環コードの上で旋律が重なり合う不朽の名作。両手の調和を学ぶのに最適です。',
    practiceTip: '左手のバスラインが曲の土台になります。焦らず一定のテンポで呼吸するように弾きましょう。',
    recommendedOctaveShift: -1,
    recommendedOctaveSpan: 4,
    clip: {
      id: 'clip-canon-in-d',
      name: 'カノン（ニ長調）',
      bpm: 76,
      timeSignature: [4, 4],
      key: 'D major',
      notes: buildCanonNotes(),
    },
  },
]

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Headphones,
  MessageCircleHeart,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { getPersonaById, type TeacherPersona, type TeacherPersonaId } from './coach/personas'
import { ttsClient, type TtsStatusSnapshot } from './coach/ttsClient'
import { SongLibraryModal, TeacherPersonaModal } from './components/Modals'
import { PianoKeyboard } from './components/PianoKeyboard'
import { PianoRollView } from './components/PianoRollView'
import { SheetMusicView } from './components/SheetMusicView'
import { connectWebMidi, type OctaveSpan } from './music/keyboardGeometry'
import { musicEngine, type PianoInstrumentStatus } from './music/musicEngine'
import {
  activePitchesAtBeat,
  detectKey,
  getBeatsPerBar,
  getClipLengthBars,
  japaneseSolfege,
  pitchLabel,
  sortNotesByStart,
} from './music/pitchSpelling'
import { SONG_PRESETS } from './music/presets'
import type {
  HandPart,
  MusicalNote,
  NotationViewMode,
  NoteLabelMode,
  PracticeMode,
  PracticeStats,
  SongPreset,
} from './music/types'

type StepGroup = {
  startBeat: number
  notes: MusicalNote[]
  pitches: number[]
  fingers: Map<number, number>
}

function buildStepGroups(notes: MusicalNote[], handFilter: HandPart): StepGroup[] {
  const filtered = notes.filter((n) => {
    if (handFilter === 'right') return n.channel !== 1
    if (handFilter === 'left') return n.channel === 1
    return true
  })
  const sorted = sortNotesByStart(filtered)
  const groups: StepGroup[] = []

  for (const n of sorted) {
    const last = groups[groups.length - 1]
    if (last && Math.abs(last.startBeat - n.startBeat) < 0.04) {
      last.notes.push(n)
      if (!last.pitches.includes(n.pitch)) last.pitches.push(n.pitch)
      if (n.finger && !last.fingers.has(n.pitch)) last.fingers.set(n.pitch, n.finger)
    } else {
      const fingers = new Map<number, number>()
      if (n.finger) fingers.set(n.pitch, n.finger)
      groups.push({
        startBeat: n.startBeat,
        notes: [n],
        pitches: [n.pitch],
        fingers,
      })
    }
  }
  return groups
}

export function App() {
  const [selectedSong, setSelectedSong] = useState<SongPreset>(SONG_PRESETS[0])
  const [personaId, setPersonaId] = useState<TeacherPersonaId>('calm')
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('step')
  const [viewMode, setViewMode] = useState<NotationViewMode>('score')
  const [handFilter, setHandFilter] = useState<HandPart>('right')
  const [labelMode, setLabelMode] = useState<NoteLabelMode>('solfege')

  const [octaveShift, setOctaveShift] = useState<number>(SONG_PRESETS[0].recommendedOctaveShift)
  const [octaveSpan, setOctaveSpan] = useState<OctaveSpan>(SONG_PRESETS[0].recommendedOctaveSpan)

  const [isPlaying, setIsPlaying] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [loopEnabled, setLoopEnabled] = useState(false)
  const [metronomeEnabled, setMetronomeEnabled] = useState(false)
  const [tempoScale, setTempoScale] = useState(1.0)
  const [currentBeat, setCurrentBeat] = useState(0)

  const [userActivePitches, setUserActivePitches] = useState<Set<number>>(() => new Set())
  const [midiConnected, setMidiConnected] = useState(false)
  const [midiDeviceName, setMidiDeviceName] = useState<string | undefined>()
  const [instrumentStatus, setInstrumentStatus] = useState<PianoInstrumentStatus>('idle')

  const [ttsStatus, setTtsStatus] = useState<TtsStatusSnapshot>({
    state: 'idle',
    detail: 'タップしてChibi-TTSを起動 (約10MB・初回のみ)',
    progress: 0,
    isSpeaking: false,
    lastSynthMs: null,
  })
  const [coachMuted, setCoachMuted] = useState(false)
  const [coachMessage, setCoachMessage] = useState<string>(getPersonaById('calm').greeting)

  // Step & Rhythm practice state
  const [stepIndex, setStepIndex] = useState(0)
  const [stepHitPitches, setStepHitPitches] = useState<Set<number>>(() => new Set())
  const [rhythmHitIds, setRhythmHitIds] = useState<Set<string>>(() => new Set())
  const [lastFeedback, setLastFeedback] = useState<{ text: string; kind: 'perfect' | 'good' | 'miss' } | null>(null)
  const [stats, setStats] = useState<PracticeStats>({
    totalTargets: 0,
    hits: 0,
    perfects: 0,
    misses: 0,
    streak: 0,
    bestStreak: 0,
  })

  // Free play recent notes for Krumhansl-Schmuckler key detection
  const [freeRecentNotes, setFreeRecentNotes] = useState<Array<{ pitch: number; durationBeats: number }>>([])

  const [songModalOpen, setSongModalOpen] = useState(false)
  const [teacherModalOpen, setTeacherModalOpen] = useState(false)

  const wrongCountRef = useRef(0)
  const lastCoachTimeRef = useRef(0)
  const currentBeatRef = useRef(0)
  const tempoSliderRef = useRef<HTMLInputElement | null>(null)

  const persona = useMemo(() => getPersonaById(personaId), [personaId])
  const sortedNotes = useMemo(() => sortNotesByStart(selectedSong.clip.notes), [selectedSong])
  const stepGroups = useMemo(
    () => buildStepGroups(selectedSong.clip.notes, handFilter),
    [selectedSong, handFilter],
  )

  const currentStepGroup =
    practiceMode === 'step' && stepIndex < stepGroups.length ? stepGroups[stepIndex] : null

  const targetBeat = useMemo(() => {
    if (practiceMode === 'step' && currentStepGroup) return currentStepGroup.startBeat
    if (practiceMode === 'rhythm' && isPlaying) {
      const upcoming = stepGroups.find((g) => g.startBeat >= currentBeat - 0.12)
      return upcoming ? upcoming.startBeat : null
    }
    return null
  }, [practiceMode, currentStepGroup, isPlaying, stepGroups, currentBeat])

  const targetPitches = useMemo(() => {
    const set = new Set<number>()
    if (practiceMode === 'step' && currentStepGroup) {
      for (const p of currentStepGroup.pitches) {
        if (!stepHitPitches.has(p)) set.add(p)
      }
    } else if (practiceMode === 'rhythm' && isPlaying) {
      const upcoming = stepGroups.find(
        (g) => g.startBeat >= currentBeat - 0.15 && g.startBeat <= currentBeat + 0.6,
      )
      if (upcoming) upcoming.pitches.forEach((p) => set.add(p))
    }
    return set
  }, [practiceMode, currentStepGroup, stepHitPitches, isPlaying, stepGroups, currentBeat])

  const targetFingers = useMemo(() => {
    if (practiceMode === 'step' && currentStepGroup) return currentStepGroup.fingers
    return undefined
  }, [practiceMode, currentStepGroup])

  const playbackActivePitches = useMemo(() => {
    if (!isPlaying) return new Set<number>()
    return activePitchesAtBeat(sortedNotes, currentBeat)
  }, [isPlaying, sortedNotes, currentBeat])

  const detectedFreeKey = useMemo(() => {
    if (practiceMode !== 'free' || freeRecentNotes.length < 3) return null
    return detectKey(freeRecentNotes)
  }, [practiceMode, freeRecentNotes])

  const speakCoach = useCallback(
    (text: string, customPersona?: TeacherPersona, force = false) => {
      const now = performance.now()
      if (!force && now - lastCoachTimeRef.current < 2600) return
      lastCoachTimeRef.current = now
      setCoachMessage(text)
      ttsClient.speak(text, customPersona ?? persona)
    },
    [persona],
  )

  // Subscriptions for audio engine & Chibi-TTS status
  useEffect(() => {
    const unsubAudio = musicEngine.subscribeStatus(setInstrumentStatus)
    const unsubTts = ttsClient.subscribe(setTtsStatus)
    return () => {
      unsubAudio()
      unsubTts()
      musicEngine.dispose()
    }
  }, [])

  // Sync range slider CSS custom properties (Modern Web Guidance slider fallback)
  useEffect(() => {
    const el = tempoSliderRef.current
    if (!el) return
    el.style.setProperty('--attr-min', el.min)
    el.style.setProperty('--attr-max', el.max)
    el.style.setProperty('--control-value', String(Math.round(tempoScale * 100)))
  }, [tempoScale])

  const resetPracticeProgress = useCallback(() => {
    setStepIndex(0)
    setStepHitPitches(new Set())
    setRhythmHitIds(new Set())
    setLastFeedback(null)
    wrongCountRef.current = 0
    setStats({
      totalTargets: stepGroups.reduce((acc, g) => acc + g.pitches.length, 0),
      hits: 0,
      perfects: 0,
      misses: 0,
      streak: 0,
      bestStreak: 0,
    })
  }, [stepGroups])

  useEffect(() => {
    resetPracticeProgress()
  }, [resetPracticeProgress])

  const stopPlayback = useCallback(() => {
    musicEngine.stop()
    setIsPlaying(false)
    setIsPaused(false)
    setCurrentBeat(0)
    currentBeatRef.current = 0
  }, [])

  const startPlayback = useCallback(
    async (fromBeat?: number) => {
      const startAt = fromBeat ?? (isPaused ? currentBeatRef.current : 0)
      const playbackHandFilter: HandPart =
        practiceMode === 'rhythm'
          ? handFilter === 'right'
            ? 'left'
            : handFilter === 'left'
              ? 'right'
              : 'both'
          : handFilter

      setIsPlaying(true)
      setIsPaused(false)

      await musicEngine.play(selectedSong.clip, {
        loop: loopEnabled,
        startBeat: startAt,
        tempoScale,
        metronome: metronomeEnabled || practiceMode === 'rhythm',
        handFilter: playbackHandFilter,
        onProgress: (beat) => {
          currentBeatRef.current = beat
          setCurrentBeat(beat)
        },
        onEnded: () => {
          setIsPlaying(false)
          setIsPaused(false)
          if (practiceMode === 'rhythm') {
            setStats((prev) => {
              const total = Math.max(1, prev.totalTargets)
              const acc = Math.min(100, Math.round((prev.hits / total) * 100))
              speakCoach(persona.songComplete(acc, selectedSong.title), persona, true)
              return prev
            })
          }
        },
      })
    },
    [
      isPaused,
      practiceMode,
      handFilter,
      selectedSong,
      loopEnabled,
      tempoScale,
      metronomeEnabled,
      persona,
      speakCoach,
    ],
  )

  const handleTogglePlay = async () => {
    ttsClient.preload()
    if (isPlaying) {
      musicEngine.pause()
      setIsPlaying(false)
      setIsPaused(true)
    } else if (isPaused) {
      await musicEngine.resume()
      setIsPlaying(true)
      setIsPaused(false)
    } else {
      if (practiceMode === 'rhythm') {
        resetPracticeProgress()
        speakCoach(persona.practiceStart('rhythm', selectedSong), persona, true)
      }
      await startPlayback(0)
    }
  }

  // Unified Note-On handler (Multi-touch iPad, QWERTY, Web MIDI)
  const handleNoteOn = useCallback(
    (pitch: number, velocity = 96) => {
      musicEngine.attackNote(pitch, velocity)
      setUserActivePitches((prev) => {
        const next = new Set(prev)
        next.add(pitch)
        return next
      })

      if (practiceMode === 'free') {
        setFreeRecentNotes((prev) => [...prev.slice(-15), { pitch, durationBeats: 1 }])
        return
      }

      if (practiceMode === 'step' && currentStepGroup) {
        if (currentStepGroup.pitches.includes(pitch)) {
          wrongCountRef.current = 0
          setStepHitPitches((prev) => {
            const next = new Set(prev)
            next.add(pitch)
            const allHit = currentStepGroup.pitches.every((p) => next.has(p))
            if (allHit) {
              const nextIdx = stepIndex + 1
              setStepIndex(nextIdx)
              setCurrentBeat(
                nextIdx < stepGroups.length ? stepGroups[nextIdx].startBeat : currentStepGroup.startBeat,
              )
              setLastFeedback({ text: 'PERFECT', kind: 'perfect' })
              setStats((s) => {
                const nextStreak = s.streak + 1
                const nextHits = s.hits + currentStepGroup.pitches.length
                const nextPerfects = s.perfects + currentStepGroup.pitches.length
                if (nextIdx >= stepGroups.length) {
                  const acc = Math.min(
                    100,
                    Math.round((nextHits / Math.max(1, nextHits + s.misses)) * 100),
                  )
                  speakCoach(persona.songComplete(acc, selectedSong.title), persona, true)
                } else if (nextStreak === 5 || nextStreak === 12 || nextStreak === 22) {
                  speakCoach(persona.streakPraise(nextStreak), persona, false)
                }
                return {
                  ...s,
                  hits: nextHits,
                  perfects: nextPerfects,
                  streak: nextStreak,
                  bestStreak: Math.max(s.bestStreak, nextStreak),
                }
              })
              return new Set()
            }
            return next
          })
        } else {
          wrongCountRef.current += 1
          setLastFeedback({
            text: `次は ${japaneseSolfege(currentStepGroup.pitches[0], selectedSong.clip.key)}`,
            kind: 'miss',
          })
          setStats((s) => ({ ...s, misses: s.misses + 1, streak: 0 }))
          if (wrongCountRef.current === 2 || wrongCountRef.current % 4 === 0) {
            const expectedName = japaneseSolfege(
              currentStepGroup.pitches[0],
              selectedSong.clip.key,
            )
            speakCoach(persona.wrongNote(expectedName), persona, false)
          }
        }
        return
      }

      if (practiceMode === 'rhythm' && isPlaying) {
        const beat = currentBeatRef.current
        const target = selectedSong.clip.notes.find((n) => {
          if (handFilter === 'right' && n.channel === 1) return false
          if (handFilter === 'left' && n.channel === 0) return false
          if (rhythmHitIds.has(n.id)) return false
          return n.pitch === pitch && Math.abs(n.startBeat - beat) <= 0.75
        })
        if (target) {
          const diff = Math.abs(target.startBeat - beat)
          const isPerfect = diff <= 0.35
          setRhythmHitIds((prev) => new Set(prev).add(target.id))
          setLastFeedback({
            text: isPerfect ? 'PERFECT' : 'GOOD',
            kind: isPerfect ? 'perfect' : 'good',
          })
          setStats((s) => {
            const nextStreak = s.streak + 1
            if (nextStreak === 8 || nextStreak === 16) {
              speakCoach(persona.streakPraise(nextStreak), persona, false)
            }
            return {
              ...s,
              hits: s.hits + 1,
              perfects: s.perfects + (isPerfect ? 1 : 0),
              streak: nextStreak,
              bestStreak: Math.max(s.bestStreak, nextStreak),
            }
          })
        } else {
          setLastFeedback({ text: 'MISS', kind: 'miss' })
          setStats((s) => ({ ...s, misses: s.misses + 1, streak: 0 }))
        }
      }
    },
    [
      practiceMode,
      currentStepGroup,
      stepIndex,
      stepGroups,
      selectedSong,
      persona,
      speakCoach,
      isPlaying,
      handFilter,
      rhythmHitIds,
    ],
  )

  const handleNoteOff = useCallback((pitch: number) => {
    musicEngine.releaseNote(pitch)
    setUserActivePitches((prev) => {
      const next = new Set(prev)
      next.delete(pitch)
      return next
    })
  }, [])

  // Web MIDI hardware subscription
  useEffect(() => {
    return connectWebMidi({
      onNoteOn: (pitch, vel) => handleNoteOn(pitch, vel),
      onNoteOff: (pitch) => handleNoteOff(pitch),
      onConnectionChange: (connected, name) => {
        setMidiConnected(connected)
        setMidiDeviceName(name)
      },
    })
  }, [handleNoteOn, handleNoteOff])

  const handleSelectSong = (song: SongPreset) => {
    stopPlayback()
    setSelectedSong(song)
    setOctaveShift(song.recommendedOctaveShift)
    setOctaveSpan(song.recommendedOctaveSpan)
    ttsClient.preload()
    speakCoach(persona.songIntro(song), persona, true)
  }

  const handleSelectPersona = (nextPersona: TeacherPersona) => {
    setPersonaId(nextPersona.id)
    ttsClient.preload()
    speakCoach(nextPersona.greeting, nextPersona, true)
  }

  const handleSwitchMode = (mode: PracticeMode) => {
    stopPlayback()
    setPracticeMode(mode)
    resetPracticeProgress()
    if (mode === 'step') {
      speakCoach(persona.practiceStart('step', selectedSong), persona, true)
    }
  }

  const handleAuditionPitches = useCallback((pitches: number[]) => {
    pitches.forEach((p) => musicEngine.playNote(p, 0.7, 88))
  }, [])

  const handleScrub = useCallback(
    (beat: number) => {
      currentBeatRef.current = beat
      setCurrentBeat(beat)
      if (isPlaying || isPaused) {
        musicEngine.seek(beat)
      }
      if (practiceMode === 'step') {
        const idx = stepGroups.findIndex((g) => g.startBeat >= beat - 0.05)
        setStepIndex(idx >= 0 ? idx : 0)
        setStepHitPitches(new Set())
      }
    },
    [isPlaying, isPaused, practiceMode, stepGroups],
  )

  const effectiveBpm = Math.round(selectedSong.clip.bpm * tempoScale)
  const beatsPerBar = getBeatsPerBar(selectedSong.clip.timeSignature)
  const totalBars = getClipLengthBars(selectedSong.clip)
  const displayBar = Math.min(totalBars, Math.floor(currentBeat / beatsPerBar) + 1)
  const displayBeatInBar = Math.floor(currentBeat % beatsPerBar) + 1
  const accuracyPercent =
    stats.hits + stats.misses > 0
      ? Math.round((stats.hits / (stats.hits + stats.misses)) * 100)
      : 100

  return (
    <div className="studio-shell">
      {/* Top Conservatory Header */}
      <header className="studio-topbar">
        <div className="topbar-left">
          <div className="brand-mark" aria-hidden="true">
            <span className="brand-clef">𝄞</span>
          </div>
          <button
            type="button"
            className="song-selector-btn"
            onClick={() => setSongModalOpen(true)}
            aria-label="曲を選ぶ"
          >
            <span className="song-selector-eyebrow">
              {selectedSong.composer} · {selectedSong.clip.key}
            </span>
            <span className="song-selector-title">
              {selectedSong.title}
              <ChevronDown size={16} aria-hidden="true" />
            </span>
          </button>
        </div>

        {/* Practice Mode Segmented Control */}
        <nav className="mode-tabs" aria-label="練習モード">
          {(
            [
              { id: 'listen', label: 'お手本', icon: Headphones },
              { id: 'step', label: 'ステップ練習', icon: GraduationCap },
              { id: 'rhythm', label: 'リズム採点', icon: Timer },
              { id: 'free', label: '自由演奏', icon: Music },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`mode-tab ${practiceMode === id ? 'is-active' : ''}`}
              aria-pressed={practiceMode === id}
              onClick={() => handleSwitchMode(id)}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* Teacher Persona & View Controls */}
        <div className="topbar-right">
          <button
            type="button"
            className="teacher-pill-btn"
            onClick={() => setTeacherModalOpen(true)}
            style={{ '--persona-accent': persona.accentColor } as React.CSSProperties}
          >
            <span className="teacher-pill-avatar" aria-hidden="true">
              {persona.avatarChar}
            </span>
            <span className="teacher-pill-text">
              <span className="teacher-pill-role">{persona.shortLabel}</span>
              <span className="teacher-pill-name">{persona.name}</span>
            </span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* AI Voice Coach Ribbon (Chibi-TTS + Chibi-Yomi) */}
      <section className="coach-ribbon" aria-label="AI音声コーチ">
        <div className="coach-ribbon-main">
          <div
            className={`coach-avatar-ring ${ttsStatus.isSpeaking ? 'is-speaking' : ''}`}
            style={{ '--persona-accent': persona.accentColor } as React.CSSProperties}
            aria-hidden="true"
          >
            <span>{persona.avatarChar}</span>
          </div>
          <div className="coach-copy">
            <div className="coach-meta-row">
              <strong className="coach-name-inline">{persona.name}</strong>
              <span className={`tts-badge is-${ttsStatus.state}`}>
                {ttsStatus.state === 'ready'
                  ? `Chibi-TTS WASM${ttsStatus.lastSynthMs !== null ? ` · ${ttsStatus.lastSynthMs}ms` : ''}`
                  : ttsStatus.state === 'loading'
                    ? `Chibi-TTS 読込中 ${Math.round(ttsStatus.progress * 100)}%`
                    : ttsStatus.state === 'fallback'
                      ? 'Web Speech'
                      : 'Chibi-TTS 待機中'}
              </span>
              {ttsStatus.isSpeaking && (
                <span className="speaking-bars" aria-label="発話中">
                  <i />
                  <i />
                  <i />
                </span>
              )}
            </div>
            <p className="coach-speech-text">{coachMessage}</p>
          </div>
        </div>

        <div className="coach-ribbon-actions">
          <button
            type="button"
            className="coach-action-btn"
            onClick={() => {
              ttsClient.preload()
              speakCoach(persona.askAdvice(selectedSong, practiceMode), persona, true)
            }}
          >
            <MessageCircleHeart size={16} aria-hidden="true" />
            <span>アドバイス</span>
          </button>
          <button
            type="button"
            className="coach-mute-btn"
            aria-label={coachMuted ? '先生の音声をオンにする' : '先生の音声をミュートにする'}
            aria-pressed={coachMuted}
            onClick={() => {
              const next = !coachMuted
              setCoachMuted(next)
              ttsClient.setMuted(next)
            }}
          >
            {coachMuted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          </button>
        </div>
      </section>

      {/* Main Stage: Grand Staff Sheet Music & Interactive Piano Roll */}
      <main className="notation-stage">
        <div className="stage-toolbar">
          <div className="stage-toolbar-group">
            <div className="segmented-mini" role="group" aria-label="表示切替">
              {(
                [
                  { id: 'score', label: '楽譜' },
                  { id: 'pianoroll', label: 'ピアノロール' },
                  { id: 'split', label: '両方' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={viewMode === v.id ? 'is-active' : ''}
                  onClick={() => setViewMode(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <div className="segmented-mini" role="group" aria-label="練習する手">
              {(
                [
                  { id: 'right', label: '右手' },
                  { id: 'left', label: '左手' },
                  { id: 'both', label: '両手' },
                ] as const
              ).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={handFilter === h.id ? 'is-active' : ''}
                  onClick={() => setHandFilter(h.id)}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Lesson Status / Step Target / Free Play Key Detection */}
          <div className="stage-status-readout">
            {practiceMode === 'free' ? (
              <span className="status-chip">
                <Sparkles size={14} aria-hidden="true" />
                {detectedFreeKey ? `推定キー: ${detectedFreeKey}` : '自由に演奏してみましょう'}
              </span>
            ) : practiceMode === 'step' ? (
              <>
                <span className="status-chip is-emerald">
                  ステップ {Math.min(stepIndex + 1, stepGroups.length)} / {stepGroups.length}
                </span>
                {currentStepGroup && (
                  <span className="status-chip">
                    次:{' '}
                    {currentStepGroup.pitches
                      .map((p) => `${japaneseSolfege(p, selectedSong.clip.key)}(${pitchLabel(p, selectedSong.clip.key)})`)
                      .join(' + ')}
                  </span>
                )}
                <button
                  type="button"
                  className="mini-reset-btn"
                  onClick={() => {
                    resetPracticeProgress()
                    setCurrentBeat(0)
                  }}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  最初から
                </button>
              </>
            ) : (
              <>
                <span className="status-chip mono">
                  {displayBar}.{displayBeatInBar} / {totalBars}小節
                </span>
                {practiceMode === 'rhythm' && (
                  <span className="status-chip is-emerald mono">
                    正確率 {accuracyPercent}% · 連続 {stats.streak}
                  </span>
                )}
              </>
            )}

            {lastFeedback && practiceMode !== 'listen' && practiceMode !== 'free' && (
              <span className={`feedback-pill is-${lastFeedback.kind}`}>{lastFeedback.text}</span>
            )}
          </div>
        </div>

        <div className={`notation-canvas-area mode-${viewMode}`}>
          {(viewMode === 'score' || viewMode === 'split') && (
            <SheetMusicView
              clip={selectedSong.clip}
              currentBeat={currentBeat}
              targetBeat={targetBeat}
              handFilter={handFilter}
              onAuditionPitches={handleAuditionPitches}
              onSeekBeat={handleScrub}
            />
          )}
          {(viewMode === 'pianoroll' || viewMode === 'split') && (
            <PianoRollView
              clip={selectedSong.clip}
              currentBeat={currentBeat}
              targetBeat={targetBeat}
              handFilter={handFilter}
              onAuditionPitch={(pitch) => musicEngine.playNote(pitch, 0.55, 90)}
              onScrub={handleScrub}
            />
          )}
        </div>
      </main>

      {/* Transport & Keyboard Utility Bar */}
      <section className="transport-bar" aria-label="再生・テンポ・鍵盤コントロール">
        <div className="transport-controls">
          <button
            type="button"
            className={`transport-play-btn ${isPlaying ? 'is-playing' : ''}`}
            onClick={() => void handleTogglePlay()}
            aria-label={isPlaying ? '一時停止' : '再生'}
          >
            {isPlaying ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
            <span>{isPlaying ? '一時停止' : practiceMode === 'rhythm' ? '採点スタート' : 'お手本再生'}</span>
          </button>

          <button
            type="button"
            className="transport-icon-btn"
            onClick={stopPlayback}
            aria-label="停止して最初に戻る"
          >
            <Square size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`transport-toggle-btn ${loopEnabled ? 'is-on' : ''}`}
            aria-pressed={loopEnabled}
            onClick={() => {
              const next = !loopEnabled
              setLoopEnabled(next)
              musicEngine.setLoop(next)
            }}
          >
            <Repeat size={15} aria-hidden="true" />
            <span>ループ</span>
          </button>

          <button
            type="button"
            className={`transport-toggle-btn ${metronomeEnabled ? 'is-on' : ''}`}
            aria-pressed={metronomeEnabled}
            onClick={() => setMetronomeEnabled((m) => !m)}
          >
            <Timer size={15} aria-hidden="true" />
            <span>メトロノーム</span>
          </button>
        </div>

        {/* Tempo Slider */}
        <div className="tempo-control">
          <label htmlFor="tempo-slider" className="tempo-label">
            テンポ <span className="mono">{Math.round(tempoScale * 100)}%</span>{' '}
            <span className="tempo-bpm mono">(♩={effectiveBpm})</span>
          </label>
          <input
            ref={tempoSliderRef}
            id="tempo-slider"
            type="range"
            min={50}
            max={125}
            step={5}
            value={Math.round(tempoScale * 100)}
            aria-valuetext={`${Math.round(tempoScale * 100)}パーセント、BPM ${effectiveBpm}`}
            onChange={(e) => {
              const scale = Number(e.target.value) / 100
              setTempoScale(scale)
              musicEngine.setTempoScale(scale)
            }}
          />
        </div>

        {/* Keyboard Controls & Hardware Status */}
        <div className="keyboard-utility">
          <div className="octave-stepper" role="group" aria-label="オクターブ移動">
            <button
              type="button"
              className="step-btn"
              aria-label="1オクターブ下げる"
              onClick={() => setOctaveShift((s) => Math.max(-2, s - 1))}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <span className="mono octave-readout">
              C{3 + octaveShift}–C{3 + octaveShift + octaveSpan}
            </span>
            <button
              type="button"
              className="step-btn"
              aria-label="1オクターブ上げる"
              onClick={() => setOctaveShift((s) => Math.min(2, s + 1))}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="segmented-mini" role="group" aria-label="鍵盤オクターブ数">
            {([2, 3, 4] as const).map((span) => (
              <button
                key={span}
                type="button"
                className={octaveSpan === span ? 'is-active' : ''}
                onClick={() => setOctaveSpan(span)}
              >
                {span}Oct
              </button>
            ))}
          </div>

          <button
            type="button"
            className="transport-toggle-btn"
            onClick={() =>
              setLabelMode((m) => (m === 'solfege' ? 'spn' : m === 'spn' ? 'off' : 'solfege'))
            }
          >
            {labelMode === 'solfege' ? 'ドレミ' : labelMode === 'spn' ? 'C4表記' : '表記OFF'}
          </button>

          <span
            className={`hardware-badge ${midiConnected ? 'is-connected' : ''}`}
            title={midiDeviceName ?? 'USB / Bluetooth MIDIキーボードを接続できます'}
          >
            {midiConnected ? `MIDI: ${midiDeviceName ?? '接続済'}` : 'MIDI待機'}
          </span>

          <span className="hardware-badge" title="グランドピアノ音源状態">
            {instrumentStatus === 'salamander'
              ? 'Grand Piano'
              : instrumentStatus === 'loading-sampler'
                ? '音源読込中…'
                : 'Piano Synth'}
          </span>
        </div>
      </section>

      {/* Bottom Full-Width Multi-Touch Piano Keyboard */}
      <footer className="keyboard-dock">
        <PianoKeyboard
          octaveShift={octaveShift}
          octaveSpan={octaveSpan}
          keySignature={selectedSong.clip.key}
          labelMode={labelMode}
          userActivePitches={userActivePitches}
          playbackActivePitches={playbackActivePitches}
          targetPitches={targetPitches}
          targetFingers={targetFingers}
          onNoteOn={handleNoteOn}
          onNoteOff={handleNoteOff}
        />
      </footer>

      {/* Native HTML <dialog> Modals */}
      <SongLibraryModal
        open={songModalOpen}
        selectedSongId={selectedSong.id}
        onSelect={handleSelectSong}
        onClose={() => setSongModalOpen(false)}
      />
      <TeacherPersonaModal
        open={teacherModalOpen}
        selectedPersonaId={personaId}
        onSelect={handleSelectPersona}
        onPreviewVoice={(p) => {
          ttsClient.preload()
          speakCoach(p.greeting, p, true)
        }}
        onClose={() => setTeacherModalOpen(false)}
      />
    </div>
  )
}

export default App

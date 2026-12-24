export type OctaveSpan = 2 | 3 | 4
export type KeyRange = { minPitch: number; maxPitch: number }
export type WhiteKey = { pitch: number; whiteIndex: number; isC: boolean }
export type BlackKey = { pitch: number; leftWhiteIndex: number }
export type KeyboardGeometry = {
  whiteKeys: WhiteKey[]
  blackKeys: BlackKey[]
  numWhiteKeys: number
}

const BLACK_KEY_PCS = new Set([1, 3, 6, 8, 10])
export const isBlackKey = (pitch: number): boolean => BLACK_KEY_PCS.has(((pitch % 12) + 12) % 12)
export const isCNote = (pitch: number): boolean => ((pitch % 12) + 12) % 12 === 0

export const computeKeyRange = (octaveShift: number, octaveSpan: OctaveSpan): KeyRange => {
  const baseMin = 48 + octaveShift * 12 // Base C3 = MIDI 48
  const minPitch = Math.max(24, Math.min(84, baseMin))
  const maxPitch = Math.min(108, minPitch + octaveSpan * 12)
  return { minPitch, maxPitch }
}

export const computeKeyboardGeometry = (minPitch: number, maxPitch: number): KeyboardGeometry => {
  const whiteKeys: WhiteKey[] = []
  const blackKeys: BlackKey[] = []
  let whiteIndex = 0

  for (let pitch = minPitch; pitch <= maxPitch; pitch++) {
    if (isBlackKey(pitch)) {
      blackKeys.push({ pitch, leftWhiteIndex: whiteIndex - 1 })
    } else {
      whiteKeys.push({ pitch, whiteIndex, isC: isCNote(pitch) })
      whiteIndex++
    }
  }

  return { whiteKeys, blackKeys, numWhiteKeys: whiteIndex }
}

export const buildKeyboardShortcuts = (minPitch: number) => {
  const baseC = minPitch <= 60 ? 60 : minPitch
  const relativeMap: [string, number][] = [
    ['z', baseC], ['s', baseC + 1], ['x', baseC + 2], ['d', baseC + 3],
    ['c', baseC + 4], ['v', baseC + 5], ['g', baseC + 6], ['b', baseC + 7],
    ['h', baseC + 8], ['n', baseC + 9], ['j', baseC + 10], ['m', baseC + 11],
    [',', baseC + 12],
    ['q', baseC + 12], ['2', baseC + 13], ['w', baseC + 14], ['3', baseC + 15],
    ['e', baseC + 16], ['r', baseC + 17], ['5', baseC + 18], ['t', baseC + 19],
    ['6', baseC + 20], ['y', baseC + 21], ['7', baseC + 22], ['u', baseC + 23],
    ['i', baseC + 24],
  ]

  const keyboardMap: Record<string, number> = {}
  const shortcutHints: Record<number, string> = {}
  relativeMap.forEach(([key, pitch]) => {
    keyboardMap[key] = pitch
    if (!shortcutHints[pitch]) shortcutHints[pitch] = key.toUpperCase()
  })
  return { keyboardMap, shortcutHints }
}

export const isTypingInInput = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable
}

export type MidiNoteEvent = { type: 'noteon' | 'noteoff'; note: number; velocity: number }

/**
 * Normalizes Web MIDI status byte 0x90 with velocity === 0 to noteoff.
 */
export const parseMidiMessage = (
  data: Uint8Array | number[] | null | undefined,
): MidiNoteEvent | null => {
  if (!data || data.length < 3) return null
  const [status, note, velocity] = data
  const command = status & 0xf0

  if (command === 0x90 && velocity > 0) return { type: 'noteon', note, velocity }
  if (command === 0x80 || (command === 0x90 && velocity === 0)) {
    return { type: 'noteoff', note, velocity: 0 }
  }
  return null
}

export function connectWebMidi(handlers: {
  onNoteOn: (pitch: number, velocity: number) => void
  onNoteOff: (pitch: number) => void
  onConnectionChange?: (connected: boolean, deviceName?: string) => void
}): () => void {
  if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) {
    handlers.onConnectionChange?.(false)
    return () => {}
  }

  let access: MIDIAccess | null = null
  let disposed = false

  const handleMessage = (e: MIDIMessageEvent) => {
    const parsed = parseMidiMessage(e.data)
    if (!parsed) return
    if (parsed.type === 'noteon') handlers.onNoteOn(parsed.note, parsed.velocity)
    else handlers.onNoteOff(parsed.note)
  }

  const bindInputs = () => {
    if (!access || disposed) return
    let count = 0
    let firstName: string | undefined
    access.inputs.forEach((input) => {
      count++
      if (!firstName && input.name) firstName = input.name
      input.onmidimessage = handleMessage
    })
    handlers.onConnectionChange?.(count > 0, firstName)
  }

  navigator
    .requestMIDIAccess()
    .then((midi) => {
      if (disposed) return
      access = midi
      bindInputs()
      access.onstatechange = bindInputs
    })
    .catch(() => {
      handlers.onConnectionChange?.(false)
    })

  return () => {
    disposed = true
    if (access) {
      access.onstatechange = null
      access.inputs.forEach((input) => {
        input.onmidimessage = null
      })
    }
  }
}

export type InstrumentMode = 'piano' | 'drums';
export type PianoViewMode = 'sheet' | 'waterfall' | 'both';
export type DrumViewMode = 'notation' | 'lanes';
export type PracticeMode = 'wait' | 'rhythm';
export type HandFilter = 'both' | 'right' | 'left';

export type DrumPadId =
  | 'crash'
  | 'ride'
  | 'hihat_closed'
  | 'hihat_open'
  | 'snare'
  | 'tom_high'
  | 'tom_mid'
  | 'tom_floor'
  | 'kick';

export interface PianoNoteEvent {
  id: string;
  midi: number;
  startBeat: number;
  durationBeats: number;
  hand: 'right' | 'left';
  finger?: number;
  chordLabel?: string;
}

export interface DrumHitEvent {
  id: string;
  pad: DrumPadId;
  startBeat: number;
  sticking?: 'R' | 'L';
  accent?: boolean;
  ghost?: boolean;
  flam?: boolean;
}

export interface BackingNoteEvent {
  midi: number;
  startBeat: number;
  durationBeats: number;
  voice: 'bass' | 'chord';
}

export type PianoEra =
  | 'Barock'
  | 'Klassik'
  | 'Romantik'
  | 'Impressionismus'
  | 'Ragtime'
  | 'Traditionell'
  | 'Modern';

export interface ExerciseSection {
  label: string;
  startMeasure: number; // 1-indexed
  endMeasure?: number;
}

export interface Exercise {
  id: string;
  title: string;
  subtitle: string;
  category: 'playalong' | 'rhythm' | 'rudiment' | 'classic' | 'imported';
  instrument: InstrumentMode;
  bpm: number;
  beatsPerMeasure: number;
  totalBeats: number;
  description: string;
  autoSpeedUpBpm?: number; // For Rudiment Tempo Trainer (+X BPM per loop)
  pianoNotes?: PianoNoteEvent[];
  drumHits?: DrumHitEvent[];
  backingNotes?: BackingNoteEvent[];
  // Full-length piece catalog & discovery fields
  composer?: string;
  era?: PianoEra;
  difficultyLevel?: 1 | 2 | 3;
  midiUrl?: string;
  keySignatureFifths?: number;
  measuresCount?: number;
  durationLabel?: string;
  license?: string;
  sections?: ExerciseSection[];
}

export interface HitEvaluation {
  judgement: 'perfect' | 'good' | 'early' | 'late' | 'miss' | 'wrong';
  deltaMs?: number;
  label: string;
  timestamp: number;
}

export interface MidiDeviceSummary {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export type DrumMidiMap = Record<DrumPadId, number[]>;

export interface DrumPadConfig {
  id: DrumPadId;
  label: string;
  shortLabel: string;
  keyShortcut: string;
  color: string;
  isCymbal?: boolean;
  staffStep: number; // Position on 5-line drum staff (0 = bottom line E4, 8 = top line F5)
}

export const DRUM_PADS: DrumPadConfig[] = [
  {
    id: 'crash',
    label: 'Crash Becken',
    shortLabel: 'Crash',
    keyShortcut: 'Y',
    color: '#e59a38',
    isCymbal: true,
    staffStep: 10,
  },
  {
    id: 'hihat_closed',
    label: 'Hi-Hat (Closed)',
    shortLabel: 'HH Cls',
    keyShortcut: 'J',
    color: '#d9b44a',
    isCymbal: true,
    staffStep: 9,
  },
  {
    id: 'hihat_open',
    label: 'Hi-Hat (Open)',
    shortLabel: 'HH Opn',
    keyShortcut: 'U',
    color: '#f0c755',
    isCymbal: true,
    staffStep: 9,
  },
  {
    id: 'ride',
    label: 'Ride Becken',
    shortLabel: 'Ride',
    keyShortcut: 'I',
    color: '#c9973e',
    isCymbal: true,
    staffStep: 8,
  },
  {
    id: 'tom_high',
    label: 'High Tom (DTX)',
    shortLabel: 'Tom 1',
    keyShortcut: 'R',
    color: '#34b3a0',
    staffStep: 7,
  },
  {
    id: 'tom_mid',
    label: 'Mid Tom (DTX)',
    shortLabel: 'Tom 2',
    keyShortcut: 'T',
    color: '#2d9c8b',
    staffStep: 6,
  },
  {
    id: 'snare',
    label: 'Snare (XP80)',
    shortLabel: 'Snare',
    keyShortcut: 'F',
    color: '#e88c2c',
    staffStep: 5,
  },
  {
    id: 'tom_floor',
    label: 'Floor Tom (DTX)',
    shortLabel: 'Tom 3',
    keyShortcut: 'G',
    color: '#258576',
    staffStep: 3,
  },
  {
    id: 'kick',
    label: 'Bass Drum (KP90)',
    shortLabel: 'Kick',
    keyShortcut: 'Leertaste / V',
    color: '#29bc73',
    staffStep: 1,
  },
];

/**
 * Default MIDI Note Mapping tailored for Yamaha DTX6K3-X (DTX-PRO Module) & General MIDI
 * Includes multi-zone notes (head, rim, bow, edge, bell) out of the box!
 */
export const DEFAULT_YAMAHA_DTX_MAP: DrumMidiMap = {
  kick: [36, 35, 33],
  snare: [38, 40, 37, 31], // 38 Head, 40 Rimshot, 37 Cross-stick
  hihat_closed: [42, 44, 22], // 42 Closed Bow, 44 Foot Chick, 22 Closed Edge
  hihat_open: [46, 26], // 46 Open Bow, 26 Open Edge
  tom_high: [48, 50],
  tom_mid: [45, 47],
  tom_floor: [43, 41, 58],
  crash: [49, 57, 55, 52],
  ride: [51, 53, 59], // 51 Bow, 53 Bell, 59 Edge
};

const NOTE_NAMES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const NOTE_NAMES_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const DIATONIC_OFFSET_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const DIATONIC_OFFSET_FLAT = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
const IS_BLACK_IN_OCTAVE = [false, true, false, true, false, false, true, false, true, false, true, false];

export function midiToNoteName(midi: number, preferFlats = false): string {
  const octave = Math.floor(midi / 12) - 1;
  const pc = ((midi % 12) + 12) % 12;
  const note = preferFlats ? NOTE_NAMES_FLAT[pc] : NOTE_NAMES_SHARP[pc];
  return `${note}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  return IS_BLACK_IN_OCTAVE[((midi % 12) + 12) % 12];
}

/**
 * Returns diatonic step relative to Middle C (C4 = MIDI 60 => step 0, D4 => 1, E4 => 2...)
 * Ideal for crisp musical staff engraving on Treble and Bass clefs with sharps or flats.
 */
export function midiToDiatonicStepFromC4(
  midi: number,
  preferFlats = false,
): { step: number; accidental: 'sharp' | 'flat' | null } {
  const octaveFromC4 = Math.floor(midi / 12) - 5;
  const pitchClass = ((midi % 12) + 12) % 12;
  const offsets = preferFlats ? DIATONIC_OFFSET_FLAT : DIATONIC_OFFSET_SHARP;
  const step = octaveFromC4 * 7 + offsets[pitchClass];
  return {
    step,
    accidental: IS_BLACK_IN_OCTAVE[pitchClass] ? (preferFlats ? 'flat' : 'sharp') : null,
  };
}

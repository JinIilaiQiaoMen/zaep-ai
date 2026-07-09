export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export type NoteName = string;

export type Accidental = 'sharp' | 'flat' | 'natural';

export interface Note {
  name: NoteName;
  octave: number;
  duration: number;
  velocity: number;
  startTime?: number;
}

export type ScaleType =
  | 'major'
  | 'natural_minor'
  | 'harmonic_minor'
  | 'melodic_minor'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian'
  | 'pentatonic_major'
  | 'pentatonic_minor'
  | 'blues';

export const SCALE_INTERVALS: Record<ScaleType, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  natural_minor: [0, 2, 3, 5, 7, 8, 10],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
  melodic_minor: [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  pentatonic_major: [0, 2, 4, 7, 9],
  pentatonic_minor: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
};

export type PentatonicMode = 'gong' | 'shang' | 'jiao' | 'zhi' | 'yu';

export type PentatonicCode = 'WG' | 'WS' | 'WJ' | 'WZ' | 'WY';

export interface PentatonicScale {
  mode: PentatonicMode;
  code: PentatonicCode;
  name: string;
  intervals: number[];
}

export const PENTATONIC_SCALES: Record<PentatonicMode, PentatonicScale> = {
  gong: {
    mode: 'gong',
    code: 'WG',
    name: '宫调',
    intervals: [0, 2, 4, 7, 9],
  },
  shang: {
    mode: 'shang',
    code: 'WS',
    name: '商调',
    intervals: [0, 2, 5, 7, 10],
  },
  jiao: {
    mode: 'jiao',
    code: 'WJ',
    name: '角调',
    intervals: [0, 3, 5, 8, 10],
  },
  zhi: {
    mode: 'zhi',
    code: 'WZ',
    name: '徵调',
    intervals: [0, 2, 4, 6, 9],
  },
  yu: {
    mode: 'yu',
    code: 'WY',
    name: '羽调',
    intervals: [0, 3, 5, 7, 10],
  },
};

export const CHINESE_NOTE_NAMES = ['宫', '商', '角', '徵', '羽'];

export type ChordType =
  | 'maj'
  | 'min'
  | 'dim'
  | 'aug'
  | 'maj7'
  | 'min7'
  | 'dom7'
  | 'dim7'
  | 'm7b5'
  | 'maj9'
  | 'min9'
  | 'dom9'
  | 'sus2'
  | 'sus4'
  | 'add9';

export const CHORD_INTERVALS: Record<ChordType, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  maj9: [0, 4, 7, 11, 14],
  min9: [0, 3, 7, 10, 14],
  dom9: [0, 4, 7, 10, 14],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 4, 7, 14],
};

export interface Chord {
  root: NoteName;
  type: ChordType;
  inversion?: number;
  duration: number;
  bassOctave?: number;
}

export type TimeSignature = {
  beats: number;
  beatUnit: number;
};

export const COMMON_TIME_SIGNATURES: TimeSignature[] = [
  { beats: 4, beatUnit: 4 },
  { beats: 3, beatUnit: 4 },
  { beats: 6, beatUnit: 8 },
  { beats: 2, beatUnit: 4 },
  { beats: 5, beatUnit: 4 },
  { beats: 7, beatUnit: 8 },
];

export type DynamicMarking =
  | 'ppp'
  | 'pp'
  | 'p'
  | 'mp'
  | 'mf'
  | 'f'
  | 'ff'
  | 'fff'
  | 'sfz'
  | 'fp'
  | 'cresc'
  | 'decresc';

export const DYNAMIC_VELOCITY_MAP: Record<DynamicMarking, number> = {
  ppp: 20,
  pp: 35,
  p: 50,
  mp: 65,
  mf: 75,
  f: 85,
  ff: 100,
  fff: 115,
  sfz: 110,
  fp: 90,
  cresc: 75,
  decresc: 75,
};

export type SectionType =
  | 'intro'
  | 'verse'
  | 'pre_chorus'
  | 'chorus'
  | 'bridge'
  | 'outro'
  | 'solo'
  | 'interlude';

export interface SongSection {
  type: SectionType;
  name: string;
  bars: number;
  bpm: number;
  key: NoteName;
  scale: ScaleType;
  chords: Chord[];
  dynamic: DynamicMarking;
  energy: number;
}

export interface SongForm {
  sections: SongSection[];
  totalBars: number;
  key: NoteName;
  scale: ScaleType;
  timeSignature: TimeSignature;
  baseBpm: number;
}

export function noteToMidi(note: NoteName, octave: number): number {
  const noteIndex = NOTE_NAMES.indexOf(note);
  if (noteIndex === -1) {
    const flatIndex = FLAT_NAMES.indexOf(note);
    if (flatIndex !== -1) {
      return (octave + 1) * 12 + flatIndex;
    }
    return 60;
  }
  return (octave + 1) * 12 + noteIndex;
}

export function midiToNote(midi: number): { name: NoteName; octave: number } {
  const octave = Math.floor(midi / 12) - 1;
  const noteIndex = midi % 12;
  return { name: NOTE_NAMES[noteIndex], octave };
}

export function transposeNote(note: Note, semitones: number): Note {
  const midi = noteToMidi(note.name, note.octave);
  const newMidi = midi + semitones;
  const { name, octave } = midiToNote(newMidi);
  return { ...note, name, octave };
}

export function getScaleNotes(
  root: NoteName,
  scaleType: ScaleType,
  octave: number = 4,
  numOctaves: number = 2
): Note[] {
  const intervals = SCALE_INTERVALS[scaleType];
  const rootMidi = noteToMidi(root, octave);
  const notes: Note[] = [];

  for (let o = 0; o < numOctaves; o++) {
    for (const interval of intervals) {
      const midi = rootMidi + interval + o * 12;
      const { name, octave: noteOctave } = midiToNote(midi);
      notes.push({
        name,
        octave: noteOctave,
        duration: 1,
        velocity: 75,
      });
    }
  }

  return notes;
}

export function getChordNotes(
  chord: Chord,
  octave: number = 4
): Note[] {
  const intervals = CHORD_INTERVALS[chord.type];
  const rootMidi = noteToMidi(chord.root, octave);
  const notes: Note[] = [];

  const inversion = chord.inversion || 0;
  for (let i = 0; i < intervals.length; i++) {
    const idx = (i + inversion) % intervals.length;
    const octaveOffset = i + inversion >= intervals.length ? 12 : 0;
    const midi = rootMidi + intervals[idx] + octaveOffset;
    const { name, octave: noteOctave } = midiToNote(midi);
    notes.push({
      name,
      octave: noteOctave,
      duration: chord.duration,
      velocity: 70,
    });
  }

  return notes;
}

export const COMMON_PROGRESSIONS: Record<string, ChordType[]> = {
  'I-V-vi-IV': ['maj', 'maj', 'min', 'maj'],
  'vi-IV-I-V': ['min', 'maj', 'maj', 'maj'],
  'I-vi-IV-V': ['maj', 'min', 'maj', 'maj'],
  'I-IV-V-I': ['maj', 'maj', 'maj', 'maj'],
  'ii-V-I': ['min', 'maj', 'maj'],
  'I-iii-vi-ii-V-I': ['maj', 'min', 'min', 'min', 'maj', 'maj'],
  'vi-iV-I-V': ['min', 'maj', 'maj', 'maj'],
  'I-bVI-bVII-I': ['maj', 'maj', 'maj', 'maj'],
};

export function getDiatonicChords(key: NoteName, scaleType: ScaleType): Chord[] {
  const scaleNotes = getScaleNotes(key, scaleType, 4, 1);
  const chordTypes: ChordType[] = [];

  switch (scaleType) {
    case 'major':
      chordTypes.push('maj', 'min', 'min', 'maj', 'maj', 'min', 'dim');
      break;
    case 'natural_minor':
    case 'aeolian':
      chordTypes.push('min', 'dim', 'maj', 'min', 'min', 'maj', 'maj');
      break;
    case 'harmonic_minor':
      chordTypes.push('min', 'dim', 'aug', 'min', 'maj', 'maj', 'dim');
      break;
    case 'dorian':
      chordTypes.push('min', 'min', 'maj', 'maj', 'min', 'dim', 'maj');
      break;
    case 'mixolydian':
      chordTypes.push('maj', 'min', 'dim', 'maj', 'min', 'min', 'maj');
      break;
    default:
      chordTypes.push('maj', 'min', 'min', 'maj', 'maj', 'min', 'dim');
  }

  return scaleNotes.map((note, i) => ({
    root: note.name,
    type: chordTypes[i % chordTypes.length],
    duration: 1,
  }));
}

export type RhythmPattern = {
  name: string;
  beats: number[];
  description: string;
};

export const RHYTHM_PATTERNS: RhythmPattern[] = [
  {
    name: 'straight_eighth',
    beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    description: '平直八分音符',
  },
  {
    name: 'syncopated',
    beats: [0, 0.75, 1.5, 2, 2.75, 3.5],
    description: '切分节奏',
  },
  {
    name: 'off_beat',
    beats: [0.5, 1.5, 2.5, 3.5],
    description: '反拍节奏',
  },
  {
    name: 'triplet',
    beats: [0, 0.33, 0.67, 1, 1.33, 1.67, 2, 2.33, 2.67, 3, 3.33, 3.67],
    description: '三连音',
  },
  {
    name: 'dotted_rhythm',
    beats: [0, 0.75, 1.5, 2.25, 3, 3.75],
    description: '附点节奏',
  },
  {
    name: 'half_notes',
    beats: [0, 2],
    description: '二分音符长音',
  },
  {
    name: 'quarter_notes',
    beats: [0, 1, 2, 3],
    description: '四分音符',
  },
  {
    name: 'sixteenth_notes',
    beats: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75],
    description: '十六分音符快速',
  },
];

export type DrumPattern = {
  name: string;
  kick: number[];
  snare: number[];
  hihat: number[];
  description: string;
};

export const DRUM_PATTERNS: DrumPattern[] = [
  {
    name: 'basic_rock',
    kick: [0, 2],
    snare: [1, 3],
    hihat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    description: '基础摇滚鼓点',
  },
  {
    name: 'four_on_floor',
    kick: [0, 1, 2, 3],
    snare: [1, 3],
    hihat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    description: '四四拍电子鼓点',
  },
  {
    name: 'shuffle',
    kick: [0, 2],
    snare: [1, 3],
    hihat: [0, 0.67, 1.33, 2, 2.67, 3.33],
    description: '摇摆节奏',
  },
  {
    name: 'syncopated_funk',
    kick: [0, 0.75, 2, 2.5],
    snare: [1, 3],
    hihat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    description: '放克切分鼓点',
  },
  {
    name: 'ballad',
    kick: [0, 3],
    snare: [1, 2.5],
    hihat: [0, 1, 2, 3],
    description: '抒情慢歌鼓点',
  },
  {
    name: 'breakbeat',
    kick: [0, 1.5, 2.5],
    snare: [1, 3],
    hihat: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75],
    description: '碎拍节奏',
  },
];

export type InstrumentType =
  | 'piano'
  | 'acoustic_guitar'
  | 'electric_guitar'
  | 'bass'
  | 'drums'
  | 'strings'
  | 'synth_pad'
  | 'synth_lead'
  | 'brass'
  | 'woodwind'
  | 'percussion'
  | 'vocals';

export interface InstrumentTrack {
  name: string;
  instrument: InstrumentType;
  notes: Note[];
  volume: number;
  pan: number;
  muted: boolean;
}

export type ArrangementLayer =
  | 'foundation'
  | 'rhythm'
  | 'harmony'
  | 'melody'
  | 'ornament'
  | 'fx';

export interface ArrangementSection {
  sectionType: SectionType;
  layers: ArrangementLayer[];
  instruments: InstrumentType[];
  energyLevel: number;
  dynamic: DynamicMarking;
}

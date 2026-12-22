export type PentatonicMode = 'gong' | 'shang' | 'jiao' | 'zhi' | 'yu';

export type PentatonicCode = 'WG' | 'WS' | 'WJ' | 'WZ' | 'WY';

export interface PentatonicScale {
  mode: PentatonicMode;
  code: PentatonicCode;
  name: string;
  intervals: number[];
  relativeMode: PentatonicMode;
  relativeRoot: number;
}

export const PENTATONIC_SCALES: Record<PentatonicMode, PentatonicScale> = {
  gong: {
    mode: 'gong',
    code: 'WG',
    name: '宫调',
    intervals: [0, 2, 4, 7, 9],
    relativeMode: 'gong',
    relativeRoot: 0,
  },
  shang: {
    mode: 'shang',
    code: 'WS',
    name: '商调',
    intervals: [0, 2, 5, 7, 10],
    relativeMode: 'gong',
    relativeRoot: 2,
  },
  jiao: {
    mode: 'jiao',
    code: 'WJ',
    name: '角调',
    intervals: [0, 3, 5, 8, 10],
    relativeMode: 'gong',
    relativeRoot: 4,
  },
  zhi: {
    mode: 'zhi',
    code: 'WZ',
    name: '徵调',
    intervals: [0, 2, 4, 6, 9],
    relativeMode: 'gong',
    relativeRoot: 7,
  },
  yu: {
    mode: 'yu',
    code: 'WY',
    name: '羽调',
    intervals: [0, 3, 5, 7, 10],
    relativeMode: 'gong',
    relativeRoot: 9,
  },
};

export const MODE_CODE_MAP: Record<PentatonicCode, PentatonicMode> = {
  'WG': 'gong',
  'WS': 'shang',
  'WJ': 'jiao',
  'WZ': 'zhi',
  'WY': 'yu',
};

export const CHINESE_NOTE_NAMES = ['宫', '商', '角', '徵', '羽'];

export const BASE_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function getPentatonicScale(rootNote: string, mode: PentatonicMode): string[] {
  const rootIndex = BASE_NOTES.indexOf(rootNote);
  if (rootIndex === -1) throw new Error(`Invalid root note: ${rootNote}`);
  
  const scale = PENTATONIC_SCALES[mode];
  const notes: string[] = [];
  
  for (let octave = 3; octave <= 6; octave++) {
    for (const interval of scale.intervals) {
      const noteIndex = (rootIndex + interval) % 12;
      notes.push(BASE_NOTES[noteIndex] + octave);
    }
  }
  
  return notes;
}

export function getPentatonicChords(rootNote: string, mode: PentatonicMode): string[][] {
  const scale = getPentatonicScale(rootNote, mode);
  const chords: string[][] = [];
  
  for (let i = 0; i < 5; i++) {
    const chord: string[] = [];
    chord.push(scale[i]);
    chord.push(scale[i + 2]);
    chord.push(scale[i + 4]);
    chords.push(chord);
  }
  
  return chords;
}

export function getPentatonicChordNames(rootNote: string, mode: PentatonicMode): string[] {
  const scale = PENTATONIC_SCALES[mode];
  const rootIndex = BASE_NOTES.indexOf(rootNote);
  
  const chordNames: string[] = [];
  const chineseNames = ['宫', '商', '角', '徵', '羽'];
  
  for (let i = 0; i < 5; i++) {
    const noteIndex = (rootIndex + scale.intervals[i]) % 12;
    const noteName = BASE_NOTES[noteIndex];
    const chineseName = chineseNames[i];
    chordNames.push(`${noteName}${chineseName}`);
  }
  
  return chordNames;
}

export function transposePentatonic(
  scale: string[],
  semitones: number
): string[] {
  return scale.map(note => {
    const match = note.match(/([A-G][#b]?)(\d+)/);
    if (!match) return note;
    
    const noteName = match[1];
    const octave = parseInt(match[2]);
    const currentIndex = BASE_NOTES.indexOf(noteName);
    
    let newIndex = (currentIndex + semitones) % 12;
    let newOctave = octave;
    
    if (newIndex < 0) {
      newIndex += 12;
      newOctave--;
    } else if (newIndex >= 12) {
      newIndex -= 12;
      newOctave++;
    }
    
    return BASE_NOTES[newIndex] + newOctave;
  });
}

export function modeToIntervals(mode: PentatonicMode): number[] {
  return PENTATONIC_SCALES[mode].intervals;
}

export function codeToMode(code: PentatonicCode): PentatonicMode {
  return MODE_CODE_MAP[code];
}

export function modeToCode(mode: PentatonicMode): PentatonicCode {
  return PENTATONIC_SCALES[mode].code;
}

export function getModeName(mode: PentatonicMode): string {
  return PENTATONIC_SCALES[mode].name;
}

export function generatePentatonicProgression(
  rootNote: string,
  mode: PentatonicMode,
  length: number = 4
): string[] {
  const chords = getPentatonicChordNames(rootNote, mode);
  
  const progressions: Record<PentatonicMode, string[][]> = {
    gong: [
      [chords[0], chords[3], chords[2], chords[1]],
      [chords[0], chords[1], chords[3], chords[0]],
      [chords[0], chords[3], chords[0], chords[3]],
    ],
    shang: [
      [chords[0], chords[2], chords[3], chords[4]],
      [chords[0], chords[3], chords[4], chords[2]],
    ],
    jiao: [
      [chords[0], chords[2], chords[4], chords[1]],
      [chords[0], chords[4], chords[2], chords[0]],
    ],
    zhi: [
      [chords[0], chords[2], chords[3], chords[4]],
      [chords[0], chords[4], chords[2], chords[3]],
    ],
    yu: [
      [chords[0], chords[2], chords[4], chords[1]],
      [chords[0], chords[3], chords[2], chords[4]],
    ],
  };
  
  const progs = progressions[mode] || progressions.gong;
  return progs[Math.floor(Math.random() * progs.length)];
}

export function isPentatonicNote(note: string, rootNote: string, mode: PentatonicMode): boolean {
  const scale = getPentatonicScale(rootNote, mode);
  const noteName = note.replace(/\d/, '');
  return scale.some(n => n.startsWith(noteName));
}

export function getRelativeMode(rootNote: string, targetMode: PentatonicMode): {
  relativeRoot: string;
  mode: PentatonicMode;
} {
  const scale = PENTATONIC_SCALES[targetMode];
  const rootIndex = BASE_NOTES.indexOf(rootNote);
  const relativeIndex = (rootIndex - scale.relativeRoot + 12) % 12;
  
  return {
    relativeRoot: BASE_NOTES[relativeIndex],
    mode: scale.relativeMode,
  };
}

export function convertWesternToPentatonic(
  westernKey: string,
  westernMode: 'major' | 'minor'
): { rootNote: string; mode: PentatonicMode } {
  const modeMap: Record<string, PentatonicMode> = {
    'C major': 'gong',
    'D major': 'shang',
    'E major': 'jiao',
    'G major': 'zhi',
    'A major': 'yu',
    'A minor': 'gong',
    'B minor': 'shang',
    'C# minor': 'jiao',
    'E minor': 'zhi',
    'F# minor': 'yu',
  };
  
  const key = `${westernKey} ${westernMode}`;
  const mode = modeMap[key] || 'gong';
  
  return {
    rootNote: westernKey,
    mode,
  };
}
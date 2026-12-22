export type ChineseInstrumentCode = 'GQ' | 'ER' | 'DZ' | 'PP' | 'GQIN' | 'XUN' | 'BZ';

export type ChineseInstrumentName = '古筝' | '二胡' | '竹笛' | '琵琶' | '古琴' | '埙' | '编钟';

export interface ChineseInstrument {
  code: ChineseInstrumentCode;
  name: ChineseInstrumentName;
  category: 'string' | 'wind' | 'percussion';
  pitchRange: [string, string];
  typicalBPM: [number, number];
  timbreParams: {
    attack: number;
    decay: number;
    sustain: number;
    release: number;
    harmonicContent: number[];
    vibratoRate: number;
    vibratoDepth: number;
  };
  techniques: string[];
}

export const CHINESE_INSTRUMENTS: Record<ChineseInstrumentCode, ChineseInstrument> = {
  GQ: {
    code: 'GQ',
    name: '古筝',
    category: 'string',
    pitchRange: ['G2', 'D6'],
    typicalBPM: [60, 120],
    timbreParams: {
      attack: 0.02,
      decay: 0.8,
      sustain: 0.3,
      release: 1.5,
      harmonicContent: [1, 0.6, 0.4, 0.3, 0.2, 0.15, 0.1, 0.08],
      vibratoRate: 5,
      vibratoDepth: 0.02,
    },
    techniques: ['滑音', '颤音', '揉弦', '泛音', '花指'],
  },
  ER: {
    code: 'ER',
    name: '二胡',
    category: 'string',
    pitchRange: ['D4', 'A6'],
    typicalBPM: [50, 100],
    timbreParams: {
      attack: 0.1,
      decay: 1.2,
      sustain: 0.5,
      release: 2.0,
      harmonicContent: [1, 0.7, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15],
      vibratoRate: 4,
      vibratoDepth: 0.04,
    },
    techniques: ['滑音', '颤音', '揉弦', '换把', '抛弓'],
  },
  DZ: {
    code: 'DZ',
    name: '竹笛',
    category: 'wind',
    pitchRange: ['D4', 'A6'],
    typicalBPM: [60, 140],
    timbreParams: {
      attack: 0.05,
      decay: 0.6,
      sustain: 0.4,
      release: 0.8,
      harmonicContent: [1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1],
      vibratoRate: 6,
      vibratoDepth: 0.03,
    },
    techniques: ['吐音', '滑音', '颤音', '花腔', '循环换气'],
  },
  PP: {
    code: 'PP',
    name: '琵琶',
    category: 'string',
    pitchRange: ['A2', 'E6'],
    typicalBPM: [60, 160],
    timbreParams: {
      attack: 0.01,
      decay: 0.5,
      sustain: 0.2,
      release: 0.6,
      harmonicContent: [1, 0.5, 0.3, 0.2, 0.15, 0.1, 0.08, 0.05],
      vibratoRate: 5,
      vibratoDepth: 0.02,
    },
    techniques: ['弹', '挑', '滚', '轮', '滑音', '泛音'],
  },
  GQIN: {
    code: 'GQIN',
    name: '古琴',
    category: 'string',
    pitchRange: ['C3', 'D7'],
    typicalBPM: [40, 80],
    timbreParams: {
      attack: 0.08,
      decay: 2.0,
      sustain: 0.6,
      release: 3.0,
      harmonicContent: [1, 0.4, 0.3, 0.2, 0.15, 0.1, 0.08, 0.06],
      vibratoRate: 3,
      vibratoDepth: 0.01,
    },
    techniques: ['泛音', '按音', '散音', '滑音', '揉弦'],
  },
  XUN: {
    code: 'XUN',
    name: '埙',
    category: 'wind',
    pitchRange: ['F3', 'D5'],
    typicalBPM: [40, 80],
    timbreParams: {
      attack: 0.15,
      decay: 1.5,
      sustain: 0.5,
      release: 1.8,
      harmonicContent: [1, 0.7, 0.5, 0.4, 0.3, 0.2, 0.15, 0.1],
      vibratoRate: 2,
      vibratoDepth: 0.02,
    },
    techniques: ['滑音', '颤音', '气震音'],
  },
  BZ: {
    code: 'BZ',
    name: '编钟',
    category: 'percussion',
    pitchRange: ['C3', 'D6'],
    typicalBPM: [40, 80],
    timbreParams: {
      attack: 0.01,
      decay: 2.5,
      sustain: 0.4,
      release: 2.0,
      harmonicContent: [1, 0.6, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15],
      vibratoRate: 0,
      vibratoDepth: 0,
    },
    techniques: ['敲击', '连奏'],
  },
};

export const INSTRUMENT_CODE_MAP: Record<ChineseInstrumentName, ChineseInstrumentCode> = {
  '古筝': 'GQ',
  '二胡': 'ER',
  '竹笛': 'DZ',
  '琵琶': 'PP',
  '古琴': 'GQIN',
  '埙': 'XUN',
  '编钟': 'BZ',
};

export function getInstrumentByCode(code: ChineseInstrumentCode): ChineseInstrument {
  return CHINESE_INSTRUMENTS[code];
}

export function getInstrumentByName(name: ChineseInstrumentName): ChineseInstrument {
  return CHINESE_INSTRUMENTS[INSTRUMENT_CODE_MAP[name]];
}

export function getInstrumentCode(name: ChineseInstrumentName): ChineseInstrumentCode {
  return INSTRUMENT_CODE_MAP[name];
}

export function getInstrumentName(code: ChineseInstrumentCode): ChineseInstrumentName {
  return CHINESE_INSTRUMENTS[code].name;
}

export function getInstrumentsByCategory(category: 'string' | 'wind' | 'percussion'): ChineseInstrument[] {
  return Object.values(CHINESE_INSTRUMENTS).filter(inst => inst.category === category);
}

export function getCompatibleInstruments(leadInstrument: ChineseInstrumentCode): ChineseInstrumentCode[] {
  const compatibleMap: Record<ChineseInstrumentCode, ChineseInstrumentCode[]> = {
    GQ: ['ER', 'DZ', 'GQIN', 'XUN'],
    ER: ['GQ', 'DZ', 'PP', 'XUN'],
    DZ: ['GQ', 'ER', 'PP', 'GQIN'],
    PP: ['GQ', 'ER', 'DZ', 'BZ'],
    GQIN: ['DZ', 'XUN', 'BZ'],
    XUN: ['GQIN', 'ER', 'GQ'],
    BZ: ['GQ', 'PP', 'GQIN'],
  };
  
  return compatibleMap[leadInstrument] || [];
}

export function generateInstrumentPreset(
  leadInstrument: ChineseInstrumentCode,
  style: string
): {
  lead: ChineseInstrumentCode;
  accompaniment: ChineseInstrumentCode[];
  arrangement: string;
} {
  const presets: Record<string, Partial<Record<ChineseInstrumentCode, {
    accompaniment: ChineseInstrumentCode[];
    arrangement: string;
  }>>> = {
    '江南婉约': {
      GQ: { accompaniment: ['DZ'], arrangement: '古筝主奏+竹笛呼应' },
      ER: { accompaniment: ['GQ'], arrangement: '二胡主奏+古筝伴奏' },
      DZ: { accompaniment: ['GQ'], arrangement: '竹笛主奏+古筝伴奏' },
    },
    '宫廷大气': {
      GQ: { accompaniment: ['BZ', 'ER'], arrangement: '古筝主奏+编钟铺底+二胡副旋律' },
      BZ: { accompaniment: ['GQ', 'DZ'], arrangement: '编钟主奏+古筝+竹笛' },
    },
    '江湖豪迈': {
      DZ: { accompaniment: ['ER', 'PP'], arrangement: '竹笛主奏+二胡+琵琶' },
      ER: { accompaniment: ['DZ'], arrangement: '二胡主奏+竹笛' },
    },
    '禅意清冷': {
      GQIN: { accompaniment: ['XUN'], arrangement: '古琴主奏+埙呼应' },
      XUN: { accompaniment: ['GQIN'], arrangement: '埙主奏+古琴伴奏' },
      GQ: { accompaniment: [], arrangement: '古筝独奏' },
    },
    '民俗欢快': {
      PP: { accompaniment: ['DZ', 'GQ'], arrangement: '琵琶主奏+竹笛+古筝' },
      DZ: { accompaniment: ['PP'], arrangement: '竹笛主奏+琵琶' },
    },
    '悲凉抒情': {
      ER: { accompaniment: ['XUN'], arrangement: '二胡主奏+埙伴奏' },
      XUN: { accompaniment: ['ER'], arrangement: '埙主奏+二胡' },
    },
  };
  
  const stylePresets = presets[style] || presets['江南婉约'];
  const preset = stylePresets[leadInstrument] || stylePresets['GQ'];
  
  return {
    lead: leadInstrument,
    accompaniment: preset?.accompaniment ?? [],
    arrangement: preset?.arrangement ?? '',
  };
}

export function calculateInstrumentBalance(
  instruments: ChineseInstrumentCode[]
): Partial<Record<ChineseInstrumentCode, number>> {
  const balance: Partial<Record<ChineseInstrumentCode, number>> = {};
  
  instruments.forEach((inst, index) => {
    if (index === 0) {
      balance[inst] = 0.8;
    } else {
      balance[inst] = 0.6 / (instruments.length - 1);
    }
  });
  
  return balance;
}

export function validateInstrumentRange(
  note: string,
  instrument: ChineseInstrumentCode
): boolean {
  const inst = CHINESE_INSTRUMENTS[instrument];
  const [low, high] = inst.pitchRange;
  
  const noteMatch = note.match(/([A-G][#b]?)(\d+)/);
  if (!noteMatch) return false;
  
  const noteName = noteMatch[1];
  const octave = parseInt(noteMatch[2]);
  
  const lowMatch = low.match(/([A-G][#b]?)(\d+)/);
  const highMatch = high.match(/([A-G][#b]?)(\d+)/);
  
  if (!lowMatch || !highMatch) return false;
  
  const noteOrder = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const noteIndex = noteOrder.indexOf(noteName);
  const lowIndex = noteOrder.indexOf(lowMatch[1]);
  const highIndex = noteOrder.indexOf(highMatch[1]);
  const lowOctave = parseInt(lowMatch[2]);
  const highOctave = parseInt(highMatch[2]);
  
  const noteValue = octave * 12 + noteIndex;
  const lowValue = lowOctave * 12 + lowIndex;
  const highValue = highOctave * 12 + highIndex;
  
  return noteValue >= lowValue && noteValue <= highValue;
}

export function getInstrumentTimbre(
  instrument: ChineseInstrumentCode,
  note: string,
  velocity: number = 0.8
): {
  frequencies: number[];
  amplitudes: number[];
  envelope: { attack: number; decay: number; sustain: number; release: number };
  vibrato: { rate: number; depth: number };
} {
  const inst = CHINESE_INSTRUMENTS[instrument];
  const noteMatch = note.match(/([A-G][#b]?)(\d+)/);
  
  if (!noteMatch) {
    throw new Error(`Invalid note: ${note}`);
  }
  
  const noteName = noteMatch[1];
  const octave = parseInt(noteMatch[2]);
  
  const noteFrequencies: Record<string, number> = {
    'C': 261.63, 'C#': 277.18, 'D': 293.66, 'D#': 311.13,
    'E': 329.63, 'F': 349.23, 'F#': 369.99, 'G': 392.00,
    'G#': 415.30, 'A': 440.00, 'A#': 466.16, 'B': 493.88,
  };
  
  const baseFreq = noteFrequencies[noteName] * Math.pow(2, octave - 4);
  const frequencies: number[] = [];
  const amplitudes: number[] = [];
  
  inst.timbreParams.harmonicContent.forEach((amp, i) => {
    frequencies.push(baseFreq * (i + 1));
    amplitudes.push(amp * velocity);
  });
  
  return {
    frequencies,
    amplitudes,
    envelope: {
      attack: inst.timbreParams.attack,
      decay: inst.timbreParams.decay,
      sustain: inst.timbreParams.sustain,
      release: inst.timbreParams.release,
    },
    vibrato: {
      rate: inst.timbreParams.vibratoRate,
      depth: inst.timbreParams.vibratoDepth,
    },
  };
}
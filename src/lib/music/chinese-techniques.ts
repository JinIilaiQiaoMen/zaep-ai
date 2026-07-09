export type TechniqueCode = 'L' | 'V' | 'RQ' | 'T' | 'HC';

export type TechniqueName = '滑音' | '颤音' | '揉弦' | '吐音' | '花腔';

export interface TechniqueParams {
  duration: number;
  rate?: number;
  depth?: number;
  startPitch?: number;
  endPitch?: number;
  type?: 'up' | 'down' | 'both';
}

export interface ChineseTechnique {
  code: TechniqueCode;
  name: TechniqueName;
  description: string;
  applicableInstruments: string[];
  defaultParams: TechniqueParams;
  effectType: 'pitch' | 'timbre' | 'articulation' | 'expression';
}

export const CHINESE_TECHNIQUES: Record<TechniqueCode, ChineseTechnique> = {
  L: {
    code: 'L',
    name: '滑音',
    description: '音高从一个音平滑过渡到另一个音，是民乐中极具表现力的技法',
    applicableInstruments: ['古筝', '二胡', '竹笛', '琵琶', '古琴', '埙'],
    defaultParams: {
      duration: 0.3,
      startPitch: 0,
      endPitch: 2,
      type: 'up',
    },
    effectType: 'pitch',
  },
  V: {
    code: 'V',
    name: '颤音',
    description: '音高在基准音上下周期性波动，增加音色的表现力和情感',
    applicableInstruments: ['二胡', '竹笛', '古琴', '埙'],
    defaultParams: {
      rate: 5,
      depth: 0.5,
      duration: 1.0,
    },
    effectType: 'pitch',
  },
  RQ: {
    code: 'RQ',
    name: '揉弦',
    description: '通过手指揉动琴弦产生音高和音色的微妙变化，表达细腻情感',
    applicableInstruments: ['二胡', '古筝', '琵琶', '古琴'],
    defaultParams: {
      rate: 4,
      depth: 0.3,
      duration: 1.0,
    },
    effectType: 'timbre',
  },
  T: {
    code: 'T',
    name: '吐音',
    description: '用舌尖快速击打气流，产生短促有力的音头，常用于竹笛和琵琶',
    applicableInstruments: ['竹笛', '琵琶', '埙'],
    defaultParams: {
      duration: 0.1,
    },
    effectType: 'articulation',
  },
  HC: {
    code: 'HC',
    name: '花腔',
    description: '快速的装饰音和音型变化，展现高超的演奏技巧和华丽的音乐效果',
    applicableInstruments: ['竹笛', '琵琶', '古筝'],
    defaultParams: {
      duration: 0.5,
      rate: 12,
    },
    effectType: 'expression',
  },
};

export const TECHNIQUE_CODE_MAP: Record<TechniqueName, TechniqueCode> = {
  '滑音': 'L',
  '颤音': 'V',
  '揉弦': 'RQ',
  '吐音': 'T',
  '花腔': 'HC',
};

export function getTechniqueByCode(code: TechniqueCode): ChineseTechnique {
  return CHINESE_TECHNIQUES[code];
}

export function getTechniqueByName(name: TechniqueName): ChineseTechnique {
  return CHINESE_TECHNIQUES[TECHNIQUE_CODE_MAP[name]];
}

export function getTechniqueCode(name: TechniqueName): TechniqueCode {
  return TECHNIQUE_CODE_MAP[name];
}

export function getTechniqueName(code: TechniqueCode): TechniqueName {
  return CHINESE_TECHNIQUES[code].name;
}

export function getTechniquesForInstrument(instrumentName: string): TechniqueName[] {
  return Object.values(CHINESE_TECHNIQUES)
    .filter(tech => tech.applicableInstruments.includes(instrumentName))
    .map(tech => tech.name);
}

export function applySlide(
  noteFrequency: number,
  params: TechniqueParams
): {
  frequency: (time: number) => number;
  duration: number;
} {
  const { duration, startPitch = 0, endPitch = 2, type = 'up' } = params;
  
  let startFreq = noteFrequency;
  let endFreq = noteFrequency;
  
  if (type === 'up') {
    endFreq = noteFrequency * Math.pow(2, endPitch / 12);
  } else if (type === 'down') {
    startFreq = noteFrequency * Math.pow(2, Math.abs(startPitch) / 12);
  } else {
    startFreq = noteFrequency * Math.pow(2, -startPitch / 12);
    endFreq = noteFrequency * Math.pow(2, endPitch / 12);
  }
  
  return {
    frequency: (time: number) => {
      if (time >= duration) return endFreq;
      const t = time / duration;
      const eased = t * t * (3 - 2 * t);
      return startFreq + (endFreq - startFreq) * eased;
    },
    duration,
  };
}

export function applyVibrato(
  noteFrequency: number,
  params: TechniqueParams
): {
  frequency: (time: number) => number;
  duration: number;
} {
  const { duration = 1.0, rate = 5, depth = 0.5 } = params;
  
  return {
    frequency: (time: number) => {
      if (time >= duration) return noteFrequency;
      const vibrato = Math.sin(2 * Math.PI * rate * time) * (depth / 12);
      return noteFrequency * Math.pow(2, vibrato);
    },
    duration,
  };
}

export function applyRouXian(
  noteFrequency: number,
  params: TechniqueParams
): {
  frequency: (time: number) => number;
  amplitude: (time: number) => number;
  duration: number;
} {
  const { duration = 1.0, rate = 4, depth = 0.3 } = params;
  
  return {
    frequency: (time: number) => {
      if (time >= duration) return noteFrequency;
      const vibrato = Math.sin(2 * Math.PI * rate * time) * (depth / 12);
      const pitchShift = Math.sin(2 * Math.PI * rate * 0.5 * time) * (depth / 24);
      return noteFrequency * Math.pow(2, vibrato + pitchShift);
    },
    amplitude: (time: number) => {
      if (time >= duration) return 1;
      return 1 + Math.sin(2 * Math.PI * rate * time) * 0.1;
    },
    duration,
  };
}

export function applyTuYin(
  noteFrequency: number,
  params: TechniqueParams
): {
  amplitude: (time: number) => number;
  duration: number;
} {
  const { duration = 0.1 } = params;
  
  return {
    amplitude: (time: number) => {
      if (time >= duration) return 0;
      const t = time / duration;
      if (t < 0.1) {
        return (t / 0.1) * 1.5;
      }
      return 1 - (t - 0.1) / 0.9;
    },
    duration,
  };
}

export function applyHuaQiang(
  noteFrequency: number,
  params: TechniqueParams
): {
  frequencies: (time: number) => number[];
  amplitudes: (time: number) => number[];
  duration: number;
} {
  const { duration = 0.5, rate = 12 } = params;
  
  const decorationNotes: number[] = [-2, -1, 0, 1, 2, 0];
  
  return {
    frequencies: (time: number) => {
      if (time >= duration) return [noteFrequency];
      const noteIndex = Math.floor(time * rate / duration * decorationNotes.length) % decorationNotes.length;
      const offset = decorationNotes[noteIndex];
      return [noteFrequency * Math.pow(2, offset / 12)];
    },
    amplitudes: (time: number) => {
      if (time >= duration) return [1];
      const t = time / duration;
      return [0.8 + Math.sin(t * Math.PI) * 0.2];
    },
    duration,
  };
}

export function applyTechnique(
  techniqueCode: TechniqueCode,
  noteFrequency: number,
  params?: Partial<TechniqueParams>
): {
  frequency?: (time: number) => number;
  frequencies?: (time: number) => number[];
  amplitude?: (time: number) => number;
  amplitudes?: (time: number) => number[];
  duration: number;
} {
  const technique = CHINESE_TECHNIQUES[techniqueCode];
  const mergedParams: TechniqueParams = { ...technique.defaultParams, ...params };
  
  switch (techniqueCode) {
    case 'L':
      return applySlide(noteFrequency, mergedParams);
    case 'V':
      return applyVibrato(noteFrequency, mergedParams);
    case 'RQ':
      return applyRouXian(noteFrequency, mergedParams);
    case 'T':
      return applyTuYin(noteFrequency, mergedParams);
    case 'HC':
      return applyHuaQiang(noteFrequency, mergedParams);
    default:
      return { duration: mergedParams.duration };
  }
}

export function parseTechniqueCode(code: string): TechniqueCode {
  const codeMap: Record<string, TechniqueCode> = {
    'L': 'L',
    'V': 'V',
    'RQ': 'RQ',
    'T': 'T',
    'HC': 'HC',
  };
  
  return codeMap[code] || 'L';
}

export function generateTechniquePattern(
  instrument: string,
  style: string,
  duration: number
): TechniqueCode[] {
  const instrumentTechniques: Record<string, TechniqueCode[]> = {
    '古筝': ['L', 'V', 'RQ'],
    '二胡': ['L', 'V', 'RQ'],
    '竹笛': ['T', 'L', 'V', 'HC'],
    '琵琶': ['T', 'L', 'HC'],
    '古琴': ['L', 'V', 'RQ'],
    '埙': ['L', 'V'],
    '编钟': [],
  };
  
  const stylePatterns: Record<string, TechniqueCode[]> = {
    '江南婉约': ['L', 'V'],
    '宫廷大气': ['V', 'RQ'],
    '江湖豪迈': ['T', 'HC', 'L'],
    '禅意清冷': ['L', 'V'],
    '民俗欢快': ['T', 'HC'],
    '悲凉抒情': ['L', 'RQ'],
  };
  
  const availableTechniques = instrumentTechniques[instrument] || [];
  const stylePreferred = stylePatterns[style] || [];
  
  const combined = [...new Set([...availableTechniques, ...stylePreferred])];
  const patterns: TechniqueCode[] = [];
  
  const patternLength = Math.floor(duration / 0.5);
  for (let i = 0; i < patternLength; i++) {
    patterns.push(combined[Math.floor(Math.random() * combined.length)]);
  }
  
  return patterns;
}
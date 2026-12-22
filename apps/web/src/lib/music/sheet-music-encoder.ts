import { PentatonicMode, PentatonicCode, MODE_CODE_MAP, modeToCode } from './pentatonic-scale';
import { ChineseInstrumentCode } from './chinese-instruments';
import { TechniqueCode } from './chinese-techniques';
import { ChineseGenreName } from './chinese-genres';

export type NoteDurationCode = 'W' | 'H' | 'Q' | 'E' | 'S' | 'D' | 'R';

export type SectionTypeCode = 'intro' | 'verse' | 'chorus' | 'bridge' | 'outro' | 'solo' | 'interlude' | 'accompaniment';

export interface EncodedNote {
  note: string;
  octave: number;
  duration: NoteDurationCode;
  dotted: boolean;
  rest: boolean;
  techniques: TechniqueCode[];
}

export interface SheetMusicCode {
  mode: PentatonicCode | string;
  timeSignature: string;
  bpm: number;
  instrument: ChineseInstrumentCode;
  techniques: TechniqueCode[];
  notes: EncodedNote[];
}

export interface DatasetLabel {
  genre: ChineseGenreName;
  instrument: string;
  mode: string;
  techniques: string;
  sectionType: SectionTypeCode;
  rhythmSpeed?: 'slow' | 'medium' | 'fast';
  emotionBase?: 'calm' | 'passionate' | 'gentle';
}

export interface LabeledSheetMusic {
  code: string;
  labels: DatasetLabel;
}

const DURATION_VALUES: Record<NoteDurationCode, number> = {
  W: 4,
  H: 2,
  Q: 1,
  E: 0.5,
  S: 0.25,
  D: 0,
  R: 0,
};

const SECTION_TYPE_NAMES: Record<SectionTypeCode, string> = {
  intro: '前奏',
  verse: '主旋律',
  chorus: '副旋律',
  bridge: '间奏',
  outro: '尾奏',
  solo: '独奏',
  interlude: '间奏',
  accompaniment: '伴奏声部',
};

export function parseNoteCode(noteStr: string): EncodedNote {
  let rest = false;
  let dotted = false;
  const techniques: TechniqueCode[] = [];

  if (noteStr.startsWith('R')) {
    rest = true;
    const durationMatch = noteStr.match(/R([WHQES])/);
    const duration = (durationMatch?.[1] as NoteDurationCode) || 'Q';
    return { note: 'R', octave: 0, duration, dotted: false, rest: true, techniques: [] };
  }

  const noteMatch = noteStr.match(/^([A-G][#b]?)(\d+)([WHQES])(D?)((?:L|V|RQ|T|HC)*):?/);
  if (!noteMatch) {
    return { note: 'C', octave: 4, duration: 'Q', dotted: false, rest: false, techniques: [] };
  }

  const note = noteMatch[1];
  const octave = parseInt(noteMatch[2]);
  const duration = noteMatch[3] as NoteDurationCode;
  dotted = noteMatch[4] === 'D';

  const techStr = noteMatch[5] || '';
  const techniquePatterns = ['HC', 'RQ', 'L', 'V', 'T'];
  let remaining = techStr;
  for (const tech of techniquePatterns) {
    while (remaining.includes(tech)) {
      techniques.push(tech as TechniqueCode);
      remaining = remaining.replace(tech, '');
    }
  }

  return { note, octave, duration, dotted, rest, techniques };
}

export function encodeNote(note: EncodedNote): string {
  if (note.rest) {
    return `R${note.duration}`;
  }

  const techStr = note.techniques.join('');
  const dotStr = note.dotted ? 'D' : '';
  return `${note.note}${note.octave}${note.duration}${dotStr}${techStr}`;
}

export function parseSheetMusicCode(code: string): SheetMusicCode {
  const parts = code.split('|');
  if (parts.length < 6) {
    throw new Error(`Invalid sheet music code format: ${code}`);
  }

  const [mode, timeSignature, bpmStr, instrument, techniquesStr, notesStr] = parts;

  const bpm = parseInt(bpmStr);
  const techniques: TechniqueCode[] = [];
  const techniquePatterns = ['HC', 'RQ', 'L', 'V', 'T'];
  let remaining = techniquesStr;
  for (const tech of techniquePatterns) {
    while (remaining.includes(tech)) {
      techniques.push(tech as TechniqueCode);
      remaining = remaining.replace(tech, '');
    }
  }

  const noteStrings = notesStr.split(',');
  const notes = noteStrings.map(ns => parseNoteCode(ns.trim()));

  return {
    mode: mode as PentatonicCode,
    timeSignature,
    bpm,
    instrument: instrument as ChineseInstrumentCode,
    techniques,
    notes,
  };
}

export function encodeSheetMusic(sheet: SheetMusicCode): string {
  const notesStr = sheet.notes.map(n => encodeNote(n)).join(',');
  const techniquesStr = sheet.techniques.join('');
  return `${sheet.mode}|${sheet.timeSignature}|${sheet.bpm}|${sheet.instrument}|${techniquesStr}|${notesStr}`;
}

export function parseLabeledCode(labeledStr: string): LabeledSheetMusic {
  const separator = '=====';
  const parts = labeledStr.split(separator);
  if (parts.length < 2) {
    throw new Error('Invalid labeled sheet music format');
  }

  const code = parts[0].trim();
  const labelPart = parts[1].trim().replace(/【|】/g, '');
  const labelParts = labelPart.split(/[，,]/).map(s => s.trim());

  const labels: Partial<DatasetLabel> = {};

  const genreNames: ChineseGenreName[] = ['江南婉约', '宫廷大气', '江湖豪迈', '禅意清冷', '民俗欢快', '悲凉抒情'];
  for (const part of labelParts) {
    if (genreNames.includes(part as ChineseGenreName)) {
      labels.genre = part as ChineseGenreName;
    } else if (part.includes('调')) {
      labels.mode = part;
    } else if (part.includes('滑音') || part.includes('颤音') || part.includes('揉弦') || part.includes('吐音') || part.includes('多技法') || part.includes('花腔')) {
      labels.techniques = part;
    } else if (part.includes('前奏') || part.includes('主旋律') || part.includes('间奏') || part.includes('副旋律') || part.includes('尾奏') || part.includes('伴奏')) {
      labels.sectionType = mapSectionType(part);
    } else if (part.includes('慢速') || part.includes('中速') || part.includes('快速')) {
      labels.rhythmSpeed = mapRhythmSpeed(part);
    } else if (part.includes('沉静') || part.includes('激昂') || part.includes('柔和')) {
      labels.emotionBase = mapEmotion(part);
    } else {
      labels.instrument = part;
    }
  }

  return {
    code,
    labels: labels as DatasetLabel,
  };
}

function mapSectionType(sectionName: string): SectionTypeCode {
  const map: Record<string, SectionTypeCode> = {
    '前奏': 'intro',
    '主旋律': 'verse',
    '间奏': 'bridge',
    '副旋律': 'chorus',
    '尾奏': 'outro',
    '伴奏声部': 'accompaniment',
  };
  return map[sectionName] || 'verse';
}

function mapRhythmSpeed(speed: string): 'slow' | 'medium' | 'fast' {
  if (speed.includes('慢')) return 'slow';
  if (speed.includes('快')) return 'fast';
  return 'medium';
}

function mapEmotion(emotion: string): 'calm' | 'passionate' | 'gentle' {
  if (emotion.includes('沉静')) return 'calm';
  if (emotion.includes('激昂')) return 'passionate';
  return 'gentle';
}

export function encodeLabeledSheetMusic(labeled: LabeledSheetMusic): string {
  const { code, labels } = labeled;
  const labelParts: string[] = [];

  if (labels.genre) labelParts.push(labels.genre);
  if (labels.instrument) labelParts.push(labels.instrument);
  if (labels.mode) labelParts.push(labels.mode);
  if (labels.techniques) labelParts.push(labels.techniques);
  if (labels.sectionType) labelParts.push(SECTION_TYPE_NAMES[labels.sectionType]);

  return `${code}=====【${labelParts.join('，')}】`;
}

export function generateAutoLabels(code: string): Partial<DatasetLabel> {
  try {
    const sheet = parseSheetMusicCode(code);
    const labels: Partial<DatasetLabel> = {};

    const pentatonicNames: Record<string, string> = {
      'WG': '五声宫调',
      'WS': '五声商调',
      'WJ': '五角调',
      'WZ': '五声徵调',
      'WY': '五声羽调',
    };
    labels.mode = pentatonicNames[sheet.mode] || sheet.mode;

    const instrumentNames: Record<string, string> = {
      'GQ': '古筝',
      'ER': '二胡',
      'DZ': '竹笛',
      'PP': '琵琶',
      'GQIN': '古琴',
      'XUN': '埙',
      'BZ': '编钟',
    };
    labels.instrument = instrumentNames[sheet.instrument] || sheet.instrument;

    const techniqueNames: Record<string, string> = {
      'L': '滑音',
      'V': '颤音',
      'RQ': '揉弦',
      'T': '吐音',
      'HC': '花腔',
    };
    if (sheet.techniques.length > 0) {
      const techNames = sheet.techniques.map(t => techniqueNames[t] || t);
      labels.techniques = techNames.length > 1 ? '多技法混合' : techNames[0];
    } else {
      labels.techniques = '无特殊技法';
    }

    return labels;
  } catch {
    return {};
  }
}

export function validateSheetMusicCode(code: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  try {
    const parts = code.split('|');
    if (parts.length < 6) {
      errors.push('编码字段不足，需要至少6个字段');
      return { valid: false, errors };
    }

    const [mode, timeSignature, bpmStr, instrument, , notesStr] = parts;

    const validModes = ['WG', 'WS', 'WJ', 'WZ', 'WY'];
    if (!validModes.includes(mode) && !mode.startsWith('1=')) {
      errors.push(`无效的调式编码: ${mode}`);
    }

    if (!/^\d+\/\d+$/.test(timeSignature)) {
      errors.push(`无效的节拍格式: ${timeSignature}`);
    }

    const bpm = parseInt(bpmStr);
    if (isNaN(bpm) || bpm < 20 || bpm > 300) {
      errors.push(`无效的BPM值: ${bpmStr}`);
    }

    const validInstruments = ['GQ', 'ER', 'DZ', 'PP', 'GQIN', 'XUN', 'BZ'];
    if (!validInstruments.includes(instrument)) {
      errors.push(`无效的乐器编码: ${instrument}`);
    }

    if (!notesStr || notesStr.trim().length === 0) {
      errors.push('音符序列为空');
    }

    try {
      const notes = notesStr.split(',');
      notes.forEach((noteStr, i) => {
        try {
          parseNoteCode(noteStr.trim());
        } catch {
          errors.push(`第${i + 1}个音符格式错误: ${noteStr}`);
        }
      });
    } catch {
      errors.push('音符序列解析失败');
    }

    return { valid: errors.length === 0, errors };
  } catch (e) {
    errors.push(`编码解析失败: ${e}`);
    return { valid: false, errors };
  }
}

export function generateMelodyFromCode(
  code: string
): { notes: { pitch: string; duration: number; velocity: number }[]; totalDuration: number } {
  const sheet = parseSheetMusicCode(code);
  const result: { pitch: string; duration: number; velocity: number }[] = [];
  let totalDuration = 0;

  for (const note of sheet.notes) {
    if (note.rest) {
      totalDuration += DURATION_VALUES[note.duration];
      continue;
    }

    let duration = DURATION_VALUES[note.duration];
    if (note.dotted) {
      duration *= 1.5;
    }

    result.push({
      pitch: `${note.note}${note.octave}`,
      duration,
      velocity: 80 + Math.floor(Math.random() * 20),
    });

    totalDuration += duration;
  }

  return { notes: result, totalDuration };
}

export interface DatasetStats {
  total: number;
  byGenre: Record<string, number>;
  byInstrument: Record<string, number>;
  byMode: Record<string, number>;
  bySectionType: Record<string, number>;
  averageBPM: number;
  averageNoteCount: number;
}

export function calculateDatasetStats(dataset: LabeledSheetMusic[]): DatasetStats {
  const stats: DatasetStats = {
    total: dataset.length,
    byGenre: {},
    byInstrument: {},
    byMode: {},
    bySectionType: {},
    averageBPM: 0,
    averageNoteCount: 0,
  };

  let totalBPM = 0;
  let totalNotes = 0;

  for (const item of dataset) {
    const { labels } = item;

    if (labels.genre) {
      stats.byGenre[labels.genre] = (stats.byGenre[labels.genre] || 0) + 1;
    }
    if (labels.instrument) {
      stats.byInstrument[labels.instrument] = (stats.byInstrument[labels.instrument] || 0) + 1;
    }
    if (labels.mode) {
      stats.byMode[labels.mode] = (stats.byMode[labels.mode] || 0) + 1;
    }
    if (labels.sectionType) {
      stats.bySectionType[labels.sectionType] = (stats.bySectionType[labels.sectionType] || 0) + 1;
    }

    try {
      const sheet = parseSheetMusicCode(item.code);
      totalBPM += sheet.bpm;
      totalNotes += sheet.notes.length;
    } catch {
    }
  }

  stats.averageBPM = dataset.length > 0 ? Math.round(totalBPM / dataset.length) : 0;
  stats.averageNoteCount = dataset.length > 0 ? Math.round(totalNotes / dataset.length) : 0;

  return stats;
}

export function splitDataset(
  dataset: LabeledSheetMusic[],
  trainRatio: number = 0.8,
  valRatio: number = 0.1
): { train: LabeledSheetMusic[]; val: LabeledSheetMusic[]; test: LabeledSheetMusic[] } {
  const shuffled = [...dataset].sort(() => Math.random() - 0.5);

  const trainEnd = Math.floor(shuffled.length * trainRatio);
  const valEnd = trainEnd + Math.floor(shuffled.length * valRatio);

  return {
    train: shuffled.slice(0, trainEnd),
    val: shuffled.slice(trainEnd, valEnd),
    test: shuffled.slice(valEnd),
  };
}

export function generateSampleCode(
  mode: PentatonicMode = 'gong',
  instrument: ChineseInstrumentCode = 'GQ',
  bpm: number = 65,
  technique?: TechniqueCode
): string {
  const modeCode = modeToCode(mode);
  const techCode = technique || 'L';

  const noteTemplates = [
    ['C4', 'D4', 'G4', 'A4'],
    ['G4', 'A4', 'C5', 'D5'],
    ['D4', 'E4', 'A4', 'B4'],
    ['A4', 'B4', 'D5', 'E5'],
  ];

  const template = noteTemplates[Math.floor(Math.random() * noteTemplates.length)];
  const durations: NoteDurationCode[] = ['Q', 'E', 'E', 'H'];
  const notes: EncodedNote[] = [];

  for (let i = 0; i < template.length; i++) {
    const noteMatch = template[i].match(/([A-G][#b]?)(\d+)/);
    if (noteMatch) {
      notes.push({
        note: noteMatch[1],
        octave: parseInt(noteMatch[2]),
        duration: durations[i],
        dotted: i === 2,
        rest: false,
        techniques: i === 3 ? [techCode] : [],
      });
    }
  }

  const sheet: SheetMusicCode = {
    mode: modeCode,
    timeSignature: '4/4',
    bpm,
    instrument,
    techniques: technique ? [technique] : [],
    notes,
  };

  return encodeSheetMusic(sheet);
}

export function generateSampleDataset(count: number = 20): LabeledSheetMusic[] {
  const dataset: LabeledSheetMusic[] = [];
  const genres: ChineseGenreName[] = ['江南婉约', '宫廷大气', '江湖豪迈', '禅意清冷', '民俗欢快', '悲凉抒情'];
  const modes: PentatonicMode[] = ['gong', 'shang', 'jiao', 'zhi', 'yu'];
  const instruments: ChineseInstrumentCode[] = ['GQ', 'ER', 'DZ', 'PP', 'GQIN', 'XUN', 'BZ'];
  const techniques: TechniqueCode[] = ['L', 'V', 'RQ', 'T', 'HC'];
  const sectionTypes: SectionTypeCode[] = ['intro', 'verse', 'chorus', 'bridge', 'outro'];

  const instrumentNames: Record<ChineseInstrumentCode, string> = {
    'GQ': '古筝',
    'ER': '二胡',
    'DZ': '竹笛',
    'PP': '琵琶',
    'GQIN': '古琴',
    'XUN': '埙',
    'BZ': '编钟',
  };

  const modeNames: Record<PentatonicMode, string> = {
    'gong': '五声宫调',
    'shang': '五声商调',
    'jiao': '五角调',
    'zhi': '五声徵调',
    'yu': '五声羽调',
  };

  const techniqueNames: Record<TechniqueCode, string> = {
    'L': '滑音',
    'V': '颤音',
    'RQ': '揉弦',
    'T': '吐音',
    'HC': '花腔',
  };

  for (let i = 0; i < count; i++) {
    const genre = genres[Math.floor(Math.random() * genres.length)];
    const mode = modes[Math.floor(Math.random() * modes.length)];
    const instrument = instruments[Math.floor(Math.random() * instruments.length)];
    const technique = techniques[Math.floor(Math.random() * techniques.length)];
    const sectionType = sectionTypes[Math.floor(Math.random() * sectionTypes.length)];
    const bpm = 40 + Math.floor(Math.random() * 80);

    const code = generateSampleCode(mode, instrument, bpm, technique);

    const labels: DatasetLabel = {
      genre,
      instrument: instrumentNames[instrument],
      mode: modeNames[mode],
      techniques: techniqueNames[technique],
      sectionType,
    };

    dataset.push({ code, labels });
  }

  return dataset;
}

export { DURATION_VALUES, SECTION_TYPE_NAMES };

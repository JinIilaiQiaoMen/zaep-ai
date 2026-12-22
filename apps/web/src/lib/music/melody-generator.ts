import {
  Note,
  NoteName,
  ScaleType,
  Chord,
  DynamicMarking,
  DYNAMIC_VELOCITY_MAP,
  getScaleNotes,
  getChordNotes,
  noteToMidi,
  midiToNote,
  RHYTHM_PATTERNS,
  RhythmPattern,
} from './music-theory';
import type { LyricLine, LyricSection, EmotionDimension } from './lyrics-generator';

export type MelodyContour = 'ascending' | 'descending' | 'arch' | 'wave' | 'static';

export interface MelodyNote extends Note {
  lyricSyllable?: string;
  isAccented: boolean;
  phrasing: 'start' | 'middle' | 'end' | 'single';
  ornament?: 'trill' | 'turn' | 'grace' | 'slide' | 'none';
  /** 是否为休止符（无音高的静默音符） */
  rest?: boolean;
}

export interface MelodyPhrase {
  notes: MelodyNote[];
  duration: number;
  startBar: number;
  contour: MelodyContour;
  peakNote?: MelodyNote;
  dynamic: DynamicMarking;
}

export interface SectionMelody {
  sectionType: string;
  phrases: MelodyPhrase[];
  totalBars: number;
  dynamicRange: { min: DynamicMarking; max: DynamicMarking };
  emotionArc: number[];
}

export type MelodyStyle = 'pop' | 'rock' | 'ballad' | 'electronic' | 'folk' | 'rnb' | 'hiphop';

export interface MelodyGenerationConfig {
  key: NoteName;
  scale: ScaleType;
  bpm: number;
  barsPerSection: number;
  style: MelodyStyle;
  octaveRange: { min: number; max: number };
  baseDynamic: DynamicMarking;
}

function getNoteRange(
  key: NoteName,
  scale: ScaleType,
  minOctave: number,
  maxOctave: number
): Note[] {
  const notes: Note[] = [];
  for (let oct = minOctave; oct <= maxOctave; oct++) {
    notes.push(...getScaleNotes(key, scale, oct, 1));
  }
  return notes;
}

function findClosestScaleNote(
  targetMidi: number,
  scaleNotes: Note[],
  direction: 'up' | 'down' | 'either' = 'either'
): Note {
  let closest = scaleNotes[0];
  let minDistance = Infinity;

  for (const note of scaleNotes) {
    const midi = noteToMidi(note.name, note.octave);
    const distance = Math.abs(midi - targetMidi);

    if (direction === 'up' && midi < targetMidi) continue;
    if (direction === 'down' && midi > targetMidi) continue;

    if (distance < minDistance) {
      minDistance = distance;
      closest = note;
    }
  }

  return closest;
}

function generateContourPhrase(
  contour: MelodyContour,
  startMidi: number,
  endMidi: number,
  numNotes: number,
  scaleNotes: Note[]
): number[] {
  const midis: number[] = [];

  switch (contour) {
    case 'ascending': {
      const step = (endMidi - startMidi) / Math.max(1, numNotes - 1);
      for (let i = 0; i < numNotes; i++) {
        midis.push(startMidi + step * i);
      }
      break;
    }
    case 'descending': {
      const step = (startMidi - endMidi) / Math.max(1, numNotes - 1);
      for (let i = 0; i < numNotes; i++) {
        midis.push(startMidi - step * i);
      }
      break;
    }
    case 'arch': {
      const peakMidi = Math.max(startMidi, endMidi) + 7;
      const half = Math.floor(numNotes / 2);
      for (let i = 0; i < half; i++) {
        midis.push(startMidi + ((peakMidi - startMidi) * i) / half);
      }
      for (let i = half; i < numNotes; i++) {
        const ratio = (i - half) / Math.max(1, numNotes - half - 1);
        midis.push(peakMidi - (peakMidi - endMidi) * ratio);
      }
      break;
    }
    case 'wave': {
      const amplitude = Math.abs(endMidi - startMidi) / 2 + 5;
      const mid = (startMidi + endMidi) / 2;
      for (let i = 0; i < numNotes; i++) {
        const phase = (i / Math.max(1, numNotes - 1)) * Math.PI * 2;
        midis.push(mid + Math.sin(phase) * amplitude);
      }
      break;
    }
    case 'static': {
      for (let i = 0; i < numNotes; i++) {
        midis.push(startMidi + (Math.random() - 0.5) * 3);
      }
      break;
    }
  }

  return midis.map(m => {
    const note = findClosestScaleNote(Math.round(m), scaleNotes);
    return noteToMidi(note.name, note.octave);
  });
}

function getDynamicFromEmotion(
  emotion: number,
  baseDynamic: DynamicMarking
): DynamicMarking {
  const dynamics: DynamicMarking[] = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];
  const baseIdx = dynamics.indexOf(baseDynamic);
  const offset = Math.round((emotion - 0.5) * 4);
  const idx = Math.max(0, Math.min(dynamics.length - 1, baseIdx + offset));
  return dynamics[idx];
}

function applyDynamicCrescendo(
  notes: MelodyNote[],
  startDynamic: DynamicMarking,
  endDynamic: DynamicMarking
): MelodyNote[] {
  const startVel = DYNAMIC_VELOCITY_MAP[startDynamic];
  const endVel = DYNAMIC_VELOCITY_MAP[endDynamic];

  return notes.map((note, i) => {
    const ratio = notes.length > 1 ? i / (notes.length - 1) : 0;
    const velocity = Math.round(startVel + (endVel - startVel) * ratio);
    return { ...note, velocity };
  });
}

function selectRhythmPattern(
  style: MelodyStyle,
  sectionType: string,
  emotion: number
): RhythmPattern {
  const patternsByStyle: Record<MelodyStyle, string[]> = {
    pop: ['straight_eighth', 'dotted_rhythm', 'syncopated'],
    rock: ['straight_eighth', 'syncopated', 'off_beat'],
    ballad: ['half_notes', 'quarter_notes', 'dotted_rhythm'],
    electronic: ['sixteenth_notes', 'syncopated', 'triplet'],
    folk: ['quarter_notes', 'straight_eighth', 'dotted_rhythm'],
    rnb: ['syncopated', 'dotted_rhythm', 'triplet'],
    hiphop: ['syncopated', 'off_beat', 'sixteenth_notes'],
  };

  const patternNames = patternsByStyle[style] || patternsByStyle.pop;
  const index = Math.floor(emotion * patternNames.length) % patternNames.length;
  const patternName = patternNames[index];

  return RHYTHM_PATTERNS.find(p => p.name === patternName) || RHYTHM_PATTERNS[0];
}

export function generateMelodyPhrase(
  lyricLine: LyricLine,
  config: MelodyGenerationConfig,
  startMidi: number,
  endMidi: number,
  contour: MelodyContour,
  chordProgression: Chord[]
): MelodyPhrase {
  const { key, scale, style, octaveRange, baseDynamic } = config;

  const scaleNotes = getNoteRange(key, scale, octaveRange.min, octaveRange.max);
  const numNotes = Math.max(2, lyricLine.syllables.length);

  const contourMidis = generateContourPhrase(contour, startMidi, endMidi, numNotes, scaleNotes);

  const rhythmPattern = selectRhythmPattern(style, 'verse', lyricLine.emotion);

  const notes: MelodyNote[] = [];
  let currentTime = 0;

  for (let i = 0; i < numNotes; i++) {
    const midi = contourMidis[i];
    const { name, octave } = midiToNote(midi);
    const beatIdx = i % rhythmPattern.beats.length;
    const beatPos = rhythmPattern.beats[beatIdx];

    const isAccented = lyricLine.stressPattern[i] > 0.6;
    const dynamic = getDynamicFromEmotion(lyricLine.emotion, baseDynamic);

    let phrasing: MelodyNote['phrasing'] = 'middle';
    if (i === 0) phrasing = 'start';
    if (i === numNotes - 1) phrasing = 'end';
    if (numNotes === 1) phrasing = 'single';

    let ornament: MelodyNote['ornament'] = 'none';
    if (isAccented && Math.random() > 0.7) {
      const ornaments: MelodyNote['ornament'][] = ['grace', 'slide', 'turn'];
      ornament = ornaments[Math.floor(Math.random() * ornaments.length)];
    }

    notes.push({
      name,
      octave,
      duration: 0.5 + Math.random() * 0.5,
      velocity: DYNAMIC_VELOCITY_MAP[dynamic],
      startTime: currentTime + beatPos * 0.5,
      lyricSyllable: lyricLine.syllables[i],
      isAccented,
      phrasing,
      ornament,
    });

    currentTime += 0.5;
  }

  const peakNote = notes.reduce((peak, note) => {
    const peakMidi = noteToMidi(peak.name, peak.octave);
    const noteMidi = noteToMidi(note.name, note.octave);
    return noteMidi > peakMidi ? note : peak;
  }, notes[0]);

  return {
    notes,
    duration: currentTime,
    startBar: 0,
    contour,
    peakNote,
    dynamic: getDynamicFromEmotion(lyricLine.emotion, baseDynamic),
  };
}

export function generateSectionMelody(
  lyricSection: LyricSection,
  config: MelodyGenerationConfig,
  chordProgression: Chord[]
): SectionMelody {
  const phrases: MelodyPhrase[] = [];
  const emotionArc: number[] = [];
  let currentBar = 0;

  const contours: MelodyContour[] = ['arch', 'wave', 'ascending', 'descending'];

  const startOctave = config.octaveRange.min + 1;
  const endOctave = config.octaveRange.max - 1;
  let startMidi = noteToMidi(config.key, startOctave);
  let endMidi = noteToMidi(config.key, endOctave);

  for (let i = 0; i < lyricSection.lines.length; i++) {
    const line = lyricSection.lines[i];
    const contour = contours[i % contours.length];

    const lineEmotion = line.emotion;
    emotionArc.push(lineEmotion);

    const dynamicStart = i === 0 ? config.baseDynamic : getDynamicFromEmotion(lineEmotion * 0.8, config.baseDynamic);
    const dynamicEnd = getDynamicFromEmotion(lineEmotion, config.baseDynamic);

    const phrase = generateMelodyPhrase(
      line,
      config,
      startMidi,
      endMidi,
      contour,
      chordProgression
    );

    phrase.startBar = currentBar;
    phrase.notes = applyDynamicCrescendo(phrase.notes, dynamicStart, dynamicEnd);
    phrases.push(phrase);

    currentBar += Math.ceil(phrase.duration / 4);

    startMidi = noteToMidi(phrase.notes[phrase.notes.length - 1].name, phrase.notes[phrase.notes.length - 1].octave);
    endMidi = startMidi + (Math.random() > 0.5 ? 5 : -5);
  }

  const allDynamics = phrases.map(p => p.dynamic);
  const minDynamic = allDynamics.reduce((min, d) =>
    DYNAMIC_VELOCITY_MAP[d] < DYNAMIC_VELOCITY_MAP[min] ? d : min
  , allDynamics[0]);
  const maxDynamic = allDynamics.reduce((max, d) =>
    DYNAMIC_VELOCITY_MAP[d] > DYNAMIC_VELOCITY_MAP[max] ? d : max
  , allDynamics[0]);

  return {
    sectionType: lyricSection.type,
    phrases,
    totalBars: currentBar,
    dynamicRange: { min: minDynamic, max: maxDynamic },
    emotionArc,
  };
}

export function generateChordProgression(
  key: NoteName,
  scale: ScaleType,
  emotion: EmotionDimension,
  numChords: number = 4
): Chord[] {
  const progressionPatterns = [
    [0, 4, 5, 3],
    [5, 3, 0, 4],
    [0, 2, 3, 4],
    [0, 5, 3, 4],
    [2, 4, 0],
    [0, 3, 4, 0],
    [5, 4, 3, 4],
  ];

  const pattern = progressionPatterns[Math.floor(emotion.valence * progressionPatterns.length) % progressionPatterns.length];

  const scaleNotes = getScaleNotes(key, scale, 4, 1);
  const diatonicChords: Partial<Record<ScaleType, Chord['type'][]>> = {
    major: ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'],
    natural_minor: ['min', 'dim', 'maj', 'min', 'min', 'maj', 'maj'],
    harmonic_minor: ['min', 'dim', 'aug', 'min', 'maj', 'maj', 'dim'],
    melodic_minor: ['min', 'min', 'aug', 'maj', 'maj', 'dim', 'dim'],
    dorian: ['min', 'min', 'maj', 'maj', 'min', 'dim', 'maj'],
    mixolydian: ['maj', 'min', 'dim', 'maj', 'min', 'min', 'maj'],
    lydian: ['maj', 'maj', 'min', 'dim', 'maj', 'min', 'min'],
    phrygian: ['min', 'maj', 'maj', 'min', 'dim', 'maj', 'min'],
    aeolian: ['min', 'dim', 'maj', 'min', 'min', 'maj', 'maj'],
    locrian: ['dim', 'maj', 'min', 'dim', 'maj', 'min', 'min'],
    pentatonic_major: ['maj', 'min', 'min', 'maj', 'maj'],
    pentatonic_minor: ['min', 'maj', 'maj', 'min', 'min'],
    blues: ['min', 'maj', 'min', 'dim', 'min', 'maj'],
  };

  const chordTypes = diatonicChords[scale] || diatonicChords.major || ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'];
  const chords: Chord[] = [];

  for (let i = 0; i < numChords; i++) {
    const degree = pattern[i % pattern.length] % scaleNotes.length;
    chords.push({
      root: scaleNotes[degree].name,
      type: chordTypes[degree % chordTypes.length],
      duration: 1,
    });
  }

  if (emotion.tension > 0.6) {
    const idx = Math.floor(numChords * emotion.tension) % numChords;
    if (chords[idx].type === 'maj') chords[idx].type = 'dom7';
    if (chords[idx].type === 'min') chords[idx].type = 'min7';
  }

  if (emotion.valence > 0.7) {
    const idx = Math.floor(numChords * emotion.valence) % numChords;
    if (chords[idx].type === 'maj') chords[idx].type = 'maj7';
    if (chords[idx].type === 'min') chords[idx].type = 'min9';
  }

  return chords;
}

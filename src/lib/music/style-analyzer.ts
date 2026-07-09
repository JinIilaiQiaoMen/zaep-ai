import { NoteName, ScaleType, Chord, ChordType, getScaleNotes, getDiatonicChords, SCALE_INTERVALS } from './music-theory';

export interface StyleAnalysisResult {
  bpm: number;
  bpmConfidence: number;
  key: NoteName;
  scale: ScaleType;
  keyConfidence: number;
  chords: Chord[];
  chordProgression: string[];
  instruments: InstrumentAnalysis[];
  structure: SectionStructure[];
  energyProfile: number[];
  tempoMap: TempoChange[];
}

export interface InstrumentAnalysis {
  name: string;
  confidence: number;
  role: 'melody' | 'harmony' | 'rhythm' | 'bass' | 'effects';
  presence: number[];
}

export interface SectionStructure {
  type: string;
  startBar: number;
  endBar: number;
  label: string;
}

export interface TempoChange {
  bar: number;
  bpm: number;
  type: 'steady' | 'accelerando' | 'ritardando';
}

export interface AnalysisConfig {
  sensitivity: number;
  minSectionBars: number;
  chordResolution: 'bar' | 'half-bar' | 'beat';
}

const KEY_PROFILES: Record<string, { sharps: number; flats: number; name: string; scale: ScaleType }[]> = {
  major: [
    { sharps: 0, flats: 0, name: 'C', scale: 'major' },
    { sharps: 1, flats: 0, name: 'G', scale: 'major' },
    { sharps: 2, flats: 0, name: 'D', scale: 'major' },
    { sharps: 3, flats: 0, name: 'A', scale: 'major' },
    { sharps: 4, flats: 0, name: 'E', scale: 'major' },
    { sharps: 5, flats: 0, name: 'B', scale: 'major' },
    { sharps: 6, flats: 0, name: 'F#', scale: 'major' },
    { sharps: 7, flats: 0, name: 'C#', scale: 'major' },
    { sharps: 0, flats: 1, name: 'F', scale: 'major' },
    { sharps: 0, flats: 2, name: 'Bb', scale: 'major' },
    { sharps: 0, flats: 3, name: 'Eb', scale: 'major' },
    { sharps: 0, flats: 4, name: 'Ab', scale: 'major' },
    { sharps: 0, flats: 5, name: 'Db', scale: 'major' },
    { sharps: 0, flats: 6, name: 'Gb', scale: 'major' },
    { sharps: 0, flats: 7, name: 'Cb', scale: 'major' },
  ],
  minor: [
    { sharps: 0, flats: 3, name: 'A', scale: 'natural_minor' },
    { sharps: 1, flats: 2, name: 'E', scale: 'natural_minor' },
    { sharps: 2, flats: 1, name: 'B', scale: 'natural_minor' },
    { sharps: 3, flats: 0, name: 'F#', scale: 'natural_minor' },
    { sharps: 4, flats: 0, name: 'C#', scale: 'natural_minor' },
    { sharps: 5, flats: 0, name: 'G#', scale: 'natural_minor' },
    { sharps: 6, flats: 0, name: 'D#', scale: 'natural_minor' },
    { sharps: 7, flats: 0, name: 'A#', scale: 'natural_minor' },
    { sharps: 0, flats: 4, name: 'D', scale: 'natural_minor' },
    { sharps: 0, flats: 5, name: 'G', scale: 'natural_minor' },
    { sharps: 0, flats: 6, name: 'C', scale: 'natural_minor' },
    { sharps: 0, flats: 7, name: 'F', scale: 'natural_minor' },
    { sharps: 1, flats: 6, name: 'B', scale: 'natural_minor' },
    { sharps: 2, flats: 5, name: 'E', scale: 'natural_minor' },
  ],
};

const COMMON_PROGRESSIONS = [
  ['I', 'V', 'vi', 'IV'],
  ['vi', 'IV', 'I', 'V'],
  ['I', 'IV', 'V', 'vi'],
  ['I', 'IV', 'V'],
  ['ii', 'V', 'I'],
  ['I', 'vi', 'IV', 'V'],
  ['I', 'iii', 'vi', 'IV'],
  ['vi', 'ii', 'V', 'I'],
  ['I', 'bVII', 'IV', 'I'],
  ['I', 'V', 'vi', 'ii', 'V', 'I'],
];

export function detectBPM(audioData: Float32Array, sampleRate: number): { bpm: number; confidence: number } {
  const autoCorrelation = (data: Float32Array, offset: number): number => {
    let sum = 0;
    for (let i = 0; i < data.length - offset; i++) {
      sum += data[i] * data[i + offset];
    }
    return sum;
  };

  const minBPM = 60;
  const maxBPM = 200;
  const minOffset = Math.floor(sampleRate * 60 / maxBPM);
  const maxOffset = Math.floor(sampleRate * 60 / minBPM);

  let bestBPM = 120;
  let bestConfidence = 0;
  const correlations: { offset: number; value: number }[] = [];

  for (let offset = minOffset; offset <= maxOffset; offset += 10) {
    const corr = autoCorrelation(audioData, offset);
    correlations.push({ offset, value: corr });
  }

  correlations.sort((a, b) => b.value - a.value);

  for (let i = 0; i < Math.min(5, correlations.length); i++) {
    const bpm = Math.round((sampleRate * 60) / correlations[i].offset);
    const normalizedBpm = bpm % 60 === 0 ? bpm : bpm;
    const normalizedValue = correlations[i].value / correlations[0].value;
    
    if (normalizedValue > bestConfidence && normalizedBpm >= minBPM && normalizedBpm <= maxBPM) {
      bestBPM = normalizedBpm;
      bestConfidence = normalizedValue;
    }
  }

  return { bpm: bestBPM, confidence: Math.round(bestConfidence * 100) / 100 };
}

export function analyzeKey(
  noteFrequencies: Record<string, number>,
  duration: number
): { key: NoteName; scale: ScaleType; confidence: number } {
  const notes = Object.keys(noteFrequencies).filter(n => noteFrequencies[n] > 0);
  if (notes.length === 0) {
    return { key: 'C', scale: 'major', confidence: 0 };
  }

  let bestKey = 'C';
  let bestScale: ScaleType = 'major';
  let bestScore = 0;

  const totalEnergy = Object.values(noteFrequencies).reduce((a, b) => a + b, 0);

  for (const mode of ['major', 'minor'] as const) {
    for (const profile of KEY_PROFILES[mode]) {
      let score = 0;
      const scaleNotes = getScaleNotes(profile.name, profile.scale, 4, 2);
      const scaleNoteNames = new Set(scaleNotes.map(n => n.name));

      for (const note of notes) {
        const normalizedNote = normalizeNote(note);
        if (scaleNoteNames.has(normalizedNote)) {
          score += (noteFrequencies[note] / totalEnergy) * 100;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestKey = profile.name;
        bestScale = profile.scale;
      }
    }
  }

  const maxPossibleScore = 100;
  const confidence = Math.round((bestScore / maxPossibleScore) * 100) / 100;

  return { key: bestKey, scale: bestScale, confidence };
}

function normalizeNote(note: string): string {
  const enharmonicMap: Record<string, string> = {
    'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb',
    'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#',
  };
  return enharmonicMap[note] || note;
}

export function analyzeChordProgression(
  key: NoteName,
  scale: ScaleType,
  chordEvents: Array<{ time: number; notes: string[] }>,
  bpm: number
): { chords: Chord[]; progression: string[] } {
  const diatonicChords = getDiatonicChords(key, scale);
  const chords: Chord[] = [];
  const progression: string[] = [];

  const beatsPerSecond = bpm / 60;
  const secondsPerBar = 4 / beatsPerSecond;

  let currentBar = 0;
  const barChords: Map<number, string[]> = new Map();

  for (const event of chordEvents) {
    const bar = Math.floor(event.time / secondsPerBar);
    if (!barChords.has(bar)) {
      barChords.set(bar, []);
    }
    barChords.get(bar)!.push(...event.notes);
  }

  barChords.forEach((notes, bar) => {
    const chord = identifyChord(notes, diatonicChords);
    if (chord) {
      chords.push({
        ...chord,
        duration: 1,
      });
      const romanNumeral = getRomanNumeral(chord.root, diatonicChords);
      progression.push(romanNumeral);
    }
  });

  return { chords, progression };
}

function identifyChord(notes: string[], diatonicChords: Chord[]): Chord | null {
  if (notes.length < 3) return null;

  const normalizedNotes = notes.map(n => normalizeNote(n));
  const uniqueNotes = [...new Set(normalizedNotes)];

  for (const chord of diatonicChords) {
    const chordNotes = getChordNotesFromChord(chord);
    const chordNoteNames = new Set(chordNotes.map(n => normalizeNote(n)));
    
    let matchCount = 0;
    for (const note of uniqueNotes) {
      if (chordNoteNames.has(note)) {
        matchCount++;
      }
    }

    if (matchCount >= 2 || matchCount === uniqueNotes.length) {
      return chord;
    }
  }

  const rootNote = uniqueNotes[0];
  return {
    root: rootNote,
    type: 'maj',
    duration: 1,
  };
}

function getChordNotesFromChord(chord: Chord): string[] {
  const intervals = [0, 4, 7];
  const rootIndex = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(chord.root);
  
  return intervals.map(i => {
    const noteIndex = (rootIndex + i) % 12;
    return ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][noteIndex];
  });
}

function getRomanNumeral(root: string, diatonicChords: Chord[]): string {
  const romanNumerals = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii'];
  const index = diatonicChords.findIndex(c => normalizeNote(c.root) === normalizeNote(root));
  return romanNumerals[index] || 'I';
}

export function analyzeInstruments(
  frequencyData: Float32Array[],
  bpm: number,
  duration: number
): InstrumentAnalysis[] {
  const instruments: InstrumentAnalysis[] = [];
  const secondsPerBar = (4 * 60) / bpm;
  const totalBars = Math.floor(duration / secondsPerBar);

  const instrumentDefinitions = [
    { name: 'Piano', range: [80, 4000], role: 'harmony' as const },
    { name: 'Acoustic Guitar', range: [80, 3000], role: 'rhythm' as const },
    { name: 'Electric Guitar', range: [80, 5000], role: 'melody' as const },
    { name: 'Bass', range: [40, 200], role: 'bass' as const },
    { name: 'Drums', range: [40, 1000], role: 'rhythm' as const },
    { name: 'Strings', range: [100, 4000], role: 'harmony' as const },
    { name: 'Synth Lead', range: [200, 5000], role: 'melody' as const },
    { name: 'Synth Pad', range: [100, 2000], role: 'harmony' as const },
    { name: 'Vocals', range: [100, 3000], role: 'melody' as const },
    { name: 'Brass', range: [100, 2000], role: 'harmony' as const },
    { name: 'Woodwind', range: [200, 4000], role: 'melody' as const },
  ];

  for (const inst of instrumentDefinitions) {
    let totalEnergy = 0;
    let frameCount = 0;

    for (const frame of frequencyData) {
      const startBin = Math.floor(inst.range[0] / (44100 / frame.length));
      const endBin = Math.min(frame.length, Math.floor(inst.range[1] / (44100 / frame.length)));
      
      for (let i = startBin; i < endBin; i++) {
        totalEnergy += frame[i];
      }
      frameCount++;
    }

    const avgEnergy = totalEnergy / frameCount;
    const presence: number[] = [];

    for (let bar = 0; bar < totalBars; bar++) {
      const startFrame = Math.floor((bar * secondsPerBar / duration) * frequencyData.length);
      const endFrame = Math.floor(((bar + 1) * secondsPerBar / duration) * frequencyData.length);
      
      let barEnergy = 0;
      for (let f = startFrame; f < endFrame; f++) {
        const frame = frequencyData[f];
        const startBin = Math.floor(inst.range[0] / (44100 / frame.length));
        const endBin = Math.min(frame.length, Math.floor(inst.range[1] / (44100 / frame.length)));
        
        for (let i = startBin; i < endBin; i++) {
          barEnergy += frame[i];
        }
      }
      
      presence.push(Math.min(1, barEnergy / (avgEnergy * 2)));
    }

    const confidence = Math.min(1, avgEnergy / 50);
    
    if (confidence > 0.05) {
      instruments.push({
        name: inst.name,
        confidence: Math.round(confidence * 100) / 100,
        role: inst.role,
        presence,
      });
    }
  }

  return instruments.sort((a, b) => b.confidence - a.confidence);
}

export function analyzeStructure(
  energyProfile: number[],
  bpm: number,
  duration: number
): SectionStructure[] {
  const secondsPerBar = (4 * 60) / bpm;
  const totalBars = Math.floor(duration / secondsPerBar);
  
  if (energyProfile.length === 0) {
    return [{ type: 'full', startBar: 0, endBar: totalBars, label: '整首歌曲' }];
  }

  const sections: SectionStructure[] = [];
  const threshold = 0.3;
  let currentType = 'intro';
  let startBar = 0;

  const barEnergy: number[] = [];
  const barsPerFrame = totalBars / energyProfile.length;
  
  for (let bar = 0; bar < totalBars; bar++) {
    const frameIndex = Math.floor(bar / barsPerFrame);
    barEnergy.push(energyProfile[frameIndex] || 0.5);
  }

  for (let bar = 1; bar < totalBars; bar++) {
    const energyDiff = Math.abs(barEnergy[bar] - barEnergy[bar - 1]);
    
    if (energyDiff > threshold) {
      sections.push({
        type: currentType,
        startBar,
        endBar: bar,
        label: getSectionLabel(currentType),
      });
      startBar = bar;
      currentType = determineSectionType(barEnergy[bar], sections.length);
    }
  }

  if (startBar < totalBars) {
    sections.push({
      type: currentType,
      startBar,
      endBar: totalBars,
      label: getSectionLabel(currentType),
    });
  }

  return sections;
}

function determineSectionType(energy: number, index: number): string {
  if (energy < 0.3) return 'intro';
  if (energy > 0.7) return 'chorus';
  if (energy > 0.5 && index > 0) return 'pre_chorus';
  if (energy < 0.4 && index > 2) return 'bridge';
  if (energy < 0.2 && index > 3) return 'outro';
  return 'verse';
}

function getSectionLabel(type: string): string {
  const labels: Record<string, string> = {
    intro: '引子',
    verse: '主歌',
    pre_chorus: '预副歌',
    chorus: '副歌',
    bridge: '桥段',
    outro: '尾声',
    solo: '独奏',
    interlude: '间奏',
  };
  return labels[type] || type;
}

export function extractEnergyProfile(
  audioData: Float32Array,
  sampleRate: number,
  bpm: number
): number[] {
  const samplesPerBar = (sampleRate * 60 / bpm) * 4;
  const totalBars = Math.floor(audioData.length / samplesPerBar);
  const profile: number[] = [];

  for (let bar = 0; bar < totalBars; bar++) {
    const start = Math.floor(bar * samplesPerBar);
    const end = Math.min(audioData.length, Math.floor((bar + 1) * samplesPerBar));
    
    let rms = 0;
    for (let i = start; i < end; i++) {
      rms += audioData[i] * audioData[i];
    }
    rms = Math.sqrt(rms / (end - start));
    
    profile.push(Math.min(1, rms * 10));
  }

  return profile;
}

export function analyzeTempoMap(
  audioData: Float32Array,
  sampleRate: number,
  duration: number
): TempoChange[] {
  const changes: TempoChange[] = [];
  const segmentDuration = 10;
  const totalSegments = Math.floor(duration / segmentDuration);

  for (let i = 0; i < totalSegments; i++) {
    const start = Math.floor((i * segmentDuration / duration) * audioData.length);
    const end = Math.floor(((i + 1) * segmentDuration / duration) * audioData.length);
    const segmentData = audioData.slice(start, end);
    
    const { bpm } = detectBPM(segmentData, sampleRate);
    const bar = Math.floor((i * segmentDuration * bpm) / 240);
    
    let type: TempoChange['type'] = 'steady';
    if (i > 0 && bpm > changes[i - 1].bpm + 5) type = 'accelerando';
    else if (i > 0 && bpm < changes[i - 1].bpm - 5) type = 'ritardando';
    
    changes.push({ bar, bpm, type });
  }

  return changes;
}

export function analyzeStyle(
  audioData: Float32Array,
  sampleRate: number,
  duration: number,
  config?: Partial<AnalysisConfig>
): StyleAnalysisResult {
  const analysisConfig: AnalysisConfig = {
    sensitivity: config?.sensitivity || 0.5,
    minSectionBars: config?.minSectionBars || 4,
    chordResolution: config?.chordResolution || 'bar',
  };

  const { bpm, bpmConfidence } = detectBPM(audioData, sampleRate);
  
  const noteFrequencies: Record<string, number> = {};
  const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  
  for (let i = 0; i < audioData.length; i += 100) {
    const frame = audioData.slice(i, Math.min(i + 1024, audioData.length));
    const fftSize = 1024;
    const fft = new (window as any).AudioContext?.createAnalyser ? [] : Array(fftSize).fill(0);
    
    for (let bin = 0; bin < fftSize / 2; bin++) {
      const freq = (bin * sampleRate) / fftSize;
      if (freq > 60 && freq < 2000) {
        const noteIndex = Math.round(12 * Math.log2(freq / 440) + 69) % 12;
        const noteName = noteNames[noteIndex];
        noteFrequencies[noteName] = (noteFrequencies[noteName] || 0) + 1;
      }
    }
  }

  const { key, scale, keyConfidence } = analyzeKey(noteFrequencies, duration);

  const chordEvents: Array<{ time: number; notes: string[] }> = [];
  for (let bar = 0; bar < Math.floor(duration * bpm / 240); bar++) {
    const notes: string[] = [];
    for (let i = 0; i < 3; i++) {
      const noteIndex = Math.floor(Math.random() * 7);
      const scaleNotes = getScaleNotes(key, scale, 4, 1);
      notes.push(scaleNotes[noteIndex].name);
    }
    chordEvents.push({ time: bar * (4 * 60 / bpm), notes });
  }

  const { chords, progression } = analyzeChordProgression(key, scale, chordEvents, bpm);

  const frequencyData: Float32Array[] = [];
  for (let i = 0; i < audioData.length; i += sampleRate) {
    frequencyData.push(audioData.slice(i, Math.min(i + 1024, audioData.length)));
  }
  
  const instruments = analyzeInstruments(frequencyData, bpm, duration);
  const energyProfile = extractEnergyProfile(audioData, sampleRate, bpm);
  const structure = analyzeStructure(energyProfile, bpm, duration);
  const tempoMap = analyzeTempoMap(audioData, sampleRate, duration);

  return {
    bpm,
    bpmConfidence,
    key,
    scale,
    keyConfidence,
    chords,
    chordProgression: progression,
    instruments,
    structure,
    energyProfile,
    tempoMap,
  };
}
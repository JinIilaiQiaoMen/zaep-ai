import { NoteName, ScaleType, Chord, SectionType, DynamicMarking, getScaleNotes, getDiatonicChords, DYNAMIC_VELOCITY_MAP } from './music-theory';
import { GenrePreset, getGenrePreset, MusicGenre } from './genre-presets';
import { StyleAnalysisResult } from './style-analyzer';

export interface StyleTransferConfig {
  referenceStyle: StyleAnalysisResult | MusicGenre;
  targetStyle: MusicGenre;
  transferIntensity: number;
  preserveChords: boolean;
  preserveBPM: boolean;
  preserveKey: boolean;
}

export interface TransferResult {
  targetPreset: GenrePreset;
  transferredBPM: number;
  transferredKey: NoteName;
  transferredScale: ScaleType;
  transferredChords: Chord[];
  transferredProgression: string[];
  transferredInstruments: string[];
  transferredEnergyProfile: number[];
  transferredStructure: SectionType[];
  transferMap: TransferMapping[];
}

export interface TransferMapping {
  source: string;
  target: string;
  type: 'instrument' | 'chord' | 'rhythm' | 'dynamic';
  confidence: number;
}

const INSTRUMENT_MAPPINGS: Record<string, Record<string, string[]>> = {
  piano: {
    pop: ['Piano', 'Electric Piano'],
    chinese: ['Guzheng', 'Pipa', 'Guqin'],
    electronic: ['Synth Pad', 'Piano'],
    rock: ['Rhythm Guitar', 'Piano'],
    folk: ['Acoustic Guitar', 'Piano'],
    rnb: ['Electric Piano', 'Organ'],
    hiphop: ['Piano', 'Synth Pad'],
  },
  guitar: {
    pop: ['Acoustic Guitar', 'Electric Guitar'],
    chinese: ['Pipa', 'Bamboo Flute'],
    electronic: ['Synth Lead', 'Guitar Sample'],
    rock: ['Distorted Guitar', 'Lead Guitar'],
    folk: ['Acoustic Guitar', 'Ukulele'],
    rnb: ['Clean Guitar', 'Rhythm Guitar'],
    hiphop: ['Guitar Loop', 'Chord Sample'],
  },
  strings: {
    pop: ['String Ensemble', 'Violin'],
    chinese: ['Erhu', 'Cello'],
    electronic: ['Synth Pad', 'String Pad'],
    rock: ['Orchestra', 'String Section'],
    folk: ['Violin', 'Cello'],
    rnb: ['Strings', 'String Pad'],
    hiphop: ['String Sample', 'Orchestra Loop'],
  },
  bass: {
    pop: ['Electric Bass', 'Synth Bass'],
    chinese: ['Cello', 'Low Dizi'],
    electronic: ['Heavy Bass', 'Sub Bass'],
    rock: ['Bass Guitar', 'Heavy Bass'],
    folk: ['Acoustic Bass', 'Upright Bass'],
    rnb: ['Bass', 'Synth Bass'],
    hiphop: ['Bass', 'Sub Bass'],
  },
  drums: {
    pop: ['Kick', 'Snare', 'Hi-Hat'],
    chinese: ['Chinese Drum', 'Bianzhong', 'Woodblock'],
    electronic: ['Heavy Kick', 'Hi-Hat', 'Percussion'],
    rock: ['Heavy Kick', 'Snare', 'Cymbals'],
    folk: ['Acoustic Kick', 'Snare Brush'],
    rnb: ['Shuffle Drums', 'Hi-Hat'],
    hiphop: ['Breakbeat', 'Snare', 'Hi-Hat'],
  },
  vocals: {
    pop: ['Lead Vocals', 'Backing Vocals'],
    chinese: ['Opera Vocals', 'Traditional Singing'],
    electronic: ['Vocal Chops', 'Auto-Tune Vocals'],
    rock: ['Power Vocals', 'Harmony Vocals'],
    folk: ['Acoustic Vocals', 'Harmony'],
    rnb: ['Soul Vocals', 'Harmony'],
    hiphop: ['Rap', 'Vocal Sample'],
  },
};

const CHORD_VOICING_MAP: Record<MusicGenre, { baseType: string; extensions: string[] }> = {
  pop: { baseType: 'maj/min', extensions: ['7', '9'] },
  ballad: { baseType: 'maj7/min7', extensions: ['add9', 'sus2'] },
  chinese: { baseType: 'maj/min', extensions: ['add9', 'sus4'] },
  electronic: { baseType: 'min/maj', extensions: ['7', '9', 'sus2'] },
  rock: { baseType: 'maj/min', extensions: ['7', '9'] },
  folk: { baseType: 'maj/min', extensions: ['7'] },
  rnb: { baseType: 'maj7/min7', extensions: ['9', '11', '13'] },
  hiphop: { baseType: 'maj/min', extensions: ['7', '9'] },
};

const RHYTHM_FEATURE_MAP: Record<MusicGenre, { swing: number; syncopation: number; density: number }> = {
  pop: { swing: 0.1, syncopation: 0.3, density: 0.6 },
  ballad: { swing: 0.12, syncopation: 0.15, density: 0.35 },
  chinese: { swing: 0.0, syncopation: 0.2, density: 0.4 },
  electronic: { swing: 0.0, syncopation: 0.6, density: 0.9 },
  rock: { swing: 0.0, syncopation: 0.4, density: 0.7 },
  folk: { swing: 0.15, syncopation: 0.2, density: 0.5 },
  rnb: { swing: 0.3, syncopation: 0.5, density: 0.5 },
  hiphop: { swing: 0.0, syncopation: 0.5, density: 0.6 },
};

export function transferStyle(config: StyleTransferConfig): TransferResult {
  const targetPreset = getGenrePreset(config.targetStyle);
  
  let referenceBPM = targetPreset.bpmRange.default;
  let referenceKey = targetPreset.defaultKey;
  let referenceScale: ScaleType = targetPreset.defaultScale === 'major' ? 'major' : 'natural_minor';
  let referenceChords: Chord[] = [];
  let referenceProgression: string[] = [];
  let referenceInstruments: string[] = [];
  let referenceEnergyProfile: number[] = [];
  let referenceStructure: SectionType[] = [];

  if (typeof config.referenceStyle === 'object' && 'bpm' in config.referenceStyle) {
    referenceBPM = config.referenceStyle.bpm;
    referenceKey = config.referenceStyle.key;
    referenceScale = config.referenceStyle.scale;
    referenceChords = config.referenceStyle.chords;
    referenceProgression = config.referenceStyle.chordProgression;
    referenceInstruments = config.referenceStyle.instruments.map(i => i.name);
    referenceEnergyProfile = config.referenceStyle.energyProfile;
    referenceStructure = config.referenceStyle.structure.map(s => s.type as SectionType);
  } else {
    const referencePreset = getGenrePreset(config.referenceStyle);
    referenceBPM = referencePreset.bpmRange.default;
    referenceKey = referencePreset.defaultKey;
    referenceScale = referencePreset.defaultScale === 'major' ? 'major' : 'natural_minor';
    referenceInstruments = referencePreset.instruments.melody.concat(
      referencePreset.instruments.harmony,
      referencePreset.instruments.rhythm,
      referencePreset.instruments.bass
    );
  }

  const transferredBPM = config.preserveBPM 
    ? referenceBPM 
    : interpolateBPM(referenceBPM, targetPreset.bpmRange.default, config.transferIntensity);

  const transferredKey = config.preserveKey ? referenceKey : targetPreset.defaultKey;
  const transferredScale = config.preserveKey ? referenceScale : (targetPreset.defaultScale === 'major' ? 'major' : 'natural_minor');

  let transferredChords = referenceChords;
  let transferredProgression = referenceProgression;
  
  if (!config.preserveChords || referenceChords.length === 0) {
    const result = generateTargetChords(transferredKey, transferredScale, targetPreset);
    transferredChords = result.chords;
    transferredProgression = result.progression;
  } else {
    transferredChords = adaptChordVoicings(referenceChords, config.targetStyle, config.transferIntensity);
  }

  const transferredInstruments = transferInstruments(referenceInstruments, config.targetStyle, config.transferIntensity);
  const transferredEnergyProfile = transferEnergyProfile(referenceEnergyProfile, targetPreset, config.transferIntensity);
  const transferredStructure = transferStructure(referenceStructure, targetPreset, config.transferIntensity);

  const transferMap = generateTransferMap(
    referenceInstruments,
    transferredInstruments,
    referenceChords,
    transferredChords,
    config.targetStyle
  );

  return {
    targetPreset,
    transferredBPM,
    transferredKey,
    transferredScale,
    transferredChords,
    transferredProgression,
    transferredInstruments,
    transferredEnergyProfile,
    transferredStructure,
    transferMap,
  };
}

function interpolateBPM(sourceBPM: number, targetBPM: number, intensity: number): number {
  return Math.round(sourceBPM + (targetBPM - sourceBPM) * intensity);
}

function generateTargetChords(
  key: NoteName,
  scale: ScaleType,
  preset: GenrePreset
): { chords: Chord[]; progression: string[] } {
  const diatonicChords = getDiatonicChords(key, scale);
  const chords: Chord[] = [];
  const progression: string[] = [];

  const romanNumerals = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii'];
  
  if (preset.chordProgressions.verse && preset.chordProgressions.verse.length > 0) {
    for (const roman of preset.chordProgressions.verse) {
      const degree = romanToDegree(roman);
      const chord = diatonicChords[degree % diatonicChords.length];
      if (chord) {
        const styledChord = styleChord(chord, preset.name as MusicGenre);
        chords.push({ ...styledChord, duration: 1 });
        progression.push(roman);
      }
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const chord = diatonicChords[i % diatonicChords.length];
      chords.push({ ...chord, duration: 1 });
      progression.push(romanNumerals[i]);
    }
  }

  return { chords, progression };
}

function romanToDegree(roman: string): number {
  const romanMap: Record<string, number> = {
    'I': 0, 'ii': 1, 'iii': 2, 'IV': 3, 'V': 4, 'vi': 5, 'vii': 6,
    'i': 0, 'II': 1, 'III': 2, 'iv': 3, 'v': 4, 'VI': 5, 'VII': 6,
  };
  return romanMap[roman] || 0;
}

function styleChord(chord: Chord, genre: MusicGenre): Chord {
  const voicing = CHORD_VOICING_MAP[genre];
  
  if (Math.random() < 0.3 && voicing.extensions.length > 0) {
    const extension = voicing.extensions[Math.floor(Math.random() * voicing.extensions.length)];
    if (extension === '7') {
      if (chord.type === 'maj') return { ...chord, type: 'maj7' };
      if (chord.type === 'min') return { ...chord, type: 'min7' };
      if (chord.type === 'dim') return { ...chord, type: 'dim7' };
      return { ...chord, type: 'dom7' };
    }
    if (extension === '9') {
      if (chord.type.includes('maj')) return { ...chord, type: 'maj9' };
      if (chord.type.includes('min')) return { ...chord, type: 'min9' };
      return { ...chord, type: 'dom9' };
    }
    if (extension === 'add9') {
      return { ...chord, type: 'add9' };
    }
    if (extension === 'sus4') {
      return { ...chord, type: 'sus4' };
    }
  }
  
  return chord;
}

function adaptChordVoicings(chords: Chord[], targetGenre: MusicGenre, intensity: number): Chord[] {
  if (intensity < 0.3) return chords;
  
  return chords.map(chord => {
    if (Math.random() < intensity * 0.5) {
      return styleChord(chord, targetGenre);
    }
    return chord;
  });
}

function transferInstruments(sourceInstruments: string[], targetGenre: MusicGenre, intensity: number): string[] {
  const targetPreset = getGenrePreset(targetGenre);
  const result: string[] = [];
  
  for (const sourceInst of sourceInstruments) {
    const mapped = mapInstrument(sourceInst, targetGenre);
    
    if (mapped && Math.random() < intensity) {
      result.push(...mapped);
    } else if (Math.random() < (1 - intensity)) {
      result.push(sourceInst);
    }
  }
  
  const targetInsts = [
    ...targetPreset.instruments.melody,
    ...targetPreset.instruments.harmony,
    ...targetPreset.instruments.rhythm,
    ...targetPreset.instruments.bass
  ];
  
  for (const targetInst of targetInsts) {
    if (!result.includes(targetInst) && Math.random() < intensity * 0.3) {
      result.push(targetInst);
    }
  }
  
  return [...new Set(result)].slice(0, 10);
}

function mapInstrument(instrument: string, targetGenre: MusicGenre): string[] | null {
  const lowerInst = instrument.toLowerCase();
  
  for (const [category, mappings] of Object.entries(INSTRUMENT_MAPPINGS)) {
    if (lowerInst.includes(category)) {
      return mappings[targetGenre] || mappings.pop;
    }
  }
  
  return null;
}

function transferEnergyProfile(
  sourceProfile: number[],
  targetPreset: GenrePreset,
  intensity: number
): number[] {
  if (sourceProfile.length === 0) {
    return generateDefaultEnergyProfile(targetPreset);
  }
  
  const targetProfile = generateDefaultEnergyProfile(targetPreset);
  const result: number[] = [];
  
  for (let i = 0; i < Math.max(sourceProfile.length, targetProfile.length); i++) {
    const sourceVal = sourceProfile[i] || 0.5;
    const targetVal = targetProfile[i % targetProfile.length] || 0.5;
    result.push(Math.round((sourceVal * (1 - intensity) + targetVal * intensity) * 100) / 100);
  }
  
  return result;
}

function generateDefaultEnergyProfile(preset: GenrePreset): number[] {
  const sections = preset.defaultSections;
  const profile: number[] = [];
  
  sections.forEach(section => {
    const profileData = preset.sectionEmotionProfile[section];
    if (profileData) {
      const bars = 8;
      for (let bar = 0; bar < bars; bar++) {
        const ratio = bar / bars;
        let energy: number;
        
        switch (profileData.tensionArc) {
          case 'exponential':
            energy = profileData.energyStart + (profileData.energyEnd - profileData.energyStart) * (ratio * ratio);
            break;
          case 's_shape':
            const k = 6;
            const x = ratio * 2 - 1;
            energy = profileData.energyStart + (profileData.energyEnd - profileData.energyStart) * (1 / (1 + Math.exp(-k * x)));
            break;
          case 'wave':
            energy = profileData.energyStart + (profileData.energyEnd - profileData.energyStart) * (Math.sin(ratio * Math.PI * 2) * 0.3 + 0.7);
            break;
          default:
            energy = profileData.energyStart + (profileData.energyEnd - profileData.energyStart) * ratio;
        }
        
        profile.push(Math.round(energy * 100) / 100);
      }
    }
  });
  
  return profile;
}

function transferStructure(
  sourceStructure: SectionType[],
  targetPreset: GenrePreset,
  intensity: number
): SectionType[] {
  if (sourceStructure.length === 0 || intensity < 0.3) {
    return [...targetPreset.defaultSections];
  }
  
  const result: SectionType[] = [];
  const targetStructure = targetPreset.defaultSections;
  
  for (let i = 0; i < Math.max(sourceStructure.length, targetStructure.length); i++) {
    const sourceType = sourceStructure[i];
    const targetType = targetStructure[i % targetStructure.length];
    
    if (sourceType && Math.random() < (1 - intensity)) {
      result.push(sourceType);
    } else {
      result.push(targetType);
    }
  }
  
  return result;
}

function generateTransferMap(
  sourceInstruments: string[],
  targetInstruments: string[],
  sourceChords: Chord[],
  targetChords: Chord[],
  targetGenre: MusicGenre
): TransferMapping[] {
  const mappings: TransferMapping[] = [];
  
  for (const sourceInst of sourceInstruments) {
    const mapped = mapInstrument(sourceInst, targetGenre);
    if (mapped) {
      for (const targetInst of mapped) {
        if (targetInstruments.includes(targetInst)) {
          mappings.push({
            source: sourceInst,
            target: targetInst,
            type: 'instrument',
            confidence: 0.7,
          });
        }
      }
    }
  }
  
  for (let i = 0; i < Math.min(sourceChords.length, targetChords.length); i++) {
    const sourceChord = `${sourceChords[i].root} ${sourceChords[i].type}`;
    const targetChord = `${targetChords[i].root} ${targetChords[i].type}`;
    
    if (sourceChord !== targetChord) {
      mappings.push({
        source: sourceChord,
        target: targetChord,
        type: 'chord',
        confidence: 0.6,
      });
    }
  }
  
  return mappings;
}

export function createCloneConfig(
  referenceGenre: MusicGenre,
  targetGenre: MusicGenre,
  intensity: number = 0.7
): StyleTransferConfig {
  return {
    referenceStyle: referenceGenre,
    targetStyle: targetGenre,
    transferIntensity: intensity,
    preserveChords: false,
    preserveBPM: false,
    preserveKey: false,
  };
}

export function cloneArtistStyle(artistName: string): StyleTransferConfig {
  const artistStyles: Record<string, { reference: MusicGenre; target: MusicGenre; intensity: number }> = {
    '周杰伦': { reference: 'pop', target: 'chinese', intensity: 0.6 },
    '林俊杰': { reference: 'pop', target: 'rnb', intensity: 0.5 },
    'Taylor Swift': { reference: 'pop', target: 'folk', intensity: 0.4 },
    'Eminem': { reference: 'hiphop', target: 'pop', intensity: 0.5 },
    'BTS': { reference: 'pop', target: 'electronic', intensity: 0.6 },
    'Coldplay': { reference: 'rock', target: 'pop', intensity: 0.5 },
    'Ed Sheeran': { reference: 'folk', target: 'pop', intensity: 0.5 },
    'Adele': { reference: 'pop', target: 'rnb', intensity: 0.4 },
  };
  
  const config = artistStyles[artistName] || { reference: 'pop', target: 'pop', intensity: 0.5 };
  
  return createCloneConfig(config.reference, config.target, config.intensity);
}
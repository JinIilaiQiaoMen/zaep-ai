import {
  Note,
  Chord,
  NoteName,
  ScaleType,
  SectionType,
  InstrumentType,
  ArrangementLayer,
  DynamicMarking,
  DYNAMIC_VELOCITY_MAP,
  getChordNotes,
  getScaleNotes,
  noteToMidi,
  midiToNote,
  InstrumentTrack,
} from './music-theory';
import type { MelodyStyle, SectionMelody, MelodyNote } from './melody-generator';
import type { RhythmSection } from './rhythm-arranger';

export interface ArrangedSection {
  sectionType: SectionType;
  name: string;
  bars: number;
  tracks: InstrumentTrack[];
  activeLayers: ArrangementLayer[];
  dynamic: DynamicMarking;
  energyLevel: number;
  textureDensity: number;
}

export interface ArrangementConfig {
  style: MelodyStyle;
  totalSections: number;
  buildStrategy: 'gradual' | 'sudden' | 'wave';
  maxLayers: number;
}

const LAYER_INSTRUMENTS: Record<ArrangementLayer, InstrumentType[]> = {
  foundation: ['bass', 'drums'],
  rhythm: ['acoustic_guitar', 'electric_guitar', 'piano'],
  harmony: ['synth_pad', 'strings', 'piano'],
  melody: ['synth_lead', 'electric_guitar', 'piano', 'vocals'],
  ornament: ['percussion', 'brass', 'woodwind'],
  fx: ['synth_pad'],
};

const SECTION_LAYER_PROGRESSION: Record<SectionType, ArrangementLayer[]> = {
  intro: ['foundation'],
  verse: ['foundation', 'rhythm'],
  pre_chorus: ['foundation', 'rhythm', 'harmony'],
  chorus: ['foundation', 'rhythm', 'harmony', 'melody'],
  bridge: ['foundation', 'harmony', 'melody'],
  outro: ['foundation', 'harmony'],
  solo: ['foundation', 'rhythm', 'melody', 'ornament'],
  interlude: ['foundation', 'harmony'],
};

const SECTION_ENERGY: Record<SectionType, number> = {
  intro: 0.2,
  verse: 0.4,
  pre_chorus: 0.6,
  chorus: 0.9,
  bridge: 0.7,
  outro: 0.3,
  solo: 0.8,
  interlude: 0.5,
};

export function getSectionInstrumentation(
  sectionType: SectionType,
  style: MelodyStyle,
  energy: number
): InstrumentType[] {
  const layers = SECTION_LAYER_PROGRESSION[sectionType] || SECTION_LAYER_PROGRESSION.verse;
  const instruments: InstrumentType[] = [];

  for (const layer of layers) {
    const layerInstruments = LAYER_INSTRUMENTS[layer];
    const numInstruments = Math.max(1, Math.ceil(energy * layerInstruments.length));
    instruments.push(...layerInstruments.slice(0, numInstruments));
  }

  return instruments;
}

export function generateBassLine(
  chords: Chord[],
  bars: number,
  style: MelodyStyle,
  key: NoteName,
  scale: ScaleType
): Note[] {
  const notes: Note[] = [];
  let currentTime = 0;

  const stylePatterns: Record<MelodyStyle, number[]> = {
    pop: [0, 2, 2.5, 3],
    rock: [0, 1, 2, 3],
    ballad: [0, 2],
    electronic: [0, 1, 2, 3],
    folk: [0, 2],
    rnb: [0, 0.75, 2, 2.75],
    hiphop: [0, 1.5, 2, 3.5],
  };

  const pattern = stylePatterns[style] || stylePatterns.pop;

  for (let bar = 0; bar < bars; bar++) {
    const chord = chords[bar % chords.length];
    const chordNotes = getChordNotes(chord, 2);
    const rootNote = chordNotes[0];

    pattern.forEach((beat, i) => {
      const noteIndex = i % chordNotes.length;
      const note = chordNotes[noteIndex];
      const velocity = i === 0 ? 80 : 60;

      notes.push({
        ...note,
        octave: 2,
        duration: 0.8,
        velocity,
        startTime: currentTime + beat,
      });
    });

    currentTime += 4;
  }

  return notes;
}

export function generateHarmonyTrack(
  chords: Chord[],
  bars: number,
  instrument: InstrumentType,
  style: MelodyStyle,
  dynamic: DynamicMarking
): Note[] {
  const notes: Note[] = [];
  let currentTime = 0;
  const baseVelocity = DYNAMIC_VELOCITY_MAP[dynamic];

  const strumPatterns: Record<MelodyStyle, number[]> = {
    pop: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    rock: [0, 1, 2, 3],
    ballad: [0, 2],
    electronic: [0, 1, 2, 3],
    folk: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    rnb: [0, 0.75, 2, 2.75],
    hiphop: [0, 2],
  };

  const pattern = strumPatterns[style] || strumPatterns.pop;

  for (let bar = 0; bar < bars; bar++) {
    const chord = chords[bar % chords.length];
    const chordNotes = getChordNotes(chord, 4);

    pattern.forEach((beat, i) => {
      const velocity = baseVelocity * (i % 2 === 0 ? 1 : 0.7);
      
      chordNotes.forEach((note, noteIdx) => {
        const strumOffset = noteIdx * 0.02;
        notes.push({
          ...note,
          duration: 0.5,
          velocity: Math.round(velocity * (1 - noteIdx * 0.1)),
          startTime: currentTime + beat + strumOffset,
        });
      });
    });

    currentTime += 4;
  }

  return notes;
}

export function generateMelodyInstrumentTrack(
  sectionMelody: SectionMelody,
  instrument: InstrumentType,
  dynamic: DynamicMarking
): Note[] {
  const notes: Note[] = [];
  const baseVelocity = DYNAMIC_VELOCITY_MAP[dynamic];

  for (const phrase of sectionMelody.phrases) {
    for (const note of phrase.notes) {
      const velocityRatio = note.velocity / DYNAMIC_VELOCITY_MAP[phrase.dynamic];
      const adjustedVelocity = Math.round(baseVelocity * velocityRatio);

      notes.push({
        name: note.name,
        octave: note.octave,
        duration: note.duration,
        velocity: adjustedVelocity,
        startTime: note.startTime,
      });
    }
  }

  return notes;
}

export function generateOrnamentTrack(
  chords: Chord[],
  bars: number,
  instrument: InstrumentType,
  style: MelodyStyle,
  energy: number
): Note[] {
  const notes: Note[] = [];
  let currentTime = 0;

  const scaleNotes = getScaleNotes(chords[0].root, 'major', 5, 1);

  for (let bar = 0; bar < bars; bar++) {
    const chord = chords[bar % chords.length];
    const chordNotes = getChordNotes(chord, 5);

    if (Math.random() < energy * 0.6) {
      const note = chordNotes[Math.floor(Math.random() * chordNotes.length)];
      const beat = Math.random() * 3.5;

      notes.push({
        ...note,
        octave: 5,
        duration: 0.3,
        velocity: Math.round(50 + energy * 30),
        startTime: currentTime + beat,
      });
    }

    currentTime += 4;
  }

  return notes;
}

export function arrangeSection(
  sectionType: SectionType,
  sectionName: string,
  bars: number,
  chords: Chord[],
  sectionMelody: SectionMelody,
  rhythmSection: RhythmSection,
  config: ArrangementConfig,
  key: NoteName,
  scale: ScaleType,
  baseDynamic: DynamicMarking
): ArrangedSection {
  const tracks: InstrumentTrack[] = [];
  const layers = SECTION_LAYER_PROGRESSION[sectionType] || SECTION_LAYER_PROGRESSION.verse;
  const energy = SECTION_ENERGY[sectionType];

  if (layers.includes('foundation')) {
    const bassNotes = generateBassLine(chords, bars, config.style, key, scale);
    tracks.push({
      name: 'Bass',
      instrument: 'bass',
      notes: bassNotes,
      volume: 0.7 + energy * 0.2,
      pan: 0,
      muted: false,
    });
  }

  if (layers.includes('rhythm')) {
    const rhythmInstruments: InstrumentType[] = ['acoustic_guitar', 'piano'];
    const inst = rhythmInstruments[Math.floor(Math.random() * rhythmInstruments.length)];
    const harmonyNotes = generateHarmonyTrack(chords, bars, inst, config.style, baseDynamic);
    tracks.push({
      name: inst === 'piano' ? 'Rhythm Piano' : 'Rhythm Guitar',
      instrument: inst,
      notes: harmonyNotes,
      volume: 0.5 + energy * 0.2,
      pan: -0.3,
      muted: false,
    });
  }

  if (layers.includes('harmony')) {
    const padNotes = generateHarmonyTrack(chords, bars, 'synth_pad', config.style, baseDynamic);
    tracks.push({
      name: 'Synth Pad',
      instrument: 'synth_pad',
      notes: padNotes,
      volume: 0.3 + energy * 0.2,
      pan: 0,
      muted: false,
    });
  }

  if (layers.includes('melody') && sectionMelody) {
    const leadNotes = generateMelodyInstrumentTrack(sectionMelody, 'synth_lead', baseDynamic);
    tracks.push({
      name: 'Lead Melody',
      instrument: 'synth_lead',
      notes: leadNotes,
      volume: 0.6 + energy * 0.3,
      pan: 0.2,
      muted: false,
    });
  }

  if (layers.includes('ornament') && energy > 0.6) {
    const ornamentNotes = generateOrnamentTrack(chords, bars, 'percussion', config.style, energy);
    tracks.push({
      name: 'Percussion',
      instrument: 'percussion',
      notes: ornamentNotes,
      volume: 0.4 + energy * 0.2,
      pan: 0.4,
      muted: false,
    });
  }

  const textureDensity = tracks.length / 6;

  return {
    sectionType,
    name: sectionName,
    bars,
    tracks,
    activeLayers: layers,
    dynamic: baseDynamic,
    energyLevel: energy,
    textureDensity,
  };
}

export function createBuildUp(
  fromSection: ArrangedSection,
  toSection: ArrangedSection,
  transitionBars: number
): ArrangedSection {
  const tracks: InstrumentTrack[] = [];

  for (const track of toSection.tracks) {
    const buildNotes: Note[] = [];
    const startVolume = fromSection.energyLevel;
    const endVolume = toSection.energyLevel;

    for (let bar = 0; bar < transitionBars; bar++) {
      const ratio = bar / transitionBars;
      const easedRatio = ratio * ratio;
      const barNotes = track.notes.filter(n => 
        (n.startTime || 0) >= bar * 4 && (n.startTime || 0) < (bar + 1) * 4
      ).map(note => ({
        ...note,
        velocity: Math.round(note.velocity * (startVolume + (endVolume - startVolume) * easedRatio)),
      }));
      buildNotes.push(...barNotes);
    }

    tracks.push({
      ...track,
      notes: buildNotes,
    });
  }

  return {
    ...toSection,
    name: `Transition: ${fromSection.name} → ${toSection.name}`,
    bars: transitionBars,
    tracks,
    textureDensity: (fromSection.textureDensity + toSection.textureDensity) / 2,
  };
}

export function calculateTextureDynamics(
  sections: ArrangedSection[]
): { sectionIndex: number; dynamicChange: number }[] {
  const changes: { sectionIndex: number; dynamicChange: number }[] = [];

  for (let i = 1; i < sections.length; i++) {
    const prev = sections[i - 1];
    const curr = sections[i];
    const change = curr.energyLevel - prev.energyLevel;
    changes.push({ sectionIndex: i, dynamicChange: change });
  }

  return changes;
}

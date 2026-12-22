import {
  Note,
  Chord,
  NoteName,
  ScaleType,
  SectionType,
  DynamicMarking,
  DYNAMIC_VELOCITY_MAP,
  InstrumentTrack,
} from './music-theory';
import type { MelodyPhrase, SectionMelody, MelodyNote } from './melody-generator';
import type { RhythmSection, DrumHit } from './rhythm-arranger';
import type { ArrangedSection } from './arrangement';

export type DynamicsDimension = 'rhythm' | 'melody' | 'harmony' | 'timbre';

export interface DynamicsControl {
  dimension: DynamicsDimension;
  intensity: number;
  variationRate: number;
  pattern: 'steady' | 'crescendo' | 'decrescendo' | 'wave' | 'pulse' | 'random';
}

export interface CadencePoint {
  bar: number;
  beat: number;
  type: 'strong' | 'weak' | 'half' | 'perfect' | 'plagal' | 'deceptive';
  tension: number;
  release: number;
}

export interface TensionArc {
  sectionName: string;
  startTension: number;
  peakTension: number;
  endTension: number;
  peakPosition: number;
  curveType: 'linear' | 'exponential' | 'sigmoid' | 'wave';
}

export interface DynamicsLayer {
  name: string;
  dimension: DynamicsDimension;
  keyPoints: Array<{ position: number; value: number }>;
  interpolation: 'linear' | 'smooth' | 'step';
}

export interface GrooveModulation {
  type: 'push' | 'pull' | 'drag' | 'layback';
  amount: number;
  bar: number;
  beat: number;
  duration: number;
}

export interface TexturalChange {
  bar: number;
  type: 'build_up' | 'break_down' | 'drop' | 'fill' | 'silence';
  duration: number;
  layersAdded: string[];
  layersRemoved: string[];
  impact: number;
}

export interface DynamicExpression {
  position: number;
  type: DynamicMarking | 'cresc' | 'decresc' | 'sfz' | 'fp';
  duration?: number;
  intensity: number;
}

export interface TensionArcWithBars extends TensionArc {
  bars: number;
}

export function generateTensionArc(
  sectionType: SectionType,
  bars: number,
  baseTension: number = 0.5
): TensionArcWithBars {
  const arcs: Record<SectionType, Partial<TensionArc>> = {
    intro: {
      startTension: 0.2,
      peakTension: 0.4,
      endTension: 0.4,
      peakPosition: 0.8,
      curveType: 'exponential',
    },
    verse: {
      startTension: 0.3,
      peakTension: 0.6,
      endTension: 0.5,
      peakPosition: 0.7,
      curveType: 'sigmoid',
    },
    pre_chorus: {
      startTension: 0.5,
      peakTension: 0.85,
      endTension: 0.85,
      peakPosition: 1.0,
      curveType: 'exponential',
    },
    chorus: {
      startTension: 0.8,
      peakTension: 0.95,
      endTension: 0.7,
      peakPosition: 0.6,
      curveType: 'wave',
    },
    bridge: {
      startTension: 0.6,
      peakTension: 0.9,
      endTension: 0.8,
      peakPosition: 0.8,
      curveType: 'sigmoid',
    },
    outro: {
      startTension: 0.6,
      peakTension: 0.5,
      endTension: 0.2,
      peakPosition: 0.2,
      curveType: 'exponential',
    },
    solo: {
      startTension: 0.7,
      peakTension: 1.0,
      endTension: 0.6,
      peakPosition: 0.7,
      curveType: 'wave',
    },
    interlude: {
      startTension: 0.5,
      peakTension: 0.6,
      endTension: 0.5,
      peakPosition: 0.5,
      curveType: 'wave',
    },
  };

  const arc = arcs[sectionType] || arcs.verse;
  return {
    sectionName: sectionType,
    startTension: Math.min(1, Math.max(0, (arc.startTension || 0.5) * baseTension * 1.2)),
    peakTension: Math.min(1, Math.max(0, (arc.peakTension || 0.7) * (baseTension * 0.5 + 0.5))),
    endTension: Math.min(1, Math.max(0, (arc.endTension || 0.5) * baseTension * 1.2)),
    peakPosition: arc.peakPosition || 0.5,
    curveType: arc.curveType || 'sigmoid',
    bars,
  };
}

export function calculateTensionAtPosition(
  arc: TensionArcWithBars,
  bar: number,
  beat: number = 0
): number {
  const position = (bar + beat / 4) / arc.bars;
  let tension: number;

  switch (arc.curveType) {
    case 'linear': {
      if (position <= arc.peakPosition) {
        const ratio = position / arc.peakPosition;
        tension = arc.startTension + (arc.peakTension - arc.startTension) * ratio;
      } else {
        const ratio = (position - arc.peakPosition) / (1 - arc.peakPosition);
        tension = arc.peakTension + (arc.endTension - arc.peakTension) * ratio;
      }
      break;
    }
    case 'exponential': {
      if (position <= arc.peakPosition) {
        const ratio = position / arc.peakPosition;
        const eased = ratio * ratio;
        tension = arc.startTension + (arc.peakTension - arc.startTension) * eased;
      } else {
        const ratio = (position - arc.peakPosition) / (1 - arc.peakPosition);
        const eased = 1 - (1 - ratio) * (1 - ratio);
        tension = arc.peakTension + (arc.endTension - arc.peakTension) * eased;
      }
      break;
    }
    case 'sigmoid': {
      const k = 10;
      const x = position * 2 - 1;
      const sigmoid = 1 / (1 + Math.exp(-k * x));
      tension = arc.startTension + (arc.endTension - arc.startTension) * sigmoid;
      break;
    }
    case 'wave': {
      const wave = Math.sin(position * Math.PI * 2) * 0.3 + 0.7;
      const base = arc.startTension + (arc.endTension - arc.startTension) * position;
      tension = base * wave;
      break;
    }
    default:
      tension = arc.startTension + (arc.endTension - arc.startTension) * position;
  }

  return Math.min(1, Math.max(0, tension));
}

export function applyRhythmDynamics(
  hits: DrumHit[],
  arc: TensionArcWithBars,
  bars: number
): DrumHit[] {
  return hits.map(hit => {
    const bar = Math.floor((hit.startTime || 0) / 4);
    const beat = (hit.startTime || 0) % 4;
    const tension = calculateTensionAtPosition(arc, bar, beat);

    let velocityMultiplier = 0.7 + tension * 0.6;

    if (hit.type === 'kick' && beat % 2 === 0) {
      velocityMultiplier *= 1.1 + tension * 0.2;
    }

    if (hit.type === 'snare' && (beat === 1 || beat === 3)) {
      velocityMultiplier *= 1.0 + tension * 0.3;
    }

    if (hit.type === 'hihat') {
      velocityMultiplier *= 0.9 + tension * 0.2;
    }

    return {
      ...hit,
      velocity: Math.min(127, Math.max(20, Math.round(hit.velocity * velocityMultiplier))),
    };
  });
}

export function applyMelodyDynamics(
  melodyNotes: MelodyNote[],
  arc: TensionArcWithBars,
  bars: number
): MelodyNote[] {
  return melodyNotes.map(note => {
    const bar = Math.floor((note.startTime || 0) / 4);
    const beat = (note.startTime || 0) % 4;
    const tension = calculateTensionAtPosition(arc, bar, beat);

    let velocityMultiplier = 0.6 + tension * 0.8;

    if (note.isAccented) {
      velocityMultiplier *= 1.2 + tension * 0.2;
    }

    if (note.phrasing === 'end') {
      velocityMultiplier *= 0.8 + (1 - tension) * 0.2;
    }

    return {
      ...note,
      velocity: Math.min(127, Math.max(20, Math.round(note.velocity * velocityMultiplier))),
    };
  });
}

export function applyTexturalDynamics(
  tracks: InstrumentTrack[],
  arc: TensionArcWithBars,
  bars: number
): InstrumentTrack[] {
  return tracks.map((track, trackIndex) => {
    const trackWeight = (trackIndex + 1) / tracks.length;
    const threshold = 1 - trackWeight * 0.5;

    const modulatedNotes = track.notes.map(note => {
      const bar = Math.floor((note.startTime || 0) / 4);
      const tension = calculateTensionAtPosition(arc, bar);

      let volumeMultiplier = 1;
      if (tension < threshold) {
        volumeMultiplier = tension / threshold;
      }

      return {
        ...note,
        velocity: Math.round(note.velocity * volumeMultiplier),
      };
    });

    return {
      ...track,
      notes: modulatedNotes,
      volume: track.volume * (0.5 + trackWeight * 0.5),
    };
  });
}

export function generateDynamicMarkings(
  arc: TensionArcWithBars,
  bars: number
): DynamicExpression[] {
  const markings: DynamicExpression[] = [];
  const dynamics: DynamicMarking[] = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];

  const clampIdx = (val: number) => Math.max(0, Math.min(dynamics.length - 1, Math.floor(val)));
  const startDynIdx = clampIdx(arc.startTension * (dynamics.length - 1));
  const peakDynIdx = clampIdx(arc.peakTension * (dynamics.length - 1));
  const endDynIdx = clampIdx(arc.endTension * (dynamics.length - 1));

  markings.push({
    position: 0,
    type: dynamics[startDynIdx],
    intensity: arc.startTension,
  });

  if (arc.peakPosition > 0.1 && arc.peakPosition < 0.9) {
    const peakBar = Math.floor(arc.peakPosition * bars);
    markings.push({
      position: peakBar,
      type: dynamics[peakDynIdx],
      intensity: arc.peakTension,
    });
  }

  if (startDynIdx < peakDynIdx) {
    markings.push({
      position: 0,
      type: 'cresc',
      duration: Math.floor(arc.peakPosition * bars),
      intensity: arc.peakTension - arc.startTension,
    });
  }

  if (peakDynIdx > endDynIdx) {
    markings.push({
      position: Math.floor(arc.peakPosition * bars),
      type: 'decresc',
      duration: Math.floor((1 - arc.peakPosition) * bars),
      intensity: arc.peakTension - arc.endTension,
    });
  }

  if (bars > 4) {
    for (let bar = 0; bar < bars; bar++) {
      const tension = calculateTensionAtPosition(arc, bar);
      const prevTension = bar > 0 ? calculateTensionAtPosition(arc, bar - 1) : tension;
      
      if (tension - prevTension > 0.3) {
        markings.push({
          position: bar,
          type: 'sfz',
          intensity: tension - prevTension,
        });
      }
    }
  }

  return markings.sort((a, b) => a.position - b.position);
}

export function generateCadencePoints(
  chords: Chord[],
  bars: number,
  arc: TensionArcWithBars
): CadencePoint[] {
  const points: CadencePoint[] = [];

  for (let bar = 0; bar < bars; bar += 2) {
    const tension = calculateTensionAtPosition(arc, bar);
    
    let type: CadencePoint['type'] = 'weak';
    if (tension > 0.8) type = 'strong';
    else if (tension > 0.6) type = 'half';
    else if (tension > 0.4) type = 'weak';
    else type = 'weak';

    points.push({
      bar,
      beat: 0,
      type,
      tension,
      release: 1 - tension,
    });
  }

  const finalTension = calculateTensionAtPosition(arc, bars - 1, 3);
  points.push({
    bar: bars - 1,
    beat: 3,
    type: finalTension > 0.7 ? 'perfect' : 'plagal',
    tension: finalTension,
    release: 1 - finalTension,
  });

  return points;
}

export function generateGrooveModulations(
  arc: TensionArcWithBars,
  bars: number,
  style: string
): GrooveModulation[] {
  const modulations: GrooveModulation[] = [];

  for (let bar = 0; bar < bars; bar++) {
    const tension = calculateTensionAtPosition(arc, bar);

    if (tension > 0.7) {
      modulations.push({
        type: 'push',
        amount: (tension - 0.7) * 0.05,
        bar,
        beat: 0,
        duration: 1,
      });
    }

    if (tension < 0.3) {
      modulations.push({
        type: 'layback',
        amount: (0.3 - tension) * 0.05,
        bar,
        beat: 0,
        duration: 1,
      });
    }
  }

  return modulations;
}

export function generateTexturalChanges(
  sections: Array<{ type: SectionType; bars: number }>,
  style: string
): TexturalChange[] {
  const changes: TexturalChange[] = [];
  let currentBar = 0;

  for (let i = 1; i < sections.length; i++) {
    const prevSection = sections[i - 1];
    const currSection = sections[i];
    currentBar += prevSection.bars;

    const transitionBar = currentBar - 1;

    if (prevSection.type === 'verse' && currSection.type === 'pre_chorus') {
      changes.push({
        bar: transitionBar,
        type: 'build_up',
        duration: 1,
        layersAdded: ['harmony'],
        layersRemoved: [],
        impact: 0.5,
      });
    }

    if (prevSection.type === 'pre_chorus' && currSection.type === 'chorus') {
      changes.push({
        bar: transitionBar,
        type: 'drop',
        duration: 0.5,
        layersAdded: ['melody', 'ornament'],
        layersRemoved: [],
        impact: 0.9,
      });
    }

    if (prevSection.type === 'chorus' && currSection.type === 'verse') {
      changes.push({
        bar: transitionBar,
        type: 'break_down',
        duration: 1,
        layersAdded: [],
        layersRemoved: ['melody', 'ornament', 'harmony'],
        impact: 0.7,
      });
    }

    if (prevSection.type === 'bridge' && currSection.type === 'chorus') {
      changes.push({
        bar: transitionBar,
        type: 'fill',
        duration: 0.5,
        layersAdded: ['melody', 'ornament', 'harmony', 'rhythm'],
        layersRemoved: [],
        impact: 1.0,
      });
    }
  }

  return changes;
}

export interface DynamicsResult {
  tensionArcs: (TensionArcWithBars)[];
  dynamicMarkings: DynamicExpression[];
  cadencePoints: CadencePoint[];
  grooveModulations: GrooveModulation[];
  texturalChanges: TexturalChange[];
}

export function applyFullDynamics(
  arrangedSections: ArrangedSection[],
  sectionMelodies: SectionMelody[],
  rhythmSections: RhythmSection[],
  style: string
): DynamicsResult {
  const tensionArcs: (TensionArcWithBars)[] = [];
  const allMarkings: DynamicExpression[] = [];
  const allCadences: CadencePoint[] = [];
  const allGrooveMods: GrooveModulation[] = [];

  let barOffset = 0;

  arrangedSections.forEach((section, i) => {
    const arc = generateTensionArc(section.sectionType, section.bars, section.energyLevel);
    tensionArcs.push(arc);

    const markings = generateDynamicMarkings(arc, section.bars);
    markings.forEach(m => {
      allMarkings.push({ ...m, position: m.position + barOffset });
    });

    if (sectionMelodies[i]) {
      const melody = sectionMelodies[i];
      melody.phrases.forEach(phrase => {
        phrase.notes = applyMelodyDynamics(phrase.notes, arc, section.bars);
      });
    }

    if (rhythmSections[i]) {
      const rhythm = rhythmSections[i];
      rhythm.tracks.forEach(track => {
        track.hits = applyRhythmDynamics(track.hits, arc, section.bars);
      });
    }

    section.tracks = applyTexturalDynamics(section.tracks, arc, section.bars);

    const cadences = generateCadencePoints(
      [],
      section.bars,
      arc
    );
    cadences.forEach(c => {
      allCadences.push({ ...c, bar: c.bar + barOffset });
    });

    const grooveMods = generateGrooveModulations(arc, section.bars, style);
    grooveMods.forEach(g => {
      allGrooveMods.push({ ...g, bar: g.bar + barOffset });
    });

    barOffset += section.bars;
  });

  const sectionInfos = arrangedSections.map(s => ({ type: s.sectionType, bars: s.bars }));
  const texturalChanges = generateTexturalChanges(sectionInfos, style);

  return {
    tensionArcs,
    dynamicMarkings: allMarkings,
    cadencePoints: allCadences,
    grooveModulations: allGrooveMods,
    texturalChanges,
  };
}

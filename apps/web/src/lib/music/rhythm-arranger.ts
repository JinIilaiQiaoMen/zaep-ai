import {
  Note,
  Chord,
  NoteName,
  ScaleType,
  DRUM_PATTERNS,
  DrumPattern,
  RHYTHM_PATTERNS,
  TimeSignature,
} from './music-theory';
import type { MelodyStyle } from './melody-generator';

export type DrumKit = 'acoustic' | 'electronic' | 'orchestral' | 'world' | 'minimal';

export interface DrumHit {
  type: 'kick' | 'snare' | 'hihat' | 'tom' | 'cymbal' | 'percussion';
  subType?: string;
  startTime: number;
  velocity: number;
  duration: number;
}

export interface RhythmTrack {
  name: string;
  hits: DrumHit[];
  pattern: DrumPattern;
  variation: number;
  fillPatterns: DrumHit[][];
}

export interface GrooveSettings {
  swingAmount: number;
  velocityVariation: number;
  timingVariation: number;
  humanize: number;
}

export interface RhythmSection {
  sectionType: string;
  drumKit: DrumKit;
  tracks: RhythmTrack[];
  bpmVariation: { min: number; max: number };
  energyLevel: number;
  fillBars: number[];
  groove: GrooveSettings;
}

export function selectDrumPattern(
  style: MelodyStyle,
  sectionType: string,
  energy: number
): DrumPattern {
  const patternsByStyle: Record<MelodyStyle, string[]> = {
    pop: ['basic_rock', 'four_on_floor', 'shuffle'],
    rock: ['basic_rock', 'breakbeat', 'syncopated_funk'],
    ballad: ['ballad', 'basic_rock'],
    electronic: ['four_on_floor', 'breakbeat', 'shuffle'],
    folk: ['ballad', 'basic_rock'],
    rnb: ['shuffle', 'syncopated_funk', 'basic_rock'],
    hiphop: ['breakbeat', 'syncopated_funk', 'four_on_floor'],
  };

  const patternNames = patternsByStyle[style] || patternsByStyle.pop;
  
  let index: number;
  if (sectionType === 'chorus') {
    index = Math.min(patternNames.length - 1, Math.floor(energy * patternNames.length * 0.8 + patternNames.length * 0.2));
  } else if (sectionType === 'verse') {
    index = Math.floor(energy * patternNames.length * 0.6);
  } else if (sectionType === 'intro' || sectionType === 'outro') {
    index = 0;
  } else if (sectionType === 'bridge') {
    index = Math.floor(patternNames.length / 2);
  } else {
    index = Math.floor(energy * patternNames.length);
  }

  const patternName = patternNames[Math.min(patternNames.length - 1, Math.max(0, index))];
  return DRUM_PATTERNS.find(p => p.name === patternName) || DRUM_PATTERNS[0];
}

export function addSwing(hits: DrumHit[], swingAmount: number): DrumHit[] {
  return hits.map(hit => {
    const beatFraction = hit.startTime % 1;
    const beatBase = Math.floor(hit.startTime);
    
    if (beatFraction > 0.25 && beatFraction < 0.75) {
      const swingOffset = (beatFraction - 0.5) * swingAmount * 0.2;
      return {
        ...hit,
        startTime: beatBase + beatFraction + swingOffset,
      };
    }
    return hit;
  });
}

export function humanizeRhythm(
  hits: DrumHit[],
  settings: GrooveSettings
): DrumHit[] {
  return hits.map(hit => {
    const timingOffset = (Math.random() - 0.5) * settings.timingVariation * 0.05;
    const velocityChange = (Math.random() - 0.5) * settings.velocityVariation * 20;
    
    return {
      ...hit,
      startTime: Math.max(0, hit.startTime + timingOffset),
      velocity: Math.max(20, Math.min(127, hit.velocity + velocityChange)),
    };
  });
}

export function createDrumFill(
  basePattern: DrumPattern,
  intensity: number,
  barLength: number = 1
): DrumHit[] {
  const fills: DrumHit[] = [];
  const numHits = Math.floor(8 + intensity * 16);
  
  for (let i = 0; i < numHits; i++) {
    const startTime = (i / numHits) * barLength;
    const velocity = 60 + Math.random() * 40 + intensity * 20;
    
    let type: DrumHit['type'] = 'hihat';
    const rand = Math.random();
    if (rand < 0.1 + intensity * 0.2) {
      type = 'kick';
    } else if (rand < 0.3 + intensity * 0.2) {
      type = 'snare';
    } else if (rand < 0.6) {
      type = 'tom';
    } else if (rand < 0.8) {
      type = 'cymbal';
    }
    
    fills.push({
      type,
      startTime,
      velocity,
      duration: 0.1,
    });
  }
  
  return fills.sort((a, b) => a.startTime - b.startTime);
}

export function generateRhythmSection(
  style: MelodyStyle,
  sectionType: string,
  energy: number,
  baseBpm: number,
  bars: number,
  timeSignature: TimeSignature
): RhythmSection {
  const pattern = selectDrumPattern(style, sectionType, energy);
  
  const groove: GrooveSettings = {
    swingAmount: style === 'rnb' ? 0.5 : 0.2,
    velocityVariation: 0.3 + energy * 0.3,
    timingVariation: 0.2 + (1 - energy) * 0.3,
    humanize: 0.3,
  };

  const tracks: RhythmTrack[] = [];
  
  let drumKit: DrumKit = 'acoustic';
  if (style === 'electronic') drumKit = 'electronic';
  if (style === 'folk') drumKit = 'minimal';
  
  const mainHits: DrumHit[] = [];
  
  for (let bar = 0; bar < bars; bar++) {
    const barOffset = bar * timeSignature.beats;
    
    pattern.kick.forEach(beat => {
      mainHits.push({
        type: 'kick',
        startTime: barOffset + beat,
        velocity: 90 + energy * 20,
        duration: 0.1,
      });
    });
    
    pattern.snare.forEach(beat => {
      mainHits.push({
        type: 'snare',
        startTime: barOffset + beat,
        velocity: 80 + energy * 25,
        duration: 0.15,
      });
    });
    
    pattern.hihat.forEach(beat => {
      const velocity = 50 + (beat % 1 === 0 ? 10 : 0) + energy * 15;
      mainHits.push({
        type: 'hihat',
        subType: beat % 1 === 0 ? 'closed' : 'open',
        startTime: barOffset + beat,
        velocity,
        duration: 0.05,
      });
    });
  }

  const fillBars: number[] = [];
  const fillPatterns: DrumHit[][] = [];
  
  if (bars > 2 && energy > 0.5) {
    const fillBar = bars - 1;
    fillBars.push(fillBar);
    fillPatterns.push(createDrumFill(pattern, energy));
  }

  let processedHits = mainHits;
  if (groove.swingAmount > 0) {
    processedHits = addSwing(processedHits, groove.swingAmount);
  }
  if (groove.humanize > 0) {
    processedHits = humanizeRhythm(processedHits, groove);
  }

  tracks.push({
    name: 'drum_main',
    hits: processedHits,
    pattern,
    variation: energy,
    fillPatterns,
  });

  if (energy > 0.6 && sectionType === 'chorus') {
    const percHits: DrumHit[] = [];
    for (let bar = 0; bar < bars; bar++) {
      const barOffset = bar * timeSignature.beats;
      for (let b = 0; b < timeSignature.beats; b += 2) {
        percHits.push({
          type: 'percussion',
          subType: 'shaker',
          startTime: barOffset + b,
          velocity: 50 + energy * 20,
          duration: 0.1,
        });
      }
    }
    tracks.push({
      name: 'percussion',
      hits: percHits,
      pattern: { name: 'perc', kick: [], snare: [], hihat: [], description: '' },
      variation: energy * 0.5,
      fillPatterns: [],
    });
  }

  const bpmVariation = {
    min: baseBpm - (1 - energy) * 5,
    max: baseBpm + energy * 5,
  };

  return {
    sectionType,
    drumKit,
    tracks,
    bpmVariation,
    energyLevel: energy,
    fillBars,
    groove,
  };
}

export function createSyncopation(
  baseHits: DrumHit[],
  intensity: number
): DrumHit[] {
  const syncopated: DrumHit[] = [];
  
  for (const hit of baseHits) {
    syncopated.push(hit);
    
    if (Math.random() < intensity * 0.4 && hit.type === 'hihat') {
      const offset = (Math.random() > 0.5 ? 1 : -1) * 0.25;
      syncopated.push({
        ...hit,
        type: 'kick',
        startTime: hit.startTime + offset,
        velocity: hit.velocity * 0.6,
      });
    }
    
    if (Math.random() < intensity * 0.3 && hit.type === 'snare') {
      syncopated.push({
        ...hit,
        startTime: hit.startTime + 0.5,
        velocity: hit.velocity * 0.5,
        type: 'hihat',
      });
    }
  }
  
  return syncopated.sort((a, b) => a.startTime - b.startTime);
}

export function createTempoRamp(
  startBpm: number,
  endBpm: number,
  durationBars: number,
  beatsPerBar: number
): number[] {
  const bpmChanges: number[] = [];
  const totalBeats = durationBars * beatsPerBar;
  
  for (let i = 0; i <= totalBeats; i++) {
    const ratio = i / totalBeats;
    const eased = ratio < 0.5
      ? 2 * ratio * ratio
      : 1 - Math.pow(-2 * ratio + 2, 2) / 2;
    bpmChanges.push(startBpm + (endBpm - startBpm) * eased);
  }
  
  return bpmChanges;
}

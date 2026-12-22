import type { SectionType, DynamicMarking } from './music-theory';

export type MusicGenre = 'pop' | 'ballad' | 'electronic' | 'chinese' | 'rock' | 'folk' | 'rnb' | 'hiphop';

export interface GenrePreset {
  name: string;
  nameZh: string;
  description: string;
  bpmRange: { min: number; max: number; default: number };
  defaultKey: string;
  defaultScale: 'major' | 'minor';
  timeSignature: { beats: number; beatUnit: number };
  dynamicRange: { min: DynamicMarking; max: DynamicMarking };
  defaultSections: SectionType[];
  sectionEmotionProfile: Record<SectionType, SectionEmotionProfile>;
  instruments: InstrumentLayers;
  chordProgressions: Record<string, string[]>;
  melodyStyle: MelodyStyleProfile;
  rhythmStyle: RhythmStyleProfile;
  arrangementStyle: ArrangementStyleProfile;
}

export interface SectionEmotionProfile {
  energyStart: number;
  energyEnd: number;
  tensionArc: 'linear' | 'exponential' | 's_shape' | 'wave' | 'arch';
  melodyContour: 'ascending' | 'descending' | 'arch' | 'wave' | 'flat';
  dynamicStart: DynamicMarking;
  dynamicEnd: DynamicMarking;
  noteDensity: number;
}

export interface InstrumentLayers {
  melody: string[];
  harmony: string[];
  rhythm: string[];
  bass: string[];
  effects: string[];
  bySection: Record<SectionType, string[]>;
}

export interface MelodyStyleProfile {
  contour: string;
  range: { min: number; max: number };
  ornamentDensity: number;
  syncopation: number;
  stepwiseMotion: number;
}

export interface RhythmStyleProfile {
  drumPattern: string;
  kickDensity: number;
  snareDensity: number;
  hihatDensity: number;
  swingAmount: number;
  syncopation: number;
}

export interface ArrangementStyleProfile {
  introLayers: number;
  verseLayers: number;
  preChorusLayers: number;
  chorusLayers: number;
  bridgeLayers: number;
  outroLayers: number;
  buildStrategy: 'gradual' | 'sudden' | 'wave';
}

const DYNAMIC_MARKS: DynamicMarking[] = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];

function dyn(level: number): DynamicMarking {
  const idx = Math.max(0, Math.min(DYNAMIC_MARKS.length - 1, level));
  return DYNAMIC_MARKS[idx];
}

const BASE_SECTIONS: SectionType[] = [
  'intro', 'verse', 'pre_chorus', 'chorus',
  'verse', 'pre_chorus', 'chorus', 'bridge',
  'chorus', 'outro'
];

const POP_PRESET: GenrePreset = {
  name: 'pop',
  nameZh: '流行抒情',
  description: '情感递进的流行抒情，主歌克制→副歌爆发→桥段释然→终副歌升华',
  bpmRange: { min: 70, max: 95, default: 78 },
  defaultKey: 'Bb',
  defaultScale: 'major',
  timeSignature: { beats: 4, beatUnit: 4 },
  dynamicRange: { min: 'pp', max: 'ff' },
  defaultSections: BASE_SECTIONS,
  sectionEmotionProfile: {
    intro: {
      energyStart: 0.15, energyEnd: 0.25, tensionArc: 'linear',
      melodyContour: 'flat', dynamicStart: dyn(1), dynamicEnd: dyn(2),
      noteDensity: 0.2,
    },
    verse: {
      energyStart: 0.25, energyEnd: 0.45, tensionArc: 'linear',
      melodyContour: 'wave', dynamicStart: dyn(2), dynamicEnd: dyn(3),
      noteDensity: 0.5,
    },
    pre_chorus: {
      energyStart: 0.45, energyEnd: 0.75, tensionArc: 'exponential',
      melodyContour: 'ascending', dynamicStart: dyn(3), dynamicEnd: dyn(5),
      noteDensity: 0.65,
    },
    chorus: {
      energyStart: 0.8, energyEnd: 0.95, tensionArc: 'arch',
      melodyContour: 'arch', dynamicStart: dyn(6), dynamicEnd: dyn(7),
      noteDensity: 0.85,
    },
    bridge: {
      energyStart: 0.4, energyEnd: 0.85, tensionArc: 's_shape',
      melodyContour: 'wave', dynamicStart: dyn(2), dynamicEnd: dyn(6),
      noteDensity: 0.6,
    },
    outro: {
      energyStart: 0.6, energyEnd: 0.1, tensionArc: 'exponential',
      melodyContour: 'descending', dynamicStart: dyn(5), dynamicEnd: dyn(0),
      noteDensity: 0.3,
    },
    solo: {
      energyStart: 0.7, energyEnd: 0.9, tensionArc: 'arch',
      melodyContour: 'arch', dynamicStart: dyn(5), dynamicEnd: dyn(7),
      noteDensity: 0.8,
    },
    interlude: {
      energyStart: 0.5, energyEnd: 0.7, tensionArc: 'linear',
      melodyContour: 'wave', dynamicStart: dyn(4), dynamicEnd: dyn(5),
      noteDensity: 0.5,
    },
  },
  instruments: {
    melody: ['Piano', 'Acoustic Guitar', 'Synth Lead', 'String Ensemble'],
    harmony: ['Piano', 'Pad', 'Acoustic Guitar', 'Electric Piano'],
    rhythm: ['Kick', 'Snare', 'Hi-Hat', 'Tambourine'],
    bass: ['Electric Bass', 'Synth Bass'],
    effects: ['Reverb', 'Delay', 'Ambient Pad'],
    bySection: {
      intro: ['Piano'],
      verse: ['Piano', 'Acoustic Guitar', 'Light Bass', 'Subtle Drums'],
      pre_chorus: ['Piano', 'Acoustic Guitar', 'Bass', 'Building Drums', 'Pad'],
      chorus: ['Full Piano', 'Electric Guitar', 'Bass', 'Full Drums', 'String Ensemble', 'Pad'],
      bridge: ['Piano', 'Vocals', 'Light Strings'],
      outro: ['Piano', 'Fading Strings'],
      solo: ['Electric Guitar', 'Full Band'],
      interlude: ['Piano', 'Strings', 'Light Drums'],
    },
  },
  chordProgressions: {
    verse: ['I', 'V', 'vi', 'IV'],
    chorus: ['I', 'IV', 'V', 'vi'],
    pre_chorus: ['vi', 'IV', 'I', 'V'],
    bridge: ['ii', 'iii', 'IV', 'V'],
    intro: ['I'],
    outro: ['I', 'V'],
  },
  melodyStyle: {
    contour: 'arch',
    range: { min: 3, max: 5 },
    ornamentDensity: 0.2,
    syncopation: 0.3,
    stepwiseMotion: 0.6,
  },
  rhythmStyle: {
    drumPattern: 'pop_standard',
    kickDensity: 0.6,
    snareDensity: 0.5,
    hihatDensity: 0.8,
    swingAmount: 0.1,
    syncopation: 0.3,
  },
  arrangementStyle: {
    introLayers: 1,
    verseLayers: 3,
    preChorusLayers: 4,
    chorusLayers: 6,
    bridgeLayers: 2,
    outroLayers: 2,
    buildStrategy: 'gradual',
  },
};

const CHINESE_PRESET: GenrePreset = {
  name: 'chinese',
  nameZh: '国风叙事',
  description: '开篇静谧留白→主歌娓娓叙事→副歌壮阔升华→间奏婉转惆怅→尾奏余韵回望',
  bpmRange: { min: 60, max: 80, default: 68 },
  defaultKey: 'D',
  defaultScale: 'major',
  timeSignature: { beats: 4, beatUnit: 4 },
  dynamicRange: { min: 'ppp', max: 'f' },
  defaultSections: BASE_SECTIONS,
  sectionEmotionProfile: {
    intro: {
      energyStart: 0.1, energyEnd: 0.2, tensionArc: 'linear',
      melodyContour: 'flat', dynamicStart: dyn(0), dynamicEnd: dyn(1),
      noteDensity: 0.15,
    },
    verse: {
      energyStart: 0.25, energyEnd: 0.45, tensionArc: 'linear',
      melodyContour: 'wave', dynamicStart: dyn(2), dynamicEnd: dyn(3),
      noteDensity: 0.45,
    },
    pre_chorus: {
      energyStart: 0.45, energyEnd: 0.7, tensionArc: 's_shape',
      melodyContour: 'ascending', dynamicStart: dyn(3), dynamicEnd: dyn(5),
      noteDensity: 0.6,
    },
    chorus: {
      energyStart: 0.75, energyEnd: 0.9, tensionArc: 'arch',
      melodyContour: 'arch', dynamicStart: dyn(5), dynamicEnd: dyn(6),
      noteDensity: 0.75,
    },
    bridge: {
      energyStart: 0.35, energyEnd: 0.7, tensionArc: 's_shape',
      melodyContour: 'wave', dynamicStart: dyn(2), dynamicEnd: dyn(5),
      noteDensity: 0.55,
    },
    outro: {
      energyStart: 0.5, energyEnd: 0.08, tensionArc: 'exponential',
      melodyContour: 'descending', dynamicStart: dyn(4), dynamicEnd: dyn(0),
      noteDensity: 0.2,
    },
    solo: {
      energyStart: 0.6, energyEnd: 0.8, tensionArc: 'arch',
      melodyContour: 'arch', dynamicStart: dyn(4), dynamicEnd: dyn(6),
      noteDensity: 0.7,
    },
    interlude: {
      energyStart: 0.4, energyEnd: 0.55, tensionArc: 'wave',
      melodyContour: 'wave', dynamicStart: dyn(3), dynamicEnd: dyn(4),
      noteDensity: 0.5,
    },
  },
  instruments: {
    melody: ['Bamboo Flute (竹笛)', 'Erhu (二胡)', 'Pipa (琵琶)', 'Guqin (古琴)'],
    harmony: ['Guzheng (古筝)', 'Pipa (琵琶)', 'Guzheng Arpeggios', 'Cello Pad'],
    rhythm: ['Chinese Drum (大鼓)', 'Bianzhong (编钟)', 'Woodblock', 'Hand Clap'],
    bass: ['Cello', 'Low Dizi', 'Synth Bass Pad'],
    effects: ['Natural Reverb', 'Delay', 'Wind Sound', 'Birds Chirp'],
    bySection: {
      intro: ['Bamboo Flute', 'Guzheng Harmonics'],
      verse: ['Guzheng', 'Pipa', 'Light Percussion'],
      pre_chorus: ['Guzheng', 'Pipa', 'Cello', 'Bamboo Flute Melody'],
      chorus: ['Big Drum', 'Bianzhong', 'String Ensemble', 'Bamboo Flute', 'Guzheng', 'Pipa'],
      bridge: ['Erhu Solo', 'Guzheng'],
      outro: ['Guzheng Harmonics', 'Bamboo Flute Long Note'],
      solo: ['Erhu', 'Full Chinese Orchestra'],
      interlude: ['Bamboo Flute', 'Pipa', 'Light Drums'],
    },
  },
  chordProgressions: {
    verse: ['I', 'ii', 'iii', 'vi'],
    chorus: ['I', 'IV', 'V', 'vi'],
    pre_chorus: ['vi', 'ii', 'V', 'I'],
    bridge: ['iii', 'vi', 'ii', 'V'],
    intro: ['I'],
    outro: ['I', 'IV', 'I'],
  },
  melodyStyle: {
    contour: 'wave',
    range: { min: 3, max: 5 },
    ornamentDensity: 0.4,
    syncopation: 0.2,
    stepwiseMotion: 0.7,
  },
  rhythmStyle: {
    drumPattern: 'chinese_classic',
    kickDensity: 0.4,
    snareDensity: 0.3,
    hihatDensity: 0.5,
    swingAmount: 0.0,
    syncopation: 0.2,
  },
  arrangementStyle: {
    introLayers: 1,
    verseLayers: 3,
    preChorusLayers: 4,
    chorusLayers: 6,
    bridgeLayers: 2,
    outroLayers: 1,
    buildStrategy: 'gradual',
  },
};

const ELECTRONIC_PRESET: GenrePreset = {
  name: 'electronic',
  nameZh: '电子氛围 (Melodic Dubstep)',
  description: '清冷铺垫→张力累积→Drop爆发→叙事回落→空灵收尾，强烈反差转折',
  bpmRange: { min: 130, max: 160, default: 140 },
  defaultKey: 'E',
  defaultScale: 'minor',
  timeSignature: { beats: 4, beatUnit: 4 },
  dynamicRange: { min: 'pp', max: 'fff' },
  defaultSections: ['intro', 'verse', 'pre_chorus', 'chorus', 'verse', 'pre_chorus', 'chorus', 'bridge', 'chorus', 'outro'],
  sectionEmotionProfile: {
    intro: {
      energyStart: 0.1, energyEnd: 0.2, tensionArc: 'linear',
      melodyContour: 'flat', dynamicStart: dyn(1), dynamicEnd: dyn(2),
      noteDensity: 0.2,
    },
    verse: {
      energyStart: 0.3, energyEnd: 0.5, tensionArc: 'linear',
      melodyContour: 'wave', dynamicStart: dyn(3), dynamicEnd: dyn(4),
      noteDensity: 0.55,
    },
    pre_chorus: {
      energyStart: 0.5, energyEnd: 0.9, tensionArc: 'exponential',
      melodyContour: 'ascending', dynamicStart: dyn(4), dynamicEnd: dyn(7),
      noteDensity: 0.75,
    },
    chorus: {
      energyStart: 0.95, energyEnd: 0.85, tensionArc: 'wave',
      melodyContour: 'wave', dynamicStart: dyn(7), dynamicEnd: dyn(7),
      noteDensity: 0.9,
    },
    bridge: {
      energyStart: 0.3, energyEnd: 0.7, tensionArc: 's_shape',
      melodyContour: 'wave', dynamicStart: dyn(2), dynamicEnd: dyn(5),
      noteDensity: 0.5,
    },
    outro: {
      energyStart: 0.5, energyEnd: 0.05, tensionArc: 'exponential',
      melodyContour: 'descending', dynamicStart: dyn(4), dynamicEnd: dyn(0),
      noteDensity: 0.2,
    },
    solo: {
      energyStart: 0.8, energyEnd: 0.95, tensionArc: 'arch',
      melodyContour: 'arch', dynamicStart: dyn(6), dynamicEnd: dyn(7),
      noteDensity: 0.85,
    },
    interlude: {
      energyStart: 0.6, energyEnd: 0.8, tensionArc: 'exponential',
      melodyContour: 'ascending', dynamicStart: dyn(5), dynamicEnd: dyn(7),
      noteDensity: 0.7,
    },
  },
  instruments: {
    melody: ['Synth Lead', 'Supersaw', 'Vocal Chops', 'Pluck Synth'],
    harmony: ['Pad', 'Synth Chords', 'Piano', 'Arpeggiator'],
    rhythm: ['Heavy Kick', 'Snare', 'Hi-Hats', 'Percussion'],
    bass: ['Heavy Bass', 'Sub Bass', 'Reese Bass', 'Wobble Bass'],
    effects: ['Reverb', 'Delay', 'Filter Sweep', 'White Noise Rise', 'Impact'],
    bySection: {
      intro: ['Ambient Pad', 'Rain Noise', 'Vocal Hum'],
      verse: ['Light Drums', 'Piano Melody', 'Subtle Bass', 'Pad'],
      pre_chorus: ['Building Kick', 'Rising Arpeggios', 'Bass Build', 'Noise Rise'],
      chorus: ['Heavy Bass', 'Full Drums', 'Supersaw Lead', 'Vocal Chops', 'Pad', 'FX'],
      bridge: ['Piano', 'Vocals', 'Light Pad'],
      outro: ['Fading Pad', 'Vocal Reverb Tail'],
      solo: ['Synth Lead', 'Full Drop'],
      interlude: ['Build Up Arps', 'Rising FX'],
    },
  },
  chordProgressions: {
    verse: ['i', 'VI', 'III', 'VII'],
    chorus: ['i', 'VI', 'III', 'VII'],
    pre_chorus: ['i', 'V', 'VI', 'iv'],
    bridge: ['VI', 'III', 'i', 'V'],
    intro: ['i'],
    outro: ['i', 'VI'],
  },
  melodyStyle: {
    contour: 'wave',
    range: { min: 3, max: 5 },
    ornamentDensity: 0.3,
    syncopation: 0.5,
    stepwiseMotion: 0.5,
  },
  rhythmStyle: {
    drumPattern: 'dubstep_heavy',
    kickDensity: 0.5,
    snareDensity: 0.5,
    hihatDensity: 0.9,
    swingAmount: 0.0,
    syncopation: 0.6,
  },
  arrangementStyle: {
    introLayers: 2,
    verseLayers: 4,
    preChorusLayers: 5,
    chorusLayers: 7,
    bridgeLayers: 2,
    outroLayers: 2,
    buildStrategy: 'sudden',
  },
};

const ROCK_PRESET: GenrePreset = {
  name: 'rock',
  nameZh: '摇滚力量',
  description: '积蓄力量→主歌推进→副歌爆发→桥段升华→尾奏高潮',
  bpmRange: { min: 110, max: 140, default: 125 },
  defaultKey: 'G',
  defaultScale: 'major',
  timeSignature: { beats: 4, beatUnit: 4 },
  dynamicRange: { min: 'mp', max: 'fff' },
  defaultSections: BASE_SECTIONS,
  sectionEmotionProfile: {
    intro: {
      energyStart: 0.4, energyEnd: 0.6, tensionArc: 'exponential',
      melodyContour: 'ascending', dynamicStart: dyn(3), dynamicEnd: dyn(5),
      noteDensity: 0.5,
    },
    verse: {
      energyStart: 0.6, energyEnd: 0.7, tensionArc: 'linear',
      melodyContour: 'wave', dynamicStart: dyn(5), dynamicEnd: dyn(5),
      noteDensity: 0.7,
    },
    pre_chorus: {
      energyStart: 0.7, energyEnd: 0.85, tensionArc: 'exponential',
      melodyContour: 'ascending', dynamicStart: dyn(5), dynamicEnd: dyn(6),
      noteDensity: 0.8,
    },
    chorus: {
      energyStart: 0.95, energyEnd: 0.9, tensionArc: 'wave',
      melodyContour: 'arch', dynamicStart: dyn(7), dynamicEnd: dyn(7),
      noteDensity: 0.9,
    },
    bridge: {
      energyStart: 0.5, energyEnd: 0.85, tensionArc: 's_shape',
      melodyContour: 'wave', dynamicStart: dyn(3), dynamicEnd: dyn(6),
      noteDensity: 0.6,
    },
    outro: {
      energyStart: 0.9, energyEnd: 0.3, tensionArc: 'exponential',
      melodyContour: 'descending', dynamicStart: dyn(7), dynamicEnd: dyn(2),
      noteDensity: 0.4,
    },
    solo: {
      energyStart: 0.85, energyEnd: 1.0, tensionArc: 'arch',
      melodyContour: 'arch', dynamicStart: dyn(6), dynamicEnd: dyn(7),
      noteDensity: 0.95,
    },
    interlude: {
      energyStart: 0.7, energyEnd: 0.8, tensionArc: 'linear',
      melodyContour: 'wave', dynamicStart: dyn(5), dynamicEnd: dyn(6),
      noteDensity: 0.75,
    },
  },
  instruments: {
    melody: ['Electric Guitar Lead', 'Vocal', 'Synth Lead'],
    harmony: ['Distorted Guitar', 'Rhythm Guitar', 'Piano', 'Synth Pad'],
    rhythm: ['Heavy Kick', 'Snare', 'Hi-Hat', 'Crash', 'Ride'],
    bass: ['Electric Bass', 'Bass Guitar'],
    effects: ['Distortion', 'Reverb', 'Delay', 'Feedback'],
    bySection: {
      intro: ['Distorted Guitar Riff', 'Drums'],
      verse: ['Rhythm Guitar', 'Bass', 'Drums', 'Vocal'],
      pre_chorus: ['Rhythm Guitar', 'Bass', 'Building Drums', 'Light Lead'],
      chorus: ['Distorted Guitars', 'Bass', 'Full Drums', 'Lead Guitar', 'Vocals'],
      bridge: ['Clean Guitar', 'Light Drums', 'Building Tension'],
      outro: ['Power Chords', 'Drums Fade', 'Guitar Feedback'],
      solo: ['Lead Guitar Solo', 'Full Band'],
      interlude: ['Guitar Riff', 'Drums', 'Bass'],
    },
  },
  chordProgressions: {
    verse: ['I', 'V', 'vi', 'IV'],
    chorus: ['I', 'V', 'vi', 'IV'],
    pre_chorus: ['vi', 'IV', 'I', 'V'],
    bridge: ['ii', 'I', 'IV', 'V'],
    intro: ['I', 'V'],
    outro: ['I', 'bVII', 'IV', 'I'],
  },
  melodyStyle: {
    contour: 'arch',
    range: { min: 3, max: 5 },
    ornamentDensity: 0.5,
    syncopation: 0.4,
    stepwiseMotion: 0.4,
  },
  rhythmStyle: {
    drumPattern: 'rock_power',
    kickDensity: 0.7,
    snareDensity: 0.6,
    hihatDensity: 0.7,
    swingAmount: 0.0,
    syncopation: 0.4,
  },
  arrangementStyle: {
    introLayers: 3,
    verseLayers: 4,
    preChorusLayers: 5,
    chorusLayers: 6,
    bridgeLayers: 3,
    outroLayers: 3,
    buildStrategy: 'gradual',
  },
};

const FOLK_PRESET: GenrePreset = {
  name: 'folk',
  nameZh: '民谣清新',
  description: '吉他弹唱为主，温暖治愈，自然起伏，乡谣风格',
  bpmRange: { min: 75, max: 100, default: 85 },
  defaultKey: 'G',
  defaultScale: 'major',
  timeSignature: { beats: 4, beatUnit: 4 },
  dynamicRange: { min: 'pp', max: 'f' },
  defaultSections: BASE_SECTIONS,
  sectionEmotionProfile: {
    intro: {
      energyStart: 0.2, energyEnd: 0.3, tensionArc: 'linear',
      melodyContour: 'flat', dynamicStart: dyn(1), dynamicEnd: dyn(2),
      noteDensity: 0.3,
    },
    verse: {
      energyStart: 0.3, energyEnd: 0.5, tensionArc: 'linear',
      melodyContour: 'wave', dynamicStart: dyn(2), dynamicEnd: dyn(3),
      noteDensity: 0.55,
    },
    pre_chorus: {
      energyStart: 0.5, energyEnd: 0.7, tensionArc: 'linear',
      melodyContour: 'ascending', dynamicStart: dyn(3), dynamicEnd: dyn(5),
      noteDensity: 0.6,
    },
    chorus: {
      energyStart: 0.75, energyEnd: 0.8, tensionArc: 'arch',
      melodyContour: 'arch', dynamicStart: dyn(5), dynamicEnd: dyn(6),
      noteDensity: 0.7,
    },
    bridge: {
      energyStart: 0.4, energyEnd: 0.65, tensionArc: 's_shape',
      melodyContour: 'wave', dynamicStart: dyn(2), dynamicEnd: dyn(5),
      noteDensity: 0.5,
    },
    outro: {
      energyStart: 0.6, energyEnd: 0.15, tensionArc: 'exponential',
      melodyContour: 'descending', dynamicStart: dyn(4), dynamicEnd: dyn(1),
      noteDensity: 0.25,
    },
    solo: {
      energyStart: 0.65, energyEnd: 0.75, tensionArc: 'arch',
      melodyContour: 'arch', dynamicStart: dyn(4), dynamicEnd: dyn(5),
      noteDensity: 0.65,
    },
    interlude: {
      energyStart: 0.5, energyEnd: 0.6, tensionArc: 'linear',
      melodyContour: 'wave', dynamicStart: dyn(3), dynamicEnd: dyn(4),
      noteDensity: 0.5,
    },
  },
  instruments: {
    melody: ['Acoustic Guitar', 'Harmonica', 'Fiddle', 'Vocal'],
    harmony: ['Acoustic Guitar', 'Ukulele', 'Piano Light', 'Mando'],
    rhythm: ['Acoustic Kick', 'Snare Brush', 'Tambourine', 'Shaker'],
    bass: ['Acoustic Bass', 'Upright Bass'],
    effects: ['Natural Reverb', 'Delay Light'],
    bySection: {
      intro: ['Acoustic Guitar Fingerpicking'],
      verse: ['Acoustic Guitar', 'Light Bass', 'Vocals', 'Tambourine'],
      pre_chorus: ['Acoustic Guitar', 'Bass', 'Drums Light', 'Harmony Vocals'],
      chorus: ['Full Acoustic Guitar', 'Bass', 'Light Drums', 'Harmonica', 'Harmony Vocals'],
      bridge: ['Clean Guitar', 'Vocals Only', 'Light Strings'],
      outro: ['Acoustic Guitar', 'Fading Vocals'],
      solo: ['Harmonica Solo', 'Acoustic Guitar'],
      interlude: ['Acoustic Guitar', 'Fiddle', 'Light Percussion'],
    },
  },
  chordProgressions: {
    verse: ['I', 'IV', 'I', 'V'],
    chorus: ['I', 'V', 'vi', 'IV'],
    pre_chorus: ['IV', 'I', 'V', 'vi'],
    bridge: ['ii', 'I', 'IV', 'V'],
    intro: ['I', 'IV', 'I', 'V'],
    outro: ['I', 'V', 'I'],
  },
  melodyStyle: {
    contour: 'wave',
    range: { min: 3, max: 5 },
    ornamentDensity: 0.25,
    syncopation: 0.2,
    stepwiseMotion: 0.7,
  },
  rhythmStyle: {
    drumPattern: 'folk_acoustic',
    kickDensity: 0.4,
    snareDensity: 0.3,
    hihatDensity: 0.5,
    swingAmount: 0.15,
    syncopation: 0.2,
  },
  arrangementStyle: {
    introLayers: 1,
    verseLayers: 3,
    preChorusLayers: 4,
    chorusLayers: 5,
    bridgeLayers: 2,
    outroLayers: 1,
    buildStrategy: 'gradual',
  },
};

export const GENRE_PRESETS: Record<MusicGenre, GenrePreset> = {
  pop: POP_PRESET,
  ballad: POP_PRESET,
  chinese: CHINESE_PRESET,
  electronic: ELECTRONIC_PRESET,
  rock: ROCK_PRESET,
  folk: FOLK_PRESET,
  rnb: { ...POP_PRESET, name: 'rnb', nameZh: 'R&B Soul', bpmRange: { min: 80, max: 100, default: 90 },
    description: '灵魂律动，节奏切分，细腻情感表达',
    rhythmStyle: { ...POP_PRESET.rhythmStyle, swingAmount: 0.3, syncopation: 0.5 },
    melodyStyle: { ...POP_PRESET.melodyStyle, ornamentDensity: 0.5, syncopation: 0.4, stepwiseMotion: 0.5 },
  },
  hiphop: { ...ELECTRONIC_PRESET, name: 'hiphop', nameZh: '嘻哈说唱',
    bpmRange: { min: 85, max: 105, default: 95 },
    description: '律动节拍，说唱节奏，副歌旋律化',
    rhythmStyle: { ...ELECTRONIC_PRESET.rhythmStyle, kickDensity: 0.4, snareDensity: 0.4, hihatDensity: 0.7, syncopation: 0.5 },
  },
};

export function getGenrePreset(genre: MusicGenre): GenrePreset {
  return GENRE_PRESETS[genre] || GENRE_PRESETS.pop;
}

export function getAvailableGenres(): { id: MusicGenre; name: string; description: string }[] {
  return Object.entries(GENRE_PRESETS).map(([id, preset]) => ({
    id: id as MusicGenre,
    name: preset.nameZh,
    description: preset.description,
  }));
}

export type MixingEngine = 'izotope' | 'landr' | 'cloudbounce' | 'manual';

export interface MixConfig {
  engine: MixingEngine;
  targetLUFS: number;
  compression: CompressionSettings;
  equalizer: EQSettings;
  reverb: ReverbSettings;
  delay: DelaySettings;
  panning: PanningSettings;
  stereoWidth: StereoWidthSettings;
  noiseGate: NoiseGateSettings;
  deEsser: DeEsserSettings;
}

export interface CompressionSettings {
  enabled: boolean;
  threshold: number;
  ratio: number;
  attack: number;
  release: number;
  makeupGain: number;
  knee: number;
}

export interface EQSettings {
  lowCut: number;
  lowShelfFrequency: number;
  lowShelfGain: number;
  lowMidFrequency: number;
  lowMidQ: number;
  lowMidGain: number;
  midFrequency: number;
  midQ: number;
  midGain: number;
  highMidFrequency: number;
  highMidQ: number;
  highMidGain: number;
  highShelfFrequency: number;
  highShelfGain: number;
  highCut: number;
}

export interface ReverbSettings {
  enabled: boolean;
  type: 'hall' | 'room' | 'plate' | 'spring';
  decayTime: number;
  preDelay: number;
  wetDryMix: number;
  roomSize: number;
  damping: number;
}

export interface DelaySettings {
  enabled: boolean;
  type: 'digital' | 'analog' | 'tape';
  time: number;
  feedback: number;
  wetDryMix: number;
  pingPong: boolean;
  modulationRate: number;
  modulationDepth: number;
}

export interface PanningSettings {
  masterPan: number;
  perTrackPan: Record<string, number>;
}

export interface StereoWidthSettings {
  lowFrequency: number;
  lowWidth: number;
  highFrequency: number;
  highWidth: number;
}

export interface NoiseGateSettings {
  enabled: boolean;
  threshold: number;
  attack: number;
  release: number;
  reduction: number;
}

export interface DeEsserSettings {
  enabled: boolean;
  frequency: number;
  threshold: number;
  reduction: number;
}

export interface MasteringConfig {
  targetLUFS: number;
  targetPeak: number;
  limiterThreshold: number;
  limiterRelease: number;
  stereoEnhancement: boolean;
  harmonicExciter: boolean;
  imagerEnabled: boolean;
  loudnessMatching: boolean;
  streamingPreset: 'spotify' | 'apple' | 'youtube' | 'custom';
}

export interface TrackMixConfig {
  trackName: string;
  volume: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  compression: CompressionSettings;
  eq: EQSettings;
  reverbSend: number;
  delaySend: number;
}

export interface MixResult {
  success: boolean;
  outputPath?: string;
  finalLUFS: number;
  peakLevel: number;
  processingTime: number;
  error?: string;
}

export interface MasteringResult {
  success: boolean;
  outputPath?: string;
  finalLUFS: number;
  peakLevel: number;
  integratedLoudness: number;
  truePeak: number;
  processingTime: number;
  error?: string;
}

const GENRE_MIX_PRESETS: Record<string, Partial<MixConfig>> = {
  pop: {
    targetLUFS: -14,
    compression: { enabled: true, threshold: -18, ratio: 3, attack: 10, release: 100, makeupGain: 3, knee: 5 },
    equalizer: {
      lowCut: 80, lowShelfFrequency: 80, lowShelfGain: 2,
      lowMidFrequency: 250, lowMidQ: 1, lowMidGain: -1,
      midFrequency: 1000, midQ: 1.4, midGain: 0,
      highMidFrequency: 3000, highMidQ: 1.4, highMidGain: 1,
      highShelfFrequency: 8000, highShelfGain: 2, highCut: 18000,
    },
    reverb: { enabled: true, type: 'hall', decayTime: 1.5, preDelay: 20, wetDryMix: 0.15, roomSize: 0.6, damping: 0.4 },
    delay: { enabled: false, type: 'digital', time: 0.4, feedback: 0.3, wetDryMix: 0.1, pingPong: false, modulationRate: 0, modulationDepth: 0 },
    stereoWidth: { lowFrequency: 200, lowWidth: 50, highFrequency: 2000, highWidth: 80 },
  },
  chinese: {
    targetLUFS: -13,
    compression: { enabled: true, threshold: -20, ratio: 2.5, attack: 15, release: 150, makeupGain: 2, knee: 10 },
    equalizer: {
      lowCut: 60, lowShelfFrequency: 100, lowShelfGain: 3,
      lowMidFrequency: 300, lowMidQ: 1, lowMidGain: -2,
      midFrequency: 800, midQ: 1.4, midGain: 1,
      highMidFrequency: 2500, highMidQ: 1.4, highMidGain: 0,
      highShelfFrequency: 10000, highShelfGain: 1, highCut: 16000,
    },
    reverb: { enabled: true, type: 'hall', decayTime: 2.0, preDelay: 30, wetDryMix: 0.2, roomSize: 0.7, damping: 0.3 },
    delay: { enabled: true, type: 'analog', time: 0.5, feedback: 0.2, wetDryMix: 0.08, pingPong: false, modulationRate: 0.5, modulationDepth: 10 },
    stereoWidth: { lowFrequency: 300, lowWidth: 40, highFrequency: 3000, highWidth: 70 },
  },
  electronic: {
    targetLUFS: -12,
    compression: { enabled: true, threshold: -16, ratio: 4, attack: 5, release: 50, makeupGain: 4, knee: 3 },
    equalizer: {
      lowCut: 40, lowShelfFrequency: 60, lowShelfGain: 4,
      lowMidFrequency: 200, lowMidQ: 1, lowMidGain: 0,
      midFrequency: 800, midQ: 1.4, midGain: -1,
      highMidFrequency: 4000, highMidQ: 2, highMidGain: 2,
      highShelfFrequency: 12000, highShelfGain: 3, highCut: 20000,
    },
    reverb: { enabled: true, type: 'plate', decayTime: 1.2, preDelay: 15, wetDryMix: 0.1, roomSize: 0.5, damping: 0.5 },
    delay: { enabled: true, type: 'digital', time: 0.3, feedback: 0.4, wetDryMix: 0.12, pingPong: true, modulationRate: 2, modulationDepth: 5 },
    stereoWidth: { lowFrequency: 100, lowWidth: 60, highFrequency: 500, highWidth: 100 },
  },
  rock: {
    targetLUFS: -11,
    compression: { enabled: true, threshold: -15, ratio: 5, attack: 3, release: 40, makeupGain: 5, knee: 2 },
    equalizer: {
      lowCut: 50, lowShelfFrequency: 80, lowShelfGain: 3,
      lowMidFrequency: 150, lowMidQ: 1, lowMidGain: 2,
      midFrequency: 500, midQ: 1.4, midGain: -1,
      highMidFrequency: 3000, highMidQ: 2, highMidGain: 3,
      highShelfFrequency: 8000, highShelfGain: 2, highCut: 18000,
    },
    reverb: { enabled: true, type: 'hall', decayTime: 1.8, preDelay: 10, wetDryMix: 0.12, roomSize: 0.8, damping: 0.2 },
    delay: { enabled: false, type: 'digital', time: 0.4, feedback: 0.3, wetDryMix: 0.1, pingPong: false, modulationRate: 0, modulationDepth: 0 },
    stereoWidth: { lowFrequency: 200, lowWidth: 50, highFrequency: 2000, highWidth: 90 },
  },
  folk: {
    targetLUFS: -16,
    compression: { enabled: true, threshold: -22, ratio: 2, attack: 20, release: 200, makeupGain: 1, knee: 15 },
    equalizer: {
      lowCut: 80, lowShelfFrequency: 100, lowShelfGain: 1,
      lowMidFrequency: 300, lowMidQ: 1, lowMidGain: -1,
      midFrequency: 1500, midQ: 1.4, midGain: 2,
      highMidFrequency: 4000, highMidQ: 1.4, highMidGain: 1,
      highShelfFrequency: 10000, highShelfGain: 1, highCut: 16000,
    },
    reverb: { enabled: true, type: 'room', decayTime: 1.0, preDelay: 10, wetDryMix: 0.1, roomSize: 0.4, damping: 0.6 },
    delay: { enabled: false, type: 'digital', time: 0.4, feedback: 0.3, wetDryMix: 0.1, pingPong: false, modulationRate: 0, modulationDepth: 0 },
    stereoWidth: { lowFrequency: 300, lowWidth: 30, highFrequency: 3000, highWidth: 60 },
  },
  rnb: {
    targetLUFS: -13,
    compression: { enabled: true, threshold: -18, ratio: 3, attack: 8, release: 80, makeupGain: 3, knee: 8 },
    equalizer: {
      lowCut: 60, lowShelfFrequency: 80, lowShelfGain: 4,
      lowMidFrequency: 200, lowMidQ: 1, lowMidGain: -1,
      midFrequency: 1000, midQ: 1.4, midGain: 1,
      highMidFrequency: 3500, highMidQ: 1.4, highMidGain: 2,
      highShelfFrequency: 12000, highShelfGain: 2, highCut: 18000,
    },
    reverb: { enabled: true, type: 'plate', decayTime: 1.5, preDelay: 20, wetDryMix: 0.18, roomSize: 0.6, damping: 0.4 },
    delay: { enabled: true, type: 'tape', time: 0.45, feedback: 0.35, wetDryMix: 0.1, pingPong: true, modulationRate: 1, modulationDepth: 15 },
    stereoWidth: { lowFrequency: 200, lowWidth: 40, highFrequency: 2000, highWidth: 75 },
  },
  hiphop: {
    targetLUFS: -12,
    compression: { enabled: true, threshold: -16, ratio: 4, attack: 5, release: 60, makeupGain: 4, knee: 5 },
    equalizer: {
      lowCut: 40, lowShelfFrequency: 60, lowShelfGain: 5,
      lowMidFrequency: 150, lowMidQ: 1, lowMidGain: 2,
      midFrequency: 800, midQ: 1.4, midGain: -2,
      highMidFrequency: 3000, highMidQ: 2, highMidGain: 2,
      highShelfFrequency: 10000, highShelfGain: 1, highCut: 16000,
    },
    reverb: { enabled: true, type: 'room', decayTime: 0.8, preDelay: 10, wetDryMix: 0.08, roomSize: 0.3, damping: 0.7 },
    delay: { enabled: true, type: 'digital', time: 0.35, feedback: 0.4, wetDryMix: 0.15, pingPong: false, modulationRate: 0, modulationDepth: 0 },
    stereoWidth: { lowFrequency: 100, lowWidth: 50, highFrequency: 500, highWidth: 80 },
  },
};

const STREAMING_PRESETS: Record<string, { targetLUFS: number; targetPeak: number }> = {
  spotify: { targetLUFS: -14, targetPeak: -1 },
  apple: { targetLUFS: -16, targetPeak: -1 },
  youtube: { targetLUFS: -14, targetPeak: -1 },
  custom: { targetLUFS: -14, targetPeak: -1 },
};

export function getGenreMixPreset(genre: string): Partial<MixConfig> {
  return GENRE_MIX_PRESETS[genre] || GENRE_MIX_PRESETS.pop;
}

export function createMixConfig(
  engine: MixingEngine,
  genre: string,
  options?: Partial<MixConfig>
): MixConfig {
  const preset = getGenreMixPreset(genre);
  
  const defaults: MixConfig = {
    engine,
    targetLUFS: preset?.targetLUFS || -14,
    compression: {
      enabled: true,
      threshold: -18,
      ratio: 3,
      attack: 10,
      release: 100,
      makeupGain: 3,
      knee: 5,
      ...preset?.compression,
    },
    equalizer: {
      lowCut: 80,
      lowShelfFrequency: 80,
      lowShelfGain: 0,
      lowMidFrequency: 250,
      lowMidQ: 1,
      lowMidGain: 0,
      midFrequency: 1000,
      midQ: 1.4,
      midGain: 0,
      highMidFrequency: 3000,
      highMidQ: 1.4,
      highMidGain: 0,
      highShelfFrequency: 8000,
      highShelfGain: 0,
      highCut: 18000,
      ...preset?.equalizer,
    },
    reverb: {
      enabled: true,
      type: 'hall',
      decayTime: 1.5,
      preDelay: 20,
      wetDryMix: 0.15,
      roomSize: 0.6,
      damping: 0.4,
      ...preset?.reverb,
    },
    delay: {
      enabled: false,
      type: 'digital',
      time: 0.4,
      feedback: 0.3,
      wetDryMix: 0.1,
      pingPong: false,
      modulationRate: 0,
      modulationDepth: 0,
      ...preset?.delay,
    },
    panning: {
      masterPan: 0,
      perTrackPan: {},
    },
    stereoWidth: {
      lowFrequency: 200,
      lowWidth: 50,
      highFrequency: 2000,
      highWidth: 80,
      ...preset?.stereoWidth,
    },
    noiseGate: {
      enabled: false,
      threshold: -60,
      attack: 1,
      release: 100,
      reduction: 20,
    },
    deEsser: {
      enabled: false,
      frequency: 5000,
      threshold: -20,
      reduction: 10,
    },
  };
  
  return { ...defaults, ...options };
}

export function createMasteringConfig(
  streamingPreset: MasteringConfig['streamingPreset'] = 'spotify',
  options?: Partial<MasteringConfig>
): MasteringConfig {
  const preset = STREAMING_PRESETS[streamingPreset];
  
  const defaults: MasteringConfig = {
    targetLUFS: preset.targetLUFS,
    targetPeak: preset.targetPeak,
    limiterThreshold: preset.targetPeak - 0.5,
    limiterRelease: 100,
    stereoEnhancement: true,
    harmonicExciter: true,
    imagerEnabled: true,
    loudnessMatching: true,
    streamingPreset,
  };
  
  return { ...defaults, ...options };
}

export function createTrackMixConfig(
  trackName: string,
  options?: Partial<TrackMixConfig>
): TrackMixConfig {
  const defaults: TrackMixConfig = {
    trackName,
    volume: 0,
    pan: 0,
    mute: false,
    solo: false,
    compression: {
      enabled: false,
      threshold: -18,
      ratio: 3,
      attack: 10,
      release: 100,
      makeupGain: 0,
      knee: 5,
    },
    eq: {
      lowCut: 0,
      lowShelfFrequency: 80,
      lowShelfGain: 0,
      lowMidFrequency: 250,
      lowMidQ: 1,
      lowMidGain: 0,
      midFrequency: 1000,
      midQ: 1.4,
      midGain: 0,
      highMidFrequency: 3000,
      highMidQ: 1.4,
      highMidGain: 0,
      highShelfFrequency: 8000,
      highShelfGain: 0,
      highCut: 0,
    },
    reverbSend: 0,
    delaySend: 0,
  };
  
  return { ...defaults, ...options };
}

export function calculateOptimalLevels(
  trackNames: string[],
  genre: string
): TrackMixConfig[] {
  const levelPresets: Record<string, Record<string, number>> = {
    pop: {
      'Lead Vocals': 0,
      'Backing Vocals': -3,
      'Bass': -5,
      'Drums': -4,
      'Rhythm Guitar': -8,
      'Lead Guitar': -6,
      'Piano': -7,
      'Strings': -10,
      'Synth': -9,
    },
    chinese: {
      'Lead Vocals': 0,
      'Bamboo Flute': -3,
      'Guzheng': -6,
      'Pipa': -7,
      'Erhu': -5,
      'Cello': -8,
      'Chinese Drum': -4,
      'Bass': -6,
    },
    electronic: {
      'Lead Synth': 0,
      'Vocals': -2,
      'Bass': -4,
      'Drums': -3,
      'Pad': -9,
      'Arpeggio': -7,
      'FX': -12,
    },
    rock: {
      'Lead Vocals': 0,
      'Rhythm Guitar': -5,
      'Lead Guitar': -6,
      'Bass': -5,
      'Drums': -3,
      'Backing Vocals': -4,
    },
    folk: {
      'Lead Vocals': 0,
      'Acoustic Guitar': -4,
      'Bass': -8,
      'Drums': -10,
      'Harmonica': -6,
      'Violin': -9,
    },
    rnb: {
      'Lead Vocals': 0,
      'Backing Vocals': -2,
      'Bass': -5,
      'Drums': -4,
      'Piano': -7,
      'Strings': -8,
    },
    hiphop: {
      'Rap': 0,
      'Vocals': -3,
      'Bass': -4,
      'Drums': -3,
      'FX': -10,
      'Synth': -8,
    },
  };
  
  const levels = levelPresets[genre] || levelPresets.pop;
  
  return trackNames.map(name => {
    const baseName = name.replace(/\d+$/, '').trim();
    const level = levels[baseName] || levels[name] || -6;
    
    return createTrackMixConfig(name, { volume: level });
  });
}

export function estimateMixingTime(
  trackCount: number,
  engine: MixingEngine
): { minutes: number } {
  const baseTime = engine === 'manual' ? 30 : 5;
  const trackFactor = trackCount * 2;
  
  return { minutes: baseTime + trackFactor };
}

export function applyMixProcessing(
  audioData: Float32Array,
  config: MixConfig
): Float32Array {
  let processed = audioData;
  
  if (config.noiseGate.enabled) {
    processed = applyNoiseGate(processed, config.noiseGate);
  }
  
  if (config.compression.enabled) {
    processed = applyCompression(processed, config.compression);
  }
  
  processed = applyEqualizer(processed, config.equalizer);
  
  if (config.deEsser.enabled) {
    processed = applyDeEsser(processed, config.deEsser);
  }
  
  if (config.reverb.enabled) {
    processed = applyReverb(processed, config.reverb);
  }
  
  if (config.delay.enabled) {
    processed = applyDelay(processed, config.delay);
  }
  
  processed = applyStereoWidth(processed, config.stereoWidth);
  
  return processed;
}

export function applyMasteringProcessing(
  audioData: Float32Array,
  config: MasteringConfig
): Float32Array {
  let processed = audioData;
  
  processed = applyLoudnessNormalization(processed, config.targetLUFS);
  processed = applyLimiter(processed, config.limiterThreshold, config.limiterRelease);
  
  if (config.stereoEnhancement) {
    processed = enhanceStereo(processed);
  }
  
  if (config.harmonicExciter) {
    processed = applyHarmonicExciter(processed);
  }
  
  return processed;
}

function applyNoiseGate(
  audioData: Float32Array,
  settings: NoiseGateSettings
): Float32Array {
  const threshold = Math.pow(10, settings.threshold / 20);
  
  return audioData.map(sample => {
    if (Math.abs(sample) < threshold) {
      return sample * (1 - settings.reduction / 100);
    }
    return sample;
  });
}

function applyCompression(
  audioData: Float32Array,
  settings: CompressionSettings
): Float32Array {
  const threshold = Math.pow(10, settings.threshold / 20);
  const ratio = settings.ratio;
  const attackSamples = Math.floor(settings.attack * 44.1);
  const releaseSamples = Math.floor(settings.release * 44.1);
  const makeupGain = Math.pow(10, settings.makeupGain / 20);
  
  let gain = 1;
  let attackCount = 0;
  let releaseCount = 0;
  
  return audioData.map(sample => {
    const absSample = Math.abs(sample);
    
    if (absSample > threshold) {
      const excess = absSample - threshold;
      const compressed = threshold + excess / ratio;
      const targetGain = compressed / absSample;
      
      if (attackCount < attackSamples) {
        attackCount++;
        gain += (targetGain - gain) * (attackCount / attackSamples);
      } else {
        gain = targetGain;
      }
      releaseCount = 0;
    } else {
      if (releaseCount < releaseSamples) {
        releaseCount++;
        gain += (1 - gain) * (releaseCount / releaseSamples);
      } else {
        gain = 1;
      }
      attackCount = 0;
    }
    
    return sample * gain * makeupGain;
  });
}

function applyEqualizer(
  audioData: Float32Array,
  settings: EQSettings
): Float32Array {
  return audioData;
}

function applyDeEsser(
  audioData: Float32Array,
  settings: DeEsserSettings
): Float32Array {
  return audioData;
}

function applyReverb(
  audioData: Float32Array,
  settings: ReverbSettings
): Float32Array {
  if (settings.wetDryMix <= 0) return audioData;
  
  const decaySamples = Math.floor(settings.decayTime * 44100);
  const preDelaySamples = Math.floor(settings.preDelay * 44100);
  
  const result = new Float32Array(audioData.length + decaySamples + preDelaySamples);
  
  for (let i = 0; i < audioData.length; i++) {
    result[i] += audioData[i] * (1 - settings.wetDryMix);
    
    for (let delay = preDelaySamples; delay < decaySamples; delay += 500) {
      const decay = Math.exp(-delay / (decaySamples * 0.5));
      const reverbSample = audioData[i] * settings.wetDryMix * decay;
      if (i + delay < result.length) {
        result[i + delay] += reverbSample;
      }
    }
  }
  
  return result.slice(0, audioData.length);
}

function applyDelay(
  audioData: Float32Array,
  settings: DelaySettings
): Float32Array {
  if (settings.wetDryMix <= 0) return audioData;
  
  const delaySamples = Math.floor(settings.time * 44100);
  
  const result = new Float32Array(audioData.length + delaySamples * 5);
  
  for (let i = 0; i < audioData.length; i++) {
    result[i] += audioData[i] * (1 - settings.wetDryMix);
    
    let feedback = settings.feedback;
    for (let repeat = 1; repeat <= 5; repeat++) {
      const pos = i + delaySamples * repeat;
      if (pos < result.length) {
        result[pos] += audioData[i] * settings.wetDryMix * feedback;
        feedback *= settings.feedback;
      }
    }
  }
  
  return result.slice(0, audioData.length);
}

function applyStereoWidth(
  audioData: Float32Array,
  settings: StereoWidthSettings
): Float32Array {
  return audioData;
}

function applyLoudnessNormalization(
  audioData: Float32Array,
  targetLUFS: number
): Float32Array {
  let rms = 0;
  for (const sample of audioData) {
    rms += sample * sample;
  }
  rms = Math.sqrt(rms / audioData.length);
  
  const currentLUFS = -20 * Math.log10(rms);
  const gain = Math.pow(10, (targetLUFS - currentLUFS) / 20);
  
  return audioData.map(sample => sample * gain);
}

function applyLimiter(
  audioData: Float32Array,
  threshold: number,
  release: number
): Float32Array {
  const limit = Math.pow(10, threshold / 20);
  const releaseSamples = Math.floor(release * 44.1);
  
  let gain = 1;
  
  return audioData.map(sample => {
    const absSample = Math.abs(sample);
    
    if (absSample > limit) {
      gain = limit / absSample;
    } else {
      gain += (1 - gain) / releaseSamples;
    }
    
    return sample * gain;
  });
}

function enhanceStereo(audioData: Float32Array): Float32Array {
  return audioData;
}

function applyHarmonicExciter(audioData: Float32Array): Float32Array {
  return audioData;
}
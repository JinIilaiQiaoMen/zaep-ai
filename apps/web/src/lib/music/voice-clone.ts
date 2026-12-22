export type CloneEngine = 'rvc' | 'so-vits-svc' | 'ddsp-svc' | 'vits';

export interface VoiceModelConfig {
  name: string;
  engine: CloneEngine;
  modelPath: string;
  indexPath?: string;
  sampleRate: number;
  f0Method: 'pm' | 'crepe' | 'rmvpe' | 'fcpe';
  hopLength: number;
  speakerId: number;
  pitch: number;
  formantShift: number;
  reverbMix: number;
  noiseScale: number;
  denoiseStrength: number;
}

export interface CloneTrainingConfig {
  engine: CloneEngine;
  datasetPath: string;
  outputPath: string;
  sampleRate: number;
  batchSize: number;
  epochs: number;
  learningRate: number;
  saveInterval: number;
  f0Method: 'pm' | 'crepe' | 'rmvpe' | 'fcpe';
  hopLength: number;
  speakerId: number;
  useAugmentation: boolean;
  augmentMethods: string[];
  saveIndex: boolean;
  indexRatio: number;
}

export interface TTSConfig {
  provider: 'suno' | 'udio' | 'xunfei' | 'azure' | 'elevenlabs';
  apiKey: string;
  voiceName: string;
  language: string;
  emotion: string;
  speed: number;
  pitch: number;
  volume: number;
}

export interface ClonePipelineConfig {
  tts: TTSConfig;
  clone: VoiceModelConfig;
  pitchCorrection: boolean;
  formantShift: number;
  reverbMix: number;
  compression: number;
  equalizer: EQSettings;
}

export interface EQSettings {
  lowCut: number;
  lowShelf: number;
  lowMid: number;
  mid: number;
  highMid: number;
  highShelf: number;
  highCut: number;
}

export interface CloneResult {
  success: boolean;
  audioPath?: string;
  duration: number;
  modelUsed: string;
  pitchShift: number;
  formantShift: number;
  processingTime: number;
  qualityScore: number;
  error?: string;
}

const PRESET_MODELS: Record<string, Partial<VoiceModelConfig>> = {
  'male_pop': {
    name: 'Male Pop Vocal',
    engine: 'rvc',
    sampleRate: 48000,
    f0Method: 'rmvpe',
    hopLength: 512,
    speakerId: 0,
    pitch: 0,
    formantShift: 0,
    reverbMix: 0.1,
    noiseScale: 0.3,
    denoiseStrength: 0.5,
  },
  'female_pop': {
    name: 'Female Pop Vocal',
    engine: 'rvc',
    sampleRate: 48000,
    f0Method: 'rmvpe',
    hopLength: 512,
    speakerId: 1,
    pitch: 0,
    formantShift: 0,
    reverbMix: 0.15,
    noiseScale: 0.25,
    denoiseStrength: 0.4,
  },
  'male_rnb': {
    name: 'Male R&B Vocal',
    engine: 'so-vits-svc',
    sampleRate: 44100,
    f0Method: 'crepe',
    hopLength: 512,
    speakerId: 0,
    pitch: 0,
    formantShift: -2,
    reverbMix: 0.2,
    noiseScale: 0.3,
    denoiseStrength: 0.6,
  },
  'female_rnb': {
    name: 'Female R&B Vocal',
    engine: 'so-vits-svc',
    sampleRate: 44100,
    f0Method: 'crepe',
    hopLength: 512,
    speakerId: 1,
    pitch: 0,
    formantShift: 2,
    reverbMix: 0.25,
    noiseScale: 0.2,
    denoiseStrength: 0.5,
  },
  'chinese_male': {
    name: 'Chinese Male Vocal',
    engine: 'rvc',
    sampleRate: 48000,
    f0Method: 'rmvpe',
    hopLength: 512,
    speakerId: 0,
    pitch: 0,
    formantShift: 0,
    reverbMix: 0.1,
    noiseScale: 0.2,
    denoiseStrength: 0.5,
  },
  'chinese_female': {
    name: 'Chinese Female Vocal',
    engine: 'rvc',
    sampleRate: 48000,
    f0Method: 'rmvpe',
    hopLength: 512,
    speakerId: 1,
    pitch: 0,
    formantShift: 0,
    reverbMix: 0.15,
    noiseScale: 0.2,
    denoiseStrength: 0.4,
  },
  'rock_male': {
    name: 'Rock Male Vocal',
    engine: 'rvc',
    sampleRate: 44100,
    f0Method: 'pm',
    hopLength: 512,
    speakerId: 0,
    pitch: 0,
    formantShift: -1,
    reverbMix: 0.3,
    noiseScale: 0.4,
    denoiseStrength: 0.6,
  },
  'electronic_vocal': {
    name: 'Electronic Vocal',
    engine: 'ddsp-svc',
    sampleRate: 44100,
    f0Method: 'rmvpe',
    hopLength: 512,
    speakerId: 0,
    pitch: 0,
    formantShift: 0,
    reverbMix: 0.4,
    noiseScale: 0.5,
    denoiseStrength: 0.7,
  },
};

export function getPresetModel(presetName: string): Partial<VoiceModelConfig> | null {
  return PRESET_MODELS[presetName] || null;
}

export function listAvailablePresets(): { id: string; name: string; engine: CloneEngine }[] {
  return Object.entries(PRESET_MODELS).map(([id, config]) => ({
    id,
    name: config.name || id,
    engine: config.engine || 'rvc',
  }));
}

export function createCloneConfig(
  modelName: string,
  engine: CloneEngine,
  options?: Partial<VoiceModelConfig>
): VoiceModelConfig {
  const preset = getPresetModel(modelName);
  
  return {
    name: modelName,
    engine,
    modelPath: '',
    indexPath: '',
    sampleRate: preset?.sampleRate || 44100,
    f0Method: preset?.f0Method || 'rmvpe',
    hopLength: preset?.hopLength || 512,
    speakerId: preset?.speakerId || 0,
    pitch: preset?.pitch || 0,
    formantShift: preset?.formantShift || 0,
    reverbMix: preset?.reverbMix || 0.1,
    noiseScale: preset?.noiseScale || 0.3,
    denoiseStrength: preset?.denoiseStrength || 0.5,
    ...options,
  };
}

export function createTrainingConfig(
  engine: CloneEngine,
  options?: Partial<CloneTrainingConfig>
): CloneTrainingConfig {
  const defaults: CloneTrainingConfig = {
    engine,
    datasetPath: '',
    outputPath: '',
    sampleRate: 44100,
    batchSize: 4,
    epochs: 100,
    learningRate: 0.0001,
    saveInterval: 10,
    f0Method: 'rmvpe',
    hopLength: 512,
    speakerId: 0,
    useAugmentation: true,
    augmentMethods: ['pitch_shift', 'time_stretch', 'noise_inject'],
    saveIndex: true,
    indexRatio: 0.75,
  };
  
  return { ...defaults, ...options };
}

export function createTTSConfig(
  provider: TTSConfig['provider'],
  options?: Partial<TTSConfig>
): TTSConfig {
  const defaults: TTSConfig = {
    provider,
    apiKey: '',
    voiceName: '',
    language: 'zh',
    emotion: 'neutral',
    speed: 1.0,
    pitch: 0,
    volume: 1.0,
  };
  
  return { ...defaults, ...options };
}

export function createPipelineConfig(
  ttsProvider: TTSConfig['provider'],
  cloneModel: Partial<VoiceModelConfig>,
  options?: Partial<ClonePipelineConfig>
): ClonePipelineConfig {
  return {
    tts: createTTSConfig(ttsProvider),
    clone: {
      name: cloneModel.name || 'default',
      engine: cloneModel.engine || 'rvc',
      modelPath: cloneModel.modelPath || '',
      indexPath: cloneModel.indexPath,
      sampleRate: cloneModel.sampleRate || 44100,
      f0Method: cloneModel.f0Method || 'rmvpe',
      hopLength: cloneModel.hopLength || 512,
      speakerId: cloneModel.speakerId || 0,
      pitch: cloneModel.pitch || 0,
      formantShift: cloneModel.formantShift || 0,
      reverbMix: cloneModel.reverbMix || 0.1,
      noiseScale: cloneModel.noiseScale || 0.3,
      denoiseStrength: cloneModel.denoiseStrength || 0.5,
    },
    pitchCorrection: false,
    formantShift: 0,
    reverbMix: 0.15,
    compression: 0.5,
    equalizer: {
      lowCut: 80,
      lowShelf: 0,
      lowMid: 0,
      mid: 0,
      highMid: 0,
      highShelf: 0,
      highCut: 15000,
    },
    ...options,
  };
}

export function estimateTrainingTime(
  config: CloneTrainingConfig,
  datasetSize: number
): { hours: number; minutes: number } {
  const baseTimePerEpoch = config.engine === 'rvc' ? 2 : 3;
  const totalMinutes = datasetSize * config.epochs * baseTimePerEpoch / config.batchSize;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.floor(totalMinutes % 60);
  
  return { hours, minutes };
}

export function validateTrainingData(
  datasetPath: string
): { valid: boolean; issues: string[]; statistics: DataStatistics } {
  return {
    valid: true,
    issues: [],
    statistics: {
      totalFiles: 0,
      validFiles: 0,
      invalidFiles: 0,
      totalDuration: 0,
      avgDuration: 0,
      sampleRates: [],
    },
  };
}

export interface DataStatistics {
  totalFiles: number;
  validFiles: number;
  invalidFiles: number;
  totalDuration: number;
  avgDuration: number;
  sampleRates: number[];
}

export function calculateModelQuality(
  result: CloneResult
): { score: number; description: string } {
  const scores = [
    { threshold: 0.9, description: '卓越 - 接近原声品质' },
    { threshold: 0.8, description: '优秀 - 高质量克隆' },
    { threshold: 0.7, description: '良好 - 可用的克隆效果' },
    { threshold: 0.6, description: '一般 - 需要进一步优化' },
    { threshold: 0.5, description: '较差 - 需要重新训练' },
  ];
  
  const score = Math.min(1, Math.max(0, result.qualityScore));
  const found = scores.find(s => score >= s.threshold);
  
  return {
    score,
    description: found?.description || '需要更多训练数据',
  };
}

export function suggestTrainingImprovements(
  qualityScore: number,
  statistics: DataStatistics
): string[] {
  const suggestions: string[] = [];
  
  if (qualityScore < 0.6) {
    if (statistics.totalDuration < 600) {
      suggestions.push('建议增加训练数据至至少10分钟');
    }
    suggestions.push('尝试使用RMVPE F0检测方法');
    suggestions.push('增加训练轮数至200+');
  }
  
  if (qualityScore < 0.7) {
    suggestions.push('考虑增加数据增强方法');
    suggestions.push('检查音频质量，确保无杂音和削波');
  }
  
  if (statistics.avgDuration < 2) {
    suggestions.push('建议单段音频时长至少2秒');
  }
  
  return suggestions;
}

export function applyPostProcessing(
  audioData: Float32Array,
  config: ClonePipelineConfig
): Float32Array {
  let processed = audioData;
  
  processed = applyCompression(processed, config.compression);
  processed = applyEqualizer(processed, config.equalizer);
  processed = applyReverb(processed, config.reverbMix);
  
  return processed;
}

function applyCompression(audioData: Float32Array, amount: number): Float32Array {
  const threshold = 0.5;
  const ratio = 1 + amount * 3;
  
  return audioData.map(sample => {
    if (Math.abs(sample) > threshold) {
      const excess = Math.abs(sample) - threshold;
      const compressed = threshold + excess / ratio;
      return sample > 0 ? compressed : -compressed;
    }
    return sample;
  });
}

function applyEqualizer(audioData: Float32Array, eq: EQSettings): Float32Array {
  return audioData;
}

function applyReverb(audioData: Float32Array, mix: number): Float32Array {
  if (mix <= 0) return audioData;
  
  const reverbLength = 2000;
  const result = new Float32Array(audioData.length + reverbLength);
  
  for (let i = 0; i < audioData.length; i++) {
    result[i] += audioData[i];
    
    for (let delay = 500; delay < reverbLength; delay += 100) {
      if (i + delay < result.length) {
        result[i + delay] += audioData[i] * (mix * (1 - delay / reverbLength));
      }
    }
  }
  
  return result.slice(0, audioData.length);
}
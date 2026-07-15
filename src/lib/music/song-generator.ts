import {
  NoteName,
  ScaleType,
  SectionType,
  DynamicMarking,
  SongForm,
  SongSection,
  Chord,
  TimeSignature,
  COMMON_TIME_SIGNATURES,
} from './music-theory';
import {
  generateLyrics,
  LyricData,
  LyricGenerationConfig,
  RhymeScheme,
  analyzeEmotion,
  emotionToScale,
  emotionToBPM,
  emotionToDynamic,
} from './lyrics-generator';
import {
  generateSectionMelody,
  generateChordProgression,
  SectionMelody,
  MelodyGenerationConfig,
  MelodyStyle,
} from './melody-generator';
import {
  generateRhythmSection,
  RhythmSection,
} from './rhythm-arranger';
import {
  arrangeSection,
  ArrangedSection,
  ArrangementConfig,
} from './arrangement';
import {
  applyFullDynamics,
  DynamicsResult,
} from './dynamics-engine';
import {
  assembleCompleteSong,
  CompleteSong,
  exportSongAsText,
  exportChordPro,
  exportJSON,
} from './sheet-music';
import {
  analyzeStyle,
  StyleAnalysisResult,
} from './style-analyzer';
import {
  MusicGenre,
} from './genre-presets';
import {
  transferStyle,
  StyleTransferConfig,
  TransferResult,
} from './style-transfer';
import {
  createCloneConfig,
  VoiceModelConfig,
  CloneEngine,
} from './voice-clone';
import {
  stylizeLyrics,
  LyricStyleConfig,
  StylizedLyrics,
} from './lyric-stylizer';
import {
  createMixConfig,
  createMasteringConfig,
  MixConfig,
  MasteringConfig,
  MixingEngine,
} from './mixing-mastering';
import {
  checkCopyright,
  CopyrightCheckInput,
  CopyrightCheckResult,
} from './copyright-check';
import {
  PENTATONIC_SCALES,
  PentatonicMode,
  getPentatonicScale,
  getPentatonicChords,
  generatePentatonicProgression,
} from './pentatonic-scale';
import {
  CHINESE_INSTRUMENTS,
  ChineseInstrumentCode,
  generateInstrumentPreset,
  getInstrumentTimbre,
} from './chinese-instruments';
import {
  CHINESE_TECHNIQUES,
  TechniqueCode,
  applyTechnique,
} from './chinese-techniques';
import {
  CHINESE_GENRES,
  ChineseGenreName,
  generateGenreConfig,
  getGenreBPM,
} from './chinese-genres';
import {
  SheetMusicCode,
  EncodedNote,
  NoteDurationCode,
  LabeledSheetMusic,
  DatasetLabel,
  SectionTypeCode,
  encodeSheetMusic,
  encodeLabeledSheetMusic,
  generateAutoLabels,
  generateSampleCode,
  generateSampleDataset,
} from './sheet-music-encoder';

export interface SongGenerationConfig {
  theme: string;
  mood: string;
  style: MelodyStyle;
  sections: SectionType[];
  rhymeScheme?: RhymeScheme;
  linesPerSection?: number;
  syllablesPerLine?: number;
  barsPerSection?: number;
  customKey?: NoteName;
  customScale?: ScaleType;
  customBpm?: number;
  timeSignature?: TimeSignature;
  baseDynamic?: DynamicMarking;
  arrangementStrategy?: 'gradual' | 'sudden' | 'wave';
  referenceAudioData?: Float32Array;
  referenceSampleRate?: number;
  targetGenre?: MusicGenre;
  transferIntensity?: number;
  voiceModelConfig?: VoiceModelConfig;
  applyMixing?: boolean;
  mixingEngine?: MixingEngine;
  streamingPreset?: 'spotify' | 'apple' | 'youtube' | 'custom';
  checkCopyright?: boolean;
  chineseGenre?: ChineseGenreName;
  leadInstrument?: ChineseInstrumentCode;
  pentatonicMode?: PentatonicMode;
  technique?: TechniqueCode;
  accompanimentInstruments?: ChineseInstrumentCode[];
}

const DEFAULT_CONFIG: Partial<SongGenerationConfig> = {
  style: 'pop',
  sections: ['intro', 'verse', 'pre_chorus', 'chorus', 'verse', 'pre_chorus', 'chorus', 'bridge', 'chorus', 'outro'],
  rhymeScheme: 'ABAB',
  linesPerSection: 4,
  syllablesPerLine: 8,
  barsPerSection: 8,
  baseDynamic: 'mf',
  arrangementStrategy: 'gradual',
  timeSignature: { beats: 4, beatUnit: 4 },
  transferIntensity: 0.7,
  applyMixing: true,
  mixingEngine: 'manual',
  streamingPreset: 'spotify',
  checkCopyright: true,
};

export interface EnhancedSongResult {
  song: CompleteSong;
  styleAnalysis?: StyleAnalysisResult;
  transferResult?: TransferResult;
  stylizedLyrics?: StylizedLyrics;
  voiceConfig?: VoiceModelConfig;
  mixConfig?: MixConfig;
  masteringConfig?: MasteringConfig;
  copyrightCheck?: CopyrightCheckResult;
  sheetMusicCodes?: string[];
  labeledSheetMusic?: LabeledSheetMusic[];
}

const SECTION_BARS: Record<SectionType, number> = {
  intro: 4,
  verse: 8,
  pre_chorus: 4,
  chorus: 8,
  bridge: 8,
  outro: 4,
  solo: 8,
  interlude: 4,
};

export class SongGenerator {
  private config: SongGenerationConfig;

  constructor(config: SongGenerationConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config } as SongGenerationConfig;
  }

  async generate(): Promise<EnhancedSongResult> {
    const { theme, mood, style, sections } = this.config;

    const emotion = analyzeEmotion(mood + theme);
    let key = this.config.customKey;
    let scale = this.config.customScale;
    let bpm = this.config.customBpm;

    if (!key || !scale) {
      const keyScale = emotionToScale(emotion);
      key = key || keyScale.key;
      scale = scale || keyScale.scale;
    }
    if (!bpm) {
      bpm = emotionToBPM(emotion);
    }

    const baseDynamic = this.config.baseDynamic || emotionToDynamic(emotion);

    if (this.config.chineseGenre || this.config.pentatonicMode) {
      const genreConfig = this.config.chineseGenre ? generateGenreConfig(this.config.chineseGenre) : null;
      if (genreConfig) {
        bpm = genreConfig.bpm;
      }
      
      const pentatonicMode = this.config.pentatonicMode || 'gong';
      const pentatonicScale = PENTATONIC_SCALES[pentatonicMode];
    }

    let styleAnalysis: StyleAnalysisResult | undefined;
    if (this.config.referenceAudioData && this.config.referenceSampleRate) {
      styleAnalysis = analyzeStyle(
        this.config.referenceAudioData,
        this.config.referenceSampleRate
      );
      
      if (styleAnalysis) {
        key = styleAnalysis.key;
        scale = styleAnalysis.scale;
        bpm = styleAnalysis.bpm;
      }
    }

    let transferResult: TransferResult | undefined;
    if (styleAnalysis && this.config.targetGenre) {
      const transferConfig: StyleTransferConfig = {
        referenceStyle: styleAnalysis,
        targetStyle: this.config.targetGenre,
        transferIntensity: this.config.transferIntensity || 0.7,
        preserveChords: true,
        preserveBPM: false,
        preserveKey: false,
      };
      transferResult = transferStyle(transferConfig);

      if (transferResult.targetBpm) bpm = transferResult.targetBpm;
    }

    const lyricStyleConfig: LyricStyleConfig = {
      genre: style as MusicGenre,
      theme,
      mood,
      rhymeScheme: this.config.rhymeScheme || 'ABAB',
      syllablesPerLine: this.config.syllablesPerLine || 8,
      linesPerSection: this.config.linesPerSection || 4,
      emotionAlignment: true,
      culturalElements: true,
    };
    const stylizedLyrics = stylizeLyrics(lyricStyleConfig);

    const lyricConfig: LyricGenerationConfig = {
      theme,
      mood,
      style,
      sections,
      rhymeScheme: this.config.rhymeScheme || 'ABAB',
      linesPerSection: this.config.linesPerSection || 4,
      syllablesPerLine: this.config.syllablesPerLine || 8,
    };
    const lyricData = await generateLyrics(lyricConfig);

    let chordProgression = generateChordProgression(
      key,
      scale,
      emotion,
      4
    );

    if (transferResult && transferResult.chordProgression) {
      chordProgression = transferResult.chordProgression.map(c => ({
        root: c.root as NoteName,
        quality: c.quality,
        bass: c.bass as NoteName,
        notes: c.notes as NoteName[],
      }));
    }

    const songForm = this.buildSongForm(
      sections,
      key,
      scale,
      bpm,
      chordProgression,
      baseDynamic,
      this.config.timeSignature || { beats: 4, beatUnit: 4 }
    );

    const timeSignatureObj = this.config.timeSignature || { beats: 4, beatUnit: 4 };
    const timeSignatureStr = `${timeSignatureObj.beats}/${timeSignatureObj.beatUnit}`;

    const melodyConfig: MelodyGenerationConfig = {
      key,
      scale,
      bpm,
      barsPerSection: this.config.barsPerSection || 8,
      style,
      octaveRange: { min: 3, max: 5 },
      baseDynamic,
    };

    const sectionMelodies: SectionMelody[] = [];
    for (let i = 0; i < sections.length; i++) {
      const sectionType = sections[i];
      const lyricSection = lyricData.sections[i];
      const sectionChords = songForm.sections[i]?.chords || chordProgression;

      if (lyricSection && (sectionType === 'verse' || sectionType === 'chorus' || sectionType === 'pre_chorus' || sectionType === 'bridge')) {
        const melody = generateSectionMelody(lyricSection, melodyConfig, sectionChords);
        sectionMelodies.push(melody);
      } else {
        sectionMelodies.push({
          sectionType,
          phrases: [],
          totalBars: songForm.sections[i]?.bars || 4,
          dynamicRange: { min: baseDynamic, max: baseDynamic },
          emotionArc: [0.5],
        });
      }
    }

    const rhythmSections: RhythmSection[] = [];
    for (let i = 0; i < sections.length; i++) {
      const sectionType = sections[i];
      const sectionEnergy = this.getSectionEnergy(sectionType, i, sections.length);
      const bars = songForm.sections[i]?.bars || 8;

      const rhythm = generateRhythmSection(
        style,
        sectionType,
        sectionEnergy,
        bpm,
        bars,
        this.config.timeSignature || { beats: 4, beatUnit: 4 }
      );
      rhythmSections.push(rhythm);
    }

    const arrangementConfig: ArrangementConfig = {
      style,
      totalSections: sections.length,
      buildStrategy: this.config.arrangementStrategy || 'gradual',
      maxLayers: 6,
    };

    const arrangedSections: ArrangedSection[] = [];
    for (let i = 0; i < sections.length; i++) {
      const sectionType = sections[i];
      const bars = songForm.sections[i]?.bars || 8;
      const sectionChords = songForm.sections[i]?.chords || chordProgression;
      const sectionDynamic = songForm.sections[i]?.dynamic || baseDynamic;

      const arranged = arrangeSection(
        sectionType,
        this.getSectionName(sectionType, i),
        bars,
        sectionChords,
        sectionMelodies[i],
        rhythmSections[i],
        arrangementConfig,
        key,
        scale,
        sectionDynamic
      );
      arrangedSections.push(arranged);
    }

    const dynamics = applyFullDynamics(
      arrangedSections,
      sectionMelodies,
      rhythmSections,
      style
    );

    const completeSong = assembleCompleteSong(
      lyricData,
      songForm,
      sectionMelodies,
      rhythmSections,
      arrangedSections,
      dynamics,
      style
    );

    const voiceConfig = this.config.voiceModelConfig || createCloneConfig(
      'default-voice',
      'rvc',
      {
        modelPath: '',
        sampleRate: 44100,
        f0Method: 'rmvpe',
        hopLength: 512,
        speakerId: 0,
        pitch: 0,
        formantShift: 0,
        reverbMix: 0.3,
        noiseScale: 0.01,
        denoiseStrength: 0.5,
      }
    );

    let mixConfig: MixConfig | undefined;
    let masteringConfig: MasteringConfig | undefined;
    if (this.config.applyMixing) {
      mixConfig = createMixConfig(
        this.config.mixingEngine || 'manual',
        style as string
      );
      masteringConfig = createMasteringConfig(
        this.config.streamingPreset || 'spotify'
      );
    }

    let copyrightCheckResult: CopyrightCheckResult | undefined;
    if (this.config.checkCopyright) {
      const lyricsText = lyricData.sections
        .map(s => s.lines.join(' '))
        .join(' ');
      
      const copyrightInput: CopyrightCheckInput = {
        lyrics: lyricsText,
        chords: chordProgression.map(c => c.root + c.quality),
      };
      
      copyrightCheckResult = checkCopyright(copyrightInput);
    }

    const sheetMusicCodes = this.generateSheetMusicCodes(
      sectionMelodies,
      arrangedSections,
      key,
      scale,
      bpm,
      timeSignatureStr,
      this.config.chineseGenre,
      this.config.leadInstrument,
      this.config.pentatonicMode,
      this.config.technique
    );

    const labeledSheetMusic = this.generateLabeledDataset(
      sheetMusicCodes,
      this.config.chineseGenre,
      this.config.leadInstrument,
      this.config.pentatonicMode,
      this.config.technique
    );

    return {
      song: completeSong,
      styleAnalysis,
      transferResult,
      stylizedLyrics,
      voiceConfig,
      mixConfig,
      masteringConfig,
      copyrightCheck: copyrightCheckResult,
      sheetMusicCodes,
      labeledSheetMusic,
    };
  }

  private buildSongForm(
    sections: SectionType[],
    key: NoteName,
    scale: ScaleType,
    baseBpm: number,
    chordProgression: Chord[],
    baseDynamic: DynamicMarking,
    timeSignature: TimeSignature
  ): SongForm {
    const songSections: SongSection[] = [];
    let totalBars = 0;

    const dynamicProgression: DynamicMarking[] = ['mp', 'mf', 'f', 'ff', 'f', 'mf', 'ff', 'f', 'fff', 'pp'];
    const energyProgression = [0.2, 0.4, 0.6, 0.9, 0.5, 0.7, 0.95, 0.8, 1.0, 0.3];

    sections.forEach((sectionType, i) => {
      const bars = SECTION_BARS[sectionType] || 8;
      totalBars += bars;

      const dynamicIdx = Math.min(i, dynamicProgression.length - 1);
      const energyIdx = Math.min(i, energyProgression.length - 1);

      const sectionChords: Chord[] = [];
      const chordsPerBar = Math.max(1, Math.floor(chordProgression.length / 2));
      for (let b = 0; b < bars; b++) {
        sectionChords.push(chordProgression[b % chordProgression.length]);
      }

      let adjustedBpm = baseBpm;
      if (sectionType === 'chorus') adjustedBpm += 5;
      if (sectionType === 'bridge') adjustedBpm -= 3;
      if (sectionType === 'outro') adjustedBpm -= 5;

      songSections.push({
        type: sectionType,
        name: this.getSectionName(sectionType, i),
        bars,
        bpm: adjustedBpm,
        key,
        scale,
        chords: sectionChords.slice(0, Math.max(4, bars / 2)),
        dynamic: dynamicProgression[dynamicIdx],
        energy: energyProgression[energyIdx],
      });
    });

    return {
      sections: songSections,
      totalBars,
      key,
      scale,
      timeSignature,
      baseBpm,
    };
  }

  private getSectionName(sectionType: SectionType, index: number): string {
    const names: Record<SectionType, string> = {
      intro: '引子',
      verse: '主歌',
      pre_chorus: '预副歌',
      chorus: '副歌',
      bridge: '桥段',
      outro: '尾声',
      solo: '独奏',
      interlude: '间奏',
    };

    let count = 1;
    for (let i = 0; i < index; i++) {
      if (this.config.sections[i] === sectionType) count++;
    }

    if (count > 1) {
      return `${names[sectionType]}${count}`;
    }
    return names[sectionType];
  }

  private getSectionEnergy(sectionType: SectionType, index: number, total: number): number {
    const baseEnergies: Record<SectionType, number> = {
      intro: 0.2,
      verse: 0.4,
      pre_chorus: 0.6,
      chorus: 0.9,
      bridge: 0.7,
      outro: 0.3,
      solo: 0.85,
      interlude: 0.5,
    };

    let energy = baseEnergies[sectionType] || 0.5;

    const progress = index / Math.max(1, total - 1);
    const buildUp = progress * 0.2;
    energy += buildUp;

    return Math.min(1, Math.max(0, energy));
  }

  private durationToCode(duration: number): NoteDurationCode {
    if (duration >= 4) return 'W';
    if (duration >= 2) return 'H';
    if (duration >= 1) return 'Q';
    if (duration >= 0.5) return 'E';
    return 'S';
  }

  private isDotted(duration: number): boolean {
    const baseDurations = [4, 2, 1, 0.5, 0.25];
    for (const base of baseDurations) {
      if (Math.abs(duration - base * 1.5) < 0.01) {
        return true;
      }
    }
    return false;
  }

  private generateSheetMusicCodes(
    sectionMelodies: SectionMelody[],
    arrangedSections: ArrangedSection[],
    key: NoteName,
    scale: ScaleType,
    bpm: number,
    timeSignature: string,
    chineseGenre?: ChineseGenreName,
    leadInstrument?: ChineseInstrumentCode,
    pentatonicMode?: PentatonicMode,
    technique?: TechniqueCode
  ): string[] {
    const codes: string[] = [];
    const instrument = leadInstrument || 'GQ';
    const modeCode = pentatonicMode ? PENTATONIC_SCALES[pentatonicMode].code : 'WG';
    const primaryTechnique = technique ? [technique] : [];

    sectionMelodies.forEach((sectionMelody, i) => {
      const arranged = arrangedSections[i];
      if (!arranged) return;

      const notes: EncodedNote[] = [];

      for (const phrase of sectionMelody.phrases) {
        for (const note of phrase.notes) {
          if (note.rest) {
            notes.push({
              note: 'R',
              octave: 0,
              duration: this.durationToCode(note.duration),
              dotted: this.isDotted(note.duration),
              rest: true,
              techniques: [],
            });
          } else {
            const noteTechniques: TechniqueCode[] = [];
            if (primaryTechnique.length > 0 && Math.random() > 0.7) {
              noteTechniques.push(primaryTechnique[0]);
            }

            notes.push({
              note: note.name,
              octave: note.octave,
              duration: this.durationToCode(note.duration),
              dotted: this.isDotted(note.duration),
              rest: false,
              techniques: noteTechniques,
            });
          }
        }
      }

      if (notes.length === 0) {
        const pentatonicScale = getPentatonicScale(key, pentatonicMode || 'gong');
        const sampleNotes = pentatonicScale.slice(5, 9);
        for (let j = 0; j < 4; j++) {
          const noteMatch = sampleNotes[j]?.match(/([A-G][#b]?)(\d+)/);
          if (noteMatch) {
            notes.push({
              note: noteMatch[1],
              octave: parseInt(noteMatch[2]),
              duration: 'Q',
              dotted: false,
              rest: false,
              techniques: j === 3 ? primaryTechnique : [],
            });
          }
        }
      }

      const sheet: SheetMusicCode = {
        mode: modeCode,
        timeSignature,
        bpm: arranged.bpm || bpm,
        instrument,
        techniques: primaryTechnique,
        notes,
      };

      codes.push(encodeSheetMusic(sheet));
    });

    return codes;
  }

  private generateLabeledDataset(
    codes: string[],
    chineseGenre?: ChineseGenreName,
    leadInstrument?: ChineseInstrumentCode,
    pentatonicMode?: PentatonicMode,
    technique?: TechniqueCode
  ): LabeledSheetMusic[] {
    const result: LabeledSheetMusic[] = [];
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

    codes.forEach((code, i) => {
      const sectionType = sectionTypes[i % sectionTypes.length];
      const autoLabels = generateAutoLabels(code);

      const labels: DatasetLabel = {
        genre: chineseGenre || '江南婉约',
        instrument: leadInstrument ? instrumentNames[leadInstrument] : autoLabels.instrument || '古筝',
        mode: pentatonicMode ? modeNames[pentatonicMode] : autoLabels.mode || '五声宫调',
        techniques: technique ? techniqueNames[technique] : autoLabels.techniques || '无特殊技法',
        sectionType,
      };

      result.push({ code, labels });
    });

    return result;
  }
}

export async function generateSong(config: SongGenerationConfig): Promise<EnhancedSongResult> {
  const generator = new SongGenerator(config);
  return generator.generate();
}

export async function generateClonedSong(
  referenceAudioData: Float32Array,
  sampleRate: number,
  config: Omit<SongGenerationConfig, 'referenceAudioData' | 'referenceSampleRate'>
): Promise<EnhancedSongResult> {
  const generator = new SongGenerator({
    ...config,
    referenceAudioData,
    referenceSampleRate: sampleRate,
  });
  return generator.generate();
}

export { exportSongAsText, exportChordPro, exportJSON };

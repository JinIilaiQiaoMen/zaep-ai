export type SimilarityAlgorithm = 'cosine' | 'pearson' | 'euclidean' | 'dtw';

export interface CopyrightCheckConfig {
  algorithm: SimilarityAlgorithm;
  threshold: number;
  checkLyrics: boolean;
  checkMelody: boolean;
  checkChords: boolean;
  checkRhythm: boolean;
  referenceDatabase: string[];
  maxResults: number;
}

export interface SimilarityMatch {
  title: string;
  artist: string;
  similarity: number;
  matchType: 'lyrics' | 'melody' | 'chords' | 'rhythm' | 'combined';
  matchDetails: MatchDetail[];
}

export interface MatchDetail {
  section: string;
  similarity: number;
  referenceSection?: string;
  timestamp?: number;
}

export interface CopyrightCheckResult {
  success: boolean;
  matches: SimilarityMatch[];
  overallSimilarity: number;
  riskLevel: 'low' | 'medium' | 'high';
  recommendations: string[];
  details: CheckDetail[];
}

export interface CheckDetail {
  type: 'lyrics' | 'melody' | 'chords' | 'rhythm';
  similarity: number;
  matches: SimilarityMatch[];
}

export interface MelodyPattern {
  notes: number[];
  durations: number[];
  startTimes: number[];
}

export interface ChordProgression {
  chords: string[];
  durations: number[];
}

export interface RhythmPattern {
  onsets: number[];
  durations: number[];
  intensities: number[];
}

const COPYRIGHT_DATABASE: Array<{
  title: string;
  artist: string;
  lyrics?: string;
  chords?: string[];
  melody?: number[];
  rhythm?: number[];
}> = [
  { title: '示例歌曲1', artist: '示例歌手A', lyrics: '这是一段示例歌词', chords: ['C', 'G', 'Am', 'F'] },
  { title: '示例歌曲2', artist: '示例歌手B', lyrics: '另一段示例歌词内容', chords: ['D', 'A', 'Bm', 'G'] },
  { title: '示例歌曲3', artist: '示例歌手C', lyrics: '第三段示例歌词文本', chords: ['G', 'C', 'D', 'Em'] },
  { title: '示例歌曲4', artist: '示例歌手D', lyrics: '第四段示例歌词段落', chords: ['F', 'C', 'G', 'Am'] },
  { title: '示例歌曲5', artist: '示例歌手E', lyrics: '第五段示例歌词内容', chords: ['A', 'E', 'F#m', 'D'] },
];

export function createCopyrightCheckConfig(
  options?: Partial<CopyrightCheckConfig>
): CopyrightCheckConfig {
  const defaults: CopyrightCheckConfig = {
    algorithm: 'cosine',
    threshold: 0.7,
    checkLyrics: true,
    checkMelody: true,
    checkChords: true,
    checkRhythm: true,
    referenceDatabase: [],
    maxResults: 5,
  };
  
  return { ...defaults, ...options };
}

export function checkCopyright(
  input: CopyrightCheckInput,
  config?: Partial<CopyrightCheckConfig>
): CopyrightCheckResult {
  const checkConfig = createCopyrightCheckConfig(config);
  
  const details: CheckDetail[] = [];
  const allMatches: SimilarityMatch[] = [];
  
  if (checkConfig.checkLyrics && input.lyrics) {
    const lyricsResult = checkLyricsSimilarity(input.lyrics, checkConfig);
    details.push(lyricsResult);
    allMatches.push(...lyricsResult.matches);
  }
  
  if (checkConfig.checkChords && input.chords) {
    const chordsResult = checkChordsSimilarity(input.chords, checkConfig);
    details.push(chordsResult);
    allMatches.push(...chordsResult.matches);
  }
  
  if (checkConfig.checkMelody && input.melody) {
    const melodyResult = checkMelodySimilarity(input.melody, checkConfig);
    details.push(melodyResult);
    allMatches.push(...melodyResult.matches);
  }
  
  if (checkConfig.checkRhythm && input.rhythm) {
    const rhythmResult = checkRhythmSimilarity(input.rhythm, checkConfig);
    details.push(rhythmResult);
    allMatches.push(...rhythmResult.matches);
  }
  
  const overallSimilarity = calculateOverallSimilarity(details);
  const riskLevel = determineRiskLevel(overallSimilarity);
  const recommendations = generateRecommendations(riskLevel, details);
  
  return {
    success: true,
    matches: allMatches.slice(0, checkConfig.maxResults),
    overallSimilarity,
    riskLevel,
    recommendations,
    details,
  };
}

export interface CopyrightCheckInput {
  lyrics?: string;
  melody?: MelodyPattern | number[];
  chords?: ChordProgression | string[];
  rhythm?: RhythmPattern | number[];
}

function checkLyricsSimilarity(
  lyrics: string,
  config: CopyrightCheckConfig
): CheckDetail {
  const matches: SimilarityMatch[] = [];
  
  for (const entry of COPYRIGHT_DATABASE) {
    if (!entry.lyrics) continue;
    
    const similarity = calculateTextSimilarity(lyrics, entry.lyrics, config.algorithm);
    
    if (similarity >= config.threshold) {
      matches.push({
        title: entry.title,
        artist: entry.artist,
        similarity,
        matchType: 'lyrics',
        matchDetails: [
          {
            section: 'full',
            similarity,
          },
        ],
      });
    }
  }
  
  return {
    type: 'lyrics',
    similarity: matches.length > 0 ? matches[0].similarity : 0,
    matches,
  };
}

function checkChordsSimilarity(
  chords: ChordProgression | string[],
  config: CopyrightCheckConfig
): CheckDetail {
  const chordArray = Array.isArray(chords) ? chords : chords.chords;
  const matches: SimilarityMatch[] = [];
  
  for (const entry of COPYRIGHT_DATABASE) {
    if (!entry.chords) continue;
    
    const similarity = calculateChordSimilarity(chordArray, entry.chords, config.algorithm);
    
    if (similarity >= config.threshold) {
      matches.push({
        title: entry.title,
        artist: entry.artist,
        similarity,
        matchType: 'chords',
        matchDetails: [
          {
            section: 'progression',
            similarity,
          },
        ],
      });
    }
  }
  
  return {
    type: 'chords',
    similarity: matches.length > 0 ? matches[0].similarity : 0,
    matches,
  };
}

function checkMelodySimilarity(
  melody: MelodyPattern | number[],
  config: CopyrightCheckConfig
): CheckDetail {
  const noteArray = Array.isArray(melody) ? melody : melody.notes;
  const matches: SimilarityMatch[] = [];
  
  for (const entry of COPYRIGHT_DATABASE) {
    if (!entry.melody) continue;
    
    const similarity = calculateSequenceSimilarity(noteArray, entry.melody, config.algorithm);
    
    if (similarity >= config.threshold) {
      matches.push({
        title: entry.title,
        artist: entry.artist,
        similarity,
        matchType: 'melody',
        matchDetails: [
          {
            section: 'melody',
            similarity,
          },
        ],
      });
    }
  }
  
  return {
    type: 'melody',
    similarity: matches.length > 0 ? matches[0].similarity : 0,
    matches,
  };
}

function checkRhythmSimilarity(
  rhythm: RhythmPattern | number[],
  config: CopyrightCheckConfig
): CheckDetail {
  const rhythmArray = Array.isArray(rhythm) ? rhythm : rhythm.onsets;
  const matches: SimilarityMatch[] = [];
  
  for (const entry of COPYRIGHT_DATABASE) {
    if (!entry.rhythm) continue;
    
    const similarity = calculateSequenceSimilarity(rhythmArray, entry.rhythm, config.algorithm);
    
    if (similarity >= config.threshold) {
      matches.push({
        title: entry.title,
        artist: entry.artist,
        similarity,
        matchType: 'rhythm',
        matchDetails: [
          {
            section: 'rhythm',
            similarity,
          },
        ],
      });
    }
  }
  
  return {
    type: 'rhythm',
    similarity: matches.length > 0 ? matches[0].similarity : 0,
    matches,
  };
}

function calculateTextSimilarity(
  text1: string,
  text2: string,
  algorithm: SimilarityAlgorithm
): number {
  const words1 = text1.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  const words2 = text2.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  
  if (words1.length === 0 || words2.length === 0) return 0;
  
  const intersection = words1.filter(w => words2.includes(w));
  
  return intersection.length / Math.max(words1.length, words2.length);
}

function calculateChordSimilarity(
  chords1: string[],
  chords2: string[],
  algorithm: SimilarityAlgorithm
): number {
  if (chords1.length === 0 || chords2.length === 0) return 0;
  
  const normalizedChords1 = normalizeChords(chords1);
  const normalizedChords2 = normalizeChords(chords2);
  
  let matching = 0;
  const minLength = Math.min(normalizedChords1.length, normalizedChords2.length);
  
  for (let i = 0; i < minLength; i++) {
    if (normalizedChords1[i] === normalizedChords2[i]) {
      matching++;
    }
  }
  
  return matching / minLength;
}

function normalizeChords(chords: string[]): string[] {
  const chordMap: Record<string, string> = {
    'C': 'C', 'Cm': 'Cm', 'C7': 'C7', 'Cmaj7': 'Cmaj7',
    'D': 'D', 'Dm': 'Dm', 'D7': 'D7', 'Dmaj7': 'Dmaj7',
    'E': 'E', 'Em': 'Em', 'E7': 'E7', 'Emaj7': 'Emaj7',
    'F': 'F', 'Fm': 'Fm', 'F7': 'F7', 'Fmaj7': 'Fmaj7',
    'G': 'G', 'Gm': 'Gm', 'G7': 'G7', 'Gmaj7': 'Gmaj7',
    'A': 'A', 'Am': 'Am', 'A7': 'A7', 'Amaj7': 'Amaj7',
    'B': 'B', 'Bm': 'Bm', 'B7': 'B7', 'Bmaj7': 'Bmaj7',
  };
  
  return chords.map(c => chordMap[c] || c);
}

function calculateSequenceSimilarity(
  seq1: number[],
  seq2: number[],
  algorithm: SimilarityAlgorithm
): number {
  if (seq1.length === 0 || seq2.length === 0) return 0;
  
  switch (algorithm) {
    case 'cosine':
      return calculateCosineSimilarity(seq1, seq2);
    case 'pearson':
      return calculatePearsonCorrelation(seq1, seq2);
    case 'euclidean':
      return 1 / (1 + calculateEuclideanDistance(seq1, seq2));
    case 'dtw':
      return 1 / (1 + calculateDTW(seq1, seq2));
    default:
      return calculateCosineSimilarity(seq1, seq2);
  }
}

function calculateCosineSimilarity(vec1: number[], vec2: number[]): number {
  const minLength = Math.min(vec1.length, vec2.length);
  let dotProduct = 0;
  let mag1 = 0;
  let mag2 = 0;
  
  for (let i = 0; i < minLength; i++) {
    dotProduct += vec1[i] * vec2[i];
    mag1 += vec1[i] * vec1[i];
    mag2 += vec2[i] * vec2[i];
  }
  
  if (mag1 === 0 || mag2 === 0) return 0;
  
  return dotProduct / (Math.sqrt(mag1) * Math.sqrt(mag2));
}

function calculatePearsonCorrelation(vec1: number[], vec2: number[]): number {
  const minLength = Math.min(vec1.length, vec2.length);
  
  let sum1 = 0, sum2 = 0;
  for (let i = 0; i < minLength; i++) {
    sum1 += vec1[i];
    sum2 += vec2[i];
  }
  
  const mean1 = sum1 / minLength;
  const mean2 = sum2 / minLength;
  
  let numerator = 0;
  let denom1 = 0, denom2 = 0;
  
  for (let i = 0; i < minLength; i++) {
    const diff1 = vec1[i] - mean1;
    const diff2 = vec2[i] - mean2;
    numerator += diff1 * diff2;
    denom1 += diff1 * diff1;
    denom2 += diff2 * diff2;
  }
  
  if (denom1 === 0 || denom2 === 0) return 0;
  
  return numerator / (Math.sqrt(denom1) * Math.sqrt(denom2));
}

function calculateEuclideanDistance(vec1: number[], vec2: number[]): number {
  const minLength = Math.min(vec1.length, vec2.length);
  let sum = 0;
  
  for (let i = 0; i < minLength; i++) {
    sum += Math.pow(vec1[i] - vec2[i], 2);
  }
  
  return Math.sqrt(sum);
}

function calculateDTW(seq1: number[], seq2: number[]): number {
  const n = seq1.length;
  const m = seq2.length;
  const dp: number[][] = Array(n + 1).fill(null).map(() => Array(m + 1).fill(Infinity));
  
  dp[0][0] = 0;
  
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = Math.abs(seq1[i - 1] - seq2[j - 1]);
      dp[i][j] = cost + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  
  return dp[n][m] / Math.max(n, m);
}

function calculateOverallSimilarity(details: CheckDetail[]): number {
  if (details.length === 0) return 0;
  
  let weightedSum = 0;
  let weightSum = 0;
  
  const weights: Record<string, number> = {
    lyrics: 0.35,
    melody: 0.35,
    chords: 0.2,
    rhythm: 0.1,
  };
  
  for (const detail of details) {
    weightedSum += detail.similarity * weights[detail.type];
    weightSum += weights[detail.type];
  }
  
  return weightSum > 0 ? weightedSum / weightSum : 0;
}

function determineRiskLevel(similarity: number): 'low' | 'medium' | 'high' {
  if (similarity >= 0.8) return 'high';
  if (similarity >= 0.5) return 'medium';
  return 'low';
}

function generateRecommendations(
  riskLevel: 'low' | 'medium' | 'high',
  details: CheckDetail[]
): string[] {
  const recommendations: string[] = [];
  
  if (riskLevel === 'high') {
    recommendations.push('检测到高度相似内容，建议修改核心旋律或歌词');
    recommendations.push('考虑更换和弦进行或节奏型');
    recommendations.push('建议咨询专业版权律师进行进一步评估');
  } else if (riskLevel === 'medium') {
    recommendations.push('存在中等相似风险，建议微调相似部分');
    recommendations.push('可考虑添加独特的编曲元素降低相似度');
    recommendations.push('建议保留创作过程记录以备查证');
  } else {
    recommendations.push('版权风险较低，可以正常发布');
    recommendations.push('建议定期进行版权监测');
  }
  
  const highRiskTypes = details.filter(d => d.similarity >= 0.7).map(d => d.type);
  if (highRiskTypes.length > 0) {
    recommendations.push(`重点关注以下方面的原创性: ${highRiskTypes.join(', ')}`);
  }
  
  return recommendations;
}

export function analyzeMelodyUniqueness(melody: number[]): {
  uniquenessScore: number;
  repeatedPatterns: PatternAnalysis[];
} {
  const patterns: PatternAnalysis[] = [];
  
  for (let patternLength = 3; patternLength <= Math.floor(melody.length / 2); patternLength++) {
    const patternMap = new Map<string, number[]>();
    
    for (let i = 0; i <= melody.length - patternLength; i++) {
      const pattern = melody.slice(i, i + patternLength).join(',');
      if (!patternMap.has(pattern)) {
        patternMap.set(pattern, []);
      }
      patternMap.get(pattern)!.push(i);
    }
    
    for (const [pattern, positions] of patternMap) {
      if (positions.length > 1) {
        patterns.push({
          pattern,
          positions,
          count: positions.length,
        });
      }
    }
  }
  
  const uniquenessScore = Math.max(0, 1 - patterns.length / melody.length);
  
  return { uniquenessScore, repeatedPatterns: patterns };
}

export interface PatternAnalysis {
  pattern: string;
  positions: number[];
  count: number;
}

export function analyzeChordOriginality(chords: string[]): {
  originalityScore: number;
  commonProgressions: string[];
} {
  const commonProgressions = [
    ['I', 'V', 'vi', 'IV'],
    ['I', 'vi', 'IV', 'V'],
    ['vi', 'IV', 'I', 'V'],
    ['I', 'IV', 'vi', 'V'],
    ['ii', 'V', 'I'],
    ['I', 'V', 'IV', 'I'],
  ];
  
  const chordNumerals = convertToNumerals(chords);
  const foundProgressions: string[] = [];
  
  for (const prog of commonProgressions) {
    const progStr = prog.join('-');
    const chordStr = chordNumerals.join('-');
    
    if (chordStr.includes(progStr)) {
      foundProgressions.push(progStr);
    }
  }
  
  const originalityScore = Math.max(0, 1 - foundProgressions.length / commonProgressions.length);
  
  return { originalityScore, commonProgressions: foundProgressions };
}

function convertToNumerals(chords: string[]): string[] {
  const keyMap: Record<string, string> = {
    'C': 'I', 'Cm': 'i', 'C7': 'I7', 'Cmaj7': 'Imaj7',
    'D': 'ii', 'Dm': 'ii', 'D7': 'ii7', 'Dmaj7': 'iimaj7',
    'E': 'iii', 'Em': 'iii', 'E7': 'iii7', 'Emaj7': 'iiimaj7',
    'F': 'IV', 'Fm': 'iv', 'F7': 'IV7', 'Fmaj7': 'IVmaj7',
    'G': 'V', 'Gm': 'v', 'G7': 'V7', 'Gmaj7': 'Vmaj7',
    'A': 'vi', 'Am': 'vi', 'A7': 'vi7', 'Amaj7': 'vimaj7',
    'B': 'vii', 'Bm': 'vii', 'B7': 'vii7', 'Bmaj7': 'viimaj7',
  };
  
  return chords.map(c => {
    const root = c.charAt(0);
    const quality = c.slice(1);
    const numeral = keyMap[c] || keyMap[root];
    return numeral || c;
  });
}

export function checkFairUse(
  originalWork: string,
  derivativeWork: string,
  useType: 'commentary' | 'parody' | 'education' | 'transformation' | 'other'
): {
  fairUseScore: number;
  factors: FairUseFactor[];
} {
  const factors: FairUseFactor[] = [];
  
  const similarity = calculateTextSimilarity(originalWork, derivativeWork, 'cosine');
  
  factors.push({
    name: '相似度',
    score: 1 - similarity,
    description: `与原作品的相似度为 ${Math.round(similarity * 100)}%`,
  });
  
  const useTypeScores: Record<string, number> = {
    commentary: 0.8,
    parody: 0.75,
    education: 0.7,
    transformation: 0.85,
    other: 0.5,
  };
  
  factors.push({
    name: '使用目的',
    score: useTypeScores[useType],
    description: `使用类型为${useType === 'commentary' ? '评论' : useType === 'parody' ? '恶搞/戏仿' : useType === 'education' ? '教育' : useType === 'transformation' ? '转换性使用' : '其他'}`,
  });
  
  const proportion = Math.min(derivativeWork.length / originalWork.length, 1);
  factors.push({
    name: '使用比例',
    score: 1 - proportion,
    description: `使用了原作品的 ${Math.round(proportion * 100)}%`,
  });
  
  factors.push({
    name: '市场影响',
    score: 0.6,
    description: '无法确定具体市场影响',
  });
  
  const fairUseScore = factors.reduce((sum, f) => sum + f.score * 0.25, 0);
  
  return { fairUseScore, factors };
}

export interface FairUseFactor {
  name: string;
  score: number;
  description: string;
}
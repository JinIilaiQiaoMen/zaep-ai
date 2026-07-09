import { MusicGenre, getGenrePreset } from './genre-presets';

export interface LyricStyleConfig {
  genre: MusicGenre;
  theme: string;
  mood: string;
  rhymeScheme: string;
  syllablesPerLine: number;
  linesPerSection: number;
  emotionAlignment: boolean;
  culturalElements: boolean;
}

export interface StylizedLyrics {
  verses: LyricSection[];
  chorus: LyricSection;
  bridge?: LyricSection;
  styleProfile: StyleProfile;
}

export interface LyricSection {
  lines: string[];
  emotion: number;
  rhymePattern: string;
}

export interface StyleProfile {
  genre: MusicGenre;
  vocabulary: string[];
  imagery: string[];
  rhythmPattern: string;
  rhymeStyle: string;
  emotionalRange: [number, number];
}

const GENRE_VOCABULARY: Record<MusicGenre, { words: string[]; imagery: string[] }> = {
  pop: {
    words: ['爱', '心', '梦', '情', '你', '我', '他', '思念', '回忆', '温柔', '甜蜜', '幸福', '寂寞', '等待', '拥抱', '眼泪', '微笑', '时光', '永远', '珍惜'],
    imagery: ['星空', '月光', '阳光', '海洋', '花朵', '彩虹', '雨滴', '微风', '灯火', '远方'],
  },
  chinese: {
    words: ['风', '月', '花', '柳', '梦', '情', '愁', '泪', '酒', '琴', '棋', '书', '画', '诗', '词', '剑', '江湖', '红颜', '知己', '流年'],
    imagery: ['山水', '竹林', '烟雨', '江南', '塞北', '古道', '长亭', '明月', '清风', '古琴', '水墨', '丹青', '落花', '流水', '夕阳'],
  },
  electronic: {
    words: ['霓虹', '心跳', '电流', '节奏', '梦', '夜', '光', '影', '迷幻', '觉醒', '自由', '燃烧', '释放', '舞动', '星空', '银河', '宇宙', '未来', '无限', '超越'],
    imagery: ['霓虹灯', '激光', '星空', '极光', '镜像', '矩阵', '数据流', '脉冲', '频谱', '全息'],
  },
  rock: {
    words: ['热血', '梦想', '燃烧', '战斗', '自由', '呐喊', '力量', '勇气', '挑战', '突破', '风暴', '火焰', '钢铁', '狂放', '不羁', '反叛', '激情', '震撼', '永恒', '荣耀'],
    imagery: ['火焰', '闪电', '风暴', '钢铁', '旗帜', '战场', '荆棘', '悬崖', '深渊', '黎明'],
  },
  folk: {
    words: ['故乡', '远方', '归途', '时光', '回忆', '温暖', '质朴', '真诚', '岁月', '流年', '炊烟', '麦田', '星空', '月亮', '小路', '篱笆', '黄昏', '清晨', '宁静', '安详'],
    imagery: ['炊烟', '麦田', '星空', '小路', '篱笆', '溪流', '山谷', '森林', '黄昏', '星空'],
  },
  rnb: {
    words: ['爱', '情', '你', '我', '温柔', '甜蜜', '浪漫', '亲密', '午夜', '灵魂', '心跳', '呼吸', '贴近', '沉醉', '着迷', '迷恋', '深情', '永恒', '承诺', '誓言'],
    imagery: ['月光', '烛光', '玫瑰', '香槟', '丝绸', '羽毛', '夜色', '霓虹', '雨滴', '星空'],
  },
  hiphop: {
    words: ['街头', '梦想', '奋斗', '坚持', '信念', '兄弟', '荣耀', '成功', '金钱', '权力', '自由', '反叛', '真实', '态度', '节奏', '韵律', '力量', '勇气', '挑战', '征服'],
    imagery: ['街头', '涂鸦', '霓虹灯', '跑车', '麦克风', '舞台', '皇冠', '钻石', '金钱', '麦克风'],
  },
  ballad: {
    words: ['爱', '心', '梦', '情', '你', '我', '思念', '回忆', '温柔', '寂寞', '等待', '眼泪', '微笑', '时光', '永远', '珍惜', '离别', '重逢', '承诺', '永恒'],
    imagery: ['月光', '星空', '海洋', '花朵', '雨滴', '微风', '灯火', '远方', '夕阳', '黄昏'],
  },
};

const GENRE_RHYME_PATTERNS: Record<MusicGenre, string[]> = {
  pop: ['ABAB', 'AABB', 'ABBA', 'AAAA'],
  chinese: ['ABAB', 'AABB', 'ABAC', 'ABCB'],
  electronic: ['ABAB', 'AABB', 'ABBA', 'ABAC'],
  rock: ['AABB', 'ABAB', 'ABBA', 'AAAA'],
  folk: ['ABAB', 'ABCB', 'AABB', 'ABAC'],
  rnb: ['ABAB', 'AABB', 'ABBA', 'ABAC'],
  hiphop: ['AABB', 'ABAB', 'ABBA', 'AAAA'],
  ballad: ['ABAB', 'AABB', 'ABBA', 'ABCB'],
};

const GENRE_RHYTHM_PATTERNS: Record<MusicGenre, { beatsPerLine: number; syncopation: number }> = {
  pop: { beatsPerLine: 8, syncopation: 0.3 },
  chinese: { beatsPerLine: 7, syncopation: 0.2 },
  electronic: { beatsPerLine: 8, syncopation: 0.5 },
  rock: { beatsPerLine: 8, syncopation: 0.4 },
  folk: { beatsPerLine: 6, syncopation: 0.2 },
  rnb: { beatsPerLine: 8, syncopation: 0.5 },
  hiphop: { beatsPerLine: 10, syncopation: 0.6 },
  ballad: { beatsPerLine: 6, syncopation: 0.2 },
};

const EMOTION_LEXICON: Record<string, { valence: number; energy: number }> = {
  '快乐': { valence: 0.9, energy: 0.8 },
  '幸福': { valence: 0.85, energy: 0.7 },
  '甜蜜': { valence: 0.8, energy: 0.6 },
  '温柔': { valence: 0.7, energy: 0.4 },
  '平静': { valence: 0.6, energy: 0.3 },
  '思念': { valence: 0.5, energy: 0.4 },
  '忧愁': { valence: 0.3, energy: 0.4 },
  '悲伤': { valence: 0.2, energy: 0.5 },
  '痛苦': { valence: 0.1, energy: 0.6 },
  '愤怒': { valence: 0.1, energy: 0.9 },
  '激情': { valence: 0.7, energy: 0.9 },
  '希望': { valence: 0.8, energy: 0.6 },
  '梦想': { valence: 0.75, energy: 0.7 },
  '自由': { valence: 0.8, energy: 0.8 },
  '孤独': { valence: 0.25, energy: 0.3 },
};

export function stylizeLyrics(config: LyricStyleConfig): StylizedLyrics {
  const genreConfig = GENRE_VOCABULARY[config.genre];
  const rhymePatterns = GENRE_RHYME_PATTERNS[config.genre];
  const rhythmPattern = GENRE_RHYTHM_PATTERNS[config.genre];
  
  const rhymeScheme = config.rhymeScheme || rhymePatterns[Math.floor(Math.random() * rhymePatterns.length)];
  
  const styleProfile: StyleProfile = {
    genre: config.genre,
    vocabulary: genreConfig.words,
    imagery: genreConfig.imagery,
    rhythmPattern: `${rhythmPattern.beatsPerLine} beats`,
    rhymeStyle: rhymeScheme,
    emotionalRange: config.mood === 'happy' ? [0.6, 0.9] : config.mood === 'sad' ? [0.1, 0.4] : [0.3, 0.7],
  };

  const verses: LyricSection[] = [];
  for (let i = 0; i < 2; i++) {
    verses.push(generateLyricSection(config, styleProfile, 'verse'));
  }

  const chorus = generateLyricSection(config, styleProfile, 'chorus');
  
  let bridge: LyricSection | undefined;
  if (Math.random() > 0.5) {
    bridge = generateLyricSection(config, styleProfile, 'bridge');
  }

  return {
    verses,
    chorus,
    bridge,
    styleProfile,
  };
}

function generateLyricSection(
  config: LyricStyleConfig,
  profile: StyleProfile,
  sectionType: string
): LyricSection {
  const lines: string[] = [];
  const rhymePattern = profile.rhymeStyle;
  const emotion = sectionType === 'chorus' ? 0.8 : 0.5 + Math.random() * 0.3;

  const lineCount = config.linesPerSection || 4;
  const syllableCount = config.syllablesPerLine || 8;

  const rhymeGroups: Record<string, string[]> = {};
  for (let i = 0; i < lineCount; i++) {
    const rhymeGroup = rhymePattern[i % rhymePattern.length];
    if (!rhymeGroups[rhymeGroup]) {
      rhymeGroups[rhymeGroup] = [];
    }
    rhymeGroups[rhymeGroup].push(String(i));
  }

  const usedWords: Set<string> = new Set();

  for (let i = 0; i < lineCount; i++) {
    const rhymeGroup = rhymePattern[i % rhymePattern.length];
    const groupLines = rhymeGroups[rhymeGroup];
    const isFirstInGroup = groupLines[0] === String(i);
    
    let line: string;
    if (isFirstInGroup) {
      line = generateLine(config, profile, syllableCount, usedWords);
    } else {
      const firstLine = lines[parseInt(groupLines[0])];
      line = generateRhymeLine(config, profile, syllableCount, firstLine, usedWords);
    }
    
    lines.push(line);
  }

  return {
    lines,
    emotion,
    rhymePattern,
  };
}

function generateLine(
  config: LyricStyleConfig,
  profile: StyleProfile,
  syllables: number,
  usedWords: Set<string>
): string {
  const words = profile.vocabulary;
  const imagery = profile.imagery;
  
  const themeWords = extractThemeWords(config.theme);
  
  const availableWords = [...words, ...themeWords, ...imagery].filter(w => !usedWords.has(w));
  
  if (availableWords.length === 0) {
    return '时光流转岁月如歌';
  }

  const lineWords: string[] = [];
  let totalSyllables = 0;
  
  while (totalSyllables < syllables && availableWords.length > 0) {
    const word = availableWords[Math.floor(Math.random() * availableWords.length)];
    const wordSyllables = getSyllableCount(word);
    
    if (totalSyllables + wordSyllables <= syllables) {
      lineWords.push(word);
      usedWords.add(word);
      totalSyllables += wordSyllables;
    }
  }
  
  if (lineWords.length === 0) {
    return '岁月如歌时光荏苒';
  }

  return lineWords.join('');
}

function generateRhymeLine(
  config: LyricStyleConfig,
  profile: StyleProfile,
  syllables: number,
  targetLine: string,
  usedWords: Set<string>
): string {
  const rhymeWord = getLastWord(targetLine);
  const rhymeSound = getRhymeSound(rhymeWord);
  
  const rhymingWords = findRhymingWords(rhymeSound, profile.vocabulary);
  
  const availableWords = rhymingWords.filter(w => !usedWords.has(w));
  
  if (availableWords.length === 0) {
    return generateLine(config, profile, syllables, usedWords);
  }

  const lineWords: string[] = [];
  let totalSyllables = 0;
  
  while (totalSyllables < syllables - getSyllableCount(rhymeWord) && profile.vocabulary.length > 0) {
    const word = profile.vocabulary[Math.floor(Math.random() * profile.vocabulary.length)];
    if (!usedWords.has(word)) {
      const wordSyllables = getSyllableCount(word);
      if (totalSyllables + wordSyllables <= syllables - 2) {
        lineWords.push(word);
        usedWords.add(word);
        totalSyllables += wordSyllables;
      }
    }
  }
  
  const rhymeChoice = availableWords[Math.floor(Math.random() * availableWords.length)];
  lineWords.push(rhymeChoice);
  usedWords.add(rhymeChoice);
  
  return lineWords.join('');
}

function extractThemeWords(theme: string): string[] {
  const themes: Record<string, string[]> = {
    '爱情': ['爱', '情', '恋', '思念', '温柔', '甜蜜', '拥抱', '亲吻', '承诺', '永恒'],
    '友情': ['朋友', '兄弟', '姐妹', '情谊', '真诚', '信任', '陪伴', '支持', '默契', '回忆'],
    '梦想': ['梦想', '追求', '奋斗', '坚持', '信念', '勇气', '希望', '未来', '目标', '成功'],
    '故乡': ['故乡', '家园', '思念', '乡愁', '回忆', '童年', '亲人', '温暖', '归途', '远方'],
    '青春': ['青春', '梦想', '激情', '热血', '奋斗', '迷茫', '成长', '蜕变', '回忆', '珍惜'],
    '自然': ['山水', '花鸟', '风雨', '日月', '星辰', '海洋', '森林', '草原', '河流', '山川'],
    '思念': ['思念', '想念', '牵挂', '等待', '期盼', '守望', '回忆', '往事', '时光', '岁月'],
    '离别': ['离别', '再见', '珍重', '牵挂', '思念', '不舍', '泪水', '祝福', '重逢', '约定'],
  };
  
  for (const [key, words] of Object.entries(themes)) {
    if (theme.includes(key)) {
      return words;
    }
  }
  
  return [];
}

function getSyllableCount(word: string): number {
  const count = word.length;
  if (count <= 1) return 1;
  if (count <= 2) return 2;
  if (count <= 3) return 2;
  return 3;
}

function getLastWord(line: string): string {
  const words = line.split(/[，。！？、\s]+/);
  return words[words.length - 1] || '';
}

function getRhymeSound(word: string): string {
  const rhymeMap: Record<string, string> = {
    '光': 'ang', '方': 'ang', '望': 'ang', '想': 'ang', '唱': 'ang', '响': 'ang',
    '心': 'in', '情': 'ing', '明': 'ing', '听': 'ing', '星': 'ing', '行': 'ing',
    '梦': 'eng', '风': 'eng', '声': 'eng', '灯': 'eng', '冷': 'eng', '等': 'eng',
    '你': 'i', '我': 'o', '他': 'a', '爱': 'ai', '海': 'ai', '白': 'ai',
    '泪': 'ei', '美': 'ei', '醉': 'ui', '飞': 'ei', '会': 'ui', '累': 'ei',
    '夜': 'e', '月': 'ue', '雪': 'ue', '别': 'ie', '写': 'ie', '谢': 'ie',
    '雨': 'u', '语': 'u', '树': 'u', '路': 'u', '住': 'u', '苦': 'u',
    '天': 'ian', '前': 'ian', '年': 'ian', '边': 'ian', '间': 'ian', '面': 'ian',
  };
  
  for (const char of word.split('').reverse()) {
    if (rhymeMap[char]) {
      return rhymeMap[char];
    }
  }
  
  return word.slice(-1);
}

function findRhymingWords(sound: string, vocabulary: string[]): string[] {
  return vocabulary.filter(word => {
    for (const char of word.split('').reverse()) {
      if (getRhymeSound(char) === sound) {
        return true;
      }
      break;
    }
    return false;
  });
}

export function analyzeLyricEmotion(lyrics: string): { valence: number; energy: number } {
  let totalValence = 0;
  let totalEnergy = 0;
  let wordCount = 0;
  
  const words = lyrics.split(/[，。！？、\s]+/);
  
  for (const word of words) {
    if (EMOTION_LEXICON[word]) {
      totalValence += EMOTION_LEXICON[word].valence;
      totalEnergy += EMOTION_LEXICON[word].energy;
      wordCount++;
    }
  }
  
  if (wordCount === 0) {
    return { valence: 0.5, energy: 0.5 };
  }
  
  return {
    valence: Math.round((totalValence / wordCount) * 100) / 100,
    energy: Math.round((totalEnergy / wordCount) * 100) / 100,
  };
}

export function alignLyricsToEmotion(
  lyrics: StylizedLyrics,
  targetEmotion: { valence: number; energy: number }
): StylizedLyrics {
  const emotionDiff = {
    valence: targetEmotion.valence - 0.5,
    energy: targetEmotion.energy - 0.5,
  };
  
  const adjustedVerses = lyrics.verses.map(verse => ({
    ...verse,
    emotion: adjustEmotion(verse.emotion, emotionDiff),
  }));
  
  return {
    ...lyrics,
    verses: adjustedVerses,
    chorus: {
      ...lyrics.chorus,
      emotion: adjustEmotion(lyrics.chorus.emotion, emotionDiff),
    },
    bridge: lyrics.bridge ? {
      ...lyrics.bridge,
      emotion: adjustEmotion(lyrics.bridge.emotion, emotionDiff),
    } : undefined,
  };
}

function adjustEmotion(emotion: number, diff: { valence: number; energy: number }): number {
  const adjusted = emotion + (diff.valence + diff.energy) / 2;
  return Math.min(1, Math.max(0, adjusted));
}

export function createStylePrompt(genre: MusicGenre, theme: string): string {
  const preset = getGenrePreset(genre);
  const vocab = GENRE_VOCABULARY[genre];
  
  return `${preset.description}。主题：${theme}。使用以下词汇：${vocab.words.slice(0, 10).join('、')}。使用以下意象：${vocab.imagery.slice(0, 5).join('、')}。${preset.nameZh}风格，${preset.bpmRange.default} BPM。`;
}
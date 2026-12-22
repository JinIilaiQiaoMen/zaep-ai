export type AgeGroup = 'young' | 'youth' | 'middle' | 'senior';

export interface AgeGroupProfile {
  id: AgeGroup;
  name: string;
  ageRange: string;
  description: string;
  preferredGenres: string[];
  preferredBpmRange: [number, number];
  preferredEnergyRange: [number, number];
  preferredValenceRange: [number, number];
  communicationStyle: string;
  culturalReferences: string[];
  themeKeywords: string[];
  emotionMapping: Record<string, string[]>;
}

export interface AudioAnalysisResult {
  bpm: number;
  energy: number;
  valence: number;
  key: string;
  mode: string;
  duration: number;
  genres: { name: string; score: number }[];
  spectralCentroid: number;
  dynamicRange: number;
}

export interface ThemeAdaptation {
  ageGroup: AgeGroup;
  profile: AgeGroupProfile;
  originalTheme: string;
  adaptedTheme: string;
  adaptationScore: number;
  reasoning: string;
  suggestedKeywords: string[];
}

export const AGE_GROUP_PROFILES: Record<AgeGroup, AgeGroupProfile> = {
  young: {
    id: 'young',
    name: '年轻人',
    ageRange: '18-25岁',
    description: 'Z世代，热爱潮流，追求个性表达',
    preferredGenres: ['电子EDM', '流行Pop', '嘻哈Hiphop', 'K-pop', '摇滚Rock'],
    preferredBpmRange: [110, 160],
    preferredEnergyRange: [70, 100],
    preferredValenceRange: [60, 95],
    communicationStyle: '潮流用语，网络梗，简洁有力',
    culturalReferences: ['短视频', '社交媒体', '游戏', '动漫', '明星偶像'],
    themeKeywords: ['潮流', '个性', '自由', '梦想', '热血', '青春', '燃', '酷', '炸场', '出圈'],
    emotionMapping: {
      happy: ['嗨', '爽', '燃', '炸', '酷'],
      sad: ['emo', '破防', '心碎', '扎心', 'be'],
      love: ['磕', 'CP', '双向奔赴', '宿命感', '甜'],
      nostalgic: ['爷青回', 'DNA动了', '回忆杀'],
    },
  },
  youth: {
    id: 'youth',
    name: '青年人',
    ageRange: '26-35岁',
    description: '社会中坚，追求品质生活，关注情感共鸣',
    preferredGenres: ['抒情Ballad', '流行Pop', 'R&B Soul', '民谣Folk', '国风'],
    preferredBpmRange: [75, 120],
    preferredEnergyRange: [40, 75],
    preferredValenceRange: [40, 75],
    communicationStyle: '成熟稳重，情感细腻，富有哲理',
    culturalReferences: ['都市生活', '职场', '家庭', '旅行', '文艺'],
    themeKeywords: ['人生', '成长', '遇见', '告别', '时光', '远方', '感悟', '温暖', '治愈', '共鸣'],
    emotionMapping: {
      happy: ['温暖', '治愈', '美好', '幸福', '释然'],
      sad: ['遗憾', '思念', '无奈', '释怀', '淡然'],
      love: ['陪伴', '守护', '承诺', '永恒', '默契'],
      nostalgic: ['回忆', '时光', '青春', '岁月', '往事'],
    },
  },
  middle: {
    id: 'middle',
    name: '中年人',
    ageRange: '36-55岁',
    description: '家庭支柱，注重内涵，怀念经典',
    preferredGenres: ['经典流行', '抒情Ballad', '民歌', '红歌', '轻音乐'],
    preferredBpmRange: [60, 95],
    preferredEnergyRange: [25, 60],
    preferredValenceRange: [35, 70],
    communicationStyle: '含蓄内敛，注重意境，强调情感真挚',
    culturalReferences: ['经典老歌', '影视金曲', '时代记忆', '家国情怀'],
    themeKeywords: ['岁月', '人生', '故乡', '亲情', '奋斗', '坚持', '感恩', '真情', '初心', '传承'],
    emotionMapping: {
      happy: ['喜悦', '欣慰', '满足', '幸福', '温暖'],
      sad: ['感慨', '思念', '乡愁', '牵挂', '不舍'],
      love: ['深情', '相守', '永恒', '珍惜', '陪伴'],
      nostalgic: ['往事', '岁月', '青春', '回忆', '经典'],
    },
  },
  senior: {
    id: 'senior',
    name: '老年人',
    ageRange: '55岁以上',
    description: '享受晚年，偏爱传统，追求宁静祥和',
    preferredGenres: ['民歌', '红歌', '戏曲', '轻音乐', '古典'],
    preferredBpmRange: [50, 80],
    preferredEnergyRange: [15, 45],
    preferredValenceRange: [30, 65],
    communicationStyle: '传统典雅，注重意境，充满温情',
    culturalReferences: ['红色经典', '传统戏曲', '民族音乐', '怀旧金曲'],
    themeKeywords: ['岁月', '人生', '故乡', '亲情', '感恩', '和谐', '幸福', '安康', '夕阳', '团圆'],
    emotionMapping: {
      happy: ['幸福', '喜悦', '满足', '祥和', '安康'],
      sad: ['思念', '牵挂', '乡愁', '感慨', '怀念'],
      love: ['深情', '相守', '亲情', '关爱', '陪伴'],
      nostalgic: ['往事', '岁月', '回忆', '经典', '青春'],
    },
  },
};

export function getAgeGroupProfile(id: AgeGroup): AgeGroupProfile {
  return AGE_GROUP_PROFILES[id];
}

export function getAllAgeGroups(): AgeGroupProfile[] {
  return Object.values(AGE_GROUP_PROFILES);
}

export function analyzeAudioForAgeFit(
  analysis: AudioAnalysisResult
): Record<AgeGroup, number> {
  const scores: Record<AgeGroup, number> = {
    young: 0,
    youth: 0,
    middle: 0,
    senior: 0,
  };

  for (const [group, profile] of Object.entries(AGE_GROUP_PROFILES)) {
    let score = 0;
    let weight = 0;

    const bpmScore = calculateRangeFit(analysis.bpm, profile.preferredBpmRange);
    score += bpmScore * 30;
    weight += 30;

    const energyScore = calculateRangeFit(analysis.energy, profile.preferredEnergyRange);
    score += energyScore * 25;
    weight += 25;

    const valenceScore = calculateRangeFit(analysis.valence, profile.preferredValenceRange);
    score += valenceScore * 20;
    weight += 20;

    const genreMatch = profile.preferredGenres.find(g =>
      analysis.genres.some(ag => ag.name.includes(g.split(' ')[0]))
    );
    if (genreMatch) {
      score += 25;
      weight += 25;
    }

    scores[group as AgeGroup] = Math.round((score / weight) * 100) / 100;
  }

  return scores;
}

function calculateRangeFit(value: number, range: [number, number]): number {
  const [min, max] = range;
  
  if (value >= min && value <= max) {
    const center = (min + max) / 2;
    const distance = Math.abs(value - center);
    const rangeWidth = max - min;
    return Math.max(0.7, 1 - (distance / (rangeWidth / 2)));
  }

  if (value < min) {
    return Math.max(0, 0.7 - (min - value) / (min * 0.3));
  }

  return Math.max(0, 0.7 - (value - max) / (max * 0.3));
}

export function adaptThemeToAgeGroup(
  originalTheme: string,
  analysis: AudioAnalysisResult,
  ageGroup: AgeGroup
): ThemeAdaptation {
  const profile = AGE_GROUP_PROFILES[ageGroup];
  const fitScores = analyzeAudioForAgeFit(analysis);
  const fitScore = fitScores[ageGroup];

  const adaptedTheme = generateAdaptedTheme(originalTheme, profile, analysis);
  const reasoning = generateReasoning(originalTheme, profile, analysis, fitScore);
  const suggestedKeywords = generateSuggestedKeywords(profile, analysis);

  return {
    ageGroup,
    profile,
    originalTheme,
    adaptedTheme,
    adaptationScore: fitScore,
    reasoning,
    suggestedKeywords,
  };
}

function generateAdaptedTheme(
  originalTheme: string,
  profile: AgeGroupProfile,
  analysis: AudioAnalysisResult
): string {
  const keywords = profile.themeKeywords;
  const emotionKeywords = getEmotionKeywords(analysis, profile);
  
  const words = originalTheme.split(' ');
  const adaptedWords = words.map(word => {
    if (Math.random() > 0.6) {
      return keywords[Math.floor(Math.random() * keywords.length)];
    }
    return word;
  });

  const emotionWord = emotionKeywords[Math.floor(Math.random() * emotionKeywords.length)];
  
  return [...adaptedWords, emotionWord].join(' ');
}

function getEmotionKeywords(analysis: AudioAnalysisResult, profile: AgeGroupProfile): string[] {
  if (analysis.valence > 70) {
    return profile.emotionMapping.happy;
  } else if (analysis.valence < 40) {
    return profile.emotionMapping.sad;
  } else if (analysis.bpm > 100) {
    return profile.emotionMapping.happy;
  } else {
    return profile.emotionMapping.nostalgic;
  }
}

function generateReasoning(
  originalTheme: string,
  profile: AgeGroupProfile,
  analysis: AudioAnalysisResult,
  fitScore: number
): string {
  const reasons: string[] = [];

  if (fitScore > 0.7) {
    reasons.push('原曲风格与该年龄段高度契合');
  } else if (fitScore > 0.5) {
    reasons.push('原曲风格与该年龄段有一定契合度');
  } else {
    reasons.push('原曲风格与该年龄段契合度较低，需进行风格调整');
  }

  const dominantGenre = analysis.genres[0]?.name || '未知';
  if (profile.preferredGenres.some(g => g.includes(dominantGenre.split(' ')[0]))) {
    reasons.push(`曲风"${dominantGenre}"符合${profile.name}的音乐偏好`);
  } else {
    reasons.push(`建议将曲风调整为${profile.name}偏好的${profile.preferredGenres[0]}`);
  }

  const bpmStatus = analysis.bpm >= profile.preferredBpmRange[0] && 
                    analysis.bpm <= profile.preferredBpmRange[1]
                    ? '适中' : '需调整';
  reasons.push(`BPM ${analysis.bpm} ${bpmStatus}`);

  return reasons.join('；');
}

function generateSuggestedKeywords(profile: AgeGroupProfile, analysis: AudioAnalysisResult): string[] {
  const emotionKeywords = getEmotionKeywords(analysis, profile);
  const randomKeywords = profile.themeKeywords
    .sort(() => Math.random() - 0.5)
    .slice(0, 5);
  
  return [...emotionKeywords.slice(0, 2), ...randomKeywords];
}

export function getBestFitAgeGroups(
  analysis: AudioAnalysisResult
): AgeGroup[] {
  const scores = analyzeAudioForAgeFit(analysis);
  return Object.entries(scores)
    .sort((a, b) => b[1] - a[1])
    .map(([group]) => group as AgeGroup);
}

export function adaptThemeToAllAgeGroups(
  originalTheme: string,
  analysis: AudioAnalysisResult
): ThemeAdaptation[] {
  const groups = getBestFitAgeGroups(analysis);
  return groups.map(group => adaptThemeToAgeGroup(originalTheme, analysis, group));
}
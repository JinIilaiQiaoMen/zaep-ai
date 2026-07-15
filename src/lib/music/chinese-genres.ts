export type ChineseGenreName = '江南婉约' | '宫廷大气' | '江湖豪迈' | '禅意清冷' | '民俗欢快' | '悲凉抒情';

export interface ChineseGenre {
  name: ChineseGenreName;
  description: string;
  moodTags: string[];
  recommendedInstruments: string[];
  typicalBPM: [number, number];
  preferredMode: string[];
  structuralFeatures: {
    intro: { duration: number; instruments: string[] };
    verse: { duration: number; instruments: string[] };
    chorus: { duration: number; instruments: string[] };
    bridge: { duration: number; instruments: string[] };
    outro: { duration: number; instruments: string[] };
  };
  dynamicsProfile: number[];
  harmonyComplexity: number;
  ornamentationLevel: number;
  culturalElements: string[];
}

export const CHINESE_GENRES: Record<ChineseGenreName, ChineseGenre> = {
  '江南婉约': {
    name: '江南婉约',
    description: '柔美细腻，如江南水乡般温婉动人，旋律流畅婉转，富有诗意',
    moodTags: ['温婉', '柔美', '细腻', '诗意', '淡雅'],
    recommendedInstruments: ['古筝', '竹笛', '二胡', '琵琶'],
    typicalBPM: [50, 80],
    preferredMode: ['宫调', '羽调'],
    structuralFeatures: {
      intro: { duration: 8, instruments: ['古筝'] },
      verse: { duration: 16, instruments: ['古筝', '竹笛'] },
      chorus: { duration: 16, instruments: ['古筝', '竹笛', '二胡'] },
      bridge: { duration: 8, instruments: ['竹笛', '琵琶'] },
      outro: { duration: 8, instruments: ['古筝'] },
    },
    dynamicsProfile: [0.3, 0.4, 0.5, 0.4, 0.3],
    harmonyComplexity: 1,
    ornamentationLevel: 3,
    culturalElements: ['江南水乡', '园林', '诗词', '水墨画'],
  },
  '宫廷大气': {
    name: '宫廷大气',
    description: '庄重典雅，气势恢宏，展现皇家宫廷的威严与华丽',
    moodTags: ['庄重', '典雅', '恢宏', '威严', '华丽'],
    recommendedInstruments: ['编钟', '古筝', '竹笛', '二胡'],
    typicalBPM: [40, 60],
    preferredMode: ['宫调', '徵调'],
    structuralFeatures: {
      intro: { duration: 8, instruments: ['编钟'] },
      verse: { duration: 16, instruments: ['古筝', '编钟'] },
      chorus: { duration: 16, instruments: ['古筝', '竹笛', '编钟'] },
      bridge: { duration: 8, instruments: ['二胡', '编钟'] },
      outro: { duration: 12, instruments: ['编钟', '古筝'] },
    },
    dynamicsProfile: [0.5, 0.6, 0.8, 0.6, 0.5],
    harmonyComplexity: 2,
    ornamentationLevel: 2,
    culturalElements: ['宫廷', '礼乐', '祭祀', '皇权'],
  },
  '江湖豪迈': {
    name: '江湖豪迈',
    description: '洒脱奔放，充满侠骨柔情，旋律跌宕起伏，富有张力',
    moodTags: ['豪迈', '奔放', '洒脱', '侠骨', '激情'],
    recommendedInstruments: ['竹笛', '二胡', '琵琶', '古筝'],
    typicalBPM: [70, 100],
    preferredMode: ['徵调', '商调'],
    structuralFeatures: {
      intro: { duration: 4, instruments: ['竹笛'] },
      verse: { duration: 16, instruments: ['竹笛', '琵琶'] },
      chorus: { duration: 16, instruments: ['竹笛', '二胡', '古筝'] },
      bridge: { duration: 8, instruments: ['琵琶', '二胡'] },
      outro: { duration: 8, instruments: ['竹笛'] },
    },
    dynamicsProfile: [0.4, 0.6, 0.9, 0.7, 0.5],
    harmonyComplexity: 2,
    ornamentationLevel: 3,
    culturalElements: ['武侠', '江湖', '侠义', '山水'],
  },
  '禅意清冷': {
    name: '禅意清冷',
    description: '空灵悠远，意境深邃，如深山古刹般宁静致远',
    moodTags: ['空灵', '悠远', '宁静', '深邃', '超脱'],
    recommendedInstruments: ['古琴', '埙', '古筝'],
    typicalBPM: [30, 50],
    preferredMode: ['羽调', '角调'],
    structuralFeatures: {
      intro: { duration: 8, instruments: ['古琴'] },
      verse: { duration: 16, instruments: ['古琴', '埙'] },
      chorus: { duration: 16, instruments: ['古琴', '埙', '古筝'] },
      bridge: { duration: 12, instruments: ['埙'] },
      outro: { duration: 16, instruments: ['古琴'] },
    },
    dynamicsProfile: [0.2, 0.3, 0.4, 0.3, 0.1],
    harmonyComplexity: 1,
    ornamentationLevel: 1,
    culturalElements: ['禅意', '佛教', '山水', '道家'],
  },
  '民俗欢快': {
    name: '民俗欢快',
    description: '活泼热烈，充满生活气息，展现民间节庆的欢乐场景',
    moodTags: ['欢快', '活泼', '热烈', '喜庆', '质朴'],
    recommendedInstruments: ['琵琶', '竹笛', '古筝'],
    typicalBPM: [90, 130],
    preferredMode: ['宫调', '徵调'],
    structuralFeatures: {
      intro: { duration: 4, instruments: ['琵琶'] },
      verse: { duration: 12, instruments: ['琵琶', '竹笛'] },
      chorus: { duration: 12, instruments: ['琵琶', '竹笛', '古筝'] },
      bridge: { duration: 8, instruments: ['竹笛'] },
      outro: { duration: 8, instruments: ['琵琶', '竹笛'] },
    },
    dynamicsProfile: [0.5, 0.7, 0.9, 0.7, 0.6],
    harmonyComplexity: 1,
    ornamentationLevel: 4,
    culturalElements: ['民俗', '节庆', '秧歌', '市集'],
  },
  '悲凉抒情': {
    name: '悲凉抒情',
    description: '深情哀怨，如泣如诉，表达深沉的情感与人生感慨',
    moodTags: ['悲凉', '哀怨', '深情', '沧桑', '忧郁'],
    recommendedInstruments: ['二胡', '埙', '古筝'],
    typicalBPM: [40, 60],
    preferredMode: ['商调', '羽调'],
    structuralFeatures: {
      intro: { duration: 6, instruments: ['二胡'] },
      verse: { duration: 16, instruments: ['二胡', '古筝'] },
      chorus: { duration: 16, instruments: ['二胡', '埙', '古筝'] },
      bridge: { duration: 8, instruments: ['埙'] },
      outro: { duration: 10, instruments: ['二胡'] },
    },
    dynamicsProfile: [0.3, 0.4, 0.6, 0.4, 0.2],
    harmonyComplexity: 2,
    ornamentationLevel: 2,
    culturalElements: ['离别', '乡愁', '战争', '历史'],
  },
};

export function getGenreByName(name: ChineseGenreName): ChineseGenre {
  return CHINESE_GENRES[name];
}

export function getAllGenreNames(): ChineseGenreName[] {
  return Object.keys(CHINESE_GENRES) as ChineseGenreName[];
}

export function getGenreByMood(mood: string): ChineseGenreName[] {
  const results: ChineseGenreName[] = [];
  
  Object.entries(CHINESE_GENRES).forEach(([name, genre]) => {
    if (genre.moodTags.includes(mood)) {
      results.push(name as ChineseGenreName);
    }
  });
  
  return results;
}

export function getRecommendedInstruments(genre: ChineseGenreName): string[] {
  return CHINESE_GENRES[genre].recommendedInstruments;
}

export function getGenreBPM(genre: ChineseGenreName): [number, number] {
  return CHINESE_GENRES[genre].typicalBPM;
}

export function getGenreModes(genre: ChineseGenreName): string[] {
  return CHINESE_GENRES[genre].preferredMode;
}

export function generateGenreConfig(genre: ChineseGenreName): {
  instruments: string[];
  bpm: number;
  mode: string;
  structure: {
    section: string;
    duration: number;
    instruments: string[];
  }[];
  dynamics: number[];
} | null {
  const g = CHINESE_GENRES[genre];
  
  if (!g) {
    return null;
  }
  
  const bpm = Math.floor((g.typicalBPM[0] + g.typicalBPM[1]) / 2);
  const mode = g.preferredMode[Math.floor(Math.random() * g.preferredMode.length)];
  
  const structure = [
    { section: 'intro', duration: g.structuralFeatures.intro.duration, instruments: g.structuralFeatures.intro.instruments },
    { section: 'verse', duration: g.structuralFeatures.verse.duration, instruments: g.structuralFeatures.verse.instruments },
    { section: 'chorus', duration: g.structuralFeatures.chorus.duration, instruments: g.structuralFeatures.chorus.instruments },
    { section: 'bridge', duration: g.structuralFeatures.bridge.duration, instruments: g.structuralFeatures.bridge.instruments },
    { section: 'outro', duration: g.structuralFeatures.outro.duration, instruments: g.structuralFeatures.outro.instruments },
  ];
  
  return {
    instruments: g.recommendedInstruments,
    bpm,
    mode,
    structure,
    dynamics: g.dynamicsProfile,
  };
}

export function getGenreDescription(genre: ChineseGenreName): string {
  return CHINESE_GENRES[genre].description;
}

export function getGenreMoodTags(genre: ChineseGenreName): string[] {
  return CHINESE_GENRES[genre].moodTags;
}

export function getCulturalElements(genre: ChineseGenreName): string[] {
  return CHINESE_GENRES[genre].culturalElements;
}

export function getGenreComplexity(genre: ChineseGenreName): {
  harmony: number;
  ornamentation: number;
} {
  return {
    harmony: CHINESE_GENRES[genre].harmonyComplexity,
    ornamentation: CHINESE_GENRES[genre].ornamentationLevel,
  };
}

export function isContrastingGenre(genre1: ChineseGenreName, genre2: ChineseGenreName): boolean {
  const contrastingPairs: [ChineseGenreName, ChineseGenreName][] = [
    ['宫廷大气', '禅意清冷'],
    ['民俗欢快', '悲凉抒情'],
    ['江湖豪迈', '江南婉约'],
  ];
  
  return contrastingPairs.some(
    pair => (pair[0] === genre1 && pair[1] === genre2) || (pair[0] === genre2 && pair[1] === genre1)
  );
}

export function getRelatedGenres(genre: ChineseGenreName): ChineseGenreName[] {
  const relatedMap: Record<ChineseGenreName, ChineseGenreName[]> = {
    '江南婉约': ['禅意清冷', '悲凉抒情'],
    '宫廷大气': ['江湖豪迈', '江南婉约'],
    '江湖豪迈': ['宫廷大气', '民俗欢快'],
    '禅意清冷': ['江南婉约', '悲凉抒情'],
    '民俗欢快': ['江湖豪迈', '江南婉约'],
    '悲凉抒情': ['禅意清冷', '江南婉约'],
  };
  
  return relatedMap[genre] || [];
}
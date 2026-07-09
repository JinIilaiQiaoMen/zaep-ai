import type { NoteName, ScaleType, SectionType, DynamicMarking } from './music-theory';
import { createLLMClient } from '../llm-client';

export type LyricLine = {
  text: string;
  syllables: string[];
  stressPattern: number[];
  emotion: number;
};

export type LyricSection = {
  type: SectionType;
  name: string;
  lines: LyricLine[];
  emotionRange: { min: number; max: number };
  dominantEmotion: string;
};

export type LyricData = {
  title: string;
  theme: string;
  mood: string;
  sections: LyricSection[];
  overallEmotionCurve: number[];
  key: NoteName;
  scale: ScaleType;
  bpm: number;
};

export type EmotionDimension = {
  valence: number;
  energy: number;
  tension: number;
  warmth: number;
};

export const EMOTION_KEYWORDS: Record<string, EmotionDimension> = {
  happy: { valence: 0.9, energy: 0.8, tension: 0.2, warmth: 0.9 },
  sad: { valence: 0.2, energy: 0.3, tension: 0.4, warmth: 0.3 },
  angry: { valence: 0.3, energy: 0.9, tension: 0.9, warmth: 0.2 },
  peaceful: { valence: 0.7, energy: 0.3, tension: 0.1, warmth: 0.8 },
  romantic: { valence: 0.8, energy: 0.5, tension: 0.3, warmth: 0.9 },
  epic: { valence: 0.7, energy: 0.9, tension: 0.7, warmth: 0.6 },
  melancholy: { valence: 0.3, energy: 0.4, tension: 0.5, warmth: 0.5 },
  hopeful: { valence: 0.8, energy: 0.7, tension: 0.3, warmth: 0.7 },
  nostalgic: { valence: 0.5, energy: 0.4, tension: 0.3, warmth: 0.7 },
  mysterious: { valence: 0.5, energy: 0.5, tension: 0.7, warmth: 0.4 },
};

export type RhymeScheme = 'AABB' | 'ABAB' | 'ABBA' | 'ABCB' | 'AAAA';

export const RHYME_SCHEMES: Record<RhymeScheme, string> = {
  AABB: '两句一押韵，对仗工整',
  ABAB: '隔句押韵，节奏流动',
  ABBA: '环抱韵，情感内敛',
  ABCB: '二四句押韵，自然流畅',
  AAAA: '句句押韵，气势连贯',
};

const VOWELS = ['a', 'o', 'e', 'i', 'u', 'ü', 'ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 'üe', 'er', 'an', 'en', 'in', 'un', 'ün', 'ang', 'eng', 'ing', 'ong'];

export function analyzeChineseRhyme(word: string): string {
  const pinyin = word;
  let rhyme = '';
  for (let i = pinyin.length - 1; i >= 0; i--) {
    const char = pinyin[i];
    if (VOWELS.some(v => v.includes(char) || char === 'n' || char === 'g')) {
      rhyme = char + rhyme;
    } else {
      break;
    }
  }
  return rhyme || pinyin;
}

export function countSyllables(text: string): number {
  const chineseChars = text.match(/[\u4e00-\u9fa5]/g) || [];
  return chineseChars.length;
}

export function splitIntoSyllables(text: string): string[] {
  const chars = text.split('');
  return chars.filter(c => /[\u4e00-\u9fa5]/.test(c));
}

export function analyzeStressPattern(text: string, tempo: 'slow' | 'medium' | 'fast' = 'medium'): number[] {
  const syllables = splitIntoSyllables(text);
  const pattern: number[] = [];
  
  for (let i = 0; i < syllables.length; i++) {
    let stress = 0.5;
    
    if (i === 0) stress = 0.8;
    
    if (i % 2 === 0) stress += 0.15;
    
    const char = syllables[i];
    if (['!', '！', '。', '？', '?'].includes(char)) {
      stress = 0.9;
    }
    
    if (tempo === 'fast') {
      stress = stress * 0.8 + 0.2;
    } else if (tempo === 'slow') {
      stress = stress * 0.6 + 0.3;
    }
    
    pattern.push(Math.min(1, Math.max(0, stress)));
  }
  
  return pattern;
}

export function analyzeEmotion(text: string): EmotionDimension {
  const emotionScores: EmotionDimension = {
    valence: 0.5,
    energy: 0.5,
    tension: 0.3,
    warmth: 0.5,
  };
  
  const positiveWords = ['爱', '美', '喜', '乐', '快', '明', '暖', '甜', '梦', '星', '光', '阳', '花', '诗', '远'];
  const negativeWords = ['伤', '痛', '泪', '离', '别', '冷', '黑', '夜', '雨', '风', '孤', '寂', '悲', '苦', '恨'];
  const energyWords = ['奔', '跑', '飞', '燃烧', '爆', '冲', '闯', '破', '呐喊', '疯狂', '热烈'];
  const calmWords = ['静', '柔', '轻', '慢', '温', '淡', '平', '安', '眠', '息'];
  
  let positiveCount = 0;
  let negativeCount = 0;
  let energyCount = 0;
  let calmCount = 0;
  
  for (const word of positiveWords) {
    if (text.includes(word)) positiveCount++;
  }
  for (const word of negativeWords) {
    if (text.includes(word)) negativeCount++;
  }
  for (const word of energyWords) {
    if (text.includes(word)) energyCount++;
  }
  for (const word of calmWords) {
    if (text.includes(word)) calmCount++;
  }
  
  const totalSentiment = positiveCount + negativeCount || 1;
  emotionScores.valence = 0.5 + (positiveCount - negativeCount) / totalSentiment * 0.4;
  
  const totalEnergy = energyCount + calmCount || 1;
  emotionScores.energy = 0.5 + (energyCount - calmCount) / totalEnergy * 0.3;
  
  emotionScores.tension = negativeCount * 0.05 + energyCount * 0.03;
  emotionScores.warmth = positiveCount * 0.06 + calmCount * 0.04;
  
  emotionScores.valence = Math.min(1, Math.max(0, emotionScores.valence));
  emotionScores.energy = Math.min(1, Math.max(0, emotionScores.energy));
  emotionScores.tension = Math.min(1, Math.max(0, emotionScores.tension));
  emotionScores.warmth = Math.min(1, Math.max(0, emotionScores.warmth));
  
  return emotionScores;
}

export function emotionToDynamic(emotion: EmotionDimension): DynamicMarking {
  const intensity = (emotion.energy + emotion.tension) / 2;
  
  if (intensity > 0.85) return 'fff';
  if (intensity > 0.75) return 'ff';
  if (intensity > 0.65) return 'f';
  if (intensity > 0.55) return 'mf';
  if (intensity > 0.45) return 'mp';
  if (intensity > 0.35) return 'p';
  if (intensity > 0.25) return 'pp';
  return 'ppp';
}

export function emotionToScale(emotion: EmotionDimension): { scale: ScaleType; key: NoteName } {
  const keys: NoteName[] = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'F', 'Bb', 'Eb', 'Ab', 'Db'];
  
  let scale: ScaleType;
  if (emotion.valence > 0.6) {
    if (emotion.energy > 0.7) {
      scale = 'major';
    } else {
      scale = 'lydian';
    }
  } else if (emotion.valence < 0.4) {
    if (emotion.tension > 0.5) {
      scale = 'harmonic_minor';
    } else {
      scale = 'natural_minor';
    }
  } else {
    if (emotion.energy > 0.6) {
      scale = 'mixolydian';
    } else {
      scale = 'dorian';
    }
  }
  
  const keyIndex = Math.floor(emotion.warmth * keys.length) % keys.length;
  const key = keys[keyIndex];
  
  return { scale, key };
}

export function emotionToBPM(emotion: EmotionDimension): number {
  const minBPM = 60;
  const maxBPM = 140;
  const bpm = Math.round(minBPM + emotion.energy * (maxBPM - minBPM));
  return bpm;
}

export type LyricGenerationConfig = {
  theme: string;
  mood: string;
  style: string;
  sections: SectionType[];
  rhymeScheme: RhymeScheme;
  linesPerSection: number;
  syllablesPerLine: number;
};

const LYRIC_TEMPLATES: Record<SectionType, string[]> = {
  intro: [
    '在{theme}的深处',
    '故事即将开始',
  ],
  verse: [
    '走在{theme}的路上',
    '心中有太多话要讲',
    '每一步都是成长',
    '每一刻都在发光',
    '回忆如潮水涌来',
    '时光从不曾等待',
    '我站在十字路口',
    '不知该往哪走',
  ],
  pre_chorus: [
    '越来越强烈的感觉',
    '无法再隐藏',
    '心跳在加速',
    '就要爆发',
  ],
  chorus: [
    '这就是{theme}的力量',
    '让我勇敢去闯',
    '不管前方有多少风浪',
    '我都要展翅飞翔',
    '{theme}是心中的光',
    '照亮前行的方向',
    '哪怕跌倒受伤',
    '也要追逐梦想',
  ],
  bridge: [
    '当世界变得安静',
    '我听见内心的声音',
    '一切都有意义',
    '因为有{theme}在心里',
  ],
  outro: [
    '故事还在继续',
    '{theme}永不落幕',
  ],
  solo: [
    '...',
  ],
  interlude: [
    '...',
  ],
};

export async function generateLyrics(config: LyricGenerationConfig): Promise<LyricData> {
  const { theme, mood, style, sections, linesPerSection, syllablesPerLine, rhymeScheme } = config;
  
  const emotion = analyzeEmotion(mood + theme);
  const { scale, key } = emotionToScale(emotion);
  const bpm = emotionToBPM(emotion);
  
  // 优先尝试大模型生成
  try {
    const llm = createLLMClient();
    const systemPrompt = `你是专业的中文歌词创作人。请根据用户提供的主题、情绪和风格，创作一首结构完整的歌曲歌词。

要求：
1. 严格按照指定的段落结构生成，每个段落 ${linesPerSection} 行
2. 每行控制在 ${syllablesPerLine} 个字左右（7-9字）
3. 韵脚模式：${rhymeScheme}（${RHYME_SCHEMES[rhymeScheme as RhymeScheme] || ''}）
4. 风格：${style}，情绪：${mood}，主题：${theme}
5. 副歌要朗朗上口、有记忆点，是整首歌的核心
6. 主歌负责叙事铺陈，桥段要有转折感
7. 只输出 JSON，不要任何解释文字

输出格式：
{
  "title": "歌曲标题",
  "sections": [
    {
      "type": "intro|verse|pre_chorus|chorus|bridge|outro",
      "lines": ["第一行歌词", "第二行歌词", ...]
    }
  ]
}`;

    const userPrompt = `创作一首关于「${theme}」的${style}风格歌曲，情绪基调是${mood}。
段落结构：${sections.join(' → ')}
每个段落 ${linesPerSection} 行，每行约 ${syllablesPerLine} 个字。
韵脚模式：${rhymeScheme}。`;

    const response = await llm.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);
    
    // 解析 LLM 返回的 JSON
    let llmResult: any = null;
    const content = response.content.trim();
    
    // 尝试提取 JSON（处理可能的 markdown 代码块包裹）
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        llmResult = JSON.parse(jsonMatch[0]);
      } catch {
        // 解析失败，继续用 fallback
      }
    }
    
    if (llmResult && llmResult.sections && Array.isArray(llmResult.sections)) {
      const lyricSections: LyricSection[] = [];
      const overallCurve: number[] = [];
      
      llmResult.sections.forEach((sec: any, idx: number) => {
        const sectionType = (sec.type || sections[idx] || 'verse') as SectionType;
        const lines: LyricLine[] = [];
        const sectionEmotions: number[] = [];
        
        const textLines = Array.isArray(sec.lines) ? sec.lines.slice(0, linesPerSection) : [];
        
        // 补齐行数
        while (textLines.length < linesPerSection) {
          textLines.push('...');
        }
        
        textLines.forEach((text: string) => {
          const syllables = splitIntoSyllables(text);
          const stressPattern = analyzeStressPattern(text, bpm > 100 ? 'fast' : bpm > 80 ? 'medium' : 'slow');
          const lineEmotion = analyzeEmotion(text);
          const emotionScore = (lineEmotion.valence + lineEmotion.energy) / 2;
          
          lines.push({
            text,
            syllables,
            stressPattern,
            emotion: emotionScore,
          });
          
          sectionEmotions.push(emotionScore);
        });
        
        const minEmotion = Math.min(...sectionEmotions);
        const maxEmotion = Math.max(...sectionEmotions);
        const avgEmotion = sectionEmotions.reduce((a, b) => a + b, 0) / sectionEmotions.length;
        
        let dominantEmotion = 'neutral';
        if (avgEmotion > 0.65) dominantEmotion = 'positive';
        else if (avgEmotion < 0.35) dominantEmotion = 'negative';
        
        lyricSections.push({
          type: sectionType,
          name: sectionType,
          lines,
          emotionRange: { min: minEmotion, max: maxEmotion },
          dominantEmotion,
        });
        
        overallCurve.push(...sectionEmotions);
      });
      
      return {
        title: llmResult.title || `${theme}之歌`,
        theme,
        mood,
        sections: lyricSections,
        overallEmotionCurve: overallCurve,
        key,
        scale,
        bpm,
      };
    }
  } catch (err) {
    console.warn('LLM 歌词生成失败，使用模板降级:', err);
  }
  
  // ========== Fallback: 模板生成（LLM 不可用时降级）==========
  const lyricSections: LyricSection[] = [];
  const overallCurve: number[] = [];
  
  for (const sectionType of sections) {
    const templates = LYRIC_TEMPLATES[sectionType] || LYRIC_TEMPLATES.verse;
    const lines: LyricLine[] = [];
    const sectionEmotions: number[] = [];
    
    for (let i = 0; i < linesPerSection; i++) {
      const template = templates[i % templates.length];
      let text = template.replace(/\{theme\}/g, theme);
      
      const currentSyllables = countSyllables(text);
      if (currentSyllables < syllablesPerLine) {
        const padding = Math.floor((syllablesPerLine - currentSyllables) / 2);
        text = '的'.repeat(padding) + text;
      }
      
      const syllables = splitIntoSyllables(text);
      const stressPattern = analyzeStressPattern(text, bpm > 100 ? 'fast' : bpm > 80 ? 'medium' : 'slow');
      const lineEmotion = analyzeEmotion(text);
      const emotionScore = (lineEmotion.valence + lineEmotion.energy) / 2;
      
      lines.push({
        text,
        syllables,
        stressPattern,
        emotion: emotionScore,
      });
      
      sectionEmotions.push(emotionScore);
    }
    
    const minEmotion = Math.min(...sectionEmotions);
    const maxEmotion = Math.max(...sectionEmotions);
    const avgEmotion = sectionEmotions.reduce((a, b) => a + b, 0) / sectionEmotions.length;
    
    let dominantEmotion = 'neutral';
    if (avgEmotion > 0.65) dominantEmotion = 'positive';
    else if (avgEmotion < 0.35) dominantEmotion = 'negative';
    
    lyricSections.push({
      type: sectionType,
      name: sectionType,
      lines,
      emotionRange: { min: minEmotion, max: maxEmotion },
      dominantEmotion,
    });
    
    overallCurve.push(...sectionEmotions);
  }
  
  return {
    title: `${theme}之歌`,
    theme,
    mood,
    sections: lyricSections,
    overallEmotionCurve: overallCurve,
    key,
    scale,
    bpm,
  };
}

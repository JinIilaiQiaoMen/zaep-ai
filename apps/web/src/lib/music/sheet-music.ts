import {
  Note,
  Chord,
  NoteName,
  ScaleType,
  SectionType,
  DynamicMarking,
  DYNAMIC_VELOCITY_MAP,
  TimeSignature,
  SongForm,
  SongSection,
} from './music-theory';
import type { LyricData, LyricSection, LyricLine } from './lyrics-generator';
import type { SectionMelody, MelodyNote, MelodyPhrase } from './melody-generator';
import type { RhythmSection, DrumHit } from './rhythm-arranger';
import type { ArrangedSection } from './arrangement';
import type {
  DynamicsResult,
  TensionArc,
  TensionArcWithBars,
  DynamicExpression,
  CadencePoint,
  TexturalChange,
} from './dynamics-engine';

export interface SheetMusicSection {
  type: SectionType;
  name: string;
  bars: number;
  lyrics: string[];
  chords: string[][];
  melodyNotes: string[];
  dynamics: string[];
  timeSignature: string;
  key: string;
  tempo: number;
}

export interface CompleteSong {
  title: string;
  subtitle?: string;
  composer: string;
  lyricist: string;
  key: string;
  scale: string;
  timeSignature: string;
  bpm: number;
  genre: string;
  mood: string;
  form: SongSection[];
  sections: SheetMusicSection[];
  totalBars: number;
  totalDuration: number;
  dynamicsSummary: string[];
  arrangementNotes: string[];
  tensionArcOverview: string;
  cadencePoints: string[];
}

export function formatChord(chord: Chord): string {
  const typeMap: Record<string, string> = {
    maj: '',
    min: 'm',
    dim: 'dim',
    aug: 'aug',
    maj7: 'maj7',
    min7: 'm7',
    dom7: '7',
    dim7: 'dim7',
    m7b5: 'm7b5',
    maj9: 'maj9',
    min9: 'm9',
    dom9: '9',
    sus2: 'sus2',
    sus4: 'sus4',
    add9: 'add9',
  };
  return chord.root + (typeMap[chord.type] || chord.type);
}

export function formatNote(note: Note | MelodyNote): string {
  const durationNames: Record<number, string> = {
    4: '全音符',
    2: '二分音符',
    1: '四分音符',
    0.5: '八分音符',
    0.25: '十六分音符',
    0.33: '三连音',
    0.67: '附点八分',
    0.75: '附点八分',
  };
  const duration = durationNames[note.duration] || `${note.duration}拍`;
  const velocity = Math.round(note.velocity / 127 * 100);
  return `${note.name}${note.octave}(${duration}, 力度${velocity}%)`;
}

export function formatDynamic(dynamic: DynamicMarking): string {
  const dynamicNames: Record<string, string> = {
    ppp: '极弱 (ppp)',
    pp: '很弱 (pp)',
    p: '弱 (p)',
    mp: '中弱 (mp)',
    mf: '中强 (mf)',
    f: '强 (f)',
    ff: '很强 (ff)',
    fff: '极强 (fff)',
    sfz: '突强 (sfz)',
    fp: '强后即弱 (fp)',
    cresc: '渐强 (cresc.)',
    decresc: '渐弱 (decresc.)',
  };
  return dynamicNames[dynamic] || dynamic;
}

export function generateChordChart(
  chords: Chord[],
  bars: number,
  beatsPerBar: number = 4
): string[][] {
  const chart: string[][] = [];
  const chordsPerBar = Math.max(1, Math.floor(chords.length / bars));

  for (let bar = 0; bar < bars; bar++) {
    const barChords: string[] = [];
    for (let beat = 0; beat < beatsPerBar; beat++) {
      const chordIdx = Math.floor((bar * beatsPerBar + beat) / (beatsPerBar / chordsPerBar));
      const chord = chords[chordIdx % chords.length];
      barChords.push(formatChord(chord));
    }
    chart.push(barChords);
  }

  return chart;
}

export function generateMelodyLine(
  sectionMelody: SectionMelody,
  bars: number,
  beatsPerBar: number = 4
): string[] {
  const line: string[] = [];

  for (let bar = 0; bar < bars; bar++) {
    const barNotes: string[] = [];
    for (const phrase of sectionMelody.phrases) {
      for (const note of phrase.notes) {
        const noteBar = Math.floor((note.startTime || 0) / beatsPerBar);
        if (noteBar === bar) {
          barNotes.push(`${note.name}${note.octave}`);
        }
      }
    }
    line.push(barNotes.join(' '));
  }

  return line;
}

export function generateLyricWithChords(
  lyricSection: LyricSection,
  chords: Chord[],
  beatsPerBar: number = 4
): string {
  let result = '';
  const chordsPerLine = Math.max(1, Math.floor(chords.length / lyricSection.lines.length));

  lyricSection.lines.forEach((line, lineIdx) => {
    const lineChords: string[] = [];
    for (let i = 0; i < chordsPerLine; i++) {
      const chordIdx = (lineIdx * chordsPerLine + i) % chords.length;
      lineChords.push(formatChord(chords[chordIdx]));
    }
    result += `[${lineChords.join(' | ')}]\n`;
    result += `${line.text}\n\n`;
  });

  return result;
}

export function generateDynamicsTimeline(
  markings: DynamicExpression[]
): string[] {
  const timeline: string[] = [];

  markings.forEach(marking => {
    const bar = Math.floor(marking.position);
    const beat = Math.round((marking.position % 1) * 4);
    const duration = marking.duration ? `，持续${marking.duration}小节` : '';
    const intensity = Math.round(marking.intensity * 100);
    timeline.push(`第${bar + 1}小节第${beat + 1}拍：${formatDynamic(marking.type as DynamicMarking)}${duration} (强度${intensity}%)`);
  });

  return timeline;
}

export function generateCadenceAnalysis(points: CadencePoint[]): string[] {
  const analysis: string[] = [];
  const typeNames: Record<string, string> = {
    strong: '强终止',
    weak: '弱终止',
    half: '半终止',
    perfect: '完全终止',
    plagal: '变格终止',
    deceptive: '伪终止',
  };

  points.forEach(point => {
    const typeName = typeNames[point.type] || point.type;
    const tension = Math.round(point.tension * 100);
    const release = Math.round(point.release * 100);
    analysis.push(
      `第${point.bar + 1}小节${point.beat + 1}拍：${typeName}（张力${tension}%，释放${release}%）`
    );
  });

  return analysis;
}

export function generateTexturalChangeLog(changes: TexturalChange[]): string[] {
  const log: string[] = [];
  const typeNames: Record<string, string> = {
    build_up: '织体加厚/渐入',
    break_down: '织体变薄/渐出',
    drop: '副歌落下/爆发点',
    fill: '填充过渡',
    silence: '静默停顿',
  };

  changes.forEach(change => {
    const typeName = typeNames[change.type] || change.type;
    const impact = Math.round(change.impact * 100);
    const added = change.layersAdded.length > 0 ? `增加：${change.layersAdded.join('、')}` : '';
    const removed = change.layersRemoved.length > 0 ? `减少：${change.layersRemoved.join('、')}` : '';
    const details = [added, removed].filter(Boolean).join('；');
    log.push(
      `第${change.bar + 1}小节：${typeName}（冲击力${impact}%，${details || '无层次变化'}）`
    );
  });

  return log;
}

export function generateTensionArcDescription(
  arcs: TensionArcWithBars[]
): string {
  const descriptions: string[] = [];

  arcs.forEach(arc => {
    const startT = Math.round(arc.startTension * 100);
    const peakT = Math.round(arc.peakTension * 100);
    const endT = Math.round(arc.endTension * 100);
    const peakPos = Math.round(arc.peakPosition * 100);

    const curveNames: Record<string, string> = {
      linear: '线性',
      exponential: '指数型',
      sigmoid: 'S型',
      wave: '波浪型',
    };
    const curveName = curveNames[arc.curveType] || arc.curveType;

    descriptions.push(
      `${arc.sectionName}：张力从${startT}%上升至${peakT}%（${peakPos}%位置，${curveName}曲线），最终回落至${endT}%`
    );
  });

  return descriptions.join('\n');
}

export function generateArrangementNotes(
  sections: ArrangedSection[]
): string[] {
  const notes: string[] = [];

  sections.forEach(section => {
    const instrumentNames = section.tracks
      .filter(t => !t.muted)
      .map(t => t.name)
      .join('、');
    const density = Math.round(section.textureDensity * 100);
    const energy = Math.round(section.energyLevel * 100);

    notes.push(
      `${section.name}（${section.bars}小节）：乐器=${instrumentNames}，织体密度=${density}%，能量=${energy}%，力度=${formatDynamic(section.dynamic)}`
    );
  });

  return notes;
}

export function assembleCompleteSong(
  lyricData: LyricData,
  songForm: SongForm,
  sectionMelodies: SectionMelody[],
  rhythmSections: RhythmSection[],
  arrangedSections: ArrangedSection[],
  dynamics: DynamicsResult,
  genre: string
): CompleteSong {
  const sections: SheetMusicSection[] = [];

  arrangedSections.forEach((arrSection, i) => {
    const lyricSection = lyricData.sections[i];
    const songSection = songForm.sections[i];
    const melody = sectionMelodies[i];

    const chordChart = generateChordChart(
      songSection?.chords || [],
      arrSection.bars
    );

    const melodyLine = melody
      ? generateMelodyLine(melody, arrSection.bars)
      : new Array(arrSection.bars).fill('');

    const sectionMarkings = dynamics.dynamicMarkings.filter(m => {
      let barOffset = 0;
      for (let j = 0; j < i; j++) {
        barOffset += arrangedSections[j].bars;
      }
      return m.position >= barOffset && m.position < barOffset + arrSection.bars;
    }).map(m => {
      let barOffset = 0;
      for (let j = 0; j < i; j++) {
        barOffset += arrangedSections[j].bars;
      }
      return { ...m, position: m.position - barOffset };
    });

    sections.push({
      type: arrSection.sectionType,
      name: arrSection.name,
      bars: arrSection.bars,
      lyrics: lyricSection?.lines.map(l => l.text) || [],
      chords: chordChart,
      melodyNotes: melodyLine,
      dynamics: generateDynamicsTimeline(sectionMarkings),
      timeSignature: `${songForm.timeSignature.beats}/${songForm.timeSignature.beatUnit}`,
      key: songForm.key,
      tempo: songForm.baseBpm,
    });
  });

  const totalBars = arrangedSections.reduce((sum, s) => sum + s.bars, 0);
  const totalDuration = (totalBars * songForm.timeSignature.beats / songForm.baseBpm) * 60;

  return {
    title: lyricData.title,
    composer: 'AI 作曲助手',
    lyricist: 'AI 作词助手',
    key: `${lyricData.key} ${lyricData.scale}`,
    scale: lyricData.scale,
    timeSignature: `${songForm.timeSignature.beats}/${songForm.timeSignature.beatUnit}`,
    bpm: songForm.baseBpm,
    genre,
    mood: lyricData.mood,
    form: songForm.sections,
    sections,
    totalBars,
    totalDuration,
    dynamicsSummary: generateDynamicsTimeline(dynamics.dynamicMarkings),
    arrangementNotes: generateArrangementNotes(arrangedSections),
    tensionArcOverview: generateTensionArcDescription(dynamics.tensionArcs),
    cadencePoints: generateCadenceAnalysis(dynamics.cadencePoints),
  };
}

export function exportSongAsText(song: CompleteSong): string {
  let output = '';

  output += '='.repeat(60) + '\n';
  output += `  歌曲：${song.title}\n`;
  output += `  风格：${song.genre}  |  情绪：${song.mood}\n`;
  output += `  调式：${song.key}  |  速度：${song.bpm} BPM  |  拍号：${song.timeSignature}\n`;
  output += `  总时长：约${Math.round(song.totalDuration)}秒（${song.totalBars}小节）\n`;
  output += '='.repeat(60) + '\n\n';

  output += '--- 歌曲结构 ---\n';
  song.form.forEach((section, i) => {
    output += `  ${i + 1}. ${section.name} (${section.bars}小节)  力度：${formatDynamic(section.dynamic)}  能量：${Math.round(section.energy * 100)}%\n`;
  });
  output += '\n';

  output += '--- 张力曲线总览 ---\n';
  output += song.tensionArcOverview + '\n\n';

  output += '--- 力度变化时间线 ---\n';
  song.dynamicsSummary.forEach(line => {
    output += `  ${line}\n`;
  });
  output += '\n';

  output += '--- 终止式分析 ---\n';
  song.cadencePoints.forEach(line => {
    output += `  ${line}\n`;
  });
  output += '\n';

  output += '--- 编曲备注 ---\n';
  song.arrangementNotes.forEach(note => {
    output += `  ${note}\n`;
  });
  output += '\n';

  output += '--- 歌词与和弦谱 ---\n\n';
  song.sections.forEach(section => {
    output += `【${section.name}】(${section.bars}小节)\n`;
    output += '-'.repeat(40) + '\n';

    section.lyrics.forEach((line, i) => {
      const chordLine = section.chords[i] ? section.chords[i].join(' | ') : '';
      output += `  ${chordLine}\n`;
      output += `  ${line}\n\n`;
    });

    if (section.dynamics.length > 0) {
      output += '  力度标记：\n';
      section.dynamics.forEach(d => {
        output += `    ${d}\n`;
      });
    }
    output += '\n';
  });

  return output;
}

export function exportChordPro(song: CompleteSong): string {
  let output = '';

  output += `{title: ${song.title}}\n`;
  output += `{subtitle: ${song.genre} - ${song.mood}}\n`;
  output += `{key: ${song.key.split(' ')[0]}}\n`;
  output += `{tempo: ${song.bpm}}\n`;
  output += `{time: ${song.timeSignature}}\n\n`;

  song.sections.forEach(section => {
    output += `{comment: ${section.name}}\n`;
    section.lyrics.forEach((line, i) => {
      const chords = section.chords[i] || [];
      let chordLine = '';
      chords.forEach((chord, ci) => {
        chordLine += `[${chord}]`;
        if (ci < chords.length - 1) {
          chordLine += ' ';
        }
      });
      output += `${chordLine} ${line}\n`;
    });
    output += '\n';
  });

  return output;
}

export function exportJSON(song: CompleteSong): string {
  return JSON.stringify(song, null, 2);
}

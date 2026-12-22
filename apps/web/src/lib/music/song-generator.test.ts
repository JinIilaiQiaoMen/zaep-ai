import { describe, it, expect } from 'vitest';
import { generateSong, exportSongAsText } from './song-generator';
import type { SongGenerationConfig } from './song-generator';

describe('AI词曲创作系统（带顿挫感）', () => {
  it('应该能生成完整的歌曲', async () => {
    const config: SongGenerationConfig = {
      theme: '追梦想',
      mood: '励志向上，充满希望',
      style: 'pop',
      sections: ['intro', 'verse', 'pre_chorus', 'chorus', 'verse', 'pre_chorus', 'chorus', 'bridge', 'chorus', 'outro'],
      rhymeScheme: 'ABAB',
      linesPerSection: 4,
      syllablesPerLine: 8,
    };

    const result = await generateSong(config);
    const song = result.song;

    expect(result).toBeDefined();
    expect(song.title).toBeDefined();
    expect(song.sections.length).toBeGreaterThan(0);
    expect(song.totalBars).toBeGreaterThan(0);
    expect(song.totalDuration).toBeGreaterThan(0);

    console.log('\n' + '='.repeat(60));
    console.log('✅ 歌曲生成成功！');
    console.log('='.repeat(60));
    console.log(`🎤 歌名：${song.title}`);
    console.log(`🎨 风格：${song.genre}`);
    console.log(`💭 情绪：${song.mood}`);
    console.log(`🎼 调式：${song.key}`);
    console.log(`⏱️  速度：${song.bpm} BPM`);
    console.log(`📏 拍号：${song.timeSignature}`);
    console.log(`📊 总时长：约${Math.round(song.totalDuration)}秒（${song.totalBars}小节）`);
    console.log('');

    console.log('--- 歌曲结构 ---');
    song.form.forEach((section, i) => {
      console.log(`  ${i + 1}. ${section.name} (${section.bars}小节)  力度：${section.dynamic}  能量：${Math.round(section.energy * 100)}%`);
    });
    console.log('');

    console.log('--- 张力曲线总览（顿挫感核心） ---');
    console.log(song.tensionArcOverview);
    console.log('');

    console.log('--- 力度变化时间线 ---');
    song.dynamicsSummary.slice(0, 10).forEach(line => {
      console.log(`  ${line}`);
    });
    if (song.dynamicsSummary.length > 10) {
      console.log(`  ... 共 ${song.dynamicsSummary.length} 条力度标记`);
    }
    console.log('');

    console.log('--- 终止式分析 ---');
    song.cadencePoints.slice(0, 6).forEach(line => {
      console.log(`  ${line}`);
    });
    console.log('');

    console.log('--- 编曲备注（织体层次变化） ---');
    song.arrangementNotes.forEach(note => {
      console.log(`  ${note}`);
    });
    console.log('');

    console.log('--- 完整歌词与和弦谱（节选） ---');
    const textOutput = exportSongAsText(song);
    console.log(textOutput.substring(0, 1500));
    console.log('\n...（输出已截断）');
    console.log('\n' + '='.repeat(60));
  });

  it('应该能生成不同风格的歌曲', async () => {
    const styles = ['pop', 'rock', 'ballad', 'electronic'] as const;

    for (const style of styles) {
      const result = await generateSong({
        theme: '测试',
        mood: style === 'ballad' ? '忧伤唯美' : '欢快动感',
        style,
        sections: ['verse', 'chorus'],
      });

      expect(result.song.genre).toBe(style);
      expect(result.song.sections.length).toBeGreaterThan(0);
    }
  });

  it('应该有明确的顿挫感（张力曲线有起伏）', async () => {
    const result = await generateSong({
      theme: '梦想',
      mood: '从平静到激昂',
      style: 'pop',
      sections: ['verse', 'pre_chorus', 'chorus'],
    });

    const energies = result.song.form.map(s => s.energy);
    const hasVariation = Math.max(...energies) - Math.min(...energies) > 0.2;

    expect(hasVariation).toBe(true);
    console.log('\n能量变化幅度:', (Math.max(...energies) - Math.min(...energies)).toFixed(2));
    console.log('各段能量:', energies.map(e => e.toFixed(2)).join(' → '));
  });
});

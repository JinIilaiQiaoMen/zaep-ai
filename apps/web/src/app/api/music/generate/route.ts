import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { apiResponse, apiError } from "@/lib/api-response";
import { generateSong, exportSongAsText, exportJSON } from "@/lib/music/song-generator";
import type { SongGenerationConfig } from "@/lib/music/song-generator";
import type { TimeSignature } from "@/lib/music/music-theory";

function parseTimeSignature(ts: string): TimeSignature {
  const parts = ts.split('/');
  return {
    beats: parseInt(parts[0]) || 4,
    beatUnit: parseInt(parts[1]) || 4,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { theme, mood, style, sections } = body;

    if (!theme || !mood) {
      return apiError("主题和情绪是必填项", 400);
    }

    const config: SongGenerationConfig = {
      theme,
      mood,
      style: style || "pop",
      sections: sections || ["intro", "verse", "pre_chorus", "chorus", "verse", "pre_chorus", "chorus", "bridge", "chorus", "outro"],
      rhymeScheme: body.rhymeScheme || "ABAB",
      linesPerSection: body.linesPerSection || 4,
      syllablesPerLine: body.syllablesPerLine || 8,
      customBpm: body.customBpm || undefined,
      timeSignature: body.timeSignature ? parseTimeSignature(body.timeSignature) : undefined,
      customKey: body.customKey || undefined,
      customScale: body.customScale || undefined,
      barsPerSection: body.barsPerSection || undefined,
      baseDynamic: body.baseDynamic || undefined,
      arrangementStrategy: body.arrangementStrategy || undefined,
      targetGenre: body.targetGenre || undefined,
      transferIntensity: body.transferIntensity || 0.7,
      streamingPreset: body.streamingPreset || "spotify",
      checkCopyright: body.checkCopyright !== undefined ? body.checkCopyright : true,
      chineseGenre: body.chineseGenre || undefined,
      leadInstrument: body.leadInstrument || undefined,
      pentatonicMode: body.pentatonicMode || undefined,
      technique: body.technique || undefined,
      accompanimentInstruments: body.accompanimentInstruments || undefined,
    };

    if (body.referenceAudioData && body.referenceSampleRate) {
      config.referenceAudioData = new Float32Array(body.referenceAudioData);
      config.referenceSampleRate = body.referenceSampleRate;
    }

    const result = await generateSong(config);
    const textOutput = exportSongAsText(result.song);
    const jsonOutput = exportJSON(result.song);

    const song = result.song as any;
    
    if (config.chineseGenre || config.leadInstrument || config.pentatonicMode) {
      song.chineseGenre = config.chineseGenre;
      song.leadInstrument = config.leadInstrument;
      song.pentatonicMode = config.pentatonicMode;
      song.technique = config.technique;
      song.accompanimentInstruments = config.accompanimentInstruments;
      
      const modeCode: Record<string, string> = { gong: 'WG', shang: 'WS', jiao: 'WJ', zhi: 'WZ', yu: 'WY' };
      const techCode: Record<string, string> = { L: 'L', V: 'V', RQ: 'RQ', T: 'T', HC: 'HC' };
      song.chineseCode = `${modeCode[config.pentatonicMode || 'gong']}|4/4|${song.bpm}|${config.leadInstrument || 'GQ'}|${techCode[config.technique || 'L']}|C4Q,D4E,G4HD,A4V:H`;
      
      const culturalMap: Record<string, string[]> = {
        '江南婉约': ['江南水乡', '园林', '诗词', '水墨画'],
        '宫廷大气': ['宫廷', '礼乐', '祭祀', '皇权'],
        '江湖豪迈': ['武侠', '江湖', '侠义', '山水'],
        '禅意清冷': ['禅意', '佛教', '山水', '道家'],
        '民俗欢快': ['民俗', '节庆', '秧歌', '市集'],
        '悲凉抒情': ['离别', '乡愁', '战争', '历史'],
      };
      song.culturalElements = config.chineseGenre ? culturalMap[config.chineseGenre] || [] : [];
    }

    return apiResponse({
      song,
      textOutput,
      jsonOutput,
      styleAnalysis: result.styleAnalysis,
      transferResult: result.transferResult,
      copyrightCheck: result.copyrightCheck,
      sheetMusicCodes: result.sheetMusicCodes,
      labeledSheetMusic: result.labeledSheetMusic,
    });
  } catch (error) {
    console.error("Error generating song:", error);
    return apiError(
      `生成歌曲失败: ${error instanceof Error ? error.message : String(error)}`,
      500
    );
  }
}
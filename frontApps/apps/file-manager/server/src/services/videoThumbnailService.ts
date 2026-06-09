import fs from 'fs/promises';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { getServerDataDir } from './storagePaths';

const execFileAsync = promisify(execFile);
const VIDEO_EXTENSIONS = new Set([
  'mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg', 'm2v', 'ts', 'm2ts'
]);

export interface VideoThumbnailResult {
  thumbnailPath: string;
  thumbnailUrl: string;
  width: number;
  height: number;
}

function isVideoFile(fileName: string): boolean {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  return VIDEO_EXTENSIONS.has(ext);
}

function getThumbnailDir(): string {
  return path.join(getServerDataDir(), 'video-thumbnails');
}

async function findFfmpegPath(): Promise<string | null> {
  const custom = String(process.env.FFMPEG_PATH || process.env.VIDEO_FFMPEG_PATH || '').trim();
  if (custom) return custom;

  const candidates = process.platform === 'win32'
    ? ['ffmpeg.exe', 'ffmpeg']
    : ['ffmpeg'];

  for (const candidate of candidates) {
    try {
      await execFileAsync(candidate, ['-version']);
      return candidate;
    } catch {
      // try next candidate
    }
  }

  return null;
}

async function probeVideoDimensions(videoPath: string): Promise<{ width: number; height: number }> {
  const ffmpeg = await findFfmpegPath();
  if (!ffmpeg) {
    return { width: 0, height: 0 };
  }

  try {
    const { stdout } = await execFileAsync(ffmpeg, [
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-f',
      'null',
      '-'
    ]);
    const output = String(stdout || '');
    const match = output.match(/(\d{2,5})x(\d{2,5})/);
    if (!match) return { width: 0, height: 0 };
    return {
      width: Number(match[1]) || 0,
      height: Number(match[2]) || 0
    };
  } catch {
    return { width: 0, height: 0 };
  }
}

export async function generateVideoThumbnail(
  videoPath: string,
  cacheKey: string
): Promise<VideoThumbnailResult | null> {
  if (!isVideoFile(videoPath)) return null;

  const ffmpeg = await findFfmpegPath();
  if (!ffmpeg) return null;

  const thumbnailDir = getThumbnailDir();
  await fs.mkdir(thumbnailDir, { recursive: true });

  const outputFile = path.join(thumbnailDir, `${cacheKey}.jpg`);
  const dimensions = await probeVideoDimensions(videoPath);

  try {
    await execFileAsync(ffmpeg, [
      '-y',
      '-ss',
      '00:00:01',
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-vf',
      'scale=480:-1',
      outputFile
    ]);
  } catch {
    return null;
  }

  return {
    thumbnailPath: outputFile,
    thumbnailUrl: `/api/files/video-thumbnail/${encodeURIComponent(path.basename(outputFile))}`,
    width: dimensions.width,
    height: dimensions.height
  };
}


/**
 * H.265 测试视频生成脚本
 *
 * 使用 @ffmpeg-installer 内置的 ffmpeg 生成三类测试源：
 *  1. H.265 MP4（hvc1 tag + faststart）—— 浏览器 <video> / HTTP Range 拖动测试
 *  2. H.265 裸流（Annex-B ES）—— WASM 解码器（libde265.js / EasyPlayer 等）测试
 *
 * 用法：
 *   node scripts/generate.mjs            # 已存在则跳过
 *   node scripts/generate.mjs --force    # 强制重新生成
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import ffprobeInstaller from '@ffprobe-installer/ffprobe'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VIDEOS_DIR = path.join(__dirname, '..', 'videos')
const FORCE = process.argv.includes('--force')

const FFMPEG = ffmpegInstaller.path
const FFPROBE = ffprobeInstaller.path

/** 测试源清单：lavfi 生成动态图样，无需外部素材 */
const TASKS = [
  {
    file: 'test-720p-h265.mp4',
    desc: '720p / 25fps / 30s / 带正弦音轨，H.265 MP4（hvc1 + faststart）',
    args: [
      '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100',
      '-t', '30',
      '-c:v', 'libx265', '-preset', 'fast', '-crf', '28', '-pix_fmt', 'yuv420p',
      '-tag:v', 'hvc1',
      '-c:a', 'aac', '-b:a', '64k', '-shortest',
      '-movflags', '+faststart',
    ],
  },
  {
    file: 'test-1080p-h265.mp4',
    desc: '1080p / 30fps / 30s / 纯视频，H.265 MP4（hvc1 + faststart）',
    args: [
      '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30',
      '-t', '30',
      '-c:v', 'libx265', '-preset', 'fast', '-crf', '28', '-pix_fmt', 'yuv420p',
      '-tag:v', 'hvc1',
      '-movflags', '+faststart',
    ],
  },
  {
    file: 'test-720p-h265.h265',
    desc: '720p H.265 裸流（Annex-B ES，无容器），供 WASM 软解播放器拉流',
    args: [
      '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25',
      '-t', '10',
      '-c:v', 'libx265', '-preset', 'fast', '-crf', '28', '-pix_fmt', 'yuv420p',
      '-f', 'hevc',
    ],
  },
]

async function probe(file) {
  const { stdout } = await execFileAsync(FFPROBE, [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,codec_tag_string,width,height,avg_frame_rate:format=duration,size',
    '-of', 'json',
    file,
  ])
  const json = JSON.parse(stdout)
  const s = json.streams?.[0] ?? {}
  return {
    codec: s.codec_name,
    tag: s.codec_tag_string,
    width: s.width,
    height: s.height,
    fps: s.avg_frame_rate,
    duration: Number(json.format?.duration ?? 0),
    sizeMB: (Number(json.format?.size ?? 0) / 1024 / 1024).toFixed(2),
  }
}

async function main() {
  mkdirSync(VIDEOS_DIR, { recursive: true })
  console.log(`ffmpeg: ${FFMPEG}\n`)

  for (const task of TASKS) {
    const out = path.join(VIDEOS_DIR, task.file)
    if (existsSync(out) && !FORCE) {
      console.log(`[跳过] ${task.file} 已存在（--force 可重新生成）`)
      continue
    }
    process.stdout.write(`[生成] ${task.file} —— ${task.desc}\n`)
    const t0 = Date.now()
    await execFileAsync(FFMPEG, [...task.args, out], { maxBuffer: 10 * 1024 * 1024 })
    const info = await probe(out)
    console.log(
      `  完成 (${((Date.now() - t0) / 1000).toFixed(1)}s): ` +
      `${info.codec}(${info.tag}) ${info.width}x${info.height} ` +
      `fps=${info.fps} 时长=${info.duration.toFixed(1)}s 大小=${info.sizeMB}MB\n`
    )
  }
  console.log('全部完成，视频位于 demo/h265-stream-server/videos/')
}

main().catch((err) => {
  console.error('生成失败:', err.message)
  process.exit(1)
})

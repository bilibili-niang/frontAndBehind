/** 验证 range-strip 清洗效果（临时） */
import { createRequire } from 'node:module'
const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')

async function main() {
  const { cleanTitle } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle')
  for (const t of ['谍影重重1-5', '疑犯追踪1-5季', '惊声尖笑1-5部', '海贼王 剧场版合集', '海贼王 第1-1122集', '怪化猫：蛇神', 'Colony.2026.1080p.WAVVE.WEB-DL.AAC2.0.H.264-HiveWeb.mkv', '黑镜：圣诞特别篇']) {
    const r = cleanTitle(t)
    console.log(t, '→', JSON.stringify(r))
  }
  process.exit(0)
}

void main()

import { cleanSearchQuery } from '../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle'
const miss = [
  '普通人 Ordinary Person 2017 Viu -ZmWeb',
  '钢琴家 HDR 杜比视界',
  '看不见的城市 Cidade Invisível 第1季',
  '鸟女 Sisters in Arms 2017 0-CSWEB',
  '2026 AMZN DDP5 1 -y g w p',
  '死前欲望清单 HDR 第1季',
  '七人的复活 7인의 부활 第2季',
  'Radiance 2017 NowPlayer -UBWEB',
  'Shou Hu Jie Fang Xi 2019 S01Ep09 -CMCTV',
  '2024 60fps HQ 10bit 5 1＆DDP5 1'
]
for (const t of miss) console.log(JSON.stringify({ raw: t.slice(0, 40), cleaned: cleanSearchQuery(t) }))

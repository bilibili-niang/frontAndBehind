/**
 * 把 9 条 failed 资源的 LLM agent 结论写入远程库（2026-09-15）
 * 结论来自 agent.mts 实测（apply=false 打印采集），一次性应用，写完即删逻辑性脚本（保留备查）。
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env' })
const { Sequelize } = requireFromApp('sequelize')

const s = new Sequelize(process.env.DATABASE_NAME, process.env.USER_NAME, process.env.DATABASE_PASSWORD, {
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  dialect: 'mysql',
  logging: false,
  connectTimeout: 20000
})

const verdicts = [
  { id: '22eb2c26ea1d49039155b6f76eb17909', v: 'suspicious', c: 0.55, r: '链接有效，页面显示真实分享（581个文件，558G，文件夹名为「Fate系列」），内容为Fate动漫系列合集，非违法违禁内容。但标题仅为「Fate」过于模糊，实际资源是整个Fate系列合集而非单部作品', m: 'Fate系列（合集）', t: 0 },
  { id: '5ccf38b60fe749d08622b63cc9b6d57e', v: 'passed', c: 0.95, r: '网盘链接有效，永久有效，文件夹「型月」下含「空之境界」「真月谭月姬」「Fate系列」三个子目录，均为合法的 Type-Moon 动漫作品；标题「命运之夜」正是 Fate 系列的代称，匹配正确', m: '命运之夜', t: 45845 },
  { id: '6fab9369e46e4ee883222541ca8417b1', v: 'unbound', c: 0.92, r: '分享页文件夹实际内容为「豆瓣Top250」（222项影视，614.5G），与资源标题「夫妇交欢～回不去的夜晚～」完全不匹配，属于标题与内容不一致', m: '夫妇交欢～回不去的夜晚～', t: 212568 },
  { id: '8fecd40c65f24e8f8b6c71592b796adf', v: 'passed', c: 0.62, r: '分享标题与TMDB《潘神的迷宫》(El laberinto del fauno, 2006)一致；文件为单个约10.4GB的mp4，与该影片体量相符；页面无违规内容提示。但文件名仅为时间戳(20230703.mp4)无法直接佐证', m: '潘神的迷宫', t: 1417 },
  { id: 'b6b3a2a96d744c98aec114f3ac841fdd', v: 'passed', c: 0.8, r: '标题「81号档案」与TMDB 2022年剧集《Archive 81》(id:112314)完全对应，分享页可访问，未发现违规内容', m: '81号档案', t: 112314 },
  { id: 'd0e2c79dd1f74f428e599c5947b362fd', v: 'passed', c: 0.85, r: '网盘页面正常显示「Bob the builder巴布工程师」文件夹，永久有效；TMDB存在同名的《Bob the Builder》(1999)儿童动画片，标题匹配', m: '巴布工程师', t: 0 },
  { id: 'e5bbaf6e3c304e7c963b497f50cc083d', v: 'unbound', c: 0.6, r: '分享标题为《美国谍梦》(The Americans, 6季约75集)，但网盘根目录名为「K」，共289个文件/290.2G，体积远超单部剧集，且未登录无法查看实际文件清单来判断是否与剧集匹配', m: '美国谍梦', t: 46533 },
  { id: 'f1f0ad1e019f4053b39ebbdaeb16fa74', v: 'unbound', c: 0.99, r: '分享页内为19个《名侦探柯南》剧场版/动画文件（如《通往天国的倒计时》《贝克街的亡灵》等），与标题「神盾局特工」（漫威美剧）完全不符，属于标题张冠李戴', m: '', t: 0 },
  { id: 'faa664fac4484baeb4d9f818842f7392', v: 'passed', c: 0.95, r: '网盘页面正常可访问（29个文件，26.3G，永久有效，文件名「玫｜瑰的ＳＴＯＲＹ」），与TMDB 2024年电视剧《玫瑰的故事》（刘亦菲主演，id=229202）匹配', m: '玫瑰的故事', t: 229202 }
]

;(async () => {
  for (const it of verdicts) {
    const result = { source: 'llm-agent-demo', verdict: it.v, confidence: it.c, reason: it.r, matchedTitle: it.m, tmdbId: it.t, reviewedAt: new Date().toISOString() }
    const [, meta] = await s.query(
      "UPDATE share SET aiReviewStatus=:v, aiReviewResult=:res, aiReviewedAt=NOW() WHERE id=:id AND deletedAt IS NULL",
      { replacements: { v: it.v, res: JSON.stringify(result), id: it.id } }
    )
    console.log(it.v.padEnd(11), (meta as any).affectedRows, it.id.slice(0, 8), it.m || '')
  }
  const [after]: any[] = await s.query(
    "SELECT aiReviewStatus st, COUNT(*) c FROM share WHERE deletedAt IS NULL AND status=0 AND id IN (:ids) GROUP BY st",
    { replacements: { ids: verdicts.map(x => x.id) } }
  )
  console.log(JSON.stringify(after))
  await s.close()
})().catch(e => { console.error(e.message); process.exit(1) })

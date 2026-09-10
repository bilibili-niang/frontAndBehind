/**
 * decideShareTitle 决策函数自测（Step 3 验收）
 *
 * 覆盖（真实场景全部来自 2026-09-02 全量回填实测 + 2026-09-03 冒烟真实数据）：
 *  1. realTitle 含关键词 → 信真实标题（蝙蝠侠 4K 冒烟实测样本）
 *  2. realTitle 骨架（"百度网盘 请输入提取码"）不含关键词 → 树名兜底
 *  3. realTitle 骨架 + 无树 → 关键词兜底
 *  4. SERP 垃圾（"点击下载"作为 realTitle 传入的场景不存在，但树名垃圾要挡）
 *  5. 搜索词为空 → 保留原值（回填场景）
 *  6. 单字关键词退化 → 整个 searchQuery 匹配
 *  7. 树名含关键词但 realTitle 优先（realTitle 先命中就不看树）
 *  8. Case 22 冒烟实测：realTitle="最后生还者" sq="最后生还者 百度网盘 夸克网盘" → real-title
 *
 * 运行：
 *  cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/decide-title-test.ts
 */
import { decideShareTitle } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panShareProber'

interface Case {
  name: string
  input: Parameters<typeof decideShareTitle>[0]
  expectTitle: string
  expectSource: string
}

const cases: Case[] = [
  {
    name: '1. realTitle 含关键词 → 信真实标题（蝙蝠侠冒烟实测）',
    input: {
      searchQuery: '蝙蝠侠黑暗骑士',
      realTitle: '蝙蝠侠：黑暗骑士.The Dark Knight (2008).4K.120帧. {tmdbid=155}.mp4',
      treeRootNames: [],
      currentTitle: '蝙蝠侠黑暗骑士',
    },
    expectTitle: '蝙蝠侠：黑暗骑士.The Dark Knight (2008).4K.120帧. {tmdbid=155}.mp4',
    expectSource: 'real-title',
  },
  {
    name: '2. realTitle 骨架不含关键词 → 树名兜底（树名含关键词）',
    input: {
      searchQuery: '最后生还者 百度网盘 夸克网盘',
      realTitle: '百度网盘 请输入提取码',
      treeRootNames: ['最后生还者', '推广文件夹', 'S01'],
      currentTitle: '点击下载',
    },
    expectTitle: '最后生还者',
    expectSource: 'real-tree',
  },
  {
    name: '3. realTitle 骨架 + 无树 → 关键词兜底',
    input: {
      searchQuery: '暗黑 百度网盘',
      realTitle: '娱乐头条 - 首页',
      treeRootNames: [],
      currentTitle: '百度贴吧',
    },
    expectTitle: '暗黑',
    expectSource: 'keyword',
  },
  {
    name: '4. realTitle=null + 树名也不含 → 关键词兜底',
    input: {
      searchQuery: '纸钞屋 百度网盘',
      realTitle: null,
      treeRootNames: ['新用户领取1TB', '图文指引'],
      currentTitle: '纸钞屋',
    },
    expectTitle: '纸钞屋',
    expectSource: 'keyword',
  },
  {
    name: '5. 搜索词为空 → 保留原值（回填场景）',
    input: {
      searchQuery: null,
      realTitle: '某真实标题',
      treeRootNames: [],
      currentTitle: '人工填的标题',
    },
    expectTitle: '人工填的标题',
    expectSource: 'keep-current',
  },
  {
    name: '6. 单字关键词 → 整个 searchQuery 匹配与兜底',
    input: {
      searchQuery: '狼 杀',
      realTitle: '狼杀全集',
      treeRootNames: [],
      currentTitle: 'whatever',
    },
    expectTitle: '狼杀全集',
    expectSource: 'real-title',
  },
  {
    name: '6b. 单字关键词 + realTitle 不含整体 → 兜底整个 searchQuery',
    input: {
      searchQuery: '狼 杀',
      realTitle: '百度网盘-分享',
      treeRootNames: [],
      currentTitle: 'whatever',
    },
    expectTitle: '狼 杀',
    expectSource: 'keyword',
  },
  {
    name: '7. realTitle 优先于树名（同时命中时）',
    input: {
      searchQuery: '绝命毒师',
      realTitle: '绝命毒师 全5季 4K 合集',
      treeRootNames: ['Breaking.Bad.全5季'],
      currentTitle: '绝命毒师',
    },
    expectTitle: '绝命毒师 全5季 4K 合集',
    expectSource: 'real-title',
  },
  {
    name: '8. 冒烟 Case22 实测：realTitle=最后生还者',
    input: {
      searchQuery: '最后生还者 百度网盘 夸克网盘',
      realTitle: '最后生还者',
      treeRootNames: ['最后生还者'],
      currentTitle: 'Sina Visitor System',
    },
    expectTitle: '最后生还者',
    expectSource: 'real-title',
  },
]

let pass = 0
let fail = 0
for (const c of cases) {
  const d = decideShareTitle(c.input)
  const ok = d.title === c.expectTitle && d.source === c.expectSource
  if (ok) {
    pass++
    console.log(`✅ ${c.name}`)
  } else {
    fail++
    console.log(`❌ ${c.name}`)
    console.log(`   期望: title=${JSON.stringify(c.expectTitle)} source=${c.expectSource}`)
    console.log(`   实际: title=${JSON.stringify(d.title)} source=${d.source} reason=${d.reason}`)
  }
}

console.log(`\n========== 汇总: ${pass} PASS / ${fail} FAIL（共 ${cases.length}）==========`)
if (fail > 0) process.exitCode = 1

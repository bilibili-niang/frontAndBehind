/**
 * 画布增强：插入基础落库节点 saveBase（行情+新闻先落，无 outlookRef），
 * LLM 失败不再丢行情/新闻（§11 行情先落库原则的画布级落实；saveBase 与 save 幂等不冲突）。
 * 幂等：已存在 saveBase 跳过。
 *
 * 跑法：cd backend/apps/crossPlatformBackend && pnpm exec dotenv -e .env.development -- pnpm exec tsx <本文件绝对路径>
 */
import seq from '../../backend/apps/crossPlatformBackend/src/config/db'
import WorkflowDefinition from '../../backend/apps/crossPlatformBackend/src/schema/workflow/WorkflowDefinition'

const SPECS: Record<string, string> = { '市场情报研判-科技': 'tech', '市场情报研判-国债&红利低波': 'bond_dividend_lowvol' }

async function main() {
  for (const [name, directionKey] of Object.entries(SPECS)) {
    const row: any = await WorkflowDefinition.findOne({ where: { name } as never })
    if (!row) {
      console.log('SKIP 未找到定义：', name)
      continue
    }
    const nodes: any[] = row.nodes
    const edges: any[] = row.edges
    if (nodes.some((n: any) => n.id === 'saveBase')) {
      console.log('SKIP 已有 saveBase：', name)
      continue
    }
    nodes.push({
      id: 'saveBase',
      type: 'marketSave',
      name: '行情新闻先落',
      position: { x: 550, y: 140 },
      config: { direction: directionKey, slot: '', quotesRef: '{{pull.quotes}}', newsRef: '{{news.news}}' }
    })
    const newsToLlm = edges.find((e: any) => e.source === 'news' && e.target === 'llm')
    if (newsToLlm) {
      newsToLlm.target = 'saveBase'
      edges.push({ id: 'e2b', source: 'saveBase', target: 'llm' })
      const [affected] = await (WorkflowDefinition as any).update({ nodes, edges }, { where: { id: row.id } as any })
      console.log('PATCHED：', name, '→ 已插入 saveBase（news→saveBase→llm→save）；affected=', affected)
    } else {
      console.log('SKIP 未找到 news→llm 边：', name)
    }
  }
  await seq.close()
}

void main()

/**
 * 画布引用修补：{{np.news}} → {{news.news}}（画布节点 id=news，newsPull 输出字段=news）。
 * 幂等：无 np.news 引用时跳过。
 */
import seq from '../../backend/apps/crossPlatformBackend/src/config/db'
import WorkflowDefinition from '../../backend/apps/crossPlatformBackend/src/schema/workflow/WorkflowDefinition'

const NAMES = ['市场情报研判-科技', '市场情报研判-国债&红利低波']

async function main() {
  for (const name of NAMES) {
    const row: any = await WorkflowDefinition.findOne({ where: { name } as never })
    if (!row) {
      console.log('SKIP 未找到定义：', name)
      continue
    }
    const before = JSON.stringify(row.nodes)
    if (!before.includes('{{np.news}}')) {
      console.log('SKIP 无需修补：', name)
      continue
    }
    const after = before.replaceAll('{{np.news}}', '{{news.news}}')
    await row.update({ nodes: JSON.parse(after) })
    console.log('PATCHED：', name, '替换 np.news 引用', (before.match(/\{\{np\.news\}\}/g) ?? []).length, '处')
  }
  await seq.close()
}

void main()

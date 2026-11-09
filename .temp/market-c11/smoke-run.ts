/**
 * 画布冒烟 v2：触发后进程驻留，轮询 workflow_run 直到结束再关连接池。
 * （v1 教训：seq.close() 后进程退出会切断引擎异步执行链，run 永远 running）
 */
import seq from '../../backend/apps/crossPlatformBackend/src/config/db'
import { workflowService } from '../../backend/apps/crossPlatformBackend/src/service/Workflow/WorkflowService'

const definitionId = Number(process.argv[2] ?? 40)

const printRun = async (runId: number): Promise<boolean> => {
  const [rows] = (await (seq as any).query('SELECT id, status, error FROM workflow_run WHERE id = ?', {
    replacements: [runId]
  })) as any[]
  const run = rows[0]
  if (!run) {
    console.log('RUN_NOT_FOUND', runId)
    return true
  }
  if (run.status === 'running' || run.status === 'pending') return false
  console.log('RUN_FINISHED', run.id, run.status, run.error ? String(run.error).slice(0, 300) : '')
  const [steps] = (await (seq as any).query(
    'SELECT node_name, status, LEFT(error, 200) AS err, duration FROM workflow_step WHERE run_id = ? ORDER BY id',
    { replacements: [runId] }
  )) as any[]
  for (const s of steps) console.log(' STEP', s.node_name, s.status, s.duration ?? '', s.err ?? '')
  return true
}

async function main() {
  const started = await workflowService.run(definitionId, {}, 1, { source: 'manual' })
  const runId = (started as any).runId
  console.log('STARTED runId=', runId)
  for (let i = 0; i < 24; i++) {
    await new Promise(r => setTimeout(r, 10000))
    if (await printRun(runId)) {
      await seq.close()
      return
    }
  }
  console.log('POLL_TIMEOUT 240s — run 仍在跑（LLM 慢），稍后用 check-run.ts 再查')
  await seq.close()
}

void main()

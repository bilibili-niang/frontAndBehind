import seq from '../../backend/apps/crossPlatformBackend/src/config/db'

const runId = Number(process.argv[2] ?? 5314)

const query = async () => {
  const [rows] = (await (seq as any).query(
    'SELECT id, status, error FROM workflow_run WHERE id = ? LIMIT 1',
    { replacements: [runId] }
  )) as any[]
  const run = rows[0]
  if (!run) {
    console.log('RUN_NOT_FOUND', runId)
    return false
  }
  console.log('RUN', run.id, run.status, run.error ? String(run.error).slice(0, 300) : '')
  if (run.status === 'running' || run.status === 'pending') return false
  const [steps] = (await (seq as any).query(
    'SELECT node_name, status, LEFT(error, 200) AS err, duration FROM workflow_step WHERE run_id = ? ORDER BY id',
    { replacements: [runId] }
  )) as any[]
  for (const s of steps) console.log(' STEP', s.node_name, s.status, s.duration ?? '', s.err ?? '')
  return true
}

const poll = async (tries: number) => {
  for (let i = 0; i < tries; i++) {
    if (await query()) {
      await seq.close()
      return
    }
    await new Promise(r => setTimeout(r, 10000))
  }
  console.log('POLL_TIMEOUT', tries * 10, 's')
  await seq.close()
}
void poll(15)

import seq from '../../backend/apps/crossPlatformBackend/src/config/db'

async function main() {
  const [runs] = (await (seq as any).query(
    'SELECT id, definitionId, status, LEFT(error, 120) AS err, triggeredBy, totalDurationMs, createdAt FROM workflow_run WHERE definitionId IN (40, 41) ORDER BY id DESC LIMIT 6'
  )) as any[]
  for (const r of runs) console.log('RUN', r.id, 'def', r.definitionId, r.status, r.triggeredBy, r.totalDurationMs ?? '', (r.err ?? '').slice(0, 90))
  await seq.close()
}
void main()

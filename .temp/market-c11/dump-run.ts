import seq from '../../backend/apps/crossPlatformBackend/src/config/db'

const runId = Number(process.argv[2] ?? 5325)

async function main() {
  const [rows] = (await (seq as any).query('SELECT * FROM workflow_run WHERE id = ?', {
    replacements: [runId]
  })) as any[]
  const run = rows[0]
  if (run) {
    for (const k of Object.keys(run)) {
      const v = (run as any)[k]
      if (v !== null && v !== '' && k !== 'id') console.log(k, '=', typeof v === 'object' ? JSON.stringify(v).slice(0, 500) : String(v).slice(0, 500))
    }
  }
  await seq.close()
}
void main()

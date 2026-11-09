import seq from '../../backend/apps/crossPlatformBackend/src/config/db'

async function main() {
  const [defs] = (await (seq as any).query(
    'SELECT id, name, JSON_SEARCH(nodes, \'one\', \'saveBase\') AS saveBasePath, JSON_EXTRACT(edges, \'$\') AS edges FROM workflow_definition WHERE id IN (40, 41)'
  )) as any[]
  for (const d of defs) {
    console.log('DEF', d.id, d.name, 'saveBase:', d.saveBasePath ?? 'NULL')
    const edges = typeof d.edges === 'string' ? JSON.parse(d.edges) : d.edges
    console.log('  edges:', edges.map((e: any) => `${e.source}->${e.target}`).join(' '))
  }
  await seq.close()
}
void main()

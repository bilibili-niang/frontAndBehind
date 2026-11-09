const DIRECTION_SPECS: Record<string, { label: string; spec: any }> = {
  tech: {
    label: '科技',
    spec: { quoteSources: [{ source: 'eastmoney', secids: ['1.000688'] }], newsSources: [{ source: 'cls' }], watched: [], benchmarkName: 'x' }
  }
}

async function main() {
  for (const [key, { label, spec }] of Object.entries(DIRECTION_SPECS)) {
    console.log('ENTRY', key, label, 'spec?', spec !== undefined, 'quotes?', spec?.quoteSources !== undefined)
  }
  // 动态加载真实文件（.temp 相对同目录）
  const mod: any = await import('./create-market-workflow-definitions.ts')
  console.log('module keys:', Object.keys(mod).slice(0, 12))
  console.log('has DIRECTION_SPECS export?', mod.DIRECTION_SPECS !== undefined)
}
void main()

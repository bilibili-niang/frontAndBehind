/** 探针用树采样（复刻 AiReviewService.sampleTree 的缩进树输出，纯展示用途） */
export function sampleTreeForProbe(tree: any, maxLines = 40): string {
  if (!tree) return '(无树)'
  const lines: string[] = []
  const label = (n: any) => (n.type === 'dir' ? `${n.name}/` : String(n?.name ?? ''))
  const walk = (children: any[], prefix: string, depth: number) => {
    if (lines.length >= maxLines) return
    for (const c of children) {
      if (lines.length >= maxLines) {
        lines.push(prefix + '...(截断)')
        return
      }
      lines.push(prefix + label(c))
      if (c.type === 'dir' && Array.isArray(c.children) && depth < 3) walk(c.children, prefix + '  ', depth + 1)
    }
  }
  lines.push(label(tree))
  if (Array.isArray(tree.children)) walk(tree.children, '', 0)
  return lines.join('\n')
}

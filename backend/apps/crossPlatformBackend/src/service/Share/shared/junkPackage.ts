/**
 * 空壳「日期包」资源判定（纯函数，2026-12-28）
 *
 * 背景：网盘频道每天会发「2026年12月26日」这类以日期命名的短剧更新包，爬到的文件树
 * 常常是空的（顶层只有一个 `15`/`13` 之类的空节点，fileCount 为空）。这类资源一旦被
 * 识别成"某部作品"并挂边，就会把整包并进真实作品——线上实测「抱紧我的电竞老公」
 * 被挂了 48 条这类日期边、「遮天九龙拉棺」5 条边全是日期包。
 *
 * 口径（宁可漏杀不可误杀）：
 *   - 标题必须是**纯日期**（`2026年12月26日` / `2026-12-26` 中带"年/月/日"的形态）；
 *   - 且文件树为空（无子节点 / 只有一个空节点）或 fileCount 为 0；
 *   - 两者同时满足才算空壳包，正常命名但内容为空的资源不会被判为脏（只影响挂边，不删数据）。
 */
const DATE_ONLY = /^\s*(?:19|20)\d{2}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日?\s*$/
// 注意：JS 的 \W 包含汉字（汉字不是 \w），所以"纯数字/纯符号"不能直接用 /^[\d\W_]+$/ 判，
// 否则「我爱我家2025」会被当成纯数字。改为显式判断"不含任何 Unicode 字母"（含西里尔/希腊/阿拉伯等）。
// target=es6 不支持正则字面量的 \p{L}，用构造式正则启用 Unicode 属性转义。
const HAS_LETTER = new RegExp('\\p{L}', 'u')
const NUMBER_ONLY = (t: string) => !HAS_LETTER.test(t) && /\d/.test(t)
const SYMBOL_ONLY = (t: string) => !HAS_LETTER.test(t) && !/\d/.test(t)

/** 文件树是否为空：无根节点 / 无子节点 / 子节点只有一个且名字是纯数字（`15`、`13` 这类占位） */
function isEmptyTree(fileTree: unknown): boolean {
  const tree = (fileTree as { tree?: { children?: Array<{ name?: string }> } } | null)?.tree
  const children = Array.isArray(tree?.children) ? tree!.children : []
  if (children.length === 0) return true
  if (children.length === 1) {
    const only = String(children[0]?.name ?? '').trim()
    return only === '' || /^\d{1,3}$/.test(only)
  }
  return false
}

/**
 * 标题级占位判定（无文件树时用）：纯日期（`2026年12月26日`）或纯数字/符号标题。
 * 用于 LLM 匹配入口短路——这类条目名不是作品名，送 LLM 只会被凭空猜出一个剧名。
 */
export function isPackagePlaceholderTitle(title: unknown): boolean {
  const t = String(title ?? '').trim()
  if (!t) return false
  return DATE_ONLY.test(t) || NUMBER_ONLY(t) || SYMBOL_ONLY(t)
}

/**
 * 是否为「空壳日期包」资源：标题纯日期/纯数字，且内容为空。
 * @param input.title 资源标题（share.title）
 * @param input.fileTree 资源文件树（share.fileTree 原始结构）
 * @param input.fileCountPath 已探测的文件数（可选，为 0 也视为空）
 */
export function isJunkPackageShare(input: {
  title?: unknown
  fileTree?: unknown
  fileCountPath?: unknown
}): boolean {
  const title = String(input.title ?? '').trim()
  if (!title) return false
  const dateOrNumber = DATE_ONLY.test(title) || NUMBER_ONLY(title) || SYMBOL_ONLY(title)
  if (!dateOrNumber) return false
  const fileCount = Number(input.fileCountPath ?? 0)
  return isEmptyTree(input.fileTree) || fileCount === 0
}

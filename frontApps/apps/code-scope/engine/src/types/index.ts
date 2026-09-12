/**
 * CodeScope 契约类型（工程章程 §3 铁律 3：唯一权威定义处；
 * electron/main 与 src/renderer 一律从此处导入，禁止两处手写）。
 *
 * 阶段 0 仅落骨架占位；CodeIndex/IssueItem 完整契约在阶段 1 按
 * B1/B2/B3 需求说明书逐字段定义（禁止凭记忆开发——动契约前重读需求篇）。
 */

/** 引擎版本；随应用版本节奏走（阶段 4 封版 v0.1.0） */
export const ANALYZER_VERSION = '0.0.0'

/** 符号种类（B1 提取产物的粗分类；细粒度枚举以 B1 需求篇为准） */
export type SymbolKind = 'file' | 'class' | 'function' | 'variable' | 'type' | 'import'

/** 引用边种类（B2；与 B3 §7 CodeIndex.edges.kind 一致） */
export type EdgeKind = 'import' | 'dynamic-import' | 're-export'

/** 分析范围中的一个源文件（A2 扫描输出） */
export interface SourceFile {
  /** 相对项目根的 POSIX 风格路径（Windows 下统一转 /，跨平台稳定） */
  path: string
  /** 字节数 */
  sizeBytes: number
}

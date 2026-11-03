# clipboard 迁移壳收敛脚本（2026-11-03，批次 M2）

## 背景

`frontApps/apps/admin/src/views/tools/utils/clipboard.ts` 是迁移壳（re-export `@pkg/utils` 的剪贴板函数并改名），自述「新代码请直接从 @pkg/utils 导入」，但仍有 58 个消费文件走壳路径，壳永远退不掉。本目录脚本完成收敛：消费方 import 切到 @pkg/utils 真实导出后删除壳文件。

## 导出映射（壳文件原第 6 行自述）

| 壳导出名 | @pkg/utils 真实导出 | 语义 |
|----------|--------------------|------|
| `copyTextWithToast` | `copyText(content, successMsg?)` | 复制并按结果 toast（`packages/utils/src/text.ts:37`） |
| `copyText`（仅 ContentMemoShell 在用） | `writeClipboard(content)` | 静默写入返回 boolean（`packages/utils/src/text.ts:11`），调用方自管提示 |

包根导出证据：`frontApps/packages/utils/lib.ts:7` `export * from './src/text'`。

## 脚本清单

| 脚本 | 用途 | 状态 |
|------|------|------|
| `inspect_consumers.py` | 盘点 58 个壳消费文件：导入行形态、@pkg/utils 既有导入名（防同名冲突）、调用处计数 | 已执行，结论见下 |
| `migrate.py` | 批量替换 import 行 + 调用处改名 + 删除壳文件 | 已执行 |

## 执行结果

- 55 个 `'../utils/clipboard'` 消费文件由 `migrate.py` 批量替换（import 行原位改 `@pkg/utils`，调用处 `copyTextWithToast(` → `copyText(`，写入前校验壳名残留为零）。
- 3 个 `'../../utils/clipboard'` 文件（ContentMemoShell / TransformPane / UnitConverterPane）脚本正则 `\.{1,2}/` 未覆盖两段相对路径，由 Edit 工具手工修复（ContentMemoShell 映射 `writeClipboard`；两个 Pane 映射 `copyText`）。
- 已知日志瑕疵（不影响结果）：`migrate.py` 的 `before_calls` 计数多减 1 导致 "0 call sites" 显示偏小，替换本身为全量正则替换，最终以 grep + git diff numstat 复核为准。

## 验证记录（2026-11-03 实测）

- `grep -rn "utils/clipboard" frontApps/ mini-app/ backend/ open-it/`（排除 node_modules/dist）：**零残留**
- `grep -rn "copyTextWithToast" ...` 同口径：**零残留**（壳名全仓消失）
- 壳文件 `views/tools/utils/clipboard.ts`：已删除（ls 确认不存在）
- `git diff --numstat`：58 个修改文件增删行全对称（每处替换 +1/-1），唯一不对称项为删除的壳（+0/-6）
- 改名调用计数：`git diff` 中新增 `copyText(` 调用行 73 = 迁移前盘点 toast 调用总数（70+1+2）；`writeClipboard` 新增 2 行 = ContentMemoShell import+调用
- 替换后 `copyText` 消费文件 59 个（57 迁移 + share/list 既有 2）；`writeClipboard` 消费文件 5 个（ContentMemoShell 新增 + 既有 4）

## 后续说明

- 本批次未跑构建 / vue-tsc（§15：非用户明确要求不主动执行）；改动为机械等价替换（import 路径 + 调用名），静态复核已覆盖。
- 本目录脚本为一次性迁移记录，随批次提交后可归档。

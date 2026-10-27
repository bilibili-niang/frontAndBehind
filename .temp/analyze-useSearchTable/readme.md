# analyze-useSearchTable

useSearchTable 冗余整治任务（2026-10-27）的调用点提取脚本。

## extract-keys.js

- 用途：全仓提取 `useSearchTable({...})` 调用块的顶层配置键 + 返回值解构，统计各配置/返回值的使用文件数
- 用法：`node .temp/analyze-useSearchTable/extract-keys.js`（在仓库根执行）
- **已知盲区**：只覆盖字面量调用块，组装型 config（`const x: SearchTableConfig = {...}` 后传入）不会被抓到——本次整治因此误判 `multiple` 为 0 使用，靠人工复测纠正。复用此脚本时务必对 `SearchTableConfig` 类型标注的组装文件单独 grep 复测
- 关联：`.docs/10-27/useSearchTable冗余整治方案.md`

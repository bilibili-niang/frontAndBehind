# b11-message-parser-verify

## 用途
B11「全局组件层修复」批次的验证脚本：MessageBell 的任务明细行解析器从组件内联抽到
`frontApps/apps/admin/src/utils/messageParser.ts` 后，用本脚本对比新实现与
迁移前组件内联原实现（逐字符快照）在 8 组真实日志样例上的输出一致性。

## 运行
```bash
cd frontApps/apps/admin && pnpm exec tsx ../../../.temp/b11-message-parser-verify/verify.ts
```

## 状态
- 2026-11-03：B11 批次创建并跑通，8/8 用例一致（start/finish/item/raw 四分支 + kv 清洗）。

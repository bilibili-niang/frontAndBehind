# llm-node-provider-cleanup

## 用途
清理 `workflow_definition` 中 llm 节点画布硬编码的 `config.provider`（定义 40/41 两个市场 workflow）。

## 背景
2026-11-09 LLM 供应商配置迁 DB（cron_config，管理后台「AI 供应商」页），workflow llm 节点 provider 空值语义变为「跟随默认供应商」。画布旧值 `glm` 会继续覆盖默认切换，需置空。

## 用法
```bash
cd backend/apps/crossPlatformBackend
node ../../../.temp/llm-node-provider-cleanup/clear-llm-provider.mts
```

## 行为
- 只改 `type === 'llm'` 且 `config.provider` 非空的节点 → 置空字符串
- 静态 SQL UPDATE 写 JSON 列（实例 `row.update()` 两次未持久化的历史坑，见 AGENTS §17）
- 幂等：无硬编码时跳过；无 dirty 不写库

## 状态
- 2026-11-09：已执行，def 40/41 各清 1 个 llm 节点 provider（glm → 空），写回成功

# market-c11（C.11 workflow 定义落地脚本）

需求：`.docs/11-09/市场情报自动化Workflow需求.md` §5/§10（2026-11-09 执行）

## 脚本（均幂等可重跑；跑法 `cd backend/apps/crossPlatformBackend && pnpm exec dotenv -e .env.development -- pnpm exec tsx <绝对路径>`）

- `create-market-workflow-definitions.ts`：定义×2 创建（#40 科技 / #41 国债&红利低波，by name 幂等）+ 定时 job×2 回填 definitionId 并启用 + 订阅 KV 补默认源（仅空时补）+ 旧孤儿 seed 行清理。**seed sync 语义为存在即跳过，直写行与重启同步一致**
- `patch-references.ts`：画布 `{{np.news}}`→`{{news.news}}` 引用修补（已执行；newsPull 节点 id=news、输出字段=news）
- `insert-base-save.ts`：画布插入 saveBase 节点（行情+新闻先落、无 outlookRef；LLM 失败不丢数据）
- `smoke-run.ts`：冒烟触发（v2 驻留轮询版——**v1 教训：脚本 seq.close 后进程退出会切断引擎异步链，run 成僵尸**）
- `check-run.ts` / `dump-run.ts`：run 状态轮询 / 详情转储
- `inspect-kv.ts` / `probe-spec.ts`：KV 检视 / 调试探针（可删）

## 当前状态（2026-11-09 20:2x）

- 定义与定时链路 ✅ 全部就位（下一轮 9/21 点自动触发）
- 画布引用链 ✅ 验证（pull/news 采集 + 插值）
- ⏸ LLM 研判未闭环：GLM key 401 / stepfun 无 key / 内网 m3 不可达——解阻任一通道即闭环
- run 记录：5314 僵尸（v1）、5315 failed（引用未命中已修）、5316 failed（GLM 401）

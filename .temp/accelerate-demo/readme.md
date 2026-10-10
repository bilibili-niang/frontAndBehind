# accelerate-demo — 本地加速 treeRefresh 队列 demo

## 背景与决策（2026-10-10）

用户问「本地跑起来能否加速定时任务」，代码侦察结论：

1. 本地 `.env` 无 `CRON_ENABLED=true`，调度器默认不启动（有意设计）。
2. 就算开了也加不了速：`SequentialItemJob` 批次锁是**进程内存变量**，跨进程不互斥；
   两进程各自取「前 1000 条」队列快照会高度重叠 → 重复探测/刮削 + 进度互踩。
3. 真正可行的加速 = **本地脚本直连远程库，引用 app 服务层跑批次**（本目录），
   与生产批次错峰（生产 2h 一批、批内 ~25min，歇窗期本地连续跑，等效 ×3~4）。

## 网络连通性实测（Step 2 前置诊断）

| 目标 | 本地连通性 | 结论 |
|------|-----------|------|
| 夸克 API | ✓ ~1s | 树探测本地可行 |
| 阿里云盘 | ✓ 0.36s（偶发 429 频控，占比小） | 可行 |
| 百度盘 | ✓（未直测，与阿里同域形态） | 可行 |
| api.themoviedb.org | ✗ SNI 正确仍超时（fixedIp 18.161.156.100 也不通） | **metaEnrich 留给生产** |
| 豆瓣 | ✓ 慢（4.6s） | — |

## 脚本

| 脚本 | 作用 |
|------|------|
| `step1-verify.mts` | 连接验证（只读）：服务层加载 + @/ alias 解析 + 队列计数 |
| `step2-small-batch.mts` | 试点批（noTree 一批）：端到端验证 + probedAt 抽检 |
| `step3-accelerate.mts` | 正式加速器：循环批次 + 生产避让（cron_log 未闭合 running 检查）+ Ctrl+C 可停 |

用法（CWD 必须在 `backend/apps/crossPlatformBackend`，tsx 借其 tsconfig 解析 `@/`）：

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/accelerate-demo/step1-verify.mts
npx tsx ../../../.temp/accelerate-demo/step2-small-batch.mts
npx tsx ../../../.temp/accelerate-demo/step3-accelerate.mts        # 跑到队列清空
npx tsx ../../../.temp/accelerate-demo/step3-accelerate.mts 5      # 最多 5 批
```

## 关键实现事实

- **零改动 src**：`createRequire(cwd/package.json)` 引 app 依赖 + 相对路径 import
  `src/service/Share/ShareFileTreeService/index.js`（tsx 解析其内部 `@/`）。
- 脚本进程内 `startJob` 后轮询**同一实例**的 `isRunning()`（protected，as any 调用）等批次完成。
- noTree scope **忽略 limit 参数**：服务内固定每批 1000 条（Step 2 实测确认）。
- 队列构成实况（Step 2 前 150 条抽样）：~90% 为「夸克分享已删除/取消」（快速跳过
  0.7s/条），建树条 ~2-5s/条 → 失效链消化极快，队列缩水速度远快于表面速率。
- 单条探测预算 `PROBE_BUDGET_MS=60s`，批内条间 400-800ms 由服务层自持，脚本不干预。

## 效果（2026-10-10 实测）

- Step 2 试点批（14:06~14:33）：1000 条跑完 27 分钟，**84 条建树落库**（抽验 hasTree=1
  + updatedAt 刚刚更新 ✓），队列 26113 → 25116。
- 本地 ≈ 37 条/分钟 vs 生产有效 ≈ 8.3 条/分钟（1000 条/2h）→ **本地单进程 ≈ 生产 3 倍速**；
  Step 3 挂机后本地+生产错峰并行，总速率 ≈ 4 倍，剩余 2.5 万条预计 1 天内清完。
- 踩坑记录：Step 2 首版抽验 SQL 用了不存在的 `probedAt` 独立列（实际在 fileTree JSON
  内）→ 崩在批次完成后的抽验段，批次本体无损；已改用 `updatedAt` 近似抽验。
- metaEnrich（9443 条）不加速：本地 TMDB 不通，生产按 500/2h 照跑 ≈ 10-17 前后清完；
  如需加速可在生产侧把该任务 cron 间隔 2h→30min（后台定时任务页可改，热更新）。
- 停止方式：跑 `step3` 的终端 Ctrl+C，或杀 tsx 进程（当前条目落库无残留副作用）。

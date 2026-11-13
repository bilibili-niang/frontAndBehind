# workflow-def33-enrich-fix — 刮削工作流补循环体

## 背景（2026-11-13）

生产 `workflow_definition` id=33「元数据刮削（metaEnrich）（工作流 1:1 复刻）」
**复刻时丢了 forEach 循环体**，只取队列不富化：

| 定义 | 图 | 结果 |
|------|-----|------|
| 11 收录富化样板 | start → metaEnrichList → **forEach** → output | 正确（10-21 跑通过） |
| 33 生产复刻 | start → metaEnrichList → output | ❌ 只取队列，从不富化 |

后果（生产实测 2026-11-13）：
- `metaEnrichOne` 近 7 天 **0 次执行**
- 刮削队列（`metaMatchStatus='unmatched' AND hasTree=1`）积压 **3330 条**不动
- 日报「TMDB 刮削」读 `metaEnrichList` 的 count（派发量），派发了却无产出

## 关键口径

- **800ms 限速必须由 `forEach.intervalMs` 承担**：原 job 的 800ms 在
  `SequentialItemJob` 基类 `runJob` 循环里，而工作流走的 `enrichOne` 是
  2026-10-21 原子化出来的单条方法，**自己不限速**。取生产验证过的 800ms
  （`MetaEnrichService.intervalMs`，与树刷新/链检一致）；样板 def11 的 500ms
  是 limit=2 的演示值，不作口径。
- **不动 `limit=500`**：那是复刻时已生效的行（原 job 实际 config 是
  `batchLimit: 1000`，seed 是 200——三者不一致，见 `.docs/10-20` §P3
  「复刻口径以实际生效行为准」）。本次只补循环体、不顺手改批量 = 最小变更；
  500×每2h 远超队列消化所需。
- **`onFailure: continue`**：单条失败不中断批次，对齐原 job 每条 try/catch。

## 脚本

| 脚本 | 作用 |
|------|------|
| `fix.ts` | 登录生产 API → GET detail → 插 forEach 节点 + 重连 output 边 → POST update（过 `validateGraph`）→ 回读确认。**幂等**：已有 forEach 则跳过 |

```bash
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx ../../../.temp/workflow-def33-enrich-fix/fix.ts          # 执行
../../node_modules/.bin/tsx ../../../.temp/workflow-def33-enrich-fix/fix.ts --dry    # 只打印不提交
```

走 API 而非直写库的原因：与管理后台保存同一条路径，过 `validateGraph`
（唯一 start / 节点类型已注册 / 无环），避免手搓出引擎跑不了的图。

覆盖连接：`FIX_API_BASE` / `FIX_API_USER` / `FIX_API_PASS`。

## 验证

1. 脚本回读应显示 `start -> metaEnrichList -> forEach -> output`
2. 等下一次定时触发（每 2 小时），或管理后台手动运行
3. 查 `workflow_run_step`：`nodeType='metaEnrichOne'` 应开始出现 success 行
4. 查队列 `SELECT COUNT(*) FROM share WHERE metaMatchStatus='unmatched' AND hasTree=1` 应开始下降

## 退役条件

def33 修复验证通过、队列开始消化后，本脚本可删（历史可溯 git）。

## 追加：output mapping 分隔符修正（2026-11-13）

`outputNode` 解析是**按行**切分（`split('\n')` + 正则 `^([\w-]+)\s*=\s*(.+)$`），
不是按 `;`。首版写成单行 `count={{fe.count}};failures={{fe.failures}}` 被贪婪匹配吞成
`{"count":"500;failures=[]"}`（failures 丢失）。样板 def11 是同款错误。

`fix-output-mapping.ts`：改成分行 `count=...\nfailures=...`。已对生产执行；
下次触发（每 2h）写入的 output 即为 `{"count":"500","failures":"[]"}`。

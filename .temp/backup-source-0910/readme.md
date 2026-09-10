# backup-source-0910 备源可行性与 UAPI key 排查（R4）

> 日期：2026-09-10
> 对应需求：`.docs/09-10/攒点工具需求开发文档.md` §9.6（只验证不接入）+ R1/R2 投产验证
> 运行姿势：`cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/backup-source-0910/<脚本>`

## 脚本清单

| 脚本 | 作用 |
|------|------|
| `verify-backup-source.mts` | provider 表多行共存/默认切换能力断言（R4 结论：接入备源=插一行+切 isDefault，管线零改动） |
| `check-uapi-key-source.mts` | 排查 UAPI key 现状（cron_config JSON 与 provider 表两处对照，输出打码） |
| `get-uapi-id.mts` | 查 UAPI provider 的 id（供 PUT 更新接口用） |
| `check-crawl-result.mts` | 验证 key 更新后爬取任务复活（任务状态/cron_log/最新资源） |

## 2026-09-10 key 事件记录

1. 排查实锤：默认启用的 Uapipro `config.apiKey` 为空（博查 key 还在但禁用）
2. 用户首发的 key 直测 UAPI 返回 `INVALID_API_KEY`（服务端判定无效/过期）
3. 用户补发有效 key → `PUT /api/pan-crawl/search-providers/uapi_1788318587876` 更新 → 重启后端加载
4. **验证通过**：UAPI 搜索 HTTP 200；手动触发 panCrawl 任务 `status=success`（终结连败 20 次）；R1 真换源"火线"8 条候选首条验活入库
5. 安全处理：登录 token/响应临时文件已删除未入库

## 遗留

- 生产容器需重启才能加载新 key（push 触发 backend-deploy CI 自动完成）
- R4 脚本曾因热点网络抖动连库超时，网络稳定后可复跑

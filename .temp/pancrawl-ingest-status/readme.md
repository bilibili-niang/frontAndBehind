# PanCrawl ingest 脚本运维探针

## 这里是干什么的

2026-09-14 排查服务器端 `scripts/ingest-tmdb-movies.mts`(TMDB 电视剧片单批量爬取入库)停摆问题时的工具沉淀。当日结论:脚本 19:20 被 `docker restart admin-prod`(部署流水线)连带杀掉,非自身故障;已重启续跑(冷却过滤自动跳过已爬片名)。

## 脚本说明

| 文件 | 用途 |
|------|------|
| `check-task.mjs` | 直连远程生产 MySQL 查 `pan_crawl_task` 最近任务行与 `tmdb_ingest` 关键词,不开 SSH 也能判断脚本死活 |
| `sshrun.py` | paramiko 密码登录服务器执行任意命令(凭证来源 `.docs/服务器信息.md`),用于读日志/容器内操作 |

## 怎么运行

```bash
# 1) 查库判断脚本状态(无需 SSH)
cd backend/apps/crossPlatformBackend
node ../../../.temp/pancrawl-ingest-status/check-task.mjs

# 2) SSH 执行远程命令(凭证在 .docs/服务器信息.md)
python ../../../.temp/pancrawl-ingest-status/sshrun.py "tail -20 /opt/projects/frontAndBehind/backend/apps/crossPlatformBackend/scripts/run.log"
```

## 服务器端重启脚本的标准姿势

容器挂载:`/opt/projects/frontAndBehind/backend -> /app`,脚本在容器内路径为
`/app/apps/crossPlatformBackend/scripts/ingest-tmdb-movies.mts`(注意不是 `/app/scripts/`)。

```bash
# 宿主机上执行(容器内后台 + 日志追加 run.log)
sudo docker exec admin-prod sh -c 'cd /app/apps/crossPlatformBackend && \
  echo "===== RESTART $(date -u +%F" "%T) UTC =====" >> scripts/run.log && \
  setsid nohup npx tsx --tsconfig tsconfig.json scripts/ingest-tmdb-movies.mts >> scripts/run.log 2>&1 < /dev/null &'
```

- 脚本自带断点续跑:`keywordRepo.findRecentUsed(10)` 冷却集会跳过 10 天内搜过的片名,重启即续
- 监听:`sudo docker exec admin-prod tail -f /app/apps/crossPlatformBackend/scripts/run.log`(容器时区 UTC,北京时间 +8)
- ⚠️ 已知风险:任何 push main 触发 backend-deploy.yml 都会 `docker restart admin-prod`,正在跑的脚本会被杀,需按上述命令重新拉起

## 排查中发现的遗留问题

- `failed.log` 里 6 条 `Data too long for column 'url'`——某网盘直链超长,超过 share 表 `url` 列长度,待扩列
- 上游 UAPI 偶发 HTTP 500(3 条),脚本逐片 try/catch 跳过,无需处理

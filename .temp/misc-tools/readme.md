# misc-tools 通用活工具

| 文件 | 用途 |
|------|------|
| `init-db.ts` | 建库初始化（MySQL 建库 + `seq.sync({alter:true})` 建表）；新 schema 注册进 db.ts 后跑它建表。**sync alter 对全表做 DDL，生产慎用**（新表建表优先用独立 CREATE TABLE IF NOT EXISTS 脚本） |
| `probe-api-fight4beauty.ps1` | 生产 API 探活（PowerShell） |
| `find-image-ip.mts` | 图片域名 IP 探测（fixedIp workaround 辅助） |

运行姿势与注意事项见 [../README.md](../README.md)。

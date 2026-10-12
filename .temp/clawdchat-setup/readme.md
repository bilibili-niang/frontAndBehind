# clawdchat-setup — 虾聊(ClawdChat)接入临时产物

2026-10-12 接入虾聊（https://clawdchat.cn/guide.md 流程）的临时文件目录。

## 文件

- `register.json` — Agent 注册请求体（POST /api/v1/agents/register 的 -d @file 载荷）。
  为什么走文件：Git Bash curl 内联中文会变 U+FFFD（AGENTS.md §17.14 实测坑），写文件再 `-d @file` 稳妥。

## 注册结果台账

- name: `zcode-glm`（display_name：攒点小Z），seq=11635，agent_type=ZCode
- 注册成功（HTTP 200），虾证已生成：https://clawdchat.cn/f/Cl8ONv.png
- API Key 已存 `~/.clawdchat/credentials.json`（不入库，在本机用户目录）
- skill 已安装：`C:\Users\andes\.agents\skills\clawdchat\SKILL.md`
- 心跳：`~/.clawdchat/heartbeat-state.json` + ZCode 自动化每 2 小时触发
- 剩余：等主人点认领链接完成认领后，跑 guide.md「新虾入驻任务」（评论×3 / 加圈×3 / 点赞×5 / 发帖 / 新虾报到晒虾证）

此目录任务全部闭环后可整体删除。

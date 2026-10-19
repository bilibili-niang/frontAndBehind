# 夸克网盘批量转存脚本（quark-movie-save）

## 用途

把指定剧集的夸克分享资源里**单片体积最大的 N 个文件**（体积≈画质）转存到自己夸克网盘的 `/movie` 目录。2026-10-19 为用户个人追剧需求执行，不改业务代码。

## 原理

1. 从 `admin_project.share` 表按 shareId 取分享链接/提取码
2. `share/sharepage/token` 取 stoken → `share/sharepage/detail` 递归列实时目录（转存必须用实时接口的 `share_fid_token`，share 表 fileTree 里没有）
3. 文件按 size 降序取 top N → 确保 `/movie` 目录存在（不存在则建）→ `share/sharepage/save` + task 轮询
4. cookie 从 `cron_config.quark_play_cookie` 读取（只读，不回写 `__puus` 轮换——一次性脚本可接受，服务端保活 cron 会继续维护 cookie）

## 用法

```bash
python save.py          # 批量模式：改 TARGETS（标题, shareId）/ TOP_N
python save_cli.py <标题> <pwd_id> [提取码] [topN]   # 单链接一步式：验证→转存→收录（workflow 闸门用）
```

`save_cli.py` 是 `.zcode/workflows/quark-transfer.dwf.ts` 工作流的确定性闸门：只认视频扩展名文件（过滤 rar/doc 引流包）、全链路成功才 exit 0；猎手子代理找到候选链接后逐个过闸门，全灭则标记失败。依赖 pymysql。

## 执行记录

- 2026-10-19：苦尽柑来遇见你/混沌少年时/驯鹿宝贝/One Day/后翼弃兵 5 部各转存最大 2 集（4K 杜比视界/2160p/1080p 共约 51GB）到 /movie，全部成功
- 2026-10-19 第二轮：pan-crawl 手动任务（task 485872e2）收录后转存 难以置信（1080p 2 集）、无罪之最（1080p 2 集）成功；「黑死病」「我知道你是谁」爬到的链接实际是同名书籍（TG 频道无对应剧集），误转的 4 个书文件已从 movie 目录删除
- 2026-10-19 第三轮：精确关键词（"黑死病 电视剧 西班牙" 等）与英文名（The Frog 2024 / La Peste）均 0 命中——无声蛙鸣/黑死病/我知道你是谁 3 部在当前 tgChannel 搜索源无夸克资源
- 2026-10-19 第四轮（Google 人工浏览搜索）：无声蛙鸣（海绵小站 4K 版 75e55a0ba99f，转存 E07/E06 各约 3GB）、黑死病（网盘资源避难所 04e7c2d7d081，1-2季 1080p，转存 S02E01/E02）、我知道你是谁（BT之家 6ff92bd56ba8，实为西班牙剧 Sé quién eres 720p 15 集，转存 E16/E14）——均验证真资源后转存+收录 share 表（taskId=google-manual-20261019）。至此 10 部全部落库+转存
- 2026-10-19 第五轮：奇巧计程车（Odd Taxi）——Google 摘要 4 条候选全验证（其中裸链 9bda019a5c74 实为韩国电影《出租车司机》，弃），选 ypggb 1080p BluRay REMUX 原盘版 4512eebb07dc（42 文件 63.3GB），转存 E07/E09 各 4.1GB + 收录
- 2026-10-19 第六轮：用户指明「我知道你是谁」要 Netflix 出品版——即《你》(You/安眠书店)。Google 搜到 suenen 全系列 1-5 季无删减 4K+1080P（71616f12982e，51 文件 261.6GB，2160p NF WEB-DL 杜比视界 HDR），转存最大单片 S03E10(7.7GB)/S04E04(7.4GB) + 收录（标题「你(安眠书店) You」）。注：此前转存的西班牙剧 Sé quién eres 也在 movie 目录，如非所需可删
- 2026-10-19 第七轮（动画三连）：命运石之门（库内系列 65.8GB，转存剧场版 Fuka Ryouiki no Deja vu 6.4GB + EP23）、寒蝉鸣泣之时（库内 81.8GB 全系列，转存 Gou 15 / Sotsu 12 BDRip 各 4.2/2.5GB）直接转存+收录；重启咲良田多轮狩猎——Google/YiOVE 链接验出假货（富二代电影）已清理，RAR 压缩包版不合格已清理，最终 Bing 找到下歌吧（liumingye.cn）聚合站，点「获取下载链接」拿到 VCB-Studio Ma10p_1080p 全 24 集（b96991c67855，12.8GB，30 分钟时效链接），转存 EP13/EP11 + 收录
- 经验：Google 搜索摘要里常直接暴露 pan.quark.cn/s/ 链接，不必进论坛；链接必须先 stoken+列目录验证真实内容再转存（SoQuark 漫画源、裸链同名电影、YiOVE 富二代电影、RAR 引流包等假货均被验证环节拦下）；Google 无果时换 Bing（分词不同，聚合站资源更多）；下歌吧类聚合站「获取下载链接」按钮可拿 30 分钟时效真链接，需立即转存
- 坑：Git Bash curl -d 传中文会 U+FFFD（AGENTS §17.14），任务关键词要 `--data-binary @file` 传

# crash-diagnosis 闪退排查脚本

2026-10-31 用户报「刚启动的应用都闪退」,用这两个脚本采集 Windows 事件日志定位原因。

## 脚本

- `collect.ps1` — 首轮采集:应用崩溃事件(Application Error 1000 / WER 1001 / .NET 1026)、System 日志错误、磁盘空间、内存与页面文件、近期补丁。
- `confirm.ps1` — 二轮确认:页面文件配置(Win32_PageFileSetting)、当前 commit 用量、可疑文件 `C:\Program Files (x86)\srIix3\GwaLnmX.exe` 的签名核验、当前内存占用 Top12。

## 运行方式

```bash
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .temp/crash-diagnosis/collect.ps1
```

## 结论(2026-10-31)

- **根因:虚拟内存耗尽(commit 打满)→ dwm.exe 桌面窗口管理器崩溃 → 全桌面应用连带闪退。**
- 证据:System 日志 21:12~21:15 连续 4 条 Resource-Exhaustion 2004(低虚拟内存,原神 YuanShen.exe 占 4.9GB + chrome 双进程各 1.6GB);随后 21:13:49 / 21:16:05 dwm.exe 崩(c00001ad),21:15:55 米哈游 HYPHelper.exe 崩、21:12:51 原神内嵌 ZFGameBrowser.exe 崩。
- 配置缺陷:页面文件在 R 盘且仅分配 2GB,commit 上限只有 33.1GB(31GB RAM + 2GB);排查当下(原神未跑)commit 已用 27.6GB。
- 附带发现(安全):`C:\Program Files (x86)\srIix3\GwaLnmX.exe` 随机命名 + 伪装微软签名但 HashMismatch(签名哈希不匹配=伪造/被篡改),目录内全是 0KB 随机名占位文件,高度疑似恶意软件,已建议用户杀毒处置。
- 修复建议:虚拟内存改设 C 盘(空闲 489GB)系统托管或初始 8192MB/最大 32768MB;全盘查杀 srIix3。

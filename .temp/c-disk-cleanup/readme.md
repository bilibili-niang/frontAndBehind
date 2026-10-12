# C 盘清理勘察（2026-10-12）

## 用途

C 盘只剩 3.9GB 时做的全盘体积勘察：robocopy /L 逐层统计目录体积（msys du 在此虚机上过慢已弃用），定位可清理内容。三个脚本按层级复用 `Get-DirSizeRobo`（robocopy 列表模式解析汇总区第 3 行字节数，中英文系统通用）。

## 用法

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File c-scan2.ps1      # C 盘顶层 + 系统大文件
powershell -NoProfile -ExecutionPolicy Bypass -File users-scan.ps1   # 用户目录逐层
powershell -NoProfile -ExecutionPolicy Bypass -File deep-scan.ps1    # 大目录钻取
```

注意：Git Bash 直调 robocopy 会把 `/L` 等开关误转成路径，必须经 PowerShell 调；PS1 含中文时 PowerShell 5.1 按 GBK 读无 BOM UTF-8 会乱码，脚本需纯 ASCII。

## 2026-10-12 勘察结论（C: 95.6GB 已用 / 3.9GB 剩余）

一档（安全，约 23GB）：pagefile.sys 20.5GB（8GB 内存虚机被系统管理撑爆，建议固定 2048~8192MB 或挪 D 盘，重启生效）；hiberfil.sys 1.6GB（虚机可 `powercfg /h off`）；npm-cache 4.6GB；pnpm store 1.5GB（项目在 P 盘，C 盘这份是遗留）；Yarn 0.5GB；uv ~0.45GB；puppeteer Chromium 0.67GB；五个 Electron updater 残留 ~1.2GB；Temp 0.27GB。

二档（需用户取舍）：`.zcode/cli/rollout` 3.5GB（ZCode 历史会话，删则丢上下文）；企业微信 WXWork 3.7GB + 微信 xwechat 2.5GB + WeMail 1GB；WPS 合计 ~5.5GB（Roaming 2.5GB 缓存 + Local 3GB 程序本体）；Trae/Trae CN 共 3.2GB；Chrome Default 3.7GB；.lingma 1.1GB；.vscode 2GB；Documents 2GB。

三档（管理员）：Windows 13.5GB → cleanmgr + DISM 组件清理，约回收 2~4GB。

不可动：`.zcode/cli/{exec,db,plugins,memories}`（当前会话与工具数据）、nvm 931MB、Windows 系统目录内部。

## 2026-10-12 一档清理执行结果

已执行（C 盘剩余 3.8GB → 13GB，释放约 9.2GB）：npm-cache、pnpm store、Yarn Cache、uv cache、puppeteer Chromium、5 个 Electron updater 的 installer.exe/pending、Temp 全部删除；inspect-caches.ps1 为删除前的结构核验脚本。

未执行（UAC 两次被取消，改手动）：hiberfil.sys 1.6GB 与 pagefile.sys 20.5GB。手动步骤（管理员 PowerShell）：`powercfg /h off`；虚拟内存用系统属性→高级→性能设置→高级→虚拟内存，取消自动管理，C 盘设初始 2048/最大 8192 MB（或挪 D 盘），重启后生效，合计再释放约 14GB。本目录 admin-cleanup.ps1 即自动执行脚本（右键→使用 PowerShell 以管理员运行，或管理员终端执行它），结果写到 %USERPROFILE%\admin-cleanup-result.txt。

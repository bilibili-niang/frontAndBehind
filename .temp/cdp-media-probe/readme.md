# cdp-media-probe

Open It 媒体查看器（MediaView）真机 CDP 断言脚本，2026-10-26 实施验证用。

## 用法

1. 起 dev 窗口（带 CDP + argv 直开 WAV 样本）：

   ```bash
   cd open-it
   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 pnpm tauri dev -- -- "C:\Users\andes\AppData\Local\Temp\zcode-media\test-440hz.wav"
   ```

2. 另开终端：`node P:/frontAndBehind/.temp/cdp-media-probe/probe.mjs`

## 断言组

- A 组：WAV 直开（argv → openit/open-paths → MediaView）——audio 元素、asset:// 协议 src、无错误横幅、空格键驱动真实播放（paused=false + currentTime 前进）。
- B 组：二次实例转发坏 mp4（`fake-corrupt.mp4`，2048 字节 0x41 填充）——video 形态、错误横幅「无法解码」、用系统程序打开按钮在位、切回 WAV 标签状态保持。

## 样本

- `C:/Users/andes/AppData/Local/Temp/zcode-media/test-440hz.wav`：Node 脚本生成的 440Hz 正弦波 PCM WAV（32044 字节），生成命令见 probe 会话记录。
- `C:/Users/andes/AppData/Local/Temp/zcode-media/fake-corrupt.mp4`：纯 0x41 填充的假 mp4，验 WebView 解码失败 → E-01 错误态路径。

## 现状

2026-10-26 实测：首次跑通结果见 `.docs/10-26/OpenIt媒体查看器功能需求.md` 状态回写。真实 mp4 解码验证（本机无视频样本）留待有视频文件的机器复跑本脚本。

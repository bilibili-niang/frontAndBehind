@echo off
REM ai-manual-review 第 0 轮 — fetch 一键脚本（用户在本地跑）
REM 用法：双击或在 PowerShell/CMD 跑 .temp\ai-manual-review\run-0.bat
REM 仓库根: Z:\frontAndBehind
setlocal

cd /d Z:\frontAndBehind\backend

echo === ai-manual-review 第 0 轮 fetch（offset=0, size=12）===
echo.

node ..\.temp\ai-manual-review\3-fetch-batch.mjs 0 12

echo.
echo === fetch 完成 ===
echo 把 .temp\ai-manual-review\pending-batch-000.json 内容复制粘贴回给 AI
echo.

pause
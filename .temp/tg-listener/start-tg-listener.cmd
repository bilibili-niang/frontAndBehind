@echo off
chcp 65001 > nul
title TG 频道监听 worker
cd /d "%~dp0"
echo ============================================
echo   TG 网盘频道监听 worker
echo   首次运行:手机 Telegram 点开链接确认登录
echo   之后:自动进入监听,常驻即可
echo   依赖:clash 混合端口 7897 需开启
echo ============================================
node worker.mjs
pause

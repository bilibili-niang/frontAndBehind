@echo off
REM ========================================
REM  光猫超级管理员密码获取工具 - 启动脚本
REM  Windows 双击即可运行
REM ========================================

chcp 65001 >nul 2>&1
setlocal enabledelayedexpansion

cd /d "%~dp0"

echo.
echo ========================================
echo   光猫超级管理员密码获取工具 - 启动器
echo ========================================
echo.

REM ---- 1. 检查 Python ----
where python >nul 2>&1
if errorlevel 1 (
    echo [错误] 未检测到 Python，请先安装 Python 3.8+
    echo        下载地址: https://www.python.org/downloads/
    echo        安装时请勾选 "Add Python to PATH"
    echo.
    pause
    exit /b 1
)

REM ---- 2. 检查依赖 ----
python -c "import telnetlib, urllib.request, xml.etree.ElementTree" 2>nul
if errorlevel 1 (
    echo [错误] 标准库导入失败，请重新安装 Python
    pause
    exit /b 2
)

REM ---- 3. 读取用户自定义参数 ----
set /p "HOST=请输入光猫IP地址 (直接回车=192.168.1.1): "
if "!HOST!"=="" set "HOST=192.168.1.1"

set /p "SKIP_TELNET_ENABLE=是否已手动开启 Telnet？(y=跳过开启步骤, n=默认执行指引) [n]: "
set "EXTRA_ARGS=--host !HOST!"
if /i "!SKIP_TELNET_ENABLE!"=="y" set "EXTRA_ARGS=!EXTRA_ARGS! --no-enable-telnet"

REM ---- 4. 运行脚本 ----
echo.
echo [启动] python get_ont_password.py !EXTRA_ARGS!
echo ========================================
echo.

python get_ont_password.py !EXTRA_ARGS!
set "EXITCODE=%ERRORLEVEL%"

echo.
echo ========================================
if %EXITCODE% EQU 0 (
    echo [完成] 脚本执行成功，退出码=%EXITCODE%
) else (
    echo [提示] 脚本退出码=%EXITCODE%（非0表示有步骤失败）
)
echo 结果文件保存在 outputs\ 目录下
echo ========================================
echo.
pause
endlocal
exit /b %EXITCODE%

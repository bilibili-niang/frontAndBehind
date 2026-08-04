# 光猫超级管理员密码获取工具 - PowerShell 启动脚本
# 使用: 在 PowerShell 中执行: .\run.ps1

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  光猫超级管理员密码获取工具 - PS启动器" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ---- 1. 检查 Python ----
$pythonCmd = Get-Command python -ErrorAction SilentlyContinue
if (-not $pythonCmd) {
    Write-Host "[错误] 未检测到 Python，请先安装 Python 3.8+" -ForegroundColor Red
    Write-Host "       下载: https://www.python.org/downloads/"
    Write-Host "       安装时请勾选 'Add Python to PATH'"
    Read-Host "按回车键退出"
    exit 1
}

# ---- 2. 输入参数 ----
$hostIp = Read-Host "请输入光猫IP地址 (直接回车=192.168.1.1)"
if ([string]::IsNullOrWhiteSpace($hostIp)) { $hostIp = "192.168.1.1" }

$skip = Read-Host "是否已手动开启 Telnet？(y=跳过, n=默认) [n]"
$extraArgs = @("--host", $hostIp)
if ($skip -eq "y" -or $skip -eq "Y") {
    $extraArgs += "--no-enable-telnet"
}

# ---- 3. 运行 ----
Write-Host ""
Write-Host "[启动] python get_ont_password.py $($extraArgs -join ' ')" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""

& python get_ont_password.py @extraArgs
$exitCode = $LASTEXITCODE

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
if ($exitCode -eq 0) {
    Write-Host "[完成] 脚本执行成功，退出码=$exitCode" -ForegroundColor Green
} else {
    Write-Host "[提示] 脚本退出码=$exitCode（非0表示有步骤失败）" -ForegroundColor Yellow
}
Write-Host "结果文件保存在 outputs\ 目录下"
Write-Host "========================================" -ForegroundColor Cyan
Read-Host "按回车键退出"
exit $exitCode

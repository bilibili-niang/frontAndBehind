# 检查E盘占用进程
Write-Host "===== 正在访问E盘的进程 =====" -ForegroundColor Cyan

# 方法1: 通过openfiles查看
$openFiles = openfiles /query /fo csv 2>$null | ConvertFrom-Csv -ErrorAction SilentlyContinue | Where-Object { $_.'Open File' -like 'E:*' }
if ($openFiles) {
    Write-Host "--- openfiles 结果 ---"
    $openFiles | ForEach-Object {
        Write-Host ("  进程ID: {0}  用户: {1}  访问类型: {2}  文件: {3}" -f $_.'ID', $_.'Accessed By', $_.'Type', $_.'Open File')
    }
} else {
    Write-Host "openfiles 未返回结果（可能需要启用：openfiles /local on 然后重启）"
}

Write-Host ""
Write-Host "===== Sysinternals Handle 查找E盘占用 =====" -ForegroundColor Cyan

# 方法2: 用handle工具
$handlePath = "$env:TEMP\handle.exe"
if (-not (Test-Path $handlePath)) {
    Write-Host "正在下载 Handle 工具..."
    Invoke-WebRequest -Uri "https://download.sysinternals.com/files/Handle.zip" -OutFile "$env:TEMP\handle.zip" -UseBasicParsing
    Expand-Archive -Path "$env:TEMP\handle.zip" -DestinationPath "$env:TEMP\handle" -Force
    $handlePath = "$env:TEMP\handle\handle.exe"
}

if (Test-Path $handlePath) {
    $result = & $handlePath -accepteula E: 2>&1
    if ($result) {
        $result | ForEach-Object { Write-Host "  $_" }
    } else {
        Write-Host "  未发现占用E盘的进程"
    }
}

Write-Host ""
Write-Host "===== 通过WMI查看E盘相关进程 =====" -ForegroundColor Cyan
Get-CimInstance Win32_Process | ForEach-Object {
    $cmd = $_.CommandLine
    if ($cmd -and $cmd -like '*E:*') {
        Write-Host ("  PID: {0}  名称: {1}  命令: {2}" -f $_.ProcessId, $_.Name, $cmd)
    }
}

Write-Host ""
Write-Host "===== 实时监控E盘活动（5秒采样） =====" -ForegroundColor Yellow
$before = Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk | Where-Object { $_.Name -ne '_Total' }
Start-Sleep -Seconds 5
$after = Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk | Where-Object { $_.Name -ne '_Total' }

Write-Host ("{0,-25} {1,-15} {2,-15} {3,-15}" -f "磁盘", "读字节/秒", "写字节/秒", "总I/O/秒")
for ($i = 0; $i -lt $before.Count; $i++) {
    $diskName = $after[$i].Name
    $readDiff = [long]$after[$i].DiskReadBytesPerSec - [long]$before[$i].DiskReadBytesPerSec
    $writeDiff = [long]$after[$i].DiskWriteBytesPerSec - [long]$before[$i].DiskWriteBytesPerSec
    $totalDiff = $readDiff + $writeDiff
    $readMB = [math]::Round($readDiff / 5 / 1MB, 2)
    $writeMB = [math]::Round($writeDiff / 5 / 1MB, 2)
    if ($totalDiff -gt 0) {
        $flag = if ($diskName -like '*1*') { " <-- E盘" } else { "" }
        Write-Host ("{0,-25} {1,-15} {2,-15} {3,-15}{4}" -f $diskName, "$readMB MB/s", "$writeMB MB/s", "$([math]::Round($totalDiff/5/1MB,2)) MB/s", $flag) -ForegroundColor $(if ($diskName -like '*1*') { 'Red' } else { 'White' })
    }
}

Write-Host ""
Write-Host "===== 检查Windows索引/搜索服务 =====" -ForegroundColor Cyan
$services = @('WSearch', 'OneDrive', 'SearchIndexer')
foreach ($svc in $services) {
    $s = Get-Service -Name $svc -ErrorAction SilentlyContinue
    if ($s) {
        Write-Host ("  {0}: 状态={1}  启动类型={2}" -f $svc, $s.Status, $s.StartType)
    }
}

Write-Host ""
Write-Host "===== 检查是否有大文件正在被修改 =====" -ForegroundColor Cyan
Write-Host "正在扫描E盘最近修改的文件（可能正在被写入）..."
$recent = Get-ChildItem -Path "E:\" -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt (Get-Date).AddHours(-1) } | Sort-Object Length -Descending | Select-Object -First 20
if ($recent) {
    $recent | ForEach-Object {
        $sizeMB = [math]::Round($_.Length / 1MB, 2)
        Write-Host ("  {0,-60} {1,10} MB  修改: {2}" -f $_.FullName, $sizeMB, $_.LastWriteTime)
    }
} else {
    Write-Host "  最近1小时内无文件修改"
}

Write-Host ""
Write-Host "===== 排查完成 =====" -ForegroundColor Green

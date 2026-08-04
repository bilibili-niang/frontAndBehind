# E盘速度慢排查脚本
Write-Host "===== 磁盘卷信息 =====" -ForegroundColor Cyan
Get-Volume | Where-Object DriveType -eq 'Fixed' | ForEach-Object {
    $sizeGB = [math]::Round($_.Size / 1GB, 2)
    $freeGB = [math]::Round($_.SizeRemaining / 1GB, 2)
    $usedGB = $sizeGB - $freeGB
    $pct = if ($sizeGB -gt 0) { [math]::Round(($usedGB / $sizeGB) * 100, 1) } else { 0 }
    Write-Host ("盘符: {0}  总容量: {1} GB  可用: {2} GB  已用: {3} GB ({4}%)  文件系统: {5}  健康: {6}" -f $_.DriveLetter, $sizeGB, $freeGB, $usedGB, $pct, $_.FileSystem, $_.HealthStatus)
}

Write-Host ""
Write-Host "===== 物理磁盘信息 =====" -ForegroundColor Cyan
Get-PhysicalDisk | ForEach-Object {
    $sizeTB = [math]::Round($_.Size / 1TB, 2)
    Write-Host ("型号: {0}  类型: {1}  容量: {2} TB  健康: {3}  总线: {4}" -f $_.FriendlyName, $_.MediaType, $sizeTB, $_.HealthStatus, $_.BusType)
}

Write-Host ""
Write-Host "===== E盘 SMART 快速信息 =====" -ForegroundColor Cyan
$disk = Get-PhysicalDisk | Where-Object { $_.FriendlyName -match 'WDC|WD|SAMSUNG|ST' } | Select-Object -First 1
if ($disk) {
    Write-Host ("尝试获取磁盘 $($disk.FriendlyName) 的 SMART 信息...")
    $smart = Get-StorageReliabilityCounter -PhysicalDisk $disk -ErrorAction SilentlyContinue
    if ($smart) {
        Write-Host ("  温度: $($smart.Temperature)°C")
        Write-Host ("  读错误数: $($smart.ReadErrorsTotal)")
        Write-Host ("  写错误数: $($smart.WriteErrorsTotal)")
    } else {
        Write-Host "  SMART 数据暂不可用，需要管理员权限"
    }
} else {
    Write-Host "  未找到匹配的物理磁盘"
}

Write-Host ""
Write-Host "===== E盘根目录文件统计 =====" -ForegroundColor Cyan
$eRoot = Get-ChildItem -Path "E:\" -Force -ErrorAction SilentlyContinue
$count = ($eRoot | Measure-Object).Count
Write-Host "E盘根目录直接文件/文件夹数量: $count"
$eRoot | Select-Object Name, Length, LastWriteTime | Format-Table -AutoSize

Write-Host ""
Write-Host "===== E盘大文件夹扫描（>1GB） =====" -ForegroundColor Yellow
function Get-FolderSizeMB {
    param([string]$path)
    try {
        $size = (Get-ChildItem -Path $path -Recurse -Force -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
        return [math]::Round($size / 1MB, 2)
    } catch {
        return 0
    }
}

$folders = Get-ChildItem -Path "E:\" -Directory -Force -ErrorAction SilentlyContinue | Sort-Object { Get-FolderSizeMB $_.FullName } -Descending | Select-Object -First 20
foreach ($f in $folders) {
    $sizeMB = Get-FolderSizeMB $f.FullName
    Write-Host ("{0,-50} {1,10} MB" -f $f.Name, $sizeMB)
}

Write-Host ""
Write-Host "===== E盘磁盘碎片（HDD 适用） =====" -ForegroundColor Cyan
$defrag = Get-Volume -DriveLetter E -ErrorAction SilentlyContinue
if ($defrag) {
    $fs = $defrag.FileSystem
    Write-Host "文件系统: $fs"
    if ($fs -eq 'NTFS') {
        Write-Host "建议: 运行 'Optimize-Volume -DriveLetter E -Defrag' 进行碎片整理（需管理员权限）"
    }
}

Write-Host ""
Write-Host "===== 磁盘I/O性能速测 =====" -ForegroundColor Cyan
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$testFile = "E:\_speedtest.tmp"
try {
    $data = New-Object byte[] (10MB)
    [System.IO.File]::WriteAllBytes($testFile, $data)
    $writeTime = $sw.ElapsedMilliseconds
    $sw.Restart()
    [System.IO.File]::ReadAllBytes($testFile)
    $readTime = $sw.ElapsedMilliseconds
    $writeSpeed = [math]::Round(10 / ($writeTime / 1000), 2)
    $readSpeed = [math]::Round(10 / ($readTime / 1000), 2)
    Write-Host ("写入速度: {0} MB/s (耗时 {1} ms)" -f $writeSpeed, $writeTime)
    Write-Host ("读取速度: {0} MB/s (耗时 {1} ms)" -f $readSpeed, $readTime)
    if ($writeSpeed -lt 50) { Write-Host "写入速度偏慢！" -ForegroundColor Red }
    if ($readSpeed -lt 50) { Write-Host "读取速度偏慢！" -ForegroundColor Red }
} finally {
    if (Test-Path $testFile) { Remove-Item $testFile -Force }
}

Write-Host ""
Write-Host "===== 排查完成 =====" -ForegroundColor Green

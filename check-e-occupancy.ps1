# Check E: drive occupancy - simplified
Write-Host "===== Checking processes accessing E: drive =====" -ForegroundColor Cyan

# Download and use Handle from Sysinternals
$zipPath = "$env:TEMP\handle.zip"
$extractPath = "$env:TEMP\handle"
$handleExe = "$extractPath\handle.exe"

if (-not (Test-Path $handleExe)) {
    Write-Host "Downloading Handle tool..."
    Invoke-WebRequest -Uri "https://download.sysinternals.com/files/Handle.zip" -OutFile $zipPath -UseBasicParsing
    if (Test-Path $extractPath) { Remove-Item $extractPath -Recurse -Force }
    Expand-Archive -Path $zipPath -DestinationPath $extractPath -Force
    Remove-Item $zipPath -Force
}

Write-Host ""
Write-Host "--- Processes with open handles on E: ---"
$output = & $handleExe -accepteula E: 2>&1
if ($LASTEXITCODE -eq 0 -and $output) {
    $output | ForEach-Object { Write-Host "  $_" }
} else {
    Write-Host "  No handles found on E: (or need admin for some processes)"
}

Write-Host ""
Write-Host "===== Processes whose command line references E: =====" -ForegroundColor Cyan
$procs = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*E:*' }
if ($procs) {
    $procs | ForEach-Object {
        Write-Host "  PID: $($_.ProcessId)  Name: $($_.Name)"
        Write-Host "    Cmd: $($_.CommandLine)"
    }
} else {
    Write-Host "  No processes found with E: in command line"
}

Write-Host ""
Write-Host "===== Disk I/O activity (5 sec sample) =====" -ForegroundColor Yellow
$before = Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk | Where-Object { $_.Name -ne '_Total' }
Start-Sleep -Seconds 5
$after = Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk | Where-Object { $_.Name -ne '_Total' }

Write-Host ""
for ($i = 0; $i -lt $before.Count; $i++) {
    $name = $after[$i].Name
    $readDiff = [long]$after[$i].DiskReadBytesPerSec - [long]$before[$i].DiskReadBytesPerSec
    $writeDiff = [long]$after[$i].DiskWriteBytesPerSec - [long]$before[$i].DiskWriteBytesPerSec
    $totalDiff = $readDiff + $writeDiff
    if ($totalDiff -gt 0) {
        $rMB = [math]::Round($readDiff / 5 / 1MB, 2)
        $wMB = [math]::Round($writeDiff / 5 / 1MB, 2)
        $tMB = [math]::Round($totalDiff / 5 / 1MB, 2)
        $flag = ""
        $color = "White"
        if ($name -like '*1*') { $flag = " <-- E: drive"; $color = "Red" }
        Write-Host ("  {0,-20} Read: {1,8} MB/s  Write: {2,8} MB/s  Total: {3,8} MB/s{4}" -f $name, $rMB, $wMB, $tMB, $flag) -ForegroundColor $color
    }
}

Write-Host ""
Write-Host "===== Recently modified files on E: (last 1 hour) =====" -ForegroundColor Cyan
$cutoff = (Get-Date).AddHours(-1)
$recent = Get-ChildItem -Path "E:\" -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt $cutoff } | Sort-Object Length -Descending | Select-Object -First 20
if ($recent) {
    foreach ($f in $recent) {
        $sizeMB = [math]::Round($f.Length / 1MB, 2)
        Write-Host ("  {0,-70} {1,8} MB  Modified: {2}" -f $f.FullName, $sizeMB, $f.LastWriteTime)
    }
} else {
    Write-Host "  No files modified in the last hour"
}

Write-Host ""
Write-Host "===== Services that may access E: =====" -ForegroundColor Cyan
$svcNames = @('WSearch', 'OneDrive', 'SearchIndexer', 'SysMain', 'WindowsUpdate')
foreach ($svc in $svcNames) {
    $s = Get-Service -Name $svc -ErrorAction SilentlyContinue
    if ($s) {
        Write-Host ("  {0}: Status={1}  StartType={2}" -f $svc, $s.Status, $s.StartType)
    }
}

Write-Host ""
Write-Host "===== Done =====" -ForegroundColor Green

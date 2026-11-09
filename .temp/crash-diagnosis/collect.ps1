# Crash diagnosis: collect Windows event log crash records + basic system state
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'

Write-Output "===== 1. Application crashes (Event 1000, last 24h, newest first) ====="
$since = (Get-Date).AddHours(-24)
Get-WinEvent -FilterHashtable @{ LogName='Application'; ProviderName='Application Error'; StartTime=$since } -MaxEvents 15 |
  ForEach-Object {
    "----"
    "Time: $($_.TimeCreated)"
    ($_.Message -split "`r?`n" | Where-Object { $_ -match '^\s*(错误|故障|异常|Error|Faulting|P[1-9]|应用程序名|Description)' }) -join "`n"
  }

Write-Output ""
Write-Output "===== 2. Windows Error Reporting (Event 1001, last 24h) ====="
Get-WinEvent -FilterHashtable @{ LogName='Application'; ProviderName='Windows Error Reporting'; StartTime=$since } -MaxEvents 8 |
  ForEach-Object {
    "----"
    "Time: $($_.TimeCreated)"
    ($_.Message -split "`r?`n" | Select-Object -First 15) -join "`n"
  }

Write-Output ""
Write-Output "===== 3. .NET Runtime errors (Event 1026, last 24h) ====="
Get-WinEvent -FilterHashtable @{ LogName='Application'; ProviderName='.NET Runtime'; StartTime=$since } -MaxEvents 6 |
  ForEach-Object {
    "----"
    "Time: $($_.TimeCreated)"
    ($_.Message -split "`r?`n" | Select-Object -First 10) -join "`n"
  }

Write-Output ""
Write-Output "===== 4. Application log other errors (last 12h, non-crash providers) ====="
Get-WinEvent -FilterHashtable @{ LogName='Application'; Level=2; StartTime=(Get-Date).AddHours(-12) } -MaxEvents 15 |
  Where-Object { $_.ProviderName -notin @('Application Error','Windows Error Reporting','.NET Runtime') } |
  ForEach-Object { "----`nTime: $($_.TimeCreated)  Provider: $($_.ProviderName)`n" + (($_.Message -split "`r?`n" | Select-Object -First 8) -join "`n") }

Write-Output ""
Write-Output "===== 5. System log errors/warnings (last 24h) ====="
Get-WinEvent -FilterHashtable @{ LogName='System'; Level=@(1,2,3); StartTime=$since } -MaxEvents 20 |
  ForEach-Object { "----`nTime: $($_.TimeCreated)  Provider: $($_.ProviderName)  Id: $($_.Id)`n" + (($_.Message -split "`r?`n" | Select-Object -First 6) -join "`n") }

Write-Output ""
Write-Output "===== 6. Disk free space ====="
Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" |
  ForEach-Object { "{0}  Free: {1:N1} GB / Total: {2:N1} GB" -f $_.DeviceID, ($_.FreeSpace/1GB), ($_.Size/1GB) }

Write-Output ""
Write-Output "===== 7. Memory / pagefile ====="
$os = Get-CimInstance Win32_OperatingSystem
"RAM total: {0:N1} GB, free: {1:N1} GB" -f ($os.TotalVisibleMemorySize/1MB), ($os.FreePhysicalMemory/1MB)
Get-CimInstance Win32_PageFileUsage | ForEach-Object { "Pagefile: $($_.Name)  Used: $($_.CurrentUsage) MB  Allocated: $($_.AllocatedBaseSize) MB" }

Write-Output ""
Write-Output "===== 8. Recent hotfixes / pending reboot ====="
Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 5 | ForEach-Object { "HotFix $($_.HotFixID)  installed: $($_.InstalledOn)" }
$rb = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending' -ErrorAction SilentlyContinue) -ne $null
"Pending reboot (CBS): $rb"

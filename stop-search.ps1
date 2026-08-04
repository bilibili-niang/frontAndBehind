[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "=== Stopping Windows Search ==="
Stop-Service -Name WSearch -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
$svc = Get-Service -Name WSearch
Write-Host "Status after stop: $($svc.Status)"

Write-Host ""
Write-Host "=== Disabling Windows Search ==="
Set-Service -Name WSearch -StartupType Disabled -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
$svc = Get-Service -Name WSearch
Write-Host "StartupType: $($svc.StartType)"
Write-Host "Status: $($svc.Status)"

Write-Host ""
Write-Host "=== Disabling WSearch scheduler tasks ==="
schtasks /change /tn "\Microsoft\Windows\Windows Search\SvcRestartTask" /disable 2>&1 | Out-Null
schtasks /change /tn "\Microsoft\Windows\Windows Search\SvcRestartTaskLogon" /disable 2>&1 | Out-Null
schtasks /change /tn "\Microsoft\Windows\Windows Search\SvcRestartTaskNetwork" /disable 2>&1 | Out-Null
schtasks /change /tn "\Microsoft\Windows\Windows Search\SvcRestartTaskIdle" /disable 2>&1 | Out-Null
Write-Host "Scheduler tasks disabled"

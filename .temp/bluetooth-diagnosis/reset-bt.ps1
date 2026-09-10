# 软复位错误代码 43 的蓝牙适配器：禁用 -> 启用 -> 复查状态
$ErrorActionPreference = 'SilentlyContinue'

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Write-Output ("IsAdmin: " + $isAdmin)

$dev = Get-PnpDevice -Class Bluetooth | Where-Object { $_.InstanceId -like 'USB\VID_0E8D*' }
if (-not $dev) { Write-Output 'Target device not found'; exit 1 }
Write-Output ("Target: " + $dev.FriendlyName + " / " + $dev.InstanceId)

Write-Output 'Disabling...'
Disable-PnpDevice -InstanceId $dev.InstanceId -Confirm:$false | Out-Null
if ($?) { Write-Output 'Disable command issued' } else { Write-Output 'Disable command FAILED (可能需要管理员权限)' }
Start-Sleep -Seconds 3

Write-Output 'Enabling...'
Enable-PnpDevice -InstanceId $dev.InstanceId -Confirm:$false | Out-Null
if ($?) { Write-Output 'Enable command issued' } else { Write-Output 'Enable command FAILED' }
Start-Sleep -Seconds 5

$after = Get-PnpDevice -InstanceId $dev.InstanceId
Write-Output ("Status after reset: " + $after.Status)
$code = (Get-PnpDeviceProperty -InstanceId $dev.InstanceId -KeyName 'DEVPKEY_Device_ProblemCode').Data
Write-Output ("ProblemCode after reset: " + $code)

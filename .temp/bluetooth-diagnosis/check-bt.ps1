# 蓝牙诊断脚本：检查蓝牙适配器状态、错误代码、服务与无线电
$ErrorActionPreference = 'SilentlyContinue'

Write-Output '===== 蓝牙类设备（含状态/在位情况） ====='
Get-PnpDevice -Class Bluetooth | ForEach-Object {
    $present = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_IsPresent').Data
    $code = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_ProblemCode').Data
    $desc = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_ProblemDescription').Data
    [PSCustomObject]@{
        Status   = $_.Status
        Present  = $present
        Problem  = if ($code) { "$code ($desc)" } else { '' }
        Name     = $_.FriendlyName
        Instance = $_.InstanceId
    }
} | Format-Table -AutoSize -Wrap | Out-String -Width 220

Write-Output '===== USB 总线上的蓝牙适配器详情 ====='
Get-PnpDevice -Class Bluetooth | Where-Object { $_.InstanceId -like 'USB\*' } | ForEach-Object {
    Write-Output ("Device   : " + $_.FriendlyName)
    Write-Output ("Instance : " + $_.InstanceId)
    Write-Output ("Status   : " + $_.Status)
    Write-Output ("DriverVer: " + (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_DriverVersion').Data)
    Write-Output ("DriverDate: " + (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_DriverDate').Data)
    Write-Output ("DriverInf : " + (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_DriverInfPath').Data)
    Write-Output '---'
}

Write-Output '===== 蓝牙服务 ====='
Get-Service bthserv, BTAGService, BthAvctpSvc, BthHFSrv | Select-Object Name, Status, StartType | Format-Table -AutoSize | Out-String

Write-Output '===== netsh 蓝牙无线电 ====='
netsh bluetooth show radio 2>&1 | Out-String

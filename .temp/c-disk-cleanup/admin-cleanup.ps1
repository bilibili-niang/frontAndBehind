$log = "$env:USERPROFILE\admin-cleanup-result.txt"
$out = @()
try {
    powercfg /h off 2>&1 | Out-Null
    $out += 'hibernate off, powercfg exit=' + $LASTEXITCODE

    $sys = Get-WmiObject Win32_ComputerSystem
    $sys.AutomaticManagedPagefile = $false
    $sys.Put() | Out-Null
    $out += 'automatic pagefile disabled'

    Get-WmiObject Win32_PageFileSetting | Where-Object { $_.Name -ne 'C:\pagefile.sys' } | ForEach-Object {
        $_.Delete() | Out-Null
        $out += 'removed pagefile setting: ' + $_.Name
    }

    $pf = Get-WmiObject Win32_PageFileSetting | Where-Object { $_.Name -eq 'C:\pagefile.sys' }
    if ($pf) {
        $pf.InitialSize = 2048
        $pf.MaximumSize = 8192
        $pf.Put() | Out-Null
        $out += 'pagefile C: set 2048-8192 MB'
    } else {
        $new = ([WMIClass]'Win32_PageFileSetting').CreateInstance()
        $new.Name = 'C:\pagefile.sys'
        $new.InitialSize = 2048
        $new.MaximumSize = 8192
        $new.Put() | Out-Null
        $out += 'pagefile C: created 2048-8192 MB'
    }
    $out += 'RESULT=OK'
} catch {
    $out += 'RESULT=FAIL: ' + $_.Exception.Message
}
$out | Set-Content -Path $log -Encoding UTF8

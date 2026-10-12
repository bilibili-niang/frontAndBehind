$ErrorActionPreference = 'SilentlyContinue'

function Get-DirSizeRobo([string]$p) {
    $out = robocopy $p 'C:\__rcnull__' /L /S /BYTES /NJH /NP /NDL /NC /XJ /R:0 /W:0
    $footer = @($out | Where-Object { $_ -match ':\s+[\d]' } | Select-Object -Last 6)
    if ($footer.Count -ge 3 -and $footer[2] -match ':\s*([\d]+)') { return [long]$Matches[1] }
    return -1
}

# sanity check on a small known dir first
$test = Get-DirSizeRobo 'C:\Windows\Temp'
'sanity C:\Windows\Temp = {0:N0} MB' -f ($test/1MB)

'== top-level dirs of C:\ =='
Get-ChildItem C:\ -Force -Directory | ForEach-Object {
    $b = Get-DirSizeRobo $_.FullName
    if ($b -ge 0) { '{0,10:N0} MB  {1}' -f ($b/1MB), $_.Name }
}

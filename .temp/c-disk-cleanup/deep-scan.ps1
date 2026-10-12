$ErrorActionPreference = 'SilentlyContinue'

function Get-DirSizeRobo([string]$p) {
    $out = robocopy $p 'C:\__rcnull__' /L /S /BYTES /NJH /NP /NDL /NC /XJ /R:0 /W:0
    $footer = @($out | Where-Object { $_ -match ':\s+[\d]' } | Select-Object -Last 6)
    if ($footer.Count -ge 3 -and $footer[2] -match ':\s*([\d]+)') { return [long]$Matches[1] }
    return -1
}

function Show-Level([string]$root) {
    "== $root =="
    if (-not (Test-Path -LiteralPath $root)) { '  (not found)'; return }
    Get-ChildItem -LiteralPath $root -Force -Directory | ForEach-Object {
        $b = Get-DirSizeRobo $_.FullName
        if ($b -gt 0) { '{0,10:N0} MB  {1}' -f ($b/1MB), $_.Name }
    }
}

Show-Level 'C:\Users\andes\.zcode\cli'
Show-Level 'C:\Users\andes\AppData\Roaming\Tencent'
Show-Level 'C:\Users\andes\AppData\Local\Google\Chrome\User Data'
Show-Level 'C:\Users\andes\.cache'
Show-Level 'C:\Users\andes\AppData\Roaming\kingsoft'
Show-Level 'C:\Users\andes\AppData\Local\Kingsoft'

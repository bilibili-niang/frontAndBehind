$global:e = $null
function Get-Fight4Beauty403 {
    $req = [System.Net.HttpWebRequest]::Create('https://api.fight4beauty.com/api/share/list?size=1')
    $req.Timeout = 15000
    $req.ServicePoint.BindIPEndPointDelegate = { [System.Net.IPEndPoint]::new([System.Net.IPAddress]::Parse('10.239.184.30'), 0) }
    $req.UserAgent = 'curl/7.88.1'
    try { $req.GetResponse() | Out-Null } catch { $script:e = $_ }
}

Get-Fight4Beauty403
if (-not $e) { Write-Host "no exception?"; exit }

Write-Host "Top type:" $e.Exception.GetType().FullName
Write-Host "Top msg :" $e.Exception.Message

$cur = $e.Exception
$depth = 0
while ($cur.InnerException -and $depth -lt 6) {
    $cur = $cur.InnerException
    $depth++
    Write-Host ("--- Inner level " + $depth + " ---")
    Write-Host "  type:" $cur.GetType().FullName
    Write-Host "  msg :" $cur.Message
    if ($cur -is [System.Net.WebException]) {
        Write-Host "  Status:" $cur.Status
        if ($cur.Response) {
            $resp = $cur.Response
            if ($resp -is [System.Net.HttpWebResponse]) {
                Write-Host "  HTTP Status:" $resp.StatusCode "($($resp.StatusDescription))"
                for ($i = 0; $i -lt $resp.Headers.Count; $i++) {
                    $k = $resp.Headers.Keys[$i]
                    Write-Host ("    " + $k + ": " + $resp.Headers[$k])
                }
            } else {
                Write-Host "  Response type:" $resp.GetType().FullName
            }
        }
    }
}
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = "ssh"
$psi.Arguments = "-o StrictHostKeyChecking=no -o PubkeyAuthentication=no root@103.236.97.252 -p 30178"
$psi.UseShellExecute = $false
$psi.RedirectStandardInput = $true
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError = $true
$psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8

$proc = [System.Diagnostics.Process]::Start($psi)

$maxWait = 1000
$elapsed = 0
while ($elapsed -lt $maxWait) {
    Start-Sleep -Milliseconds 200
    $elapsed += 200
    $line = $proc.StandardOutput.ReadLine()
    if ($line) { Write-Output $line }
    if ($line -match "password") {
        break
    }
}

$proc.StandardInput.WriteLine("DYPiZzOolvp8")
$proc.StandardInput.Flush()

$proc.StandardInput.WriteLine("echo '=== CONNECTED ==='")
$proc.StandardInput.Flush()
Start-Sleep -Milliseconds 500

$proc.StandardInput.WriteLine("node -v")
$proc.StandardInput.Flush()
Start-Sleep -Milliseconds 500

$proc.StandardInput.WriteLine("pm2 list")
$proc.StandardInput.Flush()
Start-Sleep -Milliseconds 1000

$proc.StandardInput.WriteLine("netstat -tlnp 2>/dev/null | grep -E '(LISTEN|30033)'")
$proc.StandardInput.Flush()
Start-Sleep -Milliseconds 1000

$proc.StandardInput.WriteLine("pm2 logs --lines 20 --nostream")
$proc.StandardInput.Flush()
Start-Sleep -Milliseconds 1000

$proc.StandardInput.WriteLine("exit")
$proc.StandardInput.Flush()

$proc.WaitForExit(5000)

Write-Output "=== ALL OUTPUT ==="
Write-Output $proc.StandardOutput.ReadToEnd()
Write-Output "=== STDERR ==="
Write-Output $proc.StandardError.ReadToEnd()

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'

Write-Output "===== A. Pagefile configuration ====="
"Automatic managed (system-managed all drives): " + (Get-CimInstance Win32_ComputerSystem).AutomaticManagedPagefile
Get-CimInstance Win32_PageFileSetting | ForEach-Object {
  "Setting: $($_.Name)  Initial: $($_.InitialSize) MB  Maximum: $($_.MaximumSize) MB"
}

Write-Output ""
Write-Output "===== B. Current commit charge ====="
$os = Get-CimInstance Win32_OperatingSystem
"Commit total limit: {0:N1} GB" -f (($os.TotalVirtualMemorySize)/1MB)
"Commit used now:    {0:N1} GB" -f (($os.TotalVirtualMemorySize - $os.FreeVirtualMemory)/1MB)

Write-Output ""
Write-Output "===== C. Suspicious process GwaLnmX.exe ====="
$p = "C:\Program Files (x86)\srIix3\GwaLnmX.exe"
if (Test-Path $p) {
  $fi = Get-Item $p
  "Exists: $p"
  "Size: {0:N1} KB   Created: {1}   Modified: {2}" -f ($fi.Length/1KB), $fi.CreationTime, $fi.LastWriteTime
  "Signature:"
  (Get-AuthenticodeSignature $p) | Format-List Status, StatusMessage, @{n='Signer';e={$_.SignerCertificate.Subject}}
} else {
  "File not found: $p"
}
Get-ChildItem "C:\Program Files (x86)\srIix3" -ErrorAction SilentlyContinue |
  Select-Object -First 20 | ForEach-Object { "  file: $($_.Name)  $([math]::Round($_.Length/1KB,1)) KB" }
"Still running? " + ((Get-Process | Where-Object { $_.Name -like '*GwaLnmX*' }) -ne $null)

Write-Output ""
Write-Output "===== D. Top memory consumers right now ====="
Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 12 |
  ForEach-Object { "{0,-28} WS {1,8:N0} MB   Commit {2,8:N0} MB" -f $_.ProcessName, ($_.WorkingSet64/1MB), ($_.PagedMemorySize64/1MB) }

Get-ChildItem -LiteralPath 'Z:\frontAndBehind\backend\apps\fileManagerServer\tools\everything' -Force -ErrorAction SilentlyContinue |
  ForEach-Object {
    try {
      Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop
      Write-Host ("Removed: " + $_.Name)
    } catch {
      Write-Host ("FAIL: " + $_.Name + " - " + $_.Exception.Message)
    }
  }
if (Test-Path 'Z:\frontAndBehind\backend\apps\fileManagerServer\tools\everything') {
  Write-Host '--- tools/everything directory still exists ---'
  Get-ChildItem -LiteralPath 'Z:\frontAndBehind\backend\apps\fileManagerServer\tools\everything' -Force | Select-Object Name
} else {
  Write-Host '--- tools/everything directory removed ---'
}

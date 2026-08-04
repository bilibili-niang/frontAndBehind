[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "=== Method 1: Remove E: from Search Index via COM ==="
try {
    $indexer = New-Object -ComObject Search.IndexerCtrl.1 -ErrorAction Stop
    Write-Host "SearchIndexer COM object created"
} catch {
    Write-Host "COM approach failed: $_"
}

Write-Host ""
Write-Host "=== Method 2: Check Search Index Scopes ==="
$scopes = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows Search\GatherManager\Windows\SystemIndex\CrawlScopeManager\*" -ErrorAction SilentlyContinue
if ($scopes) {
    $scopes | Get-Member -MemberType NoteProperty | ForEach-Object {
        $name = $_.Name
        $value = $scopes.$name
        if ($value -like "*E:*" -or $value -like "*4T*") {
            Write-Host "$name = $value"
        }
    }
} else {
    Write-Host "No crawl scope registry keys found at old path"
}

Write-Host ""
Write-Host "=== Method 3: Check Windows Search Configuration ==="
$searchConfig = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows Search\SetupCompletedSuccessfully" -ErrorAction SilentlyContinue
Write-Host "SetupCompleted: $($searchConfig.SetupCompletedSuccessfully)"

$wsearchConfig = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows Search\*" -ErrorAction SilentlyContinue | Select-Object -First 5
$wsearchConfig | Format-List

@echo off
reg add "HKLM\SOFTWARE\Microsoft\Windows Search\GatherManager\Windows\SystemIndex\Scopes\E:\" /v CrawlScope /t REG_DWORD /d 0 /f
echo.
echo === Done ===
pause
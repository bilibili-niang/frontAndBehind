@echo off
echo Stopping Windows Search service...
net stop WSearch /y 2^>^&1
echo.
echo Disabling Windows Search service...
sc config WSearch start= disabled 2^>^&1
echo.
echo Verifying...
sc query WSearch 2^>^&1
echo.
echo === Done ===
pause
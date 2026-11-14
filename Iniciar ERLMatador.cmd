@echo off
setlocal
cd /d "%~dp0"

where node.exe >nul 2>&1 || goto missing_node
powershell.exe -NoProfile -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:4173/api/dashboard' -TimeoutSec 2; if ($r.status -and $r.counts) { exit 0 } } catch {}; exit 1"
if not errorlevel 1 (
    start "" "http://127.0.0.1:4173"
    exit /b 0
)

if not exist "node_modules\.bin\vite.cmd" (
    call npm.cmd ci || goto failed
)
call npm.cmd run setup || goto failed
call npm.cmd run build || goto failed
call npm.cmd start -- --open
if errorlevel 1 goto failed
exit /b 0

:missing_node
echo Instale o Node.js 24 LTS e abra este arquivo novamente.
goto pause_error

:failed
echo.
echo O ERLMatador Live Tools encontrou um erro. Confira a mensagem acima.
:pause_error
pause
exit /b 1

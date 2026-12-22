@echo off
cd /d "%~dp0"
if not exist ".next\BUILD_ID" (
  echo Building NoAppMusic Next.js app...
  call npm run build
)
start "" "http://127.0.0.1:3000"
call npm run start:local
pause

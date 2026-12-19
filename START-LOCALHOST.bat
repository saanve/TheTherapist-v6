@echo off
title TheTherapist Light V6 Online 5180
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (echo Install Node.js LTS https://nodejs.org & pause & exit /b 1)
if not exist node_modules (call npm install)
echo Light V6 Online http://localhost:5180
call npm run dev -- --host localhost --port 5180 --open
pause

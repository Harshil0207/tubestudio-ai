@echo off
cd /d "%~dp0"
node scripts\local-pgadmin.cjs
if errorlevel 1 pause

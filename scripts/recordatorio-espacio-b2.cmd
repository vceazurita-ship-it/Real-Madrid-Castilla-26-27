@echo off
rem Recordatorio diario del espacio de Backblaze (scripts\recordatorio-espacio-b2.mjs).
cd /d "%~dp0.."
node scripts\recordatorio-espacio-b2.mjs > "%TEMP%\recordatorio-espacio-b2.log" 2>&1

@echo off
rem ===================================================================
rem  RADAR SEMANAL DE NOVEDADES  (26/12/2026)
rem ===================================================================
rem
rem  Cada lunes a las 06:15: scripts\radar-semanal.mjs busca con Claude
rem  (WebSearch y WebFetch, tope RADAR_TOPE_USD) lo nuevo de GitHub, X,
rem  Opta/Wyscout/Hudl, Next/React/ONNX y metodologia, y lo deja en
rem  Supabase (radar:semana-AAAA-WW). Se ve en /laboratorio/radar.
rem  No hace git ni publica nada.
rem
rem  Lo programa scripts\instalar-tarea-radar.ps1. A mano: doble clic.
rem ===================================================================

cd /d "%~dp0.."
if not exist ".cache\radar" mkdir ".cache\radar"
echo ==== %DATE% %TIME% >> ".cache\radar\tarea.log"
node scripts\radar-semanal.mjs %* >> ".cache\radar\tarea.log" 2>&1
exit /b %ERRORLEVEL%

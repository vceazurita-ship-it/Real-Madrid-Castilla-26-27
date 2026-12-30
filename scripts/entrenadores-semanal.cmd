@echo off
rem ===================================================================
rem  ENTRENADORES DE LOS RIVALES  (30/12/2026)
rem ===================================================================
rem
rem  Cada lunes a las 06:30: scripts\rivals-entrenadores.mjs mira en el
rem  historial de Transfermarkt quien entrena a cada rival y desde cuando,
rem  y lo deja en Supabase (rivals:entrenadores). Lo usa Como juega para
rem  filtrar «desde el cambio del ultimo entrenador». No usa Chrome, no
rem  hace git ni publica nada.
rem
rem  Lo programa scripts\instalar-tarea-entrenadores.ps1. A mano: doble clic.
rem ===================================================================

cd /d "%~dp0.."
if not exist ".cache\entrenadores" mkdir ".cache\entrenadores"
echo ==== %DATE% %TIME% >> ".cache\entrenadores\tarea.log"
node scripts\rivals-entrenadores.mjs --guardar %* >> ".cache\entrenadores\tarea.log" 2>&1
exit /b %ERRORLEVEL%

@echo off
setlocal enabledelayedexpansion

rem ===================================================================
rem  CLIPS AL DIA (26/11/2026)
rem ===================================================================
rem
rem  El analista: "que la preparacion de estos videos se haga la noche tras
rem  el partido jugado, nuestro o del rival, y si no por la manana a las 6:00".
rem
rem  1. Los clips de los nuestros del ultimo partido del Castilla en Opta
rem     (scripts/opta-clips-castilla.mjs). Desde el 25/12/2026 los hace la
rem     NUBE (.github/workflows/opta-clips.yml, cada 2 h, sin este PC). Aqui
rem     solo entran si la nube no ha pasado bien hoy o si el ultimo partido
rem     salio "sin marcador" en Opta (sinReloj), que se corta del video de
rem     Hudl y eso solo puede hacerse en este PC (nube-pasos.mjs clips-local).
rem  2. (RETIRADO 12/12/2026) El video de cada jugador del proximo rival de Opta.
rem  0. (29/12/2026) Wyscout a Hudl: scripts/wyscout-a-hudl.mjs.
rem  3. Condicional: el GPS de la jornada (scripts/condicional/al-dia.mjs).
rem     Lo ya hecho o "sin certeza" con los mismos ficheros no se repite.
rem
rem  Lo lanza SOLO la tarea "RMCF Castilla - Clips 6h" (cada 6 h y la manana
rem  tras cada partido; scripts/instalar-tarea-clips.ps1). Desde el 25/12/2026
rem  la jornada nocturna ya no lo llama: se pisaban dos pasadas a la vez.
rem  Un cerrojo (.cache\clips-al-dia\cerrojo) impide dos pasadas juntas; si
rem  tiene mas de 4 horas se da por abandonado y se quita.
rem
rem  Registro en .cache/clips-al-dia/, un fichero por pasada.
rem ===================================================================

cd /d "%~dp0.."
rem 29/12/2026: el Chrome del club se espera como mucho 10 min (como las demas
rem tareas): con el de 90 min el Programador mataba la tarea a medias. Si sigue
rem ocupado, el paso sale con el 7 y lo coge la siguiente pasada.
set "RMCF_TURNO_MIN=10"
set "REGISTRO=.cache\clips-al-dia"
if not exist "%REGISTRO%" mkdir "%REGISTRO%"
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "SELLO=%%i"
set "LOG=%REGISTRO%\%SELLO%.log"
set "CERROJO=%REGISTRO%\cerrojo"

rem --- el cerrojo: mkdir es atomico, solo una pasada lo consigue ---
powershell -NoProfile -Command "if ((Test-Path '%CERROJO%') -and ((Get-Item '%CERROJO%').LastWriteTime -lt (Get-Date).AddHours(-4))) { Remove-Item '%CERROJO%' -Recurse -Force }" >nul 2>&1
mkdir "%CERROJO%" >nul 2>&1
if errorlevel 1 (
  echo Otra pasada de clips sigue en marcha ^(cerrojo %CERROJO%^): esta no hace nada · %DATE% %TIME% >> "%LOG%"
  exit /b 0
)

rem 29/12/2026, el analista: "mandalo directamente tu a hudl y deja ese proceso
rem automatico que se lance cada 6 horas tras cada partido nuestro". La copia
rem de Wyscout (con timeline) a la biblioteca del Castilla en Hudl; sin partido
rem pendiente ni abre Chrome. Confirmado en Hudl, el vigia pide el analisis.
echo --- Wyscout a Hudl: nuestro ultimo partido · %DATE% %TIME% --- >> "%LOG%"
call node scripts\wyscout-a-hudl.mjs >> "%LOG%" 2>&1
echo. >> "%LOG%"
echo --- Clips de los nuestros (Opta) · %DATE% %TIME% --- >> "%LOG%"
call node scripts\nube-pasos.mjs clips-local >> "%LOG%" 2>&1
if errorlevel 1 goto :tras_opta
call node scripts\opta-clips-castilla.mjs >> "%LOG%" 2>&1
if errorlevel 1 echo AVISO: los clips de los nuestros no han terminado ^(codigo !errorlevel!^); sigue en la siguiente pasada >> "%LOG%"
:tras_opta

rem 12/12/2026, el analista: los videos de jugador rival de Opta, fuera y no se vuelven a traer.
rem Los del proximo rival salen de Hudl (scripts\hudl-clips-rival.mjs, paso 11 de la jornada).

echo. >> "%LOG%"
echo --- Condicional: GPS de la jornada por momentos (CONDICIONAL) · %DATE% %TIME% --- >> "%LOG%"
call node scripts\condicional\al-dia.mjs >> "%LOG%" 2>&1
if errorlevel 1 echo AVISO: el GPS de la jornada no ha terminado ^(codigo !errorlevel!^); sigue en la siguiente pasada >> "%LOG%"

echo TERMINADO · %DATE% %TIME% >> "%LOG%"

rmdir "%CERROJO%" >nul 2>&1

rem Los registros de mas de 30 dias, fuera.
forfiles /p "%REGISTRO%" /m *.log /d -30 /c "cmd /c del @path" >nul 2>&1
exit /b 0

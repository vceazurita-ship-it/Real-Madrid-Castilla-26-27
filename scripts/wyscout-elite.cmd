@echo off
setlocal enabledelayedexpansion

rem ===================================================================
rem  LA ELITE DEL MES: PRIMERA, PREMIER, SERIE A, LIGUE 1 Y CHAMPIONS
rem ===================================================================
rem
rem  Los jugadores de las grandes ligas para el "Area de mejora" de la
rem  ficha individual (app/api/data-elite lee public/data/wys-elite/LIGA/).
rem
rem  HASTA EL 25/12/2026 iba dentro de wyscout-semanal.cmd, detras de
rem  "Traer lo nuevo de Wyscout": la marca del mes solo se escribia si las
rem  cinco ligas salian bien, no salian nunca (el Athletic que no viene en
rem  el Excel, el Frosinone que ya no esta en la Serie A, la Champions que
rem  no se abre) y cada pasada repetia las cinco: mas de una hora con el
rem  Chrome del club cogido aunque solo se pidiera un partido.
rem
rem  Ahora es una tarea aparte (scripts\instalar-tarea-wyscout-elite.ps1)
rem  y lleva UNA MARCA POR LIGA Y MES: .cache\wyscout\elite-LIGA-AAAA-MM.txt.
rem  La liga que ya esta este mes no se vuelve a bajar; con las cinco hechas
rem  la tarea sale en seco. A mano: doble clic (o "--forzar" para todas).
rem
rem    - LaLiga: un lote sin el Athletic se da por bueno (--se-acepta-sin).
rem    - Serie A: el Frosinone ya no sale (wyscout-liga.mjs lo quita).
rem    - Champions: si falla NO cuenta como fallo de la tarea, y tras dos
rem      intentos fallidos en el mes se deja hasta el mes siguiente.
rem    - El Chrome del club se espera como mucho 10 min (RMCF_TURNO_MIN).
rem
rem  EL CODIGO DE SALIDA:
rem    0 publicado        3 nada que hacer o nada nuevo
rem    2 la sesion de Wyscout ha caducado
rem    4 fallo al subir   7 el Chrome del club estaba ocupado
rem    8 alguna liga (no la Champions) no ha bajado: se publica lo que hay
rem    9 hay commits locales que no son de datos: no se sube nada
rem
rem  El registro queda en .cache\wyscout\elite\registro\.
rem ===================================================================

cd /d "%~dp0.."

set "MARCAS=.cache\wyscout"
set "REGISTRO=.cache\wyscout\elite\registro"
if not exist "%REGISTRO%" mkdir "%REGISTRO%"

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "SELLO=%%i"
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM"') do set "MES=%%i"

set "LOG=%REGISTRO%\%SELLO%.log"
set "CARPETA=public/data/wys-elite"
set "CODIGO=1"
set "INCOMPLETO=0"
set "CADUCADA=0"
set "OCUPADO=0"
set "FORZAR=0"
if /I "%~1"=="--forzar" set "FORZAR=1"

rem  Diez minutos como mucho esperando el Chrome del club (chrome-turno.mjs).
set "RMCF_TURNO_MIN=10"

rem  La Champions con dos intentos fallidos este mes cuenta como hecha.
set "CHAMPIONS_INTENTOS=0"
if exist "%MARCAS%\elite-champions-%MES%.intentos" for /f %%n in ('type "%MARCAS%\elite-champions-%MES%.intentos" ^| %SystemRoot%\System32\find.exe /c /v ""') do set "CHAMPIONS_INTENTOS=%%n"

set "FALTAN=0"
for %%s in (laliga premier serie-a ligue-1) do (
  if not exist "%MARCAS%\elite-%%s-%MES%.txt" set "FALTAN=1"
)
if not exist "%MARCAS%\elite-champions-%MES%.txt" if %CHAMPIONS_INTENTOS% LSS 2 set "FALTAN=1"

if "%FALTAN%%FORZAR%"=="00" (
  echo La elite de %MES% ya esta. Nada que hacer.
  set "CODIGO=3"
  goto :fin
)

echo ================================================= >> "%LOG%"
echo Elite del mes %MES% - %DATE% %TIME% >> "%LOG%"
echo ================================================= >> "%LOG%"

rem  Una liga por llamada a :liga, con L_SLUG, L_NOMBRE y L_ARGS en el entorno
rem  (asi el "|" de "--pais=Europa|Europe" no se pierde en los argumentos).
rem  L_NOMBRE sin parentesis: va dentro de bloques "if (...)".
rem  L_OPCIONAL=1: si falla no cuenta como fallo de la tarea.

set "L_OPCIONAL=0"

set "L_SLUG=laliga"
set "L_NOMBRE=Primera - LaLiga"
set L_ARGS="--pais=Espa" "--competicion=La Liga" "--carpeta=public/data/wys-elite/laliga" "--se-acepta-sin=Athletic Club"
call :liga

set "L_SLUG=premier"
set "L_NOMBRE=Premier League"
set L_ARGS="--pais=Inglaterra" "--competicion=Premier League" "--competicion-buscador=England. Premier League" "--carpeta=public/data/wys-elite/premier"
call :liga

rem  Serie A: en el buscador hay varias (Brasil, Ecuador...), de ahi el
rem  --competicion-buscador.
set "L_SLUG=serie-a"
set "L_NOMBRE=Serie A"
set L_ARGS="--pais=Italia" "--competicion=Serie A" "--competicion-buscador=Italy. Serie A" "--carpeta=public/data/wys-elite/serie-a"
call :liga

rem  30/11/2026: tambien la Ligue 1 ("y la liga francesa").
set "L_SLUG=ligue-1"
set "L_NOMBRE=Ligue 1"
set L_ARGS="--pais=Francia" "--competicion=Ligue 1" "--competicion-buscador=France. Ligue 1" "--carpeta=public/data/wys-elite/ligue-1"
call :liga

rem  Champions: cuelga de la zona Europa, no de un pais; --pais prueba
rem  "Europa" y, si no sale, "Europe". Va la ultima y no bloquea nada.
if not exist "%MARCAS%\elite-champions-%MES%.txt" if %CHAMPIONS_INTENTOS% GEQ 2 if "%FORZAR%"=="0" (
  echo. >> "%LOG%"
  echo --- UEFA Champions League: dos intentos fallidos este mes, se deja para el que viene --- >> "%LOG%"
  goto :tras_champions
)
set "L_OPCIONAL=1"
set "L_SLUG=champions"
set "L_NOMBRE=UEFA Champions League"
set L_ARGS="--pais=Europa|Europe" "--competicion=UEFA Champions League" "--competicion-buscador=Europe. UEFA Champions League" "--carpeta=public/data/wys-elite/champions"
call :liga
:tras_champions

if "%CADUCADA%"=="1" (
  echo   RESUMEN: la sesion de Wyscout ha caducado; la elite queda para la proxima. >> "%LOG%"
  set "CODIGO=2"
  goto :limpieza
)

rem ------------------------------------------------------------------
rem  Publicar SOLO public/data/wys-elite
rem ------------------------------------------------------------------

echo. >> "%LOG%"
echo --- Publicando --- >> "%LOG%"

rem ==================================================================
rem  :publicar_datos  (25/12/2026)
rem  Los datos los sube scripts\git-publica.cjs: solo estos ficheros,
rem  encima de origin/main, sin arrastrar commits locales de codigo y sin
rem  empujar mientras Render compila (entonces queda en cola y lo sube el
rem  vigia). Salida 0 = subido, sin cambios o en cola; 4 = ha fallado.
rem  Si el ayudante no estuviera, se publica como antes (:publicar_datos_git).
rem ==================================================================
:publicar_datos
if not exist "scripts\git-publica.cjs" goto :publicar_datos_git

set "PUB_SALIDA=%REGISTRO%\git-publica-%SELLO%.txt"
call node scripts\git-publica.cjs --mensaje "Los datos de Wyscout: elite del mes %MES%" "%CARPETA%" > "%PUB_SALIDA%" 2>&1
set "PUB=%errorlevel%"
type "%PUB_SALIDA%" >> "%LOG%"
set "SINCAMBIOS=0"
findstr /c:"RESUMEN: sin cambios" /c:"RESUMEN: ning" "%PUB_SALIDA%" >NUL 2>&1 && set "SINCAMBIOS=1"
del "%PUB_SALIDA%" >NUL 2>&1

if not "%PUB%"=="0" (
  echo   RESUMEN: el publicador ^(git-publica^) ha fallado; queda en cola para el vigia. >> "%LOG%"
  set "CODIGO=4"
  goto :limpieza
)

if "%SINCAMBIOS%"=="1" (
  echo   RESUMEN: no habia nada nuevo que publicar. >> "%LOG%"
  set "CODIGO=3"
  if "%INCOMPLETO%"=="1" set "CODIGO=8"
  if "%OCUPADO%"=="1" set "CODIGO=7"
  goto :limpieza
)

goto :publicado

rem  Lo de antes, por si no esta el ayudante.
:publicar_datos_git

set "AJENOS=0"
for /f %%n in ('git log "@{u}..HEAD" "--format=%%s" 2^>NUL ^| findstr /v /b /c:"Los datos de Wyscout" ^| findstr /v /c:"lisis del partido: " ^| findstr /v /b /c:"ABP de cada jornada" ^| findstr /v /b /c:"El balon parado de las ligas" ^| %SystemRoot%\System32\find.exe /c /v ""') do set "AJENOS=%%n"

if not "%AJENOS%"=="0" (
  echo HAY COMMITS SIN SUBIR QUE NO SON DE DATOS: no se publica. Un "git push" a mano cuando se haya mirado. >> "%LOG%"
  echo   RESUMEN: hay commits locales que no son de datos; no se publica. >> "%LOG%"
  set "CODIGO=9"
  goto :limpieza
)

git add "%CARPETA%" >> "%LOG%" 2>&1

set "HAYCAMBIOS=0"
git diff --cached --quiet -- "%CARPETA%" || set "HAYCAMBIOS=1"

if "%HAYCAMBIOS%"=="1" (
  git commit -m "Los datos de Wyscout: elite del mes %MES% [skip render]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "%CARPETA%" >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo   RESUMEN: el commit ha fallado; no se publica. >> "%LOG%"
    set "CODIGO=4"
    goto :limpieza
  )
)

set "PENDIENTES=0"
for /f %%n in ('git rev-list --count "@{u}..HEAD" 2^>NUL') do set "PENDIENTES=%%n"

if "%PENDIENTES%"=="0" (
  echo   RESUMEN: no habia nada nuevo que publicar. >> "%LOG%"
  set "CODIGO=3"
  if "%INCOMPLETO%"=="1" set "CODIGO=8"
  if "%OCUPADO%"=="1" set "CODIGO=7"
  goto :limpieza
)

git pull --rebase --autostash >> "%LOG%" 2>&1
if errorlevel 1 (
  git rebase --abort >> "%LOG%" 2>&1
  echo   RESUMEN: no se ha podido traer lo de GitHub; queda sin publicar. >> "%LOG%"
  set "CODIGO=4"
  goto :limpieza
)
git push >> "%LOG%" 2>&1
rem  Otro proceso pudo subir algo justo entre el pull y el push: una vez mas.
if errorlevel 1 (
  git pull --rebase --autostash >> "%LOG%" 2>&1 && git push >> "%LOG%" 2>&1
)

if errorlevel 1 (
  echo   RESUMEN: el commit esta hecho pero el push ha fallado; queda sin publicar. >> "%LOG%"
  set "CODIGO=4"
  goto :limpieza
)

rem  :fin_publicar_datos
:publicado
echo   RESUMEN: elite del mes %MES% publicada o en cola. >> "%LOG%"
set "CODIGO=0"
if "%INCOMPLETO%"=="1" set "CODIGO=8"
if "%OCUPADO%"=="1" set "CODIGO=7"

:limpieza

findstr /b /c:"  RESUMEN:" "%LOG%" 2>NUL

powershell -NoProfile -Command ^
  "Get-ChildItem '%REGISTRO%\*.log' | Sort-Object Name -Descending | Select-Object -Skip 20 | Remove-Item -Force -ErrorAction SilentlyContinue; Get-ChildItem '%MARCAS%\elite-*' -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-120) } | Remove-Item -Force -ErrorAction SilentlyContinue"

:fin
endlocal & exit /b %CODIGO%

rem ------------------------------------------------------------------
rem  :liga  baja los jugadores de una liga (L_SLUG, L_NOMBRE, L_ARGS) si no
rem  esta hecha este mes. 0 = bien: deja la marca. 7 = Chrome ocupado: no se
rem  sigue con ninguna mas. 2 = sesion caducada: tampoco. Lo demas = fallo:
rem  se repite la proxima vez (la Champions apunta el intento).
rem ------------------------------------------------------------------
:liga
if "%CADUCADA%"=="1" goto :eof
if "%OCUPADO%"=="1" goto :eof
if "%FORZAR%"=="0" if exist "%MARCAS%\elite-%L_SLUG%-%MES%.txt" (
  echo. >> "%LOG%"
  echo --- %L_NOMBRE%: ya esta este mes, se salta --- >> "%LOG%"
  goto :eof
)
echo. >> "%LOG%"
echo --- %L_NOMBRE% --- >> "%LOG%"
call node scripts\wyscout-liga.mjs %L_ARGS% --solo-jugadores --desatendido >> "%LOG%" 2>&1
set "L_SALIDA=%errorlevel%"
if "%L_SALIDA%"=="0" (
  echo %DATE% %TIME% > "%MARCAS%\elite-%L_SLUG%-%MES%.txt"
  goto :eof
)
if "%L_SALIDA%"=="2" (
  set "CADUCADA=1"
  goto :eof
)
if "%L_SALIDA%"=="7" (
  echo   %L_NOMBRE%: el Chrome del club esta ocupado; se deja para la proxima. >> "%LOG%"
  set "OCUPADO=1"
  goto :eof
)
if "%L_OPCIONAL%"=="1" (
  echo   %L_NOMBRE%: no ha bajado ^(salida %L_SALIDA%^); no cuenta como fallo de la tarea. >> "%LOG%"
  echo %DATE% %TIME% salida %L_SALIDA% >> "%MARCAS%\elite-%L_SLUG%-%MES%.intentos"
  goto :eof
)
echo   %L_NOMBRE%: no ha bajado entera ^(salida %L_SALIDA%^); se repite la proxima vez. >> "%LOG%"
set "INCOMPLETO=1"
findstr /c:"HA CADUCADO" "%LOG%" >NUL 2>&1 && set "CADUCADA=1"
goto :eof

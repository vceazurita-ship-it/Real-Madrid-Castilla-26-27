@echo off
setlocal enabledelayedexpansion

rem ===================================================================
rem  EL BALON PARADO DE OTRAS LIGAS, CADA LUNES  (09/11/2026)
rem ===================================================================
rem
rem  Lo pidio el analista: que «Goles a balon parado de las ligas» se ponga
rem  al dia solo, todos los lunes a las 7:00. Es lo mismo que el doble clic
rem  de actualizar-abp-ligas.cmd pero SIN NADIE DELANTE: no pregunta, no
rem  hace pausas, deja registro y publica solo public/data/abp-ligas.json.
rem
rem    1. Primera RFEF Group 1 y Premier League («Team Stats» de Wyscout,
rem       solo equipos), con scripts\wyscout-liga.mjs --desatendido.
rem    2. Compacta las tres ligas: scripts\abp-ligas.cjs.
rem    3. Publica solo ese JSON (commit + push a main), con las mismas
rem       guardas que la tarea diaria de ABP.
rem
rem  Lo programa scripts\instalar-tarea-abp-ligas.ps1. A mano: doble clic.
rem
rem  EL CODIGO DE SALIDA:
rem    0 publicado     3 nada nuevo     2 la sesion de Wyscout ha caducado
rem    4 fallo al subir   8 alguna liga no bajo (se publica lo que hay)
rem    7 el Chrome del club estaba ocupado: se sigue en la proxima pasada
rem    9 hay commits locales que no son de datos: no se sube nada (solo si
rem      no esta scripts\git-publica.cjs, que publica sin ese bloqueo)
rem
rem  LIGA A LIGA (25/12/2026). Cada liga que baja entera deja su marca de la
rem  semana (hecho-AAAA-Snn-LIGA.txt en la carpeta del registro) y la
rem  siguiente pasada se la salta: el 21/12 se corto en la Serie A (12 de 20)
rem  y el lunes siguiente se volvia a empezar por la primera. La tarea se
rem  repite el lunes cada 3 h; con todas las ligas hechas sale en seco (3).
rem  El Chrome se espera como mucho 10 min (RMCF_TURNO_MIN): si sigue
rem  ocupado, salida 7 y se sigue en la proxima pasada.
rem  Con "--forzar" se bajan todas aunque esten hechas esta semana.
rem
rem  El registro queda en .cache\wyscout\abp-ligas\registro\.
rem ===================================================================

cd /d "%~dp0.."

set "REGISTRO=.cache\wyscout\abp-ligas\registro"
if not exist "%REGISTRO%" mkdir "%REGISTRO%"

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "SELLO=%%i"
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set "HOY=%%i"
rem  La semana ISO, como wyscout-semanal.cmd: las marcas de cada liga son de la semana.
for /f %%i in ('powershell -NoProfile -Command "$c=(Get-Culture).Calendar; '{0}-S{1:00}' -f (Get-Date).Year, $c.GetWeekOfYear((Get-Date),[System.Globalization.CalendarWeekRule]::FirstFourDayWeek,[System.DayOfWeek]::Monday)"') do set "SEMANA=%%i"

set "LOG=%REGISTRO%\%SELLO%.log"
set "FICHERO=public/data/abp-ligas.json"
set "FICHERO2=public/data/ligas-comparativa.json"
set "CODIGO=1"
set "INCOMPLETO=0"
set "CADUCADA=0"
set "OCUPADO=0"
set "BAJADAS=0"
set "FORZAR=0"
if /I "%~1"=="--forzar" set "FORZAR=1"

rem  Diez minutos como mucho esperando el Chrome del club (chrome-turno.mjs).
set "RMCF_TURNO_MIN=10"

rem  Todas hechas esta semana? Entonces nada que hacer.
set "FALTAN=0"
for %%s in (primera-rfef-g1 premier-league laliga segunda serie-a bundesliga ligue-1 champions) do (
  if not exist "%REGISTRO%\hecho-%SEMANA%-%%s.txt" set "FALTAN=1"
)
if "%FALTAN%%FORZAR%"=="00" (
  echo Todas las ligas estan hechas esta semana ^(%SEMANA%^). Nada que hacer.
  set "CODIGO=3"
  goto :fin
)

echo ================================================= >> "%LOG%"
echo Balon parado de las ligas · %DATE% %TIME% >> "%LOG%"
echo ================================================= >> "%LOG%"

rem  Una liga por llamada a :liga, con L_SLUG, L_NOMBRE y L_ARGS en el entorno
rem  (asi el "|" de "--pais=Europa|Europe" no se pierde en los argumentos).

set "L_SLUG=primera-rfef-g1"
set "L_NOMBRE=Primera RFEF, Group 1"
set L_ARGS=--grupo="Group 1" --solo-equipos --carpeta=public/data/wys-ligas/primera-rfef-g1
call :liga

set "L_SLUG=premier-league"
set "L_NOMBRE=Premier League"
set L_ARGS=--pais=Inglaterra --competicion="Premier League" --solo-equipos --carpeta=public/data/wys-ligas/premier-league
call :liga

rem  23/11/2026: COMPARATIVA DE LIGAS (/comparativa-ligas). Las cinco grandes
rem  que faltan y Segunda, solo equipos. Unos 35 min cada una: van despues de
rem  lo de ABP para no retrasarlo.
set "L_SLUG=laliga"
set "L_NOMBRE=La Liga"
set L_ARGS="--pais=Espa" "--competicion=La Liga" --solo-equipos "--carpeta=public/data/wys-ligas/laliga"
call :liga

set "L_SLUG=segunda"
set "L_NOMBRE=Segunda"
set L_ARGS="--pais=Espa" "--competicion=Segunda" --solo-equipos "--carpeta=public/data/wys-ligas/segunda"
call :liga

set "L_SLUG=serie-a"
set "L_NOMBRE=Serie A"
set L_ARGS="--pais=Italia" "--competicion=Serie A" --solo-equipos "--carpeta=public/data/wys-ligas/serie-a"
call :liga

set "L_SLUG=bundesliga"
set "L_NOMBRE=Bundesliga"
set L_ARGS="--pais=Alemania" "--competicion=Bundesliga" --solo-equipos "--carpeta=public/data/wys-ligas/bundesliga"
call :liga

set "L_SLUG=ligue-1"
set "L_NOMBRE=Ligue 1"
set L_ARGS="--pais=Francia" "--competicion=Ligue 1" --solo-equipos "--carpeta=public/data/wys-ligas/ligue-1"
call :liga

rem  29/11/2026: LA CHAMPIONS (el analista: "anade la Serie A y la Champions
rem  y sus equipos"). Cuelga de la zona Europa, no de un pais, y se prueba
rem  "Europa" y luego "Europe". El informe de cada club trae tambien su liga y
rem  su copa: ligas-comparativa.cjs y abp-ligas.cjs se quedan solo con la
rem  Champions. La Serie A ya va arriba (y ahora tambien entra en el ABP).
set "L_SLUG=champions"
set "L_NOMBRE=UEFA Champions League"
set L_ARGS="--pais=Europa|Europe" "--competicion=UEFA Champions League" --solo-equipos "--carpeta=public/data/wys-ligas/champions"
call :liga

if "%CADUCADA%"=="1" (
  echo   RESUMEN: la sesion de Wyscout ha caducado; no se ha bajado nada. >> "%LOG%"
  set "CODIGO=2"
  goto :limpieza
)

if "%OCUPADO%%BAJADAS%"=="10" (
  echo   RESUMEN: el Chrome del club estaba ocupado; se sigue en la proxima pasada. >> "%LOG%"
  set "CODIGO=7"
  goto :limpieza
)

echo. >> "%LOG%"
echo --- Compactando las ligas --- >> "%LOG%"
call node scripts\abp-ligas.cjs >> "%LOG%" 2>&1
call node scripts\ligas-comparativa.cjs >> "%LOG%" 2>&1

rem ------------------------------------------------------------------
rem  Publicar SOLO el JSON (mismas guardas que abp-acciones-diario.cmd)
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
call node scripts\git-publica.cjs --mensaje "El balon parado de las ligas (Wyscout, %HOY%)" "%FICHERO%" "%FICHERO2%" > "%PUB_SALIDA%" 2>&1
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

git add "%FICHERO%" "%FICHERO2%" >> "%LOG%" 2>&1

set "HAYCAMBIOS=0"
git diff --cached --quiet -- "%FICHERO%" "%FICHERO2%" || set "HAYCAMBIOS=1"

if "%HAYCAMBIOS%"=="1" (
  git commit -m "El balon parado de las ligas (Wyscout, %HOY%) [skip render]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "%FICHERO%" "%FICHERO2%" >> "%LOG%" 2>&1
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
git push >> "%LOG%" 2>&1

if errorlevel 1 (
  echo   RESUMEN: el commit esta hecho pero el push ha fallado; queda sin publicar. >> "%LOG%"
  set "CODIGO=4"
  goto :limpieza
)

rem  :fin_publicar_datos
:publicado
echo   RESUMEN: balon parado de las ligas publicado o en cola (%HOY%). >> "%LOG%"
set "CODIGO=0"
if "%INCOMPLETO%"=="1" set "CODIGO=8"
if "%OCUPADO%"=="1" set "CODIGO=7"

:limpieza

findstr /b /c:"  RESUMEN:" "%LOG%" 2>NUL

powershell -NoProfile -Command ^
  "Get-ChildItem '%REGISTRO%\*.log' | Sort-Object Name -Descending | Select-Object -Skip 20 | Remove-Item -Force -ErrorAction SilentlyContinue; Get-ChildItem '%REGISTRO%\hecho-*.txt' | Sort-Object Name -Descending | Select-Object -Skip 40 | Remove-Item -Force -ErrorAction SilentlyContinue"

:fin
endlocal & exit /b %CODIGO%

rem ------------------------------------------------------------------
rem  :liga  baja una liga (L_SLUG, L_NOMBRE, L_ARGS) si no esta hecha esta
rem  semana. 0 = entera: deja la marca. 7 = Chrome ocupado: no se sigue con
rem  ninguna mas en esta pasada. Lo demas = a medias: se repite la proxima.
rem ------------------------------------------------------------------
:liga
if "%CADUCADA%"=="1" goto :eof
if "%OCUPADO%"=="1" goto :eof
if "%FORZAR%"=="0" if exist "%REGISTRO%\hecho-%SEMANA%-%L_SLUG%.txt" (
  echo. >> "%LOG%"
  echo --- %L_NOMBRE%: ya esta esta semana, se salta --- >> "%LOG%"
  goto :eof
)
echo. >> "%LOG%"
echo --- %L_NOMBRE% --- >> "%LOG%"
call node scripts\wyscout-liga.mjs %L_ARGS% --desatendido >> "%LOG%" 2>&1
set "L_SALIDA=%errorlevel%"
if "%L_SALIDA%"=="0" (
  echo %DATE% %TIME% > "%REGISTRO%\hecho-%SEMANA%-%L_SLUG%.txt"
  set "BAJADAS=1"
  goto :eof
)
if "%L_SALIDA%"=="2" (
  set "CADUCADA=1"
  goto :eof
)
if "%L_SALIDA%"=="7" (
  echo   %L_NOMBRE%: el Chrome del club esta ocupado; se deja para la proxima pasada. >> "%LOG%"
  set "OCUPADO=1"
  goto :eof
)
rem  Cualquier otra salida es liga a medias. Antes ponia "if not errorlevel 8"
rem  y se escapaba justo el 8, el de INCOMPLETO.
set "INCOMPLETO=1"
set "BAJADAS=1"
findstr /c:"HA CADUCADO" "%LOG%" >NUL 2>&1 && set "CADUCADA=1"
goto :eof

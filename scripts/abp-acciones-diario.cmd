@echo off
setlocal enabledelayedexpansion

rem ===================================================================
rem  LO MEJOR A BALON PARADO DE CADA JORNADA, CADA MANANA  (25/10/2026)
rem ===================================================================
rem
rem  Lo lanza cada dia la tarea "RMCF Castilla - ABP de cada jornada"
rem  (scripts\instalar-tarea-abp-acciones.ps1). A mano, doble clic.
rem
rem    1. Baja de Wyscout los partidos nuevos de Primera RFEF (los dos
rem       grupos), LaLiga, Segunda, Premier, Champions, Serie A,
rem       Bundesliga y Ligue 1:
rem       scripts\wyscout-abp-acciones.mjs (mismo Chrome, perfil y cuenta que
rem       la descarga de los martes).
rem    1b. Busca el resumen oficial en YouTube de los partidos nuevos:
rem       scripts\abp-videos-youtube.mjs (sin API ni cuota; si YouTube corta,
rem       sigue en la siguiente pasada y no para nada).
rem    2. Compacta: scripts\abp-acciones.cjs -> public/data/abp-acciones.json
rem    3. Publica SOLO ese fichero (commit + push a main).
rem
rem  EL CODIGO DE SALIDA (como wyscout-semanal.cmd):
rem    0 publicado        3 nada nuevo           2 la sesion ha caducado
rem    1 fallo al bajar   4 fallo al subir       7 Chrome ocupado o colgado
rem    8 incompleto: se publica lo que bajo y el dia NO queda hecho
rem    9 hay commits locales que no son de datos: no se sube nada
rem
rem  Con "--forzar" se hace aunque hoy ya este hecho.
rem
rem  25/12/2026 (revision de los procesos automaticos):
rem    - El Chrome se espera como mucho 10 min (RMCF_TURNO_MIN); si sigue
rem      ocupado sale con el 7 y esa pasada no cuenta para el tope.
rem    - Tope de 3 pasadas al dia (pasadas-AAAA-MM-DD.txt): a la tercera el
rem      dia se da por hecho aunque algo siga fallando.
rem    - Un partido que falla dos veces queda "saltado" en
rem      .cache\wyscout\abp-acciones\_estado.json y no hace INCOMPLETO.
rem    - Si la pasada se corta, la siguiente empieza por la competicion que
rem      se quedo a medias (tambien en _estado.json).
rem    - Publica con scripts\git-publica.cjs: ya no se para (9) por commits
rem      de codigo sin subir, y con Render compilando queda en cola (0).
rem  El registro queda en .cache\wyscout\abp-acciones\registro\.
rem ===================================================================

cd /d "%~dp0.."

set "REGISTRO=.cache\wyscout\abp-acciones\registro"
if not exist "%REGISTRO%" mkdir "%REGISTRO%"

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "SELLO=%%i"
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set "HOY=%%i"

set "LOG=%REGISTRO%\%SELLO%.log"
set "HECHO=%REGISTRO%\hecho-%HOY%.txt"
set "FICHERO=public/data/abp-acciones.json"
set "TODAS=public/data/abp-acciones-todas.json"
rem  19/12/2026: los goles a balon parado de /abp-goles (categoria, Segunda, cinco grandes y Champions).
set "GOLES=public/data/abp-goles.json"
set "ENLACES=lib/video-partido/enlaces.json"
set "PASADAS=%REGISTRO%\pasadas-%HOY%.txt"
set "CODIGO=1"
set "INCOMPLETO=0"

rem  Diez minutos como mucho esperando el Chrome del club (chrome-turno.mjs).
set "RMCF_TURNO_MIN=10"

if /I "%~1"=="--forzar" goto :adelante

if exist "%HECHO%" (
  echo Ya se hizo hoy ^(%HOY%^). Nada que hacer.
  set "CODIGO=3"
  goto :limpieza
)

rem  Tope de 3 pasadas al dia: las que llegaron a bajar algo (no las de Chrome ocupado).
set "N_PASADAS=0"
if exist "%PASADAS%" for /f %%n in ('type "%PASADAS%" ^| %SystemRoot%\System32\find.exe /c /v ""') do set "N_PASADAS=%%n"
if %N_PASADAS% GEQ 3 (
  echo Tope de 3 pasadas hoy ^(%HOY%^): el dia se da por hecho. >> "%LOG%"
  echo Tope de 3 pasadas hoy: el dia se da por hecho.
  echo %DATE% %TIME% · tope de 3 pasadas > "%HECHO%"
  set "CODIGO=3"
  goto :limpieza
)

:adelante

echo ================================================= >> "%LOG%"
echo ABP de cada jornada · %DATE% %TIME% >> "%LOG%"
echo ================================================= >> "%LOG%"

rem ------------------------------------------------------------------
rem  1. Bajar lo nuevo
rem ------------------------------------------------------------------

call node scripts\wyscout-abp-acciones.mjs --desatendido >> "%LOG%" 2>&1
set "SALIDA=%errorlevel%"

if "%SALIDA%"=="2" (
  echo LA SESION DE WYSCOUT HA CADUCADO y la cuenta guardada no entra. >> "%LOG%"
  echo   Guarda otra vez la cuenta con doble clic en scripts\guardar-clave-wys.cmd. >> "%LOG%"
  echo LA SESION DE WYSCOUT HA CADUCADO. Guarda la cuenta con scripts\guardar-clave-wys.cmd.
  set "CODIGO=2"
  goto :limpieza
)

if "%SALIDA%"=="7" (
  echo CHROME OCUPADO O COLGADO: no se ha bajado nada. Se reintenta y no cuenta para el tope. >> "%LOG%"
  set "CODIGO=7"
  goto :limpieza
)

rem  Esta pasada si cuenta para el tope de 3 al dia.
echo %TIME% salida %SALIDA% >> "%PASADAS%"

if "%SALIDA%"=="8" (
  echo INCOMPLETO: algun partido o competicion no bajo. Se publica lo que hay. >> "%LOG%"
  set "INCOMPLETO=1"
  set "SALIDA=0"
)

rem  3 = nada nuevo en Wyscout: se compacta igual (no cuesta nada) y se mira si hay algo que subir.
if "%SALIDA%"=="3" set "SALIDA=0"

if not "%SALIDA%"=="0" (
  echo FALLO en la descarga ^(codigo %SALIDA%^). Se reintenta en la siguiente pasada. >> "%LOG%"
  set "CODIGO=1"
  goto :limpieza
)

rem ------------------------------------------------------------------
rem  1b. El resumen de YouTube de cada partido (no para nada si falla)
rem ------------------------------------------------------------------

echo. >> "%LOG%"
call node scripts\abp-videos-youtube.mjs >> "%LOG%" 2>&1
if errorlevel 4 echo Los videos de YouTube no han terminado: siguen en la siguiente pasada. >> "%LOG%"

rem ------------------------------------------------------------------
rem  2. Compactar
rem ------------------------------------------------------------------

echo. >> "%LOG%"
call node scripts\abp-acciones.cjs >> "%LOG%" 2>&1

rem  2b. Los videos de cada partido nuestro (Hudl, grabacion tactica y
rem      resumen de la RFEF) para Video Analisis de Partidos (31/10/2026).
echo. >> "%LOG%"
call node scripts\video-partido-enlaces.mjs >> "%LOG%" 2>&1

rem  26/12/2026: cada gol de /abp-goles casado con su gol en Opta (opta:abp-goles,
rem  Supabase, no el repo). Si Opta no esta, se sigue: la pantalla usa el ultimo.
echo --- Goles en Opta --- >> "%LOG%"
call node scripts\abp-goles-opta.mjs >> "%LOG%" 2>&1

rem ------------------------------------------------------------------
rem  3. Publicar SOLO el JSON
rem ------------------------------------------------------------------
rem  Nunca codigo ni otros datos: el commit lleva la ruta detras, asi que
rem  aunque hubiera otra cosa preparada con "git add", aqui solo entra esto.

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
call node scripts\git-publica.cjs --mensaje "ABP de cada jornada: lo mejor a balon parado (Wyscout, %HOY%)" "%FICHERO%" "%TODAS%" "%GOLES%" "%ENLACES%" > "%PUB_SALIDA%" 2>&1
set "PUB=%errorlevel%"
type "%PUB_SALIDA%" >> "%LOG%"
set "SINCAMBIOS=0"
findstr /c:"RESUMEN: sin cambios" /c:"RESUMEN: ning" "%PUB_SALIDA%" >NUL 2>&1 && set "SINCAMBIOS=1"
del "%PUB_SALIDA%" >NUL 2>&1

if not "%PUB%"=="0" (
  echo EL PUBLICADOR HA FALLADO ^(git-publica, salida %PUB%^): queda en cola para el vigia. >> "%LOG%"
  echo El publicador ha fallado: queda en cola.
  set "CODIGO=4"
  goto :limpieza
)

if "%SINCAMBIOS%"=="1" (
  echo No habia nada nuevo que publicar. >> "%LOG%"
  echo No habia nada nuevo que publicar.
  if "%INCOMPLETO%"=="0" echo %DATE% %TIME% · sin cambios > "%HECHO%"
  set "CODIGO=3"
  if "%INCOMPLETO%"=="1" set "CODIGO=8"
  goto :limpieza
)

goto :publicado

rem  Lo de antes, por si no esta el ayudante.
:publicar_datos_git

rem  Si hay commits locales sin subir que no son de datos, no se sube nada:
rem  publicar el trabajo de otro no lo decide esta tarea.
set "AJENOS=0"
for /f %%n in ('git log "@{u}..HEAD" "--format=%%s" 2^>NUL ^| findstr /v /b /c:"Los datos de Wyscout" ^| findstr /v /c:"lisis del partido: " ^| findstr /v /b /c:"ABP de cada jornada" ^| %SystemRoot%\System32\find.exe /c /v ""') do set "AJENOS=%%n"

if not "%AJENOS%"=="0" (
  echo HAY COMMITS SIN SUBIR QUE NO SON DE DATOS: no se publica. Un "git push" a mano cuando se haya mirado. >> "%LOG%"
  echo Hay commits locales que no son de datos: no se publica.
  set "CODIGO=9"
  goto :limpieza
)

git add "%FICHERO%" "%TODAS%" "%GOLES%" "%ENLACES%" >> "%LOG%" 2>&1

set "HAYCAMBIOS=0"
git diff --cached --quiet -- "%FICHERO%" "%TODAS%" "%GOLES%" "%ENLACES%" || set "HAYCAMBIOS=1"

if "%HAYCAMBIOS%"=="1" (
  git commit -m "ABP de cada jornada: lo mejor a balon parado (Wyscout, %HOY%) [skip render]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "%FICHERO%" "%TODAS%" "%GOLES%" "%ENLACES%" >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo EL COMMIT HA FALLADO: no se publica. >> "%LOG%"
    set "CODIGO=4"
    goto :limpieza
  )
)

set "PENDIENTES=0"
for /f %%n in ('git rev-list --count "@{u}..HEAD" 2^>NUL') do set "PENDIENTES=%%n"

if "%PENDIENTES%"=="0" (
  echo No habia nada nuevo que publicar. >> "%LOG%"
  echo No habia nada nuevo que publicar.
  if "%INCOMPLETO%"=="0" echo %DATE% %TIME% · sin cambios > "%HECHO%"
  set "CODIGO=3"
  if "%INCOMPLETO%"=="1" set "CODIGO=8"
  goto :limpieza
)

rem  Si main ha avanzado en GitHub, se trae antes (solo datos nuestros encima).
git pull --rebase --autostash >> "%LOG%" 2>&1
git push >> "%LOG%" 2>&1

if errorlevel 1 (
  echo EL COMMIT ESTA HECHO PERO EL PUSH HA FALLADO: queda sin publicar. Con red, "git push". >> "%LOG%"
  echo El push ha fallado: queda en local, sin publicar.
  set "CODIGO=4"
  goto :limpieza
)

rem  :fin_publicar_datos
:publicado
echo Publicado ^(o en cola si Render compila^) · %DATE% %TIME% >> "%LOG%"
echo Publicado.

set "CODIGO=0"
if "%INCOMPLETO%"=="1" (
  set "CODIGO=8"
) else (
  echo %DATE% %TIME% > "%HECHO%"
)

:limpieza

findstr /b /c:"  RESUMEN:" "%LOG%" 2>NUL

powershell -NoProfile -Command ^
  "Get-ChildItem '%REGISTRO%\*.log' | Sort-Object Name -Descending | Select-Object -Skip 30 | Remove-Item -Force -ErrorAction SilentlyContinue; Get-ChildItem '%REGISTRO%\hecho-*.txt' | Sort-Object Name -Descending | Select-Object -Skip 10 | Remove-Item -Force -ErrorAction SilentlyContinue; Get-ChildItem '%REGISTRO%\pasadas-*.txt' | Sort-Object Name -Descending | Select-Object -Skip 10 | Remove-Item -Force -ErrorAction SilentlyContinue"

endlocal & exit /b %CODIGO%

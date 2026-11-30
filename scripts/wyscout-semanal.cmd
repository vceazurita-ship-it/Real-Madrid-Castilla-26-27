@echo off
setlocal enabledelayedexpansion

rem ===================================================================
rem  LOS DATOS DE WYSCOUT, SOLOS Y SIN NADIE DELANTE
rem ===================================================================
rem
rem  Esto es lo que lanza el Programador de tareas una vez por semana. Hace lo
rem  mismo que `actualizar-wys.cmd` pero sin preguntar nada:
rem
rem    1. Baja la ficha de los veinte equipos del grupo (el Castilla incluido).
rem    2. Baja los jugadores de toda la categoria (los nuestros incluidos).
rem    3. Relee la carpeta y escribe public/data/analisis.json.
rem    4. Toma la foto de la jornada (la resta entre dos fotos es la jornada).
rem    5. PUBLICA: commit de los datos y push. Vercel hace el resto.
rem
rem  Lo programa `scripts\instalar-tarea-wyscout.ps1` y lo lanza tambien el
rem  vigia (`scripts\vigia.cjs`) cuando alguien pulsa «Traer lo nuevo de
rem  Wyscout» en Ajustes. A mano, mejor `actualizar-wys.cmd`, que ensena lo
rem  que hace y pregunta antes de publicar.
rem
rem  EL CODIGO DE SALIDA DICE COMO HA IDO (lo lee el vigia):
rem    0 publicado        3 no habia nada nuevo     2 la sesion ha caducado
rem    1 fallo al bajar   5 fallo al releer         4 fallo al subir (push)
rem    6 otra cuenta      7 Chrome colgado u ocupado
rem    8 incompleto: se publica lo que bajo, pero faltan equipos o jugadores
rem      y la semana NO queda hecha (la siguiente pasada lo vuelve a intentar)
rem    9 hay commits locales que no son de datos: no se sube nada
rem
rem  LO UNICO QUE NO PUEDE HACER SOLO
rem
rem  Entrar en Wyscout. La sesion vive en un perfil de Chrome aparte y dura
rem  semanas, pero el dia que caduca no hay quien escriba la contrasena: la
rem  pasada se sale en seco, lo deja escrito en el registro y NO marca la
rem  semana como hecha, asi que la repeticion de dentro de dos horas lo vuelve
rem  a intentar. Para arreglarlo basta con abrir `actualizar-wys.cmd` a mano
rem  una vez y entrar en la ventana que sale.
rem
rem  El registro queda en `.cache\wyscout\`, un fichero por pasada.
rem
rem  SOLO LO NUEVO (04/11/2026)
rem
rem  Ya no se bajan los veinte equipos y los tres lotes cada vez: la descarga
rem  va con --incremental y `scripts\wyscout-al-dia.cjs` dice que equipos
rem  tienen un partido que falta (aplazados incluidos) y que lotes de jugadores
rem  tienen algun equipo que ha jugado desde la ultima vez. Cada paso se apunta
rem  en `.cache\wyscout\punto-de-control.json`; si la pasada se corta, la
rem  siguiente parte de ahi. Para bajarlo todo: RMCF_COMPLETO=1 en el entorno
rem  (el boton "Bajar todo desde cero" de Ajustes) o "--forzar --completo".
rem ===================================================================

rem La raiz del proyecto es la carpeta de arriba, venga de donde venga la
rem llamada: el Programador de tareas arranca en System32 si no se le dice.
cd /d "%~dp0.."

set "REGISTRO=.cache\wyscout"
if not exist "%REGISTRO%" mkdir "%REGISTRO%"

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "SELLO=%%i"

rem La semana ISO, para no repetir el trabajo dentro de la misma jornada.
for /f %%i in ('powershell -NoProfile -Command "$c=(Get-Culture).Calendar; '{0}-S{1:00}' -f (Get-Date).Year, $c.GetWeekOfYear((Get-Date),[System.Globalization.CalendarWeekRule]::FirstFourDayWeek,[System.DayOfWeek]::Monday)"') do set "SEMANA=%%i"

set "LOG=%REGISTRO%\%SELLO%.log"
set "CODIGO=1"
set "INCOMPLETO=0"
set "HECHO=%REGISTRO%\hecho-%SEMANA%.txt"
set "EMPEZADA=0"

rem  Solo lo nuevo, salvo que se pida todo.
set "MODO=--incremental"
if "%RMCF_COMPLETO%"=="1" set "MODO="
if /I "%~2"=="--completo" (
  set "MODO="
  set "RMCF_COMPLETO=1"
)

rem ------------------------------------------------------------------
rem  Ya se hizo esta semana?
rem ------------------------------------------------------------------
rem  La tarea se repite durante el dia para recuperar una pasada perdida —el
rem  portatil apagado, la sesion caducada, la wifi del club—, asi que lo
rem  primero es no bajarse la liga dos veces. Con "--forzar" se hace igual:
rem  es lo que se quiere despues de un partido entre semana.

if /I "%~1"=="--forzar" goto :adelante

if exist "%HECHO%" (
  echo Ya se actualizo esta semana ^(%SEMANA%^). Nada que hacer.
  echo Ya se actualizo esta semana ^(%SEMANA%^) · %DATE% %TIME% >> "%LOG%"
  set "CODIGO=3"
  goto :limpieza
)

:adelante

set "EMPEZADA=1"

echo ================================================= >> "%LOG%"
echo Datos de Wyscout · %DATE% %TIME% >> "%LOG%"
echo ================================================= >> "%LOG%"

rem ------------------------------------------------------------------
rem  Solo una parte? (04/10/2026)
rem ------------------------------------------------------------------
rem  Desde Ajustes se puede pedir "repetir solo lo que fallo". Esto es una
rem  cadena (bajar, releer, foto, publicar), asi que el vigia dice desde
rem  donde con RMCF_DESDE (los numeros de lib\progreso.ts: 2 releer, 3 foto,
rem  4 publicar) y se salta lo de antes, que ya esta bajado. Sin ella, todo.
if not defined RMCF_DESDE set "RMCF_DESDE=0"
if %RMCF_DESDE% GEQ 2 (
  echo. >> "%LOG%"
  echo La descarga, de la pasada anterior: se sigue desde la etapa %RMCF_DESDE%. >> "%LOG%"
)
if %RMCF_DESDE% GEQ 4 goto :publicar
if %RMCF_DESDE% GEQ 3 goto :foto
if %RMCF_DESDE% GEQ 2 goto :releer

rem ------------------------------------------------------------------
rem  1 y 2. Los equipos y los jugadores
rem ------------------------------------------------------------------

echo. >> "%LOG%"
echo --- Descarga --- >> "%LOG%"

if defined MODO (echo Solo lo nuevo desde la ultima vez. >> "%LOG%") else (echo Pasada completa, desde cero. >> "%LOG%")

call node scripts\wyscout-liga.mjs --desatendido %MODO% >> "%LOG%" 2>&1

set "SALIDA=%errorlevel%"

if "%SALIDA%"=="2" (
  echo. >> "%LOG%"
  echo LA SESION DE WYSCOUT HA CADUCADO y la cuenta guardada no entra. >> "%LOG%"
  echo   Guarda otra vez la cuenta con doble clic en scripts\guardar-clave-wys.cmd >> "%LOG%"
  echo   y la tarea vuelve sola la proxima vez. >> "%LOG%"
  echo LA SESION DE WYSCOUT HA CADUCADO. Guarda la cuenta con scripts\guardar-clave-wys.cmd.
  set "CODIGO=2"
  goto :limpieza
)

if "%SALIDA%"=="7" (
  echo. >> "%LOG%"
  echo CHROME NO RESPONDE: la pestana de Wyscout se colgo incluso tras reiniciarlo. No se ha bajado nada. >> "%LOG%"
  echo CHROME NO RESPONDE. Se reintentara.
  set "CODIGO=7"
  goto :limpieza
)

if "%SALIDA%"=="6" (
  echo. >> "%LOG%"
  echo WYSCOUT ESTA CON OTRA CUENTA, SIN EL LAYOUT ALL: no se ha bajado nada. >> "%LOG%"
  echo   Hay que entrar con la cuenta del Castilla: scripts\actualizar-wys.cmd >> "%LOG%"
  echo   ^(cerrar sesion en la ventana de Wyscout y entrar con la buena^). >> "%LOG%"
  echo WYSCOUT ESTA CON OTRA CUENTA ^(sin layout ALL^). Entra con la del Castilla.
  set "CODIGO=6"
  goto :limpieza
)

rem  8: ha bajado una parte (09/10/2026). Se sigue y se publica lo que haya,
rem  pero sin dar la semana por hecha: antes salia 0 con 1 de 20 equipos.
if "%SALIDA%"=="8" (
  echo. >> "%LOG%"
  echo INCOMPLETO: faltan equipos o jugadores ^(mira la linea INCOMPLETO de arriba^). Se publica lo bajado. >> "%LOG%"
  set "INCOMPLETO=1"
  set "SALIDA=0"
)

if not "%SALIDA%"=="0" (
  echo. >> "%LOG%"
  echo FALLO en la descarga ^(codigo %SALIDA%^). Se reintenta en la siguiente pasada. >> "%LOG%"
  echo Fallo en la descarga. Se reintentara.
  set "CODIGO=1"
  goto :limpieza
)

rem ------------------------------------------------------------------
rem  3. El indice
rem ------------------------------------------------------------------
rem  public/ lo sirve el CDN pero la funcion de Vercel no tiene esa carpeta en
rem  su disco: sin este fichero la pantalla de DATA sale vacia desplegada.

:releer
echo. >> "%LOG%"
echo --- Releyendo la carpeta --- >> "%LOG%"

call node scripts\wyscout-al-dia.cjs --paso=releer >> "%LOG%" 2>&1

rem  --estricto: si no se puede montar el indice, sale con 1. Sin el, avisa y
rem  sale con 0 (para no tumbar la compilacion de Vercel), y aqui se publicaban
rem  los .xlsx nuevos con el analisis.json viejo diciendo "Publicado".
call node scripts\data-analisis-indice.cjs --estricto >> "%LOG%" 2>&1

if errorlevel 1 (
  echo. >> "%LOG%"
  echo FALLO al releer la carpeta. Los .xlsx estan bajados pero NO se publica. >> "%LOG%"
  echo Fallo al releer la carpeta. No se publica.
  set "CODIGO=5"
  goto :limpieza
)

rem ------------------------------------------------------------------
rem  4. La foto de la jornada
rem ------------------------------------------------------------------
rem  La descarga individual es acumulada; restando dos fotos sale lo que
rem  paso en medio. Si falla no se para nada: se puede tomar otro dia.

:foto
echo. >> "%LOG%"
echo --- Foto de la jornada --- >> "%LOG%"

call node scripts\wyscout-al-dia.cjs --paso=foto >> "%LOG%" 2>&1

call node scripts\wyscout-instantanea.cjs >> "%LOG%" 2>&1

if errorlevel 1 echo No se ha podido guardar la foto; los datos siguen bien. >> "%LOG%"

rem ------------------------------------------------------------------
rem  5. Publicar
rem ------------------------------------------------------------------
rem  Solo los datos. Nunca codigo: si alguien esta a media faena con un
rem  componente abierto, esta tarea no se lo lleva por delante. Por eso el
rem  commit lleva las rutas detras: aunque hubiera otra cosa preparada con
rem  "git add", en este commit solo entran los datos.

:publicar
echo. >> "%LOG%"
echo --- Publicando --- >> "%LOG%"

call node scripts\wyscout-al-dia.cjs --paso=publicar >> "%LOG%" 2>&1

rem  LA ELITE, UNA VEZ AL MES (05/11/2026): los jugadores de Primera y de la
rem  Premier para el «Area de mejora» de la ficha individual. Si falla, se
rem  reintenta la semana siguiente; no tumba la publicacion de la semana.
set "MES="
for /f %%m in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM"') do set "MES=%%m"
if defined MES if not exist ".cache\wyscout\elite-%MES%.txt" (
  echo. >> "%LOG%"
  echo --- Elite del mes ^(Primera y Premier^) --- >> "%LOG%"
  set "ELITE_OK=1"
  call node scripts\wyscout-liga.mjs "--pais=Espa" "--competicion=La Liga" "--carpeta=public/data/wys-elite/laliga" --solo-jugadores --desatendido >> "%LOG%" 2>&1
  if errorlevel 1 set "ELITE_OK=0"
  call node scripts\wyscout-liga.mjs "--pais=Inglaterra" "--competicion=Premier League" "--competicion-buscador=England. Premier League" "--carpeta=public/data/wys-elite/premier" --solo-jugadores --desatendido >> "%LOG%" 2>&1
  if errorlevel 1 set "ELITE_OK=0"
  if "!ELITE_OK!"=="1" echo %DATE% %TIME% > ".cache\wyscout\elite-%MES%.txt"
)

rem  29/11/2026 (el analista: "anade la Serie A y la Champions y sus equipos y
rem  jugadores"): las dos con su PROPIA marca (elite-serie-a-champions-AAAA-MM)
rem  para que entren ya este mes aunque Primera y Premier esten hechas.
rem  Serie A: en el buscador hay varias (Brasil, Ecuador...), de ahi el
rem  --competicion-buscador. Champions: cuelga de la zona Europa, no de un pais;
rem  --pais prueba "Europa" y, si no sale, "Europe". Sin probar contra Wyscout
rem  a 29/11: si el nombre no casa, el registro dice "No se abre ..." y basta
rem  con corregir el argumento.
if defined MES if not exist ".cache\wyscout\elite-serie-a-champions-%MES%.txt" (
  echo. >> "%LOG%"
  echo --- Elite del mes ^(Serie A y Champions^) --- >> "%LOG%"
  set "ELITE2_OK=1"
  call node scripts\wyscout-liga.mjs "--pais=Italia" "--competicion=Serie A" "--competicion-buscador=Italy. Serie A" "--carpeta=public/data/wys-elite/serie-a" --solo-jugadores --desatendido >> "%LOG%" 2>&1
  if errorlevel 1 set "ELITE2_OK=0"
  call node scripts\wyscout-liga.mjs "--pais=Europa|Europe" "--competicion=UEFA Champions League" "--competicion-buscador=Europe. UEFA Champions League" "--carpeta=public/data/wys-elite/champions" --solo-jugadores --desatendido >> "%LOG%" 2>&1
  if errorlevel 1 set "ELITE2_OK=0"
  rem 30/11/2026: tambien la Ligue 1 ("y la liga francesa").
  call node scripts\wyscout-liga.mjs "--pais=Francia" "--competicion=Ligue 1" "--competicion-buscador=France. Ligue 1" "--carpeta=public/data/wys-elite/ligue-1" --solo-jugadores --desatendido >> "%LOG%" 2>&1
  if errorlevel 1 set "ELITE2_OK=0"
  if "!ELITE2_OK!"=="1" echo %DATE% %TIME% > ".cache\wyscout\elite-serie-a-champions-%MES%.txt"
)

git add "public/data/wys" "public/data/wys-elite" "public/data/analisis.json" >> "%LOG%" 2>&1

rem  Habia algo que guardar? Se mira ANTES del commit (09/10/2026): si el
rem  commit falla por otra cosa (un index.lock, un hook), no es "no habia nada
rem  nuevo" y la semana no puede quedar hecha con los datos sin publicar.
set "HAYCAMBIOS=0"
git diff --cached --quiet -- "public/data/wys" "public/data/wys-elite" "public/data/analisis.json" || set "HAYCAMBIOS=1"

git commit -m "Los datos de Wyscout de la semana %SEMANA% [skip render]" -- "public/data/wys" "public/data/wys-elite" "public/data/analisis.json" >> "%LOG%" 2>&1

if not errorlevel 1 goto :empuja

if "%HAYCAMBIOS%"=="1" (
  echo. >> "%LOG%"
  echo EL COMMIT HA FALLADO con datos nuevos que guardar ^(mira el mensaje de git de arriba^): no se publica. >> "%LOG%"
  echo El commit ha fallado: los datos estan bajados, sin publicar.
  set "CODIGO=4"
  goto :limpieza
)

rem  Nada que guardar NO es nada que publicar (04/10/2026). Si la pasada
rem  anterior hizo el commit y el push fallo, repetir "solo publicar" (o una
rem  descarga sin cambios) no encontraba nada que guardar, decia "no habia
rem  nada nuevo", marcaba la semana como hecha y ese commit se quedaba sin
rem  subir para siempre, bloqueando ademas la publicacion del analisis del
rem  partido. Antes de rendirse se mira si hay commits locales sin subir:
rem  si todos son de estos datos, se suben; si hay alguno de otra cosa, no
rem  se sube nada, que publicar el trabajo de otro no lo decide esta tarea.
set "PENDIENTES=0"
set "AJENOS=0"
for /f %%n in ('git rev-list --count "@{u}..HEAD" 2^>NUL') do set "PENDIENTES=%%n"
rem  Los del analisis del partido tambien son datos: si cada proceso dejaba un
rem  commit sin subir, se bloqueaban el uno al otro para siempre. (Sin la A
rem  acentuada: findstr no casa la tilde de la salida de git.)
for /f %%n in ('git log "@{u}..HEAD" "--format=%%s" 2^>NUL ^| findstr /v /b /c:"Los datos de Wyscout" ^| findstr /v /c:"lisis del partido: " ^| findstr /v /b /c:"ABP de cada jornada" ^| find /c /v ""') do set "AJENOS=%%n"

if "%PENDIENTES%"=="0" (
  echo No habia nada nuevo que publicar. >> "%LOG%"
  echo No habia nada nuevo que publicar.
  if "%INCOMPLETO%"=="0" echo %DATE% %TIME% · sin cambios > "%HECHO%"
  set "CODIGO=3"
  if "%INCOMPLETO%"=="1" set "CODIGO=8"
  goto :limpieza
)

if not "%AJENOS%"=="0" (
  echo. >> "%LOG%"
  echo HAY COMMITS SIN SUBIR QUE NO SON DE WYSCOUT: no se sube nada. El push ha fallado a proposito. >> "%LOG%"
  echo   Un "git push" a mano lo publica todo cuando se haya mirado. >> "%LOG%"
  echo Hay commits locales que no son de Wyscout: no se publica.
  set "CODIGO=9"
  goto :limpieza
)

echo Nada nuevo que guardar, pero hay %PENDIENTES% commit^(s^) de datos sin subir de una pasada anterior: se suben. >> "%LOG%"

:empuja
rem  Traer antes lo de GitHub (23/11/2026). Otros encargos del vigia (ideas de X,
rem  ABP de cada jornada, analisis del partido) suben sus commits entre medias, y
rem  el push sin traerlos lo rechazaba GitHub ("non-fast-forward"): los datos
rem  quedaban bajados y sin publicar. Si no se puede traer, se deshace el rebase.
git pull --rebase --autostash >> "%LOG%" 2>&1
if errorlevel 1 (
  git rebase --abort >> "%LOG%" 2>&1
  echo. >> "%LOG%"
  echo NO SE HA PODIDO TRAER LO DE GITHUB ^(sin red o con conflicto^): queda sin publicar. >> "%LOG%"
  echo No se ha podido traer lo de GitHub: los datos estan en local, sin publicar.
  set "CODIGO=4"
  goto :limpieza
)

rem  Y no subir trabajo ajeno: si en local hay commits que no son de datos, esta
rem  tarea no los publica (antes solo se miraba cuando no habia nada que guardar).
set "AJENOS=0"
for /f %%n in ('git log "@{u}..HEAD" "--format=%%s" 2^>NUL ^| findstr /v /b /c:"Los datos de Wyscout" ^| findstr /v /c:"lisis del partido: " ^| findstr /v /b /c:"ABP de cada jornada" ^| find /c /v ""') do set "AJENOS=%%n"
if not "%AJENOS%"=="0" (
  echo. >> "%LOG%"
  echo HAY COMMITS SIN SUBIR QUE NO SON DE WYSCOUT: no se sube nada. El push ha fallado a proposito. >> "%LOG%"
  echo   Un "git push" a mano lo publica todo cuando se haya mirado. >> "%LOG%"
  echo Hay commits locales que no son de Wyscout: no se publica.
  set "CODIGO=9"
  goto :limpieza
)

git push >> "%LOG%" 2>&1

rem  Otro proceso pudo subir algo justo entre el pull y el push: una vez mas.
if errorlevel 1 (
  git pull --rebase --autostash >> "%LOG%" 2>&1 && git push >> "%LOG%" 2>&1
)

if errorlevel 1 (
  echo. >> "%LOG%"
  echo EL COMMIT ESTA HECHO PERO EL PUSH HA FALLADO: queda sin publicar. >> "%LOG%"
  echo   Con red, un "git push" a mano lo resuelve. >> "%LOG%"
  echo El push ha fallado: los datos estan en local, sin publicar.
  set "CODIGO=4"
  goto :limpieza
)

echo. >> "%LOG%"
echo Publicado · %DATE% %TIME% >> "%LOG%"
echo Publicado. Vercel tarda un par de minutos.

rem La semana queda marcada: las repeticiones de hoy ya no haran nada. Si
rem falto algo, NO: la siguiente pasada lo vuelve a intentar.
set "CODIGO=0"
if "%INCOMPLETO%"=="1" (
  echo Publicado, pero INCOMPLETO: la semana no queda hecha. >> "%LOG%"
  set "CODIGO=8"
) else (
  echo %DATE% %TIME% > "%HECHO%"
)

:limpieza

rem El cierre en el punto de control: como ha ido, en que paso se quedo y
rem como quedan los datos (jornada completa, que falta). Lo lee el vigia para
rem contarlo en Ajustes. Despues del --paso: el --cierra lee la cola del
rem registro para explicar un fallo de releer o de publicar.
if "%EMPEZADA%"=="1" (
  echo. >> "%LOG%"
  echo --- Como quedan los datos --- >> "%LOG%"
  call node scripts\wyscout-al-dia.cjs --cierra --codigo=%CODIGO% --registro="%LOG%" >> "%LOG%" 2>&1
)

rem Se guardan los treinta ultimos registros y las marcas de las ocho ultimas
rem semanas, que es de sobra para mirar atras sin llenar la carpeta.
powershell -NoProfile -Command ^
  "Get-ChildItem '%REGISTRO%\*.log' | Sort-Object Name -Descending | Select-Object -Skip 30 | Remove-Item -Force -ErrorAction SilentlyContinue; Get-ChildItem '%REGISTRO%\hecho-*.txt' | Sort-Object Name -Descending | Select-Object -Skip 8 | Remove-Item -Force -ErrorAction SilentlyContinue"

rem El codigo sale del setlocal: es lo que lee el vigia para contar como ha ido.
endlocal & exit /b %CODIGO%

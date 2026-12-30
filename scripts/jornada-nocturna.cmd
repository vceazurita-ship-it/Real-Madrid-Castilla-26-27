@echo off
setlocal enabledelayedexpansion
rem  27/12/2026: los pasos que fallan, para que Ajustes diga cual.
set "PASOS_FALLO="

rem ===================================================================
rem  ACTUALIZACION DIARIA DE LA JORNADA
rem ===================================================================
rem
rem  Baja de BeSoccer lo que cambia con una jornada y lo sube a Supabase:
rem  resultados, goleadores con su asistente, alineaciones con cambios y
rem  tarjetas, clasificacion, las fichas de los jugadores rivales y las de
rem  los nuestros. De ahi comen las plantillas rivales, los informes y las
rem  fichas individuales y colectivas.
rem
rem  Ademas repasa las plantillas rivales: quien ha llegado, quien se ha ido
rem  y que dorsales han cambiado (eso solo se informa, no se toca la hoja) y
rem  rellena las caras que falten, que esas si se pueden poner solas.
rem
rem  Corre en ESTE ordenador y no en GitHub a proposito: BeSoccer bloquea
rem  las IP de centro de datos y al runner le contesta 406 con cero bytes,
rem  comprobado el 01/09/2026. Desde una conexion normal funciona.
rem
rem  Lo programa `scripts/instalar-tarea-nocturna.ps1`: a las 00:00 y, si esa
rem  no sale, cada dos horas durante el dia hasta que una salga bien. Tambien
rem  se puede ejecutar a mano con doble clic cuando se acaba de jugar.
rem
rem  Deja el registro en `.cache/jornada-nocturna/`, un fichero por pasada.
rem
rem  25/12/2026 (el analista: "que todo lo que sea autonomo sin el PC mejor"):
rem  los pasos que solo necesitan Opta, la base o la web publica corren
rem  tambien en GitHub (.github/workflows/jornada-nocturna.yml, ~00:35 de
rem  Madrid) y apuntan cada uno en el documento nube:jornada-nocturna. Aqui,
rem  antes de cada uno de esos pasos, scripts\nube-pasos.mjs pregunta si hoy
rem  ya esta "ok": si lo esta se salta; si fallo o la nube no ha pasado (GitHub
rem  retrasa sus cron), se hace aqui y se apunta, y la nube ya no lo repite.
rem  Son: rivals-informe-opta, jugadores-sesion-aprendizaje, visionados,
rem  rivals-cotejo-opta, quiniela-resultados, b2-espacio y opta-goles-video.
rem  Lo demas necesita este PC (BeSoccer bloquea a GitHub, Chrome de Hudl,
rem  Wyscout o YouTube, carpetas de partidos, cache local o la clave de
rem  Gemini) y sigue solo aqui.
rem ===================================================================

rem La raiz del proyecto es la carpeta de arriba, venga de donde venga la
rem llamada: el Programador de tareas arranca en System32 si no se le dice.
cd /d "%~dp0.."
rem 29/12/2026: el Chrome del club se espera como mucho 10 min (como las demas
rem tareas): con el de 90 min el Programador mataba la tarea a medias. Si sigue
rem ocupado, el paso sale con el 7 y lo coge la siguiente pasada.
set "RMCF_TURNO_MIN=10"

set "REGISTRO=.cache\jornada-nocturna"
if not exist "%REGISTRO%" mkdir "%REGISTRO%"

rem Fechas en formato ordenable, independientes de la configuracion regional.
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "SELLO=%%i"
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set "HOY=%%i"

set "LOG=%REGISTRO%\%SELLO%.log"
set "HECHO=%REGISTRO%\hecho-%HOY%.txt"

rem ------------------------------------------------------------------
rem  ¿Ya se hizo hoy?
rem ------------------------------------------------------------------
rem  La tarea se repite durante el dia para recuperar una noche perdida, asi
rem  que lo primero es no repetir el trabajo. Con "--forzar" se hace igual:
rem  es lo que se quiere despues de un partido de la tarde.

rem  25/12/2026: con --forzar (o un encargo de Ajustes, mas abajo) tambien se
rem  rehacen los pasos que la nube ya hizo esta noche (NUBE_FORZAR).
set "NUBE_FORZAR="
if /I "%~1"=="--forzar" set "NUBE_FORZAR=1"
if /I "%~1"=="--forzar" goto :adelante

rem ------------------------------------------------------------------
rem  ¿Solo una parte? (04/10/2026)
rem ------------------------------------------------------------------
rem  Desde Ajustes se puede pedir "repetir solo lo que fallo": el vigia deja
rem  en solo.txt las secciones que hay que hacer (HACER_2=1, una por linea,
rem  con los numeros de lib\progreso.ts) y aqui se saltan las demas. Se lee y
rem  se borra: la pasada de la noche siguiente vuelve a ser entera.
set "SOLO="
for %%k in (1 2 3 4 5 6 7) do set "HACER_%%k="
if exist "%REGISTRO%\solo.txt" (
  set "SOLO=1"
  for /f "usebackq delims=" %%l in ("%REGISTRO%\solo.txt") do set "%%l"
  del "%REGISTRO%\solo.txt" >nul 2>&1
)

rem  El boton de Ajustes de la app no ejecuta nada: deja un encargo en
rem  Supabase, porque el servidor no puede bajar de BeSoccer. El vigia
rem  (scripts\vigia.cjs) lanza esta tarea al verlo. Si lo hay, se hace la
rem  pasada aunque ya se hubiera hecho hoy, se apunta que ha empezado y, al
rem  terminar, COMO HA IDO, tambien si falla: sin eso el vigia volveria a
rem  lanzarla una y otra vez.
set "PEDIDO="
call node scripts\peticion-nocturna.cjs --hay rivales >> "%LOG%" 2>&1
if not errorlevel 1 (
  set "PEDIDO=1"
  set "NUBE_FORZAR=1"
  echo Hay un encargo desde la app: se hace igual. >> "%LOG%"
  call node scripts\peticion-nocturna.cjs --empieza rivales >> "%LOG%" 2>&1
  goto :adelante
)

if exist "%HECHO%" (
  echo Ya se actualizo hoy ^(%HOY%^). Nada que hacer.
  echo Ya se actualizo hoy ^(%HOY%^) · %DATE% %TIME% >> "%LOG%"
  goto :limpieza
)

:adelante

echo ================================================= >> "%LOG%"
echo Jornada del dia · %DATE% %TIME% >> "%LOG%"
echo ================================================= >> "%LOG%"

rem ------------------------------------------------------------------
rem  ¿Hay red de verdad?
rem ------------------------------------------------------------------
rem  En la wifi del club hay un portal cautivo que se mete en medio de las
rem  conexiones seguras: el 05/09/2026 el registro acabo con paginas y paginas
rem  de certificado y un "Host: script.google.com no esta en los altnames del
rem  certificado: DNS:wlc.realmadrid.es". Con eso no se puede bajar nada, y
rem  descubrirlo despues de cuarenta minutos de intentos no ayuda a nadie.
rem
rem  Se comprueban los dos sitios de los que se come antes de empezar. Si no
rem  se puede, se dice en una linea y **no se marca el dia como hecho**: la
rem  repeticion de dentro de dos horas lo volvera a intentar, que para
rem  entonces el portatil suele estar en otra red.

echo. >> "%LOG%"
echo --- Comprobando la red --- >> "%LOG%"

set "UA=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

for /f %%c in ('curl -s -o NUL -w "%%{http_code}" --max-time 20 -H "User-Agent: %UA%" -H "Accept: text/html,application/xhtml+xml" -H "Accept-Language: es-ES,es;q=0.9" https://es.besoccer.com/equipo/plantilla/rm-castilla 2^>NUL') do set "CODIGO_BESOCCER=%%c"

set "SALIDA_CURL=%errorlevel%"

if "%SALIDA_CURL%"=="60" (
  echo LA RED NO DEJA PASAR: hay algo interceptando las conexiones seguras >> "%LOG%"
  echo   ^(en la wifi del club es el portal cautivo, wlc.realmadrid.es^). >> "%LOG%"
  echo   Se reintenta en la siguiente pasada. >> "%LOG%"
  echo LA RED NO DEJA PASAR: certificado interceptado. Se reintentara.
  if defined PEDIDO call node scripts\peticion-nocturna.cjs --hecho rivales "la red del ordenador del club no deja pasar (portal cautivo)" --fallo >> "%LOG%" 2>&1
  goto :limpieza
)

rem  07/12/2026: si BeSoccer no contesta bien YA NO se para la pasada. Desde el
rem  02/12 sirve una pagina antirrobots y media noche (informe de rivales y
rem  goles con Opta, video de Opta, clips...) no depende de el. Sus pasos
rem  fallan solos con su aviso y no suben nada vacio.
if not "%CODIGO_BESOCCER%"=="200" (
  echo AVISO: BESOCCER NO CONTESTA BIEN ^(HTTP %CODIGO_BESOCCER%^): se sigue con lo que no depende de el. >> "%LOG%"
  echo AVISO: BeSoccer no contesta bien ^(HTTP %CODIGO_BESOCCER%^); se sigue con lo demas.
)

curl -s -o NUL --max-time 20 https://script.google.com/ 2>NUL

if errorlevel 60 (
  echo NO SE LLEGA A LA HOJA ^(script.google.com^): conexion interceptada. >> "%LOG%"
  echo   Se reintenta en la siguiente pasada. >> "%LOG%"
  echo NO SE LLEGA A LA HOJA: conexion interceptada. Se reintentara.
  if defined PEDIDO call node scripts\peticion-nocturna.cjs --hecho rivales "no se llega a la hoja: conexion interceptada" --fallo >> "%LOG%" 2>&1
  goto :limpieza
)

echo Red correcta: la hoja es alcanzable ^(BeSoccer: HTTP %CODIGO_BESOCCER%^). >> "%LOG%"

rem  24/12/2026: BeSoccer contesta 200 con su pagina antirrobots, asi que el
rem  codigo no dice si se puede leer. Se pregunta una vez: si esta cerrado, los
rem  pasos que solo viven de BeSoccer se saltan (sin contar como fallo, que
rem  hacia repetir la pasada cada dos horas) y entran sus relevos de Opta.
set "BESOCCER_CERRADO="
call node scripts\besoccer-abierto.cjs >> "%LOG%" 2>&1
if errorlevel 1 set "BESOCCER_CERRADO=1"

rem --- 1. resultados, goleadores y alineaciones de los rivales ---
if defined SOLO if not defined HACER_1 (
  echo. >> "%LOG%"
  echo Informe de rivales: de la pasada anterior >> "%LOG%"
  goto :tras_1
)
echo. >> "%LOG%"
echo --- Informe de rivales --- >> "%LOG%"
if defined BESOCCER_CERRADO (
  echo BeSoccer cerrado: el informe lo completa Opta en el paso siguiente >> "%LOG%"
  goto :tras_1
)
call node scripts\rivals-informe.mjs --refrescar >> "%LOG%" 2>&1
if errorlevel 1 (
  echo FALLO en rivals-informe ^(codigo !errorlevel!^) >> "%LOG%"
  set "HUBO_FALLO=1"
  set "PASOS_FALLO=!PASOS_FALLO!, rivals-informe"
)
:tras_1

rem --- 1a. lo que BeSoccer no deja leer, de Opta (07/12/2026) ---
rem
rem  BeSoccer sirve una pagina antirrobots desde el 02/12. Los partidos de
rem  liga que el informe de rivales tiene sin jugar y Opta ya da por jugados
rem  (directo y repaso de la manana) entran con su marcador, goles, once y la
rem  clasificacion recalculada, en el mismo formato. Si BeSoccer vuelve, el
rem  paso 1 lo rehace con lo suyo y aqui no queda nada que anadir. El vigia lo
rem  lanza tambien al acabar cada partido. Si falla, solo se avisa.
echo. >> "%LOG%"
echo --- Informe de rivales: lo que falta, de Opta --- >> "%LOG%"
call node scripts\nube-pasos.mjs hecho rivals-informe-opta >> "%LOG%" 2>&1
if not errorlevel 1 (
  echo rivals-informe-opta: ya hecho esta noche ^(nube o pasada anterior^), se salta >> "%LOG%"
) else (
  call node scripts\rivals-informe-opta.cjs --escribir >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo AVISO: rivals-informe-opta ha fallado ^(codigo !errorlevel!^); el informe se queda como estaba >> "%LOG%"
    call node scripts\nube-pasos.mjs apunta rivals-informe-opta fallo pc >> "%LOG%" 2>&1
  ) else (
    call node scripts\nube-pasos.mjs apunta rivals-informe-opta ok pc >> "%LOG%" 2>&1
  )
)

rem --- 1b. los goles de la liga por minuto y la tipologia de los nuestros ---
rem
rem  (13/10/2026) Come del informe de rivales que acaba de bajar, de Wyscout
rem  y del timeline de Hudl de nuestros partidos (con --hudl baja el de los
rem  partidos de las dos ultimas semanas que falten). Deja goles:analisis,
rem  que es lo que lee la pantalla "Analisis de goles". Si falla, solo se
rem  avisa: la pantalla se queda con lo de la noche anterior.
echo. >> "%LOG%"
echo --- Goles de la liga --- >> "%LOG%"
call node scripts\goles-liga.mjs --hudl >> "%LOG%" 2>&1
if errorlevel 1 (
  echo AVISO: goles-liga ha fallado ^(codigo !errorlevel!^); la pantalla de goles se queda como estaba >> "%LOG%"
)

rem --- 1b2. el video de cada accion a balon parado (ABP ofensivo y defensivo) ---
rem
rem  (04/11/2026) Casa cada fila de las hojas de ABP con su momento de Hudl,
rem  saca el corte que falte (lo ya subido no se rehace) y deja abp:cortes,
rem  que leen /setpieces y /setpieces_def. Revisa las hojas contra Hudl y
rem  BeSoccer y lo apunta en el registro. Si falla, solo se avisa.
echo. >> "%LOG%"
echo --- Cortes de balon parado --- >> "%LOG%"
call node scripts\abp-cortes.mjs --cortes >> "%LOG%" 2>&1
if errorlevel 1 (
  echo AVISO: abp-cortes ha fallado ^(codigo !errorlevel!^); las listas de ABP se quedan como estaban >> "%LOG%"
)

rem --- 1b3. los subtitulos de los resumenes de YouTube (segundo de cada ABP) ---
rem
rem  (04/11/2026) Con la sesion de YouTube del analista (perfil aparte en
rem  .cache\chrome-youtube, se entra con scripts\youtube-sesion.cmd) lee los
rem  subtitulos automaticos de los resumenes ya encontrados. La tarea de las
rem  08:30 (abp-acciones-diario.cmd) los usa para poner el segundo de cada
rem  accion y lo publica. Sin sesion solo avisa (registro y Ajustes).
echo. >> "%LOG%"
echo --- Subtitulos de los resumenes de YouTube --- >> "%LOG%"
call node scripts\abp-videos-youtube.mjs --solo-subtitulos >> "%LOG%" 2>&1
if errorlevel 4 (
  echo AVISO: los subtitulos de YouTube no han terminado ^(codigo !errorlevel!^); siguen en la siguiente pasada >> "%LOG%"
)

rem --- 1c. donde coloca el cuerpo tecnico a cada jugador (Jugadores sesion) ---
rem
rem  (14/10/2026) Lee las sesiones guardadas y deja el aprendizaje en
rem  jugadores-sesion:aprendizaje. Es instantaneo; si falla, solo se avisa.
echo. >> "%LOG%"
echo --- Aprendizaje de Jugadores sesion --- >> "%LOG%"
call node scripts\nube-pasos.mjs hecho jugadores-sesion-aprendizaje >> "%LOG%" 2>&1
if not errorlevel 1 (
  echo jugadores-sesion-aprendizaje: ya hecho esta noche ^(nube o pasada anterior^), se salta >> "%LOG%"
) else (
  call node scripts\jugadores-sesion-aprendizaje.mjs >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo AVISO: jugadores-sesion-aprendizaje ha fallado ^(codigo !errorlevel!^) >> "%LOG%"
    call node scripts\nube-pasos.mjs apunta jugadores-sesion-aprendizaje fallo pc >> "%LOG%" 2>&1
  ) else (
    call node scripts\nube-pasos.mjs apunta jugadores-sesion-aprendizaje ok pc >> "%LOG%" 2>&1
  )
)

rem --- 2. estadisticas de los jugadores rivales ---
if defined SOLO if not defined HACER_2 (
  echo. >> "%LOG%"
  echo Estadisticas de rivales: de la pasada anterior >> "%LOG%"
  goto :tras_2
)
echo. >> "%LOG%"
echo --- Estadisticas de rivales --- >> "%LOG%"
rem 30/11/2026: antes, el historial de La Preferente (plantillas de hoy y fichas nuevas);
rem rivals-stats lo mezcla al montar el documento. Si falla, se sigue con lo de ayer.
call node scripts\rivals-historial.mjs --rapido >> "%LOG%" 2>&1
if errorlevel 1 echo AVISO: rivals-historial no ha terminado bien ^(se sigue^) >> "%LOG%"
call node scripts\rivals-stats.mjs --refrescar >> "%LOG%" 2>&1
if errorlevel 1 (
  echo FALLO en rivals-stats ^(codigo !errorlevel!^) >> "%LOG%"
  set "HUBO_FALLO=1"
  set "PASOS_FALLO=!PASOS_FALLO!, rivals-stats"
)
:tras_2

rem --- 3. nuestra plantilla contra BeSoccer ---
if defined SOLO if not defined HACER_3 (
  echo. >> "%LOG%"
  echo Nuestra plantilla: de la pasada anterior >> "%LOG%"
  goto :tras_3
)
echo. >> "%LOG%"
echo --- Nuestra plantilla --- >> "%LOG%"
rem  Con BeSoccer cerrado se queda la ultima (enlace, foto y nombre completo de
rem  cada uno, que no cambian); minutos, goles y tarjetas ya salen de Opta en
rem  Valoraciones, justo debajo.
if defined BESOCCER_CERRADO (
  echo BeSoccer cerrado: nuestra plantilla se queda como estaba ^(minutos y goles, de Opta en Valoraciones^) >> "%LOG%"
) else (
  call node scripts\castilla-besoccer.mjs --refrescar >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo FALLO en castilla-besoccer ^(codigo !errorlevel!^) >> "%LOG%"
    set "HUBO_FALLO=1"
    set "PASOS_FALLO=!PASOS_FALLO!, castilla-besoccer"
  )
)
rem  Vistas de los clips en el canal de YouTube (06/11/2026): la foto del dia
rem  la hace la propia web al pedirla; asi /visionados sabe lo que se vio tras
rem  cada partido. Si la web duerme, tarda un minuto en despertar.
echo. >> "%LOG%"
echo --- Vistas de los clips en YouTube --- >> "%LOG%"
call node scripts\nube-pasos.mjs hecho visionados >> "%LOG%" 2>&1
if errorlevel 1 (
  curl -s -m 180 -o NUL -w "HTTP %%{http_code}" https://rmcf-castilla.onrender.com/api/youtube/visionados >> "%LOG%" 2>&1
  echo. >> "%LOG%"
)
rem  Valoraciones: minutos, titulares, goles, asistencias y tarjetas de cada
rem  partido jugado (y el partido, si no estaba). Las notas no se tocan.
rem  07/12/2026: de Opta (BeSoccer sirve antirrobots desde el 02/12). Si Opta
rem  no tiene ningun partido (codigo 2), BeSoccer de reserva.
echo. >> "%LOG%"
echo --- Valoraciones con los datos de Opta --- >> "%LOG%"
call node scripts\valoraciones-opta.mjs --escribir >> "%LOG%" 2>&1
set "COD_VAL=!errorlevel!"
if "!COD_VAL!"=="2" (
  echo Opta sin partidos: valoraciones con BeSoccer de reserva >> "%LOG%"
  call node scripts\valoraciones-besoccer.mjs --escribir >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo FALLO en valoraciones-besoccer ^(codigo !errorlevel!^) >> "%LOG%"
    set "HUBO_FALLO=1"
    set "PASOS_FALLO=!PASOS_FALLO!, valoraciones-besoccer"
  )
) else if not "!COD_VAL!"=="0" (
  echo FALLO en valoraciones-opta ^(codigo !COD_VAL!^) >> "%LOG%"
  set "HUBO_FALLO=1"
  set "PASOS_FALLO=!PASOS_FALLO!, valoraciones-opta"
)
:tras_3

rem --- 4. las plantillas rivales: altas, bajas y dorsales ---
rem
rem  Los dos SOLO INFORMAN. Escribir las altas y las bajas en la hoja sin que
rem  nadie lo mire no puede hacerse todas las noches: una baja mal emparejada
rem  tacha a un jugador que sigue en el equipo, y BeSoccer publica la plantilla
rem  a medias durante el mercado. El informe sale aqui cada noche y quien lo
rem  lee decide; para escribirlo esta "rivals-altas-bajas.mjs".
if defined SOLO if not defined HACER_4 (
  echo. >> "%LOG%"
  echo Altas y bajas de las plantillas rivales: de la pasada anterior >> "%LOG%"
  goto :tras_4
)
echo. >> "%LOG%"
echo --- Altas y bajas de las plantillas rivales --- >> "%LOG%"
rem  24/12/2026: con BeSoccer cerrado, con quien ha jugado segun Opta
rem  (rivals-cotejo-opta.mjs): altas = juega y no esta en la hoja.
if defined BESOCCER_CERRADO (
  call node scripts\nube-pasos.mjs hecho rivals-cotejo-opta >> "%LOG%" 2>&1
  if not errorlevel 1 (
    echo rivals-cotejo-opta: ya hecho esta noche ^(nube o pasada anterior^), se salta >> "%LOG%"
  ) else (
    call node scripts\rivals-cotejo-opta.mjs --escribir >> "%LOG%" 2>&1
    if errorlevel 1 (
      echo FALLO en rivals-cotejo-opta ^(codigo !errorlevel!^) >> "%LOG%"
      set "HUBO_FALLO=1"
      set "PASOS_FALLO=!PASOS_FALLO!, rivals-cotejo-opta"
      call node scripts\nube-pasos.mjs apunta rivals-cotejo-opta fallo pc >> "%LOG%" 2>&1
    ) else (
      call node scripts\nube-pasos.mjs apunta rivals-cotejo-opta ok pc >> "%LOG%" 2>&1
    )
  )
) else (
  call node scripts\rivals-cotejo.mjs --refrescar >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo FALLO en rivals-cotejo ^(codigo !errorlevel!^) >> "%LOG%"
    set "HUBO_FALLO=1"
    set "PASOS_FALLO=!PASOS_FALLO!, rivals-cotejo"
  )
)
:tras_4

if defined SOLO if not defined HACER_5 (
  echo. >> "%LOG%"
  echo Dorsales de las plantillas rivales: de la pasada anterior >> "%LOG%"
  goto :tras_5
)
rem  30/12/2026: con BeSoccer cerrado, Transfermarkt (scripts/rivals-transfermarkt.mjs):
rem  dorsales confirmados por Opta, fotos vacias y alturas. Un equipo que no
rem  conteste no es fallo; sale con 1 solo si no contesta ninguno.
if defined BESOCCER_CERRADO (
  echo. >> "%LOG%"
  echo --- Plantillas rivales con Transfermarkt ^(BeSoccer cerrado^) --- >> "%LOG%"
  call node scripts\rivals-transfermarkt.mjs --dorsales --fotos --alturas >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo FALLO en rivals-transfermarkt ^(codigo !errorlevel!^) >> "%LOG%"
    set "HUBO_FALLO=1"
    set "PASOS_FALLO=!PASOS_FALLO!, rivals-transfermarkt"
  )
  goto :tras_5
)
echo. >> "%LOG%"
echo --- Dorsales de las plantillas rivales --- >> "%LOG%"
call node scripts\rivals-dorsales.mjs >> "%LOG%" 2>&1
if errorlevel 1 (
  echo FALLO en rivals-dorsales ^(codigo !errorlevel!^) >> "%LOG%"
  set "HUBO_FALLO=1"
  set "PASOS_FALLO=!PASOS_FALLO!, rivals-dorsales"
)
:tras_5

rem --- 5. las caras que falten ---
rem
rem  Esta SI escribe, y puede: solo rellena la columna FOTO donde esta vacia,
rem  nunca cambia una que ya hay. Una ficha sin cara se lee peor en la pizarra
rem  y deja la portada del analisis individual con la silueta.
if defined SOLO if not defined HACER_6 (
  echo. >> "%LOG%"
  echo Fotos que faltan: de la pasada anterior >> "%LOG%"
  goto :tras_6
)
rem  30/12/2026: con BeSoccer cerrado, las fotos vacias las rellena Transfermarkt en el paso anterior.
if defined BESOCCER_CERRADO (
  echo. >> "%LOG%"
  echo Fotos que faltan: las ha rellenado Transfermarkt en el paso anterior >> "%LOG%"
  goto :tras_6
)
echo. >> "%LOG%"
echo --- Fotos que faltan --- >> "%LOG%"
call node scripts\rivals-fotos.mjs --todos --escribir >> "%LOG%" 2>&1
if errorlevel 1 (
  echo FALLO en rivals-fotos ^(codigo !errorlevel!^) >> "%LOG%"
  set "HUBO_FALLO=1"
  set "PASOS_FALLO=!PASOS_FALLO!, rivals-fotos"
)
:tras_6

rem --- 6. los resultados de la quiniela ---
rem
rem  Lee de BeSoccer el 1-X-2 de los nueve partidos de la jornada y los escribe
rem  en la quiniela, para que el ranking y la parrilla se pongan al dia solos.
rem  Solo toca las jornadas que alguien ha apostado: escribir los resultados de
rem  una jornada que nadie jugo pondria a los diez con nueve fallos.
if defined SOLO if not defined HACER_7 (
  echo. >> "%LOG%"
  echo Resultados de la quiniela: de la pasada anterior >> "%LOG%"
  goto :tras_7
)
echo. >> "%LOG%"
echo --- Resultados de la quiniela --- >> "%LOG%"
call node scripts\nube-pasos.mjs hecho quiniela-resultados >> "%LOG%" 2>&1
if not errorlevel 1 (
  echo quiniela-resultados: ya hecho esta noche ^(nube o pasada anterior^), se salta >> "%LOG%"
) else (
  call node scripts\quiniela-resultados.cjs >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo FALLO en quiniela-resultados ^(codigo !errorlevel!^) >> "%LOG%"
    set "HUBO_FALLO=1"
    set "PASOS_FALLO=!PASOS_FALLO!, quiniela-resultados"
    call node scripts\nube-pasos.mjs apunta quiniela-resultados fallo pc >> "%LOG%" 2>&1
  ) else (
    call node scripts\nube-pasos.mjs apunta quiniela-resultados ok pc >> "%LOG%" 2>&1
  )
)
:tras_7

rem --- 8. el segundo de cada gol en los resumenes de la RFEF (16/11/2026) ---
rem
rem  Para «Ver de seguido» los goles en /analisis-goles. Gemini marca los
rem  resumenes nuevos (gratis, con pausa; 60 como mucho, primero el Castilla, el Murcia y los proximos rivales, para no alargar la
rem  noche). Si se agota la cuota (codigo 8) sigue la noche siguiente; nunca
rem  cuenta como fallo de la jornada.
echo. >> "%LOG%"
echo --- Goles en los resumenes de la RFEF --- >> "%LOG%"
call node scripts\rfef-goles-resumenes.mjs --max 60 >> "%LOG%" 2>&1
if errorlevel 1 (
  echo AVISO: el marcado de goles en los resumenes no ha terminado ^(codigo !errorlevel!^); sigue la noche siguiente >> "%LOG%"
)

rem --- 9. el video de cada gol, de Opta (16/11/2026) ---
rem
rem  Para Ver de seguido: baja de ProVision (Chrome de Opta del club, puerto
rem  9335, con su sesion) el corte de cada gol nuevo del grupo y lo sube a B2.
rem  Sin el Chrome o sin sesion (codigo 8) sigue la noche siguiente; nunca
rem  cuenta como fallo de la jornada.
echo. >> "%LOG%"
echo --- Video de los goles desde Opta --- >> "%LOG%"
call node scripts\nube-pasos.mjs hecho opta-goles-video >> "%LOG%" 2>&1
if not errorlevel 1 (
  echo opta-goles-video: ya hecho esta noche ^(nube o pasada anterior^), se salta >> "%LOG%"
) else (
  call node scripts\opta-goles-video.mjs --max 150 >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo AVISO: el video de los goles de Opta no ha terminado ^(codigo !errorlevel!^); sigue la noche siguiente >> "%LOG%"
    call node scripts\nube-pasos.mjs apunta opta-goles-video fallo pc >> "%LOG%" 2>&1
  ) else (
    call node scripts\nube-pasos.mjs apunta opta-goles-video ok pc >> "%LOG%" 2>&1
  )
)

rem --- 10. el video de cada accion de nuestros partidos, de Opta (17/11/2026) ---
rem
rem  ABP, banda, robos, perdidas y faltas: baja de ProVision el corte de cada
rem  accion del Castilla (primero el ultimo partido, luego hacia atras) y lo
rem  sube a B2 (doc opta:acciones-video). Con tope de gigas para no llenar el
rem  bucket. Sin el Chrome o sin sesion (codigo 8) sigue la noche siguiente;
rem  nunca cuenta como fallo de la jornada.
echo. >> "%LOG%"
echo --- Espacio de Backblaze: fuera el video de acciones de partidos viejos --- >> "%LOG%"
rem  27/11/2026 (decision del analista): B2 llego al 75 %% de los 10 GB gratis.
rem  Se quedan los cortes de los ultimos 4 partidos; los anteriores siguen con
rem  el boton Video en Opta. Nunca cuenta como fallo de la jornada.
call node scripts\nube-pasos.mjs hecho b2-espacio >> "%LOG%" 2>&1
if not errorlevel 1 (
  echo b2-espacio: ya hecho esta noche ^(nube o pasada anterior^), se salta >> "%LOG%"
) else (
  call node scripts\b2-espacio.mjs --hacer >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo AVISO: b2-espacio no ha terminado ^(codigo !errorlevel!^) >> "%LOG%"
    call node scripts\nube-pasos.mjs apunta b2-espacio fallo pc >> "%LOG%" 2>&1
  ) else (
    call node scripts\nube-pasos.mjs apunta b2-espacio ok pc >> "%LOG%" 2>&1
  )
)
echo --- Video de las acciones desde Opta --- >> "%LOG%"
call node scripts\opta-acciones-video.mjs --max 250 >> "%LOG%" 2>&1
if errorlevel 1 (
  echo AVISO: el video de las acciones de Opta no ha terminado ^(codigo !errorlevel!^); sigue la noche siguiente >> "%LOG%"
)

rem --- 11. los clips de Hudl de cada jugador rival (17/11/2026) ---
rem
rem  Las listas RIVAL - JUGADOR de la biblioteca de Hudl (cortes de Wyscout
rem  que el analista lleva a Hudl): baja a 720p lo nuevo y lo sube a B2 (doc
rem  hudl:clips-rival), primero el proximo rival. Chrome del Wyscout por
rem  turnos. Sin Chrome libre o sin sesion (codigo 8) sigue la noche
rem  siguiente; nunca cuenta como fallo de la jornada.
echo. >> "%LOG%"
echo --- Clips de Hudl de los rivales --- >> "%LOG%"
call node scripts\hudl-clips-rival.mjs --max 300 >> "%LOG%" 2>&1
if errorlevel 1 (
  echo AVISO: los clips de Hudl de los rivales no han terminado ^(codigo !errorlevel!^); sigue la noche siguiente >> "%LOG%"
)

rem --- 12. el video de cada jugador rival por sus fortalezas, de Opta (24/11/2026) ---
rem
rem  El proximo rival, SOLO la noche del lunes (con el Opta de la semana ya
rem  bajado; otro dia solo acaba uno que el tope dejo a medias): fortalezas de
rem  cada jugador (percentil contra su
rem  linea en la categoria) y sus acciones de los ultimos 5 partidos, en un
rem  video de 2 minutos como mucho (B2, carpeta privado/; doc
rem  opta:clips-jugador, solo el administrador). Solo rehace lo que cambia.
rem  Sin el Chrome de Opta o sin sesion (codigo 8) sigue la noche siguiente;
rem  nunca cuenta como fallo de la jornada.
echo. >> "%LOG%"
rem  26/11/2026: ahora TODAS las noches (y a las 6:00, tarea aparte) con
rem  scripts\clips-al-dia.cmd: los clips de los nuestros del ultimo partido y
rem  el video del proximo rival, la noche tras el partido de cualquiera de los
rem  dos (sus partidos se preguntan a Opta, no esperan a la descarga del lunes).
rem  25/12/2026: ya NO se llama desde aqui. Se pisaba con la tarea propia
rem  "RMCF Castilla - Clips 6h" (dos pasadas a la vez, minutos de diferencia)
rem  y los clips de Opta ya los hace la nube cada 2 h (opta-clips.yml). La
rem  tarea propia, cada 6 h y la manana tras cada partido, hace lo que
rem  necesita este PC (cortes de Hudl "sin marcador" y el Condicional).
echo --- Clips de los nuestros: los hace la nube y la tarea "Clips 6h" ^(registro en .cache\clips-al-dia^) --- >> "%LOG%"

rem --- 13. la jugada en 3D desde el video de la tele (24/12/2026) ---
rem
rem  Vision por ordenador en la CPU de este PC sobre los cortes de gol que ya
rem  estan en B2 (paso 9): jugadores, arbitro y balon a metros del campo,
rem  comprobados con Opta y, en los del Castilla, con el GPS. Primero los del
rem  Castilla y los de los proximos rivales; tope de 75 minutos (unos 8 min por
rem  gol). Lo que no llega se hace la noche siguiente. Nunca cuenta como fallo.
echo. >> "%LOG%"
rem  24/12/2026: apagado. El analista quito el "Ver en 3D" de la sala ("queda fatal"):
rem  sin boton no se ve, y eran 75 min de CPU cada noche. Para volver, quitar los rem.
rem echo --- Jugada en 3D desde el video ^(vision3d^) --- >> "%LOG%"
rem call node scripts\vision3d.mjs --minutos 75 >> "%LOG%" 2>&1

rem --- 14. Decisiones con balon en video (30/12/2026) ---
rem
rem  El mismo motor de vision, sobre cortes de 7 s de los pases que mas dicen de
rem  nuestros 3 ultimos partidos (conservadores, los que trasladan el problema y
rem  las mejores decisiones): /laboratorio/decisiones los pinta sobre la tele
rem  como el video del hilo de @carzo4. Tope 60 min (unos 5 min por pase); lo
rem  que no llega, la noche siguiente. Nunca cuenta como fallo.
echo. >> "%LOG%"
echo --- Decisiones con balon en video ^(decisiones-video^) --- >> "%LOG%"
call node scripts\decisiones-video.mjs --minutos 60 >> "%LOG%" 2>&1

echo. >> "%LOG%"
if defined HUBO_FALLO (
  echo TERMINADO CON FALLOS · %DATE% %TIME% >> "%LOG%"
  echo Terminado con fallos. Se reintentara en la siguiente pasada.

  rem  El encargo se contesta igual: lo que ha salido bien ya esta arriba, y
  rem  la repeticion de dentro de dos horas vuelve a por lo que falto.
  if not defined PASOS_FALLO set "PASOS_FALLO=, algun paso"
  if defined PEDIDO call node scripts\peticion-nocturna.cjs --hecho rivales "hecha con algun fallo en: !PASOS_FALLO:~2!; el registro esta en .cache\jornada-nocturna" --fallo >> "%LOG%" 2>&1
) else (
  echo Terminado sin incidencias · %DATE% %TIME% >> "%LOG%"
  echo Terminado sin incidencias.

  rem El dia queda marcado: las repeticiones de hoy ya no haran nada.
  echo %DATE% %TIME% > "%HECHO%"

  rem Y si esta pasada venia de un encargo de la app, queda contestado.
  if defined PEDIDO call node scripts\peticion-nocturna.cjs --hecho rivales "hecha sin incidencias" >> "%LOG%" 2>&1
)

:limpieza

rem Se guardan los treinta ultimos registros y las marcas de la ultima semana.
powershell -NoProfile -Command ^
  "Get-ChildItem '%REGISTRO%\*.log' | Sort-Object Name -Descending | Select-Object -Skip 30 | Remove-Item -Force -ErrorAction SilentlyContinue; Get-ChildItem '%REGISTRO%\hecho-*.txt' | Sort-Object Name -Descending | Select-Object -Skip 7 | Remove-Item -Force -ErrorAction SilentlyContinue"

endlocal

# Programa el balon parado de las otras ligas TODOS LOS LUNES a las 07:20.
#
#   Se ejecuta UNA VEZ:
#
#     powershell -ExecutionPolicy Bypass -File scripts\instalar-tarea-abp-ligas.ps1
#
# Crea la tarea «RMCF Castilla - ABP de las ligas», que lanza
# `scripts\abp-ligas-semanal.cmd`: baja de Wyscout los «Team Stats» de Primera
# RFEF Group 1 y Premier League, compacta `public/data/abp-ligas.json` y lo
# publica (solo ese fichero). Pedido por el analista el 09/11/2026.
#
# No choca con nada: el ABP diario es a las 08:40, la liga de Wyscout los
# martes y la jornada nocturna a las 00:00. Si coincidiera con algo que use el
# Chrome de Wyscout, `wyscout-liga.mjs` espera su turno (`chrome-turno.mjs`).
#
# Para quitarla:
#   Unregister-ScheduledTask -TaskName "RMCF Castilla - ABP de las ligas" -Confirm:$false

$ErrorActionPreference = "Stop"

$nombre = "RMCF Castilla - ABP de las ligas"

$raiz = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$lote = Join-Path $raiz "scripts\abp-ligas-semanal.cmd"

if (-not (Test-Path $lote)) {
    throw "No encuentro $lote. Ejecuta el script desde la carpeta del proyecto."
}

$previa = Get-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue

if ($previa) {
    Write-Host "Ya existia: se reemplaza."
    Unregister-ScheduledTask -TaskName $nombre -Confirm:$false
}

# 30/12/2026: la consola sale minimizada y sin quitar el foco (scripts\en-pequeno.vbs).
$accion = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$raiz\scripts\en-pequeno.vbs`" `"$lote`"" `
    -WorkingDirectory $raiz

# 25/12/2026: a las 07:20 (a las 07:00 arrancaba con «Tareas pendientes») y
# con hasta 20 min de retraso al azar, para no salir en el mismo segundo que
# las demas al encender el ordenador. Se repite cada 3 h durante 12 h: el
# .cmd deja una marca por liga y la pasada siguiente sigue donde se quedo
# (el 21/12 se corto en la Serie A, 12 de 20); con todas hechas sale en seco.
$disparador = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At "07:20" -RandomDelay (New-TimeSpan -Minutes 20)

$disparador.Repetition = (New-ScheduledTaskTrigger -Once -At "07:20" `
    -RepetitionInterval (New-TimeSpan -Hours 3) `
    -RepetitionDuration (New-TimeSpan -Hours 12)).Repetition

# Con el ordenador apagado a las 07:20, se lanza al encenderlo.
# 25/12/2026: tope de 3 h (antes 60 min, y el Chrome se esperaba hasta 90:
# el Programador la mataba con 0x41306). Ahora el Chrome se espera 10 min.
$opciones = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -DontStopIfGoingOnBatteries `
    -AllowStartIfOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Hours 3) `
    -MultipleInstances IgnoreNew

Register-ScheduledTask -TaskName $nombre `
    -Action $accion `
    -Trigger $disparador `
    -Settings $opciones `
    -Description "Balon parado y comparativa de las ligas (Wyscout) cada lunes desde las 07:20, liga a liga, cada 3 h hasta tenerlas todas; publica public/data/abp-ligas.json y ligas-comparativa.json." | Out-Null

$info = Get-ScheduledTask -TaskName $nombre | Get-ScheduledTaskInfo
Write-Host "Tarea creada: $nombre"
Write-Host "Proxima vez:  $($info.NextRunTime)"

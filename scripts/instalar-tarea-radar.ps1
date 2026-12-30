# Programa el RADAR SEMANAL DE NOVEDADES cada lunes a las 06:15 (26/12/2026).
#
#   powershell -ExecutionPolicy Bypass -File scripts\instalar-tarea-radar.ps1
#
# Crea la tarea «RMCF Castilla - Radar semanal», que lanza
# scripts\radar-semanal.cmd: Claude con busqueda web y tope de gasto busca lo
# nuevo de la semana (GitHub, X, Opta/Wyscout/Hudl, Next/React/ONNX,
# metodologia) y lo guarda en Supabase. Se ve en /laboratorio/radar.
# A las 06:15 no choca con el ABP de las 07:00, Opta de las 07:30 ni X de las
# 07:45. No usa Chrome. Si el ordenador estaba apagado, sale al encenderlo.
#
# Lo mismo con schtasks, desde la carpeta del proyecto:
#   schtasks /Create /TN "RMCF Castilla - Radar semanal" /SC WEEKLY /D MON /ST 06:15 /TR "cmd.exe /c \"%CD%\scripts\radar-semanal.cmd\"" /F
#
# Para quitarla:
#   Unregister-ScheduledTask -TaskName "RMCF Castilla - Radar semanal" -Confirm:$false

$ErrorActionPreference = "Stop"

$nombre = "RMCF Castilla - Radar semanal"
$raiz = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$lote = Join-Path $raiz "scripts\radar-semanal.cmd"

if (-not (Test-Path $lote)) { throw "No encuentro $lote." }

if (Get-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $nombre -Confirm:$false
}

# 30/12/2026: la consola sale minimizada y sin quitar el foco (scripts\en-pequeno.vbs).
$accion = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$raiz\scripts\en-pequeno.vbs`" `"$lote`"" -WorkingDirectory $raiz
$disparador = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At "06:15"
$opciones = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 60) -MultipleInstances IgnoreNew

Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador -Settings $opciones `
    -Description "Radar semanal de novedades para la plataforma (GitHub, X, Opta/Wyscout/Hudl, stack) cada lunes a las 06:15." | Out-Null

$info = Get-ScheduledTask -TaskName $nombre | Get-ScheduledTaskInfo
Write-Host "Tarea creada: $nombre"
Write-Host "Proxima vez:  $($info.NextRunTime)"

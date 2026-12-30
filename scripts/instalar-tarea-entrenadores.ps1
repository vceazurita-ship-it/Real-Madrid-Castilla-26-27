# Programa la revision de ENTRENADORES DE LOS RIVALES cada lunes a las 06:30 (30/12/2026).
#
#   powershell -ExecutionPolicy Bypass -File scripts\instalar-tarea-entrenadores.ps1
#
# Crea la tarea «RMCF Castilla - Entrenadores rivales», que lanza
# scripts\entrenadores-semanal.cmd: el historial de entrenadores de cada rival
# en Transfermarkt (3 s entre paginas) a Supabase (rivals:entrenadores). Lo usa
# Como juega para «desde el cambio del ultimo entrenador». No usa Chrome.
# Si el ordenador estaba apagado, sale al encenderlo.
#
# Lo mismo con schtasks, desde la carpeta del proyecto:
#   schtasks /Create /TN "RMCF Castilla - Entrenadores rivales" /SC WEEKLY /D MON /ST 06:30 /TR "cmd.exe /c \"%CD%\scripts\entrenadores-semanal.cmd\"" /F
#
# Para quitarla:
#   Unregister-ScheduledTask -TaskName "RMCF Castilla - Entrenadores rivales" -Confirm:$false

$ErrorActionPreference = "Stop"

$nombre = "RMCF Castilla - Entrenadores rivales"
$raiz = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$lote = Join-Path $raiz "scripts\entrenadores-semanal.cmd"

if (-not (Test-Path $lote)) { throw "No encuentro $lote." }

if (Get-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $nombre -Confirm:$false
}

# 30/12/2026: la consola sale minimizada y sin quitar el foco (scripts\en-pequeno.vbs).
$accion = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$raiz\scripts\en-pequeno.vbs`" `"$lote`"" -WorkingDirectory $raiz
$disparador = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At "06:30"
$opciones = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -MultipleInstances IgnoreNew

Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador -Settings $opciones `
    -Description "Entrenador de cada rival y desde cuando (Transfermarkt) para Como juega, cada lunes a las 06:30." | Out-Null

$info = Get-ScheduledTask -TaskName $nombre | Get-ScheduledTaskInfo
Write-Host "Tarea creada: $nombre"
Write-Host "Proxima vez:  $($info.NextRunTime)"

# Programa los clips y el Condicional en este ordenador (26/11/2026; 25/12/2026).
#
#   Se ejecuta UNA VEZ (y cada vez que cambie el horario):
#     powershell -ExecutionPolicy Bypass -File scripts\instalar-tarea-clips.ps1
#
# Toca SOLO la tarea "RMCF Castilla - Clips 6h", que lanza scripts\clips-al-dia.cmd:
#   - cada 6 horas: 6:00, 12:00 y 18:00 (si el ordenador estaba apagado, en
#     cuanto se encienda);
#   - y a las 10:00 de sabado, domingo y lunes, la manana despues de los
#     partidos (viernes, sabado y domingo), cuando Hudl suele tener ya el
#     partido para los cortes "sin marcador" y el GPS del Condicional.
# 25/12/2026: antes cada 2 horas y ademas desde la jornada nocturna; los clips
# de Opta ya los hace la nube (opta-clips.yml) y aqui solo queda lo que
# necesita este PC (Hudl y las carpetas del Condicional).
#
# Si la tarea ya existe se le cambian los horarios con Set-ScheduledTask: una
# pasada que este corriendo en ese momento no se corta.
#
# Para quitarla:
#   Unregister-ScheduledTask -TaskName "RMCF Castilla - Clips 6h" -Confirm:$false

$ErrorActionPreference = "Stop"
$nombre = "RMCF Castilla - Clips 6h"
$raiz = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$lote = Join-Path $raiz "scripts\clips-al-dia.cmd"
if (-not (Test-Path $lote)) { throw "No encuentro $lote." }

# 30/12/2026: la consola sale minimizada y sin quitar el foco (scripts\en-pequeno.vbs).
$accion = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$raiz\scripts\en-pequeno.vbs`" `"$lote`"" -WorkingDirectory $raiz
$cada6h = New-ScheduledTaskTrigger -Daily -At "06:00"
$cada6h.Repetition = (New-ScheduledTaskTrigger -Once -At "06:00" -RepetitionInterval (New-TimeSpan -Hours 6) -RepetitionDuration (New-TimeSpan -Hours 13)).Repetition
$trasPartido = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Saturday, Sunday, Monday -At "10:00"
$disparadores = @($cada6h, $trasPartido)
$ajustes = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 3)
$descripcion = "Clips de los nuestros cuando hace falta Hudl y GPS del Condicional (scripts\clips-al-dia.cmd)"

if (Get-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue) {
    Set-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparadores -Settings $ajustes | Out-Null
    $t = Get-ScheduledTask -TaskName $nombre
    $t.Description = $descripcion
    $t | Set-ScheduledTask | Out-Null
} else {
    Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparadores -Settings $ajustes -Description $descripcion | Out-Null
}
Write-Host "Tarea '$nombre': 6:00, 12:00 y 18:00 cada dia, y 10:00 de sabado, domingo y lunes."

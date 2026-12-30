# Programa la ELITE DEL MES de Wyscout (Primera, Premier, Serie A, Ligue 1 y
# Champions) para el «Area de mejora» de la ficha individual.
#
#   Se ejecuta UNA VEZ:
#
#     powershell -ExecutionPolicy Bypass -File scripts\instalar-tarea-wyscout-elite.ps1
#
# Crea la tarea «RMCF Castilla - Wyscout elite del mes», que lanza
# `scripts\wyscout-elite.cmd` cada miercoles a las 15:10 (con hasta 20 min de
# retraso al azar). El .cmd lleva una marca por liga y mes: lo que ya esta
# este mes no se vuelve a bajar y, con las cinco hechas, sale en seco. Asi
# cada liga tiene hasta cuatro o cinco oportunidades al mes.
#
# Hasta el 25/12/2026 la elite iba dentro de `wyscout-semanal.cmd` y cogia el
# Chrome del club mas de una hora cada vez que alguien pedia un partido.
#
# No choca con nada: la liga de Wyscout es los martes, el ABP de las ligas los
# lunes y el ABP diario por la manana. Si coincidiera con algo que use el
# Chrome del club, espera 10 min su turno y si no, lo deja para la semana
# siguiente (salida 7).
#
# Para quitarla:
#   Unregister-ScheduledTask -TaskName "RMCF Castilla - Wyscout elite del mes" -Confirm:$false

$ErrorActionPreference = "Stop"

$nombre = "RMCF Castilla - Wyscout elite del mes"

$raiz = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$lote = Join-Path $raiz "scripts\wyscout-elite.cmd"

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

$disparador = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Wednesday -At "15:10" -RandomDelay (New-TimeSpan -Minutes 20)

# Con el ordenador apagado el miercoles, se lanza al encenderlo. Cada liga
# son 15-30 min; el tope de 3 h corta como mucho una a medias, y la marca por
# liga hace que la siguiente pasada siga por ahi.
$opciones = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -DontStopIfGoingOnBatteries `
    -AllowStartIfOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Hours 3) `
    -MultipleInstances IgnoreNew

# Interactiva, como la del ABP diario: abre el Chrome de Wyscout.
$quien = New-ScheduledTaskPrincipal `
    -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) `
    -LogonType Interactive `
    -RunLevel Limited

Register-ScheduledTask `
    -TaskName $nombre `
    -Action $accion `
    -Trigger $disparador `
    -Settings $opciones `
    -Principal $quien `
    -Description "Elite del mes de Wyscout (Primera, Premier, Serie A, Ligue 1 y Champions) para el Area de mejora; una marca por liga y mes; publica public/data/wys-elite. Registro en .cache\wyscout\elite\registro." | Out-Null

$info = Get-ScheduledTask -TaskName $nombre | Get-ScheduledTaskInfo
Write-Host "Tarea creada: $nombre"
Write-Host "Proxima vez:  $($info.NextRunTime)"

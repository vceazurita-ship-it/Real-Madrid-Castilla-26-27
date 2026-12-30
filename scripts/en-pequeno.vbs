' Lanza un .cmd de las tareas programadas EN PEQUENO (30/12/2026).
'
' El analista: «que las ventanas de comandos que abras se abran tambien en
' pequeno como los navegadores». El Programador de tareas abria una consola
' negra grande delante de todo para cada .cmd. Con esto la consola sale
' minimizada en la barra de tareas y sin quitar el foco (estilo 7); si hace
' falta mirarla, se abre desde la barra de tareas. (conhost no: no espera ni
' devuelve el codigo de salida.)
'
' Uso (lo registran los scripts\instalar-tarea-*.ps1):
'   wscript.exe scripts\en-pequeno.vbs "<ruta del .cmd>" [argumentos...]
' Espera a que termine (True) para que la tarea siga "en ejecucion" mientras
' dura y devuelve su codigo de salida.

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

If WScript.Arguments.Count = 0 Then WScript.Quit 2

raiz = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
shell.CurrentDirectory = raiz

orden = """" & WScript.Arguments(0) & """"
For i = 1 To WScript.Arguments.Count - 1
  orden = orden & " """ & WScript.Arguments(i) & """"
Next

codigo = shell.Run("cmd.exe /d /c """ & orden & """", 7, True)
WScript.Quit codigo

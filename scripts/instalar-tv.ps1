# Deja una mini PC lista como TV de un sector: al prenderse abre sola la pantalla, en pantalla
# completa y con sonido. Que sector muestra se elige en el panel (Sectores y TV > Pantallas).
#
# Uso, en cada mini PC:
#   powershell -ExecutionPolicy Bypass -File .\instalar-tv.ps1 -Url https://mi-dominio.com
# Si la misma PC maneja una segunda TV, correrlo otra vez con -Numero 2.
# Para sacarlo: borrar "TV Pizzeria Sergio" de la carpeta que se abre con Win+R > shell:startup
param(
  [string]$Url,
  [ValidateRange(1, 9)][int]$Numero = 1
)

if (-not $Url) { $Url = Read-Host "URL del sistema (ej. https://mi-dominio.com)" }
$Url = $Url.Trim().TrimEnd("/")
if ($Url -notmatch "^https?://") { throw "La URL tiene que empezar con http:// o https://" }

$exe = @(
  "C:\Program Files\Google\Chrome\Application\chrome.exe"
  "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
  "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
  "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $exe) { throw "No se encontro Chrome ni Edge" }

$ruta = if ($Numero -gt 1) { "/tv/$Numero" } else { "/tv" }
$nombre = if ($Numero -gt 1) { "TV Pizzeria Sergio $Numero" } else { "TV Pizzeria Sergio" }
# Perfil propio: ahi queda guardada la vinculacion de la pantalla.
$perfil = Join-Path $env:LOCALAPPDATA "PizzeriaTV$Numero"

$shell = New-Object -ComObject WScript.Shell
foreach ($carpeta in @([Environment]::GetFolderPath("Startup"), [Environment]::GetFolderPath("Desktop"))) {
  $lnk = $shell.CreateShortcut((Join-Path $carpeta "$nombre.lnk"))
  $lnk.TargetPath = $exe
  $lnk.Arguments = "--kiosk --no-first-run --autoplay-policy=no-user-gesture-required --user-data-dir=`"$perfil`" $Url$ruta"
  $lnk.IconLocation = "$exe,0"
  $lnk.Save()
}

# Que no se apague la pantalla ni se suspenda la PC mientras esta enchufada.
powercfg /change monitor-timeout-ac 0
powercfg /change standby-timeout-ac 0

Write-Host "Listo. Abri '$nombre' desde el Escritorio y toca el codigo de 6 numeros. Para salir: Alt+F4."

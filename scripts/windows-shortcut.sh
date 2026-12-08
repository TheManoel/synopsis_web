#!/usr/bin/env bash
# Crea el acceso directo «Synopsis» de Windows (escritorio y menú Inicio) que ejecuta
# `synopsis up` en WSL: abre una ventana con el progreso del arranque y la deja
# manteniendo la API y la web (cerrarla las para).
#
# Tecla rápida: Ctrl+Alt+S (Windows solo las atiende en accesos del escritorio o del
# menú Inicio). Cambiarla: SYNOPSIS_HOTKEY="CTRL+ALT+L" bash scripts/windows-shortcut.sh
#
# Lo llama `synopsis install`; se puede repetir (sobrescribe el acceso).
set -euo pipefail

HERE="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
HOTKEY="${SYNOPSIS_HOTKEY:-CTRL+ALT+S}"
DISTRO="${WSL_DISTRO_NAME:-Ubuntu}"
PS=/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe
[ -x "$PS" ] || { echo "No encuentro PowerShell de Windows ($PS)" >&2; exit 1; }

LAUNCHER="$HERE/scripts/synopsis.sh"
ARGS="-d $DISTRO --cd ~ -- bash -lc '$LAUNCHER up'"

# Escritorio (puede estar redirigido a OneDrive) y menú Inicio del usuario.
(cd /mnt/c && "$PS" -NoProfile -NonInteractive -Command "
\$shell = New-Object -ComObject WScript.Shell
\$targets = @(
  [Environment]::GetFolderPath('Desktop'),
  (Join-Path ([Environment]::GetFolderPath('Programs')) '')
)
foreach (\$dir in \$targets) {
  \$lnk = \$shell.CreateShortcut((Join-Path \$dir 'Synopsis.lnk'))
  \$lnk.TargetPath = \"\$env:WINDIR\\System32\\wsl.exe\"
  \$lnk.Arguments = \"$ARGS\"
  \$lnk.Description = 'Arranca Synopsis: Docker, BD, Airflow, cargas, API y web'
  \$lnk.IconLocation = \"\$env:WINDIR\\System32\\wsl.exe,0\"
  \$lnk.WorkingDirectory = \$env:USERPROFILE
  if (\$dir -eq [Environment]::GetFolderPath('Desktop')) { \$lnk.Hotkey = '$HOTKEY' }
  \$lnk.Save()
  Write-Output \"[synopsis] Acceso directo: \$(Join-Path \$dir 'Synopsis.lnk')\"
}
") | tr -d '\r'
echo "[synopsis] Tecla rápida: $HOTKEY (en el acceso del escritorio)"

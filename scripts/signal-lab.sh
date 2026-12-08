#!/usr/bin/env bash
# signal-lab: arranca y para el sistema entero con un comando (WSL + Docker Desktop).
#
#   signal-lab up         Docker Desktop → API + web → «Arrancar todo» (BD, Airflow,
#                         capturas de GitHub, carga diaria si falta) → navegador en /sistema.
#                         Esta ventana mantiene la API y la web: Ctrl+C o cerrarla las para
#                         (los contenedores siguen; la próxima vez el arranque es inmediato).
#   signal-lab down       Para la API y la web.
#   signal-lab down --all Además para Airflow y la BD.
#   signal-lab status     Qué está en marcha y cómo acabó el último arranque.
#   signal-lab logs       Sigue el log de la API y la web.
#   signal-lab install    Enlaza el comando en ~/.local/bin y crea el acceso directo de Windows.
#
# Qué arrancar y en qué orden lo decide el core (POST /api/v2/admin/startup, el mismo
# botón del panel): este script solo pone en pie lo que el panel no puede arrancar
# (Docker Desktop, la propia API y la web) y sigue el progreso.
#
# Variables opcionales: API_PORT (8899), FRONT_PORT (5180), los de scripts/dev.sh y
# DOCKER_DESKTOP_EXE (ruta Windows del ejecutable de Docker Desktop),
# SIGNAL_LAB_NO_BROWSER=1 (no abrir el navegador).
set -uo pipefail

HERE="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
API_PORT="${API_PORT:-8899}"
FRONT_PORT="${FRONT_PORT:-5180}"
API="http://localhost:$API_PORT/api/v2"
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/signal-lab"
LOG="$STATE_DIR/dev.log"
PIDFILE="$STATE_DIR/dev.pid"
CMD_EXE=/mnt/c/Windows/System32/cmd.exe
DOCKER_DESKTOP_EXE="${DOCKER_DESKTOP_EXE:-C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe}"
DOCKER_WAIT_S=180
API_WAIT_S=120
# BD primero y Airflow después, para pararlos en orden inverso.
CONTAINERS=(screener-timescaledb airflow-db airflow-scheduler airflow-webserver)

# Lanzado desde el acceso directo de Windows, el PATH es el de un shell de login más el
# de Windows: node/npx de linuxbrew no están (los añade el .bashrc interactivo) y el
# `npx` que se encontraría es el de Windows. Se anteponen a mano: `brew shellenv` no
# sirve aquí, su eval se rompe con los paréntesis de «Program Files (x86)».
for dir in "$HOME/.local/bin" /home/linuxbrew/.linuxbrew/sbin /home/linuxbrew/.linuxbrew/bin; do
  [ -d "$dir" ] && PATH="$dir:$PATH"
done
export PATH

mkdir -p "$STATE_DIR"

say() { printf '\033[1m[signal-lab]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[signal-lab]\033[0m %s\n' "$*" >&2; exit 1; }

docker_ok() { command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; }
api_ok() { curl -sf -o /dev/null --max-time 3 "$API/admin/system"; }
front_ok() { curl -sf -o /dev/null --max-time 3 "http://localhost:$FRONT_PORT/"; }
dev_pid() { [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null && cat "$PIDFILE"; }

open_browser() {
  local url="http://localhost:$FRONT_PORT/sistema"
  [ -n "${SIGNAL_LAB_NO_BROWSER:-}" ] && { say "Web: $url"; return 0; }
  if [ -x "$CMD_EXE" ]; then
    (cd /mnt/c && "$CMD_EXE" /c start "" "$url" >/dev/null 2>&1) || say "Abre $url"
  else
    say "Abre $url"
  fi
}

ensure_docker() {
  docker_ok && return 0
  [ -x "$CMD_EXE" ] || die "Docker no responde y no encuentro cmd.exe para abrir Docker Desktop"
  say "Abriendo Docker Desktop…"
  (cd /mnt/c && "$CMD_EXE" /c start "" "$DOCKER_DESKTOP_EXE" >/dev/null 2>&1)
  local t=0
  until docker_ok; do
    [ "$t" -ge "$DOCKER_WAIT_S" ] && die "Docker Desktop no respondió en $DOCKER_WAIT_S s"
    sleep 3; t=$((t + 3))
  done
  say "Docker listo ($t s)"
}

start_dev() {
  if api_ok; then
    say "La API ya responde en :$API_PORT (otra ventana): uso esa"
    return 1
  fi
  say "Arrancando la API y la web (log: signal-lab logs)…"
  : > "$LOG"
  # Su propio grupo de procesos: `down` y el cierre de esta ventana lo paran entero.
  setsid bash "$HERE/scripts/dev.sh" >>"$LOG" 2>&1 &
  echo $! > "$PIDFILE"
  local t=0
  until api_ok; do
    kill -0 "$(cat "$PIDFILE")" 2>/dev/null || { tail -n 20 "$LOG" >&2; die "La API o la web no arrancaron (arriba, el final del log)"; }
    [ "$t" -ge "$API_WAIT_S" ] && { tail -n 20 "$LOG" >&2; die "La API no respondió en $API_WAIT_S s"; }
    sleep 2; t=$((t + 2))
  done
  say "API lista ($t s)"
  return 0
}

# Lanza «Arrancar todo» (o se engancha al que esté en curso) e imprime cada paso al cambiar.
follow_startup() {
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/admin/startup")
  case "$code" in
    202) say "Arrancando BD, Airflow, capturas y carga…" ;;
    409) say "Ya había un arranque en curso: lo sigo" ;;
    *) die "La API rechazó el arranque (HTTP $code)" ;;
  esac
  local seen="" json state
  while :; do
    json=$(curl -sf --max-time 5 "$API/admin/startup") || { sleep 2; continue; }
    seen=$(STARTUP_JSON="$json" SEEN="$seen" python3 - <<'PY'
# Pasos terminados que aún no se habían mostrado → stderr (la ventana); lo ya
# mostrado → stdout (vuelve a SEEN en la siguiente vuelta).
import json, os, sys
run = json.loads(os.environ["STARTUP_JSON"])
seen = set(filter(None, os.environ["SEEN"].split(",")))
mark = {"done": "✔", "skipped": "·", "warn": "⚠", "failed": "✘"}
for s in run["steps"]:
    key = f"{s['code']}:{s['state']}"
    if s["state"] in mark and key not in seen:
        seen.add(key)
        dur = f" ({s['duration_s']:.0f} s)" if s["duration_s"] else ""
        print(f"  {mark[s['state']]} {s['label']}{dur}", file=sys.stderr)
        for line in filter(None, s["detail"].split(" | ")):
            print(f"      {line}", file=sys.stderr)
print(",".join(sorted(seen)))
PY
)
    state=$(STARTUP_JSON="$json" python3 -c 'import json,os; print(json.loads(os.environ["STARTUP_JSON"])["state"])')
    [ "$state" != "running" ] && break
    sleep 2
  done
  case "$state" in
    done) say "Todo en marcha." ;;
    warn) say "En marcha, con avisos (arriba)." ;;
    failed) printf '\033[1;31m[signal-lab]\033[0m %s\n' "El arranque no se completó: mira arriba o el panel." ;;
  esac
}

cmd_up() {
  ensure_docker
  local own=1
  start_dev || own=0
  if [ "$own" = 1 ]; then
    # Desde aquí, cerrar la ventana o Ctrl+C (también durante el arranque) para la API
    # y la web; si no, quedarían huérfanas en su propio grupo de procesos.
    trap 'say "Parando la API y la web…"; cmd_down; exit 0' INT TERM HUP
    trap 'cmd_down >/dev/null' EXIT
  fi
  follow_startup
  local t=0
  until front_ok || [ "$t" -ge 60 ]; do sleep 2; t=$((t + 2)); done
  open_browser
  [ "$own" = 1 ] || return 0
  say "API http://localhost:$API_PORT · web http://localhost:$FRONT_PORT/sistema"
  say "Esta ventana mantiene la API y la web: Ctrl+C (o cerrarla) para pararlas."
  while [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; do sleep 2; done
  if [ ! -f "$PIDFILE" ]; then
    say "Parado con «signal-lab down»."
    exit 0
  fi
  tail -n 20 "$LOG" >&2
  die "La API o la web se pararon solas (arriba, el final del log)"
}

cmd_down() {
  local pid
  if pid=$(dev_pid); then
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid"
    rm -f "$PIDFILE"
    say "API y web paradas"
  else
    say "La API y la web no estaban en marcha (desde signal-lab)"
  fi
  if [ "${1:-}" = "--all" ]; then
    docker_ok || { say "Docker no responde: nada más que parar"; return 0; }
    local rev=() i
    for ((i = ${#CONTAINERS[@]} - 1; i >= 0; i--)); do rev+=("${CONTAINERS[i]}"); done
    say "Parando ${rev[*]}…"
    docker stop -t 60 "${rev[@]}" >/dev/null && say "Airflow y BD parados"
  fi
}

cmd_status() {
  if docker_ok; then
    say "Docker: en marcha"
    docker ps -a --filter "name=^($(IFS='|'; echo "${CONTAINERS[*]}"))$" --format '      {{.Names}}: {{.Status}}'
  else
    say "Docker: no responde"
  fi
  api_ok && say "API: en marcha (:$API_PORT)" || say "API: parada"
  front_ok && say "Web: en marcha (:$FRONT_PORT)" || say "Web: parada"
  if api_ok; then
    STARTUP_JSON="$(curl -sf "$API/admin/startup")" python3 - <<'PY'
import json, os
run = json.loads(os.environ["STARTUP_JSON"] or "null")
if not run:
    print("      sin arranques desde que arrancó la API")
else:
    print(f"      último arranque: {run['state']} ({run['started_at'][:16]} UTC)")
    for s in run["steps"]:
        print(f"        {s['label']}: {s['state']} · {s['detail'][:110]}")
PY
  fi
}

cmd_install() {
  mkdir -p "$HOME/.local/bin"
  ln -sf "$HERE/scripts/signal-lab.sh" "$HOME/.local/bin/signal-lab"
  say "Comando: ~/.local/bin/signal-lab → $HERE/scripts/signal-lab.sh"
  bash "$HERE/scripts/windows-shortcut.sh"
}

case "${1:-up}" in
  up) cmd_up ;;
  down) cmd_down "${2:-}" ;;
  status) cmd_status ;;
  logs) exec tail -n 100 -f "$LOG" ;;
  install) cmd_install ;;
  *) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac

#!/usr/bin/env bash
# UN PASO DE LA JORNADA NOCTURNA EN LA NUBE (25/12/2026).
#
#   bash scripts/nube-paso.sh <paso> <orden...>
#
# Lo usa .github/workflows/jornada-nocturna.yml. Si hoy (hora de Madrid) el
# paso ya está «ok» en nube:jornada-nocturna (lo hizo una pasada anterior de la
# nube o el ordenador del club) se salta; si no, lo ejecuta, apunta ok/fallo y
# deja una línea en el resumen del run. FORZAR=true lo hace igual.
#
# El repo es público y su registro también: la salida del script va a un
# fichero y en el registro sólo sale su línea «RESUMEN:» y el código de
# salida. Desde el 25/12/2026 ya no se vuelcan líneas sueltas del error
# (podían llevar servidores o usuarios), y la propia línea RESUMEN pasa por
# `limpia`: direcciones, servidores, correos y «user X» salen tapados.

paso="$1"
shift
resumen_run="${GITHUB_STEP_SUMMARY:-/dev/null}"
registro="${RUNNER_TEMP:-/tmp}/paso-$paso.log"

if [ "${FORZAR:-false}" != "true" ] && node scripts/nube-pasos.mjs hecho "$paso"; then
  echo "| $paso | ya hecho hoy, se salta | |" >> "$resumen_run"
  exit 0
fi

inicio=$(date +%s)
"$@" > "$registro" 2>&1
cod=$?
seg=$(( $(date +%s) - inicio ))

# Tapa lo que pueda identificar máquinas o cuentas: URLs, correos, user@host,
# «user X»/«usuario X», IP y nombres de servidor (algo.algo.tld).
limpia() {
  sed -E \
    -e 's#[a-zA-Z][a-zA-Z0-9+.-]*://[^[:space:]"'"'"')]+#<url>#g' \
    -e 's#[[:alnum:]._%+-]+@[[:alnum:].-]+#<cuenta>#g' \
    -e 's#([Uu]ser(name)?|[Uu]suario|[Rr]ole|[Rr]ol)([[:space:]]*[:=]?[[:space:]]+|[[:space:]]*[:=][[:space:]]*)"?[^[:space:]",;)]+"?#\1 <usuario>#g' \
    -e 's#\b[0-9]{1,3}(\.[0-9]{1,3}){3}(:[0-9]+)?\b#<ip>#g' \
    -e 's#\b([[:alnum:]-]+\.)+(com|net|org|io|es|dev|app|cloud|co|internal|local|aws|supabase|render|onrender)(:[0-9]+)?\b#<servidor>#g'
}

linea=$(grep -E "RESUMEN:|^HTTP [0-9]+" "$registro" | tail -1 | sed 's/.*RESUMEN: *//' | limpia | tr '|' '/' | cut -c1-200)

if [ "$cod" -eq 0 ]; then
  estado=ok
else
  estado=fallo
  # Sólo el código y la línea RESUMEN (ya limpia): el registro entero no sale del runner.
  echo "--- $paso: código $cod ---"
fi

echo "$paso: $estado (código $cod, ${seg} s) · ${linea}"
node scripts/nube-pasos.mjs apunta "$paso" "$estado" nube || true
echo "| $paso | $estado (código $cod, ${seg} s) | ${linea} |" >> "$resumen_run"
exit "$cod"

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
# fichero y en el registro sólo sale su línea «RESUMEN:» (y, si falla, sus
# últimas líneas de error).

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

linea=$(grep -E "RESUMEN:|^HTTP [0-9]+" "$registro" | tail -1 | sed 's/.*RESUMEN: *//' | tr '|' '/' | cut -c1-200)

if [ "$cod" -eq 0 ]; then
  estado=ok
else
  estado=fallo
  echo "--- $paso: código $cod; últimas líneas ---"
  grep -iE "error|fallo|aviso|falta|no se|resumen" "$registro" | tail -15 | cut -c1-240
fi

echo "$paso: $estado (código $cod, ${seg} s) · ${linea}"
node scripts/nube-pasos.mjs apunta "$paso" "$estado" nube || true
echo "| $paso | $estado (código $cod, ${seg} s) | ${linea} |" >> "$resumen_run"
exit "$cod"

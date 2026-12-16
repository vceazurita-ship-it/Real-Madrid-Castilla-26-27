# -*- coding: utf-8 -*-
"""El Excel por partes de los preparadores físicos, a JSON (16/12/2026).

Los preparadores mandan con el 10 Hz un Excel («raw_liga_castilla_por_partes.xlsx»):
hoja «Por parte», una fila por jugador y parte con el estado (Campo / Campo y banquillo /
Banquillo / No convocado (RTP)), los minutos y las métricas oficiales de Catapult de su
tiempo en el campo. Esto lo pasa a un JSON al lado del Excel (mismo nombre, .json) que lee
scripts/condicional/gps-partido.mjs (--catapult) para cuadrar sus distancias y minutos.

    python -I scripts/condicional/catapult-partes.py "<ruta del .xlsx>"

Celda vacía = sin dato (null), nunca cero. Sólo lee.
"""
import json
import sys
from pathlib import Path

import openpyxl

# Columna del Excel -> clave corta del JSON.
METRICAS = {
    "Player Load": "pl",
    "Vel Máx": "vmax",
    "Dist Total": "dist",
    "Dist 14-18": "d14",
    "Dist 18-21": "d18",
    "Dist 21-24": "d21",
    "Dist 24-28": "d24",
    "Dist>28 SPRINT": "d28",
    "Nº Esf>21": "e21",
    "Nº Esf>24": "e24",
    "Nº Esf>28": "e28",
    "Acc 2-3": "acc2",
    "Acc 3-4": "acc3",
    "Acc>4": "acc4",
    "Dec 2-3": "dec2",
    "Dec 3-4": "dec3",
    "Dec>-4": "dec4",
    "Acc Máx": "accMax",
    "Dec Máx": "decMax",
    "MP 25.5-55.5": "mp25",
    "MP>55.5": "mp55",
    "Esfuerzos Explosivos": "explosivos",
    "FC Media": "fcMedia",
    "FC Máx": "fcMax",
    "% FC Media": "fcMediaPct",
    "% FC Máx": "fcMaxPct",
}
SUMAN = {"pl", "dist", "d14", "d18", "d21", "d24", "d28", "e21", "e24", "e28", "acc2", "acc3", "acc4", "dec2", "dec3", "dec4", "mp25", "mp55", "explosivos"}
MAXIMO = {"vmax", "accMax", "fcMax", "fcMaxPct"}


def main(ruta: str) -> None:
    xlsx = Path(ruta)
    wb = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
    ws = wb["Por parte"]
    filas = ws.iter_rows(values_only=True)
    cab = [str(c or "").strip() for c in next(filas)]
    col = {c: i for i, c in enumerate(cab)}
    for falta in ("Partido", "Fecha", "player_id", "Jugador", "Parte", "Estado", "Min en campo"):
        if falta not in col:
            sys.exit(f"falta la columna «{falta}» en la hoja «Por parte»")
    partidos: dict = {}
    for f in filas:
        if not f or not f[col["Partido"]]:
            continue
        act = str(f[col["Partido"]])
        fecha = f[col["Fecha"]]
        p = partidos.setdefault(act, {"fecha": fecha.strftime("%Y-%m-%d") if hasattr(fecha, "strftime") else str(fecha)[:10], "jugadores": {}})
        pid = str(f[col["player_id"]])
        j = p["jugadores"].setdefault(pid, {"nombre": f[col["Jugador"]], "posicion": f[col.get("Posición", -1)] if "Posición" in col else None, "partes": {}})
        parte = 1 if str(f[col["Parte"]]).startswith("Primera") else 2
        num = lambda c: (float(f[col[c]]) if c in col and f[col[c]] not in (None, "") else None)
        verif = str(f[col["Tramo verificado"]] or "").strip() if "Tramo verificado" in col else ""
        j["partes"][parte] = {
            "estado": f[col["Estado"]],
            "min": num("Min en campo"),
            "entra": num("Entra (min)"),
            "sale": num("Sale (min)"),
            "verificado": True if verif.lower().startswith("s") else False if verif.lower().startswith("n") else None,
            **{k: num(c) for c, k in METRICAS.items()},
        }
    # El total del partido de cada jugador: sumas y máximos de sus partes en el campo.
    for p in partidos.values():
        for j in p["jugadores"].values():
            dentro = [x for x in j["partes"].values() if (x["min"] or 0) > 0]
            tot = {"min": round(sum(x["min"] or 0 for x in dentro), 2)}
            for k in METRICAS.values():
                vals = [x[k] for x in dentro if x[k] is not None]
                if not vals:
                    tot[k] = None
                elif k in SUMAN:
                    tot[k] = round(sum(vals), 2)
                elif k in MAXIMO:
                    tot[k] = round(max(vals), 2)
                else:  # medias: ponderadas por minutos
                    pesos = [(x[k], x["min"] or 0) for x in dentro if x[k] is not None]
                    m = sum(w for _, w in pesos)
                    tot[k] = round(sum(v * w for v, w in pesos) / m, 2) if m else None
            j["total"] = tot
            j["estados"] = [j["partes"].get(1, {}).get("estado"), j["partes"].get(2, {}).get("estado")]
    salida = xlsx.with_suffix(".json")
    salida.write_text(json.dumps({"fuente": xlsx.name, "partidos": partidos}, ensure_ascii=False), encoding="utf-8")
    print(f"RESUMEN: {len(partidos)} partidos, {sum(len(p['jugadores']) for p in partidos.values())} jugadores-partido en {salida.name}")


if __name__ == "__main__":
    main(sys.argv[1])

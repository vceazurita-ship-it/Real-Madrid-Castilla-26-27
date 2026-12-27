/**
 * SCOUT DE LA LIGA · DE LOS DOCUMENTOS A LO QUE SE PINTA (29/11/2026).
 *
 * Lo comparten las dos pantallas (/scout-liga y /scout-liga-equipos) y la
 * prueba en Node (`scripts/scout-liga-prueba.cjs`): recibe lo que bajan
 * `/api/data-analisis?scout=1` y los tres documentos de Opta, y devuelve
 * equipos, jugadores, fichas y comportamientos.
 */

import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import { aObjetos, num, type TablaOpta } from "@/lib/opta";

import { gruposDeOpta, cruzaJugadores, equiposDeLaLiga, type EquipoLiga, type JugadorLiga } from "./fuentes";
import { fichasDe, poblacionDe, type FichaJugador, type Poblacion } from "./jugadores";
import { fichasEquipos, partidosDeLaTemporada, type FichaEquipo } from "./equipos";
import type { PartidoCastilla } from "./familias";
import { equiposConFruto, type EquipoFruto } from "./que-da-puntos";
import { METRICA_POR_KEY, valorEnGrupo } from "@/lib/data-analisis/metricas";

export type CrudoScout = {
  wy: { jugadores: FilaJugador[]; partidos: FilaPartido[]; leidoEn?: string } | null;
  opJugadores: TablaOpta | null;
  opEquipos: TablaOpta | null;
  opPartidos: TablaOpta | null;
};

export type Scout = {
  equipos: EquipoLiga[];
  jugadores: JugadorLiga[];
  fichas: FichaJugador[];
  poblacion: Poblacion;
  fichasEquipo: FichaEquipo[];
  hayWyscout: boolean;
  hayOpta: boolean;
  /** Hasta qué día llega Opta (el último partido de `opta:partidos`), «AAAA-MM-DD». */
  optaHasta: string;
  /** Hasta qué día llegan los Team Stats de Wyscout. */
  wyHasta: string;
  /** Los partidos del Castilla de esta temporada (resultado de opta:partidos; xG de los Team Stats de Wyscout cuando ya está), para el balance contra cada familia de estilo. */
  partidosCastilla: PartidoCastilla[];
  /** Estilo y lo que saca cada equipo de los dos grupos (Opta), para «Qué da puntos». */
  frutos: EquipoFruto[];
};

export function montaScout(c: CrudoScout): Scout {
  const opJug = aObjetos(c.opJugadores);
  const opEq = aObjetos(c.opEquipos);
  const opPar = aObjetos(c.opPartidos);
  const wyJug = c.wy?.jugadores ?? [];
  const wyPar = partidosDeLaTemporada(c.wy?.partidos ?? []);
  const delGrupoWy = new Set(wyPar.map((p) => p.equipo));
  const equipos = equiposDeLaLiga(
    [...wyJug.filter((j) => j.temporada === "actual").map((j) => j.equipo), ...delGrupoWy],
    opEq.map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })).filter((e) => e.teamId),
    gruposDeOpta(opPar),
    delGrupoWy,
  );
  const jugadores = cruzaJugadores(wyJug, opJug, equipos);
  const nombreCastilla = equipos.find((e) => e.esCastilla)?.nombreWy ?? null;
  const defXg = METRICA_POR_KEY.get("xg");
  const defXgC = METRICA_POR_KEY.get("xgContra");
  const deWyscout: PartidoCastilla[] = nombreCastilla
    ? wyPar
        .filter((p) => p.equipo === nombreCastilla)
        .map((p) => ({
          fecha: p.fecha,
          rival: p.rival,
          golesFavor: p.golesFavor,
          golesContra: p.golesContra,
          xg: defXg ? valorEnGrupo(defXg, [p]) : null,
          xgContra: defXgC ? valorEnGrupo(defXgC, [p]) : null,
        }))
    : [];
  /*
  | 27/12/2026 (jueces, fútbol): «Cómo nos va» contaba resultados y puntos con
  | los Team Stats de Wyscout, que van un partido por detrás (el 1-3 en Huesca no
  | estaba: «1 punto en 3» cuando eran 4 en 4). Resultado y puntos salen de
  | opta:partidos; el xG de Wyscout se añade sólo si ese partido ya está allí
  | (mismo rival, un día de margen) y el balance lleva su propia base (conXg).
  */
  const castillaId = equipos.find((e) => e.esCastilla)?.teamId ?? null;
  const porTeamId = new Map(equipos.filter((e) => e.teamId).map((e) => [e.teamId as string, e]));
  const deOpta: PartidoCastilla[] = [];
  if (castillaId) {
    const porPartido = new Map<string, typeof opPar>();
    for (const f of opPar) {
      const k = String(f.partido ?? "");
      if (k) porPartido.set(k, [...(porPartido.get(k) ?? []), f]);
    }
    const dias = (a: string, b: string) => Math.abs(Date.parse(`${a.slice(0, 10)}T12:00:00Z`) - Date.parse(`${b.slice(0, 10)}T12:00:00Z`)) / 86_400_000;
    for (const filas of porPartido.values()) {
      if (filas.length !== 2) continue;
      const i = filas.findIndex((f) => String(f.teamId ?? "") === castillaId);
      if (i < 0) continue;
      const yo = filas[i];
      const otra = filas[1 - i];
      const gf = num(yo.GF) ?? num(yo.Goal);
      const gc = num(yo.GA) ?? num(otra.GF) ?? num(otra.Goal);
      const rivalEq = porTeamId.get(String(otra.teamId ?? ""));
      if (gf == null || gc == null || !rivalEq) continue;
      const rival = rivalEq.nombreWy ?? rivalEq.nombre;
      const fecha = String(yo.fecha ?? otra.fecha ?? "").slice(0, 10);
      const wy = deWyscout.find((p) => p.rival === rival && fecha && dias(p.fecha, fecha) <= 1);
      deOpta.push({ fecha, rival, golesFavor: gf, golesContra: gc, xg: wy?.xg ?? null, xgContra: wy?.xgContra ?? null });
    }
  }
  const partidosCastilla = deOpta.length ? deOpta : deWyscout;
  return {
    equipos,
    jugadores,
    fichas: fichasDe(jugadores),
    poblacion: poblacionDe(jugadores),
    fichasEquipo: fichasEquipos(equipos, wyPar, opEq),
    hayWyscout: wyJug.length > 0,
    hayOpta: opJug.length > 0,
    optaHasta: opPar.reduce((m, f) => (String(f.fecha ?? "") > m ? String(f.fecha ?? "") : m), "").slice(0, 10),
    wyHasta: wyPar.reduce((m, p) => (p.fecha > m ? p.fecha : m), ""),
    partidosCastilla,
    frutos: equiposConFruto(equipos, opEq, opPar),
  };
}

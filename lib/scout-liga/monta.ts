/**
 * SCOUT DE LA LIGA · DE LOS DOCUMENTOS A LO QUE SE PINTA (29/11/2026).
 *
 * Lo comparten las dos pantallas (/scout-liga y /scout-liga-equipos) y la
 * prueba en Node (`scripts/scout-liga-prueba.cjs`): recibe lo que bajan
 * `/api/data-analisis?scout=1` y los tres documentos de Opta, y devuelve
 * equipos, jugadores, fichas y comportamientos.
 */

import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import { aObjetos, type TablaOpta } from "@/lib/opta";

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
  /** Los partidos del Castilla de esta temporada (Team Stats de Wyscout), para el balance contra cada familia de estilo. */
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
  const partidosCastilla: PartidoCastilla[] = nombreCastilla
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

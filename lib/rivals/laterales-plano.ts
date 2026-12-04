/*
|--------------------------------------------------------------------------
| EL LATERAL RIVAL EN EL PLANO ATAQUE-DEFENSA (04/12/2026, idea de X)
|--------------------------------------------------------------------------
|
| «¿Sube y defiende, o deja la espalda?» Para saber qué banda del rival
| atacar en transición y a quién de los nuestros pedirle que fije o que corra
| a la espalda de su lateral.
|
| - Referencia: los laterales y carrileros (`puestoDe` = "LAT") de su grupo de
|   Primera RFEF con 630′ o más esta temporada. El grupo son los equipos de los
|   «Team Stats» de Wyscout de la competición principal (sólo hay los del grupo
|   del Castilla, que es el del rival de la semana). Si el rival no está entre
|   ellos, la referencia es la categoría entera, y se dice.
| - Índice de ataque = media de sus percentiles en centros/90, pases
|   progresivos/90 y toques en el área/90.
| - Índice de defensa = media de sus percentiles en duelos defensivos/90,
|   % de duelos defensivos ganados e interceptaciones/90.
| - Cuadrantes por la mediana del grupo en cada índice: completo, ofensivo,
|   defensivo y discreto.
| - Los laterales del rival salen aunque no lleguen a 630′ (con 270′, lo
|   mínimo para leer a uno), medidos contra el mismo grupo y marcados como
|   tendencia.
|
| Corre en el servidor (`/api/data-analisis?perfiles=`): sale una lista corta
| de puntos, no la categoría entera.
*/

import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import { puestoDe } from "@/lib/data-analisis/individual";
import { percentil } from "@/lib/data-analisis/metricas";
import { mismoEquipo } from "@/lib/data-analisis/nombres";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { MINUTOS_PARA_LEER } from "@/lib/rivals/perfil-wyscout";

export const MINUTOS_PLANO_LATERAL = 630;

export const METRICAS_ATAQUE = [
  { columna: "Centros/90", nombre: "centros/90" },
  { columna: "Pases progresivos/90", nombre: "pases progresivos/90" },
  { columna: "Toques en el área de penalti/90", nombre: "toques en el área/90" },
] as const;

export const METRICAS_DEFENSA = [
  { columna: "Duelos defensivos/90", nombre: "duelos defensivos/90" },
  { columna: "Duelos defensivos ganados, %", nombre: "% de duelos defensivos ganados" },
  { columna: "Interceptaciones/90", nombre: "interceptaciones/90" },
] as const;

export type Cuadrante = "completo" | "ofensivo" | "defensivo" | "discreto";

export const CUADRANTES: Record<Cuadrante, { titulo: string; lectura: string }> = {
  completo: { titulo: "Completo", lectura: "sube y defiende" },
  ofensivo: { titulo: "Ofensivo", lectura: "sube mucho y defiende poco: atacar su espalda" },
  defensivo: { titulo: "Defensivo", lectura: "se queda y defiende: poco que ganar a su espalda" },
  discreto: { titulo: "Discreto", lectura: "ni sube ni defiende por encima del grupo" },
};

export type PuntoLateral = {
  jugador: string;
  equipo: string;
  /** La sigla de Wyscout («LB»). */
  posicion: string;
  minutos: number;
  ataque: number;
  defensa: number;
  /** Del equipo que se está mirando. */
  suyo: boolean;
  /** Suyo con menos de 630′: tendencia, no entra en la referencia. */
  corto: boolean;
};

export type PlanoLaterales = {
  /** Cuántos laterales forman la referencia. */
  referencia: number;
  /** «su grupo» o «la categoría». */
  ambito: "grupo" | "categoria";
  medianaAtaque: number;
  medianaDefensa: number;
  puntos: PuntoLateral[];
};

const mediana = (v: number[]) => {
  if (!v.length) return 50;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

export function cuadranteDe(p: { ataque: number; defensa: number }, plano: Pick<PlanoLaterales, "medianaAtaque" | "medianaDefensa">): Cuadrante {
  const arriba = p.defensa >= plano.medianaDefensa;
  const derecha = p.ataque >= plano.medianaAtaque;
  return derecha && arriba ? "completo" : derecha ? "ofensivo" : arriba ? "defensivo" : "discreto";
}

/** Con menos referencia que ésta, el plano no se dibuja. */
const REFERENCIA_MINIMA = 8;

export function planoLaterales(jugadores: FilaJugador[], equipo: string, partidosDelGrupo: FilaPartido[]): PlanoLaterales | null {
  const laterales = jugadores.filter((j) => j.temporada === "actual" && j.minutos > 0 && puestoDe(j.posicion) === "LAT");
  const suyos = laterales.filter((j) => mismoClub(j.equipo, equipo) && j.minutos >= MINUTOS_PARA_LEER);
  if (!suyos.length) return null;

  const delGrupo = [...new Set(partidosDelGrupo.map((p) => p.equipo))];
  const enGrupo = delGrupo.some((n) => mismoEquipo(n, equipo) || mismoClub(n, equipo));
  const ambito: PlanoLaterales["ambito"] = enGrupo ? "grupo" : "categoria";

  const referencia = laterales.filter(
    (j) => j.minutos >= MINUTOS_PLANO_LATERAL && (!enGrupo || delGrupo.some((n) => mismoEquipo(n, j.equipo))),
  );
  if (referencia.length < REFERENCIA_MINIMA) return null;

  const muestras = new Map<string, number[]>();
  for (const m of [...METRICAS_ATAQUE, ...METRICAS_DEFENSA]) {
    muestras.set(m.columna, referencia.map((j) => j.datos[m.columna]).filter((v) => Number.isFinite(v)));
  }

  const indice = (j: FilaJugador, metricas: readonly { columna: string }[]) => {
    const ps = metricas
      .map((m) => {
        const v = j.datos[m.columna];
        return Number.isFinite(v) ? percentil(v, muestras.get(m.columna) ?? [], true) : null;
      })
      .filter((p): p is number => p !== null);
    return ps.length ? Math.round(ps.reduce((s, x) => s + x, 0) / ps.length) : null;
  };

  const punto = (j: FilaJugador): PuntoLateral | null => {
    const ataque = indice(j, METRICAS_ATAQUE);
    const defensa = indice(j, METRICAS_DEFENSA);
    if (ataque === null || defensa === null) return null;
    const suyo = mismoClub(j.equipo, equipo);
    return {
      jugador: j.jugador,
      equipo: j.equipo,
      posicion: j.posicion.split(",")[0].trim(),
      minutos: Math.round(j.minutos),
      ataque,
      defensa,
      suyo,
      corto: suyo && j.minutos < MINUTOS_PLANO_LATERAL,
    };
  };

  const enRef = new Set(referencia);
  const deRef = referencia.map(punto).filter((p): p is PuntoLateral => p !== null);
  const suyosFuera = suyos.filter((j) => !enRef.has(j)).map(punto).filter((p): p is PuntoLateral => p !== null);

  return {
    referencia: deRef.length,
    ambito,
    medianaAtaque: mediana(deRef.map((p) => p.ataque)),
    medianaDefensa: mediana(deRef.map((p) => p.defensa)),
    puntos: [...deRef, ...suyosFuera],
  };
}

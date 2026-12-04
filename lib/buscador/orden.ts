/*
| ORDENAR LA LISTA DEL BUSCADOR (04/12/2026): además del índice, por edad,
| minutos, cualquier bloque del perfil o cualquier métrica (su percentil en su
| liga, para que se pueda comparar entre ligas), de mayor a menor o al revés.
| Claves: "indice", "parecido", "edad", "min", "b:<bloque>", "m:<métrica>";
| en equipos, "indice", "pj", "f:<perfil>", "m:<métrica>".
*/

import { METRICAS_EQUIPO, METRICAS_JUGADOR, PERFILES, PERFILES_EQUIPO, type Resultado, type ResultadoEquipo, type Rol } from "@/lib/buscador/modelo";

export type Orden = { k: string; asc: boolean };
export const ORDEN_BASE: Orden = { k: "indice", asc: false };

export type OpcionOrden = { k: string; nombre: string; grupo: string };

export function opcionesJugador(rol: Rol | null, parecidos: boolean): OpcionOrden[] {
  const out: OpcionOrden[] = [];
  if (parecidos) out.push({ k: "parecido", nombre: "Parecido", grupo: "General" });
  out.push({ k: "indice", nombre: "Índice", grupo: "General" }, { k: "edad", nombre: "Edad", grupo: "General" }, { k: "min", nombre: "Minutos", grupo: "General" });
  if (rol) for (const b of PERFILES[rol]) out.push({ k: `b:${b.k}`, nombre: b.nombre, grupo: "Bloques del perfil" });
  for (const m of METRICAS_JUGADOR) out.push({ k: `m:${m.k}`, nombre: m.nombre, grupo: "Métricas (percentil en su liga)" });
  return out;
}

export function opcionesEquipo(): OpcionOrden[] {
  return [
    { k: "indice", nombre: "Índice", grupo: "General" },
    { k: "pj", nombre: "Partidos", grupo: "General" },
    ...PERFILES_EQUIPO.map((p) => ({ k: `f:${p.k}`, nombre: p.nombre, grupo: "Perfiles de juego" })),
    ...METRICAS_EQUIPO.map((m) => ({ k: `m:${m.id}`, nombre: m.nombre, grupo: "Métricas (percentil en su liga)" })),
  ];
}

/** El valor por el que se ordena (null = sin dato: va siempre al final). */
export function valorJugador(r: Resultado, k: string, parecido?: Map<string, number>): number | null {
  if (k === "indice") return r.ajustado;
  if (k === "parecido") return parecido?.get(r.j.id) ?? null;
  if (k === "edad") return r.j.edad;
  if (k === "min") return r.j.min;
  if (k.startsWith("b:")) return r.bloques.find((b) => b.k === k.slice(2))?.p ?? null;
  if (k.startsWith("m:")) return r.pcts[k.slice(2)] ?? null;
  return null;
}

export function valorEquipo(r: ResultadoEquipo, k: string): number | null {
  if (k === "indice") return r.ajustado;
  if (k === "pj") return r.pj;
  if (k.startsWith("f:")) return r.perfiles.find((p) => p.k === k.slice(2))?.p ?? null;
  if (k.startsWith("m:")) return r.pcts[k.slice(2)] ?? null;
  return null;
}

export function ordena<T>(xs: T[], valor: (x: T) => number | null, asc: boolean): T[] {
  return xs
    .map((x, i) => ({ x, i, v: valor(x) }))
    .sort((a, b) => {
      if (a.v == null && b.v == null) return a.i - b.i;
      if (a.v == null) return 1;
      if (b.v == null) return -1;
      return (asc ? a.v - b.v : b.v - a.v) || a.i - b.i;
    })
    .map((o) => o.x);
}

/** La cifra corta que sale bajo el número grande de la fila cuando no se ordena por el índice. */
export function rotuloValor(k: string, v: number | null): string | undefined {
  if (k === "indice") return undefined;
  if (v == null) return "sin dato";
  if (k === "parecido") return `${Math.round(v * 100)} % par.`;
  if (k === "edad") return `${v} años`;
  if (k === "min") return `${v}′`;
  if (k === "pj") return `${v} PJ`;
  return `P${Math.round(v)}`;
}

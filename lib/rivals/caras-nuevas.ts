/**
 * CARAS NUEVAS EN EL ONCE RIVAL (/rivals, 07/12/2026, idea de X).
 *
 * En sus 2 últimos partidos, quién ha sido titular:
 * - por PRIMERA VEZ esta temporada con este equipo (nunca antes GS = 1), o
 * - VOLVIENDO tras 3 o más partidos seguidos de su equipo sin jugar ni un minuto.
 * Para que no se prepare el partido con el once de hace un mes.
 *
 * Fuentes (Opta, toda la categoría):
 * - `opta:partidos` (equipo × partido): fecha y rival de cada partido.
 * - `opta:jugadores-partidos` (jugador × partido): GS (1 = titular), Min,
 *   Goal, Ast, ExpG, xA, TouchOpBox. No trae conducciones progresivas.
 * - `opta:jugadores`: el puesto de cada uno (el que más ha jugado), para la
 *   media del puesto en la liga.
 *
 * Por 90: lo hecho con ESTE equipo toda la temporada. Media del puesto: suma
 * de toda la categoría (sin porteros) entre la suma de minutos, de los que
 * llevan 270′ o más en ese puesto.
 *
 * Con menos de 3 partidos de su equipo antes, no se marca a nadie (en las
 * primeras jornadas todos serían «nuevos»).
 */

import { num, PUESTO_OPTA, type Celda } from "@/lib/opta";

type Fila = Record<string, Celda>;

export const PARTIDOS_RECIENTES = 2;
export const AUSENCIA_MINIMA = 3;
export const MINUTOS_MEDIA_PUESTO = 270;

export type Cifras = { min: number; goles: number; asist: number; xg: number; xa: number; area: number };
export type Por90 = { xg: number; xa: number; area: number; ga: number };

export type CaraNueva = {
  playerId: string;
  jugador: string;
  /** Puesto en castellano («Central», «Extremo derecho»…), vacío si Opta no lo da. */
  puesto: string;
  motivo: "debut" | "primera" | "vuelve";
  /** Partidos seguidos de su equipo sin jugar antes de volver (sólo «vuelve»). */
  ausente: number;
  /** El partido en que entra (el primero de los recientes en que es titular). */
  desde: { fecha: string; rival: string };
  /** Lo hecho en los recientes que jugó. */
  aporte: Cifras;
  partidos: number;
  /** Su temporada con este equipo, por 90 (null con menos de 90′). */
  suyo90: Por90 | null;
  minutosTemporada: number;
  /** La media de su puesto en la categoría, por 90 (null si no hay muestra). */
  puesto90: Por90 | null;
};

export type LecturaCaras = {
  lista: CaraNueva[];
  recientes: { partido: string; fecha: string; rival: string }[];
  /** Por qué no hay lista, si no la hay. */
  motivo: string;
};

const vacias = (): Cifras => ({ min: 0, goles: 0, asist: 0, xg: 0, xa: 0, area: 0 });

function suma(c: Cifras, f: Fila) {
  c.min += num(f.Min) ?? 0;
  c.goles += num(f.Goal) ?? 0;
  c.asist += num(f.Ast) ?? 0;
  c.xg += num(f.ExpG) ?? 0;
  c.xa += num(f.xA) ?? 0;
  c.area += num(f.TouchOpBox) ?? 0;
}

const a90 = (c: Cifras): Por90 | null =>
  c.min >= 90
    ? { xg: (c.xg / c.min) * 90, xa: (c.xa / c.min) * 90, area: (c.area / c.min) * 90, ga: ((c.goles + c.asist) / c.min) * 90 }
    : null;

export const puestoEs = (p: string) => PUESTO_OPTA[p] ?? "";

export function carasNuevas(teamId: string, partidos: Fila[], jugPartidos: Fila[], jugadores: Fila[]): LecturaCaras {
  /* Sus partidos, en orden, con su rival. */
  const porPartido = new Map<string, Fila[]>();
  for (const f of partidos) {
    const id = String(f.partido ?? "");
    if (!id) continue;
    const l = porPartido.get(id) ?? [];
    l.push(f);
    porPartido.set(id, l);
  }
  const suyos = [...porPartido.entries()]
    .filter(([, l]) => l.some((f) => String(f.teamId ?? "") === teamId))
    .map(([partido, l]) => ({
      partido,
      fecha: String(l.find((f) => String(f.teamId ?? "") === teamId)?.fecha ?? "").slice(0, 10),
      rival: String(l.find((f) => String(f.teamId ?? "") !== teamId)?.equipo ?? ""),
    }))
    .filter((p) => p.fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.partido.localeCompare(b.partido));

  const recientes = suyos.slice(-PARTIDOS_RECIENTES);
  if (suyos.length < PARTIDOS_RECIENTES + AUSENCIA_MINIMA) {
    return { lista: [], recientes, motivo: `Lleva ${suyos.length} partidos en Opta: hacen falta ${PARTIDOS_RECIENTES + AUSENCIA_MINIMA} para saber quién es nuevo.` };
  }
  const indice = new Map(suyos.map((p, i) => [p.partido, i] as const));
  const primeroReciente = suyos.length - PARTIDOS_RECIENTES;

  /* Cada jugador del equipo: en qué partidos jugó y en cuáles fue titular. */
  type Acum = { jugador: string; jugo: Map<number, Fila>; titular: Set<number>; temporada: Cifras };
  const delEquipo = new Map<string, Acum>();
  for (const f of jugPartidos) {
    if (String(f.teamId ?? "") !== teamId) continue;
    const i = indice.get(String(f.partido ?? ""));
    const id = String(f.playerId ?? "");
    if (i == null || !id || !((num(f.Min) ?? 0) > 0)) continue;
    const a = delEquipo.get(id) ?? { jugador: "", jugo: new Map(), titular: new Set(), temporada: vacias() };
    if (f.jugador) a.jugador = String(f.jugador);
    a.jugo.set(i, f);
    if (num(f.GS) === 1) a.titular.add(i);
    suma(a.temporada, f);
    delEquipo.set(id, a);
  }

  /* Puesto de cada uno y media por puesto en la categoría (sin porteros). */
  const puestoDe = new Map<string, string>();
  for (const f of jugadores) {
    const p = puestoEs(String(f.puesto ?? ""));
    if (p) puestoDe.set(String(f.playerId ?? ""), p);
  }
  const porJugador = new Map<string, Cifras>();
  for (const f of jugPartidos) {
    const id = String(f.playerId ?? "");
    if (!id || !((num(f.Min) ?? 0) > 0)) continue;
    const c = porJugador.get(id) ?? vacias();
    suma(c, f);
    porJugador.set(id, c);
  }
  const porPuesto = new Map<string, Cifras>();
  for (const [id, c] of porJugador) {
    const p = puestoDe.get(id);
    if (!p || p === "Portero" || c.min < MINUTOS_MEDIA_PUESTO) continue;
    const t = porPuesto.get(p) ?? vacias();
    t.min += c.min;
    t.goles += c.goles;
    t.asist += c.asist;
    t.xg += c.xg;
    t.xa += c.xa;
    t.area += c.area;
    porPuesto.set(p, t);
  }

  const lista: CaraNueva[] = [];
  for (const [playerId, a] of delEquipo) {
    const entra = [...a.titular].filter((i) => i >= primeroReciente).sort((x, y) => x - y)[0];
    if (entra == null) continue;
    const antesTitular = [...a.titular].some((i) => i < entra);
    const antesJugo = [...a.jugo.keys()].some((i) => i < entra);
    let ausente = 0;
    for (let i = entra - 1; i >= 0 && !a.jugo.has(i); i--) ausente++;

    let motivo: CaraNueva["motivo"] | null = null;
    if (!antesJugo) motivo = "debut";
    else if (ausente >= AUSENCIA_MINIMA) motivo = "vuelve";
    else if (!antesTitular) motivo = "primera";
    if (!motivo) continue;

    const aporte = vacias();
    let jugados = 0;
    for (let i = primeroReciente; i < suyos.length; i++) {
      const f = a.jugo.get(i);
      if (!f) continue;
      suma(aporte, f);
      jugados++;
    }
    const puesto = puestoDe.get(playerId) ?? "";
    const tp = porPuesto.get(puesto);
    lista.push({
      playerId,
      jugador: a.jugador || playerId,
      puesto,
      motivo,
      ausente: motivo === "vuelve" ? ausente : 0,
      desde: { fecha: suyos[entra].fecha, rival: suyos[entra].rival },
      aporte,
      partidos: jugados,
      suyo90: a90(a.temporada),
      minutosTemporada: a.temporada.min,
      puesto90: tp ? a90(tp) : null,
    });
  }

  lista.sort(
    (x, y) =>
      y.aporte.goles + y.aporte.asist - (x.aporte.goles + x.aporte.asist) ||
      y.aporte.xg + y.aporte.xa - (x.aporte.xg + x.aporte.xa) ||
      y.aporte.min - x.aporte.min,
  );
  return {
    lista,
    recientes,
    motivo: lista.length ? "" : `Repite caras: en sus ${PARTIDOS_RECIENTES} últimos partidos nadie ha sido titular por primera vez ni ha vuelto tras ${AUSENCIA_MINIMA} o más sin jugar.`,
  };
}

/** «Primera titularidad», «Debuta» o «Vuelve tras 4 sin jugar». */
export function textoMotivo(c: CaraNueva): string {
  if (c.motivo === "debut") return "Debuta";
  if (c.motivo === "primera") return "Primera titularidad";
  return `Vuelve tras ${c.ausente} sin jugar`;
}

/*
| MINUTOS DE LA TEMPORADA DESDE OPTA (07/12/2026, jueces: «Base: 1150′ en
| BeSoccer» con BeSoccer bloqueado desde el 02/12, un dato congelado). Por
| jugador del equipo, sus minutos y partidos jugados en `opta:jugadores-partidos`,
| y la fecha del último partido del equipo que entra en la cuenta.
*/
export type MinutosOpta = { playerId: string; jugador: string; minutos: number; partidos: number };

export function minutosTemporada(teamId: string, partidos: Fila[], jugPartidos: Fila[]): { lista: MinutosOpta[]; ultimo: string } {
  const porId = new Map<string, MinutosOpta>();
  const contados = new Set<string>();
  for (const f of jugPartidos) {
    if (String(f.teamId ?? "") !== teamId) continue;
    const id = String(f.playerId ?? "");
    const min = num(f.Min) ?? 0;
    if (!id || !(min > 0)) continue;
    contados.add(String(f.partido ?? ""));
    const a = porId.get(id) ?? { playerId: id, jugador: "", minutos: 0, partidos: 0 };
    if (f.jugador) a.jugador = String(f.jugador);
    a.minutos += min;
    a.partidos += 1;
    porId.set(id, a);
  }
  let ultimo = "";
  for (const f of partidos) {
    if (String(f.teamId ?? "") !== teamId || !contados.has(String(f.partido ?? ""))) continue;
    const fecha = String(f.fecha ?? "").slice(0, 10);
    if (fecha > ultimo) ultimo = fecha;
  }
  const lista = [...porId.values()].map((m) => ({ ...m, jugador: m.jugador || m.playerId, minutos: Math.round(m.minutos) }));
  return { lista, ultimo };
}

/*
| LOS FIJOS DE SUS ÚLTIMOS PARTIDOS (14/12/2026, 3.ª vuelta, fútbol): para
| decir quién juega siempre y no está en el once probable marcado («Víctor
| García, 877′ en 10 de sus 12 últimos partidos (Opta), fuera de tu once
| probable»). Misma tabla de Opta que «Quién crea la amenaza».
*/
export const PARTIDOS_FIJOS = 12;

export type FijoReciente = { playerId: string; jugador: string; minutos: number; jugados: number; titular: number; de: number };

export function fijosRecientes(teamId: string, partidos: Fila[], jugPartidos: Fila[], n = PARTIDOS_FIJOS): FijoReciente[] {
  const fechaDe = new Map<string, string>();
  for (const f of partidos) {
    if (String(f.teamId ?? "") !== teamId) continue;
    const id = String(f.partido ?? "");
    const fecha = String(f.fecha ?? "").slice(0, 10);
    if (id && fecha) fechaDe.set(id, fecha);
  }
  const ultimos = new Set([...fechaDe.entries()].sort((a, b) => b[1].localeCompare(a[1]) || b[0].localeCompare(a[0])).slice(0, n).map(([id]) => id));
  const de = ultimos.size;
  const porId = new Map<string, FijoReciente>();
  for (const f of jugPartidos) {
    if (String(f.teamId ?? "") !== teamId || !ultimos.has(String(f.partido ?? ""))) continue;
    const id = String(f.playerId ?? "");
    const min = num(f.Min) ?? 0;
    if (!id || !(min > 0)) continue;
    const a = porId.get(id) ?? { playerId: id, jugador: "", minutos: 0, jugados: 0, titular: 0, de };
    if (f.jugador) a.jugador = String(f.jugador);
    a.minutos += min;
    a.jugados += 1;
    if (num(f.GS) === 1) a.titular += 1;
    porId.set(id, a);
  }
  /* Fijo: juega en dos de cada tres y con la mitad o más de los minutos posibles. */
  return [...porId.values()]
    .map((a) => ({ ...a, jugador: a.jugador || a.playerId, minutos: Math.round(a.minutos) }))
    .filter((a) => de >= 5 && a.jugados >= Math.ceil((de * 2) / 3) && a.minutos >= de * 45)
    .sort((a, b) => b.minutos - a.minutos);
}

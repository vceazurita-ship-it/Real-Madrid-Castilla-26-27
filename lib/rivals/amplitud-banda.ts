/**
 * AMPLITUD POR BANDA (Scout colectivo, 18/11/2026; idea de X: «si su extremo
 * se mete dentro, ¿quién le da la amplitud por esa banda?»).
 *
 * Con el evento a evento de Opta de sus partidos (`opta:directo:<partido>`):
 * los toques del rival en el último tercio por el carril exterior (x > 66 e
 * y < 20, su banda derecha, o y > 80, su izquierda; la y de Opta tiene el 0 en
 * la banda DERECHA del que ataca) y de quién son.
 *
 * El extremo y el lateral de cada banda salen del once de CADA partido: entre
 * los titulares con toques bastantes, el lateral es el defensa (puesto de Opta
 * «Defender») que más abierto juega por ese lado y los extremos, TODOS los de
 * más arriba (centrocampistas o delanteros) cuya y media cae en el tercio de
 * esa banda (puede haber dos: 01/12/2026). Quien entra desde el banquillo con
 * su y media en el tercio de una banda hace de extremo (o de lateral si es
 * defensa y el lateral de esa banda se fue). El resto de toques son «otros».
 *
 * Funciones puras: ni una cifra aquí (el repositorio es público).
 */

import { esToque, type EventoDirecto, type JugadorDirecto } from "@/lib/opta-directo-mapas";
import type { Puesto } from "@/lib/rivals/papeles-opta";

/** Último tercio. */
export const X_MIN = 66;
/** Carril exterior: y < 20 (su derecha) o y > 80 (su izquierda). */
export const Y_DERECHA = 20;
export const Y_IZQUIERDA = 80;
/** Si el lateral se lleva más de esta parte de los toques, él da la amplitud. */
export const UMBRAL_LATERAL = 0.5;
/** A menos de esto (en parte del total) el uno del otro, se la reparten. */
export const REPARTO = 0.08;
/** Partidos más recientes que se leen (cada uno pesa ~0,3 MB). */
export const MAX_PARTIDOS = 8;
/** Toques mínimos en el partido para fiarse de la y media de un jugador. */
const MIN_TOQUES = 10;
/** La y media tiene que caer en el tercio de su banda. */
const TERCIO = 100 / 3;

export type Lado = "derecha" | "izquierda";
export type Rol = "extremo" | "lateral" | "otro";

export type ToqueBanda = { x: number; y: number; lado: Lado; rol: Rol; jugadorId: string; nombre: string; partido: string; minuto: number };

export type PartidoBanda = { partido: string; fecha: string; eventos: EventoDirecto[]; jugadores: JugadorDirecto[] };

export type Quien = { nombre: string; toques: number };

export type Banda = {
  lado: Lado;
  total: number;
  extremo: number;
  lateral: number;
  otros: number;
  /** Partes del total (0-1). */
  pctExtremo: number;
  pctLateral: number;
  /** Quién ha hecho de extremo / lateral en esa banda, de más a menos toques en el carril. */
  extremos: Quien[];
  laterales: Quien[];
  /** El lateral se lleva más de la mitad de los toques del carril. */
  daLateral: boolean;
  /** Lateral y extremo se la reparten (a menos de 8 puntos el uno del otro). */
  reparto: boolean;
};

export type AmplitudBanda = { partidos: number; derecha: Banda; izquierda: Banda; toques: ToqueBanda[] };

const DEFENSA = "Defender";
const PORTERO = "Goalkeeper";
const esDeArriba = (p: string) => p !== DEFENSA && p !== PORTERO && p !== "" && p !== "Substitute";

const lado = (y: number): Lado | null => (y < Y_DERECHA ? "derecha" : y > Y_IZQUIERDA ? "izquierda" : null);

/** Lo abierto que juega por un lado: cuanto más, mejor (derecha = y baja). */
const apertura = (yMedia: number, l: Lado) => (l === "derecha" ? TERCIO - yMedia : yMedia - (100 - TERCIO));

/** Los papeles de un partido: jugadorId → (lado, rol). */
function papeles(p: PartidoBanda, teamId: string, puestos?: Map<string, Puesto>): Map<string, { lado: Lado; rol: Exclude<Rol, "otro"> }> {
  const suma = new Map<string, { s: number; n: number }>();
  for (const e of p.eventos) {
    if (e.teamId !== teamId || !e.jugadorId || !esToque(e)) continue;
    const a = suma.get(e.jugadorId) ?? { s: 0, n: 0 };
    a.s += e.y;
    a.n += 1;
    suma.set(e.jugadorId, a);
  }
  const yMedia = (id: string) => {
    const a = suma.get(id);
    return a && a.n >= MIN_TOQUES ? a.s / a.n : null;
  };
  const suyos = p.jugadores.filter((j) => j.teamId === teamId && j.id);
  const titulares = suyos.filter((j) => j.titular);
  const suplentes = suyos.filter((j) => !j.titular && j.minutos > 0);
  const salida = new Map<string, { lado: Lado; rol: Exclude<Rol, "otro"> }>();

  /* La y media de quien entra: con pocos toques vale igual (no hay otra cosa). */
  const yDe = (id: string) => yMedia(id) ?? (suma.get(id)?.n ? suma.get(id)!.s / suma.get(id)!.n : null);
  /* Cada uno, en la banda en la que más abierto juega (si cae en el tercio de alguna). */
  const bandaDe = (y: number): { l: Lado; a: number } | null => {
    for (const l of ["derecha", "izquierda"] as Lado[]) {
      const a = apertura(y, l);
      if (a > 0) return { l, a };
    }
    return null;
  };

  /*
  | 04/12/2026 (el analista: «interpretas a laterales como extremos y a centrales
  | como laterales»): primero, quien tiene puesto de temporada en Opta. Lateral
  | y extremo por su puesto (el lado, el de su puesto; el extremo, el de su y
  | media si cambia de banda); centrales, medios y puntas nunca son ni lateral
  | ni extremo. Las reglas por la y media de abajo, sólo para los que no lo tienen.
  */
  const conocidos = new Set<string>();
  for (const j of [...titulares, ...suplentes]) {
    const P = puestos?.get(j.id);
    if (!P) continue;
    conocidos.add(j.id);
    const y = yDe(j.id);
    const b = y == null ? null : bandaDe(y);
    if (P.clase === "lateral") {
      const l = P.lado ?? b?.l;
      if (l) salida.set(j.id, { lado: l, rol: "lateral" });
    } else if (P.clase === "extremo") {
      const l = b?.l ?? P.lado;
      if (l) salida.set(j.id, { lado: l, rol: "extremo" });
    }
  }
  /* Sólo cuenta el lateral conocido que ha tocado balón (revisión 04/12: un suplente sin minutos dejaba sin lateral la banda del titular). */
  const hayLateralConocido = (l: Lado) => [...salida.entries()].some(([id, x]) => x.lado === l && x.rol === "lateral" && yDe(id) != null);
  for (const l of ["derecha", "izquierda"] as Lado[]) {
    /* El lateral: el defensa titular que más abierto juega por ese lado (uno por banda). */
    if (hayLateralConocido(l)) continue;
    let lat: { j: JugadorDirecto; a: number } | null = null;
    for (const j of titulares) {
      if (j.puesto !== DEFENSA || salida.has(j.id) || conocidos.has(j.id)) continue;
      const y = yMedia(j.id);
      if (y == null) continue;
      const a = apertura(y, l);
      if (a > 0 && (!lat || a > lat.a)) lat = { j, a };
    }
    if (lat) salida.set(lat.j.id, { lado: l, rol: "lateral" });
  }

  /*
  | 01/12/2026 (el analista: «faltan los que de verdad juegan de extremo… en el
  | Jaén Keita no sale»): por una banda puede haber DOS de arriba abiertos (el
  | Jaén juega con Serrano pegado a la cal y Keita por delante, los dos en la
  | izquierda). Antes sólo se elegía uno y el otro caía en «otros». Ahora es
  | extremo todo titular de arriba cuya y media cae en el tercio de esa banda.
  */
  for (const j of titulares) {
    if (!esDeArriba(j.puesto) || salida.has(j.id) || conocidos.has(j.id)) continue;
    const y = yMedia(j.id);
    const b = y == null ? null : bandaDe(y);
    if (b) salida.set(j.id, { lado: b.l, rol: "extremo" });
  }

  /* Los cambios: el que entra abierto por una banda hace de lateral (si es defensa) o de extremo (si es de arriba), sea cual sea el puesto del que sale. */
  for (const s of suplentes) {
    if (salida.has(s.id) || conocidos.has(s.id) || s.puesto === PORTERO) continue;
    const y = yDe(s.id);
    const b = y == null ? null : bandaDe(y);
    if (!b) continue;
    if (s.puesto === DEFENSA) {
      /* Sólo si el lateral de esa banda se fue: si no, es un central abierto o un tercer defensa. */
      const hayLateral = titulares.some((t) => t.minutos >= 85 && salida.get(t.id)?.lado === b.l && salida.get(t.id)?.rol === "lateral");
      if (!hayLateral) salida.set(s.id, { lado: b.l, rol: "lateral" });
    } else if (esDeArriba(s.puesto) || s.puesto === "Substitute") salida.set(s.id, { lado: b.l, rol: "extremo" });
  }
  return salida;
}

function banda(l: Lado, toques: ToqueBanda[]): Banda {
  const suyos = toques.filter((t) => t.lado === l);
  const cuenta = (r: Rol) => suyos.filter((t) => t.rol === r).length;
  const quienes = (r: Rol): Quien[] => {
    const m = new Map<string, Quien>();
    for (const t of suyos)
      if (t.rol === r) {
        const q = m.get(t.jugadorId) ?? { nombre: t.nombre, toques: 0 };
        q.toques += 1;
        m.set(t.jugadorId, q);
      }
    return [...m.values()].sort((a, b) => b.toques - a.toques);
  };
  const total = suyos.length;
  const extremo = cuenta("extremo");
  const lateral = cuenta("lateral");
  return {
    lado: l,
    total,
    extremo,
    lateral,
    otros: total - extremo - lateral,
    pctExtremo: total ? extremo / total : 0,
    pctLateral: total ? lateral / total : 0,
    extremos: quienes("extremo"),
    laterales: quienes("lateral"),
    /* 04/12/2026: se compara el lateral con el extremo (no con el total, que lleva a los «otros»): da la amplitud el que más toca por fuera. */
    /* Revisión 04/12: además, un mínimo propio (con un extremo que no toca nada y un 10 % del lateral, la frase decía que la amplitud era suya). */
    daLateral: total > 0 && (lateral / total > UMBRAL_LATERAL || (lateral / total >= extremo / total + REPARTO && lateral / total >= 0.25)),
    reparto: total > 0 && Math.abs(lateral - extremo) / total < REPARTO && lateral / total >= 0.15 && extremo / total >= 0.15,
  };
}

export function amplitudBanda(partidos: PartidoBanda[], teamId: string, puestos?: Map<string, Puesto>): AmplitudBanda | null {
  const toques: ToqueBanda[] = [];
  let conDatos = 0;
  for (const p of partidos) {
    const roles = papeles(p, teamId, puestos);
    const nombres = new Map(p.jugadores.map((j) => [j.id, j.nombre]));
    let alguno = false;
    for (const e of p.eventos) {
      if (e.teamId !== teamId || !esToque(e) || e.x <= X_MIN) continue;
      const l = lado(e.y);
      if (!l) continue;
      alguno = true;
      const papel = roles.get(e.jugadorId);
      toques.push({
        x: e.x,
        y: e.y,
        lado: l,
        rol: papel && papel.lado === l ? papel.rol : "otro",
        jugadorId: e.jugadorId,
        nombre: nombres.get(e.jugadorId) ?? "",
        partido: p.partido,
        minuto: e.minuto,
      });
    }
    if (alguno) conDatos += 1;
  }
  if (!toques.length) return null;
  return { partidos: conDatos, derecha: banda("derecha", toques), izquierda: banda("izquierda", toques), toques };
}

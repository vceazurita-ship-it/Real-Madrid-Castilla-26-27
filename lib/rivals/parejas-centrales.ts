/**
 * QUÉ PAREJA DE CENTRALES PONE Y CUÁNTO LE LLEGAN CON CADA UNA (Ficha del
 * rival, 01/01/2027, idea de X).
 *
 * De sus últimos partidos con evento a evento de Opta (`opta:directo:<partido>`):
 *
 * - Quién es central en cada partido: el que lo es por su puesto DETALLADO de
 *   la temporada (`opta:jugadores`, `puestosDeTemporada`), salvo que ese día
 *   Opta le ponga de medio o delantero, o toque pegado a la cal (jugó de
 *   lateral). Si entre los titulares salen menos de dos, se completa con los
 *   defensas titulares que más por dentro tocan (tercio central).
 * - Cuándo está en el campo: titular desde el 0 o desde su cambio, hasta su
 *   cambio, su roja o el final (`marcas`); sin esas marcas, con sus minutos.
 * - El partido se corta en cada entrada o salida de un central. En cada trozo,
 *   los que hay forman la pareja (dos) o el trío (tres): a ella van los
 *   minutos, los remates y el xG del contrario de ese trozo. Con uno, o con
 *   cuatro o más, el trozo no es de nadie, pero sí cuenta en la media.
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import { relojDe } from "@/lib/duelos-con-sin-sociedad";
import { esToque, type EventoDirecto, type JugadorDirecto } from "@/lib/opta-directo-mapas";
import type { Puesto } from "@/lib/rivals/papeles-opta";

/** Cambios y rojas del partido (tabla `marcas` del directo). */
export type Marca = { tipo: string; parte: number; segundo: number; jugadorId: string; entraId: string };
export type PartidoCentrales = { partido: string; fecha: string; eventos: EventoDirecto[]; jugadores: JugadorDirecto[]; marcas: Marca[] };

/** «Las últimas»: los partidos que dicen si es la pareja de ahora. */
export const RECIENTES = 5;
/** Un habitual ha perdido el sitio si no es titular en ninguno de sus últimos… */
export const SIN_SITIO = 3;
/** …y antes lo era en esta parte de los partidos (con `ANTES_MIN` o más que mirar). */
export const PARTE_HABITUAL = 0.6;
export const ANTES_MIN = 5;
/** Con menos minutos juntos, lo que le llegan es tendencia. */
export const MINUTOS_LECTURA = 270;
/** Con menos minutos juntos no tiene fila propia (salvo la probable). */
export const MINUTOS_FILA = 45;
/** Distancia media al centro (y de Opta) desde la que un central jugó de lateral. */
const PEGADO_A_LA_CAL = 30;
/** Hasta aquí del centro, un defensa sin puesto de central cuenta como central. */
const POR_DENTRO = 100 / 6;
const TOQUES_MIN = 10;
const TIROS = new Set(["Goal", "Miss", "AttemptSaved", "Post"]);

export type Llegada = { minutos: number; remates: number; xg: number };

export type GrupoCentrales = Llegada & {
  clave: string;
  ids: string[];
  /** Partidos en que coinciden. */
  partidos: number;
  /** Partidos que empiezan juntos. */
  deInicio: number;
  /** De sus últimos `RECIENTES`, cuántos empiezan juntos. */
  recientes: number;
};

export type SinSitio = { id: string; antes: number; deAntes: number; ultimos: number };

export type LecturaCentrales = {
  partidos: number;
  /** Cuántos partidos entran en «los últimos» (5, o menos si hay menos). */
  deRecientes: number;
  /** De más a menos minutos juntos. */
  grupos: GrupoCentrales[];
  /** La que más empieza en los últimos partidos, si son más de la mitad. */
  actual: string | null;
  media: Llegada;
  sinSitio: SinSitio[];
  nombres: Map<string, string>;
};

export const claveDeGrupo = (ids: string[]) => [...ids].sort().join("|");
export const por90De = (v: number, minutos: number) => (minutos > 0 ? (v / minutos) * 90 : null);

/** Distancia media al eje del campo de cada uno, con toques bastantes. */
function abiertos(ev: EventoDirecto[], teamId: string): Map<string, number> {
  const m = new Map<string, { s: number; n: number }>();
  for (const e of ev) {
    if (e.teamId !== teamId || !e.jugadorId || !esToque(e)) continue;
    const a = m.get(e.jugadorId) ?? { s: 0, n: 0 };
    a.s += e.y;
    a.n += 1;
    m.set(e.jugadorId, a);
  }
  return new Map([...m].filter(([, a]) => a.n >= TOQUES_MIN).map(([id, a]) => [id, Math.abs(a.s / a.n - 50)]));
}

function centralesDe(p: PartidoCentrales, teamId: string, puestos: Map<string, Puesto>): JugadorDirecto[] {
  const lejos = abiertos(p.eventos, teamId);
  const suyos = p.jugadores.filter((j) => j.teamId === teamId && j.id && (j.titular || j.minutos > 0));
  const elegidos = suyos.filter(
    (j) => puestos.get(j.id)?.clase === "central" && j.puesto !== "Midfielder" && j.puesto !== "Forward" && (lejos.get(j.id) ?? 0) < PEGADO_A_LA_CAL,
  );
  const faltan = 2 - elegidos.filter((j) => j.titular).length;
  if (faltan <= 0) return elegidos;
  const otros = suyos
    .filter((j) => j.titular && j.puesto === "Defender" && !elegidos.includes(j) && (lejos.get(j.id) ?? 99) <= POR_DENTRO)
    .sort((a, b) => lejos.get(a.id)! - lejos.get(b.id)!)
    .slice(0, faltan);
  return [...elegidos, ...otros];
}

export function parejasDeCentrales(partidos: PartidoCentrales[], teamId: string, puestos: Map<string, Puesto>): LecturaCentrales | null {
  const grupos = new Map<string, GrupoCentrales>();
  const nombres = new Map<string, string>();
  const media: Llegada = { minutos: 0, remates: 0, xg: 0 };
  const centrales = new Set<string>();
  /* Del más reciente al más antiguo. */
  const suyos = partidos
    .filter((p) => p.eventos.some((e) => e.teamId === teamId) && p.jugadores.some((j) => j.teamId === teamId && j.titular))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.partido.localeCompare(a.partido));
  if (!suyos.length) return null;

  const grupoDe = (ids: string[]) => {
    const clave = claveDeGrupo(ids);
    let g = grupos.get(clave);
    if (!g) grupos.set(clave, (g = { clave, ids: clave.split("|"), partidos: 0, deInicio: 0, recientes: 0, minutos: 0, remates: 0, xg: 0 }));
    return g;
  };

  suyos.forEach((p, orden) => {
    const ev = p.eventos.filter((e) => e.parte === 1 || e.parte === 2);
    const { t, total } = relojDe(ev);
    const marcas = p.marcas.filter((m) => m.parte === 1 || m.parte === 2);
    const tramos = centralesDe(p, teamId, puestos).map((j) => {
      nombres.set(j.id, j.nombre);
      centrales.add(j.id);
      const entra = marcas.find((m) => m.tipo === "cambio" && m.entraId === j.id);
      const sale = marcas.find((m) => (m.tipo === "cambio" || m.tipo === "roja") && m.jugadorId === j.id);
      const jugado = j.minutos * 60;
      const a = j.titular ? 0 : entra ? t(entra) : Math.max(0, total - jugado);
      /* Sin marca de salida: hasta el final, salvo que sus minutos digan que se fue antes. */
      const b = sale ? t(sale) : j.titular && jugado > 0 && jugado < total - 10 * 60 ? jugado : total;
      return { id: j.id, a, b };
    });
    const remates = ev.filter((e) => e.teamId !== teamId && TIROS.has(e.tipo)).map((e) => ({ s: t(e), xg: e.xG ?? 0 }));
    media.minutos += total / 60;
    media.remates += remates.length;
    media.xg += remates.reduce((s, r) => s + r.xg, 0);

    const cortes = [...new Set([0, total, ...tramos.flatMap((x) => [x.a, x.b])])].filter((s) => s >= 0 && s <= total).sort((x, y) => x - y);
    const enEste = new Set<string>();
    for (let i = 0; i + 1 < cortes.length; i++) {
      const [a, b] = [cortes[i], cortes[i + 1]];
      const ids = tramos.filter((x) => x.a <= a && x.b >= b).map((x) => x.id);
      if (ids.length < 2 || ids.length > 3) continue;
      const g = grupoDe(ids);
      const ultimo = i + 2 === cortes.length;
      const suyosR = remates.filter((r) => r.s >= a && (r.s < b || (ultimo && r.s <= b)));
      g.minutos += (b - a) / 60;
      g.remates += suyosR.length;
      g.xg += suyosR.reduce((s, r) => s + r.xg, 0);
      enEste.add(g.clave);
      if (a === 0) {
        g.deInicio += 1;
        if (orden < RECIENTES) g.recientes += 1;
      }
    }
    for (const c of enEste) grupos.get(c)!.partidos += 1;
  });

  const deRecientes = Math.min(RECIENTES, suyos.length);
  const lista = [...grupos.values()].sort((a, b) => b.minutos - a.minutos);
  const delante = [...lista].sort((a, b) => b.recientes - a.recientes || b.minutos - a.minutos)[0];

  /* El central que era titular y ya no: cuenta la titularidad en el once, juegue donde juegue. */
  const titularEn = (id: string, l: PartidoCentrales[]) => l.filter((p) => p.jugadores.some((j) => j.id === id && j.teamId === teamId && j.titular)).length;
  const ultimos = suyos.slice(0, SIN_SITIO);
  const anteriores = suyos.slice(SIN_SITIO);
  const sinSitio =
    anteriores.length < ANTES_MIN
      ? []
      : [...centrales]
          .map((id) => ({ id, antes: titularEn(id, anteriores), deAntes: anteriores.length, ultimos: titularEn(id, ultimos) }))
          .filter((c) => c.ultimos === 0 && c.antes / c.deAntes >= PARTE_HABITUAL)
          .sort((a, b) => b.antes - a.antes);

  return {
    partidos: suyos.length,
    deRecientes,
    grupos: lista,
    actual: delante && delante.recientes > deRecientes / 2 ? delante.clave : null,
    media,
    sinSitio,
    nombres,
  };
}

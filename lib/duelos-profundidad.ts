/**
 * PASE EN PROFUNDIDAD DEL RIVAL: QUIÉN LO DA, QUIÉN ROMPE Y POR QUÉ CARRIL
 * (Duelos, 26/12/2026, idea de X).
 *
 * Con el evento a evento de Opta (`opta:directo:<partido>`) de los últimos
 * partidos del rival. Opta no marca aquí el pase en profundidad: se deduce.
 *
 * - Pase en profundidad: en juego (sin saques ni la falta que se acaba de
 *   señalar), sale de fuera de los últimos 25 m, cae dentro de ellos, a
 *   cualquier ancho, y avanza 15 m o más. No cuentan los centros (salen de
 *   fuera del ancho del área, en los últimos 35 m, y caen a lo ancho de ella).
 * - Intentados del pasador: los completados y los fallados (también los
 *   bloqueados y los de fuera de juego).
 * - La pareja sale sólo de los COMPLETADOS: Opta no dice a quién iba un pase
 *   fallado, así que los fallos se cuentan al pasador y no se reparten. Se
 *   ordena por completados de la pareja y, a igualdad, por los intentos del
 *   pasador.
 * - Acaba en remate: su equipo remata en los 10 s siguientes sin que el
 *   contrario la gane (`desenlaceDe`, la misma cuenta de «¿Se le gana la
 *   espalda?»).
 * - Carril: el tercio del ancho donde más recibe la pareja, visto desde quien
 *   ataca (el rival). La flecha es la media de sus pases a ese carril.
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import { casaNombre } from "@/lib/data-analisis/once";
import { DUELOS, type JugadorDuelo } from "@/lib/duelos";
import { idDe, type PartidoCarril } from "@/lib/duelos-carril";
import type { EventoDirecto } from "@/lib/opta-directo-mapas";
import { carrilDe, CARRILES, desenlaceDe, X_ZONA, Y_CENTRAL, type Carril } from "@/lib/rivals/balon-espalda";

export { MAX_PARTIDOS, ULTIMOS_M, VENTANA_S } from "@/lib/rivals/balon-espalda";

export const AVANCE_M = 15;
export const CENTRO_DESDE_M = 35;
/** Una pareja con un solo pase no es una pareja. */
export const MIN_PAREJA = 2;
/** Con menos completados, la pareja sale como tendencia. */
export const MIN_FIRME = 5;
export const CUANTAS = 3;

const PASES = new Set(["Pass", "BlockedPass", "OffsidePass"]);
/** Juego parado: el pase que viene justo detrás es el saque de la falta. */
const PARADA = new Set(["FreeKick", "Foul", "Corner", "OffsideProvoked"]);
const aLoAnchoDelArea = (y: number) => y >= Y_CENTRAL.y0 && y <= Y_CENTRAL.y1;

type ConFin = EventoDirecto & { finX: number; finY: number };

export function esEnProfundidad(ev: EventoDirecto[], i: number): boolean {
  const e = ev[i];
  if (!PASES.has(e.tipo) || e.saque || e.finX == null || e.finY == null) return false;
  if (e.x >= X_ZONA || e.finX < X_ZONA || ((e.finX - e.x) * 105) / 100 < AVANCE_M) return false;
  const centro = !aLoAnchoDelArea(e.y) && ((100 - e.x) * 105) / 100 <= CENTRO_DESDE_M && aLoAnchoDelArea(e.finY);
  if (centro) return false;
  const antes = ev[i - 1];
  return !(antes && antes.parte === e.parte && PARADA.has(antes.tipo));
}

export type Pareja = {
  pasadorId: string;
  receptorId: string;
  /** Nombres de Opta. */
  pasador: string;
  receptor: string;
  completados: number;
  remates: number;
  /** Todos los del pasador, a cualquiera. */
  intentados: number;
  fallados: number;
  carril: Carril;
  enCarril: number;
  desde: { x: number; y: number };
  hasta: { x: number; y: number };
};

export function parejasEnProfundidad(partidos: PartidoCarril[], teamId: string): { parejas: Pareja[]; partidos: number; intentados: number } {
  const nombre = new Map<string, string>();
  const delPasador = new Map<string, { intentados: number; fallados: number }>();
  const pares = new Map<string, { pasadorId: string; receptorId: string; pases: ConFin[]; remates: number }>();
  let leidos = 0;
  let intentados = 0;
  for (const p of partidos) {
    if (!p.eventos.some((e) => e.teamId === teamId)) continue;
    leidos += 1;
    for (const j of p.jugadores) if (j.teamId === teamId && j.id) nombre.set(j.id, j.nombre);
    p.eventos.forEach((e, i) => {
      if (e.teamId !== teamId || !e.jugadorId || !esEnProfundidad(p.eventos, i)) return;
      intentados += 1;
      const llega = e.tipo === "Pass" && e.ok;
      const suyo = delPasador.get(e.jugadorId) ?? { intentados: 0, fallados: 0 };
      suyo.intentados += 1;
      if (!llega) suyo.fallados += 1;
      delPasador.set(e.jugadorId, suyo);
      if (!llega || !e.receptorId || e.receptorId === e.jugadorId) return;
      const k = `${e.jugadorId}|${e.receptorId}`;
      const par = pares.get(k) ?? { pasadorId: e.jugadorId, receptorId: e.receptorId, pases: [], remates: 0 };
      par.pases.push(e as ConFin);
      if (desenlaceDe(p.eventos, i).desenlace === "remate") par.remates += 1;
      pares.set(k, par);
    });
  }

  const parejas = [...pares.values()]
    .filter((p) => p.pases.length >= MIN_PAREJA && nombre.has(p.pasadorId) && nombre.has(p.receptorId))
    .map((p): Pareja => {
      const en = (c: Carril) => p.pases.filter((e) => carrilDe(e.finY) === c);
      const carril = CARRILES.reduce((a, b) => (en(b).length > en(a).length ? b : a));
      const suyos = en(carril);
      const media = (de: (e: ConFin) => number) => suyos.reduce((s, e) => s + de(e), 0) / suyos.length;
      return {
        pasadorId: p.pasadorId,
        receptorId: p.receptorId,
        pasador: nombre.get(p.pasadorId)!,
        receptor: nombre.get(p.receptorId)!,
        completados: p.pases.length,
        remates: p.remates,
        ...delPasador.get(p.pasadorId)!,
        carril,
        enCarril: suyos.length,
        desde: { x: media((e) => e.x), y: media((e) => e.y) },
        hasta: { x: media((e) => e.finX), y: media((e) => e.finY) },
      };
    })
    .sort((a, b) => b.completados - a.completados || b.intentados - a.intentados || b.remates - a.remates)
    .slice(0, CUANTAS);
  return { parejas, partidos: leidos, intentados };
}

export type Once = Record<string, JugadorDuelo | undefined>;

/** Su once probable en los ids de Opta: id → hueco y jugador. */
export function onceEnOpta(partidos: PartidoCarril[], teamId: string, onceSuyo: Once): Map<string, { hueco: string; jugador: JugadorDuelo }> {
  const vistos = new Map<string, string>();
  for (const p of partidos) for (const j of p.jugadores) if (j.teamId === teamId && j.id) vistos.set(j.id, j.nombre);
  const lista = [...vistos].map(([id, n]) => ({ id, n }));
  const salida = new Map<string, { hueco: string; jugador: JugadorDuelo }>();
  for (const [hueco, jugador] of Object.entries(onceSuyo)) {
    if (!jugador) continue;
    const nombres = [jugador.nombre, jugador.wyscout?.jugador ?? ""].filter(Boolean);
    const id = nombres.map((n) => casaNombre(n, lista, (x) => x.n)?.id).find(Boolean) ?? idDe(partidos, teamId, nombres)?.id;
    if (id && !salida.has(id)) salida.set(id, { hueco, jugador });
  }
  return salida;
}

/** Quién de los nuestros tiene enfrente a cada hueco suyo cuando ellos tienen el balón. */
const MARCA: Record<string, string> = {
  del: "cen-del", "del-2": "cen-del", "ban-i": "latd-bani", "ban-d": "lati-band", media: "piv-media",
  "piv-d": "media-piv", "piv-i": "media-piv", "lat-i": "band-lati", "lat-d": "bani-latd",
  "cen-d": "del-cen", "cen-i": "del-cen", "cen-c": "del-cen", por: "del-cen",
};

/** Los nuestros que se emparejan con ese hueco del pasador (las parejas de `DUELOS`). */
export function marcaDe(hueco: string, onceNuestro: Once): JugadorDuelo[] {
  const def = DUELOS.find((d) => d.clave === MARCA[hueco]);
  return (def?.nuestros ?? []).map((h) => onceNuestro[h]).filter((j): j is JugadorDuelo => Boolean(j));
}

/**
 * Quién de los nuestros defiende el carril donde recibe. Los onces se miran en
 * espejo: su izquierda es nuestra derecha. Por el centro, el central del lado
 * por el que cae.
 */
export function guardaDe(p: Pick<Pareja, "carril" | "hasta">, onceNuestro: Once): JugadorDuelo | null {
  const hueco = p.carril === "izquierda" ? "lat-d" : p.carril === "derecha" ? "lat-i" : p.hasta.y >= 50 ? "cen-d" : "cen-i";
  return onceNuestro[hueco] ?? null;
}

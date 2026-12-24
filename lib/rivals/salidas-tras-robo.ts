/**
 * CUANDO EL RIVAL ROBA ATRÁS, ¿QUIÉN LE SACA LA CONTRA?
 * (Cómo juega, 24/12/2026, idea de X). Con el evento a evento de Opta
 * (`opta:directo:<partido>`) de todos sus partidos de la temporada:
 *
 * - Robo atrás: recuperación, intercepción o entrada ganada (`recupera`) con
 *   x < 50. Una por posesión: si en la misma jugada toca dos veces, no son dos.
 * - Salida: esa posesión llega al último tercio (un toque suyo o el final de
 *   un pase acertado con x ≥ 66,7) en la misma parte y en 15 s o menos. Se
 *   corta si la pierde, si el contrario se queda el balón, si remata antes o
 *   si se para el juego (falta, saque de banda, de puerta o córner).
 * - Interviene quien, hasta esa llegada, recibe un pase (`receptorDe`, como en
 *   «Sus sociedades») o conduce 5 m o más. Opta no da las conducciones: van de
 *   donde le llega el balón a donde hace su siguiente acción, a 10 s como
 *   mucho (como en «Quién crea la amenaza»). Quien sólo roba y pasa no cuenta.
 * - Por jugador se cuentan SALIDAS, no toques: su % es sobre todas las del
 *   equipo, y los de varios jugadores suman más de 100. Su carril en cada una,
 *   donde acaba su última intervención.
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import { esPaseEnJuego, esToque, pierde, recupera, type EventoDirecto } from "@/lib/opta-directo-mapas";
import { CONDUCCION_MAX_S, CONDUCCION_MIN_M } from "@/lib/rivals/amenaza-xt";
import { CARRILES, carrilDe, receptorDe, type Carril } from "@/lib/rivals/sociedades";

export const VENTANA_SALIDA_S = 15;
export const X_ULTIMO = 66.7;
/** Más de un tercio de las salidas: depende de él. */
export const PARTE_AVISO = 1 / 3;
/** Con menos salidas, es sólo tendencia y no se avisa de nadie. */
export const MIN_SALIDAS = 8;

const TIROS = new Set(["Goal", "Miss", "AttemptSaved", "Post"]);
/** El contrario se queda el balón. */
const CORTA = new Set(["Pass", "BallRecovery", "Interception", "Clearance", "Claim", "KeeperPickup", "KeeperPickUp", "Pickup", "Punch", "BlockedPass"]);
const PARADO = new Set(["FreeKick", "Corner", "OffsidePass"]);
/** Lo que no dice dónde está el balón en los pies de alguien. */
const NO_TOCA = new Set(["Foul", "Challenge", "AttemptedTackle", "Card", "SubstitutionOn", "SubstitutionOff", "Clearance", "Aerial"]);

const metros = (x1: number, y1: number, x2: number, y2: number) => Math.hypot(((x2 - x1) * 105) / 100, ((y2 - y1) * 68) / 100);

export type PartidoRobos = { partido: string; fecha: string; oponente: string; eventos: EventoDirecto[] };
/** `quien`: el que recibe el pase o el que conduce («» si no se sabe). */
export type Tramo = { tipo: "pase" | "conduccion"; quien: string; x0: number; y0: number; x1: number; y1: number };
export type Salida = { partido: string; fecha: string; oponente: string; minuto: number; segundos: number; robo: { x: number; y: number }; tramos: Tramo[] };

export type JugadorSalida = {
  id: string;
  /** Salidas en las que interviene. */
  salidas: number;
  /** Salidas en las que recibe / en las que conduce (puede hacer las dos). */
  recibe: number;
  conduce: number;
  /** Tanto por uno de las salidas del equipo. */
  parte: number;
  porCarril: Record<Carril, number>;
  carril: Carril;
};

export type SalidasTrasRobo = { partidos: number; robos: number; salidas: Salida[]; jugadores: JugadorSalida[] };

function salidasDelPartido(p: PartidoRobos, teamId: string): { robos: number; salidas: Salida[] } {
  const ev = [...p.eventos].sort((a, b) => a.parte - b.parte || a.segundo - b.segundo);
  const salidas: Salida[] = [];
  let robos = 0;
  /** La posesión que nace del robo; `viva` hasta que llega o se pasa de tiempo. */
  let pos: { robo: EventoDirecto; tramos: Tramo[]; viva: boolean } | null = null;
  /** Quién tiene el balón, dónde y desde cuándo, para la conducción. */
  let control: { quien: string; x: number; y: number; segundo: number } | null = null;

  const llega = (segundo: number) => {
    if (!pos) return;
    pos.viva = false;
    salidas.push({
      partido: p.partido,
      fecha: p.fecha,
      oponente: p.oponente,
      minuto: pos.robo.minuto,
      segundos: segundo - pos.robo.segundo,
      robo: { x: pos.robo.x, y: pos.robo.y },
      tramos: pos.tramos,
    });
  };

  ev.forEach((e, i) => {
    if (pos && e.parte !== pos.robo.parte) pos = null;
    if (e.saque || PARADO.has(e.tipo)) {
      pos = null;
      return;
    }
    if (e.teamId !== teamId) {
      /* El pase cortado puede venir detrás del robo con el mismo segundo: no es otra posesión. */
      if (pos && pierde(e) && e.segundo === pos.robo.segundo) return;
      if (e.teamId && (CORTA.has(e.tipo) || TIROS.has(e.tipo) || (e.tipo === "Tackle" && e.ok))) pos = null;
      return;
    }

    if (!pos) {
      if (!recupera(e) || e.x >= 50) return;
      robos += 1;
      pos = { robo: e, tramos: [], viva: true };
      control = { quien: e.jugadorId, x: e.x, y: e.y, segundo: e.segundo };
      return;
    }
    if (pos.viva && e.segundo - pos.robo.segundo > VENTANA_SALIDA_S) pos.viva = false;

    if (pos.viva && e.jugadorId && esToque(e) && !NO_TOCA.has(e.tipo)) {
      if (
        control &&
        control.quien === e.jugadorId &&
        e.segundo - control.segundo <= CONDUCCION_MAX_S &&
        metros(control.x, control.y, e.x, e.y) >= CONDUCCION_MIN_M
      )
        pos.tramos.push({ tipo: "conduccion", quien: e.jugadorId, x0: control.x, y0: control.y, x1: e.x, y1: e.y });
      control = { quien: e.jugadorId, x: e.x, y: e.y, segundo: e.segundo };

      if (e.x >= X_ULTIMO) llega(e.segundo);
      else if (esPaseEnJuego(e) && e.ok && e.finX != null && e.finY != null) {
        const quien = receptorDe(ev, i);
        pos.tramos.push({ tipo: "pase", quien, x0: e.x, y0: e.y, x1: e.finX, y1: e.finY });
        control = { quien, x: e.finX, y: e.finY, segundo: e.segundo };
        if (e.finX >= X_ULTIMO) llega(e.segundo);
      }
    }
    if (pierde(e) || TIROS.has(e.tipo)) pos = null;
  });
  return { robos, salidas };
}

/** `null` si el equipo no sale en los eventos o no roba nunca atrás. */
export function salidasTrasRobo(partidos: PartidoRobos[], teamId: string): SalidasTrasRobo | null {
  const suyos = partidos.filter((p) => p.eventos.some((e) => e.teamId === teamId));
  const salidas: Salida[] = [];
  let robos = 0;
  for (const p of suyos) {
    const s = salidasDelPartido(p, teamId);
    robos += s.robos;
    salidas.push(...s.salidas);
  }
  if (!robos) return null;

  const mapa = new Map<string, JugadorSalida>();
  for (const s of salidas) {
    const suya = new Map<string, { recibe: boolean; conduce: boolean; y: number }>();
    for (const t of s.tramos) {
      if (!t.quien) continue;
      const ya = suya.get(t.quien);
      suya.set(t.quien, { recibe: !!ya?.recibe || t.tipo === "pase", conduce: !!ya?.conduce || t.tipo === "conduccion", y: t.y1 });
    }
    for (const [id, v] of suya) {
      let j = mapa.get(id);
      if (!j) mapa.set(id, (j = { id, salidas: 0, recibe: 0, conduce: 0, parte: 0, porCarril: { izquierda: 0, centro: 0, derecha: 0 }, carril: "centro" }));
      j.salidas += 1;
      if (v.recibe) j.recibe += 1;
      if (v.conduce) j.conduce += 1;
      j.porCarril[carrilDe(v.y)] += 1;
    }
  }
  const jugadores = [...mapa.values()]
    .map((j) => ({ ...j, parte: j.salidas / salidas.length, carril: CARRILES.reduce((a, b) => (j.porCarril[b] > j.porCarril[a] ? b : a)) }))
    .sort((a, b) => b.salidas - a.salidas || b.conduce - a.conduce || a.id.localeCompare(b.id));
  return { partidos: suyos.length, robos, salidas, jugadores };
}

/** Los que pasan de un tercio de las salidas; ninguno con pocas salidas. */
export const dependeDe = (s: SalidasTrasRobo) => (s.salidas.length < MIN_SALIDAS ? [] : s.jugadores.filter((j) => j.parte > PARTE_AVISO));

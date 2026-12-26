/**
 * ¿DE QUÉ PASE NACEN LAS OCASIONES? (Cómo juega, 26/12/2026, idea de X).
 *
 * Cada remate en jugada (`opta:remates`, situación «Open play» o contragolpe)
 * se busca en el evento a evento (`opta:directo:<partido>`: mismo tirador,
 * misma parte, ±2 s) y de ahí sale el pase que le llega al que remata. Opta no
 * trae el pase previo en el remate (`asistente` sólo viene en los goles) ni
 * marca el pase en profundidad, así que las dos cosas se deducen:
 *
 * - Pase previo: el último pase completado que RECIBE el que remata, en la
 *   misma parte y en los 15 s de antes. Regates, duelos y controles suyos entre
 *   medias no lo rompen. Sí lo rompen que toque el balón un compañero, que lo
 *   recupere él o que lo juegue el contrario (despeje, robo, parada…): es un
 *   rechace o un robo, y el remate va sin pase.
 * - La vía, por dónde sale y dónde cae el pase, en este orden:
 *   1. Pase atrás: sale a 10 m o menos de la línea de fondo y retrocede 3 m o más.
 *   2. Centro lateral: sale de fuera del ancho del área, en los últimos 35 m,
 *      y cae a lo ancho del área y a 20 m o menos de la línea de fondo.
 *   3. En profundidad: avanza 10 m o más hacia la portería y cae en los
 *      últimos 25 m, a lo ancho del área.
 *   4. Pase normal: el resto (y todo saque de banda o de puerta).
 *
 * Coordenadas de Opta, desde quien ataca: x 0-100 (105 m), y 0-100 (68 m).
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import type { Remate } from "@/lib/opta-eventos";
import type { EventoDirecto } from "@/lib/opta-directo-mapas";

export type Via = "profundidad" | "centro" | "atras" | "normal" | "individual";
export const VIAS: Via[] = ["profundidad", "centro", "atras", "normal", "individual"];
export type Lado = "genera" | "concede";

export const VENTANA_S = 15;
export const FONDO_M = 10;
export const RETROCEDE_M = 3;
export const CENTRO_DESDE_M = 35;
export const CENTRO_CAE_M = 20;
export const AVANCE_M = 10;
export const ULTIMOS_M = 25;
/** Partidos más recientes de cada equipo. */
export const MAX_PARTIDOS = 8;
/** Con menos partidos, el equipo no entra en la media y el rival sale como tendencia. */
export const MIN_PARTIDOS = 5;
/** Para decir que se separa de la media: remates por partido… */
export const MIN_DIF = 0.4;
/** …y además esta diferencia relativa. */
export const UMBRAL = 0.2;

const AREA_Y = { y0: 20.4, y1: 79.6 };
const TIROS = new Set(["Goal", "Miss", "AttemptSaved", "Post"]);
/** Lo que hace el contrario cuando juega el balón: lo que venga después ya no es del pase. */
const LO_JUEGA_EL_OTRO = new Set(["Pass", "OffsidePass", "Clearance", "Interception", "BallRecovery", "BlockedPass", "Save", "Punch", "Claim", "Pickup", "KeeperPickup", "KeeperPickUp", "Smother", ...TIROS]);
/** Lo que hace el propio rematador y empieza otra jugada. */
const OTRA_JUGADA = new Set(["Pass", "OffsidePass", "BallRecovery", "Interception", ...TIROS]);
const EN_JUGADA = new Set(["Open play", "Fastbreak/Counter"]);

/** Metros que faltan hasta la línea de fondo. */
const alFondo = (x: number) => ((100 - x) / 100) * 105;
const aLoAnchoDelArea = (y: number) => y >= AREA_Y.y0 && y <= AREA_Y.y1;

export function viaDe(p: Pick<EventoDirecto, "x" | "y" | "finX" | "finY" | "saque"> | null): Via {
  if (!p) return "individual";
  if (p.saque || p.finX == null || p.finY == null) return "normal";
  if (alFondo(p.x) <= FONDO_M && alFondo(p.finX) - alFondo(p.x) >= RETROCEDE_M) return "atras";
  const caeDentro = aLoAnchoDelArea(p.finY);
  if (!aLoAnchoDelArea(p.y) && alFondo(p.x) <= CENTRO_DESDE_M && caeDentro && alFondo(p.finX) <= CENTRO_CAE_M) return "centro";
  if (caeDentro && alFondo(p.finX) <= ULTIMOS_M && alFondo(p.x) - alFondo(p.finX) >= AVANCE_M) return "profundidad";
  return "normal";
}

/** El pase que le llega al que remata en `ev[i]` (null: remata sin pase). */
export function pasePrevio(ev: EventoDirecto[], i: number): EventoDirecto | null {
  const tiro = ev[i];
  for (let k = i - 1; k >= 0; k--) {
    const o = ev[k];
    if (o.parte !== tiro.parte || tiro.segundo - o.segundo > VENTANA_S) return null;
    if (o.teamId !== tiro.teamId) {
      if (LO_JUEGA_EL_OTRO.has(o.tipo) || (o.tipo === "Tackle" && o.ok)) return null;
      continue;
    }
    if (o.tipo === "Pass" && o.ok && o.receptorId === tiro.jugadorId && o.jugadorId !== tiro.jugadorId) return o;
    if (OTRA_JUGADA.has(o.tipo)) return null;
  }
  return null;
}

export type RemateConVia = {
  partido: string;
  parte: number;
  minuto: number;
  teamId: string;
  rivalId: string;
  tirador: string;
  x: number;
  y: number;
  xG: number;
  gol: boolean;
  via: Via;
  pase: { x: number; y: number; finX: number; finY: number } | null;
};

/** Los remates en jugada de esos partidos con su vía. `sinCasar`: los que no están en el evento a evento. */
export function rematesConVia(remates: Remate[], eventos: Map<string, EventoDirecto[]>): { lista: RemateConVia[]; sinCasar: number } {
  const lista: RemateConVia[] = [];
  let sinCasar = 0;
  for (const r of remates) {
    const ev = eventos.get(r.partido);
    if (!ev?.length || !EN_JUGADA.has(r.situacion)) continue;
    /* El más parecido: un jugador puede rematar dos veces seguidas. */
    let i = -1;
    let mejor = Infinity;
    ev.forEach((e, k) => {
      if (!TIROS.has(e.tipo) || e.jugadorId !== r.tiradorId || e.parte !== r.parte || Math.abs(e.segundo - r.segundo) > 2) return;
      const d = Math.abs(e.segundo - r.segundo) + Math.hypot(e.x - r.x, e.y - r.y);
      if (d < mejor) [mejor, i] = [d, k];
    });
    if (i < 0) {
      sinCasar += 1;
      continue;
    }
    const p = pasePrevio(ev, i);
    lista.push({
      partido: r.partido,
      parte: r.parte,
      minuto: r.minuto,
      teamId: r.teamId,
      rivalId: r.rivalId,
      tirador: r.tirador,
      x: r.x,
      y: r.y,
      xG: r.xG,
      gol: r.gol,
      via: viaDe(p),
      pase: p && p.finX != null && p.finY != null ? { x: p.x, y: p.y, finX: p.finX, finY: p.finY } : null,
    });
  }
  return { lista, sinCasar };
}

export type CifraVia = { n: number; goles: number; remates: number; xg: number };
export type PorVia = Record<Via, CifraVia>;

/** Lo de un equipo en esos partidos, por vía. `remates` y `xg` van por partido. */
export function porVia(lista: RemateConVia[], partidos: number): PorVia {
  const de = (via: Via): CifraVia => {
    const suyos = lista.filter((r) => r.via === via);
    return {
      n: suyos.length,
      goles: suyos.filter((r) => r.gol).length,
      remates: partidos ? suyos.length / partidos : 0,
      xg: partidos ? suyos.reduce((s, r) => s + r.xG, 0) / partidos : 0,
    };
  };
  return { profundidad: de("profundidad"), centro: de("centro"), atras: de("atras"), normal: de("normal"), individual: de("individual") };
}

export type MediaVia = Record<Via, { remates: number; xg: number }>;

export function mediaDe(equipos: PorVia[]): MediaVia {
  const m = (via: Via, k: "remates" | "xg") => (equipos.length ? equipos.reduce((s, e) => s + e[via][k], 0) / equipos.length : 0);
  const de = (via: Via) => ({ remates: m(via, "remates"), xg: m(via, "xg") });
  return { profundidad: de("profundidad"), centro: de("centro"), atras: de("atras"), normal: de("normal"), individual: de("individual") };
}

/**
 * La vía en la que más se separa de la media, en remates por partido. Se
 * comparan divididas por la raíz de la media (lo que baila una cuenta por
 * azar): si no, ganaría casi siempre el pase normal, que es el que más hay.
 * `clara` si la diferencia llega al mínimo (`MIN_DIF` y `UMBRAL`); si no, va como la liga.
 */
export function masSeparada(suyo: PorVia, liga: MediaVia): { via: Via; dif: number; clara: boolean } {
  const difs = VIAS.map((via) => ({ via, dif: suyo[via].remates - liga[via].remates }));
  const peso = (d: { via: Via; dif: number }) => Math.abs(d.dif) / Math.sqrt(Math.max(liga[d.via].remates, 0.1));
  const m = difs.reduce((a, b) => (peso(b) > peso(a) ? b : a));
  return { ...m, clara: Math.abs(m.dif) >= MIN_DIF && Math.abs(m.dif) >= liga[m.via].remates * UMBRAL };
}

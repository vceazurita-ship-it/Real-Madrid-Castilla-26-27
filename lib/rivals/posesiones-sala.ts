/*
|--------------------------------------------------------------------------
| LAS POSESIONES DE UN PARTIDO DESDE EL EVENTO A EVENTO (30/12/2026)
|--------------------------------------------------------------------------
|
| Base común de «¿Paciencia o ritmo?», «¿Hasta dónde te deja llegar?» y «Si le
| tapamos su banda fuerte» (Cómo juega, ideas de X). La misma regla que las
| secuencias de la sala (`secuenciasUltimoCuarto` de lib/sala/pases.ts), pero
| guardando TODAS las posesiones, lleguen o no:
|
| - Posesión = acciones seguidas de un equipo sin que el rival tenga el balón.
|   Se corta con una acción con balón del rival (no los duelos aéreos, los
|   intentos de entrada ni los «challenge»), un pase fallado, una pérdida o un
|   regate fallado propios, un remate, una reanudación señalada (falta, córner,
|   fuera de juego), un saque, el cambio de parte o 45 s sin eventos.
| - Abre una posesión la primera acción con balón de un equipo (no un despeje
|   ni una parada: ésos sólo cortan la del rival).
| - Pases = pases intentados en la posesión (completados y el fallado que la
|   acaba; el saque que la abre cuenta).
| - Hasta dónde llega: lo más adelantado entre sus acciones con balón y el
|   final de sus pases completados (x de Opta 0-100 hacia la portería rival).
|   Medio campo x ≥ 50; último tercio x ≥ 66,7; área = `enArea`.
| - Una entrada sin éxito (Tackle con ok = 0) no abre posesión; un control
|   malo (BallTouch con ok = 0) la corta.
| - Balón parado (`abp`): empieza en un córner, en una falta en el último
|   tercio, o tiene un remate que Opta marca de córner, falta o penalti. Las
|   ideas de juego no las cuentan.
| - En la y de Opta el 0 es la banda DERECHA del que ataca.
|
| Cuentas puras, sin React.
*/

import { enArea, esAbp, type Ev, type Lado, type Partido } from "@/lib/sala/modelo";

const SIN_POSESION = new Set(["Aerial", "Challenge", "AttemptedTackle", "PenaltyFaced"]);
const PARADA = new Set(["Corner", "FreeKick", "Foul", "Card", "OffsideProvoked"]);
const TIROS = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);
const PASES = new Set(["Pass", "BlockedPass", "OffsidePass"]);
/** Acciones que no abren posesión (sólo cortan la del contrario). */
const NO_ABRE = new Set(["Save", "Clearance", "Punch", "Shield"]);
const HUECO = 0.75;

export const X_MEDIO = 50;
export const X_TERCIO = 66.7;

const esCorner = (x: number, y: number) => x >= 99 && (y <= 1 || y >= 99);

export type Carril = 0 | 1 | 2;
/** Carril por la y de Opta del que ataca: 0 su derecha, 1 centro, 2 su izquierda. */
export const carrilDe = (y: number): Carril => (y < 100 / 3 ? 0 : y < 200 / 3 ? 1 : 2);

export type Punto = { x: number; y: number };

export type Posesion = {
  lado: Lado;
  parte: number;
  /** Tiempo de juego del arranque (ver `Ev.min`). */
  desde: number;
  hasta: number;
  /** Minuto del reloj del arranque (para enseñarlo). */
  reloj: number;
  /** Con qué empieza: «» en juego, «banda», «puerta», «corner» o «falta». */
  saque: string;
  x0: number;
  y0: number;
  pases: number;
  completados: number;
  /** Puntos con balón en orden (acciones y final de los pases completados). */
  puntos: Punto[];
  maxX: number;
  /** El primer punto pasado cada raya (para saber por qué carril la cruza). */
  cruzaMedio: Punto | null;
  cruzaTercio: Punto | null;
  entraArea: Punto | null;
  remates: number;
  xg: number;
  gol: boolean;
  abp: boolean;
  final: "gol" | "remate" | "perdida" | "parada" | "sigue";
};

/** Todas las posesiones del partido, en orden. */
export function posesionesDe(p: Partido): Posesion[] {
  const out: Posesion[] = [];
  let a: Posesion | null = null;
  let trasParada = false;

  const cierra = (final: Posesion["final"]) => {
    if (a) {
      a.final = final;
      out.push(a);
    }
    a = null;
  };
  const marca = (pos: Posesion, x: number, y: number) => {
    pos.puntos.push({ x, y });
    if (x > pos.maxX) pos.maxX = x;
    if (!pos.cruzaMedio && x >= X_MEDIO && pos.x0 < X_MEDIO) pos.cruzaMedio = { x, y };
    if (!pos.cruzaTercio && x >= X_TERCIO && pos.x0 < X_TERCIO) pos.cruzaTercio = { x, y };
    if (!pos.entraArea && enArea(x, y)) pos.entraArea = { x, y };
  };

  for (const e of p.eventos) {
    if (a && (e.parte !== a.parte || e.min - a.hasta > HUECO)) cierra("sigue");
    if (PARADA.has(e.tipo)) {
      if (a) cierra("parada");
      trasParada = true;
      continue;
    }
    if (a && e.lado !== a.lado) {
      if (SIN_POSESION.has(e.tipo)) continue;
      cierra("perdida");
    }
    const esPase = PASES.has(e.tipo);
    const saque = esPase ? e.saque || (esCorner(e.x, e.y) ? "corner" : "") : "";
    if (esPase && saque && a) cierra("parada");
    if (!a) {
      /* Una entrada que no se queda el balón (Tackle sin éxito en Opta) no abre posesión. */
      if (SIN_POSESION.has(e.tipo) || NO_ABRE.has(e.tipo) || (e.tipo === "Tackle" && !e.ok)) continue;
      const s = saque || (trasParada && esPase ? "falta" : "");
      a = {
        lado: e.lado,
        parte: e.parte,
        desde: e.min,
        hasta: e.min,
        reloj: e.reloj,
        saque: s,
        x0: e.x,
        y0: e.y,
        pases: 0,
        completados: 0,
        puntos: [],
        maxX: -1,
        cruzaMedio: null,
        cruzaTercio: null,
        entraArea: null,
        remates: 0,
        xg: 0,
        gol: false,
        abp: s === "corner" || (s === "falta" && e.x >= X_TERCIO),
        final: "sigue",
      };
    }
    trasParada = false;
    const pos: Posesion = a;
    pos.hasta = e.min;
    marca(pos, e.x, e.y);
    if (TIROS.has(e.tipo) || e.tipo === "GolPropia") {
      if (TIROS.has(e.tipo)) {
        pos.remates++;
        pos.xg += e.xgSuma;
        if (esAbp(e.jugada)) pos.abp = true;
      }
      if (e.tipo === "Goal" || e.tipo === "GolPropia") pos.gol = true;
      cierra(pos.gol ? "gol" : "remate");
      continue;
    }
    if (esPase) {
      pos.pases++;
      if (e.tipo === "Pass" && e.ok && e.fx != null && e.fy != null) {
        pos.completados++;
        marca(pos, e.fx, e.fy);
      } else cierra("perdida");
      continue;
    }
    if (e.tipo === "Dispossessed" || (e.tipo === "TakeOn" && !e.ok) || (e.tipo === "BallTouch" && !e.ok)) cierra("perdida");
  }
  if (a) cierra("sigue");
  return out;
}

/** Un partido ya leído con el lado en que jugó el equipo que se estudia. */
export type PartidoLado = { p: Partido; lado: Lado; contra: string; fecha: string };

export const otroLado = (l: Lado): Lado => (l === "L" ? "V" : "L");

/**
 * Posesiones de juego de `lado` en el partido: sin balón parado y con al menos
 * un pase o un remate (un toque suelto entre dos pérdidas no es una posesión).
 */
export const posesionesJuego = (p: Partido, lado: Lado) => posesionesDe(p).filter((x) => x.lado === lado && !x.abp && (x.pases > 0 || x.remates > 0));

/** Goles de cada lado (con propia puerta y penaltis, como el marcador de la sala). */
export function marcador(p: Partido): Record<Lado, number> {
  const g = { L: 0, V: 0 };
  for (const e of p.eventos as Ev[]) if (e.tipo === "Goal" || e.tipo === "GolPropia") g[e.lado]++;
  return g;
}

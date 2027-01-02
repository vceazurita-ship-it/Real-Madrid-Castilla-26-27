/**
 * ¿PASES QUE AVANZAN O PASES ESTÉRILES? LO QUE EL RIVAL DEJA PROGRESAR
 * (Cómo juega, 02/01/2027, idea de X).
 *
 * Con el evento a evento de Opta (`opta:directo:<partido>`), por equipo:
 *
 * - X · pases completados en juego que le dan sus contrarios, por partido (sin
 *   saques de banda, de puerta ni córners).
 * - Y · cuántos de cada 100 son progresivos (`progresa`: acercan el balón a la
 *   portería al menos un 25 % y no se quedan en campo propio).
 * - Carril de cada progresivo, por donde ACABA y visto por quien ataca: centro,
 *   y de 30 a 70 (el mismo de «Cómo progresa»); derecha, y < 30; izquierda, y > 70.
 * - De las posesiones con un progresivo en ese carril, cuántas pisan el área
 *   con ese pase o después. Una posesión con progresivos en dos carriles cuenta
 *   en los dos, una vez en cada uno.
 * - Posesión: acciones seguidas de un equipo; la corta el contrario al quedarse
 *   el balón, una falta, un córner, un fuera de juego, un saque, el cambio de
 *   parte o 30 s sin acciones.
 *
 * Es el avance del balón, no los rivales superados: Opta no da dónde están los
 * defensores.
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import { esCorner, esPaseEnJuego, esToque, progresa, type EventoDirecto } from "@/lib/opta-directo-mapas";
import { mediana, Y_DENTRO } from "@/lib/rivals/progresion-rival";
import { enArea } from "@/lib/sala/modelo";

export const CORTE_POSESION_S = 30;
/** Con menos partidos, un equipo de la liga no entra en el plano. */
export const MIN_PARTIDOS = 3;
/** Con menos partidos del rival, la lectura es sólo tendencia. */
export const PARTIDOS_FIRME = 5;
/** Con menos posesiones en un carril no se da su % de entrada al área. */
export const MIN_POSESIONES = 12;
/** Puntos de diferencia con la liga para decir que un carril destaca. */
export const UMBRAL_CARRIL = 0.03;
/** «Como la liga»: a menos de esta parte del rango intercuartílico de la mediana. */
export const BANDA_NORMAL = 0.25;

export type Carril = "izquierda" | "centro" | "derecha";
export const CARRILES: Carril[] = ["izquierda", "centro", "derecha"];
const porCarril = <T,>(f: (c: Carril) => T): Record<Carril, T> => ({ izquierda: f("izquierda"), centro: f("centro"), derecha: f("derecha") });

const carrilDe = (y: number): Carril => (y < Y_DENTRO.y0 ? "derecha" : y > Y_DENTRO.y1 ? "izquierda" : "centro");

const CORTA = new Set(["Pass", "BallRecovery", "Interception", "Clearance", "Claim", "KeeperPickup", "Punch", "BlockedPass"]);
const PARADA = new Set(["Corner", "FreeKick", "Foul", "Card", "OffsideProvoked"]);
const NO_TOCA = new Set(["SubstitutionOn", "SubstitutionOff", "Out"]);

export type CifrasCarril = {
  pases: number;
  /** Parte de sus progresivos (0-1). */
  parte: number;
  posesiones: number;
  /** Parte de esas posesiones que pisa el área (0-1); null con pocas. */
  area: number | null;
};

export type PuntoConcede = {
  teamId: string;
  partidos: number;
  pases: number;
  progresivos: number;
  /** Pases por partido. */
  x: number;
  /** Progresivos de cada 100. */
  y: number;
  carril: Record<Carril, CifrasCarril>;
};

/** `concede`: los pases de sus contrarios; `hace`: los suyos. */
export function cuentaPases(partidos: { eventos: EventoDirecto[] }[], teamId: string, lado: "concede" | "hace"): PuntoConcede | null {
  const n = porCarril(() => ({ pases: 0, posesiones: 0, area: 0 }));
  let leidos = 0, pases = 0, progresivos = 0;

  for (const { eventos } of partidos) {
    const ataca = (e: EventoDirecto) => !!e.teamId && (e.teamId === teamId) === (lado === "hace");
    if (!eventos.some((e) => e.teamId === teamId) || !eventos.some((e) => ataca(e) && esPaseEnJuego(e))) continue;
    leidos += 1;

    /* Los carriles con un progresivo en la posesión abierta, y si después pisó el área. */
    let abiertos = new Map<Carril, boolean>();
    let ultimo: EventoDirecto | null = null;
    const cierra = () => {
      for (const [c, piso] of abiertos) {
        n[c].posesiones += 1;
        if (piso) n[c].area += 1;
      }
      abiertos = new Map();
      ultimo = null;
    };

    for (const e of eventos) {
      const previo: EventoDirecto | null = ultimo;
      if (previo && (e.parte !== previo.parte || e.segundo - previo.segundo > CORTE_POSESION_S)) cierra();
      if (PARADA.has(e.tipo)) {
        cierra();
        continue;
      }
      if (!ataca(e)) {
        if (CORTA.has(e.tipo) || (e.tipo === "Tackle" && e.ok)) cierra();
        continue;
      }
      const corner = esCorner(e);
      if (e.saque || corner) cierra();
      if (!e.jugadorId || !esToque(e) || NO_TOCA.has(e.tipo)) continue;
      ultimo = e;

      if (esPaseEnJuego(e) && !corner && e.ok) {
        pases += 1;
        if (progresa(e) && e.finY != null) {
          const c = carrilDe(e.finY);
          progresivos += 1;
          n[c].pases += 1;
          if (!abiertos.has(c)) abiertos.set(c, false);
        }
      }
      const pisa =
        (enArea(e.x, e.y) && (e.tipo !== "Aerial" || e.ok)) ||
        (e.tipo === "Pass" && e.ok && e.finX != null && e.finY != null && enArea(e.finX, e.finY));
      if (pisa) for (const c of abiertos.keys()) abiertos.set(c, true);
    }
    cierra();
  }

  if (!leidos || !pases || !progresivos) return null;
  return {
    teamId,
    partidos: leidos,
    pases,
    progresivos,
    x: pases / leidos,
    y: (progresivos / pases) * 100,
    carril: porCarril((c) => ({
      pases: n[c].pases,
      parte: n[c].pases / progresivos,
      posesiones: n[c].posesiones,
      area: n[c].posesiones >= MIN_POSESIONES ? n[c].area / n[c].posesiones : null,
    })),
  };
}

export type Nivel = "alto" | "normal" | "bajo";

/** Dónde cae `v` entre los equipos del plano. */
function nivel(v: number, todos: number[]): Nivel {
  const s = [...todos].sort((a, b) => a - b);
  const q = (p: number) => s[Math.round((s.length - 1) * p)];
  const margen = (q(0.75) - q(0.25)) * BANDA_NORMAL;
  const d = v - mediana(s);
  return d > margen ? "alto" : d < -margen ? "bajo" : "normal";
}

export type LecturaConcede = {
  medX: number;
  medY: number;
  nivelX: Nivel;
  nivelY: Nivel;
  liga: Record<Carril, { parte: number; area: number | null }>;
  /** El titular, sin cifras. */
  titular: string;
  /** El carril donde más pisan el área respecto a la liga; null si ninguno destaca. */
  mejor: Carril | null;
};

/** «sobre todo por fuera»: por dónde le progresan más que a la liga. */
function porDonde(p: PuntoConcede, liga: LecturaConcede["liga"]): string {
  const dif = porCarril((c) => p.carril[c].parte - liga[c].parte);
  if (dif.centro >= UMBRAL_CARRIL) return ", sobre todo por dentro";
  const lado: Carril = dif.izquierda >= dif.derecha ? "izquierda" : "derecha";
  const otro: Carril = lado === "izquierda" ? "derecha" : "izquierda";
  if (dif[lado] < UMBRAL_CARRIL) return dif.centro <= -UMBRAL_CARRIL ? ", sobre todo por fuera" : "";
  return dif[otro] > 0 ? ", sobre todo por fuera" : `, sobre todo por nuestra ${lado}`;
}

const TITULAR: Record<Nivel, Record<Nivel, string>> = {
  /* [progresivos][pases] */
  alto: { alto: "Deja tocar y deja avanzar", normal: "Cada pase le hace daño", bajo: "Deja tocar poco, pero cada pase le hace daño" },
  normal: { alto: "Deja tocar; avanzar, como la liga", normal: "Deja tocar y avanzar como la liga", bajo: "Deja tocar poco; avanzar, como la liga" },
  bajo: { alto: "Deja tocar pero no avanzar", normal: "Cuesta progresarle", bajo: "Ni deja tocar ni deja avanzar" },
};

/** `liga` son todos los equipos del plano, él incluido. */
export function leeConcede(rival: PuntoConcede, liga: PuntoConcede[]): LecturaConcede {
  const xs = liga.map((p) => p.x);
  const ys = liga.map((p) => p.y);
  const ref = porCarril((c) => {
    const areas = liga.map((p) => p.carril[c].area).filter((v): v is number => v != null);
    return { parte: mediana(liga.map((p) => p.carril[c].parte)), area: areas.length ? mediana(areas) : null };
  });
  const nivelX = nivel(rival.x, xs);
  const nivelY = nivel(rival.y, ys);

  let mejor: Carril | null = null;
  let mas = UMBRAL_CARRIL;
  for (const c of CARRILES) {
    const [suya, suLiga] = [rival.carril[c].area, ref[c].area];
    if (suya == null || suLiga == null || suya - suLiga < mas) continue;
    mas = suya - suLiga;
    mejor = c;
  }

  return {
    medX: mediana(xs),
    medY: mediana(ys),
    nivelX,
    nivelY,
    liga: ref,
    titular: TITULAR[nivelY][nivelX] + (nivelY === "alto" ? porDonde(rival, ref) : ""),
    mejor,
  };
}

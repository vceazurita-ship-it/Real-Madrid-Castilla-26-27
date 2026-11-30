/**
 * LOS PASES DE LA SALA (28/11/2026, petición de David, analista):
 *
 *   «añadiría el mapa de pases y una matriz donde se puedan ver pasador y
 *   receptor que pueda ser interactiva… la posibilidad de verlo por tramos de
 *   tiempo… un reproductor con los pases en forma cronológica que permita ir a
 *   ver lo sucedido en cualquier instante… pase completado o incompleto
 *   diferenciado… y las secuencias de pase que llegan a último cuarto. La idea
 *   es disponer de info más gestionable/funcional en tiempo real. Veo
 *   demasiado xG.»
 *
 * Todo desde el evento a evento de Opta, como el resto de la sala:
 * - Pase = «Pass», «BlockedPass» u «OffsidePass». Completado = `ok` (Opta
 *   «PsCompleted»); los dos últimos son siempre fallados. Comprobado con el
 *   RM-Celta del 21/11: los 891 completados traen receptor y los 169 fallados
 *   ninguno, todos con su punto final.
 * - x, y de 0 a 100 hacia la portería contraria del que pasa.
 * - Último cuarto = x ≥ 75 (los últimos ~26 m).
 * - Secuencia = la cadena de acciones de un equipo sin que el rival tenga el
 *   balón: se corta con una acción con balón del rival, una falta o un córner
 *   señalados, o un saque. Llega al último cuarto si un pase completado acaba
 *   en x ≥ 75 habiendo empezado la cadena antes de esa raya.
 *
 * Cuentas puras, sin React.
 */

import { type Lado, type Partido } from "@/lib/sala/modelo";

export type Pase = {
  /** Índice estable dentro del partido (para elegirlo y reproducirlo). */
  i: number;
  lado: Lado;
  parte: number;
  /** Tiempo de juego continuo (ver `Ev.min`): para ordenar y comparar con el minuto que se ve. */
  min: number;
  /** El minuto del reloj de Opta: para enseñarlo (45+2′), el vídeo y los bloques de 15′. */
  reloj: number;
  jugador: string;
  receptor: string;
  x: number;
  y: number;
  fx: number;
  fy: number;
  ok: boolean;
  /** «banda», «puerta», «corner» o «» (en juego). */
  saque: string;
  /** Completado que acerca el balón a la portería al menos un 25 % (la regla de lib/opta-directo-mapas). */
  progresivo: boolean;
  /** Fallado por bloqueo o fuera de juego (para el texto). */
  motivo: "" | "bloqueado" | "fuera de juego";
};

const PASES = new Set(["Pass", "BlockedPass", "OffsidePass"]);
/** Del rival, no le quitan el balón al que lo tiene (duelos perdidos o sin dueño). */
const SIN_POSESION = new Set(["Aerial", "Challenge", "AttemptedTackle", "PenaltyFaced"]);
/** Reanudaciones señaladas (Opta las da para los dos equipos): cortan la cadena. */
const PARADA = new Set(["Corner", "FreeKick", "Foul", "Card", "OffsideProvoked"]);
const TIROS = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);

const esCorner = (x: number, y: number) => x >= 99 && (y <= 1 || y >= 99);
/** Distancia a la portería contraria (en metros aproximados de un campo de 105 × 68). */
const aPorteria = (x: number, y: number) => Math.hypot((100 - x) * 1.05, (50 - y) * 0.68);
export const metros = (p: Pase) => Math.hypot((p.fx - p.x) * 1.05, (p.fy - p.y) * 0.68);

/** Todos los pases del partido hasta t, en orden. */
export function pasesHasta(p: Partido, t: number): Pase[] {
  const out: Pase[] = [];
  p.eventos.forEach((e, i) => {
    if (e.min > t || !PASES.has(e.tipo) || e.fx == null || e.fy == null) return;
    const ok = e.tipo === "Pass" && e.ok;
    const d0 = aPorteria(e.x, e.y), d1 = aPorteria(e.fx, e.fy);
    out.push({
      i,
      lado: e.lado,
      parte: e.parte,
      min: e.min,
      reloj: e.reloj,
      jugador: e.jugador,
      receptor: ok ? e.receptor : "",
      x: e.x,
      y: e.y,
      fx: e.fx,
      fy: e.fy,
      ok,
      saque: e.saque || (esCorner(e.x, e.y) ? "corner" : ""),
      progresivo: ok && !e.saque && d1 <= d0 * 0.75,
      motivo: e.tipo === "BlockedPass" ? "bloqueado" : e.tipo === "OffsidePass" ? "fuera de juego" : "",
    });
  });
  return out;
}

/* ------------------------------------------------------------------ */
/*  TRAMOS                                                             */
/* ------------------------------------------------------------------ */

/** Tramo del panel de pases: el «Mirar» de arriba o un bloque de 15′ (el descuento va con el último de su parte). */
export type TramoPase = "arriba" | "b0" | "b1" | "b2" | "b3" | "b4" | "b5";
export const BLOQUES: { k: TramoPase; t: string }[] = [
  { k: "b0", t: "0-15′" },
  { k: "b1", t: "15-30′" },
  { k: "b2", t: "30-45′" },
  { k: "b3", t: "45-60′" },
  { k: "b4", t: "60-75′" },
  { k: "b5", t: "75-90′" },
];
/** El bloque de 15′ por el minuto del RELOJ (`reloj`, no el tiempo de juego): el 45+3′ de la 1.ª va con el 30-45′. */
export const bloqueDe = (parte: number, min: number) => (parte === 1 ? Math.min(2, Math.max(0, Math.floor(min / 15))) : 3 + Math.min(2, Math.max(0, Math.floor((min - 45) / 15))));

/* ------------------------------------------------------------------ */
/*  MATRIZ PASADOR × RECEPTOR                                          */
/* ------------------------------------------------------------------ */

export type FilaMatriz = { id: string; dorsal: string; corto: string; intentos: number; completados: number; recibidos: number };
export type Matriz = { jugadores: FilaMatriz[]; celda: Map<string, number>; max: number; pareja: { a: string; b: string; n: number } | null };

export function matriz(p: Partido, lista: Pase[]): Matriz {
  const filas = new Map<string, FilaMatriz>();
  const fila = (id: string) => {
    let f = filas.get(id);
    if (!f) {
      const j = p.jugadores.get(id);
      f = { id, dorsal: j?.dorsal ?? "", corto: j?.corto ?? "?", intentos: 0, completados: 0, recibidos: 0 };
      filas.set(id, f);
    }
    return f;
  };
  const celda = new Map<string, number>();
  for (const x of lista) {
    const f = fila(x.jugador);
    f.intentos++;
    if (x.ok && x.receptor) {
      f.completados++;
      fila(x.receptor).recibidos++;
      const k = `${x.jugador}>${x.receptor}`;
      celda.set(k, (celda.get(k) ?? 0) + 1);
    }
  }
  const jugadores = [...filas.values()].sort((a, b) => b.intentos + b.recibidos - (a.intentos + a.recibidos));
  let max = 0;
  let pareja: Matriz["pareja"] = null;
  for (const [k, n] of celda) {
    if (n > max) {
      max = n;
      const [a, b] = k.split(">");
      pareja = { a, b, n };
    }
  }
  return { jugadores, celda, max, pareja };
}

/* ------------------------------------------------------------------ */
/*  SECUENCIAS QUE LLEGAN AL ÚLTIMO CUARTO                             */
/* ------------------------------------------------------------------ */

export const ULTIMO_CUARTO = 75;

export type Secuencia = {
  lado: Lado;
  parte: number;
  /** Tiempo de juego del arranque y del final (para comparar). */
  desde: number;
  hasta: number;
  /** El minuto del reloj del arranque (para enseñarlo). */
  relojDesde: number;
  /** Los pases de la cadena, en orden (completados y el fallado que la acaba, si lo hay). */
  pases: Pase[];
  completados: number;
  /** Quiénes la tocan, en orden y sin repetir seguidos. */
  cadena: string[];
  /** Cómo acaba: remate, gol, pérdida o el balón parado. */
  final: "gol" | "remate" | "perdida" | "parada" | "sigue";
  /** Dónde arranca (x de 0 a 100). */
  x0: number;
};

/** Las cadenas de pases de cada equipo hasta t que llegan al último cuarto, en orden. */
export function secuenciasUltimoCuarto(p: Partido, t: number): Secuencia[] {
  const todos = pasesHasta(p, t);
  const porEvento = new Map(todos.map((x) => [x.i, x]));
  const out: Secuencia[] = [];
  type Abierta = { lado: Lado; parte: number; desde: number; hasta: number; relojDesde: number; pases: Pase[]; x0: number; llega: boolean; cadena: string[] };
  let a: Abierta | null = null;

  const cierra = (final: Secuencia["final"]) => {
    if (a && a.llega) {
      const completados = a.pases.filter((x) => x.ok).length;
      out.push({ lado: a.lado, parte: a.parte, desde: a.desde, hasta: a.hasta, relojDesde: a.relojDesde, pases: a.pases, completados, cadena: a.cadena, final, x0: a.x0 });
    }
    a = null;
  };
  const toca = (id: string) => {
    if (a && id && a.cadena[a.cadena.length - 1] !== id) a.cadena.push(id);
  };

  for (let i = 0; i < p.eventos.length; i++) {
    const e = p.eventos[i];
    if (e.min > t) break;
    if (a && (e.parte !== a.parte || e.min - a.hasta > 0.75)) cierra("sigue");
    if (PARADA.has(e.tipo)) {
      if (a) cierra("parada");
      continue;
    }
    if (a && e.lado !== a.lado) {
      if (SIN_POSESION.has(e.tipo)) continue;
      cierra("perdida");
      /* La acción del rival abre (si es suya con balón) su propia cadena: sigue abajo. */
    }
    const pase = porEvento.get(i);
    if (pase && pase.saque && a) cierra("parada");
    if (!a) {
      if (SIN_POSESION.has(e.tipo) || e.tipo === "Save" || e.tipo === "Clearance") continue;
      a = { lado: e.lado, parte: e.parte, desde: e.min, hasta: e.min, relojDesde: e.reloj, pases: [], x0: e.x, llega: false, cadena: [] };
    }
    a.hasta = e.min;
    toca(e.jugador);
    if (TIROS.has(e.tipo) || e.tipo === "GolPropia") {
      cierra(e.tipo === "Goal" || e.tipo === "GolPropia" ? "gol" : "remate");
      continue;
    }
    if (pase) {
      a.pases.push(pase);
      if (pase.ok) {
        toca(pase.receptor);
        if (a.x0 < ULTIMO_CUARTO && pase.fx >= ULTIMO_CUARTO) a.llega = true;
      } else {
        cierra("perdida");
      }
      continue;
    }
    if (e.tipo === "Dispossessed" || (e.tipo === "TakeOn" && !e.ok)) cierra("perdida");
  }
  if (a) cierra("sigue");
  return out;
}

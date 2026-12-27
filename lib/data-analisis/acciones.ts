/**
 * ACCIONES POR TIPO (27/12/2026, radar semanal h4, aprobado por el analista).
 *
 * La tabla que va encima de la radiografía en «Área de mejora»: por cada tipo
 * de acción, cuántas hace por 90′, qué porcentaje le sale y en qué puesto
 * queda («n.º 3 de 41») entre los de su demarcación en la categoría. Idea
 * sacada del panel por acción de StatsBomb.
 *
 * Sale de la misma descarga de Wyscout que el resto de la pestaña
 * (/api/data-analisis, `Search results` de los dos grupos de Primera RFEF) y
 * de la misma población: los de su puesto (`puestoDe`) con 450′ o más (90′ si
 * con 450′ no llegan a 15). Él entra siempre en la cuenta, juegue lo que juegue.
 *
 * El acierto sólo se ordena entre quienes lo han intentado al menos
 * `INTENTOS_MIN` veces en la temporada: un 100 % de dos regates no es el n.º 1.
 * Si él no llega, se enseña su porcentaje sin puesto («pocos intentos»).
 *
 * Wyscout no da recuperaciones como tal: la fila «Recuperaciones» es su
 * «Acciones defensivas realizadas» (las acciones sin balón que acaban con el
 * balón para su equipo o cortan el ataque). Las recuperaciones de Opta están
 * en el bloque de Opta de la misma pestaña.
 */

import type { FilaJugador } from "./leer";
import type { Puesto } from "./individual";

export type TipoAccion = {
  clave: string;
  nombre: string;
  /** Columna por 90′ (el volumen). */
  volumen: string;
  /** Columna del acierto, en % (si la acción lo tiene). */
  acierto?: string;
  /** Qué es el acierto en palabras («a puerta», «ganados»…). */
  queEsAcierto?: string;
  /** Sólo para estos puestos. Sin esto: todos menos el portero. */
  puestos?: Puesto[];
  /** También para el portero. */
  portero?: boolean;
};

/** Acciones mínimas en sus minutos (las suyas o las de la mediana del puesto) para que la fila salga. */
export const ACCIONES_MIN = 10;

/** Intentos mínimos en la temporada para entrar en el orden del acierto. */
export const INTENTOS_MIN = 15;

export const TIPOS_ACCION: TipoAccion[] = [
  { clave: "pases", nombre: "Pases", volumen: "Pases/90", acierto: "Precisión pases, %", queEsAcierto: "acertados", portero: true },
  { clave: "progresivos", nombre: "Pases progresivos", volumen: "Pases progresivos/90", acierto: "Precisión pases progresivos, %", queEsAcierto: "acertados" },
  { clave: "largos", nombre: "Pases largos", volumen: "Pases largos/90", acierto: "Precisión pases largos, %", queEsAcierto: "acertados", puestos: ["POR"] },
  { clave: "centros", nombre: "Centros", volumen: "Centros/90", acierto: "Precisión centros, %", queEsAcierto: "a un compañero", puestos: ["LAT", "MED", "BAN", "DEL"] },
  { clave: "regates", nombre: "Regates", volumen: "Regates/90", acierto: "Regates realizados, %", queEsAcierto: "logrados", puestos: ["LAT", "MED", "BAN", "DEL"] },
  { clave: "remates", nombre: "Remates", volumen: "Remates/90", acierto: "Tiros a la portería, %", queEsAcierto: "a puerta", puestos: ["MED", "BAN", "DEL"] },
  { clave: "duelos", nombre: "Duelos", volumen: "Duelos/90", acierto: "Duelos ganados, %", queEsAcierto: "ganados" },
  { clave: "aereos", nombre: "Duelos aéreos", volumen: "Duelos aéreos en los 90", acierto: "Duelos aéreos ganados, %", queEsAcierto: "ganados" },
  { clave: "interceptaciones", nombre: "Interceptaciones", volumen: "Interceptaciones/90" },
  { clave: "recuperaciones", nombre: "Recuperaciones", volumen: "Acciones defensivas realizadas/90" },
  { clave: "salidas", nombre: "Salidas", volumen: "Salidas/90", puestos: ["POR"] },
];

const aplica = (t: TipoAccion, puesto: Puesto) => (t.puestos ? t.puestos.includes(puesto) : puesto !== "POR" || Boolean(t.portero));

export type Puestito = {
  /** n.º X (1 = el mejor). */
  n: number;
  /** de Y. */
  de: number;
  /** 0-100: 100 el primero, 0 el último. */
  pct: number;
};

export type FilaAccion = {
  tipo: TipoAccion;
  /** Por 90′. */
  porNoventa: number;
  /** Aprox. en la temporada (por 90 × minutos / 90). */
  total: number;
  volumen: Puestito;
  /** En %, si la acción lo tiene. */
  acierto: number | null;
  /** Puesto en el acierto; null si no tiene intentos suficientes. */
  aciertoPuesto: Puestito | null;
};

const numero = (j: FilaJugador, c: string) => {
  const v = j.datos?.[c];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

/** n.º X de Y: 1 + los que tienen una cifra mejor (los empates comparten puesto). */
export function puestoEn(valor: number, valores: number[]): Puestito {
  const de = valores.length;
  const n = 1 + valores.filter((v) => v > valor).length;
  return { n, de, pct: de > 1 ? Math.round((100 * (de - n)) / (de - 1)) : 50 };
}

/**
 * La tabla de un jugador.
 *
 * `pares`: los de su puesto con los minutos mínimos (él puede estar o no: se
 * le añade). Devuelve sólo las acciones de su puesto de las que hay dato suyo.
 */
export function accionesPorTipo(fila: FilaJugador, pares: FilaJugador[], puesto: Puesto): FilaAccion[] {
  const grupo = pares.includes(fila) ? pares : [...pares, fila];
  const intentos = (j: FilaJugador, t: TipoAccion) => ((numero(j, t.volumen) ?? 0) * j.minutos) / 90;

  return TIPOS_ACCION.filter((t) => aplica(t, puesto)).flatMap((t) => {
    const suyo = numero(fila, t.volumen);
    if (suyo === null) return [];
    const vols = grupo.map((j) => numero(j, t.volumen)).filter((v): v is number => v !== null);
    if (vols.length < 2) return [];
    /* La misma regla que «Lo que le distingue»: una acción que ni la mediana de su puesto haría 10 veces en sus minutos es demasiado rara para ordenarla. */
    const orden = [...vols].sort((a, b) => a - b);
    if ((Math.max(orden[Math.floor(orden.length / 2)], suyo) * fila.minutos) / 90 < ACCIONES_MIN) return [];

    let acierto: number | null = null;
    let aciertoPuesto: Puestito | null = null;
    if (t.acierto) {
      acierto = numero(fila, t.acierto);
      if (acierto !== null && intentos(fila, t) >= INTENTOS_MIN) {
        const conIntentos = grupo
          .filter((j) => intentos(j, t) >= INTENTOS_MIN)
          .map((j) => numero(j, t.acierto!))
          .filter((v): v is number => v !== null);
        if (conIntentos.length >= 2) aciertoPuesto = puestoEn(acierto, conIntentos);
      }
    }

    return [
      {
        tipo: t,
        porNoventa: suyo,
        total: Math.round((suyo * fila.minutos) / 90),
        volumen: puestoEn(suyo, vols),
        acierto,
        aciertoPuesto,
      },
    ];
  });
}

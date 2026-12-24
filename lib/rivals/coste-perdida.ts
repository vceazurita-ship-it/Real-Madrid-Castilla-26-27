/**
 * QUÉ LE CUESTA AL RIVAL PERDERLA EN CAMPO CONTRARIO, Y SI YA ARRIESGA MENOS
 * (Cómo juega, 24/12/2026, idea de X). Con el evento a evento de Opta
 * (`opta:directo:<partido>`) de todos sus partidos de la temporada:
 *
 * - Pérdida: pase fallado, regate perdido o robo en conducción (`esPerdida`),
 *   sin saques de banda ni de puerta, con x ≥ 50 (donde está quien la pierde).
 * - Acaba en remate en contra: el contrario remata en la misma parte y en los
 *   15 s siguientes. Cada remate se apunta sólo a la ÚLTIMA pérdida anterior
 *   del rival, esté donde esté: si entre medias la recupera y la vuelve a
 *   perder en su campo, ese remate no es de la primera.
 * - % de pases hacia delante: de sus pases en juego con punto final, los que
 *   avanzan más metros de los que se abren (cono de 45° hacia la portería).
 *
 * Últimos 5 frente al resto: cociente de sumas en los remates por pérdida;
 * media de partidos en lo demás, que es lo que pintan las rayas del gráfico.
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import { esPaseEnJuego, pierde, type EventoDirecto } from "@/lib/opta-directo-mapas";

export const ULTIMOS = 5;
/** Partidos anteriores que hacen falta para comparar. */
export const MIN_RESTO = 3;
export const VENTANA_S = 15;
/** Pierde menos (o más): 10 % de cambio en las pérdidas por partido. */
export const UMBRAL_PERDIDAS = 0.1;
/** Arriesga menos (o más): 2 puntos de % de pases hacia delante. */
export const UMBRAL_ADELANTE = 0.02;
/** El coste cambia: 40 % menos (o más) remates de los esperados, y al menos 1,5 de diferencia. */
export const UMBRAL_COSTE = 0.4;
export const MIN_DIF_REMATES = 1.5;
/** Por debajo, perderla arriba apenas le cuesta (remates en contra por partido). */
export const POCO_COSTE = 0.5;

const TIROS = new Set(["Goal", "Miss", "AttemptSaved", "Post"]);
const LARGO = 105;
const ANCHO = 68;

export type PerdidaArriba = { x: number; y: number; cara: boolean };
export type FilaCoste = {
  partido: string;
  fecha: string;
  oponente: string;
  perdidas: PerdidaArriba[];
  /** Pérdidas en campo contrario que acaban en remate en contra. */
  caras: number;
  pases: number;
  adelante: number;
  /** Tanto por uno. */
  pctAdelante: number | null;
};

const haciaDelante = (e: EventoDirecto) => {
  const dx = ((e.finX! - e.x) * LARGO) / 100;
  const dy = ((e.finY! - e.y) * ANCHO) / 100;
  return dx > 0 && dx >= Math.abs(dy);
};

/** Un partido. `null` si el equipo no sale en los eventos. `ev`, en orden de partido. */
export function filaCoste(p: { partido: string; fecha: string; oponente: string; eventos: EventoDirecto[] }, teamId: string): FilaCoste | null {
  let suyo = false;
  let pases = 0;
  let adelante = 0;
  let ultima: EventoDirecto | null = null;
  const arriba: EventoDirecto[] = [];
  const caras = new Set<EventoDirecto>();
  for (const e of p.eventos) {
    if (e.teamId === teamId) {
      suyo = true;
      if (esPaseEnJuego(e) && e.finX != null && e.finY != null) {
        pases += 1;
        if (haciaDelante(e)) adelante += 1;
      }
      if (pierde(e) && !e.saque) {
        ultima = e;
        if (e.x >= 50) arriba.push(e);
      }
    } else if (e.teamId && ultima && TIROS.has(e.tipo) && e.parte === ultima.parte && e.segundo - ultima.segundo <= VENTANA_S) {
      caras.add(ultima);
    }
  }
  if (!suyo) return null;
  const perdidas = arriba.map((e) => ({ x: e.x, y: e.y, cara: caras.has(e) }));
  return {
    partido: p.partido,
    fecha: p.fecha,
    oponente: p.oponente,
    perdidas,
    caras: perdidas.filter((q) => q.cara).length,
    pases,
    adelante,
    pctAdelante: pases ? adelante / pases : null,
  };
}

const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

export type TramoCoste = {
  partidos: number;
  /** Por partido. */
  perdidas: number;
  /** Por partido. */
  caras: number;
  totalPerdidas: number;
  totalCaras: number;
  /** Remates en contra por pérdida (tanto por uno). */
  coste: number;
  /** Media de partidos del % de pases hacia delante (tanto por uno). */
  adelante: number;
};

export function tramoCoste(filas: FilaCoste[]): TramoCoste {
  const totalPerdidas = filas.reduce((s, f) => s + f.perdidas.length, 0);
  const totalCaras = filas.reduce((s, f) => s + f.caras, 0);
  return {
    partidos: filas.length,
    perdidas: media(filas.map((f) => f.perdidas.length)),
    caras: media(filas.map((f) => f.caras)),
    totalPerdidas,
    totalCaras,
    coste: totalPerdidas ? totalCaras / totalPerdidas : 0,
    adelante: media(filas.map((f) => f.pctAdelante).filter((v): v is number => v != null)),
  };
}

/* ------------------------------ zonas ------------------------------ */

export type Carril = "izquierda" | "centro" | "derecha";
export type ZonaCoste = { x0: number; x1: number; y0: number; y1: number; carril: Carril; altura: string; perdidas: number; caras: number };

/** La y de Opta tiene el 0 en la banda derecha del que ataca. */
const CARRILES: { carril: Carril; y0: number; y1: number }[] = [
  { carril: "izquierda", y0: 200 / 3, y1: 100 },
  { carril: "centro", y0: 100 / 3, y1: 200 / 3 },
  { carril: "derecha", y0: 0, y1: 100 / 3 },
];
const ALTURAS = [
  { altura: "pasado el medio campo", x0: 50, x1: 200 / 3 },
  { altura: "en la entrada al último tercio", x0: 200 / 3, x1: 250 / 3 },
  { altura: "cerca del área", x0: 250 / 3, x1: 100 },
];

/** El campo contrario en 9 zonas iguales. */
export function zonasCoste(filas: FilaCoste[]): ZonaCoste[] {
  const zonas = ALTURAS.flatMap((a) => CARRILES.map((c) => ({ ...a, ...c, perdidas: 0, caras: 0 })));
  for (const f of filas)
    for (const p of f.perdidas) {
      const i = Math.min(2, Math.max(0, Math.floor((p.x - 50) / (50 / 3))));
      const j = p.y >= 200 / 3 ? 0 : p.y >= 100 / 3 ? 1 : 2;
      const z = zonas[i * 3 + j];
      z.perdidas += 1;
      if (p.cara) z.caras += 1;
    }
  return zonas;
}

/** La que más remates le cuesta (a igualdad, la de más remates por pérdida). Con menos de 2 no se señala ninguna. */
export function zonaMasCara(zonas: ZonaCoste[]): ZonaCoste | null {
  const [z] = [...zonas].sort((a, b) => b.caras - a.caras || b.caras / (b.perdidas || 1) - a.caras / (a.perdidas || 1));
  return z && z.caras >= 2 ? z : null;
}

/* ------------------------------ lectura ------------------------------ */

export type Cambio = "menos" | "igual" | "mas";
export type LecturaCoste = {
  clave: "sin-comparar" | "poca" | "corregida" | "a-medias" | "abierta";
  /** La pastilla. */
  estado: string;
  /** El titular, sin cifras. */
  frase: string;
  perdidas: Cambio;
  adelante: Cambio;
  coste: Cambio;
};

const cambio = (dif: number, umbral: number): Cambio => (dif <= -umbral ? "menos" : dif >= umbral ? "mas" : "igual");

/** `ult` = sus últimos 5; `resto` = los de antes. */
export function lecturaCoste(ult: TramoCoste, resto: TramoCoste): LecturaCoste {
  if (ult.partidos < ULTIMOS || resto.partidos < MIN_RESTO)
    return { clave: "sin-comparar", estado: "Aún sin comparar", frase: "faltan partidos para saber si ha cambiado", perdidas: "igual", adelante: "igual", coste: "igual" };

  const perdidas = cambio(resto.perdidas ? ult.perdidas / resto.perdidas - 1 : 0, UMBRAL_PERDIDAS);
  const adelante = cambio(ult.adelante - resto.adelante, UMBRAL_ADELANTE);
  /* Los remates que le tocarían en estos 5 con lo que le costaba antes cada pérdida. */
  const esperados = ult.totalPerdidas * resto.coste;
  const dif = ult.totalCaras - esperados;
  const coste: Cambio = Math.abs(dif) < MIN_DIF_REMATES ? "igual" : cambio(esperados ? dif / esperados : 1, UMBRAL_COSTE);
  const base = { perdidas, adelante, coste };

  if (ult.caras < POCO_COSTE && resto.caras < POCO_COSTE)
    return { ...base, clave: "poca", estado: "Poca renta", frase: "perderla arriba apenas le cuesta remates" };

  if (coste === "menos") {
    const frase =
      perdidas === "menos"
        ? adelante === "menos"
          ? "pierde menos porque arriesga menos, y ya no se la rematan igual"
          : "pierde menos sin arriesgar menos, y protege mejor la pérdida"
        : "pierde las mismas o más, pero ya protege mejor la pérdida";
    return { ...base, clave: "corregida", estado: "La está corrigiendo", frase };
  }
  if (perdidas === "menos")
    return {
      ...base,
      clave: "a-medias",
      estado: "Menos ocasiones, igual de abierto",
      frase: adelante === "menos" ? "pierde menos porque arriesga menos, pero sigue quedando abierto" : "pierde menos sin arriesgar menos, pero sigue quedando abierto",
    };
  return {
    ...base,
    clave: "abierta",
    estado: "Vía real",
    frase: coste === "mas" ? "cada pérdida le cuesta más que antes" : adelante === "menos" ? "arriesga menos, pero pierde igual y sigue quedando abierto" : "sigue arriesgando y quedando abierto",
  };
}

/**
 * PORTERO: CUÁNTOS TIROS RECIBE FRENTE A CUÁNTOS GOLES EVITA
 * (ficha del portero en /rivals, 02/12/2026, idea de X).
 *
 * Opta, `opta:jugadores` (temporada): remates a puerta recibidos = paradas +
 * goles encajados (Saves + GAg); goles evitados = GABA (xG a puerta en contra
 * menos encajados). Las dos cifras, por 90′. Las medianas de los porteros de
 * la categoría con MINUTOS_PLANO′ o más parten el plano en cuatro.
 *
 * Desde dónde le marcan: los goles de `opta:remates` que encaja su equipo en
 * los partidos que él juega (`opta:jugadores-partidos`), por zona, frente al
 * reparto de todos los goles de la categoría.
 */

import { num, type Celda } from "@/lib/opta";
import type { Remate } from "@/lib/opta-eventos";

type Fila = Record<string, Celda>;

/** Minutos para entrar en la nube y en las medianas. */
export const MINUTOS_PLANO = 450;
/** Por debajo de esto no se le juzga (la frase avisa de que es poco). */
export const MINUTOS_PORTERO = 270;

export type PuntoPortero = {
  playerId: string;
  jugador: string;
  equipo: string;
  minutos: number;
  aPuerta: number;
  encajados: number;
  evitados: number;
  aPuerta90: number;
  evitados90: number;
};

export type Cuadrante = "imbatible" | "trabajo" | "sobrepasado" | "poco";

export const CUADRANTES: Record<Cuadrante, { texto: string; orden: string; color: string }> = {
  imbatible: {
    texto: "Imbatible",
    orden: "Le tiran más que a la media y aun así para por encima de lo esperado: no basta con probarle, hay que llegar con ocasiones claras.",
    color: "#34D399",
  },
  trabajo: {
    texto: "Mucho trabajo",
    orden: "Le llegan muchos remates y algo se le escapa: su defensa le deja expuesto. Hay que cargarle de tiros a puerta.",
    color: "#F59E0B",
  },
  sobrepasado: {
    texto: "Sobrepasado",
    orden: "Le llega poco y aun así encaja más de lo que le toca: compensa probarle pronto y desde lejos.",
    color: "#F87171",
  },
  poco: {
    texto: "Poco exigido",
    orden: "Le tiran poco y lo que le llega lo resuelve: su defensa le protege. Hay que llegar hasta el área para batirle.",
    color: "#60A5FA",
  },
};

export type Zona = "penalti" | "pequena" | "area" | "fuera";

export const ZONAS: { k: Zona; nombre: string }[] = [
  { k: "pequena", nombre: "Área pequeña" },
  { k: "area", nombre: "Resto del área" },
  { k: "fuera", nombre: "Fuera del área" },
  { k: "penalti", nombre: "Penalti" },
];

/* Coordenadas de Opta (x 0-100 hacia la portería que se ataca, y 0-100). */
export function zonaDe(r: Pick<Remate, "x" | "y" | "situacion" | "tipo">): Zona {
  if (r.tipo === "PenaltyGoal" || r.situacion === "Penalty") return "penalti";
  if (r.x >= 94.2 && r.y >= 36.8 && r.y <= 63.2) return "pequena";
  if (r.x >= 83 && r.y >= 21.1 && r.y <= 78.9) return "area";
  return "fuera";
}

/** Metros a la portería (campo de 105 × 68). */
export const distanciaDe = (r: Pick<Remate, "x" | "y">) => Math.hypot((100 - r.x) * 1.05, (r.y - 50) * 0.68);

export type RepartoZonas = Record<Zona, number> & { total: number; distanciaMedia: number | null };

function reparte(goles: Remate[]): RepartoZonas {
  const out: RepartoZonas = { penalti: 0, pequena: 0, area: 0, fuera: 0, total: goles.length, distanciaMedia: null };
  const sinPenalti: number[] = [];
  for (const g of goles) {
    const z = zonaDe(g);
    out[z] += 1;
    if (z !== "penalti") sinPenalti.push(distanciaDe(g));
  }
  out.distanciaMedia = sinPenalti.length ? sinPenalti.reduce((s, d) => s + d, 0) / sinPenalti.length : null;
  return out;
}

const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

function punto(f: Fila): PuntoPortero | null {
  const minutos = num(f.Min);
  const paradas = num(f.Saves);
  const encajados = num(f.GAg);
  const evitados = num(f.GABA);
  if (!minutos || minutos <= 0 || paradas == null || encajados == null || evitados == null) return null;
  const aPuerta = paradas + encajados;
  return {
    playerId: String(f.playerId ?? ""),
    jugador: String(f.jugador ?? ""),
    equipo: String(f.equipo ?? ""),
    minutos: Math.round(minutos),
    aPuerta,
    encajados,
    evitados,
    aPuerta90: (aPuerta / minutos) * 90,
    evitados90: (evitados / minutos) * 90,
  };
}

export type LecturaPortero = {
  yo: PuntoPortero;
  nube: PuntoPortero[];
  medianaAPuerta: number;
  medianaEvitados: number;
  cuadrante: Cuadrante | null;
  /** «Encaja menos de lo que le corresponde…» */
  frase: string;
  suyos: RepartoZonas;
  liga: RepartoZonas;
  /** «Le marcan sobre todo desde…» (vacío si no ha encajado). */
  fraseZonas: string;
};

const coma = (v: number, d = 2) => v.toFixed(d).replace(".", ",");
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function porteroTirosEvitados(
  suya: Fila,
  jugadores: Fila[],
  remates: Remate[],
  jugPartidos: Fila[],
): LecturaPortero | null {
  if (String(suya.puesto ?? "") !== "Goalkeeper") return null;
  const yo = punto(suya);
  if (!yo || yo.minutos < 90) return null;

  const nube = jugadores
    .filter((f) => String(f.puesto ?? "") === "Goalkeeper" && String(f.playerId ?? "") !== yo.playerId)
    .map(punto)
    .filter((p): p is PuntoPortero => p != null && p.minutos >= MINUTOS_PLANO);
  const muestra = [...nube, ...(yo.minutos >= MINUTOS_PLANO ? [yo] : [])];
  const medianaAPuerta = mediana(muestra.map((p) => p.aPuerta90));
  const medianaEvitados = mediana(muestra.map((p) => p.evitados90));
  if (medianaAPuerta == null || medianaEvitados == null) return null;

  const juzgable = yo.minutos >= MINUTOS_PORTERO;
  const arriba = yo.evitados90 >= medianaEvitados;
  const derecha = yo.aPuerta90 >= medianaAPuerta;
  const cuadrante: Cuadrante | null = !juzgable
    ? null
    : arriba
      ? derecha
        ? "imbatible"
        : "poco"
      : derecha
        ? "trabajo"
        : "sobrepasado";

  const ev = yo.evitados;
  const frase = !juzgable
    ? `Sólo lleva ${yo.minutos}′: es pronto para decir si encaja más o menos de lo que le toca.`
    : Math.abs(ev) < 0.5
      ? `Encaja lo que le corresponde: ${yo.encajados} goles con ${yo.aPuerta} remates a puerta recibidos (${ev >= 0 ? "+" : "−"}${coma(Math.abs(ev), 1)} goles evitados).`
      : ev > 0
        ? `Encaja menos de lo que le corresponde: ${coma(ev, 1)} goles menos de los que dan los remates a puerta que recibe (${yo.encajados} encajados en ${yo.aPuerta} a puerta).`
        : `Encaja más de lo que le corresponde: ${coma(-ev, 1)} goles más de los que dan los remates a puerta que recibe (${yo.encajados} encajados en ${yo.aPuerta} a puerta).`;

  /* Los goles que encaja su equipo en los partidos que juega ENTEROS (03/12/2026, revisión: en uno con cambio de portero entraban los goles del otro). */
  const suyos = new Map<string, string>();
  for (const f of jugPartidos) {
    if (String(f.playerId ?? "") !== yo.playerId) continue;
    const min = num(f.Min);
    if (min && min >= 89) suyos.set(String(f.partido ?? ""), String(f.teamId ?? ""));
  }
  const teamId = String(suya.teamId ?? "");
  const golesLiga = remates.filter((r) => r.gol);
  const golesSuyos = golesLiga.filter((r) => suyos.has(r.partido) && r.rivalId === (suyos.get(r.partido) || teamId));
  const repSuyo = reparte(golesSuyos);
  const repLiga = reparte(golesLiga);

  let fraseZonas = "";
  if (repSuyo.total) {
    const fuera = pct(repSuyo.fuera, repSuyo.total);
    const fueraLiga = pct(repLiga.fuera, repLiga.total);
    const dist = repSuyo.distanciaMedia != null ? ` A una media de ${coma(repSuyo.distanciaMedia, 1)} m (sin penaltis).` : "";
    const lejos =
      fuera >= fueraLiga + 8
        ? " Le hacen daño desde lejos: compensa probarle desde fuera."
        : fuera <= fueraLiga - 8
          ? " Desde lejos apenas le marcan: hay que llegar al área."
          : "";
    fraseZonas = `De sus ${repSuyo.total} goles en contra, ${repSuyo.fuera} desde fuera del área (${fuera} %; en la categoría, ${fueraLiga} %), ${repSuyo.area} en el resto del área, ${repSuyo.pequena} en el área pequeña y ${repSuyo.penalti} de penalti.${dist}${lejos}`;
  }

  return { yo, nube, medianaAPuerta, medianaEvitados, cuadrante, frase, suyos: repSuyo, liga: repLiga, fraseZonas };
}

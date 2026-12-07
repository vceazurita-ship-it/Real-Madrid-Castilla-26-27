/**
 * LOS RESULTADOS DE LA QUINIELA, DESDE OPTA (07/12/2026).
 *
 * El analista: «que la actualización de los resultados de la quiniela salga de
 * Opta, que lo tenemos en directo y no da error». Desde el 02/12 BeSoccer sirve
 * una página antirrobots («Client Challenge») y la J15 se quedó con 2 de 9.
 *
 * El directo de Opta (`scripts/opta-directo.mjs`) ya guarda cada partido de
 * Primera RFEF que sigue —los dos grupos— en dos documentos:
 *
 *   opta:directo           el del día, con `cuadra` (los goles oficiales casan
 *                          con el evento a evento: Opta marca «Played» antes de
 *                          tenerlo todo, lo del Real Madrid-PSV 3-1 que fue 5-1)
 *   opta:directo:archivo   todos los ya leídos: fecha, equipos, goles, estado
 *
 * Aquí sólo se casan esos partidos con los nueve de cada jornada del
 * calendario de la quiniela. Puro: sin red ni base, lo usan el script del
 * ordenador del club y el botón de Ajustes.
 *
 * Sólo cuenta un partido **acabado** («Played») y, si está en el índice del
 * día, que además **cuadre**. Un partido en juego nunca deja signo.
 */

import { CALENDARIO } from "./calendario";
import { nombreClave, type ResultadoPartido } from "./besoccer";

export type PartidoOpta = {
  partido?: string;
  /** "2026-12-06" o "2026-12-06 19:30:00". */
  fecha: string;
  /** Local primero (desde el 14/11; antes podía venir al revés). */
  equipos: string[];
  goles: (number | null)[];
  estado?: string;
  /** Sólo en el índice del día. */
  cuadra?: boolean;
};

/** Opta llama «II» a los filiales; el calendario, «B» («Villarreal CF "B"» = «Villarreal II»). */
function clave(nombre: string) {
  return nombreClave(nombre).replace(/\bii\b/g, "b").replace(/\s+/g, " ").trim();
}

function mismo(uno: string, otro: string) {
  const a = clave(uno);
  const b = clave(otro);

  if (!a || !b) return false;

  return a === b || a.includes(b) || b.includes(a);
}

const dia = (fecha: string) => Date.parse(`${String(fecha).slice(0, 10)}T12:00:00Z`);

const DIA_MS = 86_400_000;

/**
 * El archivo y el índice del día, en una lista. Lo del índice manda: trae
 * `cuadra` y es la lectura más reciente.
 */
export function juntaOpta(archivo: PartidoOpta[] | undefined, delDia: PartidoOpta[] | undefined): PartidoOpta[] {
  const porId = new Map<string, PartidoOpta>();
  const sueltos: PartidoOpta[] = [];

  for (const lista of [archivo ?? [], delDia ?? []]) {
    for (const p of lista) {
      if (!p || !Array.isArray(p.equipos) || p.equipos.length < 2) continue;
      if (p.partido) porId.set(p.partido, { ...porId.get(p.partido), ...p });
      else sueltos.push(p);
    }
  }

  return [...porId.values(), ...sueltos];
}

const acabado = (p: PartidoOpta) =>
  /played|full/i.test(String(p.estado ?? "")) &&
  p.cuadra !== false &&
  typeof p.goles?.[0] === "number" &&
  typeof p.goles?.[1] === "number";

const signoDe = (local: number, visitante: number): "1" | "X" | "2" => (local > visitante ? "1" : local < visitante ? "2" : "X");

/**
 * Los nueve partidos de una jornada con lo que dice Opta.
 *
 * El cruce es por nombres en su orden (cada local-visitante se juega una sola
 * vez por temporada) y no antes de 20 días de la fecha nominal (un aplazado
 * puede ir semanas después). Si sólo aparece al revés —el archivo de antes del
 * 14/11 podía guardar al visitante primero—, vale si es de esa misma semana.
 */
/** El partido de Opta de un cruce del calendario (y si viene con los equipos al revés). */
function casa(uno: { local: string; visitante: string; fecha: string }, partidos: PartidoOpta[]) {
  const nominal = dia(uno.fecha);

  const cerca = (p: PartidoOpta) => Math.abs(dia(p.fecha) - nominal);

  const derecho = partidos
    .filter((p) => mismo(uno.local, p.equipos[0]) && mismo(uno.visitante, p.equipos[1]) && dia(p.fecha) >= nominal - 20 * DIA_MS)
    .sort((a, b) => cerca(a) - cerca(b))[0];

  if (derecho) return { p: derecho, reves: false };

  const reves = partidos
    .filter((p) => mismo(uno.local, p.equipos[1]) && mismo(uno.visitante, p.equipos[0]) && cerca(p) <= 6 * DIA_MS)
    .sort((a, b) => cerca(a) - cerca(b))[0];

  return reves ? { p: reves, reves: true } : null;
}

const golesEnOrden = (p: PartidoOpta, reves: boolean): [number | null, number | null] => {
  const g = [typeof p.goles?.[0] === "number" ? p.goles[0] : null, typeof p.goles?.[1] === "number" ? p.goles[1] : null] as [number | null, number | null];
  return reves ? [g[1], g[0]] : g;
};

/**
 * Los nueve partidos de una jornada con lo que dice Opta.
 *
 * El cruce es por nombres en su orden (cada local-visitante se juega una sola
 * vez por temporada) y no antes de 20 días de la fecha nominal (un aplazado
 * puede ir semanas después). Si sólo aparece al revés —el archivo de antes del
 * 14/11 podía guardar al visitante primero—, vale si es de esa misma semana.
 */
export function resultadosDeOpta(jornada: number, partidos: PartidoOpta[]): ResultadoPartido[] {
  const nuestros = CALENDARIO.filter((uno) => uno.jornada === jornada);

  return nuestros.map((uno, indice) => {
    const hallado = casa(uno, partidos);

    const base = { indice, local: uno.local, visitante: uno.visitante, cuando: hallado ? String(hallado.p.fecha).slice(0, 16) : "" };

    if (!hallado) return { ...base, signo: null, marcador: null, nota: "no está en Opta" };

    const { p, reves } = hallado;

    if (!acabado(p)) {
      return {
        ...base,
        signo: null,
        marcador: null,
        nota: /played|full/i.test(String(p.estado ?? "")) ? "Opta aún no cuadra los goles" : "sin acabar en Opta",
      };
    }

    const [gl, gv] = golesEnOrden(p, reves) as [number, number];

    return { ...base, signo: signoDe(gl, gv), marcador: `${gl}-${gv}` };
  });
}

/*
| EN VIVO (07/12/2026, el analista: «igual que tenemos el directo de los
| partidos en la sala de vídeo y el directo, que la quiniela se actualice a la
| vez»). Lo del índice del día `opta:directo`, que el directo reescribe cada
| minuto: marcador y cómo va el 1-X-2 mientras se juega. No se guarda: el
| signo de la quiniela sólo se escribe al acabar (y cuadrar).
*/
export type VivoOpta = {
  /** "en juego" mientras se juega; "final" acabado y cuadrado; "comprobando" acabado sin cuadrar aún. */
  estado: "por empezar" | "en juego" | "comprobando" | "final";
  marcador: string | null;
  /** El 1-X-2 con el marcador de ahora. */
  va: "1" | "X" | "2" | null;
  hora: string;
};

export function vivoDeOpta(jornada: number, delDia: PartidoOpta[]): (VivoOpta | null)[] {
  return CALENDARIO.filter((uno) => uno.jornada === jornada).map((uno) => {
    const hallado = casa(uno, delDia);
    if (!hallado) return null;
    const { p, reves } = hallado;
    const [gl, gv] = golesEnOrden(p, reves);
    const conMarcador = gl != null && gv != null;
    const terminado = /played|full/i.test(String(p.estado ?? ""));
    const estado: VivoOpta["estado"] = terminado
      ? p.cuadra === false ? "comprobando" : "final"
      : conMarcador ? "en juego" : "por empezar";
    return {
      estado,
      marcador: conMarcador ? `${gl}-${gv}` : null,
      va: conMarcador ? signoDe(gl as number, gv as number) : null,
      hora: String(p.fecha).slice(11, 16),
    };
  });
}

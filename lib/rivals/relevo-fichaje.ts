/**
 * EL QUE LLEGA CONTRA EL QUE SUSTITUYE (ficha del jugador en /rivals,
 * 01/01/2027, idea de X).
 *
 * Un fichaje de invierno no tiene partidos con su nuevo equipo. Lo que sí hay
 * es su último año en la categoría (Wyscout): se pone frente a la temporada del
 * compañero al que quitaría el sitio, los dos en percentil de su puesto. La
 * cuenta corre en el servidor (`/api/data-analisis?relevo=`) con la fila de la
 * hoja RIVALES como pista para encontrarle.
 *
 * - **Sus cifras, de antes de llegar**: esta temporada en otro club si llega a
 *   450′; si no, la que más minutos tenga entre ésta (270′) y la pasada (450′).
 * - **La misma vara**: cada uno contra los de su puesto con 450′ o más en la
 *   temporada de la que salen sus cifras.
 * - **Sólo Primera Federación**: es la única categoría de las descargas. Quien
 *   viene de otra no se puede comparar y se dice.
 * - **Si hay duda de que sea él, no sale.**
 */
import {
  METRICA_JUGADOR_POR_COLUMNA,
  MINUTOS_MINIMOS_ANTERIOR,
  PUESTOS,
  percentilEnPlantilla,
  puestoDe,
  valorDe,
  volumenDelPorcentaje,
  type Puesto,
} from "@/lib/data-analisis/individual";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import type { Unidad } from "@/lib/data-analisis/metricas";
import { nombreCanonico } from "@/lib/data-analisis/nombres";
import { normalizePlayerName } from "@/lib/playerImages";
import { METRICAS_DEL_PUESTO } from "@/lib/rivals/metricas-del-puesto";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { alturaHoja } from "@/lib/rivals/transfermarkt";

/** Más de estos puntos de percentil entre los dos es ganar o perder algo. */
export const SALTO_RELEVO = 20;
/** Lo que pide la ficha para leer a un jugador esta temporada (tres partidos). */
export const MINUTOS_RELEVO = 270;
/** La vara: los de su puesto con estos minutos, sea la temporada que sea. */
export const MINUTOS_VARA = MINUTOS_MINIMOS_ANTERIOR;
export const COMPETICION_WYSCOUT = "Primera Federación";

const IGUALES_MINIMOS = 8;
const INTENTOS_MINIMOS = 15;

/* ------------------------------------------------------------------ */
/*  ¿LLEGÓ CON LA TEMPORADA EMPEZADA?                                  */
/* ------------------------------------------------------------------ */

/** El 1 de septiembre de la temporada en curso: la liga ya ha empezado. */
export function ligaEmpezadaDesde(hoy: Date): string {
  const anio = hoy.getMonth() >= 6 ? hoy.getFullYear() : hoy.getFullYear() - 1;
  return `${anio}-09-01`;
}

/** `fecha` en AAAA-MM-DD; vacía, no se sabe y no cuenta. */
export const llegaConLaLigaEmpezada = (fecha: string, desde: string) => Boolean(fecha) && fecha >= desde;

/* ------------------------------------------------------------------ */
/*  LO QUE SALE                                                        */
/* ------------------------------------------------------------------ */

export type PistasFichaje = { jugador: string; deportivo: string; edad: number | null; altura: number | null; procedencia: string };

export type CifraRelevo = { valor: number; percentil: number };

export type LadoRelevo = {
  /** Como le escribe Wyscout. */
  jugador: string;
  equipo: string;
  /** «Primera Federación 2026/27». */
  competicion: string;
  minutos: number;
  puesto: Puesto;
  puestoLabel: string;
  /** Contra cuántos de su puesto se le mide. */
  iguales: number;
  /** Por columna; falta la que no tiene muestra para leerse. */
  cifras: Record<string, CifraRelevo>;
};

export type CompaneroRelevo = LadoRelevo & { mismoPuesto: boolean };

export type RelevoFichaje = {
  llega: LadoRelevo | null;
  /** Por qué no hay cifras del que llega. */
  motivo: "no-esta" | "pocos-minutos" | null;
  metricas: { columna: string; nombre: string; unidad: Unidad; menosEsMejor: boolean }[];
  /** Los suyos con 270′ o más: primero los de su puesto y lado, de más a menos minutos. El primero es el propuesto. */
  companeros: CompaneroRelevo[];
};

export type FilaRelevo = RelevoFichaje["metricas"][number] & { llega: CifraRelevo; sale: CifraRelevo; salto: number };

/** Las métricas que tienen los dos, y cuánto cambia cada una. Corre en la pantalla: cambia al elegir otro. */
export function enfrenta(relevo: RelevoFichaje, companero: CompaneroRelevo): FilaRelevo[] {
  return relevo.metricas.flatMap((m) => {
    const llega = relevo.llega?.cifras[m.columna];
    const sale = companero.cifras[m.columna];
    return llega && sale ? [{ ...m, llega, sale, salto: llega.percentil - sale.percentil }] : [];
  });
}

/* ------------------------------------------------------------------ */
/*  ¿QUIÉN ES EN WYSCOUT?                                              */
/* ------------------------------------------------------------------ */

const trozos = (nombre: string) => normalizePlayerName(nombreCanonico(nombre)).split(" ").filter(Boolean);

/** ¿Puede ser esta fila el jugador de la hoja? Con dos nombres enteros basta que nada lo contradiga; si abrevia, dos señales más. */
function puedeSerEl(pistas: PistasFichaje, fila: FilaJugador): boolean {
  const suyos = trozos(`${pistas.jugador} ${pistas.deportivo}`);
  const deFila = trozos(fila.jugador);
  const largos = deFila.filter((t) => t.length >= 3);
  const iniciales = deFila.filter((t) => t.length === 1);
  if (!largos.length || !largos.every((t) => suyos.includes(t))) return false;
  if (!iniciales.every((i) => suyos.some((t) => !largos.includes(t) && t.startsWith(i)))) return false;

  let senales = 0;
  if (pistas.edad && fila.edad) {
    /* La descarga de la temporada pasada se hizo con un año menos; la edad de la hoja puede ir otro atrasada. */
    const dif = pistas.edad - fila.edad;
    if (dif < -1 || dif > (fila.temporada === "anterior" ? 2 : 1)) return false;
    senales += 1;
  }
  if (pistas.altura && fila.altura) {
    if (Math.abs(pistas.altura - fila.altura) > 3) return false;
    senales += 1;
  }
  if (pistas.procedencia && mismoClub(pistas.procedencia, fila.equipo)) senales += 1;

  return senales >= (largos.length >= 2 ? 1 : 2);
}

/* ------------------------------------------------------------------ */
/*  LA CUENTA (servidor)                                               */
/* ------------------------------------------------------------------ */

const ladoDe = (posicion: string) => {
  const sigla = posicion.split(",")[0].trim().toUpperCase();
  return sigla.startsWith("L") ? "i" : sigla.startsWith("R") ? "d" : "c";
};

function cifraDe(fila: FilaJugador, columna: string, iguales: FilaJugador[]): CifraRelevo | null {
  const metrica = METRICA_JUGADOR_POR_COLUMNA.get(columna);
  const valor = valorDe(fila, columna);
  if (!metrica || valor === null) return null;

  /* Un porcentaje de cuatro intentos no es un rasgo. */
  if (metrica.unidad === "porcentaje") {
    const { cuantas, regla } = volumenDelPorcentaje(fila, columna);
    if (regla && ((cuantas ?? 0) * fila.minutos) / 90 < INTENTOS_MINIMOS) return null;
  }

  const valores = iguales.map((j) => valorDe(j, columna)).filter((v): v is number => v !== null);
  if (valores.length < IGUALES_MINIMOS) return null;
  const percentil = percentilEnPlantilla(valor, valores, metrica.mejorAlto);
  return percentil === null ? null : { valor, percentil };
}

/** `temporada` es la de ahora («2026/27»). */
export function relevoDelFichaje(jugadores: FilaJugador[], equipo: string, pistas: PistasFichaje, temporada: string): RelevoFichaje {
  const inicio = Number(temporada.slice(0, 4));
  const nombreTemporada = (t: FilaJugador["temporada"]) =>
    !inicio ? (t === "actual" ? "esta temporada" : "temporada pasada") : t === "actual" ? temporada : `${inicio - 1}/${String(inicio % 100).padStart(2, "0")}`;

  const vara = new Map<string, FilaJugador[]>();
  const igualesDe = (fila: FilaJugador) => {
    const puesto = puestoDe(fila.posicion);
    const clave = `${fila.temporada}|${puesto}`;
    let lista = vara.get(clave);
    if (!lista) vara.set(clave, (lista = jugadores.filter((j) => j.temporada === fila.temporada && j.minutos >= MINUTOS_VARA && puestoDe(j.posicion) === puesto)));
    return lista;
  };

  const lado = (fila: FilaJugador, columnas: string[]): LadoRelevo => {
    const puesto = puestoDe(fila.posicion);
    const iguales = igualesDe(fila);
    const cifras: Record<string, CifraRelevo> = {};
    for (const columna of columnas) {
      const cifra = cifraDe(fila, columna, iguales);
      if (cifra) cifras[columna] = cifra;
    }
    return {
      jugador: fila.jugador,
      equipo: fila.equipo,
      competicion: `${COMPETICION_WYSCOUT} ${nombreTemporada(fila.temporada)}`,
      minutos: Math.round(fila.minutos),
      puesto,
      puestoLabel: PUESTOS.find((p) => p.key === puesto)?.label ?? puesto,
      iguales: iguales.length,
      cifras,
    };
  };

  /* Dos candidatos en la misma temporada: hay duda, ninguno. */
  const suyas = jugadores.filter((j) => puedeSerEl(pistas, j));
  const unica = (t: FilaJugador["temporada"]) => {
    const lista = suyas.filter((j) => j.temporada === t);
    return lista.length === 1 ? lista[0] : null;
  };
  const deAhora = unica("actual");
  const ahora = deAhora && !mismoClub(deAhora.equipo, equipo) ? deAhora : null;
  const pasada = unica("anterior");

  const validas = [ahora, pasada]
    .filter((f): f is FilaJugador => f !== null && f.minutos >= (f.temporada === "actual" ? MINUTOS_RELEVO : MINUTOS_MINIMOS_ANTERIOR))
    .sort((a, b) => b.minutos - a.minutos);
  const fila = ahora && ahora.minutos >= MINUTOS_MINIMOS_ANTERIOR ? ahora : (validas[0] ?? null);

  if (!fila) return { llega: null, motivo: ahora || pasada ? "pocos-minutos" : "no-esta", metricas: [], companeros: [] };

  const puesto = puestoDe(fila.posicion);
  const suLado = ladoDe(fila.posicion);
  const columnas = METRICAS_DEL_PUESTO[puesto];

  /* El lado sólo separa a laterales y bandas: un central zurdo y uno diestro son el mismo puesto. */
  const cercania = (j: FilaJugador) =>
    puestoDe(j.posicion) !== puesto ? 2 : (puesto === "LAT" || puesto === "BAN") && ladoDe(j.posicion) !== suLado ? 1 : 0;

  const companeros = jugadores
    .filter(
      (j) =>
        j.temporada === "actual" &&
        j.minutos >= MINUTOS_RELEVO &&
        mismoClub(j.equipo, equipo) &&
        !suyas.includes(j) &&
        (puestoDe(j.posicion) === "POR") === (puesto === "POR"),
    )
    .sort((a, b) => cercania(a) - cercania(b) || b.minutos - a.minutos)
    .map((j): CompaneroRelevo => ({ ...lado(j, columnas), mismoPuesto: puestoDe(j.posicion) === puesto }));

  return {
    llega: lado(fila, columnas),
    motivo: null,
    metricas: columnas.flatMap((columna) => {
      const m = METRICA_JUGADOR_POR_COLUMNA.get(columna);
      return m ? [{ columna, nombre: m.nombre, unidad: m.unidad, menosEsMejor: m.mejorAlto === false }] : [];
    }),
    companeros,
  };
}

/** Las pistas, tal como viajan en la dirección. */
export function pistasDeUrl(p: URLSearchParams): PistasFichaje {
  const edad = Number(p.get("edad"));
  return {
    jugador: p.get("jugador") ?? "",
    deportivo: p.get("deportivo") ?? "",
    edad: Number.isFinite(edad) && edad >= 14 && edad <= 50 ? edad : null,
    altura: alturaHoja(p.get("altura")),
    procedencia: p.get("procedencia") ?? "",
  };
}

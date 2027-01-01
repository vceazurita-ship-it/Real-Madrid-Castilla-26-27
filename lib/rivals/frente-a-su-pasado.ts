/**
 * LO QUE HA CAMBIADO FRENTE A SU TEMPORADA ANTERIOR (ficha del jugador en
 * /rivals, 01/01/2027, idea de X).
 *
 * «¿Ha cambiado de papel?» mira dentro de esta temporada; esto, contra la
 * pasada, aunque fuera en otro equipo de la categoría: las tres cosas que más
 * hace ahora y las tres que menos, por 90′. Corre en el servidor
 * (`perfilesDeEquipo`) con las dos descargas de Wyscout.
 *
 * - **Se ordena por el cambio de percentil**, no por el porcentaje: pasar de
 *   0,2 a 0,4 remates es «el doble» y no cambia nada.
 * - **El percentil es de cantidad** (100 = el que más lo hace de su puesto),
 *   no de calidad: aquí se mira su función, no si juega mejor. Por eso sólo
 *   entran acciones por 90′, sin goles, tarjetas ni porcentajes de acierto.
 * - **Cada año contra los suyos**, los de su puesto de AHORA con 450′ o más en
 *   esa temporada (mismo mínimo los dos años: si no, no serían comparables).
 * - **Si hay duda de que sea él, no sale.** Wyscout no da un identificador:
 *   mismo nombre, edad que cuadre y, si abrevia el nombre o cambió de equipo,
 *   también altura y pie.
 */
import type { FilaJugador } from "@/lib/data-analisis/leer";
import {
  METRICA_JUGADOR_POR_COLUMNA,
  MINUTOS_MINIMOS_ANTERIOR,
  PUESTOS,
  percentilEnPlantilla,
  puestoDe,
  valorDe,
  type Puesto,
} from "@/lib/data-analisis/individual";
import { nombreCanonico } from "@/lib/data-analisis/nombres";
import { normalizePlayerName } from "@/lib/playerImages";

/** Lo que tiene que llevar este año: lo mismo que pide su perfil (`MINUTOS_PARA_LEER`). */
export const MINUTOS_AHORA = 270;
/** Con menos iguales que éstos, un percentil no es una referencia. */
const IGUALES_MINIMOS = 8;
/** Lo que se tiene que mover el percentil, y la cifra, para llamarlo cambio. */
export const SALTO_MINIMO = 10;
export const RELATIVO_MINIMO = 0.15;
/** Y en una de las dos temporadas tiene que haberlo hecho al menos estas veces. */
export const CASOS_MINIMOS_CAMBIO = 10;
export const CUANTAS_POR_LADO = 3;

type Lectura = {
  /** «Centra», para «Centra el doble que la temporada pasada». */
  verbo: string;
  sube: string;
  baja: string;
};

/** Las acciones que dicen de qué juega, sin repetir la misma dos veces (pases dados y recibidos, regates y duelos ofensivos). */
const DE_CAMPO: Record<string, Lectura> = {
  "Pases/90": { verbo: "Pasa el balón", sube: "el juego pasa más por él", baja: "participa menos en el juego" },
  "Pases progresivos/90": { verbo: "Da pases progresivos", sube: "ahora hace avanzar más al equipo", baja: "ahora arriesga menos hacia delante" },
  "Pases largos/90": { verbo: "Juega en largo", sube: "ahora busca más el pase lejano", baja: "ahora juega más en corto" },
  "Pases en el último tercio/90": { verbo: "Pasa al último tercio", sube: "ahora lleva más el juego arriba", baja: "ahora lleva menos el juego arriba" },
  "Pases al área de penalti/90": { verbo: "Mete balones al área", sube: "ahora busca más el último pase", baja: "ahora busca menos el último pase" },
  "Jugadas claves/90": { verbo: "Da pases de remate", sube: "ahora crea más para los demás", baja: "ahora crea menos para los demás" },
  "Centros/90": { verbo: "Centra", sube: "ahora cae más a banda", baja: "ahora cae menos a banda" },
  "Carreras en progresión/90": { verbo: "Conduce hacia delante", sube: "ahora avanza más con el balón en los pies", baja: "ahora avanza menos con el balón en los pies" },
  "Regates/90": { verbo: "Encara", sube: "ahora busca más el uno contra uno", baja: "ahora evita más el uno contra uno" },
  "Toques en el área de penalti/90": { verbo: "Toca balón en el área", sube: "ahora llega más arriba", baja: "ahora se queda más lejos del gol" },
  "Remates/90": { verbo: "Remata", sube: "ahora termina más jugadas", baja: "ahora termina menos jugadas" },
  "Pases largos recibidos/90": { verbo: "Recibe en largo", sube: "ahora le buscan más con el balón largo", baja: "ahora le buscan menos con el balón largo" },
  "Duelos aéreos en los 90": { verbo: "Disputa balones por alto", sube: "ahora pelea más el juego aéreo", baja: "ahora pelea menos el juego aéreo" },
  "Duelos defensivos/90": { verbo: "Disputa duelos defensivos", sube: "ahora le toca defender más", baja: "ahora le toca defender menos" },
  "Interceptaciones/90": { verbo: "Intercepta", sube: "ahora corta más pases", baja: "ahora corta menos pases" },
  "Faltas/90": { verbo: "Hace faltas", sube: "ahora frena más el juego con falta", baja: "ahora frena menos el juego con falta" },
  "Faltas recibidas/90": { verbo: "Recibe faltas", sube: "ahora le paran más con falta", baja: "ahora le paran menos con falta" },
  "Córneres/90": { verbo: "Saca córners", sube: "ahora pesa más a balón parado", baja: "ahora pesa menos a balón parado" },
};

const DE_PORTERO: Record<string, Lectura> = {
  "Pases/90": { verbo: "Pasa el balón", sube: "su equipo sale más con él", baja: "su equipo sale menos con él" },
  "Pases largos/90": { verbo: "Juega en largo", sube: "ahora busca más el pase lejano", baja: "ahora juega más en corto" },
  "Salidas/90": { verbo: "Sale de la portería", sube: "ahora domina más espacio delante", baja: "ahora se queda más bajo palos" },
  "Pases hacía atrás recibidos del arquero/90": { verbo: "Recibe cesiones", sube: "ahora le usan más para salir", baja: "ahora le usan menos para salir" },
  "Remates en contra/90": { verbo: "Recibe remates", sube: "ahora le llegan más", baja: "ahora le llegan menos" },
};

export type MetricaCambio = {
  columna: string;
  nombre: string;
  antes: number;
  ahora: number;
  /** Percentil de cantidad en su puesto, cada temporada contra la suya. */
  pAntes: number;
  pAhora: number;
  /** La media de su puesto esta temporada y en qué percentil cae. */
  media: number;
  pMedia: number;
};

export type FrenteASuPasado = {
  /** La conclusión en una línea. */
  frase: string;
  /** Las que más suben (de más a menos) y las que más bajan. */
  suben: MetricaCambio[];
  bajan: MetricaCambio[];
  equipoAntes: string;
  otroEquipo: boolean;
  minutosAntes: number;
  minutosAhora: number;
  /** «Laterales»: contra quién se miden las dos temporadas. */
  puestoLabel: string;
  /** El de la temporada pasada, sólo si era otro. */
  puestoAntes: string | null;
  igualesAntes: number;
  igualesAhora: number;
};

/* ------------------------------------------------------------------ */
/*  ¿ES ÉL?                                                            */
/* ------------------------------------------------------------------ */

/* Con memoria: cada jugador se coteja con los dos mil de las dos temporadas. */
const limpios = new Map<string, string>();
const limpio = (n: string) => {
  let v = limpios.get(n);
  if (v === undefined) limpios.set(n, (v = normalizePlayerName(nombreCanonico(n))));
  return v;
};
const abreviado = (n: string) => {
  const trozos = limpio(n).replace(/\./g, "").split(" ").filter(Boolean);
  return trozos.length < 2 || trozos[0].length === 1;
};
const ladoDe = (pie: string) => (/^(izq|left)/i.test(pie) ? "i" : /^(der|right)/i.test(pie) ? "d" : "");

function puedeSerEl(ahora: FilaJugador, antes: FilaJugador) {
  if (limpio(ahora.jugador) !== limpio(antes.jugador)) return false;
  if (!ahora.edad || !antes.edad || ahora.edad - antes.edad < 0 || ahora.edad - antes.edad > 1) return false;

  const conAltura = ahora.altura > 0 && antes.altura > 0;
  if (conAltura && Math.abs(ahora.altura - antes.altura) > 3) return false;

  const a = ladoDe(ahora.pie);
  const b = ladoDe(antes.pie);
  if (a && b && a !== b) return false;

  /* «A. García» en otro equipo puede ser otro: sin altura que lo confirme, no. */
  return ahora.equipo === antes.equipo || conAltura || !abreviado(ahora.jugador);
}

/** Su fila de la temporada pasada, o null si no está o hay duda. */
export function suTemporadaAnterior(fila: FilaJugador, jugadores: FilaJugador[]): FilaJugador | null {
  const candidatas = jugadores.filter((j) => j.temporada === "anterior" && puedeSerEl(fila, j));
  if (candidatas.length !== 1) return null;

  /* Y que ningún otro de ahora pueda reclamar la misma fila. */
  const otros = jugadores.some((j) => j !== fila && j.temporada === "actual" && puedeSerEl(j, candidatas[0]));
  return otros ? null : candidatas[0];
}

/* ------------------------------------------------------------------ */
/*  LA CUENTA                                                          */
/* ------------------------------------------------------------------ */

/** «el doble», «un 40 % más», «la mitad». */
function cuanto(antes: number, ahora: number) {
  const r = antes > 0 ? ahora / antes : Infinity;

  if (r >= 3.5) return "mucho más";
  if (r >= 2.6) return "el triple";
  if (r >= 2.3) return "más del doble";
  if (r >= 1.9) return "el doble";
  if (r > 1) return `un ${Math.round((r - 1) * 100)} % más`;
  if (r < 0.4) return "mucho menos";
  if (r <= 0.55) return "la mitad";
  return `un ${Math.round((1 - r) * 100)} % menos`;
}

/**
 * `iguales` da los de un puesto con 450′ o más en cada temporada: lo reparte
 * quien llama, para no recorrer la categoría una vez por jugador.
 */
export function frenteASuPasado(
  fila: FilaJugador,
  jugadores: FilaJugador[],
  iguales: (temporada: FilaJugador["temporada"], puesto: Puesto) => FilaJugador[],
): FrenteASuPasado | null {
  if (fila.minutos < MINUTOS_AHORA) return null;

  const pasada = suTemporadaAnterior(fila, jugadores);
  if (!pasada || pasada.minutos < MINUTOS_MINIMOS_ANTERIOR) return null;

  const puesto = puestoDe(fila.posicion);
  const puestoPasado = puestoDe(pasada.posicion);
  /* De portero a jugador de campo no se pasa: si Wyscout lo dice, no es él. */
  if ((puesto === "POR") !== (puestoPasado === "POR")) return null;

  const deAhora = iguales("actual", puesto);
  const deAntes = iguales("anterior", puesto);
  if (deAhora.length < IGUALES_MINIMOS || deAntes.length < IGUALES_MINIMOS) return null;

  const lecturas = puesto === "POR" ? DE_PORTERO : DE_CAMPO;
  const valores = (lista: FilaJugador[], columna: string) => lista.map((j) => valorDe(j, columna)).filter((v): v is number => v !== null);

  const cambios: MetricaCambio[] = [];

  for (const columna of Object.keys(lecturas)) {
    const antes = valorDe(pasada, columna);
    const ahora = valorDe(fila, columna);
    if (antes === null || ahora === null) continue;
    if (Math.max((antes * pasada.minutos) / 90, (ahora * fila.minutos) / 90) < CASOS_MINIMOS_CAMBIO) continue;
    if (Math.abs(ahora - antes) < RELATIVO_MINIMO * antes) continue;

    const listaAhora = valores(deAhora, columna);
    const media = listaAhora.reduce((t, v) => t + v, 0) / listaAhora.length;
    /* `true`: más cantidad, más percentil, también en las faltas. */
    const pAntes = percentilEnPlantilla(antes, valores(deAntes, columna), true);
    const pAhora = percentilEnPlantilla(ahora, listaAhora, true);
    const pMedia = percentilEnPlantilla(media, listaAhora, true);
    if (pAntes === null || pAhora === null || pMedia === null) continue;

    const salto = pAhora - pAntes;
    /* La cifra y el percentil tienen que ir hacia el mismo lado. */
    if (Math.abs(salto) < SALTO_MINIMO || salto > 0 !== ahora > antes) continue;

    cambios.push({ columna, nombre: METRICA_JUGADOR_POR_COLUMNA.get(columna)?.nombre ?? columna, antes, ahora, pAntes, pAhora, media, pMedia });
  }

  const salto = (m: MetricaCambio) => m.pAhora - m.pAntes;
  const orden = [...cambios].sort((a, b) => salto(b) - salto(a));
  const suben = orden.filter((m) => salto(m) > 0).slice(0, CUANTAS_POR_LADO);
  const bajan = orden.filter((m) => salto(m) < 0).reverse().slice(0, CUANTAS_POR_LADO);

  const mayor = [...suben, ...bajan].sort((a, b) => Math.abs(salto(b)) - Math.abs(salto(a)))[0];
  const frase = mayor
    ? `${lecturas[mayor.columna].verbo} ${cuanto(mayor.antes, mayor.ahora)} que la temporada pasada: ${salto(mayor) > 0 ? lecturas[mayor.columna].sube : lecturas[mayor.columna].baja}`
    : "Hace lo mismo que la temporada pasada: nada se mueve de verdad frente a su puesto";

  const etiqueta = (p: Puesto) => PUESTOS.find((x) => x.key === p)?.label ?? p;

  return {
    frase,
    suben,
    bajan,
    equipoAntes: pasada.equipo,
    otroEquipo: pasada.equipo !== fila.equipo,
    minutosAntes: Math.round(pasada.minutos),
    minutosAhora: Math.round(fila.minutos),
    puestoLabel: etiqueta(puesto),
    puestoAntes: puestoPasado === puesto ? null : etiqueta(puestoPasado),
    igualesAntes: deAntes.length,
    igualesAhora: deAhora.length,
  };
}

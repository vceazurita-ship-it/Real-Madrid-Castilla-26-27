/**
 * MEDIOCENTRO DE ÁREA A ÁREA (01/01/2027, idea de X aprobada por el analista).
 *
 * En el duelo de la medular: todos los mediocentros de la categoría en un
 * plano, acciones defensivas por 90 (X) contra toques en el área rival por 90
 * (Y), con la mediana de los mediocentros en los dos ejes. Los cuadrantes:
 * «área a área» (mucho en los dos), «llegador» (pisa el área y defiende poco),
 * «de contención» (defiende mucho y no llega) y «de enlace» (ni una ni otra:
 * juega en medio). Se marcan sus mediocentros y los nuestros y, al lado, la
 * diferencia con balón entre los dos (pases progresivos, al último tercio y
 * acierto): dos con el mismo recorrido pueden ser muy distintos con el pase.
 *
 * Wyscout, esta temporada. Vara: mediocentros (DMF/CMF de primera posición)
 * con 600′ o más. Los del duelo con menos de 600′ salen a rayas y con aviso.
 * Wyscout da las acciones defensivas del campo entero (no sólo del tercio
 * propio) y no reparte los toques por tercios: por eso el eje X es el total.
 */
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { valorDe } from "@/lib/data-analisis/individual";
import type { JugadorDuelo } from "@/lib/duelos";

export const COL_DEF_90 = "Acciones defensivas realizadas/90";
export const COL_AREA_90 = "Toques en el área de penalti/90";
export const COL_REMATES_90 = "Remates/90";
export const MINUTOS_AREA_A_AREA = 600;

export const CON_BALON = [
  { columna: "Pases progresivos/90", corto: "Pases progresivos / 90" },
  { columna: "Pases en el último tercio/90", corto: "Pases al último tercio / 90" },
  { columna: "Precisión pases progresivos, %", corto: "Acierto en el progresivo" },
  { columna: "Precisión pases, %", corto: "Acierto en el pase" },
] as const;

export type Cuadrante = "área a área" | "llegador" | "de contención" | "de enlace";

export type PuntoMedio = {
  jugador: string;
  equipo: string;
  minutos: number;
  def: number;
  area: number;
  remates: number | null;
};

export type MedioMarcado = PuntoMedio & {
  lado: "nuestro" | "suyo";
  corto: string;
  poca: boolean;
  cuadrante: Cuadrante;
  conBalon: (number | null)[];
};

export type PlanoAreaAArea = {
  vara: PuntoMedio[];
  medianaDef: number;
  medianaArea: number;
  medianaBalon: (number | null)[];
  marcados: MedioMarcado[];
};

const mediana = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const esMediocentro = (f: FilaJugador) => /(DMF|CMF)$/.test((f.posicion ?? "").split(",")[0].trim().toUpperCase());

const punto = (f: FilaJugador): PuntoMedio | null => {
  const def = valorDe(f, COL_DEF_90);
  const area = valorDe(f, COL_AREA_90);
  if (def === null || area === null) return null;
  return { jugador: f.jugador, equipo: f.equipo, minutos: f.minutos, def, area, remates: valorDe(f, COL_REMATES_90) };
};

export function cuadranteDe(def: number, area: number, medianaDef: number, medianaArea: number): Cuadrante {
  const arriba = area >= medianaArea;
  const derecha = def >= medianaDef;
  return arriba ? (derecha ? "área a área" : "llegador") : derecha ? "de contención" : "de enlace";
}

export const LECTURA_CUADRANTE: Record<Cuadrante, string> = {
  "área a área": "pisa las dos áreas: defiende y llega",
  llegador: "llega al área rival y defiende poco: deja hueco a su espalda al subir",
  "de contención": "se queda: mucho trabajo defensivo y poca llegada",
  "de enlace": "juega en medio: ni muchas acciones defensivas ni llegada",
};

/** El plano del duelo de la medular; null fuera de ese duelo o sin vara. */
export function areaAAreaDelDuelo(tipo: string, nuestros: JugadorDuelo[], suyos: JugadorDuelo[], todos: FilaJugador[]): PlanoAreaAArea | null {
  if (tipo !== "medio-medio") return null;
  const filas = todos.filter((f) => f.temporada === "actual" && esMediocentro(f) && f.minutos >= MINUTOS_AREA_A_AREA);
  const vara = filas.map(punto).filter((p): p is PuntoMedio => p !== null);
  if (vara.length < 10) return null;
  const medianaDef = mediana(vara.map((p) => p.def));
  const medianaArea = mediana(vara.map((p) => p.area));
  const medianaBalon = CON_BALON.map(({ columna }) => {
    const v = filas.map((f) => valorDe(f, columna)).filter((x): x is number => x !== null);
    return v.length >= 10 ? mediana(v) : null;
  });

  const marca = (j: JugadorDuelo, lado: "nuestro" | "suyo"): MedioMarcado | null => {
    const f = j.wyscout;
    if (!f || f.minutos <= 0) return null;
    const p = punto(f);
    if (!p) return null;
    return {
      ...p,
      lado,
      corto: j.corto ?? j.nombre,
      poca: f.minutos < MINUTOS_AREA_A_AREA,
      cuadrante: cuadranteDe(p.def, p.area, medianaDef, medianaArea),
      conBalon: CON_BALON.map(({ columna }) => valorDe(f, columna)),
    };
  };
  const marcados = [
    ...suyos.map((j) => marca(j, "suyo")),
    ...nuestros.map((j) => marca(j, "nuestro")),
  ].filter((m): m is MedioMarcado => m !== null);
  if (!marcados.length) return null;
  return { vara, medianaDef, medianaArea, medianaBalon, marcados };
}

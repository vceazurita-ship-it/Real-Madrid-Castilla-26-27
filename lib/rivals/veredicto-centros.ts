/**
 * UN SOLO VEREDICTO DE CENTROS (27/11/2026, ronda 10, jueces de fútbol).
 *
 * Área del rival decía «su peligro no llega por fuera» (13,5 centros por
 * partido, 14.º de 20) y Plantillas rivales, el Scout colectivo y el Plan,
 * «cerrar el carril de Duran antes del centro». Las cuatro pantallas leen
 * ahora esta regla, la misma de `queHacemosConCentros` en
 * components/abp/AbpWyscoutRival.tsx: «mucho» es por encima de la mediana de
 * la liga en centros laterales por partido; el acierto («centros precisos %»)
 * es bueno o malo sólo si se separa más de 2 puntos de la mediana y no es
 * tendencia (menos de 15 precisos o de 25 centros).
 *
 * Las filas son las de `/api/data-analisis?abpRival=<equipo>&ambito=area`.
 */

export type FilaCentros = {
  nombre: string;
  valor: number;
  mediana: number;
  unidad: string;
  puesto?: number | null;
  de?: number | null;
  base?: { arriba: number; abajo: number } | null;
  partidos?: number;
};

/*
| «MUCHO» SÓLO EN EL CUARTO DE ARRIBA (10/12/2026, jueces de fútbol): «centra
| mucho (14,9 por partido, 8.º de 20)» se apoyaba en un puesto de la zona
| media. La orden sigue la regla de siempre (por encima de la mediana, cerrar
| su carril), pero la palabra sale de tres franjas: «mucho» en el cuarto de
| arriba (P75 o más), «poco» por debajo de la mediana y, en medio, «como la
| media». La usan este veredicto y el título del mapa de Área del rival.
*/
export type CuantoCentra = "mucho" | "media" | "poco";

export function cuantoCentra(valor: number, mediana: number, puesto?: number | null, de?: number | null): CuantoCentra {
  if (!(valor > mediana)) return "poco";

  if (puesto && de && de > 1) return (de - puesto) / (de - 1) >= 0.75 ? "mucho" : "media";

  return valor >= mediana * 1.15 ? "mucho" : "media";
}

/** «centra mucho», «centra como la media» o «centra poco». */
export const verboCentra = (c: CuantoCentra) => (c === "mucho" ? "centra mucho" : c === "media" ? "centra como la media" : "centra poco");

export type VeredictoCentros = {
  /** Centra más que la mediana de la liga (la orden: cerrar su carril antes del centro). */
  muchos: boolean;
  /** La palabra: «mucho» sólo en el cuarto de arriba (10/12/2026). */
  cuanto: CuantoCentra;
  bien: boolean;
  mal: boolean;
  /** «Centra poco (13,5 por partido, 14.º de 20) y con acierto normal (33,1 %)». */
  frase: string;
  /** Partidos de Wyscout de la cuenta. */
  partidos: number | null;
};

const POCOS_CASOS = 15;

const coma1 = (v: number) => v.toFixed(1).replace(".", ",");

export function veredictoCentros(filas: FilaCentros[]): VeredictoCentros | null {
  const volumen = filas.find((f) => f.nombre === "Centros laterales");
  const acierto = filas.find((f) => f.nombre === "Centros precisos %");

  if (!volumen || !Number.isFinite(volumen.valor) || !Number.isFinite(volumen.mediana)) return null;

  const muchos = volumen.valor > volumen.mediana;
  const cuanto = cuantoCentra(volumen.valor, volumen.mediana, volumen.puesto, volumen.de);
  const tendencia = !!acierto?.base && (acierto.base.arriba < POCOS_CASOS || acierto.base.abajo < 25);
  const dif = acierto ? acierto.valor - acierto.mediana : 0;
  const bien = !!acierto && dif > 2 && !tendencia;
  const mal = !!acierto && dif < -2 && !tendencia;
  const puesto = volumen.puesto && volumen.de ? `, ${volumen.puesto}.º de ${volumen.de}` : "";
  const deAcierto = acierto && Number.isFinite(acierto.valor)
    ? ` y con ${bien ? "buen acierto" : mal ? "poco acierto" : "acierto normal"} (${coma1(acierto.valor)} %)`
    : "";

  const verbo = verboCentra(cuanto);

  return {
    muchos,
    cuanto,
    bien,
    mal,
    frase: `${verbo.charAt(0).toUpperCase()}${verbo.slice(1)} (${coma1(volumen.valor)} por partido${puesto})${deAcierto}`,
    partidos: volumen.partidos ?? acierto?.partidos ?? null,
  };
}

/*
| LA CARENCIA DEL MICRO (11/12/2026, jueces de fútbol). /microcycles decía
| «media 2,9 por micro en 24» y el editor «media 3,1 por micro en 23» para la
| misma carencia: cada pantalla contaba con su base. Ahora las dos salen de
| aquí y con la misma regla:
|  - Tareas de entreno (sin las filas del partido). Una tarea con dos fases
|    cuenta media en cada una.
|  - La base son los micros ANTERIORES al que se mira con alguna tarea de
|    entreno (los cerrados), nunca los posteriores ni el propio.
|  - Con menos de 3 micros anteriores no hay media: no se nombra.
*/

import { esFilaDePartido, separaSemanas } from "./cuenta";

export const FASES_CANON = [
  { nombre: "organización ofensiva", re: /^(fase\s+)?(organizaci[oó]n\s+)?ofens|^ataque/i },
  { nombre: "organización defensiva", re: /^(fase\s+)?(organizaci[oó]n\s+)?defens|^defensa/i },
  { nombre: "transición ofensiva", re: /^tr(ansici[oó]n)?\.?\s*ofens/i },
  { nombre: "transición defensiva", re: /^tr(ansici[oó]n)?\.?\s*defens/i },
] as const;

export type FilaCarencia = { micro: number; fase?: string | null; partido: boolean; contenido?: string | null; fecha?: string | null };

export type Carencia = {
  micro: number;
  /** Tareas de entreno del micro. */
  total: number;
  /** Fases canónicas con 0 tareas en el micro. */
  faltan: string[];
  /** Media de tareas de esas fases por micro anterior (null con menos de 3). */
  media: number | null;
  /** Cuántos micros anteriores hacen la media. */
  micros: number;
};

const partesDeFase = (fase: string | null | undefined) =>
  String(fase ?? "")
    .split(/[,;/+]|\sy\s/)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Lo que le falta al micro `micro` en fases y cuánto suele tener de eso un
 * micro anterior. `fases` fija las fases de la media (por defecto, las que
 * le faltan).
 */
export function carenciaDelMicro(filas: FilaCarencia[], micro: number, fases?: string[]): Carencia | null {
  const porMicro = new Map<number, { total: number; porFase: number[] }>();

  for (const f of filas) {
    if (f.partido || !Number.isFinite(f.micro)) continue;
    const partes = partesDeFase(f.fase);
    const uno = porMicro.get(f.micro) ?? { total: 0, porFase: FASES_CANON.map(() => 0) };

    uno.total += 1;
    FASES_CANON.forEach((c, i) => {
      uno.porFase[i] += partes.length ? partes.filter((p) => c.re.test(p)).length / partes.length : 0;
    });
    porMicro.set(f.micro, uno);
  }

  const suyo = porMicro.get(micro);

  if (!suyo || !suyo.total) return null;

  const faltan = FASES_CANON.filter((_, i) => suyo.porFase[i] === 0).map((c) => c.nombre);
  const elegidas = (fases ?? faltan).map((n) => FASES_CANON.findIndex((c) => c.nombre === n)).filter((i) => i >= 0);
  const anteriores = [...porMicro.entries()].filter(([m, v]) => m < micro && v.total > 0).map(([, v]) => v);
  const media =
    anteriores.length >= 3 && elegidas.length
      ? anteriores.reduce((s, v) => s + elegidas.reduce((a, i) => a + v.porFase[i], 0), 0) / anteriores.length
      : null;

  return { micro, total: suyo.total, faltan, media, micros: anteriores.length };
}

/** «media 2,9 por micro en los 24 anteriores», igual en todas las pantallas. */
export function textoBaseCarencia(c: Pick<Carencia, "media" | "micros"> | null): string {
  if (!c || c.media === null) return "";

  return `media ${c.media.toLocaleString("es-ES", { maximumFractionDigits: 1 })} por micro en los ${c.micros} anteriores`;
}

/** «defensa y transiciones» cuando faltan las tres; si no, las que falten. */
export function nombreCarencia(faltan: string[]): string {
  const sinAtaque = faltan.filter((n) => n !== "organización ofensiva");

  if (sinAtaque.length === 3 && faltan.length === 3) return "defensa y transiciones";

  return faltan.join(" y ");
}

/*
| LAS FILAS DE LA CARENCIA (14/12/2026, jueces de fútbol). Con la misma
| función de arriba, /microcycles decía «media 1,1 en los 25 anteriores» y el
| editor «1,2 en los 24»: cada pantalla le pasaba filas distintas (una
| separaba el «2B» del 2 y la otra no; una quitaba las filas sin tarea o sin
| MD y la otra sólo las sin tarea). Las dos pasan ahora por aquí:
|  - Fuera las filas sin micro, sin MD o sin nombre de tarea.
|  - El micro con dos rivales son dos semanas (el 2 y el «2B», 2,1), con la
|    regla de lib/microciclo/cuenta.ts. Aplicarla dos veces no cambia nada.
|  - La fila del partido se marca; un micro que sólo tiene partido (el 8) no
|    tiene tareas de entreno y queda fuera de la base.
*/
export type FilaCrudaCarencia = {
  micro: number;
  md?: string | null;
  fecha?: string | null;
  rival?: string | null;
  tarea?: string | null;
  fase?: string | null;
  tipo?: string | null;
  contenidoPrincipal?: string | null;
};

export function filasDeCarencia(filas: FilaCrudaCarencia[]): FilaCarencia[] {
  const validas = filas
    .filter((f) => Number.isFinite(f.micro) && f.micro > 0 && String(f.md ?? "").trim() !== "" && String(f.tarea ?? "").trim() !== "")
    .map((f) => ({ ...f, micro: f.micro, rival: String(f.rival ?? ""), fecha: String(f.fecha ?? "") }));

  return separaSemanas(validas).map((f) => ({
    micro: f.micro,
    fase: f.fase ?? null,
    contenido: f.contenidoPrincipal ?? null,
    fecha: f.fecha || null,
    partido: esFilaDePartido({ md: f.md ?? "", fase: f.fase ?? "", tipo: f.tipo ?? "", contenidoPrincipal: f.contenidoPrincipal ?? "" }),
  }));
}

/*
| LA FASE QUE SÓLO SALE EN EL CONTENIDO (27/12/2026, jueces de fútbol). El
| titular del micro 27 decía «todavía no trabajamos transición defensiva» y el
| viernes llevaba de contenido «Ritmo de juego, finalización y TAD» (TAD =
| transición ataque-defensa, glosario de /micro_calendar). La fase de la hoja
| manda para el reparto y para la media; pero si el contenido principal nombra
| la fase que falta, no se dice que no se trabaja: se dice que sólo sale como
| contenido, con cuántas tareas y qué días.
*/
export const CONTENIDO_DE_FASE: Record<string, RegExp> = {
  "transición defensiva": /\bTAD\b|tras\s+(la\s+)?p[eé]rdida|transici[oó]n\s+defensiva|transici[oó]n\s+ataque\s*[-–/]?\s*defensa|\brepliegue/i,
  "transición ofensiva": /\bTDA\b|tras\s+(el\s+)?robo|transici[oó]n\s+ofensiva|transici[oó]n\s+defensa\s*[-–/]?\s*ataque|contraataque|contragolpe/i,
  "organización defensiva": /organizaci[oó]n\s+defensiva/i,
  "organización ofensiva": /organizaci[oó]n\s+ofensiva/i,
};

export type FaseEnContenido = { fase: string; tareas: number; fechas: string[] };

/** De las fases `fases` (las que faltan por la columna FASE), las que el contenido principal sí nombra en el micro. */
export function fasesEnContenido(filas: FilaCarencia[], micro: number, fases: string[]): FaseEnContenido[] {
  const salida: FaseEnContenido[] = [];

  for (const fase of fases) {
    const re = CONTENIDO_DE_FASE[fase];

    if (!re) continue;
    const suyas = filas.filter((f) => !f.partido && f.micro === micro && re.test(String(f.contenido ?? "")));

    if (!suyas.length) continue;
    salida.push({ fase, tareas: suyas.length, fechas: [...new Set(suyas.map((f) => String(f.fecha ?? "")).filter(Boolean))].sort() });
  }

  return salida;
}

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** «2026-12-25» o «25/12/2026» → «viernes»; si no se entiende, la fecha tal cual. */
export function diaDeLaSemana(fecha: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  const es = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(fecha);
  const d = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : es ? new Date(Number(es[3]), Number(es[2]) - 1, Number(es[1])) : null;

  return d && !Number.isNaN(d.getTime()) ? DIAS_SEMANA[d.getDay()] : fecha;
}

/** «sólo como contenido del viernes (1 de 14)». */
export function textoSoloContenido(e: FaseEnContenido, total: number): string {
  const dias = e.fechas.map(diaDeLaSemana);
  const lista = dias.length > 1 ? `${dias.slice(0, -1).join(", ")} y ${dias[dias.length - 1]}` : dias[0] ?? "";

  return `sólo como contenido${lista ? ` del ${lista}` : ""} (${e.tareas} de ${total})`;
}

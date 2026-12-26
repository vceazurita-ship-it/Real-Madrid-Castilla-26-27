/**
 * LA SEMANA COMO EN EL EXCEL (26/12/2026).
 *
 * El analista: «editar microciclo y sesión de hoy deberían ser mucho más
 * fáciles de rellenar». El cuerpo técnico piensa la semana en la hoja semanal
 * —por día, bloques de COMPORTAMIENTO / CONDUCTA, CONTENIDO, TAREA y TIEMPO—
 * y el editor le hacía abrir una ficha por tarea con quince casillas. Esto es
 * lo puro de la rejilla que la imita: qué fila es qué campo, cómo se escribe
 * una celda en el micro y qué se propone en cada una.
 *
 * NO cambia cómo se escribe la hoja: el resultado es el mismo `MicroNuevo` que
 * edita el resto del editor, y sale por «Escribir en la hoja» como siempre.
 */

import type { RegistroTarea } from "@/lib/abp/registro";

import { renumera, tareaVacia, type MicroNuevo, type TareaNueva } from "./hoja";
import { faseDe, tipoDeHoja } from "./pegar-semana";
import { faseHabitual, normaliza, type Ejercicio } from "./rellenar";
import { esCompeticion } from "./semana";

export type CampoRejilla = "contenidoSecundario" | "contenidoPrincipal" | "tipoTarea" | "tiempo" | "fase";

/** Las filas de cada bloque, en el orden de la hoja semanal (la fase, al final: se propone sola). */
export const FILAS_REJILLA: { campo: CampoRejilla; rotulo: string; corto: string }[] = [
  { campo: "contenidoSecundario", rotulo: "Comportamiento / conducta", corto: "Comport." },
  { campo: "contenidoPrincipal", rotulo: "Contenido", corto: "Contenido" },
  { campo: "tipoTarea", rotulo: "Tarea", corto: "Tarea" },
  { campo: "tiempo", rotulo: "Tiempo (min)", corto: "Min." },
  { campo: "fase", rotulo: "Fase (se propone sola)", corto: "Fase" },
];

/** Las tareas de entreno del día (sin la fila del partido), en su orden. */
export const tareasDeEntreno = (sesion: MicroNuevo["sesiones"][number]) => sesion.tareas.filter((tarea) => !esCompeticion(tarea));

/** Un día que sólo es el partido: su columna no se rellena. */
export const soloPartido = (sesion: MicroNuevo["sesiones"][number]) =>
  sesion.tareas.some(esCompeticion) && tareasDeEntreno(sesion).every((tarea) => !tarea.tipoTarea.trim() && !tarea.contenidoPrincipal.trim() && !(tarea.tiempo > 0));

/**
 * El tipo de tarea como lo escribe la hoja: «J. de posesión» → «Juego de
 * Posesión», «rondo complejo» → «Rondo Complejo». Escrito de otra forma, la
 * fila entra igual pero deja de agruparse en /microcycles. Si no casa con
 * ninguno conocido, se queda como está.
 */
export function tipoCanonico(valor: string, tipos: string[]) {
  const limpio = valor.trim();

  if (!limpio || tipos.includes(limpio)) return limpio;

  const llano = normaliza(limpio);
  const deHoja = tipoDeHoja(limpio);

  return tipos.find((tipo) => normaliza(tipo) === llano) ?? tipos.find((tipo) => tipoDeHoja(tipo) === deHoja) ?? limpio;
}

/**
 * Escribe una celda: el bloque `bloque` (0, 1, 2…) de las tareas de entreno
 * del día `sesion`. Si el bloque es el siguiente al último, nace la tarea
 * (detrás de las de entreno y delante del partido, como Alt+N). Con la fase
 * vacía se propone la de su contenido (la misma regla que «Pegar la hoja de
 * la semana») o, si no se sabe, la más usada con ese tipo de tarea.
 *
 * 26/12/2026: una tarea que se deja EN BLANCO sigue en la rejilla (para poder
 * reescribirla); al escribir en la hoja, filasDelMicro salta las vacías y
 * renumera, así nunca queda «T1, T3» sin T2.
 */
export function ponEnCelda(
  micro: MicroNuevo,
  sesion: number,
  bloque: number,
  cambio: Partial<TareaNueva>,
  contexto: { catalogo: Ejercicio[]; tipos: string[] },
): MicroNuevo {
  const dia = micro.sesiones[sesion];

  if (!dia || dia.libre) return micro;

  const entreno = tareasDeEntreno(dia);

  if (bloque > entreno.length || bloque < 0) return micro;

  const actual = entreno[bloque] ?? tareaVacia(dia.dia, entreno.length + 1);
  let nueva: TareaNueva = { ...actual, ...cambio };

  const defineLaFase = "contenidoPrincipal" in cambio || "contenidoSecundario" in cambio || "tipoTarea" in cambio;

  if (defineLaFase && !nueva.fase.trim()) {
    const fase =
      faseDe(nueva.contenidoPrincipal, nueva.contenidoSecundario) ??
      (contexto.tipos.includes(nueva.tipoTarea) ? faseHabitual(nueva.tipoTarea, contexto.catalogo) : "");

    if (fase) nueva = { ...nueva, fase };
  }

  let tareas: TareaNueva[];

  if (bloque < entreno.length) {
    /* En su sitio: en un día de partido con activación, el COMP no se mueve. */
    let vista = -1;
    /* 26/12/2026: vaciar una celda NO quita la tarea mientras se escribe (borrar
       para reescribir la hacía desaparecer); el hueco lo cierra filasDelMicro al
       escribir en la hoja, que salta las vacías y renumera. */

    tareas = dia.tareas.flatMap((tarea) => {
      if (esCompeticion(tarea)) return [tarea];

      vista += 1;

      if (vista !== bloque) return [tarea];

      return [nueva];
    });
  } else {
    tareas = [...entreno, nueva, ...dia.tareas.filter(esCompeticion)];
  }

  return {
    ...micro,
    sesiones: micro.sesiones.map((una, i) => (i === sesion ? renumera({ ...una, libre: false, tareas }) : una)),
  };
}

/* ------------------------------------------------------------------ */
/*  LO QUE SE PROPONE EN CADA CELDA                                    */
/* ------------------------------------------------------------------ */

const claveMd = (md: string) => (md || "").trim().toUpperCase().replace(/\s+/g, "");

const esPartidoDeHoja = (tarea: RegistroTarea) => /-COMP$/i.test(tarea.tarea) || /competici/i.test(tarea.fase);

export type IndiceFrecuentes = {
  /** Por campo de texto: lo escrito en cada MD («MD-3») y en toda la hoja («»), con cuántas veces. */
  texto: Record<"contenidoSecundario" | "contenidoPrincipal" | "tipoTarea", Map<string, Map<string, number>>>;
  /** Minutos por tipo de tarea (normalizado) y en toda la hoja («»). */
  tiempo: Map<string, Map<number, number>>;
};

/** Se cuenta una vez, con todas las tareas de la hoja (sin el partido). */
export function indiceDeFrecuentes(historico: RegistroTarea[]): IndiceFrecuentes {
  const texto: IndiceFrecuentes["texto"] = { contenidoSecundario: new Map(), contenidoPrincipal: new Map(), tipoTarea: new Map() };
  const tiempo: IndiceFrecuentes["tiempo"] = new Map();

  const suma = <K>(mapa: Map<string, Map<K, number>>, grupo: string, valor: K) => {
    const suyo = mapa.get(grupo) ?? new Map<K, number>();

    suyo.set(valor, (suyo.get(valor) ?? 0) + 1);
    mapa.set(grupo, suyo);
  };

  for (const tarea of historico) {
    if (esPartidoDeHoja(tarea)) continue;

    const md = claveMd(tarea.md);

    for (const campo of ["contenidoSecundario", "contenidoPrincipal", "tipoTarea"] as const) {
      const valor = String(tarea[campo] ?? "").trim();

      if (!valor) continue;

      suma(texto[campo], "", valor);
      if (md) suma(texto[campo], md, valor);
    }

    const minutos = Math.round(Number(tarea.tiempo) || 0);

    if (minutos > 0) {
      suma(tiempo, "", minutos);

      const tipo = normaliza(tarea.tipoTarea);

      if (tipo) suma(tiempo, tipo, minutos);
    }
  }

  return { texto, tiempo };
}

const ordenados = <K>(mapa: Map<K, number> | undefined) => [...(mapa ?? new Map<K, number>())].sort((a, b) => b[1] - a[1]).map(([valor]) => valor);

/**
 * Las fichas de la celda: primero lo más escrito en ese MD, después lo más
 * escrito en la temporada; filtrado por lo tecleado (sin tildes) y sin el
 * valor que ya tiene. Para el tiempo, los minutos más usados con ese tipo de
 * tarea, de menor a mayor.
 */
export function frecuentesDeCelda(
  indice: IndiceFrecuentes,
  campo: CampoRejilla,
  { md, tipoTarea, valor, respaldo = [], tope = 8 }: { md: string; tipoTarea?: string; valor: string; respaldo?: string[]; tope?: number },
): string[] {
  if (campo === "fase") return respaldo.filter((fase) => fase && fase !== valor).slice(0, tope);

  if (campo === "tiempo") {
    const tipo = normaliza(tipoTarea ?? "");
    const delTipo = tipo ? ordenados(indice.tiempo.get(tipo)) : [];
    const todos = ordenados(indice.tiempo.get(""));
    const lista = [...new Set([...delTipo, ...todos])].filter((n) => String(n) !== valor).slice(0, Math.min(tope, 6));

    return lista.sort((a, b) => a - b).map(String);
  }

  const delMd = ordenados(indice.texto[campo].get(claveMd(md)));
  const todos = ordenados(indice.texto[campo].get(""));
  const consulta = normaliza(valor);
  const exacto = valor.trim();

  return [...new Set([...delMd, ...todos, ...respaldo])]
    .filter((uno) => uno !== exacto && (!consulta || normaliza(uno).includes(consulta)))
    .slice(0, tope);
}

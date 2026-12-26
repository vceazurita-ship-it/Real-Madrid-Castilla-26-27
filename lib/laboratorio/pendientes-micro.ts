/**
 * TAREAS DEL CREADOR QUE ESPERAN AL EDITOR DEL MICROCICLO (26/12/2026).
 *
 * «Añadir al microciclo de hoy» (/laboratorio/tareas-ia) no escribe en la
 * hoja ni toca el borrador del editor: deja la tarea aquí, en este aparato, y
 * el editor (/laboratorio/microciclo) la mete en el día con esa fecha en
 * cuanto tiene la semana en pantalla, con deshacer. A la hoja sólo pasa con
 * «Escribir en la hoja». Módulo aparte y sin dependencias para no cargar el
 * creador entero en el editor.
 */

/** Las columnas del editor que rellena una tarea del creador (`TareaNueva` parcial). */
export type TareaAlMicro = {
  tipoTarea: string;
  fase: string;
  formato: string;
  jugadores: number;
  nJug: number;
  nComodines: number;
  contenidoPrincipal: string;
  contenidoSecundario: string;
  tiempo: number;
  intensidad: number;
  observaciones: string;
  extra: Record<string, string | number>;
};

export const CLAVE_PENDIENTES_MICRO = "rmcf-microciclo-desde-creador";

export type PendienteMicro = { id: string; fecha: string; md: string; titulo: string; creadaEn: string; tarea: TareaAlMicro };

/** Las pendientes de los últimos 14 días (lo más viejo se olvida). */
export function leePendientesMicro(): PendienteMicro[] {
  try {
    const crudo = JSON.parse(window.localStorage.getItem(CLAVE_PENDIENTES_MICRO) ?? "[]") as unknown;
    if (!Array.isArray(crudo)) return [];
    const hace = Date.now() - 14 * 86_400_000;
    return crudo.filter((p): p is PendienteMicro => !!p && typeof p === "object" && typeof (p as PendienteMicro).fecha === "string" && !!(p as PendienteMicro).tarea && Date.parse((p as PendienteMicro).creadaEn ?? "") > hace);
  } catch {
    return [];
  }
}

export function guardaPendientesMicro(lista: PendienteMicro[]) {
  try {
    if (lista.length) window.localStorage.setItem(CLAVE_PENDIENTES_MICRO, JSON.stringify(lista.slice(-12)));
    else window.localStorage.removeItem(CLAVE_PENDIENTES_MICRO);
  } catch {
    /* sin sitio en el navegador: no pasa nada */
  }
}

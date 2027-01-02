/**
 * LAS HORAS DE LA JORNADA, DE @Primera_RFEF (02/01/2027).
 *
 * El analista: «los horarios de los partidos de la jornada para la quiniela o
 * para cualquier otra cosa que se use hay que obtenerlos; si no se puede de
 * BeSoccer, de X de la RFEF, que también los publica». `scripts/rfef-horarios.mjs`
 * (cada mañana en el ordenador del club) lee las imágenes «HORARIOS G2 / J N» y
 * deja todo el grupo en el documento `rfef:horarios`. Aquí se casa cada partido
 * del calendario de la quiniela con el suyo por jornada, local y visitante
 * (sin tildes, comillas ni mayúsculas: la RFEF escribe «Villarreal CF B» y el
 * calendario «Villarreal CF "B"»), y su hora manda sobre la que traía el código.
 */
import type { PartidoQuiniela } from "./calendario";

export const CLAVE_HORARIOS = "rfef:horarios";

export type PartidoRfef = { jornada: number; local: string; visitante: string; cuando: string; fuente?: string };
export type DocHorarios = { actualizadoEn?: string; fuente?: string; partidos?: PartidoRfef[] };

const llano = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/["'“”«»]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Los partidos de la jornada con la hora de la RFEF donde la haya. */
export function conHorasRfef(partidos: PartidoQuiniela[], doc: DocHorarios | null): PartidoQuiniela[] {
  const lista = doc?.partidos ?? [];
  if (!lista.length) return partidos;
  return partidos.map((p) => {
    const suyo = lista.find(
      (x) => x.jornada === p.jornada && llano(x.local) === llano(p.local) && llano(x.visitante) === llano(p.visitante) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x.cuando),
    );
    /* La fecha del calendario no se toca: de ella sale el cierre, igual que en el servidor. */
    return suyo ? { ...p, cuando: suyo.cuando.slice(0, 16) } : p;
  });
}

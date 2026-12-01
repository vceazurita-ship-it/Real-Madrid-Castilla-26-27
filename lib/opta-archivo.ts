/*
| 01/12/2026 (repaso de datos de Opta): el archivo de partidos del directo
| (`opta:directo:archivo`) guarda también los que se quedaron a medias
| («Playing», p. ej. Zaragoza-Jaén del 14/11 o Hércules-Teruel del 20/11). Los
| paneles del rival y de la liga sólo cuentan los terminados: uno a medias
| contaba como entero.
*/
export function terminado(p: unknown): boolean {
  const estado = (p as { estado?: unknown } | null)?.estado;
  return estado == null || estado === "" || /played|full|final|finished/i.test(String(estado));
}

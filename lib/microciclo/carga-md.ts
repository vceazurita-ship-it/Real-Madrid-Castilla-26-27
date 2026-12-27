/**
 * LA CARGA MEDIA DE CADA MD (27/11/2026, fútbol, ronda 9).
 *
 * /micro_calendar decía «sin pasar de 159 UA, la media de 20 MD-1» y
 * /laboratorio/microciclo, «≈ 170 UA · media de 20 MD-1»: cada pantalla
 * contaba a su manera (una sólo los días ya pasados, la otra también los
 * planificados con carga). Una sola regla para las dos:
 *
 * - UA de un día = suma de la «Carga Ponderada» (minutos × intensidad) de sus
 *   tareas de entreno (el partido no cuenta). Quien llama ya ha quitado las
 *   filas de partido.
 * - Sólo días ANTERIORES a `antesDe` (AAAA-MM-DD): lo hecho, no lo previsto.
 * - Por MD, la media de los días con carga; con menos de
 *   `MINIMO_DIAS_MEDIA_MD` días, ese MD no lleva cifra.
 */

import { mdDelCalendario } from "./semana-de-hoy";

export const MINIMO_DIAS_MEDIA_MD = 3;

/** «md-1», «MD - 1» → «MD-1». */
export const mdParaMedia = (md: string) => md.trim().toUpperCase().replace(/\s+/g, "");

export type DiaConCarga = { fecha: string; md: string; ua: number };

export function mediasDeCargaPorMd(dias: Iterable<DiaConCarga>, antesDe?: string): Map<string, { ua: number; n: number }> {
  const suma = new Map<string, { ua: number; n: number }>();

  for (const d of dias) {
    const md = mdParaMedia(d.md);

    if (!md || !(d.ua > 0)) continue;
    if (antesDe && (!d.fecha || d.fecha >= antesDe)) continue;

    const s = suma.get(md) ?? { ua: 0, n: 0 };

    s.ua += d.ua;
    s.n += 1;
    suma.set(md, s);
  }

  return new Map(
    [...suma.entries()]
      .filter(([, s]) => s.n >= MINIMO_DIAS_MEDIA_MD)
      .map(([md, s]) => [md, { ua: Math.round(s.ua / s.n), n: s.n }]),
  );
}

/*
| EL MISMO MD Y LOS MISMOS DÍAS EN LAS DOS PANTALLAS (27/12/2026, jueces de
| fútbol). Con la misma media, /micro_calendar daba MD-1 ≈ 162 UA y el editor
| ≈ 171: uno tomaba el MD del calendario y sólo lo hecho; el otro, el MD de la
| hoja y todas las tareas. Ahora los dos arman los días aquí:
|  - Quien llama pasa las tareas de ENTRENO ya hechas (sin el partido ni las
|    que «no se hicieron», regla de lib/sesion-dia/estado-dia.ts), con su
|    fecha ISO, el MD de la hoja y su «Carga Ponderada».
|  - Se suman por fecha; el MD es el del calendario (`mdDelCalendario`, el de
|    las casillas: el día siguiente al partido es MD+1) y, si no sale, el de
|    la hoja.
*/
export type TareaDeCarga = { fecha: string; md?: string | null; ua: number };

export function diasDeCarga(tareas: Iterable<TareaDeCarga>, fechasPartido: Iterable<string>): DiaConCarga[] {
  const fechas = [...fechasPartido];
  const porDia = new Map<string, DiaConCarga>();

  for (const t of tareas) {
    if (!t.fecha || !(t.ua > 0)) continue;
    const uno = porDia.get(t.fecha) ?? { fecha: t.fecha, md: mdDelCalendario(t.fecha, fechas) || mdParaMedia(String(t.md ?? "")), ua: 0 };

    if (!uno.md && t.md) uno.md = mdParaMedia(String(t.md));
    uno.ua += t.ua;
    porDia.set(t.fecha, uno);
  }

  return [...porDia.values()].map((d) => ({ ...d, ua: Math.round(d.ua) }));
}

/** «≈ 162 UA · media de 20 MD-1»: la cifra con su base, igual en todas las pantallas. */
export function textoMediaMd(md: string, m: { ua: number; n: number } | undefined | null): string {
  return m ? `≈ ${m.ua} UA · media de ${m.n} ${mdParaMedia(md)}` : "";
}

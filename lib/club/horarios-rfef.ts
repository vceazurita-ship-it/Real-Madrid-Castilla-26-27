/**
 * HORARIOS OFICIALES DEL REAL MADRID C DESDE LA RFEF (19/12/2026).
 *
 * Petición del analista: «los horarios del C son públicos en la página de la
 * RFEF». La web del club tarda en poner la hora (y a veces el día) de Segunda
 * Federación; la RFEF publica cada semana en rfef.es la noticia «… horarios de
 * la Nª jornada de Segunda Federación» con un PDF de todos los grupos (fecha,
 * hora y campo de cada partido). rfef.es permite leer sus noticias y ficheros
 * (robots.txt); marcadores.rfef.es no, y no se usa.
 *
 * Cómo se lee el PDF (medido con el de la J16): cada partido es una fila con
 * el código, «Local - Visitante» y la jornada; la hora va 3-6 puntos por
 * encima de esa fila, y el día en la cabecera del bloque («19-12-2026,
 * (Sábado)»). Sólo en el servidor.
 */

export type HorarioRfef = { jornada: number; fecha: string; hora: string; local: string; visitante: string };

const RFEF = "https://rfef.es";
const LISTADO = `${RFEF}/es/noticias/competiciones-masculinas/segunda-federacion`;
const NOTICIA = /href="(\/es\/noticias\/[a-z0-9-]*horarios-de-la-(\d+)a-jornada-de-segunda-federacion[a-z0-9-]*)"/g;
const PDF = /href="(\/sites\/default\/files\/[^"]*segunda_federacion[^"]*\.pdf)[^"]*"/i;
const NUESTRA_FILA = /Real Madrid CF "C"/;

const pide = async (url: string) => {
  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (RMCF Castilla, calendario del club)" },
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`rfef.es ${r.status}`);
  return r;
};

type Trozo = { x: number; y: number; t: string };

/** Lee el PDF de una jornada y devuelve la fila del Real Madrid C, si está. */
export async function leePdfJornada(datos: Uint8Array): Promise<Omit<HorarioRfef, "jornada"> & { jornada: number | null } | null> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const tarea = pdfjs.getDocument({ data: datos, useWorkerFetch: false, disableFontFace: true, verbosity: 0 });
  const doc = await tarea.promise;
  let dia = "";
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      const items = (await pagina.getTextContent()).items as { str?: string; transform?: number[] }[];
      const trozos: Trozo[] = items
        .filter((i) => i.str?.trim() && i.transform)
        .map((i) => ({ x: i.transform![4], y: i.transform![5], t: i.str!.trim() }))
        .sort((a, b) => b.y - a.y || a.x - b.x);
      for (const tr of trozos) {
        const d = /^(\d{2})-(\d{2})-(\d{4}),/.exec(tr.t);
        if (d) dia = `${d[3]}-${d[2]}-${d[1]}`;
        if (!NUESTRA_FILA.test(tr.t)) continue;
        const fila = trozos.filter((o) => Math.abs(o.y - tr.y) <= 1.5).sort((a, b) => a.x - b.x);
        /* «Local - Visitante» en trozos: el nuestro puede ir a uno u otro lado del guion. */
        const guion = fila.findIndex((o) => o.t === "-" && o.x < 300);
        const local = guion > 0 ? fila[guion - 1].t : tr.t;
        const visitante = guion >= 0 ? (fila[guion + 1]?.t ?? "") : "";
        const jornada = fila.map((o) => o.t).find((t) => /^\d{1,2}$/.test(t));
        const hora = trozos
          .filter((o) => /^\d{1,2}:\d{2}$/.test(o.t) && o.y > tr.y && o.y - tr.y <= 10)
          .sort((a, b) => a.y - tr.y - (b.y - tr.y))[0]?.t;
        if (!dia) continue;
        return { jornada: jornada ? Number(jornada) : null, fecha: dia, hora: hora ? hora.padStart(5, "0") : "", local, visitante };
      }
    }
  } finally {
    await tarea.destroy();
  }
  return null;
}

/** Las jornadas con horarios publicados más recientes (hasta `cuantas`), con la fila del RM C. */
export async function horariosRmcRfef(cuantas = 2): Promise<HorarioRfef[]> {
  const html = await (await pide(LISTADO)).text();
  const noticias = new Map<number, string>();
  for (const m of html.matchAll(NOTICIA)) if (!noticias.has(Number(m[2]))) noticias.set(Number(m[2]), m[1]);
  const ultimas = [...noticias].sort((a, b) => b[0] - a[0]).slice(0, cuantas);
  const leidas = await Promise.allSettled(
    ultimas.map(async ([jornada, ruta]) => {
      const pdf = PDF.exec(await (await pide(`${RFEF}${ruta}`)).text())?.[1];
      if (!pdf) return null;
      const fila = await leePdfJornada(new Uint8Array(await (await pide(`${RFEF}${pdf}`)).arrayBuffer()));
      return fila ? { ...fila, jornada: fila.jornada ?? jornada } : null;
    }),
  );
  return leidas.flatMap((l) => (l.status === "fulfilled" && l.value ? [l.value] : []));
}

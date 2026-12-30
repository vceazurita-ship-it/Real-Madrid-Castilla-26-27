/**
 * LAS PLANTILLAS RIVALES DESDE TRANSFERMARKT (30/12/2026).
 *
 * BeSoccer sirve una página antirrobots desde el 02/12 y SofaScore contesta 403
 * a todo lo que no sea su web; no se salta ninguna. Transfermarkt deja leer sus
 * páginas a cualquier programa (robots.txt: `User-agent: *` sólo veta el
 * buscador rápido y la navegación; pide 3 s entre páginas) y su «plantilla
 * detallada» trae de cada jugador dorsal, nombre, puesto, fecha de nacimiento,
 * altura, pie, fecha de fichaje y foto. Una página por equipo.
 *
 * Aquí, sólo lo puro: los equipos del grupo y leer la tabla. La descarga y lo
 * que se escribe, en scripts/rivals-transfermarkt.mjs.
 */

/** Grupo II de Primera Federación 2026/27: el id de Transfermarkt de cada equipo de la hoja RIVALES. */
export const TM_EQUIPOS: Record<string, { id: number; slug: string; nombre: string }> = {
  "RIV-01": { id: 19301, slug: "cd-teruel", nombre: "CD Teruel" },
  "RIV-02": { id: 43454, slug: "juventud-torremolinos-cf", nombre: "Juventud Torremolinos CF" },
  "RIV-03": { id: 49957, slug: "aguilas-fc", nombre: "Águilas FC" },
  "RIV-04": { id: 12697, slug: "ue-sant-andreu", nombre: "UE Sant Andreu" },
  "RIV-05": { id: 11596, slug: "ad-alcorcon", nombre: "AD Alcorcón" },
  "RIV-06": { id: 3679, slug: "atletico-madrid-b", nombre: "Atlético Madrileño" },
  "RIV-07": { id: 13241, slug: "ud-ibiza", nombre: "UD Ibiza" },
  "RIV-08": { id: 16022, slug: "antequera-cf", nombre: "Antequera CF" },
  "RIV-09": { id: 3705, slug: "fc-algeciras", nombre: "Algeciras CF" },
  "RIV-10": { id: 7077, slug: "fc-cartagena", nombre: "FC Cartagena" },
  "RIV-11": { id: 7971, slug: "hercules-alicante", nombre: "Hércules CF" },
  "RIV-12": { id: 5648, slug: "gimnastic-de-tarragona", nombre: "Gimnàstic de Tarragona" },
  "RIV-13": { id: 171, slug: "real-murcia", nombre: "Real Murcia CF" },
  "RIV-14": { id: 13702, slug: "cf-rayo-majadahonda", nombre: "CF Rayo Majadahonda" },
  "RIV-15": { id: 666, slug: "real-jaen", nombre: "Real Jaén CF" },
  "RIV-16": { id: 142, slug: "real-saragossa", nombre: "Real Zaragoza" },
  "RIV-17": { id: 5358, slug: "sd-huesca", nombre: "SD Huesca" },
  "RIV-18": { id: 20528, slug: "ce-europa", nombre: "CE Europa" },
  "RIV-19": { id: 11972, slug: "fc-villarreal-b", nombre: "Villarreal CF B" },
};

export const urlPlantillaTM = (e: { id: number; slug: string }, temporada = 2026) => `https://www.transfermarkt.es/${e.slug}/kader/verein/${e.id}/saison_id/${temporada}/plus/1`;

export type JugadorTM = {
  id: string;
  nombre: string;
  dorsal: number | null;
  puesto: string;
  /** AAAA-MM-DD. */
  nacimiento: string | null;
  edad: number | null;
  /** Centímetros. */
  altura: number | null;
  pie: string;
  /** AAAA-MM-DD. */
  fichado: string | null;
  /** Retrato (img.a.transfermarkt.technology); null si es la silueta. */
  foto: string | null;
};

const limpia = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
const fechaIso = (s: string) => {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

/** La tabla de la «plantilla detallada» (…/kader/…/plus/1). */
export function leePlantillaTM(html: string): JugadorTM[] {
  const i = html.indexOf('<table class="items">');
  if (i < 0) return [];
  const tabla = html.slice(i, html.indexOf("</table>\n</div>", i) > 0 ? html.indexOf("</table>\n</div>", i) : undefined);
  const out: JugadorTM[] = [];
  for (const fila of tabla.split(/<tr class="(?:odd|even)">/).slice(1)) {
    const enlace = /href="\/[^"]+\/profil\/spieler\/(\d+)"[^>]*>([\s\S]*?)<\/a>/.exec(fila);
    if (!enlace) continue;
    const celdas = [...fila.matchAll(/<td class="zentriert"[^>]*>([\s\S]*?)<\/td>/g)].map((m) => limpia(m[1]));
    const dorsalTxt = /rn_nummer[^>]*>([^<]*)</.exec(fila)?.[1]?.trim() ?? "";
    const dorsal = /^\d+$/.test(dorsalTxt) ? Number(dorsalTxt) : null;
    const puesto = limpia(/<table class="inline-table">[\s\S]*?<tr>\s*<td>([\s\S]*?)<\/td>\s*<\/tr>\s*<\/table>/.exec(fila)?.[1] ?? "");
    const foto = /data-src="(https:\/\/img\.a\.transfermarkt\.technology\/portrait\/[^"]+)"/.exec(fila)?.[1] ?? null;
    /* Celdas centradas en orden: nacimiento (edad), bandera, altura, pie, fichado, de dónde, contrato. */
    const nac = celdas.find((c) => /\d{2}\/\d{2}\/\d{4}\s*\(\d+\)/.test(c)) ?? "";
    const alturaTxt = celdas.find((c) => /^\d,\d{2}\s*m$/.test(c)) ?? "";
    const iAltura = celdas.indexOf(alturaTxt);
    const pie = iAltura >= 0 ? celdas[iAltura + 1] ?? "" : "";
    const fichado = iAltura >= 0 ? fechaIso(celdas[iAltura + 2] ?? "") : null;
    out.push({
      id: enlace[1],
      nombre: limpia(enlace[2]),
      dorsal,
      puesto,
      nacimiento: fechaIso(nac),
      edad: Number(/\((\d+)\)/.exec(nac)?.[1] ?? NaN) || null,
      altura: alturaTxt ? Math.round(Number(alturaTxt.replace(",", ".").replace(/\s*m$/, "")) * 100) : null,
      pie: pie === "-" ? "" : pie,
      fichado,
      foto: foto && !/default/i.test(foto) ? foto.replace(/\?lm=\d+$/, "") : null,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  EMPAREJAR CON LA HOJA                                              */
/* ------------------------------------------------------------------ */

const norm = (s: string) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);

export type FilaHoja = { ID_JUGADOR: string; JUGADOR: string; "NOMBRE DEPORTIVO"?: string; DORSAL?: unknown; EDAD?: unknown; ALTURA?: unknown; FOTO?: string; ESTADO?: string };

/* ------------------------------------------------------------------ */
/*  ENTRENADORES (30/12/2026)                                          */
/* ------------------------------------------------------------------ */

/** El historial de entrenadores de un equipo (su robots.txt lo permite). */
export const urlEntrenadoresTM = (e: { id: number; slug: string }) => `https://www.transfermarkt.es/${e.slug}/mitarbeiterhistorie/verein/${e.id}`;

export type EntrenadorTM = { nombre: string; nacimiento: string | null; /** AAAA-MM-DD */ desde: string; /** AAAA-MM-DD; null si sigue */ hasta: string | null; partidos: number | null; ppp: number | null };

/**
 * Lee la tabla «Comienzo / Salida» del historial, de más reciente a más antiguo.
 * Cada entrenador es un <tr class="odd|even"> con una tabla dentro (foto, nombre, nacimiento).
 */
export function leeEntrenadoresTM(html: string): EntrenadorTM[] {
  const i = html.indexOf('<table class="items"');
  if (i < 0) return [];
  const fin = html.indexOf("</tbody>", i);
  const tabla = html.slice(i, fin > 0 ? fin : undefined);
  const out: EntrenadorTM[] = [];
  for (const fila of tabla.split(/<tr class="(?:odd|even)"/).slice(1)) {
    /* El nombre va en el enlace con title (el primero es la foto, sin texto). */
    const nombre = limpia(fila.match(/<a title="([^"]+)"[^>]*href="[^"]*\/profil\/trainer\//)?.[1] ?? "");
    if (!nombre) continue;
    /* El nacimiento va en la tabla del nombre; comienzo y salida, en sus celdas centradas (la salida, vacía si sigue). */
    const nacimiento = fechaIso(fila.match(/<table class=inline-table>[\s\S]*?<\/table>/)?.[0] ?? "");
    const centradas = [...fila.replace(/<table class=inline-table>[\s\S]*?<\/table>/, "").matchAll(/<td class="zentriert">([^<]*)<\/td>/g)].map((m) => m[1].trim());
    const fechas = centradas.filter((c) => c === "" || /^\d{2}\/\d{2}\/\d{4}$/.test(c));
    const desde = fechaIso(fechas[0] ?? "");
    if (!desde) continue;
    const hasta = fechaIso(fechas[1] ?? "");
    const partidos = fila.match(/leistungsdatenDetail[^>]*>(\d+)</)?.[1];
    const ppp = fila.match(/>(\d+,\d+)\s*</)?.[1];
    out.push({ nombre, nacimiento: nacimiento ?? null, desde, hasta: hasta ?? null, partidos: partidos ? Number(partidos) : null, ppp: ppp ? Number(ppp.replace(",", ".")) : null });
  }
  return out.filter((e, k) => out.findIndex((o) => o.nombre === e.nombre && o.desde === e.desde) === k);
}

export const alturaHoja = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[^\d]/g, ""));
  return n >= 150 && n <= 215 ? n : null;
};

/**
 * Pareja hoja ↔ Transfermarkt sólo con DOS señales: un apellido de la hoja en
 * su nombre (y el mejor parecido de nombre) Y además la edad (±1) o la altura
 * (±2 cm), y sin otro jugador de la plantilla con su mismo apellido final.
 * Un dorsal o una foto colgados al jugador equivocado son peores que
 * un hueco; lo que no llega, se queda sin tocar y se cuenta.
 */
export function emparejaTM(filas: FilaHoja[], plantilla: JugadorTM[]) {
  const usados = new Set<string>();
  const parejas: { fila: FilaHoja; tm: JugadorTM }[] = [];
  const dudosas: FilaHoja[] = [];
  for (const fila of filas) {
    const completo = norm(fila.JUGADOR);
    const deportivo = norm(fila["NOMBRE DEPORTIVO"] ?? "");
    const todos = new Set([...completo, ...deportivo]);
    let mejor: JugadorTM | null = null;
    let punto = 0;
    for (const tm of plantilla) {
      if (usados.has(tm.id)) continue;
      const suyos = norm(tm.nombre);
      const comunes = suyos.filter((t) => todos.has(t)).length;
      /* Un apellido al menos (no basta el nombre de pila): el último token de Transfermarkt debe estar en la hoja. */
      if (!comunes || !todos.has(suyos[suyos.length - 1] ?? "")) continue;
      if (comunes > punto) {
        punto = comunes;
        mejor = tm;
      }
    }
    if (!mejor) continue;
    /* Homónimos (30/12/2026: «Manu Sánchez» 16 y «Manuel Sánchez Ruiz» 29 en el Torremolinos): con otro de su mismo apellido final en la plantilla, nada. */
    const apellido = norm(mejor.nombre).slice(-1)[0];
    const tocayos = plantilla.filter((t) => t.id !== mejor!.id && norm(t.nombre).includes(apellido ?? "")).length;
    if (tocayos) {
      dudosas.push(fila);
      continue;
    }
    const edad = Number(fila.EDAD);
    const alt = alturaHoja(fila.ALTURA);
    const cuadraEdad = Number.isFinite(edad) && edad > 0 && mejor.edad != null && Math.abs(edad - mejor.edad) <= 1;
    const cuadraAltura = alt != null && mejor.altura != null && Math.abs(alt - mejor.altura) <= 2;
    if (cuadraEdad || cuadraAltura) {
      usados.add(mejor.id);
      parejas.push({ fila, tm: mejor });
    } else dudosas.push(fila);
  }
  return { parejas, dudosas, sinHoja: plantilla.filter((t) => !usados.has(t.id)) };
}

/**
 * EL VÍDEO SEGUIDO DE CADA PARTE DE NUESTROS PARTIDOS, DE OPTA (09/12/2026).
 *
 * El analista: «revisa el enlace a Opta del minuto a minuto: cuando muevo el
 * inicio o el final pasan cosas raras, fragmento de Opta muy muy corto». El
 * Event Log de ProVision reproduce el tramo acción a acción (un clip de ~16 s
 * por acción, pisándose), y su vídeo seguido («Jump to Half») sólo se abre con
 * una dirección firmada que caduca, así que no cabe en un enlace fijo.
 *
 * Aquí, desde la pestaña de ProVision del Chrome de Opta del club (la misma
 * sesión que los cortes de goles y acciones), se pide a `/vod-url` el HLS de
 * cada parte entera (`playType: "period"`, desde el 0:00 o el 45:00, 55 min) y
 * se guarda en `opta:video-partes`. La firma vale 24 h: se renueva cuando le
 * quedan menos de 12. El minuto a minuto lo reproduce en su propio reproductor
 * (components/data/VideoTramo.tsx) desde el segundo del tramo hasta su final.
 * El servidor de vídeo admite cualquier origen (CORS *): se ve desde la web.
 *
 *   node scripts/opta-video-partes.mjs              los partidos del Castilla de la temporada
 *                                                   y los 5 últimos del próximo rival
 *   node scripts/opta-video-partes.mjs --todos      renueva aunque no toque
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 8 sin el Chrome de Opta o sin sesión · 1 fallo.
 */
import { createRequire } from "node:module";
import { guardaDoc, leeDocs } from "./docs-base.mjs";
import { conectaOpta } from "./opta-ssql.mjs";

const require = createRequire(import.meta.url);
const { prioridades } = require("./goles-prioridad.cjs");
const { mismoEquipo } = require("../lib/rivals/resumen-de-partido.ts");
const { entorno } = require("./supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

const CLAVE = "opta:video-partes";
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";
/* Una parte entera con su añadido. */
const DURACION = 55 * 60;
const ARRANQUE = { 1: 0, 2: 45 * 60 };
const RENOVAR_MS = 12 * 3_600_000;
const TODOS = process.argv.includes("--todos");

function fin(codigo, texto) {
  console.log(`RESUMEN: Vídeo de las partes: ${texto}`);
  process.exit(codigo);
}

const docs = await leeDocs(["opta:partidos", "castilla:calendario", "opta:directo:archivo", CLAVE]);
const t = docs["opta:partidos"];
if (!t?.cols) fin(1, "falta opta:partidos");
const c = (n) => t.cols.indexOf(n);
const hoy = new Date().toISOString().slice(0, 10);
const delEquipo = (filtro) => [...new Map(t.filas.filter(filtro).map((f) => [String(f[c("partido")]), String(f[c("fecha")]).slice(0, 10)])).entries()].filter(([, fecha]) => fecha <= hoy);
const nuestros = delEquipo((f) => f[c("teamId")] === CASTILLA);
/*
 * Y los últimos PARTIDOS_RIVAL del próximo rival (15/12/2026): «La jugada que
 * rompe» del Laboratorio pone el vídeo de sus jugadas dentro de la página.
 */
const PARTIDOS_RIVAL = 5;
const proximo = prioridades(docs["castilla:calendario"]?.partidos).proximos[0] ?? null;
const delRival = proximo
  ? delEquipo((f) => f[c("teamId")] !== CASTILLA && mismoEquipo(String(f[c("equipo")] ?? ""), proximo))
      .sort((a, b) => b[1].localeCompare(a[1]))
      .slice(0, PARTIDOS_RIVAL)
  : [];
/*
 * 26/12/2026 (el analista: «en Rompe líneas hay acciones que no se ve el
 * vídeo y sólo sale en 2D»): Rompe líneas elige los 5 últimos del rival en
 * `opta:directo:archivo`, y aquí salían de `opta:partidos`, que no siempre trae
 * los mismos (al Europa le faltaba el del 28/11 con el Villarreal II). Se
 * suman los de las dos listas, para que toda jugada que salga tenga vídeo.
 */
const archivo = (docs["opta:directo:archivo"]?.partidos ?? []).filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && String(p.fecha ?? "").slice(0, 10) <= hoy);
const delRivalArchivo = proximo
  ? archivo
      .filter((p) => (p.equipos ?? []).some((e) => mismoEquipo(String(e), proximo)))
      .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
      .slice(0, PARTIDOS_RIVAL)
      .map((p) => [String(p.partido), String(p.fecha).slice(0, 10)])
  : [];
const partidos = [...new Map([...nuestros, ...delRival, ...delRivalArchivo]).entries()];
console.log(`${nuestros.length} partidos nuestros y ${new Set([...delRival, ...delRivalArchivo].map(([id]) => id)).size} del próximo rival${proximo ? ` (${proximo})` : ""}`);

const doc = docs[CLAVE] ?? { partidos: {} };
doc.partidos ??= {};
const ahora = Date.now();
const caduca = (url) => Number(new URL(url).searchParams.get("xxtvendtime") || 0) * 1000;
const pendientes = partidos.filter(([id]) => TODOS || [1, 2].some((p) => !doc.partidos[id]?.partes?.[p]?.url || doc.partidos[id].partes[p].caduca - ahora < RENOVAR_MS));
if (!pendientes.length) fin(0, `nada que renovar (${partidos.length} partidos con vídeo vigente)`);

let opta;
try {
  opta = await conectaOpta();
} catch (e) {
  fin(8, `no hay pestaña de Opta (${e.message})`);
}
if (!opta) fin(8, "no hay pestaña de Opta ni usuario para entrar");

let hechos = 0;
const fallos = [];
for (const [id, fecha] of pendientes) {
  const partes = {};
  let sinVideoSeguro = 0;
  for (const parte of [1, 2]) {
    const r = await opta.video({ parte, segundo: ARRANQUE[parte], fecha, partido: id, tipo: "period" }, 0, DURACION, "period");
    if (r.sesion) {
      opta.cierra();
      fin(8, "la sesión de Opta ha caducado: entra en ProVision en el Chrome de Opta del club");
    }
    if (r.url) partes[parte] = { url: r.url, desde: ARRANQUE[parte], duracion: DURACION, caduca: caduca(r.url) };
    else {
      fallos.push(`${fecha} ${parte}.ª: ${r.error ?? "sin vídeo"}`);
      if (/^sin vídeo \(500\)/.test(String(r.error ?? ""))) sinVideoSeguro++;
    }
  }
  /*
   * Opta no tiene vídeo de ese partido: sólo si las DOS partes dan el «sin
   * vídeo (500)» conocido y no hay vídeo guardado de antes (26/12/2026). Un
   * fallo pasajero (red, plazo, otro código) no toca `sinVideo`.
   */
  doc.sinVideo ??= {};
  if (Object.keys(partes).length) delete doc.sinVideo[id];
  else if (sinVideoSeguro === 2 && !doc.partidos[id]) doc.sinVideo[id] = fecha;
  if (Object.keys(partes).length) {
    doc.partidos[id] = { fecha, partes: { ...(doc.partidos[id]?.partes ?? {}), ...partes } };
    hechos++;
  }
}
opta.cierra();
/* Sólo los partidos que siguen en la lista (la temporada). */
const vivos = new Set(partidos.map(([id]) => id));
for (const id of Object.keys(doc.partidos)) if (!vivos.has(id)) delete doc.partidos[id];
for (const id of Object.keys(doc.sinVideo ?? {})) if (!vivos.has(id)) delete doc.sinVideo[id];
doc.actualizado = new Date().toISOString();
await guardaDoc(CLAVE, "opta", doc);
fin(fallos.length && !hechos ? 1 : 0, `${hechos} partidos con su vídeo renovado (vale 24 h)${fallos.length ? `; sin vídeo: ${fallos.join(", ")}` : ""}`);

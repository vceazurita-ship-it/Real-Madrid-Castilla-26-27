/**
 * SÓLO EL RIVAL DE LA JORNADA EN B2 (15/12/2026).
 *
 * El analista: «en jugadores rivales en vídeo sólo deja los de la jornada en
 * la que estamos, el resto elimina para que no ocupen espacio». De Hudl
 * (scripts/hudl-clips-rival.mjs) quedaban en B2 los clips de cada lista
 * «RIVAL - JUGADOR» de todos los rivales ya jugados: `hudl/clips/…`, su bruto
 * con margen `privado/hudl-bruto/…` y el vídeo montado de la lista con sus
 * fotogramas `privado/hudl-lista/…`.
 *
 * Aquí, todo lo que NO es del próximo rival del calendario (castilla:calendario,
 * el mismo corte que goles-prioridad.cjs) se borra de B2 (todas sus versiones):
 *
 *   - hudl:clips-rival · listas: los clips y sus brutos; la lista se queda en el
 *     catálogo (la mesa sigue enseñando lo que hay en Hudl) con `clips: []` y
 *     `retirado: AAAA-MM-DD`, sin `actualizada`, así que si ese equipo vuelve
 *     a ser el próximo rival se vuelve a bajar entera.
 *   - hudl:clips-rival · videos (versión 2): el vídeo suelto, `retirado`.
 *   - hudl:clips-montaje: el vídeo montado y sus fotogramas; la entrada fuera.
 *
 * Sin calendario (no se sabe el próximo rival) no se borra nada.
 *
 *   node scripts/hudl-clips-retira.mjs           en seco: dice qué borraría y cuánto libera
 *   node scripts/hudl-clips-retira.mjs --hacer   lo borra
 *
 * Lo llama también scripts/hudl-clips-rival.mjs en cada pasada (sobre su propio
 * documento, antes de guardarlo) y scripts/hudl-montaje.mjs quita el montaje de
 * una lista que se ha quedado sin clips. Termina con «RESUMEN: …»; códigos
 * 0 bien · 1 fallo.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);

/** «https://…/api/video/hudl/clips/a/b.mp4» (o con %2F) → «hudl/clips/a/b.mp4». */
export const rutaDeUrl = (url) => {
  const m = /\/api\/video\/(.+)$/.exec(String(url ?? ""));

  return m ? decodeURIComponent(m[1].split("?")[0]) : null;
};

/**
 * Retira de `docClips` (y de `docMontaje`, si se da) lo que no es de `proximo`.
 * Muta los documentos; con `hacer`, borra en B2. Devuelve lo que ha hecho.
 */
export async function retiraOtrosRivales({ docClips, docMontaje = null, proximo, deEquipo, b2, hacer, hoy = new Date().toISOString().slice(0, 10) }) {
  const salida = { listas: [], videos: [], montajes: [], ficheros: 0, bytes: 0 };

  if (!proximo) return salida;

  const otro = (rival) => deEquipo(String(rival ?? "")) !== deEquipo(proximo);
  const borra = async (ruta, bytes = 0) => {
    if (!ruta) return;
    salida.ficheros++;
    if (!hacer) {
      salida.bytes += bytes;
      return;
    }
    const r = await b2.borraVersiones(ruta, { todas: true }).catch(() => ({ bytes: 0 }));

    salida.bytes += r?.bytes || bytes;
  };

  for (const l of Object.values(docClips?.listas ?? {})) {
    if (!otro(l.rival) || !(l.clips ?? []).length) continue;
    for (const c of l.clips) {
      await borra(c.ruta ?? rutaDeUrl(c.url), c.bytes);
      await borra(c.bruto?.ruta, c.bruto?.bytes);
    }
    salida.listas.push(`${l.titulo} (${l.clips.length} clips)`);
    l.clips = [];
    l.actualizada = undefined;
    l.retirado = hoy;
  }

  for (const v of Object.values(docClips?.videos ?? {})) {
    if (!otro(v.rival ?? v.equipo) || !v.ruta) continue;
    await borra(v.ruta, v.bytes);
    salida.videos.push(v.titulo);
    Object.assign(v, { url: undefined, ruta: undefined, bytes: undefined, retirado: hoy });
  }

  for (const [id, m] of Object.entries(docMontaje?.listas ?? {})) {
    if (!otro(m.rival)) continue;
    await borra(m.ruta, m.bytes);
    for (const f of Object.values(m.fotos ?? {})) await borra(f);
    salida.montajes.push(m.titulo);
    delete docMontaje.listas[id];
  }

  return salida;
}

/* ---------- a mano ---------- */

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (esPrincipal) {
  const HACER = process.argv.includes("--hacer");
  const fin = (codigo, texto) => {
    console.log(`RESUMEN: ${texto}`);
    process.exitCode = codigo;
    setTimeout(() => process.exit(codigo), 300);
  };

  try {
    const { entorno } = require("./supabase-local.cjs");

    for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

    const { guardaDoc, leeDocs } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "docs-base.mjs")).href);
    const b2 = require("./b2.cjs");
    const { prioridades } = require("./goles-prioridad.cjs");
    const { CLAVE_HUDL_CLIPS } = require("../lib/hudl-clips.ts");
    const { CLAVE_HUDL_MONTAJE } = require("../lib/hudl-montaje.ts");

    const docs = await leeDocs([CLAVE_HUDL_CLIPS, CLAVE_HUDL_MONTAJE, "castilla:calendario"]);
    const { deEquipo, proximos } = prioridades(docs["castilla:calendario"]?.partidos);
    const proximo = proximos[0] ?? null;

    if (!proximo) fin(0, "sin próximo rival en el calendario: no se borra nada");
    else {
      const docClips = docs[CLAVE_HUDL_CLIPS] ?? { listas: {}, videos: {} };
      const docMontaje = docs[CLAVE_HUDL_MONTAJE] ?? { listas: {} };
      const r = await retiraOtrosRivales({ docClips, docMontaje, proximo, deEquipo, b2, hacer: HACER });

      console.log(`Próximo rival: ${proximo}`);
      if (r.listas.length) console.log(`Listas: ${r.listas.join(" · ")}`);
      if (r.videos.length) console.log(`Vídeos sueltos: ${r.videos.join(" · ")}`);
      if (r.montajes.length) console.log(`Montajes: ${r.montajes.join(" · ")}`);

      if (HACER && (r.listas.length || r.videos.length)) await guardaDoc(CLAVE_HUDL_CLIPS, "hudl", { ...docClips, actualizado: new Date().toISOString() });
      if (HACER && r.montajes.length) await guardaDoc(CLAVE_HUDL_MONTAJE, "hudl", { ...docMontaje, actualizado: new Date().toISOString() });

      const mb = Math.round(r.bytes / 1e6);
      const que = `${r.listas.length} listas, ${r.videos.length} vídeos sueltos y ${r.montajes.length} montajes que no son de ${proximo}: ${r.ficheros} ficheros, ${mb} MB`;

      fin(0, HACER ? `borrados de B2 ${que}` : `en seco (con --hacer se borran): ${que}`);
    }
  } catch (e) {
    fin(1, `fallo: ${String(e?.message ?? e).split("\n")[0]}`);
  }
}

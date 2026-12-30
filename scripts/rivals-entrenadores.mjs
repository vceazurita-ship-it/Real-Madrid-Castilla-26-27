/**
 * ENTRENADOR DE CADA RIVAL Y DESDE CUÁNDO (30/12/2026).
 *
 * Para «Cómo juega»: filtrar sus datos a «temporada entera» o «desde el cambio
 * del último entrenador». Revisión semanal (tarea «RMCF Castilla - Entrenadores
 * rivales», lunes) y a mano:
 *
 *   node scripts/rivals-entrenadores.mjs              informe, no guarda
 *   node scripts/rivals-entrenadores.mjs --guardar    guarda rivals:entrenadores
 *   node scripts/rivals-entrenadores.mjs --equipo RIV-05
 *
 * Fuente: el historial de entrenadores de Transfermarkt (su robots.txt lo
 * permite; 3 s entre páginas). Las actas de la RFEF traen el entrenador de cada
 * partido, pero resultados.rfef.es prohíbe la entrada a todos los programas en
 * su robots.txt («Disallow: /»), y ni Opta ni Wyscout, tal como los bajamos,
 * traen el entrenador. Opta sirve de control: cuántos partidos suyos de liga hay
 * desde la fecha del cambio.
 *
 * Un cambio respecto a la semana anterior (otro nombre) se apunta en `cambios`
 * con el día en que se vio, y Cómo juega lo enseña como «nuevo entrenador».
 * Si Transfermarkt no responde para un equipo, se conserva lo que había.
 */
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { leeDoc, guardaDoc } from "./docs-base.mjs";

const require = createRequire(import.meta.url);
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
require(path.join(RAIZ, "scripts", "cargador-ts.cjs"));
const { TM_EQUIPOS, urlEntrenadoresTM, leeEntrenadoresTM } = require(path.join(RAIZ, "lib", "rivals", "transfermarkt.ts"));
const { idsFuera } = require(path.join(RAIZ, "lib", "rivals", "recorte-partidos.ts"));
const { mismoClub } = require(path.join(RAIZ, "lib", "rivals", "mismoClub.ts"));

export const CLAVE = "rivals:entrenadores";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const args = process.argv.slice(2);
const GUARDAR = args.includes("--guardar");
const SOLO = (() => {
  const i = args.indexOf("--equipo");
  return i >= 0 ? args[i + 1] : null;
})();
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const hoy = () => new Date().toISOString().slice(0, 10);
const fmt = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");

async function historial(e, intentos = 2) {
  for (let k = 1; k <= intentos; k++) {
    try {
      const r = await fetch(urlEntrenadoresTM(e), { headers: { "User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9", Accept: "text/html" }, signal: AbortSignal.timeout(45_000) });
      if (!r.ok) throw new Error(`Transfermarkt ${r.status}`);
      const lista = leeEntrenadoresTM(await r.text());
      if (lista.length) return lista;
      throw new Error("tabla vacía");
    } catch (error) {
      if (k === intentos) throw error;
      await espera(8000);
    }
  }
  return [];
}

/*
 * El de ahora, con sus etapas seguidas unidas: un interino que se queda (Junes
 * Barny en el Torremolinos: 09/10 interino, 19/10 en el cargo) llegó el 09/10.
 */
function unido(lista) {
  const i0 = Math.max(0, lista.findIndex((x) => !x.hasta));
  const a = { ...lista[i0] };
  let ppSum = (a.ppp ?? 0) * (a.partidos ?? 0);
  for (let i = i0 + 1; i < lista.length; i++) {
    const b = lista[i];
    if (b.nombre !== a.nombre || !b.hasta || (Date.parse(a.desde) - Date.parse(b.hasta)) / 86_400_000 > 3) break;
    a.desde = b.desde;
    a.interinoAntes = true;
    a.partidos = (a.partidos ?? 0) + (b.partidos ?? 0);
    ppSum += (b.ppp ?? 0) * (b.partidos ?? 0);
  }
  if (a.interinoAntes && a.partidos) a.ppp = Math.round((ppSum / a.partidos) * 100) / 100;
  return a;
}

async function main() {
  const viejo = (await leeDoc(CLAVE)) ?? { equipos: {}, cambios: [] };
  const archivo = await leeDoc("opta:directo:archivo");
  /* El primer partido de liga de la temporada: quien llegó antes estaba desde el principio. */
  const inicio = (archivo?.partidos ?? []).map((p) => String(p.fecha ?? "").slice(0, 10)).filter(Boolean).sort()[0] ?? "2026-08-01";
  const equipos = { ...(viejo.equipos ?? {}) };
  const cambios = [...(viejo.cambios ?? [])];
  const fallos = [];

  for (const [riv, e] of Object.entries(TM_EQUIPOS)) {
    if (SOLO && riv !== SOLO) continue;
    let lista;
    try {
      lista = await historial(e);
    } catch (error) {
      fallos.push(`${e.nombre}: ${error.message}`);
      await espera(3200);
      continue;
    }
    await espera(3200);
    const actual = unido(lista);
    const anterior = lista.find((x) => x.nombre !== actual.nombre) ?? null;
    /* Opta: sus partidos de liga desde que llegó (y los anteriores, que se quitarían). */
    const suyos = (archivo?.partidos ?? []).filter((p) => (p.equipos ?? []).some((n) => mismoClub(n, e.nombre)) && (p.estado == null || /played|full|final|finished/i.test(String(p.estado))));
    const antes = idsFuera(archivo, e.nombre, actual.desde).size;
    const cambioEnTemporada = actual.desde > inicio;
    const ficha = {
      equipo: e.nombre,
      actual: { nombre: actual.nombre, desde: actual.desde, nacimiento: actual.nacimiento, partidos: actual.partidos, ppp: actual.ppp, interinoAntes: !!actual.interinoAntes },
      anterior: anterior ? { nombre: anterior.nombre, desde: anterior.desde, hasta: anterior.hasta, partidos: anterior.partidos, ppp: anterior.ppp } : null,
      cambioEnTemporada,
      opta: { conEl: suyos.length - antes, antes },
      fuente: urlEntrenadoresTM(e),
      revisado: hoy(),
    };
    const previo = equipos[riv]?.actual?.nombre;
    /* Un cambio nuevo, con su búsqueda en X para confirmarlo en las cuentas de los clubs. */
    if (previo && previo !== actual.nombre) cambios.unshift({ riv, equipo: e.nombre, de: previo, a: actual.nombre, desde: actual.desde, visto: hoy(), x: `https://x.com/search?q=${encodeURIComponent(`${e.nombre} ${actual.nombre}`)}&f=live` });
    equipos[riv] = ficha;
    console.log(`${riv} ${e.nombre.padEnd(26)} ${actual.nombre.padEnd(24)} desde ${fmt(actual.desde)}${cambioEnTemporada ? `  · CAMBIO en la temporada (antes ${anterior?.nombre ?? "?"}); Opta: ${ficha.opta.conEl} con él, ${antes} antes` : ""}${previo && previo !== actual.nombre ? "  ← NUEVO desde la última revisión" : ""}`);
  }

  const doc = { actualizado: new Date().toISOString(), inicioTemporada: inicio, equipos, cambios: cambios.slice(0, 40) };
  if (fallos.length) console.log(`Sin respuesta (se conserva lo que había): ${fallos.join(" · ")}`);
  if (GUARDAR) {
    await guardaDoc(CLAVE, "rivals", doc);
    const vuelta = await leeDoc(CLAVE);
    if (vuelta?.actualizado !== doc.actualizado) throw new Error("rivals:entrenadores no se ha guardado (relectura distinta)");
    console.log(`Guardado ${CLAVE}: ${Object.keys(equipos).length} equipos, ${Object.values(equipos).filter((f) => f.cambioEnTemporada).length} con cambio en la temporada.`);
  } else console.log("(informe; --guardar para guardarlo)");
  if (fallos.length && fallos.length === Object.keys(TM_EQUIPOS).length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

/**
 * LA BATERÍA DEL BUSCADOR DEL MENÚ (Ctrl+K), 08/12/2026.
 *
 *   node scripts/buscador-prueba.mjs                 → la batería entera
 *   node scripts/buscador-prueba.mjs "posesión del Zaragoza" "quiniela"
 *
 * Pasa cada pregunta por el intérprete (lib/busqueda/interprete.ts) con el
 * índice (public/data/indice-busqueda.json) y, si pide una cifra, la resuelve
 * con lib/busqueda/respuestas.ts sobre COPIAS LOCALES de los documentos (la
 * plantilla, de su hoja publicada; el resto, de .cache/docs-base y
 * .cache/copias). No escribe en ninguna base.
 *
 * Y comprueba «una sola cifra»: los goleadores de la respuesta son los mismos
 * que pinta «Quién marca sus goles» de /rivals (vistazoDe + baseGoleadores
 * sobre el mismo rivals:informe). Si no, sale con 1.
 */

import fs from "node:fs";
import path from "node:path";
import * as modulo from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

process.emitWarning = () => {};

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/*
| Los .ts de la app importan tipos sin `type` («import { MatchMeta } from
| "./types"»): el quitado de tipos de Node no los distingue. Aquí se pasan por
| el compilador de TypeScript (devDependency), que los quita como en el build.
*/
const ts = (await import("typescript")).default;

modulo.registerHooks({
  load(url, contexto, siguiente) {
    if (url.startsWith("file:") && /\.tsx?$/.test(url)) {
      const fuente = fs.readFileSync(fileURLToPath(url), "utf8");
      const { outputText } = ts.transpileModule(fuente, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }, fileName: fileURLToPath(url) });
      return { format: "module", source: outputText, shortCircuit: true };
    }
    return siguiente(url, contexto);
  },
  resolve(especificador, contexto, siguiente) {
    const spec = especificador.startsWith("@/") ? pathToFileURL(path.join(RAIZ, especificador.slice(2))).href : especificador;
    try {
      return siguiente(spec, contexto);
    } catch (error) {
      for (const ext of [".ts", ".tsx", "/index.ts"]) {
        try {
          return siguiente(spec + ext, contexto);
        } catch {
          /* la siguiente */
        }
      }
      throw error;
    }
  },
});

const importa = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);
const { interpreta } = await importa("lib/busqueda/interprete.ts");
const { resuelve } = await importa("lib/busqueda/respuestas.ts");
const { proximoPartido } = await importa("lib/castilla/calendario.ts");
const { findInforme } = await importa("lib/rivals/informe.ts");
const { vistazoDe, baseGoleadores } = await importa("lib/rivals/vistazo.ts");

/* ------------------------------------------------------------------ */
/*  LAS COPIAS                                                         */
/* ------------------------------------------------------------------ */

const json = (rel) => {
  const f = path.join(RAIZ, rel);
  if (!fs.existsSync(f)) return null;
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  return d?.data ?? d;
};
const base = (clave) => json(path.join(".cache", "docs-base", `${encodeURIComponent(clave)}.json`));
const ultimaCopia = (prefijo) => {
  const dir = path.join(RAIZ, ".cache", "copias");
  if (!fs.existsSync(dir)) return null;
  /* La más reciente (por fecha del fichero). */
  const f = fs
    .readdirSync(dir)
    .filter((n) => n.includes(prefijo) && n.endsWith(".json"))
    .sort((a, b) => fs.statSync(path.join(dir, a)).mtimeMs - fs.statSync(path.join(dir, b)).mtimeMs)
    .pop();
  return f ? json(path.join(".cache", "copias", f)) : null;
};

const indice = json(path.join("public", "data", "indice-busqueda.json"));
const calendario = base("castilla:calendario")?.partidos ?? [];
const informe = base("rivals:informe") ?? ultimaCopia("rivals-informe");
const ratings = ultimaCopia("match_ratings");
const tablas = (() => {
  const meta = base("opta:meta");
  const equipos = base("opta:equipos");
  const partidos = base("opta:partidos");
  return equipos && partidos ? { meta, equipos, partidos } : null;
})();

/* La plantilla, de su hoja publicada (la misma URL que hooks/usePlayers.ts). */
async function plantilla() {
  const fuente = fs.readFileSync(path.join(RAIZ, "hooks", "usePlayers.ts"), "utf8");
  const url = fuente.match(/https:\/\/docs\.google\.com\/[^"]+/)?.[0];
  if (!url) return [];
  try {
    const Papa = (await import("papaparse")).default;
    const texto = await (await fetch(url)).text();
    return Papa.parse(texto, { header: true }).data
      .filter((p) => p.ACTIVO === "TRUE" && p.ID_JUGADOR)
      .map((p) => ({ id: p.ID_JUGADOR, nombre: p.NOMBRE, apodo: p.APODO || p.NOMBRE }));
  } catch {
    return [];
  }
}

const ahora = Date.parse(process.env.AHORA ?? new Date().toISOString());
const sig = proximoPartido(calendario, ahora);
const rivales = Object.values(informe?.porId ?? {}).map((e) => e.nombre);
const ctx = {
  indice,
  rivales,
  proximo: sig ? (rivales.find((r) => r.toLowerCase() === sig.rival.toLowerCase()) ?? sig.rival) : null,
  proximoInfo: sig ? { jornada: sig.jornada, cuando: sig.cuando } : null,
  plantilla: await plantilla(),
  puede: () => true,
};

const fuentes = {
  informe: async () => informe,
  opta: async () => tablas,
  posesionLiga: async () => base("opta:posesion-liga"),
  condicionalIndice: async () => base("condicional:indice"),
  condicionalPartido: async (id) => base(`condicional:partido:${id}`),
  ratings: async () => ratings,
  calendario: async () => calendario,
  ahora: () => ahora,
};

/* ------------------------------------------------------------------ */
/*  LA BATERÍA                                                         */
/* ------------------------------------------------------------------ */

const BATERIA = [
  "posesión del Zaragoza",
  "cómo es la posesión de tal equipo",
  "delantero que más y mejor remata",
  "córners del Castilla",
  "ABP del rival",
  "goles del Jaén en vídeo",
  "GPS de Carvajal",
  "rupturas de Carvajal",
  "quiniela",
  "valoraciones de Aguado",
  "plan de partido",
  "cómo juega el próximo rival",
  "quién marca los goles del Zaragoza",
  "presión tras pérdida",
  "presión del Murcia",
  "xG concedido",
  "cómo fue el último partido",
  "once probable del rival",
  "quién tira los penaltis del Zaragoza",
  "quién saca los córners del Zaragoza",
  "apercibidos del rival",
  "lesionados y sancionados del rival",
  "minutos de Aguado",
  "microciclo de esta semana",
  "comparar Carvajal con Ciria",
  "cómo defiende el Zaragoza a balón parado",
  "porteros que mejor paran",
  "pizarra",
];

const preguntas = process.argv.slice(2).length ? process.argv.slice(2) : BATERIA;
console.log(`Próximo rival: ${ctx.proximo ?? "—"} · ${sig ? `J${sig.jornada}, ${sig.cuando}` : ""} · plantilla: ${ctx.plantilla.length} · índice v${indice?.version}\n`);

for (const q of preguntas) {
  const r = interpreta(q, ctx);
  console.log(`### «${q}»`);
  const cifra = r.pedido ? await resuelve(r.pedido, fuentes) : null;
  const resp = cifra ?? r.respuesta;
  if (resp) console.log(`  RESPUESTA: ${resp.titulo}\n    ${resp.lineas.join("\n    ")}\n    (${resp.fuente}) → ${resp.href}`);
  else if (r.pedido) console.log(`  RESPUESTA: (sin dato en las copias locales: ${r.pedido.tipo})`);
  for (const d of r.irA) console.log(`  IR A: ${d.titulo} — ${d.detalle} → ${d.href}${d.cambiar ? `  [cambiar: «${d.cambiar}»]` : ""}`);
  for (const d of r.enPantallas) console.log(`  EN LAS PANTALLAS: ${d.titulo} — ${d.detalle} → ${d.href}`);
  if (!resp && !r.irA.length && !r.enPantallas.length) console.log("  (nada)");
  console.log("");
}

/* ------------------------------------------------------------------ */
/*  UNA SOLA CIFRA: la respuesta frente al bloque «Quién marca sus goles»  */
/* ------------------------------------------------------------------ */

let fallos = 0;
for (const equipo of rivales) {
  const r = interpreta(`quién marca los goles del ${equipo}`, ctx);
  if (r.pedido?.tipo !== "goleadores") continue;
  const resp = await resuelve(r.pedido, fuentes);
  const vistazo = vistazoDe(findInforme(informe, equipo), null);
  const bloque = vistazo ? [...vistazo.goleadores.map((g, i) => `${i + 1}. ${g.nombre} · ${g.goles} ${g.goles === 1 ? "gol" : "goles"}`), ...(baseGoleadores(vistazo) ? [baseGoleadores(vistazo)] : [])] : [];
  const igual = JSON.stringify(resp?.lineas ?? []) === JSON.stringify(bloque);
  if (!igual) {
    fallos++;
    console.log(`DISTINTO · ${equipo}\n  paleta: ${JSON.stringify(resp?.lineas)}\n  ficha:  ${JSON.stringify(bloque)}`);
  }
}
console.log(fallos ? `\nUna sola cifra: ${fallos} rivales con la respuesta distinta de la ficha.` : `\nUna sola cifra: los goleadores de la paleta y los de «Quién marca sus goles» coinciden en los ${rivales.length} rivales.`);
if (fallos) process.exit(1);

/**
 * EL ÍNDICE DEL BUSCADOR DEL MENÚ (Ctrl+K), 08/12/2026.
 *
 *   node scripts/indice-busqueda.mjs   →  public/data/indice-busqueda.json
 *
 * Petición del analista: «que cualquier sección / subsección o palabra de
 * alguna página sea buscable en el buscador del menú y me lleve a ese punto».
 * La paleta (components/ui/Paleta.tsx) lo baja la primera vez que se abre,
 * no en cada página. Se regenera solo en `npm run build` y en
 * `npm run datos:publicar` (package.json).
 *
 * Qué junta, sin leer ninguna base de datos:
 *
 *   1. Las pantallas del menú (`SECCIONES` de components/ui/sidebar.tsx) con
 *      sus pestañas y claves.
 *   2. Las vistas y áreas de cada pantalla (`?vista=`, `?area=`), sacadas de
 *      su `usePestanaUrl` y de las parejas clave/rótulo del mismo fichero.
 *   3. Los títulos de los bloques tal y como salen en pantalla (h1–h4 y los
 *      `title=` / `titulo=` de los paneles), en la página y en los
 *      componentes que importa; si el panel lleva `oculto("vista")`, con su
 *      vista.
 *   4. La ayuda de cada pantalla (lib/ayuda/paginas.ts), bloque a bloque y
 *      fila a fila: es la mejor fuente de conceptos («qué es», «cómo se
 *      calcula»). Los bloques «Lo nuevo (…)» no: son historia.
 *   5. Equipos y jugadores de los dos grupos de Primera RFEF (Wyscout, Player
 *      Stats de esta temporada, public/data/analisis.json): para reconocer
 *      nombres en la pregunta, los goleadores de cada equipo y unos pocos
 *      rankings por puesto que la paleta contesta sin abrir pantalla.
 *
 * Las palabras (sinónimos, rankings) están en lib/busqueda/vocabulario.ts, las
 * mismas que usa el intérprete de la paleta.
 */

import fs from "node:fs";
import path from "node:path";
import * as modulo from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

/* Node lee .ts sin compilar; los avisos de «tipo de módulo» sobran aquí. */
process.emitWarning = () => {};

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SALIDA = path.join(RAIZ, "public", "data", "indice-busqueda.json");

/*
| Hace falta un Node que lea .ts (22.18 o más; el del club es el 24). Con uno
| más viejo no se rompe el build: se deja el índice que ya había.
*/
const sigue = (motivo) => {
  console.warn(`Índice del buscador: no se regenera (${motivo}); se queda el de antes.`);
  process.exit(0);
};
if (typeof modulo.registerHooks !== "function") sigue(`Node ${process.version} sin registerHooks`);

/* `@/lib/...` y las importaciones sin extensión, como las resuelve Next. */
modulo.registerHooks({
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

let cargados;
try {
  cargados = await Promise.all([importa("lib/ayuda/paginas.ts"), importa("lib/busqueda/vocabulario.ts"), importa("lib/data-analisis/individual.ts")]);
} catch (error) {
  sigue(`no se pudo leer el .ts: ${error?.message ?? error}`);
}
const [{ AYUDAS }, { pliega, canoniza, VACIAS, RANKINGS, MINUTOS_RESPUESTA, MINUTOS_VARA, TITULOS_GENERICOS }, { puestoDe, volumenDelPorcentaje }] = cargados;

const lee = (rel) => fs.readFileSync(path.join(RAIZ, rel), "utf8");

/* ------------------------------------------------------------------ */
/*  1. LAS PANTALLAS DEL MENÚ                                          */
/* ------------------------------------------------------------------ */

function seccionesDelMenu() {
  const fuente = lee("components/ui/sidebar.tsx");
  const desde = fuente.indexOf("export const SECCIONES");
  const hasta = fuente.indexOf("export const AJUSTES");
  let trozo = fuente.slice(fuente.indexOf("[", fuente.indexOf("=", desde)), hasta);
  trozo = trozo.slice(0, trozo.lastIndexOf("]") + 1);
  /* Sin comentarios, sin iconos y sin constantes: queda un literal de datos. */
  trozo = trozo
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/icon:\s*[A-Za-z]\w*/g, "icon: null")
    .replace(/obras:\s*EN_OBRAS/g, 'obras: "obras"');
  return new Function(`return ${trozo}`)();
}

const SECCIONES = seccionesDelMenu();

/** [ruta, título, sección] de cada pantalla. */
const pantallas = [];
const pantallaDe = new Map();

function anadePantalla(ruta, titulo, seccion) {
  const limpia = ruta.split("?")[0].split("#")[0];
  if (!limpia.startsWith("/")) return -1;
  if (pantallaDe.has(limpia)) return pantallaDe.get(limpia);
  pantallas.push([limpia, titulo, seccion]);
  pantallaDe.set(limpia, pantallas.length - 1);
  return pantallas.length - 1;
}

const items = [];
const vistos = new Set();

/**
 * Una fila del índice: [pantalla, consulta, título, ir, bolsa, padre].
 * - consulta: «vista=donde» o «» (sin «?»).
 * - ir: el texto que se busca en la pantalla; «» = el título; «-» = nada.
 * - bolsa: palabras de más (canónicas, sin las del título).
 * - padre: el bloque al que pertenece una fila de la ayuda (o -1).
 */
/* Lo que no es un bloque: avisos de error o de vacío y restos de expresiones. */
const NO_ES_BLOQUE = /^(no se ha podido|no ha llegado|no hay |no se puede|no se encuentra|sin |todav[ií]a no|a[uú]n no|est[aá] tardando|nada |falta alguna|ninguna? |cargando|error|busca |selecciona|elige |pulsa |toca )/i;

/** El título limpio (sin fechas ni restos de código), o «» si no sirve de bloque. */
function limpiaTitulo(titulo) {
  const t = String(titulo ?? "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s*\([^)]*\d{1,2}\/\d{1,2}\/\d{4}[^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s:·,.]+|[\s:·,.]+$/g, "")
    .trim();
  if ((t.match(/[a-záéíóúñ]/gi) ?? []).length < 3 || /[{}<>$`]/.test(t) || NO_ES_BLOQUE.test(t) || t.length > 90) return "";
  /* «de :», «y qué hacemos»: trozos de una frase con una cifra en medio. */
  if (/^(de|y|o|a|en|con|del|el|la|los|las)\s/i.test(t) && t.split(" ").length <= 3) return "";
  /* «Once contra el {rival}»: el título se queda colgando sin su variable. */
  if (/\s(el|la|los|las|de|del|contra|a|al|en|y|con|frente)$/i.test(t)) return "";
  /* «P84 ajustado…», «3 de 5»: una cifra suelta no es un bloque (08/12/2026, jueces). */
  if (/^(p\d|\d)/i.test(t)) return "";
  return t;
}

/** Un rótulo de relleno o de metodología («Más claro», «Cómo se mide»): no es un bloque que buscar. */
const esGenerico = (t) => TITULOS_GENERICOS.has(pliega(t));

function anade(p, consulta, titulo, ir, extra, padre = -1) {
  const t = limpiaTitulo(titulo);
  if (p < 0 || !t) return -1;
  /* Las pantallas y sus pestañas (ir «-») sí, aunque se llamen «Resumen»: son sitios. */
  if (ir !== "-" && esGenerico(t)) return -1;
  const clave = `${p}|${consulta}|${pliega(t)}|${padre}`;
  if (vistos.has(clave)) return -1;
  vistos.add(clave);
  const delTitulo = new Set(canoniza(t).split(" "));
  const bolsa = [...new Set(canoniza(extra ?? "").split(" "))].filter((w) => w.length >= 3 && !VACIAS.has(w) && !delTitulo.has(w) && !/^\d+$/.test(w)).slice(0, 40).join(" ");
  const irFinal = ir === undefined || ir === null ? "" : ir === t ? "" : ir;
  items.push([p, consulta, t, irFinal, bolsa, padre]);
  return items.length - 1;
}

for (const seccion of SECCIONES) {
  for (const entrada of seccion.entradas) {
    if (entrada.obras) continue;
    const lista = entrada.pestanas?.length ? entrada.pestanas.map((p) => ({ href: p.href, titulo: p.titulo, claves: [entrada.label, p.label, ...(p.claves ?? []), ...(entrada.claves ?? [])] })) : [{ href: entrada.href, titulo: entrada.label, claves: entrada.claves ?? [] }];
    for (const una of lista) {
      const [ruta, consulta = ""] = una.href.split("?");
      const p = anadePantalla(ruta, una.titulo, seccion.titulo);
      /* La pantalla en sí, con su nombre de antes y sus claves. */
      anade(p, consulta, una.titulo, "-", una.claves.join(" "));
    }
  }
}

/* Las pantallas con ayuda y fuera del menú (/data-analisis/once…): la paleta
   sólo las enseña si cuelgan de una pantalla que el usuario ve en el menú. */
for (const a of AYUDAS) anadePantalla(a.ruta, a.titulo, "");

/* ------------------------------------------------------------------ */
/*  2 y 3. VISTAS Y TÍTULOS DEL CÓDIGO                                 */
/* ------------------------------------------------------------------ */

const paginas = [];
(function recorre(dir) {
  for (const e of fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === "api" || e.name.startsWith("(") || e.name.startsWith("_")) continue;
    const sub = path.join(dir, e.name);
    if (fs.existsSync(path.join(RAIZ, sub, "page.tsx"))) paginas.push({ ruta: "/" + sub.split(path.sep).slice(1).join("/"), fichero: path.join(sub, "page.tsx") });
    recorre(sub);
  }
})("app");
paginas.push({ ruta: "/", fichero: path.join("app", "page.tsx") });

const resuelve = (desde, spec) => {
  let base;
  if (spec.startsWith("@/")) base = path.join(RAIZ, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(path.join(RAIZ, desde)), spec);
  else return null;
  for (const ext of ["", ".tsx", ".ts", "/index.tsx", "/index.ts"]) {
    const f = base + ext;
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return path.relative(RAIZ, f);
  }
  return null;
};

const importsDe = new Map();
const importsDeFichero = (rel) => {
  if (importsDe.has(rel)) return importsDe.get(rel);
  const texto = lee(rel);
  const out = [];
  for (const m of texto.matchAll(/^import\s[^;]*?from\s+["']([^"']+)["']/gm)) {
    if (/^import\s+type\s/.test(m[0])) continue;
    const f = resuelve(rel, m[1]);
    if (f && /\.(tsx|ts)$/.test(f) && (f.startsWith(`components${path.sep}`) || f.startsWith(`app${path.sep}`)) && !f.startsWith(path.join("components", "ui") + path.sep)) out.push(f);
  }
  importsDe.set(rel, out);
  return out;
};

/* Los ficheros de cada pantalla: la página y lo que importa (dos saltos). */
const ficherosDe = new Map();
for (const pg of paginas) {
  const set = new Set([pg.fichero]);
  let frente = [pg.fichero];
  for (let salto = 0; salto < 2; salto++) {
    const nuevo = [];
    for (const f of frente)
      for (const g of importsDeFichero(f)) {
        if (set.has(g)) continue;
        set.add(g);
        nuevo.push(g);
      }
    frente = nuevo;
  }
  ficherosDe.set(pg.ruta, set);
}
/* Un componente que usan muchas pantallas (marcos, cabeceras) no es de ninguna. */
const usos = new Map();
for (const set of ficherosDe.values()) for (const f of set) usos.set(f, (usos.get(f) ?? 0) + 1);

const SIN_TITULO = new Set(["Link", "Image", "Button", "Tooltip", "Tecla", "Icon", "TituloPestana", "SelloFuente", "ChipP", "Escudo"]);

const textoPlano = (s) =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\{[^{}]*\}/g, " ")
    .replace(/&nbsp;|&middot;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function vistasDelFichero(texto) {
  const params = [];
  for (const m of texto.matchAll(/usePestanaUrl(?:<[^>]*>)?\(\s*"(\w+)"\s*,\s*(\[[^\]]*\]|[A-Za-z_]\w*)/g)) {
    let claves = null;
    if (m[2].startsWith("[")) claves = [...m[2].matchAll(/"([\w-]+)"/g)].map((x) => x[1]);
    else {
      const def = texto.match(new RegExp(`const ${m[2]}\\s*=\\s*\\[([^\\]]*)\\]`));
      if (def) claves = [...def[1].matchAll(/"([\w-]+)"/g)].map((x) => x[1]);
    }
    params.push({ param: m[1], claves });
  }
  if (!params.length) return [];
  /* Sólo «vista», «área» o «pestaña»: el resto (casa/fuera, el partido elegido…) no son secciones. */
  const PREFERIDOS = ["vista", "area", "pestana"];
  const utiles = params.filter((p) => PREFERIDOS.includes(p.param)).sort((x, y) => PREFERIDOS.indexOf(x.param) - PREFERIDOS.indexOf(y.param));
  const out = [];
  for (const m of texto.matchAll(/(clave|key|area):\s*"([\w-]+)",\s*label:\s*"([^"]+)"(?:,[^}\n]{0,160}?pregunta:\s*"([^"]+)")?/g)) {
    /* Con las claves sin leer (`AREAS.map(...)`), sólo `key:` y `area:`: los `clave:` son los grupos del menú de la pantalla. */
    const donde = utiles.find((p) => p.claves?.includes(m[2])) ?? (m[1] !== "clave" ? utiles.find((p) => !p.claves) : undefined);
    if (!donde) continue;
    out.push({ param: donde.param, clave: m[2], label: m[3], pregunta: m[4] ?? "" });
  }
  return out;
}

function titulosDelFichero(texto) {
  const out = [];
  for (const m of texto.matchAll(/<h([1-4])\b[^>]*>([\s\S]{1,240}?)<\/h\1>/g)) {
    const t = limpiaTitulo(textoPlano(m[2]));
    if (t) out.push({ titulo: t, vista: null });
  }
  for (const m of texto.matchAll(/<([A-Z]\w*)\b([^<>]{0,500}?)\b(?:title|titulo)=(?:"([^"]{3,90})"|\{"([^"]{3,90})"\})/g)) {
    if (SIN_TITULO.has(m[1])) continue;
    const vista = m[2].match(/oculto\("(\w+)"\)/)?.[1] ?? null;
    const t = limpiaTitulo(m[3] ?? m[4]);
    if (t) out.push({ titulo: t, vista });
  }
  return out;
}

const titulosPorRuta = new Map();
/** Las vistas de cada pantalla: [rótulo plegado, consulta]. */
const vistasPorRuta = new Map();
for (const pg of paginas) {
  const p = anadePantalla(pg.ruta, pantallas[pantallaDe.get(pg.ruta)]?.[1] ?? pg.ruta, "");
  const titulos = [];
  for (const f of ficherosDe.get(pg.ruta)) {
    if (f !== pg.fichero && (usos.get(f) ?? 0) > 4) continue;
    const texto = lee(f);
    for (const v of vistasDelFichero(texto)) {
      anade(p, `${v.param}=${v.clave}`, v.label, "-", v.pregunta);
      if (!vistasPorRuta.has(pg.ruta)) vistasPorRuta.set(pg.ruta, []);
      vistasPorRuta.get(pg.ruta).push([pliega(v.label), `${v.param}=${v.clave}`]);
    }
    for (const t of titulosDelFichero(texto)) titulos.push(t);
  }
  titulosPorRuta.set(pg.ruta, titulos);
  /* Un panel que se llama como una pestaña («Posesión por zona» y el área «Posesión por zonas») va con ella. */
  const deVista = (t) => {
    const tt = pliega(t);
    return tt.length >= 6 ? (vistasPorRuta.get(pg.ruta) ?? []).find(([l]) => l.length >= 6 && (l === tt || l.startsWith(tt) || tt.startsWith(l)))?.[1] : undefined;
  };
  for (const t of titulos) anade(p, t.vista ? `vista=${t.vista}` : (deVista(t.titulo) ?? ""), t.titulo, "", "");
}

/* ------------------------------------------------------------------ */
/*  4. LA AYUDA                                                        */
/* ------------------------------------------------------------------ */

const palabrasDe = (s) => String(s ?? "").replace(/\([^)]*\)/g, " ");

for (const a of AYUDAS) {
  const p = anadePantalla(a.ruta, a.titulo, "");
  const titulos = titulosPorRuta.get(a.ruta) ?? [];
  const enPantalla = (texto) => {
    const t = pliega(texto);
    if (t.length < 3) return null;
    return titulos.find((x) => pliega(x.titulo) === t) ?? titulos.find((x) => pliega(x.titulo).startsWith(t) || t.startsWith(pliega(x.titulo))) ?? null;
  };
  anade(p, "", a.titulo, "-", `${a.resumen}`);
  for (const b of a.bloques) {
    if (/^lo nuevo/i.test(b.titulo.trim()) || (/^(revisi[oó]n|repaso|enlaces de las ideas)/i.test(b.titulo.trim()) && /\d{4}\)/.test(b.titulo))) continue;
    /* La metodología («De dónde sale cada dato», «Cómo se calcula») no responde a preguntas de dato. */
    if (esGenerico(limpiaTitulo(b.titulo)) || /^(c[oó]mo se (calcula|mide|lee)|de d[oó]nde sale)/i.test(b.titulo.trim())) continue;
    const casa = enPantalla(b.titulo) ?? b.filas.map((f) => enPantalla(f.que)).find(Boolean) ?? null;
    /* La vista o el área del bloque: la del panel que casa o, si no, la pestaña que se llama como él («Posesión por zona» → ?area=posesion). */
    const tb = pliega(b.titulo);
    const deVista = tb.length >= 6 ? (vistasPorRuta.get(a.ruta) ?? []).find(([l]) => l.length >= 6 && (l === tb || l.startsWith(tb) || tb.startsWith(l)))?.[1] : undefined;
    const consulta = casa?.vista ? `vista=${casa.vista}` : (deVista ?? "");
    const bolsa = b.filas.map((f) => `${f.que} ${palabrasDe(f.es)}`).join(" ");
    const padre = anade(p, consulta, b.titulo, casa ? casa.titulo : "", bolsa);
    if (padre < 0) continue;
    for (const f of b.filas) {
      const suya = enPantalla(f.que);
      /* Sin panel propio, se busca su propio texto en la pantalla y, si no está, el del bloque (lo pone el intérprete). */
      anade(p, suya?.vista ? `vista=${suya.vista}` : consulta, f.que, suya ? suya.titulo : "", "", padre);
    }
  }
}

/* ------------------------------------------------------------------ */
/*  5. EQUIPOS, JUGADORES Y RANKINGS (Wyscout, esta temporada)         */
/* ------------------------------------------------------------------ */

const equipos = [];
const jugadores = [];
const rankings = {};
/** Hasta qué día llega Wyscout (el último partido de esta temporada en la descarga). */
let wyHasta = "";

/* «MArtin Krug» (así viene de Wyscout): mayúsculas de más dentro de una palabra. */
const arreglaNombre = (n) =>
  String(n ?? "")
    .split(" ")
    .map((w) => (/^\p{Lu}{2,}\p{Ll}/u.test(w) ? w[0] + w.slice(1).toLowerCase() : w))
    .join(" ");

const analisisRuta = path.join(RAIZ, "public", "data", "analisis.json");
if (fs.existsSync(analisisRuta)) {
  const a = JSON.parse(fs.readFileSync(analisisRuta, "utf8"));
  const cols = a.columnasJugador ?? [];
  const filas = (a.jugadores ?? [])
    .filter((j) => j.temporada === "actual")
    .map((j) => ({ ...j, datos: Array.isArray(j.v) ? Object.fromEntries(cols.map((c, i) => [c, j.v[i]])) : (j.datos ?? {}) }));

  /* Los dos grupos: equipos que se han enfrentado esta temporada en Primera RFEF. */
  const padreDe = new Map();
  const raiz = (x) => {
    while (padreDe.get(x) !== x) x = padreDe.get(x);
    return x;
  };
  const une = (x, y) => {
    for (const z of [x, y]) if (!padreDe.has(z)) padreDe.set(z, z);
    padreDe.set(raiz(x), raiz(y));
  };
  const nombres = [...new Set(filas.map((j) => j.equipo))];
  for (const n of nombres) une(n, n);
  for (const pt of a.partidos ?? []) {
    if (!/Primera Division RFEF/i.test(pt.competicion ?? "") || String(pt.fecha ?? "") < "2026-07-01") continue;
    if (padreDe.has(pt.equipo) && padreDe.has(pt.rival)) une(pt.equipo, pt.rival);
  }
  const nuestro = nombres.find((n) => /castilla/i.test(n));
  for (const pt of a.partidos ?? []) if (/Primera Division RFEF/i.test(pt.competicion ?? "") && String(pt.fecha ?? "") > wyHasta) wyHasta = String(pt.fecha ?? "");
  const grupoDe = (n) => (nuestro && raiz(n) === raiz(nuestro) ? 0 : 1);

  const idxEquipo = new Map();
  for (const n of nombres.sort((x, y) => x.localeCompare(y, "es"))) {
    const goleadores = filas
      .filter((j) => j.equipo === n && Number(j.datos.Goles) > 0)
      .sort((x, y) => Number(y.datos.Goles) - Number(x.datos.Goles) || y.minutos - x.minutos)
      .slice(0, 4)
      .map((j) => [arreglaNombre(j.jugador), Number(j.datos.Goles)]);
    idxEquipo.set(n, equipos.length);
    equipos.push([n, grupoDe(n), goleadores]);
  }

  for (const j of filas) {
    if (!j.posicion || !(j.minutos > 0)) continue;
    j.puesto = puestoDe(String(j.posicion));
    jugadores.push([arreglaNombre(j.jugador), idxEquipo.get(j.equipo), j.puesto, Math.round(j.minutos)]);
  }

  /* Rankings: la misma cuenta que /scout-liga con `?orden=` (lib/scout-liga). */
  const valor = (j, c) => {
    if (j.minutos < MINUTOS_VARA) return null;
    if (!volumenDelPorcentaje(j, c).fiable) return null;
    const v = j.datos[c];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  const percentil = (v, xs) => {
    if (v == null || !xs.length) return null;
    const menores = xs.filter((x) => x < v).length;
    const iguales = xs.filter((x) => x === v).length;
    return Math.round(((menores + iguales / 2) / xs.length) * 100);
  };
  const conPuesto = filas.filter((j) => j.puesto);
  const vara = new Map();
  for (const r of RANKINGS)
    for (const c of r.columnas)
      for (const j of conPuesto) {
        const v = valor(j, c);
        if (v == null) continue;
        const k = `${j.puesto}|${c}`;
        if (!vara.has(k)) vara.set(k, []);
        vara.get(k).push(v);
      }
  const redondea = (v) => (v == null ? null : Math.round(v * 100) / 100);

  for (const puesto of ["todos", "POR", "CEN", "LAT", "MED", "BAN", "DEL"]) {
    for (const r of RANKINGS) {
      const candidatos = conPuesto
        .filter((j) => (puesto === "todos" ? true : j.puesto === puesto) && j.minutos >= MINUTOS_RESPUESTA)
        .map((j) => {
          const vs = r.columnas.map((c) => valor(j, c));
          if (vs[0] == null) return null;
          const nota =
            r.columnas.length === 1
              ? vs[0]
              : (() => {
                  const ps = r.columnas.map((c, i) => percentil(vs[i], vara.get(`${j.puesto}|${c}`) ?? [])).filter((x) => x != null);
                  return ps.length === r.columnas.length ? ps.reduce((s, x) => s + x, 0) / ps.length : null;
                })();
          return nota == null ? null : { j, vs, nota };
        })
        .filter(Boolean);
      if (candidatos.length < 3) continue;
      /* «tendencia» (como el Buscador): menos de la mitad de los minutos del que más lleva entre los comparados. */
      const tope = Math.max(...candidatos.map((x) => x.j.minutos));
      const fila = (x) => [arreglaNombre(x.j.jugador), idxEquipo.get(x.j.equipo), Math.round(x.j.minutos), x.j.minutos * 2 < tope ? 1 : 0, ...x.vs.map(redondea)];
      const desc = [...candidatos].sort((x, y) => y.nota - x.nota || y.vs[0] - x.vs[0]);
      /* n: contra cuántos se ordena (los de ese puesto con 450′ o más). */
      rankings[`${puesto}|${r.clave}`] = { n: candidatos.length, filas: desc.slice(0, 5).map(fila) };
      rankings[`${puesto}|${r.clave}|menos`] = { n: candidatos.length, filas: [...desc].reverse().slice(0, 3).map(fila) };
    }
  }
}

/* ------------------------------------------------------------------ */
/*  A DISCO                                                            */
/* ------------------------------------------------------------------ */

const indice = { version: 2, generado: new Date().toISOString(), wyHasta, pantallas, items, equipos, jugadores, rankings };
const texto = JSON.stringify(indice);
fs.writeFileSync(SALIDA, texto);
console.log(
  `Índice del buscador: ${pantallas.length} pantallas, ${items.length} filas, ${equipos.length} equipos, ${jugadores.length} jugadores, ${Object.keys(rankings).length} rankings · ${(texto.length / 1024).toFixed(0)} KB → ${path.relative(RAIZ, SALIDA)}`,
);

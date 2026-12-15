/*
| VISTA SENCILLA DE CUALQUIER GRÁFICO (15/12/2026, el analista: «que cualquier
| visualización que tengamos por toda la app pueda verse como un gráfico de
| barras o de dispersión muy muy sencillo, para presentar a jugadores, y que
| se pueda exportar como imagen HD»).
|
| Los gráficos no se tocan uno a uno: de la tarjeta se sacan los datos por
| este orden, y vale el primero que dé al menos dos filas:
| 1. Declarados: un elemento con `data-grafico-datos` (JSON con `filas` y, si
|    tiene dos cifras por fila, `x`/`y`). Lo ponen los gráficos compartidos
|    (ResponsiveConVistas, MapaDosEjes) y cualquiera que se quiera afinar.
| 2. Una tabla: la primera columna de texto y sus columnas de cifras.
| 3. Los rótulos: un texto y una cifra en la misma línea (barras horizontales,
|    listas) o en la misma columna (barras verticales).
| 4. Los puntos de una dispersión con nombre (<title>), con sus ejes leídos de
|    las marcas numéricas del propio gráfico. Sin marcas, no se inventa nada.
| 5. (15/12/2026, el analista: «resuelve en todos los que pasa esto») Los
|    datos que RECIBE el componente que pinta el gráfico: se sube por el árbol
|    de React desde el <svg> o <canvas> y se toma la lista de objetos con un
|    nombre y cifras (o de pares nombre-cifra) más próxima. Son las mismas
|    cifras que dibuja: no se lee nada de la imagen.
| Si nada sale, se dice: no hay datos que leer, y no se dibuja nada falso.
*/

export type FilaSencilla = { nombre: string; valores: number[] };
export type DatosSencillos = {
  titulo: string;
  /** El nombre de cada cifra (columna). */
  columnas: string[];
  filas: FilaSencilla[];
  /** De dónde salieron: se dice al pie de la imagen. */
  origen: "declarados" | "tabla" | "rotulos" | "puntos" | "componente";
};

/** Lo que declara un gráfico en `data-grafico-datos`. */
export type DeclaracionGrafico = {
  titulo?: string;
  columnas?: string[];
  filas: { nombre: string; valores: number[] }[];
};

/** «12,5», «1.234», «-3 %», «+0,8», «45'»: la cifra; si no es una cifra suelta, null. */
export function cifra(texto: string): number | null {
  const t = texto.replace(/−/g, "-").replace(/\s+/g, " ").trim();
  const m = /^([+-]?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(?:\.(\d+))?\s*(%|º|°|'|′|m|km|s|pts?|x|×)?$/i.exec(t);
  if (!m) return null;
  const entero = m[2].replace(/\./g, "");
  const dec = m[3] ?? m[4] ?? "";
  const v = Number(`${m[1] === "-" ? "-" : ""}${entero}${dec ? `.${dec}` : ""}`);
  return Number.isFinite(v) ? v : null;
}

const limpio = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const esEtiqueta = (s: string) => s.length >= 2 && s.length <= 42 && /\p{L}/u.test(s) && cifra(s) == null;

function tituloDe(zona: HTMLElement) {
  const h = zona.querySelector("h1, h2, h3, h4, [data-titulo]");
  if (limpio(h?.textContent)) return limpio(h?.textContent);
  /* Sin título dentro: el de la sección que la contiene (hasta tres niveles arriba). */
  let n: HTMLElement | null = zona;
  for (let i = 0; i < 3 && n?.parentElement; i++) {
    n = n.parentElement;
    const t = n.querySelector(":scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > header h2, :scope > header h3, :scope > div > h2, :scope > div > h3");
    if (limpio(t?.textContent)) return limpio(t?.textContent);
  }
  const svg = zona.querySelector("svg[aria-label]");
  return limpio(svg?.getAttribute("aria-label")) || limpio(zona.getAttribute("aria-label")) || "Gráfico";
}

type Punto = { x: number; y: number } | null;
/** De varios, el que está bajo el ratón (o el más cercano a él); sin punto, el primero. */
function elMasCercano<T extends Element>(els: T[], punto: Punto): T | undefined {
  if (!punto || els.length < 2) return els[0];
  const dist = (e: Element) => {
    const r = e.getBoundingClientRect();
    const dx = Math.max(r.left - punto.x, 0, punto.x - r.right);
    const dy = Math.max(r.top - punto.y, 0, punto.y - r.bottom);
    return dx * dx + dy * dy;
  };
  return [...els].sort((a, b) => dist(a) - dist(b))[0];
}

function declarados(zona: HTMLElement, punto: Punto): DatosSencillos | null {
  const el = zona.matches("[data-grafico-datos]") ? zona : elMasCercano(Array.from(zona.querySelectorAll<HTMLElement>("[data-grafico-datos]")), punto);
  if (!el) return null;
  try {
    const d = JSON.parse(el.dataset.graficoDatos ?? "") as DeclaracionGrafico;
    /* Una fila sin alguna de sus cifras (null en el JSON) no se dibuja: nada de ceros inventados. */
    const filas = (d.filas ?? []).filter((f) => f && typeof f.nombre === "string" && Array.isArray(f.valores) && f.valores.length > 0 && f.valores.every((v) => typeof v === "number" && Number.isFinite(v)));
    if (filas.length < 2) return null;
    const n = Math.max(...filas.map((f) => f.valores.length));
    return { titulo: d.titulo || tituloDe(zona), columnas: d.columnas?.length ? d.columnas.slice(0, n) : Array.from({ length: n }, (_, i) => (n === 1 ? "Valor" : `Cifra ${i + 1}`)), filas, origen: "declarados" };
  } catch {
    return null;
  }
}

function deTabla(zona: HTMLElement, punto: Punto): DatosSencillos | null {
  const tabla = elMasCercano(Array.from(zona.querySelectorAll("table")), punto);
  if (!tabla) return null;
  const cab = Array.from(tabla.querySelectorAll("thead th, thead td")).map((c) => limpio(c.textContent));
  const filasHtml = Array.from(tabla.querySelectorAll("tbody tr"));
  const celdas = filasHtml.map((tr) => Array.from(tr.querySelectorAll("th, td")).map((c) => limpio(c.textContent)));
  if (celdas.length < 2) return null;
  const ancho = Math.max(...celdas.map((c) => c.length));
  const colTexto = Array.from({ length: ancho }, (_, i) => i).find((i) => celdas.filter((c) => c[i] && esEtiqueta(c[i])).length >= celdas.length * 0.6);
  if (colTexto == null) return null;
  const numericas = Array.from({ length: ancho }, (_, i) => i).filter((i) => i !== colTexto && celdas.filter((c) => c[i] != null && cifra(c[i]) != null).length >= celdas.length * 0.7);
  if (!numericas.length) return null;
  const filas = celdas
    .map((c) => ({ nombre: c[colTexto], valores: numericas.map((i) => cifra(c[i] ?? "") ?? NaN) }))
    .filter((f) => f.nombre && f.valores.every(Number.isFinite));
  if (filas.length < 2) return null;
  return { titulo: tituloDe(zona), columnas: numericas.map((i, k) => cab[i] || `Cifra ${k + 1}`), filas, origen: "tabla" };
}

type Trozo = { texto: string; x: number; y: number; w: number; h: number };

/** Los textos visibles de la tarjeta, cada uno con su caja (los del SVG y los de HTML sin hijos). */
function trozos(zona: Element, soloSvg = false): Trozo[] {
  const out: Trozo[] = [];
  const mira = (el: Element) => {
    if (el.closest("[data-export-hide], button, select, input, label, nav")) return;
    const texto = limpio(el.textContent);
    if (!texto || texto.length > 60) return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    out.push({ texto, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height });
  };
  zona.querySelectorAll("svg text").forEach((t) => {
    if (t.querySelector("tspan")) t.querySelectorAll("tspan").forEach(mira);
    else mira(t);
  });
  if (zona instanceof SVGElement || soloSvg) return out;
  zona.querySelectorAll("span, p, div, td, th, li, dt, dd, b, strong").forEach((el) => {
    if (el.children.length || out.length > 1500) return;
    mira(el);
  });
  return out;
}

/* Si la tarjeta lleva varios gráficos, cada uno por separado (no se mezclan sus cifras); si no sale de ninguno, la tarjeta entera. */
function deRotulos(zona: HTMLElement, punto: Punto): DatosSencillos | null {
  const svgs = Array.from(zona.querySelectorAll("svg")).filter((s) => !(s as SVGElement & { ownerSVGElement: SVGSVGElement | null }).ownerSVGElement && s.getBoundingClientRect().width >= 200);
  /* Primero el gráfico bajo el ratón; si no da cifras, el que más dé. */
  const debajo = elMasCercano(svgs, punto);
  if (debajo && punto) {
    const d = rotulosDe(zona, trozos(debajo, true));
    if (d) return d;
  }
  let mejor: DatosSencillos | null = null;
  for (const svg of svgs) {
    const d = rotulosDe(zona, trozos(svg, true));
    if (d && (!mejor || d.filas.length > mejor.filas.length)) mejor = d;
  }
  /* La tarjeta entera sólo si no lleva gráficos (listas de barras en HTML): con varios, mezclaría cifras de unos y otros. */
  return mejor ?? (svgs.length ? null : rotulosDe(zona, trozos(zona)));
}

function rotulosDe(zona: HTMLElement, ts: Trozo[]): DatosSencillos | null {
  const etiquetas = ts.filter((t) => esEtiqueta(t.texto));
  const cifras = ts.filter((t) => cifra(t.texto) != null);
  if (etiquetas.length < 2 || cifras.length < 2) return null;
  const empareja = (modo: "fila" | "columna") => {
    const usadas = new Set<Trozo>();
    const filas: FilaSencilla[] = [];
    for (const e of etiquetas) {
      let mejor: Trozo | null = null;
      let dist = Infinity;
      for (const c of cifras) {
        if (usadas.has(c)) continue;
        const d =
          modo === "fila"
            ? Math.abs(c.y - e.y) < Math.max(e.h, c.h) * 0.6 && c.x > e.x
              ? c.x - e.x
              : Infinity
            : Math.abs(c.x - e.x) < Math.max(e.w, c.w) * 0.6 && c.y < e.y
              ? e.y - c.y
              : Infinity;
        if (d < dist) {
          dist = d;
          mejor = c;
        }
      }
      if (mejor) {
        usadas.add(mejor);
        filas.push({ nombre: e.texto, valores: [cifra(mejor.texto)!] });
      }
    }
    /* Un mismo nombre dos veces (leyenda y eje): el primero. */
    const vistos = new Set<string>();
    return filas.filter((f) => (vistos.has(f.nombre) ? false : (vistos.add(f.nombre), true)));
  };
  const porFila = empareja("fila");
  const porColumna = empareja("columna");
  const filas = porFila.length >= porColumna.length ? porFila : porColumna;
  if (filas.length < 2) return null;
  return { titulo: tituloDe(zona), columnas: ["Valor"], filas, origen: "rotulos" };
}

/** Recta que pasa por las marcas del eje (pantalla → valor). Hacen falta dos marcas distintas. */
function ajusteEje(marcas: { p: number; v: number }[]) {
  if (marcas.length < 2) return null;
  const n = marcas.length;
  const mp = marcas.reduce((a, m) => a + m.p, 0) / n;
  const mv = marcas.reduce((a, m) => a + m.v, 0) / n;
  const sxx = marcas.reduce((a, m) => a + (m.p - mp) ** 2, 0);
  if (sxx < 1) return null;
  const b = marcas.reduce((a, m) => a + (m.p - mp) * (m.v - mv), 0) / sxx;
  return (p: number) => mv + b * (p - mp);
}

function dePuntos(zona: HTMLElement, punto: Punto): DatosSencillos | null {
  const svg = elMasCercano(Array.from(zona.querySelectorAll("svg")).filter((s) => s.getBoundingClientRect().width >= 220), punto);
  if (!svg) return null;
  const puntos: { nombre: string; x: number; y: number }[] = [];
  svg.querySelectorAll("circle").forEach((c) => {
    const g = c.closest("g") ?? c;
    const nombre = limpio(g.querySelector("title")?.textContent ?? c.getAttribute("aria-label")).split(/[·\n(:]/)[0]?.trim() ?? "";
    if (!esEtiqueta(nombre)) return;
    const r = c.getBoundingClientRect();
    if (r.width < 3) return;
    puntos.push({ nombre, x: r.left + r.width / 2, y: r.top + r.height / 2 });
  });
  const unicos = [...new Map(puntos.map((p) => [p.nombre, p])).values()];
  if (unicos.length < 3) return null;
  /* Las marcas: cifras alineadas abajo (eje X) y a la izquierda (eje Y). */
  const cifras = trozos(zona).filter((t) => cifra(t.texto) != null && !t.texto.includes("%"));
  const grupos = (clave: "x" | "y") => {
    const m = new Map<number, Trozo[]>();
    for (const c of cifras) {
      const k = Math.round(c[clave === "x" ? "y" : "x"] / 6);
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return [...m.values()].filter((g) => g.length >= 3).sort((a, b) => b.length - a.length)[0] ?? [];
  };
  const fx = ajusteEje(grupos("x").map((c) => ({ p: c.x, v: cifra(c.texto)! })));
  const fy = ajusteEje(grupos("y").map((c) => ({ p: c.y, v: cifra(c.texto)! })));
  if (!fx || !fy) return null;
  const ejes = (svg.getAttribute("aria-label") ?? "").split(/ frente a /i);
  return {
    titulo: tituloDe(zona),
    columnas: ejes.length === 2 ? [ejes[1].trim(), ejes[0].trim()] : ["Eje horizontal", "Eje vertical"],
    filas: unicos.map((p) => ({ nombre: p.nombre, valores: [Math.round(fx(p.x) * 10) / 10, Math.round(fy(p.y) * 10) / 10] })),
    origen: "puntos",
  };
}

/* ---------- 5. Los datos que recibe el componente (React) ---------- */

/** Campos que no son ni el nombre ni una cifra que enseñar. */
const NO_CIFRA = /^(id|key|clave|k|i|idx|index|indice|orden|order|color|colour|fill|stroke|x\d?|y\d?|cx|cy|r|w|h|width|height|ancho|alto|top|left|lat|lng|lon|ts|t|fecha|date|time|hora|dorsal|teamid|playerid|partido|jornada|temporada|parte|segundo|minuto)$/i;
const CAMPO_NOMBRE = ["nombre", "name", "label", "etiqueta", "equipo", "jugador", "titulo", "title", "corto", "texto", "categoria", "tipo", "que", "metrica", "zona", "rival"];

const bonito = (k: string) => {
  const t = k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Una lista de filas con nombre y cifras, sacada de un valor cualquiera (o null). */
function filasDe(valor: unknown): { columnas: string[]; filas: FilaSencilla[] } | null {
  if (!Array.isArray(valor) || valor.length < 2 || valor.length > 200) return null;
  /* Pares [nombre, cifra]. */
  if (valor.every((v) => Array.isArray(v) && typeof v[0] === "string" && typeof v[1] === "number")) {
    const filas = (valor as [string, number][]).filter((v) => Number.isFinite(v[1])).map((v) => ({ nombre: v[0], valores: [v[1]] }));
    return filas.length >= 2 ? { columnas: ["Valor"], filas } : null;
  }
  const objs = valor.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v));
  if (objs.length < Math.max(2, valor.length * 0.8)) return null;
  const claves = Object.keys(objs[0]);
  const nombreK = CAMPO_NOMBRE.find((k) => claves.includes(k) && objs.every((o) => typeof o[k] === "string" && (o[k] as string).trim())) ?? claves.find((k) => !NO_CIFRA.test(k) && objs.every((o) => typeof o[k] === "string" && /\p{L}/u.test(o[k] as string) && !/^#?[0-9a-f]{3,8}$/i.test(o[k] as string) && !/^[\w-]*\d[\w-]*$/.test(o[k] as string) && cifra(o[k] as string) == null));
  if (!nombreK) return null;
  /* Cifras: campos numéricos en todas las filas que no son posición, color ni identificadores, y que no valen lo mismo en todas. */
  const numerico = (k: string) => k !== nombreK && objs.every((o) => typeof o[k] === "number" && Number.isFinite(o[k] as number)) && new Set(objs.map((o) => o[k])).size > 1;
  /* Lo de contexto (partidos, minutos, edad, n) va detrás: la primera cifra, la que se dibuja, es la del gráfico. Sin x/y: suelen ser coordenadas del campo. */
  const CONTEXTO = /^(n|pj|partidos|min|minutos|edad|muestra|total|intentos)$/i;
  const cifrasK = claves.filter((k) => !NO_CIFRA.test(k) && numerico(k)).sort((a, b) => Number(CONTEXTO.test(a)) - Number(CONTEXTO.test(b))).slice(0, 8);
  if (!cifrasK.length) return null;
  const nombres = objs.map((o) => String(o[nombreK]).trim());
  /* Nombres repetidos = no es una lista por elementos (series por fecha, puntos de una línea…). */
  if (new Set(nombres).size < nombres.length * 0.9) return null;
  return { columnas: cifrasK.map(bonito), filas: objs.map((o, i) => ({ nombre: nombres[i].slice(0, 60), valores: cifrasK.map((k) => o[k] as number) })) };
}

type Fibra = { return: Fibra | null; memoizedProps?: Record<string, unknown> | null; type?: unknown };
function fibraDe(el: Element): Fibra | null {
  const k = Object.keys(el).find((x) => x.startsWith("__reactFiber$"));
  return k ? ((el as unknown as Record<string, Fibra>)[k] ?? null) : null;
}

function deComponente(zona: HTMLElement, punto: Punto): DatosSencillos | null {
  const lienzo = elMasCercano(Array.from(zona.querySelectorAll<Element>("svg, canvas")).filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 60 && r.height > 40;
  }), punto);
  if (!lienzo) return null;
  /* Los nombres de las props preferidas pesan más; si no, la lista con más filas del componente más cercano. */
  const PREFERIDAS = /^(data|datos|filas|rows|items|serie|series|valores|puntos|barras|jugadores|equipos|lista)$/i;
  let f = fibraDe(lienzo);
  for (let nivel = 0; f && nivel < 25; nivel++, f = f.return) {
    const props = f.memoizedProps;
    if (!props || typeof props !== "object" || typeof f.type === "string") continue;
    let mejor: { columnas: string[]; filas: FilaSencilla[]; peso: number } | null = null;
    for (const [k, v] of Object.entries(props)) {
      if (k === "children") continue;
      const d = filasDe(v) ?? (v && typeof v === "object" && !Array.isArray(v) ? (filasDe((v as Record<string, unknown>).filas) ?? filasDe((v as Record<string, unknown>).data)) : null);
      if (!d) continue;
      const peso = d.filas.length + (PREFERIDAS.test(k) ? 1000 : 0);
      if (!mejor || peso > mejor.peso) mejor = { ...d, peso };
    }
    if (mejor) return { titulo: tituloDe(zona), columnas: mejor.columnas, filas: mejor.filas, origen: "componente" };
  }
  return null;
}

/** Los datos de la tarjeta para la vista sencilla, o null si no hay nada que leer con garantías. */
export function datosSencillos(zona: HTMLElement, punto: Punto = null): DatosSencillos | null {
  for (const f of [declarados, deTabla, dePuntos, deRotulos, deComponente]) {
    try {
      const d = f(zona, punto);
      if (d && d.filas.length >= 2) return { ...d, filas: d.filas.slice(0, 40) };
    } catch {
      /* el siguiente método */
    }
  }
  return null;
}

/** Para los gráficos que declaran sus datos: el atributo listo para poner en el envoltorio. */
export function declara(d: DeclaracionGrafico | null): string | undefined {
  if (!d || d.filas.length < 2) return undefined;
  return JSON.stringify({ ...d, filas: d.filas.slice(0, 60) });
}

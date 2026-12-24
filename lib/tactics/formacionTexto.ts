/*
|--------------------------------------------------------------------------
| EL SISTEMA DESCRITO CON PALABRAS (24/12/2026)
|--------------------------------------------------------------------------
|
| Idea de X (@officialffsnews: «ChatGPT puede montar una formación como las de
| la Premier»). El entrenador escribe «4-3-3 con el lateral izquierdo alto y el
| pivote entre centrales en salida» o «3-2-5 en ataque, bloque medio 4-4-2 sin
| balón» y las fichas se van solas a su sitio.
|
| **Primero, reglas propias** (sin red, sin coste, siempre igual): se lee el
| dibujo (cualquier «a-b-c(-d)» que sume diez: 4-4-2, 4-1-4-1, 3-2-5, 2-3-5…),
| la altura del bloque, la fase y los retoques por puesto («lateral izquierdo
| alto», «pivote entre centrales», «extremos por dentro», «falso nueve»…).
| Lo que no entienden lo dicen (`dudas`), y entonces la pantalla pregunta a
| Gemini (`/api/formacion-texto`); si Gemini no contesta (429 del plan
| gratuito), se queda lo de las reglas y se avisa.
|
| Los sitios se calculan en METROS (105 × 68, la portería propia en x = 0 y la
| banda izquierda del equipo en y = 0) con las mismas alturas que el menú
| «Dibujo» (`lib/tactics/dibujos.ts`: línea defensiva a 45/35/22 m, 8 m más
| arriba con balón; bloque de 30 m sin balón y 42 con balón). Después se pasan
| al campo de la pizarra (100 × 68) y, si es el rival, se le da media vuelta.
|
| A cada ficha que ya está en el campo le toca un sitio con el reparto de menor
| camino (método húngaro), con un recargo si su puesto no casa con el del
| sitio («Lateral izquierdo» no va de delantero centro si hay otro sitio). El
| portero va siempre bajo palos. Así se usan los jugadores reales del tablero,
| con su nombre y su dorsal, y la animación los ve moverse.
*/

import { numeraOnce } from "./dosOnces";
import { tacticId } from "./helpers";
import { hungaro } from "./hungaro";
import { PITCH_HEIGHT, type Point, type TacticToken } from "./types";

export type AlturaTexto = "alto" | "medio" | "bajo";
export type FaseTexto = "con" | "sin";

/** Puestos con los nombres que entiende `numeraOnce` (para los dorsales de las fichas nuevas). */
export type Rol = "POR" | "LI" | "LD" | "CAI" | "CAD" | "DFC" | "MCD" | "MC" | "MI" | "MD" | "MCO" | "EI" | "ED" | "DC";

/** Un sitio del plan, en metros (x desde la portería propia, y desde la banda izquierda del equipo). */
export type Sitio = { rol: Rol; x: number; y: number };

export type PlanFormacion = {
  equipo: "home" | "away";
  fase: FaseTexto;
  altura: AlturaTexto;
  /** «4-3-3», «3-2-5»…, o lo que diga la IA. */
  dibujo: string;
  /** Nombre de la escena: «4-3-3 · con balón, bloque bajo». */
  nombre: string;
  sitios: Sitio[];
  /** Lo que se ha aplicado, en palabras («lateral izquierdo alto»). */
  entendido: string[];
};

export type LecturaTexto = {
  planes: PlanFormacion[];
  /** Trozos con un puesto o una orden que las reglas no han sabido aplicar. */
  dudas: string[];
  /** Pide el once del Castilla del último partido. */
  ultimoOnce: boolean;
};

/* ------------------------------------------------------------------ */
/*  Medidas (las mismas que el menú «Dibujo»)                          */
/* ------------------------------------------------------------------ */

const LARGO_M = 105;
const ANCHO_M = PITCH_HEIGHT;
const LINEA: Record<AlturaTexto, number> = { alto: 45, medio: 35, bajo: 22 };
const LARGO_BLOQUE: Record<FaseTexto, number> = { sin: 30, con: 42 };
const ANCHO_BLOQUE: Record<FaseTexto, number> = { sin: 0.78, con: 1 };

export const ALTURA_TEXTO: Record<AlturaTexto, string> = { alto: "bloque alto", medio: "bloque medio", bajo: "bloque bajo" };
export const FASE_TEXTO: Record<FaseTexto, string> = { con: "con balón", sin: "sin balón" };

/* ------------------------------------------------------------------ */
/*  Del texto a las piezas                                             */
/* ------------------------------------------------------------------ */

/** Minúsculas, sin tildes y con los guiones normalizados («4–3–3», «4 3 3» no; «4.3.3» sí). */
export function normaliza(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—_/]/g, "-")
    .replace(/(\d)\s*[.\-]\s*(?=\d)/g, "$1-")
    .replace(/\s+/g, " ")
    .trim();
}

/** Un dibujo «a-b-c(-d)(-e)» que suma diez jugadores de campo. */
const DIBUJO_RE = /\b(?:1-)?([1-6](?:-[1-6]){1,4})\b/g;

function dibujosEn(s: string): { dibujo: string; lineas: number[]; desde: number; hasta: number }[] {
  const out: { dibujo: string; lineas: number[]; desde: number; hasta: number }[] = [];
  for (const m of s.matchAll(DIBUJO_RE)) {
    const lineas = m[1].split("-").map(Number);
    if (lineas.reduce((a, b) => a + b, 0) !== 10) continue;
    out.push({ dibujo: m[1], lineas, desde: m.index ?? 0, hasta: (m.index ?? 0) + m[0].length });
  }
  return out;
}

const EQUIPO_RIVAL = /\b(rival|ellos|el contrario|contrario|adversario|ellos)\b/;

function faseDe(s: string): FaseTexto | null {
  if (/\b(sin balon|sin la pelota|defend\w*|en defensa|defensiv\w*|presion\w*|presiona\w*|repliegue|replegad\w*|tras perdida|al perder)\b/.test(s)) return "sin";
  if (/\b(con balon|con la pelota|en ataque|atacando|ataque posicional|en posesion|posesion|salida|construccion|iniciacion|ofensiv\w*|al robar|tras robo)\b/.test(s)) return "con";
  return null;
}

function alturaDe(s: string): AlturaTexto | null {
  if (/\b(bloque alto|presion alta|presion arriba|presionando arriba|linea alta|muy arriba|presion adelantada|campo contrario|ataque posicional|en ataque|atacando)\b/.test(s)) return "alto";
  if (/\b(bloque bajo|repliegue|replegad\w*|encerrad\w*|linea baja|muy abajo|en salida|salida de balon|salida|construccion|iniciacion)\b/.test(s)) return "bajo";
  if (/\b(bloque medio|zona media|altura media|medio campo|bloque intermedio)\b/.test(s)) return "medio";
  return null;
}

const ULTIMO_ONCE = /\b(ultimo (partido|once)|once (del|de) (castilla|nuestro|la semana)|nuestro once|once titular|titulares|ultima alineacion|alineacion del ultimo)\b/;

/* ------------------------------------------------------------------ */
/*  El dibujo base                                                     */
/* ------------------------------------------------------------------ */

/** Reparto a lo ancho (0 = banda izquierda del equipo, 1 = la derecha). */
const ANCHOS: Record<number, number[]> = {
  1: [0.5],
  2: [0.38, 0.62],
  3: [0.25, 0.5, 0.75],
  4: [0.12, 0.37, 0.63, 0.88],
  5: [0.06, 0.28, 0.5, 0.72, 0.94],
  6: [0.06, 0.24, 0.42, 0.58, 0.76, 0.94],
};
const ANCHOS_ARRIBA: Record<number, number[]> = { 3: [0.14, 0.5, 0.86], 2: [0.4, 0.6], 4: [0.1, 0.4, 0.6, 0.9] };
const ANCHOS_ATRAS: Record<number, number[]> = { 2: [0.33, 0.67], 3: [0.28, 0.5, 0.72] };

function rolesDeLinea(n: number, indice: number, total: number, defensas: number): Rol[] {
  if (indice === 0) {
    if (n === 4) return ["LI", "DFC", "DFC", "LD"];
    if (n === 5) return ["CAI", "DFC", "DFC", "DFC", "CAD"];
    if (n === 6) return ["CAI", "LI", "DFC", "DFC", "LD", "CAD"];
    return Array(n).fill("DFC");
  }
  if (indice === total - 1) {
    if (n === 1) return ["DC"];
    if (n === 2) return ["DC", "DC"];
    if (n === 3) return ["EI", "DC", "ED"];
    if (n === 4) return ["EI", "DC", "DC", "ED"];
    if (n === 5) return ["EI", "MCO", "DC", "MCO", "ED"];
    return ["EI", "MCO", "DC", "DC", "MCO", "ED"];
  }
  /* Líneas del medio: la primera es la del pivote; las de después, la de mediapunta. */
  const primera = indice === 1;
  if (n === 1) return [primera ? "MCD" : "MCO"];
  if (n === 2) return primera ? ["MCD", "MCD"] : total - 1 - indice === 1 ? ["MCO", "MCO"] : ["MC", "MC"];
  if (n === 3) return primera ? ["MC", "MCD", "MC"] : ["EI", "MCO", "ED"];
  if (n === 4) return ["MI", "MC", "MC", "MD"];
  if (n === 5) return defensas === 3 ? ["CAI", "MC", "MCD", "MC", "CAD"] : ["MI", "MC", "MCD", "MC", "MD"];
  return ["CAI", "MI", "MC", "MC", "MD", "CAD"];
}

/** Los once sitios de un dibujo en metros, sin retoques. */
export function sitiosBase(lineas: number[], altura: AlturaTexto, fase: FaseTexto): Sitio[] {
  const linea = LINEA[altura] + (fase === "con" ? 8 : 0);
  const largo = Math.min(LARGO_BLOQUE[fase], LARGO_M - 6 - linea);
  const portero = Math.min(16, Math.max(5, linea * 0.32));
  const ancho = ANCHO_BLOQUE[fase];
  const total = lineas.length;

  const sitios: Sitio[] = [{ rol: "POR", x: portero, y: ANCHO_M / 2 }];

  lineas.forEach((n, i) => {
    const d = total === 1 ? 0 : i / (total - 1);
    const roles = rolesDeLinea(n, i, total, lineas[0]);
    const anchos = (i === 0 ? ANCHOS_ATRAS[n] : i === total - 1 ? ANCHOS_ARRIBA[n] : null) ?? ANCHOS[n] ?? ANCHOS[5];
    anchos.forEach((w, k) => {
      const rol = roles[k] ?? "MC";
      /* El pivote de un trío va algo por detrás de los interiores (el 4-3-3 de siempre). */
      const retraso = rol === "MCD" && n === 3 ? 0.1 : 0;
      sitios.push({ rol, x: linea + Math.max(0, d - retraso) * largo, y: ANCHO_M / 2 + (w - 0.5) * ANCHO_M * ancho });
    });
  });

  return sitios;
}

/* ------------------------------------------------------------------ */
/*  Retoques por puesto                                                */
/* ------------------------------------------------------------------ */

type Accion = "sube" | "baja" | "dentro" | "fuera" | "incrusta" | "entreLineas" | "cae" | "abre";

const ACCIONES: [Accion, RegExp][] = [
  ["incrusta", /\b(entre (los )?centrales|se incrusta\w*|incrustad\w*|salida de (tres|3)|salida lavolpiana|lavolpiana|tres atras|3 atras|baja a la linea)\b/],
  ["entreLineas", /\bentre lineas\b/],
  ["cae", /\b(cae|caer|baja a recibir|baja a por|falso (9|nueve)|retrasad\w*)\b/],
  ["dentro", /\b(por dentro|hacia dentro|dentro|interior\w*|invertid\w*|cierra\w*|en carril interior|falso lateral|al centro)\b/],
  ["fuera", /\b(abiert\w*|pegad\w* a la banda|amplitud|por fuera|fuera|en banda|da anchura|anchura)\b/],
  ["abre", /\b(se abren|abren|separad\w*)\b/],
  ["sube", /\b(alt[oa]s?|arriba|profund\w*|proyectad\w*|largo|largos|sube\w*|suben|adelantad\w*|se incorpora\w*|incorporad\w*|en campo contrario|presion\w*|presiona\w*|salta\w*|agresiv\w*)\b/],
  ["baja", /\b(baj[oa]s?|atras|abajo|fij[oa]s?|cerca de (los )?centrales|conservador\w*|recogid\w*|vigilancia)\b/],
];

type Grupo = { nombre: string; roles: Rol[]; re: RegExp };

const GRUPOS: Grupo[] = [
  { nombre: "portero", roles: ["POR"], re: /\b(portero|guardameta|porter)\b/ },
  { nombre: "pivote", roles: ["MCD"], re: /\b(pivote|pivotes|mediocentro defensivo|medio centro defensivo|mcd|el 5|el 6|ancla|mediocentro posicional)\b/ },
  { nombre: "mediapunta", roles: ["MCO"], re: /\b(mediapunta|media punta|enganche|mco|el 10|segundo delantero|mediapuntas)\b/ },
  { nombre: "carrileros", roles: ["CAI", "CAD", "LI", "LD"], re: /\b(carriler\w*|carrilero)\b/ },
  { nombre: "laterales", roles: ["LI", "LD", "CAI", "CAD"], re: /\b(lateral|laterales)\b/ },
  { nombre: "centrales", roles: ["DFC"], re: /\b(central|centrales|defensa central|defensas centrales|zaguer\w*)\b/ },
  { nombre: "interiores", roles: ["MC"], re: /\b(interior|interiores|mediocentro|mediocentros|volante|volantes|el 8|ochos)\b/ },
  { nombre: "extremos", roles: ["EI", "ED", "MI", "MD"], re: /\b(extremo|extremos|exterior|exteriores|banda|bandas|ala|alas|medio izquierdo|medio derecho|interior izquierdo|interior derecho)\b/ },
  { nombre: "delantero", roles: ["DC"], re: /\b(delantero|delanteros|punta|puntas|el 9|nueve|ariete|delantero centro|falso 9)\b/ },
];

const IZQ = new Set<Rol>(["LI", "CAI", "MI", "EI"]);
const DER = new Set<Rol>(["LD", "CAD", "MD", "ED"]);

/** Lado de un sitio: izquierda/derecha por su rol o, si es central, por su anchura. */
function ladoDe(s: Sitio): "izq" | "der" | "centro" {
  if (IZQ.has(s.rol)) return "izq";
  if (DER.has(s.rol)) return "der";
  if (s.y < ANCHO_M / 2 - 2) return "izq";
  if (s.y > ANCHO_M / 2 + 2) return "der";
  return "centro";
}

/** Aplica una orden a los sitios del grupo. Devuelve si se ha podido. */
function aplica(sitios: Sitio[], grupo: Grupo, lado: "izq" | "der" | null, accion: Accion, fase: FaseTexto): boolean {
  const candidatos = sitios.filter((s) => grupo.roles.includes(s.rol));
  /* «Lateral» en una defensa de tres: no hay; «carrilero» en una de cuatro: los laterales. */
  const delGrupo = grupo.nombre === "laterales" || grupo.nombre === "carrileros"
    ? candidatos.filter((s) => (grupo.nombre === "laterales" ? ["LI", "LD"] : ["CAI", "CAD"]).includes(s.rol)).length
      ? candidatos.filter((s) => (grupo.nombre === "laterales" ? ["LI", "LD"] : ["CAI", "CAD"]).includes(s.rol))
      : candidatos
    : candidatos;
  /* «El pivote» en un dibujo sin pivote (4-4-2): el mediocentro más centrado. */
  const conPivote = grupo.nombre === "pivote" && !delGrupo.length ? sitios.filter((s) => s.rol === "MC") : delGrupo;
  let elegidos = lado ? conPivote.filter((s) => ladoDe(s) === lado) : conPivote;
  if (!elegidos.length) return false;
  /* Entre centrales se mete uno solo, el más centrado. */
  if (accion === "incrusta") elegidos = [...elegidos].sort((a, b) => Math.abs(a.y - ANCHO_M / 2) - Math.abs(b.y - ANCHO_M / 2) || a.x - b.x).slice(0, 1);

  const centrales = sitios.filter((s) => s.rol === "DFC");
  const lineaDefensa = centrales.length ? centrales.reduce((a, s) => a + s.x, 0) / centrales.length : sitios[1]?.x ?? 30;
  const haciaFuera = (s: Sitio, w: number) => (ladoDe(s) === "der" ? ANCHO_M * (1 - w) : ANCHO_M * w);
  const ancho = (s: Sitio) => Math.abs(s.y - ANCHO_M / 2);
  const esBanda = (s: Sitio) => ["LI", "LD", "CAI", "CAD"].includes(s.rol);

  for (const s of elegidos) {
    switch (accion) {
      case "sube":
        s.x += esBanda(s) ? (fase === "con" ? 22 : 14) : s.rol === "POR" ? 10 : 8;
        if (esBanda(s)) s.y = haciaFuera(s, 0.05);
        break;
      case "baja":
        s.x -= s.rol === "DC" ? 10 : esBanda(s) ? Math.max(0, s.x - lineaDefensa) : 8;
        break;
      case "dentro":
        if (esBanda(s)) {
          s.y = haciaFuera(s, 0.36);
          s.x += 10;
        } else if (ancho(s) > 3) s.y = haciaFuera(s, s.rol === "MC" ? 0.4 : 0.3);
        else s.x += 4;
        break;
      case "fuera":
        if (ladoDe(s) === "centro") return false;
        s.y = haciaFuera(s, esBanda(s) || ["EI", "ED", "MI", "MD"].includes(s.rol) ? 0.04 : 0.2);
        break;
      case "abre":
        if (ladoDe(s) === "centro") continue;
        s.y = haciaFuera(s, s.rol === "DFC" ? 0.24 : 0.06);
        break;
      case "incrusta": {
        if (s.rol !== "MCD" && s.rol !== "MC") return false;
        s.x = lineaDefensa - 2;
        s.y = ANCHO_M / 2;
        /* Los centrales se abren y los laterales, sin otra orden, suben a dar amplitud. */
        for (const c of centrales) c.y = c.y < ANCHO_M / 2 ? ANCHO_M * 0.27 : ANCHO_M * 0.73;
        for (const l of sitios.filter((x) => x.rol === "LI" || x.rol === "LD")) {
          if (l.x - lineaDefensa < 12) l.x = lineaDefensa + 16;
          l.y = haciaFuera(l, 0.06);
        }
        break;
      }
      case "entreLineas":
        s.x += 4;
        if (ancho(s) > 8) s.y = haciaFuera(s, 0.34);
        break;
      case "cae":
        s.x -= 12;
        break;
    }
  }

  return true;
}

/** Sitios a lo ancho y largo del campo, sin montar a nadie encima de otro (6 m). */
function separa(sitios: Sitio[]): Sitio[] {
  for (let vuelta = 0; vuelta < 8; vuelta += 1) {
    let movido = false;
    for (let i = 0; i < sitios.length; i += 1) {
      for (let j = i + 1; j < sitios.length; j += 1) {
        const a = sitios[i];
        const b = sitios[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= 6) continue;
        const falta = (6 - d) / 2 + 0.01;
        const ux = d > 0.01 ? dx / d : 0;
        const uy = d > 0.01 ? dy / d : 1;
        a.x -= ux * falta;
        a.y -= uy * falta;
        b.x += ux * falta;
        b.y += uy * falta;
        movido = true;
      }
    }
    if (!movido) break;
  }
  for (const s of sitios) {
    s.x = Math.min(LARGO_M - 2, Math.max(2, s.x));
    s.y = Math.min(ANCHO_M - 1.5, Math.max(1.5, s.y));
  }
  return sitios;
}

/* ------------------------------------------------------------------ */
/*  Lectura                                                            */
/* ------------------------------------------------------------------ */

/** Trozos de una frase: «4-3-3 con el lateral izquierdo alto y el pivote entre centrales». */
const trocea = (s: string) =>
  s
    .split(/\b(?:con|y|e|mientras|pero|ademas|aunque)\b|[:()]/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Palabras que suenan a orden aunque no se haya podido aplicar nada. */
const SUENA_A_ORDEN = /\b(lateral\w*|carriler\w*|central\w*|pivote\w*|interior\w*|extremo\w*|delanter\w*|mediapunta\w*|punta\w*|portero|banda\w*|carril\w*|linea\w*|presion\w*|bascula\w*|vigilancia\w*|permuta\w*|rombo|doble|triangulo\w*|superioridad|hombre libre|tercer hombre|marcaje\w*|al hombre)\b/;

export function leeTexto(texto: string, equipoPorDefecto: "home" | "away" = "home"): LecturaTexto {
  const s = normaliza(texto);
  const ultimoOnce = ULTIMO_ONCE.test(s);
  const dudas: string[] = [];

  /* Trozos por frase; y dentro de una frase, uno por dibujo («3-2-5 en ataque y 4-4-2 sin balón»). */
  const frases: string[] = [];
  for (const frase of s.split(/[;,.\n]+/).map((x) => x.trim()).filter(Boolean)) {
    const ds = dibujosEn(frase);
    if (ds.length <= 1) {
      frases.push(frase);
      continue;
    }
    let inicio = 0;
    for (let k = 1; k < ds.length; k += 1) {
      /* Se corta en el último « y » antes del dibujo siguiente, o justo delante. */
      const tramo = frase.slice(inicio, ds[k].desde);
      const y = tramo.lastIndexOf(" y ");
      const corte = y > ds[k - 1].hasta - inicio ? inicio + y : ds[k].desde;
      frases.push(frase.slice(inicio, corte).trim());
      inicio = corte;
    }
    frases.push(frase.slice(inicio).replace(/^y\s+/, "").trim());
  }

  /*
  | Cada dibujo con las frases sin dibujo que le siguen («4-3-3. El lateral
  | izquierdo alto»); lo que va antes del primer dibujo, también para él.
  */
  const grupos: { frase: string; dibujo: { dibujo: string; lineas: number[] }; extra: string[] }[] = [];
  let antes: string[] = [];
  for (const frase of frases) {
    const ds = dibujosEn(frase);
    if (ds.length) {
      grupos.push({ frase, dibujo: ds[0], extra: antes });
      antes = [];
    } else if (grupos.length) grupos[grupos.length - 1].extra.push(frase);
    else antes.push(frase);
  }

  /* Lo que quedó sin ningún dibujo y suena a orden, a dudas (para la IA). */
  for (const resto of antes) if (SUENA_A_ORDEN.test(resto) && !ULTIMO_ONCE.test(resto)) dudas.push(resto);

  const planes: PlanFormacion[] = grupos.map(({ frase, dibujo: d, extra }) => {
    const todo = [frase, ...extra].join(", ");
    const equipo: "home" | "away" = EQUIPO_RIVAL.test(todo) ? "away" : /\b(nosotros|castilla|nuestro|nuestra)\b/.test(todo) ? "home" : equipoPorDefecto;
    const fase = faseDe(todo) ?? "sin";
    const altura = alturaDe(todo) ?? "medio";
    const sitios = sitiosBase(d.lineas, altura, fase);
    const entendido: string[] = [];

    for (const trozo of [frase, ...extra].flatMap(trocea)) {
      const grupo = GRUPOS.find((g) => g.re.test(trozo));
      if (!grupo) continue;
      const lado = /\bizquierd\w*\b/.test(trozo) ? "izq" : /\bderech\w*\b/.test(trozo) ? "der" : null;
      const sinGrupo = trozo.replace(grupo.re, " ");
      /* «Falso 9» baja a recibir; «falso lateral» se mete por dentro. */
      const falso = /\bfalso\b/.test(trozo) ? (grupo.nombre === "delantero" ? "cae" : grupo.nombre === "laterales" ? "dentro" : null) : null;
      const accion = falso ?? ACCIONES.find(([, re]) => re.test(sinGrupo))?.[0];
      if (!accion) {
        /* «el delantero» a secas no es una orden; «el delantero fija a los centrales», sí. */
        if (trozo.split(" ").length > 3) dudas.push(trozo);
        continue;
      }
      if (aplica(sitios, grupo, lado, accion, fase)) {
        entendido.push(`${grupo.nombre}${lado === "izq" ? " (izquierda)" : lado === "der" ? " (derecha)" : ""}: ${textoAccion[accion]}`);
      } else dudas.push(trozo);
    }

    const nombre = `${equipo === "away" ? "Rival · " : ""}${d.dibujo} · ${FASE_TEXTO[fase]}, ${ALTURA_TEXTO[altura]}`;
    return { equipo, fase, altura, dibujo: d.dibujo, nombre, sitios: separa(sitios), entendido };
  });

  return { planes, dudas: [...new Set(dudas)], ultimoOnce };
}

const textoAccion: Record<Accion, string> = {
  sube: "más arriba",
  baja: "más abajo",
  dentro: "por dentro",
  fuera: "abierto a la banda",
  abre: "se abren",
  incrusta: "entre centrales (salida de tres)",
  entreLineas: "entre líneas",
  cae: "baja a recibir",
};

/* ------------------------------------------------------------------ */
/*  Lo que devuelve la IA, validado                                    */
/* ------------------------------------------------------------------ */

const ROLES = new Set<Rol>(["POR", "LI", "LD", "CAI", "CAD", "DFC", "MCD", "MC", "MI", "MD", "MCO", "EI", "ED", "DC"]);

/** Convierte y valida una escena de la IA: once sitios dentro del campo, un portero. `null` si no vale. */
export function planDeIa(raw: unknown, equipoPorDefecto: "home" | "away"): PlanFormacion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const puestos = Array.isArray(r.puestos) ? r.puestos : [];
  if (puestos.length !== 11) return null;

  const sitios: Sitio[] = [];
  for (const p of puestos) {
    const q = (p ?? {}) as Record<string, unknown>;
    const x = Number(q.x);
    const y = Number(q.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const rol = String(q.rol ?? "").toUpperCase() as Rol;
    sitios.push({ rol: ROLES.has(rol) ? rol : "MC", x: Math.min(LARGO_M - 1, Math.max(1, x)), y: Math.min(ANCHO_M - 1, Math.max(1, y)) });
  }

  /* Un portero y sólo uno: el que esté más atrás. */
  sitios.sort((a, b) => a.x - b.x);
  sitios.forEach((s, i) => {
    if (i === 0) s.rol = "POR";
    else if (s.rol === "POR") s.rol = "DFC";
  });
  if (sitios[0].x > 25) return null;
  /* El lado del rol, el de su sitio (la IA a veces llama «LD» al que pone en la izquierda). */
  const ESPEJO: Partial<Record<Rol, Rol>> = { LI: "LD", LD: "LI", CAI: "CAD", CAD: "CAI", MI: "MD", MD: "MI", EI: "ED", ED: "EI" };
  for (const s of sitios) {
    const otro = ESPEJO[s.rol];
    if (otro && ((IZQ.has(s.rol) && s.y > ANCHO_M / 2 + 3) || (DER.has(s.rol) && s.y < ANCHO_M / 2 - 3))) s.rol = otro;
  }

  const fase: FaseTexto = r.fase === "con" ? "con" : "sin";
  const altura: AlturaTexto = r.altura === "alto" || r.altura === "bajo" ? r.altura : "medio";
  const equipo: "home" | "away" = r.equipo === "rival" ? "away" : r.equipo === "propio" ? "home" : equipoPorDefecto;
  const dibujo = String(r.dibujo ?? "").slice(0, 20) || "Sistema";

  return {
    equipo,
    fase,
    altura,
    dibujo,
    nombre: String(r.nombre ?? "").trim().slice(0, 60) || `${equipo === "away" ? "Rival · " : ""}${dibujo} · ${FASE_TEXTO[fase]}`,
    sitios: separa(sitios),
    entendido: [String(r.explicacion ?? "").trim().slice(0, 200)].filter(Boolean),
  };
}

/* ------------------------------------------------------------------ */
/*  Colocar las fichas                                                 */
/* ------------------------------------------------------------------ */

/** De metros del equipo al campo de la pizarra (100 × 68); el rival, media vuelta. */
export function alCampo(s: { x: number; y: number }, equipo: "home" | "away"): Point {
  const x = (s.x / LARGO_M) * 100;
  return equipo === "home" ? { x, y: s.y } : { x: 100 - x, y: PITCH_HEIGHT - s.y };
}

type Familia = "POR" | "LAT" | "DFC" | "MED" | "EXT" | "MCO" | "DC";

const FAMILIA_ROL: Record<Rol, Familia> = { POR: "POR", LI: "LAT", LD: "LAT", CAI: "LAT", CAD: "LAT", DFC: "DFC", MCD: "MED", MC: "MED", MI: "EXT", MD: "EXT", MCO: "MCO", EI: "EXT", ED: "EXT", DC: "DC" };

/** El puesto de una ficha por lo que trae (`posicion`); sin él, nada (sólo cuenta la distancia). */
function familiaDeFicha(token: TacticToken): { f: Familia; lado: "izq" | "der" | null } | null {
  const p = normaliza(token.posicion ?? "");
  if (!p) return null;
  const lado = /izquierd|\bli\b|\bei\b|\bmi\b|\bcai\b|left/.test(p) ? "izq" : /derech|\bld\b|\bed\b|\bmd\b|\bcad\b|right/.test(p) ? "der" : null;
  if (/portero|\bpor\b|goalkeeper|\bgk\b/.test(p)) return { f: "POR", lado: null };
  if (/lateral|carriler|\bli\b|\bld\b|\bcai\b|\bcad\b|full ?back|wing ?back/.test(p)) return { f: "LAT", lado };
  if (/central|\bdfc\b|\bdc\b(?! *delant)|defens|centre ?back|defender/.test(p) && !/delanter|mediocentro/.test(p)) return { f: "DFC", lado };
  if (/mediapunta|\bmco\b|enganche|attacking mid/.test(p)) return { f: "MCO", lado };
  if (/extremo|\bei\b|\bed\b|\bmi\b|\bmd\b|banda|winger/.test(p)) return { f: "EXT", lado };
  if (/delanter|punta|\bdel\b|forward|striker|attacker/.test(p)) return { f: "DC", lado };
  if (/medio|pivote|\bmcd\b|\bmc\b|volante|interior|midfielder/.test(p)) return { f: "MED", lado };
  return null;
}

function esPortero(token: TacticToken) {
  const f = familiaDeFicha(token);
  if (f) return f.f === "POR";
  return token.label === "1" || token.label === "13";
}

/**
 * Coloca al equipo del plan. Devuelve las fichas de la escena entera (el otro
 * equipo, el balón y los conos, sin tocar), cuántas se han movido o creado y
 * de dónde salía cada una (para la animación de llegada).
 */
export function colocaPlan(
  tokens: TacticToken[],
  plan: PlanFormacion,
): { tokens: TacticToken[]; movidas: number; creadas: number } {
  const destinos = plan.sitios.map((s) => ({ ...alCampo(s, plan.equipo), rol: s.rol }));
  const equipo = tokens.filter((t) => t.kind === plan.equipo);

  /* El portero, bajo palos. */
  const iPortero = destinos.findIndex((d) => d.rol === "POR");
  const portero = equipo.find(esPortero) ?? null;
  const resto = portero ? equipo.filter((t) => t !== portero) : equipo;
  const sitiosResto = destinos.filter((_, i) => i !== iPortero || !portero);

  const coste = (t: TacticToken, d: (typeof destinos)[number]) => {
    const metros = Math.hypot((t.x - d.x) * 1.05, t.y - d.y);
    const f = familiaDeFicha(t);
    let recargo = 0;
    if (f) {
      const fd = FAMILIA_ROL[d.rol];
      if (f.f !== fd) recargo += /* compatibles */ (f.f === "LAT" && fd === "EXT") || (f.f === "EXT" && fd === "LAT") || (f.f === "MED" && fd === "MCO") || (f.f === "MCO" && (fd === "MED" || fd === "DC" || fd === "EXT")) || (f.f === "DC" && fd === "MCO") || (f.f === "DFC" && fd === "MED") ? 15 : 40;
      const ld = IZQ.has(d.rol) ? "izq" : DER.has(d.rol) ? "der" : null;
      if (f.lado && ld && f.lado !== ld) recargo += 18;
    }
    return (metros + recargo) ** 2;
  };

  const destino = new Map<string, Point>();
  if (portero && iPortero >= 0) destino.set(portero.id, destinos[iPortero]);

  if (resto.length && sitiosResto.length) {
    if (resto.length <= sitiosResto.length) {
      const asignado = hungaro(resto.map((t) => sitiosResto.map((d) => coste(t, d))));
      resto.forEach((t, i) => {
        const d = sitiosResto[asignado[i]];
        if (d) destino.set(t.id, d);
      });
    } else {
      /* Más fichas que sitios: cada sitio elige ficha; las que sobran se quedan donde están. */
      const asignado = hungaro(sitiosResto.map((d) => resto.map((t) => coste(t, d))));
      sitiosResto.forEach((d, j) => {
        const t = resto[asignado[j]];
        if (t) destino.set(t.id, d);
      });
    }
  }

  /* Sitios sin ficha: fichas nuevas con el dorsal de su puesto. */
  const ocupados = new Set([...destino.values()]);
  const libres = destinos.filter((d) => !ocupados.has(d));
  const numeros = numeraOnce(destinos.map((d) => ({ nombre: d.rol })));
  const usados = new Set(equipo.map((t) => t.label));
  const nuevas: TacticToken[] = libres.map((d) => {
    let label = numeros[destinos.indexOf(d)] ?? "";
    if (!label || usados.has(label)) {
      for (let n = 2; n < 40; n += 1) {
        if (!usados.has(String(n))) {
          label = String(n);
          break;
        }
      }
    }
    usados.add(label);
    return { id: tacticId(plan.equipo === "home" ? "token-home" : "token-away"), kind: plan.equipo, label, x: d.x, y: d.y };
  });

  return {
    tokens: [
      ...tokens.map((t) => {
        const d = destino.get(t.id);
        return d ? { ...t, x: d.x, y: d.y } : t;
      }),
      ...nuevas,
    ],
    movidas: destino.size,
    creadas: nuevas.length,
  };
}

/** Lo que se le cuenta a la IA del tablero: quién hay de cada equipo (sin posiciones). */
export function contextoParaIa(tokens: TacticToken[]) {
  const de = (kind: "home" | "away") =>
    tokens.filter((t) => t.kind === kind).map((t) => ({ dorsal: t.label, nombre: t.nombre ?? "", puesto: t.posicion ?? "" }));
  return { nuestros: de("home"), rival: de("away") };
}

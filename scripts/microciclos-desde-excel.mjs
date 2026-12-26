/**
 * PONE EL REGISTRO DE TAREAS AL DÍA CON EL EXCEL DE CONTENIDOS SEMANALES (26/12/2026).
 *
 *   node scripts/microciclos-desde-excel.mjs                en seco: lee, casa y enseña el diff
 *   node scripts/microciclos-desde-excel.mjs --hacer        lo escribe en la hoja (micro a micro)
 *   node scripts/microciclos-desde-excel.mjs --micro 14     sólo ese micro del registro
 *   node scripts/microciclos-desde-excel.mjs --excel RUTA   otro .xlsx (por defecto el de Descargas)
 *   node scripts/microciclos-desde-excel.mjs --sin-altas    sólo cambia tareas; no crea ninguna
 *
 * El analista: «tienes en descargas un excel con los contenidos semanales de
 * cada tarea; modifica los que tengamos y añade los que no estén usando este
 * documento». El Excel es la hoja semanal del cuerpo técnico —una pestaña
 * «MICROCICLO n» por semana— que ya sabe leer el editor («Pegar la hoja de la
 * semana», `lib/registro/pegar-semana.ts`). Aquí se hace lo mismo, pero con el
 * libro entero de una vez.
 *
 * LO QUE SE LEE DEL EXCEL
 * - «MESOCICLO … SEMANA <lunes>» y la fila de días. El número de la pestaña NO
 *   es el del registro (allí va por partido): se casa por FECHA.
 * - Días repetidos: «TARDE» es la sesión de tarde del día anterior; un día
 *   repetido seguido del siguiente (MIÉRCOLES, MIÉRCOLES, JUEVES) es doble
 *   sesión; repetido y saltándose uno (VIERNES, VIERNES, DOMINGO) es una
 *   errata y es el sábado.
 * - Fila 7 con DESCANSO o con un partido («CASTILLA - RMC»): día sin tareas
 *   (son celdas combinadas hacia abajo).
 * - Bloques COMPORTAMIENTO / CONTENIDO / TAREA / TIEMPO y el COMPLEMENTARIO.
 * - «COMPORTAMIENTOS MACRO - MESO / MICRO»: se guardan en el JSON, pero el
 *   registro no tiene columna para ellos y NO se escriben.
 *
 * LO QUE SE CAMBIA EN EL REGISTRO (la convención de «Pegar la hoja»)
 * - CONTENIDO → «Contenido Principal»; COMPORTAMIENTO → «Contenido Secundario».
 * - «Fase» sólo se rellena si está vacía (se deduce del contenido con la misma
 *   regla que el editor; el Excel no la dice).
 * - El tipo, los tiempos, las cargas, la valoración, el formato, los
 *   jugadores y las observaciones NO se tocan: lo del registro es lo que se hizo.
 * - Casar bloque ↔ tarea: 1) mismo contenido (vale también la convención
 *   antigua, con el CONTENIDO del Excel en el secundario), 2) mismo tipo de
 *   tarea si no hay duda, 3) por orden, y entonces sólo rellena lo vacío.
 * - Un bloque sin tarea ese día se AÑADE como fila nueva (sin tiempos ni
 *   cargas: no los dice el Excel). Un día de partido no recibe tareas.
 *
 * CÓMO SE ESCRIBE: igual que el editor y «Sesión de hoy» —acción
 * `registroGuardar` con `reemplazar` del script del libro de ABP—, mandando
 * cada fila **tal y como la devuelve `registroFilas`** con sólo los campos de
 * contenido cambiados. El .gs reescribe el micro en su sitio, clona fórmulas
 * y no toca las tres calculadas. Antes de escribir se guarda una copia de todo
 * el micro y después se relee y se compara columna a columna.
 *
 * Salida en `.cache/microciclos-excel/`: excel.json (lo leído), diff.json (el
 * plan), respaldo-<fecha>.json (lo que había) y resultado-<fecha>.json.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync, strFromU8 } from "fflate";
import Papa from "papaparse";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SALIDA = path.join(RAIZ, ".cache", "microciclos-excel");
fs.mkdirSync(SALIDA, { recursive: true });

const args = process.argv.slice(2);
const arg = (nombre) => {
  const i = args.indexOf(nombre);
  return i >= 0 ? args[i + 1] : undefined;
};
const HACER = args.includes("--hacer");
const SIN_ALTAS = args.includes("--sin-altas");
const SOLO_MICRO = arg("--micro") ? Number(arg("--micro")) : null;
const EXCEL = arg("--excel") ?? path.join(process.env.USERPROFILE ?? "C:/Users/Usuario", "Downloads", "CASTILLA RM Contenidos semanales.xlsx");

/* El libro de ABP: la pestaña «registro de tareas» y su script de escritura (lib/abp/sheets.ts). */
const CSV_REGISTRO =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vS3_1ScOV6sTyEpZSgLgCf2dKbwkLzb3zUEYM-7ZOoMbcFUTp7nvu1pBfGOP7EzppXXQYQhLeVa_SPr/pub?gid=111318766&single=true&output=csv";
const ABP_ESCRITURA_URL =
  "https://script.google.com/macros/s/AKfycbzqxGuQdr2fNfNukyqNAM5qYsMXdhZN0ilaeRA30tU76MhIaoHretWbk4t-Hp9LFL8K/exec";

/* Las tres que calcula la hoja: no se mandan nunca (lib/registro/hoja.ts). */
const CALCULADAS = ["Carga Ponderada", "Carga cognitiva", "Demanda Cognitiva"];
const CP = "Contenido Principal";
const CS = "Contenido Secundario";

/* ------------------------------------------------------------------ */
/*  TEXTOS                                                             */
/* ------------------------------------------------------------------ */

const sinTildes = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const llano = (t) => sinTildes(t).toLowerCase().replace(/\s+/g, " ").trim();
const limpia = (t) => String(t ?? "").replace(/\s+/g, " ").trim().replace(/[,;]+$/, "").trim();
const masDias = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const diasEntre = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
const esPartido = (t) => / - |–/.test(t) && /castilla|rmcf|\brmc?\b|rm /i.test(t);

/* ------------------------------------------------------------------ */
/*  LEER EL .XLSX (fflate, como lib/data-analisis/leer.ts)             */
/* ------------------------------------------------------------------ */

const desescapa = (t) =>
  t
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

const textoDeSi = (xml) => desescapa([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

/** Número de serie de Excel → AAAA-MM-DD. */
const deSerie = (n) => new Date(Date.UTC(1899, 11, 30) + Math.round(Number(n)) * 86400000).toISOString().slice(0, 10);

/** Las pestañas del libro: { nombre, celdas: { "B6": "LUNES", … } }. */
function leeLibro(ruta) {
  const zip = unzipSync(new Uint8Array(fs.readFileSync(ruta)));
  const compartidas = zip["xl/sharedStrings.xml"] ? strFromU8(zip["xl/sharedStrings.xml"]).split("<si>").slice(1).map(textoDeSi) : [];
  const libro = strFromU8(zip["xl/workbook.xml"]);
  const rels = strFromU8(zip["xl/_rels/workbook.xml.rels"]);
  const destino = {};
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0])?.[1];
    const t = /Target="([^"]+)"/.exec(m[0])?.[1];
    if (id && t) destino[id] = t.replace(/^\/?xl\//, "").replace(/^\//, "");
  }
  const hojas = [];
  for (const m of libro.matchAll(/<sheet\b[^>]*>/g)) {
    const nombre = desescapa(/name="([^"]*)"/.exec(m[0])?.[1] ?? "");
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1];
    const fichero = `xl/${destino[rid]}`;
    if (!zip[fichero]) continue;
    const xml = strFromU8(zip[fichero]);
    const celdas = {};
    for (const c of xml.matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, ref, atributos, cuerpo = ""] = c;
      const v = /<v>([\s\S]*?)<\/v>/.exec(cuerpo)?.[1];
      let valor;
      if (/t="s"/.test(atributos)) valor = v !== undefined ? compartidas[Number(v)] ?? "" : "";
      else if (/t="inlineStr"/.test(atributos)) valor = textoDeSi(cuerpo);
      else if (v !== undefined) valor = /t="str"/.test(atributos) ? desescapa(v) : { numero: Number(v) };
      else continue;
      if (valor === "" ) continue;
      celdas[ref] = valor;
    }
    hojas.push({ nombre, celdas });
  }
  return hojas;
}

const COLS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const textoCelda = (v) => (v && typeof v === "object" ? String(v.numero) : String(v ?? ""));

/* ------------------------------------------------------------------ */
/*  UNA PESTAÑA «MICROCICLO n» → SEMANA NORMALIZADA                    */
/* ------------------------------------------------------------------ */

const DIAS = ["LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES", "SABADO", "DOMINGO"];
const LETRA = ["L", "M", "X", "J", "V", "S", "D"];

const etiquetaDe = (celda) => {
  const c = llano(celda);
  if (c.startsWith("comportamientos macro")) return "MACRO";
  if (c.startsWith("comportamiento")) return "COMPORTAMIENTO";
  if (c === "contenido") return "CONTENIDO";
  if (c === "tarea") return "TAREA";
  if (c === "tiempo") return "TIEMPO";
  if (c.startsWith("complementario")) return "COMPLEMENTARIO";
  if (c.startsWith("mesociclo")) return "MESOCICLO";
  return "";
};

function leeSemana(hoja) {
  const { celdas } = hoja;
  const filas = {};
  for (const [ref, v] of Object.entries(celdas)) {
    const col = ref.replace(/\d+/g, "");
    const fila = Number(ref.replace(/[A-Z]+/g, ""));
    (filas[fila] ??= {})[col] = v;
  }
  const numerosFila = Object.keys(filas).map(Number).sort((a, b) => a - b);
  const avisos = [];

  /* MESOCICLO … MICRO n … SEMANA <fecha> */
  const filaMeso = numerosFila.find((f) => etiquetaDe(textoCelda(filas[f].A)) === "MESOCICLO");
  let lunes = "";
  let numero = null;
  let mesociclo = "";
  if (filaMeso) {
    const cols = Object.keys(filas[filaMeso]).sort((a, b) => COLS.indexOf(a) - COLS.indexOf(b));
    mesociclo = textoCelda(filas[filaMeso].B ?? "");
    const iSem = cols.findIndex((c) => llano(textoCelda(filas[filaMeso][c])) === "semana");
    const valorSem = iSem >= 0 ? filas[filaMeso][cols[iSem + 1]] : undefined;
    if (valorSem && typeof valorSem === "object") lunes = deSerie(valorSem.numero);
    else if (valorSem) {
      const m = /(\d{4})-(\d{2})-(\d{2})/.exec(String(valorSem)) ?? null;
      if (m) lunes = `${m[1]}-${m[2]}-${m[3]}`;
    }
    const n = cols.slice(0, iSem >= 0 ? iSem : cols.length).map((c) => textoCelda(filas[filaMeso][c])).find((x) => /^\d{1,2}$/.test(x.trim()));
    numero = n ? Number(n) : null;
  }
  if (!lunes) return { pestaña: hoja.nombre, vacia: true, avisos: ["Sin fecha de SEMANA"] };

  /* El «lunes» tiene que ser lunes: la pestaña 10 dice 15/09 (martes). La fila de días manda. */
  const diaSemana = new Date(`${lunes}T12:00:00Z`).getUTCDay();
  if (diaSemana !== 1) {
    const corregido = masDias(lunes, -((diaSemana + 6) % 7));
    avisos.push(`SEMANA ${lunes} no es lunes: se toma el lunes ${corregido}`);
    lunes = corregido;
  }

  /* La fila de días y la fecha de cada columna. */
  const filaDias = numerosFila.find((f) => Object.values(filas[f]).some((v) => llano(textoCelda(v)) === "lunes"));
  const etiquetas = Object.entries(filas[filaDias] ?? {})
    .filter(([c]) => c !== "A")
    .sort((a, b) => COLS.indexOf(a[0]) - COLS.indexOf(b[0]))
    .map(([col, v]) => ({ col, et: llano(textoCelda(v)).toUpperCase() }));
  const columnas = [];
  etiquetas.forEach(({ col, et }, k) => {
    const anterior = columnas[columnas.length - 1];
    let indice = DIAS.indexOf(et);
    let sesion = 1;
    if (et === "TARDE" && anterior) {
      indice = anterior.indice;
      sesion = anterior.sesion + 1;
    } else if (indice >= 0 && anterior && indice === anterior.indice) {
      const siguiente = DIAS.indexOf(etiquetas[k + 1]?.et ?? "");
      if (siguiente === indice + 2) {
        avisos.push(`${col}: «${et}» repetido antes de ${DIAS[siguiente]}: es ${DIAS[indice + 1]}`);
        indice += 1;
      } else sesion = anterior.sesion + 1;
    }
    if (indice < 0) {
      avisos.push(`${col}: no entiendo el día «${et}»`);
      return;
    }
    columnas.push({ col, indice, sesion, etiqueta: et, dia: DIAS[indice], letra: LETRA[indice], fecha: masDias(lunes, indice) });
  });

  /* Las filas de bloques: desde la primera COMPORTAMIENTO hasta MACRO. */
  const dias = columnas.map((c) => ({ ...c, descanso: false, partido: "", bloques: [], complementario: [] }));
  let nBloque = -1;
  let primera = true;
  let enMacro = false;
  const macro = [];
  let grupoMacro = "";
  let colMicro = null;
  for (const f of numerosFila) {
    if (f <= (filaDias ?? 0)) continue;
    const fila = filas[f];
    const et = etiquetaDe(textoCelda(fila.A ?? ""));
    if (et === "MACRO") {
      enMacro = true;
      colMicro = Object.entries(fila).find(([c, v]) => c !== "A" && /micro/i.test(textoCelda(v)))?.[0] ?? null;
      continue;
    }
    if (enMacro) {
      if (fila.A) grupoMacro = limpia(textoCelda(fila.A));
      const sub = limpia(textoCelda(fila.B ?? ""));
      const iMicro = colMicro ? COLS.indexOf(colMicro) : 99;
      const macroTxt = Object.entries(fila).filter(([c]) => COLS.indexOf(c) >= 2 && COLS.indexOf(c) < iMicro).map(([, v]) => limpia(textoCelda(v))).filter(Boolean).join(" · ");
      const microTxt = Object.entries(fila).filter(([c]) => COLS.indexOf(c) >= iMicro).map(([, v]) => limpia(textoCelda(v))).filter(Boolean).join(" · ");
      if (macroTxt || microTxt) macro.push({ grupo: grupoMacro, sub, macro: macroTxt, micro: microTxt });
      continue;
    }
    if (et === "COMPORTAMIENTO") {
      nBloque += 1;
      if (primera) {
        for (const d of dias) {
          const v = limpia(textoCelda(fila[d.col] ?? ""));
          if (/^descanso$/i.test(llano(v))) d.descanso = true;
          else if (esPartido(v)) d.partido = v;
        }
        primera = false;
      }
    }
    if (!["COMPORTAMIENTO", "CONTENIDO", "TAREA", "TIEMPO", "COMPLEMENTARIO"].includes(et)) continue;
    for (const d of dias) {
      const v = limpia(textoCelda(fila[d.col] ?? ""));
      if (!v || d.descanso || d.partido) continue;
      if (et === "COMPLEMENTARIO") {
        d.complementario = String(textoCelda(fila[d.col])).split(/\n+/).map(limpia).filter(Boolean);
        continue;
      }
      const b = (d.bloques[nBloque] ??= { comportamiento: "", contenido: "", tarea: "", tiempo: null });
      if (et === "COMPORTAMIENTO") b.comportamiento = v;
      else if (et === "CONTENIDO") b.contenido = v;
      else if (et === "TAREA") b.tarea = v;
      else b.tiempo = Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : null;
    }
  }
  for (const d of dias) d.bloques = d.bloques.filter((b) => b && (b.comportamiento || b.contenido || b.tarea));
  return { pestaña: hoja.nombre, numero, mesociclo, lunes, dias, macro, avisos };
}

/* ------------------------------------------------------------------ */
/*  FASE Y TIPO (copiados de lib/registro/pegar-semana.ts)             */
/* ------------------------------------------------------------------ */

function faseDe(contenido, comportamiento) {
  const c = llano(contenido), b = llano(comportamiento);
  if (/c[oó]rner|corner|\bfaltas?\b|saque de puerta|saque de banda|penalti|\babp\b/.test(c) || /c[oó]rner|corner|saque de puerta|penalti|\babp\b/.test(b)) {
    if (/defens/.test(c)) return "ABP Defensivo";
    if (/ofens/.test(c)) return "ABP Ofensivo";
    return "ABP Global";
  }
  if (c === "global") return "Global";
  if (/ritmo de juego/.test(c)) return "Global";
  if (/^tad$|transicion defensiva|tras perdida|press(ion)? (tras )?perdida/.test(c)) return "Tr Defensiva";
  if (/^tda$|transicion ofensiva|tras robo/.test(c)) return "Tr Ofensiva";
  if (/duelo|defens|bloque|marcaje|compactar|presion|pressing/.test(c)) return "Defensiva";
  if (/ultimo tercio|inicio|construcci|progresi|finaliz|ataque|salida de balon/.test(c)) return "Ofensiva";
  if (/tad|transici/.test(c)) return "Global";
  return null;
}

function tipoDeHoja(t) {
  const x = llano(t).replace(/\./g, "");
  if (/^(j|juego) de posesion/.test(x)) return "juego de posesion";
  if (/^(j|juego) de posicion/.test(x)) return "juego de posicion";
  if (/^(j|juego) de progresion/.test(x)) return "juego de progresion";
  if (/^p(artido)?s? reducid/.test(x)) return "partido reducido";
  if (/^partido condicionado/.test(x)) return "partido condicionado";
  if (/^partido libre/.test(x)) return "partido libre";
  if (/^situacion de juego/.test(x)) return "situacion de juego";
  if (/^finaliza/.test(x)) return "finalizaciones";
  if (/^rondo complejo/.test(x)) return "rondo complejo";
  if (/^rondo/.test(x)) return "rondo";
  if (/^rueda/.test(x)) return "rueda de pases";
  if (/^oleada/.test(x)) return "oleadas";
  if (/^ataque/.test(x)) return "ataque - defensa";
  if (/^especif/.test(x)) return "especifico";
  if (/^contexto situacional/.test(x)) return "contexto situacional";
  return x;
}

/* ------------------------------------------------------------------ */
/*  EL REGISTRO                                                        */
/* ------------------------------------------------------------------ */

/** "13/07/2026" o "2026-07-13" → "2026-07-13". */
const fechaIso = (v) => {
  const t = String(v ?? "").trim();
  const b = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (b) return `${b[3]}-${b[2].padStart(2, "0")}-${b[1].padStart(2, "0")}`;
  const i = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return i ? `${i[1]}-${i[2]}-${i[3]}` : "";
};

async function leeCsv() {
  const r = await fetch(`${CSV_REGISTRO}&_=${Date.now()}`);
  if (!r.ok) throw new Error(`CSV del registro: HTTP ${r.status}`);
  const datos = Papa.parse(await r.text()).data;
  const iCab = datos.findIndex((f) => llano(f[0]) === "temporada");
  const cab = datos[iCab].map((x) => String(x).trim());
  return datos
    .slice(iCab + 1)
    .filter((f) => Number(f[cab.indexOf("Micro")]) > 0)
    .map((f) => Object.fromEntries(cab.map((c, i) => [c, f[i]]).filter(([c]) => c && !/^Column \d+$/.test(c))));
}

/** El script de la hoja, como lib/appsScript.ts: POST text/plain y la redirección a mano. */
async function llamaScript(accion, datos) {
  const primera = await fetch(ABP_ESCRITURA_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: accion, ...datos }),
    redirect: "manual",
  });
  const donde = primera.headers.get("location");
  const r = primera.status >= 300 && primera.status < 400 && donde ? await fetch(donde) : primera;
  const texto = await r.text();
  try {
    return JSON.parse(texto);
  } catch {
    throw new Error(`${accion}: la hoja no contesta JSON (HTTP ${r.status}): ${texto.slice(0, 200)}`);
  }
}

/** Los micros del registro: número, rival, fechas, día del partido y cómo nombran las tareas. */
function microsDe(filas) {
  const por = new Map();
  for (const f of filas) {
    const n = Number(f.Micro);
    const m = por.get(n) ?? { micro: n, temporada: f.Temporada, rival: f.Rival, fechas: new Set(), partidos: [], prefijo: "" };
    const fecha = fechaIso(f.Fecha);
    if (fecha) m.fechas.add(fecha);
    if (/comp/i.test(f.Tarea) || llano(f["Tipo Tarea"]) === "competicion") m.partidos.push(fecha);
    const pre = /^(\d+-)?[LMXJVSD]-T\d+$/i.exec(String(f.Tarea).trim());
    if (pre && !m.prefijo) m.prefijo = pre[1] ?? "";
    por.set(n, m);
  }
  const lista = [...por.values()].map((m) => ({ ...m, fechas: [...m.fechas].sort() })).sort((a, b) => a.micro - b.micro);
  lista.forEach((m, i) => {
    m.desde = m.fechas[0];
    m.hasta = m.fechas[m.fechas.length - 1];
    m.anterior = lista[i - 1]?.fechas.at(-1) ?? "";
  });
  return lista;
}

/** El micro al que pertenece una fecha: el que la contiene, o el primero que acaba después (y empieza tras el anterior). */
function microDeFecha(micros, fecha) {
  const dentro = micros.find((m) => m.desde <= fecha && fecha <= m.hasta);
  if (dentro) return dentro;
  return micros.find((m) => m.hasta >= fecha && m.anterior < fecha) ?? null;
}

/* ------------------------------------------------------------------ */
/*  CASAR UN DÍA DEL EXCEL CON SUS FILAS                               */
/* ------------------------------------------------------------------ */

const esComp = (f) => /comp/i.test(String(f.Tarea)) || llano(f["Tipo Tarea"]) === "competicion";

/* Palabras con peso para comparar textos («press pérdia» y «press pérdida» casi casan). */
const VACIAS = new Set(["de", "la", "el", "en", "y", "a", "los", "las", "del", "al", "o", "con", "por", "para", "ante", "tras", "vs"]);
const palabras = (t) => new Set(llano(t).replace(/[^a-z0-9ñ ]/g, " ").split(" ").filter((p) => p.length > 1 && !VACIAS.has(p)));
const parecido = (a, b) => {
  const x = palabras(a), y = palabras(b);
  if (!x.size || !y.size) return 0;
  let comun = 0;
  for (const p of x) if (y.has(p)) comun++;
  return comun / Math.max(x.size, y.size);
};
const iguales = (a, b) => Boolean(llano(a)) && llano(a) === llano(b);

/**
 * Cuánto se parece un bloque del Excel a una fila del registro, y por qué.
 * - «contenido»: el principal o el secundario es el CONTENIDO o el COMPORTAMIENTO
 *   del bloque (vale la convención nueva y la antigua), o el nombre de la tarea
 *   del Excel está escrito como contenido («ABP real»). Ahí se puede pisar.
 * - «tipo»: sólo coincide el tipo de tarea.
 */
function puntua(b, f) {
  let p = 0;
  let como = "";
  const textosFila = [f[CP], f[CS]];
  const textosBloque = [b.contenido, b.comportamiento];
  for (const tf of textosFila) for (const tb of textosBloque) if (iguales(tf, tb)) { p += 10; como = "contenido"; }
  if (!como) {
    const mejor = Math.max(0, ...textosFila.flatMap((tf) => textosBloque.map((tb) => parecido(tf, tb))));
    if (mejor >= 0.75) { p += 8; como = "contenido"; }
    else if (textosFila.some((tf) => iguales(tf, b.tarea))) { p += 6; como = "contenido"; }
    else p += mejor * 4;
  }
  /* Sólo si el CONTENIDO del Excel ya estaba en la fila se puede pisar el principal: casar por el COMPORTAMIENTO
     (que esta misma herramienta pudo rellenar en una pasada anterior) no basta. Así una segunda pasada no pisa
     lo que la primera dejó a salvo (26/12, micro 21: «Plan de partido»). */
  if (como === "contenido" && !textosFila.some((tf) => iguales(tf, b.contenido) || iguales(tf, b.tarea) || parecido(tf, b.contenido) >= 0.75)) como = "comportamiento";
  if (b.tarea && tipoDeHoja(b.tarea) === tipoDeHoja(f["Tipo Tarea"])) { p += 3; if (!como) como = "tipo"; }
  return { p, como };
}

/**
 * La familia de un tipo de tarea, para no casar «por orden» un ABP con un
 * juego de posesión (el 04/12 metía «Saques de puerta ofensivo» en un rondo).
 * "" = no se sabe: entonces no estorba.
 */
function familia(tipo) {
  const x = tipoDeHoja(tipo);
  if (!x) return "";
  if (/^abp/.test(x)) return "abp";
  /* «Analítica» vale para ABP y para lo demás: no se sabe. */
  if (/analitica/.test(x)) return "";
  if (/posesion|posicion|progresion|rondo|mantenimiento|rueda/.test(x)) return "posesion";
  if (/^partido|reducid|condicionad|^p /.test(x)) return "partido";
  if (/ataque - defensa|situacion|contexto|oleada|evolucion/.test(x)) return "situacion";
  if (/finaliza|ludic/.test(x)) return "finalizacion";
  return "";
}
const compatibles = (b, f) => {
  /* El balón parado manda sobre el tipo: un «Partido Condicionado» de fase ABP es ABP. */
  const a = /^ABP/.test(faseDeBloque(b) ?? "") ? "abp" : familia(b.tarea);
  const c = /^abp/i.test(String(f.Fase ?? "").trim()) ? "abp" : familia(f["Tipo Tarea"]);
  return !a || !c || a === c;
};

/** Un bloque sin CONTENIDO ni COMPORTAMIENTO (sólo «Rondo», «Recuperación GYM»): no aporta contenido. */
const sinContenido = (b) => !b.contenido && !b.comportamiento;

/**
 * Plan de un día: qué filas cambian y qué bloques faltan.
 * `filasDia` son objetos del registro (CSV o registroFilas) de esa fecha.
 */
function planDelDia(dia, filasDia) {
  const libres = filasDia.filter((f) => !esComp(f));
  const noEsp = (f) => tipoDeHoja(f["Tipo Tarea"]) !== "especifico";
  const candidatas = libres.filter(noEsp);
  const usadas = new Set();
  const casa = dia.bloques.map(() => null);
  const como = dia.bloques.map(() => "orden");

  /* 1) Las parejas con más parecido primero (contenido > tipo). */
  const parejas = [];
  /* Un bloque «Específicos por posición» del Excel casa también con las «Específico» del registro (26/12: el
     micro 18 ganó un duplicado porque se apartaban siempre). */
  const bloqueEsp = (b) => tipoDeHoja(b.tarea) === "especifico";
  dia.bloques.forEach((b, k) => (bloqueEsp(b) ? libres : candidatas).forEach((f) => {
    const { p, como: c } = puntua(b, f);
    if (c) parejas.push({ k, f, p, c });
  }));
  parejas.sort((a, b) => b.p - a.p);
  for (const { k, f, c } of parejas) {
    if (casa[k] || usadas.has(f)) continue;
    let modo = c;
    if (c === "tipo") {
      /* Con dos del mismo tipo ese día no se sabe cuál es cuál: sólo rellena lo vacío. */
      const tipo = tipoDeHoja(dia.bloques[k].tarea);
      const dudoso = candidatas.filter((x) => tipoDeHoja(x["Tipo Tarea"]) === tipo).length > 1 || dia.bloques.filter((y) => tipoDeHoja(y.tarea) === tipo).length > 1;
      if (dudoso) modo = "orden";
    }
    casa[k] = f; usadas.add(f); como[k] = modo;
  }
  /* 2) Por orden, entre las que quedan: sólo rellenan lo vacío. */
  const resto = candidatas.filter((x) => !usadas.has(x));
  const restoEsp = libres.filter((x) => !usadas.has(x) && !noEsp(x));
  const faltan = [];
  const vacios = [];
  dia.bloques.forEach((b, k) => {
    if (casa[k]) return;
    if (sinContenido(b)) { vacios.push({ bloque: k + 1, ...b }); return; }
    if (bloqueEsp(b) && restoEsp.length) {
      const f = restoEsp.shift(); usadas.add(f); casa[k] = f; como[k] = "orden"; return;
    }
    const i = resto.findIndex((x) => compatibles(b, x));
    if (i >= 0) { const [f] = resto.splice(i, 1); casa[k] = f; usadas.add(f); como[k] = "orden"; return; }
    /* Quedan tareas sin casar de otra familia: puede ser la misma tarea apuntada con otro nombre. No se crea ni se pisa. */
    if (resto.length) vacios.push({ bloque: k + 1, ...b, motivo: `dudoso: el registro tiene ese día ${resto.map((x) => `${x.Tarea} (${x["Tipo Tarea"]})`).join(", ")} sin casar; no se crea ni se pisa` });
    else faltan.push({ bloque: k + 1, ...b });
  });

  const cambios = [];
  const cambia = (f, origen, c, nuevos) => {
    const campos = [];
    /* Casado sólo por su posición (o el complementario): rellena lo vacío, no pisa. */
    const soloVacio = c === "orden" || c === "especifico";
    for (const [campo, v] of Object.entries(nuevos)) {
      if (!v || limpia(v) === limpia(f[campo])) continue;
      if (c === "comportamiento" && campo === CP && limpia(f[campo])) continue;
      /* La fase no la dice el Excel (se deduce): sólo se rellena si está vacía. */
      if ((soloVacio || campo === "Fase") && limpia(f[campo])) continue;
      /* Lo que ya hay y es más completo se queda («Saque de puerta ofensivo y penaltis»). */
      if (campo !== "Fase" && llano(f[campo]).includes(llano(v))) continue;
      campos.push({ campo, antes: String(f[campo] ?? ""), despues: v });
    }
    if (campos.length) cambios.push({ fecha: dia.fecha, tarea: String(f.Tarea), tipo: String(f["Tipo Tarea"] ?? ""), origen, como: c, campos });
  };
  dia.bloques.forEach((b, k) => {
    if (!casa[k]) return;
    cambia(casa[k], `bloque ${k + 1}`, como[k], { [CP]: b.contenido, [CS]: b.comportamiento, Fase: faseDeBloque(b) ?? "" });
  });

  /* COMPLEMENTARIO: cada línea de la celda con su «Específico» (por contenido); si el día no tiene ninguno, una tarea nueva con la celda entera. */
  const lineas = dia.complementario ?? [];
  if (lineas.length) {
    const especificas = libres.filter((x) => !usadas.has(x) && !noEsp(x));
    if (!especificas.length) {
      faltan.push({ bloque: "complementario", comportamiento: "", contenido: lineas.join(" · "), tarea: "Específico", tiempo: null });
    } else {
      const sobran = [];
      for (const l of lineas) {
        const f = especificas.find((x) => !usadas.has(x) && (iguales(x[CP], l) || iguales(x[CS], l) || parecido(x[CP], l) >= 0.75 || parecido(x[CS], l) >= 0.75 || llano(x[CS]).includes(llano(l))));
        if (f) usadas.add(f);
        else sobran.push(l);
      }
      /* Las que no casan por texto, a las específicas libres por orden: sólo rellenan lo vacío. */
      for (const l of sobran) {
        const f = especificas.find((x) => !usadas.has(x));
        if (f) { usadas.add(f); cambia(f, "complementario", "especifico", { [CP]: l }); }
        else vacios.push({ bloque: "complementario", contenido: l, motivo: "más líneas que tareas «Específico» ese día" });
      }
    }
  }
  return { cambios, faltan, vacios, sinCasar: libres.filter((x) => !usadas.has(x)).map((x) => String(x.Tarea)) };
}

/** La fase de un bloque; si la tarea del Excel es «ABP», balón parado aunque el texto no lo diga. */
function faseDeBloque(b) {
  const f = faseDe(b.contenido, b.comportamiento);
  if (/^abp\b/i.test(llano(b.tarea)) && !/^ABP/.test(f ?? "")) {
    const t = llano(`${b.contenido} ${b.comportamiento}`);
    return /defens/.test(t) && !/ofens/.test(t) ? "ABP Defensivo" : /ofens/.test(t) && !/defens/.test(t) ? "ABP Ofensivo" : "ABP Global";
  }
  return f;
}


/* ------------------------------------------------------------------ */
/*  EL PLAN DE UN MICRO SOBRE SUS FILAS                                */
/* ------------------------------------------------------------------ */

/* El catálogo del editor (lib/registro/hoja.ts, TIPOS_TAREA), de respaldo. */
const TIPOS_TAREA = ["Activación", "Analítica", "Ataque - Defensa", "Circuito", "Competición", "Específico", "Finalizaciones", "Juego de Posesión", "Juego Posicional", "Oleadas", "Partido Condicionado", "Rondo", "Rondo Complejo", "Rueda de Pases", "Situación de Juego", "Tarea Integrada", "Trabajo de Fuerza", "Vuelta a la calma"];

/** El tipo de tarea en el vocabulario del registro: el más usado con la misma forma; si no, el catálogo; si no, lo del Excel. */
function tipoDelRegistro(texto, todas) {
  /* «ABP» en el Excel: en el registro las de balón parado van sobre todo como «Analítica». */
  if (/^abp\b/.test(llano(texto))) return "Analítica";
  const forma = tipoDeHoja(texto);
  const cuenta = new Map();
  for (const f of todas) if (f["Tipo Tarea"] && tipoDeHoja(f["Tipo Tarea"]) === forma) cuenta.set(f["Tipo Tarea"], (cuenta.get(f["Tipo Tarea"]) ?? 0) + 1);
  const mejor = [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (mejor) return mejor;
  const delCatalogo = TIPOS_TAREA.find((x) => tipoDeHoja(x) === forma);
  if (delCatalogo) return delCatalogo;
  const t = limpia(texto);
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

/**
 * Aplica los días del Excel que caen en un micro a sus filas.
 * Devuelve las filas nuevas (en orden) y el detalle de lo hecho.
 */
function planDelMicro(micro, filas, diasExcel, todasLasFilas) {
  const copia = filas.map((f) => ({ ...f }));
  const detalle = { micro: micro.micro, rival: micro.rival, cambios: [], altas: [], saltados: [] };
  /*
  | Si el micro tiene una «Demanda Cognitiva» escrita a mano (los partidos de
  | los micros 2-8 llevan un 10 fijo; la fórmula da ~7), añadir filas cambia el
  | número de filas y el .gs ya no puede reponer esos valores por índice: los
  | cambiaría por la fórmula. En esos micros sólo se cambian contenidos.
  */
  const conFijos = filas.some((f) => esComp(f) && Number(String(f["Demanda Cognitiva"] ?? "").replace(",", ".")) === 10);
  const partido = micro.partidos.filter(Boolean).sort().at(-1) ?? micro.hasta;

  for (const dia of diasExcel) {
    const deEseDia = copia.filter((f) => fechaIso(f.Fecha) === dia.fecha);
    if (deEseDia.some(esComp)) {
      /* Día de partido en el registro: no se le meten tareas ni se le cambia nada. */
      detalle.saltados.push({ fecha: dia.fecha, motivo: "en el registro es día de partido: no se toca" });
      continue;
    }
    const plan = planDelDia(dia, deEseDia);
    for (const v of plan.vacios) detalle.saltados.push({ fecha: dia.fecha, motivo: v.motivo ?? "bloque sin CONTENIDO ni COMPORTAMIENTO (sólo el nombre de la tarea): no se crea", bloque: v });
    for (const c of plan.cambios) {
      const f = deEseDia.find((x) => String(x.Tarea) === c.tarea);
      for (const x of c.campos) f[x.campo] = x.despues;
      detalle.cambios.push(c);
    }
    if (!plan.faltan.length) continue;
    if (SIN_ALTAS || conFijos) {
      for (const b of plan.faltan) detalle.saltados.push({ fecha: dia.fecha, motivo: SIN_ALTAS ? "--sin-altas" : "falta en el registro, pero el micro tiene una «Demanda Cognitiva» fija a mano (10 en el partido): añadir filas la cambiaría por la fórmula. Se deja para el editor", bloque: b });
      continue;
    }
    /* Las altas: detrás de la última fila de ese día (o en su sitio por fecha). */
    const letra = LETRA[(new Date(`${dia.fecha}T12:00:00Z`).getUTCDay() + 6) % 7];
    const usadosNum = deEseDia.map((f) => Number(/T(\d+)$/i.exec(String(f.Tarea))?.[1] ?? 0));
    let siguiente = Math.max(0, ...usadosNum) + 1;
    const ejemplo = deEseDia[0];
    const md = ejemplo?.MD || (() => {
      const n = diasEntre(dia.fecha, partido);
      return n === 0 ? "MD" : n > 0 ? `MD-${n}` : `MD+${-n}`;
    })();
    const nuevas = plan.faltan.map((b) => {
      const fila = {
        Temporada: micro.temporada,
        Micro: micro.micro,
        Rival: ejemplo?.Rival ?? micro.rival,
        "Día": ejemplo?.["Día"] ?? letra,
        MD: md,
        Fecha: dia.fecha,
        Tarea: `${micro.prefijo}${letra}-T${siguiente++}`,
        "Tipo Tarea": tipoDelRegistro(b.tarea, todasLasFilas),
        [CP]: b.contenido,
        [CS]: b.comportamiento,
        Fase: faseDeBloque(b) ?? "",
        ...(b.tiempo ? { Tiempo: b.tiempo } : {}),
        _nueva: true,
      };
      detalle.altas.push({ fecha: dia.fecha, tarea: fila.Tarea, md, tipo: fila["Tipo Tarea"], tipoExcel: b.tarea, contenidoPrincipal: fila[CP], contenidoSecundario: fila[CS], fase: fila.Fase, origen: `bloque ${b.bloque}` });
      return fila;
    });
    const ultima = copia.reduce((acc, f, i) => (fechaIso(f.Fecha) <= dia.fecha ? i : acc), -1);
    copia.splice(ultima + 1, 0, ...nuevas);
  }
  return { filas: copia, detalle };
}

/* ------------------------------------------------------------------ */
/*  PRINCIPAL                                                          */
/* ------------------------------------------------------------------ */

const hoy = new Date().toISOString().slice(0, 10);

const libro = leeLibro(EXCEL);
const semanas = libro
  .filter((h) => /^microciclo\s+\d+/i.test(h.nombre.trim()))
  .map(leeSemana)
  .filter((s) => !s.vacia);
fs.writeFileSync(path.join(SALIDA, "excel.json"), JSON.stringify({ fichero: EXCEL, leido: new Date().toISOString(), semanas }, null, 2));

const diasExcel = semanas.flatMap((s) =>
  s.dias.filter((d) => d.bloques.length || d.complementario.length).map((d) => ({ ...d, pestaña: s.pestaña })),
);
/* Dos columnas del mismo día (doble sesión, TARDE) son UN día del registro: bloques seguidos. */
const porFecha = new Map();
for (const d of diasExcel) {
  const previo = porFecha.get(d.fecha);
  if (previo) {
    previo.bloques.push(...d.bloques);
    previo.complementario.push(...d.complementario);
    previo.columnas.push(d.col);
  } else porFecha.set(d.fecha, { fecha: d.fecha, dia: d.dia, letra: d.letra, pestaña: d.pestaña, columnas: [d.col], bloques: [...d.bloques], complementario: [...d.complementario] });
}

console.log(`Excel: ${semanas.length} semanas, ${porFecha.size} días con tareas, ${[...porFecha.values()].reduce((s, d) => s + d.bloques.length, 0)} bloques.`);
for (const s of semanas) for (const a of s.avisos) console.log(`  · ${s.pestaña}: ${a}`);

const csv = await leeCsv();
const micros = microsDe(csv);

/* Cada día del Excel a su micro del registro. */
const porMicro = new Map();
const fuera = [];
for (const d of porFecha.values()) {
  const m = microDeFecha(micros, d.fecha);
  if (!m) { fuera.push(d); continue; }
  if (!porMicro.has(m.micro)) porMicro.set(m.micro, []);
  porMicro.get(m.micro).push(d);
}

const diff = { generado: new Date().toISOString(), modo: HACER ? "hacer" : "seco", micros: [], fueraDeMicro: fuera.map((d) => ({ fecha: d.fecha, bloques: d.bloques.length })) };
for (const m of micros) {
  if (SOLO_MICRO && m.micro !== SOLO_MICRO) continue;
  const dias = (porMicro.get(m.micro) ?? []).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!dias.length) continue;
  const filas = csv.filter((f) => Number(f.Micro) === m.micro);
  const { detalle } = planDelMicro(m, filas, dias, csv);
  diff.micros.push(detalle);
}
fs.writeFileSync(path.join(SALIDA, "diff.json"), JSON.stringify(diff, null, 2));

let nCambios = 0, nAltas = 0;
for (const d of diff.micros) {
  if (!d.cambios.length && !d.altas.length && !d.saltados.length) continue;
  console.log(`\n=== Micro ${d.micro} · ${d.rival}: ${d.cambios.length} tareas cambian, ${d.altas.length} altas`);
  for (const c of d.cambios) {
    nCambios++;
    console.log(`  ~ ${c.fecha} ${c.tarea} (${c.tipo}; ${c.origen}, por ${c.como})`);
    for (const x of c.campos) console.log(`      ${x.campo}: «${x.antes}» → «${x.despues}»`);
  }
  for (const a of d.altas) {
    nAltas++;
    console.log(`  + ${a.fecha} ${a.tarea} ${a.md} ${a.tipo} (Excel: ${a.tipoExcel}) | CP «${a.contenidoPrincipal}» | CS «${a.contenidoSecundario}» | ${a.fase}`);
  }
  for (const s of d.saltados) console.log(`  ! ${s.fecha}: ${s.motivo}${s.bloque ? ` [${s.bloque.tarea ?? ""} ${s.bloque.contenido ?? ""}]` : ""}`);
}
if (fuera.length) console.log(`\nDías del Excel sin micro en el registro: ${fuera.map((d) => d.fecha).join(", ")}`);
console.log(`\nTotal: ${nCambios} tareas cambian, ${nAltas} altas. Diff en ${path.relative(RAIZ, path.join(SALIDA, "diff.json"))}.`);

if (!HACER) {
  console.log("En seco: no se ha escrito nada. Con --hacer se escribe.");
  process.exit(0);
}

/* ------------------------------------------------------------------ */
/*  ESCRIBIR: micro a micro, con copia antes y relectura después       */
/* ------------------------------------------------------------------ */

const aEscribir = diff.micros.filter((d) => d.cambios.length || d.altas.length).map((d) => d.micro);
const respaldoRuta = path.join(SALIDA, `respaldo-${hoy}.json`);
const respaldo = fs.existsSync(respaldoRuta) ? JSON.parse(fs.readFileSync(respaldoRuta, "utf8")) : { creado: new Date().toISOString(), micros: {} };
/* Se acumula entre pasadas del mismo día (una por micro, o todas). */
const resultadoRuta = path.join(SALIDA, `resultado-${hoy}.json`);
const resultado = fs.existsSync(resultadoRuta) ? JSON.parse(fs.readFileSync(resultadoRuta, "utf8")) : { micros: [] };
resultado.hecho = new Date().toISOString();

/* Lo que se manda de una fila: todo menos las calculadas y lo nuestro. */
const paraMandar = (f) => Object.fromEntries(Object.entries(f).filter(([k]) => k && !k.startsWith("_") && !CALCULADAS.includes(k)));
const igual = (a, b) => String(a ?? "").trim() === String(b ?? "").trim() || (String(a ?? "") !== "" && String(b ?? "") !== "" && Number(a) === Number(b) && !Number.isNaN(Number(a)));

for (const n of aEscribir) {
  const m = micros.find((x) => x.micro === n);
  console.log(`\n--- Micro ${n}: leyendo en vivo…`);
  const vivo = await llamaScript("registroFilas", { temporada: m.temporada, micro: n });
  if (!vivo.ok || !Array.isArray(vivo.filas) || !vivo.filas.length) {
    console.log(`  ✗ no se ha podido leer: ${vivo.error ?? "sin filas"}`);
    resultado.micros.push({ micro: n, ok: false, error: vivo.error ?? "sin filas" });
    continue;
  }
  const antes = vivo.filas.slice().sort((a, b) => a._fila - b._fila);
  /* Una celda que la hoja convirtió en fecha («4-4-2» → 2002-04-04) vuelve como texto y se reescribiría distinta: ese micro no se toca. */
  const fechasRaras = antes.flatMap((f) => Object.entries(f).filter(([k, v]) => k !== "Fecha" && /^\d{4}-\d{2}-\d{2}$/.test(String(v))).map(([k, v]) => `${f.Tarea} · ${k} = ${v}`));
  if (fechasRaras.length) {
    console.log(`  ✗ no se toca: celdas con fecha fuera de «Fecha»: ${fechasRaras.join("; ")}`);
    resultado.micros.push({ micro: n, ok: false, error: "celdas con fecha", fechasRaras });
    continue;
  }
  if (!respaldo.micros[n]) {
    respaldo.micros[n] = antes;
    fs.writeFileSync(respaldoRuta, JSON.stringify(respaldo, null, 2));
  }
  /* El plan se rehace sobre lo vivo, no sobre el CSV (que puede ir minutos por detrás). */
  const dias = (porMicro.get(n) ?? []).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const { filas: nuevas, detalle } = planDelMicro(m, antes, dias, csv);
  if (!detalle.cambios.length && !detalle.altas.length) {
    console.log("  = en vivo ya está al día");
    resultado.micros.push({ micro: n, ok: true, nada: true });
    continue;
  }
  const r = await llamaScript("registroGuardar", { temporada: m.temporada, micro: n, rival: m.rival, reemplazar: true, filas: nuevas.map(paraMandar) });
  if (!r.ok) {
    console.log(`  ✗ la hoja no lo ha guardado: ${r.error}`);
    resultado.micros.push({ micro: n, ok: false, error: r.error });
    continue;
  }
  /* Comprobar: cada fila escrita frente a la que se mandó, TODAS las columnas; las calculadas frente a la copia. */
  const despues = (r.filas ?? []).slice().sort((a, b) => a._fila - b._fila);
  const fallos = [];
  if (despues.length !== nuevas.length) fallos.push(`filas: mandadas ${nuevas.length}, releídas ${despues.length}`);
  nuevas.forEach((f, i) => {
    const d = despues[i];
    if (!d) return;
    for (const [k, v] of Object.entries(paraMandar(f))) {
      const esperado = k === "Fecha" ? fechaIso(v) : v;
      if (!igual(d[k], esperado)) fallos.push(`${f.Tarea} · ${k}: mandado «${esperado}», leído «${d[k]}»`);
    }
  });
  const calcCambiadas = [];
  if (despues.length === nuevas.length) {
    let j = 0;
    nuevas.forEach((f, i) => {
      if (f._nueva) return;
      const a = antes[j++];
      for (const k of CALCULADAS) if (!igual(a[k], despues[i][k])) calcCambiadas.push(`${f.Tarea} · ${k}: ${a[k]} → ${despues[i][k]}`);
    });
  }
  console.log(`  ✓ escritas ${r.escritas}, borradas ${r.borradas}; ${fallos.length ? `${fallos.length} diferencias` : "relectura igual a lo mandado"}${calcCambiadas.length ? `; calculadas que cambian: ${calcCambiadas.length}` : ""}`);
  for (const x of [...fallos, ...calcCambiadas].slice(0, 20)) console.log(`      ${x}`);
  resultado.micros.push({ micro: n, ok: !fallos.length, escritas: r.escritas, borradas: r.borradas, cambios: detalle.cambios.length, altas: detalle.altas.length, fallos, calculadasCambiadas: calcCambiadas, detalle });
  fs.writeFileSync(path.join(SALIDA, `resultado-${hoy}.json`), JSON.stringify(resultado, null, 2));
}
fs.writeFileSync(path.join(SALIDA, `resultado-${hoy}.json`), JSON.stringify(resultado, null, 2));
console.log(`\nResultado en ${path.relative(RAIZ, path.join(SALIDA, `resultado-${hoy}.json`))}; copia previa en ${path.relative(RAIZ, respaldoRuta)}.`);

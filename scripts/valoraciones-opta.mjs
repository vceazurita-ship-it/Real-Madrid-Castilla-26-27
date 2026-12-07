/**
 * Valoraciones con los datos del partido de Opta (07/12/2026).
 *
 *   node scripts/valoraciones-opta.mjs              en seco: dice qué cambiaría
 *   node scripts/valoraciones-opta.mjs --escribir   lo escribe
 *   node scripts/valoraciones-opta.mjs --pisar      también pisa lo que difiere (con --escribir)
 *
 * Sustituye a scripts/valoraciones-besoccer.mjs: desde el 02/12/2026 BeSoccer
 * sirve una página antirrobots y la ficha del partido ya no llega. Hace lo
 * mismo con Opta: de cada partido de liga del Castilla ya jugado rellena en
 * Valoraciones (`match_ratings`, temporada 2026-2027) los minutos, la
 * titularidad, los goles, las asistencias y las tarjetas de cada jugador.
 * Si el partido no está, lo añade. **Las notas no se tocan** (nota,
 * «sin valorar», áreas y comentario).
 *
 * De dónde sale (documentos de `app_documents`, ninguno al repo: licencia):
 * - La lista de partidos: `opta:castilla-partidos` (descarga de temporada,
 *   scripts/opta-liga.mjs, lunes) más `opta:directo:archivo` (los partidos
 *   del directo, scripts/opta-directo.mjs, cada mañana): así la última
 *   jornada entra aunque la descarga de temporada no haya pasado todavía.
 * - Los datos de cada partido: `opta:directo:<partido>`. En `jugadores`, por
 *   jugador: Min (minutos), GS (titular), Goal, Ast (asistencia de Opta),
 *   Yellow y el dorsal; en `marcas`, las tarjetas con su minuto («amarilla»;
 *   «roja» es roja directa o segunda amarilla). La descarga de temporada no
 *   trae ni GS ni tarjetas: si un partido no tuviera directo, se usan sus
 *   Min, Goal y Ast y la titularidad y las tarjetas se dejan como estén.
 * - Cada documento se baja sólo si su `updated_at` cambió (copia en
 *   .cache/valoraciones-opta/docs): la bajada de la base se cuenta.
 *
 * Quién es quién (Opta → plantilla): primero el mapa MANUAL de abajo (nombre
 * de Opta → nombre como lo escribe la hoja JUGADORES); luego el nombre
 * completo o el apodo de la hoja; luego apellido + inicial; luego un nombre
 * de una sola palabra («Cestero», «Thiago»). El ID se saca SIEMPRE de la hoja
 * por nombre (los JUG-XX se renumeran). Los que no salen en la hoja y entran
 * por el puente de lib/fichajes.ts van en PUENTE. Quien no casa no se toca y
 * se lista al final. El dorsal de la hoja está vacío: sólo desempata en el
 * puente.
 *
 * Lo puesto a mano no se pisa sin avisar: se guarda en
 * .cache/valoraciones-opta/escrito.json lo que escribe este script. Si un
 * dato ya escrito es distinto del de Opta y no es lo que escribió este
 * script la última vez (lo puso alguien a mano o venía de BeSoccer), NO se
 * toca y se lista como «distinto»; con --pisar se escribe igual. Lo vacío
 * (jugador sin minutos ni nada) se rellena siempre.
 *
 * La escritura es condicional (mismo `updated_at` que al leer), como
 * app/api/ratings/_lib/cambiaTemporada.ts: si alguien guarda en medio, se
 * vuelve a leer y a aplicar.
 *
 * Salida: 0 bien; 2 si no hay ningún dato de Opta (para que la pasada
 * nocturna tire de BeSoccer de reserva); 1 error.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire as crearRequireDatos } from "node:module";
const { createClient } = crearRequireDatos(import.meta.url)("../lib/datos/cliente.cjs"); /* con reserva: lib/datos/cliente.cjs */
import Papa from "papaparse";

const TEMPORADA = "2026-2027";
const TABLA = "match_ratings";
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7"; /* «Real Madrid II» en Opta */
const ESCRIBIR = process.argv.includes("--escribir");
const PISAR = process.argv.includes("--pisar");
const CAMPOS = ["minutes", "starter", "goals", "assists", "yellow", "red"];

const DIR = path.join(".cache", "valoraciones-opta");
const DIR_DOCS = path.join(DIR, "docs");
const LIBRO = path.join(DIR, "escrito.json");

/* La misma plantilla que lee scripts/valoraciones-besoccer.mjs. */
const PLANTILLA_CSV =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vTkdtHaPU7QWiWPxOWJYkfpD-RvFF3dsnRDGVjh9e3rkoA9pDQFNp6WPNRZafrAMNfe8cLlBqkf9S9k/pub?gid=205498392&single=true&output=csv";

/*
| Nombre de Opta (normalizado) → nombre o apodo TAL COMO LO ESCRIBE la hoja.
| Sólo los que el cruce automático no resuelve. Para añadir otro, una línea.
*/
const MANUAL = {
  "dani meso": "Mesonero", /* no comparte apellido con Mesonero */
  "oscar naasei": "Óscar Nassei", /* Opta: «Naasei»; la hoja: «Nassei» */
  "beto martinez": "Beto", /* la hoja: Diego Martínez "Beto" */
  "thiago pitarch": "Thiago",
  "roberto martin": "Roberto",
  "lamini fati": "Lamini",
};

/*
| Los del puente de lib/fichajes.ts que la hoja no trae (copia: este script
| no puede importar TypeScript). Si la hoja los da de alta, la hoja gana.
*/
const PUENTE = [
  { ID_JUGADOR: "JUG-56", NOMBRE: "D. Arroyo", APODO: "Arroyo", dorsal: 12 },
  { ID_JUGADOR: "JUG-57", NOMBRE: "Jorge Rajado", APODO: "Rajado", dorsal: 34 },
  { ID_JUGADOR: "JUG-58", NOMBRE: "José Luis Sáez Espinosa", APODO: "Espinosa", dorsal: 35 },
  { ID_JUGADOR: "JUG-59", NOMBRE: "F. Santamaría", APODO: "Santamaría", dorsal: 38 },
  { ID_JUGADOR: "JUG-60", NOMBRE: "A. Pérez", APODO: "Pérez", dorsal: 39 },
];

function leeEnv() {
  if (fs.existsSync(".env.local")) {
    for (const linea of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const m = linea.match(/^(\w+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
    }
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  }
}

const clave = (nombre) =>
  String(nombre ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const slug = (texto) => clave(texto).replace(/ /g, "-");

const leeJson = (fichero, si) => {
  try {
    return JSON.parse(fs.readFileSync(fichero, "utf8"));
  } catch {
    return si;
  }
};

/** Un documento de app_documents, bajado sólo si cambió desde la última vez. */
async function traeDoc(sb, key, sello) {
  const fichero = path.join(DIR_DOCS, `${key.replace(/[^a-z0-9-]/gi, "_")}.json`);
  const copia = leeJson(fichero, null);

  let updatedAt = sello;
  if (updatedAt === undefined) {
    const { data, error } = await sb.from("app_documents").select("updated_at").eq("key", key).maybeSingle();
    if (error) throw new Error(`${key}: ${error.message}`);
    if (!data) return null;
    updatedAt = data.updated_at;
  }

  if (copia && copia.updated_at === updatedAt) return copia.data;

  const { data, error } = await sb.from("app_documents").select("data, updated_at").eq("key", key).maybeSingle();
  if (error) throw new Error(`${key}: ${error.message}`);
  if (!data) return null;

  fs.mkdirSync(DIR_DOCS, { recursive: true });
  fs.writeFileSync(fichero, JSON.stringify({ updated_at: data.updated_at, data: data.data }));
  return data.data;
}

const tabla = (t) => {
  const cols = t?.cols ?? [];
  return (t?.filas ?? []).map((f) => Object.fromEntries(cols.map((c, i) => [c, f[i]])));
};

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

/** Minutos, titularidad, goles, asistencias y tarjetas del Castilla en un partido de Opta. */
function datosDelDirecto(directo) {
  const jugadores = tabla(directo.jugadores).filter((j) => j.teamId === CASTILLA);
  if (!jugadores.length) return null;

  const marcas = tabla(directo.marcas).filter((m) => m.teamId === CASTILLA);
  const conMarcas = Boolean(directo.marcas?.cols?.length);

  return jugadores.map((j) => {
    const suyas = marcas.filter((m) => m.jugadorId === j.playerId);
    let amarillas = suyas.filter((m) => m.tipo === "amarilla").length;
    const roja = suyas.some((m) => m.tipo === "roja");
    /* «Segunda amarilla» llega como roja: son dos amarillas y expulsión (igual que BeSoccer). */
    if (roja && amarillas === 1) amarillas = 2;
    if (!conMarcas) amarillas = num(j.Yellow);

    const titular = num(j.GS) > 0;
    const min = Math.min(90, Math.round(num(j.Min)));

    return {
      optaId: j.playerId,
      nombre: String(j.jugador ?? ""),
      dorsal: j.dorsal ?? null,
      titular,
      minutos: min > 0 ? min : 0,
      goles: num(j.Goal),
      asistencias: num(j.Ast),
      amarillas: Math.min(2, amarillas),
      roja,
      tarjetasOk: true,
      titularOk: true,
    };
  });
}

/** Sin directo: lo de la descarga de temporada (sin titularidad ni tarjetas). */
function datosDeTemporada(filas) {
  return filas.map((j) => ({
    optaId: j.playerId,
    nombre: String(j.jugador ?? ""),
    dorsal: null,
    titular: false,
    minutos: Math.min(90, Math.round(num(j.Min))),
    goles: num(j.Goal),
    asistencias: num(j.Ast),
    amarillas: 0,
    roja: false,
    tarjetasOk: false,
    titularOk: false,
  }));
}

/** Prepara el cruce Opta → ID de la plantilla. */
function preparaCruce(hoja) {
  const filas = [...hoja, ...PUENTE.filter((p) => !hoja.some((h) => clave(h.NOMBRE) === clave(p.NOMBRE) || clave(h.APODO) === clave(p.APODO)))];
  const porOpta = new Map();

  const unico = (lista) => (lista.length === 1 ? lista[0] : null);

  return function cruza(nombreOpta, optaId, dorsal) {
    if (porOpta.has(optaId)) return porOpta.get(optaId);

    const k = clave(nombreOpta);
    const partes = k.split(" ").filter(Boolean);
    const apellido = partes[partes.length - 1] ?? "";
    const inicial = partes.length > 1 ? partes[0][0] : "";
    let fila = null;
    let via = "";

    if (MANUAL[k]) {
      const objetivo = clave(MANUAL[k]);
      fila = unico(filas.filter((f) => clave(f.NOMBRE) === objetivo)) ?? unico(filas.filter((f) => clave(f.APODO) === objetivo));
      via = "manual";
    }

    if (!fila) {
      fila = unico(filas.filter((f) => clave(f.NOMBRE) === k)) ?? unico(filas.filter((f) => clave(f.APODO) === k && clave(f.APODO).includes(" ")));
      via = "nombre";
    }

    if (!fila && partes.length > 1) {
      let c = filas.filter((f) => {
        const suyo = clave(f.NOMBRE).split(" ");
        return suyo[suyo.length - 1] === apellido && (suyo.length < 2 || suyo[0][0] === inicial);
      });
      if (c.length > 1 && dorsal != null) c = c.filter((f) => f.dorsal === Number(dorsal));
      fila = unico(c);
      via = "apellido";
    }

    if (!fila) {
      /* Una palabra en un lado: «Cestero», «Rachad» (hoja) o «Espinosa» (Opta). */
      fila = unico(
        filas.filter((f) => {
          const suyo = clave(f.NOMBRE).split(" ");
          return (suyo.length === 1 && partes.includes(suyo[0])) || (partes.length === 1 && suyo[suyo.length - 1] === partes[0]);
        }),
      );
      via = "una palabra";
    }

    const r = fila ? { id: fila.ID_JUGADOR, nombre: fila.NOMBRE, via } : null;
    porOpta.set(optaId, r);
    return r;
  };
}

const vacio = (p) => !p || (!p.minutes && !p.starter && !p.goals && !p.assists && !p.yellow && !p.red);
const valores = (p) => Object.fromEntries(CAMPOS.map((c) => [c, c === "starter" || c === "red" ? Boolean(p?.[c]) : num(p?.[c])]));
const iguales = (a, b) => CAMPOS.every((c) => valores(a)[c] === valores(b)[c]);
const difiere = (a, b) =>
  CAMPOS.filter((c) => valores(a)[c] !== valores(b)[c])
    .map((c) => `${c} ${valores(a)[c]}→${valores(b)[c]}`)
    .join(", ");

async function main() {
  leeEnv();
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

  /* Sellos de todos los directos de una vez: luego sólo se baja lo que cambió. */
  const { data: sellosDir, error: errSellos } = await sb.from("app_documents").select("key, updated_at").like("key", "opta:directo:%");
  if (errSellos) throw new Error(errSellos.message);
  const sellos = new Map((sellosDir ?? []).map((d) => [d.key, d.updated_at]));

  const temporadaOpta = await traeDoc(sb, "opta:castilla-partidos");
  const archivo = sellos.has("opta:directo:archivo") ? await traeDoc(sb, "opta:directo:archivo", sellos.get("opta:directo:archivo")) : null;

  /* Los partidos del Castilla: los de la temporada y los del directo ya jugados. */
  const partidos = new Map();
  const filasTemporada = tabla(temporadaOpta);

  for (const f of filasTemporada) {
    if (!partidos.has(f.partido)) partidos.set(f.partido, { partido: f.partido, fecha: String(f.fecha).slice(0, 10), rival: String(f.rival ?? "") });
  }

  for (const p of archivo?.partidos ?? []) {
    const i = (p.equipos ?? []).indexOf("Real Madrid II");
    if (i < 0 || !/played/i.test(String(p.estado ?? "")) || partidos.has(p.partido)) continue;
    partidos.set(p.partido, { partido: p.partido, fecha: String(p.fecha).slice(0, 10), rival: p.equipos[1 - i] ?? "" });
  }

  const lista = [...partidos.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!lista.length) {
    console.log("RESUMEN: Opta no tiene ningún partido del Castilla (ni temporada ni directo).");
    process.exit(2);
  }

  console.log(`${lista.length} partidos de liga del Castilla en Opta`);

  /* La plantilla (la hoja manda; los IDs se renumeran, así que se cruzan por nombre). */
  const csv = await fetch(PLANTILLA_CSV, { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""));
  const hoja = Papa.parse(csv, { header: true, skipEmptyLines: true }).data.filter((f) => f.ID_JUGADOR && f.NOMBRE);
  if (!hoja.length) throw new Error("La hoja JUGADORES no ha llegado: no se cruza nadie");
  const cruza = preparaCruce(hoja);

  /* Cada partido con sus datos. */
  const fichas = [];
  lista.forEach((p, i) => (p.jornada = i + 1));

  for (const p of lista) {
    const key = `opta:directo:${p.partido}`;
    const directo = sellos.has(key) ? await traeDoc(sb, key, sellos.get(key)) : null;

    let datos = null;
    let local = null;
    let visitante = null;
    let enCasa = null;

    if (directo && /played/i.test(String(directo.estado ?? ""))) {
      datos = datosDelDirecto(directo);
      const eq = tabla(directo.equipos);
      const nuestro = eq.find((e) => e.teamId === CASTILLA);
      const suyo = eq.find((e) => e.teamId !== CASTILLA);
      if (nuestro && suyo) {
        enCasa = String(nuestro.campo).toUpperCase() === "HOME";
        local = enCasa ? nuestro : suyo;
        visitante = enCasa ? suyo : nuestro;
        if (suyo.equipo) p.rival = String(suyo.equipo);
      }
    }

    if (!datos) {
      const suyas = filasTemporada.filter((f) => f.partido === p.partido);
      if (suyas.length) datos = datosDeTemporada(suyas);
    }

    if (!datos || !datos.some((d) => d.minutos > 0)) {
      console.log(`  ${p.fecha} ${p.rival}: Opta aún no tiene los datos del partido`);
      continue;
    }

    fichas.push({ ...p, datos, enCasa, gl: local ? num(local.Goal) : null, gv: visitante ? num(visitante.Goal) : null, conDirecto: Boolean(directo) });
  }

  /* Cruce de cada jugador. */
  const sinCruzar = new Map();
  const cruces = new Map();
  for (const f of fichas) {
    for (const d of f.datos) {
      const r = cruza(d.nombre, d.optaId, d.dorsal);
      d.jugadorId = r?.id ?? null;
      if (r) cruces.set(d.optaId, `${d.nombre} → ${r.nombre} (${r.id}, ${r.via})`);
      else sinCruzar.set(d.nombre, Math.max(sinCruzar.get(d.nombre) ?? 0, 0) + d.minutos);
    }
  }

  if (process.argv.includes("--cruces")) {
    console.log("\nCruce Opta → plantilla:");
    for (const t of [...cruces.values()].sort()) console.log(`  ${t}`);
  }

  const libro = leeJson(LIBRO, {});

  for (let intento = 1; intento <= 3; intento++) {
    const { data: fila, error } = await sb.from(TABLA).select("data, updated_at").eq("season", TEMPORADA).maybeSingle();
    if (error) throw new Error(error.message);
    if (!fila) throw new Error("No hay temporada guardada en match_ratings");

    const temporada = fila.data;
    const ahora = new Date().toISOString();
    const nuevoLibro = JSON.parse(JSON.stringify(libro));
    let cambios = 0;
    let filasEscritas = 0;
    let iguales_ = 0;
    const partidosNuevos = [];
    const partidosTocados = [];
    const distintos = [];

    for (const f of fichas) {
      const dia = (x) => new Date(`${x}T12:00:00Z`).getTime();
      const existente = Object.entries(temporada.matches).find(([, m]) => m.match?.date && Math.abs(dia(m.match.date) - dia(f.fecha)) <= 86400000);

      const gf = f.enCasa == null ? null : f.enCasa ? f.gl : f.gv;
      const ga = f.enCasa == null ? null : f.enCasa ? f.gv : f.gl;
      const result = f.gl == null ? "" : `${f.gl}-${f.gv}`;

      let id;
      let registro;

      if (existente) {
        [id, registro] = existente;
        registro = { ...registro, players: { ...registro.players } };
        if (!registro.match.result && result) registro.match = { ...registro.match, result, gf, ga };
      } else {
        if (f.enCasa == null) {
          console.log(`  ${f.fecha} ${f.rival}: sin directo no se sabe ni el campo ni el marcador; no se crea el partido`);
          continue;
        }
        id = `m-${f.fecha}-${slug(f.rival)}`;
        registro = {
          match: { id, date: f.fecha, opponent: f.rival, competition: `Primera Federación. Jornada ${f.jornada}`, isHome: f.enCasa, result, gf, ga, source: "manual" },
          players: {},
          updatedAt: ahora,
        };
        partidosNuevos.push(id);
      }

      const escritoAntes = libro[id] ?? {};
      const vistos = new Set();
      const resumen = [];
      const avisos = [];
      let tocado = !existente;

      const aplica = (jugadorId, antes, nuevo, etiqueta) => {
        if (antes && iguales(antes, nuevo)) {
          if (!vacio(antes)) iguales_++;
          nuevoLibro[id] = { ...(nuevoLibro[id] ?? {}), [jugadorId]: valores(nuevo) };
          return;
        }
        const nuestro = escritoAntes[jugadorId] && antes && iguales(antes, escritoAntes[jugadorId]);
        if (!vacio(antes) && !nuestro && !PISAR) {
          avisos.push(`${etiqueta}: ${difiere(antes, nuevo)}`);
          distintos.push({ partido: id, jugadorId, etiqueta, antes: valores(antes), opta: valores(nuevo) });
          return;
        }
        registro.players[jugadorId] = { ...nuevo, updatedAt: ahora };
        nuevoLibro[id] = { ...(nuevoLibro[id] ?? {}), [jugadorId]: valores(nuevo) };
        cambios++;
        filasEscritas++;
        tocado = true;
        resumen.push(`${etiqueta} ${nuevo.minutes}'${nuevo.starter ? " T" : ""}${nuevo.goals ? ` ${nuevo.goals}G` : ""}${nuevo.assists ? ` ${nuevo.assists}A` : ""}${nuevo.yellow ? ` ${nuevo.yellow} amarilla${nuevo.yellow > 1 ? "s" : ""}` : ""}${nuevo.red ? " roja" : ""}${vacio(antes) ? "" : ` (antes: ${difiere(antes, nuevo)})`}`);
      };

      for (const g of f.datos) {
        if (!g.jugadorId) continue;
        vistos.add(g.jugadorId);

        const antes = registro.players[g.jugadorId];
        if (!antes && g.minutos === 0) continue;

        const nuevo = {
          rating: 0,
          unrated: false,
          areas: {},
          note: "",
          ...antes,
          playerId: g.jugadorId,
          minutes: g.minutos,
          starter: g.titularOk ? g.titular : Boolean(antes?.starter),
          goals: g.goles,
          assists: g.asistencias,
          yellow: g.tarjetasOk ? g.amarillas : num(antes?.yellow),
          red: g.tarjetasOk ? g.roja : Boolean(antes?.red),
        };

        aplica(g.jugadorId, antes, nuevo, g.nombre);
      }

      /* De la plantilla y con datos en el partido, pero Opta no lo pone: no jugó. Sólo con directo (lista completa). */
      if (f.conDirecto) {
        const idsPlantilla = new Set([...hoja.map((h) => h.ID_JUGADOR), ...PUENTE.map((p) => p.ID_JUGADOR)]);
        for (const [jugadorId, antes] of Object.entries(registro.players)) {
          if (vistos.has(jugadorId) || !idsPlantilla.has(jugadorId) || vacio(antes)) continue;
          const nombre = hoja.find((h) => h.ID_JUGADOR === jugadorId)?.NOMBRE ?? jugadorId;
          aplica(jugadorId, antes, { ...antes, minutes: 0, starter: false, goals: 0, assists: 0, yellow: 0, red: false }, `${nombre} (${jugadorId}, no está en Opta)`);
        }
      }

      if (tocado && resumen.length) {
        registro.updatedAt = ahora;
        temporada.matches[id] = registro;
        partidosTocados.push(`${f.fecha} ${f.rival}`);
      }

      if (intento === 1) {
        const marcador = result ? ` (${result})` : "";
        console.log(`  ${f.fecha} ${f.rival}${marcador}${f.conDirecto ? "" : " [sin directo: titular y tarjetas sin tocar]"}: ${resumen.length ? resumen.join(" · ") : "ya estaba al día"}`);
        if (avisos.length) console.log(`      distinto y no se toca${PISAR ? "" : " (--pisar para escribirlo)"}: ${avisos.join(" · ")}`);
      }
    }

    if (intento === 1 && sinCruzar.size) {
      const lista = [...sinCruzar.entries()].map(([n, m]) => `${n}${m ? ` (${m}')` : " (0')"}`);
      console.log(`\nSin cruzar con la plantilla (no se tocan; añádelos al mapa MANUAL de valoraciones-opta.mjs): ${lista.join(", ")}`);
    }

    const resumenFinal = (escrito) =>
      `RESUMEN: ${fichas.length} partidos de Opta; ${escrito ? "escritos" : "cambiarían"} ${filasEscritas} jugadores en ${partidosTocados.length} partidos${partidosTocados.length ? ` (${partidosTocados.join(", ")})` : ""}; ${partidosNuevos.length} partidos nuevos${partidosNuevos.length ? ` (${partidosNuevos.join(", ")})` : ""}; ${iguales_} jugadores ya coincidían con Opta; ${distintos.length} distintos sin tocar; ${sinCruzar.size} sin cruzar${sinCruzar.size ? ` (${[...sinCruzar.keys()].join(", ")})` : ""}.`;

    if (!cambios) {
      if (ESCRIBIR) {
        fs.mkdirSync(DIR, { recursive: true });
        fs.writeFileSync(LIBRO, JSON.stringify(nuevoLibro, null, 1));
      }
      console.log(`\nNada que cambiar.\n${resumenFinal(false)}`);
      return;
    }

    if (!ESCRIBIR) {
      console.log(`\nEn seco: ${cambios} cambios. Para escribirlos, --escribir.\n${resumenFinal(false)}`);
      return;
    }

    temporada.updatedAt = ahora;

    const { data: escritas, error: fallo } = await sb
      .from(TABLA)
      .update({ data: temporada, updated_at: ahora })
      .eq("season", TEMPORADA)
      .eq("updated_at", fila.updated_at)
      .select("season");

    if (fallo) throw new Error(fallo.message);

    if (escritas?.length === 1) {
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(LIBRO, JSON.stringify(nuevoLibro, null, 1));
      console.log(`\nEscrito: ${cambios} cambios en Valoraciones.\n${resumenFinal(true)}`);
      return;
    }

    console.log("Alguien ha guardado en medio: se vuelve a leer y a aplicar.");
  }

  throw new Error("Tres choques seguidos con otro guardado: no se ha escrito nada");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error.message ?? error);
    process.exit(1);
  });

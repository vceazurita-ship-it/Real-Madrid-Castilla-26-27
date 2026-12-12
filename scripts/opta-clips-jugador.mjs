/**
 * EL VÍDEO DE CADA JUGADOR RIVAL POR SUS FORTALEZAS, DE OPTA (24/11/2026).
 *
 * Petición del analista: «la descarga con los cortes de Opta de los clips
 * individuales, de manera automática, de los jugadores de equipos rivales en
 * base a sus fortalezas, que el vídeo como tope tenga 2 min y sus cortes sean
 * de sus últimos partidos… en una sección que sólo vea yo».
 *
 *   node scripts/opta-clips-jugador.mjs                 el próximo rival (calendario de BeSoccer)
 *   node scripts/opta-clips-jugador.mjs --rivales 2     los dos próximos
 *   node scripts/opta-clips-jugador.mjs --lunes         la jornada nocturna: sólo la noche del lunes
 *                                                       (o para acabar uno que el tope dejó a medias)
 *   node scripts/opta-clips-jugador.mjs --equipo "Real Jaén"
 *   node scripts/opta-clips-jugador.mjs --jugadores 3   como mucho 3 vídeos en esta pasada (para probar)
 *   node scripts/opta-clips-jugador.mjs --ver           dice qué haría, sin bajar nada
 *   node scripts/opta-clips-jugador.mjs --rehacer       vuelve a montar aunque no haya cortes nuevos
 *   node scripts/opta-clips-jugador.mjs --equipo X --jugador "Jardí,Pau Sans" --rehacer   sólo esos jugadores
 *
 * 1. FORTALEZAS. De Opta, la temporada de los 1.100 jugadores de la categoría:
 *    cada métrica por 90', en percentil contra los de su misma línea (portero,
 *    defensa, medio, delantero) con 360' o más. Fortaleza = percentil ≥ 70;
 *    se quedan las tres mejores (con dos acciones o más que enseñar).
 * 2. CORTES. Las acciones de sus últimos 5 partidos (evento a evento de
 *    ProVision) que enseñan esa fortaleza: sus remates (los goles primero, luego
 *    por xG), sus regates buenos, sus pases que dan ocasión, sus centros buenos,
 *    sus pases que más valor suman (xPV), sus duelos aéreos ganados, sus
 *    recuperaciones (las más altas primero), sus entradas ganadas, sus
 *    despejes en el área o las paradas del portero. Del más reciente hacia atrás.
 * 3. VÍDEO. Cada corte de /vod-url (lo mismo que el reproductor de ProVision,
 *    desde el Chrome de Opta del club, puerto 9335, con su sesión), a 720p con
 *    su rótulo (fortaleza, rival y minuto) y una portada de 3 s con el nombre y
 *    sus fortalezas. Todo junto NUNCA pasa de 120 s. Sin sonido (los cortes de
 *    Opta no siempre lo traen y así se pegan sin saltos).
 * 4. GUARDA. B2 en `privado/opta-jugador/<equipo>/<jugador>.mp4` (la ruta
 *    /api/video sólo sirve `privado/` al administrador) y el documento
 *    `opta:clips-jugador` (vetado en /api/docs; se lee por
 *    /api/opta/clips-jugador, sólo el administrador).
 *
 * 5. RASGOS DE SU PUESTO (25/11/2026, el analista: «no solo de sus mayores
 *    fortalezas sino también de cosas específicas de posición»). Del evento a
 *    evento de esos 5 partidos, según su puesto en ellos (portero, central,
 *    lateral, mediocentro, mediapunta, extremo, delantero centro): hacia dónde
 *    regatea, desde dónde centra, cómo remata, cómo progresa, qué hace tras
 *    robo, si arriesga en su campo, cómo sale el central o el portero… cada uno
 *    con sus cifras (scripts/opta-rasgos-jugador.mjs, que dice también lo que
 *    Opta NO da). El vídeo va por capítulos (fortalezas y rasgos, por peso),
 *    con el capítulo en el rótulo dorado y la portada de 5 s con las dos cosas.
 *
 * Si los cortes elegidos no cambian (el rival no ha jugado), no se rehace. Los
 * equipos que ya no son próximo rival se borran pasados 10 días.
 *
 * ALMACÉN (25/11/2026, «que luego no tengamos problemas de almacenamiento»):
 * al resubir un vídeo se borran sus versiones viejas de B2 (borraVersiones), y
 * lo que se deja de usar se borra entero; el vídeo va topado a ~400 kb/s
 * (≤ 6 MB los 2 minutos). El documento sólo lleva lo que pinta la página: los
 * cortes sin fecha ni rival (salen de los partidos del equipo) y la firma en
 * hash; se guarda cada 4 vídeos y al final, no tras cada uno.
 *
 * 6. EDITADO A MANO (29/11/2026, el analista: «que cada clip que compone el
 *    vídeo completo pueda quitarse o añadirse, acortarse o alargarse de manera
 *    independiente; que se pueda pedir algún clip más y ofrezca varios de Opta
 *    para elegir», y de la lupa: «fallan muchísimo; si en algún vídeo no eres
 *    capaz, prefiero que no lo hagas y me pidas que yo te lo indique»).
 *    - Si el jugador tiene edición (`opta:clips-jugador-edicion`,
 *      lib/clips-edicion.ts), se monta SU lista: su orden, sus segundos, sin
 *      los quitados, con los añadidos y con el jugador donde lo marcó él.
 *    - Cada clip deja un fotograma JPG en B2 (`fotos`): la imagen en la que
 *      el analista toca al jugador.
 *    - `candidatos`: acciones de Opta que no entraron (por capítulo, con su
 *      xG o xPV y por qué encajan), para «Pedir más clips».
 *    - La lupa automática, APAGADA por defecto (--lupa-auto la enciende;
 *      --mide-lupa la compara con las marcas del analista).
 *
 *   node scripts/opta-clips-jugador.mjs --edicion       sólo los «Volver a montar» pendientes (encargo clips-video)
 *   node scripts/opta-clips-jugador.mjs --lupa-auto     con la marca automática en los clips sin marcar
 *   node scripts/opta-clips-jugador.mjs --mide-lupa     mide la automática contra las marcas del analista
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 8 falta el Chrome de Opta o su
 * sesión (se sigue en la próxima pasada) · 1 fallo.
 */

/*
| RETIRADO (12/12/2026). El analista: «se montan sólo los clips del próximo
| rival de Hudl; los que traíamos de Opta, elimina y no volvamos a traerlos».
| Los vídeos de Opta se borraron de B2 (privado/opta-jugador/) y del documento
| opta:clips-jugador. Este script ya no hace nada salvo con --forzar-retirado.
*/
if (!process.argv.includes("--forzar-retirado")) {
  console.log("RESUMEN: retirado el 12/12/2026: los jugadores rivales salen de Hudl (scripts/hudl-clips-rival.mjs)");
  process.exit(0);
}
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { baseConfigurada, guardaDoc, leeDocs } from "./docs-base.mjs";
import { abreChromeOpta, conectaOpta } from "./opta-ssql.mjs";
import { contexto, esCentro, NOMBRE_GRUPO, queEs, rasgosDe } from "./opta-rasgos-jugador.mjs";
import { claveCorte, DESFASE_POR_DEFECTO, duracion, ESCALA, ffmpeg, fotograma, INTERMEDIO, marcaYComprime, pideBrutos, rutaFoto, SALIDA, saltos } from "./clips-comun.mjs";

const require = createRequire(import.meta.url);
require("./cargador-ts.cjs");
const { entorno } = require("./supabase-local.cjs");

for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

const { casaEquipo } = require("../lib/opta-eventos.ts");
const { PUESTO_OPTA } = require("../lib/opta.ts");
const E = require("../lib/clips-edicion.ts");
const b2 = require("./b2.cjs");
const { caratulaJpeg, leeHojaRivales, datosRival } = require("./caratula-node.cjs");
let hojaRivales = null;

const CLAVE = "opta:clips-jugador";
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";
const TOPE_SEGUNDOS = 120;
const PORTADA = 5;
/* 26/11/2026, el analista: «que lleven la carátula que tenemos puesta en coding para plantillas rivales». Va antes de la portada de fortalezas. */
const CARATULA = 3;
const PARTIDOS = 5;
/* Sube cuando cambia la forma del vídeo: todos se rehacen la próxima pasada. */
/*
| v7 (26/11/2026): carátula del club delante; el desfase de Opta leído en el reloj
| del marcador en cada partido y parte (en la segunda parte no eran 3 s sino 6-7);
| el jugador marcado sólo si lleva su camiseta (el analista vio marcas en el rival).
*/
/* v9 (29/11/2026): sin lupa automática, con fotograma por clip y candidatos. */
/*
| v10 (30/11/2026, el analista: «hay cosas que no están bien (algún jugador
| remata en el segundo palo y se pone que amenaza a la profundidad)… que sean
| perfectos todos y faltan jugadores que no hay clips»): cada clip con el rótulo
| de SU acción (queEs de opta-rasgos-jugador.mjs), cada capítulo sólo con clips
| que enseñan su título, y todos los jugadores con 90' o más.
*/
const VERSION = "v10-rotulos";
const MAX_CAPITULOS = 6;
const MAX_POR_CAPITULO = 4;
/* Los de ataque van primero en cada equipo (08/12/2026): delanteros, extremos, mediapuntas y medios de banda. */
const ataque = (f) => (/Forward|Striker|Winger|Attacking Midfielder|^(Left|Right) Midfielder$/.test(String(f.puesto ?? "")) ? 1 : 0);
/* La vara de las fortalezas: los de la categoría con 360' o más. */
const MIN_MINUTOS = 360;
/* Quién tiene vídeo: todo el que haya jugado 90' o más (30/11/2026: «faltan jugadores»). Con menos de 270', sin fortalezas de temporada (el percentil con tan pocos minutos no dice nada): sólo los rasgos y lo mejor que ha hecho. */
const MIN_MINUTOS_VIDEO = 90;
const MIN_MINUTOS_FORTALEZA = 270;
const PERCENTIL_FORTALEZA = 70;
/*
| MÁS CONTEXTO EN CADA CLIP (10/12/2026, el analista: «aumenta los cortes de
| Jardí, Ureña, Pau Sans, Iker Vadillo, Cuenca en 4 segundos antes y 6 más
| después y déjalo así ya para los futuros»). Cada clip nuevo lleva 4 s más
| antes y 6 s más después que la ventana de su acción. La elección de clips
| cuenta la ventana de siempre contra los 2 min (salen los mismos clips, más
| largos): el vídeo pasa de los 2 min, que ya no son tope (01/12/2026).
*/
const MAS_ANTES = 4;
const MAS_DESPUES = 6;
/* Los segundos DE VERDAD alrededor del momento de Opta (las ventanas buenas del 25/11: antes + 3, después − 3) y el contexto del 10/12. */
const ventanaDe = (x) => ({ antes: x.antes + DESFASE_POR_DEFECTO + MAS_ANTES, despues: Math.max(1.5, x.despues - DESFASE_POR_DEFECTO) + MAS_DESPUES });

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : null;
};
/* 24/11/2026, el analista: «los rivales hay que hacerlos los lunes, los del rival de esa próxima jornada». */
const RIVALES = Number(arg("rivales") ?? 1);
const LUNES = process.argv.includes("--lunes");
const EQUIPO = arg("equipo");
const MAX_JUGADORES = Number(arg("jugadores") ?? 60);
const VER = process.argv.includes("--ver");
const REHACER = process.argv.includes("--rehacer");
const EDICION = process.argv.includes("--edicion");
const LUPA_AUTO = process.argv.includes("--lupa-auto");
const MIDE_LUPA = process.argv.includes("--mide-lupa");
/* --jugador "Jardí,Pau Sans": sólo esos (por trozo del nombre, sin tildes); los demás del equipo se quedan como están. */
const sinTildes = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const SOLO = arg("jugador") ? arg("jugador").split(",").map((x) => sinTildes(x.trim())).filter(Boolean) : null;
/* Cuántos candidatos de Opta se guardan por jugador para «Pedir más clips». */
const MAX_CANDIDATOS = 10;


/* La carpeta de trabajo: se borra también si se sale antes de tiempo (revisión 24/11/2026). */
let TMP = null;
const INICIO = Date.now();
const TOPE_MIN = Number(arg("minutos") ?? 100);

async function fin(codigo, texto) {
  if (TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
  await new Promise(() => {});
}

if (!baseConfigurada()) await fin(1, "falta la base de datos (Supabase o DATOS_PG_URL)");
if (!VER && !b2.configurado()) await fin(1, "falta la llave de B2");

/*
| UNO A LA VEZ (10/12/2026). La tarea de las 6:00 arrancó mientras otro
| montaje seguía en marcha y, al acabar, guardó su copia vieja del documento:
| cuatro jugadores quedaron con los cortes de antes sobre el vídeo nuevo y el
| «Marcar» del editor caía fuera de su momento. Con otro montaje vivo, éste
| no empieza (código 8: se sigue en la próxima pasada).
*/
const CANDADO = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".cache", "opta-clips-jugador.lock");
if (!VER) {
  try {
    const otro = JSON.parse(fs.readFileSync(CANDADO, "utf8"));
    let vivo = false;
    try {
      process.kill(otro.pid, 0);
      vivo = true;
    } catch {
      vivo = false;
    }
    if (vivo && Date.now() - otro.desde < 4 * 3600_000) await fin(8, `otro montaje de los clips del rival está en marcha (proceso ${otro.pid}, desde ${new Date(otro.desde).toLocaleTimeString("es-ES")}): se sigue en la próxima pasada`);
  } catch {
    /* sin candado */
  }
  fs.mkdirSync(path.dirname(CANDADO), { recursive: true });
  fs.writeFileSync(CANDADO, JSON.stringify({ pid: process.pid, desde: Date.now() }));
  process.on("exit", () => {
    try {
      if (JSON.parse(fs.readFileSync(CANDADO, "utf8")).pid === process.pid) fs.rmSync(CANDADO, { force: true });
    } catch {
      /* ya no está */
    }
  });
}

/* ------------------------------------------------------------------ */
/*  LAS FORTALEZAS                                                     */
/* ------------------------------------------------------------------ */

/*
| Cada fortaleza: qué métricas de temporada la miden (por 90'), en qué líneas
| tiene sentido, qué acciones del evento a evento la enseñan (y cuál primero)
| y cuánto dura su corte (antes y después del momento de la acción).
*/
const ES_REMATE = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);
const FORTALEZAS = [
  {
    clave: "remate", nombre: "Remate", metricas: ["ExpG", "ShtIncBl"], lineas: ["DEF", "MED", "DEL"], antes: 6, despues: 3,
    elige: (e) => ES_REMATE.has(e.tipo) && e.estilo !== "Penalty", valor: (e) => (e.tipo === "Goal" ? 10 : 0) + (e.xG ?? 0),
  },
  {
    clave: "regate", nombre: "Regate y 1 contra 1", metricas: ["TakeOn", "xPVTakeOns"], lineas: ["DEF", "MED", "DEL"], antes: 3, despues: 4,
    elige: (e) => e.tipo === "TakeOn" && e.ok, valor: (e) => e.x / 100 + e.xPV * 20,
  },
  {
    clave: "ultimoPase", nombre: "Último pase", metricas: ["Chance", "xA"], lineas: ["DEF", "MED", "DEL"], antes: 5, despues: 3,
    elige: (e) => e.tipo === "Pass" && e.ocasion && !e.corner && !e.falta, valor: (e) => e.xPV * 10 + (e.finX ?? 0) / 100,
  },
  {
    clave: "centro", nombre: "Centro", metricas: ["CrossCmp"], lineas: ["DEF", "MED", "DEL"], antes: 4, despues: 3,
    elige: (e) => e.tipo === "Pass" && e.ok && esCentro(e) && !e.falta, valor: (e) => (e.ocasion ? 5 : 0) + e.xPV * 10,
  },
  {
    clave: "progresion", nombre: "Pase que rompe líneas", metricas: ["ProgPass", "PsIntoA3rd"], lineas: ["DEF", "MED", "DEL"], antes: 4, despues: 3,
    elige: (e) => e.tipo === "Pass" && e.ok && !e.ocasion && !esCentro(e) && !e.corner && !e.falta && !e.saquePuerta && (e.finX ?? 0) - e.x >= 15 && (e.finX ?? 0) >= 60, valor: (e) => e.xPV,
  },
  {
    clave: "aereo", nombre: "Juego aéreo", metricas: ["AerialWon"], lineas: ["DEF", "MED", "DEL"], antes: 3, despues: 3,
    elige: (e) => e.tipo === "Aerial" && e.ok, valor: (e) => Math.abs(e.x - 50) / 50,
  },
  {
    clave: "recuperacion", nombre: "Recuperación", metricas: ["Recovery", "RcvryA3", "Int"], lineas: ["DEF", "MED", "DEL"], antes: 3, despues: 4,
    elige: (e) => e.tipo === "BallRecovery" || e.tipo === "Interception", valor: (e) => e.x / 100,
  },
  {
    clave: "entrada", nombre: "Entrada", metricas: ["SucflTkls"], lineas: ["DEF", "MED", "DEL"], antes: 3, despues: 3,
    elige: (e) => e.tipo === "Tackle" && e.ok, valor: (e) => 1 + e.x / 200,
  },
  {
    clave: "despeje", nombre: "Despeje", metricas: ["Clrnce"], lineas: ["DEF"], antes: 3, despues: 3,
    elige: (e) => e.tipo === "Clearance", valor: (e) => (e.x < 17 ? 1 : 0) + (100 - e.x) / 200,
  },
  {
    clave: "paradas", nombre: "Paradas", metricas: ["Saves"], lineas: ["POR"], antes: 5, despues: 3,
    elige: (e) => e.tipo === "Save", valor: () => 1,
  },
];

const METRICAS = [...new Set(["Min", ...FORTALEZAS.flatMap((f) => f.metricas)])];

function lineaDe(puesto = "") {
  if (/Goalkeeper/i.test(puesto)) return "POR";
  if (/Back|Defender/i.test(puesto)) return "DEF";
  if (/Winger|Forward|Striker/i.test(puesto)) return "DEL";
  return "MED";
}

/** Percentil (0-100) de `v` en `muestra`: la parte de la muestra que queda por debajo (los empates, a medias). */
function percentil(v, muestra) {
  if (!muestra.length) return 0;
  let menos = 0;
  let iguales = 0;
  for (const m of muestra) {
    if (m < v) menos++;
    else if (m === v) iguales++;
  }
  return Math.round(((menos + iguales / 2) / muestra.length) * 100);
}

/* ------------------------------------------------------------------ */
/*  DATOS QUE YA HAY                                                   */
/* ------------------------------------------------------------------ */

const docs = await leeDocs([CLAVE, E.CLAVE_EDICION_RIVAL, "opta:partidos", "opta:equipos", "opta:jugadores", "castilla:calendario", "rivals:stats"]);
const tabla = (t) => (t?.cols ? t.filas.map((f) => Object.fromEntries(t.cols.map((c, i) => [c, f[i]]))) : []);
const filasPartidos = tabla(docs["opta:partidos"]);
const equiposOpta = tabla(docs["opta:equipos"]).map((f) => ({ teamId: String(f.teamId), equipo: String(f.equipo) }));
const jugadoresOpta = tabla(docs["opta:jugadores"]);

const doc = docs[CLAVE] ?? {};
doc.equipos ??= {};
doc.jugadores ??= {};
/* Lo editado a mano en /laboratorio/jugadores-rival (29/11/2026). */
const ediciones = E.normalizaDocEdicion(docs[E.CLAVE_EDICION_RIVAL], "rival").jugadores;
const pendientes = EDICION ? Object.keys(ediciones).filter((id) => E.montajePendiente(ediciones[id], doc.jugadores[id]?.montaje)) : [];
if (EDICION && !pendientes.length) await fin(0, "ningún vídeo de jugador rival pendiente de montar");

if (!EDICION && (!filasPartidos.length || !equiposOpta.length)) await fin(1, "faltan opta:partidos u opta:equipos (la descarga de Opta de los lunes)");

/* Los rivales: --equipo, o los próximos del calendario de BeSoccer (con --edicion, ninguno: sólo lo pedido). */
const hoy = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 10);
const nombresRival = EDICION
  ? []
  : EQUIPO
    ? [EQUIPO]
    : (docs["castilla:calendario"]?.partidos ?? [])
        .filter((p) => String(p.cuando ?? "").slice(0, 10) >= hoy && p.golesLocal == null)
        .sort((a, b) => String(a.cuando).localeCompare(String(b.cuando)))
        .slice(0, RIVALES)
        .map((p) => (/castilla/i.test(p.local) ? p.visitante : p.local));

const rivales = nombresRival
  .map((nombre) => ({ nombre, teamId: casaEquipo(nombre, equiposOpta) }))
  .filter((r) => r.teamId && r.teamId !== CASTILLA);

if (!EDICION && !rivales.length) await fin(0, `no hay rival que casar con Opta (${nombresRival.join(", ") || "sin próximos partidos"})`);

for (const r of rivales) {
  r.equipo = equiposOpta.find((e) => e.teamId === r.teamId)?.equipo ?? r.nombre;
  /* Sus últimos partidos, con el rival de cada uno. */
  r.partidos = filasPartidos
    .filter((f) => String(f.teamId) === r.teamId)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    .slice(0, PARTIDOS)
    .map((f) => ({
      partido: String(f.partido),
      fecha: String(f.fecha).slice(0, 10),
      rival: String(filasPartidos.find((g) => g.partido === f.partido && String(g.teamId) !== r.teamId)?.equipo ?? ""),
    }));
  console.log(`${r.equipo}: últimos ${r.partidos.length} partidos (${r.partidos.map((p) => p.fecha).join(", ")})`);
}

/* ------------------------------------------------------------------ */
/*  OPTA                                                               */
/* ------------------------------------------------------------------ */

await abreChromeOpta();
const opta = await conectaOpta();
if (!opta) await fin(8, "no está abierto el Chrome de Opta del club (puerto 9335) con ProVision; se sigue en la próxima pasada");

let S;
let temporada = [];
/* Con --edicion no hace falta la temporada ni los partidos: la lista la da el analista y la portada, el documento. */
if (!EDICION) try {
  S = { sseas: [await opta.temporada()] };
  /*
  | 26/11/2026, el analista: los vídeos «la noche tras el partido jugado nuestro
  | o del rival, y si no por la mañana a las 6:00». opta:partidos se baja los
  | lunes: los últimos partidos del rival se preguntan a Opta directamente
  | (si falla, se queda lo de opta:partidos). Con un partido nuevo cambian los
  | cortes elegidos y la firma, y el vídeo se rehace solo.
  */
  for (const r of rivales) {
    try {
      const suyos = tabla(await opta.consulta(`SELECT game.gameId as partido, format("date","yyyy-MM-dd",game.gameDate) as fecha, teamId, opponent.game.fullName as rival FROM team 't' BY game LIMIT 200`, { ...S, spot: [r.teamId] }, "team t"))
        .filter((f) => String(f.teamId) === r.teamId)
        .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
        .slice(0, PARTIDOS)
        .map((f) => ({ partido: String(f.partido), fecha: String(f.fecha).slice(0, 10), rival: String(f.rival ?? "") }));
      if (suyos.length && suyos[0].partido !== r.partidos[0]?.partido) console.log(`${r.equipo}: Opta ya tiene su último partido (${suyos[0].fecha} vs ${suyos[0].rival})`);
      if (suyos.length) r.partidos = suyos;
    } catch (e) {
      if (e.sesion) throw e;
      console.log(`(${r.equipo}: Opta no da sus partidos, ${e.message}; tiro de opta:partidos)`);
    }
  }
  console.log("Temporada de los jugadores de la categoría…");
  temporada = tabla(await opta.consulta(`SELECT playerId, [PrefFoot], ${METRICAS.map((m) => `[${m}]`).join(",")} FROM player 'p' LIMIT 6000`, S, "player p"));
} catch (e) {
  opta.cierra();
  await fin(e.sesion ? 8 : 1, e.sesion ? "la sesión de Opta ha caducado: entra en ProVision en el Chrome de Opta del club" : `Opta: ${e.message}`);
}

/* Puesto y equipo, de opta:jugadores; las métricas, de la consulta. */
const infoJugador = new Map(jugadoresOpta.map((f) => [String(f.playerId), f]));
const temporadaDe = new Map(temporada.map((f) => [String(f.playerId), f]));
const per90 = (f, m) => ((Number(f?.Min) || 0) > 0 ? ((Number(f[m]) || 0) / Number(f.Min)) * 90 : 0);

/* La muestra de cada línea: los de la categoría con 360' o más. */
const muestras = new Map();
for (const f of temporada) {
  const info = infoJugador.get(String(f.playerId));
  if (!info || (Number(f.Min) || 0) < MIN_MINUTOS) continue;
  const linea = lineaDe(String(info.puesto ?? ""));
  if (!muestras.has(linea)) muestras.set(linea, Object.fromEntries(METRICAS.map((m) => [m, []])));
  for (const m of METRICAS) muestras.get(linea)[m].push(per90(f, m));
}

function fortalezasDe(playerId) {
  const f = temporadaDe.get(playerId);
  const info = infoJugador.get(playerId);
  if (!f || !info || (Number(f.Min) || 0) < MIN_MINUTOS_FORTALEZA) return [];
  const linea = lineaDe(String(info.puesto ?? ""));
  const muestra = muestras.get(linea);
  if (!muestra) return [];
  const todas = FORTALEZAS.filter((F) => F.lineas.includes(linea))
    .map((F) => {
      const ps = F.metricas.map((m) => percentil(per90(f, m), muestra[m]));
      return { F, percentil: Math.round(ps.reduce((s, p) => s + p, 0) / ps.length), por90: Math.round(per90(f, F.metricas[0]) * 100) / 100, relativa: false };
    })
    .sort((a, b) => b.percentil - a.percentil);
  const fuertes = todas.filter((x) => x.percentil >= PERCENTIL_FORTALEZA);
  /* Sin nada en el 30 % mejor: lo mejor que tiene (percentil 50 o más), marcado como «relativa». */
  return fuertes.length ? fuertes : todas.filter((x) => x.percentil >= 50).slice(0, 2).map((x) => ({ ...x, relativa: true }));
}

/*
| Las acciones de los partidos de un equipo (de los DOS equipos: los rasgos
| comparan con los de su puesto en esos partidos), de una en una: Opta da cada
| evento dos veces (una por equipo, con las mismas coordenadas). Los campos,
| mirados el 25/11/2026 (ver scripts/opta-rasgos-jugador.mjs).
*/
const TIPOS = ["PASS", "TAKEON", "AERIAL", "TACKLE", "CHALLENGE", "BALLRECOVERY", "INTERCEPTION", "CLEARANCE", "SAVE", "CLAIM", "PUNCH", "SWEEPER", "GOAL", "ATTEMPTSAVED", "MISS", "POST", "DISPOSSESSED", "BALLTOUCH"];
async function eventosDe(partidos) {
  const lista = partidos.map((p) => `'${p.partido.replace(/[^a-z0-9]/gi, "")}'`).join(",");
  const t = await opta.consulta(
    `SELECT game.gameId as partido, event.period as parte, event.gameClock as segundo, event.gameEventIndex AS idx, event.playType as tipo, event.primaryPlayerId AS jugadorId, event.receiverPlayerId AS receptorId, [EventX|EVENT],[EventY|EVENT],[PassEndX|EVENT],[PassEndY|EVENT],[CarryX|EVENT],[CarryY|EVENT],[PsCompleted|EVENT],[Chance|EVENT],[xG|EVENT],[xPVAdded|EVENT],[Position|EVENT],[ShotPlayStyle|EVENT], event.q1 AS largo, event.q2 AS centro, event.q4 AS hueco, event.q5 AS falta, event.q6 AS corner, event.q15 AS cabeza, event.q20 AS der, event.q72 AS izq, event.q23 AS contra, event.q328 AS primerToque, event.q196 AS cambio, event.q124 AS saquePuerta, event.q179 AS estirada FROM team BY event WHERE game.gameId IN (${lista}) AND event.playType IN (${TIPOS.map((x) => `'${x}'`).join(",")}) ORDER BY event.gameEventIndex DEFAULT LIMIT ${partidos.length * 9000}`,
    S,
    "team t",
  );
  const num = (v) => (v == null || v === "" ? null : Number(v));
  const vistos = new Map();
  for (const f of tabla(t)) {
    if (!f.jugadorId || f.parte > 2) continue;
    const e = {
      partido: String(f.partido), parte: Number(f.parte), segundo: Number(f.segundo), idx: Number(f.idx) || 0, tipo: String(f.tipo), jugadorId: String(f.jugadorId),
      receptorId: f.receptorId ? String(f.receptorId) : null,
      x: Number(f["EventX|EVENT"]) || 0, y: num(f["EventY|EVENT"]) ?? 50, finX: num(f["PassEndX|EVENT"]), finY: num(f["PassEndY|EVENT"]),
      cx: num(f["CarryX|EVENT"]), cy: num(f["CarryY|EVENT"]),
      ok: f["PsCompleted|EVENT"] === "Yes", ocasion: f["Chance|EVENT"] === "Yes", xG: typeof f["xG|EVENT"] === "number" ? f["xG|EVENT"] : null,
      xPV: typeof f["xPVAdded|EVENT"] === "number" ? f["xPVAdded|EVENT"] : 0,
      posicion: f["Position|EVENT"] ? String(f["Position|EVENT"]) : "", estilo: f["ShotPlayStyle|EVENT"] ? String(f["ShotPlayStyle|EVENT"]) : "",
      largo: f.largo === true, centro: f.centro === true, hueco: f.hueco === true, falta: f.falta === true, corner: f.corner === true,
      cabeza: f.cabeza === true, der: f.der === true, izq: f.izq === true, contra: f.contra === true || f["ShotPlayStyle|EVENT"] === "Fastbreak/Counter",
      primerToque: f.primerToque === true, cambio: f.cambio === true, saquePuerta: f.saquePuerta === true, estirada: f.estirada === true,
    };
    const k = [e.partido, e.idx, e.tipo, e.jugadorId].join("|");
    const ya = vistos.get(k);
    if (ya) {
      if (Math.abs(e.xPV) > Math.abs(ya.xPV)) ya.xPV = e.xPV;
      continue;
    }
    vistos.set(k, e);
  }
  return [...vistos.values()];
}

/* ------------------------------------------------------------------ */
/*  LA SELECCIÓN DE CORTES                                             */
/* ------------------------------------------------------------------ */

/*
| Los capítulos del vídeo: sus fortalezas (hasta 3, con 2 acciones o más) y
| los rasgos de su puesto con cortes, por peso (el percentil de la fortaleza o
| lo claro que es el rasgo). Si un rasgo cuenta lo mismo que una fortaleza
| (regate → hacia dónde regatea), se queda el rasgo con el peso de la
| fortaleza. Como mucho 6 capítulos, al menos 2 de rasgos si los hay.
| Los cortes, por turnos entre capítulos (lo mejor primero) hasta 120 s con la
| portada: antes menos cortes por capítulo que pasarse.
*/
function cortesDe(fortalezas, rasgos, eventos, partidos, ctx) {
  const reciente = new Map(partidos.map((p, i) => [p.partido, i]));
  const conCortes = rasgos.filter((r) => r.cortes.length);
  const temas = new Set(conCortes.map((r) => r.tema).filter(Boolean));
  const pesoTema = new Map(fortalezas.map((x) => [x.F.clave, x.percentil]));
  const deFortaleza = fortalezas
    .filter((x) => !temas.has(x.F.clave))
    .map(({ F, percentil }) => ({
      clave: F.clave, titulo: F.nombre, peso: percentil * 0.9, fortaleza: true, percentil,
      cola: eventos
        .filter((e) => F.elige(e))
        .sort((a, b) => F.valor(b) - F.valor(a) || (reciente.get(a.partido) ?? 9) - (reciente.get(b.partido) ?? 9))
        .map((e) => ({ e, que: queEs(e, ctx), antes: F.antes, despues: F.despues })),
    }))
    .filter((c) => c.cola.length >= 2)
    .slice(0, 3);
  const deRasgo = conCortes.map((r) => ({ clave: r.clave, titulo: r.titulo, peso: Math.max(r.peso, pesoTema.get(r.tema) ?? 0), cola: r.cortes, tema: r.tema }));
  /*
  | LO MEJOR QUE HA HECHO (30/11/2026, «faltan jugadores que no hay clips»): el
  | que juega poco no llega a la muestra de ningún rasgo ni tiene fortaleza de
  | temporada. Si con lo de arriba no salen 4 clips, un capítulo con sus
  | acciones de más valor (goles y remates, pases de ocasión, regates, robos y
  | duelos ganados), cada una con su rótulo.
  */
  const enCola = [...deFortaleza, ...deRasgo].reduce((s, c) => s + Math.min(MAX_POR_CAPITULO, c.cola.length), 0);
  if (enCola < 4) {
    const valor = (e) =>
      (e.tipo === "Goal" ? 20 : 0) + (ES_REMATE.has(e.tipo) ? 5 + (e.xG ?? 0) * 10 : 0) + (e.tipo === "Pass" && e.ocasion ? 6 : 0) + (e.tipo === "TakeOn" && e.ok ? 3 : 0) +
      (["Tackle", "Interception"].includes(e.tipo) || (e.tipo === "Aerial" && e.ok) ? 2 : 0) + (e.tipo === "Pass" && e.ok ? e.xPV * 40 : 0);
    const cola = eventos
      .filter((e) => !e.corner && !e.falta && valor(e) >= 2)
      .sort((a, b) => valor(b) - valor(a))
      .map((e) => ({ e, que: queEs(e, ctx), antes: ES_REMATE.has(e.tipo) ? 6 : 4, despues: 3 }));
    if (cola.length) deRasgo.push({ clave: "loMejor", titulo: "Lo mejor de sus últimos partidos", peso: 1, cola });
  }
  const minRasgos = Math.min(2, deRasgo.length);
  const capitulos = [];
  for (const c of [...deFortaleza, ...deRasgo].sort((a, b) => b.peso - a.peso)) {
    if (capitulos.length >= MAX_CAPITULOS) break;
    const rasgosYa = capitulos.filter((x) => !x.fortaleza).length;
    if (c.fortaleza && MAX_CAPITULOS - capitulos.length <= minRasgos - rasgosYa) continue;
    capitulos.push(c);
  }

  const elegidos = [];
  const usados = new Set();
  let total = PORTADA + CARATULA;
  const pisa = (e) => elegidos.some((c) => c.partido === e.partido && c.parte === e.parte && Math.abs(c.segundo - e.segundo) < 10);
  for (let ronda = 0; ronda < MAX_POR_CAPITULO; ronda++) {
    let alguno = false;
    for (const cap of capitulos) {
      const x = cap.cola.find((y) => !usados.has(y) && !pisa(y.e));
      if (!x) continue;
      /* Lo que dura DE VERDAD en el vídeo (con el desfase de Opta), lo mismo que cuenta el editor contra los 2 minutos. */
      const dura = x.antes + DESFASE_POR_DEFECTO + Math.max(1.5, x.despues - DESFASE_POR_DEFECTO);
      if (total + dura > TOPE_SEGUNDOS) continue;
      usados.add(x);
      /* Con los segundos de ventanaDe (desfase de Opta y el contexto del 10/12). */
      elegidos.push({ partido: x.e.partido, parte: x.e.parte, segundo: x.e.segundo, tipo: x.e.tipo, fortaleza: cap.clave, titulo: cap.titulo, que: x.que, ...ventanaDe(x) });
      total += dura;
      alguno = true;
    }
    if (!alguno) break;
  }
  /* En el vídeo, por capítulo (en su orden) y dentro del más reciente al más antiguo. */
  const enUso = capitulos.filter((c) => elegidos.some((e) => e.fortaleza === c.clave));
  const orden = new Map(enUso.map((c, i) => [c.clave, i]));
  elegidos.sort((a, b) => orden.get(a.fortaleza) - orden.get(b.fortaleza) || (reciente.get(a.partido) ?? 9) - (reciente.get(b.partido) ?? 9) || a.parte - b.parte || a.segundo - b.segundo);

  /*
  | LOS CANDIDATOS (29/11/2026, «Pedir más clips»): lo mejor que se quedó
  | fuera de cada capítulo (también de las fortalezas y rasgos sin capítulo),
  | por turnos entre capítulos, sin pisar lo elegido ni entre ellos.
  */
  const candidatos = [];
  const colas = [...deFortaleza, ...deRasgo].sort((a, b) => b.peso - a.peso).map((cap) => ({ cap, cola: cap.cola.filter((y) => !usados.has(y)).slice(0, 8) }));
  const pisaCandidato = (e) => pisa(e) || candidatos.some((c) => c.partido === e.partido && c.parte === e.parte && Math.abs(c.segundo - e.segundo) < 10);
  for (let ronda = 0; ronda < 8 && candidatos.length < MAX_CANDIDATOS; ronda++) {
    for (const { cap, cola } of colas) {
      if (candidatos.length >= MAX_CANDIDATOS) break;
      const x = cola[ronda];
      if (!x || pisaCandidato(x.e)) continue;
      const cifras = [x.e.xG != null && x.e.xG > 0 ? `xG ${x.e.xG.toFixed(2).replace(".", ",")}` : "", x.e.xPV ? `xPV ${x.e.xPV.toFixed(3).replace(".", ",")}` : ""].filter(Boolean).join(" · ");
      candidatos.push({
        clave: claveCorte(x.e), partido: x.e.partido, parte: x.e.parte, segundo: x.e.segundo, tipo: x.e.tipo, fortaleza: cap.clave, titulo: cap.titulo, que: x.que || cap.titulo,
        fecha: partidos.find((p) => p.partido === x.e.partido)?.fecha ?? "", rival: partidos.find((p) => p.partido === x.e.partido)?.rival ?? "",
        ...ventanaDe(x),
        xG: x.e.xG ?? null, xPV: x.e.xPV ? Math.round(x.e.xPV * 1000) / 1000 : null,
        porque: [cap.titulo, cap.fortaleza ? `su fortaleza (mejor que el ${cap.percentil} % de su línea)` : "rasgo de su puesto en sus últimos partidos", cifras].filter(Boolean).join(" · "),
      });
    }
  }
  return { cortes: elegidos, capitulos: enUso.map((c) => ({ clave: c.clave, titulo: c.titulo, tema: c.tema, fortaleza: Boolean(c.fortaleza) })), candidatos };
}

/* ------------------------------------------------------------------ */
/*  EL VÍDEO                                                           */
/* ------------------------------------------------------------------ */

const FUENTE = ["C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf"].find((f) => fs.existsSync(f));

/* ffmpeg, duracion, ESCALA, SALIDA e INTERMEDIO viven en scripts/clips-comun.mjs (29/11/2026), comunes con los clips de los nuestros. */
const corta = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const texto = (fichero, x, y, tam, color, borde = 12) =>
  `drawtext=expansion=none:fontfile=fuente.ttf:textfile=${fichero}:x=${x}:y=${y}:fontsize=${tam}:fontcolor=${color}:box=1:boxcolor=0x0B0F14@0.72:boxborderw=${borde}`;

/*
| Portada de 5 s: nombre, equipo y puesto; a la izquierda sus fortalezas (con
| su percentil), a la derecha los rasgos de su puesto (lo que cuenta el vídeo).
*/
async function portada(dir, jugador, equipo, fuertes, rasgos, relativa = false) {
  const t = (n, s) => fs.writeFileSync(path.join(dir, `${n}.txt`), s);
  const dt = (n, x, y, tam, color) => `drawtext=expansion=none:fontfile=fuente.ttf:textfile=${n}.txt:x=${x}:y=${y}:fontsize=${tam}:fontcolor=${color}`;
  t("p1", corta(jugador.toUpperCase(), 30));
  t("p2", corta(equipo, 70));
  /* Cada bloque dice de cuándo es: las fortalezas, de la temporada; los rasgos, de sus últimos 5 partidos. */
  t("p0", relativa ? "LO MEJOR QUE TIENE · TEMPORADA" : "SUS FORTALEZAS · TEMPORADA");
  t("q0", "RASGOS DE SU PUESTO · ÚLTIMOS 5 PARTIDOS");
  const vf = ["drawbox=x=0:y=0:w=14:h=ih:color=0xC8A96B:t=fill", dt("p1", 80, 96, 60, "white"), dt("p2", 80, 176, 28, "0xC8A96B"), "drawbox=x=80:y=238:w=1120:h=2:color=0xC8A96B@0.6:t=fill"];
  if (fuertes.length) vf.push(dt("p0", 80, 270, 20, "0x8A96A3"));
  fuertes.slice(0, 3).forEach((f, i) => {
    t(`f${i}`, corta(f.nombre, 30));
    t(`g${i}`, relativa ? `la mitad mejor de su línea (${f.percentil} %)` : `mejor que el ${f.percentil} % de su línea`);
    vf.push(dt(`f${i}`, 80, 312 + i * 84, 30, "0xE6EBF0"), dt(`g${i}`, 80, 350 + i * 84, 19, "0x8A96A3"));
  });
  /*
  | Con 2 o 3 fortalezas, dos columnas. Con una o ninguna, los rasgos debajo a
  | todo lo ancho (antes la columna de la izquierda quedaba casi vacía).
  */
  const dosColumnas = fuertes.length >= 2;
  const x2 = dosColumnas ? 660 : 80;
  const y2 = dosColumnas || !fuertes.length ? 270 : 412;
  if (rasgos.length) vf.push(dt("q0", x2, y2, 20, "0x8A96A3"));
  const paso = dosColumnas || !fuertes.length ? 56 : 50;
  rasgos.slice(0, dosColumnas || !fuertes.length ? 5 : 4).forEach((r, i) => {
    t(`r${i}`, corta(r, dosColumnas ? 38 : 70));
    vf.push(`drawbox=x=${x2}:y=${y2 + 48 + i * paso}:w=8:h=8:color=0xC8A96B:t=fill`, dt(`r${i}`, x2 + 22, y2 + 40 + i * paso, 25, "0xE6EBF0"));
  });
  return ffmpeg(["-f", "lavfi", "-i", `color=c=0x0B0F14:s=1280x720:d=${PORTADA}:r=25`, "-vf", vf.join(","), ...SALIDA, "-t", String(PORTADA), "p.mp4"], dir);
}

/* Cada corte: el nombre, el capítulo en dorado y debajo qué es, el rival, la fecha y el minuto. */
async function corte(dir, n, hls, c, jugador, contra, salta = 0, dura = c.antes + c.despues) {
  const min = `${Math.floor(c.segundo / 60) + 1}'`;
  /* Sin capítulo (un clip editado de un documento viejo), el qué va arriba y no se repite abajo. */
  const arriba = c.titulo || c.que || "";
  fs.writeFileSync(path.join(dir, `a${n}.txt`), corta(arriba.toUpperCase(), 44));
  fs.writeFileSync(path.join(dir, `b${n}.txt`), corta(`${c.que && c.titulo ? `${c.que} · ` : ""}${contra ? `vs ${contra} · ` : ""}${c.fecha.split("-").reverse().slice(0, 2).join("/")} · ${min}`, 80));
  fs.writeFileSync(path.join(dir, `c${n}.txt`), jugador);
  const rotulo = [texto(`c${n}.txt`, 36, "h-200", 26, "white", 10), texto(`a${n}.txt`, 36, "h-142", 40, "0xC8A96B", 14), texto(`b${n}.txt`, 36, "h-76", 26, "0xD7DEE6", 10)].join(",");
  /* Con el jugador marcado, el rótulo va aparte y se pinta tras la marca, apagado en la pausa (01/12/2026; clips-comun.mjs). */
  c._rotulo = c.punto ? rotulo : null;
  const vf = c.punto ? ESCALA : `${ESCALA},${rotulo}`;
  return ffmpeg([...(salta ? ["-ss", String(salta)] : []), "-i", hls, "-t", String(dura), "-vf", vf, ...INTERMEDIO, `k${n}.mp4`], dir);
}

/* ------------------------------------------------------------------ */
/*  PRINCIPAL                                                          */
/* ------------------------------------------------------------------ */

/*
| --lunes (la jornada nocturna): el vídeo se hace la noche del lunes, con el
| Opta de la semana ya bajado (lunes 7:30): del lunes a las 8:00 al martes. Otro
| día sólo se sigue con un rival que el tope de tiempo dejó a medias.
*/
if (LUNES && !EQUIPO && !EDICION) {
  const madrid = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
  /* Desde el lunes a las 8:00 (la pasada de las 00:00 del lunes es la noche del DOMINGO, con el Opta viejo) hasta el martes entero (si el ordenador estaba apagado). */
  const dia = madrid.getDay();
  const nocheDelLunes = (dia === 1 && madrid.getHours() >= 8) || dia === 2;
  const aMedias = rivales.filter((r) => doc.equipos?.[r.teamId]?.completo === false);
  if (!nocheDelLunes && !aMedias.length) await fin(0, `hoy no toca: el vídeo de los jugadores rivales se hace la noche del lunes (${rivales.map((r) => r.equipo).join(", ")})`);
  if (!nocheDelLunes) rivales.splice(0, rivales.length, ...aMedias);
}

const guarda = async () => {
  doc.actualizado = new Date().toISOString();
  await guardaDoc(CLAVE, "opta", doc);
};

/* Las carpetas de pasadas que se cortaron sin llegar a fin() (el sistema las mata si falta memoria): fuera las de más de 1 h. */
for (const vieja of fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith("opta-jugador-"))) {
  const ruta = path.join(os.tmpdir(), vieja);
  try {
    if (Date.now() - fs.statSync(ruta).mtimeMs > 3_600_000) fs.rmSync(ruta, { recursive: true, force: true });
  } catch {
    /* otra pasada la está usando o ya no está */
  }
}
const tmp = (TMP = fs.mkdtempSync(path.join(os.tmpdir(), "opta-jugador-")));
if (FUENTE) fs.copyFileSync(FUENTE, path.join(tmp, "fuente.ttf"));

let hechos = 0;
/* De quién son (02/12/2026): el aviso de la app dice el nombre, no sólo «1 vídeos nuevos». */
const nombresHechos = [];
let iguales = 0;
let fallos = 0;
let sinFortaleza = 0;
let borrados = 0;
let liberados = 0;
let editados = 0;
let marcadosTotal = 0;

/* Los tipos de Opta en que el balón es suyo seguro: con ellos se aprende su camiseta (sólo la lupa automática). */
const CON_BALON = new Set(["Pass", "TakeOn", "Goal", "AttemptSaved", "Miss", "Post"]);

/** Los fotogramas de un jugador que ya no hacen falta (los que no están en `quedan`), fuera de B2. */
async function borraFotos(j, quedan = new Set()) {
  let bytes = 0;
  for (const [clave, ruta] of Object.entries(j?.fotos ?? {})) {
    if (quedan.has(clave)) continue;
    if (!VER) bytes += (await b2.borraVersiones(ruta, { todas: true }).catch(() => ({ bytes: 0 }))).bytes;
    delete j.fotos[clave];
  }
  return bytes;
}

/** La firma: la versión del montaje y lo que cambia el vídeo (con edición, la de lib/clips-edicion.ts). */
const firmaDe = (cortes, edicion) =>
  crypto
    .createHash("sha1")
    .update(edicion ? `${VERSION};ed2;${E.firmaEdicion(edicion.cortes)}` : `${VERSION};${cortes.map((c) => `${c.partido}|${c.parte}|${c.segundo}|${c.fortaleza}|${c.que}`).join(";")}`)
    .digest("hex")
    .slice(0, 16);

/**
 * EL MONTAJE DE UN JUGADOR (automático o editado). Corta de Opta cada clip,
 * guarda su fotograma, pinta la marca del analista (la automática sólo con
 * --lupa-auto), pone la carátula y la portada, lo junta y lo sube a B2. Si sale,
 * deja el jugador al día en el documento; si no, sólo sus fotogramas.
 * `cortes` llevan los segundos de verdad (antes/después del momento de Opta).
 */
async function monta({ id, nombre, teamId, equipo, partidos, ficha, cortes, firma, portadaDe, edad, minimo, quedanFotos }) {
  for (const viejo of fs.readdirSync(tmp)) if (viejo !== "fuente.ttf") fs.rmSync(path.join(tmp, viejo), { force: true });
  const previo = doc.jugadores[id] ?? {};
  const fotos = { ...(previo.fotos ?? {}) };
  const carpeta = `privado/opta-jugador/${teamId}`;
  /* Un clip editado puede ser de un partido que ya no está entre sus 5 últimos: entonces trae su fecha y su rival. */
  const partidoDe = (pid) => partidos.find((p) => p.partido === pid) ?? cortes.find((c) => c.partido === pid && c.fecha) ?? null;

  /*
  | EL RELOJ DE CADA CORTE (26/11/2026): Opta entrega cada clip adelantado una
  | cantidad distinta (3-7 s), así que se pide un tramo de sobra, se lee el
  | reloj del marcador y se corta en el segundo exacto (scripts/clips-comun.mjs).
  */
  const brutos = await pideBrutos({ dir: tmp, cortes, pide: (c, a, d) => opta.video({ partido: c.partido, fecha: partidoDe(c.partido)?.fecha, parte: c.parte, segundo: c.segundo, tipo: c.tipo }, a, d) });
  const salta = await saltos({ dir: tmp, brutos });
  const cortados = [];
  for (const [i, b] of brutos.entries()) {
    const { c, n } = b;
    const p = partidoDe(c.partido);
    const clave = claveCorte(c);
    /* El fotograma del instante de la acción: la imagen en la que el analista toca al jugador. */
    if (!fotos[clave]) {
      const jpg = await fotograma({ dir: tmp, bruto: b.bruto, en: salta[i] + c.antes, salida: `f${n}.jpg` });
      if (jpg) {
        const ruta = rutaFoto(`${carpeta}/${id}`, clave);
        try {
          await b2.sube(ruta, jpg, "image/jpeg");
          fotos[clave] = ruta;
        } catch (e) {
          console.log(`      fotograma sin subir (${e?.message || e})`);
        }
      }
    }
    const paraCorte = { ...c, fecha: p?.fecha ?? "" };
    const error = await corte(tmp, n, b.bruto, paraCorte, nombre, p?.rival ?? "", salta[i], c.antes + c.despues);
    fs.rmSync(path.join(tmp, b.bruto), { force: true });
    if (error) {
      console.log(`      ${c.titulo ?? c.que} ${Math.floor(c.segundo / 60) + 1}': ${error.split(/\r?\n/)[0]}`);
      continue;
    }
    cortados.push({ c, n, k: `k${n}.mp4`, m: `m${n}.mp4`, rotulo: paraCorte._rotulo });
  }

  await marcaYComprime({ dir: tmp, cortados, nombre, lupaAuto: LUPA_AUTO, mideLupa: MIDE_LUPA, conBalon: (c) => CON_BALON.has(c.tipo) });
  const piezas = [];
  const buenos = [];
  for (const x of cortados) {
    const real = await duracion(tmp, x.m);
    if (real != null && real < 1) continue;
    piezas.push(x.m);
    const { c } = x;
    /* Sin fecha ni rival: salen de los partidos del equipo (normalizaClipsJugador los repone). */
    buenos.push({
      partido: c.partido, parte: c.parte, segundo: c.segundo, tipo: c.tipo, fortaleza: c.fortaleza, ...(c.titulo ? { titulo: c.titulo } : {}), que: c.que,
      antes: c.antes, despues: c.despues, dura: real != null ? Math.round(real * 100) / 100 : c.antes + c.despues,
      ...(x.marca?.marcado ? { marcado: x.marca.quien ?? "auto", tMarca: c.punto?.t ?? 0 } : {}),
    });
  }
  const marcados = buenos.filter((c) => c.marcado).length;

  const guardaFotos = () => {
    if (doc.jugadores[id]) doc.jugadores[id].fotos = fotos;
  };
  if (buenos.length < minimo) {
    guardaFotos();
    return { ok: false, texto: `sin vídeo bastante en Opta (${buenos.length} clips)` };
  }

  /* La portada: sus fortalezas con su percentil y los rasgos (primero los que salen en el vídeo). */
  const errPortada = await portada(tmp, nombre, `${equipo} · ${portadaDe.rol} · sus últimos ${partidos.length} partidos`, portadaDe.fuertes, portadaDe.lineas, portadaDe.relativa);
  /* La carátula del club (la de la ficha de /rivals: hoja RIVALES y rivals:stats), 3 s antes de todo. */
  hojaRivales ??= await leeHojaRivales();
  const jpeg = await caratulaJpeg(datosRival({ hoja: hojaRivales, statsDoc: docs["rivals:stats"], equipo, nombre, rol: portadaDe.rol, edad }));
  let conCaratula = false;
  if (jpeg) {
    fs.writeFileSync(path.join(tmp, "caratula.jpg"), jpeg);
    conCaratula = !(await ffmpeg(["-loop", "1", "-framerate", "25", "-i", "caratula.jpg", "-t", String(CARATULA), "-vf", ESCALA, ...SALIDA, "c.mp4"], tmp));
  }
  const lista = [...(conCaratula ? ["c.mp4"] : []), ...(errPortada ? [] : ["p.mp4"]), ...piezas].map((p) => `file '${p}'`).join("\n");
  fs.writeFileSync(path.join(tmp, "lista.txt"), lista);
  const errJunta = await ffmpeg(["-f", "concat", "-safe", "0", "-i", "lista.txt", "-c", "copy", "-movflags", "+faststart", "final.mp4"], tmp);
  if (errJunta) {
    guardaFotos();
    return { ok: false, texto: `no se ha podido juntar: ${errJunta.split("\n")[0]}` };
  }

  const datos = fs.readFileSync(path.join(tmp, "final.mp4"));
  const ruta = `${carpeta}/${id}.mp4`;
  let url;
  try {
    url = await b2.sube(ruta, datos, "video/mp4");
  } catch (e) {
    guardaFotos();
    return { ok: false, texto: `no se pudo subir a B2 (${e?.message || e})` };
  }
  /* La versión anterior de este vídeo, fuera ya (no esperar a la regla del bucket). */
  const viejas = await b2.borraVersiones(ruta).catch((e) => (console.log(`      (no se han podido borrar las versiones viejas: ${e.message})`), { borradas: 0, bytes: 0 }));
  liberados += viejas.bytes;

  const tapa = (conCaratula ? CARATULA : 0) + (errPortada ? 0 : PORTADA);
  doc.jugadores[id] = {
    ...ficha, fotos, url, ruta, bytes: datos.length, firma, en: new Date().toISOString(), portada: tapa,
    segundos: Math.round(tapa + buenos.reduce((s, c) => s + c.dura, 0)), cortes: buenos,
  };
  /* Los fotogramas que ya no salen en ningún sitio (ni en el vídeo ni en la edición), fuera. */
  liberados += await borraFotos(doc.jugadores[id], new Set([...(quedanFotos ?? []), ...buenos.map(claveCorte)]));
  marcadosTotal += marcados;
  const texto = `${buenos.length} clips, ${doc.jugadores[id].segundos} s${marcados ? `, ${marcados} con el jugador marcado` : ""}`;
  console.log(`      ${(datos.length / 1e6).toFixed(1)} MB · ${texto}${viejas.borradas ? ` (${viejas.borradas > 1 ? `borradas ${viejas.borradas} versiones viejas` : "borrada 1 versión vieja"}, ${(viejas.bytes / 1e6).toFixed(1)} MB)` : ""}`);
  return { ok: true, texto };
}

/** Monta y apunta cómo fue; la sesión de Opta caducada corta la pasada (código 8). */
async function montaYApunta(args, edicion) {
  let res;
  try {
    res = await monta(args);
  } catch (e) {
    if (!e.sesion) throw e;
    await guarda();
    opta.cierra();
    await fin(8, `la sesión de Opta ha caducado tras ${hechos} vídeos: entra en ProVision en el Chrome de Opta del club`);
  }
  if (edicion?.pedidoEn && doc.jugadores[args.id]) {
    doc.jugadores[args.id].montaje = { pedidoEn: edicion.pedidoEn, en: new Date().toISOString(), ok: res.ok, texto: res.texto };
  }
  if (res.ok) {
    hechos++;
    if (args.nombre) nombresHechos.push(args.nombre);
  }
  else {
    fallos++;
    console.log(`      ${res.texto}`);
  }
  if (edicion) editados++;
  /* Al documento cada 4 vídeos (y al final): no reescribirlo entero tras cada uno. */
  if (res.ok && hechos % 4 === 0 && !VER) await guarda();
  return res;
}

/* Los rasgos de la portada: primero los que salen en el vídeo; fuera los de forma reciente. */
const lineasDe = (rasgos, enVideo) => [...rasgos.filter((x) => enVideo(x)), ...rasgos.filter((x) => !enVideo(x) && !x.reciente)].map((x) => x.titulo);

/*
| --edicion (el encargo `clips-video`, «Volver a montar»): sólo los jugadores
| con un pedido sin atender, con SU lista. La portada y la carátula salen de lo
| que ya hay en el documento; Opta sólo para el vídeo de cada clip.
*/
for (const id of pendientes) {
  const ed = ediciones[id];
  const previo = doc.jugadores[id];
  const equipoDoc = previo ? doc.equipos[previo.teamId] : null;
  const responde = (ok, texto) => {
    if (previo) previo.montaje = { pedidoEn: ed.pedidoEn, en: new Date().toISOString(), ok, texto };
    console.log(`  · ${previo?.nombre ?? id}: ${texto}`);
    if (!ok) fallos++;
    editados++;
  };
  if (!previo || !equipoDoc) {
    responde(false, "ese jugador ya no está en el vídeo de los rivales (el rival dejó de ser el próximo)");
    continue;
  }
  /* El capítulo de cada clip, si la edición no lo trae: el nombre de su fortaleza o rasgo. */
  const titulos = new Map([...(previo.fortalezas ?? []).map((x) => [x.clave, x.nombre]), ...(previo.rasgos ?? []).map((x) => [x.clave, x.titulo])]);
  const cortes = E.enVideo(ed.cortes).map((c) => ({ ...c, titulo: c.titulo || titulos.get(c.fortaleza) || "" }));
  if (!cortes.length) {
    responde(false, "no queda ningún clip en el vídeo");
    continue;
  }
  /* 01/12/2026 (el analista: «quita el tope de 2 min, no pasa nada porque sea un pelín más»): lo editado se monta aunque pase de 2 min. */
  const firma = firmaDe(cortes, ed);
  if (!REHACER && previo.firma === firma && previo.url) {
    iguales++;
    responde(true, "sin cambios: el vídeo ya era así");
    continue;
  }
  console.log(`  · ${previo.nombre} (${previo.equipo}): ${cortes.length} clips editados, ${E.duracionPrevista(ed.cortes, E.PORTADA_RIVAL)} s previstos, ${cortes.filter((c) => c.punto).length} con el jugador marcado`);
  if (VER) continue;
  const fuertes = (previo.fortalezas ?? []).slice(0, 3).map((x) => ({ nombre: x.nombre, percentil: x.percentil }));
  const { url: _u, ruta: _r, bytes: _b, firma: _f, en: _e, portada: _p, segundos: _s, cortes: _c, montaje: _m, ...ficha } = previo;
  void [_u, _r, _b, _f, _e, _p, _s, _c, _m];
  /* Los candidatos que el analista ya ha metido en la lista dejan de ofrecerse. */
  const enLista = new Set(ed.cortes.map((c) => c.clave));
  ficha.candidatos = (ficha.candidatos ?? []).filter((c) => !enLista.has(c.clave));
  await montaYApunta(
    {
      id, nombre: previo.nombre, teamId: previo.teamId, equipo: previo.equipo, partidos: equipoDoc.partidos ?? [], ficha, cortes, firma, minimo: 1,
      portadaDe: { fuertes, lineas: lineasDe(previo.rasgos ?? [], (x) => x.enVideo), relativa: fuertes.length > 0 && (previo.fortalezas ?? []).slice(0, 3).every((x) => x.relativa), rol: previo.rol || previo.puesto },
      edad: infoJugador.get(id)?.Age, quedanFotos: ed.cortes.map((c) => c.clave),
    },
    ed,
  );
}

for (const r of rivales) {
  let eventos;
  try {
    console.log(`\n${r.equipo}: acciones de sus últimos ${r.partidos.length} partidos…`);
    eventos = await eventosDe(r.partidos);
  } catch (e) {
    if (e.sesion) {
      await guarda();
      opta.cierra();
      await fin(8, "la sesión de Opta ha caducado: entra en ProVision en el Chrome de Opta del club");
    }
    console.log(`  no se han podido leer: ${e.message}`);
    fallos++;
    continue;
  }

  /* Sus jugadores: de su equipo en Opta, con 90' o más y alguna acción en esos partidos. Por minutos. */
  const conAcciones = new Set(eventos.map((e) => e.jugadorId));
  const delEquipo = new Set(jugadoresOpta.filter((f) => String(f.teamId) === r.teamId).map((f) => String(f.playerId)));
  const suyos = jugadoresOpta
    .filter((f) => String(f.teamId) === r.teamId && conAcciones.has(String(f.playerId)) && (Number(temporadaDe.get(String(f.playerId))?.Min) || 0) >= MIN_MINUTOS_VIDEO)
    /*
    | 08/12/2026, el analista: «en clips del rival faltan jugadores del Zaragoza;
    | sobre todo delanteros, extremos y mediapuntas, tienen que estar todos».
    | Iban sólo por minutos y el tope de la noche dejaba fuera a los de arriba
    | (Delgado, Pau Sans, Espiau, Saidu, Cuenca). Ahora van primero los de
    | ataque (delantero, extremo, mediapunta, interior de banda) y después el
    | resto, cada grupo por minutos.
    */
    .sort((a, b) => ataque(b) - ataque(a) || (Number(temporadaDe.get(String(b.playerId))?.Min) || 0) - (Number(temporadaDe.get(String(a.playerId))?.Min) || 0));
  const ctx = contexto(eventos, delEquipo);

  /* completo: false hasta pasar por todos; si el tope corta, la noche siguiente sigue con él (--lunes). */
  doc.equipos[r.teamId] = { nombre: r.equipo, partidos: r.partidos, revisado: new Date().toISOString(), jugadores: suyos.map((f) => String(f.playerId)), completo: false };
  let cortado = false;
  console.log(`  ${eventos.length} acciones; ${suyos.length} jugadores con ${MIN_MINUTOS_VIDEO}' o más`);

  for (const f of suyos) {
    if (hechos >= MAX_JUGADORES) {
      cortado = true;
      break;
    }
    /* Tope de tiempo por noche (--minutos, 100 por defecto): lo que falte, la noche siguiente. */
    if (Date.now() - INICIO > TOPE_MIN * 60_000) {
      console.log(`  (tope de ${TOPE_MIN} min: lo que falta, la próxima pasada)`);
      cortado = true;
      break;
    }
    const id = String(f.playerId);
    const nombre = String(f.jugador);
    if (SOLO && !SOLO.some((x) => sinTildes(nombre).includes(x))) continue;
    const fortalezas = fortalezasDe(id);
    const pie = { right: "derecho", left: "izquierdo", both: "los dos" }[String(temporadaDe.get(id)?.PrefFoot ?? "").toLowerCase()] ?? null;
    const { grupo, posicion, rasgos } = rasgosDe(id, ctx, pie === "los dos" ? null : pie);
    /*
    | Temporada contra últimos 5 (25/11/2026): si un rasgo desmiente una de sus
    | fortalezas (Juego aéreo de la temporada y «por arriba gana el 29 %» en
    | estos 5), se queda en la ficha como forma reciente, con las dos cifras,
    | pero sin capítulo ni línea en la portada: el vídeo no se contradice.
    */
    const mostradas = new Map(fortalezas.slice(0, 5).map((x) => [x.F.clave, x]));
    for (const x of rasgos) {
      const fz = x.contra ? mostradas.get(x.contra) : null;
      if (!fz) continue;
      x.reciente = true;
      x.cortes = [];
      x.texto += `. Ojo: en la temporada «${fz.F.nombre}» es una de sus fortalezas (mejor que el ${fz.percentil} % de su línea por 90'); en estos 5 partidos le va peor`;
    }
    const { cortes: automaticos, capitulos, candidatos } = cortesDe(fortalezas, rasgos, eventos.filter((e) => e.jugadorId === id), r.partidos, ctx);
    /* Con edición del analista, manda su lista (29/11/2026); los candidatos siguen saliendo de Opta. */
    const ed = ediciones[id]?.cortes.length ? ediciones[id] : null;
    const titulos = new Map([...fortalezas.map((x) => [x.F.clave, x.F.nombre]), ...rasgos.map((x) => [x.clave, x.titulo])]);
    const cortes = ed ? E.enVideo(ed.cortes).map((c) => ({ ...c, titulo: c.titulo || titulos.get(c.fortaleza) || "" })) : automaticos;
    const enVideo = new Set(capitulos.flatMap((c) => [c.clave, c.tema].filter(Boolean)));
    const enLista = new Set((ed?.cortes ?? cortes).map(claveCorte));
    const ficha = {
      nombre, teamId: r.teamId, equipo: r.equipo, puesto: PUESTO_OPTA[String(f.puesto ?? "")] ?? String(f.puesto ?? ""), minutos: Number(temporadaDe.get(id)?.Min) || 0,
      /* El puesto en sus últimos partidos (el que manda en los rasgos), si no es el de la temporada. */
      rol: PUESTO_OPTA[posicion] ?? NOMBRE_GRUPO[grupo],
      fortalezas: fortalezas.slice(0, 5).map((x) => ({ clave: x.F.clave, nombre: x.F.nombre, percentil: x.percentil, por90: x.por90, relativa: x.relativa, enVideo: enVideo.has(x.F.clave) })),
      /* Primero los que tienen capítulo (así cada capítulo del vídeo tiene su rasgo en la tarjeta, con el mismo título). */
      rasgos: [...rasgos.filter((x) => enVideo.has(x.clave)), ...rasgos.filter((x) => !enVideo.has(x.clave))]
        .slice(0, 7)
        .map((x) => ({ clave: x.clave, titulo: x.titulo, texto: x.texto, enVideo: enVideo.has(x.clave), ...(x.reciente ? { reciente: true } : {}) })),
      /* «Pedir más clips» (29/11/2026): lo que no entró, sin lo que ya está en la lista. */
      candidatos: candidatos.filter((c) => !enLista.has(c.clave)),
    };

    if (!ed && cortes.length < 2) {
      sinFortaleza++;
      const { cortes: _c, url: _u, ...resto } = doc.jugadores[id] ?? {};
      void _c;
      void _u;
      doc.jugadores[id] = { ...resto, ...ficha, sinVideo: fortalezas.length || rasgos.length ? "pocas acciones que enseñar en sus últimos partidos" : "ninguna métrica en la mitad mejor de su línea ni rasgo con muestra" };
      if (resto.ruta && !VER) await b2.borraVersiones(resto.ruta, { todas: true }).catch(() => {});
      liberados += await borraFotos(doc.jugadores[id]);
      delete doc.jugadores[id].ruta;
      console.log(`  · ${nombre}: sin vídeo (${doc.jugadores[id].sinVideo})`);
      continue;
    }
    /* La firma, en hash corto: la versión del montaje y los cortes elegidos (o lo editado). */
    const firma = firmaDe(cortes, ed);
    const previo = doc.jugadores[id];
    if (!REHACER && previo?.firma === firma && previo?.url) {
      doc.jugadores[id] = { ...previo, ...ficha };
      if (ed && E.montajePendiente(ed, previo.montaje)) doc.jugadores[id].montaje = { pedidoEn: ed.pedidoEn, en: new Date().toISOString(), ok: true, texto: "sin cambios: el vídeo ya era así" };
      iguales++;
      continue;
    }

    const segundos = CARATULA + PORTADA + cortes.reduce((s, c) => s + c.antes + c.despues, 0);
    console.log(`  · ${nombre} (${ficha.rol}): ${ed ? "editado a mano" : capitulos.map((c) => c.titulo).join(" | ")} · ${cortes.length} cortes, ${segundos} s`);
    if (VER) {
      console.log(`      fortalezas: ${fortalezas.slice(0, 5).map((x) => `${x.F.nombre} p${x.percentil}`).join(", ") || "ninguna"}`);
      for (const x of rasgos) console.log(`      - ${x.reciente ? "(forma reciente) " : ""}${x.titulo}: ${x.texto}`);
      for (const c of cortes) console.log(`      · [${c.titulo}] ${c.que} — ${r.partidos.find((p) => p.partido === c.partido)?.rival ?? ""} ${Math.floor(c.segundo / 60) + 1}'`);
      console.log(`      candidatos para «Pedir más clips»: ${ficha.candidatos.length}`);
      continue;
    }

    /* Para que el montaje no tire lo que ya tenía (fotogramas, montaje anterior). */
    if (previo) doc.jugadores[id] = { ...previo, ...ficha };
    const fuertes = fortalezas.slice(0, 3).map((x) => ({ nombre: x.F.nombre, percentil: x.percentil }));
    await montaYApunta(
      {
        id, nombre, teamId: r.teamId, equipo: r.equipo, partidos: r.partidos, ficha: { ...ficha, ...(previo?.montaje ? { montaje: previo.montaje } : {}) }, cortes, firma, minimo: ed ? 1 : 2,
        portadaDe: { fuertes, lineas: lineasDe(rasgos, (x) => enVideo.has(x.clave)), relativa: fortalezas.length > 0 && fortalezas.every((x) => x.relativa), rol: ficha.rol || ficha.puesto },
        edad: infoJugador.get(id)?.Age, quedanFotos: ed ? ed.cortes.map((c) => c.clave) : [],
      },
      ed,
    );
  }
  doc.equipos[r.teamId].completo = !cortado;

  /* Los que ya no están en su lista (bajas, menos de 360'), fuera con su vídeo y sus fotogramas. */
  if (!cortado && !VER) {
    const siguen = new Set(doc.equipos[r.teamId].jugadores);
    for (const [id, j] of Object.entries(doc.jugadores)) {
      if (j.teamId !== r.teamId || siguen.has(id)) continue;
      if (j.ruta) liberados += (await b2.borraVersiones(j.ruta, { todas: true }).catch(() => ({ bytes: 0 }))).bytes;
      liberados += await borraFotos(j);
      delete doc.jugadores[id];
      borrados++;
    }
  }
}

/*
| Los equipos que ya no son próximo rival, fuera (vídeo y fotogramas incluidos,
| todas sus versiones). 09/12/2026 (el analista, espacio de B2): en cuanto se
| ha jugado contra ellos (un partido del calendario contra ese equipo ya
| pasado, posterior a la semana antes de prepararlo); si no, a los 10 días.
*/
const vigentes = new Set(rivales.map((r) => r.teamId));
const hace10 = Date.now() - 10 * 864e5;
const jugadoContra = (teamId, revisado) =>
  (docs["castilla:calendario"]?.partidos ?? []).some((p) => {
    const dia = String(p.cuando ?? "").slice(0, 10);
    if (!dia || dia >= hoy) return false;
    if (Date.parse(dia) < Date.parse(revisado ?? 0) - 7 * 864e5) return false;
    const otro = /castilla/i.test(p.local) ? p.visitante : p.local;
    return casaEquipo(otro, equiposOpta) === teamId;
  });
if (!VER && !EQUIPO && !EDICION) {
  for (const [teamId, e] of Object.entries(doc.equipos)) {
    if (vigentes.has(teamId) || (Date.parse(e.revisado ?? 0) > hace10 && !jugadoContra(teamId, e.revisado))) continue;
    for (const [id, j] of Object.entries(doc.jugadores)) {
      if (j.teamId !== teamId) continue;
      if (j.ruta) liberados += (await b2.borraVersiones(j.ruta, { todas: true }).catch(() => ({ bytes: 0 }))).bytes;
      liberados += await borraFotos(j);
      delete doc.jugadores[id];
      borrados++;
    }
    delete doc.equipos[teamId];
  }
}

if (!VER) await guarda();
opta.cierra();
fs.rmSync(tmp, { recursive: true, force: true });

await fin(
  fallos && !hechos && !iguales ? 1 : 0,
  `${VER ? "(--ver, sin bajar nada) " : ""}${EDICION ? "vídeos editados de jugadores rivales" : rivales.map((r) => r.equipo).join(" y ")}: ${hechos} vídeos nuevos${EDICION && nombresHechos.length ? ` (${nombresHechos.join(", ")})` : ""}, ${iguales} sin cambios${EDICION ? "" : `, ${sinFortaleza} sin vídeo`}${fallos ? `, ${fallos} fallos` : ""}${editados && !EDICION ? `, ${editados} con la edición del analista` : ""}${marcadosTotal ? `, ${marcadosTotal} clips con el jugador marcado` : ""}${borrados ? `; ${borrados} jugadores que ya no tocan borrados` : ""}${liberados ? `; ${(liberados / 1e6).toFixed(1)} MB liberados en B2` : ""}; documento de ${(JSON.stringify(doc).length / 1024).toFixed(0)} KB`,
);

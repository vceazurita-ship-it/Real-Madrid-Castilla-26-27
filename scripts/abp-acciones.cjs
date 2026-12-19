/**
 * LO MEJOR A BALÓN PARADO DE CADA JORNADA, EN UN JSON PEQUEÑO (25/10/2026)
 *
 * `scripts/wyscout-abp-acciones.mjs` deja en `.cache/wyscout/abp-acciones/`
 * los remates y los saques de cada partido de la temporada (Primera RFEF,
 * LaLiga EA Sports, Segunda, Premier y Champions), tal y como los da Wyscout. Esto los convierte
 * en acciones a balón parado —córner, falta, falta directa, saque de banda
 * largo y penalti que acaban en remate— y, por competición y jornada, se queda
 * con las cinco mejores: primero los goles (los de penalti detrás de los
 * demás), luego por xG y, a igualdad, el remate a puerta.
 *
 *   node scripts/abp-acciones.cjs
 *
 * Sale `public/data/abp-acciones.json`, que lee /laboratorio/abp («Lo mejor de
 * cada jornada»). Lo que no consta no se escribe: una acción sin lanzador
 * conocido no lleva `lz`, sin xG no lleva `xg`, sin coordenadas no lleva
 * puntos.
 *
 * Igual que `abp-ligas.cjs`: si la carpeta no está (Vercel), se conserva el
 * JSON anterior; una competición sin carpeta se queda como estaba. Y no tumba
 * la compilación si algo falla.
 *
 * EL VÍDEO (25/10/2026). `scripts/abp-videos-youtube.mjs` deja en
 * `.cache/abp-videos/<fuente>/<id>.json` el resumen oficial de YouTube de cada
 * partido. Cada competición lleva `videos` (id del partido → vídeo y canal) y
 * una acción lleva `vt` (segundo del resumen) sólo si una marca del vídeo
 * —capítulo o línea con minuto de la descripción— la nombra sin duda. Sin
 * resumen, el partido no sale en `videos` y la tarjeta no enseña el botón.
 */
const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");

/* La caché de Wyscout vive en el repositorio principal; en un worktree se apunta con ABP_CACHE_RAIZ. */
const RAIZ_CACHE = process.env.ABP_CACHE_RAIZ || RAIZ;

const ORIGEN = path.join(RAIZ_CACHE, ".cache", "wyscout", "abp-acciones");

const VIDEOS = path.join(RAIZ_CACHE, ".cache", "abp-videos");

const SALIDA = path.join(RAIZ, "public", "data", "abp-acciones.json");

/** TODAS las acciones (para «Patrones que más rinden»), en un JSON aparte que sólo se pide al abrir esa vista. */
const SALIDA_TODAS = path.join(RAIZ, "public", "data", "abp-acciones-todas.json");

/*
| GOLES A BALÓN PARADO (19/12/2026) — /abp-goles. Cada gol a balón parado de
| cada competición (minuto, goleador, lanzador, tipo, partido y su resumen) y,
| por equipo, lo que hace y encaja a balón parado. Pequeño (sólo goles), para
| no tener que bajar las 2 MB de todas las acciones.
*/
const SALIDA_GOLES = path.join(RAIZ, "public", "data", "abp-goles.json");

/** Cuántas por jornada. */
const TOP = 5;

/** Las competiciones de la pantalla, en este orden, y de qué carpeta sale cada una. */
const COMPETICIONES = [
  { slug: "primera-rfef-g2", nombre: "Primera RFEF · Grupo 2", corto: "1.ª RFEF G2", fuente: "primera-rfef", grupo: "primera-rfef-g2" },
  { slug: "primera-rfef-g1", nombre: "Primera RFEF · Grupo 1", corto: "1.ª RFEF G1", fuente: "primera-rfef", grupo: "primera-rfef-g1" },
  { slug: "laliga", nombre: "LaLiga EA Sports", corto: "LaLiga", fuente: "laliga" },
  { slug: "segunda", nombre: "Segunda División", corto: "LaLiga Hypermotion", fuente: "segunda" },
  { slug: "premier-league", nombre: "Premier League", corto: "Premier", fuente: "premier-league" },
  { slug: "champions", nombre: "UEFA Champions League", corto: "Champions", fuente: "champions" },
  { slug: "serie-a", nombre: "Serie A", corto: "Serie A", fuente: "serie-a" },
  { slug: "bundesliga", nombre: "Bundesliga", corto: "Bundesliga", fuente: "bundesliga" },
  { slug: "ligue-1", nombre: "Ligue 1", corto: "Ligue 1", fuente: "ligue-1" },
];

/* --------------------------- UNA ACCIÓN --------------------------- */

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

/** El tipo de saque que busca cada clase de acción entre los eventos de ABP. */
const SAQUE = { corner: "corner", falta: "any_free_kick", banda: "throw_in" };

/** De qué clase es un remate a balón parado (o null si no lo es). */
function tipoDe(tiro) {
  const t = new Set(tiro.types || []);

  if (t.has("penalty")) return "penalti";

  if (t.has("free_kick_shot") || t.has("direct_free_kick")) return "directa";

  if (t.has("shot_after_corner")) return "corner";

  if (t.has("shot_after_free_kick")) return "falta";

  if (t.has("shot_after_throw_in")) return "banda";

  /*
  | Wyscout sólo marca «shot_after_…» cuando el remate llega enseguida. Un
  | córner en corto o una falta lateral que acaba en remate a los diez
  | segundos se reconoce por la posesión: empezó en ese saque y no hace mucho.
  */
  const primero = tiro.possession && tiro.possession.firstEvent;

  if (!primero || !Array.isArray(primero.types) || tiro.eventSec - primero.eventSec > 25) return null;

  if (primero.types.includes("corner")) return "corner";

  if (primero.types.includes("any_free_kick")) return "falta";

  if (primero.types.includes("throw_in")) return "banda";

  return null;
}

function resultadoDe(tiro) {
  const t = new Set(tiro.types || []);

  if (t.has("goal")) return "gol";

  if (t.has("shot_on_post")) return "palo";

  if (t.has("shot_on_goal")) return "puerta";

  if (t.has("blocked_shot")) return "bloqueado";

  return "fuera";
}

/** El saque del que sale el remate: el último de su clase, del mismo equipo, en los 30 s de antes. */
function saqueDe(tiro, tipo, saques) {
  if (tipo === "penalti" || tipo === "directa") return tiro;

  const clase = SAQUE[tipo];

  const primero = tiro.possession && tiro.possession.firstEvent;

  const candidatos = saques.filter(
    (s) =>
      (s.types || []).includes(clase) &&
      s.teamId === tiro.teamId &&
      s.half === tiro.half &&
      s.eventSec <= tiro.eventSec + 0.5 &&
      tiro.eventSec - s.eventSec <= 30,
  );

  /* Si la posesión dice cuál fue, ése. */
  const exacto = primero && candidatos.find((s) => String(s.id) === String(primero.id));

  if (exacto) return exacto;

  return candidatos.sort((a, b) => b.eventSec - a.eventSec)[0] || null;
}

const nombre = (e) => (e && e.player && e.player.shortName ? String(e.player.shortName).trim() : "");

/** Un punto de Wyscout (0-100) que valga: 0,0 es «no consta». */
const punto = (x, y) => (Number.isFinite(x) && Number.isFinite(y) && !(x === 0 && y === 0) ? [r1(x), r1(y)] : null);

/** Donde cae un saque: además, 100,100 es «fue a portería» (el final de un tiro), no un sitio. */
const caidaDe = (x, y) => (x === 100 && y === 100 ? null : punto(x, y));

/*
| Los toques entre el saque y el remate (27/10/2026), para dibujar la acción
| tal como fue: córner en corto, prolongación, despeje que vuelve… Cada uno,
| [x, y, jugador] y un 1 detrás si lo toca el rival. Wyscout da las
| coordenadas de cada equipo hacia SU portería: las del rival se giran.
| Un duelo se apunta dos veces (uno por jugador) en el mismo sitio: se queda
| uno, el que no es sólo el duelo (el pase o el despeje) o el del que ataca.
*/
const SIN_BALON = /^(infraction|foul|offside|game_interruption|substitution|yellow_card|red_card)$/;

const MAX_PASOS = 10;

function pasosEntre(jugadas, saque, tiro) {
  if (!Array.isArray(jugadas)) return [];

  const tramo = jugadas.filter(
    (e) =>
      e.half === tiro.half &&
      e.eventSec > saque.eventSec &&
      e.eventSec < tiro.eventSec &&
      String(e.id) !== String(saque.id) &&
      String(e.id) !== String(tiro.id) &&
      !(e.types || []).some((t) => SIN_BALON.test(t)),
  );

  const pasos = [];

  for (const e of tramo) {
    const rival = e.teamId !== tiro.teamId;

    const p = rival ? punto(100 - e.x, 100 - e.y) : punto(e.x, e.y);

    if (!p) continue;

    const paso = { p, j: nombre(e), rival, seg: e.eventSec, soloDuelo: (e.types || []).every((t) => /duel|^action$|^touch/.test(t)) };

    const previo = pasos.at(-1);

    if (previo && paso.seg - previo.seg < 0.8 && Math.hypot((paso.p[0] - previo.p[0]) * 1.05, (paso.p[1] - previo.p[1]) * 0.68) < 3) {
      const mejor = previo.soloDuelo !== paso.soloDuelo ? (previo.soloDuelo ? paso : previo) : previo.rival ? paso : previo;

      pasos[pasos.length - 1] = mejor;

      continue;
    }

    pasos.push(paso);
  }

  /* Si son demasiados no es la acción del saque: se quedan los últimos. */
  return pasos.slice(-MAX_PASOS).map((x) => (x.rival ? [x.p[0], x.p[1], x.j, 1] : [x.p[0], x.p[1], x.j]));
}

function accionesDe(partido) {
  const tiros = Array.isArray(partido.tiros) ? partido.tiros : [];

  const saques = Array.isArray(partido.abp) ? partido.abp : [];

  const info = partido.partido || {};

  const equipos = new Map([info.teamA, info.teamB].filter(Boolean).map((e) => [Number(e.id), e.name]));

  const acciones = [];

  for (const tiro of tiros) {
    const tipo = tipoDe(tiro);

    if (!tipo) continue;

    const saque = saqueDe(tiro, tipo, saques);

    const marcado = new Set(tiro.types || []);

    const deWyscout = marcado.has("shot_after_corner") || marcado.has("shot_after_free_kick") || marcado.has("shot_after_throw_in");

    /* Una falta en su campo que acaba en remate es una jugada, no un balón parado. */
    if (tipo === "falta" && saque && saque !== tiro && saque.x < 55 && !deWyscout) continue;

    /*
    | Banda: sólo los saques LARGOS (los que caen dentro del área o pasan de
    | 25 m). Sin el saque delante no se puede saber, y no se cuenta.
    */
    if (tipo === "banda" && (!saque || !((saque.rX >= 83 && saque.rY > 18 && saque.rY < 82) || saque.length >= 25))) continue;

    const a = {
      t: tipo,
      r: resultadoDe(tiro),
      min: tiro.minute,
      seg: Math.round(tiro.eventSec),
      parte: tiro.half,
    };

    const equipo = equipos.get(Number(tiro.teamId));

    if (equipo) a.eq = equipo;

    const rival = [...equipos].find(([id]) => id !== Number(tiro.teamId));

    if (rival) a.rival = rival[1];

    const rm = nombre(tiro);

    if (rm) a.rm = rm;

    const lz = saque && saque !== tiro ? nombre(saque) : "";

    if (lz && lz !== rm) a.lz = lz;

    if (Number.isFinite(tiro.xg) && tiro.xg > 0) a.xg = r3(tiro.xg);

    if (marcado.has("head_shot") || tiro.bodyPart === "head") a.cabeza = true;

    if (saque) {
      const s = punto(saque.x, saque.y);

      if (s) a.saque = s;

      if (saque !== tiro) {
        const c = caidaDe(saque.rX, saque.rY);

        if (c) a.caida = c;

        const tras = Math.round(tiro.eventSec - saque.eventSec);

        if (tras > 0) a.tras = tras;
      }
    }

    const rem = punto(tiro.x, tiro.y);

    if (rem) a.remate = rem;

    if (saque && saque !== tiro) {
      const pasos = pasosEntre(partido.jugadas, saque, tiro);

      if (pasos.length) a.pasos = pasos;
    }

    acciones.push(a);
  }

  return acciones;
}

/* ---------------------------- EL VÍDEO ---------------------------- */

const plano = (s) =>
  ` ${String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9']+/g, " ")
    .trim()} `;

/** El apellido con el que se reconoce a un jugador en un texto («B. Saka» → «saka»). */
const apellido = (nombreCorto) => {
  const partes = plano(nombreCorto).trim().replace(/'/g, "").split(" ").filter((p) => p.length >= 4);

  return partes.length ? partes[partes.length - 1] : "";
};

/*
| El segundo del resumen en el que está la acción, sólo si una marca la nombra
| sin duda: por su minuto («23'», «min 23»), o —si es gol— por el goleador
| cuando ése sólo marcó uno en el partido. Dos marcas posibles = ninguna.
*/
function segundoDe(a, marcas, accionesDelPartido) {
  if (!Array.isArray(marcas) || !marcas.length) return null;

  const porMinuto = marcas.filter(([, texto]) => new RegExp(`(^|[^0-9])${a.min}(\\+\\d+)?'|\\bmin\\.? ?${a.min}\\b|\\bminuto ${a.min}\\b`, "i").test(texto));

  if (porMinuto.length === 1) return porMinuto[0][0];

  if (porMinuto.length > 1 || a.r !== "gol" || !a.rm) return null;

  const ap = apellido(a.rm);

  if (!ap) return null;

  const susGoles = accionesDelPartido.filter((b) => b.r === "gol" && b.rm && apellido(b.rm) === ap).length;

  if (susGoles !== 1) return null;

  const porNombre = marcas.filter(([, texto]) => plano(texto).replace(/'/g, "").includes(` ${ap} `));

  return porNombre.length === 1 ? porNombre[0][0] : null;
}

/*
| EL SEGUNDO POR LOS SUBTÍTULOS (04/11/2026). `abp-videos-youtube.mjs` guarda
| los subtítulos automáticos del resumen (`video.subs`: [[segundo, texto]…])
| cuando hay sesión de YouTube. Aquí, para cada acción con rematador:
|   - dónde lo nombra el narrador (cualquier palabra suya de 4 letras o más,
|     sin tildes), juntando las menciones a menos de 10 s en un momento;
|   - si es gol, sólo los momentos con «gol» cerca;
|   - el resumen va en orden: cada acción tiene que caer después de la
|     anterior y antes de la siguiente (min/seg de Wyscout), y se descarta lo
|     que no cuadre.
| Sólo se pone `vt` con UN momento posible. Si dos acciones comparten nombre,
| ninguna. Unos segundos antes de la mención, para ver el saque.
*/
const GOL = / (gol|goal|golazo|go+l+|gooo+al) /;

const NO_DISTINGUE = new Set(["junior", "filho", "neto", "santos", "silva"]);

const palabrasDe = (nombre) =>
  [...new Set(plano(nombre).replace(/'/g, "").trim().split(" ").filter((p) => p.length >= 4 && !NO_DISTINGUE.has(p)))];

function segundosPorSubtitulos(acciones, subs, duracion) {
  const fuera = new Map();

  if (!Array.isArray(subs) || !subs.length) return fuera;

  const lineas = subs.map(([s, t]) => [Number(s), plano(t).replace(/'/g, "")]);

  const orden = acciones.map((a, i) => ({ a, i })).sort((x, y) => (x.a.parte - y.a.parte) || (x.a.min - y.a.min) || (x.a.seg - y.a.seg));

  const palabras = orden.map(({ a }) => (a.rm ? palabrasDe(a.rm) : []));

  const cand = orden.map(({ a }, k) => {
    const ps = palabras[k];

    if (!ps.length) return null;

    /* Otra acción del partido con una palabra en común: no se sabe de quién habla. */
    if (palabras.some((otras, j) => j !== k && otras.some((p) => ps.includes(p)))) return null;

    const momentos = [];

    for (const [s, t] of lineas) {
      if (!ps.some((p) => t.includes(` ${p} `))) continue;

      const ultimo = momentos[momentos.length - 1];

      if (ultimo && s - ultimo.hasta <= 10) ultimo.hasta = s;
      else momentos.push({ desde: s, hasta: s });
    }

    const buenos = a.r === "gol" ? momentos.filter((m) => lineas.some(([s, t]) => s >= m.desde - 12 && s <= m.hasta + 6 && GOL.test(t))) : momentos;

    return buenos.map((m) => m.desde);
  });

  /* El orden: lo que no cabe entre la anterior y la siguiente, fuera. */
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    let cambio = false;

    for (let k = 0; k < cand.length; k++) {
      if (!cand[k] || !cand[k].length) continue;

      const antes = cand.slice(0, k).filter((c) => c && c.length).map((c) => Math.min(...c));

      const despues = cand.slice(k + 1).filter((c) => c && c.length).map((c) => Math.max(...c));

      const desde = antes.length ? Math.max(...antes) : -1;

      const hasta = despues.length ? Math.min(...despues) : Infinity;

      const quedan = cand[k].filter((s) => s > desde && s < hasta);

      if (quedan.length !== cand[k].length) {
        cand[k] = quedan;
        cambio = true;
      }
    }

    if (!cambio) break;
  }

  const puestos = [];

  cand.forEach((c, k) => {
    if (c && c.length === 1 && (!duracion || c[0] < duracion)) puestos.push({ k, s: c[0] });
  });

  /* Lo puesto tiene que ir en el orden del partido; si dos se cruzan, ninguna. */
  const malos = new Set();

  for (let x = 0; x < puestos.length; x++) for (let y = x + 1; y < puestos.length; y++) if (puestos[y].s <= puestos[x].s) malos.add(x).add(y);

  puestos.forEach((p, x) => {
    if (!malos.has(x)) fuera.set(orden[p.k].i, Math.max(0, p.s - 6));
  });

  return fuera;
}

/* --------------------------- EL RANKING --------------------------- */

/** Goles primero (los de penalti detrás), luego xG, luego a puerta. */
function peso(a) {
  const gol = a.r === "gol" ? (a.t === "penalti" ? 1 : 2) : 0;

  const puerta = a.r === "gol" || a.r === "puerta" || a.r === "palo" ? 1 : 0;

  return [gol, a.xg ?? -1, puerta];
}

function compara(a, b) {
  const pa = peso(a);
  const pb = peso(b);

  for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) return pb[i] - pa[i];

  return 0;
}

/* --------------------------- EL TRABAJO --------------------------- */

const leeJson = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return null;
  }
};

function competicion(def) {
  const dir = path.join(ORIGEN, def.fuente);

  if (!fs.existsSync(dir)) return null;

  const grupos = def.grupo ? leeJson(path.join(dir, "_grupos.json")) || {} : null;

  const jornadas = new Map();

  const dirVideos = path.join(VIDEOS, def.fuente);

  /** Id del partido → { v: id de YouTube, c: canal }. */
  const videos = {};

  /** Todas las acciones, con el partido en una tabla aparte. */
  const todas = [];

  const tabla = {};

  let partidos = 0;

  /** Por equipo: partidos y, a favor y en contra, remates, xG y goles a balón parado por tipo. */
  const equipos = {};

  const eqDe = (n) => (equipos[n] ??= { pj: 0, gt: 0, gct: 0, r: 0, xg: 0, g: {}, rc: 0, xgc: 0, gc: {} });

  /** Todos los goles del marcador (para el «de cada 100 goles»). */
  let golesTotales = 0;

  /** Los goles, con su partido. */
  const goles = [];

  for (const f of fs.readdirSync(dir)) {
    if (!/^\d+\.json$/.test(f)) continue;

    const p = leeJson(path.join(dir, f));

    if (!p || !p.partido) continue;

    if (grupos) {
      const a = grupos[String(p.partido.teamA && p.partido.teamA.id)];

      const b = grupos[String(p.partido.teamB && p.partido.teamB.id)];

      if ((a && a.grupo) !== def.grupo && (b && b.grupo) !== def.grupo) continue;
    }

    partidos++;

    const fecha = String(p.fecha || p.partido.date || "").slice(0, 10);

    const clave = p.jornada ? `j${p.jornada}` : `f${fecha}`;

    if (!jornadas.has(clave)) jornadas.set(clave, { n: p.jornada || null, desde: fecha, hasta: fecha, partidos: 0, acciones: [] });

    const j = jornadas.get(clave);

    j.partidos++;

    if (fecha && fecha < j.desde) j.desde = fecha;

    if (fecha && fecha > j.hasta) j.hasta = fecha;

    const titulo = String(p.partido.name || p.titulo || "").replace(/(\d+):(\d+)\s*$/, "$1-$2");

    const acciones = accionesDe(p);

    for (const e of [p.partido.teamA, p.partido.teamB]) if (e && e.name) eqDe(e.name).pj++;

    /* El marcador «5:0» es local:visitante (teamA:teamB). */
    const marcador = /^(\d+)\s*[:-]\s*(\d+)$/.exec(String(p.partido.score || "").trim());

    if (marcador && p.partido.teamA && p.partido.teamB) {
      const [ga, gb] = [Number(marcador[1]), Number(marcador[2])];
      golesTotales += ga + gb;
      const a = eqDe(p.partido.teamA.name);
      const b = eqDe(p.partido.teamB.name);
      a.gt += ga;
      a.gct += gb;
      b.gt += gb;
      b.gct += ga;
    }

    for (const a of acciones) {
      if (a.eq) {
        const e = eqDe(a.eq);
        e.r++;
        e.xg += a.xg || 0;
        if (a.r === "gol") e.g[a.t] = (e.g[a.t] || 0) + 1;
      }

      if (a.rival) {
        const e = eqDe(a.rival);
        e.rc++;
        e.xgc += a.xg || 0;
        if (a.r === "gol") e.gc[a.t] = (e.gc[a.t] || 0) + 1;
      }

      if (a.r === "gol") {
        const g = { id: String(p.id), j: p.jornada || null, f: fecha, min: a.min, parte: a.parte, t: a.t, eq: a.eq || "", rival: a.rival || "" };
        if (a.rm) g.rm = a.rm;
        if (a.lz) g.lz = a.lz;
        if (a.xg) g.xg = a.xg;
        if (a.cabeza) g.cabeza = true;
        if (a.saque) g.saque = a.saque;
        if (a.remate) g.remate = a.remate;
        goles.push(g);
      }
    }

    const resumen = (leeJson(path.join(dirVideos, `${p.id}.json`)) || {}).video;

    if (resumen && resumen.id) videos[String(p.id)] = { v: resumen.id, c: resumen.canal || "" };

    if (acciones.length) tabla[String(p.id)] = { p: titulo, f: fecha, j: p.jornada ? `Jornada ${p.jornada}` : `Partidos del ${fecha.slice(8, 10)}/${fecha.slice(5, 7)}` };

    const porSubtitulos = resumen ? segundosPorSubtitulos(acciones, resumen.subs, resumen.segundos) : new Map();

    for (const [k, a] of acciones.entries()) {
      const deMarca = resumen ? segundoDe(a, resumen.marcas, acciones) : null;

      const vt = deMarca !== null ? deMarca : porSubtitulos.has(k) ? porSubtitulos.get(k) : null;

      j.acciones.push({ ...a, p: titulo, id: String(p.id), fecha, ...(vt !== null ? { vt } : {}) });

      todas.push({ ...a, id: String(p.id), ...(vt !== null ? { vt } : {}) });
    }
  }

  if (!partidos) return null;

  const lista = [...jornadas.values()]
    .sort((a, b) => (a.n ?? 0) - (b.n ?? 0) || a.desde.localeCompare(b.desde))
    .map((j) => {
      const ordenadas = [...j.acciones].sort(compara);

      const porTipo = {};

      for (const a of j.acciones) porTipo[a.t] = (porTipo[a.t] || 0) + 1;

      return {
        n: j.n,
        etiqueta: j.n ? `Jornada ${j.n}` : `Partidos del ${j.desde.slice(8, 10)}/${j.desde.slice(5, 7)}`,
        desde: j.desde,
        hasta: j.hasta,
        partidos: j.partidos,
        acciones: j.acciones.length,
        goles: j.acciones.filter((a) => a.r === "gol").length,
        porTipo,
        top: ordenadas.slice(0, TOP),
      };
    });

  /* Sólo los vídeos de los partidos que salen en algún top: el resto no se enseña. */
  const enTop = new Set(lista.flatMap((j) => j.top.map((a) => a.id)));

  const suyos = Object.fromEntries(Object.entries(videos).filter(([id]) => enTop.has(id)));

  return {
    slug: def.slug,
    nombre: def.nombre,
    corto: def.corto,
    partidos,
    acciones: lista.reduce((s, j) => s + j.acciones, 0),
    goles: lista.reduce((s, j) => s + j.goles, 0),
    conVideo: Object.keys(videos).length,
    jornadas: lista,
    videos: suyos,
    todas: { slug: def.slug, corto: def.corto, nombre: def.nombre, partidos: tabla, videos, acciones: todas },
    goles: {
      slug: def.slug,
      corto: def.corto,
      nombre: def.nombre,
      partidos,
      golesTotales,
      /* Sólo los partidos con gol a balón parado: título y resumen. */
      tabla: Object.fromEntries(
        [...new Set(goles.map((g) => g.id))].map((id) => [id, { p: (tabla[id] || {}).p || "", ...(videos[id] ? { v: videos[id].v, c: videos[id].c } : {}) }]),
      ),
      equipos: Object.fromEntries(Object.entries(equipos).map(([n, e]) => [n, { ...e, xg: r3(e.xg), xgc: r3(e.xgc) }])),
      goles: goles.sort((a, b) => b.f.localeCompare(a.f) || b.min - a.min),
    },
  };
}

function principal() {
  const anterior = leeJson(SALIDA);

  if (!fs.existsSync(ORIGEN)) {
    console.log("  abp-acciones: no hay carpeta de Wyscout aquí; se deja el JSON como estaba.");

    return;
  }

  const competiciones = [];

  for (const def of COMPETICIONES) {
    const nueva = competicion(def);

    if (nueva) {
      competiciones.push(nueva);

      continue;
    }

    const vieja = anterior && Array.isArray(anterior.competiciones) ? anterior.competiciones.find((c) => c.slug === def.slug) : null;

    if (vieja) competiciones.push(vieja);
  }

  if (!competiciones.length) {
    console.log("  abp-acciones: nada que compactar.");

    return;
  }

  const todasComp = competiciones.map((c) => c.todas).filter(Boolean);

  const golesComp = competiciones.map((c) => c.goles).filter(Boolean);

  for (const c of competiciones) delete c.goles;

  /* Una competición sin carpeta conserva sus goles de antes. */
  const anteriorGoles = leeJson(SALIDA_GOLES);

  for (const def of COMPETICIONES) {
    if (golesComp.some((g) => g.slug === def.slug)) continue;

    const vieja = anteriorGoles && Array.isArray(anteriorGoles.competiciones) ? anteriorGoles.competiciones.find((g) => g.slug === def.slug) : null;

    if (vieja) golesComp.push(vieja);
  }

  golesComp.sort((a, b) => COMPETICIONES.findIndex((d) => d.slug === a.slug) - COMPETICIONES.findIndex((d) => d.slug === b.slug));

  const anteriorTodas = leeJson(SALIDA_TODAS);

  for (const c of competiciones) delete c.todas;

  /* Una competición sin carpeta conserva sus acciones de antes. */
  for (const def of COMPETICIONES) {
    if (todasComp.some((t) => t.slug === def.slug)) continue;

    const vieja = anteriorTodas && Array.isArray(anteriorTodas.competiciones) ? anteriorTodas.competiciones.find((t) => t.slug === def.slug) : null;

    if (vieja) todasComp.push(vieja);
  }

  todasComp.sort((a, b) => COMPETICIONES.findIndex((d) => d.slug === a.slug) - COMPETICIONES.findIndex((d) => d.slug === b.slug));

  const salida = { generado: new Date().toISOString(), temporada: "2026/2027", competiciones };

  fs.mkdirSync(path.dirname(SALIDA), { recursive: true });

  fs.writeFileSync(SALIDA, JSON.stringify(salida), "utf8");

  fs.writeFileSync(SALIDA_TODAS, JSON.stringify({ generado: salida.generado, temporada: salida.temporada, competiciones: todasComp }), "utf8");

  fs.writeFileSync(SALIDA_GOLES, JSON.stringify({ generado: salida.generado, temporada: salida.temporada, competiciones: golesComp }), "utf8");

  const kb = Math.round(fs.statSync(SALIDA).size / 1024);

  console.log(
    `  abp-acciones: ${competiciones.map((c) => `${c.corto} ${c.partidos} partidos (${c.conVideo ?? 0} con resumen)/${c.acciones} acciones`).join(" · ")} → public/data/abp-acciones.json (${kb} KB)`,
  );
}

module.exports = { segundosPorSubtitulos };

if (require.main === module) {
  try {
    principal();
  } catch (error) {
    console.error("  abp-acciones: no se ha podido compactar:", error && error.message);
  }
}

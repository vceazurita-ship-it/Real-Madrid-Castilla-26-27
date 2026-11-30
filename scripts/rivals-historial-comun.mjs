/**
 * EL HISTORIAL DE LOS JUGADORES RIVALES, DE LA PREFERENTE (30/11/2026).
 *
 * Petición del analista: «tenemos que alimentar el histórico de la ficha
 * individual rival; si no eres capaz de obtenerlo de BeSoccer, mira a ver si
 * puedes de Wyscout o de lapreferente.com o de ambas combinadas, y completa
 * todas las fichas de rivales, sobre todo su historial».
 *
 * BeSoccer bloquea las fichas de jugador desde el 10/11/2026 («Client
 * Challenge»): sólo deja la plantilla del equipo, que da la temporada en curso
 * sin minutos ni rojas, y el historial de temporadas anteriores se perdió.
 * La Preferente da, sin bloqueo, la trayectoria de cada jugador en el fútbol
 * español: temporada, club, competición, convocado, jugados, titular,
 * minutos, goles (encajados en negativo los porteros) y tarjetas.
 *
 * Lo comparten:
 *   - scripts/rivals-historial.mjs: lo baja, lo guarda en la caché
 *     (HISTORIAL_FILE) y lo mete en `rivals:stats`.
 *   - scripts/rivals-stats.mjs (la pasada de BeSoccer de cada noche): al
 *     montar el documento aplica la misma caché con `aplicaHistorial`, para no
 *     tirar el historial y para poner los minutos y las rojas de esta
 *     temporada que la plantilla de BeSoccer ya no da.
 *
 * Lo que NO da La Preferente: asistencias y penaltis parados (salen de
 * BeSoccer en la temporada en curso), y las temporadas jugadas fuera de
 * España (no están en su base).
 */
import { execFileSync } from "node:child_process";

export const LP = "https://www.lapreferente.com";
/** Primera Federación Grupo 2, 2026/27 en La Preferente. */
export const LP_COMPETICION = 26709;
export const LP_TEMPORADA = "20262027";
export const HISTORIAL_DIR = ".cache/rivals-historial";
export const HISTORIAL_FILE = `${HISTORIAL_DIR}/lapreferente.json`;

/** Los 19 rivales: el nombre de la hoja RIVALES (normalizado) → su id y su slug en La Preferente. */
export const LP_EQUIPOS = {
  teruel: { id: 3020, slug: "cd-teruel" },
  "juventud de torremolinos": { id: 141, slug: "juv-torremolinos" },
  "aguilas fc": { id: 9104, slug: "aguilas-fc" },
  "sant andreu": { id: 4028, slug: "ue-sant-andreu" },
  "ad alcorcon": { id: 4022, slug: "ad-alcorcon" },
  "atletico madrileno": { id: 4017, slug: "atletico-madrileno" },
  "ud ibiza": { id: 6170, slug: "ud-ibiza-eivissa" },
  algeciras: { id: 706, slug: "algeciras-cf" },
  antequera: { id: 338, slug: "antequera-cf" },
  cartagena: { id: 712, slug: "fc-cartagena" },
  hercules: { id: 4241, slug: "hercules-cf" },
  "gimnastic de tarragona": { id: 4248, slug: "gimnastic-tarragona" },
  "real murcia": { id: 4239, slug: "real-murcia-cf" },
  "rayo majadahonda": { id: 4639, slug: "rayo-majadahonda" },
  "real jaen": { id: 591, slug: "real-jaen-cf" },
  "real zaragoza": { id: 4240, slug: "real-zaragoza" },
  huesca: { id: 3039, slug: "sd-huesca" },
  "ce europa": { id: 8761, slug: "ce-europa" },
  "villarreal b": { id: 4033, slug: "villarreal-cf-b" },
};

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const COMBINING = /[̀-ͯ]/g;
export function normaliza(v) {
  return String(v ?? "")
    .normalize("NFD")
    .replace(COMBINING, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const RUIDO = new Set(["de", "del", "la", "el", "los", "las", "da", "dos", "y", "i"]);
export const fichas = (v) => normaliza(v).split(" ").filter((t) => t && !RUIDO.has(t));

/** La Preferente sirve en ISO-8859-1. */
function pide(url, datos) {
  const args = ["-s", "--compressed", "--max-time", "45", "-A", UA, "-H", "Accept-Language: es-ES,es;q=0.9", "-H", `Referer: ${LP}/`];
  if (datos) args.push("--data", datos);
  args.push(url);
  const crudo = execFileSync("curl", args, { maxBuffer: 32 * 1024 * 1024 });
  return crudo.toString("latin1");
}

const sinEtiquetas = (h) =>
  h
    .replace(/<img[^>]*title="([^"]*)"[^>]*>/g, " [$1] ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const entero = (v) => {
  const n = Number(String(v ?? "").replace(/\./g, "").replace(/[()]/g, "").trim());
  return Number.isFinite(n) ? n : 0;
};

/**
 * La plantilla de esta temporada de un equipo (la llamada Jaxon que hace su
 * propia página): por jugador, su id, su enlace, nombre corto y completo,
 * dorsal, demarcación y los números de la temporada.
 */
export function plantillaLP(equipo) {
  const args = [
    "jxncls=Ajax.Equipos",
    "jxnmthd=recargaJugadores",
    "jxnargs[]=Sjugadores",
    `jxnargs[]=N${equipo.id}`,
    `jxnargs[]=S${LP_TEMPORADA}`,
    `jxnargs[]=N${LP_COMPETICION}`,
    "jxnargs[]=S",
    `jxnargs[]=N${equipo.id}`,
  ].join("&");
  const texto = pide(`${LP}/jaxon/ajax.php`, args);
  let html = "";
  try {
    html = JSON.parse(texto).jxnobj.map((o) => o.data ?? "").join("");
  } catch {
    throw new Error(`La Preferente no ha dado la plantilla de ${equipo.slug} (${texto.slice(0, 80)})`);
  }
  const jugadores = [];
  for (const tr of html.split(/<tr/).slice(1)) {
    const enlace = tr.match(/href="(J(\d+)C\d+\/[^"]+\.html)"/);
    if (!enlace) continue;
    const corto = sinEtiquetas(tr.match(/<span class="size12 bold">([\s\S]*?)<\/span>/)?.[1] ?? "");
    const completo = sinEtiquetas(tr.match(/<span class="size12 bold">[\s\S]*?<\/span>[\s\S]*?<span>([\s\S]*?)<\/span>/)?.[1] ?? "");
    const celdas = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => sinEtiquetas(m[1]));
    /* ["", dorsal, nombre…, demarcación, "", edad, PC, PJ, PT, Min, Goles, TA, TR] */
    const n = celdas.length;
    const golesTxt = celdas[n - 3] ?? "";
    jugadores.push({
      lp: enlace[2],
      url: `${LP}/${enlace[1]}`,
      corto,
      completo,
      dorsal: celdas[1] || "",
      demarcacion: celdas[3] || "",
      convocado: entero(celdas[n - 7]),
      partidos: entero(celdas[n - 6]),
      titular: entero(celdas[n - 5]),
      minutos: entero(celdas[n - 4]),
      portero: /portero/i.test(celdas[3] || "") || /^\(/.test(golesTxt),
      goles: entero(golesTxt),
      amarillas: entero(celdas[n - 2]),
      rojas: entero(celdas[n - 1]),
    });
  }
  return jugadores;
}

/**
 * EL ÚLTIMO RECURSO: el buscador de jugadores de La Preferente
 * (json/buscaJugador.php, el de su propia web). Para los que no salen en la
 * plantilla del primer equipo (canteranos con dorsal alto: en La Preferente
 * están en su filial, como Pol Cid en el Pobla de Mafumet). Sólo se acepta un
 * resultado si casa al menos dos apellidos o nombre y apellido sin dudas, y no
 * hay otro igual de bueno; si su equipo es del mismo club (o su filial), mejor.
 */
export function buscaLP(jugador, nombreEquipo) {
  const q = String(jugador.JUGADOR ?? "").replace(/^[A-Z]\.\s*/i, "").trim();
  if (q.length < 4) return null;
  let r;
  try {
    r = JSON.parse(pide(`${LP}/json/buscaJugador.php?q=${encodeURIComponent(q)}&bInactivos=0&page=1`).replace(/^﻿/, ""));
  } catch {
    return null;
  }
  /* Los filiales que no llevan el nombre del club. */
  const FILIALES = { "gimnastic de tarragona": ["pobla", "mafumet"] };
  const deEquipo = new Set([...fichas(nombreEquipo).filter((t) => t.length > 3), ...(FILIALES[normaliza(nombreEquipo)] ?? [])]);
  const quiero = fichas(jugador.JUGADOR).filter((t) => t.length > 2);
  const candidatos = (r.results ?? []).map((x) => {
    const completo = String(x.jugador ?? "").replace(/\s*"[^"]*"\s*$/, "");
    const apodo = String(x.jugador ?? "").match(/"([^"]*)"/)?.[1] ?? "";
    const tienen = new Set([...fichas(completo), ...fichas(apodo)]);
    const casan = quiero.filter((t) => tienen.has(t)).length;
    const mismoClub = fichas(x.equipo).some((t) => deEquipo.has(t));
    return { id: String(x.id), completo, apodo, equipo: String(x.equipo ?? "").replace(/\s+Senior$/i, ""), casan, mismoClub, puntos: casan * 2 + (mismoClub ? 3 : 0) };
  });
  candidatos.sort((a, b) => b.puntos - a.puntos);
  const [a, b] = candidatos;
  if (!a || a.casan < Math.min(2, quiero.length) || (b && b.puntos === a.puntos)) return null;
  /* Un solo apellido que casa (o un nombre de dos palabras) sólo vale si es de su club o de su filial. */
  if (a.casan < 3 && quiero.length > 2 && !a.mismoClub) return null;
  /* Nombre de dos palabras: sólo si es de su club o de su filial (un Gerard Urbina en Andorra no es el del Europa). */
  if (quiero.length <= 2 && !a.mismoClub) return null;
  return { lp: a.id, url: `${LP}/J${a.id}/jugador/ficha.html`, corto: a.apodo, completo: a.completo, equipoLP: a.equipo, buscado: true };
}

/** «2025/2026» → «2025/26», como el resto de la app. */
const temporadaCorta = (t) => {
  const m = String(t).match(/(\d{4})\/(\d{4})/);
  return m ? `${m[1]}/${m[2].slice(2)}` : String(t);
};

/**
 * La trayectoria como jugador de su ficha: una fila por temporada y club (si
 * en una temporada jugó en dos, la temporada va en la primera fila con
 * rowspan y la segunda no la repite).
 */
export function trayectoriaLP(url) {
  const html = pide(url);
  const i = html.indexOf("Trayectoria como Jugador");
  if (i < 0) return { filas: [], sinTabla: true };
  const fin = html.indexOf("</table>", i);
  const tabla = html.slice(i, fin > 0 ? fin : undefined);
  const filas = [];
  let temporada = null;
  for (const tr of tabla.split(/<tr/).slice(1)) {
    if (!/class="size12"/.test(tr.slice(0, 80))) continue;
    const tds = [...tr.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map((m) => m[2]);
    if (tds.length < 12) continue;
    let k = 0;
    const t = tds[0].match(/(\d{4}\/\d{4})/);
    if (t) {
      temporada = t[1];
      k = 1;
    }
    if (!temporada) continue;
    const escudo = tds[k].match(/src="([^"?]+)/)?.[1] ?? "";
    const parrafos = [...tds[k + 2].matchAll(/<p>([^<]*)/g)].map((m) => sinEtiquetas(m[1]));
    const club = (parrafos[0] ?? sinEtiquetas(tds[k + 2])).replace(/\s+Senior$/i, "").trim();
    const competicion = parrafos[1] ?? "";
    const rol = tds[k + 3].match(/title="([^"]*)"/)?.[1] ?? "";
    const num = (j) => entero(sinEtiquetas(tds[k + 4 + j]));
    const golesCrudo = sinEtiquetas(tds[k + 8]);
    filas.push({
      temporada: temporadaCorta(temporada),
      club,
      competicion,
      escudo: escudo ? `${LP}/${escudo.replace(/^\//, "")}` : "",
      rol,
      convocado: num(0),
      partidos: num(1),
      titular: num(2),
      minutos: num(3),
      goles: entero(golesCrudo),
      golesNegativos: /^-/.test(golesCrudo),
      amarillas: num(5),
      rojas: num(6),
    });
  }
  return { filas, sinTabla: false };
}

/**
 * Las filas de La Preferente en la forma de `RivalSeasonStats`
 * (lib/rivals/stats.ts): una por temporada, con los clubes de esa temporada
 * juntos (sus números sumados) y su competición.
 */
export function temporadasDeLP(filas, portero) {
  const porTemporada = new Map();
  for (const f of filas) {
    /* Una fila sin un solo convocado es una ficha vacía (inscrito, sin ir con el equipo). */
    if (!f.convocado && !f.partidos) continue;
    let t = porTemporada.get(f.temporada);
    if (!t) {
      t = { temporada: f.temporada, equipos: [], escudos: [], competiciones: [], partidos: 0, titular: 0, suplente: 0, minutos: 0, amarillas: 0, rojas: 0, ...(portero ? { encajados: 0 } : { goles: 0 }), fuente: "lapreferente" };
      porTemporada.set(f.temporada, t);
    }
    t.equipos.push(f.club);
    t.escudos.push(f.escudo);
    t.competiciones.push(f.competicion);
    t.partidos += f.partidos;
    t.titular += f.titular;
    t.suplente += Math.max(0, f.partidos - f.titular);
    t.minutos += f.minutos;
    t.amarillas += f.amarillas;
    t.rojas += f.rojas;
    if (portero) t.encajados += Math.abs(f.goles);
    else t.goles += Math.max(0, f.goles);
  }
  /* Temporadas en las que fue convocado sin jugar un minuto: una fila de ceros no dice nada (salvo la más reciente). */
  const orden = [...porTemporada.values()].sort((a, b) => b.temporada.localeCompare(a.temporada));
  return orden.filter((t, i) => i === 0 || t.partidos > 0);
}

/**
 * Lo que se enseña de un jugador: lo de BeSoccer de esta temporada (trae
 * asistencias) completado con los minutos, las rojas y la competición de La
 * Preferente, y detrás las temporadas anteriores de La Preferente (las de
 * BeSoccer que aún quedaran mandan si son de la misma temporada y traen
 * minutos: llevan asistencias).
 */
export function aplicaHistorial(entrada, lp, temporadaActual) {
  if (!lp?.temporadas?.length) return entrada;
  const portero = entrada?.portero ?? lp.portero;
  /* Lo que ya venía de La Preferente se rehace entero con lo de hoy (no se arrastra). */
  const deBesoccer = new Map((entrada?.temporadas ?? []).filter((t) => t.fuente !== "lapreferente").map((t) => [t.temporada, t]));
  const deLp = new Map(lp.temporadas.map((t) => [t.temporada, t]));
  const todas = [...new Set([...deBesoccer.keys(), ...deLp.keys()])].sort((a, b) => b.localeCompare(a));
  const temporadas = todas.map((clave) => {
    const b = deBesoccer.get(clave);
    const l = deLp.get(clave);
    if (!l) return b;
    if (!b) return l;
    if (clave === temporadaActual || b.sinMinutos) {
      /*
      | Un solo juego de números (30/11/2026): BeSoccer iba un partido por
      | detrás (Keita: 12 partidos y 6 goles; La Preferente, 13 y 7) y los
      | minutos de La Preferente quedaban junto a los partidos de BeSoccer.
      | Todo de La Preferente; de BeSoccer sólo lo que La Preferente no da
      | (asistencias, penaltis parados) y su escudo del club.
      */
      return {
        ...l,
        ...(b.asistencias !== undefined ? { asistencias: b.asistencias } : {}),
        ...(b.penaltisParados !== undefined ? { penaltisParados: b.penaltisParados } : {}),
        ...(b.escudos?.some(Boolean) && b.equipos?.length === l.equipos.length ? { escudos: b.escudos, equipos: b.equipos } : {}),
        fuente: "besoccer+lapreferente",
      };
    }
    return b.minutos ? { ...b, competiciones: b.competiciones ?? l.competiciones } : l;
  });
  return { portero, url: entrada?.url || lp.url, lapreferente: lp.url, temporadas };
}

/**
 * Casa a un jugador de la hoja con uno de la plantilla de La Preferente: el
 * dorsal ayuda, pero manda el nombre (los dorsales cambian a mitad de
 * temporada). Devuelve null si no hay uno claro.
 */
export function casaJugador(jugador, plantilla) {
  const todas = [...fichas(jugador.JUGADOR), ...fichas(jugador["NOMBRE DEPORTIVO"])];
  const quiero = new Set(todas.filter((t) => t.length > 1));
  /* «C. THIAM»: la inicial del nombre de pila. */
  const iniciales = new Set(todas.filter((t) => t.length === 1));
  const dorsal = String(jugador.DORSAL ?? "").trim();
  let mejor = null;
  let segundo = 0;
  const apodos = new Set([normaliza(jugador.JUGADOR), normaliza(String(jugador["NOMBRE DEPORTIVO"] ?? "").replace(/^[A-Z]\.\s*/i, ""))].filter(Boolean));
  for (const p of plantilla) {
    const tienen = new Set([...fichas(p.corto), ...fichas(p.completo)]);
    /*
    | Los que identifican: sus apellidos (todo menos el nombre de pila) y el
    | apodo de una palabra («Moha», «Busi»). Un nombre de pila suelto
    | («Diego») no basta: el 30/11 casaba a D. Morcillo con Diego Fuentes.
    */
    const corto = fichas(p.corto);
    const fuertes = new Set([...fichas(p.completo).slice(1), ...corto.slice(1), ...(corto.length === 1 ? corto : [])]);
    let puntos = 0;
    let identifica = false;
    for (const t of quiero) {
      if (fuertes.has(t) && t.length > 2) {
        puntos += 2;
        identifica = true;
      } else if (tienen.has(t)) puntos += 1;
    }
    if (normaliza(p.corto) && apodos.has(normaliza(p.corto))) {
      puntos += 3;
      identifica = true;
    }
    if (!identifica) puntos = 0;
    if (puntos >= 2 && iniciales.size && [...iniciales].some((i) => fichas(p.completo)[0]?.startsWith(i) || corto[0]?.startsWith(i))) puntos += 1;
    if (puntos > 0 && dorsal && p.dorsal && dorsal === String(p.dorsal)) puntos += 1;
    if (!mejor || puntos > mejor.puntos) {
      segundo = mejor?.puntos ?? 0;
      mejor = { p, puntos };
    } else if (puntos > segundo) segundo = puntos;
  }
  /* Un apellido (2) y algo más, o el nombre exacto; y que no empate con otro. */
  if (!mejor || mejor.puntos < 3 || mejor.puntos === segundo) return null;
  return mejor.p;
}

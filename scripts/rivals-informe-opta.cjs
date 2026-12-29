/**
 * EL INFORME DE RIVALES, AL DÍA CON OPTA (07/12/2026).
 *
 * BeSoccer sirve una página antirrobots desde el 02/12 y `rivals:informe`
 * (resultados, goleadores, alineaciones y clasificación del grupo) se quedó en
 * la jornada 14. De él comen la clasificación de Data análisis, la dificultad
 * del calendario y los goles de la liga (`goles-liga.mjs` → goles:analisis),
 * las plantillas rivales (resultados, goleadores, onces), el informe del rival
 * y la portada. El analista: «corrige lo que necesitemos que se actualice».
 *
 * Opta ya lo tiene: el directo y el repaso de la mañana guardan cada partido
 * de Primera RFEF (`opta:directo:archivo` con fecha, equipos, goles y estado,
 * y `opta:directo:<partido>` con eventos, jugadores y cambios). Este script
 * completa el informe de BeSoccer con lo que falta, en el MISMO formato, para
 * que las pantallas no cambien:
 *
 *   - cada partido de liga sin jugar en el informe que Opta da por jugado:
 *     marcador, resultado, fecha y hora reales y sus goles (minuto, autor,
 *     penalti o en propia, y el asistente cuando Opta lo da);
 *   - su alineación: titulares (con dorsal, línea y la foto de BeSoccer si ya
 *     lo conocía), suplentes con el minuto en que entraron, cambios y
 *     amarillas. SIN dibujo (`estructura: ""`): Opta no lo da y deducirlo de
 *     las posiciones acertaba 8 de 57 (cotejo con J12-J14). Las pantallas ya
 *     saben pintar un once sin dibujo y no lo cuentan para el dibujo que repite;
 *   - los goleadores (los de Opta suman al nombre de BeSoccer del mismo
 *     jugador);
 *   - la clasificación del grupo (total, local y visitante), recalculada con
 *     todos los partidos y el orden de BeSoccer (puntos, diferencia y goles a
 *     favor). Cotejada con la de BeSoccer de la J14: las 20 filas iguales.
 *
 * Los equipos de Opta se casan con los de BeSoccer por los resultados de las
 * jornadas que tienen los dos (no hay tabla a mano que mantener) y cada
 * pasada coteja esos resultados: si alguno no cuadra lo dice.
 *
 * Seguros: no escribe si sale un informe con menos partidos jugados o menos
 * equipos de los que había; guarda antes una copia en .cache/copias
 * (antes-opta-rivals-informe-<día>.json, una por día) y escribe sólo si nadie
 * ha cambiado el documento mientras tanto (sello updated_at). Si vuelve
 * BeSoccer, `rivals-informe.mjs` lo rehace entero con lo suyo y aquí ya no
 * queda nada que añadir.
 *
 * Además deja en .cache/rivals-informe-opta/horarios.json los partidos del
 * grupo con hora, para que el vigía lance el directo de Opta aunque BeSoccer
 * no deje leer la jornada (scripts/opta-directo-vigia.cjs).
 *
 *   node scripts/rivals-informe-opta.cjs              en seco: lo que cambiaría
 *   node scripts/rivals-informe-opta.cjs --escribir   lo escribe
 *   --forzar   aunque los sellos de Opta y del informe no hayan cambiado
 *
 * Lo llama el vigía cuando cambia el archivo del directo (opta-directo-vigia.cjs)
 * y la pasada de la noche (jornada-nocturna.cmd), antes de goles-liga.
 */

const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const { createClient } = require(path.join(RAIZ, "lib/datos/cliente.cjs")); /* con reserva */
const { entorno, salir } = require(path.join(RAIZ, "scripts/supabase-local.cjs"));

const CLAVE = "rivals:informe";
const ARCHIVO = "opta:directo:archivo";
const CARPETA = path.join(RAIZ, ".cache", "rivals-informe-opta");
const FICHERO_ESTADO = path.join(CARPETA, "estado.json");
const FICHERO_HORARIOS = path.join(CARPETA, "horarios.json");
const CARPETA_PARTIDOS = path.join(CARPETA, "partidos");
const COPIAS = path.join(RAIZ, ".cache", "copias");

const ESCRIBIR = process.argv.includes("--escribir");
const FORZAR = process.argv.includes("--forzar");

/* ------------------------------------------------------------------ */
/*  PIEZAS PURAS                                                       */
/* ------------------------------------------------------------------ */

const llano = (v) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const jornadaDe = (competicion) => {
  const c = String(competicion ?? "");
  return /Primera Federaci[oó]n/i.test(c) ? Number(c.match(/Jornada\s*(\d+)/i)?.[1]) || 0 : 0;
};

const diaUtc = (t) => Date.parse(`${String(t).slice(0, 10)}T12:00:00Z`);

/** "2026-12-06 11:00:00" (UTC, como lo da Opta) → ISO con la zona de Madrid ("2026-12-06T12:00:00+01:00"). */
function fechaMadrid(optaUtc) {
  const t = Date.parse(`${String(optaUtc).trim().replace(" ", "T")}Z`);
  if (!Number.isFinite(t)) return "";
  const local = new Date(t).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).replace(" ", "T");
  const desfase = Math.round((Date.parse(`${local}Z`) - t) / 60_000);
  const signo = desfase >= 0 ? "+" : "-";
  const h = String(Math.floor(Math.abs(desfase) / 60)).padStart(2, "0");
  const m = String(Math.abs(desfase) % 60).padStart(2, "0");
  return `${local}${signo}${h}:${m}`;
}

/** Minuto como lo escribe BeSoccer: "30", "45+2", "90+4". Opta da el reloj absoluto (la segunda parte empieza en 2700). */
function minutoDe(parte, segundo) {
  const m = Math.floor(Number(segundo) / 60) + 1;
  if (Number(parte) === 1 && m > 45) return `45+${m - 45}`;
  if (Number(parte) === 2 && m > 90) return `90+${m - 90}`;
  return String(Math.max(1, m));
}

/** Las filas de { cols, filas } como objetos. */
function filas(tabla) {
  const cols = tabla?.cols ?? [];
  return (tabla?.filas ?? []).map((f) => Object.fromEntries(cols.map((c, i) => [c, f[i]])));
}

/**
 * Los partidos de liga del informe, uno por id (cada partido sale en los dos
 * equipos: se queda la copia con más goles detallados).
 */
function partidosDeLiga(informe) {
  const porId = new Map();
  for (const equipo of Object.values(informe?.porId ?? {})) {
    for (const p of equipo.partidos ?? []) {
      const jornada = jornadaDe(p.competicion);
      if (!jornada) continue;
      const previo = porId.get(p.id);
      if (previo && (previo.goles?.length ?? 0) >= (p.goles?.length ?? 0)) continue;
      porId.set(p.id, { ...p, jornada });
    }
  }
  return [...porId.values()];
}

/**
 * De nombre de Opta a slug de BeSoccer, por votos: cada partido jugado en los
 * dos con el mismo marcador y fecha (±1 día) vota local→local y
 * visitante→visitante. El de verdad se lleva una docena de votos; los cruces
 * de un 0-0 el mismo día, uno o dos.
 */
function casaEquipos(liga, archivo) {
  const votos = new Map();
  const vota = (opta, slug) => {
    const m = votos.get(opta) ?? new Map();
    m.set(slug, (m.get(slug) ?? 0) + 1);
    votos.set(opta, m);
  };
  const jugadosOpta = (archivo?.partidos ?? []).filter((o) => /played|full/i.test(String(o.estado)) && (o.goles ?? []).every((g) => typeof g === "number"));
  for (const p of liga) {
    if (!p.jugado || !Number.isFinite(p.local?.goles) || !Number.isFinite(p.visitante?.goles)) continue;
    for (const o of jugadosOpta) {
      if (Math.abs(diaUtc(o.fecha) - diaUtc(p.fecha)) > 86_400_000) continue;
      if (o.goles[0] !== p.local.goles || o.goles[1] !== p.visitante.goles) continue;
      vota(o.equipos[0], p.local.slug);
      vota(o.equipos[1], p.visitante.slug);
    }
  }
  const mapa = new Map();
  const usados = new Set();
  /* Del que más votos tiene al que menos: un slug no se da dos veces. */
  const candidatos = [];
  for (const [opta, m] of votos) for (const [slug, n] of m) candidatos.push({ opta, slug, n });
  candidatos.sort((a, b) => b.n - a.n);
  for (const c of candidatos) {
    if (c.n < 4 || mapa.has(c.opta) || usados.has(c.slug)) continue;
    mapa.set(c.opta, c.slug);
    usados.add(c.slug);
  }
  return mapa;
}

/** El partido de Opta de un partido del informe: los mismos dos equipos, en el mismo campo. */
function partidoDeOpta(p, archivo, mapa) {
  const lista = (archivo?.partidos ?? []).filter((o) => mapa.get(o.equipos?.[0]) === p.local.slug && mapa.get(o.equipos?.[1]) === p.visitante.slug);
  if (lista.length <= 1) return lista[0] ?? null;
  /* Dos veces el mismo cruce en el mismo campo (no debería en liga): el de la fecha más cercana. */
  return lista.sort((a, b) => Math.abs(diaUtc(a.fecha) - diaUtc(p.fecha)) - Math.abs(diaUtc(b.fecha) - diaUtc(p.fecha)))[0];
}

/* ---------------- nombres: de Opta a como los escribe BeSoccer ---------------- */

const tokens = (n) => llano(n).split(" ").filter((t) => t.length >= 2);

/** ¿Pueden ser el mismo? «M. Siverio» ~ «Manuel Siverio», «Jaume Pol» ~ «Jaume Pol Puig». */
function nombresCasan(besoccer, opta) {
  const b = tokens(besoccer);
  const o = tokens(opta);
  if (!b.length || !o.length) return false;
  const largos = b.filter((t) => t.length >= 3);
  /* Todas las palabras largas de BeSoccer están en el de Opta (o empiezan igual). */
  const todas = largos.length > 0 && largos.every((t) => o.some((x) => x === t || (t.length >= 4 && x.startsWith(t))));
  if (!todas) return false;
  /* Y la inicial suelta («M.»), si la hay, cuadra con alguna palabra. */
  const iniciales = llano(besoccer).split(" ").filter((t) => t.length === 1);
  return iniciales.every((i) => o.some((x) => x.startsWith(i)));
}

/**
 * Los jugadores que BeSoccer conoce de un equipo, con su último dorsal y su
 * foto, sacados de sus alineaciones (de la más reciente a la más antigua).
 */
function conocidosDe(equipo) {
  const porNombre = new Map();
  for (const once of equipo?.onces ?? []) {
    for (const j of [...(once.jugadores ?? []), ...(once.suplentes ?? [])]) {
      if (!j?.nombre || porNombre.has(j.nombre)) continue;
      porNombre.set(j.nombre, { nombre: j.nombre, dorsal: String(j.dorsal ?? ""), foto: j.foto ?? "", demarcacion: j.demarcacion ?? "" });
    }
  }
  for (const g of equipo?.goleadores ?? []) {
    if (g?.nombre && !porNombre.has(g.nombre)) porNombre.set(g.nombre, { nombre: g.nombre, dorsal: "", foto: g.foto ?? "", demarcacion: "" });
  }
  return [...porNombre.values()];
}

/**
 * De cada jugador de Opta (id → { jugador, dorsal }) a su nombre de BeSoccer.
 * Primero por nombre (único); luego el mismo dorsal con algo del nombre en
 * común; luego sólo el dorsal (los apodos: «Chino», «Moha»), si ese nombre no
 * se lo ha llevado ya otro. Lo que no casa se queda con el nombre de Opta.
 */
function traduceNombres(jugadoresOpta, conocidos) {
  const salida = new Map();
  const tomados = new Set();
  const pendientes = [];
  for (const j of jugadoresOpta) {
    const porNombre = conocidos.filter((c) => !tomados.has(c.nombre) && nombresCasan(c.nombre, j.jugador));
    const conDorsal = porNombre.filter((c) => c.dorsal && c.dorsal === String(j.dorsal));
    const elegido = conDorsal.length === 1 ? conDorsal[0] : porNombre.length === 1 ? porNombre[0] : null;
    if (elegido) {
      salida.set(j.playerId, elegido);
      tomados.add(elegido.nombre);
    } else pendientes.push(j);
  }
  for (const j of pendientes) {
    const mismos = conocidos.filter((c) => !tomados.has(c.nombre) && c.dorsal && c.dorsal === String(j.dorsal));
    /* Con el dorsal sólo, que al menos compartan una palabra o que el de BeSoccer sea un apodo de una palabra. */
    /* «Javi» ~ «Javier»: una palabra que empieza como la otra (cuatro letras o más) también vale. */
    const comparten = (c) => tokens(c.nombre).some((t) => tokens(j.jugador).some((x) => x === t || (Math.min(x.length, t.length) >= 4 && (x.startsWith(t) || t.startsWith(x)))));
    const elegido = mismos.find(comparten) ?? (mismos.length === 1 && tokens(mismos[0].nombre).length === 1 ? mismos[0] : null);
    if (elegido) {
      salida.set(j.playerId, elegido);
      tomados.add(elegido.nombre);
    }
  }
  return salida;
}

const DEMARCACION = { Goalkeeper: "PT", Defender: "DF", Midfielder: "MC", Attacker: "DL", Forward: "DL" };
const ORDEN_LINEA = { PT: 0, DF: 1, MC: 2, DL: 3, "": 4 };

/**
 * Lo que interesa de un partido de Opta, con los dos lados y los nombres de
 * BeSoccer. `conocidosPorTeam`: teamId → lista de `conocidosDe`.
 */
/*
| EL SITIO DE CADA TITULAR (29/12/2026, el analista: «que el once que pongas
| tenga más sentido en los quiénes y en la estructura»). El sitio medio de sus
| toques en el partido (x hacia la portería rival, y = 100 la banda izquierda,
| como lo da Opta), con cinco toques o más. El once sugerido lo usa para saber
| la línea y el lado de cada uno, que BeSoccer no da y el orden de Opta tampoco.
*/
const NO_ES_TOQUE = new Set(["FreeKick", "Corner", "Challenge", "AttemptedTackle", "Foul"]);
function sitiosDelPartido(eventos) {
  const suma = new Map();
  for (const e of eventos) {
    if (!e.jugadorId || NO_ES_TOQUE.has(e.tipo)) continue;
    const x = Number(e.x);
    const y = Number(e.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) continue;
    const m = suma.get(e.jugadorId) ?? { x: 0, y: 0, n: 0 };
    m.x += x;
    m.y += y;
    m.n += 1;
    suma.set(e.jugadorId, m);
  }
  const salida = new Map();
  for (const [id, m] of suma) if (m.n >= 5) salida.set(id, { x: Math.round(m.x / m.n), y: Math.round(m.y / m.n) });
  return salida;
}

/**
 * Pone el sitio a los titulares de los onces de Opta que ya estaban en el
 * informe sin él (los de antes del 29/12). Por dorsal, dentro de su equipo; no
 * toca nada más (goles, resultados y clasificación se quedan como estaban).
 */
function anadeSitios(doc, porPartido) {
  let puestos = 0;
  for (const equipo of Object.values(doc.porId)) {
    for (const once of equipo.onces ?? []) {
      if (once.origen !== "opta" || !porPartido.has(once.partidoId)) continue;
      const { docOpta, mapa } = porPartido.get(once.partidoId);
      const team = filas(docOpta.equipos).find((e) => mapa.get(e.equipo) === equipo.slug);
      if (!team) continue;
      const sitio = sitiosDelPartido(filas(docOpta.eventos));
      const porDorsal = new Map(filas(docOpta.jugadores).filter((j) => j.teamId === team.teamId && Number(j.GS) === 1).map((j) => [String(j.dorsal ?? ""), j.playerId]));
      for (const j of once.jugadores ?? []) {
        if (j.x != null) continue;
        const s = sitio.get(porDorsal.get(String(j.dorsal ?? "")));
        if (!s) continue;
        j.x = s.x;
        j.y = s.y;
        puestos++;
      }
    }
  }
  return puestos;
}

function leePartidoOpta(doc, conocidosPorTeam) {
  const jugadores = filas(doc.jugadores);
  const eventos = filas(doc.eventos);
  const marcas = filas(doc.marcas);
  const equipos = filas(doc.equipos);
  const local = equipos.find((e) => e.campo === "HOME") ?? equipos[0];
  const visitante = equipos.find((e) => e.campo === "AWAY") ?? equipos[1];
  if (!local || !visitante) return null;

  const deJugador = new Map(jugadores.map((j) => [j.playerId, j]));
  const nombres = new Map();
  for (const e of [local, visitante]) {
    const suyos = jugadores.filter((j) => j.teamId === e.teamId);
    for (const [id, c] of traduceNombres(suyos, conocidosPorTeam.get(e.teamId) ?? [])) nombres.set(id, c);
  }
  const nombre = (id) => nombres.get(id)?.nombre ?? deJugador.get(id)?.jugador ?? "";

  /* Los goles, en orden. OwnGoal lo lleva el equipo del que la mete en su puerta. */
  const goles = [];
  const ordenados = eventos.filter((e) => /^(Goal|PenaltyGoal|OwnGoal)$/.test(e.tipo)).sort((a, b) => a.parte - b.parte || a.segundo - b.segundo);
  for (const e of ordenados) {
    const delJugador = deJugador.get(e.jugadorId)?.teamId ?? e.teamId;
    const propia = e.tipo === "OwnGoal";
    const paraTeam = propia ? (delJugador === local.teamId ? visitante.teamId : local.teamId) : delJugador;
    /* El asistente: el último pase bueno de un compañero al goleador en los 20 s de antes, si Opta le cuenta la asistencia. */
    let asistente = "";
    if (!propia && e.tipo === "Goal") {
      const pase = eventos
        .filter((x) => x.tipo === "Pass" && Number(x.ok) === 1 && x.receptorId === e.jugadorId && x.parte === e.parte && x.segundo <= e.segundo && e.segundo - x.segundo <= 20 && x.jugadorId !== e.jugadorId)
        .sort((a, b) => b.segundo - a.segundo)[0];
      if (pase && Number(deJugador.get(pase.jugadorId)?.Ast) > 0 && deJugador.get(pase.jugadorId)?.teamId === paraTeam) asistente = nombre(pase.jugadorId);
    }
    goles.push({
      minuto: minutoDe(e.parte, e.segundo),
      jugador: nombre(e.jugadorId),
      asistente,
      paraTeam,
      tipo: propia ? "propia" : e.tipo === "PenaltyGoal" ? "penalti" : "",
    });
  }

  /* La alineación de cada lado. */
  const media = new Map();
  for (const e of eventos) {
    if (e.parte !== 1 || e.x == null || e.y == null || !e.jugadorId) continue;
    const m = media.get(e.jugadorId) ?? { y: 0, n: 0 };
    m.y += Number(e.y);
    m.n += 1;
    media.set(e.jugadorId, m);
  }
  const anchoDe = (id) => {
    const m = media.get(id);
    return m && m.n ? m.y / m.n : 50;
  };
  const sitio = sitiosDelPartido(eventos);
  const cambiosRaw = marcas.filter((m) => m.tipo === "cambio");
  const entraDe = new Map(cambiosRaw.map((m) => [m.entraId, minutoDe(m.parte, m.segundo)]));
  const once = (team) => {
    const suyos = jugadores.filter((j) => j.teamId === team.teamId);
    const titulares = suyos
      .filter((j) => Number(j.GS) === 1)
      .map((j) => ({ j, dem: DEMARCACION[j.puesto] ?? "" }))
      .sort((a, b) => ORDEN_LINEA[a.dem] - ORDEN_LINEA[b.dem] || anchoDe(a.j.playerId) - anchoDe(b.j.playerId))
      .map(({ j, dem }, i) => ({
        puesto: i + 1,
        dorsal: String(j.dorsal ?? ""),
        nombre: nombre(j.playerId),
        foto: nombres.get(j.playerId)?.foto ?? "",
        demarcacion: dem || nombres.get(j.playerId)?.demarcacion || "",
        ...(sitio.get(j.playerId) ?? {}),
      }));
    /* Los suplentes que salieron: Opta sólo guarda a quien jugó (los del banquillo sin minutos no vienen). */
    const suplentes = suyos
      .filter((j) => Number(j.GS) !== 1)
      .map((j) => ({
        dorsal: String(j.dorsal ?? ""),
        nombre: nombre(j.playerId),
        foto: nombres.get(j.playerId)?.foto ?? "",
        demarcacion: DEMARCACION[j.puesto] || nombres.get(j.playerId)?.demarcacion || "",
        entra: entraDe.get(j.playerId) ?? "",
      }))
      .sort((a, b) => (parseInt(a.entra, 10) || 999) - (parseInt(b.entra, 10) || 999));
    const cambios = cambiosRaw
      .filter((m) => m.teamId === team.teamId)
      .sort((a, b) => a.parte - b.parte || a.segundo - b.segundo)
      .map((m) => ({ minuto: minutoDe(m.parte, m.segundo), sale: nombre(m.jugadorId), entra: nombre(m.entraId) }));
    const tarjetas = marcas
      .filter((m) => m.teamId === team.teamId && (m.tipo === "amarilla" || m.tipo === "roja"))
      .sort((a, b) => a.parte - b.parte || a.segundo - b.segundo)
      .map((m) => ({ minuto: minutoDe(m.parte, m.segundo), jugador: nombre(m.jugadorId), tipo: m.tipo, motivo: "" }));
    return { titulares, suplentes, cambios, tarjetas };
  };

  return {
    local: { teamId: local.teamId, nombre: local.equipo, goles: Number(local.Goal), ...once(local) },
    visitante: { teamId: visitante.teamId, nombre: visitante.equipo, goles: Number(visitante.Goal), ...once(visitante) },
    goles,
  };
}

/* ---------------- la clasificación ---------------- */

function tablaDe(partidos, slugs, quien = "total") {
  const t = new Map(slugs.map((s) => [s, { slug: s, puntos: 0, jugados: 0, ganados: 0, empatados: 0, perdidos: 0, favor: 0, contra: 0 }]));
  const suma = (slug, gf, gc) => {
    const f = t.get(slug);
    if (!f) return;
    f.jugados++;
    f.favor += gf;
    f.contra += gc;
    if (gf > gc) {
      f.ganados++;
      f.puntos += 3;
    } else if (gf === gc) {
      f.empatados++;
      f.puntos += 1;
    } else f.perdidos++;
  };
  for (const p of partidos) {
    if (quien !== "visitante") suma(p.local.slug, p.local.goles, p.visitante.goles);
    if (quien !== "local") suma(p.visitante.slug, p.visitante.goles, p.local.goles);
  }
  return t;
}

/**
 * Ordena como BeSoccer: puntos, diferencia de goles y goles a favor. Con los
 * enfrentamientos directos (el reglamento, a final de temporada) salían 4
 * filas distintas de la tabla de BeSoccer de la J14; así, ninguna.
 */
function ordena(t) {
  return [...t.values()].sort((a, b) => b.puntos - a.puntos || b.favor - b.contra - (a.favor - a.contra) || b.favor - a.favor || a.slug.localeCompare(b.slug));
}

/** Las tres pestañas, con el nombre y el escudo de BeSoccer de cada fila. */
function clasificacionDe(liga, base) {
  const jugados = liga.filter((p) => p.jugado && Number.isFinite(p.local?.goles) && Number.isFinite(p.visitante?.goles));
  const filaBase = new Map((base?.total ?? []).map((f) => [f.slug, f]));
  const slugs = [...filaBase.keys()];
  const pestaña = (quien) =>
    ordena(tablaDe(jugados, slugs, quien)).map((f, i) => ({
      puesto: i + 1,
      equipo: filaBase.get(f.slug)?.equipo ?? f.slug,
      escudo: filaBase.get(f.slug)?.escudo ?? "",
      slug: f.slug,
      puntos: f.puntos,
      jugados: f.jugados,
      ganados: f.ganados,
      empatados: f.empatados,
      perdidos: f.perdidos,
      favor: f.favor,
      contra: f.contra,
    }));
  return { total: pestaña("total"), local: pestaña("local"), visitante: pestaña("visitante") };
}

/** Cuántas filas de dos tablas difieren (equipo en el puesto o cualquier cifra). */
function difiere(a, b) {
  const campos = ["slug", "puntos", "jugados", "ganados", "empatados", "perdidos", "favor", "contra"];
  let n = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (campos.some((c) => a[i]?.[c] !== b[i]?.[c])) n++;
  return n;
}

/* ---------------- montar el informe nuevo ---------------- */

const resultadoDe = (gf, gc) => (gf > gc ? "G" : gf === gc ? "E" : "P");

/**
 * El informe con lo de Opta. `leidos`: id de BeSoccer → { opta, partido } con
 * `partido` de `leePartidoOpta`. Devuelve el documento nuevo (sin tocar el de
 * entrada) y lo que ha hecho.
 */
function completaInforme(informe, leidos, ahoraIso) {
  const doc = structuredClone(informe);
  const slugDeTeam = new Map();
  for (const { partido, bes } of leidos.values()) {
    slugDeTeam.set(partido.local.teamId, bes.local.slug);
    slugDeTeam.set(partido.visitante.teamId, bes.visitante.slug);
  }
  let marcados = 0;
  for (const equipo of Object.values(doc.porId)) {
    let tocado = false;
    for (const p of equipo.partidos ?? []) {
      const l = leidos.get(p.id);
      if (!l) continue;
      const { partido } = l;
      const soyLocal = p.local.slug === equipo.slug;
      const miTeam = soyLocal ? partido.local.teamId : partido.visitante.teamId;
      /* La hora de la ficha de Opta (UTC); el archivo sólo trae el día. */
      p.fecha = (/\d{2}:\d{2}/.test(String(l.fechaOpta ?? "")) && fechaMadrid(l.fechaOpta)) || p.fecha;
      p.local = { ...p.local, goles: partido.local.goles };
      p.visitante = { ...p.visitante, goles: partido.visitante.goles };
      p.jugado = true;
      p.resultado = soyLocal ? resultadoDe(partido.local.goles, partido.visitante.goles) : resultadoDe(partido.visitante.goles, partido.local.goles);
      p.goles = partido.goles.map((g) => ({ minuto: g.minuto, jugador: g.jugador, ...(g.asistente ? { asistente: g.asistente } : {}), propio: g.paraTeam === miTeam, tipo: g.tipo }));
      p.origen = "opta";
      marcados++;
      tocado = true;

      /* Su once, delante de los de antes (van de la más reciente a la más antigua). */
      const lado = soyLocal ? partido.local : partido.visitante;
      if (lado.titulares.length >= 7) {
        const once = {
          partidoId: p.id,
          estructura: "",
          entrenador: equipo.onces?.[0]?.entrenador ?? equipo.entrenador?.nombre ?? "",
          jugadores: lado.titulares,
          suplentes: lado.suplentes,
          cambios: lado.cambios,
          tarjetas: lado.tarjetas,
          origen: "opta",
        };
        const resto = (equipo.onces ?? []).filter((o) => o.partidoId !== p.id);
        equipo.onces = [once, ...resto];
      }
    }
    if (!tocado) continue;
    const fechaDe = new Map((equipo.partidos ?? []).map((p) => [p.id, Date.parse(p.fecha) || 0]));
    equipo.onces.sort((a, b) => (fechaDe.get(b.partidoId) ?? 0) - (fechaDe.get(a.partidoId) ?? 0));
  }

  /* Los goleadores: los goles de Opta (de liga) suman al nombre que ya tenga BeSoccer. */
  for (const equipo of Object.values(doc.porId)) {
    const lista = (equipo.goleadores ?? []).map((g) => ({ ...g }));
    const ligaEquipo = (equipo.partidos ?? []).filter((p) => jornadaDe(p.competicion) && p.jugado);
    for (const p of ligaEquipo) {
      if (!leidos.has(p.id)) continue;
      for (const g of p.goles ?? []) {
        if (!g.propio || g.tipo === "propia" || !g.jugador) continue;
        const ya = lista.find((x) => x.nombre === g.jugador || nombresCasan(x.nombre, g.jugador) || nombresCasan(g.jugador, x.nombre));
        if (ya) {
          ya.goles += 1;
          continue;
        }
        /* Uno que no estaba entre los de BeSoccer: sus goles de liga del informe, más éste. */
        const antes = ligaEquipo.filter((q) => !leidos.has(q.id)).reduce((n, q) => n + (q.goles ?? []).filter((x) => x.propio && x.tipo !== "propia" && x.jugador === g.jugador).length, 0);
        lista.push({ nombre: g.jugador, foto: "", goles: antes + 1 });
      }
    }
    const cuantos = Math.max(equipo.goleadores?.length ?? 0, 6);
    equipo.goleadores = lista.sort((a, b) => b.goles - a.goles).slice(0, cuantos);
  }

  /* La clasificación, recalculada con todo lo jugado (la misma en los diecinueve). */
  const liga = partidosDeLiga(doc);
  const base = Object.values(doc.porId)[0]?.clasificacion;
  const clasificacion = clasificacionDe(liga, base);
  for (const equipo of Object.values(doc.porId)) equipo.clasificacion = structuredClone(clasificacion);

  doc.actualizado = ahoraIso;
  doc.opta = {
    actualizado: ahoraIso,
    nota: "Resultados, goles, alineaciones y clasificación de las jornadas que BeSoccer no deja leer, de Opta (scripts/rivals-informe-opta.cjs).",
    partidos: [...leidos.keys()],
    hastaJornada: Math.max(0, ...liga.filter((p) => p.jugado).map((p) => p.jornada)),
  };
  return { doc, marcados, clasificacion };
}

const jugadosDe = (d) => partidosDeLiga(d).filter((p) => p.jugado).length;
const partidosTotales = (d) => Object.values(d?.porId ?? {}).reduce((n, e) => n + (e?.partidos?.length ?? 0), 0);

/** Los partidos del grupo con hora conocida, para el vigía del directo ("cuando" en hora de Madrid). */
function horariosDe(liga) {
  return liga
    .filter((p) => !p.jugado && p.fecha && !/T00:00/.test(p.fecha))
    .map((p) => ({ cuando: String(p.fecha).slice(0, 16), local: p.local?.nombre ?? "", visitante: p.visitante?.nombre ?? "", jornada: p.jornada }))
    .sort((a, b) => a.cuando.localeCompare(b.cuando));
}

/* ------------------------------------------------------------------ */
/*  CON LA BASE                                                        */
/* ------------------------------------------------------------------ */

const leeJson = (f, d) => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return d;
  }
};
const guardaJson = (f, v) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
};
const hoy = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

async function main() {
  const env = entorno();
  if (!env) throw new Error("faltan las llaves de la base en .env.local");
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  /* Los sellos primero: si ni Opta ni el informe han cambiado, no se baja nada (1,7 MB el informe). */
  const { data: sellos, error: e1 } = await sb.from("app_documents").select("key, updated_at").in("key", [CLAVE, ARCHIVO]);
  if (e1) throw new Error(e1.message);
  const sello = (k) => (sellos ?? []).find((f) => f.key === k)?.updated_at ?? "";
  const estado = leeJson(FICHERO_ESTADO, {});
  if (!FORZAR && ESCRIBIR && estado.archivo === sello(ARCHIVO) && estado.informe === sello(CLAVE)) {
    console.log("RESUMEN: nada nuevo en Opta desde la última pasada");
    return 0;
  }

  const { data: filaArchivo } = await sb.from("app_documents").select("data").eq("key", ARCHIVO).maybeSingle();
  const archivo = filaArchivo?.data;
  if (!archivo?.partidos?.length) throw new Error("opta:directo:archivo vacío");
  /*
  | Durante un directo el archivo se reescribe cada minuto: sólo cuenta si hay
  | un partido acabado nuevo o con otro marcador (la firma). Así el informe
  | (1,7 MB) sólo se baja cuando hay algo que añadirle.
  */
  const firma = archivo.partidos
    .filter((o) => /played|full/i.test(String(o.estado)))
    .map((o) => `${o.partido}:${(o.goles ?? []).join("-")}`)
    .sort()
    .join("|");
  if (!FORZAR && ESCRIBIR && estado.firma === firma && estado.informe === sello(CLAVE)) {
    guardaJson(FICHERO_ESTADO, { ...estado, archivo: sello(ARCHIVO) });
    console.log("RESUMEN: nada nuevo en Opta desde la última pasada");
    return 0;
  }
  const { data: filaInforme, error: e2 } = await sb.from("app_documents").select("data, updated_at").eq("key", CLAVE).maybeSingle();
  if (e2 || !filaInforme?.data?.porId) throw new Error(`no se puede leer ${CLAVE} (${e2?.message ?? "vacío"})`);
  const informe = filaInforme.data;

  const liga = partidosDeLiga(informe);
  guardaJson(FICHERO_HORARIOS, { hechoEn: new Date().toISOString(), partidos: horariosDe(liga) });

  const mapa = casaEquipos(liga, archivo);
  const slugs = new Set(liga.flatMap((p) => [p.local.slug, p.visitante.slug]));
  console.log(`Equipos casados Opta → BeSoccer: ${mapa.size} de ${slugs.size}.`);
  const sinCasar = [...slugs].filter((s) => ![...mapa.values()].includes(s));
  if (sinCasar.length) console.log(`  sin casar: ${sinCasar.join(", ")}`);
  if (mapa.size < slugs.size - 1) throw new Error("no se casan los equipos de Opta con los de BeSoccer");

  /* Cotejo: lo que tienen los dos, ¿cuadra? */
  let iguales = 0;
  const distintos = [];
  const nuevos = [];
  const ahora = Date.now();
  for (const p of liga) {
    const o = partidoDeOpta(p, archivo, mapa);
    const optaJugado = o && /played|full/i.test(String(o.estado)) && (o.goles ?? []).every((g) => typeof g === "number");
    if (p.jugado) {
      if (!optaJugado) continue;
      if (o.goles[0] === p.local.goles && o.goles[1] === p.visitante.goles) iguales++;
      else distintos.push(`J${p.jornada} ${p.local.nombre} ${p.local.goles}-${p.visitante.goles} ${p.visitante.nombre} (Opta ${o.goles.join("-")})`);
    } else if (optaJugado && diaUtc(o.fecha) <= ahora + 86_400_000) {
      nuevos.push({ bes: p, opta: o });
    }
  }
  console.log(`Cotejo BeSoccer–Opta: ${iguales} resultados iguales, ${distintos.length} distintos.`);
  for (const d of distintos) console.log(`  distinto: ${d}`);

  /* La clasificación de BeSoccer, ¿sale igual recalculada? (sólo con lo de BeSoccer) */
  const base = Object.values(informe.porId)[0]?.clasificacion;
  const recalculada = clasificacionDe(liga, base);
  console.log(
    `Clasificación recalculada frente a la de BeSoccer: ${difiere(recalculada.total, base.total)} filas distintas en total, ${difiere(recalculada.local, base.local)} en local, ${difiere(recalculada.visitante, base.visitante)} en visitante.`,
  );

  /* Los onces de Opta que ya estaban sin el sitio de cada titular (29/12/2026). */
  const leeDocOpta = async (partidoOpta) => {
    const clave = `opta:directo:${partidoOpta}`;
    const { data: fs1 } = await sb.from("app_documents").select("updated_at").eq("key", clave).maybeSingle();
    if (!fs1?.updated_at) return null;
    const fichero = path.join(CARPETA_PARTIDOS, `${partidoOpta}.json`);
    let guardado = leeJson(fichero, null);
    if (!guardado || guardado.updated_at !== fs1.updated_at) {
      const { data: fila } = await sb.from("app_documents").select("data, updated_at").eq("key", clave).maybeSingle();
      if (!fila?.data) return null;
      guardado = { updated_at: fila.updated_at, data: fila.data };
      guardaJson(fichero, guardado);
    }
    return guardado.data;
  };
  const sinSitio = new Set();
  for (const equipo of Object.values(informe.porId)) {
    for (const once of equipo.onces ?? []) {
      if (once.origen === "opta" && (once.jugadores ?? []).some((j) => j.x == null)) sinSitio.add(once.partidoId);
    }
  }
  const paraSitios = new Map();
  for (const p of liga) {
    if (!sinSitio.has(p.id) || !p.jugado) continue;
    const o = partidoDeOpta(p, archivo, mapa);
    if (!o) continue;
    const docOpta = await leeDocOpta(o.partido);
    if (docOpta) paraSitios.set(p.id, { docOpta, mapa });
  }
  if (paraSitios.size) console.log(`Sitio de los titulares: ${paraSitios.size} onces de Opta por completar.`);

  if (!nuevos.length && paraSitios.size) {
    const doc = structuredClone(informe);
    const puestos = anadeSitios(doc, paraSitios);
    if (!puestos) {
      console.log("RESUMEN: sin sitios que añadir");
      return 0;
    }
    if (!ESCRIBIR) {
      console.log(`RESUMEN: en seco: ${puestos} titulares con su sitio (añade --escribir)`);
      return 0;
    }
    const nuevoSello = new Date().toISOString();
    const { data: hecho, error: e4 } = await sb.from("app_documents").update({ data: doc, updated_at: nuevoSello }).eq("key", CLAVE).eq("updated_at", filaInforme.updated_at).select("key");
    if (e4) throw new Error(e4.message);
    if (!hecho?.length) {
      console.log("RESUMEN: el informe ha cambiado mientras tanto; se repite en la siguiente pasada");
      return 1;
    }
    guardaJson(FICHERO_ESTADO, { archivo: sello(ARCHIVO), firma, informe: nuevoSello, hechoEn: nuevoSello });
    console.log(`RESUMEN: ${puestos} titulares de los onces de Opta con su sitio en el campo`);
    return 0;
  }

  if (!nuevos.length) {
    guardaJson(FICHERO_ESTADO, { archivo: sello(ARCHIVO), firma, informe: sello(CLAVE), hechoEn: new Date().toISOString() });
    console.log(`RESUMEN: el informe ya tiene todo lo que Opta ha jugado (${jugadosDe(informe)} partidos de liga)`);
    return 0;
  }

  /* Los partidos nuevos, de Opta (caché local por sello: cada uno pesa ~250 KB). */
  const claves = nuevos.map((n) => `opta:directo:${n.opta.partido}`);
  const { data: sellosPartidos } = await sb.from("app_documents").select("key, updated_at").in("key", claves);
  const conocidosPorTeam = new Map();
  const equipoPorSlug = new Map(Object.values(informe.porId).map((e) => [e.slug, e]));
  const leidos = new Map();
  for (const n of nuevos) {
    const clave = `opta:directo:${n.opta.partido}`;
    const s = (sellosPartidos ?? []).find((f) => f.key === clave)?.updated_at;
    if (!s) {
      console.log(`  J${n.bes.jornada} ${n.bes.local.nombre} - ${n.bes.visitante.nombre}: Opta lo da jugado pero sin su ficha; se espera al repaso.`);
      continue;
    }
    const fichero = path.join(CARPETA_PARTIDOS, `${n.opta.partido}.json`);
    let guardado = leeJson(fichero, null);
    if (!guardado || guardado.updated_at !== s) {
      const { data: fila } = await sb.from("app_documents").select("data, updated_at").eq("key", clave).maybeSingle();
      if (!fila?.data) continue;
      guardado = { updated_at: fila.updated_at, data: fila.data };
      guardaJson(fichero, guardado);
    }
    const docOpta = guardado.data;
    for (const e of filas(docOpta.equipos)) {
      const slug = mapa.get(e.equipo);
      if (slug && !conocidosPorTeam.has(e.teamId)) conocidosPorTeam.set(e.teamId, conocidosDe(equipoPorSlug.get(slug)));
    }
    const partido = leePartidoOpta(docOpta, conocidosPorTeam);
    if (!partido) continue;
    /* El marcador manda el del archivo; si la ficha no cuadra (lectura a medias), se espera. */
    if (partido.local.goles !== n.opta.goles[0] || partido.visitante.goles !== n.opta.goles[1]) {
      console.log(`  J${n.bes.jornada} ${n.bes.local.nombre} - ${n.bes.visitante.nombre}: la ficha (${partido.local.goles}-${partido.visitante.goles}) no cuadra con el archivo (${n.opta.goles.join("-")}); se espera.`);
      continue;
    }
    leidos.set(n.bes.id, { bes: n.bes, opta: n.opta, fechaOpta: docOpta.fecha, partido });
    const sinNombre = partido.goles.length !== partido.local.goles + partido.visitante.goles ? ` (Opta detalla ${partido.goles.length} goles)` : "";
    console.log(
      `  J${n.bes.jornada} ${n.bes.local.nombre} ${partido.local.goles}-${partido.visitante.goles} ${n.bes.visitante.nombre}${sinNombre}: ` +
        `${partido.goles.map((g) => `${g.minuto}' ${g.jugador}${g.tipo ? ` (${g.tipo})` : ""}${g.asistente ? ` [${g.asistente}]` : ""}`).join(", ") || "sin goles"}; ` +
        `once ${partido.local.titulares.length}+${partido.visitante.titulares.length}.`,
    );
  }

  if (!leidos.size) {
    console.log("RESUMEN: Opta tiene partidos nuevos pero aún sin ficha; nada que escribir");
    return 0;
  }

  const { doc, marcados, clasificacion } = completaInforme(informe, leidos, new Date().toISOString());
  if (paraSitios.size) console.log(`Sitio de los titulares: ${anadeSitios(doc, paraSitios)} puestos en onces de antes.`);

  /* Seguros: nunca menos partidos ni menos equipos. */
  const antesJugados = jugadosDe(informe);
  const ahoraJugados = jugadosDe(doc);
  if (Object.keys(doc.porId).length !== Object.keys(informe.porId).length || partidosTotales(doc) < partidosTotales(informe) || ahoraJugados < antesJugados) {
    throw new Error(`no se escribe: saldrían ${ahoraJugados} partidos jugados (había ${antesJugados}) o menos equipos`);
  }
  const top = clasificacion.total.slice(0, 5).map((f) => `${f.puesto}. ${f.equipo} ${f.puntos}`).join(" · ");
  const castilla = clasificacion.total.find((f) => /castilla/i.test(f.equipo));
  console.log(`Clasificación con Opta (J${doc.opta.hastaJornada}): ${top}${castilla ? ` … ${castilla.puesto}. ${castilla.equipo} ${castilla.puntos}` : ""}.`);
  console.log(`Partidos de liga jugados: ${antesJugados} → ${ahoraJugados} (${leidos.size} nuevos de Opta, ${marcados} copias por equipo).`);

  if (!ESCRIBIR) {
    console.log("RESUMEN: en seco (añade --escribir para guardarlo)");
    return 0;
  }

  /* Copia de lo que había, una por día. */
  const copia = path.join(COPIAS, `antes-opta-rivals-informe-${hoy()}.json`);
  if (!fs.existsSync(copia)) guardaJson(copia, { key: CLAVE, updated_at: filaInforme.updated_at, data: informe });

  const nuevoSello = new Date().toISOString();
  const { data: hecho, error: e3 } = await sb.from("app_documents").update({ data: doc, updated_at: nuevoSello }).eq("key", CLAVE).eq("updated_at", filaInforme.updated_at).select("key");
  if (e3) throw new Error(e3.message);
  if (!hecho?.length) {
    console.log("RESUMEN: el informe ha cambiado mientras tanto; se repite en la siguiente pasada");
    return 1;
  }
  /* Relectura: un «hecho» sin comprobar no prueba nada (nota guardados-verificados-save-guard). */
  const { data: relectura } = await sb.from("app_documents").select("data").eq("key", CLAVE).maybeSingle();
  const releidos = jugadosDe(relectura?.data);
  if (releidos !== ahoraJugados) throw new Error(`relectura: ${releidos} partidos jugados y se escribieron ${ahoraJugados}`);
  guardaJson(FICHERO_ESTADO, { archivo: sello(ARCHIVO), firma, informe: nuevoSello, hechoEn: nuevoSello });
  guardaJson(FICHERO_HORARIOS, { hechoEn: nuevoSello, partidos: horariosDe(partidosDeLiga(doc)) });
  console.log(`RESUMEN: informe de rivales escrito con Opta hasta la J${doc.opta.hastaJornada} (${leidos.size} partidos nuevos; copia en ${path.relative(RAIZ, copia)})`);
  return 0;
}

module.exports = {
  partidosDeLiga,
  casaEquipos,
  partidoDeOpta,
  leePartidoOpta,
  completaInforme,
  clasificacionDe,
  nombresCasan,
  traduceNombres,
  conocidosDe,
  minutoDe,
  fechaMadrid,
  horariosDe,
  difiere,
  FICHERO_HORARIOS,
};

if (require.main === module) {
  main()
    .then((codigo) => salir(codigo))
    .catch((error) => {
      console.error(`[informe con Opta] ${error.message}`);
      console.log(`RESUMEN: ha fallado (${error.message})`);
      salir(1);
    });
}

/**
 * ACCIONES POR FASE Y EN QUÉ TERMINAN, DE TODA LA LIGA (14/12/2026).
 *
 * El analista: «en réplica de partido será bueno que hubiera un conteo de
 * cantidad de acciones por fase del juego y en qué terminan y en análisis de
 * datos de todos los equipos de la liga también».
 *
 *   node scripts/opta-fases-liga.mjs             pide a Opta lo que falta y sube opta:fases-liga
 *   node scripts/opta-fases-liga.mjs --en-seco   igual, pero deja el documento en .cache/opta y no sube
 *   node scripts/opta-fases-liga.mjs --todo      vuelve a pedir todos los partidos (sin la copia local)
 *
 * Con la sesión de Opta del Chrome del club (la misma que scripts/opta-liga.mjs).
 * Una consulta por partido, agrupada por SECUENCIA de Opta (una tira de acciones
 * de un equipo; Opta la corta cuando el rival actúa, se para el juego o hay un
 * remate). Cada fila trae las banderas de Opta de esa secuencia:
 *
 *   FASE (cómo empieza; la primera que cumpla):
 *     puerta     saque de puerta                       [GoalKick] > 0
 *     banda      saque de banda                        [ThrowIn] > 0
 *     corner     córner                                [Corners] > 0
 *     falta      falta (u otra reanudación)            [SeqTrueOpenPlay] = 0
 *     contra     contraataque (definición de Opta)     [CounterAttack] = 1
 *     arriba     empieza en juego a 40 m o menos de la  [AvgSeqStart] >= 65 m desde la suya
 *                portería rival: robo alto, rechace o segunda jugada (el
 *                [HighTurnovers] de Opta no viene por secuencia: lo pone en el
 *                evento suelto del robo, así que no se puede separar el robo)
 *     elaborado  10 pases o más en juego               [SeqOP10+Pass] = 1
 *     juego      el resto del juego abierto
 *
 *   FINAL (desde el equipo que tiene el balón; el primero que cumpla):
 *     gol / tiro   [SeqEndsInGoal] / [SeqEndsInShot]
 *     faltaOtro    fuera de juego suyo ([Offsides] > 0)
 *     y si no, con la SIGUIENTE secuencia de la misma parte:
 *       del mismo equipo, desde falta              falta (recibida)
 *       del mismo equipo, desde banda/puerta/córner saca
 *       del mismo equipo, en juego                 rechace (toque del rival y la recupera)
 *       del rival, en juego                        pierde (pérdida en juego)
 *       del rival, desde banda/puerta/córner       fuera
 *       del rival, desde falta                     faltaOtro (falta cometida)
 *       no hay más en la parte                     fin
 *
 * Documento `opta:fases-liga` (unos 20 KB): por equipo, partidos y dos matrices
 * fase × final (sus secuencias y las de sus rivales), los grupos (quién juega
 * con quién; el del Castilla es el 1) y las fechas del Castilla para el sello.
 * La copia por partido queda en .cache/opta/fases-liga-partidos.json y los
 * partidos ya hechos no se vuelven a pedir. Lo lee components/data/FasesLiga.tsx.
 */
import fs from "node:fs";
import path from "node:path";

const { conecta, consulta, sesionViva, subeDocs, CASTILLA_OPTA } = await import("./opta-liga.mjs");

const RAIZ = process.cwd();
const CACHE = path.join(RAIZ, ".cache", "opta");
const COPIA = path.join(CACHE, "fases-liga-partidos.json");
const EN_SECO = process.argv.includes("--en-seco");
const TODO = process.argv.includes("--todo");
const LIGA = "Primera División RFEF";
const DOC = "opta:fases-liga";
/* 105 m − 40 m: la secuencia en juego que empieza a 40 m o menos de la portería rival. */
const ROBO_ALTO_M = 65;

const FASES = ["contra", "arriba", "elaborado", "juego", "puerta", "banda", "corner", "falta"];
const FINES = ["gol", "tiro", "falta", "saca", "rechace", "fuera", "faltaOtro", "pierde", "fin"];

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const hoy = (() => {
  const a = new Date();
  return `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, "0")}-${String(a.getDate()).padStart(2, "0")}`;
})();

const METRICAS = ["Sequences", "SeqTrueOpenPlay", "CounterAttack", "AvgSeqStart", "SeqOP10+Pass", "GoalKick", "ThrowIn", "Corners", "SeqEndsInShot", "SeqEndsInGoal", "Offsides"];

/** Las secuencias de un partido, cada una con su dueño, su fase y su final. */
function clasifica(t) {
  const c = (n) => t.cols.indexOf(n);
  const [iT, iS, iP] = [c("teamId"), c("seq"), c("parte")];
  const m = Object.fromEntries(METRICAS.map((k) => [k, c(k)]));
  const v = (f, k) => Number(f[m[k]] ?? 0) || 0;
  /* Una fila por equipo y secuencia: la del dueño es la que tiene [Sequences] = 1. */
  const seqs = t.filas
    .filter((f) => f[iS] != null && f[iS] !== "" && v(f, "Sequences") > 0)
    .map((f) => {
      const reanuda = v(f, "SeqTrueOpenPlay") === 0;
      const inicio = v(f, "GoalKick") > 0 ? "puerta" : v(f, "ThrowIn") > 0 ? "banda" : v(f, "Corners") > 0 ? "corner" : reanuda ? "falta" : "juego";
      const fase = inicio !== "juego" ? inicio : v(f, "CounterAttack") > 0 ? "contra" : v(f, "AvgSeqStart") >= ROBO_ALTO_M ? "arriba" : v(f, "SeqOP10+Pass") > 0 ? "elaborado" : "juego";
      return { team: String(f[iT]), seq: Number(f[iS]), parte: Number(f[iP]), inicio, fase, gol: v(f, "SeqEndsInGoal") > 0, tiro: v(f, "SeqEndsInShot") > 0, offside: v(f, "Offsides") > 0 };
    })
    .sort((a, b) => a.parte - b.parte || a.seq - b.seq);
  const cuenta = new Map();
  for (let i = 0; i < seqs.length; i++) {
    const s = seqs[i];
    const n = seqs[i + 1] && seqs[i + 1].parte === s.parte ? seqs[i + 1] : null;
    let fin;
    if (s.gol) fin = "gol";
    else if (s.tiro) fin = "tiro";
    else if (s.offside) fin = "faltaOtro";
    else if (!n) fin = "fin";
    else if (n.team === s.team) fin = n.inicio === "falta" ? "falta" : n.inicio === "juego" ? "rechace" : "saca";
    else fin = n.inicio === "juego" ? "pierde" : n.inicio === "falta" ? "faltaOtro" : "fuera";
    const k = `${s.team}|${FASES.indexOf(s.fase)}|${FINES.indexOf(fin)}`;
    cuenta.set(k, (cuenta.get(k) ?? 0) + 1);
  }
  /* { teamId: [[fase, fin, n], …] } */
  const out = {};
  for (const [k, n] of cuenta) {
    const [team, f, e] = k.split("|");
    (out[team] ??= []).push([Number(f), Number(e), n]);
  }
  return { porEquipo: out, n: seqs.length };
}

async function principal() {
  const { evalua, cierra } = await conecta();
  if (!(await sesionViva(evalua))) throw new Error("La sesión de Opta ha caducado: entra a mano en la ventana de Opta (perfil rmcf-opta) y vuelve a lanzarlo.");

  const temporadas = await evalua(`fetch("/dp/descriptor/query?name=queryFindSeasons&isOpponent=false&reportType=summary&site=realmadrid").then((r) => r.json()).then((j) => j._data.rows)`);
  const rfef = temporadas.filter((t) => t[3] === LIGA).sort((a, b) => String(b[5]).localeCompare(String(a[5])))[0];
  if (!rfef) throw new Error(`No encuentro ${LIGA} en Opta.`);
  const S = { sseas: [rfef[0]] };
  console.log(`Temporada: ${rfef[1]}`);

  /* Los partidos jugados (dos filas por partido, una por equipo). */
  const lista = await consulta(evalua, `SELECT game.gameId as partido, format("date","yyyy-MM-dd",game.gameDate) as fecha, teamId, fullName as equipo, [GM] FROM team 't' BY game LIMIT 3000`, S, "team t", 150_000);
  const partidos = new Map();
  for (const f of lista.filas) {
    const id = String(f[0]);
    if (!partidos.has(id)) partidos.set(id, { fecha: String(f[1]).slice(0, 10), equipos: {} });
    partidos.get(id).equipos[String(f[2])] = String(f[3] ?? "");
  }
  console.log(`Partidos en Opta: ${partidos.size}`);

  let copia = {};
  if (!TODO && fs.existsSync(COPIA)) {
    try {
      copia = JSON.parse(fs.readFileSync(COPIA, "utf8"));
    } catch {
      copia = {};
    }
  }
  const faltan = [...partidos.keys()].filter((id) => !copia[id] && Object.keys(partidos.get(id).equipos).length === 2);
  console.log(`Por pedir: ${faltan.length} (ya hechos: ${Object.keys(copia).length})`);

  let k = 0;
  for (const id of faltan) {
    const limpio = id.replace(/[^a-z0-9]/gi, "");
    const q = `SELECT teamId, event.sequenceId as seq, min(event.period) as parte, ${METRICAS.map((m) => `[${m}]`).join(",")} FROM team BY event WHERE game.gameId = '${limpio}' GROUP BY teamId, event.sequenceId LIMIT 3000`;
    let t = null;
    for (let intento = 1; !t; intento++) {
      try {
        t = await consulta(evalua, q, S, "team t", 90_000);
      } catch (e) {
        if (intento >= 3) {
          console.log(`AVISO: ${id} no sale (${String(e?.message ?? e).slice(0, 120)}); se pide la próxima vez.`);
          break;
        }
        await espera(4000 * intento);
      }
    }
    k++;
    if (!t) continue;
    const { porEquipo, n } = clasifica(t);
    const p = partidos.get(id);
    /* Un partido a medias (o sin evento a evento) no se guarda: se vuelve a pedir. */
    const completo = n >= 120 && Object.keys(porEquipo).length === 2 && p.fecha < hoy;
    if (completo) copia[id] = { fecha: p.fecha, equipos: p.equipos, porEquipo };
    process.stdout.write(`  ${k}/${faltan.length} partidos${completo ? "" : ` (${id}: ${n} secuencias, no se guarda)`}\r`);
  }
  if (faltan.length) process.stdout.write("\n");
  cierra();

  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(COPIA, JSON.stringify(copia));

  /* Lo de cada equipo, y los grupos (quién juega con quién). */
  const vacia = () => FASES.map(() => FINES.map(() => 0));
  const equipos = new Map();
  const vecinos = new Map();
  const de = (id, nombre) => {
    if (!equipos.has(id)) equipos.set(id, { teamId: id, nombre, partidos: 0, ultima: "", fechas: [], favor: vacia(), contra: vacia() });
    const e = equipos.get(id);
    if (nombre) e.nombre = nombre;
    return e;
  };
  for (const g of Object.values(copia)) {
    const ids = Object.keys(g.equipos);
    if (ids.length !== 2) continue;
    for (const [a, b] of [ids, [...ids].reverse()]) {
      const e = de(a, g.equipos[a]);
      e.partidos += 1;
      if (g.fecha > e.ultima) e.ultima = g.fecha;
      e.fechas.push(g.fecha);
      for (const [f, fin, n] of g.porEquipo[a] ?? []) e.favor[f][fin] += n;
      for (const [f, fin, n] of g.porEquipo[b] ?? []) e.contra[f][fin] += n;
      if (!vecinos.has(a)) vecinos.set(a, new Set());
      vecinos.get(a).add(b);
    }
  }
  const grupo = new Map();
  let ng = 0;
  for (const inicio of [CASTILLA_OPTA, ...vecinos.keys()]) {
    if (!vecinos.has(inicio) || grupo.has(inicio)) continue;
    ng += 1;
    const pila = [inicio];
    while (pila.length) {
      const x = pila.pop();
      if (grupo.has(x)) continue;
      grupo.set(x, ng);
      for (const y of vecinos.get(x) ?? []) if (!grupo.has(y)) pila.push(y);
    }
  }
  const castilla = equipos.get(CASTILLA_OPTA);
  const doc = {
    actualizado: new Date().toISOString(),
    version: 1,
    temporada: rfef[1],
    fases: FASES,
    fines: FINES,
    partidos: Object.keys(copia).length,
    hasta: Object.values(copia).reduce((m, g) => (g.fecha > m ? g.fecha : m), ""),
    fechasCastilla: castilla ? [...castilla.fechas].sort() : [],
    equipos: [...equipos.values()].map((e) => ({ teamId: e.teamId, nombre: e.nombre, partidos: e.partidos, ultima: e.ultima, favor: e.favor, contra: e.contra, grupo: grupo.get(e.teamId) ?? 0, castilla: e.teamId === CASTILLA_OPTA })),
  };
  fs.writeFileSync(path.join(CACHE, "opta-fases-liga.json"), JSON.stringify(doc));
  console.log(`Acciones por fase: ${doc.partidos} partidos, ${doc.equipos.length} equipos, ${Math.round(JSON.stringify(doc).length / 1024)} KB.`);
  if (EN_SECO) {
    console.log("En seco: no se sube nada.");
    return;
  }
  await subeDocs({ [DOC]: doc });
}

principal()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(String(e?.message ?? e));
    process.exit(1);
  });

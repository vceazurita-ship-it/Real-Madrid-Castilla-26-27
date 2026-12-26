/**
 * EL GOL DE /abp-goles EN OPTA (26/12/2026).
 *
 * Petición del analista: «la sección de goles de ABP que lleve al gol en
 * Opta, no al resumen de YouTube».
 *
 * La lista de /abp-goles sale de Wyscout (public/data/abp-goles.json: partido
 * de Wyscout, minuto, equipo, goleador). Para abrir el gol en ProVision hacen
 * falta el partido de Opta, la parte y el segundo del reloj (`gameClock`).
 * Este script pide a Opta todos los goles de cada competición y casa cada gol
 * de la lista con el suyo: mismo día (±1), los dos equipos, el equipo que
 * marca y el minuto (±3), con el apellido del goleador para desempatar.
 *
 * Deja el documento `opta:abp-goles` (Supabase, no el repo: es dato de Opta)
 * = { actualizado, goles: { "<idWyscout>|<min>|<parte>": [partido, fecha,
 * parte, segundo] }, sinCasar }. La pantalla lo lee y abre el corte de B2 si
 * lo hay (opta:goles-video) o el Event Log de ProVision en ese segundo.
 *
 *   node scripts/abp-goles-opta.mjs            todas las competiciones
 *   node scripts/abp-goles-opta.mjs --en-seco  casa y cuenta, no guarda
 *
 *   node scripts/abp-goles-opta.mjs --forzar   guarda aunque baje mucho el total
 *
 * 26/12/2026: antes de guardar se lee el `opta:abp-goles` anterior y se
 * conservan sus goles de las competiciones que esta vez han fallado (Opta no
 * la da) o no han casado ninguno; y si el total cae por debajo del 90 % del
 * anterior sin que la lista de Wyscout haya menguado, no se guarda.
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 8 sin Opta (Chrome o cuenta) · 1 fallo.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { guardaDoc, leeDoc } from "./docs-base.mjs";
import { conectaOpta } from "./opta-ssql.mjs";

const require = createRequire(import.meta.url);
const { entorno } = require("./supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const EN_SECO = process.argv.includes("--en-seco");
const FORZAR = process.argv.includes("--forzar");

/* Competición de abp-goles.json → nombre de Opta (queryFindSeasons, sin tildes). */
const OPTA = {
  "primera-rfef-g1": "Primera División RFEF",
  "primera-rfef-g2": "Primera División RFEF",
  laliga: "Primera Division",
  segunda: "Segunda Division",
  "premier-league": "Premier League",
  "serie-a": "Serie A",
  bundesliga: "Bundesliga",
  "ligue-1": "Ligue 1",
  champions: "UEFA Champions League",
};

function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
}

const llano = (v) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .trim();

/* Palabras que no distinguen a un equipo («Club», «CF», «II»…). */
const VACIAS = new Set(["club", "cf", "fc", "cd", "ud", "sd", "rcd", "ca", "ac", "as", "ss", "sc", "afc", "real", "de", "la", "el", "del", "1924", "ii", "b", "the", "u", "ad", "ce", "cp", "sv", "vfb", "vfl", "tsg", "rc", "ogc", "us", "olympique", "borussia", "fk", "sporting"]);
const palabras = (n) => new Set(llano(n).split(" ").filter((w) => w.length > 1 && !VACIAS.has(w)));

/* Parecido de dos nombres de equipo: palabras en común o una dentro de otra. */
function parecido(a, b) {
  const A = palabras(a);
  const B = palabras(b);
  if (!A.size || !B.size) return llano(a) === llano(b) ? 1 : 0;
  let comun = 0;
  for (const w of A) if ([...B].some((x) => x === w || (w.length >= 4 && (x.startsWith(w) || w.startsWith(x))))) comun++;
  return comun / Math.min(A.size, B.size);
}

/* Wyscout → Opta cuando el nombre no se parece (filiales y siglas). */
const ALIAS = {
  "real madrid castilla": "real madrid ii",
  "atletico madrid b": "atletico madrileno",
  "deportivo fabril": "deportivo de a coruna ii",
  "bilbao athletic": "athletic club ii",
  /* En Primera RFEF Wyscout llama así al filial (el primer equipo es «Athletic Club»). */
  "athletic bilbao": "athletic club ii",
  "villarreal b": "villarreal ii",
  "celta fortuna": "celta de vigo ii",
  "real sociedad b": "real sociedad ii",
  psg: "paris saint germain",
  paris: "paris fc",
  "angers sco": "angers",
};
const canon = (n) => ALIAS[llano(n)] ?? llano(n);

const filial = (n) => /\b(ii|b)\b/.test(llano(n));
const parecidoEquipo = (a, b) => {
  const [x, y] = [canon(a), canon(b)];
  if (x === y) return 1;
  return filial(x) !== filial(y) ? 0 : parecido(x, y);
};

const dias = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 86_400_000);

const apellido = (n) => {
  const p = llano(n).split(" ").filter(Boolean);
  return p[p.length - 1] ?? "";
};

/* Minuto de Opta a partir del reloj corrido: 0-59 s = minuto 1. */
const minutoOpta = (seg) => Math.floor(seg / 60) + 1;

const datos = JSON.parse(fs.readFileSync(path.join(RAIZ, "public", "data", "abp-goles.json"), "utf8"));

const opta = await conectaOpta();
if (!opta) {
  fin(8, "sin Opta: ni el Chrome del club (9335) ni OPTA_USUARIO/OPTA_CLAVE");
} else {
  try {
    const porNombre = new Map();
    const goles = {};
    const sinCasar = [];
    const cuenta = [];
    /* Competiciones que esta vez no han dado nada: se les deja lo de la vez anterior. */
    const sinDato = [];
    const fallidas = new Set();
    for (const c of datos.competiciones) {
      const nombre = OPTA[c.slug];
      if (!nombre) {
        cuenta.push(`${c.slug}: sin competición de Opta`);
        sinDato.push(c);
        continue;
      }
      if (!porNombre.has(nombre)) {
        let filas = [];
        try {
          const sseas = await opta.temporada(nombre);
          const r = await opta.consulta(
            `SELECT game.gameId as partido, format("date","yyyy-MM-dd",game.gameDate) as fecha, newest(team.game.fullName) AS equipo, opponent.game.fullName as rival, event.period as parte, event.gameClock as segundo, event.playType as tipo, lookup(event.shooter,fullName) AS tirador FROM team BY event WHERE event.playType IN ('GOAL','PENALTYGOAL') ORDER BY game.gameDate DEFAULT LIMIT 20000`,
            { sseas: [sseas] },
            "team t",
          );
          const i = Object.fromEntries(r.cols.map((k, n) => [k, n]));
          filas = r.filas.map((f) => ({ partido: f[i.partido], fecha: f[i.fecha], equipo: f[i.equipo], rival: f[i.rival], parte: Number(f[i.parte]), segundo: Number(f[i.segundo]), tirador: f[i.tirador] ?? "" }));
          console.log(`${nombre}: ${filas.length} goles en Opta`);
        } catch (e) {
          if (e?.sesion) throw e;
          fallidas.add(nombre);
          console.log(`${nombre}: no la da Opta (${String(e?.message ?? e).slice(0, 120)})`);
        }
        porNombre.set(nombre, filas);
      }
      const deOpta = porNombre.get(nombre);
      /* Partido de Wyscout → partido de Opta (una vez por partido). */
      const partidoDe = new Map();
      let casados = 0;
      for (const g of c.goles) {
        if (!partidoDe.has(g.id)) {
          let mejor = null;
          let puntos = 0;
          const vistos = new Set();
          for (const o of deOpta) {
            if (vistos.has(o.partido) || dias(o.fecha, g.f) > 1) continue;
            vistos.add(o.partido);
            /* Los dos equipos, en cualquier orden. */
            const p = Math.max(
              Math.min(parecidoEquipo(g.eq, o.equipo), parecidoEquipo(g.rival, o.rival)),
              Math.min(parecidoEquipo(g.eq, o.rival), parecidoEquipo(g.rival, o.equipo)),
            );
            if (p > puntos) {
              puntos = p;
              mejor = o.partido;
            }
          }
          partidoDe.set(g.id, puntos >= 0.5 ? mejor : null);
        }
        const partido = partidoDe.get(g.id);
        const candidatos = partido ? deOpta.filter((o) => o.partido === partido && o.parte === (g.parte ?? o.parte) && parecidoEquipo(g.eq, o.equipo) >= 0.5) : [];
        let elegido = null;
        let mejorNota = Infinity;
        for (const o of candidatos) {
          const dm = Math.abs(minutoOpta(o.segundo) - g.min);
          if (dm > 3) continue;
          const nota = dm - (g.rm && apellido(g.rm) && llano(o.tirador).includes(apellido(g.rm)) ? 2 : 0);
          if (nota < mejorNota) {
            mejorNota = nota;
            elegido = o;
          }
        }
        if (elegido) {
          goles[`${g.id}|${g.min}|${g.parte ?? ""}`] = [elegido.partido, elegido.fecha, elegido.parte, elegido.segundo];
          casados++;
        } else sinCasar.push(`${c.slug} ${g.f} ${g.eq}-${g.rival} ${g.min}′ ${g.rm ?? ""}${partido ? "" : " (sin partido)"}`);
      }
      if (fallidas.has(nombre) || (casados === 0 && c.goles.length > 0)) sinDato.push(c);
      cuenta.push(`${c.slug} ${casados}/${c.goles.length}`);
      console.log(`  ${c.nombre}: ${casados} de ${c.goles.length} casados`);
    }
    opta.cierra();
    const deTodos = datos.competiciones.reduce((s, c) => s + c.goles.length, 0);
    if (sinCasar.length) console.log(`Sin casar (${sinCasar.length}), los primeros:\n  ${sinCasar.slice(0, 25).join("\n  ")}`);

    /* Lo de la vez anterior para las competiciones sin dato esta vez. */
    const previo = await leeDoc("opta:abp-goles");
    const golesPrevios = previo?.goles && typeof previo.goles === "object" ? previo.goles : {};
    const totalPrevio = Object.keys(golesPrevios).length;
    let conservados = 0;
    for (const c of sinDato) {
      const ids = new Set(c.goles.map((g) => `${g.id}|`));
      for (const [k, v] of Object.entries(golesPrevios)) {
        if (goles[k] || ![...ids].some((p) => k.startsWith(p))) continue;
        goles[k] = v;
        conservados++;
      }
    }
    if (conservados) console.log(`Conservados ${conservados} goles de la vez anterior (${sinDato.map((c) => c.slug).join(", ")}: sin dato esta vez).`);
    const total = Object.keys(goles).length;

    /* Si cae mucho sin que la lista haya menguado, algo ha fallado: no se pisa lo bueno. */
    const listaMengua = Number(previo?.deTodos) > 0 && deTodos < Number(previo.deTodos) * 0.9;
    const cae = !FORZAR && totalPrevio > 0 && total < totalPrevio * 0.9 && !listaMengua;
    if (cae) {
      fin(1, `no se guarda: ${total} goles casados frente a ${totalPrevio} la vez anterior (cae más del 10 % sin que la lista de Wyscout haya menguado; --forzar para guardarlo igual) (${cuenta.join(" · ")})`);
    } else if (!EN_SECO) {
      await guardaDoc("opta:abp-goles", "opta", { actualizado: new Date().toISOString(), generadoLista: datos.generado, goles, sinCasar: sinCasar.length, deTodos });
      console.log("Guardado opta:abp-goles.");
    }
    if (!cae) fin(0, `${total} de ${deTodos} goles de balón parado con su gol en Opta (${cuenta.join(" · ")})${EN_SECO ? " · en seco" : ""}`);
  } catch (e) {
    try {
      opta.cierra();
    } catch {
      /* nada */
    }
    fin(e?.sesion ? 8 : 1, e?.sesion ? "la sesión de Opta ha caducado" : `fallo: ${String(e?.message ?? e).slice(0, 200)}`);
  }
}

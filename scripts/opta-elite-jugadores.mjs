/**
 * LA ÉLITE EN OPTA PARA EL ÁREA DE MEJORA (30/11/2026).
 *
 * Petición del analista: «quiero poder hacer comparativas con otros jugadores
 * de Premier, Liga española, Serie A, liga francesa y Champions como hacemos
 * con datos de Wyscout, en la misma página». El bloque «Opta · frente a su
 * puesto» de /individual sólo comparaba con Primera RFEF (`opta:jugadores`).
 *
 * Baja de Opta ProVision (el Chrome de Opta del club, puerto 9335) la
 * temporada de los jugadores de cada competición con las MISMAS métricas que
 * `opta:jugadores` (las de scripts/opta-liga.mjs), y deja un documento por
 * competición: `opta:elite-jugadores:<clave>` = { liga, temporada, minimo,
 * actualizado, cols, filas }. Sólo los que pueden servir de vara: 450′ o más
 * en las ligas, 270′ en la Champions (ocho partidos en la fase de liga).
 * Ni al repo (es público y es dato con licencia) ni a public/: a Supabase,
 * como el resto de Opta.
 *
 *   node scripts/opta-elite-jugadores.mjs              las cinco
 *   node scripts/opta-elite-jugadores.mjs --liga premier
 *   node scripts/opta-elite-jugadores.mjs --nombres    lista las competiciones que da Opta (para casar nombres)
 *   node scripts/opta-elite-jugadores.mjs --ver        dice qué bajaría, sin guardar
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 8 falta el Chrome de Opta o su sesión · 1 fallo.
 */
import { createRequire } from "node:module";
import { guardaDoc } from "./docs-base.mjs";
import { abreChromeOpta, conectaOpta } from "./opta-ssql.mjs";

const require = createRequire(import.meta.url);
const { entorno } = require("./supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

/* Las competiciones: el nombre de Opta (sin tildes ni mayúsculas) y otros por si cambia. */
export const LIGAS_ELITE = [
  { clave: "laliga", liga: "LaLiga", nombres: ["Primera Division", "LaLiga", "La Liga"], minimo: 450 },
  { clave: "premier", liga: "Premier League", nombres: ["Premier League"], minimo: 450 },
  { clave: "serie-a", liga: "Serie A", nombres: ["Serie A"], minimo: 450 },
  { clave: "ligue-1", liga: "Ligue 1", nombres: ["Ligue 1"], minimo: 450 },
  { clave: "champions", liga: "Champions League", nombres: ["UEFA Champions League", "Champions League"], minimo: 270 },
];

/* Las mismas métricas que opta:jugadores (scripts/opta-liga.mjs, JUGADOR_CATEGORIA). */
const METRICAS = [
  "GM", "Min", "Age", "Touches", "PsAtt", "Pass%", "Ps%InA3rd", "Chance", "KeyPass", "Ast", "xA",
  "Goal", "GoalExPn", "ExpG", "ShtIncBl", "SOG", "OnTarget%", "TouchOpBox", "TchsA3", "TchsM3", "TchsD3",
  "Crosses", "CrossCmp", "CrossOpen", "LgBall", "LgBallCp", "LongBall%", "ThrghBalls", "ThrghBlCmp",
  "1v1InBox", "Sc1v1InBox", "KPAf1v1", "Tackle%", "Duel%", "AerialWon", "Aerial%", "Arl%AH", "Arl%DH",
  "Recovery", "PosWonA3rd", "PosWonM3rd", "PosWonD3rd", "Int", "IntA3", "Clrnce", "CrossBlkd",
  "FoulCom", "FoulSuf", "Yellow", "PossLost", "PsLostA3", "PsLostM3", "PsLostD3", "Disposs",
  "Corners", "KeyPsCrn", "KeyPsFK", "AstCrnr", "AstFK", "GoalDirFK", "ShotDirFK", "CrossFK", "CrossCmpFK",
  "Saves", "SvInBox", "SvOutBox", "CrossClaim", "CrossPunch", "GAg", "ExpGAg", "GABA",
];
const BASE = "playerId, fullName as jugador, newest(team.game.teamId) as teamId, newest(team.game.fullName) as equipo, mode(game.gameDetailedPosition) as puesto";
const N_CLAVE = 5;
const TROZO = 90;

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const VER = process.argv.includes("--ver");
const NOMBRES = process.argv.includes("--nombres");
const SOLO = arg("liga");

function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
}


await abreChromeOpta();
const opta = await conectaOpta();
if (!opta) {
  fin(8, "no está abierto el Chrome de Opta del club (puerto 9335) con ProVision");
} else {
  try {
    if (NOMBRES) {
      const vistas = new Set();
      for (const l of LIGAS_ELITE) for (const n of l.nombres) {
        try {
          await opta.temporada(n);
          vistas.add(`${l.clave}: «${n}» sí`);
        } catch {
          vistas.add(`${l.clave}: «${n}» no`);
        }
      }
      console.log([...vistas].join("\n"));
      opta.cierra();
      fin(0, "nombres mirados");
    } else {
      const hechas = [];
      const fallos = [];
      for (const l of LIGAS_ELITE.filter((x) => !SOLO || x.clave === SOLO)) {
        let sseas = null;
        for (const n of l.nombres) {
          try {
            sseas = await opta.temporada(n);
            break;
          } catch {
            /* el siguiente nombre */
          }
        }
        if (!sseas) {
          fallos.push(`${l.liga}: Opta no la da con ese nombre`);
          console.log(`${l.liga}: no la encuentro en Opta`);
          continue;
        }
        console.log(`${l.liga}: jugadores…`);
        let cols = null;
        const filas = new Map();
        let ancho = 0;
        for (let i = 0; i < METRICAS.length; i += TROZO) {
          const parte = METRICAS.slice(i, i + TROZO);
          const r = await opta.consulta(`SELECT ${BASE}, ${parte.map((m) => `[${m}]`).join(",")} FROM player 'p' WHERE (game.player) RANK order ORDER BY [Min] DESC LIMIT 3000`, { sseas: [sseas] }, "player p");
          const salto = r.cols[0] == null ? 1 : 0;
          const rcols = r.cols.slice(salto);
          if (!cols) cols = rcols.slice(0, N_CLAVE);
          cols.push(...rcols.slice(N_CLAVE));
          for (const fila of r.filas) {
            const v = fila.slice(salto);
            const k = v.slice(0, N_CLAVE).join("|");
            if (!filas.has(k)) filas.set(k, [...v.slice(0, N_CLAVE), ...Array(ancho).fill(null)]);
            const suya = filas.get(k);
            if (suya.length === N_CLAVE + ancho) suya.push(...v.slice(N_CLAVE));
          }
          ancho += rcols.length - N_CLAVE;
          for (const suya of filas.values()) while (suya.length < N_CLAVE + ancho) suya.push(null);
        }
        const iMin = cols.indexOf("Min");
        const buenas = [...filas.values()].filter((f) => (Number(f[iMin]) || 0) >= l.minimo);
        console.log(`  ${filas.size} jugadores, ${buenas.length} con ${l.minimo}′ o más`);
        if (!VER) {
          const doc = { liga: l.liga, clave: l.clave, temporada: String(sseas), minimo: l.minimo, actualizado: new Date().toISOString(), cols, filas: buenas };
          await guardaDoc(`opta:elite-jugadores:${l.clave}`, "opta", doc);
          console.log(`  guardado opta:elite-jugadores:${l.clave} (${Math.round(JSON.stringify(doc).length / 1024)} KB)`);
        }
        hechas.push(`${l.liga} ${buenas.length}`);
      }
      opta.cierra();
      fin(hechas.length ? 0 : 1, `${VER ? "(--ver) " : ""}${hechas.join(", ") || "ninguna"}${fallos.length ? `; ${fallos.join("; ")}` : ""}`);
    }
  } catch (e) {
    opta.cierra();
    fin(e.sesion ? 8 : 1, e.sesion ? "la sesión de Opta ha caducado: entra en ProVision en el Chrome de Opta del club" : `Opta: ${e.message}`);
  }
}

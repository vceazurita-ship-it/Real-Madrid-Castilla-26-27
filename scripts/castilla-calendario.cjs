/**
 * NUESTRO CALENDARIO: DE LA WEB DEL CLUB (desde el 30/12/2026; antes, BeSoccer).
 *
 * 30/12/2026: BeSoccer sirve una página antirrobots desde el 02/12. Ahora manda el
 * calendario oficial de realmadrid.com (lib/castilla/calendario-club.ts): jornada,
 * hora oficial y marcador; los nombres de los rivales se quedan como estaban.
 * BeSoccer sólo si el club no contesta y BeSoccer está abierto.
 *
 * La plataforma sabía las fechas de los rivales pero no las nuestras: el
 * calendario de la quiniela se quedó **sin los partidos del Castilla** a
 * propósito (los pronósticos van por índice) y las hojas no traen la hora. Y
 * sin la fecha del próximo partido no se puede montar la semana: no es lo mismo
 * de domingo a domingo que de sábado a viernes.
 *
 * Así que se lee la ficha del Castilla en BeSoccer y se guarda en Supabase, en
 * el documento **`castilla:calendario`**:
 *
 *   { partidos: [...], actualizadoEn }
 *
 * De ahí come `/abp-microciclo` para proponer el boceto de la semana.
 *
 * Corre en ESTE ordenador y no en el servidor: BeSoccer contesta a las IP de
 * centro de datos con una página sin calendario ([[jornada-nocturna]]). Va como
 * un paso más de `scripts/jornada-nocturna.cmd`.
 *
 *   node scripts/castilla-calendario.cjs          → lo baja y lo guarda
 *   node scripts/castilla-calendario.cjs --ver    → lo enseña, sin escribir
 */

const { execFileSync } = require("node:child_process");
const path = require("path");

const RAIZ = path.join(__dirname, "..");

require(path.join(RAIZ, "scripts/cargador-ts.cjs"));

const { createClient } = require(path.join(RAIZ, "lib/datos/cliente.cjs")); /* con reserva */

const { leeCalendario } = require(path.join(RAIZ, "lib/quiniela/besoccer.ts"));
const { traeCrudos, tramosDeTemporada } = require(path.join(RAIZ, "lib/club/partidos-casa.ts"));
const { delClub, juntaConPrevio } = require(path.join(RAIZ, "lib/castilla/calendario-club.ts"));
const { CLAVE_CALENDARIO, DESDE, ordenaPartidos } = require(
  path.join(RAIZ, "lib/castilla/calendario.ts"),
);

const { entorno, salir } = require(path.join(RAIZ, "scripts/supabase-local.cjs"));

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";

const URL_CASTILLA = "https://es.besoccer.com/equipo/partidos/rm-castilla";

const soloVer = process.argv.includes("--ver");

function pagina(url) {
  const MARCA = "\n@@ESTADO@@";

  try {
    const salida = execFileSync(
      "curl",
      [
        "-s", "--compressed", "--max-time", "45",
        "-H", `User-Agent: ${UA}`,
        "-H", "Accept: text/html,application/xhtml+xml",
        "-H", "Accept-Language: es-ES,es;q=0.9",
        "-w", `${MARCA}%{http_code}`,
        url,
      ],
      { maxBuffer: 64 * 1024 * 1024, encoding: "utf8" },
    );

    const corte = salida.lastIndexOf(MARCA);

    return corte === -1
      ? { cuerpo: salida, estado: 0 }
      : {
          cuerpo: salida.slice(0, corte),
          estado: Number(salida.slice(corte + MARCA.length).trim()) || 0,
        };
  } catch (error) {
    console.warn(`  (no se ha podido pedir ${url}: ${error.message})`);

    return { cuerpo: "", estado: 0 };
  }
}

/** Lo que ya hay guardado (para conservar los nombres de los rivales y las horas sin oficializar). */
async function previos(env) {
  if (!env) return [];
  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const { data, error } = await supabase.from("app_documents").select("data").eq("key", CLAVE_CALENDARIO).maybeSingle();
  /* Sin leer lo guardado no se escribe: se perderían los nombres de siempre, las horas de la RFEF y los marcadores de Opta. */
  if (error) throw new Error(`no se ha podido leer ${CLAVE_CALENDARIO}: ${error.message}`);
  return Array.isArray(data?.data?.partidos) ? data.data.partidos : [];
}

/** El calendario oficial del club, la temporada entera en tramos de tres meses. */
async function delCalendarioDelClub() {
  const crudos = [];
  for (const [desde, hasta] of tramosDeTemporada()) crudos.push(...(await traeCrudos(desde, hasta)));
  return delClub(crudos);
}

/** BeSoccer, sólo si está abierto (scripts/besoccer-abierto.cjs sale con 0). */
function deBesoccer() {
  try {
    execFileSync(process.execPath, [path.join(RAIZ, "scripts", "besoccer-abierto.cjs")], { stdio: "ignore", timeout: 60_000 });
  } catch {
    return { partidos: [], motivo: "BeSoccer sigue con la página antirrobots" };
  }
  const { cuerpo, estado } = pagina(URL_CASTILLA);
  /* La página trae DOS temporadas, las dos con «Jornada 4»: se corta por fecha. */
  const partidos = ordenaPartidos((cuerpo ? leeCalendario(cuerpo) : []).filter((uno) => uno.cuando >= DESDE));
  return { partidos, motivo: partidos.length ? "" : `BeSoccer ha contestado ${estado} sin partidos` };
}

async function main() {
  const env = entorno();
  let antes;
  try {
    antes = await previos(env);
  } catch (error) {
    console.log(`RESUMEN: calendario del Castilla sin tocar: ${error.message}; se reintenta en la próxima pasada`);
    return salir(0);
  }
  let partidos = [];
  let fuente = "la web del club";
  let detalle = "";
  try {
    const club = await delCalendarioDelClub();
    if (club.length) {
      const junto = juntaConPrevio(club, antes);
      partidos = ordenaPartidos(junto.partidos);
      detalle = ` · ${junto.cambiados} cambiado(s), ${junto.nuevos} nuevo(s)`;
    }
  } catch (error) {
    console.warn(`[calendario] la web del club no contesta (${error.message}); pruebo BeSoccer si está abierto.`);
  }
  if (!partidos.length) {
    const b = deBesoccer();
    partidos = b.partidos;
    fuente = "BeSoccer";
    if (!partidos.length) {
      console.log(`RESUMEN: calendario del Castilla sin cambios: ni la web del club ni BeSoccer lo han dado (${b.motivo}); se queda el guardado`);
      /* No es un fallo de la noche: el guardado sigue valiendo y se reintenta en la próxima pasada. */
      return salir(0);
    }
  }

  const jugados = partidos.filter((uno) => uno.golesLocal !== null).length;

  console.log(`[calendario] ${partidos.length} partidos, ${jugados} jugados.`);

  const siguiente = partidos.find((uno) => uno.golesLocal === null);

  if (siguiente) {
    console.log(
      `[calendario] el próximo: J${siguiente.jornada} · ${siguiente.cuando} · ${siguiente.local} - ${siguiente.visitante}`,
    );
  }

  if (soloVer) {
    for (const uno of partidos.slice(0, 8)) {
      console.log(`  J${uno.jornada} ${uno.cuando} ${uno.local} - ${uno.visitante}`);
    }

    return salir(0);
  }

  if (!env) {
    console.error("[calendario] faltan las llaves de Supabase.");

    return salir(1);
  }

  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  const { error } = await supabase.from("app_documents").upsert(
    {
      key: CLAVE_CALENDARIO,
      kind: "castilla",
      data: { partidos, actualizadoEn: new Date().toISOString() },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );

  if (error) {
    console.error(`[calendario] no se ha podido guardar: ${error.message}`);

    return salir(1);
  }

  console.log(
    `RESUMEN: calendario del Castilla al día con ${fuente} (${partidos.length} partidos${
      siguiente ? `, el próximo el ${siguiente.cuando.slice(0, 10)}` : ""
    }${detalle})`,
  );

  return salir(0);
}

main().catch((error) => {
  console.error(`[calendario] ${error.message}`);

  salir(1);
});

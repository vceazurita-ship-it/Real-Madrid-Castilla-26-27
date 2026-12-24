/**
 * ALTAS Y BAJAS DE LOS RIVALES SIN BESOCCER (24/12/2026).
 *
 *   node scripts/rivals-cotejo-opta.mjs              en seco: lo que publicaría
 *   node scripts/rivals-cotejo-opta.mjs --escribir   lo deja en rivals:cotejo
 *
 * Desde el 02/12 BeSoccer sirve una página antirrobots y `rivals-cotejo.mjs`
 * (que leía la plantilla de cada rival en BeSoccer) ya no puede mirar nada: el
 * aviso de fichajes de la portada se quedó en el cotejo del 01/12 y en Ajustes
 * → Actualizaciones salía atrasado cada día.
 *
 * Lo que sí llega cada jornada son las alineaciones de Opta, ya metidas en
 * `rivals:informe` por `rivals-informe-opta.cjs` (titulares y suplentes que
 * jugaron, con la foto de BeSoccer cuando el jugador ya se conocía). Así que el
 * cotejo se hace con quien JUEGA:
 *
 * - **Alta**: alguien que ha jugado con el rival en un partido de Opta y que no
 *   está en su plantilla de la hoja. Se empareja como siempre (`empareja` de
 *   rivals-cotejo.mjs): primero por el id de la foto, luego por nombre
 *   exigiendo el último apellido. Si además no tiene foto de BeSoccer, es que
 *   BeSoccer tampoco lo conocía el 01/12: fichaje casi seguro.
 * - **Baja**: Opta no da plantillas, sólo quién juega, y no jugar no es irse.
 *   Se quedan las bajas que vio BeSoccer mientras sigan sin marcar en la hoja,
 *   salvo que el jugador haya vuelto a jugar (entonces no era baja).
 * - Las altas que vio BeSoccer siguen mientras no estén en la hoja.
 *
 * Mismo formato que rivals-cotejo.mjs, así que la portada no cambia. Con
 * `fuente: "opta"`. Si BeSoccer vuelve, rivals-cotejo.mjs lo rehace entero.
 * Seguro: no publica si se han mirado menos de 10 equipos.
 */
import { cargaHoja, empareja, resfuId, normalize, TEAM_SLUGS } from "./rivals-cotejo.mjs";
import { leeDoc, guardaDoc } from "./docs-base.mjs";

const ESCRIBIR = process.argv.includes("--escribir");

const PUESTO = { PT: "Portero", DF: "Defensa", MC: "Centrocampista", DL: "Delantero" };

const sueltos = (t) => normalize(t).split(" ").filter(Boolean);

/* ¿«A. Luque» / «Ibai Gómez» es esta fila de la hoja? Todo lo largo de Opta
   tiene que estar en la hoja; una inicial, al principio de alguno de sus nombres. */
function casaCorto(nombre, fila) {
  const hoja = new Set([...sueltos(fila.JUGADOR), ...sueltos(fila["NOMBRE DEPORTIVO"])]);
  const suyos = sueltos(nombre);
  const largos = suyos.filter((t) => t.length > 1);
  const iniciales = suyos.filter((t) => t.length === 1);

  if (!largos.length || !largos.every((t) => hoja.has(t))) return false;

  return iniciales.every((i) => [...hoja].some((t) => t.startsWith(i)));
}

const enHoja = (fila) => String(fila.ESTADO || "").toUpperCase() !== "NO EN PLANTILLA";

async function main() {
  const [hoja, informe, anterior] = await Promise.all([
    cargaHoja(),
    leeDoc("rivals:informe"),
    leeDoc("rivals:cotejo").catch(() => null),
  ]);

  if (!informe?.porId) throw new Error("rivals:informe no ha llegado");

  const previo = new Map((anterior?.pendientes ?? []).map((u) => [u.equipo, u]));
  const salida = [];
  let mirados = 0;

  for (const equipo of Object.keys(TEAM_SLUGS)) {
    const filas = hoja.filter((f) => f.ID_EQUIPO === equipo && String(f.JUGADOR || "").trim());
    const onces = (informe.porId[equipo]?.onces ?? []).filter((o) => o.origen === "opta");

    if (!filas.length || !onces.length) {
      console.log(`${equipo}: sin ${filas.length ? "partidos de Opta" : "plantilla en la hoja"}`);
      continue;
    }

    mirados += 1;

    /* Quien ha jugado: titulares y suplentes que entraron, una vez cada uno. */
    const vistos = new Map();

    for (const o of onces) {
      for (const j of [...(o.jugadores ?? []), ...(o.suplentes ?? [])]) {
        const nombre = String(j.nombre || "").trim();

        /* El cuerpo técnico viaja a veces en la lista de Opta: sin demarcación. */
        if (!nombre || !j.demarcacion) continue;

        const id = resfuId(j.foto) || `opta:${normalize(nombre).replace(/\s+/g, "-")}`;
        const ya = vistos.get(id);

        if (ya) ya.partidos += 1;
        else vistos.set(id, { id, nombre, puesto: PUESTO[j.demarcacion] ?? "", foto: j.foto || "", partidos: 1, conFoto: Boolean(j.foto) });
      }
    }

    const { parejas, altas: sinPareja } = empareja(filas, [...vistos.values()]);
    const jugaron = new Set(parejas.filter((p) => p.besoccer).map((p) => p.fila.ID_JUGADOR));

    /* Segunda vuelta: la hoja escribe el nombre completo con los dos apellidos
       («IBAI GÓMEZ PÉREZ») y Opta lo corto («Ibai Gómez», «A. Luque»).
       `empareja` exige el ÚLTIMO apellido; aquí basta con que todo lo que trae
       Opta esté en la hoja (y la inicial, al principio de su nombre). */
    const libres = filas.filter((f) => !jugaron.has(f.ID_JUGADOR));
    const altas = sinPareja.filter((a) => {
      const fila = libres.find((f) => casaCorto(a.nombre, f));

      if (!fila) return true;

      jugaron.add(fila.ID_JUGADOR);
      libres.splice(libres.indexOf(fila), 1);

      return false;
    });

    /* Altas de Opta, más las que vio BeSoccer y siguen sin estar en la hoja. */
    const nuevas = altas.map((a) => ({
      nombre: a.nombre,
      puesto: a.puesto,
      id: a.id,
      opta: `jugó ${a.partidos} ${a.partidos === 1 ? "partido" : "partidos"} desde el 02/12 (Opta)`,
    }));
    const ya = new Set(nuevas.flatMap((a) => [a.id, normalize(a.nombre)]));
    const antes = previo.get(equipo);

    if (antes?.altas?.length) {
      const siguen = empareja(filas, antes.altas.map((a) => ({ ...a, foto: /^\d+$/.test(a.id) ? `https://cdn.resfu.com/img_data/players/medium/${a.id}.jpg` : "" }))).altas;

      for (const a of siguen) if (!ya.has(a.id) && !ya.has(normalize(a.nombre)) && !filas.some((f) => casaCorto(a.nombre, f))) nuevas.push({ nombre: a.nombre, puesto: a.puesto, id: a.id });
    }

    const porId = new Map(filas.map((f) => [f.ID_JUGADOR, f]));
    const bajas = (antes?.bajas ?? []).filter((b) => porId.has(b.id) && enHoja(porId.get(b.id)) && !jugaron.has(b.id));
    const vueltas = filas.filter((f) => !enHoja(f) && jugaron.has(f.ID_JUGADOR)).map((f) => ({ nombre: f.JUGADOR, id: f.ID_JUGADOR }));

    const nombre = filas[0]?.NOMBRE_EQUIPO ?? equipo;

    console.log(`${equipo} ${String(nombre).padEnd(26)} ${onces.length} partidos de Opta · ${vistos.size} jugaron · altas ${nuevas.length} · bajas ${bajas.length} · vueltas ${vueltas.length}`);
    for (const a of nuevas) console.log(`   + ${a.nombre} (${a.puesto || "?"})${a.opta ? ` — ${a.opta}` : ""}`);

    if (nuevas.length || bajas.length || vueltas.length) salida.push({ equipo, nombre, altas: nuevas, bajas, vueltas });
  }

  const doc = {
    cuando: new Date().toISOString(),
    fuente: "opta",
    equiposMirados: mirados,
    altas: salida.reduce((s, u) => s + u.altas.length, 0),
    bajas: salida.reduce((s, u) => s + u.bajas.length, 0),
    vueltas: salida.reduce((s, u) => s + u.vueltas.length, 0),
    pendientes: salida,
  };

  console.log(`\nRESUMEN: ${mirados} equipos mirados con Opta · ${doc.altas} altas y ${doc.bajas} bajas sin pasar a la hoja`);

  if (mirados < 10) {
    console.log("  (menos de 10 equipos: no se publica; rivals:cotejo se queda como estaba)");
    return;
  }

  if (!ESCRIBIR) {
    console.log("  (en seco: añade --escribir para dejarlo en rivals:cotejo)");
    return;
  }

  await guardaDoc("rivals:cotejo", "rivals", doc);
  console.log("  publicado en rivals:cotejo");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  },
);

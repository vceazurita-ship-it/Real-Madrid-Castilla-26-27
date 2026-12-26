/**
 * LO QUE LA FICHA DEL PDF SABE DEL JUGADOR RIVAL ADEMÁS DE LA HOJA (25/12/2026).
 *
 * La ficha del PDF del once (`lib/rivals/once-pdf.ts`) llevaba datos
 * personales, un mapa «zona estimada por posición» (no medido), la tabla de
 * BeSoccer, etiquetas y texto a mano. La ficha de pantalla ya calculaba
 * Wyscout y Opta y nada llegaba al papel. Lo pidieron los tres jueces
 * (fútbol, análisis y marketing) y el analista: «información más útil del
 * jugador, que no ocupe mucho más espacio».
 *
 * Aquí se resuelve, por jugador y con su base escrita, lo que el PDF pinta:
 *
 * - **Cómo juega** (Wyscout): hasta 3 fuertes y 2 flojos entre las métricas
 *   de su puesto (`delPuesto`, `METRICAS_DEL_PUESTO`), con percentil contra
 *   los de su puesto en la categoría. Con menos de 270′ no sale; con menos de
 *   450′ lleva «tendencia».
 * - **Opta, esta temporada**: lo que le toca por puesto. Para todos, sus
 *   últimos 5 de su equipo (titular, minutos). Delantero o mediapunta: goles
 *   frente a xG, remates y % desde fuera (`definicionDelantero`). Portero:
 *   goles evitados y desde dónde le marcan (`porteroTirosEvitados`). Medios,
 *   bandas y laterales: ocasiones creadas y xA.
 * - **Balón parado** (Opta): córners sacados, faltas centradas y directas,
 *   penaltis (de cuántos, a qué lado) y remates a balón parado.
 * - **Dónde toca el balón** (Opta, 26/12/2026): sus toques de la temporada
 *   en la rejilla 12 × 8 de `opta:mapas-jugador`; con menos de 100 toques no
 *   sale.
 * - **Lo que más destaca** (25/12/2026, sustituye a «Cómo pararle»): en la
 *   franja de Opta, las cifras en las que está en P80 o más frente a los de su
 *   puesto en toda la categoría (450' o más); sólo el dato y su percentil.
 *
 * Lo que no tiene dato no sale (regla del analista: nada de «sin datos»). El
 * PDF se monta igual sin nada de esto, y si Opta tarda más de `PLAZO_MS` se
 * monta sin Opta: un documento a medias es mejor que uno que no llega.
 *
 * Las cadenas van en ASCII donde el PDF puede caer en Helvetica (WinAnsi):
 * minutos con «'» y no con «′», y el signo menos como «-».
 */
import { num, aObjetos, PUESTO_OPTA, DOCS_OPTA, type Celda, type TablaOpta } from "@/lib/opta";
import { casaEquipo, ladoDe, penaltisDe, pistaDe, rematesDe, type Penalti, type Remate } from "@/lib/opta-eventos";
import { asignaPerfiles, type PerfilWyscout, type RasgoWyscout } from "@/lib/rivals/perfil-wyscout";
import { MINUTOS_TENDENCIA, nombreDelRasgo } from "@/lib/rivals/metricas-del-puesto";
import { definicionDelantero, ETIQUETAS, rematesPorTirador } from "@/lib/rivals/definicion-delantero";
import { cambioDePapel, ETIQUETAS_PAPEL } from "@/lib/rivals/cambio-de-papel";
import { CUADRANTES, porteroTirosEvitados } from "@/lib/rivals/portero-tiros-evitados";
import { puestoOpta } from "@/lib/opta-ficha";
import type { OncePdfBarra, OncePdfCifra, OncePdfExtras, OncePdfJuego } from "@/lib/rivals/once-pdf";

type Fila = Record<string, Celda>;
type FichaHoja = { JUGADOR?: unknown; "NOMBRE DEPORTIVO"?: unknown };

/** Si Opta no ha llegado en este tiempo, el PDF sale sin Opta. */
export const PLAZO_MS = 20000;

/** Barras de «Cómo juega»: por encima / por debajo de la mediana, con un margen. */
const FUERTE_DESDE = 60;
const FLOJO_HASTA = 40;
const CUANTOS_FUERTES = 3;
const CUANTOS_FLOJOS = 2;

/** Balón parado: por debajo de esto no es «su» balón parado. */
const MINIMO_CORNERS = 5;
const MINIMO_FALTAS = 3;
const MINIMO_REMATES_ABP = 3;

const PARTIDOS_FORMA = 5;

/** Con menos toques, el mapa es ruido: no sale. */
const MINIMO_TOQUES_MAPA = 100;

const coma = (v: number, d = 1) => v.toFixed(d).replace(".", ",").replace(/^-/, "-");
const signo = (v: number, d = 1) => `${v >= 0 ? "+" : "-"}${coma(Math.abs(v), d)}`;
const miles = (v: number) => Math.round(v).toLocaleString("es-ES");

/*
|--------------------------------------------------------------------------
| CÓMO JUEGA (WYSCOUT)
|--------------------------------------------------------------------------
*/

/** Un porcentaje de menos de 15 intentos o un penalti no es un rasgo (lo mismo que `lecturaDelPuesto`). */
const fiable = (r: RasgoWyscout) =>
  !/penalti/i.test(r.nombre) && !(r.unidad === "porcentaje" && r.intentos != null && r.intentos < 15);

/** «1,2/90'», «38,5 %» o «12»: corto, porque la columna es estrecha. */
function cifraCorta(r: RasgoWyscout) {
  if (r.unidad === "porcentaje") return `${coma(r.valor)} %`;
  if (r.unidad === "entero" || r.unidad === "minutos") return miles(r.valor);

  const uno = r.valor.toFixed(1);

  return `${uno === "0.0" && r.valor !== 0 ? coma(r.valor, 2) : coma(r.valor)}/90'`;
}

/** De cuántas acciones sale: «13 de 34» en un %, «13 en total» en un /90. */
function detalleDe(r: RasgoWyscout) {
  if (r.unidad === "porcentaje" && r.intentos != null && r.intentos > 0) {
    return `${Math.round((r.valor / 100) * r.intentos)} de ${r.intentos}`;
  }

  if (r.casos != null && r.casos > 0) return `${Math.round(r.casos)} en total`;

  return undefined;
}

const barra = (r: RasgoWyscout): OncePdfBarra => ({
  nombre: nombreDelRasgo(r),
  cifra: cifraCorta(r),
  percentil: Math.round(r.percentil),
  detalle: detalleDe(r),
});

/** El puesto en minúscula y en plural, para la base: «frente a 41 centrales». */
const puestoPlural = (label: string) => label.toLowerCase();

export function juegoDe(perfil: PerfilWyscout | null | undefined): OncePdfJuego | null {
  if (!perfil || perfil.muestraCorta) return null;

  /* `delPuesto` desde el 18/11/2026; en una copia vieja, lo que haya en fuertes y flojos. */
  const todas = (perfil.delPuesto ?? [...perfil.fuertes, ...perfil.flojos])
    .filter(fiable)
    .sort((a, b) => b.percentil - a.percentil);

  const fuertes = todas.filter((r) => r.percentil >= FUERTE_DESDE).slice(0, CUANTOS_FUERTES);
  const flojos = todas
    .filter((r) => r.percentil <= FLOJO_HASTA && !fuertes.includes(r))
    .slice(-CUANTOS_FLOJOS)
    .reverse();

  if (!fuertes.length && !flojos.length) return null;

  const tendencia = perfil.minutos < MINUTOS_TENDENCIA;

  return {
    fuertes: fuertes.map(barra),
    flojos: flojos.map(barra),
    base: [
      `P = percentil frente a ${perfil.iguales} ${puestoPlural(perfil.puestoLabel)}`,
      `${miles(perfil.minutos)}' en ${perfil.partidos} PJ`,
      "Wyscout",
      tendencia ? "tendencia (menos de 450')" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}


/*
| Lo que más destaca con Opta: frente a los de su mismo puesto en toda la
| categoría (450' o más), las cifras positivas en las que está más alto. Por 90'
| las de volumen; los porcentajes, con un mínimo de intentos. Sólo P80 o más.
*/
const METRICAS_DESTACA: { col: string; label: string; tipo: "p90" | "pct"; intentos?: string; minIntentos?: number; solo?: (puesto: string) => boolean }[] = [
  { col: "Goal", label: "Goles", tipo: "p90" },
  { col: "ExpG", label: "Goles esperados (xG)", tipo: "p90" },
  { col: "Ast", label: "Asistencias", tipo: "p90" },
  { col: "xA", label: "Asistencias esperadas (xA)", tipo: "p90" },
  { col: "Chance", label: "Ocasiones creadas", tipo: "p90" },
  { col: "TouchOpBox", label: "Toques en el área rival", tipo: "p90" },
  { col: "ThrghBlCmp", label: "Pases al hueco buenos", tipo: "p90" },
  { col: "CrossCmp", label: "Centros buenos", tipo: "p90" },
  { col: "Recovery", label: "Recuperaciones", tipo: "p90" },
  { col: "PosWonA3rd", label: "Robos en campo rival", tipo: "p90" },
  { col: "Int", label: "Intercepciones", tipo: "p90" },
  { col: "Clrnce", label: "Despejes", tipo: "p90" },
  { col: "AerialWon", label: "Duelos aéreos ganados", tipo: "p90" },
  { col: "Pass%", label: "Acierto en el pase", tipo: "pct", intentos: "PsAtt", minIntentos: 200 },
  { col: "Duel%", label: "Duelos ganados", tipo: "pct" },
  { col: "Saves", label: "Paradas", tipo: "p90", solo: (p) => p === "Portero" },
];

const MIN_DESTACA = 450;

function destacadosOpta(fila: Fila, todos: Fila[]): OncePdfCifra[] {
  const puesto = PUESTO_OPTA[String(fila.puesto ?? "")] ?? "";
  const min = num(fila.Min);

  if (!puesto || !min || min < MIN_DESTACA) return [];

  const iguales = todos.filter((f) => (PUESTO_OPTA[String(f.puesto ?? "")] ?? "") === puesto && (num(f.Min) ?? 0) >= MIN_DESTACA);

  if (iguales.length < 10) return [];

  /*
  | Opta da los porcentajes como fracción (0,87) en unas tablas y como 87 en
  | otras. Se decide por el conjunto entero (25/12/2026): si el mayor es ≤ 1,
  | todo es fracción; mirar valor a valor convertía un 1 % real en un 100 %.
  */
  const factorPct = (m: (typeof METRICAS_DESTACA)[number]) => {
    const brutos = [fila, ...iguales].map((f) => num(f[m.col])).filter((v): v is number => v != null);
    return brutos.length && Math.max(...brutos) <= 1 ? 100 : 1;
  };
  const valorDe = (f: Fila, m: (typeof METRICAS_DESTACA)[number], factor: number) => {
    const v = num(f[m.col]);
    if (v == null) return null;
    if (m.tipo === "pct") return m.intentos && (num(f[m.intentos]) ?? 0) < (m.minIntentos ?? 0) ? null : v * factor;
    return (v / (num(f.Min) ?? 1)) * 90;
  };

  const salida: { label: string; valor: string; p: number }[] = [];

  for (const m of METRICAS_DESTACA) {
    if (m.solo ? !m.solo(puesto) : puesto === "Portero") continue;

    const factor = m.tipo === "pct" ? factorPct(m) : 1;
    const yo = valorDe(fila, m, factor);
    if (yo == null || yo <= 0) continue;

    const otros = iguales.map((f) => valorDe(f, m, factor)).filter((v): v is number => v != null);
    if (otros.length < 10) continue;

    const p = Math.round((otros.filter((v) => v < yo).length / otros.length) * 100);
    if (p < 80) continue;

    salida.push({ label: m.label, valor: m.tipo === "pct" ? `${coma(yo)} %` : `${coma(yo, 2)}/90'`, p });
  }

  return salida
    .sort((a, b) => b.p - a.p)
    .map((d) => ({ label: d.label, valor: d.valor, detalle: `P${d.p}`, destaca: true }));
}



/*
|--------------------------------------------------------------------------
| OPTA
|--------------------------------------------------------------------------
*/

export type DocsOptaPdf = {
  equipos: TablaOpta | null;
  jugadores: TablaOpta | null;
  remates: TablaOpta | null;
  jugadoresPartidos: TablaOpta | null;
  penaltis: TablaOpta | null;
  /** `opta:mapas-jugador`: { cols: playerId, toques, c0…; filas; rejilla: [12, 8] }. */
  mapas?: (TablaOpta & { rejilla?: number[] }) | null;
};

/** Los toques de cada jugador por celda, por su playerId. */
function mapasPorJugador(doc: DocsOptaPdf["mapas"]) {
  const salida = new Map<string, NonNullable<OncePdfExtras["mapa"]>>();

  if (!doc?.cols || !Array.isArray(doc.filas)) return salida;

  const [columnas, filas] = doc.rejilla?.length === 2 ? doc.rejilla : [12, 8];
  const iId = doc.cols.indexOf("playerId");
  const iToques = doc.cols.indexOf("toques");
  const iPrimera = doc.cols.indexOf("c0");

  if (iId < 0 || iToques < 0 || iPrimera < 0) return salida;

  for (const fila of doc.filas) {
    const toques = num(fila[iToques]) ?? 0;

    if (toques < MINIMO_TOQUES_MAPA) continue;

    const celdas = fila.slice(iPrimera, iPrimera + columnas * filas).map((v) => num(v) ?? 0);

    salida.set(String(fila[iId] ?? ""), { celdas, columnas, filas, toques });
  }

  return salida;
}

/** Lo que se calcula una vez para toda la plantilla. */
type Contexto = {
  jugadores: Fila[];
  remates: Remate[];
  tiros: ReturnType<typeof rematesPorTirador>;
  jugPartidos: Fila[];
  penaltis: Penalti[];
  fechas: Map<string, string>;
  /** Los partidos de su equipo, del más reciente al más antiguo. */
  partidosEquipo: string[];
};

const ABP_SITUACION = new Set(["Corner", "Free Kick Set Piece", "Throw-in"]);

/** Últimos 5 de SU equipo: en cuántos fue titular y cuántos minutos jugó. */
function formaDe(playerId: string, ctx: Contexto): OncePdfCifra | null {
  const ultimos = ctx.partidosEquipo.slice(0, PARTIDOS_FORMA);

  if (ultimos.length < 3) return null;

  const suyos = new Set(ultimos);
  let titular = 0;
  let minutos = 0;
  let jugados = 0;

  for (const f of ctx.jugPartidos) {
    if (String(f.playerId ?? "") !== playerId || !suyos.has(String(f.partido ?? ""))) continue;

    const m = num(f.Min) ?? 0;

    if (m <= 0) continue;
    jugados += 1;
    minutos += m;
    if (num(f.GS) === 1) titular += 1;
  }

  return {
    label: `Últimos ${ultimos.length} de su equipo`,
    valor: jugados ? `${titular} de titular` : "No juega",
    detalle: jugados ? `${jugados} PJ · ${miles(minutos)}'` : undefined,
  };
}

function balonParadoDe(fila: Fila, playerId: string, ctx: Contexto): string[] {
  const lineas: string[] = [];

  const corners = num(fila.Corners) ?? 0;

  if (corners >= MINIMO_CORNERS) {
    const conRemate = num(fila.KeyPsCrn) ?? 0;
    const asist = num(fila.AstCrnr) ?? 0;

    lineas.push(
      `Saca córners: ${corners}${conRemate ? ` · ${conRemate} acaban en remate` : ""}${asist ? ` · ${asist} ${asist === 1 ? "asistencia" : "asistencias"}` : ""}`,
    );
  }

  const centros = num(fila.CrossFK) ?? 0;
  const directas = num(fila.ShotDirFK) ?? 0;
  const golesDirectos = num(fila.GoalDirFK) ?? 0;

  if (centros >= MINIMO_FALTAS || directas >= 2) {
    const partes = [
      centros >= MINIMO_FALTAS ? `${centros} centradas` : "",
      directas >= 2 ? `${directas} a puerta directa${golesDirectos ? ` (${golesDirectos} ${golesDirectos === 1 ? "gol" : "goles"})` : ""}` : "",
    ].filter(Boolean);

    lineas.push(`Faltas: ${partes.join(" · ")}`);
  }

  const penaltis = ctx.penaltis.filter((p) => p.tiradorId === playerId);

  if (penaltis.length) {
    const goles = penaltis.filter((p) => p.gol).length;
    const lados = new Map<string, number>();

    penaltis.forEach((p) => {
      const lado = ladoDe(p.gmY);

      if (lado) lados.set(lado, (lados.get(lado) ?? 0) + 1);
    });

    const masRepetido: [string, number] = [...lados.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
    const [lado, veces] = masRepetido;
    const haciaDonde =
      penaltis.length >= 2 && veces >= 2
        ? ` · ${veces} ${lado === "centro" ? "al centro" : `a su ${lado}`}`
        : "";

    lineas.push(`Penaltis: ${goles} de ${penaltis.length}${haciaDonde}`);
  }

  const remates = ctx.remates.filter((r) => r.tiradorId === playerId && ABP_SITUACION.has(r.situacion));

  if (remates.length >= MINIMO_REMATES_ABP) {
    const goles = remates.filter((r) => r.gol).length;
    const cabeza = remates.filter((r) => r.cuerpo === "Head").length;

    lineas.push(
      `Remata a balón parado: ${remates.length}${cabeza ? ` (${cabeza} de cabeza)` : ""}${goles ? ` · ${goles} ${goles === 1 ? "gol" : "goles"}` : ""}`,
    );
  }

  return lineas;
}

function optaDe(
  fila: Fila,
  ctx: Contexto,
): { cifras: OncePdfCifra[]; ordenes: string[]; abp: string[] } {
  const playerId = String(fila.playerId ?? "");
  const minutos = num(fila.Min) ?? 0;
  const cifras: OncePdfCifra[] = [];
  const ordenes: string[] = [];

  const forma = formaDe(playerId, ctx);

  if (forma) cifras.push(forma);

  const puestoTexto = String(fila.puesto ?? "");
  const grupo = puestoOpta(puestoTexto);

  /* ---- Portero: lo que evita y desde dónde le marcan. ---- */

  const portero = porteroTirosEvitados(fila, ctx.jugadores, ctx.remates, ctx.jugPartidos);

  if (portero) {
    const { yo } = portero;

    cifras.push({
      label: "Goles evitados",
      valor: signo(yo.evitados),
      detalle: `${yo.encajados} encajados en ${yo.aPuerta} a puerta`,
    });

    if (portero.suyos.total >= 3) {
      cifras.push({
        label: "Le marcan desde fuera",
        valor: `${portero.suyos.fuera} de ${portero.suyos.total}`,
        detalle: portero.liga.total
          ? `categoría ${Math.round((portero.liga.fuera / portero.liga.total) * 100)} %`
          : undefined,
      });
    }

    if (portero.cuadrante) ordenes.push(CUADRANTES[portero.cuadrante].orden);
  }

  /* ---- Delantero o mediapunta: cómo define. ---- */

  const def = portero ? null : definicionDelantero(fila, ctx.jugadores, ctx.tiros, (p) => PUESTO_OPTA[p] ?? p);

  if (def && !def.muestraCorta && def.yo.remates > 0) {
    cifras.push({
      label: "Goles y goles esperados",
      valor: `${def.yo.goles} ${def.yo.goles === 1 ? "gol" : "goles"} · ${coma(def.yo.xg)} xG`,
      detalle: `${def.yo.remates} remates sin penaltis`,
    });

    if (def.pctFuera != null && def.yo.remates >= 5) {
      cifras.push({
        label: "Remates desde fuera",
        valor: `${Math.round(def.pctFuera)} %`,
        detalle:
          def.medianaPctFuera != null
            ? `${def.yo.fuera} de ${def.yo.remates} · mediana ${Math.round(def.medianaPctFuera)} %`
            : `${def.yo.fuera} de ${def.yo.remates}`,
      });
    }

    /* «Marca lo que dicen sus ocasiones» no es una orden: no se escribe. */
    if (def.etiqueta && def.etiqueta !== "esperado") {
      const { texto, orden } = ETIQUETAS[def.etiqueta];

      ordenes.push(`${texto}: ${orden.charAt(0).toLowerCase()}${orden.slice(1)}`);
    }
  }

  /* ---- Medios, bandas y laterales: cuánto crea. ---- */

  if (!portero && !def && grupo !== "CEN" && grupo !== "POR" && minutos >= 270) {
    const ocasiones = num(fila.Chance);
    const xa = num(fila.xA);

    if (ocasiones != null && ocasiones >= 3) {
      cifras.push({
        label: "Ocasiones creadas",
        valor: String(ocasiones),
        detalle: `${coma((ocasiones / minutos) * 90, 2)}/90'${xa != null ? ` · xA ${coma(xa)}` : ""}`,
      });
    }

    const goles = num(fila.GoalExPn) ?? num(fila.Goal);
    const xg = num(fila.ExpG);

    if (goles != null && xg != null && (goles >= 2 || xg >= 1.5)) {
      cifras.push({ label: "Goles y goles esperados", valor: `${goles} ${goles === 1 ? "gol" : "goles"} · ${coma(xg)} xG` });
    }
  }

  /* ---- ¿Ha cambiado de papel en sus últimos 5? ---- */

  if (!portero && grupo !== "POR" && grupo !== "CEN") {
    const papel = cambioDePapel(playerId, ctx.jugPartidos, ctx.fechas, ctx.remates);

    if (papel?.etiqueta && papel.etiqueta !== "igual") {
      ordenes.push(ETIQUETAS_PAPEL[papel.etiqueta].orden);
    }
  }

  return { cifras, ordenes, abp: balonParadoDe(fila, playerId, ctx) };
}

/*
|--------------------------------------------------------------------------
| TODO JUNTO
|--------------------------------------------------------------------------
*/

/**
 * Lo extra de cada ficha de la plantilla, por la clave de `claveDe`. Puro: los
 * documentos ya vienen cargados (así se prueba en Node sin red).
 */
export function extrasDeFichas<T extends FichaHoja>(
  equipo: string,
  plantilla: T[],
  claveDe: (ficha: T) => string,
  perfiles: PerfilWyscout[] | null,
  docs: DocsOptaPdf | null,
): Map<string, OncePdfExtras> {
  const salida = new Map<string, OncePdfExtras>();

  /* ---- Opta de la plantilla ---- */

  let optaPorFicha = new Map<string, { jugador: string; fila: Fila }>();
  let ctx: Contexto | null = null;
  let delEquipoOpta: { jugador: string; fila: Fila }[] = [];

  if (docs?.jugadores && docs.equipos) {
    const jugadores = aObjetos(docs.jugadores);
    const equipos = aObjetos(docs.equipos).map((f) => ({
      teamId: String(f.teamId ?? ""),
      equipo: String(f.equipo ?? ""),
    }));
    const teamId = casaEquipo(equipo, equipos);

    if (teamId) {
      const delEquipo = jugadores
        .filter((f) => String(f.teamId ?? "") === teamId)
        .map((f) => ({ jugador: String(f.jugador ?? ""), fila: f }));

      optaPorFicha = asignaPerfiles(plantilla, delEquipo, claveDe);
      delEquipoOpta = delEquipo;

      const pista = pistaDe(jugadores);
      const remates = docs.remates ? rematesDe(docs.remates, pista) : [];
      const jugPartidos = aObjetos(docs.jugadoresPartidos);

      const fechas = new Map<string, string>();

      remates.forEach((r) => {
        if (r.partido && r.fecha && !fechas.has(r.partido)) fechas.set(r.partido, r.fecha);
      });

      const partidosEquipo = [
        ...new Set(
          jugPartidos
            .filter((f) => String(f.teamId ?? "") === teamId)
            .map((f) => String(f.partido ?? ""))
            .filter((id) => id && fechas.has(id)),
        ),
      ].sort((a, b) => (fechas.get(b) ?? "").localeCompare(fechas.get(a) ?? ""));

      ctx = {
        jugadores,
        remates,
        tiros: rematesPorTirador(remates),
        jugPartidos,
        penaltis: docs.penaltis ? penaltisDe(docs.penaltis, pista) : [],
        fechas,
        partidosEquipo,
      };
    }
  }

  /*
  | Wyscout con el nombre que Opta ya le casó como alias, y Opta otra vez con
  | el de Wyscout para los que quedaron sueltos (26/12/2026): cada fuente
  | escribe a su manera («K. NOUREDDINE» en la hoja, «Khalid Noureddine» en
  | Opta, «Khalid» en Wyscout) y lo que una casa ayuda a la otra.
  */
  const porFicha = perfiles?.length
    ? asignaPerfiles(plantilla, perfiles, claveDe, (f) => {
        const o = optaPorFicha.get(claveDe(f));
        return o ? [o.jugador] : [];
      })
    : new Map<string, PerfilWyscout>();

  if (delEquipoOpta.length && porFicha.size) {
    const sueltas = plantilla.filter((f) => !optaPorFicha.has(claveDe(f)));
    const libres = delEquipoOpta.filter((o) => ![...optaPorFicha.values()].includes(o));
    const segunda = asignaPerfiles(sueltas, libres, claveDe, (f) => {
      const w = porFicha.get(claveDe(f));
      return w ? [w.jugador] : [];
    });

    segunda.forEach((o, clave) => optaPorFicha.set(clave, o));
  }

  const mapas = mapasPorJugador(docs?.mapas);

  for (const ficha of plantilla) {
    const clave = claveDe(ficha);
    const perfil = porFicha.get(clave);
    const juego = juegoDe(perfil);

    const opta = ctx ? optaPorFicha.get(clave) : undefined;
    const deOpta = opta && ctx ? optaDe(opta.fila, ctx) : null;

    /* 25/12/2026: lo que más destaca (Opta frente a su puesto en la categoría) va en la misma franja de Opta, sin alto extra. */
    /*
    | Sin repetir lo que ya dicen sus cifras (26/12/2026): Gori salía con
    | «Ocasiones creadas 38» y, al lado, «Ocasiones creadas 2,81/90' P97».
    | Se queda la de su puesto, que lleva el total y el /90'.
    */
    const raiz = (label: string) => label.split(" ")[0].toLowerCase();
    const yaDichas = new Set((deOpta?.cifras ?? []).map((c) => raiz(c.label)));
    const destacados = opta && ctx ? destacadosOpta(opta.fila, ctx.jugadores).filter((d) => !yaDichas.has(raiz(d.label))).slice(0, 3) : [];

    const extras: OncePdfExtras = {};

    if (juego) extras.juego = juego;

    const propias = (deOpta?.cifras ?? []).slice(0, destacados.length ? Math.max(2, 4 - destacados.length) : 4);
    const cifrasOpta = [...propias, ...destacados].slice(0, 4);

    if (cifrasOpta.length) {
      const min = num(opta!.fila.Min);

      extras.opta = {
        cifras: cifrasOpta,
        base: `Opta · esta temporada${min ? ` · ${miles(min)}'` : ""}${cifrasOpta.some((c) => c.destaca) ? " · P = percentil frente a su puesto en la categoría" : ""}`,
      };
    }

    if (deOpta?.abp.length) extras.abp = deOpta.abp.slice(0, 3);

    const mapa = opta ? mapas.get(String(opta.fila.playerId ?? "")) : undefined;

    if (mapa) extras.mapa = mapa;

    if (Object.keys(extras).length) salida.set(clave, extras);
  }

  return salida;
}

/*
|--------------------------------------------------------------------------
| CARGA (NAVEGADOR)
|--------------------------------------------------------------------------
*/

const conPlazo = <T>(p: Promise<T>, ms: number, siNo: T) =>
  Promise.race([p, new Promise<T>((r) => setTimeout(() => r(siNo), ms))]);

/**
 * Pide Wyscout (la misma respuesta cacheada que usa /rivals) y los documentos
 * de Opta (la misma caché de la pestaña que la ficha de pantalla) y devuelve
 * los extras. Si algo falla o tarda, sale lo que haya: nunca tumba el PDF.
 */
export async function cargaExtrasPdf<T extends FichaHoja>(
  equipo: string,
  plantilla: T[],
  claveDe: (ficha: T) => string,
): Promise<Map<string, OncePdfExtras>> {
  if (!equipo || !plantilla.length) return new Map();

  const [{ traeJson }, { traeDocOpta }] = await Promise.all([
    import("@/lib/hojaCsv"),
    import("@/hooks/useDocsOpta"),
  ]);

  const perfiles = conPlazo(
    traeJson<{ ok?: boolean; perfiles?: PerfilWyscout[] }>(
      `/api/data-analisis?perfiles=${encodeURIComponent(equipo)}&v=5`,
    )
      .then((r) => (r?.ok && Array.isArray(r.perfiles) ? r.perfiles : null))
      .catch(() => null),
    PLAZO_MS,
    null,
  );

  const doc = (clave: string) =>
    conPlazo(traeDocOpta<TablaOpta>(clave).catch(() => null), PLAZO_MS, null);

  const [p, equipos, jugadores, remates, jugadoresPartidos, penaltis, mapas] = await Promise.all([
    perfiles,
    doc(DOCS_OPTA.equipos),
    doc(DOCS_OPTA.jugadores),
    doc(DOCS_OPTA.remates),
    doc(DOCS_OPTA.jugadoresPartidos),
    doc(DOCS_OPTA.penaltis),
    conPlazo(traeDocOpta<DocsOptaPdf["mapas"]>(DOCS_OPTA.mapasJugador).catch(() => null), PLAZO_MS, null),
  ]);

  try {
    return extrasDeFichas(equipo, plantilla, claveDe, p, {
      equipos,
      jugadores,
      remates,
      jugadoresPartidos,
      penaltis,
      mapas,
    });
  } catch (error) {
    console.error("[rivals] datos extra del PDF", error);

    return new Map();
  }
}

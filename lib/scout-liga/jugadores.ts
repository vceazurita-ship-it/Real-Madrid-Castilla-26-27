/*
|--------------------------------------------------------------------------
| SCOUT DE LA LIGA · JUGADORES (29/11/2026)
|--------------------------------------------------------------------------
|
| Quién rinde más en los dos grupos de Primera RFEF, por puesto, por perfil
| dentro del puesto y por edad, con Wyscout y Opta a la vez.
|
| LA VARA, UNA Y FIJA. Cada percentil es contra los de SU puesto de los DOS
| grupos con 270′ o más en esa fuente (`MINUTOS_REFERENCIA`, el mínimo que
| usa /rivals para leer a uno). Los filtros de la pantalla eligen a quién se
| enseña, nunca contra quién se le mide: así un P80 es el mismo P80 se mire el
| grupo que se mire, y el perfil de un jugador no cambia al tocar un filtro.
|
| ÍNDICE. Media de sus percentiles en las métricas de rendimiento de su puesto
| (las que tienen «mejor», sin las de disciplina), una media por fuente, y el
| índice es la media de las dos (cada fuente pesa igual aunque Wyscout traiga
| más métricas). Un porcentaje de pocos intentos no cuenta en ninguna de las
| dos (`volumenDelPorcentaje` de DATA, `muestraCorta` de /opta).
|
| PERFIL. Cada puesto tiene dos o tres perfiles, cada uno con su firma: las
| métricas de volumen que lo definen (un lateral ofensivo centra, pisa el
| área, conduce…). La nota de un perfil es la media de los percentiles de su
| firma (más = más de eso, no «mejor»), por fuente y luego entre fuentes. El
| perfil del jugador es el de nota más alta. Es estable porque sale de la
| temporada entera y de la vara fija; si los dos primeros quedan a menos de 5
| puntos, se dice («entre X e Y»).
*/

import {
  METRICAS_JUGADOR,
  PUESTOS,
  metricasDe,
  valorDe,
  volumenDelPorcentaje,
  type MetricaJugador,
  type Puesto,
} from "@/lib/data-analisis/individual";
import { formatea as formateaWy } from "@/lib/data-analisis/metricas";
import { num, percentil } from "@/lib/opta";
import { METRICAS_OPTA, PERFIL_FAMILIA } from "@/lib/opta-nombres";
import { muestraCorta, valor90 } from "@/lib/opta-talento";

import { franjaDe, pasaEdad, pasaGrupo, type FiltroEdad, type FiltroGrupo, type JugadorLiga } from "./fuentes";

export const MINUTOS_REFERENCIA = 270;

export type Fuente = "wyscout" | "opta";

export const PUESTO_SINGULAR: Record<Puesto, { uno: string; varios: string }> = {
  POR: { uno: "portero", varios: "porteros" },
  CEN: { uno: "central", varios: "centrales" },
  LAT: { uno: "lateral", varios: "laterales" },
  MED: { uno: "mediocentro", varios: "mediocentros" },
  BAN: { uno: "extremo o mediapunta", varios: "extremos y mediapuntas" },
  DEL: { uno: "delantero", varios: "delanteros" },
};

export const ORDEN_PUESTOS: Puesto[] = PUESTOS.map((p) => p.key);

/* ------------------------------------------------------------------ */
/*  MÉTRICAS DE RENDIMIENTO                                            */
/* ------------------------------------------------------------------ */

type Def = { clave: string; fuente: Fuente; nombre: string; inverso: boolean };

const SIN_DISCIPLINA = (m: MetricaJugador) => m.grupo !== "Disciplina" && m.columna !== "Faltas recibidas/90";

/** Las de Wyscout que juzgan (con «mejor») para ese puesto. */
const wyDe = (p: Puesto): Def[] =>
  metricasDe(p)
    .filter((m) => m.mejorAlto !== null && SIN_DISCIPLINA(m))
    .map((m) => ({ clave: `wy:${m.columna}`, fuente: "wyscout" as const, nombre: m.nombre, inverso: m.mejorAlto === false }));

const FAMILIAS_OPTA: Record<Puesto, string[]> = {
  POR: ["Porteros"],
  CEN: ["Centrales"],
  LAT: ["Laterales"],
  MED: ["Mediocentros"],
  BAN: ["Bandas", "Mediapuntas"],
  DEL: ["Delanteros"],
};

const FUERA_OPTA = new Set(["FoulCom", "Yellow"]);

/** Las de Opta que juzgan para ese puesto (la ficha de cada familia de /opta). */
const opDe = (p: Puesto): Def[] =>
  [...new Set(FAMILIAS_OPTA[p].flatMap((f) => PERFIL_FAMILIA[f] ?? []))]
    .filter((a) => !FUERA_OPTA.has(a) && METRICAS_OPTA[a] && METRICAS_OPTA[a].mejor !== null)
    .map((a) => ({ clave: `op:${a}`, fuente: "opta" as const, nombre: METRICAS_OPTA[a].nombre, inverso: METRICAS_OPTA[a].mejor === false }));

export const RENDIMIENTO: Record<Puesto, Def[]> = Object.fromEntries(ORDEN_PUESTOS.map((p) => [p, [...wyDe(p), ...opDe(p)]])) as Record<Puesto, Def[]>;

/* ------------------------------------------------------------------ */
/*  PERFILES                                                           */
/* ------------------------------------------------------------------ */

export type PerfilJugador = {
  clave: string;
  puesto: Puesto;
  nombre: string;
  /** Lo que le define, en una línea. */
  que: string;
  /** Firma en Wyscout (columna) y en Opta (abreviatura); `inv` cuando menos es más del perfil. */
  wy: string[];
  op: string[];
};

export const PERFILES: PerfilJugador[] = [
  { clave: "por-paradas", puesto: "POR", nombre: "Portero de paradas", que: "Sostiene bajo palos: para mucho y evita más goles de los que valían los remates.", wy: ["Paradas, %", "Goles evitados/90"], op: ["Saves", "SvInBox", "GABA"] },
  { clave: "por-juego", puesto: "POR", nombre: "Portero de juego", que: "Juega con el pie y sale: muchos pases, también en largo, y salidas.", wy: ["Pases/90", "Pases largos/90", "Salidas/90", "Pases hacía atrás recibidos del arquero/90"], op: ["PsAtt", "LgBall", "CrossClaim"] },
  { clave: "cen-salida", puesto: "CEN", nombre: "Central de salida", que: "Construye desde atrás: mucho pase, hacia delante, progresivo y en largo.", wy: ["Pases/90", "Pases progresivos/90", "Pases largos/90", "Pases hacia adelante/90"], op: ["PsAtt", "LgBallCp", "TchsM3"] },
  { clave: "cen-duelo", puesto: "CEN", nombre: "Central de duelo", que: "Defiende hacia delante y por arriba: duelos, aéreos, cortes y despejes.", wy: ["Duelos defensivos/90", "Duelos aéreos en los 90", "Interceptaciones/90", "Tiros interceptados/90"], op: ["AerialWon", "Clrnce", "Int"] },
  { clave: "lat-ofensivo", puesto: "LAT", nombre: "Lateral ofensivo", que: "Pisa campo rival: centra, conduce, llega al área y genera.", wy: ["Centros/90", "Toques en el área de penalti/90", "Carreras en progresión/90", "xA/90", "Pases al área de penalti/90"], op: ["TchsA3", "Crosses", "TouchOpBox", "Chance"] },
  { clave: "lat-defensivo", puesto: "LAT", nombre: "Lateral defensivo", que: "Cierra su banda: duelos, entradas, interceptaciones y juego aéreo.", wy: ["Duelos defensivos/90", "Entradas/90", "Interceptaciones/90", "Duelos aéreos en los 90"], op: ["Int", "Recovery", "Clrnce"] },
  { clave: "med-organizador", puesto: "MED", nombre: "Mediocentro organizador", que: "El juego pasa por él: recibe, da muchos pases y los hace avanzar.", wy: ["Pases/90", "Pases recibidos /90", "Pases progresivos/90", "Pases largos/90"], op: ["PsAtt", "Touches", "TchsM3"] },
  { clave: "med-recuperador", puesto: "MED", nombre: "Mediocentro recuperador", que: "Roba en el medio: interceptaciones, duelos, entradas y recuperaciones.", wy: ["Interceptaciones/90", "Duelos defensivos/90", "Entradas/90", "Posesión conquistada después de una interceptación"], op: ["Recovery", "PosWonM3rd", "Int"] },
  { clave: "med-llegada", puesto: "MED", nombre: "Mediocentro de llegada", que: "Pisa el área rival: llega, remata y crea.", wy: ["Toques en el área de penalti/90", "xG/90", "Remates/90", "Jugadas claves/90", "Carreras en progresión/90"], op: ["TouchOpBox", "ExpG", "Chance"] },
  { clave: "ban-regate", puesto: "BAN", nombre: "Extremo desequilibrante", que: "Gana el uno contra uno, conduce y provoca faltas.", wy: ["Regates/90", "Duelos atacantes/90", "Aceleraciones/90", "Carreras en progresión/90"], op: ["1v1InBox", "Sc1v1InBox", "FoulSuf"] },
  { clave: "ban-creador", puesto: "BAN", nombre: "Extremo o mediapunta creador", que: "Fabrica ocasiones: último pase, centros y pases al área.", wy: ["Jugadas claves/90", "xA/90", "Pases al área de penalti/90", "Pases en profundidad/90", "Centros/90"], op: ["Chance", "KeyPass", "xA"] },
  { clave: "ban-finalizador", puesto: "BAN", nombre: "Extremo finalizador", que: "Vive cerca del gol: remata mucho y pisa el área.", wy: ["xG/90", "Remates/90", "Toques en el área de penalti/90"], op: ["ExpG", "ShtIncBl", "TouchOpBox"] },
  { clave: "del-area", puesto: "DEL", nombre: "Delantero de área", que: "Remata dentro del área y gana por arriba.", wy: ["xG/90", "Toques en el área de penalti/90", "Remates/90", "Duelos aéreos en los 90"], op: ["ExpG", "TouchOpBox", "AerialWon"] },
  { clave: "del-apoyo", puesto: "DEL", nombre: "Delantero de apoyo", que: "Baja a recibir, combina y asiste.", wy: ["Pases recibidos /90", "Pases/90", "Jugadas claves/90", "xA/90"], op: ["Touches", "Chance", "KeyPass"] },
  { clave: "del-ruptura", puesto: "DEL", nombre: "Delantero de ruptura", que: "Ataca la espalda: desmarques, profundidad y aceleraciones.", wy: ["Ataque en profundidad/90", "Desmarques/90", "Aceleraciones/90", "Pases largos recibidos/90"], op: [] },
];

export const PERFIL_POR_CLAVE = new Map(PERFILES.map((p) => [p.clave, p]));
export const perfilesDe = (p: Puesto) => PERFILES.filter((x) => x.puesto === p);

/* ------------------------------------------------------------------ */
/*  VALORES Y POBLACIÓN                                                */
/* ------------------------------------------------------------------ */

const minWy = (j: JugadorLiga) => j.wy?.minutos ?? 0;
const minOp = (j: JugadorLiga) => num(j.op?.Min) ?? 0;

/*
| 27/12/2026 (jueces, los tres): «Porterías imbatidas en los 90» de Wyscout es un
| RECUENTO (7 en la temporada), no una tasa, aunque diga «en los 90»: salía
| «Porterías a cero 7,0 por 90′» y el percentil premiaba al que más jugaba. Se
| pasa a tasa (por 90′ jugados) antes del percentil y se escribe «7 en 1.730′».
*/
const RECUENTOS_WY = new Set(["Porterías imbatidas en los 90"]);

/** El valor de una métrica (`wy:` o `op:`) para un jugador, o null si no hay, no llega a minutos o la muestra es corta. */
export function valorMetrica(j: JugadorLiga, clave: string): number | null {
  if (clave.startsWith("wy:")) {
    if (!j.wy || minWy(j) < MINUTOS_REFERENCIA) return null;
    const c = clave.slice(3);
    if (!volumenDelPorcentaje(j.wy, c).fiable) return null;
    const v = valorDe(j.wy, c);
    if (v != null && RECUENTOS_WY.has(c)) return (v / minWy(j)) * 90;
    return v;
  }
  if (!j.op || minOp(j) < MINUTOS_REFERENCIA) return null;
  const a = clave.slice(3);
  if (muestraCorta(j.op, a)) return null;
  return valor90(j.op, a);
}

const METRICA_WY = new Map(METRICAS_JUGADOR.map((m) => [m.columna, m]));

/** Nombre de una métrica en castellano. */
export function nombreDe(clave: string): string {
  const c = clave.slice(3);
  return clave.startsWith("wy:") ? (METRICA_WY.get(c)?.nombre ?? c.replace(/\/90$/, "")) : (METRICAS_OPTA[c]?.nombre ?? c);
}

const coma = (s: string) => s.replace(".", ",");

/** El valor escrito como se lee: «2,4 por 90′», «81,3 %». Con `j`, los recuentos de Wyscout se escriben como total («7 en 1.730′»). */
export function textoValor(clave: string, v: number, j?: JugadorLiga): string {
  const c = clave.slice(3);
  if (clave.startsWith("wy:") && RECUENTOS_WY.has(c)) {
    const total = j?.wy ? valorDe(j.wy, c) : null;
    if (j && total != null) return `${Math.round(total)} en ${minWy(j).toLocaleString("es-ES")}′`;
    return `${coma(v.toFixed(2))} por 90′`;
  }
  if (clave.startsWith("wy:")) {
    const m = METRICA_WY.get(c);
    if (m?.unidad === "porcentaje" || /%/.test(c)) return formateaWy(v, "porcentaje");
    /* 14/12/2026 (jueces, segunda vuelta): formato común, un decimal desde 1 («1,6 por 90′») y dos sólo por debajo. */
    if (/\/90|en los 90/.test(c)) return `${coma(v.toFixed(Math.abs(v) >= 1 ? 1 : 2))} por 90′`;
    return formateaWy(v, m?.unidad ?? "decimal");
  }
  const d = METRICAS_OPTA[c];
  if (d?.unidad === "porcentaje") return `${coma((v * 100).toFixed(1))} %`;
  return `${coma(v.toFixed(Math.abs(v) >= 1 ? 1 : 2))} por 90′`;
}

/** Muestras por puesto y métrica (los dos grupos, 270′ o más), para no recalcularlas. */
export type Poblacion = Map<string, number[]>;

export function poblacionDe(jugadores: JugadorLiga[]): Poblacion {
  const claves = new Map<Puesto, Set<string>>();
  for (const p of ORDEN_PUESTOS) {
    const s = new Set<string>(RENDIMIENTO[p].map((d) => d.clave));
    for (const pf of perfilesDe(p)) {
      for (const c of pf.wy) s.add(`wy:${c}`);
      for (const a of pf.op) s.add(`op:${a}`);
    }
    claves.set(p, s);
  }
  const pob: Poblacion = new Map();
  for (const j of jugadores) {
    for (const c of claves.get(j.puesto) ?? []) {
      const v = valorMetrica(j, c);
      if (v == null) continue;
      const k = `${j.puesto}|${c}`;
      const xs = pob.get(k) ?? [];
      xs.push(v);
      pob.set(k, xs);
    }
  }
  return pob;
}

/* ------------------------------------------------------------------ */
/*  LA FICHA DE CADA UNO                                               */
/* ------------------------------------------------------------------ */

export type Lectura = {
  clave: string;
  nombre: string;
  fuente: Fuente;
  valor: number;
  texto: string;
  /** Orientado: 100 = el mejor de su puesto. */
  percentil: number;
  /** Menos es mejor (pérdidas, goles encajados…): el percentil ya va invertido. */
  inverso?: boolean;
};

export type NotaPerfil = { perfil: PerfilJugador; nota: number };

export type FichaJugador = JugadorLiga & {
  lecturas: Lectura[];
  indiceWy: number | null;
  indiceOp: number | null;
  indice: number | null;
  /** Notas de todos los perfiles de su puesto, de más a menos. */
  perfiles: NotaPerfil[];
  perfil: PerfilJugador | null;
  /** El segundo perfil, cuando se queda a menos de 5 puntos. */
  casiPerfil: PerfilJugador | null;
  franja: "Sub-21" | "Sub-23" | null;
};

const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const redondea = (x: number | null) => (x == null ? null : Math.round(x));

/** Nota de un perfil: media por fuente de los percentiles de su firma, y media de las dos. */
function notaPerfil(j: JugadorLiga, pf: PerfilJugador, pob: Poblacion): number | null {
  const deFuente = (claves: string[]) => {
    if (!claves.length) return null;
    const ps = claves
      .map((c) => {
        const v = valorMetrica(j, c);
        return v == null ? null : percentil(v, pob.get(`${j.puesto}|${c}`) ?? []);
      })
      .filter((p): p is number => p != null);
    return ps.length * 2 >= claves.length ? media(ps) : null;
  };
  const partes = [deFuente(pf.wy.map((c) => `wy:${c}`)), deFuente(pf.op.map((a) => `op:${a}`))].filter((x): x is number => x != null);
  return redondea(media(partes));
}

export function fichaDe(j: JugadorLiga, pob: Poblacion): FichaJugador {
  const lecturas: Lectura[] = [];
  for (const d of RENDIMIENTO[j.puesto]) {
    const v = valorMetrica(j, d.clave);
    if (v == null) continue;
    const muestra = pob.get(`${j.puesto}|${d.clave}`) ?? [];
    if (muestra.length < 8) continue;
    const p = percentil(v, muestra, d.inverso);
    if (p == null) continue;
    lecturas.push({ clave: d.clave, nombre: d.nombre, fuente: d.fuente, valor: v, texto: textoValor(d.clave, v, j), percentil: p, inverso: d.inverso || undefined });
  }
  const indiceWy = redondea(media(lecturas.filter((l) => l.fuente === "wyscout").map((l) => l.percentil)));
  const indiceOp = redondea(media(lecturas.filter((l) => l.fuente === "opta").map((l) => l.percentil)));
  const indice = redondea(media([indiceWy, indiceOp].filter((x): x is number => x != null)));
  const perfiles = perfilesDe(j.puesto)
    .map((perfil) => ({ perfil, nota: notaPerfil(j, perfil, pob) }))
    .filter((x): x is NotaPerfil => x.nota != null)
    .sort((a, b) => b.nota - a.nota);
  const perfil = perfiles[0]?.perfil ?? null;
  const casiPerfil = perfiles.length > 1 && perfiles[0].nota - perfiles[1].nota < 5 ? perfiles[1].perfil : null;
  return {
    ...j,
    lecturas: lecturas.sort((a, b) => b.percentil - a.percentil),
    indiceWy,
    indiceOp,
    indice,
    perfiles,
    perfil,
    casiPerfil,
    franja: franjaDe(j.edad),
  };
}

/** Todas las fichas de quien llega a 270′ en alguna fuente. */
export function fichasDe(jugadores: JugadorLiga[]): FichaJugador[] {
  const pob = poblacionDe(jugadores);
  return jugadores
    .filter((j) => minWy(j) >= MINUTOS_REFERENCIA || minOp(j) >= MINUTOS_REFERENCIA)
    .map((j) => fichaDe(j, pob))
    .filter((f) => f.indice != null);
}

/* ------------------------------------------------------------------ */
/*  FILTROS                                                            */
/* ------------------------------------------------------------------ */

export type FiltrosJugadores = {
  grupo: FiltroGrupo;
  puesto: Puesto | "todos";
  perfil: string;
  edad: FiltroEdad;
  minutos: number;
};

export const FILTROS_POR_DEFECTO: FiltrosJugadores = { grupo: "ambos", puesto: "todos", perfil: "todos", edad: "todas", minutos: 450 };

export const MINUTOS_OPCIONES = [270, 450, 700, 900, 1200];

export function filtra(fichas: FichaJugador[], f: FiltrosJugadores) {
  return fichas.filter(
    (x) =>
      pasaGrupo(x.equipo.grupo, f.grupo) &&
      (f.puesto === "todos" || x.puesto === f.puesto) &&
      (f.perfil === "todos" || x.perfil?.clave === f.perfil) &&
      pasaEdad(x.edad, f.edad) &&
      x.minutos >= f.minutos,
  );
}

/** «de los dos grupos», «sub-21 del grupo del Castilla»… para los títulos. */
export function ambitoTexto(f: Pick<FiltrosJugadores, "grupo" | "edad">) {
  const edad = f.edad === "sub21" ? " sub-21" : f.edad === "sub23" ? " sub-23" : f.edad === "resto" ? " de 24 años o más" : "";
  const grupo = f.grupo === "ambos" ? "de los dos grupos" : f.grupo === "nuestro" ? "del grupo del Castilla" : "del otro grupo";
  return { edad, grupo };
}

/* ------------------------------------------------------------------ */
/*  ALERTAS                                                            */
/* ------------------------------------------------------------------ */

export type TipoAlerta = "puesto" | "perfil" | "edad" | "pico";

export const TIPOS_ALERTA: { key: TipoAlerta; label: string; explica: string }[] = [
  { key: "puesto", label: "Los mejores de cada puesto", explica: "Los tres de índice más alto de cada puesto (60 o más)." },
  { key: "perfil", label: "Los mejores de cada perfil", explica: "Los dos de índice más alto entre los que juegan ese perfil (60 o más)." },
  { key: "edad", label: "Los jóvenes que destacan", explica: "El mejor sub-21 y el mejor sub-23 de cada puesto (55 o más)." },
  { key: "pico", label: "Fuera de serie en algo", explica: "Una métrica en P97 o más con un índice de 50 o más; una por jugador." },
];

export type AlertaJugador = {
  id: string;
  tipo: TipoAlerta;
  ficha: FichaJugador;
  /** «El mejor lateral», «2.º central de salida». */
  titulo: string;
  /** Las tres razones, con métrica, percentil, valor y fuente. */
  motivos: Lectura[];
  fuerza: number;
};

const ordinal = (n: number) => (n === 1 ? "El mejor" : `${n}.º mejor`);

/** Las tres razones: primero las de la firma de su perfil si se piden, y nunca dos veces la misma métrica. */
function motivosDe(f: FichaJugador, prefiere: string[] = []) {
  const pref = new Set(prefiere);
  return [...f.lecturas]
    .sort((a, b) => b.percentil + (pref.has(b.clave) ? 8 : 0) - (a.percentil + (pref.has(a.clave) ? 8 : 0)))
    .slice(0, 3);
}

const firma = (pf: PerfilJugador | null) => (pf ? [...pf.wy.map((c) => `wy:${c}`), ...pf.op.map((a) => `op:${a}`)] : []);

export function alertasJugadores(fichas: FichaJugador[], f: FiltrosJugadores): AlertaJugador[] {
  const visibles = filtra(fichas, f);
  const out: AlertaJugador[] = [];
  const { edad, grupo } = ambitoTexto(f);
  const porIndice = (a: FichaJugador, b: FichaJugador) => (b.indice ?? 0) - (a.indice ?? 0) || b.minutos - a.minutos;

  for (const p of ORDEN_PUESTOS) {
    const del = visibles.filter((x) => x.puesto === p).sort(porIndice);
    del
      .filter((x) => (x.indice ?? 0) >= 60)
      .slice(0, 3)
      .forEach((x, i) =>
        out.push({
          id: `puesto:${x.id}`,
          tipo: "puesto",
          ficha: x,
          titulo: `${ordinal(i + 1)} ${PUESTO_SINGULAR[p].uno}${edad} ${grupo}`,
          motivos: motivosDe(x, firma(x.perfil)),
          fuerza: x.indice ?? 0,
        }),
      );

    for (const pf of perfilesDe(p)) {
      del
        .filter((x) => x.perfil?.clave === pf.clave && (x.indice ?? 0) >= 60)
        .slice(0, 2)
        .forEach((x, i) =>
          out.push({
            id: `perfil:${pf.clave}:${x.id}`,
            tipo: "perfil",
            ficha: x,
            titulo: `${ordinal(i + 1)} ${pf.nombre.toLowerCase()}${edad} ${grupo}`,
            motivos: motivosDe(x, firma(pf)),
            fuerza: x.indice ?? 0,
          }),
        );
    }

    if (f.edad === "todas") {
      for (const franja of ["Sub-21", "Sub-23"] as const) {
        const mejor = del.find((x) => x.franja === franja && (x.indice ?? 0) >= 55);
        if (!mejor) continue;
        out.push({
          id: `edad:${franja}:${mejor.id}`,
          tipo: "edad",
          ficha: mejor,
          titulo: `El mejor ${franja.toLowerCase()} entre los ${PUESTO_SINGULAR[p].varios} ${grupo}`,
          motivos: motivosDe(mejor, firma(mejor.perfil)),
          fuerza: mejor.indice ?? 0,
        });
      }
    }
  }

  const picos = visibles
    .filter((x) => (x.indice ?? 0) >= 50)
    .map((x) => ({ x, l: x.lecturas[0] }))
    .filter((y) => y.l && y.l.percentil >= 97)
    .sort((a, b) => b.l.percentil - a.l.percentil || (b.x.indice ?? 0) - (a.x.indice ?? 0))
    .slice(0, 12);
  for (const { x, l } of picos)
    out.push({ id: `pico:${x.id}`, tipo: "pico", ficha: x, titulo: `Fuera de serie en ${l.nombre.toLowerCase()}`, motivos: [l, ...x.lecturas.filter((o) => o.clave !== l.clave).slice(0, 2)], fuerza: l.percentil });

  return out;
}

/** Los avisos de un mismo jugador, juntos (30/11/2026): una tarjeta por jugador con todas sus etiquetas. */
export type AvisoJugador = {
  id: string;
  ficha: FichaJugador;
  /** En el orden en que salen: el primero da el título y las razones. */
  alertas: AlertaJugador[];
};

export function agrupaPorJugador(alertas: AlertaJugador[]): AvisoJugador[] {
  const por = new Map<string, AvisoJugador>();
  for (const a of alertas) {
    const ya = por.get(a.ficha.id);
    if (ya) ya.alertas.push(a);
    else por.set(a.ficha.id, { id: a.ficha.id, ficha: a.ficha, alertas: [a] });
  }
  return [...por.values()];
}

/* ------------------------------------------------------------------ */
/*  RADAR                                                              */
/* ------------------------------------------------------------------ */

/**
 * Los ejes del radar de la ficha: de cada perfil de su puesto, sus dos
 * primeras métricas de Wyscout y la primera de Opta (como mucho nueve ejes, y
 * los mismos para todos los del puesto). Sin dato, el eje no sale.
 */
export function ejesRadar(f: FichaJugador, pob: Poblacion): { clave: string; nombre: string; fuente: Fuente; percentil: number }[] {
  const claves = [...new Set(perfilesDe(f.puesto).flatMap((pf) => [...pf.wy.slice(0, 2).map((c) => `wy:${c}`), ...pf.op.slice(0, 1).map((a) => `op:${a}`)]))];
  return claves
    .map((c) => {
      const v = valorMetrica(f, c);
      if (v == null) return null;
      const p = percentil(v, pob.get(`${f.puesto}|${c}`) ?? []);
      return p == null ? null : { clave: c, nombre: nombreDe(c), fuente: (c.startsWith("wy:") ? "wyscout" : "opta") as Fuente, percentil: p };
    })
    .filter((x): x is { clave: string; nombre: string; fuente: Fuente; percentil: number } => x != null);
}

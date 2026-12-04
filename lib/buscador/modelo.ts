/*
| EL BUSCADOR DE JUGADORES Y EQUIPOS (04/12/2026)
|
| Petición del analista: «un buscador en una sección nueva al que pueda pedir
| algo y me responda, y también con filtros, y que me saque al jugador con
| visualizadores top… y lo mismo con un equipo de las ligas que tenemos».
|
| Aquí viven las cuentas (sin React), para la pantalla, la ruta que entiende la
| pregunta (app/api/buscador/pregunta) y el script que compacta los datos
| (scripts/buscador-datos.cjs):
|   · JUGADORES (Wyscout «Player Stats»): cada uno con su puesto (el primero que
|     da Wyscout) y su perfil por puesto en tres o cuatro bloques. Percentil
|     contra los de SU puesto en SU liga con 450′ o más (los filtros eligen a
|     quién se ve, no contra quién se mide). Índice = media de los bloques con
|     sus pesos. «Ajustar por liga» multiplica por el nivel de la liga, para que
|     un 70 en Primera RFEF no valga lo que un 70 en la Premier.
|   · EQUIPOS (public/data/ligas-comparativa.json): percentil en su liga de cada
|     métrica (las de «cuanto menos, mejor», al revés) y perfiles de juego.
|   · La pregunta en lenguaje normal se traduce a un `Pedido` (lo mismo que los
|     filtros). Si Gemini no contesta, lo traduce `interpretaLocal`.
*/

import { METRICAS as METRICAS_EQUIPO } from "@/lib/ligas/comparativa";

/* ------------------------------------------------------------------ */
/*  LIGAS                                                              */
/* ------------------------------------------------------------------ */

export type LigaJugadores = { slug: string; nombre: string; corto: string; nivel: number; carpeta: string; patron?: string };
export const LIGAS_JUGADORES: LigaJugadores[] = [
  { slug: "premier-league", nombre: "Premier League", corto: "Premier", nivel: 1, carpeta: "public/data/wys-elite/premier" },
  { slug: "laliga", nombre: "LaLiga", corto: "LaLiga", nivel: 1, carpeta: "public/data/wys-elite/laliga" },
  { slug: "serie-a", nombre: "Serie A", corto: "Serie A", nivel: 1, carpeta: "public/data/wys-elite/serie-a" },
  { slug: "ligue-1", nombre: "Ligue 1", corto: "Ligue 1", nivel: 1, carpeta: "public/data/wys-elite/ligue-1" },
  { slug: "champions", nombre: "Champions League", corto: "Champions", nivel: 0, carpeta: "public/data/wys-elite/champions" },
  /* Nuestro grupo: la descarga de DATA (los «Player Stats N.xlsx» sin fecha son los de ahora). */
  { slug: "primera-rfef-g2", nombre: "Primera RFEF · Grupo 2", corto: "1.ª RFEF G2", nivel: 3, carpeta: "public/data/wys", patron: "^Player Stats \\d+\\.xlsx$" },
];

/** El peso de cada liga al «ajustar por liga» (élite = 1). */
export const FACTOR_LIGA: Record<string, number> = {
  "premier-league": 1,
  champions: 1,
  laliga: 0.98,
  "serie-a": 0.95,
  bundesliga: 0.95,
  "ligue-1": 0.92,
  segunda: 0.82,
  "primera-rfef-g1": 0.72,
  "primera-rfef-g2": 0.72,
};
export const factorLiga = (slug: string) => FACTOR_LIGA[slug] ?? 0.8;

/* ------------------------------------------------------------------ */
/*  MÉTRICAS DE JUGADOR                                                */
/* ------------------------------------------------------------------ */

export type MetricaJugador = { k: string; col: string; nombre: string; corto: string; lado: "con" | "sin"; dec: number; pct?: boolean; menos?: boolean };
const mj = (k: string, col: string, nombre: string, corto: string, lado: "con" | "sin", dec = 2, extra: Partial<MetricaJugador> = {}): MetricaJugador => ({ k, col, nombre, corto, lado, dec, ...extra });
export const METRICAS_JUGADOR: MetricaJugador[] = [
  mj("goles", "Goles/90", "Goles por 90′", "Goles", "con"),
  mj("goles_np", "Goles, excepto los penaltis/90", "Goles sin penaltis por 90′", "Goles sin pen.", "con"),
  mj("xg", "xG/90", "xG por 90′", "xG", "con"),
  mj("xa", "xA/90", "xA por 90′", "xA", "con"),
  mj("remates", "Remates/90", "Remates por 90′", "Remates", "con", 1),
  mj("remPuerta", "Tiros a la portería, %", "Remates a puerta", "A puerta", "con", 1, { pct: true }),
  mj("toquesArea", "Toques en el área de penalti/90", "Toques en el área rival", "Toques área", "con", 1),
  mj("regates", "Regates/90", "Regates por 90′", "Regates", "con", 1),
  mj("regatesPct", "Regates realizados, %", "Regates buenos", "Regates %", "con", 1, { pct: true }),
  mj("conducciones", "Carreras en progresión/90", "Conducciones que progresan", "Conducciones", "con", 1),
  mj("aceleraciones", "Aceleraciones/90", "Aceleraciones por 90′", "Aceleraciones", "con", 1),
  mj("recibidos", "Pases recibidos /90", "Pases recibidos por 90′", "Recibidos", "con", 1),
  mj("pases", "Pases/90", "Pases por 90′", "Pases", "con", 1),
  mj("pasesPct", "Precisión pases, %", "Acierto en el pase", "Pase %", "con", 1, { pct: true }),
  mj("adelante", "Pases hacia adelante/90", "Pases hacia delante", "Hacia delante", "con", 1),
  mj("progresivos", "Pases progresivos/90", "Pases progresivos", "Progresivos", "con", 1),
  mj("progresivosPct", "Precisión pases progresivos, %", "Acierto en progresivos", "Progresivos %", "con", 1, { pct: true }),
  mj("ultimoTercio", "Pases en el último tercio/90", "Pases al último tercio", "Último tercio", "con", 1),
  mj("alArea", "Pases al área de penalti/90", "Pases al área", "Al área", "con", 1),
  mj("profundidad", "Pases en profundidad/90", "Pases en profundidad", "En profundidad", "con", 1),
  mj("claves", "Jugadas claves/90", "Pases clave", "Clave", "con", 2),
  mj("largos", "Pases largos/90", "Pases largos", "Largos", "con", 1),
  mj("largosPct", "Precisión pases largos, %", "Acierto en largos", "Largos %", "con", 1, { pct: true }),
  mj("centros", "Centros/90", "Centros por 90′", "Centros", "con", 1),
  mj("centrosPct", "Precisión centros, %", "Acierto en centros", "Centros %", "con", 1, { pct: true }),
  mj("desmarques", "Ataque en profundidad/90", "Ataques al espacio", "Al espacio", "con", 1),
  mj("accDef", "Acciones defensivas realizadas/90", "Acciones defensivas", "Acc. def.", "sin", 1),
  mj("interc", "Interceptaciones/90", "Interceptaciones", "Intercep.", "sin", 1),
  mj("entradas", "Entradas/90", "Entradas", "Entradas", "sin", 1),
  mj("duelosDef", "Duelos defensivos/90", "Duelos defensivos", "Duelos def.", "sin", 1),
  mj("duelosDefPct", "Duelos defensivos ganados, %", "Duelos defensivos ganados", "Duelos def. %", "sin", 1, { pct: true }),
  mj("aereos", "Duelos aéreos en los 90", "Duelos aéreos", "Aéreos", "sin", 1),
  mj("aereosPct", "Duelos aéreos ganados, %", "Duelos aéreos ganados", "Aéreos %", "sin", 1, { pct: true }),
  mj("tirosInter", "Tiros interceptados/90", "Tiros bloqueados", "Bloqueos", "sin", 2),
  mj("faltas", "Faltas/90", "Faltas cometidas", "Faltas", "sin", 2, { menos: true }),
  mj("paradas", "Paradas, %", "Paradas", "Paradas %", "sin", 1, { pct: true }),
  mj("imbatidas", "Porterías imbatidas en los 90", "Porterías a cero", "A cero", "sin", 2),
  mj("xgContra", "xG en contra/90", "xG en contra", "xG contra", "sin", 2, { menos: true }),
];
export const META = new Map(METRICAS_JUGADOR.map((m) => [m.k, m]));

/* ------------------------------------------------------------------ */
/*  PUESTOS Y PERFILES                                                 */
/* ------------------------------------------------------------------ */

export type Rol = "portero" | "central" | "lateral" | "pivote" | "interior" | "mediapunta" | "extremo" | "delantero";
export const ROLES: { k: Rol; nombre: string; plural: string; codigos: string[]; dice: string[] }[] = [
  { k: "portero", nombre: "Portero", plural: "Porteros", codigos: ["GK"], dice: ["portero", "porteros", "arquero", "guardameta"] },
  { k: "central", nombre: "Central", plural: "Centrales", codigos: ["CB", "LCB", "RCB"], dice: ["central", "centrales", "defensa central", "zaguero", "4", "5"] },
  { k: "lateral", nombre: "Lateral", plural: "Laterales", codigos: ["LB", "RB", "LWB", "RWB", "LB5", "RB5"], dice: ["lateral", "laterales", "carrilero", "carrileros", "2", "3"] },
  { k: "pivote", nombre: "Pivote (6)", plural: "Pivotes", codigos: ["DMF", "LDMF", "RDMF"], dice: ["pivote", "pivotes", "mediocentro defensivo", "6", "seis", "medio defensivo"] },
  { k: "interior", nombre: "Interior (8)", plural: "Interiores", codigos: ["LCMF", "RCMF", "CMF", "LCMF3", "RCMF3"], dice: ["interior", "interiores", "mediocentro", "box to box", "8", "ocho"] },
  { k: "mediapunta", nombre: "Mediapunta (10)", plural: "Mediapuntas", codigos: ["AMF"], dice: ["mediapunta", "mediapuntas", "enganche", "10", "diez"] },
  { k: "extremo", nombre: "Extremo", plural: "Extremos", codigos: ["LW", "RW", "LWF", "RWF", "LAMF", "RAMF"], dice: ["extremo", "extremos", "banda", "7", "11", "winger"] },
  { k: "delantero", nombre: "Delantero (9)", plural: "Delanteros", codigos: ["CF", "SS"], dice: ["delantero", "delanteros", "punta", "9", "nueve", "ariete", "goleador"] },
];
export const rolDe = (posicion: string): Rol | null => {
  const p = (posicion || "").split(",")[0].trim().toUpperCase();
  return ROLES.find((r) => r.codigos.includes(p))?.k ?? null;
};

/*
| LOS PUESTOS DE WYSCOUT EN CASTELLANO (04/12/2026, revisión de expertos: «DMF,
| LDMF, RCB… salen tal cual en el ranking y en la ficha»).
*/
const PUESTO_ES: Record<string, string> = {
  GK: "portero",
  CB: "central",
  LCB: "central izquierdo",
  RCB: "central derecho",
  LCB3: "central izquierdo (línea de 3)",
  RCB3: "central derecho (línea de 3)",
  LB: "lateral izquierdo",
  RB: "lateral derecho",
  LB5: "lateral izquierdo (línea de 5)",
  RB5: "lateral derecho (línea de 5)",
  LWB: "carrilero izquierdo",
  RWB: "carrilero derecho",
  DMF: "pivote",
  LDMF: "pivote, perfil izquierdo",
  RDMF: "pivote, perfil derecho",
  CMF: "mediocentro",
  LCMF: "interior izquierdo",
  RCMF: "interior derecho",
  LCMF3: "interior izquierdo (medio de 3)",
  RCMF3: "interior derecho (medio de 3)",
  AMF: "mediapunta",
  LAMF: "mediapunta por la izquierda",
  RAMF: "mediapunta por la derecha",
  LW: "extremo izquierdo",
  RW: "extremo derecho",
  LWF: "extremo izquierdo adelantado",
  RWF: "extremo derecho adelantado",
  CF: "delantero centro",
  SS: "segundo delantero",
};
/** «LDMF» → «pivote, perfil izquierdo». Lo que no se conoce, tal cual. */
export const puestoEs = (codigo: string) => {
  const c = (codigo || "").trim().toUpperCase();
  return c ? PUESTO_ES[c] ?? c : "";
};
/** «DMF, LCMF» → ["pivote", "interior izquierdo"] (sin repetir). */
export const puestosEs = (posicion: string) => [...new Set((posicion || "").split(",").map(puestoEs).filter(Boolean))];

/** Es del Castilla (el nombre de Wyscout en nuestro grupo). */
export const esCastilla = (equipo: string) => /castilla/i.test(equipo || "");
/** Ligas que son nuestro grupo (sus equipos están en Plantillas rivales). */
export const LIGA_NUESTRA = "primera-rfef-g2";
/** Con menos de estos minutos, la cifra se lee como tendencia. */
export const MINUTOS_TENDENCIA = 900;

export type Bloque = { k: string; nombre: string; peso: number; metricas: [string, number][] };
/* Los perfiles por puesto: lo que hace bueno a cada uno. Los pesos se pueden mover en la pantalla. */
export const PERFILES: Record<Rol, Bloque[]> = {
  portero: [
    { k: "parar", nombre: "Parar", peso: 0.5, metricas: [["paradas", 1], ["xgContra", 0.6], ["imbatidas", 0.6]] },
    { k: "jugar", nombre: "Jugar con el pie", peso: 0.3, metricas: [["pasesPct", 1], ["largosPct", 1], ["pases", 0.5]] },
    { k: "salir", nombre: "Salir", peso: 0.2, metricas: [["aereosPct", 1], ["accDef", 0.5]] },
  ],
  central: [
    { k: "defender", nombre: "Defender", peso: 0.45, metricas: [["duelosDefPct", 1], ["aereosPct", 1], ["interc", 0.8], ["tirosInter", 0.5], ["accDef", 0.6]] },
    { k: "salida", nombre: "Salida de balón", peso: 0.35, metricas: [["pasesPct", 1], ["progresivos", 1], ["largosPct", 0.7], ["pases", 0.6]] },
    { k: "conducir", nombre: "Conducir", peso: 0.2, metricas: [["conducciones", 1], ["adelante", 0.6]] },
  ],
  lateral: [
    { k: "ataque", nombre: "Llegada", peso: 0.35, metricas: [["centros", 0.8], ["alArea", 1], ["xa", 1], ["toquesArea", 0.6]] },
    { k: "progresion", nombre: "Progresión", peso: 0.3, metricas: [["conducciones", 1], ["progresivos", 1], ["regates", 0.6]] },
    { k: "defensa", nombre: "Defensa", peso: 0.35, metricas: [["duelosDefPct", 1], ["interc", 0.8], ["accDef", 0.8], ["aereosPct", 0.4]] },
  ],
  pivote: [
    { k: "defensa", nombre: "Defensa", peso: 0.38, metricas: [["accDef", 1], ["interc", 1], ["duelosDefPct", 1], ["aereosPct", 0.5]] },
    { k: "seguridad", nombre: "Seguridad con balón", peso: 0.24, metricas: [["pasesPct", 1], ["pases", 1], ["progresivosPct", 0.7]] },
    { k: "progresion", nombre: "Progresión", peso: 0.38, metricas: [["progresivos", 1.2], ["ultimoTercio", 1], ["adelante", 0.8], ["conducciones", 0.6]] },
  ],
  interior: [
    { k: "progresion", nombre: "Progresión", peso: 0.35, metricas: [["progresivos", 1], ["conducciones", 1], ["ultimoTercio", 0.8]] },
    { k: "creacion", nombre: "Creación", peso: 0.3, metricas: [["xa", 1], ["claves", 1], ["alArea", 0.8]] },
    { k: "llegada", nombre: "Llegada", peso: 0.15, metricas: [["xg", 1], ["toquesArea", 1]] },
    { k: "defensa", nombre: "Trabajo sin balón", peso: 0.2, metricas: [["accDef", 1], ["duelosDefPct", 1], ["interc", 0.6]] },
  ],
  mediapunta: [
    { k: "creacion", nombre: "Creación", peso: 0.45, metricas: [["xa", 1.2], ["claves", 1], ["alArea", 1], ["profundidad", 0.6]] },
    { k: "gol", nombre: "Gol", peso: 0.3, metricas: [["xg", 1], ["goles_np", 1], ["remates", 0.5]] },
    { k: "desborde", nombre: "Desborde", peso: 0.25, metricas: [["regates", 1], ["regatesPct", 0.6], ["conducciones", 0.8]] },
  ],
  extremo: [
    { k: "desborde", nombre: "Desborde", peso: 0.35, metricas: [["regates", 1], ["regatesPct", 0.7], ["conducciones", 1], ["aceleraciones", 0.6]] },
    { k: "creacion", nombre: "Creación", peso: 0.3, metricas: [["xa", 1], ["claves", 0.8], ["alArea", 1], ["centrosPct", 0.4]] },
    { k: "gol", nombre: "Gol", peso: 0.35, metricas: [["xg", 1], ["goles_np", 1], ["toquesArea", 0.8]] },
  ],
  delantero: [
    { k: "gol", nombre: "Gol", peso: 0.5, metricas: [["goles_np", 1.2], ["xg", 1], ["remPuerta", 0.5], ["remates", 0.6]] },
    { k: "area", nombre: "Área y espacio", peso: 0.25, metricas: [["toquesArea", 1], ["desmarques", 1], ["aereosPct", 0.6]] },
    { k: "juego", nombre: "Juego asociado", peso: 0.25, metricas: [["xa", 1], ["recibidos", 0.6], ["pasesPct", 0.6], ["regates", 0.5]] },
  ],
};

/* ------------------------------------------------------------------ */
/*  JUGADORES                                                          */
/* ------------------------------------------------------------------ */

export type DatosBuscador = { version: number; generado: string; orden: string[]; ligas: { slug: string; nombre: string; corto: string; nivel: number; jugadores: (string | number | null)[][] }[] };
export type Jugador = {
  id: string;
  nombre: string;
  equipo: string;
  liga: string;
  ligaCorto: string;
  nivel: number;
  posicion: string;
  rol: Rol | null;
  edad: number | null;
  min: number;
  pj: number | null;
  pie: string;
  altura: number | null;
  v: Record<string, number | null>;
};
export function descomprime(d: DatosBuscador): Jugador[] {
  const out: Jugador[] = [];
  const claves = d.orden.slice(8);
  for (const l of d.ligas) {
    for (const f of l.jugadores) {
      const v: Record<string, number | null> = {};
      claves.forEach((k, i) => (v[k] = (f[8 + i] as number | null) ?? null));
      out.push({
        id: `${l.slug}|${f[0]}|${f[1]}`,
        nombre: String(f[0]),
        equipo: String(f[1]),
        liga: l.slug,
        ligaCorto: l.corto,
        nivel: l.nivel,
        posicion: String(f[2] ?? ""),
        rol: rolDe(String(f[2] ?? "")),
        edad: (f[3] as number) || null,
        min: Number(f[4]) || 0,
        pj: (f[5] as number) || null,
        pie: String(f[6] ?? ""),
        altura: (f[7] as number) || null,
        v,
      });
    }
  }
  return out;
}

/** Lo que se pide: igual desde los filtros que desde la pregunta. */
export type Pedido = {
  modo: "jugadores" | "equipos";
  ligas: string[];
  rol: Rol | null;
  edadMin: number | null;
  edadMax: number | null;
  minutos: number;
  pie: "" | "izquierdo" | "derecho";
  alturaMin: number | null;
  /** Pesos de los bloques del perfil del puesto (0-1); vacío = los de serie. */
  pesos: Record<string, number>;
  /** Métricas que tienen que estar altas (percentil mínimo en su liga). */
  exige: { k: string; p: number }[];
  ajusteLiga: boolean;
  /** Equipos: pesos de los perfiles de juego. */
  perfilEquipo: Record<string, number>;
  /** Equipos o jugadores que hay que destacar (por nombre). */
  nombre: string;
  n: number;
  /**
   * Modo «como X» (04/12/2026): el id del jugador de referencia. Con él, la
   * lista son los de su puesto que pasan los filtros, del más parecido al menos.
   */
  parecidoA?: string | null;
};
export const PEDIDO_BASE: Pedido = { modo: "jugadores", ligas: [], rol: "pivote", edadMin: null, edadMax: null, minutos: 600, pie: "", alturaMin: null, pesos: {}, exige: [], ajusteLiga: true, perfilEquipo: { equilibrio: 1 }, nombre: "", n: 25, parecidoA: null };

export type Resultado = {
  j: Jugador;
  /** `p` es null si el bloque no tiene ninguna métrica con dato (no cuenta en el índice). */
  bloques: { k: string; nombre: string; p: number | null }[];
  indice: number;
  ajustado: number;
  pcts: Record<string, number | null>;
};

const percentil = (xs: number[], v: number) => (xs.length ? ((xs.filter((x) => x < v).length + 0.5 * xs.filter((x) => x === v).length) / xs.length) * 100 : 50);

/** Percentiles de cada jugador contra los de su puesto en su liga (450′ o más). Se calcula una vez. */
export function percentilesPorLiga(todos: Jugador[]) {
  const grupos = new Map<string, Jugador[]>();
  for (const j of todos) {
    if (!j.rol || j.min < 450) continue;
    const k = `${j.liga}|${j.rol}`;
    grupos.set(k, [...(grupos.get(k) ?? []), j]);
  }
  const ordenadas = new Map<string, Record<string, number[]>>();
  for (const [k, js] of grupos) {
    const porMetrica: Record<string, number[]> = {};
    for (const m of METRICAS_JUGADOR) porMetrica[m.k] = js.map((j) => j.v[m.k]).filter((x): x is number => x != null);
    ordenadas.set(k, porMetrica);
  }
  const pcts = new Map<string, Record<string, number | null>>();
  for (const j of todos) {
    if (!j.rol) continue;
    const ref = ordenadas.get(`${j.liga}|${j.rol}`);
    const r: Record<string, number | null> = {};
    for (const m of METRICAS_JUGADOR) {
      const v = j.v[m.k];
      const xs = ref?.[m.k];
      r[m.k] = v == null || !xs || xs.length < 5 ? null : m.menos ? 100 - percentil(xs, v) : percentil(xs, v);
    }
    pcts.set(j.id, r);
  }
  const tamano = new Map([...grupos].map(([k, js]) => [k, js.length]));
  return { pcts, tamano };
}

/** El índice y los bloques de un jugador con los pesos del pedido (lo que hace `busca` con cada uno). */
export function puntua(j: Jugador, pcts: Record<string, number | null>, p: Pedido): Resultado | null {
  if (!j.rol) return null;
  const perfil = PERFILES[j.rol];
  const bloques = perfil.map((b) => {
    let s = 0;
    let w = 0;
    for (const [k, peso] of b.metricas) {
      const x = pcts[k];
      if (x == null) continue;
      s += x * peso;
      w += peso;
    }
    return { k: b.k, nombre: b.nombre, p: w ? s / w : null };
  });
  /* Un bloque sin ningún dato no es un 0: se queda fuera y los pesos se reparten entre los que tienen. */
  const pesos = perfil.map((b, i) => (bloques[i].p == null ? 0 : p.pesos[b.k] ?? b.peso));
  const tp = pesos.reduce((a, b) => a + b, 0) || 1;
  const indice = bloques.reduce((a, b, i) => a + (b.p ?? 0) * pesos[i], 0) / tp;
  return { j, bloques, indice, ajustado: p.ajusteLiga ? indice * factorLiga(j.liga) : indice, pcts };
}

/** Un jugador concreto, pase o no los filtros (la ficha abierta desde «Mi lista», un enlace o el modo «como X»). */
export function resultadoDe(todos: Jugador[], pre: ReturnType<typeof percentilesPorLiga>, id: string, p: Pedido): Resultado | null {
  const j = todos.find((x) => x.id === id);
  if (!j) return null;
  /* Con otro puesto que el filtrado, los pesos movidos no son los suyos: los de serie. */
  return puntua(j, pre.pcts.get(j.id) ?? {}, p.rol && p.rol !== j.rol ? { ...p, pesos: {} } : p);
}

export function busca(todos: Jugador[], pre: ReturnType<typeof percentilesPorLiga>, p: Pedido): Resultado[] {
  /* «como Rodri» escrito en el nombre no es un nombre: lo atiende el modo parecidos. */
  const nombre = detectaComo(p.nombre) ? "" : llano(p.nombre);
  const res: Resultado[] = [];
  for (const j of todos) {
    if (!j.rol || (p.rol && j.rol !== p.rol)) continue;
    if (p.ligas.length && !p.ligas.includes(j.liga)) continue;
    if (j.min < p.minutos) continue;
    if (p.edadMin != null && (j.edad == null || j.edad < p.edadMin)) continue;
    if (p.edadMax != null && (j.edad == null || j.edad > p.edadMax)) continue;
    if (p.pie && !llano(j.pie).startsWith(p.pie === "izquierdo" ? "izq" : "der") && !(p.pie === "izquierdo" ? /left/i : /right/i).test(j.pie)) continue;
    if (p.alturaMin != null && (j.altura == null || j.altura < p.alturaMin)) continue;
    if (nombre && !llano(`${j.nombre} ${j.equipo}`).includes(nombre)) continue;
    const pcts = pre.pcts.get(j.id) ?? {};
    if (p.exige.some((e) => (pcts[e.k] ?? -1) < e.p)) continue;
    const r = puntua(j, pcts, p);
    if (r) res.push(r);
  }
  return res.sort((a, b) => b.ajustado - a.ajustado);
}

/*
| MUESTRA CORTA, RELATIVA A SU LIGA (04/12/2026, el analista: «casi todas las
| filas salen atenuadas»). Con ~10 jornadas en las grandes ligas casi nadie
| llegaba a 900′. Ahora es corta si lleva menos de la mitad de los minutos del
| que más lleva en su liga.
*/
export function minutosLider(todos: Jugador[]) {
  const m = new Map<string, number>();
  for (const j of todos) m.set(j.liga, Math.max(m.get(j.liga) ?? 0, j.min));
  return m;
}
export const muestraCorta = (j: Jugador, lider: Map<string, number>) => j.min < 0.5 * (lider.get(j.liga) ?? 0);

/** Los que más se le parecen (mismo puesto, cualquier liga): coseno de los percentiles centrados. */
export function parecidos(r: Resultado, todos: Resultado[], n = 3) {
  const claves = PERFILES[r.j.rol!].flatMap((b) => b.metricas.map(([k]) => k));
  const vec = (x: Resultado) => claves.map((k) => (x.pcts[k] ?? 50) - 50);
  const a = vec(r);
  const na = Math.hypot(...a) || 1;
  return todos
    .filter((x) => x.j.id !== r.j.id && x.j.rol === r.j.rol)
    .map((x) => {
      const b = vec(x);
      const s = a.reduce((acc, v, i) => acc + v * b[i], 0) / (na * (Math.hypot(...b) || 1));
      return { r: x, s };
    })
    .sort((x, y) => y.s - x.s)
    .slice(0, n);
}

/** Modo «como X»: todos los de la lista (sin él), del más parecido al menos. Misma distancia que «Se parece a». */
export const similares = (ref: Resultado, res: Resultado[]) => parecidos(ref, res, res.length);

/** El jugador que nombra el analista: primero el nombre exacto, luego el que lo contiene; a igualdad, el de más minutos. */
export function buscaJugadorPorNombre(todos: Jugador[], texto: string): Jugador | null {
  const q = llano(texto).replace(/[.]/g, "").trim();
  if (q.length < 3) return null;
  const nom = (j: Jugador) => llano(j.nombre).replace(/[.]/g, "");
  const conRol = todos.filter((j) => j.rol);
  const pal = q.split(/\s+/);
  const exactos = conRol.filter((j) => nom(j) === q);
  const contienen = conRol.filter((j) => pal.every((w) => nom(j).split(/\s+/).some((x) => x === w || (w.length >= 4 && x.startsWith(w)))));
  const lista = exactos.length ? exactos : contienen;
  return lista.sort((a, b) => b.min - a.min)[0] ?? null;
}

/* ------------------------------------------------------------------ */
/*  EQUIPOS                                                            */
/* ------------------------------------------------------------------ */

export type DatosLigas = { metricas: string[]; ligas: { slug: string; nombre: string; corto: string; nivel: number; ultimo: string; equipos: { nombre: string; pj: number; v: (number | null)[] }[] }[] };
export { METRICAS_EQUIPO };
export const PERFILES_EQUIPO: { k: string; nombre: string; dice: string[]; metricas: [string, number][] }[] = [
  { k: "equilibrio", nombre: "Mejor en general", dice: ["mejor", "mejores", "completo", "general"], metricas: [["xg", 1], ["xgContra", 1], ["tiros", 0.5], ["tirosContra", 0.5], ["golesContra", 0.5], ["goles", 0.5]] },
  { k: "presion", nombre: "Presión alta", dice: ["presion", "presión", "presionan", "pressing", "recuperan arriba", "intensidad"], metricas: [["ppda", 1.2], ["recAltas", 1], ["duelosPct", 0.5]] },
  { k: "posesion", nombre: "Posesión y elaboración", dice: ["posesion", "posesión", "elaborado", "combinativo", "toque", "tiki"], metricas: [["posesion", 1], ["pasesPosesion", 1], ["pasesPct", 1], ["intensidad", 0.6]] },
  { k: "directo", nombre: "Juego directo", dice: ["directo", "largo", "balón largo", "vertical"], metricas: [["largoPct", 1], ["longitudPase", 1], ["profundidad", 0.6]] },
  { k: "ataque", nombre: "Ataque y llegada", dice: ["ataque", "ofensivo", "goleador", "llegan", "ocasiones", "atacan"], metricas: [["xg", 1], ["tiros", 0.8], ["toquesArea", 1], ["entradasArea", 0.8]] },
  { k: "defensa", nombre: "Solidez defensiva", dice: ["defensa", "defensivo", "solido", "sólido", "conceden poco", "encajan poco"], metricas: [["xgContra", 1], ["tirosContra", 1], ["toquesAreaContra", 0.8], ["golesContra", 0.6]] },
  { k: "transicion", nombre: "Transiciones", dice: ["transicion", "transición", "contraataque", "contra", "contragolpe"], metricas: [["contraataques", 1], ["contraRemate", 1]] },
  { k: "abp", nombre: "Balón parado", dice: ["abp", "balon parado", "balón parado", "corner", "córner", "estrategia"], metricas: [["abpRemate", 1], ["corneres", 0.6], ["abp", 0.5]] },
  { k: "centros", nombre: "Centros y banda", dice: ["centros", "centran", "bandas", "por fuera"], metricas: [["centros", 1], ["toquesArea", 0.4]] },
];

export type ResultadoEquipo = { nombre: string; liga: string; ligaCorto: string; pj: number; indice: number; ajustado: number; perfiles: { k: string; nombre: string; p: number }[]; pcts: Record<string, number | null>; v: Record<string, number | null> };

export function buscaEquipos(d: DatosLigas, p: Pedido): ResultadoEquipo[] {
  const idx = new Map(d.metricas.map((k, i) => [k, i]));
  const sentido = new Map(METRICAS_EQUIPO.map((m) => [m.id, m.mejor]));
  const nombre = llano(p.nombre);
  const out: ResultadoEquipo[] = [];
  for (const l of d.ligas) {
    if (p.ligas.length && !p.ligas.includes(l.slug)) continue;
    for (const e of l.equipos) {
      if (nombre && !llano(e.nombre).includes(nombre)) continue;
      const pcts: Record<string, number | null> = {};
      const v: Record<string, number | null> = {};
      for (const [k, i] of idx) {
        const x = e.v[i];
        v[k] = x ?? null;
        const xs = l.equipos.map((o) => o.v[i]).filter((y): y is number => y != null);
        pcts[k] = x == null ? null : sentido.get(k) === "bajo" ? 100 - percentil(xs, x) : percentil(xs, x);
      }
      const perfiles = PERFILES_EQUIPO.map((pf) => {
        let s = 0;
        let w = 0;
        for (const [k, peso] of pf.metricas) {
          const x = pcts[k];
          if (x == null) continue;
          s += x * peso;
          w += peso;
        }
        return { k: pf.k, nombre: pf.nombre, p: w ? s / w : 0 };
      });
      const pesos = Object.entries(p.perfilEquipo).filter(([, w]) => w > 0);
      const tp = pesos.reduce((a, [, w]) => a + w, 0) || 1;
      const indice = pesos.length ? pesos.reduce((a, [k, w]) => a + (perfiles.find((x) => x.k === k)?.p ?? 0) * w, 0) / tp : perfiles[0].p;
      out.push({ nombre: e.nombre, liga: l.slug, ligaCorto: l.corto, pj: e.pj, indice, ajustado: p.ajusteLiga ? indice * factorLiga(l.slug) : indice, perfiles, pcts, v });
    }
  }
  return out.sort((a, b) => b.ajustado - a.ajustado);
}

/* ------------------------------------------------------------------ */
/*  LA PREGUNTA SIN GEMINI                                             */
/* ------------------------------------------------------------------ */

export const llano = (t: string) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const LIGA_DICE: [string, string[]][] = [
  ["premier-league", ["premier", "inglaterra", "inglesa"]],
  ["laliga", ["laliga", "la liga", "primera division", "liga española", "espana", "españa"]],
  ["serie-a", ["serie a", "italia", "italiana", "calcio"]],
  ["ligue-1", ["ligue 1", "francia", "francesa"]],
  ["champions", ["champions"]],
  ["primera-rfef-g2", ["primera rfef", "1rfef", "1.ª rfef", "nuestro grupo", "nuestra liga", "grupo 2", "categoria", "categoría"]],
  ["primera-rfef-g1", ["grupo 1", "otro grupo"]],
];
/* Con límite de palabra sobre el texto llano (04/12/2026, revisión de código):
   con `includes`, «mediocentros» pedía centros y «golpeo», goles. */
const MET_DICE: [string, RegExp][] = [
  ["aereosPct", /(aereos?|cabeza|por arriba)/],
  ["regates", /(regat\w*|desborde\w*|1 contra 1|uno contra uno)/],
  ["progresivos", /(progres\w*|romp[ae] lineas|filtr(ar|e|a|en))/],
  ["xa", /(asistente\w*|asistencias?|creativ\w*|ultimo pase)/],
  ["goles_np", /(goleador\w*|goles|gol)/],
  ["interc", /(intercep\w*|lectura)/],
  ["duelosDefPct", /(duelos?)/],
  ["centros", /(centros?|centran?)/],
  ["conducciones", /(conduc\w*)/],
  ["pasesPct", /(seguro con balon|buen pase|pase seguro|precision)/],
  ["desmarques", /(espacio|ruptura|profundidad)/],
];
/* «lateral izquierdo», «extremo derecho»… son puesto, no pie. */
const PUESTO_CON_LADO = /(laterales?|extremos?|centrales?|interior(es)?|carrileros?|mediapuntas?|pivotes?)\s+(izquierd|derech)\w*/g;

/*
| «COMO X» (04/12/2026): «como Rodri pero más joven», «parecidos a Rodri»,
| «del estilo de Pedri en la Premier». Devuelve el nombre y lo que queda de la
| frase (las ligas, la edad…), que se interpreta como siempre.
*/
const COMO = /(?:^|\s)(?:(?:uno|alguien|jugador(?:es)?|algo)\s+)?(?:como|parecid[oa]s?\s+a|similar(?:es)?\s+a|al estilo de|del estilo de)\s+(?:el\s+|la\s+)?([a-z][a-z.'-]*(?:\s+(?!pero\b|que\b|en\b|con\b|sub\b|y\b|mas\b|menos\b|de\s+(?:menos|mas|la|las|los|el|nuestro|nuestra|\d))[a-z][a-z.'-]*){0,3})/;
export function detectaComo(texto: string): { nombre: string; masJoven: boolean; resto: string } | null {
  const t = llano(texto);
  const m = t.match(COMO);
  if (!m) return null;
  const nombre = m[1].trim();
  /* «como 6», «como un 9», «como central»: es un puesto, no un nombre. */
  if (!nombre || /^\d/.test(nombre) || /^(un|una|el|la)$/.test(nombre) || ROLES.some((r) => r.dice.some((d) => llano(d) === nombre))) return null;
  const resto = (t.slice(0, m.index ?? 0) + " " + t.slice((m.index ?? 0) + m[0].length)).replace(/\bpero\b/g, " ").trim();
  return { nombre, masJoven: /mas joven|mas jovenes|menor que el|menor que|mas nuevo/.test(t), resto };
}

/** Traduce la pregunta sin IA (si Gemini no está o no contesta). Con «como X», devuelve también `como` (el nombre lo resuelve la pantalla, que tiene los datos). */
export function interpretaLocal(texto: string, base: Pedido = PEDIDO_BASE): { pedido: Pedido; entendido: string[]; como: ReturnType<typeof detectaComo> } {
  const como = detectaComo(texto);
  const t = ` ${llano(como ? como.resto : texto)} `;
  const p: Pedido = { ...base, pesos: {}, exige: [], nombre: "", ligas: [], parecidoA: null };
  const entendido: string[] = [];
  if (como) entendido.push(`parecidos a: ${como.nombre}${como.masJoven ? " (más jóvenes)" : ""}`);
  if (/\bequipo|equipos|club|clubes\b/.test(t)) p.modo = "equipos";
  for (const [slug, dice] of LIGA_DICE) if (dice.some((d) => t.includes(` ${llano(d)}`) || t.includes(llano(d)))) p.ligas.push(slug);
  if (/cinco grandes|top 5|5 grandes|grandes ligas|elite|élite/.test(t)) p.ligas = ["premier-league", "laliga", "serie-a", "ligue-1"];
  if (p.ligas.length) entendido.push(`ligas: ${p.ligas.join(", ")}`);
  if (p.modo === "jugadores") {
    const rol = ROLES.find((r) => r.dice.some((d) => (/^\d+$/.test(d) ? new RegExp(`(de|el|un|como) ${d}\\b`).test(t) : t.includes(` ${llano(d)}`))));
    if (rol) {
      p.rol = rol.k;
      entendido.push(`puesto: ${rol.nombre}`);
    } else p.rol = null;
    const sub = t.match(/sub[- ]?(\d{2})/);
    if (sub) p.edadMax = Number(sub[1]);
    const menos = t.match(/menos de (\d{2}) anos|menores de (\d{2})/);
    if (menos) p.edadMax = Number(menos[1] ?? menos[2]) - 1;
    const mas = t.match(/mas de (\d{2}) anos|mayores de (\d{2})/);
    if (mas) p.edadMin = Number(mas[1] ?? mas[2]) + 1;
    if (!como?.masJoven && /joven|jovenes|promesa/.test(t) && p.edadMax == null) p.edadMax = 23;
    if (p.edadMax != null || p.edadMin != null) entendido.push(`edad: ${p.edadMin ?? "—"} a ${p.edadMax ?? "—"}`);
    const sinPuesto = t.replace(PUESTO_CON_LADO, " ");
    if (/zurd\w*|(pierna|pie)\s+izquierd/.test(sinPuesto)) p.pie = "izquierdo";
    else if (/diestr\w*|(pierna|pie)\s+derech/.test(sinPuesto)) p.pie = "derecho";
    if (p.pie) entendido.push(`pie ${p.pie}`);
    /* Sólo como palabra y no «de alto nivel», «nivel alto» ni «salto». */
    if (/(?<!(?:de|nivel|muy)\s)(?:altos?|torres?|corpulentos?)(?!\s+nivel)/.test(t)) p.alturaMin = 186;
    for (const [k, re] of MET_DICE) if (re.test(t)) p.exige.push({ k, p: 70 });
    if (p.exige.length) entendido.push(`que destaquen en: ${p.exige.map((e) => META.get(e.k)?.corto).join(", ")}`);
  } else {
    const pf = PERFILES_EQUIPO.filter((x) => x.k !== "equilibrio" && x.dice.some((d) => t.includes(llano(d))));
    p.perfilEquipo = pf.length ? Object.fromEntries(pf.map((x) => [x.k, 1])) : { equilibrio: 1 };
    entendido.push(`perfil: ${pf.length ? pf.map((x) => x.nombre).join(" + ") : "mejor en general"}`);
  }
  const n = t.match(/\b(\d{1,2}) (mejores|jugadores|equipos|nombres)/);
  if (n) p.n = Math.min(50, Math.max(3, Number(n[1])));
  return { pedido: p, entendido, como };
}

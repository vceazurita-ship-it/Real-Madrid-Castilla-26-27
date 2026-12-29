/**
 * CONDICIONAL (03/12/2026): el GPS del partido repartido por momentos del juego.
 *
 * Los documentos los escribe `scripts/condicional/gps-partido.mjs` (Catapult a
 * 10 Hz + Opta + Hudl, con los relojes cuadrados y comprobados):
 *   · `condicional:indice`             → los partidos que hay.
 *   · `condicional:partido:<gameId>`   → un partido entero.
 * Aquí sólo los tipos y las cuentas de la pantalla (medias de equipo, puestos).
 */

export const DOC_INDICE_CONDICIONAL = "condicional:indice";
export const docPartidoCondicional = (partido: string) => `condicional:partido:${partido}`;

export type ClaveMomento =
  | "total"
  | "enJuego"
  | "parado"
  | "conBalon"
  | "sinBalon"
  | "yoConBalon"
  | "conBalonSinMi"
  | "transOf"
  | "transDef"
  | "ataqueOrg"
  | "defensaOrg"
  | "abpOf"
  | "abpDef";

export type Metricas = {
  min: number;
  m: number;
  mMin: number;
  bandas: number[];
  /** HSR: metros a más de 21 km/h (umbral de los preparadores desde el 29/12/2026; antes 19,8). */
  hsr: number;
  hsrMin: number;
  /** VHSR: metros a más de 24 km/h; m28: a más de 28 (sprint). Desde el 29/12/2026. */
  vhsr?: number;
  m28?: number;
  /** HMLD: metros con potencia metabólica > 25,5 W/kg (velocidad y aceleración). */
  hmld?: number;
  hmldMin?: number;
  /** Distancia explosiva: la parte del HMLD por debajo de 21 km/h. */
  expl?: number;
  explMin?: number;
  sprintM: number;
  sprints: number;
  /** Esfuerzos a más de 21 km/h de al menos 1 s. */
  esfAI: number;
  acc: number;
  dec: number;
  pl: number;
  plMin: number;
  vmax: number;
  calidad: number | null;
};

export type JugadorCondicional = {
  nombre: string;
  gps: string;
  playerId: string;
  jugo: boolean;
  puesto?: string;
  dorsal?: number | string;
  minOpta?: number;
  /** Su GPS no grabó todo lo que jugó (se apagó o se quitó): el tramo grabado y el jugado, en minutos del partido. */
  gpsCorte?: { desde: number; hasta: number; jugadoDesde: number; jugadoHasta: number } | null;
  accionesConBalon?: number;
  momentos?: Record<ClaveMomento, Metricas>;
  /** [parte, minuto, metros, metros a alta intensidad, metros con balón, metros sin balón, segundos contados (desde el 13/12/2026)] */
  porMinuto?: [number, number, number, number, number, number, number?][];
  /** Velocidad media (km/h) en cada segundo 0-10 tras perder y tras robar; n = cuántas veces. */
  curvas?: { perdida: { v: (number | null)[]; n: number }; robo: { v: (number | null)[]; n: number } };
  /** El peor momento: m/min y m/min AI en la mejor ventana de 1 y de 5 minutos. */
  picos?: { m1: number | null; m5: number | null; ai1: number | null; ai5: number | null; m3?: number | null; ai3?: number | null; hm1?: number | null; hm3?: number | null; hm5?: number | null; donde?: { parte: number; minuto: number; con: number; sin: number; parado: number } | null };
  huecosS?: number;
  /** Segundos por casilla (16×10, x de 0 a 100 atacando hacia la derecha). */
  huella?: { conBalon: number[]; sinBalon: number[] };
  dentroPct?: number;
  fiable?: boolean;
  motivo?: string | null;
};

export type RelojGpsOpta = { ok: boolean; parte: number; t0: number; err: number; n: number; dentro10: number; nitidez: number; largo: number; ancho: number; angulo: number; hora: string; anchoS?: number };
export type PruebasReloj = {
  ok: boolean;
  centros: number;
  difLargo: number;
  difAncho: number;
  /** sinGps (16/12/2026): el 10 Hz de los preparadores arranca con el botón de la parte, después del pitido; se cuadra el inicio de Catapult con el reloj (±30 s). */
  saque: Record<string, { enSuMitad: number; de: number; velMediana: number; sinGps?: boolean; inicioCatapult?: number; ok?: boolean; adelanto?: number }>;
  jugadoresFuera: { parte: number; nombre: string; err: number; n: number }[];
  /** null sin Hudl (07/12/2026): la posesión sale de Opta y compararla consigo misma no prueba nada. */
  coherenciaPosesion: number | null;
  sinHudl?: boolean;
  sensibilidad: Record<"menos2" | "cero" | "mas2", { con: number; sin: number; brecha: number }>;
};

export type Controles = {
  odometro?: { tolerancia: number; peor: number; jugadores: { playerId: string; nombre: string; dif: number }[] };
  rango?: { fuera: { nombre: string; por90: number }[] };
  cambiosOpta?: { n: number; conOpta: number; pct: number | null; sinHudl?: boolean };
  brecha?: { n: number; mediana: number | null; ic90: [number, number] | null; aFavor: number };
  secuencias?: { n: number; dudosas: number; videoExacto: number };
  acciones?: { carreras: number; conBalonPct: number | null; clasificadas: number; perdidasConBalon: number; perdidas: number };
  /** oficial (16/12/2026): con el Excel por partes de los preparadores; distancia en el campo, jugador a jugador. */
  catapult?: { n: number; peor: number; oficial?: boolean; mediana?: number; jugadores: { nombre: string; catapult: number; nuestra: number; dif: number; minCatapult?: number; minNuestros?: number; fiable?: boolean }[] };
  /** Minutos en el campo: Catapult (campo/banquillo del 10 Hz) frente a los cambios de Opta (16/12/2026). */
  minutosCatapult?: { tolerancia: number; peor: number; jugadores: { nombre: string; catapult: number; opta: number; dif: number }[] };
};

/**
 * Las acciones (03/12/2026): rupturas, desmarques, conducciones, presión y
 * repliegues. Cada una, un array en el orden de `orden`:
 * [tipo, jugador (índice en jugadores), parte, seg de Opta, x0, y0, x1, y1,
 *  vmax, metros, sprint 0/1, fase 1-6, bits, segundo del vídeo, vídeo exacto 0/1, duración].
 */
export type CodAccion = "R" | "A" | "L" | "S" | "C" | "P" | "Q";
export type AccionCruda = [CodAccion, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
export type AccionesPartido = {
  version: number;
  orden: string[];
  bits: Record<string, number>;
  lista: AccionCruda[];
  presionTrasPerdida: {
    /** [parte, seg, x, y, recuperamos en s | null, quiénes presionan (índices), segundo del vídeo, exacto]. */
    perdidas: [number, number, number, number, number | null, number[], number, number][];
    jugadores: Record<string, { cerca: number; presiona: number; llega: number | null; cierra3: number | null; recupera: number; recuperaEl: number; vPico: number }>;
  };
};
export type AccTemporada = {
  R: number;
  Rrec: number;
  A: number;
  L: number;
  S: number;
  C: number;
  P: number;
  Pdet: number;
  Q: number;
  area: number;
  vR: number;
  tpCerca: number;
  tpPresiona: number;
  tpRecupera: number;
  /*
  | 04/12/2026: el éxito y la punta de cada familia, para que «Temporada» mida
  | lo mismo que «Partido». Opcionales: los partidos procesados antes no los
  | traen hasta reprocesarlos, y entonces esa medida no se ofrece en Temporada.
  */
  /** Rupturas con pase hacia él (le buscan o recibe: bits 1|2). */
  Rok?: number;
  /** Desmarques (R/A/L/S) con pase hacia él (bits 1|2). */
  Dok?: number;
  /** Punta (km/h) de los desmarques R/A/L/S. */
  vD?: number;
  /** Conducciones que llegan al área o rematan. */
  Cok?: number;
  vC?: number;
  /** Punta (km/h) de los repliegues. */
  vP?: number;
  /** Llegadas al área de R/A/L/S/C. */
  areaN?: number;
  /** De ellas, con pase (R/A/L/S) o conduciendo (todas las C). */
  areaOk?: number;
  vA?: number;
};
/** Los campos de AccTemporada que pueden faltar en partidos viejos. */
export const ACC_OPCIONALES = ["Rok", "Dok", "vD", "Cok", "vC", "vP", "areaN", "areaOk", "vA"] as const;
export type AccOpcional = (typeof ACC_OPCIONALES)[number];

export type PartidoCondicional = {
  partido: string;
  carpeta: string;
  jornada: number | null;
  fecha: string;
  rival: string;
  rivalId: string | null;
  campo: string | null;
  goles: { nuestros: number | null; suyos: number | null };
  hecho: string;
  version: number;
  fuentes: Record<string, string>;
  /**
   * De dónde salen balón en juego, posesiones y ABP (07/12/2026): «hudl» (lo normal)
   * u «opta» mientras Hudl no tenga el partido (se rehace solo cuando llega).
   * Sin el campo (partidos de antes), «hudl».
   */
  momentosDe?: "opta" | "hudl";
  relojes: { gpsOpta: RelojGpsOpta[]; optaHudl: Record<string, { s: number; cuadran: number; n: number; alAzar?: number }>; pruebas?: PruebasReloj };
  /** Controles fuera del ajuste (03/12/2026, auditoría). */
  controles?: Controles;
  acciones?: AccionesPartido;
  /* 29/12/2026: vhsr (24) y sprint28 (28), desde la versión 2 del motor. */
  reglas: { bandas: number[]; hsr: number; vhsr?: number; sprint: number; sprint28?: number; acc: number; dec: number; transicion: number; sprintMinS: number; accMinS: number; potenciaAlta?: number };
  momentos: Record<ClaveMomento, string>;
  /** linea: [parte, minuto, segundos con balón, sin balón, parado]. */
  equipo: {
    enJuegoMin: number;
    sinDuenoPct: number;
    robosEnJuego: number;
    perdidasEnJuego: number;
    linea: [number, number, number, number, number][];
    cambios?: { parte: number; minuto: number; sale: string; entra: string }[];
    /** Minutos de cada fase en el reloj del partido. */
    fases?: Partial<Record<ClaveMomento, number>>;
  };
  jugadores: JugadorCondicional[];
};

export type ResumenPartido = {
  mMin: number | null;
  hsrMin: number | null;
  hmldMin: number | null;
  conMin: number | null;
  sinMin: number | null;
  transDefHmld: number | null;
  jugadores?: Record<string, { min: number; m: number; mMin: number; hsr: number; hmld?: number; sprints: number; vmax: number; nombre?: string; acc?: AccTemporada }>;
};
export type FilaIndice = { partido: string; jornada: number | null; fecha: string; rival: string; rivalId: string | null; campo: string | null; goles: { nuestros: number | null; suyos: number | null }; jugadores: number; hecho: string; resumen?: ResumenPartido; carpeta?: string; /** 07/12/2026: «opta» mientras Hudl no tenga el partido. */ momentos?: "opta" | "hudl"; /** 16/12/2026: el resumen para comparar partidos (lib/condicional-partidos.ts). */ comparativa?: import("./condicional-partidos").ResumenComparativa };
export type IndiceCondicional = { partidos: FilaIndice[] };

export const HX = 16;
export const HY = 10;

/** Los que cuentan para comparar: GPS fiable, de campo (sin porteros). */
export const deCampo = (j: JugadorCondicional) => j.jugo && j.fiable && j.momentos && j.puesto !== "Goalkeeper";
export const esPortero = (j: JugadorCondicional) => j.puesto === "Goalkeeper";

/** La media del equipo en un momento: metros totales entre minutos totales (no la media de medias). */
export function mediaEquipo(jugadores: JugadorCondicional[], clave: ClaveMomento) {
  let m = 0;
  let s = 0;
  let hsr = 0;
  let hmld = 0;
  let expl = 0;
  let sprints = 0;
  let acc = 0;
  let dec = 0;
  for (const j of jugadores.filter(deCampo)) {
    const x = j.momentos![clave];
    m += x.m;
    s += x.min;
    hsr += x.hsr;
    hmld += x.hmld ?? 0;
    expl += x.expl ?? 0;
    sprints += x.sprints;
    acc += x.acc;
    dec += x.dec;
  }
  return {
    min: s,
    mMin: s ? m / s : 0,
    hsrMin: s ? hsr / s : 0,
    hmldMin: s ? hmld / s : 0,
    explMin: s ? expl / s : 0,
    /* Esfuerzos por cada 10 minutos en ese momento: compara momentos que duran distinto. */
    sprints10: s ? (sprints / s) * 10 : 0,
    acc10: s ? (acc / s) * 10 : 0,
    dec10: s ? (dec / s) * 10 : 0,
  };
}

/** Puesto (1 = el que más) de un jugador en una métrica entre los de campo fiables. */
/* Sólo entre los que jugaron 45′ o más (auditoría, 03/12/2026): un suplente de 8′ no puede ser «1.º» por minuto. Puesto 0 = sin puesto. */
export const MIN_RANKING = 45;
export function puestoEn(jugadores: JugadorCondicional[], id: string, valor: (j: JugadorCondicional) => number) {
  const lista = jugadores.filter((j) => deCampo(j) && j.momentos!.total.min >= MIN_RANKING).map((j) => ({ id: j.playerId, v: valor(j) })).sort((a, b) => b.v - a.v);
  return { puesto: lista.findIndex((x) => x.id === id) + 1, de: lista.length };
}

/**
 * Los compensatorios (05/12/2026): jugadores de campo con GPS fiable y menos de 45′,
 * con el HSR (m) que les falta frente a la mediana de los de su línea que jugaron
 * 60′ o más (si no hay de su línea, la de todos). Primero, al que más le falta.
 */
export function compensatorios(jugadores: JugadorCondicional[]) {
  const campo = jugadores.filter(deCampo);
  const largos = campo.filter((j) => j.momentos!.total.min >= 60);
  const ref = (j: JugadorCondicional) => mediana(largos.filter((x) => x.puesto === j.puesto).map((x) => x.momentos!.total.hsr)) ?? mediana(largos.map((x) => x.momentos!.total.hsr));
  return campo
    .filter((j) => j.momentos!.total.min < 45)
    .map((j) => {
      const r = ref(j);
      return { j, ref: r, falta: r == null ? null : Math.max(0, r - j.momentos!.total.hsr) };
    })
    .sort((a, b) => (b.falta ?? -1) - (a.falta ?? -1));
}

/** La mediana de verdad (con un número par, la media de los dos del centro). */
export function mediana(xs: number[]) {
  const v = [...xs].sort((a, b) => a - b);
  if (!v.length) return null;
  const h = Math.floor(v.length / 2);
  return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2;
}

export const PUESTO_ES: Record<string, string> = { Goalkeeper: "Portero", Defender: "Defensa", Midfielder: "Centrocampista", Attacker: "Delantero" };

export const fmt = (n: number | null | undefined, dec = 0) =>
  n == null || !Number.isFinite(n) ? "—" : n.toLocaleString("es-ES", { minimumFractionDigits: dec, maximumFractionDigits: dec });

/* Por debajo de esto, un «por minuto» es ruido: 5′ (auditoría de datos y de fútbol, 03/12/2026; antes 2′). */
export const MIN_MUESTRA = 5;
export const MIN_MUESTRA_JUGADA = 1;
/*
| UNA SOLA REGLA DE MUESTRA PARA TODA EL ÁREA (05/12/2026, expertos: Reacción usaba
| 8′, Firma y Método 5′): menos de MIN_MUESTRA, no se calcula; de MIN_MUESTRA a
| MIN_TENDENCIA, se calcula pero es tendencia; desde MIN_TENDENCIA, sin marca.
*/
export const MIN_TENDENCIA = 8;
export const REGLA_MUESTRA = `menos de ${MIN_MUESTRA}′: no se calcula; de ${MIN_MUESTRA}′ a ${MIN_TENDENCIA}′: tendencia`;

/**
 * La posición en el eje del tiempo del partido: la 2.ª parte empieza donde acaba
 * la 1.ª (con su descuento), sin solaparse.
 */
export function ejeMinutos(linea: [number, number, ...number[]][]) {
  const fin1 = Math.max(44, ...linea.filter((x) => x[0] === 1).map((x) => x[1]));
  const fin2 = Math.max(90, ...linea.filter((x) => x[0] === 2).map((x) => x[1]));
  const total = fin1 + 1 + (fin2 - 45 + 1) + 1;
  const pos = (parte: number, mi: number) => (parte === 1 ? mi : fin1 + 2 + (mi - 45));
  return { pos, total, inicio2: fin1 + 1.5, fin1 };
}

export const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : 0);

/** Nombre corto para gráficos: el apellido (o el nombre si es uno). */
export const corto = (n: string) => {
  const p = n.split(" ");
  return p.length > 1 ? p.slice(1).join(" ") : n;
};

/**
 * Nombres cortos sin repetir (03/12/2026): con dos «Martínez» (Joan y Sergio)
 * los dos llevan la inicial delante («J. Martínez», «S. Martínez»).
 */
export function nombresCortos(nombres: string[]) {
  const veces = new Map<string, number>();
  for (const n of nombres) veces.set(corto(n), (veces.get(corto(n)) ?? 0) + 1);
  return new Map(nombres.map((n) => [n, (veces.get(corto(n)) ?? 0) > 1 && n.includes(" ") ? `${n.charAt(0)}. ${corto(n)}` : corto(n)]));
}

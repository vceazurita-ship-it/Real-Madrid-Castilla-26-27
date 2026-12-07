/**
 * POSESIÓN Y SECUENCIAS DE PASE POR ZONA (07/12/2026).
 *
 * El analista: «poder ver la posesión y las secuencias de pase de un equipo
 * según el lugar donde estén jugando, y poder seleccionar de qué partidos».
 *
 * Con el evento a evento de Opta de cada partido (`opta:directo:<partido>`,
 * leído con `partidoDe` de lib/sala/modelo.ts: x, y de 0 a 100 hacia la
 * portería rival del que actúa, y < 33,3 su banda derecha).
 *
 * POSESIÓN (cadena de un equipo), como las «sequences» de Opta: una tira de
 * acciones con balón del mismo equipo que se corta con
 *   - una acción con balón del rival (pase, conducción, regate, recuperación,
 *     intercepción, entrada ganada, blocaje del portero…): PÉRDIDA;
 *   - un despeje, un pase bloqueado, una parada o un puñetazo del rival: se
 *     decide con lo que viene después (si el rival saca de banda o de puerta,
 *     FUERA; si sacamos nosotros, BALÓN PARADO A FAVOR; si el rival juega,
 *     PÉRDIDA; si la volvemos a coger en juego, DESPEJE O RECHACE);
 *   - un remate: REMATE (la cadena acaba en él; el rechace es otra);
 *   - una falta: FALTA A FAVOR (o pérdida, si la comete el que lleva el balón);
 *   - un saque (banda, puerta, córner, falta, saque de centro): según quién
 *     saca, FUERA (saca el rival) o BALÓN PARADO A FAVOR (sacamos nosotros);
 *   - el final de la parte.
 * Lo que no cambia el balón de dueño no corta (duelos aéreos, disputas,
 * entradas fallidas, el marcador de la falta y del córner que Opta da a los
 * dos equipos).
 *
 * PASES de una posesión = sus pases buenos (sin los de fuera de juego).
 * DURACIÓN = segundos de su primera a su última acción.
 * Llega al ÚLTIMO TERCIO (x ≥ 66,7) o al ÁREA si alguna acción, o el final de
 * un pase bueno, está ahí. Zona de INICIO = la de su primera acción; de FIN =
 * la de la última (si es un pase bueno, donde acaba).
 *
 * TIEMPO CON BALÓN POR ZONA (la posesión por zona): dentro de cada posesión,
 * el tiempo entre una acción y la siguiente (tope 12 s) se reparte a medias
 * entre la zona de las dos. % de posesión en una zona = tiempo del equipo con
 * el balón en esa zona / (el suyo + el del rival en esa misma zona del campo).
 * Las del rival se giran (100 − x, 100 − y) para verlas desde el equipo.
 *
 * Zonas: 6 franjas a lo largo (de su portería a la rival) × 3 carriles
 * (derecha, centro, izquierda del que ataca). Índice = franja × 3 + carril.
 *
 * Sin imports de valor (sólo tipos): lo usan la pantalla y el script de la
 * media de la categoría (scripts/opta-huella.mjs, con Node y su lectura de .ts).
 * Cuentas puras, sin React.
 */

import type { Ev, Lado, Partido } from "@/lib/sala/modelo";

export const FRANJAS = 6;
export const CARRILES = 3;
export const N_ZONAS = FRANJAS * CARRILES;

export const NOMBRE_FRANJA = ["Área propia", "Salida", "Medio propio", "Medio rival", "Tres cuartos", "Área rival"] as const;
export const NOMBRE_CARRIL = ["derecha", "centro", "izquierda"] as const;
/** Tercios del campo (para los flujos y los desenlaces): franjas 0-1, 2-3, 4-5. */
export const NOMBRE_TERCIO = ["Tercio propio", "Tercio medio", "Último tercio"] as const;

const acota = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const franjaDe = (x: number) => acota(Math.floor((x / 100) * FRANJAS), 0, FRANJAS - 1);
export const carrilDe = (y: number) => acota(Math.floor((y / 100) * CARRILES), 0, CARRILES - 1);
export const zonaDe = (x: number, y: number) => franjaDe(x) * CARRILES + carrilDe(y);
/** La misma zona del campo vista desde el otro equipo. */
export const zonaEspejo = (z: number) => (FRANJAS - 1 - Math.floor(z / CARRILES)) * CARRILES + (CARRILES - 1 - (z % CARRILES));
export const tercioDeZona = (z: number) => Math.floor(Math.floor(z / CARRILES) / 2);
export const nombreZona = (z: number) => `${NOMBRE_FRANJA[Math.floor(z / CARRILES)]} · ${NOMBRE_CARRIL[z % CARRILES]}`;
/** «medio rival por la izquierda», «salida por dentro»: para las frases. */
export const zonaEnTexto = (z: number) => {
  const c = z % CARRILES;
  return `${NOMBRE_FRANJA[Math.floor(z / CARRILES)].toLowerCase()} ${c === 1 ? "por dentro" : `por la ${NOMBRE_CARRIL[c]}`}`;
};

const TIROS = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);
/** Acciones que dicen que el equipo tiene (o acaba de tener) el balón. */
const CON_BALON = new Set(["Pass", "OffsidePass", "BallTouch", "TakeOn", "GoodSkill", "Dispossessed", "BallRecovery", "Interception", "Pickup", "Claim", "Smother", "Goal", "AttemptSaved", "Miss", "Post"]);
/** Toques del rival que cortan la posesión sin quedarse el balón. */
const CORTA = new Set(["Clearance", "BlockedPass", "Save", "Punch", "Sweeper"]);
const TOPE_S = 12;

const esCornerPase = (e: Ev) => e.tipo === "Pass" && e.x >= 98.5 && (e.y <= 1.5 || e.y >= 98.5);
const esSaqueCentro = (e: Ev) => e.tipo === "Pass" && Math.abs(e.x - 50) <= 0.6 && Math.abs(e.y - 50) <= 0.6;
const enArea = (x: number, y: number) => x >= 83 && y >= 21 && y <= 79;

/** ¿Es una acción con balón de su equipo? (Una entrada sólo si la gana.) */
const conBalon = (e: Ev) => CON_BALON.has(e.tipo) || (e.tipo === "Tackle" && e.ok);

export type Inicio = "juego" | "banda" | "puerta" | "falta" | "corner" | "centro";
export type Desenlace = "remate" | "falta" | "aFavor" | "perdida" | "fuera" | "rechace" | "fin";
export const DESENLACES: Desenlace[] = ["remate", "falta", "aFavor", "rechace", "fuera", "perdida", "fin"];
export const NOMBRE_DESENLACE: Record<Desenlace, string> = {
  remate: "Remate",
  falta: "Falta a favor",
  aFavor: "Córner o banda a favor",
  rechace: "Despeje o rechace",
  fuera: "Fuera (saca el rival)",
  perdida: "Pérdida",
  fin: "Final de la parte",
};
export const NOMBRE_INICIO: Record<Inicio, string> = {
  juego: "Robo o balón suelto",
  banda: "Saque de banda",
  puerta: "Saque de puerta",
  falta: "Falta",
  corner: "Córner",
  centro: "Saque de centro",
};

/** Una posesión, en pequeño (lo que se guarda y se suma). */
export type Posesion = {
  /** Zona de inicio y de fin (0-17). */
  zi: number;
  zf: number;
  pases: number;
  /** Segundos de la primera a la última acción. */
  seg: number;
  tercio: boolean;
  area: boolean;
  remate: boolean;
  xg: number;
  inicio: Inicio;
  fin: Desenlace;
};

/** Lo de un equipo en un partido. */
export type ResumenEquipo = {
  partido: string;
  /** Segundos con el balón en cada zona (del equipo y del rival, en el marco del equipo). */
  tiempo: number[];
  tiempoRival: number[];
  posesiones: Posesion[];
};

type Cadena = { lado: Lado; parte: number; evs: Ev[]; inicio: Inicio; cortada: boolean };

const ceros = () => new Array<number>(N_ZONAS).fill(0);

/** Las posesiones de los dos equipos de un partido, y el tiempo con balón por zona. */
export function posesionesDe(p: Partido): Record<Lado, ResumenEquipo> {
  const out: Record<Lado, ResumenEquipo> = {
    L: { partido: p.id, tiempo: ceros(), tiempoRival: ceros(), posesiones: [] },
    V: { partido: p.id, tiempo: ceros(), tiempoRival: ceros(), posesiones: [] },
  };
  const otro = (l: Lado): Lado => (l === "L" ? "V" : "L");

  const cierra = (c: Cadena, fin: Desenlace) => {
    const evs = c.evs;
    if (!evs.length) return;
    const yo = out[c.lado];
    const el = out[otro(c.lado)];
    for (let i = 0; i + 1 < evs.length; i++) {
      const a = evs[i], b = evs[i + 1];
      const dt = Math.min(TOPE_S, Math.max(0, (b.min - a.min) * 60)) / 2;
      const za = zonaDe(a.x, a.y), zb = zonaDe(b.x, b.y);
      yo.tiempo[za] += dt;
      yo.tiempo[zb] += dt;
      el.tiempoRival[zonaEspejo(za)] += dt;
      el.tiempoRival[zonaEspejo(zb)] += dt;
    }
    const primera = evs[0], ultima = evs[evs.length - 1];
    let pases = 0, tercio = false, area = false, remate = false, xg = 0;
    for (const e of evs) {
      if (e.tipo === "Pass" && e.ok) pases++;
      if (e.x >= 66.7) tercio = true;
      if (enArea(e.x, e.y)) area = true;
      if (e.tipo === "Pass" && e.ok && e.fx != null && e.fy != null) {
        if (e.fx >= 66.7) tercio = true;
        if (enArea(e.fx, e.fy)) area = true;
      }
      if (TIROS.has(e.tipo)) {
        remate = true;
        xg += e.xgSuma;
      }
    }
    const finUltima = ultima.tipo === "Pass" && ultima.ok && ultima.fx != null && ultima.fy != null ? zonaDe(ultima.fx, ultima.fy) : zonaDe(ultima.x, ultima.y);
    yo.posesiones.push({
      zi: zonaDe(primera.x, primera.y),
      zf: finUltima,
      pases,
      seg: Math.max(0, Math.round((ultima.min - primera.min) * 60)),
      tercio,
      area,
      remate,
      xg: Math.round(xg * 1000) / 1000,
      inicio: c.inicio,
      fin: remate ? "remate" : fin,
    });
  };

  let cad: Cadena | null = null;
  /** El equipo al que le han pitado una falta a favor (su siguiente pase es el saque). */
  let faltaPara: Lado | null = null;

  for (const e of p.eventos) {
    if (cad && e.parte !== cad.parte) {
      cierra(cad, "fin");
      cad = null;
      faltaPara = null;
    }
    /* La falta: Opta da un «FreeKick» a cada equipo; el que la recibe, con ok. */
    if (e.tipo === "FreeKick") {
      if (!e.ok) continue;
      if (cad) cierra(cad, cad.lado === e.lado ? "falta" : "perdida");
      cad = null;
      faltaPara = e.lado;
      continue;
    }
    /* El córner: el «Corner» del que ataca (x ≥ 50) dice quién lo saca. */
    if (e.tipo === "Corner") {
      if (e.x < 50) continue;
      if (cad) cierra(cad, cad.lado === e.lado ? "aFavor" : "fuera");
      cad = null;
      continue;
    }
    if (CORTA.has(e.tipo)) {
      if (cad && cad.lado !== e.lado) cad.cortada = true;
      continue;
    }
    if (!conBalon(e)) continue;

    const saque: Inicio | null =
      e.saque === "banda" ? "banda" : e.saque === "puerta" ? "puerta" : esCornerPase(e) ? "corner" : e.tipo === "Pass" && faltaPara === e.lado ? "falta" : esSaqueCentro(e) ? "centro" : null;
    faltaPara = null;

    if (saque) {
      if (cad) cierra(cad, cad.lado === e.lado ? "aFavor" : "fuera");
      cad = { lado: e.lado, parte: e.parte, evs: [e], inicio: saque, cortada: false };
    } else if (cad && cad.lado === e.lado && !cad.cortada) {
      cad.evs.push(e);
    } else {
      if (cad) cierra(cad, cad.lado === e.lado ? "rechace" : "perdida");
      cad = { lado: e.lado, parte: e.parte, evs: [e], inicio: "juego", cortada: false };
    }
    /* El remate acaba la posesión. */
    if (TIROS.has(e.tipo) && cad) {
      cierra(cad, "remate");
      cad = null;
    }
  }
  if (cad) cierra(cad, "fin");
  return out;
}

/* ------------------------------------------------------------------ */
/*  SUMAR PARTIDOS                                                     */
/* ------------------------------------------------------------------ */

export type Longitud = "0" | "1-2" | "3-5" | "6-9" | "10+";
export const LONGITUDES: Longitud[] = ["0", "1-2", "3-5", "6-9", "10+"];
export const NOMBRE_LONGITUD: Record<Longitud, string> = { "0": "Sin pase", "1-2": "1-2 pases", "3-5": "3-5 pases", "6-9": "6-9 pases", "10+": "10 o más" };
export const longitudDe = (pases: number): Longitud => (pases <= 0 ? "0" : pases <= 2 ? "1-2" : pases <= 5 ? "3-5" : pases <= 9 ? "6-9" : "10+");

/** Mínimo de segundos (de los dos equipos) para hablar de la posesión de una zona. */
export const MIN_SEG_ZONA = 90;
/** Mínimo de posesiones para dar un porcentaje (de una zona de inicio, de una longitud…). */
export const MIN_POSESIONES = 12;

export type Grupo = { n: number; tercio: number; area: number; remate: number; xg: number; pases: number; seg: number };
const grupo = (): Grupo => ({ n: 0, tercio: 0, area: 0, remate: 0, xg: 0, pases: 0, seg: 0 });
const mete = (g: Grupo, q: Posesion) => {
  g.n++;
  if (q.tercio) g.tercio++;
  if (q.area) g.area++;
  if (q.remate) g.remate++;
  g.xg += q.xg;
  g.pases += q.pases;
  g.seg += q.seg;
};

export type Agregado = {
  partidos: number;
  tiempo: number[];
  tiempoRival: number[];
  /** % de posesión por zona (0-1), null sin muestra. */
  cuota: (number | null)[];
  /** % del tiempo con balón del partido (de los dos equipos). */
  cuotaTotal: number | null;
  /** Reparto de su tiempo con balón por zona (suma 1). */
  reparto: number[];
  todas: Grupo;
  longitudes: Record<Longitud, Grupo>;
  /** Por zona de inicio. */
  porInicio: Grupo[];
  /** Por zona de fin. */
  porFin: number[];
  /** Por tercio de inicio, cuántas acaban de cada manera. */
  desenlaces: Record<Desenlace, number>[];
  desenlacesTotal: Record<Desenlace, number>;
  /** De tercio-carril (3 × 3, índice tercio × 3 + carril) de inicio a tercio-carril de fin. */
  flujos: number[][];
  inicios: Record<Inicio, Grupo>;
};

const zona9 = (z: number) => tercioDeZona(z) * 3 + (z % CARRILES);
const desenlacesVacios = () => Object.fromEntries(DESENLACES.map((d) => [d, 0])) as Record<Desenlace, number>;

export function agrega(resumenes: ResumenEquipo[]): Agregado {
  const tiempo = ceros(), tiempoRival = ceros();
  const longitudes = Object.fromEntries(LONGITUDES.map((l) => [l, grupo()])) as Record<Longitud, Grupo>;
  const porInicio = Array.from({ length: N_ZONAS }, grupo);
  const porFin = ceros();
  const desenlaces = [desenlacesVacios(), desenlacesVacios(), desenlacesVacios()];
  const desenlacesTotal = desenlacesVacios();
  const flujos = Array.from({ length: 9 }, () => new Array<number>(9).fill(0));
  const inicios = Object.fromEntries((Object.keys(NOMBRE_INICIO) as Inicio[]).map((k) => [k, grupo()])) as Record<Inicio, Grupo>;
  const todas = grupo();
  for (const r of resumenes) {
    for (let z = 0; z < N_ZONAS; z++) {
      tiempo[z] += r.tiempo[z];
      tiempoRival[z] += r.tiempoRival[z];
    }
    for (const q of r.posesiones) {
      mete(todas, q);
      mete(longitudes[longitudDe(q.pases)], q);
      mete(porInicio[q.zi], q);
      mete(inicios[q.inicio], q);
      porFin[q.zf]++;
      desenlaces[tercioDeZona(q.zi)][q.fin]++;
      desenlacesTotal[q.fin]++;
      flujos[zona9(q.zi)][zona9(q.zf)]++;
    }
  }
  const cuota = tiempo.map((t, z) => (t + tiempoRival[z] >= MIN_SEG_ZONA ? t / (t + tiempoRival[z]) : null));
  const suma = tiempo.reduce((a, b) => a + b, 0);
  const sumaRival = tiempoRival.reduce((a, b) => a + b, 0);
  return {
    partidos: resumenes.length,
    tiempo,
    tiempoRival,
    cuota,
    cuotaTotal: suma + sumaRival > 0 ? suma / (suma + sumaRival) : null,
    reparto: tiempo.map((t) => (suma ? t / suma : 0)),
    todas,
    longitudes,
    porInicio,
    porFin,
    desenlaces,
    desenlacesTotal,
    flujos,
    inicios,
  };
}

/* ------------------------------------------------------------------ */
/*  LA MEDIA DE LA CATEGORÍA (opta:posesion-liga)                      */
/* ------------------------------------------------------------------ */

export const DOC_POSESION_LIGA = "opta:posesion-liga";

/** Lo que se compara de las secuencias. */
export type CifrasSecuencias = {
  porPartido: number;
  pases: number;
  seg: number;
  /** 0-1 */
  tercio: number;
  area: number;
  remate: number;
  /** Reparto por longitud (0-1). */
  longitudes: Record<Longitud, number>;
};

export function cifrasSecuencias(a: Agregado): CifrasSecuencias | null {
  const n = a.todas.n;
  if (!n || !a.partidos) return null;
  return {
    porPartido: n / a.partidos,
    pases: a.todas.pases / n,
    seg: a.todas.seg / n,
    tercio: a.todas.tercio / n,
    area: a.todas.area / n,
    remate: a.todas.remate / n,
    longitudes: Object.fromEntries(LONGITUDES.map((l) => [l, a.longitudes[l].n / n])) as Record<Longitud, number>,
  };
}

export type EquipoLiga = {
  teamId: string;
  nombre: string;
  partidos: number;
  cuota: (number | null)[];
  cuotaTotal: number | null;
  secuencias: CifrasSecuencias | null;
};

export type DocPosesionLiga = {
  actualizado: string;
  partidos: number;
  /** Equipos con 3 partidos o más. */
  equipos: EquipoLiga[];
  media: {
    cuota: (number | null)[];
    cuotaTotal: number | null;
    secuencias: CifrasSecuencias | null;
    equipos: number;
    /**
     * 07/12/2026 (jueces, 2.ª ronda): la media de la categoría ZONA A ZONA de
     * las secuencias, para dar la diferencia en «Según dónde empiezan» (qué
     * parte llega al último tercio y qué parte acaba en remate de las que
     * empiezan en cada zona, con 12 posesiones o más) y en «De dónde a dónde
     * van» (posesiones por partido de cada zona 3 × 3 a cada otra). Opcional:
     * los documentos de antes no lo traen y la pantalla no lo nombra.
     */
    porZona?: { tercio: (number | null)[]; remate: (number | null)[]; flujos: number[][] };
  };
};

const redondea = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d;
const mediaDe = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** De lo sumado por equipo, el documento con la media de la categoría (media de los equipos, cada uno pesa igual). */
export function docPosesionLiga(porEquipo: { teamId: string; nombre: string; resumenes: ResumenEquipo[] }[], partidos: number, actualizado: string): DocPosesionLiga {
  /* Lo de zona a zona de cada equipo (sólo para la media: no va por equipo en el documento). */
  const zonales: { tercio: (number | null)[]; remate: (number | null)[]; flujos: number[][] }[] = [];
  const equipos: EquipoLiga[] = porEquipo
    .filter((e) => e.resumenes.length >= 3)
    .map((e) => {
      const a = agrega(e.resumenes);
      zonales.push({
        tercio: a.porInicio.map((g) => (g.n >= MIN_POSESIONES ? g.tercio / g.n : null)),
        remate: a.porInicio.map((g) => (g.n >= MIN_POSESIONES ? g.remate / g.n : null)),
        flujos: a.flujos.map((fila) => fila.map((n) => (a.partidos ? n / a.partidos : 0))),
      });
      const s = cifrasSecuencias(a);
      return {
        teamId: e.teamId,
        nombre: e.nombre,
        partidos: a.partidos,
        cuota: a.cuota.map((v) => (v == null ? null : redondea(v))),
        cuotaTotal: a.cuotaTotal == null ? null : redondea(a.cuotaTotal),
        secuencias: s && {
          porPartido: redondea(s.porPartido, 2),
          pases: redondea(s.pases, 3),
          seg: redondea(s.seg, 2),
          tercio: redondea(s.tercio),
          area: redondea(s.area),
          remate: redondea(s.remate),
          longitudes: Object.fromEntries(LONGITUDES.map((l) => [l, redondea(s.longitudes[l])])) as Record<Longitud, number>,
        },
      };
    });
  const cuota = Array.from({ length: N_ZONAS }, (_, z) => {
    const m = mediaDe(equipos.map((e) => e.cuota[z]).filter((v): v is number => v != null));
    return m == null ? null : redondea(m);
  });
  const conSec = equipos.map((e) => e.secuencias).filter((s): s is CifrasSecuencias => s != null);
  const med = (f: (s: CifrasSecuencias) => number) => redondea(mediaDe(conSec.map(f)) ?? 0);
  const total = mediaDe(equipos.map((e) => e.cuotaTotal).filter((v): v is number => v != null));
  const mediaZona = (k: "tercio" | "remate") =>
    Array.from({ length: N_ZONAS }, (_, z) => {
      const m = mediaDe(zonales.map((x) => x[k][z]).filter((v): v is number => v != null));
      return m == null ? null : redondea(m);
    });
  const porZona = zonales.length
    ? {
        tercio: mediaZona("tercio"),
        remate: mediaZona("remate"),
        flujos: Array.from({ length: 9 }, (_, i) => Array.from({ length: 9 }, (_, j) => redondea(mediaDe(zonales.map((x) => x.flujos[i][j])) ?? 0, 3))),
      }
    : undefined;
  return {
    actualizado,
    partidos,
    equipos,
    media: {
      cuota,
      cuotaTotal: total == null ? null : redondea(total),
      secuencias: conSec.length
        ? {
            porPartido: med((s) => s.porPartido),
            pases: med((s) => s.pases),
            seg: med((s) => s.seg),
            tercio: med((s) => s.tercio),
            area: med((s) => s.area),
            remate: med((s) => s.remate),
            longitudes: Object.fromEntries(LONGITUDES.map((l) => [l, med((s) => s.longitudes[l])])) as Record<Longitud, number>,
          }
        : null,
      equipos: equipos.length,
      ...(porZona ? { porZona } : {}),
    },
  };
}

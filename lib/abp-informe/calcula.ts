/**
 * INFORME DE ABP OFENSIVO PROPIO · LAS CUENTAS (07/12/2026).
 *
 * De los documentos de Opta (`opta:abp-eventos`, `opta:remates`,
 * `opta:partidos`, `opta:castilla-eventos`) a todo lo que pinta
 * /abp-informe y su PDF. Los saques y los remates se leen SIEMPRE por
 * lib/opta-eventos.ts (`saquesDe`, `rematesDe`), que quitan la fila repetida
 * de cada evento y le ponen su equipo. Las definiciones y los umbrales,
 * medidos, en ./definiciones.ts.
 *
 * Qué se cuenta:
 * - Acción = un córner o una falta ofensiva (x ≥ 50) de un equipo. Los tiros
 *   directos de falta no vienen en abp-eventos (sólo trae pases): salen de
 *   los remates «Direct Free Kick» y cuentan como un saque más.
 * - Saque rematado: algún remate propio de su jugada (misma secuencia, ≤ 30 s;
 *   sin secuencia, ≤ 15 s). Un rechace suma su xG al mismo saque; el
 *   porcentaje cuenta saques, no remates. Penaltis fuera.
 * - Segunda jugada: remate propio entre 3 y 15 s después del saque que no es
 *   de su jugada. Sólo en el Castilla, además, el despeje rival recuperado por
 *   nosotros en campo rival en 10 s (opta:castilla-eventos).
 * - Transición del rival: su remate en los 25 s siguientes a nuestro saque
 *   (al último saque antes del remate, para no contarlo dos veces). Con
 *   opta:abp-transiciones (10/12/2026), en los partidos medidos: el rival gana
 *   el balón EN JUEGO en esos 25 s (antes de que se pare), cómo lo gana
 *   (portero, despeje o robo), hasta dónde llega y sus remates de ESA jugada.
 *
 * Cotejado el 07/12/2026: los córners y los córners con remate de cada uno de
 * los 40 equipos salen idénticos a `Corners` y `CrnrsLeadingShot` de
 * opta:equipos (Castilla: 65 y 6), y sus goles casan con `GoalSetPly`.
 *
 * Puro: sin React ni red. Lo usan la pantalla y scripts/abp-informe-medir.mjs.
 */

import { CASTILLA_OPTA, aObjetos, percentil, type TablaOpta } from "@/lib/opta";
import { nombreCanonico } from "@/lib/data-analisis/nombres";
import { accionesCastilla, enArea, esRecuperacion, ladoSaque, pistaDe, rematesDe, saquesDe, type AccionCastilla, type Remate, type Saque } from "@/lib/opta-eventos";
import {
  FILIALES,
  TIPOS,
  UMBRALES,
  ZONAS_CAIDA,
  ZONAS_REMATE,
  distanciaPorteria,
  esFaltaConOpcion,
  esFilial,
  metros,
  nombreEquipo,
  tipoCorner,
  tipoFaltaPase,
  wilson,
  zonaCaida,
  zonaRemate,
  type SalidaCorta,
  type TipoAbp,
  type ZonaCaida,
  type ZonaRemate,
} from "@/lib/abp-informe/definiciones";

/* ------------------------------------------------------------------ */
/*  TIPOS                                                              */
/* ------------------------------------------------------------------ */

export type DocsInforme = {
  abpEventos: TablaOpta | null;
  remates: TablaOpta | null;
  partidos: TablaOpta | null;
  castillaEventos?: TablaOpta | null;
  /** `opta:abp-centros`: los centros dentro de la jugada de cada saque (10/12/2026). */
  abpCentros?: TablaOpta | null;
  /** `opta:abp-transiciones`: qué hace el rival tras cada saque (10/12/2026). */
  abpTransiciones?: (TablaOpta & { partidos?: string[] }) | null;
  jugadores?: TablaOpta | null;
  castilla?: TablaOpta | null;
  castillaPartidos?: TablaOpta | null;
  /** `castilla:calendario` (BeSoccer): la jornada oficial de cada partido nuestro. */
  calendario?: { jornada?: number | null; cuando?: string | null }[];
};

export type AccionAbp = {
  id: string;
  partido: string;
  fecha: string;
  teamId: string;
  equipo: string;
  rivalId: string;
  rival: string;
  abp: "corner" | "falta";
  tipo: TipoAbp;
  parte: number;
  segundo: number;
  minuto: number;
  lanzador: string;
  x: number;
  y: number;
  /** Destino del primer pase (el tiro directo no tiene). */
  finX: number | null;
  finY: number | null;
  distancia: number | null;
  /** Inswinger / Outswinger / Short / Straight (córners). */
  rosca: string;
  lado: "derecha" | "izquierda";
  caida: ZonaCaida | null;
  /**
   * Córner o falta en corto: si la jugada acabó en centro al área o no
   * (definiciones.ts, SalidaCorta). null en lo que no es corto o sin
   * opta:abp-centros.
   */
  salida: SalidaCorta | null;
  /** El centro de esa jugada (el primero), si lo hubo. */
  centro: CentroJugada | null;
  /** Remates propios de su jugada. */
  remates: Remate[];
  /** Remates propios de la segunda jugada (3-15 s, fuera de la jugada). */
  segunda: Remate[];
  /** Remates del rival en los 25 s siguientes (con opta:abp-transiciones, los de su jugada tras ganar el balón en juego). */
  transicion: Remate[];
  /**
   * La transición del rival (10/12/2026): gana el balón en juego en los 25 s
   * siguientes. null si no lo gana o si el partido no está medido
   * (`contraMedida`).
   */
  contra: ContraRival | null;
  contraMedida: boolean;
  rematado: boolean;
  aPuerta: boolean;
  gol: boolean;
  xG: number;
  primerContacto: boolean;
};

/** Cómo gana el balón el rival tras nuestro saque: lo atrapa o para su portero, lo despeja él y gana el rechace, o nos lo roba después. */
export type OrigenContra = "portero" | "despeje" | "robo";
export const ORIGENES_CONTRA: OrigenContra[] = ["portero", "despeje", "robo"];

export type ContraRival = {
  origen: OrigenContra;
  /** Segundos desde el saque hasta que gana el balón. */
  segundos: number;
  /** Dónde lo gana y hasta dónde llega (0-100 en su sentido de ataque: 50 = medio campo). */
  desdeX: number;
  maxX: number;
  /** Llega a nuestro campo: ESTO es una transición recibida. */
  campo: boolean;
  area: boolean;
  remate: boolean;
  gol: boolean;
  xG: number;
};

export type CentroJugada = { segundo: number; lanzador: string; x: number; y: number; finX: number; finY: number; completo: boolean; enArea: boolean };

export type PartidoEquipo = {
  partido: string;
  fecha: string;
  teamId: string;
  equipo: string;
  rivalId: string;
  rival: string;
  /** 1, 2, 3… por fecha, de cada equipo. */
  orden: number;
  /** La jornada oficial (Castilla, del calendario) o el orden. */
  jornada: number;
};

/** Lo que sólo se sabe del Castilla (opta:castilla-eventos), por acción. */
export type ExtraCastilla = {
  /** El rival despejó en los 15 s siguientes. */
  despeje: boolean;
  /** Recuperamos en campo rival en los 10 s siguientes al despeje. */
  recuperada: boolean;
  /** Y de esa recuperación salió un remate nuestro (15 s). */
  conRemate: boolean;
  /** El rival llegó a nuestro campo con el balón en los 25 s siguientes. */
  rivalCruza: boolean;
};

export type Base = {
  acciones: AccionAbp[];
  partidos: PartidoEquipo[];
  equipos: { teamId: string; equipo: string; filial: boolean }[];
  extra: Map<string, ExtraCastilla>;
  hayEventosCastilla: boolean;
  /** Hay opta:abp-centros: el corto se parte en «con centro» y «sin centro». */
  hayCentros: boolean;
  /** Hay opta:abp-transiciones: la transición del rival, medida (10/12/2026). */
  hayTransiciones: boolean;
  lejanas: { teamId: string; partido: string }[];
};

/* ------------------------------------------------------------------ */
/*  BASE                                                               */
/* ------------------------------------------------------------------ */

const str = (v: unknown) => (v == null ? "" : String(v));
const dia = (f: string) => f.slice(0, 10);
const tiempo = (f: string) => Date.parse(`${dia(f)}T12:00:00`);

/** Jornada oficial del calendario: su partido a ±2 días (la regla de lib/opta-respaldo/calcula.ts). */
function jornadaDelCalendario(fecha: string, calendario: DocsInforme["calendario"]): number | null {
  const t = tiempo(fecha);
  if (!Number.isFinite(t)) return null;
  let mejor: { j: number; d: number } | null = null;
  for (const c of calendario ?? []) {
    const j = Number(c.jornada);
    const d = Math.abs(Date.parse(str(c.cuando)) - t);
    if (!Number.isFinite(j) || j <= 0 || !Number.isFinite(d) || d > UMBRALES.diasCalendario * 86_400_000) continue;
    if (!mejor || d < mejor.d) mejor = { j, d };
  }
  return mejor?.j ?? null;
}

function partidosDe(t: TablaOpta | null, calendario: DocsInforme["calendario"]): PartidoEquipo[] {
  const filas = aObjetos(t);
  const porPartido = new Map<string, { teamId: string; equipo: string; fecha: string }[]>();
  for (const f of filas) {
    const p = str(f.partido);
    const teamId = str(f.teamId);
    if (!p || !teamId) continue;
    const lista = porPartido.get(p) ?? [];
    if (!lista.some((x) => x.teamId === teamId)) lista.push({ teamId, equipo: str(f.equipo), fecha: dia(str(f.fecha)) });
    porPartido.set(p, lista);
  }
  const porEquipo = new Map<string, PartidoEquipo[]>();
  for (const [partido, lista] of porPartido) {
    for (const e of lista) {
      const otro = lista.find((x) => x.teamId !== e.teamId);
      const fila: PartidoEquipo = { partido, fecha: e.fecha, teamId: e.teamId, equipo: e.equipo, rivalId: otro?.teamId ?? "", rival: otro?.equipo ?? "", orden: 0, jornada: 0 };
      porEquipo.set(e.teamId, [...(porEquipo.get(e.teamId) ?? []), fila]);
    }
  }
  const salida: PartidoEquipo[] = [];
  for (const [teamId, lista] of porEquipo) {
    lista.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.partido.localeCompare(b.partido));
    lista.forEach((p, i) => {
      p.orden = i + 1;
      p.jornada = teamId === CASTILLA_OPTA ? (jornadaDelCalendario(p.fecha, calendario) ?? i + 1) : i + 1;
    });
    salida.push(...lista);
  }
  return salida;
}

/*
| EL NOMBRE, EL DE LA PLANTILLA (07/12/2026, segunda ronda de jueces: «Ávaro
| Leiva» salía en los vídeos de faltas). Primero las erratas de Opta (las
| mismas que corrige lib/opta-eventos.ts en castilla-eventos) y después la
| tabla de equivalencias de la plantilla (lib/data-analisis/nombres.ts:
| «Lamini Fati» → «Lamini», «Dani Meso» → «Dani Mesonero»). Va en todo: el
| lanzador, el rematador de cada remate y las tablas.
*/
const ERRATAS: Record<string, string> = { "Ávaro Leiva": "Álvaro Leiva" };
export const nombreJugador = (n: string) => (n ? nombreCanonico(ERRATAS[n] ?? n) : n);
const nombre = nombreJugador;
const conNombre = (r: Remate): Remate => (r.tirador && nombre(r.tirador) !== r.tirador ? { ...r, tirador: nombre(r.tirador) } : r);

/** El ancho del área en la y de Opta (como enArea de lib/opta-eventos.ts): lo de fuera es banda. */
const AREA_Y_MIN = 21.1;
const AREA_Y_MAX = 78.9;

const esPenalti = (r: Remate) => r.situacion === "Penalty" || r.tipo === "PenaltyGoal";

/** Remates por partido y parte, en orden de reloj. */
function indiceRemates(remates: Remate[]) {
  const m = new Map<string, Remate[]>();
  for (const r of remates) {
    if (esPenalti(r)) continue;
    const k = `${r.partido}|${r.parte}`;
    const lista = m.get(k);
    if (lista) lista.push(r);
    else m.set(k, [r]);
  }
  for (const lista of m.values()) lista.sort((a, b) => a.segundo - b.segundo);
  return m;
}

function cierra(a: Omit<AccionAbp, "rematado" | "aPuerta" | "gol" | "xG" | "primerContacto">): AccionAbp {
  return {
    ...a,
    /* Copias con el nombre de la plantilla (los remates de Opta van en caché: no se tocan). */
    remates: a.remates.map(conNombre),
    segunda: a.segunda.map(conNombre),
    rematado: a.remates.length > 0,
    aPuerta: a.remates.some((r) => r.aPuerta),
    gol: a.remates.some((r) => r.gol),
    xG: a.remates.reduce((s, r) => s + r.xG, 0),
    primerContacto: a.remates.some((r) => r.segundo - a.segundo <= UMBRALES.primerContactoSeg),
  };
}

export function preparaBase(d: DocsInforme): Base {
  const pista = pistaDe(aObjetos(d.jugadores ?? null), aObjetos(d.castilla ?? null));
  const remates = rematesDe(d.remates, pista);
  const saques = saquesDe(d.abpEventos, remates, pista);
  const partidos = partidosDe(d.partidos, d.calendario);
  const porRemates = indiceRemates(remates);

  /*
  | LOS CENTROS DE CADA JUGADA (10/12/2026): por partido y secuencia, los de
  | opta:abp-centros y los saques de la misma jugada que caen en el área (Opta
  | a veces marca el centro de después de un corto como otro saque).
  */
  const hayCentros = Boolean(d.abpCentros?.filas?.length);
  const centrosPorJugada = new Map<string, (CentroJugada & { parte: number })[]>();
  const ponCentro = (k: string, c: CentroJugada & { parte: number }) => {
    const lista = centrosPorJugada.get(k);
    if (lista) lista.push(c);
    else centrosPorJugada.set(k, [c]);
  };
  if (hayCentros) {
    /* Con la columna `centro` el documento trae TODOS los pases de la jugada; sin ella (el primero, sólo q2), todos son centros. */
    const conTodos = Boolean(d.abpCentros?.cols?.includes("centro"));
    for (const f of aObjetos(d.abpCentros ?? null)) {
      const finX = Number(f["PassEndX|EVENT"]);
      const finY = Number(f["PassEndY|EVENT"]);
      const x0 = Number(f["EventX|EVENT"]);
      const y0 = Number(f["EventY|EVENT"]);
      const alArea = Number.isFinite(finX) && Number.isFinite(finY) && enArea(finX, finY);
      /*
      | CENTRO AL ÁREA = lo que Opta marca como centro (q2) o un pase desde la
      | banda (fuera del ancho del área) que acaba dentro del área: cotejado
      | con castilla-eventos, Opta deja sin marcar muchos de esos tras un
      | corto. Un pase al área desde el centro (combinación) no es centro.
      */
      const desdeBanda = Number.isFinite(y0) && (y0 < AREA_Y_MIN || y0 > AREA_Y_MAX) && x0 >= UMBRALES.faltaOfensivaX;
      if (conTodos && !(Number(f.centro) === 1 || (desdeBanda && alArea))) continue;
      ponCentro(`${str(f.partido)}|${str(f.secuencia)}`, {
        parte: Number(f.parte) || 1,
        segundo: Number(f.segundo) || 0,
        lanzador: nombre(str(f.lanzador)),
        x: Number(f["EventX|EVENT"]) || 0,
        y: Number(f["EventY|EVENT"]) || 0,
        finX,
        finY,
        completo: str(f["PsCompleted|EVENT"]) === "Yes",
        enArea: alArea,
      });
    }
    for (const s of saques as Saque[]) {
      if (s.abp === "banda" || s.secuencia == null || !enArea(s.finX, s.finY)) continue;
      ponCentro(`${s.partido}|${s.secuencia}`, { parte: s.parte, segundo: s.segundo, lanzador: nombre(s.lanzador), x: s.x, y: s.y, finX: s.finX, finY: s.finY, completo: s.completo, enArea: true });
    }
    for (const lista of centrosPorJugada.values()) lista.sort((a, b) => a.parte - b.parte || a.segundo - b.segundo);
  }
  /** El primer centro de la jugada de un saque en corto, sin contar el propio saque. */
  const centroDe = (s: Saque): CentroJugada | null => {
    if (s.secuencia == null) return null;
    const c = (centrosPorJugada.get(`${s.partido}|${s.secuencia}`) ?? []).find(
      (x) => x.parte === s.parte && x.segundo >= s.segundo && x.segundo - s.segundo <= UMBRALES.rematePropioSeg && !(x.segundo === s.segundo && Math.abs(x.x - s.x) < 1 && Math.abs(x.y - s.y) < 1),
    );
    if (!c) return null;
    const { parte: _p, ...resto } = c;
    void _p;
    return resto;
  };

  const usados = new Set<Remate>();
  /* Las faltas de campo rival que no tienen opción de gol (para decir cuántas quedan fuera). */
  const lejanas: { teamId: string; partido: string }[] = [];
  const crudas: Omit<AccionAbp, "rematado" | "aPuerta" | "gol" | "xG" | "primerContacto">[] = [];

  const deSuJugada = (s: { partido: string; parte: number; segundo: number; teamId: string; secuencia: number | null }, propios: Remate[]) => {
    if (s.secuencia == null) {
      return (porRemates.get(`${s.partido}|${s.parte}`) ?? []).filter((r) => r.teamId === s.teamId && r.segundo >= s.segundo && r.segundo - s.segundo <= UMBRALES.sinSecuenciaSeg);
    }
    return propios.filter((r) => !esPenalti(r) && r.segundo >= s.segundo && r.segundo - s.segundo <= UMBRALES.rematePropioSeg);
  };

  /* Córners y faltas ofensivas con pase. */
  for (const s of saques as Saque[]) {
    if (s.abp === "banda") continue;
    if (s.abp === "falta" && s.x < UMBRALES.faltaOfensivaX) continue;
    const tipo: TipoAbp = s.abp === "corner" ? tipoCorner(s) : tipoFaltaPase(s);
    const esCorto = tipo === "corto" || tipo === "faltaCorta";
    const centro = esCorto && hayCentros ? centroDe(s) : null;
    const suyos = deSuJugada(s, s.remates).filter((r) => !usados.has(r));
    suyos.forEach((r) => usados.add(r));
    /* Falta con opción de gol (07/12/2026): las de lejos que sólo reanudan no son ABP (sus remates quedan fuera de todo). */
    if (s.abp === "falta" && !esFaltaConOpcion(tipo, s.x, s.y)) {
      lejanas.push({ teamId: s.teamId, partido: s.partido });
      continue;
    }
    crudas.push({
      id: `${s.partido}|${s.parte}|${s.segundo}|${s.abp}|${s.lanzador}|${s.x}|${s.y}`,
      partido: s.partido,
      fecha: dia(s.fecha),
      teamId: s.teamId,
      equipo: s.equipo,
      rivalId: s.rivalId,
      rival: s.rival,
      abp: s.abp,
      tipo,
      parte: s.parte,
      segundo: s.segundo,
      minuto: s.minuto,
      lanzador: nombre(s.lanzador),
      x: s.x,
      y: s.y,
      finX: s.finX,
      finY: s.finY,
      distancia: metros(s.x, s.y, s.finX, s.finY),
      rosca: s.rosca,
      lado: ladoSaque(s),
      caida: s.abp === "corner" ? zonaCaida(s.finX, s.finY, s.y, tipo === "corto") : null,
      salida: esCorto && hayCentros ? (centro ? "centro" : "sinCentro") : null,
      centro,
      remates: suyos,
      segunda: [],
      transicion: [],
      contra: null,
      contraMedida: false,
    });
  }

  /* Tiros directos de falta: el remate es el saque (y su rechace, de su jugada). */
  for (const r of remates) {
    if (r.situacion !== "Direct Free Kick" || usados.has(r) || r.x < UMBRALES.faltaOfensivaX) continue;
    const mismos = (porRemates.get(`${r.partido}|${r.parte}`) ?? []).filter(
      (o) => o.teamId === r.teamId && !usados.has(o) && o.segundo >= r.segundo && o.segundo - r.segundo <= UMBRALES.rematePropioSeg && (o === r || (r.secuencia != null && o.secuencia === r.secuencia)),
    );
    mismos.forEach((o) => usados.add(o));
    crudas.push({
      id: `${r.partido}|${r.parte}|${r.segundo}|tiro|${r.tirador}|${r.x}|${r.y}`,
      partido: r.partido,
      fecha: dia(r.fecha),
      teamId: r.teamId,
      equipo: r.equipo,
      rivalId: r.rivalId,
      rival: r.rival,
      abp: "falta",
      tipo: "faltaTiro",
      parte: r.parte,
      segundo: r.segundo,
      minuto: r.minuto,
      lanzador: nombre(r.tirador),
      x: r.x,
      y: r.y,
      finX: null,
      finY: null,
      distancia: metros(r.x, r.y, 100, 50),
      rosca: "",
      lado: r.y < 50 ? "derecha" : "izquierda",
      caida: null,
      salida: null,
      centro: null,
      remates: mismos,
      segunda: [],
      transicion: [],
      contra: null,
      contraMedida: false,
    });
  }

  /* Por partido y parte, en orden: la segunda jugada y la transición van al último saque anterior. */
  const porParte = new Map<string, typeof crudas>();
  for (const a of crudas) {
    const k = `${a.partido}|${a.parte}`;
    const lista = porParte.get(k);
    if (lista) lista.push(a);
    else porParte.set(k, [a]);
  }
  for (const [k, lista] of porParte) {
    lista.sort((a, b) => a.segundo - b.segundo);
    for (const r of porRemates.get(k) ?? []) {
      if (usados.has(r)) continue;
      /* Último saque (de cualquiera de los dos) antes del remate. */
      let ultimo: (typeof crudas)[number] | null = null;
      for (const a of lista) if (a.segundo <= r.segundo) ultimo = a;
      if (!ultimo) continue;
      const dt = r.segundo - ultimo.segundo;
      if (r.teamId === ultimo.teamId) {
        if (dt > UMBRALES.primerContactoSeg && dt <= UMBRALES.segundaJugadaSeg) ultimo.segunda.push(r);
      } else if (r.teamId === ultimo.rivalId && dt > 0 && dt <= UMBRALES.transicionSeg) {
        ultimo.transicion.push(r);
      }
    }
  }

  /*
  | LA TRANSICIÓN, MEDIDA (opta:abp-transiciones, 10/12/2026). En los partidos
  | medidos manda: los remates del rival son los de SU jugada tras ganar el
  | balón en juego (un remate tras un saque de puerta ya no es transición) y se
  | sabe cómo lo ganó y hasta dónde llegó aunque no rematara.
  */
  const hayTransiciones = Boolean(d.abpTransiciones?.filas?.length);
  if (hayTransiciones) {
    const medidos = new Set((d.abpTransiciones?.partidos ?? []).map(String));
    const porSaque = new Map<string, Record<string, unknown>>();
    for (const f of aObjetos(d.abpTransiciones ?? null)) porSaque.set(`${str(f.partido)}|${Number(f.parte)}|${Number(f.segundo)}`, f);
    for (const a of crudas) {
      if (!medidos.has(a.partido)) continue;
      a.contraMedida = true;
      const f = porSaque.get(`${a.partido}|${a.parte}|${a.segundo}`);
      if (!f) {
        a.transicion = [];
        continue;
      }
      const inicio = Number(f.inicio);
      const fin = Number(f.fin);
      a.transicion = (porRemates.get(`${a.partido}|${a.parte}`) ?? []).filter((r) => r.teamId === a.rivalId && r.segundo >= inicio && r.segundo <= fin + 1);
      const origen = str(f.origen) as OrigenContra;
      const maxX = Number(f.maxX) || 0;
      a.contra = {
        origen: ORIGENES_CONTRA.includes(origen) ? origen : "robo",
        segundos: Math.max(0, inicio - a.segundo),
        desdeX: Number(f.desdeX) || 0,
        maxX,
        campo: maxX >= 50 || a.transicion.length > 0,
        area: Number(f.area) === 1,
        remate: a.transicion.length > 0,
        gol: a.transicion.some((r) => r.gol),
        xG: a.transicion.reduce((t, r) => t + r.xG, 0),
      };
    }
  }

  const acciones = crudas.map(cierra).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.partido.localeCompare(b.partido) || a.parte - b.parte || a.segundo - b.segundo);

  /* Equipos: los de opta:partidos (o, sin ellos, los de los saques). */
  const nombres = new Map<string, string>();
  for (const p of partidos) nombres.set(p.teamId, p.equipo);
  if (!nombres.size) for (const a of acciones) nombres.set(a.teamId, a.equipo);
  const equipos = [...nombres.entries()].map(([teamId, equipo]) => ({ teamId, equipo, filial: esFilial(equipo) }));

  /* Lo que sólo se sabe del Castilla. */
  const extra = new Map<string, ExtraCastilla>();
  const hayEventosCastilla = Boolean(d.castillaEventos?.filas?.length);
  if (hayEventosCastilla) {
    const nuestros = new Set([...aObjetos(d.castilla ?? null), ...aObjetos(d.castillaPartidos ?? null)].map((f) => str(f.playerId)).filter(Boolean));
    const eventos = accionesCastilla(d.castillaEventos ?? null, nuestros);
    const porParteEv = new Map<string, AccionCastilla[]>();
    for (const e of eventos) {
      const k = `${e.partido}|${e.parte}`;
      const lista = porParteEv.get(k);
      if (lista) lista.push(e);
      else porParteEv.set(k, [e]);
    }
    for (const lista of porParteEv.values()) lista.sort((a, b) => a.segundo - b.segundo);
    for (const a of acciones) {
      if (a.teamId !== CASTILLA_OPTA) continue;
      const ev = porParteEv.get(`${a.partido}|${a.parte}`);
      if (!ev) continue;
      const tras = ev.filter((e) => e.segundo > a.segundo && e.segundo - a.segundo <= UMBRALES.transicionSeg);
      const despeje = tras.find((e) => !e.nuestra && e.tipo === "Clearance" && e.segundo - a.segundo <= UMBRALES.segundaJugadaSeg) ?? null;
      const recup = despeje
        ? (tras.find((e) => e.nuestra && esRecuperacion(e) && e.x >= 50 && e.segundo >= despeje.segundo && e.segundo - despeje.segundo <= UMBRALES.recuperacionSeg) ?? null)
        : null;
      const conRemate = recup
        ? (porRemates.get(`${a.partido}|${a.parte}`) ?? []).some((r) => r.teamId === CASTILLA_OPTA && r.segundo >= recup.segundo && r.segundo - recup.segundo <= UMBRALES.segundaJugadaSeg)
        : false;
      const rivalCruza = tras.some((e) => !e.nuestra && e.x >= 50 && e.tipo !== "Clearance" && e.tipo !== "Aerial");
      extra.set(a.id, { despeje: Boolean(despeje), recuperada: Boolean(recup), conRemate, rivalCruza });
    }
  }

  return { acciones, partidos, equipos, extra, hayEventosCastilla, hayCentros, hayTransiciones, lejanas };
}

/* ------------------------------------------------------------------ */
/*  RESÚMENES                                                          */
/* ------------------------------------------------------------------ */

export type Tasa = {
  n: number;
  rematados: number;
  pctRematado: number;
  ic: [number, number] | null;
  remates: number;
  xG: number;
  xGPorSaque: number;
  aPuerta: number;
  pctPuerta: number;
  goles: number;
  primerContacto: number;
  segunda: number;
  xGSegunda: number;
  /** Goles de la segunda jugada (aparte de `goles`, que son los de la jugada del saque). */
  golesSegunda: number;
  transicionesConRemate: number;
  xGConcedido: number;
  golesConcedidos: number;
};

export function tasa(as: AccionAbp[]): Tasa {
  const n = as.length;
  const rematados = as.filter((a) => a.rematado).length;
  const aPuerta = as.filter((a) => a.aPuerta).length;
  const xG = as.reduce((s, a) => s + a.xG, 0);
  return {
    n,
    rematados,
    pctRematado: n ? rematados / n : 0,
    ic: wilson(rematados, n),
    remates: as.reduce((s, a) => s + a.remates.length, 0),
    xG,
    xGPorSaque: n ? xG / n : 0,
    aPuerta,
    pctPuerta: n ? aPuerta / n : 0,
    goles: as.reduce((s, a) => s + a.remates.filter((r) => r.gol).length, 0),
    primerContacto: as.filter((a) => a.primerContacto).length,
    segunda: as.filter((a) => a.segunda.length > 0).length,
    xGSegunda: as.reduce((s, a) => s + a.segunda.reduce((t, r) => t + r.xG, 0), 0),
    golesSegunda: as.reduce((s, a) => s + a.segunda.filter((r) => r.gol).length, 0),
    transicionesConRemate: as.filter((a) => a.transicion.length > 0).length,
    xGConcedido: as.reduce((s, a) => s + a.transicion.reduce((t, r) => t + r.xG, 0), 0),
    golesConcedidos: as.reduce((s, a) => s + a.transicion.filter((r) => r.gol).length, 0),
  };
}

/**
 * La transición del rival tras nuestros saques (10/12/2026), sólo en los
 * partidos medidos. «Transición» = el rival gana el balón en juego y llega a
 * nuestro campo; se cuentan por saque (cada 100).
 */
export type ResumenContras = {
  /** Saques en partidos medidos (el denominador). */
  medidos: number;
  /** El rival gana el balón en juego (llegue o no a nuestro campo). */
  recuperan: number;
  /** Y llega a nuestro campo: las transiciones. */
  contras: number;
  porOrigen: Record<OrigenContra, number>;
  area: number;
  remate: number;
  gol: number;
  xG: number;
  /** Transiciones cada 100 saques (null sin saques medidos). */
  por100: number | null;
};

export function contrasDe(as: AccionAbp[]): ResumenContras {
  const med = as.filter((a) => a.contraMedida);
  const cs = med.filter((a) => a.contra?.campo);
  const porOrigen = { portero: 0, despeje: 0, robo: 0 } as Record<OrigenContra, number>;
  for (const a of cs) porOrigen[a.contra!.origen]++;
  return {
    medidos: med.length,
    recuperan: med.filter((a) => a.contra).length,
    contras: cs.length,
    porOrigen,
    area: cs.filter((a) => a.contra!.area).length,
    remate: cs.filter((a) => a.contra!.remate).length,
    gol: cs.filter((a) => a.contra!.gol).length,
    xG: cs.reduce((t, a) => t + a.contra!.xG, 0),
    por100: med.length ? (cs.length / med.length) * 100 : null,
  };
}

export type ResumenEquipo = {
  teamId: string;
  equipo: string;
  filial: boolean;
  nuestro: boolean;
  partidos: number;
  todos: Tasa;
  corners: Tasa;
  corto: Tasa;
  directo: Tasa;
  faltas: Tasa;
  faltaTiro: Tasa;
  faltaCentro: Tasa;
  faltaCorta: Tasa;
  /** El corto, partido por cómo acaba (10/12/2026): con centro al área o sin él. */
  cortoCentro: Tasa;
  cortoSinCentro: Tasa;
  faltaCortaCentro: Tasa;
  faltaCortaSinCentro: Tasa;
  /** Córners en corto sobre córners (tanto por uno). */
  pctCorto: number;
  /** De los córners en corto, los que acaban en centro al área (tanto por uno; null sin opta:abp-centros o sin cortos). */
  pctCortoCentro: number | null;
  /** Lo mismo en las faltas en corto. */
  pctFaltaCortaCentro: number | null;
  /**
   * Faltas desde el último tercio (x ≥ 67), sin los tiros directos: centradas
   * o en corto (07/12/2026, jueces de fútbol: cuándo centrar en vez de jugar).
   */
  /** Cerca del área (a 35 m o menos de la portería), con la misma medida que el corte de faltas. */
  faltasAlto: { centro: Tasa; corta: Tasa; cortaCentro: Tasa; cortaSinCentro: Tasa };
  /** Remates de cabeza dentro del área y remates en total, sin los tiros directos de falta. */
  cabezaDentro: number;
  rematesSinTiro: number;
  /** La transición del rival que recibe (10/12/2026); null sin opta:abp-transiciones. */
  contras: ResumenContras | null;
};

function cabezas(as: AccionAbp[]) {
  const rs = rematesDeAcciones(as).filter((r) => r.tipoSaque !== "faltaTiro");
  return { cabezaDentro: rs.filter((r) => r.cuerpo === "Head" && r.zona != null && r.zona !== "frontal").length, rematesSinTiro: rs.length };
}

export function resumenEquipo(teamId: string, equipo: string, as: AccionAbp[], partidos: number, elegido: string = CASTILLA_OPTA): ResumenEquipo {
  const de = (t: TipoAbp) => as.filter((a) => a.tipo === t);
  const corners = as.filter((a) => a.abp === "corner");
  const corto = de("corto");
  const faltaCorta = de("faltaCorta");
  const conSalida = (xs: AccionAbp[], s: SalidaCorta) => xs.filter((a) => a.salida === s);
  const pctCentro = (xs: AccionAbp[]) => {
    const sabidos = xs.filter((a) => a.salida != null);
    return sabidos.length ? conSalida(sabidos, "centro").length / sabidos.length : null;
  };
  const cortaAlto = faltaCorta.filter((a) => distanciaPorteria(a.x, a.y) <= UMBRALES.faltaCercaM);
  return {
    teamId,
    equipo,
    filial: esFilial(equipo),
    /* «nuestro» = el equipo del informe (el Castilla por defecto, o el elegido en el selector). */
    nuestro: teamId === elegido,
    partidos,
    todos: tasa(as),
    corners: tasa(corners),
    corto: tasa(corto),
    directo: tasa(de("directo")),
    faltas: tasa(as.filter((a) => a.abp === "falta")),
    faltaTiro: tasa(de("faltaTiro")),
    faltaCentro: tasa(de("faltaCentro")),
    faltaCorta: tasa(faltaCorta),
    cortoCentro: tasa(conSalida(corto, "centro")),
    cortoSinCentro: tasa(conSalida(corto, "sinCentro")),
    faltaCortaCentro: tasa(conSalida(faltaCorta, "centro")),
    faltaCortaSinCentro: tasa(conSalida(faltaCorta, "sinCentro")),
    pctCorto: corners.length ? corto.length / corners.length : 0,
    pctCortoCentro: pctCentro(corto),
    pctFaltaCortaCentro: pctCentro(faltaCorta),
    faltasAlto: {
      centro: tasa(as.filter((a) => a.tipo === "faltaCentro" && distanciaPorteria(a.x, a.y) <= UMBRALES.faltaCercaM)),
      corta: tasa(cortaAlto),
      cortaCentro: tasa(conSalida(cortaAlto, "centro")),
      cortaSinCentro: tasa(conSalida(cortaAlto, "sinCentro")),
    },
    ...cabezas(as),
    contras: as.some((a) => a.contraMedida) ? contrasDe(as) : null,
  };
}

/* ------------------------------------------------------------------ */
/*  COMPARATIVA                                                        */
/* ------------------------------------------------------------------ */

export type ClaveMetrica = "xGPP" | "pctRematado" | "pctRematadoCorner" | "pctRematadoCentro" | "goles" | "xGPorSaque" | "saquesPP" | "pctCorto" | "pctCortoCentro" | "transic100" | "contras100" | "pctSegunda";

export type MetricaComp = {
  clave: ClaveMetrica;
  nombre: string;
  /** true: más es mejor; false: menos es mejor; null: estilo (sin mejor ni peor). */
  mejorAlto: boolean | null;
  valor: (r: ResumenEquipo) => number | null;
  /** Saques detrás de la cifra y la muestra mínima para darle puesto. */
  casos: (r: ResumenEquipo) => number;
  minimo: number;
  /** xg: 2 decimales (por partido); xg3: 3 (por saque, 0,012). */
  formato: "xg" | "xg3" | "pct" | "entero" | "dec1";
  comoLeer: string;
};

export const METRICAS: MetricaComp[] = [
  { clave: "xGPP", nombre: "xG por partido (jugada del saque)", mejorAlto: true, valor: (r) => (r.partidos ? r.todos.xG / r.partidos : null), casos: (r) => r.todos.n, minimo: 1, formato: "xg", comoLeer: "Goles esperados de los remates de la jugada de cada córner y falta ofensiva, por partido: el volumen de peligro." },
  { clave: "pctRematado", nombre: "Saques rematados", mejorAlto: true, valor: (r) => (r.todos.n ? r.todos.pctRematado : null), casos: (r) => r.todos.n, minimo: UMBRALES.minTasa, formato: "pct", comoLeer: "De cada 100 córners y faltas, cuántos acaban en al menos un remate propio de su jugada." },
  /* 07/12/2026 (jueces): córner y falta por separado; los tiros directos de falta son remate siempre e inflaban el % conjunto. */
  { clave: "pctRematadoCorner", nombre: "Córners rematados", mejorAlto: true, valor: (r) => (r.corners.n ? r.corners.pctRematado : null), casos: (r) => r.corners.n, minimo: UMBRALES.minTasa, formato: "pct", comoLeer: "De cada 100 córners, cuántos acaban en al menos un remate propio de su jugada (Opta: CrnrsLeadingShot ÷ Corners)." },
  { clave: "pctRematadoCentro", nombre: "Faltas al área rematadas", mejorAlto: true, valor: (r) => (r.faltaCentro.n ? r.faltaCentro.pctRematado : null), casos: (r) => r.faltaCentro.n, minimo: UMBRALES.minTasa, formato: "pct", comoLeer: "De cada 100 faltas centradas al área, cuántas acaban en remate propio de su jugada. Sin los tiros directos, que son remate siempre." },
  { clave: "goles", nombre: "Goles de córner y falta", mejorAlto: true, valor: (r) => r.todos.goles, casos: (r) => r.todos.n, minimo: 1, formato: "entero", comoLeer: "Goles en la jugada del saque (sin penaltis ni segunda jugada)." },
  /* «xG cada 100 saques» (1,2) se lee mejor que «xG por saque» (0,012): 07/12/2026, jueces de comunicación. */
  { clave: "xGPorSaque", nombre: "xG cada 100 saques (jugada del saque)", mejorAlto: true, valor: (r) => (r.todos.n ? r.todos.xGPorSaque * 100 : null), casos: (r) => r.todos.n, minimo: UMBRALES.minXG, formato: "dec1", comoLeer: "Goles esperados que dan 100 córners y faltas: la calidad, sin el volumen." },
  { clave: "saquesPP", nombre: "Córners y faltas por partido", mejorAlto: null, valor: (r) => (r.partidos ? r.todos.n / r.partidos : null), casos: (r) => r.todos.n, minimo: 1, formato: "dec1", comoLeer: "Cuántos córners y faltas ofensivas se sacan por partido. Es volumen." },
  { clave: "pctCorto", nombre: "Córners en corto", mejorAlto: null, valor: (r) => (r.corners.n ? r.pctCorto : null), casos: (r) => r.corners.n, minimo: UMBRALES.minTasa, formato: "pct", comoLeer: "Qué parte de los córners se saca en corto. Es estilo: ni mejor ni peor." },
  /* 10/12/2026 (el analista): el corto se lee por cómo acaba. Es estilo, como el % en corto. */
  { clave: "pctCortoCentro", nombre: "Córners en corto que acaban en centro", mejorAlto: null, valor: (r) => r.pctCortoCentro, casos: (r) => r.corto.n, minimo: UMBRALES.minLado, formato: "pct", comoLeer: "De los córners sacados en corto, qué parte acaba en un centro al área en la misma jugada; el resto se juega sin centro (remate, combinación, conducción o pérdida). Es estilo: ni mejor ni peor." },
  { clave: "pctSegunda", nombre: "Saques con remate de segunda jugada", mejorAlto: true, valor: (r) => (r.todos.n ? r.todos.segunda / r.todos.n : null), casos: (r) => r.todos.n, minimo: UMBRALES.minTasa, formato: "pct", comoLeer: "Saques tras los que rematamos entre 3 y 15 s después, ya fuera de la jugada del saque." },
  /* 10/12/2026 (el analista): la transición que recibe cada equipo, haya remate o no. */
  { clave: "contras100", nombre: "Transiciones del rival cada 100 saques", mejorAlto: false, valor: (r) => r.contras?.por100 ?? null, casos: (r) => r.contras?.medidos ?? 0, minimo: UMBRALES.minTasa, formato: "dec1", comoLeer: "Saques tras los que el rival gana el balón en juego y llega a nuestro campo en los 25 s siguientes, cada 100. Menos es mejor." },
  { clave: "transic100", nombre: "Transiciones del rival con remate cada 100 saques", mejorAlto: false, valor: (r) => (r.todos.n ? (r.todos.transicionesConRemate / r.todos.n) * 100 : null), casos: (r) => r.todos.n, minimo: UMBRALES.minTasa, formato: "dec1", comoLeer: "Saques nuestros tras los que el rival remata en los 25 s siguientes (medido: en la jugada en la que nos gana el balón en juego), cada 100. Menos es mejor." },
];

export const metrica = (c: ClaveMetrica) => METRICAS.find((m) => m.clave === c)!;

export type Posicion = {
  valor: number | null;
  casos: number;
  /** Por debajo de la muestra mínima: se enseña el recuento, sin puesto. */
  muestraCorta: boolean;
  /** En los porcentajes, cuántos aciertos hay detrás (con menos de 10, «tendencia, no dato»). */
  aciertos: number | null;
  /**
   * «Tendencia, no dato»: menos de 10 aciertos y su intervalo de Wilson al 95 %
   * contiene la mediana de la categoría (no se distingue de ella). Con pocos
   * aciertos pero lejos de la mediana (8 de 73 córners frente a un 25 %), sí es dato.
   */
  tendencia: boolean;
  filiales: { puesto: number; de: number; media: number } | null;
  categoria: { p: number | null; mediana: number; p10: number; p90: number; n: number } | null;
};

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  const k = Math.floor(o.length / 2);
  return o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2;
};
const cuantil = (xs: number[], q: number) => {
  const o = [...xs].sort((a, b) => a - b);
  if (!o.length) return 0;
  const i = (o.length - 1) * q;
  const a = Math.floor(i);
  const b = Math.ceil(i);
  return o[a] + (o[b] - o[a]) * (i - a);
};

/** El Castilla (o `teamId`) frente a las filiales (puesto y media) y a la categoría (percentil y mediana). */
export function posicion(m: MetricaComp, equipos: ResumenEquipo[], teamId: string = CASTILLA_OPTA): Posicion {
  const nuestro = equipos.find((e) => e.teamId === teamId);
  const valor = nuestro ? m.valor(nuestro) : null;
  const casos = nuestro ? m.casos(nuestro) : 0;
  const muestraCorta = casos < m.minimo;
  const validos = equipos.filter((e) => m.casos(e) >= m.minimo && m.valor(e) != null);
  const vals = validos.map((e) => m.valor(e) as number);
  const fil = validos.filter((e) => e.filial);
  const masEsMejor = m.mejorAlto !== false;
  const filiales =
    valor != null && !muestraCorta && fil.length >= 2
      ? {
          puesto: fil.filter((e) => (masEsMejor ? (m.valor(e) as number) > valor : (m.valor(e) as number) < valor)).length + 1,
          de: fil.length,
          media: fil.reduce((s, e) => s + (m.valor(e) as number), 0) / fil.length,
        }
      : null;
  const categoria =
    valor != null && !muestraCorta && vals.length >= 10
      ? { p: m.mejorAlto === null ? percentil(valor, vals) : percentil(valor, vals, m.mejorAlto === false), mediana: mediana(vals), p10: cuantil(vals, 0.1), p90: cuantil(vals, 0.9), n: vals.length }
      : null;
  const aciertos = m.formato === "pct" && valor != null ? Math.round(valor * casos) : null;
  const ic = aciertos != null ? wilson(aciertos, casos) : null;
  const tendencia = aciertos != null && aciertos < 10 && ic != null && categoria != null && ic[0] <= categoria.mediana && ic[1] >= categoria.mediana;
  return { valor, casos, muestraCorta, aciertos, tendencia, filiales, categoria };
}

/* ------------------------------------------------------------------ */
/*  PERIODO                                                            */
/* ------------------------------------------------------------------ */

export type Periodo = { jornada: number | null };

export type JornadaCastilla = { jornada: number; partido: string; fecha: string; rival: string };

/** Los partidos de un equipo con saques (la jornada: del calendario si es el Castilla; si no, su orden). */
export function jornadasCastilla(base: Base, teamId: string = CASTILLA_OPTA): JornadaCastilla[] {
  const vistas = new Set(base.acciones.filter((a) => a.teamId === teamId).map((a) => a.partido));
  return base.partidos
    .filter((p) => p.teamId === teamId && vistas.has(p.partido))
    .map((p) => ({ jornada: p.jornada, partido: p.partido, fecha: p.fecha, rival: p.rival }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Los partidos que entran en el periodo, por equipo (la jornada: el nuestro y el de cada uno a ±3 días). */
function partidosDelPeriodo(base: Base, periodo: Periodo, elegido: string = CASTILLA_OPTA): Map<string, Set<string>> {
  const salida = new Map<string, Set<string>>();
  const deEquipo = new Map<string, PartidoEquipo[]>();
  for (const p of base.partidos) deEquipo.set(p.teamId, [...(deEquipo.get(p.teamId) ?? []), p]);
  if (periodo.jornada == null) {
    for (const [t, lista] of deEquipo) salida.set(t, new Set(lista.map((p) => p.partido)));
    return salida;
  }
  const nuestro = (deEquipo.get(elegido) ?? []).find((p) => p.jornada === periodo.jornada);
  if (!nuestro) return salida;
  const t0 = tiempo(nuestro.fecha);
  for (const [t, lista] of deEquipo) {
    if (t === elegido) {
      salida.set(t, new Set([nuestro.partido]));
      continue;
    }
    let mejor: { p: string; d: number } | null = null;
    for (const p of lista) {
      const d = Math.abs(tiempo(p.fecha) - t0);
      if (d <= UMBRALES.diasJornadaOtros * 86_400_000 && (!mejor || d < mejor.d)) mejor = { p: p.partido, d };
    }
    if (mejor) salida.set(t, new Set([mejor.p]));
  }
  return salida;
}

export function resumenesDelPeriodo(base: Base, periodo: Periodo, elegido: string = CASTILLA_OPTA): ResumenEquipo[] {
  const delPeriodo = partidosDelPeriodo(base, periodo, elegido);
  const porEquipo = new Map<string, AccionAbp[]>();
  for (const a of base.acciones) {
    if (!delPeriodo.get(a.teamId)?.has(a.partido)) continue;
    const lista = porEquipo.get(a.teamId);
    if (lista) lista.push(a);
    else porEquipo.set(a.teamId, [a]);
  }
  return base.equipos
    .filter((e) => delPeriodo.has(e.teamId))
    .map((e) => resumenEquipo(e.teamId, e.equipo, porEquipo.get(e.teamId) ?? [], delPeriodo.get(e.teamId)?.size ?? 0, elegido))
    .filter((r) => r.partidos > 0);
}

/* ------------------------------------------------------------------ */
/*  BLOQUES                                                            */
/* ------------------------------------------------------------------ */

export type FilaZona = { clave: string; n: number; rematados: number; xG: number; goles: number };

const filaDe = (clave: string, as: AccionAbp[]): FilaZona => ({
  clave,
  n: as.length,
  rematados: as.filter((a) => a.rematado).length,
  xG: as.reduce((s, a) => s + a.xG, 0),
  goles: as.filter((a) => a.gol).length,
});

/** Córner directo por zona de caída (sin «En corto»). */
export const porCaida = (as: AccionAbp[]): FilaZona[] =>
  ZONAS_CAIDA.filter((z) => z !== "corto").map((z) => filaDe(z, as.filter((a) => a.tipo === "directo" && a.caida === z)));

/** Córner directo por rosca (cerrado / abierto / recto). */
export function porRosca(as: AccionAbp[]): FilaZona[] {
  const d = as.filter((a) => a.tipo === "directo");
  return ["Inswinger", "Outswinger", "Straight"].map((r) => filaDe(r, d.filter((a) => a.rosca === r))).filter((f) => f.n > 0);
}

export type FilaLanzador = {
  lanzador: string;
  n: number;
  derecha: number;
  izquierda: number;
  rematados: number;
  xG: number;
  goles: number;
  /** Su rosca y su zona de caída más habituales (córners), con cuántas veces. */
  rosca: { clave: string; n: number } | null;
  /** De los que no saca en corto. */
  caida: { clave: ZonaCaida; n: number } | null;
  cortos: number;
  /** De esos cortos, los que acaban en centro al área (null sin opta:abp-centros). */
  cortosCentro: number | null;
  /**
   * Faltas, por separado (jueces, 07/12/2026, tarde): el tiro directo es
   * remate siempre y, sumado a los centros, inflaba el «rematadas» (Meso, 5
   * de 6). Tiros directos y los que fueron a puerta; centros y los rematados.
   */
  tiros: number;
  tirosAPuerta: number;
  centros: number;
  centrosRematados: number;
};

function moda<T extends string>(xs: (T | null | undefined)[]): { clave: T; n: number } | null {
  const m = new Map<T, number>();
  for (const x of xs) if (x) m.set(x, (m.get(x) ?? 0) + 1);
  const top = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? { clave: top[0], n: top[1] } : null;
}

export function lanzadoresDe(as: AccionAbp[]): FilaLanzador[] {
  const m = new Map<string, AccionAbp[]>();
  for (const a of as) if (a.lanzador) m.set(a.lanzador, [...(m.get(a.lanzador) ?? []), a]);
  return [...m.entries()]
    .map(([lanzador, ss]) => ({
      lanzador,
      n: ss.length,
      derecha: ss.filter((a) => a.lado === "derecha").length,
      izquierda: ss.filter((a) => a.lado === "izquierda").length,
      rematados: ss.filter((a) => a.rematado).length,
      xG: ss.reduce((s, a) => s + a.xG, 0),
      goles: ss.filter((a) => a.gol).length,
      rosca: moda(ss.map((a) => (a.rosca && a.rosca !== "Short" ? a.rosca : null))),
      caida: moda(ss.map((a) => (a.caida === "corto" ? null : a.caida))),
      cortos: ss.filter((a) => a.tipo === "corto").length,
      cortosCentro: ss.some((a) => a.tipo === "corto" && a.salida != null) ? ss.filter((a) => a.tipo === "corto" && a.salida === "centro").length : null,
      tiros: ss.filter((a) => a.tipo === "faltaTiro").length,
      tirosAPuerta: ss.filter((a) => a.tipo === "faltaTiro" && a.aPuerta).length,
      centros: ss.filter((a) => a.tipo === "faltaCentro").length,
      centrosRematados: ss.filter((a) => a.tipo === "faltaCentro" && a.rematado).length,
    }))
    .sort((a, b) => b.n - a.n || b.xG - a.xG);
}

export type RemateAbp = Remate & {
  tipoSaque: TipoAbp;
  abp: "corner" | "falta";
  /** El saque fue en corto: si su jugada llevó centro al área o no. */
  salida: SalidaCorta | null;
  zona: ZonaRemate | null;
  segundaJugada: boolean;
  /** y del saque: para dibujarlo como si saliera de la derecha. */
  saqueY: number;
};

/** Los remates de nuestros saques (los de la jugada y los de segunda jugada), con su zona. */
export function rematesDeAcciones(as: AccionAbp[]): RemateAbp[] {
  return as.flatMap((a) => [
    ...a.remates.map((r) => ({ ...r, tipoSaque: a.tipo, abp: a.abp, salida: a.salida, zona: zonaRemate(r.x, r.y, a.y), segundaJugada: false, saqueY: a.y })),
    ...a.segunda.map((r) => ({ ...r, tipoSaque: a.tipo, abp: a.abp, salida: a.salida, zona: zonaRemate(r.x, r.y, a.y), segundaJugada: true, saqueY: a.y })),
  ]);
}

export type FilaRematador = { tirador: string; tiradorId: string; remates: number; cabeza: number; aPuerta: number; goles: number; xG: number; zona: ZonaRemate | null };

/** Quién remata nuestro balón parado (jugada y segunda jugada), de más xG a menos, con la zona que más ataca. */
export function rematadoresDe(rs: RemateAbp[]): FilaRematador[] {
  const m = new Map<string, RemateAbp[]>();
  for (const r of rs) {
    const k = r.tiradorId || r.tirador;
    if (!k) continue;
    const lista = m.get(k);
    if (lista) lista.push(r);
    else m.set(k, [r]);
  }
  return [...m.values()]
    .map((ss) => {
      const zonas = new Map<ZonaRemate, number>();
      for (const r of ss) if (r.zona) zonas.set(r.zona, (zonas.get(r.zona) ?? 0) + 1);
      const zona = [...zonas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return {
        tirador: nombre(ss[0].tirador),
        tiradorId: ss[0].tiradorId,
        remates: ss.length,
        cabeza: ss.filter((r) => r.cuerpo === "Head").length,
        aPuerta: ss.filter((r) => r.aPuerta).length,
        goles: ss.filter((r) => r.gol).length,
        xG: ss.reduce((s, r) => s + r.xG, 0),
        zona,
      };
    })
    .sort((a, b) => b.xG - a.xG || b.remates - a.remates);
}

/** Quién ataca cada zona en el córner directo: en cuántos córners remató desde cada una (sólo la jugada del saque). */
export type FilaAtacante = { tirador: string; corners: number; porZona: Partial<Record<ZonaRemate, number>> };

export function atacantesPorZona(as: AccionAbp[]): FilaAtacante[] {
  const m = new Map<string, { tirador: string; acciones: Set<string>; porZona: Partial<Record<ZonaRemate, Set<string>>> }>();
  for (const a of as) {
    if (a.tipo !== "directo") continue;
    for (const r of a.remates) {
      const k = r.tiradorId || r.tirador;
      if (!k) continue;
      const e = m.get(k) ?? { tirador: nombre(r.tirador), acciones: new Set<string>(), porZona: {} };
      e.acciones.add(a.id);
      const z = zonaRemate(r.x, r.y, a.y);
      if (z) (e.porZona[z] ??= new Set()).add(a.id);
      m.set(k, e);
    }
  }
  return [...m.values()]
    .map((e) => ({ tirador: e.tirador, corners: e.acciones.size, porZona: Object.fromEntries(Object.entries(e.porZona).map(([z, v]) => [z, v!.size])) as Partial<Record<ZonaRemate, number>> }))
    .sort((a, b) => b.corners - a.corners);
}

export type Reparto = { clave: string; n: number; goles: number; xG: number };

export function reparto(rs: Remate[], de: (r: Remate) => string, orden: string[]): Reparto[] {
  return orden
    .map((clave) => {
      const ss = rs.filter((r) => de(r) === clave);
      return { clave, n: ss.length, goles: ss.filter((r) => r.gol).length, xG: ss.reduce((s, r) => s + r.xG, 0) };
    })
    .filter((x) => x.n > 0);
}

export type CeldaCalor = { zona: ZonaRemate; abp: "corner" | "falta"; remates: number; xG: number; saques: number; xGPorSaque: number };

/** El mapa de calor: 5 zonas × córner/falta, con el xG por saque de ese tipo (sólo remates de la jugada). */
export function calorZonas(as: AccionAbp[]): CeldaCalor[] {
  const rs = rematesDeAcciones(as).filter((r) => !r.segundaJugada);
  const celdas: CeldaCalor[] = [];
  for (const abp of ["corner", "falta"] as const) {
    const saques = as.filter((a) => a.abp === abp).length;
    for (const zona of ZONAS_REMATE) {
      const ss = rs.filter((r) => r.abp === abp && r.zona === zona);
      const xG = ss.reduce((s, r) => s + r.xG, 0);
      celdas.push({ zona, abp, remates: ss.length, xG, saques, xGPorSaque: saques ? xG / saques : 0 });
    }
  }
  return celdas;
}

export type SegundaCastilla = { saques: number; despejes: number; recuperados: number; conRemate: number; segunda: Tasa };

export function segundaCastilla(base: Base, as: AccionAbp[]): SegundaCastilla | null {
  if (!base.hayEventosCastilla) return null;
  const nuestras = as.filter((a) => a.teamId === CASTILLA_OPTA && base.extra.has(a.id));
  if (!nuestras.length) return null;
  const ex = nuestras.map((a) => base.extra.get(a.id)!);
  return {
    saques: nuestras.length,
    despejes: ex.filter((e) => e.despeje).length,
    recuperados: ex.filter((e) => e.recuperada).length,
    conRemate: ex.filter((e) => e.conRemate).length,
    segunda: tasa(as),
  };
}

export type CosteTipo = { tipo: "corto" | "cortoCentro" | "cortoSinCentro" | "directo" | "falta"; n: number; transiciones: number; xG: number; goles: number; contras: ResumenContras };

export type Coste = {
  porTipo: CosteTipo[];
  total: Tasa;
  /** Sólo Castilla: saques tras los que el rival llegó a nuestro campo (castilla-eventos). */
  rivalCruza: number | null;
  conEventos: number;
  remates: Remate[];
  /** La transición del rival, medida (10/12/2026); null sin opta:abp-transiciones. */
  contras: ResumenContras | null;
};

export function costeDe(base: Base, as: AccionAbp[]): Coste {
  const grupo = (t: CosteTipo["tipo"]) =>
    as.filter((a) => (t === "falta" ? a.abp === "falta" : t === "cortoCentro" ? a.tipo === "corto" && a.salida === "centro" : t === "cortoSinCentro" ? a.tipo === "corto" && a.salida === "sinCentro" : a.tipo === t));
  /* Con opta:abp-centros, el córner en corto va partido por cómo acaba (10/12/2026). */
  const tipos = base.hayCentros ? (["cortoCentro", "cortoSinCentro", "directo", "falta"] as const) : (["corto", "directo", "falta"] as const);
  const porTipo = tipos.map((tipo) => {
    const ss = grupo(tipo);
    return {
      tipo,
      n: ss.length,
      transiciones: ss.filter((a) => a.transicion.length > 0).length,
      xG: ss.reduce((s, a) => s + a.transicion.reduce((t, r) => t + r.xG, 0), 0),
      goles: ss.reduce((s, a) => s + a.transicion.filter((r) => r.gol).length, 0),
      contras: contrasDe(ss),
    };
  });
  const conEx = as.filter((a) => base.extra.has(a.id));
  return {
    porTipo,
    total: tasa(as),
    rivalCruza: conEx.length ? conEx.filter((a) => base.extra.get(a.id)!.rivalCruza).length : null,
    conEventos: conEx.length,
    remates: as.flatMap((a) => a.transicion),
    contras: as.some((a) => a.contraMedida) ? contrasDe(as) : null,
  };
}

export type PuntoEvolucion = { jornada: number; rival: string; fecha: string; n: number; xG: number; xGPorSaque: number; movil: number | null; bandaMin: number | null; bandaMax: number | null };

/**
 * Evolución del Castilla partido a partido: xG por saque, la media móvil de
 * los 5 últimos (suma de xG entre suma de saques, no media de cocientes) y la
 * banda de las otras filiales (mínimo y máximo de su media móvil en su
 * partido del mismo orden).
 */
export function evolucion(base: Base, elegido: string = CASTILLA_OPTA): PuntoEvolucion[] {
  const movilDe = (teamId: string) => {
    const ps = base.partidos.filter((p) => p.teamId === teamId).sort((a, b) => a.orden - b.orden);
    const porPartido = ps.map((p) => {
      const as = base.acciones.filter((a) => a.teamId === teamId && a.partido === p.partido);
      return { p, n: as.length, xG: as.reduce((s, a) => s + a.xG, 0) };
    });
    return porPartido.map((x, i) => {
      const ventana = porPartido.slice(Math.max(0, i - 4), i + 1);
      const n = ventana.reduce((s, v) => s + v.n, 0);
      return { ...x, movil: i >= 2 && n ? ventana.reduce((s, v) => s + v.xG, 0) / n : null };
    });
  };
  const nuestro = movilDe(elegido);
  const otras = base.equipos.filter((e) => e.filial && e.teamId !== elegido).map((e) => movilDe(e.teamId));
  return nuestro
    .filter((x) => x.n > 0)
    .map((x) => {
      const banda = otras.map((o) => o[x.p.orden - 1]?.movil).filter((v): v is number => v != null);
      return {
        jornada: x.p.jornada,
        rival: x.p.rival,
        fecha: x.p.fecha,
        n: x.n,
        xG: x.xG,
        xGPorSaque: x.n ? x.xG / x.n : 0,
        movil: x.movil,
        bandaMin: banda.length >= 2 ? Math.min(...banda) : null,
        bandaMax: banda.length >= 2 ? Math.max(...banda) : null,
      };
    });
}

/* ------------------------------------------------------------------ */
/*  EL INFORME ENTERO                                                  */
/* ------------------------------------------------------------------ */

/** Semáforo frente a la categoría: percentil 60 o más, entre 40 y 60, 40 o menos (la escala de la casa). */
export type Semaforo = "bien" | "media" | "mal";

export const semaforoDe = (p: Posicion): Semaforo | null =>
  p.muestraCorta || p.categoria?.p == null ? null : p.categoria.p >= 60 ? "bien" : p.categoria.p <= 40 ? "mal" : "media";

export type ClaveVeredicto = {
  clave: ClaveMetrica;
  nombre: string;
  texto: string;
  detalle: string;
  pos: Posicion;
  filiales: Posicion["filiales"];
  categoria: Posicion["categoria"];
  semaforo: Semaforo | null;
  /** La media de las otras filiales (aunque sea muestra corta, como referencia). */
  mediaFiliales: number | null;
};

export type Informe = {
  equipo: EquipoInforme;
  /** Faltas de campo rival del equipo que no cuentan (lejos: sólo reanudan). */
  faltasFuera: number;
  /** Partidos del equipo y mediana de la categoría en el periodo. */
  partidosMediana: number;
  periodo: Periodo;
  /** Última jornada nuestra con datos (la del periodo si es una jornada). */
  hastaJornada: number;
  partido: JornadaCastilla | null;
  jornadas: JornadaCastilla[];
  equipos: ResumenEquipo[];
  /** La temporada entera, de referencia cuando se mira una jornada. */
  temporada: ResumenEquipo[];
  nuestro: ResumenEquipo;
  nuestroTemporada: ResumenEquipo;
  acciones: AccionAbp[];
  claves: ClaveVeredicto[];
  posiciones: Record<ClaveMetrica, Posicion>;
  caidas: FilaZona[];
  roscas: FilaZona[];
  lanzadoresCorner: FilaLanzador[];
  lanzadoresFalta: FilaLanzador[];
  remates: RemateAbp[];
  rematadores: FilaRematador[];
  atacantes: FilaAtacante[];
  calor: CeldaCalor[];
  segunda: SegundaCastilla | null;
  coste: Coste;
  evolucion: PuntoEvolucion[];
  hayFiliales: boolean;
  /** El corto va partido en «y centro al área» / «sin centro al área» (hay opta:abp-centros). */
  hayCentros: boolean;
  /** Hay opta:abp-transiciones (10/12/2026). */
  hayTransiciones: boolean;
};

const VACIO = (teamId: string, equipo: string): ResumenEquipo => resumenEquipo(teamId, equipo, [], 0, teamId);

const fmt = (m: MetricaComp, v: number | null) => {
  if (v == null) return "";
  if (m.formato === "pct") return `${(v * 100).toFixed(0)} %`;
  if (m.formato === "entero") return String(Math.round(v));
  if (m.formato === "dec1") return v.toFixed(1).replace(".", ",");
  if (m.formato === "xg3") return v.toFixed(3).replace(".", ",");
  return v.toFixed(2).replace(".", ",");
};

export const formatoMetrica = fmt;

/*
| EL EQUIPO DEL INFORME (07/12/2026, el analista: «que no haya bloques del
| Castilla y estén los del resto de equipos o filiales»). Por defecto el
| Castilla; con `elegido`, el informe entero es de ese equipo y el oro le marca
| a él. Lo que sólo existe para el Castilla (castilla-eventos: despejes y
| recuperaciones, llegada del rival a nuestro campo) sale vacío para los demás
| y no se nombra.
*/
export type EquipoInforme = { teamId: string; equipo: string; nombre: string; esCastilla: boolean; filial: boolean };

export function informeDe(base: Base, periodo: Periodo, elegido: string = CASTILLA_OPTA): Informe {
  const jornadas = jornadasCastilla(base, elegido);
  const equipos = resumenesDelPeriodo(base, periodo, elegido);
  const temporada = periodo.jornada == null ? equipos : resumenesDelPeriodo(base, { jornada: null }, elegido);
  const nombre = base.equipos.find((e) => e.teamId === elegido)?.equipo ?? (elegido === CASTILLA_OPTA ? "Real Madrid II" : "");
  const nuestro = equipos.find((e) => e.teamId === elegido) ?? VACIO(elegido, nombre);
  const nuestroTemporada = temporada.find((e) => e.teamId === elegido) ?? VACIO(elegido, nombre);
  const partido = periodo.jornada == null ? null : (jornadas.find((j) => j.jornada === periodo.jornada) ?? null);
  const delPeriodo = partidosDelPeriodo(base, periodo, elegido).get(elegido) ?? new Set<string>();
  const acciones = base.acciones.filter((a) => a.teamId === elegido && delPeriodo.has(a.partido));

  const posiciones = Object.fromEntries(METRICAS.map((m) => [m.clave, posicion(m, equipos, elegido)])) as Record<ClaveMetrica, Posicion>;

  const claves: ClaveVeredicto[] = (["pctRematadoCorner", "pctRematadoCentro", "xGPorSaque"] as ClaveMetrica[]).map((c) => {
    const m = metrica(c);
    const pos = posiciones[c];
    const t = nuestro.todos;
    const detalle =
      c === "pctRematadoCorner"
        ? `${nuestro.corners.rematados} de ${nuestro.corners.n} córners`
        : c === "pctRematadoCentro"
          ? `${nuestro.faltaCentro.rematados} de ${nuestro.faltaCentro.n} faltas centradas`
          : `${t.xG.toFixed(2).replace(".", ",")} xG en ${t.n} córners y faltas`;
    const otras = equipos.filter((e) => e.filial && !e.nuestro && m.casos(e) >= UMBRALES.minLado && m.valor(e) != null).map((e) => m.valor(e) as number);
    return {
      clave: c,
      nombre: m.nombre,
      texto: fmt(m, pos.valor),
      detalle,
      pos,
      filiales: pos.filiales,
      categoria: pos.categoria,
      semaforo: semaforoDe(pos),
      mediaFiliales: otras.length ? otras.reduce((s, v) => s + v, 0) / otras.length : null,
    };
  });

  return {
    faltasFuera: base.lejanas.filter((l) => l.teamId === elegido && delPeriodo.has(l.partido)).length,
    partidosMediana: mediana(equipos.map((e) => e.partidos)) || 0,
    equipo: { teamId: elegido, equipo: nombre, nombre: elegido === CASTILLA_OPTA ? "Castilla" : nombreEquipo(nombre), esCastilla: elegido === CASTILLA_OPTA, filial: esFilial(nombre) },
    periodo,
    hastaJornada: partido?.jornada ?? jornadas.at(-1)?.jornada ?? 0,
    partido,
    jornadas,
    equipos,
    temporada,
    nuestro,
    nuestroTemporada,
    acciones,
    claves,
    posiciones,
    caidas: porCaida(acciones),
    roscas: porRosca(acciones),
    lanzadoresCorner: lanzadoresDe(acciones.filter((a) => a.abp === "corner")),
    lanzadoresFalta: lanzadoresDe(acciones.filter((a) => a.abp === "falta" && a.tipo !== "faltaCorta")),
    remates: rematesDeAcciones(acciones),
    rematadores: rematadoresDe(rematesDeAcciones(acciones)),
    atacantes: atacantesPorZona(acciones),
    calor: calorZonas(acciones),
    segunda: segundaCastilla(base, acciones),
    coste: costeDe(base, acciones),
    evolucion: evolucion(base, elegido),
    hayFiliales: equipos.filter((e) => e.filial).length >= 2,
    hayCentros: base.hayCentros,
    hayTransiciones: base.hayTransiciones,
  };
}

/** Para el selector y el sello: los tipos con su orden. */
export const ORDEN_TIPOS = TIPOS;
export const LISTA_FILIALES = FILIALES;
export { enArea };

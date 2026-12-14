/*
|--------------------------------------------------------------------------
| SCOUT DE LA LIGA · EQUIPOS (29/11/2026)
|--------------------------------------------------------------------------
|
| «Y lo mismo con los equipos en comportamientos colectivos.» Once
| comportamientos (presión, posesión, juego directo, progresión, centros,
| transiciones, llegada, solidez, balón parado a favor y en contra, duelos),
| cada uno con sus métricas de Wyscout y de Opta.
|
| - Wyscout: los «Team Stats» de esta temporada en la competición principal,
|   media por partido con las mismas cuentas de DATA (`valorEnGrupo`: un
|   cociente se recalcula sumando los dos lados). Sólo hay Team Stats de
|   nuestro grupo: en el otro, el comportamiento sale sólo con Opta.
| - Opta: `opta:equipos` (la temporada entera): un recuento se divide por
|   partidos jugados (`GM`); una tasa (posesión, PPDA, % de acierto,
|   verticalidad) se toma tal cual.
|
| EL PERCENTIL ES CONTRA SU GRUPO, no contra la categoría: «presiona más que
| el 90 % de su grupo». Está orientado al comportamiento, no a lo bueno: en
| PPDA, menos pases permitidos es más presión, y P90 quiere decir que presiona
| más que el 90 %. Nota del comportamiento = media de sus métricas en cada
| fuente y luego media de las dos fuentes.
*/

import { METRICA_POR_KEY, formatea as formateaWy, temporadaDe, valorEnGrupo } from "@/lib/data-analisis/metricas";
import type { FilaPartido } from "@/lib/data-analisis/leer";
import { num, percentil } from "@/lib/opta";
import { METRICAS_OPTA } from "@/lib/opta-nombres";

import { pasaGrupo, type EquipoLiga, type FilaOpta, type FiltroGrupo, type Grupo } from "./fuentes";
import type { Fuente } from "./jugadores";

export type MetricaColectiva = { fuente: Fuente; clave: string; inv?: boolean };

export type Comportamiento = {
  clave: string;
  nombre: string;
  /** Qué hace el equipo que va arriba, en una línea («presiona arriba y roba alto»). */
  que: string;
  /** Verbo de la alerta: «Es el que más presiona». */
  lider: string;
  metricas: MetricaColectiva[];
};

const wy = (clave: string, inv = false): MetricaColectiva => ({ fuente: "wyscout", clave, inv });
const op = (clave: string, inv = false): MetricaColectiva => ({ fuente: "opta", clave, inv });

export const COMPORTAMIENTOS: Comportamiento[] = [
  { clave: "presion", nombre: "Presión alta", que: "Deja dar pocos pases al rival y roba lejos de su portería.", lider: "el que más arriba presiona", metricas: [wy("ppda", true), wy("recuperacionesAltas"), op("PPDA", true), op("HighTurnovers"), op("PosWonA3rd")] },
  { clave: "posesion", nombre: "Posesión y elaboración", que: "Tiene el balón y lo hace circular con muchos pases por jugada.", lider: "el que más elabora", metricas: [wy("posesion"), wy("pasesPorPosesion"), op("Poss%"), op("AvgPossPass"), op("Seq9+Pass")] },
  { clave: "directo", nombre: "Juego directo", que: "Busca rápido arriba: balón largo y jugadas que avanzan deprisa.", lider: "el más directo", metricas: [wy("pasesLargos"), wy("longitudPase"), op("LongBall%"), op("DirectSpeed")] },
  { clave: "progresion", nombre: "Progresión", que: "Hace avanzar el balón: pases progresivos y jugadas que llegan al último tercio.", lider: "el que más progresa", metricas: [wy("pasesProgresivos"), wy("pasesUltimoTercio"), op("ProgPass"), op("SeqEndInA3")] },
  { clave: "centros", nombre: "Juego por fuera", que: "Ataca por las bandas y centra mucho.", lider: "el que más centra", metricas: [wy("centros"), op("Crosses"), op("CrossCmp")] },
  { clave: "transicion", nombre: "Transiciones", que: "Corre al robar: contraataques y robos altos que acaban en remate.", lider: "el más peligroso a la contra", metricas: [wy("contras"), wy("contrasRemate"), op("CounterAttack"), op("CounterAttToShot"), op("HighTOEndShot")] },
  { clave: "llegada", nombre: "Llegada y remate", que: "Genera: xG, toques en el área y remates.", lider: "el que más genera", metricas: [wy("xg"), wy("toquesArea"), wy("tiros"), op("ExpG"), op("TouchOpBox"), op("ShtIncBl")] },
  { clave: "solidez", nombre: "Solidez atrás", que: "Concede poco: pocos remates y poco xG en contra.", lider: "el que menos concede", metricas: [wy("xgContra", true), wy("tirosContra", true), op("ExpGAg", true), op("ShotsAg", true)] },
  { clave: "abpFavor", nombre: "Balón parado a favor", que: "Saca rédito del balón parado: remates, ocasiones y xG.", lider: "el más peligroso a balón parado", metricas: [wy("abpRemate"), wy("cornersRemate"), op("xGSetPly"), op("ChncSetPl"), op("GoalSetPly")] },
  { clave: "abpContra", nombre: "Balón parado en contra", que: "Concede poco a balón parado.", lider: "el que menos concede a balón parado", metricas: [op("ChncSetPl|OPP", true), op("GoalSetPly|OPP", true), op("CrnrLost", true)] },
  { clave: "duelos", nombre: "Duelos y juego aéreo", que: "Gana los duelos, en el suelo y por arriba.", lider: "el que más duelos gana", metricas: [wy("duelosGanados"), wy("duelosAereos"), op("Duel%"), op("Aerial%")] },
];

export const COMPORTAMIENTO_POR_CLAVE = new Map(COMPORTAMIENTOS.map((c) => [c.clave, c]));

/* ------------------------------------------------------------------ */
/*  VALORES                                                            */
/* ------------------------------------------------------------------ */

/** Los Team Stats de esta temporada (la del último partido) en la competición principal. */
export function partidosDeLaTemporada(partidos: FilaPartido[]): FilaPartido[] {
  const ultima = partidos.reduce((m, p) => (p.fecha > m ? p.fecha : m), "");
  if (!ultima) return [];
  const temp = temporadaDe(ultima);
  const deTemp = partidos.filter((p) => temporadaDe(p.fecha) === temp);
  const cuenta = new Map<string, number>();
  for (const p of deTemp) cuenta.set(p.competicion, (cuenta.get(p.competicion) ?? 0) + 1);
  const principal = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return deTemp.filter((p) => p.competicion === principal);
}

const esTasaOpta = (a: string) => Boolean(METRICAS_OPTA[a]?.tasa);

/** Valor de Opta por partido (o la tasa). */
export function valorOptaEquipo(f: FilaOpta, a: string): number | null {
  const v = num(f[a]);
  if (v == null) return null;
  if (esTasaOpta(a)) return v;
  const gm = num(f.GM);
  return gm && gm > 0 ? v / gm : null;
}

export const nombreColectiva = (m: MetricaColectiva) =>
  m.fuente === "wyscout" ? (METRICA_POR_KEY.get(m.clave)?.nombre ?? m.clave) : (METRICAS_OPTA[m.clave]?.nombre ?? m.clave);

const coma = (s: string) => s.replace(".", ",");

export function textoColectiva(m: MetricaColectiva, v: number): string {
  if (m.fuente === "wyscout") {
    /*
    | 14/12/2026 (jueces, visual): «Centros laterales 19,8» o «Distancia media de
    | pase 23,0» iban sin unidad. Metros en distancias y longitudes; «por
    | partido» en los recuentos (no en medias, razones ni PPDA).
    */
    const met = METRICA_POR_KEY.get(m.clave);
    const unidad = met?.unidad ?? "decimal";
    const base = formateaWy(v, unidad);
    if (unidad === "porcentaje" || unidad === "minutos") return base;
    const nombre = met?.nombre ?? m.clave;
    if (/distancia|longitud/i.test(nombre)) return `${base} m`;
    if (/ppda|media|promedio|por |intensidad|ritmo|%|índice|edad|altura/i.test(nombre)) return base;
    return `${base} por partido`;
  }
  const d = METRICAS_OPTA[m.clave];
  if (d?.unidad === "porcentaje") return `${coma((v * 100).toFixed(1))} %`;
  /* 14/12/2026 (jueces, segunda vuelta): el formato común, un decimal desde 1 y dos sólo por debajo («7,0», no «7,00»). */
  return coma(v.toFixed(Math.abs(v) >= 1 ? 1 : 2)) + (d?.tasa ? "" : " por partido");
}

/* ------------------------------------------------------------------ */
/*  FICHA DE EQUIPO                                                    */
/* ------------------------------------------------------------------ */

export type LecturaColectiva = {
  metrica: MetricaColectiva;
  nombre: string;
  valor: number;
  texto: string;
  /** Contra su grupo, orientado al comportamiento. */
  percentil: number;
};

export type NotaComportamiento = {
  comportamiento: Comportamiento;
  nota: number;
  lecturas: LecturaColectiva[];
  /** Puesto en su grupo (1 = el que más). */
  puesto: number;
  de: number;
};

export type FichaEquipo = {
  equipo: EquipoLiga;
  partidosWy: number;
  partidosOp: number | null;
  notas: NotaComportamiento[];
};

/**
 * Los comportamientos de cada equipo contra los de su grupo. Un grupo de una
 * fuente con menos de 8 equipos no da percentiles en esa fuente.
 */
export function fichasEquipos(equipos: EquipoLiga[], partidosWy: FilaPartido[], equiposOpta: FilaOpta[]): FichaEquipo[] {
  const temporada = partidosDeLaTemporada(partidosWy);
  const porNombre = new Map<string, FilaPartido[]>();
  for (const p of temporada) porNombre.set(p.equipo, [...(porNombre.get(p.equipo) ?? []), p]);
  const opPorId = new Map(equiposOpta.map((f) => [String(f.teamId ?? ""), f]));

  /* El valor crudo de cada equipo en cada métrica. */
  const crudo = new Map<string, Map<string, number>>();
  const k = (m: MetricaColectiva) => `${m.fuente}:${m.clave}`;
  const metricas = [...new Map(COMPORTAMIENTOS.flatMap((c) => c.metricas).map((m) => [k(m), m])).values()];
  for (const e of equipos) {
    const vals = new Map<string, number>();
    const filasWy = e.nombreWy ? (porNombre.get(e.nombreWy) ?? []) : [];
    const filaOp = e.teamId ? opPorId.get(e.teamId) : undefined;
    for (const m of metricas) {
      let v: number | null = null;
      if (m.fuente === "wyscout") {
        const def = METRICA_POR_KEY.get(m.clave);
        if (def && filasWy.length >= 3) v = valorEnGrupo(def, filasWy, "promedio");
      } else if (filaOp) v = valorOptaEquipo(filaOp, m.clave);
      if (v != null && Number.isFinite(v)) vals.set(k(m), v);
    }
    crudo.set(e.clave, vals);
  }

  /* Muestras por grupo y métrica. */
  const muestra = new Map<string, number[]>();
  for (const e of equipos)
    for (const [mk, v] of crudo.get(e.clave) ?? []) {
      const kk = `${e.grupo}|${mk}`;
      muestra.set(kk, [...(muestra.get(kk) ?? []), v]);
    }

  const fichas: FichaEquipo[] = equipos.map((e) => {
    const vals = crudo.get(e.clave) ?? new Map<string, number>();
    const notas: NotaComportamiento[] = [];
    for (const c of COMPORTAMIENTOS) {
      const lecturas: LecturaColectiva[] = [];
      for (const m of c.metricas) {
        const v = vals.get(k(m));
        const xs = muestra.get(`${e.grupo}|${k(m)}`) ?? [];
        if (v == null || xs.length < 8) continue;
        const p = percentil(v, xs, Boolean(m.inv));
        if (p == null) continue;
        lecturas.push({ metrica: m, nombre: nombreColectiva(m), valor: v, texto: textoColectiva(m, v), percentil: p });
      }
      const porFuente = (["wyscout", "opta"] as const)
        .map((f) => lecturas.filter((l) => l.metrica.fuente === f).map((l) => l.percentil))
        .filter((xs) => xs.length)
        .map((xs) => xs.reduce((s, x) => s + x, 0) / xs.length);
      if (!porFuente.length) continue;
      notas.push({ comportamiento: c, nota: Math.round(porFuente.reduce((s, x) => s + x, 0) / porFuente.length), lecturas, puesto: 0, de: 0 });
    }
    return {
      equipo: e,
      partidosWy: e.nombreWy ? (porNombre.get(e.nombreWy) ?? []).length : 0,
      partidosOp: e.teamId ? num(opPorId.get(e.teamId)?.GM) : null,
      notas,
    };
  });

  /* El puesto de cada uno en su grupo, comportamiento a comportamiento. */
  for (const c of COMPORTAMIENTOS)
    for (const g of [0, 1] as Grupo[]) {
      const conNota = fichas
        .filter((f) => f.equipo.grupo === g)
        .map((f) => ({ f, n: f.notas.find((n) => n.comportamiento.clave === c.clave) }))
        .filter((x): x is { f: FichaEquipo; n: NotaComportamiento } => Boolean(x.n))
        .sort((a, b) => b.n.nota - a.n.nota);
      conNota.forEach((x, i) => {
        x.n.puesto = i + 1;
        x.n.de = conNota.length;
      });
    }

  return fichas.filter((f) => f.notas.length > 0);
}

export const notaDe = (f: FichaEquipo, clave: string) => f.notas.find((n) => n.comportamiento.clave === clave) ?? null;

/* ------------------------------------------------------------------ */
/*  ALERTAS                                                            */
/* ------------------------------------------------------------------ */

export type TipoAlertaEquipo = "lider" | "extremo";

export type AlertaEquipo = {
  id: string;
  tipo: TipoAlertaEquipo;
  ficha: FichaEquipo;
  comportamiento: Comportamiento;
  titulo: string;
  nota: number;
  motivos: LecturaColectiva[];
};

/**
 * Dos clases de aviso:
 * - «Líder»: el primero de su grupo en un comportamiento, con nota 75 o más.
 * - «Extremo»: una métrica en P95 o más de su grupo sin ser el líder de ese
 *   comportamiento (uno por equipo, el más alto).
 */
export function alertasEquipos(fichas: FichaEquipo[], grupo: FiltroGrupo, solo: string = "todos"): AlertaEquipo[] {
  const visibles = fichas.filter((f) => pasaGrupo(f.equipo.grupo, grupo));
  const out: AlertaEquipo[] = [];
  const lideres = new Set<string>();
  for (const c of COMPORTAMIENTOS) {
    if (solo !== "todos" && c.clave !== solo) continue;
    for (const f of visibles) {
      const n = notaDe(f, c.clave);
      if (!n || n.puesto !== 1 || n.nota < 75) continue;
      lideres.add(`${f.equipo.clave}|${c.clave}`);
      out.push({
        id: `lider:${c.clave}:${f.equipo.clave}`,
        tipo: "lider",
        ficha: f,
        comportamiento: c,
        titulo: `${f.equipo.nombre} es ${c.lider} de su grupo`,
        nota: n.nota,
        motivos: [...n.lecturas].sort((a, b) => b.percentil - a.percentil).slice(0, 3),
      });
    }
  }
  for (const f of visibles) {
    const mejor = f.notas
      .filter((n) => (solo === "todos" || n.comportamiento.clave === solo) && !lideres.has(`${f.equipo.clave}|${n.comportamiento.clave}`))
      .flatMap((n) => n.lecturas.map((l) => ({ n, l })))
      .filter((x) => x.l.percentil >= 95)
      .sort((a, b) => b.l.percentil - a.l.percentil)[0];
    if (!mejor) continue;
    out.push({
      id: `extremo:${f.equipo.clave}`,
      tipo: "extremo",
      ficha: f,
      comportamiento: mejor.n.comportamiento,
      titulo: `${f.equipo.nombre}: de lo más alto del grupo en ${mejor.l.nombre.toLowerCase()}`,
      nota: mejor.n.nota,
      motivos: [mejor.l, ...mejor.n.lecturas.filter((l) => l !== mejor.l).sort((a, b) => b.percentil - a.percentil).slice(0, 2)],
    });
  }
  return out.sort((a, b) => (a.tipo === b.tipo ? b.nota - a.nota : a.tipo === "lider" ? -1 : 1));
}

/** Los rasgos de un equipo: sus comportamientos con nota 70 o más, de más a menos. */
export const rasgosDe = (f: FichaEquipo) => f.notas.filter((n) => n.nota >= 70).sort((a, b) => b.nota - a.nota);

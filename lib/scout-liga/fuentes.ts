/*
|--------------------------------------------------------------------------
| SCOUT DE LA LIGA · LAS DOS FUENTES JUNTAS (29/11/2026)
|--------------------------------------------------------------------------
|
| El analista: «una sección que sea scout de la liga y con todos los datos de
| wys y de opta». Aquí se juntan las dos sin pedir nada: funciones puras sobre
| lo que ya baja cada pantalla.
|
| - Wyscout: los «Search results» de toda la categoría (`FilaJugador`, los
|   dos grupos de Primera RFEF, ya por 90′) y los «Team Stats» de nuestro
|   grupo (`FilaPartido`).
| - Opta: `opta:jugadores`, `opta:equipos` y `opta:partidos` (los 40 equipos).
|
| Tres cruces, y los tres sin tabla a mano salvo lo que ya existía:
|
| 1. GRUPOS. Opta trae los dos grupos juntos. Los equipos que se han enfrentado
|    están en el mismo grupo (componentes conexas sobre `opta:partidos`, la
|    misma regla que `lib/sala/liga.ts`); el grupo 0 es el del Castilla. Sin
|    Opta, el grupo del Castilla son los equipos de los «Team Stats» de
|    Wyscout de esta temporada y el resto, el otro.
| 2. EQUIPOS. Wyscout escribe «Atlético Madrid B» y Opta «Atlético
|    Madrileño»: `casaEquipo` de `lib/opta-eventos.ts`, que ya ata esos
|    nombres para el resto de la app.
| 3. JUGADORES, dentro de cada equipo y uno a uno: nombre idéntico, luego
|    apellido con la misma inicial, luego una palabra larga en común
|    (`mismaPersona`). Las equivalencias de `EQUIVALENCIAS_JUGADOR` (Lamini,
|    Mesonero) entran por `nombreCanonico`. Si dos reclaman la misma ficha, no
|    se le da a ninguno (la lección del Antequera en /rivals), y si las dos
|    edades se separan más de un año, tampoco.
*/

import type { FilaJugador } from "@/lib/data-analisis/leer";
import { puestoDe, type Puesto } from "@/lib/data-analisis/individual";
import { nombreCanonico } from "@/lib/data-analisis/nombres";
import { CASTILLA_OPTA, num, type Celda } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";

export type FilaOpta = Record<string, Celda>;

/** 0 = el grupo del Castilla; 1 = el otro. */
export type Grupo = 0 | 1;

export const NOMBRE_GRUPO: Record<Grupo, string> = { 0: "Grupo del Castilla", 1: "El otro grupo" };
export const CORTO_GRUPO: Record<Grupo, string> = { 0: "Nuestro grupo", 1: "Otro grupo" };

export type FiltroGrupo = "nuestro" | "otro" | "ambos";

export const pasaGrupo = (g: Grupo, f: FiltroGrupo) => f === "ambos" || (f === "nuestro" ? g === 0 : g === 1);

export const CASTILLA_WY = "Real Madrid Castilla";

/* ------------------------------------------------------------------ */
/*  GRUPOS                                                             */
/* ------------------------------------------------------------------ */

/** teamId de Opta → su grupo (0 = el del Castilla), por quién ha jugado con quién. */
export function gruposDeOpta(partidos: FilaOpta[]): Map<string, Grupo> {
  const padre = new Map<string, string>();
  const raiz = (x: string): string => {
    let r = x;
    while (padre.get(r) !== r) r = padre.get(r) ?? r;
    padre.set(x, r);
    return r;
  };
  const porPartido = new Map<string, Set<string>>();
  for (const f of partidos) {
    const p = String(f.partido ?? "");
    const t = String(f.teamId ?? "");
    if (!p || !t) continue;
    if (!padre.has(t)) padre.set(t, t);
    const s = porPartido.get(p) ?? new Set<string>();
    s.add(t);
    porPartido.set(p, s);
  }
  for (const s of porPartido.values()) {
    const [a, ...resto] = [...s];
    for (const b of resto) {
      const ra = raiz(a);
      const rb = raiz(b);
      if (ra !== rb) padre.set(ra, rb);
    }
  }
  const nuestra = padre.has(CASTILLA_OPTA) ? raiz(CASTILLA_OPTA) : null;
  const out = new Map<string, Grupo>();
  for (const t of padre.keys()) out.set(t, nuestra !== null && raiz(t) === nuestra ? 0 : 1);
  return out;
}

/* ------------------------------------------------------------------ */
/*  EQUIPOS                                                            */
/* ------------------------------------------------------------------ */

export type EquipoLiga = {
  /** Clave estable: el teamId de Opta o, sin él, «wy:<nombre>». */
  clave: string;
  /** Cómo se escribe en pantalla (el de Wyscout, que es el que usa el resto de la app). */
  nombre: string;
  nombreWy: string | null;
  nombreOpta: string | null;
  teamId: string | null;
  grupo: Grupo;
  esCastilla: boolean;
};

/**
 * Los equipos de la categoría con sus dos nombres y su grupo.
 *
 * `delGrupoWy` son los equipos de los «Team Stats» de Wyscout de esta
 * temporada en la competición principal: el respaldo del grupo cuando Opta no
 * ha llegado o no casa el nombre.
 */
export function equiposDeLaLiga(
  nombresWy: string[],
  equiposOpta: { teamId: string; equipo: string }[],
  grupos: Map<string, Grupo>,
  delGrupoWy: Set<string>,
): EquipoLiga[] {
  const porClave = new Map<string, EquipoLiga>();
  for (const e of equiposOpta) {
    const esCastilla = e.teamId === CASTILLA_OPTA;
    porClave.set(e.teamId, {
      clave: e.teamId,
      nombre: esCastilla ? CASTILLA_WY : e.equipo,
      nombreWy: null,
      nombreOpta: e.equipo,
      teamId: e.teamId,
      grupo: grupos.get(e.teamId) ?? 1,
      esCastilla,
    });
  }
  for (const n of [...new Set(nombresWy)].filter(Boolean)) {
    const id = equiposOpta.length ? casaEquipo(n, equiposOpta) : null;
    const ya = id ? porClave.get(id) : null;
    if (ya && !ya.nombreWy) {
      ya.nombreWy = n;
      ya.nombre = n;
      if (!grupos.has(ya.clave)) ya.grupo = delGrupoWy.has(n) ? 0 : 1;
      continue;
    }
    const esCastilla = n === CASTILLA_WY;
    porClave.set(`wy:${n}`, {
      clave: `wy:${n}`,
      nombre: n,
      nombreWy: n,
      nombreOpta: null,
      teamId: null,
      grupo: esCastilla || delGrupoWy.has(n) ? 0 : 1,
      esCastilla,
    });
  }
  return [...porClave.values()].sort((a, b) => a.grupo - b.grupo || a.nombre.localeCompare(b.nombre, "es"));
}

/* ------------------------------------------------------------------ */
/*  JUGADORES                                                          */
/* ------------------------------------------------------------------ */

/** Opta → los seis puestos de DATA (los mismos que `puestoDe` de Wyscout). */
export function puestoDeOpta(puesto: Celda | undefined): Puesto | null {
  const p = String(puesto ?? "");
  if (!p) return null;
  if (p === "Goalkeeper") return "POR";
  if (/Centre Back|Central Defender/.test(p)) return "CEN";
  if (/Back$/.test(p)) return "LAT";
  if (/Defensive Midfielder|Central Midfielder/.test(p)) return "MED";
  if (/Attacking Midfielder|Winger|Left Midfielder|Right Midfielder/.test(p)) return "BAN";
  if (/Forward|Striker/.test(p)) return "DEL";
  return null;
}

export type JugadorLiga = {
  id: string;
  nombre: string;
  equipo: EquipoLiga;
  puesto: Puesto;
  /** La sigla de Wyscout («LB, LWB») o el puesto de Opta, tal cual. */
  posicion: string;
  /** Edad de Wyscout (columna «Edad» de los Search results); sin ella, la de Opta («Age»). */
  edad: number | null;
  /** Los minutos de la fuente que más tenga. */
  minutos: number;
  wy: FilaJugador | null;
  op: FilaOpta | null;
};

const sinAcentos = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const claveNombre = (s: string) =>
  sinAcentos(nombreCanonico(String(s ?? "")))
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** 3 idéntico, 2 apellido e inicial, 1 una palabra larga en común, 0 nada. */
export function parecidoNombre(a: string, b: string): number {
  const x = claveNombre(a);
  const y = claveNombre(b);
  if (!x || !y) return 0;
  if (x === y) return 3;
  const px = x.split(" ");
  const py = y.split(" ");
  const ux = px[px.length - 1];
  const uy = py[py.length - 1];
  if (ux.length >= 3 && ux === uy && px[0][0] === py[0][0]) return 2;
  const largas = new Set(px.filter((p) => p.length >= 5));
  return py.some((p) => p.length >= 5 && largas.has(p)) ? 1 : 0;
}

const edadOpta = (f: FilaOpta) => {
  const e = num(f.Age);
  return e != null && e > 0 ? Math.round(e) : null;
};

/** Uno a uno dentro de un equipo: devuelve los pares [índice Wyscout, índice Opta]. */
export function emparejaEquipo(wy: FilaJugador[], op: FilaOpta[]): [number, number][] {
  const pares: [number, number][] = [];
  const usadoW = new Set<number>();
  const usadoO = new Set<number>();
  const nota = (i: number, j: number) => {
    const n = parecidoNombre(wy[i].jugador, String(op[j].jugador ?? ""));
    if (!n) return 0;
    const ew = wy[i].edad > 0 ? wy[i].edad : null;
    const eo = edadOpta(op[j]);
    if (ew != null && eo != null && Math.abs(ew - eo) > 1) return 0;
    return n;
  };
  for (const nivel of [3, 2, 1]) {
    const candW = new Map<number, number[]>();
    const candO = new Map<number, number[]>();
    wy.forEach((_, i) => {
      if (usadoW.has(i)) return;
      op.forEach((__, j) => {
        if (usadoO.has(j) || nota(i, j) !== nivel) return;
        candW.set(i, [...(candW.get(i) ?? []), j]);
        candO.set(j, [...(candO.get(j) ?? []), i]);
      });
    });
    for (const [i, js] of candW) {
      if (js.length !== 1) continue;
      const j = js[0];
      if ((candO.get(j) ?? []).length !== 1) continue;
      pares.push([i, j]);
      usadoW.add(i);
      usadoO.add(j);
    }
  }
  return pares;
}

const abreviado = (s: string) => /^\p{L}\.\s/u.test(s.trim());

/**
 * Wyscout (temporada actual) y Opta, en una lista de jugadores.
 *
 * Wyscout repite a alguno (dos descargas): gana la fila de más minutos, que es
 * la más reciente. Los que sólo están en una fuente entran con esa.
 */
export function cruzaJugadores(wyTodos: FilaJugador[], op: FilaOpta[], equipos: EquipoLiga[]): JugadorLiga[] {
  const porWy = new Map<string, EquipoLiga>();
  const porId = new Map<string, EquipoLiga>();
  for (const e of equipos) {
    if (e.nombreWy) porWy.set(e.nombreWy, e);
    if (e.teamId) porId.set(e.teamId, e);
  }

  /* Wyscout: esta temporada, uno por nombre y equipo. */
  const unicos = new Map<string, FilaJugador>();
  for (const j of wyTodos) {
    if (j.temporada !== "actual") continue;
    const k = `${j.equipo}|${j.jugador}`;
    const ya = unicos.get(k);
    if (!ya || j.minutos > ya.minutos) unicos.set(k, j);
  }

  const wyPor = new Map<string, FilaJugador[]>();
  for (const j of unicos.values()) {
    const e = porWy.get(j.equipo);
    if (!e) continue;
    wyPor.set(e.clave, [...(wyPor.get(e.clave) ?? []), j]);
  }
  const opPor = new Map<string, FilaOpta[]>();
  for (const f of op) {
    const e = porId.get(String(f.teamId ?? ""));
    if (!e) continue;
    opPor.set(e.clave, [...(opPor.get(e.clave) ?? []), f]);
  }

  const out: JugadorLiga[] = [];
  for (const e of equipos) {
    const ws = wyPor.get(e.clave) ?? [];
    const os = opPor.get(e.clave) ?? [];
    const pares = emparejaEquipo(ws, os);
    const deW = new Map(pares.map(([i, j]) => [i, j]));
    const conO = new Set(pares.map(([, j]) => j));
    const mete = (w: FilaJugador | null, o: FilaOpta | null) => {
      const puesto = w ? puestoDe(w.posicion) : puestoDeOpta(o?.puesto);
      if (!puesto) return;
      const nw = w?.jugador ?? "";
      const no = String(o?.jugador ?? "");
      const nombre = nw && !(abreviado(nw) && no) ? nw : no || nw;
      out.push({
        id: o?.playerId ? `op:${o.playerId}` : `wy:${e.clave}|${nw}`,
        nombre,
        equipo: e,
        puesto,
        posicion: w?.posicion || String(o?.puesto ?? ""),
        edad: w && w.edad > 0 ? w.edad : o ? edadOpta(o) : null,
        minutos: Math.max(w?.minutos ?? 0, num(o?.Min) ?? 0),
        wy: w,
        op: o,
      });
    };
    ws.forEach((w, i) => mete(w, deW.has(i) ? os[deW.get(i)!] : null));
    os.forEach((o, j) => {
      if (!conO.has(j)) mete(null, o);
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  EDAD                                                               */
/* ------------------------------------------------------------------ */

export type FiltroEdad = "todas" | "sub21" | "sub23" | "resto";

/** Las mismas que la Comparativa con la categoría: 21 años o menos, 23 o menos, el resto (24 o más). */
export const FILTROS_EDAD: { key: FiltroEdad; label: string }[] = [
  { key: "todas", label: "Todas las edades" },
  { key: "sub21", label: "Sub-21 (21 o menos)" },
  { key: "sub23", label: "Sub-23 (23 o menos)" },
  { key: "resto", label: "24 años o más" },
];

export const pasaEdad = (edad: number | null, f: FiltroEdad) =>
  f === "todas" || (edad != null && (f === "sub21" ? edad <= 21 : f === "sub23" ? edad <= 23 : edad >= 24));

/** La franja de un jugador, exclusiva: «Sub-21», «Sub-23» (22-23) o nada. */
export const franjaDe = (edad: number | null): "Sub-21" | "Sub-23" | null =>
  edad == null ? null : edad <= 21 ? "Sub-21" : edad <= 23 ? "Sub-23" : null;

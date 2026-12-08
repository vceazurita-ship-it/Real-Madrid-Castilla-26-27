/**
 * LAS RESPUESTAS CON CIFRA DEL BUSCADOR (Ctrl+K), 08/12/2026.
 *
 * Regla de los jueces: **una sola cifra**. La respuesta de la paleta lee EL
 * MISMO dato que el bloque al que lleva, con la misma cuenta, y dice su base
 * (partidos o minutos), su fuente y hasta cuándo llega:
 *
 *   - goleadores de un rival → `rivals:informe` con `vistazoDe` y
 *     `baseGoleadores` (lib/rivals/vistazo.ts), lo mismo que «Quién marca sus
 *     goles» de /rivals;
 *   - posesión → `opta:posesion-liga`, lo mismo que «Posesión por zonas»;
 *   - PPDA y xG concedido → `cifraEquipo` (lib/cifras-equipo.ts) sobre
 *     opta:equipos/partidos, la cifra que manda en el área del rival;
 *   - córners y balón parado de un equipo → la fila de temporada de
 *     opta:equipos;
 *   - GPS, rupturas y presión tras pérdida → `condicional:partido:<id>` del
 *     último partido, con las cuentas de /condicional;
 *   - valoraciones y minutos → `/api/ratings/load` con `summarizeAll`
 *     (lib/ratings/compute.ts), lo de /ratings;
 *   - el último partido → el calendario del Castilla (`alrededorDe`).
 *
 * Aquí no se baja nada: las fuentes se pasan (`Fuentes`). En el navegador las
 * pone la paleta (lib/busqueda/fuentes-navegador.ts, con las mismas cachés de
 * cada pantalla); en la prueba (scripts/buscador-prueba.mjs), copias locales.
 * Lo que no tiene dato no se contesta: `null` y no sale la tarjeta.
 */

import { cifraEquipo, equipoOpta, type TablasOpta } from "@/lib/cifras-equipo";
import { alrededorDe, type PartidoCastilla } from "@/lib/castilla/calendario";
import type { IndiceCondicional, PartidoCondicional } from "@/lib/condicional";
import type { DocPosesionLiga } from "@/lib/data-analisis/posesion-secuencias";
import { idVigente } from "@/lib/fichajes";
import { aObjetos, num } from "@/lib/opta";
import { gruposDe } from "@/lib/opta-analisis";
import { casaEquipo } from "@/lib/opta-eventos";
import { summarizeAll, temporadaQueCuenta } from "@/lib/ratings/compute";
import type { RatingsSeason } from "@/lib/ratings/types";
import { findInforme, type InformeDoc } from "@/lib/rivals/informe";
import { baseGoleadores, vistazoDe } from "@/lib/rivals/vistazo";

import type { Respuesta } from "./interprete";
import { pliega } from "./vocabulario";

/* ------------------------------------------------------------------ */
/*  LO QUE SE PIDE                                                     */
/* ------------------------------------------------------------------ */

export type Pedido =
  /** `equipo`: el nombre de la hoja de rivales (el de /rivals); `respaldo`: los de Wyscout, sólo si no es rival. */
  | { tipo: "goleadores"; equipo: string; nombre: string; href: string; respaldo: [string, number][]; wyHasta: string }
  | { tipo: "posesion" | "ppda" | "xgContra" | "corners" | "abp"; equipo: string; nombre: string; href: string }
  | { tipo: "presionTras"; href: string }
  /** `jugador`: lo escrito (apellido o nombre), plegado. */
  | { tipo: "gps" | "rupturas"; jugador: string; nombre: string; href: string }
  /** `id`: el de la hoja JUGADORES (JUG-XX). */
  | { tipo: "valoraciones" | "minutos"; id: string; nombre: string; href: string }
  | { tipo: "ultimoPartido"; href: string };

export type Fuentes = {
  informe: () => Promise<InformeDoc | null>;
  opta: () => Promise<TablasOpta | null>;
  posesionLiga: () => Promise<DocPosesionLiga | null>;
  condicionalIndice: () => Promise<IndiceCondicional | null>;
  condicionalPartido: (id: string) => Promise<PartidoCondicional | null>;
  ratings: () => Promise<RatingsSeason | null>;
  calendario: () => Promise<PartidoCastilla[]>;
  /** El instante de la pregunta (nunca en el render). */
  ahora: () => number;
};

/** Lo que identifica un pedido (para no resolverlo dos veces). */
export const firmaPedido = (p: Pedido) => JSON.stringify(p);

/** Qué se está buscando, para el rótulo mientras llega. */
export const QUE_SE_BUSCA: Record<Pedido["tipo"], string> = {
  goleadores: "Buscando sus goleadores en la ficha del rival…",
  posesion: "Buscando su posesión en Opta…",
  ppda: "Buscando su PPDA en Opta…",
  xgContra: "Buscando el xG concedido en Opta…",
  corners: "Buscando los córners en Opta…",
  abp: "Buscando su balón parado en Opta…",
  presionTras: "Buscando la presión tras pérdida del último partido…",
  gps: "Buscando su GPS del último partido…",
  rupturas: "Buscando sus rupturas del último partido…",
  valoraciones: "Buscando sus notas…",
  minutos: "Buscando sus minutos…",
  ultimoPartido: "Buscando el último partido…",
};

/* ------------------------------------------------------------------ */
/*  FORMATO: un decimal y coma                                         */
/* ------------------------------------------------------------------ */

const uno = (v: number) => v.toFixed(1).replace(".", ",");
const pct = (a: number, b: number) => (b > 0 ? `${uno((a / b) * 100)} %` : "");
const miles = (v: number) => Math.round(v).toLocaleString("es-ES");
const ddmm = (iso: string) => {
  const m = String(iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : "";
};
const partidos = (n: number) => `${n} ${n === 1 ? "partido" : "partidos"}`;
/** «del Castilla», «de Real Zaragoza». */
const de = (nombre: string) => (nombre === "Castilla" ? "del Castilla" : `de ${nombre}`);

/* ------------------------------------------------------------------ */
/*  OPTA: la fila de temporada de un equipo                            */
/* ------------------------------------------------------------------ */

type FilaOpta = Record<string, unknown>;

function deOpta(tablas: TablasOpta, nombre: string) {
  const id = equipoOpta(nombre, tablas);
  if (!id) return null;
  const equipos = aObjetos(tablas.equipos) as FilaOpta[];
  const fila = equipos.find((f) => String(f.teamId ?? "") === id) ?? null;
  if (!fila) return null;
  const suyos = (aObjetos(tablas.partidos) as FilaOpta[]).filter((f) => String(f.teamId ?? "") === id);
  const hasta = suyos.reduce((a, f) => (String(f.fecha ?? "") > a ? String(f.fecha ?? "") : a), "");
  const grupos = gruposDe(tablas.partidos);
  const delGrupo = equipos.filter((f) => grupos.get(String(f.teamId ?? "")) === grupos.get(id));
  const n = (f: FilaOpta, col: string) => num(f[col] as never);
  /** El puesto de `col` en su grupo (1 = el que más, o el que menos con `menos`); por partido si es un total. */
  const puesto = (col: string, menos = false, total = true) => {
    const porPartido = (f: FilaOpta) => {
      const v = n(f, col);
      const gm = n(f, "GM");
      if (v == null) return null;
      if (!total) return v;
      return !gm ? null : v / gm;
    };
    const suyo = porPartido(fila);
    const todos = delGrupo.map(porPartido).filter((v): v is number => v != null);
    if (suyo == null || todos.length < 8) return null;
    return { n: 1 + todos.filter((v) => (menos ? v < suyo : v > suyo)).length, de: todos.length };
  };
  return { id, fila, gm: n(fila, "GM") ?? 0, hasta, n: (col: string) => n(fila, col), puesto };
}

/* ------------------------------------------------------------------ */
/*  CONDICIONAL: el último partido con GPS                             */
/* ------------------------------------------------------------------ */

async function ultimoCondicional(f: Fuentes) {
  const indice = await f.condicionalIndice();
  const fila = [...(indice?.partidos ?? [])].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0];
  if (!fila) return null;
  const doc = await f.condicionalPartido(fila.partido);
  return doc ? { fila, doc } : null;
}

const elPartido = (doc: PartidoCondicional) => `${doc.jornada ? `J${doc.jornada} ` : ""}vs ${doc.rival}`;

function jugadorCondicional(doc: PartidoCondicional, escrito: string) {
  const ws = pliega(escrito).split(" ").filter(Boolean);
  const idx = doc.jugadores.findIndex((j) => {
    const suyas = new Set(pliega(j.nombre).split(" "));
    return ws.every((w) => suyas.has(w));
  });
  return idx >= 0 ? { idx, j: doc.jugadores[idx] } : null;
}

const hrefCondicional = (params: Record<string, string>) => `/condicional?${new URLSearchParams(params).toString()}`;

/* ------------------------------------------------------------------ */
/*  EL RESOLUTOR                                                       */
/* ------------------------------------------------------------------ */

export async function resuelve(p: Pedido, f: Fuentes): Promise<Respuesta | null> {
  try {
    switch (p.tipo) {
      case "goleadores": {
        const doc = await f.informe();
        const vistazo = vistazoDe(findInforme(doc, p.equipo), null);
        if (vistazo?.goleadores.length) {
          const base = baseGoleadores(vistazo);
          return {
            titulo: `Quién marca los goles ${de(p.nombre)}`,
            lineas: [...vistazo.goleadores.map((g, i) => `${i + 1}. ${g.nombre} · ${g.goles} ${g.goles === 1 ? "gol" : "goles"}`), ...(base ? [base] : [])],
            fuente: "Ficha del rival · BeSoccer y Opta (la misma cifra que «Quién marca sus goles»)",
            href: p.href,
          };
        }
        /* Sin ficha de rival (el otro grupo): Wyscout, con su base exacta. */
        if (!p.respaldo.length) return null;
        return {
          titulo: `Quién marca los goles ${de(p.nombre)}`,
          lineas: p.respaldo.map(([n, g], i) => `${i + 1}. ${n} · ${g} ${g === 1 ? "gol" : "goles"}`),
          fuente: `Wyscout · goles de liga de cada jugador (Player Stats), hasta el ${ddmm(p.wyHasta)}`,
          href: p.href,
        };
      }

      case "posesion": {
        const doc = await f.posesionLiga();
        const lista = (doc?.equipos ?? []).filter((e) => e.cuotaTotal != null);
        const id = doc ? casaEquipo(p.nombre, lista.map((e) => ({ teamId: e.teamId, equipo: e.nombre }))) : null;
        const e = lista.find((x) => x.teamId === id);
        if (doc && e && e.cuotaTotal != null) {
          /* La misma cuenta que «Tiene el balón el … del tiempo: n.º de 40» de Posesión por zonas. */
          const otros = lista.filter((x) => x.teamId !== e.teamId);
          const puesto = otros.filter((x) => (x.cuotaTotal as number) > (e.cuotaTotal as number)).length + 1;
          const s = e.secuencias;
          return {
            titulo: `Posesión ${de(p.nombre)}`,
            lineas: [
              `Tiene el balón el ${uno(e.cuotaTotal * 100)} % del tiempo: ${puesto}.º de ${otros.length + 1} en posesión`,
              ...(s ? [`${uno(s.porPartido)} posesiones por partido, de ${uno(s.seg)} s y ${uno(s.pases)} pases de media`] : []),
              `${partidos(e.partidos)} de esta temporada`,
            ],
            fuente: `Opta, evento a evento · actualizado el ${ddmm(doc.actualizado)}`,
            href: p.href,
          };
        }
        /* Sin el documento de la categoría: la posesión de Opta por pases, dicha como tal. */
        const tablas = await f.opta();
        const o = tablas ? deOpta(tablas, p.nombre) : null;
        const bruto = o?.n("Poss%");
        if (!o || bruto == null) return null;
        /* Opta lo da como fracción (0,56) o como porcentaje (56): se dice en %. */
        const v = bruto <= 1 ? bruto * 100 : bruto;
        const pu = o.puesto("Poss%", false, false);
        return {
          titulo: `Posesión ${de(p.nombre)}`,
          lineas: [`${uno(v)} % de los pases del partido${pu ? ` · ${pu.n}.º de ${pu.de} de su grupo` : ""}`, `${partidos(o.gm)}, hasta el ${ddmm(o.hasta)}`],
          fuente: "Opta · parte de los pases (no del tiempo con balón)",
          href: p.href,
        };
      }

      case "ppda": {
        const tablas = await f.opta();
        const c = tablas ? cifraEquipo("ppda", p.nombre, { opta: tablas }) : null;
        const o = tablas ? deOpta(tablas, p.nombre) : null;
        if (!c || c.fuente !== "opta") return null;
        return {
          titulo: `Presión ${de(p.nombre)} (PPDA)`,
          lineas: [
            `PPDA ${uno(c.valor)}: deja dar ${uno(c.valor)} pases al rival por cada acción defensiva suya (menos = presiona más)`,
            `${c.puesto ? `${c.puesto}.º de ${c.de} de su grupo en presión` : `${c.de} equipos en su grupo`}${c.mediana != null ? ` · mediana ${uno(c.mediana)}` : ""}`,
            `${partidos(c.partidos)}${o?.hasta ? `, hasta el ${ddmm(o.hasta)}` : ""}`,
          ],
          fuente: "Opta · PPDA de la temporada (cociente de las sumas)",
          href: p.href,
        };
      }

      case "xgContra": {
        const tablas = await f.opta();
        const c = tablas ? cifraEquipo("xgContra", p.nombre, { opta: tablas }) : null;
        const o = tablas ? deOpta(tablas, p.nombre) : null;
        if (!c || c.fuente !== "opta") return null;
        const golesAbp = o?.n("GoalSetPly|OPP");
        const ocasionesAbp = o?.n("ChncSetPl|OPP");
        return {
          titulo: `xG concedido · ${p.nombre}`,
          lineas: [
            `${uno(c.valor)} por partido${c.puesto ? ` · ${c.puesto}.º de ${c.de} de su grupo (1.º = el que menos concede)` : ""}${c.mediana != null ? ` · mediana ${uno(c.mediana)}` : ""}`,
            ...(golesAbp != null ? [`A balón parado: ${golesAbp} ${golesAbp === 1 ? "gol encajado" : "goles encajados"}${ocasionesAbp != null ? ` y ${ocasionesAbp} ocasiones concedidas` : ""} (sin penaltis)`] : []),
            `${partidos(c.partidos)}${o?.hasta ? `, hasta el ${ddmm(o.hasta)}` : ""}`,
          ],
          fuente: "Opta · xG de los remates del rival",
          href: p.href,
        };
      }

      case "corners": {
        const tablas = await f.opta();
        const o = tablas ? deOpta(tablas, p.nombre) : null;
        const lanzados = o?.n("Corners");
        if (!o || lanzados == null || !o.gm) return null;
        const aRemate = o.n("CrnrsLeadingShot");
        const goles = o.n("GoalCrnrs");
        const xg = o.n("xGCrnrs");
        const contra = o.n("CrnrLost");
        const golesContra = o.n("GoalCrnrs|OPP");
        return {
          titulo: `Córners ${de(p.nombre)}`,
          lineas: [
            `A favor: ${lanzados} lanzados (${uno(lanzados / o.gm)} por partido)${aRemate != null ? ` · ${aRemate} acaban en remate (${pct(aRemate, lanzados)})` : ""}`,
            ...(goles != null ? [`${goles} ${goles === 1 ? "gol" : "goles"} de córner${xg != null ? ` · xG de córner ${uno(xg)}` : ""}`] : []),
            ...(contra != null ? [`En contra: ${contra} concedidos${golesContra != null ? ` · ${golesContra} ${golesContra === 1 ? "gol encajado" : "goles encajados"}` : ""}`] : []),
            `${partidos(o.gm)}, hasta el ${ddmm(o.hasta)}`,
          ],
          fuente: "Opta · temporada de liga",
          href: p.href,
        };
      }

      case "abp": {
        const tablas = await f.opta();
        const o = tablas ? deOpta(tablas, p.nombre) : null;
        const goles = o?.n("GoalSetPly");
        if (!o || goles == null || !o.gm) return null;
        const xg = o.n("xGSetPly");
        const golesContra = o.n("GoalSetPly|OPP");
        const ocasionesContra = o.n("ChncSetPl|OPP");
        const pu = xg != null ? o.puesto("xGSetPly") : null;
        return {
          titulo: `Balón parado ${de(p.nombre)}`,
          lineas: [
            `A favor: ${goles} ${goles === 1 ? "gol" : "goles"}${xg != null ? ` · xG ${uno(xg)} (${uno(xg / o.gm)} por partido)` : ""}${pu ? ` · ${pu.n}.º de ${pu.de} de su grupo en xG` : ""}`,
            ...(golesContra != null ? [`En contra: ${golesContra} ${golesContra === 1 ? "gol encajado" : "goles encajados"}${ocasionesContra != null ? ` · ${ocasionesContra} ocasiones concedidas` : ""}`] : []),
            `${partidos(o.gm)}, hasta el ${ddmm(o.hasta)} · sin penaltis`,
          ],
          fuente: "Opta · córner, falta y saque de banda",
          href: p.href,
        };
      }

      case "presionTras": {
        const u = await ultimoCondicional(f);
        const acc = u?.doc.acciones;
        if (!u || !acc) return null;
        const perd = acc.presionTrasPerdida.perdidas;
        const conDos = perd.filter((x) => x[5].length >= 2);
        const nMenos = perd.length - conDos.length;
        const rc = conDos.filter((x) => x[4] != null).length;
        const rs = perd.filter((x) => x[5].length < 2 && x[4] != null).length;
        return {
          titulo: `Presión tras pérdida · ${elPartido(u.doc)}`,
          lineas: [
            `${conDos.length} de ${perd.length} pérdidas en juego con 2 o más de los nuestros encima en 5 s (${pct(conDos.length, perd.length)})`,
            `Con 2 o más encima robamos en 8 s ${rc} de ${conDos.length} (${pct(rc, conDos.length)}); con menos, ${rs} de ${nMenos} (${pct(rs, nMenos)})`,
          ],
          fuente: `GPS (Catapult) y Opta · partido del ${ddmm(u.doc.fecha)}`,
          href: hrefCondicional({ partido: u.doc.partido, vista: "acciones", tipo: "presion" }),
        };
      }

      case "gps":
      case "rupturas": {
        const u = await ultimoCondicional(f);
        const quien = u ? jugadorCondicional(u.doc, p.jugador) : null;
        if (!u || !quien || !quien.j.jugo) return null;
        const { idx, j } = quien;
        if (p.tipo === "rupturas") {
          const rup = (u.doc.acciones?.lista ?? []).filter((x) => x[0] === "R" && x[1] === idx);
          const ok = rup.filter((x) => (x[12] & 3) !== 0).length;
          const umbral = u.doc.reglas?.hsr ?? 19.8;
          return {
            titulo: `Rupturas de ${j.nombre} · ${elPartido(u.doc)}`,
            lineas: [
              `${rup.length} ${rup.length === 1 ? "ruptura" : "rupturas"} (carreras a la espalda a más de ${uno(umbral)} km/h)${rup.length ? ` · ${ok} con un pase hacia él (${pct(ok, rup.length)})` : ""}`,
              ...(j.momentos ? [`En ${Math.round(j.momentos.total.min)}′ jugados`] : []),
            ],
            fuente: `GPS (Catapult) y Opta · partido del ${ddmm(u.doc.fecha)}`,
            href: hrefCondicional({ partido: u.doc.partido, vista: "acciones", jugador: j.playerId, tipo: "rupturas" }),
          };
        }
        const t = j.momentos?.total;
        const href = hrefCondicional({ partido: u.doc.partido, vista: "jugador", jugador: j.playerId });
        if (!t) return null;
        return {
          titulo: `GPS de ${j.nombre} · ${elPartido(u.doc)}`,
          lineas: j.fiable
            ? [
                `${uno(t.m / 1000)} km en ${Math.round(t.min)}′ (${Math.round(t.mMin)} m/min)`,
                `Carrera rápida (HSR) ${miles(t.hsr)} m · ${t.sprints} sprints · velocidad máxima ${uno(t.vmax)} km/h`,
              ]
            : [`GPS no fiable en este partido${j.motivo ? ` (${j.motivo})` : ""}: no entra en las cuentas`],
          fuente: `GPS (Catapult) · partido del ${ddmm(u.doc.fecha)}`,
          href,
        };
      }

      case "valoraciones":
      case "minutos": {
        const season = await f.ratings();
        if (!season) return null;
        const todos = summarizeAll(temporadaQueCuenta(season));
        const s = todos.get(idVigente(p.id)) ?? todos.get(p.id);
        if (!s) return null;
        const ultimo = s.entries[s.entries.length - 1]?.match;
        if (p.tipo === "valoraciones") {
          if (!s.played || !s.last) return null;
          const l = s.last;
          return {
            titulo: `Valoraciones de ${p.nombre}`,
            lineas: [
              `Media ${uno(s.avg)} en ${partidos(s.played)} con nota`,
              `Última: ${uno(l.entry.rating)} (${l.match.opponent}${l.match.date ? `, ${ddmm(l.match.date)}` : ""})`,
            ],
            fuente: "Valoraciones del cuerpo técnico (las mismas de /ratings)",
            href: p.href,
          };
        }
        const conMinutos = s.entries.filter((e) => (e.entry.minutes || 0) > 0);
        if (!conMinutos.length) return null;
        return {
          titulo: `Minutos de ${p.nombre}`,
          lineas: [`${miles(s.minutes)}′ en ${partidos(conMinutos.length)} (${s.starts} de titular)`, ...(ultimo ? [`Hasta el partido contra ${ultimo.opponent}${ultimo.date ? `, el ${ddmm(ultimo.date)}` : ""}`] : [])],
          fuente: "Valoraciones · minutos de cada partido (Opta)",
          href: p.href,
        };
      }

      case "ultimoPartido": {
        const cal = await f.calendario();
        const ant = alrededorDe(cal, f.ahora()).anterior;
        if (!ant || ant.golesFavor == null || ant.golesContra == null) return null;
        const marcador = ant.lado === "casa" ? `RM Castilla ${ant.golesFavor}-${ant.golesContra} ${ant.rival}` : `${ant.rival} ${ant.golesContra}-${ant.golesFavor} RM Castilla`;
        const r = ant.golesFavor > ant.golesContra ? "Victoria" : ant.golesFavor < ant.golesContra ? "Derrota" : "Empate";
        return {
          titulo: `El último partido · J${ant.jornada}`,
          lineas: [`${marcador} (${r.toLowerCase()}, ${ddmm(ant.cuando)})`, "El informe post, el vídeo y los datos, a un toque"],
          fuente: "Calendario del Castilla (BeSoccer y Opta)",
          href: p.href,
        };
      }
    }
  } catch (error) {
    /* La batería (scripts/buscador-prueba.mjs) lo enseña; en la paleta, sin cifra y ya. */
    if (typeof process !== "undefined" && process.env?.BUSCADOR_DEBUG) console.error(error);
    return null;
  }
  return null;
}

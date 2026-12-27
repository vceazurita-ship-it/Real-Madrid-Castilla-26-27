"use client";

/**
 * DIFICULTAD DEL CALENDARIO (Clasificación, 03/12/2026, idea de X): los cinco
 * últimos y los cinco próximos rivales de cada equipo de la liga, en un mapa
 * de calor de azul (fácil) a blanco (50) y a rojo (difícil).
 *
 * - Lo jugado: los partidos de liga de BeSoccer (`goles:analisis`).
 * - Lo que viene: el calendario de la liga (`lib/quiniela/calendario.ts`, sin
 *   los del Castilla) más el nuestro (`castilla:calendario`); un cruce
 *   local-visitante que ya está entre los jugados no es «próximo» (así los
 *   aplazados siguen pendientes y salen los primeros).
 * - La dificultad de un partido es la fuerza del rival en ese escenario:
 *   sus puntos por partido en casa si vamos a su campo, o fuera si viene al
 *   nuestro (encogidos hacia la media de la liga con 2 partidos), más su
 *   diferencia de xG por partido en Opta (si falta Opta de algún equipo, la
 *   diferencia de goles de BeSoccer para todos). Cada parte se lleva a 0-1
 *   dentro del grupo, se suman a partes iguales y el total se reescala de 0
 *   a 100 entre todos los escenarios del grupo.
 * - La fuerza es la de hoy (toda la temporada), también para lo ya jugado.
 */

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";

import { EtiquetaEquipo, useEscudoDe } from "@/components/data/visual/EtiquetaEquipo";
import { Bloque } from "@/components/ui/kit";
import { useOptaLigero } from "@/hooks/useOptaLigero";
import { clasificacionJusta } from "@/lib/data-analisis/clasificacion-justa";
import type { PartidoGoles } from "@/lib/goles/analisis";
import { CASTILLA_OPTA } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { nombreEquipo } from "@/lib/equipos";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { CALENDARIO } from "@/lib/quiniela/calendario";
import { mismoEquipo } from "@/lib/quiniela/besoccer";
import type { PartidoCastilla } from "@/lib/castilla/calendario";

const NOSOTROS = /castilla/i;
const TRAMO = 5;
/** Partidos «de la media» que se suman a los puntos por partido en casa y fuera. */
const ENCOGE = 2;

type Celda = { rival: string; enCasa: boolean; jornada: number; dificultad: number };
type Fila = { equipo: string; nuestro: boolean; pasados: Celda[]; proximos: Celda[]; mediaPasados: number | null; mediaProximos: number | null };

const media = (cs: Celda[]) => (cs.length ? cs.reduce((s, c) => s + c.dificultad, 0) / cs.length : null);

/** Azul (0) → blanco (50) → rojo (100). */
function colorDe(d: number) {
  const t = Math.max(0, Math.min(100, d)) / 50;
  const mezcla = (a: number[], f: number) => a.map((v) => Math.round(255 + (v - 255) * f));
  const [r, g, b] = t <= 1 ? mezcla([37, 99, 235], 1 - t) : mezcla([220, 38, 38], t - 1);
  return { fondo: `rgb(${r} ${g} ${b})`, tinta: Math.abs(d - 50) > 32 ? "#FFFFFF" : "#0B0F14" };
}

export function DificultadCalendario({ partidos, calendario, proximoRival }: { partidos: PartidoGoles[]; calendario: PartidoCastilla[]; proximoRival?: string | null }) {
  const { opta } = useOptaLigero();
  const escudoDe = useEscudoDe();

  const datos = useMemo(() => {
    const nombres = [...new Set(partidos.flatMap((p) => [p.local, p.visitante]))];
    if (nombres.length < 4) return null;
    const cache = new Map<string, string | null>();
    const canon = (n: string) => {
      if (cache.has(n)) return cache.get(n)!;
      const c = nombres.includes(n)
        ? n
        : NOSOTROS.test(n)
          ? nombres.find((x) => NOSOTROS.test(x)) ?? null
          : nombres.find((x) => !NOSOTROS.test(x) && (mismoClub(x, n) || mismoClub(nombreEquipo(x), nombreEquipo(n)))) ??
            /* «Juventud de Torremolinos CF» (quiniela) frente a «Juventud Torremolinos» (BeSoccer). */
            nombres.find((x) => !NOSOTROS.test(x) && mismoEquipo(x, n)) ??
            null;
      cache.set(n, c);
      return c;
    };

    /* Puntos por partido en casa y fuera, y diferencia de goles por partido. */
    const casa = new Map<string, { pts: number; pj: number }>();
    const fuera = new Map<string, { pts: number; pj: number }>();
    const dg = new Map<string, { d: number; pj: number }>();
    const suma = <T extends { pj: number }>(m: Map<string, T>, k: string, vacio: T, f: (x: T) => void) => {
      const x = m.get(k) ?? { ...vacio };
      f(x);
      x.pj++;
      m.set(k, x);
    };
    let ptsCasa = 0;
    let ptsFuera = 0;
    const jugado = new Set<string>();
    for (const p of partidos) {
      const pl = p.gl > p.gv ? 3 : p.gl === p.gv ? 1 : 0;
      const pv = p.gv > p.gl ? 3 : p.gl === p.gv ? 1 : 0;
      ptsCasa += pl;
      ptsFuera += pv;
      suma(casa, p.local, { pts: 0, pj: 0 }, (x) => (x.pts += pl));
      suma(fuera, p.visitante, { pts: 0, pj: 0 }, (x) => (x.pts += pv));
      suma(dg, p.local, { d: 0, pj: 0 }, (x) => (x.d += p.gl - p.gv));
      suma(dg, p.visitante, { d: 0, pj: 0 }, (x) => (x.d += p.gv - p.gl));
      jugado.add(`${p.local}|${p.visitante}`);
    }
    const mCasa = partidos.length ? ptsCasa / partidos.length : 1.5;
    const mFuera = partidos.length ? ptsFuera / partidos.length : 1.2;
    const ppg = (m: Map<string, { pts: number; pj: number }>, k: string, base: number) => {
      const x = m.get(k) ?? { pts: 0, pj: 0 };
      return (x.pts + ENCOGE * base) / (x.pj + ENCOGE);
    };

    /* La diferencia de xG por partido, de Opta y sólo dentro del grupo. */
    let deOpta = false;
    const diferencia = new Map<string, number>();
    if (opta) {
      const g = opta.grupos.get(CASTILLA_OPTA);
      const grupo = new Set(g == null ? [] : [...opta.grupos.entries()].filter(([, k]) => k === g).map(([id]) => id));
      const filas = grupo.size ? clasificacionJusta(opta.partidos, grupo, 999) : [];
      const porId = new Map(filas.map((f) => [f.teamId, f]));
      const equiposOpta = opta.equipos.map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })).filter((e) => grupo.has(e.teamId));
      for (const n of nombres) {
        const id = NOSOTROS.test(n) ? CASTILLA_OPTA : casaEquipo(n, equiposOpta);
        const f = id ? porId.get(id) : undefined;
        if (f && f.partidos > 0) diferencia.set(n, (f.xgf - f.xgc) / f.partidos);
      }
      deOpta = diferencia.size === nombres.length;
    }
    if (!deOpta) {
      diferencia.clear();
      for (const n of nombres) {
        const x = dg.get(n);
        diferencia.set(n, x && x.pj ? x.d / x.pj : 0);
      }
    }

    /* Cada parte a 0-1 dentro del grupo; la suma, de 0 a 100 entre todos los escenarios. */
    const escala = (vs: number[]) => {
      const lo = Math.min(...vs);
      const hi = Math.max(...vs);
      return (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);
    };
    const ppgCasa = new Map(nombres.map((n) => [n, ppg(casa, n, mCasa)]));
    const ppgFuera = new Map(nombres.map((n) => [n, ppg(fuera, n, mFuera)]));
    const ePpg = escala([...ppgCasa.values(), ...ppgFuera.values()]);
    const eDif = escala([...diferencia.values()]);
    /* Clave: el rival y si juega en su campo. */
    const bruto = new Map<string, number>();
    for (const n of nombres) {
      bruto.set(`${n}|c`, ePpg(ppgCasa.get(n)!) + eDif(diferencia.get(n)!));
      bruto.set(`${n}|f`, ePpg(ppgFuera.get(n)!) + eDif(diferencia.get(n)!));
    }
    const eTotal = escala([...bruto.values()]);
    /** Lo difícil que es jugar contra `rival` cuando nosotros (el equipo de la fila) jugamos en casa o fuera. */
    const dificultad = (rival: string, enCasa: boolean) => Math.round(100 * eTotal(bruto.get(`${rival}|${enCasa ? "f" : "c"}`)!));

    /* Todos los cruces de la liga, con el nombre de los resultados. */
    const cruces = new Map<string, { jornada: number; fecha: string; local: string; visitante: string }>();
    const mete = (jornada: number, fecha: string, l: string, v: string) => {
      const a = canon(l);
      const b = canon(v);
      if (!a || !b || a === b) return;
      const k = `${a}|${b}`;
      if (!cruces.has(k)) cruces.set(k, { jornada, fecha, local: a, visitante: b });
    };
    for (const p of CALENDARIO) mete(p.jornada, p.fecha, p.local, p.visitante);
    for (const p of calendario) mete(p.jornada, p.cuando.slice(0, 10), p.local, p.visitante);
    const pendientes = [...cruces.entries()].filter(([k]) => !jugado.has(k)).map(([, c]) => c);

    const filas: Fila[] = nombres.map((equipo) => {
      const pasados = partidos
        .filter((p) => p.local === equipo || p.visitante === equipo)
        .sort((a, b) => a.jornada - b.jornada || a.fecha.localeCompare(b.fecha))
        .slice(-TRAMO)
        .map((p) => {
          const enCasa = p.local === equipo;
          const rival = enCasa ? p.visitante : p.local;
          return { rival, enCasa, jornada: p.jornada, dificultad: dificultad(rival, enCasa) };
        });
      const proximos = pendientes
        .filter((c) => c.local === equipo || c.visitante === equipo)
        .sort((a, b) => a.jornada - b.jornada || a.fecha.localeCompare(b.fecha))
        .slice(0, TRAMO)
        .map((c) => {
          const enCasa = c.local === equipo;
          const rival = enCasa ? c.visitante : c.local;
          return { rival, enCasa, jornada: c.jornada, dificultad: dificultad(rival, enCasa) };
        });
      return { equipo, nuestro: NOSOTROS.test(equipo), pasados, proximos, mediaPasados: media(pasados), mediaProximos: media(proximos) };
    });
    filas.sort((a, b) => (b.mediaProximos ?? -1) - (a.mediaProximos ?? -1) || nombreEquipo(a.equipo).localeCompare(nombreEquipo(b.equipo), "es"));
    if (!filas.some((f) => f.proximos.length)) return null;
    return { filas, deOpta };
  }, [partidos, calendario, opta]);

  const [elegido, setElegido] = useState<string | null>(null);
  /* 05/12/2026 (jueces, análisis y marketing): al tocar una casilla, el nombre entero del rival (en el móvil no hay «title»). */
  const [celdaVista, setCeldaVista] = useState<string | null>(null);
  /* 27/12/2026 (jueces, los tres): la pregunta es del Castilla; de entrada, sólo el Castilla y el próximo rival con sus 5 próximos; los 20, plegados. */
  const [todos, setTodos] = useState(false);
  if (!datos) return null;
  const { filas, deOpta } = datos;
  const abierto = elegido ?? filas.find((f) => f.nuestro)?.equipo ?? null;
  const coma = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 0 });
  const nombreDe = (n: string) => (NOSOTROS.test(n) ? "RM Castilla" : nombreEquipo(n));
  const escudoFila = (n: string) => (NOSOTROS.test(n) ? escudoDe("Real Madrid Castilla") : undefined);

  const boton = (c: Celda, k: string, ancho = "w-[56px]") => {
    const { fondo, tinta } = colorDe(c.dificultad);
    return (
        <button
          key={k}
          type="button"
          onClick={() => setCeldaVista((v) => (v === `${k}|${c.jornada}|${c.rival}` ? null : `${k}|${c.jornada}|${c.rival}`))}
          aria-label={`J${c.jornada} · ${nombreDe(c.rival)} ${c.enCasa ? "en casa" : "fuera"} · dificultad ${c.dificultad}`}
          className={`flex min-h-11 ${ancho} min-w-0 flex-col items-center justify-center rounded-md px-1 leading-tight`}
          style={{ background: fondo, color: tinta }}
          title={`J${c.jornada} · ${nombreDe(c.rival)} ${c.enCasa ? "(L, en casa)" : "(V, fuera)"} · dificultad ${c.dificultad}`}
        >
          {/* 17/12/2026 (estilo común, jueces): sólo el escudo (las abreviaturas de 8 px no se leían) y la cifra en Geist Mono; casa o fuera, en una letra; el nombre entero, al tocar. */}
          <span className="flex max-w-full items-center gap-1">
            <EtiquetaEquipo nombre={nombreDe(c.rival)} escudo={escudoFila(c.rival)} corto lado={18} color={tinta} modo="escudo" className="min-w-0" textoClassName="max-w-[40px] text-[11px]" />
            <span className="shrink-0 font-mono text-[10px] font-semibold opacity-80">{c.enCasa ? "L" : "V"}</span>
          </span>
          <span className="font-mono text-[13px] font-bold tabular-nums">{c.dificultad}</span>
        </button>
    );
  };
  const celda = (c: Celda | undefined, k: string, borde = false) => {
    const cls = `px-0.5 py-0.5 ${borde ? "border-l-[3px] border-l-[color:rgb(var(--rmcf-ink-rgb)/.7)]" : ""}`;
    if (!c) return <td key={k} className={cls} />;
    return (
      <td key={k} className={cls}>
        {boton(c, k)}
      </td>
    );
  };
  const suFila = proximoRival ? filas.find((f) => !f.nuestro && (mismoClub(f.equipo, proximoRival) || mismoClub(nombreEquipo(f.equipo), nombreEquipo(proximoRival)) || mismoEquipo(f.equipo, proximoRival))) : undefined;

  /* El título dice lo que le viene al Castilla y en qué puesto de dureza está. */
  const yo = filas.find((f) => f.nuestro);
  const titulo = (() => {
    if (!yo || yo.mediaProximos === null) return "Dificultad del calendario: los 5 últimos y los 5 próximos rivales";
    const puesto = filas.findIndex((f) => f.nuestro) + 1;
    const pr = Math.round(yo.mediaProximos);
    const tramo = yo.mediaPasados === null ? "" : Math.round(yo.mediaProximos - yo.mediaPasados) > 0 ? "más duro" : Math.round(yo.mediaProximos - yo.mediaPasados) < 0 ? "más asequible" : "igual de exigente";
    /* 05/12/2026 (jueces, análisis): una cifra por tramo, cada una con su base; el puesto va con la de los próximos. */
    const pasados = yo.mediaPasados === null ? "" : `; últimos ${yo.pasados.length}: ${Math.round(yo.mediaPasados)}`;
    return `${tramo ? `Al Castilla le viene un tramo ${tramo}` : "Al Castilla"} · próximos ${yo.proximos.length}: ${pr} de media (${puesto}.º más duro de ${filas.length})${pasados}`;
  })();

  return (
    /*
    | 17/12/2026 (estilo visual común): un Bloque del kit. Titular de una línea
    | (lo que le viene al Castilla y su puesto de dureza); el tramo anterior,
    | la fuente y la regla de la dificultad, al ⓘ. La leyenda del degradado,
    | arriba y compacta; en el móvil, la columna del equipo fija y un fundido
    | en el borde derecho en vez del aviso «Desliza…».
    */
    <Bloque
      titulo="¿Viene un tramo duro o asequible?"
      frase={titulo.split("; ")[0]}
      info={
        <>
          <span className="block">{titulo}.</span>
          <span className="mt-1.5 block">
            Resultados de BeSoccer y Opta, calendario de BeSoccer{deOpta ? " · xG de Opta" : ""} · los 5 últimos y los 5 próximos de cada equipo.
          </span>
          <span className="mt-1.5 block">
            Dificultad = fuerza del rival en ese escenario: sus puntos por partido en su campo (si vamos nosotros) o fuera (si viene él) más su diferencia de{" "}
            {deOpta ? "xG por partido (Opta)" : "goles por partido (resultados de BeSoccer y Opta; falta el xG de Opta de algún equipo)"}, de 0 a 100 dentro del grupo. A la izquierda de la raya, los 5 últimos; a la derecha, los 5 próximos. L, en casa; V, fuera. De entrada, el Castilla y el próximo rival con sus 5 próximos; «Ver los 20 equipos» abre la tabla entera, ordenada por la media de los próximos. Toca un equipo para ver su tramo y una casilla para ver el nombre entero del rival.
          </span>
        </>
      }
    >
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/70">
        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
          <span aria-hidden className="h-2.5 w-24 rounded-full" style={{ background: "linear-gradient(90deg, rgb(37 99 235), #fff, rgb(220 38 38))", boxShadow: "inset 0 0 0 1px rgb(var(--rmcf-ink-rgb) / .2)" }} />
          0 fácil · 50 · 100 difícil
        </span>
        <span>L en casa · V fuera</span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-4 rounded-full" style={{ background: "#C8A96B" }} /> RM Castilla
        </span>
      </div>
      {celdaVista ? (
        (() => {
          const [, j, rival] = celdaVista.split("|");
          const c = filas.flatMap((f) => [...f.pasados, ...f.proximos]).find((x) => String(x.jornada) === j && x.rival === rival);
          return c ? (
            <p className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px] font-semibold text-white" aria-live="polite">
              <span>J{c.jornada} · {nombreDe(c.rival)} ({c.enCasa ? "en casa" : "fuera"}) · dificultad {c.dificultad} de 100</span>
              {/* 14/12/2026 (jueces, partido): el rival de la celda, a un toque, con su nombre ya puesto. */}
              {!/castilla|real madrid/i.test(c.rival) && (
                <span className="flex flex-wrap gap-x-3 text-[12px] font-semibold">
                  <Link href={`/rivals?equipo=${encodeURIComponent(c.rival)}`} className="text-[color:var(--rmcf-gold-ink)] underline-offset-2 hover:underline">Su ficha</Link>
                  <Link href={`/scout-rival-abp?equipo=${encodeURIComponent(c.rival)}`} className="text-[color:var(--rmcf-gold-ink)] underline-offset-2 hover:underline">Su balón parado</Link>
                  <Link href={`/match-preparation?equipo=${encodeURIComponent(c.rival)}`} className="text-[color:var(--rmcf-gold-ink)] underline-offset-2 hover:underline">Plan de partido</Link>
                </span>
              )}
            </p>
          ) : null;
        })()
      ) : null}
      {!todos ? (
        /* 27/12/2026: vista corta, sin tabla que se desliza: cada equipo en una fila con sus 5 próximos a todo el ancho (cabe a 390 px). */
        <div className="grid min-w-0 gap-3">
          {[yo, suFila].filter((f): f is Fila => !!f && f.proximos.length > 0).map((f) => (
            <div key={f.equipo} className="min-w-0">
              <div className="mb-1 flex min-w-0 flex-wrap items-baseline gap-x-2 text-[13px]">
                <EtiquetaEquipo nombre={nombreDe(f.equipo)} escudo={escudoFila(f.equipo)} corto={false} lado={16} color={f.nuestro ? "var(--rmcf-gold-ink)" : undefined} className="min-w-0 font-semibold" />
                {f.nuestro ? null : <span className="text-[11px] text-white/55">próximo rival</span>}
                {f.mediaProximos !== null ? (
                  <span className="ml-auto font-mono text-[12px] tabular-nums text-white/70">
                    próximos {f.proximos.length}: <b className="text-white">{coma(f.mediaProximos)}</b>
                    {f.mediaPasados !== null ? <span className="text-white/55"> · últimos {f.pasados.length}: {coma(f.mediaPasados)}</span> : null}
                  </span>
                ) : null}
              </div>
              <div className="grid min-w-0 grid-cols-5 gap-1">
                {f.proximos.map((c, i) => (
                  <div key={i} className="flex min-w-0 flex-col items-center gap-0.5">
                    <span className="font-mono text-[11px] tabular-nums text-white/55">J{c.jornada}</span>
                    {boton(c, `${f.equipo}|n${i}`, "w-full")}
                  </div>
                ))}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setTodos(true)} className="justify-self-start rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-white/80 hover:text-white">
            Ver los {filas.length} equipos, con sus 5 últimos ›
          </button>
        </div>
      ) : (
      <>
      <button type="button" onClick={() => setTodos(false)} className="mb-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white">
        ‹ Sólo el Castilla{suFila ? " y el próximo rival" : ""}
      </button>
      {/* 10/12/2026 (jueces, marketing): en el móvil, la tabla sigue a la derecha; 17/12/2026: lo dice un fundido en el borde, no una frase. */}
      <div className="relative min-w-0">
      <div className="min-w-0 overflow-x-auto [scrollbar-width:thin]">
        <table className="w-full border-separate border-spacing-0 text-[12px]" style={{ minWidth: 820 }}>
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-white/60">
              {/* 10/12/2026 (jueces, marketing): la columna del equipo, fija al deslizar la tabla en el móvil. */}
              <th className="sticky left-0 z-10 bg-[var(--rmcf-surface,var(--background))] px-2 py-1 text-left font-medium">Equipo</th>
              {[-5, -4, -3, -2, -1].map((n) => (
                <th key={n} className="py-1 text-center font-medium tabular-nums">−{Math.abs(n)}</th>
              ))}
              {[1, 2, 3, 4, 5].map((n) => (
                <th key={n} className={`py-1 text-center font-medium tabular-nums ${n === 1 ? "border-l-[3px] border-l-[color:rgb(var(--rmcf-ink-rgb)/.7)]" : ""}`}>+{n}</th>
              ))}
              <th className="px-2 py-1 text-right font-medium">Media +5</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const pasados = [...Array(TRAMO - f.pasados.length).fill(undefined), ...f.pasados] as (Celda | undefined)[];
              const proximos = [...f.proximos, ...Array(TRAMO - f.proximos.length).fill(undefined)] as (Celda | undefined)[];
              const esAbierto = abierto === f.equipo;
              const dif = f.mediaPasados !== null && f.mediaProximos !== null ? f.mediaProximos - f.mediaPasados : null;
              const oro = f.nuestro ? { background: "rgb(200 169 107 / .16)", boxShadow: "inset 3px 0 0 #C8A96B" } : undefined;
              return (
                <Fragment key={f.equipo}>
                  <tr style={oro}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-[var(--rmcf-surface,var(--background))] px-2 py-0.5 text-left font-normal"
                      style={f.nuestro ? { background: "linear-gradient(rgb(200 169 107 / .16), rgb(200 169 107 / .16)), var(--rmcf-surface, var(--background))", boxShadow: "inset 3px 0 0 #C8A96B" } : undefined}
                    >
                      <button
                        type="button"
                        onClick={() => setElegido(esAbierto ? "" : f.equipo)}
                        aria-expanded={esAbierto}
                        className={`flex w-[104px] min-w-0 items-center gap-1 sm:w-[150px] rounded text-left underline decoration-[#C8A96B]/50 underline-offset-2 hover:opacity-80 ${f.nuestro ? "font-bold" : "text-white/85"}`}
                        title={`Ver el tramo de ${nombreDe(f.equipo)}`}
                      >
                        <EtiquetaEquipo nombre={nombreDe(f.equipo)} escudo={escudoFila(f.equipo)} corto lado={14} color={f.nuestro ? "var(--rmcf-gold-ink)" : undefined} className="min-w-0" />
                      </button>
                    </th>
                    {pasados.map((c, i) => celda(c, `p${i}`))}
                    {proximos.map((c, i) => celda(c, `n${i}`, i === 0))}
                    <td className="px-2 py-0.5 text-right text-[14px] font-bold tabular-nums" style={f.nuestro ? { color: "var(--rmcf-gold-ink)" } : undefined}>
                      {f.mediaProximos !== null ? coma(f.mediaProximos) : ""}
                    </td>
                  </tr>
                  {esAbierto ? (
                    <tr>
                      <td colSpan={12} className="px-2 pb-2 pt-1">
                        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] text-white/80">
                          <b className={f.nuestro ? "" : "text-white"} style={f.nuestro ? { color: "var(--rmcf-gold-ink)" } : undefined}>{nombreDe(f.equipo)}</b>
                          {f.mediaPasados !== null ? (
                            <span>Últimos {f.pasados.length}: <b className="tabular-nums">{coma(f.mediaPasados)}</b></span>
                          ) : null}
                          {f.mediaProximos !== null ? (
                            <span>Próximos {f.proximos.length}: <b className="tabular-nums">{coma(f.mediaProximos)}</b></span>
                          ) : null}
                          {dif !== null ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                              <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: Math.round(dif) > 0 ? "rgb(220 38 38)" : Math.round(dif) < 0 ? "rgb(37 99 235)" : "rgb(var(--rmcf-ink-rgb) / .4)" }} />
                              {Math.round(dif) > 0
                                ? `▲ ${coma(dif)}: viene un tramo más duro`
                                : Math.round(dif) < 0
                                  ? `▼ ${coma(Math.abs(dif))}: viene un tramo más asequible`
                                  : "= la misma dificultad"}
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--rmcf-surface,var(--background))] to-transparent lg:hidden" />
      </div>
      </>
      )}
    </Bloque>
  );
}

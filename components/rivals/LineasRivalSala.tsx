"use client";

/**
 * LO DE LA SALA EN «CÓMO JUEGA» (30/12/2026, el analista: «copia de la sala de
 * vídeo todo lo que veas que puede complementar el cómo juega; las distancias
 * de bloque me gusta más como está en sala de vídeo»).
 *
 * - LaminaLineasSala: la lámina de «Líneas y bloque» de la sala (cada jugador
 *   en su sitio con su dorsal, las barras de centrales, medio y delantera, los
 *   metros entre ellas y la franja sin balón), partido a partido entre sus
 *   últimos de Opta, con la media de esos partidos como «suele». Debajo, 1.ª
 *   parte contra 2.ª, como en la sala. Mismas piezas (components/sala/LineasBloque).
 * - TramosRival: «Dónde roba, por tramos» y las llegadas al área de la sala
 *   (lib/sala/robos.ts y lib/sala/esteril.ts), de media en sus últimos partidos:
 *   cuándo aprieta arriba y cuándo llega.
 *
 * Los documentos `opta:directo:<id>` son los mismos que ya baja la pestaña
 * (useDocsOpta los comparte en memoria): no se pide nada de más.
 */
import { useMemo, useState } from "react";

import { ComoSeLee, Equipo, PorPartes, type Fase } from "@/components/sala/LineasBloque";
import { S } from "@/components/sala/piezas";
import { Segmentos } from "@/components/ui/kit";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { DOCS_OPTA } from "@/lib/opta";
import { entradasPorTramo } from "@/lib/sala/esteril";
import { cifras, lineasDe, lineasPorParte, type CifrasLineas, type DatoLinea, type JugadorLinea, type Lineas } from "@/lib/sala/lineas";
import { partidoDe, type DocPartido, type Lado, type Partido } from "@/lib/sala/modelo";
import { BLOQUES } from "@/lib/sala/pases";
import { METROS_X, robosPorTramo } from "@/lib/sala/robos";

/** Uno de sus últimos partidos: id de Opta, fecha y el rival de ese día. */
export type PartidoRival = { id: string; fecha: string; contra: string };

const fechaCorta = (f: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f);
  return m ? `${m[3]}/${m[2]}` : f;
};
const corto = (n: string) => n.replace(/^(Real Club Deportivo|Club Deportivo|Sociedad Deportiva|Real|CD|SD|UD|CF|RCD|AD|SCR|CE)\s+/i, "").split(" ").slice(0, 2).join(" ");

/** Sus partidos ya leídos, con el lado en que jugó él. */
function usePartidosRival(partidos: PartidoRival[], rivalId: string) {
  const claves = partidos.map((x) => DOCS_OPTA.directo(x.id));
  const { docs, cargando } = useDocsOpta<DocPartido[]>(...claves);
  const lista = useMemo(
    () =>
      docs.map((d) => {
        const p = d ? partidoDe(d as DocPartido) : null;
        if (!p || !p.eventos.length) return null;
        const lado: Lado | null = p.local.teamId === rivalId ? "L" : p.visitante.teamId === rivalId ? "V" : null;
        return lado ? { p, lado } : null;
      }),
    [docs, rivalId],
  );
  return { lista, cargando };
}

/** 30/12/2026 (ideas de X del «Cómo juega»): sus partidos leídos, sin huecos, con el rival y la fecha de cada uno. */
export function usePartidosLado(partidos: PartidoRival[], rivalId: string) {
  const { lista, cargando } = usePartidosRival(partidos, rivalId);
  const leidos = useMemo(() => lista.flatMap((x, k) => (x ? [{ p: x.p, lado: x.lado, contra: partidos[k]?.contra ?? "", fecha: partidos[k]?.fecha ?? "" }] : [])), [lista, partidos]);
  return { leidos, cargando };
}

const MEDIA = "media";

/**
 * El promedio de sus partidos (31/12/2026, el analista: «aparecen de cada partido
 * pero también debería aparecer la opción de promedio»). Cada jugador en la media
 * de sus sitios (pesada por sus acciones) si jugó al menos 2 de cada 5 partidos;
 * las líneas, los metros entre ellas y la franja sin balón, la media de cada partido.
 */
function lineasMedias(buenos: { p: Partido; lado: Lado }[], fase: Fase): { p: Partido; lado: Lado; hoy: Lineas } | null {
  if (!buenos.length) return null;
  const todas = buenos.map(({ p, lado }) => lineasDe(p, lado, { desde: 0, hasta: Infinity }, fase));
  const k = todas.length;
  const media = (xs: (number | null | undefined)[]) => {
    const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const moda = <T extends string>(xs: T[]) => {
    const c = new Map<T, number>();
    xs.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1));
    return [...c].sort((a, b) => b[1] - a[1])[0][0];
  };
  const porJugador = new Map<string, { x: number; y: number; n: number; veces: number; lineas: JugadorLinea["linea"][]; papeles: JugadorLinea["papel"][] }>();
  for (const l of todas)
    for (const j of l.jugadores) {
      const a = porJugador.get(j.id) ?? { x: 0, y: 0, n: 0, veces: 0, lineas: [], papeles: [] };
      const w = Math.max(1, j.n);
      a.x += j.x * w;
      a.y += j.y * w;
      a.n += w;
      a.veces++;
      a.lineas.push(j.linea);
      a.papeles.push(j.papel);
      porJugador.set(j.id, a);
    }
  const minimo = Math.max(1, Math.ceil(k * 0.4));
  const jugadores: JugadorLinea[] = [...porJugador]
    .filter(([, a]) => a.veces >= minimo)
    .sort((a, b) => b[1].veces - a[1].veces || b[1].n - a[1].n)
    .slice(0, 10)
    .map(([id, a]) => ({ id, linea: moda(a.lineas), papel: moda(a.papeles), x: a.x / a.n, y: a.y / a.n, n: Math.round(a.n / a.veces) }));
  const linea = (key: "def" | "med" | "del"): DatoLinea | null => {
    const ds = todas.map((l) => l.lineas[key]).filter((d): d is DatoLinea => !!d);
    if (!ds.length) return null;
    return { x: media(ds.map((d) => d.x))!, ancho: media(ds.map((d) => d.ancho)), desde: media(ds.map((d) => d.desde))!, hasta: media(ds.map((d) => d.hasta))!, jugadores: Math.round(media(ds.map((d) => d.jugadores))!) };
  };
  const eqs = todas.map((l) => l.equipo).filter((e): e is NonNullable<Lineas["equipo"]> => !!e);
  const hoy: Lineas = {
    ...todas[0],
    jugadores,
    lineas: { def: linea("def"), med: linea("med"), del: linea("del") },
    defMed: media(todas.map((l) => l.defMed)),
    medDel: media(todas.map((l) => l.medDel)),
    bloque: media(todas.map((l) => l.bloque)),
    acciones: Math.round(todas.reduce((a, l) => a + l.acciones, 0) / k),
    equipo: eqs.length ? { p20: media(eqs.map((e) => e.p20))!, p50: media(eqs.map((e) => e.p50))!, p80: media(eqs.map((e) => e.p80))!, n: Math.round(eqs.reduce((a, e) => a + e.n, 0) / eqs.length) } : null,
  };
  /* Los dorsales de todos sus partidos (alguno no jugó el último). */
  const ultimo = buenos[0];
  const fichas = new Map(ultimo.p.jugadores);
  for (const { p } of buenos) for (const [id, j] of p.jugadores) if (!fichas.has(id)) fichas.set(id, j);
  return { p: { ...ultimo.p, jugadores: fichas }, lado: ultimo.lado, hoy };
}

/** En el promedio, cada partido en una fila frente a la media: se ve cuál se sale (y se abre pinchándolo). */
function CadaPartido({ lista, partidos, fase, media, onElige }: { lista: ({ p: Partido; lado: Lado } | null)[]; partidos: PartidoRival[]; fase: Fase; media: CifrasLineas; onElige: (id: string) => void }) {
  const cols: { k: keyof CifrasLineas; t: string }[] =
    fase === "sin"
      ? [
          { k: "altura", t: "Bloque" },
          { k: "presion", t: "Presión" },
          { k: "largo", t: "Largo" },
          { k: "def", t: "Centr." },
        ]
      : [
          { k: "def", t: "Centr." },
          { k: "defMed", t: "Cen–med" },
          { k: "medDel", t: "Med–del" },
          { k: "bloque", t: "Largo" },
        ];
  const filas = lista.flatMap((x, k) => (x ? [{ id: partidos[k].id, rotulo: `${corto(partidos[k].contra)} ${fechaCorta(partidos[k].fecha)}`, c: cifras(lineasDe(x.p, x.lado, { desde: 0, hasta: Infinity }, fase)) }] : []));
  if (!filas.length) return null;
  const m0 = (v: unknown) => (typeof v === "number" ? `${Math.round(v)}` : "–");
  return (
    <div className="min-w-0 rounded-xl p-3" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.12em]" style={{ color: S.oro }}>
        Cada partido frente al promedio · metros
      </p>
      <div className="mt-2 overflow-x-auto">
      <table className="w-full text-left text-[12px] tabular-nums sm:text-[13px]" style={{ color: S.texto }}>
        <thead>
          <tr className="text-[11px] uppercase tracking-[0.04em] sm:tracking-[0.08em]" style={{ color: S.tenue }}>
            <th className="py-1 pr-1.5 sm:pr-2 font-semibold">Partido</th>
            {cols.map((c) => (
              <th key={c.k} className="py-1 pr-1.5 sm:pr-2 text-right font-semibold">
                {c.t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr style={{ borderTop: `1px solid ${S.borde}` }}>
            <th scope="row" className="py-1.5 pr-1.5 sm:pr-2 font-semibold" style={{ color: S.oro }}>
              Promedio
            </th>
            {cols.map((c) => (
              <td key={c.k} className="py-1.5 pr-1.5 sm:pr-2 text-right font-bold">
                {m0(media[c.k])}
              </td>
            ))}
          </tr>
          {filas.map((f) => (
            <tr key={f.id} style={{ borderTop: `1px solid ${S.borde}` }}>
              <th scope="row" className="py-1.5 pr-1.5 sm:pr-2 font-normal">
                <button type="button" onClick={() => onElige(f.id)} className="text-left underline decoration-dotted underline-offset-2" title="Ver este partido en el campo">
                  {f.rotulo}
                </button>
              </th>
              {cols.map((c) => {
                const v = f.c[c.k] as number | null;
                const mm = media[c.k] as number | null;
                /* En dorado lo que se aparta 3 m o más del promedio, como «suele» en la sala. */
                const sale = v != null && mm != null && Math.abs(v - mm) >= 3;
                return (
                  <td key={c.k} className={`py-1.5 pr-1.5 sm:pr-2 text-right ${sale ? "font-bold" : ""}`} style={{ color: sale ? S.oro : S.suave }}>
                    {m0(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

export function LaminaLineasSala({ partidos, rivalId, fase, suele, nSuele }: { partidos: PartidoRival[]; rivalId: string; fase: Fase; suele: CifrasLineas | null; nSuele: number }) {
  const { lista, cargando } = usePartidosRival(partidos, rivalId);
  /* Por defecto, el promedio: es lo que cuenta el titular del bloque. */
  const [sel, setSel] = useState<string>(MEDIA);
  const enMedia = sel === MEDIA || !partidos.some((x) => x.id === sel);
  const i = enMedia ? -1 : partidos.findIndex((x) => x.id === sel);
  const buenos = useMemo(() => lista.filter((x): x is { p: Partido; lado: Lado } => !!x), [lista]);
  const promedio = useMemo(() => (enMedia ? lineasMedias(buenos, fase) : null), [enMedia, buenos, fase]);
  const suelto = i >= 0 ? (lista[i] ?? null) : null;
  const elegido = enMedia ? (promedio ? { p: promedio.p, lado: promedio.lado } : null) : suelto;
  const hoyPartido = useMemo(() => (suelto ? lineasDe(suelto.p, suelto.lado, { desde: 0, hasta: Infinity }, fase) : null), [suelto, fase]);
  const hoy = enMedia ? (promedio?.hoy ?? null) : hoyPartido;
  /* 1.ª contra 2.ª parte: sólo de un partido. */
  const partes = useMemo(() => (suelto ? lineasPorParte(suelto.p, Infinity, fase) : null), [suelto, fase]);
  if (!partidos.length) return null;
  return (
    <div className="siempre-oscuro mt-3 min-w-0 rounded-xl p-3" style={{ background: S.fondo, border: `1px solid ${S.borde}` }}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: S.oro }}>
          {enMedia ? `Promedio de sus ${buenos.length || ""} partidos · como en la sala` : "Partido a partido · como en la sala"}
        </p>
        <div className="ml-auto min-w-0 max-w-full">
          <Segmentos
            etiqueta="Partido"
            pequeño
            valor={enMedia ? MEDIA : partidos[i].id}
            onCambia={setSel}
            opciones={[
              { k: MEDIA, t: `Promedio`, n: buenos.length || undefined, off: !cargando && !buenos.length },
              ...partidos.map((x, k) => ({ k: x.id, t: `${k === 0 ? "Último · " : ""}${corto(x.contra)} ${fechaCorta(x.fecha)}`, off: !cargando && !lista[k] })),
            ]}
          />
        </div>
      </div>
      {elegido && hoy && hoy.jugadores.length ? (
        /* 31/12/2026 (el analista: «se ve demasiado grande en el PC»): en pantalla ancha, el campo a la izquierda y las partes y la lectura a la derecha. */
        <div className="mt-2 grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
          {/* En el promedio, «suele» sería él mismo: no se compara. */}
          <Equipo p={elegido.p} l={elegido.lado} fase={fase} hoy={hoy} suele={enMedia ? null : suele} nSuele={enMedia ? 0 : nSuele} />
          <div className="grid min-w-0 gap-3">
            {enMedia && promedio && <CadaPartido lista={lista} partidos={partidos} fase={fase} media={cifras(promedio.hoy)} onElige={setSel} />}
            {partes && <PorPartes p={elegido.p} partes={partes} orden={[elegido.lado]} fase={fase} />}
            <ComoSeLee fase={fase} nSuele={nSuele} />
          </div>
        </div>
      ) : (
        <p className="mt-2 text-[13px]" style={{ color: S.tenue }}>
          {cargando ? "Leyendo el evento a evento del partido…" : "Este partido no trae acciones bastantes para colocar las líneas."}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  DÓNDE ROBA Y CUÁNDO LLEGA, POR TRAMOS DE 15′                        */
/* ------------------------------------------------------------------ */

type Tramo = { robos: number; alto: number; altura: number | null; pct: number | null; entradas: number };

function tramosDe(lista: ({ p: Partido; lado: Lado } | null)[]) {
  const buenos = lista.filter((x): x is { p: Partido; lado: Lado } => !!x);
  if (!buenos.length) return null;
  const n = BLOQUES.map(() => 0), alto = BLOQUES.map(() => 0), x = BLOQUES.map(() => 0), ent = BLOQUES.map(() => 0);
  for (const { p, lado } of buenos) {
    const r = robosPorTramo(p, lado);
    const e = entradasPorTramo(p, lado);
    BLOQUES.forEach((_, b) => {
      n[b] += r.n[b] ?? 0;
      alto[b] += r.alto[b] ?? 0;
      x[b] += r.x[b] ?? 0;
      ent[b] += e[b] ?? 0;
    });
  }
  const k = buenos.length;
  const filas: Tramo[] = BLOQUES.map((_, b) => ({
    robos: n[b] / k,
    alto: alto[b] / k,
    altura: n[b] ? (x[b] / n[b]) * METROS_X : null,
    pct: n[b] ? alto[b] / n[b] : null,
    entradas: ent[b] / k,
  }));
  const nT = n.reduce((a, v) => a + v, 0);
  const media = {
    altura: nT ? (x.reduce((a, v) => a + v, 0) / nT) * METROS_X : null,
    pct: nT ? alto.reduce((a, v) => a + v, 0) / nT : null,
    entradas: ent.reduce((a, v) => a + v, 0) / k / BLOQUES.length,
  };
  return { filas, media, partidos: k };
}

const uno = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const pc = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)} %`);
const mts = (v: number | null) => (v == null ? "—" : `${Math.round(v)} m`);

export function TramosRival({ partidos, rivalId, nombre }: { partidos: PartidoRival[]; rivalId: string; nombre: string }) {
  const { lista, cargando } = usePartidosRival(partidos, rivalId);
  const t = useMemo(() => tramosDe(lista), [lista]);
  if (!t) {
    if (!cargando) return null;
    return (
      <section aria-label="Por tramos de 15 minutos" className="portada-tarjeta mt-8 min-w-0 px-4 py-4 sm:px-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Por tramos de 15′ · dónde roba y cuándo llega</p>
        <p className="mt-1 text-sm text-white/60">Leyendo el evento a evento de sus partidos…</p>
      </section>
    );
  }
  const { filas, media } = t;
  /* El titular: el tramo en que más aprieta arriba y el tramo en que más llega. */
  const iAlto = filas.reduce((m, f, i) => (f.alto > filas[m].alto ? i : m), 0);
  const iLlega = filas.reduce((m, f, i) => (f.entradas > filas[m].entradas ? i : m), 0);
  const iFlojo = filas.reduce((m, f, i) => (f.entradas < filas[m].entradas ? i : m), 0);
  const maxEnt = Math.max(1, ...filas.map((f) => f.entradas));
  const titular = `Aprieta arriba sobre todo en el ${BLOQUES[iAlto].t} y llega más al área en el ${BLOQUES[iLlega].t}`;
  return (
    <section aria-label="Por tramos de 15 minutos" className="portada-tarjeta portada-entra mt-8 min-w-0 px-4 py-4 sm:px-5">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        Por tramos de 15′ · dónde roba y cuándo llega
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-white/60">
          como en la sala · Opta, media de sus últimos {t.partidos} partidos
        </span>
        {t.partidos < 3 && <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-amber-300">tendencia</span>}
      </p>
      <h3 className="fuente-club mt-1.5 text-[22px] font-bold uppercase leading-[1.05] text-white sm:text-[28px]">{titular}</h3>
      <p className="mt-1 text-sm leading-6 text-white/70">
        De media roba a {mts(media.altura)} de su portería ({pc(media.pct)} en campo contrario) y entra al área {uno(media.entradas)} veces por tramo; donde menos llega, el {BLOQUES[iFlojo].t} ({uno(filas[iFlojo].entradas)}).
      </p>
      <div className="siempre-oscuro mt-3 min-w-0 rounded-xl p-3" style={{ background: S.fondo, border: `1px solid ${S.borde}` }}>
        <div className="grid grid-cols-[3.6rem_minmax(0,1.2fr)_minmax(0,1fr)] items-end gap-2 text-[11px] uppercase tracking-[0.12em]" style={{ color: S.tenue }}>
          <span>Tramo</span>
          <span>Altura del robo · % arriba</span>
          <span>Entradas al área</span>
        </div>
        <div className="mt-1 grid gap-1.5">
          {filas.map((f, b) => {
            const dif = f.altura != null && media.altura != null ? f.altura - media.altura : null;
            const marca = b === iAlto || b === iLlega;
            return (
              <div
                key={b}
                className="grid min-h-[44px] grid-cols-[3.6rem_minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-2 rounded-xl px-2 py-1.5"
                style={{ background: marca ? "rgba(233,196,106,0.10)" : "rgba(255,255,255,0.035)", border: `1px solid ${marca ? S.oro : "transparent"}` }}
              >
                <span className="font-mono text-[13px] tabular-nums" style={{ color: marca ? S.oro : S.suave }}>
                  {BLOQUES[b].t}
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline gap-x-1.5 font-mono tabular-nums">
                    <b className="text-[15px]" style={{ color: S.texto }}>{mts(f.altura)}</b>
                    <span className="text-[14px] font-bold" style={{ color: b === iAlto ? S.oro : S.suave }}>{pc(f.pct)}</span>
                    {dif != null && Math.abs(dif) >= 1 && (
                      <span className="text-[12px]" style={{ color: S.tenue }}>
                        {dif > 0 ? "+" : "−"}
                        {Math.round(Math.abs(dif))} m
                      </span>
                    )}
                  </p>
                  <p className="text-[12px]" style={{ color: S.tenue }}>
                    {uno(f.robos)} robos · {uno(f.alto)} arriba por partido
                  </p>
                  <div className="relative mt-1 h-1.5 w-full rounded-full" style={{ background: "rgba(255,255,255,0.07)" }} aria-hidden>
                    <div className="absolute inset-y-0 left-1/2 w-px" style={{ background: "rgba(255,255,255,0.25)" }} />
                    {media.altura != null && <div className="absolute -top-1 h-3.5 w-[2px] rounded" style={{ left: `${(media.altura / 105) * 100}%`, background: S.tenue }} />}
                    {f.altura != null && <div className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${(f.altura / 105) * 100}%`, background: S.oro, boxShadow: `0 0 6px ${S.oro}` }} />}
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-[15px] font-bold tabular-nums" style={{ color: b === iLlega ? S.oro : S.texto }}>{uno(f.entradas)}</p>
                  <div className="mt-1 h-1.5 w-full rounded-full" style={{ background: "rgba(255,255,255,0.07)" }} aria-hidden>
                    <div className="h-full rounded-full" style={{ width: `${(f.entradas / maxEnt) * 100}%`, background: b === iLlega ? S.oro : S.info }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[12px]" style={{ color: S.tenue }}>
          {nombre}: altura media de sus recuperaciones (metros desde su portería; la raya gris, su media) y % en campo contrario; entradas al área con pase o conducción, por partido. En dorado, el tramo en que más roba arriba y el que más llega.
        </p>
      </div>
      <details className="mt-2 text-[12px] leading-5 text-white/60">
        <summary className="cursor-pointer font-semibold text-white/75">Cómo se calcula</summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>Las mismas cuentas que «Dónde roba cada uno, por tramos» y «Dominio estéril» de la sala de partido, con el evento a evento de Opta de sus últimos partidos.</li>
          <li>Robo: recuperación, intercepción o entrada ganada, sin saques. «Arriba» = en campo contrario (pasado el medio campo).</li>
          <li>Entrada al área: pase completado que acaba dentro del área desde fuera, o conducción que entra en ella. Cada cifra es la media por partido de ese tramo; el 30-45′ y el 75-90′ incluyen el añadido.</li>
        </ul>
      </details>
    </section>
  );
}

"use client";

/*
| PESTAÑA «OPTA» DE LA FICHA INDIVIDUAL (10/11/2026)
|
| Lo de Opta que la ficha no tenía, en un sitio. El percentil frente al puesto
| sigue en «Área de mejora» (OptaPuesto) y la curva de una métrica en
| «Tendencia» (OptaTendencia): aquí no se repiten, se enlazan.
|
| - Cabecera ligera: minutos, partidos, goles/xG, asistencias/xA (opta:jugadores).
| - Partido a partido, con titular o suplente (opta:jugadores-partidos,
|   ~1,6 MB) y su temporada por 90′ frente a la mediana de su familia.
| - Sus remates (opta:remates, ~3 MB), en el campo (opta:castilla-eventos,
|   ~3 MB) y temporada a temporada (opta:hist:*): cada uno se pide SÓLO al
|   abrir su bloque, y se queda en memoria para la pestaña del navegador.
|
| Si Opta no le tiene, no se pinta nada. Cuentas en `lib/opta-jugador.ts`.
|
| 05/12/2026 (expertos, ficha r0): abre con lo visual. Arriba, una frase con
| sus goles frente a sus goles esperados y sus asistencias frente a las
| esperadas, y la base (sus minutos de Opta y contra cuántos se mide). Después
| «Sus remates» y «En el campo», ya abiertos; si no hay nada que pintar, el
| bloque no sale. La tabla partido a partido, debajo: primera columna fija en
| el móvil, cada celda sombreada si queda por encima o por debajo de la mediana
| de su puesto (ajustada a sus minutos), el rival enlaza al análisis de ese
| partido y cada gol a su vídeo.
*/

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, ChevronRight } from "lucide-react";

import { Botonera, Cifra, Panel, fmt } from "@/app/opta/_piezas/comun";
import { useAcciones, useRemates } from "@/app/opta/_piezas/eventos";
import { MapaRemates } from "@/app/opta/_piezas/Remates";
import { TemporadasJugador } from "@/app/opta/_piezas/Temporadas";
import type { DatosOpta } from "@/app/opta/_piezas/useOpta";
import { CampoOpta, SOBRE_CESPED } from "@/components/campo/CampoOpta";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { useEnlaceClipOpta } from "@/hooks/useCortesOpta";
import { CASTILLA_OPTA, DOCS_OPTA, PUESTO_OPTA, aObjetos, num, type MetaOpta, type TablaOpta } from "@/lib/opta";
import { catalogoDe, familiaDe, fechaCorta, type Fila } from "@/lib/opta-analisis";
import { casaOpta } from "@/lib/opta-ficha";
import {
  ALTURAS_CAMPO,
  MINUTOS_REFERENCIA,
  MODOS_CAMPO,
  campoJugador,
  columnasDe,
  medianaFamilia,
  partidosJugador,
  suTemporada,
  valorEnPartido,
  type ModoCampo,
} from "@/lib/opta-jugador";
import { cortoMetrica, defMetrica, nombreMetrica, type DefMetrica } from "@/lib/opta-nombres";
import type { AccionCastilla, Remate } from "@/lib/opta-eventos";
import { urlPostDelPartido } from "@/lib/post-partido";

const ORO = "var(--rmcf-gold-ink, #C8A96B)";

/** «2026-11-08 19:30:00» → «08/11/2026». */
const dia = (iso: string | undefined) => {
  const [a, m, d] = String(iso ?? "").slice(0, 10).split("-");
  return a && m && d ? `${d}/${m}/${a}` : "";
};
const coma = (v: number, d = 1) => v.toFixed(d).replace(".", ",");

/* ------------------------------------------------------------------ */
/*  UN BLOQUE QUE SE ABRE (y sólo entonces pide su documento)          */
/* ------------------------------------------------------------------ */

function Bloque({ titulo, detalle, abierto: inicial = false, children }: { titulo: string; detalle: string; abierto?: boolean; children: ReactNode }) {
  const [abierto, setAbierto] = useState(inicial);
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        className="flex w-full min-w-0 items-start gap-2 px-4 py-3 text-left sm:px-5"
      >
        {abierto ? <ChevronDown size={16} className="mt-0.5 shrink-0 text-white/55" aria-hidden /> : <ChevronRight size={16} className="mt-0.5 shrink-0 text-white/55" aria-hidden />}
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-white">{titulo}</span>
          <span className="block text-[12px] text-white/55">{detalle}</span>
        </span>
      </button>
      {abierto && <div className="min-w-0 px-4 pb-4 sm:px-5">{children}</div>}
    </section>
  );
}

const Cargando = ({ que }: { que: string }) => <div className="h-40 animate-pulse rounded-xl bg-white/[0.05]" role="status" aria-label={`Cargando ${que}`} />;

/* ------------------------------------------------------------------ */
/*  PARTIDO A PARTIDO                                                  */
/* ------------------------------------------------------------------ */

/** Minutos por debajo de los cuales una fila no se sombrea: un gol en 10′ no dice nada. */
const MIN_SOMBRA = 30;

/**
 * Una celda frente a la mediana de su puesto, ajustada a sus minutos en ese
 * partido: «bien», «mal» o nada (cerca de la mediana, estilo sin mejor ni
 * peor, o menos de MIN_SOMBRA′). Porcentajes: ±10 puntos. Cuentas: la mediana
 * por 90′ × sus minutos ÷ 90; por encima con 1,5 veces eso (y al menos una
 * acción entera), por debajo con la mitad (si se esperaba al menos una).
 */
function frenteAMediana(v: number | null, mediana: number | undefined, min: number, d: DefMetrica): "bien" | "mal" | null {
  if (v == null || mediana == null || d.mejor == null || min < MIN_SOMBRA) return null;
  let arriba: boolean | null;
  if (d.tasa) {
    const margen = d.unidad === "porcentaje" ? 10 : Math.abs(mediana) * 0.25;
    arriba = v >= mediana + margen ? true : v <= mediana - margen ? false : null;
  } else {
    const esperado = (mediana * min) / 90;
    const entero = d.unidad === "entero";
    arriba = v >= Math.max(entero ? 1 : 0.1, esperado * 1.5) ? true : esperado >= (entero ? 1 : 0.15) && v <= esperado * 0.5 ? false : null;
  }
  if (arriba == null) return null;
  return arriba === d.mejor ? "bien" : "mal";
}

const SOMBRA = { bien: "rgba(27,158,119,0.18)", mal: "rgba(229,72,77,0.16)" } as const;

function PartidoAPartido({ datos, yo, remates }: { datos: DatosOpta; yo: Fila; remates: Remate[] }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta]>(DOCS_OPTA.jugadoresPartidos);
  /* El vídeo de cada gol (nuestro corte de B2 o ProVision en ese segundo). */
  const clip = useEnlaceClipOpta();
  const id = String(yo.playerId ?? "");
  const [tJugadoresPartidos] = docs;
  const filasGs = useMemo(() => (tJugadoresPartidos ? aObjetos(tJugadoresPartidos) : null), [tJugadoresPartidos]);
  const partidos = useMemo(() => partidosJugador(datos.castillaPartidos, id, filasGs), [datos.castillaPartidos, id, filasGs]);
  const familia = familiaDe(yo);
  const cols = columnasDe(familia);
  const minutos = num(yo.Min) ?? 0;
  const comparable = minutos >= MINUTOS_REFERENCIA;
  /* ~1.000 filas × 8 columnas: barato, sin memo (el compilador de React no puede conservarlo con una fila mutable). */
  const referencias = cols.map((a) => medianaFamilia(datos.jugadores, yo, a));

  if (cargando) return <Cargando que="el partido a partido" />;
  if (!partidos.length) return null;

  const conGs = partidos.filter((p) => p.titular != null);
  const titular = conGs.filter((p) => p.titular).length;
  const n = referencias.find(Boolean)?.n ?? 0;
  const unidad = (a: string) => defMetrica(a, datos.catalogo).unidad;
  const golesDe = (partido: string) => remates.filter((r) => r.partido === partido && r.gol).sort((a, b) => a.minuto - b.minuto);
  const conSombra = comparable && n > 0;

  return (
    <div className="min-w-0">
      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        {conGs.length === partidos.length && (
          <Cifra rotulo="Titular" valor={`${titular} de ${partidos.length}`} detalle={partidos.length - titular ? `${partidos.length - titular} desde el banquillo` : "en todos los que jugó"} />
        )}
        <Cifra rotulo="Minutos por partido" valor={coma(partidos.reduce((s, p) => s + p.min, 0) / partidos.length, 0)} detalle={`${minutos}′ en ${partidos.length} partidos`} />
        {conGs.length === partidos.length && titular > 0 && (
          <Cifra rotulo="Minutos de titular" valor={coma(conGs.filter((p) => p.titular).reduce((s, p) => s + p.min, 0) / titular, 0)} detalle="de media cuando sale de inicio" />
        )}
      </div>

      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[560px] text-left text-[12px] tabular-nums">
          <thead>
            <tr className="border-b border-white/10 text-[11px] text-white/55">
              <th className="sticky left-0 z-10 bg-[#11161D] py-1.5 pr-3 font-semibold">Partido</th>
              <th className="py-1.5 pr-3 font-semibold" title="Titular o suplente">T/S</th>
              <th className="py-1.5 pr-3 text-right font-semibold">Min</th>
              {cols.map((a) => (
                <th key={a} className="py-1.5 pr-3 text-right font-semibold" title={nombreMetrica(a, datos.catalogo)}>
                  {cortoMetrica(a, datos.catalogo)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {partidos.map((p) => {
              const goles = golesDe(p.partido);
              return (
                <tr key={p.partido} className="border-b border-white/[0.06]">
                  {/* Fija en el móvil (05/12/2026): al desplazar las cifras se sigue sabiendo qué partido es. Parte en dos renglones, sin «…». */}
                  <td className="sticky left-0 z-10 min-w-[8.5rem] max-w-[11rem] bg-[#11161D] py-1.5 pr-3 align-top leading-snug text-white/80">
                    <span className="text-white/50">{fechaCorta(p.fecha)}</span> ·{" "}
                    {p.rival ? (
                      <a href={urlPostDelPartido(p.fecha, p.rival)} className="underline decoration-white/25 underline-offset-2 hover:decoration-current" title={`Análisis del partido contra ${p.rival}`}>
                        {p.rival}
                      </a>
                    ) : null}
                    {goles.map((g) => {
                      const href = clip(g, "shots");
                      return href ? (
                        <a
                          key={`${g.parte}-${g.segundo}`}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-1 inline-block whitespace-nowrap rounded-full border border-white/15 px-1.5 text-[10.5px] font-semibold"
                          style={{ color: ORO }}
                          title={`Su gol del ${g.minuto}′: vídeo`}
                        >
                          ▶ gol {g.minuto}′
                        </a>
                      ) : null;
                    })}
                  </td>
                  <td className="py-1.5 pr-3 align-top text-white/70">{p.titular == null ? "" : p.titular ? "T" : "S"}</td>
                  <td className="py-1.5 pr-3 text-right align-top text-white/75">{p.min}</td>
                  {cols.map((a, i) => {
                    const v = valorEnPartido(p, a);
                    const marca = conSombra ? frenteAMediana(v, referencias[i]?.mediana, p.min, defMetrica(a, datos.catalogo)) : null;
                    return (
                      <td key={a} className="py-1.5 pr-3 text-right align-top text-white/80" style={marca ? { background: SOMBRA[marca] } : undefined}>
                        {fmt(v, unidad(a))}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          {comparable && (
            <tfoot>
              <tr className="border-t border-white/20 font-semibold">
                <td colSpan={3} className="sticky left-0 z-10 bg-[#11161D] py-1.5 pr-3 text-white/85">
                  Su temporada <span className="font-normal text-white/50">por 90′</span>
                </td>
                {cols.map((a) => (
                  <td key={a} className="py-1.5 pr-3 text-right" style={{ color: ORO }}>
                    {fmt(suTemporada(yo, a), unidad(a))}
                  </td>
                ))}
              </tr>
              {n > 0 && (
                <tr>
                  <td colSpan={3} className="sticky left-0 z-10 bg-[#11161D] py-1.5 pr-3 text-white/60">
                    Mediana de los {familia.toLowerCase()} <span className="text-white/45">por 90′</span>
                  </td>
                  {referencias.map((r, i) => (
                    <td key={cols[i]} className="py-1.5 pr-3 text-right text-white/60">
                      {r ? fmt(r.mediana, unidad(cols[i])) : ""}
                    </td>
                  ))}
                </tr>
              )}
            </tfoot>
          )}
        </table>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-white/45">
        Cada fila, lo que hizo en ese partido (los porcentajes, en ese partido); el rival abre el análisis de ese partido y «▶ gol», el vídeo de su gol.
        {conSombra
          ? ` En verde, mejor que la mediana de su puesto para sus minutos de ese partido; en rojo, peor (sin color: cerca de la mediana, o menos de ${MIN_SOMBRA}′).`
          : ""}
        {comparable
          ? ` Abajo, su temporada por 90′ y la mediana por 90′ de los ${n} ${familia.toLowerCase()} de toda la categoría con ${MINUTOS_REFERENCIA}′ o más (los porcentajes, tal cual).`
          : ` Con ${minutos}′ aún no se compara por 90′: hacen falta ${MINUTOS_REFERENCIA}′.`}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  EN EL CAMPO                                                        */
/* ------------------------------------------------------------------ */

function EnElCampo({ yo, acciones }: { yo: Fila; acciones: AccionCastilla[] }) {
  /* 18/11/2026: cada acción abre su vídeo (nuestro corte de B2 o ProVision en ese segundo). */
  const clip = useEnlaceClipOpta();
  const id = String(yo.playerId ?? "");
  const [elegido, setElegido] = useState<ModoCampo>("progresivos");
  const porModo = useMemo(() => MODOS_CAMPO.map((m) => ({ ...m, c: campoJugador(acciones, id, m.clave) })), [acciones, id]);
  const minutos = num(yo.Min) ?? 0;

  const disponibles = porModo.filter((m) => m.c.acciones.length > 0);
  if (!disponibles.length) return null;
  const visto = disponibles.find((m) => m.clave === elegido) ?? disponibles[0];
  const { c } = visto;
  const total = c.acciones.length;

  return (
    <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Botonera etiqueta="Qué acciones" valor={visto.clave} alCambiar={setElegido} opciones={disponibles.map((m) => ({ clave: m.clave, nombre: m.nombre }))} />
      </div>
      <p className="mb-3 text-[12px] text-white/55">{visto.que}</p>
      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <Cifra
          rotulo="En la temporada"
          valor={String(total)}
          detalle={
            minutos >= MINUTOS_REFERENCIA
              ? `${coma((total / minutos) * 90, 2)} por 90′`
              : `en ${c.partidos} partidos`
          }
        />
        {ALTURAS_CAMPO.map((h) => (
          <Cifra key={h.clave} rotulo={h.nombre} valor={String(c.porAltura[h.clave])} detalle={`${Math.round((c.porAltura[h.clave] / total) * 100)} % de las suyas`} />
        ))}
      </div>
      {visto.clave === "progresivos" && c.pases > 0 && (
        <p className="mb-2 text-[12px] text-white/60">
          {coma((total / c.pases) * 100)} de cada 100 pases suyos son progresivos ({c.pases} pases en el evento a evento, saques de banda incluidos).
        </p>
      )}
      <CampoOpta ariaLabel={`${visto.nombre} de ${String(yo.jugador ?? "")}`} maxAlto={420}>
        {(p) => (
          <>
            {[33.3, 66.7].map((x) => {
              const [x1, y1] = p(x, 0);
              const [x2, y2] = p(x, 100);
              return <line key={x} x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: "rgba(242,201,76,0.35)", strokeWidth: 2, strokeDasharray: "10 10" }} />;
            })}
            {visto.clave === "progresivos" && (
              <defs>
                <marker id="punta-ficha" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: SOBRE_CESPED.nuestro }} />
                </marker>
              </defs>
            )}
            {c.acciones.map((a, i) => {
              const titulo = `${fechaCorta(a.fecha)} · ${a.rival} · ${a.minuto}′${a.receptor && visto.clave === "progresivos" ? ` → ${a.receptor}` : ""}`;
              if (visto.clave === "progresivos" && a.finX != null && a.finY != null) {
                const [x1, y1] = p(a.x, a.y);
                const [x2, y2] = p(a.finX, a.finY);
                return (
                  <a key={i} href={clip(a, "passes")} target="_blank" rel="noopener noreferrer" style={{ cursor: "pointer" }}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      markerEnd="url(#punta-ficha)"
                      style={{ stroke: a.ocasion ? "#FFFFFF" : SOBRE_CESPED.nuestro, strokeOpacity: 0.7, strokeWidth: a.ocasion ? 4 : 3 }}
                    >
                      <title>{`${titulo}${a.ocasion ? " · acaba en ocasión" : ""} · pincha: vídeo`}</title>
                    </line>
                  </a>
                );
              }
              const [cx, cy] = p(a.x, a.y);
              return (
                <a key={i} href={clip(a)} target="_blank" rel="noopener noreferrer" style={{ cursor: "pointer" }}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={11}
                    style={{ fill: visto.clave === "defensivas" ? SOBRE_CESPED.verde : SOBRE_CESPED.rival, fillOpacity: 0.75, stroke: "rgba(0,0,0,0.4)", strokeWidth: 1.5 }}
                  >
                    <title>{`${titulo} · pincha: vídeo`}</title>
                  </circle>
                </a>
              );
            })}
          </>
        )}
      </CampoOpta>
      <p className="mt-1.5 text-[11px] text-white/45">Atacando siempre hacia la derecha. Las rayas parten el campo en tres tercios iguales: primer tercio, tercio medio y último tercio.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  TEMPORADA A TEMPORADA                                              */
/* ------------------------------------------------------------------ */

function Temporadas({ datos, yo, nombre, apodo }: { datos: DatosOpta; yo: Fila; nombre: string; apodo?: string }) {
  /* Las mismas claves que pide TemporadasJugador: se comparten en memoria. */
  const indice = useDocsOpta<[{ temporadas?: { clave: string; actual?: boolean }[] }]>("opta:temporadas");
  const pasadas = useMemo(() => {
    const xs = (indice.docs[0]?.temporadas ?? []).filter((t) => !t.actual).map((t) => t.clave);
    return xs.length ? xs : ["2025-2026", "2024-2025"];
  }, [indice.docs]);
  const hist = useDocsOpta<TablaOpta[]>(...pasadas.map((t) => `opta:hist:${t}:jugadores`));
  const id = String(yo.playerId ?? "");
  /* Con su nombre de la plantilla, la temporada pasada se completa con Wyscout (12/11/2026). */
  const wyscout = useMemo(() => ({ nombre, apodo }), [nombre, apodo]);

  if (indice.cargando || hist.cargando) return <Cargando que="sus temporadas pasadas" />;
  return (
    <TemporadasJugador
      datos={datos}
      playerId={id}
      minimo={MINUTOS_REFERENCIA}
      wyscout={wyscout}
      sinPasado={<p className="text-[12px] text-white/55">Ni Opta (25/26 sólo trae el grupo del Castilla; 24/25, el grupo 1) ni Wyscout le tienen en la temporada pasada.</p>}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  LA PESTAÑA                                                         */
/* ------------------------------------------------------------------ */

/** Lo de Opta del Castilla y su fila (la pestaña Opta y sus goles en Vídeos). */
function useOptaJugador(nombre: string, apodo?: string) {
  const { docs, cargando } = useDocsOpta<[MetaOpta, TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.meta, DOCS_OPTA.jugadores, DOCS_OPTA.castilla, DOCS_OPTA.castillaPartidos);
  const [meta, tJugadores, tCastilla, tCastillaPartidos] = docs;

  const datos = useMemo<DatosOpta>(
    () => ({
      meta,
      catalogo: catalogoDe(meta),
      equipos: [],
      partidos: [],
      jugadores: aObjetos(tJugadores),
      castilla: aObjetos(tCastilla),
      castillaPartidos: aObjetos(tCastillaPartidos),
      grupos: new Map(),
    }),
    [meta, tJugadores, tCastilla, tCastillaPartidos],
  );
  const yo = useMemo(() => casaOpta(nombre, apodo, datos.jugadores.filter((f) => f.teamId === CASTILLA_OPTA)), [nombre, apodo, datos.jugadores]);
  return { cargando, meta, datos, yo };
}

/**
 * SUS GOLES EN VÍDEO (05/12/2026, expertos r1: «incluir aquí el vídeo de sus
 * goles»). Arriba de la pestaña Vídeos: cada gol suyo de Opta con su rival,
 * su minuto y su xG, a un toque del vídeo (nuestro corte de B2 o ProVision en
 * ese segundo), y cuántos partidos suyos tiene Opta. Sin goles, no sale.
 */
export function GolesEnVideo({ nombre, apodo, onCuenta }: { nombre: string; apodo?: string; onCuenta?: (n: number) => void }) {
  const { cargando, datos, yo } = useOptaJugador(nombre, apodo);
  const { remates, cargando: cargaRemates } = useRemates(datos);
  const clip = useEnlaceClipOpta();
  const id = String(yo?.playerId ?? "");
  const goles = useMemo(
    () => (id ? remates.filter((r) => r.tiradorId === id && r.gol).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.parte - a.parte || b.segundo - a.segundo) : []),
    [remates, id],
  );
  const conVideo = goles.map((g) => ({ g, href: clip(g, "shots") })).filter((x): x is { g: Remate; href: string } => Boolean(x.href));
  const listo = !cargando && !cargaRemates;
  const cuenta = listo ? conVideo.length : null;
  useEffect(() => {
    if (cuenta != null) onCuenta?.(cuenta);
  }, [cuenta, onCuenta]);
  if (!listo || !conVideo.length) return null;
  const jugados = new Set(datos.castillaPartidos.filter((f) => String(f.playerId ?? "") === id && (num(f.Min) ?? 0) > 0).map((f) => String(f.partido ?? ""))).size;

  return (
    <section className="min-w-0 rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.05] p-4">
      <h4 className="text-sm font-semibold text-white">
        Sus goles en vídeo · {conVideo.length}
        {jugados ? <span className="font-normal text-white/60"> en {jugados} partidos con Opta</span> : null}
      </h4>
      <p className="text-[11px] text-white/55">Cada gol, con el minuto y su xG (la probabilidad de gol del remate). Fuente: Opta.</p>
      <ul className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {conVideo.map(({ g, href }) => (
          <li key={`${g.partido}-${g.parte}-${g.segundo}`} className="min-w-0">
            <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-[52px] min-w-0 items-center gap-2 rounded-xl border border-white/12 bg-black/10 px-3 py-2 transition hover:border-[#C8A96B]/60">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-bold text-black" style={{ background: ORO }} aria-hidden>▶</span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-white [overflow-wrap:anywhere]">{g.rival || "Gol"} · {g.minuto}′</span>
                <span className="block text-[11px] text-white/55">{fechaCorta(g.fecha)} · xG {coma(g.xG, 2)}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OptaFicha({ nombre, apodo, alIr }: { nombre: string; apodo?: string; alIr?: (pestana: "mejora" | "tendencia") => void }) {
  const { cargando, meta, datos, yo } = useOptaJugador(nombre, apodo);
  /* 05/12/2026: se piden aquí (y no al abrir el bloque) para saber si hay algo que pintar; si no, el bloque no sale. */
  const { remates: todosRemates, cargando: cargaRemates } = useRemates(datos);
  const { acciones, cargando: cargaAcciones } = useAcciones(datos);
  const idYo = String(yo?.playerId ?? "");
  const susRemates = useMemo(() => (idYo ? todosRemates.filter((r) => r.tiradorId === idYo) : []), [todosRemates, idYo]);
  const conCampo = useMemo(() => (idYo ? MODOS_CAMPO.some((m) => campoJugador(acciones, idYo, m.clave).acciones.length > 0) : false), [acciones, idYo]);

  if (cargando) return <Cargando que="los datos de Opta" />;
  if (!yo || !(num(yo.Min) ?? 0)) return null;

  const minutos = num(yo.Min) ?? 0;
  const esPortero = familiaDe(yo) === "Porteros";
  const hasta = dia(meta?.temporada?.ultimoPartido);
  const fuente = `Fuente: Opta${hasta ? ` · hasta el partido del ${hasta}` : ""}`;
  const remates = num(yo.ShtIncBl) ?? 0;
  const familia = familiaDe(yo);
  /* La base: contra cuántos de su puesto se mide (la misma regla que la mediana de la tabla). */
  const comparables = datos.jugadores.filter((f) => f.playerId !== yo.playerId && familiaDe(f) === familia && (num(f.Min) ?? 0) >= MINUTOS_REFERENCIA).length;
  const partidosJugados = num(yo.GM);
  const base = `Base de Opta: ${minutos}′${partidosJugados ? ` en ${partidosJugados} partidos` : ""}${minutos >= MINUTOS_REFERENCIA && comparables >= 10 ? `, frente a ${comparables} ${familia.toLowerCase()} de Primera RFEF con ${MINUTOS_REFERENCIA}′ o más` : ""}. Wyscout cuenta sus minutos a su manera: en Área de mejora salen otros.`;

  /* La conclusión de arriba, sólo con dato (05/12/2026, expertos). */
  const goles = num(yo.Goal);
  const xG = num(yo.ExpG);
  const asis = num(yo.Ast);
  const xA = num(yo.xA);
  const frases: string[] = [];
  if (!esPortero && goles != null && xG != null && (goles > 0 || xG >= 0.5)) {
    const d = goles - xG;
    frases.push(
      `${goles} ${goles === 1 ? "gol" : "goles"} con ${coma(xG)} goles esperados (xG: los goles que suelen salir de remates como los suyos): ${d >= 1 ? "marca más de lo que le llega" : d <= -1 ? "le llegan ocasiones para marcar más" : "marca lo que le llega"}.`,
    );
  }
  if (!esPortero && asis != null && xA != null && (asis > 0 || xA >= 0.5)) {
    const d = asis - xA;
    frases.push(
      `${asis} ${asis === 1 ? "asistencia" : "asistencias"} con ${coma(xA)} esperadas (xA: los goles que suelen salir de pases como los suyos): ${d >= 1 ? "sus compañeros convierten más de lo normal sus pases" : d <= -1 ? "a sus pases les falta el remate de los compañeros" : "sus pases dan lo que se espera"}.`,
    );
  }
  const cifras = esPortero
    ? [
        { rotulo: "Paradas", valor: num(yo.Saves), detalle: "" },
        { rotulo: "Goles encajados", valor: num(yo.GAg), detalle: num(yo.ExpGAg) != null ? `xG en contra ${coma(num(yo.ExpGAg) ?? 0)}` : "" },
      ]
    : [
        { rotulo: "Goles", valor: num(yo.Goal), detalle: num(yo.ExpG) != null ? `xG ${coma(num(yo.ExpG) ?? 0, 2)} (goles esperados)` : "" },
        { rotulo: "Asistencias", valor: num(yo.Ast), detalle: num(yo.xA) != null ? `xA ${coma(num(yo.xA) ?? 0, 2)} (asistencias esperadas)` : "" },
      ];

  return (
    <div className="min-w-0 space-y-4">
      <Panel
        titulo={
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span>Opta · {String(yo.jugador ?? "")}</span>
            <span className="text-sm font-normal text-white/55">{[PUESTO_OPTA[String(yo.puesto ?? "")] ?? "", "Primera RFEF"].filter(Boolean).join(" · ")}</span>
          </span>
        }
        subtitulo={
          <>
            {fuente}. Liga, esta temporada.
            <span className="mt-0.5 block text-white/60">{base}</span>
          </>
        }
        derecha={
          <Link
            href="/data-analisis?area=plantilla"
            className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-white/70 hover:text-white"
          >
            La plantilla por 90′ <ArrowUpRight size={12} aria-hidden />
          </Link>
        }
      >
        {frases.length > 0 && (
          <div className="mb-3 space-y-1 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] px-3 py-2 text-[13px] leading-snug text-white/85">
            {frases.map((f) => (
              <p key={f}>{f}</p>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Cifra rotulo="Minutos" valor={String(minutos)} detalle={num(yo.GM) ? `${num(yo.GM)} partidos` : ""} />
          {cifras
            .filter((c) => c.valor != null)
            .map((c) => (
              <Cifra key={c.rotulo} rotulo={c.rotulo} valor={String(c.valor)} detalle={c.detalle || undefined} />
            ))}
          {!esPortero && remates > 0 && <Cifra rotulo="Remates" valor={String(remates)} detalle={num(yo.SOG) != null ? `${num(yo.SOG)} a puerta` : undefined} />}
        </div>
        {alIr && (
          <p className="mt-3 text-[12px] text-white/55">
            Su percentil frente a los de su puesto está en{" "}
            <button type="button" onClick={() => alIr("mejora")} className="font-semibold underline underline-offset-2" style={{ color: ORO }}>
              Área de mejora
            </button>
            ; la curva de cada métrica partido a partido, en{" "}
            <button type="button" onClick={() => alIr("tendencia")} className="font-semibold underline underline-offset-2" style={{ color: ORO }}>
              Tendencia
            </button>
            .
          </p>
        )}
      </Panel>

      {/* 05/12/2026 (expertos): lo visual, primero y abierto; si no carga, su estado; si no hay nada, fuera. */}
      {!esPortero && remates > 0 && (cargaRemates || susRemates.length > 0) && (
        <Bloque titulo="Sus remates" detalle={`Los ${remates} remates, uno a uno, con su xG (la probabilidad de gol de cada remate). ${fuente}, evento a evento.`} abierto>
          {cargaRemates ? (
            <Cargando que="sus remates" />
          ) : (
            <MapaRemates remates={susRemates} conTirador={false} ariaLabel={`Mapa de remates de ${String(yo.jugador ?? "")}`} maxAlto={380} />
          )}
        </Bloque>
      )}

      {!esPortero && (cargaAcciones || conCampo) && (
        <Bloque titulo="En el campo" detalle={`Dónde hace sus pases progresivos, dónde corta y dónde pierde el balón. ${fuente}, evento a evento.`} abierto>
          {cargaAcciones ? <Cargando que="sus acciones en el campo" /> : <EnElCampo yo={yo} acciones={acciones} />}
        </Bloque>
      )}

      <Bloque titulo="Partido a partido" detalle="Titular o suplente, sus minutos y lo principal de su puesto en cada partido; abajo, su temporada frente a la mediana de su puesto." abierto>
        <PartidoAPartido datos={datos} yo={yo} remates={susRemates} />
      </Bloque>

      <Bloque titulo="Temporada a temporada" detalle="Equipo, minutos y lo principal de cada temporada, con su percentil. Si Opta no tiene entera la temporada pasada, se completa con Wyscout.">
        <Temporadas datos={datos} yo={yo} nombre={nombre} apodo={apodo} />
      </Bloque>
    </div>
  );
}

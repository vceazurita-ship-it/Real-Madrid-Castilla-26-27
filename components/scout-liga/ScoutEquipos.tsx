"use client";

/*
|--------------------------------------------------------------------------
| SCOUT DE LA LIGA · EQUIPOS (/scout-liga-equipos, 29/11/2026)
|--------------------------------------------------------------------------
|
| «Y lo mismo con los equipos en comportamientos colectivos.» Once
| comportamientos con Wyscout (Team Stats, sólo nuestro grupo) y Opta (los
| dos grupos), con el percentil frente a su grupo:
|
|   1. Avisos: quién lidera cada comportamiento en su grupo y quién se sale
|      en una métrica concreta.
|   2. Huella colectiva: equipo × comportamiento, ordenable.
|   3. Mapa de estilos: dos comportamientos en los ejes.
|   4. La ficha de cada equipo con su radar.
|
| Las cuentas en lib/scout-liga/equipos.ts; lo común con la de jugadores en
| ./comun.tsx. `?equipo=<clave>` abre la ficha (la usa la ficha del jugador).
*/

import Link from "next/link";
import { useState } from "react";
import { BellRing, ExternalLink, Grid3x3, Map as MapaIcono, Shield, Zap } from "lucide-react";

import { AbpHeader, Dialog, Notice, Segmented, Select } from "@/components/abp/ui";
import { EsqueletoPantalla, EstadoError } from "@/components/ui/estados";
import { COMPARADO, ORO, colorPercentil, tinta } from "@/components/data/graficas";
import { CORTO_GRUPO, NOMBRE_GRUPO, pasaGrupo, type FiltroGrupo } from "@/lib/scout-liga/fuentes";
import {
  COMPORTAMIENTOS,
  alertasEquipos,
  notaDe,
  rasgosDe,
  type AlertaEquipo,
  type FichaEquipo,
  type LecturaColectiva,
} from "@/lib/scout-liga/equipos";

import { EtiquetaEquipo, SelectorModoEquipo, useEscudoDe, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { InterruptorNombres, cabeCaja, useEscudosVisibles, type CajaTexto, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";

import { useProximoRival } from "@/hooks/useAbpLigas";
import { mismoEquipo } from "@/lib/data-analisis/nombres";

import { BarraNota, ChipP, Cifra, Escudo, Marco, MenosEsMejor, Radar, SelloFuente, fechaCorta, useAncho, useScout } from "./comun";

/** ¿Es el próximo rival del Castilla? (calendario de BeSoccer; nombre cruzado palabra a palabra). */
const esProximo = (f: FichaEquipo, proximo: string) => Boolean(proximo) && !f.equipo.esCastilla && [f.equipo.nombre, f.equipo.nombreWy, f.equipo.nombreOpta].some((n) => n && mismoEquipo(n, proximo));

const pedidoEnUrl = () => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("equipo"));

const mezcla = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/** «Real Madrid Castilla» → «R. M. Castilla» no; se corta por palabras para la etiqueta del mapa. */
const corto = (n: string) => (n.length <= 14 ? n : n.split(" ").sort((a, b) => b.length - a.length)[0]);

export function ScoutEquipos() {
  const { scout, fallo, reintenta } = useScout();
  const [grupo, setGrupo] = useState<FiltroGrupo>("nuestro");
  const [solo, setSolo] = useState("todos");
  const [orden, setOrden] = useState(COMPORTAMIENTOS[0].clave);
  const [ejeX, setEjeX] = useState("posesion");
  const [ejeY, setEjeY] = useState("presion");
  const [abierto, setAbierto] = useState<string | null>(pedidoEnUrl);
  const [verTodas, setVerTodas] = useState(false);
  const proximo = useProximoRival();

  if (fallo)
    return (
      <Marco>
        <EstadoError titulo="No se ha podido cargar el scout de la liga" onReintentar={reintenta} />
      </Marco>
    );
  if (!scout)
    return (
      <Marco>
        <EsqueletoPantalla titulo="el scout de la liga" />
      </Marco>
    );

  const visibles = scout.fichasEquipo.filter((f) => pasaGrupo(f.equipo.grupo, grupo));
  const alertas = alertasEquipos(scout.fichasEquipo, grupo, solo);
  const mostradas = verTodas ? alertas : alertas.slice(0, 9);
  const ficha = abierto ? (scout.fichasEquipo.find((f) => f.equipo.clave === abierto) ?? null) : null;
  const conWy = scout.fichasEquipo.filter((f) => f.partidosWy >= 3).length;

  return (
    <Marco>
      <AbpHeader
        area="RMCF Castilla · Datos y liga"
        title="Equipos de la liga"
        lead="Los comportamientos colectivos que más destacan en los dos grupos de Primera RFEF —presión, salida, juego directo, centros, transiciones, balón parado…— con Wyscout y Opta, y el percentil de cada equipo frente a su grupo."
      />

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Cifra valor={scout.fichasEquipo.length} texto="equipos de los dos grupos" />
        <Cifra valor={COMPORTAMIENTOS.length} texto="comportamientos colectivos" />
        <Cifra valor={alertas.length} texto="avisos con los filtros de ahora" />
        <Cifra
          valor={<span className="text-base sm:text-lg">{[scout.optaHasta && `Opta ${fechaCorta(scout.optaHasta)}`, scout.wyHasta && `WY ${fechaCorta(scout.wyHasta)}`].filter(Boolean).join(" · ")}</span>}
          texto="hasta dónde llega cada fuente"
        />
      </div>

      {conWy > 0 && conWy < scout.fichasEquipo.length && (
        <div className="mt-4">
          <Notice title="Wyscout, sólo en nuestro grupo">
            Los informes de equipo de Wyscout están bajados para los {conWy} del grupo del Castilla; en el otro grupo cada comportamiento sale sólo con Opta. El percentil es siempre contra los de su grupo.
          </Notice>
        </div>
      )}

      <section className="mt-5 flex flex-wrap items-end gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Filtros">
        <div className="min-w-0">
          <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">Grupo</span>
          <Segmented<FiltroGrupo>
            ariaLabel="Grupo"
            value={grupo}
            onChange={(g) => {
              setGrupo(g);
              setVerTodas(false);
            }}
            options={[
              { key: "nuestro", label: CORTO_GRUPO[0] },
              { key: "otro", label: CORTO_GRUPO[1] },
              { key: "ambos", label: "Los dos" },
            ]}
          />
        </div>
        {/* 30/11/2026: en el móvil, el selector en su propia fila (con flex-1 se encogía a nada y se cortaba «COMPORT…»). */}
        <div className="w-full min-w-0 sm:w-auto sm:flex-1 sm:max-w-xs">
          <Select
            label="Comportamiento"
            value={solo}
            onChange={(v) => {
              setSolo(v);
              if (v !== "todos") setOrden(v);
              setVerTodas(false);
            }}
            options={[{ value: "todos", label: "Todos" }, ...COMPORTAMIENTOS.map((c) => ({ value: c.clave, label: c.nombre }))]}
          />
        </div>
      </section>

      {/* AVISOS */}
      <section className="mt-6" aria-labelledby="titulo-avisos-eq">
        <h2 id="titulo-avisos-eq" className="flex items-center gap-2 text-lg font-semibold text-white">
          <BellRing size={17} className="text-[#C8A96B]" aria-hidden /> Qué equipos destacan y en qué
        </h2>
        <p className="mt-1 text-[12px] text-white/50">Líder: el primero de su grupo en ese comportamiento, con nota 75 o más. Extremo: una métrica en P95 o más de su grupo.</p>
        {mostradas.length > 0 ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {mostradas.map((a) => (
              <TarjetaEquipo key={a.id} alerta={a} onAbre={() => setAbierto(a.ficha.equipo.clave)} />
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-sm text-white/55">Nadie se separa tanto de su grupo en este comportamiento.</p>
        )}
        {alertas.length > mostradas.length && (
          <button type="button" onClick={() => setVerTodas(true)} className="mt-3 rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 transition hover:bg-white/[0.06] hover:text-white">
            Ver los {alertas.length} avisos
          </button>
        )}
      </section>

      <Huella fichas={visibles} orden={orden} onOrden={setOrden} onAbre={setAbierto} proximo={proximo} />

      <MapaEstilos fichas={visibles} ejeX={ejeX} ejeY={ejeY} onX={setEjeX} onY={setEjeY} onAbre={setAbierto} dosGrupos={grupo === "ambos"} proximo={proximo} />

      {ficha && <FichaEquipoDialogo ficha={ficha} onClose={() => setAbierto(null)} />}
    </Marco>
  );
}

/* ------------------------------------------------------------------ */
/*  TARJETA                                                            */
/* ------------------------------------------------------------------ */

function MotivoEq({ m }: { m: LecturaColectiva }) {
  return (
    /* 01/12/2026 (S23): en el móvil, el nombre entero arriba y cifra, P y fuente debajo a la derecha. */
    <li className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] sm:flex-nowrap">
      <span className="min-w-0 basis-full text-white/75 sm:flex-1 sm:basis-auto sm:truncate" title={m.nombre}>
        {m.nombre}
        {m.metrica.inv && <MenosEsMejor />}
      </span>
      <span className="ml-auto inline-flex shrink-0 items-center gap-2">
        <span className="tabular-nums text-white/55">{m.texto}</span>
        <ChipP p={m.percentil} />
        <SelloFuente fuente={m.metrica.fuente} />
      </span>
    </li>
  );
}

/**
 * La misma métrica con las dos fuentes, en una sola línea (30/11/2026):
 * «Posesión» salía dos veces (Wyscout 60,0 % y Opta 59,7 %).
 */
function MotivosEq({ motivos }: { motivos: LecturaColectiva[] }) {
  const grupos: LecturaColectiva[][] = [];
  for (const m of motivos) {
    const ya = grupos.find((g) => g[0].nombre.toLowerCase() === m.nombre.toLowerCase());
    if (ya) ya.push(m);
    else grupos.push([m]);
  }
  return (
    <>
      {grupos.map((g) =>
        g.length === 1 ? (
          <MotivoEq key={`${g[0].metrica.fuente}:${g[0].metrica.clave}`} m={g[0]} />
        ) : (
          <li key={g.map((m) => `${m.metrica.fuente}:${m.metrica.clave}`).join("|")} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px] sm:flex-nowrap">
            {/* 01/12/2026 (S23): en el móvil el nombre entero y debajo una fila por fuente (WY / Opta). */}
            <span className="min-w-0 basis-full text-white/75 sm:flex-1 sm:basis-auto sm:truncate" title={g[0].nombre}>
              {g[0].nombre}
              {g[0].metrica.inv && <MenosEsMejor />}
            </span>
            {g.map((m) => (
              <span key={m.metrica.fuente} className="ml-auto inline-flex shrink-0 basis-full items-center justify-end gap-1.5 sm:ml-0 sm:basis-auto">
                <span className="tabular-nums text-white/55">{m.texto}</span>
                <ChipP p={m.percentil} />
                <SelloFuente fuente={m.metrica.fuente} />
              </span>
            ))}
          </li>
        ),
      )}
    </>
  );
}

function TarjetaEquipo({ alerta, onAbre }: { alerta: AlertaEquipo; onAbre: () => void }) {
  const e = alerta.ficha.equipo;
  const n = notaDe(alerta.ficha, alerta.comportamiento.clave);
  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:bg-white/[0.05]" style={e.esCastilla ? { boxShadow: `inset 3px 0 0 ${ORO}` } : undefined}>
      <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
        {alerta.tipo === "lider" ? <Zap size={12} className="text-[#C8A96B]" aria-hidden /> : <BellRing size={12} className="text-[#C8A96B]" aria-hidden />}
        {alerta.tipo === "lider" ? "Líder" : "Extremo"} · {alerta.comportamiento.nombre}
        <span className="ml-auto whitespace-nowrap normal-case tracking-normal">{CORTO_GRUPO[e.grupo]}</span>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <Escudo equipo={e.nombre} tam={34} />
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onAbre} className="block max-w-full text-left text-sm font-semibold leading-snug text-white underline-offset-2 hover:underline">
            {alerta.titulo}
          </button>
          <p className="mt-0.5 text-[11px] text-white/50">{alerta.comportamiento.que}</p>
        </div>
        {n && (
          <span className="shrink-0 text-right">
            <span className="block text-lg font-bold tabular-nums" style={{ color: colorPercentil(n.nota) }}>
              {n.nota}
            </span>
            <span className="block text-[10px] text-white/45">
              {n.puesto}.º de {n.de}
            </span>
          </span>
        )}
      </div>
      <ul className="mt-3 space-y-1.5 border-t border-white/10 pt-3">
        <MotivosEq motivos={alerta.motivos} />
      </ul>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/*  HUELLA COLECTIVA (equipo × comportamiento)                         */
/* ------------------------------------------------------------------ */

function Huella({ fichas, orden, onOrden, onAbre, proximo }: { fichas: FichaEquipo[]; orden: string; onOrden: (c: string) => void; onAbre: (clave: string) => void; proximo: string }) {
  if (!fichas.length) return null;
  const filas = [...fichas].sort((a, b) => (notaDe(b, orden)?.nota ?? -1) - (notaDe(a, orden)?.nota ?? -1));
  const ordenado = COMPORTAMIENTOS.find((c) => c.clave === orden);
  return (
    <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03]" aria-labelledby="titulo-huella">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50">¿Cómo es cada equipo?</p>
          <h2 id="titulo-huella" className="mt-0.5 flex items-center gap-2 text-base font-bold text-white">
            <Grid3x3 size={15} className="text-[#C8A96B]" aria-hidden /> Huella colectiva, ordenada por {ordenado?.nombre.toLowerCase()}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[11px] text-white/45">Pulsa una columna para ordenar; un equipo, para su ficha.</p>
          <SelectorModoEquipo />
        </div>
      </header>
      {/* Leyenda junto a la tabla (30/11/2026), no sólo al pie. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-white/10 px-4 py-2 text-[11px] text-white/55 sm:px-5">
        <span className="inline-flex items-center gap-1.5">
          <span>0</span>
          <span aria-hidden className="h-2.5 w-24 rounded-sm" style={{ background: `linear-gradient(90deg, ${mezcla(COMPARADO, 6)}, ${mezcla(COMPARADO, 61)})` }} />
          <span>100</span>
          <span className="text-white/45">· 50 = la media de su grupo</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: ORO }} /> Castilla
        </span>
        {fichas.some((f) => esProximo(f, proximo)) && (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm border-2" style={{ borderColor: COMPARADO }} /> Próximo rival
          </span>
        )}
      </div>
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full min-w-[860px] border-separate border-spacing-0 text-[12px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-[#0B0F14] px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Equipo</th>
              {COMPORTAMIENTOS.map((c) => (
                <th key={c.clave} className="px-1 py-2 align-bottom">
                  <button
                    type="button"
                    onClick={() => onOrden(c.clave)}
                    title={c.que}
                    aria-pressed={c.clave === orden}
                    className={`w-full rounded-md px-1 py-1 text-[10px] font-semibold leading-tight transition ${c.clave === orden ? "bg-[#C8A96B] text-black" : "text-white/55 hover:bg-white/[0.06] hover:text-white"}`}
                  >
                    {c.nombre}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const prox = esProximo(f, proximo);
              return (
              <tr key={f.equipo.clave} style={f.equipo.esCastilla ? { background: mezcla(ORO, 10) } : prox ? { background: mezcla(COMPARADO, 8) } : undefined}>
                <th scope="row" className="sticky left-0 z-10 bg-[#0B0F14] px-2 py-1 text-left font-normal shadow-[4px_0_6px_-4px_rgba(0,0,0,0.35)] sm:px-3" style={f.equipo.esCastilla ? { boxShadow: `inset 3px 0 0 ${ORO}` } : prox ? { boxShadow: `inset 3px 0 0 ${COMPARADO}` } : undefined}>
                  <button type="button" onClick={() => onAbre(f.equipo.clave)} className={`flex min-h-8 max-w-[150px] items-center gap-1.5 truncate text-left underline-offset-2 hover:underline sm:max-w-[190px] ${f.equipo.esCastilla ? "font-bold text-[#C8A96B]" : prox ? "font-semibold text-white" : "text-white/80"}`}>
                    <EtiquetaEquipo nombre={f.equipo.nombre} lado={20} />
                    {prox && <span className="shrink-0 rounded-full border border-white/15 px-1.5 text-[10px] font-semibold text-white/70">próximo</span>}
                  </button>
                </th>
                {COMPORTAMIENTOS.map((c) => {
                  const n = notaDe(f, c.clave);
                  return (
                    <td key={c.clave} className="px-0.5 py-0.5">
                      {n ? (
                        <span
                          className="flex h-7 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums"
                          title={`${f.equipo.nombre} · ${c.nombre}: ${n.nota} (${n.puesto}.º de ${n.de})`}
                          style={{ background: mezcla(f.equipo.esCastilla ? ORO : COMPARADO, 6 + Math.round(n.nota * 0.55)), color: tinta(n.nota >= 50 ? 0.95 : 0.6) }}
                        >
                          {n.nota}
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-white/10 px-4 py-2 text-[11px] text-white/45">Nota 0-100 = media de los percentiles de sus métricas frente a su grupo (una media por fuente y la de las dos), orientada al comportamiento: 90 es que lo hace más que el 90 % de su grupo. Más intenso, más alto. En el otro grupo la nota sale sólo de Opta (Wyscout está bajado para nuestro grupo); en las tarjetas, «WY» es Wyscout. En el móvil, la tabla se desliza de lado con el equipo fijo.</p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  MAPA DE ESTILOS                                                    */
/* ------------------------------------------------------------------ */

function MapaEstilos({
  fichas,
  ejeX,
  ejeY,
  onX,
  onY,
  onAbre,
  dosGrupos,
  proximo,
}: {
  fichas: FichaEquipo[];
  ejeX: string;
  ejeY: string;
  onX: (c: string) => void;
  onY: (c: string) => void;
  onAbre: (clave: string) => void;
  dosGrupos: boolean;
  proximo: string;
}) {
  /* 30/11/2026: salía vacío (sólo cabecera y selectores). El ancho llegaba sólo
     por un ResizeObserver montado en un efecto y, sin aviso, se quedaba en 0 y no
     se dibujaba nada. Ahora se mide al montar y, si aún no hay medida, se dibuja
     a 560 y se encoge con el contenedor. */
  const [ref, medido] = useAncho();
  const ancho = medido > 0 ? medido : 560;
  const [modoEquipo] = useModoEquipo();
  const escudoDe = useEscudoDe();
  const cx = COMPORTAMIENTOS.find((c) => c.clave === ejeX)!;
  const cy = COMPORTAMIENTOS.find((c) => c.clave === ejeY)!;
  const puntos = fichas
    .map((f) => ({ f, x: notaDe(f, ejeX)?.nota, y: notaDe(f, ejeY)?.nota }))
    .filter((p): p is { f: FichaEquipo; x: number; y: number } => p.x != null && p.y != null);
  const lado = Math.min(ancho, 640);
  const m = 34;
  const px = (v: number) => m + (v / 100) * (lado - m * 2);
  const py = (v: number) => lado - m - (v / 100) * (lado - m * 2);
  const opciones = COMPORTAMIENTOS.map((c) => ({ value: c.clave, label: c.nombre }));
  /* Mandos (04/12/2026, «que en todos salgan las opciones»): nombres Destacados (Castilla, el próximo rival y los que caben sin pisarse) · Todos · Ninguno; escudos de todos o sólo los implicados. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const [conEscudos, setConEscudos] = useEscudosVisibles();
  const urlDe = (f: FichaEquipo) => (modoEquipo === "nombre" || !(conEscudos || f.equipo.esCastilla || esProximo(f, proximo)) ? null : escudoDe(f.equipo.nombre));
  const hayEscudos = modoEquipo !== "nombre" && puntos.some((p) => escudoDe(p.f.equipo.nombre));
  const rotuloEn = new Map<string, { x: number; y: number; ancla: "middle" | "start" | "end" }>();
  {
    const cajas: CajaTexto[] = [];
    const ladoDe = (f: FichaEquipo) => (urlDe(f) ? (f.equipo.esCastilla ? 22 : 18) / 2 : f.equipo.esCastilla || esProximo(f, proximo) ? 8 : 6);
    /* Los puntos ocupan su sitio: el texto no se monta encima de un escudo. */
    for (const { f, x, y } of puntos) cajas.push({ x0: px(x) - ladoDe(f), x1: px(x) + ladoDe(f), y0: py(y) - ladoDe(f), y1: py(y) + ladoDe(f) });
    const prioridad = (f: FichaEquipo) => (f.equipo.esCastilla ? 2 : esProximo(f, proximo) ? 1 : 0);
    for (const { f, x, y } of [...puntos].sort((a, b) => prioridad(b.f) - prioridad(a.f))) {
      const fijo = prioridad(f) > 0;
      if (rotulos === "ninguno") continue;
      /* «Escudo»: el escudo ya dice quién es; sólo llevan nombre el Castilla y el próximo rival. */
      if (modoEquipo === "escudo" && urlDe(f) && !fijo) continue;
      const w = corto(f.equipo.nombre).length * 6.2 + 4;
      const r = ladoDe(f);
      const X = px(x);
      const Y = py(y);
      const sitios = [
        { x: X, y: Y - r - 5, ancla: "middle" as const, c: { x0: X - w / 2, x1: X + w / 2, y0: Y - r - 16, y1: Y - r - 3 } },
        { x: X, y: Y + r + 13, ancla: "middle" as const, c: { x0: X - w / 2, x1: X + w / 2, y0: Y + r + 2, y1: Y + r + 15 } },
        { x: X + r + 4, y: Y + 4, ancla: "start" as const, c: { x0: X + r + 3, x1: X + r + 4 + w, y0: Y - 7, y1: Y + 6 } },
        { x: X - r - 4, y: Y + 4, ancla: "end" as const, c: { x0: X - r - 4 - w, x1: X - r - 3, y0: Y - 7, y1: Y + 6 } },
      ];
      const bueno = sitios.find((st) => st.c.x0 >= 0 && st.c.x1 <= lado && cabeCaja(st.c, cajas));
      if (bueno) rotuloEn.set(f.equipo.clave, bueno);
      else if (fijo || rotulos === "todos") rotuloEn.set(f.equipo.clave, sitios[0]);
    }
  }

  return (
    <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5" aria-labelledby="titulo-mapa-eq">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50">¿Quién se parece a quién?</p>
          <h2 id="titulo-mapa-eq" className="mt-0.5 flex items-center gap-2 text-base font-bold text-white">
            <MapaIcono size={15} className="text-[#C8A96B]" aria-hidden /> Mapa de estilos
          </h2>
        </div>
        <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:max-w-md">
          <Select label="Eje horizontal" value={ejeX} onChange={onX} options={opciones} />
          <Select label="Eje vertical" value={ejeY} onChange={onY} options={opciones} />
        </div>
      </header>
      <div className="mt-3">
        <InterruptorNombres equipos rotulos={rotulos} onRotulos={setRotulos} cuantos={puntos.length} {...(hayEscudos ? { escudos: conEscudos, onEscudos: setConEscudos } : {})} />
      </div>
      <div ref={ref} className="mt-4 min-w-0">
        {puntos.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-sm text-white/55">Ningún equipo tiene nota en {cx.nombre.toLowerCase()} y en {cy.nombre.toLowerCase()} a la vez. Elige otro eje.</p>
        ) : (
          <svg width={lado} height={lado} viewBox={`0 0 ${lado} ${lado}`} role="img" aria-label={`${cx.nombre} frente a ${cy.nombre}`} className="mx-auto block h-auto max-w-full">
            <rect x={px(50)} y={py(100)} width={px(100) - px(50)} height={py(50) - py(100)} style={{ fill: mezcla(COMPARADO, 6) }} />
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line x1={px(v)} x2={px(v)} y1={py(0)} y2={py(100)} strokeWidth={v === 50 ? 1.2 : 0.5} strokeDasharray={v === 50 ? "4 3" : undefined} style={{ stroke: tinta(v === 50 ? 0.3 : 0.1) }} />
                <line x1={px(0)} x2={px(100)} y1={py(v)} y2={py(v)} strokeWidth={v === 50 ? 1.2 : 0.5} strokeDasharray={v === 50 ? "4 3" : undefined} style={{ stroke: tinta(v === 50 ? 0.3 : 0.1) }} />
              </g>
            ))}
            <text x={px(100)} y={lado - 8} textAnchor="end" fontSize={11} fontWeight={600} style={{ fill: tinta(0.65) }}>
              más {cx.nombre.toLowerCase()} →
            </text>
            <text x={12} y={py(100)} fontSize={11} fontWeight={600} transform={`rotate(-90 12 ${py(100)})`} textAnchor="end" style={{ fill: tinta(0.65) }}>
              más {cy.nombre.toLowerCase()} →
            </text>
            {puntos.map(({ f, x, y }) => {
              const color = f.equipo.esCastilla ? ORO : COMPARADO;
              const hueco = dosGrupos && f.equipo.grupo === 1;
              const prox = esProximo(f, proximo);
              /* «Nombre»: punto y nombre; «Escudo»: el escudo es el punto y sólo el Castilla lleva rótulo; «Ambos»: escudo y nombre. Sin escudo, punto. */
              const url = urlDe(f);
              const sitio = rotuloEn.get(f.equipo.clave);
              const rotulo = sitio ? (
                <text x={sitio.x} y={sitio.y} textAnchor={sitio.ancla} fontSize={11} fontWeight={f.equipo.esCastilla ? 700 : 500} className="se-rotulo" style={{ fill: f.equipo.esCastilla ? ORO : tinta(0.75), pointerEvents: "none" }}>
                  {corto(f.equipo.nombre)}
                </text>
              ) : null;
              const abre = () => onAbre(f.equipo.clave);
              if (url) {
                const t = f.equipo.esCastilla ? 22 : 18;
                return (
                  <g
                    key={f.equipo.clave}
                    role="button"
                    tabIndex={0}
                    aria-label={`${f.equipo.nombre}: ${cx.nombre} ${x}, ${cy.nombre} ${y}`}
                    onClick={abre}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        abre();
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    <title>{`${f.equipo.nombre} · ${cx.nombre} ${x} · ${cy.nombre} ${y}`}</title>
                    {(f.equipo.esCastilla || hueco || prox) && <circle cx={px(x)} cy={py(y)} r={t / 2 + 3} fill="none" strokeWidth={f.equipo.esCastilla || prox ? 2 : 1.5} style={{ stroke: color }} />}
                    <image href={url} x={px(x) - t / 2} y={py(y) - t / 2} width={t} height={t} preserveAspectRatio="xMidYMid meet" />
                    {rotulo}
                  </g>
                );
              }
              return (
                <g key={f.equipo.clave}>
                  <circle
                    cx={px(x)}
                    cy={py(y)}
                    r={f.equipo.esCastilla || prox ? 8 : 6}
                    role="button"
                    tabIndex={0}
                    aria-label={`${f.equipo.nombre}: ${cx.nombre} ${x}, ${cy.nombre} ${y}`}
                    onClick={abre}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        abre();
                      }
                    }}
                    className="cursor-pointer outline-none"
                    strokeWidth={hueco ? 2 : 1}
                    style={{ fill: hueco ? "var(--rmcf-surface, #11161C)" : mezcla(color, 85), stroke: hueco ? color : "var(--rmcf-surface, #11161C)" }}
                  >
                    <title>{`${f.equipo.nombre} · ${cx.nombre} ${x} · ${cy.nombre} ${y}`}</title>
                  </circle>
                  {rotulo}
                </g>
              );
            })}
            <style>{`.se-rotulo{paint-order:stroke;stroke:var(--rmcf-surface, #11161C);stroke-width:2.5px;stroke-linejoin:round}`}</style>
          </svg>
        )}
      </div>
      <p className="mt-2 text-[11px] text-white/45">
        Cada eje es la nota del comportamiento frente a su grupo (50 = la media del grupo). Arriba a la derecha, los que hacen mucho de las dos cosas. Con nombre siempre: el Castilla (oro) y el próximo rival (con aro).
        {dosGrupos ? " Punto relleno (o escudo suelto): nuestro grupo; aro: el otro." : ""}
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  FICHA DEL EQUIPO                                                   */
/* ------------------------------------------------------------------ */

function FichaEquipoDialogo({ ficha: f, onClose }: { ficha: FichaEquipo; onClose: () => void }) {
  const e = f.equipo;
  const rasgos = rasgosDe(f);
  const enlaces: { href: string; texto: string }[] = [];
  if (e.grupo === 0 && e.nombreWy && f.partidosWy >= 3) enlaces.push({ href: `/data-analisis?area=equipo&equipo=${encodeURIComponent(e.nombreWy)}`, texto: "De un vistazo en DATA" });
  if (e.grupo === 0 && !e.esCastilla) enlaces.push({ href: `/rivals?equipo=${encodeURIComponent(e.nombre)}`, texto: "Su plantilla en Plantillas rivales" });
  if (e.nombreOpta) enlaces.push({ href: `/directo?equipo=${encodeURIComponent(e.nombreOpta)}`, texto: "Sus partidos en la sala" });
  enlaces.push({ href: `/scout-liga`, texto: "Sus jugadores en el scout" });

  return (
    <Dialog
      title={e.nombre}
      subtitle={[NOMBRE_GRUPO[e.grupo], f.partidosOp ? `${f.partidosOp} partidos en Opta` : "", f.partidosWy ? `${f.partidosWy} en Wyscout` : ""].filter(Boolean).join(" · ")}
      onClose={onClose}
      footer={
        <>
          {enlaces.map((x) => (
            <Link key={x.href} href={x.href} className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-[12px] text-white/75 transition hover:bg-white/[0.06] hover:text-white">
              <ExternalLink size={12} aria-hidden /> {x.texto}
            </Link>
          ))}
        </>
      }
    >
      <div className="flex items-center gap-3">
        <Escudo equipo={e.nombre} tam={44} />
        <div className="min-w-0">
          {rasgos.length > 0 ? (
            <p className="text-sm font-semibold text-white">
              Lo que le define: <span className="text-[#C8A96B]">{rasgos.slice(0, 3).map((r) => r.comportamiento.nombre.toLowerCase()).join(", ")}</span>
            </p>
          ) : (
            <p className="text-sm font-semibold text-white">Un equipo de término medio en su grupo</p>
          )}
          <p className="text-[12px] text-white/55">Nota de cada comportamiento frente a los de su grupo.</p>
        </div>
      </div>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div className="min-w-0">
          <Radar ejes={f.notas.map((n) => ({ nombre: n.comportamiento.nombre, valor: n.nota }))} color={e.esCastilla ? ORO : COMPARADO} />
        </div>
        <div className="min-w-0 space-y-3">
          {[...f.notas]
            .sort((a, b) => b.nota - a.nota)
            .map((n) => (
              <details key={n.comportamiento.clave} className="group rounded-xl border border-white/10 px-3 py-2">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-[12px]">
                  <Shield size={12} className="shrink-0 text-white/35" aria-hidden />
                  <span className="w-36 shrink-0 truncate font-medium text-white/80">{n.comportamiento.nombre}</span>
                  <BarraNota valor={n.nota} />
                  <span className="w-12 shrink-0 text-right text-[10px] text-white/45">
                    {n.puesto}.º/{n.de}
                  </span>
                </summary>
                <ul className="mt-2 space-y-1.5">
                  <MotivosEq motivos={n.lecturas} />
                </ul>
              </details>
            ))}
        </div>
      </div>
    </Dialog>
  );
}

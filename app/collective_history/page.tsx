"use client";

import { anclaPedida } from "@/lib/ancla-pedida";
import { Antetitulo } from "@/components/ui/Migas";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { ArrowLeftRight, BarChart3, Clapperboard, Crosshair, Home, Plane, ClipboardList, Trophy, Users, Video } from "lucide-react";
import { traeJson } from "@/lib/hojaCsv";
import { useAhora, useCalendario } from "@/hooks/useCalendario";
import { comoNuestro, ordenaPartidos, proximoPartido } from "@/lib/castilla/calendario";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { DOC_GOLES, GOLES_VACIO, type GolesDoc } from "@/lib/goles/analisis";
import type { ClasificacionPortada } from "@/lib/portada/proximo-partido";
import { nombreEquipo } from "@/lib/equipos";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { VistaVisualDetalle } from "@/components/ui/VistaVisual";
import { Bloque, ESTADO, Heroe, ORO_CP, Pastilla, type PuntoMini } from "@/components/ui/kit";
import Link from "next/link";
import { EnlacesRapidos } from "@/components/ui/EnlacesRapidos";
import { enlaceConPartido, urlPostDelPartido } from "@/lib/post-partido";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { SelloDeFechas } from "@/components/data/SelloJornada";
import { useEtiquetadoEnVideo } from "@/hooks/useEtiquetadoEnVideo";
import { ProyeccionTabla } from "@/components/data/ProyeccionTabla";
import { DificultadCalendario } from "@/components/data/DificultadCalendario";
import { EtiquetaEquipo, SelectorModoEquipo, useEscudoDe } from "@/components/data/visual/EtiquetaEquipo";

const coma1 = (v: number) => v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/*
| 17/12/2026 (estilo visual común): cambio con flecha, con el aspecto del
| `Delta` del kit pero con su unidad y un decimal (el `Delta` redondea a
| entero y siempre dice «pt»: «0,8 menos que un equipo medio» salía «−1 pt»).
*/
function Cambio({ v, unidad, bueno, sufijo }: { v: number; unidad: string; bueno: boolean | null; sufijo?: string }) {
  const color = bueno == null || v === 0 ? "rgb(var(--rmcf-ink-rgb) / .7)" : bueno ? ESTADO.bien : ESTADO.alto;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-white/85">
      <span style={{ color }} aria-hidden>
        {v > 0 ? "▲" : v < 0 ? "▼" : "="}
      </span>
      {v === 0 ? "igual" : `${Number.isInteger(v) ? Math.abs(v) : coma1(Math.abs(v))} ${unidad}`}
      {sufijo ? <span className="font-sans font-normal text-white/55">{sufijo}</span> : null}
    </span>
  );
}

/*
| VISUAL (16/11/2026, petición del analista: «las áreas visuales mucho mejor,
| trasládalo a todo lo que tenga sentido»). La temporada en dos láminas con su
| conclusión en el título: los puntos frente a la media de la liga y la racha
| partido a partido (con el puesto debajo, si está en todas). «Detalle» es la
| tabla de siempre.
*/
/** Desliza la tira hasta el final al montar (una sola vez: la función es estable). */
const alFinal = (el: HTMLDivElement | null) => {
  if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = el.scrollWidth;
};

function RachaPartidos({
  jugados,
  puestos,
}: {
  jugados: { jornada: number; rival: string; cuando: string; gf: number; gc: number; puntos: number }[];
  puestos: Map<number, number> | null;
}) {
  return (
    <div className="min-w-0">
      {/* 30/11/2026 (jueces): en el móvil la tira se cortaba en J7; abre con el último partido a la vista (se desliza hasta el final al montar). */}
      <div
        className="min-w-0 overflow-x-auto"
        ref={alFinal}
      >
      <ol className="flex gap-1.5" style={{ minWidth: jugados.length * 52 }}>
        {jugados.map((uno) => (
          <li key={uno.jornada} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            {/* 17/11/2026 (ronda 19): cada jornada abre su post en Análisis de datos. */}
            <Link
              href={uno.cuando ? urlPostDelPartido(uno.cuando, uno.rival) : "/match-plans"}
              title={`J${uno.jornada} · ${nombreEquipo(uno.rival)} · ${uno.gf}-${uno.gc}: abrir su post`}
              className="flex flex-col items-center gap-1 rounded-md transition hover:opacity-80"
            >
            {/* 20/11/2026 (ronda 4, marketing): que se vea que es un enlace. */}
            <span className="text-[11px] tabular-nums text-white/70 underline decoration-[#C8A96B]/60 underline-offset-2">J{uno.jornada}</span>
            <span
              className={`flex h-10 w-full max-w-[52px] flex-col items-center justify-center rounded-md text-[11px] font-bold tabular-nums ${
                uno.puntos === 3 ? "bg-emerald-500/20 text-emerald-600" : uno.puntos === 1 ? "bg-amber-500/20 text-amber-600" : "bg-red-500/20 text-red-600"
              }`}
            >
              <span>{uno.puntos === 3 ? "G" : uno.puntos === 1 ? "E" : "P"}</span>
              <span className="text-[11px] font-semibold">{uno.gf}-{uno.gc}</span>
            </span>
            {puestos?.has(uno.jornada) ? (
              <span className="text-[11px] font-semibold tabular-nums" style={{ color: "var(--rmcf-gold-ink)" }}>
                {puestos.get(uno.jornada)}º
              </span>
            ) : null}
            </Link>
            {/* 30/11/2026 (jueces): el rival de cada casilla, según el mando Escudo · Nombre · Ambos. */}
            {/* 06/12/2026 (expertos, 2.ª vuelta): el rival abre su ficha y, debajo, su balón parado, con él ya elegido. */}
            <Link href={`/rivals?equipo=${encodeURIComponent(uno.rival)}`} title={`Ficha de ${nombreEquipo(uno.rival)}`} className="flex max-w-full flex-col items-center hover:opacity-80">
              <EtiquetaEquipo nombre={nombreEquipo(uno.rival)} corto lado={16} className="max-w-full flex-col" textoClassName="max-w-[52px] text-[11px] leading-tight text-white/65" />
            </Link>
            <Link
              href={`/scout-rival-abp?equipo=${encodeURIComponent(uno.rival)}`}
              title={`Balón parado de ${nombreEquipo(uno.rival)}`}
              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded px-1 text-[11px] font-semibold uppercase tracking-wide text-white/60 underline decoration-white/25 underline-offset-2 hover:text-white"
            >
              ABP
            </Link>
          </li>
        ))}
      </ol>
      </div>
      {/* 17/12/2026 (estilo común): la leyenda, al ⓘ del Bloque. */}
    </div>
  );
}

type Vecino = { puesto: number; nombre: string; puntos: number };
/** Nuestros puntos en la última tabla completa y los equipos de justo arriba y abajo. */
type Vecinos = { jornada: number; puntos: number; arriba: Vecino | null; abajo: Vecino | null };
/** La clasificación entera tras una jornada completa. */
type TablaJornada = { jornada: number; filas: { puesto: number; nombre: string; puntos: number; nuestro: boolean; pj: number; gf: number; gc: number }[] };

/*
| 17/11/2026 (ronda 20, análisis): los 20 equipos con sus puntos, para ver la
| distancia arriba y abajo y no sólo «empatados con el 5º y el 7º». Castilla
| en oro, el próximo rival en azul; el resto, gris.
*/
const AZUL_RIVAL = "#4F8EF7";

/* 30/11/2026 (Escudo · Nombre · Ambos): el Castilla se escribe «RM Castilla», pero su escudo se busca por el nombre entero. */
const NOMBRE_CASTILLA = "Real Madrid Castilla";

function BarraClasificacion({ tabla, proximoRival }: { tabla: TablaJornada; proximoRival: string }) {
  const escudoDe = useEscudoDe();
  const club = (f: { nombre: string; nuestro: boolean }, color?: string, textoClassName = "") =>
    f.nuestro ? (
      <EtiquetaEquipo nombre="RM Castilla" escudo={escudoDe(NOMBRE_CASTILLA)} lado={14} color={color} textoClassName={textoClassName} />
    ) : (
      <EtiquetaEquipo nombre={f.nombre} lado={14} color={color} textoClassName={textoClassName} />
    );
  const max = Math.max(1, ...tabla.filas.map((f) => f.puntos));
  /*
  | 20/11/2026 (ronda 4, análisis y marketing): antes de los 20, los cinco de
  | alrededor (dos arriba y dos abajo) con la distancia en puntos; y la leyenda
  | de colores a la vista, arriba.
  */
  const yo = tabla.filas.findIndex((f) => f.nuestro);
  const desde = yo < 0 ? 0 : Math.max(0, Math.min(yo - 2, tabla.filas.length - 5));
  const cerca = yo < 0 ? [] : tabla.filas.slice(desde, desde + 5);
  const nuestros = yo < 0 ? 0 : tabla.filas[yo].puntos;
  const hayRival = Boolean(proximoRival) && tabla.filas.some((f) => mismoClub(f.nombre, proximoRival));
  /*
  | 28/11/2026 (estilo, análisis y marketing): de los 20, por defecto el
  | líder, los cinco de alrededor y el próximo rival; «Ver los 20» abre la
  | tabla entera. Los huecos se marcan con «⋯».
  */
  const [losVeinte, setLosVeinte] = useState(false);
  const esClave = (i: number) =>
    i === 0 || (yo >= 0 && i >= desde && i < desde + 5) || (Boolean(proximoRival) && mismoClub(tabla.filas[i].nombre, proximoRival));
  const claves = tabla.filas.map((_, i) => i).filter(esClave);
  const plegable = claves.length < tabla.filas.length - 1;
  const indices = losVeinte || !plegable ? tabla.filas.map((_, i) => i) : claves;
  return (
    <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/70">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-full" style={{ background: "#C8A96B" }} aria-hidden /> RM Castilla
        </span>
        {hayRival ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-full" style={{ background: AZUL_RIVAL }} aria-hidden /> Próximo rival ({proximoRival})
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-full" style={{ background: "rgb(var(--rmcf-ink-rgb) / .22)" }} aria-hidden /> El resto
        </span>
      </div>
      {cerca.length ? (
        <table className="mb-3 w-full text-[12px] tabular-nums">
          <caption className="mb-1 text-left text-[11px] uppercase tracking-[0.14em] text-white/55">Alrededor del Castilla</caption>
          <tbody>
            {cerca.map((f) => {
              const rival = Boolean(proximoRival) && mismoClub(f.nombre, proximoRival);
              const d = f.puntos - nuestros;
              return (
                <tr key={f.puesto} className={`border-b border-white/5 ${f.nuestro ? "font-semibold" : ""}`}>
                  <td className="w-8 py-1 text-right text-white/60">{f.puesto}º</td>
                  <td className="max-w-0 px-2 py-1">
                    {club(f, f.nuestro ? "var(--rmcf-gold-ink)" : rival ? AZUL_RIVAL : undefined)}
                  </td>
                  <td className="w-12 py-1 text-right text-white/85">{f.puntos}</td>
                  <td className="w-20 py-1 text-right text-white/60">{f.nuestro ? "" : d === 0 ? "igual" : `${d > 0 ? "+" : "−"}${Math.abs(d)} pts`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      <ol className="grid gap-[3px]">
        {indices.map((i, k) => {
          const f = tabla.filas[i];
          const rival = Boolean(proximoRival) && mismoClub(f.nombre, proximoRival);
          const color = f.nuestro ? "#C8A96B" : rival ? AZUL_RIVAL : "rgb(var(--rmcf-ink-rgb) / .22)";
          const hueco = k > 0 && i - indices[k - 1] > 1;
          return (
            <li key={f.puesto} className="contents">
            {hueco ? <span aria-hidden className="pl-8 text-[12px] leading-none text-white/40">⋯</span> : null}
            <span className="grid min-w-0 grid-cols-[1.6rem_minmax(0,9.5rem)_minmax(0,1fr)_1.8rem] items-center gap-2 text-[12px] leading-tight">
              <span className="text-right tabular-nums text-white/60">{f.puesto}º</span>
              <span className={`flex min-w-0 ${f.nuestro || rival ? "font-semibold" : "text-white/75"}`}>
                {club(f, f.nuestro ? "var(--rmcf-gold-ink)" : rival ? AZUL_RIVAL : undefined)}
              </span>
              <span className="relative block h-2.5 rounded-full bg-white/[0.05]">
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(f.puntos / max) * 100}%`, background: color }} />
              </span>
              <span className="text-right font-semibold tabular-nums text-white/85">{f.puntos}</span>
            </span>
            </li>
          );
        })}
      </ol>
      {plegable ? (
        <button
          type="button"
          onClick={() => setLosVeinte((v) => !v)}
          aria-expanded={losVeinte}
          className="mt-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[12px] font-semibold text-white/80 transition hover:border-[#C8A96B]/50"
        >
          {losVeinte ? "Ver sólo los de arriba, alrededor y el rival" : `Ver los ${tabla.filas.length}`}
        </button>
      ) : null}
      {/* 17/12/2026 (estilo común): el pie (base, colores y desempate), al ⓘ del Bloque. */}
    </div>
  );
}

/*
| 06/12/2026 (expertos, 2.ª vuelta, marketing): la pantalla se llama
| Clasificación y la tabla de los 20 sólo salía como barras de puntos. Ahora,
| la tabla de siempre: puesto, partidos, puntos, goles a favor y en contra y
| diferencia, con el Castilla en oro, el próximo rival en azul y las zonas
| (1º asciende, 2º-5º promoción, 16º-20º descenso) en el borde. Sale de la
| misma tabla calculada con los marcadores de BeSoccer (goles:analisis) y
| sólo con una jornada en la que están todos los partidos de la liga.
*/
function TablaClasificacion({ tabla, proximoRival, ultimaNuestra }: { tabla: TablaJornada; proximoRival: string; ultimaNuestra: number }) {
  const escudoDe = useEscudoDe();
  const zona = (p: number) => (p === 1 ? "#C8A96B" : p <= 5 ? "rgb(200 169 107 / .45)" : p >= 16 && tabla.filas.length >= 18 ? "rgb(220 80 60 / .55)" : "transparent");
  /*
  | 17/12/2026 (estilo visual común, los tres jueces): en un Bloque, con una
  | barra de puntos por fila, la diferencia de goles en mapa de calor, cifras
  | en Geist Mono y, por defecto, plegada: el líder, tres arriba y tres abajo
  | del Castilla y el próximo rival («Ver los 20» la abre entera). El pie
  | (zonas, colores, desempate) va al ⓘ.
  */
  const [losVeinte, setLosVeinte] = useState(false);
  const yo = tabla.filas.findIndex((f) => f.nuestro);
  const esClave = (i: number) =>
    i === 0 || (yo >= 0 && Math.abs(i - yo) <= 3) || (Boolean(proximoRival) && mismoClub(tabla.filas[i].nombre, proximoRival));
  const claves = tabla.filas.map((_, i) => i).filter(esClave);
  const plegable = claves.length < tabla.filas.length - 1;
  const indices = losVeinte || !plegable ? tabla.filas.map((_, i) => i) : claves;
  const max = Math.max(1, ...tabla.filas.map((f) => f.puntos));
  const nuestra = yo >= 0 ? tabla.filas[yo] : null;
  const lider = tabla.filas[0];
  const fondoDg = (dg: number) => (dg === 0 ? undefined : `${dg > 0 ? ESTADO.bien : ESTADO.mal}${Math.abs(dg) >= 10 ? "40" : Math.abs(dg) >= 4 ? "26" : "14"}`);
  return (
    <Bloque
      titulo={`Tabla tras la J${tabla.jornada}`}
      frase={
        nuestra
          ? nuestra.puesto === 1
            ? `Líderes con ${nuestra.puntos} puntos`
            : `${nuestra.puesto}º con ${nuestra.puntos} puntos, a ${lider.puntos - nuestra.puntos} del líder`
          : undefined
      }
      info={
        <>
          Tras la J{tabla.jornada}
          {tabla.jornada < ultimaNuestra ? ", la última jornada con todos los partidos de la liga" : ""}, con los marcadores de BeSoccer y Opta. En el borde: 1º, ascenso; 2º a 5º, promoción
          {tabla.filas.length >= 18 ? "; 16º a 20º, descenso" : ""}. En oro, el Castilla{proximoRival ? "; en azul, el próximo rival" : ""}. La barra, los puntos (frente al que más tiene); DG en verde si es a favor y en rojo si es en contra, más intenso cuanto mayor. Toca un equipo para abrir su ficha. Desempate: diferencia de goles y goles a favor.
        </>
      }
      accion={
        plegable ? (
          <button
            type="button"
            onClick={() => setLosVeinte((v) => !v)}
            aria-expanded={losVeinte}
            className="min-h-[30px] rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[11px] font-semibold text-white/80 transition hover:border-[#C8A96B]/50 hover:text-white"
          >
            {losVeinte ? "Plegar" : `Ver los ${tabla.filas.length}`}
          </button>
        ) : null
      }
    >
    <div className="min-w-0">
      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full font-mono text-[13px] tabular-nums">
          <caption className="sr-only">Clasificación tras la J{tabla.jornada}</caption>
          <thead>
            <tr className="border-b border-white/10 text-left font-sans text-[11px] uppercase tracking-wider text-white/60">
              <th className="w-10 px-2 py-2 text-right font-medium">Pos.</th>
              <th className="px-2 py-2 font-medium">Equipo</th>
              <th className="hidden w-[22%] px-2 py-2 font-medium md:table-cell">
                <span className="sr-only">Puntos en barra</span>
              </th>
              <th className="hidden w-12 px-2 py-2 text-right font-medium sm:table-cell">PJ</th>
              <th className="w-12 px-2 py-2 text-right font-semibold">Pts</th>
              <th className="w-10 px-2 py-2 text-right font-medium">GF</th>
              <th className="w-10 px-2 py-2 text-right font-medium">GC</th>
              <th className="hidden w-12 px-2 py-2 text-right font-medium sm:table-cell sm:pr-14">DG</th>
            </tr>
          </thead>
          <tbody>
            {indices.map((idx, k) => {
              const f = tabla.filas[idx];
              const rival = Boolean(proximoRival) && !f.nuestro && mismoClub(f.nombre, proximoRival);
              const dg = f.gf - f.gc;
              const hueco = k > 0 && idx - indices[k - 1] > 1;
              const color = f.nuestro ? "#C8A96B" : rival ? AZUL_RIVAL : "rgb(var(--rmcf-ink-rgb) / .28)";
              return (
                <Fragment key={f.puesto}>
                  {hueco ? (
                    <tr aria-hidden>
                      <td colSpan={8} className="px-2 py-0 pl-12 text-[12px] leading-4 text-white/40">⋯</td>
                    </tr>
                  ) : null}
                <tr
                  className={`border-b border-white/5 last:border-0 ${f.nuestro ? "font-semibold" : ""}`}
                  style={f.nuestro ? { background: "rgb(200 169 107 / .14)" } : rival ? { background: "rgb(79 142 247 / .10)" } : undefined}
                >
                  <td className="px-2 py-1.5 text-right text-white/70" style={{ boxShadow: `inset 3px 0 0 ${zona(f.puesto)}` }}>
                    {f.puesto}º
                  </td>
                  <td className="max-w-0 px-2 py-1.5 font-sans">
                    {f.nuestro ? (
                      <EtiquetaEquipo nombre="RM Castilla" escudo={escudoDe(NOMBRE_CASTILLA)} lado={14} color="var(--rmcf-gold-ink)" />
                    ) : (
                      <span className="inline-flex max-w-full items-center gap-2 align-middle">
                        <Link href={`/rivals?equipo=${encodeURIComponent(f.nombre)}`} title={`Ficha del rival: ${f.nombre}`} className="inline-flex min-w-0 max-w-full align-middle hover:underline">
                          <EtiquetaEquipo nombre={f.nombre} lado={14} color={rival ? AZUL_RIVAL : undefined} />
                        </Link>
                        {/* 14/12/2026 (jueces, partido): el próximo rival, a un toque de su plan y su balón parado. */}
                        {rival && (
                          <>
                            <Link href={`/match-preparation?equipo=${encodeURIComponent(f.nombre)}`} className="shrink-0 text-[11px] font-semibold text-white underline decoration-[#C8A96B]/60 underline-offset-2 hover:opacity-80">Plan</Link>
                            <Link href={`/scout-rival-abp?equipo=${encodeURIComponent(f.nombre)}`} className="shrink-0 text-[11px] font-semibold text-white underline decoration-[#C8A96B]/60 underline-offset-2 hover:opacity-80">ABP</Link>
                          </>
                        )}
                      </span>
                    )}
                  </td>
                  <td className="hidden px-2 py-1.5 md:table-cell">
                    <span className="relative block h-2 rounded-full bg-white/[0.05]" title={`${f.puntos} puntos`}>
                      <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(f.puntos / max) * 100}%`, background: color }} />
                    </span>
                  </td>
                  <td className="hidden px-2 py-1.5 text-right text-white/70 sm:table-cell">{f.pj}</td>
                  <td className="px-2 py-1.5 text-right font-semibold text-white">{f.puntos}</td>
                  <td className="px-2 py-1.5 text-right text-white/80">{f.gf}</td>
                  <td className="px-2 py-1.5 text-right text-white/80">{f.gc}</td>
                  <td className="hidden px-2 py-1.5 text-right text-white/85 sm:table-cell sm:pr-14" style={{ background: fondoDg(dg) }}>{dg > 0 ? `+${dg}` : dg < 0 ? `−${Math.abs(dg)}` : "0"}</td>
                </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
    </Bloque>
  );
}

/** «13 nov», del «2026-11-13T19:00» de BeSoccer. */
/*
| 16/11/2026 (expertos, ronda 18): el puesto tras cada jornada, en su propia
| lámina y con el eje al revés (el 1º arriba), en vez de repetirlo en la tabla.
*/
/*
| 17/11/2026 (ronda 19, los tres jueces): «el gráfico no coincide con la tira».
| Los puntos estaban bien, pero las marcas 1º-5º-10º no van a la misma
| distancia (del 1 al 5 hay 4 puestos) y el ojo leía otro puesto. Ahora cada
| punto lleva su puesto escrito, hay una raya por puesto (tenue) y cada punto
| abre el post de esa jornada.
*/
function GraficaPuesto({
  jugados,
  puestos,
  equipos,
}: {
  jugados: { jornada: number; rival: string; cuando: string }[];
  puestos: Map<number, number>;
  equipos: number;
}) {
  const router = useRouter();
  const serie = jugados
    .map((u) => ({ j: u.jornada, p: puestos.get(u.jornada), rival: u.rival, cuando: u.cuando }))
    .filter((x): x is { j: number; p: number; rival: string; cuando: string } => typeof x.p === "number");
  if (serie.length < 2) return null;
  const tope = Math.max(equipos || 20, ...serie.map((x) => x.p));
  const marcas = [1, 5, 10, 15, 20].filter((v) => v <= tope);
  /*
  | 28/11/2026 (estilo, análisis y marketing): con un puesto escrito en cada
  | punto, J5-J7 se pisaban. Ahora sólo llevan rótulo la primera, la última,
  | la mejor y la peor jornada (el resto, al pasar por encima), y una banda
  | tenue marca la zona de ascenso y promoción (1º a 5º).
  */
  const mejor = serie.reduce((k, x, i) => (x.p < serie[k].p ? i : k), 0);
  const peor = serie.reduce((k, x, i) => (x.p > serie[k].p ? i : k), 0);
  const conRotulo = (i: number) => i === 0 || i === serie.length - 1 || i === mejor || i === peor;
  const abre = (s: { cuando: string; rival: string }) => {
    if (s.cuando) router.push(urlPostDelPartido(s.cuando, s.rival));
  };
  /* Dos lienzos: el del móvil (640 de ancho, letra 20 → unos 11 px a 390) y el apaisado del escritorio. */
  const lienzo = (ancho: number, alto: number, letra: number, clase: string) => {
    const m = { izq: letra * 2.4, der: 16, arr: letra * 2, abj: letra * 2 };
    const x = (i: number) => m.izq + (i / (serie.length - 1)) * (ancho - m.izq - m.der);
    const y = (p: number) => m.arr + ((p - 1) / Math.max(1, tope - 1)) * (alto - m.arr - m.abj);
    return (
      <svg viewBox={`0 0 ${ancho} ${alto}`} className={`grafico-cabe h-auto w-full ${clase}`} role="img" aria-label={`Puesto tras cada jornada: del ${serie[0].p}º al ${serie[serie.length - 1].p}º`}>
        {Array.from({ length: tope }, (_, k) => k + 1).map((v) => (
          <line key={v} x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={marcas.includes(v) ? 0.16 : 0.05} />
        ))}
        {tope >= 5 && (
          <g>
            <rect x={m.izq} y={y(1) - letra * 0.5} width={ancho - m.izq - m.der} height={y(5) - y(1) + letra} fill="#C8A96B" fillOpacity={0.08} />
            {/* 01/12/2026 (S23): el rótulo de la banda, del cuerpo de los ejes (a 0,8 salía a 8 px en el móvil). */}
            <text x={ancho - m.der - 4} y={y(5) + letra * 0.35} textAnchor="end" fontSize={letra} fill="currentColor" fillOpacity={0.6}>
              ascenso y promoción
            </text>
          </g>
        )}
        {marcas.map((v) => (
          <text key={v} x={m.izq - 6} y={y(v) + letra / 3} textAnchor="end" fontSize={letra} fill="currentColor" fillOpacity={0.65}>
            {v}º
          </text>
        ))}
        <polyline points={serie.map((s, i) => `${x(i)},${y(s.p)}`).join(" ")} fill="none" stroke="#C8A96B" strokeWidth={letra / 5} strokeLinejoin="round" />
        {serie.map((s, i) => (
          <g
            key={s.j}
            role="link"
            tabIndex={0}
            onClick={() => abre(s)}
            onKeyDown={(e) => {
              if (e.key === "Enter") abre(s);
            }}
            style={{ cursor: s.cuando ? "pointer" : undefined }}
          >
            <title>{`J${s.j} · ${nombreEquipo(s.rival)}: ${s.p}º. Abrir su post`}</title>
            <circle cx={x(i)} cy={y(s.p)} r={letra} fill="transparent" />
            <circle cx={x(i)} cy={y(s.p)} r={i === serie.length - 1 ? letra / 2.4 : letra / 3.6} fill="#C8A96B" />
            {conRotulo(i) && (
            <text
              x={x(i)}
              y={y(s.p) - letra * 0.7}
              textAnchor="middle"
              fontSize={i === serie.length - 1 ? letra * 1.15 : letra}
              fontWeight={i === serie.length - 1 ? 700 : 600}
              style={{ fill: "var(--rmcf-gold-ink)" }}
            >
              {s.p}º
            </text>
            )}
            {i % Math.ceil(serie.length / 12) === 0 || i === serie.length - 1 ? (
              <text x={x(i)} y={alto - letra / 3} textAnchor="middle" fontSize={letra} fill="currentColor" fillOpacity={0.65}>
                J{s.j}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    );
  };
  return (
    <>
      {/* 01/12/2026 (S23, 360 px): letra 24 en el lienzo del móvil → unos 11 px en pantalla. */}
      {lienzo(640, 420, 24, "md:hidden")}
      {lienzo(1200, 340, 14, "hidden md:block")}
    </>
  );
}

function diaCorto(cuando: string) {
  const d = new Date(`${cuando.slice(0, 10)}T12:00:00`);

  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "");
}

/* Puntos acumulados del Castilla frente a la media de un equipo de la liga, jornada a jornada. */
function GraficaPuntos({
  jugados,
  liga,
  equipos,
}: {
  jugados: { jornada: number; acumulados: number }[];
  liga: Map<number, number>;
  /** Cuántos equipos entran en la media: su base, en la leyenda (11/11/2026). */
  equipos: number;
}) {
  if (jugados.length < 2) return null;

  /* 16/11/2026 (fútbol): más alto (a 390 px las marcas se montaban) y, pasados los 12 puntos, una marca cada 6. */
  /* 30/10/2026: letra de los ejes a 14 en el lienzo de 640: a 390 px se quedaba en 6 px y no se leía. */
  /* 10/11/2026: sin rótulos al final de las líneas (la leyenda de arriba los dice): margen derecho corto. */
  /* 11/11/2026: sin ancho mínimo (a 390 px se cortaba en la J7) y con letra de
     20 en el lienzo de 640, que a 390 px queda en unos 11 px. */
  /* 17/11/2026 (ronda 19, análisis y marketing): en escritorio la curva se
     quedaba en media tarjeta (tope de 720 px). Ahora hay dos lienzos: el del
     móvil (640 × 300) y uno apaisado (1200 × 300) que llena la tarjeta. */
  const maximo = Math.max(3, ...jugados.map((u) => u.acumulados), ...jugados.map((u) => liga.get(u.jornada) ?? 0));
  const paso = maximo > 12 ? 6 : 3;
  const tope = Math.ceil(maximo / paso) * paso;
  const lienzo = (W: number, H: number, letra: number, clase: string) => {
    const M = { l: letra * 2 + 6, r: 24, t: 16, b: letra * 2 };
    const x = (i: number) => M.l + (i * (W - M.l - M.r)) / (jugados.length - 1);
    const y = (v: number) => H - M.b - (v * (H - M.t - M.b)) / tope;
    const nuestra = jugados.map((u, i) => `${x(i)},${y(u.acumulados)}`).join(" ");
    const puntosLiga = jugados.flatMap((u, i) => (liga.has(u.jornada) ? [`${x(i)},${y(liga.get(u.jornada)!)}`] : []));

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className={`grafico-cabe mt-3 h-auto w-full ${clase}`} role="img" aria-label="Puntos acumulados del Castilla frente a la media de la liga">
        {Array.from({ length: tope / paso + 1 }, (_, k) => k * paso).map((v) => (
          <g key={v}>
            <line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={0.12} />
            <text x={M.l - 8} y={y(v) + letra / 3} textAnchor="end" fontSize={letra} fill="currentColor" fillOpacity={0.7}>
              {v}
            </text>
          </g>
        ))}
        {/* Con muchas jornadas, una de cada dos (y siempre la última) para que no se monten. */}
        {jugados.map((u, i) => (jugados.length > 12 && i % 2 === 1 && i !== jugados.length - 1 ? null : (
          <text key={u.jornada} x={x(i)} y={H - letra / 2} textAnchor="middle" fontSize={letra} fill="currentColor" fillOpacity={0.7}>
            J{u.jornada}
          </text>
        )))}
        {puntosLiga.length > 1 ? (
          <polyline points={puntosLiga.join(" ")} fill="none" stroke="currentColor" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="5 4" />
        ) : null}
        <polyline points={nuestra} fill="none" stroke="#C8A96B" strokeWidth={2.5} />
        {jugados.map((u, i) => (
          <circle key={u.jornada} cx={x(i)} cy={y(u.acumulados)} r={3.5} fill="#C8A96B" />
        ))}
      </svg>
    );
  };

  return (
    <div className="mt-4 min-w-0 rounded-[18px] border border-white/10 bg-white/[0.03] p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C8A96B]">Puntos acumulados</p>
      {(() => {
        const ultimo = jugados[jugados.length - 1];
        const media = liga.get(ultimo.jornada);
        const f1 = (v: number) => v.toLocaleString("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 1 });
        return (
          <>
            {/* 10/11/2026: una sola leyenda, con las dos cifras. */}
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-white/80">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="inline-block h-[3px] w-5 rounded-full bg-[#C8A96B]" />
                Castilla <b className="tabular-nums">{f1(ultimo.acumulados)}</b>
              </span>
              {media !== undefined ? (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="inline-block w-5 border-t-2 border-dashed border-white/55" />
                  media de {equipos > 0 ? `los ${equipos} equipos` : "la liga"}, tras cada jornada <b className="tabular-nums">{f1(media)}</b>
                </span>
              ) : null}
            </p>
            {/* 20/11/2026 (jueces, ronda 5): fuera la frase «19 puntos frente a 16,1…»: la decía ya el titular de arriba. */}
          </>
        );
      })()}
      <div className="min-w-0">
        {lienzo(640, 300, 24, "md:hidden")}
        {lienzo(1200, 300, 15, "hidden md:block")}
      </div>
    </div>
  );
}

export default function CollectiveHistoryPage() {
/*
| 23/10/2026: Power BI a veces no carga (red del club, sesión de Microsoft) y
| el hueco quedaba en blanco. Si el informe no avisa de que ha cargado en 8 s,
| se ofrece abrirlo en pestaña nueva; y la clasificación del Castilla sale
| del propio informe de rivales, para que la pantalla sirva aunque falle.
*/
/*
| 24/10/2026: el `onLoad` del iframe salta cuando carga el marco de Power BI,
| aunque el informe siga en «Cargando datos…», así que no vale para saber si
| ha cargado. El informe va plegado tras un botón y la tarjeta con el enlace
| a pestaña nueva está siempre; la tabla y las cifras de arriba bastan solas.
*/
/*
| 30/10/2026: el informe ya no se incrusta. «Ver el informe aquí» y «Abrir el
| informe» llevaban al mismo Power BI (expertos de fútbol, análisis y
| marketing): queda un solo botón, a pestaña nueva.
*/
const [tablaInforme, setTablaInforme] = useState<ClasificacionPortada | null>(null);
/* 27/11/2026 (ronda 9, fútbol): qué partidos tienen ya robos y pérdidas, para no enlazar a uno que aún no está. */
const delVideo = useEtiquetadoEnVideo();

useEffect(() => {
  let vivo = true;
  traeJson<{ clasificacion?: ClasificacionPortada | null }>("/api/data-analisis?portada=1")
    .then((r) => {
      if (vivo) setTablaInforme(r?.clasificacion ?? null);
    })
    .catch(() => {});
  return () => {
    vivo = false;
  };
}, []);

/* Nuestros partidos jugados, con los puntos que llevamos tras cada uno. */
const { partidos } = useCalendario();
/* El reloj fuera del render, para el próximo partido con la regla de la portada (21/11/2026). */
const reloj = useAhora();
const jugados = useMemo(() => {
  return ordenaPartidos(partidos)
    .map(comoNuestro)
    .filter((uno) => uno.jugado && uno.golesFavor !== null && uno.golesContra !== null)
    .reduce<
      (ReturnType<typeof comoNuestro> & { gf: number; gc: number; puntos: number; acumulados: number })[]
    >((lista, uno) => {
      const gf = uno.golesFavor as number;
      const gc = uno.golesContra as number;
      const puntos = gf > gc ? 3 : gf === gc ? 1 : 0;
      const antes = lista.length ? lista[lista.length - 1].acumulados : 0;

      return [...lista, { ...uno, gf, gc, puntos, acumulados: antes + puntos }];
    }, []);
}, [partidos]);

/* 20/11/2026 (jueces, ronda 8): las fechas de nuestros partidos con marcador, para el sello «Datos hasta la J·». */
const fechasJugadas = useMemo(() => jugados.map((u) => u.cuando.slice(0, 10)).filter(Boolean), [jugados]);

/*
| La liga entera (goles:analisis, de BeSoccer) para dos cosas: la media de
| puntos por partido de los 20 equipos y el puesto tras cada jornada. El
| puesto sólo se da si de esa jornada están todos los partidos de la liga.
*/
const golesLiga = useRemoteDoc<GolesDoc>({ key: DOC_GOLES, kind: "goles", fallback: GOLES_VACIO });
const liga = useMemo(() => {
  const ps = golesLiga.value.partidos ?? [];
  const ultimaNuestra = jugados.at(-1)?.jornada ?? 0;
  const hasta = ps.filter((p) => p.jornada <= ultimaNuestra);

  /* Puntos repartidos por equipo y partido: 3 si hay ganador, 2 si empatan. */
  const mediaPuntos =
    hasta.length > 0 ? hasta.reduce((s, p) => s + (p.gl === p.gv ? 2 : 3), 0) / (hasta.length * 2) : null;

  /* Goles a favor por equipo y partido de toda la liga. */
  const mediaGoles =
    hasta.length > 0 ? hasta.reduce((s, p) => s + p.gl + p.gv, 0) / (hasta.length * 2) : null;

  const equipos = new Set(ps.flatMap((p) => [p.local, p.visitante]));
  const porPartidosJornada = Math.floor(equipos.size / 2);
  const puestos = new Map<number, number>();
  /* 16/11/2026 (análisis): el puesto del rival tras esa misma jornada, para ver contra quién se sumó. */
  const puestosRival = new Map<number, number>();
  /* 16/11/2026 (fútbol): los de arriba y abajo en la última tabla completa, para mirar al siguiente partido. */
  let vecinos: Vecinos | null = null;
  let tablaFinal: TablaJornada | null = null;
  /* Puntos que lleva de media un equipo de la liga tras cada una de nuestras jornadas. */
  const acumuladaLiga = new Map<number, number>();

  jugados.forEach((uno, i) => {
    const hastaAqui = ps.filter((p) => p.jornada <= uno.jornada);

    if (hastaAqui.length === 0) return;

    acumuladaLiga.set(
      uno.jornada,
      (hastaAqui.reduce((s, p) => s + (p.gl === p.gv ? 2 : 3), 0) / (hastaAqui.length * 2)) * (i + 1),
    );
  });

  for (const uno of jugados) {
    const dePartidos = ps.filter((p) => p.jornada <= uno.jornada);
    const completa =
      porPartidosJornada > 0 &&
      ps.filter((p) => p.jornada === uno.jornada).length === porPartidosJornada &&
      dePartidos.length === porPartidosJornada * uno.jornada;

    if (!completa) continue;

    const tabla = new Map<string, { pts: number; dif: number; gf: number; gc: number; pj: number }>();
    const fila = (n: string) => {
      if (!tabla.has(n)) tabla.set(n, { pts: 0, dif: 0, gf: 0, gc: 0, pj: 0 });

      return tabla.get(n)!;
    };

    for (const p of dePartidos) {
      const a = fila(p.local);
      const b = fila(p.visitante);

      a.pts += p.gl > p.gv ? 3 : p.gl === p.gv ? 1 : 0;
      b.pts += p.gv > p.gl ? 3 : p.gl === p.gv ? 1 : 0;
      a.dif += p.gl - p.gv;
      b.dif += p.gv - p.gl;
      a.gf += p.gl;
      b.gf += p.gv;
      a.gc += p.gv;
      b.gc += p.gl;
      a.pj += 1;
      b.pj += 1;
    }

    const nuestro = [...tabla.keys()].find((n) => /castilla/i.test(n));

    if (!nuestro) continue;

    const orden = [...tabla.entries()].sort((x, y) => y[1].pts - x[1].pts || y[1].dif - x[1].dif || y[1].gf - x[1].gf);

    const i = orden.findIndex(([n]) => n === nuestro);

    puestos.set(uno.jornada, i + 1);

    const delRival = orden.findIndex(([n]) => mismoClub(n, uno.rival) || mismoClub(nombreEquipo(n), nombreEquipo(uno.rival)));

    if (delRival >= 0) puestosRival.set(uno.jornada, delRival + 1);

    const vecino = (k: number) => (orden[k] ? { puesto: k + 1, nombre: nombreEquipo(orden[k][0]), puntos: orden[k][1].pts } : null);

    vecinos = { jornada: uno.jornada, puntos: orden[i][1].pts, arriba: vecino(i - 1), abajo: vecino(i + 1) };
    /* 17/11/2026 (ronda 20, análisis): la tabla entera de esa jornada, para la barra de los 20. */
    tablaFinal = { jornada: uno.jornada, filas: orden.map(([n, v], k) => ({ puesto: k + 1, nombre: nombreEquipo(n), puntos: v.pts, nuestro: n === nuestro, pj: v.pj, gf: v.gf, gc: v.gc })) };
  }

  return { mediaPuntos, mediaGoles, puestos, puestosRival, vecinos, acumuladaLiga, equipos: equipos.size, tablaFinal };
}, [golesLiga.value.partidos, jugados]);

/* La columna del puesto sólo se dibuja si hay puesto en todas las jornadas: una celda suelta en blanco es un hueco. */
const conPuesto = jugados.length > 0 && jugados.every((u) => liga.puestos.has(u.jornada));
/* Lo mismo para el puesto del rival: o en todas las filas, o en ninguna. */
const conPuestoRival = conPuesto && jugados.every((u) => liga.puestosRival.has(u.jornada));

/*
| 20/11/2026 (jueces, ronda 8): el titular y las cuatro tarjetas decían «10º,
| 15 puntos, J10» y las láminas «6º, 19 puntos, J12». Había dos fuentes: la
| fila del Castilla en la clasificación de los informes de rival
| (/api/data-analisis?portada=1), que sólo se renueva al regenerar un
| informe, y el calendario de BeSoccer con la liga entera (goles:analisis),
| que entra cada noche. Ahora manda la más nueva: si el calendario llega a
| los mismos partidos o a más, titular, tarjetas y «Siguiente» salen de él y
| de la tabla calculada tras nuestra última jornada; el informe sólo manda si
| va por delante. Sin la tabla completa de esa jornada no se da puesto.
*/
type Clasificacion = Omit<ClasificacionPortada, "puesto"> & { puesto: number | null; deCalendario: boolean };
const tabla = useMemo<Clasificacion | null>(() => {
  const ult = jugados.at(-1);
  /* Sin el calendario todavía no se pinta la del informe: saldría la vieja un instante. */
  if (partidos.length === 0) return null;
  if (tablaInforme && (!ult || tablaInforme.jugados > jugados.length)) return { ...tablaInforme, deCalendario: false };
  if (!ult) return null;
  const mismoCorte = tablaInforme !== null && tablaInforme.jugados === jugados.length;
  const puesto = liga.puestos.get(ult.jornada) ?? (mismoCorte ? tablaInforme.puesto : null);
  const deCuantos =
    liga.tablaFinal?.jornada === ult.jornada ? liga.tablaFinal.filas.length : mismoCorte ? tablaInforme.deCuantos : liga.equipos;
  return {
    puesto,
    deCuantos,
    puntos: ult.acumulados,
    jugados: jugados.length,
    ganados: jugados.filter((u) => u.puntos === 3).length,
    empatados: jugados.filter((u) => u.puntos === 1).length,
    perdidos: jugados.filter((u) => u.puntos === 0).length,
    favor: jugados.reduce((s, u) => s + u.gf, 0),
    contra: jugados.reduce((s, u) => s + u.gc, 0),
    deCalendario: true,
  };
}, [tablaInforme, jugados, liga, partidos.length]);

/*
| 30/10/2026: la tarjeta PUESTO decía «tendencia, tras 9 jornadas», que no se
| entendía (fútbol). Ahora lleva la base y el movimiento de la última jornada,
| sacados de la misma columna Puesto de la tabla.
*/
const movimientoPuesto = (() => {
  if (!tabla) return "";
  const base = `tras ${tabla.jugados} jornadas`;
  if (jugados.length < 2 || !tabla.deCalendario) return base;
  const antes = liga.puestos.get(jugados[jugados.length - 2].jornada);
  const ahora = liga.puestos.get(jugados[jugados.length - 1].jornada);
  if (antes === undefined || ahora === undefined) return base;
  return antes === ahora ? `${base} · igual que la anterior` : `${base} · de ${antes}º a ${ahora}º en la última`;
})();

/*
| 16/11/2026 (análisis, marketing): la jornada y el día de corte, en el titular
| y en cada tarjeta. Sale del último partido nuestro con marcador.
*/
const ultimo = jugados.at(-1) ?? null;
const corte = ultimo ? `J${ultimo.jornada}${diaCorto(ultimo.cuando) ? `, ${diaCorto(ultimo.cuando)}` : ""}` : "";
/* Los títulos-conclusión del modo Visual. */
const mediaUltima = ultimo ? liga.acumuladaLiga.get(ultimo.jornada) : undefined;
const tituloPuntos = ultimo
  ? mediaUltima === undefined
    ? `Tras J${ultimo.jornada}, ${ultimo.acumulados} puntos en ${jugados.length} partidos`
    : `Tras J${ultimo.jornada}, ${ultimo.acumulados} puntos: ${
        Math.abs(ultimo.acumulados - mediaUltima) < 0.5
          ? `en la media de la liga (${coma1(mediaUltima)})`
          : `${coma1(Math.abs(ultimo.acumulados - mediaUltima))} ${ultimo.acumulados > mediaUltima ? "más" : "menos"} que la media de la liga (${coma1(mediaUltima)})`
      }`
  : "";
const tituloRacha = (() => {
  const ult = jugados.slice(-5);
  if (!ult.length) return "";
  const g = ult.filter((u) => u.puntos === 3).length;
  const e = ult.filter((u) => u.puntos === 1).length;
  const d = ult.length - g - e;
  const partes = [g ? `${g} ${g === 1 ? "victoria" : "victorias"}` : "", e ? `${e} ${e === 1 ? "empate" : "empates"}` : "", d ? `${d} ${d === 1 ? "derrota" : "derrotas"}` : ""].filter(Boolean);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}` : partes[0];
  const pts = ult.reduce((s, u) => s + u.puntos, 0);
  return `${ult.length === jugados.length ? `En ${ult.length} partidos` : `En los ${ult.length} últimos`}: ${lista} (${pts} de ${ult.length * 3} puntos)`;
})();

/* 16/11/2026 (ronda 18): el título de la lámina del puesto. */
const tituloPuesto = (() => {
  const serie = jugados.map((u) => ({ j: u.jornada, p: liga.puestos.get(u.jornada) })).filter((x): x is { j: number; p: number } => typeof x.p === "number");
  if (serie.length < 2) return "";
  const primero = serie[0];
  const ahora = serie[serie.length - 1];
  const mejor = serie.reduce((a, b) => (b.p < a.p ? b : a));
  /* 17/11/2026 (ronda 19, fútbol): sin repetir el puesto cuando el de ahora es el mejor. */
  const esElMejor = mejor.p === ahora.p;
  const inicio = primero.p === ahora.p ? `igual que en la J${primero.j}` : `empezamos ${primero.p}º en la J${primero.j}`;
  return esElMejor
    ? `${ahora.p}º tras la J${ahora.j}, nuestro mejor puesto; ${inicio}`
    : `${ahora.p}º tras la J${ahora.j}; el mejor, ${mejor.p}º en la J${mejor.j}; ${inicio}`;
})();

/*
| 20/11/2026 (ronda 4): el próximo rival, para su distancia en el título de la tabla.
| 21/11/2026: el próximo es el de la portada (`proximoPartido`: hora de Madrid y 2,5 h
| de gracia), no «el primero sin marcador», que con una copia del calendario sin el
| resultado de anoche seguía nombrando al rival ya jugado.
*/
const proximo = useMemo(() => proximoPartido(partidos, reloj), [partidos, reloj]);
const proximoRivalTabla = proximo?.rival ?? "";
/* 17/11/2026 (ronda 20): el título de la barra de los 20: a cuánto del de arriba del todo y de la parte baja. */
const tituloTabla = (() => {
  const t = liga.tablaFinal;
  if (!t || !ultimo || t.jornada !== ultimo.jornada) return "";
  const yo = t.filas.find((f) => f.nuestro);
  if (!yo) return "";
  const pts = (n: number) => `${n} ${n === 1 ? "punto" : "puntos"}`;
  const lider = t.filas[0];
  const bajo = t.filas.length >= 16 ? t.filas[15] : null;
  const arriba = lider.nuestro
    ? `Líderes${t.filas[1] ? `, ${pts(yo.puntos - t.filas[1].puntos)} por encima del 2º` : ""}`
    : lider.puntos === yo.puntos
      ? /* 27/11/2026 (jueces, ronda 10): sin repetir el puesto, que ya es el titular de la lámina de encima. */
        `Con los mismos puntos que el líder (${lider.nombre})`
      : `A ${pts(lider.puntos - yo.puntos)} del líder (${lider.nombre})`;
  const abajo = bajo && !bajo.nuestro && yo.puesto < 16 ? ` y ${pts(yo.puntos - bajo.puntos)} por encima del 16º (${bajo.nombre})` : "";
  /* 20/11/2026 (ronda 4, marketing): y la distancia con el próximo rival. */
  const suyo = proximoRivalTabla ? t.filas.find((f) => !f.nuestro && mismoClub(f.nombre, proximoRivalTabla)) : null;
  const conRival = suyo
    ? suyo.puntos === yo.puntos
      ? `; con los mismos puntos que el próximo rival (${suyo.nombre}, ${suyo.puesto}º)`
      : `; el próximo rival (${suyo.nombre}, ${suyo.puesto}º), ${pts(Math.abs(suyo.puntos - yo.puntos))} ${suyo.puntos > yo.puntos ? "por encima" : "por debajo"}`
    : "";
  return `${arriba}${abajo}${conRival}`;
})();

/*
| 03/12/2026 (idea de X): dificultad del calendario, debajo de la curva de
| puntos en las dos vistas (sólo se pinta una a la vez, así que el id no se repite).
*/
const laminaCalendario =
  (golesLiga.value.partidos ?? []).length > 0 ? (
    /* 17/12/2026: DificultadCalendario ya es un Bloque del kit; sin la Lámina alrededor. */
    <div id="x-idea-2127727489107595759-1" className="min-w-0">
      <DificultadCalendario partidos={golesLiga.value.partidos ?? []} calendario={partidos} proximoRival={proximo?.rival ?? null} />
    </div>
  ) : anclaPedida("x-idea-2127727489107595759-1") ? (
    /* 04/12/2026: llegando desde la idea de X, aunque falten los marcadores de la liga, el enlace aterriza y lo dice. */
    <p id="x-idea-2127727489107595759-1" className="mb-4 rounded-2xl border border-dashed border-white/15 px-3 py-2 text-xs text-white/55">
      Dificultad del calendario: aparece en cuanto cargan los marcadores de la liga (BeSoccer y Opta).
    </p>
  ) : null;

/*
| 16/11/2026 (fútbol, marketing): qué hacemos con el dato. El siguiente
| partido y lo que hay en juego: los puntos al de arriba y al de abajo, de la
| última tabla completa, sólo si es la de nuestra última jornada.
*/
const enJuego = (() => {
  const v = liga.vecinos;

  if (!v || !ultimo || v.jornada !== ultimo.jornada || (!v.arriba && !v.abajo)) return "";

  const pts = (n: number) => `${n} ${n === 1 ? "punto" : "puntos"}`;
  /* 16/11/2026 (expertos, ronda 18): sin repetir «empatados» dos veces. */
  if (v.arriba && v.abajo && v.arriba.puntos === v.puntos && v.abajo.puntos === v.puntos) {
    return `con los mismos puntos que el ${v.arriba.puesto}º (${v.arriba.nombre}) y el ${v.abajo.puesto}º (${v.abajo.nombre})`;
  }
  const trozos = [
    v.arriba
      ? v.arriba.puntos === v.puntos
        ? `con los mismos puntos que el ${v.arriba.puesto}º (${v.arriba.nombre})`
        : `a ${pts(v.arriba.puntos - v.puntos)} del ${v.arriba.puesto}º (${v.arriba.nombre})`
      : "",
    v.abajo
      ? v.abajo.puntos === v.puntos
        ? `con los mismos que el ${v.abajo.puesto}º (${v.abajo.nombre})`
        : `${pts(v.puntos - v.abajo.puntos)} por encima del ${v.abajo.puesto}º (${v.abajo.nombre})`
      : "",
  ].filter(Boolean);

  return trozos.join(" y ");
})();
/* 17/11/2026 (ronda 19): en la tarjeta Puesto, con quién estamos empatados a puntos. */
const puestoALaPar = (() => {
  const v = liga.vecinos;

  if (!v || !ultimo || v.jornada !== ultimo.jornada) return "";

  const iguales = [v.arriba, v.abajo].filter((o): o is Vecino => !!o && o.puntos === v.puntos).map((o) => `${o.puesto}º`);

  return iguales.length ? `empatados a ${v.puntos} con el ${iguales.join(" y el ")}` : "";
})();

/*
| La suma de la tabla de jornadas tiene que dar lo mismo que las tarjetas de
| arriba (goles a favor, en contra y partidos). Si el calendario se queda sin
| un partido, la diferencia queda en la consola en vez de pasar inadvertida.
*/
const golesTabla = useMemo(
  () => ({
    favor: jugados.reduce((s, u) => s + u.gf, 0),
    contra: jugados.reduce((s, u) => s + u.gc, 0),
    puntos: jugados.reduce((s, u) => s + u.puntos, 0),
  }),
  [jugados],
);

useEffect(() => {
  const t = tablaInforme;
  if (!t || jugados.length === 0 || t.jugados !== jugados.length) return;

  if (golesTabla.favor !== t.favor || golesTabla.contra !== t.contra) {
    console.warn(
      `Histórico: la tabla de jornadas suma ${golesTabla.favor}-${golesTabla.contra} en ${jugados.length} partidos y la clasificación de los informes ${t.favor}-${t.contra} en ${t.jugados}.`,
    );
  }
}, [tablaInforme, jugados, golesTabla]);


  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="relative min-w-0 flex-1">
          <Topbar />

          {/* 11/11/2026 (marketing): fuera el botón flotante «Ver vídeo» del
              móvil; tapaba el resultado y los puntos de la J1. El vídeo queda
              como enlace bajo el botón de Power BI. */}

          {/* 30/10/2026: pb-24 para que los botones flotantes no tapen la última fila. */}
          <div className="px-4 sm:px-8 pb-24 pt-6 sm:pt-10">
            {/* Header */}
            <div className="mb-8">
              <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">
                <Antetitulo />
              </p>

              <div className="mt-4 flex items-center gap-3 sm:gap-5">
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                  Clasificación
                </h1>

                <div className="h-px flex-1 bg-gradient-to-r from-[#C8A96B]/30 via-white/10 to-transparent" />
              </div>

              {/* 20/11/2026 (jueces, ronda 8): hasta qué jornada llega, como el resto de pantallas del área. */}
              <SelloDeFechas fuente="BeSoccer y Opta" fechas={fechasJugadas} queEs="marcadores" cuantos={jugados.length} compacto />
              {/*
              | 17/12/2026 (estilo visual común, los tres jueces): el párrafo del
              | titular («Bajamos de 9º a 11º… 0,8 menos que un equipo medio») y
              | las cuatro tarjetas de abajo pasan a cuatro Heroe arriba: puesto
              | con su movimiento y la serie, puntos frente a un equipo medio,
              | balance y goles. Las bases y lo que hay en juego, al ⓘ de cada
              | uno; «Siguiente» es una Pastilla que lleva a su plan.
              */}
              {tabla && tabla.jugados > 0 ? (
                (() => {
                  const dec = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
                  const d2 = (v: number) => v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                  const antes = jugados.length >= 2 && tabla.deCalendario ? liga.puestos.get(jugados[jugados.length - 2].jornada) : undefined;
                  const ahora = tabla.puesto;
                  const seriePuesto: PuntoMini[] = jugados
                    .filter((u) => liga.puestos.has(u.jornada))
                    .map((u, k, arr) => ({
                      v: (tabla.deCuantos || liga.equipos || 20) + 1 - (liga.puestos.get(u.jornada) as number),
                      actual: k === arr.length - 1,
                      titulo: `J${u.jornada}: ${liga.puestos.get(u.jornada)}º`,
                    }));
                  const medio = liga.mediaPuntos !== null ? liga.mediaPuntos * tabla.jugados : null;
                  const dif = medio !== null ? Math.round((tabla.puntos - medio) * 10) / 10 : null;
                  const seriePuntos: PuntoMini[] = jugados.map((u, k) => ({
                    v: u.puntos,
                    color: u.puntos === 3 ? ESTADO.bien : u.puntos === 1 ? ESTADO.medio : ESTADO.mal,
                    actual: k === jugados.length - 1,
                    titulo: `J${u.jornada} · ${nombreEquipo(u.rival)} ${u.gf}-${u.gc} · ${u.puntos} pt`,
                  }));
                  const dg = tabla.favor - tabla.contra;
                  const baseCorte = `Clasificación y marcadores · BeSoccer y Opta · ${tabla.deCalendario ? `hasta ${corte}` : `tras ${tabla.jugados} ${tabla.jugados === 1 ? "partido" : "partidos"}`}.`;
                  return (
                    <div className="mt-4 grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
                      {ahora !== null ? (
                        <Heroe
                          etiqueta="Puesto"
                          valor={`${ahora}º`}
                          unidad={`de ${tabla.deCuantos}`}
                          delta={antes !== undefined ? <Cambio v={antes - ahora} unidad={Math.abs(antes - ahora) === 1 ? "puesto" : "puestos"} bueno={antes > ahora} sufijo=" en la última" /> : null}
                          serie={seriePuesto.length > 1 ? seriePuesto : undefined}
                          pie={puestoALaPar || movimientoPuesto}
                          info={
                            <>
                              <span className="block">{movimientoPuesto}{puestoALaPar ? ` · ${puestoALaPar}` : ""}.</span>
                              {enJuego ? <span className="mt-1.5 block">En juego: {enJuego}.</span> : null}
                              <span className="mt-1.5 block">Barras: el puesto tras cada jornada (más alta, mejor puesto); en oro, la última. {baseCorte}</span>
                            </>
                          }
                        />
                      ) : null}
                      <Heroe
                        etiqueta="Puntos"
                        valor={tabla.puntos}
                        unidad={`en ${tabla.jugados}`}
                        delta={dif !== null ? <Cambio v={dif} unidad={Math.abs(dif) === 1 ? "punto" : "puntos"} bueno={dif > 0} sufijo=" frente a un equipo medio" /> : null}
                        serie={seriePuntos}
                        media={liga.mediaPuntos}
                        pie={`${dec(tabla.puntos / tabla.jugados)} por partido${liga.mediaPuntos !== null ? ` · liga ${dec(liga.mediaPuntos)}` : ""}`}
                        info={
                          <>
                            {medio !== null && liga.mediaPuntos !== null ? (
                              <span className="block">
                                {d2(tabla.puntos / tabla.jugados)} por partido frente a {d2(liga.mediaPuntos)} de media en la liga: un equipo medio llevaría {dec(medio)} tras {tabla.jugados} {tabla.jugados === 1 ? "jornada" : "jornadas"}.
                              </span>
                            ) : null}
                            <span className="mt-1.5 block">
                              Barras: los puntos de cada partido (verde 3, ámbar 1, rojo 0); la raya, la media de la liga por partido ({liga.equipos > 0 ? `los ${liga.equipos} equipos` : "la liga"}). {baseCorte}
                            </span>
                          </>
                        }
                      />
                      <Heroe
                        etiqueta="Balance"
                        valor={
                          <span className="inline-flex items-baseline gap-2">
                            {[
                              [tabla.ganados, "G", ESTADO.bien],
                              [tabla.empatados, "E", ESTADO.medio],
                              [tabla.perdidos, "P", ESTADO.mal],
                            ].map(([n, r, c]) => (
                              <span key={String(r)} className="inline-flex items-baseline gap-0.5">
                                {n}
                                <span className="inline-flex items-center gap-1 text-sm font-semibold text-white/60">
                                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: String(c) }} aria-hidden />
                                  {r}
                                </span>
                              </span>
                            ))}
                          </span>
                        }
                        pie={`ganados · empatados · perdidos en ${tabla.jugados}`}
                        info={<>{tabla.ganados} ganados, {tabla.empatados} empatados y {tabla.perdidos} perdidos. {baseCorte}</>}
                      />
                      <Heroe
                        etiqueta="Goles"
                        valor={`${tabla.favor}-${tabla.contra}`}
                        delta={<Cambio v={dg} unidad="de diferencia" bueno={dg > 0} />}
                        pie={`${dec(tabla.favor / tabla.jugados)} a favor por partido${liga.mediaGoles !== null ? ` · liga ${dec(liga.mediaGoles)}` : ""}`}
                        info={
                          <>
                            {tabla.favor} a favor y {tabla.contra} en contra (diferencia {dg > 0 ? "+" : dg < 0 ? "−" : ""}
                            {Math.abs(dg)}). «Liga»: media de {liga.equipos > 0 ? `los ${liga.equipos} equipos` : "la liga"} tras {tabla.jugados} {tabla.jugados === 1 ? "jornada" : "jornadas"}, por partido. {baseCorte}
                          </>
                        }
                      />
                    </div>
                  );
                })()
              ) : null}
              {/* 16/11/2026: lo que se hace con el dato: el siguiente partido (17/12/2026: Pastilla que lleva a su plan; lo que hay en juego, al ⓘ del puesto). */}
              {tabla && proximo ? (
                <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
                  <Link href={conRivalEnUrl("/match-preparation", { equipo: proximo.rival })} title={`Su plan${enJuego ? ` · en juego: ${enJuego}` : ""}`} className="max-w-full hover:opacity-85">
                    <Pastilla color={ORO_CP} fuerte>
                      Siguiente: J{proximo.jornada} · {nombreEquipo(proximo.rival)} · {proximo.lado === "casa" ? "en casa" : "fuera"}
                      {diaCorto(proximo.cuando) ? `, ${diaCorto(proximo.cuando)}` : ""} · Su plan ›
                    </Pastilla>
                  </Link>
                </div>
              ) : null}
              {/*
              | 27/11/2026 (jueces, ronda 10, marketing): una sola fila de enlaces,
              | no dos («Último partido» y «Para la J·»). A la vista, cinco: el
              | post del último partido y lo que prepara el siguiente (plan, sus
              | goles en vídeo, su ABP y su plantilla); el resto, en «Más».
              | Siguen saliendo todos los que pidieron las rondas 4, 18 y 19, y
              | robos y pérdidas sólo si ese partido los tiene etiquetados.
              */}
              {ultimo?.cuando || proximo ? (
                <EnlacesRapidos
                  className="mt-2"
                  aLaVista={5}
                  enlaces={[
                    ...(ultimo?.cuando
                      ? [{ href: urlPostDelPartido(ultimo.cuando, ultimo.rival), texto: `Post de la J${ultimo.jornada} (${nombreEquipo(ultimo.rival)})`, icono: BarChart3 }]
                      : []),
                    ...(proximo
                      ? [
                          { href: conRivalEnUrl("/match-preparation", { equipo: proximo.rival }), texto: `Plan para la J${proximo.jornada}`, icono: ClipboardList },
                          /* 18/11/2026: los dos vídeos, en el pop-up de la portada; aparte, «Cómo son sus goles» en Análisis de goles. */
                          { golesEnVideo: { equipo: proximo.rival, lado: "favor" as const }, texto: "Sus goles en vídeo", icono: Video },
                          { href: `/scout-rival-abp?equipo=${encodeURIComponent(proximo.rival)}`, texto: "Su balón parado", icono: Trophy },
                          { href: `/rivals?equipo=${encodeURIComponent(proximo.rival)}`, texto: "Ficha del rival", icono: Users },
                          { golesEnVideo: { equipo: proximo.rival, lado: "contra" as const }, texto: "Cómo le marcan", icono: Video },
                          { href: urlGolesDelEquipo(proximo.rival), texto: "Sus goles", title: `Todos los goles de ${proximo.rival}, en el campo (Sus goles)` },
                          { href: `/coding?equipo=${encodeURIComponent(proximo.rival)}`, texto: "Su coding", icono: Clapperboard },
                        ]
                      : []),
                    ...(ultimo?.cuando
                      ? [
                          {
                            href: delVideo?.robos({ fecha: ultimo.cuando.slice(0, 10), rival: ultimo.rival }) ? enlaceConPartido("/laboratorio/transiciones", { fecha: ultimo.cuando.slice(0, 10), rival: ultimo.rival }) : null,
                            texto: `Robos de la J${ultimo.jornada}`,
                            icono: Crosshair,
                          },
                          {
                            href: delVideo?.perdidas({ fecha: ultimo.cuando.slice(0, 10), rival: ultimo.rival }) ? enlaceConPartido("/laboratorio/perdidas", { fecha: ultimo.cuando.slice(0, 10), rival: ultimo.rival }) : null,
                            texto: `Pérdidas de la J${ultimo.jornada}`,
                            icono: ArrowLeftRight,
                          },
                        ]
                      : []),
                  ]}
                />
              ) : null}
            </div>

            {/* Jornada a jornada, ANTES del informe: es lo que sirve aunque Power BI no cargue */}
            {jugados.length > 0 ? (
              <div className="mb-8">

                {/*
                | 30/10/2026: a 390 px sólo se veían Jornada, Rival y Resultado, y
                | Puntos y Puesto quedaban fuera sin señal (fútbol, marketing).
                | Bajo 640 px se esconden Acumulados y Media liga, el campo pasa a
                | una línea bajo el rival y la tabla cabe sin desplazarse. En
                | escritorio, casa/fuera va en su propia columna (análisis).
                */}
                {/* 11/11/2026 (análisis): primero la curva de puntos frente a la
                    media, que se lee de un vistazo; debajo, la tabla. */}
                {/* 17/12/2026 (estilo común, fútbol): el título, Escudo · Nombre · Ambos y Visual/Detalle en una sola fila. */}
                <VistaVisualDetalle
                  pantalla="collective-history"
                  barra={
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                      <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Jornada a jornada</h2>
                      {/* 30/11/2026: el mando Escudo · Nombre · Ambos, una vez para la tabla y las láminas. */}
                      <SelectorModoEquipo />
                    </div>
                  }
                  visual={
                    /* 27/11/2026 (jueces, ronda 10): `laminas-quietas`, sin el fundido de entrada; salían atenuadas al abrir. */
                    <div className="laminas-quietas grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
                      {/*
                      | 17/12/2026 (estilo visual común): cada lámina es un Bloque del
                      | kit: la pregunta en versalitas, la conclusión en una línea y
                      | la fuente y la leyenda al ⓘ.
                      */}
                      {/*
                      | 27/12/2026 (jueces, los tres): a 390 px la tira de la racha estiraba la
                      | columna (grid sin columna mínima): grid-cols-[minmax(0,1fr)]. Orden de lo
                      | que se busca en una clasificación: a cuánto de arriba y de abajo, dónde
                      | estamos, la racha y, después, el calendario. La curva de puntos acumulados
                      | se quita de aquí (era la misma de Vídeos de partidos): su cifra está en la
                      | tarjeta «Puntos» y el enlace «Curva de puntos» lleva a la de allí. En
                      | Detalle sigue con la tabla.
                      */}
                      {liga.tablaFinal && tituloTabla ? (
                        <Bloque
                          titulo="¿A cuánto de arriba y de abajo?"
                          frase={tituloTabla.split("; ")[0]}
                          info={
                            <>
                              <span className="block">{tituloTabla}.</span>
                              <span className="mt-1.5 block">
                                Clasificación tras la J{liga.tablaFinal.jornada} · los {liga.tablaFinal.filas.length} equipos · BeSoccer. Puntos con todos los partidos de la liga; en oro, el Castilla{proximo ? "; en azul, el próximo rival" : ""}. Desempate: diferencia de goles y goles a favor.
                              </span>
                            </>
                          }
                        >
                          <BarraClasificacion tabla={liga.tablaFinal} proximoRival={proximo?.rival ?? ""} />
                        </Bloque>
                      ) : null}
                      {conPuesto && tituloPuesto ? (
                        <Bloque
                          titulo="¿Dónde estamos en la tabla?"
                          frase={tituloPuesto}
                          accion={
                            <Link href="/match-plans#partido-a-partido" className="text-[11px] font-semibold text-white/60 underline decoration-white/25 underline-offset-2 hover:text-white">
                              Curva de puntos ›
                            </Link>
                          }
                          info={`Clasificación tras cada jornada, con todos los partidos de la liga · ${jugados.length} jornadas, tendencia. La banda sombreada, ascenso y promoción (1º a 5º). Llevan rótulo la primera, la última, la mejor y la peor jornada; el resto, al pasar por encima. Toca un punto para abrir el post de esa jornada.`}
                        >
                          <GraficaPuesto jugados={jugados} puestos={liga.puestos} equipos={liga.equipos} />
                        </Bloque>
                      ) : null}
                      <Bloque
                        titulo="¿Cómo va la racha?"
                        frase={tituloRacha}
                        info={`${jugados.length} partidos de liga. G, E, P: ganado, empatado, perdido, con el marcador y el rival${conPuesto && !tituloPuesto ? "; debajo, nuestro puesto tras esa jornada" : ""}. Toca una jornada (subrayada) para abrir su post, el rival para su ficha y «ABP» para su balón parado.`}
                      >
                        {/* 27/11/2026 (jueces, ronda 10): el puesto de cada jornada ya va en «¿Dónde estamos en la tabla?»; aquí sólo si esa lámina no sale. */}
                        <RachaPartidos jugados={jugados} puestos={conPuesto && !tituloPuesto ? liga.puestos : null} />
                      </Bloque>
                      {/* 03/12/2026 (idea de X): los 5 últimos y los 5 próximos rivales de cada equipo, en mapa de calor. */}
                      {laminaCalendario}
                    </div>
                  }
                  detalle={
                <>
                <div className="mb-4 min-w-0">
                  {tituloPuntos ? <p className="text-base font-semibold leading-snug text-white">{tituloPuntos}</p> : null}
                  <GraficaPuntos jugados={jugados} liga={liga.acumuladaLiga} equipos={liga.equipos} />
                </div>
                <div className="mb-4">{laminaCalendario}</div>

                <div className="overflow-x-auto rounded-[18px] border border-white/10">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-white/60">
                        <th className="px-3 py-3 font-medium sm:px-4">
                          <span className="sm:hidden">J</span>
                          <span className="hidden sm:inline">Jornada</span>
                        </th>
                        <th className="px-3 py-3 font-medium sm:px-4">
                          Rival
                          {conPuestoRival ? (
                            <span className="block text-[11px] font-normal normal-case tracking-normal text-white/50">y su puesto tras esa jornada</span>
                          ) : null}
                        </th>
                        <th className="hidden px-4 py-3 font-medium sm:table-cell">Campo</th>
                        <th className="px-3 py-3 text-center font-medium sm:px-4">
                          <span className="sm:hidden">Res.</span>
                          <span className="hidden sm:inline">Resultado</span>
                        </th>
                        <th className="px-3 py-3 text-right font-medium sm:px-4">
                          <span className="sm:hidden">Pts</span>
                          <span className="hidden sm:inline">Puntos</span>
                          {/* 08/11/2026: el sentido, como en el resto de tablas. */}
                          <span className="hidden text-[11px] font-normal normal-case tracking-normal text-white/50 sm:block">▲ más es mejor</span>
                        </th>
                        <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">Acumulados</th>
                        {liga.acumuladaLiga.size > 0 ? (
                          <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">
                            Media liga
                            {liga.equipos > 0 ? (
                              <span className="block text-[11px] font-normal normal-case tracking-normal text-white/50">
                                puntos acumulados de media de los {liga.equipos} equipos tras cada jornada
                              </span>
                            ) : null}
                          </th>
                        ) : null}
                        {/* 08/11/2026: margen a la derecha para que el botón flotante no tape el puesto. */}
                        {conPuesto ? (
                          <th className="px-3 py-3 text-right font-semibold sm:pl-4 sm:pr-16" style={{ color: "var(--rmcf-gold-ink)", background: "rgb(200 169 107 / .08)" }}>
                            <span className="sm:hidden">Puesto</span>
                            <span className="hidden sm:inline">Nuestro puesto</span>
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {jugados.map((uno, i) => (
                        <tr
                          key={uno.jornada}
                          className={`border-b border-white/5 last:border-0 ${i === jugados.length - 1 ? "bg-white/[0.06]" : ""}`}
                        >
                          {/* 16/11/2026 (expertos, ronda 18): la jornada abre su post en Análisis de datos y el rival, su plantilla. */}
                          <td className="px-3 py-2.5 sm:px-4">
                            {uno.cuando ? (
                              <Link href={urlPostDelPartido(uno.cuando, uno.rival)} title={`Post del partido de la J${uno.jornada}`} className="underline decoration-[#C8A96B]/50 underline-offset-4 hover:decoration-[#C8A96B]">
                                J{uno.jornada}
                              </Link>
                            ) : (
                              <>J{uno.jornada}</>
                            )}
                          </td>
                          <td className="min-w-0 px-3 py-2.5 sm:px-4">
                            <span className="block">
                              <Link href={`/rivals?equipo=${encodeURIComponent(uno.rival)}`} title={`Ficha de ${nombreEquipo(uno.rival)}`} className="inline-flex max-w-full align-middle hover:underline">
                                <EtiquetaEquipo nombre={nombreEquipo(uno.rival)} lado={16} />
                              </Link>
                              {/* 06/12/2026 (expertos, 2.ª vuelta): y su balón parado, con el rival ya elegido. */}
                              <Link
                                href={`/scout-rival-abp?equipo=${encodeURIComponent(uno.rival)}`}
                                title={`Balón parado de ${nombreEquipo(uno.rival)}`}
                                className="ml-1.5 inline-block rounded px-1 text-[11px] font-semibold text-white/60 underline decoration-white/25 underline-offset-2 hover:text-white"
                              >
                                ABP
                              </Link>
                              {/* 16/11/2026 (análisis): contra quién se sumó, con su puesto del momento. */}
                              {conPuestoRival ? (
                                <span
                                  className="ml-1.5 inline-block rounded px-1.5 text-[11px] font-semibold tabular-nums text-white/70"
                                  style={{ background: "rgb(var(--rmcf-ink-rgb) / .08)" }}
                                  title={`${nombreEquipo(uno.rival)}: ${liga.puestosRival.get(uno.jornada)}º tras la J${uno.jornada}`}
                                >
                                  {liga.puestosRival.get(uno.jornada)}º
                                </span>
                              ) : null}
                            </span>
                            <span className="block text-xs text-white/60 sm:hidden">
                              {uno.lado === "casa" ? "en casa" : "fuera"}
                            </span>
                          </td>
                          <td className="hidden px-4 py-2.5 text-white/70 sm:table-cell">
                            {/* 08/11/2026: casa y fuera con icono, no sólo texto. */}
                            <span className="inline-flex items-center gap-1.5">
                              {uno.lado === "casa" ? (
                                <Home className="h-3.5 w-3.5 text-[#C8A96B]" aria-hidden />
                              ) : (
                                <Plane className="h-3.5 w-3.5 text-white/50" aria-hidden />
                              )}
                              {uno.lado === "casa" ? "En casa" : "Fuera"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center sm:px-4">
                            <span
                              className={`inline-block min-w-[3rem] rounded-md px-2 py-0.5 text-xs font-semibold ${
                                uno.puntos === 3
                                  ? "bg-emerald-500/20 text-emerald-600"
                                  : uno.puntos === 1
                                    ? "bg-amber-500/20 text-amber-600"
                                    : "bg-red-500/20 text-red-600"
                              }`}
                            >
                              {uno.gf}-{uno.gc}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right sm:px-4">{uno.puntos}</td>
                          <td className="hidden px-4 py-2.5 text-right font-semibold sm:table-cell">{uno.acumulados}</td>
                          {liga.acumuladaLiga.size > 0 ? (
                            <td className="hidden px-4 py-2.5 text-right sm:table-cell">
                              {liga.acumuladaLiga.has(uno.jornada) ? liga.acumuladaLiga.get(uno.jornada)!.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : ""}
                            </td>
                          ) : null}
                          {conPuesto ? (
                            <td
                              className="px-3 py-2.5 text-right font-semibold tabular-nums sm:pl-4 sm:pr-16"
                              style={{ color: "var(--rmcf-gold-ink)", background: "rgb(200 169 107 / .08)" }}
                            >
                              {liga.puestos.get(uno.jornada)}º
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-white/10 bg-white/[0.04] font-semibold">
                        <td className="px-3 py-2.5 sm:px-4" colSpan={2}>
                          Total · {jugados.length} partidos
                        </td>
                        <td className="hidden sm:table-cell" />
                        <td className="px-3 py-2.5 text-center sm:px-4">
                          {golesTabla.favor}-{golesTabla.contra}
                        </td>
                        <td className="px-3 py-2.5 text-right sm:px-4">{golesTabla.puntos}</td>
                        <td className="hidden sm:table-cell" />
                        {liga.acumuladaLiga.size > 0 ? <td className="hidden sm:table-cell" /> : null}
                        {conPuesto ? <td /> : null}
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {conPuesto ? (
                  <p className="mt-2 text-xs text-white/60">
                    Puesto: la clasificación tras cada jornada, con todos los partidos de la liga hasta ella
                    {conPuestoRival ? "; el del rival, de la misma tabla" : ""}. Con {jugados.length} jornadas es una tendencia.
                  </p>
                ) : null}
                </>
                  }
                />

              </div>
            ) : null}

            {/* 06/12/2026 (expertos, 2.ª vuelta, marketing): la tabla de la liga, con el Castilla resaltado. Sólo con una jornada completa en BeSoccer. */}
            {/* 17/12/2026 (estilo común, fútbol): después de «Jornada a jornada» (lo primero ya no es una tabla de 20 filas), en un Bloque y plegada alrededor del Castilla. */}
            {liga.tablaFinal ? (
              <section aria-label="Clasificación de la liga" className="mb-8 min-w-0">
                <TablaClasificacion tabla={liga.tablaFinal} proximoRival={proximo?.rival ?? ""} ultimaNuestra={ultimo?.jornada ?? 0} />
              </section>
            ) : null}

            {/* 17/12/2026 (estilo común): las cuatro tarjetas que iban aquí (puesto, puntos, balance y goles) son ahora los cuatro Heroe de la cabecera, con su base al ⓘ. */}

            {/* 23/11/2026 (idea de X): cómo puede acabar la liga, con lo que queda simulado 50.000 veces. */}
            {(golesLiga.value.partidos ?? []).length > 0 ? (
              <section id="x-idea-2123486255568539817-1" aria-label="Proyección de la tabla" className="mb-8 min-w-0">
                {/* 27/11/2026 (jueces, ronda 10): el rótulo y el título van dentro de
                    ProyeccionTabla, que sólo los pinta si hay proyección (antes la
                    página acababa en un título vacío). */}
                <ProyeccionTabla
                  partidos={golesLiga.value.partidos ?? []}
                  proximoRival={proximo?.rival ?? ""}
                  encabezado={
                    <>
                      <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">Final de temporada</p>
                      <h2 className="mt-3 mb-4 text-2xl sm:text-3xl font-semibold tracking-tight">Proyección de la tabla</h2>
                    </>
                  }
                />
              </section>
            ) : null}

            {/* 17/11/2026 (ronda 20, fútbol): el enlace al Power BI antiguo pasa a la ayuda (botón «?»). */}
          </div>
        </section>
      </div>
    </main>
  );
}
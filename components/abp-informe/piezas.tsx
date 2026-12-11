"use client";

/**
 * Las piezas que se repiten en el informe de ABP ofensivo (07/12/2026): el
 * marco de cada bloque (titular con dato, sello de la fuente, cuerpo y «Qué
 * hacer» al pie), la tarjeta de cada clave del veredicto y las tablas.
 *
 * Marcas para el PDF (components/abp-informe/exporta-pdf.ts):
 * - `data-bloque-abp="<id>"`: el bloque entero.
 * - `data-pdf-cabecera`, `data-pdf-parte`, `data-pdf-pie`: los trozos que se
 *   reparten en hojas sin partir ninguno (un gráfico nunca queda a medias).
 */

import type { ReactNode } from "react";
import { CalendarDays, ClipboardCheck, ClipboardList, Presentation, Shield, Target } from "lucide-react";

import { C } from "@/components/abp-informe/estilo";
import { SelloFuente } from "@/components/ui/SelloFuente";
import type { AccionAbp, ClaveVeredicto, FilaAtacante, FilaLanzador, FilaRematador, Semaforo } from "@/lib/abp-informe/calcula";
import { METRICAS } from "@/lib/abp-informe/calcula";
import { NOMBRE_CAIDA, NOMBRE_SALIDA, NOMBRE_TIPO_CORTO, NOMBRE_ZONA_REMATE, ZONAS_REMATE, coma, fechaCorta, ordinal, pct, zonaCaida, type ZonaCaida } from "@/lib/abp-informe/definiciones";
import { MIN_REMATES_TITULAR, type Lectura, type Orden } from "@/lib/abp-informe/textos";
import { minutoTexto } from "@/lib/opta-eventos";
import { VerAccion } from "@/components/video/VerAccion";
import Link from "next/link";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import type { EnlaceAccionAbp } from "@/lib/abp/cortes-abp";

/** «(más es mejor)» / «(menos es mejor)» de una métrica del veredicto; nada si es estilo o volumen. */
const sentidoClave = (clave: ClaveVeredicto["clave"]) => {
  const m = METRICAS.find((x) => x.clave === clave)?.mejorAlto;
  return m === true ? " (más es mejor)" : m === false ? " (menos es mejor)" : "";
};

export function Bloque({
  id,
  numero,
  etiqueta,
  lectura,
  hasta,
  poblacion,
  children,
  ordenesPrimero = false,
  pieOrdenes,
}: {
  id: string;
  numero: number;
  etiqueta: string;
  lectura: Lectura;
  hasta: string;
  poblacion?: string;
  children: ReactNode;
  /** Las órdenes justo debajo del titular (el veredicto). */
  ordenesPrimero?: boolean;
  /** Lo que va al pie de las órdenes (los enlaces a las pantallas de ABP); fuera del PDF. */
  pieOrdenes?: ReactNode;
}) {
  /* El pie va fuera del trozo del PDF (data-pdf-parte), justo debajo de las órdenes: así no deja hueco en la hoja. */
  const ordenes = lectura.queHacer.length > 0 && (
    <>
      <Ordenes ordenes={lectura.queHacer} />
      {pieOrdenes}
    </>
  );
  return (
    <section data-bloque-abp={id} id={`bloque-${id}`} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <header data-pdf-cabecera className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
            {numero}. {etiqueta}
          </p>
          <SelloFuente fuente="opta" hasta={hasta} poblacion={poblacion} envuelve />
        </div>
        {lectura.titular && <h2 className="fuente-club mt-1.5 text-[22px] font-semibold leading-tight text-white sm:text-[27px]">{lectura.titular}</h2>}
        {lectura.posicion && <p className="mt-1 text-[12.5px] leading-snug text-white/55">{lectura.posicion}</p>}
        {lectura.nota && <p className="mt-0.5 text-[12.5px] leading-snug text-white/55">{lectura.nota}</p>}
      </header>
      {ordenesPrimero && ordenes}
      <div className="mt-4 min-w-0 space-y-5">{children}</div>
      {!ordenesPrimero && ordenes}
    </section>
  );
}

/** Las órdenes: verbo y zona, y debajo el criterio de éxito con el dato de hoy. */
export function Ordenes({ ordenes }: { ordenes: Orden[] }) {
  return (
    /* data-pdf-junto: en el PDF, las órdenes van en la misma hoja que lo de antes (las tarjetas del veredicto). */
    <div data-pdf-parte data-pdf-junto className="mt-4 rounded-xl border px-3.5 py-3" style={{ borderColor: "color-mix(in srgb, var(--ai-oro) 45%, transparent)", background: "color-mix(in srgb, var(--ai-oro) 8%, transparent)" }}>
      <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.16em]" style={{ color: C.oroTexto }}>
        <ClipboardCheck size={14} aria-hidden /> {ordenes.every((o) => o.bloque === "Cómo defenderle") ? "Cómo defenderle" : "Qué hacer"}
      </p>
      <ol className="mt-2 space-y-2.5">
        {ordenes.map((o, i) => (
          <li key={o.texto} className="flex gap-3">
            <span className="fuente-club flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[16px] font-bold" style={{ background: C.oro, color: "var(--rmcf-on-gold)" }}>
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-medium leading-snug text-white/90">{o.texto}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-white/65">
                <b className="text-white/80">Éxito:</b> {o.exito}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/*
| AL PIE DE «QUÉ HACER» (jueces, 07/12/2026, tarde): de la orden a donde se
| prepara, el ABP del rival, el microciclo de ABP y la pizarra. Fuera del PDF.
*/
export function EnlacesAbp({ abpRival, nuestro = false }: { abpRival: string; nuestro?: boolean }) {
  const enlaces = [
    /* 11/12/2026 (jueces, semana3): de la orden a nuestro ABP a favor con Opta (la misma fuente que este informe). */
    ...(nuestro ? [{ href: "/setpieces?vista=opta", texto: "Ver en ABP a favor", icono: <Target size={13} aria-hidden /> }] : []),
    { href: abpRival, texto: "ABP del rival", icono: <Shield size={13} aria-hidden /> },
    { href: "/abp-microciclo", texto: "Microciclo de ABP", icono: <CalendarDays size={13} aria-hidden /> },
    { href: "/abp-pizarra", texto: "Pizarra de ABP", icono: <Presentation size={13} aria-hidden /> },
  ];
  return (
    <nav data-export-hide aria-label="Dónde se prepara" className="mt-2 flex flex-wrap items-center gap-1.5">
      {enlaces.map((e) => (
        <Link
          key={e.texto}
          prefetch={false}
          href={e.href}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-semibold max-sm:min-h-11"
          style={{ borderColor: "color-mix(in srgb, var(--ai-oro) 45%, transparent)", color: C.oroTexto }}
        >
          {e.icono}
          {e.texto}
        </Link>
      ))}
    </nav>
  );
}

/** Un trozo del bloque que va entero a una hoja del PDF. */
export function Parte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div data-pdf-parte className={`min-w-0 ${className}`}>
      {children}
    </div>
  );
}

export function Subtitulo({ children }: { children: ReactNode }) {
  return <h3 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-white/60">{children}</h3>;
}

const SEMAFORO: Record<Semaforo, { texto: string; color: string }> = {
  bien: { texto: "Por encima de la mediana de la categoría", color: "var(--rmcf-dif-mejor)" },
  media: { texto: "En la media de la categoría", color: "var(--ai-remate)" },
  mal: { texto: "Por debajo de la mediana de la categoría", color: "var(--rmcf-dif-peor)" },
};

/** Una clave del veredicto: la cifra grande, su base, su semáforo (con texto) y su sitio en una línea gris. */
export function TarjetaClave({ c }: { c: ClaveVeredicto }) {
  const sem = c.semaforo ? SEMAFORO[c.semaforo] : null;
  const fmt = (v: number) => (c.clave === "xGPorSaque" ? coma(v, 1) : pct(v));
  const gris = c.pos.muestraCorta
    ? [c.mediaFiliales != null ? `media de las otras filiales ${fmt(c.mediaFiliales)}` : "", "pocos casos para compararla"]
    : [
        /* Primero el percentil (el semáforo le sigue), luego el puesto entre filiales. */
        /* 11/12/2026 (jueces, semana3): el sentido junto al percentil. */
        c.categoria?.p != null ? `percentil ${c.categoria.p} de la categoría${sentidoClave(c.clave)} · mediana ${fmt(c.categoria.mediana)}` : "",
        c.filiales ? `${ordinal(c.filiales.puesto)} de ${c.filiales.de} filiales` : "",
        c.mediaFiliales != null ? `otras filiales ${fmt(c.mediaFiliales)}` : "",
        c.pos.tendencia ? `tendencia: pocos casos (${c.pos.aciertos} casos)` : "",
      ];
  return (
    <div className="min-w-0 rounded-xl border border-white/10 p-3.5" style={{ background: "color-mix(in srgb, var(--ai-oro) 6%, transparent)", borderLeft: sem ? `4px solid ${sem.color}` : undefined }}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-white/60">
        {c.nombre}
        {c.pos.muestraCorta && <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] normal-case tracking-normal text-white/60">Muestra corta</span>}
      </p>
      <p className="fuente-club mt-1 text-[40px] font-bold leading-none tabular-nums" style={{ color: C.oroTexto }}>
        {c.texto}
      </p>
      <p className="mt-1 text-[13px] text-white/70">{c.detalle}</p>
      {sem && (
        <p className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: sem.color }}>
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: sem.color }} />
          {sem.texto}
        </p>
      )}
      <p className="mt-1 text-[12px] leading-snug text-white/55">{gris.filter(Boolean).join(" · ")}</p>
    </div>
  );
}

/** Saques de un lanzador por debajo de los cuales su porcentaje no se da (muestra corta). */
export const MIN_SAQUES_LANZADOR = 8;

/*
| LANZADORES DE FALTA (jueces, 07/12/2026, tarde): tiro directo y centro por
| separado. El tiro directo es remate siempre; sumado a los centros salía Meso
| con un 83 % «rematado». Ahora: tiros (cuántos a puerta) y centros (cuántos
| rematados). Con menos de 8, el recuento sin porcentaje. En el móvil, una
| tarjeta por lanzador.
*/
export function TablaLanzadores({ filas }: { filas: FilaLanzador[] }) {
  if (!filas.length) return null;
  const parte = (k: number, n: number, que: string) => (n ? `${k} de ${n}${que ? ` ${que}` : ""}${n >= MIN_SAQUES_LANZADOR ? ` · ${pct(k / n)}` : ""}` : "");
  const vistas = filas.slice(0, 8);
  const hayCorta = vistas.some((f) => (f.tiros > 0 && f.tiros < MIN_SAQUES_LANZADOR) || (f.centros > 0 && f.centros < MIN_SAQUES_LANZADOR));
  return (
    <div className="min-w-0">
      <ul className="space-y-2 sm:hidden">
        {vistas.map((f) => (
          <li key={f.lanzador} className="rounded-xl border border-white/10 px-3 py-2 text-[13px]">
            <p className="flex justify-between gap-2">
              <span className="font-semibold text-white/90">{f.lanzador}</span>
              <span className="whitespace-nowrap tabular-nums text-white/70">
                {f.n} · {coma(f.xG, 2)} xG
              </span>
            </p>
            {f.tiros > 0 && (
              <p className="mt-0.5 tabular-nums text-white/80">
                <span style={{ color: C.tiro }}>Tiro directo</span> {parte(f.tirosAPuerta, f.tiros, "a puerta")}
              </p>
            )}
            {f.centros > 0 && (
              <p className="mt-0.5 tabular-nums text-white/80">
                <span style={{ color: C.directo }}>Centro</span> {parte(f.centrosRematados, f.centros, "rematados")}
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="hidden min-w-0 overflow-x-auto sm:block">
        <table className="w-full min-w-[440px] text-[13px]">
          <thead>
            <tr className="whitespace-nowrap text-left text-[12px] uppercase tracking-wide text-white/55">
              <th className="py-1.5 pr-2 font-semibold">Lanzador</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">Saques</th>
              <th className="px-1.5 py-1.5 text-right font-semibold" style={{ color: C.tiro }} title="Tiros directos y cuántos fueron a puerta">
                Tiro directo (a puerta)
              </th>
              <th className="px-1.5 py-1.5 text-right font-semibold" style={{ color: C.directo }} title="Centros al área y cuántos acabaron en remate">
                Centro (rematados)
              </th>
              <th className="py-1.5 pl-1.5 text-right font-semibold">xG</th>
            </tr>
          </thead>
          <tbody>
            {vistas.map((f) => (
              <tr key={f.lanzador} className="border-t border-white/10">
                <td className="py-1.5 pr-2 text-white/85">{f.lanzador}</td>
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{f.n}</td>
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{parte(f.tirosAPuerta, f.tiros, "")}</td>
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{parte(f.centrosRematados, f.centros, "")}</td>
                <td className="whitespace-nowrap py-1.5 pl-1.5 text-right tabular-nums">{coma(f.xG, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hayCorta && <p className="mt-1 text-[12px] text-white/55">Con menos de {MIN_SAQUES_LANZADOR} tiros o centros, muestra corta: el recuento, sin porcentaje.</p>}
    </div>
  );
}

/** Cada saque del periodo, en trozos de 18 filas (cada trozo, una parte del PDF). */
export function TablaAcciones({
  acciones,
  jornadaDe,
  videoDe,
}: {
  acciones: AccionAbp[];
  jornadaDe: (partido: string) => number | null;
  /** El corte de vídeo de la acción (abp:cortes), si lo hay. */
  videoDe?: (a: AccionAbp) => EnlaceAccionAbp | null;
}) {
  const trozos: AccionAbp[][] = [];
  for (let i = 0; i < acciones.length; i += 18) trozos.push(acciones.slice(i, i + 18));
  /* 10/12/2026: el corto dice cómo acaba («Córner corto y centro al área» / «sin centro al área») y, con centro, dónde cae el centro. */
  const saque = (a: AccionAbp) => `${a.abp === "corner" ? "Córner" : "Falta"} ${NOMBRE_TIPO_CORTO[a.tipo].toLowerCase()}${a.salida ? ` ${NOMBRE_SALIDA[a.salida]}` : ""}`;
  const cae = (a: AccionAbp) => {
    if (a.centro?.enArea) return `Centro: ${NOMBRE_CAIDA[zonaCaida(a.centro.finX, a.centro.finY, a.y, false)].toLowerCase()}`;
    return a.caida ? NOMBRE_CAIDA[a.caida as ZonaCaida] : "";
  };
  return (
    <>
      {trozos.map((t, k) => (
        <Parte key={k}>
          {/* En el móvil, una tarjeta por saque (la tabla no cabe a 390 px). */}
          <ul className="space-y-2 sm:hidden">
            {t.map((a) => {
              const j = jornadaDe(a.partido);
              const rem = a.remates[0];
              const datos = [saque(a), a.lanzador, a.centro?.enArea ? cae(a).toLowerCase() : a.caida ? `cae en ${NOMBRE_CAIDA[a.caida as ZonaCaida].toLowerCase()}` : ""].filter(Boolean);
              return (
                <li key={a.id} className="rounded-xl border border-white/10 px-3 py-2 text-[13px]">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-white/60">
                    <span>
                      {j ? `J${j} · ` : ""}
                      {a.rival} · {fechaCorta(a.fecha)}
                    </span>
                    <span className="tabular-nums">{minutoTexto(a.minuto, a.parte)}</span>
                  </p>
                  <p className="mt-0.5 text-white/85">{datos.join(" · ")}</p>
                  {(a.gol || rem) && (
                    <p className="mt-0.5 text-white/80">
                      {a.gol ? "Gol" : `Remate de ${rem!.tirador}${a.aPuerta ? ", a puerta" : ""}`}
                      {a.xG > 0 ? <span className="tabular-nums text-white/60"> · {coma(a.xG, 2)} xG</span> : null}
                    </p>
                  )}
                  {videoDe?.(a) && (
                    <div className="mt-1.5" data-export-hide>
                      <VerAccion video={videoDe(a)!.video} hudl={videoDe(a)!.hudl} que="el vídeo" compacto />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="hidden min-w-0 overflow-x-auto sm:block">
            <table className="w-full min-w-[560px] text-[13px]">
              <thead>
                <tr className="text-left text-[12px] uppercase tracking-wide text-white/55">
                  <th className="py-1.5 pr-2 font-semibold">Partido</th>
                  <th className="px-2 py-1.5 font-semibold">Min.</th>
                  <th className="px-2 py-1.5 font-semibold">Saque</th>
                  <th className="px-2 py-1.5 font-semibold">Lanzador</th>
                  <th className="px-2 py-1.5 font-semibold">Cae</th>
                  <th className="px-2 py-1.5 font-semibold">Remate</th>
                  <th className="py-1.5 pl-2 text-right font-semibold">xG</th>
                  {videoDe && (
                    <th className="py-1.5 pl-2 font-semibold" data-export-hide>
                      Vídeo
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {t.map((a) => {
                  const j = jornadaDe(a.partido);
                  const rem = a.remates[0];
                  return (
                    <tr key={a.id} className="border-t border-white/10">
                      <td className="py-1.5 pr-2 text-white/80">
                        {j ? `J${j} · ` : ""}
                        {a.rival} <span className="text-white/50">{fechaCorta(a.fecha)}</span>
                      </td>
                      <td className="px-2 py-1.5 tabular-nums">{minutoTexto(a.minuto, a.parte)}</td>
                      <td className="px-2 py-1.5">{saque(a)}</td>
                      <td className="px-2 py-1.5 text-white/80">{a.lanzador}</td>
                      <td className="px-2 py-1.5 text-white/75">{cae(a)}</td>
                      <td className="px-2 py-1.5 text-white/80">{a.gol ? "Gol" : rem ? `${rem.tirador}${a.aPuerta ? " · a puerta" : ""}` : ""}</td>
                      <td className="py-1.5 pl-2 text-right tabular-nums">{a.xG > 0 ? coma(a.xG, 2) : ""}</td>
                      {videoDe && (
                        <td className="py-1.5 pl-2" data-export-hide>
                          {videoDe(a) ? <VerAccion video={videoDe(a)!.video} hudl={videoDe(a)!.hudl} que="▶ vídeo" compacto /> : null}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Parte>
      ))}
    </>
  );
}

/** Quién remata nuestro balón parado, de más xG a menos; el nombre lleva a su ficha. En el móvil, tarjetas. */
export function TablaRematadores({ filas, conFicha = true }: { filas: FilaRematador[]; conFicha?: boolean }) {
  if (!filas.length) return null;
  /* La ficha es de nuestros jugadores: con otro equipo, el nombre a secas. */
  /* La ficha en el nombre y, al lado, su seguimiento (jueces, 07/12/2026, tarde); fuera del PDF. */
  const nombre = (f: FilaRematador) => !conFicha ? <span>{f.tirador}</span> : (
    <>
      <Link prefetch={false} href={hrefJugador("ficha", { nombre: f.tirador })} className="underline-offset-2 hover:text-[#C8A96B] hover:underline">
        {f.tirador}
      </Link>
      <Link
        prefetch={false}
        data-export-hide
        href={hrefJugador("seguimiento", { nombre: f.tirador })}
        title={`Su seguimiento · ${f.tirador}`}
        aria-label={`Seguimiento de ${f.tirador}`}
        className="ml-1.5 inline-flex items-center align-middle text-white/45 hover:text-[#C8A96B]"
      >
        <ClipboardList size={13} aria-hidden />
      </Link>
    </>
  );
  /* Con menos de 3 remates, el xG es tendencia (no se cita en el titular). */
  const tendencia = (f: FilaRematador) => (f.remates < MIN_REMATES_TITULAR ? <span className="ml-1 text-[11px] font-normal text-white/45">tendencia</span> : null);
  const zona = (f: FilaRematador) => (f.zona ? NOMBRE_ZONA_REMATE[f.zona] : "");
  const total = {
    jugadores: filas.length,
    remates: filas.reduce((s, f) => s + f.remates, 0),
    cabeza: filas.reduce((s, f) => s + f.cabeza, 0),
    aPuerta: filas.reduce((s, f) => s + f.aPuerta, 0),
    goles: filas.reduce((s, f) => s + f.goles, 0),
    xG: filas.reduce((s, f) => s + f.xG, 0),
  };
  return (
    <>
      <ul className="space-y-2 sm:hidden">
        {filas.map((f) => (
          <li key={f.tiradorId || f.tirador} className="rounded-xl border border-white/10 px-3 py-2 text-[13px]">
            <p className="flex justify-between gap-2">
              <span className="font-semibold text-white/90">{nombre(f)}</span>
              <span className={`whitespace-nowrap tabular-nums ${f.remates < MIN_REMATES_TITULAR ? "text-white/55" : "text-white/85"}`}>
                {coma(f.xG, 2)} xG{tendencia(f)}
              </span>
            </p>
            <p className="mt-0.5 text-white/70">
              {f.remates} {f.remates === 1 ? "remate" : "remates"}
              {f.cabeza ? ` · ${f.cabeza} de cabeza` : ""}
              {f.aPuerta ? ` · ${f.aPuerta} a puerta` : ""}
              {f.goles ? ` · ${f.goles} gol${f.goles > 1 ? "es" : ""}` : ""}
              {zona(f) ? ` · ${zona(f).toLowerCase()}` : ""}
            </p>
          </li>
        ))}
      </ul>
      <div className="hidden min-w-0 overflow-x-auto sm:block">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="whitespace-nowrap text-left text-[12px] uppercase tracking-wide text-white/55">
              <th className="py-1.5 pr-2 font-semibold">Jugador</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">Remates</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">Cabeza</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">A puerta</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">Goles</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">xG</th>
              <th className="py-1.5 pl-1.5 font-semibold">Zona que más ataca</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.tiradorId || f.tirador} className="border-t border-white/10">
                <td className="py-1.5 pr-2 text-white/90">{nombre(f)}</td>
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{f.remates}</td>
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{f.cabeza || ""}</td>
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{f.aPuerta || ""}</td>
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{f.goles || ""}</td>
                <td className={`whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums ${f.remates < MIN_REMATES_TITULAR ? "text-white/55" : ""}`}>
                  {coma(f.xG, 2)}
                  {tendencia(f)}
                </td>
                <td className="whitespace-nowrap py-1.5 pl-1.5 text-white/75">{zona(f)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-white/20 font-semibold">
              <td className="py-1.5 pr-2 text-white/80">{total.jugadores} jugadores</td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{total.remates}</td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{total.cabeza}</td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{total.aPuerta}</td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{total.goles}</td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{coma(total.xG, 2)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-1.5 text-[12px] text-white/55 sm:hidden">
        Total: {total.jugadores} jugadores, {total.remates} remates, {coma(total.xG, 2)} xG.
      </p>
    </>
  );
}

/** Quién ataca cada zona en el córner directo: en cuántos córners remató desde cada una. */
export function TablaAtacantes({ filas }: { filas: FilaAtacante[] }) {
  if (!filas.length) return null;
  const zonas = ZONAS_REMATE.filter((z) => filas.some((f) => f.porZona[z]));
  const CORTA: Record<string, string> = { areaChica: "Á. chica", penalti: "Penalti", primerPalo: "1.er palo", segundoPalo: "2.º palo", frontal: "Frontal" };
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="whitespace-nowrap text-left text-[12px] uppercase tracking-wide text-white/55">
            <th className="py-1.5 pr-2 font-semibold">Rematador</th>
            {zonas.map((z) => (
              <th key={z} className="px-1 py-1.5 text-right font-semibold" title={NOMBRE_ZONA_REMATE[z]}>
                {CORTA[z]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.tirador} className="border-t border-white/10">
              <td className="py-1.5 pr-2 text-white/85">{f.tirador}</td>
              {zonas.map((z) => (
                <td key={z} className="whitespace-nowrap px-1 py-1.5 text-right tabular-nums">
                  {f.porZona[z] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[12px] text-white/55">Córners directos en los que remató desde cada zona.</p>
    </div>
  );
}

const ROSCA_CORTA: Record<string, string> = { Inswinger: "Cerrado", Outswinger: "Abierto", Straight: "Recto" };

/** Cada lanzador de córner con su rosca y su caída más habituales y su % rematado (para decidir quién saca cada perfil). */
export function TablaLanzadoresCorner({ filas }: { filas: FilaLanzador[] }) {
  if (!filas.length) return null;
  /* El corto, con cuántos acaban en centro (10/12/2026): «en corto 6 (4 con centro)». */
  const caeEn = (f: FilaLanzador) =>
    [f.caida ? `${NOMBRE_CAIDA[f.caida.clave]} ${f.caida.n}` : "", f.cortos ? `en corto ${f.cortos}${f.cortosCentro != null ? ` (${f.cortosCentro} con centro)` : ""}` : ""].filter(Boolean).join(" · ");
  return (
    <>
      {/* En el móvil, una tarjeta por lanzador (jueces, 07/12/2026, tarde: la tabla no cabía a 390 px). */}
      <ul className="space-y-2 sm:hidden">
        {filas.slice(0, 8).map((f) => (
          <li key={f.lanzador} className="rounded-xl border border-white/10 px-3 py-2 text-[13px]">
            <p className="flex justify-between gap-2">
              <span className="font-semibold text-white/90">{f.lanzador}</span>
              <span className="whitespace-nowrap tabular-nums text-white/85">
                {f.rematados}/{f.n} rematados{f.n >= MIN_SAQUES_LANZADOR ? ` · ${pct(f.rematados / f.n)}` : ""}
              </span>
            </p>
            <p className="mt-0.5 text-white/70">
              {[`${f.derecha} desde la derecha, ${f.izquierda} desde la izquierda`, f.rosca ? `${(ROSCA_CORTA[f.rosca.clave] ?? f.rosca.clave).toLowerCase()} ${f.rosca.n}` : "", caeEn(f) ? `cae en: ${caeEn(f).toLowerCase()}` : ""].filter(Boolean).join(" · ")}
            </p>
          </li>
        ))}
      </ul>
    <div className="hidden min-w-0 overflow-x-auto sm:block">
      <table className="w-full min-w-[520px] text-[13px]">
        <thead>
          <tr className="whitespace-nowrap text-left text-[12px] uppercase tracking-wide text-white/55">
            <th className="py-1.5 pr-2 font-semibold">Lanzador</th>
            <th className="px-1.5 py-1.5 text-right font-semibold" title="Córners (desde la derecha / desde la izquierda)">
              Córn. (D/I)
            </th>
            <th className="px-1.5 py-1.5 font-semibold">Rosca</th>
            <th className="px-1.5 py-1.5 font-semibold">Cae en</th>
            <th className="py-1.5 pl-1.5 text-right font-semibold">Remat.</th>
          </tr>
        </thead>
        <tbody>
          {filas.slice(0, 8).map((f) => (
            <tr key={f.lanzador} className="border-t border-white/10">
              <td className="py-1.5 pr-2 text-white/85">{f.lanzador}</td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">
                {f.n} <span className="text-white/55">({f.derecha}/{f.izquierda})</span>
              </td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-white/80">{f.rosca ? `${ROSCA_CORTA[f.rosca.clave] ?? f.rosca.clave} ${f.rosca.n}` : ""}</td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-white/80">{caeEn(f)}</td>
              <td className="whitespace-nowrap py-1.5 pl-1.5 text-right tabular-nums">
                {f.rematados}/{f.n} <span className="text-white/55">· {pct(f.rematados / Math.max(1, f.n))}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

const AL: Record<string, string> = { primerPalo: "al primer palo", areaChica: "al área chica", segundoPalo: "al segundo palo", penalti: "al punto de penalti", frontal: "al frontal" };

/**
 * Sacador → caída, en frases de banquillo (07/12/2026, fútbol): «Si saca
 * Barattucci (cerrado): al área chica o en corto». Una línea por lanzador con
 * 5 córners o más; «en corto» si saca así 3 de cada 10 o más.
 */
export function FrasesSacador({ filas }: { filas: FilaLanzador[] }) {
  const lineas = filas
    .filter((f) => f.n >= 5)
    .map((f) => {
      /* El corto dice cómo suele acabar si se sabe (10/12/2026): con centro o sin él. */
      const corto = f.cortos / f.n >= 0.3 ? (f.cortosCentro == null ? "en corto" : f.cortosCentro / f.cortos >= 0.6 ? "en corto para centrar" : f.cortosCentro / f.cortos <= 0.4 ? "en corto sin centro al área" : "en corto, con centro o sin él") : "";
      const destinos = [f.caida ? AL[f.caida.clave] : "", corto].filter(Boolean);
      if (!destinos.length) return null;
      const rosca = f.rosca ? (ROSCA_CORTA[f.rosca.clave] ?? "").toLowerCase() : "";
      return { clave: f.lanzador, texto: `Si saca ${f.lanzador.split(" ").slice(-1)[0]}${rosca ? ` (${rosca})` : ""}: ${destinos.join(" o ")}`, detalle: `${f.n} córners, ${f.rematados} ${f.rematados === 1 ? "rematado" : "rematados"}` };
    })
    .filter((x): x is { clave: string; texto: string; detalle: string } => Boolean(x));
  if (!lineas.length) return null;
  return (
    <ul className="space-y-1">
      {lineas.map((x) => (
        <li key={x.clave} className="text-[14px] leading-snug text-white/85">
          <b>{x.texto}</b> <span className="text-[12px] text-white/55">· {x.detalle}</span>
        </li>
      ))}
    </ul>
  );
}

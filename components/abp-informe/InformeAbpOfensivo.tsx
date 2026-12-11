"use client";

/**
 * INFORME DE ABP OFENSIVO PROPIO (/abp-informe, 07/12/2026).
 *
 * Petición del analista: «una sección de ABP que sea informe y que relacione
 * nuestras acciones, sólo faltas y córner, sacadas en corto y directas,
 * rematadas, dónde y cómo, xG, transición del rival con remate o no… y lo
 * comparemos con el resto de filiales de los dos grupos y con la categoría»,
 * por jornada y por temporada, muy visual y en un PDF a elegir.
 *
 * Todo sale de Opta (evento a evento, los 40 equipos de Primera RFEF). Las
 * cuentas viven en lib/abp-informe/ (calcula.ts, definiciones.ts con los
 * umbrales medidos, textos.ts con titulares y «Qué hacer»); aquí sólo se
 * pinta. Bloques, en orden: veredicto, corto frente a directo, dónde cae el
 * córner directo, faltas, remate, segunda jugada, coste, comparativa y
 * evolución; al final, las órdenes juntas y el saque a saque.
 */

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileDown, Loader2 } from "lucide-react";

import { C, EstiloInforme } from "@/components/abp-informe/estilo";
import { ExportarInforme, type BloqueInforme } from "@/components/abp-informe/ExportarInforme";
import {
  BarrasEnfrentadas,
  BulletPercentiles,
  CalorZonas,
  DispersionVolumenCalidad,
  Embudo,
  EstiloEquipos,
  EvolucionJornadas,
  MapaCaida,
  MapaFaltas,
  MapaRemates,
  Reparto,
  BarraContras,
  ORIGEN_CONTRA,
  TransicionesEquipos,
  nombreCaida,
} from "@/components/abp-informe/graficos";
import { Bloque, EnlacesAbp, FrasesSacador, Parte, Subtitulo, TablaAcciones, TablaAtacantes, TablaLanzadores, TablaLanzadoresCorner, TablaRematadores, TarjetaClave } from "@/components/abp-informe/piezas";
import { BotonWhatsapp } from "@/components/abp-informe/ImagenWhatsapp";
import { VerAccion } from "@/components/video/VerAccion";
import { DOC_CORTES_ABP, type DocCortesAbp, type EnlaceAccionAbp } from "@/lib/abp/cortes-abp";
import { enlacesDelDia } from "@/lib/video-partido/enlaces";
import { AbpHeader, Segmented } from "@/components/abp/ui";
import { SelectorModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { PendienteFuente } from "@/components/ui/PendienteFuente";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { cargaCalendario } from "@/hooks/useCalendario";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { informeDe, metrica, preparaBase, type AccionAbp, type ClaveMetrica, type Informe, type ResumenEquipo, type Tasa } from "@/lib/abp-informe/calcula";
import { NOMBRE_TIPO, UMBRALES, coma, fechaCorta, nombreEquipo, pct, wilson } from "@/lib/abp-informe/definiciones";
import { lecturas, textoHasta, textoPeriodo, textoPosicion, type Lectura } from "@/lib/abp-informe/textos";
import { CUERPO, PRESION, minutoTexto } from "@/lib/opta-eventos";
import { CASTILLA_OPTA, DOCS_OPTA, traeOpta, type TablaOpta } from "@/lib/opta";
import { gruposDePartidos } from "@/lib/opta-abp";

type Modo = "filiales" | "categoria";

const VACIA: Lectura = { titular: "", queHacer: [] };

/* ------------------------------------------------------------------ */
/*  Datos                                                              */
/* ------------------------------------------------------------------ */

function useInforme(jornada: number | null, pedido: string) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(
    DOCS_OPTA.abpEventos,
    DOCS_OPTA.remates,
    DOCS_OPTA.partidos,
    DOCS_OPTA.castillaEventos,
    DOCS_OPTA.jugadores,
    DOCS_OPTA.castilla,
    DOCS_OPTA.castillaPartidos,
    /* 10/12/2026: los centros de la jugada de cada saque, para partir el corto en «con centro» y «sin centro». */
    DOCS_OPTA.abpCentros,
    DOCS_OPTA.abpTransiciones,
  );
  const [calendario, setCalendario] = useState<{ jornada: number; cuando: string }[] | null>(null);
  useEffect(() => {
    let vivo = true;
    void cargaCalendario().then((ps) => {
      if (vivo) setCalendario(ps.map((p) => ({ jornada: p.jornada, cuando: p.cuando })));
    });
    return () => {
      vivo = false;
    };
  }, []);
  const [abp, remates, partidos, castillaEventos, jugadores, castilla, castillaPartidos, abpCentros, abpTransiciones] = docs;
  const base = useMemo(
    () => (abp && remates && partidos && calendario ? preparaBase({ abpEventos: abp, remates, partidos, castillaEventos, jugadores, castilla, castillaPartidos, calendario, abpCentros, abpTransiciones }) : null),
    [abp, remates, partidos, castillaEventos, jugadores, castilla, castillaPartidos, calendario, abpCentros, abpTransiciones],
  );
  /* De la dirección al equipo (por id o por nombre de Opta o de pantalla); si no casa, el Castilla. */
  const elegido = useMemo(() => {
    if (!base || !pedido) return CASTILLA_OPTA;
    const p = pedido.toLowerCase();
    return base.equipos.find((e) => e.teamId === pedido || e.equipo.toLowerCase() === p || nombreEquipo(e.equipo).toLowerCase() === p)?.teamId ?? CASTILLA_OPTA;
  }, [base, pedido]);
  const informe = useMemo(() => (base ? informeDe(base, { jornada }, elegido) : null), [base, jornada, elegido]);
  /* Los equipos para el selector: las otras filiales primero; luego cada grupo por nombre (el del Castilla, el primero). */
  const opciones = useMemo(() => {
    if (!base) return null;
    const grupos = gruposDePartidos(partidos);
    const nuestro = grupos.get(CASTILLA_OPTA);
    const otros = base.equipos.filter((e) => e.teamId !== CASTILLA_OPTA).sort((a, b) => nombreEquipo(a.equipo).localeCompare(nombreEquipo(b.equipo), "es"));
    return {
      filiales: otros.filter((e) => e.filial),
      suGrupo: otros.filter((e) => !e.filial && grupos.get(e.teamId) === nuestro),
      otroGrupo: otros.filter((e) => !e.filial && grupos.get(e.teamId) !== nuestro),
      todos: base.equipos,
    };
  }, [base, partidos]);
  return { informe, opciones, elegido, cargando: cargando || !calendario, falta: !cargando && (!abp || !remates || !partidos) };
}

/* ------------------------------------------------------------------ */
/*  Referencias (filiales o categoría)                                 */
/* ------------------------------------------------------------------ */

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  if (!o.length) return null;
  const k = Math.floor(o.length / 2);
  return o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2;
};

/** La referencia de una tasa: la media de las otras filiales o la mediana de la categoría (con muestra). */
function referencia(equipos: ResumenEquipo[], de: (r: ResumenEquipo) => Tasa, valor: (t: Tasa) => number, modo: Modo): number | null {
  const minimo = modo === "filiales" ? UMBRALES.minLado : UMBRALES.minTasa;
  const lista = equipos.filter((e) => !e.nuestro && (modo === "categoria" || e.filial) && de(e).n >= minimo).map((e) => valor(de(e)));
  if (!lista.length) return null;
  return modo === "filiales" ? lista.reduce((s, v) => s + v, 0) / lista.length : mediana(lista);
}

const nombreRef = (modo: Modo) => (modo === "filiales" ? "media de las otras filiales" : "mediana de la categoría");

/* ------------------------------------------------------------------ */
/*  Bloques                                                            */
/* ------------------------------------------------------------------ */

function BloqueVeredicto({ inf, l, hasta }: { inf: Informe; l: Lectura; hasta: string }) {
  return (
    <Bloque
      id="veredicto"
      numero={1}
      etiqueta={`Veredicto · ${inf.equipo.nombre}`}
      lectura={l}
      hasta={hasta}
      poblacion="5 filiales y 40 equipos"
      pieOrdenes={<EnlacesAbp nuestro={inf.equipo.esCastilla} abpRival={inf.equipo.esCastilla ? "/scout-rival-abp" : `/scout-rival-abp?equipo=${encodeURIComponent(inf.equipo.nombre)}`} />}
    >
      {/* 11/12/2026 (jueces, semana3): la fila de enlaces salía dos veces (encima y debajo de «Qué hacer»): una sola, al pie de las órdenes; aquí sólo si no hay órdenes. */}
      {l.queHacer.length ? null : <EnlacesAbp nuestro={inf.equipo.esCastilla} abpRival={inf.equipo.esCastilla ? "/scout-rival-abp" : `/scout-rival-abp?equipo=${encodeURIComponent(inf.equipo.nombre)}`} />}
      <Parte>
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
          {inf.claves
            .filter((c) => c.pos.casos > 0)
            .map((c) => (
              <TarjetaClave key={c.clave} c={c} />
            ))}
        </div>
      </Parte>
    </Bloque>
  );
}

/*
| EL CORTO, POR CÓMO ACABA (10/12/2026, el analista: «diferenciar entre jugar
| en corto para terminar centrando o jugar en corto y finalizar sin centro al
| área; MUY IMPORTANTE en todo el análisis»). Con opta:abp-centros, el corto
| va en dos: «en corto y centro al área» (rosa) y «en corto sin centro»
| (turquesa), en el embudo, en su cara a cara y por lado.
*/
type ClaseCorner = "corto" | "cortoCentro" | "cortoSinCentro" | "directo";

const NOMBRE_CLASE: Record<ClaseCorner, string> = { corto: "En corto", cortoCentro: "En corto y centro", cortoSinCentro: "En corto sin centro", directo: "Directo" };

const esDeClase = (a: AccionAbp, c: ClaseCorner) =>
  c === "cortoCentro" ? a.tipo === "corto" && a.salida === "centro" : c === "cortoSinCentro" ? a.tipo === "corto" && a.salida === "sinCentro" : a.tipo === c;

function BloqueCortoDirecto({ inf, l, hasta, modo }: { inf: Informe; l: Lectura; hasta: string; modo: Modo }) {
  const { corto, directo, cortoCentro, cortoSinCentro } = inf.nuestro;
  const partido = inf.hayCentros && corto.n > 0;
  const COLOR_CLASE: Record<ClaseCorner, string> = { corto: C.corto, cortoCentro: C.cortoCentro, cortoSinCentro: C.corto, directo: C.directo };
  const pasos = (t: Tasa) => [
    { etiqueta: "Córners", n: t.n },
    { etiqueta: "Rematados", n: t.rematados },
    { etiqueta: "Con remate a puerta", n: t.aPuerta },
    { etiqueta: "Con gol", n: t.goles },
  ];
  const t100 = (t: Tasa) => (t.n ? (t.transicionesConRemate / t.n) * 100 : 0);
  const icP = (k: number, n: number) => wilson(k, n);
  const tempo = inf.partido ? inf.nuestroTemporada : null;
  /* Las cuatro filas del cara a cara, para dos grupos cualesquiera (corto/directo; corto con centro/sin centro). */
  const caraACara = (a: Tasa, b: Tasa, de: [(e: ResumenEquipo) => Tasa, (e: ResumenEquipo) => Tasa], nombres: [string, string], deTemporada: [Tasa, Tasa] | null) => {
    const refA = referencia(inf.equipos, de[0], (t) => t.pctRematado, modo);
    const refB = referencia(inf.equipos, de[1], (t) => t.pctRematado, modo);
    const nota = [
      refA != null || refB != null ? `${nombreRef(modo)}: ${[refA != null ? `${nombres[0]} ${pct(refA)}` : "", refB != null ? `${nombres[1]} ${pct(refB)}` : ""].filter(Boolean).join(", ")}` : "",
      deTemporada ? `temporada: ${nombres[0]} ${pct(deTemporada[0].pctRematado)}, ${nombres[1]} ${pct(deTemporada[1].pctRematado)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return [
      {
        nombre: "Córners rematados (raya: intervalo al 95 %)",
        max: Math.max(0.05, icP(a.rematados, a.n)?.[1] ?? 0, icP(b.rematados, b.n)?.[1] ?? 0),
        izq: a.n ? { valor: a.pctRematado, texto: pct(a.pctRematado), detalle: `${a.rematados} de ${a.n}`, ic: a.ic } : null,
        der: b.n ? { valor: b.pctRematado, texto: pct(b.pctRematado), detalle: `${b.rematados} de ${b.n}`, ic: b.ic } : null,
        nota,
      },
      {
        nombre: "xG cada 100 córners",
        max: Math.max(0.001, a.xGPorSaque, b.xGPorSaque),
        izq: a.n ? { valor: a.xGPorSaque, texto: coma(a.xGPorSaque * 100, 1), detalle: a.n < UMBRALES.minXG ? "muestra corta" : `${coma(a.xG, 2)} xG` } : null,
        der: b.n ? { valor: b.xGPorSaque, texto: coma(b.xGPorSaque * 100, 1), detalle: b.n < UMBRALES.minXG ? "muestra corta" : `${coma(b.xG, 2)} xG` } : null,
      },
      {
        nombre: "Con remate a puerta",
        max: Math.max(0.05, icP(a.aPuerta, a.n)?.[1] ?? 0, icP(b.aPuerta, b.n)?.[1] ?? 0),
        izq: a.n ? { valor: a.pctPuerta, texto: pct(a.pctPuerta), detalle: `${a.aPuerta} de ${a.n}`, ic: icP(a.aPuerta, a.n) } : null,
        der: b.n ? { valor: b.pctPuerta, texto: pct(b.pctPuerta), detalle: `${b.aPuerta} de ${b.n}`, ic: icP(b.aPuerta, b.n) } : null,
      },
      {
        nombre: "Transiciones del rival con remate, cada 100 saques",
        max: Math.max(1, t100(a), t100(b)),
        izq: a.n ? { valor: t100(a), texto: coma(t100(a), 1), detalle: `${a.transicionesConRemate} de ${a.n}` } : null,
        der: b.n ? { valor: t100(b), texto: coma(t100(b), 1), detalle: `${b.transicionesConRemate} de ${b.n}` } : null,
      },
    ];
  };
  const clases: ClaseCorner[] = partido ? ["cortoCentro", "cortoSinCentro", "directo"] : ["corto", "directo"];
  const lado = (c: ClaseCorner, l2: "derecha" | "izquierda") => {
    const as = inf.acciones.filter((a) => esDeClase(a, c) && a.lado === l2);
    return { n: as.length, k: as.filter((a) => a.rematado).length };
  };
  const conLado = clases.some((c) => (["derecha", "izquierda"] as const).some((l2) => lado(c, l2).n >= UMBRALES.minLado));
  if (!inf.nuestro.corners.n) return null;
  const columnas = partido
    ? [
        { titulo: `En corto y centro al área · ${cortoCentro.n} de ${corto.n} cortos`, color: C.cortoCentro, pasos: pasos(cortoCentro) },
        { titulo: `En corto sin centro · ${cortoSinCentro.n} de ${corto.n} cortos`, color: C.corto, pasos: pasos(cortoSinCentro) },
        { titulo: "Directo", color: C.directo, pasos: pasos(directo) },
      ]
    : [
        { titulo: `En corto · ${pct(inf.nuestro.pctCorto)} de los córners`, color: C.corto, pasos: pasos(corto) },
        { titulo: "Directo", color: C.directo, pasos: pasos(directo) },
      ];
  return (
    <Bloque id="cortoDirecto" numero={2} etiqueta={partido ? "Córner: corto con centro, corto sin centro o directo" : "Córner corto frente a directo"} lectura={l} hasta={hasta} poblacion={modo === "filiales" ? "5 filiales" : "40 equipos"}>
      <Parte>
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
          <div className={`min-w-0 ${partido ? "lg:col-span-2" : ""}`}>
            <Subtitulo>{partido ? `Del saque al gol · ${pct(inf.nuestro.pctCorto)} de los córners en corto` : "Del saque al gol"}</Subtitulo>
            <div className="mt-2">
              <Embudo columnas={columnas} />
            </div>
            {partido && (
              <p className="mt-2 text-[12px] text-white/55">
                «En corto y centro»: tras el corto, la jugada acaba en un centro al área (Opta, misma jugada y 30 s como mucho). «Sin centro»: remate, combinación, conducción o pérdida sin balón al área.
              </p>
            )}
          </div>
          <div className="min-w-0">
            <Subtitulo>Cara a cara: en corto frente a directo</Subtitulo>
            <div className="mt-2">
              <BarrasEnfrentadas
                izq={{ nombre: "En corto", color: C.corto }}
                der={{ nombre: "Directo", color: C.directo }}
                filas={caraACara(corto, directo, [(e) => e.corto, (e) => e.directo], ["corto", "directo"], tempo ? [tempo.corto, tempo.directo] : null)}
              />
            </div>
          </div>
          {partido && (
            <div className="min-w-0">
              <Subtitulo>El corto: con centro al área frente a sin centro</Subtitulo>
              <div className="mt-2">
                <BarrasEnfrentadas
                  izq={{ nombre: "Corto y centro", color: C.cortoCentro }}
                  der={{ nombre: "Corto sin centro", color: C.corto }}
                  filas={caraACara(cortoCentro, cortoSinCentro, [(e) => e.cortoCentro, (e) => e.cortoSinCentro], ["con centro", "sin centro"], tempo ? [tempo.cortoCentro, tempo.cortoSinCentro] : null)}
                />
              </div>
            </div>
          )}
        </div>
      </Parte>
      {conLado && (
        <Parte>
          <Subtitulo>Por lado</Subtitulo>
          {/* En el móvil, dos líneas por lado (la tabla no cabe a 390 px). */}
          <ul className="mt-2 space-y-2 sm:hidden">
            {(["derecha", "izquierda"] as const).map((l2) => (
              <li key={l2} className="rounded-xl border border-white/10 px-3 py-2 text-[13px]">
                <p className="font-semibold text-white/85">Desde la {l2}</p>
                {clases.map((c) => {
                  const v = lado(c, l2);
                  if (!v.n) return null;
                  return (
                    <p key={c} className="mt-0.5 flex justify-between gap-2 tabular-nums">
                      <span style={{ color: COLOR_CLASE[c] }}>{NOMBRE_CLASE[c]}</span>
                      <span className="whitespace-nowrap text-white/85">{/* 11/12/2026 (jueces, semana3): siempre «a/b rematados»; con poca muestra, la marca al lado y sin %. */}{v.n >= UMBRALES.minLado ? `${v.k}/${v.n} rematados · ${pct(v.k / v.n)}` : `${v.k}/${v.n} rematados · muestra corta`}</span>
                    </p>
                  );
                })}
              </li>
            ))}
          </ul>
          <div className="mt-2 hidden overflow-x-auto sm:block">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="whitespace-nowrap text-left text-[12px] uppercase tracking-wide text-white/55">
                  <th className="py-1.5 pr-2 font-semibold">Desde</th>
                  {clases.map((c) => (
                    <th key={c} className="px-2 py-1.5 font-semibold" style={{ color: COLOR_CLASE[c] }}>
                      {NOMBRE_CLASE[c]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(["derecha", "izquierda"] as const).map((l2) => (
                  <tr key={l2} className="border-t border-white/10">
                    <td className="py-1.5 pr-2 text-white/80">La {l2}</td>
                    {clases.map((c) => {
                      const v = lado(c, l2);
                      return (
                        <td key={c} className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                          {v.n >= UMBRALES.minLado ? `${v.k}/${v.n} rematados · ${pct(v.k / v.n)}` : v.n ? `${v.k}/${v.n} rematados · muestra corta` : ""}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Parte>
      )}
    </Bloque>
  );
}

function BloqueCaida({ inf, l, hasta, videoDe, sinVideo }: { inf: Informe; l: Lectura; hasta: string; videoDe: (a: AccionAbp) => EnlaceAccionAbp | null; sinVideo: (a: AccionAbp) => SinVideo }) {
  const directos = inf.acciones.filter((a) => a.tipo === "directo");
  if (!directos.length) return null;
  const porZona = Object.fromEntries(inf.caidas.map((f) => [f.clave, f.n]));
  /* Reflejados, no «todos desde la derecha» (jueces, 07/12/2026, tarde: chocaba con la tabla por lado del bloque 2). */
  const desdeI = directos.filter((a) => a.lado === "izquierda").length;
  const desdeD = directos.length - desdeI;
  const ROSCA: Record<string, string> = { Inswinger: "Cerrado (hacia la portería)", Outswinger: "Abierto (hacia fuera)", Straight: "Recto" };
  return (
    <Bloque id="caida" numero={3} etiqueta="Córner directo: dónde cae" lectura={l} hasta={hasta}>
      <Parte>
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[1.15fr_1fr]">
          <div className="min-w-0">
            <Subtitulo>
              Dónde cae el envío · reflejados a la derecha: {desdeI} desde la izquierda y {desdeD} desde la derecha
            </Subtitulo>
            <div className="mt-2">
              <MapaCaida acciones={directos} porZona={porZona} dato={l.dato} />
            </div>
            {inf.lanzadoresCorner.length > 0 && (
              <div className="mt-5">
                <Subtitulo>Quién saca: rosca y caída más habituales</Subtitulo>
                <div className="mt-2">
                  <FrasesSacador filas={inf.lanzadoresCorner} />
                </div>
                <div className="mt-2">
                  <TablaLanzadoresCorner filas={inf.lanzadoresCorner} />
                </div>
              </div>
            )}
          </div>
          <div className="min-w-0 space-y-5">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] [&_td.tabular-nums]:whitespace-nowrap">
                <thead>
                  <tr className="text-left text-[12px] uppercase tracking-wide text-white/55">
                    <th className="py-1.5 pr-2 font-semibold">Zona</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Córners</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Rematados</th>
                    <th className="py-1.5 pl-2 text-right font-semibold">xG</th>
                  </tr>
                </thead>
                <tbody>
                  {inf.caidas
                    .filter((f) => f.n > 0)
                    .map((f) => (
                      <tr key={f.clave} className="border-t border-white/10">
                        <td className="py-1.5 pr-2 text-white/85">{nombreCaida(f.clave)}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{f.n}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {f.rematados} <span className="text-white/55">({pct(f.rematados / f.n)})</span>
                        </td>
                        <td className="py-1.5 pl-2 text-right tabular-nums">
                          {coma(f.xG, 2)}
                          {f.goles ? <span className="text-white/60"> · {f.goles} gol{f.goles > 1 ? "es" : ""}</span> : null}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {inf.roscas.length > 0 && (
              <div>
                <Subtitulo>Rosca del envío</Subtitulo>
                <ul className="mt-1.5 space-y-1 text-[13px]">
                  {inf.roscas.map((r) => (
                    <li key={r.clave} className="flex flex-wrap justify-between gap-x-3 border-t border-white/10 pt-1">
                      <span className="text-white/80">{ROSCA[r.clave] ?? r.clave}</span>
                      <span className="tabular-nums text-white/85">
                        {r.n} · {r.rematados} {r.rematados === 1 ? "rematado" : "rematados"} ({pct(r.rematados / r.n)}) · {coma(r.n ? (r.xG / r.n) * 100 : 0, 1)} xG cada 100
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {inf.atacantes.length > 0 && (
              <div>
                <Subtitulo>Quién ataca cada zona (córners directos rematados)</Subtitulo>
                <div className="mt-2">
                  <TablaAtacantes filas={inf.atacantes} />
                </div>
              </div>
            )}
          </div>
        </div>
      </Parte>
      <TiraVideos titulo="Los córners rematados, en vídeo" que="el córner" acciones={inf.acciones.filter((a) => a.abp === "corner" && a.rematado)} videoDe={videoDe} sinVideo={sinVideo} jornadas={inf.jornadas} />
    </Bloque>
  );
}

/*
| LOS SAQUES REMATADOS, EN VÍDEO (sólo en pantalla). Jueces, 07/12/2026, tarde:
| «con vídeo: 3 de 8», y los que no tienen corte salen igual, con su minuto,
| para buscarlos a mano. Sin ningún corte (otro equipo), no sale.
*/
/** Por qué una acción no tiene corte, y el partido en Hudl si existe (sin segundo: Hudl no enlaza a un instante). */
type SinVideo = { razon: string; hudl?: string };

function TiraVideos({
  titulo,
  que,
  acciones,
  videoDe,
  sinVideo,
  jornadas,
  plegada = false,
}: {
  titulo: string;
  que: string;
  acciones: AccionAbp[];
  videoDe: (a: AccionAbp) => EnlaceAccionAbp | null;
  sinVideo: (a: AccionAbp) => SinVideo;
  jornadas: Informe["jornadas"];
  /** Plegada por defecto (las faltas: la lista es larga y alarga la página en el móvil). */
  plegada?: boolean;
}) {
  const todas = acciones.map((a) => ({ a, v: videoDe(a) }));
  const con = todas.filter((x): x is { a: AccionAbp; v: EnlaceAccionAbp } => Boolean(x.v));
  const enHudl = todas
    .filter((x) => !x.v)
    .map((x) => ({ a: x.a, hudl: sinVideo(x.a).hudl }))
    .filter((x): x is { a: AccionAbp; hudl: string } => Boolean(x.hudl));
  if (!con.length) return null;
  const rotulo = (a: AccionAbp) => {
    const j = jornadas.find((x) => x.partido === a.partido)?.jornada;
    return `${j ? `J${j} · ` : ""}${a.rival} · ${minutoTexto(a.minuto, a.parte)} · ${a.remates[0]?.tirador ?? a.lanzador}${a.gol ? " · gol" : a.aPuerta ? " · a puerta" : ""}`;
  };
  const cuerpo = (
    <>
      <ul className="mt-2 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {con.map(({ a, v }) => (
          <li key={a.id} className="min-w-0 rounded-xl border border-white/10 p-2.5 text-[13px]">
            <p className="text-white/80">{rotulo(a)}</p>
            <div className="mt-1.5">
              <VerAccion video={v.video} hudl={v.hudl} que={que} compacto />
            </div>
          </li>
        ))}
        {/* 11/12/2026 (jueces, semana3): sin el bloque «Aún sin corte de vídeo» (lenguaje de pendiente). Lo que tiene el partido en Hudl sale como una acción más, con su minuto; lo que no tiene nada, no se nombra. */}
        {enHudl.map(({ a, hudl }) => (
          <li key={a.id} className="min-w-0 rounded-xl border border-white/10 p-2.5 text-[13px]">
            <p className="text-white/80">{rotulo(a)}</p>
            <a href={hudl} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex min-h-9 items-center text-[13px] font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] underline-offset-2 hover:underline">
              Ver en Hudl (min {minutoTexto(a.minuto, a.parte)}) ↗
            </a>
          </li>
        ))}
      </ul>
    </>
  );
  const rotuloTira = `${titulo} · ${con.length + enHudl.length} ${con.length + enHudl.length === 1 ? "acción" : "acciones"}`;
  return (
    <div data-export-hide className="min-w-0">
      {plegada ? (
        <details className="group">
          <summary className="flex min-h-[40px] cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden">
            <Subtitulo>{rotuloTira}</Subtitulo>
            <span aria-hidden className="text-white/50 transition group-open:rotate-180">▾</span>
          </summary>
          {cuerpo}
        </details>
      ) : (
        <>
          <Subtitulo>{rotuloTira}</Subtitulo>
          {cuerpo}
        </>
      )}
    </div>
  );
}

function BloqueFaltas({ inf, l, hasta, modo, videoDe, sinVideo }: { inf: Informe; l: Lectura; hasta: string; modo: Modo; videoDe: (a: AccionAbp) => EnlaceAccionAbp | null; sinVideo: (a: AccionAbp) => SinVideo }) {
  const r = inf.nuestro;
  if (!r.faltas.n) return null;
  /* 10/12/2026: la falta en corto, partida por cómo acaba (con centro al área o sin él). */
  const partida = inf.hayCentros && r.faltaCorta.n > 0;
  const tipos = [
    { t: r.faltaTiro, nombre: NOMBRE_TIPO.faltaTiro, color: C.tiro, de: (e: ResumenEquipo) => e.faltaTiro, sub: "" },
    { t: r.faltaCentro, nombre: NOMBRE_TIPO.faltaCentro, color: C.directo, de: (e: ResumenEquipo) => e.faltaCentro, sub: "" },
    ...(partida
      ? [
          { t: r.faltaCortaCentro, nombre: "Falta: en corto y centro al área", color: C.cortoCentro, de: (e: ResumenEquipo) => e.faltaCortaCentro, sub: `${r.faltaCortaCentro.n} de ${r.faltaCorta.n} en corto` },
          { t: r.faltaCortaSinCentro, nombre: "Falta: en corto sin centro al área", color: C.corto, de: (e: ResumenEquipo) => e.faltaCortaSinCentro, sub: `${r.faltaCortaSinCentro.n} de ${r.faltaCorta.n} en corto` },
        ]
      : [{ t: r.faltaCorta, nombre: NOMBRE_TIPO.faltaCorta, color: C.corto, de: (e: ResumenEquipo) => e.faltaCorta, sub: "" }]),
  ].filter((x) => x.t.n > 0);
  return (
    <Bloque id="faltas" numero={4} etiqueta={partida ? "Faltas: tiro directo, centro, en corto y centro o en corto sin centro" : "Faltas: tiro directo, centro o en corto"} lectura={l} hasta={hasta} poblacion={modo === "filiales" ? "5 filiales" : "40 equipos"}>
      <Parte>
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[1.15fr_1fr]">
          <div className="min-w-0">
            <Subtitulo>De dónde salen (campo rival)</Subtitulo>
            <div className="mt-2">
              <MapaFaltas acciones={inf.acciones} dato={l.dato} />
            </div>
          </div>
          <div className="min-w-0 space-y-3">
            {tipos.map(({ t, nombre, color, de, sub }) => {
              /* El tiro directo es remate siempre: se da a puerta y goles, sin «% rematado» ni comparación de ese %. */
              const esTiro = t === r.faltaTiro;
              const ref = esTiro ? referencia(inf.equipos, de, (x) => x.pctPuerta, modo) : referencia(inf.equipos, de, (x) => x.pctRematado, modo);
              return (
                <div key={nombre} className="rounded-xl border border-white/10 p-3">
                  <p className="fuente-club text-[16px] font-semibold uppercase tracking-wide" style={{ color }}>
                    {nombre}
                  </p>
                  {sub && <p className="text-[12px] text-white/55">{sub}</p>}
                  <p className="mt-1 text-[14px] text-white/85">
                    <b className="tabular-nums">{t.n}</b> {t.n === 1 ? "falta" : "faltas"} ·{" "}
                    {esTiro ? (
                      <>
                        <b className="tabular-nums">{t.aPuerta}</b> a puerta ({pct(t.pctPuerta)})
                      </>
                    ) : (
                      <>
                        <b className="tabular-nums">{t.rematados}</b> {t.rematados === 1 ? "rematada" : "rematadas"} ({pct(t.pctRematado)})
                      </>
                    )}{" "}
                    · <b className="tabular-nums">{coma(t.xGPorSaque * 100, 1)}</b> xG cada 100
                    {t.goles ? ` · ${t.goles} gol${t.goles > 1 ? "es" : ""}` : ""}
                  </p>
                  {t.n < UMBRALES.minTasa ? <p className="text-[12px] text-white/55">Muestra corta</p> : ref != null ? <p className="text-[12px] text-white/55">{esTiro ? "A puerta" : "Rematadas"}, {nombreRef(modo)}: {pct(ref)}</p> : null}
                </div>
              );
            })}
            {r.faltasAlto.centro.n + r.faltasAlto.corta.n > 0 && (
              <div className="rounded-xl border border-white/10 p-3">
                <p className="fuente-club text-[16px] font-semibold uppercase tracking-wide text-white/85">A {UMBRALES.faltaCercaM} m o menos de la portería</p>
                <ul className="mt-1 space-y-0.5 text-[14px] text-white/85">
                  {(
                    (partida
                      ? [
                          ["Centradas", r.faltasAlto.centro, C.directo],
                          ["En corto y centro", r.faltasAlto.cortaCentro, C.cortoCentro],
                          ["En corto sin centro", r.faltasAlto.cortaSinCentro, C.corto],
                        ]
                      : [
                          ["Centradas", r.faltasAlto.centro, C.directo],
                          ["En corto", r.faltasAlto.corta, C.corto],
                        ]) as [string, Tasa, string][]
                  )
                    .filter(([, t]) => t.n > 0)
                    .map(([nombre, t, color]) => (
                      <li key={nombre}>
                        <b style={{ color }}>{nombre}</b>: <b className="tabular-nums">{t.n}</b> · {t.rematados} {t.rematados === 1 ? "rematada" : "rematadas"} ({pct(t.pctRematado)}) · <b className="tabular-nums">{coma(t.xGPorSaque * 100, 1)}</b> xG cada 100
                      </li>
                    ))}
                </ul>
              </div>
            )}
            {inf.lanzadoresFalta.length > 0 && (
              <div>
                <Subtitulo>Lanzadores: tiro directo y centro, por separado</Subtitulo>
                <div className="mt-2">
                  <TablaLanzadores filas={inf.lanzadoresFalta} />
                </div>
              </div>
            )}
          </div>
        </div>
      </Parte>
      <TiraVideos titulo="Las faltas rematadas, en vídeo" que="la falta" acciones={inf.acciones.filter((a) => a.abp === "falta" && a.rematado)} videoDe={videoDe} sinVideo={sinVideo} jornadas={inf.jornadas} plegada />
    </Bloque>
  );
}

function BloqueRemate({ inf, l, hasta }: { inf: Informe; l: Lectura; hasta: string }) {
  const rs = inf.remates;
  if (!rs.length) return null;
  const cuenta = (de: (r: (typeof rs)[number]) => string, orden: string[], nombre: (k: string) => string) =>
    orden
      .map((k) => {
        const ss = rs.filter((r) => de(r) === k);
        return { etiqueta: nombre(k), n: ss.length, detalle: ss.length ? `${coma(ss.reduce((s, r) => s + r.xG, 0), 2)} xG` : undefined };
      })
      .filter((f) => f.n > 0);
  const cuerpo = cuenta((r) => (CUERPO[r.cuerpo] ? r.cuerpo : "Otro"), ["Head", "Right Foot", "Left Foot", "Otro"], (k) => CUERPO[k] ?? "Otra parte");
  const presion = cuenta((r) => r.presion, ["High", "Moderate", "Low"], (k) => PRESION[k] ?? k);
  const entre = cuenta((r) => r.entre, ["0", "1", "2", "3+"], (k) => (k === "0" ? "Nadie entre el balón y la portería" : `${k} ${k === "1" ? "rival" : "rivales"} entre medias`));
  return (
    <Bloque id="remate" numero={5} etiqueta="Remate: dónde y cómo" lectura={l} hasta={hasta}>
      <Parte>
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[1.15fr_1fr]">
          <div className="min-w-0">
            <Subtitulo>Cada remate · saque puesto en la derecha</Subtitulo>
            <div className="mt-2">
              <MapaRemates remates={rs} dato={l.dato} />
            </div>
          </div>
          <div className="min-w-0 space-y-4">
            <Reparto titulo="Con qué" filas={cuerpo} />
            <Reparto titulo="Presión al rematar" filas={presion} />
            <Reparto titulo="Rivales entre el balón y la portería" filas={entre} />
            {/* El mapa de calor, en la misma parte: en el PDF ya no ocupa una hoja casi vacía. */}
            <div>
              <Subtitulo>Desde dónde se remata (zonas del bloque 3)</Subtitulo>
              <div className="mt-2">
                <CalorZonas celdas={inf.calor} />
              </div>
            </div>
          </div>
        </div>
      </Parte>
    </Bloque>
  );
}

function Cifra({ valor, texto, detalle }: { valor: string; texto: string; detalle?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 p-3">
      <p className="fuente-club text-[32px] font-bold leading-none tabular-nums text-white">{valor}</p>
      <p className="mt-1 text-[13px] text-white/75">{texto}</p>
      {detalle && <p className="text-[12px] text-white/55">{detalle}</p>}
    </div>
  );
}

function BloqueSegunda({ inf, l, hasta, modo }: { inf: Informe; l: Lectura; hasta: string; modo: Modo }) {
  const s = inf.segunda;
  const t = inf.nuestro.todos;
  const pos = inf.posiciones.pctSegunda;
  if (!t.n || (!s && !t.segunda)) return null;
  return (
    <Bloque id="segunda" numero={7} etiqueta="Segunda jugada" lectura={l} hasta={hasta} poblacion={modo === "filiales" ? "5 filiales" : "40 equipos"}>
      <Parte>
        <div className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">
          {s && s.despejes > 0 && <Cifra valor={String(s.despejes)} texto="Despejes del rival en los 15 s tras nuestro saque" />}
          {s && s.despejes > 0 && <Cifra valor={`${s.recuperados} de ${s.despejes}`} texto="Recuperados en su campo en 10 s" detalle={pct(s.recuperados / s.despejes)} />}
          {s && s.recuperados > 0 && <Cifra valor={String(s.conRemate)} texto="De esas recuperaciones, con remate" />}
          <Cifra valor={String(t.segunda)} texto="Saques con remate de segunda jugada" detalle={`${t.segunda} de ${t.n} · ${coma(t.xGSegunda, 2)} xG`} />
        </div>
      {!pos.muestraCorta && pos.valor != null && (
          <p className="mt-3 text-[14px] text-white/80">
            Frente a los demás (remates de segunda jugada, sólo Opta): <b>{pct(pos.valor)}</b> de los saques{textoPosicion(pos) ? `, ${textoPosicion(pos)}` : ""}
            {modo === "filiales" && pos.filiales ? ` (media de las filiales ${pct(pos.filiales.media)})` : pos.categoria ? ` (mediana ${pct(pos.categoria.mediana)})` : ""}.
          </p>
      )}
      </Parte>
    </Bloque>
  );
}

/*
| 10/12/2026 (el analista): «un gráfico comparativo de la transición rival que
| han recibido y de qué tipos». Con opta:abp-transiciones, la transición es
| que el rival gane el balón EN JUEGO en los 25 s siguientes y llegue a
| nuestro campo, haya remate o no; el tipo, cómo lo gana (portero, despeje o
| robo). Sin el documento, lo de antes (remate del rival en 25 s).
*/
function BloqueCoste({ inf, l, hasta, modo }: { inf: Informe; l: Lectura; hasta: string; modo: Modo }) {
  const c = inf.coste;
  if (!c.total.n) return null;
  const pos = inf.posiciones.transic100;
  const posC = inf.posiciones.contras100;
  const k = c.contras;
  const NOMBRE = { corto: "Córner en corto", cortoCentro: "Córner en corto y centro al área", cortoSinCentro: "Córner en corto sin centro", directo: "Córner directo", falta: "Falta" } as const;
  const COLOR = { corto: C.corto, cortoCentro: C.cortoCentro, cortoSinCentro: C.corto, directo: C.directo, falta: C.tiro } as const;
  const max = Math.max(1, ...c.porTipo.map((x) => (x.n ? (x.transiciones / x.n) * 100 : 0)));
  const maxC = Math.max(1, ...c.porTipo.map((x) => x.contras.por100 ?? 0));
  const nosotros = inf.equipo.esCastilla ? "nuestro" : "su";
  return (
    <Bloque id="coste" numero={8} etiqueta="Coste: la transición del rival" lectura={l} hasta={hasta} poblacion={modo === "filiales" ? "5 filiales" : "40 equipos"}>
      <Parte>
        {k && k.medidos > 0 ? (
          <div className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">
            <Cifra valor={String(k.contras)} texto={`Transiciones del rival (gana el balón en juego y llega a ${nosotros} campo)`} detalle={`de ${k.medidos} saques · ${coma(k.por100 ?? 0, 1)} cada 100`} />
            <Cifra valor={String(k.area)} texto={`Llegan a ${nosotros === "nuestro" ? "nuestra" : "su"} área`} detalle={k.contras ? `${pct(k.area / k.contras)} de las transiciones` : undefined} />
            <Cifra valor={String(k.remate)} texto="Acaban en remate" detalle={k.xG > 0 ? `${coma(k.xG, 2)} xG en contra` : undefined} />
            <Cifra valor={String(k.gol)} texto="Goles en contra en esas transiciones" />
          </div>
        ) : (
          <div className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">
            <Cifra valor={String(c.total.transicionesConRemate)} texto="Saques con remate del rival en 25 s" detalle={`de ${c.total.n} · ${coma(pos.valor ?? 0, 1)} cada 100`} />
            <Cifra valor={coma(c.total.xGConcedido, 2)} texto="xG en contra en esas transiciones" />
            <Cifra valor={String(c.total.golesConcedidos)} texto="Goles en contra en esas transiciones" />
            {c.rivalCruza != null && c.conEventos > 0 && <Cifra valor={String(c.rivalCruza)} texto="Veces que el rival llegó a nuestro campo con el balón (25 s)" detalle={`de ${c.conEventos} saques · ${pct(c.rivalCruza / c.conEventos)}`} />}
          </div>
        )}
        {k && k.contras > 0 && (
          <p className="mt-3 text-[13px] text-white/75">
            Cómo gana el balón el rival:{" "}
            {ORIGEN_CONTRA.map((o, i) => (
              <span key={o.origen}>
                {i > 0 ? " · " : ""}
                <span className="inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: o.color }} /> {o.nombre.toLowerCase()}, <span className="tabular-nums text-white">{k.porOrigen[o.origen]}</span>
              </span>
            ))}
            .
          </p>
        )}
        {/* Una sola parte con las cifras: en el PDF, la barra de «de qué saque nace» va en la misma hoja. */}
        <div className="mt-5" />
        {k && k.medidos > 0 ? (
          <>
            <Subtitulo>De qué saque nace (transiciones cada 100 saques, por cómo gana el balón el rival)</Subtitulo>
            <ul className="mt-2 space-y-2">
              {c.porTipo
                .filter((x) => x.contras.medidos > 0)
                .map((x) => (
                  <li key={x.tipo} className="min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
                      <span style={{ color: COLOR[x.tipo] }} className="font-semibold">
                        {NOMBRE[x.tipo]}
                      </span>
                      <span className="tabular-nums text-white/85">
                        {coma(x.contras.por100 ?? 0, 1)}{" "}
                        <span className="text-white/55">
                          · {x.contras.contras} de {x.contras.medidos}
                          {x.contras.remate ? ` · ${x.contras.remate} con remate` : ""}
                          {x.contras.gol ? ` · ${x.contras.gol} gol${x.contras.gol > 1 ? "es" : ""}` : ""}
                          {x.contras.medidos < UMBRALES.minTasa ? " · muestra corta" : ""}
                        </span>
                      </span>
                    </div>
                    <BarraContras porOrigen={x.contras.porOrigen} medidos={x.contras.medidos} max={maxC} />
                  </li>
                ))}
            </ul>
          </>
        ) : (
          <>
            <Subtitulo>De qué saque nace (transiciones con remate cada 100 saques)</Subtitulo>
            <ul className="mt-2 space-y-2">
              {c.porTipo
                .filter((x) => x.n > 0)
                .map((x) => {
                  const v = (x.transiciones / x.n) * 100;
                  return (
                    <li key={x.tipo} className="min-w-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
                        <span style={{ color: COLOR[x.tipo] }} className="font-semibold">
                          {NOMBRE[x.tipo]}
                        </span>
                        <span className="tabular-nums text-white/85">
                          {coma(v, 1)} <span className="text-white/55">· {x.transiciones} de {x.n}{x.xG > 0 ? ` · ${coma(x.xG, 2)} xG` : ""}{x.goles ? ` · ${x.goles} gol${x.goles > 1 ? "es" : ""}` : ""}{x.n < UMBRALES.minTasa ? " · muestra corta" : ""}</span>
                        </span>
                      </div>
                      <div className="mt-0.5 h-2.5 rounded-sm" style={{ background: C.tinta(0.06) }}>
                        <div className="h-2.5 rounded-sm" style={{ width: `${(v / max) * 100}%`, background: COLOR[x.tipo] }} />
                      </div>
                    </li>
                  );
                })}
            </ul>
          </>
        )}
        {k && !posC.muestraCorta && posC.valor != null && posC.categoria ? (
          <p className="mt-3 text-[13px] text-white/70">
            {inf.equipo.esCastilla ? "Recibimos" : "Recibe"} {coma(posC.valor, 1)} transiciones cada 100 saques; la mediana de la categoría, {coma(posC.categoria.mediana, 1)}
            {posC.filiales ? `; la media de las filiales, ${coma(posC.filiales.media, 1)}` : ""}.
          </p>
        ) : (
          !pos.muestraCorta &&
          pos.valor != null &&
          pos.categoria && (
            <p className="mt-3 text-[13px] text-white/70">
              {/* En claro (07/12/2026, comunicación): la cifra y la mediana, sin «percentil… menos es mejor». */}
              {inf.equipo.esCastilla ? "Concedemos" : "Concede"} {coma(pos.valor, 1)} transiciones con remate cada 100 saques; la mediana de la categoría, {coma(pos.categoria.mediana, 1)}
              {pos.filiales ? `; la media de las filiales, ${coma(pos.filiales.media, 1)}` : ""}.
            </p>
          )
        )}
      </Parte>
      {k && k.medidos > 0 && (
        <Parte className="mt-6">
          <Subtitulo>{modo === "filiales" ? "Las filiales" : "Los equipos de la categoría"}: transiciones del rival que reciben cada 100 saques, por tipo</Subtitulo>
          <TransicionesEquipos equipos={inf.equipos} soloFiliales={modo === "filiales"} />
        </Parte>
      )}
    </Bloque>
  );
}

/*
| 07/12/2026 (el analista): con otro equipo elegido, el Castilla sale en la
| comparativa como una filial más, o fuera con «Mostrar al Castilla: no». El
| equipo del informe va siempre (en oro).
*/
function BloqueComparativa({ inf: infTodo, l, hasta, modo, conCastilla, onCastilla }: { inf: Informe; l: Lectura; hasta: string; modo: Modo; conCastilla: boolean; onCastilla: (v: boolean) => void }) {
  const quita = !infTodo.equipo.esCastilla && !conCastilla;
  const inf = quita ? { ...infTodo, equipos: infTodo.equipos.filter((e) => e.teamId !== CASTILLA_OPTA) } : infTodo;
  const fil = inf.equipos.filter((e) => e.filial).sort((a, b) => Number(b.nuestro) - Number(a.nuestro) || b.corners.n - a.corners.n);
  /* Lo que ya dice el veredicto (córners rematados, xG cada 100) no se repite aquí. */
  const claves = (infTodo.hayCentros ? ["xGPP", "saquesPP", "pctCorto", "pctCortoCentro", "pctSegunda", "transic100"] : ["xGPP", "saquesPP", "pctCorto", "pctSegunda", "transic100"]).flatMap((k) => (k === "transic100" && infTodo.hayTransiciones ? ["contras100", k] : [k])) as ClaveMetrica[];
  const filas = claves.map((k) => {
    const m = metrica(k);
    const validos = inf.equipos.filter((e) => m.casos(e) >= m.minimo && m.valor(e) != null);
    return {
      m,
      pos: inf.posiciones[k],
      todos: validos.map((e) => m.valor(e) as number),
      filiales: validos.filter((e) => e.filial && !e.nuestro).map((e) => ({ equipo: e.equipo, valor: m.valor(e) as number })),
    };
  });
  /* Compacto y sin partir: «3/28 · 11 %». */
  const celda = (t: Tasa) => (t.n ? `${t.rematados}/${t.n} · ${pct(t.pctRematado)}` : "");
  return (
    <Bloque id="comparativa" numero={9} etiqueta={modo === "filiales" ? "Comparativa con las filiales" : "Comparativa con la categoría"} lectura={l} hasta={hasta} poblacion={modo === "filiales" ? "5 filiales" : "40 equipos"}>
      <div data-export-hide className="flex flex-wrap items-center justify-end gap-2">
        {!infTodo.equipo.esCastilla && (
          <Segmented
            ariaLabel="Mostrar al Castilla en la comparativa"
            options={[
              { key: "si", label: "Mostrar al Castilla: sí" },
              { key: "no", label: "No" },
            ]}
            value={conCastilla ? "si" : "no"}
            onChange={(k) => onCastilla(k === "si")}
          />
        )}
        <SelectorModoEquipo />
      </div>
      <Parte>
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="min-w-0">
            <Subtitulo>Volumen y calidad</Subtitulo>
            <div className="mt-2">
              <DispersionVolumenCalidad equipos={inf.equipos} soloFiliales={modo === "filiales"} />
            </div>
            <p className="mt-1 text-[12px] text-white/55">Oro: {inf.equipo.nombre} · rombo azul: filiales · gris: el resto de la categoría. Las rayas son las medianas de los {inf.equipos.length} equipos.</p>
          </div>
          <div className="min-w-0">
            <Subtitulo>Estilo del córner: en corto o directo</Subtitulo>
            <div className="mt-2">
              <EstiloEquipos equipos={inf.equipos} soloFiliales={modo === "filiales"} />
            </div>
            <p className="mt-1 text-[12px] text-white/55">Abajo, en corto{inf.hayCentros ? " (rosa: acaba en centro al área; turquesa: sin centro)" : ""}; arriba, directo. En color las filiales ({inf.equipo.nombre} con marco oro); en gris el resto. Es estilo: ni mejor ni peor.</p>
          </div>
        </div>
      </Parte>
      <Parte>
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="min-w-0">
            <Subtitulo>Dónde estamos (franja: del 10 % al 90 % de la categoría)</Subtitulo>
            <div className="mt-3">
              <BulletPercentiles filas={filas} />
            </div>
          </div>
          {fil.length > 1 && (
            <div className="min-w-0">
              <Subtitulo>{inf.hayCentros ? "Corto (con centro y sin centro) frente a directo en las filiales" : "Corto frente a directo en las filiales"}</Subtitulo>
              {/* En el móvil, una tarjeta por filial: equipo arriba, cifras debajo. */}
              <ul className="mt-2 space-y-2 sm:hidden">
                {fil.map((e) => (
                  <li key={e.teamId} className="rounded-xl border border-white/10 px-3 py-2 text-[13px]" style={e.nuestro ? { background: "color-mix(in srgb, var(--ai-oro) 10%, transparent)" } : undefined}>
                    <p className="flex justify-between gap-2">
                      <span className="font-semibold" style={{ color: e.nuestro ? C.oroTexto : undefined }}>
                        {e.teamId === CASTILLA_OPTA ? "Castilla" : nombreEquipo(e.equipo)}
                      </span>
                      <span className="whitespace-nowrap tabular-nums text-white/70">
                        {e.corners.n} córners · {pct(e.pctCorto)} en corto{inf.hayCentros && e.pctCortoCentro != null ? ` (${pct(e.pctCortoCentro)} con centro)` : ""}
                      </span>
                    </p>
                    <p className="mt-0.5 flex flex-wrap justify-between gap-x-3 tabular-nums">
                      {inf.hayCentros ? (
                        <>
                          <span className="whitespace-nowrap">
                            <span style={{ color: C.cortoCentro }}>Corto + centro rem.</span> {celda(e.cortoCentro)}
                          </span>
                          <span className="whitespace-nowrap">
                            <span style={{ color: C.corto }}>Corto sin centro rem.</span> {celda(e.cortoSinCentro)}
                          </span>
                        </>
                      ) : (
                        <span className="whitespace-nowrap">
                          <span style={{ color: C.corto }}>Corto rem.</span> {celda(e.corto)}
                        </span>
                      )}
                      <span className="whitespace-nowrap">
                        <span style={{ color: C.directo }}>Directo rem.</span> {celda(e.directo)}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-2 hidden overflow-x-auto sm:block">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="whitespace-nowrap text-left text-[12px] uppercase tracking-wide text-white/55">
                      <th className="py-1.5 pr-2 font-semibold">Equipo</th>
                      <th className="px-1.5 py-1.5 text-right font-semibold">Córn.</th>
                      <th className="px-1.5 py-1.5 text-right font-semibold">% corto</th>
                      {inf.hayCentros ? (
                        <>
                          <th className="px-1.5 py-1.5 text-right font-semibold" title="De los córners en corto, los que acaban en centro al área">
                            Corto → centro
                          </th>
                          <th className="px-1.5 py-1.5 text-right font-semibold" style={{ color: C.cortoCentro }} title="Córners en corto que acaban en centro al área, rematados">
                            Corto + centro rem.
                          </th>
                          <th className="px-1.5 py-1.5 text-right font-semibold" style={{ color: C.corto }} title="Córners en corto sin centro al área, rematados">
                            Corto sin centro rem.
                          </th>
                        </>
                      ) : (
                        <th className="px-1.5 py-1.5 text-right font-semibold" style={{ color: C.corto }} title="Córners en corto rematados">
                          Corto rem.
                        </th>
                      )}
                      <th className="py-1.5 pl-1.5 text-right font-semibold" style={{ color: C.directo }} title="Córners directos rematados">
                        Directo rem.
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {fil.map((e) => (
                      <tr key={e.teamId} className="border-t border-white/10" style={e.nuestro ? { background: "color-mix(in srgb, var(--ai-oro) 10%, transparent)" } : undefined}>
                        <td className="py-1.5 pr-2 font-medium" style={{ color: e.nuestro ? C.oroTexto : undefined }}>
                          {e.teamId === CASTILLA_OPTA ? "Castilla" : nombreEquipo(e.equipo)}
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{e.corners.n}</td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{pct(e.pctCorto)}</td>
                        {inf.hayCentros ? (
                          <>
                            <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{e.pctCortoCentro != null ? pct(e.pctCortoCentro) : ""}</td>
                            <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{celda(e.cortoCentro)}</td>
                            <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{celda(e.cortoSinCentro)}</td>
                          </>
                        ) : (
                          <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{celda(e.corto)}</td>
                        )}
                        <td className="whitespace-nowrap py-1.5 pl-1.5 text-right tabular-nums">{celda(e.directo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Parte>
    </Bloque>
  );
}

function BloqueEvolucion({ inf, l }: { inf: Informe; l: Lectura }) {
  if (inf.partido || inf.evolucion.length < 5) return null;
  return (
    <Bloque id="evolucion" numero={10} etiqueta="Evolución por jornada" lectura={l} hasta={textoHasta(inf)} poblacion="5 filiales">
      <Parte>
        <EvolucionJornadas puntos={inf.evolucion} nombre={inf.equipo.nombre} />
      </Parte>
    </Bloque>
  );
}

function BloqueRematadores({ inf, l, hasta }: { inf: Informe; l: Lectura; hasta: string }) {
  if (!inf.rematadores.length) return null;
  return (
    <Bloque id="rematadores" numero={6} etiqueta="Rematadores" lectura={l} hasta={hasta}>
      <Parte>
        <TablaRematadores filas={inf.rematadores} conFicha={inf.equipo.esCastilla} />
        <p className="mt-2 text-[12px] text-white/55">
          Los {inf.remates.length} remates del bloque 5 (jugada del saque y segunda jugada), de más xG a menos.{inf.equipo.esCastilla ? " El nombre abre su ficha." : ""}
          {inf.remates.length > inf.rematadores.reduce((x, f) => x + f.remates, 0) ? ` ${inf.remates.length - inf.rematadores.reduce((x, f) => x + f.remates, 0)} sin rematador identificado en Opta.` : ""}
        </p>
      </Parte>
    </Bloque>
  );
}

/*
| VÍDEO DE CADA SAQUE (07/12/2026): el corte de `abp:cortes` (scripts/abp-cortes.mjs,
| nuestra hoja de ABP casada con Hudl), por jornada, lado a favor, tipo y
| minuto a ±2 (Opta y la hoja no cuentan igual el descuento), el más cercano.
| Como en el ABP de la categoría (PanelAbpCategoria). Sin corte, sin botón.
*/
function useCortes() {
  const [doc, setDoc] = useState<DocCortesAbp | null>(null);
  useEffect(() => {
    let vivo = true;
    void traeOpta<DocCortesAbp>(DOC_CORTES_ABP).then((d) => {
      if (vivo) setDoc(d);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return doc;
}

function videoDeAccion(doc: DocCortesAbp | null, jornada: number | null, a: AccionAbp): EnlaceAccionAbp | null {
  if (!doc || !jornada) return null;
  const partido = Object.values(doc.jornadas ?? {}).find((p) => p?.jornada === jornada && p.hudl);
  if (!partido) return null;
  const tipo = a.abp === "corner" ? /c[oó]rner/i : /falta/i;
  const cerca = (partido.acciones ?? [])
    .filter((x) => x.lado === "favor" && tipo.test(x.accion) && Math.abs(x.minuto - a.minuto) <= 2)
    .sort((x, y) => Math.abs(x.minuto - a.minuto) - Math.abs(y.minuto - a.minuto))[0];
  return cerca ? { ...(cerca.video ? { video: cerca.video } : {}), hudl: { url: partido.hudl, seg: cerca.seg } } : null;
}

/*
| POR QUÉ NO HAY CORTE (segunda ronda de jueces): o el partido ya tiene sus
| cortes de ABP pero esta acción no está en nuestra hoja de ABP, o el partido
| aún no tiene cortes. En los dos casos, si el partido está en Hudl (el corte o
| lib/video-partido/enlaces.json), el enlace al partido con el minuto.
*/
function motivoSinVideo(doc: DocCortesAbp | null, jornada: number | null, a: AccionAbp): SinVideo {
  const partido = jornada ? Object.values(doc?.jornadas ?? {}).find((p) => p?.jornada === jornada) : undefined;
  const hudl = partido?.hudl || enlacesDelDia(a.fecha)?.hudl?.url || undefined;
  if (partido?.hudl) return { razon: "no está en nuestra hoja de ABP del partido", hudl };
  return { razon: hudl ? "el partido aún no tiene sus cortes de ABP" : "el partido aún no está en Hudl", hudl };
}

function BloqueAcciones({ inf, hasta, todas, onTodas, videoDe }: { inf: Informe; hasta: string; todas: boolean; onTodas: () => void; videoDe: (a: AccionAbp) => EnlaceAccionAbp | null }) {
  if (!inf.acciones.length) return null;
  const jornadaDe = (p: string) => inf.jornadas.find((j) => j.partido === p)?.jornada ?? null;
  const lista = [...inf.acciones].sort((a, b) => b.fecha.localeCompare(a.fecha) || a.parte - b.parte || a.segundo - b.segundo);
  const vistas = todas ? lista : lista.slice(0, 18);
  return (
    <Bloque id="acciones" numero={11} etiqueta="Saque a saque" lectura={{ titular: `${inf.acciones.length} córners y faltas, del último partido al primero`, queHacer: [] }} hasta={hasta}>
      <TablaAcciones acciones={vistas} jornadaDe={jornadaDe} videoDe={videoDe} />
      {!todas && lista.length > vistas.length && (
        <div data-export-hide>
          <button type="button" onClick={onTodas} className="rounded-xl border border-white/12 px-3 py-1.5 text-[13px] text-white/75 hover:text-white max-sm:min-h-[44px]">
            Ver los {lista.length}
          </button>
        </div>
      )}
    </Bloque>
  );
}

/* ------------------------------------------------------------------ */
/*  Pantalla                                                           */
/* ------------------------------------------------------------------ */

export function InformeAbpOfensivo() {
  /*
  | EL EQUIPO, EN LA DIRECCIÓN (?equipo=, el nombre de Opta o su id), para
  | compartirlo. Sin él, el Castilla. La jornada elegida vale sólo para el
  | equipo con el que se eligió.
  */
  const buscar = useSearchParams();
  const router = useRouter();
  const pedido = buscar.get("equipo") ?? "";
  const [sel, setSel] = useState<{ equipo: string; jornada: number | null }>({ equipo: "", jornada: null });
  const [modo, setModo] = useState<Modo>("filiales");
  const [conCastilla, setConCastilla] = useState(true);
  const [todas, setTodas] = useState(false);
  const jornada = sel.equipo === pedido ? sel.jornada : null;
  const setJornada = (j: number | null) => setSel({ equipo: pedido, jornada: j });
  const { informe: inf, opciones, elegido: elegidoId, cargando, falta } = useInforme(jornada, pedido);
  const eligeEquipo = (teamId: string) => {
    const e = opciones?.todos.find((x) => x.teamId === teamId);
    router.replace(teamId === CASTILLA_OPTA || !e ? "/abp-informe" : `/abp-informe?equipo=${encodeURIComponent(e.equipo)}`, { scroll: false });
  };
  const ls = useMemo(() => (inf ? lecturas(inf) : null), [inf]);
  const cortes = useCortes();
  const videoDe = useMemo(() => {
    const porPartido = new Map((inf?.jornadas ?? []).map((j) => [j.partido, j.jornada]));
    /* Los cortes son de nuestros partidos: con otro equipo, sin vídeo. */
    return (a: AccionAbp) => (inf?.equipo.esCastilla ? videoDeAccion(cortes, porPartido.get(a.partido) ?? null, a) : null);
  }, [cortes, inf]);
  const sinVideo = useMemo(() => {
    const porPartido = new Map((inf?.jornadas ?? []).map((j) => [j.partido, j.jornada]));
    return (a: AccionAbp) => motivoSinVideo(cortes, porPartido.get(a.partido) ?? null, a);
  }, [cortes, inf]);
  const hasta = inf ? textoHasta(inf) : "";

  const bloques: BloqueInforme[] = useMemo(() => {
    if (!inf || !ls) return [];
    const lista: (BloqueInforme & { hay: boolean })[] = [
      { id: "veredicto", titulo: "Veredicto", hay: inf.nuestro.todos.n > 0 },
      { id: "cortoDirecto", titulo: inf.hayCentros && inf.nuestro.corto.n ? "Córner: corto con centro, corto sin centro o directo" : "Córner corto frente a directo", hay: inf.nuestro.corners.n > 0 },
      { id: "caida", titulo: "Córner directo: dónde cae", hay: inf.nuestro.directo.n > 0 },
      { id: "faltas", titulo: "Faltas", hay: inf.nuestro.faltas.n > 0 },
      { id: "remate", titulo: "Remate: dónde y cómo", hay: inf.remates.length > 0 },
      { id: "rematadores", titulo: "Rematadores", hay: inf.rematadores.length > 0 },
      { id: "segunda", titulo: "Segunda jugada", hay: inf.nuestro.todos.n > 0 && (Boolean(inf.segunda) || inf.nuestro.todos.segunda > 0) },
      { id: "coste", titulo: "Coste: transición del rival", hay: inf.nuestro.todos.n > 0 },
      { id: "comparativa", titulo: "Comparativa", hay: inf.equipos.length > 2 },
      { id: "evolucion", titulo: "Evolución por jornada", hay: !inf.partido && inf.evolucion.length >= 5 },
      { id: "acciones", titulo: "Saque a saque", hay: inf.acciones.length > 0 },
    ];
    return lista.filter((b) => b.hay).map(({ id, titulo }) => ({ id, titulo }));
  }, [inf, ls]);

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="abp-informe laminas-quietas min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <EstiloInforme />
            <AbpHeader
              area="Balón parado"
              title={inf && !inf.equipo.esCastilla ? `Informe de ABP ofensivo · ${inf.equipo.nombre}` : "Informe de ABP ofensivo"}
              lead={
                inf && !inf.equipo.esCastilla
                  ? `Los córners y faltas a favor de ${inf.equipo.nombre}, de Opta: en corto (con centro al área o sin él) o directos, dónde caen, quién remata y con qué peligro, y qué le cuestan. Frente a las filiales de los dos grupos y a los 40 equipos de Primera RFEF; las órdenes, para defenderle.`
                  : "Nuestros córners y faltas a favor, de Opta: en corto (con centro al área o sin él) o directos, dónde caen, quién remata y con qué peligro, y qué nos cuestan en la transición del rival. Frente a las otras cuatro filiales de los dos grupos y a los 40 equipos de Primera RFEF."
              }
            />
            <PendienteFuente fuente="opta" className="mt-3" />

            <div data-export-hide className="mt-4 flex flex-wrap items-center gap-3">
              <Segmented
                ariaLabel="De qué equipo es el informe"
                options={[
                  { key: "castilla", label: "Castilla" },
                  { key: "otro", label: "Otro equipo" },
                ]}
                value={elegidoId === CASTILLA_OPTA ? "castilla" : "otro"}
                onChange={(k) => eligeEquipo(k === "castilla" ? CASTILLA_OPTA : (opciones?.filiales[0]?.teamId ?? CASTILLA_OPTA))}
              />
              {elegidoId !== CASTILLA_OPTA && opciones && (
                <label className="flex min-w-0 items-center gap-2 text-[13px] text-white/70">
                  <span>Equipo</span>
                  <select
                    value={elegidoId}
                    onChange={(e) => eligeEquipo(e.target.value)}
                    className="min-h-[40px] min-w-0 max-w-[60vw] rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[14px] text-white"
                  >
                    {(
                      [
                        ["Filiales", opciones.filiales],
                        ["Grupo del Castilla", opciones.suGrupo],
                        ["El otro grupo", opciones.otroGrupo],
                      ] as const
                    ).map(([g, lista]) =>
                      lista.length ? (
                        <optgroup key={g} label={g}>
                          {lista.map((e) => (
                            <option key={e.teamId} value={e.teamId}>
                              {nombreEquipo(e.equipo)}
                            </option>
                          ))}
                        </optgroup>
                      ) : null,
                    )}
                  </select>
                </label>
              )}
              <label className="flex min-w-0 items-center gap-2 text-[13px] text-white/70">
                <span>Periodo</span>
                <select
                  value={jornada == null ? "" : String(jornada)}
                  onChange={(e) => setJornada(e.target.value ? Number(e.target.value) : null)}
                  className="min-h-[40px] min-w-0 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[14px] text-white"
                  disabled={!inf}
                >
                  <option value="">{inf ? `Temporada (${textoHasta(inf)})` : "Temporada"}</option>
                  {inf?.jornadas
                    .slice()
                    .reverse()
                    .map((j) => (
                      <option key={j.partido} value={j.jornada}>
                        {`${inf.equipo.esCastilla ? `J${j.jornada}` : `Partido ${j.jornada}`} · ${j.rival} · ${fechaCorta(j.fecha)}`}
                      </option>
                    ))}
                </select>
              </label>
              <Segmented
                ariaLabel="Con quién se compara"
                options={[
                  { key: "filiales", label: "Filiales (5)" },
                  { key: "categoria", label: "Categoría (40)" },
                ]}
                value={modo}
                onChange={setModo}
              />
              {inf && ls && <ExportarInforme
                  equipo={inf.equipo.esCastilla ? "" : inf.equipo.nombre}
                  conclusiones={(ls.veredicto.queHacer.length ? ls.veredicto.queHacer.map((o) => o.texto.replace(/^MD-\d · /, "")) : [ls.cortoDirecto.titular, ls.caida.titular, ls.remate.titular].filter(Boolean)).slice(0, 3)}
                  bloques={bloques} titular={ls.veredicto.asunto ?? ls.veredicto.titular} periodo={textoPeriodo(inf)} hasta={hasta} jornada={inf.partido?.jornada ?? null} antes={(ids) => ids.includes("acciones") && setTodas(true)} />}
              {inf && ls && <BotonWhatsapp inf={inf} l={ls.veredicto} />}
            </div>

            {cargando && !inf && (
              <p className="mt-8 flex items-center gap-2 text-[14px] text-white/60">
                <Loader2 size={16} className="animate-spin" aria-hidden /> Leyendo los saques y los remates de Opta…
              </p>
            )}
            {falta && <p className="mt-8 text-[14px] text-white/60">Los datos de Opta de la temporada aún no están en la plataforma: se bajan cada lunes y la mañana siguiente a nuestro partido.</p>}

            {inf && ls && (
              <div className="mt-5 space-y-5">
                {inf.partido && inf.nuestro.todos.n < UMBRALES.minTasa && (
                  <p className="rounded-xl border border-white/10 px-3 py-2 text-[13px] text-white/65" data-export-hide>
                    Un partido es muestra corta: las tasas van con su recuento y sin puesto; la temporada sale como referencia donde ayuda.
                  </p>
                )}
                <BloqueVeredicto inf={inf} l={ls.veredicto} hasta={hasta} />
                <BloqueCortoDirecto inf={inf} l={ls.cortoDirecto} hasta={hasta} modo={modo} />
                <BloqueCaida inf={inf} l={ls.caida} hasta={hasta} videoDe={videoDe} sinVideo={sinVideo} />
                <BloqueFaltas inf={inf} l={ls.faltas} hasta={hasta} modo={modo} videoDe={videoDe} sinVideo={sinVideo} />
                <BloqueRemate inf={inf} l={ls.remate} hasta={hasta} />
                <BloqueRematadores inf={inf} l={ls.rematadores} hasta={hasta} />
                <BloqueSegunda inf={inf} l={ls.segunda} hasta={hasta} modo={modo} />
                <BloqueCoste inf={inf} l={ls.coste} hasta={hasta} modo={modo} />
                <BloqueComparativa inf={inf} l={ls.comparativa ?? VACIA} hasta={hasta} modo={modo} conCastilla={conCastilla} onCastilla={setConCastilla} />
                <BloqueEvolucion inf={inf} l={ls.evolucion} />
                <BloqueAcciones inf={inf} hasta={hasta} todas={todas} onTodas={() => setTodas(true)} videoDe={videoDe} />
                <p className="flex items-center gap-1.5 text-[12px] text-white/50">
                  <FileDown size={13} aria-hidden /> Definiciones y umbrales medidos: botón de ayuda (?) de esta pantalla. Penaltis y saques de banda, fuera.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}


"use client";

/**
 * EL CASTILLA COLECTIVO: cada fase con su valor por partido, su puesto y su
 * percentil frente al grupo (o la categoría), y la evolución partido a partido
 * de la métrica que se elija contra la media del grupo.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { BarraPercentil, colorPercentil, Evolucion, LeyendaPercentil, MEJOR, PEOR, type FilaPercentil } from "@/components/data/graficas";
import { CASTILLA_OPTA, num } from "@/lib/opta";
import {
  clasificacion,
  enAmbito,
  fechaCorta,
  partidosDe,
  posicionEn,
  valorEquipo,
  valorPartido,
  type Ambito,
} from "@/lib/opta-analisis";
import { defMetrica, FASES_EQUIPO, METRICAS_OPTA, nombreMetrica } from "@/lib/opta-nombres";

import { Delta, Heroe, InfoTip, Pastilla, type PuntoMini } from "@/components/ui/kit";

import { Elegir, ElegirAmbito, fmt, Panel } from "./comun";
import { Dependencia } from "./Dependencia";
import { FichaPartido } from "./FichaPartido";
import { RematesEquipo } from "./Remates";
import type { DatosOpta } from "./useOpta";

const NO_METRICA = new Set(["partido", "fecha", "teamId", "equipo"]);

/* 14/12/2026 (jueces, visual): cada fase, a un toque de la pantalla que la completa. */
const ENLACE_FASE: Record<string, { href: string; texto: string }> = {
  ataque: { href: "/analisis-goles?vista=campo&equipo=Real%20Madrid%20Castilla", texto: "Nuestros goles, en el campo" },
  construccion: { href: "/laboratorio/perdidas", texto: "Pérdidas y transiciones" },
  defensa: { href: "/laboratorio/transiciones", texto: "Robos y transiciones" },
  abp: { href: "/abp-informe", texto: "Informe de balón parado" },
  /* 27/12/2026 (jueces, marketing): Portería era la única fase sin enlace al pie. */
  porteria: { href: "/analisis-goles?vista=campo&equipo=Real%20Madrid%20Castilla&lado=contra", texto: "Goles que encajamos, en vídeo" },
};

/*
| EL SELECTOR DE «PARTIDO A PARTIDO», POR FASES (30/11/2026)
|
| Eran 50 opciones seguidas. Cada métrica va a la fase de las tarjetas de
| arriba (FASES_EQUIPO); las que no están allí, por su nombre.
*/
const ORDEN_FASES = [...FASES_EQUIPO.map((f) => f.titulo), "Otras"];

function faseDeMetrica(clave: string, nombre: string): string {
  const fija = FASES_EQUIPO.find((f) => f.metricas.includes(clave));
  if (fija) return fija.titulo;
  if (/parad|porter[ií]a|atrapad/i.test(nombre)) return "Portería";
  if (/c[oó]rner|bal[oó]n parado|falta directa|penalti/i.test(nombre)) return "Balón parado";
  if (/en contra|encajad|PPDA|recuperaci|intercep|despej|duelo|entrada|faltas cometidas|amarilla|roja|robo|concedid/i.test(nombre)) return "Presión y defensa";
  if (/gol|xG|remate|toques en el [aá]rea|ocasi|pases clave|asist|contraataque/i.test(nombre)) return "Ataque";
  if (/pase|posesi|secuenc|centro|bal[oó]n(es)? largo|p[eé]rdida|verticalidad|conducci|hueco/i.test(nombre)) return "Construcción";
  return "Otras";
}

export function Colectivo({ datos }: { datos: DatosOpta }) {
  const { equipos, partidos, grupos, catalogo } = datos;
  const [ambito, setAmbito] = useState<Ambito>("grupo");

  const castilla = equipos.find((f) => f.teamId === CASTILLA_OPTA) ?? null;
  const muestra = useMemo(
    () => equipos.filter((f) => f.teamId === CASTILLA_OPTA || enAmbito(f.teamId, grupos, ambito)),
    [equipos, grupos, ambito],
  );

  /* La clasificación siempre es la del grupo: es la tabla que se juega. */
  const delGrupo = useMemo(() => clasificacion(equipos.filter((f) => enAmbito(f.teamId, grupos, "grupo"))), [equipos, grupos]);
  const puestoTabla = delGrupo.findIndex((f) => f.teamId === CASTILLA_OPTA) + 1;

  const filaDe = (a: string): FilaPercentil | null => {
    if (!castilla) return null;
    const def = defMetrica(a, catalogo);
    const valor = valorEquipo(castilla, a, "partido", catalogo);
    if (valor == null) return null;
    const pos = posicionEn(
      valor,
      muestra.map((f) => valorEquipo(f, a, "partido", catalogo)),
      def.mejor,
    );
    return {
      key: a,
      nombre: def.nombre + (def.tasa ? "" : " por partido"),
      unidad: def.unidad,
      mejorAlto: def.mejor,
      valor,
      mediana: pos.mediana,
      percentil: pos.percentil,
      puesto: pos.puesto,
      deCuantos: pos.deCuantos,
      comoLeer: def.que ? `${def.que}.` : "",
    };
  };

  /* La evolución: sólo las métricas que trae la tabla de partidos y están traducidas. */
  const columnasPartido = useMemo(() => {
    const cols = new Set<string>();
    for (const f of partidos.slice(0, 2)) for (const k of Object.keys(f)) if (!NO_METRICA.has(k)) cols.add(k);
    return [...cols].filter((k) => METRICAS_OPTA[k]);
  }, [partidos]);
  const [metricaEvo, setMetricaEvo] = useState("ExpG");
  const evo = columnasPartido.includes(metricaEvo) ? metricaEvo : columnasPartido[0] ?? "";

  const nuestros = useMemo(() => partidosDe(partidos, CASTILLA_OPTA), [partidos]);
  const serie = nuestros.map((p) => ({
    etiqueta: p.rival || fechaCorta(p.fecha),
    valor: valorPartido(p.fila, evo, catalogo),
    nota: [fechaCorta(p.fecha), p.rival, p.gf != null && p.gc != null ? `${p.gf}-${p.gc}` : ""].filter(Boolean).join(" · "),
  }));
  const valoresGrupo = partidos
    .filter((f) => f.teamId === CASTILLA_OPTA || enAmbito(f.teamId, grupos, ambito))
    .map((f) => valorPartido(f, evo, catalogo))
    .filter((v): v is number => v != null);
  const mediaGrupo = valoresGrupo.length ? valoresGrupo.reduce((s, x) => s + x, 0) / valoresGrupo.length : null;
  const nuestrosVals = serie.map((s) => s.valor).filter((v): v is number => v != null);
  const mediaNuestra = nuestrosVals.length ? nuestrosVals.reduce((s, x) => s + x, 0) / nuestrosVals.length : null;
  const defEvo = defMetrica(evo, catalogo);

  /* 17/12/2026 (estilo visual común): la temporada partido a partido de cada cifra de cabecera (la misma fila de Opta), y la media por partido de la muestra. */
  const serieDe = (k: string): PuntoMini[] =>
    nuestros.map((p, i) => ({ v: valorPartido(p.fila, k, catalogo), actual: i === nuestros.length - 1, titulo: [fechaCorta(p.fecha), p.rival].filter(Boolean).join(" · ") }));
  const mediaDe = (k: string): number | null => {
    const vs = partidos
      .filter((f) => f.teamId === CASTILLA_OPTA || enAmbito(f.teamId, grupos, ambito))
      .map((f) => valorPartido(f, k, catalogo))
      .filter((v): v is number => v != null);
    return vs.length ? vs.reduce((s2, x) => s2 + x, 0) / vs.length : null;
  };
  const seriePuntos: PuntoMini[] = nuestros.map((p, i) => ({
    v: p.gf == null || p.gc == null ? null : p.gf > p.gc ? 3 : p.gf === p.gc ? 1 : 0,
    actual: i === nuestros.length - 1,
    titulo: [fechaCorta(p.fecha), p.rival, p.gf != null && p.gc != null ? `${p.gf}-${p.gc}` : ""].filter(Boolean).join(" · "),
  }));

  if (!castilla) {
    return <p className="mt-6 text-sm text-white/55">El Castilla todavía no aparece en la descarga de Opta.</p>;
  }

  const gm = num(castilla.GM) ?? 0;
  const xg = valorEquipo(castilla, "ExpG", "partido");
  const xgc = valorEquipo(castilla, "ExpGAg", "partido");
  const quienAmbito = ambito === "grupo" ? "su grupo" : ambito === "otro" ? "el otro grupo" : "toda la categoría";
  const resumenFases = FASES_EQUIPO.map((fase) => {
    const conP = fase.metricas.map(filaDe).filter((f): f is FilaPercentil => f !== null && f.percentil != null && f.mejorAlto !== null);
    return { clave: fase.clave, titulo: fase.titulo, media: conP.length ? Math.round(conP.reduce((s, f) => s + (f.percentil ?? 0), 0) / conP.length) : null };
  }).filter((r): r is { clave: string; titulo: string; media: number } => r.media != null);
  const ordenFases = [...resumenFases].sort((a, b) => b.media - a.media);
  const tituloResumen =
    ordenFases.length > 1
      ? `Lo mejor, ${ordenFases[0].titulo.toLowerCase()} (P${ordenFases[0].media}); lo que más cojea, ${ordenFases[ordenFases.length - 1].titulo.toLowerCase()} (P${ordenFases[ordenFases.length - 1].media})`
      : "Por fase";

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <ElegirAmbito valor={ambito} alCambiar={setAmbito} />
        <LeyendaPercentil poblacion={quienAmbito} />
        {/* 17/12/2026 (estilo visual común): la nota de la fuente, al ⓘ (antes, un párrafo bajo las cifras). Por qué no cuadra con la Comparativa de ligas: allí la columna del Castilla es de Wyscout. */}
        <InfoTip etiqueta="De dónde salen las cifras">
          Todas las cifras de esta área son de Opta{gm ? `, ${gm} partidos de liga` : ""}. La Comparativa de ligas usa Wyscout (otra cuenta de posesión y de PPDA y sus propios partidos): por eso sus cifras del Castilla no coinciden al decimal con éstas. Bajo cada cifra, nuestros partidos uno a uno (el último en oro) y la raya, la media por partido de {quienAmbito}.
        </InfoTip>
      </div>

      {/* 17/12/2026 (estilo visual común, los tres jueces): las cuatro cifras de cabecera, en `Heroe` con la temporada partido a partido y el cambio frente a la media de la muestra; todo en tinta (antes, el xG en verde o rojo). */}
      {/* 27/12/2026 (jueces, análisis, fútbol y marketing): a 390 px, en 2×2 (antes, una columna que empujaba la conclusión más de una pantalla abajo). */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {num(castilla.P) != null && (
          <Heroe
            etiqueta="Puntos"
            valor={String(num(castilla.P))}
            serie={seriePuntos}
            pie={[puestoTabla > 0 ? `${puestoTabla}º de ${delGrupo.length} en el grupo` : "", `${num(castilla.W) ?? 0}G ${num(castilla.D) ?? 0}E ${num(castilla.L) ?? 0}P`].filter(Boolean).join(" · ")}
          />
        )}
        {/* 30/11/2026: cada número dice qué es y todas llevan la base y la fuente. */}
        {num(castilla.GF) != null && (
          <Heroe
            etiqueta="Goles a favor - en contra"
            valor={`${num(castilla.GF)}–${num(castilla.GA) ?? 0}`}
            serie={serieDe("Goal")}
            media={mediaDe("Goal")}
            pie={gm ? `en ${gm} partidos · Opta` : "Opta"}
          />
        )}
        {xg != null && xgc != null && (
          <Heroe
            etiqueta="xG a favor y en contra"
            valor={fmt(xg, "decimal")}
            unidad={`· ${fmt(xgc, "decimal")} en contra`}
            info="Goles esperados (xG) por partido: lo que valían nuestras ocasiones y las del rival."
            delta={mediaDe("ExpG") ? <Delta pct={((xg - (mediaDe("ExpG") ?? 0)) / (mediaDe("ExpG") ?? 1)) * 100} sentido="mas" sufijo={` frente a ${quienAmbito}`} /> : undefined}
            serie={serieDe("ExpG")}
            media={mediaDe("ExpG")}
            pie={`Diferencia ${xg - xgc >= 0 ? "+" : ""}${fmt(xg - xgc, "decimal")}${gm ? ` · ${gm} partidos` : ""} · Opta`}
          />
        )}
        {valorEquipo(castilla, "Poss%", "partido") != null && (
          <Heroe
            etiqueta="Posesión"
            valor={fmt(valorEquipo(castilla, "Poss%", "partido"), "porcentaje")}
            serie={serieDe("Poss%")}
            media={mediaDe("Poss%")}
            pie={[
              /* 27/12/2026 (jueces, fútbol): PPDA explicado a la vista. */
              valorEquipo(castilla, "PPDA", "partido") != null ? `PPDA ${fmt(valorEquipo(castilla, "PPDA", "partido"), "decimal")} (pases que deja dar antes de presionar; menos, más presión)` : "",
              gm ? `${gm} partidos` : "",
              "Opta",
            ].filter(Boolean).join(" · ")}
          />
        )}
      </div>

      {/*
      | 14/12/2026 (jueces, visual: «40 barras sin resumen»): arriba, la
      | radiografía por fase (media de percentiles de rendimiento) con su
      | titular; en cada fase, una línea con lo que destaca y lo que cojea, las
      | cinco métricas más extremas a la vista y el resto plegado, y el enlace a
      | la pantalla que la completa.
      */}
      {resumenFases.length > 1 && (
        <Panel
          titulo={tituloResumen}
          derecha={<InfoTip etiqueta="Cómo se lee: por fase">{`Media de los percentiles de rendimiento de cada fase frente a ${quienAmbito} (P50 = en la media; las de estilo no cuentan) · Opta${gm ? `, ${gm} partidos` : ""}. Un toque en una fase baja a su detalle.`}</InfoTip>}
        >
          <ul className="space-y-2">
            {resumenFases.map((r) => (
              <li key={r.clave}>
                <a href={`#fase-${r.clave}`} className="grid min-w-0 grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_3rem] items-center gap-2 text-[13px] hover:opacity-90">
                  <span className="truncate text-white/80">{r.titulo}</span>
                  <span className="relative h-3 rounded-full" style={{ background: "rgb(var(--rmcf-ink-rgb) / .08)" }} aria-hidden>
                    <span className="absolute inset-y-[-3px] left-1/2 w-px" style={{ background: "rgb(var(--rmcf-ink-rgb) / .3)" }} />
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${r.media}%`, background: colorPercentil(r.media) }} />
                  </span>
                  <span className="text-right font-mono font-semibold tabular-nums text-white">P{r.media}</span>
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {FASES_EQUIPO.map((fase) => {
          const filas = fase.metricas.map(filaDe).filter((f): f is FilaPercentil => f !== null);
          if (!filas.length) return null;
          const conP = filas.filter((f) => f.percentil != null && f.mejorAlto !== null);
          const mediaP = conP.length ? Math.round(conP.reduce((s, f) => s + (f.percentil ?? 0), 0) / conP.length) : null;
          const orden = [...conP].sort((a, b) => (b.percentil ?? 0) - (a.percentil ?? 0));
          const mejor = orden[0] && (orden[0].percentil ?? 0) >= 60 ? orden[0] : null;
          const peor = orden.length && (orden[orden.length - 1].percentil ?? 100) <= 40 ? orden[orden.length - 1] : null;
          /* Las cinco más alejadas de la media, a la vista; las de estilo y el resto, plegadas. */
          const extremas = new Set(
            [...conP].sort((a, b) => Math.abs((b.percentil ?? 50) - 50) - Math.abs((a.percentil ?? 50) - 50)).slice(0, 5).map((f) => f.key),
          );
          /* 27/12/2026 (jueces, análisis; pedido en la ronda anterior): en todas las fases, de la más floja a la más fuerte (las de estilo, sin percentil de rendimiento, al final). */
          const deFlojaAFuerte = (a: FilaPercentil, b: FilaPercentil) => (a.mejorAlto === null || a.percentil == null ? 101 : a.percentil) - (b.mejorAlto === null || b.percentil == null ? 101 : b.percentil);
          const aLaVista = (filas.length <= 6 ? filas : filas.filter((f) => extremas.has(f.key))).sort(deFlojaAFuerte);
          const plegadas = (filas.length <= 6 ? [] : filas.filter((f) => !extremas.has(f.key))).sort(deFlojaAFuerte);
          /*
          | 27/12/2026 (jueces, fútbol): en balón parado, «Destaca: penaltis cometidos»
          | no decía nada de lo nuestro a favor. Se separa en A favor (más es mejor) y
          | En contra (menos es mejor), y los goles a balón parado van en total.
          */
          const esAbp = fase.clave === "abp";
          const mediaDeLado = (alto: boolean) => {
            const l = conP.filter((f) => f.mejorAlto === alto);
            return l.length ? Math.round(l.reduce((s2, f) => s2 + (f.percentil ?? 0), 0) / l.length) : null;
          };
          const abpFavor = esAbp ? mediaDeLado(true) : null;
          const abpContra = esAbp ? mediaDeLado(false) : null;
          const golesAbp = esAbp ? num(castilla.GoalSetPly) : null;
          const golesAbpLiga = esAbp ? filas.find((f) => f.key === "GoalSetPly")?.mediana ?? null : null;
          const enlace = ENLACE_FASE[fase.clave];
          return (
            <div key={fase.clave} id={`fase-${fase.clave}`} className="min-w-0 scroll-mt-24">
            <Panel
              titulo={fase.titulo}
              /* 17/12/2026 (estilo visual común): la pregunta de la fase al ⓘ; el titular, «destaca · cojea» con su punto de color y el texto en tinta. */
              derecha={
                <>
                  {mediaP != null ? (
                    <Pastilla color={colorPercentil(mediaP)} titulo="Media de los percentiles de las métricas de rendimiento de esta fase">
                      <span className="font-mono tabular-nums">Media P{mediaP}</span>
                    </Pastilla>
                  ) : null}
                  <InfoTip etiqueta={`Qué contesta: ${fase.titulo}`}>{fase.pregunta}{conP.some((f) => f.mejorAlto === false) ? " En las marcadas con ↓, menos es mejor." : ""}</InfoTip>
                </>
              }
            >
              {esAbp && (abpFavor != null || abpContra != null) ? (
                <div className="mb-2 grid gap-1.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {abpFavor != null && (
                      <Pastilla color={colorPercentil(abpFavor)} titulo="Media de los percentiles de lo nuestro a balón parado (goles, xG, ocasiones, córners, penaltis a favor)">
                        A favor <span className="font-mono tabular-nums">P{abpFavor}</span>
                      </Pastilla>
                    )}
                    {abpContra != null && (
                      <Pastilla color={colorPercentil(abpContra)} titulo="Media de los percentiles de lo que concedemos a balón parado (menos es mejor)">
                        En contra <span className="font-mono tabular-nums">P{abpContra}</span>
                      </Pastilla>
                    )}
                  </div>
                  {golesAbp != null && gm > 0 && (
                    <p className="text-[13px] font-semibold text-white">
                      Goles a balón parado: <span className="font-mono tabular-nums">{golesAbp}</span> en {gm} partidos
                      {golesAbpLiga != null ? <span className="font-normal text-white/60"> (liga, {fmt(golesAbpLiga, "decimal")} por partido)</span> : null}
                    </p>
                  )}
                </div>
              ) : (mejor || peor) && (
                <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[13px]">
                  {mejor && (
                    <Pastilla color={MEJOR} titulo={`Destaca: ${mejor.nombre}`}>
                      Destaca: {mejor.nombre.replace(/ por partido$/, "")} <span className="font-mono tabular-nums">P{Math.round(mejor.percentil ?? 0)}</span>
                    </Pastilla>
                  )}
                  {peor && (
                    <Pastilla color={PEOR} titulo={`Cojea: ${peor.nombre}`}>
                      Cojea: {peor.nombre.replace(/ por partido$/, "")} <span className="font-mono tabular-nums">P{Math.round(peor.percentil ?? 0)}</span>
                    </Pastilla>
                  )}
                </div>
              )}
              {aLaVista.map((f) => (
                <BarraPercentil key={f.key} fila={f} />
              ))}
              {plegadas.length > 0 && (
                <details className="group mt-1">
                  <summary className="cursor-pointer list-none py-1.5 text-[12px] font-semibold text-white/65 hover:text-white [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">Ver las otras {plegadas.length} métricas ▾</span>
                    <span className="hidden group-open:inline">Plegar ▴</span>
                  </summary>
                  {plegadas.map((f) => (
                    <BarraPercentil key={f.key} fila={f} />
                  ))}
                </details>
              )}
              {enlace && (
                <Link href={enlace.href} className="mt-2 inline-flex min-h-9 items-center gap-1 text-[12px] font-semibold text-[#C8A96B] hover:underline">
                  {enlace.texto} <ArrowRight size={13} aria-hidden />
                </Link>
              )}
            </Panel>
            </div>
          );
        })}
      </div>

      {evo && (
        <Panel
          /* 17/12/2026 (estilo visual común, jueces): el titular lleva la cifra; la lectura de la raya, al ⓘ. */
          titulo={
            mediaNuestra != null
              ? `Partido a partido · ${defEvo.nombre}: ${fmt(mediaNuestra, defEvo.unidad)}${mediaGrupo != null ? ` (${quienAmbito}, ${fmt(mediaGrupo, defEvo.unidad)})` : ""}`
              : "Partido a partido"
          }
          derecha={
            <>
            {mediaGrupo != null && (
              <InfoTip etiqueta="Cómo se lee: partido a partido">
                La raya es la media por partido de {quienAmbito} ({fmt(mediaGrupo, defEvo.unidad)}){mediaNuestra != null ? `; la del Castilla, ${fmt(mediaNuestra, defEvo.unidad)}` : ""}.{defEvo.mejor === false ? " En esta métrica, menos es mejor." : ""}
              </InfoTip>
            )}
            <Elegir
              etiqueta="Métrica"
              valor={evo}
              alCambiar={setMetricaEvo}
              opciones={columnasPartido
                .map((k) => ({ clave: k, nombre: nombreMetrica(k, catalogo), grupo: faseDeMetrica(k, nombreMetrica(k, catalogo)) }))
                .sort((a, b) => ORDEN_FASES.indexOf(a.grupo) - ORDEN_FASES.indexOf(b.grupo))}
            />
            </>
          }
        >
          <Evolucion serie={serie} unidad={defEvo.unidad} media={mediaGrupo} />
          {defEvo.mejor === false && mediaGrupo == null && <p className="mt-1 text-xs text-white/45">En esta métrica, menos es mejor.</p>}
        </Panel>
      )}

      <FichaPartido datos={datos} />

      <RematesEquipo datos={datos} teamId={CASTILLA_OPTA} titulo="Los remates del Castilla, uno a uno" />

      <Dependencia datos={datos} teamId={CASTILLA_OPTA} />
    </div>
  );
}

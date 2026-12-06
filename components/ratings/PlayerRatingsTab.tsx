"use client";

import Link from "next/link";
import { ResponsiveConVistas } from "@/components/data/visual/ResponsiveConVistas";
import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Clock, Gauge, MessageSquareText, Star, Timer } from "lucide-react";

import {
  PlayerSummary,
  playerEntries,
  formatRating,
  ratingColor,
  summarize,
} from "@/lib/ratings/compute";
import {
  formatMatchDate,
  formatMatchDateShort,
  matchLabel,
  matchOutcome,
} from "@/lib/ratings/matches";
import { AREA_KEYS, AREA_LABELS, RatingsSeason } from "@/lib/ratings/types";
import { VENTANA_ULTIMOS, ventanaUltimos } from "@/lib/ratings/ventana";
import { urlPostDelPartido } from "@/lib/post-partido";

import { AXIS, ChartTooltip, GRID_STROKE } from "./charts";
import { EmptyState, Panel, RatingBadge, StatCard, TrendPill } from "./ui";

const OUTCOME_TONE = {
  W: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  D: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  L: "border-rose-400/25 bg-rose-400/10 text-rose-300",
} as const;

const OUTCOME_SHORT = { W: "V", D: "E", L: "D" } as const;

/** Un área con nota en menos partidos que esto no es perfil: no se enseña (06/12/2026, expertos r2: «Mental 9,5» de 1 partido). */
const PARTIDOS_POR_AREA = 3;
/** Con menos minutos, el punto del partido va pequeño y hueco. */
const POCOS_MINUTOS = 30;

/** Con menos áreas que esto un radar no es una figura: se ponen en lista. */
const AREAS_PARA_RADAR = 3;

const coma = (n: number, d = 1) => n.toFixed(d).replace(".", ",").replace(/^-/, "−");
const conSigno = (n: number, d = 1) => `${n >= 0 ? "+" : "−"}${coma(Math.abs(n), d)}`;
const partidos = (n: number) => `${n} ${n === 1 ? "partido" : "partidos"}`;

/** La lectura de un panel, con la misma cara que `LecturaGrafico`. */
function Lectura({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#C8A96B]">Lectura</p>
      <p className="mt-1.5 text-[12px] leading-relaxed text-white/60">{children}</p>
    </div>
  );
}

/**
 * Valoraciones de partido de un jugador.
 *
 * Se usa tal cual dentro de la ficha individual y como panel de detalle en la
 * página de equipo, así que no depende de nada más que del histórico y del id.
 *
 * 05/12/2026 (expertos, ronda de la ficha):
 * - Una sola ventana de «últimos» en toda la ficha: los 3 últimos partidos con
 *   nota frente a todos los anteriores (`lib/ratings/ventana.ts`). La tarjeta,
 *   la «Progresión» y la lectura de Evolución usan esa misma cuenta y lo dicen.
 * - Radar y raya de la media con la tinta del tema (`currentColor` dentro de
 *   un `text-white`, que el modo día traduce): con blanco fijo salía vacío.
 * - Las áreas sin ninguna nota no se dibujan ni se citan; con menos de tres
 *   áreas puntuadas, lista en vez de radar.
 * - Cada partido enlaza a su «Post del partido» (`urlPostDelPartido`, que el
 *   panel resuelve por fecha ±4 días y rival) y a la ficha del rival
 *   (`/rivals?equipo=`).
 */
export function PlayerRatingsTab({
  season,
  playerId,
  compact = false,
}: {
  season: RatingsSeason;
  playerId: string;
  compact?: boolean;
}) {
  const entries = useMemo(
    () => playerEntries(season, playerId),
    [season, playerId]
  );

  const summary: PlayerSummary = useMemo(
    () => summarize(playerId, entries),
    [playerId, entries]
  );

  const series = useMemo(
    () =>
      entries
        .filter((item) => item.entry.rating > 0)
        .map((item) => ({
          name: formatMatchDateShort(item.match),
          label: matchLabel(item.match),
          result: item.match.result,
          rating: item.entry.rating,
          minutes: item.entry.minutes,
        })),
    [entries]
  );

  /* Los 3 últimos con nota frente a todos los anteriores (los «sin valorar» fuera, como en Tendencia). */
  const ventana = useMemo(
    () =>
      ventanaUltimos(
        entries
          .filter((item) => item.entry.rating > 0 && !item.entry.unrated)
          .map((item) => item.entry.rating)
      ),
    [entries]
  );

  /* Sólo las áreas con alguna nota, con en cuántos partidos se puso. */
  const radar = useMemo(
    () =>
      AREA_KEYS.map((key) => ({
        area: AREA_LABELS[key],
        value: summary.areas[key],
        n: entries.filter((item) => (item.entry.areas?.[key] ?? 0) > 0).length,
      })).filter((item) => item.value > 0 && item.n >= PARTIDOS_POR_AREA),
    [summary, entries]
  );

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={Star}
        title="Sin valoraciones todavía"
        description="Cuando se registren las notas de un partido aparecerán aquí su evolución, sus mejores actuaciones y los comentarios del cuerpo técnico."
      />
    );
  }

  const radarOrdenado = [...radar].sort((a, b) => b.value - a.value);
  /* El mejor y el peor partido, marcados en el gráfico (06/12/2026, expertos r2). */
  const notasSerie = series.map((p) => p.rating);
  const iMejor = notasSerie.length >= 4 ? notasSerie.indexOf(Math.max(...notasSerie)) : -1;
  const iPeor = notasSerie.length >= 4 ? notasSerie.lastIndexOf(Math.min(...notasSerie)) : -1;
  const areasConPerfil = new Set(radar.map((r) => r.area));

  return (
    <div className="min-w-0 space-y-4">
      {/* INDICADORES */}

      <div className="grid min-w-0 gap-3 grid-cols-2 xl:grid-cols-4">
        {summary.avg > 0 && (
          <StatCard
            label="Media"
            value={formatRating(summary.avg)}
            hint={`${partidos(summary.played)} valorados`}
            accent={ratingColor(summary.avg)}
          />
        )}

        {ventana && (
          <StatCard
            label={`Últimos ${ventana.n}`}
            value={coma(ventana.ultimos)}
            hint={
              ventana.anteriores !== null
                ? `${coma(ventana.anteriores)} en los ${ventana.nAnteriores} anteriores`
                : "Estado de forma"
            }
            accent={ratingColor(ventana.ultimos)}
          />
        )}

        {summary.best && (
          <StatCard
            label="Mejor partido"
            value={formatRating(summary.best.entry.rating)}
            hint={matchLabel(summary.best.match)}
            accent="var(--rmcf-rate-top)"
          />
        )}

        <StatCard
          label="Minutos"
          value={`${summary.minutes}′`}
          hint={`Apuntados por el cuerpo técnico en Valoraciones · ${summary.starts} como titular. Opta y Wyscout cuentan los suyos (el añadido, el minuto del cambio) y pueden dar algún minuto más o menos`}
        />
      </div>

      {/* EVOLUCIÓN + RADAR */}

      <div
        className={`grid min-w-0 gap-4 ${
          compact ? "" : "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
        }`}
      >
        <Panel
          title="Evolución"
          subtitle="Nota partido a partido"
          lectura={
            ventana && ventana.anteriores !== null && ventana.delta !== null && series.length >= VENTANA_ULTIMOS + 1 ? (
              <Lectura>
                {Math.abs(ventana.delta) < 0.25
                  ? "Estable: "
                  : ventana.delta > 0
                    ? "Mejora: "
                    : "Baja: "}
                {coma(ventana.ultimos)} de nota en los {ventana.n} últimos partidos frente a {coma(ventana.anteriores)} en los {ventana.nAnteriores} anteriores ({conSigno(ventana.delta)}). Media del curso, {formatRating(summary.avg)} (la raya discontinua).
              </Lectura>
            ) : undefined
          }
          icon={Gauge}
          bodyClassName="p-3 sm:p-4"
        >
          {series.length === 0 ? (
            <EmptyState title="Sin notas registradas" />
          ) : (
            /* text-white: la raya de la media y el cursor van con currentColor, que el modo día traduce. */
            <div className="h-[260px] w-full min-w-0 text-white">
              <ResponsiveConVistas width="100%" height="100%">
                <ComposedChart
                  data={series}
                  margin={{ top: 14, right: 12, bottom: 0, left: -18 }}
                >
                  <defs>
                    <linearGradient
                      id={`playerFill-${playerId}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#C8A96B" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#C8A96B" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid stroke={GRID_STROKE} vertical={false} />

                  {/* 06/12/2026 (expertos r2): en el móvil las 14 fechas giradas se pisaban; ahora rectas y recharts salta las que no caben (la fecha de cada partido, en el tooltip). */}
                  <XAxis
                    dataKey="name"
                    stroke={AXIS.stroke}
                    tick={{ ...AXIS.tick, fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                    minTickGap={10}
                    height={24}
                  />

                  <YAxis
                    domain={[0, 10]}
                    ticks={[0, 2, 4, 6, 8, 10]}
                    stroke={AXIS.stroke}
                    tick={AXIS.tick}
                    tickLine={false}
                    axisLine={false}
                  />

                  {summary.avg > 0 && (
                    <ReferenceLine
                      y={summary.avg}
                      stroke="currentColor"
                      strokeOpacity={0.55}
                      strokeDasharray="4 4"
                      label={{
                        value: `media ${formatRating(summary.avg)}`,
                        position: "insideTopLeft",
                        fill: "currentColor",
                        fillOpacity: 0.75,
                        fontSize: 10,
                      }}
                    />
                  )}

                  <Tooltip
                    cursor={{ stroke: "currentColor", strokeOpacity: 0.2 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;

                      const point = payload[0].payload as (typeof series)[number];

                      return (
                        <ChartTooltip
                          title={`${point.label} · ${point.name}`}
                          rows={[
                            {
                              label: "Nota",
                              value: formatRating(point.rating),
                              color: ratingColor(point.rating),
                            },
                            ...(point.minutes > 0 ? [{ label: "Minutos", value: `${point.minutes}′` }] : []),
                            ...(point.result
                              ? [{ label: "Resultado", value: point.result }]
                              : []),
                          ]}
                        />
                      );
                    }}
                  />

                  <Area
                    type="monotone"
                    dataKey="rating"
                    stroke="none"
                    fill={`url(#playerFill-${playerId})`}
                  />

                  <Line
                    type="monotone"
                    dataKey="rating"
                    stroke="#C8A96B"
                    strokeWidth={2.5}
                    /* El tamaño del punto dice cuánto jugó; el mejor y el peor, con su nota. */
                    dot={(props: { cx?: number; cy?: number; index?: number }) => {
                      const { cx, cy, index = 0 } = props;
                      if (cx == null || cy == null) return <g key={`p-${index}`} />;
                      const min = series[index]?.minutes ?? 0;
                      const poco = min > 0 && min < POCOS_MINUTOS;
                      const marca = index === iMejor ? "mejor" : index === iPeor ? "peor" : null;
                      return (
                        <g key={`p-${index}`}>
                          {poco ? (
                            <circle cx={cx} cy={cy} r={2.6} fill="none" stroke="#C8A96B" strokeWidth={1.5} />
                          ) : (
                            <circle cx={cx} cy={cy} r={min >= 60 || min === 0 ? 4 : 3.2} fill="#C8A96B" />
                          )}
                          {marca && (
                            <text x={cx} y={marca === "mejor" ? cy - 9 : cy + 15} textAnchor="middle" fontSize={10} fontWeight={700} fill="currentColor" fillOpacity={0.8}>
                              {`${marca} ${formatRating(series[index].rating)}`}
                            </text>
                          )}
                        </g>
                      );
                    }}
                    activeDot={{ r: 5.5 }}
                  />
                </ComposedChart>
              </ResponsiveConVistas>
            </div>
          )}
          {series.length > 0 && (
            <p className="mt-2 text-[11px] text-white/50">
              Punto grande: 60′ o más; pequeño y hueco: menos de {POCOS_MINUTOS}′ (una nota de pocos minutos no pesa igual).
            </p>
          )}
        </Panel>

        <div className="min-w-0 space-y-4">
          {radar.length > 0 && (
            <Panel
              title="Perfil por áreas"
              subtitle={`Media de las notas por área, sólo las puntuadas en ${PARTIDOS_POR_AREA} partidos o más`}
              lectura={
                radarOrdenado.length >= 2 ? (
                  <Lectura>
                    Arriba, {radarOrdenado[0].area} ({coma(radarOrdenado[0].value)} en {partidos(radarOrdenado[0].n)}); abajo,{" "}
                    {radarOrdenado[radarOrdenado.length - 1].area} ({coma(radarOrdenado[radarOrdenado.length - 1].value)} en{" "}
                    {partidos(radarOrdenado[radarOrdenado.length - 1].n)}).
                  </Lectura>
                ) : undefined
              }
              icon={Star}
              bodyClassName="p-3 sm:p-4"
            >
              {radar.length < AREAS_PARA_RADAR ? (
                /* Con una o dos áreas puntuadas, un radar no dibuja nada: lista. */
                <ul className="space-y-2">
                  {radarOrdenado.map((item) => (
                    <li key={item.area} className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 text-white/80 [overflow-wrap:anywhere]">
                        {item.area}{" "}
                        <span className="text-[11px] text-white/45">· nota en {partidos(item.n)}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums" style={{ color: ratingColor(item.value) }}>
                        {coma(item.value)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="h-[220px] w-full min-w-0 text-white">
                  <ResponsiveConVistas width="100%" height="100%">
                    <RadarChart data={radar} outerRadius="72%">
                      <PolarGrid stroke="currentColor" strokeOpacity={0.18} />

                      <PolarAngleAxis
                        dataKey="area"
                        tick={{ fill: "currentColor", fillOpacity: 0.7, fontSize: 11 }}
                      />

                      <PolarRadiusAxis
                        domain={[0, 10]}
                        tick={false}
                        axisLine={false}
                      />

                      <Radar
                        dataKey="value"
                        stroke="#C8A96B"
                        fill="#C8A96B"
                        fillOpacity={0.35}
                      />

                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;

                          const point = payload[0].payload as (typeof radar)[number];

                          return (
                            <ChartTooltip
                              title={point.area}
                              rows={[
                                {
                                  label: "Media",
                                  value: formatRating(point.value),
                                  color: ratingColor(point.value),
                                },
                                { label: "Partidos con nota", value: point.n },
                              ]}
                            />
                          );
                        }}
                      />
                    </RadarChart>
                  </ResponsiveConVistas>
                </div>
              )}
            </Panel>
          )}

          <Panel title="Aportación" icon={Timer}>
            <dl className="grid min-w-0 grid-cols-2 gap-3 text-sm">
              <Metric label="Goles" value={summary.goals} />
              <Metric label="Asistencias" value={summary.assists} />
              <Metric label="Titularidades" value={summary.starts} />
              {ventana && ventana.delta !== null && (
                <Metric
                  label={`Progresión: ${ventana.n} últimos vs ${ventana.nAnteriores} anteriores`}
                  value={<TrendPill value={Math.round(ventana.delta * 10) / 10} />}
                />
              )}
              <Metric label="Amarillas" value={summary.yellow} />
              <Metric label="Rojas" value={summary.red} />
            </dl>
          </Panel>
        </div>
      </div>

      {/* PARTIDOS */}

      <Panel
        title="Partido a partido"
        subtitle={`${entries.length} registros`}
        icon={Clock}
        bodyClassName="p-0"
      >
        <ul className="min-w-0 divide-y divide-white/5">
          {[...entries].reverse().map((item) => {
            const outcome = matchOutcome(item.match);
            /* Sólo las áreas con perfil (3 partidos o más): una nota suelta no se rotula como área. */
            const areas = AREA_KEYS.filter((key) => (item.entry.areas?.[key] ?? 0) > 0 && areasConPerfil.has(AREA_LABELS[key]));

            return (
              <li key={item.match.id} className="min-w-0 px-4 py-3 sm:px-5">
                {/* 05/12/2026 («textos cortados»): en el móvil el rival se cortaba («@ Rayo Majadaho…») por los distintivos en la misma línea; ahora van debajo y el nombre, entero. */}
                <div className="flex min-w-0 items-start gap-3">
                  <RatingBadge value={item.entry.rating} />

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white [overflow-wrap:anywhere]">
                        {matchLabel(item.match)}
                      </p>

                      <p className="text-[11px] text-white/45">
                        {formatMatchDate(item.match)} · {item.match.competition}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                      {outcome && (
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${OUTCOME_TONE[outcome]}`}
                        >
                          {OUTCOME_SHORT[outcome]} {item.match.result}
                        </span>
                      )}

                      {item.entry.minutes > 0 && (
                        <span className="shrink-0 text-[11px] tabular-nums text-white/55">
                          {item.entry.minutes}′
                        </span>
                      )}

                      {item.entry.starter && (
                        <span className="shrink-0 rounded-full border border-[#C8A96B]/30 bg-[#C8A96B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#C8A96B]">
                          Titular
                        </span>
                      )}

                      {(item.entry.goals > 0 || item.entry.assists > 0) && (
                        <span className="shrink-0 text-[11px] tabular-nums text-white/55">
                          {item.entry.goals}G · {item.entry.assists}A
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* ÁREAS DEL PARTIDO: con su rótulo, para que «Mental 9,5» no se lea como otra cosa. */}

                {areas.length > 0 && (
                  <p className="mt-2 text-[11px] text-white/55">
                    <span className="font-semibold text-white/65">Notas por área: </span>
                    {areas.map((key, i) => (
                      <span key={key} className="tabular-nums">
                        {i > 0 ? " · " : ""}
                        {AREA_LABELS[key]} {formatRating(item.entry.areas?.[key] ?? 0)}
                      </span>
                    ))}
                  </p>
                )}

                {item.entry.note.trim() && (
                  <p className="mt-2 flex min-w-0 gap-2 rounded-xl border border-white/10 bg-[#0B0F14] px-3 py-2 text-xs leading-relaxed text-white/60">
                    <MessageSquareText
                      size={13}
                      className="mt-0.5 shrink-0 text-[#C8A96B]"
                    />

                    <span className="min-w-0 whitespace-pre-line">
                      {item.entry.note}
                    </span>
                  </p>
                )}

                {/* Al análisis de ese partido (Post del partido de Data, por fecha y rival) y al rival. */}
                {item.match.opponent && (
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold">
                    {item.match.date && (
                      <Link
                        href={urlPostDelPartido(item.match.date, item.match.opponent)}
                        className="inline-flex items-center gap-0.5 text-[#C8A96B] underline-offset-2 hover:underline"
                      >
                        Análisis del partido <ArrowUpRight size={12} />
                      </Link>
                    )}
                    <Link
                      href={`/rivals?equipo=${encodeURIComponent(item.match.opponent)}`}
                      className="inline-flex items-center gap-0.5 text-[#C8A96B] underline-offset-2 hover:underline [overflow-wrap:anywhere]"
                    >
                      Ficha de {item.match.opponent} <ArrowUpRight size={12} />
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

function Metric({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-[#0B0F14] px-3 py-2">
      <dt className="text-[10px] uppercase leading-snug tracking-[0.16em] text-white/30 [overflow-wrap:anywhere]">
        {label}
      </dt>

      <dd className="mt-0.5 text-base font-semibold tabular-nums text-white [overflow-wrap:anywhere]">
        {value}
      </dd>
    </div>
  );
}

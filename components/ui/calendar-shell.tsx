"use client";

import { ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useAntetitulo } from "@/components/ui/Migas";
import {
  CalendarMonth,
  MONTHS,
  SEASON_LABEL,
  WEEK,
  WEEK_SHORT,
  buildCalendar,
  dateKey,
  isOutOfSeason,
} from "@/lib/calendar";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/components/ui/kit";

/*
| «HOY» FUERA DEL RENDER (11/11/2026). La página se genera en el servidor (y
| al compilar), con su reloj; el navegador hidrata con el suyo. Si «hoy», el
| mes y el día resaltado salen de `new Date()` en el render, el HTML no casa
| y React tira el error #418 (lo vio la revisión de /calendar_general). Ahora
| «hoy» llega de un reloj externo: en el servidor es "" y la rejilla sale como
| esqueleto; el navegador pinta el mes ya con su fecha y la cambia a medianoche.
*/
const cadaMinuto = (aviso: () => void) => {
  const reloj = window.setInterval(aviso, 60_000);

  return () => window.clearInterval(reloj);
};

const hoyDelAparato = () => dateKey(new Date());

/** "YYYY-MM-DD" de hoy en el navegador; "" en el servidor y durante la hidratación. */
export function useHoyClave() {
  return useSyncExternalStore(cadaMinuto, hoyDelAparato, () => "");
}

export type CalendarDayContext = {
  date: Date;
  /** Clave local "YYYY-MM-DD" del día. */
  key: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  outOfSeason: boolean;
};

export type CalendarDayCell = {
  /** Marca el día como "con actividad": más alto, clicable y resaltado. */
  hasContent?: boolean;
  /** Clase de fondo cuando hay actividad (por defecto bg-[#141B24]). */
  accentClass?: string;
  onClick?: () => void;
  /** Píldoras junto al número del día. */
  badges?: ReactNode;
  /** Cuerpo scrollable de la celda. */
  children?: ReactNode;
  /**
   * La celda crece con su contenido en vez de recortarlo con su propio
   * desplazamiento (07/11/2026): para páginas que ya limitan lo que pintan
   * por día y añaden «+N más», como el calendario de seguimiento.
   */
  crece?: boolean;
};

export type CalendarLegendItem = {
  label: string;
  /** Clase de color del punto, p. ej. "bg-sky-400". */
  color: string;
};

type CalendarShellProps = {
  eyebrow: string;
  title: string;
  /** Una línea bajo el titular, con su base (16/11/2026). */
  subtitle?: string;
  months: CalendarMonth[];
  monthIndex: number;
  onMonthChange: (index: number) => void;
  /** Resumen del mes (usa CalendarStat). */
  stats?: ReactNode;
  /** Columnas del resumen en pantalla ancha: 4 por defecto, 5 si hay cinco tarjetas (que no caiga una sola abajo). */
  statsColumnas?: 3 | 4 | 5;
  /** Una franja sobre el calendario (p. ej. el próximo partido), antes del resumen del mes. */
  franja?: ReactNode;
  legend?: CalendarLegendItem[];
  /** Rótulo opcional delante de la leyenda (su base) y una nota detrás (28/11/2026). */
  legendTitle?: ReactNode;
  legendNote?: ReactNode;
  /** 17/12/2026 (estilo visual común): «Cómo se lee» del mes en un ⓘ junto a la clave. Opcional. */
  legendInfo?: ReactNode;
  /** 17/12/2026 (estilo visual común): una fila bajo el titular (pastillas de estado, base corta). Opcional. */
  titleExtra?: ReactNode;
  /** Acciones extra a la derecha de la cabecera del mes. */
  toolbar?: ReactNode;
  loading?: boolean;
  /** Desactiva las flechas de mes (por ejemplo con un modal abierto). */
  keyboardEnabled?: boolean;
  renderDay: (ctx: CalendarDayContext) => CalendarDayCell;
  /** Modales y overlays de la página. */
  children?: ReactNode;
};

export function CalendarStat({
  label,
  value,
  hint,
  className = "",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  /** Clases extra (p. ej. ocupar dos columnas); 27/11/2026, aditivo. */
  className?: string;
}) {
  return (
    <div className={`min-w-0 rounded-2xl border border-white/10 bg-[#11161D] px-3 py-2 sm:px-4 sm:py-3 ${className}`}>
      <p className="text-[11px] uppercase tracking-[0.16em] text-white/55">
        {label}
      </p>

      <div className="mt-0.5 text-lg font-semibold text-white sm:mt-1 sm:text-xl">{value}</div>

      {hint && <p className="text-[11px] leading-snug text-white/55">{hint}</p>}
    </div>
  );
}

export function CalendarShell({
  eyebrow,
  title,
  subtitle,
  months,
  monthIndex,
  onMonthChange,
  stats,
  statsColumnas = 4,
  franja,
  legend,
  legendTitle,
  legendNote,
  legendInfo,
  titleExtra,
  toolbar,
  loading = false,
  keyboardEnabled = true,
  renderDay,
  children,
  abreEnLaSemana = false,
  mesPlegado,
}: CalendarShellProps & {
  /** 27/11/2026: en el móvil, la lista del mes en curso empieza en el lunes de esta semana; los días de antes, plegados. Sólo quien lo pide (Calendario de seguimiento). */
  abreEnLaSemana?: boolean;
  /**
   * 06/12/2026 (marketing): el mes entero empieza plegado tras un botón con
   * este rótulo («Ver el mes entero…»). Sólo quien lo pasa (Calendario de
   * seguimiento, que ya enseña la agenda arriba); el resto no cambia.
   */
  mesPlegado?: string;
}) {
  const [rejilla, setRejilla] = useState(false);
  const [mesAbierto, setMesAbierto] = useState(false);
  const plegado = Boolean(mesPlegado) && !mesAbierto;
  const active = months[monthIndex] ?? months[0];
  const calendar = buildCalendar(active.month, active.year);

  const hoyClave = useHoyClave();
  /* 01/12/2026: el antetítulo es la sección del menú de la ruta; `eyebrow` sólo si no está en el menú. */
  const antetitulo = useAntetitulo(eyebrow);
  /* Hasta que el navegador sabe qué día es, nada que dependa de la fecha: ni el mes ni la rejilla. */
  const listo = hoyClave !== "";
  const cargando = loading || !listo;
  const [hoyAnio, hoyMes] = hoyClave.split("-").map(Number);
  const todayIndex = listo
    ? months.findIndex((m) => m.month === hoyMes - 1 && m.year === hoyAnio)
    : -1;
  const canGoToday = todayIndex !== -1 && todayIndex !== monthIndex;

  // Navegación de mes con el teclado (ignorada mientras se escribe).
  useEffect(() => {
    if (!keyboardEnabled) return;

    const handle = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;

      if (
        target &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }

      if (e.key === "ArrowLeft" && monthIndex > 0) {
        onMonthChange(monthIndex - 1);
      }

      if (e.key === "ArrowRight" && monthIndex < months.length - 1) {
        onMonthChange(monthIndex + 1);
      }
    };

    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [keyboardEnabled, monthIndex, months.length, onMonthChange]);

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="w-full min-w-0">
          <Topbar />

          <div className="px-4 md:px-8 py-6 md:py-8">
            <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">
              {antetitulo}
            </p>

            <div className="mt-4 flex flex-col md:flex-row md:items-center gap-4 md:gap-5">
              <div className="min-w-0">
                <h1 className="text-2xl md:text-4xl font-semibold">{title}</h1>
                {/* La base del titular en su propia línea (16/11/2026): el H1 se queda corto. */}
                {subtitle ? <p className="mt-1.5 text-sm text-white/60 md:text-base">{subtitle}</p> : null}
                {titleExtra ? <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-sm text-white/60">{titleExtra}</div> : null}
              </div>

              <div className="hidden md:block h-px flex-1 bg-gradient-to-r from-[#C8A96B]/30 via-white/10 to-transparent" />
            </div>

            {franja ? <div className="mt-5">{franja}</div> : null}

            {/* Las cifras del mes, cuando el navegador ya sabe qué mes es (dicen su nombre). */}
            {stats && listo && (
              <div
                /* 30/10/2026: en el móvil, 2 por fila y la última impar a lo
                   ancho, con tarjetas bajas: el calendario aparece antes. */
                className={`mt-5 grid grid-cols-2 gap-2 md:gap-3 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1 ${
                  statsColumnas === 5 ? "lg:grid-cols-5" : statsColumnas === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"
                }`}
              >
                {stats}
              </div>
            )}

            {mesPlegado && (
              <button
                type="button"
                onClick={() => setMesAbierto((v) => !v)}
                aria-expanded={mesAbierto}
                className="mt-5 flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#11161D] px-4 py-3 text-left text-sm font-semibold text-white transition hover:border-[#C8A96B]"
              >
                <span className="min-w-0">
                  {mesAbierto ? "Plegar el mes" : mesPlegado}
                  {listo ? ` · ${MONTHS[active.month]} ${active.year}` : ""}
                </span>
                <ChevronRight size={18} aria-hidden className={cn("shrink-0 text-[color:var(--rmcf-gold-ink,#C8A96B)] transition-transform", mesAbierto && "rotate-90")} />
              </button>
            )}

            <div className={cn("mt-6 md:mt-8 rounded-[20px] md:rounded-[30px] border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-4 md:p-8", mesPlegado && "mt-3 md:mt-3", plegado && "hidden")}>
              {/* Cabecera del mes */}
              <div className="mb-6 flex items-center justify-between gap-3 md:mb-8">
                <button
                  type="button"
                  aria-label="Mes anterior"
                  disabled={!listo || monthIndex === 0}
                  onClick={() => onMonthChange(monthIndex - 1)}
                  className="rounded-xl border border-white/10 bg-[#11161D] p-2 transition hover:border-[#C8A96B] disabled:opacity-30 md:p-3"
                >
                  <ChevronLeft />
                </button>

                <div className="min-w-0 text-center">
                  <h2 className="truncate text-xl font-semibold md:text-3xl">
                    {listo ? `${MONTHS[active.month]} ${active.year}` : " "}
                  </h2>

                  <p className="mt-1 text-xs text-white/50 md:text-base">
                    {SEASON_LABEL}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {toolbar && <div className="hidden md:block">{toolbar}</div>}

                  {/* «Hoy» sólo cuando se mira otro mes (30/10/2026): en el
                      mes actual era un botón apagado que no decía nada. */}
                  {canGoToday && (
                    <button
                      type="button"
                      onClick={() => onMonthChange(todayIndex)}
                      title="Ir al mes actual"
                      className="hidden items-center gap-2 rounded-xl border border-white/10 bg-[#11161D] px-3 py-2 text-sm transition hover:border-[#C8A96B] sm:flex"
                    >
                      <CalendarDays size={16} className="text-[#C8A96B]" />
                      Hoy
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Mes siguiente"
                    disabled={!listo || monthIndex === months.length - 1}
                    onClick={() => onMonthChange(monthIndex + 1)}
                    className="rounded-xl border border-white/10 bg-[#11161D] p-2 transition hover:border-[#C8A96B] disabled:opacity-30 md:p-3"
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>

              {/* En el móvil, los filtros en su propia fila (19/10/2026): en la
                  del mes no caben, y con `hidden` no se podía filtrar. */}
              {toolbar && <div className="-mt-3 mb-5 md:hidden [&_select]:w-full [&_select]:max-w-none">{toolbar}</div>}

              {/* La clave de colores ARRIBA del mes (16/11/2026, jueces): al pie, en el
                  móvil, quedaba tras 30 días de lista. */}
              {listo && ((legend && legend.length > 0) || legendInfo) && (
                <div className="-mt-2 mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/10 pb-4">
                  {legendTitle && <span className="text-[11px] font-semibold uppercase tracking-wide text-white/55">{legendTitle}</span>}
                  {(legend ?? []).map((item) => (
                    <div key={item.label} className="flex items-center gap-2">
                      <span
                        className={cn("h-2.5 w-2.5 rounded-full", item.color)}
                      />
                      <span className="text-xs text-white/60">{item.label}</span>
                    </div>
                  ))}
                  {legendNote && <span className="min-w-0 text-xs text-white/55">{legendNote}</span>}
                  {legendInfo && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-white/60">
                      Cómo se lee
                      <InfoTip etiqueta="Cómo se lee el calendario">{legendInfo}</InfoTip>
                    </span>
                  )}
                </div>
              )}

              {/* En el móvil la rejilla de 7 columnas no cabe y se pierde el fin de
                  semana (los partidos): se enseña una lista de los días con algo,
                  y la rejilla queda a un toque por si hay que abrir un día vacío. */}
              <MobileDayList
                date={active}
                loading={cargando}
                hoyClave={hoyClave}
                renderDay={renderDay}
                rejilla={rejilla}
                onToggle={() => setRejilla((v) => !v)}
                abreEnLaSemana={abreEnLaSemana}
              />

              <p
                className={cn(
                  "mb-2 text-center text-[11px] text-white/55 md:hidden",
                  !rejilla && "hidden"
                )}
              >
                Desliza hacia los lados para ver la semana entera
              </p>

              <div className={cn("overflow-x-auto", !rejilla && "hidden sm:block")}>
                <div className="min-w-[700px] md:min-w-[1100px]">
                  {/* Cabecera días */}
                  <div className="mb-2 grid grid-cols-7 gap-1 md:gap-2">
                    {WEEK.map((day, i) => (
                      <div
                        key={day}
                        className="rounded-lg border border-white/10 bg-[#11161D] py-2 text-center md:rounded-xl md:py-4"
                      >
                        <span className="text-sm font-semibold text-[#C8A96B]">
                          <span className="md:hidden">{WEEK_SHORT[i]}</span>
                          <span className="hidden md:inline">{day}</span>
                        </span>
                      </div>
                    ))}
                  </div>

                  {cargando ? (
                    /* Sin fecha aún, cinco filas fijas: el mes del servidor puede tener otro número de semanas. */
                    <CalendarSkeleton weeks={listo ? calendar.length : 5} />
                  ) : (
                    <div className="space-y-1 md:space-y-2">
                      {calendar.map((week, weekIndex) => (
                        <div
                          key={weekIndex}
                          className="grid grid-cols-7 gap-1 md:gap-2"
                        >
                          {week.map((date) => (
                            <DayCell
                              key={date.getTime()}
                              date={date}
                              activeMonth={active.month}
                              hoyClave={hoyClave}
                              renderDay={renderDay}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

            </div>
          </div>

          {children}
        </section>
      </div>
    </main>
  );
}

/** Sólo en móvil (< 640 px): los días del mes que tienen algo, uno debajo de otro. */
function MobileDayList({
  date,
  loading,
  hoyClave,
  renderDay,
  rejilla,
  onToggle,
  abreEnLaSemana = false,
}: {
  date: CalendarMonth;
  loading: boolean;
  hoyClave: string;
  renderDay: (ctx: CalendarDayContext) => CalendarDayCell;
  rejilla: boolean;
  onToggle: () => void;
  abreEnLaSemana?: boolean;
}) {
  const diasDelMes = new Date(date.year, date.month + 1, 0).getDate();

  const filas = loading || rejilla
    ? []
    : Array.from({ length: diasDelMes }, (_, i) => new Date(date.year, date.month, i + 1))
        .map((d) => ({
          d,
          cell: renderDay({
            date: d,
            key: dateKey(d),
            isCurrentMonth: true,
            isToday: dateKey(d) === hoyClave,
            outOfSeason: isOutOfSeason(d),
          }),
        }))
        .filter(({ d, cell }) => cell.hasContent && !isOutOfSeason(d));

  /* El lunes de esta semana, si el mes que se ve es el de hoy: lo de antes va plegado. */
  const lunesClave = (() => {
    if (!abreEnLaSemana || !hoyClave) return "";
    const [a, m, dd] = hoyClave.split("-").map(Number);
    if (a !== date.year || m - 1 !== date.month) return "";
    const lunes = new Date(a, m - 1, dd);
    lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
    return dateKey(lunes);
  })();
  const anteriores = lunesClave ? filas.filter(({ d }) => dateKey(d) < lunesClave) : [];
  const desdeLunes = lunesClave ? filas.filter(({ d }) => dateKey(d) >= lunesClave) : filas;

  const pintaFila = ({ d, cell }: (typeof filas)[number]) => (
            <div
              key={d.getTime()}
              role={cell.onClick ? "button" : undefined}
              tabIndex={cell.onClick ? 0 : undefined}
              onClick={cell.onClick}
              onKeyDown={(e) => {
                /* 16/11/2026: un enlace dentro de la casilla se abre con su Intro, no abre el día. */
                if (e.target !== e.currentTarget) return;
                if (cell.onClick && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  cell.onClick();
                }
              }}
              className={cn(
                "flex gap-3 rounded-xl border border-white/10 p-3",
                cell.accentClass ?? "bg-[#141B24]",
                cell.onClick && "cursor-pointer"
              )}
            >
              <div className="w-11 shrink-0 text-center">
                <p className="text-[11px] uppercase text-[#C8A96B]">
                  {WEEK[(d.getDay() + 6) % 7].slice(0, 3)}
                </p>
                <p className={cn("text-xl font-semibold", dateKey(d) === hoyClave && "text-[#C8A96B]")}>
                  {d.getDate()}
                </p>
              </div>

              <div className="min-w-0 flex-1 space-y-1.5 [&_p]:!text-xs [&_span]:!text-xs">
                {cell.badges && <div className="flex flex-wrap items-center gap-1">{cell.badges}</div>}
                {cell.children}
              </div>
            </div>);

  return (
    <div className="sm:hidden">
      {loading && !rejilla && (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-white/5 bg-white/[0.03]" />
          ))}
        </div>
      )}

      {!loading && !rejilla && (
        <div className="space-y-2">
          {filas.length === 0 && (
            <p className="rounded-xl border border-white/10 bg-[#10151C] px-4 py-5 text-center text-sm text-white/60">
              Nada programado este mes.
            </p>
          )}

          {anteriores.length > 0 && (
            <details className="rounded-xl border border-white/10 bg-[#10151C] px-3 py-2">
              <summary className="cursor-pointer select-none text-sm font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]">
                Días anteriores de este mes ({anteriores.length})
              </summary>
              <div className="mt-2 space-y-2">{anteriores.map(pintaFila)}</div>
            </details>
          )}

          {desdeLunes.map(pintaFila)}
        </div>
      )}

      <button
        type="button"
        onClick={onToggle}
        className="mx-auto mb-3 mt-3 block rounded-xl border border-white/10 bg-[#11161D] px-4 py-2 text-sm transition hover:border-[#C8A96B]"
      >
        {rejilla ? "Ver la lista de días" : "Ver el mes en rejilla"}
      </button>
    </div>
  );
}

function DayCell({
  date,
  activeMonth,
  hoyClave,
  renderDay,
}: {
  date: Date;
  activeMonth: number;
  hoyClave: string;
  renderDay: (ctx: CalendarDayContext) => CalendarDayCell;
}) {
  const isCurrentMonth = date.getMonth() === activeMonth;
  const today = dateKey(date) === hoyClave;
  const outOfSeason = isOutOfSeason(date);

  const cell = renderDay({
    date,
    key: dateKey(date),
    isCurrentMonth,
    isToday: today,
    outOfSeason,
  });

  const interactive = Boolean(cell.onClick) && !outOfSeason;

  return (
    <div
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={interactive ? cell.onClick : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              /* 16/11/2026: un enlace dentro de la casilla se abre con su Intro, no abre el día. */
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                cell.onClick?.();
              }
            }
          : undefined
      }
      className={cn(
        "relative flex flex-col rounded-xl border p-2 transition-all duration-200 md:p-3",
        cell.hasContent
          ? "min-h-[120px] md:min-h-[160px]"
          : "min-h-[70px] md:min-h-[90px]",
        outOfSeason
          ? "border-white/5 bg-[#090C10] opacity-30"
          : cn(
              "border-white/10",
              cell.hasContent
                ? cell.accentClass ?? "bg-[#141B24]"
                : "bg-[#10151C]",
              interactive &&
                "cursor-pointer hover:-translate-y-0.5 hover:border-[#C8A96B]/40 focus:outline-none focus-visible:border-[#C8A96B]"
            ),
        /* Días del mes de al lado: más apagados, pero legibles (antes 60 % × 35 %). */
        !isCurrentMonth && !outOfSeason && "opacity-80"
      )}
    >
      <div className="mb-2 flex items-start justify-between gap-2 md:mb-3">
        <div
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold md:h-8 md:w-8 md:text-sm",
            today
              ? "bg-[#C8A96B] text-black"
              : isCurrentMonth
              ? "text-white"
              : "text-white/60"
          )}
        >
          {date.getDate()}
        </div>

        {/* 27/12/2026 (jueces): las pastillas no salen de su casilla; si no caben, saltan de línea. */}
        {cell.badges ? <div className="flex min-w-0 flex-1 justify-end">{cell.badges}</div> : null}
      </div>

      {cell.children && (
        <div
          className={cn(
            "space-y-1 md:space-y-2",
            !cell.crece && "max-h-[80px] overflow-y-auto pr-1 md:max-h-[120px]"
          )}
        >
          {cell.children}
        </div>
      )}

      {today && (
        <span className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-[#C8A96B]/50" />
      )}
    </div>
  );
}

function CalendarSkeleton({ weeks }: { weeks: number }) {
  return (
    <div className="space-y-1 md:space-y-2">
      {Array.from({ length: weeks }).map((_, weekIndex) => (
        <div key={weekIndex} className="grid grid-cols-7 gap-1 md:gap-2">
          {Array.from({ length: 7 }).map((_, dayIndex) => (
            <div
              key={dayIndex}
              className="min-h-[70px] animate-pulse rounded-xl border border-white/5 bg-white/[0.03] md:min-h-[90px]"
            />
          ))}
        </div>
      ))}
    </div>
  );
}

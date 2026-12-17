"use client";

import type { ComponentType, ReactNode } from "react";

import {
  formatRating,
  ratingColor,
  ratingColorAlpha,
} from "@/lib/ratings/compute";

import { ESTADO, InfoTip, Segmentos } from "@/components/ui/kit";

export const GOLD = "#C8A96B";

/* ------------------------------------------------------------------ */
/*  CONTENEDORES                                                       */
/* ------------------------------------------------------------------ */

/** «Rótulo · conclusión» → el rótulo (versalitas) y la frase. Sin « · », todo es rótulo. */
function partirTitulo(title?: string): { rotulo: string; frase: string } {
  const t = title ?? "";
  const i = t.indexOf(" · ");
  return i < 0 ? { rotulo: t, frase: "" } : { rotulo: t.slice(0, i), frase: t.slice(i + 3) };
}

export function Panel({
  title,
  subtitle,
  icon: Icon,
  action,
  className = "",
  bodyClassName = "p-4 sm:p-5",
  children,
  lectura,
  lecturaArriba = false,
}: {
  title?: string;
  subtitle?: string;
  icon?: ComponentType<{ size?: number; className?: string }>;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
  /*
  | La frase que dice lo que se ve. No la lleva todo panel: donde no hay «quién
  | manda» ni «hacia dónde va» —una tabla, una nube de puntos— una lectura
  | forzada sería ruido.
  */
  lectura?: ReactNode;
  /** 05/12/2026 (marketing): la lectura como titular encima del gráfico, no debajo. */
  lecturaArriba?: boolean;
}) {
  const partes = partirTitulo(title);
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11161D] ${className}`}
    >
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          {/* 17/12/2026 (estilo visual común): rótulo en versalitas mono oro y la conclusión
              (lo que va tras el primer « · » del título) como frase de una línea; el subtítulo
              —base, leyenda, cómo se lee— pasa al ⓘ. */}
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            {Icon && <Icon size={15} className="mt-0.5 shrink-0 text-[#C8A96B]" />}

            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B] [overflow-wrap:anywhere]">
                  {partes.rotulo}
                </h3>
                {subtitle && <InfoTip etiqueta={`Cómo se lee: ${partes.rotulo}`}>{subtitle}</InfoTip>}
              </div>

              {partes.frase && (
                <p className="mt-0.5 text-sm font-semibold leading-snug text-white [overflow-wrap:anywhere] sm:text-base">{partes.frase}</p>
              )}
            </div>
          </div>

          {action}
        </header>
      )}

      {lectura && lecturaArriba ? (
        <div className="border-b border-white/10 px-4 py-3 sm:px-5">{lectura}</div>
      ) : null}

      <div className={bodyClassName}>{children}</div>

      {lectura && !lecturaArriba ? (
        <div className="border-t border-white/10 px-4 py-3 sm:px-5">{lectura}</div>
      ) : null}
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  accent,
  etiqueta,
  pie,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  accent?: string;
  /** Chapa visible junto al rótulo: la base («7 PJ») o «tendencia». */
  etiqueta?: ReactNode;
  /** Debajo de todo: una minigráfica o accesos. */
  pie?: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-[#11161D] px-4 py-3.5">
      {/* 17/12/2026 (estilo visual común): cifra en Geist Mono y en tinta; el color, sólo en el punto. */}
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
          {accent && <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: accent }} />}
          <span className="truncate">{label}</span>
        </p>
        {etiqueta}
      </div>

      <p className="mt-1.5 truncate font-mono text-2xl font-bold tabular-nums tracking-tight text-white">
        {value}
      </p>

      {hint && (
        <p className="mt-0.5 text-[11px] leading-snug text-white/45">{hint}</p>
      )}

      {pie}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: ComponentType<{ size?: number; className?: string }>;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
      {Icon && <Icon size={26} className="text-white/20" />}

      <div>
        <p className="text-sm font-medium text-white/70">{title}</p>

        {description && (
          <p className="mx-auto mt-1 max-w-md text-xs text-white/35">
            {description}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  NOTAS                                                              */
/* ------------------------------------------------------------------ */

/** Píldora con la nota, coloreada por tramos. */
export function RatingBadge({
  value,
  size = "md",
}: {
  value: number;
  size?: "sm" | "md" | "lg";
}) {
  const dimensions =
    size === "lg"
      ? "h-11 min-w-[3rem] text-lg"
      : size === "sm"
        ? "h-6 min-w-[2rem] text-[11px]"
        : "h-8 min-w-[2.5rem] text-sm";

  return (
    <span
      /* 17/12/2026 (estilo visual común): la cifra en tinta y mono; el color del tramo, en el borde y el fondo. */
      className={`inline-flex items-center justify-center rounded-xl border px-2 font-mono font-semibold tabular-nums text-white ${dimensions}`}
      style={{
        borderColor: ratingColorAlpha(value, 33),
        backgroundColor: ratingColorAlpha(value, 10),
      }}
    >
      {formatRating(value)}
    </span>
  );
}

/** Barra 0-10 para comparar de un vistazo dentro de una tabla. */
export function RatingBar({ value }: { value: number }) {
  const color = ratingColor(value);

  return (
    <span className="flex h-1.5 w-full min-w-[52px] overflow-hidden rounded-full bg-white/[0.06]">
      <span
        className="h-full rounded-full transition-all duration-500"
        style={{
          width: `${Math.max(0, Math.min(100, value * 10))}%`,
          backgroundColor: color,
        }}
      />
    </span>
  );
}

/** Cambio de nota con decimales («▲ +0,4 sobre la media»), con la forma del Delta del kit: cifra en tinta, color en la flecha. */
export function DeltaNota({ valor, sufijo }: { valor: number; sufijo?: string }) {
  if (!Number.isFinite(valor)) return null;
  const r = Math.round(valor * 10) / 10;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-white/85">
      <span aria-hidden style={{ color: r > 0 ? ESTADO.bien : r < 0 ? ESTADO.alto : undefined }}>{r > 0 ? "▲" : r < 0 ? "▼" : "="}</span>
      {r > 0 ? "+" : r < 0 ? "−" : ""}
      {Math.abs(r).toFixed(1).replace(".", ",")}
      {sufijo ? <span className="font-sans font-normal text-white/55">{sufijo}</span> : null}
    </span>
  );
}

export function TrendPill({ value }: { value: number }) {
  if (!value) {
    /* 14/12/2026 (análisis): «=» solo, tan pequeño, se leía como dato ausente. */
    /* 14/12/2026 (2.ª vuelta, análisis): «= 0,0» se leía como «+0,0»: «=» en una chapa como las demás. */
    return (
      <span
        className="inline-flex items-center rounded-full border border-white/20 bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white/70"
        title="Sin cambio: sus 3 últimas notas, igual que las 3 anteriores"
        aria-label="Sin cambio"
      >
        =
      </span>
    );
  }

  const positive = value > 0;

  return (
    <span
      /* 17/12/2026 (estilo visual común): como el Delta del kit, la cifra en tinta y el color en la flecha. */
      className="inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white/85"
    >
      <span aria-hidden style={{ color: positive ? ESTADO.bien : ESTADO.alto }}>{positive ? "▲" : "▼"}</span>
      {Math.abs(value).toFixed(1).replace(".", ",")}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  CONTROLES                                                          */
/* ------------------------------------------------------------------ */

export function GoldButton({
  icon: Icon,
  onClick,
  disabled,
  type = "button",
  children,
}: {
  icon?: ComponentType<{ size?: number }>;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  children: ReactNode;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-black transition hover:bg-[#d8bc85] disabled:cursor-not-allowed disabled:opacity-40"
    >
      {Icon && <Icon size={14} />}
      {children}
    </button>
  );
}

export function GhostButton({
  icon: Icon,
  onClick,
  active,
  disabled,
  children,
}: {
  icon?: ComponentType<{ size?: number }>;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? "border-[#C8A96B]/50 bg-[#C8A96B]/10 text-[#C8A96B]"
          : "border-white/10 text-white/55 hover:border-white/25 hover:text-white"
      }`}
    >
      {Icon && <Icon size={14} />}
      {children}
    </button>
  );
}

/** 17/12/2026 (estilo visual común): el selector es el `Segmentos` del kit (misma API de siempre). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <Segmentos
      etiqueta="Elegir vista"
      pequeño
      valor={value}
      onCambia={onChange}
      opciones={options.map((o) => ({ k: o.key, t: o.label }))}
    />
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[11px] uppercase tracking-[0.18em] text-white/35">
        {label}
      </span>

      {children}

      {hint && (
        <span className="mt-1 block text-[11px] text-white/25">{hint}</span>
      )}
    </label>
  );
}

export const inputClass =
  "w-full min-w-0 rounded-xl border border-white/10 bg-[#0B0F14] px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#C8A96B]/60";

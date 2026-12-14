"use client";

/**
 * LA CABECERA DE LA SESIÓN (30/10/2026).
 *
 * El analista pidió que el flujo «elegir sesión → ver el resumen → revisar y
 * validar con su clip → ver la evolución» fuera evidente. Antes la pantalla
 * era un único scroll: el estado del análisis estaba a media página, el botón
 * «Analizar» junto a los objetivos y nada decía qué tocaba ahora. Aquí, de un
 * vistazo: qué día es, qué sesión fue (micro, MD, rival, de dónde sale el
 * vídeo), en qué punto está (cuatro pasos) y UN botón con el siguiente paso.
 *
 * Sólo pinta: el estado lo decide la página (./page.tsx, `pasoSiguiente`).
 */

import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

import { EnlacesDelRival } from "@/components/rivals/EnlacesDelRival";

const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C8A96B]";
const DIAS = ["L", "M", "X", "J", "V", "S", "D"];

export type EstadoPaso = "hecho" | "ahora" | "pendiente" | "error";

export type Paso = { nombre: string; estado: EstadoPaso; detalle?: string; onClick?: () => void };

export type Siguiente = { texto: string; detalle?: ReactNode; icono?: ComponentType<{ size?: number; className?: string }>; onClick?: () => void; disabled?: boolean; ocupado?: boolean };

const fechaLarga = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });

/* «Viernes, 30 de octubre» (30/10/2026): con `capitalize` en toda la cadena salía «30 De Octubre». Sólo la primera letra. */
const fechaTitulo = (f: string) => {
  const t = fechaLarga(f);

  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** La tira de la semana: un toque por día, semana anterior y siguiente, y el calendario para saltar lejos. */
export function SelectorDia({
  fecha,
  hoy,
  semana,
  onFecha,
  mueve,
  derecha,
  conObjetivos,
  pendientes,
}: {
  fecha: string;
  hoy: string;
  semana: string[];
  onFecha: (f: string) => void;
  mueve: (f: string, dias: number) => string;
  derecha?: ReactNode;
  /** Los días con objetivos o análisis: llevan un punto (30/10/2026), para no entrar a ciegas. */
  conObjetivos?: Set<string>;
  /** Entrenados y sin analizar (20/11/2026): llevan un aro naranja. */
  pendientes?: Set<string>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* En el móvil la tira se desliza, con un degradado que avisa de que sigue, y el día elegido se centra solo (30/10/2026). */}
      <div className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto scrollbar-none max-sm:[mask-image:linear-gradient(to_right,#000_88%,transparent)] max-sm:pr-6">
        <button type="button" onClick={() => onFecha(mueve(fecha, -7))} aria-label="Semana anterior" title="Semana anterior" className={`shrink-0 rounded-lg border border-white/12 p-2 text-white/60 hover:text-white ${FOCO}`}>
          <ChevronLeft size={14} />
        </button>
        {semana.map((d, i) => (
          <button
            key={d}
            type="button"
            onClick={() => onFecha(d)}
            aria-pressed={d === fecha}
            ref={
              d === fecha
                ? (b) => {
                    const tira = b?.parentElement;

                    if (b && tira && tira.scrollWidth > tira.clientWidth) tira.scrollLeft = b.offsetLeft - (tira.clientWidth - b.offsetWidth) / 2;
                  }
                : undefined
            }
            aria-label={`${fechaLarga(d)}${pendientes?.has(d) ? ", entrenado y sin analizar" : conObjetivos?.has(d) ? ", con objetivos" : ""}`}
            title={`${fechaLarga(d)}${pendientes?.has(d) ? " · entrenado y sin analizar" : conObjetivos?.has(d) ? " · con objetivos" : ""}`}
            className={`flex w-10 shrink-0 flex-col items-center rounded-lg py-1 text-xs leading-tight ${FOCO} ${d === fecha ? "bg-[#C8A96B] font-semibold text-black" : d === hoy ? "border border-[#C8A96B]/40 text-white/85" : "border border-white/12 text-white/60 hover:text-white"}`}
          >
            <span className="text-[10px] opacity-80">{DIAS[i]}</span>
            <span className="tabular-nums">{Number(d.slice(8))}</span>
            <span
              aria-hidden
              className={`mt-0.5 h-1.5 w-1.5 rounded-full ${pendientes?.has(d) ? (d === fecha ? "border border-black/70" : "border border-[#C8A96B]") : conObjetivos?.has(d) ? (d === fecha ? "bg-black/70" : "bg-[#C8A96B]") : "bg-transparent"}`}
            />
          </button>
        ))}
        <button type="button" onClick={() => onFecha(mueve(fecha, 7))} aria-label="Semana siguiente" title="Semana siguiente" className={`shrink-0 rounded-lg border border-white/12 p-2 text-white/60 hover:text-white ${FOCO}`}>
          <ChevronRight size={14} />
        </button>
      </div>
      <input type="date" value={fecha} onChange={(e) => e.target.value && onFecha(e.target.value)} aria-label="Día del entrenamiento" className={`rounded-lg border border-white/12 bg-white/[0.05] px-3 py-1.5 text-sm text-white ${FOCO}`} />
      {fecha !== hoy ? (
        <button type="button" onClick={() => onFecha(hoy)} className={`rounded-lg px-2 py-1 text-xs text-white/60 hover:text-white hover:underline ${FOCO}`}>
          Hoy
        </button>
      ) : null}
      {derecha ? <div className="ml-auto">{derecha}</div> : null}
    </div>
  );
}

export function CabeceraSesion({
  fecha,
  sesion,
  fuente,
  estado,
  pasos,
  siguiente,
  secundario,
  enlaces,
  rival,
  children,
}: {
  fecha: string;
  /** 14/12/2026 (jueces de marketing): el rival de la semana, para su plan y su ABP con él ya elegido. */
  rival?: string;
  /** «Micro 12 · MD-3 · Rival», si el registro tiene el día. */
  sesion?: string;
  /** «Cámara táctica · 82 min · analizado el 28/10 18:40». */
  fuente?: string;
  /** Sin estado (día vacío) no sale el chip: el estado vacío ya lo dice una vez. */
  estado: { texto: string; tono: "neutro" | "oro" | "aviso" | "bien" } | null;
  pasos: Paso[];
  siguiente: Siguiente | null;
  secundario?: ReactNode;
  /** Ir al microciclo y a los equipos del día con la fecha ya elegida (20/11/2026). */
  enlaces?: { href: string; texto: string }[];
  /** El progreso del análisis o lo que haya que avisar. */
  children?: ReactNode;
}) {
  const tono = {
    neutro: "bg-white/[0.06] text-white/75",
    oro: "bg-[#C8A96B]/15 text-[#C8A96B]",
    aviso: "bg-amber-400/15 text-amber-300",
    bien: "bg-emerald-400/15 text-emerald-300",
  }[estado?.tono ?? "neutro"];
  const Icono = siguiente?.ocupado ? Loader2 : siguiente?.icono;

  return (
    <section aria-labelledby="cabecera-sesion" className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="cabecera-sesion" className="text-xl font-semibold leading-tight text-white sm:text-2xl">
              {fechaTitulo(fecha)}
            </h2>
            {estado ? <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tono}`}>{estado.texto}</span> : null}
          </div>
          {sesion ? <p className="text-sm text-white/70">{sesion}</p> : null}
          {fuente ? <p className="text-xs text-white/50">{fuente}</p> : null}
          {enlaces?.length ? (
            <p className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-xs">
              {enlaces.map((e) => (
                <Link key={e.href} href={e.href} className={`rounded font-semibold text-[#C8A96B] underline-offset-2 hover:underline ${FOCO}`}>
                  {e.texto} →
                </Link>
              ))}
            </p>
          ) : null}
          {/* 14/12/2026 (2.ª vuelta, marketing): también sus goles en vídeo. */}
          {rival ? <EnlacesDelRival className="pt-1" rival={rival} fecha={fecha} solo={["Plan de partido", "Su balón parado", "Sus goles en vídeo"]} conNombre /> : null}
        </div>

        {siguiente ? (
          <div className="flex min-w-0 shrink-0 flex-col gap-1.5 lg:items-end">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Siguiente paso</p>
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              {secundario}
              {siguiente.onClick ? (
                <button
                  type="button"
                  onClick={siguiente.onClick}
                  disabled={siguiente.disabled || siguiente.ocupado}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#C8A96B] bg-[#C8A96B] px-4 text-sm font-semibold text-black transition hover:bg-[#d8bc82] disabled:cursor-not-allowed disabled:opacity-50 ${FOCO}`}
                >
                  {Icono ? <Icono size={16} className={siguiente.ocupado ? "animate-spin" : ""} /> : null}
                  {siguiente.texto}
                </button>
              ) : (
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-white/85">
                  {Icono ? <Icono size={16} className={`text-[#C8A96B] ${siguiente.ocupado ? "animate-spin" : ""}`} /> : null}
                  {siguiente.texto}
                </p>
              )}
            </div>
            {siguiente.detalle ? <p className="max-w-sm text-xs text-white/55 lg:text-right">{siguiente.detalle}</p> : null}
          </div>
        ) : null}
      </div>

      {/* Los cuatro pasos: lo hecho, lo de ahora y lo que falta, con su cuenta. */}
      {/* Sin pasos (día vacío, 30/10/2026) no se pinta la rejilla de «Sin objetivos / Sin pedir». */}
      {pasos.length ? (
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="En qué punto está la sesión">
        {pasos.map((p, i) => {
          const contenido = (
            <>
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                  p.estado === "hecho" ? "bg-[#C8A96B] text-black" : p.estado === "ahora" ? "bg-[#C8A96B]/15 text-[#C8A96B]" : p.estado === "error" ? "bg-amber-400/20 text-amber-300" : "bg-white/[0.06] text-white/50"
                }`}
                aria-hidden
              >
                {p.estado === "hecho" ? <Check size={13} /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className={`block text-xs font-semibold ${p.estado === "pendiente" ? "text-white/55" : "text-white/90"}`}>{p.nombre}</span>
                {p.detalle ? <span className="block truncate text-[11px] text-white/50">{p.detalle}</span> : null}
              </span>
            </>
          );
          /* 20/11/2026 (jueces): el paso de ahora resaltado; los hechos, apagados para que no compitan. */
          const clase = `flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left ${p.estado === "ahora" ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.10] ring-1 ring-[#C8A96B]/30" : p.estado === "hecho" ? "border-white/[0.06] opacity-60" : "border-white/[0.08]"}`;

          return (
            <li key={p.nombre} className="min-w-0" aria-current={p.estado === "ahora" ? "step" : undefined}>
              {p.onClick ? (
                <button type="button" onClick={p.onClick} className={`${clase} w-full transition hover:bg-white/[0.04] ${FOCO}`}>
                  {contenido}
                </button>
              ) : (
                <div className={clase}>{contenido}</div>
              )}
            </li>
          );
        })}
      </ol>
      ) : null}

      {children}
    </section>
  );
}

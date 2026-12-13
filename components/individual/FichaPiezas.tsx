"use client";

/*
|--------------------------------------------------------------------------
| PIEZAS DE LA FICHA DEL JUGADOR (05/12/2026, revisión con los expertos)
|--------------------------------------------------------------------------
|
| Los tres jueces (fútbol, análisis, comunicación) pidieron que cada pestaña
| abra con algo visual y con su conclusión, sin huecos ni avisos repetidos:
|
| - `DeUnVistazo`: arriba del Perfil, nota del cuerpo técnico (con su línea de
|   los últimos partidos), minutos, último partido y seguimiento, cada uno con
|   su base y su fuente, y a un toque de su pestaña.
| - `ResumenSeguimiento`: arriba de Seguimiento, sesiones por mes repartidas
|   por objetivo (ofensivo, defensivo, mental) y lo más trabajado.
| - `ClipsOptaJugador`: en Vídeos, sus partidos con vídeo de Opta (los clips
|   «de los nuestros» que ya se cortan solos), con el vídeo completo a un toque.
| - `borradorInforme`: el informe que se propone con lo que ya hay en la
|   ficha, para no empezar en blanco.
|
| Lo que no tiene dato no se nombra.
*/

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Film, Mail, MessageCircle, Play } from "lucide-react";

import type { RatedEntry } from "@/lib/ratings/compute";
import { ventanaUltimos } from "@/lib/ratings/ventana";
import { enApp, minutoClip, normalizaClipsCastilla, type ClipPropio, type DocClipsCastilla, type JugadorClipsPropios, type PartidoClipsPropios } from "@/lib/opta-clips-castilla";
import { normalizePlayerName } from "@/lib/playerImages";
import { enlaceWhatsapp } from "@/lib/correo/whatsapp";

export type Sesion = { FECHA: string; OBJETIVO_OFENSIVO: string; OBJETIVO_DEFENSIVO: string; OBJETIVO_MENTAL: string; MODALIDAD?: string; QUIEN?: string; FEEDBACK?: string; ESTRATEGIA?: string };

const coma = (n: number, d = 1) => n.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «dd/mm/aaaa» o «aaaa-mm-dd» → «aaaa-mm-dd». */
export function isoDe(fecha: string) {
  const t = String(fecha ?? "").trim();
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (a) return `${a[1]}-${a[2]}-${a[3]}`;
  const b = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  return b ? `${b[3]}-${b[2].padStart(2, "0")}-${b[1].padStart(2, "0")}` : "";
}

const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 86_400_000);
const fechaCorta = (iso: string) => (iso ? `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1] ?? ""}` : "");
const colorNota = (v: number) => (v >= 7 ? "#16A34A" : v >= 5.5 ? "#2563EB" : "#DC2626");

/* ------------------------------------------------------------------ */
/*  DE UN VISTAZO (Perfil)                                             */
/* ------------------------------------------------------------------ */

/**
 * `diasSesion`: los días desde su último seguimiento, ya contados por la ficha
 * (06/12/2026, expertos r2: la foto decía «hace 9 días» y esta tarjeta 8). Si
 * llega, manda; si no, se cuenta aquí con `hoy`.
 */
export function DeUnVistazo({ entradas, sesiones, hoy, alTab, mejora, diasSesion }: { entradas: RatedEntry[]; sesiones: Sesion[]; hoy: string; alTab: (t: "valoraciones" | "seguimiento" | "mejora" | "opta") => void; mejora?: MejoraParaInforme | null; diasSesion?: number | null }) {
  const conNota = entradas.filter((e) => e.entry.rating > 0);
  const media = conNota.length ? conNota.reduce((s, e) => s + e.entry.rating, 0) / conNota.length : null;
  /* La misma ventana que Valoraciones e Informe: los 3 últimos frente a TODOS los anteriores (06/12/2026, expertos r2). */
  const ventana = ventanaUltimos(conNota.filter((e) => !e.entry.unrated).map((e) => e.entry.rating));
  const minutos = entradas.reduce((s, e) => s + (e.entry.minutes || 0), 0);
  const titular = entradas.filter((e) => e.entry.starter).length;
  const ultimo = entradas.at(-1) ?? null;
  const ultimaSesion = sesiones.map((s) => isoDe(s.FECHA)).filter(Boolean).sort().at(-1) ?? "";
  const dias = diasSesion !== undefined ? diasSesion : ultimaSesion && hoy ? diasEntre(ultimaSesion, hoy) : null;
  const linea = conNota.slice(-10);

  const tarjetas: { k: string; tab: "valoraciones" | "seguimiento"; titulo: string; cifra: string; pie: string; extra?: React.ReactNode; color?: string }[] = [];
  if (media != null)
    tarjetas.push({
      k: "nota",
      tab: "valoraciones",
      titulo: "Nota del cuerpo técnico",
      cifra: coma(media),
      color: colorNota(media),
      pie: `media en ${conNota.length} partidos${ventana && ventana.anteriores != null && ventana.delta != null ? ` · ${coma(ventana.ultimos)} en los ${ventana.n} últimos frente a ${coma(ventana.anteriores)} en los ${ventana.nAnteriores} anteriores (${ventana.delta >= 0 ? "+" : "−"}${coma(Math.abs(ventana.delta))})` : ""}`,
      extra:
        linea.length >= 3 ? (
          <svg viewBox="0 0 120 30" className="mt-1.5 h-7 w-full" role="img" aria-label={`Notas de sus últimos ${linea.length} partidos`}>
            <polyline points={linea.map((e, i) => `${(i / (linea.length - 1)) * 116 + 2},${28 - ((e.entry.rating - 3) / 7) * 26}`).join(" ")} fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={1.5} />
            {linea.map((e, i) => (
              <circle key={i} cx={(i / (linea.length - 1)) * 116 + 2} cy={28 - ((e.entry.rating - 3) / 7) * 26} r={2.6} fill={colorNota(e.entry.rating)}>
                <title>{`${e.match.opponent}: ${coma(e.entry.rating)}`}</title>
              </circle>
            ))}
          </svg>
        ) : undefined,
    });
  if (entradas.length)
    tarjetas.push({ k: "min", tab: "valoraciones", titulo: "Minutos", cifra: `${minutos}′`, pie: `en ${entradas.length} partidos · ${titular} de titular · apuntados por el cuerpo técnico` });
  if (ultimo)
    tarjetas.push({
      k: "ult",
      tab: "valoraciones",
      titulo: "Último partido",
      cifra: ultimo.entry.rating > 0 ? coma(ultimo.entry.rating) : `${ultimo.entry.minutes}′`,
      color: ultimo.entry.rating > 0 ? colorNota(ultimo.entry.rating) : undefined,
      pie: `${ultimo.match.isHome ? "vs" : "@"} ${ultimo.match.opponent}${ultimo.match.result ? ` · ${ultimo.match.result}` : ""}${ultimo.match.date ? ` · ${fechaCorta(ultimo.match.date)}` : ""}${ultimo.entry.rating > 0 ? ` · ${ultimo.entry.minutes}′` : ""}`,
    });
  if (sesiones.length)
    tarjetas.push({
      k: "seg",
      tab: "seguimiento",
      titulo: "Seguimiento",
      cifra: String(sesiones.length),
      color: dias != null && dias > 14 ? "#D97706" : undefined,
      pie: `sesiones${dias != null ? ` · la última hace ${dias === 0 ? "hoy" : dias === 1 ? "1 día" : `${dias} días`}` : ""}${dias != null && dias > 14 ? " (más de 14)" : ""}`,
    });
  if (!tarjetas.length) return null;

  return (
    <section className="min-w-0 space-y-3">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tarjetas.map((t) => (
          <button key={t.k} type="button" onClick={() => alTab(t.tab)} className="group min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-left transition hover:border-[#C8A96B]/50">
            <p className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
              {t.titulo}
              <ChevronRight size={14} className="shrink-0 text-white/35 transition group-hover:text-[#C8A96B]" aria-hidden />
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums" style={t.color ? { color: t.color } : undefined}>
              {t.cifra}
            </p>
            {t.extra}
            <p className="mt-1 text-[12px] leading-snug text-white/60">{t.pie}</p>
          </button>
        ))}
      </div>
      {/* Destaca / Le falta (05/12/2026, expertos r1): las mismas frases de Área de mejora, con su base, a un toque de su bloque. */}
      {mejora && (mejora.fuertes.length > 0 || mejora.carencias.length > 0) && (
        <div className="grid min-w-0 gap-2 md:grid-cols-2">
          {[
            { t: "Destaca en", c: "#16A34A", x: mejora.fuertes[0] },
            { t: "Qué le falta", c: "#DC2626", x: mejora.carencias[0]?.texto },
          ]
            .filter((b): b is { t: string; c: string; x: string } => Boolean(b.x))
            .map((b) => (
              <button key={b.t} type="button" onClick={() => alTab("mejora")} className="group min-w-0 rounded-xl border border-white/10 border-l-4 bg-white/[0.03] px-3 py-2 text-left transition hover:border-[#C8A96B]/50" style={{ borderLeftColor: b.c }}>
                <span className="block text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: b.c }}>{b.t}</span>
                <span className="block text-[13px] text-white/85 [overflow-wrap:anywhere]">{b.x}</span>
              </button>
            ))}
          <p className="text-[11px] text-white/45 md:col-span-2">{mejora.fuente}.</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2 text-[12px]">
        <button type="button" onClick={() => alTab("mejora")} className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/20">
          Puntos fuertes y qué trabajar, con datos <ChevronRight size={14} aria-hidden />
        </button>
        <button type="button" onClick={() => alTab("opta")} className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/12 px-3 text-white/75 hover:border-white/30">
          Sus remates y acciones en Opta <ChevronRight size={14} aria-hidden />
        </button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  RESUMEN DEL SEGUIMIENTO                                            */
/* ------------------------------------------------------------------ */

const TIPOS = [
  { k: "OBJETIVO_OFENSIVO" as const, t: "Ofensivo", c: "#2563EB" },
  { k: "OBJETIVO_DEFENSIVO" as const, t: "Defensivo", c: "#EA580C" },
  { k: "OBJETIVO_MENTAL" as const, t: "Mental", c: "#7C3AED" },
];

/** Lo que se puede filtrar en la lista de Seguimiento (06/12/2026, expertos r2). */
export type FiltroSeguimiento = { mes?: string | null; obj?: (typeof TIPOS)[number]["k"] | null; quien?: string | null; formato?: string | null };

export const hayFiltroSeguimiento = (f: FiltroSeguimiento) => Boolean(f.mes || f.obj || f.quien || f.formato);

/** ¿Pasa la sesión el filtro? Mes «aaaa-mm», objetivo con texto, quién y formato (ESTRATEGIA: campo, vídeo, charla). */
export function pasaFiltroSeguimiento(s: Sesion, f: FiltroSeguimiento) {
  if (f.mes && isoDe(s.FECHA).slice(0, 7) !== f.mes) return false;
  if (f.obj && !String(s[f.obj] ?? "").trim()) return false;
  if (f.quien && String(s.QUIEN ?? "").trim().toUpperCase() !== f.quien) return false;
  if (f.formato && String(s.ESTRATEGIA ?? "").trim().toUpperCase() !== f.formato) return false;
  return true;
}

const NOMBRE_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (mes: string) => NOMBRE_MES[Number(mes.slice(5, 7)) - 1] ?? mes;
const enMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Arriba de Seguimiento (05/12/2026; ampliado el 06/12/2026, expertos r2):
 * - la frase del último mes con la nota de partido de ese mes (de Valoraciones),
 * - las barras por mes y objetivo; tocar una filtra la lista por ese mes,
 * - el resumen del feedback: cuántas sesiones lo llevan y el último, con fecha,
 * - los filtros de un toque: objetivo, quién y formato.
 */
export function ResumenSeguimiento({
  sesiones,
  entradas = [],
  filtro = {},
  onFiltro,
  onMejora,
}: {
  sesiones: Sesion[];
  entradas?: RatedEntry[];
  filtro?: FiltroSeguimiento;
  onFiltro?: (f: FiltroSeguimiento) => void;
  /** Lleva a «Qué trabajar» de Área de mejora. */
  onMejora?: () => void;
}) {
  const datos = useMemo(() => {
    const porMes = new Map<string, Record<string, number>>();
    const total: Record<string, number> = { OBJETIVO_OFENSIVO: 0, OBJETIVO_DEFENSIVO: 0, OBJETIVO_MENTAL: 0 };
    const formatos = new Map<string, number>();
    const quienes = new Map<string, number>();
    const estrategias = new Map<string, number>();
    let conFeedback = 0;
    let ultimoFeedback: { iso: string; texto: string; quien: string } | null = null;
    for (const s of sesiones) {
      const iso = isoDe(s.FECHA);
      const fb = String(s.FEEDBACK ?? "").trim();
      if (fb) {
        conFeedback++;
        if (iso && (!ultimoFeedback || iso > ultimoFeedback.iso)) ultimoFeedback = { iso, texto: fb, quien: String(s.QUIEN ?? "").trim() };
      }
      const q = String(s.QUIEN ?? "").trim().toUpperCase();
      if (q) quienes.set(q, (quienes.get(q) ?? 0) + 1);
      const e = String(s.ESTRATEGIA ?? "").trim().toUpperCase();
      if (e) estrategias.set(e, (estrategias.get(e) ?? 0) + 1);
      if (!iso) continue;
      const mes = iso.slice(0, 7);
      const fila = porMes.get(mes) ?? { OBJETIVO_OFENSIVO: 0, OBJETIVO_DEFENSIVO: 0, OBJETIVO_MENTAL: 0, n: 0 };
      fila.n++;
      for (const t of TIPOS)
        if (String(s[t.k] ?? "").trim()) {
          fila[t.k]++;
          total[t.k]++;
        }
      porMes.set(mes, fila);
      const f = String(s.MODALIDAD ?? "").trim();
      if (f) formatos.set(f, (formatos.get(f) ?? 0) + 1);
    }
    /* La nota de partido de cada mes (Valoraciones): media y en cuántos partidos. */
    const notas = new Map<string, number[]>();
    for (const e of entradas) {
      const iso = isoDe(e.match.date ?? "");
      if (!iso || !(e.entry.rating > 0) || e.entry.unrated) continue;
      const lista = notas.get(iso.slice(0, 7)) ?? [];
      lista.push(e.entry.rating);
      notas.set(iso.slice(0, 7), lista);
    }
    const meses = [...porMes.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-8);
    const ordena = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
    return {
      meses,
      total,
      notas,
      conFeedback,
      ultimoFeedback,
      quienes: ordena(quienes).filter(([, n]) => n >= 2).slice(0, 5),
      estrategias: ordena(estrategias).slice(0, 4),
      formatos: ordena(formatos).slice(0, 3),
    };
  }, [sesiones, entradas]);
  if (sesiones.length < 3 || !datos.meses.length) return null;
  const max = Math.max(1, ...datos.meses.map(([, f]) => f.n));
  const mas = [...TIPOS].sort((a, b) => datos.total[b.k] - datos.total[a.k])[0];
  const mediaNota = (mes: string) => {
    const xs = datos.notas.get(mes);
    return xs?.length ? { media: xs.reduce((a, b) => a + b, 0) / xs.length, n: xs.length } : null;
  };
  /* La frase de un mes: el elegido o, sin elegir, el último con sesiones. */
  const [mesFrase, filaFrase] = datos.meses.find(([m]) => m === filtro.mes) ?? datos.meses[datos.meses.length - 1];
  const notaFrase = mediaNota(mesFrase);
  const repartoFrase = TIPOS.filter((t) => filaFrase[t.k] > 0).map((t) => `${filaFrase[t.k]} ${t.t.toLowerCase()}`);
  const pon = (cambio: FiltroSeguimiento) => onFiltro?.({ ...filtro, ...cambio });
  const chip = (activo: boolean) =>
    `min-h-[30px] rounded-full border px-2.5 text-[11px] transition ${activo ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]" : "border-white/12 text-white/65 hover:border-white/30"}`;

  return (
    <section className="min-w-0 space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-sm font-semibold text-white/90 [overflow-wrap:anywhere]">
        {enMayuscula(nombreMes(mesFrase))}: {filaFrase.n} {filaFrase.n === 1 ? "sesión" : "sesiones"}
        {repartoFrase.length ? ` (${repartoFrase.join(", ")})` : ""}
        {notaFrase ? ` · nota ${coma(notaFrase.media)} en ${notaFrase.n} ${notaFrase.n === 1 ? "partido" : "partidos"}` : ""}.
      </p>
      <p className="text-[12px] text-white/65 [overflow-wrap:anywhere]">
        Lo más trabajado en la temporada: <b style={{ color: mas.c }}>{mas.t.toLowerCase()}</b>, en {datos.total[mas.k]} de {sesiones.length} sesiones
        {datos.formatos.length ? <> · {datos.formatos.map(([f, n]) => `${f.toLowerCase()} ${n}`).join(" · ")}</> : null}.
      </p>
      <div className="flex min-w-0 items-end gap-2" role="group" aria-label="Sesiones por mes, por objetivo: toca un mes para ver sólo sus sesiones">
        {datos.meses.map(([mes, f]) => {
          const nota = mediaNota(mes);
          const activo = filtro.mes === mes;
          return (
            <button
              key={mes}
              type="button"
              aria-pressed={activo}
              disabled={!onFiltro}
              onClick={() => pon({ mes: activo ? null : mes })}
              title={`${enMayuscula(nombreMes(mes))}: ${f.n} sesiones${nota ? ` · nota ${coma(nota.media)} en ${nota.n} partidos` : ""}`}
              className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg py-1 transition ${activo ? "bg-[#C8A96B]/15" : onFiltro ? "hover:bg-white/[0.05]" : ""}`}
            >
              <span className="text-[11px] tabular-nums text-white/60">{f.n}</span>
              <span className="flex w-full max-w-[42px] flex-col-reverse overflow-hidden rounded-md bg-white/[0.05]" style={{ height: 90 }}>
                {TIPOS.map((t) => {
                  const suma = TIPOS.reduce((s, x) => s + f[x.k], 0) || 1;
                  const alto = (f.n / max) * 90 * (f[t.k] / suma);
                  return alto > 0 ? <span key={t.k} className="block" style={{ height: alto, background: t.c, opacity: activo || !filtro.mes ? 0.85 : 0.35 }} /> : null;
                })}
              </span>
              <span className={`text-[11px] ${activo ? "font-semibold text-[#C8A96B]" : "text-white/55"}`}>{MESES[Number(mes.slice(5, 7)) - 1]}</span>
              <span className="text-[10px] tabular-nums text-white/45">{nota ? coma(nota.media) : "\u00a0"}</span>
            </button>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
        {TIPOS.map((t) => (
          <span key={t.k}>
            <b style={{ color: t.c }}>■</b> {t.t} {datos.total[t.k]}
          </span>
        ))}
        <span className="text-white/45">· sesiones por mes (una sesión puede trabajar varios objetivos); debajo, la nota media de partido de ese mes en Valoraciones{onFiltro ? "; toca un mes para ver sólo sus sesiones" : ""}</span>
      </p>

      {/* El feedback, resumido: cuántas sesiones lo llevan y el último */}
      {datos.conFeedback > 0 && (
        <div className="min-w-0 rounded-xl border border-white/10 bg-black/10 px-3 py-2 text-[12.5px] text-white/75">
          <p>
            <b className="text-white/90">Feedback</b> en {datos.conFeedback} de {sesiones.length} sesiones.
          </p>
          {datos.ultimoFeedback && (
            <p className="mt-1 [overflow-wrap:anywhere]">
              <span className="text-white/55">Último ({fechaCorta(datos.ultimoFeedback.iso)}{datos.ultimoFeedback.quien ? `, ${datos.ultimoFeedback.quien.toLowerCase()}` : ""}):</span> «{datos.ultimoFeedback.texto}»
            </p>
          )}
          {onMejora && (
            <button type="button" onClick={onMejora} className="mt-1 inline-flex min-h-[32px] items-center gap-1 font-semibold text-[#C8A96B] underline-offset-2 hover:underline" data-export-hide>
              Qué trabajar según sus datos (Área de mejora) <ChevronRight size={13} aria-hidden />
            </button>
          )}
        </div>
      )}

      {/* Filtros de un toque */}
      {onFiltro && (
        <div className="min-w-0 space-y-1.5" data-export-hide>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por objetivo">
            <span className="text-[11px] text-white/50">Objetivo:</span>
            {TIPOS.map((t) => (
              <button key={t.k} type="button" aria-pressed={filtro.obj === t.k} onClick={() => pon({ obj: filtro.obj === t.k ? null : t.k })} className={chip(filtro.obj === t.k)}>
                {t.t}
              </button>
            ))}
          </div>
          {datos.quienes.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por quién la dirigió">
              <span className="text-[11px] text-white/50">Quién:</span>
              {datos.quienes.map(([q]) => (
                <button key={q} type="button" aria-pressed={filtro.quien === q} onClick={() => pon({ quien: filtro.quien === q ? null : q })} className={chip(filtro.quien === q)}>
                  {q.charAt(0) + q.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          )}
          {datos.estrategias.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por formato">
              <span className="text-[11px] text-white/50">Formato:</span>
              {datos.estrategias.map(([e]) => (
                <button key={e} type="button" aria-pressed={filtro.formato === e} onClick={() => pon({ formato: filtro.formato === e ? null : e })} className={chip(filtro.formato === e)}>
                  {e.charAt(0) + e.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          )}
          {hayFiltroSeguimiento(filtro) && (
            <button type="button" onClick={() => onFiltro({})} className="text-[12px] font-semibold text-[#C8A96B] underline underline-offset-2">
              Quitar filtros ({sesiones.filter((x) => pasaFiltroSeguimiento(x, filtro)).length} de {sesiones.length} sesiones)
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  SUS CLIPS DE OPTA (Vídeos)                                         */
/* ------------------------------------------------------------------ */

const mismo = (a: string, b: string) => {
  const x = normalizePlayerName(a);
  const y = normalizePlayerName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const ax = x.split(" ");
  const ay = y.split(" ");
  return ax.length > 1 && ay.length > 1 ? ax.at(-1) === ay.at(-1) && ax[0][0] === ay[0][0] : ax.at(-1) === ay.at(-1);
};

/* La acción principal de un clip: lo primero de «Pase que avanza · Recuperación». */
const accionDe = (c: ClipPropio) => (String(c.que ?? "").split("·")[0].trim() || (c.cat === "perdida" ? "Pérdida" : "Acción"));

/**
 * Un partido con sus clips (05/12/2026, expertos r1: «parrilla de clips por
 * tipo de acción con filtro»): los clips uno a uno, filtrables por la acción
 * que hace, y sus acciones seguidas en un solo vídeo.
 */
function PartidoConClips({ p, j }: { p: PartidoClipsPropios; j: JugadorClipsPropios }) {
  const [filtro, setFiltro] = useState<string>("todas");
  const [viendo, setViendo] = useState<string | null>(null);
  const clips = useMemo(() => j.clips.filter((c) => !c.fuera), [j.clips]);
  const acciones = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of clips) m.set(accionDe(c), (m.get(accionDe(c)) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [clips]);
  const vista = filtro === "todas" ? clips : clips.filter((c) => accionDe(c) === filtro);
  const reproduce = viendo === "completo" ? j.completo?.ruta : clips.find((c) => `${c.parte}|${c.segundo}` === viendo)?.ruta;
  return (
    <li className="min-w-0 rounded-xl border border-white/10 bg-black/10 p-3">
      <p className="text-sm font-semibold text-white [overflow-wrap:anywhere]">
        {p.rival}
        {p.marcador ? <span className="ml-1.5 font-normal tabular-nums text-white/60">{p.marcador}</span> : null}
      </p>
      <p className="text-[12px] text-white/60">
        {fechaCorta(isoDe(p.fecha))} · {j.minutos}′ · {clips.length} {clips.length === 1 ? "acción" : "acciones"} en vídeo
        {j.rol ? ` · ${j.rol}` : ""}
      </p>
      {j.metricas.length > 0 && <p className="mt-1 text-[11px] text-white/55 [overflow-wrap:anywhere]">{j.metricas.slice(0, 4).map((m) => `${m.label} ${m.valor}`).join(" · ")}</p>}
      {reproduce && <video key={reproduce} className="mt-2 aspect-video w-full rounded-lg bg-black" src={enApp(reproduce)} controls autoPlay playsInline preload="metadata" />}
      {j.completo && viendo !== "completo" && (
        <button type="button" onClick={() => setViendo("completo")} className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-xs font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/20">
          <Play size={13} aria-hidden /> Ver sus {clips.length} acciones seguidas ({Math.max(1, Math.round(j.completo.segundos / 60))} min)
        </button>
      )}
      {clips.length > 0 && (
        <div className="mt-2" data-export-hide>
          {acciones.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por acción">
              {[["todas", clips.length] as [string, number], ...acciones].map(([a, n]) => (
                <button key={a} type="button" aria-pressed={filtro === a} onClick={() => setFiltro(a)} className={`min-h-[30px] rounded-full border px-2.5 text-[11px] transition ${filtro === a ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]" : "border-white/12 text-white/65 hover:border-white/30"}`}>
                  {a === "todas" ? "Todas" : a} {n}
                </button>
              ))}
            </div>
          )}
          <ul className="mt-2 grid max-h-64 min-w-0 gap-1 overflow-y-auto pr-1">
            {vista.map((c) => {
              const k = `${c.parte}|${c.segundo}`;
              return (
                <li key={k}>
                  <button type="button" onClick={() => setViendo(k)} aria-pressed={viendo === k} className={`flex w-full min-w-0 items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition ${viendo === k ? "bg-[#C8A96B]/15 text-white" : "text-white/75 hover:bg-white/[0.05]"}`}>
                    <Play size={12} className="mt-0.5 shrink-0 text-[#C8A96B]" aria-hidden />
                    <span className="w-9 shrink-0 tabular-nums text-white/55">{minutoClip(c.segundo)}</span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{c.que || accionDe(c)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </li>
  );
}

/**
 * Sus partidos en `opta:clips-castilla` (sólo administrador). `onCuenta`: cuántos partidos, para que la pestaña sepa si hay algo.
 * 05/12/2026 (expertos r1): dice por qué hay pocos partidos (se cortan los 3 últimos, y sólo de los fijos y el que juega de 10).
 */
export function ClipsOptaJugador({ nombres, onCuenta }: { nombres: string[]; onCuenta?: (n: number) => void }) {
  const [doc, setDoc] = useState<DocClipsCastilla | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/opta/clips-castilla", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => vivo && setDoc(j?.ok ? normalizaClipsCastilla(j.doc) : { partidos: [] }))
      .catch(() => vivo && setDoc({ partidos: [] }));
    return () => {
      vivo = false;
    };
  }, []);
  const suyos = useMemo(() => {
    const out: { p: PartidoClipsPropios; j: JugadorClipsPropios }[] = [];
    for (const p of doc?.partidos ?? []) {
      const j = p.jugadores.find((x) => nombres.some((n) => mismo(n, x.nombre)));
      if (j && (j.clips.length || j.completo)) out.push({ p, j });
    }
    return out;
  }, [doc, nombres]);
  useEffect(() => {
    if (doc) onCuenta?.(suyos.length);
  }, [doc, suyos.length, onCuenta]);
  if (!doc || !suyos.length) return null;
  const guardados = doc.partidos.length;

  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-white/85">
            <Film size={15} className="text-[#C8A96B]" aria-hidden /> Sus acciones en vídeo · Opta
          </h4>
          <p className="text-[11px] text-white/55 [overflow-wrap:anywhere]">
            Cada acción suya, cortada sola del vídeo de Opta. Se guardan los {guardados} últimos partidos del Castilla, y en cada uno sólo los fijos y el que juega de 10: aquí sale en {suyos.length} de esos {guardados}.
          </p>
        </div>
        <Link href="/laboratorio/clips-propios" className="rounded-xl border border-white/12 px-3 py-1.5 text-xs text-white/75 transition hover:border-white/25 hover:text-white" data-export-hide>
          Editar y montar sus clips
        </Link>
      </div>
      <ul className="grid min-w-0 gap-3 md:grid-cols-2">
        {suyos.map(({ p, j }) => (
          <PartidoConClips key={`${p.partido}|${j.playerId}`} p={p} j={j} />
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  BORRADOR DEL INFORME                                               */
/* ------------------------------------------------------------------ */

export type BorradorInforme = { RESUMEN_EJECUTIVO: string; FORTALEZAS_INFORME: string; ASPECTOS_MEJORA_INFORME: string; OBJETIVOS: string; OBSERVACIONES_FINALES: string };

/** Las fortalezas y carencias de Área de mejora, ya escritas (ver `resumenMejora`). */
export type MejoraParaInforme = { fuente: string; fuertes: string[]; carencias: { texto: string; tarea: string | null }[] };

/* Una línea de objetivo, limpia: sin viñetas propias («-», «•», «a)», «1.»), espacios de más ni punto final. */
const limpiaObjetivo = (t: string) => {
  const x = t.replace(/^\s*(?:[-–—•·*]+|\(?[a-z0-9]{1,2}[).])\s*/i, "").replace(/\s+/g, " ").trim().replace(/[.;,]+$/, "");
  return x ? x.charAt(0).toUpperCase() + x.slice(1) : "";
};
const llaveObjetivo = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9ñ]+/g, " ").trim();

/**
 * Los objetivos de sus sesiones, por tema (05/12/2026, expertos: «se pegan
 * tal cual, sin orden, con los textos de sesiones grupales»). Sólo las
 * sesiones individuales si las hay; cada renglón es un objetivo; los repetidos
 * se juntan con su cuenta («×3») y quedan los 3 más trabajados de cada tema.
 */
export function objetivosPorTema(sesiones: Sesion[], cuantas = 12) {
  const individuales = sesiones.filter((x) => /individual/i.test(String(x.MODALIDAD ?? "")));
  const base = (individuales.length ? individuales : sesiones).slice(0, cuantas);
  return TIPOS.map((t) => {
    const cuenta = new Map<string, { texto: string; n: number; orden: number }>();
    let orden = 0;
    for (const x of base)
      for (const renglon of String(x[t.k] ?? "").split(/\r?\n|;\s+/)) {
        const texto = limpiaObjetivo(renglon);
        const llave = llaveObjetivo(texto);
        if (!llave) continue;
        const ya = cuenta.get(llave);
        if (ya) ya.n++;
        else cuenta.set(llave, { texto, n: 1, orden: orden++ });
      }
    const lista = [...cuenta.values()].sort((a, b) => b.n - a.n || a.orden - b.orden).slice(0, 3);
    return { tema: t.t, color: t.c, lista, soloIndividuales: individuales.length > 0, sesiones: base.length };
  }).filter((g) => g.lista.length);
}

/** Lo que ya hay en la ficha, escrito como informe (sólo lo que tiene dato). */
export function borradorInforme(o: { nombre: string; puesto: string; entradas: RatedEntry[]; sesiones: Sesion[]; conBalon?: string; sinBalon?: string; mental?: string; mejora?: MejoraParaInforme | null; entrenar?: boolean }): BorradorInforme {
  const conNota = o.entradas.filter((e) => e.entry.rating > 0);
  const media = conNota.length ? conNota.reduce((s, e) => s + e.entry.rating, 0) / conNota.length : null;
  const ult3 = conNota.slice(-3);
  const media3 = ult3.length === 3 && conNota.length > 3 ? ult3.reduce((s, e) => s + e.entry.rating, 0) / 3 : null;
  const minutos = o.entradas.reduce((s, e) => s + (e.entry.minutes || 0), 0);
  const goles = o.entradas.reduce((s, e) => s + (e.entry.goals || 0), 0);
  const asist = o.entradas.reduce((s, e) => s + (e.entry.assists || 0), 0);
  const mejor = [...conNota].sort((a, b) => b.entry.rating - a.entry.rating)[0];
  /* El titular con la conclusión primero (05/12/2026): qué ha dado y hacia dónde va. */
  const aporta = [goles ? `${goles} ${goles === 1 ? "gol" : "goles"}` : "", asist ? `${asist} ${asist === 1 ? "asistencia" : "asistencias"}` : ""].filter(Boolean).join(" y ");
  const dif = media != null && media3 != null ? media3 - media : null;
  const titular = [
    aporta && minutos ? `${aporta} en ${minutos}′ (${coma(((goles + asist) * 90) / minutos, 2)} por 90′)` : minutos ? `${minutos}′ en ${o.entradas.length} partidos` : "",
    media != null ? `nota ${coma(media)}${dif != null ? (Math.abs(dif) < 0.25 ? ", estable en los últimos 3" : `, ${dif > 0 ? "mejora" : "baja"} ${dif > 0 ? "+" : "−"}${coma(Math.abs(dif))} en los últimos 3`) : ""}` : "",
  ].filter(Boolean);
  const resumen = [
    titular.length ? `${o.nombre}: ${titular.join(" · ")}.` : `${o.nombre}.`,
    o.puesto ? `${o.puesto.charAt(0).toUpperCase()}${o.puesto.slice(1).toLowerCase()}${aporta ? `; ${o.entradas.length} partidos jugados` : ""}.` : "",
    media != null ? `Nota media del cuerpo técnico ${coma(media)} en ${conNota.length} partidos${media3 != null ? `; ${coma(media3)} en los últimos 3` : ""}.` : "",
    mejor ? `Su mejor partido: ${mejor.match.opponent} (${coma(mejor.entry.rating)}).` : "",
    o.sesiones.length ? `${o.sesiones.length} sesiones de seguimiento.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const fortalezas = o.mejora?.fuertes.length ? [...o.mejora.fuertes.map((t) => `- ${t}`), `Fuente: ${o.mejora.fuente}.`].join("\n") : "";
  const porDatos = o.mejora?.carencias.length
    ? ["Por datos:", ...o.mejora.carencias.map((c) => `- ${c.texto}${c.tarea && o.entrenar ? `\nQué entrenamos: ${c.tarea}.` : ""}`), `Fuente: ${o.mejora.fuente}.`].join("\n")
    : "";
  const aspectos = [
    o.conBalon?.trim() ? `Con balón:\n${o.conBalon.trim()}` : "",
    o.sinBalon?.trim() ? `Sin balón:\n${o.sinBalon.trim()}` : "",
    o.mental?.trim() ? `Mental:\n${o.mental.trim()}` : "",
    porDatos,
  ]
    .filter(Boolean)
    .join("\n\n");
  const objetivos = objetivosPorTema(o.sesiones)
    .map((g) => `${g.tema}:\n${g.lista.map((x) => `- ${x.texto}${x.n > 1 ? ` (×${x.n})` : ""}`).join("\n")}`)
    .join("\n\n");
  return { RESUMEN_EJECUTIVO: resumen, FORTALEZAS_INFORME: fortalezas, ASPECTOS_MEJORA_INFORME: aspectos, OBJETIVOS: objetivos, OBSERVACIONES_FINALES: "" };
}

/* ------------------------------------------------------------------ */
/*  EL INFORME COMO LÁMINA Y SU ENVÍO (Informe)                        */
/* ------------------------------------------------------------------ */

export type ApartadoInforme = { titulo: string; texto: string; de?: string };

const COLOR_APARTADO: Record<string, string> = { Fortalezas: "#16A34A", "Aspectos de mejora": "#DC2626", Objetivos: "#2563EB" };

/* Una línea del texto: «Ofensivo:» o «Por datos:» como subtítulo, «- …» como viñeta, «Fuente: …» en pequeño. */
function LineasInforme({ texto }: { texto: string }) {
  return (
    <div className="mt-1 space-y-1 text-sm leading-relaxed text-white/80">
      {texto.split("\n").map((l, i) => {
        const t = l.trim();
        if (!t) return <div key={i} className="h-1" aria-hidden />;
        if (/^fuente:/i.test(t)) return <p key={i} className="text-[11px] text-white/50">{t}</p>;
        if (/^qué entrenamos:/i.test(t)) return <p key={i} className="ml-4 rounded-md bg-white/[0.04] px-2 py-1 text-[12.5px] text-white/75 [overflow-wrap:anywhere]"><b className="text-white/90">Qué entrenamos:</b>{t.slice(15)}</p>;
        if (/^[-•]\s/.test(t)) return <p key={i} className="flex gap-2 [overflow-wrap:anywhere]"><span className="text-white/40" aria-hidden>•</span><span className="min-w-0">{t.replace(/^[-•]\s+/, "")}</span></p>;
        if (/^[^.]{2,30}:$/.test(t)) return <p key={i} className="pt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">{t.slice(0, -1)}</p>;
        return <p key={i} className="[overflow-wrap:anywhere]">{t}</p>;
      })}
    </div>
  );
}

/**
 * El informe como se verá al mandarlo (05/12/2026, expertos: «el borrador es
 * texto plano»): foto, titular con la conclusión, la línea de sus notas y los
 * apartados en bloques con su color. Sirve para el borrador y para el guardado.
 */
export function LaminaInforme({ nombre, puesto, foto, apartados, entradas }: { nombre: string; puesto?: string; foto?: string; apartados: ApartadoInforme[]; entradas: RatedEntry[] }) {
  const resumen = apartados.find((a) => /^resumen/i.test(a.titulo));
  const resto = apartados.filter((a) => a !== resumen);
  /* El titular: la primera frase del resumen; lo demás, debajo. */
  const corte = resumen ? resumen.texto.search(/\.\s/) : -1;
  const titular = resumen ? (corte > 0 ? resumen.texto.slice(0, corte + 1) : resumen.texto) : "";
  const cuerpo = resumen && corte > 0 ? resumen.texto.slice(corte + 2) : "";
  const linea = entradas.filter((e) => e.entry.rating > 0).slice(-10);
  return (
    <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <header className="flex min-w-0 items-start gap-3 border-b border-white/10 p-4">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover object-top" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C8A96B]">Informe individual{puesto ? ` · ${puesto}` : ""}</p>
          <p className="text-base font-bold text-white [overflow-wrap:anywhere] sm:text-lg">{titular || nombre}</p>
          {cuerpo && <p className="mt-0.5 text-[12.5px] leading-snug text-white/65 [overflow-wrap:anywhere]">{cuerpo}</p>}
          {resumen?.de && <p className="mt-0.5 text-[11px] text-white/45">De {resumen.de}</p>}
        </div>
        {linea.length >= 3 && (
          <svg viewBox="0 0 120 34" className="hidden h-10 w-32 shrink-0 sm:block" role="img" aria-label={`Notas de sus últimos ${linea.length} partidos`}>
            <polyline points={linea.map((e, i) => `${(i / (linea.length - 1)) * 116 + 2},${30 - ((e.entry.rating - 3) / 7) * 26}`).join(" ")} fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={1.5} />
            {linea.map((e, i) => (
              <circle key={i} cx={(i / (linea.length - 1)) * 116 + 2} cy={30 - ((e.entry.rating - 3) / 7) * 26} r={2.6} fill={colorNota(e.entry.rating)}>
                <title>{`${e.match.opponent}: ${coma(e.entry.rating)}`}</title>
              </circle>
            ))}
          </svg>
        )}
      </header>
      {resto.length > 0 && (
        <div className="grid min-w-0 gap-3 p-4 lg:grid-cols-2">
          {resto.map((a) => (
            <section key={a.titulo} className="min-w-0 rounded-xl border border-white/10 border-l-4 bg-white/[0.02] p-3" style={{ borderLeftColor: COLOR_APARTADO[a.titulo] ?? "#C8A96B" }}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: COLOR_APARTADO[a.titulo] ?? "#C8A96B" }}>
                {a.titulo}
                {a.de ? <span className="normal-case tracking-normal text-white/45"> · de {a.de}</span> : null}
              </p>
              <LineasInforme texto={a.texto} />
            </section>
          ))}
        </div>
      )}
    </article>
  );
}

/** El texto del informe para el correo o el WhatsApp. */
export function textoInforme(nombre: string, apartados: ApartadoInforme[]) {
  return [`Informe individual · ${nombre}`, ...apartados.map((a) => `${a.titulo.toUpperCase()}\n${a.texto.trim()}`)].join("\n\n");
}

/* Lo que cabe en un enlace, cortado por el último renglón entero (sin frases a medias). */
const hastaRenglon = (t: string, n: number) => (t.length <= n ? t : t.slice(0, Math.max(t.lastIndexOf("\n", n), 0) || n).trimEnd());

/** «Enviar por correo» y «WhatsApp» con el asunto y el mensaje listos (se abre el programa; nada sale solo). */
export function EnviarInforme({ nombre, apartados }: { nombre: string; apartados: ApartadoInforme[] }) {
  if (!apartados.length) return null;
  const texto = textoInforme(nombre, apartados);
  const asunto = `Informe individual · ${nombre}`;
  const boton = "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 px-3 text-xs font-semibold text-white/80 transition hover:border-white/30 hover:text-white";
  return (
    <>
      <a href={`mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(hastaRenglon(texto, 1800))}`} className={boton} data-export-hide>
        <Mail size={14} aria-hidden /> Enviar por correo
      </a>
      <a href={enlaceWhatsapp(null, hastaRenglon(texto, 3500))} target="_blank" rel="noopener noreferrer" className={boton} data-export-hide>
        <MessageCircle size={14} aria-hidden /> WhatsApp
      </a>
    </>
  );
}
